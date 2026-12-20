import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.mjs/,
  timeout: 90_000,
  workers: 2,
  use: {
    baseURL: process.env.BASE || "http://127.0.0.1:9124",
    launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  },
});
