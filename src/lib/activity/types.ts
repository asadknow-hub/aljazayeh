/**
 * One line of the company's activity log. Most lines are about one
 * employee; a visitor, or a form that concerns no one person, has none.
 */
export type StaffActivityLogView = {
  id: string;
  organizationId: string;
  staffId: string | null;
  /** The employee it is about; empty if it is about nobody in particular. */
  staffName: string;
  staffJobTitle: string;
  /** Who did it. */
  actorName: string;
  occurredAt: string;
  category: string;
  action: string;
  summary: string;
  details: string;
  status: string;
  dayCount: number;
  referenceType: string;
  referenceId: string;
};

export type StaffActivityLogInput = {
  organizationId: string;
  /** The employee it is about, or null. */
  staffId: string | null;
  occurredAt?: Date;
  category: string;
  action: string;
  summary: string;
  details?: string;
  status?: string;
  dayCount?: number;
  referenceType?: string;
  referenceId?: string;
  actorUserId?: string | null;
};

/** The kinds of things the log keeps, with what each is called. */
export const ACTIVITY_CATEGORIES = [
  { key: "staff", label: "Staff" },
  { key: "attendance", label: "Attendance" },
  { key: "vacation", label: "Leave" },
  { key: "visitor", label: "Visitors" },
  { key: "delivery", label: "Courier & documents" },
  { key: "form", label: "Forms" },
  { key: "notice", label: "Notices" },
] as const;

export function activityCategoryLabel(category: string): string {
  return (
    ACTIVITY_CATEGORIES.find((item) => item.key === category)?.label ??
    category
  );
}

export function activityDayCountLabel(count: number): string {
  if (!count) return "—";
  return count === 1 ? "1 day" : `${count} days`;
}
