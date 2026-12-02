/* ToolPilot Guide — consent-based watchlist & exclusive gift request with effective 2-step confirmation.
 * Saves request to Supabase toolpilot-lead-capture, then guides the requester through explicit email confirmation
 * (both mailto: link and one-click copy fallback for webmail users). Never gates free calculators.
 */
(function () {
  "use strict";
  var LEAD_ENDPOINT = "https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-lead-capture";
  var EVENT_ENDPOINT = "https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-event";
  var MAILBOX = "toolpilotguide.global@gmail.com";
  var isEs = (document.documentElement.lang || "en").toLowerCase().startsWith("es");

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

  function makeRefCode(prefix) {
    var seed = ((Date.now() % 1679616).toString(36) + Math.floor(Math.random() * 1296).toString(36)).toUpperCase().slice(0, 6);
    while (seed.length < 6) seed = "0" + seed;
    return prefix + "-" + seed;
  }

  function sanitizeSource(raw) {
    return String(raw || "watchlist").toLowerCase().replace(/[^a-z0-9:._-]/g, "").slice(0, 80) || "watchlist";
  }

  function bindForm(form) {
    if (form.dataset.tpBound === "1") return;
    form.dataset.tpBound = "1";

    var status = form.querySelector("[data-status]");
    var submitButton = form.querySelector('button[type="submit"],input[type="submit"]');
    var isGift = form.hasAttribute("data-toolpilot-gift") || form.getAttribute("data-kind") === "gift";
    var submitting = false;

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (submitting) return;

      var email = form.querySelector('input[type="email"]');
      var consent = form.querySelector('input[name="consent"]');
      var company = form.querySelector('input[name="company"]');
      var trackSelect = form.querySelector('select[name="gift_track"]');
      var baseSource = sanitizeSource(form.getAttribute("data-source") || (isGift ? "exclusive-gift" : "watchlist"));
      var selectedTrack = trackSelect && trackSelect.value ? sanitizeSource(trackSelect.value) : "";
      var sourceName = selectedTrack ? sanitizeSource(baseSource + ":" + selectedTrack) : baseSource;
      var giftTitle = form.getAttribute("data-gift-name") || (isEs ? "Kit de Decisión SaaS y Newsletters 2026" : "2026 Newsletter & SaaS Decision Kit");

      if (!email || !email.value.trim() || !email.checkValidity() || !consent || !consent.checked) {
        if (status) {
          status.textContent = isEs
            ? "Introduce un correo válido y marca la casilla de consentimiento."
            : "Enter a valid email address and check the consent box.";
        }
        return;
      }
      if (company && company.value) return;

      submitting = true;
      if (submitButton) submitButton.disabled = true;
      if (status) status.textContent = isEs ? "Guardando solicitud…" : "Saving request…";

      var attr = getAttribution();
      var cleanRef = attr.source && attr.source !== "direct" ? attr.source : "";
      var isTest = window.ToolPilotTrack && typeof window.ToolPilotTrack.isTestMode === "function" && window.ToolPilotTrack.isTestMode();
      var submittedSource = isTest ? sanitizeSource("test_" + sourceName) : sourceName;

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
            source: submittedSource,
            locale: (document.documentElement.lang || "en").slice(0, 10),
            referrer: cleanRef
          })
        });
        var result = await response.json();
        if (!response.ok || !result.ok) throw new Error("capture_failed");

        var refCode = makeRefCode(isGift ? "TPGIFT" : "TPWL");
        var subject = isGift
          ? "CONFIRM TOOLPILOT GIFT [" + refCode + "]"
          : "CONFIRM TOOLPILOT WATCHLIST [" + refCode + "]";
        var bodyText = isGift
          ? (isEs
              ? "Confirmo mi solicitud (" + refCode + ") para recibir el regalo exclusivo de ToolPilot Guide (" + giftTitle + ", ruta: " + sourceName + ") en esta misma dirección de correo. Entiendo que puedo darme de baja en cualquier momento."
              : "I confirm my request (" + refCode + ") to receive the exclusive ToolPilot Guide gift (" + giftTitle + ", track: " + sourceName + ") at this email address. I understand I can unsubscribe at any time.")
          : (isEs
              ? "Confirmo mi solicitud (" + refCode + ") para recibir alertas verificadas y guías de compra de ToolPilot Guide. Puedo darme de baja en cualquier momento."
              : "I confirm my request (" + refCode + ") to receive verified deal and buying-guide updates from ToolPilot Guide. I can unsubscribe at any time.");

        var mailtoHref = "mailto:" + MAILBOX + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(bodyText);

        if (status) {
          status.textContent = "";
          var box = document.createElement("div");
          box.className = "tp-confirm-box";
          box.style.cssText = "margin-top:12px;padding:14px;border:1px solid #008b92;border-radius:10px;background:#f0fbfa;color:#142047;font-size:14px;line-height:1.5";

          var badge = document.createElement("strong");
          badge.style.cssText = "display:block;color:#006b75;margin-bottom:6px";
          badge.textContent = isGift
            ? (isEs
                ? "Paso 1 de 2 guardado (Ref. " + refCode + ") — Confirma tu correo para activar el envío del regalo"
                : "Step 1 of 2 saved (Ref. " + refCode + ") — Confirm your email to unlock delivery")
            : (isEs
                ? "Paso 1 de 2 guardado (Ref. " + refCode + ") — Falta tu confirmación por correo"
                : "Step 1 of 2 saved (Ref. " + refCode + ") — Email confirmation required");
          box.appendChild(badge);

          var instructions = document.createElement("p");
          instructions.style.cssText = "margin:0 0 10px;color:#263e6a;font-size:13px";
          instructions.textContent = isGift
            ? (isEs
                ? "Para evitar envíos no deseados, solo enviamos el regalo tras recibir tu confirmación desde la misma dirección que acabas de registrar."
                : "To prevent unwanted mail, we only deliver the exclusive kit after receiving your confirmation from the exact email address you entered.")
            : (isEs
                ? "Para completar tu alta, envía la confirmación desde la misma dirección de correo que acabas de registrar. Sin confirmación no enviamos alertas."
                : "Send the confirmation email from the exact address you entered. We never send updates to unconfirmed addresses.");
          box.appendChild(instructions);

          var actions = document.createElement("div");
          actions.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px";

          var confirmLink = document.createElement("a");
          confirmLink.className = "btn";
          confirmLink.href = mailtoHref;
          confirmLink.textContent = isGift
            ? (isEs ? "Paso 2: Confirmar regalo por correo ↗" : "Step 2: Confirm gift by email ↗")
            : (isEs ? "Paso 2: Confirmar por correo ↗" : "Step 2: Confirm by email ↗");
          confirmLink.addEventListener("click", function () {
            track("cta_click", (isGift ? "gift-confirm-mailto:" : "watchlist-confirm-mailto:") + sourceName);
          });
          actions.appendChild(confirmLink);

          var copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "btn btn-outline";
          copyBtn.textContent = isEs ? "Copiar datos para webmail" : "Copy email details for webmail";
          copyBtn.addEventListener("click", async function () {
            var copyText = "To: " + MAILBOX + "\nSubject: " + subject + "\n\n" + bodyText;
            try {
              if (!navigator.clipboard || !window.isSecureContext) throw new Error("no_clipboard");
              await navigator.clipboard.writeText(copyText);
              copyBtn.textContent = isEs ? "Datos copiados ✓" : "Details copied ✓";
            } catch (_) {
              var ta = box.querySelector("textarea");
              if (!ta) {
                ta = document.createElement("textarea");
                ta.readOnly = true;
                ta.rows = 4;
                ta.style.cssText = "width:100%;margin-top:8px;font-size:12px;padding:8px";
                box.appendChild(ta);
              }
              ta.value = copyText;
              ta.focus();
              ta.select();
              copyBtn.textContent = isEs ? "Texto seleccionado para copiar" : "Text selected to copy";
            }
            track("cta_click", (isGift ? "gift-confirm-copy:" : "watchlist-confirm-copy:") + sourceName);
          });
          actions.appendChild(copyBtn);
          box.appendChild(actions);

          var manual = document.createElement("p");
          manual.style.cssText = "margin:0;font-size:12px;color:#465774";
          manual.textContent = isEs
            ? "Manualmente: envía desde tu dirección registrada a " + MAILBOX + " con asunto " + subject + ". Baja en cualquier momento escribiendo con asunto UNSUBSCRIBE TOOLPILOT WATCHLIST."
            : "Manual option: email " + MAILBOX + " from your registered address with subject " + subject + ". Unsubscribe anytime with subject UNSUBSCRIBE TOOLPILOT WATCHLIST.";
          box.appendChild(manual);

          status.appendChild(box);
        }

        form.reset();
        track("lead_submit", sourceName);
      } catch (_) {
        if (status) {
          status.textContent = isEs
            ? "No hemos podido guardar tu solicitud ahora mismo. Inténtalo más tarde; todas las herramientas siguen abiertas sin registro."
            : "We could not save your request right now. Please try again later; all calculators remain open without signup.";
        }
      } finally {
        submitting = false;
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  function init() {
    document.querySelectorAll("form[data-toolpilot-watchlist],form[data-toolpilot-gift]").forEach(bindForm);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
