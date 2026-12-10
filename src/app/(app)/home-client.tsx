"use client";

import { useRouter } from "next/navigation";
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { AddCompanyDialog } from "@/components/org/add-company-dialog";
import { useOrganizations } from "@/components/providers/org-provider";
import { usePageTitle } from "@/components/providers/page-title-provider";
import { companyPath } from "@/lib/org/code";
import { initialsOf } from "@/lib/text/initials";

export function HomeClient() {
  usePageTitle("Companies");
  const router = useRouter();
  const { organizations, canCreateOrganizations, setDefaultOrganizationId } =
    useOrganizations();
  const [addOpen, setAddOpen] = useState(false);

  function openCompany(code: string) {
    router.push(companyPath(code));
  }

  function onCardKeyDown(event: KeyboardEvent<HTMLDivElement>, code: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCompany(code);
    }
  }

  async function toggleDefault(
    event: MouseEvent<HTMLButtonElement>,
    orgId: string,
    isDefault: boolean,
  ) {
    event.preventDefault();
    event.stopPropagation();
    await setDefaultOrganizationId(isDefault ? null : orgId);
  }

  return (
    <main className="flex flex-1 flex-col p-4 sm:p-6">
      <div className="mb-5">
        <h2 className="page-title">Companies</h2>
        <p className="page-sub">
          Open a company to work in it. The one marked as default opens by
          itself when you sign in.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {organizations.map((org) => {
          const isDefault = Boolean(org.isDefault);
          return (
            <div
              key={org.id}
              role="link"
              tabIndex={0}
              onClick={() => openCompany(org.code)}
              onKeyDown={(event) => onCardKeyDown(event, org.code)}
              className="card group flex min-h-40 cursor-pointer flex-col p-5 text-left transition hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-22px_rgba(46,38,97,0.45)]"
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6a5af9] to-[#9a6bff] text-sm font-semibold text-white"
                >
                  {initialsOf(org.name)}
                </span>
                <div className="min-w-0">
                  <p className="font-display group-hover:text-primary text-base leading-snug font-semibold text-slate-900">
                    {org.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Company code: {org.code}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-pressed={isDefault}
                onClick={(event) => toggleDefault(event, org.id, isDefault)}
                className="mt-auto inline-flex items-center gap-2 self-start pt-5 text-xs text-slate-600 transition hover:text-slate-900"
              >
                <span
                  className={[
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                    isDefault
                      ? "border-primary bg-primary text-white"
                      : "border-slate-300 bg-white text-transparent",
                  ].join(" ")}
                  aria-hidden
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3 w-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </span>
                <span>Make Default on Login</span>
              </button>
            </div>
          );
        })}

        {canCreateOrganizations ? (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="hover:border-primary hover:text-primary hover:bg-primary-soft flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white/60 text-slate-600 transition"
          >
            <span className="text-3xl leading-none font-light" aria-hidden>
              +
            </span>
            <span className="text-sm font-medium">Add company</span>
          </button>
        ) : null}
      </div>

      {organizations.length === 0 && !canCreateOrganizations ? (
        <p className="mt-6 text-sm text-slate-600">
          Your login is not linked to an active staff record in any company. Ask
          your administrator.
        </p>
      ) : null}

      <AddCompanyDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </main>
  );
}
