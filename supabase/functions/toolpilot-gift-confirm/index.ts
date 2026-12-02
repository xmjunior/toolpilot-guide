// ToolPilot: GET is read-only. Explicit POST confirms an emailed random bearer token.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
const ORIGIN="https://toolpilot-guide.onrender.com";
const headers={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"content-type","Vary":"Origin","Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
function json(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers});}
async function hash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method==="GET")return json({ok:true,service:"toolpilot-gift-confirm",version:2,confirmation:"explicit_post"});
 if(req.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);
 if(req.headers.get("origin")!==ORIGIN)return json({ok:false,error:"forbidden_origin"},403);
 if(!req.headers.get("content-type")?.includes("application/json"))return json({ok:false,error:"invalid_content_type"},415);
 let token="";
 try{const raw=await req.text();if(raw.length>256)return json({ok:false,error:"invalid_link"},400);const b=JSON.parse(raw);token=typeof b?.token==="string"?b.token:"";}catch{return json({ok:false,error:"invalid_link"},400);}
 if(!/^[a-f0-9]{64}$/.test(token))return json({ok:false,error:"invalid_link"},400);
 const tokenHash=await hash(token);
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
 const {data:row,error:lookupError}=await db.from("toolpilot_gift_requests").select("id,email,token_expires_at,email_sent_at,gift_consent").eq("token_hash",tokenHash).maybeSingle();
 if(lookupError)return json({ok:false,error:"temporarily_unavailable"},503);
 if(!row||!row.email_sent_at||!row.gift_consent||Date.parse(row.token_expires_at)<=Date.now())return json({ok:false,error:"invalid_or_expired"},404);
 const {data:suppressed,error:suppressionError}=await db.from("toolpilot_email_suppressions").select("email").eq("email",row.email).maybeSingle();
 if(suppressionError)return json({ok:false,error:"temporarily_unavailable"},503);
 if(suppressed)return json({ok:false,error:"invalid_or_expired"},404);
 const {data:signed,error:signError}=await db.storage.from("toolpilot-private-gifts").createSignedUrl("toolpilot-exclusive-decision-kit-v2.html",600,{download:"ToolPilot-Decision-Kit.html"});
 if(signError||!signed?.signedUrl)return json({ok:false,error:"download_unavailable"},503);
 const {data:confirmed,error:finalizeError}=await db.rpc("toolpilot_finalize_gift_request",{p_hash:tokenHash});
 if(finalizeError)return json({ok:false,error:"temporarily_unavailable"},503);
 if(!confirmed)return json({ok:false,error:"invalid_or_expired"},404);
 return json({ok:true,download_url:signed.signedUrl,expires_in:600});
});