"use client";

import { TableScroll } from "@/components/portal/Table";
import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Eye,
  FileCheck2,
  Globe2,
  Info,
  Laptop,
  Loader2,
  MapPin,
  MousePointerClick,
  RefreshCw,
  Search,
  Smartphone,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { Table, TableCell, TableRow } from "@/components/portal/Table";
import type {
  AgentProgress,
  AnalyticsPeriod,
  AnalyticsResponse,
  CityRow,
  CountryRow,
  Insight,
  Journey,
  JourneyStage,
  KpiMetric,
  PageRow,
  RecentVisit,
  SourceRow,
  TechRow,
  TrafficScope,
  TrendGranularity,
  TrendPoint,
} from "@/lib/analytics/types";

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

const integerFormat = new Intl.NumberFormat("en-US");
const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function formatInt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return integerFormat.format(Math.round(value));
}

function formatCompact(value: number): string {
  return compactFormat.format(value);
}

function formatPercent(
  value: number | null | undefined,
  digits = 0,
  alreadyPercent = false
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const normalized = alreadyPercent ? value : value * 100;
  return `${normalized.toFixed(digits)}%`;
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    const rest = Math.round(seconds % 60);
    return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  }
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

function formatChange(value: number | null | undefined): string | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function formatKpiValue(metric: KpiMetric): string {
  if (metric.format === "percent") return formatPercent(metric.value);
  if (metric.format === "duration") return formatDuration(metric.value);
  return formatInt(metric.value);
}

