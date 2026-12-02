/* ToolPilot Guide — consent-based watchlist & automated exclusive gift requests.
 * - `data-toolpilot-gift`: calls Supabase Edge Function `toolpilot-gift-request` (automated confirmation email + private signed download, ZERO mailto),
 *   strictly separating required `gift_consent` from optional `marketing_consent`.
 * - `data-toolpilot-watchlist`: preserves existing voluntary watchlist flow untouched.
 */
(function () {
  "use strict";
  var LEAD_ENDPOINT = "https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-lead-capture";
  var GIFT_ENDPOINT = "https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-gift-request";
  var EVENT_ENDPOINT = "https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-event";
  var MAILBOX = "toolpilotguide.global@gmail.com";
  var isEs = (typeof document !== "undefined" && document.documentElement && document.documentElement.lang ? document.documentElement.lang : "en").toLowerCase().startsWith("es");

  function getAttribution() {
    if (window.ToolPilotTrack && typeof window.ToolPilotTrack.getAttribution === "function") {
      return window.ToolPilotTrack.getAttribution();
    }
    return { source: "direct", medium: "none", campaign: "", kind: "direct" };
  }

  function track(eventName, target) {
    if (window.ToolPilotTrack && typeof window.ToolPilotTrack.send === "function") {
      window.ToolPilotTrack.send(eventName, target);
      return;
    }
    try {
      fetch(EVENT_ENDPOINT, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_name: eventName,
          target: target || "",
          page_path: location.pathname,
          source: getAttribution().source
        }),
        keepalive: true
      }).catch(function () {});
    } catch (_) {}
  }

  function sanitizeSource(raw) {
    return String(raw || "watchlist").toLowerCase().replace(/[^a-z0-9:._-]/g, "").slice(0, 80) || "watchlist";
  }

  function validateGiftPayload(emailVal, emailValid, giftConsentChecked, marketingConsentChecked) {
    if (!emailVal || !String(emailVal).trim() || !emailValid) {
      return { ok: false, error: "invalid_email" };
    }
    if (!giftConsentChecked) {
      return { ok: false, error: "gift_consent_required" };
    }
    return {
      ok: true,
      gift_consent: true,
      marketing_consent: Boolean(marketingConsentChecked)
    };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { validateGiftPayload: validateGiftPayload, sanitizeSource: sanitizeSource };
    return;
  }

  function bindGiftForm(form) {
    if (form.dataset.tpBound === "1") return;
    form.dataset.tpBound = "1";

    var status = form.querySelector("[data-status]");
    var submitButton = form.querySelector('button[type="submit"],input[type="submit"]');
    var submitting = false;

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (submitting) return;

      var email = form.querySelector('input[type="email"]');
      var giftConsent = form.querySelector('input[name="gift_consent"]');
      var marketingConsent = form.querySelector('input[name="marketing_consent"]');
      var company = form.querySelector('input[name="company"]');
      var trackSelect = form.querySelector('select[name="gift_track"]');
      var baseSource = sanitizeSource(form.getAttribute("data-source") || "exclusive-gift");
      var giftTrack = (trackSelect && trackSelect.value === "saas-audit-kit")
        ? "saas-audit-kit"
        : (form.getAttribute("data-track") === "saas-audit-kit" ? "saas-audit-kit" : "newsletter-kit");

      var check = validateGiftPayload(
        email ? email.value : "",
        email ? email.checkValidity() : false,
        giftConsent ? giftConsent.checked : false,
        marketingConsent ? marketingConsent.checked : false
      );
      if (!check.ok) {
        if (status) {
          status.textContent = isEs
            ? "Introduce un correo válido y marca la casilla para recibir el kit solicitado (las alertas comerciales son opcionales)."
            : "Enter a valid email address and check the box to receive the requested kit (marketing alerts remain optional).";
        }
        return;
      }
      if (company && company.value) return;

      submitting = true;
      if (submitButton) submitButton.disabled = true;
      if (status) status.textContent = isEs ? "Enviando enlace de confirmación automático…" : "Sending automated confirmation email…";

      var attr = getAttribution();
      var cleanRef = attr.source && attr.source !== "direct" ? attr.source : "";
      var isTest = !!(window.ToolPilotTrack && typeof window.ToolPilotTrack.isTestMode === "function" && window.ToolPilotTrack.isTestMode());
      var sourceName = sanitizeSource(baseSource + ":" + giftTrack);

      try {
        var response = await fetch(GIFT_ENDPOINT, {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.value.trim(),
            gift_consent: true,
            marketing_consent: check.marketing_consent,
            gift_track: giftTrack,
            company: "",
            source: isTest ? sanitizeSource("test_" + sourceName) : sourceName,
            locale: (document.documentElement.lang || "en").slice(0, 10),
            referrer: cleanRef,
            is_test: isTest
          })
        });
        var result = await response.json().catch(function () { return {}; });
        if (!response.ok || !result.ok) throw new Error(result.error || "gift_request_failed");

        if (status) {
          status.textContent = "";
          var box = document.createElement("div");
          box.className = "tp-confirm-box";
          box.style.cssText = "margin-top:12px;padding:14px;border:1px solid #008b92;border-radius:10px;background:#f0fbfa;color:#142047;font-size:14px;line-height:1.5";
          var title = document.createElement("strong");
          title.style.cssText = "display:block;color:#006b75;margin-bottom:6px";
          title.textContent = isEs
            ? "Enlace de confirmación enviado automáticamente a tu correo"
            : "Automated confirmation email sent — check your inbox";
          var desc = document.createElement("p");
          desc.style.cssText = "margin:0;color:#263e6a;font-size:13px";
          desc.textContent = isEs
            ? "Abre el correo de ToolPilot Guide y pulsa el enlace de confirmación (válido 24 horas) para desbloquear tu descarga privada. " +
              (check.marketing_consent
                ? "Las alertas comerciales opcionales solo se activarán al confirmar."
                : "No has activado alertas comerciales: solo recibirás la entrega del kit.")
            : "Open the email from ToolPilot Guide and click the confirmation link (valid for 24 hours) to unlock your private download. " +
              (check.marketing_consent
                ? "Your optional deal alerts will only activate once confirmed."
                : "Marketing alerts were not selected: you will only receive this kit delivery.");
          box.appendChild(title);
          box.appendChild(desc);
          status.appendChild(box);
        }

        form.reset();
        track("lead_submit", sourceName);
      } catch (_) {
        if (status) {
          status.textContent = isEs
            ? "El envío automático de confirmación no está disponible en este momento. Inténtalo más tarde; todas las calculadoras siguen abiertas sin registro."
            : "Automated confirmation delivery is temporarily unavailable. Please try again later; all calculators remain open without signup.";
        }
      } finally {
        submitting = false;
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  function bindWatchlistForm(form) {
    if (form.dataset.tpBound === "1") return;
    form.dataset.tpBound = "1";

    var status = form.querySelector("[data-status]");
    var submitButton = form.querySelector('button[type="submit"],input[type="submit"]');
    var submitting = false;

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (submitting) return;

      var email = form.querySelector('input[type="email"]');
      var consent = form.querySelector('input[name="consent"]');
      var company = form.querySelector('input[name="company"]');
      var sourceName = sanitizeSource(form.getAttribute("data-source") || "watchlist");

      if (!email || !email.value.trim() || !email.checkValidity() || !consent || !consent.checked) {
        if (status) {
          status.textContent = isEs
            ? "Introduce un correo válido y acepta recibir las alertas."
            : "Enter a valid email and opt in to receive updates.";
        }
        return;
      }
      if (company && company.value) return;

      submitting = true;
      if (submitButton) submitButton.disabled = true;
      if (status) status.textContent = isEs ? "Guardando…" : "Saving…";

      var attr = getAttribution();
      var cleanRef = attr.source && attr.source !== "direct" ? attr.source : "";
      var isTest = !!(window.ToolPilotTrack && typeof window.ToolPilotTrack.isTestMode === "function" && window.ToolPilotTrack.isTestMode());

      try {
        var response = await fetch(LEAD_ENDPOINT, {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.value.trim(),
            consent: true,
            company: "",
            source: isTest ? sanitizeSource("test_" + sourceName) : sourceName,
            locale: (document.documentElement.lang || "en").slice(0, 10),
            referrer: cleanRef
          })
        });
        var result = await response.json();
        if (!response.ok || !result.ok) throw new Error("capture_failed");
        if (status) {
          status.textContent = isEs
            ? "Solicitud guardada. Para confirmar las alertas, envía un correo desde la misma dirección a " + MAILBOX + " con asunto CONFIRM TOOLPILOT WATCHLIST."
            : "Request saved. To confirm alerts, email " + MAILBOX + " from the same address with subject CONFIRM TOOLPILOT WATCHLIST.";
        }
        form.reset();
        track("lead_submit", sourceName);
      } catch (_) {
        if (status) {
          status.textContent = isEs
            ? "No hemos podido guardar el correo. Inténtalo más tarde; las herramientas siguen disponibles sin registro."
            : "We could not save your email. Please try again later; all free tools remain available without signup.";
        }
      } finally {
        submitting = false;
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  function init() {
    document.querySelectorAll("form[data-toolpilot-gift]").forEach(bindGiftForm);
    document.querySelectorAll("form[data-toolpilot-watchlist]").forEach(bindWatchlistForm);
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
    else init();
  }
})();
