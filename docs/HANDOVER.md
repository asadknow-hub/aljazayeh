# AlJazayeh — Handover guide

For whoever looks after the system in the office. It covers putting the system on the office
computer, starting it, the first day, backups, updates and what to do when something goes wrong.
How to *use* the system is in the [User guide](USER-GUIDE.md).

## 1. How it works in the office

One computer in the office **serves** the system. Everyone else opens it in their browser
(Chrome or Edge) from their own computer, over the office network. Nothing is installed on the
other computers.

- The serving computer must be **switched on** and the system **started** for anyone to use it.
- Everything is kept on that computer, in its database. Nothing is sent to the internet.
- It is reachable **inside the office network only**, not from home or from a phone on mobile data.

## 2. What the serving computer needs

| | |
| --- | --- |
| Windows | Windows 10 or 11, 8 GB of memory or more, on the office network by cable if possible |
| PostgreSQL | Version 16 or newer, from postgresql.org. During its installation it asks for a **password for the user "postgres"**: choose one and write it down. Leave the port at 5432. |
| Node.js | Version 22 or newer ("LTS"), from nodejs.org. Accept what the installer suggests. |
| Internet | Needed while installing and updating. Not needed to use the system. |

## 3. Installing (once)

1. Install PostgreSQL and Node.js as above. Restart the computer.
2. Unzip the system into a folder that stays put, for example `C:\AlJazayeh`.
3. In that folder, double-click **`office-install`**. It:
   - installs what the system needs (a few minutes);
   - asks for the **PostgreSQL password** from step 1 and creates the system's database;
   - asks for a **username and password for the owner**. The owner sets the company up and gives
     everyone else their login. Write both down;
   - prepares the system to run (a few minutes).
4. When it says **Done**, double-click **`office-start`**.

Running `office-install` again is safe: it keeps the database, the settings and the owner's login.

## 4. Starting and stopping

- **Start:** double-click **`office-start`**. A black window opens and the browser follows.
  **Keep the window open**: closing it stops the system for everyone.
- The window shows two addresses:
  - `http://localhost:3000` — on the serving computer itself;
  - `http://192.168.x.x:3000` — **the address everyone else types** in their browser. Save it as
    a bookmark on each computer.
- The first time, Windows asks whether to allow access through the firewall: tick **Private
  networks** and press **Allow**. Without this the other computers cannot reach it.
- **Stop:** close the black window.

**To start it by itself when the computer is switched on:** press `Windows + R`, type
`shell:startup`, press Enter, and put a shortcut to `office-start` in the folder that opens.

**If the address changes** (the other computers suddenly cannot open it): the router gave the
serving computer a new number. Read the new address in the black window, or ask whoever looks
after the network to give this computer a fixed address.

## 5. The first day

Sign in as the owner on the serving computer, then, in this order:

1. **Add company** — its name as on the trade licence.
2. **Company Settings** — telephone, email, address, TRN, logo and letterhead (they are printed
   on every paper), when the working day starts and how many days of leave a year earns.
3. **Staff** — add everyone, with profession, joining date and departments. A person's
   departments decide what they can open.
4. **Logins** — open a person, tab **Login**, and give them a username and password. Only people
   who use the system need one. Tick *Company administrator* for those who may change settings
   and logins.
5. **Organization** — the owners and who holds which position. The signature boxes on every form
   and the approvals of the inquiry steps come from here.
6. **Signatures and PINs** — everyone who signs papers opens their own **Account** (top right),
   tab **Signature**, draws their signature and chooses an approval PIN.
7. **Company Settings → Inquiry Settings** — which department handles each step of a job and
   which steps need approval.
8. **Accounts → Bank accounts** — the accounts printed on quotations and invoices.
9. **Leave already in hand** — for each employee, under Staff → the person → **Vacation**, enter
   the balance brought forward, so that leave balances start from the right number.

Then tell everyone the address from section 4 and their username and password. Each person
should change their password under **Account** the first time they sign in.

## 6. Backups

A backup is one file with **everything**: staff, attendance, forms, jobs, uploaded files, logins.

- **Make one:** double-click **`office-backup`**. The file appears in the `backups` folder, named
  by date and time. The system can stay running.
- **Every day by itself:** open *Task Scheduler* → *Create Basic Task* → Daily, at a time the
  computer is on → *Start a program* → browse to `office-backup` in the system's folder.
- **Keep copies somewhere else.** A backup kept only on this computer is lost with this
  computer. Copy the `backups` folder to a USB disk or a cloud drive every week.
- Old backups are never deleted by the system. Delete the oldest by hand when the folder grows.

**Putting a backup back:** close the black window, double-click **`office-restore`**, choose the
backup by its number and type `RESTORE`. Everything entered after that backup is replaced; how
it was just before is saved first (a file ending in `before-restore`), so it can be undone.

## 7. Updating to a new version

1. Close the black window.
2. If the new version came as a zip: unzip it **over** the same folder, replacing the files. The
   settings (`.env.local`) and the `backups` folder are not in the zip and stay as they are.
3. Double-click **`office-update`**. It saves a backup, updates the database and prepares the
   new version. The data is kept.
4. Double-click **`office-start`**.

## 8. Moving to another computer

1. On the old computer: `office-backup`, then copy the `backups` folder to a USB disk.
2. On the new computer: sections 2 and 3 (install), then copy the `backups` folder into the
   system's folder.
3. Double-click **`office-restore`** and choose the newest backup. Staff, papers and logins are
   all back, with their passwords.

## 9. Passwords

- **Someone forgot theirs:** a company administrator opens Staff → the person → **Login** and sets
  a new one.
- **The owner forgot theirs:** on the serving computer, double-click **`office-owner-password`**.
- The file `.env.local` in the system's folder holds the database password. Keep the folder
  away from people who should not have it, and include that file when asked for "the settings".

## 10. When something goes wrong

| What you see | What to do |
| --- | --- |
| Other computers cannot open the address | Is the black window open on the serving computer? Is the address still the one in that window? Was the firewall question answered with *Allow* (section 4)? Are both computers on the same network? |
| `office-start` says it is already running | It is. Open the address in the browser. |
| `office-start` says it has not been prepared | Double-click `office-update`, then `office-start`. |
| "PostgreSQL is not answering" | Restart the computer. If it stays, open *Services*, find *postgresql* and start it. |
| "PostgreSQL did not accept that" during install | The password typed is not the one chosen when PostgreSQL was installed. |
| Could not install / get the new version | The computer has no internet at the moment. |
| A page looks broken after an update | Press `Ctrl + F5` in the browser. |
| Anything else | Copy the text in the black window and send it to whoever maintains the system. |

## 11. Good to know

- **Inside the office only, and not encrypted on the wire.** The system is opened with `http://`
  on the office network. That is normal for a system that never leaves the office, but it means
  it must not be opened to the internet as it is. Reaching it from outside needs `https` and a
  proper setup first.
- **Only the files named `office-…` are used on the office's serving computer.** The
  developer's own launcher (`start-windows`) is left out of the office pack: it loads sample
  data and must never be run on the office computer.
- **Tested how:** installing, starting, signing in from another address, backing up, restoring
  and updating were each run from start to finish on a test machine. The small Windows files
  that launch them (`office-….cmd`) could not be run on Windows before handover, so do the
  first installation together with the developer.
