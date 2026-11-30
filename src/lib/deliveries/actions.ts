"use server";

import { runAction } from "@/lib/actions/result";
import { revalidateCompanyPages } from "@/lib/actions/revalidate";
import { requireSession } from "@/lib/auth/session";
import {
  collectDeliveryForUser,
  createDeliveryForUser,
  removeDeliveryForUser,
  updateDeliveryForUser,
} from "@/lib/deliveries/queries";
import type { DeliveryInput } from "@/lib/deliveries/types";

export async function saveDeliveryAction(
  orgCode: string,
  id: string | null,
  input: DeliveryInput,
) {
  return runAction(async () => {
    const session = await requireSession();
    const saved = id
      ? await updateDeliveryForUser(session.userId, orgCode, id, input)
      : await createDeliveryForUser(session.userId, orgCode, input);
    revalidateCompanyPages();
    return saved;
  });
}

export async function collectDeliveryAction(
  orgCode: string,
  id: string,
  collectedBy: string,
) {
  return runAction(async () => {
    const session = await requireSession();
    const saved = await collectDeliveryForUser(
      session.userId,
      orgCode,
      id,
      collectedBy,
    );
    revalidateCompanyPages();
    return saved;
  });
}

export async function removeDeliveryAction(orgCode: string, id: string) {
  return runAction(async () => {
    const session = await requireSession();
    await removeDeliveryForUser(session.userId, orgCode, id);
    revalidateCompanyPages();
  });
}
