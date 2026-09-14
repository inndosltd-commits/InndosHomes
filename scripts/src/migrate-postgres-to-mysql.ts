import { Pool as PostgresPool } from "pg";
import { createPool, type Pool as MysqlPool, type PoolConnection } from "mysql2/promise";
import type { RowDataPacket } from "mysql2";

const BATCH_SIZE = 250;
const IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

type Column = {
  name: string;
  dataType: string;
  ordinalPosition: number;
  extra?: string;
};
type MysqlTableRow = RowDataPacket & { TABLE_NAME: string };
type MysqlColumnRow = RowDataPacket & Column;
type MysqlCountRow = RowDataPacket & { count: number | string };

type MigrationOptions = {
  dryRun: boolean;
  allowExisting: boolean;
};

function quoteIdentifier(identifier: string): string {
  if (!IDENTIFIER.test(identifier)) {
    throw new Error(`Unsafe database identifier: ${identifier}`);
  }
  return `\`${identifier}\``;
}

function parseOptions(): MigrationOptions {
  const args = new Set(process.argv.slice(2));
  return {
    dryRun: args.has("--dry-run"),
    allowExisting: args.has("--allow-existing"),
  };
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set`);
  return value;
}

function createMysqlPool(): MysqlPool {
  return createPool({
    host: requireEnv("MYSQL_HOST"),
    port: Number(process.env.MYSQL_PORT || 3306),
    user: requireEnv("MYSQL_USER"),
    password: requireEnv("MYSQL_PASSWORD"),
    database: requireEnv("MYSQL_DATABASE"),
    waitForConnections: true,
    connectionLimit: 4,
  });
}

async function getPostgresTables(pool: PostgresPool): Promise<string[]> {
  const result = await pool.query<{ table_name: string }>(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `);
  return result.rows.map((row) => row.table_name).filter((name) => IDENTIFIER.test(name));
}

type MysqlExecutor = MysqlPool | PoolConnection;

async function getMysqlTables(pool: MysqlExecutor): Promise<string[]> {
  const [rows] = await pool.query<MysqlTableRow[]>(
    `
      SELECT TABLE_NAME
      FROM information_schema.tables
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_TYPE = 'BASE TABLE'
      ORDER BY TABLE_NAME
    `,
  );
  return rows.map((row) => row.TABLE_NAME).filter((name) => IDENTIFIER.test(name));
}

async function getPostgresColumns(pool: PostgresPool, tableName: string): Promise<Column[]> {
  const result = await pool.query<Column>(
    `
      SELECT
        column_name AS name,
        data_type AS "dataType",
        ordinal_position AS "ordinalPosition"
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = $1
      ORDER BY ordinal_position
    `,
    [tableName],
  );
  return result.rows;
}

async function getMysqlColumns(pool: MysqlExecutor, tableName: string): Promise<Column[]> {
  const [rows] = await pool.query<MysqlColumnRow[]>(
    `
      SELECT
        COLUMN_NAME AS name,
        DATA_TYPE AS dataType,
        ORDINAL_POSITION AS ordinalPosition,
        EXTRA AS extra
      FROM information_schema.columns
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
      ORDER BY ORDINAL_POSITION
    `,
    [tableName],
  );
  return rows;
}

