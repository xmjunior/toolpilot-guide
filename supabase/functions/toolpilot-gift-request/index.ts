// ToolPilot Guide — Automated Exclusive Gift Request (Double Opt-In, Zero mailto)
// Separates required gift_consent from strictly optional marketing_consent.
// Sends 1-click confirmation link via authorized free transactional provider (BREVO_API_KEY or RESEND_API_KEY).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGIN = "https://toolpilot-guide.onrender.com";
const DEFAULT_FROM_EMAIL = "toolpilotguide.global@gmail.com";
const DEFAULT_FROM_NAME = "ToolPilot Guide";

function corsHeaders(origin: string | null) {
  const allow = origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "X-Content-Type-Options": "nosniff",
  };
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sendConfirmationEmail(params: {
  to: string;
  confirmUrl: string;
  locale: string;
  giftTrack: string;
  marketingConsent: boolean;
}) {
  const isEs = params.locale.toLowerCase().startsWith("es");
  const fromEmail = Deno.env.get("GIFT_FROM_EMAIL") || DEFAULT_FROM_EMAIL;
  const fromName = Deno.env.get("GIFT_FROM_NAME") || DEFAULT_FROM_NAME;
  const trackLabel = params.giftTrack === "saas-audit-kit"
    ? (isEs ? "Guía Empresarial de Renovación y Solapamiento SaaS 2026" : "2026 Business SaaS Renewal & Overlap Playbook")
    : (isEs ? "Kit de Costes, Stripe y Migración de Newsletters 2026" : "2026 Newsletter Fee, Stripe & Migration Decision Kit");

  const subject = isEs
    ? "Confirma tu correo para descargar tu Kit Exclusivo de ToolPilot"
    : "Confirm your email to unlock your private ToolPilot Decision Kit";

  const marketingNote = params.marketingConsent
    ? (isEs
        ? "También seleccionaste recibir alertas comerciales opcionales; solo se activarán tras pulsar el enlace."
        : "You also opted into optional deal alerts; they will only activate after you click the confirmation link.")
    : (isEs
        ? "No activaste alertas comerciales: solo recibirás este enlace de confirmación para tu kit."
        : "You did not opt into marketing emails: this email is strictly for one-time delivery of your requested kit.");

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#142047;line-height:1.55">
      <h2 style="color:#006b75">${isEs ? "Confirma tu solicitud de regalo exclusivo" : "Confirm your private gift request"}</h2>
      <p>${isEs ? "Has solicitado:" : "You requested:"} <strong>${trackLabel}</strong>.</p>
      <p>${isEs ? "Pulsa el botón para confirmar tu dirección y obtener acceso privado temporal (el enlace caduca en 24 horas):" : "Click below to confirm your email address and unlock your private time-limited download (link expires in 24 hours):"}</p>
      <p style="margin:22px 0"><a href="${params.confirmUrl}" style="display:inline-block;background:#007d87;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${isEs ? "Confirmar y descargar mi kit privado" : "Confirm email &amp; open private kit"}</a></p>
      <p style="font-size:13px;color:#465774">${marketingNote}</p>
      <p style="font-size:12px;color:#53617c">${isEs ? "Si no solicitaste este recurso, ignora este mensaje. Baja o consultas: toolpilotguide.global@gmail.com" : "If you did not request this kit, simply ignore this email. Unsubscribe or questions: toolpilotguide.global@gmail.com"}</p>
    </div>`;

  const brevoKey = Deno.env.get("BREVO_API_KEY");
  if (brevoKey) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": brevoKey, "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: params.to }],
        subject,
        htmlContent: html,
      }),
    });
    if (!r.ok) {
      const txt = await r.text();
      throw new Error("brevo_send_failed:" + r.status + ":" + txt.slice(0, 120));
    }
    return "brevo";
  }

  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (resendKey) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [params.to],
        subject,
        html,
      }),
    });
    if (!r.ok) {
      const txt = await r.text();
      throw new Error("resend_send_failed:" + r.status + ":" + txt.slice(0, 120));
    }
    return "resend";
  }

  throw new Error("email_provider_not_configured");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers });
  }
  if (req.method === "GET") {
    const configured = Boolean(Deno.env.get("BREVO_API_KEY") || Deno.env.get("RESEND_API_KEY"));
    return new Response(
      JSON.stringify({ ok: true, service: "toolpilot-gift-request", version: "1", email_configured: configured }),
      { status: 200, headers }
    );
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "method_not_allowed" }), { status: 405, headers });
  }
  if (origin && origin !== ALLOWED_ORIGIN) {
    return new Response(JSON.stringify({ ok: false, error: "forbidden_origin" }), { status: 403, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "invalid_json" }), { status: 400, headers });
  }

  // Honeypot check
  if (typeof body.company === "string" && body.company.trim() !== "") {
    return new Response(JSON.stringify({ ok: true, mode: "automated_email" }), { status: 200, headers });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const giftConsent = body.gift_consent === true;
  const marketingConsent = body.marketing_consent === true;
  const giftTrack = body.gift_track === "saas-audit-kit" ? "saas-audit-kit" : "newsletter-kit";
  const locale = typeof body.locale === "string" ? body.locale.slice(0, 10) : "en";
  const source = typeof body.source === "string" ? body.source.replace(/[^a-z0-9:._-]/gi, "").slice(0, 80) : "exclusive-gift";
  const referrer = typeof body.referrer === "string" ? body.referrer.replace(/[^a-z0-9._-]/gi, "").slice(0, 80) : "";
  const isTest = body.is_test === true || source.startsWith("test_");

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) {
    return new Response(JSON.stringify({ ok: false, error: "invalid_email" }), { status: 400, headers });
  }
  if (!giftConsent) {
    return new Response(JSON.stringify({ ok: false, error: "gift_consent_required" }), { status: 400, headers });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceKey);

  // Check suppression list first
  const { data: suppressed } = await supabase
    .from("toolpilot_email_suppressions")
    .select("email")
    .eq("email", email)
    .maybeSingle();

  if (suppressed) {
    return new Response(JSON.stringify({ ok: false, error: "email_suppressed" }), { status: 400, headers });
  }

  // Rate-limit: max 3 requests per email in last 60 minutes
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count: recentCount } = await supabase
    .from("toolpilot_gift_requests")
    .select("id", { count: "exact", head: true })
    .eq("email", email)
    .gte("created_at", oneHourAgo);

  if ((recentCount || 0) >= 3) {
    return new Response(JSON.stringify({ ok: false, error: "rate_limited" }), { status: 429, headers });
  }

  const token = generateToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { error: insertErr } = await supabase.from("toolpilot_gift_requests").insert({
    email,
    gift_track: giftTrack,
    source: isTest && !source.startsWith("test_") ? `test_${source}` : source,
    locale,
    referrer,
    gift_consent: true,
    marketing_consent: marketingConsent,
    token_hash: tokenHash,
    token_expires_at: expiresAt,
    is_test: isTest,
  });

  if (insertErr) {
    return new Response(JSON.stringify({ ok: false, error: "storage_error" }), { status: 500, headers });
  }

  // Optional separate marketing opt-in recorded strictly as pending (unconfirmed until link clicked)
  if (marketingConsent) {
    await supabase.from("toolpilot_leads").insert({
      email,
      consent: true,
      source: isTest ? `test_gift-optin:${giftTrack}` : `gift-optin:${giftTrack}`,
      locale,
      referrer,
      confirmed_at: null,
    });
  }

  const confirmUrl = `${supabaseUrl}/functions/v1/toolpilot-gift-confirm?token=${encodeURIComponent(token)}`;
  try {
    const provider = await sendConfirmationEmail({
      to: email,
      confirmUrl,
      locale,
      giftTrack,
      marketingConsent,
    });
    return new Response(JSON.stringify({ ok: true, mode: "automated_email", provider }), { status: 200, headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "send_failed";
    return new Response(JSON.stringify({ ok: false, error: msg }), { status: 502, headers });
  }
});
