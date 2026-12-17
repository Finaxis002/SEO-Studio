import fs from "fs/promises";
import path from "path";
import { google } from "googleapis";

function dateString(date) {
  return date.toISOString().slice(0, 10);
}

function rangeDates(days, offset = 0) {
  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 2 - offset);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { startDate: dateString(start), endDate: dateString(end) };
}

async function authClient() {
  const configured = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!configured)
    throw new Error(
      "Google APIs are not configured. Set GOOGLE_SERVICE_ACCOUNT_JSON.",
    );
  const filename = path.isAbsolute(configured)
    ? configured
    : path.join(process.cwd(), configured);
  let credentials;
  try {
    credentials = JSON.parse(await fs.readFile(filename, "utf8"));
  } catch (error) {
    throw new Error(
      "Unable to read GOOGLE_SERVICE_ACCOUNT_JSON: " + error.message,
    );
  }
  if (!credentials.client_email || !credentials.private_key)
    throw new Error("Google service-account JSON is invalid");
  return new google.auth.GoogleAuth({
    credentials,
    scopes: [
      "https://www.googleapis.com/auth/analytics.readonly",
      "https://www.googleapis.com/auth/webmasters.readonly",
    ],
  });
}

function number(value) {
  return Number(value || 0);
}

async function gaReport(analytics, property, dates, hostname) {
  const organicFilter = {
    filter: {
      fieldName: "sessionDefaultChannelGroup",
      stringFilter: { matchType: "EXACT", value: "Organic Search" },
    },
  };
  const dimensionFilter = hostname
    ? {
        andGroup: {
          expressions: [
            organicFilter,
            {
              filter: {
                fieldName: "hostName",
                stringFilter: { matchType: "EXACT", value: hostname },
              },
            },
          ],
        },
      }
    : organicFilter;

  const response = await analytics.properties.runReport({
    property: "properties/" + property,
    requestBody: {
      dateRanges: [dates],
      dimensions: [{ name: "date" }],
      metrics: [
        { name: "activeUsers" },
        { name: "screenPageViews" },
        { name: "userEngagementDuration" },
        { name: "conversions" },
        { name: "totalUsers" },
      ],
      dimensionFilter,
      orderBys: [{ dimension: { dimensionName: "date" } }],
    },
  });
  return (response.data.rows || []).map((row) => {
    const rawDate = row.dimensionValues?.[0]?.value || "";
    const formattedDate =
      rawDate.length === 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : rawDate;
    return {
      date: formattedDate,
      organic: number(row.metricValues?.[0]?.value),
      views: number(row.metricValues?.[1]?.value),
      engagement: number(row.metricValues?.[2]?.value),
      conversions: number(row.metricValues?.[3]?.value),
      unique: number(row.metricValues?.[4]?.value),
    };
  });
}

async function gscQuery(search, siteUrl, dates, dimensions, rowLimit = 25000) {
  const response = await search.searchanalytics.query({
    siteUrl,
    requestBody: { ...dates, dimensions, rowLimit, dataState: "final" },
  });
  return response.data.rows || [];
}

function gscDateRows(rows) {
  return rows.map((row) => ({
    date: row.keys?.[0],
    clicks: number(row.clicks),
    impressions: number(row.impressions),
    ctr: Number(row.ctr || 0),
    position: Number(row.position || 0),
  }));
}

function totals(rows) {
  return {
    organic: rows.reduce((sum, row) => sum + row.organic, 0),
    views: rows.reduce((sum, row) => sum + row.views, 0),
    unique: rows.reduce((sum, row) => sum + (row.unique || 0), 0),
    engagement: rows.length
      ? Math.round(
          rows.reduce((sum, row) => sum + row.engagement, 0) / rows.length,
        )
      : 0,
    conversions: rows.reduce((sum, row) => sum + row.conversions, 0),
    impressions: rows.reduce((sum, row) => sum + row.impressions, 0),
    clicks: rows.reduce((sum, row) => sum + row.clicks, 0),
    avgPosition: rows.length
      ? Number(
          (
            rows.reduce((sum, row) => sum + row.position, 0) /
            (rows.filter((row) => row.position).length || 1)
          ).toFixed(1),
        )
      : 0,
  };
}

