import { notFound } from "next/navigation";
import { DocumentSplit } from "@/components/documents/document-split";
import { NoticeLetter } from "@/components/notices/notice-letter";
import { NoticeSide } from "@/components/notices/notice-side";
import { can } from "@/lib/access/access";
import { appDateValue } from "@/lib/datetime/format";
import { getNoticeDocumentForUser } from "@/lib/notices/queries";
import { loadOrgPage } from "@/lib/org/page";

export const instant = false;

/** A notice: where it stands, beside the letter itself. */
export default async function NoticePage({
  params,
}: {
  params: Promise<{ orgCode: string; noticeId: string }>;
}) {
  const { orgCode, noticeId } = await params;
  const { session, org } = await loadOrgPage(orgCode);

  // Returns nothing for people who have no business with this notice.
  const notice = await getNoticeDocumentForUser(
    session.userId,
    org.code,
    noticeId,
  );
  if (!notice) notFound();

  return (
    <DocumentSplit
      // Someone who only signs it came from their tasks on the home screen.
      backHref={
        can.useReception(org.access)
          ? `/${org.code}/reception?section=notices`
          : `/${org.code}`
      }
      printLabel={
        notice.status === "ready" || notice.status === "delivered"
          ? "Print"
          : undefined
      }
      side={
        <NoticeSide orgCode={org.code} notice={notice} today={appDateValue()} />
      }
    >
      <NoticeLetter notice={notice} />
    </DocumentSplit>
  );
}
