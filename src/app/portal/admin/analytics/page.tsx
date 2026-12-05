"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Clock,
  Compass,
  Eye,
  Globe,
  Globe2,
  Laptop,
  Loader2,
  RefreshCw,
  Smartphone,
  Tablet,
  TrendingDown,
  Users,
} from "lucide-react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { Table, TableCell, TableRow } from "@/components/portal/Table";

type Period = "today" | "7d" | "30d" | "all";

type CountryStat = {
  name: string | null;
  code: string | null;
  flag: string;
  count: number;
  percentage: number;
};

type CityStat = {
  city: string;
  country: string | null;
  code: string | null;
  flag: string;
  count: number;
  percentage: number;
};

type PageStat = {
  path: string;
  count: number;
  percentage: number;
};

type DeviceStat = {
  name: string;
  count: number;
  percentage: number;
};

type Visit = {
  id: string;
  path: string;
  referrer: string | null;
  ip: string | null;
  country: string | null;
  countryCode: string | null;
  flag: string;
  city: string | null;
  region: string | null;
  device: string | null;
  browser: string | null;
  os: string | null;
  createdAt: string;
};

type FunnelRow = {
  step: string;
  label: string;
  sessions: number;
  conversionFromPrevious: number | null;
  dropOff: number | null;
  medianSecondsFromPrevious: number | null;
};

type AnalyticsData = {
  summary: {
    totalVisits: number;
    uniqueVisitors: number;
    todayVisits: number;
    topCountry: string;
    topCountryFlag: string;
  };
  countries: CountryStat[];
  cities: CityStat[];
  topPages: PageStat[];
  deviceStats: DeviceStat[];
  browserStats: DeviceStat[];
  recentVisits: Visit[];
  period: Period;
  range: { days: number; since: string };
  funnel: FunnelRow[];
  agentFunnel: { key: string; started: number; submitted: number; steps: { index: number; label: string; reached: number; stalled: number }[] }[];
  abandonmentDays: number | null;
  agentFunnelTruncated: boolean;
  traffic: {
    totalSessions: number;
    totalPageViews: number;
    countries: Array<{ country: string; sessions: number }>;
  };
  baselineNote: string;
};

const RANGES = [7, 30, 90];

