import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

// Reuse one client across hot reloads in development.
const store = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  store.prisma ?? new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: env.DATABASE_URL }) });

if (process.env.NODE_ENV !== "production") store.prisma = db;
