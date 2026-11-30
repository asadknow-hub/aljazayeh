import "server-only";

import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { withTenantContext, type DbTransaction } from "@/db/client";
import { organizationSettings, staffMembers, staffNotices } from "@/db/schema";
import { assertCan, can } from "@/lib/access/access";
import { insertStaffActivityLog } from "@/lib/activity/record";
import { isIsoDate } from "@/lib/datetime/calendar";
import { appDateValue, formatFormDate } from "@/lib/datetime/format";
import { nextDocumentNumber } from "@/lib/documents/numbering";
import { UserError } from "@/lib/errors";
import { isUuid } from "@/lib/ids";
import { loadDisplayNames } from "@/lib/inquiries/queries";
import {
  DELIVERY_METHODS,
  isDeliveryMethod,
  isNoticeKind,
  MAX_NOTICE_BODY,
  MAX_NOTICE_SIGNERS,
  MAX_NOTICE_SUBJECT,
  noticeTitle,
  type DeliveryMethod,
  type NoticeDeliveryInput,
  type NoticeDocument,
  type NoticeDraftContext,
  type NoticeInput,
  type NoticeKind,
  type NoticeSigner,
  type NoticeStatus,
  type NoticeView,
} from "@/lib/notices/types";
import { requireOrg, resolveOrg, type ResolvedOrg } from "@/lib/org/resolve";
import { loadPositions } from "@/lib/organization/positions";
import {
  namedSignerKey,
  PREPARER_KEY,
  type NamedSigners,
  type SignoffDecision,
  type SignoffState,
} from "@/lib/signoffs/chains";
import { verifyApprovalPin } from "@/lib/signoffs/credentials";
import {
  isSignerOf,
  loadSignoffState,
  signAsPreparer,
  signNextStep,
} from "@/lib/signoffs/queries";

type NoticeRow = typeof staffNotices.$inferSelect;

/** What a notice's signatures are filed under. */
const DOCUMENT_TYPE = "staff_notice";
const COUNTER_KEY = "NTC";

/** Reception sees a notice once it is theirs to hand over. */
const FOR_RECEPTION: NoticeStatus[] = ["ready", "delivered"];

async function staffNames(
  tx: DbTransaction,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await tx
    .select({ id: staffMembers.id, fullName: staffMembers.fullName })
    .from(staffMembers)
    .where(inArray(staffMembers.id, ids));
  return new Map(rows.map((row) => [row.id, row.fullName]));
}

/** The boxes of a notice: its writer's, then the people named on it. */
async function signersOf(
  tx: DbTransaction,
  notice: Pick<NoticeRow, "signers">,
): Promise<NamedSigners> {
  const names = await staffNames(
    tx,
    notice.signers.map((signer) => signer.staffId),
  );
  return {
    type: DOCUMENT_TYPE,
    boxes: [
      {
        key: PREPARER_KEY,
        label: "Issued by",
        staffId: null,
        staffName: "",
        title: "Issued by",
      },
      ...notice.signers.map((signer) => ({
        key: namedSignerKey(signer.staffId),
        label: signer.label,
        staffId: signer.staffId,
        staffName: names.get(signer.staffId) ?? "",
        title: signer.label,
      })),
    ],
  };
}

/** Signatures are final once a notice has left the signing round. */
const finished = (status: string) => status !== "pending";

function stateOf(row: NoticeRow, signoffs: SignoffState | null): string {
  switch (row.status as NoticeStatus) {
    case "pending": {
      const next = signoffs?.steps.find((step) => !step.signed);
      return next?.expectedName
        ? `Waiting for ${next.expectedName} to sign`
        : "Being signed";
    }
    case "rejected":
      return "Rejected by a signer";
    case "ready":
      return "Ready to hand over";
    case "delivered":
      return row.deliveryMethod === "sent"
        ? `Sent ${formatFormDate(row.deliveredOn ?? "")}`
        : `Handed over ${formatFormDate(row.deliveredOn ?? "")}`;
    default:
      return "Withdrawn";
  }
}