function formatBucket(bucket: string, granularity: TrendGranularity): string {
  if (granularity === "month") {
    const date = new Date(`${bucket}-01T00:00:00Z`);
    return date.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
  }
  if (granularity === "hour") {
    const date = new Date(`${bucket}:00Z`);
    return date.toLocaleTimeString("en-US", { hour: "numeric", hour12: true, timeZone: "UTC" });
  }
  const date = new Date(`${bucket}T00:00:00Z`);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "Just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/* ------------------------------------------------------------------ */
/* Presentation primitives                                             */
/* ------------------------------------------------------------------ */

const KPI_ICONS: Record<string, React.ReactNode> = {
  pageViews: <Eye className="h-4 w-4" />,
  uniqueVisitors: <Users className="h-4 w-4" />,
  sessions: <MousePointerClick className="h-4 w-4" />,
  registrations: <UserPlus className="h-4 w-4" />,
  applicationsSubmitted: <FileCheck2 className="h-4 w-4" />,
  conversionRate: <Target className="h-4 w-4" />,
  avgSession: <Timer className="h-4 w-4" />,
};

function SectionCard({
  title,
  subtitle,
  icon,
  action,
  children,
  className = "",
  bodyClassName = "",
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={`flex min-w-0 flex-col p-0 ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? <span className="mt-0.5 text-[#C6A96A]">{icon}</span> : null}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold tracking-tight text-gray-900">{title}</h2>
            {subtitle ? <p className="mt-0.5 truncate text-xs text-gray-500">{subtitle}</p> : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={`flex-1 px-5 py-4 ${bodyClassName}`}>{children}</div>
    </Card>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 bg-[#F6F8FB]/60 px-4 py-8 text-center">
      <BarChart3 className="mb-2 h-5 w-5 text-gray-300" />
      <p className="text-sm font-semibold text-gray-600">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-gray-500">{detail}</p>
    </div>
  );
}

function BarRow({
  label,
  sublabel,
  leading,
  percent,
  right,
  color = "bg-[#C6A96A]",
  title,
}: {
  label: string;
  sublabel?: string;
  leading?: React.ReactNode;
  percent: number;
  right?: React.ReactNode;
  color?: string;
  title?: string;
}) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className="group" title={title}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="flex min-w-0 items-center gap-2">
          {leading ? <span className="shrink-0 text-base leading-none">{leading}</span> : null}
          <span className="truncate font-medium text-gray-800">{label}</span>
          {sublabel ? <span className="shrink-0 text-xs text-gray-400">{sublabel}</span> : null}
        </div>
        <div className="shrink-0 text-xs font-semibold text-gray-600">{right}</div>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function KpiCard({ metric }: { metric: KpiMetric }) {
  const change = formatChange(metric.comparison.changePercent);
  const positive = (metric.comparison.changePercent ?? 0) >= 0;
  const hasComparison = metric.comparison.available && change !== null;

  return (
    <Card className="flex min-w-0 flex-col justify-between p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-gray-400" title={metric.hint}>
            {metric.label}
          </p>
          <p className="mt-2 text-2xl font-black tracking-tight text-gray-900">{formatKpiValue(metric)}</p>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6F8FB] text-[#0F1B2D]">
          {KPI_ICONS[metric.key] ?? <Activity className="h-4 w-4" />}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium">
        {hasComparison ? (
          <>
            <span
              className={`inline-flex items-center gap-0.5 font-bold ${
                positive ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {change}
            </span>
            <span className="truncate text-gray-400" title={`Previous: ${metric.comparison.previous ?? "—"}`}>
              vs previous period
            </span>
          </>
        ) : (
          <span className="truncate text-gray-400" title={metric.hint}>
            {metric.comparison.previous === null ? "No previous-period data" : "Not enough data to compare"}
          </span>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Trend chart                                                         */
/* ------------------------------------------------------------------ */

type TrendSeriesKey = "pageViews" | "uniqueVisitors" | "sessions";

const TREND_SERIES: Array<{ key: TrendSeriesKey; label: string; color: string }> = [
  { key: "pageViews", label: "Page views", color: "#C6A96A" },
  { key: "uniqueVisitors", label: "Unique visitors", color: "#0F1B2D" },
  { key: "sessions", label: "Sessions", color: "#2E8B57" },
];

function TrendChart({ points, granularity }: { points: TrendPoint[]; granularity: TrendGranularity }) {
  const hasData = points.some((point) => point.pageViews + point.uniqueVisitors + point.sessions > 0);

  if (!points.length || !hasData) {
    return (
      <EmptyState
        title="No traffic recorded in this period"
        detail="The trend chart will fill in as visits are recorded for the selected filters."
      />
    );
  }

  const width = 820;
  const height = 260;
  const padding = { top: 16, right: 14, bottom: 30, left: 44 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const rawMax = Math.max(
    1,
    ...points.flatMap((point) => [point.pageViews, point.uniqueVisitors, point.sessions])
  );
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const max = Math.ceil(rawMax / magnitude) * magnitude;

  const x = (index: number) =>
    padding.left + (points.length <= 1 ? innerWidth / 2 : (index / (points.length - 1)) * innerWidth);
  const y = (value: number) => padding.top + innerHeight - (value / max) * innerHeight;

  const buildPath = (key: TrendSeriesKey) =>
    points
      .map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`)
      .join(" ");

  const areaPath = `${buildPath("pageViews")} L${x(points.length - 1).toFixed(1)},${
    padding.top + innerHeight
  } L${x(0).toFixed(1)},${padding.top + innerHeight} Z`;

  const tickCount = 4;
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => (max / tickCount) * index);
  const labelStep = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {TREND_SERIES.map((series) => (
          <span key={series.key} className="inline-flex items-center gap-1.5 font-medium text-gray-600">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: series.color }} />
            {series.label}
          </span>
        ))}
        <span className="ml-auto text-[11px] text-gray-400">
          {granularity === "hour" ? "Hourly" : granularity === "month" ? "Monthly" : "Daily"} · UTC
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Page views, unique visitors and sessions over time"
      >
        <defs>
          <linearGradient id="analyticsArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C6A96A" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#C6A96A" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick, index) => (
          <g key={index}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#EEF1F5"
              strokeWidth="1"
            />
            <text x={padding.left - 8} y={y(tick) + 3} textAnchor="end" className="fill-gray-400 text-[10px]">
              {formatCompact(Math.round(tick))}
            </text>
          </g>
        ))}

        {points.map((point, index) =>
          index % labelStep === 0 || index === points.length - 1 ? (
            <text
              key={point.bucket}
              x={x(index)}
              y={height - 10}
              textAnchor="middle"
              className="fill-gray-400 text-[10px]"
            >
              {formatBucket(point.bucket, granularity)}
            </text>
          ) : null
        )}

        <path d={areaPath} fill="url(#analyticsArea)" />
        {TREND_SERIES.map((series) => (
          <path
            key={series.key}
            d={buildPath(series.key)}
            fill="none"
            stroke={series.color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

        {points.map((point, index) => (
          <g key={`${point.bucket}-points`}>
            <circle cx={x(index)} cy={y(point.pageViews)} r="8" fill="transparent">
              <title>{`${formatBucket(point.bucket, granularity)} · ${point.pageViews} page views`}</title>
            </circle>
            <circle cx={x(index)} cy={y(point.uniqueVisitors)} r="8" fill="transparent">
              <title>{`${formatBucket(point.bucket, granularity)} · ${point.uniqueVisitors} unique visitors`}</title>
            </circle>
            <circle cx={x(index)} cy={y(point.sessions)} r="8" fill="transparent">
              <title>{`${formatBucket(point.bucket, granularity)} · ${point.sessions} sessions`}</title>
            </circle>
          </g>
        ))}
      </svg>
      <p className="mt-1 text-[11px] text-gray-400">
        Unique visitors are counted per interval, so they can total more than the period total across days.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Funnel                                                              */
/* ------------------------------------------------------------------ */

function StageRow({ stage, population, accent }: { stage: JourneyStage; population: number; accent: string }) {
  const width = population > 0 ? (stage.reached / population) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate font-medium text-gray-800">{stage.label}</span>
        <span className="shrink-0 text-xs font-bold text-gray-700">
          {formatInt(stage.reached)}
          <span className="ml-1 font-medium text-gray-400">
            ({formatPercent(population > 0 ? stage.reached / population : null)})
          </span>
        </span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full rounded-full ${accent}`} style={{ width: `${Math.min(100, width)}%` }} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
        {stage.conversionFromPrevious !== null ? (
          <span>
            → {formatPercent(stage.conversionFromPrevious, 0)}
            {stage.applicableLabel ? ` of ${stage.applicableLabel}` : " from previous"}
          </span>
        ) : (
          <span>Journey start</span>
        )}
        {stage.dropOffCount > 0 ? (
          <span className="text-rose-500">
            {formatInt(stage.dropOffCount)} dropped ({formatPercent(stage.dropOffFromPrevious, 0)})
          </span>
        ) : stage.conversionFromPrevious !== null ? (
          <span className="text-emerald-600">No drop-off</span>
        ) : null}
        {stage.medianSecondsFromPrevious !== null ? (
          <span>Typical time: {formatDuration(stage.medianSecondsFromPrevious)}</span>
        ) : null}
      </div>
    </div>
  );
}

function JourneyCard({
  journey,
  accent,
  emptyDetail,
}: {
  journey: Journey;
  accent: string;
  emptyDetail: string;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-gray-900">{journey.title}</p>
          <p className="mt-0.5 text-xs text-gray-500">{journey.description}</p>
        </div>
        {journey.available ? (
          <div className="shrink-0 text-right">
            <p className="text-lg font-black text-gray-900">{formatPercent(journey.completionRate, 0)}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Completed</p>
          </div>
        ) : null}
      </div>

      {journey.available ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg bg-[#F6F8FB] px-3 py-2 text-xs">
            <span className="text-gray-500">
              Cohort: <span className="font-bold text-gray-800">{formatInt(journey.population)}</span> started
            </span>
            <span className="text-gray-500">
              Reached end: <span className="font-bold text-gray-800">{formatInt(journey.completed)}</span>
            </span>
          </div>
          {journey.stages.map((stage) => (
            <StageRow key={stage.key} stage={stage} population={journey.population} accent={accent} />
          ))}
          <p className="text-[11px] leading-relaxed text-gray-400">{journey.note}</p>
        </div>
      ) : (
        <EmptyState title="No eligible journeys yet" detail={emptyDetail} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Recent activity                                                     */
/* ------------------------------------------------------------------ */

const PAGE_SIZE = 8;

function RecentActivity({ visits }: { visits: RecentVisit[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | "public" | "portal" | "local">("all");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return visits.filter((visit) => {
      if (category !== "all" && visit.category !== category) return false;
      if (!needle) return true;
      return [
        visit.pathLabel,
        visit.path,
        visit.locationLabel,
        visit.city,
        visit.device,
        visit.browser,
        visit.os,
        visit.sourceLabel,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [visits, query, category]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, category]);

  const shown = filtered.slice(0, visible);

  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const categoryStyles: Record<RecentVisit["category"], string> = {
    public: "bg-emerald-50 text-emerald-700 border-emerald-100",
    portal: "bg-blue-50 text-blue-700 border-blue-100",
    local: "bg-amber-50 text-amber-700 border-amber-100",
  };

  const categoryLabels: Record<RecentVisit["category"], string> = {
    public: "Public",
    portal: "Portal",
    local: "Local",
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search page, location, device…"
            className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-xs text-gray-700 outline-none focus:border-[#C6A96A] focus:ring-1 focus:ring-[#C6A96A]"
            aria-label="Search recent activity"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(["all", "public", "portal", "local"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setCategory(value)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                category === value
                  ? "border-[#0F1B2D] bg-[#0F1B2D] text-white"
                  : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {value === "all" ? "All traffic" : categoryLabels[value]}
            </button>
          ))}
        </div>
      </div>

      {visits.length === 0 ? (
        <EmptyState
          title="No visitor activity recorded"
          detail="Recent page views will appear here once visitors reach the site with the selected filters."
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matching activity" detail="Try a different search term or traffic category." />
      ) : (
        <>
          <Table
            columns={[
              { label: "When", width: "9.5rem" },
              { label: "Page" },
              { label: "Location", width: "12rem" },
              { label: "Device", width: "9rem" },
              { label: "Source", width: "9rem" },
              { label: "", width: "3rem", align: "center" },
            ]}
            minWidth="860px"
            layout="auto"
          >
            {shown.map((visit) => {
              const isOpen = expanded.has(visit.id);
              return (
                <React.Fragment key={visit.id}>
                  <TableRow>
                    <TableCell className="whitespace-nowrap !py-3 text-xs text-gray-500">
                      <span title={formatDateTime(visit.createdAt)}>{formatRelative(visit.createdAt)}</span>
                    </TableCell>
                    <TableCell className="!py-3">
                      <div className="flex items-center gap-2">
                        <span title={visit.path} className="truncate text-sm font-medium text-gray-800">
                          {visit.pathLabel}
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            categoryStyles[visit.category]
                          }`}
                        >
                          {categoryLabels[visit.category]}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="!py-3 text-xs text-gray-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{visit.flag}</span>
                        <span className="truncate" title={[visit.city, visit.region].filter(Boolean).join(", ")}>
                          {visit.city ? `${visit.city}, ${visit.locationLabel}` : visit.locationLabel}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="!py-3 text-xs text-gray-600">
                      <span className="inline-flex items-center gap-1">
                        {visit.device === "Mobile" ? (
                          <Smartphone className="h-3.5 w-3.5 text-gray-400" />
                        ) : (
                          <Laptop className="h-3.5 w-3.5 text-gray-400" />
                        )}
                        {visit.device ?? "Unknown"}
                      </span>
                    </TableCell>
                    <TableCell className="!py-3 text-xs text-gray-600">{visit.sourceLabel}</TableCell>
                    <TableCell className="!py-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggle(visit.id)}
                        className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        aria-label={isOpen ? "Hide visit details" : "Show visit details"}
                        aria-expanded={isOpen}
                      >
                        {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                    </TableCell>
                  </TableRow>
                  {isOpen ? (
                    <TableRow>
                      <TableCell colSpan={6} className="!bg-[#F6F8FB]/70 !py-3">
                        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <dt className="font-semibold uppercase tracking-wide text-gray-400">Full path</dt>
                            <dd className="mt-0.5 break-all font-mono text-[11px] text-gray-700">{visit.path}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold uppercase tracking-wide text-gray-400">IP address</dt>
                            <dd className="mt-0.5 text-gray-700">{visit.ip ?? "Not recorded"}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold uppercase tracking-wide text-gray-400">Browser &amp; OS</dt>
                            <dd className="mt-0.5 text-gray-700">
                              {visit.browser ?? "Unknown browser"} · {visit.os ?? "Unknown OS"}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-semibold uppercase tracking-wide text-gray-400">Referrer</dt>
                            <dd className="mt-0.5 break-all text-gray-700" title={visit.referrer ?? "Direct"}>
                              {visit.referrer ?? "Direct visit"}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-semibold uppercase tracking-wide text-gray-400">Region</dt>
                            <dd className="mt-0.5 text-gray-700">{visit.region ?? "Not available"}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold uppercase tracking-wide text-gray-400">Recorded</dt>
                            <dd className="mt-0.5 text-gray-700">{formatDateTime(visit.createdAt)}</dd>
                          </div>
                        </dl>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </React.Fragment>
              );
            })}
          </Table>
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>
              Showing {shown.length} of {filtered.length} visits
            </span>
            {visible < filtered.length ? (
              <Button variant="outline" size="sm" onClick={() => setVisible((value) => value + PAGE_SIZE)}>
                Show more
              </Button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Distribution / geography                                            */
/* ------------------------------------------------------------------ */

function CountryList({ rows }: { rows: CountryRow[] }) {
  if (!rows.length) {
    return (
      <EmptyState
        title="No location data yet"
        detail="Countries appear once the hosting edge headers provide visitor geography."
      />
    );
  }
  return (
    <div className="space-y-3">
      {rows.slice(0, 8).map((row) => (
        <BarRow
          key={`${row.code ?? "unknown"}-${row.name}`}
          leading={row.flag}
          label={row.name}
          sublabel={row.code && row.code !== "XX" ? row.code : undefined}
          percent={row.percentage}
          right={`${formatInt(row.visits)} visits · ${formatPercent(row.percentage, 0, true)}`}
          title={`${row.name}: ${formatInt(row.visitors)} unique visitors`}
        />
      ))}
    </div>
  );
}

function CityList({ rows }: { rows: CityRow[] }) {
  if (!rows.length) {
    return (
      <p className="rounded-lg border border-dashed border-gray-200 bg-[#F6F8FB]/60 px-3 py-4 text-center text-xs text-gray-500">
        City-level data is not available for this period.
      </p>
    );
  }
  return (
    <div className="space-y-2.5">
      {rows.slice(0, 6).map((row) => (
        <BarRow
          key={`${row.city}-${row.code ?? "unknown"}`}
          leading={row.flag}
          label={row.city}
          sublabel={row.country ?? undefined}
          percent={row.percentage}
          color="bg-[#0F1B2D]"
          right={`${formatInt(row.visits)} visits`}
        />
      ))}
    </div>
  );
}

function TechList({ rows, label }: { rows: TechRow[]; label: string }) {
  if (!rows.length) {
    return <p className="py-6 text-center text-xs text-gray-500">No {label.toLowerCase()} data yet.</p>;
  }
  return (
    <div className="space-y-2.5">
      {rows.slice(0, 5).map((row) => (
        <BarRow
          key={row.name}
          label={row.name}
          percent={row.percentage}
          color="bg-[#8BA3C7]"
          right={`${formatInt(row.count)} · ${formatPercent(row.percentage, 0, true)}`}
        />
      ))}
    </div>
  );
}

function PagesTable({ rows }: { rows: PageRow[] }) {
  if (!rows.length) {
    return (
      <EmptyState
        title="No page views yet"
        detail="Top pages will appear when visitors browse the site in the selected period."
      />
    );
  }
  return (
    <div className="space-y-2.5">
      {rows.slice(0, 8).map((row) => (
        <div key={row.path} className="min-w-0" title={row.path}>
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-sm font-medium text-gray-800">{row.label}</span>
            <span className="shrink-0 text-xs font-semibold text-gray-600">
              {formatInt(row.visits)}
              <span className="ml-1 font-medium text-gray-400">({formatPercent(row.percentage, 0, true)})</span>
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-[#C6A96A]" style={{ width: `${Math.min(100, row.percentage)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function SourceList({ rows }: { rows: SourceRow[] }) {
  if (!rows.length) {
    return <p className="py-6 text-center text-xs text-gray-500">No traffic sources recorded yet.</p>;
  }
  return (
    <div className="space-y-2.5">
      {rows.slice(0, 7).map((row) => (
        <BarRow
          key={row.key}
          label={row.label}
          percent={row.percentage}
          color="bg-[#2E8B57]"
          right={`${formatInt(row.visits)} · ${formatPercent(row.percentage, 0, true)}`}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Agent progress                                                      */
/* ------------------------------------------------------------------ */

function AgentProgressCard({ progress }: { progress: AgentProgress }) {
  const worstStep = progress.cohorts.flatMap((cohort) =>
    cohort.steps.map((step) => ({ ...step, flow: cohort.name })),
  ).sort((a, b) => b.stalled - a.stalled)[0];

  return (
    <div className="space-y-4">
      {progress.gateway.opened > 0 && (
        <div className="rounded-lg bg-[#F6F8FB] p-3">
          <h3 className="text-sm font-semibold text-gray-900">Visa selection</h3>
          <p className="mt-1 text-sm text-gray-700">
            {formatInt(progress.gateway.opened)} opened · {formatInt(progress.gateway.converted)} started a draft ·{" "}
            {formatInt(progress.gateway.inProgress)} recent · {formatInt(progress.gateway.stalled)} stalled
          </p>
        </div>
      )}
      {progress.totalStarted > 0 ? (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: "Drafts started", count: progress.totalStarted },
              { label: "Forms submitted", count: progress.totalSubmitted },
              { label: "Tracked steps complete", count: progress.totalCompleted },
            ].map(({ label, count }) => (
              <div key={label} className="rounded-lg bg-[#F6F8FB] px-2 py-2">
                <dt className="text-xs font-medium text-gray-600">{label}</dt>
                <dd className="text-lg font-bold text-gray-900">{formatInt(count)}</dd>
              </div>
            ))}
          </dl>
          {worstStep && worstStep.stalled > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Most stalled · <strong>{worstStep.flow} · {worstStep.label}</strong> · {formatInt(worstStep.stalled)} of {formatInt(worstStep.reached)} cases
            </p>
          )}
          <div className="space-y-2">
            {progress.cohorts.map((cohort, index) => (
              <details key={cohort.key} open={index === 0} className="rounded-lg border border-gray-200">
                <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold text-gray-800">
                  {cohort.name}<span className="ml-2 text-xs font-normal text-gray-600">
                    {formatInt(cohort.completed)} of {formatInt(cohort.started)} complete · {formatPercent(cohort.completionRate, 0)}
                  </span>
                </summary>
                <TableScroll label={cohort.name + " step-by-step progress"}>
                  <table className="w-full min-w-[30rem] text-sm">
                    <caption className="sr-only">{cohort.name} step-by-step progress</caption>
                    <thead className="border-b border-gray-200 text-xs text-gray-600">
                      <tr>
                        <th scope="col" className="py-2 text-left">Step</th>
                        <th scope="col" className="px-2 py-2 text-right">Reached</th>
                        <th scope="col" className="px-2 py-2 text-right">Finished</th>
                        <th scope="col" className="px-2 py-2 text-right">Recent</th>
                        <th scope="col" className="px-2 py-2 text-right">Stalled</th>
                        <th scope="col" className="px-2 py-2 text-right">Closed early</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {cohort.steps.map((step) => (
                        <tr key={step.index} className={step.stalled ? "bg-amber-50/60" : ""}>
                          <th scope="row" className="py-2 text-left text-xs font-medium text-gray-800">{step.label}</th>
                          <td className="px-2 text-right tabular-nums">{formatInt(step.reached)}</td>
                          <td className="px-2 text-right tabular-nums">{formatInt(step.advanced)}</td>
                          <td className="px-2 text-right tabular-nums">{formatInt(step.inProgress)}</td>
                          <td className="px-2 text-right font-semibold tabular-nums text-amber-900">{formatInt(step.stalled)}</td>
                          <td className="px-2 text-right tabular-nums">{formatInt(step.closed)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!cohort.knownConfiguration && <p className="mt-2 text-xs text-gray-600">This application type has no current configuration. Coverage ends at form submission.</p>}
                </TableScroll>
              </details>
            ))}
          </div>
        </>
      ) : (
        <EmptyState title="No agent drafts in this period" detail="Form and post-submission stages appear once an agent starts a draft." />
      )}
      {[
        { title: "Reported blockers", rows: progress.blockers },
        { title: "Drafts cancelled by agents in this period", rows: progress.cancellations },
      ].filter(({ rows }) => rows.length > 0).map(({ title, rows }) => (
        <div key={title} className="rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          <ul className="mt-1 divide-y divide-gray-100 text-xs text-gray-700">
            {rows.map(({ label, count }) => (
              <li key={label} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{label}</span><span>{formatInt(count)} {count === 1 ? "application" : "applications"}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-xs leading-relaxed text-gray-600">
        Stalled means the last unfinished step has had no recorded activity for {progress.abandonmentDays} {progress.abandonmentDays === 1 ? "day" : "days"}.
        Reached includes cases ready for the next required stage. Payment counts when the agent records it.
        Drafts are grouped by start date and current visa flow. Gateway, cancellation and blocker events are retained for 90 days.
        The traffic and visitor-country filters apply to traffic reports.
        {progress.truncated ? " This report is capped at 10,000 recent drafts and 20,000 activity events." : ""}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Insights & data quality                                             */
/* ------------------------------------------------------------------ */

function InsightList({ insights }: { insights: Insight[] }) {
  const styles: Record<Insight["tone"], { wrapper: string; icon: React.ReactNode }> = {
    info: { wrapper: "border-blue-100 bg-blue-50/60", icon: <Info className="h-4 w-4 text-blue-600" /> },
    positive: {
      wrapper: "border-emerald-100 bg-emerald-50/60",
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
    },
    warning: {
      wrapper: "border-amber-100 bg-amber-50/60",
      icon: <AlertTriangle className="h-4 w-4 text-amber-600" />,
    },
  };

  return (
    <div className="space-y-2">
      {insights.map((insight, index) => (
        <div
          key={`${insight.title}-${index}`}
          className={`flex gap-2.5 rounded-lg border px-3 py-2.5 ${styles[insight.tone].wrapper}`}
        >
          <span className="mt-0.5 shrink-0">{styles[insight.tone].icon}</span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-gray-800">{insight.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-gray-600">{insight.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function DataQualityCard({ data }: { data: AnalyticsResponse["dataQuality"] }) {
  const items = [
    { label: "Visits recorded", value: formatInt(data.totalRecorded) },
    { label: "Local/test excluded", value: formatInt(data.localExcluded) },
    {
      label: "Location unknown",
      value: `${formatInt(data.unknownLocation)} (${formatPercent(data.unknownShare, 0)})`,
    },
    { label: "Session gap", value: `${data.sessionGapMinutes} min` },
    {
      label: "Visits since",
      value: data.visitsSince ? new Date(data.visitsSince).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—",
    },
    {
      label: "Events since",
      value: data.eventsSince ? new Date(data.eventsSince).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—",
    },
    ...(data.eventsWithoutVisitor > 0
      ? [{ label: "History without visitor id", value: formatInt(data.eventsWithoutVisitor) }]
      : []),
  ];

  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg bg-[#F6F8FB] px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{item.label}</p>
          <p className="mt-0.5 truncate text-xs font-bold text-gray-800" title={item.value}>
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Skeletons                                                           */
/* ------------------------------------------------------------------ */

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="animate-pulse p-4">
            <div className="h-3 w-24 rounded bg-gray-100" />
            <div className="mt-3 h-7 w-20 rounded bg-gray-100" />
            <div className="mt-3 h-3 w-28 rounded bg-gray-100" />
          </Card>
        ))}
      </div>
      <Card className="animate-pulse p-5">
        <div className="h-4 w-40 rounded bg-gray-100" />
        <div className="mt-4 h-56 w-full rounded bg-gray-100" />
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="animate-pulse p-5">
            <div className="h-4 w-32 rounded bg-gray-100" />
            <div className="mt-4 space-y-3">
              {Array.from({ length: 4 }).map((__, row) => (
                <div key={row} className="h-4 w-full rounded bg-gray-100" />
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Filters                                                             */
/* ------------------------------------------------------------------ */

const PERIOD_OPTIONS: Array<{ id: AnalyticsPeriod; label: string }> = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "all", label: "All time" },
];

const TRAFFIC_OPTIONS: Array<{ id: TrafficScope; label: string }> = [
  { id: "business", label: "Business traffic" },
  { id: "public", label: "Public website" },
  { id: "portal", label: "Authenticated portal" },
  { id: "all", label: "All recorded traffic" },
  { id: "local", label: "Local development" },
];

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
      <span className="hidden sm:inline">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-gray-200 bg-white py-1.5 pl-2.5 pr-7 text-xs font-medium text-gray-700 outline-none focus:border-[#C6A96A] focus:ring-1 focus:ring-[#C6A96A]"
        aria-label={label}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function AdminAnalyticsPage() {
  const [period, setPeriod] = useState<AnalyticsPeriod>("30d");
  const [traffic, setTraffic] = useState<TrafficScope>("business");
  const [country, setCountry] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ period, traffic });
      if (country) params.set("country", country);
      try {
        const response = await fetch(`/api/admin/analytics?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(json?.error || "Could not load analytics");
        if (active) setData(json as AnalyticsResponse);
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(err instanceof Error ? err.message : "Could not load analytics");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [period, traffic, country, refreshKey]);

  const countryOptions = useMemo(() => {
    const options = [{ value: "", label: "All countries" }];
    const seen = new Set<string>();
    for (const option of data?.filterOptions.countries ?? []) {
      if (seen.has(option.code)) continue;
      seen.add(option.code);
      options.push({ value: option.code, label: option.name });
    }
    return options;
  }, [data?.filterOptions.countries]);

  const hasAnyActivity =
    data &&
    (data.summary.pageViews > 0 ||
      data.summary.registrations > 0 ||
      data.summary.applicationsSubmitted > 0 ||
      data.recentVisits.length > 0 ||
      data.agentProgress.totalStarted > 0 ||
      data.agentProgress.gateway.opened > 0 ||
      data.agentProgress.cancellations.length > 0);

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Business Analytics</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Live tracking
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Visits, conversion journeys and application performance in one report.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-gray-200/70 bg-gray-100 p-1">
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setPeriod(option.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all ${
                  period === option.id
                    ? "bg-white text-gray-900 shadow-sm"
                    : "text-gray-600 hover:bg-gray-200/50 hover:text-gray-900"
                }`}
                aria-pressed={period === option.id}
              >
                {option.label}
              </button>
            ))}
          </div>
          <Select
            label="Traffic"
            value={traffic}
            onChange={(value) => setTraffic(value as TrafficScope)}
            options={TRAFFIC_OPTIONS.map((option) => ({ value: option.id, label: option.label }))}
          />
          <Select
            label="Country"
            value={country}
            onChange={setCountry}
            options={countryOptions}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
            title="Refresh analytics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span className="sr-only">Refresh</span>
          </Button>
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => setRefreshKey((value) => value + 1)}>
            Try again
          </Button>
        </div>
      ) : null}

      {loading && !data ? (
        <DashboardSkeleton />
      ) : data ? (
        <>
          {/* Scope line */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1.5 font-semibold text-gray-700">
              <Activity className="h-3.5 w-3.5 text-[#C6A96A]" />
              {data.scope.periodLabel} · {data.scope.trafficLabel}
              {data.scope.countryName ? ` · ${data.scope.countryName}` : ""}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" /> Updated {formatRelative(data.updatedAt)}
            </span>
            {data.scope.start ? (
              <span>
                {new Date(data.scope.start).toLocaleDateString("en-US", { month: "short", day: "numeric" })} –{" "}
                {new Date(data.scope.end).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            ) : null}
            {data.scope.comparisonLabel ? <span>Compared with {data.scope.comparisonLabel}</span> : null}
            {loading ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#C6A96A]">
                <Loader2 className="h-3 w-3 animate-spin" /> Refreshing
              </span>
            ) : null}
          </div>

          {!hasAnyActivity ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-white px-4 py-3 text-sm text-gray-500">
              No business activity was recorded for these filters. Try a wider period or a different traffic category.
            </div>
          ) : null}

          {/* KPI cards */}
          <section aria-label="Key metrics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {data.kpis.map((metric) => (
              <KpiCard key={metric.key} metric={metric} />
            ))}
            <Card className="flex min-w-0 flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    Biggest drop-off
                  </p>
                  <p className="mt-2 truncate text-2xl font-black tracking-tight text-gray-900">
                    {data.summary.biggestDropOff
                      ? formatPercent(data.summary.biggestDropOff.percent, 0)
                      : "—"}
                  </p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6F8FB] text-[#0F1B2D]">
                  <TrendingDown className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 truncate text-[11px] text-gray-400" title={data.summary.biggestDropOff?.label}>
                {data.summary.biggestDropOff
                  ? `${data.summary.biggestDropOff.label} · ${formatInt(data.summary.biggestDropOff.count)} lost`
                  : "No funnel data yet"}
              </p>
            </Card>
          </section>

          {/* Trend */}
          <SectionCard
            title="Traffic trend"
            subtitle="Page views, unique visitors and sessions over the selected period"
            icon={<BarChart3 className="h-4 w-4" />}
          >
            <TrendChart points={data.trend.points} granularity={data.trend.granularity} />
          </SectionCard>

          {/* Journeys */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SectionCard
              title="Registration journey"
              subtitle="Tracking starts, completed accounts and verification"
              icon={<UserPlus className="h-4 w-4" />}
            >
              <JourneyCard
                journey={data.journeys.registration}
                accent="bg-[#C6A96A]"
                emptyDetail="No tracked registration starts were recorded in this period. Historical sign-ups created before event tracking may not be included."
              />
            </SectionCard>
            <SectionCard
              title="Application journey"
              subtitle="Applications started in the period, followed to payment"
              icon={<FileCheck2 className="h-4 w-4" />}
            >
              <JourneyCard
                journey={data.journeys.application}
                accent="bg-[#2E8B57]"
                emptyDetail="No applications were started in this period for the selected filters."
              />
            </SectionCard>
          </section>

          {/* Geography */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <SectionCard
              title="Visitor locations"
              subtitle="Countries by page views"
              icon={<Globe2 className="h-4 w-4" />}
              className="lg:col-span-2"
            >
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <CountryList rows={data.countries} />
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    <MapPin className="h-3 w-3" /> Top cities
                  </p>
                  <CityList rows={data.cities} />
                </div>
              </div>
            </SectionCard>
            <SectionCard
              title="Data coverage"
              subtitle="What the report includes and excludes"
              icon={<Database className="h-4 w-4" />}
            >
              <DataQualityCard data={data.dataQuality} />
              <p className="mt-3 text-[11px] leading-relaxed text-gray-400">
                Local development and test visits are excluded from business totals by default. Location relies on
                hosting-provider edge headers (Netlify, Vercel or Cloudflare); older rows recorded before this fix stay
                unknown.
              </p>
            </SectionCard>
          </section>

          {/* Pages and sources */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SectionCard
              title="Top pages"
              subtitle="Most viewed pages in this period"
              icon={<Eye className="h-4 w-4" />}
            >
              <PagesTable rows={data.pages} />
            </SectionCard>
            <SectionCard
              title="Traffic sources"
              subtitle="Where visitors arrive from"
              icon={<ArrowRight className="h-4 w-4" />}
            >
              <SourceList rows={data.sources} />
            </SectionCard>
          </section>

          {/* Technology */}
          <SectionCard
            title="Devices & technology"
            subtitle="How visitors access the site"
            icon={<Laptop className="h-4 w-4" />}
          >
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  <Smartphone className="h-3 w-3" /> Device
                </p>
                <TechList rows={data.devices} label="Device" />
              </div>
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">Browser</p>
                <TechList rows={data.browsers} label="Browser" />
              </div>
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">Operating system</p>
                <TechList rows={data.operatingSystems} label="Operating system" />
              </div>
            </div>
          </SectionCard>

          {/* Agent + insights */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <SectionCard
              title="Agent application funnel"
              subtitle="Drop-off by visa flow and required step"
              icon={<TrendingUp className="h-4 w-4" />}
              className="lg:col-span-2"
            >
              <AgentProgressCard progress={data.agentProgress} />
            </SectionCard>
            <SectionCard
              title="Business insights"
              subtitle="Generated from the selected data"
              icon={<Target className="h-4 w-4" />}
            >
              <InsightList insights={data.insights} />
            </SectionCard>
          </section>

          {/* Recent activity */}
          <SectionCard
            title="Recent visitor activity"
            subtitle="Latest recorded page views, with expandable details"
            icon={<Activity className="h-4 w-4" />}
          >
            <RecentActivity visits={data.recentVisits} />
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
