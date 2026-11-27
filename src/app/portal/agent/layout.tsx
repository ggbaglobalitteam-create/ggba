"use client";

import React from 'react';
import { PortalDashboardLayout } from '@/components/portal/PortalDashboardLayout';
import { agentNavigation } from '@/lib/portalNavigation';


export default function AgentLayout({ children }: { children: React.ReactNode }) {
    return (
        <PortalDashboardLayout navigation={agentNavigation} roleTitle="Agent">
            {children}
        </PortalDashboardLayout>
    );
}
