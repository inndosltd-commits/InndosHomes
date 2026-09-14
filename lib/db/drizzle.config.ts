import { defineConfig } from "drizzle-kit";
import path from "path";

if (!process.env.DATABASE_URL && process.env.DB_DIALECT?.toLowerCase() !== "mysql") {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

const isMysql = process.env.DB_DIALECT?.toLowerCase() === "mysql";

export default defineConfig({
  schema: path.join(__dirname, isMysql ? "./src/schema/mysql.ts" : "./src/schema/index.ts"),
  dialect: isMysql ? "mysql" : "postgresql",
  dbCredentials: isMysql
    ? {
        host: process.env.MYSQL_HOST,
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE,
      }
    : { url: process.env.DATABASE_URL },
});
