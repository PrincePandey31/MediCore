import "dotenv/config";
import { createApp } from "./app.js";
import { readConfig } from "./config/env.js";

import { createDependencies } from "./config/dependencies.js";

const config = readConfig();
if (!config.JWT_SECRET) throw new Error("JWT_SECRET is required; run scripts/phase03/setup-env.ps1");
const dependencies = createDependencies(config);
const server = createApp(config, dependencies.ready, dependencies.prisma).listen(config.PORT, config.HOST, () => {
  console.log(JSON.stringify({ level: "info", event: "api_started", port: config.PORT, host: config.HOST }));
});
server.on("error", (err: NodeJS.ErrnoException) => {
  console.error(JSON.stringify({ level: "error", event: "listen_failed", code: err.code }));
  process.exit(1);
});
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 5000);
  timeout.unref();
  server.close(async (err) => {
    try { await dependencies.close(); clearTimeout(timeout); process.exit(err ? 1 : 0); }
    catch { process.exit(1); }
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
