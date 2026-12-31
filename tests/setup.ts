import { config } from "dotenv";

config({ path: ".env.test" });

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required to run database tests");
}

const databaseName = new URL(testDatabaseUrl).pathname.replace(/^\//, "");

if (!databaseName.endsWith("_test")) {
  throw new Error("Refusing to run destructive database tests: TEST_DATABASE_URL must end with _test");
}

process.env.DATABASE_URL = testDatabaseUrl;

if (process.env.NODE_ENV === "test") {
  process.env.AUTH_TEST_ENABLED = "true";
}