(function(){
"use strict";
var button=document.getElementById("confirm"),status=document.getElementById("status"),download=document.getElementById("download");
var token=location.hash.slice(1);
if(location.hash)history.replaceState(null,"",location.pathname);
if(!/^[a-f0-9]{64}$/.test(token)){status.textContent="This confirmation link is incomplete or invalid. Please request a new link from ToolPilot Guide.";return;}
status.textContent="Your link is ready. Confirm below to unlock your download.";
button.disabled=false;
button.addEventListener("click",async function(){
 if(button.disabled)return;button.disabled=true;status.textContent="Confirming your request…";
 try{
 const r=await fetch("https://rjgpwcmfgdkmlplifwck.supabase.co/functions/v1/toolpilot-gift-confirm",{method:"POST",mode:"cors",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:token})});
 const body=await r.json();
 if(!r.ok||!body.ok){if(r.status===404||r.status===400){status.textContent="This link is invalid or expired. Please request a new confirmation email.";return;}throw new Error("temporary failure");}
 const url=new URL(body.download_url);
 if(url.origin!=="https://rjgpwcmfgdkmlplifwck.supabase.co"||!url.pathname.startsWith("/storage/v1/object/sign/toolpilot-private-gifts/"))throw new Error("invalid download");
 download.href=url.href;download.hidden=false;button.hidden=true;status.textContent="Email confirmed. Your private decision kit is ready to download.";token="";
 }catch(_){status.textContent="We could not complete your request. Please try again.";button.disabled=false;}
});
})();