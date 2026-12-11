"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, LogOut, Bell } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { useSession } from 'next-auth/react';
import RegistrationNotice from '@/components/layout/RegistrationNotice';
import PortalAiAssistant from '@/components/ai/PortalAiAssistant';
import { agentDocumentUploadPath, PENDING_WORK_REMINDER_TITLE } from '@/lib/reminders/links';

import { Modal } from './Modal';
import { Button } from './Button';
import { NotificationCard } from './NotificationCard';
import { ListSkeleton, PageState } from './PageState';
import PortalSidebar, { type NavItem } from './PortalSidebar';
import { PORTAL_SIDEBAR_PREFERENCE } from '@/lib/portalSidebar';
import { NOTIFICATIONS_READ_EVENT, notifyNotificationsRead, type NotificationsReadDetail } from '@/lib/notificationEvents';

export type { NavItem } from './PortalSidebar';

interface PortalDashboardLayoutProps {
    children: React.ReactNode;
    navigation: NavItem[];
    roleTitle: string;
}

type DashboardNotification = {
    id: string;
    title: string;
    body?: string | null;
    isRead: boolean;
    createdAt: string;
    applicationId?: string | null;
};

export function PortalDashboardLayout({ children, navigation, roleTitle }: PortalDashboardLayoutProps) {
    const [drawerOpen, setDrawerOpen] = useState(false);
    const drawer = useRef<HTMLDialogElement>(null);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
    const [notificationsLoading, setNotificationsLoading] = useState(true);
    const [notificationsError, setNotificationsError] = useState(false);
    const [notificationReadError, setNotificationReadError] = useState(false);
    const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const previousUnreadCountRef = useRef(0);
    const pathname = usePathname();
    const { logout, role } = useRole();
    const { data: session } = useSession();
    const sessionUserId = (session?.user as { id?: string } | undefined)?.id;
    const hasWelcomeModal = pathname.startsWith('/portal/admin');
    const [profileAvatar, setProfileAvatar] = useState<string | null | undefined>(undefined);
    const [profileName, setProfileName] = useState<string | undefined>(undefined);

    const displayName = profileName || session?.user?.name || 'User';
    const avatarSrc = profileAvatar !== undefined ? profileAvatar : session?.user?.image;
    const initials = displayName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join('') || 'U';

    const notificationHref = useMemo(() => {
        return ({ title, applicationId }: DashboardNotification) => {
            if (role === 'agent' && title === PENDING_WORK_REMINDER_TITLE) return agentDocumentUploadPath(applicationId);
            if (!applicationId) return '#';
            if (pathname?.startsWith('/portal/institution')) return '/portal/institution#applications';
            if (role === 'admin') return `/portal/admin/applications/${applicationId}`;
            if (role === 'agent') return `/portal/agent/applicants/${applicationId}`;
            return '/portal/applicant/status';
        };
    }, [role, pathname]);

    useEffect(() => {
        let active = true;

        async function loadNotifications() {
            const res = await fetch('/api/notifications?limit=8').catch(() => null);
            const json = await res?.json().catch(() => null);
            const items = Array.isArray(json?.items) ? json.items : [];
            if (!active) return;
            setNotificationsLoading(false);
            setNotificationsError(!res?.ok);

            const nextUnreadCount = Number(json?.unreadCount || 0);
            setNotifications(items);
            setUnreadCount(nextUnreadCount);

            const userId = (session?.user as { id?: string } | undefined)?.id || 'guest';
            const highlightKey = `ggba_notifications_highlighted_${userId}`;
            const hasHighlightedThisSession = typeof window !== 'undefined' && window.sessionStorage.getItem(highlightKey) === '1';

            if (!hasWelcomeModal && nextUnreadCount > 0 && (!hasHighlightedThisSession || nextUnreadCount > previousUnreadCountRef.current)) {
                setIsNotificationsOpen(true);
                if (typeof window !== 'undefined') {
                    window.sessionStorage.setItem(highlightKey, '1');
                }
            }

            previousUnreadCountRef.current = nextUnreadCount;
        }

        function handleNotificationsRead(event: Event) {
            const { id, unreadCount } = (event as CustomEvent<NotificationsReadDetail>).detail;
            previousUnreadCountRef.current = unreadCount;
            setUnreadCount(unreadCount);
            setNotifications((items) => items.map((item) =>
                !id || item.id === id ? { ...item, isRead: true } : item,
            ));
        }

        window.addEventListener(NOTIFICATIONS_READ_EVENT, handleNotificationsRead);
        void loadNotifications();

        return () => {
            active = false;
            window.removeEventListener(NOTIFICATIONS_READ_EVENT, handleNotificationsRead);
        };
    }, [hasWelcomeModal, session?.user]);

    useEffect(() => {
        if (!sessionUserId) {
            setProfileAvatar(undefined);
            setProfileName(undefined);
            return;
        }
        let active = true;

        async function loadHeaderProfile() {
            const res = await fetch('/api/user/profile').catch(() => null);
            const json = await res?.json().catch(() => null);
            if (!active || !res?.ok || !json) return;
            setProfileAvatar(json.avatar ?? null);
            const fullName = [json.firstName, json.lastName].filter(Boolean).join(' ').trim();
            if (fullName) setProfileName(fullName);
        }

        function handleProfileUpdated(event: Event) {
            const detail = (event as CustomEvent<{ avatar?: string | null; name?: string }>).detail;
            if (!detail) return;
            if ('avatar' in detail) setProfileAvatar(detail.avatar ?? null);
            if (detail.name) setProfileName(detail.name);
        }

        void loadHeaderProfile();
        window.addEventListener('ggba:profile-updated', handleProfileUpdated);
        return () => {
            active = false;
            window.removeEventListener('ggba:profile-updated', handleProfileUpdated);
        };
    }, [sessionUserId]);

    useEffect(() => {
        const root = document.documentElement;
        setSidebarCollapsed(root.dataset.portalSidebar === 'collapsed');
        const desktop = window.matchMedia('(min-width: 1024px)');
        const closeDrawerOnDesktop = () => {
            if (desktop.matches) drawer.current?.close();
        };
        desktop.addEventListener('change', closeDrawerOnDesktop);

        function syncSidebar(event: StorageEvent) {
            if (event.key !== PORTAL_SIDEBAR_PREFERENCE && event.key !== null) return;
            const collapsed = event.newValue === 'collapsed';
            root.dataset.portalSidebar = collapsed ? 'collapsed' : 'expanded';
            setSidebarCollapsed(collapsed);
        }
        window.addEventListener('storage', syncSidebar);
        return () => {
            desktop.removeEventListener('change', closeDrawerOnDesktop);
            window.removeEventListener('storage', syncSidebar);
        };
    }, []);

    useEffect(() => {
        drawer.current?.close();
    }, [pathname]);

    function toggleSidebar() {
        const root = document.documentElement;
        const collapsed = root.dataset.portalSidebar !== 'collapsed';
        const preference = collapsed ? 'collapsed' : 'expanded';
        root.dataset.portalSidebar = preference;
        setSidebarCollapsed(collapsed);
        try {
            localStorage.setItem(PORTAL_SIDEBAR_PREFERENCE, preference);
        } catch {
            // Keep the preference for this page when local storage is unavailable.
        }
    }

    const markAllRead = async () => {
        if (unreadCount <= 0) return;
        setNotificationReadError(false);
        const res = await fetch('/api/notifications', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'MARK_ALL_READ' }),
        }).catch(() => null);
        const json = await res?.json().catch(() => null);
        if (!res?.ok || typeof json?.unreadCount !== 'number') {
            setNotificationReadError(true);
            return;
        }
        notifyNotificationsRead({ unreadCount: json.unreadCount });
    };

    return (
        <div className="flex h-dvh min-w-0 overflow-hidden bg-ggba-canvas">
            <PortalAiAssistant />
            <aside className="portal-sidebar-desktop hidden shrink-0 flex-col border-r border-gray-200 bg-white lg:flex">
                <PortalSidebar navigation={navigation} roleTitle={roleTitle} pathname={pathname}
                    collapsed={sidebarCollapsed} onToggle={toggleSidebar} />
            </aside>

            <dialog ref={drawer} id="portal-navigation-drawer" aria-label={`${roleTitle} navigation drawer`}
                className="portal-sidebar-drawer"
                onClose={() => setDrawerOpen(false)}
                onClick={(event) => {
                    if (event.target === event.currentTarget) drawer.current?.close();
                }}>
                <div className="flex h-full flex-col overflow-hidden border-r border-gray-200 bg-white">
                    <PortalSidebar navigation={navigation} roleTitle={roleTitle} pathname={pathname}
                        onClose={() => drawer.current?.close()} />
                </div>
            </dialog>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0">
                {/* Top Navbar */}
                <header className="flex min-h-[4.25rem] shrink-0 items-center justify-between gap-2 border-b border-ggba-border bg-white px-3 sm:px-5 lg:min-h-[88px] lg:px-8">
                    <div className="flex items-center">
                        <button
                            type="button"
                            aria-label="Open navigation"
                            aria-controls="portal-navigation-drawer"
                            aria-expanded={drawerOpen}
                            onClick={() => {
                                drawer.current?.showModal();
                                setDrawerOpen(Boolean(drawer.current?.open));
                            }}
                            className="mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ggba-muted transition-colors hover:bg-ggba-canvas lg:hidden"
                        >
                            <Menu className="w-6 h-6" />
                        </button>
                        <h2 className="text-xl font-semibold text-gray-800 hidden sm:block tracking-tight">Dashboard Overview</h2>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-4">
                        <div className="relative">
                            <button
                                onClick={() => setIsNotificationsOpen((prev) => !prev)}
                                className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-ggba-muted transition-colors hover:bg-ggba-canvas hover:text-ggba-navy"
                                type="button" aria-haspopup="dialog" aria-expanded={isNotificationsOpen}
                                aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
                            >
                                <Bell className="w-5 h-5" />
                                {unreadCount > 0 && (
                                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-[#C44545] text-white text-[10px] font-bold rounded-full border-2 border-white flex items-center justify-center">
                                        {unreadCount > 9 ? '9+' : unreadCount}
                                    </span>
                                )}
                            </button>
                            <Modal isOpen={isNotificationsOpen} onClose={() => {
                                setNotificationReadError(false);
                                setIsNotificationsOpen(false);
                            }}
                                title="Notifications" description={`${unreadCount} unread`} size="lg" mobileFullScreen
                                bodyClassName="bg-ggba-canvas"
                                footer={
                                    <>
                                        {notificationReadError && <p role="alert" className="w-full text-sm text-red-700">Could not update the read status. Try again.</p>}
                                        {role === 'admin' && <Button type="button" size="sm" variant="outline" onClick={() => {
                                            setIsNotificationsOpen(false);
                                            window.dispatchEvent(new CustomEvent('ggba:open-admin-activity-modal'));
                                        }}>Open activity center</Button>}
                                        <Button type="button" size="sm" variant="outline" disabled={!unreadCount} onClick={() => void markAllRead()}>Mark all as read</Button>
                                        <Button type="button" size="sm" onClick={() => setIsNotificationsOpen(false)}>Continue to portal</Button>
                                    </>
                                }>
                                {notificationsLoading ? <ListSkeleton label="Loading notifications" /> :
                                    notificationsError ? <PageState tone="error" title="Notifications could not be loaded" /> :
                                    notifications.length === 0 ? <PageState title="No notifications yet" /> :
                                    <div className="grid gap-2.5">
                                        {notifications.map((item) => {
                                            const date = new Date(item.createdAt);
                                            return <NotificationCard key={item.id} title={item.title} body={item.body} unread={!item.isRead}
                                                timestamp={Number.isNaN(date.getTime()) ? 'Date unavailable' : <time dateTime={item.createdAt}>{date.toLocaleString()}</time>}
                                                actions={<Link href={notificationHref(item)} onClick={() => setIsNotificationsOpen(false)}
                                                    className="inline-flex min-h-10 items-center rounded-md px-2 text-sm font-semibold text-ggba-navy underline sm:min-h-9"
                                                    aria-label={`Open ${item.title}`}>Open</Link>} />;
                                        })}
                                    </div>}
                            </Modal>
                        </div>
                        <div className="flex min-w-0 items-center gap-1 border-l border-ggba-border pl-2 sm:gap-3 sm:pl-4">
                            <Link
                                href={
                                    role === 'admin'
                                        ? '/portal/admin/profile'
                                        : role === 'agent'
                                            ? '/portal/agent/profile'
                                            : '/portal/applicant/profile'
                                }
                                className="flex items-center gap-3 cursor-pointer group"
                                title="Manage Profile & Settings"
                            >
                                <div className="w-9 h-9 bg-[#0F1B2D] border border-[#E5EAF2] rounded-full overflow-hidden flex items-center justify-center text-[#C6A96A] font-semibold text-sm shrink-0 group-hover:ring-2 group-hover:ring-[#C6A96A]/50 transition-all shadow-xs">
                                    {avatarSrc ? (
                                        <img src={avatarSrc} alt={displayName} className="w-full h-full object-cover" />
                                    ) : (
                                        initials
                                    )}
                                </div>
                                <div className="hidden md:block">
                                    <p className="max-w-40 truncate text-sm font-semibold text-ggba-navy" title={displayName}>{displayName}</p>
                                    <p className="text-[11px] font-medium text-[#6B7280] uppercase tracking-widest">{role || 'GUEST'}</p>
                                </div>
                            </Link>
                            <div className="h-6 w-px bg-gray-200 hidden md:block"></div>
                            <button
                                onClick={() => logout()}
                                className="flex items-center gap-2 text-gray-500 hover:text-[#C44545] p-2 md:px-3 md:py-1.5 rounded-lg hover:bg-red-50 transition-colors"
                                title="Logout"
                            >
                                <LogOut className="w-5 h-5 md:w-4 md:h-4" />
                                <span className="hidden md:inline text-sm font-medium">Logout</span>
                            </button>
                        </div>
                    </div>
                </header>

                {/* Page Content */}
                <main className="portal-shell-content min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain bg-ggba-canvas px-3 py-4 sm:px-5 lg:p-8">
                    <div className="mx-auto w-full min-w-0 max-w-screen-2xl pb-16">
                        {unreadCount > 0 && (
                            <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <p className="text-sm font-semibold text-amber-900">
                                        You have {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}.
                                    </p>
                                    <p className="text-xs text-amber-800 mt-1">
                                        Recent application, status, message, and workflow updates are waiting in your notification panel.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        onClick={() => setIsNotificationsOpen(true)}
                                        className="rounded-lg bg-[#0F1B2D] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1b2a42]"
                                    >
                                        View Notifications
                                    </button>
                                    <button
                                        onClick={() => void markAllRead()}
                                        className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                                    >
                                        Mark All Read
                                    </button>
                                </div>
                            </div>
                        )}
                        {children}
                    </div>
                </main>

                {/* Regulatory disclosure */}
                <footer className="shrink-0 border-t border-ggba-border bg-white px-3 py-2 sm:px-5 lg:px-8">
                    <RegistrationNotice className="text-[#6B7280]" />
                </footer>
            </div>
        </div>
    );
}
