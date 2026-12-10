// Puts the system back to how it was when a backup was made. Everything
// entered after that backup is replaced, so the present state is saved first.
import {
  adminConnection,
  ask,
  databaseTool,
  heading,
  isRunning,
  run,
  say,
  stop,
} from "./common.mjs";
import { backup, listBackups } from "./backup.mjs";

heading("Restore from a backup");

if (await isRunning()) {
  stop(
    "The system is running. Close its window (the one that says to keep it open), then start this again.",
  );
}

const backups = listBackups();
if (backups.length === 0) {
  stop('There are no backups in the "backups" folder.');
}

const shown = backups.slice(0, 20);
shown.forEach((item, index) => {
  const megabytes = (item.size / 1024 / 1024).toFixed(1);
  say(`  ${String(index + 1).padStart(2)}. ${item.name}  (${megabytes} MB)`);
});
if (backups.length > shown.length) {
  say(`  ...and ${backups.length - shown.length} older ones.`);
}

const preset = process.env.OFFICE_RESTORE_FILE;
const choice = preset
  ? shown.findIndex((item) => item.name === preset) + 1
  : Number(await ask("Which one? Type its number", "1"));
const chosen = shown[choice - 1];
if (!chosen) stop("That is not one of the numbers in the list.");

say();
say(`This puts everything back to: ${chosen.name}`);
say("Whatever was entered after that backup will be gone from the system.");
say("How it is now is saved first, so this can be undone.");
const sure =
  process.env.OFFICE_RESTORE_CONFIRM ?? (await ask("Type RESTORE to go ahead"));
if (sure !== "RESTORE") stop("Nothing was changed.");

heading("Saving how it is now");
say(`Saved: ${backup("before-restore")}`);

heading("Restoring");
const db = adminConnection();
const ok = run(
  databaseTool("pg_restore"),
  [
    "--clean",
    "--if-exists",
    "--single-transaction",
    `--host=${db.host}`,
    `--port=${db.port}`,
    `--username=${db.user}`,
    "--no-password",
    `--dbname=${db.database}`,
    chosen.file,
  ],
  { env: { PGPASSWORD: db.password } },
);
if (!ok) {
  stop(
    "The restore did not go through, and nothing was changed. Copy the text above and send it to whoever looks after the system.",
  );
}

say();
say(`Done. The system is as it was at ${chosen.name}.`);
say("Start it again with office-start.");
