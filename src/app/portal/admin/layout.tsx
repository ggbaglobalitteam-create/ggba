"use client";

import React from 'react';
import { PortalDashboardLayout, NavItem } from '@/components/portal/PortalDashboardLayout';
import { LayoutDashboard, FileStack, CreditCard, UserCog, SlidersHorizontal, Mail, BarChart3, User } from 'lucide-react';
import { AdminActivityPopupModal } from '@/components/portal/AdminActivityPopupModal';

const adminNavigation: NavItem[] = [
    { title: 'Overview', href: '/portal/admin/dashboard', icon: <LayoutDashboard /> },
    { title: 'Applications', href: '/portal/admin/applications', icon: <FileStack /> },
    { title: 'Payments', href: '/portal/admin/payments', icon: <CreditCard /> },
    { title: 'User Management', href: '/portal/admin/users', icon: <UserCog /> },
    { title: 'Email Broadcast', href: '/portal/admin/emails', icon: <Mail /> },
    { title: 'Web Analytics', href: '/portal/admin/analytics', icon: <BarChart3 /> },
    { title: 'Form Configs', href: '/portal/admin/form-configs', icon: <SlidersHorizontal /> },
    { title: 'My Profile', href: '/portal/admin/profile', icon: <User /> },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    return (
        <PortalDashboardLayout navigation={adminNavigation} roleTitle="System Admin">
            <AdminActivityPopupModal />
            {children}
        </PortalDashboardLayout>
    );
}
