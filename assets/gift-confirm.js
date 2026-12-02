(function(){
"use strict";
var button=document.getElementById("confirm"),status=document.getElementById("status"),download=document.getElementById("download");
var es=new URLSearchParams(location.search).get("lang")==="es";
function t(en,spanish){return es?spanish:en;}
if(es){
 document.documentElement.lang="es";
 document.title="Confirma tu kit privado | ToolPilot Guide";
 document.getElementById("eyebrow").textContent="KIT PRIVADO";
 document.getElementById("heading").textContent="Confirma tu correo electrónico";
 document.getElementById("intro").textContent="Pulsa el botón para confirmar tu dirección y acceder al enlace privado de descarga.";
 document.getElementById("notice").textContent="Solo se confirman los permisos que elegiste al solicitar el kit. El enlace de descarga caduca en 10 minutos.";
 button.textContent="Confirmar correo y acceder al kit";
}
var token=location.hash.slice(1);
if(location.hash)history.replaceState(null,"",location.pathname+location.search);
if(!/^[a-f0-9]{64}$/.test(token)){status.textContent=t("This confirmation link is incomplete or invalid. Please request a new link from ToolPilot Guide.","Este enlace está incompleto o no es válido. Solicita uno nuevo en ToolPilot Guide.");return;}
status.textContent=t("Your link is ready. Confirm below to unlock your download.","Tu enlace está listo. Confirma para desbloquear la descarga.");
button.disabled=false;
button.addEventListener("click",async function(){
 if(button.disabled)return;button.disabled=true;status.textContent=t("Confirming your request…","Confirmando tu solicitud…");
 try{
 const r=await fetch("https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-gift-confirm",{method:"POST",mode:"cors",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:token})});
 const body=await r.json();
 if(!r.ok||!body.ok){if(r.status===404||r.status===400){status.textContent=t("This link is invalid or expired. Please request a new confirmation email.","Este enlace no es válido o ha caducado. Solicita un nuevo correo de confirmación.");return;}throw new Error("temporary failure");}
 const url=new URL(body.download_url);
 if(url.origin!=="https://rjgpwcmfgdkmlplifwck.supabase.co"||!url.pathname.startsWith("/storage/v1/object/sign/toolpilot-private-gifts/"))throw new Error("invalid download");
 const link=document.createElement("a");link.className="btn";link.href=url.href;link.rel="noopener noreferrer";link.textContent=t("Download private decision kit","Descargar kit privado");download.replaceChildren(link);button.remove();status.textContent=t("Email confirmed. Your private decision kit is ready to download.","Correo confirmado. Tu kit privado está listo para descargar.");token="";
 }catch(_){status.textContent=t("We could not complete your request. Please try again.","No hemos podido completar la solicitud. Inténtalo de nuevo.");button.disabled=false;}
});
})();