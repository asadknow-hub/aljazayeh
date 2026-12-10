// Sets the system up on the office computer that will serve it: installs
// what it needs, creates its database and settings, creates the owner's
// login and prepares it to run. Safe to run again: it keeps what is there.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  DATABASE_NAME,
  ENV_FILE,
  ROOT,
  ask,
  connectionOf,
  heading,
  isRunning,
  npm,
  readSettings,
  say,
  script,
  stop,
} from "./common.mjs";

const major = Number(process.versions.node.split(".")[0]);
if (major < 22) {
  stop(
    `This computer has Node.js ${process.versions.node}. The system needs version 22 or newer: install the LTS version from nodejs.org, then start this again.`,
  );
}
if (await isRunning()) {
  stop("The system is running. Close its window first, then start this again.");
}

heading("1 of 4  Installing what it needs (this takes a few minutes)");
if (!npm(["install", "--no-fund", "--no-audit"])) {
  stop("Could not install. Is this computer connected to the internet?");
}
const { default: postgres } = await import("postgres");

heading("2 of 4  The database");
let settings = readSettings();
if (settings?.DATABASE_URL_ADMIN) {
  say("Already set up on this computer; its settings are kept.");
} else {
  settings = await createSettings();
}
if (!script("src/db/migrate.ts")) {
  stop(
    "The database could not be prepared. Copy the text above and send it to whoever looks after the system.",
  );
}

heading("3 of 4  The owner's login");
await createOwner();

heading("4 of 4  Preparing the system (this takes a few minutes)");
fs.rmSync(path.join(ROOT, ".next"), { recursive: true, force: true });
if (!npm(["run", "build"])) {
  stop(
    "The system could not be prepared. Copy the text above and send it to whoever looks after the system.",
  );
}

say();
say("Done. Double-click office-start to start the system.");

/** Ask for the PostgreSQL password, create the database, write .env.local. */
async function createSettings() {
  const host = process.env.PGHOST || "localhost";
  const port = process.env.PGPORT || "5432";
  const user = process.env.PGUSER || "postgres";
  say(
    "PostgreSQL asked for a password when it was installed on this computer.",
  );

  let password = "";
  for (let attempt = 1; ; attempt += 1) {
    password =
      process.env.OFFICE_PG_PASSWORD ??
      (await ask(`That password (for the user "${user}")`));
    const sql = postgres({
      host,
      port,
      user,
      password,
      database: "postgres",
      max: 1,
      connect_timeout: 8,
      onnotice: () => {},
    });
    try {
      const [found] = await sql`
        select 1 from pg_database where datname = ${DATABASE_NAME}
      `;
      if (!found) {
        await sql.unsafe(`create database "${DATABASE_NAME}"`);
        say(`Created the database "${DATABASE_NAME}".`);
      } else {
        say(`The database "${DATABASE_NAME}" is already there; it is kept.`);
      }
      await sql.end();
      break;
    } catch (error) {
      await sql.end({ timeout: 1 }).catch(() => {});
      const refused = /ECONNREFUSED|ETIMEDOUT|CONNECT_TIMEOUT/.test(
        `${error.code} ${error.message}`,
      );
      say(
        refused
          ? `PostgreSQL is not answering on this computer (${host}:${port}). Is it installed and running?`
          : `PostgreSQL did not accept that: ${error.message}`,
      );
      if (attempt >= 3 || process.env.OFFICE_PG_PASSWORD !== undefined) {
        stop("Could not reach the database.");
      }
    }
  }

  const secret = () => crypto.randomBytes(32).toString("hex");
  const address = (name, pass) =>
    `postgresql://${encodeURIComponent(name)}:${encodeURIComponent(pass)}@${host}:${port}/${DATABASE_NAME}`;
  const lines = [
    "# Written by office-install. Keep this file private and include it when",
    "# you move the system to another computer.",
    "",
    "# The connection the running system uses (its own limited login).",
    `DATABASE_URL=${address("aljazayeh", secret().slice(0, 32))}`,
    "",
    "# The database owner's connection: updates, backups and restores only.",
    `DATABASE_URL_ADMIN=${address(user, password)}`,
    "",
    "# Signs the login sessions.",
    `AUTH_SECRET=${secret()}`,
    "",
    "# The office opens the system over its own network without https.",
    "ALLOW_HTTP=true",
    "",
  ];
  fs.writeFileSync(ENV_FILE, lines.join("\n"), { mode: 0o600 });
  say("Saved the settings in .env.local.");
  return readSettings();
}

/** Create the owner's login, unless the system already has one. */
async function createOwner() {
  const db = connectionOf(readSettings().DATABASE_URL_ADMIN);
  const sql = postgres({ ...db, max: 1, onnotice: () => {} });
  const [{ owners }] = await sql`
    select count(*)::int as owners from users where is_platform_admin
  `;
  await sql.end();
  if (owners > 0) {
    say("The owner's login is already there; it is kept.");
    return;
  }

  say("The owner signs in with this, sets the company up and gives everyone");
  say("else their login. Write both down and keep them safe.");
  let username = "";
  let password = "";
  for (;;) {
    username = (
      process.env.OFFICE_OWNER_USERNAME ??
      (await ask("Username for the owner", "owner"))
    )
      .trim()
      .toLowerCase();
    password =
      process.env.OFFICE_OWNER_PASSWORD ??
      (await ask("Password for the owner (8 characters or more)"));
    const problem = !/^[a-z0-9._-]{3,32}$/.test(username)
      ? "The username is 3 to 32 letters or numbers, without spaces."
      : password.length < 8
        ? "The password needs 8 characters or more."
        : password.toLowerCase() === username || password === "password"
          ? "Choose a password that is harder to guess."
          : "";
    if (!problem) break;
    say(problem);
    if (process.env.OFFICE_OWNER_PASSWORD !== undefined)
      stop("The owner's login was not created.");
  }

  const ok = script("src/db/seed.ts", {
    NODE_ENV: "production",
    OWNER_USERNAME: username,
    OWNER_PASSWORD: password,
  });
  if (!ok) stop("The owner's login could not be created.");

  // Named in the settings so that seeding again later leaves it alone and
  // never adds a second, default login.
  if (!readSettings().OWNER_USERNAME) {
    fs.appendFileSync(
      ENV_FILE,
      `\n# The owner's login name (the password is not kept here).\nOWNER_USERNAME=${username}\n`,
    );
  }
}