function pct(current, previous) {
  return previous
    ? Number((((current - previous) / previous) * 100).toFixed(1))
    : current
      ? 100
      : 0;
}

async function gaPageReport(analytics, property, dates, hostname) {
  try {
    const requestBody = {
      dateRanges: [dates],
      dimensions: [{ name: "pagePath" }],
      metrics: [{ name: "screenPageViews" }],
      orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
      limit: 1000,
    };
    if (hostname) {
      requestBody.dimensionFilter = {
        filter: {
          fieldName: "hostName",
          stringFilter: { matchType: "EXACT", value: hostname },
        },
      };
    }
    const response = await analytics.properties.runReport({
      property: "properties/" + property,
      requestBody,
    });
    return (response.data.rows || []).map((row) => ({
      path: row.dimensionValues?.[0]?.value || "",
      views: number(row.metricValues?.[0]?.value),
    }));
  } catch (error) {
    return [];
  }
}

const gaCache = new Map();
const gaInFlight = new Map();
const GA_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

let gscKeywordsCache = null;
let gscKeywordsCacheTime = 0;

let indexingCacheMap = new Map();


export async function getGoogleAnalytics(days) {
  const cacheKey = `ga_${days}`;
  const cached = gaCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < GA_CACHE_TTL) {
    return cached.data;
  }

  const inFlight = gaInFlight.get(cacheKey);
  if (inFlight) return inFlight;

  const request = fetchGoogleAnalytics(days)
    .then((data) => {
      gaCache.set(cacheKey, { timestamp: Date.now(), data });
      return data;
    })
    .finally(() => gaInFlight.delete(cacheKey));
  gaInFlight.set(cacheKey, request);
  return request;
}

