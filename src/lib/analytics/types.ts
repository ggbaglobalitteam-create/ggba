export type AnalyticsPeriod = "today" | "7d" | "30d" | "90d" | "all";
export type TrafficScope = "business" | "public" | "portal" | "all" | "local";
export type TrendGranularity = "hour" | "day" | "month";

export type Comparison = {
  available: boolean;
  previous: number | null;
  changePercent: number | null;
};

export type KpiFormat = "number" | "percent" | "duration";

export type KpiMetric = {
  key: string;
  label: string;
  value: number | null;
  format: KpiFormat;
  hint: string;
  comparison: Comparison;
};

export type TrendPoint = {
  bucket: string;
  pageViews: number;
  uniqueVisitors: number;
  sessions: number;
};

export type CountryRow = {
  code: string | null;
  name: string;
  flag: string;
  visits: number;
  visitors: number;
  percentage: number;
};

export type CityRow = {
  city: string;
  country: string | null;
  code: string | null;
  flag: string;
  visits: number;
  percentage: number;
};

export type PageRow = {
  path: string;
  label: string;
  visits: number;
  visitors: number;
  percentage: number;
};

export type SourceRow = {
  key: string;
  label: string;
  visits: number;
  percentage: number;
};

export type TechRow = {
  name: string;
  count: number;
  percentage: number;
};

export type JourneyStage = {
  key: string;
  label: string;
  reached: number;
  /** Population this stage is measured against (defaults to the previous stage). */
  applicable: number | null;
  applicableLabel: string | null;
  conversionFromPrevious: number | null;
  dropOffFromPrevious: number | null;
  dropOffCount: number;
  medianSecondsFromPrevious: number | null;
};

export type Journey = {
  key: "registration" | "application";
  title: string;
  description: string;
  population: number;
  completed: number;
  completionRate: number | null;
  stages: JourneyStage[];
  note: string;
  available: boolean;
};

export type AgentStep = {
  index: number;
  label: string;
  reached: number;
  advanced: number;
  inProgress: number;
  stalled: number;
  closed: number;
};

export type AgentCohort = {
  key: string;
  name: string;
  started: number;
  submitted: number;
  completed: number;
  knownConfiguration: boolean;
  completionRate: number | null;
  steps: AgentStep[];
};

export type AgentProgress = {
  abandonmentDays: number;
  totalStarted: number;
  totalSubmitted: number;
  totalCompleted: number;
  gateway: { opened: number; converted: number; stalled: number; inProgress: number };
  blockers: { label: string; count: number }[];
  cancellations: { label: string; count: number }[];
  truncated: boolean;
  cohorts: AgentCohort[];
};

export type Insight = {
  tone: "info" | "positive" | "warning";
  title: string;
  detail: string;
};

export type DataQuality = {
  totalRecorded: number;
  localExcluded: number;
  unknownLocation: number;
  unknownShare: number;
  visitsSince: string | null;
  eventsSince: string | null;
  sessionGapMinutes: number;
  /** Historical events recorded before visitor ids existed. */
  eventsWithoutVisitor: number;
};

export type RecentVisit = {
  id: string;
  path: string;
  pathLabel: string;
  category: "public" | "portal" | "local";
  referrer: string | null;
  source: string;
  sourceLabel: string;
  ip: string | null;
  country: string | null;
  countryCode: string | null;
  locationLabel: string;
  flag: string;
  city: string | null;
  region: string | null;
  device: string | null;
  browser: string | null;
  os: string | null;
  createdAt: string;
};

export type AnalyticsResponse = {
  scope: {
    period: AnalyticsPeriod;
    periodLabel: string;
    start: string | null;
    end: string;
    traffic: TrafficScope;
    trafficLabel: string;
    countryCode: string | null;
    countryName: string | null;
    comparisonLabel: string | null;
  };
  summary: {
    pageViews: number;
    uniqueVisitors: number;
    sessions: number;
    registrations: number;
    applicationsSubmitted: number;
    conversionRate: number | null;
    avgSessionSeconds: number | null;
    biggestDropOff: {
      stageKey: string;
      label: string;
      count: number;
      percent: number;
    } | null;
  };
  kpis: KpiMetric[];
  trend: {
    granularity: TrendGranularity;
    points: TrendPoint[];
  };
  countries: CountryRow[];
  cities: CityRow[];
  pages: PageRow[];
  sources: SourceRow[];
  devices: TechRow[];
  browsers: TechRow[];
  operatingSystems: TechRow[];
  journeys: {
    registration: Journey;
    application: Journey;
  };
  agentProgress: AgentProgress;
  insights: Insight[];
  dataQuality: DataQuality;
  recentVisits: RecentVisit[];
  filterOptions: {
    countries: Array<{ code: string; name: string }>;
  };
  updatedAt: string;
};
