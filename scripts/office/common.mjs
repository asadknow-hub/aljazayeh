// Shared by the office scripts: the settings file, the database tools and a
// few small helpers. Plain Node, so it runs before anything is installed.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

/** The folder the system lives in. */
export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
export const ENV_FILE = path.join(ROOT, ".env.local");
export const BACKUP_DIR = path.join(ROOT, "backups");
export const PORT = Number(process.env.PORT) || 3000;
export const DATABASE_NAME = "aljazayeh";

export function say(text = "") {
  console.log(text);
}

export function heading(text) {
  say();
  say(`=== ${text} ===`);
}

/** Stop with a message a person can act on, not a stack trace. */
export function stop(message) {
  say();
  say(`STOPPED: ${message}`);
  process.exit(1);
}

/** Ask a question on the screen; an empty answer takes the default. */
export async function ask(question, fallback = "") {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const answer = (
      await rl.question(
        fallback ? `${question} [${fallback}]: ` : `${question}: `,
      )
    ).trim();
    return answer || fallback;
  } finally {
    rl.close();
  }
}

/** The settings in .env.local, or null when the system is not set up yet. */
export function readSettings() {
  if (!fs.existsSync(ENV_FILE)) return null;
  const settings = {};
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && !line.trim().startsWith("#")) {
      settings[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
  return settings;
}

/** The pieces of a postgresql:// address, as the database tools want them. */
export function connectionOf(url) {
  const parsed = new URL(url);
  return {
    host: parsed.hostname || "localhost",
    port: parsed.port || "5432",
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.replace(/^\//, "")),
  };
}

/** The owner connection of the database, from the settings. */
export function adminConnection() {
  const settings = readSettings();
  if (!settings?.DATABASE_URL_ADMIN) {
    stop(
      "The system is not set up on this computer yet. Double-click office-install first.",
    );
  }
  return connectionOf(settings.DATABASE_URL_ADMIN);
}

/**
 * Where a PostgreSQL tool (pg_dump, pg_restore) is. On Windows they are not
 * on the PATH after a normal installation, so the newest PostgreSQL folder
 * is looked in as well.
 */
export function databaseTool(name) {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  const folders = [];
  if (process.env.PG_BIN) folders.push(process.env.PG_BIN);
  if (process.platform === "win32") {
    for (const base of [
      process.env.ProgramFiles,
      process.env["ProgramFiles(x86)"],
    ]) {
      const home = base && path.join(base, "PostgreSQL");
      if (!home || !fs.existsSync(home)) continue;
      const versions = fs
        .readdirSync(home)
        .sort((a, b) => parseFloat(b) - parseFloat(a));
      for (const version of versions)
        folders.push(path.join(home, version, "bin"));
    }
  }
  for (const folder of folders) {
    const candidate = path.join(folder, exe);
    if (fs.existsSync(candidate)) return candidate;
  }
  const onPath = spawnSync(exe, ["--version"], { encoding: "utf8" });
  if (onPath.status === 0) return exe;
  stop(
    `Could not find ${exe}. It comes with PostgreSQL. If PostgreSQL is installed in an unusual ` +
      "folder, set PG_BIN to its bin folder and try again.",
  );
}

/** Run a program and show what it prints. Returns true when it worked. */
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: "inherit",
    ...options,
    env: { ...process.env, ...options.env },
  });
  return result.status === 0;
}

/** Run npm, which on Windows is a .cmd file and needs a shell. */
export function npm(args) {
  return run("npm", args, { shell: process.platform === "win32" });
}

/** Run one of the system's own TypeScript scripts (migrate, seed). */
export function script(file, env = {}) {
  return run(
    process.execPath,
    [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), file],
    { env },
  );
}

/** Is something already answering on the system's port? */
export function isRunning() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port: PORT });
    socket.setTimeout(1500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    const no = () => {
      socket.destroy();
      resolve(false);
    };
    socket.once("error", no);
    socket.once("timeout", no);
  });
}

/** The addresses other computers in the office can open. */
export function officeAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((item) => item && item.family === "IPv4" && !item.internal)
    .map((item) => `http://${item.address}:${PORT}`);
}

/** 2026-12-10_17-30, in this computer's own time. */
export function stamp(date = new Date()) {
  const two = (value) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}` +
    `_${two(date.getHours())}-${two(date.getMinutes())}`
  );
}