async function fetchGoogleAnalytics(days) {
  const property = process.env.GA4_PROPERTY_ID?.trim();
  const siteUrl = process.env.GSC_SITE_URL?.trim();
  if (!property || !siteUrl)
    throw new Error(
      "Set GA4_PROPERTY_ID and GSC_SITE_URL before using Google analytics",
    );
  const auth = await authClient();
  const ga = google.analyticsdata({ version: "v1beta", auth });
  const search = google.searchconsole({ version: "v1", auth });
  let targetHostname = "";
  try {
    targetHostname = new URL(siteUrl).hostname;
  } catch {
    targetHostname = "";
  }
  const currentDates = rangeDates(days);
  const previousDates = rangeDates(days, days);
  const [
    gaCurrent,
    gaPrevious,
    gscCurrent,
    gscPrevious,
    queryRows,
    pageRows,
    deviceRows,
    countryRows,
    gaPages,
  ] = await Promise.all([
    gaReport(ga, property, currentDates, targetHostname),
    gaReport(ga, property, previousDates, targetHostname),
    gscDateRows(await gscQuery(search, siteUrl, currentDates, ["date"])),
    gscDateRows(await gscQuery(search, siteUrl, previousDates, ["date"])),
    gscQuery(search, siteUrl, currentDates, ["query"], 8),
    gscQuery(search, siteUrl, currentDates, ["page"], 8),
    gscQuery(search, siteUrl, currentDates, ["device"], 10),
    gscQuery(search, siteUrl, currentDates, ["country"], 10),
    gaPageReport(ga, property, currentDates, targetHostname),
  ]);
  const gaByDate = new Map(gaCurrent.map((row) => [row.date, row]));
  const gaPrevByDate = new Map(gaPrevious.map((row) => [row.date, row]));
  const gscByDate = new Map(gscCurrent.map((row) => [row.date, row]));
  const gscPrevByDate = new Map(gscPrevious.map((row) => [row.date, row]));

  const buildSeries = (startDate, endDate, gaMap, gscMap) => {
    const list = [];
    const curr = new Date(startDate + "T00:00:00Z");
    const end = new Date(endDate + "T00:00:00Z");
    while (curr <= end) {
      const dStr = curr.toISOString().slice(0, 10);
      const ga = gaMap.get(dStr) || {};
      const gsc = gscMap.get(dStr) || {};
      list.push({
        date: dStr,
        organic: number(ga.organic),
        views: number(ga.views),
        engagement: number(ga.engagement),
        conversions: number(ga.conversions),
        unique: number(ga.unique),
        clicks: number(gsc.clicks),
        impressions: number(gsc.impressions),
        position: number(gsc.position),
      });
      curr.setUTCDate(curr.getUTCDate() + 1);
    }
    return list;
  };

  const current = buildSeries(
    currentDates.startDate,
    currentDates.endDate,
    gaByDate,
    gscByDate,
  );
  const previous = buildSeries(
    previousDates.startDate,
    previousDates.endDate,
    gaPrevByDate,
    gscPrevByDate,
  );
  const currentTotals = totals(current);
  const previousTotals = totals(previous);
  const deviceTotal = deviceRows.reduce(
    (sum, row) => sum + number(row.clicks),
    0,
  );
  const countryTotal = countryRows.reduce(
    (sum, row) => sum + number(row.clicks),
    0,
  );
  return {
    source: "google",
    range: days,
    series: current,
    totals: currentTotals,
    deltas: {
      organic: pct(currentTotals.organic, previousTotals.organic),
      views: pct(currentTotals.views, previousTotals.views),
      engagement: pct(currentTotals.engagement, previousTotals.engagement),
      conversions: pct(currentTotals.conversions, previousTotals.conversions),
      impressions: pct(currentTotals.impressions, previousTotals.impressions),
      ctr: previousTotals.impressions
        ? Number(
            (
              (((currentTotals.clicks / currentTotals.impressions) * 100 -
                (previousTotals.clicks / previousTotals.impressions) * 100) /
                ((previousTotals.clicks / previousTotals.impressions) * 100 ||
                  1)) *
              100
            ).toFixed(1),
          )
        : 0,
      avgPosition: previousTotals.avgPosition
        ? Number(
            (currentTotals.avgPosition - previousTotals.avgPosition).toFixed(1),
          )
        : 0,
    },
    devices: deviceRows.map((row) => ({
      name: row.keys?.[0] || "Unknown",
      value: number(row.clicks),
      pct: deviceTotal
        ? Math.round((number(row.clicks) / deviceTotal) * 100)
        : 0,
    })),
    countries: countryRows.map((row) => ({
      name: row.keys?.[0] || "Unknown",
      value: number(row.clicks),
      pct: countryTotal
        ? Math.round((number(row.clicks) / countryTotal) * 100)
        : 0,
    })),
    topPages: pageRows.map((row) => {
      const pageUrl = row.keys?.[0] || "";
      let pathname = pageUrl;
      try {
        pathname = new URL(pageUrl).pathname;
      } catch (e) {}
      const match =
        (gaPages || []).find(
          (p) => p.path === pathname || p.path === pageUrl,
        ) ||
        (gaPages || []).find(
          (p) => p.path && p.path !== "/" && pathname.endsWith(p.path),
        );
      return {
        id: pathname || pageUrl,
        title: pageUrl,
        slug: pathname || pageUrl,
        views: match ? match.views : 0,
        organic: number(row.clicks),
        ctr: Number(((row.ctr || 0) * 100).toFixed(1)),
      };
    }),
    topKeywords: queryRows.map((row) => ({
      keyword: row.keys?.[0] || "",
      position: Number((row.position || 0).toFixed(1)),
      previousPosition: null,
      volume: null,
      clicks: number(row.clicks),
      difficulty: null,
    })),
    ctr: currentTotals.impressions
      ? Number(
          ((currentTotals.clicks / currentTotals.impressions) * 100).toFixed(1),
        )
      : 0,
  };
}

