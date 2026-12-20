import {BleTransport} from "./bluetooth.js";
import {PID,hexPid,parsePidResponse,parseSupportedPids,decodeDtc} from "./obd-parser.js";
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ble=new BleTransport(log);let elm=null,supported=new Set(),values={},pollTimer=null,pollBusy=false,actionBusy=false,pollCycles=0,optionalCursor=0,consMode=0,currentStation=-1,pageSuspended=document.hidden,lastDataAt=0;
const averageSamples=[],sampleKeys=Object.keys(PID);
function log(message){console.info("[OBD SMART]",message)}
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),3000)}
function clock(){$("clock").textContent=new Intl.DateTimeFormat("cs-CZ",{hour:"2-digit",minute:"2-digit"}).format(new Date())}
function fmt(v,d=0){return Number.isFinite(v)?v.toFixed(d).replace(".",","):"—"}
function polar(cx,cy,r,angle){const a=(angle-90)*Math.PI/180;return[cx+r*Math.cos(a),cy+r*Math.sin(a)]}
function makeDial(ticks,max,labelId,groupId){const g=$(groupId),labels=$(labelId);for(let i=0;i<=ticks;i++){const angle=-135+i*270/ticks,[x1,y1]=polar(180,180,145,angle),[x2,y2]=polar(180,180,i%2===0?132:137,angle),line=document.createElementNS("http://www.w3.org/2000/svg","line");line.setAttribute("x1",x1);line.setAttribute("y1",y1);line.setAttribute("x2",x2);line.setAttribute("y2",y2);line.setAttribute("class",i%2===0?"tick":"tick minor");g.append(line);if(i%2===0){const[x,y]=polar(180,180,112,angle),t=document.createElementNS("http://www.w3.org/2000/svg","text");t.setAttribute("x",x);t.setAttribute("y",y+6);t.setAttribute("class","dial-label");t.textContent=String(i/ticks*max);labels.append(t)}}}
makeDial(16,8,"rpmLabels","rpmTicks");makeDial(22,220,"speedLabels","speedTicks");
function setGauge(prefix,value,max){const angle=-135+clamp((value||0)/max,0,1)*270,[x,y]=polar(180,180,128,angle);$(prefix+"Needle").setAttribute("x2",x);$(prefix+"Needle").setAttribute("y2",y);const circumference=2*Math.PI*145*270/360;$(prefix+"Arc").style.strokeDasharray=`${circumference*clamp((value||0)/max,0,1)} ${circumference}`}
function fuelConsumption(){let lph=Number.isFinite(values.fuelRate)?values.fuelRate:null,source="PID 015E";if(lph===null&&Number.isFinite(values.maf)&&values.maf>=0){lph=values.maf*3600/(14.7*745);source="odhad z MAF"}if(!Number.isFinite(lph)||lph<0||lph>100)return{};const current=Number.isFinite(values.speed)&&values.speed>1?lph/values.speed*100:null;return{lph,current,source}}
function render(){const v=values;setGauge("rpm",v.rpm,8000);setGauge("speed",v.speed,220);$("rpmDigital").textContent=Number.isFinite(v.rpm)?fmt(v.rpm/1000,1):"—";$("speedDigital").textContent=Number.isFinite(v.speed)?fmt(v.speed):"—";$("rpmValue").innerHTML=Number.isFinite(v.rpm)?fmt(v.rpm)+" <small>RPM</small>":"— <small>RPM</small>";$("speedValue").innerHTML=Number.isFinite(v.speed)?fmt(v.speed)+" <small>km/h</small>":"— <small>km/h</small>";$("tempValue").textContent=Number.isFinite(v.coolant)?fmt(v.coolant)+" °C":"— °C";$("intakeValue").textContent=Number.isFinite(v.intake)?fmt(v.intake)+" °C":"— °C";const fuel=fuelConsumption(),shown=consMode===0?fuel.current:consMode===1?(averageSamples.length?averageSamples.reduce((a,b)=>a+b,0)/averageSamples.length:null):fuel.lph;$("consTitle").textContent=["Spotřeba – aktuální","Spotřeba – průměrná","Spotřeba – volnoběh"][consMode];$("consValue").innerHTML=Number.isFinite(shown)?fmt(shown,1)+` <small>${consMode===2?"l/h":"l/100 km"}</small>`:`— <small>${consMode===2?"l/h":"l/100 km"}</small>`;$("voltageValue").textContent=Number.isFinite(v.voltage)?fmt(v.voltage,1)+" V":"— V";$("loadValue").textContent=Number.isFinite(v.load)?fmt(v.load)+" %":"— %";$("rangeValue").textContent=Number.isFinite(v.fuel)?fmt(v.fuel*4.8)+" km":"— km"}
$("consumptionToggle").addEventListener("click",()=>{consMode=(consMode+1)%3;render()});
function setConnection(online,name="ELM327 BLE"){$("bleButton").classList.toggle("connected",online);$("bleLabel").textContent=online?(name||"BLE připojeno"):"BLE odpojeno";$("diagState").textContent=online?"Adaptér připojen":"Adaptér není připojen";$("readDtc").disabled=!online;$("clearDtc").disabled=!online;if(!online){values={};supported.clear();render();renderLive()}}
function supportStatus(){const ok=!!(isSecureContext&&navigator.bluetooth?.requestDevice);$("bleLabel").textContent=ok?"BLE odpojeno":"BLE nedostupné – otevři v Bluefy";$("bleButton").title=ok?"Připojit ELM327 přes Bluefy":"Web Bluetooth není dostupné v tomto prohlížeči"}
function setValue(key,value){if(Number.isFinite(value)){values[key]=value;lastDataAt=Date.now();updateFreshness()}}
function updateFreshness(){const el=document.getElementById("dataFreshness");if(!el)return;const age=lastDataAt?Math.floor((Date.now()-lastDataAt)/1000):Infinity;el.textContent=pageSuspended?"Aplikace na pozadí":!elm?"OBD odpojeno":age>8?"Čekám na data":"Data aktuální";el.dataset.state=pageSuspended?"paused":!elm?"offline":age>8?"stale":"online"}
async function queryPid(key){const p=PID[key],raw=await elm.command(hexPid(p.id)),bytes=parsePidResponse(raw,p.id),required=[0x0C,0x10,0x42,0x5E].includes(p.id)?2:1;if(!bytes||bytes.length<required)return null;const value=p.decode(bytes);return Number.isFinite(value)?value:null}
async function loadSupported(){const ids=[];for(const base of [0x00,0x20,0x40]){try{ids.push(...parseSupportedPids(await elm.command("01"+base.toString(16).padStart(2,"0").toUpperCase()),base))}catch(e){log("PID bitmap: "+e.message)}}supported=new Set(ids);log("Podporované PID: "+(ids.map(x=>x.toString(16)).join(", ")||"ECU neposkytla bitmapu"));renderLive()}
const fastKeys=["rpm","speed"],optionalKeys=["fuelRate","coolant","load","intake","maf","fuel","throttle","stft","ltft","map","timing","voltageEcu"];
async function poll(){if(!elm||pollBusy||actionBusy||pageSuspended||document.hidden)return;pollBusy=true;const active=elm;try{const todo=[...fastKeys];if(pollCycles%2===0)todo.push(optionalKeys[optionalCursor%optionalKeys.length]);optionalCursor=(optionalCursor+1)%optionalKeys.length;pollCycles++;for(const key of todo){if(elm!==active)break;const pid=PID[key].id;if(supported.size&&!supported.has(pid))continue;if(!supported.size&&!["rpm","speed","coolant"].includes(key))continue;try{const value=await queryPid(key);if(value!==null)setValue(key,value)}catch(e){log(PID[key].name+": "+e.message);if(elm?.desynchronized)break}}if(elm===active&&!elm.desynchronized&&pollCycles%5===1){try{const raw=await elm.command("ATRV",2500),clean=raw.replace(/ATRV/gi,"").replace(/[\r\n]+/g," ").trim(),m=clean.match(/(?:^|\s)([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*V(?:\s|$)/i),voltage=m?Number(m[1]):NaN;setValue("voltage",voltage>=6&&voltage<=18?voltage:NaN)}catch(e){setValue("voltage",NaN);log("ATRV: "+e.message)}}if(elm===active){const fuel=fuelConsumption();if(Number.isFinite(fuel.current)&&values.speed>1){averageSamples.push(fuel.current);if(averageSamples.length>120)averageSamples.shift()}render();renderLive()}}finally{pollBusy=false;if(elm===active&&!elm.desynchronized&&!pageSuspended&&!document.hidden)pollTimer=setTimeout(poll,1000);else if(elm===active&&elm.desynchronized){toast("ELM327 ztratil synchronizaci. BLE relace se ukončuje.");void disconnect()}}}
function startPolling(){clearTimeout(pollTimer);pollTimer=null;if(pageSuspended||document.hidden||!elm)return;pollCycles=0;optionalCursor=0;averageSamples.length=0;poll()}
function stopPolling(){clearTimeout(pollTimer);pollTimer=null}
function handlePageVisibility(){const hidden=document.hidden;if(hidden){pageSuspended=true;stopPolling();updateFreshness();log("Aplikace přešla na pozadí; nové OBD dotazy pozastaveny.") ;return}pageSuspended=false;updateFreshness();if(!elm)return;if(!ble.server?.connected){toast("Bluefy obnovil aplikaci, ale BLE relace není aktivní. Zkontroluj připojení adaptéru.");void disconnect();return}if(elm.desynchronized){toast("OBD relace není synchronizovaná. Odpoj a znovu připoj adaptér.");return}log("Návrat do popředí; obnovuji OBD dotazování.");startPolling()}
document.addEventListener("visibilitychange",handlePageVisibility);window.addEventListener("pageshow",()=>{if(!document.hidden)handlePageVisibility()});window.addEventListener("pagehide",()=>{pageSuspended=true;stopPolling()});
async function connect(){if(elm||ble.connecting)return;try{$("bleButton").disabled=true;if(!isSecureContext||!navigator.bluetooth?.requestDevice)throw new Error("Web Bluetooth není dostupné. Otevři tuto aplikaci v Bluefy a povol Bluetooth.");toast("Vyhledávám BLE adaptér…");const name=await ble.connect();const pair=ble.characteristicPairs?.[0];if(!pair)throw new Error("Nenalezena kompatibilní dvojice GATT write/notify charakteristik.");await ble.useCharacteristics(pair.write.uuid,pair.notify.uuid);elm=ble.elm;const init=await elm.initialize();init.forEach(([cmd,response])=>log(cmd+": "+(response||"bez odpovědi")));setConnection(true,name);await loadSupported();startPolling();toast("ELM327 připojen – Bluefy BLE aktivní")}catch(e){log(e.message);await ble.disconnect();elm=null;setConnection(false);toast(e.message)}finally{$("bleButton").disabled=false}}
async function disconnect(){stopPolling();const active=elm;elm=null;await ble.disconnect();if(active)await active.close();setConnection(false);toast("BLE adaptér odpojen")}
ble.onDisconnected=()=>{stopPolling();elm=null;setConnection(false);toast("BLE adaptér se odpojil")}
$("bleButton").addEventListener("click",()=>elm?disconnect():connect());
function renderLive(){const grid=$("liveGrid");if(!grid)return;grid.innerHTML="";for(const[key,p]of Object.entries(PID)){const card=document.createElement("div");card.className="live-item";const label=document.createElement("span"),value=document.createElement("strong");label.textContent=p.name;value.textContent=Number.isFinite(values[key])?`${fmt(values[key],key==="rpm"?0:1)} ${p.unit}`:`— ${p.unit}`;card.append(label,value);grid.append(card)}}
async function withDiagnostic(action){if(!elm||actionBusy)return;actionBusy=true;stopPolling();try{await action()}catch(e){toast(e.message)}finally{actionBusy=false;if(elm&&!elm.desynchronized)startPolling();else if(elm?.desynchronized)await disconnect()}}
$("readDtc").addEventListener("click",()=>withDiagnostic(async()=>{const codes=decodeDtc(await elm.command("03",5000));$("dtcList").textContent=codes.length?codes.join(" · "):"ECU nevrátila žádné uložené kódy."}));
$("clearDtc").addEventListener("click",()=>{if(!confirm("Vymazat uložené chybové kódy motoru? Před vymazáním si je poznamenej."))return;withDiagnostic(async()=>{$("dtcList").textContent="Odpověď ECU: "+await elm.command("04",5000)})});
const stations=[
{name:"KISS",desc:"Hudba, která tě baví",urls:["https://stream.rcs.revma.com/asn0cmvb938uv","https://icecast4.play.cz/kiss128.mp3"]},
{name:"Evropa 2",desc:"České hity a novinky",urls:["https://ice.actve.net/fm-evropa2-128","https://playerservices.streamtheworld.com/api/livestream-redirect/EVROPA2AAC.aac"]},
{name:"SPIN",desc:"Hip-hop a urban",urls:["https://icecast4.play.cz/spin128.mp3","https://icecast1.play.cz/spin128.mp3"]},
{name:"Radiožurnál",desc:"Český rozhlas – Radiožurnál",urls:["https://rozhlas.stream/radiozurnal_mp3_128.mp3","https://rozhlas.stream/radiozurnal_aac_128.aac"]},
{name:"ČRo Dvojka",desc:"Český rozhlas – Dvojka",urls:["https://rozhlas.stream/dvojka.mp3","https://rozhlas.stream/Dvojka.mp3"]},
{name:"Frekvence 1",desc:"Zábava a hity",urls:["https://ice.actve.net/fm-frekvence1-128","https://playerservices.streamtheworld.com/api/livestream-redirect/FREKVENCE1.mp3"]}
],audio=$("radioAudio");
stations.forEach((s,i)=>{const b=document.createElement("button");b.className="station";const name=document.createElement("strong"),desc=document.createElement("small");name.textContent=s.name;desc.textContent=s.desc;b.append(name,desc);b.addEventListener("click",()=>playStation(i));$("stationGrid").append(b)});
async function playStation(i){
 const s=stations[i];audio.pause();audio.removeAttribute("src");audio.load();
 currentStation=i;$("radioCurrent").textContent=s.name;$("radioStatus").textContent="Připojuji stream…";
 for(let n=0;n<s.urls.length;n++){
  try{
   audio.src=s.urls[n];audio.load();
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("Timeout streamu")),9000);
    const ok=()=>{clearTimeout(timer);cleanup();resolve()};
    const fail=()=>{clearTimeout(timer);cleanup();reject(new Error(audio.error?.message||"Chyba přehrávání"))};
    const cleanup=()=>{audio.removeEventListener("playing",ok);audio.removeEventListener("error",fail)};
    audio.addEventListener("playing",ok,{once:true});audio.addEventListener("error",fail,{once:true});
    audio.play().catch(fail);
   });
   $("radioStatus").textContent="Přehrávání streamu";$("nowTitle").textContent=s.name;$("nowSubtitle").textContent="Internetové rádio";
   $("mediaPlay").textContent="Ⅱ";document.querySelectorAll(".station").forEach((el,k)=>el.classList.toggle("active",k===i));toast("Přehrávání: "+s.name);return;
  }catch(e){log("Radio "+s.name+" stream "+(n+1)+": "+e.message);audio.pause();audio.removeAttribute("src");audio.load()}
 }
 currentStation=-1;$("radioStatus").textContent="Stream nedostupný – zkus jinou stanici";
 toast("Nepodařilo se spustit "+s.name+". Vysílatel může stream blokovat nebo změnit adresu.");
}
audio.addEventListener("ended",()=>{$("mediaPlay").textContent="▶"});
audio.addEventListener("pause",()=>{$("mediaPlay").textContent="▶"});
audio.addEventListener("playing",()=>{$("mediaPlay").textContent="Ⅱ"});
$("radioStop").addEventListener("click",()=>{audio.pause();audio.removeAttribute("src");currentStation=-1;$("radioStatus").textContent="Zastaveno";$("nowTitle").textContent="Nic nehraje";$("nowSubtitle").textContent="Vyber rádio nebo Apple Music";$("mediaPlay").textContent="▶"});
$("mediaPlay").addEventListener("click",()=>{if(currentStation<0){toast("Nejprve vyber internetové rádio.");return}if(audio.paused)audio.play().then(()=>$("mediaPlay").textContent="Ⅱ").catch(()=>{});else{audio.pause();$("mediaPlay").textContent="▶"}});
$("mediaPrev").addEventListener("click",()=>playStation((currentStation<=0?stations.length-1:currentStation-1)));$("mediaNext").addEventListener("click",()=>playStation((currentStation+1)%stations.length));
$("openMusic").addEventListener("click",()=>{window.location.href="music://";setTimeout(()=>window.open("https://music.apple.com/","_blank","noopener"),500)});
function openMap(type){const q=$("destination").value.trim();if(!q){toast("Zadej nejprve cíl cesty.");$("destination").focus();return}const url=type==="google"?`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`:`https://maps.apple.com/?daddr=${encodeURIComponent(q)}&dirflg=d`;window.open(url,"_blank","noopener")}
$("googleMaps").addEventListener("click",()=>openMap("google"));$("appleMaps").addEventListener("click",()=>openMap("apple"));
let screenDimEnabled=false,screenDimSupported=false;
function bluefyBluetoothApi(){
 if(window.bluetooth&&typeof window.bluetooth.setScreenDimEnabled==="function")return window.bluetooth;
 if(typeof bluetooth!=="undefined"&&bluetooth&&typeof bluetooth.setScreenDimEnabled==="function")return bluetooth;
 return null;
}
function updateScreenDimButton(){
 const button=$("screenDimButton");if(!button)return;
 button.classList.toggle("enabled",screenDimEnabled);
 button.setAttribute("aria-pressed",String(screenDimEnabled));
 button.setAttribute("aria-label",screenDimEnabled?"Povolit automatické zhasnutí displeje":"Zakázat automatické zhasnutí displeje");
 button.title=screenDimSupported?(screenDimEnabled?"Automatické zhasnutí zakázáno":"Automatické zhasnutí povoleno"):"Ovládání vyžaduje Bluefy";
 button.textContent=screenDimEnabled?"☀":"◐";
 button.disabled=false;
}
async function setScreenDim(enabled,manual=false){
 const api=bluefyBluetoothApi();
 if(!api){
  screenDimSupported=false;updateScreenDimButton();
  if(manual)toast("Bluefy API není dostupné. Otevři SMART-CAR přímo v Bluefy.");
  return false;
 }
 try{
  const result=api.setScreenDimEnabled(!!enabled);
  if(result&&typeof result.then==="function")await result;
  screenDimSupported=true;screenDimEnabled=!!enabled;updateScreenDimButton();
  if(manual)toast(enabled?"Automatické zhasnutí zakázáno":"Automatické zhasnutí povoleno");
  return true;
 }catch(error){log("Bluefy screen dim API: "+error.message);if(manual)toast("Bluefy odmítl změnu nastavení displeje.");return false}
}
$("screenDimButton").addEventListener("click",()=>void setScreenDim(!screenDimEnabled,true));
function setView(id){
 document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===id));
 document.querySelectorAll(".bottom-nav button").forEach(b=>b.classList.toggle("selected",b.dataset.view===id));
 if(id==="diagnostics")renderLive();
 // Dashboard keeps the display awake; other sections restore normal auto-dimming.
 void setScreenDim(id==="dashboard");
}
document.querySelectorAll(".bottom-nav button").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));

