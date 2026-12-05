"use client";

import { PortalDashboardLayout } from "@/components/portal/PortalDashboardLayout";
import CaseAssignments from "@/components/portal/CaseAssignments";
import { navigationForRole } from "@/lib/portalNavigation";
import { useSession } from "next-auth/react";

export default function AssignmentsPage() {
  const { data } = useSession();
  const layout = navigationForRole((data?.user as { role?: string } | undefined)?.role);
  return <PortalDashboardLayout {...layout}><CaseAssignments /></PortalDashboardLayout>;
}
