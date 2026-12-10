import "server-only";

import { formatLeavePeriod } from "@/lib/datetime/format";
import { FORM_DEFINITIONS, formatAmount } from "@/lib/forms/definitions";
import { listFormsAwaitingMySignature } from "@/lib/forms/queries";
import {
  listInquiryTasksForUser,
  listUnassignedInquiriesForUser,
} from "@/lib/inquiries/queries";
import {
  inquiryStageLabel,
  stageNumber,
  workflowDepartmentLabel,
} from "@/lib/inquiries/stages";
import {
  listNoticesAwaitingMySignature,
  listNoticesToHandOver,
} from "@/lib/notices/queries";
import { noticeTitle } from "@/lib/notices/types";
import { normalizeOrgCode } from "@/lib/org/code";
import type { MyTask } from "@/lib/tasks/types";
import { listVacationsAwaitingMySignature } from "@/lib/vacation/queries";

/**
 * Everything waiting on one person in a company: the jobs assigned to them or
 * waiting for their approval, jobs in their department nobody has taken, and
 * the papers waiting for their signature. Each list checks access itself.
 */
export async function listMyTasksForUser(
  userId: string,
  rawOrgCode: string,
): Promise<MyTask[]> {
  const code = normalizeOrgCode(rawOrgCode);
  const [
    inquiries,
    unassigned,
    leave,
    forms,
    noticesToSign,
    noticesToHandOver,
  ] = await Promise.all([
    listInquiryTasksForUser(userId, code),
    listUnassignedInquiriesForUser(userId, code),
    listVacationsAwaitingMySignature(userId, code),
    listFormsAwaitingMySignature(userId, code),
    listNoticesAwaitingMySignature(userId, code),
    listNoticesToHandOver(userId, code),
  ]);

  return [
    ...inquiries.map(({ inquiry, reason }) => ({
      kind: "job" as const,
      href: `/${code}/${inquiry.owningDepartmentKey}/inquiries/${inquiry.id}`,
      title: `${inquiry.number} · ${inquiry.title || inquiry.customerName}`,
      detail: `Step ${stageNumber(inquiry.currentStage, inquiry.jobType)} · ${inquiryStageLabel(inquiry.currentStage)} · ${
        reason === "assigned" ? "assigned to you" : "waiting for your approval"
      }`,
      action: reason === "assigned" ? "Open" : "Open and approve",
    })),
    // Jobs waiting in the person's own department for someone to take.
    ...unassigned
      .filter((item) => !inquiries.some((task) => task.inquiry.id === item.id))
      .map((inquiry) => ({
        kind: "job" as const,
        href: `/${code}/${inquiry.owningDepartmentKey}/inquiries/${inquiry.id}`,
        title: `${inquiry.number} · ${inquiry.title || inquiry.customerName}`,
        detail: `Step ${stageNumber(inquiry.currentStage, inquiry.jobType)} · ${inquiryStageLabel(inquiry.currentStage)} · waiting in ${workflowDepartmentLabel(inquiry.owningDepartmentKey)}, nobody has taken it yet`,
        action: "Open and take it",
      })),
    ...leave.map((item) => ({
      kind: "leave" as const,
      href: `/${code}/leave/${item.id}`,
      title: `Leave request · ${item.staffName}`,
      detail: formatLeavePeriod(item.startDate, item.endDate, item.dayCount),
      action: "Open and sign",
    })),
    ...forms.map((item) => ({
      kind: "form" as const,
      href: `/${code}/forms/${item.id}`,
      title: `${FORM_DEFINITIONS[item.formType].title} · ${item.summary}`,
      detail: [
        item.referenceNo,
        item.amount ? `AED ${formatAmount(item.amount)}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      action: "Open and sign",
    })),
    ...noticesToSign.map((item) => ({
      kind: "notice" as const,
      href: `/${code}/notices/${item.id}`,
      title: `${noticeTitle(item.kind)} · ${item.staffName}`,
      detail: `${item.referenceNo} · ${item.subject}`,
      action: "Open and sign",
    })),
    // Signed by everyone: for Reception to hand to the employee.
    ...noticesToHandOver.map((item) => ({
      kind: "notice" as const,
      href: `/${code}/notices/${item.id}`,
      title: `${noticeTitle(item.kind)} · ${item.staffName}`,
      detail: `${item.referenceNo} · signed, ready to hand over`,
      action: "Open and hand over",
    })),
  ];
}
