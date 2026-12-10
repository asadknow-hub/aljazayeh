# AlJazayeh Internal System — Product & Architecture Overview

**AlJazayeh Internal System** (also referred to as the **360°** company platform) is a multi-company internal operations app. It is built so one login can own or join multiple companies, each company stays data-isolated, and day-to-day work (staff, reception, inquiries, approvals) happens inside a selected company.

This document describes **what the system is**, **what it does today**, **how the pieces fit together**, and **what is still shell / future work**.

---

## 1. Purpose

The product is an internal CRM + operations workspace for AlJazayeh-style companies:

- Create and switch between **companies** (organizations)
- Run **department** workspaces (Admin, Sales, Engineering, Accounts, Reception, Staff, …)
- Capture **reception visitors** and hand inquiry traffic into a locked **inquiry CRM pipeline**
- Assign people, move stages, require an approval from the **owners or a position on the organisation chart** when configured
- Maintain **staff HR** records, **vacation** requests, and a cross-department **activity log**
- Keep **company profile** and **inquiry workflow settings** configurable per company
- Keep personal **account settings** (name, email, password, salary/contract) for the logged-in user

It is not a public marketing site. It is an authenticated internal tool with tenancy and RLS as first-class design.

---

## 2. Who it’s for

| Persona | What they use |
| --- | --- |
| Owner | Creates companies |
| Company administrator | Company Settings, Inquiry Settings, staff logins, everything in the company |
| Reception | Daily attendance and the monthly attendance sheet, visitors log, vacation requests |
| Sales / Engineering / Accounts | The inquiries whose current step they handle |
| Owners and position holders (Organization chart) | Sign the company's forms in turn; approve the inquiry steps set to them |
| Management | Oversees every department; changes Company Docs |
| Staff / HR | Staff directory, profiles, salary, contracts |
| Any member | Profile `/settings`, company switcher, All Logs |

---

## 3. High-level architecture

```text
Browser (Next.js App Router UI)
        │
        ▼
Server actions / RSC pages  ── requireSession()
        │
        ▼
withTenantContext(userId)   ── sets Postgres GUC app.user_id
        │
        ▼
Drizzle queries against PostgreSQL
        │
        ▼
Row Level Security (RLS)    ── company isolation + escalation guards
```

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4 |
| Database | PostgreSQL |
| ORM / migrations | Drizzle + SQL under `drizzle/` |
| Auth | Cookie session (`aj_session`) + bcrypt password hashes |
| Tenancy | `organizations.id` (UUID) + human URL `/{ORG_CODE}` |
| App DB role | Non-owner login role (member of `aljazayeh_app`) so RLS applies |

Canonical contract for new modules: [`src/db/DEPARTMENT_CONTRACT.md`](src/db/DEPARTMENT_CONTRACT.md).

---

## 4. Companies, staff and access

### 4.1 Concepts

- **Company (organization)** — the tenant. UUID primary key; a human-facing **code** in the URL.
- **Staff member** — everyone who works for a company. HR data lives here.
- **Login (user)** — optional, linked to a staff member. A person can use a company when they have
  an **active staff record with a login** there. Setting them to Inactive cuts access at once.
- **Departments** — tags on the staff record (Management, Accounts, Reception, Sales, Engineering,
  Admin, Workers). They decide what the person can open and do.
- **Company administrator** — a flag on the staff record: company settings, workflow settings, logins.
- **Owner** — the platform-admin login. The only one that can create companies.

URL shape:

```text
/{orgCode}/admin
/{orgCode}/reception
/{orgCode}/company-settings
/settings          ← personal account (not under a company)
/login
```

Org codes are normalized lowercase (`a-z`, `0-9`, single hyphens). Reserved codes (e.g. `login`,
`settings`, `admin`, `api`) cannot be company codes.

### 4.2 Who can do what

All rules are in [`src/lib/access/access.ts`](src/lib/access/access.ts).

| Area | Who |
| --- | --- |
| Company settings, inquiry settings, the organisation chart, creating logins, making administrators | Company administrator |
| Looking at the organisation chart | Everyone in the company |
| Staff directory incl. salary and contracts, All Logs | Administrator, Management |
| Company Docs: looking | Everyone in the company |
| Company Docs: changing a paper | Administrator, Management |
| Reception (visitors, raising leave requests) | Administrator, Management, Reception |
| Signing a leave request | The holder of each signing position, in order |
| A department workspace (Admin, Sales, Accounts, Engineering) | That department, Administrator, Management |
| Seeing every inquiry | Administrator, Management, Admin department |
| Working an inquiry (fill in, move on, send back) | The department that handles its current step, Administrator |
| Assigning an inquiry | Owning department, Administrator, Management |
| Approving a stage | Whoever Inquiry Settings names: any owner, or the holder of one position on the chart |

The sidebar and the dashboard only show the pages a person can open; other pages return 404 for them.

### 4.3 Creating a company

The owner creates a company, which bootstraps:

