import "server-only";

import { and, asc, eq, isNotNull, lte } from "drizzle-orm";
import { withTenantContext } from "@/db/client";
import { staffDocuments, staffMembers } from "@/db/schema";
import { assertCan, can } from "@/lib/access/access";
import { insertStaffActivityLog } from "@/lib/activity/record";
import { addDays, daysInclusive, isIsoDate } from "@/lib/datetime/calendar";
import { appDateValue } from "@/lib/datetime/format";
import { UserError } from "@/lib/errors";
import { isUuid } from "@/lib/ids";
import { requireOrg, resolveOrg } from "@/lib/org/resolve";
import {
  DOCUMENT_REMINDER_DAYS,
  isStaffDocumentKind,
  STAFF_DOCUMENT_KINDS,
  staffDocumentLabel,
  type ExpiringDocument,
  type StaffDocument,
} from "@/lib/staff/documents";

/** An employee's papers, one line for every kind, filled in or not. */
export async function getStaffDocumentsForUser(
  userId: string,
  orgCode: string,
  staffId: string,
): Promise<StaffDocument[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.manageStaff(org.access) || !isUuid(staffId)) return [];

    const [staff] = await tx
      .select({ passportNumber: staffMembers.passportNumber })
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.id, staffId),
          eq(staffMembers.organizationId, org.id),
        ),
      )
      .limit(1);
    if (!staff) return [];
    const rows = await tx
      .select()
      .from(staffDocuments)
      .where(eq(staffDocuments.staffId, staffId));

    return STAFF_DOCUMENT_KINDS.map(({ key }) => {
      const row = rows.find((item) => item.kind === key);
      return {
        kind: key,
        // The passport's number is the one on the profile.
        number: key === "passport" ? staff.passportNumber : (row?.number ?? ""),
        expiresOn: row?.expiresOn ?? "",
      };
    });
  });
}

/** Save an employee's papers: their numbers and the days they run out. */
export async function saveStaffDocumentsForUser(
  userId: string,
  orgCode: string,
  staffId: string,
  input: StaffDocument[],
): Promise<StaffDocument[]> {
  const documents = (input ?? []).map((item) => {
    if (!isStaffDocumentKind(item.kind)) {
      throw new UserError("Unknown kind of document.");
    }
    const number = String(item.number ?? "")
      .trim()
      .toUpperCase();
    const expiresOn = String(item.expiresOn ?? "").trim();
    if (number.length > 60) {
      throw new UserError(`${staffDocumentLabel(item.kind)}: the number is too long.`);
    }
    if (expiresOn && !isIsoDate(expiresOn)) {
      throw new UserError(
        `${staffDocumentLabel(item.kind)}: the expiry date is not a valid date.`,
      );
    }
    return { kind: item.kind, number, expiresOn };
  });

  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.manageStaff(org.access));
    const [staff] = isUuid(staffId)
      ? await tx
          .select({ id: staffMembers.id })
          .from(staffMembers)
          .where(
            and(
              eq(staffMembers.id, staffId),
              eq(staffMembers.organizationId, org.id),
            ),
          )
          .limit(1)
      : [];
    if (!staff) throw new UserError("Staff member not found.");

    for (const document of documents) {
      if (document.kind === "passport") {
        await tx
          .update(staffMembers)
          .set({ passportNumber: document.number, updatedAt: new Date() })
          .where(eq(staffMembers.id, staff.id));
      }
      const number = document.kind === "passport" ? "" : document.number;
      if (!number && !document.expiresOn) {
        await tx
          .delete(staffDocuments)
          .where(
            and(
              eq(staffDocuments.staffId, staff.id),
              eq(staffDocuments.kind, document.kind),
            ),
          );
        continue;
      }
      await tx
        .insert(staffDocuments)
        .values({
          organizationId: org.id,
          staffId: staff.id,
          kind: document.kind,
          number,
          expiresOn: document.expiresOn || null,
        })
        .onConflictDoUpdate({
          target: [staffDocuments.staffId, staffDocuments.kind],
          set: {
            number,
            expiresOn: document.expiresOn || null,
            updatedAt: new Date(),
          },
        });
    }

    const dated = documents.filter((item) => item.expiresOn);
    await insertStaffActivityLog(tx, {
      organizationId: org.id,
      staffId: staff.id,
      category: "staff",
      action: "documents_updated",
      summary: "Documents updated",
      details: dated
        .map((item) => `${staffDocumentLabel(item.kind)} to ${item.expiresOn}`)
        .join(" · "),
      referenceType: "staff_member",
      referenceId: staff.id,
      actorUserId: userId,
    });
  });

  return getStaffDocumentsForUser(userId, orgCode, staffId);
}

/**
 * Papers of people still with the company that have run out, or will
 * within the reminder period, the most pressing first. For whoever keeps
 * the staff records and for Reception, who chase them.
 */
export async function listExpiringDocumentsForUser(
  userId: string,
  orgCode: string,
): Promise<ExpiringDocument[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org) return [];
    if (!can.manageStaff(org.access) && !can.useReception(org.access)) {
      return [];
    }

    const today = appDateValue();
    const rows = await tx
      .select({
        staffId: staffMembers.id,
        staffName: staffMembers.fullName,
        kind: staffDocuments.kind,
        expiresOn: staffDocuments.expiresOn,
      })
      .from(staffDocuments)
      .innerJoin(staffMembers, eq(staffMembers.id, staffDocuments.staffId))
      .where(
        and(
          eq(staffDocuments.organizationId, org.id),
          eq(staffMembers.status, "active"),
          isNotNull(staffDocuments.expiresOn),
          lte(staffDocuments.expiresOn, addDays(today, DOCUMENT_REMINDER_DAYS)),
        ),
      )
      .orderBy(asc(staffDocuments.expiresOn), asc(staffMembers.fullName));

    return rows.flatMap((row) =>
      row.expiresOn && isStaffDocumentKind(row.kind)
        ? [
            {
              staffId: row.staffId,
              staffName: row.staffName,
              kind: row.kind,
              expiresOn: row.expiresOn,
              daysLeft:
                row.expiresOn >= today
                  ? daysInclusive(today, row.expiresOn) - 1
                  : -(daysInclusive(row.expiresOn, today) - 1),
            },
          ]
        : [],
    );
  });
}

/** Everyone's telephone, for Reception to put a call through. */
export type StaffContact = {
  staffId: string;
  fullName: string;
  employeeCode: string;
  jobTitle: string;
  phone: string;
  email: string;
};

export async function listStaffContactsForUser(
  userId: string,
  orgCode: string,
): Promise<StaffContact[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return [];
    const rows = await tx
      .select({
        staffId: staffMembers.id,
        fullName: staffMembers.fullName,
        employeeCode: staffMembers.employeeCode,
        jobTitle: staffMembers.jobTitle,
        phone: staffMembers.phone,
        email: staffMembers.email,
      })
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.organizationId, org.id),
          eq(staffMembers.status, "active"),
        ),
      )
      .orderBy(asc(staffMembers.fullName));
    return rows;
  });
}