async function toViews(
  tx: DbTransaction,
  org: ResolvedOrg,
  rows: NoticeRow[],
): Promise<NoticeView[]> {
  const staff = new Map(
    rows.length === 0
      ? []
      : (
          await tx
            .select({
              id: staffMembers.id,
              fullName: staffMembers.fullName,
              jobTitle: staffMembers.jobTitle,
            })
            .from(staffMembers)
            .where(
              inArray(
                staffMembers.id,
                rows.map((row) => row.staffId),
              ),
            )
        ).map((row) => [row.id, row]),
  );
  const issuers = await loadDisplayNames(
    tx,
    rows.map((row) => row.createdByUserId),
  );

  const views: NoticeView[] = [];
  for (const row of rows) {
    const signoffs =
      row.status === "pending"
        ? await loadSignoffState(tx, org, await signersOf(tx, row), row.id, {
            finished: false,
          })
        : null;
    views.push({
      id: row.id,
      referenceNo: row.referenceNo,
      kind: row.kind as NoticeKind,
      staffId: row.staffId,
      staffName: staff.get(row.staffId)?.fullName ?? "",
      staffJobTitle: staff.get(row.staffId)?.jobTitle ?? "",
      subject: row.subject,
      status: row.status as NoticeStatus,
      state: stateOf(row, signoffs),
      issuedByName: issuers.get(row.createdByUserId) ?? "",
      createdAt: row.createdAt.toISOString(),
      deliveredOn: row.deliveredOn,
    });
  }
  return views;
}

async function loadRows(
  tx: DbTransaction,
  org: ResolvedOrg,
  statuses?: NoticeStatus[],
): Promise<NoticeRow[]> {
  return tx
    .select()
    .from(staffNotices)
    .where(
      and(
        eq(staffNotices.organizationId, org.id),
        statuses ? inArray(staffNotices.status, statuses) : undefined,
      ),
    )
    .orderBy(desc(staffNotices.createdAt));
}

/**
 * The notices, for Reception's list: every one for those who run the
 * company, and for Reception the ones that are theirs to hand over or that
 * they have handed over.
 */
export async function listNoticesForUser(
  userId: string,
  orgCode: string,
): Promise<NoticeView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org) return [];
    if (can.issueNotice(org.access)) {
      return toViews(tx, org, await loadRows(tx, org));
    }
    if (can.useReception(org.access)) {
      return toViews(tx, org, await loadRows(tx, org, FOR_RECEPTION));
    }
    return [];
  });
}

/** Notices whose next signature is the signed-in person's. */
export async function listNoticesAwaitingMySignature(
  userId: string,
  orgCode: string,
): Promise<NoticeView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org) return [];
    const mine: NoticeRow[] = [];
    for (const row of await loadRows(tx, org, ["pending"])) {
      const state = await loadSignoffState(
        tx,
        org,
        await signersOf(tx, row),
        row.id,
        { finished: false },
      );
      if (state.canSign) mine.push(row);
    }
    return toViews(tx, org, mine);
  });
}

/** Signed notices waiting for someone at Reception to hand them over. */
export async function listNoticesToHandOver(
  userId: string,
  orgCode: string,
): Promise<NoticeView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return [];
    // On the home screen of the people who work at Reception, not of
    // everyone who may open it.
    if (!(org.access.departments as string[]).includes("reception")) return [];
    return toViews(tx, org, await loadRows(tx, org, ["ready"]));
  });
}

/** One employee's notices, for their staff record. */
export async function listStaffNoticesForUser(
  userId: string,
  orgCode: string,
  staffId: string,
): Promise<NoticeView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.issueNotice(org.access) || !isUuid(staffId)) return [];
    return toViews(
      tx,
      org,
      (await loadRows(tx, org)).filter((row) => row.staffId === staffId),
    );
  });
}

