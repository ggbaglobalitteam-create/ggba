"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  X,
  UserCheck,
  FileText,
  UploadCloud,
  CheckCircle2,
  ExternalLink,
  Clock,
  Sparkles,
  CreditCard,
  MessageSquare,
  Calendar,
  Layers,
} from "lucide-react";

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

type CategoryFilter = "ALL" | "APPLICATIONS" | "AGENTS" | "DOCUMENTS" | "PAYMENTS" | "MESSAGES";

export function AdminActivityPopupModal({
  forceOpen,
  onDismiss,
  onUnreadCountChange,
}: AdminActivityPopupModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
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
    window.addEventListener("ggba:open-admin-activity-modal", handleOpenModal);
    return () => window.removeEventListener("ggba:open-admin-activity-modal", handleOpenModal);
  }, []);

  const loadNotifications = async () => {
    try {
      const res = await fetch("/api/notifications?unreadOnly=true&limit=30");
      if (!res.ok) return;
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
    onDismiss?.();
  };

  const handleMarkAllRead = async () => {
    try {
      setMarkingAll(true);
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_ALL_READ" }),
      });
      if (res.ok) {
        setItems([]);
        setUnreadCount(0);
        onUnreadCountChange?.(0);
        try {
          sessionStorage.setItem("ggba_admin_notif_dismissed_count", "0");
        } catch {}
        setIsOpen(false);
      }
    } catch (err) {
      console.error("Failed to mark notifications read:", err);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkSingleRead = async (id: string) => {
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_READ", id }),
      });
      setItems((prev) => prev.filter((item) => item.id !== id));
      setUnreadCount((prev) => {
        const next = Math.max(0, prev - 1);
        onUnreadCountChange?.(next);
        return next;
      });
    } catch (err) {
      console.error("Failed to mark notification read:", err);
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

  function formatTimeAgo(isoString: string) {
    try {
      const diffMs = Date.now() - new Date(isoString).getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    } catch {
      return "Recent";
    }
  }

  const filteredItems = useMemo(() => {
    if (activeCategory === "ALL") return items;
    return items.filter((item) => {
      const meta = getNotificationMeta(item);
      return meta.category === activeCategory;
    });
  }, [items, activeCategory]);

  if (!isOpen || loading) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-6 bg-[#0F1B2D] text-white flex items-center justify-between relative overflow-hidden">
          <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-44 h-44 bg-[#C6A96A]/15 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center space-x-3.5 z-10">
            <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center border border-white/15 text-[#C6A96A] shadow-inner">
              <Bell className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2.5">
                <h2 className="text-xl font-bold tracking-tight text-white">Welcome back, Admin! 👋</h2>
                {unreadCount > 0 && (
                  <span className="bg-[#C6A96A] text-slate-950 font-black text-xs px-2.5 py-0.5 rounded-full shadow-sm animate-bounce">
                    {unreadCount} New
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 font-medium mt-0.5">
                Here is what happened across the platform while you were away:
              </p>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-white/10 transition z-10"
            title="Dismiss popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Filter Pills Bar */}
        <div className="px-5 py-2.5 bg-slate-100/80 border-b border-gray-200 flex items-center gap-1.5 overflow-x-auto text-xs font-semibold">
          <button
            onClick={() => setActiveCategory("ALL")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeCategory === "ALL"
                ? "bg-[#0F1B2D] text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            All Alerts ({items.length})
          </button>
          <button
            onClick={() => setActiveCategory("APPLICATIONS")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeCategory === "APPLICATIONS"
                ? "bg-[#0F1B2D] text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-blue-500" />
            Applications
          </button>
          <button
            onClick={() => setActiveCategory("AGENTS")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeCategory === "AGENTS"
                ? "bg-[#0F1B2D] text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 text-amber-500" />
            Agents
          </button>
          <button
            onClick={() => setActiveCategory("DOCUMENTS")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeCategory === "DOCUMENTS"
                ? "bg-[#0F1B2D] text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5 text-indigo-500" />
            Documents
          </button>
          <button
            onClick={() => setActiveCategory("PAYMENTS")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeCategory === "PAYMENTS"
                ? "bg-[#0F1B2D] text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <CreditCard className="w-3.5 h-3.5 text-emerald-500" />
            Payments
          </button>
          <button
            onClick={() => setActiveCategory("MESSAGES")}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeCategory === "MESSAGES"
                ? "bg-[#0F1B2D] text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-orange-500" />
            Messages
          </button>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 divide-y divide-gray-100 bg-slate-50/50">
          {filteredItems.length === 0 ? (
            <div className="text-center py-12 px-4">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-inner">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-gray-900">
                {items.length === 0 ? "All caught up!" : "No alerts in this category"}
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                {items.length === 0
                  ? "There are no pending unread notifications for your admin account."
                  : "Try clicking 'All Alerts' to view notifications in other categories."}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const meta = getNotificationMeta(item);
              return (
                <div
                  key={item.id}
                  className="pt-3 first:pt-0 group hover:bg-white p-3.5 rounded-xl transition border border-transparent hover:border-gray-200 hover:shadow-xs bg-white/90"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start space-x-3 flex-1 min-w-0">
                      <div className="mt-0.5 p-2 rounded-lg bg-gray-50 border border-gray-100 flex-shrink-0">
                        {meta.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1 mb-1">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${meta.bg}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-[11px] text-gray-400 font-medium flex items-center">
                            <Clock className="w-3 h-3 mr-1" />
                            {formatTimeAgo(item.createdAt)}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-gray-900 leading-snug group-hover:text-[#0F1B2D] transition-colors">
                          {item.title}
                        </h4>
                        {item.body && (
                          <p className="text-xs text-gray-600 mt-1 line-clamp-2 leading-relaxed">
                            {item.body}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end space-y-2 flex-shrink-0">
                      <Link
                        href={meta.actionUrl}
                        onClick={handleClose}
                        className="inline-flex items-center text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#0F1B2D] text-white hover:bg-[#1E293B] shadow-xs transition"
                      >
                        {meta.actionLabel}
                        <ExternalLink className="w-3 h-3 ml-1" />
                      </Link>
                      <button
                        onClick={() => handleMarkSingleRead(item.id)}
                        className="text-[11px] text-gray-400 hover:text-emerald-700 transition font-medium"
                        title="Mark as read"
                      >
                        Mark read
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white border-t border-gray-200 flex items-center justify-between gap-3">
          <div className="flex items-center text-xs text-gray-500 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-[#C6A96A] mr-1.5" />
            Dispatched to <span className="font-semibold text-gray-700 mx-1">support@ggbaglobal.com</span> & env admin
          </div>

          <div className="flex items-center space-x-2.5">
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                disabled={markingAll}
                className="px-3.5 py-2 text-xs font-semibold text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition disabled:opacity-50"
              >
                {markingAll ? "Marking..." : "Mark All as Read"}
              </button>
            )}
            <button
              onClick={handleClose}
              className="px-4 py-2 text-xs font-bold text-white bg-[#0F1B2D] hover:bg-slate-800 rounded-lg shadow-xs transition"
            >
              Continue to Portal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
