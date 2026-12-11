"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  UserCheck,
  FileText,
  UploadCloud,
  ExternalLink,
  CreditCard,
  MessageSquare,
  Calendar,
} from "lucide-react";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { NotificationCard } from "./NotificationCard";
import { ListSkeleton, PageState } from "./PageState";
import { NOTIFICATIONS_READ_EVENT, notifyNotificationsRead, type NotificationsReadDetail } from "@/lib/notificationEvents";

export interface AdminNotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  applicationId: string | null;
  isRead: boolean;
  createdAt: string;
}

interface AdminActivityPopupModalProps {
  forceOpen?: boolean;
  onDismiss?: () => void;
  onUnreadCountChange?: (count: number) => void;
}

const categories = [
  { id: "ALL", label: "All alerts" },
  { id: "APPLICATIONS", label: "Applications" },
  { id: "AGENTS", label: "Agents" },
  { id: "DOCUMENTS", label: "Documents" },
  { id: "PAYMENTS", label: "Payments" },
  { id: "MESSAGES", label: "Messages" },
] as const;
type CategoryFilter = (typeof categories)[number]["id"];

const timestampFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function AdminActivityPopupModal({
  forceOpen,
  onDismiss,
  onUnreadCountChange,
}: AdminActivityPopupModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [readError, setReadError] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("ALL");

  // Allow external triggers (e.g. navigation header bell or overview button)
  useEffect(() => {
    if (forceOpen) {
      setIsOpen(true);
    }
  }, [forceOpen]);

  // Listen to custom window event for universal opening
  useEffect(() => {
    const handleOpenModal = () => setIsOpen(true);
    const handleNotificationsRead = (event: Event) => {
      const { id, unreadCount } = (event as CustomEvent<NotificationsReadDetail>).detail;
      setItems((items) => id ? items.filter((item) => item.id !== id) : []);
      setUnreadCount(unreadCount);
    };
    window.addEventListener("ggba:open-admin-activity-modal", handleOpenModal);
    window.addEventListener(NOTIFICATIONS_READ_EVENT, handleNotificationsRead);
    return () => {
      window.removeEventListener("ggba:open-admin-activity-modal", handleOpenModal);
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, handleNotificationsRead);
    };
  }, []);

  const loadNotifications = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch("/api/notifications?unreadOnly=true&limit=30");
      if (!res.ok) throw new Error("Could not load notifications");
      const data = await res.json();
      const notificationItems: AdminNotificationItem[] = Array.isArray(data?.items) ? data.items : [];
      const count = typeof data?.unreadCount === "number" ? data.unreadCount : notificationItems.length;

      setItems(notificationItems);
      setUnreadCount(count);
      onUnreadCountChange?.(count);

      // Check if admin just logged in from the login screen
      let justLoggedIn = false;
      try {
        justLoggedIn = sessionStorage.getItem("ggba_admin_just_logged_in") === "true";
      } catch {}

      const sessionDismissedKey = "ggba_admin_notif_dismissed_count";
      const previousDismissedCount = typeof window !== "undefined" ? sessionStorage.getItem(sessionDismissedKey) : null;

      if (justLoggedIn) {
        try {
          sessionStorage.removeItem("ggba_admin_just_logged_in");
        } catch {}
        if (count > 0) {
          setIsOpen(true);
        }
      } else if (count > 0 && previousDismissedCount !== String(count)) {
        // Open popup smoothly on fresh unread interactions
        setIsOpen(true);
      }
    } catch (err) {
      console.error("Failed to fetch admin notifications:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleClose = () => {
    try {
      sessionStorage.setItem("ggba_admin_notif_dismissed_count", String(unreadCount));
    } catch {}
    setIsOpen(false);
    setReadError(false);
    onDismiss?.();
  };

  const handleMarkRead = async (id?: string) => {
    setReadError(false);
    setMarkingRead(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: id ? "MARK_READ" : "MARK_ALL_READ", id }),
      });
      if (!res.ok) throw new Error("Could not mark notifications read");
      const { unreadCount } = await res.json();
      notifyNotificationsRead({ id, unreadCount });
      onUnreadCountChange?.(unreadCount);
      if (!id) {
        try {
          sessionStorage.setItem("ggba_admin_notif_dismissed_count", String(unreadCount));
        } catch {}
        setIsOpen(false);
      }
    } catch (err) {
      setReadError(true);
      console.error("Failed to update the notification read status:", err);
    } finally {
      setMarkingRead(false);
    }
  };

  function getNotificationMeta(item: AdminNotificationItem) {
    const title = (item.title || "").toLowerCase();
    const body = (item.body || "").toLowerCase();
    const type = item.type || "";

    if (title.includes("payment") || body.includes("payment")) {
      return {
        category: "PAYMENTS" as const,
        icon: <CreditCard className="w-4 h-4 text-emerald-600" />,
        bg: "bg-emerald-50 border-emerald-200 text-emerald-800",
        label: "Payment",
        actionUrl: "/portal/admin/payments",
        actionLabel: "Inspect Payment",
      };
    }

    if (type === "NEW_MESSAGE" || title.includes("message") || body.includes("message") || body.includes("posted")) {
      return {
        category: "MESSAGES" as const,
        icon: <MessageSquare className="w-4 h-4 text-orange-600" />,
        bg: "bg-orange-50 border-orange-200 text-orange-800",
        label: "New Message",
        actionUrl: item.applicationId ? `/portal/admin/applications/${item.applicationId}` : "/portal/admin/applications",
        actionLabel: "Reply to Message",
      };
    }

    if (title.includes("agent") || body.includes("agent")) {
      return {
        category: "AGENTS" as const,
        icon: <UserCheck className="w-4 h-4 text-amber-600" />,
        bg: "bg-amber-50 border-amber-200 text-amber-800",
        label: "Agent Registration",
        actionUrl: "/portal/admin/users",
        actionLabel: "Review Agent",
      };
    }

    if (title.includes("document") || body.includes("uploaded") || body.includes("kyc")) {
      return {
        category: "DOCUMENTS" as const,
        icon: <UploadCloud className="w-4 h-4 text-indigo-600" />,
        bg: "bg-indigo-50 border-indigo-200 text-indigo-800",
        label: "Document Uploaded",
        actionUrl: item.applicationId ? `/portal/admin/applications/${item.applicationId}` : "/portal/admin/users",
        actionLabel: "Inspect Docs",
      };
    }

    if (title.includes("appointment") || body.includes("appointment")) {
      return {
        category: "APPLICATIONS" as const,
        icon: <Calendar className="w-4 h-4 text-cyan-600" />,
        bg: "bg-cyan-50 border-cyan-200 text-cyan-800",
        label: "Appointment",
        actionUrl: item.applicationId ? `/portal/admin/applications/${item.applicationId}` : "/portal/admin/applications",
        actionLabel: "View Schedule",
      };
    }

    // Default: Application or Platform Alert
    return {
      category: "APPLICATIONS" as const,
      icon: <FileText className="w-4 h-4 text-blue-600" />,
      bg: "bg-blue-50 border-blue-200 text-blue-800",
      label: "Visa Application",
      actionUrl: item.applicationId ? `/portal/admin/applications/${item.applicationId}` : "/portal/admin/applications",
      actionLabel: "Review Application",
    };
  }

  const filteredItems = useMemo(() => {
    if (activeCategory === "ALL") return items;
    return items.filter((item) => {
      const meta = getNotificationMeta(item);
      return meta.category === activeCategory;
    });
  }, [items, activeCategory]);

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Welcome back, Admin"
      description={<>{unreadCount} unread {unreadCount === 1 ? "notification" : "notifications"}</>}
      size="xl" mobileFullScreen bodyClassName="bg-ggba-canvas"
      toolbar={
        <>
          <label className="grid gap-1 text-sm font-medium sm:hidden">
            Notification category
            <select className="form-control form-select" value={activeCategory}
              onChange={(event) => setActiveCategory(event.target.value as CategoryFilter)}>
              {categories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div role="group" aria-label="Notification category" className="hidden flex-wrap gap-1.5 sm:flex">
            {categories.map(({ id, label }) => (
              <Button key={id} type="button" size="sm" variant={activeCategory === id ? "primary" : "outline"}
                aria-pressed={activeCategory === id} onClick={() => setActiveCategory(id)}>
                {label}{id === "ALL" ? ` (${items.length})` : ""}
              </Button>
            ))}
          </div>
        </>
      }
      footer={
        <>
          {readError && <p role="alert" className="w-full text-sm text-red-700">Could not update the read status. Try again.</p>}
          <p className="mr-auto w-full text-xs text-ggba-muted sm:w-auto">Delivered to support@ggbaglobal.com and configured admins.</p>
          {unreadCount > 0 && <Button type="button" variant="outline" size="sm" disabled={markingRead} onClick={() => void handleMarkRead()}>Mark all as read</Button>}
          <Button type="button" size="sm" onClick={handleClose}>Continue to Portal</Button>
        </>
      }>
      {loading ? <ListSkeleton label="Loading notifications" /> :
        loadError ? <PageState title="Notifications could not be loaded" tone="error"
          action={<Button type="button" variant="outline" size="sm" onClick={loadNotifications}>Try again</Button>} /> :
        filteredItems.length === 0 ? <PageState
          title={items.length ? "No alerts in this category" : "All caught up"}
          description={items.length ? "Choose another category to see more alerts." : "There are no pending unread notifications for your admin account."} /> :
        <div className="grid gap-2.5">
          {filteredItems.map((item) => {
            const meta = getNotificationMeta(item);
            const date = new Date(item.createdAt);
            return (
              <NotificationCard key={item.id} title={item.title} body={item.body} unread={!item.isRead} icon={meta.icon}
                category={<span className={`rounded border px-1.5 py-px font-semibold ${meta.bg}`}>{meta.label}</span>}
                timestamp={Number.isNaN(date.getTime()) ? "Date unavailable" : <time dateTime={item.createdAt}>{timestampFormat.format(date)}</time>}
                actions={
                  <>
                    <Link href={meta.actionUrl} onClick={handleClose}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-ggba-border bg-white px-3 text-sm font-semibold text-ggba-navy hover:bg-ggba-canvas sm:min-h-9">
                      {meta.actionLabel}<ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                    </Link>
                    <Button type="button" variant="ghost" size="sm" disabled={markingRead} onClick={() => void handleMarkRead(item.id)}>Mark as read</Button>
                  </>
                } />
            );
          })}
        </div>}
    </Modal>
  );
}
