"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: React.ReactNode;
}

type Props = {
  navigation: NavItem[];
  roleTitle: string;
  pathname: string;
  collapsed?: boolean;
  onToggle?: () => void;
  onClose?: () => void;
};

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A96A]";

export default function PortalSidebar({ navigation, roleTitle, pathname, collapsed, onToggle, onClose }: Props) {
  const navId = useId();
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);

  function showTooltip(event: React.SyntheticEvent<HTMLAnchorElement>, label: string) {
    if (!collapsed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  }

  return (
    <>
      <div className="portal-sidebar-header flex h-[88px] shrink-0 items-center gap-2 border-b border-gray-800 bg-[#0F1B2D] px-4">
        <Link href="/" onClick={onClose} className={`flex flex-1 justify-center rounded-md ${focusRing}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.png" alt="GGBA Global" className="portal-sidebar-logo h-10 w-auto brightness-200 contrast-150" />
        </Link>
        {onToggle && (
          <button
            type="button"
            aria-controls={navId}
            aria-expanded={!collapsed}
            onClick={() => { setTooltip(null); onToggle(); }}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 text-white transition-colors hover:bg-white/10 ${focusRing}`}
          >
            <PanelLeftClose aria-hidden="true" className="portal-sidebar-expanded h-4 w-4" />
            <PanelLeftOpen aria-hidden="true" className="portal-sidebar-collapsed h-4 w-4" />
            <span className="sr-only portal-sidebar-expanded">Collapse sidebar</span>
            <span className="sr-only portal-sidebar-collapsed">Expand sidebar</span>
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close navigation"
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white hover:bg-white/10 ${focusRing}`}>
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="portal-sidebar-expanded px-6 py-5">
        <span className="inline-block whitespace-nowrap rounded-md border border-[#C6A96A]/20 bg-[#C6A96A]/10 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#8A6B2A]">
          {roleTitle} Portal
        </span>
      </div>

      <nav id={navId} aria-label={`${roleTitle} navigation`}
        onScroll={() => setTooltip(null)}
        className="portal-sidebar-navigation min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-4">
        {navigation.map((item) => {
          const itemPath = item.href.split("?")[0];
          const isActive = Boolean(itemPath) && (pathname === itemPath || pathname.startsWith(`${itemPath}/`));
          return (
            <Link
              key={item.title}
              href={item.href}
              aria-label={item.title}
              aria-current={isActive ? "page" : undefined}
              onClick={() => { setTooltip(null); onClose?.(); }}
              onMouseEnter={(event) => showTooltip(event, item.title)}
              onMouseLeave={() => setTooltip(null)}
              onFocus={(event) => showTooltip(event, item.title)}
              onBlur={() => setTooltip(null)}
              className={`portal-sidebar-link flex min-h-10 items-center gap-3 whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#9B7430] ${isActive
                ? "border-[#C6A96A]/30 bg-[#C6A96A]/15 text-[#795D25]"
                : "border-transparent text-[#1C2430] hover:bg-[#F6F8FB]"}`}
            >
              {React.cloneElement(item.icon as React.ReactElement, {
                "aria-hidden": true,
                className: `h-5 w-5 shrink-0 ${isActive ? "text-[#927039]" : "text-[#6B7280]"}`,
              })}
              <span className="portal-sidebar-expanded">{item.title}</span>
            </Link>
          );
        })}
      </nav>
      {tooltip && (
        <span aria-hidden="true" data-portal-tooltip className="portal-sidebar-tooltip pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-md bg-[#0F1B2D] px-2.5 py-1.5 text-xs font-medium text-white shadow-md"
          style={{ top: tooltip.top }}>
          {tooltip.label}
        </span>
      )}
    </>
  );
}