async function findNotice(
  tx: DbTransaction,
  org: ResolvedOrg,
  noticeId: string,
): Promise<NoticeRow | null> {
  if (!isUuid(noticeId)) return null;
  const [row] = await tx
    .select()
    .from(staffNotices)
    .where(
      and(
        eq(staffNotices.id, noticeId),
        eq(staffNotices.organizationId, org.id),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function loadCompany(tx: DbTransaction, org: ResolvedOrg) {
  const [settings] = await tx
    .select({
      nameArabic: organizationSettings.nameArabic,
      logoImage: organizationSettings.logoImage,
    })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, org.id))
    .limit(1);
  return {
    name: org.name,
    nameArabic: settings?.nameArabic ?? "",
    logoImage: settings?.logoImage ?? null,
  };
}

/**
 * A notice with its signatures. Open to those who run the company, to its
 * signers, to Reception once it is theirs to hand over, and to the employee
 * once it has reached them.
 */
export async function getNoticeDocumentForUser(
  userId: string,
  orgCode: string,
  noticeId: string,
): Promise<NoticeDocument | null> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org) return null;
    const row = await findNotice(tx, org, noticeId);
    if (!row) return null;

    const signers = await signersOf(tx, row);
    const status = row.status as NoticeStatus;
    const mayView =
      can.issueNotice(org.access) ||
      (can.useReception(org.access) && FOR_RECEPTION.includes(status)) ||
      (status === "delivered" && row.staffId === org.access.staffId) ||
      (await isSignerOf(tx, org, userId, signers, row.id));
    if (!mayView) return null;

    const signoffs = await loadSignoffState(tx, org, signers, row.id, {
      finished: finished(status),
    });
    const [view] = await toViews(tx, org, [row]);
    const [employee] = await tx
      .select({
        fullName: staffMembers.fullName,
        jobTitle: staffMembers.jobTitle,
        employeeCode: staffMembers.employeeCode,
      })
      .from(staffMembers)
      .where(eq(staffMembers.id, row.staffId))
      .limit(1);
    const deliverer = row.deliveredByUserId
      ? (await loadDisplayNames(tx, [row.deliveredByUserId])).get(
          row.deliveredByUserId,
        )
      : "";

    return {
      ...view!,
      // Read from the round itself, so it names who is next.
      state: stateOf(row, signoffs),
      body: row.body,
      company: await loadCompany(tx, org),
      employee: employee ?? { fullName: "", jobTitle: "", employeeCode: "" },
      signoffs,
      deliveryMethod: isDeliveryMethod(row.deliveryMethod)
        ? row.deliveryMethod
        : "",
      deliveryNote: row.deliveryNote,
      deliveredByName: deliverer ?? "",
      canDeliver: status === "ready" && can.useReception(org.access),
      canWithdraw:
        can.issueNotice(org.access) &&
        (status === "pending" || status === "ready" || status === "rejected"),
    };
  });
}

/** Everyone who can be asked to sign: active staff who have a login. */
async function loadSigners(
  tx: DbTransaction,
  org: ResolvedOrg,
): Promise<NoticeSigner[]> {
  const people = await tx
    .select({
      id: staffMembers.id,
      fullName: staffMembers.fullName,
      jobTitle: staffMembers.jobTitle,
    })
    .from(staffMembers)
    .where(
      and(
        eq(staffMembers.organizationId, org.id),
        eq(staffMembers.status, "active"),
        isNotNull(staffMembers.userId),
      ),
    )
    .orderBy(staffMembers.fullName);
  // Someone on the organisation chart signs under their position.
  const positions = await loadPositions(tx, org.id);
  return people.map((person) => ({
    staffId: person.id,
    fullName: person.fullName,
    label:
      positions.find((position) => position.staffId === person.id)?.title ||
      person.jobTitle ||
      "Signed by",
  }));
}

