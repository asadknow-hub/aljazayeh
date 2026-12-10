import type { ReactNode } from "react";

/** The two series of the jobs chart. Checked for colour-blind separation. */
export const SERIES = {
  opened: { label: "Opened", color: "#6a5af9" },
  completed: { label: "Completed", color: "#12a67a" },
} as const;

function niceTop(max: number): number {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const factor of [1, 2, 4, 5, 10]) {
    if (max <= step * factor) return step * factor;
  }
  return step * 10;
}

/**
 * Jobs opened and completed in each month, side by side on one axis.
 * Hovering a column says what it stands for.
 */
export function JobsByMonthChart({
  months,
}: {
  months: { month: string; label: string; opened: number; completed: number }[];
}) {
  const top = niceTop(
    Math.max(...months.flatMap((item) => [item.opened, item.completed]), 0),
  );
  const ticks = [top, (top * 3) / 4, top / 2, top / 4, 0];

  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        {Object.values(SERIES).map((series) => (
          <span key={series.label} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[3px]"
              style={{ backgroundColor: series.color }}
            />
            {series.label}
          </span>
        ))}
      </figcaption>

      <div className="mt-4 flex gap-3">
        <div
          aria-hidden="true"
          className="flex h-44 flex-col justify-between text-right text-[11px] leading-none text-muted tabular-nums"
        >
          {ticks.map((tick) => (
            <span key={tick}>{Number.isInteger(tick) ? tick : ""}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-44">
            <div
              aria-hidden="true"
              className="absolute inset-0 flex flex-col justify-between"
            >
              {ticks.map((tick) => (
                <span key={tick} className="block h-px bg-line" />
              ))}
            </div>
            <div className="absolute inset-0 flex items-end">
              {months.map((item) => (
                <div
                  key={item.month}
                  className="flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]"
                >
                  {(["opened", "completed"] as const).map((key) => (
                    <span
                      key={key}
                      title={`${item.label}: ${item[key]} ${SERIES[key].label.toLowerCase()}`}
                      className="block w-[min(1.25rem,38%)] rounded-t-[4px] transition-opacity hover:opacity-80"
                      style={{
                        height: `${(item[key] / top) * 100}%`,
                        // A month with one job still shows a sliver.
                        minHeight: item[key] > 0 ? 3 : 0,
                        backgroundColor: SERIES[key].color,
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex text-center text-[11px] text-muted">
            {months.map((item) => (
              <span key={item.month} className="min-w-0 flex-1">
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>Jobs opened and completed in each month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Opened</th>
            <th>Completed</th>
          </tr>
        </thead>
        <tbody>
          {months.map((item) => (
            <tr key={item.month}>
              <td>{item.label}</td>
              <td>{item.opened}</td>
              <td>{item.completed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Open jobs at each step of the process: one bar a step, its count at the end. */
export function JobsByStep({
  steps,
}: {
  steps: { key: string; label: string; count: number }[];
}) {
  const top = Math.max(...steps.map((step) => step.count), 1);
  return (
    <ol className="flex flex-col gap-2.5">
      {steps.map((step, index) => (
        <li
          key={step.key}
          className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_1.5rem] items-center gap-3 text-sm"
        >
          <span className="truncate text-slate-600">
            <span className="text-muted tabular-nums">{index + 1}.</span>{" "}
            {step.label}
          </span>
          <span className="block h-2.5 rounded-full bg-[#f1f2f8]">
            <span
              className="block h-full rounded-full bg-primary"
              style={{
                width: `${(step.count / top) * 100}%`,
                minWidth: step.count > 0 ? 6 : 0,
              }}
            />
          </span>
          <span
            className={`text-right font-semibold tabular-nums ${
              step.count > 0 ? "text-slate-900" : "text-slate-300"
            }`}
          >
            {step.count}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** One share of a whole as a ring, with the figure in the middle. */
export function ShareRing({
  share,
  children,
}: {
  /** 0 to 1. */
  share: number;
  children: ReactNode;
}) {
  const radius = 52;
  const around = 2 * Math.PI * radius;
  const filled = Math.min(Math.max(share, 0), 1) * around;
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg
        viewBox="0 0 128 128"
        aria-hidden="true"
        className="h-full w-full -rotate-90"
      >
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="#f1f2f8"
          strokeWidth="12"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="#6a5af9"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${around - filled}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}
