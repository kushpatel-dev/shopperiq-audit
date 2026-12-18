import { z } from "zod";

const int = (fallback: number, min: number, max: number) =>
  z.coerce.number().int().min(min).max(max).default(fallback);
const bool = (fallback: boolean) =>
  z.enum(["true", "false"]).default(fallback ? "true" : "false").transform((v) => v === "true");
// An empty line in .env means "not set".
const optional = z.string().optional().transform((v) => v || undefined);

const schema = z.object({
  DATABASE_URL: z.string().default("file:./prisma/dev.db"),
  APP_URL: z.string().default("http://localhost:3000"),
  COMPANY_URL: z.string().default("https://encircletechnologies.com"),
  CONTACT_EMAIL: optional,
  BOT_NAME: z.string().regex(/^[A-Za-z][\w-]*$/).default("StoreAuditBot"),
  BOT_INFO_URL: optional,
  MAX_PRODUCT_PAGES: int(4, 1, 20),
  MAX_COLLECTION_PAGES: int(2, 1, 5),
  MAX_CATALOG_PRODUCTS: int(50, 0, 250),
  PAGE_CONCURRENCY: int(2, 1, 4),
  REQUEST_DELAY_MS: int(700, 0, 30_000),
  REQUEST_TIMEOUT_MS: int(12_000, 1_000, 60_000),
  PAGE_TIMEOUT_MS: int(25_000, 5_000, 90_000),
  AUDIT_TIMEOUT_MS: int(240_000, 30_000, 900_000),
  MAX_RESPONSE_BYTES: int(5_000_000, 100_000, 50_000_000),
  MAX_CONCURRENT_AUDITS: int(2, 1, 10),
  MAX_QUEUED_AUDITS: int(20, 1, 500),
  CHROMIUM_SANDBOX: bool(true),
  AUDITS_PER_HOUR: int(20, 1, 10_000),
  LEADS_PER_HOUR: int(10, 1, 10_000),
  TRUST_PROXY: bool(false),
  OLLAMA_ENABLED: bool(false),
  OLLAMA_BASE_URL: z.string().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().default("qwen2.5:3b"),
  OLLAMA_TIMEOUT_MS: int(90_000, 5_000, 600_000),
});

export const env = schema.parse(process.env);

export const USER_AGENT = `Mozilla/5.0 (compatible; ${env.BOT_NAME}/1.0${env.BOT_INFO_URL ? `; +${env.BOT_INFO_URL}` : ""})`;