/** What the page for writing a new notice needs. */
export async function getNoticeDraftContextForUser(
  userId: string,
  orgCode: string,
): Promise<NoticeDraftContext | null> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.issueNotice(org.access)) return null;

    const employees = await tx
      .select({
        id: staffMembers.id,
        fullName: staffMembers.fullName,
        jobTitle: staffMembers.jobTitle,
        employeeCode: staffMembers.employeeCode,
      })
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.organizationId, org.id),
          eq(staffMembers.status, "active"),
        ),
      )
      .orderBy(staffMembers.fullName);
    const me = employees.find((person) => person.id === org.access.staffId);

    return {
      company: await loadCompany(tx, org),
      issuedBy: { fullName: me?.fullName ?? "", jobTitle: me?.jobTitle ?? "" },
      employees,
      // The writer signs it by issuing it.
      signers: (await loadSigners(tx, org)).filter(
        (signer) => signer.staffId !== org.access.staffId,
      ),
    };
  });
}

async function log(
  tx: DbTransaction,
  org: ResolvedOrg,
  userId: string,
  notice: NoticeRow,
  action: string,
  details: string,
  status: string,
) {
  await insertStaffActivityLog(tx, {
    organizationId: org.id,
    staffId: notice.staffId,
    category: "notice",
    action,
    summary: `${noticeTitle(notice.kind)} ${notice.referenceNo}`,
    details,
    status,
    referenceType: "staff_notice",
    referenceId: notice.id,
    actorUserId: userId,
  });
}

/**
 * Issue a notice or warning. It goes round the people named on it in the
 * order given; with nobody named it goes straight to Reception.
 */
export async function createNoticeForUser(
  userId: string,
  orgCode: string,
  input: NoticeInput,
): Promise<NoticeView> {
  const subject = String(input.subject ?? "")
    .trim()
    .replace(/\s+/g, " ");
  const body = String(input.body ?? "").trim();
  if (!isNoticeKind(input.kind)) throw new UserError("Choose what it is.");
  if (!subject) throw new UserError("Say what it is about.");
  if (subject.length > MAX_NOTICE_SUBJECT) {
    throw new UserError("The subject is too long.");
  }
  if (!body) throw new UserError("Write what the employee is being told.");
  if (body.length > MAX_NOTICE_BODY) {
    throw new UserError("The text is too long for one letter.");
  }
  const signerIds = [...new Set(input.signerIds ?? [])];
  if (signerIds.length > MAX_NOTICE_SIGNERS) {
    throw new UserError(
      `A notice is signed by at most ${MAX_NOTICE_SIGNERS} people besides its writer.`,
    );
  }

  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.issueNotice(org.access));

    const [employee] = isUuid(input.staffId)
      ? await tx
          .select({ id: staffMembers.id, status: staffMembers.status })
          .from(staffMembers)
          .where(
            and(
              eq(staffMembers.id, input.staffId),
              eq(staffMembers.organizationId, org.id),
            ),
          )
          .limit(1)
      : [];
    if (!employee || employee.status !== "active") {
      throw new UserError("Select the employee it is for.");
    }

    const available = await loadSigners(tx, org);
    const signers = signerIds.map((id) => {
      const person = available.find((item) => item.staffId === id);
      if (!person) {
        throw new UserError(
          "One of the people chosen to sign cannot sign: they need to be active and have a login.",
        );
      }
      if (id === org.access.staffId) {
        throw new UserError(
          "You sign it by issuing it; choose the others who sign.",
        );
      }
      if (id === employee.id) {
        throw new UserError(
          "The employee it is for does not sign it as an approver; they sign for receiving it.",
        );
      }
      return { staffId: id, label: person.label };
    });

    const [created] = await tx
      .insert(staffNotices)
      .values({
        organizationId: org.id,
        referenceNo: await nextDocumentNumber(tx, org, COUNTER_KEY),
        kind: input.kind,
        staffId: employee.id,
        subject,
        body,
        signers,
        status: signers.length > 0 ? "pending" : "ready",
        createdByUserId: userId,
      })
      .returning();
    await signAsPreparer(
      tx,
      org,
      userId,
      await signersOf(tx, created!),
      created!.id,
    );
    await log(tx, org, userId, created!, "issued", subject, created!.status);

    return (await toViews(tx, org, [created!]))[0]!;
  });
}

