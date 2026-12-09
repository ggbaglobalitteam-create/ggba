"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/portal/Card';
import { Table, TableRow, TableCell } from '@/components/portal/Table';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { Button } from '@/components/portal/Button';
import { Input } from '@/components/portal/Input';
import { Search, Filter, Download, Trash2, UserCheck, X } from 'lucide-react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { formatAgentRef, formatApplicationRef } from '@/lib/displayId';
import { AgentTabsBar, AgentItem } from '@/components/portal/AgentTabsBar';
import { AgentProfileModal } from '@/components/portal/AgentProfileModal';
import { AssignmentComposer } from '@/components/portal/CaseAssignments';

type AdminApplicationItem = {
    id: string;
    createdAt: string;
    destinationCountry?: string | null;
    purpose?: string | null;
    status: string;
    agentId?: string | null;
    applicant?: {
        firstName?: string | null;
        lastName?: string | null;
        email?: string | null;
    } | null;
    agent?: {
        id: string;
        companyName?: string | null;
        status?: string | null;
        businessRegistrationNo?: string | null;
        taxId?: string | null;
        directorId?: string | null;
        address?: string | null;
        user?: {
            firstName?: string | null;
            lastName?: string | null;
            email?: string | null;
            phone?: string | null;
        } | null;
        documents?: {
            id: string;
            type: string;
            fileName: string;
            fileUrl: string;
            status: string;
            createdAt?: string;
        }[] | null;
    } | null;
};

