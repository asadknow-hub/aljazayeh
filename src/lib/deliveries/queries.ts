import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { withTenantContext, type DbTransaction } from "@/db/client";
import { deliveryLogs } from "@/db/schema";
import { assertCan, can } from "@/lib/access/access";
import { insertStaffActivityLog } from "@/lib/activity/record";
import { isIsoDate } from "@/lib/datetime/calendar";
import { parseAppDateTime } from "@/lib/datetime/format";
import {
  DELIVERY_DIRECTIONS,
  DELIVERY_KINDS,
  deliveryKindLabel,
  type DeliveryDirection,
  type DeliveryInput,
  type DeliveryKind,
  type DeliveryView,
} from "@/lib/deliveries/types";
import { UserError } from "@/lib/errors";
import { isUuid } from "@/lib/ids";
import { loadDisplayNames } from "@/lib/inquiries/queries";
import { requireOrg, resolveOrg, type ResolvedOrg } from "@/lib/org/resolve";

type DeliveryRow = typeof deliveryLogs.$inferSelect;

const clean = (value: string | undefined) =>
  String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");

function normalize(input: DeliveryInput) {
  const direction = DELIVERY_DIRECTIONS.some(
    (item) => item.value === input.direction,
  )
    ? input.direction
    : null;
  if (!direction) throw new UserError("Say whether it was received or sent.");
  if (!DELIVERY_KINDS.some((item) => item.value === input.kind)) {
    throw new UserError("Say what it is.");
  }
  const description = clean(input.description);
  if (!description) throw new UserError("Describe what it is.");
  const values = {
    direction,
    kind: input.kind,
    description,
    party: clean(input.party),
    carrier: clean(input.carrier),
    trackingNo: clean(input.trackingNo),
    staffName: clean(input.staffName),
  };
  if (Object.values(values).some((value) => value.length > 200)) {
    throw new UserError("One of the details is too long.");
  }
  if (!isIsoDate(input.date) || !/^\d{2}:\d{2}$/.test(input.time)) {
    throw new UserError("Select a valid date and time.");
  }
  const loggedAt = parseAppDateTime(input.date, input.time);
  if (Number.isNaN(loggedAt.getTime())) {
    throw new UserError("Select a valid date and time.");
  }
  if (loggedAt.getTime() > Date.now() + 5 * 60_000) {
    throw new UserError("It cannot be entered ahead of time.");
  }
  return { ...values, loggedAt };
}

async function toViews(
  tx: DbTransaction,
  rows: DeliveryRow[],
): Promise<DeliveryView[]> {
  const names = await loadDisplayNames(
    tx,
    rows.map((row) => row.loggedByUserId),
  );
  return rows.map((row) => ({
    id: row.id,
    direction: row.direction as DeliveryDirection,
    kind: row.kind as DeliveryKind,
    description: row.description,
    party: row.party,
    carrier: row.carrier,
    trackingNo: row.trackingNo,
    staffName: row.staffName,
    loggedAt: row.loggedAt.toISOString(),
    loggedByName: names.get(row.loggedByUserId) ?? "",
    collectedBy: row.collectedBy,
    collectedAt: row.collectedAt?.toISOString() ?? null,
  }));
}

/** Everything received and sent, newest first. */
export async function listDeliveriesForUser(
  userId: string,
  orgCode: string,
): Promise<DeliveryView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return [];
    return toViews(
      tx,
      await tx
        .select()
        .from(deliveryLogs)
        .where(eq(deliveryLogs.organizationId, org.id))
        .orderBy(desc(deliveryLogs.loggedAt), desc(deliveryLogs.createdAt)),
    );
  });
}

const summaryOf = (
  row: Pick<DeliveryRow, "direction" | "kind" | "description">,
) =>
  `${row.direction === "in" ? "Received" : "Sent out"}: ${deliveryKindLabel(row.kind).toLowerCase()}, ${row.description}`;

