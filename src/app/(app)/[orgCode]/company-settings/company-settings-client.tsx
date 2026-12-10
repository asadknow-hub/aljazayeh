"use client";

import { SectionTabs } from "@/components/ui/section-tabs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { LetterheadsField } from "@/app/(app)/[orgCode]/company-settings/letterheads-field";
import { LogoField } from "@/app/(app)/[orgCode]/company-settings/logo-field";
import { useOrganizations } from "@/components/providers/org-provider";
import { usePageTitle } from "@/components/providers/page-title-provider";
import { useToast } from "@/components/providers/toast-provider";
import { saveCompanySettingsAction } from "@/lib/company-settings/actions";
import type {
  CompanySettingsView,
  OtherLetterhead,
} from "@/lib/company-settings/types";
import { saveInquiryWorkflowMapAction } from "@/lib/inquiries/actions";
import {
  INQUIRY_STAGES,
  isExportOnlyStage,
  type InquiryStageKey,
  type InquiryWorkflowDepartmentKey,
  type InquiryWorkflowMap,
  type InquiryWorkflowStageConfig,
} from "@/lib/inquiries/stages";
import { companyPath } from "@/lib/org/code";
import { unwrap } from "@/lib/actions/result";

type FieldKey = Exclude<
  keyof CompanySettingsView,
  "organizationId" | "organizationCode" | "logoImage"
>;

const EDITABLE_KEYS: FieldKey[] = [
  "companyName",
  "telephoneNumber",
  "phoneNumber",
  "whatsappNumber",
  "email",
  "websiteUrl",
  "instagramUrl",
  "facebookUrl",
  "adminName",
  "adminEmail",
  "nameArabic",
  "attendanceSheetNotes",
  "workStartsAt",
  "lateAfterMinutes",
  "annualLeaveDays",
  "address",
  "addressArabic",
  "poBox",
  "trn",
];

function settingsEqual(
  left: CompanySettingsView,
  right: CompanySettingsView,
): boolean {
  return EDITABLE_KEYS.every((key) => left[key] === right[key]);
}

function workflowEqual(left: InquiryWorkflowMap, right: InquiryWorkflowMap) {
  return INQUIRY_STAGES.every((stage) => {
    const a = left[stage.key];
    const b = right[stage.key];
    return (
      a.departmentKey === b.departmentKey &&
      a.approvalRequired === b.approvalRequired &&
      a.approvalRequiredBy === b.approvalRequiredBy
    );
  });
}

type FieldConfig = {
  key: FieldKey;
  label: string;
  type?: "text" | "email" | "tel" | "url";
  placeholder?: string;
  autoComplete?: string;
};

const CONTACT_FIELDS: FieldConfig[] = [
  {
    key: "companyName",
    label: "Company name",
    placeholder: "Al Jazayeh LLC",
    autoComplete: "organization",
  },
  {
    key: "telephoneNumber",
    label: "Telephone number",
    type: "tel",
    placeholder: "+971 4 000 0000",
    autoComplete: "tel",
  },
  {
    key: "phoneNumber",
    label: "Phone number",
    type: "tel",
    placeholder: "+971 50 000 0000",
    autoComplete: "tel-national",
  },
  {
    key: "whatsappNumber",
    label: "WhatsApp number",
    type: "tel",
    placeholder: "+971 50 000 0000",
  },
  {
    key: "email",
    label: "Email",
    type: "email",
    placeholder: "info@company.com",
    autoComplete: "email",
  },
  {
    key: "websiteUrl",
    label: "Website link",
    type: "url",
    placeholder: "https://www.company.com",
  },
  {
    key: "instagramUrl",
    label: "Instagram page",
    type: "url",
    placeholder: "https://instagram.com/company",
  },
  {
    key: "facebookUrl",
    label: "Facebook page",
    type: "url",
    placeholder: "https://facebook.com/company",
  },
];

const ADMIN_FIELDS: FieldConfig[] = [
  {
    key: "adminName",
    label: "Admin name",
    placeholder: "Full name",
    autoComplete: "name",
  },
  {
    key: "adminEmail",
    label: "Admin email",
    type: "email",
    placeholder: "admin@company.com",
    autoComplete: "email",
  },
];

