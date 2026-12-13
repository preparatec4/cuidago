# CuidaGo — Deployment Plan (public HTTPS link)

Goal: a public link any phone can open (no Muse), with shared data between family and caregiver. **Nothing is deployed yet. No account was created, no money spent.** Bruno chooses the host.

## What is already prepared

- `Dockerfile` — zero-dependency Node image (no `npm install` step).
- `render.yaml` — Render Blueprint (Docker runtime).
- `fly.toml` — Fly.io app config (São Paulo region `gru`, volume mount for the data file).
- `server.js` reads `PORT` from the environment and the data file from `CUIDAGO_DATA` — both hosts set these.
- No environment secrets are needed: no API keys, no database URL (JSON file store). The only external call is Nominatim geocoding (no key).

## Option 1 — Fly.io (recommended for this app)

- **Cost:** Free plan: $5 of usage/month with a card on file (one-time $1 credit, 7 days, without a card). One 256 MB Machine always on costs ~$2.19/month — fits inside the $5 credit. A 3 GB persistent volume holds `data/data.json` so users/orders survive restarts.
- **Why it fits:** the app stores data in a JSON file, so it needs a disk that survives restarts. Fly.io volumes do that. Render's free tier does not (see Option 2).
- **What Bruno needs:** a Fly.io account + `flyctl` installed + a card on file for the $5/month credit (card required for the monthly credit; without it only the $1/7-day credit applies). One member, up to 3 Machines.
- **Steps (after he creates the account):**
  1. `flyctl auth login`
  2. From this directory: `flyctl launch` (accept the existing `fly.toml`) — or `flyctl apps create cuidago`
  3. `flyctl volumes create cuidago_data --size 3 --region gru`
  4. `flyctl deploy` (builds the Dockerfile, starts the Machine)
  5. Open the `https://cuidago.fly.dev` URL on any phone.
- **Caveats:** prices/limits change — re-check fly.io/pricing before deploying. Exceeding the $5 credit moves the org to pay-as-you-go automatically. Egress is metered (~$0.02/GB in North America/Europe). The free plan has community support only.

## Option 2 — Render (simplest, but data does not survive restarts on free)

- **Cost:** $0. Free web services: 750 instance hours/month (enough for one service all month), no card required. Paid web service from $7/month.
- **Why it is second:** free services spin down after 15 minutes idle (next request takes ~1 minute to wake) AND the filesystem is ephemeral — `data/data.json` is wiped on restart/redeploy. That means users, orders and wallets would be lost. Fine for testing the public link; NOT fine for real use unless you pay for a persistent disk ($7/month service + disk) or move the store to Postgres (free Postgres expires after 30 days).
- **What Bruno needs:** a Render account + the code in a Git repo (Render deploys from Git; this directory needs to be pushed to GitHub/GitLab first).
- **Steps:** create a Web Service from the repo (Docker runtime, uses `render.yaml`), deploy, open the `https://cuidago.onrender.com` URL.
- **Caveats:** outbound SMTP ports are blocked (no email sending — our reset flow is demo anyway). Free Postgres expires 30 days after creation.

## Option 3 — Railway (trial credit, then pay-as-you-go)

- **Cost:** no permanent free tier — a small trial credit (about $5 for 30 days), then usage-based billing. Roughly $5–10/month for a small always-on service.
- **Why it is third:** it costs money from the start and gives no persistent free disk either (a volume costs extra). Only worth it if Bruno prefers Railway's dashboard.
- **What Bruno needs:** a Railway account + the code in a Git repo + a card for billing after the trial.
- **Steps:** create a project from the repo, add a volume for `/app/data`, deploy.

## What changes before real users (not needed for the test link)

1. **Passwords:** move from salted SHA-256 to bcrypt/argon2.
2. **Data:** move the JSON store to Postgres (Render/Railway managed Postgres, or Fly.io Managed Postgres) before real users — the JSON file is fine for testing and small scale only.
3. **Payments:** connect Asaas or Mercado Pago for real Pix/card charging and Pix payouts. Until then, wallets are records only.
4. **AI:** connect a real AI API for "IA do Cuidador" (today it is rule-based).
5. **Email:** connect an email API (e.g. Resend/SendGrid) for password reset and notifications (today the reset code is shown on screen).
6. **Domain + HTTPS:** the hosts above give a free `*.onrender.com` / `*.fly.dev` HTTPS URL; a custom domain (e.g. cuidago.com.br) is an extra step.
7. **Play Store:** AFTER the public link works — wrap the web app (TWA/Capacitor) into an Android App Bundle + a Google Play developer account ($25 one-time). Not built yet, on purpose.

