import type { SignoffState } from "@/lib/signoffs/chains";

/**
 * A notice or warning the owners issue to an employee: written by one of
 * them, signed by whoever they name, then handed over by Reception.
 */
export const NOTICE_KINDS = [
  { key: "notice", label: "Notice", title: "Notice" },
  { key: "warning", label: "Warning", title: "Warning Letter" },
  {
    key: "final_warning",
    label: "Final warning",
    title: "Final Warning Letter",
  },
] as const;

export type NoticeKind = (typeof NOTICE_KINDS)[number]["key"];

export function isNoticeKind(value: string): value is NoticeKind {
  return NOTICE_KINDS.some((kind) => kind.key === value);
}

/** What a kind of notice is headed when printed: "Warning Letter". */
export function noticeTitle(kind: string): string {
  return NOTICE_KINDS.find((item) => item.key === kind)?.title ?? "Notice";
}

/**
 * pending: still being signed. rejected: a signer turned it down. ready:
 * everyone has signed and Reception has to hand it over. delivered: it has
 * reached the employee. withdrawn: taken back by the owners.
 */
export type NoticeStatus =
  | "pending"
  | "rejected"
  | "ready"
  | "delivered"
  | "withdrawn";

/** How a notice reached the employee. */
export const DELIVERY_METHODS = [
  {
    key: "handed",
    label: "Handed over; the employee signed for it",
    printed: "Handed to the employee, who signed for it",
  },
  {
    key: "refused",
    label: "Handed over; the employee refused to sign",
    printed: "Handed to the employee, who refused to sign for it",
  },
  {
    key: "sent",
    label: "Sent to the employee, who is not at work",
    printed: "Sent to the employee, who was not at work",
  },
] as const;

export type DeliveryMethod = (typeof DELIVERY_METHODS)[number]["key"];

export function isDeliveryMethod(value: string): value is DeliveryMethod {
  return DELIVERY_METHODS.some((method) => method.key === value);
}

export const MAX_NOTICE_SIGNERS = 6;
export const MAX_NOTICE_SUBJECT = 160;
export const MAX_NOTICE_BODY = 6000;

export type NoticeInput = {
  staffId: string;
  kind: string;
  subject: string;
  body: string;
  /** Who signs it besides its writer, in the order they sign. */
  signerIds: string[];
};

export type NoticeDeliveryInput = {
  method: string;
  /** The day it reached the employee, YYYY-MM-DD. */
  deliveredOn: string;
  note: string;
};

/** A notice in a list. */
export type NoticeView = {
  id: string;
  referenceNo: string;
  kind: NoticeKind;
  staffId: string;
  staffName: string;
  staffJobTitle: string;
  subject: string;
  status: NoticeStatus;
  /** Where it stands, in a few words: "Waiting for Didar Alam". */
  state: string;
  issuedByName: string;
  createdAt: string;
  deliveredOn: string | null;
};

/** Everything a notice prints, and what the person looking may do with it. */
export type NoticeDocument = NoticeView & {
  body: string;
  company: { name: string; nameArabic: string; logoImage: string | null };
  employee: { fullName: string; jobTitle: string; employeeCode: string };
  signoffs: SignoffState;
  deliveryMethod: DeliveryMethod | "";
  deliveryNote: string;
  deliveredByName: string;
  /** Reception may record that it has been handed over. */
  canDeliver: boolean;
  /** The owners may take it back. */
  canWithdraw: boolean;
};

/** Someone who can be asked to sign a notice. */
export type NoticeSigner = {
  staffId: string;
  fullName: string;
  /** What goes over their box: their position, or their profession. */
  label: string;
};

/** What is needed to show a new notice as it will print while it is written. */
export type NoticeDraftContext = {
  company: NoticeDocument["company"];
  issuedBy: { fullName: string; jobTitle: string };
  employees: {
    id: string;
    fullName: string;
    jobTitle: string;
    employeeCode: string;
  }[];
  signers: NoticeSigner[];
};