type SettingsSection = "company" | "inquiry-settings";

type CompanySettingsClientProps = {
  initialSettings: CompanySettingsView;
  /** The other names the company prints its papers under. */
  initialLetterheads: OtherLetterhead[];
  initialWorkflow: InquiryWorkflowMap;
  /**
   * What a step can be given: the departments the company has, and the
   * owners and positions of its organisation chart to approve it.
   */
  choices: {
    departments: { key: string; label: string }[];
    approvers: { key: string; label: string }[];
  };
  initialSection?: SettingsSection;
};

export function CompanySettingsClient({
  initialSettings,
  initialLetterheads,
  initialWorkflow,
  choices,
  initialSection = "company",
}: CompanySettingsClientProps) {
  usePageTitle("Company Settings");
  const router = useRouter();
  const { showToast } = useToast();
  const { refreshOrganizations, organizations } = useOrganizations();
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [form, setForm] = useState<CompanySettingsView>(initialSettings);
  const [saved, setSaved] = useState<CompanySettingsView>(initialSettings);
  const [workflow, setWorkflow] = useState<InquiryWorkflowMap>(initialWorkflow);
  const [savedWorkflow, setSavedWorkflow] =
    useState<InquiryWorkflowMap>(initialWorkflow);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const companyDirty = useMemo(
    () => !settingsEqual(form, saved),
    [form, saved],
  );
  const workflowDirty = useMemo(
    () => !workflowEqual(workflow, savedWorkflow),
    [workflow, savedWorkflow],
  );
  const isDirty = section === "company" ? companyDirty : workflowDirty;
  const canSave = isDirty && !pending;

  function selectSection(next: SettingsSection) {
    setSection(next);
    setError(null);
    router.replace(
      `/${form.organizationCode}/company-settings?section=${next}`,
      { scroll: false },
    );
  }

  function updateField(key: FieldKey, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateStageConfig(
    stageKey: InquiryStageKey,
    patch: Partial<InquiryWorkflowStageConfig>,
  ) {
    setWorkflow((current) => ({
      ...current,
      [stageKey]: {
        ...current[stageKey],
        ...patch,
      },
    }));
  }

  function onCancel() {
    router.push(companyPath(form.organizationCode));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDirty || pending) return;
    setError(null);
    setPending(true);
    try {
      if (section === "company") {
        const next = await unwrap(saveCompanySettingsAction(form.organizationCode, {
          companyName: form.companyName,
          telephoneNumber: form.telephoneNumber,
          phoneNumber: form.phoneNumber,
          whatsappNumber: form.whatsappNumber,
          email: form.email,
          websiteUrl: form.websiteUrl,
          instagramUrl: form.instagramUrl,
          facebookUrl: form.facebookUrl,
          adminName: form.adminName,
          adminEmail: form.adminEmail,
          nameArabic: form.nameArabic,
          attendanceSheetNotes: form.attendanceSheetNotes,
          workStartsAt: form.workStartsAt,
          lateAfterMinutes: form.lateAfterMinutes,
          annualLeaveDays: form.annualLeaveDays,
          address: form.address,
          addressArabic: form.addressArabic,
          poBox: form.poBox,
          trn: form.trn,
        }));
        setForm(next);
        setSaved(next);
        refreshOrganizations(
          organizations.map((org) =>
            org.id === next.organizationId
              ? { ...org, name: next.companyName }
              : org,
          ),
        );
        showToast("Company settings saved");
      } else {
        const next = await unwrap(saveInquiryWorkflowMapAction(
          form.organizationCode,
          workflow,
        ));
        setWorkflow(next);
        setSavedWorkflow(next);
        showToast("Inquiry settings saved");
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save settings.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
      <div className="sticky top-[calc(var(--shell-top)+0.5rem)] z-20 mb-4 flex flex-wrap items-center justify-between gap-3">
        <SectionTabs
          label="Sections of the company settings"
          sections={
            [
              { key: "company", label: "Company" },
              { key: "inquiry-settings", label: "Inquiry Settings" },
            ] as const
          }
          current={section}
          onSelect={selectSection}
        />
        <div className="card flex items-center gap-2 px-2 py-1.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="btn btn-secondary hover:border-slate-400"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="company-settings-form"
            disabled={!canSave}
            className="btn btn-primary"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      <div className="min-w-0">
          <form
            id="company-settings-form"
            onSubmit={onSubmit}
            className="card w-full max-w-4xl"
          >
            {section === "company" ? (
              <>
                <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Company profile
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Contact details and public admin for this company.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
                  {CONTACT_FIELDS.map((field) => (
                    <label
                      key={field.key}
                      className={[
                        "flex flex-col gap-1.5",
                        field.key === "companyName" ? "sm:col-span-2" : "",
                      ].join(" ")}
                    >
                      <span className="field-label">
                        {field.label}
                      </span>
                      <input
                        type={field.type ?? "text"}
                        value={form[field.key]}
                        onChange={(event) =>
                          updateField(field.key, event.target.value)
                        }
                        placeholder={field.placeholder}
                        autoComplete={field.autoComplete}
                        className="field text-slate-900 transition"
                      />
                    </label>
                  ))}
                </div>

                <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Who is the Admin of this company
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    The main contact person for this company.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
                  {ADMIN_FIELDS.map((field) => (
                    <label key={field.key} className="flex flex-col gap-1.5">
                      <span className="field-label">
                        {field.label}
                      </span>
                      <input
                        type={field.type ?? "text"}
                        value={form[field.key]}
                        onChange={(event) =>
                          updateField(field.key, event.target.value)
                        }
                        placeholder={field.placeholder}
                        autoComplete={field.autoComplete}
                        className="field text-slate-900 transition"
                      />
                    </label>
                  ))}
                </div>

                <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Printed forms
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Text that appears on forms printed from the system.
                  </p>
                </div>

                <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
                  <LogoField
                    orgCode={form.organizationCode}
                    initialLogo={form.logoImage}
                  />
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">
                      Company name in Arabic
                    </span>
                    <input
                      dir="rtl"
                      value={form.nameArabic}
                      onChange={(event) =>
                        updateField("nameArabic", event.target.value)
                      }
                      className="field max-w-sm text-slate-900 transition"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">
                      Notes under the attendance sheet (one per line)
                    </span>
                    <textarea
                      rows={3}
                      value={form.attendanceSheetNotes}
                      onChange={(event) =>
                        updateField("attendanceSheetNotes", event.target.value)
                      }
                      placeholder="FOR ANY CLARIFICATION AFTER 6.10PM END OF DUTY HOURS ASK FROM OFFICE"
                      className="field text-slate-900 transition"
                    />
                  </label>
                </div>

                <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Working day and leave
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    When Reception notes the time someone came in, it is
                    measured against the start: later than the minutes allowed
                    is late. Leave balances are worked out from the days of
                    annual leave a year of service earns.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">Work starts at</span>
                    <input
                      type="time"
                      value={form.workStartsAt}
                      onChange={(event) =>
                        updateField("workStartsAt", event.target.value)
                      }
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">
                      Minutes allowed before it is late
                    </span>
                    <input
                      inputMode="numeric"
                      value={form.lateAfterMinutes}
                      onChange={(event) =>
                        updateField(
                          "lateAfterMinutes",
                          event.target.value.replace(/\D/g, ""),
                        )
                      }
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">
                      Annual leave earned in a year (days)
                    </span>
                    <input
                      inputMode="numeric"
                      value={form.annualLeaveDays}
                      onChange={(event) =>
                        updateField(
                          "annualLeaveDays",
                          event.target.value.replace(/\D/g, ""),
                        )
                      }
                      className="field"
                    />
                  </label>
                </div>

                <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Customer documents
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Printed at the top of quotations, job cards, delivery notes
                    and invoices, together with the telephone number and email
                    above. Bank accounts are kept under Accounts, in Bank accounts;
                    each quotation and invoice chooses one of them.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">Address</span>
                    <input
                      value={form.address}
                      onChange={(event) =>
                        updateField("address", event.target.value)
                      }
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">P.O. Box line</span>
                    <input
                      value={form.poBox}
                      onChange={(event) =>
                        updateField("poBox", event.target.value)
                      }
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">Address in Arabic</span>
                    <input dir="rtl"
                      value={form.addressArabic}
                      onChange={(event) =>
                        updateField("addressArabic", event.target.value)
                      }
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">Company TRN</span>
                    <input
                      value={form.trn}
                      onChange={(event) =>
                        updateField("trn", event.target.value)
                      }
                      className="field"
                    />
                  </label>
                </div>

                <div className="border-t border-slate-200 px-4 py-4 sm:px-5">
                  <LetterheadsField
                    orgCode={form.organizationCode}
                    companyName={saved.companyName}
                    initialNames={initialLetterheads}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Inquiry Settings
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Choose which department handles each step of an inquiry
                    and whether it needs approval before moving on. The order
                    of the steps is fixed. Who can approve comes from the{" "}
                    <Link
                      href={`/${form.organizationCode}/organization`}
                      className="font-medium text-primary hover:underline"
                    >
                      Organization
                    </Link>{" "}
                    chart: the owners, or any position on it.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="table min-w-[44rem]">
                    <thead>
                      <tr>
                        <th className="w-12 text-center">#</th>
                        <th>Steps</th>
                        <th>Handled by Department</th>
                        <th className="w-36 text-center">Approval Required</th>
                        <th>Approval Required by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {INQUIRY_STAGES.map((stage, index) => {
                        const config = workflow[stage.key];
                        const isLast = index === INQUIRY_STAGES.length - 1;
                        return (
                          <tr key={stage.key}>
                            <td className="relative overflow-visible text-center align-middle">
                              <span className="bg-primary relative z-[1] inline-flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold text-white">
                                {index + 1}
                              </span>
                              {!isLast ? (
                                <span
                                  aria-hidden
                                  className="pointer-events-none absolute top-[calc(50%+0.875rem)] left-1/2 z-0 h-full w-px -translate-x-1/2 bg-violet-200"
                                />
                              ) : null}
                            </td>
                            <td className="align-middle font-medium text-slate-900">
                              {stage.label}
                              {isExportOnlyStage(stage.key) ? (
                                <span className="ml-1.5 text-xs font-normal text-slate-500">
                                  export jobs only
                                </span>
                              ) : null}
                            </td>
                            <td className="align-middle">
                              <select
                                value={config.departmentKey}
                                onChange={(event) =>
                                  updateStageConfig(stage.key, {
                                    departmentKey: event.target
                                      .value as InquiryWorkflowDepartmentKey,
                                  })
                                }
                                className="field w-full"
                              >
                                {choices.departments.map((dept) => (
                                  <option key={dept.key} value={dept.key}>
                                    {dept.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="text-center align-middle">
                              <input
                                type="checkbox"
                                checked={config.approvalRequired}
                                onChange={(event) => {
                                  const checked = event.target.checked;
                                  updateStageConfig(stage.key, {
                                    approvalRequired: checked,
                                    approvalRequiredBy: checked
                                      ? config.approvalRequiredBy ||
                                        choices.approvers[0]!.key
                                      : "",
                                  });
                                }}
                                className="h-4 w-4 cursor-pointer accent-primary"
                                aria-label={`Approval required for ${stage.label}`}
                              />
                            </td>
                            <td className="align-middle">
                              <select
                                value={config.approvalRequiredBy}
                                disabled={!config.approvalRequired}
                                onChange={(event) =>
                                  updateStageConfig(stage.key, {
                                    approvalRequiredBy: event.target.value,
                                  })
                                }
                                className="field w-full"
                              >
                                {!config.approvalRequired ? (
                                  <option value="">—</option>
                                ) : null}
                                {choices.approvers.map((role) => (
                                  <option key={role.key} value={role.key}>
                                    {role.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {error ? (
              <div className="border-t border-slate-200 px-4 py-3 text-sm text-red-700 sm:px-5">
                {error}
              </div>
            ) : null}
          </form>
      </div>
    </main>
  );
}
