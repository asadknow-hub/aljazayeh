/**
 * Reception's register of what comes in and goes out of the office:
 * parcels, documents, cheques and samples.
 */
export const DELIVERY_DIRECTIONS = [
  { value: "in", label: "Received" },
  { value: "out", label: "Sent out" },
] as const;

export type DeliveryDirection = (typeof DELIVERY_DIRECTIONS)[number]["value"];

export const DELIVERY_KINDS = [
  { value: "parcel", label: "Parcel" },
  { value: "document", label: "Document" },
  { value: "cheque", label: "Cheque" },
  { value: "sample", label: "Sample" },
  { value: "other", label: "Other" },
] as const;

export type DeliveryKind = (typeof DELIVERY_KINDS)[number]["value"];

export type DeliveryInput = {
  direction: DeliveryDirection;
  kind: DeliveryKind;
  description: string;
  /** Who it came from, or who it went to. */
  party: string;
  /** The courier, or how it travelled. */
  carrier: string;
  trackingNo: string;
  /** Who it is for (received), or who sent it (sent out). */
  staffName: string;
  /** Local date YYYY-MM-DD and time HH:mm. */
  date: string;
  time: string;
};

export type DeliveryView = {
  id: string;
  direction: DeliveryDirection;
  kind: DeliveryKind;
  description: string;
  party: string;
  carrier: string;
  trackingNo: string;
  staffName: string;
  loggedAt: string;
  loggedByName: string;
  /** Who took a received item from Reception; empty while it waits. */
  collectedBy: string;
  collectedAt: string | null;
};

export function deliveryKindLabel(kind: string): string {
  return DELIVERY_KINDS.find((item) => item.value === kind)?.label ?? kind;
}

/** Received and still at Reception, waiting to be collected. */
export function waitsAtReception(
  item: Pick<DeliveryView, "direction" | "collectedAt">,
): boolean {
  return item.direction === "in" && !item.collectedAt;
}
