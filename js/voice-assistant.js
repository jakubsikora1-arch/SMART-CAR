const $=id=>document.getElementById(id),cfg=window.OBD_ASSISTANT_CONFIG||{};
let pc=null,dc=null,mic=null,audio=null,active=false,destination="";
const instructions="Jsi hlasový operátor aplikace OBD SMART. Mluv česky, stručně. Používej pouze dostupné funkce. Spotřeba: aktuální=current, průměrná=average, volnoběh=idle. Navigaci vždy připrav nástrojem navigate_to; uživatel následně vybere Apple Maps nebo Google Maps. Rádio vybírej pouze ze seznamu. Apple Music otevře vyhledávání, ale nemusí automaticky spustit skladbu. Nikdy neovládej ECU ani vozidlo. Nikdy netvrď, že akce uspěla, pokud nástroj vrátí chybu.";
const tools=[
{type:"function",name:"set_consumption_view",description:"Přepni zobrazení spotřeby.",parameters:{type:"object",properties:{mode:{type:"string",enum:["current","average","idle"]}},required:["mode"]}},
{type:"function",name:"play_radio",description:"Spusť dostupnou rozhlasovou stanici.",parameters:{type:"object",properties:{station:{type:"string",enum:["KISS","Evropa 2","SPIN","Radiožurnál","ČRo Dvojka","Frekvence 1"]}},required:["station"]}},
{type:"function",name:"navigate_to",description:"Připrav hlasem zadaný cíl navigace. Uživatel zvolí mapovou aplikaci.",parameters:{type:"object",properties:{destination:{type:"string"}},required:["destination"]}},
{type:"function",name:"play_apple_music",description:"Otevři vyhledávání Apple Music pro interpreta, album nebo skladbu.",parameters:{type:"object",properties:{query:{type:"string"}},required:["query"]}},
{type:"function",name:"stop_radio",description:"Zastav internetové rádio.",parameters:{type:"object",properties:{},required:[]}}
];
function status(s){$("voiceStatus").textContent=s}
function activeUI(v){active=v;$("voiceButton").setAttribute("aria-pressed",String(v));$("voiceStart").setAttribute("aria-pressed",String(v));$("voiceStart").innerHTML=v?"■ Ukončit poslech":"🎙 Spustit poslech"}
function send(x){if(dc?.readyState==="open")dc.send(JSON.stringify(x))}
function tool(name,args){
 const app=window.OBDSMART;if(!app)throw Error("Ovládání aplikace není dostupné.");
 if(name==="set_consumption_view"){if(!app.setConsumptionView(args.mode))throw Error("Neplatný režim spotřeby.");return{ok:true}}
 if(name==="play_radio"){if(!app.playRadio(args.station))throw Error("Stanice není v seznamu.");return{ok:true}}
 if(name==="navigate_to"){destination=String(args.destination||"").trim();if(!destination)throw Error("Chybí cíl.");$("mapChoiceTitle").textContent="Kam navigovat: "+destination;$("mapChoice").hidden=false;status("Vyber Apple Maps nebo Google Maps.");return{ok:true,awaiting_map_choice:true}}
 if(name==="play_apple_music"){app.openAppleMusic(args.query);return{ok:true,notice:"Otevřelo se vyhledávání Apple Music; automatické přehrání nemusí být dostupné."}}
 if(name==="stop_radio"){$("radioStop").click();return{ok:true}}
 throw Error("Nepovolená funkce.");
}
function onEvent(e){
 let x;try{x=JSON.parse(e.data)}catch{return}
 if(x.type==="input_audio_buffer.speech_started")status("Naslouchám…");
 if(x.type==="input_audio_buffer.speech_stopped")status("Vyhodnocuji příkaz…");
 if(x.type==="response.audio_transcript.delta"||x.type==="response.output_audio_transcript.delta")$("voiceTranscript").textContent+=x.delta||"";
 if(x.type==="response.audio_transcript.done"||x.type==="response.output_audio_transcript.done")if(x.transcript)$("voiceTranscript").textContent=x.transcript;
 if(x.type==="response.function_call_arguments.done"){
  let args={};try{args=JSON.parse(x.arguments||"{}")}catch{}
  let result;try{result=tool(x.name,args)}catch(err){result={ok:false,error:err.message}}
  send({type:"conversation.item.create",item:{type:"function_call_output",call_id:x.call_id,output:JSON.stringify(result)}});
  send({type:"response.create"});status(result.ok?"Příkaz zpracován.":result.error);
 }
 if(x.type==="response.done")status("Připraven – můžeš zadat další příkaz.");
 if(x.type==="error")status("Chyba Realtime: "+(x.error?.message||"neznámá chyba"));
}
async function start(){
 if(active){stop();return}
 if(!cfg.tokenEndpoint||!cfg.supabaseAnonKey){status("Chybí konfigurace serveru. Viz docs/VOICE_ASSISTANT_SETUP.md.");return}
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){status("Bluefy neposkytuje mikrofon nebo WebRTC.");return}
 try{
  status("Připravuji hlasové spojení…");$("voiceTranscript").textContent="Připojuji OpenAI Realtime…";
  const tr=await fetch(cfg.tokenEndpoint,{method:"POST",headers:{"Content-Type":"application/json","apikey":cfg.supabaseAnonKey,"Authorization":"Bearer "+cfg.supabaseAnonKey},body:"{}"});
  if(!tr.ok)throw Error("Token server HTTP "+tr.status);
  const t=await tr.json(),key=t.value||t.client_secret?.value;if(!key)throw Error("Server nevrátil krátkodobý token.");
  mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  pc=new RTCPeerConnection();audio=document.createElement("audio");audio.autoplay=true;audio.playsInline=true;audio.hidden=true;document.body.append(audio);
  pc.ontrack=e=>{audio.srcObject=e.streams[0];audio.play().catch(()=>status("Povol přehrávání zvuku."))};
  mic.getTracks().forEach(track=>pc.addTrack(track,mic));
  dc=pc.createDataChannel("oai-events");dc.onmessage=onEvent;dc.onopen=()=>{activeUI(true);status("Připojeno. Mluv nyní.");$("voiceTranscript").textContent="Jsem připraven."};
  const offer=await pc.createOffer();await pc.setLocalDescription(offer);
  const answer=await fetch("https://api.openai.com/v1/realtime/calls",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/sdp"},body:offer.sdp});
  if(!answer.ok)throw Error("OpenAI Realtime HTTP "+answer.status);
  await pc.setRemoteDescription({type:"answer",sdp:await answer.text()});
  dc.addEventListener("open",()=>send({type:"session.update",session:{instructions,tools,tool_choice:"auto",audio:{input:{turn_detection:{type:"server_vad"},transcription:{model:"gpt-4o-mini-transcribe",language:"cs"}},output:{voice:"marin"}}}}),{once:true});
 }catch(e){console.error("[OBD Voice]",e);status(e.message);stop()}
}
function stop(){
 if(dc){try{dc.close()}catch{}dc=null}if(pc){try{pc.close()}catch{}pc=null}
 if(mic){mic.getTracks().forEach(t=>t.stop());mic=null}if(audio){audio.pause();audio.srcObject=null;audio.remove();audio=null}
 activeUI(false);
}
$("voiceButton").addEventListener("click",()=>{$("voicePanel").hidden=false;void start()});
$("voiceStart").addEventListener("click",()=>active?stop():void start());
$("voiceClose").addEventListener("click",()=>{$("voicePanel").hidden=true;stop()});
$("voiceAppleMaps").addEventListener("click",()=>{if(!destination)return;window.OBDSMART.openNavigation(destination,"apple");$("mapChoice").hidden=true;status("Otevírám Apple Maps.")});
$("voiceGoogleMaps").addEventListener("click",()=>{if(!destination)return;window.OBDSMART.openNavigation(destination,"google");$("mapChoice").hidden=true;status("Otevírám Google Maps.")});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&active){stop();status("Hlasová relace ukončena při opuštění aplikace.")}});