function normalizeValue(value: unknown, mysqlColumn: Column): unknown {
  if (value === null || value === undefined) return null;
  if (mysqlColumn.dataType.toLowerCase() === "json") {
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  return value;
}

async function getMysqlRowCount(pool: MysqlExecutor, tableName: string): Promise<number> {
  const [rows] = await pool.query<MysqlCountRow[]>(
    `SELECT COUNT(*) AS count FROM ${quoteIdentifier(tableName)}`,
  );
  return Number(rows[0]?.count || 0);
}

async function copyTable(
  postgres: PostgresPool,
  mysql: MysqlExecutor,
  tableName: string,
  options: MigrationOptions,
): Promise<number> {
  const [sourceColumns, targetColumns] = await Promise.all([
    getPostgresColumns(postgres, tableName),
    getMysqlColumns(mysql, tableName),
  ]);
  const sourceByName = new Map(sourceColumns.map((column) => [column.name, column]));
  const columns = targetColumns
    .filter((column) => !column.extra?.toLowerCase().includes("generated"))
    .filter((column) => sourceByName.has(column.name))
    .sort((a, b) => a.ordinalPosition - b.ordinalPosition);

  if (columns.length === 0) {
    console.warn(`Skipping ${tableName}: no shared columns`);
    return 0;
  }

  const sourceRows = await postgres.query(
    `SELECT ${sourceColumns.map((column) => `"${column.name}"`).join(", ")}
     FROM "public"."${tableName}"`,
  );
  if (sourceRows.rows.length === 0) return 0;

  const columnSql = columns.map((column) => quoteIdentifier(column.name)).join(", ");
  const placeholders = `(${columns.map(() => "?").join(", ")})`;
  const insertSql = `
    INSERT INTO ${quoteIdentifier(tableName)} (${columnSql})
    VALUES ${placeholders}
    ${options.allowExisting
      ? `ON DUPLICATE KEY UPDATE ${columns
          .filter((column) => column.name !== "id")
          .map((column) => `${quoteIdentifier(column.name)} = VALUES(${quoteIdentifier(column.name)})`)
          .join(", ")}`
      : ""}
  `;

  if (options.dryRun) return sourceRows.rows.length;

  for (let offset = 0; offset < sourceRows.rows.length; offset += BATCH_SIZE) {
    const batch = sourceRows.rows.slice(offset, offset + BATCH_SIZE);
    for (const row of batch) {
      const values = columns.map((column) => normalizeValue(row[column.name], column));
      await mysql.query(insertSql, values);
    }
  }
  return sourceRows.rows.length;
}

async function main(): Promise<void> {
  const options = parseOptions();
  const sourceUrl = process.env.SOURCE_DATABASE_URL || requireEnv("DATABASE_URL");
  const postgres = new PostgresPool({ connectionString: sourceUrl });
  const mysql = createMysqlPool();
  const connection = await mysql.getConnection();

  try {
    const [sourceTables, targetTables] = await Promise.all([
      getPostgresTables(postgres),
      getMysqlTables(connection),
    ]);
    const targetSet = new Set(targetTables);
    const missingTables = sourceTables.filter((table) => !targetSet.has(table));
    if (missingTables.length > 0) {
      throw new Error(
        `Target MySQL schema is missing ${missingTables.length} tables: ${missingTables.join(", ")}. Run DB_DIALECT=mysql pnpm --filter @workspace/db push first.`,
      );
    }

    const counts = await Promise.all(
      sourceTables.map(async (table) => [table, await getMysqlRowCount(connection, table)] as const),
    );
    const existing = counts.filter(([, count]) => count > 0);
    if (existing.length > 0 && !options.allowExisting) {
      throw new Error(
        `Target MySQL is not empty (${existing.map(([table, count]) => `${table}=${count}`).join(", ")}). Refusing to merge. Use --allow-existing only after reviewing the target backup.`,
      );
    }

    if (!options.dryRun) {
      await connection.beginTransaction();
      await connection.query("SET FOREIGN_KEY_CHECKS = 0");
    }

    let totalRows = 0;
    for (const table of sourceTables) {
      const copied = await copyTable(postgres, connection, table, options);
      totalRows += copied;
      console.log(`${options.dryRun ? "Would copy" : "Copied"} ${copied} rows from ${table}`);
    }

    if (!options.dryRun) {
      await connection.query("SET FOREIGN_KEY_CHECKS = 1");
      await connection.commit();
    }
    console.log(
      `${options.dryRun ? "Dry run complete" : "Migration complete"}: ${totalRows} rows across ${sourceTables.length} tables.`,
    );
  } finally {
    if (!options.dryRun) {
      try {
        await connection.query("SET FOREIGN_KEY_CHECKS = 1");
        await connection.rollback();
      } catch {
        // The connection may already be closed after a fatal database error.
      }
    }
    connection.release();
    await postgres.end();
    await mysql.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});