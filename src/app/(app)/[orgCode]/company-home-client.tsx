"use client";

import Link from "next/link";
import {
  JobsByMonthChart,
  JobsByStep,
  ShareRing,
} from "@/components/dashboard/charts";
import { StatTile, TileIcon } from "@/components/dashboard/stat-tile";
import { DepartmentIcon } from "@/components/departments/department-icons";
import { usePageTitle } from "@/components/providers/page-title-provider";
import { activityCategoryLabel } from "@/lib/activity/types";
import type { Dashboard } from "@/lib/dashboard/types";
import {
  formatFriendlyDate,
  formatFriendlyDateTime,
} from "@/lib/datetime/format";
import { departmentPath, type Department } from "@/lib/departments/catalog";
import { formatMoney } from "@/lib/inquiries/stage-forms";
import type { MyTask } from "@/lib/tasks/types";

type CompanyHomeClientProps = {
  org: { name: string; code: string };
  firstName: string;
  /** Departments this person is allowed to open. */
  tiles: Department[];
  /** Work waiting on this person: their inquiries and documents to sign. */
  tasks: MyTask[];
  dashboard: Dashboard;
};

const TASK_TONES: Record<MyTask["kind"], string> = {
  job: "bg-[#f1efff] text-[#6a5af9]",
  leave: "bg-[#e6f7f1] text-[#12a67a]",
  form: "bg-[#fff4e5] text-[#d97a06]",
  notice: "bg-[#ffecef] text-[#e5486a]",
};
const TASK_LABELS: Record<MyTask["kind"], string> = {
  job: "Job",
  leave: "Leave",
  form: "Form",
  notice: "Notice",
};

const ICON = {
  tasks: "M8.5 6.5h11M8.5 12h11M8.5 17.5h11M4 6.5h.5M4 12h.5M4 17.5h.5",
  jobs: "M4 8.5c0-1.1.9-2 2-2h12c1.1 0 2 .9 2 2v9c0 1.1-.9 2-2 2H6c-1.1 0-2-.9-2-2v-9ZM9 6.5v-1c0-.6.4-1 1-1h4c.6 0 1 .4 1 1v1M4 12.5h16",
  value:
    "M12 3.5v17M16 7.5c-.7-1.2-2.2-2-4-2-2.2 0-4 1.2-4 3s1.8 2.7 4 3 4 1.2 4 3-1.8 3-4 3c-1.8 0-3.3-.8-4-2",
  people:
    "M9 11.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM3 19.5c1-3 3.2-4.5 6-4.5s5 1.5 6 4.5M16 5.5a3 3 0 0 1 0 5.8M18 15.3c1.6.6 2.6 2 3 4.2",
  leave:
    "M6.5 4v3M17.5 4v3M4.5 9.5h15M6 6h12c.8 0 1.5.7 1.5 1.5v10c0 .8-.7 1.5-1.5 1.5H6c-.8 0-1.5-.7-1.5-1.5v-10C4.5 6.7 5.2 6 6 6Z",
  paper:
    "M7 3.5h7l4.5 4.5v11c0 .8-.7 1.5-1.5 1.5H7c-.8 0-1.5-.7-1.5-1.5V5c0-.8.7-1.5 1.5-1.5ZM14 3.5V8h4.5M12 11.5v4M12 18h.01",
  done: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM8.5 12.2l2.4 2.4 4.6-5",
};

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const days = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;

