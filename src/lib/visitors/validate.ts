import { parseAppDateTime } from "@/lib/datetime/format";
import {
  VISITOR_KINDS,
  type VisitorKind,
  type VisitorLogInput,
  type VisitorPurpose,
} from "@/lib/visitors/types";
import { UserError } from "@/lib/errors";

const PURPOSE_SET = new Set<VisitorPurpose>([
  "inquiry",
  "progress_update",
  "general_visit",
  "interview",
]);

const MAX_LENGTH = 200;
const MAX_NOTES = 2000;

function clean(value: string | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/[ \t]+/g, " ");
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isLocalTime(value: string): boolean {
  return /^\d{2}:\d{2}$/.test(value);
}

function parseVisitedAt(dateValue: string, timeValue: string): Date {
  const visitDate = clean(dateValue);
  const visitTime = clean(timeValue);

  if (!isIsoDate(visitDate) || !isLocalTime(visitTime)) {
    throw new UserError("Select a valid date and time.");
  }

  const year = Number(visitDate.slice(0, 4));
  if (year < 1900 || year > 2100) {
    throw new UserError("Year must be a 4-digit year.");
  }

  const date = parseAppDateTime(visitDate, visitTime);
  if (Number.isNaN(date.getTime())) {
    throw new UserError("Select a valid date and time.");
  }
  return date;
}

export type NormalizedVisitorLog = {
  kind: VisitorKind;
  fullName: string;
  company: string;
  phone: string;
  toSee: string;
  visitedAt: Date;
  purpose: VisitorPurpose;
  notes: string;
};

export function normalizeVisitorLogInput(
  input: VisitorLogInput,
): NormalizedVisitorLog {
  const kind = VISITOR_KINDS.some((item) => item.value === input.kind)
    ? input.kind
    : "visit";
  const fullName = clean(input.fullName);
  if (!fullName) {
    throw new UserError(
      kind === "call"
        ? "Enter the caller's name."
        : "Enter the visitor's name.",
    );
  }
  const company = clean(input.company);
  const phone = clean(input.phone);
  const toSee = clean(input.toSee);
  const notes = clean(input.notes);
  if ([fullName, company, phone, toSee].some((v) => v.length > MAX_LENGTH)) {
    throw new UserError("One of the details is too long.");
  }
  if (notes.length > MAX_NOTES) {
    throw new UserError("The notes are too long.");
  }

  const purpose = input.purpose;
  if (!PURPOSE_SET.has(purpose)) {
    throw new UserError("Select a purpose.");
  }

  const visitedAt = parseVisitedAt(input.visitDate, input.visitTime);
  if (visitedAt.getTime() > Date.now() + 5 * 60_000) {
    throw new UserError("A visit or call cannot be logged ahead of time.");
  }

  return { kind, fullName, company, phone, toSee, visitedAt, purpose, notes };
}
