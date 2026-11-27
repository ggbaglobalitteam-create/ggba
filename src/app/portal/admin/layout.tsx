"use client";

import React from 'react';
import { PortalDashboardLayout } from '@/components/portal/PortalDashboardLayout';
import { adminNavigation } from '@/lib/portalNavigation';
import { AdminActivityPopupModal } from '@/components/portal/AdminActivityPopupModal';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    return (
        <PortalDashboardLayout navigation={adminNavigation} roleTitle="System Admin">
            <AdminActivityPopupModal />
            {children}
        </PortalDashboardLayout>
    );
}