export async function getSearchConsoleKeywords(days = 90) {
  if (gscKeywordsCache && Date.now() - gscKeywordsCacheTime < GA_CACHE_TTL) {
    return gscKeywordsCache;
  }
  const siteUrl = process.env.GSC_SITE_URL?.trim();
  if (!siteUrl) throw new Error("GSC_SITE_URL is not configured.");
  const auth = await authClient();
  const search = google.searchconsole({ version: "v1", auth });
  const dates = rangeDates(days);
  const rows = await gscQuery(search, siteUrl, dates, ["query"], 100);
  const res = rows.map((row) => ({
    keyword: row.keys?.[0] || "",
    clicks: number(row.clicks),
    impressions: number(row.impressions),
    ctr: Number(((row.ctr || 0) * 100).toFixed(1)),
    position: Number((row.position || 0).toFixed(1)),
  }));
  gscKeywordsCache = res;
  gscKeywordsCacheTime = Date.now();
  return res;
}

export async function getGoogleIndexing(rawItems = [], type = "blogs") {
  const cached = indexingCacheMap.get(type);
  if (cached && Date.now() - cached.time < GA_CACHE_TTL) {
    return cached.data;
  }
  const siteUrl = (process.env.GSC_SITE_URL || "").trim();
  const rawVinimay = (process.env.NEXT_PUBLIC_VINIMAY_URL || "").trim();
  // Prioritize public siteUrl over localhost NEXT_PUBLIC_VINIMAY_URL
  const vinimayBase = (
    (siteUrl && !siteUrl.includes("localhost") ? siteUrl.replace(/\/$/, "") : "") ||
    (rawVinimay && !rawVinimay.includes("localhost") ? rawVinimay.replace(/\/$/, "") : "") ||
    (siteUrl ? siteUrl.replace(/\/$/, "") : "") ||
    rawVinimay.replace(/\/$/, "") ||
    "https://vinimay.sharda.co.in"
  );

  let gscPageMap = new Map();

  if (siteUrl && process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    try {
      const auth = await authClient();
      const search = google.searchconsole({ version: "v1", auth });
      const dates = rangeDates(90);
      const rows = await gscQuery(search, siteUrl, dates, ["page"], 5000);
      rows.forEach((row) => {
        const fullUrl = (row.keys?.[0] || "").trim();
        if (!fullUrl) return;
        const normalized = fullUrl.replace(/\/$/, "").toLowerCase();
        let pathname = "";
        try {
          pathname = new URL(fullUrl).pathname.replace(/\/$/, "").toLowerCase();
        } catch (e) {
          pathname = fullUrl.replace(/\/$/, "").toLowerCase();
        }
        const stats = {
          impressions: number(row.impressions),
          clicks: number(row.clicks),
          position: Number((row.position || 0).toFixed(1)),
          ctr: Number(((row.ctr || 0) * 100).toFixed(1)),
        };
        gscPageMap.set(fullUrl, stats);
        gscPageMap.set(normalized, stats);
        if (pathname) {
          gscPageMap.set(pathname, stats);
        }
      });
    } catch (e) {
      console.warn("getGoogleIndexing GSC query failed:", e.message);
    }
  }

  const items = rawItems.map((b) => {
    const slug = b.slug || "";
    const categorySlug = b.categorySlug || "getting-started";
    const countryPrefix =
      b.country && b.country !== "global" && b.country !== "in" && b.country !== "india"
        ? `/${encodeURIComponent(b.country.toLowerCase())}`
        : "";
    const path =
      type === "kb"
        ? `${countryPrefix}/knowledge-base/${encodeURIComponent(categorySlug)}/${encodeURIComponent(slug)}`
        : `${countryPrefix}/blogs/${encodeURIComponent(slug)}`;
    const fullItemUrl = `${vinimayBase}${path}`;
    const normalizedItemUrl = fullItemUrl.replace(/\/$/, "").toLowerCase();
    const cleanPath = path.replace(/\/$/, "").toLowerCase();

    // Check if GSC has tracked this page directly, by normalized url, by pathname, or by slug
    let gscData =
      gscPageMap.get(fullItemUrl) ||
      gscPageMap.get(normalizedItemUrl) ||
      gscPageMap.get(cleanPath);

    if (!gscData) {
      const slugLower = slug.toLowerCase();
      for (const [key, val] of gscPageMap.entries()) {
        if (key.includes(slugLower)) {
          gscData = val;
          break;
        }
      }
    }

    const isIndexed = !!gscData && (gscData.impressions > 0 || gscData.clicks > 0);

    return {
      id: b.id,
      title: b.title,
      slug,
      categorySlug: b.categorySlug || "",
      categoryName: b.categoryName || "",
      featuredImage: b.featuredImage?.url || b.featuredImage || "",
      fullUrl: fullItemUrl,
      publishedAt: b.publishedAt || b.updatedAt,
      isIndexed,
      status: isIndexed ? "indexed" : "pending",
      impressions: gscData?.impressions || 0,
      clicks: gscData?.clicks || 0,
      position: gscData?.position || 0,
      ctr: gscData?.ctr || 0,
    };
  });

  const indexedCount = items.filter((i) => i.isIndexed).length;
  const pendingCount = items.length - indexedCount;

  const res = {
    summary: {
      type,
      total: items.length,
      indexed: indexedCount,
      pending: pendingCount,
      rate: items.length ? Math.round((indexedCount / items.length) * 100) : 0,
      siteUrl,
    },
    items,
  };
  indexingCacheMap.set(type, { data: res, time: Date.now() });
  return res;
}

