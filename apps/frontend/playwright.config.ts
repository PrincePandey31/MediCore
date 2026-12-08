import { defineConfig } from "@playwright/test";
export default defineConfig({testDir:"./e2e",use:{baseURL:process.env.MEDICORE_E2E_BASE_URL ?? "http://localhost:3100",trace:"off",screenshot:"off",video:"off"},workers:1});