/** Sign or reject as the next signer, confirming with the approval PIN. */
export async function signNoticeForUser(
  userId: string,
  orgCode: string,
  noticeId: string,
  input: { pin: string; decision: SignoffDecision; remarks: string },
): Promise<NoticeStatus> {
  await verifyApprovalPin(userId, input.pin);

  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    const notice = await findNotice(tx, org, noticeId);
    if (!notice) throw new UserError("Notice not found.");
    if (notice.status !== "pending") {
      throw new UserError("This notice is no longer being signed.");
    }

    const state = await signNextStep(
      tx,
      org,
      userId,
      await signersOf(tx, notice),
      notice.id,
      input,
    );
    // Signed by everyone, it is Reception's to hand over.
    const status: NoticeStatus =
      state.status === "approved"
        ? "ready"
        : state.status === "rejected"
          ? "rejected"
          : "pending";
    if (status !== "pending") {
      await tx
        .update(staffNotices)
        .set({ status, updatedAt: new Date() })
        .where(eq(staffNotices.id, notice.id));
    }
    await log(
      tx,
      org,
      userId,
      notice,
      input.decision === "rejected" ? "rejected" : "signed",
      input.remarks.trim(),
      status,
    );
    return status;
  });
}

/** Take a notice back before it has reached the employee. */
export async function withdrawNoticeForUser(
  userId: string,
  orgCode: string,
  noticeId: string,
): Promise<void> {
  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.issueNotice(org.access));
    const notice = await findNotice(tx, org, noticeId);
    if (!notice) throw new UserError("Notice not found.");
    if (notice.status === "delivered") {
      throw new UserError(
        "This notice has already reached the employee and cannot be taken back.",
      );
    }
    if (notice.status === "withdrawn") return;
    await tx
      .update(staffNotices)
      .set({ status: "withdrawn", updatedAt: new Date() })
      .where(eq(staffNotices.id, notice.id));
    await log(
      tx,
      org,
      userId,
      notice,
      "withdrawn",
      notice.subject,
      "withdrawn",
    );
  });
}

/** Reception records that a signed notice has reached the employee. */
export async function deliverNoticeForUser(
  userId: string,
  orgCode: string,
  noticeId: string,
  input: NoticeDeliveryInput,
): Promise<void> {
  const note = String(input.note ?? "").trim();
  if (!isDeliveryMethod(input.method)) {
    throw new UserError("Say how it reached the employee.");
  }
  const method: DeliveryMethod = input.method;
  if (!isIsoDate(input.deliveredOn) || input.deliveredOn > appDateValue()) {
    throw new UserError("Enter the day it reached the employee.");
  }
  if (method === "sent" && !note) {
    throw new UserError(
      "Say how it was sent: by WhatsApp, by email, with whom.",
    );
  }
  if (note.length > 500) throw new UserError("The note is too long.");

  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const notice = await findNotice(tx, org, noticeId);
    if (!notice) throw new UserError("Notice not found.");
    if (notice.status !== "ready") {
      throw new UserError(
        notice.status === "delivered"
          ? "This notice has already been handed over."
          : "This notice is not ready to hand over.",
      );
    }
    if (input.deliveredOn < appDateValue(notice.createdAt)) {
      throw new UserError(
        "It cannot have reached the employee before it was issued.",
      );
    }

    await tx
      .update(staffNotices)
      .set({
        status: "delivered",
        deliveryMethod: method,
        deliveredOn: input.deliveredOn,
        deliveryNote: note,
        deliveredByUserId: userId,
        updatedAt: new Date(),
      })
      .where(eq(staffNotices.id, notice.id));
    await log(
      tx,
      org,
      userId,
      notice,
      "delivered",
      [DELIVERY_METHODS.find((item) => item.key === method)!.printed, note]
        .filter(Boolean)
        .join(" · "),
      "delivered",
    );
  });
}
