"use client";

import React, { useEffect, useState } from 'react';
import { Card } from '@/components/portal/Card';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { Button } from '@/components/portal/Button';
import { FileStack, Clock, TrendingUp, Users, Bell, Globe } from 'lucide-react';
import Link from 'next/link';
import { Table, TableRow, TableCell } from '@/components/portal/Table';
import TutorialPlacement from '@/components/tutorials/TutorialPlacement';
import { formatApplicationRef } from '@/lib/displayId';
import { NOTIFICATIONS_READ_EVENT, type NotificationsReadDetail } from '@/lib/notificationEvents';

type AdminStats = {
    totalApplications: number;
    pendingCount: number;
    revenueThisMonth: number;
    newRegistrationsThisWeek: number;
    totalWebVisits?: number;
    webVisitsToday?: number;
};

type DashboardApplication = {
    id: string;
    purpose?: string | null;
    status: string;
    applicant?: {
        firstName?: string | null;
        lastName?: string | null;
        email?: string | null;
    } | null;
};

type DashboardPayment = {
    id: string;
    amount: number | string;
    currency: string;
    status: string;
    method: string;
};

export default function AdminDashboard() {
    const [statsData, setStatsData] = useState<AdminStats | null>(null);
    const [recentApps, setRecentApps] = useState<DashboardApplication[]>([]);
    const [recentPayments, setRecentPayments] = useState<DashboardPayment[]>([]);
    const [activityCount, setActivityCount] = useState(0);

    useEffect(() => {
        async function load() {
            const [statsRes, appsRes, paymentsRes, notifRes] = await Promise.all([
                fetch('/api/admin/stats'),
                fetch('/api/applications'),
                fetch('/api/payments'),
                fetch('/api/notifications?unreadOnly=true&limit=1'),
            ]);
            const statsJson = await statsRes.json().catch(() => null);
            const appsJson = await appsRes.json().catch(() => ({}));
            const payJson = await paymentsRes.json().catch(() => ({}));
            const notifJson = await notifRes.json().catch(() => ({}));

            setStatsData(statsJson);
            setRecentApps(Array.isArray(appsJson?.items) ? appsJson.items.slice(0, 5) : []);
            setRecentPayments(Array.isArray(payJson?.items) ? payJson.items.slice(0, 5) : []);
            if (typeof notifJson?.unreadCount === 'number') {
                setActivityCount(notifJson.unreadCount);
            }
        }
        const handleNotificationsRead = (event: Event) => {
            setActivityCount((event as CustomEvent<NotificationsReadDetail>).detail.unreadCount);
        };
        window.addEventListener(NOTIFICATIONS_READ_EVENT, handleNotificationsRead);
        void load();
        return () => window.removeEventListener(NOTIFICATIONS_READ_EVENT, handleNotificationsRead);
    }, []);

    const stats = [
        { label: 'Total Applications', value: (statsData?.totalApplications ?? 0).toLocaleString(), icon: <FileStack className="w-5 h-5 text-[#0F1B2D]" />, bg: 'bg-[#F6F8FB]' },
        { label: 'Pending', value: statsData?.pendingCount ?? 0, icon: <Clock className="w-5 h-5 text-[#D4A857]" />, bg: 'bg-[#D4A857]/10' },
        { label: 'Revenue (This Month)', value: `€${Number(statsData?.revenueThisMonth ?? 0).toLocaleString()}`, icon: <TrendingUp className="w-5 h-5 text-[#2E8B57]" />, bg: 'bg-[#2E8B57]/10' },
        { label: 'New Registrations (7d)', value: statsData?.newRegistrationsThisWeek ?? 0, icon: <Users className="w-5 h-5 text-[#C6A96A]" />, bg: 'bg-[#C6A96A]/10' },
        { label: 'Web Visits Today', value: (statsData?.webVisitsToday ?? 0).toLocaleString(), icon: <Globe className="w-5 h-5 text-blue-600" />, bg: 'bg-blue-50', href: '/portal/admin/analytics', badge: 'Analytics' },
    ];

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 mb-1 tracking-tight">System Overview</h1>
                    <p className="text-gray-500 font-medium">Global statistics and recent platform activity.</p>
                </div>
                {activityCount > 0 && (
                    <button
                        onClick={() => {
                            if (typeof window !== 'undefined') {
                                window.dispatchEvent(new CustomEvent('ggba:open-admin-activity-modal'));
                            }
                        }}
                        className="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 font-bold text-xs hover:bg-amber-500/20 transition shadow-sm w-fit cursor-pointer"
                    >
                        <Bell className="w-4 h-4 text-amber-600 animate-bounce" />
                        <span>{activityCount} New Activities</span>
                        <span className="text-[#0F1B2D] underline font-semibold ml-1">View Alerts</span>
                    </button>
                )}
            </div>

            <TutorialPlacement placement="DASHBOARD" max={2} />

            <div className="grid grid-cols-1 gap-3 min-[375px]:grid-cols-2 xl:grid-cols-5">
                {stats.map((stat, idx) => {
                    const cardContent = (
                        <Card key={idx} className={`h-full p-4 shadow-sm ring-1 ring-gray-200/50 hover:shadow-md transition-all group ${stat.href ? 'cursor-pointer hover:ring-blue-300' : 'cursor-default'}`}>
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <div className={`w-12 h-12 rounded-xl ${stat.bg} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                                    {stat.icon}
                                </div>
                                {stat.badge && <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-800">{stat.badge}</span>}
                            </div>
                            <h3 className="ui-wrap text-2xl font-bold text-ggba-navy">{stat.value}</h3>
                            <p className="mt-1 text-sm font-medium text-ggba-muted">{stat.label}</p>
                        </Card>
                    );
                    return stat.href ? (
                        <Link key={idx} href={stat.href} className="block">
                            {cardContent}
                        </Link>
                    ) : (
                        cardContent
                    );
                })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Recent Applications */}
                <Card className="p-0 border-0 ring-1 ring-gray-200 shadow-sm overflow-hidden flex flex-col">
                    <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-white">
                        <h2 className="text-lg font-bold text-gray-900 tracking-tight">Recent Applications</h2>
                        <Link href="/portal/admin/applications" className="text-sm font-semibold text-[#C6A96A] hover:text-[#096dd9]">View all</Link>
                    </div>
                    <div className="flex-1 min-w-0">
                        <Table
                            columns={[
                                { label: 'App ID', width: '22%' },
                                { label: 'Applicant', width: '34%' },
                                { label: 'Status', width: '22%' },
                                { label: 'Action', width: '22%' },
                            ]}
                            className="border-0 shadow-none rounded-none w-full"
                            minWidth="520px"
                        >
                            {recentApps.map((app) => {
                                const applicantName = `${app?.applicant?.firstName || ''} ${app?.applicant?.lastName || ''}`.trim() || app?.applicant?.email || 'Applicant';
                                const statusLabel = (app.status || '').toString().replace(/_/g, ' ');
                                return (
                                    <TableRow key={app.id}>
                                        <TableCell className="font-bold text-gray-900 text-xs tracking-wider">{formatApplicationRef(app.id)}</TableCell>
                                        <TableCell>
                                            <div className="font-bold text-gray-900">{applicantName}</div>
                                            <div className="text-xs text-gray-500 mt-0.5 font-medium">{app.purpose} Visa</div>
                                        </TableCell>
                                        <TableCell><StatusBadge status={statusLabel} /></TableCell>
                                        <TableCell>
                                            <Link href={`/portal/admin/applications/${app.id}`}>
                                                <Button variant="ghost" size="sm" className="font-semibold text-[#C6A96A] hover:bg-[#F6F8FB] border border-transparent hover:border-[#E5EAF2] transition-all">Review</Button>
                                            </Link>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </Table>
                    </div>
                </Card>

                {/* Recent Payments */}
                <Card className="p-0 border-0 ring-1 ring-gray-200 shadow-sm overflow-hidden flex flex-col">
                    <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-white">
                        <h2 className="text-lg font-bold text-gray-900 tracking-tight">Recent Transactions</h2>
                        <Link href="/portal/admin/payments" className="text-sm font-semibold text-[#C6A96A] hover:text-[#096dd9]">View all</Link>
                    </div>
                    <div className="flex-1 min-w-0">
                        <Table
                            columns={[
                                { label: 'TXN ID', width: '30%' },
                                { label: 'Amount', width: '22%' },
                                { label: 'Status', width: '24%' },
                                { label: 'Method', width: '24%' },
                            ]}
                            className="border-0 shadow-none rounded-none w-full"
                            minWidth="480px"
                        >
                            {recentPayments.map((pay) => (
                                <TableRow key={pay.id}>
                                    <TableCell className="font-bold text-gray-900 text-xs tracking-wider">{pay.id}</TableCell>
                                    <TableCell>
                                        <div className="font-black text-gray-900">€{Number(pay.amount).toFixed(2)}</div>
                                        <div className="text-[10px] uppercase text-gray-400 font-bold mt-0.5 tracking-widest">EUR</div>
                                    </TableCell>
                                    <TableCell><StatusBadge status={String(pay.status).toLowerCase() === 'completed' ? 'Success' : String(pay.status)} /></TableCell>
                                    <TableCell className="text-gray-600 font-semibold text-sm">{pay.method}</TableCell>
                                </TableRow>
                            ))}
                        </Table>
                    </div>
                </Card>
            </div>
        </div>
    );
}
