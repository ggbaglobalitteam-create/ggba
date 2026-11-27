"use client";

import React, { useState, useRef, useEffect } from "react";
import { Building2, Users, User, Mail, Phone, ShieldCheck, Briefcase, ChevronDown, Search, X, Check } from "lucide-react";
import { formatAgentRef } from "@/lib/displayId";

export type AgentItem = {
  id: string;
  label: string;
  count: number;
  agentDetails?: {
    id: string;
    companyName?: string | null;
    businessRegistrationNo?: string | null;
    taxId?: string | null;
    directorId?: string | null;
    status?: string | null;
    address?: string | null;
    user?: {
      firstName?: string | null;
      lastName?: string | null;
      email?: string | null;
      phone?: string | null;
    } | null;
    documents?: Array<{
      id: string;
      type: string;
      fileName: string;
      fileUrl: string;
      status: string;
      createdAt?: string;
    }> | null;
  } | null;
};

interface AgentTabsBarProps {
  allCount: number;
  directCount: number;
  agents: AgentItem[];
  activeTab: string; // "all" | "direct" | agentId
  onTabChange: (tabId: string) => void;
  selectedAgent?: AgentItem["agentDetails"];
  onViewProfile?: () => void;
}

export function AgentTabsBar({
  allCount,
  directCount,
  agents,
  activeTab,
  onTabChange,
  selectedAgent,
  onViewProfile,
}: AgentTabsBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [agencySearch, setAgencySearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isAgentActive = activeTab !== "all" && activeTab !== "direct";
  const activeAgentItem = agents.find((a) => a.id === activeTab);

  const filteredAgencies = agents.filter((a) => {
    const query = agencySearch.toLowerCase();
    const labelMatch = a.label.toLowerCase().includes(query);
    const regMatch = (a.agentDetails?.businessRegistrationNo || "").toLowerCase().includes(query);
    const emailMatch = (a.agentDetails?.user?.email || "").toLowerCase().includes(query);
    return labelMatch || regMatch || emailMatch;
  });

  return (
    <div className="space-y-4">
      {/* Primary Tabs + Scalable Agency Selector */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Tab 1: All Applications */}
        <button
          type="button"
          onClick={() => {
            onTabChange("all");
            setDropdownOpen(false);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shadow-sm border ${
            activeTab === "all"
              ? "bg-[#162032] text-white border-[#162032] shadow-md ring-2 ring-[#C6A96A]/30"
              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
          }`}
        >
          <Users className={`w-3.5 h-3.5 ${activeTab === "all" ? "text-[#C6A96A]" : "text-gray-400"}`} />
          <span>All Applications</span>
          <span
            className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              activeTab === "all" ? "bg-[#C6A96A] text-[#162032]" : "bg-gray-100 text-gray-600"
            }`}
          >
            {allCount}
          </span>
        </button>

        {/* Tab 2: Direct Applicants */}
        <button
          type="button"
          onClick={() => {
            onTabChange("direct");
            setDropdownOpen(false);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shadow-sm border ${
            activeTab === "direct"
              ? "bg-[#162032] text-white border-[#162032] shadow-md ring-2 ring-[#C6A96A]/30"
              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
          }`}
        >
          <User className={`w-3.5 h-3.5 ${activeTab === "direct" ? "text-[#C6A96A]" : "text-gray-400"}`} />
          <span>Direct Applicants</span>
          <span
            className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              activeTab === "direct" ? "bg-[#C6A96A] text-[#162032]" : "bg-gray-100 text-gray-600"
            }`}
          >
            {directCount}
          </span>
        </button>

        {/* Scalable Agency Dropdown Filter */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shadow-sm border ${
              isAgentActive
                ? "bg-[#162032] text-white border-[#162032] shadow-md ring-2 ring-[#C6A96A]/30"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
            }`}
          >
            <Building2 className={`w-3.5 h-3.5 ${isAgentActive ? "text-[#C6A96A]" : "text-gray-400"}`} />
            
            <span className="truncate max-w-[200px]">
              {isAgentActive && activeAgentItem
                ? `Agency: ${activeAgentItem.label}`
                : `Filter by Agency (${agents.length})`}
            </span>

            {isAgentActive && activeAgentItem ? (
              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#C6A96A] text-[#162032]">
                {activeAgentItem.count}
              </span>
            ) : null}

            {isAgentActive ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onTabChange("all");
                }}
                className="ml-1 p-0.5 hover:bg-white/20 rounded-full transition-colors"
                title="Clear agency filter"
              >
                <X className="w-3.5 h-3.5 text-gray-300 hover:text-white" />
              </span>
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" />
            )}
          </button>

          {/* Dropdown Menu */}
          {dropdownOpen && (
            <div className="absolute left-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-gray-150 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              {/* Search box inside dropdown */}
              <div className="p-2 border-b border-gray-100">
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={agencySearch}
                    onChange={(e) => setAgencySearch(e.target.value)}
                    placeholder="Search agency name, license or agent..."
                    className="w-full bg-[#F6F8FB] text-xs font-semibold pl-9 pr-3 py-2 rounded-lg border-none focus:outline-none focus:ring-1 focus:ring-[#C6A96A] placeholder-gray-400"
                    autoFocus
                  />
                  {agencySearch && (
                    <button
                      type="button"
                      onClick={() => setAgencySearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Agency List */}
              <div className="max-h-64 overflow-y-auto py-1 scrollbar-thin">
                {/* Clear / All Agencies option */}
                <button
                  type="button"
                  onClick={() => {
                    onTabChange("all");
                    setDropdownOpen(false);
                    setAgencySearch("");
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs transition-colors ${
                    activeTab === "all"
                      ? "bg-amber-50 text-[#162032] font-bold"
                      : "text-gray-700 hover:bg-[#F6F8FB]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-gray-400" />
                    <span>All Agencies & Submissions</span>
                  </div>
                  {activeTab === "all" && <Check className="w-4 h-4 text-[#C6A96A]" />}
                </button>

                {filteredAgencies.map((agency) => {
                  const isSelected = activeTab === agency.id;
                  const rep = agency.agentDetails?.user
                    ? `${agency.agentDetails.user.firstName || ""} ${agency.agentDetails.user.lastName || ""}`.trim()
                    : null;

                  return (
                    <button
                      key={agency.id}
                      type="button"
                      onClick={() => {
                        onTabChange(agency.id);
                        setDropdownOpen(false);
                        setAgencySearch("");
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs transition-colors ${
                        isSelected
                          ? "bg-amber-50 text-[#162032] font-bold"
                          : "text-gray-700 hover:bg-[#F6F8FB]"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 pr-2 truncate">
                        <Building2 className={`w-4 h-4 mt-0.5 flex-shrink-0 ${isSelected ? "text-[#C6A96A]" : "text-gray-400"}`} />
                        <div className="truncate">
                          <div className="font-bold text-gray-900 truncate">{agency.label}</div>
                          {rep && (
                            <div className="text-[10px] text-gray-400 font-medium truncate">
                              Rep: {rep} {agency.agentDetails?.user?.email ? `• ${agency.agentDetails.user.email}` : ""}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gray-100 text-gray-700">
                          {agency.count}
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-[#C6A96A]" />}
                      </div>
                    </button>
                  );
                })}

                {filteredAgencies.length === 0 && (
                  <div className="text-center py-6 px-3 text-xs text-gray-400 font-medium">
                    No agencies match &quot;{agencySearch}&quot;
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Selected Agent Summary Banner (when an agent is selected) */}
      {selectedAgent && (
        <div className="bg-gradient-to-r from-amber-50/70 via-white to-blue-50/40 rounded-2xl border border-amber-200/80 p-4 sm:p-5 shadow-sm transition-all animate-in fade-in duration-300">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#162032] to-[#253754] text-[#C6A96A] flex items-center justify-center shadow-md flex-shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-gray-900 tracking-tight">
                    {selectedAgent.companyName || "Independent Registered Agency"}
                  </h3>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="w-3 h-3" />
                    {selectedAgent.status || "APPROVED"} AGENT
                  </span>
                  <span className="text-xs font-semibold text-gray-400">
                    • Ref: {formatAgentRef(selectedAgent.id)}
                  </span>
                </div>
                
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-gray-600">
                  {selectedAgent.businessRegistrationNo && (
                    <span className="flex items-center gap-1">
                      <Briefcase className="w-3 h-3 text-gray-400" />
                      <strong className="text-gray-700">Reg No:</strong> {selectedAgent.businessRegistrationNo}
                    </span>
                  )}
                  {selectedAgent.taxId && (
                    <span>
                      <strong className="text-gray-700">Tax ID:</strong> {selectedAgent.taxId}
                    </span>
                  )}
                  {selectedAgent.user && (
                    <span className="text-gray-500">
                      Rep: <strong className="text-gray-800">{`${selectedAgent.user.firstName || ""} ${selectedAgent.user.lastName || ""}`.trim() || "Agent"}</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Contact quick info & View Profile Button */}
            <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
              {selectedAgent.user && (
                <div className="flex flex-wrap items-center gap-3 text-xs bg-white/80 backdrop-blur-sm px-3.5 py-2 rounded-xl border border-gray-100">
                  {selectedAgent.user.email && (
                    <a
                      href={`mailto:${selectedAgent.user.email}`}
                      className="flex items-center gap-1.5 text-gray-600 hover:text-blue-600 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-gray-400" />
                      <span>{selectedAgent.user.email}</span>
                    </a>
                  )}
                  {selectedAgent.user.phone && (
                    <a
                      href={`tel:${selectedAgent.user.phone}`}
                      className="flex items-center gap-1.5 text-gray-600 hover:text-blue-600 transition-colors pl-2 border-l border-gray-200"
                    >
                      <Phone className="w-3.5 h-3.5 text-gray-400" />
                      <span>{selectedAgent.user.phone}</span>
                    </a>
                  )}
                </div>
              )}

              {onViewProfile && (
                <button
                  type="button"
                  onClick={onViewProfile}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#162032] text-white hover:bg-[#1e2d44] transition-all shadow-sm border border-[#162032]"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#C6A96A]" />
                  <span>View Full Profile</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Direct Applicants Banner when Direct tab is active */}
      {activeTab === "direct" && (
        <div className="bg-blue-50/60 rounded-2xl border border-blue-100 p-4 shadow-sm flex items-center gap-3 animate-in fade-in duration-300">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-gray-900">Direct / Independent Applicants</h4>
            <p className="text-xs text-gray-500">These applications were submitted directly by applicants without an associated agency or agent.</p>
          </div>
        </div>
      )}
    </div>
  );
}