const pageMonitorCache = new Map();
const PAGE_MONITOR_TTL = 15 * 60 * 1000; // 15 minutes
let clarityCache = { data: null, time: 0 };
const CLARITY_CACHE_TTL = 4 * 60 * 60 * 1000; // 4 hours (protects 10/day Clarity API limit)

function normalizeMonitorPath(raw) {
  if (!raw) return "/";
  let p = raw.trim();
  try {
    if (p.startsWith("http")) p = new URL(p).pathname;
  } catch {}
  p = p.split("?")[0].split("#")[0];
  if (!p.startsWith("/")) p = "/" + p;
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p || "/";
}

function classifyPagePath(path) {
  const clean = path.replace(/^\/(ae|sg|eu|au|ie)(?=\/|$)/i, "") || "/";
  if (clean === "/blogs" || clean.startsWith("/blogs/")) return "Blog";
  if (clean === "/knowledge-base" || clean.startsWith("/knowledge-base/")) return "Knowledge Base";
  if (clean === "/features" || clean.startsWith("/features/")) return "Feature";
  if (clean === "/industries" || clean.startsWith("/industries/")) return "Industry";
  if (
    ["/", "/about", "/about-us", "/pricing", "/price", "/security", "/privacy", "/terms", "/free-invoice"].includes(clean)
  ) {
    return "Landing";
  }
  return "App / Other";
}

