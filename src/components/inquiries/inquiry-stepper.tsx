"use client";

import { useEffect, useRef, useState } from "react";
import { DepartmentChip } from "@/components/inquiries/inquiry-chips";
import { CheckIcon, LockIcon, UserIcon } from "@/components/ui/icons";
import type {
  InquiryStageKey,
  InquiryWorkflowDepartmentKey,
} from "@/lib/inquiries/stages";
import type { AssignableStaff, InquiryStepView } from "@/lib/inquiries/types";

/**
 * The steps of the process, left to right across the top of the job, each
 * with its own person: who handled a finished step, who is on the current
 * one, and who a step still to come is planned for. Finished steps and the
 * current one can be opened; steps the inquiry has not reached are locked,
 * but can be planned. On a narrow screen the strip slides sideways.
 */
export function InquiryStepper({
  steps,
  viewing,
  assignable,
  pending,
  onSelect,
  onPlan,
}: {
  steps: InquiryStepView[];
  viewing: InquiryStageKey;
  /** The staff of each department the signed-in person may assign in. */
  assignable: Partial<Record<InquiryWorkflowDepartmentKey, AssignableStaff[]>>;
  pending: boolean;
  onSelect: (key: InquiryStageKey) => void;
  /** Plan an upcoming step for a person; an empty id takes the plan back. */
  onPlan: (key: InquiryStageKey, staffId: string) => void;
}) {
  const [planning, setPlanning] = useState<InquiryStageKey | null>(null);
  const strip = useRef<HTMLElement>(null);

  // Where the strip is wider than the screen, it starts at the step on view.
  useEffect(() => {
    const nav = strip.current;
    const step = nav?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!nav || !step || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = step.offsetLeft - (nav.clientWidth - step.offsetWidth) / 2;
  }, [viewing]);

  return (
    <nav
      ref={strip}
      aria-label="Steps of this inquiry"
      className="card relative overflow-x-auto px-2 py-3 print:hidden"
    >
      <ol className="flex min-w-max items-stretch lg:min-w-0">
        {steps.map((step, index) => {
          const locked = step.state === "locked";
          const selected = step.key === viewing;
          const reached = index > 0 && steps[index - 1]!.state === "done";
          return (
            <li
              key={step.key}
              className="relative flex w-28 shrink-0 flex-col items-center lg:w-auto lg:min-w-0 lg:flex-1 lg:shrink"
            >
              {/* The line from the step before to this one. */}
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className={[
                    "absolute top-[1.375rem] right-[calc(50%+1.125rem)] left-[calc(-50%+1.125rem)] h-0.5 rounded-full",
                    reached ? "bg-emerald-400" : "bg-slate-200",
                  ].join(" ")}
                />
              ) : null}
              <button
                type="button"
                disabled={locked}
                aria-current={selected ? "step" : undefined}
                title={locked ? "Not reached yet" : undefined}
                onClick={() => onSelect(step.key)}
                className={[
                  "flex w-full flex-col items-center gap-1 rounded-xl px-1.5 py-2 text-center transition-colors",
                  locked
                    ? "cursor-not-allowed opacity-50 select-none"
                    : "cursor-pointer hover:bg-slate-50",
                  selected ? "bg-primary-soft hover:bg-primary-soft" : "",
                ].join(" ")}
              >
                <span
                  className={[
                    "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    step.state === "done"
                      ? "bg-emerald-500 text-white"
                      : step.state === "current"
                        ? "bg-primary text-white ring-4 ring-violet-100"
                        : "bg-slate-200 text-slate-600",
                  ].join(" ")}
                >
                  {step.state === "done" ? (
                    <CheckIcon className="h-4 w-4" />
                  ) : locked ? (
                    <LockIcon className="h-3.5 w-3.5" />
                  ) : (
                    step.number
                  )}
                </span>
                <span
                  className={[
                    "mt-0.5 block text-xs leading-4 font-semibold",
                    selected ? "text-primary-hover" : "text-slate-900",
                  ].join(" ")}
                >
                  {step.number}. {step.label}
                </span>
                <DepartmentChip department={step.departmentKey} />
                {step.state === "current" ? (
                  <span className="block text-[11px] leading-4 font-medium text-violet-700">
                    In progress ·{" "}
                    {step.handlerName ?? (
                      <span className="text-accent">nobody assigned</span>
                    )}
                  </span>
                ) : step.state === "done" && step.handlerName ? (
                  <span className="block text-[11px] leading-4 text-slate-600">
                    Handled by {step.handlerName}
                  </span>
                ) : null}
              </button>

              {/* Who a step still to come is planned for. Kept outside the
                  locked button, so it stays readable and can be pressed. */}
              {locked && (step.handlerName || step.canPlan) ? (
                <div className="flex w-full flex-col items-center gap-0.5 px-1 pb-1 text-center text-[11px] leading-4">
                  {planning === step.key ? (
                    <select
                      autoFocus
                      aria-label={`Who will handle ${step.label}`}
                      value={step.handlerStaffId ?? ""}
                      disabled={pending}
                      onBlur={() => setPlanning(null)}
                      onChange={(event) => {
                        onPlan(step.key, event.target.value);
                        setPlanning(null);
                      }}
                      className="field w-full !px-1.5 !py-1 !text-xs"
                    >
                      <option value="">Nobody yet</option>
                      {(assignable[step.departmentKey] ?? []).map((staff) => (
                        <option key={staff.id} value={staff.id}>
                          {staff.fullName}
                          {staff.jobTitle ? ` · ${staff.jobTitle}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <>
                      {step.handlerName ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <UserIcon className="h-3 w-3 shrink-0" />
                          Planned for {step.handlerName}
                        </span>
                      ) : null}
                      {step.canPlan ? (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => setPlanning(step.key)}
                          className="text-primary cursor-pointer font-medium hover:underline"
                        >
                          {step.handlerName ? "Change" : "Plan who handles it"}
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
