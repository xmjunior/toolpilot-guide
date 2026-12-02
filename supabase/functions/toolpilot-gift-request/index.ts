// ToolPilot: single-purpose, consent-based transactional email. No secrets in clients.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
const ORIGIN="https://toolpilot-guide.onrender.com";
const MAILBOX="toolpilotguide.global@gmail.com";
const headers={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"content-type","Vary":"Origin","Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function json(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers});}
async function hash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,"0")).join("");}
function clean(value:unknown,fallback=""){return typeof value==="string"&&!value.includes("@")?value.toLowerCase().replace(/[^a-z0-9:._-]/g,"").slice(0,80)||fallback:fallback;}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method==="GET")return json({ok:true,service:"toolpilot-gift-request",version:2,email_configured:!!Deno.env.get("BREVO_API_KEY")});
 if(req.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);
 if(req.headers.get("origin")!==ORIGIN)return json({ok:false,error:"forbidden_origin"},403);
 if(!req.headers.get("content-type")?.includes("application/json"))return json({ok:false,error:"invalid_content_type"},415);
 const key=Deno.env.get("BREVO_API_KEY");
 if(!key)return json({ok:false,error:"temporarily_unavailable"},503);
 let body:Record<string,unknown>;
 try{const raw=await req.text();if(raw.length>4096)return json({ok:false,error:"too_large"},413);body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))throw Error("invalid");}catch{return json({ok:false,error:"invalid_request"},400);}
 if(body.company)return json({ok:false,error:"invalid_request"},400);
 const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
 if(email.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)||body.gift_consent!==true)return json({ok:false,error:"invalid_request"},400);
 const track=body.gift_track==="saas-audit-kit"?"saas-audit-kit":"newsletter-kit";
 const locale=String(body.locale||"").toLowerCase().startsWith("es")?"es":"en";
 const es=locale==="es", marketing=body.marketing_consent===true;
 const source=clean(body.source,"exclusive-gift"), test=body.is_test===true||source.startsWith("test_");
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
 const {data:id,error:reserveError}=await db.rpc("toolpilot_reserve_gift_request",{p_email:email,p_track:track,p_source:test&&!source.startsWith("test_")?"test_"+source:source,p_locale:locale,p_referrer:clean(body.referrer),p_marketing:marketing,p_hash:await hash(token),p_test:test});
 if(reserveError){console.error("gift_reservation_failed",reserveError.code);return json({ok:false,error:"temporarily_unavailable"},503);}
 if(!id)return json({ok:false,error:"request_unavailable"},429);
 const url=ORIGIN+"/gift-confirm.html"+(es?"?lang=es":"")+"#"+token;
 const title=es?"Tu kit privado de ToolPilot Guide":"Your private ToolPilot Guide Decision Kit";
 const resource=track==="saas-audit-kit"?(es?"Guía de renovación y costes SaaS":"Business SaaS Renewal Playbook"):(es?"Kit de costes y migración de newsletters":"Newsletter Fee & Migration Kit");
 const intro=es?"Gracias por solicitar nuestro recurso de decisión. Hemos preparado una guía práctica para ayudarte a comparar costes y tomar decisiones de software con más información.":"Thank you for requesting our decision resource. We have prepared a practical guide to help you compare costs and make better-informed software decisions.";
 const action=es?"Confirmar mi correo y acceder al kit":"Confirm my email & access the kit";
 const instruction=es?"Abre el enlace y pulsa el botón de confirmación. Es válido durante 24 horas.":"Open the link and select the confirmation button. Your link is valid for 24 hours.";
 const consent=marketing?(es?"También elegiste recibir nuestras comunicaciones opcionales. Solo se activarán cuando confirmes. Puedes darte de baja en cualquier momento.":"You also selected optional buying-guide updates. These will only be activated after confirmation. You may unsubscribe at any time."):(es?"Este mensaje corresponde únicamente al recurso que solicitaste. No has autorizado comunicaciones comerciales.":"This email relates only to the resource you requested. You have not opted into marketing emails.");
 const ignore=es?"Si no solicitaste este recurso, puedes ignorar este mensaje.":"If you did not request this resource, you may ignore this message.";
 const html='<div style="max-width:590px;margin:auto;font:16px/1.6 Arial,sans-serif;color:#142047"><div style="border-bottom:3px solid #007d87;padding:14px 0;font-size:21px;font-weight:700">ToolPilot Guide</div><h1 style="font-size:24px">'+title+'</h1><p>'+intro+'</p><p><strong>'+resource+'</strong></p><p>'+instruction+'</p><p style="margin:25px 0"><a href="'+url+'" style="display:inline-block;background:#007d87;color:white;padding:13px 21px;border-radius:8px;text-decoration:none;font-weight:700">'+action+'</a></p><p style="font-size:14px">'+consent+'</p><p>'+ (es?"Atentamente,":"Kind regards,") +'</p><table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:16px;font-family:Arial,sans-serif;color:#142047"><tr><td style="padding-right:12px;vertical-align:middle"><img src="https://raw.githubusercontent.com/xmjunior/toolpilot-guide/8b3791ac7d75715bf900838c8b6926a36e595fa0/assets/toolpilot-email-logo.png" width="56" height="56" alt="ToolPilot Guide" style="display:block;border:0"></td><td style="font-size:14px;line-height:1.5"><strong>ToolPilot Guide</strong><br>Belmonte Digital Projects<br><a href="mailto:'+MAILBOX+'">'+MAILBOX+'</a><br><a href="'+ORIGIN+'/">toolpilot-guide.onrender.com</a></td></tr></table><hr style="border:0;border-top:1px solid #d5e3f5"><p style="font-size:12px;color:#53617c">'+ignore+' <a href="'+ORIGIN+(es?'/es/privacidad.html':'/privacy.html')+'">'+(es?"Privacidad":"Privacy policy")+'</a></p></div>';
 const plain=[title,intro,resource,instruction,url,consent,es?"Atentamente,":"Kind regards,","ToolPilot Guide — Belmonte Digital Projects",MAILBOX,ORIGIN,ignore].join("\n\n");
 try{
 const response=await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":key,"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({sender:{name:"ToolPilot Guide",email:MAILBOX},replyTo:{name:"ToolPilot Guide",email:MAILBOX},to:[{email,contactPixelTrackingConsent:false}],subject:title,htmlContent:html,textContent:plain,tags:[test?"toolpilot-qa":"toolpilot-gift-confirmation"]})});
 if(!response.ok){console.error("brevo_rejected",response.status);return json({ok:false,error:"email_unavailable"},502);}
 const result=await response.json();
 if(typeof result.messageId!=="string"||!result.messageId)return json({ok:false,error:"email_unavailable"},502);
 const {error}=await db.from("toolpilot_gift_requests").update({email_sent_at:new Date().toISOString(),provider_message_id:result.messageId.slice(0,250)}).eq("id",id);
 if(error){console.error("gift_send_record_failed",error.code);return json({ok:false,error:"temporarily_unavailable"},503);}
 return json({ok:true,mode:"automated_email",status:"accepted"},202);
 }catch{console.error("gift_email_failed");return json({ok:false,error:"email_unavailable"},502);}
});