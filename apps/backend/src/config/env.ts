import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url().refine(v => /^postgres(?:ql)?:\/\//.test(v)).optional(),
  REDIS_URL: z.string().url().refine(v => /^rediss?:\/\//.test(v)).optional(),
  JWT_SECRET: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  ANALYTICS_ORIGIN: z.string().url().refine(value => {
    const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && url.origin === value;
  }).default("http://127.0.0.1:8100"),
  ANALYTICS_SERVICE_TOKEN: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  FHIR_ORIGIN: z.string().url().refine(value => {
    const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && url.origin === value;
  }).default("http://127.0.0.1:8200"),
  FHIR_MOCK_TOKEN: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  NOTIFICATION_WEBHOOK_SECRET: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5100),
  WEB_ORIGIN: z.string().url().refine((value) => {
    try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && url.origin === value; }
    catch { return false; }
  }, "WEB_ORIGIN must be an HTTP origin without a trailing slash").default("http://localhost:3100"),
});

export type AppConfig = z.infer<typeof envSchema>;

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration: ${fields}`);
  }
  return result.data;
}
