/**
 * MySQL schema entry point.
 *
 * The table contract is shared with the PostgreSQL schema so the API can
 * switch drivers without changing its storage/service layer. MySQL's JSON
 * codec accepts the values represented by PostgreSQL arrays/jsonb; deployments
 * should use the MySQL Drizzle push configuration below.
 *
 * Keeping this module separate is important: it gives consumers and migration
 * tooling a stable dialect-specific schema entry point, and allows individual
 * tables to migrate to mysql-core builders without changing API imports.
 */
export * from "./schema";