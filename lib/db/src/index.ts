import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzleMysql } from "drizzle-orm/mysql2";
import pg from "pg";
import { createPool } from "mysql2/promise";
import * as pgSchema from "./schema";
import * as mysqlSchema from "./schema/mysql";

const { Pool } = pg;

const isMysql = process.env.DB_DIALECT?.toLowerCase() === "mysql";

if (!process.env.DATABASE_URL && (!isMysql || !process.env.MYSQL_DATABASE)) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Keep the development default on PostgreSQL. Namecheap deployments can use
// either a DATABASE_URL or the normal MYSQL_* variables.
const mysqlUrl =
  process.env.DATABASE_URL ||
  `mysql://${encodeURIComponent(process.env.MYSQL_USER || "")}:${encodeURIComponent(process.env.MYSQL_PASSWORD || "")}@${process.env.MYSQL_HOST || "localhost"}:${process.env.MYSQL_PORT || "3306"}/${process.env.MYSQL_DATABASE || ""}`;

export const pool = isMysql
  ? createPool(mysqlUrl)
  : new Pool({ connectionString: process.env.DATABASE_URL });

// The schemas intentionally share table exports/types. The MySQL schema uses
// MySQL-compatible column builders while retaining the same application API.
export const db = isMysql
  ? drizzleMysql(pool as Parameters<typeof drizzleMysql>[0], { schema: mysqlSchema, mode: "default" })
  : drizzlePg(pool as pg.Pool, { schema: pgSchema });

export * from "./schema";
