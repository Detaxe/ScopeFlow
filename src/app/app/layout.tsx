import type { Metadata } from "next";
import { AppShell } from "@/components/shell";
import { requireWorkspace } from "@/lib/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireWorkspace();
  const workspace = {
    user: session.user,
    profile: session.profile,
    org: session.org,
    organizations: session.organizations,
  };
  return <AppShell workspace={workspace}>{children}</AppShell>;
}
