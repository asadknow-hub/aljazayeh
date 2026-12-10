// Saves everything the system holds (staff, attendance, forms, inquiries,
// uploaded files, logins) into one file in the "backups" folder.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  BACKUP_DIR,
  adminConnection,
  databaseTool,
  heading,
  run,
  say,
  stamp,
  stop,
} from "./common.mjs";

/** Make a backup now. Returns the file it wrote. */
export function backup(label = "") {
  const db = adminConnection();
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  let file = path.join(
    BACKUP_DIR,
    `aljazayeh_${stamp()}${label ? `_${label}` : ""}.backup`,
  );
  for (let copy = 2; fs.existsSync(file); copy += 1) {
    file = file.replace(/(_\d+)?\.backup$/, `_${copy}.backup`);
  }

  const ok = run(
    databaseTool("pg_dump"),
    [
      "--format=custom",
      `--file=${file}`,
      `--host=${db.host}`,
      `--port=${db.port}`,
      `--username=${db.user}`,
      "--no-password",
      db.database,
    ],
    { env: { PGPASSWORD: db.password } },
  );
  if (!ok || !fs.existsSync(file) || fs.statSync(file).size === 0) {
    if (fs.existsSync(file)) fs.rmSync(file);
    stop("The backup could not be made. Is PostgreSQL running?");
  }
  return file;
}

/** The backups there are, newest first. */
export function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.endsWith(".backup"))
    .map((name) => {
      const file = path.join(BACKUP_DIR, name);
      const stats = fs.statSync(file);
      return { name, file, size: stats.size, time: stats.mtimeMs };
    })
    .sort((a, b) => b.time - a.time);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  heading("Backing up");
  const file = backup();
  const megabytes = (fs.statSync(file).size / 1024 / 1024).toFixed(1);
  say(`Saved: ${file} (${megabytes} MB)`);
  say(`There are now ${listBackups().length} backups in ${BACKUP_DIR}.`);
  say("Copy this folder to a USB disk or a cloud drive from time to time:");
  say("a backup kept only on this computer is lost with this computer.");
}