const detailsOf = (
  row: Pick<
    DeliveryRow,
    "direction" | "party" | "carrier" | "trackingNo" | "staffName"
  >,
) =>
  [
    row.party ? `${row.direction === "in" ? "from" : "to"} ${row.party}` : "",
    row.carrier,
    row.trackingNo,
    row.staffName
      ? `${row.direction === "in" ? "for" : "sent by"} ${row.staffName}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");

async function log(
  tx: DbTransaction,
  org: ResolvedOrg,
  userId: string,
  id: string,
  row: Parameters<typeof summaryOf>[0] & Parameters<typeof detailsOf>[0],
  action: string,
  details = detailsOf(row),
) {
  await insertStaffActivityLog(tx, {
    organizationId: org.id,
    staffId: null,
    category: "delivery",
    action,
    summary: summaryOf(row),
    details,
    referenceType: "delivery_log",
    referenceId: id,
    actorUserId: userId,
  });
}

async function requireDelivery(
  tx: DbTransaction,
  org: ResolvedOrg,
  id: string,
): Promise<DeliveryRow> {
  const [row] = isUuid(id)
    ? await tx
        .select()
        .from(deliveryLogs)
        .where(
          and(eq(deliveryLogs.id, id), eq(deliveryLogs.organizationId, org.id)),
        )
        .limit(1)
    : [];
  if (!row) throw new UserError("That entry is no longer there.");
  return row;
}

/** Enter something received at Reception, or sent out from it. */
export async function createDeliveryForUser(
  userId: string,
  orgCode: string,
  input: DeliveryInput,
): Promise<DeliveryView> {
  const values = normalize(input);
  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const [created] = await tx
      .insert(deliveryLogs)
      .values({ organizationId: org.id, ...values, loggedByUserId: userId })
      .returning();
    await log(
      tx,
      org,
      userId,
      created!.id,
      created!,
      values.direction === "in" ? "received" : "sent",
    );
    return (await toViews(tx, [created!]))[0]!;
  });
}

/** Correct an entry. What was collected stays collected. */
export async function updateDeliveryForUser(
  userId: string,
  orgCode: string,
  id: string,
  input: DeliveryInput,
): Promise<DeliveryView> {
  const values = normalize(input);
  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const existing = await requireDelivery(tx, org, id);
    const [updated] = await tx
      .update(deliveryLogs)
      .set({
        ...values,
        // Something sent out is not waiting to be collected.
        ...(values.direction === "out"
          ? { collectedBy: "", collectedAt: null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(deliveryLogs.id, existing.id))
      .returning();
    await log(tx, org, userId, existing.id, updated!, "corrected");
    return (await toViews(tx, [updated!]))[0]!;
  });
}

/** Record who took a received item from Reception. */
export async function collectDeliveryForUser(
  userId: string,
  orgCode: string,
  id: string,
  collectedBy: string,
): Promise<DeliveryView> {
  const name = clean(collectedBy);
  if (!name) throw new UserError("Say who collected it.");
  if (name.length > 200) throw new UserError("The name is too long.");
  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const existing = await requireDelivery(tx, org, id);
    if (existing.direction !== "in") {
      throw new UserError("Only something received is collected.");
    }
    if (existing.collectedAt) {
      throw new UserError(
        `It was already collected by ${existing.collectedBy}.`,
      );
    }
    const [updated] = await tx
      .update(deliveryLogs)
      .set({
        collectedBy: name,
        collectedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(deliveryLogs.id, existing.id))
      .returning();
    await log(
      tx,
      org,
      userId,
      existing.id,
      updated!,
      "collected",
      `by ${name}`,
    );
    return (await toViews(tx, [updated!]))[0]!;
  });
}

/** Remove an entry made by mistake. */
export async function removeDeliveryForUser(
  userId: string,
  orgCode: string,
  id: string,
): Promise<void> {
  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const existing = await requireDelivery(tx, org, id);
    await tx.delete(deliveryLogs).where(eq(deliveryLogs.id, existing.id));
    await log(tx, org, userId, existing.id, existing, "removed");
  });
}