// Public, allow-listed actions for the voice assistant. No arbitrary JavaScript or OBD commands.
window.OBDSMART={
 setConsumptionView(mode){const modes={current:0,average:1,idle:2};if(!(mode in modes))return false;consMode=modes[mode];render();return true},
 playRadio(name){const normalized=String(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();const index=stations.findIndex(s=>s.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()===normalized||s.name.toLowerCase().includes(normalized));if(index<0)return false;setView("radio");void playStation(index);return true},
 openNavigation(query,type){const q=String(query||"").trim();if(!q)return false;$( "destination" ).value=q;setView("navigation");if(type==="google"||type==="apple")openMap(type);return true},
 openAppleMusic(query){const q=String(query||"").trim();const url=q?"https://music.apple.com/search?term="+encodeURIComponent(q):"https://music.apple.com/";setView("music");window.open(url,"_blank","noopener");return true}
};

const freshness=document.createElement("span");freshness.id="dataFreshness";freshness.className="data-freshness";freshness.textContent="OBD odpojeno";document.querySelector(".topbar").append(freshness);clock();setInterval(clock,10000);setInterval(updateFreshness,1000);render();renderLive();supportStatus();void setScreenDim(document.querySelector(".view.active")?.id==="dashboard");updateFreshness();if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(e=>log("Service worker: "+e.message));
