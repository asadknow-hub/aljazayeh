"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AttendancePanel } from "@/app/(app)/[orgCode]/reception/attendance-panel";
import { DeliveriesPanel } from "@/app/(app)/[orgCode]/reception/deliveries-panel";
import { LeavePanel } from "@/app/(app)/[orgCode]/reception/leave-panel";
import { NoticesPanel } from "@/app/(app)/[orgCode]/reception/notices-panel";
import { PhoneListPanel } from "@/app/(app)/[orgCode]/reception/phone-list-panel";
import { TodayPanel } from "@/app/(app)/[orgCode]/reception/today-panel";
import { VisitorsPanel } from "@/app/(app)/[orgCode]/reception/visitors-panel";
import { FormsPanel } from "@/components/forms/forms-panel";
import { usePageTitle } from "@/components/providers/page-title-provider";
import { useToast } from "@/components/providers/toast-provider";
import { unwrap } from "@/lib/actions/result";
import { getAttendanceDayAction } from "@/lib/attendance/actions";
import { useSection } from "@/lib/react/use-section";
import type { AttendanceDay } from "@/lib/attendance/types";
import {
  isFormType,
  type ApprovalFormView,
  type FormType,
} from "@/lib/forms/definitions";
import {
  RECEPTION_SECTIONS,
  type ReceptionSection,
} from "@/lib/reception/sections";
import type { DeliveryView } from "@/lib/deliveries/types";
import type { NoticeView } from "@/lib/notices/types";
import type { StaffContact } from "@/lib/staff/document-queries";
import type { ExpiringDocument } from "@/lib/staff/documents";
import type { StaffOption } from "@/lib/staff/types";
import type {
  LeaveBalanceRow,
  VacationRequestView,
} from "@/lib/vacation/types";
import type { VisitorLogView } from "@/lib/visitors/types";

type ReceptionClientProps = {
  org: { name: string; code: string };
  staffOptions: StaffOption[];
  initialVacations: VacationRequestView[];
  initialVisitors: VisitorLogView[];
  /** The forms Reception raises, by kind. */
  forms: Partial<Record<FormType, ApprovalFormView[]>>;
  initialAttendance: AttendanceDay;
  /** Earlier days of this month on which somebody has no mark. */
  attendanceGaps: { date: string; missing: number }[];
  /** Notices and warnings the signed-in person may see. */
  notices: NoticeView[];
  canIssueNotice: boolean;
  /** Everyone's telephone and email. */
  contacts: StaffContact[];
  /** Staff papers that have run out or are about to. */
  expiringDocuments: ExpiringDocument[];
  /** Everyone's annual leave: earned, taken and in hand today. */
  leaveBalances: LeaveBalanceRow[];
  /** What has come in and gone out, newest first. */
  deliveries: DeliveryView[];
  /** Today's date in Dubai. */
  today: string;
  initialSection: ReceptionSection;
};

const SECTION_KEYS = RECEPTION_SECTIONS.map((item) => item.key);

export function ReceptionClient({
  org,
  staffOptions,
  initialVacations,
  initialVisitors,
  forms,
  initialAttendance,
  attendanceGaps,
  notices,
  canIssueNotice,
  contacts,
  expiringDocuments,
  leaveBalances,
  deliveries,
  today,
  initialSection,
}: ReceptionClientProps) {
  const [section, selectSection] = useSection<ReceptionSection>(
    initialSection,
    SECTION_KEYS,
  );
  usePageTitle(
    `Reception · ${RECEPTION_SECTIONS.find((item) => item.key === section)?.label ?? ""}`,
  );

  /** A day other than today that Attendance was asked to open on. */
  const [loadedDay, setLoadedDay] = useState<AttendanceDay | null>(null);
  // It stays open only while the address still asks for that day: choosing
  // Attendance in the sidebar is today again.
  const askedDate = useSearchParams().get("date");
  const otherDay = loadedDay && loadedDay.date === askedDate ? loadedDay : null;
  const { showToast } = useToast();

  /** Go to a section; Attendance can be opened on an earlier day. */
  async function open(next: ReceptionSection, date?: string) {
    if (next !== "attendance" || !date || date === today) {
      selectSection(next);
      return;
    }
    try {
      const day = await unwrap(getAttendanceDayAction(org.code, date));
      setLoadedDay(day);
      selectSection("attendance", { date });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not open that day.",
      );
    }
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
      <div className="min-w-0">
        {section === "today" ? (
          <TodayPanel
            orgCode={org.code}
            today={today}
            day={initialAttendance}
            vacations={initialVacations}
            visitors={initialVisitors}
            forms={forms}
            gaps={attendanceGaps}
            notices={notices}
            expiringDocuments={expiringDocuments}
            deliveries={deliveries}
            onOpen={open}
          />
        ) : null}
        {section === "attendance" ? (
          <AttendancePanel
            // Opened on another day, it starts afresh on that day.
            key={otherDay?.date ?? today}
            orgCode={org.code}
            today={today}
            initialDay={otherDay ?? initialAttendance}
          />
        ) : null}
        {section === "vacation" ? (
          <LeavePanel
            orgCode={org.code}
            today={today}
            staffOptions={staffOptions}
            requests={initialVacations}
            balances={leaveBalances}
          />
        ) : null}
        {section === "visitors" ? (
          <VisitorsPanel
            orgCode={org.code}
            initialVisitors={initialVisitors}
            staffNames={staffOptions.map((person) => person.fullName)}
          />
        ) : null}
        {section === "deliveries" ? (
          <DeliveriesPanel
            orgCode={org.code}
            initialDeliveries={deliveries}
            staffNames={staffOptions.map((person) => person.fullName)}
          />
        ) : null}
        {section === "phones" ? <PhoneListPanel contacts={contacts} /> : null}
        {section === "notices" ? (
          <NoticesPanel
            orgCode={org.code}
            notices={notices}
            canIssue={canIssueNotice}
          />
        ) : null}
        {isFormType(section) ? (
          <FormsPanel
            key={section}
            orgCode={org.code}
            formType={section}
            forms={forms[section] ?? []}
          />
        ) : null}
      </div>
    </main>
  );
}
