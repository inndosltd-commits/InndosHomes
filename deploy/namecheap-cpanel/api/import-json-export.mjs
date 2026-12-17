import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";

const TABLES = [
  "bookings",
  "cms_pages",
  "contact_inquiries",
  "conversations",
  "favorites",
  "featured_listing_uses",
  "listing_drafts",
  "marketers",
  "marketing_audit_log",
  "messages",
  "notification_templates",
  "notifications",
  "otp_codes",
  "payments",
  "properties",
  "property_blocks",
  "property_management_calendar_entries",
  "property_transactions",
  "referral_visits",
  "referrals",
  "review_replies",
  "reviews",
  "settings",
  "subscription_plans",
  "subscriptions",
  "users",
  "video_processing_events",
  "video_processing_leases",
];
const TABLE_SET = new Set(TABLES);
const REQUIRED_EXPORTS = TABLES.filter((table) => table !== "conversations" && table !== "messages");
const BATCH_SIZE = 100;
const dryRun = process.argv.includes("--dry-run");
const dataDir = path.resolve(process.env.DATA_EXPORT_DIR || "./data-export");

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured in the cPanel environment.`);
  return value;
}

function quoteIdentifier(value) {
  if (!/^[a-z][a-z0-9_]*$/i.test(value)) {
    throw new Error("Unsafe database identifier in import data.");
  }
  return `\`${value}\``;
}

function parseRows(json, table) {
  const rows = Array.isArray(json) ? json : Array.isArray(json?.rows) ? json.rows : null;
  if (!rows) {
    throw new Error(`${table}.json must contain an array of row objects.`);
  }
  if (!rows.every((row) => row && typeof row === "object" && !Array.isArray(row))) {
    throw new Error(`${table}.json contains a value that is not a row object.`);
  }
  return rows;
}

function sanitizeRow(table, sourceRow) {
  const row = Object.fromEntries(Object.entries(sourceRow).map(([key, value]) => [
    key.includes("_") ? key : key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
    value,
  ]));
  if (table === "users") {
    if ("reset_token" in row) row.reset_token = null;
    if ("reset_token_expiry" in row) row.reset_token_expiry = null;
  }
  return row;
}

