// Sets a new password for the owner's login, for when it has been lost.
// It can only be run on the computer that serves the system.
import { adminConnection, ask, heading, say, stop } from "./common.mjs";

heading("New password for the owner's login");
const db = adminConnection();
const { default: postgres } = await import("postgres");
const { default: bcrypt } = await import("bcryptjs");

const sql = postgres({ ...db, max: 1, onnotice: () => {} });
try {
  const owners = await sql`
    select id, username from users where is_platform_admin order by created_at
  `;
  if (owners.length === 0) {
    stop("There is no owner's login yet. Double-click office-install first.");
  }
  let owner = owners[0];
  if (owners.length > 1) {
    say(`Owner logins: ${owners.map((item) => item.username).join(", ")}`);
    const name = (await ask("Which one", owner.username)).toLowerCase();
    owner = owners.find((item) => item.username === name);
    if (!owner) stop("That is not one of them.");
  }

  const password =
    process.env.OFFICE_OWNER_PASSWORD ??
    (await ask(`New password for "${owner.username}" (8 characters or more)`));
  if (password.length < 8)
    stop("The password needs 8 characters or more. Nothing was changed.");

  await sql`
    update users set password_hash = ${await bcrypt.hash(password, 12)}
    where id = ${owner.id}
  `;
  say();
  say(`Done. "${owner.username}" signs in with the new password from now on.`);
} finally {
  await sql.end();
}