1. The organization row
2. The creator as its first staff member: administrator, in Admin and Management
3. `organization_settings` with the creator as contact
4. Default inquiry workflow rows (invoices and the receipt → Accounts, every other step → Admin, approval off)
5. Default-company preference if the user had none

A second company repeats this independently; nothing is shared between companies.

### 4.4 Giving someone access

Staff → open the person → **Login** → choose a username and first password. An administrator can
reset the password or make the person an administrator from the same place. People change their own
password under Account.

---

## 5. The frame, the dashboard & departments

Every signed-in page sits in the same frame:

- **Sidebar (left).** The company at the top (with several companies it switches between
  them), then **Dashboard**, the **Departments** a person may open and the **Company** pages.
  A department with more than one section (Reception, Admin, Accounts, Engineering) opens to
  show its sections; choosing one changes the address to `?section=…`, so a section can be
  bookmarked and the browser's back button works. On a phone the sidebar is a drawer opened
  from the menu button.
- **Top bar.** Menu button, back to the list a page belongs to, the page's title, the clock,
  the **bell** (what is waiting for this person, the same list as My Tasks) and the person's
  name and role with **Account** and **Sign out**.
- Nothing of the frame is printed.

The company's home (`/{code}`) is the **Dashboard**. It only shows what the person may see:

- a greeting with how many things are waiting, and figures at a glance (waiting for you, open
  jobs and their quoted value, completed this month; for Reception: in today, on leave today,
  documents running out);
- **My Tasks**: jobs assigned to the person, jobs waiting in their department for someone to
  take, papers waiting for their signature, notices ready to hand over;
- for those who see jobs: jobs opened and completed by month, and open jobs by step;
- for Reception: attendance this month;
- the latest activity (All Logs) and shortcuts to every page the person may open.

| Page | Path | Sections |
| --- | --- | --- |
| Staff | `/{code}/staff` | — |
| Accounts | `/{code}/accounts` | Inquiries, Petty cash, Bank accounts |
| Reception | `/{code}/reception` | Today, Attendance, Vacation, Visitors, Courier & documents, the forms Reception raises, Notices & warnings, Phone list |
| Sales | `/{code}/sales` | Inquiries |
| Engineering Department | `/{code}/engineering` | Inquiries, Material requests |
| Admin | `/{code}/admin` | all Inquiries, Verbal work approvals |
| Organization | `/{code}/organization` | owners, departments, positions; drives signatures and approvals |
| Company Docs | `/{code}/company-docs` | every paper, where it is used, changing it |
| All Logs | `/{code}/all-logs` | — |
| Company Settings | `/{code}/company-settings` | Company, Inquiry Settings |

Each person sees only the pages they may open; the others are not in their sidebar and return
404 if typed in.

The look is defined once in `src/app/globals.css` (colours, `.btn`, `.card`, `.field`, `.seg`
for a row of choices, `.table`, `.page-title`); screens use those instead of styling
themselves, so a change there changes every screen.

Staff can also be tagged with assignable roles that are **not** home tiles: `management`, `workers` (plus the operational departments).

---

## 6. Modules in detail

### 6.1 Account / profile (`/settings`)

Personal to the logged-in user (not company-scoped):

- Name & email
- Password change
- Login activity
- Personal salary & contract records

### 6.2 Company Settings

Two sections:

1. **Company profile** — company name, phones, WhatsApp, company email, website, Instagram, Facebook, and **Who is the Admin** (the main contact person).
2. **Inquiry Settings** — Excel-style grid of locked stages with:
   - **Stages** (fixed order; cannot reorder)
   - **Handled by Department** (Sales / Admin / Engineering / Accounts)
   - **Approval Required** (checkbox)
   - **Approval Required by** (the owners, or any position on the Organization chart — enabled only when checked)
   - Vertical roadmap arrows between stage numbers

Saving the workflow map also **recomputes** `owningDepartmentKey` on open inquiries from each inquiry’s current stage. If the owning department changes, the assignee is cleared.

### 6.3 Staff

Org-scoped HR directory:

- Create / edit staff (name, contact, profession, status active/inactive, notes)
- Every employee, staff and workers alike, has an **Employee ID** that nobody
  else in the company has. Left empty it is given automatically (`EMP-0007`,
  the company's next number, never given twice); an ID that is typed is kept.
  The staff list is searched by it.
- Assign department roles (management, accounts, reception, sales, engineering, admin, workers)
- Salary & contract fields on the staff record
- Detail sections for vacation history, login and actions
- **Login** tab: give the person a username and password, reset it, or make them an administrator
- **Documents** tab: the person's papers that run out (passport, residence visa, Emirates ID,
  labour card, health insurance, driving licence) with the number and the day each expires.
  One that has run out, or will within 60 days, is pointed out on the Staff page and on
  Reception's Today, the most pressing first; within 30 days it is shown in red. The
  passport's number is the one on the profile. Table `staff_documents`.
- **Notices** tab: what the company has issued to the person (see 6.5b).

New company creators automatically get a linked Admin staff row so they can assign/approve immediately.

