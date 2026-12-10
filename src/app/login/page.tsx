import { Suspense } from "react";
import { LoginForm } from "@/app/login/login-form";

export const instant = false;

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col lg:flex-row">
      <section className="relative flex flex-col justify-between gap-10 overflow-hidden bg-gradient-to-br from-[#5646e4] via-[#6a5af9] to-[#9a6bff] px-8 py-10 text-white lg:w-[46%] lg:px-14 lg:py-14">
        <span
          aria-hidden="true"
          className="absolute -top-24 -right-20 h-80 w-80 rounded-full bg-white/10"
        />
        <span
          aria-hidden="true"
          className="absolute -bottom-28 left-10 h-72 w-72 rounded-full bg-white/10"
        />
        <span
          aria-hidden="true"
          className="absolute top-[38%] right-[18%] h-4 w-4 rounded-full bg-[#ffd36b]"
        />
        <p className="relative text-sm font-medium tracking-[0.2em] text-white/75 uppercase">
          Internal System
        </p>
        <div className="relative">
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            AlJazayeh
          </h1>
          <p className="mt-4 max-w-md text-base leading-7 text-white/85">
            Every job in one place, from the first inquiry to the receipt:
            quotations, job cards, deliveries, invoices, attendance and
            approvals.
          </p>
        </div>
        <div className="relative flex flex-wrap gap-2 text-sm">
          {["Inquiries", "Approvals", "Attendance", "Staff"].map((item) => (
            <span
              key={item}
              className="rounded-full bg-white/15 px-3 py-1 text-white"
            >
              {item}
            </span>
          ))}
        </div>
      </section>

      <section className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="card w-full max-w-sm p-8">
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Sign in
          </h2>
          <p className="mt-1 mb-6 text-sm text-slate-600">
            Use the username and password given to you by the office.
          </p>
          <Suspense
            fallback={<p className="text-sm text-slate-500">Loading…</p>}
          >
            <LoginForm />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
