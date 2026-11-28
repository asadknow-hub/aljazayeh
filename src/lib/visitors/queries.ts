import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { withTenantContext, type DbTransaction } from "@/db/client";
import { inquiries, staffMembers, visitorLogs } from "@/db/schema";
import { assertCan, can } from "@/lib/access/access";
import { insertStaffActivityLog } from "@/lib/activity/record";
import { UserError } from "@/lib/errors";
import { isUuid } from "@/lib/ids";
import {
  createStarterInquiryInTx,
  loadDisplayNames,
} from "@/lib/inquiries/queries";
import {
  inquiryStageLabel,
  isInquiryStageKey,
  isInquiryWorkflowDepartmentKey,
  stageNumber,
  workflowDepartmentLabel,
} from "@/lib/inquiries/stages";
import { requireOrg, resolveOrg, type ResolvedOrg } from "@/lib/org/resolve";
import {
  visitorKindLabel,
  visitorPurposeLabel,
  type VisitorInquiry,
  type VisitorKind,
  type VisitorLogInput,
  type VisitorLogView,
  type VisitorPurpose,
} from "@/lib/visitors/types";
import {
  normalizeVisitorLogInput,
  type NormalizedVisitorLog,
} from "@/lib/visitors/validate";

type VisitorRow = typeof visitorLogs.$inferSelect;

/** Where the inquiry a visitor started stands today, in a few words. */
function inquiryOf(
  org: ResolvedOrg,
  row: {
    id: string;
    number: string;
    status: string;
    currentStage: string;
    jobType: string;
    owningDepartmentKey: string;
    assignedName: string | null;
  },
): VisitorInquiry {
  const owner = isInquiryWorkflowDepartmentKey(row.owningDepartmentKey)
    ? row.owningDepartmentKey
    : "admin";
  const open = row.status !== "completed" && row.status !== "cancelled";
  const step = isInquiryStageKey(row.currentStage)
    ? `Step ${stageNumber(row.currentStage, row.jobType === "export" ? "export" : "local")} · ${inquiryStageLabel(row.currentStage)}`
    : "";
  return {
    id: row.id,
    number: row.number,
    open,
    state:
      row.status === "completed"
        ? "Completed"
        : row.status === "cancelled"
          ? "Closed as lost"
          : `${step} · ${
              row.assignedName
                ? `with ${row.assignedName}`
                : `waiting in ${workflowDepartmentLabel(owner)}, not taken yet`
            }`,
    href: can.viewInquiry(org.access, owner)
      ? `/${org.code}/${owner}/inquiries/${row.id}`
      : null,
  };
}

async function loadVisitors(
  tx: DbTransaction,
  org: ResolvedOrg,
  id?: string,
): Promise<VisitorLogView[]> {
  const rows = await tx
    .select({
      visitor: visitorLogs,
      inquiryNumber: inquiries.inquiryNumber,
      inquiryStatus: inquiries.status,
      currentStage: inquiries.currentStage,
      jobType: inquiries.jobType,
      owningDepartmentKey: inquiries.owningDepartmentKey,
      assignedName: staffMembers.fullName,
    })
    .from(visitorLogs)
    .leftJoin(inquiries, eq(inquiries.id, visitorLogs.inquiryId))
    .leftJoin(staffMembers, eq(staffMembers.id, inquiries.assignedStaffId))
    .where(
      and(
        eq(visitorLogs.organizationId, org.id),
        id ? eq(visitorLogs.id, id) : undefined,
      ),
    )
    .orderBy(desc(visitorLogs.visitedAt), desc(visitorLogs.createdAt));
  const names = await loadDisplayNames(
    tx,
    rows.map((row) => row.visitor.loggedByUserId),
  );

  return rows.map(({ visitor, ...inquiry }) => ({
    id: visitor.id,
    kind: visitor.kind as VisitorKind,
    fullName: visitor.fullName,
    company: visitor.company,
    phone: visitor.phone,
    toSee: visitor.toSee,
    visitedAt: visitor.visitedAt.toISOString(),
    purpose: visitor.purpose as VisitorPurpose,
    notes: visitor.notes,
    loggedByName: names.get(visitor.loggedByUserId) ?? "",
    inquiry:
      visitor.inquiryId && inquiry.inquiryNumber !== null
        ? inquiryOf(org, {
            id: visitor.inquiryId,
            number: inquiry.inquiryNumber,
            status: inquiry.inquiryStatus ?? "",
            currentStage: inquiry.currentStage ?? "",
            jobType: inquiry.jobType ?? "",
            owningDepartmentKey: inquiry.owningDepartmentKey ?? "",
            assignedName: inquiry.assignedName,
          })
        : null,
  }));
}