**When people change.** Making someone inactive, or taking them out of a department, sends
the open jobs they held in that department back to it unassigned, with a line in each job's
history, so the others there find them under "not assigned". Finished jobs keep their name.
Someone who holds a position on the Organization chart cannot be made inactive until
someone else is put in that position: forms wait for the holder's signature.

### 6.4 Reception

Sidebar sections: **Today**, Attendance, Vacation, Visitors, Courier & documents, the forms
Reception raises (Fine notices, Medical amounts, Overtime, Salary advances), Notices &
warnings and the Phone list.

**Today** is what Reception opens on, the day at a glance: how many are marked and who is not
in or came late (not marked yet, absent, half day, late, on leave); who is away, back within
three days, or going on leave within a week; visitors and calls today; staff papers that are
running out; the leave requests and forms Reception raised
that are still being signed or were rejected in the last two weeks; and what has been left
undone: earlier days of the month on which somebody has no mark (each opens Attendance on that
day), inquiries Reception sent that nobody has taken yet, things received that still wait at
Reception to be collected, and signed notices not yet handed over. Someone whose leave has
ended is listed under Leave until Reception confirms the day they returned.

**Phone list** gives Reception everyone's telephone and email, searched by name, ID or
profession. Reception cannot open Staff; numbers are changed on the staff record.

**Attendance** follows the company's paper "Employee Attendance Sheet". Reception marks each
person once a day: P (present), A (absent), HF (half day), MD or OFF (Friday is the weekly day
off). "Mark the rest Present" fills in everyone not marked yet. Two things fill in on their own:
approved leave shows as VACATION, and days before a person's joining date show as NEW JOIN.

**Public holidays** are kept from Attendance → Holidays (table `company_holidays`). On a
holiday nobody needs a mark: it shows as PH on the sheet and counts as a day off for
everyone; someone who works that day is marked as usual. Approved leave runs through a
holiday, since leave is counted in calendar days.

**Times.** Reception can note when someone came in and left ("Time" on their row). Noting a
time for someone not marked yet marks them present. Coming in later than the company's start
of the working day by more than the minutes allowed (both set in Company Settings → Working
day; 08:00 and 10 minutes to begin with) is **late**: shown on the row, on Today and counted
as late days on the monthly staff report. Someone marked absent or off has no times.

The **monthly sheet** (`/{code}/reception/attendance`) is laid out like the paper form, one for
Workers and one for Office staff, and prints on one A4 landscape page. Totals count P, OFF and MD
as present days; A, vacation and days before joining as absent days; half days separately. Notes
printed under the sheet are set in Company Settings → Printed forms.

The **monthly staff report** (`/{code}/reception/report`) puts the month for every employee on
one sheet: present, absent, half and leave days, days not marked, late days, overtime hours,
fines, the employee's 30% of medical bills and salary advances. It is what the salaries are
worked out from, so only approved forms count, each in the month it is about (overtime by the
day worked, a medical bill by its date, a fine or a salary advance by the day it was raised);
forms still being signed are
counted in a note under the sheet. The overtime amount is a column only for those who may see
pay (`can.seeOvertimePay`). Code: `src/lib/reception/report.ts`.

**Visitors** is the register of everyone who comes to the door or calls: walk-in or phone
call, name, company, phone, who they came to see, purpose (inquiry, progress update, general
visit, interview), time and notes. An entry can be corrected, and one made by mistake removed;
the list is searched and filtered (today, this month, all), and the **monthly register**
(`/{code}/reception/visitors`) prints on A4 landscape.

If the purpose is **Inquiry**, the system starts an inquiry in the same transaction, in the
department that handles the first step, with the company, contact person, phone, notes and
channel (walk-in or phone) already on it. That inquiry shows on the home screen of everyone
in that department, under My Tasks, until one of them takes it. The register entry shows how
far the inquiry has got ("Step 2 · Quotation · with Rameez"), so Reception can answer the
customer; it stays on the register and cannot be removed. A visit that turns out to be an
inquiry starts one when its purpose is corrected.

**Courier & documents** is the register of what comes in and goes out at the front desk:
parcels, documents, cheques and samples (table `delivery_logs`, code `src/lib/deliveries`).
An entry says whether it was received or sent out, what it is, from or to whom, the courier
and tracking or cheque number, and who it is for (or who sent it). Something **received
waits at Reception** until it is handed over: "Hand over" records who took it and when, once.
What still waits is the first view of the register and is listed on Today. Entries are
corrected or removed like visitors, every step is in All Logs, and the **monthly register**
(`/{code}/reception/deliveries`) prints on A4 landscape.

### 6.5 Leave requests, signatures and My Tasks

Built from the company's paper "Leave Request Application".

- Reception raises a request on its own page (`/{code}/leave/new`): the details are typed on the
  left (employee, first and last day, type, reason, and the optional office-use fields) and the
  leave form on the right fills in as they are typed. The employee's details (designation,
  contacts, passport, joining date) come from their staff record; day count, return date,
  working duration and last return are worked out. The button is **Send for Approval**, and says
  who it goes to.
