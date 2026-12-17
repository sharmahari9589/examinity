import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
const database = new URL(databaseUrl);
const expectedDatabaseName = process.env.POSTGRES_DB;
if (!expectedDatabaseName) throw new Error("POSTGRES_DB is required to validate the client-demo database.");
const databaseName = decodeURIComponent(database.pathname.slice(1));
if (databaseName !== expectedDatabaseName)
  throw new Error("The client-demo fixture DATABASE_URL must target the database configured by POSTGRES_DB.");
if (process.env.NODE_ENV === "production") throw new Error("Client-demo fixtures are disabled in production.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main() {
  const role = await prisma.role.upsert({
    where: { code: "DEMO_CUSTOM_ROLE" },
    update: { active: true, systemRole: false },
    create: {
      code: "DEMO_CUSTOM_ROLE",
      name: "Demo Custom Role",
      description: "Local-only role used to demonstrate permission replacement in Postman.",
      systemRole: false,
      active: true,
    },
  });
  console.info(`Local permission-write fixture ready (${role.code}).`);
}

main().finally(() => prisma.$disconnect());
