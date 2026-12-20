# AI asistent a MCP pro OBD SMART

## Doporučená architektura

OBD SMART zůstane klientská PWA. BLE/ELM327 komunikace běží výhradně v Bluefy na iPhonu. LLM nebude komunikovat přímo s BLE adaptérem a nebude součástí rychlé smyčky PID dotazování.

```text
Bluefy PWA (iPhone)
  ├─ BLE / ELM327 → lokální parser → živá data
  ├─ lokální kontext posledních hodnot + DTC
  └─ AI chat panel → HTTPS
                   ↓
          AI Gateway (server)
            ├─ OpenAI Responses API
            ├─ autorizace uživatele
            ├─ limity a audit
            └─ MCP tools
                 ├─ vehicle.read_live_snapshot
                 ├─ vehicle.read_trip_summary
                 ├─ vehicle.explain_dtc
                 ├─ vehicle.get_pid_support
                 └─ vehicle.get_app_status
```

## Dvě odlišné integrace

### 1. AI přímo v aplikaci

Pro konverzačního asistenta v OBD SMART doporučuji serverovou bránu a OpenAI Responses API. PWA odešle jen vybraný snapshot telemetrie a otázku. Server drží API klíč, volá model a případně použije interní nástroje.

API klíč OpenAI nikdy nevkládat do JavaScriptu, HTML, GitHub Pages ani Service Worker cache. GitHub Pages je statický hosting; tajemství musí zůstat na serveru. Pro první prototyp lze použít Supabase Edge Function nebo Cloudflare Worker.

### 2. MCP pro externí agenty

MCP server zpřístupní bezpečné nástroje externím agentům:
- ChatGPT: vzdálený HTTPS MCP endpoint; vlastní MCP připojení je podle aktuální dokumentace dostupné pro Business a Enterprise/Edu na webu ChatGPT. Mobilní aplikace vlastní MCP server přímo nepřipojuje.
- Meta Muse: spotřebitelská aplikace nemá standardní ruční formulář pro přidání MCP serveru. Je třeba požádat Muse o vytvoření vlastního konektoru k veřejnému HTTPS MCP serveru; Muse Code umí MCP připojit přímo.
- Muse MCP server na adrese usemuse.me je určen pro přístup agentů k návrhům v Muse, nikoliv pro připojení vozidla.

## Doporučené nástroje MCP

| Nástroj | Oprávnění | Účel |
|---|---|---|
| `vehicle.read_live_snapshot` | pouze čtení | Poslední známé RPM, rychlost, teploty, napětí, zatížení a spotřeba včetně stáří dat |
| `vehicle.read_trip_summary` | pouze čtení | Souhrn jízdy, průměrná spotřeba, doba a vzdálenost |
| `vehicle.get_pid_support` | pouze čtení | PID podporované konkrétní ECU |
| `vehicle.explain_dtc` | pouze čtení | Vysvětlení DTC, možné příčiny a doporučené ověřovací kroky |
| `vehicle.get_app_status` | pouze čtení | Stav BLE, stáří dat, verze aplikace a stav rádia |
| `vehicle.clear_dtc` | citlivá akce | Nezařazovat do první verze; případně vyžadovat explicitní potvrzení v aplikaci při stojícím vozidle |

## Jak má asistent pomáhat

- Vysvětlit aktuální telemetrii a odlišit naměřenou hodnotu od odhadu.
- Vysvětlit DTC a sestavit bezpečný diagnostický postup.
- Upozornit na zastaralá data nebo odpojený adaptér.
- Vysvětlit, které PID ECU nepodporuje.
- Vyhodnotit spotřebu a trend hodnot během jízdy.
- Pomoci s ovládáním aplikace, rádiem a navigací.

Asistent nesmí tvrdit, že z běžných OBD-II PID zná stav ABS, airbagů, převodovky nebo jiných jednotek, pokud k nim aplikace nemá skutečný přístup. Nesmí vydávat odhad MAF za přesné měření spotřeby.

## Bezpečnostní pravidla

1. V první verzi pouze read-only přístup k telemetrii a diagnostickým kódům.
2. AI nesmí přímo odesílat OBD příkazy ani ovládat vozidlo.
3. Mazání DTC, pokud bude někdy povoleno, vyžaduje samostatné potvrzení uživatele a kontrolu stojícího vozidla.
4. Snapshot musí obsahovat timestamp, jednotky, zdroj hodnoty a příznak kvality/stáří.
5. API klíče, OAuth tokeny a přístupové údaje zůstávají výhradně na serveru.
6. MCP endpoint musí vyžadovat autentizaci, omezovat počet požadavků a kontrolovat rozsah dostupných nástrojů.
7. Do LLM se posílá jen nezbytný kontext; žádná identifikace vozidla nebo poloha bez výslovného souhlasu.

## Doporučené pořadí realizace

1. Stabilizovat dashboard, OBD polling a streamy.
2. Definovat jednotný JSON snapshot telemetrie.
3. Vytvořit serverovou AI Gateway (Supabase Edge Function nebo Cloudflare Worker) pro vestavěný chat.
4. Přidat read-only MCP server se stejnou datovou vrstvou.
5. Připojit ChatGPT a následně Meta Muse jako externí klienty.
6. Teprve po provozních testech uvažovat o nástrojích, které mění stav vozidla.

## Návrh datového snapshotu

```json
{
  "capturedAt": "2026-12-20T00:00:00Z",
  "connection": { "ble": "connected", "adapter": "ELM327" },
  "values": {
    "rpm": { "value": 820, "unit": "rpm", "source": "PID 010C" },
    "speed": { "value": 0, "unit": "km/h", "source": "PID 010D" },
    "coolant": { "value": 88, "unit": "°C", "source": "PID 0105" },
    "intake": { "value": 24, "unit": "°C", "source": "PID 010F" },
    "fuelRate": { "value": 0.8, "unit": "L/h", "source": "PID 015E" }
  }
}
```

Hodnoty v příkladu jsou ilustrační, nikoliv data konkrétního vozidla.