- An existing request (`/{code}/leave/{id}`) shows the same way: on the left where its approval
  stands (sent, waiting for whom, approved, rejected and why, and the list of who has signed), on
  the right the form, laid out like the paper one. Printing is a secondary button and prints
  only the form: two A4 pages with the letterhead.
- It is **signed in order**: Prepared By (whoever raised it), Foreman, Accountant, then every
  owner on the organisation chart. Each signer sees it under **My Tasks** on the company home when it
  is their turn, opens it, and approves or rejects with their **approval PIN**. Approving stamps
  their saved signature, name and the date into their box. A rejection needs a reason and ends
  the request.
- When the last box is signed the leave is approved and shows as VACATION on the attendance sheet.
- Workers have no login; the "Signature of Employee" box is signed on the printed form.

**Leave in hand.** Annual leave is earned day by day at the company's yearly entitlement
(Company Settings → Working day and leave; 30 days to begin with), from the joining date.
For leave a person already had before the system kept count, a **balance brought forward**
is entered once on their staff record (Vacation tab): the days, and the day they were counted
on; leave is then earned from that day. Approved annual leave is taken off in calendar days;
other kinds of leave are not. The balance is shown on the staff record, for everyone under
Reception → Vacation → Balances, and on a new leave request, where "Leave available" is
filled in from it and a request for more than is in hand is pointed out (it can still be
sent: the signers decide). The arithmetic is in `src/lib/vacation/balance.ts`.

**Back from leave.** When an approved leave has ended, Reception is asked for the day the
person was back on duty (Today, and the top of Vacation). On time closes it; **late** is
flagged with the number of days on the list and in All Logs; **early** gives the unused days
back to the balance and ends the VACATION marks on the attendance sheet from that day.
The next leave form's "last return" is the day they actually came back.

**Signatures and PIN** — each person saves their signature once under Account → Signature (drawn
on screen or uploaded) and chooses a 4–6 digit PIN. Five wrong PINs lock it until a new one is
set. A signed form keeps the signature as it was at signing.

**Who signs** — the people come from the organisation chart (section 6.9). The chain of each
document type, in [`src/lib/signoffs/chains.ts`](src/lib/signoffs/chains.ts), names roles:
whoever raises it, the Admin, Foreman, Purchaser or Accountant, and "the owners". Adding a form
to the system means adding its chain there.

### 6.5a Signed internal forms

Seven more of the company's forms use the same sign-off mechanism as leave requests:

| Form | Raised in | Signed by, in order |
| --- | --- | --- |
| Fine Notice | Reception | Admin, Accounts, every owner |
| Medical Amount (company pays 70%, employee 30%) | Reception | Accounts, every owner |
| Petty Cash Form | Accounts workspace | Prepared By, Accounts, every owner |
| Material Request Approval Form | Engineering workspace | Foreman, Purchaser, Accounts, every owner |
| Verbal Work Approval Form (adds 5% VAT) | Admin workspace | Foreman, Purchaser, Accounts, Managing Partner, Managing Director |
| Over Time Payment Details (one sheet per day) | Reception | Prepared By, every owner, Accountant (clears it for payout) |
| Salary Advance Request | Reception | Prepared By, Accounts (verifies), every owner |

Each is raised and followed on the same kind of screen as a leave request: fields on the left,
the form filling in on the right, **Send for Approval** (`/{code}/forms/new/{type}`), then the
approval panel beside the form (`/{code}/forms/{id}`). Each gets a running reference number per
year (`FN/2026/0001`) when it is sent, appears under My Tasks for whoever signs next, and
prints like its paper version. Forms about an
employee leave a box for that employee to sign on the printed copy.

**Overtime** is filed by the day, because it is paid by the day. Reception files one sheet
for a day: each person once, with start and end time (the hours fill in from them), the job
and the client, plus a line for food. When it is sent, the system adds what each person is
paid, from the salary on their staff record: salary ÷ 30 = per day, ÷ 9 = per hour, × hours
(`src/lib/forms/overtime.ts`). The figures are kept with the sheet, so a later change of
salary does not change a sheet already filed. Someone with no salary on record is pointed
out on the sheet instead of being paid nothing. What people are paid gives away their
salary, so those columns and the total are shown only to Accounts and to whoever keeps the
staff records (`can.seeOvertimePay`); Reception sees names and hours.

A **salary advance** asks for the amount, the number of months of salary it is taken back
over (1 to 24), when it is needed and why; the paper shows what comes off each month's
salary and has a box for the employee to sign on receiving it. Approved advances are a
column of the monthly staff report. The system does not yet keep the repayments: Accounts
deducts them when salaries are prepared.

A form is **defined, not programmed**: what it asks is in
[`src/lib/forms/definitions.ts`](src/lib/forms/definitions.ts), what it prints in
[`src/lib/forms/print.ts`](src/lib/forms/print.ts) and who signs in
[`src/lib/signoffs/chains.ts`](src/lib/signoffs/chains.ts). Entering, numbering, signing and
access are shared. Adding a form of this kind for another company means adding those three entries.