export function CompanyHomeClient({
  org,
  firstName,
  tiles,
  tasks,
  dashboard,
}: CompanyHomeClientProps) {
  usePageTitle("Dashboard");
  const { jobs, attendance, activity } = dashboard;
  const base = `/${org.code}`;
  // Where the jobs are opened from: Admin sees them all.
  const jobsHref = tiles.some((tile) => tile.key === "admin")
    ? `${base}/admin`
    : (tiles
        .map((tile) => tile.key)
        .filter((key) => ["sales", "engineering", "accounts"].includes(key))
        .map((key) => `${base}/${key}`)[0] ?? base);

  const stats = [
    <StatTile
      key="tasks"
      label="Waiting for you"
      value={String(tasks.length)}
      note={
        tasks.length === 0
          ? "Nothing to do right now"
          : "To open, approve or sign"
      }
      tone="violet"
      icon={<TileIcon d={ICON.tasks} />}
      href="#my-tasks"
    />,
    ...(jobs
      ? [
          <StatTile
            key="open"
            label={
              jobs.scope === "company" ? "Open jobs" : "Open jobs with you"
            }
            value={String(jobs.open)}
            note={
              jobs.overdue > 0 ? (
                <span className="font-medium text-[#d92d45]">
                  {jobs.overdue} past the date needed
                </span>
              ) : (
                "None past the date needed"
              )
            }
            tone="sky"
            icon={<TileIcon d={ICON.jobs} />}
            href={jobsHref}
          />,
          <StatTile
            key="value"
            label="Value of open jobs"
            value={formatMoney(jobs.openValue)}
            note="AED, as quoted so far"
            tone="teal"
            icon={<TileIcon d={ICON.value} />}
          />,
        ]
      : []),
    ...(attendance
      ? [
          <StatTile
            key="in"
            label="In today"
            value={`${attendance.present} of ${attendance.total}`}
            note={
              attendance.holiday
                ? `Public holiday: ${attendance.holiday}`
                : attendance.weeklyOff
                  ? "Weekly day off"
                  : attendance.marked < attendance.total
                    ? `${attendance.total - attendance.marked} not marked yet`
                    : `${attendance.absent} absent · ${attendance.late} late`
            }
            tone="amber"
            icon={<TileIcon d={ICON.people} />}
            href={`${base}/reception?section=attendance`}
          />,
        ]
      : []),
    ...(jobs
      ? [
          <StatTile
            key="done"
            label="Completed this month"
            value={String(jobs.completedThisMonth)}
            note={`${jobs.unassigned} open with nobody on them`}
            tone="teal"
            icon={<TileIcon d={ICON.done} />}
            href={jobsHref}
          />,
        ]
      : []),
    ...(attendance
      ? [
          <StatTile
            key="leave"
            label="On leave today"
            value={String(attendance.onLeave)}
            note="Approved leave"
            tone="teal"
            icon={<TileIcon d={ICON.leave} />}
            href={`${base}/reception?section=vacation`}
          />,
          <StatTile
            key="papers"
            label="Documents running out"
            value={String(attendance.documentsRunningOut)}
            note="Within 60 days, or already"
            tone="rose"
            icon={<TileIcon d={ICON.paper} />}
            href={`${base}/reception`}
          />,
        ]
      : []),
  ].slice(0, 4);

  const monthDays = attendance
    ? attendance.month.present +
      attendance.month.absent +
      attendance.month.half +
      attendance.month.leave
    : 0;

  return (
    <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#6a5af9] via-[#7a63fb] to-[#9a6bff] px-6 py-6 text-white shadow-[0_18px_36px_-20px_rgba(106,90,249,0.8)] xl:col-span-5">
          <span
            aria-hidden="true"
            className="absolute -top-12 -right-10 h-44 w-44 rounded-full bg-white/10"
          />
          <span
            aria-hidden="true"
            className="absolute right-16 -bottom-16 h-40 w-40 rounded-full bg-white/10"
          />
          <span
            aria-hidden="true"
            className="absolute top-8 right-28 h-3 w-3 rounded-full bg-[#ffd36b]"
          />
          <div className="relative">
            <p className="text-sm text-white/80">
              {formatFriendlyDate(dashboard.today)}
            </p>
            <h2 className="mt-1 font-display text-2xl leading-8 font-semibold">
              {greeting(dashboard.hour)}
              {firstName ? `, ${firstName}` : ""}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-white/85">
              {tasks.length === 0
                ? `Nothing is waiting for you at ${org.name} right now.`
                : `${tasks.length} ${tasks.length === 1 ? "thing is" : "things are"} waiting for you at ${org.name}.`}
            </p>
            <a
              href="#my-tasks"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#5646e4] shadow-sm transition hover:bg-white/90"
            >
              See my tasks
              <svg
                viewBox="0 0 20 20"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 10h12M11 5l5 5-5 5" />
              </svg>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:col-span-7">
          {stats}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-7">
          <section id="my-tasks" className="card scroll-mt-20">
            <div className="card-head">
              <div>
                <h2 className="card-title">My Tasks</h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Jobs assigned to you, jobs waiting in your department for
                  someone to take, and papers waiting for your signature.
                </p>
              </div>
              <span className="chip bg-primary-soft text-primary">
                {tasks.length} waiting
              </span>
            </div>

            {tasks.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-600">
                Nothing is waiting for you right now.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {tasks.map((task) => (
                  <li key={task.href}>
                    <Link
                      href={task.href}
                      className="flex items-center gap-3.5 px-5 py-3.5 transition hover:bg-[#fafaff]"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-semibold ${TASK_TONES[task.kind]}`}
                      >
                        {TASK_LABELS[task.kind]}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium break-words text-slate-900">
                          {task.title}
                        </span>
                        <span className="mt-0.5 block text-sm break-words text-slate-500">
                          {task.detail}
                        </span>
                      </span>
                      <span className="hidden shrink-0 text-sm font-medium text-primary sm:block">
                        {task.action}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {jobs ? (
            <div className="card">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Jobs opened and completed</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {jobs.scope === "company"
                      ? "Every job of the company, by month."
                      : "The jobs now with your department, by month."}
                  </p>
                </div>
              </div>
              <div className="px-5 py-5">
                <JobsByMonthChart months={jobs.byMonth} />
              </div>
            </div>
          ) : null}

          {activity.length > 0 ? (
            <div className="card">
              <div className="card-head">
                <h2 className="card-title">Latest activity</h2>
                <Link
                  href={`${base}/all-logs`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  All logs
                </Link>
              </div>
              <ul className="divide-y divide-line">
                {activity.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-3.5 px-5 py-3"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm break-words text-slate-900">
                        {item.summary}
                        {item.staffName ? ` · ${item.staffName}` : ""}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {activityCategoryLabel(item.category)}
                        {item.actorName ? ` · by ${item.actorName}` : ""} ·{" "}
                        {formatFriendlyDateTime(new Date(item.occurredAt))}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-5 xl:col-span-5">
          {jobs ? (
            <div className="card">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Open jobs by step</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Where the {jobs.open} open{" "}
                    {jobs.open === 1 ? "job stands" : "jobs stand"} now.
                  </p>
                </div>
                <Link
                  href={jobsHref}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Open the list
                </Link>
              </div>
              <div className="px-5 py-5">
                <JobsByStep steps={jobs.bySteps} />
              </div>
            </div>
          ) : null}

          {attendance ? (
            <div className="card">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Attendance this month</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Everyone&apos;s days so far, as marked on the sheet.
                  </p>
                </div>
                <Link
                  href={`${base}/reception/report`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Monthly report
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-x-8 gap-y-5 px-5 py-5">
                <ShareRing
                  share={monthDays ? attendance.month.present / monthDays : 0}
                >
                  <span className="font-display text-2xl leading-7 font-semibold text-slate-900 tabular-nums">
                    {monthDays
                      ? `${Math.round((attendance.month.present / monthDays) * 100)}%`
                      : "—"}
                  </span>
                  <span className="text-xs text-muted">present</span>
                </ShareRing>
                <dl className="grid min-w-[11rem] flex-1 grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                  {(
                    [
                      ["Present", attendance.month.present],
                      ["Absent", attendance.month.absent],
                      ["Half day", attendance.month.half],
                      ["On leave", attendance.month.leave],
                    ] as const
                  ).map(([label, count]) => (
                    <div key={label} className="contents">
                      <dt className="text-slate-600">{label}</dt>
                      <dd className="text-right font-semibold text-slate-900 tabular-nums">
                        {days(count)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          ) : null}

          <div className="card">
            <div className="card-head">
              <h2 className="card-title">Go to</h2>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4">
              {tiles.map((dept) => (
                <Link
                  key={dept.key}
                  href={departmentPath(org.code, dept.slug)}
                  className="group flex flex-col items-center gap-2 rounded-xl px-2 py-3 text-center transition hover:bg-[#fafaff]"
                >
                  <span
                    // A light tint of the department's own colour.
                    style={{ backgroundColor: `${dept.accent}14` }}
                    className="flex h-14 w-14 items-center justify-center rounded-2xl transition group-hover:scale-105"
                  >
                    <DepartmentIcon
                      departmentKey={dept.key}
                      accent={dept.accent}
                      className="h-9 w-9"
                    />
                  </span>
                  <span className="text-xs leading-4 font-medium text-slate-700">
                    {dept.label.replace(/ Department$/, "")}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
