"use client";

import { useEffect, useState } from "react";
import { formatFriendlyDateTime } from "@/lib/datetime/format";

export function HeaderClock() {
  const [now, setNow] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setNow(formatFriendlyDateTime(new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <time
      dateTime={now ?? undefined}
      className="rounded-full bg-[#f4f5fb] px-3.5 py-2 text-xs whitespace-nowrap tabular-nums text-slate-600"
      suppressHydrationWarning
    >
      {now ?? "—"}
    </time>
  );
}