### 6.5b Notices and warnings

Those who run the company (the owners and administrators) write a **notice, warning or final
warning** for an employee: a letter on the company's letterhead with a subject and a text
(`/{code}/notices/new`, reached from Reception → Notices & warnings or from the employee's
staff record). The writer **names who signs it**, in order, from the active staff who have a
login; someone on the Organization chart signs under their position, others under their
profession. The writer signs by issuing it.

It then goes round the people named, one after another, each signing with their approval PIN
from My Tasks. A signer who rejects it stops it. Once everyone has signed it is **Reception's to
hand over**: it appears on the home screen of Reception's staff, on Reception's Today and in
its list; Reception prints it, has the employee sign the box for receiving it, and records how
and when it reached them: handed over and signed for, handed over but the employee refused to
sign, or sent because the employee is not at work. Until then the owners can **withdraw** it.

Reception sees a notice only once it is signed; the employee can open their own once it has
reached them. Every step is in All Logs. Code: `src/lib/notices`, table `staff_notices`; its
signatures use the shared sign-off mechanism with signers named on the document itself
(`NamedSigners` in `src/lib/signoffs/chains.ts`).

### 6.6 All Logs

The company's activity log, newest first, for those who run the company: what was done, about
whom, and by whom. It keeps staff records (created, activated, logins), leave (requested,
approved, rejected), the signed forms (raised, each signature, rejected), notices and warnings
(issued, signed, rejected, withdrawn, delivered), visitors (logged, corrected, removed),
courier and documents (received, sent, collected, corrected, removed), returns from leave and
attendance. For attendance the sheet itself is the record of each day;
the log keeps what the sheet cannot: a mark that was changed or removed, with what it was
before, and a day that was filled in after the day itself (one line per day). The log is
filtered by kind and searched. Lines are append-only (`staff_activity_logs`; `staff_id` is
empty for a line that is about no one employee).

### 6.7 Inquiries (the core process)

An inquiry is one job, followed from the customer's first request to the
money being received. The company runs on it: work starts here, and every
commercial paper is prepared in one of its steps by the department
responsible for it.

#### The steps and their papers

| # | Step | Papers prepared in it | Numbers |
| --- | --- | --- | --- |
| 1 | Inquiry | none: the customer's details and the items with quantity and price | `INQ/2026/0001` |
| 2 | Quotation | Quotation (Commercial Quotation for an export job), two pages | `QTN/…` |
| 3 | LPO | the **customer's LPO** is uploaded with its number and date (or the job is marked as confirmed **verbally**); **our own LPO**, on the company's Purchase Order form, is an extra paper of the step when it is needed | `LPO/…` |
| 4 | Proforma Invoice | Proforma Invoice | `PI/…` |
| 5 | Job Card | Job Card; Certificate of Compliance and Coating Certificate when the job needs them | `JC/…`, `COC/…`, `CC/…` |
| 6 | Progress Invoice | Progress Invoice | `PRG/…` |
| 7 | Delivery Note | Delivery Note | `DN/…` |
| 8 | Tax Invoice | Tax Invoice | `INV/…` |
| 9 | Commercial Invoice (export jobs only) | Commercial Invoice; Packing List when needed | `CI/…`, `PL/…` |
| 9 / 10 | Receipt Voucher | Receipt Voucher; closes the inquiry | `RV/…` |

A local job has nine steps. An export job has the Commercial Invoice as
step 9 and the Receipt Voucher as step 10.

- Each step shows its paper as it prints, laid out like the company's own
  form. While the step is being filled in, a simple form is on the left and
  the paper on the right fills in as you type. Only what the company's form
  says is written by hand is asked for; everything else comes from the
  earlier steps: customer details, items, prices, and the numbers of the
  quotation, LPO, job card and delivery note.
- Numbers read `QTN/2026/0001`: the paper's code, the year, a running count
  that restarts each year. The company is not in the number; its name and
  logo are already at the top of every paper. Each company has its own
  logo, address and contact details, entered once under Company Settings,
  and Company Docs says so when they are missing.
- A step gets its number the moment the job reaches it, shown beside the
  step's name, in the step list, and as a pill at the top of the inquiry
  together with the numbers of all the other steps reached so far.
- The LPO step is about the customer's LPO: the file they sent (PDF or
  photo, up to 5 MB) is uploaded with its number and date, and that is the
  LPO the later papers quote. A job the customer confirmed **verbally** has
  nothing to upload; it records who confirmed it and, if there is one, the
  Verbal Work Approval Form number, and the later papers say "Verbal". Either
  way, ticking **We also prepare an LPO of our own** adds the company's
  Purchase Order form to the step as an extra paper. Uploaded files are kept
  with the inquiry and open from the step.
- An optional paper (certificate, packing list) gets its
  number the first time the step is saved with it switched on. **Print**
  prints the paper that is on screen and nothing else.
- Which papers a step has, what is typed on them and what is required is in
  `src/lib/inquiries/stage-forms.ts`. How each paper looks is in
  `src/components/inquiries/papers.tsx`.
