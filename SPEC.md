# CuidaGo — Standalone Rebuild Spec

Standalone, deployable web app (outside Muse). Brand: CuidaGo ("Go" in blue), slogan "Pediu, chegou", blue/white/red. Mobile-first. Vanilla JS frontend, no build step. Zero-dependency Node server + JSON file store (atomic writes). Runs with `node server.js`. Polling (every ~4s) for live updates. Browser geolocation API for GPS. Voice alert via Web Speech API (speechSynthesis, pt-BR) + WebAudio beep.

## Prices (defaults, editable in Gestora > Preços)
- Home: Independente R$ 190 (12h) / R$ 340 (24h); Semi-dependente R$ 250 / R$ 440; Dependente R$ 320 / R$ 560.
- Hospital (fixed): R$ 240 (12h) / R$ 420 (24h).
- Split: 80% caregiver / 20% Prepara Téc (configurable).
- Prime: R$ 19,99/month, 5 free days.
- Real money movement is NOT live — in-app wallets only. Say so in the app where money is shown.

## Data model (JSON store, `data/data.json`)
- users: {id, role: family|caregiver|manager, name, email, phone, cpf, passwordHash, salt, photo?, experienceYears?, certPhoto?, certReview: pending|approved|renewal|blocked, renewalDeadline?, documents: [{type, dataUrl, name}], prime: {active, trialEndsAt, method}, online, createdAt}
- orders: {id, familyId, caregiverId?, place: home|hospital, duration: 12|24, level?: independente|semi|dependente (required if home), address: {street, number, neighborhood, city}, hospital?: {name, sector, floor, bed}, elder: {name, age?, notes?}, total, split: {caregiver, manager}, status: pending|accepted|arrived|in_progress|completed|cancelled, lat?, lng?, geocoded: bool, startedAtReal?, endsAt?, completedAt?, endedEarly?, earlyEndReason?, paymentMethod: pix|card, refusedBy: [caregiverId], vitals: [{pressao, freqCardiaca, temperatura, saturacao, glicemia, freqRespiratoria, at}], report?, ratings: {familyToCaregiver?: {stars, tags, comment}, caregiverToFamily?: {stars, comment}}, createdAt}
- messages: {id, orderId?, fromUserId, fromRole, text, kind: chat|report|vital|system, createdAt}
- walletEntries: {id, userId, orderId?, type: credit|withdraw, amount, status: pending|available|done, pixKey?, createdAt}
- settings: {home: {independente: {h12, h24}, semi: {h12, h24}, dependente: {h12, h24}}, hospital: {h12, h24}, caregiverPct: 80, primePrice: 19.99, primeTrialDays: 5}
- ads: [{id, name, description, initials, color, buttonText}] — seed: Farmácia Bem Cuidar, Supermercado Bom Preço, "Sua empresa aqui". NO home-care ads.
- alerts: [{id, title, message, createdAt}]

## Auth
- Tokens: random token per login, server-side session map persisted in the JSON store. Passwords: salted sha256 (demo-grade; note it in README).
- POST /api/auth/register {role: family|caregiver, name, email, phone, cpf, password, experienceYears?, certPhoto? (data URL), docPhoto? (data URL)} — caregiver: certPhoto MANDATORY (else 400 "Envie a foto do seu certificado..."), certReview='pending'. Family: docPhoto at registration. Returns {token, user}.
- POST /api/auth/login {email, password} → {token, user}
- POST /api/auth/forgot {email} → returns {code} (demo: code shown on screen; no email sending — note in README).
- POST /api/auth/reset {email, code, newPassword}
- GET /api/me (Bearer) → user (no hash). POST /api/me/photo {photo}. POST /api/me/documents {type, dataUrl, name}. POST /api/me/certificate {photo} → certReview back to 'pending'.
- Manager: POST /api/manager/setup {email, password, name} (only if no manager exists, else 409). POST /api/manager/login {email, password} → {token, user (role manager)}.

## Settings / ads / alerts
- GET /api/settings (public) → settings (prices for the order form).
- PUT /api/settings (manager) → update prices, caregiverPct, primePrice.
- GET /api/ads (public). GET /api/manager/ads, PUT /api/manager/ads (manager).
- GET /api/alerts (caregiver) → active alerts. GET /api/manager/alerts, POST /api/manager/alerts {title, message} (manager).

