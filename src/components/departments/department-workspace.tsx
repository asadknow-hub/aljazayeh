"use client";

import { useMemo } from "react";
import { InquiriesListPanel } from "@/components/inquiries/inquiries-list-panel";
import { usePageTitle } from "@/components/providers/page-title-provider";
import { BankAccountsPanel } from "@/components/banks/bank-accounts-panel";
import { FormsPanel } from "@/components/forms/forms-panel";
import type { BankAccount } from "@/lib/banks/types";
import { useSection } from "@/lib/react/use-section";
import {
  BANKS_SECTION,
  departmentSections,
  type DepartmentSection,
} from "@/lib/departments/sections";
import {
  isFormType,
  type ApprovalFormView,
  type FormType,
} from "@/lib/forms/definitions";
import {
  workflowDepartmentLabel,
  type InquiryWorkflowDepartmentKey,
} from "@/lib/inquiries/stages";
import type { StepTemplate } from "@/lib/inquiries/stage-forms";
import type { AssignableStaff, InquirySummary } from "@/lib/inquiries/types";

type DepartmentWorkspaceProps = {
  org: { name: string; code: string };
  departmentKey: InquiryWorkflowDepartmentKey;
  initialSection: DepartmentSection;
  inquiries: InquirySummary[];
  myStaffId: string;
  assignable: Partial<Record<InquiryWorkflowDepartmentKey, AssignableStaff[]>>;
  /** What the company asks for on a new inquiry. */
  inquiryTemplate: StepTemplate;
  /** The forms this department raises, by kind. */
  forms: Partial<Record<FormType, ApprovalFormView[]>>;
  /** The company's bank accounts; only Accounts keeps them. */
  bankAccounts: BankAccount[];
};

export function DepartmentWorkspace({
  org,
  departmentKey,
  initialSection,
  inquiries,
  myStaffId,
  assignable,
  inquiryTemplate,
  forms,
  bankAccounts,
}: DepartmentWorkspaceProps) {
  const label = workflowDepartmentLabel(departmentKey);
  const basePath = `/${org.code}/${departmentKey}`;

  const sections = useMemo(
    () => departmentSections(departmentKey),
    [departmentKey],
  );
  const keys = useMemo(() => sections.map((item) => item.key), [sections]);
  const [section] = useSection<DepartmentSection>(initialSection, keys);
  usePageTitle(
    sections.length > 1
      ? `${label} · ${sections.find((item) => item.key === section)?.label ?? ""}`
      : label,
  );

  return (
    <main className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
      <div className="min-w-0">
        {section === "inquiries" ? (
          <InquiriesListPanel
            orgCode={org.code}
            initialInquiries={inquiries}
            detailHref={(inquiry) => `${basePath}/inquiries/${inquiry.id}`}
            description={
              departmentKey === "admin"
                ? "Every job, from the first request to payment."
                : `Jobs whose current step is handled by ${label}.`
            }
            allowCreate={departmentKey === "admin"}
            myStaffId={myStaffId}
            assignable={assignable}
            inquiryTemplate={inquiryTemplate}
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
        {section === BANKS_SECTION ? (
          <BankAccountsPanel
            orgCode={org.code}
            initialAccounts={bankAccounts}
          />
        ) : null}
      </div>
    </main>
  );
}