## Recommendation

Start with **Fly.io (Option 1)**: it is the only free-ish option where the data file survives restarts, which this app needs. Test the link with two phones, then decide about paid hosting and the Play Store.

## Banco permanente grátis (atualização 2026-12-13)

O servidor agora aceita `DATABASE_URL`: com ela, todos os dados (cadastros,
senhas, pedidos, carteiras) ficam num Postgres externo e sobrevivem a
reinícios do Render. Sem ela, continua o arquivo local de teste.

- Banco recomendado: **Neon Free** (neon.com) — plano gratuito permanente,
  sem cartão, 1 GB por projeto; o compute dorme após 5 min parado e acorda
  na próxima consulta. Não usar o Postgres gratuito do Render: expira em
  30 dias e é apagado.
- Passos: criar conta no Neon → criar projeto (região São Paulo se houver)
  → copiar a connection string → no Render, serviço `cuidago` →
  Environment → adicionar `DATABASE_URL` com esse valor → salvar (o Render
  reinicia sozinho). A tabela `cuidago_state` é criada automaticamente.
- A connection string é senha: colar só no Render, nunca no chat/GitHub.
- Limite honesto: os dados ficam num documento JSON único (fotos incluídas).
  Serve para o lançamento e os primeiros usuários dentro de 1 GB; crescendo,
  o próximo passo é separar tabelas/fotos.

## Pagamento real (Asaas)
Sem `ASAAS_API_KEY` no Render, o pagamento continua simulado. Com a chave
(conta CNPJ): subconta do cuidador no cadastro. **Regra 2026-12-13: a família
paga Pix/cartão ANTES — o chamado só libera para os cuidadores depois do
pagamento confirmado** (webhook `POST /api/webhooks/asaas` ou polling).
Cobrança sem split (ainda não há cuidador): valor fica na conta mãe e a parte
do cuidador (% da Gestora) é transferida para a subconta dele no fim do
plantão; família nunca vê a divisão. Sem cuidador (cancelou sem aceite ou
turno terminou sem aceite), a família escolhe **estorno Asaas** ou **crédito
no app** (abate no próximo plantão). Saque Pix sai da subconta
do cuidador (Gestora saca da conta mãe). Opcional: `ASAAS_WEBHOOK_TOKEN`
(exige o mesmo token no header do webhook configurado no Asaas) e
`ASAAS_ENV=sandbox` para testes. Status sem segredo:
`GET /api/manager/status` → `pagamentoReal/pagamentoProvedor/pagamentoAmbiente`.

## Web Push (alerta fora do app) — 2026-12-13
- Pedido novo (cuidadores online), aceite (família), SOS Família e alerta da
  Gestora chegam como notificação do celular mesmo com o app fechado/minimizado.
  Cada pessoa toca em "🔔 Ativar alertas fora do app" na Início e permite.
- Android Chrome: funciona pelo link. iPhone: só adicionando à tela inicial
  (Compartilhar → Adicionar à Tela de Início, iOS 16.4+) e abrindo por lá.
- LIMITE: navegador não abre a tela sozinho por cima de outros apps nem fura
  silencioso/não perturbe — isso só no app instalado da Play Store. Tocar na
  notificação abre o CuidaGo na tela certa (pedidos/SOS/pedido).
- Chaves VAPID geradas 1x e guardadas no banco (db.vapid); opcional definir
  VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY no Render. Status: /api/manager/status
  expõe pushAtivo/pushInscricoes (sem segredo).


## Recuperação da senha da Gestora (sem apagar dados)

Sem SMTP/e-mail configurado, a recuperação usa um código secreto temporário
que só Bruno conhece: Render → serviço `cuidago` → Environment → Add variable
→ NAME `MANAGER_RECOVERY_SECRET`, VALUE um código inventado com pelo menos
12 caracteres (não reutilizar a senha e nunca mandar no chat/GitHub). Salvar e
esperar reiniciar. No app: Área da Gestora → **Esqueci a senha da Gestora** →
e-mail cadastrado + mesmo código + nova senha (mín. 8 caracteres). O código
funciona **uma única vez** (o servidor guarda só a impressão scrypt do código
usado); para recuperar outra vez, trocar o VALUE no Render. A troca invalida
as sessões antigas da Gestora e não apaga conta, pedidos, pessoas, preços nem
carteiras. O fluxo comum de “esqueci minha senha” não recupera a Gestora.
