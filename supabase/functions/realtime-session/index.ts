import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const cors={"Access-Control-Allow-Origin":"https://jakubsikora1-arch.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return Response.json({error:"Method not allowed"},{status:405,headers:cors});
 const origin=req.headers.get("origin");if(origin&&origin!=="https://jakubsikora1-arch.github.io")return Response.json({error:"Origin not allowed"},{status:403,headers:cors});
 const key=Deno.env.get("OPENAI_API_KEY");if(!key)return Response.json({error:"OPENAI_API_KEY is not configured"},{status:503,headers:cors});
 try{
  const upstream=await fetch("https://api.openai.com/v1/realtime/client_secrets",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({expires_after:{anchor:"created_at",seconds:600},session:{type:"realtime",model:"gpt-realtime-2.1",audio:{input:{turn_detection:{type:"server_vad"},transcription:{model:"gpt-4o-mini-transcribe",language:"cs"}},output:{voice:"marin"}}}})});
  const data=await upstream.json();if(!upstream.ok)return Response.json({error:"Realtime token creation failed",details:data},{status:502,headers:cors});
  return Response.json({value:data.value,expires_at:data.expires_at},{headers:cors});
 }catch{return Response.json({error:"Unable to contact OpenAI Realtime API"},{status:502,headers:cors})}
});