export default function AdminApplicationsPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [purposeFilter, setPurposeFilter] = useState('all');
    const [activeTab, setActiveTab] = useState<string>('all');
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [items, setItems] = useState<AdminApplicationItem[]>([]);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [assignModalOpen, setAssignModalOpen] = useState(false);
    const [assignNotice, setAssignNotice] = useState('');

    const loadItems = async () => {
        const res = await fetch('/api/applications');
        const data = await res.json().catch(() => ({}));
        setItems(Array.isArray(data?.items) ? data.items : []);
    };

    useEffect(() => {
        async function load() {
            await loadItems();
        }
        load();
    }, []);

    useEffect(() => {
        const supabase = createSupabaseBrowserClient();
        const channel = supabase
            .channel('admin-applications')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'Application' },
                async () => {
                    await loadItems();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    // Compute counts and distinct registered agencies
    const { allCount, directCount, agentsList } = useMemo(() => {
        const total = items.length;
        const direct = items.filter((item) => !item.agentId).length;

        const agentMap = new Map<string, { count: number; agentData?: AdminApplicationItem['agent'] }>();

        items.forEach((item) => {
            if (item.agentId) {
                const existing = agentMap.get(item.agentId);
                if (existing) {
                    existing.count += 1;
                    if (!existing.agentData && item.agent) {
                        existing.agentData = item.agent;
                    }
                } else {
                    agentMap.set(item.agentId, {
                        count: 1,
                        agentData: item.agent,
                    });
                }
            }
        });

        const list: AgentItem[] = [];
        agentMap.forEach((val, agentId) => {
            const compName = val.agentData?.companyName?.trim();
            const repName = `${val.agentData?.user?.firstName || ''} ${val.agentData?.user?.lastName || ''}`.trim();
            const label = compName || repName || `Agency ${formatAgentRef(agentId)}`;
            list.push({
                id: agentId,
                label,
                count: val.count,
                agentDetails: val.agentData,
            });
        });

        list.sort((a, b) => a.label.localeCompare(b.label));

        return { allCount: total, directCount: direct, agentsList: list };
    }, [items]);

    const selectedAgentDetails = useMemo(() => {
        if (activeTab === 'all' || activeTab === 'direct') return null;
        const matchingAgent = agentsList.find((a) => a.id === activeTab);
        return matchingAgent?.agentDetails ?? null;
    }, [activeTab, agentsList]);

    const purposeOptions = useMemo(() => {
        const values = new Set<string>();
        items.forEach((item) => {
            const purpose = item.purpose?.trim();
            if (purpose) values.add(purpose);
        });
        return Array.from(values).sort((a, b) => a.localeCompare(b));
    }, [items]);

    const filtered = useMemo(() => {
        const s = searchTerm.toLowerCase();
        return items.filter((app) => {
            // Filter by active tab (All vs Direct vs Specific Agent)
            if (activeTab === 'direct' && app.agentId) return false;
            if (activeTab !== 'all' && activeTab !== 'direct' && app.agentId !== activeTab) return false;

            const name = `${app?.applicant?.firstName || ''} ${app?.applicant?.lastName || ''}`.toLowerCase();
            const id = (app?.id || '').toLowerCase();
            const agentId = (app?.agentId || '').toLowerCase();
            const companyName = (app?.agent?.companyName || '').toLowerCase();
            const email = (app?.applicant?.email || '').toLowerCase();
            const status = String(app?.status || '').toLowerCase();
            const purpose = String(app?.purpose || '').toLowerCase();
            const matchesSearch = name.includes(s) || id.includes(s) || agentId.includes(s) || companyName.includes(s) || email.includes(s);
            const matchesStatus = statusFilter === 'all' || status === statusFilter.toLowerCase();
            const matchesPurpose = purposeFilter === 'all' || purpose === purposeFilter.toLowerCase();
            return matchesSearch && matchesStatus && matchesPurpose;
        });
    }, [items, activeTab, purposeFilter, searchTerm, statusFilter]);

    const visibleIds = useMemo(() => filtered.map((app) => app.id), [filtered]);
    const allVisibleSelected =
        visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

    const toggleSelectAllVisible = () => {
        if (allVisibleSelected) {
            setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
        } else {
            setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const toggleSelectOne = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const handleRemoveApplication = async (applicationId: string) => {
        if (!window.confirm('Remove this application? Use this only for inactive/discarded records.')) return;
        setRemovingId(applicationId);
        try {
            const res = await fetch(`/api/applications/${encodeURIComponent(applicationId)}`, { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data?.error || 'Failed to remove application');
                return;
            }
            await loadItems();
        } finally {
            setRemovingId(null);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-2">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 mb-1 tracking-tight">Master Application List</h1>
                    <p className="text-gray-500">View and moderate all visa applications organized by registered agency or direct submissions.</p>
                </div>
                <Button variant="outline" className="flex items-center gap-2 shadow-sm font-semibold border-gray-200">
                    <Download className="w-4 h-4" /> Export CSV
                </Button>
            </div>

            {/* Primary Tabs (All Applications & Direct Applicants) + Scalable Agency Selector */}
            <AgentTabsBar
                allCount={allCount}
                directCount={directCount}
                agents={agentsList}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                selectedAgent={selectedAgentDetails}
                onViewProfile={selectedAgentDetails ? () => setIsProfileModalOpen(true) : undefined}
            />

            <Card className="p-0 border-0 ring-1 ring-gray-200 shadow-sm overflow-hidden flex flex-col">
                {assignNotice && (
                    <div className="px-4 sm:px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
                        <span>{assignNotice}</span>
                        <button type="button" onClick={() => setAssignNotice('')} className="hover:underline">
                            Dismiss
                        </button>
                    </div>
                )}

                {selectedIds.length > 0 && (
                    <div className="px-4 sm:px-6 py-3 bg-[#0F1B2D] text-white flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs sm:text-sm font-semibold">
                            <span className="text-[#C6A96A] font-bold">{selectedIds.length}</span> application{selectedIds.length === 1 ? '' : 's'} selected
                        </span>
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => setAssignModalOpen(true)}
                                className="bg-[#C6A96A] text-[#0F1B2D] hover:bg-[#d5ba7d] font-bold border-0"
                            >
                                <UserCheck className="w-3.5 h-3.5 mr-1.5" />
                                Assign Selected
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedIds([])}
                                className="border-white/25 text-white hover:bg-white/10"
                            >
                                Clear
                            </Button>
                        </div>
                    </div>
                )}

                <div className="p-4 sm:p-6 border-b border-gray-100 bg-white flex flex-col lg:flex-row gap-4 justify-between items-center">
                    <div className="w-full lg:w-[400px] relative">
                        <Input
                            placeholder="Search by ID, name, or Agent REF..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            icon={<Search className="w-4 h-4 text-gray-400" />}
                            className="bg-[#F6F8FB] focus:bg-white transition-colors border-transparent focus:border-[#C6A96A]"
                        />
                    </div>
                    <div className="w-full lg:w-auto flex flex-wrap sm:flex-nowrap gap-3">
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="form-control form-select flex-1 sm:w-40"
                        >
                            <option value="all">All Statuses</option>
                            <option value="pending">Pending</option>
                            <option value="under_review">Under Review</option>
                            <option value="requires_info">Requires Info</option>
                            <option value="approved">Approved</option>
                            <option value="rejected">Rejected</option>
                        </select>
                        <select
                            value={purposeFilter}
                            onChange={(e) => setPurposeFilter(e.target.value)}
                            className="form-control form-select flex-1 sm:w-40"
                        >
                            <option value="all">All Types</option>
                            {purposeOptions.map((purpose) => (
                                <option key={purpose} value={purpose.toLowerCase()}>
                                    {purpose}
                                </option>
                            ))}
                        </select>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setSearchTerm('');
                                setStatusFilter('all');
                                setPurposeFilter('all');
                            }}
                            className="w-full sm:w-auto flex items-center justify-center gap-2 text-gray-600 bg-white hover:bg-[#F6F8FB] border-gray-200 px-4 py-2.5"
                        >
                            <Filter className="w-4 h-4 text-gray-400" /> Reset Filters
                        </Button>
                    </div>
                </div>

                <div className="flex-1 min-w-0">
                    <Table
                        columns={[
                            {
                                label: (
                                    <input
                                        type="checkbox"
                                        aria-label="Select all visible applications"
                                        checked={allVisibleSelected}
                                        onChange={toggleSelectAllVisible}
                                        className="form-checkbox cursor-pointer"
                                    />
                                ),
                                width: '48px',
                                align: 'center',
                            },
                            { label: 'App ID', width: '11%' },
                            { label: 'Applicant Info', width: '23%' },
                            { label: 'Visa Details', width: '15%' },
                            { label: 'Agent Ref', width: '14%' },
                            { label: 'Status', width: '12%' },
                            { label: 'Action', width: '20%' },
                        ]}
                        className="border-0 shadow-none rounded-none w-full"
                        minWidth="990px"
                    >
                        {filtered.map((app) => (
                            <TableRow key={app.id}>
                                <TableCell className="text-center">
                                    <input
                                        type="checkbox"
                                        aria-label={`Select application ${formatApplicationRef(app.id)}`}
                                        checked={selectedIds.includes(app.id)}
                                        onChange={() => toggleSelectOne(app.id)}
                                        className="form-checkbox cursor-pointer"
                                    />
                                </TableCell>
                                <TableCell className="font-bold text-gray-900 text-xs tracking-wider">{formatApplicationRef(app.id)}</TableCell>
                                <TableCell>
                                    <div className="font-bold text-gray-900">{`${app?.applicant?.firstName || ''} ${app?.applicant?.lastName || ''}`.trim() || 'Applicant'}</div>
                                    <div className="text-xs text-gray-500 mt-0.5 font-medium">{app?.applicant?.email}</div>
                                    <div className="text-[10px] text-gray-400 mt-1 uppercase tracking-widest font-bold hidden sm:block">Applied: {new Date(app.createdAt).toLocaleDateString()}</div>
                                </TableCell>
                                <TableCell>
                                    <div className="font-semibold text-gray-700">{app.destinationCountry}</div>
                                    <div className="mt-1.5 inline-flex items-center px-2 py-0.5 bg-[#F6F8FB] text-gray-600 text-[10px] font-bold rounded border border-gray-200 uppercase tracking-widest">
                                        {app.purpose}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    {app.agentId ? (
                                        <button
                                            type="button"
                                            onClick={() => app.agentId && setActiveTab(app.agentId)}
                                            className="inline-flex items-start gap-1 px-2.5 py-1 bg-indigo-50 text-indigo-700 text-[11px] font-bold rounded-md border border-indigo-100 tracking-wide cursor-pointer hover:bg-indigo-100 transition-colors tooltip group relative text-left max-w-full break-words"
                                            title={app.agent?.companyName ? `Click to view ${app.agent.companyName}` : undefined}
                                        >
                                            <span className="min-w-0 break-words">{app.agent?.companyName || formatAgentRef(app.agentId)}</span>
                                            <span className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 hidden group-hover:block bg-gray-900 text-white text-xs px-2.5 py-1 rounded whitespace-nowrap z-10 shadow-lg font-normal">
                                                {app.agent?.companyName ? `Filter by ${app.agent.companyName}` : `Ref: ${formatAgentRef(app.agentId)}`}
                                            </span>
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('direct')}
                                            className="text-xs text-gray-400 font-bold italic tracking-wider hover:text-gray-600 transition-colors"
                                            title="Click to view Direct Applicants"
                                        >
                                            DIRECT
                                        </button>
                                    )}
                                </TableCell>
                                <TableCell><StatusBadge status={String(app.status).replace(/_/g, ' ')} /></TableCell>
                                <TableCell>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Link href={`/portal/admin/applications/${app.id}`}>
                                            <Button size="sm" className="font-bold shadow-md px-5 bg-gradient-to-r from-[#C6A96A] to-blue-600 hover:from-blue-600 hover:to-blue-700 border-none">Review File</Button>
                                        </Link>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => handleRemoveApplication(app.id)}
                                            disabled={removingId === app.id}
                                            className="font-semibold text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300"
                                        >
                                            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                                            {removingId === app.id ? 'Removing...' : 'Remove'}
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                        {filtered.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} className="text-center py-20 px-4 bg-[#F6F8FB]/50">
                                    <div className="max-w-xs mx-auto text-center">
                                        <div className="w-16 h-16 bg-white border border-gray-200 shadow-sm rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                                            <Search className="w-8 h-8" />
                                        </div>
                                        <h3 className="text-gray-900 font-bold mb-1 text-lg">No applications found</h3>
                                        <p className="text-gray-500 text-sm font-medium">Adjust your filters or search term to see more results.</p>
                                    </div>
                                </TableCell>
                            </TableRow>
                        )}
                    </Table>
                </div>

                <div className="p-4 border-t border-gray-100 bg-[#F6F8FB]/80 flex justify-between items-center text-sm text-gray-500 font-bold tracking-wide">
                    Showing {filtered.length} of {items.length} applications
                </div>
            </Card>

            {/* Full Agent Profile Modal */}
            <AgentProfileModal
                isOpen={isProfileModalOpen}
                onClose={() => setIsProfileModalOpen(false)}
                agent={selectedAgentDetails ? {
                    id: selectedAgentDetails.id,
                    companyName: selectedAgentDetails.companyName,
                    businessRegistrationNo: selectedAgentDetails.businessRegistrationNo,
                    taxId: selectedAgentDetails.taxId,
                    directorId: selectedAgentDetails.directorId,
                    address: selectedAgentDetails.address,
                    status: selectedAgentDetails.status,
                    user: selectedAgentDetails.user,
                    documents: selectedAgentDetails.documents || [],
                } : null}
            />

            {/* Bulk Assign Selected Applications Modal */}
            {assignModalOpen && selectedIds.length > 0 && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden">
                        <div className="bg-[#0F1B2D] px-5 py-4 text-white flex items-center justify-between border-b-2 border-[#C6A96A]">
                            <div>
                                <h2 className="text-base font-bold">
                                    Assign {selectedIds.length} Selected Application{selectedIds.length === 1 ? '' : 's'}
                                </h2>
                                <p className="text-xs text-slate-300 mt-0.5">
                                    Assignee receives in-app notification, email, and WhatsApp alert.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAssignModalOpen(false)}
                                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                                aria-label="Close assign modal"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="p-5">
                            <AssignmentComposer
                                applicationIds={selectedIds}
                                onAssigned={() => {
                                    const count = selectedIds.length;
                                    setAssignModalOpen(false);
                                    setSelectedIds([]);
                                    setAssignNotice(
                                        `Assigned ${count} application${count === 1 ? '' : 's'} and notified assignee(s).`
                                    );
                                }}
                                onCancel={() => setAssignModalOpen(false)}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