- The items are listed with quantity and price on the Inquiry, given units
  and final prices on the Quotation, and ticked off on the Delivery Note.
  Other steps only add their own details to an item (a remark, a heat
  number, an HS code), so the invoice always matches the quote.
- The company's address and TRN printed on the papers are entered once
  under Company Settings.
- **Two names.** A company that issues papers under more than one name (a
  workshop name and an engineering name) adds the other one, with its logo,
  under Company Settings. Every step with papers then has a **Print under
  the name** dropdown: it starts with the name the job's earlier papers
  carry, and the papers print that name and logo. The address, telephone and
  TRN are the company's in both cases. Stored in `letterheads`; a name no
  longer used is switched off and stays on the papers that carry it.
- The quotation has **notes under its terms**: the person preparing it adds
  as many as needed, each with its own heading and text.
- The inquiry has a **client code**, typed by staff, which the job card
  prints.
- **Bank accounts** are kept by Accounts, under Accounts → Bank accounts: add,
  correct, remove, and choose the one that is used first. The quotation and
  every invoice have a **Bank account to print** dropdown; it starts with the
  account the job's earlier papers carry, or else the one used first, and the
  paper prints the chosen account's details. The details are copied onto the
  step when it is saved (`inquiry_stage_records.bank`), so a paper already
  issued keeps the account it was issued with after the account is corrected
  or removed.

#### Working a step

- The steps run across the top of the job, each with its department and its person. Under
  them, the step on view: what is filled in on the left, the paper it produces on the right.
  Notes, the less common actions and the history are below.
- Each step is handled by the department chosen in Inquiry Settings.
- Nothing can be done on a step until someone from that department is
  assigned to it.
- **Save** keeps the step as it is. **Save & Go to Next Step** also finishes
  it, and hands the inquiry to the next step's department **unassigned**.
  **Discard** drops unsaved changes.
- **Every step has its own person.** Who handled a finished step stays on
  record with that step; giving the current step to someone else changes
  only the current step. For a step still to come, whoever may assign in its
  department can **plan who handles it**: the job then arrives already in
  that person's hands instead of unassigned.
- If something required is missing, the step does not move: the missing
  places are marked in red and the first one is brought into view.
- **Send back to the previous step** needs a reason. The earlier step goes
  back to the person who handled it, and must be approved again.
- An inquiry that is not going ahead is **closed as lost** with a reason and
  can be reopened. Completing the last step marks it completed.

#### Who sees what

- **Admin → Inquiries** lists every inquiry and creates new ones.
- **Sales / Accounts / Engineering → Inquiries** list the ones whose current
  step they handle.
- Finished steps can be opened to read; steps not reached yet are locked.
- The list shows how many open inquiries sit at each step, filters (mine,
  not assigned, open / completed / lost), search, and assigning straight from
  the list.
- Inquiries assigned to a person, and steps waiting for their approval, are
  on their home screen under My Tasks.

#### Approvals

If Inquiry Settings marks a step as needing approval:

- The person handling it fills it in and presses **Send for Approval**. The
  step has to be complete to be sent. They then see that it is done and
  waiting, and can no longer change it unless they take it back with
  **Change something**.
- It appears under My Tasks for whoever must approve: every owner when the
  step is set to the owners (any one of them approves), or the holder of the
  position it is set to. They open it and press **Approve**, or
  **Ask for changes** with what has to be changed.
- Once approved, the person handling it presses **Save & Go to Next Step**.
- Changing a step after it was sent or approved undoes that; it has to be
  sent again.

#### Sources

- `admin` — created from Admin Inquiries
- `reception_visitor` — created from Reception Visitors (purpose Inquiry)

### 6.8 Company Docs

One place that lists every paper the company prepares and lets it change them
without a developer.

**The list** (`/{code}/company-docs`) is not written by hand: it is built from
the step definitions and the signed-form definitions, so a paper added to the
system appears by itself. For each step of the inquiry process it shows who
prepares it and who approves it (as set under Company Settings), and for each
paper: whether every job has it or only some, what its numbers look like, how
many jobs have it so far, and whether the company has changed it. The signed
forms are listed with where they are raised and who signs them in what order.

**One paper** (`/{code}/company-docs/steps/{step}/{paper}`): its settings on
the left, a made-up sample job on the right that shows the paper exactly as it
will print and follows every change as it is typed. Administrators and
Management can change:

- **Wording on the paper**: its title, opening lines, terms and conditions,
  certification statements, headings. An emptied text is left off the paper.
- **Details staff fill in**: whether each is asked, whether it must be filled
  in before the step moves on, and what it starts as. A detail that is
  switched off is no longer asked; its line is left out of the paper, or its
  box stays empty where the form is a table.
- **The code in its numbers** (`QTN` in `QTN/2026/0001`).

The rules that keep this safe:

1. **A finished step keeps its papers.** When a step is completed, the
   settings in force are stored with it (`inquiry_stage_records.template`).
   Later changes only reach steps that are still open, and a step sent back
   follows the current settings again.
