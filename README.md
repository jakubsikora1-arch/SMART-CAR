# OBD SMART – Car Infotainment

Responzivní PWA pro iPhone 16 a menší tablet. Primární zobrazení na šířku, po otočení telefonu portrait rozložení.

## Provoz na iPhonu
Aplikaci otevírej přímo v prohlížeči **Bluefy** přes HTTPS GitHub Pages. Safari ani rozšíření beacio nejsou součástí požadovaného provozního postupu. Při prvním připojení povol Bluefy přístup k Bluetooth a vyber adaptér ELM327.

Bluefy musí v dané verzi zpřístupňovat Web Bluetooth API (navigator.bluetooth). Dostupnost API a kvalita BLE spojení závisejí na verzi Bluefy, iOS a konkrétním adaptéru; nelze garantovat absolutní stabilitu.

## Funkce
- Dva kruhové přístroje: rychlost a otáčky.
- BLE komunikace ELM327 přes Web Bluetooth, automatické hledání GATT write/notify charakteristik.
- Sekvenční fronta ELM327, ukončení relace při timeoutu a ochrana před přiřazením opožděné odpovědi k jinému PID.
- Zjišťování podporovaných PID (bitmapy 0100/0120/0140) a dotazování jen na podporované parametry.
- Živá data: RPM, rychlost, teplota chladicí kapaliny a nasávaného vzduchu, zatížení motoru, MAF, hladina paliva, korekce směsi a další podporované PID.
- Průtok paliva PID 015E (L/h); okamžitá spotřeba v l/100 km při jízdě. Při nedostupnosti PID 015E se používá orientační odhad z MAF.
- Dotykové přepínání teploty (chladicí kapalina / nasávaný vzduch).
- Dotykové přepínání spotřeby (aktuální / klouzavý průměr / volnoběh v l/h).
- Čtení a mazání standardních DTC motoru (Mode 03/04).
- Internetové rádio, otevření Apple Music, předání cíle do Google/Apple Maps.
- PWA manifest a Service Worker.

## Nasazení
GitHub Pages: Settings → Pages → Deploy from branch → main / root. Web Bluetooth vyžaduje zabezpečený kontext HTTPS. Service Worker cache se aktualizuje po nasazení; při staré verzi aplikace zavři kartu Bluefy a načti stránku znovu.

## Technická omezení
- Automatické hledání GATT write/notify charakteristik je heuristické; klony ELM327 mohou mít nestandardní UUID. Pokud adaptér používá neobvyklé GATT rozhraní, automatické připojení nemusí uspět.
- PID 015E není podporován všemi ECU. Odhad z MAF používá předpokládaný AFR 14,7 a hustotu benzínu 745 g/l; není to přímé měření vstřikovaného paliva.
- Napětí z příkazu ATRV je napětí hlášené adaptérem, nikoliv přesné měření baterie ani náhrada multimetru.
- Dojezd je pouze orientační odhad z hladiny paliva.
- Streamovací URL rádií se mohou měnit nebo mít omezení.
- Apple Music se otevírá externě. Plná MusicKit integrace vyžaduje Apple Developer token a autorizaci.
- Standardní OBD-II neznamená značkovou diagnostiku ABS, airbagů, převodovky ani ostatních řídicích jednotek.

Diagnostiku a mazání DTC prováděj pouze při stojícím vozidle. Před vymazáním si kódy poznamenej.
