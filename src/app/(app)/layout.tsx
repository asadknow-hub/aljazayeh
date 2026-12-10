import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppProviders } from "@/components/providers/app-providers";
import { AppShell } from "@/components/shell/app-shell";
import { getSession } from "@/lib/auth/session";
import {
  listUserOrganizations,
  userCanCreateOrganizations,
} from "@/lib/org/queries";
import { getUserDisplayName } from "@/lib/profile/queries";
import { listShellCompaniesForUser } from "@/lib/shell/queries";

export const instant = false;

async function AuthenticatedApp({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const [organizations, canCreateOrganizations, display] = await Promise.all([
    listUserOrganizations(session.userId),
    userCanCreateOrganizations(session.userId),
    getUserDisplayName(session.userId),
  ]);
  // What the person may open in each company: the sidebar is built from it.
  const companies = await listShellCompaniesForUser(
    session.userId,
    organizations,
  );

  return (
    <AppProviders
      canCreateOrganizations={canCreateOrganizations}
      initialOrganizations={organizations.map((org) => ({
        id: org.id,
        name: org.name,
        code: org.code,
        createdAt: org.createdAt.toISOString(),
        isDefault: org.isDefault,
      }))}
    >
      <AppShell
        user={{
          name:
            display?.fullName.trim() || display?.username || session.username,
        }}
        companies={companies}
      >
        {children}
      </AppShell>
    </AppProviders>
  );
}

function AppShellFallback() {
  return (
    <div className="flex min-h-full flex-1 items-center justify-center text-sm text-slate-500">
      Loading…
    </div>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppShellFallback />}>
      <AuthenticatedApp>{children}</AuthenticatedApp>
    </Suspense>
  );
}
