/**
 * An employee's papers that run out. The company has to renew each before
 * its day, so the system reminds whoever looks after them.
 */
export const STAFF_DOCUMENT_KINDS = [
  { key: "passport", label: "Passport" },
  { key: "visa", label: "Residence visa" },
  { key: "emirates_id", label: "Emirates ID" },
  { key: "labour_card", label: "Labour card" },
  { key: "health_insurance", label: "Health insurance" },
  { key: "driving_licence", label: "Driving licence" },
] as const;

export type StaffDocumentKind = (typeof STAFF_DOCUMENT_KINDS)[number]["key"];

export function isStaffDocumentKind(value: string): value is StaffDocumentKind {
  return STAFF_DOCUMENT_KINDS.some((kind) => kind.key === value);
}

export function staffDocumentLabel(kind: string): string {
  return (
    STAFF_DOCUMENT_KINDS.find((item) => item.key === kind)?.label ?? kind
  );
}

/** One of an employee's papers, as kept on their record. */
export type StaffDocument = {
  kind: StaffDocumentKind;
  number: string;
  /** YYYY-MM-DD, or empty if it is not known. */
  expiresOn: string;
};

/** How far ahead a paper that is running out is pointed out. */
export const DOCUMENT_REMINDER_DAYS = 60;
/** From here on it is urgent. */
export const DOCUMENT_URGENT_DAYS = 30;

/** A paper that has run out or is about to. */
export type ExpiringDocument = {
  staffId: string;
  staffName: string;
  kind: StaffDocumentKind;
  expiresOn: string;
  /** Days until it runs out; negative once it has. */
  daysLeft: number;
};

/** "expired 3 days ago", "expires today", "expires in 12 days". */
export function expiryText(daysLeft: number): string {
  if (daysLeft < 0) {
    return `expired ${-daysLeft} ${daysLeft === -1 ? "day" : "days"} ago`;
  }
  if (daysLeft === 0) return "expires today";
  return `expires in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;
}
