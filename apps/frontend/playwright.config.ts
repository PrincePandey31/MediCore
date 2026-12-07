import { defineConfig } from "@playwright/test";
export default defineConfig({testDir:"./e2e",use:{baseURL:"http://localhost:3100",trace:"off",screenshot:"off",video:"off"},workers:1});
