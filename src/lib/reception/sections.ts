import {
  FORM_DEFINITIONS,
  formTypesRaisedIn,
  type FormType,
} from "@/lib/forms/definitions";

export type ReceptionSection =
  | "today"
  | "attendance"
  | "vacation"
  | "visitors"
  | "deliveries"
  | "notices"
  | "phones"
  | FormType;

/**
 * Reception's sidebar: the day at a glance, its own sections, then the
 * forms it raises.
 */
export const RECEPTION_SECTIONS: { key: ReceptionSection; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "attendance", label: "Attendance" },
  { key: "vacation", label: "Vacation" },
  { key: "visitors", label: "Visitors" },
  { key: "deliveries", label: "Courier & documents" },
  ...formTypesRaisedIn("reception").map((type) => ({
    key: type,
    label: FORM_DEFINITIONS[type].listLabel,
  })),
  { key: "notices", label: "Notices & warnings" },
  { key: "phones", label: "Phone list" },
];

export function isReceptionSection(value: string): value is ReceptionSection {
  return RECEPTION_SECTIONS.some((item) => item.key === value);
}