async function getClarityInsights(targetHostname = "vinimay.sharda.co.in") {
  const projectId = (
    process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID ||
    "ztfmn76snl"
  ).trim();
  let token = (process.env.CLARITY_API_TOKEN || "").trim();
  if (!token && process.env.CLARITY_API_TOKEN_FILE) {
    try {
      const tokenPath = path.isAbsolute(process.env.CLARITY_API_TOKEN_FILE.trim())
        ? process.env.CLARITY_API_TOKEN_FILE.trim()
        : path.join(process.cwd(), process.env.CLARITY_API_TOKEN_FILE.trim());
      token = (await fs.readFile(tokenPath, "utf8")).trim();
    } catch {}
  }

  if (!token) {
    return {
      connected: false,
      mode: "direct_link",
      projectId,
      dashboardUrl: `https://clarity.microsoft.com/projects/view/${projectId}/dashboard`,
      byPath: {},
      totals: null,
    };
  }

  if (clarityCache.data && Date.now() - clarityCache.time < CLARITY_CACHE_TTL) {
    return clarityCache.data;
  }

  try {
    const res = await fetch(
      "https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=3&dimension1=URL",
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) {
      throw new Error(`Clarity API HTTP ${res.status}`);
    }
    const raw = await res.json();
    const byPath = {};
    let totalDead = 0;
    let totalRage = 0;
    let totalQuickback = 0;
    let totalSessions = 0;

    if (Array.isArray(raw)) {
      for (const metricBlock of raw) {
        const mName = metricBlock?.metricName || "";
        const info = Array.isArray(metricBlock?.information) ? metricBlock.information : [];
        for (const item of info) {
          const urlStr = item?.URL || item?.Url || item?.url || "";
          if (urlStr && targetHostname) {
            try {
              const uHost = new URL(urlStr).hostname.toLowerCase();
              const target = targetHostname.toLowerCase();
              if (uHost !== target && uHost !== `www.${target}`) {
                continue;
              }
            } catch {
              continue;
            }
          } else if (!urlStr) {
            continue;
          }
          const p = normalizeMonitorPath(urlStr);
          if (p && !byPath[p]) {
            byPath[p] = { deadClicks: 0, rageClicks: 0, quickbacks: 0, sessions: 0, scrollDepth: 0 };
          }
          const val = number(item?.subTotal || item?.sessionsCount || item?.pagesViews || 0);
          if (mName === "DeadClickCount") {
            totalDead += val;
            if (p) byPath[p].deadClicks += val;
          } else if (mName === "RageClickCount") {
            totalRage += val;
            if (p) byPath[p].rageClicks += val;
          } else if (mName === "QuickbackClick") {
            totalQuickback += val;
            if (p) byPath[p].quickbacks += val;
          } else if (mName === "Traffic") {
            const sess = number(item?.totalSessionCount || item?.sessionsCount || val);
            totalSessions += sess;
            if (p) byPath[p].sessions += sess;
          } else if (mName === "ScrollDepth" && p) {
            byPath[p].scrollDepth = number(item?.averageScrollDepth || val);
          }
        }
      }
    }

    const result = {
      connected: true,
      mode: "api",
      projectId,
      dashboardUrl: `https://clarity.microsoft.com/projects/view/${projectId}/dashboard`,
      byPath,
      totals: {
        deadClicks: totalDead,
        rageClicks: totalRage,
        quickbacks: totalQuickback,
        sessions: totalSessions,
      },
    };
    clarityCache = { data: result, time: Date.now() };
    return result;
  } catch (err) {
    console.warn("Clarity Export API failed:", err.message);
    return {
      connected: false,
      mode: "direct_link",
      error: err.message,
      projectId,
      dashboardUrl: `https://clarity.microsoft.com/projects/view/${projectId}/dashboard`,
      byPath: {},
      totals: null,
    };
  }
}

