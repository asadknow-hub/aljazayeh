// Brings the system on the office computer up to the newest version it has
// been given, after saving a backup. The data is kept.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  ROOT,
  heading,
  isRunning,
  npm,
  readSettings,
  run,
  say,
  script,
  stop,
} from "./common.mjs";
import { backup } from "./backup.mjs";

if (!readSettings()) {
  stop(
    "The system is not set up on this computer yet. Double-click office-install first.",
  );
}
if (await isRunning()) {
  stop("The system is running. Close its window first, then start this again.");
}

heading("1 of 4  Saving a backup first");
say(`Saved: ${backup("before-update")}`);

heading("2 of 4  Getting the new version");
const hasGit =
  fs.existsSync(path.join(ROOT, ".git")) &&
  spawnSync("git", ["--version"], { encoding: "utf8" }).status === 0;
if (hasGit) {
  if (!run("git", ["pull", "--ff-only"])) {
    stop(
      "Could not get the new version. Is this computer connected to the internet?",
    );
  }
} else {
  say("Using the files that are in this folder now.");
}
if (!npm(["install", "--no-fund", "--no-audit"])) {
  stop("Could not install. Is this computer connected to the internet?");
}

heading("3 of 4  Updating the database");
if (!script("src/db/migrate.ts")) {
  stop(
    "The database could not be updated. Nothing is lost: the backup above was made first. Copy the text above and send it to whoever looks after the system.",
  );
}

heading("4 of 4  Preparing the system (this takes a few minutes)");
fs.rmSync(path.join(ROOT, ".next"), { recursive: true, force: true });
if (!npm(["run", "build"])) {
  stop(
    "The system could not be prepared. Copy the text above and send it to whoever looks after the system.",
  );
}

say();
say("Done. Double-click office-start to start the system.");