/** Everyone who came to the door or called, newest first. */
export async function listVisitorLogsForUser(
  userId: string,
  orgCode: string,
): Promise<VisitorLogView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return [];
    return loadVisitors(tx, org);
  });
}

const describe = (visitor: NormalizedVisitorLog | VisitorRow) =>
  [
    visitor.company,
    visitor.phone,
    visitorPurposeLabel(visitor.purpose),
    visitor.toSee ? `to see ${visitor.toSee}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

async function log(
  tx: DbTransaction,
  org: ResolvedOrg,
  userId: string,
  visitorId: string,
  visitor: NormalizedVisitorLog | VisitorRow,
  action: "logged" | "corrected" | "removed",
) {
  await insertStaffActivityLog(tx, {
    organizationId: org.id,
    staffId: null,
    category: "visitor",
    action,
    summary: `${visitorKindLabel(visitor.kind)}: ${visitor.fullName}`,
    details: describe(visitor),
    referenceType: "visitor_log",
    referenceId: visitorId,
    actorUserId: userId,
  });
}

async function requireVisitor(
  tx: DbTransaction,
  org: ResolvedOrg,
  visitorId: string,
): Promise<VisitorRow> {
  const [row] = isUuid(visitorId)
    ? await tx
        .select()
        .from(visitorLogs)
        .where(
          and(
            eq(visitorLogs.id, visitorId),
            eq(visitorLogs.organizationId, org.id),
          ),
        )
        .limit(1)
    : [];
  if (!row) throw new UserError("That entry is no longer there.");
  return row;
}

/**
 * Log a visitor or a call. One that is about an inquiry starts the inquiry
 * at once, in the department that handles the first step.
 */
export async function createVisitorLogForUser(
  userId: string,
  orgCode: string,
  input: VisitorLogInput,
): Promise<VisitorLogView> {
  const visitor = normalizeVisitorLogInput(input);

  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));

    const id = crypto.randomUUID();
    await tx.insert(visitorLogs).values({
      id,
      organizationId: org.id,
      ...visitor,
      loggedByUserId: userId,
    });
    if (visitor.purpose === "inquiry") {
      await createStarterInquiryInTx(tx, org, userId, { id, ...visitor });
    }
    await log(tx, org, userId, id, visitor, "logged");

    return (await loadVisitors(tx, org, id))[0]!;
  });
}

/**
 * Correct an entry. One that started an inquiry stays an inquiry: the job
 * exists and is corrected on its own page. Any other entry that turns out
 * to be an inquiry starts one when its purpose is changed.
 */
export async function updateVisitorLogForUser(
  userId: string,
  orgCode: string,
  visitorId: string,
  input: VisitorLogInput,
): Promise<VisitorLogView> {
  const visitor = normalizeVisitorLogInput(input);

  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const existing = await requireVisitor(tx, org, visitorId);
    if (existing.inquiryId && visitor.purpose !== "inquiry") {
      throw new UserError(
        "This entry started an inquiry, so its purpose stays Inquiry. The inquiry itself is closed on its own page if it is not going ahead.",
      );
    }

    await tx
      .update(visitorLogs)
      .set({ ...visitor, updatedAt: new Date() })
      .where(eq(visitorLogs.id, existing.id));
    if (visitor.purpose === "inquiry" && !existing.inquiryId) {
      await createStarterInquiryInTx(tx, org, userId, {
        id: existing.id,
        ...visitor,
      });
    }
    await log(tx, org, userId, existing.id, visitor, "corrected");

    return (await loadVisitors(tx, org, existing.id))[0]!;
  });
}

/** Remove an entry made by mistake. One that started an inquiry stays. */
export async function removeVisitorLogForUser(
  userId: string,
  orgCode: string,
  visitorId: string,
): Promise<void> {
  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const existing = await requireVisitor(tx, org, visitorId);
    if (existing.inquiryId) {
      throw new UserError(
        "This entry started an inquiry and stays on the register. Close the inquiry as lost on its own page if it is not going ahead.",
      );
    }
    await tx.delete(visitorLogs).where(eq(visitorLogs.id, existing.id));
    await log(tx, org, userId, existing.id, existing, "removed");
  });
}
