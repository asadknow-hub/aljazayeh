// Starts the system for the office: this computer serves it, the other
// computers on the same network open it in their browser.
import fs from "node:fs";
import path from "node:path";
import {
  PORT,
  ROOT,
  heading,
  isRunning,
  officeAddresses,
  readSettings,
  run,
  say,
  stop,
} from "./common.mjs";

if (!readSettings()) {
  stop(
    "The system is not set up on this computer yet. Double-click office-install first.",
  );
}
if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
  stop(
    "The system has not been prepared yet. Double-click office-install (or office-update) first.",
  );
}
if (await isRunning()) {
  stop(`It is already running. Open http://localhost:${PORT} in the browser.`);
}

heading("AlJazayeh is starting");
say("Keep this window open. Closing it stops the system for everyone.");
say();
say(`On this computer:        http://localhost:${PORT}`);
for (const address of officeAddresses()) {
  say(`From the other computers: ${address}`);
}
say();

run(process.execPath, [
  path.join(ROOT, "node_modules", "next", "dist", "bin", "next"),
  "start",
  "-H",
  "0.0.0.0",
  "-p",
  String(PORT),
]);
