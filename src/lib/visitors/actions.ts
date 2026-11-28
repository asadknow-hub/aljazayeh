"use server";

import { runAction } from "@/lib/actions/result";
import { revalidateCompanyPages } from "@/lib/actions/revalidate";
import { requireSession } from "@/lib/auth/session";
import {
  createVisitorLogForUser,
  removeVisitorLogForUser,
  updateVisitorLogForUser,
} from "@/lib/visitors/queries";
import type { VisitorLogInput } from "@/lib/visitors/types";

export async function createVisitorLogAction(
  orgCode: string,
  input: VisitorLogInput,
) {
  return runAction(async () => {
    const session = await requireSession();
    const created = await createVisitorLogForUser(
      session.userId,
      orgCode,
      input,
    );
    revalidateCompanyPages();
    return created;
  });
}

export async function updateVisitorLogAction(
  orgCode: string,
  visitorId: string,
  input: VisitorLogInput,
) {
  return runAction(async () => {
    const session = await requireSession();
    const updated = await updateVisitorLogForUser(
      session.userId,
      orgCode,
      visitorId,
      input,
    );
    revalidateCompanyPages();
    return updated;
  });
}

export async function removeVisitorLogAction(
  orgCode: string,
  visitorId: string,
) {
  return runAction(async () => {
    const session = await requireSession();
    await removeVisitorLogForUser(session.userId, orgCode, visitorId);
    revalidateCompanyPages();
  });
}