## Orders
- POST /api/orders (family) {place, duration, level?, address, hospital?, elder, paymentMethod} — server computes total from settings and IGNORES any client-sent price. Home requires level. Server geocodes address via Nominatim (User-Agent "CuidaGo/1.0"); on failure store lat/lng null, geocoded=false. Status 'pending'. Returns order.
- GET /api/orders/mine (family: my orders; caregiver: orders I accepted/are mine).
- GET /api/orders/available (caregiver; must be online and not blocked) → pending orders not refused by me.
- GET /api/orders/:id (role-scoped; NEVER expose the other party's phone number).
- POST /api/orders/:id/accept (caregiver; online, not blocked) → status 'accepted', caregiverId set.
- POST /api/orders/:id/refuse (caregiver) → adds me to refusedBy.
- POST /api/orders/:id/arrive (caregiver) → status 'arrived'.
- POST /api/orders/:id/start (caregiver) {lat, lng} — if order geocoded: distance must be ≤300 m or 403 with {distanceKm, message}; if not geocoded: record caregiver GPS as reference, set geocoded='gps-fallback', warn in response. Sets status 'in_progress', startedAtReal=now, endsAt=startedAt+duration.
- POST /api/orders/:id/vitals (caregiver, in_progress) {pressao, freqCardiaca, temperatura, saturacao, glicemia, freqRespiratoria} → stored + message kind 'vital' to family.
- POST /api/orders/:id/report (caregiver) {descricao, medicacao, alimentacao, higiene, humorSono, ocorrencias} → saved + message kind 'report' to family.
- POST /api/orders/:id/end (caregiver) {reason?} — if now >= endsAt → completed (normal). If now < endsAt and no reason → 403 {endsAt, message}. If now < endsAt with reason → completed, endedEarly=true, earlyEndReason=reason. On completion: wallet split applied (caregiver credit = total*caregiverPct%, manager credit = rest; both status 'available'), family receipt shows split.
- POST /api/orders/:id/rate {stars, tags?, comment?} — family rates caregiver (after completed) or caregiver rates family; one rating per side per order.
- GET /api/orders/:id/messages, POST /api/orders/:id/messages {text} (in-app chat, family↔caregiver only).
- GET /api/messages (my inbox: reports/vitals/system/alerts as messages).

## Caregiver status / wallets / Prime
- POST /api/caregiver/online {online} — refused (403) if certReview='blocked' or (renewal deadline passed without new certificate).
- GET /api/caregiver/me → certReview, renewalDeadline, daysLeft, online.
- GET /api/wallet → {available, pending, entries[]}. POST /api/wallet/withdraw {amount, pixKey} → creates withdrawal entry (in-app only, no real money).
- GET /api/manager/finances → Prepara Téc wallet {available, entries[]}. POST /api/manager/withdraw {amount, pixKey}.
- GET /api/prime/status → {active, trialEndsAt}. POST /api/prime/subscribe {method: pix|boleto|card} → trial 5 free days, then active.
- GET /api/prime/library → static care-library items + apostila text. POST /api/prime/ask {question} → rule-based safe answer (NO external AI; README must say real AI needs an API key). GET/POST /api/prime/checklist → routine checklist items. Emotional support + SAMU 192 + CVV 188 are static info in-app (free, inside and outside Prime).

## Gestora
- GET /api/manager/people → all users (caregivers with certPhoto URL, experienceYears, certReview; families).
- POST /api/manager/cert-review/:userId {decision: ok|renewal} — ok: certReview='approved'. renewal: certReview='renewal', renewalDeadline=now+30d; alert created for the caregiver. (Access blocked automatically when renewalDeadline passes without a new certificate: derived on every user read + enforced in /accept, /online, /start.)
- GET /api/manager/orders → all orders (with endedEarly info).
- NO manual shift creation anywhere in the Gestora. The client chooses the shift.

## Server rules (enforce server-side, never trust the client)
- Price always computed from settings; ignore client-sent totals.
- Start requires ≤300 m (or GPS-fallback mode) — verify server-side from {lat,lng}.
- End requires now >= endsAt unless a written reason is supplied.
- Blocked caregivers (certReview='blocked' or expired renewal deadline) cannot accept, go online, or start.
- Never expose phone numbers to the other party; never expose password hashes.

## Frontend (public/)
- Single-page app: index.html + app.js + style.css. Mobile-first, blue/white/red, CuidaGo logo ("Go" blue), "Pediu, chegou". Fixed bottom tab bar; page scrolls above it.
- Screens: role chooser (Família / Cuidador(a) / Gestora); auth (login/register/forgot); caregiver register: name/email/phone/CPF/password, "Há quanto tempo você cuida de idosos?" + certificate PHOTO upload (mandatory, no validity field anywhere); family register: document photo.
- Family tabs: Início (ads strip "Anúncios", active orders), Pedir cuidador (tabs "Em casa" / "Hospital"; 12h/24h selector ABOVE the options; Em casa: 3 clickable level cards each explaining its case + fixed price; Hospital: no level options, fixed price shown; manual address fields required in both; GPS "usar minha localização" optional button; payment Pix/card only; sticky "Pedir cuidador agora"), Relatórios, Mensagens, Conta (photo, documents, card registration).
- Caregiver tabs: Início (online toggle, new-order cards, ads strip, Prime blinking banner), Agenda, Plantão Prime (tools locked unless Prime/trial; SAMU 192 always free), Relatórios, Conta (wallet, Sacar via Pix, cert status banner: "em conferência" / blinking renewal alert with deadline + days left / blocked screen).
- Caregiver alert: when a new order is in the available list and caregiver is online: play beep (WebAudio) AND speak "Preciso de cuidador" (speechSynthesis pt-BR) together, repeat every ~3.2s until accept/refuse/offline. Blinking notice on the order card. Audio unlocks on first user tap (browsers require it).
- Shift screens: live timer (real start, exact end, time left) for caregiver and family; start button locked with live distance + "reverificar GPS"; end button locked until exact end (shows end time + time left); early-end flow asks for written reason; 4-step tracking (confirmado → a caminho → chegou → em andamento).
- Gestora screens: login/setup on first use; tabs Preços, Finanças, Anúncios, Alertas, Pessoas (incl. "Certificados para conferir": open photo, compare with caregiver time, "Dar OK" / "Pedir renovação (1 mês)").
- Polling every ~4s for available orders / order status / messages. All API calls use fetch with Bearer token stored in localStorage.