function normalizeValue(value, columnType) {
  if (value === undefined) return null;
  if (value !== null && typeof value === "object" && columnType === "json") {
    return JSON.stringify(value);
  }
  if (typeof value === "string" && /^(timestamp|datetime)/.test(columnType)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (typeof value === "string" && columnType === "date") {
    return value.slice(0, 10);
  }
  return value;
}

async function main() {
  const pool = mysql.createPool({
    host: requireEnv("MYSQL_HOST"),
    port: Number(process.env.MYSQL_PORT || 3306),
    user: requireEnv("MYSQL_USER"),
    password: requireEnv("MYSQL_PASSWORD"),
    database: requireEnv("MYSQL_DATABASE"),
    timezone: "Z",
    connectionLimit: 2,
    waitForConnections: true,
  });
  const connection = await pool.getConnection();

  try {
    const files = (await readdir(dataDir)).filter((file) => file.endsWith(".json")).sort();
    const imports = [];
    for (const fileName of files) {
      const table = fileName.slice(0, -".json".length);
      if (!TABLE_SET.has(table)) {
        throw new Error(`Unexpected table export file: ${fileName}`);
      }
      const parsed = JSON.parse(await readFile(path.join(dataDir, fileName), "utf8"));
      const rows = parseRows(parsed, table)
        .map((row) => sanitizeRow(table, row))
        .filter(Boolean);
      imports.push({ table, rows });
    }
    if (imports.length === 0) {
      throw new Error(`No table JSON files found in ${dataDir}.`);
    }
    const suppliedTables = new Set(imports.map(({ table }) => table));
    const missingExports = REQUIRED_EXPORTS.filter((table) => !suppliedTables.has(table));
    if (missingExports.length > 0) {
      throw new Error(`Missing production table exports: ${missingExports.join(", ")}.`);
    }

    const [tableRows] = await connection.query(
      "SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'",
    );
    const existingTables = new Set(tableRows.map((row) => row.TABLE_NAME));
    for (const table of TABLES) {
      if (!existingTables.has(table)) {
        continue;
      }
      const [counts] = await connection.query(`SELECT COUNT(*) AS count FROM ${quoteIdentifier(table)}`);
      if (Number(counts[0]?.count || 0) !== 0) {
        throw new Error(`Target table ${table} is not empty. Stop and use a fresh, empty staging database before importing.`);
      }
    }
    for (const { table } of imports) {
      if (!existingTables.has(table)) {
        throw new Error(`The MySQL schema is missing table ${table}; import the schema SQL first.`);
      }
    }

    const orderedImports = imports.sort((a, b) => TABLES.indexOf(a.table) - TABLES.indexOf(b.table));
    if (!dryRun) {
      await connection.beginTransaction();
      await connection.query("SET FOREIGN_KEY_CHECKS = 0");
    }

    let totalRows = 0;
    let skippedOtpRows = 0;
    let skippedSettingsRows = 0;
    for (const { table, rows } of orderedImports) {
      const [columnRows] = await connection.query(`SHOW COLUMNS FROM ${quoteIdentifier(table)}`);
      const columns = columnRows
        .filter((column) => !String(column.Extra || "").toLowerCase().includes("generated"))
        .map((column) => ({ name: column.Field, type: String(column.Type || "").toLowerCase() }));
      const allowedColumns = new Set(columns.map((column) => column.name));

      for (const original of rows) {
        const row = { ...original };
        if (table === "otp_codes" || table === "settings") {
          if (table === "otp_codes") skippedOtpRows += 1;
          else skippedSettingsRows += 1;
          continue;
        }
        const unknown = Object.keys(row).filter((column) => !allowedColumns.has(column));
        if (unknown.length > 0) {
          throw new Error(`${table}.json contains columns not present in the MySQL schema.`);
        }
      }

      const importableRows = rows.filter((row) => table !== "otp_codes" && table !== "settings");
      if (importableRows.length > 0) {
        const rowColumns = columns.filter((column) => importableRows.some((row) => column.name in row));
        if (rowColumns.length === 0) {
          throw new Error(`${table}.json has rows but no matching MySQL columns.`);
        }
        const columnSql = rowColumns.map((column) => quoteIdentifier(column.name)).join(", ");
        const oneRow = `(${rowColumns.map(() => "?").join(", ")})`;
        for (let offset = 0; offset < importableRows.length; offset += BATCH_SIZE) {
          const batch = importableRows.slice(offset, offset + BATCH_SIZE);
          if (!dryRun) {
            const values = [];
            const placeholders = batch.map((row) => {
              values.push(...rowColumns.map((column) => normalizeValue(row[column.name], column.type)));
              return oneRow;
            });
            await connection.query(
              `INSERT INTO ${quoteIdentifier(table)} (${columnSql}) VALUES ${placeholders.join(", ")}`,
              values,
            );
          }
        }
      }
      totalRows += importableRows.length;
      console.log(`${dryRun ? "Validated" : "Imported"} ${importableRows.length} rows from ${table}.`);
    }

    if (!dryRun) {
      await connection.query("SET FOREIGN_KEY_CHECKS = 1");
      await connection.commit();
    }
    console.log(
      `${dryRun ? "Dry run complete" : "Import complete"}: ${totalRows} rows. ` +
      `Skipped ${skippedOtpRows} one-time codes and ${skippedSettingsRows} settings rows.`,
    );
  } catch (error) {
    if (!dryRun) {
      try {
        await connection.query("SET FOREIGN_KEY_CHECKS = 1");
        await connection.rollback();
      } catch {
        // Preserve the original import error.
      }
    }
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Import failed.");
  process.exitCode = 1;
});
