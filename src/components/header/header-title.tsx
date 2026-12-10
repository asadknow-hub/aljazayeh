"use client";

import { useCurrentPageTitle } from "@/components/providers/page-title-provider";

export function HeaderTitle() {
  const title = useCurrentPageTitle();

  return (
    <h1 className="font-display truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
      {title}
    </h1>
  );
}
