"use client";

import { useState } from "react";
import useSWR from "swr";
import {
  TrendingUp,
  Eye,
  Users,
  Clock,
  MousePointerClick,
  Target,
  Hash,
  Gauge,
  BarChart3,
  Globe,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Sparkles,
  Search,
  Image as ImageIcon,
  FileText,
  BookOpen,
  X,
  Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { fetcher, fmtNum, fmtDate, getImageThumbnailUrl } from "@/lib/client";
import { TrendChart, PositionChart, Donut } from "../charts";
import { EmptyState, Pagination } from "../bits";

const RANGES = [
  { v: "7", l: "7 Days" },
  { v: "30", l: "30 Days" },
  { v: "90", l: "90 Days" },
  { v: "180", l: "6 Months" },
  { v: "365", l: "1 Year" },
];

export default function AnalyticsView({ initialTab, initialIndexType, navigate }) {
  const [range, setRange] = useState("30");
  const [tab, setTab] = useState(initialTab || "overview");
  const [indexSearch, setIndexSearch] = useState("");
  const [indexFilter, setIndexFilter] = useState("all");
  const [indexType, setIndexType] = useState(initialIndexType || "blogs"); // "blogs" | "kb"
  const [indexPage, setIndexPage] = useState(1);
  const [indexLimit, setIndexLimit] = useState(25);
  const [monitorSearch, setMonitorSearch] = useState("");
  const [monitorType, setMonitorType] = useState("all");
  const [monitorSource, setMonitorSource] = useState("all");
  const [monitorPage, setMonitorPage] = useState(1);
  const [monitorLimit, setMonitorLimit] = useState(25);
  const { data, error } = useSWR("/api/analytics?range=" + range, fetcher);
  const { data: indexData, isLoading: indexLoading } = useSWR(
    tab === "indexing" ? `/api/indexing?type=${indexType}` : null,
    fetcher,
  );
  const { data: monitorData, isLoading: monitorLoading } = useSWR(
    tab === "monitor" ? `/api/page-monitor?range=${range}` : null,
    fetcher,
  );

  if (error || data?.error)
    return (
      <EmptyState
        icon={BarChart3}
        title="Something went wrong"
        description={data?.error || "Unable to load analytics."}
        onRetry={() => location.reload()}
      />
    );
  if (!data || !data.totals)
    return (
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    );

  const t = data.totals || {},
    d = data.deltas || {};
  const cards = [
    {
      label: "Organic Traffic",
      value: fmtNum(t.organic),
      delta: d.organic,
      icon: TrendingUp,
      color: "text-violet-600",
    },
    {
      label: "Page Views",
      value: fmtNum(t.views),
      delta: d.views,
      icon: Eye,
      color: "text-sky-600",
    },
    {
      label: "Unique Visitors",
      value: fmtNum(t.unique),
      delta: d.views,
      icon: Users,
      color: "text-indigo-600",
    },
    {
      label: "Avg Engagement",
      value: Math.round(t.engagement / 60) + "m",
      delta: d.engagement,
      icon: Clock,
      color: "text-emerald-600",
    },
    {
      label: "Conversions",
      value: fmtNum(t.conversions),
      delta: d.conversions,
      icon: Target,
      color: "text-amber-600",
    },
    {
      label: "CTR",
      value: data.ctr + "%",
      delta: d.ctr,
      icon: MousePointerClick,
      color: "text-rose-600",
    },
    {
      label: "Impressions",
      value: fmtNum(t.impressions),
      delta: d.impressions,
      icon: Hash,
      color: "text-fuchsia-600",
    },
    {
      label: "Avg Position",
      value: t.avgPosition,
      delta: d.avgPosition,
      icon: Gauge,
      color: "text-teal-600",
      invert: true,
    },
  ];

  return (
    <div className="space-y-4 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">
            {tab === "indexing"
              ? indexType === "kb"
                ? "Knowledge Base Indexing"
                : "Blogs Google Indexing"
              : tab === "monitor"
                ? "All Pages Monitor (GA4 + GSC + Clarity)"
                : "Analytics"}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {tab === "indexing"
              ? indexType === "kb"
                ? "Live crawl and indexation status of Knowledge Base guides via Google Search Console."
                : "Live crawl and indexation status of published blogs via Google Search Console."
              : tab === "monitor"
                ? `Unified page-level monitoring across Google Analytics 4, Google Search Console, and Microsoft Clarity (${range} days).`
                : `Content performance across the last ${range} days.`}
          </p>
        </div>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="h-9">
            <TabsTrigger value="overview" className="text-xs px-3">
              Overview
            </TabsTrigger>
            <TabsTrigger value="traffic" className="text-xs px-3">
              Traffic
            </TabsTrigger>
            <TabsTrigger value="search" className="text-xs px-3">
              Search
            </TabsTrigger>
            <TabsTrigger
              value="indexing"
              className="text-xs px-3 flex items-center gap-1.5"
            >
              <Globe className="h-3.5 w-3.5 text-violet-500" />
              Google Indexing
            </TabsTrigger>
            <TabsTrigger
              value="monitor"
              className="text-xs px-3 flex items-center gap-1.5"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-500" />
              Page Monitor
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {tab !== "indexing" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground font-medium">
            Date range
          </span>
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger className="w-[130px] h-8 bg-muted/40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => (
                <SelectItem key={r.v} value={r.v}>
                  {r.l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {tab !== "indexing" && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          {cards.map((c) => (
            <Card key={c.label} className="card-hover">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <c.icon className={"h-4 w-4 " + c.color} />
                  <span
                    className={
                      "text-[11px] font-bold " +
                      ((c.invert ? c.delta < 0 : c.delta >= 0)
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400")
                    }
                  >
                    {c.delta >= 0 ? "+" : ""}
                    {c.delta}%
                  </span>
                </div>
                <p className="text-xl font-bold tabular-nums mt-2">{c.value}</p>
                <p className="text-[11.5px] text-muted-foreground">{c.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {(tab === "overview" || tab === "traffic") && (
        <>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-[15px]">Traffic over time</CardTitle>
            </CardHeader>
            <CardContent>
              <TrendChart
                data={data.series}
                height={280}
                series={[
                  { key: "organic", label: "Organic", color: "#7c3aed" },
                  { key: "views", label: "Page views", color: "#0ea5e9" },
                  {
                    key: "conversions",
                    label: "Conversions",
                    color: "#f59e0b",
                  },
                ]}
              />
            </CardContent>
          </Card>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="card-hover">
              <CardHeader className="pb-2">
                <CardTitle className="text-[15px]">Traffic by device</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center gap-6">
                <Donut
                  size={130}
                  thickness={15}
                  data={data.devices.map((dv, i) => ({
                    name: dv.name,
                    value: dv.value,
                    color: ["#7c3aed", "#10b981", "#f59e0b"][i],
                  }))}
                  center={fmtNum(t.organic)}
                  sub="organic"
                />
                <div className="space-y-2 flex-1">
                  {data.devices.map((dv, i) => (
                    <div
                      key={dv.name}
                      className="flex items-center gap-2 text-[12.5px]"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{
                          background: ["#7c3aed", "#10b981", "#f59e0b"][i],
                        }}
                      />
                      <span className="flex-1">{dv.name}</span>
                      <span className="font-semibold tabular-nums">
                        {dv.pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card className="card-hover">
              <CardHeader className="pb-2">
                <CardTitle className="text-[15px]">
                  Traffic by country
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.countries.map((c, i) => (
                  <div key={c.name || i}>
                    <div className="flex items-center justify-between text-[12.5px] mb-1">
                      <span>{c.name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {fmtNum(c.value)} · {c.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-violet-500"
                        style={{ width: c.pct * 2.8 + "%" }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {(tab === "overview" || tab === "search") && (
        <>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-[15px]">
                Average keyword position
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Lower is better — positions are improving steadily
              </p>
            </CardHeader>
            <CardContent>
              <PositionChart data={data.series} height={230} />
            </CardContent>
          </Card>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="card-hover overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-[15px]">Top landing pages</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-y border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                      <th className="text-left font-semibold px-4 py-2">
                        Page
                      </th>
                      <th className="text-right font-semibold px-3 py-2">
                        Views
                      </th>
                      <th className="text-right font-semibold px-3 py-2">
                        Organic
                      </th>
                      <th className="text-right font-semibold px-4 py-2">
                        CTR
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topPages.map((p, i) => (
                      <tr
                        key={p.id || p.slug || p.title || i}
                        className="border-b border-border/60 last:border-0"
                      >
                        <td className="px-4 py-2.5 font-medium truncate max-w-[280px]">
                          {p.title}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {fmtNum(p.views)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                          {fmtNum(p.organic)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {p.ctr}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
            <Card className="card-hover overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-[15px]">Top keywords</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-y border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                      <th className="text-left font-semibold px-4 py-2">
                        Keyword
                      </th>
                      <th className="text-right font-semibold px-3 py-2">
                        Position
                      </th>
                      <th className="text-right font-semibold px-3 py-2">
                        Volume
                      </th>
                      <th className="text-right font-semibold px-4 py-2">
                        Clicks
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topKeywords.map((k, i) => (
                      <tr
                        key={k.keyword || i}
                        className="border-b border-border/60 last:border-0"
                      >
                        <td className="px-4 py-2.5 font-medium truncate max-w-[220px]">
                          {k.keyword}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold">
                          #{k.position}{" "}
                          <span
                            className={
                              "text-[10px] font-semibold " +
                              (k.position <= k.previousPosition
                                ? "text-emerald-600"
                                : "text-rose-600")
                            }
                          >
                            {k.position <= k.previousPosition ? "▲" : "▼"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                          {fmtNum(k.volume)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {fmtNum(k.clicks)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Google Indexing Tab */}
      {tab === "indexing" && (
        <div className="space-y-4">
          {/* Sub-toggle: Blogs vs Knowledge Base Indexing */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex p-1 bg-muted/70 rounded-lg border border-border/50">
              <button
                type="button"
                onClick={() => {
                  setIndexType("blogs");
                  setIndexSearch("");
                  setIndexFilter("all");
                  setIndexPage(1);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  indexType === "blogs"
                    ? "bg-background text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Blogs Indexing
              </button>
              <button
                type="button"
                onClick={() => {
                  setIndexType("kb");
                  setIndexSearch("");
                  setIndexFilter("all");
                  setIndexPage(1);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  indexType === "kb"
                    ? "bg-background text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Knowledge Base Indexing
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              {indexType === "kb"
                ? "Monitoring guides under /knowledge-base/*"
                : "Monitoring posts under /blogs/*"}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card className="card-hover border-emerald-500/30 bg-emerald-50/30 dark:bg-emerald-950/20">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Google Indexed
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="text-2xl font-bold tabular-nums mt-1 text-emerald-800 dark:text-emerald-200">
                  {indexLoading
                    ? "…"
                    : `${indexData?.summary?.indexed || 0} / ${indexData?.summary?.total || 0}`}
                </p>
                <p className="text-[11.5px] text-muted-foreground mt-0.5">
                  {indexLoading
                    ? "Checking Google Search Console…"
                    : `${indexData?.summary?.rate || 0}% of published ${indexType === "kb" ? "guides" : "blogs"} are indexed`}
                </p>
              </CardContent>
            </Card>

            <Card className="card-hover border-amber-500/30 bg-amber-50/30 dark:bg-amber-950/20">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Pending Crawl
                  </span>
                  <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                <p className="text-2xl font-bold tabular-nums mt-1 text-amber-800 dark:text-amber-200">
                  {indexLoading ? "…" : indexData?.summary?.pending || 0}
                </p>
                <p className="text-[11.5px] text-muted-foreground mt-0.5">
                  Awaiting Google bot discovery & index
                </p>
              </CardContent>
            </Card>

            <Card className="card-hover">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Search Console Property
                  </span>
                  <Globe className="h-4 w-4 text-violet-500" />
                </div>
                <p className="text-sm font-semibold truncate mt-2 font-mono">
                  {indexData?.summary?.siteUrl || "Connected via GSC"}
                </p>
                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" /> API Connected
                  (Service Account)
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="card-hover overflow-hidden">
            <CardHeader className="p-4 pb-3 border-b border-border/60">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div>
                  <CardTitle className="text-[15px]">
                    {indexType === "kb"
                      ? "Published Knowledge Base Guides Index Status"
                      : "Published Blogs Index Status"}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Verified via Google Search Console API (90d)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder={
                        indexType === "kb" ? "Search guides…" : "Search blogs…"
                      }
                      value={indexSearch}
                      onChange={(e) => {
                        setIndexSearch(e.target.value);
                        setIndexPage(1);
                      }}
                      className="pl-8 h-8 text-xs bg-muted/40"
                    />
                    {indexSearch && (
                      <button
                        onClick={() => {
                          setIndexSearch("");
                          setIndexPage(1);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <Select
                    value={indexFilter}
                    onValueChange={(val) => {
                      setIndexFilter(val);
                      setIndexPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[150px] h-8 text-xs bg-muted/40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="indexed">
                        Indexed ({indexData?.summary?.indexed || 0})
                      </SelectItem>
                      <SelectItem value="pending">
                        Pending ({indexData?.summary?.pending || 0})
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  {(indexSearch || indexFilter !== "all") && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      onClick={() => {
                        setIndexSearch("");
                        setIndexFilter("all");
                        setIndexPage(1);
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {indexLoading ? (
                <div className="p-4 space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-md" />
                  ))}
                </div>
              ) : (indexData?.items || []).length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No published {indexType === "kb" ? "guides" : "blogs"} found.
                  Publish {indexType === "kb" ? "guides" : "blogs"} to see their
                  Google indexing status.
                </div>
              ) : (
                (() => {
                  const filtered = (indexData?.items || []).filter((item) => {
                    if (indexFilter === "indexed" && !item.isIndexed)
                      return false;
                    if (indexFilter === "pending" && item.isIndexed)
                      return false;
                    if (indexSearch.trim()) {
                      const q = indexSearch.toLowerCase();
                      return (
                        item.title?.toLowerCase().includes(q) ||
                        item.slug?.toLowerCase().includes(q) ||
                        item.categoryName?.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="p-8 text-center text-sm text-muted-foreground">
                        No {indexType === "kb" ? "guides" : "blogs"} match your
                        filter criteria.
                      </div>
                    );
                  }

                  const total = filtered.length;
                  const pages = Math.ceil(total / indexLimit) || 1;
                  const validPage = Math.min(Math.max(1, indexPage), pages);
                  const paginated = filtered.slice(
                    (validPage - 1) * indexLimit,
                    validPage * indexLimit,
                  );

                  return (
                    <div>
                      <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/60 bg-muted/30 text-muted-foreground">
                            <th className="text-left font-semibold px-4 py-2.5">
                              {indexType === "kb" ? "Guide / Document" : "Blog"}
                            </th>
                            <th className="text-left font-semibold px-3 py-2.5">
                              Published
                            </th>
                            <th className="text-left font-semibold px-3 py-2.5">
                              Index Status
                            </th>
                            <th className="text-right font-semibold px-3 py-2.5">
                              Impressions
                            </th>
                            <th className="text-right font-semibold px-3 py-2.5">
                              Clicks
                            </th>
                            <th className="text-right font-semibold px-4 py-2.5">
                              Avg Position
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {paginated.map((item, i) => (
                            <tr
                              key={item.id || item.slug || i}
                              className="hover:bg-accent/40 transition-colors"
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  {item.featuredImage ? (
                                    <img
                                      src={getImageThumbnailUrl(
                                        item.featuredImage,
                                        128,
                                        128,
                                      )}
                                      alt={item.title}
                                      className="w-10 h-10 rounded-lg object-cover border border-border shrink-0 shadow-xs"
                                      loading="lazy"
                                      decoding="async"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center border border-border shrink-0 text-muted-foreground">
                                      {indexType === "kb" ? (
                                        <BookOpen className="h-4 w-4" />
                                      ) : (
                                        <ImageIcon className="h-4 w-4" />
                                      )}
                                    </div>
                                  )}
                                  <div className="min-w-0 max-w-[260px] sm:max-w-[340px]">
                                    <p
                                      onClick={() =>
                                        navigate?.(
                                          indexType === "kb"
                                            ? "kb-detail"
                                            : "blog",
                                          { id: item.id },
                                        )
                                      }
                                      className="font-medium text-[13px] truncate text-foreground hover:text-primary transition-colors cursor-pointer"
                                      title={item.title}
                                    >
                                      {item.title}
                                    </p>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      <p className="text-[11px] text-muted-foreground truncate font-mono">
                                        {indexType === "kb"
                                          ? `/knowledge-base/${item.categorySlug || "getting-started"}/${item.slug}`
                                          : `/blogs/${item.slug}`}
                                      </p>
                                      {item.fullUrl && (
                                        <a
                                          href={item.fullUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-muted-foreground hover:text-primary shrink-0 transition-colors"
                                          title="Open live page on Vinimay"
                                        >
                                          <ExternalLink className="h-3 w-3" />
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">
                                {fmtDate(item.publishedAt)}
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                {item.isIndexed ? (
                                  <Badge
                                    variant="outline"
                                    className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 gap-1 font-medium text-[11px]"
                                  >
                                    <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                    Indexed
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 gap-1 font-medium text-[11px]"
                                  >
                                    <AlertCircle className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                    Pending Crawl
                                  </Badge>
                                )}
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums font-semibold">
                                {item.impressions > 0
                                  ? fmtNum(item.impressions)
                                  : "—"}
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                {item.clicks > 0 ? fmtNum(item.clicks) : "—"}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums font-medium">
                                {item.position > 0 ? `#${item.position}` : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {total > 0 && (
                      <div className="p-3 border-t border-border/60 bg-muted/10">
                        <Pagination
                          page={validPage}
                          pages={pages}
                          total={total}
                          limit={indexLimit}
                          onPage={setIndexPage}
                          onLimitChange={(newLimit) => {
                            setIndexLimit(newLimit);
                            setIndexPage(1);
                          }}
                          pageSizeOptions={[10, 25, 50, 100]}
                          itemName={indexType === "kb" ? "guides" : "blogs"}
                        />
                      </div>
                    )}
                  </div>
                );
              })()
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Page Monitor Tab (GA4 + GSC + Clarity) */}
      {tab === "monitor" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Card className="border-border/70">
              <CardContent className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-0 text-[10px] font-semibold">
                      GA4
                    </Badge>
                    <span className="text-xs font-semibold">Google Analytics 4</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">
                    Views, Active Users, Engagement Time &amp; Lead Conversions
                  </p>
                  <p className="text-[11px] font-medium mt-1">
                    {monitorData?.sources?.ga4?.connected ? (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        ● Connected ({fmtNum(monitorData?.sources?.ga4?.pagesCount || 0)} pages)
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Connecting...</span>
                    )}
                  </p>
                </div>
                <TrendingUp className="h-5 w-5 text-amber-500 shrink-0" />
              </CardContent>
            </Card>

            <Card className="border-border/70">
              <CardContent className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-0 text-[10px] font-semibold">
                      GSC
                    </Badge>
                    <span className="text-xs font-semibold">Google Search Console</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">
                    Search Clicks, Impressions, CTR% &amp; Avg Ranking Position
                  </p>
                  <p className="text-[11px] font-medium mt-1">
                    {monitorData?.sources?.gsc?.connected ? (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        ● Connected ({fmtNum(monitorData?.sources?.gsc?.pagesCount || 0)} pages)
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Connecting...</span>
                    )}
                  </p>
                </div>
                <Search className="h-5 w-5 text-blue-500 shrink-0" />
              </CardContent>
            </Card>

            <Card className="border-border/70">
              <CardContent className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-0 text-[10px] font-semibold">
                      Clarity
                    </Badge>
                    <span className="text-xs font-semibold">Microsoft Clarity</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">
                    Rage Clicks, Dead Clicks, Heatmaps &amp; Session Recordings
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    {monitorData?.sources?.clarity?.connected ? (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        ● API Connected (Dead: {fmtNum(monitorData?.sources?.clarity?.totals?.deadClicks || 0)}, Rage: {fmtNum(monitorData?.sources?.clarity?.totals?.rageClicks || 0)})
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-purple-600 dark:text-purple-400">
                        ● Direct Link Mode (Add CLARITY_API_TOKEN for inline UX counts)
                      </span>
                    )}
                  </div>
                </div>
                {monitorData?.sources?.clarity?.dashboardUrl && (
                  <a
                    href={monitorData.sources.clarity.dashboardUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-purple-600 dark:text-purple-400 hover:underline font-medium shrink-0 inline-flex items-center gap-1"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="border-border/80">
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/50">
              <div>
                <CardTitle className="text-sm font-semibold">
                  All Pages Performance ({fmtNum(monitorData?.summary?.totalPages || 0)} pages)
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Every column clearly shows its data provider badge: [GA4], [GSC], or [Clarity].
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    value={monitorSearch}
                    onChange={(e) => {
                      setMonitorSearch(e.target.value);
                      setMonitorPage(1);
                    }}
                    placeholder="Filter by page path..."
                    className="h-8 pl-8 pr-7 text-xs bg-muted/30"
                  />
                  {monitorSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setMonitorSearch("");
                        setMonitorPage(1);
                      }}
                      className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <Select
                  value={monitorType}
                  onValueChange={(v) => {
                    setMonitorType(v);
                    setMonitorPage(1);
                  }}
                >
                  <SelectTrigger className="w-[140px] h-8 text-xs bg-muted/30">
                    <SelectValue placeholder="Page Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="Landing">Landing</SelectItem>
                    <SelectItem value="Blog">Blogs</SelectItem>
                    <SelectItem value="Knowledge Base">Knowledge Base</SelectItem>
                    <SelectItem value="Feature">Features</SelectItem>
                    <SelectItem value="Industry">Industries</SelectItem>
                    <SelectItem value="App / Other">App / Other</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={monitorSource}
                  onValueChange={(v) => {
                    setMonitorSource(v);
                    setMonitorPage(1);
                  }}
                >
                  <SelectTrigger className="w-[130px] h-8 text-xs bg-muted/30">
                    <SelectValue placeholder="Source" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Sources</SelectItem>
                    <SelectItem value="GA4">Has GA4</SelectItem>
                    <SelectItem value="GSC">Has GSC</SelectItem>
                    <SelectItem value="BOTH">Both GA4 &amp; GSC</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {monitorLoading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-11 w-full rounded-lg" />
                  ))}
                </div>
              ) : (() => {
                const rawPages = monitorData?.pages || [];
                const filtered = rawPages.filter((p) => {
                  const q = monitorSearch.trim().toLowerCase();
                  if (q && !p.path.toLowerCase().includes(q)) return false;
                  if (monitorType !== "all" && p.type !== monitorType) return false;
                  if (monitorSource === "GA4" && !p.ga4) return false;
                  if (monitorSource === "GSC" && !p.gsc) return false;
                  if (monitorSource === "BOTH" && (!p.ga4 || !p.gsc)) return false;
                  return true;
                });

                const total = filtered.length;
                const totalPagesCount = Math.max(1, Math.ceil(total / monitorLimit));
                const validPage = Math.min(monitorPage, totalPagesCount);
                const slice = filtered.slice(
                  (validPage - 1) * monitorLimit,
                  validPage * monitorLimit,
                );

                if (total === 0) {
                  return (
                    <div className="p-8">
                      <EmptyState
                        icon={Activity}
                        title="No matching pages found"
                        description="Try clearing your search or changing the page type filter."
                      />
                    </div>
                  );
                }

                return (
                  <div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/40 border-b border-border/60 text-muted-foreground">
                          <tr>
                            <th className="text-left font-semibold px-4 py-2.5">Page Path &amp; Type</th>
                            <th className="text-right font-semibold px-3 py-2.5">
                              Views / Users{" "}
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[9px]">
                                GA4
                              </span>
                            </th>
                            <th className="text-right font-semibold px-3 py-2.5">
                              Avg Time / Leads{" "}
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[9px]">
                                GA4
                              </span>
                            </th>
                            <th className="text-right font-semibold px-3 py-2.5">
                              Clicks / Impr{" "}
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-[9px]">
                                GSC
                              </span>
                            </th>
                            <th className="text-right font-semibold px-3 py-2.5">
                              CTR / Pos{" "}
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-[9px]">
                                GSC
                              </span>
                            </th>
                            <th className="text-center font-semibold px-3 py-2.5">
                              UX / Heatmap{" "}
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 text-[9px]">
                                Clarity
                              </span>
                            </th>
                            <th className="text-left font-semibold px-4 py-2.5">Active Sources</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {slice.map((item) => (
                            <tr key={item.path} className="hover:bg-muted/20 transition-colors">
                              <td className="px-4 py-2.5 max-w-[300px]">
                                <a
                                  href={item.fullUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-[11px] font-medium text-primary hover:underline truncate block"
                                  title={item.fullUrl}
                                >
                                  {item.path}
                                </a>
                                <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                  {item.type}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {item.ga4 ? (
                                  <div>
                                    <div className="font-semibold">{fmtNum(item.ga4.views)}</div>
                                    <div className="text-[10px] text-muted-foreground">
                                      {fmtNum(item.ga4.users)} users
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {item.ga4 ? (
                                  <div>
                                    <div className="font-medium">
                                      {item.ga4.avgEngagementSec >= 60
                                        ? `${Math.round(item.ga4.avgEngagementSec / 60)}m`
                                        : `${item.ga4.avgEngagementSec}s`}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">
                                      {item.ga4.conversions > 0 ? (
                                        <span className="text-emerald-600 font-semibold">
                                          {item.ga4.conversions} leads
                                        </span>
                                      ) : (
                                        `${fmtNum(item.ga4.events)} ev`
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {item.gsc ? (
                                  <div>
                                    <div className="font-semibold text-blue-600 dark:text-blue-400">
                                      {fmtNum(item.gsc.clicks)}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">
                                      {fmtNum(item.gsc.impressions)} impr
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {item.gsc ? (
                                  <div>
                                    <div className="font-medium">{item.gsc.ctr}%</div>
                                    <div className="text-[10px] text-muted-foreground">
                                      #{item.gsc.position}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {item.clarity ? (
                                  <div className="text-[10px] space-y-0.5">
                                    <div>
                                      Rage: <strong>{item.clarity.rageClicks}</strong> • Dead:{" "}
                                      <strong>{item.clarity.deadClicks}</strong>
                                    </div>
                                    <a
                                      href={monitorData?.sources?.clarity?.dashboardUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-purple-600 dark:text-purple-400 hover:underline inline-flex items-center gap-0.5"
                                    >
                                      Replay <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                  </div>
                                ) : (
                                  <a
                                    href={monitorData?.sources?.clarity?.dashboardUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 text-[10px] font-medium"
                                  >
                                    Heatmap <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                )}
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="flex flex-wrap gap-1">
                                  {item.ga4 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-semibold">
                                      GA4
                                    </span>
                                  )}
                                  {item.gsc && (
                                    <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-[10px] font-semibold">
                                      GSC
                                    </span>
                                  )}
                                  {item.clarity && (
                                    <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 text-[10px] font-semibold">
                                      Clarity
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {total > 0 && (
                      <div className="p-3 border-t border-border/60 bg-muted/10">
                        <Pagination
                          page={validPage}
                          pages={totalPagesCount}
                          total={total}
                          limit={monitorLimit}
                          onPage={setMonitorPage}
                          onLimitChange={(newLimit) => {
                            setMonitorLimit(newLimit);
                            setMonitorPage(1);
                          }}
                          pageSizeOptions={[10, 25, 50, 100]}
                          itemName="pages"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
