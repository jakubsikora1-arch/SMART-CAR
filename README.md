# OBD SMART – Car Infotainment

Responzivní PWA pro iPhone 16 a menší tablet. Primární zobrazení na šířku, po otočení telefonu portrait rozložení.

## Funkce
- Dva kruhové přístroje: rychlost a otáčky.
- BLE komunikace ELM327 přes Web Bluetooth, základní PID a DTC.
- Dotykové přepínání teploty (chladicí kapalina / nasávaný vzduch).
- Dotykové přepínání spotřeby (aktuální / průměrná / volnoběh).
- Internetové rádio, otevření Apple Music, předání cíle do Google/Apple Maps.
- PWA manifest a Service Worker.
- Bez karty tlaku pneumatik, jízdního režimu, teploty oleje a klimatizace.

## Nasazení
GitHub Pages: Settings → Pages → Deploy from branch → main / root. Web Bluetooth vyžaduje HTTPS.

## Technická omezení
- Web Bluetooth není standardně dostupné v iOS Safari. Pro BLE je nutná kompatibilní integrace/rozšíření (např. beacio).
- Automatické hledání GATT write/notify charakteristik je heuristické; klony ELM327 mohou mít nestandardní UUID.
- Spotřeba vypočítaná z MAF je orientační (AFR 14,7; hustota benzínu 745 g/l), nikoliv přímé měření vstřikovaného paliva. Průměr je klouzavý v rámci aktuální relace.
- Streamovací URL rádií se mohou měnit nebo mít omezení; nelze zaručit dostupnost všech stanic.
- Apple Music se otevírá externě. Plná MusicKit integrace není připravena bez Apple Developer tokenu.

Diagnostiku a mazání DTC prováděj pouze při stojícím vozidle. Před vymazáním si kódy poznamenej.