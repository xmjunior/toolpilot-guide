/* ToolPilot Guide — Metricool analytics, explicit opt-in only.
 * Metricool site hash is specific to ToolPilot Guide, never other brands.
 * Analytics is disabled until the visitor accepts optional tracking.
 * Rendered as an in-flow top notice bar so it never overlaps forms or buttons on mobile (320-430px) or desktop.
 */
(function () {
  "use strict";
  var consentKey = "toolpilot_analytics_consent_v1";
  var hash = "94ec569502f9255793023f324f5d0901";
  var loading = false;
  var isEs = (document.documentElement.lang || "en").toLowerCase().startsWith("es");

  function beginTracking() {
    if (loading) return;
    loading = true;
    var script = document.createElement("script");
    script.src = "https://tracker.metricool.com/resources/be.js";
    script.async = true;
    script.onload = function () {
      if (window.beTracker && typeof window.beTracker.t === "function") {
        window.beTracker.t({ hash: hash });
      }
    };
    script.onerror = function () { loading = false; };
    document.head.appendChild(script);
  }

  function readConsent() {
    try { return window.localStorage.getItem(consentKey); } catch (_) { return null; }
  }
  function saveConsent(value) {
    try { window.localStorage.setItem(consentKey, value); } catch (_) {}
  }
  function dismissBanner() {
    var banner = document.getElementById("tp-analytics-consent");
    if (banner) banner.remove();
  }

  function displayBanner(scrollToNotice) {
    var existing = document.getElementById("tp-analytics-consent");
    if (existing) {
      if (scrollToNotice && typeof existing.scrollIntoView === "function") existing.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    var banner = document.createElement("section");
    banner.id = "tp-analytics-consent";
    banner.setAttribute("role", "region");
    banner.setAttribute("tabindex", "-1");
    banner.setAttribute("aria-label", isEs ? "Preferencias de privacidad" : "Privacy preferences");
    banner.style.cssText = "position:relative;z-index:15;width:100%;box-sizing:border-box;padding:12px 16px;color:#182958;background:#f4f8ff;border-bottom:2px solid #b8cbf5;font:13px/1.45 system-ui,-apple-system,sans-serif;";

    var inner = document.createElement("div");
    inner.className = "tp-consent-inner";
    inner.style.cssText = "max-width:1280px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;";

    var message = document.createElement("p");
    message.style.cssText = "margin:0;color:#263b64;flex:1 1 260px;font-size:13px;line-height:1.45;";
    message.textContent = isEs
      ? "¿Nos permites medir visitas y mejorar la web usando Metricool? Es opcional. Puedes continuar sin seguimiento."
      : "May we use Metricool to measure visits and improve our site? This is optional. You can continue without analytics.";

    var controls = document.createElement("div");
    controls.className = "tp-consent-controls";
    controls.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;";

    function action(label, accept) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.style.cssText = "border:1px solid " + (accept ? "#007d87" : "#758dd2") + ";border-radius:8px;padding:8px 13px;min-height:38px;cursor:pointer;font-size:13px;font-weight:700;background:" + (accept ? "#007d87;color:#fff" : "#edf3ff;color:#1e3a8a");
      button.addEventListener("click", function () {
        saveConsent(accept ? "accepted" : "declined");
        dismissBanner();
        if (accept) beginTracking();
      });
      controls.appendChild(button);
    }

    action(isEs ? "Aceptar estadísticas" : "Accept analytics", true);
    action(isEs ? "Rechazar" : "Decline", false);

    var privacy = document.createElement("a");
    privacy.href = isEs ? "/es/privacidad.html" : "/privacy.html";
    privacy.textContent = isEs ? "Privacidad" : "Privacy";
    privacy.style.cssText = "color:#1f41a8;text-decoration:underline;font-size:13px;font-weight:600;padding:4px 2px;";
    controls.appendChild(privacy);

    inner.appendChild(message);
    inner.appendChild(controls);
    banner.appendChild(inner);

    // Mount in normal document flow right below the navbar (or top of body) so it NEVER covers forms or buttons.
    var header = document.querySelector("header.navbar") || document.querySelector("header");
    if (header && header.parentNode) {
      header.insertAdjacentElement("afterend", banner);
    } else if (document.body.firstChild) {
      document.body.insertBefore(banner, document.body.firstChild);
    } else {
      document.body.appendChild(banner);
    }

    if (scrollToNotice) {
      if (typeof banner.scrollIntoView === "function") banner.scrollIntoView({ behavior: "smooth", block: "nearest" });
      try { banner.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function addPrivacyLink() {
    if (document.getElementById("tp-privacy-link")) return;
    var link = document.createElement("a");
    link.id = "tp-privacy-link";
    link.href = isEs ? "/es/privacidad.html" : "/privacy.html";
    link.textContent = isEs ? "Privacidad y estadísticas" : "Privacy & analytics";
    link.style.cssText = "display:inline-block;color:#2444af;font:12px/1.5 system-ui,sans-serif;text-decoration:underline;margin:8px 14px";
    var footer = document.querySelector("footer");
    if (footer) footer.appendChild(link);
    else document.body.appendChild(link);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addPrivacyLink, { once: true });
  else addPrivacyLink();

  var consent = readConsent();
  if (consent === "accepted") beginTracking();
  else if (consent !== "declined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { displayBanner(false); }, { once: true });
    else displayBanner(false);
  }

  // Allow consent to be reopened from our privacy policy.
  window.toolPilotReviewPrivacy = function () {
    saveConsent("");
    displayBanner(true);
  };
})();
