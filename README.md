# CuidaGo — Standalone App

On-demand caregiver app ("Pediu, chegou") for Prepara Téc, Contagem/MG.
Standalone rebuild — no Muse needed. Any phone opens it in the browser.

## Run it locally

```bash
cd standalone
node server.js            # serves at http://localhost:3000
# or: npm start
```

- Node.js 18+ required. **Zero dependencies** — nothing to install.
- Port: env `PORT` (default 3000). Data file: env `CUIDAGO_DATA` (default `data/data.json`, created and seeded on first run).
- Open http://localhost:3000 — choose Família, Cuidador(a) or Área da Gestora.
- The Gestora account is created on first use (Área da Gestora → Criar acesso da Gestora).

## Run it with Docker

```bash
docker build -t cuidago .
docker run -p 3000:3000 -v cuidago-data:/app/data cuidago
```

(The `-v` volume keeps the data file across container restarts. Without it, data is lost when the container is removed.)

## What is inside

- `server.js` — the whole backend (REST API + static frontend), Node built-ins only.
- `public/` — the app itself: `index.html`, `app.js`, `style.css` (vanilla JS, no build step).
- `SPEC.md` — the full build spec (API contract, data model, rules).
- `test-api.sh` — curl smoke test (37 checks, backend API).
- `Dockerfile`, `render.yaml`, `fly.toml` — deployment configs (see DEPLOY.md).
- `data/data.json` — created on first run: users, orders, wallets, settings, ads, alerts.

## Features (all per spec)

- 3 sides: family, caregiver, Gestora (manager). Register / login / forgot password (demo code on screen).
- Documents at the START of registration: caregiver uploads the certificate PHOTO (mandatory) + "há quanto tempo você cuida de idosos"; family uploads its document. **No validity-date field anywhere** — the caregiver doesn't type it.
- Certificate review: every caregiver goes to review. Gestora → Pessoas → "Certificados para conferir": Bruno opens the photo, compares with the caregiver time, clicks "Dar OK" or "Pedir renovação (1 mês)". Renewal → blinking alert with deadline/days left for the caregiver (and for the Gestora); if the month ends without a new certificate, access is BLOCKED.
- Order form with two tabs: "Em casa" (12h/24h above, then 3 clickable level options — Independente R$ 190/340, Semi-dependente R$ 250/440, Dependente R$ 320/560 — each explaining its case) and "Hospital" (no level options, fixed R$ 240/420). Manual address ("Endereço onde o cuidador deve ir") required in both; GPS is only an optional button. The client cannot type a price — the server computes it and ignores any client-sent value.
- Exact shifts: 12h/24h counted from the real start. Start button locked until the caregiver is within 300 m of the typed address (server verifies too; if the address can't be geocoded, the caregiver's GPS is used as reference with a warning). Live timer (start, exact end, time left). End button locked until the exact end; early end needs a written reason, shown as "Encerramento antecipado".
- Caregiver alert: new order → beep + spoken "Preciso de cuidador" aloud, repeating every ~3.2s until accept/refuse.
- Split 80% caregiver / 20% Prepara Téc (configurable in Gestora → Preços). In-app wallets with Pix withdrawal (record only).
- Prime R$ 19,99/month, 5 free days, Plantão do Cuidador tools (IA do Cuidador, library, checklist, CVV 188, SAMU 192 always free).
- Gestora: Preços, Finanças, Anúncios, Alertas, Pessoas. No manual shift creation.
- Ads carousel ("Anúncios" strip), reports/vitals live, in-app chat only (no phone numbers shown to each other), two-way ratings, 4-step tracking.

## Important limits (read before real use)

- **Real money is NOT live.** Wallets, splits and Pix withdrawals are in-app records only. Charging Pix/card and paying withdrawals needs a payment provider (Asaas/Mercado Pago) — not connected.
- **Passwords are salted SHA-256 (demo-grade)**, not bcrypt/argon2. Sessions are bearer tokens in the JSON file. No HTTPS — terminate TLS at the host/reverse proxy.
- **Prime "IA do Cuidador" is rule-based keyword answers** from the static library, not real AI. Real AI answers need an API key.
- **Geocoding uses Nominatim** (OpenStreetMap, no key). If it is unreachable, orders fall back to GPS-reference mode at start time.
- **Data lives in one JSON file** (`data/data.json`). Fine for testing and small scale; for real production use, move the store to Postgres (see DEPLOY.md).
- **Password reset is demo**: the reset code is shown on screen (no email is sent).
