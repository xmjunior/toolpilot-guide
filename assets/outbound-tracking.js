/* ToolPilot Guide — first-party anonymous funnel & tool-use events.
 * Zero cookies, zero PII in URLs/UTMs/logs, strict CORS-safe fetch (credentials: omit).
 * Preserves first-touch external campaign attribution across internal navigation and isolates test traffic.
 */
(function (root) {
  "use strict";

  var ENDPOINT = "https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-event";
  var STORAGE_KEY = "tp_first_touch_v1";
  var TEST_KEY = "tp_test_mode_v1";
  var OWN_HOSTS = { "toolpilot-guide.onrender.com": true };
  var INTERNAL_SOURCES = { "toolpilot": true, "internal": true, "site": true };

  function looksLikePII(val) {
    if (!val) return false;
    var s = String(val);
    if (/@|%40/i.test(s)) return true;
    if (/\b\d{7,}\b/.test(s)) return true;
    return false;
  }

  function cleanLabel(raw, maxLen) {
    if (!raw || looksLikePII(raw)) return "";
    var cleaned = String(raw).trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (!cleaned || looksLikePII(cleaned)) return "";
    return cleaned.slice(0, maxLen || 60);
  }

  function classifyReferrer(referrer, currentHost) {
    if (!referrer) return { source: "direct", medium: "none", campaign: "", kind: "direct" };
    try {
      var host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
      var own = (currentHost || "").toLowerCase().replace(/^www\./, "");
      if (!host) return { source: "direct", medium: "none", campaign: "", kind: "direct" };
      if (host === own || OWN_HOSTS[host]) {
        return { source: "internal", medium: "internal", campaign: "", kind: "internal" };
      }
      if (host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be") return { source: "youtube", medium: "referral", campaign: "", kind: "referrer" };
      if (host === "google.com" || /^(?:[a-z0-9-]+\.)*google\.[a-z.]+$/.test(host)) return { source: "google", medium: "organic", campaign: "", kind: "referrer" };
      if (host === "bing.com" || host.endsWith(".bing.com")) return { source: "bing", medium: "organic", campaign: "", kind: "referrer" };
      if (host === "duckduckgo.com" || host.endsWith(".duckduckgo.com")) return { source: "duckduckgo", medium: "organic", campaign: "", kind: "referrer" };
      if (host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "lnkd.in") return { source: "linkedin", medium: "social", campaign: "", kind: "referrer" };
      if (host === "reddit.com" || host.endsWith(".reddit.com")) return { source: "reddit", medium: "social", campaign: "", kind: "referrer" };
      if (host === "instagram.com" || host.endsWith(".instagram.com")) return { source: "instagram", medium: "social", campaign: "", kind: "referrer" };
      if (host === "facebook.com" || host.endsWith(".facebook.com") || host === "fb.com") return { source: "facebook", medium: "social", campaign: "", kind: "referrer" };
      if (host === "github.com" || host.endsWith(".github.com")) return { source: "github", medium: "referral", campaign: "", kind: "referrer" };
      if (host === "x.com" || host === "twitter.com" || host === "t.co") return { source: "x", medium: "social", campaign: "", kind: "referrer" };
      if (host === "substack.com" || host.endsWith(".substack.com")) return { source: "substack", medium: "referral", campaign: "", kind: "referrer" };
      return { source: "referral", medium: "referral", campaign: "", kind: "referrer" };
    } catch (_) {
      return { source: "direct", medium: "none", campaign: "", kind: "direct" };
    }
  }

  function detectCurrentTouch(search, referrer, currentHost) {
    var params = new URLSearchParams(search || "");
    var rawSrc = params.get("utm_source") || "";
    var rawMed = params.get("utm_medium") || "";
    var rawCamp = params.get("utm_campaign") || "";
    var src = cleanLabel(rawSrc, 60);
    var med = cleanLabel(rawMed, 40);
    var camp = cleanLabel(rawCamp, 60);

    // Differentiate internal promo/nav links from external campaigns:
    // utm_source=toolpilot or utm_medium=internal must NOT overwrite an external campaign origin.
    if (src && !INTERNAL_SOURCES[src] && med !== "internal") {
      return { source: src, medium: med || "campaign", campaign: camp, kind: "campaign" };
    }
    var refTouch = classifyReferrer(referrer, currentHost);
    if (refTouch.kind === "referrer") return refTouch;
    if (src && (INTERNAL_SOURCES[src] || med === "internal")) {
      return { source: "internal", medium: "internal", campaign: "", kind: "internal" };
    }
    return refTouch;
  }

  function mergeFirstTouch(stored, current) {
    var hasExternalStored = stored && stored.source && stored.kind !== "direct" && stored.kind !== "internal" && !INTERNAL_SOURCES[stored.source];
    if (hasExternalStored) return stored;
    if (current && current.kind !== "internal") return current;
    if (stored && stored.source) return stored;
    return { source: "direct", medium: "none", campaign: "", kind: "direct" };
  }

  function isLocalHost(hostname, protocol) {
    return protocol === "file:" || hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  }

  function isExplicitTestQuery(search) {
    var params = new URLSearchParams(search || "");
    return params.get("tp_test") === "1" || params.get("test") === "1";
  }

  function formatEventPayload(eventName, target, pagePath, attribution, testMode) {
    var baseSource = cleanLabel((attribution && attribution.source) || "direct", 60) || "direct";
    if (INTERNAL_SOURCES[baseSource]) baseSource = "direct";
    var rawTarget = String(target || "").replace(/[\r\n]+/g, " ").trim();
    if (looksLikePII(rawTarget)) rawTarget = "redacted_pii";
    rawTarget = rawTarget.slice(0, 240);
    var cleanPath = String(pagePath || "/").split("?")[0].split("#")[0].slice(0, 200) || "/";
    var payload = {
      event_name: eventName,
      target: testMode ? ("test:" + rawTarget).slice(0, 250) : rawTarget,
      page_path: cleanPath,
      source: testMode ? ("test_" + baseSource).slice(0, 100) : baseSource
    };
    if (testMode) payload.is_test = true;
    return payload;
  }

  function decorateNewTabInternalHref(href, currentUrl, attribution) {
    if (!href || href.startsWith("#")) return href;
    if (!attribution || attribution.kind === "direct" || attribution.kind === "internal" || !attribution.source) return href;
    var src = cleanLabel(attribution.source, 60);
    if (!src || INTERNAL_SOURCES[src]) return href;
    var u, base;
    try { base = new URL(currentUrl); u = new URL(href, base); } catch (_) { return href; }
    if (u.origin !== base.origin || !/^https?:$/.test(u.protocol)) return href;
    if (u.searchParams.has("utm_source")) return href;
    if (u.pathname === base.pathname && u.search === base.search) return href;
    u.searchParams.set("utm_source", src);
    if (attribution.medium && attribution.medium !== "none" && !u.searchParams.has("utm_medium")) {
      u.searchParams.set("utm_medium", cleanLabel(attribution.medium, 40) || "referral");
    }
    if (attribution.campaign && !u.searchParams.has("utm_campaign")) {
      u.searchParams.set("utm_campaign", cleanLabel(attribution.campaign, 60));
    }
    return u.pathname + u.search + u.hash;
  }

  var helpers = {
    looksLikePII: looksLikePII,
    cleanLabel: cleanLabel,
    classifyReferrer: classifyReferrer,
    detectCurrentTouch: detectCurrentTouch,
    mergeFirstTouch: mergeFirstTouch,
    isExplicitTestQuery: isExplicitTestQuery,
    formatEventPayload: formatEventPayload,
    decorateNewTabInternalHref: decorateNewTabInternalHref
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = helpers;
    return;
  }

  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__tpOutboundInit) return;
  window.__tpOutboundInit = true;

  function readStorage(key) {
    try { return window.sessionStorage.getItem(key); } catch (_) { return null; }
  }
  function writeStorage(key, val) {
    try { window.sessionStorage.setItem(key, val); } catch (_) {}
  }

  var explicitTest = isExplicitTestQuery(location.search) || readStorage(TEST_KEY) === "1" || window.__TOOLPILOT_TEST__ === true;
  if (explicitTest) writeStorage(TEST_KEY, "1");
  var localEnv = isLocalHost(location.hostname, location.protocol);
  var testMode = explicitTest || localEnv;

  var storedTouch = null;
  try {
    var rawStored = readStorage(STORAGE_KEY);
    if (rawStored) storedTouch = JSON.parse(rawStored);
  } catch (_) {}

  var currentTouch = detectCurrentTouch(location.search, document.referrer, location.hostname);
  var attribution = mergeFirstTouch(storedTouch, currentTouch);
  writeStorage(STORAGE_KEY, JSON.stringify(attribution));

  var recentSends = Object.create(null);
  var usedTools = Object.create(null);
  window.__tpEventLog = window.__tpEventLog || [];

  function send(eventName, target) {
    if (!eventName) return false;
    var payload = formatEventPayload(eventName, target, location.pathname, attribution, testMode);
    var dedupeKey = payload.event_name + "|" + payload.target + "|" + payload.page_path;
    var now = Date.now();
    if (recentSends[dedupeKey] && (now - recentSends[dedupeKey]) < 1000) return false;
    recentSends[dedupeKey] = now;
    window.__tpEventLog.push(payload);

    // On localhost without explicit ?tp_test=1, record locally without polluting production Supabase.
    if (localEnv && !explicitTest) return true;

    try {
      fetch(ENDPOINT, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(function () {});
    } catch (_) {}
    return true;
  }

  function trackToolUse(toolSlug) {
    var key = cleanLabel(toolSlug || location.pathname, 80) || "calculator";
    if (usedTools[key]) return false;
    usedTools[key] = true;
    return send("tool_use", key);
  }

  function decorateNewTabLinks() {
    if (attribution.kind === "direct" || attribution.kind === "internal") return;
    document.querySelectorAll('a[href][target="_blank"]:not([download]):not([data-affiliate]):not([rel~="sponsored"])').forEach(function (a) {
      var before = a.getAttribute("href");
      var after = decorateNewTabInternalHref(before, location.href, attribution);
      if (after !== before) a.setAttribute("href", after);
    });
  }

  function onReady() {
    decorateNewTabLinks();
    send("page_view", (document.title || "").slice(0, 240));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReady, { once: true });
  else onReady();

  document.addEventListener("click", function (e) {
    if (!(e.target instanceof Element)) return;
    var anchor = e.target.closest("a[href]");
    var affiliate = e.target.closest('a[data-affiliate],a[rel~="sponsored"],a[href*="via=mario-belmonte"],a[href*="appsumo.8odi.net"]');
    if (affiliate) {
      send("affiliate_click", affiliate.dataset.affiliate || affiliate.href);
    } else if (anchor) {
      try {
        var u = new URL(anchor.href, location.href);
        if (/^https?:$/.test(u.protocol) && u.hostname !== location.hostname) {
          send("outbound_official_click", u.origin + u.pathname);
        }
      } catch (_) {}
    }
    var freebie = e.target.closest("a[data-freebie]");
    if (freebie) send("freebie_open", freebie.dataset.freebie || freebie.getAttribute("href") || "");
    var cta = e.target.closest("a.btn,a.textlink,button[data-cta]");
    if (cta && !affiliate) {
      var ctaTarget = cta.getAttribute("data-cta") || (cta.getAttribute("href") || "").split("?")[0];
      if (ctaTarget) send("cta_click", ctaTarget);
    }
  });

  window.ToolPilotTrack = {
    send: send,
    trackToolUse: trackToolUse,
    getSource: function () { return attribution.source; },
    getAttribution: function () {
      return {
        source: attribution.source,
        medium: attribution.medium,
        campaign: attribution.campaign,
        kind: attribution.kind
      };
    },
    isTestMode: function () { return testMode; },
    helpers: helpers
  };
})(typeof window !== "undefined" ? window : this);
