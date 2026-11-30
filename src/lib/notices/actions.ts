"use server";

import { runAction } from "@/lib/actions/result";
import { revalidateCompanyPages } from "@/lib/actions/revalidate";
import { requireSession } from "@/lib/auth/session";
import {
  createNoticeForUser,
  deliverNoticeForUser,
  signNoticeForUser,
  withdrawNoticeForUser,
} from "@/lib/notices/queries";
import type { NoticeDeliveryInput, NoticeInput } from "@/lib/notices/types";
import type { SignoffDecision } from "@/lib/signoffs/chains";

export async function createNoticeAction(orgCode: string, input: NoticeInput) {
  return runAction(async () => {
    const session = await requireSession();
    const created = await createNoticeForUser(session.userId, orgCode, input);
    revalidateCompanyPages();
    return created;
  });
}

export async function signNoticeAction(
  orgCode: string,
  noticeId: string,
  input: { pin: string; decision: SignoffDecision; remarks: string },
) {
  return runAction(async () => {
    const session = await requireSession();
    const status = await signNoticeForUser(
      session.userId,
      orgCode,
      noticeId,
      input,
    );
    revalidateCompanyPages();
    return status;
  });
}

export async function withdrawNoticeAction(orgCode: string, noticeId: string) {
  return runAction(async () => {
    const session = await requireSession();
    await withdrawNoticeForUser(session.userId, orgCode, noticeId);
    revalidateCompanyPages();
  });
}

export async function deliverNoticeAction(
  orgCode: string,
  noticeId: string,
  input: NoticeDeliveryInput,
) {
  return runAction(async () => {
    const session = await requireSession();
    await deliverNoticeForUser(session.userId, orgCode, noticeId, input);
    revalidateCompanyPages();
  });
}