export async function getPageMonitorReport(days = 30) {
  const cacheKey = `pm_${days}`;
  const cached = pageMonitorCache.get(cacheKey);
  if (cached && Date.now() - cached.time < PAGE_MONITOR_TTL) {
    return cached.data;
  }

  const property = process.env.GA4_PROPERTY_ID?.trim();
  const siteUrl = process.env.GSC_SITE_URL?.trim();
  if (!property || !siteUrl) {
    throw new Error("GA4_PROPERTY_ID and GSC_SITE_URL are required.");
  }

  let targetHostname = "";
  try {
    targetHostname = new URL(siteUrl).hostname;
  } catch {
    targetHostname = "";
  }

  const auth = await authClient();
  const ga = google.analyticsdata({ version: "v1beta", auth });
  const search = google.searchconsole({ version: "v1", auth });
  const dates = rangeDates(days);

  const gaRequest = {
    dateRanges: [dates],
    dimensions: [{ name: "pagePath" }],
    metrics: [
      { name: "screenPageViews" },
      { name: "activeUsers" },
      { name: "userEngagementDuration" },
      { name: "eventCount" },
      { name: "keyEvents" },
    ],
    orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
    limit: 1000,
  };
  if (targetHostname) {
    gaRequest.dimensionFilter = {
      filter: {
        fieldName: "hostName",
        stringFilter: { matchType: "EXACT", value: targetHostname },
      },
    };
  }

  const [gaRes, gscRows, clarity] = await Promise.all([
    ga.properties.runReport({ property: "properties/" + property, requestBody: gaRequest }).catch((e) => {
      console.warn("PageMonitor GA4 error:", e.message);
      return { data: { rows: [] } };
    }),
    gscQuery(search, siteUrl, dates, ["page"], 1000).catch((e) => {
      console.warn("PageMonitor GSC error:", e.message);
      return [];
    }),
    getClarityInsights(targetHostname),
  ]);

  const pageMap = new Map();

  const ensureEntry = (path) => {
    if (!pageMap.has(path)) {
      pageMap.set(path, {
        path,
        type: classifyPagePath(path),
        fullUrl: `${siteUrl.replace(/\/$/, "")}${path === "/" ? "/" : path}`,
        ga4: null,
        gsc: null,
        clarity: clarity.byPath[path] || null,
        sources: [],
      });
    }
    return pageMap.get(path);
  };

  for (const row of gaRes.data?.rows || []) {
    const p = normalizeMonitorPath(row.dimensionValues?.[0]?.value || "/");
    const views = number(row.metricValues?.[0]?.value);
    const users = number(row.metricValues?.[1]?.value);
    const engSec = number(row.metricValues?.[2]?.value);
    const events = number(row.metricValues?.[3]?.value);
    const conversions = number(row.metricValues?.[4]?.value);

    const entry = ensureEntry(p);
    if (!entry.ga4) {
      entry.ga4 = { views, users, engagementSec: engSec, events, conversions };
      entry.sources.push("GA4");
    } else {
      entry.ga4.views += views;
      entry.ga4.users += users;
      entry.ga4.engagementSec += engSec;
      entry.ga4.events += events;
      entry.ga4.conversions += conversions;
    }
  }

  for (const row of gscRows || []) {
    const p = normalizeMonitorPath(row.keys?.[0] || "/");
    const clicks = number(row.clicks);
    const impressions = number(row.impressions);
    const ctr = Number(((row.ctr || 0) * 100).toFixed(1));
    const position = Number((row.position || 0).toFixed(1));

    const entry = ensureEntry(p);
    if (!entry.gsc) {
      entry.gsc = { clicks, impressions, ctr, position };
      entry.sources.push("GSC");
    } else {
      entry.gsc.clicks += clicks;
      entry.gsc.impressions += impressions;
    }
  }

  const pages = Array.from(pageMap.values()).map((item) => {
    if (item.clarity && !item.sources.includes("Clarity")) {
      item.sources.push("Clarity");
    }
    const avgEngSec =
      item.ga4 && item.ga4.users > 0
        ? Math.round(item.ga4.engagementSec / item.ga4.users)
        : 0;
    return {
      ...item,
      ga4: item.ga4 ? { ...item.ga4, avgEngagementSec: avgEngSec } : null,
    };
  });

  pages.sort((a, b) => {
    const scoreA = (a.ga4?.views || 0) + (a.gsc?.clicks || 0) * 10;
    const scoreB = (b.ga4?.views || 0) + (b.gsc?.clicks || 0) * 10;
    return scoreB - scoreA;
  });

  const report = {
    range: days,
    hostname: targetHostname,
    sources: {
      ga4: {
        connected: Boolean(property),
        propertyId: property,
        pagesCount: pages.filter((p) => p.ga4).length,
      },
      gsc: {
        connected: Boolean(siteUrl),
        siteUrl,
        pagesCount: pages.filter((p) => p.gsc).length,
      },
      clarity: {
        connected: clarity.connected,
        mode: clarity.mode,
        projectId: clarity.projectId,
        dashboardUrl: clarity.dashboardUrl,
        totals: clarity.totals,
      },
    },
    summary: {
      totalPages: pages.length,
      totalGa4Views: pages.reduce((s, p) => s + (p.ga4?.views || 0), 0),
      totalGa4Users: pages.reduce((s, p) => s + (p.ga4?.users || 0), 0),
      totalConversions: pages.reduce((s, p) => s + (p.ga4?.conversions || 0), 0),
      totalGscClicks: pages.reduce((s, p) => s + (p.gsc?.clicks || 0), 0),
      totalGscImpressions: pages.reduce((s, p) => s + (p.gsc?.impressions || 0), 0),
    },
    pages,
  };

  pageMonitorCache.set(cacheKey, { data: report, time: Date.now() });
  return report;
}

const contentMetricsCache = new Map();
const contentMetricsInFlight = new Map();
const CONTENT_METRICS_TTL = 15 * 60 * 1000; // 15 minutes

