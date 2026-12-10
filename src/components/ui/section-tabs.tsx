"use client";

/**
 * The sections of one page, side by side: a staff record's Profile, Salary,
 * Documents. One is on at a time.
 */
export function SectionTabs<T extends string>({
  sections,
  current,
  onSelect,
  label,
}: {
  sections: readonly { key: T; label: string }[];
  current: T;
  onSelect: (key: T) => void;
  /** What the sections belong to, for screen readers. */
  label: string;
}) {
  return (
    <nav aria-label={label} className="seg max-w-full">
      {sections.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.key === current}
          onClick={() => onSelect(item.key)}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}
