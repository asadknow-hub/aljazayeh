"use client";

import { useMemo, useState } from "react";
import type { StaffContact } from "@/lib/staff/document-queries";

/**
 * Everyone's telephone and email, for putting a call through or passing on
 * a message. Kept on each person's staff record.
 */
export function PhoneListPanel({ contacts }: { contacts: StaffContact[] }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter(
      (item) =>
        !q ||
        [item.fullName, item.employeeCode, item.jobTitle, item.phone, item.email]
          .join(" ")
          .toLowerCase()
          .includes(q),
    );
  }, [contacts, query]);

  return (
    <div className="w-full max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Phone list
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Everyone working for the company, with their telephone and email.
            Numbers are changed on the person&apos;s staff record.
          </p>
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, ID, profession, number…"
          className="field w-64 max-w-full"
        />
      </div>

      <div className="card mt-4">
        {shown.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">
            {contacts.length === 0 ? "Nobody on the staff list yet." : "Nobody matches."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {shown.map((item) => (
              <li
                key={item.staffId}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 sm:px-5"
              >
                <p className="min-w-0 flex-1 basis-48 text-sm break-words">
                  <span className="font-medium text-slate-900">
                    {item.fullName}
                  </span>
                  {item.jobTitle ? (
                    <span className="text-slate-500"> · {item.jobTitle}</span>
                  ) : null}
                  {item.employeeCode ? (
                    <span className="ml-2 font-mono text-[11px] text-slate-500">
                      {item.employeeCode}
                    </span>
                  ) : null}
                </p>
                <p className="flex min-w-0 flex-wrap gap-x-4 gap-y-0.5 text-sm">
                  {item.phone ? (
                    <a
                      href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {item.phone}
                    </a>
                  ) : (
                    <span className="text-slate-400">No number on record</span>
                  )}
                  {item.email ? (
                    <a
                      href={`mailto:${item.email}`}
                      className="break-all text-slate-600 hover:underline"
                    >
                      {item.email}
                    </a>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
