import { execFileSync } from "node:child_process";
import { Client } from "pg";

export default async function setup(): Promise<void> {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;

  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL is required to run database tests");
  }

  const url = new URL(testDatabaseUrl);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ""));

  const adminClient = new Client({
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: url.password ? decodeURIComponent(url.password) : undefined,
    database: "postgres",
  });

  await adminClient.connect();

  const existing = await adminClient.query("SELECT 1 FROM pg_database WHERE datname = $1", [databaseName]);

  if (existing.rowCount === 0) {
    await adminClient.query(`CREATE DATABASE "${databaseName.replace(/"/g, '""')}"`);
  }

  await adminClient.end();

  process.env.DATABASE_URL = testDatabaseUrl;

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: process.env,
  });
}