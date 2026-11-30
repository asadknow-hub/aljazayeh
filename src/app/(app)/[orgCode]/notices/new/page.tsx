import { notFound } from "next/navigation";
import { NoticeEditor } from "@/components/notices/notice-editor";
import { can } from "@/lib/access/access";
import { getNoticeDraftContextForUser } from "@/lib/notices/queries";
import { firstParam, loadOrgPage } from "@/lib/org/page";

export const instant = false;

/** Write a notice or warning for an employee. */
export default async function NewNoticePage({
  params,
  searchParams,
}: {
  params: Promise<{ orgCode: string }>;
  searchParams: Promise<{ staff?: string | string[] }>;
}) {
  const { session, org } = await loadOrgPage(
    (await params).orgCode,
    can.issueNotice,
  );
  const context = await getNoticeDraftContextForUser(session.userId, org.code);
  if (!context) notFound();

  return (
    <NoticeEditor
      orgCode={org.code}
      context={context}
      now={new Date().toISOString()}
      listHref={`/${org.code}/reception?section=notices`}
      startWith={firstParam((await searchParams).staff)}
    />
  );
}
