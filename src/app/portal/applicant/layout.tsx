"use client";

import React from 'react';
import { PortalDashboardLayout } from '@/components/portal/PortalDashboardLayout';
import { applicantNavigation } from '@/lib/portalNavigation';


export default function ApplicantLayout({ children }: { children: React.ReactNode }) {
    return (
        <PortalDashboardLayout navigation={applicantNavigation} roleTitle="Applicant">
            {children}
        </PortalDashboardLayout>
    );
}