2. **Some details are locked** (`locked` in the step definitions): the ones
   the system works from, such as the job type, the VAT rate, which LPO it
   is, and the ticks that say a certificate or packing list is needed.
3. **Settings never touch what was typed.** Switching a detail off hides it;
   an answer already given stays on record and comes back if the detail is
   switched on again.
4. **Every save is a new version** (`document_templates`, never changed or
   deleted). "Go back to this" on an earlier version, or on the built-in
   one, adds a new version with those settings.
5. **Codes never collide.** A paper cannot take a code another document has
   or has ever had. When a code changes, numbers already given keep theirs
   and the count carries on.

Only what differs from the built-in version is stored, so a paper nobody
touched follows the system as it is improved.

A signed form's page shows where it is raised, who signs it, and a sample of
it; its wording and questions are built in for now.

### 6.9 Organization

The organisation chart (`/{code}/organization`): the **owners** at the top,
**Accounts** under them, and every other department under Accounts. Each part
has positions; each position has a title and one person holding it. Everyone
in the company can look; administrators change it.

A new company starts with two owners (CEO & Managing Partner, Managing
Director), the Accountant in Accounts, Admin and Purchaser in Admin, and the
Foreman over the Workers, with nobody named.

**The paperwork takes its people from the chart.**

- **Owners**: between one and four, each with their own title. Every form
  has one box per owner, headed with the title ("Approved by Managing
  Director"), in the order the owners stand on the chart. Add an owner and
  every form still going round gets a box for them; remove one and nothing
  asks for them any more. Naming someone as an owner puts them in
  Management.
- **Positions the forms call for** (Admin, Foreman, Purchaser, Accountant):
  each can sit in any department. Take one off the chart and its box comes
  off every form; add it back and the box is there again.
- **Positions of the company's own** (say, QC Inspector): sign no form, and
  can be chosen to approve an inquiry step.
- **Inquiry steps** are approved by "the owners" (any one of them) or by one
  position. When that position is taken off the chart, the step needs no
  approval any more.

What is on the chart but empty holds work up, and the chart says so: a form
that needs an unnamed position cannot be raised, and a step it approves
cannot move on. What is not on the chart is simply not asked for.

**Removing something settles what was waiting for it.** Forms that were only
waiting for a removed position are approved there and then. A finished form
is never touched: it shows exactly the signatures it was finished with, under
the headings they were given, whatever the chart looks like later.

**Departments.** Accounts always exists. Any other department can be removed
when the company does not have it: nobody is in it, no inquiry step is
prepared by it, and it has no open inquiries. It then disappears from the
chart, the home screen, the staff form and the inquiry settings, and can be
added back at any time. New departments with their own names cannot be
created: a department's workspace, permissions and colour are part of the
system.

---

## 7. End-to-end flows

### 7.1 Reception inquiry handoff

```text
Reception → Visitors → Purpose: Inquiry (+ notes)
        │
        ▼
Starter inquiry created (stage = Inquiry, unassigned)
owning dept = Inquiry Settings mapping (default Admin)
        │
        ▼
Appears in that department’s Inquiries queue
(Admin always sees it in the full CRM list)
```

### 7.2 Work an inquiry

```text
Open inquiry → assign someone from the step's department
        │
        ▼
Fill in the step (Save as often as needed)
        │
        ▼
If the step needs approval → an owner, or the named position, approves
        │
        ▼
Save & Go to Next Step → next department, nobody assigned yet
        │
        ▼
… until the Receipt Voucher, which completes the inquiry
```

### 7.3 Multi-company day

```text
Login → pick / create company → department home
Create another company → independent settings, staff, inquiries, workflow
Profile name/email ↔ Admin contact stay linked for companies you admin
```

---

## 8. Security model (summary)

- Session cookie after login; passwords hashed with bcrypt, minimum 8 characters.
- Every server query resolves the company from the URL **for the signed-in user** and checks a rule
  from `src/lib/access/access.ts` before reading or changing anything.
- Row Level Security is the backstop underneath: it keeps companies apart, makes the audit trail
  append-only, and restricts staff records, company settings and workflow settings to the people
  allowed to change them, even for direct database access with the app's role.
- `users` rows are readable and writable only by their owner; logins for others are created and
  reset through database functions that check the caller is that company's administrator.
- A company administrator cannot reset the owner's password.
- People with history are deactivated, never deleted, so records that refer to them stay intact.
- `tests/access.test.ts` exercises these rules against a real database on every CI run.

Known gaps, planned for the deployment-hardening pass: login attempt throttling, and ending other
sessions when a password changes (sessions currently last 12 hours).

---

## 9. Data model map (major tables)

| Area | Tables |
| --- | --- |
| Identity | `users`, `user_login_events`, `user_salary`, `user_contracts`, `user_preferences` |
| Company | `organizations`, `organization_settings` |
| Staff and access | `staff_members` (login link, administrator flag), `staff_department_assignments` |
| Reception / leave | `attendance_records`, `company_holidays`, `visitor_logs`, `delivery_logs`, `vacation_requests` (with the confirmed return), leave balance brought forward on `staff_members` |
| Organisation chart | `org_positions` (owners and department positions, who holds each), `organization_settings.closed_departments` |
| Sign-offs | `document_signoffs` (append-only; each row keeps whose box it was and its heading) |
| Signed forms | `approval_forms`, `document_counters` (running numbers) |
| Bank accounts | `bank_accounts` (switched off, never deleted) |
| Names to print under | `letterheads` (the company's other names and logos) |
| Company Docs | `document_templates` (a company's versions of each paper, append-only) |
| Activity | `staff_activity_logs` |
| Inquiry CRM | `inquiry_workflow_settings`, `inquiries`, `inquiry_stage_records`, `inquiry_line_items`, `inquiry_stage_events`, `inquiry_comments`, `inquiry_stage_approvals` |

Schema and RLS policies: [`src/db/schema.ts`](src/db/schema.ts)  
SQL access functions: [`drizzle/0000_access_functions.sql`](drizzle/0000_access_functions.sql)

---

## 10. Important code areas

| Concern | Location |
| --- | --- |
| Org create / list / default | `src/lib/org/` |
| Company + Inquiry Settings | `src/lib/company-settings/` |
| Inquiries: the steps and their rules | `src/lib/inquiries/` |
| What each inquiry step asks | `src/lib/inquiries/stage-forms.ts` |
| Company Docs: the list, a company's settings, the sample job | `src/lib/company-docs/` |
| Organisation chart: positions, owners, departments in use | `src/lib/organization/` |
| Who signs which form, who approves a step | `src/lib/signoffs/chains.ts`, `src/lib/inquiries/approvers.ts` |
| Look of the screens (buttons, fields, cards, colours) | `src/app/globals.css`, `src/lib/departments/colors.ts` |
| Visitors | `src/lib/visitors/` |
| Staff / vacation / activity | `src/lib/staff/`, `src/lib/vacation/`, `src/lib/activity/` |
| Profile | `src/lib/profile/` |
| Department catalog | `src/lib/departments/catalog.ts` |
| Department workspaces (Admin, Sales, Accounts, Engineering) | `src/app/(app)/[orgCode]/[dept]/` |
| App routes | `src/app/(app)/[orgCode]/...` |
| Migrations | `drizzle/` (generated from the schema) |

---

## 11. Local run (brief)

See [`README.md`](README.md) for full setup. Short version:

```bash
npm install
npm run db:setup
npm run dev
```

Default seed login (first seed only creates; later seeds do not overwrite identity): `admin` / `admin`.

Env essentials:

- `DATABASE_URL` — app role (RLS applies)
- `DATABASE_URL_ADMIN` — migrate / seed
- `AUTH_SECRET` — session signing
- `ALLOW_HTTP=true` — only where the system is served over plain http inside an office
  network; without it the sign-in cookie is kept to https and nobody can stay signed in

**In the client's office** nothing above is typed by hand. The `office-*.cmd` launchers in
the project folder (code in `scripts/office/`) install, start, back up, restore and update
the system on one Windows computer that serves the rest of the office; an office install
has no demo data and no `admin` / `admin`. See [`docs/HANDOVER.md`](docs/HANDOVER.md), and
[`docs/USER-GUIDE.md`](docs/USER-GUIDE.md) for the screens.

---

## 12. What is intentionally not done yet

- Customers as records (TRN, address, credit limit) shared between inquiries. Today they are
  typed on each inquiry, and the credit summary on the tax invoice is typed by Accounts.
- The proforma invoice, progress invoice and receipt voucher follow the tax invoice's layout
  until the company's own forms for them are provided.
- Signatures and the stamp on customer documents are put on by hand after printing.
- Per-company workflows: the nine steps are the same for every company.
- Company Docs changes wording, details and number codes. It does not move
  things around on a paper, add new details or columns, or change the signed
  forms.
- Labour card (daily in/out, overtime and the monthly pay summary).
- Personal Salary / Contract under Account duplicate the HR record and will be replaced by a
  read-only view of it.
- Ending other sessions when a password changes.
- Email / WhatsApp sending; file attachments other than the customer's LPO.

---

## 13. Design principles the codebase tries to keep

1. **Company is the tenant** — never authorize from URL code alone.
2. **Modules are org-scoped** — new tables get `organization_id` + RLS in the same change.
3. **Inquiry stages are locked** — configuration changes ownership/approvals, not the pipeline order.
4. **Assignment before work** — assign unlocks edit / comments / approve / move.
5. **Settings should mean something** — Inquiry Settings drive queues, ownership, and approval gates.
6. **New companies replicate structure** — settings, workflow defaults and the creator as administrator bootstrap together.

---

## 14. One-sentence pitch

**AlJazayeh Internal System is a multi-company, RLS-secured 360° operations platform where reception, departments, and admin share one inquiry pipeline — configurable per company, assignable per stage, and approvable by the owners or a named position when a step needs it.**
