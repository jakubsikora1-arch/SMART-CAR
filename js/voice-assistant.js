// OBD SMART – bezplatné hlasové ovládání přes systémové rozpoznávání řeči prohlížeče.
const $=id=>document.getElementById(id);
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
let recognition=null,listening=false,destination="";
const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim();
const aliases=[
 {name:"KISS",keys:["kiss","kiss radio","kiss fm"]},
 {name:"Evropa 2",keys:["evropa dva","evropa 2","evropa","e dvojka"]},
 {name:"SPIN",keys:["spin","spin radio"]},
 {name:"Radiožurnál",keys:["radiozurnal","radio zurnal","cesky rozhlas radiozurnal","rozhlas"]},
 {name:"ČRo Dvojka",keys:["dvojka","cro dvojka","cesky rozhlas dvojka"]},
 {name:"Frekvence 1",keys:["frekvence jedna","frekvence 1","frekvence"]}
];
function status(s){$("voiceStatus").textContent=s}
function showPanel(){ $("voicePanel").hidden=false; }
function uiListening(v){listening=v;$("voiceButton").setAttribute("aria-pressed",String(v));$("voiceStart").setAttribute("aria-pressed",String(v));$("voiceStart").innerHTML=v?"■ Ukončit poslech":"🎙 Spustit poslech"}
function reply(s){$("voiceTranscript").textContent=s;status(s)}
function stop(){if(recognition){try{recognition.abort()}catch{}recognition=null}uiListening(false)}
function chooseMap(place){destination=place;$("mapChoiceTitle").textContent="Kam navigovat: "+place;$("mapChoice").hidden=false;reply("Cíl rozpoznán: "+place+". Vyber mapovou aplikaci.")}
function runCommand(raw){
 const text=normalize(raw),app=window.OBDSMART;
 if(!app)throw Error("Ovládání SMART-CAR není načtené.");
 if(/\b(aktualni|okamzitou|soucasnou) spotrebu\b/.test(text)||text.includes("zobraz aktualni")||text.includes("ukaz aktualni")){app.setConsumptionView("current");return"Zobrazuji aktuální spotřebu."}
 if(/\b(prumernou|prumerna|prumerne) spotrebu\b/.test(text)||text.includes("zobraz prumer")){app.setConsumptionView("average");return"Zobrazuji průměrnou spotřebu."}
 if(text.includes("volnobeh")||text.includes("spotrebu na miste")||text.includes("spotrebu pri stani")){app.setConsumptionView("idle");return"Zobrazuji spotřebu při volnoběhu."}
 if(text.includes("zastav radio")||text.includes("vypni radio")||text==="stop radio"){$("radioStop").click();return"Rádio zastaveno."}
 const station=aliases.find(s=>s.keys.some(k=>text.includes(normalize(k))));
 if(station){if(!app.playRadio(station.name))throw Error("Stanici "+station.name+" se nepodařilo spustit.");return"Spouštím "+station.name+"."}
 const navMatch=text.match(/(?:naviguj|navigace|najdi cestu|zadej cil|jedeme do|jed do|navigovat do|naviguj do)\s+(?:do\s+)?(.+)/);
 if(navMatch){const place=raw.match(/(?:naviguj|navigace|najdi cestu|zadej c[ií]l|jedeme do|je[dď] do|navigovat do)\s+(?:do\s+)?(.+)/i)?.[1]?.trim()||navMatch[1].trim();if(place.length<2)throw Error("Nerozpoznal jsem cílové místo.");chooseMap(place);return"Vyber mapovou aplikaci."}
 const musicMatch=raw.match(/(?:pust|spust|pre[hř]ej|najdi|vyhledej)\s+(.+?)\s+(?:na\s+)?apple music/i)||raw.match(/apple music\s+(.+)/i);
 if(musicMatch){app.openAppleMusic(musicMatch[1].trim());return"Otevírám Apple Music."}
 if(text.includes("otevri apple music")||text==="apple music"){app.openAppleMusic("");return"Otevírám Apple Music."}
 throw Error("Příkazu jsem nerozuměl. Zkus například: Pusť Kiss, zobraz aktuální spotřebu nebo naviguj do Pardubic.");
}
function start(){
 if(listening){stop();return}
 if(!SpeechRecognition){status("Bluefy neposkytuje Web Speech Recognition. Hlasové rozpoznávání v tomto prostředí není dostupné.");$("voiceTranscript").textContent="Zkusíme ověřit podporu systémového rozpoznávání v Bluefy. Bez SpeechRecognition nelze variantu A spustit.";return}
 try{
  recognition=new SpeechRecognition();recognition.lang="cs-CZ";recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=3;
  recognition.onstart=()=>{uiListening(true);status("Naslouchám – řekni příkaz.");$("voiceTranscript").textContent="Mluv nyní…"};
  recognition.onresult=e=>{const alternatives=Array.from(e.results[e.resultIndex]||[]);const transcript=alternatives[0]?.transcript||"";$("voiceTranscript").textContent="Rozpoznáno: „"+transcript+"“";try{reply(runCommand(transcript))}catch(err){status(err.message)}};
  recognition.onerror=e=>{const messages={not-allowed:"Povol Bluefy přístup k mikrofonu.",service-not-allowed:"Systémová služba rozpoznávání řeči není povolena.",network:"Systémové rozpoznávání vyžaduje síťové připojení.",language-not-supported:"Čeština není v této implementaci rozpoznávání dostupná.",no-speech:"Nebyla zachycena řeč."};status(messages[e.error]||("Chyba rozpoznávání: "+e.error))};
  recognition.onend=()=>{recognition=null;uiListening(false)};
  recognition.start();
 }catch(e){recognition=null;uiListening(false);status("Nelze spustit rozpoznávání: "+e.message)}
}
$("voiceButton").addEventListener("click",()=>{showPanel();start()});
$("voiceStart").addEventListener("click",start);
$("voiceClose").addEventListener("click",()=>{$("voicePanel").hidden=true;stop()});
$("voiceAppleMaps").addEventListener("click",()=>{if(!destination)return;window.OBDSMART.openNavigation(destination,"apple");$("mapChoice").hidden=true;status("Otevírám Apple Maps.")});
$("voiceGoogleMaps").addEventListener("click",()=>{if(!destination)return;window.OBDSMART.openNavigation(destination,"google");$("mapChoice").hidden=true;status("Otevírám Google Maps.")});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&listening){stop();status("Poslech ukončen při opuštění aplikace.")}});
if(!SpeechRecognition){$("voiceStart").disabled=true;status("Rozpoznávání řeči není dostupné v tomto prohlížeči.");$("voiceTranscript").textContent="Bluefy musí podporovat SpeechRecognition nebo webkitSpeechRecognition."}
