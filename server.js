// CuidaGo standalone backend — Node.js built-ins + `pg` only when DATABASE_URL
// is set. Run: node server.js   (PORT env, default 3000; CUIDAGO_DATA env
// overrides the local data path; DATABASE_URL switches the store to Postgres,
// which survives Render restarts/redeploys — the local file does not).
// NOTE: passwords are salted SHA-256 (demo-grade only). Real production use needs
// bcrypt/argon2 + HTTPS. Real money movement is NOT live:
// Real payments run through Asaas ONLY when ASAAS_API_KEY is set in the
// environment (Render dashboard, never in code/chat): caregiver subaccount,
// family Pix/card charge with automatic split, webhook confirmation and Pix
// withdrawals. Without the key everything stays simulated exactly as before.
'use strict';

const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');

const PORT = parseInt(process.env.PORT || '3000', 10);
const DATA_PATH = process.env.CUIDAGO_DATA
  || path.join(__dirname, 'data', 'data.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
// Tolerate anything pasted as the value: Neon's "Copy .env" produces comment
// lines ("# Postgres — your database ..."), blank lines and then
// DATABASE_URL='postgresql://...'. Extract the first postgres URL found
// anywhere in the text; fall back to the raw trimmed value (local file mode
// when empty, loud failure when set-but-invalid — never a silent empty seed).
function extractDatabaseUrl(raw) {
  const text = String(raw || '');
  const m = text.match(/postgres(?:ql)?:\/\/[^\s'"`<>]+/i);
  if (m) return m[0].replace(/[)\],;]+$/, '');
  return text.trim()
    .replace(/^DATABASE_URL\s*=\s*/i, '')
    .replace(/^['"]|['"]$/g, '')
    .trim();
}
const DATABASE_URL = extractDatabaseUrl(process.env.DATABASE_URL);
// ---------------------------------------------------------------------------
// Asaas (pagamento real) — só liga com ASAAS_API_KEY no ambiente (Render).
// Parser tolerante igual ao DATABASE_URL: aceita a chave colada como linha
// .env inteira, com comentários/aspas. Chave nunca vai para código nem chat.
// ASAAS_ENV=sandbox|production (opcional; detectado pelo prefixo da chave).
// ASAAS_BASE_URL só para teste local com mock. ASAAS_WEBHOOK_TOKEN opcional:
// se definido, o webhook exige o header asaas-access-token igual.
// ---------------------------------------------------------------------------
function extractAsaasKey(raw) {
  const text = String(raw || '');
  const m = text.match(/\$aact_[A-Za-z0-9_\-]+/);
  if (m) return m[0];
  return text.trim().replace(/^ASAAS_API_KEY\s*=\s*/i, '').replace(/^['"]|['"]$/g, '').trim();
}
const ASAAS_API_KEY = extractAsaasKey(process.env.ASAAS_API_KEY);
const ASAAS_SANDBOX = process.env.ASAAS_ENV
  ? /sandbox|hmlg|test/i.test(process.env.ASAAS_ENV)
  : /hmlg/i.test(ASAAS_API_KEY);
const ASAAS_BASE = (process.env.ASAAS_BASE_URL || (ASAAS_SANDBOX
  ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3')).replace(/\/$/, '');
const ASAAS_WEBHOOK_TOKEN = String(process.env.ASAAS_WEBHOOK_TOKEN || '').trim();
const pagamentoReal = () => !!ASAAS_API_KEY;

// Entrar com Google (Bruno 2026-12-22): gratuito, para TODOS os papéis
// (família, cuidador, faxineiro, motorista/motoqueiro, loja). Facilita
// login/senha, mas NÃO pula documento obrigatório nem aprovação de loja:
// quem ainda não tem conta completa o cadastro do papel dela (foto do
// rosto ao vivo, certificado/atestado/CNH/CNPJ) com nome/e-mail do Google
// já preenchidos. Só liga com a credencial OAuth gratuita do Bruno no
// Google Cloud guardada no Render (GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET);
// sem ela, nada é prometido e as outras portas seguem funcionando.
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const GOOGLE_CLIENT_SECRET = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
const googleLoginEnabled = () => !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
// Estados/codigos do Google PERSISTIDOS no banco (Bruno 2026-12-30 perdendo
// cadastro): em memoria, cada deploy/reinicio do Render apagava quem estava
// no meio do cadastro Google -> "sessao expirada". Agora sobrevivem restart.
function googleAuthStore() {
  if (!db.googleAuth || typeof db.googleAuth !== 'object') db.googleAuth = { states: {}, exchanges: {} };
  if (!db.googleAuth.states) db.googleAuth.states = {};
  if (!db.googleAuth.exchanges) db.googleAuth.exchanges = {};
  const now = Date.now();
  for (const k of Object.keys(db.googleAuth.states)) if (db.googleAuth.states[k].expiresAt < now) delete db.googleAuth.states[k];
  for (const k of Object.keys(db.googleAuth.exchanges)) if (db.googleAuth.exchanges[k].expiresAt < now) delete db.googleAuth.exchanges[k];
  return db.googleAuth;
}
function googleRedirectUri(req) {
  const base = String(process.env.PUBLIC_URL || '').replace(/\/$/, '');
  if (base) return base + '/api/auth/google/callback';
  const host = String(req.headers.host || 'cuidagoapp.com.br');
  const proto = /^(localhost|127\.0\.0\.1)/.test(host) ? 'http' : 'https';
  return proto + '://' + host + '/api/auth/google/callback';
}
function redirectTo(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}
const AMBIENTE_PRODUCAO = !!(process.env.DATABASE_URL || process.env.RENDER || process.env.RENDER_EXTERNAL_URL || process.env.NODE_ENV === 'production');
const pagamentoSimuladoPermitido = () => !pagamentoReal() && !AMBIENTE_PRODUCAO;

// Recuperação da senha da Gestora sem e-mail/SMTP: Bruno cria um código
// secreto temporário só no Environment do Render e digita o mesmo código no
// app. O servidor guarda apenas uma impressão scrypt do código já usado,
// portanto o mesmo valor funciona uma única vez; para recuperar de novo,
// basta trocar o valor da variável no Render. Nunca vai para código/chat.
function extractManagerRecoverySecret(raw) {
  return String(raw || '').trim()
    .replace(/^MANAGER_RECOVERY_SECRET\s*=\s*/i, '')
    .replace(/^['"]|['"]$/g, '')
    .trim();
}
const MANAGER_RECOVERY_SECRET = extractManagerRecoverySecret(process.env.MANAGER_RECOVERY_SECRET);
const managerRecoveryConfigured = () => MANAGER_RECOVERY_SECRET.length >= 12;

// Dica segura do e-mail da Gestora para a tela de recuperação: só a primeira
// letra + domínio (ex.: p***@gmail.com). Nunca devolve o e-mail completo.
function maskEmailHint(email) {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.indexOf('@');
  if (at < 1 || at === clean.length - 1) return null;
  return clean[0] + '***@' + clean.slice(at + 1);
}

// ---------------------------------------------------------------------------
// Web Push (alerta fora do app): pedido novo p/ cuidadores online e SOS p/
// familia chegam como notificacao do celular mesmo com o app fechado/minimizado
// (Android Chrome; iPhone exige adicionar a tela inicial, iOS 16.4+).
// LIMITE HONESTO: navegador nao abre tela sozinho por cima de outros apps nem
// fura modo silencioso/nao perturbe — isso so o app instalado (Play Store).
// Chaves VAPID: env VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY se definidas; senao
// geradas uma vez e persistidas no banco (db.vapid), nunca exposta a privada.
// ---------------------------------------------------------------------------
let webpush = null;
try { webpush = require('web-push'); } catch (e) { webpush = null; }
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:preparatec4@gmail.com';
function ensureVapid() {
  if (!webpush || !db) return null;
  if (!db.vapid) {
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      db.vapid = { publicKey: process.env.VAPID_PUBLIC_KEY.trim(), privateKey: process.env.VAPID_PRIVATE_KEY.trim() };
    } else {
      db.vapid = webpush.generateVAPIDKeys();
    }
    saveDb();
  }
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, db.vapid.publicKey, db.vapid.privateKey);
  } catch (e) { console.error('VAPID invalido:', e.message); return null; }
  return db.vapid;
}
// Envia push p/ todos os aparelhos inscritos dos usuarios; remove inscricao
// morta (404/410). Nunca lanca: push e ajuda, nao pode quebrar o pedido/SOS.
async function sendPushToUsers(userIds, payload, opts) {
  try {
    if (!ensureVapid()) return { sent: 0, failed: 0 };
    const ids = new Set(userIds.filter(Boolean));
    const subs = (db.pushSubs || []).filter(x => ids.has(x.userId));
    let sent = 0, failed = 0, pruned = false;
    await Promise.all(subs.map(async (rec) => {
      try {
        await webpush.sendNotification(rec.subscription, JSON.stringify(payload), {
          TTL: (opts && opts.ttl) || 3600,
          urgency: (opts && opts.urgency) || 'high',
        });
        sent++;
      } catch (e) {
        failed++;
        if (e && (e.statusCode === 404 || e.statusCode === 410)) {
          db.pushSubs = db.pushSubs.filter(x => x !== rec); pruned = true;
        }
      }
    }));
    if (pruned) saveDb();
    return { sent, failed };
  } catch (e) { return { sent: 0, failed: 0 }; }
}
// DISTRIBUI (Bruno 2026-12-27): rede de display push propria, tipo alerta:
// dispara e quem quiser entra, ninguem obrigado. Criterio: permitiu
// notificacao + tema bate + regiao bate + nao saiu + limite de frequencia.
const DISTRIBUI_THEMES = {
  cuidador: 'Cuidador de idosos', faxina: 'Faxina',
  'curso-presencial': 'Curso presencial', 'curso-online': 'Curso online',
  'mega-aulao': 'Mega Aulão gratuito',
};
const DISTRIBUI_REGIONS = {
  contagem: 'Contagem', bh: 'Belo Horizonte', betim: 'Betim',
  'nova-lima': 'Nova Lima', ibirite: 'Ibirité', brasil: 'Brasil inteiro',
};
const DISTRIBUI_MIN_INTERVAL_MS = 20 * 3600 * 1000; // max 1 alerta/dia por aparelho
function distribuiHashEndpoint(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint || '')).digest('hex').slice(0, 32);
}
function distribuiValidSubscription(sub) {
  if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 2000) return false;
  let u; try { u = new URL(sub.endpoint); } catch (e) { return false; }
  if (u.protocol !== 'https:') return false;
  const k = sub.keys || {};
  return typeof k.p256dh === 'string' && k.p256dh.length >= 20 && k.p256dh.length <= 300
    && typeof k.auth === 'string' && k.auth.length >= 8 && k.auth.length <= 100;
}
function distribuiRegionMatches(subRegion, campaignRegion) {
  if (campaignRegion === 'brasil') return true;
  return subRegion === campaignRegion || subRegion === 'brasil';
}
function distribuiSummary() {
  const subs = (db.distribuiPushSubs || []).filter(x => x.active !== false);
  const byTheme = {}, byRegion = {};
  for (const t of Object.keys(DISTRIBUI_THEMES)) byTheme[t] = subs.filter(x => (x.themes || []).includes(t)).length;
  for (const r of Object.keys(DISTRIBUI_REGIONS)) byRegion[r] = subs.filter(x => x.region === r).length;
  return {
    total: subs.length, byTheme, byRegion,
    themes: DISTRIBUI_THEMES, regions: DISTRIBUI_REGIONS,
    minIntervalHours: DISTRIBUI_MIN_INTERVAL_MS / 3600000,
    campaigns: [...(db.distribuiCampaigns || [])].sort((a, b) => b.createdAt - a.createdAt).slice(0, 50)
      .map(c => ({ id: c.id, theme: c.theme, region: c.region, title: c.title, body: c.body, url: c.url,
        sent: c.sent || 0, failed: c.failed || 0, skipped: c.skipped || 0,
        received: (c.receivedHashes || []).length, clicks: (c.clickHashes || []).length,
        ignores: (c.ignoreHashes || []).length, testOnly: !!c.testOnly, createdAt: c.createdAt })),
  };
}
async function distribuiSendCampaign(campaign, opts) {
  const now = Date.now();
  const subs = (db.distribuiPushSubs || []).filter(x => x.active !== false
    && (x.themes || []).includes(campaign.theme)
    && distribuiRegionMatches(x.region, campaign.region)
    && (campaign.testOnly ? x.test === true : x.test !== true));
  let sent = 0, failed = 0, skipped = 0;
  if (!ensureVapid()) { campaign.sent = 0; campaign.failed = subs.length; campaign.skipped = 0; return campaign; }
  const payload = JSON.stringify({
    title: campaign.title, body: campaign.body, kind: 'distribui',
    tag: 'distribui-' + campaign.id, campaignId: campaign.id,
    url: '/alertas?campanha=' + encodeURIComponent(campaign.id),
    requireInteraction: true, vibrate: [500, 150, 500, 150, 900],
  });
  await Promise.all(subs.map(async (rec) => {
    if (!campaign.testOnly && rec.lastSentAt && now - rec.lastSentAt < DISTRIBUI_MIN_INTERVAL_MS) { skipped++; return; }
    try {
      await webpush.sendNotification(rec.subscription, payload, { TTL: 86400, urgency: 'high' });
      sent++; rec.lastSentAt = now;
    } catch (e) {
      failed++;
      if (e && (e.statusCode === 404 || e.statusCode === 410)) rec.active = false;
    }
  }));
  campaign.sent = sent; campaign.failed = failed; campaign.skipped = skipped;
  return campaign;
}
// Bruno 2026-12-15: TODA pessoa/empresa que se cadastra avisa a Gestora.
// Push fora do app (vibra e fica na tela) + registro interno no Painel,
// para ele saber mesmo se a notificacao do celular nao chegar.
function registrationLabel(user) {
  if (!user) return ['👤 Novo cadastro', 'cadastro'];
  if (user.role === 'family') return ['👨‍👩‍👧 Familiar cadastrado', 'familiar'];
  if (user.role === 'caregiver' && user.professionalType === 'cleaner') return ['🧹 Faxineiro(a) cadastrado', 'faxineiro(a)'];
  if (user.role === 'caregiver') return ['🧑‍⚕️ Cuidador cadastrado', 'cuidador(a)'];
  if (user.role === 'pharmacy') return ['🏪 Loja/farmácia cadastrada', 'loja/farmácia'];
  if (user.role === 'rental') return ['🛏️ Locador de camas/utensílios cadastrado', 'locador de camas e utensílios'];
  if (user.role === 'company') return ['🛒 Empresa (mercado/padaria) cadastrada', 'empresa das Missões 5x2'];
  if (user.role === 'worker') return ['🧺 Trabalhador(a) de missões cadastrado', 'trabalhador(a) das Missões 5x2'];
  const vt = user.vehicleTypes || [];
  if (vt.includes('moto') && vt.includes('car')) return ['🚗🛵 Motorista e motoqueiro cadastrado', 'motorista/motoqueiro'];
  if (vt.includes('car') || user.role === 'driver') return ['🚗 Motorista cadastrado', 'motorista'];
  return ['🛵 Motoqueiro cadastrado', 'motoqueiro'];
}
function notifyManagerRegistration(user, source) {
  try {
    if (!db || !user || user.role === 'manager') return null;
    if (!Array.isArray(db.managerNotifications)) db.managerNotifications = [];
    const [title, kindLabel] = registrationLabel(user);
    const city = user.city ? ' · ' + user.city : '';
    const pending = user.role === 'pharmacy' ? ' Aguardando sua aprovação para vender.' : user.role === 'rental' ? ' Aguardando sua aprovação para alugar (aba Locações).' : user.role === 'company' ? ' Aguardando sua aprovação para lançar missões (aba Missões).' : '';
    const manual = source === 'manual' ? ' Cadastro feito por você na Gestora.' : '';
    const body = (user.name || 'Nova pessoa') + ' se cadastrou como ' + kindLabel + city + '.' + pending + manual + ' Toque para ver, editar, bloquear ou excluir.';
    const note = { id: nextId('mn'), type: 'registration', userId: user.id, role: user.role,
      title, body, source: source || 'app', createdAt: Date.now(), readAt: null };
    db.managerNotifications.unshift(note);
    db.managerNotifications = db.managerNotifications.slice(0, 300);
    const managers = db.users.filter(x => x.role === 'manager' && !x.deletedAt).map(x => x.id);
    if (managers.length) sendPushToUsers(managers, {
      title, body, tag: 'cadastro-' + user.id, url: '/?abrir=pessoa:' + user.id,
      kind: 'registration', userId: user.id, requireInteraction: true,
      vibrate: [500,150,500,150,900],
    }, { urgency: 'high', ttl: 86400 });
    return note;
  } catch (e) { return null; }
}
// Bruno 2026-12-26: cada NOVO cadastro no site do Mega Aulão vibra no
// celular dele, tipo mensagem de texto, pra ver que está chegando gente.
// Push para a Gestora + aviso na central do Painel. Só cadastro novo:
// atualização do mesmo telefone não notifica de novo (sem spam).
function notifyManagerMegaRegistration(reg, totalRemaining) {
  try {
    if (!db || !reg) return null;
    if (!Array.isArray(db.managerNotifications)) db.managerNotifications = [];
    const wait = reg.status === 'lista_espera';
    const title = wait ? '🎓 Mega Aulão: entrou na lista de espera!' : '🎓 Novo cadastro no Mega Aulão!';
    const vagas = totalRemaining === 1 ? 'Resta 1 vaga.' : 'Restam ' + totalRemaining + ' vagas.';
    const body = (reg.name || 'Nova pessoa') + (wait
      ? ' entrou na lista de espera da turma das ' + (reg.timeLabel || reg.timeId || '') + '. ' + vagas
      : ' entrou na turma das ' + (reg.timeLabel || reg.timeId || '') + '. ' + vagas);
    const note = { id: nextId('mn'), type: 'mega_registration', kind: 'mega_registration',
      registrationId: reg.id, title, body, source: 'mega-aulao', createdAt: Date.now(), readAt: null };
    db.managerNotifications.unshift(note);
    db.managerNotifications = db.managerNotifications.slice(0, 300);
    const managers = db.users.filter(x => x.role === 'manager' && !x.deletedAt).map(x => x.id);
    if (managers.length) sendPushToUsers(managers, {
      title, body, tag: 'mega-cadastro-' + reg.id, url: '/?abrir=mega',
      kind: 'mega_registration', registrationId: reg.id, requireInteraction: true,
      vibrate: [500,150,500,150,900],
    }, { urgency: 'high', ttl: 86400 });
    return note;
  } catch (e) { return null; }
}

// Aba Pedidos da Gestora (Bruno 2026-12-22): todos os pedidos num lugar só —
// cuidador, faxina, moto, carro, farmácia e lojinha — para bater o olho e
// entender o que pediram. Antes, plantão/faxina só apareciam como número no
// Painel/Mapa e entrega/lojinha ficavam enterrados em Finanças.
const MANAGER_ORDER_STATUS = {
  awaiting_payment:['aguardando_pagamento','Aguardando pagamento'],
  pending:['aguardando','Pago · buscando profissional'],
  no_caregiver:['aguardando','Sem profissional ainda'],
  paid_waiting_pharmacy:['aguardando','Pago · farmácia separando'],
  waiting_courier:['aguardando','Aguardando motoqueiro/motorista'],
  scheduled_paid:['aguardando','Pago e agendado'],
  paid:['aguardando','Pago · a separar'],
  preparing:['aguardando','Separando'],
  ready_pickup:['aguardando','Pronto para retirar'],
  accepted:['aceito','Profissional confirmou'],
  courier_accepted:['aceito','Motoqueiro/motorista a caminho da coleta'],
  arrived:['em_andamento','Chegou ao local'],
  in_progress:['em_andamento','Em andamento'],
  collected:['em_andamento','Coletado · a caminho'],
  out_for_delivery:['em_andamento','Saiu para entrega'],
  waiting_destination:['em_andamento','Aguardando no destino'],
  returning:['em_andamento','Voltando'],
  completed:['concluido','Concluído'],
  delivered:['concluido','Entregue'],
  cancelled:['cancelado','Cancelado'],
  expired_unpaid:['cancelado','Expirado sem pagamento'],
  paid_waiting_owner:['aguardando','Pago · locador avisado, aguardando aceite'],
  in_rental:['em_andamento','Entregue · em locação'],
  returned:['concluido','Retirado · locação encerrada'],
  refused:['cancelado','Locador recusou · valor devolvido em crédito'],
};
function managerOrderStatus(o) {
  const m = MANAGER_ORDER_STATUS[o.status] || ['aguardando', o.status || '—'];
  return { group: m[0], label: m[1] };
}
function managerAddrText(a) {
  if (!a) return '';
  return [a.street, a.number, a.complement, a.neighborhood, a.city, a.state, a.zip].filter(Boolean).join(', ');
}
function managerAllOrdersData() {
  const nameOf = id => { const u = id ? findUserById(id) : null; return u ? u.name : null; };
  // Conversa da Gestora dentro do pedido (Bruno 2026-12-22): mensagens
  // enviadas do detalhe do pedido ficam ligadas a ele (orderRef).
  const threadOf = orderId => (db.messages || [])
    .filter(m => m.orderRef && m.orderRef.id === orderId && m.kind === 'manager_broadcast')
    .sort((a,b)=>a.createdAt-b.createdAt)
    .map(m => ({ id:m.id, title:m.title || '', text:m.text, createdAt:m.createdAt, readAt:m.readAt || null }));
  const payLabel = o => !o.payment ? 'sem cobrança gerada'
    : o.payment.status === 'paid' ? 'pago' + (o.payment.paidAt ? ' em ' + new Date(o.payment.paidAt).toLocaleString('pt-BR', { timeZone:'America/Sao_Paulo' }) : '')
    : o.payment.status === 'pending' ? 'aguardando pagamento' : String(o.payment.status || '');
  const out = [];
  for (const o of (db.orders || [])) {
    const cleaning = isCleaningOrder(o);
    const st = managerOrderStatus(o);
    const detail = [
      ['O que pediu', cleaning ? 'Faxina · ' + (CLEANING_SIZES[o.cleaningSize] || 'casa') : 'Plantão de cuidador(a) · ' + durationLabel(o) + (o.place === 'hospital' ? ' · hospital' : ' · em casa')],
      ['Dia do serviço', [o.date ? o.date.split('-').reverse().join('/') : '', o.windowLabel || '', o.arrivalTime ? 'chegada ' + o.arrivalTime : ''].filter(Boolean).join(' · ')],
      ['Onde', managerAddrText(o.address) || (o.hospital && o.hospital.name) || ''],
      ['Pagamento', payLabel(o) + (o.paymentMethod ? ' · ' + o.paymentMethod : '')],
    ];
    if (o.observation) detail.push(['Observação da família', o.observation]);
    if (o.elder && (o.elder.name || o.elder.age)) detail.push(['Idoso(a)', [o.elder.name, o.elder.age ? o.elder.age + ' anos' : ''].filter(Boolean).join(' · ')]);
    out.push({ id:o.id, thread: threadOf(o.id), source:'plantao', category: cleaning ? 'faxina' : 'cuidador',
      categoryLabel: cleaning ? '🧹 Faxina' : '🧑‍⚕️ Cuidador',
      title: cleaning ? 'Faxina ' + (CLEANING_SIZES[o.cleaningSize] || '') : 'Plantão ' + durationLabel(o),
      familyId: o.familyId || null, familyName: nameOf(o.familyId), professionalName: nameOf(o.caregiverId),
      professionalLabel: cleaning ? 'Faxineiro(a)' : 'Cuidador(a)',
      status:o.status, statusGroup:st.group, statusLabel:st.label,
      total:o.total || 0, createdAt:o.createdAt || 0, detail: detail.filter(d => d[1]) });
  }
  for (const o of (db.deliveryOrders || [])) {
    if (o.kind === 'shop') continue; // entrega da lojinha já aparece como pedido da lojinha
    const car = o.vehicleType === 'car';
    const category = o.kind === 'pharmacy' ? 'farmacia' : car ? 'carro' : 'moto';
    const kindLabel = { pharmacy:'💊 Farmácia', elderly_ride:'🚗 Carro com idoso', person_ride: car ? '🚗 Corrida de carro' : '🛵 Corrida de moto',
      caregiver_ride: car ? '🚗 Transporte do cuidador (carro)' : '🛵 Transporte do cuidador (moto)', errand: car ? '🚗 Busca/entrega de carro' : '🛵 Busca/entrega de moto' }[o.kind] || (car ? '🚗 Carro' : '🛵 Moto');
    const st = managerOrderStatus(o);
    const items = (o.items || []).map(it => (it.quantity || 1) + 'x ' + (it.name || '')).filter(Boolean).join(', ');
    const ph = o.pharmacyId ? (db.pharmacies || []).find(x => x.id === o.pharmacyId) : null;
    const detail = [
      ['O que pediu', kindLabel + (o.roundTrip ? ' · ida + espera + volta' : '')],
      ['Itens', items],
      ['Coleta', managerAddrText(o.pickupAddress)],
      ['Entrega/destino', managerAddrText(o.dropoffAddress)],
      ['Farmácia', ph ? ph.name : ''],
      ['Descrição', o.description || ''],
      ['Observação', o.note || ''],
      ['Agendado para', o.scheduledAt ? new Date(o.scheduledAt).toLocaleString('pt-BR', { timeZone:'America/Sao_Paulo' }) : ''],
      ['Pagamento', payLabel(o) + (o.paymentMethod ? ' · ' + o.paymentMethod : '')],
    ];
    out.push({ id:o.id, thread: threadOf(o.id), source:'entrega', category, categoryLabel:kindLabel,
      title: kindLabel.replace(/^\S+\s/, '') + (items ? ' · ' + items.slice(0, 60) : ''),
      familyId: o.familyId || null, familyName: nameOf(o.familyId), professionalName: nameOf(o.courierId),
      professionalLabel: car ? 'Motorista' : 'Motoqueiro',
      status:o.status, statusGroup:st.group, statusLabel:st.label,
      total:o.total || 0, createdAt:o.createdAt || 0, detail: detail.filter(d => d[1]) });
  }
  for (const o of (db.shopOrders || [])) {
    const st = managerOrderStatus(o);
    const items = (o.items || []).map(it => (it.quantity || 1) + 'x ' + (it.name || '')).join(', ');
    const detail = [
      ['O que pediu', 'Compra na lojinha Prepara Téc'],
      ['Itens', items],
      ['Como recebe', o.fulfillment === 'delivery' ? 'Entrega ' + (o.deliveryVehicle === 'car' ? 'de carro' : 'de moto') : 'Buscar na loja'],
      ['Entrega', managerAddrText(o.address || o.dropoffAddress)],
      ['Pagamento', payLabel(o) + (o.paymentMethod ? ' · ' + o.paymentMethod : '')],
    ];
    out.push({ id:o.id, thread: threadOf(o.id), source:'lojinha', category:'lojinha', categoryLabel:'🛒 Lojinha',
      title: 'Lojinha · ' + items.slice(0, 60),
      familyId: o.userId || null, familyName: nameOf(o.userId), professionalName: null, professionalLabel:'Entrega',
      status:o.status, statusGroup:st.group, statusLabel:st.label,
      total:o.total || 0, createdAt:o.createdAt || 0, detail: detail.filter(d => d[1]) });
  }
  for (const o of (db.rentalOrders || [])) {
    const st = managerOrderStatus(o);
    const detail = [
      ['O que pediu', 'Locação · ' + ((o.item && o.item.name) || 'item') + ' · ' + (o.months || 1) + ' mês(es)'],
      ['Entrega pedida para', o.date ? o.date.split('-').reverse().join('/') : ''],
      ['Onde entregar', managerAddrText(o.address)],
      ['Locador recebe', 'R$ ' + Number(o.rentalAmount || 0).toFixed(2).replace('.', ',') + ' · CuidaGo R$ ' + Number(o.platformAmount || 0).toFixed(2).replace('.', ',')],
      ['Pagamento', payLabel(o) + (o.paymentMethod ? ' · ' + o.paymentMethod : '')],
    ];
    if (o.note) detail.push(['Observação da família', o.note]);
    out.push({ id:o.id, thread: threadOf(o.id), source:'locacao', category:'locacao', categoryLabel:'🛏️ Locações',
      title: 'Locação · ' + ((o.item && o.item.name) || ''),
      familyId: o.familyId || null, familyName: nameOf(o.familyId), professionalName: nameOf(o.ownerId),
      professionalLabel: 'Locador',
      status:o.status, statusGroup:st.group, statusLabel:st.label,
      total:o.total || 0, createdAt:o.createdAt || 0, detail: detail.filter(d => d[1]) });
  }
  out.sort((a, b) => b.createdAt - a.createdAt);
  const counts = { total: out.length, byCategory:{}, byStatus:{} };
  for (const o of out) {
    counts.byCategory[o.category] = (counts.byCategory[o.category] || 0) + 1;
    counts.byStatus[o.statusGroup] = (counts.byStatus[o.statusGroup] || 0) + 1;
  }
  return { generatedAt: Date.now(), counts, orders: out.slice(0, 300) };
}
// Snapshot da taxa por pedido (Bruno 2026-12-23): mudar a comissao na
// Gestora (ex.: 20% -> 30% -> 40%) vale so para pedidos NOVOS. Cada pedido
// guarda percentual, base, comissao da casa e repasse do momento em que
// nasceu; o relatorio fiscal le esse snapshot e nunca recalcula o passado
// com a taxa nova. Pedido antigo sem snapshot: valores guardados valem e o
// percentual mostrado e o efetivo derivado deles, marcado como tal.
function pctLabel(v) {
  return v == null || !isFinite(Number(v)) ? '—' : String(round2(Number(v))).replace('.', ',') + '%';
}
function makeRateSnapshot(input) {
  const src = input || {};
  const components = (src.components || []).filter(Boolean).map(c => ({
    label: String(c.label || 'serviço'),
    pct: c.pct == null ? null : round2(Number(c.pct)),
    baseAmount: round2(c.baseAmount || 0),
    commissionAmount: round2(c.commissionAmount || 0),
    receiverAmount: round2(c.receiverAmount || 0),
  }));
  const sumC = k => round2(components.reduce((a, c) => a + (c[k] || 0), 0));
  return {
    capturedAt: Date.now(),
    housePct: src.housePct != null ? round2(Number(src.housePct))
      : components.length === 1 ? components[0].pct : null,
    receiverPct: src.receiverPct != null ? round2(Number(src.receiverPct)) : null,
    baseAmount: src.baseAmount != null ? round2(src.baseAmount) : sumC('baseAmount'),
    commissionAmount: src.commissionAmount != null ? round2(src.commissionAmount) : sumC('commissionAmount'),
    receiverAmount: src.receiverAmount != null ? round2(src.receiverAmount) : sumC('receiverAmount'),
    components,
    note: src.note || null,
  };
}
function refreshRateSnapshot(order) {
  const snap = order && order.rateSnapshot;
  if (!snap) return;
  const comps = snap.components || [];
  snap.baseAmount = round2(comps.reduce((a, c) => a + (c.baseAmount || 0), 0));
  snap.commissionAmount = round2(comps.reduce((a, c) => a + (c.commissionAmount || 0), 0));
  snap.receiverAmount = round2(comps.reduce((a, c) => a + (c.receiverAmount || 0), 0));
  snap.housePct = comps.length === 1 ? comps[0].pct : null;
  snap.updatedAt = Date.now();
}
// Troca/remove componentes do snapshot quando o pedido muda de verdade
// (ex.: moto -> carro com a taxa do carro, retirada no local sem corrida).
// Nao e recalc do passado: e o proprio pedido mudando antes de concluir.
function replaceRateComponents(order, removeFn, component) {
  if (!order) return;
  if (!order.rateSnapshot) order.rateSnapshot = makeRateSnapshot({ components: [] });
  order.rateSnapshot.components = (order.rateSnapshot.components || []).filter(c => !removeFn(c));
  if (component) order.rateSnapshot.components.push({
    label: String(component.label || 'serviço'),
    pct: component.pct == null ? null : round2(Number(component.pct)),
    baseAmount: round2(component.baseAmount || 0),
    commissionAmount: round2(component.commissionAmount || 0),
    receiverAmount: round2(component.receiverAmount || 0),
  });
  refreshRateSnapshot(order);
}
// Extrato da Gestora (Bruno 2026-12-22): tudo que entrou por serviço,
// parte do profissional x parte da Prepara Téc, estornos/créditos, saques
// e saldos. Só valores reais registrados — sem recebimento, zero/vazio.
function managerStatementData(opts) {
  const nameOf = id => { const u = id ? findUserById(id) : null; return u ? u.name : null; };
  const paidAt = o => (o && o.payment && o.payment.paidAt) || o.paidAt || o.createdAt || 0;
  const isPaid = o => o && o.payment && o.payment.status === 'paid';
  // Taxa Asaas registrada de verdade: antecipacao registrada ou diferenca
  // valor x liquido oficial guardada do Asaas. Sem registro: null
  // ("nao registrado" no relatorio fiscal — nunca estimar como fato).
  const feeInfo = o => {
    const p = (o && o.payment) || {};
    if (p.anticipation && p.anticipation.fee != null && isFinite(Number(p.anticipation.fee)))
      return { fee: round2(Number(p.anticipation.fee)), feeLabel: 'taxa de antecipação registrada' };
    if (p.asaasValue != null && p.asaasNetValue != null)
      return { fee: round2(Math.max(0, p.asaasValue - p.asaasNetValue)), feeLabel: 'taxa Asaas (valor − líquido oficial)' };
    return { fee: null, feeLabel: 'não registrado' };
  };
  const payFields = o => ({ ...feeInfo(o),
    chargeId: (o.payment && o.payment.chargeId) || null,
    paymentAmount: o.payment && o.payment.amount != null ? round2(o.payment.amount) : null,
    provider: (o.payment && o.payment.provider) || null });
  // Taxa aplicada NAQUELE pedido (Bruno 2026-12-23): snapshot guardado no
  // pedido; pedido antigo sem snapshot mostra a taxa efetiva derivada dos
  // valores guardados, marcada — nunca a taxa atual da Gestora.
  const rateFields = (o, total, housePart, legacy) => {
    const snap = o && o.rateSnapshot && Array.isArray(o.rateSnapshot.components)
      && o.rateSnapshot.components.length ? o.rateSnapshot : null;
    const effective = total > 0 ? round2(housePart / total * 100) : null;
    if (snap) {
      const compLabel = c => {
        // Locacao: a % e do VALOR FINAL pago pela familia (comissao
        // embutida), nao acrescimo sobre o valor do locador. Mostra as
        // duas leituras rotuladas p/ nao confundir (Bruno 2026-12-23):
        // locador R$300 + 15% do final = familia R$352,94, casa R$52,94;
        // sobre os R$300 do locador isso equivale a +17,65%.
        if (c.label === 'locação' && c.pct != null && c.pct > 0 && c.pct < 100)
          return 'locação ' + pctLabel(c.pct) + ' do valor final pago pela família (comissão embutida; equivale a +'
            + pctLabel(round2(c.pct / (100 - c.pct) * 100)) + ' sobre o valor do locador)';
        return c.label + ' ' + pctLabel(c.pct) + ' casa';
      };
      const label = snap.components.map(compLabel).join(' + ')
        + (snap.note ? ' (' + snap.note + ')' : '');
      return { rateSnapshot: snap, rateLabel: label,
        housePctApplied: snap.housePct != null ? snap.housePct : effective,
        rateSource: 'snapshot do pedido' };
    }
    if (legacy && legacy.label) return { rateSnapshot: null, rateLabel: legacy.label,
      housePctApplied: legacy.pct != null ? legacy.pct : effective,
      rateSource: legacy.source || 'guardado no pedido' };
    return { rateSnapshot: null,
      rateLabel: effective == null ? 'taxa não guardada (pedido antigo)'
        : 'efetiva ' + pctLabel(effective) + ' casa (pedido antigo: % configurado não guardado, valores guardados)',
      housePctApplied: effective, rateSource: 'efetiva dos valores guardados' };
  };
  const rows = [];
  for (const o of (db.orders || [])) {
    if (!isPaid(o)) continue;
    const cleaning = isCleaningOrder(o);
    rows.push({ id: o.id, at: paidAt(o), category: cleaning ? 'faxina' : 'cuidador',
      categoryLabel: cleaning ? '🧹 Faxina' : '🧑‍⚕️ Cuidador',
      whatLabel: cleaning ? 'Faxina · ' + (CLEANING_SIZES[o.cleaningSize] || 'casa')
        : 'Plantão de cuidador(a) de ' + durationLabel(o) + (o.place === 'hospital' ? ' · no hospital' : ' · em casa'),
      serviceDate: o.date || null,
      clientName: nameOf(o.familyId), professionalName: nameOf(o.caregiverId),
      professionalLabel: cleaning ? 'Faxineiro(a)' : 'Cuidador(a)',
      total: round2(o.total || 0), professionalPart: round2((o.split && o.split.caregiver) || 0),
      housePart: round2((o.split && o.split.manager) || 0),
      ...rateFields(o, round2(o.total || 0), round2((o.split && o.split.manager) || 0)),
      ...payFields(o),
      method: o.paymentMethod || (o.payment && o.payment.method) || null, status: o.status });
  }
  for (const o of (db.deliveryOrders || [])) {
    if (!isPaid(o) || o.kind === 'shop') continue;
    const loja = o.kind === 'pharmacy' || !!o.pharmacyId;
    const car = o.vehicleType === 'car';
    const itemsText = (o.items || []).map(it => (it.quantity || 1) + 'x ' + (it.name || '')).filter(t => t.trim() !== 'x').join(', ');
    const ph = o.pharmacyId ? (db.pharmacies || []).find(x => x.id === o.pharmacyId) : null;
    const kindWhat = { pharmacy: 'Compra em loja/farmácia', elderly_ride: 'Carro com idoso',
      person_ride: car ? 'Corrida de carro' : 'Corrida de moto',
      caregiver_ride: car ? 'Transporte do cuidador (carro)' : 'Transporte do cuidador (moto)',
      errand: car ? 'Busca/entrega de carro' : 'Busca/entrega de moto' }[o.kind]
      || (loja ? 'Compra em loja/farmácia' : (car ? 'Corrida de carro' : 'Corrida de moto'));
    rows.push({ id: o.id, at: paidAt(o), category: loja ? 'lojas' : (car ? 'carro' : 'moto'),
      categoryLabel: loja ? '💊 Lojas de entrega' : (car ? '🚗 Carro' : '🛵 Moto'),
      whatLabel: kindWhat + (itemsText ? ' · ' + itemsText : '') + (o.roundTrip ? ' · ida + espera + volta' : ''),
      itemsText: itemsText || null, storeName: ph ? ph.name : null,
      clientName: nameOf(o.familyId),
      professionalName: loja ? [ph ? ph.name : null, nameOf(o.courierId)].filter(Boolean).join(' + ') || null : nameOf(o.courierId),
      professionalLabel: loja ? 'Loja + entrega' : (car ? 'Motorista' : 'Motoqueiro'),
      total: round2(o.total || 0),
      professionalPart: round2((o.courierAmount || 0) + (o.pharmacyAmount || 0)),
      housePart: round2((o.commissionAmount || 0) + (o.platformAmount || 0)),
      ...rateFields(o, round2(o.total || 0),
        round2((o.commissionAmount || 0) + (o.platformAmount || 0)),
        loja && o.commissionPct != null ? {
          label: 'loja ' + pctLabel(o.commissionPct) + ' casa (guardado no pedido)'
            + (((o.platformAmount || 0) > 0 || (o.courierAmount || 0) > 0)
              ? ' + corrida % não guardado (pedido antigo)' : ''),
          pct: null } : null),
      ...payFields(o),
      method: o.paymentMethod || (o.payment && o.payment.method) || null, status: o.status });
  }
  for (const o of (db.shopOrders || [])) {
    if (!isPaid(o)) continue;
    const shopItems = (o.items || []).map(it => (it.quantity || 1) + 'x ' + (it.name || '')).join(', ');
    // Entrega da lojinha (moto/carro) e uma corrida ligada: a parte do
    // motoqueiro/motorista e a comissao da corrida entram NESTA linha
    // (o bruto ja inclui a taxa de entrega — nao conta duas vezes).
    const ride = (db.deliveryOrders || []).find(x => x.kind === 'shop' && x.shopOrderId === o.id) || null;
    const productBase = round2(o.subtotal != null ? o.subtotal : Math.max(0, (o.total || 0) - (o.deliveryFee || 0)));
    const courierPart = ride ? round2(ride.courierAmount || 0) : 0;
    const housePart = round2(Math.max(0, (o.total || 0) - courierPart));
    const rideComps = ride && ride.rateSnapshot && Array.isArray(ride.rateSnapshot.components)
      ? ride.rateSnapshot.components : (ride && (ride.deliveryFee || 0) > 0
        ? [{ label: ride.vehicleType === 'car' ? 'corrida carro (entrega lojinha)' : 'corrida moto (entrega lojinha)',
             pct: ride.platformPct != null ? ride.platformPct : null,
             baseAmount: round2(ride.deliveryFee || 0),
             commissionAmount: round2(ride.platformAmount || 0), receiverAmount: courierPart }] : []);
    const pseudo = { rateSnapshot: { housePct: null, note: (o.deliveryFee || 0) > 0 && !ride
        ? 'entrega cobrada à parte sem corrida detalhada (pedido antigo)' : null,
      components: [{ label: 'lojinha (receita própria da casa, sem comissão de terceiro)', pct: 100,
        baseAmount: productBase, commissionAmount: productBase, receiverAmount: 0 }, ...rideComps] } };
    rows.push({ id: o.id, at: paidAt(o), category: 'lojinha', categoryLabel: '🛒 Lojinha Prepara Téc',
      whatLabel: 'Compra na lojinha' + (shopItems ? ' · ' + shopItems : '')
        + (ride ? ' · entrega ' + (ride.vehicleType === 'car' ? 'de carro' : 'de moto') : ''),
      itemsText: shopItems || null,
      clientName: nameOf(o.userId),
      professionalName: ride ? nameOf(ride.courierId) : null,
      professionalLabel: ride ? (ride.vehicleType === 'car' ? 'Motorista (entrega lojinha)' : 'Motoqueiro (entrega lojinha)') : 'Prepara Téc/CuidaGo',
      total: round2(o.total || 0), professionalPart: courierPart, housePart,
      ...rateFields(pseudo, round2(o.total || 0), housePart),
      ...payFields(o),
      method: o.paymentMethod || (o.payment && o.payment.method) || null, status: o.status });
  }
  for (const o of (db.rentalOrders || [])) {
    if (!isPaid(o)) continue;
    rows.push({ id: o.id, at: paidAt(o), category: 'locacao', categoryLabel: '🛏️ Locações',
      whatLabel: 'Locação · ' + ((o.item && o.item.name) || 'item') + ' · ' + (o.months || 1) + ' mês(es)',
      serviceDate: o.date || null,
      clientName: nameOf(o.familyId), professionalName: nameOf(o.ownerId),
      professionalLabel: 'Locador',
      total: round2(o.total || 0), professionalPart: round2(o.rentalAmount || 0),
      housePart: round2(o.platformAmount || 0),
      ...rateFields(o, round2(o.total || 0), round2(o.platformAmount || 0),
        o.commissionPct != null ? {
          label: 'locação ' + pctLabel(o.commissionPct) + ' do valor final pago pela família (comissão embutida'
            + (o.commissionPct > 0 && o.commissionPct < 100
              ? '; equivale a +' + pctLabel(round2(o.commissionPct / (100 - o.commissionPct) * 100)) + ' sobre o valor do locador' : '')
            + '; guardado no pedido)',
          pct: round2(o.commissionPct) } : null),
      ...payFields(o),
      method: o.paymentMethod || (o.payment && o.payment.method) || null, status: o.status });
  }
  // Prime pago (receita 100% da casa) e gorjetas pagas (100% do cuidador).
  // Limitacao honesta: o Prime guarda so a cobranca mais recente por pessoa.
  for (const u of (db.users || [])) {
    const p = u.prime && u.prime.payment;
    if (!p || p.status !== 'paid') continue;
    rows.push({ id: 'prime-' + u.id, at: p.paidAt || p.createdAt || 0, category: 'prime',
      categoryLabel: '⭐ Prime', whatLabel: 'Assinatura Prime (30 dias)',
      clientName: u.name || null, professionalName: null, professionalLabel: 'Prepara Téc/CuidaGo',
      total: round2(p.amount || 0), professionalPart: 0, housePart: round2(p.amount || 0),
      rateSnapshot: null, rateLabel: 'Prime 100% casa', housePctApplied: 100,
      rateSource: 'receita própria',
      ...payFields({ payment: p }), method: u.prime.method || p.method || null, status: 'completed' });
  }
  for (const t of (db.tips || [])) {
    if (t.status !== 'paid') continue;
    rows.push({ id: t.id, at: t.paidAt || t.createdAt || 0, category: 'gorjeta',
      categoryLabel: '💝 Gorjeta', whatLabel: 'Gorjeta para o cuidador (100% dele)',
      clientName: nameOf(t.familyId), professionalName: nameOf(t.caregiverId),
      professionalLabel: 'Cuidador(a)',
      total: round2(t.amount || 0), professionalPart: round2(t.amount || 0), housePart: 0,
      rateSnapshot: null, rateLabel: 'gorjeta 0% casa (100% do cuidador)',
      housePctApplied: 0, rateSource: 'regra da gorjeta',
      fee: null, feeLabel: 'não registrado', chargeId: t.chargeId || null,
      paymentAmount: t.chargeAmount != null ? round2(t.chargeAmount) : null,
      provider: t.provider || null, method: t.method || null, status: 'completed' });
  }
  rows.sort((a, b) => b.at - a.at);
  const sum = (list, fn) => round2(list.reduce((a, x) => a + (Number(fn(x)) || 0), 0));
  const byCategory = {};
  for (const r of rows) {
    const c = byCategory[r.category] || (byCategory[r.category] = { category: r.category, label: r.categoryLabel, count: 0, gross: 0, professionalPart: 0, housePart: 0 });
    c.count++; c.gross = round2(c.gross + r.total);
    c.professionalPart = round2(c.professionalPart + r.professionalPart);
    c.housePart = round2(c.housePart + r.housePart);
  }
  // Estornos e créditos devolvidos ao cliente (valores reais registrados).
  const refunds = [];
  const refundSources = [
    ...(db.orders || []).map(o => [o, isCleaningOrder(o) ? 'faxina' : 'cuidador', isCleaningOrder(o) ? '🧹 Faxina' : '🧑‍⚕️ Cuidador', nameOf(o.caregiverId)]),
    ...(db.deliveryOrders || []).filter(o => o.kind !== 'shop').map(o => [o, (o.kind === 'pharmacy' || o.pharmacyId) ? 'lojas' : (o.vehicleType === 'car' ? 'carro' : 'moto'), (o.kind === 'pharmacy' || o.pharmacyId) ? '💊 Lojas de entrega' : (o.vehicleType === 'car' ? '🚗 Carro' : '🛵 Moto'), nameOf(o.courierId)]),
    ...(db.shopOrders || []).map(o => [o, 'lojinha', '🛒 Lojinha Prepara Téc', null]),
    ...(db.rentalOrders || []).map(o => [o, 'locacao', '🛏️ Locações', nameOf(o.ownerId)]),
  ];
  for (const [o, category, categoryLabel, professionalName] of refundSources) {
    const st = o.payment && o.payment.status;
    if (st === 'refunded' || st === 'credited' || ['refund', 'credit'].includes(o.refundChoice)) {
      refunds.push({ id: o.id, at: o.refundResolvedAt || o.updatedAt || o.createdAt || 0,
        kind: st === 'credited' || o.refundChoice === 'credit' ? 'crédito no app' : 'estorno',
        category, categoryLabel, professionalName,
        clientName: nameOf(o.familyId || o.userId),
        total: round2(o.total || 0),
        amount: round2(o.refundableAmount != null ? o.refundableAmount : (o.total || 0)) });
    }
  }
  refunds.sort((a, b) => b.at - a.at);
  // Saldos da casa: disponível (créditos liberados menos saques) e a liberar
  // (repasses pendentes registrados + parte da casa de pedidos pagos ainda
  // não concluídos, que ainda não virou crédito).
  const managerIds = db.users.filter(x => x.role === 'manager').map(x => x.id);
  const houseEntries = db.walletEntries.filter(e => managerIds.includes(e.userId) || e.userId === 'manager');
  let available = 0;
  for (const e of houseEntries) {
    if (e.type === 'credit' && e.status === 'available') available += e.amount;
    else if (e.type === 'withdraw') available -= e.amount;
  }
  // Repasses aos profissionais/lojas (Bruno 2026-12-22): quem recebeu,
  // quanto, quando e de qual serviço; e o que ainda falta repassar.
  // status 'available' = repasse feito/liberado; 'pending' = falta repassar.
  const kindLabel = { shift: 'Plantão de cuidador', cleaning: 'Faxina', tip: 'Gorjeta',
    cancel_fee: 'Taxa de cancelamento', proportional: 'Plantão proporcional',
    exit_fee: 'Taxa de saída', pharmacy_sale: 'Venda da loja/farmácia', rental: 'Locação de cama/utensílio (locador)', rental_commission: 'Comissão de locação',
    delivery_ride: 'Entrega/corrida', delivery: 'Entrega' };
  const serviceLabelOf = e => {
    const o = e.orderId ? (db.orders || []).find(x => x.id === e.orderId) : null;
    if (o) return isCleaningOrder(o) ? '🧹 Faxina' : '🧑‍⚕️ Cuidador';
    const d = e.deliveryOrderId ? (db.deliveryOrders || []).find(x => x.id === e.deliveryOrderId) : null;
    if (d) return (d.kind === 'pharmacy' || d.pharmacyId) ? '💊 Lojas de entrega' : (d.vehicleType === 'car' ? '🚗 Carro' : '🛵 Moto');
    return kindLabel[e.kind] || 'Serviço';
  };
  const payouts = db.walletEntries
    .filter(e => e.type === 'credit' && (e.amount || 0) > 0 && !managerIds.includes(e.userId) && e.userId !== 'manager')
    .map(e => ({ id: e.id, at: e.releasedAt || e.createdAt || 0, createdAt: e.createdAt || 0,
      userName: nameOf(e.userId) || 'profissional/loja', amount: round2(e.amount),
      status: e.status, done: e.status === 'available',
      kindLabel: kindLabel[e.kind] || e.kind || 'repasse', serviceLabel: serviceLabelOf(e),
      method: e.paymentMethod || null }))
    .sort((a, b) => b.at - a.at);
  const pendingPayouts = payouts.filter(p => !p.done);
  const openHousePart = sum(rows.filter(r => !['completed', 'delivered', 'cancelled'].includes(r.status)), r => r.housePart);
  const withdrawals = houseEntries.filter(e => e.type === 'withdraw')
    .map(e => ({ id: e.id, at: e.createdAt, amount: round2(e.amount), status: e.status, transferId: e.transferId || null }))
    .sort((a, b) => b.at - a.at);
  // De onde veio o "Você tem para receber" (Bruno 2026-12-22): cada real
  // detalhado — produto/serviço, cliente, profissional/loja, total pago,
  // parte do profissional, parte dele e situação. A soma das linhas é,
  // por construção, liberado (créditos da casa − saques) + a liberar
  // (parte da casa de pedidos pagos em andamento) = toReceive.
  const rowById = {}; for (const r of rows) rowById[r.id] = r;
  const houseKindLabel = { manager_cancel_fee: 'Taxa de cancelamento (parte da casa)',
    delivery_commission: 'Comissão de entrega/loja', rental_commission: 'Comissão de locação', rental: 'Locação de cama/utensílio', shift: 'Plantão de cuidador',
    cleaning: 'Faxina' };
  const detailFromRow = (r, amount, situation, reason, at) => ({
    id: (situation === 'a_liberar' ? 'open-' : 'credit-') + r.id + '-' + at,
    orderId: r.id, at: at || r.at, paidAt: r.at, category: r.category,
    categoryLabel: r.categoryLabel, whatLabel: r.whatLabel || r.categoryLabel,
    itemsText: r.itemsText || null, storeName: r.storeName || null,
    serviceDate: r.serviceDate || null,
    clientName: r.clientName, professionalName: r.professionalName,
    professionalLabel: r.professionalLabel || 'Profissional/loja',
    total: r.total, professionalPart: r.professionalPart, housePart: r.housePart,
    amount: round2(amount), method: r.method, status: r.status,
    situation, reason });
  const toReceiveDetail = [];
  for (const e of houseEntries) {
    if (e.type === 'credit' && e.status === 'available') {
      const r = rowById[e.orderId] || rowById[e.deliveryOrderId] || rowById[e.shopOrderId];
      if (r) {
        toReceiveDetail.push(detailFromRow(r, e.amount, 'liberado',
          e.kind === 'manager_cancel_fee' ? 'Taxa de cancelamento retida — já liberada para sacar.'
          : 'Serviço concluído — sua parte já liberada para sacar.', e.createdAt));
      } else {
        // Crédito sem recebimento pago correspondente (ex.: taxa de
        // cancelamento de pedido estornado): detalha pelo pedido, se houver.
        const o = (db.orders || []).find(x => x.id === e.orderId)
          || (db.deliveryOrders || []).find(x => x.id === e.deliveryOrderId) || null;
        const cleaning = o ? isCleaningOrder(o) : false;
        toReceiveDetail.push({ id: 'credit-' + e.id, orderId: e.orderId || e.deliveryOrderId || null,
          at: e.createdAt || 0, paidAt: o ? paidAt(o) : (e.createdAt || 0),
          category: cleaning ? 'faxina' : 'cuidador',
          categoryLabel: cleaning ? '🧹 Faxina' : '🧑‍⚕️ Cuidador',
          whatLabel: (houseKindLabel[e.kind] || 'Crédito da casa')
            + (o && o.date ? ' · serviço de ' + o.date.split('-').reverse().join('/') : ''),
          itemsText: null, storeName: null, serviceDate: o ? (o.date || null) : null,
          clientName: o ? nameOf(o.familyId || o.userId) : null,
          professionalName: o ? nameOf(o.caregiverId || o.courierId) : null,
          professionalLabel: cleaning ? 'Faxineiro(a)' : 'Cuidador(a)',
          total: o ? round2(o.total || 0) : null,
          professionalPart: o && o.split ? round2(o.split.caregiver || 0) : null,
          housePart: round2(e.amount), amount: round2(e.amount),
          method: o ? (o.paymentMethod || null) : null, status: o ? o.status : null,
          situation: 'liberado',
          reason: e.kind === 'manager_cancel_fee'
            ? 'Taxa de cancelamento retida — já liberada para sacar.'
            : 'Crédito liberado na carteira da Gestora — já pode sacar.' });
      }
    } else if (e.type === 'withdraw') {
      toReceiveDetail.push({ id: 'withdraw-' + e.id, orderId: null,
        at: e.createdAt || 0, paidAt: e.createdAt || 0, category: 'saque',
        categoryLabel: '💸 Saque', whatLabel: 'Saque Pix já feito por você',
        itemsText: null, storeName: null, serviceDate: null, clientName: null,
        professionalName: null, professionalLabel: null, total: null,
        professionalPart: null, housePart: null, amount: round2(-(e.amount || 0)),
        method: 'Pix', status: e.status || null, situation: 'saque',
        reason: 'Você já sacou este valor — por isso ele é descontado do total.' });
    }
  }
  const openReason = st2 => ({
    pending: 'Cliente já pagou e está buscando profissional — libera quando o serviço terminar.',
    no_caregiver: 'Cliente já pagou, ainda sem profissional — libera quando o serviço terminar.',
    scheduled_paid: 'Cliente já pagou e o serviço está agendado — libera quando terminar.',
    accepted: 'Profissional aceitou e o serviço vai acontecer — libera quando terminar.',
    arrived: 'Profissional chegou — libera quando o serviço terminar.',
    in_progress: 'Serviço em andamento — libera quando terminar.',
    paid: 'Cliente já pagou, pedido a separar — libera quando entregar/terminar.',
    preparing: 'Loja separando o pedido — libera quando entregar.',
    paid_waiting_pharmacy: 'Cliente já pagou, loja separando — libera quando entregar.',
    waiting_courier: 'Aguardando motoqueiro/motorista — libera quando entregar.',
    courier_accepted: 'Entrega a caminho — libera quando entregar.',
    collected: 'Produto coletado, entrega a caminho — libera quando entregar.',
    out_for_delivery: 'Entrega a caminho — libera quando entregar.',
    ready_pickup: 'Pronto para buscar — libera quando o cliente retirar/terminar.',
  }[st2] || 'Cliente já pagou e o serviço ainda não terminou — libera quando terminar.');
  for (const r of rows) {
    if (['completed', 'delivered', 'cancelled'].includes(r.status)) continue;
    if (!(r.housePart > 0)) continue;
    toReceiveDetail.push(detailFromRow(r, r.housePart, 'a_liberar', openReason(r.status), r.at));
  }
  toReceiveDetail.sort((a, b) => b.at - a.at);
  const detailTotal = sum(toReceiveDetail, d => d.amount);
  const anticipationOrders = [...(db.orders || []), ...(db.shopOrders || []), ...(db.deliveryOrders || [])]
    .filter(o => o.payment && o.payment.anticipation);
  return { generatedAt: Date.now(), rows: (opts && opts.allRows) ? rows : rows.slice(0, 500), byCategory: Object.values(byCategory),
    totals: { count: rows.length, gross: sum(rows, r => r.total),
      professionalPart: sum(rows, r => r.professionalPart), housePart: sum(rows, r => r.housePart),
      refundTotal: sum(refunds, r => r.amount),
      anticipationFeeTotal: round2(anticipationOrders.reduce((a, o) => a + ((o.payment.anticipation && o.payment.anticipation.fee) || 0), 0)) },
    refunds: (opts && opts.allRows) ? refunds : refunds.slice(0, 100), withdrawals: withdrawals.slice(0, 100),
    payouts: payouts.slice(0, 200),
    toReceiveDetail: toReceiveDetail.slice(0, 300), detailTotal,
    balance: { available: round2(available),
      // Sua parte a liberar: pedidos já pagos ainda em andamento.
      housePendingRelease: openHousePart,
      // Você tem para receber = sua parte liberada + sua parte a liberar.
      toReceive: round2(available + openHousePart),
      payoutDoneTotal: sum(payouts.filter(p => p.done), p => p.amount),
      pendingPayoutTotal: sum(pendingPayouts, p => p.amount),
      openHousePart } };
}


// Relatorio fiscal mensal da Gestora (Bruno 2026-12-23): separa o que so
// PASSOU pelo Asaas (repasse de terceiro) do que e receita da casa
// (comissao), para contador/MEI/IR nao tratarem o bruto como faturamento.
// So dados reais registrados; taxa Asaas sem registro = "nao registrado".
function fiscalMonthKey(at) {
  return new Date((at || 0) - 3 * 3600000).toISOString().slice(0, 7); // America/Sao_Paulo
}
function managerFiscalReport(monthRaw) {
  const nowKey = fiscalMonthKey(Date.now());
  const month = /^\d{4}-\d{2}$/.test(String(monthRaw || '')) ? String(monthRaw) : nowKey;
  const st = managerStatementData({ allRows: true });
  const rows = (st.rows || []).filter(r => fiscalMonthKey(r.at) === month)
    .sort((a, b) => a.at - b.at);
  const refunds = (st.refunds || []).filter(r => fiscalMonthKey(r.at) === month)
    .sort((a, b) => a.at - b.at);
  const sum = (list, fn) => round2(list.reduce((a, x) => a + (Number(fn(x)) || 0), 0));
  const gross = sum(rows, r => r.total);
  const repasse = sum(rows, r => r.professionalPart);
  const commissionGross = sum(rows, r => r.housePart);
  const feesKnown = sum(rows.filter(r => r.fee != null), r => r.fee);
  const feesUnknownCount = rows.filter(r => r.fee == null).length;
  const refundTotal = sum(refunds, r => r.amount);
  const byCategory = {};
  // Resumo agrupado por taxa aplicada (Bruno 2026-12-23): se no mesmo mes
  // a taxa mudou (ex.: 20% ate dia X, 30% depois), cada taxa aparece com
  // quantos pedidos, bruto, repasse e comissao — dia a dia fica no detalhe.
  const byRate = {};
  for (const r of rows) {
    const c = byCategory[r.category] || (byCategory[r.category] = { category: r.category, label: r.categoryLabel, count: 0, gross: 0, repasse: 0, commission: 0, feesKnown: 0, feesUnknownCount: 0, _rates: {} });
    c.count++; c.gross = round2(c.gross + r.total); c.repasse = round2(c.repasse + r.professionalPart);
    c.commission = round2(c.commission + r.housePart);
    if (r.fee != null) c.feesKnown = round2(c.feesKnown + r.fee); else c.feesUnknownCount++;
    const rateLabel = r.rateLabel || 'taxa não guardada';
    const cr = c._rates[rateLabel] || (c._rates[rateLabel] = { rateLabel, housePctApplied: r.housePctApplied != null ? r.housePctApplied : null, count: 0, gross: 0, repasse: 0, commission: 0 });
    cr.count++; cr.gross = round2(cr.gross + r.total);
    cr.repasse = round2(cr.repasse + r.professionalPart);
    cr.commission = round2(cr.commission + r.housePart);
    const rk = r.category + '|' + rateLabel;
    const br = byRate[rk] || (byRate[rk] = { category: r.category, categoryLabel: r.categoryLabel, rateLabel, housePctApplied: r.housePctApplied != null ? r.housePctApplied : null, count: 0, gross: 0, repasse: 0, commission: 0, firstAt: r.at, lastAt: r.at });
    br.count++; br.gross = round2(br.gross + r.total);
    br.repasse = round2(br.repasse + r.professionalPart);
    br.commission = round2(br.commission + r.housePart);
    if (r.at < br.firstAt) br.firstAt = r.at;
    if (r.at > br.lastAt) br.lastAt = r.at;
  }
  for (const c of Object.values(byCategory)) {
    c.ratesApplied = Object.values(c._rates).sort((a, b) => b.gross - a.gross);
    delete c._rates;
    c.effectivePct = c.gross > 0 ? round2(c.commission / c.gross * 100) : null;
  }
  for (const br of Object.values(byRate))
    br.effectivePct = br.gross > 0 ? round2(br.commission / br.gross * 100) : null;
  // Medidor do ano / teto MEI (Bruno 2026-12-23): o teto conta SO a
  // comissao/receita da casa acumulada no ano — o bruto que passou pelo
  // app e repasse de terceiro e NUNCA soma no teto (senao estoura o MEI
  // facil). Receita fora do CuidaGo (cursos/Hotmart etc.) nao entra aqui:
  // contador soma e confirma ocupacao/teto proporcional.
  const year = month.slice(0, 4);
  const yearRows = (st.rows || []).filter(r => fiscalMonthKey(r.at).slice(0, 4) === year);
  const yearRefunds = (st.refunds || []).filter(r => fiscalMonthKey(r.at).slice(0, 4) === year);
  const meiCeiling = (db.settings && typeof db.settings.meiCeiling === 'number' && db.settings.meiCeiling > 0)
    ? db.settings.meiCeiling : 81000;
  const yearCommission = sum(yearRows, r => r.housePart);
  const yearMeter = {
    year, ceiling: round2(meiCeiling),
    commissionAccumulated: yearCommission,
    grossAccumulated: sum(yearRows, r => r.total),
    repasseAccumulated: sum(yearRows, r => r.professionalPart),
    refundAccumulated: sum(yearRefunds, r => r.amount),
    count: yearRows.length,
    pctOfCeiling: meiCeiling > 0 ? round2(yearCommission / meiCeiling * 100) : null,
    remaining: round2(meiCeiling - yearCommission),
    level: yearCommission >= meiCeiling ? 'estourou'
      : yearCommission >= meiCeiling * 0.9 ? 'perigo'
      : yearCommission >= meiCeiling * 0.7 ? 'atencao' : 'ok',
  };
  const byReceiver = {};
  for (const r of rows) {
    const name = r.professionalName || (r.professionalPart > 0 ? '(recebedor não identificado no pedido)' : 'Prepara Téc/CuidaGo (receita própria)');
    const k = name + '|' + (r.professionalLabel || '');
    const c = byReceiver[k] || (byReceiver[k] = { name, label: r.professionalLabel || '', count: 0, gross: 0, repasse: 0, commission: 0 });
    c.count++; c.gross = round2(c.gross + r.total); c.repasse = round2(c.repasse + r.professionalPart);
    c.commission = round2(c.commission + r.housePart);
  }
  const months = [...new Set([...(st.rows || []), ...(st.refunds || [])].map(r => fiscalMonthKey(r.at)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
  if (!months.includes(nowKey)) months.unshift(nowKey);
  return {
    month, months, generatedAt: Date.now(),
    totals: {
      count: rows.length, gross, repasse, commissionGross,
      feesKnown, feesUnknownCount,
      // Liquida so apos taxas REGISTRADAS; se houver taxa nao registrada,
      // o valor real pode ser menor — a tela avisa, nao estima.
      commissionNetAfterKnownFees: round2(commissionGross - feesKnown),
      refundCount: refunds.length, refundTotal,
      grossMinusRefunds: round2(gross - refundTotal),
      unclassified: round2(gross - repasse - commissionGross),
    },
    yearMeter,
    byCategory: Object.values(byCategory).sort((a, b) => b.gross - a.gross),
    byRate: Object.values(byRate).sort((a, b) => a.firstAt - b.firstAt || b.gross - a.gross),
    byReceiver: Object.values(byReceiver).sort((a, b) => (b.repasse + b.commission) - (a.repasse + a.commission)),
    rows, refunds,
    notes: [
      'Valor bruto = tudo que o cliente pagou e passou pelo Asaas. Não é faturamento da Prepara Téc/CuidaGo.',
      'Repasse = parte do profissional/locador/lojista (dinheiro de terceiro). Comissão bruta = parte da casa antes das taxas do Asaas.',
      'Cada pedido mostra valor do pedido, valor do profissional, comissão da casa e a porcentagem da casa NAQUELE pedido (snapshot guardado quando o pedido nasceu). Mudar a taxa na Gestora vale só para pedidos novos: pedido antigo nunca é recalculado com a taxa nova. Pedido antigo sem snapshot mostra a taxa efetiva derivada dos valores guardados, marcada como tal.',
      'Taxa Asaas só aparece quando registrada de verdade (antecipação registrada ou valor × líquido oficial do Asaas). Sem registro: "não registrado" — confira no extrato do Asaas, aqui não se estima.',
      'Estornos/créditos do mês são listados à parte; um estorno pode se referir a pagamento de mês anterior. Confira com o contador antes de fechar o mês.',
      'Prime guarda só a cobrança mais recente de cada pessoa; renovações antigas podem não aparecer aqui.',
      'Todos os serviços pagos entram na mesma tabela: cuidador, faxina, lojas/farmácia, motorista, motoqueiro, locação de cama/utensílios, lojinha, Prime e gorjeta — cada pedido com valor do pedido, valor do recebedor, comissão da casa em R$ e a % da época. A nota da casa é só sobre a comissão/receita própria, nunca sobre o bruto.',
      'Locação: a % é do valor FINAL pago pela família (comissão embutida no preço). Ex.: locador quer R$ 300,00, família paga R$ 352,94, casa fica com R$ 52,94 = 15% do valor final — o que equivale a +17,65% sobre os R$ 300,00 do locador. Não some as duas leituras.',
      'Prime é receita integral da casa (100%); gorjeta é repasse integral ao cuidador (0% da casa). Nenhuma comissão é inventada nesses dois.',
      'Medidor do ano/teto MEI: o teto deve contar só a comissão/receita da casa acumulada — o bruto que passou pelo app não é faturamento e não soma no teto. Este medidor conta só o CuidaGo; receita fora do app (cursos, Hotmart etc.) o contador soma à parte e confirma ocupação e teto proporcional.',
      'Relatório de apoio ao contador — não substitui nota fiscal nem a conferência no Asaas.',
    ],
  };
}
function fiscalReportCsv(rep) {
  const num = v => v == null ? 'não registrado' : Number(v).toFixed(2).replace('.', ',');
  const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const when = at => at ? new Date(at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';
  const L = [];
  L.push('Relatório fiscal CuidaGo/Prepara Téc — mês ' + rep.month);
  L.push('Gerado em;' + when(rep.generatedAt));
  L.push('');
  L.push('RESUMO DO MÊS');
  L.push('Valor bruto que passou pelo Asaas (NÃO é faturamento da casa);' + num(rep.totals.gross));
  L.push('Repasse a profissionais/locadores/lojistas (dinheiro de terceiro);' + num(rep.totals.repasse));
  L.push('Comissão bruta da casa (receita antes das taxas Asaas);' + num(rep.totals.commissionGross));
  L.push('Taxas Asaas registradas;' + num(rep.totals.feesKnown) + ';pedidos sem taxa registrada;' + rep.totals.feesUnknownCount);
  L.push('Comissão após taxas registradas (pode baixar se houver taxa não registrada);' + num(rep.totals.commissionNetAfterKnownFees));
  L.push('Estornos/créditos registrados no mês;' + num(rep.totals.refundTotal) + ';quantidade;' + rep.totals.refundCount);
  L.push('Bruto menos estornos do mês (conferir com contador);' + num(rep.totals.grossMinusRefunds));
  if (Math.abs(rep.totals.unclassified) >= 0.01)
    L.push('Diferença não classificada (bruto − repasse − comissão);' + num(rep.totals.unclassified));
  if (rep.yearMeter) {
    const ym = rep.yearMeter;
    L.push('');
    L.push('MEDIDOR DO ANO ' + ym.year + ' / TETO MEI (só a comissão conta no teto; bruto NÃO soma)');
    L.push('Comissão/receita da casa acumulada no ano (base que declara);' + num(ym.commissionAccumulated));
    L.push('Teto MEI anual configurado na Gestora (contador confirma ocupação/teto proporcional);' + num(ym.ceiling));
    L.push('Percentual do teto usado só pela comissão do CuidaGo;' + (ym.pctOfCeiling == null ? '—' : num(ym.pctOfCeiling) + '%'));
    L.push('Falta para o teto (só CuidaGo; somar receita fora do app à parte);' + num(ym.remaining));
    L.push('Bruto que passou pelo app no ano (NÃO é faturamento, NÃO soma no teto);' + num(ym.grossAccumulated));
    L.push('Repasse de terceiro no ano;' + num(ym.repasseAccumulated));
    L.push('Situação;' + cell({ ok: 'ok', atencao: 'atenção: passou de 70% do teto', perigo: 'perigo: passou de 90% do teto', estourou: 'estourou o teto configurado' }[ym.level] || ym.level));
  }
  L.push('');
  L.push('POR TIPO DE SERVIÇO');
  L.push(['Tipo','Pedidos pagos','Valor dos pedidos (bruto)','Valor do profissional/locador/lojista (repasse)','Comissão da casa','% efetiva da casa no tipo','Taxas aplicadas no mês','Taxas Asaas registradas','Sem taxa registrada'].join(';'));
  for (const c of rep.byCategory)
    L.push([cell(c.label), c.count, num(c.gross), num(c.repasse), num(c.commission),
      c.effectivePct == null ? '—' : num(c.effectivePct),
      cell((c.ratesApplied || []).map(x => x.rateLabel + ' (' + x.count + ' pedido(s))').join(' | ')),
      num(c.feesKnown), c.feesUnknownCount].join(';'));
  L.push('');
  L.push('RESUMO POR TAXA APLICADA (se a taxa mudou no mês, cada taxa aparece separada)');
  L.push(['Tipo','Taxa aplicada naquele período','% efetiva da casa','Pedidos','Primeiro pedido','Último pedido','Valor dos pedidos','Valor do profissional','Comissão da casa'].join(';'));
  for (const c of (rep.byRate || []))
    L.push([cell(c.categoryLabel), cell(c.rateLabel),
      c.effectivePct == null ? 'ver taxa aplicada' : num(c.effectivePct),
      c.count, when(c.firstAt), when(c.lastAt), num(c.gross), num(c.repasse), num(c.commission)].join(';'));
  L.push('');
  L.push('POR RECEBEDOR');
  L.push(['Recebedor','Papel','Pedidos','Bruto','Repasse ao recebedor','Comissão da casa'].join(';'));
  for (const c of rep.byReceiver)
    L.push([cell(c.name), cell(c.label), c.count, num(c.gross), num(c.repasse), num(c.commission)].join(';'));
  L.push('');
  L.push('DETALHE POR PEDIDO PAGO');
  L.push(['Data/hora do pagamento','Pedido','Tipo','Descrição','Cliente','Recebedor','Método','Cobrança Asaas','Valor do pedido','Valor do profissional/locador/lojista','Comissão da casa','% efetiva da casa neste pedido','Taxa aplicada neste pedido (componentes)','Taxa Asaas','Status do pedido'].join(';'));
  for (const r of rep.rows)
    L.push([when(r.at), cell(r.id), cell(r.categoryLabel), cell(r.whatLabel || ''), cell(r.clientName || ''),
      cell(r.professionalName || ''), cell(r.method || ''), cell(r.chargeId || ''),
      num(r.total), num(r.professionalPart), num(r.housePart),
      r.housePctApplied == null ? 'ver taxa aplicada' : num(r.housePctApplied),
      cell(r.rateLabel || ''),
      r.fee == null ? 'não registrado' : num(r.fee), cell(r.status || '')].join(';'));
  L.push('');
  L.push('ESTORNOS E CRÉDITOS DO MÊS');
  L.push(['Data/hora','Pedido','Tipo','Natureza','Cliente','Recebedor','Valor devolvido/creditado','Total do pedido'].join(';'));
  for (const r of rep.refunds)
    L.push([when(r.at), cell(r.id), cell(r.categoryLabel || ''), cell(r.kind), cell(r.clientName || ''),
      cell(r.professionalName || ''), num(r.amount), num(r.total)].join(';'));
  L.push('');
  L.push('OBSERVAÇÕES');
  for (const n of rep.notes) L.push(cell(n));
  return '\uFEFF' + L.join('\r\n') + '\r\n';
}

// Contador de visitas (Bruno 2026-12-22): conta aberturas reais do site/app
// e da pagina /baixar, por dia (America/Sao_Paulo), origem e pagina. Comeca
// do zero na instalacao: o passado nao foi registrado e nao se inventa
// numero (nada de comecar em 500). So contagem agregada, sem dado pessoal.
function visitCounterData() {
  if (!db.visitCounter || typeof db.visitCounter !== 'object') db.visitCounter = { startedAt: null, total: 0, byDay: {}, byOrigin: {}, byPage: {}, byRolePage: {}, rolePageStartedAt: null };
  const v = db.visitCounter;
  if (typeof v.total !== 'number') v.total = 0;
  if (!v.byDay || typeof v.byDay !== 'object') v.byDay = {};
  if (!v.byOrigin || typeof v.byOrigin !== 'object') v.byOrigin = {};
  if (!v.byPage || typeof v.byPage !== 'object') v.byPage = {};
  if (!v.byRolePage || typeof v.byRolePage !== 'object') v.byRolePage = {};
  if (!('rolePageStartedAt' in v)) v.rolePageStartedAt = null;
  if (!v.rolePageByDay || typeof v.rolePageByDay !== 'object') v.rolePageByDay = {};
  if (!v.rolePageOrigin || typeof v.rolePageOrigin !== 'object') v.rolePageOrigin = {};
  if (!Array.isArray(v.missionVisitsRecent)) v.missionVisitsRecent = [];
  if (!('missionVisitsStartedAt' in v)) v.missionVisitsStartedAt = null;
  return v;
}
function visitDayKey(at) {
  return new Date((at || Date.now()) - 3 * 3600000).toISOString().slice(0, 10); // America/Sao_Paulo
}
// Origem da visita (Bruno 2026-12-23): separar Instagram, Google, WhatsApp
// etc. de verdade, mantendo "link compartilhado" para o que chegou sem
// marca. Sinais reais, nesta ordem: marca no link (?ref=instagram,
// ?ref=google, gclid, fbclid), site de onde a pessoa clicou (referrer:
// google.com, l.instagram.com, l.facebook.com...) e navegador dentro do
// aplicativo (user agent do Instagram/Facebook). Nada inventado: sem sinal
// nenhum, cai em link compartilhado/direto, e o detalhe do que veio sem
// marca fica guardado para a Gestora mostrar a descricao certinha.
function visitOriginBucket(t) {
  if (/instagram|insta|(^|[^a-z])ig([^a-z]|$)/.test(t)) return 'instagram';
  if (/whatsapp|wa\.me|(^|[^a-z])wa([^a-z]|$)|zap/.test(t)) return 'whatsapp';
  if (/panfleto|flyer|(^|[^a-z])qr([^a-z]|$)/.test(t)) return 'panfleto';
  if (/google|gclid|gads|adwords/.test(t)) return 'google';
  if (/facebook|fbclid|(^|[^a-z])fb([^a-z]|$)/.test(t)) return 'facebook';
  if (/tiktok|musical_ly/.test(t)) return 'tiktok';
  if (/youtube|(^|[^a-z])yt([^a-z]|$)/.test(t)) return 'youtube';
  if (/telegram|(^|[^a-z])tg([^a-z]|$)/.test(t)) return 'telegram';
  return null;
}
function classifyVisitOrigin(raw, referrer, ua) {
  const t = String(raw || '').trim().toLowerCase().slice(0, 80);
  const host = String(referrer || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].slice(0, 80);
  const ownHost = !host || /cuidagoapp\.com\.br|onrender\.com/.test(host);
  if (t && t !== 'direto') {
    const b = visitOriginBucket(t);
    if (b) return { bucket: b, detail: null };
    if (/^site:/.test(t)) {
      const h = t.replace(/^site:\s*/, '');
      const hb = visitOriginBucket(h);
      if (hb) return { bucket: hb, detail: null };
      return { bucket: 'outro site', detail: h || null };
    }
    return { bucket: 'outro link', detail: t };
  }
  if (!ownHost) {
    const hb = visitOriginBucket(host);
    if (hb) return { bucket: hb, detail: null };
    return { bucket: 'outro site', detail: host };
  }
  const u = String(ua || '');
  if (/Instagram/i.test(u)) return { bucket: 'instagram', detail: null };
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(u)) return { bucket: 'facebook', detail: null };
  if (/WhatsApp/i.test(u)) return { bucket: 'whatsapp', detail: null };
  if (/musical_ly|TikTok/i.test(u)) return { bucket: 'tiktok', detail: null };
  if (t === 'direto') return { bucket: 'direto', detail: null };
  return { bucket: 'direto', detail: null };
}
function cleanVisitOrigin(raw) {
  return classifyVisitOrigin(raw).bucket;
}
function recordVisit(page, origin, extra) {
  const v = visitCounterData();
  const now = Date.now();
  if (!v.startedAt) v.startedAt = now;
  const pg = page === 'baixar' ? 'baixar' : page === 'seo' ? 'seo' : 'app';
  const cls = classifyVisitOrigin(origin, extra && extra.referrer, extra && extra.ua);
  const org = cls.bucket;
  if (cls.detail) {
    if (!v.byOriginDetail || typeof v.byOriginDetail !== 'object') v.byOriginDetail = {};
    if (!v.originDetailStartedAt) v.originDetailStartedAt = now;
    const key = (org + '|' + cls.detail).slice(0, 100);
    v.byOriginDetail[key] = (v.byOriginDetail[key] || 0) + 1;
    const keys = Object.keys(v.byOriginDetail);
    if (keys.length > 60) { // mantem so os detalhes mais frequentes
      keys.sort((a, b) => v.byOriginDetail[b] - v.byOriginDetail[a]);
      for (const k of keys.slice(60)) delete v.byOriginDetail[k];
    }
  }
  const day = visitDayKey(now);
  v.total += 1;
  v.byPage[pg] = (v.byPage[pg] || 0) + 1;
  v.byOrigin[org] = (v.byOrigin[org] || 0) + 1;
  if (!v.byDay[day]) v.byDay[day] = { total: 0, byOrigin: {}, byPage: {} };
  const d = v.byDay[day];
  d.total += 1;
  d.byOrigin[org] = (d.byOrigin[org] || 0) + 1;
  d.byPage[pg] = (d.byPage[pg] || 0) + 1;
  // Mantem no maximo ~400 dias de detalhe diario; o total nunca apaga.
  const days = Object.keys(v.byDay).sort();
  while (days.length > 400) delete v.byDay[days.shift()];
  return v;
}
// Visita a pagina de cada perfil (Bruno 2026-12-23): cliente, cuidador,
// faxineiro, motoqueiro/motorista e loja/farmacia. Conta a entrada na
// pagina do perfil (1x por sessao no navegador); nao soma no total de
// aberturas do site, pra nao inflar. Gestora nao conta (e o proprio Bruno).
const VISIT_ROLE_PAGES = ['family','caregiver','cleaner','transport','pharmacy','rental','company','worker'];
function recordRolePageVisit(role, extra) {
  if (!VISIT_ROLE_PAGES.includes(role)) return null;
  if (extra && extra.user && extra.user.role === 'manager') return null; // Gestora nao conta
  const v = visitCounterData();
  const now = Date.now();
  if (!v.rolePageStartedAt) v.rolePageStartedAt = now;
  v.byRolePage[role] = (v.byRolePage[role] || 0) + 1;
  const day = visitDayKey(now);
  if (!v.rolePageByDay[day]) v.rolePageByDay[day] = {};
  v.rolePageByDay[day][role] = (v.rolePageByDay[day][role] || 0) + 1;
  const days = Object.keys(v.rolePageByDay).sort();
  while (days.length > 400) delete v.rolePageByDay[days.shift()];
  const cls = classifyVisitOrigin(extra && extra.origin, extra && extra.referrer, extra && extra.ua);
  if (!v.rolePageOrigin[role]) v.rolePageOrigin[role] = {};
  v.rolePageOrigin[role][cls.bucket] = (v.rolePageOrigin[role][cls.bucket] || 0) + 1;
  // Missoes (Bruno 2026-12-30): quem visitou trabalhar/empregador. Nome so
  // quando a pessoa estava LOGADA (token valido); anonimo fica anonimo,
  // sem inventar identidade. Gestora nao conta (e o proprio Bruno).
  if ((role === 'company' || role === 'worker') && !(extra && extra.user && extra.user.role === 'manager')) {
    if (!v.missionVisitsStartedAt) v.missionVisitsStartedAt = now;
    const u = extra && extra.user;
    v.missionVisitsRecent.unshift({
      role, at: now, origin: cls.bucket,
      page: (extra && extra.page === 'missions-tab') ? 'aba Missões (logado)' : 'página inicial — cartão ' + (role === 'company' ? 'Mercados/Empresas' : 'Sou trabalhador(a)'),
      name: u ? String(u.companyName || u.name || '').slice(0, 120) || null : null,
      userRole: u ? u.role : null,
      city: u ? String(u.city || '').slice(0, 80) || null : null,
    });
    v.missionVisitsRecent = v.missionVisitsRecent.slice(0, 100);
  }
  return v;
}
function visitSummary() {
  const v = visitCounterData();
  const today = visitDayKey(Date.now());
  const weekKeys = [];
  for (let i = 0; i < 7; i++) weekKeys.push(visitDayKey(Date.now() - i * 86400000));
  const week = weekKeys.reduce((a, k) => a + ((v.byDay[k] && v.byDay[k].total) || 0), 0);
  return { startedAt: v.startedAt, total: v.total,
    today: (v.byDay[today] && v.byDay[today].total) || 0, week,
    byOrigin: v.byOrigin, byPage: v.byPage, byRolePage: v.byRolePage, rolePageStartedAt: v.rolePageStartedAt,
    byOriginDetail: v.byOriginDetail || {}, originDetailStartedAt: v.originDetailStartedAt || null,
    rolePageToday: v.rolePageByDay[today] || {}, rolePageOrigin: v.rolePageOrigin || {},
    missionVisitsRecent: v.missionVisitsRecent || [], missionVisitsStartedAt: v.missionVisitsStartedAt || null,
    todayByOrigin: (v.byDay[today] && v.byDay[today].byOrigin) || {} };
}
function managerDashboardData() {
  const now = Date.now();
  const dayMs = 86400000;
  const dayStart = Math.floor((now - 3*3600000) / dayMs) * dayMs + 3*3600000; // America/Sao_Paulo
  const weekStart = dayStart - 6*dayMs;
  const monthStart = dayStart - 29*dayMs;
  const users = db.users.filter(x => !x.deletedAt && x.role !== 'manager');
  users.forEach(refreshCertStatus);
  const byRole = {};
  // Motoqueiro/motorista contam pelo veículo cadastrado: quem tem moto E carro
  // aparece nos dois contadores (antes caía só em motorista e sumia do motoqueiro).
  const roleList = role => role === 'courier' ? users.filter(x => vehicleTypesOf(x).includes('moto'))
    : role === 'driver' ? users.filter(x => vehicleTypesOf(x).includes('car'))
    : role === 'cleaner' ? users.filter(x => x.role === 'caregiver' && x.professionalType === 'cleaner')
    : role === 'caregiver' ? users.filter(x => x.role === 'caregiver' && x.professionalType !== 'cleaner')
    : users.filter(x => x.role === role);
  for (const role of ['family','caregiver','cleaner','courier','driver','pharmacy','rental','company','worker']) {
    const list = roleList(role);
    byRole[role] = { total:list.length, online:list.filter(x=>x.online).length,
      today:list.filter(x=>(x.createdAt||0)>=dayStart).length,
      week:list.filter(x=>(x.createdAt||0)>=weekStart).length,
      pending:list.filter(x=>x.approvalStatus==='pending').length,
      blocked:list.filter(x=>x.disabledAt || x.approvalStatus==='rejected' || x.certReview==='blocked').length };
  }
  const paidAt = o => (o && o.payment && o.payment.paidAt) || o.paidAt || 0;
  const isPaid = o => o && o.payment && o.payment.status === 'paid' && o.status !== 'cancelled';
  const sum = (list, fn) => round2(list.reduce((a,o)=>a+(Number(fn(o))||0),0));
  const shifts = db.orders || [], deliveries = db.deliveryOrders || [], shop = db.shopOrders || [];
  const period = start => {
    const sh = shifts.filter(o=>isPaid(o)&&paidAt(o)>=start);
    const de = deliveries.filter(o=>isPaid(o)&&paidAt(o)>=start);
    const so = shop.filter(o=>isPaid(o)&&paidAt(o)>=start);
    return { shifts:sh.length, deliveries:de.length, shopOrders:so.length,
      gross:sum(sh,o=>o.total)+sum(de.filter(o=>o.kind!=='shop'),o=>o.total)+sum(so,o=>o.total),
      managerShare:sum(sh,o=>o.split&&o.split.manager)+sum(de,o=>(o.commissionAmount||0)+(o.platformAmount||0))+sum(so,o=>Math.max(0,(o.total||0)-(o.deliveryFee||0))) };
  };
  const recentUsers = [...users].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,12).map(x=>({
    id:x.id, role:x.role, professionalType:x.professionalType||null, name:x.name, email:x.email, phone:x.phone, city:x.city||null,
    vehicleTypes:x.vehicleTypes||[], online:!!x.online, approvalStatus:x.approvalStatus||null,
    disabledAt:x.disabledAt||null, createdAt:x.createdAt||null, createdManuallyByManager:!!x.createdManuallyByManager, origin:x.origin||null, referredBy:x.referredBy||null,
    hasBackgroundCheck:!!(x.backgroundCheck&&x.backgroundCheck.dataUrl), hasCertificate:!!x.certPhoto }));
  const originCounts = since => { const c = {}; for (const x of users) if ((x.createdAt||0) >= since) { const k = x.createdManuallyByManager ? 'cadastro manual da Gestora' : (x.origin || 'sem origem registrada'); c[k] = (c[k]||0)+1; } return c; };
  const notifications = (db.managerNotifications || []).slice(0,50);
  byRole.transportBoth = users.filter(x => vehicleTypesOf(x).includes('moto') && vehicleTypesOf(x).includes('car')).length;
  return { generatedAt:now, byRole,
    registrations:{ today:users.filter(x=>(x.createdAt||0)>=dayStart).length,
      week:users.filter(x=>(x.createdAt||0)>=weekStart).length, total:users.length },
    online:{ caregivers:users.filter(x=>x.role==='caregiver'&&x.professionalType!=='cleaner'&&x.online).length, cleaners:users.filter(x=>x.role==='caregiver'&&x.professionalType==='cleaner'&&x.online).length,
      transport:users.filter(x=>['courier','driver'].includes(x.role)&&x.online).length },
    // "Plantões aguardando" (Bruno 2026-12-23): só plantão PAGO buscando
    // profissional (pending). Aguardando pagamento não é plantão aguardando
    // (cuidador nem vê) e no_caregiver já passou do turno (estorno/crédito);
    // os dois continuam visíveis na aba Pedidos, nos filtros próprios.
    orders:{ waiting:shifts.filter(o=>o.status==='pending'&&!o.caregiverId&&shiftEndsAt(o)>now).length,
      active:shifts.filter(o=>['accepted','arrived','in_progress'].includes(o.status)).length,
      completedToday:shifts.filter(o=>o.status==='completed'&&(o.completedAt||0)>=dayStart).length,
      deliveriesWaiting:deliveries.filter(o=>['paid_waiting_pharmacy','waiting_courier'].includes(o.status)).length,
      deliveriesActive:deliveries.filter(o=>['courier_accepted','collected','out_for_delivery','waiting_destination','returning','ready_pickup'].includes(o.status)).length,
      shopWaiting:(shop||[]).filter(o=>isPaid(o)&&['paid','preparing','ready_pickup'].includes(o.status)).length },
    money:{ today:period(dayStart), week:period(weekStart), month:period(monthStart) },
    attention:{ openSos:(db.sosAlerts||[]).filter(a=>!a.seenAt).length,
      pharmaciesPending:(db.pharmacies||[]).filter(x=>x.status==='pending'&&!x.deletedAt).length,
      supportOpen:(db.supportTickets||[]).filter(t=>t.status==='open').length,
      withdrawalsPending:(db.withdrawRequests||[]).filter(t=>t.status==='pending').length,
      payoutsPending:(db.walletEntries||[]).filter(e=>e.type==='credit'&&e.status==='pending').length,
      documentsPending:users.filter(x=>(x.role==='caregiver'&&caregiverDocumentError(x))||(['courier','driver'].includes(x.role)&&transportBackgroundCheckError(x))||(x.role==='pharmacy'&&x.approvalStatus==='pending')||(x.role==='rental'&&x.approvalStatus==='pending')||(x.role==='company'&&x.approvalStatus==='pending')).length,
      passwordPending:passwordPendencyList().pending.length,
      rentalsPending:users.filter(x=>x.role==='rental'&&x.approvalStatus==='pending').length },
    rentals:{ owners:users.filter(x=>x.role==='rental').length,
      pending:users.filter(x=>x.role==='rental'&&x.approvalStatus==='pending').length,
      approved:users.filter(x=>x.role==='rental'&&x.approvalStatus==='approved').length,
      items:(db.rentalItems||[]).length,
      itemsActive:(db.rentalItems||[]).filter(it=>it.active).length,
      orders:(db.rentalOrders||[]).length,
      ordersActive:(db.rentalOrders||[]).filter(o=>['paid_waiting_owner','accepted','in_rental'].includes(o.status)).length },
    push:{ managerDevices:(db.pushSubs||[]).filter(x=>db.users.some(u=>u.id===x.userId&&u.role==='manager'&&!u.deletedAt)).length,
      totalDevices:(db.pushSubs||[]).length },
    notifications, unreadNotifications:notifications.filter(n=>!n.readAt).length, recentUsers,
    origins:{ today:originCounts(dayStart), week:originCounts(weekStart) }, visits:visitSummary() };
}

// Preferência homem/mulher (Bruno 2026-12-16): a família escolhe mulher,
// homem ou tanto faz. O chamado vai PRIMEIRO só para o sexo escolhido por
// 10 minutos; se ninguém desse sexo estiver online, todos recusarem ou o
// prazo vencer, abre para o outro sexo avisando a família (mensagem+push),
// sem novo pedido e sem pagar de novo. Sexo do cuidador vem do cadastro;
// quem já era cadastrado informa na Conta (sem informar, só recebe na
// abertura geral, nunca na primeira leva de um sexo específico).
const SEX_PREFERENCE_WAIT_MS = 10 * 60000;
function normalizeSex(v) {
  const t = String(v || '').trim().toLowerCase();
  if (['female','mulher','feminino','f'].includes(t)) return 'female';
  if (['male','homem','masculino','m'].includes(t)) return 'male';
  return null;
}
function normalizeSexPreference(v) {
  const t = String(v || '').trim().toLowerCase();
  if (['any','tanto faz','tanto_faz',''].includes(t)) return 'any';
  return normalizeSex(t);
}
function sexLabel(sex, plural) {
  if (sex === 'female') return plural ? 'cuidadoras mulheres' : 'cuidadora mulher';
  if (sex === 'male') return plural ? 'cuidadores homens' : 'cuidador homem';
  return plural ? 'cuidadores' : 'cuidador';
}
// Faxina (Bruno 2026-12-19): mesmo motor do plantão, serviço separado.
// Faxineiro(a) é role caregiver com professionalType 'cleaner' (sem
// certificado); pedido de faxina só chama faxineiro, plantão só cuidador.
function isCleaner(u) { return !!(u && u.role === 'caregiver' && u.professionalType === 'cleaner'); }
function isCleaningOrder(order) { return !!(order && order.serviceType === 'cleaning'); }
function matchesService(u, order) { return isCleaningOrder(order) ? isCleaner(u) : !isCleaner(u); }
const CLEANING_SIZES = { small: 'Casa pequena', medium: 'Casa média', large: 'Casa grande' };
function cleaningPrice(settings, size) {
  const c = (settings && settings.cleaning) || {};
  const v = Number(c[size]);
  return Number.isFinite(v) && v > 0 ? round2(v) : null;
}
function eligibleCaregiversForOrder(order) {
  return db.users.filter(u => u.role === 'caregiver' && matchesService(u, order) && u.online && caregiverCanWork(u)
    && !(order.refusedBy || []).includes(u.id)
    && !caregiverShiftConflict(u.id, order));
}
function sexWaveActive(order) {
  return !!(order && ['female','male'].includes(order.caregiverSexPreference)
    && order.sexPreferenceStatus === 'waiting'
    && order.sexPreferenceUntil && Date.now() < order.sexPreferenceUntil);
}
function releaseSexFallback(order, reason, dispatch) {
  if (!order || order.status !== 'pending' || !['female','male'].includes(order.caregiverSexPreference)) return false;
  if (order.sexPreferenceStatus === 'released') return false;
  const wanted = order.caregiverSexPreference;
  const other = wanted === 'female' ? 'male' : 'female';
  order.sexPreferenceStatus = 'released';
  order.sexFallbackReason = reason || 'none_online';
  order.sexFallbackAt = Date.now();
  order.sexPreferenceUntil = Date.now();
  const why = reason === 'timeout'
    ? 'Chamamos primeiro ' + sexLabel(wanted, true) + ' por 10 minutos e nenhuma pessoa aceitou ainda.'
    : reason === 'all_refused'
    ? 'As pessoas online do sexo escolhido (' + sexLabel(wanted, true) + ') não puderam aceitar este plantão.'
    : 'Não temos ' + sexLabel(wanted, false) + ' disponível no momento.';
  const text = '💙 ' + why + ' Para você não ficar sem cuidado, já encaminhamos seu pedido também para ' + sexLabel(other, true) + '. Você não precisa fazer outro pedido nem pagar de novo.';
  db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId,
    fromUserId: 'manager', fromRole: 'manager', text, kind: 'sex_fallback', createdAt: Date.now() });
  sendPushToUsers([order.familyId], { title: 'Encaminhamos para outro cuidador',
    body: why + ' Já chamamos também ' + sexLabel(other, true) + ' — sem novo pedido e sem pagar de novo.',
    tag: 'sexo-fallback-' + order.id, url: '/?abrir=pedido:' + order.id,
    kind: 'sex_fallback', orderId: order.id }, { urgency: 'high', ttl: 3600 });
  if (dispatch !== false) pushNewOrder(order);
  return true;
}
function prepareSexPreferenceDispatch(order) {
  if (!order || !['female','male'].includes(order.caregiverSexPreference)) {
    if (order) { order.caregiverSexPreference = 'any'; order.sexPreferenceStatus = null; }
    return false;
  }
  if (order.status !== 'pending') { order.sexPreferenceStatus = 'awaiting_payment'; return false; }
  // Favorito primeiro: a leva do sexo escolhido começa quando o favorito
  // recusar/estiver ocupado/não responder (releasePreferredOrder chama aqui).
  if (order.preferredCaregiverId && order.preferredStatus === 'waiting') {
    order.sexPreferenceStatus = 'awaiting_favorite';
    return false;
  }
  const wantedOnline = eligibleCaregiversForOrder(order)
    .filter(u => normalizeSex(u.sex) === order.caregiverSexPreference);
  const win = orderPlannedWindow(order);
  const farAhead = win.startsAt - Date.now() > 6 * 3600000;
  if (!wantedOnline.length && !farAhead) return releaseSexFallback(order, 'none_online', false);
  order.sexPreferenceStatus = 'waiting';
  // Agendado p/ depois (Natal): preferencia vale ate 6h antes do inicio,
  // mesmo se ninguem do sexo escolhido esta online agora. Imediato: 10 min.
  order.sexPreferenceUntil = farAhead
    ? Math.max(Date.now() + SEX_PREFERENCE_WAIT_MS, win.startsAt - 6 * 3600000)
    : Date.now() + SEX_PREFERENCE_WAIT_MS;
  order.sexFallbackReason = null; order.sexFallbackAt = null;
  return false;
}
function processSexFallbacks(now) {
  if (!db || !Array.isArray(db.orders)) return false;
  let changed = false;
  const at = now || Date.now();
  for (const order of db.orders) {
    if (order.status !== 'pending' || !['female','male'].includes(order.caregiverSexPreference)) continue;
    if (order.sexPreferenceStatus === 'awaiting_favorite'
        && !(order.preferredCaregiverId && order.preferredStatus === 'waiting')) {
      prepareSexPreferenceDispatch(order); changed = true;
      if (order.sexPreferenceStatus === 'waiting') pushNewOrder(order);
      continue;
    }
    if (order.sexPreferenceStatus !== 'waiting') continue;
    const wanted = eligibleCaregiversForOrder(order)
      .filter(u => normalizeSex(u.sex) === order.caregiverSexPreference);
    const farAhead = orderPlannedWindow(order).startsAt - at > 6 * 3600000;
    if (!wanted.length && farAhead) continue;
    if (!wanted.length) {
      const anyWantedOnline = db.users.some(u => u.role === 'caregiver' && u.online
        && normalizeSex(u.sex) === order.caregiverSexPreference && caregiverCanWork(u));
      if (releaseSexFallback(order, anyWantedOnline ? 'all_refused' : 'none_online', true)) changed = true;
    } else if (order.sexPreferenceUntil && at >= order.sexPreferenceUntil) {
      if (releaseSexFallback(order, 'timeout', true)) changed = true;
    }
  }
  return changed;
}

function pushNewOrder(order, onlyUserId) {
  const preferredActive = order.preferredCaregiverId && order.preferredStatus === 'waiting'
    && order.preferredUntil && Date.now() < order.preferredUntil
    && !(order.refusedBy || []).includes(order.preferredCaregiverId);
  const sexActive = !preferredActive && sexWaveActive(order);
  const targets = db.users
    .filter(u => u.role === 'caregiver' && matchesService(u, order) && u.online && caregiverCanWork(u)
      && !(order.refusedBy || []).includes(u.id)
      && !caregiverShiftConflict(u.id, order)
      && (!preferredActive || u.id === order.preferredCaregiverId)
      && (!sexActive || normalizeSex(u.sex) === order.caregiverSexPreference)
      && (!onlyUserId || u.id === onlyUserId))
    .map(u => u.id);
  order.dispatchLog = order.dispatchLog || [];
  order.dispatchLog.push({ at: Date.now(), onlineCaregivers: targets.length });
  if (!targets.length) { saveDb(); return; }
  const onde = [order.address && order.address.neighborhood, order.address && order.address.city].filter(Boolean).join(', ');
  sendPushToUsers(targets, {
    title: isCleaningOrder(order) ? 'Preciso de faxina' : 'Preciso de cuidador',
    body: (isCleaningOrder(order) ? 'Faxina ' + (CLEANING_SIZES[order.cleaningSize] || '') + ' ' + order.date : 'Plantao de ' + durationLabel(order)) + (order.arrivalTime ? ', chegada as ' + order.arrivalTime.replace(':00','h') : '') + (onde ? ' em ' + onde : '') + '. Toque para ver e aceitar.',
    tag: 'pedido-' + order.id, url: '/?abrir=pedidos', kind: 'order', orderId: order.id,
  }, { urgency: 'high', ttl: 3600 }).then(r => {
    const last = order.dispatchLog[order.dispatchLog.length - 1];
    if (last) { last.pushSent = r.sent; last.pushFailed = r.failed; }
    saveDb();
  });
}

function asaasRequest(method, apiPath, payload, apiKey, timeoutMs) {
  return new Promise((resolve, reject) => {
    const url = new URL(ASAAS_BASE + apiPath);
    const data = payload ? JSON.stringify(payload) : null;
    const lib = url.protocol === 'http:' ? http : https;
    const req = lib.request({
      method, hostname: url.hostname, port: url.port || (url.protocol === 'http:' ? 80 : 443),
      path: url.pathname + url.search, timeout: timeoutMs || 20000,
      headers: {
        'Content-Type': 'application/json', 'User-Agent': 'CuidaGo',
        access_token: apiKey || ASAAS_API_KEY,
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    }, (res) => {
      let raw = '';
      res.on('data', c => { raw += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = raw ? JSON.parse(raw) : null; } catch { /* keep null */ }
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(parsed || {});
        const desc = parsed && parsed.errors && parsed.errors[0] && parsed.errors[0].description;
        const err = new Error(desc || ('Asaas HTTP ' + res.statusCode)); err.asaasCode = parsed && parsed.errors && parsed.errors[0] && parsed.errors[0].code; err.asaasStatus = res.statusCode; reject(err);
      });
    });
    req.on('timeout', () => req.destroy(new Error('Asaas demorou para responder')));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
const onlyDigits = (v) => String(v || '').replace(/\D/g, '');

// Subconta do cuidador (split). Não bloqueia cadastro/aceite se falhar:
// registra o erro em user.asaas.error para a Gestora ver e tenta de novo depois.
async function ensureCaregiverSubaccount(user) {
  if (!pagamentoReal() || !user || !['caregiver','courier','driver','pharmacy','rental','worker'].includes(user.role)) return null;
  if (user.asaas && user.asaas.walletId) return user.asaas;
  const cpf = onlyDigits(user.cpf || user.cnpj);
  if (!cpf) { user.asaas = { error: 'CPF não informado no cadastro — necessário para a conta de recebimento.' }; return null; }
  try {
    const acc = await asaasRequest('POST', '/accounts', {
      name: user.name, email: user.email, cpfCnpj: cpf,
      mobilePhone: onlyDigits(user.phone) || undefined,
      loginEmail: user.email,
    });
    user.asaas = {
      accountId: acc.id || null, walletId: acc.walletId || null,
      apiKey: acc.apiKey || null, createdAt: Date.now(), error: null,
    };
    return user.asaas;
  } catch (e) {
    user.asaas = { error: 'Não foi possível criar a conta de recebimento: ' + e.message };
    return null;
  }
}

async function ensureFamilyCustomer(user) {
  if (user.asaasCustomerId) return user.asaasCustomerId;
  const c = await asaasRequest('POST', '/customers', {
    name: user.name, email: user.email,
    cpfCnpj: onlyDigits(user.cpf || user.cnpj) || undefined,
    mobilePhone: onlyDigits(user.phone) || undefined,
    externalReference: user.id,
  });
  user.asaasCustomerId = c.id;
  return c.id;
}

// Cobranca da familia ANTES do chamado (regra Bruno 2026-12-13): o pedido
// so e liberado p/ cuidadores depois do pagamento confirmado (Pix/cartao).
// Sem split na cobranca (ainda nao se sabe o cuidador): o valor fica na
// conta mae e a parte do cuidador e transferida p/ subconta dele no fim
// do plantao (payoutCaregiver). Familia nunca ve a divisao.
function isPixUnavailable(msg) {
  return /pix/i.test(String(msg || '')) && /(aprovad|dispon|indispon|prova de vida|chave|habilit|ativ|configur|não possui|nao possui|sem chave)/i.test(String(msg || ''));
}

// QR Pix: se o Asaas recusar gerar (ex.: sem chave Pix cadastrada na conta
// recebedora / prova de vida pendente), o erro NUNCA some em silencio:
// fica em payment.pixQrError, a tela mostra o motivo, e o "Ja paguei -
// conferir" tenta gerar o QR de novo (depois de cadastrar a chave, o QR
// aparece sem precisar criar outro pedido nem pagar de novo).
async function ensurePixQr(payment) {
  if (!pagamentoReal() || !payment || !payment.chargeId || payment.pixPayload) return payment;
  try {
    const qr = await asaasRequest('GET', '/payments/' + payment.chargeId + '/pixQrCode');
    payment.pixPayload = qr.payload || null;
    payment.pixQrImage = qr.encodedImage || null;
    payment.pixQrError = payment.pixPayload ? null : 'Asaas não devolveu o QR Pix desta cobrança.';
  } catch (e) { payment.pixQrError = e.message; }
  return payment;
}

const PIX_AGUARDANDO_MSG = 'O Pix ainda está aguardando a aprovação da conta no Asaas (conta aprovada + prova de vida + chave Pix). Você pode pagar com cartão agora, ou tentar o Pix de novo mais tarde — seu pedido não foi cancelado.';


// Antecipacao automatica Asaas (Bruno 2026-12-14): toda cobranca de CARTAO
// confirmada solicita antecipacao p/ o dinheiro cair em ate 2 dias uteis
// (sem antecipar, cartao so libera em D+32). A vista, a taxa sai da parte
// da Gestora/Bruno. PARCELADO (Bruno 2026-12-15): quem paga os juros do
// parcelamento e o CLIENTE, cobrados por cima do valor do servico; o valor
// base continua cheio para a divisao e o recebedor recebe o dele inteiro.
// Antecipacao depende de analise do Asaas: falha/negativa fica registrada e
// visivel na Gestora, nunca some nem vira promessa indevida.
let anticipationConfigCheckedAt = 0;
async function ensureAutomaticAnticipation(force) {
  if (!pagamentoReal()) return null;
  if (!force && Date.now() - anticipationConfigCheckedAt < 6 * 3600000) {
    return db && db.settings ? db.settings.asaasAnticipation || null : null;
  }
  anticipationConfigCheckedAt = Date.now();
  try {
    const r = await asaasRequest('PUT', '/anticipations/configurations', { creditCardAutomaticEnabled: true });
    const cfg = { enabled: r.creditCardAutomaticEnabled !== false, checkedAt: Date.now(), error: null };
    if (db && db.settings) { db.settings.asaasAnticipation = cfg; saveDb(); }
    return cfg;
  } catch (e) {
    const cfg = { enabled: false, checkedAt: Date.now(), error: e.message };
    if (db && db.settings) { db.settings.asaasAnticipation = cfg; saveDb(); }
    return cfg;
  }
}
function anticipationFeeOf(obj, gross) {
  if (!obj) return null;
  for (const k of ['anticipationFee', 'fee', 'totalFee', 'feeValue']) {
    if (obj[k] != null && isFinite(Number(obj[k]))) return round2(Number(obj[k]));
  }
  if (gross > 0 && obj.netValue != null && isFinite(Number(obj.netValue))) {
    return round2(Math.max(0, gross - Number(obj.netValue)));
  }
  return null;
}
// Solicita antecipacao de uma cobranca de cartao ja confirmada. Idempotente:
// payment.anticipation guarda status/fee/erro p/ Gestora e carteira.
async function requestCardAnticipation(payment, method) {
  if (!pagamentoReal() || !payment || !payment.chargeId) return null;
  const isCard = method === 'card' || payment.asaasBillingType === 'CREDIT_CARD';
  if (!isCard) return null;
  if (payment.anticipation && ['requested','credited','denied','documentation_required'].includes(payment.anticipation.status)) {
    return payment.anticipation;
  }
  const feePayer = (payment.installments > 1 && payment.installmentInterest > 0) ? 'cliente (juros do parcelamento)' : 'gestora';
  payment.anticipation = { status: 'requesting', requestedAt: Date.now(), fee: null, feePayer, error: null };
  try {
    await ensureAutomaticAnticipation();
    let sim = null;
    try { sim = await asaasRequest('POST', '/anticipations/simulate', { payment: payment.chargeId }); } catch (e) { sim = { simulateError: e.message }; }
    if (sim && sim.isDocumentationRequired) {
      payment.anticipation = { status: 'documentation_required', requestedAt: Date.now(),
        fee: anticipationFeeOf(sim, payment.amount), feePayer,
        error: 'Asaas pede documentação (nota fiscal/contrato) para antecipar esta cobrança. Gestora precisa enviar no Asaas.' };
      return payment.anticipation;
    }
    const ant = await asaasRequest('POST', '/anticipations', { payment: payment.chargeId });
    payment.anticipation = {
      status: /credit/i.test(String(ant.status || '')) ? 'credited' : 'requested',
      id: ant.id || null, requestedAt: Date.now(),
      fee: anticipationFeeOf(ant, payment.amount) != null ? anticipationFeeOf(ant, payment.amount) : anticipationFeeOf(sim, payment.amount),
      feePayer, error: null,
      estimatedCreditDays: 2,
    };
    if (payment.anticipation.status === 'credited') payment.anticipation.creditedAt = Date.now();
  } catch (e) {
    payment.anticipation = { status: 'failed', requestedAt: Date.now(), fee: null, feePayer,
      error: 'Antecipação não aprovada/solicitada no Asaas: ' + e.message };
  }
  return payment.anticipation;
}
function cardMoneyReleased(payment, method) {
  // Pix libera na hora. Cartao so quando antecipacao creditada (ou sem
  // provedor real). Sem isso, repasse fica "a receber" (ate 2 dias uteis).
  if (!pagamentoReal()) return true;
  if (method !== 'card') return true;
  return !!(payment && payment.anticipation && payment.anticipation.status === 'credited');
}

// Cartao recusado NAO e "pendente": Asaas avisa por webhook
// (captura recusada / reprovado na analise de risco / 3DS falhou).
// A cobranca pode continuar PENDING no Asaas, por isso guardamos o
// evento e mostramos NEGADO claro, com opcao de tentar outro cartao/Pix.
// Confirmacao (CONFIRMED/RECEIVED) sempre vence e libera na hora.
const ASAAS_DECLINED_EVENTS = ['PAYMENT_CREDIT_CARD_CAPTURE_REFUSED','PAYMENT_REPROVED_BY_RISK_ANALYSIS','PAYMENT_CREDIT_CARD_THREE_D_SECURE_CHALLENGE_FAILED'];
function markPaymentDeclined(payment, event, pay) {
  if (!payment || payment.status === 'paid') return false;
  const was = payment.status;
  payment.status = 'declined';
  payment.asaasStatus = (pay && pay.status) || payment.asaasStatus || 'PENDING';
  payment.asaasBillingType = (pay && pay.billingType) || payment.asaasBillingType || 'CREDIT_CARD';
  payment.lastWebhookEvent = event || payment.lastWebhookEvent || null;
  payment.lastWebhookAt = Date.now();
  payment.declinedAt = Date.now();
  payment.declineReason = event === 'PAYMENT_REPROVED_BY_RISK_ANALYSIS'
    ? 'Cartão negado na análise de risco do Asaas.'
    : 'Cartão negado pelo banco/operadora. Confira limite e dados ou tente outro cartão ou Pix.';
  payment.checkError = null;
  return was !== 'declined';
}
function syncAsaasPayment(payment, pay, event, trustedEvent) {
  if (!payment || !pay) return null;
  payment.asaasStatus = pay.status || payment.asaasStatus || null;
  payment.asaasBillingType = pay.billingType || payment.asaasBillingType || null;
  // Valores oficiais da cobranca (relatorio fiscal): taxa Asaas real =
  // valor - liquido, quando o Asaas informa. Sem isso, taxa = nao registrada.
  if (pay.value != null && isFinite(Number(pay.value))) payment.asaasValue = round2(Number(pay.value));
  if (pay.netValue != null && isFinite(Number(pay.netValue))) payment.asaasNetValue = round2(Number(pay.netValue));
  if (event) { payment.lastWebhookEvent = event; payment.lastWebhookAt = Date.now(); }
  payment.checkError = null;
  // Confirmacao SO pelo status oficial reconsultado no Asaas: evento do
  // corpo do webhook e forjavel sem token e nunca libera pedido sozinho.
  if (['CONFIRMED','RECEIVED','RECEIVED_IN_CASH'].includes(pay.status)) {
    if (payment.status === 'declined') { payment.status = 'pending'; payment.declinedAt = null; payment.declineReason = null; }
    return 'confirmed';
  }
  if (trustedEvent && ASAAS_DECLINED_EVENTS.includes(event)) { markPaymentDeclined(payment, event, pay); return 'declined'; }
  if ((trustedEvent && event === 'PAYMENT_AWAITING_RISK_ANALYSIS') || pay.status === 'AWAITING_RISK_ANALYSIS') {
    payment.asaasStatus = 'AWAITING_RISK_ANALYSIS';
    if (payment.status !== 'paid') payment.status = 'pending';
    return 'risk_analysis';
  }
  if (['REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(pay.status)) { payment.status = 'refunded'; return 'refunded'; }
  if (pay.status === 'OVERDUE') {
    if (payment.status === 'pending') payment.status = 'overdue';
    return 'overdue';
  }
  return 'pending';
}
// Troca de cobranca (Pix<->cartao, nova tentativa): NUNCA apagar/substituir
// sem reconsultar a antiga no Asaas. Se ja foi paga, quem chama libera o
// pedido com ela; se a reconsulta falhar, aborta (409) em vez de gerar uma
// segunda cobranca pagavel. Cobranca substituida fica registrada p/ o
// webhook creditar pagamento duplicado/tardio em vez de sumir.
function rememberPreviousCharge(payment, chargeId) {
  if (!payment || !chargeId || payment.chargeId === chargeId) return;
  payment.previousChargeIds = [...new Set([...(payment.previousChargeIds || []), chargeId])].slice(-10);
}
async function guardChargeReplacement(payment) {
  if (!pagamentoReal() || !payment || !payment.chargeId) return { ok: true };
  let pay;
  try { pay = await asaasRequest('GET', '/payments/' + encodeURIComponent(payment.chargeId)); }
  catch (e) {
    if (e && e.asaasStatus === 404) return { ok: true, gone: true };
    throw Object.assign(new Error('Não consegui conferir a cobrança atual no Asaas agora. Toque em “Já paguei — conferir” antes de trocar o meio de pagamento, para não pagar duas vezes.'), { statusCode: 409 });
  }
  const state = syncAsaasPayment(payment, pay);
  if (state === 'confirmed') return { confirmed: true, pay };
  try { await asaasRequest('DELETE', '/payments/' + encodeURIComponent(payment.chargeId)); }
  catch (e) {
    throw Object.assign(new Error('A cobrança atual ainda está ativa no Asaas e não pôde ser cancelada para trocar o meio. Toque em “Já paguei — conferir” antes de pagar de novo.'), { statusCode: 409 });
  }
  return { ok: true, deleted: true };
}
// Pagamento confirmado de cobranca duplicada/substituida: vira credito no
// app uma unica vez por chargeId (nunca some, nunca credita duas vezes).
function creditDuplicateCharge(record, userId, pay, note) {
  if (!record || !pay || !pay.id || !(Number(pay.value) > 0)) return false;
  record.duplicateCredits = record.duplicateCredits || {};
  if (record.duplicateCredits[pay.id]) return false;
  record.duplicateCredits[pay.id] = { amount: round2(pay.value), at: Date.now() };
  addFamilyCredit(userId, round2(pay.value), record.id, note || 'Pagamento duplicado devolvido como crédito');
  return true;
}
function extraBlocking(order) {
  const e = order && order.extraPayment;
  // So o extra PENDENTE trava a corrida original; recusado/vencido/expirado
  // nao trava (a corrida vale pelo preco ja pago) e expira em 30 min.
  return !!(e && !e.appliedAt && e.status === 'pending');
}
function allDeliveryExtras(order) {
  return [...(order.extraPayments || []), ...(order.extraPayment ? [order.extraPayment] : [])];
}
// Antes de gerar um extra novo: o anterior aplicado/pago vai p/ o historico
// (cancelamento estorna TODOS); recusado/vencido/expirado devolve o credito
// abatido e apaga a cobranca. Se na verdade ja foi pago, aplica e aborta.
async function prepareReplaceDeliveryExtra(order) {
  const e = order.extraPayment;
  if (!e) return;
  if (e.appliedAt || e.status === 'paid') {
    order.extraPayments = [...(order.extraPayments || []), e];
    order.extraPayment = null;
    return;
  }
  if (['pending'].includes(e.status)) return; // chamador bloqueia com 409
  if (pagamentoReal() && e.chargeId && ['declined','overdue','expired'].includes(e.status)) {
    const g = await guardChargeReplacement(e);
    if (g.confirmed) {
      applyDeliveryExtra(order, e);
      throw Object.assign(new Error('O valor extra anterior já estava pago e foi aplicado. Confira a corrida antes de gerar outro.'), { statusCode: 409 });
    }
  }
  restoreAppCredit(e, order.familyId, 'Crédito devolvido: valor extra substituído');
  order.extraPayments = [...(order.extraPayments || []), e];
  order.extraPayment = null;
}
function notifyCardDeclined(userIds, order) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return;
  sendPushToUsers(ids, { title: '❌ Cartão negado no CuidaGo',
    body: 'O cartão foi negado e o pedido NÃO foi liberado. Abra o app e tente outro cartão ou pague no Pix.',
    tag: 'card-declined-' + (order && order.id || ''), url: '/', kind: 'payment_declined', orderId: order && order.id },
    { urgency: 'high', ttl: 86400 });
}

// Garante no webhook Asaas os eventos de cartao negado/analise (sem eles a
// recusa nao chega e a cobranca fica PENDING). Preserva eventos existentes.
let webhookEventsCheckedAt = 0;
async function ensureAsaasWebhookEvents(force) {
  if (!pagamentoReal()) return null;
  if (!force && Date.now() - webhookEventsCheckedAt < 6 * 3600000) return db && db.settings ? db.settings.asaasWebhook || null : null;
  webhookEventsCheckedAt = Date.now();
  const wanted = ['PAYMENT_CONFIRMED','PAYMENT_RECEIVED','PAYMENT_OVERDUE','PAYMENT_REFUNDED','PAYMENT_CHARGEBACK_REQUESTED',
    'PAYMENT_AWAITING_RISK_ANALYSIS','PAYMENT_APPROVED_BY_RISK_ANALYSIS','PAYMENT_REPROVED_BY_RISK_ANALYSIS',
    'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED','PAYMENT_CREDIT_CARD_THREE_D_SECURE_CHALLENGE_FAILED',
    'RECEIVABLE_ANTICIPATION_CREDITED','RECEIVABLE_ANTICIPATION_DENIED','RECEIVABLE_ANTICIPATION_CANCELLED'];
  try {
    const list = await asaasRequest('GET', '/webhooks?limit=100');
    const hooks = (list && list.data) || [];
    const hook = hooks.find(h => /\/api\/webhooks\/asaas/.test(String(h.url || '')));
    if (!hook) throw new Error('Webhook do CuidaGo não encontrado no Asaas — crie em Integrações > Webhooks para https://cuidagoapp.com.br/api/webhooks/asaas');
    const events = [...new Set([...(hook.events || []), ...wanted])];
    let updated = false;
    if (events.length !== (hook.events || []).length || hook.enabled === false || hook.interrupted) {
      const payload = { name: hook.name || 'CuidaGo', url: hook.url, email: hook.email || undefined,
        enabled: true, interrupted: false, apiVersion: hook.apiVersion || 3,
        sendType: hook.sendType || 'SEQUENTIALLY', events };
      if (ASAAS_WEBHOOK_TOKEN) payload.authToken = ASAAS_WEBHOOK_TOKEN;
      await asaasRequest('PUT', '/webhooks/' + hook.id, payload);
      updated = true;
    }
    const cfg = { ok: true, updated, events, checkedAt: Date.now(), error: null };
    if (db && db.settings) { db.settings.asaasWebhook = cfg; saveDb(); }
    return cfg;
  } catch (e) {
    const cfg = { ok: false, updated: false, events: wanted, checkedAt: Date.now(), error: e.message };
    if (db && db.settings) { db.settings.asaasWebhook = cfg; saveDb(); }
    return cfg;
  }
}


// Juros do parcelamento no cartao (Bruno 2026-12-15): CLIENTE paga.
// Tabela Price com taxa mensal editavel na Gestora > Financas. A vista nao
// tem juros. O total cobrado = valor do servico + juros; a divisao/repasse
// continua sobre o valor base, sem o Bruno bancar o parcelamento.
function cardInstallmentConfig() {
  const c = (db && db.settings && db.settings.cardInstallments) || {};
  return { monthlyRatePct: Math.min(20, Math.max(0, Number(c.monthlyRatePct != null ? c.monthlyRatePct : 2.99) || 0)),
    maxInstallments: Math.min(12, Math.max(1, Math.round(Number(c.maxInstallments) || 12))) };
}
function cardInstallmentQuote(baseAmount, installments) {
  const base = round2(Math.max(0, Number(baseAmount) || 0));
  const cfg = cardInstallmentConfig();
  const n = Math.max(1, Math.min(cfg.maxInstallments, Math.round(Number(installments) || 1)));
  const rate = cfg.monthlyRatePct / 100;
  let installmentValue = n === 1 ? base : (rate > 0 ? base * rate / (1 - Math.pow(1 + rate, -n)) : base / n);
  installmentValue = round2(installmentValue);
  const total = n === 1 ? base : round2(installmentValue * n);
  return { baseAmount: base, installments: n, monthlyRatePct: cfg.monthlyRatePct,
    installmentValue, total, interest: round2(Math.max(0, total - base)) };
}

// ---- Checkout transparente de cartão (Bruno 2026-12-15) -------------------
// O cartão é digitado DENTRO do CuidaGo e enviado uma única vez ao Asaas
// (HTTPS). Número/CVV nunca são salvos no banco, log ou resposta. Guardamos
// só bandeira/últimos 4 dígitos e o resultado. Parcelas: escolha do pagador.
function validCardNumber(number) {
  const n = onlyDigits(number);
  if (n.length < 13 || n.length > 19) return false;
  let sum = 0, alt = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let d = Number(n[i]);
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}
function parseCardCheckout(body, user, amount) {
  const c = (body && body.card) || {};
  const h = (body && body.holder) || {};
  const number = onlyDigits(c.number);
  const expiry = String(c.expiry || '').trim();
  // Aceita MM/AA, MM/AAAA e também colado sem barra: MMAA ou MMAAAA.
  const m = expiry.match(/^(\d{1,2})\s*[\/\- ]\s*(\d{2}|\d{4})$/) || expiry.match(/^(\d{2})(\d{2}|\d{4})$/);
  const expiryMonth = m ? Number(m[1]) : Number(c.expiryMonth);
  let expiryYear = m ? Number(m[2]) : Number(c.expiryYear);
  if (expiryYear && expiryYear < 100) expiryYear += 2000;
  const ccv = onlyDigits(c.ccv);
  const holderName = String(c.holderName || h.name || '').trim().slice(0, 100);
  const installments = Math.max(1, Math.min(12, Math.round(Number(body && body.installments) || 1)));
  const maxInstallments = Math.max(1, Math.min(cardInstallmentConfig().maxInstallments, Math.floor(cardInstallmentQuote(amount, 12).total / 5) || 1));
  const holder = {
    name: String(h.name || holderName).trim().slice(0, 100),
    email: String(h.email || user.email || '').trim().slice(0, 160),
    cpfCnpj: onlyDigits(h.cpfCnpj || user.cpf || user.cnpj),
    postalCode: onlyDigits(h.postalCode),
    addressNumber: String(h.addressNumber || '').trim().slice(0, 30),
    phone: onlyDigits(h.phone || user.phone),
    mobilePhone: onlyDigits(h.mobilePhone || h.phone || user.phone),
  };
  const now = new Date();
  if (!validCardNumber(number)) throw new Error('Confira o número do cartão.');
  if (!holderName) throw new Error('Informe o nome impresso no cartão.');
  if (!(expiryMonth >= 1 && expiryMonth <= 12) || !expiryYear || expiryYear < now.getFullYear() || (expiryYear === now.getFullYear() && expiryMonth < now.getMonth() + 1)) throw new Error('Confira a validade do cartão (MM/AA).');
  if (!/^\d{3,4}$/.test(ccv)) throw new Error('Confira o código de segurança (CVV) do cartão.');
  if (!holder.name || !holder.email || ![11,14].includes(holder.cpfCnpj.length)) throw new Error('Informe nome, e-mail e CPF/CNPJ do titular do cartão.');
  if (holder.postalCode.length !== 8 || !holder.addressNumber) throw new Error('Informe CEP e número do endereço do titular do cartão.');
  if (holder.mobilePhone.length < 10) throw new Error('Informe o celular do titular do cartão com DDD.');
  if (installments > maxInstallments) throw new Error('Para este valor, o máximo é ' + maxInstallments + 'x.');
  return {
    installments,
    creditCard: { holderName, number, expiryMonth: String(expiryMonth).padStart(2,'0'), expiryYear: String(expiryYear), ccv },
    creditCardHolderInfo: holder,
    last4: number.slice(-4),
  };
}
// Prime (Bruno 2026-12-19): opcional, R$ 9,90/mes, 5 dias gratis.
// Ativo = teste gratis vigente OU periodo pago vigente. Teste vencido
// NUNCA continua ativo. Renovacao paga manual Pix/cartao (+30 dias),
// sem cobranca surpresa; cancelar no periodo pago mantem ate o fim.
function primeIsActive(u) {
  const p = u && u.prime;
  if (!p || p.active === false && !p.paidUntil && !p.trialEndsAt) return false;
  const now = Date.now();
  return !!((p.trialEndsAt && p.trialEndsAt > now && !p.cancelledAt) || (p.paidUntil && p.paidUntil > now));
}
function primeStatusView(u) {
  const p = (u && u.prime) || {};
  const now = Date.now();
  const inTrial = !!(p.trialEndsAt && p.trialEndsAt > now && !p.cancelledAt);
  const inPaid = !!(p.paidUntil && p.paidUntil > now);
  const active = inTrial || inPaid;
  return { active, inTrial, inPaid,
    trialEndsAt: p.trialEndsAt || null, trialUsedAt: p.trialUsedAt || null,
    trialAvailable: !p.trialUsedAt,
    paidUntil: p.paidUntil || null, method: p.method || null,
    cancelledAt: p.cancelledAt || null,
    price: round2((db && db.settings && db.settings.primePrice) || 9.90),
    trialDays: (db && db.settings && db.settings.primeTrialDays) || 5,
    payment: p.payment ? { status: p.payment.status || 'pending', method: p.method || null,
      amount: p.payment.amount || null, chargeId: p.payment.chargeId || null,
      pixPayload: p.payment.pixPayload || null, pixQrImage: p.payment.pixQrImage || null,
      pixQrError: p.payment.pixQrError || null, declineReason: p.payment.declineReason || null,
      asaasStatus: p.payment.asaasStatus || null } : null };
}
function activatePrimePaid(u, paidChargeId) {
  const p = u.prime || (u.prime = {});
  // Ativa pela cobranca EFETIVAMENTE paga: pagar duas cobrancas soma dois
  // periodos; a mesma cobranca nunca soma duas vezes.
  const chargeId = paidChargeId || (p.payment && p.payment.chargeId);
  p.paidChargeIds = p.paidChargeIds || (p.lastPaidChargeId ? [p.lastPaidChargeId] : []);
  if (chargeId && p.paidChargeIds.includes(chargeId)) {
    if (p.payment && p.payment.chargeId === chargeId) p.payment.status = 'paid';
    return p.paidUntil;
  }
  if (chargeId) { p.paidChargeIds.push(chargeId); p.lastPaidChargeId = chargeId; }
  const now = Date.now();
  const base = Math.max(now, p.paidUntil || 0, (!p.cancelledAt && p.trialEndsAt) || 0);
  p.paidUntil = base + 30 * 86400000;
  p.active = true; p.paid = true; p.lastPaidAt = now; p.cancelledAt = null;
  if (p.payment && (!chargeId || p.payment.chargeId === chargeId)) { p.payment.status = 'paid'; p.payment.paidAt = now; }
  return p.paidUntil;
}
function cardContext(kind, id, tipId, user) {
  if (kind === 'order') {
    const order = findOrder(id);
    if (!order || order.familyId !== user.id) return null;
    return { kind, order, amount: round2(order.chargeAmount != null ? order.chargeAmount : order.total),
      get payment() { return order.payment; }, set payment(v) { order.payment = v; },
      get method() { return order.paymentMethod; }, set method(v) { order.paymentMethod = v; },
      description: isCleaningOrder(order) ? 'CuidaGo — faxina ' + (CLEANING_SIZES[order.cleaningSize] || '') + ' (' + order.date + ')' : 'CuidaGo — plantão de cuidador(a) ' + durationLabel(order) + ' (' + order.date + ')', externalReference: order.id,
      payable: ['awaiting_payment','expired_unpaid'].includes(order.status),
      onPaid: async () => { const dispatch = markOrderPaid(order, 'cartao_app'); if (dispatch) pushNewOrder(order); },
      view: () => orderView(order, user) };
  }
  if (kind === 'shop') {
    const order = (db.shopOrders || []).find(o => o.id === id);
    if (!order || order.userId !== user.id) return null;
    return { kind, order, amount: payableAmount(order),
      get payment() { return order.payment; }, set payment(v) { order.payment = v; },
      get method() { return order.paymentMethod; }, set method(v) { order.paymentMethod = v; },
      description: 'CuidaGo — lojinha Prepara Téc', externalReference: 'shop:' + order.id,
      payable: ['awaiting_payment','expired_unpaid'].includes(order.status),
      onPaid: async () => { markShopOrderPaid(order, 'cartao_app'); },
      view: () => shopOrderView(order, user) };
  }
  if (kind === 'delivery' || kind === 'delivery-extra') {
    const order = (db.deliveryOrders || []).find(o => o.id === id);
    if (!order || order.familyId !== user.id) return null;
    if (kind === 'delivery-extra') {
      const extra = order.extraPayment;
      if (!extra) return null;
      return { kind, order, amount: round2(extra.chargeAmount != null ? extra.chargeAmount : extra.amount),
        get payment() { return order.extraPayment; }, set payment(v) { order.extraPayment = v; },
        get method() { return extra.method; }, set method(v) { extra.method = v; },
        description: 'CuidaGo Entrega — ' + extra.purpose, externalReference: 'delivery-extra:' + order.id,
        payable: ['pending','declined','overdue'].includes(extra.status),
        onPaid: async () => { applyDeliveryExtra(order, order.extraPayment); requestCardAnticipation(order.extraPayment, 'card').then(() => saveDb()).catch(() => {}); },
        view: () => deliveryOrderView(order, user) };
    }
    return { kind, order, amount: payableAmount(order),
      get payment() { return order.payment; }, set payment(v) { order.payment = v; },
      get method() { return order.paymentMethod; }, set method(v) { order.paymentMethod = v; },
      description: 'CuidaGo Entrega — ' + order.kind, externalReference: 'delivery:' + order.id,
      payable: ['awaiting_payment','expired_unpaid'].includes(order.status),
      onPaid: async () => { markDeliveryOrderPaid(order, 'cartao_app'); },
      view: () => deliveryOrderView(order, user) };
  }
  if (kind === 'rental') {
    const order = (db.rentalOrders || []).find(o => o.id === id);
    if (!order || order.familyId !== user.id) return null;
    return { kind, order, amount: payableAmount(order),
      get payment() { return order.payment; }, set payment(v) { order.payment = v; },
      get method() { return order.paymentMethod; }, set method(v) { order.paymentMethod = v; },
      description: 'CuidaGo — locação de cama/utensílio', externalReference: 'rental:' + order.id,
      payable: ['awaiting_payment','expired_unpaid'].includes(order.status),
      onPaid: async () => { markRentalOrderPaid(order, 'cartao_app'); },
      view: () => rentalOrderView(order, user) };
  }
  if (kind === 'mission') {
    const mission = (db.missions || []).find(o => o.id === id);
    if (!mission || mission.companyId !== user.id) return null;
    return { kind, order: mission, amount: payableAmount(mission),
      get payment() { return mission.payment; }, set payment(v) { mission.payment = v; },
      get method() { return mission.paymentMethod; }, set method(v) { mission.paymentMethod = v; },
      description: 'CuidaGo — Missão Empresas 5x2 (' + (MISSION_PROFESSIONS[mission.profession] || mission.profession) + ' ' + mission.date + ')',
      externalReference: 'mission:' + mission.id,
      payable: ['awaiting_payment','expired_unpaid'].includes(mission.status),
      onPaid: async () => { markMissionPaid(mission, 'cartao_app'); },
      view: () => missionView(mission, user) };
  }
  if (kind === 'tip') {
    const order = findOrder(id);
    const tip = (db.tips || []).find(t => t.id === tipId && t.orderId === id);
    if (!order || !tip || order.familyId !== user.id || tip.familyId !== user.id) return null;
    return { kind, order, tip, amount: round2(tip.chargeAmount != null ? tip.chargeAmount : tip.amount),
      get payment() { return tip; }, set payment(v) { Object.assign(tip, v); },
      get method() { return tip.method; }, set method(v) { tip.method = v; },
      description: 'CuidaGo — gorjeta de agradecimento (100% do cuidador)', externalReference: 'tip:' + tip.id,
      payable: ['pending','declined','overdue'].includes(tip.status),
      onPaid: async () => { tip.status = 'paid'; tip.paidAt = Date.now(); tip.paidChargeId = tip.chargeId || tip.paidChargeId || null; await creditTipIfPaid(tip); },
      view: () => orderView(order, user) };
  }
  if (kind === 'prime') {
    if (id !== user.id) return null;
    if (!user.prime) user.prime = { active: false, trialEndsAt: null, method: null };
    const price = round2((db.settings && db.settings.primePrice) || 9.90);
    return { kind, amount: price,
      get payment() { return user.prime.payment; }, set payment(v) { user.prime.payment = v; },
      get method() { return user.prime.method; }, set method(v) { user.prime.method = v; },
      description: 'CuidaGo — Plantão Prime (30 dias)', externalReference: 'prime:' + user.id,
      payable: !(user.prime.payment && user.prime.payment.status === 'paid' && user.prime.paidUntil > Date.now() && user.prime.payment.chargeId && user.prime.lastPaidAt && Date.now() - user.prime.lastPaidAt < 60000),
      onPaid: async () => { activatePrimePaid(user); },
      view: () => primeStatusView(user) };
  }
  return null;
}
function ensureDeclinedPayment(ctx, reason, last4, quote) {
  const q = quote || cardInstallmentQuote(ctx.amount, 1);
  if (!ctx.payment) ctx.payment = { provider: pagamentoReal() ? 'asaas' : 'simulado', status: 'pending', amount: q.total, createdAt: Date.now(), paidAt: null };
  ctx.method = 'card';
  ctx.payment.amount = q.total; ctx.payment.baseAmount = q.baseAmount;
  ctx.payment.installments = q.installments; ctx.payment.installmentValue = q.installmentValue;
  ctx.payment.installmentInterest = q.interest; ctx.payment.installmentRatePct = q.monthlyRatePct;
  ctx.payment.cardLast4 = last4 || ctx.payment.cardLast4 || null;
  markPaymentDeclined(ctx.payment, 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', { status: ctx.payment.asaasStatus || 'PENDING', billingType: 'CREDIT_CARD' });
  if (reason) ctx.payment.declineReason = reason;
  ctx.payment.cardAttemptAt = null;
  if (ctx.order && ctx.kind !== 'delivery-extra' && ctx.kind !== 'tip') {
    ctx.order.paymentExpiresAt = Math.max(ctx.order.paymentExpiresAt || 0, Date.now() + 30 * 60000);
    if (ctx.order.status === 'expired_unpaid') {
      reReserveRestoredCredit(ctx.order, ctx.order.familyId || ctx.order.userId, { orderId: ctx.order.id, shopOrderId: ctx.order.id, deliveryOrderId: ctx.order.id });
      ctx.order.status = 'awaiting_payment';
    }
  }
}

function savedCardMeta(user) {
  const c = user && user.savedCard;
  return c && c.token ? { hasSavedCard: true, brand: c.brand || 'Cartão salvo', last4: c.last4 || null, savedAt: c.savedAt || null } : null;
}
// Cartão salvo numa conta (ex.: cuidador) vale na outra conta da MESMA
// pessoa (mesmo e-mail, ex.: família): migra o token para não pedir os
// dados de novo no checkout. Retorna true se migrou (quem chama salva).
function adoptSavedCardFromSameEmail(user) {
  if (!user || (user.savedCard && user.savedCard.token) || !user.email || !db) return false;
  const email = String(user.email).toLowerCase();
  const donor = db.users.find(x => x.id !== user.id && !x.deletedAt && x.email && String(x.email).toLowerCase() === email && x.savedCard && x.savedCard.token);
  if (!donor) return false;
  user.savedCard = { ...donor.savedCard };
  if (!user.asaasCustomerId && donor.asaasCustomerId) user.asaasCustomerId = donor.asaasCustomerId;
  return true;
}
async function tokenizeAndSaveCard(user, parsed, customer, remoteIp, charge) {
  let token = charge && (charge.creditCardToken || (charge.creditCard && charge.creditCard.creditCardToken));
  let brand = charge && charge.creditCard && charge.creditCard.creditCardBrand;
  let last4 = parsed.last4;
  if (!token) {
    const r = await asaasRequest('POST', '/creditCard/tokenizeCreditCard', {
      customer, creditCard: parsed.creditCard, creditCardHolderInfo: parsed.creditCardHolderInfo, remoteIp,
    }, null, 65000);
    token = r.creditCardToken;
    brand = r.creditCardBrand || brand;
    last4 = onlyDigits(r.creditCardNumber).slice(-4) || last4;
  }
  if (!token) throw new Error('Asaas não retornou o token do cartão.');
  user.savedCard = { token, customerId: customer || null, brand: brand || 'Cartão salvo', last4, savedAt: Date.now(), consentAt: Date.now() };
  return savedCardMeta(user);
}
async function processCardCheckout(ctx, user, body, remoteIp) {
  if (!ctx.payable) throw Object.assign(new Error('Este pagamento já foi confirmado ou encerrado. Não pague de novo.'), { statusCode: 409 });
  const useSavedCard = !!(body && body.useSavedCard);
  if (useSavedCard && !(user.savedCard && user.savedCard.token)) throw Object.assign(new Error('Nenhum cartão salvo nesta conta. Cadastre um cartão para pagar com um toque.'), { statusCode: 400 });
  const installments = Math.max(1, Math.min(12, Math.round(Number(body && body.installments) || 1)));
  const quote = cardInstallmentQuote(ctx.amount, installments);
  if (quote.installments !== installments || quote.installmentValue < 5 && installments > 1) throw new Error('Para este valor, escolha menos parcelas (parcela mínima de R$ 5,00).');
  const parsed = useSavedCard
    ? { installments, creditCard: null, creditCardHolderInfo: null, last4: user.savedCard.last4 || null, brand: user.savedCard.brand || 'Cartão' }
    : parseCardCheckout(body, user, ctx.amount);
  const oldChargeId = ctx.payment && ctx.payment.chargeId;
  // Nunca cobrar de novo se a cobrança atual já confirmou.
  if (pagamentoReal() && oldChargeId && ctx.payment.status !== 'paid') {
    try {
      const current = await asaasRequest('GET', '/payments/' + oldChargeId);
      const state = syncAsaasPayment(ctx.payment, current);
      if (state === 'confirmed') { ctx.method = current.billingType === 'PIX' ? 'pix' : 'card'; await ctx.onPaid(); return { result: 'paid', message: '✅ Pagamento já estava confirmado — liberado.' }; }
      if (ctx.method === 'card' && ctx.payment.cardAttemptAt && !['declined','overdue','refunded'].includes(state)) {
        throw Object.assign(new Error('Este cartão já foi enviado e ainda está em processamento/análise. Toque em “Já paguei — conferir” antes de tentar de novo para não cobrar duas vezes.'), { statusCode: 409 });
      }
    } catch (e) {
      if (e && e.statusCode === 409) throw e;
      if (!(e && e.asaasStatus === 404)) {
        throw Object.assign(new Error('Não consegui conferir a cobrança atual no Asaas agora. Toque em “Já paguei — conferir” antes de tentar pagar de novo, para não cobrar duas vezes.'), { statusCode: 409 });
      }
    }
  }
  if (!pagamentoReal()) {
    if (!pagamentoSimuladoPermitido()) throw Object.assign(new Error('Pagamento indisponível no momento. Fale com a Prepara Téc.'), { statusCode: 503 });
    if ((parsed.creditCard && parsed.creditCard.number.endsWith('0002')) || (useSavedCard && parsed.last4 === '0002')) {
      ensureDeclinedPayment(ctx, 'Cartão negado (teste). Tente outro cartão ou pague no Pix.', parsed.last4, quote);
      return { result: 'declined', message: '❌ Cartão NEGADO. O pedido não foi liberado.' };
    }
    if (!ctx.payment) ctx.payment = { provider: 'simulado', status: 'pending', amount: quote.total, createdAt: Date.now(), paidAt: null };
    ctx.method = 'card'; ctx.payment.amount = quote.total; ctx.payment.baseAmount = quote.baseAmount;
    ctx.payment.installmentValue = quote.installmentValue; ctx.payment.installmentInterest = quote.interest;
    ctx.payment.installmentRatePct = quote.monthlyRatePct; ctx.payment.cardLast4 = parsed.last4;
    ctx.payment.installments = parsed.installments; ctx.payment.status = 'pending';
    ctx.payment.declinedAt = null; ctx.payment.declineReason = null;
    let savedCard = savedCardMeta(user);
    if (!useSavedCard && body && body.saveCard !== false) {
      const brand = parsed.creditCard.number[0] === '4' ? 'Visa' : parsed.creditCard.number[0] === '5' ? 'Mastercard' : 'Cartão';
      user.savedCard = { token: 'simulado-' + parsed.last4, brand, last4: parsed.last4, savedAt: Date.now(), consentAt: Date.now() };
      savedCard = savedCardMeta(user);
    }
    await ctx.onPaid();
    return { result: 'paid', message: '✅ Pagamento confirmado — liberado.', savedCard, quote };
  }
  const customer = await ensureFamilyCustomer(user);
  if (useSavedCard && user.savedCard.customerId && user.savedCard.customerId !== customer) {
    throw Object.assign(new Error('O cartão salvo pertence a outro cadastro de cliente no Asaas. Remova e salve o cartão novamente nesta conta.'), { statusCode: 409 });
  }
  let savedCard = savedCardMeta(user);
  let savedCardError = null;
  let tokenizedNow = false;
  if (!useSavedCard && body && body.saveCard !== false) {
    try {
      savedCard = await tokenizeAndSaveCard(user, parsed, customer, remoteIp, null);
      tokenizedNow = true;
    } catch (e) {
      savedCardError = '⚠️ O Asaas não salvou o cartão para um toque: ' + e.message;
    }
  }
  const payWithToken = useSavedCard || tokenizedNow;
  if (!ctx.payment) ctx.payment = { provider: 'asaas', status: 'pending', amount: quote.total, createdAt: Date.now(), paidAt: null };
  ctx.payment.cardAttemptAt = Date.now();
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  let charge;
  try {
    if (parsed.installments === 1 && oldChargeId && ctx.method === 'card') {
      charge = await asaasRequest('POST', '/payments/' + oldChargeId + '/payWithCreditCard',
        payWithToken ? { creditCardToken: user.savedCard.token, remoteIp }
          : { creditCard: parsed.creditCard, creditCardHolderInfo: parsed.creditCardHolderInfo, remoteIp },
        null, 65000);
    } else {
      const payload = { customer, billingType: 'CREDIT_CARD', dueDate: due,
        description: ctx.description, externalReference: ctx.externalReference, remoteIp };
      if (payWithToken) payload.creditCardToken = user.savedCard.token;
      else { payload.creditCard = parsed.creditCard; payload.creditCardHolderInfo = parsed.creditCardHolderInfo; }
      if (parsed.installments > 1) { payload.installmentCount = parsed.installments; payload.totalValue = quote.total; }
      else payload.value = quote.total;
      charge = await asaasRequest('POST', '/payments', payload, null, 65000);
    }
  } catch (e) {
    const msg = String(e.message || '');
    if (/não autorizada|nao autorizada|recusad|negad|invalid_creditcard|cartão de crédito inválido|cartao de credito invalido/i.test(msg) || e.asaasCode === 'invalid_creditCard') {
      if (tokenizedNow) { user.savedCard = null; savedCard = null; }
      ensureDeclinedPayment(ctx, 'Cartão negado pelo banco/operadora. Confira limite e dados ou tente outro cartão ou Pix.', parsed.last4, quote);
      return { result: 'declined', message: '❌ Cartão NEGADO. O pedido não foi liberado.', savedCard, savedCardError, quote };
    }
    throw Object.assign(new Error('Não foi possível processar o cartão agora: ' + msg + ' Confira em “Já paguei — conferir” antes de tentar de novo para não duplicar.'), { statusCode: 502 });
  }
  const previous = ctx.payment || {};
  const payment = { ...previous, provider: 'asaas', chargeId: charge.id || oldChargeId,
    status: previous.status === 'paid' ? 'paid' : 'pending', amount: quote.total, baseAmount: quote.baseAmount,
    installmentValue: quote.installmentValue, installmentInterest: quote.interest, installmentRatePct: quote.monthlyRatePct,
    invoiceUrl: null, pixPayload: null, pixQrImage: null, pixQrError: null,
    cardLast4: parsed.last4, cardBrand: (charge.creditCard && charge.creditCard.creditCardBrand) || parsed.brand || previous.cardBrand || null,
    installments: parsed.installments, createdAt: previous.createdAt || Date.now(),
    paidAt: previous.paidAt || null, lastCheckedAt: Date.now(), declinedAt: null, declineReason: null, checkError: null };
  ctx.payment = payment; ctx.method = 'card';
  if (ctx.order) { ctx.order.paymentError = null; ctx.order.pixUnavailable = false; }
  const state = syncAsaasPayment(ctx.payment, charge);
  if (oldChargeId && charge.id && oldChargeId !== charge.id) {
    rememberPreviousCharge(ctx.payment, oldChargeId);
    try { await asaasRequest('DELETE', '/payments/' + oldChargeId); } catch { /* se ja paga, webhook credita a duplicada */ }
  }
  if (!savedCard && charge && (charge.creditCardToken || (charge.creditCard && charge.creditCard.creditCardToken))) {
    try { savedCard = await tokenizeAndSaveCard(user, parsed, customer, remoteIp, charge); } catch {}
  }
  if (state === 'confirmed') { await ctx.onPaid(); return { result: 'paid', message: '✅ Pagamento confirmado — liberado.', savedCard, savedCardError, quote }; }
  if (state === 'declined') { if (tokenizedNow) { user.savedCard = null; savedCard = null; } ensureDeclinedPayment(ctx, null, parsed.last4, quote); return { result: 'declined', message: '❌ Cartão NEGADO. O pedido não foi liberado.', savedCard, savedCardError, quote }; }
  if (state === 'risk_analysis') {
    if (ctx.order && ctx.kind !== 'delivery-extra' && ctx.kind !== 'tip') ctx.order.paymentExpiresAt = Math.max(ctx.order.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
    return { result: 'risk_analysis', savedCard, savedCardError, message: '⏳ Cartão em análise de risco no Asaas. Toque em “Já paguei — conferir” para ver o resultado.' };
  }
  return { result: 'pending', savedCard, savedCardError, message: '⏳ Pagamento enviado ao Asaas. Toque em “Já paguei — conferir” para ver se liberou ou foi negado.' };
}

async function createOrderCharge(order) {
  if (!pagamentoReal() || (order.payment && order.payment.chargeId)) return order.payment || null;
  const family = findUserById(order.familyId);
  if (!family) return null;
  const customer = await ensureFamilyCustomer(family);
  const amount = round2(order.chargeAmount != null ? order.chargeAmount : order.total);
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const payload = {
    customer,
    billingType: order.paymentMethod === 'card' ? 'CREDIT_CARD' : 'PIX',
    value: amount, dueDate: due,
    description: isCleaningOrder(order) ? 'CuidaGo — faxina ' + (CLEANING_SIZES[order.cleaningSize] || '') + ' (' + order.date + ')' : 'CuidaGo — plantão de cuidador(a) ' + durationLabel(order) + ' (' + order.date + ')',
    externalReference: order.id,
  };
  const charge = await asaasRequest('POST', '/payments', payload);
  order.paymentError = null; order.pixUnavailable = false;
  order.payment = {
    provider: 'asaas', chargeId: charge.id, status: 'pending',
    amount, invoiceUrl: charge.invoiceUrl || null, splitApplied: false,
    createdAt: Date.now(), paidAt: null, lastCheckedAt: null,
  };
  if (order.paymentMethod === 'pix') await ensurePixQr(order.payment);
  return order.payment;
}

// Pagamento confirmado -> libera o chamado (dispatch) p/ cuidadores.
function markOrderPaid(order, via) {
  if (via === 'simulado' && !pagamentoSimuladoPermitido()) return false;
  if (!order.payment) order.payment = { provider: pagamentoReal() ? 'asaas' : 'simulado', status: 'pending', createdAt: Date.now() };
  if (order.payment.status === 'paid') return false;
  if (order.status === 'awaiting_payment') reReserveRestoredCredit(order, order.familyId, { orderId: order.id });
  order.payment.status = 'paid';
  order.payment.paidChargeId = order.payment.paidChargeId || order.payment.chargeId || null;
  order.payment.paidAt = Date.now();
  order.payment.paidVia = via || null;
  order.paidAt = order.payment.paidAt;
  requestCardAnticipation(order.payment, order.paymentMethod).then(() => saveDb()).catch(() => {});
  if (order.status === 'awaiting_payment') {
    order.status = 'pending';
    order.dispatchedAt = Date.now();
    preparePreferredDispatch(order);
    prepareSexPreferenceDispatch(order);
    db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: order.familyId, fromRole: 'family', text: isCleaningOrder(order) ? 'Pagamento confirmado. Chamado de faxina liberado para os faxineiros.' : 'Pagamento confirmado. Chamado liberado para os cuidadores.', kind: 'system', createdAt: Date.now() });
    return true;
  }
  // Pagou depois de cancelado/expirado sem cuidador: vira escolha estorno/credito.
  if (['cancelled', 'expired_unpaid'].includes(order.status) && !order.caregiverId) {
    order.status = 'no_caregiver';
    order.refundChoice = order.refundChoice || 'pending';
    order.refundableAmount = order.total;
    order.latePaidAt = Date.now();
    return false;
  }
  return false;
}

// Polling de confirmacao (reserva do webhook): consulta o Asaas no maximo
// a cada 10s por pedido aguardando pagamento.
async function refreshPaymentStatus(order, force) {
  if (!pagamentoReal() || !order.payment || !order.payment.chargeId) return false;
  if (order.payment.status === 'paid') return false;
  if (!force && order.payment.lastCheckedAt && Date.now() - order.payment.lastCheckedAt < 10000) return false;
  order.payment.lastCheckedAt = Date.now();
  if (order.paymentMethod === 'pix' && !order.payment.pixPayload) await ensurePixQr(order.payment);
  try {
    const pay = await asaasRequest('GET', '/payments/' + order.payment.chargeId);
    const state = syncAsaasPayment(order.payment, pay);
    if (state === 'confirmed') {
      const dispatch = markOrderPaid(order, 'polling');
      await saveDb();
      if (dispatch) pushNewOrder(order);
      return true;
    }
    if (state === 'risk_analysis' && order.status === 'awaiting_payment') order.paymentExpiresAt = Math.max(order.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
  } catch (e) { order.payment.checkError = e.message; }
  return false;
}

// Pagamento tardio: pedido expirado/cancelado com cobranca Asaas ainda
// nao confirmada continua sendo conferido (familia pode ter pago e o
// cartao confirmado depois dos 30 min). Confirmou -> no_caregiver
// (escolha estorno/credito), nunca some sem explicacao.
async function refreshLatePayments(orders) {
  for (const o of orders) {
    if (['awaiting_payment','expired_unpaid','cancelled'].includes(o.status)
        && o.payment && o.payment.chargeId
        && !['paid','refunded','credited'].includes(o.payment.status)
        && o.createdAt && Date.now() - o.createdAt < 30 * 86400000) {
      await refreshPaymentStatus(o);
    }
  }
}

// Credito da familia no app (quando nao consegue cuidador e escolhe credito,
// ou devolucao de credito aplicado em pedido nao pago cancelado).
function familyCreditBalance(userId) {
  let bal = 0;
  for (const e of db.walletEntries) {
    if (e.userId !== userId) continue;
    if (e.kind === 'family_credit' && e.type === 'credit') bal += e.amount;
    else if (e.kind === 'family_credit_use') bal -= e.amount;
  }
  return round2(Math.max(0, bal));
}
function addFamilyCredit(userId, amount, orderId, note) {
  if (!(amount > 0)) return null;
  const entry = { id: nextId('w'), userId, orderId: orderId || null, type: 'credit', amount: round2(amount), status: 'available', kind: 'family_credit', note: note || null, createdAt: Date.now() };
  db.walletEntries.push(entry);
  return entry;
}
// Crédito salvo no app (ex.: cancelamento) abate automaticamente de
// qualquer pagamento Pix/cartão. A reserva é um débito único no extrato;
// cancelar/expirar sem pagar devolve uma única vez (creditRestored).
function reserveAppCredit(userId, total, refs) {
  const creditApplied = round2(Math.min(familyCreditBalance(userId), Math.max(0, round2(total))));
  const chargeAmount = round2(Math.max(0, round2(total) - creditApplied));
  if (creditApplied > 0) {
    db.walletEntries.push({ id: nextId('w'), userId, orderId: (refs && refs.orderId) || null,
      shopOrderId: (refs && refs.shopOrderId) || null, deliveryOrderId: (refs && refs.deliveryOrderId) || null,
      tipId: (refs && refs.tipId) || null, type: 'debit', amount: creditApplied, status: 'done',
      kind: 'family_credit_use', note: 'Crédito no app abatido do pagamento', createdAt: Date.now() });
  }
  return { creditApplied, chargeAmount };
}
// Pedido expirado (credito devolvido) que revive/paga tarde: debita de novo
// o credito INTEGRAL abatido, mesmo se o saldo ja foi gasto em outro pedido
// (saldo pode ficar negativo por dentro e abate creditos futuros). Sem isso
// a familia ficava com o servico E o credito de volta (revisao 22/12).
function reReserveRestoredCredit(record, userId, refs) {
  if (!record || !record.creditRestored || !(record.creditApplied > 0)) return false;
  db.walletEntries.push({ id: nextId('w'), userId, orderId: (refs && refs.orderId) || null,
    shopOrderId: (refs && refs.shopOrderId) || null, deliveryOrderId: (refs && refs.deliveryOrderId) || null,
    tipId: (refs && refs.tipId) || null, type: 'debit', amount: round2(record.creditApplied), status: 'done',
    kind: 'family_credit_use', note: 'Crédito no app abatido do pagamento (pedido reaberto)', createdAt: Date.now() });
  record.creditRestored = false;
  return true;
}
function restoreAppCredit(record, userId, note) {
  if (!record || !(record.creditApplied > 0) || record.creditRestored) return false;
  addFamilyCredit(userId, record.creditApplied, record.id, note || 'Crédito devolvido');
  record.creditRestored = true;
  return true;
}
function payableAmount(record) {
  return round2(record && record.chargeAmount != null ? record.chargeAmount : (record && record.total) || 0);
}

// Sem cuidador (cancelou sem aceite ou turno terminou sem aceite):
// familia escolhe estorno Asaas ou credito no app.
async function resolveNoCaregiver(order, choice, refundableArg, note) {
  if (order.refundProcessingAt && Date.now() - order.refundProcessingAt < 10 * 60000) {
    throw Object.assign(new Error('Devolução já em processamento — não clique de novo.'), { statusCode: 409 });
  }
  if (['credit','refund'].includes(order.refundChoice) || (order.payment && ['credited','refunded'].includes(order.payment.status))) {
    throw Object.assign(new Error('Este valor já foi devolvido.'), { statusCode: 409 });
  }
  order.refundProcessingAt = Date.now();
  try {
  const refundable = round2(refundableArg != null ? refundableArg : (order.refundableAmount != null ? order.refundableAmount : order.total));
  // Credito ja devolvido na expiracao/cancelamento nao volta de novo:
  // pagamento tardio so devolve o que ainda falta (total - ja devolvido).
  const jaDevolvido = order.creditRestored ? round2(Math.min(order.creditApplied || 0, refundable)) : 0;
  const aDevolver = round2(Math.max(0, refundable - jaDevolvido));
  const rotulo = note || 'plantão sem cuidador';
  if (choice === 'credit') {
    if (aDevolver > 0) addFamilyCredit(order.familyId, aDevolver, order.id, 'Crédito: ' + rotulo);
    order.refundChoice = 'credit';
    order.status = 'cancelled';
    if (order.payment) order.payment.status = 'credited';
    order.refundProcessingAt = null;
    return { choice, amount: aDevolver };
  }
  if (choice === 'refund') {
    // Parte paga com credito volta como credito; parte Asaas, estorno real.
    const creditPart = order.creditRestored ? 0 : round2(Math.min(order.creditApplied || 0, aDevolver));
    const asaasPart = round2(aDevolver - creditPart);
    if (asaasPart > 0) {
      if (!pagamentoReal() || !order.payment || !order.payment.chargeId) {
        // Sem cobranca real (simulado/herdado): devolve como credito p/ nao sumir.
        if (aDevolver > 0) addFamilyCredit(order.familyId, aDevolver, order.id, 'Devolução: ' + rotulo);
      } else {
        await asaasRequest('POST', '/payments/' + order.payment.chargeId + '/refund', { value: asaasPart, description: 'CuidaGo: ' + rotulo });
        if (creditPart > 0) addFamilyCredit(order.familyId, creditPart, order.id, 'Crédito devolvido: ' + rotulo);
      }
    } else if (creditPart > 0) {
      addFamilyCredit(order.familyId, creditPart, order.id, 'Crédito devolvido: ' + rotulo);
    }
    order.refundChoice = 'refund';
    order.status = 'cancelled';
    if (order.payment) order.payment.status = 'refunded';
    order.refundProcessingAt = null;
    return { choice, amount: aDevolver };
  }
  order.refundProcessingAt = null;
  throw new Error('Escolha estorno ou crédito no app.');
  } catch (e) { order.refundProcessingAt = null; throw e; }
}

// Expira pedidos: nao pago vencido cancela (devolve credito aplicado);
// pago sem aceite ate o fim do turno vira no_caregiver (estorno/credito).
function expireOrders() {
  let changed = false;
  for (const o of db.orders) {
    if (o.status === 'awaiting_payment' && o.payment && o.payment.asaasStatus === 'AWAITING_RISK_ANALYSIS'
        && !(o.payment.status === 'paid')) {
      // Cartao em analise de risco no Asaas: nao expira nem some da tela;
      // prorroga e espera aprovacao (webhook/polling libera sozinho).
      if (!o.paymentExpiresAt || o.paymentExpiresAt < Date.now() + 2 * 3600000) {
        o.paymentExpiresAt = Date.now() + 2 * 3600000; changed = true;
      }
    } else if (o.status === 'awaiting_payment' && o.paymentExpiresAt && Date.now() > o.paymentExpiresAt
        && !(o.payment && o.payment.status === 'paid')) {
      o.status = 'expired_unpaid';
      o.expiredAt = Date.now();
      if (o.creditApplied > 0 && !o.creditRestored) {
        addFamilyCredit(o.familyId, o.creditApplied, o.id, 'Crédito devolvido: pagamento não concluído');
        o.creditRestored = true;
      }
      releaseOrderBenefits(o);
      changed = true;
    }
    if (expireShopOrders()) changed = true;
    if (o.status === 'pending' && !o.caregiverId && Date.now() > shiftEndsAt(o)) {
      o.status = 'no_caregiver';
      o.refundChoice = o.refundChoice || 'pending';
      changed = true;
    }
  }
  return changed;
}

// Split pos-plantao: transfere a parte do cuidador da conta mae p/ subconta
// dele (transferencia interna Asaas por walletId). Falha nao some: fica
// registrado e a entrada da carteira fica pendente p/ Gestora resolver.
async function payoutCaregiver(order, amount, kind, paymentOverride) {
  if (order.paymentRefundedAt) amount = 0; // chargeback/estorno total: sem repasse
  else if (order.payment && order.payment.status === 'refunded' && order.refundChoice === 'refund'
      && order.refundableAmount != null && order.total != null && order.refundableAmount >= order.total - 0.01) amount = 0;
  const now = Date.now();
  let status = 'available', transferId = null, error = null;
  const payObj = paymentOverride || order.payment;
  const payMethod = paymentOverride ? paymentOverride.method : order.paymentMethod;
  if (pagamentoReal() && amount > 0 && payMethod === 'card' && !cardMoneyReleased(payObj, 'card')) {
    // Cartao ainda nao liberado: fica "a receber" (antecipacao ate 2 dias
    // uteis). Valor CHEIO do cuidador; taxa da antecipacao e da Gestora.
    status = 'pending';
    error = payObj && payObj.anticipation && payObj.anticipation.error
      ? payObj.anticipation.error
      : 'Pagamento em cartão: a receber em até 2 dias úteis (antecipação Asaas solicitada).';
  } else if (pagamentoReal() && amount > 0) {
    try {
      const cg = findUserById(order.caregiverId);
      const sub = cg ? await ensureCaregiverSubaccount(cg) : null;
      if (!sub || !sub.walletId) throw new Error((cg && cg.asaas && cg.asaas.error) || 'cuidador sem conta de recebimento');
      const t = await asaasRequest('POST', '/transfers', { value: round2(amount), walletId: sub.walletId, description: 'CuidaGo plantão ' + order.id });
      transferId = t.id || null;
    } catch (e) { status = 'pending'; error = e.message; }
  }
  const entry = { id: nextId('w'), userId: order.caregiverId, orderId: order.id, type: 'credit', amount: round2(amount), status, kind: kind || 'shift', paymentMethod: payMethod || null, chargeId: payObj ? payObj.chargeId || null : null, transferId, payoutError: error, createdAt: now };
  db.walletEntries.push(entry);
  return entry;
}

async function payoutToUser(userId, amount, kind, refId, description, paymentMethod, paymentObj) {
  amount = round2(amount);
  if (!(amount > 0)) return null;
  let status = 'available', transferId = null, error = null;
  if (pagamentoReal() && paymentMethod === 'card' && paymentObj && !cardMoneyReleased(paymentObj, 'card')) {
    status = 'pending';
    error = paymentObj.anticipation && paymentObj.anticipation.error
      ? paymentObj.anticipation.error
      : 'Pagamento em cartão: a receber em até 2 dias úteis (antecipação Asaas solicitada).';
  } else if (pagamentoReal()) {
    try {
      const target = findUserById(userId);
      const sub = target ? await ensureCaregiverSubaccount(target) : null;
      if (!sub || !sub.walletId) throw new Error((target && target.asaas && target.asaas.error) || 'sem conta de recebimento');
      const t = await asaasRequest('POST', '/transfers', { value: amount, walletId: sub.walletId, description: description || ('CuidaGo ' + (kind || 'repasse') + ' ' + (refId || '')) });
      transferId = t.id || null;
    } catch (e) { status = 'pending'; error = e.message; }
  }
  const entry = { id: nextId('w'), userId, orderId: null, deliveryOrderId: refId || null, type: 'credit', amount, status, kind: kind || 'delivery', paymentMethod: paymentMethod || null, chargeId: paymentObj ? paymentObj.chargeId || null : null, transferId, payoutError: error, createdAt: Date.now() };
  db.walletEntries.push(entry);
  return entry;
}

// Re-tenta repasses pendentes de cartao quando a antecipacao creditou
// (webhook RECEIVABLE_ANTICIPATION_CREDITED ou conferencia na Gestora).
let retryPendingCardPayoutsRunning = false;
async function retryPendingCardPayouts() {
  if (!pagamentoReal()) return 0;
  if (retryPendingCardPayoutsRunning) return 0;
  retryPendingCardPayoutsRunning = true;
  try {
  let done = 0;
  const payments = [];
  for (const o of db.orders) if (o.payment && o.payment.chargeId) payments.push(o.payment);
  for (const o of (db.shopOrders || [])) if (o.payment && o.payment.chargeId) payments.push(o.payment);
  for (const o of (db.deliveryOrders || [])) if (o.payment && o.payment.chargeId) payments.push(o.payment);
  for (const o of (db.rentalOrders || [])) if (o.payment && o.payment.chargeId) payments.push(o.payment);
  for (const o of (db.missions || [])) if (o.payment && o.payment.chargeId) payments.push(o.payment);
  for (const t of (db.tips || [])) if (t.chargeId) payments.push(t);
  const byCharge = new Map(payments.map(x => [x.chargeId, x]));
  for (const e of db.walletEntries) {
    if (e.type !== 'credit' || e.status !== 'pending' || e.paymentMethod !== 'card' || !e.chargeId) continue;
    const pay = byCharge.get(e.chargeId);
    if (!pay || !cardMoneyReleased(pay, 'card')) continue;
    try {
      const target = findUserById(e.userId);
      const sub = target ? await ensureCaregiverSubaccount(target) : null;
      if (!sub || !sub.walletId) throw new Error((target && target.asaas && target.asaas.error) || 'sem conta de recebimento');
      const t = await asaasRequest('POST', '/transfers', { value: round2(e.amount), walletId: sub.walletId, description: 'CuidaGo repasse cartão liberado' });
      e.status = 'available'; e.transferId = t.id || null; e.payoutError = null; e.releasedAt = Date.now(); done++;
    } catch (err) { e.payoutError = err.message; }
  }
  if (done) await saveDb();
  return done;
  } finally { retryPendingCardPayoutsRunning = false; }
}

// Saque Pix real: cuidador saca da própria subconta; Gestora, da conta mãe.
async function asaasPixWithdraw(user, amount, pixKey) {
  const key = ['caregiver','courier','driver','pharmacy','rental','worker'].includes(user.role) && user.asaas && user.asaas.apiKey
    ? user.asaas.apiKey : ASAAS_API_KEY;
  const t = await asaasRequest('POST', '/transfers', {
    value: round2(amount), operationType: 'PIX', pixAddressKey: pixKey,
  }, key);
  return t;
}


// ---------------------------------------------------------------------------
// Store: in-memory cache, persisted as one JSON document — to Postgres when
// DATABASE_URL is set (permanent; survives restarts), otherwise to a local
// file with atomic writes (temp file + rename; lost on Render free restarts).
// Saves are serialized and coalesced.
// ---------------------------------------------------------------------------
function loadFamilyLeadSeed() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed.json'), 'utf8')); }
  catch (e) { console.error('Radar famílias seed:', e.message); return []; }
}
// Disparo Comércios (Bruno 2026-12-31): fila importada do Space
// chamar-comercios-whatsapp para dentro do CuidaGo, com link próprio
// /disparo-comercios com entrada direta (Bruno 2026-12-31: sem login/senha)
// e marcações sincronizadas no servidor (abre em qualquer telefone).

// Disparo Comércios — rotação de texto (Bruno 2027-01-02): a cada 10
// envios confirmados (marcação "já enviei"/Chamar) de cada campanha, o
// texto muda sozinho para uma variante natural do mesmo contexto e mesmo
// link. Trocar o texto NÃO garante evitar bloqueio do WhatsApp: o envio
// continua manual, devagar, e para ao primeiro aviso.
const DISPARO_VARIANTES = {
  missoes: [
    'Oi! Faltou funcionário? Pelo CuidaGo você pede um profissional freelancer pra função, dia e horário que precisar, paga pelo app, ele aceita pelo celular e vai trabalhar na sua empresa — sem vínculo empregatício, salvando sua escala 5x2. Menor taxa do aplicativo: 12%. Cadastre sua empresa aqui: https://cuidagoapp.com.br/missoes-empresas',
    'Olá! A escala 5x2 apertou aí? No CuidaGo sua empresa pede um profissional freelancer para o dia e horário que precisar: você paga pelo app, ele aceita pelo celular e chega pra trabalhar, sem vínculo empregatício. Menor taxa do aplicativo: 12%. Veja como funciona: https://cuidagoapp.com.br/missoes-empresas',
    'Oi, tudo bem? Quando falta gente na equipe, pelo CuidaGo você chama um freelancer pra função que precisar, no dia certo. O pagamento é feito pelo app antes, o profissional aceita pelo celular e vai direto trabalhar — sem vínculo e sem bagunçar a escala 5x2. Taxa de só 12%. Cadastre aqui: https://cuidagoapp.com.br/missoes-empresas',
    'Olá! Precisando cobrir folga, falta ou pico de movimento? Pelo CuidaGo você pede um profissional freelancer, escolhe função, dia e horário, paga pelo aplicativo e ele aceita pelo celular. Sem vínculo empregatício e salvando sua escala 5x2. Menor taxa: 12%. https://cuidagoapp.com.br/missoes-empresas',
    'Oi! Sua empresa já conhece o CuidaGo? É um app pra pedir profissional freelancer quando a equipe não dá conta: você define a função e o horário, paga pelo app, ele aceita pelo celular e vai trabalhar. Sem vínculo, ajudando na escala 5x2, com taxa de 12%. Cadastre sua empresa: https://cuidagoapp.com.br/missoes-empresas',
    'Olá, tudo bem? Faltou funcionário de última hora? No CuidaGo você solicita um freelancer pra função, dia e horário que precisar. Paga pelo app, o profissional aceita pelo celular e comparece pra trabalhar — sem vínculo empregatício e sem estourar a escala 5x2. Menor taxa do aplicativo: 12%. https://cuidagoapp.com.br/missoes-empresas',
  ],
  delivery: [
    'Oi! Sua loja já vende pelo CuidaGo? Somos um aplicativo voltado pra área do idoso e da família, e já tem muita demanda de remédio, mercado e padaria em casa. Cadastre sua farmácia, supermercado ou padaria na nossa aba de vendas/delivery: você vende pelo app, o cliente paga antes pelo aplicativo e o motoboy entrega. Cadastre sua loja aqui: https://cuidagoapp.com.br/sou-loja-delivery',
    'Olá! O CuidaGo é um app voltado pra idosos e famílias, com procura por remédio, mercado e padaria entregues em casa. Sua loja pode vender pela nossa aba de delivery: o cliente paga antes pelo app e o motoboy faz a entrega. Cadastre aqui: https://cuidagoapp.com.br/sou-loja-delivery',
    'Oi, tudo bem? Já pensou em vender pra famílias que cuidam de idosos em casa? No CuidaGo sua farmácia, supermercado ou padaria entra na aba de vendas/delivery, o cliente paga antes pelo aplicativo e a entrega vai de motoboy. Veja como cadastrar: https://cuidagoapp.com.br/sou-loja-delivery',
    'Olá! Tem muita família pedindo remédio, compras e pão em casa pelo CuidaGo, nosso app da área do idoso. Cadastre sua loja na aba de delivery: você vende pelo app, recebe com o cliente pagando antes e o motoboy entrega. https://cuidagoapp.com.br/sou-loja-delivery',
    'Oi! Sua loja já está no CuidaGo? Somos um aplicativo para idosos e famílias e abrimos a aba de vendas/delivery para farmácia, supermercado e padaria. O cliente paga antes pelo app e o motoboy entrega na casa dele. Cadastre sua loja: https://cuidagoapp.com.br/sou-loja-delivery',
    'Olá, tudo bem? No CuidaGo, famílias que cuidam de idosos pedem remédio, mercado e padaria em casa. Sua loja pode atender essa demanda pela nossa aba de delivery, com o cliente pagando antes pelo aplicativo e entrega de motoboy. Cadastre aqui: https://cuidagoapp.com.br/sou-loja-delivery',
  ],
};
function ensureDisparoRotation(dc) {
  if (!dc || typeof dc !== 'object') return dc;
  if (!dc.messageVariants || typeof dc.messageVariants !== 'object') dc.messageVariants = {};
  if (!dc.rotation || typeof dc.rotation !== 'object') dc.rotation = {};
  const contacts = Array.isArray(dc.contacts) ? dc.contacts.filter(c => c && !c.deletedAt) : [];
  for (const campaign of ['missoes', 'delivery']) {
    let variants = dc.messageVariants[campaign];
    if (!Array.isArray(variants) || variants.length < 2) {
      variants = DISPARO_VARIANTES[campaign].slice();
      // Preserva o texto que o Bruno já usa/edita como variante atual (1ª).
      const current = campaign === 'delivery' ? dc.deliveryMessage : dc.message;
      if (current && String(current).trim() && !variants.includes(String(current).trim())) variants[0] = String(current).trim();
      dc.messageVariants[campaign] = variants;
    }
    let rot = dc.rotation[campaign];
    if (!rot || typeof rot !== 'object' || !Number.isFinite(rot.confirmedTotal)) {
      const field = campaign === 'delivery' ? 'deliverySentAt' : 'sentAt';
      const confirmedTotal = contacts.filter(c => c[field]).length;
      rot = { confirmedTotal, inBlock: confirmedTotal % 10, variantIndex: 0 };
      dc.rotation[campaign] = rot;
    }
    rot.variantIndex = ((Number(rot.variantIndex) || 0) % variants.length + variants.length) % variants.length;
    rot.inBlock = Math.min(9, Math.max(0, Number(rot.inBlock) || 0));
    rot.confirmedTotal = Math.max(0, Number(rot.confirmedTotal) || 0);
  }
  dc.message = dc.messageVariants.missoes[dc.rotation.missoes.variantIndex];
  dc.deliveryMessage = dc.messageVariants.delivery[dc.rotation.delivery.variantIndex];
  return dc;
}
function disparoRotationState(dc) {
  ensureDisparoRotation(dc);
  const out = {};
  for (const campaign of ['missoes', 'delivery']) {
    const rot = dc.rotation[campaign];
    const total = dc.messageVariants[campaign].length;
    out[campaign] = { confirmedTotal: rot.confirmedTotal, inBlock: rot.inBlock,
      remainingToRotate: 10 - rot.inBlock, variantIndex: rot.variantIndex,
      variantNumber: rot.variantIndex + 1, variantCount: total,
      nextVariantNumber: ((rot.variantIndex + 1) % total) + 1, rotateEvery: 10 };
  }
  return out;
}
function loadDisparoComerciosSeed() {
  try {
    const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'disparo-comercios-seed.json'), 'utf8'));
    return { version: seed.version || 'space-2026-12-31-v1', importedFrom: seed.importedFrom || 'Space chamar-comercios-whatsapp',
      message: seed.message || '', deliveryMessage: seed.deliveryMessage || '',
      contacts: Array.isArray(seed.contacts) ? seed.contacts : [], deletedPhones: [], messageVariants: null, rotation: null };
  } catch (e) { console.error('Disparo Comércios seed:', e.message);
    return { version: 'vazio', importedFrom: '', message: '', deliveryMessage: '', contacts: [], deletedPhones: [], messageVariants: null, rotation: null }; }
}
// Bruno 2026-12-17: lead excluído no Radar NÃO volta ao buscar de novo,
// nem em migração/seed de rodada futura. Exclusão permanente: guardamos
// as chaves de identidade (id, telefone, e-mail, Instagram, Threads,
// nome e link do post) em managerLeadsDeleted e toda inserção automática
// confere essa lista antes de entrar.
function leadIdentityKeys(lead) {
  const l = lead || {};
  const keys = [];
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  if (l.id) keys.push('id:' + norm(l.id));
  let digits = String(l.phone || '').replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2);
  if (digits) keys.push('phone:' + digits);
  if (norm(l.email)) keys.push('email:' + norm(l.email));
  if (norm(l.instagram).replace(/^@/, '')) keys.push('instagram:' + norm(l.instagram).replace(/^@/, ''));
  if (norm(l.threads).replace(/^@/, '')) keys.push('threads:' + norm(l.threads).replace(/^@/, ''));
  if (norm(l.name)) keys.push('name:' + norm(l.name) + '|' + norm(l.city) + '|' + norm(l.neighborhood));
  if (norm(l.sourceUrl)) keys.push('source:' + norm(l.sourceUrl));
  return keys;
}
function isDeletedLead(deletedKeys, lead) {
  if (!Array.isArray(deletedKeys) || !deletedKeys.length) return false;
  const set = new Set(deletedKeys);
  return leadIdentityKeys(lead).some(k => set.has(k));
}
function seedData() {
  return {
    users: [],
    orders: [],
    materiais: [],
    contribuicoes: [],
    materiaisLinks: {},
    messages: [],
    walletEntries: [],
    settings: {
      home: {
        independente: { day12: 195, night12: 215, h24: 395 },
        semi: { day12: 225, night12: 245, h24: 455 },
        dependente: { day12: 265, night12: 295, h24: 535 },
      },
      hospital: { day12: 195, night12: 215, h24: 365 },
      caregiverPct: 75, // cuidador recebe 75%, casa 25% (Bruno 2026-12-23)
      cleaningPct: 78, // faxina separada: faxineiro 78%, casa 22% (nao muda com cuidador)
      caregiverCommission25V1: true,
      meiCeiling: 81000, // teto MEI anual editavel na Gestora (contador confirma)
      cleaning: { small: 200, medium: 250, large: 320 }, // faxina Bruno 2026-12-19
      priceTableVersion: 'bruno-2026-12-15-v1',
      cancelFeePct: 20, // taxa de atendimento: cliente cancela antes do cuidador chegar
      primePrice: 9.90, // Bruno 2026-12-19: Prime opcional a R$ 9,90/mes
      primeTrialDays: 5,
      primePriceVersion: 'bruno-2026-12-19-prime-990',
      loyalty: { enabled: false, activatedByManager: false, everyN: 10, voucherValidityDays: 90 }, // promocao automatica DESLIGADA ate a Gestora ativar
      referral: { enabled: false, activatedByManager: false, discountPct: 10, discountAmount: 0, creditAmount: 30 },
      insurance: { enabled: false, text: '' },
      // Preco dinamico DESLIGADO ate a Gestora ativar (Bruno 2026-12-14).
      dynamicPricing: { enabled: false, activatedByManager: false, weekendPct: 10, nightPct: 10, holidayPct: 20, demandPct: 15, demandThreshold: 3, maxPct: 30 },
      // Tabela Bruno 2026-12-15: feriado +30% em qualquer plantao;
      // 24 e 25/12 e 31/12 e 01/01 +50% (substitui, nao soma). Editavel na Gestora.
      holidayPricing: { enabled: true, activatedByManager: true, holidayPct: 30, specialPct: 50,
        specialDates: ['12-24','12-25','12-31','01-01'], extraHolidayDates: [], excludedHolidayDates: [],
        cleaningSpecialPct: 30, cleaningSpecialDates: ['12-24','12-25','12-31','01-01'] },
      // Juros do parcelamento: cliente paga (Bruno 2026-12-15), taxa editavel.
      cardInstallments: { monthlyRatePct: 2.99, maxInstallments: 12 },
      // 11/14/23/25 (Bruno 2026-12-14): configuracoes da Gestora, seguras.
      nearbyCaregivers: { radiusKm: 10 },
      geofence: { radiusM: 300, minMinutes: 3 },
      // Lojinha PROPRIA da Prepara Tec (Bruno 2026-12-14): sem parceiro,
      // sem comissao. Nasce vazia/desativada ate ele cadastrar produtos.
      shop: { enabled: true, activatedByManager: true,
        pickupAddress: 'Prepara Téc — Av. José Faria da Rocha, 6202, Sala 7, Eldorado, Contagem/MG',
        pickupEnabled: true, deliveryEnabled: true,
        deliveryFee: 10, deliveryPerKm: 1, freeAbove: 150,
        pickupLat: null, pickupLng: null, catalogVersion: 'bruno-2026-12-19-loja-em-branco' },
      ads: { schoolEnabled: true, schoolTitle: 'Cursos Prepara Téc',
        schoolDescription: 'Cuidador de idosos, home care, auxiliar de farmácia e ciências mortuárias em Contagem.' },
      rental: { commissionPct: 15 }, // locacao: gross-up sobre o liquido do locador (Bruno 2026-12-23)
      // Missoes Empresas 5x2 (supermercado/padaria, Bruno 2026-12-30):
      // empresa define o valor ABERTO da missao e paga antes; comissao
      // padrao 15% sobre o valor (Bruno 2026-12-30: um pouco menor p/
      // competir — abaixo dos 20% iniciais da Workana; Mission/Anthor nao
      // publicam taxa; GetNinjas cobra moedas sem comissao), editavel na
      // Gestora (aba Missoes). Ex.: R$100 -> trabalhador R$85, CuidaGo
      // R$15 antes da taxa do Asaas. Snapshot travado na missao.
      missions: { commissionPct: 12, commission12V1: true, minAmounts: { '6': 70, '8': 100, '10': 120, '12': 150 }, fixedFloorsV1: true },
      delivery: { storeCommissionPct: 15, commissionOwnDeliveryPct: 15, commissionMotoPct: 15,
        errandPlatformPct: 20, baseFee: 2, perKm: 1.1, perMinute: 0.15, avgSpeedKmh: 30, minFee: 6, acceptRadiusKm: 25, carBaseFee: 3, carPerKm: 1.6, carPerMinute: 0.25, carMinFee: 8, carPlatformPct: 20, carPricingUber99V1: true, transportCommission20V1: true, storeNetPriceV1: true, storeFixedPriceV1: true, storeFixedPrice15V2: true },
    },
    ads: [], // anuncios sao gerados dos produtos proprios + escola opcional
    alerts: [],
    sessions: [], // {token, userId, createdAt}
    resetCodes: {}, // email -> {code, expiresAt} (nunca para a Gestora)
    googleAuth: { states: {}, exchanges: {} }, // OAuth Google persistido (sobrevive deploy)
    managerRecoveryUsed: [], // impressões scrypt de códigos de recuperação já usados
    checklists: {}, // userId -> [{id, text, done}]
    primeEntries: [], // {id,userId,category,data,createdAt}
    sosAlerts: [], // {id,orderId,familyId,caregiverId,type,description,elderName,createdAt,seenAt}
    pushSubs: [], // {id,userId,subscription:{endpoint,keys},createdAt,ua}
    // DISTRIBUI rede de display push propria (Bruno 2026-12-27): base
    // opt-in publica /alertas. So recebe quem permitiu notificacao e
    // cujo tema+regiao batem. Sem lista comprada, sem estranho.
    distribuiPushSubs: [], // {id,subscription,themes,region,origin,consentedAt,ua,active,lastSentAt,test}
    distribuiCampaigns: [], // {id,theme,region,title,body,url,sent,failed,skipped,receivedHashes,clickHashes,ignoreHashes,createdAt,createdBy,testOnly}
    coupons: [], vouchers: [], bonusRules: [], recurrences: [], orderShares: [], supportTickets: [], withdrawRequests: [],
    tips: [], shopProducts: [], shopOrders: [], waitlist: [],
    pharmacies: [], pharmacyProducts: [], deliveryOrders: [],
    rentalItems: [], rentalOrders: [], rentalContracts: [], // locacao + contratos adaptados (Bruno 2026-12-23)
    missions: [], // Missoes Empresas 5x2: {id,companyId,profession,date,startTime,endTime,address,amount,commissionPct,commissionAmount,workerAmount,status,paymentMethod,payment,workerId,...}
    managerNotifications: [], // cadastros e avisos internos da Gestora
    managerLeads: loadFamilyLeadSeed(), // Radar Gestora: só famílias precisando de cuidador (contatos públicos)
    managerLeadsSeedV1: true,
    managerLeadsDeleted: [],
    disparoComercios: loadDisparoComerciosSeed(),
    disparoComerciosImportV1: true,
    // Buscador de Clientes (Bruno 2026-12-23): gestao de pacotes e
    // assinantes DENTRO da Gestora. Preco nasce vazio (null = a definir
    // pela Gestora na aba) — nenhum valor inventado.
    buscadorPackages: [
      { id:'busc-pac-essencial', name:'Essencial', price:null, period:'mês', active:true,
        description:'Para quem quer começar a achar cliente sem tráfego pago.',
        features:'1 nicho · 1 cidade · cartões de quem já precisa do serviço · mensagem pronta para abordar' },
      { id:'busc-pac-profissional', name:'Profissional', price:null, period:'mês', active:true,
        description:'Para quem atende mais de um serviço ou mais de uma cidade.',
        features:'Vários nichos · várias cidades · busca por bairro e urgência · mensagem pronta para abordar' },
      { id:'busc-pac-turbo', name:'Turbo', price:null, period:'mês', active:true,
        description:'Para quem precisa de cliente urgente toda semana.',
        features:'Tudo do Profissional · prioridade nos pedidos urgentes · acompanhamento de perto' },
    ],
    buscadorSubscribers: [], // {id,name,phone,email,niche,city,packageId,packageName,status,startsAt,expiresAt,notes,createdAt,updatedAt}
    // Mega Aulao Gratuito Auxiliar de Necropsia (Bruno 2026-12-23): pagina
    // publica separada /mega-aulao-necropsia, cadastros SO na Gestora.
    megaAulao: { config: { open: true, date: '2027-01-19', note: '',
        groupLink: 'https://chat.whatsapp.com/H9j68DocMnUBmpekWtzWIy',
        times: [ { id: '18h', label: '18h', capacity: 24 }, { id: '19h', label: '19h', capacity: 23 }, { id: '20h', label: '20h', capacity: 23 } ] },
      registrations: [] },
    visitCounter: { startedAt: null, total: 0, byDay: {}, byOrigin: {}, byPage: {}, byRolePage: {}, rolePageStartedAt: null }, // contador real de visitas (Bruno 2026-12-22), sem numero inventado
    vapid: null, // {publicKey,privateKey} gerado 1x e persistido
    seq: 1,
  };
}

function defaultShopProducts() {
  const base = Date.now();
  const rows = [
    ['fralda-g','Fralda geriátrica','G — pacote com 30',59.90,69.90,20,'grande',3,'🧷','Higiene','Promoção da lojinha'],
    ['fralda-m','Fralda geriátrica','M — pacote com 30',54.90,64.90,20,'grande',3,'🧷','Higiene','Promoção da lojinha'],
    ['lenco-umedecido','Lenço umedecido para adulto','Pacote com 80 unidades',19.90,24.90,50,'pequeno',0.6,'🧻','Higiene','Leve junto'],
    ['protetor-colchao','Protetor de colchão impermeável','Casal',79.90,null,10,'pequeno',1,'🛏️','Conforto',''],
    ['cadeira-banho','Cadeira de banho dobrável','Com apoio para os pés',289.90,329.90,5,'grande',8,'🪑','Mobilidade','Produto em destaque'],
    ['andador','Andador articulado','Altura regulável',249.90,null,5,'grande',4,'🦯','Mobilidade',''],
    ['bengala','Bengala regulável','Ponta de borracha antiderrapante',69.90,null,10,'pequeno',0.5,'🦯','Mobilidade',''],
    ['termometro','Termômetro digital','Ponta flexível',24.90,null,30,'pequeno',0.1,'🌡️','Saúde em casa',''],
    ['pressao','Aparelho de pressão digital','De braço, com braçadeira',149.90,179.90,10,'pequeno',0.8,'🩺','Saúde em casa','Promoção da lojinha'],
    ['oximetro','Oxímetro de dedo','Mede saturação e pulso',89.90,null,10,'pequeno',0.2,'🫁','Saúde em casa',''],
    ['luvas','Luvas descartáveis','Caixa com 100 unidades',34.90,null,30,'pequeno',0.5,'🧤','Higiene',''],
    ['alcool','Álcool 70%','500 ml',12.90,null,40,'pequeno',0.5,'🧴','Higiene',''],
    ['pomada','Pomada para prevenção de assaduras','90 g',29.90,null,25,'pequeno',0.2,'🧴','Pele',''],
    ['copo','Copo com canudo e alças','Facilita beber sem derramar',24.90,null,20,'pequeno',0.3,'🥤','Alimentação',''],
    ['barra-apoio','Barra de apoio para banheiro','40 cm',59.90,null,12,'pequeno',0.8,'🛁','Segurança',''],
    ['almofada','Almofada antiescaras','Para cadeira ou cama',99.90,119.90,8,'pequeno',1,'💺','Conforto','Promoção da lojinha'],
    ['meia-compressao','Meia de compressão','Par — consulte o tamanho',49.90,null,15,'pequeno',0.2,'🧦','Saúde em casa',''],
    ['kit-higiene-bucal','Kit de higiene bucal','Escova macia e itens de cuidado',19.90,null,30,'pequeno',0.3,'🪥','Higiene',''],
  ];
  return rows.map((r,i)=>({ id:'prod-cuidago-'+r[0], slug:r[0], name:r[1], size:r[2], price:r[3],
    compareAtPrice:r[4], stock:r[5], packageSize:r[6], weightKg:r[7], icon:r[8], category:r[9],
    promoLabel:r[10], description:'Produto próprio da lojinha Prepara Téc para o cuidado do idoso em casa ou no hospital.',
    photo:null, active:true, featured:i<6 || !!r[10], adEnabled:true,
    createdAt:base+i*1000, updatedAt:base+i*1000 }));
}
let db = null;
let writeQueue = Promise.resolve();
let saveQueued = false;
let pgPool = null;

function normalizeDb(parsed) {
  const out = parsed && typeof parsed === 'object' ? parsed : {};
  // Backfill any missing top-level keys (forward-compat).
  const seed = seedData();
  for (const k of Object.keys(seed)) if (out[k] === undefined) out[k] = seed[k];
  // Migrate old single-price settings to day/night/24h approved values.
  const mig = (obj, def) => { if (!obj) return def; if (obj.day12 == null) obj.day12 = obj.h12 != null ? obj.h12 : def.day12; if (obj.night12 == null) obj.night12 = def.night12; if (obj.h24 == null) obj.h24 = def.h24; delete obj.h12; return obj; };
  out.settings = out.settings || seed.settings;
  out.settings.home = out.settings.home || {};
  for (const lvl of ['independente','semi','dependente']) out.settings.home[lvl] = mig(out.settings.home[lvl], seed.settings.home[lvl]);
  out.settings.hospital = mig(out.settings.hospital, seed.settings.hospital);
  if (typeof out.settings.cancelFeePct !== 'number') out.settings.cancelFeePct = 20;
  out.settings.loyalty = { enabled: false, activatedByManager: false, everyN: 10, voucherValidityDays: 90, ...(out.settings.loyalty || {}) };
  out.settings.referral = { enabled: false, activatedByManager: false, discountPct: 10, discountAmount: 0, creditAmount: 30, ...(out.settings.referral || {}) };
  // Promocao automatica NUNCA entra sozinha (ordem do Bruno 2026-12-14):
  // config antiga salva com enabled:true, sem ativacao explicita pelo botao
  // da Gestora, e forcada para DESLIGADA.
  if (out.settings.loyalty.activatedByManager !== true) out.settings.loyalty.enabled = false;
  if (out.settings.referral.activatedByManager !== true) out.settings.referral.enabled = false;
  out.settings.insurance = { enabled: false, text: '', ...(out.settings.insurance || {}) };
  out.settings.dynamicPricing = { enabled: false, activatedByManager: false, weekendPct: 10, nightPct: 10, holidayPct: 20, demandPct: 15, demandThreshold: 3, maxPct: 30, ...(out.settings.dynamicPricing || {}) };
  if (out.settings.dynamicPricing.activatedByManager !== true) out.settings.dynamicPricing.enabled = false;
  out.settings.holidayPricing = { enabled: true, activatedByManager: true, holidayPct: 30, specialPct: 50,
    specialDates: ['12-24','12-25','12-31','01-01'], extraHolidayDates: [], excludedHolidayDates: [],
    cleaningSpecialPct: 30, cleaningSpecialDates: ['12-24','12-25','12-31','01-01'],
    ...(out.settings.holidayPricing || {}) };
  // Bruno 2026-12-18: Ano Novo e 31/12 e 01/01 (nao 30/12). Migracao
  // unica sobre a config ja salva em producao; depois a Gestora edita livre.
  if (out.settings.holidayPricing.datesVersion !== 'bruno-2026-12-18-ano-novo') {
    out.settings.holidayPricing = { ...out.settings.holidayPricing,
      enabled: true, activatedByManager: true, holidayPct: 30, specialPct: 50,
      specialDates: ['12-24','12-25','12-31','01-01'],
      cleaningSpecialPct: out.settings.holidayPricing.cleaningSpecialPct != null ? out.settings.holidayPricing.cleaningSpecialPct : 30,
      cleaningSpecialDates: out.settings.holidayPricing.cleaningSpecialDates || ['12-24','12-25','12-31','01-01'],
      datesVersion: 'bruno-2026-12-18-ano-novo' };
  }
  // Bruno 2026-12-24: faxina +30% tambem em 31/12 e 01/01. Migracao
  // unica sobre a config salva em producao (que so tinha 24 e 25/12);
  // preserva outras datas que a Gestora tenha posto e depois ela edita livre.
  if (out.settings.holidayPricing.cleaningAnoNovoV1 !== true) {
    const prevDates = Array.isArray(out.settings.holidayPricing.cleaningSpecialDates)
      ? out.settings.holidayPricing.cleaningSpecialDates.map(x => String(x).trim()).filter(Boolean) : [];
    out.settings.holidayPricing = { ...out.settings.holidayPricing,
      cleaningSpecialPct: 30,
      cleaningSpecialDates: [...new Set([...prevDates, '12-24', '12-25', '12-31', '01-01'])],
      cleaningAnoNovoV1: true };
  }
  // Migracao unica da tabela aprovada pelo Bruno em 2026-12-15. Depois
  // disso, preco/percentual que a Gestora salvar continua valendo.
  if (out.settings.priceTableVersion !== 'bruno-2026-12-15-v1') {
    out.settings.home = {
      independente: { day12: 195, night12: 215, h24: 395 },
      semi: { day12: 225, night12: 245, h24: 455 },
      dependente: { day12: 265, night12: 295, h24: 535 },
    };
    out.settings.hospital = { day12: 195, night12: 215, h24: 365 };
    out.settings.caregiverPct = 78;
    out.settings.holidayPricing = { enabled: true, activatedByManager: true, holidayPct: 30, specialPct: 50,
      specialDates: ['12-24','12-25','12-31','01-01'], extraHolidayDates: [], excludedHolidayDates: [],
      cleaningSpecialPct: 30, cleaningSpecialDates: ['12-24','12-25','12-31','01-01'], datesVersion: 'bruno-2026-12-18-ano-novo' };
    out.settings.priceTableVersion = 'bruno-2026-12-15-v1';
  }
  out.settings.cleaning = { small: 200, medium: 250, large: 320, ...(out.settings.cleaning || {}) };
  // Bruno 2026-12-23: comissao da casa no CUIDADOR sobe p/ 25% (cuidador
  // 75%); faxina continua 22% (faxineiro 78%). Antes os dois dividiam o
  // mesmo campo caregiverPct: separa uma vez, preservando na faxina o
  // percentual que valia, e depois a Gestora edita cada um livre.
  // Pedidos ja criados/pagos nao mudam: guardam snapshot da taxa da epoca.
  if (out.settings.caregiverCommission25V1 !== true) {
    const prevPct = (typeof out.settings.caregiverPct === 'number' && out.settings.caregiverPct >= 1 && out.settings.caregiverPct <= 99)
      ? out.settings.caregiverPct : 78;
    if (typeof out.settings.cleaningPct !== 'number') out.settings.cleaningPct = prevPct;
    out.settings.caregiverPct = 75;
    out.settings.caregiverCommission25V1 = true;
  }
  if (typeof out.settings.cleaningPct !== 'number' || !(out.settings.cleaningPct >= 1 && out.settings.cleaningPct <= 99)) out.settings.cleaningPct = 78;
  if (typeof out.settings.caregiverPct !== 'number' || !(out.settings.caregiverPct >= 1 && out.settings.caregiverPct <= 99)) out.settings.caregiverPct = 75;
  if (typeof out.settings.meiCeiling !== 'number' || !(out.settings.meiCeiling > 0)) out.settings.meiCeiling = 81000;
  out.settings.rental = { commissionPct: 15, ...(out.settings.rental || {}) };
  out.settings.missions = { commissionPct: 12, minAmounts: { '6': 70, '8': 100, '10': 120, '12': 150 }, ...(out.settings.missions || {}) };
  if (!out.settings.missions.fixedFloorsV1) { out.settings.missions.minAmounts = { '6': 70, '8': 100, '10': 120, '12': 150 }; out.settings.missions.fixedFloorsV1 = true; delete out.settings.missions.minWorkerHourly; }
  if (!out.settings.missions.commission12V1) { out.settings.missions.commissionPct = 12; out.settings.missions.commission12V1 = true; }
  if (typeof out.settings.missions.commissionPct !== 'number' || !(out.settings.missions.commissionPct >= 0 && out.settings.missions.commissionPct <= 90)) out.settings.missions.commissionPct = 12;
  if (!Array.isArray(out.missions)) out.missions = [];
  if (!Array.isArray(out.rentalItems)) out.rentalItems = [];
  if (!Array.isArray(out.rentalOrders)) out.rentalOrders = [];
  // Bruno 2026-12-19: Prime a R$ 9,90/mes (oportunidade, preco em conta),
  // 5 dias gratis, opcional. Migra uma vez; depois a Gestora edita livre.
  if (out.settings.primePriceVersion !== 'bruno-2026-12-19-prime-990') {
    out.settings.primePrice = 9.90;
    out.settings.primeTrialDays = 5;
    out.settings.primePriceVersion = 'bruno-2026-12-19-prime-990';
  }
  if (typeof out.settings.primePrice !== 'number' || !(out.settings.primePrice > 0)) out.settings.primePrice = 9.90;
  if (typeof out.settings.primeTrialDays !== 'number') out.settings.primeTrialDays = 5;
  out.settings.cardInstallments = { monthlyRatePct: 2.99, maxInstallments: 12, ...(out.settings.cardInstallments || {}) };
  out.settings.nearbyCaregivers = { radiusKm: 10, ...(out.settings.nearbyCaregivers || {}) };
  out.settings.geofence = { radiusM: 300, minMinutes: 3, ...(out.settings.geofence || {}) };
  out.settings.shop = { enabled: false, activatedByManager: false,
    pickupAddress: 'Prepara Téc — Av. José Faria da Rocha, 6202, Sala 7, Eldorado, Contagem/MG',
    pickupEnabled: true, deliveryEnabled: true,
    deliveryFee: 10, deliveryPerKm: 0, freeAbove: 150, pickupLat: null, pickupLng: null,
    ...(out.settings.shop || {}) };
  out.settings.ads = { schoolEnabled: true, schoolTitle: 'Cursos Prepara Téc',
    schoolDescription: 'Cuidador de idosos, home care, auxiliar de farmácia e ciências mortuárias em Contagem.',
    ...(out.settings.ads || {}) };
  // Bruno 2026-12-15: anuncio so de produto proprio em promocao e, se quiser,
  // da escola. Farmacia/supermercado/outra empresa nao entra no rodizio.
  out.ads = (Array.isArray(out.ads) ? out.ads : []).filter(ad => ad && ad.type === 'school');
  out.settings.delivery = { storeCommissionPct: 15, commissionOwnDeliveryPct: 15, commissionMotoPct: 15, errandPlatformPct: 20, baseFee: 2, perKm: 1.1, perMinute: 0.15, avgSpeedKmh: 30, minFee: 6, acceptRadiusKm: 25, carBaseFee: 3, carPerKm: 1.6, carPerMinute: 0.25, carMinFee: 8, carPlatformPct: 20, ...(out.settings.delivery || {}) };
  // Preco do carro na faixa Uber/99Pop (Bruno 2026-12-14): migra o padrao
  // antigo (min R$10, R$1,80/km) uma unica vez; depois vale o que a Gestora
  // salvar em Financas. Nao ativa nenhuma promocao.
  if (out.settings.delivery.carPricingUber99V1 !== true) {
    Object.assign(out.settings.delivery, { carBaseFee: 3, carPerKm: 1.6, carPerMinute: 0.25, carMinFee: 8, carPlatformPct: 20, carPricingUber99V1: true });
  }
  // Bruno 2026-12-15: comissao inicial do transporte/entrega = 20% CuidaGo
  // e 80% motorista/motoboy. Migra uma vez; depois a Gestora pode editar.
  if (out.settings.delivery.transportCommission20V1 !== true) {
    Object.assign(out.settings.delivery, { errandPlatformPct: 20, carPlatformPct: 20, transportCommission20V1: true });
  }
  // Bruno 2026-12-16: preco do produto da loja parceira e FIXO, nao muda
  // conforme quem entrega. Taxa fixa de 15% embutida sobre o liquido
  // desejado (100 -> 117,65 sempre; loja 100, CuidaGo 17,65). Migra uma
  // vez da regra anterior de 18% e sincroniza os campos antigos.
  if (out.settings.delivery.storeFixedPrice15V2 !== true) {
    Object.assign(out.settings.delivery, { storeCommissionPct: 15, commissionOwnDeliveryPct: 15, commissionMotoPct: 15, storeFixedPriceV1: true, storeFixedPrice15V2: true });
  }
  for (const k of ['coupons','vouchers','bonusRules','recurrences','orderShares','supportTickets','withdrawRequests','tips','shopProducts','shopOrders','waitlist','pharmacies','pharmacyProducts','deliveryOrders','managerNotifications','rentalItems','rentalOrders','rentalContracts']) if (!Array.isArray(out[k])) out[k] = [];
  // Migracao loja parceiro -> loja propria: produto antigo perde parceiro/
  // comissao/link e ganha estoque (0 = nao vende ate a Gestora ajustar).
  for (const pr of out.shopProducts) {
    delete pr.partner; delete pr.commissionPct; delete pr.link;
    if (typeof pr.stock !== 'number') pr.stock = 0;
    if (!pr.size) pr.size = '';
    if (!['pequeno','grande'].includes(pr.packageSize)) pr.packageSize = 'pequeno';
    if (typeof pr.weightKg !== 'number') pr.weightKg = 0;
    if (!pr.category) pr.category = 'Cuidado do idoso';
    if (!pr.icon) pr.icon = '🛒';
    if (pr.adEnabled == null) pr.adEnabled = true;
    if (pr.featured == null) pr.featured = !!pr.promoLabel;
  }
  // Bruno 2026-12-19: lojinha EM BRANCO para o cliente. Produtos de
  // exemplo/existentes saem da tela (desativados, sem anuncio) e ficam so
  // na Gestora. Nada aparece para o cliente ate Bruno cadastrar/ativar
  // com a foto original dele (shopProductVisible exige foto).
  if (out.settings.shop.catalogVersion !== 'bruno-2026-12-19-loja-em-branco') {
    for (const pr of out.shopProducts) { pr.active = false; pr.adEnabled = false; pr.featured = false; }
    out.settings.shop.enabled = true;
    out.settings.shop.activatedByManager = true;
    out.settings.shop.catalogVersion = 'bruno-2026-12-19-loja-em-branco';
  }
  for (const pr of out.pharmacyProducts) {
    if (!['pequeno','grande'].includes(pr.packageSize)) pr.packageSize = 'pequeno';
    if (typeof pr.weightKg !== 'number') pr.weightKg = 0;
    // Bruno 2026-12-15: a loja digita quanto quer RECEBER (liquido). Produto
    // antigo: o preco ja cadastrado vira o liquido desejado uma unica vez;
    // netPrice presente impede aplicar o acrescimo de novo a cada restart.
    const net = Number(pr.netPrice) > 0 ? Math.round(Number(pr.netPrice) * 100) / 100
      : Math.round((Number(pr.price) || 0) * 100) / 100;
    pr.netPrice = net;
    pr.price = net; // compatibilidade: price guarda a base liquida da loja
    pr.netPriceV1 = true;
  }
  out.settings.delivery.storeNetPriceV1 = true;
  delete out.shopEvents;
  // Radar de famílias (Bruno 2026-12-16): somente pessoas precisando de
  // cuidador de idosos em BH/Contagem/Betim. Seed uma vez a partir de
  // contatos públicos já encontrados; depois vale o estado salvo/Gestora.
  if (!Array.isArray(out.buscadorPackages)) out.buscadorPackages = seed.buscadorPackages;
  if (!Array.isArray(out.buscadorSubscribers)) out.buscadorSubscribers = [];
  // Mega Aulao: garante config/cadastros em banco antigo, sem apagar nada.
  if (!out.megaAulao || typeof out.megaAulao !== 'object') out.megaAulao = seed.megaAulao;
  out.megaAulao.config = { ...seed.megaAulao.config, ...(out.megaAulao.config || {}) };
  if (!Array.isArray(out.megaAulao.config.times) || !out.megaAulao.config.times.length) out.megaAulao.config.times = seed.megaAulao.config.times;
  if (!Array.isArray(out.megaAulao.registrations)) out.megaAulao.registrations = [];
  // Data decidida pelo Bruno (2026-12-23): terca-feira 19/01/2027 (folga do
  // plantao de dias pares; 21/01 ele tem aula). Grava UMA vez na config real
  // que a Gestora edita; depois vale o que Bruno trocar na Gestora.
  if (out.megaAulao.dateSet20270119 !== true) {
    if (!out.megaAulao.config.date) out.megaAulao.config.date = '2027-01-19';
    out.megaAulao.dateSet20270119 = true;
  }
  // Limpeza unica do cadastro de teste de producao (2026-12-23): remove so
  // o registro de teste identificado, para nao segurar vaga nem poluir a lista.
  if (out.megaAulao.testCleanup20261223 !== true) {
    out.megaAulao.registrations = out.megaAulao.registrations.filter(r => !(r && r.id === 'mega_412_651544b9' && r.name === 'TESTE MUSE APAGAR'));
    out.megaAulao.testCleanup20261223 = true;
  }
  if (out.megaAulao.testCleanup2_20261223 !== true) {
    out.megaAulao.registrations = out.megaAulao.registrations.filter(r => !(r && r.id === 'mega_413_c796fda8' && r.name === 'TESTE MUSE APAGAR'));
    out.megaAulao.testCleanup2_20261223 = true;
  }
  if (out.megaAulao.testCleanup3_20261223 !== true) {
    out.megaAulao.registrations = out.megaAulao.registrations.filter(r => !(r && r.id === 'mega_414_c61f91b7' && r.name === 'TESTE MUSE APAGAR'));
    out.megaAulao.testCleanup3_20261223 = true;
  }
  if (out.megaAulao.testCleanup4_20261223 !== true) {
    out.megaAulao.registrations = out.megaAulao.registrations.filter(r => !(r && r.id === 'mega_415_1a66dfdc' && r.name === 'TESTE MUSE APAGAR'));
    out.megaAulao.testCleanup4_20261223 = true;
  }
  // Bruno 2026-12-26: "reinicia as vagas, eu fiz uma pra testar". Remove
  // UMA vez os cadastros existentes ate o corte (o teste dele, 1 vaga nas
  // 18h, 69/70 restantes) para voltar a 70 vagas. Cadastro criado depois
  // do corte nunca e tocado por esta migracao.
  if (out.megaAulao.resetVagas20261226 !== true) {
    out.megaAulao.registrations = out.megaAulao.registrations.filter(r => r && (r.createdAt || 0) > 1798313659716);
    out.megaAulao.resetVagas20261226 = true;
  }
  if (!Array.isArray(out.managerLeads)) out.managerLeads = [];
  if (!Array.isArray(out.managerLeadsDeleted)) out.managerLeadsDeleted = [];
  // Disparo Comércios: importa uma vez a fila do Space (987 contatos com
  // marcações/mensagens de 2026-12-31); depois as marcações do servidor
  // mandam e o seed nunca sobrescreve o que a Gestora já chamou.
  if (out.disparoComerciosImportV1 !== true || !out.disparoComercios || !Array.isArray(out.disparoComercios.contacts) || !out.disparoComercios.contacts.length) {
    out.disparoComercios = loadDisparoComerciosSeed();
    out.disparoComerciosImportV1 = true;
  }
  if (!Array.isArray(out.disparoComercios.deletedPhones)) out.disparoComercios.deletedPhones = [];
  ensureDisparoRotation(out.disparoComercios);
  // Excluído pelo Bruno não volta: tira do Radar quem já está na lista
  // permanente de excluídos (id/telefone/e-mail/nome etc.).
  out.managerLeads = out.managerLeads.filter(lead => !isDeletedLead(out.managerLeadsDeleted, lead));
  if (out.managerLeadsSeedV1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed.json'), 'utf8'));
      const known = new Set(out.managerLeads.map(x => String(x.id || x.instagram || x.phone || x.name).toLowerCase()));
      for (const lead of seedLeads) {
        const key = String(lead.id || lead.instagram || lead.phone || lead.name).toLowerCase();
        if (!known.has(key) && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar famílias seed:', e.message); }
    out.managerLeadsSeedV1 = true;
  }
  // Bruno chamou 5 famílias do Radar no Instagram em 16/12/2026
  // (Lucianna, Christianne, Washington, Rosa Maria e Maria Eugênia).
  // Marcar como enviado UMA vez para o card ficar verde e ele não repetir.
  if (out.managerLeadsSentBruno20261216V1 !== true) {
    const sentIds = new Set(['lead-lucianna','lead-christianne','lead-washington','lead-rosa','lead-maria-eugenia']);
    for (const lead of out.managerLeads) {
      if (sentIds.has(lead.id) && ['aguardando_aprovacao','confirmar','aprovado'].includes(lead.status)) {
        lead.status = 'enviado';
        lead.sentAt = lead.sentAt || Date.now();
        lead.updatedAt = Date.now();
        const note = 'Bruno já chamou no Instagram em 16/12/2026 — não mandar de novo.';
        if (!String(lead.notes || '').includes(note)) lead.notes = [lead.notes, note].filter(Boolean).join(' ');
      }
    }
    out.managerLeadsSentBruno20261216V1 = true;
  }
  // Bruno pediu remover Maria do Serrano em 16/12/2026: o WhatsApp dela
  // aparece apenas para convidar, sem conta ativa. Remover uma vez do
  // estado já salvo e impedir retorno pelo seed.
  if (out.managerLeadsRemoveMariaSerrano20261216V1 !== true) {
    for (const k of ['id:lead-maria-serrano', 'phone:31995298407']) {
      if (!out.managerLeadsDeleted.includes(k)) out.managerLeadsDeleted.push(k);
    }
    out.managerLeads = out.managerLeads.filter(lead => {
      const digits = String(lead.phone || '').replace(/\D/g, '');
      return lead.id !== 'lead-maria-serrano' && digits !== '31995298407' && digits !== '5531995298407';
    });
    out.managerLeadsRemoveMariaSerrano20261216V1 = true;
  }
  // Bruno pediu em 17/12/2026 colocar no Radar os leads da prospecção
  // comercial. Entram só famílias com contato público acionável na
  // Gestora (WhatsApp/e-mail), sem duplicar quem já está ou já foi
  // chamado. Parceiros/empresas não entram no Radar de famílias.
  if (out.managerLeadsProspeccao20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-2026-12-17.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          (lead.email && x.email && String(x.email).toLowerCase() === lead.email.toLowerCase()) ||
          (lead.instagram && x.instagram && String(x.instagram).toLowerCase() === lead.instagram.toLowerCase()) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar prospecção 17/12 seed:', e.message); }
    out.managerLeadsProspeccao20261217V1 = true;
  }
  // Bruno pediu em 17/12/2026 ampliar a busca para bairros ricos de BH
  // (Pampulha, Barreiro, Sion, Savassi etc.) e Nova Lima. Entram as
  // famílias verificáveis novas, sem duplicar; nada auto-enviado.
  if (out.managerLeadsBairrosRicos20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-bairros-ricos-2026-12-17.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar bairros ricos 17/12 seed:', e.message); }
    out.managerLeadsBairrosRicos20261217V1 = true;
  }
  // Família verificável nova em 17/12/2026: Lucia Souza (Threads, BH),
  // pai em tratamento no Mater Dei. Sem telefone público; contato pelo
  // perfil no Threads, aguardando aprovação do Bruno, nada auto-enviado.
  if (out.managerLeadsThreadsLucia20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-threads-lucia-2026-12-17.json'), 'utf8'));
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.threads && x.threads && String(x.threads).toLowerCase() === String(lead.threads).toLowerCase()) ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar Threads Lucia 17/12 seed:', e.message); }
    out.managerLeadsThreadsLucia20261217V1 = true;
  }
  // Prospecção profunda 17/12/2026 (frente 1, Facebook): 3 famílias novas
  // verificáveis de BH com contato acionável — Rose Santos Godinho
  // (Independência/Barreiro, MORNO, Messenger), Caroline Fortuna
  // (Concórdia, FRIO, telefone público, confirmar família/intermediária) e
  // Isabela Ribeiro (Jardim América, FRIO, contato pelo post). Aguardando
  // aprovação do Bruno, nada auto-enviado, sem duplicar o Radar atual.
  if (out.managerLeadsProfunda20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-profunda-2026-12-17.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar prospecção profunda 17/12 seed:', e.message); }
    out.managerLeadsProfunda20261217V1 = true;
  }
  // Prospecção rodada 2 em 17/12/2026 (Bruno chamou todos do Radar e
  // pediu aprofundar): 3 famílias novas verificáveis de BH com contato
  // pelo post do Facebook — Helcio Jader (MORNO, fins de semana),
  // Ana Paula Lara (Paquetá, conhecida de busca anterior mas nunca no
  // Radar por falta de telefone) e Jana Andrade (Palmeiras, FRIO).
  // Aguardando aprovação do Bruno, nada auto-enviado, sem duplicar.
  if (out.managerLeadsRodada2_20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-rodada2-2026-12-17.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar prospecção rodada 2 17/12 seed:', e.message); }
    out.managerLeadsRodada2_20261217V1 = true;
  }
  // Bruno aprovou em 17/12/2026: pedidos quentes de plataforma
  // (Cronoshare/Jooble/OLX) viram cards próprios no Radar, com botão
  // grande direto para o pedido e texto pronto para colar lá dentro.
  // Família anônima: contato só libera dentro da plataforma.
  if (out.managerLeadsPlataformas20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-plataformas-2026-12-17.json'), 'utf8'));
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar plataformas 17/12 seed:', e.message); }
    out.managerLeadsPlataformas20261217V1 = true;
  }
  // Bruno pediu em 17/12/2026 novas buscas SEM site de pedido, só
  // WhatsApp/Instagram acionável: 2 contatos novos com WhatsApp
  // público (Mercia Luana/Saudade e Danielly Ribeiro/Fazenda da
  // Serra, ambas 'confirmar se é família'). Aguardando aprovação.
  if (out.managerLeadsWhatsInsta20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-whatsapp-instagram-2026-12-17.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar WhatsApp/Instagram 17/12 seed:', e.message); }
    out.managerLeadsWhatsInsta20261217V1 = true;
  }
  // Busca gratuita 17/12/2026 (so WhatsApp/Instagram, Facebook):
  // Adriana/Palmeiras e Joao Silva/BH, WhatsApp publico no post.
  if (out.managerLeadsGratuito20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-gratuito-2026-12-17.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar gratuito 17/12 seed:', e.message); }
    out.managerLeadsGratuito20261217V1 = true;
  }
  // Busca gratuita noite 17/12/2026: Daniela Fernandes/Ribeiro de
  // Abreu, post publico no Facebook, contato pelo post.
  if (out.managerLeadsNoite20261217V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-noite-2026-12-17.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar noite 17/12 seed:', e.message); }
    out.managerLeadsNoite20261217V1 = true;
  }
  // Bruno decidiu em 17/12/2026: Cronoshare tem que pagar, nao serve.
  // Remover cards de plataforma paga (Cronoshare/Jooble/GetNinjas) e OLX
  // (ele so quer contato gratuito por WhatsApp ou Instagram). Excluido
  // nao volta: chaves na lista permanente.
  if (out.managerLeadsRemovePlataformas20261217V1 !== true) {
    const platRe = /cronoshare|jooble|getninjas|olx/i;
    const removed = out.managerLeads.filter(lead =>
      platRe.test(String(lead.platform || '')) || platRe.test(String(lead.sourceUrl || '')) ||
      String(lead.id || '').startsWith('lead-plataforma-'));
    for (const lead of removed) {
      for (const k of leadIdentityKeys(lead)) {
        if (!out.managerLeadsDeleted.includes(k)) out.managerLeadsDeleted.push(k);
      }
    }
    // Tambem bloqueia os ids conhecidos mesmo se ja tiverem sido excluidos.
    for (const id of ['lead-plataforma-cronoshare-bh-20261216','lead-plataforma-cronoshare-contagem-20261216','lead-plataforma-jooble-bh-domicilio-20261215','lead-plataforma-cronoshare-betim-hospitalar-20261213','lead-plataforma-olx-caicaras-noturna']) {
      const k = 'id:' + id;
      if (!out.managerLeadsDeleted.includes(k)) out.managerLeadsDeleted.push(k);
    }
    out.managerLeads = out.managerLeads.filter(lead => !removed.includes(lead));
    out.managerLeadsRemovePlataformas20261217V1 = true;
  }
  // Bruno pediu em 19/12/2026 Radar tambem para faxina em casa.
  // Varredura gratuita 19/12: 1 verificavel (Leila Vieira/Contagem,
  // post publico Facebook). Excluido nao volta.
  if (out.managerLeadsFaxina20261219V1 !== true) {
    try {
      const seedLeads = JSON.parse(fs.readFileSync(path.join(__dirname, 'family-leads-seed-faxina-2026-12-19.json'), 'utf8'));
      const digits = v => String(v || '').replace(/\D/g, '');
      for (const lead of seedLeads) {
        const dup = out.managerLeads.some(x =>
          x.id === lead.id ||
          (lead.phone && digits(x.phone) && digits(x.phone) === digits(lead.phone)) ||
          (lead.sourceUrl && x.sourceUrl && String(x.sourceUrl) === String(lead.sourceUrl)) ||
          String(x.name || '').toLowerCase() === String(lead.name || '').toLowerCase());
        if (!dup && !isDeletedLead(out.managerLeadsDeleted, lead)) out.managerLeads.push(lead);
      }
    } catch (e) { console.error('Radar faxina 19/12 seed:', e.message); }
    out.managerLeadsFaxina20261219V1 = true;
  }
  // Zerar cartoes do Bruno (2026-12-15, pedido dele): o cartao antigo era
  // demonstracao e nao salvava de verdade. Limpa savedCard de todas as
  // contas do e-mail dele UMA vez, sem tocar pedidos, credito ou carteira.
  // O proximo pagamento com cartao novo salva o token e passa a ser um toque.
  out.settings.cardResetBruno20261215 = out.settings.cardResetBruno20261215 || {};
  if (out.settings.cardResetBruno20261215.done !== true) {
    for (const u of (out.users || [])) {
      if (u && String(u.email || '').toLowerCase() === 'bruno425310@gmail.com') {
        u.savedCard = null;
        u.cardResetAt = Date.now();
      }
    }
    out.settings.cardResetBruno20261215 = { done: true, at: Date.now() };
  }
  return out;
}

function loadDbFile() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    const needsLeadMigrationSave = parsed.managerLeadsSentBruno20261216V1 !== true || parsed.managerLeadsRemoveMariaSerrano20261216V1 !== true || parsed.managerLeadsProspeccao20261217V1 !== true || parsed.managerLeadsBairrosRicos20261217V1 !== true || parsed.managerLeadsThreadsLucia20261217V1 !== true || parsed.managerLeadsProfunda20261217V1 !== true || parsed.managerLeadsRodada2_20261217V1 !== true || parsed.managerLeadsPlataformas20261217V1 !== true || parsed.managerLeadsWhatsInsta20261217V1 !== true || parsed.managerLeadsRemovePlataformas20261217V1 !== true || parsed.managerLeadsGratuito20261217V1 !== true || parsed.managerLeadsFaxina20261219V1 !== true;
    db = normalizeDb(parsed);
    // Persiste migrações de abertura (ex.: Radar já enviado) na hora,
    // para não depender de um salvamento futuro.
    if (needsLeadMigrationSave) saveDbSync();
  } catch (e) {
    db = normalizeDb(seedData());
    saveDbSync();
  }
}

async function initDb() {
  if (!DATABASE_URL) { loadDbFile(); return 'arquivo local'; }
  const { Pool } = require('pg');
  const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL);
  pgPool = new Pool({
    connectionString: DATABASE_URL,
    max: 2,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    // Hosted Postgres (Neon/Supabase/Render) requires TLS.
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
  await pgPool.query(
    'CREATE TABLE IF NOT EXISTS cuidago_state (' +
    'id integer PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())'
  );
  const { rows } = await pgPool.query('SELECT data FROM cuidago_state WHERE id = 1');
  if (rows.length && rows[0].data) {
    const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
    const needsLeadMigrationSave = parsed.managerLeadsSentBruno20261216V1 !== true || parsed.managerLeadsRemoveMariaSerrano20261216V1 !== true || parsed.managerLeadsProspeccao20261217V1 !== true || parsed.managerLeadsBairrosRicos20261217V1 !== true || parsed.managerLeadsThreadsLucia20261217V1 !== true || parsed.managerLeadsProfunda20261217V1 !== true || parsed.managerLeadsRodada2_20261217V1 !== true || parsed.managerLeadsPlataformas20261217V1 !== true || parsed.managerLeadsWhatsInsta20261217V1 !== true || parsed.managerLeadsRemovePlataformas20261217V1 !== true || parsed.managerLeadsGratuito20261217V1 !== true || parsed.managerLeadsFaxina20261219V1 !== true;
    db = normalizeDb(parsed);
    if (needsLeadMigrationSave) await persistDb();
  } else {
    db = normalizeDb(seedData());
    await persistDb();
  }
  return 'Postgres (DATABASE_URL)';
}

function saveDbSync() {
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  const tmp = DATA_PATH + '.tmp.' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DATA_PATH);
}

async function persistDb() {
  if (!pgPool) { saveDbSync(); return; }
  const payload = JSON.stringify(db);
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await pgPool.query(
        'INSERT INTO cuidago_state (id, data, updated_at) VALUES (1, $1::jsonb, now()) ' +
        'ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()',
        [payload]
      );
      return;
    } catch (e) {
      lastErr = e;
      await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  // Never pretend a registration was saved when it was not.
  console.error('Falha ao salvar no Postgres:', lastErr && lastErr.message);
  throw lastErr;
}

// Serialized, coalesced async save: concurrent requests cannot interleave,
// and a burst of saves collapses into one write of the latest state.
function saveDb() {
  if (saveQueued) return writeQueue;
  saveQueued = true;
  writeQueue = writeQueue
    .catch(() => {})
    .then(async () => { saveQueued = false; await persistDb(); });
  return writeQueue;
}

function nextId(prefix) {
  return prefix + '_' + (db.seq++) + '_' + crypto.randomBytes(4).toString('hex');
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function hashPassword(password, salt) {
  return 'scrypt$' + crypto.scryptSync(String(password), String(salt), 32).toString('hex');
}
function verifyPassword(password, salt, stored) {
  if (!password || !stored) return false;
  try {
    if (String(stored).startsWith('scrypt$')) {
      const expected = Buffer.from(String(stored).slice(7), 'hex');
      const actual = crypto.scryptSync(String(password), String(salt), 32);
      return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    }
    const legacy = crypto.createHash('sha256').update(salt + ':' + password).digest('hex');
    return timingSafeEqualText(legacy, stored);
  } catch (e) { return false; }
}
const authAttempts = new Map();
const withdrawLocks = new Set();
const paymentLocks = new Set(); // trava anti clique simultaneo (cartao/estorno)
function authRateLimited(req, key, max = 10, windowMs = 15 * 60000, ipOnly = false) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(x=>x.trim()).filter(Boolean).pop() || '';
  const ip = forwarded || (req.socket && req.socket.remoteAddress) || 'sem-ip';
  const k = ip + '|' + key;
  const now = Date.now();
  let rec = authAttempts.get(k);
  if (!rec || now - rec.firstAt > windowMs) { rec = { count: 0, firstAt: now }; authAttempts.set(k, rec); }
  rec.count++;
  if (authAttempts.size > 5000) for (const [kk, vv] of authAttempts) if (now - vv.firstAt > windowMs) authAttempts.delete(kk);
  if (ipOnly) return rec.count > max; // sem teto global: pico legitimo nao barra
  const gk = 'global|' + key;
  let grec = authAttempts.get(gk);
  if (!grec || now - grec.firstAt > windowMs) { grec = { count: 0, firstAt: now }; authAttempts.set(gk, grec); }
  grec.count++;
  return rec.count > max || grec.count > max * 5;
}
function newToken() { return crypto.randomBytes(32).toString('hex'); }
function timingSafeEqualText(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}
function recoverySecretFingerprint(secret) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(secret), salt, 32).toString('hex');
  return { salt, hash, usedAt: Date.now() };
}
function recoverySecretWasUsed(secret) {
  return (db.managerRecoveryUsed || []).some((rec) => {
    try {
      const expected = Buffer.from(String(rec.hash || ''), 'hex');
      const actual = crypto.scryptSync(String(secret), String(rec.salt || ''), 32);
      return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    } catch (e) { return false; }
  });
}
// Freio simples contra tentativa repetida de adivinhar o código da Gestora.
const managerRecoveryAttempts = new Map(); // chave -> {count, firstAt, lockedUntil}
function managerRecoveryAttemptKey(req, email) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(x=>x.trim()).filter(Boolean).pop() || '';
  const ip = forwarded || (req.socket && req.socket.remoteAddress) || 'sem-ip';
  return ip + '|' + String(email || '').trim().toLowerCase();
}
function managerRecoveryLockedMs(key) {
  const rec = managerRecoveryAttempts.get(key);
  if (!rec || !rec.lockedUntil) return 0;
  return Math.max(0, rec.lockedUntil - Date.now());
}
function noteManagerRecoveryFailure(key) {
  const now = Date.now();
  let rec = managerRecoveryAttempts.get(key);
  if (!rec || now - rec.firstAt > 15 * 60 * 1000) rec = { count: 0, firstAt: now, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= 5) rec.lockedUntil = now + 15 * 60 * 1000;
  managerRecoveryAttempts.set(key, rec);
}

// Pergunta de segurança (Bruno 2026-12-22): a pessoa define a própria
// pergunta/resposta no cadastro ou na conta e refaz a senha SOZINHA, sem
// depender de notificação, e-mail ou do Bruno enviar nada. A resposta é
// guardada só como hash (scrypt + salt), nunca em texto puro, e comparada
// sem acento/caixa/espaço extra para a pessoa não travar por digitação.
function normalizeSecurityAnswer(answer) {
  return String(answer || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
function setSecurityQuestion(u, question, answer) {
  const q = String(question || '').replace(/[<>]/g, '').trim().slice(0, 140);
  const a = normalizeSecurityAnswer(answer);
  if (q.length < 8) return 'Escolha uma pergunta de segurança (ex.: Qual o nome da sua mãe?).';
  if (a.length < 3) return 'A resposta da pergunta de segurança precisa ter pelo menos 3 letras.';
  if (['sim', 'nao', 'teste', 'cuidador', 'cuidago', 'prepara tec'].includes(a)) {
    return 'Essa resposta é fácil demais de adivinhar. Escolha outra, que só você saiba.';
  }
  u.securityQuestion = q;
  u.securityAnswerSalt = crypto.randomBytes(16).toString('hex');
  u.securityAnswerHash = crypto.scryptSync(a, u.securityAnswerSalt, 32).toString('hex');
  u.securityFailCount = 0;
  u.securityLockedUntil = null;
  u.securityQuestionSetAt = Date.now();
  return null;
}
function verifySecurityAnswer(u, answer) {
  if (!u || !u.securityQuestion || !u.securityAnswerHash || !u.securityAnswerSalt) return false;
  try {
    const expected = Buffer.from(String(u.securityAnswerHash), 'hex');
    const actual = crypto.scryptSync(normalizeSecurityAnswer(answer), String(u.securityAnswerSalt), 32);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (e) { return false; }
}

function sanitizeUser(u, includeBackgroundCheck = false) {
  if (!u) return null;
  refreshCertStatus(u);
  const { passwordHash, salt, securityAnswerHash, securityAnswerSalt, securityFailCount, securityLockedUntil, ...rest } = u;
  rest.hasSecurityQuestion = !!u.securityQuestion;
  if (!includeBackgroundCheck) delete rest.securityQuestion;
  if (rest.asaas) { const { apiKey, ...asaasRest } = rest.asaas; rest.asaas = asaasRest; }
  // O atestado é documento sensível: o arquivo só vai para o próprio
  // cuidador e para a Gestora. Nas demais respostas vão só os metadados.
  if (rest.backgroundCheck && !includeBackgroundCheck) {
    const { dataUrl, ...meta } = rest.backgroundCheck;
    rest.backgroundCheck = { ...meta, hasFile: !!dataUrl };
  }
  if (!includeBackgroundCheck) delete rest.lastLocation;
  if (rest.savedCard) { const { token, customerId, ...cardMeta } = rest.savedCard; rest.savedCard = { hasSavedCard: !!token, ...cardMeta }; if (!token) rest.savedCard = null; }
  delete rest.asaasCustomerId;
  if (rest.prime !== undefined) rest.prime = primeStatusView(u);
  rest.needsFacePhoto = needsFacePhoto(u);
  rest.photoSuspect = photoSuspect(u);
  rest.mustChangePassword = !!u.mustChangePassword && u.role !== 'manager';
  rest.hasPhoto = !!u.photo;
  rest.termsNeedsAcceptance = u.role!=='manager' && u.termsVersion!==TERMS_VERSION; // reaceite visível, sem bloquear conta antiga (Bruno 14/12)
  rest.currentTermsVersion = TERMS_VERSION;
  return rest;
}

// /me?light=1: abertura do app sem baixar foto/certificado/documentos
// (data URLs de MBs) a cada entrada. A aba Conta busca o perfil completo.
function sanitizeUserLight(u) {
  const out = sanitizeUser(u, false);
  if (!out) return out;
  out.hasPhoto = !!out.photo; delete out.photo;
  out.hasCompanyPhoto = !!out.companyPhoto; delete out.companyPhoto;
  out.hasCertPhoto = !!out.certPhoto; delete out.certPhoto;
  out.documents = (out.documents || []).map(d => ({ type: d.type, name: d.name, verification: d.verification || null, uploadedAt: d.uploadedAt || null }));
  delete out.cnhPhoto;
  if (out.backgroundCheck) { const { dataUrl, ...meta } = out.backgroundCheck; out.backgroundCheck = { ...meta, hasFile: !!dataUrl }; }
  delete out.lastLocation;
  if (Array.isArray(out.termsHistory)) out.termsHistory = out.termsHistory.map(t => ({ version:t.version, at:t.at, role:t.role }));
  if (out.verification) out.verification = { status:out.verification.status, docs:out.verification.docs||[] };
  return out;
}

function parseBackgroundCheck(dataUrl, name) {
  if (typeof dataUrl !== 'string') return null;
  if (dataUrl.length > 14 * 1024 * 1024) return null;
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|heic|heif)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const mime = m[1];
  const fallbackName = mime === 'application/pdf' ? 'atestado-bons-antecedentes.pdf' : 'atestado-bons-antecedentes.jpg';
  return {
    dataUrl,
    mime,
    name: String(name || fallbackName).slice(0, 160),
    uploadedAt: Date.now(),
  };
}


// ---------------------------------------------------------------------------
// Fiscalização de identidade/documentos no cadastro (Bruno 2026-12-16).
// A foto do rosto é capturada ao vivo pela câmera na tela (sem galeria) e
// amarrada a uma sessão curta de captura. Os documentos são lidos no
// servidor (texto do PDF ou OCR da foto/PDF escaneado) e só entram se o
// conteúdo for mesmo o documento pedido, com nome/CPF/CNH/CNPJ conferindo.
// Limite honesto: OCR confere o conteúdo legível e barra foto errada/de
// outra pessoa; ele não prova sozinho autenticidade contra falsificação
// bem feita nem substitui conferência oficial/Gestora.
// ---------------------------------------------------------------------------
const identityCaptureSessions = new Map();
function digitsOnly(v){ return String(v||'').replace(/\D/g,''); }
function normalizeDocText(v){
  return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
}
function validCpf(v){
  const d=digitsOnly(v); if(d.length!==11 || /^(\d)\1+$/.test(d)) return false;
  for(const len of [9,10]){ let sum=0; for(let i=0;i<len;i++) sum+=Number(d[i])*(len+1-i);
    let dig=(sum*10)%11; if(dig===10) dig=0; if(dig!==Number(d[len])) return false; }
  return true;
}
function validCnpj(v){
  const d=digitsOnly(v); if(d.length!==14 || /^(\d)\1+$/.test(d)) return false;
  const calc=(len)=>{ let sum=0,pos=len-7; for(let i=0;i<len;i++){ sum+=Number(d[i])*pos--; if(pos<2) pos=9; }
    const r=sum%11; return r<2?0:11-r; };
  return calc(12)===Number(d[12]) && calc(13)===Number(d[13]);
}
function docNameMatches(text,name){
  const stop=new Set(['de','da','do','das','dos','e']);
  const toks=normalizeDocText(name).split(' ').filter(x=>x.length>=3&&!stop.has(x));
  if(toks.length<2) return false;
  const hay=' '+normalizeDocText(text)+' ';
  const found=toks.filter(t=>hay.includes(' '+t+' ')||hay.includes(t));
  return found.includes(toks[0]) && found.includes(toks[toks.length-1]) && found.length>=Math.min(2,toks.length);
}
function docNumberMatches(text,number){
  const d=digitsOnly(number); if(!d) return false;
  return digitsOnly(text).includes(d);
}
function parseDataUrlFile(dataUrl,allowPdf){
  if(typeof dataUrl!=='string' || dataUrl.length>14*1024*1024) return null;
  const m=dataUrl.match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);
  if(!m || (!allowPdf && m[1]==='application/pdf')) return null;
  let buffer; try{ buffer=Buffer.from(m[2],'base64'); }catch(e){ return null; }
  if(buffer.length<1024) return null;
  const magicOk = m[1]==='application/pdf' ? buffer.subarray(0,5).toString()==='%PDF-'
    : m[1]==='image/jpeg' ? buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff
    : m[1]==='image/png' ? buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP';
  if(!magicOk) return null;
  return {mime:m[1],buffer,sha256:crypto.createHash('sha256').update(buffer).digest('hex')};
}
function imageDimensions(file){
  const b=file.buffer;
  try{
    if(file.mime==='image/png') return {width:b.readUInt32BE(16),height:b.readUInt32BE(20)};
    if(file.mime==='image/webp'){
      if(b.subarray(12,16).toString()==='VP8X') return {width:1+b.readUIntLE(24,3),height:1+b.readUIntLE(27,3)};
      return null;
    }
    if(file.mime==='image/jpeg'){
      let i=2; while(i<b.length-9){ if(b[i]!==0xff){i++;continue;} const marker=b[i+1];
        if([0xc0,0xc1,0xc2].includes(marker)) return {height:b.readUInt16BE(i+5),width:b.readUInt16BE(i+7)};
        const len=b.readUInt16BE(i+2); if(len<2) break; i+=2+len; }
    }
  }catch(e){}
  return null;
}
let docToolRunning = 0; const docToolQueue = [];
function runDocumentTool(bin,args,input,timeoutMs){
  // Fila global: no maximo 2 ferramentas de documento ao mesmo tempo,
  // p/ dezenas de cadastros simultaneos nao derrubarem a instancia.
  if (docToolRunning >= 2) return new Promise((resolve,reject)=>docToolQueue.push(()=>runDocumentTool(bin,args,input,timeoutMs).then(resolve,reject)));
  docToolRunning++;
  return new Promise((resolve,reject)=>{
    const release=()=>{ docToolRunning--; const next=docToolQueue.shift(); if(next) next(); };
    const doneOk=(v)=>{ release(); resolve(v); };
    const doneErr=(e)=>{ release(); reject(e); };
    const child=spawn(bin,args,{env:{...process.env,OMP_THREAD_LIMIT:'1'}});
    const out=[],err=[]; let size=0,done=false;
    const timer=setTimeout(()=>{ if(!done){done=true;child.kill('SIGKILL');doneErr(new Error('timeout')); } },timeoutMs||30000);
    child.stdout.on('data',c=>{size+=c.length;if(size<=8*1024*1024)out.push(c);});
    child.stderr.on('data',c=>{if(Buffer.concat(err).length<8192)err.push(c);});
    child.on('error',e=>{if(!done){done=true;clearTimeout(timer);doneErr(e);}});
    child.on('close',code=>{if(done)return;done=true;clearTimeout(timer);
      if(code===0) doneOk(Buffer.concat(out)); else doneErr(new Error(Buffer.concat(err).toString().slice(0,300)||('exit '+code)));});
    child.stdin.end(input);
  });
}
async function ocrImageBuffer(buffer){
  const bin=process.env.CUIDAGO_TESSERACT_BIN||'tesseract';
  try{ return (await runDocumentTool(bin,['stdin','stdout','-l','por','--psm','6'],buffer,35000)).toString('utf8'); }
  catch(e){ return (await runDocumentTool(bin,['stdin','stdout','-l','eng','--psm','6'],buffer,35000)).toString('utf8'); }
}
async function extractDocumentText(file){
  if(file.mime!=='application/pdf') return ocrImageBuffer(file.buffer);
  const textBin=process.env.CUIDAGO_PDFTOTEXT_BIN||'pdftotext';
  let text='';
  try{ text=(await runDocumentTool(textBin,['-layout','-f','1','-l','2','-','-'],file.buffer,20000)).toString('utf8'); }catch(e){}
  if(normalizeDocText(text).length>=80) return text;
  const ppmBin=process.env.CUIDAGO_PDFTOPPM_BIN||'pdftoppm';
  const png=await runDocumentTool(ppmBin,['-png','-r','200','-scale-to','2000','-f','1','-l','1','-singlefile','-','-'],file.buffer,30000);
  return ocrImageBuffer(png);
}
function documentHashInUse(hash,exceptUserId){
  if(!db||!hash) return false;
  // Compara pelos sha256 ja guardados nos metadados; arquivo sem metadado
  // e calculado uma vez e o hash fica guardado no usuario (nunca decodifica
  // todas as fotos de todos a cada cadastro).
  const stored=(u)=>{
    const hashes=new Set();
    if(u.identityVerification&&u.identityVerification.sha256) hashes.add(u.identityVerification.sha256);
    for(const k of Object.keys(u.documentVerification||{})){ const m=u.documentVerification[k]; if(m&&m.sha256) hashes.add(m.sha256); }
    if(u.backgroundCheck&&u.backgroundCheck.verification&&u.backgroundCheck.verification.sha256) hashes.add(u.backgroundCheck.verification.sha256);
    for(const d of (u.documents||[])){ if(d.verification&&d.verification.sha256) hashes.add(d.verification.sha256); }
    for(const h of (u.documentHashes||[])) hashes.add(h);
    return hashes;
  };
  for(const u of (db.users||[])){
    if(u.id===exceptUserId||u.deletedAt) continue;
    if(stored(u).has(hash)) return true;
    const files=[u.photo,u.certPhoto,u.cnhPhoto,u.backgroundCheck&&u.backgroundCheck.dataUrl,
      ...(u.documents||[]).map(d=>d.dataUrl)].filter(Boolean);
    const known=stored(u);
    if(files.length>known.size){
      const computed=new Set(known);
      for(const dataUrl of files){ const f=parseDataUrlFile(dataUrl,true); if(f) computed.add(f.sha256); }
      u.documentHashes=[...computed];
      if(computed.has(hash)) return true;
    }
  }
  return false;
}
const DOCUMENT_LABELS={background:'atestado de bons antecedentes',certificate:'certificado de cuidador(a)',identity:'RG ou CNH',cnh:'CNH',cnpj:'comprovante/cartão do CNPJ ou alvará'};
async function validateRegistrationDocument(kind,dataUrl,ctx){
  const label=DOCUMENT_LABELS[kind]||'documento';
  const file=parseDataUrlFile(dataUrl,true);
  if(!file) return {ok:false,error:'Arquivo inválido. Envie foto legível (JPG/PNG) ou PDF do '+label+'.'};
  if(file.mime.startsWith('image/')){
    const dim=imageDimensions(file);
    if(!dim||dim.width<600||dim.height<350) return {ok:false,error:'A foto do '+label+' está pequena ou ilegível. Tire outra foto da página inteira, de perto e com boa luz.'};
  }
  const docFlatness=imageFlatness(file);
  if(docFlatness!=null && docFlatness<0.025) return {ok:false,error:'Isso parece desenho/ícone, não foto do '+label+'. Envie a foto real do documento, inteira e legível, ou o PDF oficial.'};
  if(documentHashInUse(file.sha256,ctx&&ctx.exceptUserId)) return {ok:false,error:'Este mesmo arquivo já foi usado em outro cadastro. Envie o documento da própria pessoa/empresa.'};
  let raw='';
  try{ raw=await extractDocumentText(file); }
  catch(e){ return {ok:false,status:503,error:'Não consegui conferir o '+label+' agora. Tente de novo em instantes; sem a conferência o cadastro não é liberado.'}; }
  const t=' '+normalizeDocText(raw)+' ';
  const has=(...words)=>words.some(w=>t.includes(' '+normalizeDocText(w)+' ')||t.includes(normalizeDocText(w)));
  const nameOk=docNameMatches(raw,ctx&&ctx.name);
  const cpfOk=ctx&&ctx.cpf ? docNumberMatches(raw,ctx.cpf) : false;
  let ok=false,reason='';
  if(kind==='background'){
    const docType=(has('atestado','certidao')&&has('antecedentes'))||has('antecedentes criminais','bons antecedentes');
    const official=has('policia civil','secretaria de seguranca','governo do estado','tribunal de justica','poder judiciario','certidao de antecedentes','nada consta','antecedentes criminais');
    ok=docType&&official&&(nameOk||cpfOk);
    reason=!docType||!official?'Isso não parece um atestado de bons antecedentes. Envie a página inteira do atestado/certidao de antecedentes, legível.'
      :'Não encontrei seu nome ou CPF nesse atestado. Envie o atestado da própria pessoa, com nome/CPF legível.';
  }else if(kind==='certificate'){
    const docType=has('certificado','diploma','certificamos','concluiu o curso','conclusao do curso');
    const course=has('cuidador de idosos','cuidadora de idosos','cuidador','cuidadora','home care','cuidado de idosos','assistencia domiciliar');
    ok=docType&&course&&nameOk;
    reason=!docType||!course?'Isso não parece certificado de cuidador(a). Envie a foto inteira do certificado do curso de cuidador de idosos/home care.'
      :'Não encontrei seu nome nesse certificado. Envie o certificado da própria pessoa, com o nome legível.';
  }else if(kind==='identity'){
    const docType=has('carteira nacional de habilitacao','habilitacao','registro geral','carteira de identidade','identidade','republica federativa do brasil');
    ok=docType&&(nameOk||cpfOk);
    reason=!docType?'Isso não parece RG ou CNH. Envie a foto legível do seu RG ou da sua CNH.'
      :'Não encontrei seu nome ou CPF nesse documento. Envie RG/CNH da própria pessoa, legível.';
  }else if(kind==='cnh'){
    const docType=has('carteira nacional de habilitacao','habilitacao','permissao para dirigir');
    const cnhOk=ctx&&ctx.cnh ? docNumberMatches(raw,ctx.cnh) : false;
    ok=docType&&(nameOk||cpfOk||cnhOk);
    reason=!docType?'Isso não parece uma CNH. Envie a foto legível da sua Carteira Nacional de Habilitação.'
      :'Não confirmei nome, CPF ou número da CNH nessa foto. Envie sua própria CNH, inteira e legível.';
  }else if(kind==='cnpj'){
    const docType=has('cnpj','comprovante de inscricao','cartao cnpj','alvara','inscricao estadual','cadastro nacional da pessoa juridica');
    const cnpjOk=ctx&&ctx.cnpj ? docNumberMatches(raw,ctx.cnpj) : false;
    ok=docType&&cnpjOk;
    reason=!docType?'Isso não parece comprovante do CNPJ/alvará. Envie o cartão/comprovante do CNPJ ou o alvará da loja.'
      :'O CNPJ desse documento não confere com o CNPJ digitado. Confira o número e envie o documento da própria loja.';
  }
  if(!ok) return {ok:false,error:reason};
  return {ok:true,file,meta:{status:'verified',method:file.mime==='application/pdf'?'pdf-texto-ou-ocr':'ocr-foto',checkedAt:Date.now(),sha256:file.sha256,nameMatched:!!nameOk,numberMatched:!!(cpfOk||(ctx&&ctx.cnpj&&docNumberMatches(raw,ctx.cnpj))||(ctx&&ctx.cnh&&docNumberMatches(raw,ctx.cnh))),needsVisualReview:file.mime==='application/pdf'||(docFlatness!=null&&docFlatness<0.05),flatness:docFlatness==null?null:Math.round(docFlatness*1000)/1000}};
}
function validateLiveSelfie(photo,proof,exceptUserId){
  const file=parseDataUrlFile(photo,false);
  if(!file) return {ok:false,error:'Tire a foto do rosto agora, pela câmera do app. Foto da galeria não é aceita.'};
  const dim=imageDimensions(file);
  if(!dim||dim.width<320||dim.height<320||file.buffer.length<12000) return {ok:false,error:'A foto do rosto ficou pequena/ilegível. Abra a câmera de novo e enquadre seu rosto inteiro.'};
  const ratio=dim.width/dim.height;
  if(ratio<0.45||ratio>1.8) return {ok:false,error:'Enquadre só o seu rosto, de frente, e tire a foto de novo pela câmera.'};
  const nonce=proof&&String(proof.nonce||'');
  const session=identityCaptureSessions.get(nonce);
  if(!session||session.expiresAt<Date.now()||session.usedAt) return {ok:false,error:'A foto do rosto precisa ser tirada agora pela câmera. Abra a câmera de novo e capture na hora.'};
  const capturedAt=Number(proof.capturedAt||0);
  if(!capturedAt||capturedAt<session.createdAt-5000||capturedAt>Date.now()+60000) return {ok:false,error:'A foto do rosto precisa ser tirada agora pela câmera. Capture de novo.'};
  if(proof.faceDetected===false) return {ok:false,error:'Não reconheci um rosto na câmera. Fique de frente, com boa luz, e tire de novo.'};
  const flatness=imageFlatness(file);
  if(flatness!=null && flatness<0.028) return {ok:false,error:'Isso parece desenho/avatar ou foto sem nitidez, não foto de verdade. Aponte a câmera para o seu rosto de verdade, com boa luz, e tire a foto na hora.'};
  if(documentHashInUse(file.sha256,exceptUserId)) return {ok:false,error:'Esta mesma foto já foi usada em outro cadastro. Tire uma foto nova do seu rosto agora.'};
  return {ok:true,file,nonce,meta:{status:'live-camera',method:proof.faceDetected?'camera-ao-vivo-rosto-detectado':'camera-ao-vivo',checkedAt:Date.now(),capturedAt,sha256:file.sha256,faceDetected:proof.faceDetected===true,needsVisualReview:proof.faceDetected!==true||(flatness!=null&&flatness<0.06),flatness:flatness==null?null:Math.round(flatness*1000)/1000}};
}
function consumeLiveSelfie(check){ const s=identityCaptureSessions.get(check&&check.nonce); if(s) s.usedAt=Date.now(); }
// Desenho/avatar/ícone (Bruno 2026-12-22): imagem chapada, de poucas cores,
// comprime quase nada — foto real de rosto/documento tem textura e pesa
// muito mais por pixel. Limite honesto: isso barra desenho simples/ícone;
// ilustração detalhada ou foto de tela pode passar, por isso foto sem
// rosto detectado e documento em PDF ficam com selo "conferir" na Gestora.
function imageFlatness(file){
  if(!file || !String(file.mime||'').startsWith('image/')) return null;
  const dim=imageDimensions(file);
  if(!dim || !dim.width || !dim.height) return null;
  return file.buffer.length/(dim.width*dim.height);
}

function hasBackgroundCheck(u) { return !!(u && u.backgroundCheck && u.backgroundCheck.dataUrl); }
// Foto do rosto (Bruno 2026-12-22): cadastro novo já exige selfie ao vivo,
// mas conta manual/antiga sem foto precisa ser cobrada dentro do app:
// alerta vermelho no topo, botão na Gestora para notificar, e sem foto
// não pede nem aceita serviço (família não pede; profissional não fica
// online nem aceita). Some sozinho quando a foto é colocada.
// Loja/farmácia NÃO tira foto do rosto (Bruno 2026-12-22): a imagem dela
// é o LOGOTIPO. Rosto real ao vivo é obrigatório só para cliente/família,
// cuidador, faxineiro, motorista e motoqueiro. Foto antiga/de galeria/sem
// prova ao vivo (pode ser desenho/avatar) conta como SEM foto: alerta
// vermelho e bloqueio até refazer pela câmera.
const FACE_PHOTO_ROLES = ['family','caregiver','courier','driver','rental','worker']; // company = empresa, sem foto de rosto (igual loja)
function photoIsLive(u){ return !!(u && u.photo && u.identityVerification && u.identityVerification.status==='live-camera'); }
function photoSuspect(u){ return !!(u && FACE_PHOTO_ROLES.includes(u.role) && u.photo && !photoIsLive(u)); }
function needsFacePhoto(u) { return !!(u && FACE_PHOTO_ROLES.includes(u.role) && !u.deletedAt && !photoIsLive(u)); }
// Eliminar foto de desenho (Bruno 2026-12-22): foto sem prova ao vivo
// (antiga/galeria/avatar) ou chapada demais para ser rosto real é APAGADA
// do cadastro — não aparece mais para ninguém — e a pessoa fica offline
// e bloqueada até tirar a foto do rosto ao vivo, na câmera, no momento.
// Vale cuidador, faxineiro, motoqueiro, motorista e cliente/família.
// Loja/farmácia nunca: a imagem dela é o logotipo.
function purgeCartoonPhoto(u) {
  if (!u || !FACE_PHOTO_ROLES.includes(u.role) || !u.photo) return false;
  let flat = null;
  if (photoIsLive(u)) {
    const f = parseDataUrlFile(u.photo, false);
    flat = f ? imageFlatness(f) : null;
    if (flat == null || flat >= 0.028) return false; // foto ao vivo de verdade fica
  }
  u.photo = null;
  u.identityVerification = null;
  u.online = false;
  u.photoRemovedAt = Date.now();
  u.photoRemovedReason = 'desenho-ou-sem-prova-ao-vivo';
  return true;
}
const FACE_PHOTO_TITLE = '⚠️ Favor colocar a foto do seu rosto';
const FACE_PHOTO_MESSAGE = 'Seu cadastro no CuidaGo está sem a foto do rosto, que é obrigatória por segurança. Toque no aviso vermelho no topo do app e tire a foto agora pela câmera (foto da galeria não é aceita). Sem a foto, você não consegue pedir nem aceitar serviço. Obrigado! — Equipe Prepara Téc/CuidaGo';
function facePhotoError(u) {
  if (!needsFacePhoto(u)) return null;
  return (photoSuspect(u) || u.photoRemovedAt)
    ? 'Sua foto foi removida porque não era foto real tirada ao vivo (desenho/avatar não vale). Toque no aviso vermelho no topo do app e tire a foto do seu rosto de verdade agora, pela câmera. Você só consegue ficar online, pedir e aceitar serviço depois de colocar a foto real.'
    : 'Falta a foto do seu rosto. Toque no aviso vermelho no topo do app e tire a foto agora pela câmera (foto da galeria não é aceita). Sem a foto, você não consegue pedir nem aceitar serviço.';
}
// Cuidador só trabalha com certificado E atestado (Bruno 2026-12-15, foto da
// Gestora): pendente de documento não fica online, não recebe chamado e não
// aceita plantão. Renovação dentro do prazo continua liberada.
function caregiverDocumentError(u) {
  if (!u || u.role !== 'caregiver') return null;
  const missing = [];
  if (needsFacePhoto(u)) missing.push('foto do rosto tirada ao vivo');
  if (!isCleaner(u) && !u.certPhoto) missing.push('certificado');
  if (!hasBackgroundCheck(u)) missing.push('atestado de bons antecedentes');
  return missing.length
    ? 'Cadastro pendente de documento: falta ' + missing.join(' e ') + '. Envie na aba Conta para ficar online e aceitar ' + (isCleaner(u) ? 'faxinas.' : 'plantões.')
    : null;
}
function caregiverCanWork(u) {
  return !!(u && u.role === 'caregiver' && !u.deletedAt && !u.disabledAt
    && u.approvalStatus !== 'rejected' && u.certReview !== 'blocked'
    && !caregiverDocumentError(u));
}
function transportBackgroundCheckError(u) {
  if (!['courier','driver'].includes(u && u.role)) return null;
  const missing=[];
  if (needsFacePhoto(u)) missing.push('foto do rosto tirada ao vivo');
  if (!u.cnhPhoto && !(u.documents||[]).some(d=>d.type==='cnh'&&d.dataUrl)) missing.push('foto da CNH conferida');
  if (!hasBackgroundCheck(u)) missing.push('atestado de bons antecedentes');
  return missing.length ? 'Envie na aba Conta: ' + missing.join(' e ') + '. Sem documento conferido, motorista/motoqueiro não fica online nem recebe corridas.' : null;
}
function parseLocation(body) {
  const lat = Number(body && body.lat);
  const lng = Number(body && body.lng);
  if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const accuracy = Number(body && body.accuracy);
  return {
    lat, lng,
    accuracy: isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null,
    at: Date.now(),
    source: 'gps',
  };
}
// Presença no mapa da Gestora (Bruno 2026-12-25): funcionário e cliente,
// online ou offline. Online = app visto nos últimos 3 minutos OU
// profissional com o botão online ligado. lastSeenAt e a última localização
// autorizada ficam guardados no cadastro (durável) e continuam visíveis na
// Gestora mesmo offline, com data/hora, até a próxima abertura atualizar.
const PRESENCE_ONLINE_MS = 3 * 60 * 1000;
const PRESENCE_SAVE_THROTTLE_MS = 60 * 1000;
function validStoredLocation(loc) {
  if (!loc) return null;
  const lat = Number(loc.lat), lng = Number(loc.lng);
  if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const accuracy = Number(loc.accuracy);
  return { lat, lng, accuracy: isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null,
    at: loc.at || null, source: 'gps' };
}
function presenceOnline(u, now) {
  if (!u) return false;
  if (u.online) return true;
  return !!(u.lastSeenAt && now - u.lastSeenAt <= PRESENCE_ONLINE_MS);
}
function addressTextOf(addr) {
  if (!addr || typeof addr !== 'object') return '';
  return [addr.street, addr.number, addr.neighborhood, addr.city].filter(Boolean).join(', ');
}
// Sem GPS do aparelho: pino aproximado do endereço do pedido mais recente
// já geocodificado, sempre rotulado como endereço (nunca como onde a
// pessoa está). Sem endereço geocodificado, nenhum marcador é inventado.
function addressApproxForUser(u) {
  if (!u) return null;
  const candidates = [];
  if (u.role === 'family') {
    for (const o of (db.orders || [])) {
      if (o.familyId === u.id && o.lat != null && o.lng != null) {
        candidates.push({ lat: o.lat, lng: o.lng, at: o.createdAt || null,
          label: o.place === 'hospital'
            ? [o.hospital && o.hospital.name, o.hospital && o.hospital.sector].filter(Boolean).join(' · ')
            : addressTextOf(o.address),
          neighborhood: o.address && o.address.neighborhood || null,
          city: o.address && o.address.city || null });
      }
    }
    for (const o of (db.deliveryOrders || [])) {
      const d = o.dropoffAddress;
      if (o.familyId === u.id && d && d.lat != null && d.lng != null) {
        candidates.push({ lat: d.lat, lng: d.lng, at: o.createdAt || null, label: addressTextOf(d),
          neighborhood: d.neighborhood || null, city: d.city || null });
      }
    }
    for (const o of (db.rentalOrders || [])) {
      const d = o.deliveryAddress || o.address;
      if (o.familyId === u.id && d && d.lat != null && d.lng != null) {
        candidates.push({ lat: d.lat, lng: d.lng, at: o.createdAt || null, label: addressTextOf(d),
          neighborhood: d.neighborhood || null, city: d.city || null });
      }
    }
  }
  if (u.role === 'pharmacy') {
    const ph = (db.pharmacies || []).find(x => x.ownerUserId === u.id && !x.deletedAt);
    const d = ph && ph.address;
    if (d && d.lat != null && d.lng != null) {
      candidates.push({ lat: d.lat, lng: d.lng, at: ph.createdAt || null, label: addressTextOf(d),
        neighborhood: d.neighborhood || null, city: d.city || null });
    }
  }
  const valid = candidates.filter(c => isFinite(Number(c.lat)) && isFinite(Number(c.lng))
    && Math.abs(Number(c.lat)) <= 90 && Math.abs(Number(c.lng)) <= 180);
  if (!valid.length) return null;
  valid.sort((a, b) => (b.at || 0) - (a.at || 0));
  const c = valid[0];
  return { lat: Number(c.lat), lng: Number(c.lng), at: c.at || null, source: 'order_address',
    label: c.label || 'Endereço do pedido', neighborhood: c.neighborhood || null, city: c.city || null };
}
function monitoringRoleLabel(u) {
  if (u.role === 'family') return 'Cliente/família';
  if (u.role === 'caregiver' && u.professionalType === 'cleaner') return 'Faxineiro(a)';
  if (u.role === 'caregiver') return 'Cuidador(a)';
  if (u.role === 'pharmacy') return 'Loja/farmácia';
  if (u.role === 'rental') return 'Locador de camas/utensílios';
  const vt = u.vehicleTypes || [];
  if (vt.includes('moto') && vt.includes('car')) return 'Motorista/motoqueiro';
  if (vt.includes('car') || u.role === 'driver') return 'Motorista';
  return 'Motoqueiro';
}
// Cartão de pessoa no mapa da Gestora: sem senha, documento ou CPF.
function monitoringPerson(u, kind, now, extra) {
  const gps = validStoredLocation(u.lastLocation);
  const approx = gps ? null : addressApproxForUser(u);
  const online = presenceOnline(u, now);
  return {
    id: u.id, kind, name: u.name || 'Sem nome', role: u.role,
    professionalType: u.professionalType || null, roleLabel: monitoringRoleLabel(u),
    photo: u.photo || null, phone: u.phone || '', city: u.city || (approx && approx.city) || null,
    neighborhood: (approx && approx.neighborhood) || null,
    online, professionalOnline: !!u.online, lastSeenAt: u.lastSeenAt || null,
    location: gps, addressApprox: approx,
    locationSource: gps ? 'gps' : (approx ? 'order_address' : null),
    hasLocation: !!(gps || approx),
    ...(extra || {}),
  };
}
function sortMonitoringPeople(list) {
  return list.sort((a, b) => (b.online - a.online)
    || ((b.lastSeenAt || 0) - (a.lastSeenAt || 0))
    || String(a.name || '').localeCompare(String(b.name || '')));
}
function activeOrderForCaregiver(userId) {
  return db.orders.find(o => o.caregiverId === userId && ['accepted','arrived','in_progress'].includes(o.status)) || null;
}
function rememberCaregiverLocation(user, loc) {
  if (user && loc) user.lastLocation = loc;
}

// A renewal deadline that passed without a new certificate blocks the caregiver.
// Derived on every read: mutate certReview to 'blocked' when expired.
function refreshCertStatus(u) {
  if (purgeCartoonPhoto(u)) { try { saveDb(); } catch (e) {} }
  // Bruno 2026-12-14/15: cuidador, motorista e motoqueiro com cadastro e
  // documentos obrigatórios completos entram automático, sem OK da Gestora,
  // e já podem trabalhar. 'pending' antigo vira liberado na leitura.
  // A Gestora continua vendo todos e pode bloquear/recusar, desativar ou
  // excluir se algo estiver errado; renovação/bloqueio continuam dela.
  if (u && u.role === 'caregiver' && u.certReview === 'pending') {
    u.certReview = 'approved';
  }
  if (u && ['courier','driver'].includes(u.role) && u.approvalStatus === 'pending' && !u.disabledAt && !u.deletedAt) {
    u.approvalStatus = 'approved';
  }
  if (u && ['courier','driver'].includes(u.role) && transportBackgroundCheckError(u)) u.online = false;
  if (u && u.role === 'caregiver' && (caregiverDocumentError(u) || u.certReview === 'blocked' || u.disabledAt || u.deletedAt || u.approvalStatus === 'rejected')) u.online = false;
  if (u && u.role === 'caregiver' && u.certReview === 'renewal'
      && u.renewalDeadline && Date.now() > u.renewalDeadline) {
    u.certReview = 'blocked';
    u.online = false;
  }
  return u;
}
function isBlocked(u) {
  if (!u) return false;
  refreshCertStatus(u);
  return u.certReview === 'blocked';
}
function daysLeft(u) {
  if (!u || !u.renewalDeadline) return null;
  return Math.max(0, Math.ceil((u.renewalDeadline - Date.now()) / 86400000));
}

function findUserById(id) {
  const u = db.users.find(x => x.id === id);
  return u ? refreshCertStatus(u) : null;
}
function findUserByEmail(email) {
  const u = db.users.find(x => !x.deletedAt && x.email && x.email.toLowerCase() === String(email).toLowerCase());
  return u ? refreshCertStatus(u) : null;
}
function findOrder(id) { return db.orders.find(o => o.id === id); }

function authUser(req) {
  const h = req.headers.authorization || '';
  const m = h.match(/^Bearer\s+(.+)$/);
  if (!m) return null;
  const s = db.sessions.find(x => x.token === m[1]);
  if (!s) return null;
  if (s.createdAt && Date.now() - s.createdAt > 30 * 86400000) return null;
  const u = findUserById(s.userId);
  if (!u || u.deletedAt || u.disabledAt) return null;
  // Presença: qualquer atividade autenticada conta como "visto agora".
  // Atualiza no máximo 1x/minuto e sem gravar o banco aqui — o heartbeat
  // do app (POST /api/presence/heartbeat) é quem persiste com throttle.
  if (u.role !== 'manager' && (!u.lastSeenAt || Date.now() - u.lastSeenAt > PRESENCE_SAVE_THROTTLE_MS)) {
    u.lastSeenAt = Date.now();
  }
  return u;
}

// Senha provisória / recuperação automática (Bruno 2026-12-22): a pessoa
// recebe o código no próprio celular (push) e troca na hora, sem a Gestora
// repassar manualmente. Provisória tem validade curta, uso único (some ao
// trocar) e obriga criar senha nova antes de usar o app.
const WEAK_PASSWORDS = new Set(['123456','1234567','12345678','123456789','123123','111111','000000','654321','senha123','senha1234','cuidago','cuidago123','preparatec','preparatec123','qwerty','abc123','102030','112233']);
function isWeakPassword(pw) { return WEAK_PASSWORDS.has(String(pw || '').trim().toLowerCase()); }
function setProvisionalPassword(user, pw, validityMs) {
  user.salt = crypto.randomBytes(16).toString('hex');
  user.passwordHash = hashPassword(String(pw), user.salt);
  user.mustChangePassword = true;
  user.provisionalSetAt = Date.now();
  user.provisionalExpiresAt = Date.now() + validityMs;
}
function clearProvisional(user) {
  user.mustChangePassword = false;
  user.provisionalSetAt = null;
  user.provisionalExpiresAt = null;
}
// Senhas pendentes (Bruno 2026-12-22): o automático é a regra — código de
// recuperação e provisória vão direto ao celular da pessoa. Só vira
// pendência manual quando o push NÃO entrega (sem notificação ativa no
// aparelho dela). Aí a pessoa entra na lista da aba "Senhas pendentes" da
// Gestora — e só ela, não a lista de todos — para o Bruno enviar dali.
function resolvePasswordHelp(user, how) {
  if (!user) return;
  // Registra resolvido SEMPRE (mesmo pendência antiga vinda de aviso do
  // Painel, sem passwordHelp): é isso que faz o contador da aba Senhas
  // DIMINUIR a cada senha resolvida — 4, 3, 2, 1, 0 e para de piscar
  // (Bruno 2026-12-22).
  user.passwordHelp = { ...(user.passwordHelp || {}), status: 'resolved', resolvedAt: Date.now(), resolvedHow: how || 'resolvido' };
  for (const n of (db.managerNotifications || [])) {
    if (n.kind === 'password_reset' && n.userId === user.id && !n.readAt) n.readAt = Date.now();
  }
}
function passwordPendencyList() {
  const byUser = new Map();
  const entry = (u, requestedAt) => ({
    userId: u.id, name: u.name || 'Pessoa cadastrada', email: u.email || '', phone: u.phone || '',
    city: u.city || null, role: u.role, professionalType: u.professionalType || null,
    vehicleTypes: u.vehicleTypes || [], requestedAt: requestedAt || null,
    reason: 'sem_push',
    reasonLabel: 'O código automático não chegou no celular dela (sem notificação ativa no aparelho). Envie a senha provisória daqui: se o push falhar de novo, a tela mostra a provisória para você repassar conferindo a identidade.',
  });
  for (const u of (db.users || [])) {
    if (!u || u.deletedAt || u.disabledAt || u.role === 'manager') continue;
    if (u.passwordHelp && u.passwordHelp.status === 'pending') byUser.set(u.id, entry(u, u.passwordHelp.requestedAt));
  }
  // Pendências anteriores a este registro: avisos de recuperação já no
  // Painel contam, salvo se a pessoa já trocou a senha depois do pedido.
  for (const n of (db.managerNotifications || [])) {
    if (n.kind !== 'password_reset' || !n.userId || byUser.has(n.userId) || n.readAt) continue;
    const u = (db.users || []).find(x => x.id === n.userId);
    if (!u || u.deletedAt || u.disabledAt || u.role === 'manager') continue;
    if (u.passwordChangedAt && n.createdAt && u.passwordChangedAt > n.createdAt) continue;
    if (u.passwordHelp && u.passwordHelp.status === 'resolved' && (u.passwordHelp.resolvedAt || 0) > (n.createdAt || 0)) continue;
    byUser.set(u.id, entry(u, n.createdAt));
  }
  const pending = [...byUser.values()].sort((a, b) => (b.requestedAt || 0) - (a.requestedAt || 0));
  const awaitingChange = (db.users || [])
    .filter(u => u && !u.deletedAt && !u.disabledAt && u.role !== 'manager' && u.mustChangePassword && !byUser.has(u.id))
    .map(u => ({ userId: u.id, name: u.name || 'Pessoa cadastrada', email: u.email || '', phone: u.phone || '',
      city: u.city || null, role: u.role, professionalType: u.professionalType || null,
      vehicleTypes: u.vehicleTypes || [], provisionalSetAt: u.provisionalSetAt || null,
      provisionalExpiresAt: u.provisionalExpiresAt || null }))
    .sort((a, b) => (b.provisionalSetAt || 0) - (a.provisionalSetAt || 0));
  return { pending, awaitingChange, pendingCount: pending.length, generatedAt: Date.now() };
}

// --- Horário fixo dos plantões (America/Sao_Paulo) ---------------------------
// Diurno 07–19, noturno 19–07, 24h 07–07. Se a data é HOJE e o horário de
// início já passou, aquele plantão não pode mais ser pedido para hoje:
// passou das 07:00 → só noturno hoje; passou das 19:00 → só a partir de amanhã.
// CUIDAGO_NOW_OVERRIDE (ISO) existe só para teste local com horário simulado;
// não é definido em produção.
function nowMs() {
  const o = process.env.CUIDAGO_NOW_OVERRIDE;
  if (o) { const t = Date.parse(o); if (isFinite(t)) return t; }
  return Date.now();
}
function saoPauloParts(ms) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date(ms));
  const p = {};
  for (const x of parts) p[x.type] = x.value;
  const hour = Number(p.hour) % 24;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: hour * 60 + Number(p.minute) + Number(p.second) / 60,
  };
}
// Plantao FIXO 12h/24h, valor CHEIO sempre (sem proporcional).
// Pode pedir a qualquer hora DENTRO do turno vigente: dia ate 19h, noite
// ate 07h da manha seguinte, 24h ate 07h do dia seguinte. A cuidadora sai
// no horario fixo mesmo chegando depois. So trava quando o turno JA TERMINOU.
// Retorna mensagem de erro (pt-BR) ou null se pode pedir.
function shiftWindow(date, duration, shift) {
  const startHour = shift === 'night' ? 19 : 7;
  const days = Math.floor(Date.parse(date + 'T12:00:00Z') / 86400000);
  const startAbs = days * 1440 + startHour * 60;
  return { startHour, startAbs, endAbs: startAbs + Number(duration) * 60 };
}
function shiftTimeLockError(date, duration, shift, ms) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return 'escolha a data do plantão';
  const now = saoPauloParts(ms == null ? nowMs() : ms);
  const todayDays = Math.floor(Date.parse(now.date + 'T12:00:00Z') / 86400000);
  const nowAbs = todayDays * 1440 + now.minutes;
  const w = shiftWindow(date, duration, shift);
  if (nowAbs < w.endAbs) return null; // futuro ou turno vigente: pode pedir
  if (Number(duration) === 24) return '🕐 Esse plantão de 24h já terminou (7h às 7h do dia seguinte). Escolha outra data.';
  return shift === 'night'
    ? '🌙 Esse plantão da NOITE já terminou (19h às 7h). Escolha outra data.'
    : '☀️ Esse plantão do DIA já terminou (7h às 19h). Hoje ainda dá o da NOITE (19h às 7h) ou escolha amanhã.';
}
function computePrice(settings, place, duration, level, shift) {
  const key = duration === 24 ? 'h24' : (shift === 'night' ? 'night12' : 'day12');
  if (place === 'hospital') return settings.hospital[key];
  const map = { independente: 'independente', semi: 'semi', dependente: 'dependente' };
  const lvl = map[level];
  if (!lvl) return null;
  return settings.home[lvl][key];
}
// 24h em TRES modos (Bruno 2026-12-14):
// A) full_now: entra agora e fica 24h inteiras, sai no mesmo horario do
//    outro dia. So pedir das 07h as 22h (saida no maximo 22h, nunca
//    madrugada). B) proportional: entra agora ate 07h, fracao do preco.
// C) scheduled: agendado 07h->07h, preco tabela.
// 12h continua valor cheio, sem proporcional.
function spDateMs(date, hour) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], hour + 3, 0, 0); // SP = UTC-3
}
function addDaysStr(date, days) {
  return new Date(Date.parse(date + 'T12:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}
function fmtHours(minutes) {
  const h = minutes / 60;
  const txt = (Math.round(h * 10) / 10).toString().replace('.', ',').replace(',0', '');
  return txt + 'h';
}
function h24Plan(mode, date, ms) {
  const now = ms == null ? nowMs() : ms;
  const parts = saoPauloParts(now);
  if (mode === 'full_now') {
    if (parts.minutes < 7 * 60 || parts.minutes > 22 * 60) return { error: '🕐 O 24h cheio entrando agora só pode ser pedido até às 22h (para ninguém sair de madrugada). Agora escolha: proporcional até às 7h da manhã, ou agendar as 24h inteiras começando às 7h.' };
    const hh = String(Math.floor(parts.minutes / 60)).padStart(2, '0'), mm = String(Math.floor(parts.minutes % 60)).padStart(2, '0');
    return { mode, date: parts.date, startsAt: now, endsAt: now + 24 * 3600000, minutes: 1440,
      windowLabel: '24h cheias · agora (' + hh + ':' + mm + ') até ' + hh + ':' + mm + ' de amanhã' };
  }
  if (mode === 'proportional') {
    const endDate = parts.minutes < 7 * 60 ? parts.date : addDaysStr(parts.date, 1);
    const endsAt = spDateMs(endDate, 7);
    const minutes = Math.max(1, Math.round((endsAt - now) / 60000));
    return { mode, date: parts.date, startsAt: now, endsAt, minutes,
      windowLabel: '24h proporcional · agora até 07h (' + fmtHours(minutes) + ')' };
  }
  const startsAt = spDateMs(date, 7);
  if (startsAt == null) return { error: 'escolha a data do plantão de 24h agendado' };
  if (startsAt <= now) return { error: '🕐 O 24h agendado começa às 7h da manhã. Para hoje esse horário já passou — escolha amanhã ou use o 24h proporcional entrando agora.' };
  return { mode: 'scheduled', date, startsAt, endsAt: startsAt + 24 * 3600000, minutes: 1440,
    windowLabel: '24h agendado · 07:00–07:00 (24h inteiras)' };
}
function effectiveMinutes(order) {
  return Number(order && order.effectiveMinutes) > 0 ? Number(order.effectiveMinutes) : Number(order.duration || 12) * 60;
}
function durationLabel(order) {
  if (isCleaningOrder(order)) return 'Faxina · ' + (CLEANING_SIZES[order.cleaningSize] || 'casa');
  if (order && order.h24Mode === 'proportional') return fmtHours(effectiveMinutes(order)) + ' proporcional (até 07h)';
  if (order && order.h24Mode === 'full_now') return '24h cheias (entra agora)';
  if (order && order.h24Mode === 'scheduled') return '24h agendado';
  return Number(order && order.duration || 12) + 'h';
}
const TERMS_VERSION = '2027-01-01.2';
const TERMS_COMMON = [
  'TERMOS DE USO DO CUIDAGO — versão 01/01/2027 (atualização 2).',
  '1. O que é o CuidaGo: o CuidaGo, serviço da Prepara Téc (CNPJ 64.998.640/0001-15), é uma plataforma de tecnologia de intermediação que conecta cliente/família, cuidador, faxineiro, motorista/motoqueiro, loja/farmácia e locador de camas e utensílios hospitalares, com pedidos, comunicação, registro, rastreio quando autorizado e pagamento pelo provedor conectado (Asaas). A Prepara Téc/CuidaGo é intermediária: não presta diretamente o cuidado nem a faxina, não conduz veículo, não vende o produto da loja parceira, não é dona nem locadora das camas/utensílios anunciados (são do locador cadastrado) e não é empregadora de cuidador, faxineiro, motorista ou motoqueiro. Cuidador, faxineiro, motorista e motoqueiro atuam como profissionais autônomos, por indicação/intermediação da plataforma, sem vínculo empregatício com a Prepara Téc (CNPJ 64.998.640/0001-15): não há subordinação, habitualidade obrigatória nem exclusividade — cada profissional decide se fica online, quais chamados aceita ou recusa e pode trabalhar também por outros meios, respondendo pelos próprios atos, pela sua conduta profissional e pelas suas obrigações fiscais e previdenciárias. Esta cláusula registra a forma de trabalho combinada; se na prática a relação for exercida de outro modo, prevalece o que a lei determinar.',
  '2. Limites honestos: estes termos organizam as responsabilidades entre as partes. Eles não retiram direitos previstos em lei, inclusive do consumidor, e não afastam a responsabilidade da plataforma por falha própria dela (por exemplo, erro de cobrança ou de funcionamento comprovado do app). Em emergência com risco de vida, ligue 192 (SAMU) e, se preciso, 190/193.',
  '3. Transporte é escolha de quem pede: quando cliente/família, cuidador ou faxineiro chama moto ou carro pelo app, é um serviço de transporte escolhido por ele, prestado pelo motorista/motoqueiro autônomo que aceita a corrida. A empresa não conduz o veículo, não controla o trânsito e não garante que nunca haverá acidente, atraso ou imprevisto. Acidente de trânsito é responsabilidade de quem conduzia, de terceiros envolvidos e do seguro aplicável, conforme a lei e a apuração das autoridades. Isso não exclui direitos legais de quem sofreu o dano.',
  '4. Pagamento sempre antes, sem pagar depois: plantão, faxina, corrida de carro/moto, entrega, farmácia e loja só são liberados depois do pagamento confirmado da estimativa/valor mostrado, por Pix ou cartão (crédito já existente na carteira/app, quando aceito, também é pagamento antecipado). Não existe pagar na hora, na entrega, no fim da corrida/plantão/faxina ou depois. Se a espera do idoso passar da estimativa paga, a família precisa autorizar e pagar a extensão antes de o motorista continuar esperando além do tempo pago; extensão só vale após confirmação do pagamento. Cancelamento e estorno seguem a regra mostrada na tela no momento do pedido (por exemplo, antes da coleta/chegada, durante o plantão proporcional ao tempo trabalhado, ou crédito no app quando essa opção for escolhida). Prazos de estorno dependem do banco/provedor de pagamento. Para quem recebe (cuidador, faxineiro, motorista/motoqueiro e loja/farmácia): pagamento em Pix cai imediato na conclusão do plantão/faxina/corrida/pedido; pagamento em cartão cai em até 2 dias úteis, porque o cartão leva esse prazo para liberar o dinheiro — a forma de pagamento de cada chamado aparece destacada antes do aceite. No cartão parcelado, os juros do parcelamento são do cliente e aparecem antes de pagar (valor do serviço, juros, total e valor de cada parcela); à vista e no Pix não há juros de parcelamento. Se você autorizar salvar o cartão, o provedor de pagamento (Asaas) guarda um token seguro para pagamento com um toque; o CuidaGo não guarda número nem CVV do cartão e você pode remover o cartão salvo na Conta quando quiser. No plantão, feriado tem acréscimo automático configurado pela Gestora (padrão +30%) e 24 e 25 de dezembro e 31 de dezembro e 1º de janeiro têm acréscimo especial (padrão +50%, sem somar com o de feriado), cobrado só sobre as horas do plantão que caírem dentro dessas datas, proporcional às horas; na faxina, 24 e 25 de dezembro e 31 de dezembro e 1º de janeiro têm acréscimo padrão de +30%; o valor final aparece antes do pagamento e a divisão padrão é 75% para o cuidador e 25% para a Prepara Téc no plantão, e 78% para o faxineiro e 22% para a Prepara Téc na faxina, salvo alteração mostrada na tela.',
  '5. Dados e localização: seus dados e documentos devem ser verdadeiros. A localização (GPS) é usada para mostrar proximidade, chegada, rastreio da corrida/plantão e segurança, quando você autoriza e enquanto o app está em uso/online/em corrida. Não compartilhe telefone nem combine por fora para burlar a comissão do app; isso pode gerar bloqueio da conta.',
  '6. Identidade e documentos: no cadastro, a foto do rosto deve ser tirada na hora pela câmera do app (não da galeria) e os documentos pedidos são conferidos automaticamente pelo conteúdo legível (nome e número, quando houver). Documento errado, ilegível ou de outra pessoa bloqueia a conclusão/troca até enviar o documento correto. Essa conferência reduz fraude, mas não é garantia absoluta de autenticidade; a Gestora pode pedir nova foto/documento e bloquear cadastro falso.',
  '7. Conduta: respeito, sigilo das informações do idoso e da família, nada de itens proibidos (drogas, armas, dinheiro vivo para transporte, produtos ilícitos) e nada de discriminação ou assédio. Cuidador, faxineiro, motorista e motoqueiro com cadastro e documentos obrigatórios completos são liberados automaticamente para trabalhar, sem esperar aprovação prévia; a Gestora confere os cadastros e pode bloquear, suspender ou excluir quem descumprir estes termos ou enviar dado/documento errado, sem apagar o histórico financeiro já registrado.',
  '8. Contrato direto e ocorrência: cada plantão, faxina, corrida, entrega, compra, locação ou missão aceita forma um contrato direto entre contratante (família/cliente/empresa/loja) e o profissional/loja/locador que aceita, registrado no app com partes, serviço, endereço, data/hora, valor e versão destes termos. O CuidaGo é o intermediador tecnológico desse contrato, não a parte que executa o serviço. Quem pratica ato ilícito ou causa dano responde por ele; contratante responde pelo local, pelas informações e pela contratação que faz; profissional responde pela execução e pela própria conduta. Em ocorrência (furto, dano, acidente, violência ou qualquer crime), acione as autoridades (190; 192 em emergência de saúde), preserve provas e registre no app/suporte o quanto antes. A plataforma coopera com autoridades e com as partes na forma da lei, fornecendo os registros do chamado quando houver base legal ou ordem competente.',
  '9. Habitualidade: usar o mesmo profissional de forma contínua, com escala fixa, horário imposto e subordinação — dentro ou fora do app — pode caracterizar vínculo de emprego de quem contrata assim, conforme a lei. Quem quer relação contínua deve formalizar a contratação como a lei manda; o app é para chamados avulsos intermediados, sem exclusividade.',
  '10. Suspensão e bloqueio: a Gestora pode suspender ou bloquear conta com dado/documento falso, ocorrência grave, descumprimento destes termos ou risco a terceiros, registrando motivo, data e hora. Suspensão não apaga histórico financeiro nem registros de chamados já feitos. A pessoa pode apresentar sua versão pelo suporte; a reativação depende de conferência.',
  '11. Dados pessoais e documentos (LGPD): documentos de identidade, selfie ao vivo, certificado, CNH, atestado e foto da empresa são coletados para cadastro, verificação e segurança, ficam guardados com acesso restrito à Gestora e ao próprio titular, não são expostos publicamente e são mantidos enquanto a conta existir e pelo prazo necessário para cumprir obrigações legais e defender direitos. O aceite destes termos fica registrado com versão, data/hora, IP e aparelho/navegador, para prova da contratação. Você pode pedir acesso, correção ou exclusão dos seus dados pelo suporte, respeitados os prazos legais de guarda.',,
  '12. Maioridade e antecedentes: o CuidaGo é só para maiores de 18 anos; ao aceitar, você declara ser maior de idade e capaz. Para funções de confiança com acesso a residência, idoso, criança, valores ou passageiro (cuidador, faxina, motorista/motoqueiro e missões equivalentes), você autoriza a conferência de identidade e do atestado/certificado de bons antecedentes que você enviar, com a finalidade exclusiva de verificação de cadastro e segurança, acesso restrito à Gestora e guarda conforme a Política de Privacidade. Documento falso, de outra pessoa ou vencido autoriza suspensão e exclusão.',
  '13. Validade e revalidação: CNH, atestado, certificado e demais documentos devem estar válidos durante todo o uso. A plataforma pode pedir reenvio/revalidação periódica (em regra a cada 12 meses, ou antes se o documento vencer) e suspender novos chamados de quem não regularizar no prazo avisado no app, sem apagar histórico financeiro.',
  '14. Ocorrência, SOS e provas: em emergência ligue 190/192/193 primeiro. Depois registre a ocorrência no app (botão de ocorrência/SOS), que gera protocolo com data e hora. Guarde fotos, mensagens e comprovantes e não apague registros do chamado. O registro no app não substitui boletim de ocorrência nem atendimento médico.',
  '15. Suspensão e defesa: em risco grave, fraude ou documento irregular, a suspensão pode ser preventiva e imediata. Nos demais casos e sempre que possível, a pessoa é avisada do motivo e pode apresentar sua versão/defesa pelo app ou suporte em até 5 dias corridos; a decisão e a defesa ficam registradas. Suspensão não é condenação pública.',
  '16. Habitualidade reforçada: mais de 2 dias por semana com o mesmo profissional na mesma residência, ou missão repetida como quadro fixo na mesma empresa, acende alerta de habitualidade no app. Quem contrata assim deve buscar orientação e formalizar como a lei manda (inclusive LC 150/2015 no trabalho doméstico); o alerta não cria nem afasta vínculo por si só.',
  '17. Comprovante e retenção: cada serviço gera comprovante/registro no app com partes, serviço, data, endereço, valor e versão dos termos. Registros de aceite, serviço, pagamento e ocorrência são guardados pelo prazo necessário a obrigações legais e defesa de direitos; pedidos LGPD de acesso, correção ou exclusão podem ser feitos no app/suporte, respeitada a guarda legal obrigatória.'
].join('\n');
const TERMS_BY_ROLE = {
  family: TERMS_COMMON + '\n' + [
    'TERMOS DO CLIENTE/FAMÍLIA:',
    '7. Você responde pelas informações do pedido (endereço, estado do idoso, remédios, alergias, cadeira de rodas, acompanhante) e pelas condições seguras do local. O cuidado em si é prestado pelo cuidador que aceita o plantão; a família deve conferir identidade, acompanhar os relatórios e comunicar qualquer problema pelo app/suporte.',
    '8. Idoso só viaja de CARRO, nunca de moto. Informe se ele usa cadeira de rodas, se precisa de ajuda para embarcar e se vai acompanhante/cuidador junto. Se escolher transporte de carro ou entrega de moto/carro, vale a cláusula 3: é serviço escolhido por você, conduzido pelo motorista/motoqueiro; acidente é responsabilidade do condutor/terceiros/seguro, sem excluir seus direitos legais.',
    '9. Na compra em loja/farmácia, quem responde pelo produto (qualidade, validade, embalagem, nota e informações) é a loja. Depois que o condutor coleta, a guarda da mercadoria é dele até a entrega com foto e nome de quem recebeu. Confira na entrega e avise pelo app se algo vier errado, quebrado ou faltando.',
    '10. Cuidador favorito: se você pedir direto para um favorito, ele recebe primeiro depois do pagamento confirmado. Se ele já estiver em outro plantão no mesmo horário, recusar, estiver indisponível ou não responder em 30 minutos, o pedido passa automaticamente para outros cuidadores, sem novo pedido e sem pagar de novo. Isso não garante que o favorito aceitará.',
    '11. Lembrete de remédio é opcional: você pode informar medicamento, dose, instruções e horário para o cuidador ser avisado e marcar como dado. Você responde por conferir nome, dose e horário com a receita/orientação do profissional de saúde. O lembrete ajuda a não esquecer, mas não substitui receita, conferência da embalagem nem atendimento de emergência (192).',
    '12. Lojinha da Prepara Téc: retirar no local não tem taxa e pode ter dia/horário agendados no pedido; a confirmação do horário depende do pagamento confirmado e da separação do pedido. Na entrega, a taxa é calculada pela localidade/distância e mostrada antes do pagamento; confira endereço, produtos, taxa e total antes de pagar.',
    '13. Faxina: ao pedir faxina, escolha o tamanho da casa (pequena, média ou grande) e escreva na observação o que precisa. O preço do tamanho escolhido aparece antes de pagar e o chamado só libera para faxineiros depois do pagamento confirmado. A faxina é prestada pelo faxineiro autônomo que aceita; confira identidade na chegada e comunique qualquer problema pelo app. Informe tamanho real da casa: tamanho errado pode gerar ajuste combinado pelo app/suporte antes do início.',
    '14. Ciência sobre o profissional: ao aceitar estes termos, a família/cliente declara saber que o cuidador (e também faxineiro e motorista/motoqueiro) NÃO tem vínculo empregatício com a Prepara Téc (CNPJ 64.998.640/0001-15). É profissional autônomo, indicado/intermediado pela plataforma CuidaGo, sem subordinação, habitualidade obrigatória ou exclusividade com a empresa, e responde pelos próprios atos e pela sua conduta no plantão/corrida. A plataforma faz a intermediação tecnológica, o registro e o pagamento pelo app; ela não é a empregadora do profissional. Se a família passar a contratar o mesmo profissional de forma contínua e direta, fora do app, essa relação passa a ser dela com o profissional, com as responsabilidades que a lei prevê para esse caso.',
    '15. Locação de camas e utensílios hospitalares: ao alugar cama hospitalar, cadeira de rodas, cadeira de banho ou outro utensílio pelo app, quem aluga, entrega, monta, mantém e retira o item é o locador cadastrado — a Prepara Téc/CuidaGo é só a intermediária tecnológica que mostra o item, recebe o pagamento pelo app e repassa a parte do locador. O preço mensal mostrado já é o total que você paga; o pagamento é sempre antes, por Pix ou cartão, e o contato com o locador abre no app depois do pagamento confirmado. Confira o item na entrega (estado, limpeza e funcionamento), combine a retirada pelo chat do app e avise pelo app qualquer defeito ou dano. Dano causado pelo mau uso durante a locação pode ser cobrado pelo locador, com registro pelo app/suporte.',
  ].join('\n'),
  caregiver: TERMS_COMMON + '\n' + [
    'TERMOS DO CUIDADOR:',
    '7. Você responde pelo cuidado prestado: conduta, técnica, pontualidade, sigilo, respeito ao idoso, à família e aos bens da residência/hospital, e pelos seus documentos (certificado e atestado de bons antecedentes verdadeiros e atualizados). Sem vínculo empregatício: você é profissional autônomo, indicado/intermediado pela plataforma, e não é empregado da Prepara Téc (CNPJ 64.998.640/0001-15) nem da família pelo simples uso do app. Não há subordinação, habitualidade obrigatória nem exclusividade: você decide quando ficar online, aceita ou recusa cada plantão e pode prestar serviços por outros meios. Ao aceitar um plantão, você assume cumprir aquele compromisso (horário, local e cuidado combinados) e responde pelos seus atos, pela sua conduta e pelas suas obrigações fiscais e previdenciárias (como INSS e impostos, quando aplicáveis).',
    '8. Transporte até o plantão é opcional e escolhido por você: ao aceitar um plantão, você pode chamar moto ou carro do CuidaGo, com preço mostrado antes, ou ir por conta própria. Se chamar, vale a cláusula 3: quem conduz é o motorista/motoqueiro; acidente de trânsito é responsabilidade do condutor/terceiros/seguro, e a empresa não se responsabiliza por conduzir veículo que ela não conduz — sem excluir direitos previstos em lei.',
    '9. Não compartilhe telefone da família nem combine plantão por fora para burlar a comissão. Em emergência, ligue 192 (SAMU), acione o SOS do app e avise a família.',
    '10. Lembrete de remédio: quando a família cadastrar, o app avisa no horário informado. Confira medicamento, dose e instruções com a embalagem/receita disponível e marque como dado somente depois de administrar. Se houver dúvida, divergência ou reação do idoso, não administre por conta própria: fale com a família pelo app e, em emergência, ligue 192.',
  ].join('\n'),
  cleaner: TERMS_COMMON + '\n' + [
    'TERMOS DO FAXINEIRO:',
    '7. Você responde pela faxina prestada: conduta, pontualidade, sigilo, respeito à família e aos bens da residência, e pelo seu atestado de bons antecedentes verdadeiro e atualizado. Não é pedido certificado de faxina. Sem vínculo empregatício: você é profissional autônomo, indicado/intermediado pela plataforma, e não é empregado da Prepara Téc (CNPJ 64.998.640/0001-15) nem da família pelo simples uso do app. Não há subordinação, habitualidade obrigatória nem exclusividade: você decide quando ficar online, aceita ou recusa cada faxina e pode prestar serviços por outros meios. Ao aceitar uma faxina, você assume cumprir aquele compromisso (horário, local e tamanho de casa combinados) e responde pelos seus atos, pela sua conduta e pelas suas obrigações fiscais e previdenciárias (como INSS e impostos, quando aplicáveis).',
    '8. Transporte até o local da faxina é opcional e escolhido por você: ao aceitar, você pode chamar moto ou carro do CuidaGo, com preço mostrado antes e destino automático no endereço da faxina, ou ir por conta própria. Se chamar, vale a cláusula 3: quem conduz é o motorista/motoqueiro; acidente de trânsito é responsabilidade do condutor/terceiros/seguro, sem excluir direitos previstos em lei.',
    '9. Não compartilhe telefone da família nem combine faxina por fora para burlar a comissão. Avise pelo app qualquer dano, item quebrado ou problema encontrado na casa.',
  ].join('\n'),
  transport: TERMS_COMMON + '\n' + [
    'TERMOS DO MOTORISTA/MOTOQUEIRO:',
    '7. Atestado de bons antecedentes obrigatório: motorista e motoqueiro só concluem o cadastro e só ficam online/aceitam corridas com foto legível ou PDF do atestado enviado no app; a Gestora pode ver/conferir o documento e bloquear quem enviar documento falso, vencido quando houver prazo, ou de outra pessoa. Sem vínculo empregatício: você é profissional autônomo, indicado/intermediado pela plataforma, e não é empregado da Prepara Téc (CNPJ 64.998.640/0001-15). Não há subordinação, habitualidade obrigatória nem exclusividade: você decide quando ficar online, aceita ou recusa cada corrida e pode trabalhar por outros meios, respondendo pelos seus atos e pelas suas obrigações fiscais e previdenciárias. Você responde pela sua condução: CNH válida na categoria do veículo, documentos do veículo em dia, manutenção, combustível, multas, infrações e obediência às leis de trânsito. Com cadastro e documentos obrigatórios completos, sua liberação é imediata para ficar online e trabalhar, sem esperar OK da Gestora; ela pode bloquear/excluir depois se algo estiver errado. Você só recebe corrida do veículo que cadastrou (moto, carro ou ambos).',
    '8. Acidente, dano a passageiro, a terceiros ou ao veículo, causado pela sua condução, é responsabilidade sua e do seu seguro, conforme a lei. A Prepara Téc/CuidaGo não conduz seu veículo e não responde por ato de trânsito que não praticou, sem excluir direitos legais das vítimas nem responsabilidade da plataforma por falha própria dela.',
    '9. Mercadoria sob sua guarda: do momento da coleta (com foto) até a entrega (foto + nome de quem recebeu), você responde por extravio, queda, quebra, dano, troca ou entrega para a pessoa errada, e deve ressarcir o prejuízo comprovado. Confira a embalagem na coleta e recuse item proibido, vazando, sem embalagem ou diferente do pedido, avisando pelo app.',
    '10. Nunca transporte idoso/pessoa doente de moto — idoso só de carro. Não compartilhe telefone nem combine corrida por fora para burlar a comissão. Mantenha GPS ligado durante a corrida e trate passageiro, família e loja com respeito.',
  ].join('\n'),
  pharmacy: TERMS_COMMON + '\n' + [
    'TERMOS DA LOJA/FARMÁCIA PARCEIRA:',
    '7. Sua loja responde pelo produto que vende: qualidade, procedência, validade, conservação, embalagem segura, preço, estoque, informações do anúncio e nota/documento fiscal quando exigido. Remédio só com as exigências legais (receita quando obrigatória).',
    '8. Entrega ao condutor: ao entregar o pedido ao motorista/motoqueiro, confira se é o condutor certo do pedido (nome/placa/código mostrado no app) e só libere para ele, registrando a coleta. A loja fica ciente de que, depois da coleta registrada, a guarda da mercadoria passa ao condutor até a entrega; antes da coleta, e se entregar para a pessoa errada, a responsabilidade é da loja.',
    '9. Preço fixo e comissão: ao cadastrar produto, a loja informa quanto quer RECEBER (valor líquido). O app calcula um único preço fixo para o cliente embutindo a taxa fixa configurada (padrão de 15%): preço do cliente = líquido ÷ (1 − comissão). Exemplo: líquido de R$ 100,00 vira preço fixo de R$ 117,65, igual na retirada, na entrega própria e na entrega CuidaGo; a loja recebe os R$ 100,00 do produto e o CuidaGo fica com R$ 17,65. A entrega é separada do preço do produto: na entrega CuidaGo, a taxa pela distância é cobrada à parte do cliente e dividida entre entregador e CuidaGo; na entrega própria, não há taxa de entrega do CuidaGo no pedido e a loja responde pela sua entrega e pelo seu entregador. Não combine venda por fora com cliente vindo do app para burlar a comissão.',
  ].join('\n'),
  rental: TERMS_COMMON + '\n' + [
    'TERMOS DO LOCADOR DE CAMAS E UTENSÍLIOS HOSPITALARES:',
    '7. O que você aluga é seu: cama hospitalar (manual ou elétrica), cadeira de rodas, cadeira de banho e outros utensílios anunciados são de sua propriedade/responsabilidade. A Prepara Téc/CuidaGo é intermediária tecnológica: mostra seus itens no app, recebe o pagamento da família pelo provedor conectado (Asaas) e repassa a sua parte. Ela não é dona do item, não é locadora, não entrega, não monta e não é sua empregadora — você atua como autônomo/empresa locadora, sem vínculo empregatício, subordinação ou exclusividade, e responde pelos seus atos e pelas suas obrigações fiscais.',
    '8. Suas responsabilidades: entregar, montar/instalar, orientar o uso básico, manter, consertar ou trocar item com defeito e retirar ao fim da locação, tudo por sua conta, nas cidades/bairros que você cadastrou. O item deve ir limpo, higienizado, revisado e funcionando, com foto e descrição verdadeiras no anúncio. Dano, defeito, atraso de entrega/retirada e acidente causado pelo item ou pela sua entrega/montagem são responsabilidade sua, sem excluir direitos previstos em lei.',
    '9. Preço e comissão: ao cadastrar o item, você informa quanto quer RECEBER por mês (valor líquido). O app calcula o preço da família embutindo a taxa configurada pela Gestora (padrão de 15%): preço da família = líquido ÷ (1 − comissão). Exemplo: você quer R$ 300,00/mês, a família vê e paga R$ 352,94/mês, você recebe os R$ 300,00 e o CuidaGo fica com R$ 52,94. A família paga sempre antes, por Pix ou cartão; você só recebe a chamada e o contato da família depois do pagamento confirmado. Pagamento em Pix cai imediato na entrega confirmada no app; cartão cai em até 2 dias úteis (antecipação Asaas). PAGAMENTO SOMENTE DENTRO DO APLICATIVO CuidaGo: quando a locação for pelo CuidaGo, não existe pagamento por fora — nem aluguel, nem caução, nem entrega, nem taxa, nem renovação; não peça nem receba dinheiro, Pix direto ou qualquer valor fora do app, e não combine locação por fora com cliente vindo do app para burlar a comissão.',
    '10. Cadastro e aprovação: seu cadastro e seus itens só aparecem para a família depois da aprovação da Gestora, que pode recusar, pausar ou excluir locador/item com dado falso, item em mau estado ou descumprimento destes termos. Ao aceitar um pedido pago, você assume entregar no endereço e na data combinados pelo chat do app; se não puder, recuse no app para o valor voltar à família. Dano ao item pelo mau uso da família deve ser registrado com foto pelo app/suporte para cobrança combinada, sem reter bem da família.',
  ].join('\n'),
  company: TERMS_COMMON + '\n' + [
    'TERMOS DA EMPRESA — MISSÕES 5x2 (supermercado, padaria e outras):',
    '7. Como funciona: sua empresa lança a missão (função, dia, carga horária, local e o valor que ela define) e PAGA ANTES, por Pix ou cartão. A missão só aparece para os trabalhadores depois do pagamento confirmado — não existe pagar depois, na hora ou no fim. Ao lançar, a tela mostra o total que a empresa paga e o valor que o trabalhador recebe na conclusão; a diferença é a remuneração da plataforma pela intermediação, já incluída no total, sem cobrança escondida depois.',
    '8. Quem trabalha: o trabalhador que aceita é profissional autônomo intermediado pela plataforma, sem vínculo empregatício com a Prepara Téc pelo simples uso do app. Se sua empresa passar a usar a mesma pessoa de forma contínua e direta (escala fixa 5x2, subordinação, horário imposto), essa relação pode ser reconhecida como emprego pela lei — a responsabilidade trabalhista dessa contratação contínua é da empresa, que deve formalizar como manda a lei. A plataforma não é empregadora do trabalhador nem da sua empresa.',
    '9. Suas responsabilidades: informações verdadeiras da missão (função, local, horário e tarefas), ambiente seguro, equipamentos e instruções do trabalho, respeito ao trabalhador e conferência da conclusão no app. Cancelamento antes do aceite devolve o valor (estorno no provedor ou crédito no app); depois do aceite, fale com a Gestora. Não combine missão por fora com trabalhador vindo do app para burlar a comissão.',
    '10. Cadastro e aprovação: sua empresa passa pela aprovação da Gestora antes de lançar missões. CNPJ e dados devem ser verdadeiros; a Gestora pode pausar ou excluir empresa com dado falso ou descumprimento destes termos, sem apagar o histórico financeiro já registrado.',
    '11. Forma de trabalho e responsabilidade pelo que acontece na missão: ao se cadastrar e ao lançar cada missão, a empresa declara que a forma de trabalho é aquela que ELA oferece e descreve na missão (função, tarefas, local, dia, carga horária, equipamentos e instruções), e que a execução é realizada pelo trabalhador autônomo que aceita. O CuidaGo/Prepara Téc é apenas a plataforma intermediadora tecnológica: aproxima empresa e trabalhador, registra a missão e processa o pagamento pelo provedor conectado; não dirige o trabalho dentro da empresa, não supervisiona a execução no local e não é empregadora do trabalhador. Ocorrências dentro do trabalho — como furto, dano a bens, quebra, acidente, conduta inadequada, descumprimento de instrução ou qualquer ato praticado no local — são responsabilidade de quem as praticou e, conforme o caso e a lei, da empresa que ofereceu e conduziu aquele trabalho no seu estabelecimento (ambiente, equipamentos, instruções e fiscalização do local são dela) e/ou do trabalhador que executou a missão, que responde pelos próprios atos. A empresa deve registrar a ocorrência no app/suporte, guardar provas (fotos, câmeras, testemunhas) e acionar as autoridades quando cabível (190 em crime/emergência). Esta cláusula organiza a responsabilidade entre as partes e não exclui responsabilidade que a lei imponha de forma inderrogável à plataforma por falha própria dela (por exemplo, erro de cobrança ou de funcionamento comprovado do app), nem direitos previstos em lei.',
    '12. Aceite registrado: ao marcar o aceite no cadastro, a empresa aceita esta versão dos termos; o aceite fica registrado com versão, data e hora, visível na Gestora.',
  ].join('\n'),
  worker: TERMS_COMMON + '\n' + [
    'TERMOS DO TRABALHADOR — MISSÕES 5x2 (empacotador, caixa, repositor, faxina, estoquista e outras funções):',
    '7. Como funciona: você só vê missão JÁ PAGA pela empresa (Pix ou cartão, sempre antes). Na missão aparece quanto VOCÊ recebe; ao concluir e a empresa confirmar no app, o repasse cai na sua carteira: Pix imediato, cartão em até 2 dias úteis (antecipação Asaas). Você aceita ou recusa cada missão livremente, sem exclusividade e sem obrigação de aceitar escala.',
    '8. Sem vínculo empregatício com a Prepara Téc: você é profissional autônomo, intermediado pela plataforma, e responde pelos seus atos, pela sua conduta no local e pelas suas obrigações fiscais e previdenciárias (INSS e impostos, quando aplicáveis). Se uma empresa passar a te usar de forma contínua e direta, essa relação é entre você e ela, com os direitos que a lei prevê para esse caso.',
    '9. Ao aceitar uma missão, você assume cumprir aquele compromisso (dia, horário, local e função combinados). Avise pelo app se algo impedir. Não compartilhe contato para combinar missão por fora burlando a comissão, e trate equipe e clientes da empresa com respeito.',
    '10. Forma de trabalho e responsabilidade pelo que acontece na missão: ao se cadastrar e ao aceitar cada missão, você declara que a forma de trabalho é aquela que a empresa oferece e descreve na missão (função, tarefas, local, dia e carga horária) e que a execução é realizada por você, profissional autônomo. O CuidaGo/Prepara Téc é apenas a plataforma intermediadora tecnológica: aproxima você e a empresa, registra a missão e processa o pagamento pelo provedor conectado; não dirige o seu trabalho dentro da empresa, não supervisiona a execução no local e não é sua empregadora. Ocorrências dentro do trabalho — como furto, dano a bens, quebra, acidente, conduta inadequada ou descumprimento de instrução — são responsabilidade de quem as praticou e, conforme o caso e a lei, da empresa que ofereceu e conduziu aquele trabalho no estabelecimento dela e/ou de você, que responde pelos seus próprios atos e pela sua conduta. Se algo acontecer, registre no app/suporte, guarde provas e acione as autoridades quando cabível (190 em crime/emergência; 192 em emergência de saúde). Esta cláusula organiza a responsabilidade entre as partes e não exclui responsabilidade que a lei imponha de forma inderrogável à plataforma por falha própria dela (por exemplo, erro de cobrança ou de funcionamento comprovado do app), nem direitos previstos em lei.',
    '11. Aceite registrado: ao marcar o aceite no cadastro, você aceita esta versão dos termos; o aceite fica registrado com versão, data e hora, visível na Gestora.',
  ].join('\n'),
};
function termsForRole(role) {
  const key = ['courier','driver','transport'].includes(role) ? 'transport' : (TERMS_BY_ROLE[role] ? role : 'family');
  return { version: TERMS_VERSION, role: key, text: TERMS_BY_ROLE[key] };
}
function vehicleTypesOf(u) {
  if (!u) return [];
  if (Array.isArray(u.vehicleTypes) && u.vehicleTypes.length) return u.vehicleTypes.filter(v => ['moto','car'].includes(v));
  if (u.role === 'courier') return ['moto'];
  if (u.role === 'driver') return ['car'];
  return [];
}
function canDrive(u, vehicleType) { return vehicleTypesOf(u).includes(vehicleType); }
function plateFor(u, vehicleType) {
  return (u && u.plates && u.plates[vehicleType]) || (u && u.plate) || '—';
}

function clientIp(req){ const f=String((req&&req.headers&&req.headers['x-forwarded-for'])||'').split(',').map(x=>x.trim()).filter(Boolean).pop()||''; return (f||(req&&req.socket&&req.socket.remoteAddress)||'').replace(/^::ffff:/,'')||null; }
function recordTermsAcceptance(u, req, origin){
  const t=termsForRole(u.role); const at=Date.now();
  const rec={ version:TERMS_VERSION, role:t.role, at, origin:origin||'cadastro',
    ip:clientIp(req), userAgent:String((req&&req.headers&&req.headers['user-agent'])||'').slice(0,300)||null,
    textSha256:crypto.createHash('sha256').update(t.text).digest('hex') };
  u.termsAcceptedAt=at; u.termsVersion=TERMS_VERSION;
  u.termsHistory=[...(u.termsHistory||[]), rec].slice(-20);
  return rec;
}
function verificationDocsOf(u){
  const docs=[];
  if(u.photo) docs.push('selfie-ao-vivo');
  if((u.documents||[]).some(d=>d.dataUrl)) docs.push('documento-identidade');
  if(u.certPhoto) docs.push('certificado-cuidador');
  if(u.cnhPhoto||(u.documents||[]).some(d=>d.type==='cnh'&&d.dataUrl)) docs.push('cnh');
  if(u.backgroundCheck&&u.backgroundCheck.dataUrl) docs.push('atestado-bons-antecedentes');
  if(u.companyPhoto) docs.push('foto-empresa');
  if(u.storeLogo) docs.push('logo-loja');
  return docs;
}
function ensureVerification(u){
  if(!u.verification||typeof u.verification!=='object'){
    u.verification={ status:'pendente_conferencia_gestora', docs:verificationDocsOf(u),
      updatedAt:u.createdAt||Date.now(), reviewedBy:null, reviewedAt:null, note:null, audit:[],
      deadlineAt:(u.createdAt||Date.now())+30*86400000, revalidateAt:null };
  } else { u.verification.docs=verificationDocsOf(u); }
  return u.verification;
}
function stampServiceContract(obj, kind, contractor){
  if(!obj||obj.contractSnapshot) return obj;
  obj.contractSnapshot={ kind, createdAt:Date.now(), termsVersion:TERMS_VERSION,
    contractorId:contractor?contractor.id:(obj.familyId||obj.companyId||obj.customerId||obj.clientId||null),
    contractorName:contractor?contractor.name:(obj.familyName||obj.companyName||obj.customerName||null),
    professionalId:obj.caregiverId||obj.workerId||obj.driverId||obj.courierId||obj.pharmacyId||obj.storeId||null,
    professionalName:obj.caregiverName||obj.workerName||obj.driverName||null,
    service:obj.service||obj.type||obj.functionName||obj.workerProfession||kind,
    address:obj.address||obj.destinationAddress||obj.pickupAddress||obj.companyAddress||null,
    scheduledAt:obj.scheduledAt||obj.date||obj.startAt||obj.createdAt||null,
    total:obj.total??obj.price??obj.amount??obj.value??null,
    acceptedByContractorAt:Date.now(), acceptedByProfessionalAt:null };
  return obj;
}
function stampContractAcceptance(obj, professional){
  if(!obj) return;
  if(!obj.contractSnapshot) stampServiceContract(obj,'servico',null);
  const c=obj.contractSnapshot;
  if(professional){ c.professionalId=professional.id; c.professionalName=professional.name; }
  if(!c.acceptedByProfessionalAt) c.acceptedByProfessionalAt=Date.now();
}

const TERMS_TEXT = TERMS_BY_ROLE.family;

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Fim FIXO do turno (America/Sao_Paulo = UTC-3): dia 19h, noite/24h 07h
// do dia seguinte — independente da hora em que o cuidador iniciou.
function shiftEndsAt(order){
  if (order.plannedEndsAt) return order.plannedEndsAt;
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(order.date||''));
  if(!m) return Date.now()+Number(order.duration||12)*3600000;
  const startHour = order.shift==='night'?19:7;
  return Date.UTC(+m[1],+m[2]-1,+m[3],startHour+3+Number(order.duration||12),0,0);
}

// ---- Favorito com repasse automatico + lembrete de remedio opcional -----
// Bruno 2026-12-15: favorito recebe primeiro DEPOIS do pagamento. Se ele
// estiver em outro plantao no mesmo horario, recusar, estiver bloqueado ou
// nao responder em 30 min, abre automaticamente para os outros cuidadores.
// A familia nao precisa fazer outro pedido nem pagar de novo.
function orderPlannedWindow(order) {
  if (!order) return { startsAt: Date.now(), endsAt: Date.now() + 12 * 3600000 };
  let startsAt = order.plannedStartsAt || null;
  if (!startsAt) {
    const startHour = order.shift === 'night' ? 19 : 7;
    startsAt = spDateMs(order.date, startHour);
  }
  if (!startsAt) startsAt = order.createdAt || Date.now();
  let endsAt = order.plannedEndsAt || shiftEndsAt(order);
  if (order.status === 'in_progress' && order.endsAt) endsAt = Number(order.endsAt) || endsAt;
  if (!(endsAt > startsAt)) endsAt = startsAt + Number(order.duration || 12) * 3600000;
  return { startsAt, endsAt };
}
function caregiverShiftConflict(caregiverId, order) {
  if (!caregiverId || !order || !db || !Array.isArray(db.orders)) return null;
  const win = orderPlannedWindow(order);
  return db.orders.find(o => o.id !== order.id && o.caregiverId === caregiverId
    && ['accepted','arrived','in_progress'].includes(o.status)
    && (() => { const w = orderPlannedWindow(o); return win.startsAt < w.endsAt && w.startsAt < win.endsAt; })()) || null;
}
function preferredCaregiverName(order) {
  if (!order || !order.preferredCaregiverId) return null;
  const cg = findUserById(order.preferredCaregiverId);
  return (cg && cg.name) || order.preferredCaregiverName || 'seu cuidador favorito';
}
const PREFERRED_RELEASE_TEXT = {
  busy: 'já está em outro plantão neste horário',
  refused: 'não pôde aceitar este plantão',
  timeout: 'não respondeu a tempo',
  unavailable: 'não está disponível agora',
};
function releasePreferredOrder(order, reason, dispatch) {
  if (!order || order.status !== 'pending' || !order.preferredCaregiverId || order.preferredStatus === 'released') return false;
  const name = preferredCaregiverName(order);
  order.preferredStatus = 'released';
  order.preferredReleasedAt = Date.now();
  order.preferredReleaseReason = reason || 'unavailable';
  order.preferredUntil = Date.now();
  const why = PREFERRED_RELEASE_TEXT[order.preferredReleaseReason] || PREFERRED_RELEASE_TEXT.unavailable;
  const text = '⭐ Seu favorito ' + name + ' ' + why + '. Não se preocupe: o pedido passou automaticamente para outros cuidadores disponíveis. Você não precisa fazer outro pedido nem pagar de novo.';
  db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId,
    fromUserId: 'manager', fromRole: 'manager', text, kind: 'preferred_released', createdAt: Date.now() });
  sendPushToUsers([order.familyId], { title: 'Pedido passou para outros cuidadores',
    body: name + ' ' + why + '. Já chamamos outros cuidadores — sem novo pedido e sem pagar de novo.',
    tag: 'favorito-repasse-' + order.id, url: '/?abrir=pedido:' + order.id,
    kind: 'preferred_released', orderId: order.id }, { urgency: 'high', ttl: 3600 });
  prepareSexPreferenceDispatch(order);
  if (dispatch !== false) pushNewOrder(order);
  return true;
}
function preparePreferredDispatch(order) {
  if (!order || !order.preferredCaregiverId) { if (order) order.preferredStatus = null; return false; }
  const cg = findUserById(order.preferredCaregiverId);
  if (cg && cg.name) order.preferredCaregiverName = cg.name;
  if ((order.refusedBy || []).includes(order.preferredCaregiverId)) return releasePreferredOrder(order, 'refused', false);
  if (!cg || cg.role !== 'caregiver' || cg.deletedAt || isBlocked(cg)) return releasePreferredOrder(order, 'unavailable', false);
  if (!matchesService(cg, order) || !caregiverCanWork(cg)) return releasePreferredOrder(order, 'unavailable', false);
  if (caregiverShiftConflict(cg.id, order)) return releasePreferredOrder(order, 'busy', false);
  order.preferredStatus = 'waiting';
  order.preferredReleasedAt = null;
  order.preferredReleaseReason = null;
  // Agendamento antecipado (ex.: paga hoje p/ Natal): favorito tem ate 12h
  // antes do inicio p/ aceitar; pedido imediato continua 30 min.
  const win = orderPlannedWindow(order);
  order.preferredUntil = Math.max(Date.now() + 30 * 60000, Math.min(win.startsAt - 12 * 3600000, win.startsAt - 30 * 60000));
  if (win.startsAt - Date.now() <= 12 * 3600000) order.preferredUntil = Date.now() + 30 * 60000;
  return false;
}
function processPreferredReleases(now) {
  if (!db || !Array.isArray(db.orders)) return false;
  let changed = false;
  const at = now || Date.now();
  for (const order of db.orders) {
    if (order.status !== 'pending' || !order.preferredCaregiverId || order.preferredStatus !== 'waiting') continue;
    const cg = findUserById(order.preferredCaregiverId);
    let reason = null;
    if ((order.refusedBy || []).includes(order.preferredCaregiverId)) reason = 'refused';
    else if (!cg || cg.deletedAt || isBlocked(cg) || !matchesService(cg, order) || !caregiverCanWork(cg)) reason = 'unavailable';
    else if (caregiverShiftConflict(cg.id, order)) reason = 'busy';
    else if (order.preferredUntil && at >= order.preferredUntil) reason = 'timeout';
    if (reason && releasePreferredOrder(order, reason, true)) changed = true;
  }
  return changed;
}
// Chegada combinada (arrivalTime) resolvida DENTRO da janela do plantao:
// noturno 19h-07h com chegada 01:00/06:30 cai na madrugada do dia seguinte,
// nunca na madrugada do dia inicial (revisao 22/12).
function arrivalReferenceMs(order) {
  if (!order || !order.arrivalTime || !order.date) return null;
  const win = orderPlannedWindow(order);
  for (const d of [order.date, addDaysStr(order.date, 1), addDaysStr(order.date, -1)]) {
    const at = spTimeMs(d, order.arrivalTime);
    if (at != null && at >= win.startsAt - 2 * 3600000 && at <= win.endsAt) return at;
  }
  return null;
}
function spTimeMs(date, time) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time || ''));
  const base = spDateMs(date, 0);
  if (!m || base == null) return null;
  return base + (Number(m[1]) * 60 + Number(m[2])) * 60000;
}
function cleanMedicationTemplates(raw) {
  if (raw == null) return { templates: [] };
  if (!Array.isArray(raw)) return { error: 'Lembrete de remédio inválido.' };
  if (raw.length > 12) return { error: 'No máximo 12 lembretes de remédio por plantão.' };
  const templates = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const medication = String(item.medication || item.name || '').trim().slice(0, 120);
    const dose = String(item.dose || '').trim().slice(0, 80);
    const instructions = String(item.instructions || item.note || '').trim().slice(0, 300);
    const time = String(item.time || '').trim();
    if (!medication && !dose && !instructions && !time) continue;
    if (!medication) return { error: 'No lembrete de remédio, escreva o nome do medicamento.' };
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(time)) return { error: 'No lembrete de ' + medication + ', escolha o horário do remédio.' };
    templates.push({ medication, dose, instructions, time });
  }
  return { templates };
}
function materializeMedicationReminders(raw, orderLike, familyId, opts) {
  const clean = cleanMedicationTemplates(raw);
  if (clean.error) return clean;
  const win = orderPlannedWindow(orderLike);
  const reminders = [];
  for (const t of clean.templates) {
    const dates = [orderLike.date, addDaysStr(orderLike.date, 1), addDaysStr(orderLike.date, -1)];
    let scheduledAt = null;
    for (const date of dates) {
      const at = spTimeMs(date, t.time);
      if (at != null && at >= win.startsAt - 60000 && at <= win.endsAt) { scheduledAt = at; break; }
    }
    if (scheduledAt == null) {
      return { error: 'O horário ' + t.time + ' do remédio ' + t.medication + ' está fora deste plantão. Escolha um horário dentro do plantão.' };
    }
    if (opts && opts.requireFuture && scheduledAt < Date.now() - 5 * 60000) {
      return { error: 'O horário ' + t.time + ' já passou. Escolha um horário que ainda vai chegar neste plantão.' };
    }
    reminders.push({ id: nextId('med'), medication: t.medication, dose: t.dose,
      instructions: t.instructions, time: t.time, scheduledAt, status: 'scheduled',
      createdBy: familyId || null, createdAt: Date.now(), alertedAt: null,
      overdueAlertedAt: null, givenAt: null, givenBy: null, givenByName: null, note: '' });
  }
  return { reminders };
}
function medicationLabel(r) {
  return [r.medication, r.dose].filter(Boolean).join(' — ') + (r.time ? ' às ' + r.time : '');
}
function processMedicationReminders(now) {
  if (!db || !Array.isArray(db.orders)) return false;
  let changed = false;
  const at = now || Date.now();
  for (const order of db.orders) {
    if (!Array.isArray(order.medicationReminders) || !order.medicationReminders.length) continue;
    for (const r of order.medicationReminders) {
      if (['given','cancelled','missed'].includes(r.status)) continue;
      if (order.status === 'cancelled' || order.status === 'no_caregiver') {
        r.status = 'cancelled'; changed = true; continue;
      }
      if (order.status === 'completed') {
        r.status = 'missed'; changed = true; continue;
      }
      if (!order.caregiverId || !['accepted','arrived','in_progress'].includes(order.status)) continue;
      if (r.status === 'scheduled' && at >= r.scheduledAt) {
        r.status = 'due'; r.alertedAt = at; changed = true;
        const text = '💊 Hora do remédio: ' + medicationLabel(r) + (r.instructions ? '. ' + r.instructions : '') + '. Depois de dar, toque em “Marcar como dado” no plantão.';
        db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.caregiverId,
          fromUserId: 'manager', fromRole: 'manager', text, kind: 'medication', createdAt: at });
        db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId,
          fromUserId: 'manager', fromRole: 'manager',
          text: '💊 Chegou o horário do remédio ' + medicationLabel(r) + '. O cuidador foi avisado no app e vai marcar quando der.',
          kind: 'medication', createdAt: at });
        sendPushToUsers([order.caregiverId], { title: '💊 Hora do remédio',
          body: medicationLabel(r) + (r.instructions ? ' — ' + r.instructions : '') + '. Toque para abrir e marcar como dado.',
          tag: 'remedio-' + r.id, url: '/?abrir=pedido:' + order.id, kind: 'medication', orderId: order.id },
          { urgency: 'high', ttl: 86400 });
      } else if (r.status === 'due' && !r.overdueAlertedAt && at >= r.scheduledAt + 15 * 60000) {
        r.status = 'overdue'; r.overdueAlertedAt = at; changed = true;
        const text = '⚠️ Remédio ainda não marcado como dado: ' + medicationLabel(r) + '. Confira e marque no plantão quando der.';
        db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.caregiverId,
          fromUserId: 'manager', fromRole: 'manager', text, kind: 'medication_overdue', createdAt: at });
        db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId,
          fromUserId: 'manager', fromRole: 'manager',
          text: '⚠️ O remédio ' + medicationLabel(r) + ' ainda não foi marcado como dado pelo cuidador. Fale pelo chat do plantão se precisar.',
          kind: 'medication_overdue', createdAt: at });
        sendPushToUsers([order.caregiverId, order.familyId], { title: '⚠️ Remédio aguardando confirmação',
          body: medicationLabel(r) + ' ainda não foi marcado como dado.',
          tag: 'remedio-atraso-' + r.id, url: '/?abrir=pedido:' + order.id, kind: 'medication', orderId: order.id },
          { urgency: 'high', ttl: 86400 });
      }
    }
  }
  return changed;
}
function processOrderAutomations() {
  if (!db) return false;
  let changed = expireOrders();
  for (const o of (db.deliveryOrders || [])) {
    if (o.status === 'scheduled_paid' && o.scheduledAt && o.scheduledAt <= Date.now() + 30 * 60000) {
      o.status = 'waiting_courier'; o.courierDispatchAt = Date.now();
      o.searchRadiusKm = deliveryConfig().acceptRadiusKm; o.lastRadiusExpandAt = Date.now();
      o.history = o.history || []; o.history.push({ status: o.status, at: Date.now(), note: 'Horário do agendamento chegando: motoristas acionados.' });
      pushDeliveryToCouriers(o); changed = true;
    }
  }
  // Alerta de possivel falta/atraso: so avisa Gestora+familia uma vez,
  // sem mexer em dinheiro nem em status (conferencia humana depois).
  for (const o of (db.orders || [])) {
    try {
      const endsAt = o.endsAt || shiftEndsAt(o);
      const rotulo = isCleaningOrder(o) ? 'faxina' : 'plantão';
      if (['accepted', 'arrived'].includes(o.status) && !o.noShowAlertAt && Date.now() > endsAt) {
        o.noShowAlertAt = Date.now(); changed = true;
        const text = '⚠️ Alerta: o horário deste ' + rotulo + ' já terminou e ele não foi iniciado no app. Confira se houve falta/atraso — nenhum valor ou status foi alterado automaticamente.';
        for (const id of [o.familyId, ...managerIds()]) {
          db.messages.push({ id: nextId('m'), orderId: o.id, toUserId: id, fromUserId: 'manager', fromRole: 'manager', text, kind: 'no_show_alert', createdAt: Date.now() });
        }
        sendPushToUsers([o.familyId, ...managerIds()], { title: '⚠️ ' + rotulo + ' não iniciado', body: text, tag: 'no-show-' + o.id, url: '/?abrir=pedido:' + o.id, kind: 'no_show_alert', orderId: o.id }, { urgency: 'high', ttl: 86400 });
      } else if (o.status === 'in_progress' && !o.inProgressOverrunAlertAt && Date.now() > endsAt + 2 * 3600000) {
        o.inProgressOverrunAlertAt = Date.now(); changed = true;
        const text = '⚠️ Alerta: este ' + rotulo + ' continua em andamento mais de 2 horas depois do horário previsto de término. Confira no app — nenhum valor ou status foi alterado automaticamente.';
        for (const id of [o.familyId, ...managerIds()]) {
          db.messages.push({ id: nextId('m'), orderId: o.id, toUserId: id, fromUserId: 'manager', fromRole: 'manager', text, kind: 'overrun_alert', createdAt: Date.now() });
        }
        sendPushToUsers([o.familyId, ...managerIds()], { title: '⚠️ ' + rotulo + ' além do horário', body: text, tag: 'overrun-' + o.id, url: '/?abrir=pedido:' + o.id, kind: 'overrun_alert', orderId: o.id }, { urgency: 'high', ttl: 86400 });
      }
    } catch (e) { /* alerta nunca quebra a automacao */ }
  }
  // Extra nao pago expira em 30 min: devolve credito abatido, apaga a
  // cobranca e destrava a corrida original (bonus/troca/espera).
  for (const o of (db.deliveryOrders || [])) {
    const e = o.extraPayment;
    if (e && !e.appliedAt && ['pending','declined','overdue'].includes(e.status)
        && Date.now() > (e.expiresAt || (e.createdAt || 0) + 30 * 60000)) {
      e.status = 'expired'; e.expiredAt = Date.now();
      restoreAppCredit(e, o.familyId, 'Crédito devolvido: valor extra não pago');
      if (pagamentoReal() && e.chargeId) asaasRequest('DELETE', '/payments/' + e.chargeId).catch(() => {});
      o.history = o.history || [];
      o.history.push({ status: o.status, at: Date.now(), note: 'Valor extra não pago expirou; corrida segue pelo valor já pago.' });
      changed = true;
      if (o.status === 'waiting_courier' && !o.courierId) pushDeliveryToCouriers(o);
    }
  }
  // Gorjeta nao paga expira em 24h: credito abatido volta p/ familia.
  for (const t of (db.tips || [])) {
    if (['pending','declined','overdue'].includes(t.status) && !t.credited
        && Date.now() > (t.createdAt || 0) + 24 * 3600000) {
      t.status = 'expired'; t.expiredAt = Date.now();
      restoreAppCredit(t, t.familyId, 'Crédito devolvido: gorjeta não paga');
      if (pagamentoReal() && t.chargeId) asaasRequest('DELETE', '/payments/' + t.chargeId).catch(() => {});
      changed = true;
    }
  }
  // Plantao/faxina PAGO sem aceite perto do inicio: alerta familia+Gestora
  // 2h antes (e no inicio, se ainda sem aceite) e rechama profissionais.
  for (const o of (db.orders || [])) {
    try {
      if (o.status !== 'pending' || o.caregiverId || !(o.payment && o.payment.status === 'paid')) continue;
      const win = orderPlannedWindow(o);
      const startsAt = arrivalReferenceMs(o) || win.startsAt;
      const rotulo = isCleaningOrder(o) ? 'faxina' : 'plantão';
      const alertStage = Date.now() >= startsAt ? 'inicio' : (Date.now() >= startsAt - 2 * 3600000 ? 'antes' : null);
      if (alertStage && o.noAcceptAlertStage !== alertStage && Date.now() < win.endsAt) {
        o.noAcceptAlertStage = alertStage; changed = true;
        const text = alertStage === 'inicio'
          ? '⚠️ URGENTE: o horário deste ' + rotulo + ' pago chegou e ainda ninguém aceitou. A Gestora foi avisada e estamos chamando de novo quem está online. Se ninguém aceitar até o fim do turno, você escolhe estorno total ou crédito.'
          : '⚠️ Atenção: este ' + rotulo + ' pago começa em até 2 horas e ainda ninguém aceitou. A Gestora foi avisada e estamos chamando de novo quem está online.';
        for (const id of [o.familyId, ...managerIds()]) {
          db.messages.push({ id: nextId('m'), orderId: o.id, toUserId: id, fromUserId: 'manager', fromRole: 'manager', text, kind: 'no_accept_alert', createdAt: Date.now() });
        }
        sendPushToUsers([o.familyId, ...managerIds()], { title: '⚠️ ' + rotulo + ' pago sem aceite', body: text, tag: 'no-accept-' + o.id + '-' + alertStage, url: '/?abrir=pedido:' + o.id, kind: 'no_accept_alert', orderId: o.id }, { urgency: 'high', ttl: 86400 });
        pushNewOrder(o);
      }
    } catch (e) { /* alerta nunca quebra a automacao */ }
  }
  const a = processPreferredReleases();
  const b = processMedicationReminders();
  const c = processSexFallbacks();
  return changed || a || b || c;
}

async function requireNearAddress(order, lat, lng, actionLabel){
  if(!isFinite(lat)||!isFinite(lng)) return {error:'Ative o GPS e envie sua localização para '+actionLabel+'. Sem GPS não dá.'};
  if(order.lat==null||order.lng==null){
    const geo=await geocode(addressString(order.address));
    if(geo){ order.lat=geo.lat; order.lng=geo.lng; order.geocoded=true; }
  }
  if(order.lat==null||order.lng==null) return {error:'Não localizamos o endereço no mapa. Peça à família para conferir o endereço/GPS do pedido — sem isso não dá para '+actionLabel+'.'};
  const dKm=haversineKm(lat,lng,order.lat,order.lng);
  if(dKm>0.3) return {error:'Você ainda está longe do endereço ('+(dKm<1?Math.round(dKm*1000)+' m':dKm.toFixed(2)+' km')+'). Só dá para '+actionLabel+' na casa ou a até 300 m dela.',distanceKm:round2(dKm)};
  return {distanceKm:round2(dKm)};
}
function addressString(addr) {
  if (!addr) return '';
  return [addr.street, addr.number, addr.neighborhood, addr.city].filter(Boolean).join(', ');
}

function geocode(address) {
  return new Promise((resolve) => {
    if (!address) return resolve(null);
    const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q='
      + encodeURIComponent(address);
    const req = https.get(url, { headers: { 'User-Agent': 'CuidaGo/1.0' }, timeout: 5000 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try {
          const arr = JSON.parse(body);
          if (Array.isArray(arr) && arr.length && arr[0].lat && arr[0].lon) {
            resolve({ lat: parseFloat(arr[0].lat), lng: parseFloat(arr[0].lon) });
          } else resolve(null);
        } catch { resolve(null); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}


// Base local de hospitais/UPAs da RMBH (endereços de fontes oficiais/públicas:
// prefeituras, CNES/DATASUS, FHEMIG e sites dos hospitais, levantados em
// 2026-12-14) + busca no OpenStreetMap/Nominatim como reserva p/ qualquer local.
const H = (name, street, number, neighborhood, city, aliases) => ({ name, aliases, address: { street, number, neighborhood, city }, lat: null, lng: null });
const HOSPITALS = [
  {...H("Hospital Municipal de Contagem","Avenida João César de Oliveira","4495","Eldorado","Contagem",["hospital municipal de contagem", "hospital municipal de contagem contagem", "hmc", "complexo hospitalar de contagem", "maternidade municipal de contagem", "centro materno infantil"]), lat: -19.936505, lng: -44.061234 },
  {...H("Hospital Santa Rita","Avenida Tito Fulgêncio","1045","Cidade Industrial","Contagem",["hospital santa rita", "hospital santa rita contagem", "hospital e maternidade santa rita"]), lat: -19.965932, lng: -44.014599 },
  H("Hospital São José Contagem","Avenida Tito Fulgêncio","967","Cidade Industrial","Contagem",["hospital sao jose contagem", "hospital sao jose contagem contagem", "hospital sao jose"]),
  H("Hospital Santa Helena Contagem","Rua Casuarinas","64","Eldorado","Contagem",["hospital santa helena contagem", "hospital santa helena contagem contagem", "hospital santa helena"]),
  H("Hospital Unimed Contagem","Avenida Babita Camargos","1725","Cidade Industrial","Contagem",["hospital unimed contagem", "hospital unimed contagem contagem", "unimed contagem", "pronto atendimento unimed contagem"]),
  H("Pronto Atendimento NotreDame Intermédica Contagem","Rua José Olinto Fontes","275","Cidade Jardim Eldorado","Contagem",["pronto atendimento notredame intermedica contagem", "pronto atendimento notredame intermedica contagem contagem", "notredame intermedica", "hapvida contagem"]),
  H("UPA JK","Avenida João César de Oliveira","780","Eldorado","Contagem",["upa jk", "upa jk contagem", "upa eldorado", "upa contagem"]),
  H("UPA Ressaca","Praça 21 de Abril","S/N","Guanabara","Contagem",["upa ressaca", "upa ressaca contagem", "upa contagem"]),
  H("UPA Petrolândia","Rua Refinaria União","137","Petrolândia","Contagem",["upa petrolandia", "upa petrolandia contagem", "upa contagem"]),
  H("UPA Vargem das Flores","Rua Retiro dos Imigrantes","80","Retiro","Contagem",["upa vargem das flores", "upa vargem das flores contagem", "upa retiro", "upa contagem"]),
  H("UPA Industrial","Avenida Maria da Glória","491","Amazonas","Contagem",["upa industrial", "upa industrial contagem", "upa amazonas", "upa contagem"]),
  H("UPA Barreiro","Rua Cabo Valério dos Santos","285","Átila de Paiva","Belo Horizonte",["upa barreiro", "upa barreiro belo horizonte", "upa barreiro bh", "upa belo horizonte"]),
  H("UPA Centro-Sul","Rua Domingos Vieira","488","Santa Efigênia","Belo Horizonte",["upa centro-sul", "upa centro-sul belo horizonte", "upa belo horizonte"]),
  H("UPA Leste","Avenida dos Andradas","7450","Vera Cruz","Belo Horizonte",["upa leste", "upa leste belo horizonte", "upa belo horizonte"]),
  H("UPA Nordeste","Rua Joaquim Gouvêa","560","São Paulo","Belo Horizonte",["upa nordeste", "upa nordeste belo horizonte", "upa belo horizonte"]),
  H("UPA Noroeste","Rua Pereira Passos","38","São Cristóvão","Belo Horizonte",["upa noroeste", "upa noroeste belo horizonte", "upa belo horizonte"]),
  H("UPA Norte BH","Avenida Risoleta Neves","2580","Guarani","Belo Horizonte",["upa norte bh", "upa norte bh belo horizonte", "upa norte", "upa belo horizonte"]),
  H("UPA Oeste","Rua Santa Cruz","137","Alto Barroca","Belo Horizonte",["upa oeste", "upa oeste belo horizonte", "upa belo horizonte"]),
  H("UPA Pampulha","Avenida Santa Terezinha","515","Santa Terezinha","Belo Horizonte",["upa pampulha", "upa pampulha belo horizonte", "upa belo horizonte"]),
  H("UPA Venda Nova","Rua Padre Pedro Pinto","173","Venda Nova","Belo Horizonte",["upa venda nova", "upa venda nova belo horizonte", "upa belo horizonte"]),
  H("Hospital João XXIII","Avenida Professor Alfredo Balena","400","Santa Efigênia","Belo Horizonte",["hospital joao xxiii", "hospital joao xxiii belo horizonte", "joao 23", "joao vinte e tres"]),
  H("Hospital Metropolitano Odilon Behrens","Rua Formiga","50","São Cristóvão","Belo Horizonte",["hospital metropolitano odilon behrens", "hospital metropolitano odilon behrens belo horizonte", "odilon behrens"]),
  H("Hospital Risoleta Tolentino Neves","Rua das Gabirobas","1","Laranjeiras","Belo Horizonte",["hospital risoleta tolentino neves", "hospital risoleta tolentino neves belo horizonte", "risoleta neves"]),
  H("Santa Casa de Belo Horizonte","Avenida Francisco Sales","1111","Santa Efigênia","Belo Horizonte",["santa casa de belo horizonte", "santa casa de belo horizonte belo horizonte", "santa casa bh"]),
  H("Hospital Mater Dei Santo Agostinho","Rua Gonçalves Dias","2700","Santo Agostinho","Belo Horizonte",["hospital mater dei santo agostinho", "hospital mater dei santo agostinho belo horizonte", "mater dei"]),
  H("Hospital Mater Dei Contorno","Avenida do Contorno","9000","Barro Preto","Belo Horizonte",["hospital mater dei contorno", "hospital mater dei contorno belo horizonte", "mater dei contorno"]),
  H("Hospital Felício Rocho","Avenida do Contorno","9530","Barro Preto","Belo Horizonte",["hospital felicio rocho", "hospital felicio rocho belo horizonte"]),
  H("Hospital Vera Cruz","Avenida Barbacena","653","Barro Preto","Belo Horizonte",["hospital vera cruz", "hospital vera cruz belo horizonte"]),
  H("Hospital LifeCenter","Avenida do Contorno","4747","Funcionários","Belo Horizonte",["hospital lifecenter", "hospital lifecenter belo horizonte", "life center"]),
  H("Hospital das Clínicas da UFMG","Avenida Alfredo Balena","110","Santa Efigênia","Belo Horizonte",["hospital das clinicas da ufmg", "hospital das clinicas da ufmg belo horizonte", "hospital das clinicas", "hc ufmg"]),
  H("Hospital Alberto Cavalcanti","Rua Camilo de Brito","636","Padre Eustáquio","Belo Horizonte",["hospital alberto cavalcanti", "hospital alberto cavalcanti belo horizonte"]),
  H("Hospital Eduardo de Menezes","Avenida Doutor Cristiano Rezende","2213","Bonsucesso","Belo Horizonte",["hospital eduardo de menezes", "hospital eduardo de menezes belo horizonte"]),
  H("Hospital Júlia Kubitschek","Avenida Doutor Cristiano Rezende","2745","Milionários","Belo Horizonte",["hospital julia kubitschek", "hospital julia kubitschek belo horizonte", "julia kubitschek"]),
  H("Hospital Sofia Feldman","Rua Antônio Bandeira","1060","Tupi","Belo Horizonte",["hospital sofia feldman", "hospital sofia feldman belo horizonte"]),
  H("Hospital da Baleia","Rua Juramento","1464","Saudade","Belo Horizonte",["hospital da baleia", "hospital da baleia belo horizonte"]),
  H("Hospital Madre Teresa","Avenida Raja Gabaglia","1002","Gutierrez","Belo Horizonte",["hospital madre teresa", "hospital madre teresa belo horizonte"]),
  H("Hospital Luxemburgo","Rua Gentios","1350","Luxemburgo","Belo Horizonte",["hospital luxemburgo", "hospital luxemburgo belo horizonte", "instituto mario penna"]),
  H("Complexo Hospitalar São Francisco","Rua Itamaracá","535","Concórdia","Belo Horizonte",["complexo hospitalar sao francisco", "complexo hospitalar sao francisco belo horizonte", "hospital sao francisco bh"]),
  H("Hospital Semper","Alameda Ezequiel Dias","389","Santa Efigênia","Belo Horizonte",["hospital semper", "hospital semper belo horizonte"]),
  H("Hospital Socor","Avenida do Contorno","10500","Barro Preto","Belo Horizonte",["hospital socor", "hospital socor belo horizonte"]),
  H("Hospital Público Regional de Betim","Avenida Edmeia Mattos Lazzarotti","3800","Jardim Brasília","Betim",["hospital publico regional de betim", "hospital publico regional de betim betim", "hospital regional de betim", "hospital municipal de betim"]),
  H("Hospital Unimed Betim","Avenida Juiz Marco Túlio Isaac","3400","Betim Industrial","Betim",["hospital unimed betim", "hospital unimed betim betim", "unimed betim"]),
  H("Hospital Mater Dei Betim-Contagem","Via Expressa","15500","Duque de Caxias","Betim",["hospital mater dei betim-contagem", "hospital mater dei betim-contagem betim", "mater dei betim"]),
  H("Casa de Saúde Santa Izabel","Rua Olavo Bilac","113","Santa Izabel","Betim",["casa de saude santa izabel", "casa de saude santa izabel betim", "colonia santa isabel"]),
  H("UPA Norte Betim","Rua Coronel Abílio Rodrigues Pereira","697","Bom Retiro","Betim",["upa norte betim", "upa norte betim betim", "upa norte", "upa betim"]),
  H("UPA Teresópolis","Avenida Belo Horizonte","154","Jardim Teresópolis","Betim",["upa teresopolis", "upa teresopolis betim", "upa betim"]),
  H("UPA Alterosas","Avenida Afonso Cândido de Souza","160","Jardim das Alterosas","Betim",["upa alterosas", "upa alterosas betim", "upa betim"]),
  H("UPA Guanabara Betim","Rua Jovelino Gregório Silva","225","Guanabara","Betim",["upa guanabara betim", "upa guanabara betim betim", "upa guanabara", "upa betim"]),
  H("Hospital e Maternidade Regional de Ibirité","Avenida São Paulo","1104","Macaúbas","Ibirité",["hospital e maternidade regional de ibirite", "hospital e maternidade regional de ibirite ibirite", "hospital de ibirite"]),
  H("UPA Ibirité","Avenida São Paulo","1104","Macaúbas","Ibirité",["upa ibirite", "upa ibirite ibirite"]),
  H("UPA Sarzedo","Rua Antônio Teófilo dos Santos","317","Central Park","Sarzedo",["upa sarzedo", "upa sarzedo sarzedo", "upa oldak pinheiro de rezende"]),
  H("UPA Igarapé","Rua Santos Dumont","690","Marechal Rondon","Igarapé",["upa igarape", "upa igarape igarape", "upa prefeito osvaldo candido de queiroz"]),
  H("Hospital ICISMEP Igarapé","Rua Maurício Guimarães","420","Madre Liliane","Igarapé",["hospital icismep igarape", "hospital icismep igarape igarape", "hospital 272 joias igarape"]),
  H("Hospital Municipal 25 de Maio","Rua São José","170","Centro","Esmeraldas",["hospital municipal 25 de maio", "hospital municipal 25 de maio esmeraldas", "hospital de esmeraldas"]),
  H("UPA Sabará","Rodovia MGT-262 km 7","7000","Nações Unidas","Sabará",["upa sabara", "upa sabara sabara", "upa padre lazaro pereira crispim"]),
  H("Santa Casa de Sabará","Rua Francisco de Assis Pereira","55","Centro","Sabará",["santa casa de sabara", "santa casa de sabara sabara"]),
  H("Hospital Cristiano Machado","Rua Santana","600","Santo Antônio","Sabará",["hospital cristiano machado", "hospital cristiano machado sabara"]),
  H("UPA São Benedito","Avenida Senhor do Bonfim","1052","São Benedito","Santa Luzia",["upa sao benedito", "upa sao benedito santa luzia", "upa santa luzia"]),
  H("Hospital Municipal Madalena Parrillo Calixto","Avenida Raul Teixeira da Costa Sobrinho","22","Centro","Santa Luzia",["hospital municipal madalena parrillo calixto", "hospital municipal madalena parrillo calixto santa luzia", "hospital municipal santa luzia"]),
  H("Hospital São João de Deus Santa Luzia","Rua Floriano Peixoto","333","Centro","Santa Luzia",["hospital sao joao de deus santa luzia", "hospital sao joao de deus santa luzia santa luzia"]),
  H("UPA Acrizio Menezes","Avenida Denise Cristina da Rocha","600","Cerejeiras","Ribeirão das Neves",["upa acrizio menezes", "upa acrizio menezes ribeirao das neves", "upa ribeirao das neves"]),
  H("UPA Joanico Cirilo de Abreu","Rua Antônio Miguel Cerqueira Neto","244","São Pedro","Ribeirão das Neves",["upa joanico cirilo de abreu", "upa joanico cirilo de abreu ribeirao das neves", "upa joanico", "upa ribeirao das neves"]),
  H("Hospital Municipal São Judas Tadeu","Rua Waldemar José Alves","65","Status","Ribeirão das Neves",["hospital municipal sao judas tadeu", "hospital municipal sao judas tadeu ribeirao das neves", "hospital de neves"]),
  H("UPA Vespasiano","Rua Tiradentes","S/N","Caieiras","Vespasiano",["upa vespasiano", "upa vespasiano vespasiano", "upa prefeito luiz issa"]),
  H("Hospital de Deus Vespasiano","Rua Matheus Vercesi","30","Parque Jardim Itaú","Vespasiano",["hospital de deus vespasiano", "hospital de deus vespasiano vespasiano"]),
  H("Unidade de Apoio à Urgência e Emergência Lagoa Santa","Rua Conde Dolabela","1635","Várzea","Lagoa Santa",["unidade de apoio a urgencia e emergencia lagoa santa", "unidade de apoio a urgencia e emergencia lagoa santa lagoa santa", "upa lagoa santa", "pronto atendimento lagoa santa"]),
  H("Hospital Lindouro Avelar","Rua Caiçara","500","Vila Pinto Coelho","Lagoa Santa",["hospital lindouro avelar", "hospital lindouro avelar lagoa santa", "santa casa lagoa santa"]),
  H("Hospital da Aeronáutica de Lagoa Santa","Rua Brigadeiro Eduardo Gomes","S/N","Vila Asas","Lagoa Santa",["hospital da aeronautica de lagoa santa", "hospital da aeronautica de lagoa santa lagoa santa"]),
  H("UPA Nova Lima","Rua José Agostinho","2200","Osvaldo Barbosa Pena","Nova Lima",["upa nova lima", "upa nova lima nova lima", "upa dr jose adelson pires moreira"]),
  H("Pronto Atendimento Jardim Canadá","Rua Vancouver","225","Jardim Canadá","Nova Lima",["pronto atendimento jardim canada", "pronto atendimento jardim canada nova lima"]),
  H("Hospital Nossa Senhora de Lourdes Nova Lima","Rua Madre Tereza","20","Centro","Nova Lima",["hospital nossa senhora de lourdes nova lima", "hospital nossa senhora de lourdes nova lima nova lima"]),
  H("Hospital Vila da Serra","Alameda Oscar Niemeyer","499","Vila da Serra","Nova Lima",["hospital vila da serra", "hospital vila da serra nova lima"]),
  H("Hospital Mater Dei Nova Lima","Alameda Oscar Niemeyer","61","Vila da Serra","Nova Lima",["hospital mater dei nova lima", "hospital mater dei nova lima nova lima", "mater dei nova lima"]),
  H("Biocor Instituto","Alameda Oscar Niemeyer","217","Vila da Serra","Nova Lima",["biocor instituto", "biocor instituto nova lima", "biocor"]),
  H("Hospital Municipal Francisco Gonçalves","Rua Progresso","985","Centro","Pedro Leopoldo",["hospital municipal francisco goncalves", "hospital municipal francisco goncalves pedro leopoldo", "hospital de pedro leopoldo"]),
  H("Hospital e Maternidade Dr. Eugênio Gomes de Carvalho","Rua Doutor Cristiano Ottoni","233","Centro","Pedro Leopoldo",["hospital e maternidade dr. eugenio gomes de carvalho", "hospital e maternidade dr. eugenio gomes de carvalho pedro leopoldo"]),
  H("Santa Casa de Caeté","Rua Barão do Rio Branco","315","Centro","Caeté",["santa casa de caete", "santa casa de caete caete"]),
  H("UPA Brumadinho","Rodovia MG-040 km 48","S/N","Santa Cruz","Brumadinho",["upa brumadinho", "upa brumadinho brumadinho", "upa valdemar de assis barcelos", "complexo hospitalar brumadinho"]),
];
function normTxt(x){ return String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(); }
function searchLocalHospitals(q){
  const nq = normTxt(q); if (nq.length < 3) return [];
  const toks = nq.split(' ').filter(t => t.length > 1);
  return HOSPITALS.filter(h => { const hay = normTxt(h.name + ' ' + h.address.city + ' ' + h.address.neighborhood) + ' ' + h.aliases.join(' ');
    return hay.includes(nq) || toks.every(t => hay.includes(t)); })
    .map(h => ({ name: h.name, address: h.address, lat: h.lat, lng: h.lng, source: 'base CuidaGo' }));
}
function searchNominatim(q){
  return new Promise((resolve) => {
    const url = 'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=br&q='
      + encodeURIComponent(q + ', Minas Gerais, Brasil');
    const req = https.get(url, { headers: { 'User-Agent': 'CuidaGo/1.0 (contato via app)' }, timeout: 6000 }, (res) => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => {
        try {
          const arr = JSON.parse(body);
          if (!Array.isArray(arr)) return resolve([]);
          resolve(arr.map(r => {
            const a = r.address || {};
            return {
              name: (r.display_name || q).split(',')[0].trim(),
              displayName: r.display_name || '',
              address: {
                street: a.road || a.pedestrian || a.neighbourhood || '',
                number: a.house_number || '',
                neighborhood: a.suburb || a.neighbourhood || a.city_district || '',
                city: a.city || a.town || a.municipality || '',
              },
              lat: r.lat ? parseFloat(r.lat) : null,
              lng: r.lon ? parseFloat(r.lon) : null,
              source: 'OpenStreetMap',
            };
          }).filter(x => x.lat != null));
        } catch { resolve([]); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve([]); });
    req.on('error', () => resolve([]));
  });
}
async function searchHospitals(q){
  const local = searchLocalHospitals(q);
  // Busca tambem no mapa (UPA/hospital fora da base) e junta, sem duplicar.
  let remote = [];
  try { remote = await searchNominatim(q); } catch {}
  if (!remote.length && !/contagem|belo horizonte|betim/i.test(q)) {
    try { remote = await searchNominatim(q + ' Contagem'); } catch {}
  }
  const seen = new Set(local.map(x => normTxt(x.name)));
  const near = c => /contagem|belo horizonte|betim|ibirite|sabara|santa luzia|ribeirao das neves|vespasiano|lagoa santa|nova lima|igarape|esmeraldas|sarzedo|pedro leopoldo|caete|brumadinho/i.test(normTxt(c || '')) ? 0 : 1;
  return [...local, ...remote.filter(x => !seen.has(normTxt(x.name))).sort((a,b) => near(a.address.city) - near(b.address.city))].slice(0, 8);
}

// Autocomplete de endereco (Bruno 2026-12-15): enquanto digita, sugere
// hospital/UPA da base local e enderecos do mapa; clicou, confirmou.
// Cache curto p/ nao martelar o Nominatim a cada tecla.
const addrSearchCache = new Map();
async function searchAddressSuggestions(q){
  const key = normTxt(q);
  const hit = addrSearchCache.get(key);
  if (hit && Date.now() - hit.at < 10*60*1000) return hit.results;
  const hospitals = searchLocalHospitals(q).map(h => ({ ...h, kind: 'hospital', displayName: h.name + ' — ' + [h.address.street, h.address.number, h.address.neighborhood, h.address.city].filter(Boolean).join(', ') }));
  let remote = [];
  try { remote = await searchNominatim(q); } catch {}
  const seen = new Set(hospitals.map(x => normTxt(x.name)));
  const near = c => /contagem|belo horizonte|betim|ibirite|sabara|santa luzia|ribeirao das neves|vespasiano|lagoa santa|nova lima|igarape|esmeraldas|sarzedo|pedro leopoldo|caete|brumadinho/i.test(normTxt(c || '')) ? 0 : 1;
  const addrs = remote.filter(x => !seen.has(normTxt(x.name)))
    .sort((a,b) => near(a.address.city) - near(b.address.city))
    .map(x => ({ ...x, kind: /hospital|upa|clinica|pronto/i.test(x.name) ? 'hospital' : 'address' }));
  const results = [...hospitals, ...addrs].slice(0, 8);
  if (addrSearchCache.size > 300) addrSearchCache.clear();
  addrSearchCache.set(key, { at: Date.now(), results });
  return results;
}

// Order view: never expose the other party's phone number to the requester.
// Cancelamento pelo CLIENTE (regra Bruno 2026-12-13):
// - antes do cuidador chegar/iniciar (accepted/arrived): só taxa de
//   atendimento (settings.cancelFeePct, padrão 20% editável na Gestora);
//   o resto volta estorno/crédito. A taxa é dividida cuidador/Gestora.
// - durante o plantão (in_progress): proporcional ao tempo que ficou
//   (horas desde o início / duração), resto estorno/crédito.
// Sem cuidador (pending/no_caregiver) continua devolução integral.
function familyCancelPreview(order) {
  const pctFee = typeof db.settings.cancelFeePct === 'number' ? db.settings.cancelFeePct : 20;
  if (['accepted', 'arrived'].includes(order.status)) {
    const fee = round2(order.total * pctFee / 100);
    return { phase: 'antes_chegada', feePct: pctFee, fee, proportional: 0, refundable: round2(order.total - fee), total: order.total };
  }
  if (order.status === 'in_progress' && order.startedAtReal) {
    const elapsedMin = Math.max(0, (Date.now() - order.startedAtReal) / 60000);
    const totalMin = effectiveMinutes(order);
    const proportional = round2(Math.min(order.total, order.total * elapsedMin / totalMin));
    return { phase: 'durante', feePct: pctFee, fee: 0, proportional, elapsedMin: Math.round(elapsedMin), refundable: round2(order.total - proportional), total: order.total };
  }
  return null;
}

// Cancelamento pela GESTORA (Bruno 2026-12-14): ela cancela plantão do
// cliente ou do cuidador em Monitorar, com motivo obrigatório.
// - sem cuidador / antes de começar: padrão estorno TOTAL sem taxa
//   (opção crédito); se o cuidador já se deslocou (accepted/arrived), a
//   Gestora pode manter a taxa de atendimento configurável p/ ele.
// - durante o plantão: proporcional ao tempo trabalhado p/ cuidador,
//   resto estorno/crédito p/ família. Voucher volta; gorjeta não mexe;
//   histórico/financeiro nunca é apagado.
const MANAGER_CANCELLABLE = ['awaiting_payment','pending','no_caregiver','accepted','arrived','in_progress'];
function managerCancelPreview(order, keepFee) {
  if (!MANAGER_CANCELLABLE.includes(order.status)) return null;
  const feePct = typeof db.settings.cancelFeePct === 'number' ? db.settings.cancelFeePct : 20;
  // Taxa do pedido (snapshot), nao a atual: mudar a Gestora nao recalcula passado.
  const pct = (order.rateSnapshot && order.rateSnapshot.receiverPct != null)
    ? order.rateSnapshot.receiverPct : (order.serviceType === 'cleaning' ? (db.settings.cleaningPct || 78) : (db.settings.caregiverPct || 75));
  const total = round2(order.total || 0);
  const paid = !!(order.payment && order.payment.status === 'paid');
  let phase, kept = 0, refundable = 0, elapsedMin = null;
  if (order.status === 'awaiting_payment' || !paid) {
    phase = 'sem_pagamento'; refundable = 0;
  } else if (['pending','no_caregiver'].includes(order.status)) {
    phase = 'sem_cuidador'; refundable = round2(order.refundableAmount != null ? order.refundableAmount : total);
  } else if (['accepted','arrived'].includes(order.status)) {
    phase = 'antes_inicio';
    kept = keepFee ? round2(total * feePct / 100) : 0;
    refundable = round2(total - kept);
  } else { // in_progress
    phase = 'durante';
    elapsedMin = order.startedAtReal ? Math.max(0, Math.round((Date.now() - order.startedAtReal) / 60000)) : 0;
    const frac = Math.min(1, elapsedMin / effectiveMinutes(order));
    kept = round2(total * frac);
    refundable = round2(total - kept);
  }
  // Parte do cuidador proporcional à parte dele no plantão (inclui bônus);
  // voucher (total 0): proporcional da parte dele, bancado pela casa.
  let caregiverPart = 0;
  if (order.caregiverId && phase === 'durante') {
    const frac = Math.min(1, (elapsedMin || 0) / effectiveMinutes(order));
    caregiverPart = round2(((order.split && order.split.caregiver) || total * pct / 100) * frac);
  } else if (order.caregiverId && kept > 0 && total > 0) {
    caregiverPart = round2(((order.split && order.split.caregiver) || total * pct / 100) * kept / total);
  }
  return { phase, feePct, keepFee: !!keepFee, fee: phase === 'antes_inicio' ? kept : 0,
    proportional: phase === 'durante' ? kept : 0, elapsedMin,
    kept, refundable, caregiverPart, managerPart: round2(kept - caregiverPart),
    total, creditApplied: order.creditApplied || 0, voucher: !!order.voucherId,
    recurrenceId: order.recurrenceId || null };
}

async function executeManagerCancel(order, manager, opts) {
  const { reason, choice, keepFee } = opts;
  const preview = managerCancelPreview(order, keepFee);
  if (!preview) throw new Error('Este plantão já foi encerrado e não pode mais ser cancelado.');
  const caregiverId = order.caregiverId || null;
  if (preview.phase === 'sem_pagamento') {
    order.status = 'cancelled';
    if (order.creditApplied > 0 && !order.creditRestored) {
      addFamilyCredit(order.familyId, order.creditApplied, order.id, 'Crédito devolvido: plantão cancelado pela Gestora antes do pagamento');
      order.creditRestored = true;
    }
  } else if (preview.refundable > 0) {
    await resolveNoCaregiver(order, choice, preview.refundable,
      'plantão cancelado pela Gestora (' + reason + ')');
  } else {
    order.status = 'cancelled';
    order.refundChoice = choice;
    if (order.payment && order.payment.status === 'paid') order.payment.status = 'refunded';
  }
  releaseOrderBenefits(order, preview.caregiverPart > 0);
  order.cancelledBy = 'manager';
  order.cancelPhase = preview.phase;
  order.cancelFee = preview.fee;
  order.cancelProportional = preview.proportional;
  order.refundableAmount = preview.refundable;
  order.managerCancel = { by: manager.id, byName: manager.name || 'Gestora', at: Date.now(),
    reason, choice, scope: opts.scope || 'occurrence', phase: preview.phase,
    kept: preview.kept, refundable: preview.refundable,
    caregiverPart: preview.caregiverPart, managerPart: preview.managerPart,
    voucherReturned: !!order.voucherId };
  if (caregiverId && preview.caregiverPart > 0) {
    await payoutCaregiver(order, preview.caregiverPart,
      preview.phase === 'durante' ? 'proportional' : 'cancel_fee');
  }
  if (preview.managerPart > 0) {
    db.walletEntries.push({ id: nextId('w'), userId: manager.id, orderId: order.id, type: 'credit',
      amount: preview.managerPart, status: 'available', kind: 'manager_cancel_fee', createdAt: Date.now() });
  }
  const moneyTxt = preview.phase === 'sem_pagamento'
    ? 'Nada tinha sido cobrado.'
    : preview.refundable > 0
      ? 'R$ ' + preview.refundable.toFixed(2).replace('.', ',') + (choice === 'credit' ? ' voltaram como crédito no app.' : ' serão estornados.')
      : 'Sem valor a devolver.';
  const cgTxt = caregiverId && preview.caregiverPart > 0
    ? ' Você recebe R$ ' + preview.caregiverPart.toFixed(2).replace('.', ',') + (preview.phase === 'durante' ? ' pelo tempo trabalhado.' : ' da taxa de atendimento.')
    : '';
  db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId, fromUserId: manager.id, fromRole: 'manager',
    text: 'A Gestora cancelou este plantão. Motivo: ' + reason + '. ' + moneyTxt + (order.voucherId ? ' Seu voucher voltou e pode ser usado de novo.' : ''),
    kind: 'system', createdAt: Date.now() });
  if (caregiverId) {
    db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: caregiverId, fromUserId: manager.id, fromRole: 'manager',
      text: 'A Gestora cancelou este plantão. Motivo: ' + reason + '.' + cgTxt + ' Você está liberado(a) para outros plantões.',
      kind: 'system', createdAt: Date.now() });
  }
  sendPushToUsers([order.familyId], { title: 'Plantão cancelado pela Gestora', body: 'Motivo: ' + reason + '. ' + moneyTxt, tag: 'mgr-cancel-' + order.id, url: '/', kind: 'cancelled', orderId: order.id }, { urgency: 'high', ttl: 3600 });
  if (caregiverId) sendPushToUsers([caregiverId], { title: 'Plantão cancelado pela Gestora', body: 'Motivo: ' + reason + '.' + cgTxt, tag: 'mgr-cancel-' + order.id, url: '/', kind: 'cancelled', orderId: order.id }, { urgency: 'high', ttl: 3600 });
  return preview;
}

function orderView(order, viewer) {
  const o = { ...order, durationLabel: durationLabel(order) }; delete o._prevChargeIds; delete o.duplicateCredits;
  if (!viewer || viewer.role !== 'manager') { delete o.managerCancel; delete o.withdrawals; delete o.refusedBy; delete o.dispatchLog; delete o.familyChoiceLog; } // detalhe interno da Gestora
  if (o.payment) { o.payment = { ...o.payment }; delete o.payment.invoiceUrl; }
  if (viewer) {
    const fam = findUserById(order.familyId);
    const cg = order.caregiverId ? findUserById(order.caregiverId) : null;
    o.familyName = fam ? fam.name : null;
    o.caregiverName = cg ? cg.name : null;
    o.familyPhoto = fam ? fam.photo : null;
    o.caregiverPhoto = cg ? cg.photo : null;
    o.caregiverExperience = cg ? cg.experienceYears : null;
    o.caregiverVerified = caregiverVerified(cg);
    o.insurance = db.settings.insurance && db.settings.insurance.enabled
      ? { enabled: true, text: db.settings.insurance.text || '' } : { enabled: false, text: '' };
    o.readOnlyShare = !!(viewer.role === 'family' && order.familyId !== viewer.id && shareForOrder(order.id, viewer.id));
    o.preferredCaregiverName = preferredCaregiverName(order);
    o.preferredStatus = order.preferredStatus || (order.preferredCaregiverId ? (order.status === 'awaiting_payment' ? 'awaiting_payment' : 'waiting') : null);
    const meds = Array.isArray(order.medicationReminders) ? order.medicationReminders : [];
    o.medicationReminderCount = meds.filter(r => !['cancelled'].includes(r.status)).length;
    const canSeeMeds = viewer.role === 'manager' || order.familyId === viewer.id || o.readOnlyShare || order.caregiverId === viewer.id;
    o.medicationReminders = canSeeMeds ? meds : [];
    if (viewer.role === 'caregiver' && order.split) o.caregiverShare = order.split.caregiver;
    if (viewer.role !== 'manager') { delete o.split; delete o.houseObligation; delete o.rateSnapshot; }
    if (o.readOnlyShare && o.payment) o.payment = { status: o.payment.status, paidAt: o.payment.paidAt || null };
    if (viewer.role === 'family') { const cp = familyCancelPreview(order); if (cp && !o.readOnlyShare) o.cancelPreview = cp; } // família vê só o total, nunca a divisão
    if (viewer.role === 'caregiver' && order.status === 'pending' && order.caregiverId !== viewer.id) {
      // Antes de aceitar: bairro/cidade e bonus, sem endereco exato e
      // sem dados pessoais/de saude do idoso ou da familia.
      o.address = { neighborhood: order.address && order.address.neighborhood || '', city: order.address && order.address.city || '' };
      delete o.lat; delete o.lng;
      if (o.hospital) o.hospital = { name: o.hospital.name || '' };
      o.elder = {};
      delete o.familyName; delete o.familyPhoto; delete o.observation;
      delete o.preferredCaregiverName; delete o.preferredCaregiverId;
    }
    if (viewer.role === 'caregiver' && o.payment) {
      o.payment = { provider: o.payment.provider, status: o.payment.status, paidAt: o.payment.paidAt };
    }
    if (viewer.role === 'family' && order.familyId === viewer.id) o.shares = (db.orderShares || []).filter(x => x.orderId === order.id).slice(-10).reverse().map(shareView);
    o.tips = (db.tips || []).filter(t => t.orderId === order.id).map(t => tipView(t, viewer));
    o.geofenceState = geofenceState(order);
    // Phones are never included in order payloads.
    delete o.familyPhone; delete o.caregiverPhone;
  }
  return o;
}

function walletSummary(userId) {
  const entries = db.walletEntries.filter(e => e.userId === userId);
  let available = 0, pending = 0;
  for (const e of entries) {
    if (e.kind === 'family_credit' || e.kind === 'family_credit_use') continue; // credito de plantao, nao saque
    if (e.type === 'credit' && e.status === 'available') available += e.amount;
    else if (e.type === 'credit' && e.status === 'pending') pending += e.amount;
    else if (e.type === 'withdraw') available -= e.amount;
  }
  return { available: round2(available), pending: round2(pending), creditBalance: familyCreditBalance(userId), entries };
}
function round2(n) { return Math.round(n * 100) / 100; }

// ---- Funcionalidades 2026-12-14 (Uber/iFood/99 adaptadas + voucher) -------
// Sem codigo de confirmacao na chegada (Bruno nao quis). Familia ve so
// total/desconto; divisao interna nunca vai para familia/acompanhante.
function ensureUserExtras(u) {
  if (!u) return u;
  if (!Array.isArray(u.favoriteCaregiverIds)) u.favoriteCaregiverIds = [];
  if (!Array.isArray(u.savedAddresses)) u.savedAddresses = [];
  if (!u.elderProfile || typeof u.elderProfile !== 'object') u.elderProfile = {};
  if (!u.referralCode) u.referralCode = 'CUIDA-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  return u;
}
function caregiverVerified(u) {
  return !!(u && u.role === 'caregiver' && (isCleaner(u) || u.certPhoto) && u.backgroundCheck && u.backgroundCheck.dataUrl);
}
function publicCaregiver(u) {
  if (!u) return null;
  purgeCartoonPhoto(u);
  return { id: u.id, name: u.name, photo: u.photo || null, experienceYears: u.experienceYears,
    professionalType: u.professionalType || null,
    verified: caregiverVerified(u), online: !!u.online };
}
function bonusForOrder(date, shift, duration, addr) {
  let total = 0; const applied = [];
  const dow = new Date(String(date) + 'T12:00:00Z').getUTCDay();
  const md = String(date).slice(5);
  for (const r of (db.bonusRules || [])) {
    if (!r.active) continue;
    let ok = false;
    if (r.kind === 'weekend') ok = dow === 0 || dow === 6;
    else if (r.kind === 'night') ok = shift === 'night';
    else if (r.kind === 'holiday') ok = ['12-24','12-25','12-31','01-01'].includes(md) || (r.dates || []).includes(date);
    else if (r.kind === 'period') ok = (!r.from || date >= r.from) && (!r.to || date <= r.to);
    else if (r.kind === 'always') ok = true;
    if (ok && r.region) {
      const hay = normTxt([addr && addr.neighborhood, addr && addr.city].filter(Boolean).join(' '));
      ok = hay.includes(normTxt(r.region));
    }
    if (ok && Number(r.amount) > 0) { total += Number(r.amount); applied.push({ id: r.id, label: r.label || r.kind, amount: round2(r.amount) }); }
  }
  return { amount: round2(total), applied };
}
// Preco dinamico (Bruno 2026-12-14): so vale se a Gestora ativar em
// Financas. Regras somam percentuais e o teto (maxPct) limita o total.
// Desligado = preco normal da tabela. Familia ve o preco final antes de
// pagar; cuidador recebe sua parte sobre o valor dinamico (+ bonus).
function dynamicWaitingCount() {
  return db.orders.filter(o => o.status === 'pending' && !o.caregiverId && shiftEndsAt(o) > Date.now()).length;
}
function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}
function isoDateUTC(d) { return d.toISOString().slice(0, 10); }
function holidayDatesForYear(year) {
  // Feriados nacionais + Sexta-feira Santa + Corpus Christi (feriado
  // municipal em BH e amplamente observado na regiao). Datas locais
  // adicionais/removidas sao editaveis pela Gestora.
  const dates = ['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25']
    .map(md => year + '-' + md);
  const easter = easterSunday(year);
  dates.push(isoDateUTC(new Date(easter.getTime() - 2 * 86400000))); // Sexta-feira Santa
  dates.push(isoDateUTC(new Date(easter.getTime() + 60 * 86400000))); // Corpus Christi
  return new Set(dates);
}
function dateListIncludes(list, date) {
  const md = String(date || '').slice(5);
  return (Array.isArray(list) ? list : []).some(x => String(x).trim() === date || String(x).trim() === md);
}
function holidayPricingForDate(date) {
  const cfg = db.settings.holidayPricing || {};
  if (!cfg.enabled || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
  if (dateListIncludes(cfg.specialDates, date)) {
    const pct = Math.max(0, Number(cfg.specialPct != null ? cfg.specialPct : 50) || 0);
    return pct > 0 ? { pct, label: 'Natal/Ano Novo' } : null;
  }
  const year = Number(String(date).slice(0, 4));
  const isHoliday = (holidayDatesForYear(year).has(date) || dateListIncludes(cfg.extraHolidayDates, date))
    && !dateListIncludes(cfg.excludedHolidayDates, date);
  if (!isHoliday) return null;
  const pct = Math.max(0, Number(cfg.holidayPct != null ? cfg.holidayPct : 30) || 0);
  return pct > 0 ? { pct, label: 'feriado' } : null;
}
// Bruno 2026-12-23: acrescimo de Natal/Ano Novo (e feriado) vale SO
// sobre as horas do plantao dentro da data especial/feriado,
// proporcional as horas — nao mais pela data de inicio. Ex.: noturno
// D1 R$215 comecando 23/12 19h tem 7h dentro do dia 24:
// 215 x (1 + 50% x 7/12) = R$277,71. Comecando 25/12 19h tem 5h
// dentro do dia 25: R$259,79 (antes cobrava +50% cheio, R$322,50).
function holidayWindowQuote(startsAt, endsAt) {
  const cfg = db.settings.holidayPricing || {};
  if (!cfg.enabled || !(endsAt > startsAt)) return null;
  const totalMin = (endsAt - startsAt) / 60000;
  let weighted = 0;
  const byKey = new Map();
  let date = saoPauloParts(startsAt).date;
  for (let i = 0; i < 10; i++) {
    const dayStart = spDateMs(date, 0);
    if (dayStart == null || dayStart >= endsAt) break;
    const overlapMin = (Math.min(endsAt, dayStart + 86400000) - Math.max(startsAt, dayStart)) / 60000;
    if (overlapMin > 0) {
      const h = holidayPricingForDate(date);
      if (h && h.pct > 0) {
        weighted += h.pct * overlapMin;
        const key = h.label + '|' + h.pct;
        const cur = byKey.get(key) || { label: h.label, pct: h.pct, minutes: 0 };
        cur.minutes += overlapMin;
        byKey.set(key, cur);
      }
    }
    date = addDaysStr(date, 1);
  }
  if (!byKey.size || weighted <= 0) return null;
  const pct = Math.round((weighted / totalMin) * 10000) / 10000;
  const applied = [...byKey.values()].map(x => ({ label: x.label, pct: x.pct,
    hours: Math.round(x.minutes / 60 * 100) / 100 }));
  return { pct, applied };
}
function shiftWindowMs(date, shift, duration) {
  const startHour = Number(duration) === 24 ? 7 : (shift === 'night' ? 19 : 7);
  const startsAt = spDateMs(date, startHour);
  if (startsAt == null) return null;
  return { startsAt, endsAt: startsAt + Number(duration || 12) * 3600000 };
}
function dynamicForOrder(date, shift, duration, window) {
  const waiting = dynamicWaitingCount();
  // Feriado/Natal-Ano Novo: percentual proporcional as horas dentro da
  // data, sem empilhar fim de semana/noite/demanda por cima.
  const win = window && window.endsAt > window.startsAt ? window : shiftWindowMs(date, shift, duration);
  const holiday = win ? holidayWindowQuote(win.startsAt, win.endsAt) : null;
  if (holiday) return { pct: holiday.pct, rawPct: holiday.pct, capped: false,
    applied: holiday.applied, waiting };
  const cfg = db.settings.dynamicPricing || {};
  if (!cfg.enabled) return { pct: 0, applied: [], waiting };
  const dow = new Date(String(date) + 'T12:00:00Z').getUTCDay();
  const applied = [];
  const add = (label, pct) => { pct = Number(pct || 0); if (pct > 0) applied.push({ label, pct }); };
  if (dow === 0 || dow === 6) add('fim de semana', cfg.weekendPct);
  if (shift === 'night' || Number(duration) === 24) add('noite/madrugada', cfg.nightPct);
  if (waiting >= Math.max(1, Number(cfg.demandThreshold || 3))) add('alta demanda', cfg.demandPct);
  const raw = applied.reduce((a, x) => a + x.pct, 0);
  const cap = Math.max(0, Number(cfg.maxPct != null ? cfg.maxPct : 30));
  return { pct: Math.min(raw, cap), rawPct: raw, capped: raw > cap, applied, waiting };
}
function applyDynamic(baseTotal, date, shift, duration, window) {
  const dyn = dynamicForOrder(date, shift, duration, window);
  const amount = round2(baseTotal * dyn.pct / 100);
  return { baseTotal, dynamicPct: dyn.pct, dynamicAmount: amount,
    dynamicApplied: dyn.applied, listTotal: round2(baseTotal + amount) };
}
// Faxina Natal/Ano Novo (Bruno 2026-12-23 e 2026-12-24): +30% em
// 24 e 25/12 e tambem 31/12 e 01/01 (R$200->R$260, R$250->R$325,
// R$320->R$416). Fora dessas datas, preco normal. Editavel na Gestora.
function cleaningSurcharge(baseTotal, date) {
  const cfg = db.settings.holidayPricing || {};
  const dates = Array.isArray(cfg.cleaningSpecialDates) ? cfg.cleaningSpecialDates : ['12-24','12-25','12-31','01-01'];
  const pct = Math.max(0, Number(cfg.cleaningSpecialPct != null ? cfg.cleaningSpecialPct : 30) || 0);
  if (!cfg.enabled || pct <= 0 || !dateListIncludes(dates, date)) {
    return { baseTotal, dynamicPct: 0, dynamicAmount: 0, dynamicApplied: [], listTotal: baseTotal };
  }
  const amount = round2(baseTotal * pct / 100);
  return { baseTotal, dynamicPct: pct, dynamicAmount: amount,
    dynamicApplied: [{ label: 'Natal/Ano Novo (faxina)', pct }], listTotal: round2(baseTotal + amount) };
}
function couponDiscount(coupon, listTotal) {
  if (!coupon) return 0;
  const d = coupon.kind === 'pct' ? listTotal * Number(coupon.value || 0) / 100 : Number(coupon.value || 0);
  return round2(Math.min(listTotal, Math.max(0, d)));
}
function findUsableCoupon(code) {
  const c = (db.coupons || []).find(x => x.active && x.code === String(code || '').trim().toUpperCase());
  if (!c) return null;
  if (c.validUntil && Date.now() > c.validUntil) return null;
  if (c.maxUses && (c.usedCount || 0) >= c.maxUses) return null;
  return c;
}
function releaseOrderBenefits(order, keepBenefits) {
  // Taxa/proporcional ja pago ao cuidador = beneficio consumido: voucher e
  // cupom NAO voltam p/ reutilizar (senao cuidado gratis repetido, 22/12).
  if (keepBenefits) { order.voucherRestored = true; order.couponReleased = true; return; }
  if (order.voucherId && !order.voucherRestored) {
    const v = (db.vouchers || []).find(x => x.id === order.voucherId);
    if (v && v.status === 'used' && v.usedOrderId === order.id) { v.status = 'available'; v.usedOrderId = null; v.usedAt = null; }
    order.voucherRestored = true;
  }
  if (order.couponId && !order.couponReleased) {
    const c = (db.coupons || []).find(x => x.id === order.couponId);
    if (c && c.usedCount > 0) c.usedCount--;
    order.couponReleased = true;
  }
}
function grantVoucher(familyId, source, note, validityDays) {
  const days = Number(validityDays || (db.settings.loyalty && db.settings.loyalty.voucherValidityDays) || 90);
  const v = { id: nextId('vou'), familyId, source: source || 'gestora', note: note || '',
    status: 'available', createdAt: Date.now(), expiresAt: Date.now() + days * 86400000,
    usedOrderId: null, usedAt: null };
  db.vouchers.push(v);
  return v;
}
// Ao concluir: fidelidade (a cada N pagos/concluidos, 1 voucher; voucher nao
// conta p/ gerar outro) + recompensa de indicacao apos 1o plantao concluido.
function afterOrderCompleted(order) {
  if (order.completionRewardsDone) return;
  order.completionRewardsDone = true;
  const fam = findUserById(order.familyId);
  if (!fam) return;
  ensureUserExtras(fam);
  const loyalty = db.settings.loyalty || {};
  if (loyalty.enabled && !order.voucherId && !order.isSubstitute) {
    fam.loyaltyCount = (fam.loyaltyCount || 0) + 1;
    const everyN = Math.max(2, Number(loyalty.everyN || 10));
    if (fam.loyaltyCount % everyN === 0) {
      const v = grantVoucher(fam.id, 'fidelidade', 'Você completou ' + fam.loyaltyCount + ' plantões e ganhou 1 plantão grátis!', loyalty.voucherValidityDays);
      db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: fam.id, fromUserId: 'manager', fromRole: 'manager',
        text: '🎁 Você ganhou um voucher de 1 plantão grátis por fidelidade! Use no próximo pedido, dentro da validade.', kind: 'system', createdAt: Date.now() });
      order.loyaltyVoucherId = v.id;
    }
  }
  const ref = db.settings.referral || {};
  if (ref.enabled && fam.referredBy && !fam.referralRewarded) {
    const referrer = findUserById(fam.referredBy);
    if (referrer && Number(ref.creditAmount) > 0) {
      addFamilyCredit(referrer.id, Number(ref.creditAmount), order.id, 'Crédito por indicação: família indicada concluiu o primeiro plantão');
      fam.referralRewarded = true;
      db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: referrer.id, fromUserId: 'manager', fromRole: 'manager',
        text: '🎉 Sua indicação deu certo! Você ganhou crédito no app porque a família indicada concluiu o primeiro plantão.', kind: 'system', createdAt: Date.now() });
    }
  }
}
function shareValid(x) { return x && !x.revokedAt && (!x.expiresAt || x.expiresAt > Date.now()); }
function shareForOrder(orderId, userId) {
  return (db.orderShares || []).find(x => x.orderId === orderId && x.claimedBy === userId && shareValid(x)) || null;
}
function shareView(x) {
  const claimed = x.claimedBy ? findUserById(x.claimedBy) : null;
  return { id: x.id, code: x.code, contact: x.contact || '', claimedByName: claimed ? claimed.name : null,
    claimedAt: x.claimedAt || null, revokedAt: x.revokedAt || null, expiresAt: x.expiresAt || null,
    createdAt: x.createdAt, valid: shareValid(x) };
}
function canViewOrder(order, u) {
  if (!u) return false;
  if (u.role === 'manager' || order.familyId === u.id || order.caregiverId === u.id
    || !!shareForOrder(order.id, u.id)) return true;
  // Pendente: mesmos filtros da lista de disponiveis (servico, recusado,
  // favorito, leva de genero) — nao vaza bairro/valor p/ quem nao pode aceitar.
  if (u.role !== 'caregiver' || order.status !== 'pending') return false;
  if (!matchesService(u, order) || (order.refusedBy || []).includes(u.id)) return false;
  if (order.preferredCaregiverId && order.preferredStatus === 'waiting'
      && order.preferredUntil && Date.now() < order.preferredUntil
      && order.preferredCaregiverId !== u.id) return false;
  if (sexWaveActive(order) && normalizeSex(u.sex) !== order.caregiverSexPreference) return false;
  return true;
}
let recurrenceLock = Promise.resolve();
async function materializeRecurrences(familyId) {
  // Serializa: duas aberturas simultaneas nao duplicam pedido/credito/cobranca.
  const run = recurrenceLock.then(() => materializeRecurrencesInner(familyId));
  recurrenceLock = run.catch(() => {});
  return run;
}
async function materializeRecurrencesInner(familyId) {
  const today = saoPauloParts(nowMs()).date;
  let changed = false;
  for (const rec of (db.recurrences || [])) {
    if (!rec.active || (familyId && rec.familyId !== familyId)) continue;
    for (let add = 0; add <= 7; add++) {
      const d = new Date(Date.parse(today + 'T12:00:00Z') + add * 86400000);
      const date = d.toISOString().slice(0, 10);
      if (date < rec.startDate || (rec.endDate && date > rec.endDate)) continue;
      if (!(rec.weekdays || []).includes(d.getUTCDay())) continue;
      const key = rec.id + ':' + date;
      if (db.orders.some(o => o.recurrenceKey === key)) continue;
      if (shiftTimeLockError(date, rec.duration, rec.shift)) continue;
      const occStartsAt = rec.duration === 24 ? spDateMs(date, 7)
        : spDateMs(date, rec.shift === 'night' ? 19 : 7);
      // Ocorrencia que ja comecou ha mais de 3h nao nasce; dentro das
      // primeiras 3h ainda nasce (familia pode pedir dentro do turno).
      if (occStartsAt && occStartsAt <= Date.now() - 3 * 3600000) continue;
      const baseTotal = computePrice(db.settings, rec.place, rec.duration, rec.level, rec.shift);
      if (baseTotal == null) continue;
      const dynP = applyDynamic(baseTotal, date, rec.shift, rec.duration, { startsAt: occStartsAt, endsAt: occStartsAt + rec.duration * 3600000 });
      const listTotal = dynP.listTotal;
      const bonus = bonusForOrder(date, rec.shift, rec.duration, rec.address);
      const pct = db.settings.caregiverPct || 75; // recorrencia e so plantao de cuidador
      const caregiverPay = round2(listTotal * pct / 100 + bonus.amount);
      const fam = findUserById(rec.familyId);
      const creditApplied = round2(Math.min(fam ? familyCreditBalance(fam.id) : 0, listTotal));
      const chargeAmount = round2(listTotal - creditApplied);
      const order = {
        id: nextId('o'), familyId: rec.familyId, caregiverId: null, place: rec.place,
        duration: rec.duration, shift: rec.shift, date, arrivalTime: rec.arrivalTime || null,
        h24Mode: rec.duration === 24 ? 'scheduled' : null, effectiveMinutes: rec.duration * 60,
        plannedStartsAt: rec.duration === 24 ? spDateMs(date, 7) : null,
        plannedEndsAt: rec.duration === 24 ? spDateMs(date, 7) + 24 * 3600000 : null,
        windowLabel: rec.duration === 24 ? '24h agendado · 07:00–07:00 (24h inteiras)' : rec.shift === 'night' ? 'Noturno · 19:00–07:00' : 'Diurno · 07:00–19:00',
        level: rec.place === 'home' ? rec.level : null, address: rec.address, hospital: rec.hospital || null,
        elder: rec.elder || {}, baseTotal, dynamicPct: dynP.dynamicPct, dynamicAmount: dynP.dynamicAmount, dynamicApplied: dynP.dynamicApplied, listTotal, discountAmount: 0, bonusAmount: bonus.amount, bonusApplied: bonus.applied,
        total: listTotal, creditApplied, chargeAmount, refundableAmount: listTotal,
        split: { caregiver: caregiverPay, manager: round2(listTotal - caregiverPay) },
        rateSnapshot: makeRateSnapshot({ housePct: round2(100 - pct), receiverPct: pct,
          baseAmount: listTotal, commissionAmount: round2(listTotal - caregiverPay),
          receiverAmount: caregiverPay,
          components: [{ label: 'plantão', pct: round2(100 - pct), baseAmount: listTotal,
            commissionAmount: round2(listTotal - caregiverPay), receiverAmount: caregiverPay }],
          note: bonus.amount > 0 ? 'inclui bônus ao cuidador' : null }),
        houseObligation: round2(Math.max(0, caregiverPay - listTotal)),
        preferredCaregiverId: rec.preferredCaregiverId || null,
        preferredCaregiverName: rec.preferredCaregiverName || null,
        preferredStatus: rec.preferredCaregiverId ? 'awaiting_payment' : null,
        preferredUntil: null, preferredReleasedAt: null, preferredReleaseReason: null,
        caregiverSexPreference: normalizeSexPreference(rec.caregiverSexPreference) || 'any',
        sexPreferenceStatus: ['female','male'].includes(rec.caregiverSexPreference) ? 'awaiting_payment' : null,
        sexPreferenceUntil: null, sexFallbackReason: null, sexFallbackAt: null,
        medicationReminders: [],
        recurrenceId: rec.id, recurrenceKey: key,
        status: 'awaiting_payment',
        paymentExpiresAt: occStartsAt ? occStartsAt + 3 * 3600000 : Date.now() + 7 * 86400000,
        dispatchedAt: null, paidAt: null, refundChoice: null,
        lat: rec.lat != null ? rec.lat : null, lng: rec.lng != null ? rec.lng : null, geocoded: rec.lat != null,
        startedAtReal: null, endsAt: null, completedAt: null, caregiverLat: null, caregiverLng: null, caregiverLocAt: null,
        endedEarly: false, earlyEndReason: null, paymentMethod: rec.paymentMethod || 'pix',
        refusedBy: [], vitals: [], report: null, ratings: {}, createdAt: Date.now(),
        reminderSentAt: null,
      };
      const recGeo = await geocode(addressString(rec.address));
      if (recGeo) { order.lat = recGeo.lat; order.lng = recGeo.lng; order.geocoded = true; rec.lat = recGeo.lat; rec.lng = recGeo.lng; }
      const medMade = materializeMedicationReminders(rec.medicationReminderTemplates || [], order, rec.familyId);
      order.medicationReminders = medMade.reminders || [];
      if (db.orders.some(o => o.recurrenceKey === key)) continue;
      const creditNow = round2(Math.min(fam ? familyCreditBalance(fam.id) : 0, listTotal));
      if (creditNow !== creditApplied) {
        order.creditApplied = creditNow;
        order.chargeAmount = round2(listTotal - creditNow);
      }
      stampServiceContract(order,'cuidador-faxina',null); db.orders.push(order);
      if (order.creditApplied > 0) db.walletEntries.push({ id: nextId('w'), userId: rec.familyId, orderId: order.id, type: 'debit', amount: order.creditApplied, status: 'done', kind: 'family_credit_use', createdAt: Date.now() });
      if (order.chargeAmount <= 0) { order.payment = { provider: 'credito', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null }; markOrderPaid(order, 'credito'); }
      else if (pagamentoReal()) {
        try { await createOrderCharge(order); }
        catch (e) { if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; } else order.paymentError = 'Cobrança não gerada: ' + e.message; }
      } else order.payment = { provider: 'simulado', status: 'pending', amount: order.chargeAmount, createdAt: Date.now(), paidAt: null };
      db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: rec.familyId, fromUserId: 'manager', fromRole: 'manager',
        text: '🔁 Lembrete do plantão recorrente de ' + date.split('-').reverse().join('/') + ': pague para liberar o chamado aos cuidadores.', kind: 'system', createdAt: Date.now() });
      changed = true;
      sendPushToUsers([rec.familyId], { title: '🔁 Plantão recorrente de ' + date.split('-').reverse().join('/'), body: 'Pague para liberar o chamado aos cuidadores.', tag: 'recorrencia-' + order.id, url: '/?abrir=pedido:' + order.id, kind: 'recurrence', orderId: order.id }, { urgency: 'high', ttl: 86400 });
      if (order.status === 'pending') pushNewOrder(order);
    }
  }
  if (changed) await saveDb();
  return changed;
}


// ---- 11 Gorjeta / 14 Perto agora / 23 Lojinha / 25 Geofence ---------------
// Gorjeta: 100% do cuidador, sem taxa da casa. So credita na carteira apos
// pagamento confirmado (webhook/polling Asaas; simulado sem provedor real).
async function creditTipIfPaid(tip) {
  if (!tip || tip.status !== 'paid' || tip.credited) return false;
  reReserveRestoredCredit(tip, tip.familyId, { orderId: tip.orderId, tipId: tip.id });
  const order = findOrder(tip.orderId);
  if (!order) return false;
  tip.credited = true; tip.creditedAt = Date.now();
  await requestCardAnticipation(tip, tip.method);
  const entry = await payoutCaregiver(order, tip.amount, 'tip', tip);
  entry.note = 'Gorjeta da família — 100% sua, sem taxa da casa.';
  tip.walletEntryId = entry.id;
  db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: tip.familyId, fromRole: 'family',
    text: '💝 A família deixou uma gorjeta de R$ ' + Number(tip.amount).toFixed(2).replace('.', ',') + ' para você. É 100% sua, sem taxa da casa. Obrigado pelo cuidado!',
    kind: 'system', createdAt: Date.now() });
  sendPushToUsers([tip.caregiverId], { title: 'Você recebeu uma gorjeta 💝',
    body: 'A família agradeceu com R$ ' + Number(tip.amount).toFixed(2).replace('.', ',') + ' — 100% seu, na sua carteira.',
    tag: 'gorjeta-' + tip.id, url: '/', kind: 'tip', orderId: order.id }, { urgency: 'high', ttl: 86400 });
  return true;
}
async function refreshTipStatus(tip, force) {
  if (!pagamentoReal() || !tip || !tip.chargeId || tip.status === 'paid') return false;
  if (!force && tip.lastCheckedAt && Date.now() - tip.lastCheckedAt < 10000) return false;
  tip.lastCheckedAt = Date.now();
  if (tip.method === 'pix' && !tip.pixPayload) await ensurePixQr(tip);
  try {
    const pay = await asaasRequest('GET', '/payments/' + tip.chargeId);
    const state = syncAsaasPayment(tip, pay);
    if (state === 'confirmed') {
      tip.status = 'paid'; tip.paidAt = Date.now();
      await creditTipIfPaid(tip);
      await saveDb();
      return true;
    }
  } catch (e) { tip.checkError = e.message; }
  return false;
}
function tipView(tip, viewer) {
  if (!tip) return null;
  const t = { ...tip }; delete t.invoiceUrl;
  if (!viewer || (viewer.role !== 'manager' && tip.familyId !== viewer.id)) { delete t.pixPayload; delete t.pixQrImage; delete t.chargeId; }
  return t;
}
// Perto agora: so quantidade + tempo estimado. Nenhum nome/foto/local exato.
function nearbyCaregivers(lat, lng) {
  const cfg = db.settings.nearbyCaregivers || {};
  const radiusKm = Math.min(100, Math.max(1, Number(cfg.radiusKm) || 10));
  const freshMs = 10 * 60 * 1000;
  const dists = [];
  for (const u of db.users) {
    if (u.role !== 'caregiver' || u.deletedAt || !u.online || !caregiverCanWork(u) || isCleaner(u)) continue;
    if (activeOrderForCaregiver(u.id)) continue; // ocupado em plantao nao conta como disponivel
    const loc = u.lastLocation;
    if (!loc || loc.lat == null || loc.lng == null || !loc.at || Date.now() - loc.at > freshMs) continue;
    const d = haversineKm(lat, lng, loc.lat, loc.lng);
    if (d <= radiusKm) dists.push(d);
  }
  dists.sort((a, b) => a - b);
  let eta = null;
  if (dists.length) {
    // Estimativa honesta e aproximada: ~30 km/h na cidade + 5 min p/ sair.
    const base = 5 + dists[0] / 30 * 60;
    eta = { minMinutes: Math.max(5, Math.round(base * 0.8)), maxMinutes: Math.max(10, Math.round(base * 1.5)) };
  }
  return { count: dists.length, radiusKm, eta,
    nearestKmApprox: dists.length ? Math.max(0.5, Math.round(dists[0] * 2) / 2) : null,
    note: dists.length
      ? 'Tempo estimado de chegada aproximado, sem garantia — depende de quem aceitar o plantão.'
      : 'Nenhum cuidador online perto deste endereço agora. Você pode pedir mesmo assim (o chamado fica aguardando) ou entrar na lista de espera da região.' };
}
// Geofence: alerta (sem punicao) se sair do raio por tempo minimo. GPS
// impreciso tem tolerancia; sem GPS recente = 'sem_gps', nunca acusacao.
function geofenceState(order) {
  const g = order.geofence || {};
  if (order.status !== 'in_progress') return { status: 'fora_de_plantao', radiusM: (db.settings.geofence || {}).radiusM || 300, events: g.events || [] };
  const stale = !order.caregiverLocAt || Date.now() - order.caregiverLocAt > 5 * 60 * 1000;
  if (stale || order.caregiverLat == null || order.lat == null) {
    return { status: 'sem_gps', radiusM: (db.settings.geofence || {}).radiusM || 300,
      lastLocAt: order.caregiverLocAt || null, events: g.events || [],
      note: 'Sem GPS recente do cuidador (app fechado, GPS desligado ou sem internet). Isso não quer dizer que ele saiu do local.' };
  }
  return { status: g.alertedAt && !g.returnedAt ? 'fora_alertado' : (g.outsideSince ? 'fora_aguardando' : 'dentro'),
    radiusM: (db.settings.geofence || {}).radiusM || 300, distanceM: g.lastDistanceM != null ? g.lastDistanceM : null,
    outsideSince: g.outsideSince || null, alertedAt: g.alertedAt || null, returnedAt: g.returnedAt || null,
    lastLocAt: order.caregiverLocAt, events: g.events || [] };
}
function evaluateGeofence(order, loc) {
  if (!order || order.status !== 'in_progress' || !loc) return false;
  if (order.lat == null || order.lng == null) return false;
  const cfg = db.settings.geofence || {};
  const radiusM = Math.min(5000, Math.max(50, Number(cfg.radiusM) || 300));
  const minMs = Math.min(60, Math.max(0, Number(cfg.minMinutes != null ? cfg.minMinutes : 3))) * 60000;
  const distM = Math.round(haversineKm(loc.lat, loc.lng, order.lat, order.lng) * 1000);
  // Tolerancia do erro do GPS (limitada) p/ nao acusar saida por imprecisao.
  const effectiveM = Math.max(0, distM - Math.min(Number(loc.accuracy) || 0, 100));
  if (!order.geofence) order.geofence = { outsideSince: null, alertedAt: null, returnedAt: null, events: [] };
  const g = order.geofence;
  g.lastDistanceM = distM; g.lastCheckedAt = Date.now();
  let changed = true;
  if (effectiveM > radiusM) {
    if (!g.outsideSince) { g.outsideSince = Date.now(); g.returnedAt = null; }
    if (!g.alertedAt && Date.now() - g.outsideSince >= minMs) {
      g.alertedAt = Date.now();
      const ev = { type: 'saiu', at: g.alertedAt, distanceM: distM, radiusM };
      g.events.push(ev);
      const cg = findUserById(order.caregiverId);
      const txt = '📍 Alerta de localização: o GPS de ' + ((cg && cg.name) || 'cuidador(a)') +
        ' está a cerca de ' + distM + ' m do endereço do plantão (raio de ' + radiusM + ' m) há alguns minutos. ' +
        'É só um alerta, sem punição automática — confira pelo chat do plantão. Sem GPS/app fechado não gera este alerta.';
      db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: 'manager', fromRole: 'manager', text: txt, kind: 'geofence', data: ev, createdAt: Date.now() });
      const managerIds = db.users.filter(x => x.role === 'manager' && !x.deletedAt).map(x => x.id);
      sendPushToUsers([order.familyId, ...managerIds], { title: '📍 Cuidador fora do local do plantão?',
        body: 'GPS a cerca de ' + distM + ' m do endereço há alguns minutos. Toque para conferir no plantão.',
        tag: 'geofence-' + order.id, url: '/?abrir=pedido:' + order.id, kind: 'geofence', orderId: order.id },
        { urgency: 'high', ttl: 3600 });
    }
  } else {
    if (g.outsideSince || g.alertedAt) {
      const wasAlerted = !!g.alertedAt;
      g.returnedAt = Date.now();
      const ev = { type: 'voltou', at: g.returnedAt, distanceM: distM, radiusM };
      g.events.push(ev);
      if (wasAlerted) {
        db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: 'manager', fromRole: 'manager',
          text: '✅ O GPS do cuidador voltou para dentro do raio do endereço do plantão.', kind: 'geofence', data: ev, createdAt: Date.now() });
        sendPushToUsers([order.familyId], { title: '✅ Cuidador de volta ao local',
          body: 'O GPS voltou para dentro do raio do endereço do plantão.',
          tag: 'geofence-volta-' + order.id, url: '/?abrir=pedido:' + order.id, kind: 'geofence', orderId: order.id },
          { urgency: 'high', ttl: 3600 });
      }
      g.outsideSince = null; g.alertedAt = null;
    }
  }
  return changed;
}
// ---- Lojinha propria da Prepara Tec (Bruno 2026-12-14) -------------------
// Sem parceiro e sem comissao: produto e da casa, pagamento Pix/cartao via
// Asaas igual plantao, dinheiro cai na conta mae. Retirada sem taxa ou
// entrega com taxa configuravel. Estoque so BAIXA apos pagamento confirmado;
// pedido aguardando pagamento apenas RESERVA a disponibilidade, e a reserva
// volta se expirar/cancelar sem pagar.
const SHOP_PICKUP_DEFAULT = 'Prepara Téc — Av. José Faria da Rocha, 6202, Sala 7, Eldorado, Contagem/MG';
function shopConfig() {
  const c = (db.settings && db.settings.shop) || {};
  return {
    enabled: !!c.enabled,
    pickupAddress: String(c.pickupAddress || SHOP_PICKUP_DEFAULT),
    pickupEnabled: c.pickupEnabled !== false,
    deliveryEnabled: c.deliveryEnabled !== false,
    deliveryFee: Math.max(0, round2(Number(c.deliveryFee != null ? c.deliveryFee : 10) || 0)),
    deliveryPerKm: Math.max(0, round2(Number(c.deliveryPerKm) || 0)),
    freeAbove: Math.max(0, round2(Number(c.freeAbove != null ? c.freeAbove : 150) || 0)),
    pickupLat: c.pickupLat != null && isFinite(Number(c.pickupLat)) ? Number(c.pickupLat) : null,
    pickupLng: c.pickupLng != null && isFinite(Number(c.pickupLng)) ? Number(c.pickupLng) : null,
    catalogVersion: c.catalogVersion || null,
  };
}
function shopReservedQty(productId, exceptOrderId) {
  let q = 0;
  for (const o of (db.shopOrders || [])) {
    if (o.id === exceptOrderId) continue;
    if (o.status !== 'awaiting_payment') continue;
    if (o.paymentExpiresAt && Date.now() > o.paymentExpiresAt) continue;
    for (const it of (o.items || [])) if (it.productId === productId) q += it.quantity || 0;
  }
  return q;
}
function shopStockAvailable(prod) {
  return Math.max(0, Math.floor(Number(prod.stock) || 0) - shopReservedQty(prod.id));
}
function shopProductVisible(prod) { return !!(prod && prod.active && prod.photo); }
function shopProductView(prod, viewer) {
  if (!prod) return null;
  const out = { ...prod };
  delete out.partner; delete out.commissionPct; delete out.link;
  out.stock = Math.max(0, Math.floor(Number(prod.stock) || 0));
  out.stockAvailable = shopStockAvailable(prod);
  out.size = prod.size || '';
  out.category = prod.category || 'Cuidado do idoso';
  out.icon = prod.icon || '🛒';
  out.promoLabel = prod.promoLabel || '';
  out.compareAtPrice = prod.compareAtPrice != null && Number(prod.compareAtPrice) > Number(prod.price) ? round2(prod.compareAtPrice) : null;
  out.featured = !!prod.featured;
  out.adEnabled = prod.adEnabled !== false;
  out.packageSize = cleanPackageSize(prod.packageSize);
  out.weightKg = cleanWeightKg(prod.weightKg);
  out.visibleToCustomer = shopProductVisible(prod);
  return out;
}
function publicAds() {
  const cfg = shopConfig();
  const products = cfg.enabled ? (db.shopProducts || [])
    .filter(pr => shopProductVisible(pr) && pr.adEnabled !== false && shopStockAvailable(pr) > 0)
    .sort((a,b)=>((b.featured?1:0)-(a.featured?1:0)) || ((b.promoLabel?1:0)-(a.promoLabel?1:0)) || (b.createdAt-a.createdAt))
    .slice(0, 12)
    .map(pr => ({ id:'ad-prod-'+pr.id, type:'shop_product', productId:pr.id, name:pr.name,
      description:[pr.size, pr.promoLabel || 'Produto próprio da Prepara Téc'].filter(Boolean).join(' · '),
      price:round2(pr.price), compareAtPrice:pr.compareAtPrice != null && Number(pr.compareAtPrice)>Number(pr.price)?round2(pr.compareAtPrice):null,
      promoLabel:pr.promoLabel || '', photo:pr.photo || null, icon:pr.icon || '🛒', category:pr.category || '',
      initials:'PT', color:'#0b5ed7', buttonText:'Ver na lojinha', stockAvailable:shopStockAvailable(pr) })) : [];
  const adCfg = (db.settings && db.settings.ads) || {};
  if (adCfg.schoolEnabled !== false) {
    products.push({ id:'ad-escola-preparatec', type:'school', name:adCfg.schoolTitle || 'Cursos Prepara Téc',
      description:adCfg.schoolDescription || 'Cursos de cuidador de idosos e ciências mortuárias em Contagem.',
      icon:'🎓', initials:'PT', color:'#b91c1c', buttonText:'Quero informações' });
  }
  return products;
}
function shopDeliveryFee(subtotal, fulfillment, lat, lng) {
  if (fulfillment !== 'delivery') return 0;
  const cfg = shopConfig();
  if (cfg.freeAbove > 0 && subtotal >= cfg.freeAbove) return 0;
  let fee = cfg.deliveryFee;
  if (cfg.deliveryPerKm > 0 && cfg.pickupLat != null && cfg.pickupLng != null
      && lat != null && lng != null && isFinite(Number(lat)) && isFinite(Number(lng))) {
    fee += cfg.deliveryPerKm * haversineKm(cfg.pickupLat, cfg.pickupLng, Number(lat), Number(lng));
  }
  return round2(fee);
}
const SHOP_STATUS_LABEL = {
  awaiting_payment: 'Aguardando pagamento', paid: 'Pago — a separar',
  preparing: 'Separando', ready_pickup: 'Pronto para retirada',
  out_for_delivery: 'Saiu para entrega', delivered: 'Entregue',
  cancelled: 'Cancelado', expired_unpaid: 'Expirado sem pagamento',
};
function shopOrderView(o, viewer) {
  if (!o) return null;
  const out = { ...o, statusLabel: SHOP_STATUS_LABEL[o.status] || o.status }; delete out._prevChargeIds; delete out.duplicateCredits;
  if (!viewer || viewer.role !== 'manager') delete out.rateSnapshot;
  if (out.payment) { out.payment = { ...out.payment }; delete out.payment.invoiceUrl; }
  if (viewer && viewer.role === 'manager') {
    const buyer = findUserById(o.userId);
    out.userName = buyer ? buyer.name : '';
    out.userPhone = buyer ? (buyer.phone || '') : '';
    out.userEmail = buyer ? (buyer.email || '') : '';
  }
  return out;
}
function shopNotify(order, text, title) {
  db.messages.push({ id: nextId('m'), orderId: null, shopOrderId: order.id,
    toUserId: order.userId, fromUserId: 'manager', fromRole: 'manager',
    text, kind: 'shop', createdAt: Date.now() });
  sendPushToUsers([order.userId], { title: title || '🛒 Lojinha CuidaGo', body: text,
    tag: 'shop-' + order.id, url: '/?abrir=lojinha:' + order.id, kind: 'shop', shopOrderId: order.id },
    { urgency: 'high', ttl: 86400 });
}
async function calculateShopDelivery(subtotal, address, vehicle) {
  const cfg = shopConfig();
  const pickupGeo = { street: cfg.pickupAddress, number: '', neighborhood: 'Eldorado', city: 'Contagem',
    complement: '', lat: cfg.pickupLat, lng: cfg.pickupLng };
  await ensureAddressGeo(pickupGeo);
  if (pickupGeo.lat != null && pickupGeo.lng != null && db.settings && db.settings.shop) {
    db.settings.shop.pickupLat = pickupGeo.lat;
    db.settings.shop.pickupLng = pickupGeo.lng;
  }
  const dropoff = address ? { ...address } : null;
  if (dropoff) await ensureAddressGeo(dropoff);
  const distanceKm = deliveryDistanceKm(pickupGeo, dropoff);
  const locality = [dropoff && dropoff.neighborhood, dropoff && dropoff.city].filter(Boolean).join(', ') || 'localidade informada';
  let deliveryFee;
  let estimated = distanceKm == null;
  if (cfg.freeAbove > 0 && subtotal >= cfg.freeAbove && vehicle !== 'moto' && vehicle !== 'car') {
    deliveryFee = 0;
  } else if (vehicle === 'moto' || vehicle === 'car') {
    deliveryFee = deliveryFeeFor(distanceKm, vehicle);
  } else if (false) {
    deliveryFee = 0;
  } else if (distanceKm != null) {
    deliveryFee = round2(cfg.deliveryFee + cfg.deliveryPerKm * distanceKm);
  } else {
    const city = normTxt(dropoff && dropoff.city || '');
    const extra = city.includes('contagem') ? 0 : (city.includes('belo horizonte') || city.includes('betim') ? 5 : 10);
    deliveryFee = round2(cfg.deliveryFee + extra);
  }
  const note = deliveryFee === 0
    ? 'Entrega da loja grátis neste pedido.'
    : 'Taxa de entrega calculada pela localidade/distância (' + locality + (distanceKm != null ? ', cerca de ' + String(distanceKm).replace('.', ',') + ' km' : ', estimativa pela cidade') + ') e mostrada antes de pagar.';
  return { deliveryFee, distanceKm, locality, estimated, note, pickupGeo, dropoffAddress: dropoff };
}
function cleanPickupSchedule(body) {
  const date = String((body && (body.pickupDate || (body.pickupSchedule && body.pickupSchedule.date))) || '').trim();
  const time = String((body && (body.pickupTime || (body.pickupSchedule && body.pickupSchedule.time))) || '').trim();
  if (!date || !time) return { error: 'Para buscar na loja sem taxa, escolha o dia e o horário da retirada.' };
  const scheduledAt = spTimeMs(date, time);
  if (scheduledAt == null) return { error: 'Escolha um dia e horário válidos para buscar na loja.' };
  if (scheduledAt < Date.now() - 15 * 60000) return { error: 'Esse horário de retirada já passou. Escolha um horário que ainda vai chegar.' };
  if (scheduledAt > Date.now() + 60 * 86400000) return { error: 'Agende a retirada para no máximo 60 dias.' };
  return { schedule: { date, time, scheduledAt,
    label: date.split('-').reverse().join('/') + ' às ' + time } };
}
function expireShopOrders() {
  let changed = false;
  for (const o of (db.shopOrders || [])) {
    if (o.status === 'awaiting_payment' && o.paymentExpiresAt && Date.now() > o.paymentExpiresAt
        && !(o.payment && o.payment.status === 'paid')) {
      o.status = 'expired_unpaid';
      restoreAppCredit(o, o.userId, 'Crédito devolvido: lojinha não paga');
      o.history = o.history || [];
      o.history.push({ status: o.status, at: Date.now(), note: 'Pagamento não concluído no prazo; reserva de estoque liberada.' });
      changed = true;
    }
  }
  return changed;
}
async function createShopCharge(order, user) {
  const customer = await ensureFamilyCustomer(user);
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const charge = await asaasRequest('POST', '/payments', {
    customer,
    billingType: order.paymentMethod === 'card' ? 'CREDIT_CARD' : 'PIX',
    value: payableAmount(order), dueDate: due,
    description: 'CuidaGo — lojinha Prepara Téc (' + order.items.map(i => i.quantity + 'x ' + i.name).join(', ').slice(0, 120) + ')',
    externalReference: 'shop:' + order.id,
  });
  order.paymentError = null; order.pixUnavailable = false;
  order.payment = { provider: 'asaas', chargeId: charge.id, status: 'pending',
    amount: payableAmount(order), invoiceUrl: charge.invoiceUrl || null,
    pixPayload: null, pixQrImage: null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
  if (order.paymentMethod === 'pix') await ensurePixQr(order.payment);
  return order.payment;
}
// Pagamento confirmado tarde demais (pedido cancelado, ou expirado sem
// estoque p/ reviver): nao revive nem baixa estoque; o valor vira credito
// no app uma unica vez (payment.status='credited' trava a repeticao).
function creditLatePaidOrder(order, userId, via, notify) {
  if (!order.payment) order.payment = { provider: pagamentoReal() ? 'asaas' : 'simulado', status: 'pending', amount: payableAmount(order), createdAt: Date.now(), paidAt: null };
  if (['paid', 'credited', 'refunded'].includes(order.payment.status)) return false;
  const jaRestaurado = order.creditRestored ? round2(Math.min(order.creditApplied || 0, order.total || 0)) : 0;
  const amount = round2(Math.max(0, (order.total || 0) - jaRestaurado));
  order.latePaidAt = Date.now();
  order.lateCreditedAmount = amount;
  order.payment.status = 'credited';
  order.payment.paidAt = order.latePaidAt;
  order.payment.paidVia = via || null;
  if (amount > 0) addFamilyCredit(userId, amount, order.id, 'Pagamento após cancelamento');
  order.history = order.history || [];
  order.history.push({ status: order.status, at: Date.now(), note: 'Pagamento confirmado após o cancelamento/expiração: R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app, sem reviver o pedido.' });
  try { if (notify) notify(amount); } catch (e) { /* aviso nao desfaz o credito */ }
  return true;
}
function markShopOrderPaid(order, via) {
  if (via === 'simulado' && !pagamentoSimuladoPermitido()) return false;
  if (!order.payment) order.payment = { provider: pagamentoReal() ? 'asaas' : 'simulado', status: 'pending', amount: payableAmount(order), createdAt: Date.now(), paidAt: null };
  if (['paid', 'credited', 'refunded'].includes(order.payment.status)) return false;
  if (order.status === 'cancelled') {
    return creditLatePaidOrder(order, order.userId, via, (amount) => {
      const txt = '💳 Seu pagamento da lojinha foi confirmado depois do cancelamento. R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app para usar no próximo pedido.';
      shopNotify(order, txt, '💳 Pagamento após cancelamento virou crédito');
      for (const managerId of managerIds()) {
        db.messages.push({ id: nextId('m'), orderId: null, shopOrderId: order.id, toUserId: managerId, fromUserId: order.userId, fromRole: order.role || 'family', text: '⚠️ Pagamento da lojinha confirmado após cancelamento: R$ ' + amount.toFixed(2).replace('.', ',') + ' creditados no app do cliente, sem baixar estoque.', kind: 'shop_late_paid', createdAt: Date.now() });
      }
      sendPushToUsers(managerIds(), { title: '⚠️ Lojinha: pagamento após cancelamento', body: 'R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app do cliente.', tag: 'shop-late-paid-' + order.id, url: '/?abrir=compra-lojinha:' + order.id, kind: 'shop_late_paid', shopOrderId: order.id }, { urgency: 'high', ttl: 86400 });
    });
  }
  // Expirado sem estoque p/ reviver: mesmo caminho de credito, sem baixar.
  if (order.status === 'expired_unpaid' && (order.items || []).some(it => {
    const prod = (db.shopProducts || []).find(pr => pr.id === it.productId);
    return !prod || (it.quantity || 0) > shopStockAvailable(prod);
  })) {
    return creditLatePaidOrder(order, order.userId, via, (amount) => {
      const txt = '💳 Seu pagamento da lojinha foi confirmado, mas o produto acabou no estoque. R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app para usar no próximo pedido.';
      shopNotify(order, txt, '💳 Pagamento virou crédito (sem estoque)');
      for (const managerId of managerIds()) {
        db.messages.push({ id: nextId('m'), orderId: null, shopOrderId: order.id, toUserId: managerId, fromUserId: order.userId, fromRole: order.role || 'family', text: '⚠️ Pagamento da lojinha confirmado após expirar, sem estoque p/ reviver: R$ ' + amount.toFixed(2).replace('.', ',') + ' creditados no app do cliente.', kind: 'shop_late_paid', createdAt: Date.now() });
      }
      sendPushToUsers(managerIds(), { title: '⚠️ Lojinha: pagamento sem estoque', body: 'R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app do cliente.', tag: 'shop-late-paid-' + order.id, url: '/?abrir=compra-lojinha:' + order.id, kind: 'shop_late_paid', shopOrderId: order.id }, { urgency: 'high', ttl: 86400 });
    });
  }
  // Pagou tarde apos expirar: credito ja devolvido e re-reservado, senao
  // a familia ficava com a mercadoria E o credito de volta.
  if (['awaiting_payment','expired_unpaid'].includes(order.status)) reReserveRestoredCredit(order, order.userId, { shopOrderId: order.id });
  order.payment.status = 'paid';
  order.payment.paidChargeId = order.payment.paidChargeId || order.payment.chargeId || null;
  order.payment.paidAt = Date.now();
  order.payment.paidVia = via || null;
  order.paidAt = order.payment.paidAt;
  requestCardAnticipation(order.payment, order.paymentMethod).then(() => saveDb()).catch(() => {});
  // Estoque baixa SO agora, com pagamento confirmado.
  if (!order.stockDecremented) {
    for (const it of (order.items || [])) {
      const prod = (db.shopProducts || []).find(pr => pr.id === it.productId);
      if (prod) prod.stock = Math.max(0, Math.floor(Number(prod.stock) || 0) - (it.quantity || 0));
    }
    order.stockDecremented = true;
  }
  if (order.status === 'awaiting_payment' || order.status === 'expired_unpaid') {
    order.status = 'paid';
    // Entrega de moto/carro da lojinha: cria a corrida ja paga (produto sem
    // comissao; corrida divide 20% Bruno / 80% motoqueiro-motorista).
    if (order.fulfillment === 'delivery' && ['moto','car'].includes(order.deliveryVehicle) && (order.deliveryFee || 0) > 0
        && !(db.deliveryOrders || []).some(o => o.shopOrderId === order.id)) {
      const dcfg = deliveryConfig();
      const platformAmount = round2(order.deliveryFee * (order.deliveryVehicle === 'car' ? dcfg.carPlatformPct : dcfg.errandPlatformPct) / 100);
      const ride = { id: nextId('delord'), kind: 'shop', vehicleType: order.deliveryVehicle,
        shopOrderId: order.id, familyId: order.userId, payerRole: order.role,
        pharmacyId: null, shiftOrderId: null, items: order.items,
        productSubtotal: 0, deliveryFee: order.deliveryFee, distanceKm: order.distanceKm != null ? order.distanceKm : null,
        total: order.deliveryFee, fulfillment: order.deliveryVehicle,
        packageSize: order.packageSize || 'pequeno', weightKg: order.weightKg || 0,
        suggestedVehicle: order.suggestedVehicle || null,
        commissionPct: 0, commissionAmount: 0, pharmacyAmount: 0,
        platformPct: order.deliveryVehicle === 'car' ? dcfg.carPlatformPct : dcfg.errandPlatformPct,
        courierAmount: round2(order.deliveryFee - platformAmount), platformAmount,
        rateSnapshot: makeRateSnapshot({ baseAmount: order.deliveryFee,
          commissionAmount: platformAmount,
          receiverAmount: round2(order.deliveryFee - platformAmount),
          components: [{ label: order.deliveryVehicle === 'car' ? 'corrida carro' : 'corrida moto',
            pct: order.deliveryVehicle === 'car' ? dcfg.carPlatformPct : dcfg.errandPlatformPct,
            baseAmount: order.deliveryFee, commissionAmount: platformAmount,
            receiverAmount: round2(order.deliveryFee - platformAmount) }] }),
        pickupAddress: order.pickupGeo || { street: shopConfig().pickupAddress, number: '', neighborhood: '', city: 'Contagem', complement: '', lat: shopConfig().pickupLat, lng: shopConfig().pickupLng },
        dropoffAddress: order.address,
        description: 'Entrega da lojinha Prepara Téc: ' + order.items.map(i => i.quantity + 'x ' + i.name).join(', ') + '. Coletar na loja com foto.',
        note: order.note || '', paymentMethod: order.paymentMethod,
        status: 'waiting_courier', paymentExpiresAt: null,
        payment: { provider: 'lojinha', status: 'paid', amount: order.deliveryFee, createdAt: Date.now(), paidAt: Date.now() },
        paymentError: null, pixUnavailable: false, stockDecremented: true,
        courierId: null, courierLat: null, courierLng: null, courierLocAt: null,
        pickupPhoto: null, deliveryPhoto: null, receiverName: null, settledAt: null, rating: null,
        courierDispatchAt: Date.now(), searchRadiusKm: dcfg.acceptRadiusKm, lastRadiusExpandAt: Date.now(), history: [{ status: 'waiting_courier', at: Date.now(), note: 'Pedido da lojinha pago; aguardando ' + (order.deliveryVehicle === 'car' ? 'motorista' : 'motoqueiro') + '.' }],
        createdAt: Date.now(), paidAt: Date.now() };
      stampServiceContract(ride,'transporte-entrega',null); db.deliveryOrders.push(ride);
      order.deliveryOrderId = ride.id;
      pushDeliveryToCouriers(ride);
    }
    order.history = order.history || [];
    order.history.push({ status: 'paid', at: Date.now(), note: 'Pagamento confirmado (' + (via || '') + ').' });
    shopNotify(order,
      order.fulfillment === 'delivery'
        ? '✅ Pagamento confirmado! Seu pedido da lojinha foi recebido e será separado para entrega.'
        : '✅ Pagamento confirmado! Seu pedido da lojinha foi recebido. Avisamos aqui quando estiver pronto para retirada em ' + shopConfig().pickupAddress + '.',
      '🛒 Pedido da lojinha pago');
    const managerIds = db.users.filter(x => x.role === 'manager' && !x.deletedAt).map(x => x.id);
    const buyer = findUserById(order.userId);
    const itemsTxt = order.items.map(i => i.quantity + 'x ' + i.name).join(', ');
    const howTxt = order.fulfillment === 'delivery'
      ? 'Entrega em ' + ([order.address && order.address.neighborhood, order.address && order.address.city].filter(Boolean).join(', ') || 'endereço do pedido') + ' · taxa R$ ' + Number(order.deliveryFee || 0).toFixed(2).replace('.', ',')
      : 'Retirada sem taxa' + (order.pickupSchedule ? ' agendada para ' + order.pickupSchedule.label : '');
    const managerText = '🛒 COMPRA PAGA NA LOJINHA: ' + (buyer ? buyer.name : 'Cliente') + ' comprou ' + itemsTxt
      + ' — total R$ ' + Number(order.total || 0).toFixed(2).replace('.', ',') + '. ' + howTxt + '. Toque para abrir a compra.';
    for (const managerId of managerIds) {
      db.messages.push({ id: nextId('m'), orderId: null, shopOrderId: order.id, toUserId: managerId,
        fromUserId: order.userId, fromRole: order.role || 'family', text: managerText,
        kind: 'shop_sale', createdAt: Date.now() });
    }
    sendPushToUsers(managerIds, { title: '🛒 Compra paga na lojinha!',
      body: (buyer ? buyer.name + ' — ' : '') + itemsTxt + ' · R$ ' + Number(order.total || 0).toFixed(2).replace('.', ',') + '. ' + howTxt + '. Toque para abrir a compra.',
      tag: 'shop-manager-' + order.id, url: '/?abrir=compra-lojinha:' + order.id,
      kind: 'shop_sale', shopOrderId: order.id, requireInteraction: true,
      vibrate: [500, 150, 500, 150, 900] },
      { urgency: 'high', ttl: 86400 });
    return true;
  }
  return false;
}
async function refreshShopPaymentStatus(order, force) {
  if (!pagamentoReal() || !order.payment || !order.payment.chargeId) return false;
  if (['paid', 'credited', 'refunded'].includes(order.payment.status)) return false;
  if (!force && order.payment.lastCheckedAt && Date.now() - order.payment.lastCheckedAt < 10000) return false;
  order.payment.lastCheckedAt = Date.now();
  if (order.paymentMethod === 'pix' && order.payment && !order.payment.pixPayload) await ensurePixQr(order.payment);
  try {
    const pay = await asaasRequest('GET', '/payments/' + order.payment.chargeId);
    const state = syncAsaasPayment(order.payment, pay);
    if (state === 'confirmed') {
      markShopOrderPaid(order, 'polling');
      await saveDb();
      return true;
    }
    if (state === 'risk_analysis' && order.status === 'awaiting_payment') order.paymentExpiresAt = Math.max(order.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
  } catch (e) { order.payment.checkError = e.message; }
  return false;
}

// ---- CuidaGo Entrega: motoqueiro + farmácias parceiras (Bruno 2026-12-14) --
// Motoqueiro/motorista é quem se cadastrar, em qualquer lugar; liberação imediata (Bruno 2026-12-15).
// Só encomendas — nunca transportar pessoa/idoso de moto.
function deliveryConfig() {
  const c = (db.settings && db.settings.delivery) || {};
  const pct = (v, d) => Math.min(90, Math.max(0, Number(v != null ? v : d) || 0));
  const money = (v, d) => Math.max(0, round2(Number(v != null ? v : d) || 0));
  const storeCommissionPct = pct(c.storeCommissionPct != null ? c.storeCommissionPct : c.commissionMotoPct, 15);
  return {
    storeCommissionPct,
    // Compatibilidade: campos antigos sempre iguais a comissao unica, para
    // o preco nunca voltar a variar conforme quem entrega.
    commissionOwnDeliveryPct: storeCommissionPct,
    commissionMotoPct: storeCommissionPct,
    errandPlatformPct: pct(c.errandPlatformPct, 20),
    baseFee: money(c.baseFee, 2), perKm: money(c.perKm, 1.1),
    perMinute: money(c.perMinute, 0.15),
    avgSpeedKmh: Math.min(80, Math.max(5, Number(c.avgSpeedKmh) || 30)),
    minFee: money(c.minFee, 6),
    carBaseFee: money(c.carBaseFee, 3), carPerKm: money(c.carPerKm, 1.6),
    carPerMinute: money(c.carPerMinute, 0.25), carMinFee: money(c.carMinFee, 8),
    carPlatformPct: pct(c.carPlatformPct, 20),
    waitFreeMinutes: Math.min(120, Math.max(0, Number(c.waitFreeMinutes != null && (c.waitFreeMinutes !== 15 || c.waitToleranceV2) ? c.waitFreeMinutes : 10) || 0)),
    waitPerMinute: money(c.waitPerMinute, 0.75),
    waitCapMinutes: Math.min(720, Math.max(30, Number(c.waitCapMinutes != null && (c.waitCapMinutes !== 240 || c.waitCap5hV1) ? c.waitCapMinutes : 300) || 300)),
    acceptRadiusKm: Math.min(200, Math.max(1, Number(c.acceptRadiusKm) || 25)),
    courierAcceptAlertMinutes: Math.min(180, Math.max(1, Number(c.courierAcceptAlertMinutes) || 10)),
    courierRadiusExpandMinutes: Math.min(120, Math.max(1, Number(c.courierRadiusExpandMinutes) || 5)),
    courierRadiusExpandKm: Math.min(100, Math.max(1, Number(c.courierRadiusExpandKm) || 10)),
    courierMaxRadiusKm: Math.min(500, Math.max(5, Number(c.courierMaxRadiusKm) || 100)),
  };
}
function cleanAddress(a) {
  a = a || {};
  const street = String(a.street || '').trim().slice(0, 200);
  const city = String(a.city || '').trim().slice(0, 100);
  if (!street || !city) return null;
  return { street, number: String(a.number || '').trim().slice(0, 30),
    neighborhood: String(a.neighborhood || '').trim().slice(0, 100), city,
    state: String(a.state || '').trim().toUpperCase().slice(0, 2),
    zip: String(a.zip || '').trim().slice(0, 12),
    complement: String(a.complement || '').trim().slice(0, 120),
    // Coordenada do cliente nunca precifica: servidor geocodifica o texto.
    lat: null, lng: null };
}
async function ensureAddressGeo(addr) {
  if (addr && (addr.lat == null || addr.lng == null)) {
    const geo = await geocode(addressString(addr));
    if (geo) { addr.lat = geo.lat; addr.lng = geo.lng; }
  }
  return addr;
}
function deliveryDistanceKm(pickup, dropoff) {
  if (pickup && dropoff && pickup.lat != null && pickup.lng != null && dropoff.lat != null && dropoff.lng != null) {
    return Math.round(haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng) * 10) / 10;
  }
  return null;
}
function deliveryFeeFor(distanceKm, vehicleType) {
  const cfg = deliveryConfig();
  const km = distanceKm != null && isFinite(distanceKm) ? Math.max(0, distanceKm) : 15; // sem localizar: estimativa conservadora, nunca barata
  const minutes = km / cfg.avgSpeedKmh * 60;
  if (vehicleType === 'car') return round2(Math.max(cfg.carMinFee, cfg.carBaseFee + cfg.carPerKm * km + cfg.carPerMinute * minutes));
  return round2(Math.max(cfg.minFee, cfg.baseFee + cfg.perKm * km + cfg.perMinute * minutes));
}
function waitingQuote(minutes) {
  const cfg = deliveryConfig();
  const estimated = Math.min(cfg.waitCapMinutes, Math.max(0, Math.round(Number(minutes) || 0)));
  const billable = Math.max(0, estimated - cfg.waitFreeMinutes);
  return { estimatedMinutes: estimated, freeMinutes: cfg.waitFreeMinutes,
    perMinute: cfg.waitPerMinute, capMinutes: cfg.waitCapMinutes,
    billableMinutes: billable, fee: round2(billable * cfg.waitPerMinute) };
}
function deliveryExamples(vehicleType) {
  const cfg = deliveryConfig();
  const pctv = vehicleType === 'car' ? cfg.carPlatformPct : cfg.errandPlatformPct;
  return [3, 5, 10].map(km => {
    const price = deliveryFeeFor(km, vehicleType);
    const commission = round2(price * pctv / 100);
    return { km, minutes: Math.round(km / cfg.avgSpeedKmh * 60), price,
      commission, courier: round2(price - commission) };
  });
}
// Pacote grande/pesado (fralda etc.) nao cabe na moto: sugere CARRO.
function cleanPackageSize(v) { return v === 'grande' ? 'grande' : 'pequeno'; }
function cleanWeightKg(v) { return Math.min(500, Math.max(0, round2(Number(v) || 0))); }
function packageSuggestion(items) {
  const list = Array.isArray(items) ? items : [];
  const totalWeightKg = round2(list.reduce((a, it) => a + cleanWeightKg(it.weightKg) * Math.max(1, Math.round(Number(it.quantity) || 1)), 0));
  const hasLarge = list.some(it => cleanPackageSize(it.packageSize) === 'grande');
  const suggestedVehicle = (hasLarge || totalWeightKg >= 10) ? 'car' : 'moto';
  return { suggestedVehicle, totalWeightKg,
    packageSize: hasLarge ? 'grande' : 'pequeno',
    suggestionReason: suggestedVehicle === 'car'
      ? 'Pacote grande/pesado (' + (hasLarge ? 'marcado como grande' : totalWeightKg + ' kg') + '): recomendamos entrega de CARRO, porque pode nao caber na moto.'
      : 'Pacote pequeno/leve: moto costuma bastar e sai mais barato.' };
}
function pharmacyOf(user) {
  if (!user || user.role !== 'pharmacy') return null;
  return (db.pharmacies || []).find(ph => ph.ownerUserId === user.id && !ph.deletedAt) || null;
}
// Foto do produto da loja: imagem comprimida embutida ou link https.
function cleanProductPhoto(v) {
  const photo = String(v || '').trim();
  if (!photo) return '';
  if (/^https:\/\/[^\s]{1,500}$/i.test(photo)) return photo;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) && photo.length <= 1500 * 1024) return photo;
  return null;
}
// Logotipo/foto da loja: imagem pequena embutida ou link https.
function cleanStoreLogo(v) {
  const logo = String(v || '').trim();
  if (!logo) return '';
  if (/^https:\/\/[^\s]{1,500}$/i.test(logo)) return logo;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) && logo.length <= 900 * 1024) return logo;
  return null;
}
function pharmacyView(ph, viewer) {
  if (!ph) return null;
  const out = { id: ph.id, name: ph.name, storeType: ph.storeType || '', logo: ph.logo || null, address: ph.address, phone: ph.phone,
    city: ph.address && ph.address.city || '', status: ph.status,
    ownDelivery: ph.ownDelivery !== false, motoDelivery: ph.motoDelivery !== false,
    createdAt: ph.createdAt };
  if (viewer && (viewer.role === 'manager' || ph.ownerUserId === viewer.id)) {
    out.cnpj = ph.cnpj; out.responsible = ph.responsible; out.ownerUserId = ph.ownerUserId;
    out.email = ph.email;
  }
  return out;
}
function storeNetPrice(pr) {
  const net = Number(pr && pr.netPrice) > 0 ? Number(pr.netPrice) : Number(pr && pr.price);
  return round2(Math.max(0, net || 0));
}
function storeGrossPrice(netPrice, commissionPct) {
  const pctv = Math.min(90, Math.max(0, Number(commissionPct) || 0));
  return round2(Math.max(0, Number(netPrice) || 0) / (1 - pctv / 100));
}
function pharmacyProductView(pr, viewer) {
  if (!pr) return null;
  const ph = (db.pharmacies || []).find(x => x.id === pr.pharmacyId);
  const cfg = deliveryConfig();
  const netPrice = storeNetPrice(pr);
  const fixedPrice = storeGrossPrice(netPrice, cfg.storeCommissionPct);
  const priceOwnDelivery = fixedPrice;
  const priceCuidaGoDelivery = fixedPrice;
  const out = { id: pr.id, pharmacyId: pr.pharmacyId, pharmacyName: ph ? ph.name : '',
    name: pr.name, size: pr.size || '', packageSize: cleanPackageSize(pr.packageSize), weightKg: cleanWeightKg(pr.weightKg), description: pr.description || '',
    photo: pr.photo || null,
    // Preco FIXO do cliente, igual em retirada/entrega propria/CuidaGo.
    // A loja recebe netPrice integralmente; entrega e cobrada a parte.
    price: fixedPrice, priceOwnDelivery, priceCuidaGoDelivery,
    stock: Math.max(0, Math.floor(Number(pr.stock) || 0)),
    stockAvailable: pharmacyStockAvailable(pr), active: !!pr.active,
    createdAt: pr.createdAt, updatedAt: pr.updatedAt };
  if (viewer && (viewer.role === 'manager' || (ph && ph.ownerUserId === viewer.id))) {
    out.netPrice = netPrice;
    out.storeCommissionPct = cfg.storeCommissionPct;
    out.commissionOwnDeliveryPct = cfg.storeCommissionPct;
    out.commissionCuidaGoDeliveryPct = cfg.storeCommissionPct;
  }
  return out;
}
function pharmacyReservedQty(productId, exceptOrderId) {
  let q = 0;
  for (const o of (db.deliveryOrders || [])) {
    if (o.id === exceptOrderId || o.status !== 'awaiting_payment') continue;
    if (o.paymentExpiresAt && Date.now() > o.paymentExpiresAt) continue;
    for (const it of (o.items || [])) if (it.productId === productId) q += it.quantity || 0;
  }
  return q;
}
function pharmacyStockAvailable(pr) {
  return Math.max(0, Math.floor(Number(pr.stock) || 0) - pharmacyReservedQty(pr.id));
}
const DELIVERY_STATUS_LABEL = {
  awaiting_payment: 'Aguardando pagamento',
  paid_waiting_pharmacy: 'Pago — farmácia separando',
  waiting_courier: 'Aguardando motoqueiro/motorista',
  courier_accepted: 'Motoqueiro a caminho da coleta',
  collected: 'Coletado — a caminho da entrega',
  waiting_destination: 'Motorista aguardando no destino (relógio de espera rodando)',
  returning: 'Voltando com o idoso',
  out_for_delivery: 'Saiu para entrega',
  delivered: 'Entregue', cancelled: 'Cancelado', ready_pickup: 'Pronto para retirar no local',
  expired_unpaid: 'Expirado sem pagamento', scheduled_paid: 'Pago e agendado — motorista será chamado perto do horário',
};
function deliveryOrderView(o, viewer) {
  if (!o) return null;
  const out = { ...o, items: (o.items || []).map(it => ({ ...it })), statusLabel: DELIVERY_STATUS_LABEL[o.status] || o.status }; delete out._prevChargeIds; delete out.duplicateCredits;
  if (out.payment) { out.payment = { ...out.payment }; delete out.payment.invoiceUrl;
    if (!viewer || (viewer.id !== o.familyId && viewer.role !== 'manager')) { delete out.payment.pixPayload; delete out.payment.pixQrImage; delete out.payment.chargeId; } }
  if (out.extraPayment) { out.extraPayment = { ...out.extraPayment }; delete out.extraPayment.invoiceUrl;
    if (!viewer || (viewer.id !== o.familyId && viewer.role !== 'manager')) { delete out.extraPayment.pixPayload; delete out.extraPayment.pixQrImage; delete out.extraPayment.chargeId; } }
  if (o.kind === 'pharmacy' && ['moto','car'].includes(o.fulfillment)) {
    out.pharmacyPrepStatus = o.pharmacyPrepStatus || (o.status === 'paid_waiting_pharmacy' ? 'preparing' : 'ready');
    out.pharmacyPreparing = out.pharmacyPrepStatus === 'preparing';
    out.preparingMinutes = o.paidAt ? Math.max(0, Math.floor((Date.now() - o.paidAt) / 60000)) : 0;
    if (out.pharmacyPreparing && o.courierId) out.statusLabel = 'Farmácia separando — ' + (o.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' a caminho';
    else if (out.pharmacyPreparing) out.statusLabel = 'Farmácia separando + chamando ' + (o.vehicleType === 'car' ? 'motorista' : 'motoqueiro');
  }
  if (o.waitStartedAt) out.waitElapsedMinutes = Math.max(0, Math.floor(((o.waitEndedAt || Date.now()) - o.waitStartedAt) / 60000));
  out.waitPaidMinutes = o.waitEstimatedMinutes || 0;
  out.waitAuthorizationRequired = !!(o.kind === 'elderly_ride' && o.roundTrip && o.status === 'waiting_destination' && out.waitElapsedMinutes >= out.waitPaidMinutes);
  const fam = findUserById(o.familyId);
  const courier = o.courierId ? findUserById(o.courierId) : null;
  const ph = o.pharmacyId ? (db.pharmacies || []).find(x => x.id === o.pharmacyId) : null;
  out.pharmacyName = ph ? ph.name : (o.kind === 'shop' ? 'Lojinha Prepara Téc' : null);
  if (viewer && viewer.role === 'manager') {
    out.familyName = fam ? fam.name : ''; out.familyPhone = fam ? (fam.phone || '') : '';
    out.courierName = courier ? courier.name : null;
    out.courierPhone = courier ? (courier.phone || '') : '';
  } else if (viewer && ['family','caregiver'].includes(viewer.role)) {
    // Família vê total/produto/entrega, nunca a divisão interna.
    delete out.commissionPct; delete out.commissionAmount; delete out.pharmacyAmount;
    delete out.courierAmount; delete out.platformAmount; delete out.platformPct; delete out.rateSnapshot; delete out.productNetSubtotal;
    for (const it of (out.items || [])) { delete it.unitNetPrice; delete it.lineNetTotal; }
    out.courierName = courier ? courier.name : null;
    out.courierPlate = courier ? plateFor(courier, o.vehicleType || 'moto') : '';
    out.courierPhoto = courier ? (courier.photo || null) : null;
  } else if (viewer && ['courier','driver'].includes(viewer.role)) {
    delete out.commissionPct; delete out.commissionAmount; delete out.pharmacyAmount;
    delete out.platformAmount; delete out.platformPct; delete out.rateSnapshot; delete out.productNetSubtotal;
    for (const it of (out.items || [])) { delete it.unitNetPrice; delete it.lineNetTotal; }
    out.familyName = o.courierId === viewer.id && fam ? fam.name : null;
    if (o.courierId !== viewer.id) {
      // Antes de aceitar: bairros/cidades e ganho, sem endereço exato.
      out.pickupAddress = o.pickupAddress ? { neighborhood: o.pickupAddress.neighborhood || '', city: o.pickupAddress.city || '' } : null;
      out.dropoffAddress = o.dropoffAddress ? { neighborhood: o.dropoffAddress.neighborhood || '', city: o.dropoffAddress.city || '' } : null;
      delete out.courierLat; delete out.courierLng;
      delete out.description; delete out.note; delete out.receiverName;
      delete out.pickupPhoto; delete out.deliveryPhoto;
    }
  } else if (viewer && viewer.role === 'pharmacy') {
    delete out.courierAmount; delete out.platformAmount; delete out.platformPct; delete out.rateSnapshot;
    out.familyName = fam ? fam.name : '';
    out.courierName = courier ? courier.name : null;
  }
  return out;
}
function deliveryNotify(order, userIds, text, title) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  for (const id of ids) {
    db.messages.push({ id: nextId('m'), orderId: null, deliveryOrderId: order.id,
      toUserId: id, fromUserId: 'manager', fromRole: 'manager',
      text, kind: 'delivery', createdAt: Date.now() });
  }
  if (ids.length) sendPushToUsers(ids, { title: title || '🛵 CuidaGo Entrega', body: text,
    tag: 'delivery-' + order.id, url: '/', kind: 'delivery', deliveryOrderId: order.id },
    { urgency: 'high', ttl: 86400 });
}
function managerIds() { return db.users.filter(x => x.role === 'manager' && !x.deletedAt).map(x => x.id); }
function expireDeliveryOrders() {
  let changed = false;
  // Nenhum motoqueiro/motorista aceitou no prazo: alerta Gestora, farmácia
  // e família, SEM cancelar o pedido pago (Bruno 2026-12-14).
  const alertMin = deliveryConfig().courierAcceptAlertMinutes;
  const dc = deliveryConfig();
  for (const o of (db.deliveryOrders || [])) {
    // Busca amplia o raio automaticamente enquanto aguarda aceite.
    if (o.status === 'waiting_courier' && !o.courierId && o.courierDispatchAt) {
      if (!o.searchRadiusKm) o.searchRadiusKm = dc.acceptRadiusKm;
      const lastExpand = o.lastRadiusExpandAt || o.courierDispatchAt;
      if (Date.now() - lastExpand >= dc.courierRadiusExpandMinutes * 60000
          && o.searchRadiusKm < dc.courierMaxRadiusKm) {
        o.searchRadiusKm = Math.min(dc.courierMaxRadiusKm, o.searchRadiusKm + dc.courierRadiusExpandKm);
        o.lastRadiusExpandAt = Date.now();
        o.history = o.history || [];
        o.history.push({ status: o.status, at: Date.now(), note: 'Busca ampliada automaticamente para raio de ' + o.searchRadiusKm + ' km.' });
        pushDeliveryToCouriers(o);
        changed = true;
      }
    }
    if (o.status === 'waiting_courier' && !o.courierId && o.payment && o.payment.status === 'paid'
        && !o.courierAcceptAlertAt && o.courierDispatchAt
        && Date.now() >= (o.nextCourierAlertAt || (o.courierDispatchAt + alertMin * 60000))) {
      o.courierAcceptAlertAt = Date.now();
      o.history = o.history || [];
      o.history.push({ status: o.status, at: Date.now(), note: 'Nenhum ' + (o.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' aceitou em ' + alertMin + ' min. Gestora, farmácia e família alertadas; pedido continua pago e aberto.' });
      const ph = o.pharmacyId ? (db.pharmacies || []).find(x => x.id === o.pharmacyId) : null;
      const who = o.vehicleType === 'car' ? 'motorista' : 'motoqueiro';
      // Chat automático do pedido (Bruno): opções sem depender da Gestora.
      o.familyOptionsAt = Date.now();
      db.messages.push({ id: nextId('m'), orderId: null, deliveryOrderId: o.id, toUserId: o.familyId,
        fromUserId: 'manager', fromRole: 'manager', kind: 'delivery_auto_options',
        text: '🤖 CuidaGo automático: ainda nenhum ' + who + ' aceitou seu pedido. Escolha no pedido: 1) Aguardar mais (busca continua ampliando o raio) · 2) Cancelar com estorno total · 3) Aumentar o valor da entrega para atrair ' + who + (o.vehicleType === 'moto' ? ' · 4) Trocar moto por carro' : '') + (['pharmacy','shop'].includes(o.kind) ? ' · 5) Retirar no local' : '') + '.',
        data: { options: ['wait_more','cancel_refund','increase_delivery', ...(o.vehicleType === 'moto' ? ['switch_car'] : []), ...(['pharmacy','shop'].includes(o.kind) ? ['pickup_instead'] : [])] },
        createdAt: Date.now() });
      deliveryNotify(o, [o.familyId], '⏳ Ainda nenhum ' + who + ' aceitou. Abra o app e escolha: aguardar mais, cancelar com estorno total, aumentar o valor da entrega para atrair ' + who + (o.vehicleType === 'moto' ? ', trocar para carro' : '') + (['pharmacy','shop'].includes(o.kind) ? ' ou retirar no local' : '') + '. A busca continua ampliando o raio.', 'CuidaGo Entrega — escolha o que fazer');
      if (ph) deliveryNotify(o, [ph.ownerUserId], '⏳ Nenhum ' + who + ' aceitou ainda o pedido pago. Continue separando/marque pronto; a Gestora foi avisada.', 'CuidaGo Entrega');
      deliveryNotify(o, managerIds(), '⚠️ Entrega paga sem ' + who + ' há ' + alertMin + ' min. Pedido continua aberto; chame alguém ou acompanhe em Finanças.', 'CuidaGo Entrega sem aceite');
      pushDeliveryToCouriers(o);
      changed = true;
    }
  }
  for (const o of (db.deliveryOrders || [])) {
    if (o.kind === 'elderly_ride' && o.roundTrip && o.status === 'waiting_destination' && o.waitStartedAt) {
      const elapsed = Math.floor((Date.now() - o.waitStartedAt) / 60000);
      const paidMin = o.waitEstimatedMinutes || 0;
      if (elapsed >= Math.max(0, paidMin - 10) && elapsed < paidMin && !o.waitSoonAlertAt) {
        o.waitSoonAlertAt = Date.now();
        deliveryNotify(o, [o.familyId], '⏳ A espera paga do idoso acaba em até 10 min (' + paidMin + ' min pagos). Se a consulta demorar mais, autorize e pague +1h agora — sem pagamento confirmado, o motorista não continua esperando além do tempo pago.', 'CuidaGo — espera acabando');
        changed = true;
      }
      if (elapsed >= paidMin && !o.waitOverrunAlertAt) {
        o.waitOverrunAlertAt = Date.now();
        o.history = o.history || [];
        o.history.push({ status: o.status, at: Date.now(), note: 'Estimativa de espera paga (' + paidMin + ' min) atingida sem extensão paga. Família precisa autorizar e pagar +1h para continuar a espera.' });
        deliveryNotify(o, [o.familyId], '⚠️ A espera paga acabou (' + paidMin + ' min). Autorize e pague +1h agora para o motorista continuar esperando. Não existe pagar depois.', 'CuidaGo — autorize a espera');
        if (o.courierId) deliveryNotify(o, [o.courierId], '⚠️ Estimativa de espera paga atingida. A família foi avisada para autorizar e pagar +1h antes de você continuar esperando além do tempo pago. Fale com a Gestora se não autorizarem.', 'CuidaGo — espera sem extensão paga');
        deliveryNotify(o, managerIds(), '⚠️ Espera do idoso atingiu a estimativa paga sem extensão paga. Família e motorista avisados.', 'CuidaGo — espera');
        changed = true;
      }
    }
  }
  for (const o of (db.deliveryOrders || [])) {
    if (o.status === 'awaiting_payment' && o.paymentExpiresAt && Date.now() > o.paymentExpiresAt
        && !(o.payment && o.payment.status === 'paid')) {
      o.status = 'expired_unpaid';
      restoreAppCredit(o, o.familyId, 'Crédito devolvido: entrega não paga');
      o.history = o.history || [];
      o.history.push({ status: o.status, at: Date.now(), note: 'Pagamento não concluído no prazo.' });
      changed = true;
    }
  }
  return changed;
}
async function createDeliveryCharge(order, user) {
  const customer = await ensureFamilyCustomer(user);
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const charge = await asaasRequest('POST', '/payments', {
    customer,
    billingType: order.paymentMethod === 'card' ? 'CREDIT_CARD' : 'PIX',
    value: payableAmount(order), dueDate: due,
    description: 'CuidaGo — ' + (order.kind === 'person_ride' ? 'corrida ' + (order.vehicleType === 'car' ? 'de carro' : 'de moto') : order.kind === 'pharmacy' ? 'farmácia parceira' : order.kind === 'shop' ? 'lojinha Prepara Téc' : 'busca/entrega avulsa'),
    externalReference: 'delivery:' + order.id,
  });
  order.paymentError = null; order.pixUnavailable = false;
  order.payment = { provider: 'asaas', chargeId: charge.id, status: 'pending',
    amount: payableAmount(order), invoiceUrl: charge.invoiceUrl || null,
    pixPayload: null, pixQrImage: null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
  if (order.paymentMethod === 'pix') await ensurePixQr(order.payment);
  return order.payment;
}
function markDeliveryOrderPaid(order, via) {
  if (via === 'simulado' && !pagamentoSimuladoPermitido()) return false;
  if (!order.payment) order.payment = { provider: pagamentoReal() ? 'asaas' : 'simulado', status: 'pending', amount: payableAmount(order), createdAt: Date.now(), paidAt: null };
  if (['paid', 'credited', 'refunded'].includes(order.payment.status)) return false;
  if (order.status === 'cancelled') {
    return creditLatePaidOrder(order, order.familyId, via, (amount) => {
      deliveryNotify(order, [order.familyId], '💳 Seu pagamento foi confirmado depois do cancelamento. R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app para usar no próximo pedido.', '💳 Pagamento após cancelamento virou crédito');
      deliveryNotify(order, managerIds(), '⚠️ Pagamento de entrega confirmado após cancelamento: R$ ' + amount.toFixed(2).replace('.', ',') + ' creditados no app da família, sem reviver o pedido nem baixar estoque.', '⚠️ Entrega: pagamento após cancelamento');
    });
  }
  // Farmacia expirada sem estoque p/ reviver: credito, sem baixar estoque
  // nem mandar motoqueiro coletar o que nao existe (igual lojinha).
  if (order.status === 'expired_unpaid' && order.kind === 'pharmacy' && (order.items || []).some(it => {
    const pr = (db.pharmacyProducts || []).find(x => x.id === it.productId);
    return !pr || (it.quantity || 0) > pharmacyStockAvailable(pr);
  })) {
    return creditLatePaidOrder(order, order.familyId, via, (amount) => {
      deliveryNotify(order, [order.familyId], '💳 Seu pagamento foi confirmado, mas o produto acabou no estoque da farmácia. R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app para o próximo pedido.', '💳 Pagamento virou crédito (sem estoque)');
      deliveryNotify(order, managerIds(), '⚠️ Pagamento de farmácia confirmado após expirar, sem estoque: R$ ' + amount.toFixed(2).replace('.', ',') + ' creditados no app da família.', '⚠️ Farmácia: pagamento sem estoque');
    });
  }
  if (['awaiting_payment','expired_unpaid'].includes(order.status)) reReserveRestoredCredit(order, order.familyId, { deliveryOrderId: order.id });
  order.payment.status = 'paid';
  order.payment.paidChargeId = order.payment.paidChargeId || order.payment.chargeId || null;
  order.payment.paidAt = Date.now();
  order.payment.paidVia = via || null;
  order.paidAt = order.payment.paidAt;
  requestCardAnticipation(order.payment, order.paymentMethod).then(() => saveDb()).catch(() => {});
  if (!order.stockDecremented && order.kind === 'pharmacy') {
    for (const it of (order.items || [])) {
      const pr = (db.pharmacyProducts || []).find(x => x.id === it.productId);
      if (pr) pr.stock = Math.max(0, Math.floor(Number(pr.stock) || 0) - (it.quantity || 0));
    }
    order.stockDecremented = true;
  }
  if (['awaiting_payment', 'expired_unpaid'].includes(order.status)) {
    const ph = order.pharmacyId ? (db.pharmacies || []).find(x => x.id === order.pharmacyId) : null;
    const cuidaGoDelivers = order.kind === 'pharmacy' && ['moto','car'].includes(order.fulfillment);
    // Farmácia + motoqueiro EM PARALELO (Bruno 2026-12-14): ao pagar, a
    // farmácia separa E o motoqueiro/motorista já é acionado para ir buscar.
    // Entrega própria da farmácia NÃO aciona moto.
    const scheduledFuture = order.scheduledAt && order.scheduledAt > Date.now() + 30 * 60000;
    order.status = scheduledFuture ? 'scheduled_paid' : (order.kind === 'pharmacy' && !cuidaGoDelivers ? 'paid_waiting_pharmacy' : 'waiting_courier');
    if (order.kind === 'pharmacy') {
      order.pharmacyPrepStatus = 'preparing';
      order.pharmacyReadyAt = null;
    }
    if (order.status === 'waiting_courier') { order.courierDispatchAt = Date.now(); order.searchRadiusKm = deliveryConfig().acceptRadiusKm; order.lastRadiusExpandAt = Date.now(); }
    order.history = order.history || [];
    order.history.push({ status: order.status, at: Date.now(), note: 'Pagamento confirmado (' + (via || '') + ').' + (cuidaGoDelivers ? ' Farmácia separando e ' + (order.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' acionado ao mesmo tempo.' : '') });
    deliveryNotify(order, [order.familyId],
      '✅ Pagamento confirmado! ' + (cuidaGoDelivers
        ? 'A farmácia já está separando e o ' + (order.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' já foi acionado para ir buscar.'
        : order.kind === 'pharmacy'
          ? 'A farmácia já recebeu seu pedido, vai separar e entregar.'
          : order.kind === 'person_ride' ? 'Sua corrida foi liberada para ' + (order.vehicleType === 'car' ? 'os motoristas' : 'os motoqueiros') + ' perto de você.' : 'Sua encomenda foi liberada para os motoqueiros perto da coleta.'),
      '🛵 CuidaGo Entrega pago');
    if (ph) deliveryNotify(order, [ph.ownerUserId],
      '🛵 Novo pedido pago na sua farmácia: ' + (order.items || []).map(i => i.quantity + 'x ' + i.name).join(', ') + '. Separe e marque pronto.' + (cuidaGoDelivers ? ' O ' + (order.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' já foi acionado em paralelo.' : ''),
      'Novo pedido na farmácia');
    deliveryNotify(order, managerIds(), '🛵 Pedido de entrega pago (' + DELIVERY_STATUS_LABEL[order.status] + ').', 'CuidaGo Entrega');
    if (order.status === 'waiting_courier') pushDeliveryToCouriers(order);
    return true;
  }
  return false;
}
function pushDeliveryToCouriers(order) {
  const radius = order.searchRadiusKm || deliveryConfig().acceptRadiusKm;
  const ids = db.users.filter(x => canDrive(x, order.vehicleType || 'moto') && !x.deletedAt && !x.disabledAt && x.online
    && !(order.refusedCourierIds || []).includes(x.id)
    && x.approvalStatus === 'approved' && hasBackgroundCheck(x)
    && !(x.lastLocation && order.pickupAddress && order.pickupAddress.lat != null
      && haversineKm(x.lastLocation.lat, x.lastLocation.lng, order.pickupAddress.lat, order.pickupAddress.lng) > radius)).map(x => x.id);
  if (ids.length) sendPushToUsers(ids, { title: '🛵 Nova corrida CuidaGo',
    body: 'Coleta em ' + ((order.pickupAddress && (order.pickupAddress.neighborhood || order.pickupAddress.city)) || 'perto de você') + ' — abra o app para aceitar.',
    tag: 'delivery-courier-' + order.id, url: '/', kind: 'delivery', deliveryOrderId: order.id },
    { urgency: 'high', ttl: 3600 });
}
async function refreshDeliveryPaymentStatus(order, force) {
  if (!pagamentoReal() || !order.payment || !order.payment.chargeId) return false;
  if (['paid', 'credited', 'refunded'].includes(order.payment.status)) return false;
  if (!force && order.payment.lastCheckedAt && Date.now() - order.payment.lastCheckedAt < 10000) return false;
  order.payment.lastCheckedAt = Date.now();
  if (order.paymentMethod === 'pix' && order.payment && !order.payment.pixPayload) await ensurePixQr(order.payment);
  try {
    const pay = await asaasRequest('GET', '/payments/' + order.payment.chargeId);
    const state = syncAsaasPayment(order.payment, pay);
    if (state === 'confirmed') {
      markDeliveryOrderPaid(order, 'polling');
      await saveDb();
      return true;
    }
    if (state === 'risk_analysis' && order.status === 'awaiting_payment') order.paymentExpiresAt = Math.max(order.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
  } catch (e) { order.payment.checkError = e.message; }
  return false;
}
function recordFamilyChoice(order, choice, detail) {
  order.familyChoiceLog = order.familyChoiceLog || [];
  order.familyChoiceLog.push({ choice, detail: detail || null, at: Date.now() });
  order.history = order.history || [];
  order.history.push({ status: order.status, at: Date.now(), note: 'Família escolheu no chat automático: ' + choice + (detail ? ' (' + detail + ')' : '') + '.' });
  db.messages.push({ id: nextId('m'), orderId: null, deliveryOrderId: order.id, toUserId: order.familyId,
    fromUserId: 'manager', fromRole: 'manager', kind: 'delivery_auto_options',
    text: '🤖 CuidaGo automático: sua escolha foi registrada — ' + choice + (detail ? ' (' + detail + ')' : '') + '.',
    createdAt: Date.now() });
}
async function createDeliveryExtraCharge(order, user, amount, method, purpose, description) {
  // Valor extra também abate o crédito salvo antes de cobrar Pix/cartão.
  const credit = reserveAppCredit(user.id, amount, { deliveryOrderId: order.id });
  const extra = { chargeId: null, amount: round2(amount), creditApplied: credit.creditApplied,
    chargeAmount: credit.chargeAmount, creditRestored: false, method, purpose,
    status: 'pending', invoiceUrl: null, pixPayload: null, pixQrImage: null,
    createdAt: Date.now(), paidAt: null, expiresAt: Date.now() + 30 * 60000 };
  if (credit.chargeAmount <= 0) {
    extra.provider = 'credito';
    return extra;
  }
  if (!pagamentoReal()) {
    extra.provider = 'simulado';
    return extra;
  }
  try {
    const customer = await ensureFamilyCustomer(user);
    const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const charge = await asaasRequest('POST', '/payments', {
      customer, billingType: method === 'card' ? 'CREDIT_CARD' : 'PIX',
      value: credit.chargeAmount, dueDate: due,
      description: 'CuidaGo Entrega — ' + (description || purpose),
      externalReference: 'delivery-extra:' + order.id,
    });
    extra.chargeId = charge.id;
    extra.invoiceUrl = charge.invoiceUrl || null;
    if (method === 'pix') await ensurePixQr(extra);
    return extra;
  } catch (e) {
    restoreAppCredit(extra, user.id, 'Crédito devolvido: valor extra não gerado');
    throw e;
  }
}
function applyDeliveryExtra(order, extra) {
  if (!extra || extra.appliedAt || extra.lateCreditedAt || ['credited', 'refunded'].includes(extra.status)) return false;
  if (order.status === 'cancelled') {
    if (extra.status === 'paid') return false; // ja aplicado/estornado no cancelamento
    const amount = round2(extra.chargeAmount != null ? extra.chargeAmount : (extra.amount || 0));
    extra.latePaidAt = Date.now();
    extra.lateCreditedAt = extra.latePaidAt;
    extra.status = 'credited';
    extra.paidAt = extra.paidAt || Date.now();
    if (amount > 0) addFamilyCredit(order.familyId, amount, order.id, 'Pagamento após cancelamento');
    order.history = order.history || [];
    order.history.push({ status: order.status, at: Date.now(), note: 'Valor extra confirmado após o cancelamento: R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app.' });
    try {
      deliveryNotify(order, [order.familyId], '💳 O valor extra foi confirmado depois do cancelamento. R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app para usar no próximo pedido.', '💳 Pagamento após cancelamento virou crédito');
      deliveryNotify(order, managerIds(), '⚠️ Valor extra de entrega confirmado após cancelamento: R$ ' + amount.toFixed(2).replace('.', ',') + ' creditados no app da família.', '⚠️ Entrega: extra após cancelamento');
    } catch (e) { /* aviso nao desfaz o credito */ }
    return true;
  }
  // Extra confirmado tarde demais p/ valer (corrida entregue/retirada,
  // espera ja encerrada, troca de carro apos aceite): vira credito, nunca
  // aumenta total que ninguem recebe.
  const incompatible =
    order.settledAt || ['delivered','ready_pickup'].includes(order.status)
    || (extra.purpose === 'waiting_extension' && !['collected','waiting_destination'].includes(order.status))
    || (extra.purpose === 'switch_car' && order.status !== 'waiting_courier');
  if (incompatible) {
    const amount = round2(extra.chargeAmount != null ? extra.chargeAmount : (extra.amount || 0));
    extra.latePaidAt = Date.now(); extra.lateCreditedAt = extra.latePaidAt;
    extra.status = 'credited'; extra.paidAt = extra.paidAt || Date.now();
    restoreAppCredit(extra, order.familyId, 'Crédito devolvido: valor extra confirmado tarde demais');
    if (amount > 0) addFamilyCredit(order.familyId, amount, order.id, 'Valor extra confirmado tarde demais');
    order.history = order.history || [];
    order.history.push({ status: order.status, at: Date.now(), note: 'Valor extra confirmado tarde demais para valer na corrida: R$ ' + round2(amount + (extra.creditApplied || 0)).toFixed(2).replace('.', ',') + ' voltaram como crédito no app.' });
    try {
      deliveryNotify(order, [order.familyId], '💳 O valor extra foi confirmado tarde demais para valer nesta corrida. O valor voltou como crédito no app.', '💳 Valor extra virou crédito');
      deliveryNotify(order, managerIds(), '⚠️ Valor extra de entrega confirmado tarde demais: devolvido como crédito à família.', '⚠️ Entrega: extra tardio');
    } catch (e) { /* aviso nao desfaz */ }
    return true;
  }
  reReserveRestoredCredit(extra, order.familyId, { deliveryOrderId: order.id });
  extra.appliedAt = Date.now(); extra.status = 'paid'; extra.paidAt = extra.paidAt || Date.now();
  extra.paidChargeId = extra.paidChargeId || extra.chargeId || null;
  order.total = round2(order.total + extra.amount);
  order.deliveryFee = round2(order.deliveryFee + extra.amount);
  if (extra.purpose === 'bonus') {
    order.bonusAmount = round2((order.bonusAmount || 0) + extra.amount);
    order.courierAmount = round2((order.courierAmount || 0) + extra.amount); // bônus 100% do motoqueiro
    replaceRateComponents(order, c => c.label === 'bônus entrega',
      { label: 'bônus entrega', pct: 0, baseAmount: order.bonusAmount,
        commissionAmount: 0, receiverAmount: order.bonusAmount });
  } else if (extra.purpose === 'waiting_extension') {
    const cfg = deliveryConfig();
    const platform = round2(extra.amount * cfg.carPlatformPct / 100);
    order.platformAmount = round2((order.platformAmount || 0) + platform);
    order.courierAmount = round2((order.courierAmount || 0) + extra.amount - platform);
    replaceRateComponents(order, c => false,
      { label: 'espera extra', pct: cfg.carPlatformPct, baseAmount: extra.amount,
        commissionAmount: platform, receiverAmount: round2(extra.amount - platform) });
    order.waitEstimatedMinutes = Math.min(order.waitCapMinutes || cfg.waitCapMinutes, (order.waitEstimatedMinutes || 0) + 60);
    order.waitSoonAlertAt = null; order.waitOverrunAlertAt = null;
    order.waitFee = round2((order.waitFee || 0) + extra.amount);
  } else if (extra.purpose === 'switch_car') {
    order.vehicleType = 'car';
    if (order.kind === 'pharmacy') order.fulfillment = 'car';
    const cfg = deliveryConfig();
    const baseFee = Math.max(0, order.deliveryFee - (order.bonusAmount || 0));
    const platform = round2(baseFee * cfg.carPlatformPct / 100);
    order.platformAmount = platform;
    order.platformPct = cfg.carPlatformPct;
    order.courierAmount = round2(baseFee - platform + (order.bonusAmount || 0));
    replaceRateComponents(order, c => c.label.startsWith('corrida'),
      { label: 'corrida carro', pct: cfg.carPlatformPct, baseAmount: baseFee,
        commissionAmount: platform, receiverAmount: round2(baseFee - platform) });
  }
  if (extra.purpose === 'waiting_extension') return true;
  order.courierAcceptAlertAt = null;
  order.nextCourierAlertAt = Date.now() + deliveryConfig().courierAcceptAlertMinutes * 60000;
  order.searchRadiusKm = Math.min(deliveryConfig().courierMaxRadiusKm,
    (order.searchRadiusKm || deliveryConfig().acceptRadiusKm) + deliveryConfig().courierRadiusExpandKm);
  order.lastRadiusExpandAt = Date.now();
  pushDeliveryToCouriers(order);
  return true;
}
async function settleDeliveryOrder(order) {
  // Repasses na entrega concluída; falha fica pendente visível em Finanças.
  if (order.settledAt) return;
  order.settledAt = Date.now();
  const ph = order.pharmacyId ? (db.pharmacies || []).find(x => x.id === order.pharmacyId) : null;
  if (ph && order.pharmacyAmount > 0) {
    await payoutToUser(ph.ownerUserId, order.pharmacyAmount, 'pharmacy_sale', order.id,
      'CuidaGo farmácia ' + order.id, order.paymentMethod, order.payment);
  }
  if (order.courierId && order.courierAmount > 0) {
    await payoutToUser(order.courierId, order.courierAmount, 'delivery_ride', order.id,
      'CuidaGo corrida ' + order.id, order.paymentMethod, order.payment);
  }
  if (order.commissionAmount > 0 || order.platformAmount > 0) {
    const mgr = db.users.find(x => x.role === 'manager' && !x.deletedAt);
    if (mgr) db.walletEntries.push({ id: nextId('w'), userId: mgr.id, orderId: null,
      deliveryOrderId: order.id, type: 'credit',
      amount: round2((order.commissionAmount || 0) + (order.platformAmount || 0)),
      status: 'available', kind: 'delivery_commission', createdAt: Date.now() });
  }
}
// ---- Locação de camas e utensílios hospitalares (Bruno 2026-12-23) -------
// Modelo Uber: o CuidaGo não tem cama. O locador se cadastra (pendente de
// aprovação da Gestora, como loja/farmácia), cadastra os itens dele com o
// preço mensal que ELE quer receber e as cidades/bairros de entrega. O app
// embute a taxa configurada (padrão 15%) por cima: família vê só o total
// (líquido ÷ (1 − taxa); ex.: locador R$ 300 → família R$ 352,94, locador
// recebe R$ 300, CuidaGo R$ 52,94). Família paga primeiro Pix/cartão; só
// depois do pagamento o locador vê o pedido e o contato/chat abre. O
// locador entrega, monta e retira por conta dele. Repasse do líquido na
// entrega confirmada, na carteira padrão (extrato + saque Pix).
const RENTAL_ITEM_TYPES = {
  cama_manual: '🛏️ Cama hospitalar manual',
  cama_eletrica: '🛏️ Cama hospitalar elétrica',
  cadeira_rodas: '♿ Cadeira de rodas',
  cadeira_banho: '🪑 Cadeira de banho',
  outro: '🧰 Outro utensílio hospitalar',
};
const RENTAL_STATUS_LABEL = {
  awaiting_payment: 'Aguardando pagamento',
  paid_waiting_owner: 'Pago — locador avisado, aguardando aceite',
  accepted: 'Locador aceitou — vai entregar e montar',
  in_rental: 'Entregue e montado — em locação',
  returned: 'Retirado — locação encerrada',
  refused: 'Locador recusou — valor devolvido em crédito no app',
  cancelled: 'Cancelado',
  expired_unpaid: 'Expirado sem pagamento',
};
function rentalConfig() {
  const c = (db.settings && db.settings.rental) || {};
  const pct = Number(c.commissionPct != null ? c.commissionPct : 15);
  return { commissionPct: Math.min(90, Math.max(0, isFinite(pct) ? pct : 15)) };
}
function rentalOwnerApproved(u) {
  return !!(u && u.role === 'rental' && !u.deletedAt && !u.disabledAt && u.approvalStatus === 'approved');
}

// ---- Contrato de locação: cláusulas fixas travadas + parte do locador ----
// (Bruno 2026-12-23) Modelo pronto: o locador edita só prazo, entrega,
// valores/condições próprias e dados da empresa; NÃO consegue tirar nem
// alterar a parte fixa — CuidaGo/Prepara Téc é só intermediadora e toda a
// responsabilidade do aluguel (entregar, buscar, levar, montar, retirar,
// higiene, manutenção) é do locador. Contrato próprio do locador entra só
// como complemento pendente de aprovação na Gestora. A família dá aceite
// na versão final a CADA locação, antes de pagar, com registro no pedido.
// v3 (revisao diaria 2026-12-24): clausula 3 corrigida — a comissao e %
// sobre o valor FINAL pago pela familia (300 do locador -> familia 352,94,
// casa 52,94 = 15% do final), nao % sobre a parte do locador.
const RENTAL_CONTRACT_BASE_VERSION = 'padrao-cuidago-v3-pagamento-so-no-app';
function rentalContractFields(owner, f) {
  f = f || {};
  const clean = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  return {
    // FONTE UNICA (Bruno 2026-12-23): nome/documento/responsavel/areas vem
    // TRAVADOS do cadastro — sem campo duplicado editavel no contrato, para
    // a empresa nao colocar dado diferente. Corrigir = corrigir no cadastro
    // e voltar para aprovacao na Gestora (ver rentalApprovedContract).
    companyName: owner ? (owner.rentalName || owner.name || '') : clean(f.companyName, 160),
    cnpj: owner ? clean(owner.cnpj || owner.cpf, 30) : clean(f.cnpj, 30),
    responsible: owner ? (owner.name || '') : clean(f.responsible, 120),
    areas: owner ? [owner.rentalAreas, owner.city].filter(Boolean).join(' · ') : clean(f.areas, 300),
    deliveryTime: clean(f.deliveryTime, 160) || 'a combinar pelo chat do app após o pagamento confirmado',
    minTerm: clean(f.minTerm, 120) || '1 mês',
    deliveryInfo: clean(f.deliveryInfo, 300) || 'Entrega, montagem e retirada inclusas no valor mensal, dentro das áreas atendidas.',
    renewal: clean(f.renewal, 400) || 'A renovação é feita por um novo pedido no app, pelo período escolhido; sem renovação, o locador retira o item ao fim do prazo pago.',
    deposit: clean(f.deposit, 300) || 'Sem caução cobrada fora do app.',
    extraConditions: clean(f.extraConditions, 3000),
  };
}
function rentalApprovedContract(ownerId) {
  const c = (db.rentalContracts || []).filter(x => x.ownerId === ownerId && x.status === 'approved')
    .sort((a, b) => (b.reviewedAt || 0) - (a.reviewedAt || 0))[0] || null;
  if (!c) return null;
  // Cadastro mudou depois da aprovacao: contrato volta a precisar de
  // aprovacao — familia ve o termo padrao (dados atuais) ate reaprovar.
  const now = rentalContractFields(findUserById(ownerId), null);
  const snap = c.fields || {};
  if (snap.companyName !== now.companyName || snap.cnpj !== now.cnpj
      || snap.responsible !== now.responsible || snap.areas !== now.areas) return null;
  return c;
}
function rentalContractNeedsReapproval(ownerId) {
  const any = (db.rentalContracts || []).some(c => c.ownerId === ownerId && c.status === 'approved');
  return any && !rentalApprovedContract(ownerId);
}
function rentalLatestContract(ownerId) {
  return (db.rentalContracts || []).filter(c => c.ownerId === ownerId)
    .sort((a, b) => b.submittedAt - a.submittedAt)[0] || null;
}
function rentalContractVersion(ownerId) {
  const c = rentalApprovedContract(ownerId);
  return c ? ('contrato-' + c.id + '-v' + (c.version || 1) + '-fixas-v3-pagamento-so-no-app') : RENTAL_CONTRACT_BASE_VERSION;
}
// Termo final que a família lê e aceita. ctx: {itemName, monthlyTotal,
// months, total, date, addressText} quando já é um pedido concreto.
function rentalContractText(owner, fields, ctx) {
  const f = rentalContractFields(owner, fields);
  const company = f.companyName || 'Locador cadastrado';
  const cfg = rentalConfig();
  const lines = [
    'CONTRATO/TERMO DE LOCAÇÃO DE CAMA E UTENSÍLIOS HOSPITALARES — ' + company.toUpperCase(),
    'Locador: ' + company + (f.cnpj ? ' · CNPJ/CPF ' + f.cnpj : '') + (f.responsible ? ' · responsável: ' + f.responsible : '') + (f.areas ? ' · áreas de entrega: ' + f.areas : '') + '.',
  ];
  if (ctx && ctx.itemName) lines.push('Item desta locação: ' + ctx.itemName
    + (ctx.monthlyTotal ? ' · ' + Number(ctx.monthlyTotal).toFixed(2).replace('.', ',') + ' reais por mês' : '')
    + (ctx.months ? ' · período: ' + ctx.months + ' mês(es)' : '')
    + (ctx.total ? ' · total desta locação: R$ ' + Number(ctx.total).toFixed(2).replace('.', ',') : '')
    + (ctx.date ? ' · entrega pedida para ' + ctx.date.split('-').reverse().join('/') : '')
    + (ctx.addressText ? ' · endereço de entrega: ' + ctx.addressText : '') + '.');
  lines.push(
    'PARTE FIXA DO CUIDAGO/PREPARA TÉC (não pode ser alterada pelo locador):',
    '1. Intermediação: o CuidaGo, juntamente com a Prepara Téc (CNPJ 64.998.640/0001-15), é somente a empresa intermediadora tecnológica desta locação. O CuidaGo/Prepara Téc não é dono do item, não é o locador, não entrega, não busca, não leva, não monta e não retira cama ou utensílio algum.',
    '2. Responsabilidade total do locador: a responsabilidade do aluguel é toda do locador ' + company + ' — entregar, buscar, levar, montar/instalar, orientar o uso básico, manter, higienizar, consertar ou trocar item com defeito e retirar ao fim do prazo, tudo por conta dele, no endereço informado pela família. Atraso, defeito, mau estado, falta de higiene e dano causado pelo item ou pela entrega/montagem são responsabilidade do locador, sem excluir direitos previstos em lei.',
    '3. PAGAMENTO SOMENTE DENTRO DO APLICATIVO CuidaGo: quando a locação for pelo CuidaGo, não existe pagamento por fora — nem aluguel, nem caução, nem entrega, nem taxa, nem renovação. Tudo é pago somente aqui no aplicativo, por Pix ou cartão, antes do contato; só depois do pagamento confirmado o locador recebe o pedido e o contato/chat abre. O valor mensal mostrado no app é o total que a família paga e já inclui a intermediação do CuidaGo (comissão de ' + cfg.commissionPct + '% sobre o valor final mensal pago pela família). Não existe pagar na entrega, depois, em dinheiro, por Pix direto ao locador ou por fora do app. Se alguém pedir qualquer valor por fora, não pague e avise a Gestora pelo app.',
    '4. Proibido fechar por fora: família e locador não podem combinar esta locação, renovação ou outra locação vinda do app por fora para fugir da intermediação/comissão. Quem fizer isso pode ter a conta bloqueada.',
    '5. Prazo, renovação e devolução: o período pago é o escolhido no pedido (1 a 12 meses). Renovação é um novo pedido no app, com novo aceite deste termo. Sem renovação, o locador retira o item ao fim do prazo pago, combinando pelo chat; a família deve liberar o acesso para a retirada.',
    '6. Cancelamento e reembolso: antes da entrega, a família pode cancelar no app ou o locador pode recusar — o valor pago volta para a família como crédito no app, sem repasse ao locador. Depois da entrega, o encerramento antecipado e a retirada são combinados pelo chat do app e registrados com a Gestora; não há devolução automática de período já usado.',
    '7. Dano, perda e mau uso: a família deve cuidar do item e conferir estado e funcionamento na entrega. Dano ou perda por mau uso durante a locação pode ser cobrado pelo locador somente com registro e comprovação pelo app/Gestora (foto e descrição), sem reter bens da família e sem cobrança direta por fora sem esse registro. Defeito que não seja mau uso é reparo/troca por conta do locador.',
    '8. Caução/garantia: nenhuma caução, taxa ou valor extra pode ser cobrado da família fora do app. Só vale o que estiver expresso nas condições aprovadas abaixo e cobrado/registrado pelo CuidaGo/Gestora.',
    '9. Aceite eletrônico: ao tocar em "Li e aceito" antes de pagar, a família aceita esta versão do termo para esta locação. O aceite fica registrado no pedido com data, hora e versão, visível para família, locador e Gestora.',
    'PARTE DO LOCADOR ' + company.toUpperCase() + ' (preenchida pelo locador e aprovada pela Gestora):',
    '10. Prazo mínimo de locação: ' + f.minTerm + '.',
    '11. Entrega: ' + f.deliveryTime + '. ' + f.deliveryInfo,
    '12. Renovação/devolução (condição do locador): ' + f.renewal,
    '13. Caução/garantia (condição do locador, valendo a cláusula 8): ' + f.deposit,
  );
  if (f.extraConditions) lines.push('14. Condições próprias do locador aprovadas pela Gestora: ' + f.extraConditions);
  lines.push('Em caso de conflito entre qualquer condição do locador ou contrato próprio anexado e a parte fixa acima, vale a parte fixa do CuidaGo/Prepara Téc.');
  return lines.join('\n');
}
function rentalContractForItem(it) {
  const owner = findUserById(it.ownerId);
  const approved = rentalApprovedContract(it.ownerId);
  const cfg = rentalConfig();
  const monthlyTotal = storeGrossPrice(round2(Math.max(0, Number(it.netPrice) || 0)), cfg.commissionPct);
  return { version: rentalContractVersion(it.ownerId),
    company: owner ? (owner.rentalName || owner.name) : '',
    approved: !!approved,
    text: rentalContractText(owner, approved ? approved.fields : null,
      { itemName: it.name, monthlyTotal }) };
}
// Adaptação assistida: sinaliza trechos do contrato próprio que conflitam
// com as regras fixas. Não é revisão jurídica automática perfeita — quem
// aprova é a Gestora (Bruno), editando as condições antes de aprovar.
function rentalContractConflictFlags(text) {
  const rules = [
    [/dinheiro|esp[ée]cie|pix direto|transfer[êe]ncia direta|pagar (na|no ato da) entrega|pagamento na entrega|boleto/i, 'pagamento fora do app / na entrega'],
    [/por fora|sem comiss[ãa]o|isento de comiss[ãa]o|direto comigo|fecha direto/i, 'fechar por fora / fugir da comissão'],
    [/whatsapp|telefone|celular|liga(r)? (para|pra)/i, 'contato direto antes do pagamento'],
    [/cau[çc][ãa]o|dep[óo]sito|garantia/i, 'caução/garantia (só vale registrada/cobrada pelo app)'],
    [/multa|juros|mora/i, 'multa/juros do locador (conferir se não conflita com cancelamento do app)'],
    [/reter|reten[çc][ãa]o|documento (retido|como garantia)/i, 'retenção de bem/documento da família'],
    [/prepara t[ée]c|cuidago/i, 'menciona CuidaGo/Prepara Téc (conferir se não transfere responsabilidade à intermediadora)'],
  ];
  const flags = [];
  for (const line of String(text || '').split(/\n+/)) {
    const t = line.trim(); if (!t) continue;
    for (const [re, label] of rules) if (re.test(t)) flags.push(label + ': "' + t.slice(0, 180) + '"');
  }
  return [...new Set(flags)].slice(0, 30);
}
function rentalContractView(c, viewer) {
  if (!c) return null;
  const owner = findUserById(c.ownerId);
  const out = { id: c.id, ownerId: c.ownerId, status: c.status, version: c.version || null,
    fields: c.fields, conflictFlags: c.conflictFlags || [],
    submittedAt: c.submittedAt, reviewedAt: c.reviewedAt || null,
    ownerName: owner ? (owner.rentalName || owner.name) : '',
    hasOriginalFile: !!(c.originalFile && c.originalFile.dataUrl),
    originalFileName: c.originalFile ? c.originalFile.name : null };
  if (viewer && (viewer.role === 'manager' || viewer.id === c.ownerId)) {
    out.originalText = c.originalText || '';
    if (viewer.role === 'manager' && c.originalFile) out.originalFile = c.originalFile;
    out.previewText = rentalContractText(owner, c.fields, null);
  }
  return out;
}

function rentalItemView(it, viewer) {
  if (!it) return null;
  const owner = findUserById(it.ownerId);
  const cfg = rentalConfig();
  const netPrice = round2(Math.max(0, Number(it.netPrice) || 0));
  const price = storeGrossPrice(netPrice, cfg.commissionPct);
  const out = { id: it.id, ownerId: it.ownerId, type: it.type,
    typeLabel: RENTAL_ITEM_TYPES[it.type] || RENTAL_ITEM_TYPES.outro,
    name: it.name, description: it.description || '', photo: it.photo || null,
    price, // preço final/mês que a família vê e paga (só o total)
    city: it.city || (owner && owner.city) || '',
    areas: it.areas || (owner && owner.rentalAreas) || '',
    ownerName: owner ? (owner.rentalName || owner.name) : '',
    contract: rentalContractForItem(it),
    active: !!it.active, createdAt: it.createdAt, updatedAt: it.updatedAt };
  if (viewer && (viewer.role === 'manager' || it.ownerId === viewer.id)) {
    out.netPrice = netPrice;
    out.commissionPct = cfg.commissionPct;
    out.platformAmount = round2(price - netPrice);
    out.ownerApproved = rentalOwnerApproved(owner);
    if (viewer.role === 'manager' && owner) {
      out.ownerPhone = owner.phone || ''; out.ownerEmail = owner.email || '';
      out.ownerApprovalStatus = owner.approvalStatus || 'pending';
    }
  }
  return out;
}
function rentalPaid(order) {
  return !!(order && order.payment && order.payment.status === 'paid');
}
function rentalOrderView(o, viewer) {
  if (!o) return null;
  const out = { ...o, statusLabel: RENTAL_STATUS_LABEL[o.status] || o.status };
  delete out._prevChargeIds; delete out.duplicateCredits;
  if (out.payment) { out.payment = { ...out.payment }; delete out.payment.invoiceUrl;
    if (!viewer || (viewer.id !== o.familyId && viewer.role !== 'manager')) {
      delete out.payment.pixPayload; delete out.payment.pixQrImage; delete out.payment.chargeId;
    } }
  const fam = findUserById(o.familyId);
  const owner = findUserById(o.ownerId);
  const paid = rentalPaid(o);
  if (viewer && viewer.role === 'manager') {
    out.familyName = fam ? fam.name : ''; out.familyPhone = fam ? (fam.phone || '') : '';
    out.ownerName = owner ? (owner.rentalName || owner.name) : '';
    out.ownerPhone = owner ? (owner.phone || '') : '';
  } else if (viewer && viewer.id === o.familyId) {
    // Família vê só o total; contato do locador só depois do pagamento.
    delete out.rentalAmount; delete out.platformAmount; delete out.commissionPct; delete out.rateSnapshot;
    if (out.item) { out.item = { ...out.item }; delete out.item.netPrice; }
    out.ownerName = owner ? (owner.rentalName || owner.name) : '';
    out.ownerPhoto = paid && owner ? (owner.photo || null) : null;
    out.ownerPhone = paid && owner ? (owner.phone || '') : null;
    out.contactOpen = paid && !['cancelled','refused','expired_unpaid'].includes(o.status);
  } else if (viewer && viewer.id === o.ownerId) {
    // Locador vê o líquido dele e, só com pagamento confirmado (a rota já
    // barra pedido não pago), nome/telefone/endereço da família.
    delete out.platformAmount; delete out.commissionPct; delete out.rateSnapshot;
    out.familyName = paid && fam ? fam.name : null;
    out.familyPhone = paid && fam ? (fam.phone || '') : null;
    out.familyPhoto = paid && fam ? (fam.photo || null) : null;
    out.contactOpen = paid && !['cancelled','refused','expired_unpaid'].includes(o.status);
  }
  return out;
}
function rentalNotify(order, userIds, text, title) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  for (const id of ids) {
    db.messages.push({ id: nextId('m'), orderId: null, rentalOrderId: order.id,
      toUserId: id, fromUserId: 'manager', fromRole: 'manager',
      text, kind: 'rental', createdAt: Date.now() });
  }
  if (ids.length) sendPushToUsers(ids, { title: title || '🛏️ Locação CuidaGo', body: text,
    tag: 'rental-' + order.id, url: '/', kind: 'rental', rentalOrderId: order.id,
    vibrate: [500, 150, 500, 150, 900] }, { urgency: 'high', ttl: 86400 });
}
function expireRentalOrders() {
  let changed = false;
  for (const o of (db.rentalOrders || [])) {
    if (o.status === 'awaiting_payment' && o.paymentExpiresAt && Date.now() > o.paymentExpiresAt
        && !(o.payment && o.payment.status === 'paid')) {
      o.status = 'expired_unpaid';
      restoreAppCredit(o, o.familyId, 'Crédito devolvido: locação não paga');
      o.history = o.history || [];
      o.history.push({ status: o.status, at: Date.now(), note: 'Pagamento não concluído no prazo; o locador nunca viu este pedido.' });
      changed = true;
    }
  }
  return changed;
}
async function createRentalCharge(order, user) {
  const customer = await ensureFamilyCustomer(user);
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const charge = await asaasRequest('POST', '/payments', {
    customer,
    billingType: order.paymentMethod === 'card' ? 'CREDIT_CARD' : 'PIX',
    value: payableAmount(order), dueDate: due,
    description: 'CuidaGo — locação ' + ((order.item && order.item.name) || 'cama/utensílio') + ' (' + (order.months || 1) + ' mês(es))',
    externalReference: 'rental:' + order.id,
  });
  order.paymentError = null; order.pixUnavailable = false;
  order.payment = { provider: 'asaas', chargeId: charge.id, status: 'pending',
    amount: payableAmount(order), invoiceUrl: charge.invoiceUrl || null,
    pixPayload: null, pixQrImage: null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
  if (order.paymentMethod === 'pix') await ensurePixQr(order.payment);
  return order.payment;
}
function markRentalOrderPaid(order, via) {
  if (via === 'simulado' && !pagamentoSimuladoPermitido()) return false;
  if (!order.payment) order.payment = { provider: pagamentoReal() ? 'asaas' : 'simulado', status: 'pending', amount: payableAmount(order), createdAt: Date.now(), paidAt: null };
  if (['paid', 'credited', 'refunded'].includes(order.payment.status)) return false;
  if (['cancelled', 'refused'].includes(order.status)) {
    return creditLatePaidOrder(order, order.familyId, via, (amount) => {
      rentalNotify(order, [order.familyId, ...managerIds()],
        '💳 Seu pagamento da locação foi confirmado depois do cancelamento. R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app para usar no próximo pedido.',
        '💳 Pagamento após cancelamento virou crédito');
    });
  }
  if (['awaiting_payment', 'expired_unpaid'].includes(order.status)) reReserveRestoredCredit(order, order.familyId, { orderId: order.id });
  order.payment.status = 'paid';
  order.payment.paidChargeId = order.payment.paidChargeId || order.payment.chargeId || null;
  order.payment.paidAt = Date.now();
  order.payment.paidVia = via || null;
  order.paidAt = order.payment.paidAt;
  requestCardAnticipation(order.payment, order.paymentMethod).then(() => saveDb()).catch(() => {});
  if (['awaiting_payment', 'expired_unpaid'].includes(order.status)) {
    order.status = 'paid_waiting_owner';
    order.history = order.history || [];
    order.history.push({ status: order.status, at: Date.now(), note: 'Pagamento confirmado (' + (via || '') + '); locador avisado e contato liberado no chat.' });
    const fam = findUserById(order.familyId);
    const itemName = (order.item && order.item.name) || 'item';
    rentalNotify(order, [order.ownerId],
      '🛏️ LOCAÇÃO PAGA: ' + (fam ? fam.name : 'Uma família') + ' alugou "' + itemName + '" por ' + (order.months || 1) + ' mês(es). Você recebe R$ ' + Number(order.rentalAmount || 0).toFixed(2).replace('.', ',') + ' (' + (order.paymentMethod === 'card' ? 'cartão: cai em até 2 dias úteis' : 'Pix: cai imediato na entrega') + '). Entregar em ' + managerAddrText(order.address) + (order.date ? ' · data pedida ' + order.date.split('-').reverse().join('/') : '') + '. Toque em Aceitar na aba Locações e combine pelo chat.',
      '🛏️ Locação paga — aceite e entregue');
    rentalNotify(order, [order.familyId],
      '✅ Pagamento confirmado! O locador foi avisado e o contato/chat já está aberto no seu pedido de locação. Ele entrega, monta e depois retira.',
      '🛏️ Locação paga');
    rentalNotify(order, managerIds(),
      '🛏️ LOCAÇÃO PAGA: ' + (fam ? fam.name : 'Família') + ' alugou "' + itemName + '" — total R$ ' + Number(order.total || 0).toFixed(2).replace('.', ',') + ' (locador R$ ' + Number(order.rentalAmount || 0).toFixed(2).replace('.', ',') + ' · CuidaGo R$ ' + Number(order.platformAmount || 0).toFixed(2).replace('.', ',') + ').',
      '🛏️ Locação paga no CuidaGo');
    return true;
  }
  return false;
}
async function refreshRentalPaymentStatus(order, force) {
  if (!pagamentoReal() || !order.payment || !order.payment.chargeId) return false;
  if (['paid', 'credited', 'refunded'].includes(order.payment.status)) return false;
  if (!force && order.payment.lastCheckedAt && Date.now() - order.payment.lastCheckedAt < 10000) return false;
  order.payment.lastCheckedAt = Date.now();
  if (order.paymentMethod === 'pix' && order.payment && !order.payment.pixPayload) await ensurePixQr(order.payment);
  try {
    const pay = await asaasRequest('GET', '/payments/' + order.payment.chargeId);
    const state = syncAsaasPayment(order.payment, pay);
    if (state === 'confirmed') { markRentalOrderPaid(order, 'polling'); await saveDb(); return true; }
    if (state === 'risk_analysis' && order.status === 'awaiting_payment') order.paymentExpiresAt = Math.max(order.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
  } catch (e) { order.payment.checkError = e.message; }
  return false;
}
// Repasse na entrega confirmada: líquido integral do locador na carteira
// padrão + comissão da casa na Gestora. Falha fica pendente visível.
async function settleRentalOrder(order) {
  if (order.settledAt) return;
  order.settledAt = Date.now();
  if (order.rentalAmount > 0) {
    await payoutToUser(order.ownerId, order.rentalAmount, 'rental', order.id,
      'CuidaGo locação ' + order.id, order.paymentMethod, order.payment);
  }
  if (order.platformAmount > 0) {
    const mgr = db.users.find(x => x.role === 'manager' && !x.deletedAt);
    if (mgr) db.walletEntries.push({ id: nextId('w'), userId: mgr.id, orderId: null,
      rentalOrderId: order.id, type: 'credit', amount: round2(order.platformAmount),
      status: 'available', kind: 'rental_commission', createdAt: Date.now() });
  }
}
// Locador recusa ou família cancela antes da entrega: total volta como
// crédito no app (uma vez), sem repasse ao locador.
function refundRentalAsCredit(order, note) {
  if (!rentalPaid(order) || order.refundCreditedAt) return 0;
  order.refundCreditedAt = Date.now();
  const jaRestaurado = order.creditRestored ? round2(Math.min(order.creditApplied || 0, order.total || 0)) : 0;
  const amount = round2(Math.max(0, (order.total || 0) - jaRestaurado));
  if (amount > 0) addFamilyCredit(order.familyId, amount, order.id, note || 'Locação devolvida em crédito');
  if (order.payment) order.payment.status = 'credited';
  return amount;
}

// ---------------------------------------------------------------------------
// Missões Empresas 5x2 (Bruno 2026-12-30): supermercado/padaria/outra
// empresa lança missão (função, dia, horário, local, valor ABERTO definido
// pela empresa) e PAGA ANTES por Pix/cartão no mesmo fluxo Asaas do resto
// do app. Trabalhador só vê/aceita missão paga. Comissão padrão 15%
// (abaixo dos 20% iniciais da Workana p/ competir), editável na Gestora,
// com SNAPSHOT travado na missão: mudar a taxa depois não muda missão já
// lançada. Ex.: R$100 -> trabalhador R$85, CuidaGo R$15 antes da taxa Asaas.
// Um único trabalhador aceita; conclusão confirmada libera o repasse na
// carteira (payoutToUser/subconta Asaas, igual cuidador/locador).
// ---------------------------------------------------------------------------
const MISSION_PROFESSIONS = {
  empacotador: '📦 Empacotador(a)', caixa: '🧾 Caixa', repositor: '🛒 Repositor(a)',
  faxina: '🧹 Faxina / limpeza', estoquista: '🏷️ Estoquista',
  atendente: '🙋 Atendente / balconista', garcom: '🍽️ Garçom / garçonete',
  auxiliar_cozinha: '👨‍🍳 Auxiliar de cozinha', chapeiro: '🍔 Chapeiro(a)',
  padeiro: '🥖 Padeiro(a) / confeiteiro(a)', acougueiro: '🥩 Açougueiro(a)',
  frentista: '⛽ Frentista', balconista_farmacia: '💊 Balconista de farmácia',
  camareira: '🛏️ Camareira / arrumadeira', recepcionista: '🛎️ Recepcionista',
  vendedor: '🛍️ Vendedor(a) de loja', porteiro: '🚪 Porteiro / vigia',
  auxiliar_servicos_gerais: '🧽 Auxiliar de serviços gerais', outra: '🧺 Outra função',
};
// Locais onde o profissional se identifica para trabalhar (Bruno 2026-12-31):
// mesma lista dos tipos de empresa que pedem gente na escala 5x2.
const WORKER_PLACES = {
  supermercado_atacarejo: '🛒 Supermercados e atacarejos', padaria: '🥖 Padarias',
  restaurante_bar: '🍽️ Restaurantes e bares', farmacia: '💊 Farmácias',
  hotel_motel: '🏨 Hotéis e motéis', posto_combustivel: '⛽ Postos de combustíveis',
  lanchonete_hamburgueria: '🍔 Lanchonetes e hamburguerias', acougue: '🥩 Açougues',
  loja_shopping: '🛍️ Lojas de shopping', empresa_limpeza: '🧹 Empresas de limpeza',
  outro_local: '🏢 Outro local',
};
function cleanWorkerPlaces(v){ return Array.isArray(v) ? [...new Set(v.filter(x=>WORKER_PLACES[x]))] : []; }
// Profissional pode fazer mais de uma função (Bruno 2026-12-31): marca várias
// profissões no cadastro e aparece no filtro da empresa em todas elas.
// workerProfession (singular) continua = primeira marcada, p/ compatibilidade.
function cleanWorkerProfessions(v, fallback){ const a = Array.isArray(v) ? [...new Set(v.filter(x=>MISSION_PROFESSIONS[x]))] : []; if (!a.length && MISSION_PROFESSIONS[fallback]) a.push(fallback); return a; }
function workerProfessionsOf(u){ return (u && Array.isArray(u.workerProfessions) && u.workerProfessions.length) ? u.workerProfessions.filter(x=>MISSION_PROFESSIONS[x]) : (u && MISSION_PROFESSIONS[u.workerProfession] ? [u.workerProfession] : []); }
const COMPANY_TYPES = { supermercado: '🛒 Supermercado / atacarejo', padaria: '🥖 Padaria', casa_repouso: '🏡 Casa de repouso / ILPI', clinica: '🏥 Clínica / hospital', farmacia: '💊 Farmácia', restaurante: '🍽️ Restaurante / bar / lanchonete', varejo: '🏪 Loja / varejo', shopping: '🛍️ Shopping', hotel: '🏨 Hotel', distribuidora: '📦 Distribuidora / depósito', pet_shop: '🐾 Pet shop', academia: '🏋️ Academia', posto_combustivel: '⛽ Posto de combustível', acougue: '🥩 Açougue', empresa_limpeza: '🧹 Empresa de limpeza', outra: '🏢 Outra empresa' };
const MISSION_STATUS_LABEL = {
  awaiting_payment: '💳 Aguardando pagamento da empresa', expired_unpaid: '⌛ Não paga (expirou)',
  open: '🟢 Aberta — paga, aguardando trabalhador', accepted: '✅ Aceita por um trabalhador',
  awaiting_confirmation: '🏁 Trabalhador concluiu — aguardando confirmação da empresa',
  completed: '✔️ Concluída e repassada', cancelled: '✖️ Cancelada', expired: '⌛ Expirou sem trabalhador (valor devolvido)',
};
// Pisos empresa paga (Bruno 2026-12-30): 6h R$70, 8h R$100, 10h R$120,
// 12h R$150. Campo valor vazio, mínimo escondido até errar; abaixo
// vermelho e bloqueia. Gestora edita cada piso.
const MISSION_MIN_AMOUNTS_DEFAULT = { '6': 70, '8': 100, '10': 120, '12': 150 };
function missionsConfig() {
  const c = (db.settings && db.settings.missions) || {};
  const pct = typeof c.commissionPct === 'number' && c.commissionPct >= 0 && c.commissionPct <= 90 ? c.commissionPct : 12;
  const minAmounts = {};
  for (const h of [6,8,10,12]) { const v = c.minAmounts && Number(c.minAmounts[String(h)]); minAmounts[String(h)] = v > 0 && v <= 100000 ? round2(v) : MISSION_MIN_AMOUNTS_DEFAULT[String(h)]; }
  return { commissionPct: pct, minAmounts };
}
function missionFloor(hours) {
  const cfg = missionsConfig(); const h = Number(hours) || 0;
  const key = [6,8,10,12].find(x => h <= x) || 12;
  const minAmount = h > 12 ? round2(cfg.minAmounts['12'] * h / 12) : cfg.minAmounts[String(key)];
  const minWorkerAmount = round2(minAmount - round2(minAmount * cfg.commissionPct / 100));
  return { hours: h, minAmounts: cfg.minAmounts, minWorkerAmount, minAmount: round2(minAmount) };
}
function missionFloorError(hours, amount) {
  const f = missionFloor(hours);
  if (amount >= f.minAmount - 0.001) return null;
  // Bruno 2026-12-30: empresa/funcionário NUNCA veem o valor do piso
  // nem a taxa — só este aviso. Piso/taxa só na Gestora.
  return { message: '⚠️ Valor menor que o piso.' };
}
const MISSION_PRO_ROLES = ['worker','caregiver','driver','courier'];
const MISSION_WORKLOADS=[6,8,10,12]; // carga horária por dia (Bruno 2026-12-30)
function missionToMin(x){const[a,b]=String(x||'').split(':').map(Number);return Number.isFinite(a)&&Number.isFinite(b)?a*60+b:null;}
function missionDurationMin(m){const a=missionToMin(m.startTime),b=missionToMin(m.endTime);if(a==null||b==null)return null;let d=b-a;if(d<=0)d+=1440;return d;}
function missionHoursLabel(m){
  const mins=missionDurationMin(m); if(mins==null)return '';
  const h=Math.floor(mins/60),r=mins%60;
  return (h?h+'h':'')+(r?r+'min':'')||'0min';
}
function missionWorkloadHours(m){ if(MISSION_WORKLOADS.includes(Number(m.workloadHours)))return Number(m.workloadHours); const d=missionDurationMin(m); return d&&d%60===0&&MISSION_WORKLOADS.includes(d/60)?d/60:null; }
function missionWorkloadLabel(m){const w=missionWorkloadHours(m);return w?w+'h por dia':'personalizada ('+missionHoursLabel(m)+')';}
function missionCallText(mission,company){
  return 'Oi! Você tem um chamado para trabalhar de '+(MISSION_PROFESSIONS[mission.profession]||mission.profession)
    +' na empresa '+((company&&(company.companyName||company.name))||'empresa')
    +' · '+mission.date.split('-').reverse().join('/')+' '+mission.startTime+'–'+mission.endTime
    +' · carga horária '+missionWorkloadLabel(mission)+' ('+missionHoursLabel(mission)+' de trabalho)'
    +' · local: '+managerAddrText(mission.address)
    +' · você recebe R$ '+Number(mission.workerAmount||0).toFixed(2).replace('.',',')
    +' ('+(mission.paymentMethod==='card'?'cartão: cai em até 2 dias úteis':'Pix: cai imediato na conclusão')+'). Abra a aba Missões do CuidaGo e aceite ou recuse — é um profissional só.';
}
function missionEndsAtMs(m) {
  // Data/horário locais America/Sao_Paulo (UTC-3, sem horário de verão).
  let t = Date.parse(m.date + 'T' + (m.endTime || '23:59') + ':00-03:00');
  if (Number.isFinite(t) && missionToMin(m.endTime) <= missionToMin(m.startTime)) t += 86400000; // vira a noite (ex.: 19h + 12h = 07h)
  return Number.isFinite(t) ? t : null;
}
function missionStartsAtMs(m){ const t=Date.parse(m.date+'T'+(m.startTime||'00:00')+':00-03:00'); return Number.isFinite(t)?t:null; }
function missionView(m, viewer) {
  if (!m) return null;
  const company = findUserById(m.companyId);
  const worker = m.workerId ? findUserById(m.workerId) : null;
  const isCompany = viewer && viewer.id === m.companyId;
  const isWorker = viewer && viewer.id === m.workerId;
  const isManager = viewer && viewer.role === 'manager';
  const out = {
    id: m.id, profession: m.profession, professionLabel: MISSION_PROFESSIONS[m.profession] || m.profession,
    title: m.title || '', description: m.description || '',
    date: m.date, startTime: m.startTime, endTime: m.endTime, schedulingMode: m.schedulingMode || (m.date===new Date(Date.now()-3*3600000).toISOString().slice(0,10)?'today':'scheduled'), schedulingLabel: (m.schedulingMode==='today'?'⚡ Para hoje':'📅 Agendada'), remindersSent: m.remindersSent||{}, hoursLabel: missionHoursLabel(m), workloadHours: missionWorkloadHours(m), workloadLabel: missionWorkloadLabel(m), workloads: MISSION_WORKLOADS,
    declinedByMe: !!(viewer && (m.declinedBy||[]).includes(viewer.id)),
    address: m.address || null, addressText: m.address ? managerAddrText(m.address) : '',
    companyId: m.companyId, companyName: (company && (company.companyName || company.name)) || 'Empresa',
    companyType: company ? company.companyType || null : null,
    companyTypeLabel: company && company.companyType ? (COMPANY_TYPES[company.companyType] || company.companyType) : '',
    companyPhoto: company ? (company.companyPhoto || null) : null,
    status: m.status, statusLabel: MISSION_STATUS_LABEL[m.status] || m.status,
    workerAmount: m.workerAmount, // quanto o trabalhador recebe (sempre visível p/ ele decidir)
    paymentMethod: m.paymentMethod, paidAt: m.paidAt || null,
    workerId: m.workerId || null,
    workerName: (isCompany || isManager || isWorker) && worker ? worker.name : null,
    workerProfession: worker ? worker.workerProfession || null : null,
    acceptedAt: m.acceptedAt || null, workerDoneAt: m.workerDoneAt || null,
    completedAt: m.completedAt || null, cancelledAt: m.cancelledAt || null,
    createdAt: m.createdAt, history: m.history || [],
    mine: !!(isCompany || isWorker),
    // Acompanhamento de rota (2026-12-30): só existe com consentimento
    // explícito do trabalhador ("Estou a caminho"). Sem consentimento,
    // nenhum campo de localização é exposto — e só empresa dona, Gestora
    // e o próprio trabalhador veem; outro profissional nunca.
    tracking: (isCompany || isManager || isWorker) ? {
      consentAt: m.trackingConsentAt || null,
      onWayAt: m.onWayAt || null,
      lastLat: m.workerLat != null ? m.workerLat : null,
      lastLng: m.workerLng != null ? m.workerLng : null,
      lastAccuracy: m.workerLocAccuracy != null ? m.workerLocAccuracy : null,
      lastAt: m.workerLocAt || null,
      arrivedAt: m.arrivedAt || null,
      arrivedLat: m.arrivedLat != null ? m.arrivedLat : null,
      arrivedLng: m.arrivedLng != null ? m.arrivedLng : null,
      stoppedAt: m.trackingStoppedAt || null,
    } : null,
  };
  // Divisão interna: empresa (que paga) e Gestora veem valor/comissão/
  // repasse; trabalhador vê só quanto ele recebe (padrão do app).
  if (isCompany || isManager) {
    out.amount = m.amount; out.total = m.amount;
    if (isManager) { out.commissionPct = m.commissionPct; out.commissionAmount = m.commissionAmount; }
    out.chargeAmount = m.chargeAmount != null ? m.chargeAmount : m.amount;
    out.creditApplied = m.creditApplied || 0;
    out.payment = m.payment || null;
    out.paymentError = m.paymentError || null; out.pixUnavailable = !!m.pixUnavailable;
    out.paymentExpiresAt = m.paymentExpiresAt || null;
    out.refundNote = m.refundNote || null;
  }
  if (isManager) { out.companyEmail = company ? company.email : null; out.companyPhone = company ? company.phone : null;
    out.workerEmail = worker ? worker.email : null; out.workerPhone = worker ? worker.phone : null; }
  return out;
}
function missionNotify(mission, userIds, text, title) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  for (const id of ids) {
    db.messages.push({ id: nextId('m'), orderId: null, missionId: mission.id,
      toUserId: id, fromUserId: 'manager', fromRole: 'manager',
      text, kind: 'mission', createdAt: Date.now() });
  }
  if (ids.length) sendPushToUsers(ids, { title: title || '🛒 Missões Empresas CuidaGo', body: text,
    tag: 'mission-' + mission.id, url: '/', kind: 'mission', missionId: mission.id,
    vibrate: [500, 150, 500, 150, 900] }, { urgency: 'high', ttl: 86400 });
}
async function createMissionCharge(mission, user) {
  const customer = await ensureFamilyCustomer(user);
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const charge = await asaasRequest('POST', '/payments', {
    customer,
    billingType: mission.paymentMethod === 'card' ? 'CREDIT_CARD' : 'PIX',
    value: payableAmount(mission), dueDate: due,
    description: 'CuidaGo — Missão Empresas 5x2 (' + (MISSION_PROFESSIONS[mission.profession] || mission.profession) + ' ' + mission.date + ' ' + mission.startTime + ')',
    externalReference: 'mission:' + mission.id,
  });
  mission.paymentError = null; mission.pixUnavailable = false;
  mission.payment = { provider: 'asaas', chargeId: charge.id, status: 'pending',
    amount: payableAmount(mission), invoiceUrl: charge.invoiceUrl || null,
    pixPayload: null, pixQrImage: null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
  if (mission.paymentMethod === 'pix') await ensurePixQr(mission.payment);
  return mission.payment;
}
function markMissionPaid(mission, via) {
  if (via === 'simulado' && !pagamentoSimuladoPermitido()) return false;
  if (!mission.payment) mission.payment = { provider: pagamentoReal() ? 'asaas' : 'simulado', status: 'pending', amount: payableAmount(mission), createdAt: Date.now(), paidAt: null };
  if (['paid', 'credited', 'refunded'].includes(mission.payment.status)) return false;
  if (mission.status === 'cancelled') {
    // Pagou depois de cancelar: vira crédito no app da empresa, sem reviver.
    mission.total = mission.amount;
    return creditLatePaidOrder(mission, mission.companyId, via, (amount) => {
      missionNotify(mission, [mission.companyId, ...managerIds()],
        '💳 O pagamento da missão foi confirmado depois do cancelamento. R$ ' + amount.toFixed(2).replace('.', ',') + ' viraram crédito no app da empresa para a próxima missão.',
        '💳 Pagamento após cancelamento virou crédito');
    });
  }
  if (['awaiting_payment', 'expired_unpaid'].includes(mission.status)) reReserveRestoredCredit(mission, mission.companyId, { orderId: mission.id });
  mission.payment.status = 'paid';
  mission.payment.paidChargeId = mission.payment.paidChargeId || mission.payment.chargeId || null;
  mission.payment.paidAt = Date.now();
  mission.payment.paidVia = via || null;
  mission.paidAt = mission.payment.paidAt;
  requestCardAnticipation(mission.payment, mission.paymentMethod).then(() => saveDb()).catch(() => {});
  if (['awaiting_payment', 'expired_unpaid'].includes(mission.status)) {
    mission.status = 'open';
    mission.history = mission.history || [];
    mission.history.push({ status: 'open', at: Date.now(), note: 'Pagamento confirmado (' + (via || '') + '); missão liberada para os trabalhadores.' });
    const company = findUserById(mission.companyId);
    missionNotify(mission, [mission.companyId],
      '✅ Pagamento confirmado! Sua missão de ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession) + ' (' + mission.date.split('-').reverse().join('/') + ' ' + mission.startTime + '–' + mission.endTime + ') já está visível para os trabalhadores. Você será avisado quando alguém aceitar.',
      '🛒 Missão paga e aberta');
    // Bruno 2026-12-30: cuidador, motorista e motoqueiro JÁ cadastrados
    // também recebem QUALQUER missão de empresa (bico diferente), além do
    // trabalhador de missões. Pedido de família continua separado.
    const workerIds = db.users.filter(x => !x.deletedAt && !x.disabledAt && x.approvalStatus === 'approved'
      && ((x.role === 'worker' && (workerProfessionsOf(x).includes(mission.profession) || workerProfessionsOf(x).includes('outra')))
        || ['caregiver','driver','courier'].includes(x.role))).map(x => x.id);
    missionNotify(mission, workerIds, missionCallText(mission, company),
      '📣 Chamado de missão — ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession));
    missionNotify(mission, managerIds(),
      '🛒 MISSÃO PAGA: ' + ((company && (company.companyName || company.name)) || 'Empresa') + ' lançou ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession)
      + ' ' + mission.date.split('-').reverse().join('/') + ' ' + mission.startTime + '–' + mission.endTime
      + ' — empresa pagou R$ ' + Number(mission.amount || 0).toFixed(2).replace('.', ',')
      + ' (trabalhador R$ ' + Number(mission.workerAmount || 0).toFixed(2).replace('.', ',')
      + ' · CuidaGo R$ ' + Number(mission.commissionAmount || 0).toFixed(2).replace('.', ',') + ' = ' + mission.commissionPct + '%).',
      '🛒 Missão Empresas paga');
    return true;
  }
  return false;
}
async function refreshMissionPaymentStatus(mission, force) {
  if (!pagamentoReal() || !mission.payment || !mission.payment.chargeId) return false;
  if (['paid', 'credited', 'refunded'].includes(mission.payment.status)) return false;
  if (!force && mission.payment.lastCheckedAt && Date.now() - mission.payment.lastCheckedAt < 10000) return false;
  mission.payment.lastCheckedAt = Date.now();
  if (mission.paymentMethod === 'pix' && mission.payment && !mission.payment.pixPayload) await ensurePixQr(mission.payment);
  try {
    const pay = await asaasRequest('GET', '/payments/' + mission.payment.chargeId);
    const state = syncAsaasPayment(mission.payment, pay);
    if (state === 'confirmed') { markMissionPaid(mission, 'polling'); await saveDb(); return true; }
    if (state === 'risk_analysis' && mission.status === 'awaiting_payment') mission.paymentExpiresAt = Math.max(mission.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
  } catch (e) { mission.payment.checkError = e.message; }
  return false;
}
// Devolução p/ empresa (cancelou antes do aceite / expirou sem trabalhador):
// tenta estorno Asaas da cobrança paga; sem provedor/erro, vira crédito no
// app — o dinheiro nunca some em silêncio e o motivo fica registrado.
async function refundMissionToCompany(mission, note) {
  if (mission.refundedAt) return mission.refundNote || null;
  const paid = mission.payment && mission.payment.status === 'paid';
  mission.refundedAt = Date.now();
  if (!paid) { restoreAppCredit(mission, mission.companyId, note || 'Crédito devolvido: missão não paga'); mission.refundNote = 'Sem pagamento confirmado: nada a estornar.'; return mission.refundNote; }
  const creditPart = round2(mission.creditApplied || 0);
  const asaasPart = round2(Math.max(0, (mission.amount || 0) - creditPart));
  let refunded = false, refundError = null;
  if (pagamentoReal() && asaasPart > 0 && mission.payment.chargeId) {
    try {
      await asaasRequest('POST', '/payments/' + mission.payment.chargeId + '/refund',
        { value: asaasPart, description: 'CuidaGo Missões Empresas: ' + (note || 'missão cancelada/expirada') });
      refunded = true;
    } catch (e) { refundError = e.message; }
  }
  if (refunded) {
    if (creditPart > 0) addFamilyCredit(mission.companyId, creditPart, mission.id, note || 'Crédito devolvido');
    mission.payment.status = 'refunded';
    mission.refundNote = 'Estorno de R$ ' + asaasPart.toFixed(2).replace('.', ',') + ' solicitado no Asaas' + (creditPart > 0 ? ' e R$ ' + creditPart.toFixed(2).replace('.', ',') + ' de crédito devolvidos no app' : '') + '. Prazo do banco/provedor.';
  } else {
    addFamilyCredit(mission.companyId, mission.amount, mission.id, note || 'Missão cancelada/expirada: valor virou crédito');
    mission.payment.status = 'credited';
    mission.refundNote = 'R$ ' + Number(mission.amount || 0).toFixed(2).replace('.', ',') + ' viraram crédito no app da empresa para a próxima missão'
      + (refundError ? ' (estorno Asaas não concluído: ' + refundError + ')' : pagamentoReal() ? '' : ' (pagamento simulado local)') + '.';
  }
  mission.history = mission.history || [];
  mission.history.push({ status: mission.status, at: Date.now(), note: mission.refundNote });
  return mission.refundNote;
}
function processMissionReminders(){
  let changed=false; const now=Date.now();
  for(const m of (db.missions||[])){
    if(m.status!=='accepted'||!m.workerId) continue;
    const starts=missionStartsAtMs(m); if(!starts||starts<=now) continue;
    m.remindersSent=m.remindersSent||{};
    const company=findUserById(m.companyId);
    const when=m.date.split('-').reverse().join('/')+' às '+m.startTime;
    const place=managerAddrText(m.address);
    if(starts-now<=24*3600000 && !m.remindersSent.dayBefore){
      m.remindersSent.dayBefore=now; changed=true;
      missionNotify(m,[m.workerId],'⏰ Lembrete: amanhã/hoje você tem missão de '+(MISSION_PROFESSIONS[m.profession]||m.profession)+' em '+((company&&(company.companyName||company.name))||'empresa')+', '+when+', em '+place+'. Chegue no horário combinado.','⏰ Lembrete da missão agendada');
      missionNotify(m,[m.companyId],'⏰ Lembrete: sua missão agendada de '+(MISSION_PROFESSIONS[m.profession]||m.profession)+' é '+when+'. O trabalhador já aceitou e foi lembrado.','⏰ Missão agendada chegando');
    }
    if(starts-now<=2*3600000 && !m.remindersSent.twoHours){
      m.remindersSent.twoHours=now; changed=true;
      missionNotify(m,[m.workerId],'⏰ Faltam menos de 2 horas: missão de '+(MISSION_PROFESSIONS[m.profession]||m.profession)+' '+when+' em '+place+'. Abra a aba Missões para ver a rota.','⏰ Sua missão começa em breve');
    }
  }
  return changed;
}
function expireMissions() {
  let changed = false;
  for (const m of (db.missions || [])) {
    if (m.status === 'awaiting_payment' && m.paymentExpiresAt && Date.now() > m.paymentExpiresAt
        && !(m.payment && m.payment.status === 'paid')) {
      m.status = 'expired_unpaid';
      restoreAppCredit(m, m.companyId, 'Crédito devolvido: missão não paga');
      m.history = m.history || [];
      m.history.push({ status: m.status, at: Date.now(), note: 'Pagamento não concluído no prazo; trabalhador nunca viu esta missão.' });
      changed = true;
    }
  }
  return changed;
}
// Missão aberta e paga cujo horário já passou sem aceite: expira e devolve
// o valor à empresa (async por causa do estorno Asaas; chamado nas listas).
async function expireOpenMissions() {
  let changed = false;
  for (const m of (db.missions || [])) {
    if (m.status !== 'open') continue;
    const ends = missionEndsAtMs(m);
    if (!ends || Date.now() <= ends) continue;
    m.status = 'expired'; m.expiredAt = Date.now();
    await refundMissionToCompany(m, 'Missão expirou sem trabalhador');
    missionNotify(m, [m.companyId, ...managerIds()],
      '⌛ A missão de ' + (MISSION_PROFESSIONS[m.profession] || m.profession) + ' (' + m.date.split('-').reverse().join('/') + ' ' + m.startTime + ') expirou sem trabalhador aceitar. ' + (m.refundNote || ''),
      '⌛ Missão expirou sem trabalhador');
    changed = true;
  }
  if (changed) await saveDb();
  return changed;
}
// Conclusão confirmada (empresa ou Gestora): repasse do trabalhador na
// carteira padrão + comissão registrada na Gestora. Idempotente.
async function settleMission(mission) {
  if (mission.settledAt) return;
  mission.settledAt = Date.now();
  if (mission.workerId && mission.workerAmount > 0) {
    const entry = await payoutToUser(mission.workerId, mission.workerAmount, 'mission', mission.id,
      'CuidaGo Missão Empresas ' + mission.id, mission.paymentMethod, mission.payment);
    mission.payoutEntryId = entry ? entry.id : null;
  }
  if (mission.commissionAmount > 0) {
    const mgr = db.users.find(x => x.role === 'manager' && !x.deletedAt);
    if (mgr) db.walletEntries.push({ id: nextId('w'), userId: mgr.id, orderId: null,
      missionId: mission.id, type: 'credit', amount: round2(mission.commissionAmount),
      status: 'available', kind: 'mission_commission', createdAt: Date.now() });
  }
}
function validPhotoDataUrl(v) {
  return typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length <= 4 * 1024 * 1024;
}

function sendJson(res, status, obj, extraHeaders) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  const headers = { 'Content-Type': 'application/json; charset=utf-8', ...(extraHeaders || {}) };
  const accept = String((res.req && res.req.headers['accept-encoding']) || '');
  if (body.length > 1024 && /\bgzip\b/.test(accept)) {
    const gz = zlib.gzipSync(body, { level: 6 });
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    headers['Content-Length'] = gz.length;
    res.writeHead(status, headers);
    return res.end(gz);
  }
  headers['Content-Length'] = body.length;
  res.writeHead(status, headers);
  res.end(body);
}
function sendErr(res, status, message, extra) {
  sendJson(res, status, { error: message, ...(extra || {}) });
}

function readBody(req, limitBytes = 30 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limitBytes) { chunks.length = 0; req.destroy(); reject(new Error('As fotos enviadas são muito grandes. Escolha fotos menores e tente de novo.')); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('invalid JSON')); }
    });
    req.on('error', reject);
  });
}

// ---------------------------------------------------------------------------
// Prime static content (rule-based; NO external AI)
// ---------------------------------------------------------------------------
const PRIME_LIBRARY = [
  { id: 'lib1', title: 'Cuidados com a higiene do idoso', text: 'Banho seguro: verifique a temperatura da água, use tapete antiderrapante, nunca deixe o idoso sozinho no banheiro e seque bem as dobras da pele para evitar assaduras.' },
  { id: 'lib2', title: 'Prevenção de quedas em casa', text: 'Retire tapetes soltos, mantenha corredores iluminados, instale barras de apoio no banheiro e incentive o uso de calçados fechados e antiderrapantes.' },
  { id: 'lib3', title: 'Alimentação e hidratação', text: 'Ofereça água com frequência, mesmo sem sede. Refeições pequenas e frequentes, com fibras e proteínas, ajudam na digestão e na força muscular.' },
  { id: 'lib4', title: 'Apostila do Cuidador — resumo', text: 'O cuidador observa, registra e comunica. Sinais de alerta: febre, falta de ar, confusão súbita, queda de pressão, feridas que não cicatrizam. Diante de qualquer sinal grave, ligue 192 (SAMU).' },
  { id: 'lib5', title: 'Mudança de posição e prevenção de feridas', text: 'Vire o idoso acamado a cada 2 horas, alternando costas e lados. Use travesseiros entre os joelhos e confira calcanhares, quadril e costas: vermelhidão que não some é sinal de alerta.' },
  { id: 'lib6', title: 'Medicação sem erro', text: 'Confira nome, dose e horário na receita antes de dar. Registre na hora. Nunca dobre dose esquecida nem altere remédio por conta própria.' },
  { id: 'lib7', title: 'Sinais vitais: o que observar', text: 'Pressão, pulso, temperatura, saturação e glicemia fora do habitual do idoso devem ser registrados e comunicados à família. Falta de ar, dor no peito ou confusão súbita: 192.' },
  { id: 'lib8', title: 'Demência e Alzheimer no dia a dia', text: 'Rotina fixa, frases curtas, um passo de cada vez. Não discuta com a confusão: acolha, distraia e mantenha o ambiente seguro e conhecido.' },
  { id: 'lib9', title: 'Fralda, pele e eliminações', text: 'Troque sempre que sujar, limpe da frente para trás, seque bem e observe cor e cheiro da urina e das fezes: mudanças podem indicar infecção.' },
  { id: 'lib10', title: 'Passagem de plantão profissional', text: 'Passe: como o idoso esteve, remédios dados, refeições, eliminações, sinais vitais e qualquer intercorrência. Quem recebe, agradece e confirma.' },
];
const PRIME_CHECKLIST_DEFAULT = ['Chegar e cumprimentar o idoso','Lavar as mãos','Conferir remédios do turno','Oferecer água','Verificar fralda / banheiro','Mudança de posição (se acamado)','Refeição e registro','Sinais vitais','Relatório para a família','Passagem de plantão'].map(title=>({title,done:false}));

function primeAskAnswer(q) {
  const s = String(q || '').toLowerCase();
  if (/febre|temperatura/.test(s)) return 'Febre acima de 38°C em idoso merece atenção: hidrate, meça novamente em 30 minutos e avise a família. Se houver confusão, falta de ar ou febre persistente, ligue 192 (SAMU). Esta resposta é informativa e não substitui avaliação médica.';
  if (/queda|caiu|cair/.test(s)) return 'Após uma queda: não mova o idoso bruscamente, verifique dor, sangramento e consciência. Se houver dor forte, deformidade ou perda de consciência, ligue 192 (SAMU) e não tente levantá-lo sozinho.';
  if (/press[aã]o|pressao/.test(s)) return 'Pressão arterial: valores de referência comuns são em torno de 120/80 mmHg, mas cada idoso tem sua meta médica. Registre o valor medido e comunique à família se estiver muito acima ou abaixo do habitual.';
  if (/rem[eé]dio|medicamento|medica/.test(s)) return 'Medicação: siga exatamente a prescrição, anote horário e dose administrada, e nunca altere doses por conta própria. Em caso de dose esquecida ou errada, avise a família imediatamente.';
  if (/alimenta|comer|comida/.test(s)) return 'Alimentação: ofereça refeições em pequenas porções, com boa hidratação. Observe engasgos ou dificuldade para engolir e informe a família — pode ser sinal de risco de aspiração.';
  if (/posi|virar|escara|ferida|pele/.test(s)) return 'Mude a posição a cada 2 horas, alternando lados, com travesseiros de apoio. Vermelhidão que não some em 30 minutos ou ferida aberta: registre foto (com autorização), avise a família e não massageie o local.';
  if (/dem[eê]ncia|alzheimer|confus/.test(s)) return 'Com demência: rotina fixa, frases curtas e calma. Confusão súbita diferente do habitual pode ser infecção ou AVC — avise a família e, com boca torta/fala enrolada, ligue 192.';
  if (/fralda|urina|fezes|intestino/.test(s)) return 'Troque a fralda sempre que sujar, limpe da frente para trás e observe cor/cheiro. Urina escura, com sangue ou ardência pode indicar infecção: avise a família.';
  if (/banho|higiene/.test(s)) return 'Banho seguro: água morna testada no antebraço, tapete antiderrapante, nunca deixe sozinho e seque bem as dobras.';
  return 'Anote a dúvida com detalhes (o que aconteceu, quando, sinais observados) e compartilhe com a família e, se necessário, com o profissional de saúde responsável. Em emergências, ligue 192 (SAMU). Esta é uma resposta informativa da biblioteca do CuidaGo, não substitui orientação médica.';
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg',
  '.pdf': 'application/pdf', '.apk': 'application/vnd.android.package-archive',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
};
// Páginas públicas de SEO (Google orgânico): URL limpa -> arquivo .html em public/
const SEO_PAGES = new Set(['funcionario-freelancer-empresa-ibirite', 'funcionario-freelancer-empresa-nova-lima', 'funcionario-freelancer-empresa-betim', 'funcionario-freelancer-empresa-belo-horizonte', 'funcionario-freelancer-empresa-contagem', 'compras-mercado-farmacia-ibirite', 'compras-mercado-farmacia-nova-lima', 'compras-mercado-farmacia-betim', 'compras-mercado-farmacia-belo-horizonte', 'compras-mercado-farmacia-contagem', 'motorista-transporte-ibirite', 'motorista-transporte-nova-lima', 'motorista-transporte-betim', 'motorista-transporte-belo-horizonte', 'motorista-transporte-contagem', 'motoboy-motoqueiro-entrega-ibirite', 'motoboy-motoqueiro-entrega-nova-lima', 'motoboy-motoqueiro-entrega-betim', 'motoboy-motoqueiro-entrega-belo-horizonte', 'motoboy-motoqueiro-entrega-contagem', 'faxina-diarista-ibirite', 'faxina-diarista-nova-lima', 'faxina-diarista-betim', 'faxina-diarista-belo-horizonte', 'faxina-diarista-contagem', 'servicos', 'missoes-empresas', 'mega-aulao-necropsia', 'privacidade', 'termos', 'cuidador-de-idosos-contagem', 'cuidador-de-idosos-belo-horizonte', 'cuidador-de-idosos-betim', 'acompanhante-hospitalar', 'acompanhante-hospitalar-ibirite', 'acompanhante-hospitalar-nova-lima', 'acompanhante-hospitalar-belo-horizonte', 'acompanhante-hospitalar-betim', 'acompanhante-hospitalar-contagem', 'cuidador-de-idosos-ibirite', 'cuidador-de-idosos-ribeirao-das-neves', 'cuidador-de-idosos-nova-lima', 'cuidador-de-idosos-sabara', 'cuidador-de-idosos-santa-luzia', 'cuidador-de-idosos-vespasiano', 'cuidador-de-idosos-lagoa-santa', 'quanto-custa-cuidador-de-idosos-contagem', 'cuidador-noturno-idosos-contagem', 'cuidador-noturno-idosos-betim', 'cuidador-noturno-idosos-belo-horizonte', 'quanto-custa-cuidador-de-idosos-betim', 'quanto-custa-cuidador-de-idosos-belo-horizonte', 'cuidador-alta-hospitalar-contagem', 'cuidador-alta-hospitalar-betim', 'cuidador-alta-hospitalar-belo-horizonte', 'casa-de-repouso-ou-cuidador-em-casa-contagem', 'casa-de-repouso-ou-cuidador-em-casa-betim', 'casa-de-repouso-ou-cuidador-em-casa-belo-horizonte', 'cuidador-alzheimer-contagem', 'cuidador-alzheimer-betim', 'cuidador-alzheimer-belo-horizonte', 'quanto-custa-cuidador-de-idosos-nova-lima', 'quanto-custa-cuidador-de-idosos-ibirite']);

// Arquivos do app em memória + gzip + ETag: abertura repetida não relê disco
// nem rebaixa app.js/style.css (versão na URL = cache imutável no celular).
const staticCache = new Map();
function staticEntry(file) {
  const st = fs.statSync(file);
  const hit = staticCache.get(file);
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit;
  const data = fs.readFileSync(file);
  const compressible = /\.(html|js|css|json|svg|webmanifest)$/.test(file) && data.length > 1024;
  const entry = {
    mtimeMs: st.mtimeMs, size: st.size, data,
    gz: compressible ? zlib.gzipSync(data, { level: 6 }) : null,
    etag: '"' + crypto.createHash('sha1').update(data).digest('hex').slice(0, 20) + '"',
  };
  if (data.length <= 1024 * 1024) staticCache.set(file, entry);
  return entry;
}

// ---- Materiais gratuitos + contribuicao voluntaria (Bruno 2027-01-02) ----
// Pagina publica /guia-familia: download gratis sempre; contribuicao
// opcional via link de pagamento Asaas (criado so no clique, valor
// sugerido ou livre). Quem recebe: Prepara Tec/CuidaGo CNPJ MEI.
// Gestora cadastra/edita materiais (PDF/imagem, titulo, descricao,
// ativo, valores) e ve downloads + contribuicoes.
function ensureMateriais() {
  if (!Array.isArray(db.materiais)) db.materiais = [];
  if (!Array.isArray(db.contribuicoes)) db.contribuicoes = [];
  if (!db.materiaisLinks || typeof db.materiaisLinks !== 'object') db.materiaisLinks = {};
  if (!db.materiais.some(m => m.id === 'guia-familia')) {
    db.materiais.unshift({
      id: 'guia-familia',
      title: 'Guia da Família — 30 cuidados com idoso em casa',
      description: 'Edição expandida com 27 páginas: queda, remédio, banho, alimentação, hidratação, sono, pele, mobilidade, memória, demência e sinais de alerta. Guia gratuito para quem cuida de idoso em casa ou no hospital, com checklist imprimível da rotina.',
      fileName: 'guia-familia-30-cuidados.pdf',
      fileUrl: '/guia-familia-30-cuidados.pdf',
      coverUrl: '/guia-familia-capa.jpg',
      active: true, downloads: 0,
      valores: [9.9, 19.9, 29.9, 49.9],
      createdAt: Date.now(), updatedAt: Date.now(),
    });
  }

  const SEED_EBOOKS = [
    ['alzheimer-em-casa','Alzheimer em Casa — guia completo da família','41 páginas: rotina, segurança, banho, comida, sono, crises e comunicação — passo a passo, exemplos, erros comuns e checklists. Grátis.','alzheimer-em-casa.pdf','/ebook-alzheimer-capa.jpg'],
    ['idoso-acamado','Idoso Acamado em Casa — guia completo','41 páginas: banho no leito, fralda, mudança de posição, feridas, alimentação e mobilidade — passo a passo e checklists. Grátis.','idoso-acamado.pdf','/ebook-acamado-capa.jpg'],
    ['conseguir-plantao-cuidador','Como Conseguir Plantão de Cuidador','46 páginas: currículo, onde procurar, preço, entrevista, ética e primeiros plantões — passo a passo e checklists. Grátis.','conseguir-plantao-cuidador.pdf','/ebook-plantao-capa.jpg'],
    ['auxiliar-necropsia-estudos','Auxiliar de Necropsia — guia de estudos','35 páginas: anatomia, biossegurança, ética e rotina da perícia — passo a passo, exemplos e checklists. Grátis.','auxiliar-necropsia-estudos.pdf','/ebook-necropsia-capa.jpg'],
    ['tanatopraxia-basica','Tanatopraxia Básica — guia completo','35 páginas: preparo com respeito, biossegurança, família, vestimenta e conservação em princípios — passo a passo. Grátis.','tanatopraxia-basica.pdf','/ebook-tanatopraxia-capa.jpg'],
    ['primeiros-socorros-casa','Primeiros Socorros em Casa','45 páginas: engasgo, queda, AVC, desmaio, queimadura e quando ligar 192 — passo a passo e checklists. Grátis.','primeiros-socorros-casa.pdf','/ebook-socorros-capa.jpg'],
    ['cuidador-hospital','Cuidador de Hospital e Acompanhante','46 páginas: rotina hospitalar, direitos, higiene, comunicação com equipe e família — passo a passo. Grátis.','cuidador-hospital.pdf','/ebook-hospital-capa.jpg'],
    ['mei-cuidador','Como Abrir MEI e Cobrar como Cuidador','45 páginas: abrir MEI, DAS, nota, preço de plantão, Pix e contrato simples — passo a passo e checklists. Grátis.','mei-cuidador.pdf','/ebook-mei-capa.jpg'],
  ];
  for (const [id,title,description,fileName,coverUrl] of SEED_EBOOKS) {
    if (!db.materiais.some(m => m.id === id)) {
      db.materiais.push({ id, title, description, fileName, fileUrl: '/' + fileName, coverUrl,
        active: true, downloads: 0, valores: [9.9, 19.9, 29.9, 49.9],
        createdAt: Date.now(), updatedAt: Date.now() });
    }
  }
  // Bruno 2027-01-02: zerar downloads de teste p/ comecar divulgacao do zero.
  // Uma vez so (flag), sem apagar ebooks nem contribuicoes.
  if (db.materiaisDownloadsReset !== '2027-01-02-divulgacao') {
    for (const m of db.materiais) { m.downloads = 0; m.lastDownloadAt = null; }
    db.materiaisDownloadsReset = '2027-01-02-divulgacao';
    db.materiaisDownloadsResetAt = Date.now();
    try { const p = saveDb(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  const guia = db.materiais.find(m => m.id === 'guia-familia');
  if (guia && /^Queda, remédio/.test(guia.description || '')) {
    guia.description = 'Edição expandida com 27 páginas: queda, remédio, banho, alimentação, hidratação, sono, pele, mobilidade, memória, demência e sinais de alerta. Guia gratuito para quem cuida de idoso em casa ou no hospital, com checklist imprimível da rotina.';
    guia.updatedAt = Date.now();
  }
  return db.materiais;
}
function materialPublic(m) {
  return { id: m.id, title: m.title, description: m.description || '',
    coverUrl: m.coverDataUrl || m.coverUrl || null,
    fileName: m.fileName || 'material.pdf',
    valores: Array.isArray(m.valores) && m.valores.length ? m.valores : [9.9, 19.9, 29.9, 49.9],
    downloads: m.downloads || 0, active: m.active !== false,
    downloadUrl: '/api/materiais/' + encodeURIComponent(m.id) + '/download' };
}
function contribuicaoTotals() {
  const list = db.contribuicoes || [];
  const pagas = list.filter(c => c.status === 'pago');
  return { total: list.length, pagas: pagas.length,
    somaPaga: round2(pagas.reduce((a, c) => a + (Number(c.valor) || 0), 0)),
    somaLiquida: round2(pagas.reduce((a, c) => a + (Number(c.valorLiquido != null ? c.valorLiquido : c.valor) || 0), 0)) };
}
function upsertContribuicaoPaga(pay) {
  ensureMateriais();
  const linkId = pay.paymentLink || null;
  const pixQrId = pay.pixQrCodeId || null;
  const linkInfo = Object.values(db.materiaisLinks).find(l => l && ((linkId && l.linkId === linkId) || (pixQrId && l.pixQrCodeId === pixQrId))) || null;
  if (!linkInfo && !(db.contribuicoes || []).some(c => c.linkId === linkId && linkId)) return false;
  const confirmed = ['CONFIRMED','RECEIVED','RECEIVED_IN_CASH'].includes(pay.status);
  const refunded = ['REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(pay.status);
  let c = (db.contribuicoes || []).find(x => x.chargeId === pay.id);
  if (!c) c = (db.contribuicoes || []).find(x => x.linkId === linkId && !x.chargeId && x.status === 'aguardando');
  if (!c) {
    c = { id: nextId('contrib'), materialId: (linkInfo && linkInfo.materialId) || 'guia-familia',
      linkId, status: 'aguardando', createdAt: Date.now() };
    db.contribuicoes.push(c);
  }
  c.chargeId = pay.id;
  c.valor = Number(pay.value) || c.valor || null;
  c.valorLiquido = pay.netValue != null ? Number(pay.netValue) : c.valorLiquido || null;
  c.metodo = pay.billingType || c.metodo || null;
  if (confirmed) { c.status = 'pago'; c.paidAt = c.paidAt || Date.now(); }
  else if (refunded) { c.status = 'estornado'; }
  c.updatedAt = Date.now();
  return true;
}

function serveStatic(req, res, pathname, search) {
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const seoSlug = cleanPath.toLowerCase().replace(/^\/+/, '');
  // Links diretos de cadastro (Bruno 2026-12-31): preview WhatsApp com o
  // flyer certo; o app.js abre direto no cadastro do papel.
  const DIRECT_OG = {
    'sou-empresa': { title: 'Faltou funcionário? Peça um profissional freelancer por app — CuidaGo', desc: 'Menor taxa do aplicativo: 12%. Supermercado, padaria, farmácia, restaurante, loja, shopping, hotel e mais. Cadastre sua empresa e peça pelo celular, sem vínculo empregatício, salvando a escala 5x2.', img: 'https://cuidagoapp.com.br/empresa-og.jpg?v=1', url: 'https://cuidagoapp.com.br/sou-empresa' },
    'sou-trabalhador': { title: 'Quer trabalhar na folga do 5x2? Faça uma renda extra — CuidaGo', desc: 'Cadastre-se e receba pedidos pelo celular para trabalhar em supermercado, padaria, farmácia, restaurante, loja, shopping, hotel e mais. Aceite só quando quiser.', img: 'https://cuidagoapp.com.br/trabalhador-og.jpg?v=1', url: 'https://cuidagoapp.com.br/sou-trabalhador' },
    'sou-loja-delivery': { title: 'Venda pelo app: farmácia, mercado e padaria — CuidaGo', desc: 'Cadastre sua loja para vender pelo CuidaGo, aplicativo voltado ao idoso e à família. O cliente paga antes pelo app e o motoboy entrega.', img: 'https://cuidagoapp.com.br/loja-delivery-og.jpg?v=1', url: 'https://cuidagoapp.com.br/sou-loja-delivery' },
  };
  if (DIRECT_OG[seoSlug] && (req.method === 'GET' || req.method === 'HEAD')) {
    try {
      const og = DIRECT_OG[seoSlug];
      let html = fs.readFileSync(path.join(PUBLIC_DIR, seoSlug === 'sou-empresa' ? 'missoes-empresas.html' : 'index.html'), 'utf8');
      html = html.replace(/<title>[^<]*<\/title>/, '<title>' + og.title + '</title>')
        .replace(/(<meta property="og:title" content=")[^"]*(")/, '$1' + og.title + '$2')
        .replace(/(<meta property="og:description" content=")[^"]*(")/, '$1' + og.desc + '$2')
        .replace(/(<meta name="description" content=")[^"]*(")/, '$1' + og.desc + '$2')
        .replace(/(<meta property="og:url" content=")[^"]*(")/, '$1' + og.url + '$2')
        .replace(/(<meta property="og:image" content=")[^"]*(")/, '$1' + og.img + '$2')
        .replace(/(<link rel="canonical" href=")[^"]*(")/, '$1' + og.url + '$2');
      const data = Buffer.from(html, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Length': data.length });
      return res.end(req.method === 'HEAD' ? undefined : data);
    } catch (e) { /* cai no fluxo normal */ }
  }
  let decodedPath = cleanPath;
  try { decodedPath = decodeURIComponent(cleanPath); } catch (e) { return sendErr(res, 400, 'bad path'); }
  let rel = cleanPath === '/' ? 'index.html' : seoSlug === 'baixar' ? 'baixar.html' : seoSlug === 'guia-familia' ? 'guia-familia.html' : (seoSlug === 'materiais' || seoSlug === 'ebooks') ? 'materiais.html' : seoSlug === 'material' ? 'material.html' : seoSlug === 'alerta' ? 'alerta.html' : seoSlug === 'disparo-comercios' ? 'disparo-comercios.html' : (seoSlug === 'alertas' || seoSlug === 'receber') ? 'alertas.html' : SEO_PAGES.has(seoSlug) ? seoSlug + '.html' : decodedPath.replace(/^\/+/, '');
  if (rel.includes('..')) return sendErr(res, 400, 'bad path');
  let file = path.join(PUBLIC_DIR, rel);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (req.method === 'GET' || req.method === 'HEAD') { rel = 'index.html'; file = path.join(PUBLIC_DIR, rel); }
    else return sendErr(res, 404, 'not found');
  }
  let entry;
  try { entry = staticEntry(file); } catch (e) { return sendErr(res, 404, 'not found'); }
  const versioned = /[?&]v=/.test(String(search || ''));
  const headers = { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'ETag': entry.etag };
  if (versioned && (rel === 'app.js' || rel === 'style.css' || /^tutorial-(cliente|cuidador|motorista)(-poster)?\.(mp4|jpg)$/.test(rel))) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  else if (rel === 'index.html' || rel === 'sw.js' || rel === 'baixar.html' || rel === 'guia-familia.html' || rel === 'materiais.html' || rel === 'material.html' || rel === 'alerta.html' || rel === 'alertas.html' || rel === 'disparo-comercios.html' || rel === 'cuidago.apk' || SEO_PAGES.has(rel.replace(/\.html$/, ''))) headers['Cache-Control'] = 'no-cache';
  if (rel === 'cuidago.apk') headers['Content-Disposition'] = 'attachment; filename="cuidago.apk"';
  else if (!headers['Cache-Control']) headers['Cache-Control'] = 'public, max-age=86400, stale-while-revalidate=604800';
  if (req.headers['if-none-match'] === entry.etag && !req.headers.range) {
    res.writeHead(304, headers);
    return res.end();
  }
  const data = entry.data;
  // Range: necessario p/ video tocar/avancar no Safari/iPhone.
  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range) {
    const start = range[1] ? parseInt(range[1], 10) : 0;
    const end = range[2] ? Math.min(parseInt(range[2], 10), data.length - 1) : data.length - 1;
    if (start > end || start >= data.length) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + data.length });
      return res.end();
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${data.length}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    return res.end(req.method === 'HEAD' ? undefined : data.subarray(start, end + 1));
  }
  headers['Accept-Ranges'] = 'bytes';
  const accept = String(req.headers['accept-encoding'] || '');
  if (entry.gz && /\bgzip\b/.test(accept)) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    headers['Content-Length'] = entry.gz.length;
    res.writeHead(200, headers);
    return res.end(req.method === 'HEAD' ? undefined : entry.gz);
  }
  headers['Content-Length'] = data.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : data);
}
async function handleApi(req, res, pathname, body) {
  const seg = pathname.split('/').filter(Boolean); // ['api', ...]
  const method = req.method;
  if (processOrderAutomations()) await saveDb();

  const needAuth = () => {
    const u = authUser(req);
    if (!u) { sendErr(res, 401, 'não autenticado'); return null; }
    return u;
  };
  const needRole = (roles) => {
    const u = needAuth();
    if (!u) return null;
    if (!roles.includes(u.role)) { sendErr(res, 403, 'sem permissão'); return null; }
    return u;
  };

  // Mensagem na caixa de entrada da pessoa (sem expor telefone), igual ao
  // canal das mensagens da Gestora. Não envia push: quem chama decide.
  const notifyPersonInbox = (target, title, message, kind) => {
    const manager = db.users.find(x => x.role === 'manager' && !x.deletedAt);
    const now = Date.now();
    const alert = { id: nextId('al'), kind: kind || 'password_notice', title, message,
      target: 'person', targetLabel: 'Individual: ' + (target.name || 'Pessoa cadastrada'),
      recipientName: target.name || '', recipientRoleLabel: '',
      recipientIds: [target.id], recipientCount: 1,
      pushSent: 0, pushFailed: 0, createdBy: manager ? manager.id : null, createdAt: now };
    db.alerts.push(alert);
    db.messages.push({ id: nextId('m'), orderId: null, toUserId: target.id,
      fromUserId: manager ? manager.id : null, fromRole: 'manager',
      title, text: message, kind: kind || 'password_notice', broadcastId: alert.id, createdAt: now, readAt: null });
    return alert;
  };
  // Troca obrigatória: com senha provisória, a sessão só serve para trocar
  // a senha (e ler o básico). Nada de pedir/aceitar serviço antes.
  {
    const openPaths = ['/api/auth/login','/api/auth/forgot','/api/auth/reset','/api/auth/forgot-question','/api/auth/reset-by-question','/api/auth/change-password','/api/me/security-question','/api/auth/google/status','/api/auth/google/start','/api/auth/google/callback','/api/auth/google/exchange','/api/auth/logout','/api/auth/accept-terms','/api/me','/api/settings','/api/terms','/api/ads','/api/manager/login','/api/manager/setup','/api/manager/recover-password','/api/identity/capture-session','/api/shares/claim','/api/visits','/api/visits/role','/api/presence/heartbeat','/api/distribui/key','/api/distribui/subscribe','/api/distribui/unsubscribe','/api/distribui/status','/api/distribui/event'];
    if (!openPaths.includes(pathname) && !pathname.startsWith('/api/webhooks/')) {
      const gateUser = authUser(req);
      if (gateUser && gateUser.role !== 'manager' && gateUser.mustChangePassword) {
        return sendErr(res, 403, 'Crie sua senha nova agora para continuar usando o CuidaGo.', { code: 'must_change_password' });
      }
    }
  }


  // Contador de visitas: publico, so contagem agregada (sem dado pessoal).
  // POST registra 1 abertura e devolve o total real; GET so le o total.
  if (method === 'POST' && pathname === '/api/visits') {
    // Abertura da Gestora nao conta (Bruno 2026-12-31): e o proprio Bruno.
    const visitUser = authUser(req);
    if (visitUser && visitUser.role === 'manager') {
      const sum = visitSummary();
      return sendJson(res, 200, { total: sum.total, today: sum.today, startedAt: sum.startedAt, counted: false });
    }
    if (authRateLimited(req, 'visits', 120, 15 * 60000, true)) return sendJson(res, 200, { total: visitSummary().total, counted: false });
    recordVisit(body && body.page, body && body.origin, {
      referrer: (body && body.referrer) || req.headers.referer || '',
      ua: req.headers['user-agent'] || '' });
    await saveDb();
    const sum = visitSummary();
    return sendJson(res, 200, { total: sum.total, today: sum.today, startedAt: sum.startedAt, counted: true });
  }
  if (method === 'POST' && pathname === '/api/visits/role') {
    if (authRateLimited(req, 'visits-role', 240, 15 * 60000, true)) return sendJson(res, 200, { counted: false });
    const ok = recordRolePageVisit(body && body.role, { origin: body && body.origin, page: body && body.page,
      referrer: (body && body.referrer) || req.headers.referer || '', ua: req.headers['user-agent'] || '',
      user: authUser(req) });
    if (ok) await saveDb();
    return sendJson(res, 200, { counted: !!ok, byRolePage: visitSummary().byRolePage });
  }
  if (method === 'GET' && pathname === '/api/visits') {
    const sum = visitSummary();
    return sendJson(res, 200, { total: sum.total, today: sum.today, startedAt: sum.startedAt });
  }

  // Retorno do alerta SOS do Radar (Bruno 23/12): a pessoa clica no link
  // /alerta?t=TOKEN e responde Tenho/Nao tenho interesse na tela dela.
  // Token aleatorio gerado pelo Radar; aqui so guarda interesse + hora,
  // sem nome/telefone. O Radar le o retorno pelo mesmo token.
  if (method === 'POST' && pathname === '/api/alerta-resposta') {
    if (authRateLimited(req, 'alerta-resposta', 60, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas. Aguarde um pouco.');
    const token = String((body && body.token) || '');
    if (!/^[A-Za-z0-9_-]{16,80}$/.test(token)) return sendErr(res, 400, 'Código do alerta inválido.');
    if (!db.alertaRespostas || typeof db.alertaRespostas !== 'object') db.alertaRespostas = {};
    db.alertaRespostas[token] = { interesse: !!(body && body.interesse), tipo: String((body && body.tipo) || '').slice(0, 30), at: Date.now() };
    await saveDb();
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'GET' && pathname === '/api/alerta-resposta') {
    const token = new URL(req.url, 'http://localhost').searchParams.get('token') || '';
    if (!/^[A-Za-z0-9_-]{16,80}$/.test(token)) return sendErr(res, 400, 'Código do alerta inválido.');
    const r = (db.alertaRespostas && db.alertaRespostas[token]) || null;
    return sendJson(res, 200, r ? { respondido: true, interesse: !!r.interesse, tipo: r.tipo || '', at: r.at } : { respondido: false });
  }


  // Proteção máxima sem custo (Bruno 2027-01-01): ocorrência c/ protocolo,
  // pedido LGPD, defesa de suspensão, habitualidade Gestora, comprovante.
  if (method === 'POST' && pathname === '/api/incidents') {
    const u = needAuth(); if (!u) return;
    if (authRateLimited(req, 'incidents', 20, 15 * 60000, true)) return sendErr(res, 429, 'Muitas ocorrências seguidas. Aguarde e, em emergência, ligue 190/192.');
    const type = String((body||{}).type||'outra').slice(0,60);
    const description = String((body||{}).description||'').trim().slice(0,3000);
    if (description.length < 10) return sendErr(res, 400, 'Descreva a ocorrência com pelo menos 10 caracteres. Em emergência, ligue 190/192 primeiro.');
    if (!Array.isArray(db.incidents)) db.incidents = [];
    const protocol = 'OC-' + new Date().toISOString().slice(0,10).replace(/-/g,'') + '-' + String(db.incidents.length+1).padStart(4,'0');
    const inc = { id: nextId('inc'), protocol, userId:u.id, userName:u.name||null, role:u.role, type, description,
      orderId:String((body||{}).orderId||'').slice(0,80)||null, status:'aberta', createdAt:Date.now(), ip:clientIp(req),
      defense:null, managerNote:null, resolvedAt:null };
    db.incidents.push(inc); await saveDb();
    return sendJson(res, 201, { ok:true, protocol, message:'Ocorrência registrada. Guarde o protocolo '+protocol+'. Em crime/emergência, acione 190/192 e preserve provas.' });
  }

  // ---- Materiais gratuitos / guia da familia (Bruno 2027-01-02) ----
  if (method === 'GET' && pathname === '/api/materiais') {
    ensureMateriais();
    return sendJson(res, 200, { materiais: db.materiais.filter(m => m.active !== false).map(materialPublic),
      recebedor: 'Prepara Téc / CuidaGo — CNPJ 64.998.640/0001-15 (MEI Aline Fernandes Ferreira)' });
  }
  if (method === 'GET' && /^\/api\/materiais\/[^/]+\/download$/.test(pathname)) {
    ensureMateriais();
    const mid = decodeURIComponent(pathname.split('/')[3]);
    const m = db.materiais.find(x => x.id === mid);
    if (!m || m.active === false) return sendErr(res, 404, 'Material não encontrado ou desativado.');
    if (authRateLimited(req, 'material-download', 120, 15 * 60000, true)) return sendErr(res, 429, 'Muitos downloads seguidos. Aguarde um pouco.');
    m.downloads = (m.downloads || 0) + 1; m.lastDownloadAt = Date.now();
    await saveDb();
    if (m.fileDataUrl) {
      const mm = /^data:([^;]+);base64,(.+)$/.exec(m.fileDataUrl);
      if (mm) {
        const data = Buffer.from(mm[2], 'base64');
        res.writeHead(200, { 'Content-Type': mm[1], 'Content-Length': data.length,
          'Content-Disposition': 'attachment; filename="' + String(m.fileName || 'material.pdf').replace(/"/g, '') + '"',
          'Cache-Control': 'no-store' });
        return res.end(data);
      }
    }
    if (m.fileUrl) { res.writeHead(302, { Location: m.fileUrl, 'Cache-Control': 'no-store' }); return res.end(); }
    return sendErr(res, 404, 'Arquivo ainda não enviado. Fale com a Prepara Téc no WhatsApp 31 98260-3167.');
  }
  if (method === 'POST' && pathname === '/api/materiais/contribuir') {
    ensureMateriais();
    if (authRateLimited(req, 'contribuir', 30, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas. Aguarde um pouco.');
    const mid = String((body || {}).materialId || 'guia-familia');
    const m = db.materiais.find(x => x.id === mid && x.active !== false);
    if (!m) return sendErr(res, 404, 'Material não encontrado.');
    let valor = (body || {}).valor == null || (body || {}).valor === '' ? null : round2(Number(body.valor));
    if (valor != null && (!(valor >= 1) || valor > 1000)) return sendErr(res, 400, 'Valor de contribuição entre R$ 1,00 e R$ 1.000,00 — ou escolha valor livre.');
    if (!pagamentoReal()) return sendErr(res, 503, 'Contribuição indisponível no momento. O guia continua gratuito — baixe normalmente.');
    const key = mid + '|' + (valor == null ? 'livre' : valor.toFixed(2));
    let link = db.materiaisLinks[key];
    if (!link || !link.url) {
      const payload = { name: 'Contribuição — ' + m.title.slice(0, 80),
        description: 'Contribuição voluntária para manter o material gratuito e divulgar o CuidaGo. Quem recebe: Prepara Téc / CuidaGo, CNPJ 64.998.640/0001-15. O guia é gratuito de qualquer forma.',
        billingType: 'UNDEFINED', chargeType: 'DETACHED', dueDateLimitDays: 30,
        notificationEnabled: false };
      // Sem callback: Asaas exige dominio cadastrado na conta p/ successUrl
      // (erro 2027-01-02 "Nenhum dominio configurado"); link sem retorno
      // automatico funciona e webhook confirma o pagamento.
      if (valor != null) payload.value = valor;
      let created;
      try { created = await asaasRequest('POST', '/paymentLinks', payload); }
      catch (e) { return sendErr(res, 502, 'Não consegui abrir a contribuição agora: ' + e.message + ' O guia continua gratuito.'); }
      link = { linkId: created.id, url: created.url, materialId: mid, valor, createdAt: Date.now() };
      db.materiaisLinks[key] = link;
    }
    // Pix direto com valor JA preenchido (Bruno 2027-01-02: nao preencher
    // valor de novo no Asaas). QR estatico Asaas com value fixo: pessoa
    // so escaneia/copia e paga, sem digitar valor nem dados pessoais.
    let pix = null;
    if (valor != null) {
      if (!link.pixPayload) {
        try {
          let addressKey = db.asaasPixKey || null;
          if (!addressKey) {
            const keys = await asaasRequest('GET', '/pix/addressKeys?status=ACTIVE&limit=10');
            const k = (keys.data || [])[0];
            if (k && k.key) { addressKey = k.key; db.asaasPixKey = k.key; }
          }
          if (addressKey) {
            const qr = await asaasRequest('POST', '/pix/qrCodes/static', {
              addressKey, value: valor, format: 'ALL', allowsMultiplePayments: true,
              description: 'Contribuicao Guia da Familia CuidaGo',
              externalReference: ('contrib-' + mid + '-' + valor.toFixed(2)).slice(0, 100) });
            if (qr && qr.payload) {
              link.pixQrCodeId = qr.id || null;
              link.pixPayload = qr.payload;
              link.pixEncodedImage = qr.encodedImage || null;
            }
          }
        } catch (e) { /* sem chave Pix: cai no link Asaas com valor fixo */ }
      }
      if (link.pixPayload) pix = { payload: link.pixPayload, encodedImage: link.pixEncodedImage || null, valor };
    }
    db.contribuicoes.push({ id: nextId('contrib'), materialId: mid, valor,
      linkId: link.linkId, chargeId: null, status: 'aguardando', createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 200, { ok: true, url: link.url, valor, pix,
      message: pix ? 'Pix com valor ja preenchido: escaneie ou copie e pague. Cartao pelo botao abaixo.'
                   : 'Você vai para a página segura do Asaas. Pix ou cartão, contribuição opcional — o guia já é seu.' });
  }
  if (method === 'GET' && pathname === '/api/manager/materiais') {
    const mgr = needRole(['manager']); if (!mgr) return;
    ensureMateriais();
    return sendJson(res, 200, {
      materiais: db.materiais.map(m => ({ ...materialPublic(m), active: m.active !== false,
        hasFile: !!(m.fileDataUrl || m.fileUrl), fileUrl: m.fileUrl || null,
        coverUrl: m.coverUrl || null, hasCover: !!(m.coverDataUrl || m.coverUrl),
        createdAt: m.createdAt || null, updatedAt: m.updatedAt || null, lastDownloadAt: m.lastDownloadAt || null })),
      contribuicoes: (db.contribuicoes || []).slice(-100).reverse(),
      totals: contribuicaoTotals(),
      downloadsTotal: db.materiais.reduce((a, m) => a + (m.downloads || 0), 0),
      pagamentoReal: pagamentoReal() });
  }
  if (method === 'POST' && pathname === '/api/manager/materiais/reset-downloads') {
    const mgr = needRole(['manager']); if (!mgr) return;
    ensureMateriais();
    for (const m of db.materiais) { m.downloads = 0; m.lastDownloadAt = null; }
    db.materiaisDownloadsResetAt = Date.now();
    await saveDb();
    return sendJson(res, 200, { ok: true, downloadsTotal: 0,
      materiais: db.materiais.map(m => ({ id: m.id, downloads: 0 })) });
  }
  if (method === 'POST' && pathname === '/api/manager/materiais/sync-contribuicoes') {
    const mgr = needRole(['manager']); if (!mgr) return;
    ensureMateriais();
    if (!pagamentoReal()) return sendErr(res, 503, 'Pagamento real não configurado.');
    let found = 0;
    for (const link of Object.values(db.materiaisLinks)) {
      if (!link || (!link.linkId && !link.pixQrCodeId)) continue;
      try {
        const r = await asaasRequest('GET', '/payments?paymentLink=' + encodeURIComponent(link.linkId) + '&limit=100');
        for (const pay of (r.data || [])) if (upsertContribuicaoPaga(pay)) found++;
      } catch (e) { /* link antigo pode nao listar; webhook continua valendo */ }
      if (link.pixQrCodeId) try {
        const r2 = await asaasRequest('GET', '/payments?pixQrCodeId=' + encodeURIComponent(link.pixQrCodeId) + '&limit=100');
        for (const pay of (r2.data || [])) if (upsertContribuicaoPaga(pay)) found++;
      } catch (e) {}
    }
    await saveDb();
    return sendJson(res, 200, { ok: true, found, totals: contribuicaoTotals(),
      contribuicoes: (db.contribuicoes || []).slice(-100).reverse() });
  }
  if ((method === 'POST' && pathname === '/api/manager/materiais') ||
      ((method === 'PATCH' || method === 'PUT') && /^\/api\/manager\/materiais\/[^/]+$/.test(pathname))) {
    const mgr = needRole(['manager']); if (!mgr) return;
    ensureMateriais();
    const b = body || {};
    let m = null;
    if (method === 'POST') { m = { id: nextId('mat'), downloads: 0, createdAt: Date.now() }; }
    else { m = db.materiais.find(x => x.id === decodeURIComponent(pathname.split('/').pop())); if (!m) return sendErr(res, 404, 'Material não encontrado.'); }
    const title = String(b.title != null ? b.title : (m.title || '')).trim().slice(0, 140);
    if (title.length < 3) return sendErr(res, 400, 'Dê um título ao material.');
    m.title = title;
    if (b.description != null) m.description = String(b.description).trim().slice(0, 1200);
    if (b.active != null) m.active = !!b.active; else if (m.active == null) m.active = true;
    if (b.valores != null) {
      const vals = (Array.isArray(b.valores) ? b.valores : String(b.valores).split(/[;\s]+/))
        .map(v => round2(Number(String(v).replace(',', '.')))).filter(v => v >= 1 && v <= 1000);
      m.valores = [...new Set(vals)].slice(0, 6);
      if (!m.valores.length) m.valores = [9.9, 19.9, 29.9, 49.9];
    }
    if (b.fileDataUrl) {
      const mm = /^data:(application\/pdf|image\/(png|jpeg|webp));base64,/.exec(String(b.fileDataUrl));
      if (!mm) return sendErr(res, 400, 'Arquivo precisa ser PDF ou imagem (PNG/JPG/WebP).');
      if (String(b.fileDataUrl).length > 17 * 1024 * 1024) return sendErr(res, 400, 'Arquivo grande demais (máx. ~12 MB). Comprima o PDF e tente de novo.');
      m.fileDataUrl = String(b.fileDataUrl); m.fileUrl = null;
      m.fileName = String(b.fileName || 'material.pdf').slice(0, 120);
    }
    if (b.coverDataUrl) {
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(String(b.coverDataUrl))) return sendErr(res, 400, 'Capa precisa ser imagem (PNG/JPG/WebP).');
      if (String(b.coverDataUrl).length > 4.5 * 1024 * 1024) return sendErr(res, 400, 'Capa grande demais (máx. ~3 MB).');
      m.coverDataUrl = String(b.coverDataUrl); m.coverUrl = null;
    }
    m.updatedAt = Date.now(); m.updatedBy = mgr.id;
    if (method === 'POST') db.materiais.push(m);
    await saveDb();
    return sendJson(res, method === 'POST' ? 201 : 200, { ok: true, material: materialPublic(m) });
  }
  if (method === 'DELETE' && /^\/api\/manager\/materiais\/[^/]+$/.test(pathname)) {
    const mgr = needRole(['manager']); if (!mgr) return;
    ensureMateriais();
    const mid = decodeURIComponent(pathname.split('/').pop());
    const before = db.materiais.length;
    db.materiais = db.materiais.filter(x => x.id !== mid);
    if (db.materiais.length === before) return sendErr(res, 404, 'Material não encontrado.');
    await saveDb();
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/manager/incidents') {
    const mgr = needRole(['manager']); if (!mgr) return;
    return sendJson(res, 200, { incidents:(db.incidents||[]).slice(-200).reverse(), privacyRequests:(db.privacyRequests||[]).slice(-200).reverse() });
  }
  if (method === 'PATCH' && pathname.startsWith('/api/manager/incidents/')) {
    const mgr = needRole(['manager']); if (!mgr) return;
    const inc = (db.incidents||[]).find(x=>x.id===pathname.split('/').pop());
    if (!inc) return sendErr(res, 404, 'Ocorrência não encontrada.');
    const st = String((body||{}).status||'');
    if (!['aberta','em_analise','resolvida','arquivada'].includes(st)) return sendErr(res, 400, 'Status inválido.');
    inc.status=st; inc.managerNote=String((body||{}).note||'').slice(0,1000)||inc.managerNote;
    inc.resolvedAt = st==='resolvida'||st==='arquivada' ? Date.now() : null;
    inc.audit=[...(inc.audit||[]),{at:Date.now(),by:mgr.id,to:st}].slice(-30);
    await saveDb(); return sendJson(res, 200, { ok:true, incident:inc });
  }
  if (method === 'POST' && pathname === '/api/privacy/request') {
    const u = needAuth(); if (!u) return;
    if (authRateLimited(req, 'privacy', 10, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
    const kind = String((body||{}).kind||'acesso');
    if (!['acesso','correcao','exclusao','portabilidade','revogacao'].includes(kind)) return sendErr(res, 400, 'Tipo de pedido inválido.');
    if (!Array.isArray(db.privacyRequests)) db.privacyRequests = [];
    const protocol = 'LGPD-' + String(db.privacyRequests.length+1).padStart(4,'0');
    db.privacyRequests.push({ id:nextId('lgpd'), protocol, userId:u.id, userName:u.name||null, kind,
      detail:String((body||{}).detail||'').slice(0,2000), status:'aberta', createdAt:Date.now() });
    await saveDb();
    return sendJson(res, 201, { ok:true, protocol, message:'Pedido registrado ('+protocol+'). Dados com guarda legal obrigatória podem ser mantidos pelo prazo da lei, com explicação.' });
  }
  if (method === 'POST' && pathname === '/api/account/defense') {
    const u = needAuth(); if (!u) return;
    const text = String((body||{}).text||'').trim().slice(0,3000);
    if (text.length < 10) return sendErr(res, 400, 'Escreva sua versão com pelo menos 10 caracteres.');
    u.defenseStatements = [...(u.defenseStatements||[]), { at:Date.now(), text }].slice(-10);
    await saveDb(); return sendJson(res, 200, { ok:true, message:'Sua versão foi registrada e fica guardada para análise da Gestora.' });
  }
  if (method === 'GET' && pathname === '/api/manager/habitualidade') {
    const mgr = needRole(['manager']); if (!mgr) return;
    const since = Date.now()-28*86400000; const pairs = {};
    for (const o of (db.orders||[])) {
      const pro = o.caregiverId||o.workerId; const fam = o.familyId||o.customerId;
      const at = o.createdAt||o.scheduledAt||0;
      if (!pro||!fam||at<since||['cancelled','canceled'].includes(o.status)) continue;
      const k=fam+'|'+pro; pairs[k]=pairs[k]||{familyId:fam,professionalId:pro,days:new Set(),count:0};
      pairs[k].days.add(new Date(at-3*3600000).toISOString().slice(0,10)); pairs[k].count++;
    }
    const alerts = Object.values(pairs).map(x=>({familyId:x.familyId,professionalId:x.professionalId,count:x.count,days:x.days.size,perWeek:+(x.days.size/4).toFixed(1)}))
      .filter(x=>x.perWeek>2).sort((a,b)=>b.perWeek-a.perWeek);
    const pendingVerification = (db.users||[]).filter(x=>x.role!=='manager'&&!x.deletedAt&&ensureVerification(x).status!=='conferido')
      .map(x=>({id:x.id,name:x.name,role:x.role,status:x.verification.status,deadlineAt:x.verification.deadlineAt||null,overdue:!!(x.verification.deadlineAt&&x.verification.deadlineAt<Date.now()&&x.verification.status==='pendente_conferencia_gestora')}));
    return sendJson(res, 200, { alerts, pendingVerification, note:'Alerta >2 dias/semana mesma família (28 dias). Não bloqueia sozinho; orientar formalização.' });
  }
  if (method === 'GET' && /^\/api\/orders\/[^/]+\/receipt$/.test(pathname)) {
    const u = needAuth(); if (!u) return;
    const oid = decodeURIComponent(pathname.split('/')[3]);
    const all=[...(db.orders||[]),...(db.missions||[]),...(db.deliveryOrders||[]),...(db.shopOrders||[]),...(db.rentalOrders||[])];
    const o = all.find(x=>x.id===oid);
    if (!o) return sendErr(res, 404, 'Serviço não encontrado.');
    const parties=[o.familyId,o.customerId,o.companyId,o.caregiverId,o.workerId,o.driverId,o.courierId,o.pharmacyId,o.storeId].filter(Boolean);
    if (u.role!=='manager' && !parties.includes(u.id)) return sendErr(res, 403, 'Comprovante só para as partes do serviço.');
    const c=o.contractSnapshot||{};
    const escH=v=>String(v??'—').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
    const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Comprovante CuidaGo '+escH(o.id)+'</title>'
      +'<body style="font-family:system-ui;max-width:720px;margin:32px auto;padding:0 20px;color:#16233a">'
      +'<h1>Comprovante de serviço — CuidaGo</h1><p>Prepara Téc · CNPJ 64.998.640/0001-15 · plataforma intermediadora</p>'
      +'<p><b>Serviço:</b> '+escH(c.service||o.service||o.type)+'<br><b>Contratante:</b> '+escH(c.contractorName||o.familyName||o.companyName)
      +'<br><b>Profissional/loja:</b> '+escH(c.professionalName||o.caregiverName||o.workerName)
      +'<br><b>Data:</b> '+escH(c.scheduledAt?new Date(c.scheduledAt).toLocaleString('pt-BR'):(o.date||o.createdAt))
      +'<br><b>Endereço:</b> '+escH(c.address||o.address)+'<br><b>Valor total:</b> R$ '+Number(c.total??o.total??o.price??0).toFixed(2).replace('.',',')
      +'<br><b>Status:</b> '+escH(o.status)+'<br><b>Termos:</b> versão '+escH(c.termsVersion||TERMS_VERSION)
      +'<br><b>Código:</b> '+escH(o.id)+'</p><p>Contrato direto entre contratante e profissional, intermediado pelo CuidaGo. Guarde este comprovante. Para imprimir/salvar em PDF, use Imprimir do navegador.</p>'
      +'<script>/* sem auto-print */</'+'script></body></html>';
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}); res.end(html); return;
  }

  // Aceite dos termos SOMENTE no cadastro (Bruno 14/12): sem bloqueio de novo aceite p/ contas existentes.
  if (method === 'POST' && pathname === '/api/auth/accept-terms') {
    const u = needAuth(); if (!u) return;
    if (!body || body.termsAccepted !== true) return sendErr(res, 400, 'É obrigatório ler e aceitar os Termos de Uso.');
    if (body.termsVersion !== TERMS_VERSION) return sendErr(res, 409, 'A versão dos termos mudou. Recarregue e aceite a versão atual.', { termsVersion: TERMS_VERSION });
    recordTermsAcceptance(u, req, 'aceite-no-app');
    await saveDb();
    return sendJson(res, 200, { ok: true, user: sanitizeUser(u, true) });
  }

  // ---- Auth ---------------------------------------------------------------
  if (method === 'POST' && pathname === '/api/identity/capture-session') {
    if (authRateLimited(req, 'identity-capture-session', 60, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    for (const [k,v] of identityCaptureSessions) if (v.expiresAt < Date.now()-60000) identityCaptureSessions.delete(k);
    const nonce = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    identityCaptureSessions.set(nonce, { createdAt: now, expiresAt: now + 25*60*1000, usedAt: null });
    return sendJson(res, 201, { nonce, expiresAt: now + 25*60*1000 });
  }
  if (method === 'POST' && pathname === '/api/auth/register') {
    if (authRateLimited(req, 'register', 30, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas de cadastro. Aguarde alguns minutos e tente de novo.');
    const { role: rawRole, name, email, phone, cpf, password, sex: rawSex, experienceYears, certPhoto, backgroundCheck, backgroundCheckName, docPhoto, photo, termsAccepted, termsVersion, referralCode, cnh, plate, city, motoPhoto, vehicle, cnpj, pharmacyName, storeType, storeLogo, pharmacyAddress, responsible, ownDelivery, motoDelivery, vehicleTypes: rawVehicleTypes, motoPlate, carPlate, cnhPhoto, cnpjDocument, cnpjDocumentName, identityCapture, rentalName, rentalAreas, companyName, companyType, companyAddress, companyPhoto, workerProfession, workerProfessions: rawWorkerProfessions, workerPlaces: rawWorkerPlaces, origin: rawOrigin, securityQuestion, securityAnswer, googleSignupCode } = body || {};
    let role = rawRole;
    const professionalType = rawRole === 'cleaner' ? 'cleaner' : null;
    if (role === 'cleaner') role = 'caregiver';
    let vehicleTypes = Array.isArray(rawVehicleTypes) ? [...new Set(rawVehicleTypes.filter(v => ['moto','car'].includes(v)))] : [];
    if (role === 'courier') vehicleTypes = ['moto'];
    if (role === 'driver' && !vehicleTypes.length) vehicleTypes = ['car'];
    if (role === 'transport' || (role === 'driver' && vehicleTypes.includes('moto'))) role = vehicleTypes.includes('car') ? 'driver' : 'courier';
    if (!['family', 'caregiver', 'courier', 'driver', 'pharmacy', 'rental', 'company', 'worker'].includes(role)) return sendErr(res, 400, 'Escolha como você vai entrar: cliente/família, cuidador, faxineiro, motorista/motoqueiro, loja/farmácia, locações, empresa (mercado/padaria) ou trabalhador de missões.');
    // Cadastro pelo Google (Bruno 2026-12-23): conta Google confirmada
    // dispensa criar senha e pergunta de segurança — a pessoa escolhe o
    // tipo e completa só as documentações. O código só é consumido no
    // fim, quando o cadastro conclui; aqui apenas confere se é válido.
    let googleSignupRec = null;
    if (googleSignupCode) {
      googleSignupRec = googleAuthStore().exchanges[String(googleSignupCode)];
      if (!googleSignupRec || googleSignupRec.kind !== 'signup' || googleSignupRec.expiresAt < Date.now()
          || googleSignupRec.email !== String(email || '').trim().toLowerCase()) {
        return sendErr(res, 400, 'O acesso pelo Google venceu ou o e-mail mudou. Toque em "Primeiro acesso? Cadastre-se com o Google" de novo para continuar o cadastro.');
      }
    }
    if (!name || !email || !phone || (!password && !googleSignupRec)) return sendErr(res, 400, googleSignupRec ? 'preencha nome, e-mail e telefone' : 'preencha nome, e-mail, telefone e senha');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim()) || String(email).length > 160) return sendErr(res, 400, 'E-mail inválido. Confira o e-mail — é com ele que você entra e recupera a senha.');
    if (String(phone).replace(/\D/g, '').length < 10 || String(phone).length > 40) return sendErr(res, 400, 'Telefone inválido. Informe DDD + número.');
    if (password && String(password).length < 6) return sendErr(res, 400, 'A senha precisa ter pelo menos 6 caracteres.');
    // Pergunta de segurança do cadastro: valida cedo, antes dos documentos.
    if (securityQuestion || securityAnswer) {
      if (normalizeSecurityAnswer(securityAnswer) === normalizeSecurityAnswer(password)) {
        return sendErr(res, 400, 'A resposta da pergunta de segurança não pode ser a mesma senha.');
      }
      const secErr = setSecurityQuestion({}, securityQuestion, securityAnswer);
      if (secErr) return sendErr(res, 400, secErr);
    }
    if (findUserByEmail(email)) return sendErr(res, 409, 'e-mail já cadastrado');
    if (termsAccepted !== true) return sendErr(res, 400, 'É obrigatório ler e aceitar os Termos de Uso para concluir o cadastro.');
    if (termsVersion !== TERMS_VERSION) return sendErr(res, 409, 'Os Termos de Uso foram atualizados. Recarregue a tela, leia e aceite a versão atual para concluir o cadastro.', { termsVersion: TERMS_VERSION });
    if (String(name).trim().split(/\s+/).length < 2) return sendErr(res, 400, 'Informe seu nome completo, igual ao documento.');
    if (!['pharmacy', 'company'].includes(role) && !validCpf(cpf)) return sendErr(res, 400, 'CPF inválido. Confira o número do seu CPF e tente de novo.');
    const sex = normalizeSex(rawSex);
    if (role === 'caregiver' && !sex) return sendErr(res, 400, professionalType === 'cleaner' ? 'Informe se você é mulher ou homem.' : 'Informe se você é mulher ou homem. A família pode escolher cuidadora mulher, cuidador homem ou tanto faz, e o app chama primeiro quem ela escolheu.');
    if (role === 'pharmacy' && !validCnpj(cnpj)) return sendErr(res, 400, 'CNPJ inválido. Confira o número do CNPJ da loja e tente de novo.');
    if (role === 'company' && !validCnpj(cnpj)) return sendErr(res, 400, 'CNPJ inválido. Confira o número do CNPJ da empresa e tente de novo.');
    if (role === 'company' && !COMPANY_TYPES[companyType]) return sendErr(res, 400, 'Informe o tipo da empresa: supermercado, padaria, casa de repouso ou outra.');
    const workerProfessions = cleanWorkerProfessions(rawWorkerProfessions, workerProfession);
    if (role === 'worker' && !workerProfessions.length) return sendErr(res, 400, 'Marque pelo menos uma função/profissão que você faz para concluir o cadastro.');
    const workerPlaces = cleanWorkerPlaces(rawWorkerPlaces);
    if (role === 'worker' && !workerPlaces.length) return sendErr(res, 400, 'Marque pelo menos um local onde você quer trabalhar: supermercado, padaria, restaurante, farmácia, hotel, posto, lanchonete, açougue, loja de shopping ou empresa de limpeza.');
    // Loja não tira foto do rosto: a imagem dela é o logotipo (Bruno 22/12).
    const selfieCheck = ['pharmacy', 'company'].includes(role)
      ? { ok:true, meta:{ status: role === 'company' ? 'company-no-face' : 'store-logo', method: role === 'company' ? 'empresa-sem-foto-de-rosto' : 'loja-usa-logotipo', checkedAt:Date.now() } }
      : validateLiveSelfie(photo, identityCapture, null);
    if (!selfieCheck.ok) return sendErr(res, 422, selfieCheck.error, { field: 'photo' });
    if (['courier','driver'].includes(role)) {
      if (!vehicleTypes.length) return sendErr(res, 400, 'Selecione moto, carro ou os dois.');
      if (!cpf || !cnh || !city) return sendErr(res, 400, 'Motorista/motoqueiro: informe CPF, CNH e cidade onde você atende.');
      if (vehicleTypes.includes('moto') && !(motoPlate || (role === 'courier' ? plate : ''))) return sendErr(res, 400, 'Informe a placa da moto.');
      if (vehicleTypes.includes('car') && (!(carPlate || plate) || !vehicle)) return sendErr(res, 400, 'Informe o veículo (modelo/cor) e a placa do carro.');
    }
    if (role === 'pharmacy' && (!pharmacyName || !cnpj || !cleanAddress(pharmacyAddress))) return sendErr(res, 400, 'Farmácia: informe nome da loja, CNPJ e endereço completo.');
    if (role === 'rental' && !String(rentalAreas || city || '').trim()) return sendErr(res, 400, 'Locações: informe as cidades/bairros onde você entrega, monta e retira.');
    if (role === 'company' && (!String(companyName || '').trim() || !cleanAddress(companyAddress))) return sendErr(res, 400, 'Empresa: informe nome da empresa, tipo, CNPJ e endereço completo (rua e cidade).');
    // Foto/logo/fachada da empresa obrigatoria (Bruno 2026-12-30): trabalhador reconhece onde vai trabalhar e Gestora confere na aprovacao.
    const cleanCompanyPhoto = role === 'company' ? cleanStoreLogo(companyPhoto) : null;
    if (role === 'company' && !cleanCompanyPhoto) return sendErr(res, 422, 'Envie a foto da empresa: logotipo ou foto da fachada. Sem essa foto o cadastro não conclui.', { field: 'companyPhoto' });
    const docCtx = { name, cpf, cnh, cnpj };
    const documentVerification = {};
    const requiredDocs = professionalType === 'cleaner' ? [['background',backgroundCheck,'backgroundCheck']]
      : role === 'caregiver' ? [['certificate',certPhoto,'certPhoto'],['background',backgroundCheck,'backgroundCheck']]
      : ['courier','driver'].includes(role) ? [['cnh',cnhPhoto,'cnhPhoto'],['background',backgroundCheck,'backgroundCheck']]
      : ['pharmacy', 'company'].includes(role) ? [['cnpj',cnpjDocument,'cnpjDocument']]
      : [['identity',docPhoto,'docPhoto']];
    for (const [kind,dataUrl,field] of requiredDocs) {
      if (!dataUrl) return sendErr(res, 422, 'Envie o documento pedido: ' + DOCUMENT_LABELS[kind] + '.', { field });
      const check = await validateRegistrationDocument(kind, dataUrl, docCtx);
      if (!check.ok) return sendErr(res, check.status || 422, check.error, { field });
      documentVerification[kind] = check.meta;
    }
    if (!['pharmacy', 'company'].includes(role)) consumeLiveSelfie(selfieCheck);
    const parsedBackgroundCheck = ['caregiver','courier','driver'].includes(role) ? parseBackgroundCheck(backgroundCheck, backgroundCheckName) : null;
    if (parsedBackgroundCheck) parsedBackgroundCheck.verification = documentVerification.background;
    const salt = crypto.randomBytes(16).toString('hex');
    // Sem senha criada (cadastro pelo Google): guarda um segredo aleatório
    // que ninguém conhece — o acesso dela é só pelo Google. Se um dia
    // quiser senha, usa "Esqueci minha senha" e cria uma.
    const effectivePassword = password || crypto.randomBytes(32).toString('hex');
    const user = {
      id: nextId('u'), role, professionalType, name: String(name).trim().slice(0, 160), email: String(email).trim().slice(0, 160), phone: String(phone).trim().slice(0, 40), cpf: cpf || '', sex: role === 'caregiver' ? sex : null,
      passwordHash: hashPassword(effectivePassword, salt), salt,
      googleOnlyLogin: !!googleSignupRec && !password,
      photo: ['pharmacy', 'company'].includes(role) ? null : (photo || null),
      termsAcceptedAt: Date.now(), termsVersion: TERMS_VERSION,
      experienceYears: role === 'caregiver' ? (experienceYears ?? null) : null,
      certPhoto: role === 'caregiver' && professionalType !== 'cleaner' ? certPhoto : null,
      cnhPhoto: ['courier','driver'].includes(role) ? cnhPhoto : null,
      identityVerification: selfieCheck.meta,
      documentVerification,
      backgroundCheck: parsedBackgroundCheck,
      lastLocation: null,
      certReview: role === 'caregiver' ? 'approved' : null, // documentos obrigatórios enviados = entra automático, sem OK da Gestora
      renewalDeadline: null,
      documents: [],
      prime: { active: false, trialEndsAt: null, method: null },
      online: false,
      // De onde veio o cadastro (Bruno 2026-12-22): link com ?ref=/?utm_source=
      // ou site de origem, capturado no app. Sem isso, fica null (direto).
      origin: rawOrigin ? String(rawOrigin).replace(/[<>"']/g,'').trim().slice(0, 120) || null : null,
      createdAt: Date.now(), lastSeenAt: Date.now(),
      // Cuidador/motorista/motoqueiro: liberação imediata após cadastro e
      // documentos obrigatórios completos, sem OK da Gestora (Bruno 2026-12-15).
      // Só loja/farmácia e locador continuam aguardando a Gestora.
      approvalStatus: ['pharmacy', 'rental', 'company'].includes(role) ? 'pending' : 'approved',
      rentalName: role === 'rental' ? String(rentalName || '').trim().slice(0, 160) || null : null,
      rentalAreas: role === 'rental' ? String(rentalAreas || '').trim().slice(0, 300) : null,
      cnh: ['courier','driver'].includes(role) ? String(cnh).slice(0, 40) : null,
      vehicleTypes: ['courier','driver'].includes(role) ? vehicleTypes : [],
      plates: ['courier','driver'].includes(role) ? {
        moto: vehicleTypes.includes('moto') ? String(motoPlate || plate || '').toUpperCase().slice(0, 12) : null,
        car: vehicleTypes.includes('car') ? String(carPlate || plate || '').toUpperCase().slice(0, 12) : null,
      } : null,
      plate: ['courier','driver'].includes(role) ? String((vehicleTypes.includes('car') ? (carPlate || plate) : (motoPlate || plate)) || '').toUpperCase().slice(0, 12) : null,
      city: ['courier','driver','rental','worker'].includes(role) && city ? String(city).slice(0, 100) : null,
      vehicle: vehicleTypes.includes('car') ? String(vehicle).slice(0, 120) : null,
      motoPhoto: vehicleTypes.includes('moto') && validPhotoDataUrl(motoPhoto) ? motoPhoto : null,
      termsHistory: [{ version: TERMS_VERSION, at: Date.now(), role: professionalType || role }],
      cnpj: ['pharmacy', 'company'].includes(role) ? String(cnpj).slice(0, 30) : null,
      // Missoes Empresas 5x2 (Bruno 2026-12-30)
      companyName: role === 'company' ? String(companyName).trim().slice(0, 160) : null,
      companyType: role === 'company' ? companyType : null,
      companyAddress: role === 'company' ? cleanAddress(companyAddress) : null,
      responsible: role === 'company' ? String(responsible || name).trim().slice(0, 160) : null,
      workerProfession: role === 'worker' ? workerProfessions[0] : null,
      workerProfessions: role === 'worker' ? workerProfessions : [],
      workerPlaces: role === 'worker' ? workerPlaces : [],
      companyPhoto: role === 'company' ? cleanCompanyPhoto : null,
    };
    if (['family', 'rental'].includes(role)) user.documents.push({ type: 'rg-cnh', dataUrl: docPhoto, name: 'rg-ou-cnh.jpg', verification: documentVerification.identity, uploadedAt: Date.now() });
    if (['courier','driver'].includes(role)) user.documents.push({ type: 'cnh', dataUrl: cnhPhoto, name: 'cnh.jpg', verification: documentVerification.cnh, uploadedAt: Date.now() });
    if (['pharmacy', 'company'].includes(role)) user.documents.push({ type: 'cnpj', dataUrl: cnpjDocument, name: String(cnpjDocumentName || 'cnpj.pdf').slice(0,160), verification: documentVerification.cnpj, uploadedAt: Date.now() });
    if (role === 'worker') user.documents.push({ type: 'rg-cnh', dataUrl: docPhoto, name: 'rg-ou-cnh.jpg', verification: documentVerification.identity, uploadedAt: Date.now() });
    // Pergunta de segurança definida já no cadastro (Bruno 2026-12-22):
    // e-mail + pergunta + resposta, para ela refazer a senha sozinha.
    // A tela de cadastro pede os três; aqui, se vier um, exige o par válido.
    if (securityQuestion || securityAnswer) {
      if (normalizeSecurityAnswer(securityAnswer) === normalizeSecurityAnswer(password)) {
        return sendErr(res, 400, 'A resposta da pergunta de segurança não pode ser a mesma senha.');
      }
      const secErr = setSecurityQuestion(user, securityQuestion, securityAnswer);
      if (secErr) return sendErr(res, 400, secErr);
    }
    // Cadastro iniciado pelo Google: liga a conta ao Google pelo e-mail
    // confirmado. Documentos obrigatórios do papel já foram conferidos
    // acima — Google facilita login/senha, não pula documento/aprovação.
    if (googleSignupRec) {
      user.googleSub = googleSignupRec.sub || null;
      user.emailVerifiedAt = Date.now();
      delete googleAuthStore().exchanges[String(googleSignupCode)];
    }
    ensureUserExtras(user);
    // Recheck SINCRONO antes do push: dois cadastros simultaneos com o
    // mesmo e-mail/documento nao criam duas contas (houve await de OCR).
    if (findUserByEmail(email)) return sendErr(res, 409, 'e-mail já cadastrado');
    if (!['pharmacy', 'company'].includes(role) && documentHashInUse(selfieCheck.meta.sha256, null)) return sendErr(res, 409, 'Esta mesma foto já foi usada em outro cadastro. Tire uma foto nova do seu rosto agora.');
    if (role === 'family' && referralCode && db.settings.referral && db.settings.referral.enabled) {
      const referrer = db.users.find(x => x.role === 'family' && !x.deletedAt && ensureUserExtras(x).referralCode === String(referralCode).trim().toUpperCase());
      if (referrer) user.referredBy = referrer.id;
    }
    recordTermsAcceptance(user, req, googleSignupRec ? 'cadastro-google' : 'cadastro');
    ensureVerification(user);
    db.users.push(user);
    if (role === 'pharmacy') {
      const addr = await ensureAddressGeo(cleanAddress(pharmacyAddress));
      const ph = { id: nextId('pharm'), ownerUserId: user.id, name: String(pharmacyName).trim().slice(0, 160),
        storeType: ['farmacia','mercado','padaria','comida','loja'].includes(storeType) ? storeType : 'loja',
        logo: cleanStoreLogo(storeLogo) || null,
        cnpj: String(cnpj).slice(0, 30), email, phone, responsible: String(responsible || name).slice(0, 160),
        address: addr, status: 'pending', ownDelivery: ownDelivery !== false,
        motoDelivery: motoDelivery !== false, createdAt: Date.now() };
      db.pharmacies.push(ph);
      user.pharmacyId = ph.id;
    }
    if (['caregiver','courier','driver','pharmacy','rental','worker'].includes(role)) await ensureCaregiverSubaccount(user);
    notifyManagerRegistration(user, 'app');
    const token = newToken();
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 201, { token, user: sanitizeUser(user, true) });
  }

  if (method === 'GET' && pathname === '/api/auth/google/status') {
    return sendJson(res, 200, { enabled: googleLoginEnabled() });
  }

  if (method === 'GET' && pathname === '/api/auth/google/start') {
    if (!googleLoginEnabled()) return redirectTo(res, '/?google_erro=nao_configurado');
    const q = new URL(req.url, 'http://localhost').searchParams;
    const role = ['family','caregiver','cleaner','transport','pharmacy','rental','company','worker'].includes(q.get('role')) ? q.get('role') : 'family';
    const state = crypto.randomBytes(24).toString('hex');
    googleAuthStore().states[state] = { role, expiresAt: Date.now() + 15 * 60 * 1000 };
    await saveDb();
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID, redirect_uri: googleRedirectUri(req),
      response_type: 'code', scope: 'openid email profile', state,
      access_type: 'online', prompt: 'select_account',
    });
    return redirectTo(res, 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
  }

  if (method === 'GET' && pathname === '/api/auth/google/callback') {
    const q = new URL(req.url, 'http://localhost').searchParams;
    const stateRec = googleAuthStore().states[String(q.get('state') || '')];
    delete googleAuthStore().states[String(q.get('state') || '')];
    if (q.get('error')) return redirectTo(res, '/?google_erro=' + encodeURIComponent(q.get('error')));
    if (!googleLoginEnabled() || !stateRec || stateRec.expiresAt < Date.now() || !q.get('code')) {
      return redirectTo(res, '/?google_erro=sessao_expirada');
    }
    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: q.get('code'), client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET, redirect_uri: googleRedirectUri(req),
          grant_type: 'authorization_code' }).toString(),
      });
      const tokenData = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !tokenData.access_token) { console.error('google token erro', tokenRes.status, tokenData.error || ''); return redirectTo(res, '/?google_erro=token'); }
      const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: 'Bearer ' + tokenData.access_token },
      });
      const info = await infoRes.json().catch(() => ({}));
      const gEmail = String(info.email || '').trim().toLowerCase();
      if (!infoRes.ok || !gEmail || info.email_verified === false) return redirectTo(res, '/?google_erro=email_nao_verificado');
      const exchangeCode = crypto.randomBytes(24).toString('hex');
      const existing = findUserByEmail(gEmail);
      if (existing && !existing.disabledAt) {
        // Conta já existe: liga o Google a ela pelo e-mail e entra direto.
        existing.googleSub = String(info.sub || existing.googleSub || '');
        existing.emailVerifiedAt = existing.emailVerifiedAt || Date.now();
        existing.lastSeenAt = Date.now();
        const token = newToken();
        db.sessions.push({ token, userId: existing.id, createdAt: Date.now() });
        await saveDb();
        googleAuthStore().exchanges[exchangeCode] = { kind: 'login', token, userId: existing.id, expiresAt: Date.now() + 10 * 60 * 1000 };
        await saveDb();
        return redirectTo(res, '/?google_code=' + exchangeCode);
      }
      if (existing) return redirectTo(res, '/?google_erro=conta_desativada');
      // Ainda não tem conta: completa o cadastro do papel dela com os
      // documentos obrigatórios, nome/e-mail do Google já preenchidos.
      googleAuthStore().exchanges[exchangeCode] = { kind: 'signup', email: gEmail,
        name: String(info.name || '').slice(0, 160), sub: String(info.sub || ''),
        role: stateRec.role, expiresAt: Date.now() + 2 * 60 * 60 * 1000 };
      await saveDb();
      return redirectTo(res, '/?google_signup=' + exchangeCode);
    } catch (e) { return redirectTo(res, '/?google_erro=falhou'); }
  }

  if (method === 'POST' && pathname === '/api/auth/google/exchange') {
    const { code } = body || {};
    const rec = googleAuthStore().exchanges[String(code || '')];
    if (!rec || rec.expiresAt < Date.now()) return sendErr(res, 400, 'O acesso pelo Google venceu. Toque em "Entrar com Google" de novo.');
    if (rec.kind === 'login') {
      delete googleAuthStore().exchanges[String(code)]; await saveDb();
      const u = findUserById(rec.userId);
      if (!u) return sendErr(res, 400, 'Conta não encontrada. Entre com e-mail e senha.');
      return sendJson(res, 200, { kind: 'login', token: rec.token, user: sanitizeUser(u, true) });
    }
    // signup: devolve nome/e-mail/role para preencher o cadastro; o código
    // continua válido até o cadastro concluir (register consome).
    return sendJson(res, 200, { kind: 'signup', email: rec.email, name: rec.name, role: rec.role });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const { email, password } = body || {};
    if (authRateLimited(req, 'login:' + String(email || '').toLowerCase(), 20)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const u = findUserByEmail(email);
    if (!u || !password || !verifyPassword(password, u.salt, u.passwordHash)) {
      return sendErr(res, 401, 'e-mail ou senha inválidos');
    }
    if (u.disabledAt) return sendErr(res, 403, 'Sua conta foi desativada pela Gestora. Fale com a Prepara Téc.');
    if (u.role !== 'manager' && u.mustChangePassword && u.provisionalExpiresAt && Date.now() > u.provisionalExpiresAt) {
      return sendErr(res, 403, 'Sua senha provisória venceu. Toque em "Esqueci minha senha" para receber um código novo no seu celular e criar sua senha.');
    }
    // Provisórias antigas (definidas antes desta regra, ex.: 123456) e
    // cadastro manual que nunca trocou a senha: obriga trocar ao entrar.
    if (u.role !== 'manager' && !u.mustChangePassword && (isWeakPassword(password) || (u.createdManuallyByManager && !u.passwordChangedAt))) {
      u.mustChangePassword = true;
    }
    if (!String(u.passwordHash || '').startsWith('scrypt$')) u.passwordHash = hashPassword(password, u.salt);
    refreshCertStatus(u);
    u.lastSeenAt = Date.now();
    const token = newToken();
    db.sessions.push({ token, userId: u.id, createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 200, { token, user: sanitizeUser(u, true) });
  }

  if (method === 'POST' && pathname === '/api/auth/forgot') {
    const { email } = body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (authRateLimited(req, 'forgot:' + cleanEmail, 5)) return sendErr(res, 429, 'Muitas solicitações. Aguarde alguns minutos e tente de novo.');
    const u = findUserByEmail(cleanEmail);
    // Automático e sem custo (Bruno 2026-12-22): a pessoa resolve SOZINHA.
    // O código dispara de uma vez para o alerta do celular (push) e para o
    // e-mail dela (Resend gratuito, quando a chave estiver no Render); se
    // nenhum dos dois alcançar, ela ainda responde a pergunta de segurança
    // que definiu no cadastro e cria a senha nova na hora. Bruno não envia
    // nada — pendência manual só sobra para quem não tem nenhum dos três.
    // O código nunca volta na resposta de quem pediu.
    if (u && u.role !== 'manager' && !u.disabledAt) {
      const code = String(crypto.randomInt(100000, 1000000));
      db.resetCodes[cleanEmail] = { codeHash: crypto.createHash('sha256').update(cleanEmail + ':' + code).digest('hex'), expiresAt: Date.now() + 15 * 60 * 1000, attempts: 0 };
      notifyPersonInbox(u, '🔑 Recuperação de senha',
        'Foi pedido um código para redefinir sua senha do CuidaGo. O código vai como notificação neste celular e para o seu e-mail, e vale 15 minutos. Se não chegar, responda sua pergunta de segurança na tela "Esqueci minha senha" e crie a senha nova na hora. Se não foi você, ignore: sua senha continua a mesma.',
        'password_reset_notice');
      await saveDb();
      const push = await sendPushToUsers([u.id], {
        title: '🔑 Seu código do CuidaGo: ' + code,
        body: 'Toque aqui: abre o app com o código na tela, botão copiar e campo já preenchido para criar sua senha nova. Vale 15 minutos, uso único.',
        tag: 'reset-code-' + u.id, url: '/?codigo=' + code + '&email=' + encodeURIComponent(cleanEmail), kind: 'password_reset_code', requireInteraction: true,
      }, { urgency: 'high', ttl: 900 });
      const emailAuto = await sendEmailAutomatic(cleanEmail, 'Seu código do CuidaGo: ' + code,
        'Olá' + (u.name ? ', ' + String(u.name).split(/\s+/)[0] : '') + '!\n\nSeu código para criar uma senha nova no CuidaGo é: ' + code + '\n\nEle vale 15 minutos e só pode ser usado uma vez. Abra https://cuidagoapp.com.br, toque em "Esqueci minha senha", digite o código e crie sua senha nova.\n\nSe não foi você que pediu, ignore este e-mail: sua senha continua a mesma.\n\nPrepara Téc — CuidaGo');
      if (push.sent || emailAuto.sent || u.securityQuestion) {
        // Automático alcançou (alerta, e-mail ou pergunta de segurança):
        // nenhuma pendência manual para a Gestora/Bruno.
        resolvePasswordHelp(u, push.sent ? 'codigo_automatico' : (emailAuto.sent ? 'codigo_email' : 'pergunta_seguranca_disponivel'));
        await saveDb();
      } else {
        // Único caso manual: sem notificação ativa no celular dela. Vira
        // pendência na aba "Senhas pendentes" (só quem precisa), e tocar
        // no aviso abre direto nessa aba, na pessoa certa.
        u.passwordHelp = { status: 'pending', requestedAt: Date.now(), reason: 'sem_push' };
        if (!Array.isArray(db.managerNotifications)) db.managerNotifications = [];
        db.managerNotifications = db.managerNotifications.filter(n => !(n.kind === 'password_reset' && n.userId === u.id));
        db.managerNotifications.unshift({ id: nextId('mn'), kind: 'password_reset', userId: u.id,
          title: '🔑 Senha pendente: ' + (u.name || 'Pessoa cadastrada'),
          body: (u.name || 'Pessoa cadastrada') + ' (' + cleanEmail + ') pediu recuperação, mas o código automático não chegou no celular dela (sem notificação ativa). Toque para abrir Senhas pendentes e enviar a provisória para ela.',
          createdAt: Date.now(), readAt: null });
        db.managerNotifications = db.managerNotifications.slice(0, 200);
        const manager = db.users.find(x => x.role === 'manager' && !x.deletedAt);
        if (manager) sendPushToUsers([manager.id], { title: '🔑 Senha pendente no CuidaGo', body: (u.name || cleanEmail) + ' pediu recuperação e o código não chegou no celular dela. Toque para enviar a provisória.', tag: 'reset-' + u.id, url: '/?abrir=senhas:' + u.id, kind: 'password_reset', requireInteraction: true }, { urgency: 'high', ttl: 86400 });
        await saveDb();
      }
    }
    return sendJson(res, 200, { ok: true, message: 'Se este e-mail tiver conta, enviamos um código de 6 números para o alerta do seu celular e para o seu e-mail — vale 15 minutos. Digite o código abaixo e crie sua senha nova. Se não chegar, responda sua pergunta de segurança aqui embaixo e crie a senha nova na hora, sem depender de ninguém.' });
  }

  if (method === 'POST' && pathname === '/api/auth/reset') {
    const { email, code, newPassword } = body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (authRateLimited(req, 'reset:' + cleanEmail, 10)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const rec = db.resetCodes[cleanEmail];
    const codeHash = crypto.createHash('sha256').update(cleanEmail + ':' + String(code || '')).digest('hex');
    if (!rec || Date.now() > rec.expiresAt || (rec.attempts || 0) >= 5 || !timingSafeEqualText(codeHash, rec.codeHash || '')) {
      if (rec) { rec.attempts = (rec.attempts || 0) + 1; if (rec.attempts >= 5) delete db.resetCodes[cleanEmail]; await saveDb(); }
      return sendErr(res, 400, 'código inválido ou expirado');
    }
    const u = findUserByEmail(cleanEmail);
    if (!u || !newPassword || String(newPassword).length < 6) return sendErr(res, 400, 'A nova senha precisa ter pelo menos 6 caracteres.');
    if (u.role === 'manager') {
      return sendErr(res, 403, 'A senha da Gestora só pode ser recuperada na Área da Gestora, com o código secreto do Render.');
    }
    if (isWeakPassword(newPassword)) return sendErr(res, 400, 'Essa senha é fácil demais de adivinhar. Crie outra, com letras e números.');
    u.salt = crypto.randomBytes(16).toString('hex');
    u.passwordHash = hashPassword(newPassword, u.salt);
    u.passwordChangedAt = Date.now();
    clearProvisional(u);
    resolvePasswordHelp(u, 'codigo');
    db.sessions = db.sessions.filter(x => x.userId !== u.id);
    delete db.resetCodes[cleanEmail];
    await saveDb();
    return sendJson(res, 200, { ok: true });
  }

  // Pergunta de segurança (Bruno 2026-12-22): ela responde a pergunta que
  // definiu no cadastro/conta e cria a senha nova na hora — sem código,
  // sem notificação, sem e-mail e sem o Bruno enviar nada. Tentativas
  // limitadas com bloqueio temporário para não virar porta de invasão.
  if (method === 'POST' && pathname === '/api/auth/forgot-question') {
    const { email } = body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (authRateLimited(req, 'forgot-question:' + cleanEmail, 5)) return sendErr(res, 429, 'Muitas solicitações. Aguarde alguns minutos e tente de novo.');
    const u = findUserByEmail(cleanEmail);
    if (u && u.role !== 'manager' && !u.disabledAt && u.securityQuestion) {
      return sendJson(res, 200, { ok: true, hasQuestion: true, question: u.securityQuestion });
    }
    return sendJson(res, 200, { ok: true, hasQuestion: false });
  }

  if (method === 'POST' && pathname === '/api/auth/reset-by-question') {
    const { email, answer, newPassword } = body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (authRateLimited(req, 'reset-question:' + cleanEmail, 10)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const u = findUserByEmail(cleanEmail);
    if (!u || u.role === 'manager' || u.disabledAt || !u.securityQuestion) {
      return sendErr(res, 400, 'Esta conta ainda não tem pergunta de segurança. Use o código do alerta/e-mail ou fale com a Prepara Téc.');
    }
    if (u.securityLockedUntil && Date.now() < u.securityLockedUntil) {
      const mins = Math.max(1, Math.ceil((u.securityLockedUntil - Date.now()) / 60000));
      return sendErr(res, 429, 'Resposta bloqueada por tentativas erradas. Aguarde ' + mins + ' minuto(s) ou use o código do alerta/e-mail.');
    }
    if (!verifySecurityAnswer(u, answer)) {
      u.securityFailCount = (u.securityFailCount || 0) + 1;
      if (u.securityFailCount >= 5) { u.securityLockedUntil = Date.now() + 30 * 60 * 1000; u.securityFailCount = 0; }
      await saveDb();
      return sendErr(res, 400, 'Resposta não confere. Confira como você escreveu no cadastro e tente de novo.');
    }
    if (!newPassword || String(newPassword).length < 6) return sendErr(res, 400, 'A nova senha precisa ter pelo menos 6 caracteres.');
    if (isWeakPassword(newPassword)) return sendErr(res, 400, 'Essa senha é fácil demais de adivinhar. Crie outra, com letras e números.');
    u.securityFailCount = 0; u.securityLockedUntil = null;
    u.salt = crypto.randomBytes(16).toString('hex');
    u.passwordHash = hashPassword(newPassword, u.salt);
    u.passwordChangedAt = Date.now();
    clearProvisional(u);
    resolvePasswordHelp(u, 'pergunta_seguranca');
    db.sessions = db.sessions.filter(x => x.userId !== u.id);
    delete db.resetCodes[cleanEmail];
    notifyPersonInbox(u, '🔑 Senha redefinida',
      'Sua senha do CuidaGo foi redefinida agora respondendo sua pergunta de segurança. Se não foi você, fale com a Prepara Téc imediatamente.',
      'password_changed_notice');
    await saveDb();
    return sendJson(res, 200, { ok: true });
  }

  // Definir/trocar a pergunta de segurança logado(a), na Conta. Quem já
  // tem conta e ainda não definiu é convidado no app, sem travar o uso.
  if (method === 'POST' && pathname === '/api/me/security-question') {
    const u = needAuth(); if (!u) return;
    if (u.role === 'manager') return sendErr(res, 403, 'A Gestora não usa pergunta de segurança.');
    const { question, answer, currentPassword } = body || {};
    if (!currentPassword || !verifyPassword(currentPassword, u.salt, u.passwordHash)) {
      return sendErr(res, 401, 'Digite sua senha atual para salvar a pergunta de segurança.');
    }
    if (normalizeSecurityAnswer(answer) === normalizeSecurityAnswer(currentPassword)) {
      return sendErr(res, 400, 'A resposta não pode ser a mesma senha.');
    }
    const secErr = setSecurityQuestion(u, question, answer);
    if (secErr) return sendErr(res, 400, secErr);
    await saveDb();
    return sendJson(res, 200, { ok: true, user: sanitizeUser(u, true) });
  }

  // Troca de senha logado(a): obrigatória após provisória, disponível
  // também para quem quer trocar por conta própria.
  if (method === 'POST' && pathname === '/api/auth/change-password') {
    const u = needAuth(); if (!u) return;
    if (u.role === 'manager') return sendErr(res, 403, 'A senha da Gestora é trocada na Área da Gestora.');
    const { currentPassword, newPassword } = body || {};
    if (!currentPassword || !verifyPassword(currentPassword, u.salt, u.passwordHash)) {
      return sendErr(res, 401, 'A senha atual/provisória não confere. Confira e tente de novo.');
    }
    if (!newPassword || String(newPassword).length < 6) return sendErr(res, 400, 'A nova senha precisa ter pelo menos 6 caracteres.');
    if (String(newPassword) === String(currentPassword)) return sendErr(res, 400, 'A nova senha precisa ser diferente da provisória.');
    if (isWeakPassword(newPassword)) return sendErr(res, 400, 'Essa senha é fácil demais de adivinhar. Crie outra, com letras e números.');
    u.salt = crypto.randomBytes(16).toString('hex');
    u.passwordHash = hashPassword(newPassword, u.salt);
    u.passwordChangedAt = Date.now();
    clearProvisional(u);
    resolvePasswordHelp(u, 'troca_obrigatoria');
    const myToken = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
    db.sessions = db.sessions.filter(x => x.userId !== u.id || x.token === myToken);
    notifyPersonInbox(u, '🔑 Senha trocada',
      'Sua senha do CuidaGo foi trocada agora. Se não foi você, fale com a Prepara Téc imediatamente.',
      'password_changed_notice');
    await saveDb();
    return sendJson(res, 200, { ok: true, user: sanitizeUser(u, true) });
  }

  if (method === 'GET' && pathname === '/api/terms') {
    const q = new URL(req.url, 'http://localhost').searchParams.get('role');
    return sendJson(res, 200, termsForRole(q || 'family'));
  }
  // ---- Webhook Asaas (confirmação de pagamento) ----------------------------
  if (method === 'POST' && pathname === '/api/webhooks/asaas') {
    if (!pagamentoReal()) return sendJson(res, 200, { ok: true, ignored: 'pagamento-real-nao-configurado' });
    if (ASAAS_WEBHOOK_TOKEN && !timingSafeEqualText(req.headers['asaas-access-token'] || '', ASAAS_WEBHOOK_TOKEN)) {
      return sendErr(res, 401, 'webhook não autorizado');
    }
    const event = body && body.event;
    let pay = body && body.payment;
    // Nunca confiar só no corpo do webhook: com pagamento real, reconsulta
    // a cobrança no Asaas e usa a resposta oficial para liberar pedido.
    if (pagamentoReal() && !(event && event.startsWith('RECEIVABLE_ANTICIPATION_'))) {
      if (!pay || !pay.id) return sendJson(res, 200, { ok: true, ignored: 'sem-id-da-cobranca' });
      try { pay = await asaasRequest('GET', '/payments/' + encodeURIComponent(pay.id)); }
      catch (e) { return sendJson(res, 200, { ok: true, ignored: 'cobranca-nao-confirmada-no-asaas' }); }
    }
    if (pagamentoReal() && event && event.startsWith('RECEIVABLE_ANTICIPATION_')) {
      const antId = body.anticipation && body.anticipation.id;
      if (!antId) return sendJson(res, 200, { ok: true, ignored: 'antecipacao-sem-token' });
      try { body.anticipation = await asaasRequest('GET', '/anticipations/' + encodeURIComponent(antId)); }
      catch (e) { return sendJson(res, 200, { ok: true, ignored: 'antecipacao-nao-confirmada-no-asaas' }); }
    }
    if (event && event.startsWith('RECEIVABLE_ANTICIPATION_')) {
      const ant = body.anticipation || {};
      const antStatus = String(ant.status || '').toUpperCase();
      const antEvent = antStatus === 'CREDITED' ? 'RECEIVABLE_ANTICIPATION_CREDITED'
        : antStatus === 'DENIED' ? 'RECEIVABLE_ANTICIPATION_DENIED'
        : ['CANCELLED','CANCELED'].includes(antStatus) ? 'RECEIVABLE_ANTICIPATION_CANCELLED'
        : (ASAAS_WEBHOOK_TOKEN ? event : null);
      if (!antEvent) return sendJson(res, 200, { ok: true, ignored: 'antecipacao-sem-status-oficial' });
      const chargeId = ant.payment || (pay && pay.id) || null;
      const all = [...db.orders, ...(db.shopOrders || []), ...(db.deliveryOrders || []), ...(db.rentalOrders || []), ...(db.missions || [])];
      for (const o of all) {
        if (o.payment && chargeId && o.payment.chargeId === chargeId) {
          o.payment.anticipation = { ...(o.payment.anticipation || {}),
            status: antEvent === 'RECEIVABLE_ANTICIPATION_CREDITED' ? 'credited'
              : antEvent === 'RECEIVABLE_ANTICIPATION_DENIED' ? 'denied' : 'cancelled',
            id: ant.id || (o.payment.anticipation && o.payment.anticipation.id) || null,
            fee: anticipationFeeOf(ant, o.payment.amount) != null ? anticipationFeeOf(ant, o.payment.amount) : (o.payment.anticipation && o.payment.anticipation.fee) || null,
            feePayer: (o.payment.installments > 1 && o.payment.installmentInterest > 0) ? 'cliente (juros do parcelamento)' : 'gestora',
            creditedAt: antEvent === 'RECEIVABLE_ANTICIPATION_CREDITED' ? Date.now() : (o.payment.anticipation && o.payment.anticipation.creditedAt) || null,
            error: antEvent === 'RECEIVABLE_ANTICIPATION_CREDITED' ? null : 'Antecipação Asaas ' + (antEvent === 'RECEIVABLE_ANTICIPATION_DENIED' ? 'negada na análise' : 'cancelada') + ' — cartão libera no prazo normal (até 32 dias) ou Gestora adianta do caixa.' };
        }
      }
      for (const t of (db.tips || [])) {
        if (chargeId && t.chargeId === chargeId) {
          t.anticipation = { ...(t.anticipation || {}),
            status: antEvent === 'RECEIVABLE_ANTICIPATION_CREDITED' ? 'credited' : antEvent === 'RECEIVABLE_ANTICIPATION_DENIED' ? 'denied' : 'cancelled',
            feePayer: (t.installments > 1 && t.installmentInterest > 0) ? 'cliente (juros do parcelamento)' : 'gestora', creditedAt: antEvent === 'RECEIVABLE_ANTICIPATION_CREDITED' ? Date.now() : null,
            error: antEvent === 'RECEIVABLE_ANTICIPATION_CREDITED' ? null : 'Antecipação Asaas negada/cancelada.' };
        }
      }
      await retryPendingCardPayouts();
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }
    const shopOrder = pay && ((db.shopOrders || []).find(o => o.payment && o.payment.chargeId === pay.id)
      || (pay.externalReference && String(pay.externalReference).startsWith('shop:')
        ? (db.shopOrders || []).find(o => o.id === String(pay.externalReference).slice(5)) : null));
    if (shopOrder) {
      const foreignCharge = shopOrder.payment && shopOrder.payment.chargeId && pay.id !== shopOrder.payment.chargeId && pay.id !== shopOrder.payment.paidChargeId;
      if (foreignCharge && ['REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(pay.status)) { await saveDb(); return sendJson(res, 200, { ok: true, ignored: 'cobranca antiga estornada' }); }
      const state = shopOrder.payment ? syncAsaasPayment(shopOrder.payment, pay, event, !!ASAAS_WEBHOOK_TOKEN) : null;
      if (state === 'confirmed') {
        if (shopOrder.payment.status === 'paid' && shopOrder.payment.paidChargeId && pay.id !== shopOrder.payment.paidChargeId) {
          if (creditDuplicateCharge(shopOrder, shopOrder.userId, pay)) deliveryNotify(shopOrder, [shopOrder.userId, ...managerIds()], '💳 Pagamento duplicado da lojinha confirmado: o valor extra virou crédito no app.', '💳 Pagamento duplicado virou crédito');
        } else { shopOrder.payment.paidChargeId = shopOrder.payment.paidChargeId || pay.id; markShopOrderPaid(shopOrder, 'webhook'); }
      }
      else if (state === 'declined') { shopOrder.paymentExpiresAt = Math.max(shopOrder.paymentExpiresAt || 0, Date.now() + 30 * 60000); notifyCardDeclined([shopOrder.userId], shopOrder); }
      else if (state === 'risk_analysis') shopOrder.paymentExpiresAt = Math.max(shopOrder.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }
    const deliveryOrder = pay && ((db.deliveryOrders || []).find(o => o.payment && o.payment.chargeId === pay.id)
      || (pay.externalReference && String(pay.externalReference).startsWith('delivery:')
        ? (db.deliveryOrders || []).find(o => o.id === String(pay.externalReference).slice(9)) : null));
    const extraOrder = pay && (db.deliveryOrders || []).find(o => allDeliveryExtras(o).some(e => e.chargeId === pay.id));
    if (extraOrder) {
      const extra = allDeliveryExtras(extraOrder).find(e => e.chargeId === pay.id);
      const state = syncAsaasPayment(extra, pay, event, !!ASAAS_WEBHOOK_TOKEN);
      if (state === 'confirmed') applyDeliveryExtra(extraOrder, extra);
      else if (state === 'declined') notifyCardDeclined([extraOrder.familyId], extraOrder);
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }
    if (deliveryOrder) {
      const foreignCharge = deliveryOrder.payment && deliveryOrder.payment.chargeId && pay.id !== deliveryOrder.payment.chargeId && pay.id !== deliveryOrder.payment.paidChargeId;
      if (foreignCharge && ['REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(pay.status)) { await saveDb(); return sendJson(res, 200, { ok: true, ignored: 'cobranca antiga estornada' }); }
      const state = deliveryOrder.payment ? syncAsaasPayment(deliveryOrder.payment, pay, event, !!ASAAS_WEBHOOK_TOKEN) : null;
      if (state === 'confirmed') {
        if (deliveryOrder.payment.status === 'paid' && deliveryOrder.payment.paidChargeId && pay.id !== deliveryOrder.payment.paidChargeId) {
          if (creditDuplicateCharge(deliveryOrder, deliveryOrder.familyId, pay)) deliveryNotify(deliveryOrder, [deliveryOrder.familyId, ...managerIds()], '💳 Pagamento duplicado confirmado: o valor extra virou crédito no app.', '💳 Pagamento duplicado virou crédito');
        } else { deliveryOrder.payment.paidChargeId = deliveryOrder.payment.paidChargeId || pay.id; markDeliveryOrderPaid(deliveryOrder, 'webhook'); }
      }
      else if (state === 'declined') { deliveryOrder.paymentExpiresAt = Math.max(deliveryOrder.paymentExpiresAt || 0, Date.now() + 30 * 60000); notifyCardDeclined([deliveryOrder.familyId], deliveryOrder); }
      else if (state === 'risk_analysis') deliveryOrder.paymentExpiresAt = Math.max(deliveryOrder.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }
    const rentalOrder = pay && ((db.rentalOrders || []).find(o => o.payment && o.payment.chargeId === pay.id)
      || (pay.externalReference && String(pay.externalReference).startsWith('rental:')
        ? (db.rentalOrders || []).find(o => o.id === String(pay.externalReference).slice(7)) : null));
    if (rentalOrder) {
      const foreignCharge = rentalOrder.payment && rentalOrder.payment.chargeId && pay.id !== rentalOrder.payment.chargeId && pay.id !== rentalOrder.payment.paidChargeId;
      if (foreignCharge && ['REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(pay.status)) { await saveDb(); return sendJson(res, 200, { ok: true, ignored: 'cobranca antiga estornada' }); }
      const state = rentalOrder.payment ? syncAsaasPayment(rentalOrder.payment, pay, event, !!ASAAS_WEBHOOK_TOKEN) : null;
      if (state === 'confirmed') {
        if (rentalOrder.payment.status === 'paid' && rentalOrder.payment.paidChargeId && pay.id !== rentalOrder.payment.paidChargeId) {
          if (creditDuplicateCharge(rentalOrder, rentalOrder.familyId, pay)) rentalNotify(rentalOrder, [rentalOrder.familyId, ...managerIds()], '💳 Pagamento duplicado da locação confirmado: o valor extra virou crédito no app.', '💳 Pagamento duplicado virou crédito');
        } else { rentalOrder.payment.paidChargeId = rentalOrder.payment.paidChargeId || pay.id; markRentalOrderPaid(rentalOrder, 'webhook'); }
      }
      else if (state === 'declined') { rentalOrder.paymentExpiresAt = Math.max(rentalOrder.paymentExpiresAt || 0, Date.now() + 30 * 60000); notifyCardDeclined([rentalOrder.familyId], rentalOrder); }
      else if (state === 'risk_analysis') rentalOrder.paymentExpiresAt = Math.max(rentalOrder.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }
    const mission = pay && ((db.missions || []).find(o => o.payment && o.payment.chargeId === pay.id)
      || (pay.externalReference && String(pay.externalReference).startsWith('mission:')
        ? (db.missions || []).find(o => o.id === String(pay.externalReference).slice(8)) : null));
    if (mission) {
      const foreignCharge = mission.payment && mission.payment.chargeId && pay.id !== mission.payment.chargeId && pay.id !== mission.payment.paidChargeId;
      if (foreignCharge && ['REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(pay.status)) { await saveDb(); return sendJson(res, 200, { ok: true, ignored: 'cobranca antiga estornada' }); }
      const state = mission.payment ? syncAsaasPayment(mission.payment, pay, event, !!ASAAS_WEBHOOK_TOKEN) : null;
      if (state === 'confirmed') {
        if (mission.payment.status === 'paid' && mission.payment.paidChargeId && pay.id !== mission.payment.paidChargeId) {
          mission.total = mission.amount;
          if (creditDuplicateCharge(mission, mission.companyId, pay)) missionNotify(mission, [mission.companyId, ...managerIds()], '💳 Pagamento duplicado da missão confirmado: o valor extra virou crédito no app da empresa.', '💳 Pagamento duplicado virou crédito');
        } else { mission.payment.paidChargeId = mission.payment.paidChargeId || pay.id; markMissionPaid(mission, 'webhook'); }
      }
      else if (state === 'refunded') {
        mission.paymentRefundedAt = Date.now();
        if (['open','accepted','awaiting_confirmation'].includes(mission.status)) mission.status = 'cancelled';
        mission.history = mission.history || [];
        mission.history.push({ status: mission.status, at: Date.now(), note: 'Pagamento estornado/chargeback no Asaas. Missão interrompida e repasse bloqueado.' });
        missionNotify(mission, [mission.companyId, mission.workerId, ...managerIds()],
          '⚠️ O pagamento desta missão foi estornado/contestado no Asaas. A missão foi interrompida. Fale com a Prepara Téc.',
          '⚠️ Pagamento estornado/chargeback');
      }
      else if (state === 'declined') { mission.paymentExpiresAt = Math.max(mission.paymentExpiresAt || 0, Date.now() + 30 * 60000); notifyCardDeclined([mission.companyId], mission); }
      else if (state === 'risk_analysis') mission.paymentExpiresAt = Math.max(mission.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }
    const tip = pay && ((db.tips || []).find(t => t.chargeId === pay.id)
      || (pay.externalReference && String(pay.externalReference).startsWith('tip:')
        ? (db.tips || []).find(t => t.id === String(pay.externalReference).slice(4)) : null));
    if (tip) {
      const state = syncAsaasPayment(tip, pay, event, !!ASAAS_WEBHOOK_TOKEN);
      if (state === 'confirmed') {
        if (tip.status === 'paid' && tip.paidChargeId && pay.id !== tip.paidChargeId) {
          creditDuplicateCharge(tip, tip.familyId, pay, 'Gorjeta duplicada devolvida como crédito');
        } else {
          tip.status = 'paid'; tip.paidAt = Date.now(); tip.paidChargeId = tip.paidChargeId || pay.id;
          await creditTipIfPaid(tip);
        }
      } else if (state === 'declined') notifyCardDeclined([tip.familyId], { id: tip.orderId });
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }
    const primeUser = pay && (db.users.find(x => x.prime && x.prime.payment && (x.prime.payment.chargeId === pay.id || (x.prime.payment.previousChargeIds || []).includes(pay.id)))
      || (pay.externalReference && String(pay.externalReference).startsWith('prime:')
        ? db.users.find(x => x.id === String(pay.externalReference).slice(6)) : null));
    if (primeUser && primeUser.prime && primeUser.prime.payment) {
      const state = primeUser.prime.payment.chargeId === pay.id
        ? syncAsaasPayment(primeUser.prime.payment, pay, event, !!ASAAS_WEBHOOK_TOKEN)
        : (['CONFIRMED','RECEIVED','RECEIVED_IN_CASH'].includes(pay.status) ? 'confirmed' : 'pending');
      if (state === 'confirmed') activatePrimePaid(primeUser, pay.id);
      else if (state === 'refunded') { primeUser.prime.paidUntil = Math.min(primeUser.prime.paidUntil || Date.now(), Date.now()); primeUser.prime.active = primeIsActive(primeUser); }
      await saveDb();
      return sendJson(res, 200, { ok: true });
    }

    if (pay && (pay.paymentLink || pay.pixQrCodeId) && upsertContribuicaoPaga(pay)) {
      await saveDb();
      return sendJson(res, 200, { ok: true, contribuicao: true });
    }
    const order = pay && (db.orders.find(o => o.payment && o.payment.chargeId === pay.id)
      || (pay.externalReference ? findOrder(pay.externalReference) : null));
    if (order) {
      const foreignCharge = order.payment && order.payment.chargeId && pay.id !== order.payment.chargeId && pay.id !== order.payment.paidChargeId;
      if (foreignCharge && ['REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(pay.status)) { await saveDb(); return sendJson(res, 200, { ok: true, ignored: 'cobranca antiga estornada' }); }
      const state = order.payment ? syncAsaasPayment(order.payment, pay, event, !!ASAAS_WEBHOOK_TOKEN) : null;
      if (state === 'confirmed') {
        if (order.payment.status === 'paid' && order.payment.paidChargeId && pay.id !== order.payment.paidChargeId) {
          if (creditDuplicateCharge(order, order.familyId, pay)) {
            db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId, fromUserId: 'manager', fromRole: 'manager', kind: 'duplicate_credit',
              text: '💳 Pagamento duplicado confirmado neste plantão: o valor extra virou crédito no app para o próximo pedido.', createdAt: Date.now() });
            sendPushToUsers([order.familyId, ...managerIds()], { title: '💳 Pagamento duplicado virou crédito', body: 'O valor pago a mais neste plantão virou crédito no app.', tag: 'dup-credit-' + order.id, url: '/', kind: 'duplicate_credit', orderId: order.id }, { urgency: 'high', ttl: 86400 });
          }
          await saveDb();
          return sendJson(res, 200, { ok: true });
        }
        order.payment.paidChargeId = order.payment.paidChargeId || pay.id;
        const dispatch = markOrderPaid(order, 'webhook');
        await saveDb();
        if (dispatch) pushNewOrder(order);
        return sendJson(res, 200, { ok: true });
      }
      if (state === 'refunded') {
        order.paymentRefundedAt = Date.now();
        if (['pending','accepted','arrived'].includes(order.status)) order.status = 'cancelled';
        order.history = order.history || [];
        order.history.push({ status: order.status, at: Date.now(), note: 'Pagamento estornado/chargeback no Asaas. Plantão interrompido e repasse bloqueado.' });
        db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId, fromUserId: 'manager', fromRole: 'manager', kind: 'system',
          text: '⚠️ O pagamento deste plantão foi estornado/contestado no Asaas. O chamado foi interrompido. Fale com a Prepara Téc.', createdAt: Date.now() });
        if (order.caregiverId) db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.caregiverId, fromUserId: 'manager', fromRole: 'manager', kind: 'system',
          text: '⚠️ O pagamento deste plantão foi estornado/contestado. Não inicie/continue sem falar com a Gestora.', createdAt: Date.now() });
        sendPushToUsers([...managerIds(), order.familyId, order.caregiverId].filter(Boolean), { title: '⚠️ Pagamento estornado/chargeback', body: 'Um plantão CuidaGo teve pagamento estornado/contestado e foi interrompido.', tag: 'chargeback-' + order.id, url: '/', kind: 'chargeback', orderId: order.id }, { urgency: 'high', ttl: 86400 });
      } else if (state === 'declined') {
        order.paymentExpiresAt = Math.max(order.paymentExpiresAt || 0, Date.now() + 30 * 60000);
        db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: 'manager', fromRole: 'manager', kind: 'system',
          text: '❌ Cartão negado. O chamado NÃO foi liberado. Tente outro cartão ou pague no Pix no pedido.', createdAt: Date.now() });
        notifyCardDeclined([order.familyId], order);
      } else if (state === 'risk_analysis') {
        order.paymentExpiresAt = Math.max(order.paymentExpiresAt || 0, Date.now() + 2 * 3600000);
      }
      await saveDb();
    }
    return sendJson(res, 200, { ok: true });
  }
  // ---- Manager setup/login -------------------------------------------------
  if (method === 'GET' && pathname === '/api/manager/status') {
    const manager = db.users.find(u => u.role === 'manager');
    return sendJson(res, 200, { setupNeeded: !manager, managerEmailHint: manager ? maskEmailHint(manager.email) : null, managerRecoveryConfigured: managerRecoveryConfigured() });
  }
  if (method === 'POST' && pathname === '/api/manager/setup') {
    if (authRateLimited(req, 'manager-setup', 5)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    if (db.users.some(u => u.role === 'manager')) return sendErr(res, 409, 'gestora já configurada');
    const { email, password, name } = body || {};
    if (!email || !password) return sendErr(res, 400, 'e-mail e senha são obrigatórios');
    if (String(password).length < 6) return sendErr(res, 400, 'A senha precisa ter pelo menos 6 caracteres.');
    if (findUserByEmail(email)) return sendErr(res, 409, 'e-mail já cadastrado');
    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: nextId('u'), role: 'manager', name: name || 'Gestora', email, phone: '',
      cpf: '', passwordHash: hashPassword(password, salt), salt, photo: null,
      experienceYears: null, certPhoto: null, backgroundCheck: null, lastLocation: null, certReview: null, renewalDeadline: null,
      documents: [], prime: { active: false, trialEndsAt: null, method: null },
      online: false, createdAt: Date.now(),
    };
    db.users.push(user);
    const token = newToken();
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 201, { token, user: sanitizeUser(user) });
  }

  if (method === 'POST' && pathname === '/api/manager/recover-password') {
    const manager = db.users.find(u => u.role === 'manager');
    if (!manager) return sendErr(res, 409, 'a Gestora ainda não foi criada');
    if (!managerRecoveryConfigured()) {
      return sendErr(res, 503, 'Recuperação ainda não ativada: no Render, serviço cuidago → Environment → Add variable → NAME MANAGER_RECOVERY_SECRET e VALUE um código secreto inventado por você, com pelo menos 12 caracteres. Salve, espere o app reiniciar e volte aqui.');
    }
    const { email, recoverySecret, newPassword } = body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !recoverySecret || !newPassword) {
      return sendErr(res, 400, 'preencha o e-mail da Gestora, o código secreto do Render e a nova senha');
    }
    if (String(newPassword).length < 8) {
      return sendErr(res, 400, 'a nova senha da Gestora precisa ter pelo menos 8 caracteres');
    }
    const attemptKey = managerRecoveryAttemptKey(req, cleanEmail);
    const lockedMs = managerRecoveryLockedMs(attemptKey);
    if (lockedMs > 0) {
      return sendErr(res, 429, 'Muitas tentativas. Aguarde ' + Math.ceil(lockedMs / 60000) + ' minuto(s) e tente de novo.');
    }
    const emailOk = timingSafeEqualText(cleanEmail, String(manager.email || '').trim().toLowerCase());
    const secretOk = timingSafeEqualText(String(recoverySecret), MANAGER_RECOVERY_SECRET);
    if (!emailOk || !secretOk) {
      noteManagerRecoveryFailure(attemptKey);
      return sendErr(res, 401, 'e-mail da Gestora ou código secreto inválido');
    }
    if (recoverySecretWasUsed(String(recoverySecret))) {
      return sendErr(res, 409, 'Este código secreto já foi usado. No Render, troque o VALUE de MANAGER_RECOVERY_SECRET por um código novo, salve e tente outra vez.');
    }

    // Só troca a senha: conta, pedidos, pessoas, preços e carteiras ficam intactos.
    const before = {
      salt: manager.salt,
      passwordHash: manager.passwordHash,
      passwordChangedAt: manager.passwordChangedAt,
      sessions: db.sessions,
      resetCodes: db.resetCodes,
      managerRecoveryUsed: db.managerRecoveryUsed,
    };
    try {
      manager.salt = crypto.randomBytes(16).toString('hex');
      manager.passwordHash = hashPassword(String(newPassword), manager.salt);
      manager.passwordChangedAt = Date.now();
      db.sessions = db.sessions.filter(x => x.userId !== manager.id);
      db.resetCodes = { ...(db.resetCodes || {}) };
      delete db.resetCodes[cleanEmail];
      db.managerRecoveryUsed = [...(db.managerRecoveryUsed || []), recoverySecretFingerprint(String(recoverySecret))];
      await saveDb();
    } catch (e) {
      manager.salt = before.salt;
      manager.passwordHash = before.passwordHash;
      manager.passwordChangedAt = before.passwordChangedAt;
      db.sessions = before.sessions;
      db.resetCodes = before.resetCodes;
      db.managerRecoveryUsed = before.managerRecoveryUsed;
      throw e;
    }
    managerRecoveryAttempts.delete(attemptKey);
    return sendJson(res, 200, { ok: true, message: 'Senha da Gestora redefinida. Entre com a nova senha.' });
  }

  if (method === 'POST' && pathname === '/api/manager/login') {
    const { email, password } = body || {};
    if (authRateLimited(req, 'manager-login:' + String(email || '').toLowerCase(), 10)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const u = findUserByEmail(email);
    if (!u || u.role !== 'manager' || !password || !verifyPassword(password, u.salt, u.passwordHash)) {
      return sendErr(res, 401, 'e-mail ou senha inválidos');
    }
    const token = newToken();
    db.sessions.push({ token, userId: u.id, createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 200, { token, user: sanitizeUser(u) });
  }



  // ---- Disparo Comércios (entrada direta, sem login — Bruno 2026-12-31) --
  // Fila de chamar comércios no WhatsApp/Telegram dentro do CuidaGo:
  // contatos, campanhas (Missões/Delivery), mensagens e marcações ficam
  // no servidor — qualquer telefone que abrir o link vê o mesmo estado.
  if (pathname.startsWith('/api/disparo-comercios')) {
    if (!db.disparoComercios || !Array.isArray(db.disparoComercios.contacts)) {
      db.disparoComercios = loadDisparoComerciosSeed(); db.disparoComerciosImportV1 = true;
    }
    const dc = db.disparoComercios;
    if (!Array.isArray(dc.deletedPhones)) dc.deletedPhones = [];
    ensureDisparoRotation(dc);
    const dcState = () => {
      const contacts = dc.contacts.filter(c => !c.deletedAt);
      return { ok: true, version: dc.version || '', message: dc.message || '', deliveryMessage: dc.deliveryMessage || '', rotation: disparoRotationState(dc),
        contacts, counts: { total: contacts.length,
          missoesSent: contacts.filter(c => c.sentAt).length,
          deliveryTotal: contacts.filter(c => ['Supermercados','Farmácias','Padarias'].includes(c.type)).length,
          deliverySent: contacts.filter(c => c.deliverySentAt).length,
          telegramConfirmed: contacts.filter(c => c.telegramStatus === 'confirmed').length } };
    };
    if (method === 'GET' && pathname === '/api/disparo-comercios') return sendJson(res, 200, dcState());
    if (method === 'POST' && pathname === '/api/disparo-comercios/sent') {
      const c = dc.contacts.find(x => x.id === Number(body && body.id) && !x.deletedAt);
      if (!c) return sendErr(res, 404, 'Contato não encontrado.');
      const campaign = body.campaign === 'delivery' ? 'delivery' : 'missoes';
      const field = campaign === 'delivery' ? 'deliverySentAt' : 'sentAt';
      const wasSent = !!c[field];
      const nowSent = !!body.sent;
      let rotated = false;
      if (nowSent && !wasSent) {
        const rot = dc.rotation[campaign];
        rot.confirmedTotal += 1; rot.inBlock += 1;
        if (rot.inBlock >= 10) {
          rot.inBlock = 0;
          rot.variantIndex = (rot.variantIndex + 1) % dc.messageVariants[campaign].length;
          rotated = true;
        }
      } else if (!nowSent && wasSent) {
        const rot = dc.rotation[campaign];
        if (rot.confirmedTotal > 0) {
          rot.confirmedTotal -= 1;
          if (rot.inBlock > 0) rot.inBlock -= 1;
          else { rot.inBlock = 9; rot.variantIndex = (rot.variantIndex - 1 + dc.messageVariants[campaign].length) % dc.messageVariants[campaign].length; }
        }
      }
      c[field] = nowSent ? (wasSent ? c[field] : new Date().toISOString()) : null;
      ensureDisparoRotation(dc);
      await saveDb();
      return sendJson(res, 200, { ok: true, contact: c, counts: dcState().counts, rotated,
        message: dc.message, deliveryMessage: dc.deliveryMessage, rotation: disparoRotationState(dc) });
    }
    if (method === 'POST' && pathname === '/api/disparo-comercios/telegram') {
      const c = dc.contacts.find(x => x.id === Number(body && body.id) && !x.deletedAt);
      if (!c) return sendErr(res, 404, 'Contato não encontrado.');
      if (!['unknown','confirmed','not_found'].includes(body.status)) return sendErr(res, 400, 'Situação do Telegram inválida.');
      c.telegramStatus = body.status;
      c.telegramCheckedAt = body.status === 'unknown' ? null : new Date().toISOString();
      await saveDb();
      return sendJson(res, 200, { ok: true, contact: c, counts: dcState().counts });
    }
    if (method === 'POST' && pathname === '/api/disparo-comercios/message') {
      const text = String((body && body.message) || '').trim().slice(0, 2000);
      if (!text) return sendErr(res, 400, 'Mensagem vazia.');
      const campaign = body.campaign === 'delivery' ? 'delivery' : 'missoes';
      dc.messageVariants[campaign][dc.rotation[campaign].variantIndex] = text;
      ensureDisparoRotation(dc);
      await saveDb();
      return sendJson(res, 200, { ok: true, message: dc.message, deliveryMessage: dc.deliveryMessage, rotation: disparoRotationState(dc) });
    }
    if (method === 'POST' && pathname === '/api/disparo-comercios/delete') {
      const c = dc.contacts.find(x => x.id === Number(body && body.id) && !x.deletedAt);
      if (!c) return sendErr(res, 404, 'Contato não encontrado.');
      c.deletedAt = new Date().toISOString();
      const phone = String(c.phone || '').replace(/\D/g, '');
      if (phone && !dc.deletedPhones.includes(phone)) dc.deletedPhones.push(phone);
      await saveDb();
      return sendJson(res, 200, { ok: true, counts: dcState().counts });
    }
    return sendErr(res, 404, 'Rota do disparo não encontrada.');
  }

  if (method === 'POST' && pathname === '/api/card-payments') {
    const u = needAuth(); if (!u) return;
    const lockKey = 'card:' + String(body && body.kind || '') + ':' + String(body && body.id || '') + ':' + String(body && body.tipId || '');
    if (paymentLocks.has(lockKey)) return sendErr(res, 409, 'Pagamento já em processamento — não pague de novo. Aguarde e toque em “Já paguei — conferir”.');
    paymentLocks.add(lockKey);
    try {
      adoptSavedCardFromSameEmail(u);
      const ctx = cardContext(body && body.kind, body && body.id, body && body.tipId, u);
      if (!ctx) return sendErr(res, 404, 'Pagamento não encontrado para esta conta.');
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(x=>x.trim()).filter(Boolean).pop() || '';
      const remoteIp = forwarded || (req.socket && req.socket.remoteAddress) || '';
      try {
        const r = await processCardCheckout(ctx, u, body || {}, remoteIp.replace(/^::ffff:/, ''));
        await saveDb();
        return sendJson(res, 200, { ...r, order: ctx.view() });
      } catch (e) {
        await saveDb();
        return sendErr(res, e.statusCode || 400, e.message);
      }
    } finally { paymentLocks.delete(lockKey); }
  }
  if (method === 'POST' && pathname === '/api/me/card') {
    const u = needAuth(); if (!u) return;
    if (!(body && body.consent)) return sendErr(res, 400, 'Confirme que você autoriza salvar o cartão para pagar com um toque.');
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(x=>x.trim()).filter(Boolean).pop() || '';
    const remoteIp = (forwarded || (req.socket && req.socket.remoteAddress) || '').replace(/^::ffff:/, '');
    try {
      const parsed = parseCardCheckout(body || {}, u, 100);
      if (!pagamentoReal()) {
        if (parsed.creditCard.number.endsWith('0002')) return sendErr(res, 400, '❌ Cartão NEGADO. Confira os dados ou tente outro cartão.');
        const brand = parsed.creditCard.number[0] === '4' ? 'Visa' : parsed.creditCard.number[0] === '5' ? 'Mastercard' : 'Cartão';
        u.savedCard = { token: 'simulado-' + parsed.last4, brand, last4: parsed.last4, savedAt: Date.now(), consentAt: Date.now() };
      } else {
        const customer = await ensureFamilyCustomer(u);
        await tokenizeAndSaveCard(u, parsed, customer, remoteIp, null);
      }
      await saveDb();
      return sendJson(res, 200, { ok: true, savedCard: savedCardMeta(u), message: '✅ Cartão salvo. Nas próximas compras é só tocar em pagar.' });
    } catch (e) { return sendErr(res, e.statusCode || 400, e.message); }
  }
  if (method === 'DELETE' && pathname === '/api/me/card') {
    const u = needAuth(); if (!u) return;
    u.savedCard = null;
    await saveDb();
    return sendJson(res, 200, { ok: true, savedCard: null, message: 'Cartão removido da conta.' });
  }
  if (method === 'POST' && pathname === '/api/auth/logout') {
    const h = req.headers.authorization || '';
    const m = h.match(/^Bearer\s+(.+)$/);
    if (m) { db.sessions = db.sessions.filter(x => x.token !== m[1]); await saveDb(); }
    return sendJson(res, 200, { ok: true });
  }
  // ---- Me ------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/me') {
    const u = needAuth(); if (!u) return;
    // Migra cartão salvo de outra conta do mesmo e-mail (uma vez) para o
    // checkout mostrar um toque; fora isso, sem save a cada /me.
    if (adoptSavedCardFromSameEmail(u)) await saveDb();
    const light = /[?&]light=1\b/.test(String(req.url || ''));
    return sendJson(res, 200, { user: light ? sanitizeUserLight(u) : sanitizeUser(u, true) });
  }
  // ---- DISTRIBUI: rede de display push publica opt-in (/alertas) ----------
  if (method === 'GET' && pathname === '/api/distribui/key') {
    const v = ensureVapid();
    return sendJson(res, 200, { publicKey: v ? v.publicKey : null, ativo: !!v,
      themes: DISTRIBUI_THEMES, regions: DISTRIBUI_REGIONS });
  }
  if (method === 'POST' && pathname === '/api/distribui/subscribe') {
    if (authRateLimited(req, 'distribui-sub', 30, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
    const sub = body && body.subscription;
    if (!distribuiValidSubscription(sub)) return sendErr(res, 400, 'inscrição de notificação inválida');
    const themes = [...new Set((Array.isArray(body.themes) ? body.themes : []).filter(t => DISTRIBUI_THEMES[t]))];
    const region = DISTRIBUI_REGIONS[body.region] ? body.region : null;
    if (!themes.length) return sendErr(res, 400, 'escolha pelo menos um tema');
    if (!region) return sendErr(res, 400, 'escolha sua região');
    const origin = String(body.origin || 'alertas').slice(0, 80).replace(/[^\w\-./?=&%]/g, '');
    db.distribuiPushSubs = db.distribuiPushSubs || [];
    const now = Date.now();
    let rec = db.distribuiPushSubs.find(x => x.subscription && x.subscription.endpoint === sub.endpoint);
    if (rec) {
      rec.subscription = sub; rec.themes = themes; rec.region = region; rec.origin = origin;
      rec.active = true; rec.consentedAt = now; rec.test = body.test === true;
      rec.ua = String(req.headers['user-agent'] || '').slice(0, 200);
    } else {
      rec = { id: nextId('dsub'), subscription: sub, themes, region, origin,
        consentedAt: now, active: true, lastSentAt: null, test: body.test === true,
        ua: String(req.headers['user-agent'] || '').slice(0, 200) };
      db.distribuiPushSubs.push(rec);
    }
    await saveDb();
    return sendJson(res, 201, { ok: true, themes, region });
  }
  if (method === 'POST' && pathname === '/api/distribui/unsubscribe') {
    if (authRateLimited(req, 'distribui-unsub', 30, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
    const endpoint = String((body && body.endpoint) || '');
    const before = (db.distribuiPushSubs || []).length;
    db.distribuiPushSubs = (db.distribuiPushSubs || []).filter(x => !(x.subscription && x.subscription.endpoint === endpoint));
    if (db.distribuiPushSubs.length !== before) await saveDb();
    return sendJson(res, 200, { ok: true, removed: before - db.distribuiPushSubs.length });
  }
  if (method === 'POST' && pathname === '/api/distribui/status') {
    const endpoint = String((body && body.endpoint) || '');
    const rec = (db.distribuiPushSubs || []).find(x => x.subscription && x.subscription.endpoint === endpoint && x.active !== false);
    return sendJson(res, 200, rec ? { subscribed: true, themes: rec.themes, region: rec.region } : { subscribed: false });
  }
  if (method === 'POST' && pathname === '/api/distribui/event') {
    if (authRateLimited(req, 'distribui-event', 120, 15 * 60000, true)) return sendJson(res, 200, { ok: false });
    const campaign = (db.distribuiCampaigns || []).find(c => c.id === String((body && body.campaignId) || ''));
    if (!campaign) return sendJson(res, 200, { ok: false });
    const endpoint = String((body && body.endpoint) || '');
    const hash = endpoint ? distribuiHashEndpoint(endpoint)
      : 'anon-' + distribuiHashEndpoint(String(req.headers['x-forwarded-for'] || '') + '|' + String(req.headers['user-agent'] || ''));
    const field = body.event === 'received' ? 'receivedHashes' : body.event === 'ignore' ? 'ignoreHashes' : 'clickHashes';
    campaign[field] = campaign[field] || [];
    if (!campaign[field].includes(hash)) { campaign[field].push(hash); await saveDb(); }
    return sendJson(res, 200, { ok: true, url: campaign.url });
  }
  if (method === 'GET' && pathname === '/api/manager/distribui') {
    const u = needRole(['manager']); if (!u) return;
    return sendJson(res, 200, distribuiSummary());
  }
  if (method === 'POST' && pathname === '/api/manager/distribui/send') {
    const u = needRole(['manager']); if (!u) return;
    const theme = DISTRIBUI_THEMES[body && body.theme] ? body.theme : null;
    const region = DISTRIBUI_REGIONS[body && body.region] ? body.region : null;
    const title = String((body && body.title) || '').trim().slice(0, 90);
    const text = String((body && body.body) || '').trim().slice(0, 220);
    let url = String((body && body.url) || '').trim();
    if (!theme || !region) return sendErr(res, 400, 'escolha tema e região');
    if (!title || !text) return sendErr(res, 400, 'escreva o título e o texto do alerta');
    try {
      const parsed = new URL(url, 'https://cuidagoapp.com.br');
      if (parsed.protocol !== 'https:') throw new Error('proto');
      url = parsed.toString();
    } catch (e) { return sendErr(res, 400, 'link inválido: use um endereço https:// completo'); }
    const campaign = { id: nextId('dcamp'), theme, region, title, body: text, url,
      sent: 0, failed: 0, skipped: 0, receivedHashes: [], clickHashes: [], ignoreHashes: [],
      testOnly: !!(body && body.testOnly), createdAt: Date.now(), createdBy: u.id };
    db.distribuiCampaigns = db.distribuiCampaigns || [];
    db.distribuiCampaigns.push(campaign);
    await distribuiSendCampaign(campaign);
    await saveDb();
    return sendJson(res, 201, { ok: true, campaign: distribuiSummary().campaigns.find(c => c.id === campaign.id), summary: distribuiSummary() });
  }
  // ---- Web Push: inscricao do aparelho (por usuario logado) ----------------
  if (method === 'GET' && pathname === '/api/push/key') {
    const u = needAuth(); if (!u) return;
    const v = ensureVapid();
    return sendJson(res, 200, { publicKey: v ? v.publicKey : null, ativo: !!v,
      inscritos: (db.pushSubs || []).filter(x => x.userId === u.id).length });
  }
  if (method === 'POST' && pathname === '/api/push/subscribe') {
    const u = needAuth(); if (!u) return;
    const sub = body && body.subscription;
    if (!sub || !sub.endpoint || !String(sub.endpoint).startsWith('https://') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
      return sendErr(res, 400, 'inscricao de notificacao invalida');
    }
    db.pushSubs = db.pushSubs || [];
    const existing = db.pushSubs.find(x => x.userId === u.id && x.subscription && x.subscription.endpoint === sub.endpoint);
    const ua = String(req.headers['user-agent'] || '').slice(0, 200);
    if (existing) {
      // Reinscrição igual a cada abertura não regrava o banco inteiro.
      const changed = JSON.stringify(existing.subscription) !== JSON.stringify(sub) || existing.ua !== ua;
      existing.userId = u.id; existing.subscription = sub; existing.ua = ua;
      if (changed) await saveDb();
    } else {
      db.pushSubs.push({ id: nextId('push'), userId: u.id, subscription: sub, createdAt: Date.now(), ua });
      await saveDb();
    }
    return sendJson(res, 201, { ok: true, inscritos: db.pushSubs.filter(x => x.userId === u.id).length });
  }
  if (method === 'POST' && pathname === '/api/push/unsubscribe') {
    const u = needAuth(); if (!u) return;
    const endpoint = body && body.endpoint;
    db.pushSubs = (db.pushSubs || []).filter(x => !(x.userId === u.id && (!endpoint || (x.subscription && x.subscription.endpoint === endpoint))));
    await saveDb();
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/push/test') {
    const u = needAuth(); if (!u) return;
    const r = await sendPushToUsers([u.id], {
      title: 'CuidaGo', body: 'Notificacao de teste: alerta fora do app funcionando neste aparelho.',
      tag: 'teste-' + Date.now(), url: '/', kind: 'test',
    }, { urgency: 'high', ttl: 300 });
    return sendJson(res, 200, { ok: r.sent > 0, ...r });
  }
  if (method === 'POST' && pathname === '/api/me/company-photo') {
    const u = needRole(['company']); if (!u) return;
    const photo = cleanStoreLogo(body && body.companyPhoto);
    if (!photo) return sendErr(res, 422, 'Envie a foto da empresa: logotipo ou foto da fachada (imagem).', { field: 'companyPhoto' });
    u.companyPhoto = photo;
    await saveDb();
    return sendJson(res, 200, { user: sanitizeUser(u, true) });
  }
  if (method === 'POST' && pathname === '/api/me/sex') {
    const u = needRole(['caregiver']); if (!u) return;
    const sex = normalizeSex(body && body.sex);
    if (!sex) return sendErr(res, 400, 'Informe se você é mulher ou homem.');
    u.sex = sex;
    await saveDb();
    return sendJson(res, 200, { user: sanitizeUser(u, true) });
  }
  if (method === 'POST' && pathname === '/api/me/photo') {
    const u = needAuth(); if (!u) return;
    if (u.role === 'pharmacy') return sendErr(res, 400, 'Loja não precisa de foto do rosto: a imagem da loja é o logotipo, na aba Conta.');
    const check = validateLiveSelfie(body && body.photo, body && body.identityCapture, u.id);
    if (!check.ok) return sendErr(res, 422, check.error, { field: 'photo' });
    consumeLiveSelfie(check);
    u.photo = body.photo; u.identityVerification = check.meta;
    u.photoAlertResolvedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, { user: sanitizeUser(u, true) });
  }
  if (method === 'POST' && pathname === '/api/me/documents') {
    const u = needAuth(); if (!u) return;
    const { type, dataUrl, name } = body || {};
    const kindByType = { 'rg-cnh':'identity', 'identity':'identity', 'cnh':'cnh', 'cnpj':'cnpj' };
    const kind = kindByType[String(type||'').toLowerCase()];
    if (!kind) return sendErr(res, 422, 'Escolha o documento certo para conferir: RG/CNH, CNH ou CNPJ. Documento genérico não entra.');
    if (kind === 'cnh' && !['courier','driver'].includes(u.role)) return sendErr(res, 403, 'CNH é para motorista/motoqueiro.');
    if (kind === 'cnpj' && !['pharmacy', 'company'].includes(u.role)) return sendErr(res, 403, 'CNPJ é para loja/farmácia e empresa das missões.');
    const ph = u.role === 'pharmacy' ? pharmacyOf(u) : null;
    const check = await validateRegistrationDocument(kind, dataUrl, { name: u.name, cpf: u.cpf, cnh: u.cnh, cnpj: u.cnpj || (ph && ph.cnpj), exceptUserId: u.id });
    if (!check.ok) return sendErr(res, check.status || 422, check.error, { field: type });
    u.documents = (u.documents || []).filter(d => d.type !== type);
    u.documents.push({ type, dataUrl, name: name || type, verification: check.meta, uploadedAt: Date.now() });
    if (kind === 'cnh') u.cnhPhoto = dataUrl;
    u.documentVerification = { ...(u.documentVerification || {}), [kind]: check.meta };
    await saveDb();
    return sendJson(res, 200, { user: sanitizeUser(u, true) });
  }
  if (method === 'POST' && pathname === '/api/me/certificate') {
    const u = needAuth(); if (!u) return;
    if (u.role !== 'caregiver') return sendErr(res, 403, 'somente cuidador(a)');
    const check = await validateRegistrationDocument('certificate', body && body.photo, { name: u.name, cpf: u.cpf, exceptUserId: u.id });
    if (!check.ok) return sendErr(res, check.status || 422, check.error, { field: 'certPhoto' });
    u.certPhoto = body.photo;
    u.documentVerification = { ...(u.documentVerification || {}), certificate: check.meta };
    if (u.approvalStatus === 'rejected' || u.disabledAt) { u.certReview = 'blocked'; }
    else { u.certReview = 'approved'; u.renewalDeadline = null; }
    await saveDb();
    return sendJson(res, 200, { user: sanitizeUser(u, true) });
  }
  if (method === 'POST' && pathname === '/api/me/background-check') {
    const u = needAuth(); if (!u) return;
    if (!['caregiver','courier','driver'].includes(u.role)) return sendErr(res, 403, 'somente cuidador(a), motorista ou motoqueiro');
    const parsed = parseBackgroundCheck(body && body.dataUrl, body && body.name);
    if (!parsed) return sendErr(res, 400, 'Envie a foto ou o PDF do atestado de bons antecedentes. O PDF pode ter até 10 MB.');
    const check = await validateRegistrationDocument('background', body.dataUrl, { name: u.name, cpf: u.cpf, exceptUserId: u.id });
    if (!check.ok) return sendErr(res, check.status || 422, check.error, { field: 'backgroundCheck' });
    parsed.verification = check.meta;
    u.backgroundCheck = parsed;
    u.documentVerification = { ...(u.documentVerification || {}), background: check.meta };
    await saveDb();
    return sendJson(res, 200, { user: sanitizeUser(u, true) });
  }

  // ---- Settings / ads / alerts (public reads) ------------------------------
  if (method === 'GET' && pathname === '/api/settings') {
    const st = db.settings || {};
    const viewer = authUser(req);
    if (viewer && viewer.role === 'manager') return sendJson(res, 200, st);
    const pub = {
      home: st.home, hospital: st.hospital, cleaning: st.cleaning || { small: 200, medium: 250, large: 320 }, primePrice: st.primePrice, primeTrialDays: st.primeTrialDays,
      holidayPricing: st.holidayPricing ? { enabled: !!st.holidayPricing.enabled, holidayPct: st.holidayPricing.holidayPct, specialPct: st.holidayPricing.specialPct, specialDates: st.holidayPricing.specialDates || [], extraHolidayDates: st.holidayPricing.extraHolidayDates || [], excludedHolidayDates: st.holidayPricing.excludedHolidayDates || [], cleaningSpecialPct: st.holidayPricing.cleaningSpecialPct != null ? st.holidayPricing.cleaningSpecialPct : 30, cleaningSpecialDates: st.holidayPricing.cleaningSpecialDates || ['12-24','12-25','12-31','01-01'] } : null,
      dynamicPricing: st.dynamicPricing && st.dynamicPricing.enabled ? st.dynamicPricing : { enabled: false },
      dynamicDemandWaiting: st.dynamicPricing && st.dynamicPricing.enabled ? dynamicWaitingCount() : 0,
      insurance: st.insurance && st.insurance.enabled ? { enabled: true, text: st.insurance.text || '' } : { enabled: false, text: '' },
      cardInstallments: st.cardInstallments, nearbyCaregivers: st.nearbyCaregivers,
      shop: st.shop ? { enabled: !!st.shop.enabled, pickupAddress: st.shop.pickupAddress, pickupEnabled: st.shop.pickupEnabled, deliveryEnabled: st.shop.deliveryEnabled, deliveryFee: st.shop.deliveryFee, deliveryPerKm: st.shop.deliveryPerKm, freeAbove: st.shop.freeAbove } : null,
      identityDocumentCheckV1: true, liveSelfieRequired: true, documentOcrRequired: true,
    };
    return sendJson(res, 200, pub);
  }
  if (method === 'PUT' && pathname === '/api/settings') {
    const u = needRole(['manager']); if (!u) return;
    const s = body || {};
    const validPrice = v => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 100000;
    if (s.home) {
      for (const lvl of ['independente', 'semi', 'dependente']) {
        if (s.home[lvl] && typeof s.home[lvl] === 'object') {
          for (const k of ['day12','night12','h24']) if (s.home[lvl][k] != null && !validPrice(s.home[lvl][k])) return sendErr(res, 400, 'Preço inválido: informe valores maiores que zero.');
          const clean = {}; for (const k of ['day12','night12','h24']) if (validPrice(s.home[lvl][k])) clean[k] = round2(s.home[lvl][k]);
          db.settings.home[lvl] = { ...db.settings.home[lvl], ...clean };
        }
      }
    }
    if (s.hospital) {
      for (const k of ['day12','night12','h24']) if (s.hospital[k] != null && !validPrice(s.hospital[k])) return sendErr(res, 400, 'Preço inválido: informe valores maiores que zero.');
      const clean = {}; for (const k of ['day12','night12','h24']) if (validPrice(s.hospital[k])) clean[k] = round2(s.hospital[k]);
      db.settings.hospital = { ...db.settings.hospital, ...clean };
    }
    if (s.cleaning && typeof s.cleaning === 'object') {
      db.settings.cleaning = db.settings.cleaning || { small: 200, medium: 250, large: 320 };
      for (const k of ['small','medium','large']) {
        if (s.cleaning[k] != null && !validPrice(s.cleaning[k])) return sendErr(res, 400, 'Preço de faxina inválido: informe valores maiores que zero.');
        if (validPrice(s.cleaning[k])) db.settings.cleaning[k] = round2(s.cleaning[k]);
      }
    }
    if (typeof s.caregiverPct === 'number') {
      if (!(s.caregiverPct >= 1 && s.caregiverPct <= 99)) return sendErr(res, 400, 'Percentual do cuidador deve ficar entre 1% e 99%.');
      db.settings.caregiverPct = s.caregiverPct;
    }
    if (typeof s.meiCeiling === 'number') {
      if (!(s.meiCeiling >= 1000 && s.meiCeiling <= 1000000)) return sendErr(res, 400, 'Teto MEI inválido: informe um valor anual em reais.');
      db.settings.meiCeiling = round2(s.meiCeiling);
    }
    if (typeof s.cleaningPct === 'number') {
      if (!(s.cleaningPct >= 1 && s.cleaningPct <= 99)) return sendErr(res, 400, 'Percentual do faxineiro deve ficar entre 1% e 99%.');
      db.settings.cleaningPct = s.cleaningPct;
    }
    if (s.rental && typeof s.rental === 'object' && typeof s.rental.commissionPct === 'number') {
      db.settings.rental = { commissionPct: Math.min(90, Math.max(0, s.rental.commissionPct)) };
    }
    if (s.missions && typeof s.missions === 'object' && (typeof s.missions.commissionPct === 'number' || s.missions.minAmounts)) {
      const cur = missionsConfig();
      const pct = typeof s.missions.commissionPct === 'number' ? s.missions.commissionPct : cur.commissionPct;
      const minAmounts = s.missions.minAmounts || cur.minAmounts;
      if (!(pct >= 0 && pct <= 90)) return sendErr(res, 400, 'Comissão das Missões Empresas deve ficar entre 0% e 90%.');
      if ([6,8,10,12].some(h => !(Number(minAmounts[String(h)]) >= 0 && Number(minAmounts[String(h)]) <= 100000))) return sendErr(res, 400, 'Piso mínimo inválido.');
      db.settings.missions = { commissionPct: pct, commission12V1: true, minAmounts, fixedFloorsV1: true };
    }
    if (typeof s.cancelFeePct === 'number') db.settings.cancelFeePct = Math.min(90, Math.max(0, s.cancelFeePct));
    if (typeof s.primePrice === 'number') db.settings.primePrice = Math.min(10000, Math.max(0, s.primePrice));
    if (typeof s.primeTrialDays === 'number') db.settings.primeTrialDays = Math.min(90, Math.max(0, Math.round(s.primeTrialDays)));
    // So a Gestora chega aqui: salvar com enabled:true e a ativacao explicita.
    if (s.loyalty && typeof s.loyalty === 'object') db.settings.loyalty = { ...db.settings.loyalty, ...s.loyalty, enabled: !!s.loyalty.enabled, activatedByManager: !!s.loyalty.enabled };
    if (s.referral && typeof s.referral === 'object') db.settings.referral = { ...db.settings.referral, ...s.referral, enabled: !!s.referral.enabled, activatedByManager: !!s.referral.enabled };
    if (s.insurance && typeof s.insurance === 'object') db.settings.insurance = { enabled: !!s.insurance.enabled, text: String(s.insurance.text || '').slice(0, 500) };
    if (s.dynamicPricing && typeof s.dynamicPricing === 'object') {
      const clampPct = v => Math.min(100, Math.max(0, Number(v) || 0));
      const d = s.dynamicPricing;
      db.settings.dynamicPricing = { enabled: !!d.enabled, activatedByManager: !!d.enabled,
        weekendPct: clampPct(d.weekendPct), nightPct: clampPct(d.nightPct),
        holidayPct: clampPct(d.holidayPct), demandPct: clampPct(d.demandPct),
        demandThreshold: Math.min(50, Math.max(1, Math.round(Number(d.demandThreshold) || 3))),
        maxPct: clampPct(d.maxPct != null ? d.maxPct : 30) };
    }
    if (s.holidayPricing && typeof s.holidayPricing === 'object') {
      const clampPct = v => Math.min(200, Math.max(0, Number(v) || 0));
      const cleanDates = list => [...new Set((Array.isArray(list) ? list : String(list || '').split(/[\s,;]+/))
        .map(x => String(x).trim()).filter(x => /^\d{2}-\d{2}$/.test(x) || /^\d{4}-\d{2}-\d{2}$/.test(x)))].slice(0, 80);
      const hp = s.holidayPricing;
      db.settings.holidayPricing = { enabled: !!hp.enabled, activatedByManager: !!hp.enabled,
        holidayPct: clampPct(hp.holidayPct != null ? hp.holidayPct : 30),
        specialPct: clampPct(hp.specialPct != null ? hp.specialPct : 50),
        specialDates: cleanDates(hp.specialDates),
        extraHolidayDates: cleanDates(hp.extraHolidayDates),
        excludedHolidayDates: cleanDates(hp.excludedHolidayDates),
        cleaningSpecialPct: clampPct(hp.cleaningSpecialPct != null ? hp.cleaningSpecialPct : 30),
        cleaningSpecialDates: hp.cleaningSpecialDates != null ? cleanDates(hp.cleaningSpecialDates) : ['12-24','12-25','12-31','01-01'],
        datesVersion: 'bruno-2026-12-18-ano-novo', cleaningAnoNovoV1: true };
    }
    if (s.cardInstallments && typeof s.cardInstallments === 'object') {
      db.settings.cardInstallments = {
        monthlyRatePct: Math.min(20, Math.max(0, Number(s.cardInstallments.monthlyRatePct != null ? s.cardInstallments.monthlyRatePct : db.settings.cardInstallments.monthlyRatePct) || 0)),
        maxInstallments: Math.min(12, Math.max(1, Math.round(Number(s.cardInstallments.maxInstallments) || 12))),
      };
    }
    if (s.nearbyCaregivers && typeof s.nearbyCaregivers === 'object') {
      db.settings.nearbyCaregivers = { radiusKm: Math.min(100, Math.max(1, Number(s.nearbyCaregivers.radiusKm) || 10)) };
    }
    if (s.geofence && typeof s.geofence === 'object') {
      db.settings.geofence = { radiusM: Math.min(5000, Math.max(50, Math.round(Number(s.geofence.radiusM) || 300))),
        minMinutes: Math.min(60, Math.max(0, Number(s.geofence.minMinutes != null ? s.geofence.minMinutes : 3))) };
    }
    if (s.shop && typeof s.shop === 'object') {
      const cur = shopConfig();
      const sh = s.shop;
      const money = (v, dflt) => Math.max(0, round2(Number(v != null ? v : dflt) || 0));
      db.settings.shop = {
        enabled: sh.enabled != null ? !!sh.enabled : cur.enabled,
        activatedByManager: sh.enabled != null ? !!sh.enabled : !!(db.settings.shop && db.settings.shop.activatedByManager),
        pickupAddress: String(sh.pickupAddress != null ? sh.pickupAddress : cur.pickupAddress).slice(0, 300) || SHOP_PICKUP_DEFAULT,
        pickupEnabled: sh.pickupEnabled != null ? !!sh.pickupEnabled : cur.pickupEnabled,
        deliveryEnabled: sh.deliveryEnabled != null ? !!sh.deliveryEnabled : cur.deliveryEnabled,
        deliveryFee: money(sh.deliveryFee, cur.deliveryFee),
        deliveryPerKm: money(sh.deliveryPerKm, cur.deliveryPerKm),
        freeAbove: money(sh.freeAbove, cur.freeAbove),
        pickupLat: sh.pickupLat != null && sh.pickupLat !== '' && isFinite(Number(sh.pickupLat)) ? Number(sh.pickupLat) : cur.pickupLat,
        pickupLng: sh.pickupLng != null && sh.pickupLng !== '' && isFinite(Number(sh.pickupLng)) ? Number(sh.pickupLng) : cur.pickupLng,
        catalogVersion: cur.catalogVersion || 'utensilios-idoso-2026-12-15',
      };
    }
    if (s.delivery && typeof s.delivery === 'object') {
      const d = s.delivery; const pct = (v, cur) => Math.min(90, Math.max(0, Number(v != null ? v : cur) || 0));
      const money = (v, cur) => Math.max(0, round2(Number(v != null ? v : cur) || 0));
      const cur = deliveryConfig();
      const storeCommissionPct = pct(d.storeCommissionPct != null ? d.storeCommissionPct : (d.commissionMotoPct != null ? d.commissionMotoPct : d.commissionOwnDeliveryPct), cur.storeCommissionPct);
      db.settings.delivery = {
        storeCommissionPct, commissionOwnDeliveryPct: storeCommissionPct, commissionMotoPct: storeCommissionPct, storeFixedPriceV1: true, storeFixedPrice15V2: true, storeNetPriceV1: true, transportCommission20V1: true,
        errandPlatformPct: pct(d.errandPlatformPct, cur.errandPlatformPct),
        baseFee: money(d.baseFee, cur.baseFee), perKm: money(d.perKm, cur.perKm),
        perMinute: money(d.perMinute, cur.perMinute),
        avgSpeedKmh: Math.min(80, Math.max(5, Number(d.avgSpeedKmh) || cur.avgSpeedKmh)),
        minFee: money(d.minFee, cur.minFee),
        acceptRadiusKm: Math.min(200, Math.max(1, Number(d.acceptRadiusKm) || cur.acceptRadiusKm)),
        carBaseFee: money(d.carBaseFee, cur.carBaseFee), carPerKm: money(d.carPerKm, cur.carPerKm),
        carPerMinute: money(d.carPerMinute, cur.carPerMinute), carMinFee: money(d.carMinFee, cur.carMinFee),
        carPlatformPct: pct(d.carPlatformPct, cur.carPlatformPct), carPricingUber99V1: true, transportCommission20V1: true,
        waitFreeMinutes: Math.min(120, Math.max(0, Number(d.waitFreeMinutes != null ? d.waitFreeMinutes : cur.waitFreeMinutes) || 0)),
        waitPerMinute: money(d.waitPerMinute, cur.waitPerMinute),
        waitCapMinutes: Math.min(720, Math.max(30, Number(d.waitCapMinutes) || cur.waitCapMinutes)), waitToleranceV2: true, waitCap5hV1: true,
        courierAcceptAlertMinutes: Math.min(180, Math.max(1, Number(d.courierAcceptAlertMinutes) || cur.courierAcceptAlertMinutes)),
        courierRadiusExpandMinutes: Math.min(120, Math.max(1, Number(d.courierRadiusExpandMinutes) || cur.courierRadiusExpandMinutes)),
        courierRadiusExpandKm: Math.min(100, Math.max(1, Number(d.courierRadiusExpandKm) || cur.courierRadiusExpandKm)),
        courierMaxRadiusKm: Math.min(500, Math.max(5, Number(d.courierMaxRadiusKm) || cur.courierMaxRadiusKm)),
      };
    }
    await saveDb();
    return sendJson(res, 200, db.settings);
  }
  if (method === 'GET' && pathname === '/api/ads') return sendJson(res, 200, publicAds(), { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=300' });
  if (method === 'GET' && pathname === '/api/manager/ads') {
    const u = needRole(['manager']); if (!u) return;
    return sendJson(res, 200, { ads: publicAds(), config: db.settings.ads || {},
      products: (db.shopProducts || []).map(pr => shopProductView(pr, u)).sort((a,b)=>b.createdAt-a.createdAt),
      note: 'O rodízio mostra só produtos próprios da lojinha em promoção/destaque. O anúncio da escola é opcional. Farmácia ou empresa de terceiros não entra.' });
  }
  if (method === 'PUT' && pathname === '/api/manager/ads') {
    const u = needRole(['manager']); if (!u) return;
    const cfg = Array.isArray(body) ? {} : (body || {});
    db.settings.ads = {
      schoolEnabled: cfg.schoolEnabled !== false,
      schoolTitle: String(cfg.schoolTitle || 'Cursos Prepara Téc').slice(0, 120),
      schoolDescription: String(cfg.schoolDescription || 'Cursos de cuidador de idosos e ciências mortuárias em Contagem.').slice(0, 300),
    };
    db.ads = [];
    await saveDb();
    return sendJson(res, 200, { ads: publicAds(), config: db.settings.ads });
  }
  const broadcastTargets = {
    all: { label: 'Todos os cadastrados', test: x => x.role !== 'manager' },
    caregiver: { label: 'Cuidadores', test: x => x.role === 'caregiver' && !isCleaner(x) },
    cleaner: { label: 'Faxineiros(as)', test: x => isCleaner(x) },
    moto: { label: 'Motoqueiros', test: x => vehicleTypesOf(x).includes('moto') },
    driver: { label: 'Motoristas', test: x => vehicleTypesOf(x).includes('car') },
    pharmacy: { label: 'Lojas/farmácias', test: x => x.role === 'pharmacy' },
    family: { label: 'Famílias/clientes', test: x => x.role === 'family' },
  };
  const broadcastRecipients = target => db.users.filter(x => !x.deletedAt && !x.disabledAt && broadcastTargets[target].test(x));
  const broadcastCounts = () => Object.fromEntries(Object.keys(broadcastTargets).map(k => [k, broadcastRecipients(k).length]));
  const messageRoleLabel = x => {
    const vehicles = vehicleTypesOf(x);
    if (x.role === 'caregiver') return 'Cuidador(a)';
    if (x.role === 'family') return 'Família/cliente';
    if (x.role === 'pharmacy') return 'Loja/farmácia';
    if (vehicles.includes('moto') && vehicles.includes('car')) return 'Motorista e motoqueiro';
    if (vehicles.includes('moto')) return 'Motoqueiro';
    if (vehicles.includes('car')) return 'Motorista';
    return 'Cadastrado(a)';
  };
  const messagePeople = () => db.users
    .filter(x => x.role !== 'manager' && !x.deletedAt && !x.disabledAt)
    .map(x => {
      const pharmacy = x.role === 'pharmacy' ? pharmacyOf(x) : null;
      return {
        id: x.id,
        name: x.name || '',
        email: x.email || '',
        phone: x.phone || '',
        city: x.city || '',
        role: x.role,
        roleLabel: messageRoleLabel(x),
        vehicleTypes: vehicleTypesOf(x),
        pharmacyName: pharmacy ? (pharmacy.name || '') : '',
        online: !!x.online,
      };
    })
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'));
  if (method === 'GET' && pathname === '/api/alerts') {
    const u = needAuth(); if (!u) return;
    return sendJson(res, 200, (db.alerts || []).filter(a =>
      Array.isArray(a.recipientIds) ? a.recipientIds.includes(u.id)
      : (!a.target || a.target === 'caregiver') && u.role === 'caregiver'
    ).sort((a,b)=>b.createdAt-a.createdAt));
  }
  if (method === 'GET' && pathname === '/api/manager/alerts') {
    const u = needRole(['manager']); if (!u) return;
    return sendJson(res, 200, { alerts: [...(db.alerts || [])].sort((a,b)=>b.createdAt-a.createdAt), counts: broadcastCounts(), people: messagePeople() });
  }
  if (method === 'POST' && pathname === '/api/manager/alerts') {
    const u = needRole(['manager']); if (!u) return;
    const title = String((body && body.title) || '').trim().slice(0, 140);
    const message = String((body && body.message) || '').trim().slice(0, 2000);
    const target = String((body && body.target) || 'all');
    const recipientId = String((body && body.recipientId) || '').trim();
    // Print/imagem anexada pelo Bruno (2026-12-22): guardada UMA vez no
    // aviso; as mensagens da caixa de entrada apontam para ele pelo
    // broadcastId, sem duplicar a imagem para cada pessoa.
    const imageRaw = body && typeof body.image === 'string' ? body.image : '';
    let image = null;
    if (imageRaw) {
      if (imageRaw.length > 3 * 1024 * 1024 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageRaw)) {
        return sendErr(res, 400, 'a imagem do print não entrou: escolha uma foto/print em JPG ou PNG, de até uns 2 MB');
      }
      image = imageRaw;
    }
    const orderRefRaw = (body && body.orderRef) || null;
    const orderRef = orderRefRaw && orderRefRaw.id ? { source:String(orderRefRaw.source||'').slice(0,30), id:String(orderRefRaw.id).slice(0,80), label:String(orderRefRaw.label||'').slice(0,160) } : null;
    if (!title || !message) return sendErr(res, 400, 'título e mensagem são obrigatórios');
    if (target !== 'person' && !broadcastTargets[target]) return sendErr(res, 400, 'escolha para quem enviar');
    let recipients;
    let targetLabel;
    let recipientName = '';
    let recipientRoleLabel = '';
    if (target === 'person') {
      const person = db.users.find(x => x.id === recipientId && x.role !== 'manager' && !x.deletedAt && !x.disabledAt);
      if (!person) return sendErr(res, 400, 'busque e selecione a pessoa que vai receber a mensagem');
      recipients = [person];
      recipientName = person.name || 'Pessoa cadastrada';
      recipientRoleLabel = messageRoleLabel(person);
      targetLabel = 'Individual: ' + recipientName + ' (' + recipientRoleLabel + ')';
    } else {
      recipients = broadcastRecipients(target);
      targetLabel = broadcastTargets[target].label;
    }
    // Notificacao SOS direto na tela (Bruno 23/12): so para cadastrado que
    // instalou e aceitou notificacao; push fica na tela vibrando e, ao
    // tocar, abre a tela vermelha piscando com sirene (/alerta). Nao e
    // WhatsApp e nao chega em quem nao instalou/nao aceitou.
    const sos = !!(body && body.sos);
    const alert = { id: nextId('al'), title, message, image, target, targetLabel, recipientName, recipientRoleLabel, orderRef, sos,
      recipientIds: recipients.map(x => x.id), recipientCount: recipients.length,
      pushSent: 0, pushFailed: 0, createdBy: u.id, createdAt: Date.now() };
    db.alerts.push(alert);
    for (const recipient of recipients) {
      db.messages.push({ id: nextId('m'), orderId: null, orderRef, toUserId: recipient.id, fromUserId: u.id, fromRole: 'manager',
        title, text: message, kind: 'manager_broadcast', broadcastId: alert.id, createdAt: alert.createdAt, readAt: null });
    }
    await saveDb();
    const sosTipo = { caregiver: 'cuidador', cleaner: 'faxineiro', moto: 'motoqueiro', driver: 'motorista', pharmacy: 'empresa', family: 'cliente' }[target] || '';
    const push = await sendPushToUsers(alert.recipientIds, sos ? {
      title: '🚨 ' + title, body: message, tag: 'sos-' + alert.id,
      url: '/alerta' + (sosTipo ? '?tipo=' + sosTipo : ''), kind: 'sos',
      requireInteraction: true, vibrate: [500, 150, 500, 150, 500, 150, 1000],
    } : {
      title, body: message, tag: 'alerta-' + alert.id, url: '/?abrir=mensagens', kind: 'alert',
    }, { urgency: 'high', ttl: 86400 });
    alert.pushSent = push.sent; alert.pushFailed = push.failed;
    await saveDb();
    return sendJson(res, 201, { ...alert, counts: broadcastCounts(), people: messagePeople() });
  }
  // Gestora apaga uma mensagem que ela enviou (todos/grupo/individual):
  // some do histórico dela e da aba Mensagens de quem recebeu. Só a Gestora
  // apaga, e só mensagem dela. Notificação push já entregue no celular não
  // tem como recolher — o apagar limpa as telas do app.
  if (method === 'DELETE' && pathname.startsWith('/api/manager/alerts/')) {
    const u = needRole(['manager']); if (!u) return;
    const alertId = decodeURIComponent(pathname.slice('/api/manager/alerts/'.length));
    const alert = (db.alerts || []).find(a => a.id === alertId);
    if (!alert) return sendErr(res, 404, 'Mensagem não encontrada (talvez já apagada).');
    if (alert.createdBy && alert.createdBy !== u.id) return sendErr(res, 403, 'Só quem enviou pode apagar esta mensagem.');
    const before = db.messages.length;
    db.messages = db.messages.filter(m => !(m.broadcastId === alert.id
      || (!m.broadcastId && m.kind === 'manager_broadcast' && m.fromRole === 'manager'
        && m.title === alert.title && m.text === alert.message && m.createdAt === alert.createdAt)));
    db.alerts = db.alerts.filter(a => a.id !== alert.id);
    await saveDb();
    return sendJson(res, 200, { ok: true, id: alert.id, removedFromInboxes: before - db.messages.length });
  }


  // ---- Radar da Gestora: SOMENTE famílias precisando de cuidador --------
  // Contatos públicos/divulgados; nada é enviado automaticamente. Bruno
  // aprova cada lead antes de copiar/abrir contato na tela.
  const leadCities = ['Belo Horizonte','Contagem','Betim','Nova Lima'];
  const cleanLead = (raw, existing) => {
    const b = raw || {}; const old = existing || {};
    const txt = (v,max) => String(v == null ? '' : v).trim().slice(0,max);
    let city = txt(b.city != null ? b.city : old.city, 80);
    if (!leadCities.some(c => city.toLowerCase().startsWith(c.toLowerCase()))) {
      throw Object.assign(new Error('O radar é só para Belo Horizonte, Contagem, Betim e Nova Lima.'), { statusCode:400 });
    }
    const status = txt(b.status != null ? b.status : old.status, 40) || 'aguardando_aprovacao';
    if (!['aguardando_aprovacao','confirmar','aprovado','enviado','respondeu','nao_chamar','sem_interesse'].includes(status)) {
      throw Object.assign(new Error('Status do lead inválido.'), { statusCode:400 });
    }
    const serviceRaw = txt(b.service != null ? b.service : old.service, 20).toLowerCase();
    const service = serviceRaw === 'faxina' ? 'faxina' : 'cuidador';
    const lead = {
      id: old.id || nextId('lead'),
      service,
      niche: service === 'faxina' ? 'Pessoa precisando de faxina em casa' : 'Família precisando de cuidador de idosos',
      name: txt(b.name != null ? b.name : old.name, 120),
      city, neighborhood: txt(b.neighborhood != null ? b.neighborhood : old.neighborhood, 80),
      phone: txt(b.phone != null ? b.phone : old.phone, 40),
      email: txt(b.email != null ? b.email : old.email, 140),
      instagram: txt(b.instagram != null ? b.instagram : old.instagram, 80).replace(/^@?/, '@'),
      threads: txt(b.threads != null ? b.threads : old.threads, 80).replace(/^@?/, '@'),
      signal: txt(b.signal != null ? b.signal : old.signal, 500),
      source: txt(b.source != null ? b.source : old.source, 200),
      sourceUrl: txt(b.sourceUrl != null ? b.sourceUrl : old.sourceUrl, 500),
      platform: txt(b.platform != null ? b.platform : old.platform, 60),
      priority: Math.max(0, Math.min(100, Math.round(Number(b.priority != null ? b.priority : old.priority) || 50))),
      status,
      notes: txt(b.notes != null ? b.notes : old.notes, 500),
      message: txt(b.message != null ? b.message : old.message, 1200),
      approvedAt: status === 'aprovado' ? (old.approvedAt || Date.now()) : (old.approvedAt || null),
      sentAt: status === 'enviado' ? (old.sentAt || Date.now()) : (old.sentAt || null),
      createdAt: old.createdAt || Date.now(), updatedAt: Date.now(),
    };
    if (lead.instagram === '@') lead.instagram = '';
    if (lead.threads === '@') lead.threads = '';
    if (!lead.name) throw Object.assign(new Error('Informe o nome da família/pessoa.'), { statusCode:400 });
    if (!lead.phone && !lead.email && !lead.instagram && !lead.threads && !lead.sourceUrl) throw Object.assign(new Error('Informe um contato público: telefone, e-mail, Instagram, Threads ou o link do post (Facebook).'), { statusCode:400 });
    if (!lead.signal) throw Object.assign(new Error(service === 'faxina' ? 'Informe o sinal de que a pessoa precisa de faxina.' : 'Informe o sinal de que a família precisa de cuidador.'), { statusCode:400 });
    return lead;
  };
  const leadList = () => [...(db.managerLeads || [])].sort((a,b)=>(b.priority||0)-(a.priority||0) || (b.updatedAt||0)-(a.updatedAt||0));
  if (method === 'GET' && pathname === '/api/manager/leads') {
    const u = needRole(['manager']); if (!u) return;
    const leads = leadList();
    return sendJson(res, 200, { leads, counts: {
      total: leads.length,
      aguardando: leads.filter(x=>['aguardando_aprovacao','confirmar'].includes(x.status)).length,
      aprovados: leads.filter(x=>x.status==='aprovado').length,
      enviados: leads.filter(x=>x.status==='enviado').length,
      cidades: Object.fromEntries(leadCities.map(c=>[c, leads.filter(x=>String(x.city||'').toLowerCase().startsWith(c.toLowerCase())).length])),
      cuidador: leads.filter(x=>x.service!=='faxina').length,
      faxina: leads.filter(x=>x.service==='faxina').length,
    }, cities: leadCities, niche: 'Cuidador de idosos e faxina em casa' });
  }
  if (method === 'POST' && pathname === '/api/manager/leads/search') {
    const u = needRole(['manager']); if (!u) return;
    const b = body || {};
    const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const arr = (v, fallback) => Array.isArray(v) && v.length ? [...new Set(v.map(x => String(x)))] : [String(v || fallback)];
    const cities = arr(b.cities != null ? b.cities : b.city, 'all');
    const needs = arr(b.needs != null ? b.needs : b.need, 'all').map(x => x === 'qualquer' ? 'all' : x);
    const contacts = arr(b.contacts != null ? b.contacts : b.contact, 'all').map(x => x === 'qualquer' ? 'all' : x);
    const types = arr(b.types != null ? b.types : b.type, 'all').map(x => x === 'qualquer' ? 'all' : x);
    const keyword = norm(b.keyword || '').trim();
    if (cities.some(c => c !== 'all' && !leadCities.includes(c))) return sendErr(res, 400, 'O radar é só para Belo Horizonte, Contagem, Betim e Nova Lima.');
    const needWords = {
      all: [], qualquer: [], mae: ['mae'], pai: ['pai'], urgente: ['urgente','urgencia'],
      fim_de_semana: ['fim de semana','final de semana','sabado','domingo','weekend'],
      hospital: ['hospital','internad','hemodialise'], casa: ['casa','domicilio','residencia'],
      noite: ['noite','noturno','pernoite'], faxina: ['faxina','diarista','limpeza'],
    };
    if (needs.some(n => !(n in needWords))) return sendErr(res, 400, 'Característica de busca inválida.');
    if (contacts.some(c => !['all','whatsapp','instagram','threads'].includes(c))) return sendErr(res, 400, 'Contato de busca inválido.');
    if (types.some(t => !['all','cuidador','faxina'].includes(t))) return sendErr(res, 400, 'Tipo de serviço inválido.');
    const leads = leadList().filter(l => {
      if (!types.includes('all') && !types.includes(l.service === 'faxina' ? 'faxina' : 'cuidador')) return false;
      if (!cities.includes('all') && !cities.some(c => String(l.city || '').toLowerCase().startsWith(c.toLowerCase()))) return false;
      if (!contacts.includes('all') && !contacts.some(c =>
        (c === 'whatsapp' && String(l.phone || '').replace(/\D/g,'').length) ||
        (c === 'instagram' && String(l.instagram || '').replace(/^@/,'').length) ||
        (c === 'threads' && String(l.threads || '').replace(/^@/,'').length))) return false;
      const hay = norm([l.name,l.city,l.neighborhood,l.signal,l.notes,l.source].filter(Boolean).join(' '));
      if (!needs.includes('all') && !needs.some(n => needWords[n].some(w => hay.includes(w)))) return false;
      if (keyword && !keyword.split(/\s+/).every(w => hay.includes(w))) return false;
      return true;
    });
    return sendJson(res, 200, { leads, total: leads.length, internal: true,
      summary: `${leads.length} pessoa(s) em ${cities.includes('all') ? 'BH, Contagem, Betim e Nova Lima' : cities.join(' + ')}` });
  }
  if (method === 'POST' && pathname === '/api/manager/leads') {
    const u = needRole(['manager']); if (!u) return;
    try {
      const lead = cleanLead(body || {});
      const dup = (db.managerLeads || []).some(x => (x.service === 'faxina' ? 'faxina' : 'cuidador') === lead.service && (
        (lead.instagram && x.instagram && lead.instagram.toLowerCase()===x.instagram.toLowerCase()) ||
        (lead.threads && x.threads && lead.threads.toLowerCase()===String(x.threads).toLowerCase()) ||
        (lead.phone && x.phone && lead.phone.replace(/\D/g,'')===String(x.phone).replace(/\D/g,'')) ||
        (lead.email && x.email && lead.email.toLowerCase()===x.email.toLowerCase())));
      if (dup) return sendErr(res, 409, 'Esse contato já está no radar.');
      // Cadastro manual é decisão do Bruno: se ele recadastrar de propósito
      // um lead excluído, limpa a marca de exclusão desse contato.
      if (Array.isArray(db.managerLeadsDeleted)) {
        const keys = new Set(leadIdentityKeys(lead));
        db.managerLeadsDeleted = db.managerLeadsDeleted.filter(k => !keys.has(k));
      }
      db.managerLeads.unshift(lead); await saveDb();
      return sendJson(res, 201, { lead, leads: leadList() });
    } catch(e){ return sendErr(res, e.statusCode || 400, e.message); }
  }
  const leadPatch = pathname.match(/^\/api\/manager\/leads\/([^/]+)$/);
  if (method === 'DELETE' && leadPatch) {
    const u = needRole(['manager']); if (!u) return;
    const idx = (db.managerLeads || []).findIndex(x=>x.id===decodeURIComponent(leadPatch[1]));
    if (idx < 0) return sendErr(res, 404, 'Lead não encontrado.');
    const removed = db.managerLeads.splice(idx, 1)[0];
    // Exclusão permanente (Bruno 2026-12-17): guarda id/telefone/e-mail/
    // nome etc. para o lead não voltar ao buscar nem em seed futuro.
    if (!Array.isArray(db.managerLeadsDeleted)) db.managerLeadsDeleted = [];
    for (const k of leadIdentityKeys(removed)) {
      if (!db.managerLeadsDeleted.includes(k)) db.managerLeadsDeleted.push(k);
    }
    await saveDb();
    return sendJson(res, 200, { ok:true, removedId: removed.id, leads: leadList() });
  }
  if (method === 'PATCH' && leadPatch) {
    const u = needRole(['manager']); if (!u) return;
    const idx = (db.managerLeads || []).findIndex(x=>x.id===decodeURIComponent(leadPatch[1]));
    if (idx < 0) return sendErr(res, 404, 'Lead não encontrado.');
    try {
      const lead = cleanLead(body || {}, db.managerLeads[idx]);
      const dup = (db.managerLeads || []).some((x,i) => i !== idx && (x.service === 'faxina' ? 'faxina' : 'cuidador') === lead.service && (
        (lead.phone && x.phone && lead.phone.replace(/\D/g,'')===String(x.phone).replace(/\D/g,'')) ||
        (lead.email && x.email && lead.email.toLowerCase()===x.email.toLowerCase()) ||
        (lead.instagram && x.instagram && lead.instagram.toLowerCase()===String(x.instagram).toLowerCase()) ||
        (lead.threads && x.threads && lead.threads.toLowerCase()===String(x.threads).toLowerCase())));
      if (dup) return sendErr(res, 409, 'Esse contato já está no radar.');
      const deletedKeys = new Set(db.managerLeadsDeleted || []);
      if (leadIdentityKeys(lead).some(k => deletedKeys.has(k) && !leadIdentityKeys(db.managerLeads[idx]).includes(k)))
        return sendErr(res, 409, 'Esse contato foi excluído do radar e não volta por edição.');
      db.managerLeads[idx] = lead; await saveDb();
      return sendJson(res, 200, { lead, leads: leadList() });
    } catch(e){ return sendErr(res, e.statusCode || 400, e.message); }
  }

  // ---- Buscador de Clientes (Bruno 2026-12-23) -----------------------------
  // Aba SO da Gestora: pacotes + assinantes/interessados do Buscador.
  // Toda rota exige login de Gestora no servidor (needRole manager) —
  // cliente/cuidador/lojista nao ve a aba nem acessa a API (403).
  // O Radar completo com telefones de terceiros continua no Muse
  // (Space privado); nada disso vira link publico aqui.
  const buscadorToday = () => new Date().toISOString().slice(0, 10);
  const buscadorView = () => {
    if (!Array.isArray(db.buscadorPackages)) db.buscadorPackages = [];
    if (!Array.isArray(db.buscadorSubscribers)) db.buscadorSubscribers = [];
    const today = buscadorToday();
    const in7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const subs = [...db.buscadorSubscribers].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const isExpired = x => x.status === 'ativo' && x.expiresAt && x.expiresAt < today;
    const priceOf = x => {
      const pkg = db.buscadorPackages.find(p => p.id === x.packageId);
      return pkg && typeof pkg.price === 'number' ? pkg.price : null;
    };
    return {
      packages: db.buscadorPackages,
      subscribers: subs,
      counts: {
        total: subs.length,
        ativos: subs.filter(x => x.status === 'ativo' && !isExpired(x)).length,
        interessados: subs.filter(x => x.status === 'interessado').length,
        pausados: subs.filter(x => x.status === 'pausado').length,
        vencidos: subs.filter(isExpired).length,
        vencendo7dias: subs.filter(x => x.status === 'ativo' && x.expiresAt && x.expiresAt >= today && x.expiresAt <= in7).length,
        receitaMensalPrevista: Math.round(subs.filter(x => x.status === 'ativo' && !isExpired(x))
          .reduce((sum, x) => sum + (priceOf(x) || 0), 0) * 100) / 100,
        pacotesAtivos: db.buscadorPackages.filter(p => p.active !== false).length,
        radarFamilias: (db.managerLeads || []).length,
      },
    };
  };
  const cleanBuscadorPackage = (b, existing) => {
    const src = { ...(existing || {}), ...(b || {}) };
    const name = String(src.name || '').trim().slice(0, 80);
    if (!name) throw Object.assign(new Error('Informe o nome do pacote.'), { statusCode: 400 });
    let price = src.price;
    if (price === '' || price == null) price = null;
    else {
      price = Math.round(Number(String(price).replace(',', '.')) * 100) / 100;
      if (!isFinite(price) || price < 0) throw Object.assign(new Error('Preço do pacote inválido. Use só números, ex.: 49,90.'), { statusCode: 400 });
    }
    return {
      id: (existing && existing.id) || nextId('bpac'),
      name, price,
      period: String(src.period || 'mês').trim().slice(0, 20) || 'mês',
      description: String(src.description || '').trim().slice(0, 300),
      features: String(src.features || '').trim().slice(0, 500),
      active: src.active !== false,
      createdAt: (existing && existing.createdAt) || Date.now(),
      updatedAt: Date.now(),
    };
  };
  const cleanBuscadorSubscriber = (b, existing) => {
    const src = { ...(existing || {}), ...(b || {}) };
    const name = String(src.name || '').trim().slice(0, 120);
    if (!name) throw Object.assign(new Error('Informe o nome do assinante/interessado.'), { statusCode: 400 });
    const status = ['interessado', 'ativo', 'pausado', 'cancelado'].includes(src.status) ? src.status : 'interessado';
    const dateOk = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';
    const pkg = (db.buscadorPackages || []).find(p => p.id === src.packageId) || null;
    return {
      id: (existing && existing.id) || nextId('bsub'),
      name,
      phone: String(src.phone || '').trim().slice(0, 40),
      email: String(src.email || '').trim().slice(0, 160),
      niche: String(src.niche || '').trim().slice(0, 120),
      city: String(src.city || '').trim().slice(0, 80),
      packageId: pkg ? pkg.id : '',
      packageName: pkg ? pkg.name : String(src.packageName || '').trim().slice(0, 80),
      status,
      startsAt: dateOk(src.startsAt),
      expiresAt: dateOk(src.expiresAt),
      notes: String(src.notes || '').trim().slice(0, 500),
      createdAt: (existing && existing.createdAt) || Date.now(),
      updatedAt: Date.now(),
    };
  };

  // ---- Mega Aulão Gratuito (Bruno 2026-12-23) ----------------------------
  // Página pública separada /mega-aulao-necropsia (100% Prepara Téc).
  // Cadastro cai aqui no banco; Bruno vê SÓ na Gestora > 🎓 Mega Aulão.
  // Vagas são reais: capacidade do horário menos cadastros ativos.
  const megaStore = () => {
    if (!db.megaAulao || typeof db.megaAulao !== 'object') db.megaAulao = { config: {}, registrations: [] };
    if (!db.megaAulao.config || typeof db.megaAulao.config !== 'object') db.megaAulao.config = {};
    if (!Array.isArray(db.megaAulao.config.times) || !db.megaAulao.config.times.length) {
      db.megaAulao.config.times = [{ id: '18h', label: '18h', capacity: 24 }, { id: '19h', label: '19h', capacity: 23 }, { id: '20h', label: '20h', capacity: 23 }];
    }
    if (!Array.isArray(db.megaAulao.registrations)) db.megaAulao.registrations = [];
    return db.megaAulao;
  };
  const MEGA_ACTIVE = ['novo', 'confirmado', 'compareceu', 'faltou'];
  const megaTimesView = () => {
    const st = megaStore();
    return st.config.times.map(t => {
      const capacity = Math.max(0, Math.min(1000, parseInt(t.capacity, 10) || 0));
      const taken = st.registrations.filter(r => r.timeId === t.id && MEGA_ACTIVE.includes(r.status)).length;
      const waitlist = st.registrations.filter(r => r.timeId === t.id && r.status === 'lista_espera').length;
      return { id: String(t.id), label: String(t.label || t.id), capacity, taken, waitlist, remaining: Math.max(0, capacity - taken) };
    });
  };
  const megaPublicView = () => {
    const st = megaStore();
    const times = megaTimesView();
    return { open: st.config.open !== false, date: st.config.date || '', note: st.config.note || '',
      times, totalCapacity: times.reduce((a, t) => a + t.capacity, 0),
      totalRemaining: times.reduce((a, t) => a + t.remaining, 0),
      totalTaken: times.reduce((a, t) => a + t.taken, 0) };
  };
  const megaManagerView = () => {
    const st = megaStore();
    const regs = [...st.registrations].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map(r => { const { clickToken, ...rest } = r; return rest; });
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return { config: { open: st.config.open !== false, date: st.config.date || '', note: st.config.note || '',
        groupLink: st.config.groupLink || '', times: megaTimesView() },
      registrations: regs,
      counts: { total: regs.length,
        ativos: regs.filter(r => MEGA_ACTIVE.includes(r.status)).length,
        hoje: regs.filter(r => (r.createdAt || 0) >= today.getTime()).length,
        grupo: regs.filter(r => r.groupClickedAt).length,
        espera: regs.filter(r => r.status === 'lista_espera').length,
        cancelados: regs.filter(r => r.status === 'cancelado').length } };
  };
  if (method === 'GET' && pathname === '/api/mega-aulao') {
    return sendJson(res, 200, megaPublicView());
  }
  if (method === 'POST' && pathname === '/api/mega-aulao/inscricao') {
    if (authRateLimited(req, 'mega-aulao', 20, 15 * 60000, true)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const b = body || {};
    if (String(b.website || '').trim()) return sendJson(res, 200, { ok: true, updated: false, registration: null, groupLink: megaStore().config.groupLink || '' }); // honeypot: robo nao salva
    const st = megaStore();
    if (st.config.open === false) return sendErr(res, 403, 'As inscrições do Mega Aulão estão fechadas no momento. Fale com a escola pelo WhatsApp 31 98260-3167.');
    const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    if (name.split(' ').filter(Boolean).length < 2) return sendErr(res, 400, 'Informe seu nome completo.');
    let phone = String(b.phone || '').replace(/\D/g, '');
    if (phone.startsWith('55') && phone.length >= 12) phone = phone.slice(2);
    if (!/^[1-9][0-9](9[0-9]{8}|[2-9][0-9]{7})$/.test(phone)) return sendErr(res, 400, 'WhatsApp inválido. Confira o DDD e o número (ex.: 31 99999-9999).');
    // Bruno 2026-12-26: formulario simples, so nome + telefone + horario.
    // Cidade e checkbox "autorizo" sairam; enviar o cadastro e o ato de
    // inscricao (avisinho discreto sob o botao na pagina).
    const city = String(b.city || '').trim().slice(0, 100);
    const times = megaTimesView();
    const time = times.find(t => t.id === String(b.timeId || ''));
    if (!time) return sendErr(res, 400, 'Escolha um horário do aulão.');
    const wantWaitlist = b.waitlist === true;
    const existing = st.registrations.find(r => r.phone === phone);
    const alreadyCountedHere = existing && existing.timeId === time.id && MEGA_ACTIVE.includes(existing.status);
    if (!wantWaitlist && time.remaining <= 0 && !alreadyCountedHere) {
      return sendErr(res, 409, 'Esse horário lotou agora. Escolha outro horário ou entre na lista de espera.', { code: 'mega_full', ...megaPublicView() });
    }
    const now = Date.now();
    const ref = String(b.ref || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    let reg = existing;
    if (reg) {
      reg.name = name; reg.city = city || reg.city || ''; reg.timeId = time.id; reg.timeLabel = time.label;
      if (typeof b.area === 'boolean') reg.area = b.area; reg.ref = ref || reg.ref || ''; reg.updatedAt = now;
      if (reg.status === 'cancelado') reg.status = wantWaitlist ? 'lista_espera' : 'novo';
      else if (wantWaitlist && !MEGA_ACTIVE.includes(reg.status)) reg.status = 'lista_espera';
      else if (!wantWaitlist && reg.status === 'lista_espera') reg.status = 'novo';
      if (!reg.clickToken) reg.clickToken = crypto.randomBytes(16).toString('hex');
    } else {
      reg = { id: nextId('mega'), name, phone, city, timeId: time.id, timeLabel: time.label,
        area: typeof b.area === 'boolean' ? b.area : null, ref, status: wantWaitlist ? 'lista_espera' : 'novo',
        groupClickedAt: null, clickToken: crypto.randomBytes(16).toString('hex'),
        createdAt: now, updatedAt: now };
      st.registrations.push(reg);
    }
    // Notifica o Bruno só em cadastro NOVO (atualização do mesmo telefone
    // não vibra de novo). O aviso entra no banco antes do saveDb para
    // persistir junto; o push sai em paralelo e nunca trava o cadastro.
    if (!existing) notifyManagerMegaRegistration(reg, megaPublicView().totalRemaining);
    await saveDb();
    return sendJson(res, existing ? 200 : 201, { ok: true, updated: !!existing,
      registration: { id: reg.id, name: reg.name, timeId: reg.timeId, timeLabel: reg.timeLabel, status: reg.status },
      clickToken: reg.clickToken, groupLink: st.config.groupLink || '', date: st.config.date || '',
      ...megaPublicView() });
  }
  if (method === 'POST' && pathname === '/api/mega-aulao/grupo-clique') {
    if (authRateLimited(req, 'mega-grupo', 60, 15 * 60000, true)) return sendJson(res, 200, { ok: true });
    const st = megaStore();
    const reg = st.registrations.find(r => r.id === String((body && body.id) || ''));
    if (reg && reg.clickToken && String((body && body.token) || '') === reg.clickToken && !reg.groupClickedAt) {
      reg.groupClickedAt = Date.now(); await saveDb();
    }
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'GET' && pathname === '/api/manager/mega-aulao') {
    const u = needRole(['manager']); if (!u) return;
    return sendJson(res, 200, megaManagerView());
  }
  if ((method === 'PUT' || method === 'PATCH') && pathname === '/api/manager/mega-aulao/config') {
    const u = needRole(['manager']); if (!u) return;
    const st = megaStore(); const b = body || {};
    const date = String(b.date || '').trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendErr(res, 400, 'Data inválida. Use o calendário ou deixe em branco.');
    const groupLink = String(b.groupLink || '').trim().slice(0, 300);
    if (groupLink && !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(groupLink)) return sendErr(res, 400, 'Link do grupo inválido. Cole o link de convite do WhatsApp (chat.whatsapp.com/...).');
    let times = st.config.times;
    if (Array.isArray(b.times)) {
      if (!b.times.length || b.times.length > 6) return sendErr(res, 400, 'Deixe de 1 a 6 horários.');
      times = b.times.map((t, i) => {
        const label = String((t && t.label) || '').trim().slice(0, 20);
        const capacity = Math.max(0, Math.min(1000, parseInt(t && t.capacity, 10) || 0));
        const id = String((t && t.id) || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || ('h' + (i + 1));
        return { id, label: label || id, capacity };
      });
      if (new Set(times.map(t => t.id)).size !== times.length) return sendErr(res, 400, 'Horários repetidos. Confira os horários.');
    }
    st.config = { ...st.config, open: b.open !== false, date, groupLink, times,
      note: String(b.note || '').trim().slice(0, 300) };
    await saveDb();
    return sendJson(res, 200, megaManagerView());
  }
  const megaRegMatch = pathname.match(/^\/api\/manager\/mega-aulao\/inscricoes\/([^/]+)$/);
  if ((method === 'PATCH' || method === 'DELETE') && megaRegMatch) {
    const u = needRole(['manager']); if (!u) return;
    const st = megaStore();
    const idx = st.registrations.findIndex(r => r.id === decodeURIComponent(megaRegMatch[1]));
    if (idx < 0) return sendErr(res, 404, 'Inscrição não encontrada.');
    if (method === 'DELETE') { st.registrations.splice(idx, 1); await saveDb(); return sendJson(res, 200, megaManagerView()); }
    const status = String((body && body.status) || '');
    if (!['novo', 'confirmado', 'compareceu', 'faltou', 'cancelado', 'lista_espera'].includes(status)) return sendErr(res, 400, 'Situação inválida.');
    st.registrations[idx].status = status;
    st.registrations[idx].updatedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, megaManagerView());
  }

  if (method === 'GET' && pathname === '/api/manager/buscador') {
    const u = needRole(['manager']); if (!u) return;
    return sendJson(res, 200, buscadorView());
  }
  if (method === 'POST' && pathname === '/api/manager/buscador/packages') {
    const u = needRole(['manager']); if (!u) return;
    try {
      const pkg = cleanBuscadorPackage(body || {});
      if (!Array.isArray(db.buscadorPackages)) db.buscadorPackages = [];
      db.buscadorPackages.push(pkg); await saveDb();
      return sendJson(res, 201, { package: pkg, ...buscadorView() });
    } catch (e) { return sendErr(res, e.statusCode || 400, e.message); }
  }
  const buscPkgMatch = pathname.match(/^\/api\/manager\/buscador\/packages\/([^/]+)$/);
  if ((method === 'PATCH' || method === 'DELETE') && buscPkgMatch) {
    const u = needRole(['manager']); if (!u) return;
    const idx = (db.buscadorPackages || []).findIndex(x => x.id === decodeURIComponent(buscPkgMatch[1]));
    if (idx < 0) return sendErr(res, 404, 'Pacote não encontrado.');
    if (method === 'DELETE') {
      db.buscadorPackages.splice(idx, 1); await saveDb();
      return sendJson(res, 200, { ok: true, ...buscadorView() });
    }
    try {
      db.buscadorPackages[idx] = cleanBuscadorPackage(body || {}, db.buscadorPackages[idx]);
      await saveDb();
      return sendJson(res, 200, { package: db.buscadorPackages[idx], ...buscadorView() });
    } catch (e) { return sendErr(res, e.statusCode || 400, e.message); }
  }
  if (method === 'POST' && pathname === '/api/manager/buscador/subscribers') {
    const u = needRole(['manager']); if (!u) return;
    try {
      const sub = cleanBuscadorSubscriber(body || {});
      if (!Array.isArray(db.buscadorSubscribers)) db.buscadorSubscribers = [];
      db.buscadorSubscribers.unshift(sub); await saveDb();
      return sendJson(res, 201, { subscriber: sub, ...buscadorView() });
    } catch (e) { return sendErr(res, e.statusCode || 400, e.message); }
  }
  const buscSubMatch = pathname.match(/^\/api\/manager\/buscador\/subscribers\/([^/]+)$/);
  if ((method === 'PATCH' || method === 'DELETE') && buscSubMatch) {
    const u = needRole(['manager']); if (!u) return;
    const idx = (db.buscadorSubscribers || []).findIndex(x => x.id === decodeURIComponent(buscSubMatch[1]));
    if (idx < 0) return sendErr(res, 404, 'Assinante não encontrado.');
    if (method === 'DELETE') {
      db.buscadorSubscribers.splice(idx, 1); await saveDb();
      return sendJson(res, 200, { ok: true, ...buscadorView() });
    }
    try {
      db.buscadorSubscribers[idx] = cleanBuscadorSubscriber(body || {}, db.buscadorSubscribers[idx]);
      await saveDb();
      return sendJson(res, 200, { subscriber: db.buscadorSubscribers[idx], ...buscadorView() });
    } catch (e) { return sendErr(res, e.statusCode || 400, e.message); }
  }

  // ---- Caregiver status ----------------------------------------------------
  if (method === 'POST' && pathname === '/api/caregiver/online') {
    const u = needRole(['caregiver']); if (!u) return;
    const online = !!(body && body.online);
    if (online && isBlocked(u)) {
      return sendErr(res, 403, 'Seu certificado está bloqueado. Envie um novo certificado para voltar a ficar online.');
    }
    if (online && caregiverDocumentError(u)) {
      u.online = false; await saveDb();
      return sendErr(res, 403, caregiverDocumentError(u));
    }
    u.online = online;
    u.lastSeenAt = Date.now();
    // Offline mantém a última localização conhecida guardada: o mapa da
    // Gestora mostra onde esteve por último, com horário e selo OFFLINE
    // (Bruno 2026-12-25). Online/em plantão atualiza a cada ~12s.
    await saveDb();
    // Ficou online depois do pagamento: recebe o push dos chamados aguardando.
    if (online) {
      for (const o of db.orders.filter(x => x.status === 'pending' && !(x.refusedBy || []).includes(u.id))) pushNewOrder(o, u.id);
    }
    return sendJson(res, 200, { online: u.online, hasLocation: !!(u.lastLocation && u.lastLocation.lat != null) });
  }
  if (method === 'POST' && pathname === '/api/caregiver/location') {
    const u = needRole(['caregiver']); if (!u) return;
    const active = activeOrderForCaregiver(u.id);
    if (!u.online && !active) {
      return sendErr(res, 403, 'A localização só é compartilhada com a Gestora quando você está online ou em plantão.');
    }
    const loc = parseLocation(body);
    if (!loc) return sendErr(res, 400, 'envie sua localização (lat/lng)');
    rememberCaregiverLocation(u, loc);
    if (active) {
      active.caregiverLat = loc.lat;
      active.caregiverLng = loc.lng;
      active.caregiverLocAt = loc.at;
      evaluateGeofence(active, loc);
    }
    await saveDb();
    return sendJson(res, 200, { ok: true, locationAt: loc.at, activeOrderId: active ? active.id : null,
      geofenceState: active ? geofenceState(active) : null });
  }
  if (method === 'GET' && pathname === '/api/caregiver/me') {
    const u = needRole(['caregiver']); if (!u) return;
    await saveDb();
    return sendJson(res, 200, {
      certReview: u.certReview, renewalDeadline: u.renewalDeadline,
      hasBackgroundCheck: !!(u.backgroundCheck && u.backgroundCheck.dataUrl), documentPending: caregiverDocumentError(u), canWork: caregiverCanWork(u),
      hasLocation: !!(u.lastLocation && u.lastLocation.lat != null),
      locationAt: u.lastLocation ? u.lastLocation.at : null,
      daysLeft: daysLeft(u), online: u.online, blocked: isBlocked(u),
    });
  }

  // ---- Wallet --------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/wallet') {
    const u = needAuth(); if (!u) return;
    const w = walletSummary(u.id);
    w.withdrawRequests = (db.withdrawRequests || []).filter(x => x.userId === u.id).sort((a,b)=>b.createdAt-a.createdAt);
    return sendJson(res, 200, w);
  }
  // Carteira: cuidador SOLICITA saque; Gestora aprova e paga (Asaas/transferencia).
  if (method === 'POST' && pathname === '/api/wallet/withdraw-request') {
    const u = needRole(['caregiver','courier','driver','pharmacy','rental','worker']); if (!u) return;
    const amount = round2(Number(body && body.amount));
    const pixKey = String((body && body.pixKey) || '').trim();
    if (!(amount > 0)) return sendErr(res, 400, 'Informe o valor do saque.');
    if (!pixKey) return sendErr(res, 400, 'Informe sua chave Pix.');
    const w = walletSummary(u.id);
    const reserved = (db.withdrawRequests || []).filter(x => x.userId === u.id && ['pending','approved','processing'].includes(x.status)).reduce((a,x)=>a+x.amount,0);
    if (amount > round2(w.available - reserved)) return sendErr(res, 400, 'Saldo disponível insuficiente (já contando saques aguardando).');
    const reqRec = { id: nextId('wr'), userId: u.id, amount, pixKey, status: 'pending', createdAt: Date.now(), decidedAt: null, note: '' };
    db.withdrawRequests.push(reqRec);
    await saveDb();
    return sendJson(res, 201, { request: reqRec, note: 'Pedido de saque enviado para a Gestora aprovar e pagar. Não é saque instantâneo.' });
  }
  if (method === 'POST' && pathname === '/api/wallet/withdraw') {
    const u = needRole(['caregiver', 'courier', 'driver', 'pharmacy', 'rental', 'worker', 'manager']); if (!u) return;
    const amount = Number(body && body.amount);
    const pixKey = body && body.pixKey;
    if (!amount || amount <= 0) return sendErr(res, 400, 'valor inválido');
    if (!pixKey) return sendErr(res, 400, 'informe a chave Pix');
    if (withdrawLocks.has(u.id)) return sendErr(res, 409, 'Já existe um saque sendo processado. Aguarde concluir.');
    const w = walletSummary(u.id);
    const reserved = (db.withdrawRequests || []).filter(x => x.userId === u.id && ['pending','approved','processing'].includes(x.status)).reduce((a,x)=>a+x.amount,0);
    if (amount > round2(w.available - reserved)) return sendErr(res, 400, 'saldo insuficiente (já contando saques aguardando aprovação)');
    withdrawLocks.add(u.id);
    const entry = { id: nextId('w'), userId: u.id, orderId: null, type: 'withdraw', amount: round2(amount), status: 'processing', pixKey, transferId: null, createdAt: Date.now() };
    db.walletEntries.push(entry);
    await saveDb();
    let transfer = null;
    try {
      if (pagamentoReal()) transfer = await asaasPixWithdraw(u, amount, pixKey);
    } catch (e) {
      db.walletEntries = db.walletEntries.filter(x => x.id !== entry.id);
      withdrawLocks.delete(u.id);
      await saveDb();
      return sendErr(res, 502, 'O saque Pix não foi concluído: ' + e.message);
    }
    entry.status = 'done'; entry.transferId = transfer ? transfer.id : null;
    withdrawLocks.delete(u.id);
    await saveDb();
    return sendJson(res, 201, { entry, wallet: walletSummary(u.id), note: pagamentoReal() ? 'Saque Pix enviado.' : 'Saque registrado no app. O dinheiro real ainda não é movimentado — conecte um provedor de pagamento para saques reais.' });
  }
  if (method === 'GET' && pathname === '/api/manager/statement') {
    const u = needRole(['manager']); if (!u) return;
    const data = managerStatementData();
    // Saldo real no Asaas (só consulta, não move dinheiro). Sem chave ou
    // com erro, mostra indisponível — nunca inventa saldo.
    let asaas = { configured: pagamentoReal(), balance: null, error: null, checkedAt: Date.now() };
    if (pagamentoReal()) {
      try { const b = await asaasRequest('GET', '/finance/balance');
        asaas.balance = round2(Number(b && b.balance) || 0); }
      catch (e) { asaas.error = e.message; }
    }
    return sendJson(res, 200, { ...data, asaas });
  }
  if (method === 'GET' && pathname === '/api/manager/fiscal-report') {
    const u = needRole(['manager']); if (!u) return;
    const month = new URL(req.url, 'http://localhost').searchParams.get('month');
    return sendJson(res, 200, managerFiscalReport(month));
  }
  if (method === 'GET' && pathname === '/api/manager/fiscal-report.csv') {
    const u = needRole(['manager']); if (!u) return;
    const month = new URL(req.url, 'http://localhost').searchParams.get('month');
    const rep = managerFiscalReport(month);
    const bodyCsv = Buffer.from(fiscalReportCsv(rep), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="cuidago-relatorio-fiscal-' + rep.month + '.csv"',
      'Content-Length': bodyCsv.length });
    return res.end(bodyCsv);
  }
  if (method === 'GET' && pathname === '/api/manager/finances') {
    const u = needRole(['manager']); if (!u) return;
    const managerIds = db.users.filter(x => x.role === 'manager').map(x => x.id);
    const entries = db.walletEntries.filter(e => managerIds.includes(e.userId) || e.userId === 'manager');
    let available = 0;
    for (const e of entries) {
      if (e.type === 'credit' && e.status === 'available') available += e.amount;
      else if (e.type === 'withdraw') available -= e.amount;
    }
    await retryPendingCardPayouts();
    let asaasAccountStatus = null;
    if (pagamentoReal()) {
      try { const st = await asaasRequest('GET', '/myAccount/status'); asaasAccountStatus = { general: st.general||null, documentation: st.documentation||null, commercialInfo: st.commercialInfo||null, bankAccountInfo: st.bankAccountInfo||null, checkedAt: Date.now(), error: null }; }
      catch (e) { asaasAccountStatus = { checkedAt: Date.now(), error: e.message }; }
    }
    const anticipationOrders = [...db.orders, ...(db.shopOrders || []), ...(db.deliveryOrders || [])]
      .filter(o => o.payment && o.payment.anticipation)
      .map(o => ({ orderId: o.id, amount: o.payment.amount, ...o.payment.anticipation }))
      .sort((a,b)=>(b.requestedAt||0)-(a.requestedAt||0)).slice(0, 30);
    const pendingPayouts = db.walletEntries.filter(e => e.type === 'credit' && e.status === 'pending')
      .map(e => ({ ...e, userName: (findUserById(e.userId) || {}).name || '' }));
    const houseObligations = db.orders.filter(o => (o.houseObligation || 0) > 0 && ['pending','accepted','arrived','in_progress','completed'].includes(o.status))
      .map(o => ({ orderId: o.id, amount: o.houseObligation, status: o.status, voucher: !!o.voucherId, bonusAmount: o.bonusAmount || 0, discountAmount: o.discountAmount || 0, date: o.date }));
    return sendJson(res, 200, { available: round2(available), entries, pendingPayouts, anticipationConfig: db.settings.asaasAnticipation || null, asaasAccountStatus, webhookTokenConfigured: !!ASAAS_WEBHOOK_TOKEN, asaasWebhook: db.settings.asaasWebhook || null, anticipations: anticipationOrders, anticipationFeeTotal: round2(anticipationOrders.reduce((a,x)=>a+(x.fee||0),0)),
      pendingPayoutTotal: round2(pendingPayouts.reduce((a,e)=>a+e.amount,0)),
      houseObligations, houseObligationTotal: round2(houseObligations.reduce((a,e)=>a+e.amount,0)),
      withdrawRequests: (db.withdrawRequests || []).map(x => ({ ...x, userName: (findUserById(x.userId) || {}).name || '' })).sort((a,b)=>b.createdAt-a.createdAt),
      coupons: db.coupons, vouchers: (db.vouchers || []).map(v => ({ ...v, familyName: (findUserById(v.familyId) || {}).name || '' })).sort((a,b)=>b.createdAt-a.createdAt),
      bonusRules: db.bonusRules, supportTickets: (db.supportTickets || []).sort((a,b)=>b.createdAt-a.createdAt),
      tips: (db.tips || []).map(t => ({ ...tipView(t, u), familyName: (findUserById(t.familyId) || {}).name || '', caregiverName: (findUserById(t.caregiverId) || {}).name || '' })).sort((a,b)=>b.createdAt-a.createdAt),
      shopProducts: (db.shopProducts || []).map(pr => shopProductView(pr, u)).sort((a,b)=>b.createdAt-a.createdAt),
      shopOrders: (db.shopOrders || []).map(o => shopOrderView(o, u)).sort((a,b)=>b.createdAt-a.createdAt),
      shopSalesTotal: round2((db.shopOrders || []).filter(o => o.payment && o.payment.status === 'paid' && o.status !== 'cancelled').reduce((a,o)=>a+(o.total||0),0)),
      shopConfig: shopConfig(),
      deliveryConfig: deliveryConfig(), deliveryExamples: deliveryExamples(), carExamples: deliveryExamples('car'),
      deliveryOrders: (db.deliveryOrders || []).map(o => deliveryOrderView(o, u)).sort((a,b)=>b.createdAt-a.createdAt),
      deliveryCommissionTotal: round2((db.deliveryOrders || []).filter(o => o.status === 'delivered').reduce((a,o)=>a+(o.commissionAmount||0)+(o.platformAmount||0),0)),
      pharmacies: (db.pharmacies || []).map(ph => pharmacyView(ph, u)).sort((a,b)=>b.createdAt-a.createdAt),
      waitlist: (db.waitlist || []).map(w => ({ ...w, familyName: (findUserById(w.familyId) || {}).name || '' })).sort((a,b)=>b.createdAt-a.createdAt),
      managerCancellations: db.orders.filter(o => o.managerCancel)
        .map(o => ({ orderId: o.id, date: o.date, total: o.total,
          familyName: (findUserById(o.familyId) || {}).name || '',
          caregiverName: o.caregiverId ? ((findUserById(o.caregiverId) || {}).name || '') : '',
          ...o.managerCancel })).sort((a,b)=>b.at-a.at),
      prime: { price: round2(db.settings.primePrice || 9.90), trialDays: db.settings.primeTrialDays || 5,
        activeCount: db.users.filter(x => primeIsActive(x)).length,
        trialCount: db.users.filter(x => x.prime && x.prime.trialEndsAt > Date.now() && !(x.prime.paidUntil > Date.now())).length,
        paidCount: db.users.filter(x => x.prime && x.prime.paidUntil > Date.now()).length },
      settings: { loyalty: db.settings.loyalty, referral: db.settings.referral, insurance: db.settings.insurance, dynamicPricing: db.settings.dynamicPricing, holidayPricing: db.settings.holidayPricing, cardInstallments: db.settings.cardInstallments, dynamicDemandWaiting: dynamicWaitingCount(),
        nearbyCaregivers: db.settings.nearbyCaregivers, geofence: db.settings.geofence, shop: shopConfig(), delivery: deliveryConfig() } });
  }
  if (method === 'POST' && pathname === '/api/manager/withdraw') {
    const u = needRole(['manager']); if (!u) return;
    const amount = Number(body && body.amount);
    const pixKey = body && body.pixKey;
    if (!amount || amount <= 0) return sendErr(res, 400, 'valor inválido');
    if (!pixKey) return sendErr(res, 400, 'informe a chave Pix');
    const managerIds = db.users.filter(x => x.role === 'manager').map(x => x.id);
    const entries = db.walletEntries.filter(e => managerIds.includes(e.userId) || e.userId === 'manager');
    let available = 0;
    for (const e of entries) {
      if (e.type === 'credit' && e.status === 'available') available += e.amount;
      else if (e.type === 'withdraw') available -= e.amount;
    }
    if (withdrawLocks.has(u.id)) return sendErr(res, 409, 'Já existe um saque sendo processado. Aguarde concluir.');
    if (amount > available) return sendErr(res, 400, 'saldo insuficiente');
    withdrawLocks.add(u.id);
    const entry = { id: nextId('w'), userId: u.id, orderId: null, type: 'withdraw', amount: round2(amount), status: 'processing', pixKey, transferId: null, createdAt: Date.now() };
    db.walletEntries.push(entry);
    await saveDb();
    let transfer = null;
    try {
      if (pagamentoReal()) transfer = await asaasPixWithdraw(u, amount, pixKey);
    } catch (e) {
      db.walletEntries = db.walletEntries.filter(x => x.id !== entry.id);
      withdrawLocks.delete(u.id);
      await saveDb();
      return sendErr(res, 502, 'O saque Pix não foi concluído: ' + e.message);
    }
    entry.status = 'done'; entry.transferId = transfer ? transfer.id : null;
    withdrawLocks.delete(u.id);
    await saveDb();
    return sendJson(res, 201, { entry, note: pagamentoReal() ? 'Saque Pix enviado.' : 'Saque registrado no app. O dinheiro real ainda não é movimentado.' });
  }

  // ---- Prime ----------------------------------------------------------------
  // Opcional, R$ 9,90/mes, 5 dias gratis (Bruno 2026-12-19). App gratis
  // para trabalhar/pedir. Ativo so com teste ou periodo pago vigentes.
  if (method === 'GET' && pathname === '/api/prime/status') {
    const u = needAuth(); if (!u) return;
    // Conferencia Pix pendente (reserva do webhook), no maximo a cada 10s.
    const pay = u.prime && u.prime.payment;
    if (pagamentoReal() && pay && pay.chargeId && pay.status !== 'paid' && (!pay.lastCheckedAt || Date.now() - pay.lastCheckedAt > 10000)) {
      pay.lastCheckedAt = Date.now();
      try {
        const charge = await asaasRequest('GET', '/payments/' + encodeURIComponent(pay.chargeId));
        const state = syncAsaasPayment(pay, charge);
        if (state === 'confirmed') activatePrimePaid(u);
        if (u.prime.method === 'pix' && !pay.pixPayload) await ensurePixQr(pay);
        await saveDb();
      } catch (e) { pay.checkError = e.message; }
    }
    return sendJson(res, 200, primeStatusView(u));
  }
  if (method === 'POST' && pathname === '/api/prime/subscribe') {
    const u = needRole(['caregiver']); if (!u) return;
    const m = body && body.method;
    if (!['pix', 'card'].includes(m)) return sendErr(res, 400, 'método inválido (pix ou card)');
    if (primeIsActive(u) && u.prime && u.prime.trialEndsAt > Date.now() && !(u.prime.paidUntil > Date.now()))
      return sendJson(res, 200, { ...primeStatusView(u), message: 'Prime já está no teste grátis.' });
    if (!u.prime || !u.prime.trialUsedAt) {
      const trialDays = db.settings.primeTrialDays || 5;
      u.prime = { active: true, trialEndsAt: Date.now() + trialDays * 86400000, trialUsedAt: Date.now(), method: m, paidUntil: null, cancelledAt: null, payment: null };
      await saveDb();
      return sendJson(res, 200, { ...primeStatusView(u), trialDays, message: 'Prime ativado! Aproveite os ' + trialDays + ' dias grátis.' });
    }
    return sendErr(res, 409, 'Os dias grátis já foram usados. Renove o Prime pagando ' + 'R$ ' + round2(db.settings.primePrice || 9.90).toFixed(2).replace('.', ',') + ' no Pix ou cartão aqui na tela do Prime.', { prime: primeStatusView(u) });
  }
  if (method === 'POST' && pathname === '/api/prime/renew-pix') {
    const u = needRole(['caregiver']); if (!u) return;
    const lockKey = 'prime-renew:' + u.id;
    if (paymentLocks.has(lockKey)) return sendErr(res, 409, 'Renovação do Prime já em processamento — aguarde e confira antes de pagar de novo.');
    paymentLocks.add(lockKey);
    try {
    const price = round2(db.settings.primePrice || 9.90);
    if (!u.prime) u.prime = { active: false, trialEndsAt: null, method: null };
    // Reaproveita cobranca Pix pendente do mesmo valor; nao duplica.
    let pay = u.prime.payment;
    if (pay && pay.status === 'pending' && pay.chargeId && round2(pay.amount || 0) === price && u.prime.method === 'pix') {
      if (pagamentoReal() && !pay.pixPayload) await ensurePixQr(pay);
      await saveDb();
      return sendJson(res, 200, { ...primeStatusView(u), message: 'QR Pix do Prime pronto. Pague e toque em Já paguei — conferir.' });
    }
    // Cobranca anterior (cartao pendente/recusado, Pix vencido): reconsultar
    // antes de gerar outra; se ja paga, ativa com ela sem cobrar de novo.
    if (pay && pay.chargeId && pay.status !== 'paid') {
      try {
        const g = await guardChargeReplacement(pay);
        if (g.confirmed) { activatePrimePaid(u, pay.chargeId); await saveDb(); return sendJson(res, 200, { ...primeStatusView(u), message: '✅ Prime já estava pago — período ativado, sem pagar de novo.' }); }
      } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
    }
    const prevPrimeChargeIds = pay && pay.chargeId ? [...new Set([...(pay.previousChargeIds || []), pay.chargeId])] : [];
    u.prime.method = 'pix';
    if (!pagamentoReal()) {
      if (!pagamentoSimuladoPermitido()) return sendErr(res, 503, 'Pagamento indisponível no momento. Fale com a Prepara Téc.');
      u.prime.payment = { provider: 'simulado', status: 'pending', amount: price, createdAt: Date.now(), paidAt: null };
      activatePrimePaid(u);
      await saveDb();
      return sendJson(res, 200, { ...primeStatusView(u), message: '✅ Prime renovado por 30 dias.' });
    }
    const customer = await ensureFamilyCustomer(u);
    const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const charge = await asaasRequest('POST', '/payments', { customer, billingType: 'PIX', value: price, dueDate: due,
      description: 'CuidaGo — Plantão Prime (30 dias)', externalReference: 'prime:' + u.id });
    u.prime.payment = { provider: 'asaas', chargeId: charge.id, status: 'pending', amount: price,
      previousChargeIds: prevPrimeChargeIds,
      invoiceUrl: charge.invoiceUrl || null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
    await ensurePixQr(u.prime.payment);
    await saveDb();
    return sendJson(res, 200, { ...primeStatusView(u), message: 'QR Pix do Prime pronto. Pague e toque em Já paguei — conferir.' });
    } finally { paymentLocks.delete(lockKey); }
  }
  if (method === 'GET' && pathname === '/api/prime/library') {
    const u = needRole(['caregiver']); if (!u) return;
    if (!primeIsActive(u)) return sendErr(res, 403, 'Prime inativo. O app é gratuito para trabalhar; o Prime é opcional.');
    return sendJson(res, 200, PRIME_LIBRARY);
  }
  if (method === 'POST' && pathname === '/api/prime/ask') {
    const u = needRole(['caregiver']); if (!u) return;
    if (!primeIsActive(u)) return sendErr(res, 403, 'Prime inativo. O app é gratuito para trabalhar; o Prime é opcional.');
    const q = body && body.question;
    if (!q) return sendErr(res, 400, 'pergunta obrigatória');
    return sendJson(res, 200, { answer: primeAskAnswer(q), note: 'Resposta da biblioteca de cuidados do CuidaGo Prime.' });
  }
  if (method === 'GET' && pathname === '/api/prime/checklist') {
    const u = needRole(['caregiver']); if (!u) return;
    if (!primeIsActive(u)) return sendErr(res, 403, 'Prime inativo. O app é gratuito para trabalhar; o Prime é opcional.');
    return sendJson(res, 200, db.checklists[u.id] && db.checklists[u.id].length ? db.checklists[u.id] : PRIME_CHECKLIST_DEFAULT);
  }
  if (method === 'POST' && pathname === '/api/prime/checklist') {
    const u = needRole(['caregiver']); if (!u) return;
    if (!primeIsActive(u)) return sendErr(res, 403, 'Prime inativo. O app é gratuito para trabalhar; o Prime é opcional.');
    const items = Array.isArray(body) ? body : (body && body.items);
    if (!Array.isArray(items)) return sendErr(res, 400, 'lista inválida');
    db.checklists[u.id] = items.slice(0,100).map(it=>({title:String(it.title||it.label||it.text||'Item').slice(0,200),done:!!it.done}));
    await saveDb();
    return sendJson(res, 200, db.checklists[u.id]);
  }
  if (method === 'POST' && pathname === '/api/prime/cancel') {
    const u = needAuth(); if (!u) return;
    const p = u.prime || {};
    const now = Date.now();
    if (p.paidUntil && p.paidUntil > now) {
      // Periodo pago continua ate o fim; sem renovacao automatica.
      u.prime = { ...p, cancelledAt: now };
      await saveDb();
      return sendJson(res, 200, { ...primeStatusView(u), message: 'Prime cancelado. Você continua usando até o fim do período já pago, sem nova cobrança.' });
    }
    u.prime = { active: false, trialEndsAt: null, method: null, trialUsedAt: p.trialUsedAt || null,
      paidUntil: null, cancelledAt: now, payment: null };
    await saveDb();
    return sendJson(res, 200, { ...primeStatusView(u), message: 'Prime cancelado. Você continua trabalhando grátis pelo app.' });
  }
  const primeActive = primeIsActive;
  if (method === 'GET' && pathname === '/api/prime/entries') {
    const u = needRole(['caregiver']); if (!u) return;
    if (!primeActive(u)) return sendErr(res, 403, 'Prime inativo. O app é gratuito para trabalhar; o Prime é opcional.');
    const cat = new URL(req.url, 'http://localhost').searchParams.get('category');
    const list = db.primeEntries.filter(e => (cat==='comunidade' ? e.category==='comunidade' : (e.userId === u.id && (!cat || e.category === cat)))).sort((a,b)=>b.createdAt-a.createdAt).slice(0,200)
      .map(e=>({...e, mine:e.userId===u.id, authorName:(db.users.find(x=>x.id===e.userId)||{}).name||'Cuidadora'}));
    return sendJson(res, 200, list);
  }
  if (method === 'POST' && pathname === '/api/prime/entries') {
    const u = needRole(['caregiver']); if (!u) return;
    if (!primeActive(u)) return sendErr(res, 403, 'Prime inativo. O app é gratuito para trabalhar; o Prime é opcional.');
    const { category, data } = body || {};
    if (!category) return sendErr(res, 400, 'categoria obrigatória');
    const entry = { id: nextId('pe'), userId: u.id, category, data: data || {}, createdAt: Date.now() };
    db.primeEntries.push(entry);
    await saveDb();
    return sendJson(res, 201, entry);
  }
  if (method === 'DELETE' && pathname.startsWith('/api/prime/entries/')) {
    const u = needRole(['caregiver']); if (!u) return;
    const id = pathname.split('/').pop();
    db.primeEntries = db.primeEntries.filter(e => !(e.id === id && e.userId === u.id));
    await saveDb();
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/prime/emotional') {
    const u = needRole(['caregiver']); if (!u) return;
    if (!primeActive(u)) return sendErr(res, 403, 'Prime inativo.');
    const q = String((body && body.message) || '').toLowerCase();
    let answer = 'Respire fundo, tome um copo de água e sente por dois minutos. Você cuida de alguém todos os dias; também merece cuidado. Se o peso continuar, converse com alguém de confiança ou ligue 188 (CVV), gratuito e 24h. Eu sou uma IA de apoio, não psicólogo.';
    if (/cansad|exaust/.test(q)) answer = 'Cansaço de cuidador é real. Faça uma pausa curta, alongue ombros e pescoço, hidrate-se e, se possível, peça revezamento à família pelo chat do plantão. Se estiver no limite, ligue 188 (CVV).';
    if (/trist|chor|sozinh/.test(q)) answer = 'Sinto muito que esteja assim. Você não está sozinha: ligue 188 (CVV) para conversar com uma pessoa, a qualquer hora. Aqui, tente nomear o que sente e dar um passo pequeno de cada vez.';
    return sendJson(res, 200, { answer });
  }
  if (method === 'GET' && pathname === '/api/geocode') {
    const u = needAuth(); if (!u) return;
    const q = new URL(req.url, 'http://localhost').searchParams.get('q') || '';
    if (q.trim().length < 8) return sendJson(res, 200, { lat: null, lng: null });
    const geo = await geocode(q.trim());
    return sendJson(res, 200, geo || { lat: null, lng: null });
  }
  if (method === 'GET' && pathname === '/api/hospitals/search') {
    const u = needAuth(); if (!u) return;
    const q = new URL(req.url, 'http://localhost').searchParams.get('q') || '';
    if (q.trim().length < 3) return sendJson(res, 200, []);
    return sendJson(res, 200, await searchHospitals(q));
  }
  if (method === 'GET' && pathname === '/api/address/search') {
    const u = needAuth(); if (!u) return;
    const q = new URL(req.url, 'http://localhost').searchParams.get('q') || '';
    if (q.trim().length < 3) return sendJson(res, 200, []);
    return sendJson(res, 200, await searchAddressSuggestions(q.trim()));
  }
  // ---- Favoritos, enderecos, ficha, cupons, voucher, recorrencia, etc. -----
  if (method === 'GET' && pathname === '/api/family/extras') {
    const u = needRole(['family']); if (!u) return;
    ensureUserExtras(u);
    await materializeRecurrences(u.id);
    const pastCaregivers = [...new Set(db.orders.filter(o => o.familyId === u.id && o.caregiverId).map(o => o.caregiverId))]
      .map(id => publicCaregiver(findUserById(id))).filter(Boolean);
    return sendJson(res, 200, {
      favorites: u.favoriteCaregiverIds.map(id => publicCaregiver(findUserById(id))).filter(Boolean),
      pastCaregivers, savedAddresses: u.savedAddresses, elderProfile: u.elderProfile,
      referralCode: u.referralCode, loyaltyCount: u.loyaltyCount || 0,
      loyalty: db.settings.loyalty, referral: db.settings.referral,
      vouchers: (db.vouchers || []).filter(v => v.familyId === u.id).sort((a,b)=>b.createdAt-a.createdAt),
      recurrences: (db.recurrences || []).filter(r => r.familyId === u.id).sort((a,b)=>b.createdAt-a.createdAt),
      sharedOrders: (db.orderShares || []).filter(x => x.claimedBy === u.id && shareValid(x))
        .map(x => { const o = findOrder(x.orderId); return o ? orderView(o, u) : null; }).filter(Boolean),
      supportTickets: (db.supportTickets || []).filter(t => t.userId === u.id).sort((a,b)=>b.createdAt-a.createdAt),
      insurance: db.settings.insurance,
    });
  }
  if (method === 'POST' && pathname === '/api/family/favorites') {
    const u = needRole(['family']); if (!u) return;
    ensureUserExtras(u);
    const cg = findUserById(body && body.caregiverId);
    if (!cg || cg.role !== 'caregiver' || cg.deletedAt) return sendErr(res, 404, 'Cuidador(a) não encontrado(a).');
    const hadShift = db.orders.some(o => o.familyId === u.id && o.caregiverId === cg.id);
    if (!hadShift) return sendErr(res, 403, 'Você só pode favoritar quem já fez plantão para você.');
    if (body && body.favorite === false) u.favoriteCaregiverIds = u.favoriteCaregiverIds.filter(id => id !== cg.id);
    else if (!u.favoriteCaregiverIds.includes(cg.id)) u.favoriteCaregiverIds.push(cg.id);
    await saveDb();
    return sendJson(res, 200, { favorites: u.favoriteCaregiverIds.map(id => publicCaregiver(findUserById(id))).filter(Boolean) });
  }
  if (method === 'PUT' && pathname === '/api/family/profile-extras') {
    const u = needRole(['family']); if (!u) return;
    ensureUserExtras(u);
    if (Array.isArray(body && body.savedAddresses)) {
      u.savedAddresses = body.savedAddresses.slice(0, 10).map(a => ({
        label: String(a.label || 'Casa').slice(0, 40), street: String(a.street || '').slice(0, 160),
        number: String(a.number || '').slice(0, 20), neighborhood: String(a.neighborhood || '').slice(0, 80),
        city: String(a.city || '').slice(0, 80),
      })).filter(a => a.street && a.city);
    }
    if (body && body.elderProfile && typeof body.elderProfile === 'object') {
      const e = body.elderProfile;
      u.elderProfile = { name: String(e.name || '').slice(0, 120), age: e.age ? Number(e.age) : null,
        notes: String(e.notes || '').slice(0, 1000), level: ['independente','semi','dependente'].includes(e.level) ? e.level : null };
    }
    await saveDb();
    return sendJson(res, 200, { savedAddresses: u.savedAddresses, elderProfile: u.elderProfile });
  }
  if (method === 'POST' && pathname === '/api/recurrences') {
    const u = needRole(['family']); if (!u) return;
    const b = body || {};
    const weekdays = Array.isArray(b.weekdays) ? [...new Set(b.weekdays.map(Number).filter(x => x >= 0 && x <= 6))] : [];
    if (!weekdays.length) return sendErr(res, 400, 'Escolha pelo menos um dia da semana para repetir.');
    if (!['home','hospital'].includes(b.place)) return sendErr(res, 400, 'local inválido');
    if (![12,24].includes(Number(b.duration))) return sendErr(res, 400, 'duração inválida (12 ou 24)');
    const shiftNorm = Number(b.duration) === 24 ? 'h24' : b.shift;
    if (Number(b.duration) === 12 && !['day','night'].includes(shiftNorm)) return sendErr(res, 400, 'Escolha DIA ou NOITE.');
    if (Number(b.duration) === 24 && b.h24Mode !== 'scheduled') return sendErr(res, 400, 'Entrar agora (24h cheias ou proporcional) não repete toda semana. Para repetir, use o 24h agendado começando às 7h.');
    if (!b.address || !b.address.street || !b.address.city) return sendErr(res, 400, 'Preencha o endereço do plantão recorrente.');
    if (b.place === 'home' && !['independente','semi','dependente'].includes(b.level)) return sendErr(res, 400, 'Escolha o nível de dependência.');
    const medClean = cleanMedicationTemplates(b.medicationReminders);
    if (medClean.error) return sendErr(res, 400, medClean.error);
    const medCheck = materializeMedicationReminders(medClean.templates,
      { date: b.startDate || saoPauloParts(nowMs()).date, duration: Number(b.duration), shift: shiftNorm,
        plannedStartsAt: Number(b.duration) === 24 ? spDateMs(b.startDate || saoPauloParts(nowMs()).date, 7) : null,
        plannedEndsAt: Number(b.duration) === 24 ? spDateMs(b.startDate || saoPauloParts(nowMs()).date, 7) + 24 * 3600000 : null }, u.id);
    if (medCheck.error) return sendErr(res, 400, medCheck.error);
    const preferredCg = b.preferredCaregiverId ? findUserById(b.preferredCaregiverId) : null;
    const rec = { id: nextId('rec'), familyId: u.id, active: true, weekdays,
      startDate: b.startDate || saoPauloParts(nowMs()).date, endDate: b.endDate || null,
      place: b.place, duration: Number(b.duration), shift: shiftNorm, level: b.place === 'home' ? b.level : null,
      address: b.address, hospital: b.hospital || null, elder: b.elder || {},
      arrivalTime: b.arrivalTime || null, paymentMethod: ['pix','card'].includes(b.paymentMethod) ? b.paymentMethod : 'pix',
      preferredCaregiverId: b.preferredCaregiverId || null,
      preferredCaregiverName: preferredCg ? preferredCg.name : null,
      caregiverSexPreference: normalizeSexPreference(b.caregiverSexPreference) || 'any',
      medicationReminderTemplates: medClean.templates,
      lat: null, lng: null,
      createdAt: Date.now() };
    db.recurrences.push(rec);
    await saveDb();
    await materializeRecurrences(u.id);
    return sendJson(res, 201, { recurrence: rec, orders: db.orders.filter(o => o.recurrenceId === rec.id).map(o => orderView(o, u)) });
  }
  if (method === 'POST' && pathname.startsWith('/api/recurrences/') && pathname.endsWith('/cancel')) {
    const u = needRole(['family']); if (!u) return;
    const id = pathname.split('/')[3];
    const rec = (db.recurrences || []).find(r => r.id === id && r.familyId === u.id);
    if (!rec) return sendErr(res, 404, 'Recorrência não encontrada.');
    rec.active = false; rec.cancelledAt = Date.now();
    for (const o of db.orders.filter(x => x.recurrenceId === id && x.status === 'awaiting_payment')) {
      o.status = 'cancelled';
      if (o.creditApplied > 0 && !o.creditRestored) { addFamilyCredit(u.id, o.creditApplied, o.id, 'Crédito devolvido: recorrência cancelada'); o.creditRestored = true; }
      releaseOrderBenefits(o);
    }
    await saveDb();
    return sendJson(res, 200, { ok: true, recurrence: rec });
  }
  if (method === 'POST' && pathname === '/api/shares/claim') {
    const u = needRole(['family']); if (!u) return;
    if (authRateLimited(req, 'share-claim:' + u.id, 10)) return sendErr(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const code = String((body && body.code) || '').trim().toUpperCase();
    const share = (db.orderShares || []).find(x => x.code === code && !x.revokedAt);
    if (!share) return sendErr(res, 404, 'Código de acompanhamento não encontrado ou revogado.');
    if (share.expiresAt && share.expiresAt <= Date.now()) return sendErr(res, 410, 'Este código de acompanhamento venceu. Peça um novo código para a família.');
    const order = findOrder(share.orderId);
    if (!order) return sendErr(res, 404, 'Plantão não encontrado.');
    if (order.familyId === u.id) return sendErr(res, 400, 'Você já é a família deste plantão.');
    if (share.claimedBy && share.claimedBy !== u.id) return sendErr(res, 409, 'Este código já foi usado por outra pessoa. Peça um novo convite.');
    share.claimedBy = u.id; share.claimedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, { order: orderView(order, u), note: 'Você acompanha localização, relatório e sinais vitais. Não pode cancelar nem pagar.' });
  }
  if (method === 'GET' && pathname === '/api/caregiver/demand') {
    const u = needRole(['caregiver']); if (!u) return;
    const groups = {};
    for (const o of db.orders.filter(x => x.status === 'pending')) {
      const area = [o.address && o.address.neighborhood, o.address && o.address.city].filter(Boolean).join(', ') || (o.hospital && o.hospital.name) || 'Região';
      const key = area + '|' + o.duration + '|' + o.shift;
      if (!groups[key]) groups[key] = { area, duration: o.duration, shift: o.shift, count: 0, bonusAmount: 0, place: o.place };
      groups[key].count++; groups[key].bonusAmount = Math.max(groups[key].bonusAmount, o.bonusAmount || 0);
    }
    return sendJson(res, 200, { demand: Object.values(groups).sort((a,b)=>b.bonusAmount-a.bonusAmount || b.count-a.count),
      bonusRules: (db.bonusRules || []).filter(r => r.active) });
  }
  if (method === 'POST' && pathname === '/api/support') {
    const u = needRole(['family','caregiver','courier','driver','pharmacy','rental']); if (!u) return;
    const order = body && body.orderId ? findOrder(body.orderId) : null;
    const deliveryOrder = body && body.deliveryOrderId ? (db.deliveryOrders || []).find(o => o.id === body.deliveryOrderId) : null;
    if (deliveryOrder && u.role !== 'manager' && deliveryOrder.familyId !== u.id && deliveryOrder.courierId !== u.id
        && !(u.role === 'pharmacy' && pharmacyOf(u) && pharmacyOf(u).id === deliveryOrder.pharmacyId)) {
      return sendErr(res, 403, 'sem permissão neste pedido de entrega');
    }
    if (order && !canViewOrder(order, u)) return sendErr(res, 403, 'sem permissão neste plantão');
    const subject = String((body && body.subject) || '').trim();
    const text = String((body && body.text) || '').trim();
    if (!subject || !text) return sendErr(res, 400, 'Escreva o assunto e explique o problema.');
    const ticket = { id: nextId('sup'), userId: u.id, userName: u.name, role: u.role,
      orderId: order ? order.id : null, deliveryOrderId: deliveryOrder ? deliveryOrder.id : null, subject: subject.slice(0, 160), status: 'open',
      messages: [{ fromUserId: u.id, fromRole: u.role, text: text.slice(0, 2000), createdAt: Date.now() }],
      decision: null, createdAt: Date.now(), updatedAt: Date.now() };
    db.supportTickets.push(ticket);
    await saveDb();
    return sendJson(res, 201, ticket);
  }
  if (method === 'GET' && pathname === '/api/support/mine') {
    const u = needAuth(); if (!u) return;
    const list = u.role === 'manager' ? db.supportTickets : (db.supportTickets || []).filter(t => t.userId === u.id);
    return sendJson(res, 200, [...list].sort((a,b)=>b.createdAt-a.createdAt));
  }
  if (method === 'POST' && pathname.startsWith('/api/support/') && pathname.endsWith('/reply')) {
    const u = needAuth(); if (!u) return;
    const id = pathname.split('/')[3];
    const ticket = (db.supportTickets || []).find(t => t.id === id);
    if (!ticket) return sendErr(res, 404, 'Chamado não encontrado.');
    if (u.role !== 'manager' && ticket.userId !== u.id) return sendErr(res, 403, 'sem permissão');
    const text = String((body && body.text) || '').trim();
    if (!text) return sendErr(res, 400, 'Escreva a resposta.');
    ticket.messages.push({ fromUserId: u.id, fromRole: u.role, text: text.slice(0, 2000), createdAt: Date.now() });
    ticket.status = u.role === 'manager' ? 'answered' : 'open';
    ticket.updatedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, ticket);
  }
  // Gestora: cupons, bonus, voucher, saque, suporte (decisao)
  if (method === 'POST' && pathname === '/api/manager/coupons') {
    const u = needRole(['manager']); if (!u) return;
    const b = body || {};
    const code = String(b.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code) return sendErr(res, 400, 'Informe o código do cupom.');
    if ((db.coupons || []).some(c => c.code === code && c.active)) return sendErr(res, 409, 'Já existe cupom ativo com esse código.');
    if (!['pct','amount'].includes(b.kind) || !(Number(b.value) > 0)) return sendErr(res, 400, 'Informe desconto em % ou R$.');
    const coupon = { id: nextId('cup'), code, kind: b.kind, value: Number(b.value),
      firstShiftOnly: !!b.firstShiftOnly, maxUses: b.maxUses ? Number(b.maxUses) : null,
      validUntil: b.validUntil ? Date.parse(b.validUntil) : null, usedCount: 0, active: true, createdAt: Date.now() };
    db.coupons.push(coupon); await saveDb();
    return sendJson(res, 201, coupon);
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/coupons/') && pathname.endsWith('/deactivate')) {
    const u = needRole(['manager']); if (!u) return;
    const c = (db.coupons || []).find(x => x.id === pathname.split('/')[4]);
    if (!c) return sendErr(res, 404, 'Cupom não encontrado.');
    c.active = false; await saveDb(); return sendJson(res, 200, c);
  }
  if (method === 'POST' && pathname === '/api/manager/bonus-rules') {
    const u = needRole(['manager']); if (!u) return;
    const b = body || {};
    if (!['weekend','night','holiday','period','always'].includes(b.kind)) return sendErr(res, 400, 'Tipo de bônus inválido.');
    if (!(Number(b.amount) > 0)) return sendErr(res, 400, 'Informe o valor do bônus.');
    const rule = { id: nextId('bon'), kind: b.kind, label: String(b.label || '').slice(0, 80),
      amount: round2(Number(b.amount)), region: String(b.region || '').slice(0, 80),
      from: b.from || null, to: b.to || null, dates: Array.isArray(b.dates) ? b.dates : [],
      active: true, createdAt: Date.now() };
    db.bonusRules.push(rule); await saveDb();
    return sendJson(res, 201, rule);
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/bonus-rules/') && pathname.endsWith('/deactivate')) {
    const u = needRole(['manager']); if (!u) return;
    const r = (db.bonusRules || []).find(x => x.id === pathname.split('/')[4]);
    if (!r) return sendErr(res, 404, 'Bônus não encontrado.');
    r.active = false; await saveDb(); return sendJson(res, 200, r);
  }
  if (method === 'POST' && pathname === '/api/manager/vouchers') {
    const u = needRole(['manager']); if (!u) return;
    const fam = findUserById(body && body.familyId);
    if (!fam || fam.role !== 'family' || fam.deletedAt) return sendErr(res, 404, 'Família não encontrada.');
    const v = grantVoucher(fam.id, 'gestora', String((body && body.note) || 'Voucher de 1 plantão grátis dado pela Prepara Téc.').slice(0, 200),
      body && body.validityDays);
    db.messages.push({ id: nextId('m'), orderId: null, toUserId: fam.id, fromUserId: u.id, fromRole: 'manager',
      text: '🎁 Você ganhou um voucher de 1 plantão grátis! Use no próximo pedido, dentro da validade.', kind: 'system', createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 201, { ...v, familyName: fam.name });
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/vouchers/') && pathname.endsWith('/revoke')) {
    const u = needRole(['manager']); if (!u) return;
    const v = (db.vouchers || []).find(x => x.id === pathname.split('/')[4]);
    if (!v) return sendErr(res, 404, 'Voucher não encontrado.');
    if (v.status === 'available') v.status = 'revoked';
    await saveDb(); return sendJson(res, 200, v);
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/withdraw-requests/')) {
    const u = needRole(['manager']); if (!u) return;
    const parts = pathname.split('/');
    const rec = (db.withdrawRequests || []).find(x => x.id === parts[4]);
    if (!rec) return sendErr(res, 404, 'Pedido de saque não encontrado.');
    if (rec.status !== 'pending') return sendErr(res, 409, 'Este pedido já foi decidido.');
    if (pathname.endsWith('/reject')) {
      rec.status = 'rejected'; rec.decidedAt = Date.now(); rec.note = String((body && body.note) || '');
      await saveDb(); return sendJson(res, 200, rec);
    }
    if (pathname.endsWith('/approve')) {
      const cg = findUserById(rec.userId);
      if (withdrawLocks.has(rec.userId)) return sendErr(res, 409, 'Já existe um saque sendo processado para esta pessoa.');
      const wNow = walletSummary(rec.userId);
      const otherReserved = (db.withdrawRequests || []).filter(x => x.id !== rec.id && x.userId === rec.userId && ['pending','approved','processing'].includes(x.status)).reduce((a,x)=>a+x.amount,0);
      if (rec.amount > round2(wNow.available - otherReserved)) return sendErr(res, 400, 'Saldo insuficiente para aprovar este saque agora.');
      rec.status = 'processing'; withdrawLocks.add(rec.userId);
      try { await saveDb(); } // 'processing' gravado antes do Pix: restart nao repaga
      catch (e) { rec.status = 'pending'; withdrawLocks.delete(rec.userId); return sendErr(res, 502, 'Não foi possível registrar o saque antes do Pix. Tente de novo.'); }
      let transfer = null, payError = null;
      if (pagamentoReal() && cg) {
        try { transfer = await asaasPixWithdraw(cg, rec.amount, rec.pixKey); }
        catch (e) { payError = e.message; }
      }
      withdrawLocks.delete(rec.userId);
      if (payError) {
        rec.status = 'pending'; rec.decidedAt = null;
        rec.note = 'Pix não saiu: ' + payError + ' Confira e aprove de novo.';
        await saveDb(); return sendJson(res, 502, rec);
      }
      rec.status = 'paid'; rec.decidedAt = Date.now(); rec.transferId = transfer ? transfer.id : null;
      rec.note = pagamentoReal() ? 'Pix enviado.' : 'Aprovado no app (sem provedor real conectado).';
      db.walletEntries.push({ id: nextId('w'), userId: rec.userId, orderId: null, type: 'withdraw', amount: rec.amount,
        status: 'done', pixKey: rec.pixKey, transferId: rec.transferId, kind: 'withdraw_request', createdAt: Date.now() });
      await saveDb(); return sendJson(res, 200, rec);
    }
    return sendErr(res, 404, 'rota não encontrada');
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/support/') && pathname.endsWith('/decide')) {
    const u = needRole(['manager']); if (!u) return;
    const ticket = (db.supportTickets || []).find(t => t.id === pathname.split('/')[4]);
    if (!ticket) return sendErr(res, 404, 'Chamado não encontrado.');
    if (ticket.status === 'closed' || ticket.decision) return sendErr(res, 409, 'Este chamado já foi decidido.');
    const decision = body && body.decision;
    const amount = round2(Number((body && body.amount) || 0));
    const note = String((body && body.note) || '').slice(0, 500);
    if (!['credit','refund','deny'].includes(decision)) return sendErr(res, 400, 'Decida: crédito, estorno ou negar.');
    const order = ticket.orderId ? findOrder(ticket.orderId) : null;
    if (decision === 'credit') {
      if (!(amount > 0)) return sendErr(res, 400, 'Informe o valor do crédito.');
      addFamilyCredit(ticket.userId, amount, ticket.orderId, 'Suporte: ' + ticket.subject);
    } else if (decision === 'refund') {
      if (!(amount > 0)) return sendErr(res, 400, 'Informe o valor do estorno.');
      if (pagamentoReal() && order && order.payment && order.payment.chargeId) {
        try { await asaasRequest('POST', '/payments/' + order.payment.chargeId + '/refund', { value: amount, description: 'CuidaGo suporte: ' + ticket.subject }); }
        catch (e) { return sendErr(res, 502, 'Estorno não concluído no Asaas: ' + e.message); }
      } else {
        addFamilyCredit(ticket.userId, amount, ticket.orderId, 'Suporte (estorno virou crédito, sem cobrança real): ' + ticket.subject);
      }
    }
    ticket.decision = { decision, amount: decision === 'deny' ? 0 : amount, note, decidedAt: Date.now() };
    ticket.status = 'closed'; ticket.updatedAt = Date.now();
    ticket.messages.push({ fromUserId: u.id, fromRole: 'manager',
      text: decision === 'deny' ? ('Decisão da Gestora: pedido negado. ' + note)
        : ('Decisão da Gestora: ' + (decision === 'credit' ? 'crédito no app' : 'estorno') + ' de R$ ' + amount.toFixed(2).replace('.', ',') + '. ' + note),
      createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 200, ticket);
  }
  // ---- 14 Cuidadores online perto agora + lista de espera -------------------
  if (method === 'POST' && pathname === '/api/family/nearby') {
    const u = needRole(['family']); if (!u) return;
    let lat = body && body.lat != null ? Number(body.lat) : null;
    let lng = body && body.lng != null ? Number(body.lng) : null;
    if (!isFinite(lat) || !isFinite(lng)) {
      const addr = body && body.address;
      const geo = addr ? await geocode(addressString(addr)) : null;
      if (!geo) return sendErr(res, 400, 'Não localizamos esse endereço no mapa. Use o botão de GPS ou confira rua, número, bairro e cidade.');
      lat = geo.lat; lng = geo.lng;
    }
    return sendJson(res, 200, nearbyCaregivers(lat, lng));
  }
  if (method === 'POST' && pathname === '/api/family/waitlist') {
    const u = needRole(['family']); if (!u) return;
    const neighborhood = String((body && body.neighborhood) || '').slice(0, 80);
    const city = String((body && body.city) || '').slice(0, 80);
    if (!city && !neighborhood) return sendErr(res, 400, 'Informe o bairro/cidade para a lista de espera.');
    const existing = (db.waitlist || []).find(w => w.familyId === u.id && normTxt(w.city) === normTxt(city) && normTxt(w.neighborhood) === normTxt(neighborhood) && !w.notifiedAt);
    if (existing) return sendJson(res, 200, { ok: true, waitlist: existing, note: 'Você já está na lista de espera desta região.' });
    const rec = { id: nextId('wait'), familyId: u.id, neighborhood, city,
      lat: body && body.lat != null && isFinite(Number(body.lat)) ? Number(body.lat) : null,
      lng: body && body.lng != null && isFinite(Number(body.lng)) ? Number(body.lng) : null,
      createdAt: Date.now(), notifiedAt: null };
    db.waitlist.push(rec);
    await saveDb();
    return sendJson(res, 201, { ok: true, waitlist: rec,
      note: 'Você entrou na lista de espera de ' + ([neighborhood, city].filter(Boolean).join(', ')) + '. Sem promessa de prazo: a Gestora vê sua região em Finanças e divulga onde falta cuidador.' });
  }
  // ---- 23 Lojinha PROPRIA da Prepara Tec (sem parceiro/comissao) ------------
  if (method === 'GET' && pathname === '/api/shop') {
    const u = needAuth(); if (!u) return;
    if (expireShopOrders()) await saveDb();
    const cfg = shopConfig();
    const list = (db.shopProducts || []).filter(pr => u.role === 'manager' || (cfg.enabled && shopProductVisible(pr)));
    const mine = (db.shopOrders || []).filter(o => o.userId === u.id)
      .sort((a,b)=>b.createdAt-a.createdAt).slice(0, 30).map(o => shopOrderView(o, u));
    return sendJson(res, 200, { enabled: cfg.enabled, config: cfg, deliveryConfig: u.role === 'manager' ? deliveryConfig() : { minFee: deliveryConfig().minFee, carMinFee: deliveryConfig().carMinFee }, motoExamples: deliveryExamples().map(e=>({km:e.km,minutes:e.minutes,price:e.price})), carExamples: deliveryExamples('car').map(e=>({km:e.km,minutes:e.minutes,price:e.price})),
      products: list.sort((a,b)=>b.createdAt-a.createdAt).map(pr => shopProductView(pr, u)),
      myOrders: mine,
      note: 'Lojinha da Prepara Téc: você paga Pix ou cartão aqui no app, igual aos plantões. Retire no local sem taxa ou peça entrega com taxa.' });
  }
  if (method === 'GET' && pathname === '/api/shop/orders') {
    const u = needAuth(); if (!u) return;
    if (expireShopOrders()) await saveDb();
    const list = u.role === 'manager' ? (db.shopOrders || []) : (db.shopOrders || []).filter(o => o.userId === u.id);
    for (const o of list) if (o.status === 'awaiting_payment') await refreshShopPaymentStatus(o);
    return sendJson(res, 200, list.sort((a,b)=>b.createdAt-a.createdAt).map(o => shopOrderView(o, u)));
  }
  if (method === 'POST' && pathname === '/api/shop/delivery-quote') {
    const u = needRole(['family','caregiver','manager']); if (!u) return;
    const b = body || {};
    const address = cleanAddress(b.address);
    if (!address) return sendErr(res, 400, 'Informe rua e cidade para calcular a entrega pela distância.');
    const vehicle = ['loja','moto','car'].includes(b.deliveryVehicle) ? b.deliveryVehicle : 'loja';
    const subtotal = Math.max(0, round2(Number(b.subtotal) || 0));
    const quote = await calculateShopDelivery(subtotal, address, vehicle);
    return sendJson(res, 200, { deliveryFee: quote.deliveryFee, distanceKm: quote.distanceKm,
      locality: quote.locality, estimated: quote.estimated, note: quote.note, vehicle });
  }
  if (method === 'POST' && pathname === '/api/shop/checkout') {
    const u = needRole(['family','caregiver']); if (!u) return;
    if (facePhotoError(u)) return sendErr(res, 403, facePhotoError(u), { field: 'photo', needsFacePhoto: true });
    if (expireShopOrders()) await saveDb();
    const cfg = shopConfig();
    if (!cfg.enabled) return sendErr(res, 409, 'A lojinha ainda não está aberta. Quando a Gestora cadastrar produtos, ela abre aqui.');
    const b = body || {};
    const fulfillment = b.fulfillment === 'delivery' ? 'delivery' : 'pickup';
    if (fulfillment === 'pickup' && !cfg.pickupEnabled) return sendErr(res, 409, 'A retirada no local está desativada no momento. Escolha entrega.');
    if (fulfillment === 'delivery' && !cfg.deliveryEnabled) return sendErr(res, 409, 'A entrega está desativada no momento. Escolha retirar no local.');
    const paymentMethod = ['pix','card'].includes(b.paymentMethod) ? b.paymentMethod : null;
    if (!paymentMethod) return sendErr(res, 400, 'Escolha pagar com Pix ou cartão.');
    const rawItems = Array.isArray(b.items) ? b.items : [];
    if (!rawItems.length) return sendErr(res, 400, 'Seu carrinho está vazio.');
    const merged = new Map();
    for (const it of rawItems) {
      const pid = String((it && it.productId) || '');
      const qty = Math.min(99, Math.max(0, Math.round(Number(it && it.quantity) || 0)));
      if (!pid || qty < 1) continue;
      merged.set(pid, (merged.get(pid) || 0) + qty);
    }
    if (!merged.size) return sendErr(res, 400, 'Seu carrinho está vazio.');
    const items = [];
    let subtotal = 0;
    for (const [pid, qty] of merged) {
      const prod = (db.shopProducts || []).find(pr => pr.id === pid && shopProductVisible(pr));
      if (!prod) return sendErr(res, 404, 'Um produto do carrinho não está mais na lojinha. Atualize a página.');
      const avail = shopStockAvailable(prod);
      if (qty > avail) return sendErr(res, 409, 'Estoque insuficiente de "' + prod.name + '": restam ' + avail + ' disponível(is). Ajuste a quantidade.');
      items.push({ productId: prod.id, name: prod.name, size: prod.size || '',
        packageSize: cleanPackageSize(prod.packageSize), weightKg: cleanWeightKg(prod.weightKg),
        unitPrice: round2(prod.price), quantity: qty, lineTotal: round2(prod.price * qty) });
      subtotal = round2(subtotal + prod.price * qty);
    }
    let address = null;
    if (fulfillment === 'delivery') {
      const a = b.address || {};
      const street = String(a.street || '').trim().slice(0, 200);
      const city = String(a.city || '').trim().slice(0, 100);
      if (!street || !city) return sendErr(res, 400, 'Para entrega, informe rua/numero e cidade.');
      address = { street, number: String(a.number || '').trim().slice(0, 30),
        neighborhood: String(a.neighborhood || '').trim().slice(0, 100), city,
        complement: String(a.complement || '').trim().slice(0, 120),
        lat: null, lng: null };
    }
    const suggestion = packageSuggestion(items);
    const deliveryVehicle = fulfillment === 'delivery'
      ? (['moto','car'].includes(b.deliveryVehicle) ? b.deliveryVehicle : 'loja') : null;
    let pickupSchedule = null;
    if (fulfillment === 'pickup') {
      const cleanSchedule = cleanPickupSchedule(b);
      if (cleanSchedule.error) return sendErr(res, 400, cleanSchedule.error);
      pickupSchedule = cleanSchedule.schedule;
    }
    let pickupGeo = null, distanceKm = null, deliveryFee = 0, deliveryQuote = null;
    if (fulfillment === 'delivery') {
      deliveryQuote = await calculateShopDelivery(subtotal, address, deliveryVehicle);
      pickupGeo = deliveryQuote.pickupGeo;
      distanceKm = deliveryQuote.distanceKm;
      deliveryFee = deliveryQuote.deliveryFee;
      if (deliveryQuote.dropoffAddress) address = deliveryQuote.dropoffAddress;
    }
    // Recheck de estoque SINCRONO (houve await do frete): sem await ate o push.
    for (const it of items) {
      const prod = (db.shopProducts || []).find(pr => pr.id === it.productId && shopProductVisible(pr));
      if (!prod) return sendErr(res, 404, 'Um produto do carrinho não está mais na lojinha. Atualize a página.');
      const avail = shopStockAvailable(prod);
      if (it.quantity > avail) return sendErr(res, 409, 'Estoque insuficiente de "' + prod.name + '": restam ' + avail + ' disponível(is). Ajuste a quantidade.');
    }
    const total = round2(subtotal + deliveryFee);
    const orderId = nextId('shopord');
    const credit = reserveAppCredit(u.id, total, { shopOrderId: orderId });
    const order = { id: orderId, userId: u.id, role: u.role, items,
      subtotal, deliveryFee, freeDelivery: fulfillment === 'delivery' && deliveryFee === 0,
      deliveryVehicle, distanceKm, pickupGeo,
      deliveryLocality: deliveryQuote ? deliveryQuote.locality : null,
      deliveryFeeNote: deliveryQuote ? deliveryQuote.note : null,
      deliveryEstimated: deliveryQuote ? deliveryQuote.estimated : false,
      pickupSchedule, pickupDate: pickupSchedule ? pickupSchedule.date : null,
      pickupTime: pickupSchedule ? pickupSchedule.time : null,
      packageSize: suggestion.packageSize, weightKg: suggestion.totalWeightKg,
      suggestedVehicle: suggestion.suggestedVehicle, suggestionReason: suggestion.suggestionReason,
      total, creditApplied: credit.creditApplied, chargeAmount: credit.chargeAmount, creditRestored: false,
      rateSnapshot: makeRateSnapshot({ housePct: null, baseAmount: subtotal,
        commissionAmount: subtotal, receiverAmount: 0,
        components: [{ label: 'lojinha (receita própria)', pct: 100, baseAmount: subtotal,
          commissionAmount: subtotal, receiverAmount: 0 }],
        note: deliveryFee > 0 ? 'entrega cobrada à parte' : null }),
      fulfillment, address, pickupAddress: fulfillment === 'pickup' ? cfg.pickupAddress : null,
      note: String(b.note || '').slice(0, 500), paymentMethod,
      status: 'awaiting_payment', paymentExpiresAt: Date.now() + 30 * 60000,
      payment: null, paymentError: null, pixUnavailable: false,
      stockDecremented: false, history: [{ status: 'awaiting_payment', at: Date.now(), note: 'Pedido criado, aguardando pagamento.' }],
      createdAt: Date.now(), paidAt: null };
    stampServiceContract(order,'loja',null); db.shopOrders.push(order);
    if (credit.chargeAmount <= 0) {
      order.payment = { provider: 'credito', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null };
      markShopOrderPaid(order, 'credito');
    } else if (pagamentoReal()) {
      try { await createShopCharge(order, u); }
      catch (e) {
        if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; }
        else order.paymentError = 'Cobrança não gerada: ' + e.message + ' Toque em tentar de novo ou pague com cartão.';
      }
    } else {
      order.payment = { provider: 'simulado', status: 'pending', amount: credit.chargeAmount, invoiceUrl: null,
        pixPayload: null, pixQrImage: null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
    }
    await saveDb();
    return sendJson(res, 201, { order: shopOrderView(order, u), creditBalance: familyCreditBalance(u.id),
      note: order.paymentError || 'Pague para confirmar o pedido. O estoque só baixa depois do pagamento confirmado.' });
  }
  const mShopOrder = pathname.match(/^\/api\/shop\/orders\/([^/]+)(?:\/(payment-check|payment-retry|cancel))?$/);
  if (mShopOrder && method === 'POST') {
    const u = needAuth(); if (!u) return;
    const order = (db.shopOrders || []).find(o => o.id === mShopOrder[1]);
    if (!order) return sendErr(res, 404, 'Pedido da lojinha não encontrado.');
    if (u.role !== 'manager' && order.userId !== u.id) return sendErr(res, 403, 'Este pedido não é seu.');
    const action = mShopOrder[2];
    if (expireShopOrders()) await saveDb();
    if (action === 'payment-check') {
      if (!pagamentoReal() && order.status === 'awaiting_payment') markShopOrderPaid(order, 'simulado');
      else await refreshShopPaymentStatus(order, true);
      await saveDb();
      return sendJson(res, 200, { order: shopOrderView(order, u) });
    }
    if (action === 'payment-retry') {
      if (order.status !== 'awaiting_payment' && order.status !== 'expired_unpaid') {
        return sendErr(res, 409, 'Este pedido já foi pago ou encerrado.');
      }
      // Revalida estoque antes de reabrir (reserva antiga pode ter expirado).
      for (const it of order.items) {
        const prod = (db.shopProducts || []).find(pr => pr.id === it.productId);
        if (!prod || !shopProductVisible(prod)) return sendErr(res, 409, 'Um produto deste pedido não está mais na lojinha.');
        if (it.quantity > shopStockAvailable(prod) + (order.status === 'awaiting_payment' ? it.quantity : 0)) {
          return sendErr(res, 409, 'Estoque insuficiente de "' + prod.name + '" agora. Faça um novo pedido com quantidade menor.');
        }
      }
      const wantMethod = body && ['pix','card'].includes(body.method) ? body.method : null;
      if ((wantMethod && wantMethod !== order.paymentMethod) || (order.payment && order.payment.status === 'declined')) {
        try {
          const g = await guardChargeReplacement(order.payment);
          if (g.confirmed) { order.payment.paidChargeId = order.payment.chargeId; markShopOrderPaid(order, 'conferencia'); await saveDb(); return sendJson(res, 200, { order: shopOrderView(order, u), note: '✅ Pagamento já estava confirmado — pedido liberado, sem pagar de novo.' }); }
        } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
        const prevPayment = order.payment;
        order.payment = null;
        if (prevPayment && prevPayment.chargeId) order._prevChargeIds = [...new Set([...(order._prevChargeIds || []), prevPayment.chargeId])];
        if (wantMethod) order.paymentMethod = wantMethod;
      }
      if (order.creditRestored) {
        if (order.payment && order.payment.chargeId) {
          try {
            const g = await guardChargeReplacement(order.payment);
            if (g.confirmed) { order.payment.paidChargeId = order.payment.chargeId; markShopOrderPaid(order, 'conferencia'); await saveDb(); return sendJson(res, 200, { order: shopOrderView(order, u), note: '✅ Pagamento já estava confirmado — pedido liberado, sem pagar de novo.' }); }
          } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
          order._prevChargeIds = [...new Set([...(order._prevChargeIds || []), order.payment.chargeId])];
        }
        const credit = reserveAppCredit(order.userId, order.total, { shopOrderId: order.id });
        order.creditApplied = credit.creditApplied; order.chargeAmount = credit.chargeAmount; order.creditRestored = false;
        order.payment = null;
      }
      order.status = 'awaiting_payment';
      order.paymentExpiresAt = Date.now() + 30 * 60000;
      order.paymentError = null; order.pixUnavailable = false;
      if (payableAmount(order) <= 0) {
        order.payment = { provider: 'credito', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null };
        markShopOrderPaid(order, 'credito');
      } else if (!pagamentoReal()) {
        if (!order.payment) order.payment = { provider: 'simulado', status: 'pending', amount: payableAmount(order), createdAt: Date.now(), paidAt: null };
      } else if (!order.payment || !order.payment.chargeId) {
        try { await createShopCharge(order, findUserById(order.userId) || u); if (order.payment && order._prevChargeIds) { order.payment.previousChargeIds = order._prevChargeIds; delete order._prevChargeIds; } }
        catch (e) {
          if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; }
          else order.paymentError = 'Não foi possível gerar a cobrança: ' + e.message + ' Tente de novo ou pague com cartão.';
        }
      }
      await saveDb();
      return sendJson(res, 200, { order: shopOrderView(order, u) });
    }
    if (action === 'cancel') {
      const lockKey = 'shop-cancel:' + order.id;
      if (paymentLocks.has(lockKey)) return sendErr(res, 409, 'Cancelamento já em processamento. Aguarde.');
      paymentLocks.add(lockKey);
      try {
      if (order.status !== 'awaiting_payment' && order.status !== 'expired_unpaid') {
        return sendErr(res, 409, 'Pedido já pago: fale com a Gestora pelo suporte para cancelar/estornar.');
      }
      // Best-effort: reconfere se pagou agora e apaga a cobranca nao paga,
      // p/ nao confirmar depois do cancelamento. Falha no Asaas nao trava.
      if (pagamentoReal() && order.payment && order.payment.chargeId
          && !['paid', 'credited', 'refunded'].includes(order.payment.status)) {
        try { await refreshShopPaymentStatus(order, true); } catch (e) { /* segue o cancelamento */ }
        if ((order.status !== 'awaiting_payment' && order.status !== 'expired_unpaid')
            || ['paid', 'credited'].includes(order.payment.status)) {
          return sendErr(res, 409, 'Pedido já pago: fale com a Gestora pelo suporte para cancelar/estornar.');
        }
        try { await asaasRequest('DELETE', '/payments/' + order.payment.chargeId); } catch (e) { /* se confirmar depois, vira credito */ }
      }
      restoreAppCredit(order, order.userId, 'Crédito devolvido: lojinha cancelada sem pagamento');
      order.status = 'cancelled';
      order.history = order.history || [];
      order.history.push({ status: 'cancelled', at: Date.now(), note: 'Cancelado sem pagamento; reserva de estoque liberada.' });
      await saveDb();
      return sendJson(res, 200, { order: shopOrderView(order, u), note: 'Pedido cancelado. Nada foi cobrado e o estoque voltou a ficar disponível.' });
      } finally { paymentLocks.delete(lockKey); }
    }
  }
  if (method === 'POST' && pathname === '/api/manager/shop/products') {
    const u = needRole(['manager']); if (!u) return;
    const b = body || {};
    const name = String(b.name || '').trim().slice(0, 160);
    const size = String(b.size || '').trim().slice(0, 80);
    const price = round2(Number(b.price));
    const stock = Math.max(0, Math.min(100000, Math.round(Number(b.stock) || 0)));
    const photo = String(b.photo || '').trim();
    if (!name) return sendErr(res, 400, 'Informe o nome do produto.');
    if (!(price > 0)) return sendErr(res, 400, 'Informe o preço do produto.');
    if (photo && !(/^(https:\/\/|data:image\/)/i.test(photo)) || photo.length > 3 * 1024 * 1024) return sendErr(res, 400, 'Foto inválida: use link https ou foto menor.');
    if (/home\s*care/i.test(name + ' ' + String(b.description || ''))) {
      return sendErr(res, 400, 'Produto/serviço de home care concorrente não entra na lojinha.');
    }
    const prod = { id: nextId('prod'), name, size, packageSize: cleanPackageSize(b.packageSize), weightKg: cleanWeightKg(b.weightKg), price, stock,
      photo: photo || null, description: String(b.description || '').slice(0, 600),
      category: String(b.category || 'Cuidado do idoso').slice(0, 80), icon: String(b.icon || '🛒').slice(0, 8),
      promoLabel: String(b.promoLabel || '').slice(0, 80),
      compareAtPrice: Number(b.compareAtPrice) > price ? round2(Number(b.compareAtPrice)) : null,
      featured: !!b.featured, adEnabled: b.adEnabled !== false,
      active: b.active !== false && !!photo, createdAt: Date.now(), updatedAt: Date.now() };
    db.shopProducts.push(prod);
    // Cadastrar produto ativo e a acao explicita da Gestora que abre a loja.
    if (prod.active) { db.settings.shop.enabled = true; db.settings.shop.activatedByManager = true; }
    await saveDb();
    return sendJson(res, 201, shopProductView(prod, u));
  }
  const mShopProd = pathname.match(/^\/api\/manager\/shop\/products\/([^/]+)\/(update|deactivate|activate)$/);
  if (method === 'POST' && mShopProd) {
    const u = needRole(['manager']); if (!u) return;
    const prod = (db.shopProducts || []).find(pr => pr.id === mShopProd[1]);
    if (!prod) return sendErr(res, 404, 'Produto não encontrado.');
    const b = body || {};
    if (mShopProd[2] === 'deactivate') prod.active = false;
    else if (mShopProd[2] === 'activate') { if (!prod.photo) return sendErr(res, 409, 'Coloque a foto original do produto primeiro. Sem a sua foto, ele não aparece para o cliente.'); prod.active = true; db.settings.shop.enabled = true; db.settings.shop.activatedByManager = true; }
    else {
      if (b.name != null) prod.name = String(b.name).trim().slice(0, 160) || prod.name;
      if (b.size != null) prod.size = String(b.size).trim().slice(0, 80);
      if (b.packageSize != null) prod.packageSize = cleanPackageSize(b.packageSize);
      if (b.weightKg != null) prod.weightKg = cleanWeightKg(b.weightKg);
      if (b.description != null) prod.description = String(b.description).slice(0, 600);
      if (b.price != null) { const price = round2(Number(b.price)); if (!(price > 0)) return sendErr(res, 400, 'Informe o preço do produto.'); prod.price = price; }
      if (b.stock != null) prod.stock = Math.max(0, Math.min(100000, Math.round(Number(b.stock) || 0)));
      if (b.photo != null) {
        const photo = String(b.photo || '').trim();
        if (photo && !(/^(https:\/\/|data:image\/)/i.test(photo)) || photo.length > 3 * 1024 * 1024) return sendErr(res, 400, 'Foto inválida: use link https ou foto menor.');
        prod.photo = photo || null;
      }
      if (b.category != null) prod.category = String(b.category || 'Cuidado do idoso').slice(0, 80);
      if (b.icon != null) prod.icon = String(b.icon || '🛒').slice(0, 8);
      if (b.promoLabel != null) prod.promoLabel = String(b.promoLabel || '').slice(0, 80);
      if (b.compareAtPrice != null) prod.compareAtPrice = Number(b.compareAtPrice) > prod.price ? round2(Number(b.compareAtPrice)) : null;
      if (b.featured != null) prod.featured = !!b.featured;
      if (b.adEnabled != null) prod.adEnabled = !!b.adEnabled;
      if (b.active != null) { if (b.active && !prod.photo) return sendErr(res, 409, 'Coloque a foto original do produto primeiro. Sem a sua foto, ele não aparece para o cliente.'); prod.active = !!b.active; }
      if (/home\s*care/i.test(prod.name + ' ' + (prod.description || ''))) return sendErr(res, 400, 'Produto/serviço de home care concorrente não entra na lojinha.');
      if (prod.active) { db.settings.shop.enabled = true; db.settings.shop.activatedByManager = true; }
    }
    prod.updatedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, shopProductView(prod, u));
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/shop/orders/') && pathname.endsWith('/status')) {
    const u = needRole(['manager']); if (!u) return;
    const order = (db.shopOrders || []).find(o => o.id === pathname.split('/')[5]);
    if (!order) return sendErr(res, 404, 'Pedido da lojinha não encontrado.');
    const next = String((body && body.status) || '');
    const lockKey = 'shop-cancel:' + order.id;
    if (next === 'cancelled' && paymentLocks.has(lockKey)) return sendErr(res, 409, 'Cancelamento já em processamento. Aguarde.');
    if (next === 'cancelled') paymentLocks.add(lockKey);
    try {
    const allowed = {
      paid: ['preparing', 'ready_pickup', 'out_for_delivery', 'cancelled'],
      preparing: ['ready_pickup', 'out_for_delivery', 'cancelled'],
      ready_pickup: ['delivered', 'cancelled'],
      out_for_delivery: ['delivered', 'cancelled'],
    };
    if (!(allowed[order.status] || []).includes(next)) {
      return sendErr(res, 409, 'Não dá para ir de "' + (SHOP_STATUS_LABEL[order.status] || order.status) + '" para "' + (SHOP_STATUS_LABEL[next] || next) + '".');
    }
    if (next === 'ready_pickup' && order.fulfillment !== 'pickup') return sendErr(res, 409, 'Este pedido é de entrega, não de retirada.');
    if (next === 'out_for_delivery' && order.fulfillment !== 'delivery') return sendErr(res, 409, 'Este pedido é de retirada, não de entrega.');
    if (['moto','car'].includes(order.deliveryVehicle) && ['out_for_delivery','delivered'].includes(next)) {
      return sendErr(res, 409, 'Entrega de ' + (order.deliveryVehicle === 'car' ? 'carro' : 'moto') + ': quem confirma coleta/entrega com foto é o ' + (order.deliveryVehicle === 'car' ? 'motorista' : 'motoqueiro') + ' na corrida.');
    }
    if (next === 'cancelled' && order.deliveryOrderId) {
      const ride = (db.deliveryOrders || []).find(o => o.id === order.deliveryOrderId);
      if (ride && ['collected','delivered'].includes(ride.status)) return sendErr(res, 409, 'A corrida já coletou/entregou. Resolva pelo suporte.');
      if (ride && ride.status !== 'cancelled') { ride.status = 'cancelled'; ride.history.push({ status: 'cancelled', at: Date.now(), note: 'Pedido da lojinha cancelado pela Gestora.' }); }
    }
    if (next === 'cancelled') {
      // Cancelar pedido pago: estorna no Asaas (se real) e devolve estoque.
      if (pagamentoReal() && order.payment && order.payment.chargeId && order.payment.status === 'paid' && payableAmount(order) > 0) {
        try { await asaasRequest('POST', '/payments/' + order.payment.chargeId + '/refund', { value: payableAmount(order), description: 'CuidaGo lojinha: pedido cancelado pela Gestora' }); }
        catch (e) { return sendErr(res, 502, 'Estorno não concluído no Asaas: ' + e.message + ' O pedido continua como estava.'); }
      }
      restoreAppCredit(order, order.userId, 'Crédito devolvido: lojinha cancelada');
      if (order.stockDecremented) {
        for (const it of order.items) {
          const prod = (db.shopProducts || []).find(pr => pr.id === it.productId);
          if (prod) prod.stock = Math.max(0, Math.floor(Number(prod.stock) || 0) + (it.quantity || 0));
        }
        order.stockDecremented = false;
      }
      if (order.payment) order.payment.status = 'refunded';
    }
    order.status = next;
    order.history = order.history || [];
    order.history.push({ status: next, at: Date.now(), note: String((body && body.note) || '').slice(0, 300) });
    const msgs = {
      preparing: '🧺 Seu pedido da lojinha está sendo separado.',
      ready_pickup: '✅ Seu pedido da lojinha está pronto para retirada em ' + shopConfig().pickupAddress + '.',
      out_for_delivery: '🛵 Seu pedido da lojinha saiu para entrega.',
      delivered: order.fulfillment === 'delivery' ? '✅ Pedido da lojinha entregue. Obrigado!' : '✅ Pedido da lojinha retirado. Obrigado!',
      cancelled: 'Pedido da lojinha cancelado pela Gestora. Se já tinha pago, o estorno foi solicitado ao Asaas.',
    };
    shopNotify(order, msgs[next] || ('Status do pedido da lojinha: ' + (SHOP_STATUS_LABEL[next] || next)));
    await saveDb();
    return sendJson(res, 200, { order: shopOrderView(order, u) });
    } finally { if (next === 'cancelled') paymentLocks.delete(lockKey); }
  }
  // ---- CuidaGo Entrega: motoqueiro + farmácias + transporte do cuidador ---
  if (method === 'GET' && pathname === '/api/delivery') {
    const u = needAuth(); if (!u) return;
    if (expireDeliveryOrders()) await saveDb();
    const cfg = deliveryConfig();
    const pharmacies = (db.pharmacies || []).filter(ph => !ph.deletedAt && (u.role === 'manager' || ph.status === 'approved' || ph.ownerUserId === u.id));
    const products = (db.pharmacyProducts || []).filter(pr => {
      const ph = (db.pharmacies || []).find(x => x.id === pr.pharmacyId);
      return ph && (u.role === 'manager' || ph.ownerUserId === u.id || (ph.status === 'approved' && pr.active));
    });
    let mine = [], available = [], pharmacyOrders = [];
    if (u.role === 'family' || u.role === 'caregiver') {
      mine = (db.deliveryOrders || []).filter(o => o.familyId === u.id);
      for (const o of mine) if (o.status === 'awaiting_payment') await refreshDeliveryPaymentStatus(o);
    }
    if (u.role === 'courier' || u.role === 'driver') {
      mine = (db.deliveryOrders || []).filter(o => o.courierId === u.id);
      if (u.approvalStatus === 'approved' && u.online && !transportBackgroundCheckError(u)) {
        available = (db.deliveryOrders || []).filter(o => o.status === 'waiting_courier' && !o.courierId && !extraBlocking(o) && canDrive(u, o.vehicleType || 'moto')
          && !(u.lastLocation && o.pickupAddress && o.pickupAddress.lat != null
            && haversineKm(u.lastLocation.lat, u.lastLocation.lng, o.pickupAddress.lat, o.pickupAddress.lng) > (o.searchRadiusKm || cfg.acceptRadiusKm)));
        // Perto primeiro quando há GPS; sem limitar cidade.
        const loc = u.lastLocation;
        available.sort((a, b) => {
          const da = loc && a.pickupAddress && a.pickupAddress.lat != null ? haversineKm(loc.lat, loc.lng, a.pickupAddress.lat, a.pickupAddress.lng) : 9999;
          const dbk = loc && b.pickupAddress && b.pickupAddress.lat != null ? haversineKm(loc.lat, loc.lng, b.pickupAddress.lat, b.pickupAddress.lng) : 9999;
          return da - dbk || b.createdAt - a.createdAt;
        });
        available = available.map(o => ({ ...deliveryOrderView(o, u),
          pickupDistanceKm: loc && o.pickupAddress && o.pickupAddress.lat != null
            ? Math.round(haversineKm(loc.lat, loc.lng, o.pickupAddress.lat, o.pickupAddress.lng) * 10) / 10 : null }));
      }
    }
    if (u.role === 'pharmacy') {
      const ph = pharmacyOf(u);
      pharmacyOrders = ph ? (db.deliveryOrders || []).filter(o => o.pharmacyId === ph.id) : [];
    }
    if (u.role === 'manager') mine = db.deliveryOrders || [];
    return sendJson(res, 200, {
      config: u.role === 'manager' ? cfg : { minFee: cfg.minFee, carMinFee: cfg.carMinFee, waitFreeMinutes: cfg.waitFreeMinutes, waitPerMinute: cfg.waitPerMinute, waitCapMinutes: cfg.waitCapMinutes, acceptRadiusKm: cfg.acceptRadiusKm, courierAcceptAlertMinutes: cfg.courierAcceptAlertMinutes },
      examples: u.role === 'manager' ? deliveryExamples() : deliveryExamples().map(e=>({km:e.km,minutes:e.minutes,price:e.price})), carExamples: u.role === 'manager' ? deliveryExamples('car') : deliveryExamples('car').map(e=>({km:e.km,minutes:e.minutes,price:e.price})),
      note: 'Encomenda e cuidador podem ir de moto. Idoso só de CARRO, nunca de moto. Não envie dinheiro vivo, joias, armas, drogas ou itens proibidos.',
      pharmacies: pharmacies.sort((a,b)=>b.createdAt-a.createdAt).map(ph => pharmacyView(ph, u)),
      pendingStores: (db.pharmacies || []).filter(ph => !ph.deletedAt && ph.status === 'pending').length,
      products: products.sort((a,b)=>b.createdAt-a.createdAt).map(pr => pharmacyProductView(pr, u)),
      myPharmacy: u.role === 'pharmacy' ? pharmacyView(pharmacyOf(u), u) : null,
      approvalStatus: u.approvalStatus || 'approved',
      hasBackgroundCheck: hasBackgroundCheck(u),
      online: !!u.online && !transportBackgroundCheckError(u),
      myOrders: mine.sort((a,b)=>b.createdAt-a.createdAt).slice(0, 50).map(o => deliveryOrderView(o, u)),
      available,
      pharmacyOrders: pharmacyOrders.sort((a,b)=>b.createdAt-a.createdAt).slice(0, 50).map(o => deliveryOrderView(o, u)),
    });
  }
  if (method === 'POST' && pathname === '/api/delivery/quote') {
    const u = needRole(['family','caregiver']); if (!u) return;
    const pickup = await ensureAddressGeo(cleanAddress(body && body.pickupAddress));
    const dropoff = await ensureAddressGeo(cleanAddress(body && body.dropoffAddress));
    if (!pickup || !dropoff) return sendErr(res, 400, 'Informe endereço de coleta e de entrega com rua e cidade.');
    const distanceKm = deliveryDistanceKm(pickup, dropoff);
    if (distanceKm != null && distanceKm > 80) return sendErr(res, 400, 'Endereço localizado muito longe (' + Math.round(distanceKm) + ' km). Confira rua, número, bairro e cidade — provavelmente o mapa achou outra cidade.');
    const suggestion = packageSuggestion([{ packageSize: body && body.packageSize, weightKg: body && body.weightKg, quantity: 1 }]);
    const vehicleType = body && ['car','moto'].includes(body.vehicleType) ? body.vehicleType : suggestion.suggestedVehicle;
    const baseFee = deliveryFeeFor(distanceKm, vehicleType);
    const roundTrip = !!(body && (body.tripType === 'round_wait' || body.roundTrip));
    const wait = roundTrip ? waitingQuote(body.waitMinutes) : waitingQuote(0);
    const fee = roundTrip ? round2(baseFee * 2 + wait.fee) : baseFee;
    return sendJson(res, 200, { distanceKm, vehicleType, roundTrip, tripType: roundTrip ? 'round_wait' : 'one_way', deliveryFee: fee, oneWayFee: baseFee, waiting: wait, config: { minFee: deliveryConfig().minFee, carMinFee: deliveryConfig().carMinFee, waitFreeMinutes: deliveryConfig().waitFreeMinutes, waitPerMinute: deliveryConfig().waitPerMinute },
      suggestedVehicle: suggestion.suggestedVehicle, suggestionReason: suggestion.suggestionReason,
      packageSize: suggestion.packageSize, weightKg: suggestion.totalWeightKg,
      note: distanceKm == null ? 'Não localizamos um dos endereços no mapa: valor estimado por distância maior. Confira rua, número, bairro e cidade ou toque numa sugestão para pagar o valor certo.' : 'Valor estimado pela distância.' });
  }
  if (method === 'POST' && pathname === '/api/delivery/pharmacy-quote') {
    const u = needRole(['family','caregiver']); if (!u) return;
    const pharmacy = (db.pharmacies || []).find(ph => ph.id === (body && body.pharmacyId) && ph.status === 'approved' && !ph.deletedAt);
    if (!pharmacy) return sendErr(res, 404, 'Farmácia não encontrada ou ainda não aprovada pela Gestora.');
    const fulfillment = ['pharmacy_own','car'].includes(body && body.fulfillment) ? body.fulfillment : 'moto';
    if (fulfillment === 'pharmacy_own') return sendJson(res, 200, { deliveryFee: 0, fulfillment, note: 'Entrega da loja: sem taxa de entrega do CuidaGo.' });
    const pickup = await ensureAddressGeo({ ...pharmacy.address, lat: null, lng: null });
    const dropoff = await ensureAddressGeo(cleanAddress(body && body.dropoffAddress));
    if (!dropoff) return sendErr(res, 400, 'Informe rua e cidade de entrega para ver a taxa.');
    const distanceKm = deliveryDistanceKm(pickup, dropoff);
    const deliveryFee = deliveryFeeFor(distanceKm, fulfillment === 'car' ? 'car' : 'moto');
    return sendJson(res, 200, { deliveryFee, distanceKm, fulfillment,
      note: distanceKm == null ? 'Não localizamos um dos endereços no mapa: taxa estimada por distância maior. Confira o endereço.' : 'Taxa pela distância, separada do preço dos produtos.' });
  }
  if (method === 'POST' && pathname === '/api/delivery/checkout') {
    const u = needRole(['family','caregiver']); if (!u) return;
    if (facePhotoError(u)) return sendErr(res, 403, facePhotoError(u), { field: 'photo', needsFacePhoto: true });
    if (expireDeliveryOrders()) await saveDb();
    const b = body || {};
    const kind = ['pharmacy','errand','caregiver_ride','elderly_ride','person_ride'].includes(b.kind) ? b.kind : null;
    if (!kind) return sendErr(res, 400, 'Tipo de entrega inválido.');
    const paymentMethod = ['pix','card','wallet'].includes(b.paymentMethod) ? b.paymentMethod : null;
    if (!paymentMethod) return sendErr(res, 400, 'Escolha pagar com Pix, cartão' + (kind === 'caregiver_ride' ? ' ou crédito da carteira.' : '.'));
    if (paymentMethod === 'wallet' && kind !== 'caregiver_ride') return sendErr(res, 400, 'Crédito da carteira é só para o transporte do cuidador.');
    const cfg = deliveryConfig();
    let items = [], productSubtotal = 0, productNetSubtotal = 0, pharmacy = null, fulfillment = 'moto';
    let pickupAddress = null, dropoffAddress = null, description = String(b.description || '').slice(0, 600);
    let shiftOrder = null;
    if (kind === 'pharmacy') {
      pharmacy = (db.pharmacies || []).find(ph => ph.id === b.pharmacyId && ph.status === 'approved' && !ph.deletedAt);
      if (!pharmacy) return sendErr(res, 404, 'Farmácia não encontrada ou ainda não aprovada pela Gestora.');
      fulfillment = ['pharmacy_own','car'].includes(b.fulfillment) ? b.fulfillment : 'moto';
      if (fulfillment === 'pharmacy_own' && pharmacy.ownDelivery === false) return sendErr(res, 409, 'Esta farmácia não faz entrega própria. Escolha moto ou carro CuidaGo.');
      if (fulfillment !== 'pharmacy_own' && pharmacy.motoDelivery === false) return sendErr(res, 409, 'Esta farmácia não usa entrega CuidaGo. Escolha entrega da farmácia.');
      const merged = new Map();
      for (const it of (Array.isArray(b.items) ? b.items : [])) {
        const pid = String((it && it.productId) || '');
        const qty = Math.min(99, Math.max(0, Math.round(Number(it && it.quantity) || 0)));
        if (pid && qty > 0) merged.set(pid, (merged.get(pid) || 0) + qty);
      }
      if (!merged.size) return sendErr(res, 400, 'Seu carrinho da farmácia está vazio.');
      for (const [pid, qty] of merged) {
        const pr = (db.pharmacyProducts || []).find(x => x.id === pid && x.pharmacyId === pharmacy.id && x.active);
        if (!pr) return sendErr(res, 404, 'Um produto não está mais nesta farmácia. Atualize a página.');
        const avail = pharmacyStockAvailable(pr);
        if (qty > avail) return sendErr(res, 409, 'Estoque insuficiente de "' + pr.name + '": restam ' + avail + '.');
        const commissionForPrice = cfg.storeCommissionPct; // preco fixo: nao varia por entrega
        const unitNetPrice = storeNetPrice(pr);
        const unitPrice = storeGrossPrice(unitNetPrice, commissionForPrice);
        items.push({ productId: pr.id, name: pr.name, size: pr.size || '', packageSize: cleanPackageSize(pr.packageSize), weightKg: cleanWeightKg(pr.weightKg),
          unitNetPrice, unitPrice, quantity: qty,
          lineNetTotal: round2(unitNetPrice * qty), lineTotal: round2(unitPrice * qty) });
        productNetSubtotal = round2(productNetSubtotal + unitNetPrice * qty);
        productSubtotal = round2(productSubtotal + unitPrice * qty);
      }
      pickupAddress = await ensureAddressGeo({ ...pharmacy.address, lat: null, lng: null });
      if (pickupAddress && pickupAddress.lat != null) pharmacy.address = pickupAddress;
      dropoffAddress = await ensureAddressGeo(cleanAddress(b.dropoffAddress));
      if (!dropoffAddress) return sendErr(res, 400, 'Informe o endereço de entrega com rua e cidade.');
    } else if (kind === 'elderly_ride') {
      pickupAddress = await ensureAddressGeo(cleanAddress(b.pickupAddress));
      dropoffAddress = await ensureAddressGeo(cleanAddress(b.dropoffAddress));
      if (!pickupAddress || !dropoffAddress) return sendErr(res, 400, 'Informe onde buscar o idoso e o destino (consulta, exame ou hospital), com rua e cidade.');
      description = 'Transportar o idoso de CARRO' + (b.companion ? ' com acompanhante/cuidador junto' : '')
        + (b.roundTrip ? ', ida e volta com espera no destino' : '') + (b.wheelchair ? '. Observação: cadeira de rodas.' : '.')
        + (description ? ' ' + description : '');
    } else if (kind === 'person_ride') {
      // Bruno 2026-12-19: corrida simples da pessoa para si (carro ou
      // moto), sem entrega e sem transporte de idoso misturado.
      pickupAddress = await ensureAddressGeo(cleanAddress(b.pickupAddress));
      dropoffAddress = await ensureAddressGeo(cleanAddress(b.dropoffAddress));
      if (!pickupAddress || !dropoffAddress) return sendErr(res, 400, 'Informe onde você está e para onde vai, com rua e cidade.');
      description = 'Corrida para ' + u.name + ' de ' + (b.vehicleType === 'car' ? 'CARRO' : 'MOTO') + '. É a pessoa pedindo para si: não é entrega nem transporte de idoso.' + (description ? ' Obs.: ' + description : '');
    } else if (kind === 'caregiver_ride') {
      if (u.role !== 'caregiver') return sendErr(res, 403, 'Transporte até o plantão é para o cuidador que aceitou o plantão.');
      shiftOrder = b.shiftOrderId ? findOrder(b.shiftOrderId) : null;
      if (!shiftOrder || shiftOrder.caregiverId !== u.id || !['accepted','arrived'].includes(shiftOrder.status)) {
        return sendErr(res, 409, 'Aceite o plantão primeiro. O transporte para cuidador só é chamado para plantão aceito.');
      }
      const existing = (db.deliveryOrders || []).find(o => o.kind === 'caregiver_ride' && o.shiftOrderId === shiftOrder.id
        && ['awaiting_payment','waiting_courier','courier_accepted','collected'].includes(o.status));
      if (existing) return sendErr(res, 409, 'Já existe um transporte chamado para este plantão. Acompanhe em Transporte.');
      pickupAddress = await ensureAddressGeo(cleanAddress(b.pickupAddress));
      if (!pickupAddress) return sendErr(res, 400, 'Informe onde você está (rua e cidade) para o ' + (b.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' te buscar.');
      // Destino AUTOMATICO = local do cuidado do plantao aceito
      // (casa ou hospital), com endereco completo que a familia cadastrou.
      // O cuidador nao digita destino; motorista/motoqueiro ve o endereco
      // exato so depois de aceitar (deliveryOrderView).
      dropoffAddress = { ...(shiftOrder.address || {}),
        complement: [shiftOrder.place === 'hospital' ? ((shiftOrder.hospital && shiftOrder.hospital.name) || 'Hospital') : '',
          shiftOrder.hospital && shiftOrder.hospital.sector,
          shiftOrder.hospital && shiftOrder.hospital.bed,
          shiftOrder.address && shiftOrder.address.complement].filter(Boolean).join(' · '),
        lat: shiftOrder.lat, lng: shiftOrder.lng };
      description = 'Transportar o(a) cuidador(a) ' + u.name + ' até o plantão. Não é transporte do idoso.';
    } else {
      if (!description.trim()) return sendErr(res, 400, 'Descreva o que o motoqueiro vai buscar/levar (ex.: remédio na farmácia, exame, documento).');
      pickupAddress = kind === 'shop'
        ? { street: shopConfig().pickupAddress, number: '', neighborhood: '', city: 'Contagem', complement: '', lat: shopConfig().pickupLat, lng: shopConfig().pickupLng }
        : await ensureAddressGeo(cleanAddress(b.pickupAddress));
      dropoffAddress = await ensureAddressGeo(cleanAddress(b.dropoffAddress));
      if (!pickupAddress || !dropoffAddress) return sendErr(res, 400, 'Informe endereço de coleta e de entrega com rua e cidade.');
    }
    const pkgItems = kind === 'pharmacy' ? items
      : [{ packageSize: b.packageSize, weightKg: b.weightKg, quantity: 1 }];
    const suggestion = packageSuggestion(pkgItems);
    const vehicleType = kind === 'elderly_ride' ? 'car'
      : kind === 'pharmacy' ? (fulfillment === 'car' ? 'car' : 'moto')
      : (['car','moto'].includes(b.vehicleType) ? b.vehicleType : suggestion.suggestedVehicle);
    const distanceKm = deliveryDistanceKm(pickupAddress, dropoffAddress);
    const oneWayFee = deliveryFeeFor(distanceKm, vehicleType);
    const elderlyRound = kind === 'elderly_ride' && (b.tripType === 'round_wait' || !!b.roundTrip);
    const waitQuote = elderlyRound ? waitingQuote(b.waitMinutes) : waitingQuote(0);
    // Entrega propria da loja: sem taxa de entrega no pedido (Bruno
    // 2026-12-16). So a entrega CuidaGo cobra a corrida pela distancia.
    const deliveryFee = kind === 'pharmacy' && fulfillment === 'pharmacy_own' ? 0
      : elderlyRound ? round2(oneWayFee * 2 + waitQuote.fee) : oneWayFee;
    let commissionPct = 0, commissionAmount = 0, pharmacyAmount = 0, courierAmount = 0, platformAmount = 0, platformPct = null;
    if (kind === 'pharmacy') {
      commissionPct = cfg.storeCommissionPct; // comissao unica do produto
      // Comissao embutida no preco bruto: a loja recebe o liquido integral.
      // Diferenca (e nao % arredondado) para fechar centavo a centavo.
      commissionAmount = round2(productSubtotal - productNetSubtotal);
      pharmacyAmount = round2(productNetSubtotal); // loja recebe o liquido integral do produto
      if (fulfillment === 'car' || fulfillment === 'moto') {
        // Corrida de entrega (moto ou carro): comissao inicial 20% CuidaGo
        // e 80% motoboy/motorista, editavel na Gestora. A comissao do
        // produto da farmacia continua separada, acima.
        const ridePct = fulfillment === 'car' ? cfg.carPlatformPct : cfg.errandPlatformPct;
        platformPct = ridePct;
        platformAmount = round2(deliveryFee * ridePct / 100);
        courierAmount = round2(deliveryFee - platformAmount);
      }
    } else {
      platformPct = vehicleType === 'car' ? cfg.carPlatformPct : cfg.errandPlatformPct;
      platformAmount = round2(deliveryFee * platformPct / 100);
      courierAmount = round2(deliveryFee - platformAmount);
    }
    let scheduledAtMs = null;
    if (kind === 'elderly_ride' && b.scheduledAt) {
      // datetime-local vem sem fuso ("2026-12-24T09:00"): e horario de
      // Sao Paulo, nao UTC do servidor (revisao 22/12: agendar 9h chamava 5h30).
      const rawSched = String(b.scheduledAt).trim();
      const naive = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)/.exec(rawSched);
      scheduledAtMs = Number(b.scheduledAt) || (naive ? spTimeMs(naive[1], naive[2] + ':' + naive[3]) : Date.parse(rawSched));
      if (!scheduledAtMs || Number.isNaN(scheduledAtMs)) return sendErr(res, 400, 'Data/hora do agendamento inválida.');
      if (scheduledAtMs < Date.now() - 15 * 60000) return sendErr(res, 400, 'Esse horário já passou. Escolha um horário que ainda vai chegar.');
      if (scheduledAtMs > Date.now() + 60 * 86400000) return sendErr(res, 400, 'Agende para no máximo 60 dias.');
    }
    // Recheck SINCRONO (houve await de geocode): sem await ate o push.
    if (kind === 'pharmacy') {
      for (const it of items) {
        const pr = (db.pharmacyProducts || []).find(x => x.id === it.productId && x.pharmacyId === pharmacy.id && x.active);
        if (!pr) return sendErr(res, 404, 'Um produto não está mais nesta farmácia. Atualize a página.');
        const avail = pharmacyStockAvailable(pr);
        if (it.quantity > avail) return sendErr(res, 409, 'Estoque insuficiente de "' + pr.name + '": restam ' + avail + '.');
      }
    }
    if (kind === 'caregiver_ride') {
      if (!shiftOrder || shiftOrder.caregiverId !== u.id || !['accepted','arrived'].includes(shiftOrder.status)) {
        return sendErr(res, 409, 'Aceite o plantão primeiro. O transporte para cuidador só é chamado para plantão aceito.');
      }
      const existingNow = (db.deliveryOrders || []).find(o => o.kind === 'caregiver_ride' && o.shiftOrderId === shiftOrder.id
        && ['awaiting_payment','waiting_courier','courier_accepted','collected'].includes(o.status));
      if (existingNow) return sendErr(res, 409, 'Já existe um transporte chamado para este plantão. Acompanhe em Transporte.');
    }
    const total = round2(productSubtotal + deliveryFee);
    const orderId = nextId('delord');
    const credit = reserveAppCredit(u.id, total, { deliveryOrderId: orderId });
    const order = { id: orderId, kind, vehicleType, roundTrip: elderlyRound, tripType: kind==='elderly_ride' ? (elderlyRound ? 'round_wait' : 'one_way') : null,
      companion: kind==='elderly_ride' && !!b.companion, wheelchair: kind==='elderly_ride' && !!b.wheelchair,
      scheduledAt: kind==='elderly_ride' ? scheduledAtMs : null,
      waitEstimatedMinutes: waitQuote.estimatedMinutes, waitFreeMinutes: waitQuote.freeMinutes,
      waitPerMinute: waitQuote.perMinute, waitCapMinutes: waitQuote.capMinutes, waitFee: waitQuote.fee,
      waitStartedAt: null, waitEndedAt: null, waitActualMinutes: null, waitOverrunMinutes: 0,
      familyId: u.id, payerRole: u.role,
      pharmacyId: pharmacy ? pharmacy.id : null, shiftOrderId: shiftOrder ? shiftOrder.id : null,
      items, productSubtotal, productNetSubtotal, deliveryFee, distanceKm, total,
      creditApplied: credit.creditApplied, chargeAmount: credit.chargeAmount, creditRestored: false, fulfillment,
      packageSize: suggestion.packageSize, weightKg: suggestion.totalWeightKg,
      suggestedVehicle: suggestion.suggestedVehicle, suggestionReason: suggestion.suggestionReason,
      commissionPct, platformPct, commissionAmount, pharmacyAmount, courierAmount, platformAmount,
      rateSnapshot: makeRateSnapshot({ baseAmount: total,
        commissionAmount: round2(commissionAmount + platformAmount),
        receiverAmount: round2(pharmacyAmount + courierAmount),
        components: [
          kind === 'pharmacy' ? { label: 'loja', pct: commissionPct,
            baseAmount: productSubtotal, commissionAmount, receiverAmount: pharmacyAmount } : null,
          platformPct != null && deliveryFee > 0 ? {
            label: (kind === 'pharmacy' ? fulfillment : vehicleType) === 'car' ? 'corrida carro' : 'corrida moto',
            pct: platformPct, baseAmount: deliveryFee,
            commissionAmount: platformAmount, receiverAmount: courierAmount } : null,
        ] }),
      pickupAddress, dropoffAddress, description, note: String(b.note || '').slice(0, 500),
      paymentMethod, status: 'awaiting_payment', paymentExpiresAt: Date.now() + 30 * 60000,
      payment: null, paymentError: null, pixUnavailable: false, stockDecremented: false,
      courierId: null, courierLat: null, courierLng: null, courierLocAt: null, rating: null,
      pharmacyPrepStatus: null, pharmacyReadyAt: null, courierDispatchAt: null, courierAcceptAlertAt: null,
      pickupPhoto: null, deliveryPhoto: null, receiverName: null, settledAt: null,
      history: [{ status: 'awaiting_payment', at: Date.now(), note: 'Pedido criado, aguardando pagamento.' }],
      createdAt: Date.now(), paidAt: null };
    stampServiceContract(order,'transporte-entrega',null); db.deliveryOrders.push(order);
    if (credit.chargeAmount <= 0) {
      order.payment = { provider: 'credito', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null };
      markDeliveryOrderPaid(order, 'credito');
    } else if (paymentMethod === 'wallet') {
      const w = walletSummary(u.id);
      const reserved = (db.withdrawRequests || []).filter(x => x.userId === u.id && ['pending','approved','processing'].includes(x.status)).reduce((a,x)=>a+x.amount,0);
      if (credit.chargeAmount > round2(w.available - reserved)) {
        restoreAppCredit(order, u.id, 'Crédito devolvido: carteira insuficiente');
        order.status = 'cancelled';
        await saveDb();
        return sendErr(res, 400, 'Crédito da carteira insuficiente para o restante do transporte (R$ ' + credit.chargeAmount.toFixed(2).replace('.', ',') + '). Pague com Pix ou cartão.');
      }
      db.walletEntries.push({ id: nextId('w'), userId: u.id, orderId: null, deliveryOrderId: order.id,
        type: 'withdraw', amount: credit.chargeAmount, status: 'done', kind: 'caregiver_ride_pay', createdAt: Date.now() });
      order.walletPaidAmount = credit.chargeAmount;
      order.payment = { provider: 'carteira', status: 'pending', amount: credit.chargeAmount, createdAt: Date.now(), paidAt: null };
      markDeliveryOrderPaid(order, 'carteira');
    } else if (pagamentoReal()) {
      try { await createDeliveryCharge(order, u); }
      catch (e) {
        if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; }
        else order.paymentError = 'Cobrança não gerada: ' + e.message + ' Toque em tentar de novo ou pague com cartão.';
      }
    } else {
      order.payment = { provider: 'simulado', status: 'pending', amount: credit.chargeAmount, invoiceUrl: null,
        pixPayload: null, pixQrImage: null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
    }
    await saveDb();
    return sendJson(res, 201, { order: deliveryOrderView(order, u), creditBalance: familyCreditBalance(u.id),
      note: order.paymentError || (order.status === 'waiting_courier'
        ? 'Pago com crédito da carteira. ' + (order.vehicleType === 'car' ? 'Motoristas' : 'Motoqueiros') + ' perto da coleta já foram avisados.'
        : 'Pague para liberar. Só depois do pagamento o pedido é liberado para quem vai atender.') });
  }
  const mDelivery = pathname.match(/^\/api\/delivery\/orders\/([^/]+)(?:\/(payment-check|payment-retry|cancel|accept|courier-withdraw|collect|deliver|ready|own-out|location|wait-more|increase-delivery|switch-car|pickup-instead|wait-start|wait-end|wait-extend|messages|rate))?$/);
  if (mDelivery && (method === 'POST' || (method === 'GET' && mDelivery[2] === 'messages'))) {
    const u = needAuth(); if (!u) return;
    const order = (db.deliveryOrders || []).find(o => o.id === mDelivery[1]);
    if (!order) return sendErr(res, 404, 'Pedido de entrega não encontrado.');
    const action = mDelivery[2];
    const myPharmacy = u.role === 'pharmacy' ? pharmacyOf(u) : null;
    const isOwner = order.familyId === u.id;
    const isCourier = order.courierId === u.id;
    const isPharmacy = !!(myPharmacy && order.pharmacyId === myPharmacy.id);
    if (expireDeliveryOrders()) await saveDb();
    if (['payment-check','payment-retry','cancel','wait-more','increase-delivery','switch-car','pickup-instead','wait-extend'].includes(action)) {
      if (!isOwner && u.role !== 'manager') return sendErr(res, 403, 'Este pedido não é seu.');
    }
    if (action === 'payment-check') {
      if (order.extraPayment && ['pending','declined','overdue'].includes(order.extraPayment.status)) {
        if (!pagamentoReal()) applyDeliveryExtra(order, order.extraPayment);
        else {
          try {
            const pay = await asaasRequest('GET', '/payments/' + order.extraPayment.chargeId);
            if (syncAsaasPayment(order.extraPayment, pay) === 'confirmed') applyDeliveryExtra(order, order.extraPayment);
          } catch (e) { order.extraPayment.checkError = e.message; }
        }
        await saveDb();
        return sendJson(res, 200, { order: deliveryOrderView(order, u),
          note: order.extraPayment.appliedAt ? 'Valor extra pago e aplicado. Busca ampliada e motoqueiros avisados de novo.' : 'Valor extra ainda não confirmado. Se acabou de pagar, confira de novo.' });
      }
      if (!pagamentoReal() && order.status === 'awaiting_payment') markDeliveryOrderPaid(order, 'simulado');
      else await refreshDeliveryPaymentStatus(order, true);
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }
    if (action === 'payment-retry') {
      if (!['awaiting_payment','expired_unpaid'].includes(order.status)) return sendErr(res, 409, 'Este pedido já foi pago ou encerrado.');
      if (order.kind === 'pharmacy') {
        for (const it of order.items) {
          const pr = (db.pharmacyProducts || []).find(x => x.id === it.productId);
          if (!pr || !pr.active) return sendErr(res, 409, 'Um produto não está mais na farmácia.');
          if (it.quantity > pharmacyStockAvailable(pr) + (order.status === 'awaiting_payment' ? it.quantity : 0)) {
            return sendErr(res, 409, 'Estoque insuficiente de "' + pr.name + '" agora.');
          }
        }
      }
      const wantMethod = body && ['pix','card'].includes(body.method) ? body.method : null;
      if ((wantMethod && wantMethod !== order.paymentMethod) || (order.payment && order.payment.status === 'declined')) {
        try {
          const g = await guardChargeReplacement(order.payment);
          if (g.confirmed) { order.payment.paidChargeId = order.payment.chargeId; markDeliveryOrderPaid(order, 'conferencia'); await saveDb(); return sendJson(res, 200, { order: deliveryOrderView(order, u), note: '✅ Pagamento já estava confirmado — pedido liberado, sem pagar de novo.' }); }
        } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
        if (order.payment && order.payment.chargeId) order._prevChargeIds = [...new Set([...(order._prevChargeIds || []), order.payment.chargeId])];
        order.payment = null; if (wantMethod) order.paymentMethod = wantMethod;
      }
      if (order.creditRestored) {
        if (order.payment && order.payment.chargeId) {
          try {
            const g = await guardChargeReplacement(order.payment);
            if (g.confirmed) { order.payment.paidChargeId = order.payment.chargeId; markDeliveryOrderPaid(order, 'conferencia'); await saveDb(); return sendJson(res, 200, { order: deliveryOrderView(order, u), note: '✅ Pagamento já estava confirmado — pedido liberado, sem pagar de novo.' }); }
          } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
          order._prevChargeIds = [...new Set([...(order._prevChargeIds || []), order.payment.chargeId])];
        }
        const credit = reserveAppCredit(order.familyId, order.total, { deliveryOrderId: order.id });
        order.creditApplied = credit.creditApplied; order.chargeAmount = credit.chargeAmount; order.creditRestored = false;
        order.payment = null;
      }
      order.status = 'awaiting_payment';
      order.paymentExpiresAt = Date.now() + 30 * 60000;
      order.paymentError = null; order.pixUnavailable = false;
      if (payableAmount(order) <= 0) {
        order.payment = { provider: 'credito', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null };
        markDeliveryOrderPaid(order, 'credito');
      } else if (!pagamentoReal()) {
        if (!order.payment) order.payment = { provider: 'simulado', status: 'pending', amount: payableAmount(order), createdAt: Date.now(), paidAt: null };
      } else if (!order.payment || !order.payment.chargeId) {
        try { await createDeliveryCharge(order, findUserById(order.familyId) || u); if (order.payment && order._prevChargeIds) { order.payment.previousChargeIds = order._prevChargeIds; delete order._prevChargeIds; } }
        catch (e) {
          if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; }
          else order.paymentError = 'Não foi possível gerar a cobrança: ' + e.message;
        }
      }
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }
    if (action === 'cancel') {
      const lockKey = 'delivery-cancel:' + order.id;
      if (paymentLocks.has(lockKey)) return sendErr(res, 409, 'Cancelamento já em processamento. Aguarde.');
      paymentLocks.add(lockKey);
      try {
      const cancellable = ['awaiting_payment','expired_unpaid','paid_waiting_pharmacy','waiting_courier','courier_accepted','scheduled_paid'];
      if (!cancellable.includes(order.status)) {
        return sendErr(res, 409, 'Depois da coleta não dá para cancelar pelo app. Abra um chamado no suporte.');
      }
      // Best-effort: se pagou agora, o cancelamento segue como pago
      // (estorno total abaixo). Falha no Asaas nao trava o cancelamento.
      if (['awaiting_payment', 'expired_unpaid'].includes(order.status) && pagamentoReal()
          && order.payment && order.payment.chargeId
          && !['paid', 'credited', 'refunded'].includes(order.payment.status)) {
        try { await refreshDeliveryPaymentStatus(order, true); } catch (e) { /* segue */ }
        if (!cancellable.includes(order.status)) {
          return sendErr(res, 409, 'Depois da coleta não dá para cancelar pelo app. Abra um chamado no suporte.');
        }
      }
      const wasPaid = order.payment && order.payment.status === 'paid';
      // Cada estorno e marcado e SALVO antes do proximo: se um falhar no
      // meio, repetir o cancelamento nao estorna de novo o que ja saiu.
      if (wasPaid && order.payment.provider === 'carteira' && !order.payment.refundedAt) {
        db.walletEntries.push({ id: nextId('w'), userId: order.familyId, orderId: null, deliveryOrderId: order.id,
          type: 'credit', amount: round2(order.walletPaidAmount != null ? order.walletPaidAmount : payableAmount(order)), status: 'available', kind: 'caregiver_ride_refund', createdAt: Date.now() });
        order.payment.refundedAt = Date.now();
        await saveDb();
      } else if (wasPaid && pagamentoReal() && order.payment.chargeId && payableAmount(order) > 0 && !order.payment.refundedAt) {
        try { await asaasRequest('POST', '/payments/' + order.payment.chargeId + '/refund', { value: payableAmount(order), description: 'CuidaGo Entrega: cancelado antes da coleta' }); }
        catch (e) { return sendErr(res, 502, 'Estorno não concluído no Asaas: ' + e.message + ' O pedido continua como estava.'); }
        order.payment.refundedAt = Date.now();
        await saveDb();
      } else if (wasPaid && order.kind === 'shop' && order.shopOrderId && !order.payment.refundedAt) {
        // Corrida da lojinha: a taxa foi paga na cobranca da lojinha.
        const shopOrder = (db.shopOrders || []).find(o => o.id === order.shopOrderId);
        const fee = round2(order.deliveryFee || 0);
        const creditPart = shopOrder ? round2(Math.min(shopOrder.creditApplied || 0, fee)) : 0;
        const cashPart = round2(fee - creditPart);
        if (cashPart > 0 && pagamentoReal() && shopOrder && shopOrder.payment && shopOrder.payment.chargeId) {
          try { await asaasRequest('POST', '/payments/' + shopOrder.payment.chargeId + '/refund', { value: cashPart, description: 'CuidaGo lojinha: entrega cancelada antes da coleta' }); }
          catch (e) { return sendErr(res, 502, 'Estorno da entrega não concluído no Asaas: ' + e.message + ' O pedido continua como estava.'); }
        }
        if (creditPart > 0) addFamilyCredit(order.familyId, creditPart, order.id, 'Crédito devolvido: entrega da lojinha cancelada');
        if (shopOrder) { shopOrder.deliveryFee = 0; shopOrder.total = round2(Math.max(0, (shopOrder.total || 0) - fee)); shopOrder.fulfillment = 'pickup'; }
        order.payment.refundedAt = Date.now();
        await saveDb();
      }
      for (const extra of allDeliveryExtras(order)) {
        if (extra.status === 'paid' && pagamentoReal() && extra.chargeId && !extra.refundedAt
            && (extra.chargeAmount != null ? extra.chargeAmount : extra.amount) > 0) {
          try { await asaasRequest('POST', '/payments/' + extra.chargeId + '/refund',
            { value: round2(extra.chargeAmount != null ? extra.chargeAmount : extra.amount), description: 'CuidaGo Entrega: valor extra cancelado antes da coleta' }); }
          catch (e) { return sendErr(res, 502, 'Estorno do valor extra não concluído no Asaas: ' + e.message + ' O que já foi estornado não será estornado de novo; tente cancelar outra vez.'); }
          extra.refundedAt = Date.now(); extra.status = 'refunded';
          await saveDb();
        }
      }
      // Apaga cobrancas nao pagas (principal/extra) p/ nao confirmarem
      // depois; se confirmar mesmo assim, vira credito (applyDeliveryExtra).
      if (pagamentoReal() && !wasPaid && order.payment && order.payment.chargeId) {
        try { await asaasRequest('DELETE', '/payments/' + order.payment.chargeId); } catch (e) { /* best-effort */ }
      }
      for (const extra of allDeliveryExtras(order)) {
        if (pagamentoReal() && extra.chargeId && !['paid', 'credited', 'refunded'].includes(extra.status)) {
          try { await asaasRequest('DELETE', '/payments/' + extra.chargeId); } catch (e) { /* best-effort */ }
        }
      }
      restoreAppCredit(order, order.familyId, 'Crédito devolvido: entrega cancelada');
      for (const extra of allDeliveryExtras(order)) restoreAppCredit(extra, order.familyId, 'Crédito devolvido: valor extra cancelado');
      if (order.stockDecremented) {
        for (const it of (order.items || [])) {
          const pr = (db.pharmacyProducts || []).find(x => x.id === it.productId);
          if (pr) pr.stock = Math.max(0, Math.floor(Number(pr.stock) || 0) + (it.quantity || 0));
        }
        order.stockDecremented = false;
      }
      recordFamilyChoice(order, 'cancelar com estorno total');
      order.status = 'cancelled';
      if (order.payment && wasPaid) order.payment.status = 'refunded';
      order.history.push({ status: 'cancelled', at: Date.now(), note: wasPaid ? 'Cancelado antes da coleta com estorno total.' : 'Cancelado sem pagamento.' });
      deliveryNotify(order, [order.courierId, order.pharmacyId ? ((db.pharmacies || []).find(x => x.id === order.pharmacyId) || {}).ownerUserId : null],
        'Pedido de entrega cancelado antes da coleta.', 'CuidaGo Entrega');
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u),
        note: wasPaid ? 'Cancelado antes da coleta: estorno total solicitado.' : 'Pedido cancelado. Nada foi cobrado.' });
      } finally { paymentLocks.delete(lockKey); }
    }
    if (action === 'ready' || action === 'own-out') {
      if (!isPharmacy && u.role !== 'manager') return sendErr(res, 403, 'Só a farmácia do pedido marca pronto.');
      if (action === 'ready') {
        if (!['moto','car'].includes(order.fulfillment)) return sendErr(res, 409, 'Entrega própria: use “saiu para entrega”.');
        if (!['paid_waiting_pharmacy','waiting_courier','courier_accepted'].includes(order.status)
            || order.pharmacyPrepStatus === 'ready') return sendErr(res, 409, 'Este pedido não está aguardando separação.');
        order.pharmacyPrepStatus = 'ready';
        order.pharmacyReadyAt = Date.now();
        if (!order.courierId) order.status = 'waiting_courier';
        if (!order.courierDispatchAt) order.courierDispatchAt = Date.now();
        order.history.push({ status: order.status, at: Date.now(), note: 'Farmácia marcou pronto para coleta.' });
        deliveryNotify(order, [order.familyId, order.courierId], '🧺 A farmácia separou seu pedido e marcou pronto. ' + (order.courierId ? 'O ' + (order.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' já pode coletar.' : 'Aguardando ' + (order.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' coletar.'));
        if (!order.courierId) pushDeliveryToCouriers(order);
      } else {
        if (order.status !== 'paid_waiting_pharmacy') return sendErr(res, 409, 'Este pedido não está aguardando separação.');
        if (order.fulfillment !== 'pharmacy_own') return sendErr(res, 409, 'Este pedido é de motoqueiro CuidaGo.');
        order.status = 'out_for_delivery';
        order.history.push({ status: order.status, at: Date.now(), note: 'Farmácia saiu para entrega própria.' });
        deliveryNotify(order, [order.familyId], '🛵 A farmácia saiu para entregar seu pedido.');
      }
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }

    // Opções automáticas da família quando ninguém aceita (chat do pedido).
    if (['wait-more','increase-delivery','switch-car','pickup-instead'].includes(action)) {
      if (order.status !== 'waiting_courier' || order.courierId) {
        return sendErr(res, 409, 'Esta opção só vale enquanto nenhum motoqueiro/motorista aceitou.');
      }
      const cfg = deliveryConfig();
      if (action === 'wait-more') {
        recordFamilyChoice(order, 'aguardar mais');
        order.courierAcceptAlertAt = null;
        order.nextCourierAlertAt = Date.now() + cfg.courierAcceptAlertMinutes * 60000;
        order.searchRadiusKm = Math.min(cfg.courierMaxRadiusKm,
          (order.searchRadiusKm || cfg.acceptRadiusKm) + cfg.courierRadiusExpandKm);
        order.lastRadiusExpandAt = Date.now();
        pushDeliveryToCouriers(order);
        await saveDb();
        return sendJson(res, 200, { order: deliveryOrderView(order, u),
          note: 'Combinado: vamos aguardar mais e ampliar a busca para raio de ' + order.searchRadiusKm + ' km.' });
      }
      if (action === 'increase-delivery') {
        const amount = round2(Number(body && body.amount));
        if (!(amount >= 1 && amount <= 500)) return sendErr(res, 400, 'Informe o bônus entre R$ 1 e R$ 500. Ele vai 100% para o motoqueiro/motorista.');
        const method = body && body.method === 'card' ? 'card' : 'pix';
        if (order.extraPayment && order.extraPayment.status === 'pending' && !order.extraPayment.appliedAt)
          return sendErr(res, 409, 'Já existe um valor extra aguardando pagamento. Confira ele primeiro.');
        try { await prepareReplaceDeliveryExtra(order); } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
        recordFamilyChoice(order, 'aumentar entrega', 'bônus R$ ' + amount.toFixed(2).replace('.', ','));
        try {
          order.extraPayment = await createDeliveryExtraCharge(order, findUserById(order.familyId) || u, amount, method, 'bonus', 'bônus para atrair motoqueiro');
          if (!pagamentoReal() || order.extraPayment.chargeAmount <= 0) applyDeliveryExtra(order, order.extraPayment);
        } catch (e) {
          if (isPixUnavailable(e.message)) return sendErr(res, 409, PIX_AGUARDANDO_MSG + ' Para o bônus, pague com cartão.');
          return sendErr(res, 502, 'Cobrança do bônus não gerada: ' + e.message);
        }
        await saveDb();
        return sendJson(res, 200, { order: deliveryOrderView(order, u), creditBalance: familyCreditBalance(order.familyId),
          note: order.extraPayment.appliedAt
            ? 'Bônus aplicado (100% do motoqueiro)' + (order.extraPayment.creditApplied > 0 ? ', com R$ ' + order.extraPayment.creditApplied.toFixed(2).replace('.', ',') + ' do seu crédito no app' : '') + '. Busca ampliada e avisados de novo.'
            : 'Pague o restante de R$ ' + order.extraPayment.chargeAmount.toFixed(2).replace('.', ',') + (order.extraPayment.creditApplied > 0 ? ' (já abatidos R$ ' + order.extraPayment.creditApplied.toFixed(2).replace('.', ',') + ' do seu crédito no app)' : '') + ' e toque em “Já paguei — conferir”. Só depois ele entra na corrida.' });
      }
      if (action === 'switch-car') {
        if (order.vehicleType === 'car') return sendErr(res, 409, 'Este pedido já é de carro.');
        if (order.kind === 'elderly_ride') return sendErr(res, 409, 'Idoso já vai de carro.');
        const newFee = deliveryFeeFor(order.distanceKm, 'car');
        const diff = round2(newFee - (order.deliveryFee - (order.bonusAmount || 0)));
        if (diff > 0 && order.extraPayment && order.extraPayment.status === 'pending' && !order.extraPayment.appliedAt)
          return sendErr(res, 409, 'Já existe um valor extra aguardando pagamento. Confira ele primeiro.');
        recordFamilyChoice(order, 'trocar moto por carro', diff > 0 ? 'diferença R$ ' + diff.toFixed(2).replace('.', ',') : 'sem diferença');
        // Veiculo so vira carro DEPOIS de pagar a diferenca
        // (applyDeliveryExtra). Antes disso continua moto e motorista
        // de carro nao ve/aceita pelo preco de moto.
        order.courierAcceptAlertAt = null;
        order.nextCourierAlertAt = Date.now() + cfg.courierAcceptAlertMinutes * 60000;
        order.searchRadiusKm = Math.min(cfg.courierMaxRadiusKm,
          (order.searchRadiusKm || cfg.acceptRadiusKm) + cfg.courierRadiusExpandKm);
        order.lastRadiusExpandAt = Date.now();
        if (diff > 0) {
          try { await prepareReplaceDeliveryExtra(order); } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
          const method = body && body.method === 'card' ? 'card' : 'pix';
          try {
            order.extraPayment = await createDeliveryExtraCharge(order, findUserById(order.familyId) || u, diff, method, 'switch_car', 'diferença moto para carro');
            if (!pagamentoReal() || order.extraPayment.chargeAmount <= 0) applyDeliveryExtra(order, order.extraPayment);
          } catch (e) {
            if (isPixUnavailable(e.message)) return sendErr(res, 409, PIX_AGUARDANDO_MSG + ' Para a diferença, pague com cartão.');
            return sendErr(res, 502, 'Cobrança da diferença não gerada: ' + e.message);
          }
          if (!order.extraPayment.appliedAt) {
            await saveDb();
            return sendJson(res, 200, { order: deliveryOrderView(order, u), creditBalance: familyCreditBalance(order.familyId),
              note: 'Pague a diferença de R$ ' + order.extraPayment.chargeAmount.toFixed(2).replace('.', ',') + (order.extraPayment.creditApplied > 0 ? ' (já abatidos R$ ' + order.extraPayment.creditApplied.toFixed(2).replace('.', ',') + ' do seu crédito no app)' : '') + ' e confira: só depois do pagamento vira carro e os motoristas são avisados.' });
          }
        } else {
          order.vehicleType = 'car';
          if (order.kind === 'pharmacy') order.fulfillment = 'car';
          const baseFee = Math.max(0, order.deliveryFee - (order.bonusAmount || 0));
          const platform = round2(baseFee * cfg.carPlatformPct / 100);
          order.platformAmount = platform;
          order.platformPct = cfg.carPlatformPct;
          order.courierAmount = round2(baseFee - platform + (order.bonusAmount || 0));
          replaceRateComponents(order, c => c.label.startsWith('corrida'),
            { label: 'corrida carro', pct: cfg.carPlatformPct, baseAmount: baseFee,
              commissionAmount: platform, receiverAmount: round2(baseFee - platform) });
        }
        pushDeliveryToCouriers(order);
        await saveDb();
        return sendJson(res, 200, { order: deliveryOrderView(order, u),
          note: 'Trocado para carro. Motoristas perto da coleta já foram avisados.' });
      }
      if (action === 'pickup-instead') {
        if (!['pharmacy','shop'].includes(order.kind)) return sendErr(res, 409, 'Retirar no local só vale para farmácia ou lojinha.');
        const pickupLock = 'delivery-pickup:' + order.id;
        if (paymentLocks.has(pickupLock)) return sendErr(res, 409, 'Retirada no local já em processamento — aguarde.');
        paymentLocks.add(pickupLock);
        try {
        if (order.status !== 'waiting_courier' || order.courierId) return sendErr(res, 409, 'Esta opção só vale enquanto nenhum motoqueiro/motorista aceitou.');
        recordFamilyChoice(order, 'retirar no local');
        // Preco do produto e fixo tambem na retirada: estorna so a entrega,
        // em cada cobranca de origem (principal, extras, lojinha), nunca
        // mais do que cada cobranca recebeu. Bonus extra entra na taxa.
        const refundFee = round2(order.deliveryFee || 0);
        const shopOrder = order.kind === 'shop' && order.shopOrderId
          ? (db.shopOrders || []).find(o => o.id === order.shopOrderId) : null;
        const creditBase = shopOrder ? (shopOrder.creditApplied || 0) : (order.creditApplied || 0);
        let creditRefund = round2(Math.min(creditBase, refundFee));
        let cashLeft = round2(refundFee - creditRefund);
        const refundFrom = async (chargeId, maxValue, alreadyRefunded) => {
          const value = round2(Math.min(cashLeft, Math.max(0, maxValue || 0)));
          if (value <= 0 || alreadyRefunded) return 0;
          if (pagamentoReal() && chargeId) {
            await asaasRequest('POST', '/payments/' + chargeId + '/refund',
              { value, description: 'CuidaGo: família retira no local, estorno da entrega' });
          }
          cashLeft = round2(cashLeft - value);
          return value;
        };
        try {
          if (shopOrder) {
            const done = await refundFrom(shopOrder.payment && shopOrder.payment.chargeId,
              payableAmount(shopOrder), order.payment && order.payment.refundedAt);
            if (done > 0 || cashLeft <= 0) { if (order.payment) order.payment.refundedAt = Date.now(); }
          } else if (order.payment && order.payment.status === 'paid') {
            const done = await refundFrom(order.payment.chargeId, payableAmount(order), order.payment.refundedAt);
            if (done > 0) order.payment.refundedAt = Date.now();
          }
          for (const extra of allDeliveryExtras(order)) {
            if (cashLeft <= 0) break;
            if (extra.status !== 'paid' || extra.refundedAt) continue;
            const done = await refundFrom(extra.chargeId,
              extra.chargeAmount != null ? extra.chargeAmount : extra.amount, extra.refundedAt);
            if (done > 0) { extra.refundedAt = Date.now(); extra.status = 'refunded'; }
          }
        } catch (e) {
          await saveDb();
          return sendErr(res, 502, 'Estorno da entrega não concluído no Asaas: ' + e.message + ' O pedido continua como estava; o que já saiu não sai de novo.');
        }
        if (cashLeft > 0 && pagamentoReal()) {
          // Sem cobranca de origem suficiente: nao promete estorno que nao
          // saiu — devolve como credito e avisa a Gestora.
          addFamilyCredit(order.familyId, cashLeft, order.id, 'Entrega devolvida como crédito: retirada no local');
          deliveryNotify(order, managerIds(), '⚠️ Retirada no local: R$ ' + cashLeft.toFixed(2).replace('.', ',') + ' da entrega voltaram como crédito (sem cobrança de origem para estornar).', '⚠️ Retirada: crédito');
          cashLeft = 0;
        }
        if (creditRefund > 0) {
          addFamilyCredit(order.familyId, creditRefund, order.id, 'Crédito devolvido: retirada no local');
          if (shopOrder) shopOrder.creditApplied = round2(Math.max(0, (shopOrder.creditApplied || 0) - creditRefund));
          else order.creditApplied = round2((order.creditApplied || 0) - creditRefund);
        }
        if (shopOrder) {
          shopOrder.deliveryFee = 0;
          shopOrder.total = round2(Math.max(0, (shopOrder.total || 0) - refundFee));
          shopOrder.fulfillment = 'pickup';
          shopOrder.deliveryVehicle = null;
          // Status continua paid/preparing: a Gestora separa e marca pronto
          // para retirada (transicao ja liberada pelo fulfillment pickup).
          shopOrder.history = shopOrder.history || [];
          shopOrder.history.push({ status: shopOrder.status, at: Date.now(), note: 'Família trocou entrega por retirada no local; taxa estornada/creditada.' });
        }
        order.total = round2(order.total - refundFee);
        order.deliveryFee = 0; order.courierAmount = 0; order.platformAmount = 0; order.bonusAmount = 0;
        replaceRateComponents(order, c => c.label.startsWith('corrida') || c.label === 'bônus entrega' || c.label === 'espera extra', null);
        order.fulfillment = 'pickup';
        order.status = 'ready_pickup';
        order.history.push({ status: order.status, at: Date.now(), note: 'Família vai retirar no local. Preço do produto mantido; estorno só da entrega: R$ ' + refundFee.toFixed(2).replace('.', ',') + '.' });
        const ph2 = order.pharmacyId ? (db.pharmacies || []).find(x => x.id === order.pharmacyId) : null;
        if (ph2) deliveryNotify(order, [ph2.ownerUserId], '🏪 A família vai retirar o pedido na farmácia. Termine de separar e entregue no balcão com nome de quem retirou.');
        deliveryNotify(order, managerIds(), '🏪 Família trocou entrega por retirada no local. Entrega estornada.');
        await saveDb();
        return sendJson(res, 200, { order: deliveryOrderView(order, u),
          note: 'Combinado: retire no local. O valor de R$ ' + refundFee.toFixed(2).replace('.', ',') + ' foi estornado/creditado.' });
        } finally { paymentLocks.delete(pickupLock); }
      }
    }
    if (action === 'accept') {
      if (!canDrive(u, order.vehicleType || 'moto')) return sendErr(res, 403, order.vehicleType === 'car' ? 'Corrida de carro é só para quem cadastrou carro e foi aprovado. Idoso nunca vai de moto.' : 'Corrida de moto é só para quem cadastrou moto e foi aprovado.');
      if (u.approvalStatus !== 'approved') return sendErr(res, 403, 'Seu cadastro está bloqueado pela Gestora. Fale com a Prepara Téc.');
      const bgErr = transportBackgroundCheckError(u); if (bgErr) return sendErr(res, 403, bgErr);
      if (!u.online) return sendErr(res, 409, 'Fique online para aceitar corrida.');
      if (order.status !== 'waiting_courier' || order.courierId) return sendErr(res, 409, 'Esta corrida já foi aceita ou encerrada.');
      if ((order.refusedCourierIds || []).includes(u.id)) return sendErr(res, 403, 'Você desistiu desta corrida. Ela está aberta para outro condutor.');
      if (extraBlocking(order))
        return sendErr(res, 409, 'A família ainda não pagou o valor extra desta corrida. Aguarde a confirmação para aceitar.');
      if (order.scheduledAt && order.scheduledAt > Date.now() + 30 * 60000)
        return sendErr(res, 409, 'Esta corrida é agendada e ainda não chegou a hora de aceitar.');
      const busy = (db.deliveryOrders || []).find(o => o.courierId === u.id && ['courier_accepted','collected','waiting_destination','returning'].includes(o.status));
      if (busy) return sendErr(res, 409, 'Você já está em uma corrida. Entregue primeiro.');
      order.courierId = u.id;
      order.status = 'courier_accepted';
      order.acceptedAt = Date.now();
      order.history.push({ status: order.status, at: Date.now(), note: 'Motoqueiro aceitou.' });
      deliveryNotify(order, [order.familyId], '🛵 ' + (order.vehicleType === 'car' ? 'Motorista' : 'Motoqueiro') + ' aceitou e está a caminho da coleta. Placa: ' + (plateFor(u, order.vehicleType) || '—') + '.' + (order.pharmacyPrepStatus === 'preparing' ? ' A farmácia ainda está separando; ele aguarda o pronto para coletar.' : ''));
      if (order.pharmacyId) {
        const ph = (db.pharmacies || []).find(x => x.id === order.pharmacyId);
        if (ph) deliveryNotify(order, [ph.ownerUserId], '🛵 Motoqueiro a caminho para coletar o pedido. Placa: ' + (plateFor(u, order.vehicleType) || '—') + '.');
      }
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }
    if (action === 'courier-withdraw') {
      if (!isCourier) return sendErr(res, 403, 'Só o motoqueiro/motorista da corrida pode desistir dela.');
      if (order.status !== 'courier_accepted') return sendErr(res, 409, 'Depois da coleta não dá para desistir pelo app. Fale com a Gestora.');
      const reason = String((body && body.reason) || '').trim().slice(0, 300);
      if (!reason) return sendErr(res, 400, 'Escreva o motivo da desistência para a Gestora avaliar.');
      order.withdrawals = [...(order.withdrawals || []), { courierId: u.id, courierName: u.name, reason, at: Date.now() }];
      order.refusedCourierIds = [...new Set([...(order.refusedCourierIds || []), u.id])];
      order.courierId = null;
      order.acceptedAt = null;
      order.status = 'waiting_courier';
      order.courierDispatchAt = Date.now();
      order.nextCourierAlertAt = Date.now() + deliveryConfig().courierAcceptAlertMinutes * 60000;
      order.history.push({ status: order.status, at: Date.now(), note: 'Motoqueiro/motorista desistiu antes da coleta (' + reason + '); corrida reaberta.' });
      deliveryNotify(order, [order.familyId], '⚠️ O motoqueiro/motorista que tinha aceitado não poderá ir. Já reabrimos a corrida para outro, sem você pagar de novo.');
      deliveryNotify(order, managerIds(), '⚠️ Desistência de corrida antes da coleta: ' + (u.name || u.id) + ' — ' + reason);
      await saveDb();
      pushDeliveryToCouriers(order);
      return sendJson(res, 200, { ok: true, note: 'Desistência registrada. A corrida foi reaberta para outro motoqueiro/motorista.' });
    }
    if (action === 'location') {
      if (!isCourier) return sendErr(res, 403, 'Só o motoqueiro da corrida envia localização.');
      const loc = parseLocation(body);
      if (!loc) return sendErr(res, 400, 'envie sua localização (lat/lng)');
      u.lastLocation = loc;
      order.courierLat = loc.lat; order.courierLng = loc.lng; order.courierLocAt = loc.at;
      await saveDb();
      return sendJson(res, 200, { ok: true, locationAt: loc.at });
    }
    if (action === 'collect') {
      if (!isCourier) return sendErr(res, 403, 'Só o motoqueiro da corrida confirma a coleta.');
      if (order.status !== 'courier_accepted') return sendErr(res, 409, 'Coleta só depois de aceitar a corrida.');
      if (order.kind === 'pharmacy' && ['moto','car'].includes(order.fulfillment) && order.pharmacyPrepStatus !== 'ready') {
        return sendErr(res, 409, 'A farmácia ainda está separando o pedido. Aguarde ela marcar pronto para coletar.', { pharmacyPreparing: true });
      }
      const photo = body && body.photo;
      if (!['caregiver_ride','elderly_ride','person_ride'].includes(order.kind) && !validPhotoDataUrl(photo)) {
        return sendErr(res, 400, 'Tire a foto da coleta (encomenda na sua mão) para confirmar.');
      }
      order.pickupPhoto = validPhotoDataUrl(photo) ? photo : null;
      order.status = 'collected';
      order.collectedAt = Date.now();
      order.history.push({ status: order.status, at: Date.now(), note: order.kind === 'caregiver_ride' ? 'Cuidador embarcou.' : order.kind === 'person_ride' ? 'Passageiro embarcou.' : order.kind === 'elderly_ride' ? 'Idoso embarcou.' : 'Encomenda coletada com foto.' });
      deliveryNotify(order, [order.familyId], order.kind === 'caregiver_ride'
        ? '🛵 Motoqueiro buscou você. Boa viagem até o plantão!'
        : order.kind === 'person_ride' ? '✅ Você embarcou. Boa viagem!'
        : order.kind === 'elderly_ride' ? '✅ Idoso embarcou. A caminho do destino.'
        : '📦 Encomenda coletada. Motoqueiro a caminho da entrega.');
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }
    if (action === 'wait-extend') {
      if (order.kind !== 'elderly_ride' || !order.roundTrip || !['collected','waiting_destination'].includes(order.status))
        return sendErr(res, 409, 'Extensão de espera só durante a ida/espera do idoso.');
      const cfg = deliveryConfig();
      if ((order.waitEstimatedMinutes || 0) + 60 > (order.waitCapMinutes || cfg.waitCapMinutes))
        return sendErr(res, 409, 'Teto de espera atingido. Fale com a Gestora pelo suporte.');
      if (order.extraPayment && order.extraPayment.status === 'pending' && !order.extraPayment.appliedAt)
        return sendErr(res, 409, 'Já existe uma extensão aguardando pagamento. Confira o pagamento primeiro.');
      try { await prepareReplaceDeliveryExtra(order); } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
      const amount = round2(60 * (order.waitPerMinute != null ? order.waitPerMinute : cfg.waitPerMinute));
      const method = body && body.method;
      if (!['pix','card'].includes(method)) return sendErr(res, 400, 'Escolha pagar a extensão com Pix ou cartão, antes de continuar esperando.');
      try {
        order.extraPayment = await createDeliveryExtraCharge(order, findUserById(order.familyId) || u, amount, method, 'waiting_extension', 'extensão de 1h de espera do motorista');
        if (!pagamentoReal() || order.extraPayment.chargeAmount <= 0) applyDeliveryExtra(order, order.extraPayment);
      } catch (e) { return sendErr(res, 502, 'Não foi possível gerar a extensão: ' + e.message); }
      order.history.push({ status: order.status, at: Date.now(), note: (order.extraPayment.appliedAt ? 'Família autorizou e pagou +1h de espera' : 'Família pediu +1h de espera; só vale após pagamento confirmado') + ' (R$ ' + amount.toFixed(2).replace('.', ',') + ').' });
      if (order.extraPayment.appliedAt) deliveryNotify(order, [order.courierId], '⏳ Família autorizou e pagou mais 1 hora de espera.');
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u), note: order.extraPayment.appliedAt ? 'Mais 1 hora de espera autorizada e paga.' : 'Pague a extensão agora: ela só vale depois do pagamento confirmado, antes de continuar esperando além do tempo pago. Não existe pagar depois.' });
    }
    if (action === 'wait-start') {
      if (!isCourier) return sendErr(res, 403, 'Só o motorista da corrida inicia a espera.');
      if (order.kind !== 'elderly_ride' || !order.roundTrip || order.status !== 'collected')
        return sendErr(res, 409, 'Espera só depois de chegar ao destino com o idoso, em corrida ida e volta.');
      order.status = 'waiting_destination'; order.waitStartedAt = Date.now();
      order.history.push({ status: order.status, at: Date.now(), note: 'Chegou ao destino. Relógio de espera iniciado (franquia de ' + (order.waitFreeMinutes || 0) + ' min).' });
      deliveryNotify(order, [order.familyId], '🕐 Motorista chegou e está aguardando. Relógio de espera rodando no app: ' + (order.waitFreeMinutes || 0) + ' min grátis, depois R$ ' + Number(order.waitPerMinute || 0).toFixed(2).replace('.', ',') + '/min. Estimativa paga: ' + (order.waitEstimatedMinutes || 0) + ' min.');
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }
    if (action === 'wait-end') {
      if (!isCourier) return sendErr(res, 403, 'Só o motorista da corrida encerra a espera.');
      if (order.status !== 'waiting_destination') return sendErr(res, 409, 'A espera não está rodando.');
      order.waitEndedAt = Date.now();
      order.waitActualMinutes = Math.max(0, Math.round((order.waitEndedAt - order.waitStartedAt) / 60000));
      order.waitOverrunMinutes = Math.max(0, order.waitActualMinutes - (order.waitEstimatedMinutes || 0));
      order.status = 'returning';
      order.history.push({ status: order.status, at: Date.now(), note: 'Espera encerrada: ' + order.waitActualMinutes + ' min (estimativa paga ' + (order.waitEstimatedMinutes || 0) + ' min' + (order.waitOverrunMinutes ? ', excedente ' + order.waitOverrunMinutes + ' min SEM extensão paga registrado para a Gestora' : '') + '). Voltando.' });
      deliveryNotify(order, [order.familyId], '🚗 Consulta terminou: motorista voltando com o idoso. Espera total: ' + order.waitActualMinutes + ' min.');
      if (order.waitOverrunMinutes) deliveryNotify(order, managerIds(), '⚠️ Espera do idoso passou da estimativa em ' + order.waitOverrunMinutes + ' min. Confira o excedente com a família/motorista.');
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }
    if (action === 'deliver') {
      const ownDelivery = (order.fulfillment === 'pharmacy_own' || order.status === 'ready_pickup') && isPharmacy;
      if (!isCourier && !ownDelivery && u.role !== 'manager') return sendErr(res, 403, 'Só quem entrega confirma a entrega.');
      if (!['collected','out_for_delivery','ready_pickup','returning'].includes(order.status)) return sendErr(res, 409, 'Entrega só depois da coleta/saída.');
      if (order.kind === 'elderly_ride' && order.roundTrip && order.status !== 'returning')
        return sendErr(res, 409, 'Corrida ida e volta: inicie a espera no destino e encerre a espera para voltar antes de concluir.');
      const photo = body && body.photo;
      const receiverName = String((body && body.receiverName) || '').trim().slice(0, 120);
      if (!['caregiver_ride','elderly_ride','person_ride'].includes(order.kind) && !validPhotoDataUrl(photo)) {
        return sendErr(res, 400, 'Tire a foto da entrega para confirmar.');
      }
      if (!['caregiver_ride','elderly_ride','person_ride'].includes(order.kind) && !receiverName) {
        return sendErr(res, 400, 'Informe o nome de quem recebeu.');
      }
      order.deliveryPhoto = validPhotoDataUrl(photo) ? photo : null;
      order.receiverName = receiverName || (order.kind === 'caregiver_ride' ? 'Cuidador(a) chegou ao plantão' : order.kind === 'elderly_ride' ? 'Idoso chegou ao destino' : order.kind === 'person_ride' ? 'Passageiro chegou ao destino' : null);
      order.status = 'delivered';
      order.deliveredAt = Date.now();
      order.history.push({ status: 'delivered', at: Date.now(), note: 'Entregue para ' + order.receiverName + '.' });
      await settleDeliveryOrder(order);
      if (order.kind === 'shop' && order.shopOrderId) {
        const shopOrder = (db.shopOrders || []).find(o => o.id === order.shopOrderId);
        if (shopOrder && shopOrder.status !== 'delivered') {
          shopOrder.status = 'delivered';
          shopOrder.history = shopOrder.history || [];
          shopOrder.history.push({ status: 'delivered', at: Date.now(), note: 'Entregue por ' + (order.vehicleType === 'car' ? 'motorista' : 'motoqueiro') + ' para ' + order.receiverName + '.' });
        }
      }
      deliveryNotify(order, [order.familyId], order.kind === 'caregiver_ride'
        ? '✅ Chegada ao plantão confirmada. Bom plantão!'
        : order.kind === 'person_ride' ? '✅ Você chegou ao destino. Avalie a corrida no app!'
        : order.kind === 'elderly_ride' ? '✅ Idoso chegou ao destino.'
        : '✅ Encomenda entregue para ' + order.receiverName + '. Obrigado!');
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u) });
    }
    if (action === 'messages' && method === 'GET') {
      if (!isOwner && !isCourier && u.role !== 'manager') return sendErr(res, 403, 'Este pedido não é seu.');
      const visible = db.messages.filter(m => m.deliveryOrderId === order.id && m.kind === 'delivery_chat'
        && (u.role === 'manager' || m.toUserId === u.id || m.fromUserId === u.id));
      return sendJson(res, 200, visible.sort((x,y)=>x.createdAt-y.createdAt));
    }
    if (action === 'messages' && method === 'POST') {
      if (!isOwner && !isCourier) return sendErr(res, 403, 'Chat só entre quem pediu e quem está na corrida.');
      if (!order.courierId) return sendErr(res, 409, 'O chat abre quando o motorista/motoqueiro aceitar.');
      if (['cancelled','expired_unpaid'].includes(order.status)) return sendErr(res, 409, 'Esta corrida foi encerrada/cancelada.');
      const text = String((body && body.text) || '').trim().slice(0, 2000);
      if (!text) return sendErr(res, 400, 'mensagem vazia');
      const otherId = u.id === order.familyId ? order.courierId : order.familyId;
      const msg = { id: nextId('m'), orderId: null, deliveryOrderId: order.id, toUserId: otherId,
        fromUserId: u.id, fromRole: u.role, text, kind: 'delivery_chat', createdAt: Date.now() };
      db.messages.push(msg);
      await saveDb();
      sendPushToUsers([otherId], { title: '💬 Nova mensagem na corrida', body: text.slice(0,140),
        tag: 'delivery-chat-' + order.id, url: '/', kind: 'delivery_chat', deliveryOrderId: order.id },
        { urgency: 'high', ttl: 86400 });
      return sendJson(res, 201, msg);
    }
    if (action === 'rate') {
      if (!isOwner) return sendErr(res, 403, 'Só quem pediu avalia a corrida.');
      if (order.status !== 'delivered') return sendErr(res, 409, 'Avaliação só depois de chegar ao destino.');
      if (order.rating) return sendErr(res, 409, 'Você já avaliou esta corrida.');
      const stars = Math.round(Number(body && body.stars) || 0);
      if (!(stars >= 1 && stars <= 5)) return sendErr(res, 400, 'Escolha de 1 a 5 estrelas.');
      order.rating = { stars, comment: String((body && body.comment) || '').slice(0, 500), at: Date.now() };
      order.history.push({ status: order.status, at: Date.now(), note: 'Corrida avaliada: ' + stars + ' estrela(s).' });
      await saveDb();
      return sendJson(res, 200, { order: deliveryOrderView(order, u), note: 'Obrigado pela avaliação!' });
    }
    return sendErr(res, 404, 'rota não encontrada');
  }
  if (method === 'POST' && pathname === '/api/courier/online') {
    const u = needRole(['courier','driver']); if (!u) return;
    if (u.approvalStatus !== 'approved') return sendErr(res, 403, 'Seu cadastro está bloqueado pela Gestora. Fale com a Prepara Téc.');
    if (body && body.online) { const bgErr = transportBackgroundCheckError(u); if (bgErr) return sendErr(res, 403, bgErr); }
    u.online = !!(body && body.online);
    u.lastSeenAt = Date.now();
    // Offline mantém a última localização conhecida (mapa da Gestora,
    // selo OFFLINE com horário) — não apaga mais ao sair do online.
    await saveDb();
    return sendJson(res, 200, { online: u.online });
  }
  if (method === 'POST' && pathname === '/api/courier/location') {
    const u = needRole(['courier','driver']); if (!u) return;
    const active = (db.deliveryOrders || []).find(o => o.courierId === u.id && ['courier_accepted','collected','waiting_destination','returning'].includes(o.status));
    if (!u.online && !active) return sendErr(res, 403, 'Localização só é compartilhada online ou em corrida.');
    const loc = parseLocation(body);
    if (!loc) return sendErr(res, 400, 'envie sua localização (lat/lng)');
    u.lastLocation = loc;
    if (active) { active.courierLat = loc.lat; active.courierLng = loc.lng; active.courierLocAt = loc.at; }
    await saveDb();
    return sendJson(res, 200, { ok: true, locationAt: loc.at, activeDeliveryId: active ? active.id : null });
  }
  if (method === 'POST' && pathname === '/api/pharmacy/logo') {
    const u = needRole(['pharmacy']); if (!u) return;
    const ph = pharmacyOf(u);
    if (!ph) return sendErr(res, 404, 'Loja não encontrada.');
    const logo = cleanStoreLogo(body && body.logo);
    if (logo === null) return sendErr(res, 400, 'Imagem inválida ou muito grande. Envie o logotipo/foto da loja em imagem menor.');
    ph.logo = logo || null;
    await saveDb();
    return sendJson(res, 200, { pharmacy: pharmacyView(ph, u) });
  }
  if (method === 'POST' && pathname === '/api/pharmacy/products') {
    const u = needRole(['pharmacy']); if (!u) return;
    const ph = pharmacyOf(u);
    if (!ph) return sendErr(res, 404, 'Farmácia não encontrada.');
    if (ph.status !== 'approved') return sendErr(res, 403, 'Sua farmácia ainda aguarda aprovação da Gestora para vender.');
    const b = body || {};
    const name = String(b.name || '').trim().slice(0, 160);
    const price = round2(Number(b.netPrice != null ? b.netPrice : b.price));
    const stock = Math.max(0, Math.min(100000, Math.round(Number(b.stock) || 0)));
    const photo = cleanProductPhoto(b.photo);
    if (!name) return sendErr(res, 400, 'Informe o nome do produto.');
    if (!(price > 0)) return sendErr(res, 400, 'Informe quanto você quer receber pelo produto.');
    if (photo === null) return sendErr(res, 400, 'Foto do produto inválida ou muito grande. Envie uma foto menor.');
    const pr = { id: nextId('phprod'), pharmacyId: ph.id, name, size: String(b.size || '').trim().slice(0, 80), packageSize: cleanPackageSize(b.packageSize), weightKg: cleanWeightKg(b.weightKg),
      price, netPrice: price, netPriceV1: true, stock, photo: photo || null, description: String(b.description || '').slice(0, 600),
      active: b.active !== false, createdAt: Date.now(), updatedAt: Date.now() };
    db.pharmacyProducts.push(pr);
    await saveDb();
    return sendJson(res, 201, pharmacyProductView(pr, u));
  }
  const mPhProd = pathname.match(/^\/api\/pharmacy\/products\/([^/]+)\/(update|deactivate|activate)$/);
  if (method === 'POST' && mPhProd) {
    const u = needRole(['pharmacy','manager']); if (!u) return;
    const pr = (db.pharmacyProducts || []).find(x => x.id === mPhProd[1]);
    if (!pr) return sendErr(res, 404, 'Produto não encontrado.');
    if (u.role === 'pharmacy' && (!pharmacyOf(u) || pharmacyOf(u).id !== pr.pharmacyId)) return sendErr(res, 403, 'Este produto não é da sua farmácia.');
    const b = body || {};
    if (mPhProd[2] === 'deactivate') pr.active = false;
    else if (mPhProd[2] === 'activate') pr.active = true;
    else {
      if (b.name != null) pr.name = String(b.name).trim().slice(0, 160) || pr.name;
      if (b.size != null) pr.size = String(b.size).trim().slice(0, 80);
      if (b.packageSize != null) pr.packageSize = cleanPackageSize(b.packageSize);
      if (b.weightKg != null) pr.weightKg = cleanWeightKg(b.weightKg);
      if (b.description != null) pr.description = String(b.description).slice(0, 600);
      if (b.netPrice != null || b.price != null) { const price = round2(Number(b.netPrice != null ? b.netPrice : b.price)); if (!(price > 0)) return sendErr(res, 400, 'Informe quanto você quer receber.'); pr.netPrice = price; pr.price = price; pr.netPriceV1 = true; }
      if (b.stock != null) pr.stock = Math.max(0, Math.min(100000, Math.round(Number(b.stock) || 0)));
      if (b.active != null) pr.active = !!b.active;
      if (b.photo != null) {
        const photo = cleanProductPhoto(b.photo);
        if (photo === null) return sendErr(res, 400, 'Foto do produto inválida ou muito grande. Envie uma foto menor.');
        pr.photo = photo || null;
      }
    }
    pr.updatedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, pharmacyProductView(pr, u));
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/approve/')) {
    const u = needRole(['manager']); if (!u) return;
    const target = findUserById(pathname.split('/').pop());
    if (!target || !['courier','driver','pharmacy','rental'].includes(target.role)) return sendErr(res, 404, 'Motoqueiro/motorista/farmácia/locador não encontrado.');
    const decision = body && body.decision;
    if (!['approve','reject'].includes(decision)) return sendErr(res, 400, 'Decida: aprovar ou recusar.');
    if (decision === 'approve' && transportBackgroundCheckError(target)) return sendErr(res, 400, 'Não dá para liberar motorista/motoqueiro sem CNH e atestado conferidos. Peça para enviar na aba Conta.');
    target.approvalStatus = decision === 'approve' ? 'approved' : 'rejected';
    if (decision === 'approve') target.disabledAt = null;
    if (decision === 'reject') {
      target.online = false;
      db.sessions = (db.sessions || []).filter(sx => sx.userId !== target.id);
    }
    if (target.role === 'pharmacy') {
      const ph = pharmacyOf(target);
      if (ph) ph.status = target.approvalStatus;
    }
    db.messages.push({ id: nextId('m'), orderId: null, toUserId: target.id, fromUserId: u.id, fromRole: 'manager',
      text: decision === 'approve'
        ? (target.role === 'courier' ? '✅ Cadastro de motoqueiro aprovado! Fique online para receber corridas.' : target.role === 'driver' ? '✅ Cadastro de motorista aprovado! Fique online para receber corridas de carro.' : target.role === 'rental' ? '✅ Cadastro de locador aprovado! Seus itens já aparecem para a família na Locação de camas e utensílios.' : '✅ Farmácia aprovada! Cadastre seus produtos para vender.')
        : 'Seu cadastro foi bloqueado pela Gestora. Fale com a Prepara Téc para saber o motivo.',
      kind: 'system', createdAt: Date.now() });
    await saveDb();
    return sendJson(res, 200, sanitizeUser(target, true));
  }

  // ---- Locações de camas e utensílios (Bruno 2026-12-23) -------------------
  if (method === 'GET' && pathname === '/api/rentals') {
    const u = needAuth(); if (!u) return;
    if (expireRentalOrders()) await saveDb();
    const cfg = rentalConfig();
    const items = (db.rentalItems || [])
      .filter(it => it.active && rentalOwnerApproved(findUserById(it.ownerId)))
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(it => rentalItemView(it, u));
    const out = { items, types: RENTAL_ITEM_TYPES };
    if (u.role === 'family') {
      for (const o of (db.rentalOrders || []).filter(x => x.familyId === u.id)) await refreshRentalPaymentStatus(o);
      out.myOrders = (db.rentalOrders || []).filter(x => x.familyId === u.id)
        .sort((a, b) => b.createdAt - a.createdAt).slice(0, 30).map(o => rentalOrderView(o, u));
    }
    if (u.role === 'rental') {
      out.approvalStatus = u.approvalStatus || 'pending';
      out.commissionPct = cfg.commissionPct;
      out.myItems = (db.rentalItems || []).filter(x => x.ownerId === u.id)
        .sort((a, b) => b.createdAt - a.createdAt).map(it => rentalItemView(it, u));
      // Pedido sem pagamento é invisível ao locador (família paga primeiro).
      out.orders = (db.rentalOrders || []).filter(x => x.ownerId === u.id && rentalPaid(x))
        .sort((a, b) => b.createdAt - a.createdAt).slice(0, 50).map(o => rentalOrderView(o, u));
      out.myContract = rentalContractView(rentalLatestContract(u.id), u);
      out.approvedContract = rentalContractView(rentalApprovedContract(u.id), u);
      out.contractTemplateFields = rentalContractFields(u, (rentalLatestContract(u.id) || {}).fields);
      out.contractNeedsReapproval = rentalContractNeedsReapproval(u.id);
    }
    return sendJson(res, 200, out);
  }
  if (method === 'POST' && pathname === '/api/rentals/profile') {
    const u = needRole(['rental']); if (!u) return;
    const b = body || {};
    if (b.rentalName != null) u.rentalName = String(b.rentalName).trim().slice(0, 160) || null;
    if (b.rentalAreas != null) u.rentalAreas = String(b.rentalAreas).trim().slice(0, 300);
    if (b.city != null) u.city = String(b.city).trim().slice(0, 100) || null;
    await saveDb();
    return sendJson(res, 200, { user: sanitizeUser(u, true) });
  }

  if (method === 'POST' && pathname === '/api/rentals/contract') {
    const u = needRole(['rental']); if (!u) return;
    const b = body || {};
    const fields = rentalContractFields(u, b.fields || b);
    const originalText = String(b.originalText || '').slice(0, 30000);
    let originalFile = null;
    if (b.originalFileDataUrl) {
      const m = String(b.originalFileDataUrl).match(/^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!m || String(b.originalFileDataUrl).length > 10 * 1024 * 1024)
        return sendErr(res, 400, 'Arquivo do contrato inválido ou muito grande. Envie PDF ou foto de até cerca de 7 MB, ou cole o texto do contrato.');
      originalFile = { dataUrl: String(b.originalFileDataUrl), mime: m[1],
        name: String(b.originalFileName || (m[1] === 'application/pdf' ? 'contrato.pdf' : 'contrato.jpg')).slice(0, 160) };
    }
    const c = { id: nextId('rentcontract'), ownerId: u.id, status: 'pending', version: null,
      fields, originalText, originalFile,
      conflictFlags: rentalContractConflictFlags(originalText + '\n' + fields.extraConditions),
      submittedAt: Date.now(), reviewedAt: null };
    db.rentalContracts = db.rentalContracts || [];
    db.rentalContracts.push(c);
    await saveDb();
    return sendJson(res, 201, { contract: rentalContractView(c, u),
      note: 'Contrato enviado para adaptação/aprovação da Gestora. A parte fixa do CuidaGo/Prepara Téc não muda; só a sua parte aprovada aparece para a família.' });
  }
  if (method === 'POST' && pathname === '/api/rentals/items') {
    const u = needRole(['rental']); if (!u) return;
    const b = body || {};
    const type = RENTAL_ITEM_TYPES[b.type] ? b.type : 'outro';
    const name = String(b.name || '').trim().slice(0, 160) || RENTAL_ITEM_TYPES[type].replace(/^\S+\s/, '');
    const netPrice = round2(Number(b.netPrice != null ? b.netPrice : b.price));
    const photo = cleanProductPhoto(b.photo);
    if (!(netPrice > 0)) return sendErr(res, 400, 'Informe quanto você quer receber por mês por este item.');
    if (photo === null) return sendErr(res, 400, 'Foto do item inválida ou muito grande. Envie uma foto menor.');
    const it = { id: nextId('rentitem'), ownerId: u.id, type, name,
      description: String(b.description || '').slice(0, 600),
      photo: photo || null, netPrice,
      city: String(b.city || u.city || '').trim().slice(0, 100),
      areas: String(b.areas || u.rentalAreas || '').trim().slice(0, 300),
      active: b.active !== false, createdAt: Date.now(), updatedAt: Date.now() };
    db.rentalItems.push(it);
    await saveDb();
    return sendJson(res, 201, rentalItemView(it, u));
  }
  const mRentItem = pathname.match(/^\/api\/rentals\/items\/([^/]+)\/(update|deactivate|activate)$/);
  if (method === 'POST' && mRentItem) {
    const u = needRole(['rental', 'manager']); if (!u) return;
    const it = (db.rentalItems || []).find(x => x.id === mRentItem[1]);
    if (!it) return sendErr(res, 404, 'Item não encontrado.');
    if (u.role === 'rental' && it.ownerId !== u.id) return sendErr(res, 403, 'Este item não é seu.');
    const b = body || {};
    if (mRentItem[2] === 'deactivate') it.active = false;
    else if (mRentItem[2] === 'activate') it.active = true;
    else {
      if (b.type != null && RENTAL_ITEM_TYPES[b.type]) it.type = b.type;
      if (b.name != null) it.name = String(b.name).trim().slice(0, 160) || it.name;
      if (b.description != null) it.description = String(b.description).slice(0, 600);
      if (b.city != null) it.city = String(b.city).trim().slice(0, 100);
      if (b.areas != null) it.areas = String(b.areas).trim().slice(0, 300);
      if (b.netPrice != null || b.price != null) {
        const netPrice = round2(Number(b.netPrice != null ? b.netPrice : b.price));
        if (!(netPrice > 0)) return sendErr(res, 400, 'Informe quanto você quer receber por mês.');
        it.netPrice = netPrice;
      }
      if (b.active != null) it.active = !!b.active;
      if (b.photo != null) {
        const photo = cleanProductPhoto(b.photo);
        if (photo === null) return sendErr(res, 400, 'Foto do item inválida ou muito grande. Envie uma foto menor.');
        it.photo = photo || null;
      }
    }
    it.updatedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, rentalItemView(it, u));
  }
  if (method === 'POST' && pathname === '/api/rentals/checkout') {
    const u = needRole(['family']); if (!u) return;
    if (facePhotoError(u)) return sendErr(res, 403, facePhotoError(u), { field: 'photo', needsFacePhoto: true });
    const b = body || {};
    const it = (db.rentalItems || []).find(x => x.id === b.itemId && x.active);
    if (!it) return sendErr(res, 404, 'Este item não está mais disponível. Atualize a lista.');
    const owner = findUserById(it.ownerId);
    if (!rentalOwnerApproved(owner)) return sendErr(res, 409, 'Este locador ainda não foi aprovado pela Gestora. Escolha outro item.');
    const address = cleanAddress(b.address);
    if (!address) return sendErr(res, 400, 'Informe o endereço completo de entrega (rua e cidade).');
    const date = String(b.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendErr(res, 400, 'Escolha a data em que você precisa da entrega.');
    if (date < new Date(Date.now() - 86400000).toISOString().slice(0, 10)) return sendErr(res, 400, 'Essa data já passou. Escolha uma data que ainda vai chegar.');
    const months = Math.max(1, Math.min(12, Math.round(Number(b.months) || 1)));
    // Aceite obrigatório a cada locação, na versão final vigente.
    const contractNow = rentalContractForItem(it);
    if (b.contractAccepted !== true || String(b.contractVersion || '') !== contractNow.version)
      return sendErr(res, 400, 'Leia o termo de locação e toque em "Li e aceito" para continuar. Sem o aceite não dá para pagar.', { needsContractAcceptance: true, contractVersion: contractNow.version });
    const paymentMethod = b.paymentMethod === 'card' ? 'card' : 'pix';
    const cfg = rentalConfig();
    const netMonthly = round2(it.netPrice);
    const grossMonthly = storeGrossPrice(netMonthly, cfg.commissionPct);
    const total = round2(grossMonthly * months);
    const rentalAmount = round2(netMonthly * months);
    const orderId = nextId('rentord');
    const credit = reserveAppCredit(u.id, total, { orderId });
    const order = { id: orderId, familyId: u.id, ownerId: it.ownerId, itemId: it.id,
      item: { id: it.id, type: it.type, typeLabel: RENTAL_ITEM_TYPES[it.type] || '', name: it.name,
        description: it.description || '', photo: it.photo || null, netPrice: netMonthly, price: grossMonthly },
      months, date, address, note: String(b.note || '').slice(0, 500),
      total, rentalAmount, platformAmount: round2(total - rentalAmount), commissionPct: cfg.commissionPct,
      rateSnapshot: makeRateSnapshot({ housePct: cfg.commissionPct,
        receiverPct: round2(100 - cfg.commissionPct), baseAmount: total,
        commissionAmount: round2(total - rentalAmount), receiverAmount: rentalAmount,
        components: [{ label: 'locação', pct: cfg.commissionPct, baseAmount: total,
          commissionAmount: round2(total - rentalAmount), receiverAmount: rentalAmount }] }),
      creditApplied: credit.creditApplied, chargeAmount: credit.chargeAmount, creditRestored: false,
      paymentMethod, status: 'awaiting_payment', paymentExpiresAt: Date.now() + 2 * 3600000,
      payment: null, paymentError: null, pixUnavailable: false,
      acceptedAt: null, deliveredAt: null, returnedAt: null, settledAt: null,
      contractAcceptance: { acceptedAt: Date.now(), version: contractNow.version,
        company: contractNow.company, familyId: u.id, familyName: u.name,
        itemName: it.name, months, total, date, addressText: managerAddrText(address),
        termText: rentalContractText(owner, (rentalApprovedContract(it.ownerId) || {}).fields,
          { itemName: it.name, monthlyTotal: grossMonthly, months, total, date, addressText: managerAddrText(address) }) },
      history: [{ status: 'awaiting_payment', at: Date.now(), note: 'Pedido de locação criado com aceite do termo (' + contractNow.version + '), aguardando pagamento. O locador ainda não vê.' }],
      createdAt: Date.now(), paidAt: null };
    db.rentalOrders.push(order);
    if (credit.chargeAmount <= 0) {
      order.payment = { provider: 'credito', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null };
      markRentalOrderPaid(order, 'credito');
    } else if (pagamentoReal()) {
      try { await createRentalCharge(order, u); }
      catch (e) {
        if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; }
        else order.paymentError = 'Cobrança não gerada: ' + e.message + ' Toque em tentar de novo ou pague com cartão.';
      }
    } else {
      order.payment = { provider: 'simulado', status: 'pending', amount: credit.chargeAmount, invoiceUrl: null,
        pixPayload: null, pixQrImage: null, createdAt: Date.now(), paidAt: null, lastCheckedAt: null };
    }
    await saveDb();
    return sendJson(res, 201, { order: rentalOrderView(order, u), creditBalance: familyCreditBalance(u.id),
      note: order.paymentError || (order.status === 'paid_waiting_owner'
        ? 'Pago com crédito do app. O locador já foi avisado e o contato está aberto.'
        : 'Pague primeiro por Pix ou cartão. Só depois do pagamento o locador recebe o pedido e o contato abre no chat.') });
  }
  const mRentOrder = pathname.match(/^\/api\/rentals\/orders\/([^/]+)(?:\/(payment-check|payment-retry|cancel|accept|refuse|deliver|return|messages))?$/);
  if (mRentOrder && (method === 'GET' || method === 'POST')) {
    const u = needAuth(); if (!u) return;
    const order = (db.rentalOrders || []).find(o => o.id === mRentOrder[1]);
    if (!order) return sendErr(res, 404, 'Pedido de locação não encontrado.');
    const action = mRentOrder[2] || null;
    const isFamily = order.familyId === u.id;
    const isOwner = order.ownerId === u.id;
    if (!isFamily && !isOwner && u.role !== 'manager') return sendErr(res, 403, 'Este pedido não é seu.');
    if (expireRentalOrders()) await saveDb();
    // Sem pagamento, o locador não vê nem o pedido nem o contato.
    if (isOwner && !rentalPaid(order)) return sendErr(res, 404, 'Pedido de locação não encontrado.');
    if (method === 'GET' && !action) {
      if (isFamily) await refreshRentalPaymentStatus(order);
      return sendJson(res, 200, rentalOrderView(order, u));
    }
    if (action === 'messages') {
      if (!rentalPaid(order) || ['cancelled', 'refused', 'expired_unpaid'].includes(order.status)) {
        return sendErr(res, 403, 'O contato/chat abre depois do pagamento confirmado.');
      }
      if (method === 'GET') {
        const msgs = (db.messages || []).filter(m => m.rentalOrderId === order.id && m.kind === 'rental_chat')
          .sort((a, b) => a.createdAt - b.createdAt)
          .map(m => ({ id: m.id, fromUserId: m.fromUserId, fromRole: m.fromRole, text: m.text, createdAt: m.createdAt }));
        return sendJson(res, 200, msgs);
      }
      const text = String((body && body.text) || '').trim().slice(0, 1000);
      if (!text) return sendErr(res, 400, 'Escreva a mensagem.');
      const msg = { id: nextId('m'), orderId: null, rentalOrderId: order.id,
        toUserId: isFamily ? order.ownerId : order.familyId,
        fromUserId: u.id, fromRole: u.role, text, kind: 'rental_chat', createdAt: Date.now() };
      db.messages.push(msg);
      sendPushToUsers([msg.toUserId], { title: '🛏️ Mensagem da locação', body: text.slice(0, 120),
        tag: 'rental-chat-' + order.id, url: '/', kind: 'rental_chat', rentalOrderId: order.id },
        { urgency: 'high', ttl: 86400 });
      await saveDb();
      return sendJson(res, 201, { id: msg.id, fromUserId: msg.fromUserId, fromRole: msg.fromRole, text: msg.text, createdAt: msg.createdAt });
    }
    if (method !== 'POST') return sendErr(res, 405, 'Método não permitido.');
    if (action === 'payment-check') {
      if (!isFamily && u.role !== 'manager') return sendErr(res, 403, 'Este pedido não é seu.');
      if (!pagamentoReal() && order.status === 'awaiting_payment') markRentalOrderPaid(order, 'simulado');
      else await refreshRentalPaymentStatus(order, true);
      await saveDb();
      return sendJson(res, 200, { order: rentalOrderView(order, u) });
    }
    if (action === 'payment-retry') {
      if (!isFamily) return sendErr(res, 403, 'Este pedido não é seu.');
      if (!['awaiting_payment', 'expired_unpaid'].includes(order.status)) return sendErr(res, 409, 'Este pedido já foi pago ou encerrado.');
      const wantMethod = body && ['pix', 'card'].includes(body.method) ? body.method : null;
      if ((wantMethod && wantMethod !== order.paymentMethod) || (order.payment && order.payment.status === 'declined')) {
        try {
          const g = await guardChargeReplacement(order.payment);
          if (g.confirmed) { order.payment.paidChargeId = order.payment.chargeId; markRentalOrderPaid(order, 'conferencia'); await saveDb(); return sendJson(res, 200, { order: rentalOrderView(order, u), note: '✅ Pagamento já estava confirmado — locação liberada, sem pagar de novo.' }); }
        } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
        if (order.payment && order.payment.chargeId) order._prevChargeIds = [...new Set([...(order._prevChargeIds || []), order.payment.chargeId])];
        order.payment = null; if (wantMethod) order.paymentMethod = wantMethod;
      }
      if (order.creditRestored) {
        if (order.payment && order.payment.chargeId) {
          try {
            const g = await guardChargeReplacement(order.payment);
            if (g.confirmed) { order.payment.paidChargeId = order.payment.chargeId; markRentalOrderPaid(order, 'conferencia'); await saveDb(); return sendJson(res, 200, { order: rentalOrderView(order, u), note: '✅ Pagamento já estava confirmado — locação liberada, sem pagar de novo.' }); }
          } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
          order._prevChargeIds = [...new Set([...(order._prevChargeIds || []), order.payment.chargeId])];
        }
        reReserveRestoredCredit(order, order.familyId, { orderId: order.id });
      }
      order.status = 'awaiting_payment';
      order.paymentExpiresAt = Date.now() + 2 * 3600000;
      if (!pagamentoReal()) {
        markRentalOrderPaid(order, 'simulado');
      } else {
        try { order.paymentError = null; await createRentalCharge(order, u); if (order.payment && order._prevChargeIds) { order.payment.previousChargeIds = order._prevChargeIds; delete order._prevChargeIds; } }
        catch (e) {
          if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; }
          else order.paymentError = 'Cobrança não gerada: ' + e.message;
        }
      }
      await saveDb();
      return sendJson(res, 200, { order: rentalOrderView(order, u) });
    }
    if (action === 'cancel') {
      if (!isFamily && u.role !== 'manager') return sendErr(res, 403, 'Este pedido não é seu.');
      if (['in_rental', 'returned'].includes(order.status)) return sendErr(res, 409, 'Item já entregue: combine a retirada com o locador pelo chat ou fale com a Gestora.');
      if (['cancelled', 'refused', 'expired_unpaid'].includes(order.status)) return sendErr(res, 409, 'Este pedido já está encerrado.');
      const wasPaid = rentalPaid(order);
      order.status = 'cancelled';
      order.cancelledAt = Date.now();
      let credited = 0;
      if (wasPaid) credited = refundRentalAsCredit(order, 'Locação cancelada antes da entrega');
      else restoreAppCredit(order, order.familyId, 'Crédito devolvido: locação cancelada sem pagar');
      order.history = order.history || [];
      order.history.push({ status: 'cancelled', at: Date.now(), note: wasPaid ? 'Cancelado antes da entrega; R$ ' + credited.toFixed(2).replace('.', ',') + ' voltaram como crédito no app.' : 'Cancelado sem pagamento; locador nunca viu.' });
      if (wasPaid) rentalNotify(order, [order.ownerId, ...managerIds()],
        '🛏️ A família cancelou a locação de "' + ((order.item && order.item.name) || 'item') + '" antes da entrega. Não entregue. O valor voltou para a família como crédito no app.',
        '🛏️ Locação cancelada');
      await saveDb();
      return sendJson(res, 200, { order: rentalOrderView(order, u),
        note: wasPaid ? 'Cancelado. O valor voltou como crédito no app para o próximo pedido.' : 'Pedido cancelado.' });
    }
    if (action === 'accept' || action === 'refuse' || action === 'deliver' || action === 'return') {
      if (!isOwner && u.role !== 'manager') return sendErr(res, 403, 'Só o locador deste pedido pode fazer isso.');
      order.history = order.history || [];
      if (action === 'accept') {
        if (order.status !== 'paid_waiting_owner') return sendErr(res, 409, 'Este pedido não está aguardando aceite.');
        order.status = 'accepted'; order.acceptedAt = Date.now();
        order.history.push({ status: 'accepted', at: Date.now(), note: 'Locador aceitou; vai entregar e montar por conta dele.' });
        rentalNotify(order, [order.familyId], '✅ O locador aceitou sua locação de "' + ((order.item && order.item.name) || 'item') + '". Combine a entrega pelo chat do pedido.', '🛏️ Locador aceitou');
      } else if (action === 'refuse') {
        if (!['paid_waiting_owner', 'accepted'].includes(order.status)) return sendErr(res, 409, 'Este pedido não pode mais ser recusado.');
        order.status = 'refused'; order.refusedAt = Date.now();
        const credited = refundRentalAsCredit(order, 'Locador recusou a locação');
        order.history.push({ status: 'refused', at: Date.now(), note: 'Locador recusou; R$ ' + credited.toFixed(2).replace('.', ',') + ' voltaram à família como crédito.' });
        rentalNotify(order, [order.familyId, ...managerIds()],
          '🛏️ O locador não conseguiu atender sua locação de "' + ((order.item && order.item.name) || 'item') + '". R$ ' + credited.toFixed(2).replace('.', ',') + ' voltaram como crédito no app. Escolha outro item na Locação de camas e utensílios.',
          '🛏️ Locação recusada — crédito de volta');
      } else if (action === 'deliver') {
        if (!['paid_waiting_owner', 'accepted'].includes(order.status)) return sendErr(res, 409, 'Aceite o pedido antes de marcar a entrega.');
        order.status = 'in_rental'; order.deliveredAt = Date.now();
        order.history.push({ status: 'in_rental', at: Date.now(), note: 'Locador entregou e montou; repasse do líquido liberado na carteira dele.' });
        await settleRentalOrder(order);
        rentalNotify(order, [order.familyId],
          '🛏️ Seu item de locação foi entregue e montado. Confira estado e funcionamento e avise pelo chat se algo estiver errado. No fim do período, o locador retira.',
          '🛏️ Item entregue');
        rentalNotify(order, [order.ownerId],
          '💰 Entrega confirmada: R$ ' + Number(order.rentalAmount || 0).toFixed(2).replace('.', ',') + ' da locação foram liberados na sua carteira (' + (order.paymentMethod === 'card' ? 'cartão: a receber em até 2 dias úteis' : 'Pix: imediato') + '). Veja em Carteira.',
          '💰 Locação liberada na carteira');
      } else if (action === 'return') {
        if (order.status !== 'in_rental') return sendErr(res, 409, 'Só dá para marcar a retirada depois da entrega.');
        order.status = 'returned'; order.returnedAt = Date.now();
        order.history.push({ status: 'returned', at: Date.now(), note: 'Locador retirou o item; locação encerrada.' });
        rentalNotify(order, [order.familyId], '🛏️ O locador retirou o item e a locação foi encerrada. Obrigado por usar o CuidaGo!', '🛏️ Locação encerrada');
      }
      await saveDb();
      return sendJson(res, 200, { order: rentalOrderView(order, u) });
    }
    return sendErr(res, 404, 'Ação não encontrada.');
  }
  if (method === 'GET' && pathname === '/api/manager/rentals') {
    const u = needRole(['manager']); if (!u) return;
    if (expireRentalOrders()) await saveDb();
    const owners = db.users.filter(x => x.role === 'rental' && !x.deletedAt)
      .sort((a, b) => (a.approvalStatus === 'pending' ? 0 : 1) - (b.approvalStatus === 'pending' ? 0 : 1) || b.createdAt - a.createdAt)
      .map(x => ({ ...sanitizeUser(x, true),
        items: (db.rentalItems || []).filter(it => it.ownerId === x.id).map(it => rentalItemView(it, u)) }));
    return sendJson(res, 200, {
      commissionPct: rentalConfig().commissionPct,
      owners,
      items: (db.rentalItems || []).sort((a, b) => b.createdAt - a.createdAt).map(it => rentalItemView(it, u)),
      orders: (db.rentalOrders || []).sort((a, b) => b.createdAt - a.createdAt).slice(0, 100).map(o => rentalOrderView(o, u)),
      contracts: (db.rentalContracts || []).sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.submittedAt - a.submittedAt)
        .slice(0, 100).map(c => rentalContractView(c, u)),
    });
  }
  const mRentContract = pathname.match(/^\/api\/manager\/rentals\/contracts\/([^/]+)\/(approve|reject)$/);
  if (method === 'POST' && mRentContract) {
    const u = needRole(['manager']); if (!u) return;
    const c = (db.rentalContracts || []).find(x => x.id === mRentContract[1]);
    if (!c) return sendErr(res, 404, 'Contrato de locação não encontrado.');
    const owner = findUserById(c.ownerId);
    if (mRentContract[2] === 'reject') {
      c.status = 'rejected'; c.reviewedAt = Date.now();
      await saveDb();
      return sendJson(res, 200, { contract: rentalContractView(c, u), note: 'Contrato recusado. A família continua vendo a última versão aprovada ou o termo padrão.' });
    }
    // Gestora pode editar a parte do locador antes de aprovar; a parte fixa
    // é gerada pelo servidor e não é editável aqui.
    const b = body || {};
    c.fields = rentalContractFields(owner, { ...c.fields, ...(b.fields || {}) }); // fonte unica: dados da empresa sempre do cadastro atual
    c.conflictFlags = rentalContractConflictFlags((c.originalText || '') + '\n' + c.fields.extraConditions);
    for (const other of (db.rentalContracts || []))
      if (other.ownerId === c.ownerId && other.id !== c.id && other.status === 'approved') other.status = 'superseded';
    c.version = (db.rentalContracts || []).filter(x => x.ownerId === c.ownerId && x.version).length + 1;
    c.status = 'approved'; c.reviewedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, { contract: rentalContractView(c, u),
      note: 'Contrato adaptado aprovado (versão ' + c.version + '). É esta versão final que a família lê e aceita a cada locação.' });
  }

  // ---- Orders ---------------------------------------------------------------
  // ---- Missões Empresas 5x2 (Bruno 2026-12-30) ---------------------------
  // Empresa lança e paga antes; trabalhador só vê/aceita missão paga.
  if (method === 'POST' && pathname === '/api/missions/preview') {
    const u = needRole(['company']); if (!u) return;
    if (u.approvalStatus !== 'approved') return sendErr(res, 403, 'Sua empresa ainda aguarda aprovação da Gestora.');
    const b = body || {};
    const amount = round2(Number(b.amount));
    if (!(amount > 0)) return sendErr(res, 400, 'Informe o valor da missão.');
    const workerAmount = round2(amount - round2(amount * missionsConfig().commissionPct / 100));
    let hours = MISSION_WORKLOADS.includes(Number(b.workloadHours)) ? Number(b.workloadHours) : null;
    if (!hours && b.startTime && b.endTime) { const d = missionDurationMin({ startTime: b.startTime, endTime: b.endTime }); if (d) hours = d / 60; }
    const floorErr = hours ? missionFloorError(hours, amount) : null;
    if (floorErr) return sendJson(res, 200, { amount, hours, belowFloor: true, floorMessage: floorErr.message });
    return sendJson(res, 200, { amount, workerAmount, hours, belowFloor: false });
  }
  if (method === 'POST' && pathname === '/api/missions') {
    const u = needRole(['company']); if (!u) return;
    if (u.approvalStatus !== 'approved') return sendErr(res, 403, 'Sua empresa ainda aguarda aprovação da Gestora para lançar missões. Assim que aprovar, você lança e paga aqui mesmo.');
    if (!u.companyPhoto) return sendErr(res, 422, 'Envie a foto da empresa (logotipo ou fachada) na aba Conta para lançar missões.', { field: 'companyPhoto' });
    const b = body || {};
    const profession = String(b.profession || '');
    if (!MISSION_PROFESSIONS[profession]) return sendErr(res, 400, 'Escolha a função da missão: empacotador, caixa, repositor, faxina, estoquista ou outra. Cuidador não entra nas missões de empresa.');
    const date = String(b.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date+'T12:00:00-03:00').toISOString().slice(0,10)!==date) return sendErr(res, 400, 'Informe o dia da missão.');
    const todaySp = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    if (date < todaySp) return sendErr(res, 400, 'O dia da missão já passou. Escolha hoje ou um dia futuro.');
    const startTime = String(b.startTime || '');
    let endTime = String(b.endTime || '');
    // Carga horária 6h/8h/12h por dia (Bruno 2026-12-30): empresa escolhe,
    // fim calculado do início (pode virar a noite); sem opção = personalizada início/fim.
    const workloadHours = MISSION_WORKLOADS.includes(Number(b.workloadHours)) ? Number(b.workloadHours) : null;
    if (!/^\d{2}:\d{2}$/.test(startTime)) return sendErr(res, 400, 'Informe o horário de início da missão.');
    if (workloadHours) {
      const endMin = (missionToMin(startTime) + workloadHours * 60) % 1440;
      endTime = String(Math.floor(endMin / 60)).padStart(2, '0') + ':' + String(endMin % 60).padStart(2, '0');
    } else if (!/^\d{2}:\d{2}$/.test(endTime) || endTime === startTime) return sendErr(res, 400, 'Escolha a carga horária: 6h, 8h, 10h ou 12h por dia — ou personalizada com início e fim diferentes.');
    const schedulingMode = b.schedulingMode === 'today' ? 'today' : 'scheduled';
    if (schedulingMode === 'today' && date !== todaySp) return sendErr(res, 400, 'Para pedir para hoje, a data precisa ser hoje. Para outro dia, escolha Agendar.');
    const startsMs = missionStartsAtMs({ date, startTime });
    if (!startsMs || startsMs <= Date.now()) return sendErr(res, 400, schedulingMode==='today' ? 'Escolha um horário de início ainda hoje, depois de agora.' : 'Escolha um dia e horário futuros para agendar a missão.');
    const amount = round2(Number(b.amount));
    if (!(amount >= 10 && amount <= 100000)) return sendErr(res, 400, 'Informe o valor da missão. É o valor total que sua empresa paga; o trabalhador recebe o valor mostrado na tela ao lançar.');
    const address = cleanAddress(b.address) || (u.companyAddress ? { ...u.companyAddress } : null);
    if (!address) return sendErr(res, 400, 'Informe o local da missão: rua e cidade (pode ser o endereço da empresa).');
    const paymentMethod = b.paymentMethod === 'card' ? 'card' : 'pix';
    // Snapshot da comissão vigente: mudar a taxa na Gestora depois NÃO
    // muda missão já lançada (nem paga, nem aguardando pagamento).
    const commissionPct = missionsConfig().commissionPct;
    const commissionAmount = round2(amount * commissionPct / 100);
    const workerAmount = round2(amount - commissionAmount);
    const durationMin = missionDurationMin({ startTime, endTime });
    const floorErr = missionFloorError(durationMin / 60, amount);
    if (floorErr) return sendErr(res, 400, floorErr.message, { code: 'below_floor' });
    const credit = reserveAppCredit(u.id, amount, {});
    const mission = {
      id: nextId('ms'), companyId: u.id, profession,
      title: String(b.title || '').trim().slice(0, 140),
      description: String(b.description || '').trim().slice(0, 1000),
      date, startTime, endTime, workloadHours, schedulingMode, remindersSent: {}, address,
      amount, total: amount, commissionPct, commissionAmount, workerAmount,
      creditApplied: credit.creditApplied, chargeAmount: credit.chargeAmount, creditRestored: false,
      status: 'awaiting_payment', paymentMethod, payment: null,
      paymentError: null, pixUnavailable: false,
      paymentExpiresAt: Date.now() + 2 * 3600000,
      workerId: null, acceptedAt: null, workerDoneAt: null, completedAt: null,
      trackingConsentAt: null, onWayAt: null, workerLat: null, workerLng: null,
      workerLocAccuracy: null, workerLocAt: null, arrivedAt: null,
      arrivedLat: null, arrivedLng: null, trackingStoppedAt: null,
      settledAt: null, payoutEntryId: null, refundedAt: null, refundNote: null,
      history: [{ status: 'awaiting_payment', at: Date.now(), note: 'Missão lançada pela empresa; trabalhador só vê depois do pagamento confirmado.' }],
      createdAt: Date.now(),
    };
    db.missions = db.missions || [];
    stampServiceContract(mission,'missao-empresa',null); db.missions.push(mission);
    if (credit.chargeAmount <= 0) {
      // Crédito no app cobriu tudo: já nasce paga/aberta.
      mission.payment = { provider: 'credito_app', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null };
      markMissionPaid(mission, 'credito_app');
    } else if (!pagamentoReal()) {
      // Sem Asaas (teste local): cobrança simulada pendente; só libera no
      // "Já paguei — conferir" e só fora de produção (pagamentoSimuladoPermitido).
      mission.payment = { provider: 'simulado', status: 'pending', amount: credit.chargeAmount, createdAt: Date.now(), paidAt: null };
    } else {
      try { await createMissionCharge(mission, u); }
      catch (e) {
        if (isPixUnavailable(e.message)) { mission.pixUnavailable = true; mission.paymentError = PIX_AGUARDANDO_MSG; }
        else mission.paymentError = 'Não foi possível gerar a cobrança: ' + e.message + ' Tente de novo ou pague com cartão.';
      }
    }
    await saveDb();
    return sendJson(res, 201, { mission: missionView(mission, u) });
  }
  if (method === 'GET' && pathname === '/api/missions') {
    const u = needRole(['company', 'worker', 'caregiver', 'driver', 'courier', 'manager']); if (!u) return;
    let changed = expireMissions(); if (processMissionReminders()) changed = true;
    if (await expireOpenMissions()) changed = true;
    const all = db.missions || [];
    if (u.role === 'company') {
      for (const m of all.filter(x => x.companyId === u.id && x.status === 'awaiting_payment')) {
        if (await refreshMissionPaymentStatus(m)) changed = true;
      }
    }
    if (changed) await saveDb();
    let list;
    if (u.role === 'manager') list = all;
    else if (u.role === 'company') list = all.filter(m => m.companyId === u.id);
    else list = all.filter(m => m.workerId === u.id
      || (m.status === 'open' && m.payment && m.payment.status === 'paid'
        && !(m.declinedBy || []).includes(u.id))); // não paga = invisível; cuidador/motorista/motoqueiro/trabalhador veem qualquer função; recusada some só p/ quem recusou
    return sendJson(res, 200, {
      missions: list.map(m => missionView(m, u)).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime) || b.createdAt - a.createdAt),
      ...(u.role==='manager' ? { commissionPct: missionsConfig().commissionPct } : {}),
      professions: MISSION_PROFESSIONS, companyTypes: COMPANY_TYPES, workerPlaces: WORKER_PLACES,
    });
  }
  const mMission = pathname.match(/^\/api\/missions\/([^/]+)\/(payment-check|payment-retry|accept|decline|on-way|location|arrived|stop-tracking|worker-done|confirm|cancel)$/);
  if (method === 'POST' && mMission) {
    const u = needAuth(); if (!u) return;
    const mission = (db.missions || []).find(m => m.id === mMission[1]);
    if (!mission) return sendErr(res, 404, 'Missão não encontrada.');
    const action = mMission[2];
    const isOwner = u.role === 'company' && mission.companyId === u.id;
    if (action === 'payment-check') {
      if (!isOwner) return sendErr(res, 403, 'Só a empresa dona da missão confere o pagamento.');
      if (!pagamentoReal() && mission.status === 'awaiting_payment') markMissionPaid(mission, 'simulado');
      else await refreshMissionPaymentStatus(mission, true);
      await saveDb();
      return sendJson(res, 200, { mission: missionView(mission, u) });
    }
    if (action === 'payment-retry') {
      if (!isOwner) return sendErr(res, 403, 'Só a empresa dona da missão troca o meio de pagamento.');
      if (!['awaiting_payment', 'expired_unpaid'].includes(mission.status)) return sendErr(res, 409, 'Esta missão não está aguardando pagamento.');
      const wantMethod = body && body.paymentMethod === 'card' ? 'card' : body && body.paymentMethod === 'pix' ? 'pix' : null;
      mission.paymentExpiresAt = Date.now() + 2 * 3600000;
      if (mission.status === 'expired_unpaid') { reReserveRestoredCredit(mission, u.id, { orderId: mission.id }); mission.status = 'awaiting_payment'; }
      if ((wantMethod && wantMethod !== mission.paymentMethod) || (mission.payment && mission.payment.status === 'declined')) {
        if (mission.payment && mission.payment.chargeId) {
          try {
            const g = await guardChargeReplacement(mission.payment);
            if (g.confirmed) { markMissionPaid(mission, 'polling'); await saveDb(); return sendJson(res, 200, { mission: missionView(mission, u) }); }
          } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
          mission._prevChargeIds = [...new Set([...(mission._prevChargeIds || []), mission.payment.chargeId])];
        }
        mission.payment = null;
        if (wantMethod) mission.paymentMethod = wantMethod;
      }
      if (!pagamentoReal()) {
        if (!mission.payment) mission.payment = { provider: 'simulado', status: 'pending', amount: payableAmount(mission), createdAt: Date.now(), paidAt: null };
        mission.paymentError = null;
      } else if (!mission.payment || !mission.payment.chargeId) {
        try {
          mission.paymentError = null;
          await createMissionCharge(mission, u);
          if (mission._prevChargeIds) { mission.payment.previousChargeIds = mission._prevChargeIds; delete mission._prevChargeIds; }
        } catch (e) {
          if (isPixUnavailable(e.message)) { mission.pixUnavailable = true; mission.paymentError = PIX_AGUARDANDO_MSG; }
          else mission.paymentError = 'Não foi possível gerar a cobrança: ' + e.message + ' Tente de novo ou pague com cartão.';
        }
      } else if (mission.paymentMethod === 'pix' && !mission.payment.pixPayload) {
        await ensurePixQr(mission.payment);
      }
      await saveDb();
      return sendJson(res, 200, { mission: missionView(mission, u) });
    }
    if (action === 'accept') {
      if (!MISSION_PRO_ROLES.includes(u.role)) return sendErr(res, 403, 'Só profissional cadastrado aceita missão: trabalhador, cuidador, motorista ou motoqueiro.');
      if (u.approvalStatus !== 'approved' || u.disabledAt) return sendErr(res, 403, 'Seu cadastro de trabalhador não está liberado para aceitar missões. Fale com a Prepara Téc.');
      if (needsFacePhoto(u)) return sendErr(res, 403, 'Coloque a foto do seu rosto ao vivo na aba Conta para aceitar missões.');
      // Aceite único e atômico: a checagem e a gravação são síncronas,
      // sem await no meio — o segundo trabalhador sempre recebe 409.
      if (missionEndsAtMs(mission) && missionEndsAtMs(mission) <= Date.now()) return sendErr(res, 409, 'Esta missão já terminou o horário e não pode mais ser aceita.');
      if (mission.status !== 'open' || !mission.payment || mission.payment.status !== 'paid') {
        return sendErr(res, 409, mission.workerId && mission.workerId !== u.id
          ? 'Outro trabalhador já aceitou esta missão.'
          : 'Esta missão não está aberta para aceite (só missão paga aparece para aceitar).');
      }
      const conflict = (db.missions || []).find(m => m.id !== mission.id && m.workerId === u.id
        && ['accepted', 'awaiting_confirmation'].includes(m.status) && m.date === mission.date
        && m.startTime < mission.endTime && mission.startTime < m.endTime);
      if (conflict) return sendErr(res, 409, 'Você já tem outra missão aceita neste dia e horário (' + conflict.startTime + '–' + conflict.endTime + ').');
      mission.workerId = u.id;
      mission.status = 'accepted'; stampContractAcceptance(mission, u);
      mission.acceptedAt = Date.now();
      mission.history = mission.history || [];
      mission.history.push({ status: 'accepted', at: Date.now(), note: 'Aceita por ' + u.name + ' (' + (u.role === 'worker' ? (MISSION_PROFESSIONS[u.workerProfession] || u.workerProfession || 'trabalhador') : u.role === 'caregiver' ? 'cuidador cadastrado' : u.role === 'driver' ? 'motorista cadastrado' : 'motoqueiro cadastrado') + ').' });
      const company = findUserById(mission.companyId);
      missionNotify(mission, [mission.companyId],
        '✅ ' + u.name + ' aceitou sua missão de ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession)
        + ' (' + mission.date.split('-').reverse().join('/') + ' ' + mission.startTime + '–' + mission.endTime + ' em ' + managerAddrText(mission.address) + '). No fim, confirme a conclusão no app para liberar o repasse dele.',
        '✅ Trabalhador aceitou sua missão');
      missionNotify(mission, managerIds(),
        '✅ Missão aceita: ' + u.name + ' vai fazer ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession)
        + ' em ' + ((company && (company.companyName || company.name)) || 'empresa') + ' (' + mission.date.split('-').reverse().join('/') + ' ' + mission.startTime + '–' + mission.endTime + ').',
        '✅ Missão Empresas aceita');
      await saveDb();
      return sendJson(res, 200, { mission: missionView(mission, u), message: '✅ Missão aceita! Compareça ' + mission.date.split('-').reverse().join('/') + ' às ' + mission.startTime + ' em ' + managerAddrText(mission.address) + '. Você recebe ' + 'R$ ' + Number(mission.workerAmount).toFixed(2).replace('.', ',') + ' ao concluir.' });
    }
    if (action === 'decline') {
      if (!MISSION_PRO_ROLES.includes(u.role)) return sendErr(res, 403, 'Só profissional cadastrado recusa missão.');
      if (mission.status !== 'open' || mission.workerId === u.id) return sendErr(res, 409, 'Esta missão não está aberta para recusar.');
      mission.declinedBy = [...new Set([...(mission.declinedBy || []), u.id])];
      await saveDb();
      return sendJson(res, 200, { ok: true, message: 'Missão recusada. Ela sumiu da sua lista; os outros profissionais continuam podendo aceitar.' });
    }
    // ---- Acompanhamento de rota da missão (2026-12-30) -------------------
    // Trabalhador que aceitou toca "Estou a caminho" consentindo: só então
    // o GPS é guardado e a empresa vê última posição/hora + mapa. Sem
    // consentimento nada é compartilhado (location sem consentimento = 403).
    // Atualização periódica vem do app com a tela aberta; "Cheguei" é o
    // check-in e encerra o compartilhamento; "Parar" revoga e apaga a posição.
    if (['on-way', 'location', 'arrived', 'stop-tracking'].includes(action)) {
      if (!MISSION_PRO_ROLES.includes(u.role) || mission.workerId !== u.id)
        return sendErr(res, 403, 'Só o profissional que aceitou esta missão compartilha a rota dela.');
      if (mission.status !== 'accepted')
        return sendErr(res, 409, 'Esta missão não está aceita/em andamento para acompanhar a rota.');
      const loc = parseLocation(body);
      if (action === 'on-way') {
        if (!body || body.consent !== true)
          return sendErr(res, 400, 'Para avisar que está a caminho, confirme o consentimento de compartilhar sua localização com a empresa desta missão.');
        if (!loc) return sendErr(res, 400, 'Ative o GPS do celular para avisar que está a caminho. Sem GPS, nada foi compartilhado.');
        if (mission.arrivedAt) return sendErr(res, 409, 'Sua chegada já foi registrada nesta missão.');
        const first = !mission.onWayAt;
        mission.trackingConsentAt = mission.trackingConsentAt || Date.now();
        mission.onWayAt = mission.onWayAt || Date.now();
        mission.trackingStoppedAt = null;
        mission.workerLat = loc.lat; mission.workerLng = loc.lng;
        mission.workerLocAccuracy = loc.accuracy; mission.workerLocAt = loc.at;
        if (first) {
          mission.history = mission.history || [];
          mission.history.push({ status: 'accepted', at: Date.now(), note: 'Trabalhador avisou "Estou a caminho" e consentiu compartilhar a localização com a empresa até a chegada.' });
          missionNotify(mission, [mission.companyId],
            '🚗 ' + u.name + ' está a caminho da sua missão de ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession)
            + ' (' + mission.date.split('-').reverse().join('/') + ' ' + mission.startTime + '–' + mission.endTime + '). Abra "Minhas missões" no CuidaGo para ver a última posição dele no mapa.',
            '🚗 Trabalhador a caminho da sua missão');
        }
        await saveDb();
        return sendJson(res, 200, { mission: missionView(mission, u), message: '🚗 Empresa avisada: você está a caminho. Sua localização é compartilhada com ela enquanto esta tela estiver aberta, até você tocar "Cheguei" ou "Parar de compartilhar".' });
      }
      if (action === 'location') {
        if (!mission.trackingConsentAt || !mission.onWayAt || mission.trackingStoppedAt)
          return sendErr(res, 403, 'Localização não compartilhada: toque em "Estou a caminho" e consinta primeiro.');
        if (mission.arrivedAt) return sendErr(res, 409, 'Chegada já registrada: o compartilhamento da rota terminou.');
        if (!loc) return sendErr(res, 400, 'Envie sua localização (lat/lng).');
        mission.workerLat = loc.lat; mission.workerLng = loc.lng;
        mission.workerLocAccuracy = loc.accuracy; mission.workerLocAt = loc.at;
        await saveDb();
        return sendJson(res, 200, { ok: true, lastAt: mission.workerLocAt });
      }
      if (action === 'arrived') {
        if (mission.arrivedAt) return sendJson(res, 200, { mission: missionView(mission, u), message: '✅ Sua chegada já estava registrada.' });
        mission.arrivedAt = Date.now();
        // Check-in com GPS quando houver; sem GPS registra só a hora —
        // tocar "Cheguei" é o consentimento de avisar a chegada.
        if (loc) { mission.arrivedLat = loc.lat; mission.arrivedLng = loc.lng;
          mission.workerLat = loc.lat; mission.workerLng = loc.lng;
          mission.workerLocAccuracy = loc.accuracy; mission.workerLocAt = loc.at; }
        mission.history = mission.history || [];
        mission.history.push({ status: 'accepted', at: Date.now(), note: 'Check-in de chegada do trabalhador' + (loc ? ' com GPS.' : ' (sem GPS).') });
        missionNotify(mission, [mission.companyId],
          '✅ ' + u.name + ' chegou para a sua missão de ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession)
          + ' (' + mission.date.split('-').reverse().join('/') + ' ' + mission.startTime + '–' + mission.endTime + '). Confira em "Minhas missões" no CuidaGo.',
          '✅ Trabalhador chegou à sua missão');
        await saveDb();
        return sendJson(res, 200, { mission: missionView(mission, u), message: '✅ Chegada registrada! A empresa foi avisada e o compartilhamento da sua localização terminou.' });
      }
      // stop-tracking: revoga o consentimento e apaga a última posição.
      mission.trackingStoppedAt = Date.now();
      mission.workerLat = null; mission.workerLng = null;
      mission.workerLocAccuracy = null; mission.workerLocAt = null;
      mission.history = mission.history || [];
      mission.history.push({ status: 'accepted', at: Date.now(), note: 'Trabalhador parou de compartilhar a localização (posição apagada).' });
      await saveDb();
      return sendJson(res, 200, { mission: missionView(mission, u), message: '📍 Compartilhamento encerrado. A empresa não vê mais sua posição.' });
    }
    if (action === 'worker-done') {
      if (!MISSION_PRO_ROLES.includes(u.role) || mission.workerId !== u.id) return sendErr(res, 403, 'Só o profissional que aceitou marca a missão como concluída.');
      if (mission.status !== 'accepted') return sendErr(res, 409, 'Esta missão não está em andamento para concluir.');
      if (missionStartsAtMs(mission) && Date.now() < missionStartsAtMs(mission)) return sendErr(res, 409, 'Esta missão ainda não começou.');
      mission.status = 'awaiting_confirmation';
      mission.workerDoneAt = Date.now();
      mission.history = mission.history || [];
      mission.history.push({ status: 'awaiting_confirmation', at: Date.now(), note: 'Trabalhador marcou como concluída; aguardando confirmação da empresa.' });
      missionNotify(mission, [mission.companyId],
        '🏁 ' + u.name + ' marcou a missão de ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession) + ' como concluída. Confira e toque em "Confirmar conclusão" no app para liberar o repasse de R$ ' + Number(mission.workerAmount).toFixed(2).replace('.', ',') + ' para ele.',
        '🏁 Missão concluída — confirme no app');
      await saveDb();
      return sendJson(res, 200, { mission: missionView(mission, u), message: '🏁 Conclusão registrada! Assim que a empresa confirmar, seu repasse cai na carteira.' });
    }
    if (action === 'confirm') {
      if (!isOwner && u.role !== 'manager') return sendErr(res, 403, 'Só a empresa (ou a Gestora) confirma a conclusão e libera o repasse.');
      if (!['accepted', 'awaiting_confirmation'].includes(mission.status)) return sendErr(res, 409, 'Esta missão não está aguardando confirmação de conclusão.');
      if (missionStartsAtMs(mission) && Date.now() < missionStartsAtMs(mission)) return sendErr(res, 409, 'Esta missão ainda não começou.');
      if (mission.paymentRefundedAt || (mission.payment && mission.payment.status === 'refunded')) return sendErr(res, 409, 'O pagamento desta missão foi estornado/contestado. Repasse bloqueado — fale com a Gestora.');
      mission.status = 'completed';
      mission.completedAt = Date.now();
      mission.history = mission.history || [];
      mission.history.push({ status: 'completed', at: Date.now(), note: 'Conclusão confirmada por ' + (u.role === 'manager' ? 'Gestora' : 'empresa') + '; repasse liberado.' });
      await settleMission(mission);
      const worker = mission.workerId ? findUserById(mission.workerId) : null;
      missionNotify(mission, [mission.workerId],
        '💰 Repasse liberado: R$ ' + Number(mission.workerAmount).toFixed(2).replace('.', ',') + ' da missão de ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession)
        + ' (' + (mission.paymentMethod === 'card' ? 'cartão: cai em até 2 dias úteis na carteira' : 'Pix: já disponível na carteira') + '). Veja na aba Carteira e solicite o saque quando quiser.',
        '💰 Repasse da missão liberado');
      missionNotify(mission, managerIds(),
        '✔️ Missão concluída e repassada: ' + ((worker && worker.name) || 'trabalhador') + ' recebeu R$ ' + Number(mission.workerAmount).toFixed(2).replace('.', ',')
        + '; CuidaGo ficou com R$ ' + Number(mission.commissionAmount).toFixed(2).replace('.', ',') + ' (' + mission.commissionPct + '% de R$ ' + Number(mission.amount).toFixed(2).replace('.', ',') + ', antes da taxa Asaas).',
        '✔️ Missão Empresas concluída');
      await saveDb();
      return sendJson(res, 200, { mission: missionView(mission, u), message: '✔️ Conclusão confirmada e repasse liberado para o trabalhador.' });
    }
    if (action === 'cancel') {
      if (!isOwner && u.role !== 'manager') return sendErr(res, 403, 'Só a empresa dona (ou a Gestora) cancela a missão.');
      if (['completed', 'cancelled', 'expired'].includes(mission.status)) return sendErr(res, 409, 'Esta missão já terminou e não pode ser cancelada.');
      if (['accepted', 'awaiting_confirmation'].includes(mission.status) && u.role !== 'manager') {
        return sendErr(res, 409, 'Um trabalhador já aceitou esta missão. Para cancelar agora, fale com a Gestora — o valor pago está reservado para ele.');
      }
      const wasPaid = mission.payment && mission.payment.status === 'paid';
      mission.status = 'cancelled';
      mission.cancelledAt = Date.now();
      mission.history = mission.history || [];
      mission.history.push({ status: 'cancelled', at: Date.now(), note: 'Cancelada por ' + (u.role === 'manager' ? 'Gestora' : 'empresa') + (body && body.reason ? ': ' + String(body.reason).slice(0, 300) : '') + '.' });
      let refundNote = null;
      if (wasPaid) refundNote = await refundMissionToCompany(mission, 'Missão cancelada antes do aceite');
      else restoreAppCredit(mission, mission.companyId, 'Crédito devolvido: missão cancelada sem pagar');
      if (mission.workerId) missionNotify(mission, [mission.workerId],
        '⚠️ A missão de ' + (MISSION_PROFESSIONS[mission.profession] || mission.profession) + ' (' + mission.date.split('-').reverse().join('/') + ' ' + mission.startTime + ') foi cancelada pela Gestora. Não compareça.',
        '⚠️ Missão cancelada');
      await saveDb();
      return sendJson(res, 200, { mission: missionView(mission, u), message: 'Missão cancelada.' + (refundNote ? ' ' + refundNote : '') });
    }
  }
  if (method === 'GET' && pathname === '/api/missions/professionals') {
    const u = needRole(['company']); if (!u) return;
    const q = new URL(req.url, 'http://localhost').searchParams;
    const prof = String(q.get('profession') || ''), city = String(q.get('city') || '').trim().toLowerCase();
    const list = db.users.filter(x => !x.deletedAt && !x.disabledAt && x.approvalStatus === 'approved'
      && MISSION_PRO_ROLES.includes(x.role))
      .map(x => { const profs = x.role === 'worker' ? (workerProfessionsOf(x).length ? workerProfessionsOf(x) : ['outra']) : ['outra'];
        return { id: x.id, name: x.name, profession: profs[0], professions: profs,
        professionLabel: x.role === 'caregiver' ? '🧺 Profissional cadastrado' : x.role === 'driver' ? '🚗 Motorista' : x.role === 'courier' ? '🛵 Motoqueiro' : profs.map(v=>MISSION_PROFESSIONS[v]||v).join(' · '),
        city: x.city || '', online: !!x.online, kind: x.role === 'caregiver' ? 'profissional cadastrado' : x.role === 'driver' ? 'motorista cadastrado' : x.role === 'courier' ? 'motoqueiro cadastrado' : 'trabalhador de missões' }; })
      .filter(x => (!prof || x.professions.includes(prof)) && (!city || String(x.city).toLowerCase().includes(city)));
    return sendJson(res, 200, { professionals: list, professions: MISSION_PROFESSIONS });
  }
  const mInvite = pathname.match(/^\/api\/missions\/([^/]+)\/invite$/);
  if (method === 'POST' && mInvite) {
    const u = needRole(['company']); if (!u) return;
    const mission = (db.missions || []).find(m => m.id === mInvite[1] && m.companyId === u.id);
    if (!mission) return sendErr(res, 404, 'Missão não encontrada.');
    if (mission.status !== 'open') return sendErr(res, 409, 'Só missão paga e aberta pode chamar profissional. Lance e pague primeiro.');
    const pro = findUserById(String((body || {}).professionalId || ''));
    if (!pro || pro.disabledAt || pro.approvalStatus !== 'approved' || !MISSION_PRO_ROLES.includes(pro.role)) return sendErr(res, 404, 'Profissional não encontrado ou não aprovado.');
    mission.invitedIds = [...new Set([...(mission.invitedIds || []), pro.id])];
    mission.declinedBy = (mission.declinedBy || []).filter(id => id !== pro.id);
    missionNotify(mission, [pro.id], missionCallText(mission, u), '📣 Empresa chamou você para missão');
    await saveDb();
    return sendJson(res, 200, { ok: true, message: '📣 Chamada enviada para ' + pro.name + '. Ele aceita pelo app; quem aceitar primeiro fica com a missão.' });
  }
  if (method === 'GET' && pathname === '/api/manager/missions') {
    const u = needRole(['manager']); if (!u) return;
    expireMissions();
    await expireOpenMissions();
    const person = x => {
      const out = sanitizeUserLight(x);
      out.missionsCount = (db.missions || []).filter(m => m.companyId === x.id || m.workerId === x.id).length;
      out.photo = x.photo || null; out.companyPhoto = x.companyPhoto || null; // Gestora ve foto rosto trabalhador / logo-fachada empresa p/ aprovar
      out.verification = ensureVerification(x); out.termsLast = (x.termsHistory||[]).slice(-1)[0] || null;
      return out;
    };
    const missions = (db.missions || []).map(m => missionView(m, u)).sort((a, b) => b.createdAt - a.createdAt);
    return sendJson(res, 200, {
      ...(u.role==='manager' ? { commissionPct: missionsConfig().commissionPct, minAmounts: missionsConfig().minAmounts } : {}),
      professions: MISSION_PROFESSIONS, companyTypes: COMPANY_TYPES, workerPlaces: WORKER_PLACES,
      missions,
      companies: db.users.filter(x => x.role === 'company' && !x.deletedAt).map(person),
      workers: db.users.filter(x => x.role === 'worker' && !x.deletedAt).map(person),
      totals: {
        missions: missions.length,
        open: missions.filter(m => m.status === 'open').length,
        awaitingPayment: missions.filter(m => m.status === 'awaiting_payment').length,
        completed: missions.filter(m => m.status === 'completed').length,
        commissionEarned: round2(missions.filter(m => m.status === 'completed').reduce((a, m) => a + (m.commissionAmount || 0), 0)),
        workerPaid: round2(missions.filter(m => m.status === 'completed').reduce((a, m) => a + (m.workerAmount || 0), 0)),
      },
    });
  }
  if ((method === 'PUT' || method === 'PATCH') && pathname === '/api/manager/missions/config') {
    const u = needRole(['manager']); if (!u) return;
    const cur = missionsConfig();
    const pct = body && body.commissionPct != null ? Number(body.commissionPct) : cur.commissionPct;
    const minAmounts = (body && body.minAmounts) || cur.minAmounts;
    if (!(pct >= 0 && pct <= 90)) return sendErr(res, 400, 'Comissão das Missões Empresas deve ficar entre 0% e 90%.');
    if ([6,8,10,12].some(h => !(Number(minAmounts[String(h)]) >= 0 && Number(minAmounts[String(h)]) <= 100000))) return sendErr(res, 400, 'Piso mínimo inválido.');
    db.settings.missions = { commissionPct: pct, commission12V1: true, minAmounts, fixedFloorsV1: true };
    await saveDb();
    return sendJson(res, 200, { commissionPct: pct, minAmounts, message: '✅ Missões Empresas: comissão ' + pct + '% e pisos 6h R$' + minAmounts['6'] + ' · 8h R$' + minAmounts['8'] + ' · 10h R$' + minAmounts['10'] + ' · 12h R$' + minAmounts['12'] + ' para as PRÓXIMAS missões.' });
  }
  if (method === 'POST' && pathname === '/api/orders') {
    const u = needRole(['family']); if (!u) return;
    if (facePhotoError(u)) return sendErr(res, 403, facePhotoError(u), { field: 'photo', needsFacePhoto: true });
    const { place: rawPlace, duration: rawDuration, level, address, hospital, elder, paymentMethod, shift: rawShift, date, arrivalTime, h24Mode, couponCode, referralCode, voucherId, preferredCaregiverId, caregiverSexPreference: rawSexPreference, medicationReminders, saveAddress, saveElder, serviceType: rawServiceType, cleaningSize, observation } = body || {};
    const isCleaning = rawServiceType === 'cleaning';
    const place = isCleaning ? 'home' : rawPlace;
    const duration = isCleaning ? 12 : rawDuration;
    const shift = isCleaning ? 'day' : rawShift;
    if (isCleaning && !CLEANING_SIZES[cleaningSize]) return sendErr(res, 400, 'Escolha o tamanho da casa: pequena, média ou grande.');
    if (!['home', 'hospital'].includes(place)) return sendErr(res, 400, 'local inválido (home ou hospital)');
    if (![12, 24].includes(Number(duration))) return sendErr(res, 400, 'duração inválida (12 ou 24)');
    if (!isCleaning && place === 'home' && !level) return sendErr(res, 400, 'escolha o nível de dependência');
    let addr = address;
    let hospitalGeo = null;
    if (place === 'hospital' && (!addr || !addr.street || !addr.city)) {
      const hName = hospital && hospital.name ? String(hospital.name).trim() : '';
      if (!hName) return sendErr(res, 400, 'Informe o nome do hospital para acharmos o endereço automaticamente.');
      const found = await searchHospitals(hName);
      if (!found.length) return sendErr(res, 400, 'Não encontramos esse hospital pelo nome. Confira o nome ou preencha o endereço do hospital manualmente.');
      addr = found[0].address;
      if (found[0].lat != null) hospitalGeo = { lat: found[0].lat, lng: found[0].lng };
    }
    if (!addr || !addr.street || !addr.city) return sendErr(res, 400, place === 'hospital' ? 'Informe o nome do hospital ou preencha o endereço do hospital.' : 'Preencha o endereço onde o(a) cuidador(a) deve ir (rua, número, bairro e cidade).');
    if (!['pix', 'card'].includes(paymentMethod)) return sendErr(res, 400, 'pagamento inválido (pix ou card)');
    const caregiverSexPreference = isCleaning ? 'any' : normalizeSexPreference(rawSexPreference);
    if (!caregiverSexPreference) return sendErr(res, 400, 'Escolha: cuidadora mulher, cuidador homem ou tanto faz.');
    if (!date) return sendErr(res, 400, isCleaning ? 'escolha a data da faxina' : 'escolha a data do plantão');
    const shiftNorm = Number(duration) === 24 ? 'h24' : shift;
    if (Number(duration) === 12 && !['day','night'].includes(shiftNorm)) return sendErr(res, 400, 'Escolha o plantão do DIA (7 da manhã até 7 da noite) ou o plantão da NOITE (7 da noite até 7 da manhã).');
    let plan24 = null;
    if (Number(duration) === 24) {
      if (!['full_now','scheduled','proportional'].includes(h24Mode)) return sendErr(res, 400, 'Escolha como quer o 24h: entrar agora com 24h cheias (pedindo até às 22h), entrar agora pagando proporcional até às 7h, ou agendar as 24h inteiras começando às 7h.');
      plan24 = h24Plan(h24Mode, date);
      if (plan24.error) return sendErr(res, 400, plan24.error);
    } else if (isCleaning) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return sendErr(res, 400, 'escolha a data da faxina');
    } else {
      const lockErr = shiftTimeLockError(date, Number(duration), shiftNorm);
      if (lockErr) return sendErr(res, 400, lockErr);
    }
    const orderDate = plan24 ? plan24.date : date;
    // Horario de chegada opcional DENTRO do turno fixo, a qualquer hora.
    // Valor CHEIO sempre, sem proporcional: chegando depois, sai no fim
    // do turno (19h dia / 07h noite e 24h) — nunca estica p/ madrugada.
    const startHour = shiftNorm === 'night' ? 19 : 7;
    const endLabel = shiftNorm === 'night' ? '07h' : (Number(duration) === 24 ? '07h do dia seguinte' : '19h');
    let arrival = null;
    let cleaningStartsAt = null, cleaningEndsAt = null;
    if (isCleaning) {
      arrival = arrivalTime && /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(arrivalTime)) ? String(arrivalTime) : '08:00';
      const ah = Number(arrival.slice(0, 2));
      if (ah < 6 || ah > 18) return sendErr(res, 400, 'Escolha o horário de chegada da faxina entre 6h e 18h.');
      cleaningStartsAt = spDateMs(date, ah) + Number(arrival.slice(3, 5)) * 60000;
      cleaningEndsAt = cleaningStartsAt + 10 * 3600000;
      if (Date.now() > cleaningStartsAt + 2 * 3600000) return sendErr(res, 400, 'Esse horário de faxina já passou. Escolha outra data ou horário.');
    } else if (plan24) {
      arrival = plan24.mode === 'scheduled' ? '07:00' : null; // entrar agora: o quanto antes
    } else if (arrivalTime) {
      const mArr = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(arrivalTime));
      if (!mArr) return sendErr(res, 400, 'horário de chegada inválido');
      const mins = Number(mArr[1]) * 60 + Number(mArr[2]);
      const rel = ((mins - startHour * 60) % 1440 + 1440) % 1440;
      if (rel > Number(duration) * 60 - 30) return sendErr(res, 400, 'A chegada precisa ser dentro do plantão, que termina às ' + endLabel + '. Valor cheio do plantão, mesmo chegando depois.');
      arrival = String(arrivalTime);
    }
    // Server computes the price; any client-sent total is ignored.
    if (!isCleaning && place === 'home' && !['independente', 'semi', 'dependente'].includes(level)) {
      return sendErr(res, 400, 'nível inválido');
    }
    const fullPrice = isCleaning ? cleaningPrice(db.settings, cleaningSize) : computePrice(db.settings, place, Number(duration), level, shiftNorm);
    if (fullPrice == null) return sendErr(res, 400, 'preço não configurado para este plantão');
    const baseTotal = plan24 && plan24.mode === 'proportional'
      ? round2(fullPrice * plan24.minutes / 1440) : fullPrice;
    const orderWindow = plan24 ? { startsAt: plan24.startsAt, endsAt: plan24.endsAt }
      : shiftWindowMs(orderDate, shiftNorm, Number(duration));
    const dynP = isCleaning ? cleaningSurcharge(baseTotal, date)
      : applyDynamic(baseTotal, orderDate, shiftNorm, Number(duration), orderWindow);
    const listTotal = dynP.listTotal; // preco final (dinamico se Gestora ativou)
    ensureUserExtras(u);
    // Cupom da Gestora OU codigo de indicacao (desconto p/ indicado).
    let coupon = null, discountAmount = 0, discountLabel = null;
    if (couponCode) {
      coupon = findUsableCoupon(couponCode);
      if (!coupon) return sendErr(res, 400, 'Cupom inválido, vencido ou esgotado. Confira o código.');
      if (coupon.firstShiftOnly && db.orders.some(o => o.familyId === u.id && o.status === 'completed')) {
        return sendErr(res, 400, 'Este cupom é só para o primeiro plantão.');
      }
      discountAmount = couponDiscount(coupon, listTotal);
      discountLabel = 'Cupom ' + coupon.code;
    } else if (referralCode && db.settings.referral && db.settings.referral.enabled) {
      const referrer = db.users.find(x => x.role === 'family' && !x.deletedAt && x.id !== u.id
        && ensureUserExtras(x).referralCode === String(referralCode).trim().toUpperCase());
      if (!referrer) return sendErr(res, 400, 'Código de indicação não encontrado.');
      const ref = db.settings.referral;
      discountAmount = round2(Math.min(listTotal, ref.discountAmount > 0 ? Number(ref.discountAmount) : listTotal * Number(ref.discountPct || 0) / 100));
      discountLabel = 'Indicação';
      if (!u.referredBy) u.referredBy = referrer.id;
    }
    // Voucher: familia paga R$0; cuidador recebe normal, por conta da casa.
    let voucher = null;
    if (voucherId) {
      voucher = (db.vouchers || []).find(v => v.id === voucherId && v.familyId === u.id && v.status === 'available');
      if (!voucher) return sendErr(res, 400, 'Voucher não encontrado ou já usado.');
      if (voucher.expiresAt && Date.now() > voucher.expiresAt) { voucher.status = 'expired'; return sendErr(res, 400, 'Este voucher venceu.'); }
      discountAmount = listTotal; discountLabel = 'Voucher de plantão grátis';
    }
    const total = round2(listTotal - discountAmount);
    const bonus = isCleaning ? { amount: 0, applied: [] } : bonusForOrder(orderDate, shiftNorm, Number(duration), addr);
    const pct = isCleaning ? (db.settings.cleaningPct || 78) : (db.settings.caregiverPct || 75);
    const caregiverShare = round2(listTotal * pct / 100 + bonus.amount);
    // Favorito recebe primeiro (30 min); depois abre p/ todos.
    let preferred = null;
    if (preferredCaregiverId && !isCleaning) {
      const cg = findUserById(preferredCaregiverId);
      if (!cg || cg.role !== 'caregiver' || cg.deletedAt) return sendErr(res, 400, 'Cuidador favorito não encontrado.');
      if (isCleaner(cg)) return sendErr(res, 400, 'Esse favorito é faxineiro(a) e não faz plantão de cuidador. Escolha outro favorito ou peça sem favorito.');
      if (!u.favoriteCaregiverIds.includes(cg.id)) return sendErr(res, 403, 'Favorite este cuidador antes de pedir direto para ele.');
      preferred = cg;
    }
    const medClean = isCleaning ? { templates: [] } : cleanMedicationTemplates(medicationReminders);
    if (medClean.error) return sendErr(res, 400, medClean.error);
    if (saveAddress && addr && addr.street) {
      const exists = u.savedAddresses.some(a => a.street === addr.street && a.number === addr.number && a.city === addr.city);
      if (!exists) u.savedAddresses.push({ label: place === 'hospital' ? 'Hospital' : 'Casa', street: addr.street, number: addr.number || '', neighborhood: addr.neighborhood || '', city: addr.city });
    }
    if (saveElder && elder && elder.name) u.elderProfile = { name: elder.name, age: elder.age || null, notes: elder.notes || '', level: level || null };
    const clientGeo = (body && isFinite(Number(body.lat)) && isFinite(Number(body.lng)) && body.lat != null) ? { lat: Number(body.lat), lng: Number(body.lng) } : null;
    const serverGeo = hospitalGeo || await geocode(addressString(addr));
    // GPS do cliente so refina se estiver perto do endereco geocodificado;
    // longe = descartado (nao barateia corrida nem desvia o cuidador).
    const geo = serverGeo
      ? (clientGeo && haversineKm(clientGeo.lat, clientGeo.lng, serverGeo.lat, serverGeo.lng) <= 2 ? clientGeo : serverGeo)
      : clientGeo;
    // Credito no app abate primeiro; o restante paga Pix/cartao ANTES do
    // chamado ser liberado p/ cuidadores (regra Bruno 2026-12-13).
    const creditBalance = familyCreditBalance(u.id);
    const creditApplied = round2(Math.min(creditBalance, total));
    const chargeAmount = round2(total - creditApplied);
    const order = {
      id: nextId('o'), familyId: u.id, caregiverId: null, place,
      serviceType: isCleaning ? 'cleaning' : 'caregiver',
      cleaningSize: isCleaning ? cleaningSize : null,
      observation: isCleaning ? String(observation || '').slice(0, 1000) : null,
      duration: Number(duration), shift: shiftNorm, date: orderDate, arrivalTime: arrival,
      h24Mode: plan24 ? plan24.mode : null,
      effectiveMinutes: isCleaning ? 600 : plan24 ? plan24.minutes : Number(duration) * 60,
      plannedStartsAt: isCleaning ? cleaningStartsAt : plan24 ? plan24.startsAt : null,
      plannedEndsAt: isCleaning ? cleaningEndsAt : plan24 ? plan24.endsAt : null,
      full24Price: plan24 ? fullPrice : null,
      windowLabel: isCleaning ? 'Faxina · ' + CLEANING_SIZES[cleaningSize] + ' · chegada ' + arrival : plan24 ? plan24.windowLabel : shiftNorm==='night' ? 'Noturno · 19:00–07:00' : 'Diurno · 07:00–19:00', level: !isCleaning && place === 'home' ? level : null,
      address: addr, hospital: place === 'hospital' ? (hospital || {}) : null,
      elder: isCleaning ? {} : (elder || {}), baseTotal, dynamicPct: dynP.dynamicPct, dynamicAmount: dynP.dynamicAmount, dynamicApplied: dynP.dynamicApplied, listTotal, discountAmount, discountLabel, couponId: coupon ? coupon.id : null,
      voucherId: voucher ? voucher.id : null, bonusAmount: bonus.amount, bonusApplied: bonus.applied,
      houseObligation: round2(Math.max(0, caregiverShare - total)),
      preferredCaregiverId: preferred ? preferred.id : null,
      preferredCaregiverName: preferred ? preferred.name : null,
      preferredStatus: preferred ? 'awaiting_payment' : null,
      preferredUntil: null, preferredReleasedAt: null, preferredReleaseReason: null,
      caregiverSexPreference,
      sexPreferenceStatus: caregiverSexPreference === 'any' ? null : 'awaiting_payment',
      sexPreferenceUntil: null, sexFallbackReason: null, sexFallbackAt: null,
      medicationReminders: [],
      total, creditApplied, chargeAmount, refundableAmount: total,
      split: { caregiver: caregiverShare, manager: round2(total - caregiverShare) },
      rateSnapshot: makeRateSnapshot({ housePct: round2(100 - pct), receiverPct: pct,
        baseAmount: listTotal, commissionAmount: round2(total - caregiverShare),
        receiverAmount: caregiverShare,
        components: [{ label: isCleaning ? 'faxina' : 'plantão', pct: round2(100 - pct),
          baseAmount: listTotal, commissionAmount: round2(total - caregiverShare),
          receiverAmount: caregiverShare }],
        note: [bonus.amount > 0 ? 'inclui bônus ao cuidador' : null,
          discountAmount > 0 ? 'com desconto/voucher da família' : null].filter(Boolean).join('; ') || null }),
      status: 'awaiting_payment',
      paymentExpiresAt: Date.now() + 30 * 60000, dispatchedAt: null, paidAt: null,
      refundChoice: null,
      lat: geo ? geo.lat : null, lng: geo ? geo.lng : null, geocoded: !!geo,
      startedAtReal: null, endsAt: null, completedAt: null, caregiverLat: null, caregiverLng: null, caregiverLocAt: null,
      endedEarly: false, earlyEndReason: null,
      paymentMethod, refusedBy: [], vitals: [], report: null,
      ratings: {}, createdAt: Date.now(),
    };
    const medMade = materializeMedicationReminders(medClean.templates, order, u.id, { requireFuture: true });
    if (medMade.error) return sendErr(res, 400, medMade.error);
    if (arrival) {
      const arrivalAt = arrivalReferenceMs(order);
      const early = (medMade.reminders || []).find(r => arrivalAt && r.scheduledAt < arrivalAt);
      if (early) return sendErr(res, 400, 'O lembrete das ' + early.time + ' é antes da chegada combinada (' + arrival + '). Escolha um horário depois que o cuidador chegar.');
    }
    order.medicationReminders = medMade.reminders;
    // Revalida voucher/cupom SINCRONAMENTE (houve await de geocode acima):
    // sem await entre revalidar e consumir, o 2o pedido concorrente perde.
    if (voucher && (voucher.status !== 'available' || voucher.familyId !== u.id
        || (voucher.expiresAt && Date.now() > voucher.expiresAt))) {
      return sendErr(res, 409, 'Este voucher acabou de ser usado ou venceu. Faça o pedido sem ele ou fale com a Gestora.');
    }
    if (coupon && findUsableCoupon(couponCode) !== coupon) {
      return sendErr(res, 409, 'Este cupom acabou de esgotar ou vencer. Faça o pedido sem ele ou confira o código.');
    }
    stampServiceContract(order,'cuidador-faxina',null); db.orders.push(order);
    if (coupon) coupon.usedCount = (coupon.usedCount || 0) + 1;
    if (voucher) { voucher.status = 'used'; voucher.usedOrderId = order.id; voucher.usedAt = Date.now(); }
    if (creditApplied > 0) {
      db.walletEntries.push({ id: nextId('w'), userId: u.id, orderId: order.id, type: 'debit', amount: creditApplied, status: 'done', kind: 'family_credit_use', createdAt: Date.now() });
    }
    if (chargeAmount <= 0) {
      order.payment = { provider: voucher ? 'voucher' : 'credito', status: 'pending', amount: 0, createdAt: Date.now(), paidAt: null };
      markOrderPaid(order, voucher ? 'voucher' : 'credito');
    } else if (pagamentoReal()) {
      try { await createOrderCharge(order); }
      catch (e) { if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; } else order.paymentError = 'Cobrança não gerada: ' + e.message + ' Toque em tentar de novo.'; }
    } else {
      order.payment = { provider: 'simulado', status: 'pending', amount: chargeAmount, createdAt: Date.now(), paidAt: null };
    }
    await saveDb();
    if (order.status === 'pending') pushNewOrder(order);
    return sendJson(res, 201, orderView(order, u));
  }

  if (method === 'GET' && pathname === '/api/orders/mine') {
    const u = needAuth(); if (!u) return;
    if (u.role === 'family') await materializeRecurrences(u.id);
    if (u.role === 'family') {
      await refreshLatePayments(db.orders.filter(x => x.familyId === u.id));
    }
    if (expireOrders()) await saveDb();
    let list;
    if (u.role === 'family') list = db.orders.filter(o => o.familyId === u.id);
    else if (u.role === 'caregiver') list = db.orders.filter(o => o.caregiverId === u.id);
    else if (u.role === 'manager') list = db.orders;
    else list = [];
    return sendJson(res, 200, list.map(o => orderView(o, u)).sort((a, b) => b.createdAt - a.createdAt));
  }

  if (method === 'GET' && pathname === '/api/orders/available') {
    const u = needRole(['caregiver']); if (!u) return;
    if (caregiverDocumentError(u)) { u.online = false; await saveDb(); return sendErr(res, 403, caregiverDocumentError(u)); }
    if (!u.online) return sendErr(res, 403, 'fique online para ver os pedidos');
    if (isBlocked(u)) return sendErr(res, 403, 'Seu certificado está bloqueado.');
    for (const o of db.orders.filter(x => x.status === 'awaiting_payment')) await refreshPaymentStatus(o);
    if (expireOrders()) await saveDb();
    processSexFallbacks();
    const list = db.orders.filter(o => o.status === 'pending' && matchesService(u, o) && !(o.refusedBy || []).includes(u.id)
      && !caregiverShiftConflict(u.id, o)
      && !(o.preferredCaregiverId && o.preferredStatus === 'waiting' && o.preferredUntil && Date.now() < o.preferredUntil && o.preferredCaregiverId !== u.id)
      && !(sexWaveActive(o) && normalizeSex(u.sex) !== o.caregiverSexPreference));
    return sendJson(res, 200, list.map(o => orderView(o, u)).sort((a, b) => b.createdAt - a.createdAt));
  }

  // Order sub-routes /:id/...
  const mOrder = pathname.match(/^\/api\/orders\/([^/]+)(?:\/(accept|refuse|withdraw|arrive|start|location|vitals|report|end|rate|messages|sos|cancel|payment-check|payment-retry|refund-choice|share-revoke|share|favorite|tip|tip-check|medication-reminders|medication-given|medication-cancel))?$/);
  if (mOrder) {
    const orderId = mOrder[1];
    const action = mOrder[2];
    const order = findOrder(orderId);
    if (!order) return sendErr(res, 404, 'pedido não encontrado');

    if (method === 'GET' && !action) {
      const u = needAuth(); if (!u) return;
      const allowed = canViewOrder(order, u);
      if (!allowed) return sendErr(res, 403, 'sem permissão');
      await refreshLatePayments([order]);
      if (expireOrders()) await saveDb();
      return sendJson(res, 200, orderView(order, u));
    }

    if (method === 'POST' && action === 'share') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'Só a família do plantão pode convidar acompanhantes.');
      // Regenerar: revoga códigos ainda não usados deste pedido.
      if (body && body.regenerate) for (const x of (db.orderShares || [])) if (x.orderId === order.id && !x.claimedBy && !x.revokedAt) x.revokedAt = Date.now();
      let code; do { code = 'ACOMP-' + crypto.randomBytes(5).toString('hex').toUpperCase(); }
      while ((db.orderShares || []).some(x => x.code === code && shareValid(x)));
      const endsMs = order.endsAt ? Date.parse(order.endsAt) : NaN;
      const expiresAt = Math.max(Date.now() + 7 * 86400000, Number.isFinite(endsMs) ? endsMs + 86400000 : 0);
      const share = { id: nextId('shr'), orderId: order.id, code,
        contact: String((body && body.contact) || '').slice(0, 120),
        claimedBy: null, claimedAt: null, revokedAt: null, expiresAt, createdAt: Date.now() };
      db.orderShares.push(share);
      await saveDb();
      return sendJson(res, 201, { share: shareView(share), code, expiresAt,
        note: 'Envie este código para o outro filho/familiar. Ele entra como família no app e usa Acompanhar plantão. Ele só vê localização, relatório e sinais vitais — não cancela nem paga.' });
    }
    if (method === 'POST' && action === 'share-revoke') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'Só a família do plantão pode revogar acompanhantes.');
      const share = (db.orderShares || []).find(x => x.id === (body && body.shareId) && x.orderId === order.id);
      if (!share) return sendErr(res, 404, 'Código não encontrado.');
      share.revokedAt = Date.now();
      await saveDb();
      return sendJson(res, 200, { ok: true, order: orderView(order, u), note: 'Código revogado. Quem tinha esse código não acompanha mais este plantão.' });
    }
    if (method === 'POST' && action === 'medication-reminders') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'Só a família deste plantão pode cadastrar lembrete de remédio.');
      if (['completed','cancelled','no_caregiver'].includes(order.status)) return sendErr(res, 409, 'Este plantão já terminou. O lembrete é para plantão que ainda vai acontecer ou está acontecendo.');
      const raw = body && body.reminder ? [body.reminder] : (body && body.medicationReminders);
      const made = materializeMedicationReminders(raw, order, u.id, { requireFuture: true });
      if (made.error) return sendErr(res, 400, made.error);
      if (!made.reminders.length) return sendErr(res, 400, 'Escreva o medicamento e o horário do lembrete.');
      order.medicationReminders = [...(order.medicationReminders || []), ...made.reminders];
      if (order.caregiverId) {
        for (const r of made.reminders) {
          db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.caregiverId,
            fromUserId: u.id, fromRole: 'family',
            text: '💊 Novo lembrete de remédio da família: ' + medicationLabel(r) + (r.instructions ? '. ' + r.instructions : '') + '. O app avisa no horário.',
            kind: 'medication', createdAt: Date.now() });
        }
      }
      processMedicationReminders();
      await saveDb();
      return sendJson(res, 201, { order: orderView(order, u), reminders: made.reminders,
        note: 'Lembrete salvo. O cuidador será avisado no horário e marca como dado no app.' });
    }
    if (method === 'POST' && action === 'medication-cancel') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'Só a família deste plantão pode cancelar o lembrete.');
      const r = (order.medicationReminders || []).find(x => x.id === (body && body.reminderId));
      if (!r) return sendErr(res, 404, 'Lembrete de remédio não encontrado.');
      if (r.status === 'given') return sendErr(res, 409, 'Este remédio já foi marcado como dado.');
      r.status = 'cancelled'; r.cancelledAt = Date.now(); r.cancelledBy = u.id;
      await saveDb();
      return sendJson(res, 200, { order: orderView(order, u), note: 'Lembrete cancelado.' });
    }
    if (method === 'POST' && action === 'medication-given') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'Só o cuidador deste plantão pode marcar o remédio como dado.');
      if (!['arrived','in_progress'].includes(order.status)) return sendErr(res, 409, 'Marque como dado depois de chegar ao local do cuidado.');
      const r = (order.medicationReminders || []).find(x => x.id === (body && body.reminderId));
      if (!r) return sendErr(res, 404, 'Lembrete de remédio não encontrado.');
      if (r.status === 'given') return sendJson(res, 200, { order: orderView(order, u), note: 'Este remédio já estava marcado como dado.' });
      if (r.status === 'cancelled') return sendErr(res, 409, 'Este lembrete foi cancelado pela família.');
      if (r.scheduledAt && Date.now() < r.scheduledAt - 30 * 60000) return sendErr(res, 409, 'Ainda não chegou o horário deste remédio (' + (r.time || '') + '). Marque como dado perto do horário, depois de dar de verdade.');
      r.status = 'given'; r.givenAt = Date.now(); r.givenBy = u.id; r.givenByName = u.name;
      r.note = String((body && body.note) || '').slice(0, 300);
      const text = '✅ Remédio marcado como dado: ' + medicationLabel(r) + ' — confirmado por ' + (u.name || 'cuidador(a)') + ' no app.';
      db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId,
        fromUserId: u.id, fromRole: 'caregiver', text, kind: 'medication_given', createdAt: Date.now() });
      sendPushToUsers([order.familyId], { title: '✅ Remédio dado',
        body: medicationLabel(r) + ' foi marcado como dado pelo cuidador.',
        tag: 'remedio-dado-' + r.id, url: '/?abrir=pedido:' + order.id, kind: 'medication', orderId: order.id },
        { urgency: 'high', ttl: 86400 });
      await saveDb();
      return sendJson(res, 200, { order: orderView(order, u), note: 'Remédio marcado como dado. A família foi avisada.' });
    }
    if (method === 'POST' && action === 'favorite') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id || !order.caregiverId) return sendErr(res, 403, 'sem permissão');
      ensureUserExtras(u);
      if (!u.favoriteCaregiverIds.includes(order.caregiverId)) u.favoriteCaregiverIds.push(order.caregiverId);
      await saveDb();
      return sendJson(res, 200, { ok: true, caregiver: publicCaregiver(findUserById(order.caregiverId)) });
    }
    if (method === 'POST' && action === 'tip') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'Só a família deste plantão pode deixar gorjeta.');
      if (order.status !== 'completed' || !order.caregiverId) return sendErr(res, 409, 'A gorjeta é depois do plantão concluído. É opcional, sem constrangimento.');
      const amount = round2(Number(body && body.amount));
      const methodPay = body && ['pix','card'].includes(body.method) ? body.method : 'pix';
      if (!(amount >= 1) || amount > 1000) return sendErr(res, 400, 'Informe uma gorjeta entre R$ 1 e R$ 1.000.');
      const tipId = nextId('tip');
      const credit = reserveAppCredit(u.id, amount, { orderId: order.id, tipId });
      const tip = { id: tipId, orderId: order.id, familyId: u.id, caregiverId: order.caregiverId,
        amount, creditApplied: credit.creditApplied, chargeAmount: credit.chargeAmount, creditRestored: false,
        method: methodPay, status: 'pending', chargeId: null, invoiceUrl: null,
        pixPayload: null, pixQrImage: null, credited: false, createdAt: Date.now(), paidAt: null, error: null };
      db.tips.push(tip);
      if (credit.chargeAmount <= 0) {
        tip.status = 'paid'; tip.paidAt = Date.now(); tip.provider = 'credito';
        await creditTipIfPaid(tip);
        await saveDb();
        return sendJson(res, 201, { tip: tipView(tip, u), order: orderView(order, u), creditBalance: familyCreditBalance(u.id),
          note: 'Gorjeta paga com seu crédito no app — 100% do cuidador, sem taxa da casa.' });
      }
      if (!pagamentoReal()) {
        tip.status = 'paid'; tip.paidAt = Date.now(); tip.simulated = true;
        await creditTipIfPaid(tip);
        await saveDb();
        return sendJson(res, 201, { tip: tipView(tip, u), order: orderView(order, u), creditBalance: familyCreditBalance(u.id),
          note: 'Gorjeta registrada (sem provedor real conectado) — 100% do cuidador, sem taxa da casa.' });
      }
      try {
        const customer = await ensureFamilyCustomer(u);
        const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
        const charge = await asaasRequest('POST', '/payments', {
          customer, billingType: methodPay === 'card' ? 'CREDIT_CARD' : 'PIX',
          value: credit.chargeAmount, dueDate: due,
          description: 'CuidaGo — gorjeta de agradecimento (100% do cuidador)',
          externalReference: 'tip:' + tip.id,
        });
        tip.chargeId = charge.id; tip.invoiceUrl = charge.invoiceUrl || null;
        if (methodPay === 'pix') await ensurePixQr(tip);
      } catch (e) {
        restoreAppCredit(tip, u.id, 'Crédito devolvido: gorjeta não gerada');
        tip.status = 'failed';
        tip.error = isPixUnavailable(e.message) ? PIX_AGUARDANDO_MSG : ('Gorjeta não gerada: ' + e.message + ' Nada foi cobrado nem creditado. Tente de novo ou pague com cartão.');
        await saveDb();
        return sendErr(res, 502, tip.error, { tip: tipView(tip, u) });
      }
      await saveDb();
      return sendJson(res, 201, { tip: tipView(tip, u), order: orderView(order, u), creditBalance: familyCreditBalance(u.id),
        note: 'Pague o restante de R$ ' + credit.chargeAmount.toFixed(2).replace('.', ',') + (credit.creditApplied > 0 ? ' (já abatidos R$ ' + credit.creditApplied.toFixed(2).replace('.', ',') + ' do seu crédito no app)' : '') + ' para ela cair na carteira do cuidador — 100% dele, sem taxa da casa.' });
    }
    if (method === 'POST' && action === 'tip-check') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      const tipId = body && body.tipId;
      const tip = (db.tips || []).find(t => t.orderId === order.id && (!tipId || t.id === tipId) && t.status !== 'failed');
      if (tip) await refreshTipStatus(tip, true);
      await saveDb();
      return sendJson(res, 200, orderView(order, u));
    }
    if (method === 'POST' && action === 'payment-check') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (!pagamentoReal() && order.status === 'awaiting_payment') {
        const dispatch = markOrderPaid(order, 'simulado');
        if (dispatch) pushNewOrder(order);
      } else await refreshPaymentStatus(order, true);
      if (expireOrders()) await saveDb();
      await saveDb();
      return sendJson(res, 200, orderView(order, u));
    }
    if (method === 'POST' && action === 'payment-retry') {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (order.status !== 'awaiting_payment') return sendErr(res, 409, 'este pedido não está aguardando pagamento');
      order.paymentExpiresAt = Date.now() + 30 * 60000;
      // Troca de meio: Pix indisponível (aguardando aprovação Asaas) ->
      // cartão imediato, ou tentar Pix de novo. Pedido nunca trava.
      const wantMethod = body && ['pix', 'card'].includes(body.method) ? body.method : null;
      if ((wantMethod && wantMethod !== order.paymentMethod) || (order.payment && order.payment.status === 'declined')) {
        try {
          const g = await guardChargeReplacement(order.payment);
          if (g.confirmed) {
            order.payment.paidChargeId = order.payment.chargeId;
            const dispatch = markOrderPaid(order, 'conferencia');
            await saveDb();
            if (dispatch) pushNewOrder(order);
            return sendJson(res, 200, orderView(order, u));
          }
        } catch (e) { return sendErr(res, e.statusCode || 409, e.message); }
        if (order.payment && order.payment.chargeId) order._prevChargeIds = [...new Set([...(order._prevChargeIds || []), order.payment.chargeId])];
        order.payment = null;
        if (wantMethod) order.paymentMethod = wantMethod;
      }
      if (!pagamentoReal()) {
        // Sem provedor real (teste local): confirma simulado p/ liberar.
        const dispatch = markOrderPaid(order, 'simulado');
        await saveDb();
        if (dispatch) pushNewOrder(order);
        return sendJson(res, 200, orderView(order, u));
      }
      try { order.paymentError = null; await createOrderCharge(order); if (order.payment && order._prevChargeIds) { order.payment.previousChargeIds = order._prevChargeIds; delete order._prevChargeIds; } }
      catch (e) {
        // Não trava o pedido: devolve a tela com a explicação e as opções.
        if (isPixUnavailable(e.message)) { order.pixUnavailable = true; order.paymentError = PIX_AGUARDANDO_MSG; }
        else order.paymentError = 'Não foi possível gerar a cobrança: ' + e.message + ' Tente de novo ou pague com cartão.';
      }
      await saveDb();
      return sendJson(res, 200, orderView(order, u));
    }
    // Cancelar sem cuidador: nao pago cancela e devolve credito; pago sem
    // aceite exige escolha estorno ou credito (body.choice).
    if (method === 'POST' && (action === 'cancel' || action === 'refund-choice')) {
      const u = needRole(['family']); if (!u) return;
      if (order.familyId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      await refreshLatePayments([order]);
      if (expireOrders()) await saveDb();
      const choice = body && body.choice;
      if (order.status === 'expired_unpaid' && !(order.payment && order.payment.status === 'paid')) {
        return sendErr(res, 409, 'Este pedido expirou sem confirmação de pagamento. Se você pagou, toque em “Já paguei — conferir” no pedido: se o Asaas confirmar, você escolhe estorno ou crédito aqui mesmo.', { expiredUnpaid: true });
      }
      if (order.status === 'awaiting_payment') {
        order.status = 'cancelled';
        if (order.creditApplied > 0 && !order.creditRestored) {
          addFamilyCredit(u.id, order.creditApplied, order.id, 'Crédito devolvido: pedido cancelado antes do pagamento');
          order.creditRestored = true;
        }
        releaseOrderBenefits(order);
        await saveDb();
        return sendJson(res, 200, orderView(order, u));
      }
      if (['pending', 'no_caregiver'].includes(order.status) && !order.caregiverId) {
        if (!['refund', 'credit'].includes(choice)) {
          return sendErr(res, 400, 'Você já pagou este plantão. Escolha: estorno do valor ou crédito no app para o próximo plantão.', { needsChoice: true, refundableAmount: order.refundableAmount != null ? order.refundableAmount : order.total });
        }
        try { await resolveNoCaregiver(order, choice); }
        catch (e) { return sendErr(res, 502, 'Não foi possível concluir: ' + e.message + ' Tente de novo ou escolha crédito no app.'); }
        releaseOrderBenefits(order);
        await saveDb();
        const view = orderView(order, u);
        view.creditBalance = familyCreditBalance(u.id);
        return sendJson(res, 200, view);
      }
      // Cliente cancela COM cuidador (regra Bruno 2026-12-13):
      // antes de chegar/iniciar = só taxa de atendimento; durante o
      // plantão = proporcional ao tempo que ficou. Resto estorno/crédito.
      const preview = familyCancelPreview(order);
      if (preview) {
        if (!['refund', 'credit'].includes(choice)) {
          return sendErr(res, 400, preview.phase === 'antes_chegada'
            ? 'Cancelando antes do cuidador chegar, você paga só a taxa de atendimento de R$ ' + preview.fee.toFixed(2).replace('.', ',') + ' (' + preview.feePct + '%). Os outros R$ ' + preview.refundable.toFixed(2).replace('.', ',') + ' voltam: escolha estorno ou crédito no app.'
            : 'Cancelando durante o plantão, você paga o proporcional ao tempo que o cuidador ficou: R$ ' + preview.proportional.toFixed(2).replace('.', ',') + '. Os outros R$ ' + preview.refundable.toFixed(2).replace('.', ',') + ' voltam: escolha estorno ou crédito no app.',
            { needsChoice: true, cancelPreview: preview, refundableAmount: preview.refundable });
        }
        if (preview.phase === 'durante' && !(body && body.elderNotAlone === true)) {
          return sendErr(res, 400, 'Confirme que o(a) idoso(a) não vai ficar sozinho(a) ao cancelar durante o plantão.', { needsElderConfirm: true, cancelPreview: preview });
        }
        const kept = preview.phase === 'antes_chegada' ? preview.fee : preview.proportional;
        // Mesma regra da Gestora: parte do cuidador proporcional a parte
        // dele no plantao (inclui bonus; voucher total 0 paga proporcional
        // bancado pela casa, nao R$ 0 pelo tempo trabalhado).
        const mgrPreview = managerCancelPreview(order, true);
        const caregiverPart = mgrPreview ? mgrPreview.caregiverPart : 0;
        const manager = db.users.find(x => x.role === 'manager');
        order.cancelledBy = 'family';
        order.cancelPhase = preview.phase;
        order.cancelFee = preview.fee;
        order.cancelProportional = preview.proportional;
        order.refundableAmount = preview.refundable;
        try {
          await resolveNoCaregiver(order, choice, preview.refundable,
            preview.phase === 'antes_chegada' ? 'cancelamento antes da chegada (taxa de atendimento retida)' : 'cancelamento durante o plantão (proporcional retido)');
        } catch (e) { return sendErr(res, 502, 'Não foi possível concluir: ' + e.message + ' Tente de novo ou escolha crédito no app.'); }
        releaseOrderBenefits(order, caregiverPart > 0); // igual Gestora
        // Parte retida é dividida: cuidador (deslocamento/tempo) + Gestora.
        if (caregiverPart > 0) await payoutCaregiver(order, caregiverPart, preview.phase === 'antes_chegada' ? 'cancel_fee' : 'proportional');
        if (kept - caregiverPart > 0) db.walletEntries.push({ id: nextId('w'), userId: manager ? manager.id : 'manager', orderId: order.id, type: 'credit', amount: round2(kept - caregiverPart), status: 'available', createdAt: Date.now() });
        db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: u.id, fromRole: 'family', text: preview.phase === 'antes_chegada' ? 'A família cancelou antes da chegada. Taxa de atendimento aplicada; o restante foi devolvido (estorno/crédito).' : 'A família cancelou durante o plantão. Pago o proporcional ao tempo trabalhado; o restante foi devolvido (estorno/crédito).', kind: 'system', createdAt: Date.now() });
        await saveDb();
        sendPushToUsers([order.caregiverId], { title: 'Plantão cancelado pela família', body: preview.phase === 'antes_chegada' ? 'A família cancelou antes da sua chegada. Você recebe sua parte da taxa de atendimento.' : 'A família cancelou durante o plantão. Você recebe o proporcional ao tempo trabalhado.', tag: 'cancel-' + order.id, url: '/', kind: 'cancelled', orderId: order.id }, { urgency: 'high', ttl: 3600 });
        const view = orderView(order, u);
        view.creditBalance = familyCreditBalance(u.id);
        view.cancelPreview = preview;
        return sendJson(res, 200, view);
      }
      return sendErr(res, 409, 'Este pedido já foi encerrado e não pode mais ser cancelado.');
    }

    if (method === 'POST' && action === 'accept') {
      const u = needRole(['caregiver']); if (!u) return;
      if (caregiverDocumentError(u)) { u.online = false; await saveDb(); return sendErr(res, 403, caregiverDocumentError(u)); }
      if (!u.online) return sendErr(res, 403, 'fique online para aceitar pedidos');
      if (isBlocked(u)) return sendErr(res, 403, 'Seu certificado está bloqueado. Envie um novo certificado.');
      if (expireOrders()) await saveDb();
      if (order.status !== 'pending') return sendErr(res, 409, 'pedido não está mais disponível');
      if (!matchesService(u, order)) return sendErr(res, 403, isCleaningOrder(order) ? 'Esta faxina é só para faxineiro(a) cadastrado.' : 'Este plantão é só para cuidador(a) cadastrado.');
      if (Date.now() > shiftEndsAt(order)) return sendErr(res, 409, isCleaningOrder(order) ? 'Esta faxina já passou do horário e não pode mais ser aceita.' : 'Este plantão já terminou o horário e não pode mais ser aceito.');
      if ((order.refusedBy || []).includes(u.id)) return sendErr(res, 403, 'você recusou este pedido');
      if (!(order.payment && order.payment.status === 'paid')) return sendErr(res, 409, 'Este chamado ainda não foi pago pela família.');
      if (order.preferredCaregiverId && order.preferredStatus === 'waiting' && order.preferredUntil && Date.now() < order.preferredUntil && order.preferredCaregiverId !== u.id) {
        return sendErr(res, 403, 'Este pedido foi direto para o cuidador favorito da família. Se ele estiver em outro plantão, recusar ou não responder em 30 minutos, passa automaticamente para os outros.');
      }
      processSexFallbacks();
      if (sexWaveActive(order) && normalizeSex(u.sex) !== order.caregiverSexPreference) {
        return sendErr(res, 403, 'A família pediu primeiro ' + sexLabel(order.caregiverSexPreference, false) + '. Se ninguém do sexo escolhido aceitar em 10 minutos, o pedido abre para você automaticamente.');
      }
      if (caregiverShiftConflict(u.id, order)) {
        return sendErr(res, 409, 'Você já tem um plantão aceito neste mesmo horário. Este pedido vai para outro cuidador disponível.');
      }
      order.status = 'accepted';
      if (['female','male'].includes(order.caregiverSexPreference) && order.sexPreferenceStatus === 'waiting') order.sexPreferenceStatus = 'accepted';
      order.caregiverId = u.id;
      order.acceptedAt = Date.now(); stampContractAcceptance(order, u);
      if (order.preferredCaregiverId === u.id) order.preferredStatus = 'accepted';
      await saveDb();
      sendPushToUsers([order.familyId], {
        title: isCleaningOrder(order) ? 'Faxineiro(a) a caminho' : 'Cuidador a caminho',
        body: (u.name || (isCleaningOrder(order) ? 'Um(a) faxineiro(a)' : 'Um(a) cuidador(a)')) + (isCleaningOrder(order) ? ' aceitou a faxina. Toque para acompanhar.' : ' aceitou o plantao. Toque para acompanhar.'),
        tag: 'aceite-' + order.id, url: '/?abrir=pedido:' + order.id, kind: 'accepted', orderId: order.id,
      }, { urgency: 'high', ttl: 3600 });
      return sendJson(res, 200, orderView(order, u));
    }

    if (method === 'POST' && action === 'refuse') {
      const u = needRole(['caregiver']); if (!u) return;
      order.refusedBy = order.refusedBy || [];
      if (!order.refusedBy.includes(u.id)) order.refusedBy.push(u.id);
      const wasPreferred = order.preferredCaregiverId === u.id;
      if (wasPreferred && order.status === 'pending') releasePreferredOrder(order, 'refused', true);
      else if (order.status === 'pending') processSexFallbacks();
      await saveDb();
      return sendJson(res, 200, { ok: true, preferredReleased: wasPreferred && order.preferredStatus === 'released' });
    }

    if (method === 'POST' && action === 'withdraw') {
      // Desistencia ANTES da chegada: reabre o chamado na hora p/ substituto,
      // sem taxa p/ familia e sem repasse p/ quem desistiu. Registra motivo
      // p/ Gestora avaliar (regra: justificativa + substituto imediato).
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (order.status !== 'accepted') return sendErr(res, 409, 'Depois de chegar/iniciar, fale com a Gestora para não deixar o idoso sozinho.');
      const reason = String((body && body.reason) || '').trim().slice(0, 300);
      if (!reason) return sendErr(res, 400, 'Escreva o motivo da desistência para a Gestora avaliar.');
      order.withdrawals = [...(order.withdrawals || []), { caregiverId: u.id, caregiverName: u.name, reason, at: Date.now() }];
      order.refusedBy = [...new Set([...(order.refusedBy || []), u.id])];
      order.caregiverId = null;
      order.acceptedAt = null;
      order.status = 'pending';
      order.dispatchedAt = Date.now();
      if (order.preferredCaregiverId === u.id) order.preferredStatus = 'released';
      if (order.sexPreferenceStatus !== 'released') { // ja liberado p/ todos: nao fecha de novo
        order.sexPreferenceStatus = ['female','male'].includes(order.caregiverSexPreference) ? 'awaiting_favorite' : order.sexPreferenceStatus;
        prepareSexPreferenceDispatch(order);
      }
      db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: order.familyId, fromUserId: 'manager', fromRole: 'manager', kind: 'caregiver_withdraw',
        text: '⚠️ O profissional que tinha aceitado não poderá ir. Já reabrimos o chamado para outro profissional, sem você pagar de novo. A Gestora foi avisada.', createdAt: Date.now() });
      db.messages.push({ id: nextId('m'), orderId: order.id, toUserId: null, fromUserId: u.id, fromRole: 'caregiver', kind: 'caregiver_withdraw_manager',
        text: '⚠️ Desistência antes da chegada: ' + (u.name || u.id) + ' — motivo: ' + reason + '. Chamado reaberto para substituto.', createdAt: Date.now() });
      sendPushToUsers([order.familyId, ...managerIds()], { title: '⚠️ Profissional desistiu — chamando outro', body: 'O chamado foi reaberto na hora, sem novo pagamento.', tag: 'withdraw-' + order.id, url: '/?abrir=pedido:' + order.id, kind: 'caregiver_withdraw', orderId: order.id }, { urgency: 'high', ttl: 86400 });
      await saveDb();
      pushNewOrder(order);
      return sendJson(res, 200, { ok: true, note: 'Desistência registrada. O chamado foi reaberto para outro profissional.' });
    }
    if (method === 'POST' && action === 'location') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (!['accepted','arrived','in_progress'].includes(order.status)) return sendErr(res, 409, 'plantão não está a caminho/em andamento');
      const loc = parseLocation(body);
      if(!loc) return sendErr(res,400,'envie sua localização (lat/lng)');
      order.caregiverLat=loc.lat; order.caregiverLng=loc.lng; order.caregiverLocAt=loc.at;
      rememberCaregiverLocation(u, loc);
      evaluateGeofence(order, loc);
      await saveDb();
      return sendJson(res,200,{ok:true,caregiverLocAt:order.caregiverLocAt,geofenceState:geofenceState(order)});
    }

    if (method === 'POST' && action === 'arrive') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (order.status !== 'accepted') return sendErr(res, 409, 'pedido não está aguardando chegada');
      const arriveWin = orderPlannedWindow(order);
      const arriveRef = arrivalReferenceMs(order) || arriveWin.startsAt;
      if (Date.now() < arriveRef - 2 * 3600000) return sendErr(res, 409, 'Este plantão é agendado e ainda não chegou a hora. A chegada só pode ser marcada perto do horário combinado.');
      if (Date.now() > shiftEndsAt(order)) return sendErr(res, 409, 'Este plantão já passou do horário. Fale com a Gestora.');
      const alat = Number(body && body.lat), alng = Number(body && body.lng);
      const near = await requireNearAddress(order, alat, alng, 'marcar a chegada');
      if (near.error) return sendErr(res, 403, near.error, near.distanceKm!=null?{distanceKm:near.distanceKm}:{});
      order.caregiverLat=alat; order.caregiverLng=alng; order.caregiverLocAt=Date.now();
      rememberCaregiverLocation(u, parseLocation(body));
      order.status = 'arrived';
      await saveDb();
      sendPushToUsers([order.familyId], { title:'Cuidador chegou', body:(u.name||'O(a) cuidador(a)')+' chegou ao endereço.', tag:'chegou-'+order.id, url:'/?abrir=pedido:'+order.id, kind:'arrived', orderId:order.id }, {urgency:'high',ttl:3600});
      return sendJson(res, 200, orderView(order, u));
    }

    if (method === 'POST' && action === 'start') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (isBlocked(u)) return sendErr(res, 403, 'Seu certificado está bloqueado.');
      if (order.status !== 'arrived') return sendErr(res, 409, 'Primeiro confirme a chegada no endereço (GPS até 300 m), depois inicie o plantão.');
      if (Date.now() < (arrivalReferenceMs(order) || orderPlannedWindow(order).startsAt) - 2 * 3600000) return sendErr(res, 409, 'Este plantão é agendado e ainda não chegou a hora de iniciar.');
      if (Date.now() > shiftEndsAt(order)) return sendErr(res, 409, 'Este plantão já passou do horário. Fale com a Gestora.');
      const lat = Number(body && body.lat), lng = Number(body && body.lng);
      const near = await requireNearAddress(order, lat, lng, 'iniciar o plantão');
      if (near.error) return sendErr(res, 403, near.error, near.distanceKm!=null?{distanceKm:near.distanceKm}:{});
      order.caregiverLat=lat; order.caregiverLng=lng; order.caregiverLocAt=Date.now();
      rememberCaregiverLocation(u, parseLocation(body));
      order.status = 'in_progress';
      order.startedAtReal = Date.now();
      order.endsAt = shiftEndsAt(order); // fim fixo do turno, nunca estica nem encurta
      await saveDb();
      sendPushToUsers([order.familyId], { title:'Plantão iniciado', body:(u.name||'O(a) cuidador(a)')+' iniciou o plantão no endereço.', tag:'inicio-'+order.id, url:'/?abrir=pedido:'+order.id, kind:'started', orderId:order.id }, {urgency:'high',ttl:3600});
      return sendJson(res, 200, orderView(order, u));
    }

    if (method === 'POST' && action === 'vitals') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (order.status !== 'in_progress') return sendErr(res, 409, 'plantão não está em andamento');
      const v = { ...(body || {}), at: Date.now() };
      order.vitals.push(v);
      db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: u.id, fromRole: 'caregiver', text: 'Sinais vitais registrados.', kind: 'vital', data: v, createdAt: Date.now() });
      await saveDb();
      return sendJson(res, 201, orderView(order, u));
    }

    if (method === 'POST' && action === 'report') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (!['in_progress', 'completed'].includes(order.status)) return sendErr(res, 409, 'plantão não está em andamento');
      const { descricao, medicacao, alimentacao, higiene, humorSono, ocorrencias } = body || {};
      order.report = { descricao, medicacao, alimentacao, higiene, humorSono, ocorrencias, at: Date.now() };
      db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: u.id, fromRole: 'caregiver', text: 'Relatório do plantão enviado.', kind: 'report', data: order.report, createdAt: Date.now() });
      await saveDb();
      return sendJson(res, 201, orderView(order, u));
    }

    if (method === 'POST' && action === 'end') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (order.status !== 'in_progress') return sendErr(res, 409, 'plantão não está em andamento');
      const now = Date.now();
      if (isCleaningOrder(order)) {
        if (order.startedAtReal && Date.now() - order.startedAtReal < 30 * 60000 && !(body && body.confirmEarly === true)) {
          return sendErr(res, 409, 'Faxina iniciada há menos de 30 minutos. Se já terminou mesmo, confirme o encerramento antecipado.', { needsConfirmEarly: true });
        }
        order.status = 'completed';
        order.completedAt = now;
        const mgr = db.users.find(x => x.role === 'manager');
        await payoutCaregiver(order, order.split.caregiver, 'cleaning');
        db.walletEntries.push({ id: nextId('w'), userId: mgr ? mgr.id : 'manager', orderId: order.id, type: 'credit', amount: order.split.manager, status: 'available', createdAt: now });
        db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: u.id, fromRole: 'caregiver', text: 'Faxina encerrada.', kind: 'system', createdAt: now });
        afterOrderCompleted(order);
        await saveDb();
        sendPushToUsers([order.familyId], { title: 'Faxina concluída', body: 'A faxina foi encerrada. Toque para avaliar.', tag: 'fim-' + order.id, url: '/?abrir=pedido:' + order.id, kind: 'completed', orderId: order.id }, { urgency: 'high', ttl: 3600 });
        return sendJson(res, 200, orderView(order, u));
      }
      const reason = body && body.reason ? String(body.reason).trim() : '';
      const elderNotAlone = !!(body && (body.elderNotAlone === true || body.notAlone === true || body.confirmElderNotAlone === true));
      const early = now < order.endsAt;
      if (early && !reason) {
        return sendErr(res, 403, 'O plantão só termina no horário previsto. Para encerrar antes, escreva o motivo do encerramento.', { endsAt: order.endsAt });
      }
      if (early && !elderNotAlone) {
        return sendErr(res, 403, 'Para encerrar antes do horário, confirme que o(a) idoso(a) não está sozinho(a).', { endsAt: order.endsAt });
      }
      order.status = 'completed';
      order.completedAt = now;
      const manager = db.users.find(x => x.role === 'manager');
      let substitute = null;
      if (early) {
        order.endedEarly = true;
        order.earlyEndReason = reason;
        order.elderNotAloneConfirmed = true;
        // A Gestora avalia o encerramento (motivo registrado para conferência).
        order.earlyEndReview = 'pendente_gestora';
        // Pedido substituto IMEDIATO: mesmo plantão, valor cheio para o próximo
        // cuidador. Quem saiu não pode pegar o próprio substituto.
        substitute = {
          id: nextId('o'), familyId: order.familyId, caregiverId: null, place: order.place,
          duration: order.duration, shift: order.shift, date: order.date, arrivalTime: order.arrivalTime || null,
          h24Mode: order.h24Mode || null, effectiveMinutes: effectiveMinutes(order),
          plannedStartsAt: order.plannedStartsAt || null, plannedEndsAt: order.plannedEndsAt || shiftEndsAt(order),
          full24Price: order.full24Price || null,
          windowLabel: order.windowLabel, level: order.level,
          address: order.address, hospital: order.hospital, elder: order.elder,
          total: order.total, creditApplied: 0, chargeAmount: 0,
          refundableAmount: round2(Math.max(0, order.total - round2((order.listTotal || order.total) * 0.20))),
          split: { ...order.split },
          rateSnapshot: order.rateSnapshot ? { ...order.rateSnapshot,
            components: (order.rateSnapshot.components || []).map(c => ({ ...c })) } : null,
          status: 'pending', isSubstitute: true, replacesOrderId: order.id,
          payment: { provider: 'herdado', status: 'paid', amount: 0, fromOrderId: order.id, createdAt: now, paidAt: now },
          paidAt: now, dispatchedAt: now, refundChoice: null,
          lat: order.lat, lng: order.lng, geocoded: order.geocoded,
          startedAtReal: null, endsAt: null, completedAt: null,
          endedEarly: false, earlyEndReason: null,
          paymentMethod: order.paymentMethod, refusedBy: [order.caregiverId], vitals: [], report: null,
          preferredCaregiverId: null, preferredCaregiverName: null, preferredStatus: null, preferredUntil: null,
          caregiverSexPreference: order.caregiverSexPreference || 'any',
          sexPreferenceStatus: ['female','male'].includes(order.caregiverSexPreference) ? 'awaiting_payment' : null,
          sexPreferenceUntil: null, sexFallbackReason: null, sexFallbackAt: null,
          medicationReminders: (order.medicationReminders || [])
            .filter(r => !['given','cancelled','missed'].includes(r.status))
            .map(r => ({ ...r, id: nextId('med'), status: r.scheduledAt <= now ? 'due' : 'scheduled',
              alertedAt: r.scheduledAt <= now ? now : null, overdueAlertedAt: null,
              givenAt: null, givenBy: null, givenByName: null })),
          listTotal: order.listTotal || order.total, discountAmount: order.discountAmount || 0,
          voucherId: order.voucherId || null, bonusAmount: order.bonusAmount || 0, bonusApplied: order.bonusApplied || [],
          houseObligation: order.houseObligation || 0,
          ratings: {}, createdAt: now,
        };
        stampServiceContract(substitute,'cuidador-faxina',null); db.orders.push(substitute);
        order.substituteOrderId = substitute.id;
        // Quem saiu recebe só a taxa de saída (20% do valor do plantão);
        // o valor cheio do plantão vai para o próximo cuidador no substituto.
        const exitFee = round2((order.listTotal || order.total) * 0.20);
        order.exitFee = exitFee;
        await payoutCaregiver(order, exitFee, 'exit_fee');
        db.messages.push(
          { id: nextId('m'), orderId: order.id, fromUserId: u.id, fromRole: 'caregiver', text: 'Plantão encerrado antes do horário. Motivo: ' + reason + ' Confirmado que o(a) idoso(a) não está sozinho(a). Um pedido substituto imediato foi criado e o valor do plantão vai para o próximo cuidador.', kind: 'system', createdAt: now },
          { id: nextId('m'), orderId: substitute.id, fromUserId: manager ? manager.id : 'manager', fromRole: 'manager', toUserId: manager ? manager.id : 'manager', text: 'Encerramento antecipado para avaliar: ' + (u.name || 'cuidador(a)') + ' encerrou o plantão. Motivo: ' + reason, kind: 'system', createdAt: now },
        );
      } else {
        // Split: parte do cuidador transferida p/ subconta dele; parte da
        // Prepara Tec fica na conta mae (carteira da Gestora).
        await payoutCaregiver(order, order.split.caregiver, 'shift');
        db.walletEntries.push(
          { id: nextId('w'), userId: manager ? manager.id : 'manager', orderId: order.id, type: 'credit', amount: order.split.manager, status: 'available', createdAt: now },
        );
        db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: u.id, fromRole: 'caregiver', text: 'Plantão encerrado.', kind: 'system', createdAt: now });
      }
      afterOrderCompleted(order);
      await saveDb();
      if (substitute) { prepareSexPreferenceDispatch(substitute); pushNewOrder(substitute); }
      const view = orderView(order, u);
      if (substitute) view.substituteOrder = orderView(substitute, u);
      return sendJson(res, 200, view);
    }

    if (method === 'POST' && action === 'rate') {
      const u = needAuth(); if (!u) return;
      if (order.status !== 'completed') return sendErr(res, 409, 'avaliação só após a conclusão');
      const stars = Number(body && body.stars);
      if (!stars || stars < 1 || stars > 5) return sendErr(res, 400, 'nota de 1 a 5');
      if (u.role === 'family' && order.familyId === u.id) {
        if (order.ratings.familyToCaregiver) return sendErr(res, 409, 'você já avaliou');
        order.ratings.familyToCaregiver = { stars, tags: body.tags || [], comment: body.comment || '' };
      } else if (u.role === 'caregiver' && order.caregiverId === u.id) {
        if (order.ratings.caregiverToFamily) return sendErr(res, 409, 'você já avaliou');
        order.ratings.caregiverToFamily = { stars, comment: body.comment || '' };
      } else return sendErr(res, 403, 'sem permissão');
      await saveDb();
      return sendJson(res, 200, orderView(order, u));
    }

    if (method === 'POST' && action === 'sos') {
      const u = needRole(['caregiver']); if (!u) return;
      if (order.caregiverId !== u.id) return sendErr(res, 403, 'este pedido não é seu');
      if (!['accepted','arrived','in_progress'].includes(order.status)) return sendErr(res, 409, 'SOS disponível a qualquer momento após aceitar o plantão e durante todo o plantão');
      const types = { queda:'Queda', falta_de_ar:'Falta de ar', mal_estar:'Mal-estar', sangramento:'Sangramento', outro:'Outro' };
      const type = body && body.type;
      if (!types[type]) return sendErr(res, 400, 'escolha o tipo de emergência');
      const description = body && body.description ? String(body.description).trim() : '';
      if (type === 'outro' && !description) return sendErr(res, 400, 'descreva a emergência');
      const label = type === 'outro' ? description : types[type];
      const recentSos = (db.sosAlerts || []).find(a => a.orderId === order.id && a.type === type && !a.seenAt && Date.now() - a.createdAt < 60000);
      if (recentSos) return sendJson(res, 200, { ok: true, alert: recentSos, message: 'SOS já enviado há pouco e ainda aguardando a família confirmar que viu. Se houver risco de vida, ligue 192 (SAMU).' });
      const alert = { id: nextId('sos'), orderId: order.id, familyId: order.familyId, caregiverId: u.id, type, description, label, elderName: order.elder && order.elder.name || '', lat: order.caregiverLat || null, lng: order.caregiverLng || null, createdAt: Date.now(), seenAt: null };
      db.sosAlerts.push(alert);
      db.messages.push({ id: nextId('m'), orderId: order.id, fromUserId: u.id, fromRole: 'caregiver', text: '🚨 SOS FAMÍLIA: ' + types[type] + (description ? ' — ' + description : ''), kind: 'sos', data: alert, createdAt: Date.now() });
      await saveDb();
      sendPushToUsers([order.familyId, ...managerIds()], {
        title: 'SOS FAMILIA: ' + types[type],
        body: (alert.elderName ? alert.elderName + ' — ' : '') + (description || types[type]) + '. Toque para abrir a tela de emergencia.',
        tag: 'sos-' + alert.id, url: '/?abrir=sos', kind: 'sos', orderId: order.id, requireInteraction: true,
      }, { urgency: 'high', ttl: 3600 });
      return sendJson(res, 201, { ok: true, alert, message: 'SOS enviado para a família e para a Gestora. Se o celular da família estiver com notificações permitidas, ele recebe o alerta; com o app aberto, aparece a faixa vermelha e o alarme. Aguarde a confirmação de que viram. Se houver risco de vida, ligue 192 (SAMU).' });
    }

    if (method === 'GET' && action === 'messages') {
      const u = needAuth(); if (!u) return;
      const allowed = u.role === 'manager' || order.familyId === u.id || order.caregiverId === u.id || !!shareForOrder(order.id, u.id);
      if (!allowed) return sendErr(res, 403, 'sem permissão');
      const visible = db.messages.filter(m => m.orderId === order.id &&
        (u.role === 'manager' || (m.kind !== 'caregiver_withdraw_manager' && (!m.toUserId || m.toUserId === u.id || m.fromUserId === u.id))));
      return sendJson(res, 200, visible.sort((a, b) => a.createdAt - b.createdAt));
    }

    if (method === 'POST' && action === 'messages') {
      const u = needAuth(); if (!u) return;
      const allowed = order.familyId === u.id || order.caregiverId === u.id;
      if (!allowed) return sendErr(res, 403, 'somente família e cuidador(a) deste pedido');
      if (!order.caregiverId) return sendErr(res, 409, 'O chat abre quando um cuidador aceitar o plantão.');
      if (['cancelled','no_caregiver'].includes(order.status)) return sendErr(res, 409, 'Este plantão foi encerrado/cancelado. Fale com a Prepara Téc se precisar.');
      const text = body && body.text ? String(body.text).trim().slice(0, 2000) : '';
      if (!text) return sendErr(res, 400, 'mensagem vazia');
      const otherId = u.id === order.familyId ? order.caregiverId : order.familyId;
      const msg = { id: nextId('m'), orderId: order.id, toUserId: otherId, fromUserId: u.id, fromRole: u.role, text, kind: 'chat', createdAt: Date.now() };
      db.messages.push(msg);
      await saveDb();
      sendPushToUsers([otherId], { title: '💬 Nova mensagem no plantão', body: text.slice(0, 140), tag: 'chat-' + order.id, url: '/?abrir=pedido:' + order.id, kind: 'chat', orderId: order.id }, { urgency: 'high', ttl: 86400 });
      return sendJson(res, 201, msg);
    }

    return sendErr(res, 404, 'rota não encontrada');
  }

  if (method === 'GET' && pathname === '/api/sos') {
    const u = needRole(['family','manager']); if (!u) return;
    const list = u.role === 'manager' ? db.sosAlerts : db.sosAlerts.filter(a => a.familyId === u.id);
    return sendJson(res, 200, list.sort((a,b)=>b.createdAt-a.createdAt));
  }
  if (method === 'POST' && pathname.startsWith('/api/sos/') && pathname.endsWith('/seen')) {
    const u = needRole(['family']); if (!u) return;
    const id = pathname.split('/')[3];
    const a = db.sosAlerts.find(x => x.id === id && x.familyId === u.id);
    if (!a) return sendErr(res, 404, 'alerta não encontrado');
    a.seenAt = Date.now();
    await saveDb();
    return sendJson(res, 200, a);
  }
  // ---- Inbox ---------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/messages') {
    const u = needAuth(); if (!u) return;
    const myOrderIds = db.orders
      .filter(o => o.familyId === u.id || o.caregiverId === u.id)
      .map(o => o.id);
    const list = db.messages.filter(m =>
      (u.role === 'manager' || m.kind !== 'caregiver_withdraw_manager') &&
      (m.toUserId === u.id || m.fromUserId === u.id ||
      (m.orderId && myOrderIds.includes(m.orderId) && !m.toUserId)));
    const alertImage = new Map((db.alerts || []).filter(a => a.image).map(a => [a.id, a.image]));
    const out = list.sort((a, b) => b.createdAt - a.createdAt)
      .map(m => (m.broadcastId && alertImage.has(m.broadcastId) && !m.image) ? { ...m, image: alertImage.get(m.broadcastId) } : m);
    return sendJson(res, 200, out);
  }

  // Presença leve p/ o mapa da Gestora (Bruno 2026-12-25): o app aberto
  // avisa "estou aqui" no máximo 1x/minuto. Localização só vem se o
  // aparelho já tiver permissão de GPS concedida (o app não pede permissão
  // só por abrir) e fica guardada como última localização conhecida —
  // visível só na Gestora, mesmo offline, até a próxima abertura atualizar.
  // Nunca aceita localização de outro usuário: vale só o dono do token.
  if (method === 'POST' && pathname === '/api/presence/heartbeat') {
    const u = needAuth(); if (!u) return;
    if (authRateLimited(req, 'presence:' + u.id, 30, 15 * 60000, true)) {
      return sendJson(res, 200, { ok: true, throttled: true, lastSeenAt: u.lastSeenAt || null });
    }
    const now = Date.now();
    let loc = null;
    if (body && (body.lat != null || body.lng != null)) {
      loc = parseLocation(body);
      if (!loc) return sendErr(res, 400, 'Localização inválida (lat/lng fora do mapa).');
    }
    let changed = false;
    if (!u.lastSeenAt || now - u.lastSeenAt >= PRESENCE_SAVE_THROTTLE_MS) {
      u.lastSeenAt = now; changed = true;
    }
    if (loc) {
      const prev = validStoredLocation(u.lastLocation);
      const moved = !prev || haversineKm(prev.lat, prev.lng, loc.lat, loc.lng) > 0.03;
      if (!prev || moved || !prev.at || now - prev.at >= PRESENCE_SAVE_THROTTLE_MS) {
        u.lastLocation = loc; changed = true;
      }
    }
    if (changed) await saveDb();
    return sendJson(res, 200, { ok: true, lastSeenAt: u.lastSeenAt || now,
      hasLocation: !!validStoredLocation(u.lastLocation) });
  }

  // Mensagem nova da Gestora piscando no app da pessoa (Bruno 2026-12-22):
  // conta as não lidas; abrir a aba Mensagens marca como lidas.
  if (method === 'GET' && pathname === '/api/messages/unread') {
    const u = needAuth(); if (!u) return;
    const unread = (db.messages || []).filter(m => m.toUserId === u.id && m.kind === 'manager_broadcast' && !m.readAt).length;
    return sendJson(res, 200, { unread });
  }
  if (method === 'POST' && pathname === '/api/messages/read') {
    const u = needAuth(); if (!u) return;
    let marked = 0;
    for (const m of (db.messages || [])) if (m.toUserId === u.id && m.kind === 'manager_broadcast' && !m.readAt) { m.readAt = Date.now(); marked++; }
    if (marked) await saveDb();
    return sendJson(res, 200, { ok:true, marked, unread:0 });
  }

  // ---- Gestora --------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/manager/monitoring') {
    const u = needRole(['manager']); if (!u) return;
    await refreshLatePayments(db.orders);
    if (expireOrders()) await saveDb();
    const now = Date.now();
    const activeStatuses = ['accepted','arrived','in_progress'];
    const caregivers = db.users.filter(x => x.role === 'caregiver' && !x.deletedAt).map(cg => {
      refreshCertStatus(cg);
      const active = activeOrderForCaregiver(cg.id);
      // Última localização conhecida aparece mesmo offline (com horário);
      // locationFresh diz se é atual ou antiga — nunca fingir tempo real.
      const visibleLocation = validStoredLocation(cg.lastLocation)
        || (active && active.caregiverLat != null
          ? { lat: active.caregiverLat, lng: active.caregiverLng, accuracy: null, at: active.caregiverLocAt || null, source: 'gps' }
          : null);
      const locAgeMs = visibleLocation && visibleLocation.at ? now - visibleLocation.at : null;
      const addressText = active
        ? (active.place === 'hospital'
          ? [active.hospital && active.hospital.name, active.hospital && active.hospital.sector, active.hospital && active.hospital.bed].filter(Boolean).join(' · ')
          : [active.address && active.address.street, active.address && active.address.number, active.address && active.address.neighborhood, active.address && active.address.city].filter(Boolean).join(', '))
        : null;
      const distanceKm = visibleLocation && active && active.lat != null && active.lng != null
        ? haversineKm(visibleLocation.lat, visibleLocation.lng, active.lat, active.lng)
        : null;
      return {
        id: cg.id,
        name: cg.name,
        photo: cg.photo || null,
        phone: cg.phone || '',
        email: cg.email || '',
        online: !!cg.online,
        certReview: cg.certReview || null,
        hasBackgroundCheck: !!(cg.backgroundCheck && cg.backgroundCheck.dataUrl),
        experienceYears: cg.experienceYears,
        location: visibleLocation,
        locationAgeMs: locAgeMs,
        locationFresh: locAgeMs != null && locAgeMs <= 2 * 60 * 1000,
        activeOrder: active ? {
          id: active.id,
          status: active.status,
          place: active.place,
          duration: active.duration,
          elderName: active.elder && active.elder.name || null,
          elderAge: active.elder && active.elder.age || null,
          addressText,
          lat: active.lat,
          lng: active.lng,
          distanceKm,
          endsAt: active.endsAt || null,
          total: active.total,
          paymentStatus: active.payment && active.payment.status || null,
        } : null,
      };
    }).sort((a, b) => {
      const rank = x => x.activeOrder ? 0 : x.online ? 1 : 2;
      return rank(a) - rank(b) || String(a.name || '').localeCompare(String(b.name || ''));
    });
    // Mesmo critério do Painel: aguardando de verdade = pago buscando
    // profissional. Não pago/expirado/sem profissional ficam na aba Pedidos.
    const waitingOrders = db.orders
      .filter(o => o.status === 'pending' && !o.caregiverId && shiftEndsAt(o) > Date.now())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(o => ({
        id: o.id, status: o.status, place: o.place, duration: o.duration,
        elderName: o.elder && o.elder.name || null,
        addressText: o.place === 'hospital'
          ? [o.hospital && o.hospital.name, o.hospital && o.hospital.sector, o.hospital && o.hospital.bed].filter(Boolean).join(' · ')
          : [o.address && o.address.street, o.address && o.address.number, o.address && o.address.neighborhood, o.address && o.address.city].filter(Boolean).join(', '),
        lat: o.lat, lng: o.lng, total: o.total, createdAt: o.createdAt,
        familyName: (findUserById(o.familyId) || {}).name || null,
        paymentStatus: o.payment && o.payment.status || null,
        payment: o.payment ? { status: o.payment.status || null, asaasStatus: o.payment.asaasStatus || null, chargeId: o.payment.chargeId ? '…' + String(o.payment.chargeId).slice(-4) : null } : null,
        paymentMethod: o.paymentMethod || null,
        asaasStatus: o.payment && o.payment.asaasStatus || null,
        asaasBillingType: o.payment && o.payment.asaasBillingType || null,
        chargeIdTail: o.payment && o.payment.chargeId ? String(o.payment.chargeId).slice(-4) : null,
        lastCheckedAt: o.payment && o.payment.lastCheckedAt || null,
        checkError: o.payment && o.payment.checkError || null,
        lastWebhookEvent: o.payment && o.payment.lastWebhookEvent || null,
        lastWebhookAt: o.payment && o.payment.lastWebhookAt || null,
        paymentExpiresAt: o.paymentExpiresAt || null,
        refundChoice: o.refundChoice || null,
      }));
    const openSos = (db.sosAlerts || [])
      .filter(a => !a.seenAt)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(a => {
        const cg = findUserById(a.caregiverId);
        return { ...a, caregiverName: cg ? cg.name : null };
      });
    const couriers = db.users.filter(x => ['courier','driver'].includes(x.role) && !x.deletedAt).map(co => {
      refreshCertStatus(co);
      const active = (db.deliveryOrders || []).find(o => o.courierId === co.id && ['courier_accepted','collected','waiting_destination','returning'].includes(o.status));
      const visibleLocation = validStoredLocation(co.lastLocation);
      const locAgeMs = visibleLocation && visibleLocation.at ? now - visibleLocation.at : null;
      return { id: co.id, name: co.name, photo: co.photo || null, phone: co.phone || '',
        plate: co.plate || '', city: co.city || '', approvalStatus: co.approvalStatus || 'pending',
        online: !!co.online, location: visibleLocation, locationAgeMs: locAgeMs,
        locationFresh: locAgeMs != null && locAgeMs <= 2 * 60 * 1000,
        activeDelivery: active ? { id: active.id, status: active.status, kind: active.kind,
          pickupText: [active.pickupAddress && active.pickupAddress.street, active.pickupAddress && active.pickupAddress.neighborhood, active.pickupAddress && active.pickupAddress.city].filter(Boolean).join(', '),
          dropoffText: [active.dropoffAddress && active.dropoffAddress.street, active.dropoffAddress && active.dropoffAddress.neighborhood, active.dropoffAddress && active.dropoffAddress.city].filter(Boolean).join(', ') } : null };
    }).sort((a,b)=>(b.online-a.online)||String(a.name||'').localeCompare(String(b.name||'')));
    const waitingDeliveries = (db.deliveryOrders || []).filter(o => ['paid_waiting_pharmacy','waiting_courier'].includes(o.status))
      .sort((a,b)=>b.createdAt-a.createdAt).map(o => deliveryOrderView(o, u));
    // Plantões canceláveis pela Gestora (aguardando/aceitos/a caminho/em andamento)
    const shifts = db.orders.filter(o => MANAGER_CANCELLABLE.includes(o.status))
      .sort((a,b)=>b.createdAt-a.createdAt).map(o => {
        const fam = findUserById(o.familyId);
        const cg = o.caregiverId ? findUserById(o.caregiverId) : null;
        return { id: o.id, status: o.status, place: o.place, duration: o.duration, shift: o.shift,
          date: o.date, windowLabel: o.windowLabel || null,
          elderName: o.elder && o.elder.name || null,
          familyName: fam ? fam.name : null, caregiverName: cg ? cg.name : null,
          addressText: o.place === 'hospital'
            ? [o.hospital && o.hospital.name, o.hospital && o.hospital.sector, o.hospital && o.hospital.bed].filter(Boolean).join(' · ')
            : [o.address && o.address.street, o.address && o.address.number, o.address && o.address.neighborhood, o.address && o.address.city].filter(Boolean).join(', '),
          total: o.total, createdAt: o.createdAt, startedAtReal: o.startedAtReal || null,
          paymentStatus: o.payment && o.payment.status || null,
          recurrenceId: o.recurrenceId || null,
          cancelPreview: managerCancelPreview(o, false),
          cancelPreviewWithFee: managerCancelPreview(o, true) };
      });
    // Mapa único funcionários + clientes, online ou offline (Bruno
    // 2026-12-25). Funcionário = cuidador/faxineiro, motoqueiro/motorista,
    // loja/farmácia e locador. Cliente = família. Só a Gestora vê isto.
    const cgById = new Map(caregivers.map(x => [x.id, x]));
    const coById = new Map(couriers.map(x => [x.id, x]));
    const employees = sortMonitoringPeople(db.users
      .filter(x => ['caregiver', 'courier', 'driver', 'pharmacy', 'rental'].includes(x.role) && !x.deletedAt)
      .map(x => {
        refreshCertStatus(x);
        const cg = cgById.get(x.id), co = coById.get(x.id);
        const person = monitoringPerson(x, 'employee', now, {
          certReview: cg ? cg.certReview : null,
          hasBackgroundCheck: cg ? cg.hasBackgroundCheck : null,
          experienceYears: cg ? cg.experienceYears : null,
          plate: co ? co.plate : (x.plate || ''),
          approvalStatus: x.approvalStatus || null,
          activeOrder: cg ? cg.activeOrder : null,
          activeDelivery: co ? co.activeDelivery : null,
        });
        if (!person.location && cg && cg.location) {
          person.location = cg.location; person.addressApprox = null;
          person.locationSource = 'gps'; person.hasLocation = true;
        }
        person.locationFresh = !!(person.location && person.location.at
          && now - person.location.at <= 2 * 60 * 1000);
        return person;
      }));
    const clients = sortMonitoringPeople(db.users
      .filter(x => x.role === 'family' && !x.deletedAt)
      .map(x => {
        const person = monitoringPerson(x, 'client', now);
        person.locationFresh = !!(person.location && person.location.at
          && now - person.location.at <= 2 * 60 * 1000);
        return person;
      }));
    return sendJson(res, 200, {
      generatedAt: now,
      presenceOnlineMs: PRESENCE_ONLINE_MS,
      counts: {
        caregivers: caregivers.length,
        online: caregivers.filter(x => x.online).length,
        inShift: caregivers.filter(x => x.activeOrder && x.activeOrder.status === 'in_progress').length,
        onWay: caregivers.filter(x => x.activeOrder && ['accepted','arrived'].includes(x.activeOrder.status)).length,
        withoutGps: caregivers.filter(x => (x.online || x.activeOrder) && !x.locationFresh).length,
        waitingOrders: waitingOrders.length,
        openSos: openSos.length,
        couriers: couriers.length,
        couriersOnline: couriers.filter(x => x.online).length,
        couriersPending: couriers.filter(x => x.approvalStatus === 'pending').length,
        pharmaciesPending: (db.pharmacies || []).filter(ph => ph.status === 'pending').length,
        waitingDeliveries: waitingDeliveries.length,
        employees: employees.length,
        employeesOnline: employees.filter(x => x.online).length,
        employeesOffline: employees.filter(x => !x.online).length,
        clients: clients.length,
        clientsOnline: clients.filter(x => x.online).length,
        clientsOffline: clients.filter(x => !x.online).length,
        withoutLocation: [...employees, ...clients].filter(x => !x.hasLocation).length,
      },
      employees,
      clients,
      caregivers,
      couriers,
      shifts,
      waitingOrders,
      waitingDeliveries,
      openSos,
    });
  }

  if (method === 'GET' && pathname === '/api/manager/dashboard') {
    const u = needRole(['manager']); if (!u) return;
    return sendJson(res, 200, managerDashboardData());
  }
  if (method === 'GET' && pathname === '/api/manager/notifications') {
    const u = needRole(['manager']); if (!u) return;
    const list = (db.managerNotifications || []).slice(0, 100);
    return sendJson(res, 200, { notifications:list, unread:list.filter(n=>!n.readAt).length });
  }
  // Aba "Senhas pendentes" (Bruno 2026-12-22): SOMENTE quem está aguardando
  // envio manual de senha (automático não entregou), cada um com botão de
  // enviar no próprio cartão. Provisórias já enviadas aguardando a pessoa
  // trocar vêm separadas, sem misturar com a lista de todos.
  if (method === 'GET' && pathname === '/api/manager/password-pendencies') {
    const u = needRole(['manager']); if (!u) return;
    return sendJson(res, 200, passwordPendencyList());
  }
  if (method === 'POST' && pathname === '/api/manager/notifications/read') {
    const u = needRole(['manager']); if (!u) return;
    const id = body && body.id;
    for (const n of (db.managerNotifications || [])) if (!id || n.id === id) n.readAt = n.readAt || Date.now();
    await saveDb();
    const list = (db.managerNotifications || []).slice(0, 100);
    return sendJson(res, 200, { ok:true, notifications:list, unread:list.filter(n=>!n.readAt).length });
  }
  // Gestora clica no perfil da pessoa sem foto e notifica dali mesmo
  // (Bruno 2026-12-22): push + mensagem na caixa dela + alerta vermelho
  // no topo do app dela até colocar a foto do rosto ao vivo.
  // Gestora elimina foto de desenho (Bruno 2026-12-22): mesmo foto tirada
  // apontando a câmera para desenho/tela — apaga, tira do online e obriga
  // foto do rosto ao vivo de verdade; só volta a ficar online depois dela.
  const mRemovePhoto = pathname.match(/^\/api\/manager\/people\/([^/]+)\/remove-photo$/);
  if (method === 'POST' && mRemovePhoto) {
    const u = needRole(['manager']); if (!u) return;
    const target = findUserById(decodeURIComponent(mRemovePhoto[1]));
    if (!target || target.deletedAt || target.role === 'manager') return sendErr(res, 404, 'Pessoa não encontrada.');
    if (target.role === 'pharmacy') return sendErr(res, 409, 'Loja não tem foto de rosto: a imagem dela é o logotipo.');
    if (!target.photo) return sendErr(res, 409, (target.name || 'Esta pessoa') + ' já está sem foto no cadastro.');
    target.photo = null;
    target.identityVerification = null;
    target.online = false;
    target.photoRemovedAt = Date.now();
    target.photoRemovedReason = 'desenho-eliminado-pela-gestora';
    const now = Date.now();
    const msg = 'Sua foto foi removida porque não era foto real do seu rosto (desenho/avatar não vale). Toque no aviso vermelho no topo do app e tire a foto do seu rosto agora, pela câmera, no momento. Você só consegue ficar online e aceitar serviço depois de colocar a foto real. Obrigado! — Equipe Prepara Téc/CuidaGo';
    db.alerts.push({ id: nextId('al'), kind: 'face_photo_required', title: FACE_PHOTO_TITLE, message: msg,
      target: 'person', targetLabel: 'Individual: ' + (target.name || 'Pessoa cadastrada') + ' (foto removida)',
      recipientName: target.name || '', recipientRoleLabel: messageRoleLabel(target),
      recipientIds: [target.id], recipientCount: 1, pushSent: 0, pushFailed: 0, createdBy: u.id, createdAt: now });
    db.messages.push({ id: nextId('m'), orderId: null, toUserId: target.id, fromUserId: u.id, fromRole: 'manager',
      title: FACE_PHOTO_TITLE, text: msg, kind: 'face_photo_required', createdAt: now });
    target.photoNotifiedAt = now;
    target.photoNotifyCount = (target.photoNotifyCount || 0) + 1;
    await saveDb();
    const push = await sendPushToUsers([target.id], { title: FACE_PHOTO_TITLE, body: msg,
      tag: 'foto-rosto-' + target.id, url: '/?abrir=conta-foto', kind: 'face_photo_required', requireInteraction: true },
      { urgency: 'high', ttl: 86400 });
    return sendJson(res, 200, { ok: true, person: sanitizeUser(target, true),
      note: 'Foto eliminada e ' + (target.name || 'a pessoa') + ' tirada do online. Ela só volta a ficar online depois de tirar a foto do rosto ao vivo pela câmera.' + (push.sent ? ' Aviso enviado ao celular dela.' : ' O alerta vermelho aparece quando ela abrir o app.') });
  }
  const mNotifyPhoto = pathname.match(/^\/api\/manager\/people\/([^/]+)\/notify-photo$/);
  if (method === 'POST' && mNotifyPhoto) {
    const u = needRole(['manager']); if (!u) return;
    const target = findUserById(decodeURIComponent(mNotifyPhoto[1]));
    if (!target || target.deletedAt || target.role === 'manager') return sendErr(res, 404, 'Pessoa não encontrada.');
    if (target.disabledAt) return sendErr(res, 409, 'Esta conta está desativada/bloqueada. Libere a conta antes de notificar.');
    if (target.role === 'pharmacy') return sendErr(res, 409, 'Loja não precisa de foto do rosto: a imagem dela é o logotipo.');
    if (!needsFacePhoto(target)) return sendErr(res, 409, (target.name || 'Esta pessoa') + ' já tem foto do rosto ao vivo no cadastro. Não precisa notificar.');
    const now = Date.now();
    const alert = { id: nextId('al'), kind: 'face_photo_required',
      title: FACE_PHOTO_TITLE, message: FACE_PHOTO_MESSAGE,
      target: 'person', targetLabel: 'Individual: ' + (target.name || 'Pessoa cadastrada') + ' (foto do rosto)',
      recipientName: target.name || '', recipientRoleLabel: messageRoleLabel(target),
      recipientIds: [target.id], recipientCount: 1,
      pushSent: 0, pushFailed: 0, createdBy: u.id, createdAt: now };
    db.alerts.push(alert);
    db.messages.push({ id: nextId('m'), orderId: null, toUserId: target.id, fromUserId: u.id, fromRole: 'manager',
      title: FACE_PHOTO_TITLE, text: FACE_PHOTO_MESSAGE, kind: 'face_photo_required', broadcastId: alert.id, createdAt: now });
    target.photoNotifiedAt = now;
    target.photoNotifyCount = (target.photoNotifyCount || 0) + 1;
    await saveDb();
    const push = await sendPushToUsers([target.id], {
      title: FACE_PHOTO_TITLE, body: FACE_PHOTO_MESSAGE, tag: 'foto-rosto-' + target.id,
      url: '/?abrir=conta-foto', kind: 'face_photo_required', requireInteraction: true,
    }, { urgency: 'high', ttl: 86400 });
    alert.pushSent = push.sent; alert.pushFailed = push.failed;
    await saveDb();
    return sendJson(res, 201, { ok: true, alert, person: sanitizeUser(target, true),
      note: 'Notificação enviada para ' + (target.name || 'a pessoa') + ': alerta vermelho no topo do app dela, mensagem na caixa de entrada' + (push.sent ? ' e push no celular.' : ' (push não entregue — o alerta aparece quando ela abrir o app).') });
  }
  // Gestora toca e o SISTEMA gera e envia a senha provisória para o
  // celular da pessoa (Bruno 2026-12-22): nada de inventar 123456 nem
  // repassar manualmente. Vale 48h, uso único, troca obrigatória ao entrar.

// Repasse da provisória quando o push NÃO chega (Bruno 2026-12-22): a
// Gestora repassa pelo WhatsApp pessoal dela, com mensagem pronta, ou
// copia e cola onde quiser. Não é envio automático do sistema — é um
// toque do Bruno, para não perder cliente/profissional por senha.
function whatsappDigits(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return (d.length === 12 || d.length === 13) && d.startsWith('55') ? d : '';
}
function provisionalRelay(target, provisional) {
  const first = String(target.name || '').trim().split(/\s+/)[0] || 'tudo bem';
  const message = 'Olá, ' + first + '! Aqui é a Prepara Téc, do CuidaGo. '
    + 'Sua senha provisória é: ' + provisional + '. '
    + 'Entre no app https://cuidagoapp.com.br com seu e-mail (' + (target.email || '') + ') e essa senha. '
    + 'Ao entrar, o app pede para criar sua senha nova na hora. '
    + 'Vale 48 horas e só pode ser usada uma vez. Não compartilhe com ninguém.';
  const digits = whatsappDigits(target.phone);
  // Sem contratação (Bruno 2026-12-22): SMS pelo aparelho do Bruno
  // (sms: abre o app de mensagens com texto pronto) e ligar falando a
  // provisória na tela. SMS/ligação AUTOMÁTICOS exigem provedor pago
  // (ex.: Zenvia/TotalVoice) com token em variável de ambiente — ver
  // sendPasswordSmsAutomatic/sendPasswordVoiceAutomatic abaixo.
  const smsText = 'CuidaGo (Prepara Tec): sua senha provisoria e ' + provisional
    + '. Entre em https://cuidagoapp.com.br com seu e-mail e essa senha e crie sua senha nova na hora. Vale 48h, uso unico.';
  return { userId: target.id, name: target.name || '', phone: target.phone || '', email: target.email || '',
    provisional, message,
    whatsappUrl: digits ? 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message) : null,
    smsUrl: digits ? 'sms:+' + digits + '?&body=' + encodeURIComponent(smsText) : null,
    mailtoUrl: target.email ? 'mailto:' + encodeURIComponent(target.email) + '?subject=' + encodeURIComponent('Sua nova senha do CuidaGo') + '&body=' + encodeURIComponent(message) : null,
    autoEmail: !!process.env.RESEND_API_KEY,
    telUrl: digits ? 'tel:+' + digits : null,
    autoSms: !!process.env.SMS_PROVIDER_TOKEN, autoVoice: !!process.env.VOICE_PROVIDER_TOKEN };
}

// SMS/ligação AUTOMÁTICOS (Bruno 2026-12-22): estrutura pronta, DESLIGADA
// até ele autorizar contratar provedor e guardar o token no Render
// (SMS_PROVIDER_TOKEN / VOICE_PROVIDER_TOKEN). Sem token, nada é enviado
// nem cobrado — o repasse segue por WhatsApp/SMS do aparelho/ligação dele.
// Provedor recomendado: Zenvia (SMS R$0,10 pacote R$100) + Zenvia Voice/
// TotalVoice (TTS/ligação pré-pago por chamada). Não prometer automático
// sem provedor contratado.

// E-mail AUTOMÁTICO gratuito (Bruno 2026-12-22): integração pronta com
// Resend (plano gratuito 3.000 e-mails/mês). Só liga quando Bruno criar
// a conta, verificar o domínio cuidagoapp.com.br e guardar a chave no
// Render como RESEND_API_KEY (e EMAIL_FROM, ex.: CuidaGo <senha@cuidagoapp.com.br>).
// Sem chave, nada é enviado nem prometido — plano B é o botão mailto.
async function sendEmailAutomatic(to, subject, text) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) return { sent: 0, reason: 'sem_provedor' };
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'CuidaGo <onboarding@resend.dev>', to: [to], subject, text }),
    });
    return { sent: r.ok ? 1 : 0, reason: r.ok ? '' : 'provedor_recusou_' + r.status };
  } catch (e) { return { sent: 0, reason: 'falha_rede' }; }
}
async function sendPasswordSmsAutomatic(target, provisional) {
  if (!process.env.SMS_PROVIDER_TOKEN) return { sent: 0, reason: 'sem_provedor' };
  return { sent: 0, reason: 'provedor_nao_configurado' };
}
async function sendPasswordVoiceAutomatic(target, provisional) {
  if (!process.env.VOICE_PROVIDER_TOKEN) return { sent: 0, reason: 'sem_provedor' };
  return { sent: 0, reason: 'provedor_nao_configurado' };
}
  const mSendProvisional = pathname.match(/^\/api\/manager\/people\/([^/]+)\/send-provisional$/);
  if (method === 'POST' && mSendProvisional) {
    const u = needRole(['manager']); if (!u) return;
    const target = findUserById(decodeURIComponent(mSendProvisional[1]));
    if (!target || target.deletedAt || target.role === 'manager') return sendErr(res, 404, 'Pessoa não encontrada.');
    if (target.disabledAt) return sendErr(res, 409, 'Esta conta está desativada/bloqueada. Libere a conta antes de enviar a senha.');
    const provisional = String(crypto.randomInt(100000, 1000000));
    setProvisionalPassword(target, provisional, 48 * 3600000);
    db.sessions = db.sessions.filter(x => x.userId !== target.id);
    // A provisória em si vai só no push (e no retorno à Gestora se o push
    // falhar) — nunca fica guardada em texto na caixa de mensagens.
    notifyPersonInbox(target, '🔑 Senha provisória enviada',
      'A Prepara Téc enviou uma senha provisória para o seu celular. Entre com seu e-mail e essa senha e crie sua senha nova na hora — o app vai pedir. Vale 48 horas e só pode ser usada uma vez.',
      'password_provisional_notice');
    await saveDb();
    const push = await sendPushToUsers([target.id], {
      title: '🔑 Essa é sua nova senha do CuidaGo: ' + provisional,
      body: 'Toque aqui: abre o app com a senha na tela, botão copiar e campo já preenchido. Vale 48 horas, uso único.',
      tag: 'provisoria-' + target.id, url: '/?senha=' + provisional + '&email=' + encodeURIComponent(target.email || ''), kind: 'password_provisional', requireInteraction: true,
    }, { urgency: 'high', ttl: 172800 });
    const first = String(target.name || 'a pessoa').trim().split(/\s+/)[0];
    // UM CLIQUE dispara tudo que o sistema consegue sozinho (Bruno
    // 2026-12-22): alerta/push no celular dela + e-mail automático (se a
    // conta gratuita Resend estiver configurada) + caixa de mensagens do
    // app (acima). WhatsApp automático NÃO existe sem API oficial da Meta
    // (número dedicado, template aprovado, custo por mensagem) — o botão
    // do painel abre o WhatsApp do Bruno com a mensagem pronta, um toque.
    const emailAuto = await sendEmailAutomatic(target.email, 'Sua nova senha do CuidaGo',
      'Olá, ' + first + '! Aqui é a Prepara Téc, do CuidaGo. Sua senha provisória é: ' + provisional + '. Entre em https://cuidagoapp.com.br com seu e-mail e essa senha e crie sua senha nova na hora. Vale 48 horas, uso único.');
    const relay = provisionalRelay(target, provisional);
    const channels = [
      { key: 'push', label: '🔔 Alerta na tela do celular dela', sent: !!push.sent,
        detail: push.sent ? 'Chegou como notificação com a senha, vibrando e ficando na tela.'
          : 'Não chegou: ela não tem notificações ativas/aparelho inscrito. Sem permissão ou no silencioso, app de link não fura — nem o SOS fura.' },
      { key: 'email', label: '📧 E-mail automático', sent: !!emailAuto.sent,
        detail: emailAuto.sent ? 'Enviado para ' + (target.email || 'o e-mail dela') + '.'
          : (process.env.RESEND_API_KEY ? 'A conta de e-mail recusou/falhou agora — use o botão de e-mail abaixo.'
            : 'Aguardando sua conta gratuita de e-mail (Resend) ser configurada — use o botão de e-mail abaixo, um toque.') },
      { key: 'inbox', label: '✉️ Caixa de mensagens do app dela', sent: true,
        detail: 'Aviso guardado no app: ao abrir, ela vê a faixa vermelha piscando com a senha e botão copiar.' },
      { key: 'whatsapp', label: '💬 WhatsApp', sent: false,
        detail: relay.whatsappUrl ? 'Não dispara sozinho sem API oficial paga da Meta. Toque no botão verde abaixo: abre seu WhatsApp com a mensagem pronta.'
          : 'Sem número válido de WhatsApp no cadastro dela.' },
    ];
    if (push.sent || emailAuto.sent) {
      // Chegou por canal automático: resolve e o contador diminui na hora.
      resolvePasswordHelp(target, 'provisoria_automatica');
      await saveDb();
      return sendJson(res, 201, { ok: true, pushSent: push.sent, emailSent: emailAuto.sent, channels,
        provisional, relay, passwordPendencies: passwordPendencyList(),
        note: 'Um clique disparou: ' + channels.filter(c => c.sent).map(c => c.label).join(' + ') + ' para ' + first + '. Ela entra e o app obriga criar a senha nova na hora. Vale 48 horas. Se quiser, toque no WhatsApp abaixo também.' });
    }
    // Nenhum canal automático alcançou: a pendência CONTINUA aberta
    // (contador não cai à toa) até o Bruno repassar e confirmar.
    target.passwordHelp = { status: 'pending',
      requestedAt: (target.passwordHelp && target.passwordHelp.requestedAt) || Date.now(),
      reason: 'sem_push' };
    await saveDb();
    return sendJson(res, 201, { ok: true, pushSent: 0, emailSent: 0, channels,
      provisional, relay, passwordPendencies: passwordPendencyList(),
      note: 'Um clique disparou tudo que dá sozinho, mas o alerta não chegou no celular de ' + first + ' e o e-mail automático ainda não está ligado. Toque no WhatsApp ou no e-mail abaixo — a pendência só sai da lista quando você confirmar o repasse.' });
  }

  // Bruno repassou a provisória pelo WhatsApp/copiar e confirmou: resolve
  // a pendência e o contador diminui na hora (Bruno 2026-12-22).
  const mConfirmRelay = pathname.match(/^\/api\/manager\/people\/([^/]+)\/confirm-password-relay$/);
  if (method === 'POST' && mConfirmRelay) {
    const u = needRole(['manager']); if (!u) return;
    const target = findUserById(decodeURIComponent(mConfirmRelay[1]));
    if (!target || target.deletedAt || target.role === 'manager') return sendErr(res, 404, 'Pessoa não encontrada.');
    const channel = ['whatsapp', 'copiar', 'sms', 'ligacao', 'email'].includes(body && body.channel) ? body.channel : 'manual';
    resolvePasswordHelp(target, 'provisoria_repassada_' + channel);
    await saveDb();
    const list = passwordPendencyList();
    const first = String(target.name || 'a pessoa').trim().split(/\s+/)[0];
    return sendJson(res, 200, { ok: true, passwordPendencies: list, pendingCount: list.pendingCount,
      note: 'Repasse para ' + first + ' confirmado. ' + (list.pendingCount
        ? 'Restam ' + list.pendingCount + ' senha(s) pendente(s).'
        : 'Nenhuma senha pendente — o aviso parou de piscar.') });
  }
  if (method === 'GET' && pathname === '/api/manager/people') {
    const u = needRole(['manager']); if (!u) return;
    await saveDb();
    return sendJson(res, 200, db.users.filter(x => !x.deletedAt).map(x => {
      const out = sanitizeUser(x, true);
      if (x.role === 'pharmacy') { const ph = pharmacyOf(x); if (ph) out.pharmacy = pharmacyView(ph, u); }
      return out;
    }));
  }
  // Gestora adiciona cuidador(a) ou cliente manualmente (Bruno 2026-12-14):
  // para quem não consegue se cadastrar sozinho. Senha provisória definida
  // pela Gestora, que passa para a pessoa entrar e trocar depois.
  if (method === 'POST' && pathname === '/api/manager/people') {
    const u = needRole(['manager']); if (!u) return;
    const { role: rawRole, name, email, phone, cpf, password, experienceYears, backgroundCheck, backgroundCheckName, cnh, plate, city, vehicle, cnpj, pharmacyName, pharmacyAddress, responsible, ownDelivery, motoDelivery, vehicleTypes: rawVT, motoPlate, carPlate, rentalName, rentalAreas, companyName, companyType, companyAddress, workerProfession, workerProfessions: rawWorkerProfessions, workerPlaces: rawWorkerPlaces } = body || {};
    let role = rawRole;
    const professionalType = rawRole === 'cleaner' ? 'cleaner' : null;
    if (role === 'cleaner') role = 'caregiver';
    let vehicleTypes = Array.isArray(rawVT) ? [...new Set(rawVT.filter(v => ['moto','car'].includes(v)))] : [];
    if (role === 'courier') vehicleTypes = ['moto'];
    if (role === 'driver' && !vehicleTypes.length) vehicleTypes = ['car'];
    if (role === 'transport') { if (!vehicleTypes.length) return sendErr(res, 400, 'Selecione moto, carro ou os dois.'); role = vehicleTypes.includes('car') ? 'driver' : 'courier'; }
    if (!['family', 'caregiver', 'courier', 'driver', 'pharmacy', 'rental', 'company', 'worker'].includes(role)) return sendErr(res, 400, 'Escolha o tipo de cadastro.');
    if (!name || !String(name).trim()) return sendErr(res, 400, 'Informe o nome da pessoa.');
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return sendErr(res, 400, 'Informe um e-mail válido para a pessoa entrar no app.');
    if (!phone || !String(phone).trim()) return sendErr(res, 400, 'Informe o telefone da pessoa.');
    if (!password || String(password).length < 6) return sendErr(res, 400, 'Defina uma senha provisória com pelo menos 6 caracteres para passar para a pessoa.');
    if (findUserByEmail(cleanEmail)) return sendErr(res, 409, 'Esse e-mail já está cadastrado no CuidaGo. Confira se a pessoa já tem conta.');
    const parsedBackgroundCheck = ['caregiver','courier','driver'].includes(role) ? parseBackgroundCheck(backgroundCheck, backgroundCheckName) : null;
    if (backgroundCheck && ['caregiver','courier','driver'].includes(role) && !parsedBackgroundCheck) return sendErr(res, 400, 'Atestado inválido: envie foto legível ou PDF de até 10 MB.');
    let manualDocumentVerification = {};
    if (parsedBackgroundCheck) {
      const check = await validateRegistrationDocument('background', backgroundCheck, { name, cpf });
      if (!check.ok) return sendErr(res, check.status || 422, check.error, { field: 'backgroundCheck' });
      parsedBackgroundCheck.verification = check.meta;
      manualDocumentVerification.background = check.meta;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: nextId('u'), role, professionalType, name: String(name).trim(), email: cleanEmail,
      phone: String(phone).trim(), cpf: cpf ? String(cpf).trim() : '',
      passwordHash: hashPassword(String(password), salt), salt,
      mustChangePassword: true, provisionalSetAt: Date.now(), provisionalExpiresAt: Date.now() + 7 * 86400000,
      photo: null, termsAcceptedAt: Date.now(), termsVersion: TERMS_VERSION,
      termsHistory: [{ version: TERMS_VERSION, at: Date.now(), role, via: 'cadastro-manual-gestora' }],
      experienceYears: role === 'caregiver' && experienceYears !== '' && experienceYears != null ? Number(experienceYears) : null,
      certPhoto: null, cnhPhoto: null, identityVerification: role === 'pharmacy' ? { status:'store-logo', method:'loja-usa-logotipo' } : role === 'company' ? { status:'company-no-face', method:'cadastro-manual-gestora' } : { status:'pending-live-selfie', method:'cadastro-manual-gestora' }, documentVerification: manualDocumentVerification, backgroundCheck: parsedBackgroundCheck, lastLocation: null,
      // Entra automático; sem documento ainda fica marcado como pendente
      // de documento nas listas da Gestora (certificado/atestado faltando).
      certReview: role === 'caregiver' ? 'approved' : null,
      renewalDeadline: null, documents: [],
      prime: { active: false, trialEndsAt: null, method: null },
      online: false, createdAt: Date.now(),
      createdManuallyByManager: true,
      // Locador novo fica pendente da Gestora (Bruno 2026-12-23), mesmo
      // cadastrado na mão: aprova na aba Locações quando conferir.
      approvalStatus: ['rental', 'company'].includes(role) ? 'pending' : 'approved', disabledAt: null,
      rentalName: role === 'rental' ? String(rentalName || '').trim().slice(0, 160) || null : null,
      rentalAreas: role === 'rental' ? String(rentalAreas || '').trim().slice(0, 300) : null,
      cnh: ['courier','driver'].includes(role) ? String(cnh || '').slice(0, 40) : null,
      vehicleTypes: ['courier','driver'].includes(role) ? vehicleTypes : [],
      plates: ['courier','driver'].includes(role) ? { moto: vehicleTypes.includes('moto') ? String(motoPlate || plate || '').toUpperCase().slice(0,12) : null, car: vehicleTypes.includes('car') ? String(carPlate || plate || '').toUpperCase().slice(0,12) : null } : null,
      plate: ['courier','driver'].includes(role) ? String((vehicleTypes.includes('car') ? (carPlate || plate) : (motoPlate || plate)) || '').toUpperCase().slice(0, 12) : null,
      city: ['courier','driver','rental','worker'].includes(role) ? String(city || '').slice(0, 100) || null : null,
      vehicle: vehicleTypes.includes('car') ? String(vehicle || '').slice(0, 120) : null,
      motoPhoto: null,
      cnpj: ['pharmacy', 'company'].includes(role) ? String(cnpj || '').slice(0, 30) : null,
      companyName: role === 'company' ? String(companyName || name).trim().slice(0, 160) : null,
      companyType: role === 'company' ? (COMPANY_TYPES[companyType] ? companyType : 'outra') : null,
      companyAddress: role === 'company' ? (cleanAddress(companyAddress) || { street: 'Endereço a completar', number: '', neighborhood: '', city: city || 'Contagem', complement: '', lat: null, lng: null }) : null,
      responsible: role === 'company' ? String(responsible || name).slice(0, 160) : null,
      workerProfession: role === 'worker' ? (cleanWorkerProfessions(rawWorkerProfessions, workerProfession)[0] || 'outra') : null,
      workerProfessions: role === 'worker' ? (cleanWorkerProfessions(rawWorkerProfessions, workerProfession).length ? cleanWorkerProfessions(rawWorkerProfessions, workerProfession) : ['outra']) : [],
      workerPlaces: role === 'worker' ? cleanWorkerPlaces(rawWorkerPlaces) : [],
    };
    ensureUserExtras(user);
    db.users.push(user);
    if (role === 'pharmacy') {
      const addr = await ensureAddressGeo(cleanAddress(pharmacyAddress) || { street: 'Endereço a completar', city: city || 'Contagem' });
      const ph = { id: nextId('pharm'), ownerUserId: user.id, name: String(pharmacyName || name).trim().slice(0, 160),
        cnpj: String(cnpj || '').slice(0, 30), email: cleanEmail, phone: String(phone).trim(),
        responsible: String(responsible || name).slice(0, 160), address: addr, status: 'approved',
        ownDelivery: ownDelivery !== false, motoDelivery: motoDelivery !== false, createdAt: Date.now(), createdManuallyByManager: true };
      db.pharmacies.push(ph);
      user.pharmacyId = ph.id;
    }
    if (['caregiver','courier','driver','pharmacy','rental','worker'].includes(role)) await ensureCaregiverSubaccount(user);
    notifyManagerRegistration(user, 'manual');
    await saveDb();
    return sendJson(res, 201, sanitizeUser(user, true));
  }
  // Gestora edita / desativa / reativa pessoa ou empresa (Bruno 2026-12-14).
  const mVerif = pathname.match(/^\/api\/manager\/people\/([^/]+)\/verification$/);
  if (method === 'PATCH' && mVerif) {
    const mgr = needRole(['manager']); if (!mgr) return;
    const target = findUserById(decodeURIComponent(mVerif[1]));
    if (!target || target.deletedAt) return sendErr(res, 404, 'Cadastro não encontrado.');
    const status = String((body||{}).status||'');
    if (!['conferido','recusado','pendente_conferencia_gestora'].includes(status)) return sendErr(res, 400, 'Status de verificação inválido.');
    const v = ensureVerification(target);
    const note = String((body||{}).note||'').slice(0,500) || null;
    v.audit = [...(v.audit||[]), { at:Date.now(), by:mgr.id, byName:mgr.name||'Gestora', from:v.status, to:status, note }].slice(-30);
    v.status = status; v.reviewedBy = mgr.id; v.reviewedAt = Date.now(); v.note = note; v.updatedAt = Date.now(); v.docs = verificationDocsOf(target); v.revalidateAt = status==='conferido' ? Date.now()+365*86400000 : null; if(status==='pendente_conferencia_gestora') v.deadlineAt = Date.now()+30*86400000;
    await saveDb();
    return sendJson(res, 200, { ok:true, verification:v });
  }
  if ((method === 'PATCH' || method === 'PUT') && pathname.startsWith('/api/manager/people/')) {
    const u = needRole(['manager']); if (!u) return;
    const target = findUserById(pathname.split('/').pop());
    if (!target || target.deletedAt) return sendErr(res, 404, 'Pessoa não encontrada.');
    if (target.role === 'manager') return sendErr(res, 403, 'A conta da Gestora não é editada por aqui.');
    const b = body || {};
    if (b.name != null && String(b.name).trim()) target.name = String(b.name).trim().slice(0, 160);
    if (b.phone != null) target.phone = String(b.phone).trim().slice(0, 40);
    if (b.cpf != null) target.cpf = String(b.cpf).trim().slice(0, 30);
    if (b.email != null && String(b.email).trim()) {
      const cleanEmail = String(b.email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return sendErr(res, 400, 'Informe um e-mail válido.');
      const other = findUserByEmail(cleanEmail);
      if (other && other.id !== target.id) return sendErr(res, 409, 'Esse e-mail já está cadastrado em outra conta.');
      target.email = cleanEmail;
    }
    if (b.password) {
      if (String(b.password).length < 6) return sendErr(res, 400, 'Senha provisória com pelo menos 6 caracteres.');
      setProvisionalPassword(target, b.password, 48 * 3600000);
      db.sessions = db.sessions.filter(x => x.userId !== target.id);
      notifyPersonInbox(target, '🔑 Senha provisória definida',
        'A Prepara Téc definiu uma senha provisória para você entrar no CuidaGo. Entre com ela e crie sua senha nova na hora — o app vai pedir. A provisória vale 48 horas. Se você não sabe qual é, toque em "Esqueci minha senha" na tela de entrada e receba um código no seu celular.',
        'password_provisional_notice');
      sendPushToUsers([target.id], {
        title: '🔑 Senha provisória do CuidaGo',
        body: 'A Prepara Téc definiu uma senha provisória para você. Entre com ela e crie sua senha nova na hora. Vale 48 horas.',
        tag: 'provisoria-' + target.id, url: '/?senha=' + encodeURIComponent(String(b.password)) + '&email=' + encodeURIComponent(target.email || ''), kind: 'password_provisional', requireInteraction: true,
      }, { urgency: 'high', ttl: 172800 });
    }
    if (['courier','driver'].includes(target.role)) {
      if (b.cnh != null) target.cnh = String(b.cnh).slice(0, 40);
      if (b.plate != null) target.plate = String(b.plate).toUpperCase().slice(0, 12);
      if (b.city != null) target.city = String(b.city).slice(0, 100);
      if (b.vehicle != null) target.vehicle = String(b.vehicle).slice(0, 120);
    }
    if (target.role === 'caregiver' && b.experienceYears != null && b.experienceYears !== '') target.experienceYears = Number(b.experienceYears);
    if (target.role === 'company') {
      if (b.companyName != null && String(b.companyName).trim()) target.companyName = String(b.companyName).trim().slice(0, 160);
      if (b.companyType != null && COMPANY_TYPES[b.companyType]) target.companyType = b.companyType;
      if (b.cnpj != null) { if (b.cnpj && !validCnpj(b.cnpj)) return sendErr(res, 400, 'CNPJ inválido. Confira o número do CNPJ da empresa.'); target.cnpj = String(b.cnpj).slice(0, 30); }
      if (b.responsible != null) target.responsible = String(b.responsible).slice(0, 160);
      if (b.companyAddress) { const addr = cleanAddress(b.companyAddress); if (!addr) return sendErr(res, 400, 'Endereço da empresa: informe rua e cidade.'); target.companyAddress = addr; }
    }
    if (target.role === 'worker') {
      if (b.workerProfessions != null) { const profs = cleanWorkerProfessions(b.workerProfessions, b.workerProfession); if (!profs.length) return sendErr(res, 400, 'Marque pelo menos uma profissão do trabalhador.'); target.workerProfessions = profs; target.workerProfession = profs[0]; }
      else if (b.workerProfession != null && MISSION_PROFESSIONS[b.workerProfession]) { target.workerProfession = b.workerProfession; target.workerProfessions = [b.workerProfession]; }
      if (b.workerPlaces != null) target.workerPlaces = cleanWorkerPlaces(b.workerPlaces);
      if (b.city != null) target.city = String(b.city).slice(0, 100);
    }
    if (b.disabled != null) {
      target.disabledAt = b.disabled ? Date.now() : null;
      if (b.disabled) {
        target.online = false;
        db.sessions = db.sessions.filter(x => x.userId !== target.id);
        db.pushSubs = (db.pushSubs || []).filter(x => x.userId !== target.id);
      }
      if (['courier','driver','pharmacy','rental','company','worker'].includes(target.role)) {
        target.approvalStatus = b.disabled ? 'disabled' : 'approved';
      }
    }
    if (target.role === 'pharmacy') {
      const ph = pharmacyOf(target);
      if (ph) {
        if (b.pharmacyName != null && String(b.pharmacyName).trim()) ph.name = String(b.pharmacyName).trim().slice(0, 160);
        if (b.cnpj != null) { ph.cnpj = String(b.cnpj).slice(0, 30); target.cnpj = ph.cnpj; }
        if (b.responsible != null) ph.responsible = String(b.responsible).slice(0, 160);
        if (b.phone != null) ph.phone = target.phone;
        if (b.email != null) ph.email = target.email;
        if (b.ownDelivery != null) ph.ownDelivery = !!b.ownDelivery;
        if (b.motoDelivery != null) ph.motoDelivery = !!b.motoDelivery;
        if (b.pharmacyAddress) {
          const addr = await ensureAddressGeo(cleanAddress(b.pharmacyAddress));
          if (addr) ph.address = addr;
        }
        if (b.disabled != null) ph.status = b.disabled ? 'disabled' : 'approved';
        if (b.approvalStatus != null) ph.status = b.approvalStatus;
      }
    }
    if (b.approvalStatus != null && ['approved','pending','rejected'].includes(b.approvalStatus)) {
      target.approvalStatus = b.approvalStatus;
      if (b.approvalStatus === 'rejected') {
        target.online = false;
        db.sessions = db.sessions.filter(x => x.userId !== target.id);
        if (target.role === 'caregiver') target.certReview = 'blocked';
        if (target.role === 'pharmacy') { const ph = pharmacyOf(target); if (ph) ph.status = 'rejected'; }
      }
      if (b.approvalStatus === 'approved') {
        target.disabledAt = null;
        if (target.role === 'caregiver' && target.certReview === 'blocked') target.certReview = 'approved';
        if (target.role === 'pharmacy') { const ph = pharmacyOf(target); if (ph) ph.status = 'approved'; }
      }
    }
    target.updatedAt = Date.now();
    await saveDb();
    return sendJson(res, 200, sanitizeUser(target, true));
  }
  // Gestora exclui cuidador(a) ou cliente. Exclusão lógica: login e listas
  // somem, mas pedidos/financeiro históricos ficam guardados.
  if (method === 'DELETE' && pathname.startsWith('/api/manager/people/')) {
    const u = needRole(['manager']); if (!u) return;
    const userId = pathname.split('/').pop();
    const target = findUserById(userId);
    if (!target || target.deletedAt) return sendErr(res, 404, 'Pessoa não encontrada.');
    if (target.role === 'manager' || target.id === u.id) return sendErr(res, 403, 'A conta da Gestora não pode ser excluída por aqui.');
    const openStatuses = target.role === 'caregiver'
      ? ['accepted', 'arrived', 'in_progress']
      : ['awaiting_payment', 'pending', 'no_caregiver', 'accepted', 'arrived', 'in_progress'];
    const open = db.orders.find(o => openStatuses.includes(o.status)
      && (target.role === 'caregiver' ? o.caregiverId === target.id : o.familyId === target.id));
    const openDelivery = (db.deliveryOrders || []).find(o => ['paid_waiting_pharmacy','waiting_courier','courier_accepted','collected','out_for_delivery'].includes(o.status)
      && (o.courierId === target.id || o.familyId === target.id
        || (target.role === 'pharmacy' && pharmacyOf(target) && pharmacyOf(target).id === o.pharmacyId)));
    if (openDelivery) return sendErr(res, 409, 'Não dá para excluir agora: há entrega em andamento. Exclua depois que terminar.');
    if (open) {
      return sendErr(res, 409, target.role === 'caregiver'
        ? 'Não dá para excluir agora: esta pessoa está em um plantão ativo. Exclua depois que o plantão terminar.'
        : 'Não dá para excluir agora: este cliente tem um pedido/plantão em aberto. Exclua depois que terminar ou for cancelado.');
    }
    target.deletedAt = Date.now();
    target.online = false;
    if (target.role === 'pharmacy') { const ph = pharmacyOf(target); if (ph) { ph.deletedAt = Date.now(); ph.status = 'deleted'; } }
    target.lastLocation = null;
    target.deletedEmail = target.email;
    target.email = 'excluido+' + target.id + '@cuidago.local';
    db.sessions = db.sessions.filter(x => x.userId !== target.id);
    db.pushSubs = (db.pushSubs || []).filter(x => x.userId !== target.id);
    await saveDb();
    return sendJson(res, 200, { ok: true, id: target.id, name: target.name, role: target.role });
  }
  // Gestora troca o próprio e-mail de login (ex.: corrigir @vmail.com),
  // confirmando com a senha atual. Não altera sem ela confirmar.
  if (method === 'POST' && pathname === '/api/manager/change-email') {
    const u = needRole(['manager']); if (!u) return;
    const cleanEmail = String((body && body.newEmail) || '').trim().toLowerCase();
    const currentPassword = body && body.currentPassword;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return sendErr(res, 400, 'Informe o novo e-mail completo e válido.');
    if (!currentPassword || !verifyPassword(String(currentPassword), u.salt, u.passwordHash)) {
      return sendErr(res, 401, 'Senha atual incorreta. O e-mail não foi alterado.');
    }
    const other = findUserByEmail(cleanEmail);
    if (other && other.id !== u.id) return sendErr(res, 409, 'Esse e-mail já está cadastrado em outra conta do CuidaGo.');
    u.email = cleanEmail;
    await saveDb();
    return sendJson(res, 200, { ok: true, user: sanitizeUser(u), managerEmailHint: maskEmailHint(u.email) });
  }
  if (method === 'POST' && pathname.startsWith('/api/manager/cert-review/')) {
    const u = needRole(['manager']); if (!u) return;
    const userId = pathname.split('/').pop();
    const target = findUserById(userId);
    if (!target || target.role !== 'caregiver') return sendErr(res, 404, 'cuidador(a) não encontrado(a)');
    const decision = body && body.decision;
    if (decision === 'ok') {
      target.certReview = 'approved';
      target.renewalDeadline = null;
    } else if (decision === 'renewal') {
      target.certReview = 'renewal';
      target.renewalDeadline = Date.now() + 30 * 86400000;
      const alert = { id: nextId('al'), title: 'Renove seu certificado', message: 'Seu certificado precisa ser renovado em até 30 dias. Envie a foto do novo certificado na aba Conta.', target: 'person', recipientIds: [target.id], recipientCount: 1, createdAt: Date.now() };
      db.alerts.push(alert);
      db.messages.push({ id: nextId('m'), orderId: null, toUserId: target.id, fromUserId: u.id, fromRole: 'manager', text: alert.message, kind: 'system', createdAt: Date.now() });
    } else return sendErr(res, 400, 'decisão inválida (ok ou renewal)');
    await saveDb();
    return sendJson(res, 200, sanitizeUser(target, true));
  }
  if (method === 'GET' && pathname === '/api/manager/all-orders') {
    const u = needRole(['manager']); if (!u) return;
    await refreshLatePayments(db.orders);
    let changed = expireOrders();
    if (expireDeliveryOrders()) changed = true;
    if (expireShopOrders()) changed = true;
    if (changed) await saveDb();
    return sendJson(res, 200, managerAllOrdersData());
  }
  if (method === 'GET' && pathname === '/api/manager/orders') {
    const u = needRole(['manager']); if (!u) return;
    await refreshLatePayments(db.orders);
    if (expireOrders()) await saveDb();
    return sendJson(res, 200, db.orders.map(o => orderView(o, u)).sort((a, b) => b.createdAt - a.createdAt));
  }
  // Gestora cancela plantão (cliente ou cuidador), com motivo obrigatório.
  if (method === 'POST' && pathname.startsWith('/api/manager/orders/') && pathname.endsWith('/cancel')) {
    const u = needRole(['manager']); if (!u) return;
    const order = db.orders.find(o => o.id === pathname.split('/')[4]);
    if (!order) return sendErr(res, 404, 'plantão não encontrado');
    const reason = String((body && body.reason) || '').trim();
    if (reason.length < 3) return sendErr(res, 400, 'Informe o motivo do cancelamento.');
    const choice = body && body.choice === 'credit' ? 'credit' : 'refund';
    const keepFee = !!(body && body.keepFee);
    const scope = body && body.scope === 'series' ? 'series' : 'occurrence';
    if (!MANAGER_CANCELLABLE.includes(order.status)) {
      return sendErr(res, 409, 'Este plantão já foi encerrado e não pode mais ser cancelado.');
    }
    if (order.status === 'in_progress' && !(body && body.elderNotAlone === true)) {
      return sendErr(res, 400, 'Confirme que o(a) idoso(a) não vai ficar sozinho(a) ao cancelar durante o plantão.', { needsElderConfirm: true, cancelPreview: managerCancelPreview(order, keepFee) });
    }
    try {
      const preview = await executeManagerCancel(order, u, { reason, choice, keepFee, scope });
      let seriesCancelled = 0;
      if (scope === 'series' && order.recurrenceId) {
        const rec = (db.recurrences || []).find(r => r.id === order.recurrenceId);
        if (rec) { rec.active = false; rec.cancelledAt = Date.now(); rec.cancelledByManager = u.id; }
        for (const other of db.orders.filter(o => o.recurrenceId === order.recurrenceId
            && o.id !== order.id && MANAGER_CANCELLABLE.includes(o.status) && o.status !== 'in_progress')) {
          await executeManagerCancel(other, u, { reason: reason + ' (série recorrente cancelada)', choice, keepFee: false, scope: 'series' });
          seriesCancelled++;
        }
      }
      await saveDb();
      return sendJson(res, 200, { order: orderView(order, u), cancelPreview: preview, seriesCancelled,
        note: 'Plantão cancelado pela Gestora. Família e cuidador foram avisados.' + (seriesCancelled ? ' Mais ' + seriesCancelled + ' plantão(ões) da série foram cancelados.' : '') });
    } catch (e) {
      return sendErr(res, 502, 'Não foi possível concluir o cancelamento: ' + e.message + ' Nada foi apagado; tente de novo ou escolha crédito no app.');
    }
  }

  return sendErr(res, 404, 'rota não encontrada');
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------
// db is loaded in initDb() below, before listen().

const server = http.createServer(async (req, res) => {
  // CORS: o APK Android (WebView Capacitor, https://localhost) chama esta API
  // de outra origem; sem estes cabeçalhos o navegador bloqueia as chamadas.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (String(req.url||'').startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  if (String(req.headers['x-forwarded-proto'] || '').includes('https')) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    if (pathname.startsWith('/api/')) {
      let body = {};
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
        const smallRoute = /^\/api\/(auth\/(login|forgot|reset)|manager\/login|webhooks\/asaas|identity\/capture-session|shares\/claim)$/.test(pathname);
        try { body = await readBody(req, smallRoute ? 64 * 1024 : 30 * 1024 * 1024); }
        catch (e) { return sendErr(res, 400, e.message === 'invalid JSON' ? 'JSON inválido' : e.message); }
      }
      await handleApi(req, res, pathname, body);
    } else {
      serveStatic(req, res, pathname, url.search);
    }
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendErr(res, 500, 'erro interno');
  }
});

initDb()
  .then((where) => {
    ensureVapid();
    ensureAutomaticAnticipation(true).then(cfg => { ensureAsaasWebhookEvents(true).catch(() => {});
      if (cfg) console.log('Antecipacao automatica Asaas:', cfg.enabled ? 'LIGADA' : 'nao ligou: ' + cfg.error);
    }).catch(() => {});
    setInterval(() => { try { let ch=false; if (processOrderAutomations()) ch=true; if (processMissionReminders()) ch=true; if(ch) saveDb(); } catch(e){} materializeRecurrences().catch(() => {}); }, 30000);
    materializeRecurrences().catch(() => {});
    server.listen(PORT, () => {
      console.log(`CuidaGo server rodando em http://localhost:${PORT} (dados: ${where})`);
    });
  })
  .catch((e) => {
    // With DATABASE_URL set, never fall back to an empty seed: that would
    // look like every account vanished. Fail loudly so the host restarts us.
    console.error('Falha ao carregar o banco de dados:', e && e.message);
    process.exit(1);
  });
