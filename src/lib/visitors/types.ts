export const VISITOR_KINDS = [
  { value: "visit", label: "Walk-in visitor" },
  { value: "call", label: "Phone call" },
] as const;

export type VisitorKind = (typeof VISITOR_KINDS)[number]["value"];

export const VISITOR_PURPOSES = [
  { value: "inquiry", label: "Inquiry" },
  { value: "progress_update", label: "Progress Update" },
  { value: "general_visit", label: "General Visit" },
  { value: "interview", label: "Interview" },
] as const;

export type VisitorPurpose = (typeof VISITOR_PURPOSES)[number]["value"];

export type VisitorLogInput = {
  kind: VisitorKind;
  fullName: string;
  company: string;
  phone: string;
  /** Who they came to see or asked for. */
  toSee: string;
  /** Local date YYYY-MM-DD */
  visitDate: string;
  /** Local time HH:mm */
  visitTime: string;
  purpose: VisitorPurpose;
  notes: string;
};

/** What became of the inquiry a visitor or caller started. */
export type VisitorInquiry = {
  id: string;
  number: string;
  /** Where it stands, in a few words: "Step 2 · Quotation · with Rameez". */
  state: string;
  open: boolean;
  /** Its page, for someone who may open it; null otherwise. */
  href: string | null;
};

export type VisitorLogView = {
  id: string;
  kind: VisitorKind;
  fullName: string;
  company: string;
  phone: string;
  toSee: string;
  visitedAt: string;
  purpose: VisitorPurpose;
  notes: string;
  loggedByName: string;
  inquiry: VisitorInquiry | null;
};

export function visitorPurposeLabel(purpose: string): string {
  return (
    VISITOR_PURPOSES.find((item) => item.value === purpose)?.label ?? purpose
  );
}

export function visitorKindLabel(kind: string): string {
  return VISITOR_KINDS.find((item) => item.value === kind)?.label ?? kind;
}
