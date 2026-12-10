"use server";

import { getSession } from "@/lib/auth/session";
import { listMyTasksForUser } from "@/lib/tasks/queries";
import type { MyTask } from "@/lib/tasks/types";

/** What is waiting on the signed-in person, for the bell in the top bar. */
export async function getMyTasksAction(orgCode: string): Promise<MyTask[]> {
  const session = await getSession();
  if (!session) return [];
  return listMyTasksForUser(session.userId, orgCode);
}
