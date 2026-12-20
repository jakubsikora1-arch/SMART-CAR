# Hlasový asistent OBD SMART – nasazení

## Implementováno v klientovi
- Tlačítko mikrofonu (push-to-talk, nikoli trvalé naslouchání).
- OpenAI Realtime přes WebRTC a krátkodobý klientský token.
- Lokální povolené funkce: přepnutí spotřeby, spuštění stanice, navigace s volbou Apple Maps/Google Maps, vyhledání v Apple Music a zastavení rádia.
- Při skrytí stránky se hlasová relace ukončí.

## Server je povinný
GitHub Pages je statický hosting. OpenAI API klíč nesmí být v JavaScriptu ani v repozitáři. Supabase Edge Function `supabase/functions/realtime-session/index.ts` vytvoří krátkodobý token.

## Nasazení
1. V Supabase projektu nasaď Edge Function `realtime-session` z uvedeného souboru.
2. V Supabase → Edge Functions → Secrets nastav `OPENAI_API_KEY` na svůj OpenAI API klíč.
3. Vyplň `js/assistant-config.js`:
   - `tokenEndpoint`: `https://PROJECT_REF.supabase.co/functions/v1/realtime-session`
   - `supabaseAnonKey`: veřejný anon/publishable klíč projektu.
4. Supabase funkce musí přijímat POST z originu `https://jakubsikora1-arch.github.io`. Funkce používá standardní ověření JWT; klient posílá veřejný anon klíč v hlavičkách apikey a Authorization.
5. Znovu nasaď GitHub Pages.

CLI:
```bash
supabase functions deploy realtime-session
supabase secrets set OPENAI_API_KEY=sk-...
```

## Test v Bluefy
1. Povol Bluefy přístup k mikrofonu.
2. Stiskni plovoucí mikrofon a počkej na stav Připojeno.
3. „Zobraz aktuální spotřebu“ – přepne dashboard na aktuální spotřebu.
4. „Pusť Kiss“ – spustí stream.
5. „Naviguj do Pardubic“ – zobrazí volbu Apple Maps / Google Maps.
6. „Pusť Kabáty na Apple Music“ – otevře vyhledávání Apple Music; automatické přehrání není garantováno.
7. Ukonči poslech tlačítkem.

## Omezení a bezpečnost
- Tato první verze nemá uživatelské přihlášení ani robustní rate limiting. Před veřejným sdílením doplň autentizaci, kvóty a limity na uživatele. CORS není autentizace.
- Reálný provoz spotřebovává OpenAI API kredit.
- Hlasová relace se zavře při přepnutí aplikace do pozadí; background mikrofon není garantován.
- Bluefy musí podporovat getUserMedia, RTCPeerConnection a přehrávání vzdáleného zvuku.
- Apple Music může vyžadovat potvrzení uživatele. Otevření vyhledávání URL nezaručuje automatické přehrávání.
- Testuj příkazy při stojícím vozidle; hlasová odezva je záměrně stručná.