function percent(value: number | null) {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

function duration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)}h`;
  return `${(seconds / 86400).toFixed(1)}d`;
}

export default function AdminAnalyticsPage() {
  const [period, setPeriod] = useState<Period>("30d");
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async (selectedPeriod: Period, selectedDays: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics?period=${selectedPeriod}&days=${selectedDays}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Could not load analytics");
      setData(json as AnalyticsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAnalytics(period, days);
  }, [period, days, fetchAnalytics]);

  const formatTimeAgo = (dateStr: string) => {
    const diffSec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(dateStr).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  const maxSessions = Math.max(1, ...(data?.funnel.map((row) => row.sessions) ?? [0]));

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : null}

      {loading || !data ? (
        <div className="flex items-center justify-center py-16 text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Building the report…
        </div>
      ) : (
        <>
          {/* Web visits report */}
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Web Analytics &amp; Visits</h1>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5 animate-pulse" /> Live Tracking
                  </span>
                </div>
                <p className="text-gray-500 text-sm mt-1 font-medium">
                  Real-time web visitor counts, geo-location demographics, and traffic sources.
                </p>
              </div>

              <div className="flex items-center space-x-2 bg-gray-100 p-1 rounded-xl self-start sm:self-auto border border-gray-200/60">
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "7d", label: "7 Days" },
                    { id: "30d", label: "30 Days" },
                    { id: "all", label: "All Time" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPeriod(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      period === tab.id
                        ? "bg-white text-gray-900 shadow-sm"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-200/50"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void fetchAnalytics(period, days)}
                  disabled={loading}
                  className="p-1.5 h-auto text-gray-500 hover:text-gray-900"
                  title="Refresh statistics"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                </Button>
              </div>
            </div>

            {/* Top 4 KPI Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <Card className="p-6 border-0 shadow-sm ring-1 ring-gray-200/50 hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center">
                    <Eye className="w-5 h-5 text-blue-600" />
                  </div>
                  <span className="text-blue-600 text-[11px] font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100 uppercase tracking-widest">
                    Total Hits
                  </span>
                </div>
                <h3 className="text-3xl font-black text-gray-900 tracking-tight">
                  {data.summary.totalVisits.toLocaleString()}
                </h3>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                  Total Page Views
                </p>
              </Card>

              <Card className="p-6 border-0 shadow-sm ring-1 ring-gray-200/50 hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-12 h-12 rounded-xl bg-purple-50 flex items-center justify-center">
                    <Users className="w-5 h-5 text-purple-600" />
                  </div>
                  <span className="text-purple-600 text-[11px] font-bold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100 uppercase tracking-widest">
                    Unique
                  </span>
                </div>
                <h3 className="text-3xl font-black text-gray-900 tracking-tight">
                  {data.summary.uniqueVisitors.toLocaleString()}
                </h3>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                  Distinct Visitors
                </p>
              </Card>

              <Card className="p-6 border-0 shadow-sm ring-1 ring-gray-200/50 hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center">
                    <Clock className="w-5 h-5 text-emerald-600" />
                  </div>
                  <span className="text-emerald-600 text-[11px] font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100 uppercase tracking-widest">
                    Today
                  </span>
                </div>
                <h3 className="text-3xl font-black text-gray-900 tracking-tight">
                  {data.summary.todayVisits.toLocaleString()}
                </h3>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                  Visits Today
                </p>
              </Card>

              <Card className="p-6 border-0 shadow-sm ring-1 ring-gray-200/50 hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-xl">
                    {data.summary.topCountryFlag || "🌐"}
                  </div>
                  <span className="text-amber-700 text-[11px] font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60 uppercase tracking-widest">
                    Top Location
                  </span>
                </div>
                <h3 className="text-2xl font-black text-gray-900 tracking-tight truncate">
                  {data.summary.topCountry || "None yet"}
                </h3>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                  Leading Traffic Origin
                </p>
              </Card>
            </div>

            {/* Grid: Locations & Top Visited Pages */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-0 border-0 ring-1 ring-gray-200 shadow-sm overflow-hidden flex flex-col">
                <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-white">
                  <div className="flex items-center space-x-2">
                    <Globe className="w-5 h-5 text-[#C6A96A]" />
                    <h2 className="text-base font-bold text-gray-900 tracking-tight">
                      Top Visitor Locations
                    </h2>
                  </div>
                  <span className="text-xs text-gray-400 font-semibold">By Country</span>
                </div>
                <div className="p-4 flex-1">
                  {data.countries.length > 0 ? (
                    <div className="space-y-3">
                      {data.countries.map((c, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex justify-between items-center text-sm">
                            <span className="font-semibold text-gray-800 flex items-center space-x-2">
                              <span className="text-lg">{c.flag}</span>
                              <span>{c.name}</span>
                              <span className="text-[11px] text-gray-400 font-mono">({c.code})</span>
                            </span>
                            <span className="text-xs font-bold text-gray-600">
                              {c.count.toLocaleString()} visits ({c.percentage}%)
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-gradient-to-r from-[#C6A96A] to-[#0F1B2D] h-2 rounded-full transition-all duration-500"
                              style={{ width: `${Math.max(c.percentage, 4)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-12 text-center text-gray-400 text-sm">
                      No country visit data recorded in this period yet.
                    </div>
                  )}
                </div>
              </Card>

              <Card className="p-0 border-0 ring-1 ring-gray-200 shadow-sm overflow-hidden flex flex-col">
                <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-white">
                  <div className="flex items-center space-x-2">
                    <Compass className="w-5 h-5 text-blue-600" />
                    <h2 className="text-base font-bold text-gray-900 tracking-tight">
                      Most Visited Pages
                    </h2>
                  </div>
                  <span className="text-xs text-gray-400 font-semibold">URL Distribution</span>
                </div>
                <div className="p-4 flex-1">
                  {data.topPages.length > 0 ? (
                    <div className="space-y-3">
                      {data.topPages.map((page, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex justify-between items-center text-sm">
                            <span className="font-mono text-xs font-bold text-gray-800 truncate max-w-[280px]">
                              {page.path}
                            </span>
                            <span className="text-xs font-bold text-gray-600">
                              {page.count.toLocaleString()} ({page.percentage}%)
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                              style={{ width: `${Math.max(page.percentage, 4)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-12 text-center text-gray-400 text-sm">
                      No page views recorded in this period yet.
                    </div>
                  )}
                </div>
              </Card>
            </div>

            {/* Grid: Device Distribution & Top Cities */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-5 border-0 ring-1 ring-gray-200 shadow-sm space-y-4">
                <h2 className="text-base font-bold text-gray-900 tracking-tight">Device &amp; Platform</h2>
                <div className="grid grid-cols-3 gap-3">
                  {data.deviceStats.map((d, idx) => {
                    const icon =
                      d.name === "Mobile" ? (
                        <Smartphone className="w-5 h-5 text-amber-600" />
                      ) : d.name === "Tablet" ? (
                        <Tablet className="w-5 h-5 text-purple-600" />
                      ) : (
                        <Laptop className="w-5 h-5 text-blue-600" />
                      );
                    return (
                      <div key={idx} className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-center">
                        <div className="flex justify-center mb-1">{icon}</div>
                        <div className="text-lg font-black text-gray-900">{d.percentage}%</div>
                        <div className="text-[11px] font-bold text-gray-500 uppercase">{d.name}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">{d.count} hits</div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-gray-100">
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block mb-2">
                    Top Browsers
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {data.browserStats.map((b, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 shadow-sm"
                      >
                        {b.name}: <strong className="text-gray-900">{b.count}</strong> ({b.percentage}%)
                      </span>
                    ))}
                  </div>
                </div>
              </Card>

              <Card className="p-5 border-0 ring-1 ring-gray-200 shadow-sm">
                <h2 className="text-base font-bold text-gray-900 tracking-tight mb-3">Top Cities</h2>
                {data.cities.length > 0 ? (
                  <div className="divide-y divide-gray-100">
                    {data.cities.slice(0, 6).map((city, idx) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="text-base">{city.flag}</span>
                          <span className="text-sm font-bold text-gray-900">{city.city}</span>
                          <span className="text-xs text-gray-400 font-medium">{city.country}</span>
                        </div>
                        <span className="text-xs font-bold text-gray-700 bg-gray-100 px-2 py-0.5 rounded-md">
                          {city.count} visits
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-gray-400 text-sm">
                    City breakdown will appear as edge geo-headers populate.
                  </div>
                )}
              </Card>
            </div>

            {/* Live Stream: Recent 25 Visits */}
            <Card className="p-0 border-0 ring-1 ring-gray-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-white">
                <div>
                  <h2 className="text-lg font-bold text-gray-900 tracking-tight">Recent Visitors Stream</h2>
                  <p className="text-xs text-gray-500 font-medium">Last 25 visits recorded across the platform</p>
                </div>
                <span className="text-xs text-gray-400 font-semibold">Live Feed</span>
              </div>

              <div className="overflow-x-auto">
                <Table columns={["Timestamp", "Location", "Page Path", "Device / OS", "Browser", "IP (Masked)"]} className="border-0 shadow-none rounded-none w-full">
                  {data.recentVisits.length > 0 ? (
                    data.recentVisits.map((visit) => (
                      <TableRow key={visit.id} className="hover:bg-gray-50/80 transition-colors">
                        <TableCell className="text-xs font-medium text-gray-500 whitespace-nowrap">
                          {formatTimeAgo(visit.createdAt)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <span className="text-base">{visit.flag}</span>
                            <div>
                              <div className="font-bold text-gray-900 text-xs">
                                {visit.city ? `${visit.city}, ` : ""}{visit.country}
                              </div>
                              <div className="text-[10px] text-gray-400 font-mono">{visit.countryCode}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-mono text-xs font-bold text-blue-600 truncate max-w-[200px]" title={visit.path}>
                            {visit.path}
                          </div>
                          {visit.referrer && (
                            <div className="text-[10px] text-gray-400 truncate max-w-[200px]" title={visit.referrer}>
                              Ref: {visit.referrer}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-gray-700 font-semibold">
                          {visit.device} • {visit.os}
                        </TableCell>
                        <TableCell className="text-xs text-gray-600 font-medium">
                          {visit.browser}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-gray-500">
                          {visit.ip}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-gray-400 text-sm">
                        No visits recorded yet.
                      </TableCell>
                    </TableRow>
                  )}
                </Table>
              </div>
            </Card>
          </div>

          {/* Funnel report */}
          <div className="space-y-6 border-t border-gray-200 pt-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-[#0F1B2D]">Analytics</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Funnel and traffic for the public site. Portal activity is excluded on purpose.
                </p>
              </div>
              <div className="flex gap-1 rounded-lg bg-[#F6F8FB] p-1">
                {RANGES.map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setDays(range)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      days === range ? "bg-white text-[#0F1B2D] shadow-sm" : "text-gray-500 hover:text-[#0F1B2D]"
                    }`}
                  >
                    {range} days
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <Users className="h-4 w-4" /> Unique sessions
                </div>
                <p className="mt-2 text-2xl font-bold text-[#0F1B2D]">{data.traffic.totalSessions}</p>
              </Card>
              <Card>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <BarChart3 className="h-4 w-4" /> Page views
                </div>
                <p className="mt-2 text-2xl font-bold text-[#0F1B2D]">{data.traffic.totalPageViews}</p>
              </Card>
              <Card>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <TrendingDown className="h-4 w-4" /> Biggest drop-off
                </div>
                <p className="mt-2 text-2xl font-bold text-[#0F1B2D]">
                  {percent(
                    data.funnel.reduce<number | null>((worst, row) => {
                      if (row.dropOff === null) return worst;
                      return worst === null ? row.dropOff : Math.max(worst, row.dropOff);
                    }, null)
                  )}
                </p>
              </Card>
            </div>

            <Card>
              <section className="my-4 space-y-3 rounded-xl border p-4">
                <h3 className="font-semibold">Agent application progress</h3>
                {data.agentFunnelTruncated && <p>Showing the 10,000 most recent cases in this period.</p>}
                {data.abandonmentDays ? <p>Stalled cases have been untouched for {data.abandonmentDays} days.</p>
                  : <p>Configure an abandonment window to report stalled cases.</p>}
                {data.agentFunnel.length === 0 && <p>No agent applications in this period.</p>}
                {data.agentFunnel.map((cohort) => <details key={cohort.key}>
                  <summary>{cohort.key} · {cohort.submitted} submitted of {cohort.started} cases</summary>
                  <ul className="ml-5 list-disc">
                    {cohort.steps.map((step) => <li key={step.index}>{step.label} · {step.reached} reached
                      {data.abandonmentDays ? ` · ${step.stalled} stalled with this as their furthest step` : ""}</li>)}
                  </ul>
                </details>)}
              </section>
              <h3 className="text-lg font-semibold text-[#0F1B2D]">Conversion funnel</h3>
              <p className="mt-1 text-xs text-gray-400">{data.baselineNote}</p>
              <div className="mt-5 space-y-4">
                {data.funnel.map((row) => (
                  <div key={row.step}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[#0F1B2D]">{row.label}</span>
                      <span className="text-gray-500">
                        {row.sessions}
                        {row.conversionFromPrevious !== null ? (
                          <span className="ml-2 text-xs text-gray-400">
                            {percent(row.conversionFromPrevious)} of previous
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-[#C6A96A]"
                        style={{ width: `${Math.max(2, (row.sessions / maxSessions) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card noPadding className="lg:col-span-2">
                <div className="border-b border-gray-100 px-6 py-4">
                  <h3 className="text-lg font-semibold text-[#0F1B2D]">Step detail</h3>
                </div>
                <Table
                  columns={[
                    { label: "Step", width: "36%" },
                    { label: "Sessions", width: "16%" },
                    { label: "Conversion", width: "16%" },
                    { label: "Drop-off", width: "16%" },
                    { label: "Median time", width: "16%" },
                  ]}
                  minWidth="760px"
                >
                  {data.funnel.map((row) => (
                    <TableRow key={row.step}>
                      <TableCell className="font-medium text-[#0F1B2D]">{row.label}</TableCell>
                      <TableCell>{row.sessions}</TableCell>
                      <TableCell>{percent(row.conversionFromPrevious)}</TableCell>
                      <TableCell>{percent(row.dropOff)}</TableCell>
                      <TableCell>{duration(row.medianSecondsFromPrevious)}</TableCell>
                    </TableRow>
                  ))}
                </Table>
              </Card>

              <Card>
                <h3 className="flex items-center gap-2 text-lg font-semibold text-[#0F1B2D]">
                  <Globe2 className="h-5 w-5 text-[#C6A96A]" /> Top locations
                </h3>
                {data.traffic.countries.length ? (
                  <ul className="mt-4 space-y-2">
                    {data.traffic.countries.map((row) => (
                      <li key={row.country} className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">{row.country}</span>
                        <span className="font-semibold text-[#0F1B2D]">{row.sessions}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-gray-500">
                    Location is only recorded when the platform supplies a country header.
                  </p>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