function normalizeContentPath(rawPath) {
  if (!rawPath) return "";
  let p = String(rawPath).split("?")[0].split("#")[0].trim().toLowerCase();
  if (!p.startsWith("/")) p = "/" + p;
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}

export async function getLiveContentMetrics(days = 90) {
  const cacheKey = `cm_${days}`;
  const cached = contentMetricsCache.get(cacheKey);
  if (cached && Date.now() - cached.time < CONTENT_METRICS_TTL) {
    return cached.data;
  }

  const inFlight = contentMetricsInFlight.get(cacheKey);
  if (inFlight) return inFlight;

  const job = (async () => {
    const property = process.env.GA4_PROPERTY_ID?.trim();
    const siteUrl = process.env.GSC_SITE_URL?.trim();
    if (!property) {
      return { connected: false, byPath: {} };
    }

    let targetHostname = "";
    try {
      if (siteUrl) targetHostname = new URL(siteUrl).hostname;
    } catch {
      targetHostname = "";
    }

    try {
      const auth = await authClient();
      const ga = google.analyticsdata({ version: "v1beta", auth });
      const dates = rangeDates(days);

      const hostFilter = targetHostname
        ? {
            filter: {
              fieldName: "hostName",
              stringFilter: { matchType: "EXACT", value: targetHostname },
            },
          }
        : undefined;

      const organicFilter = {
        filter: {
          fieldName: "sessionDefaultChannelGroup",
          stringFilter: { matchType: "EXACT", value: "Organic Search" },
        },
      };

      const totalReq = {
        dateRanges: [dates],
        dimensions: [{ name: "pagePath" }],
        metrics: [{ name: "screenPageViews" }],
        orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
        limit: 2000,
        ...(hostFilter ? { dimensionFilter: hostFilter } : {}),
      };

      const organicReq = {
        dateRanges: [dates],
        dimensions: [{ name: "pagePath" }],
        metrics: [{ name: "screenPageViews" }],
        orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
        limit: 2000,
        dimensionFilter: hostFilter
          ? { andGroup: { expressions: [hostFilter, organicFilter] } }
          : organicFilter,
      };

      const [totalRes, organicRes] = await Promise.all([
        ga.properties.runReport({
          property: "properties/" + property,
          requestBody: totalReq,
        }),
        ga.properties.runReport({
          property: "properties/" + property,
          requestBody: organicReq,
        }),
      ]);

      const byPath = {};
      for (const row of totalRes.data?.rows || []) {
        const p = normalizeContentPath(row.dimensionValues?.[0]?.value);
        if (!p) continue;
        if (!byPath[p]) byPath[p] = { views: 0, organic: 0 };
        byPath[p].views += number(row.metricValues?.[0]?.value);
      }

      for (const row of organicRes.data?.rows || []) {
        const p = normalizeContentPath(row.dimensionValues?.[0]?.value);
        if (!p) continue;
        if (!byPath[p]) byPath[p] = { views: 0, organic: 0 };
        byPath[p].organic += number(row.metricValues?.[0]?.value);
      }

      const result = { connected: true, days, byPath };
      contentMetricsCache.set(cacheKey, { data: result, time: Date.now() });
      return result;
    } catch (err) {
      console.warn("getLiveContentMetrics failed:", err.message);
      return { connected: false, byPath: {} };
    }
  })().finally(() => {
    contentMetricsInFlight.delete(cacheKey);
  });

  contentMetricsInFlight.set(cacheKey, job);
  return job;
}

export function resolveContentMetrics(liveMetrics, candidatePaths = []) {
  if (!liveMetrics?.connected || !liveMetrics.byPath) return null;
  const seen = new Set();
  let views = 0;
  let organic = 0;
  for (const raw of candidatePaths) {
    const p = normalizeContentPath(raw);
    if (!p || seen.has(p)) continue;
    seen.add(p);
    const entry = liveMetrics.byPath[p];
    if (entry) {
      views += entry.views || 0;
      organic += entry.organic || 0;
    }
  }
  return { views, organic };
}
