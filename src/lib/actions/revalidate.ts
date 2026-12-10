import "server-only";

import { revalidatePath } from "next/cache";

/**
 * Refresh every page and the frame around them. Most changes show up in
 * several places at once (lists, queues, the dashboard, what the sidebar
 * offers), so pages are not refreshed one by one.
 */
export function revalidateCompanyPages() {
  revalidatePath("/", "layout");
}
