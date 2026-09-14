import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzleMysql } from "drizzle-orm/mysql2";
import pg from "pg";
import { createPool } from "mysql2/promise";
import * as pgSchema from "./schema";
import * as mysqlSchema from "./schema/mysql";

const { Pool } = pg;

export const isMysql = process.env.DB_DIALECT?.toLowerCase() === "mysql";

const missingMysqlVariables = ["MYSQL_HOST", "MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_DATABASE"]
  .filter((key) => !process.env[key]);

if (!isMysql && !process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}
if (isMysql && missingMysqlVariables.length > 0) {
  throw new Error(
    `MySQL mode requires these environment variables: ${missingMysqlVariables.join(", ")}`,
  );
}

// Keep the development default on PostgreSQL. Namecheap deployments can use
// either a DATABASE_URL or the normal MYSQL_* variables.
const mysqlUrl = `mysql://${encodeURIComponent(process.env.MYSQL_USER!)}:${encodeURIComponent(process.env.MYSQL_PASSWORD!)}@${process.env.MYSQL_HOST!}:${process.env.MYSQL_PORT || "3306"}/${encodeURIComponent(process.env.MYSQL_DATABASE!)}`;

export const pool = isMysql
  ? createPool(mysqlUrl)
  : new Pool({ connectionString: process.env.DATABASE_URL });

// The schemas intentionally share table exports/types. The MySQL schema uses
// MySQL-compatible column builders while retaining the same application API.
// Keep PostgreSQL's query-builder type as the shared compile-time interface;
// the runtime MySQL branch has the same columns and is cast only at this
// dialect-selection boundary.
type AppDb = ReturnType<typeof drizzlePg>;
export const db: AppDb = isMysql
  ? (drizzleMysql(pool as any, { schema: mysqlSchema, mode: "default" }) as unknown as AppDb)
  : drizzlePg(pool as pg.Pool, { schema: pgSchema });

export * from "./schema";
