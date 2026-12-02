// ToolPilot Guide — Automated Exclusive Gift Confirmation & Private Storage Delivery
// Verifies cryptographic SHA-256 token, marks confirmed_at + delivered_at, confirms optional marketing_consent separately,
// and mints a short-lived (10 min) signed URL from private Supabase Storage bucket `toolpilot-private-gifts`.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PRIVATE_BUCKET = "toolpilot-private-gifts";
const PRIVATE_OBJECT_PATH = "toolpilot-exclusive-decision-kit-v2.html";
const SIGNED_URL_TTL_SECONDS = 600;

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function htmlPage(title: string, bodyHtml: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} | ToolPilot Guide</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#f7faff;color:#142047;margin:0;padding:32px 16px;line-height:1.6}main{max-width:600px;margin:0 auto;background:#fff;border:1px solid #d5e3f5;border-radius:16px;padding:28px;box-shadow:0 12px 32px rgba(20,32,71,.08)}h1{font-size:24px;margin:0 0 12px;color:#006b75}.btn{display:inline-block;background:#007d87;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;margin:14px 0}.muted{font-size:13px;color:#465774}</style></head><body><main>${bodyHtml}</main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      },
    }
  );
}

Deno.serve(async (req) => {
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const url = new URL(req.url);
  const token = (url.searchParams.get("token") || "").trim();
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    return htmlPage(
      "Invalid confirmation link",
      `<h1>Invalid confirmation link</h1><p>This link is incomplete or invalid. Request a fresh link on <a href="https://toolpilot-guide.onrender.com/free-tools.html#exclusive-gift">ToolPilot Guide</a>.</p>`,
      400
    );
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const tokenHash = await sha256Hex(token);
  const { data: row, error } = await supabase
    .from("toolpilot_gift_requests")
    .select("*")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (error || !row) {
    return htmlPage(
      "Link not found",
      `<h1>Confirmation link not found</h1><p>Please request a new confirmation email at <a href="https://toolpilot-guide.onrender.com/free-tools.html#exclusive-gift">ToolPilot Guide</a>.</p>`,
      404
    );
  }

  const isEs = String(row.locale || "en").toLowerCase().startsWith("es");
  const nowIso = new Date().toISOString();

  if (new Date(row.token_expires_at).getTime() < Date.now()) {
    return htmlPage(
      isEs ? "Enlace caducado" : "Confirmation link expired",
      `<h1>${isEs ? "Este enlace ha caducado" : "This confirmation link has expired"}</h1><p>${isEs ? "Por seguridad los enlaces de acceso privado caducan a las 24 horas. Solicita uno nuevo en " : "For security, private download links expire after 24 hours. Request a fresh link on "}<a href="https://toolpilot-guide.onrender.com/free-tools.html#exclusive-gift">ToolPilot Guide</a>.</p>`,
      410
    );
  }

  // Verify email is not suppressed
  const { data: suppressed } = await supabase
    .from("toolpilot_email_suppressions")
    .select("email")
    .eq("email", row.email)
    .maybeSingle();

  if (suppressed) {
    return htmlPage(
      isEs ? "Dirección suprimida" : "Email suppressed",
      `<h1>${isEs ? "Solicitud bloqueada" : "Request unavailable"}</h1><p>${isEs ? "Esta dirección consta como dada de baja." : "This email address is on our suppression list."}</p>`,
      403
    );
  }

  // Mark gift request confirmed & delivered
  await supabase
    .from("toolpilot_gift_requests")
    .update({ confirmed_at: row.confirmed_at || nowIso, delivered_at: nowIso })
    .eq("id", row.id);

  // Only confirm optional marketing opt-in if the requester explicitly checked marketing_consent
  if (row.marketing_consent === true) {
    await supabase
      .from("toolpilot_leads")
      .update({ confirmed_at: nowIso })
      .eq("email", row.email)
      .eq("consent", true)
      .is("confirmed_at", null);
  }

  // Generate short-lived (10 min) signed URL from PRIVATE Supabase Storage bucket
  const { data: signed, error: signErr } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .createSignedUrl(PRIVATE_OBJECT_PATH, SIGNED_URL_TTL_SECONDS, {
      download: "ToolPilot-Exclusive-Decision-Kit-2026.html",
    });

  if (signErr || !signed?.signedUrl) {
    return htmlPage(
      isEs ? "Error temporal" : "Temporary delivery error",
      `<h1>${isEs ? "Confirmación guardada — error al generar descarga" : "Email confirmed — temporary download error"}</h1><p>${isEs ? "Tu confirmación quedó registrada, pero el archivo privado no pudo firmarse ahora mismo. Escribe a toolpilotguide.global@gmail.com." : "Your confirmation was recorded, but the private file could not be signed right now. Please contact toolpilotguide.global@gmail.com."}</p>`,
      500
    );
  }

  const marketingText = row.marketing_consent
    ? (isEs ? "También has confirmado recibir alertas opcionales de ofertas y guías (puedes darte de baja en cualquier momento)." : "Your optional deal-alerts opt-in is also confirmed (unsubscribe anytime).")
    : (isEs ? "No has activado alertas comerciales: no recibirás correos de marketing." : "Marketing alerts were not selected: you will not receive promotional emails.");

  return htmlPage(
    isEs ? "Confirmación completada" : "Email confirmed",
    `<h1>${isEs ? "Correo confirmado · Tu kit privado está listo" : "Email confirmed · Your private kit is ready"}</h1>
     <p>${isEs ? "Gracias por confirmar tu dirección. Pulsa el botón para descargar tu copia privada (el enlace temporal caduca en 10 minutos):" : "Thank you for confirming your email. Click below to download your private kit (temporary signed link expires in 10 minutes):"}</p>
     <p><a class="btn" href="${signed.signedUrl}" rel="noopener noreferrer">${isEs ? "Descargar Kit Exclusivo Privado ↓" : "Download Private Decision Kit ↓"}</a></p>
     <p class="muted">${marketingText}</p>
     <p class="muted"><a href="https://toolpilot-guide.onrender.com/">${isEs ? "Volver a ToolPilot Guide" : "Return to ToolPilot Guide"}</a> · toolpilotguide.global@gmail.com</p>`
  );
});
