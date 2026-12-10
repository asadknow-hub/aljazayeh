import "server-only";

import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db/client";
import { staffMembers } from "@/db/schema";
import { canOpenTile } from "@/lib/access/access";
import { DEPARTMENTS, STAFF_ASSIGNABLE_ROLES } from "@/lib/departments/catalog";
import { resolveOrg } from "@/lib/org/resolve";
import type { ShellCompany } from "@/lib/shell/types";

/**
 * For each company the person works for: what they may open there and what
 * they are called. The sidebar is built from it, so a link is only shown to
 * someone who may follow it; every page still checks for itself.
 */
export async function listShellCompaniesForUser(
  userId: string,
  companies: { id: string; code: string; name: string }[],
): Promise<ShellCompany[]> {
  if (companies.length === 0) return [];
  return withTenantContext(userId, async (tx) => {
    const shell: ShellCompany[] = [];
    for (const company of companies) {
      const org = await resolveOrg(tx, userId, company.code);
      if (!org) continue;
      const [staff] = await tx
        .select({ jobTitle: staffMembers.jobTitle })
        .from(staffMembers)
        .where(
          and(
            eq(staffMembers.organizationId, org.id),
            eq(staffMembers.id, org.access.staffId),
          ),
        )
        .limit(1);
      const department = STAFF_ASSIGNABLE_ROLES.find(
        (role) => role.key === org.access.departments[0],
      )?.label;
      shell.push({
        id: org.id,
        code: org.code,
        name: org.name,
        role:
          staff?.jobTitle?.trim() ||
          (org.access.isAdmin ? "Administrator" : (department ?? "Staff")),
        tiles: DEPARTMENTS.filter((item) =>
          canOpenTile(org.access, item.key),
        ).map((item) => item.key),
      });
    }
    return shell;
  });
}
