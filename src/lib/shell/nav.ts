import { DEPARTMENTS, type DepartmentKey } from "@/lib/departments/catalog";
import { departmentSections } from "@/lib/departments/sections";
import { isInquiryWorkflowDepartmentKey } from "@/lib/inquiries/stages";
import { RECEPTION_SECTIONS } from "@/lib/reception/sections";
import type { ShellCompany } from "@/lib/shell/types";

export type NavIconKey = DepartmentKey | "dashboard" | "companies" | "account";

export type NavChild = {
  /** The section's key, as in `?section=`. */
  key: string;
  label: string;
  href: string;
};

export type NavItem = {
  key: string;
  label: string;
  icon: NavIconKey;
  href: string;
  /** The item's own pages: everything under this path belongs to it. */
  path: string;
  /** The sections inside it, when it has more than one. */
  children: NavChild[];
};

export type NavGroup = { label: string; items: NavItem[] };

/** Where each part of a company sits in the sidebar. */
const GROUPS: { label: string; keys: DepartmentKey[] }[] = [
  {
    label: "Departments",
    keys: ["reception", "sales", "engineering", "admin", "accounts"],
  },
  {
    label: "Company",
    keys: [
      "staff",
      "organization",
      "company-docs",
      "all-logs",
      "company-settings",
    ],
  },
];

function sectionsOf(key: DepartmentKey): { key: string; label: string }[] {
  if (key === "reception") return RECEPTION_SECTIONS;
  if (isInquiryWorkflowDepartmentKey(key)) return departmentSections(key);
  return [];
}

/** The sidebar of one company, holding only what the person may open. */
export function companyNav(company: ShellCompany): NavGroup[] {
  const base = `/${company.code}`;
  const groups: NavGroup[] = [
    {
      label: "General",
      items: [
        {
          key: "dashboard",
          label: "Dashboard",
          icon: "dashboard",
          href: base,
          path: base,
          children: [],
        },
      ],
    },
  ];

  for (const group of GROUPS) {
    const items = group.keys
      .filter((key) => company.tiles.includes(key))
      .map((key): NavItem => {
        const department = DEPARTMENTS.find((item) => item.key === key)!;
        const path = `${base}/${department.slug}`;
        const sections = sectionsOf(key);
        return {
          key,
          label: department.label.replace(/ Department$/, ""),
          icon: key,
          href: path,
          path,
          children:
            sections.length > 1
              ? sections.map((section) => ({
                  key: section.key,
                  label: section.label,
                  href: `${path}?section=${section.key}`,
                }))
              : [],
        };
      });
    if (items.length > 0) groups.push({ label: group.label, items });
  }
  return groups;
}

/**
 * Which item, and which of its sections, the page on screen belongs to.
 * `place` is the page's address, or the list a page said it goes back to
 * (a leave request belongs to Reception's Vacation).
 */
export function activeNav(
  groups: NavGroup[],
  place: { pathname: string; section: string },
): { item: string; child: string } | null {
  const items = groups.flatMap((group) => group.items);
  // The longest path wins: /aje/reception before /aje.
  const item = items
    .filter(
      (candidate) =>
        place.pathname === candidate.path ||
        (candidate.key !== "dashboard" &&
          place.pathname.startsWith(`${candidate.path}/`)),
    )
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (!item) return null;

  const onItsPage = place.pathname === item.path;
  const child =
    item.children.find((entry) => entry.key === place.section) ??
    (onItsPage ? item.children[0] : undefined);
  return { item: item.key, child: child?.key ?? "" };
}
