/* CuidaGo — vanilla JS SPA. All API calls same-origin /api/... with Bearer token in localStorage 'cuidago_token'. */
'use strict';
// Funções e locais das Missões 5x2 (Bruno 2026-12-31): o profissional se
// identifica pela função e pelos locais onde quer trabalhar.
const WORKER_PROFESSIONS = [['empacotador','📦 Empacotador(a)'],['caixa','🧾 Caixa'],['repositor','🛒 Repositor(a)'],['faxina','🧹 Faxina / limpeza'],['estoquista','🏷️ Estoquista'],['atendente','🙋 Atendente / balconista'],['garcom','🍽️ Garçom / garçonete'],['auxiliar_cozinha','👨‍🍳 Auxiliar de cozinha'],['chapeiro','🍔 Chapeiro(a)'],['padeiro','🥖 Padeiro(a) / confeiteiro(a)'],['acougueiro','🥩 Açougueiro(a)'],['frentista','⛽ Frentista'],['balconista_farmacia','💊 Balconista de farmácia'],['camareira','🛏️ Camareira / arrumadeira'],['recepcionista','🛎️ Recepcionista'],['vendedor','🛍️ Vendedor(a) de loja'],['porteiro','🚪 Porteiro / vigia'],['auxiliar_servicos_gerais','🧽 Auxiliar de serviços gerais'],['outra','🧺 Outra função']];
const WORKER_PLACES = [['supermercado_atacarejo','🛒 Supermercados e atacarejos'],['padaria','🥖 Padarias'],['restaurante_bar','🍽️ Restaurantes e bares'],['farmacia','💊 Farmácias'],['hotel_motel','🏨 Hotéis e motéis'],['posto_combustivel','⛽ Postos de combustíveis'],['lanchonete_hamburgueria','🍔 Lanchonetes e hamburguerias'],['acougue','🥩 Açougues'],['loja_shopping','🛍️ Lojas de shopping'],['empresa_limpeza','🧹 Empresas de limpeza'],['outro_local','🏢 Outro local']];
const workerProfessionLabel = v => (Object.fromEntries(WORKER_PROFESSIONS)[v] || v || '—');
const workerProfessionsOf = u => (u && Array.isArray(u.workerProfessions) && u.workerProfessions.length) ? u.workerProfessions : (u && u.workerProfession ? [u.workerProfession] : []);
const workerProfessionsLabel = u => { const a=workerProfessionsOf(u); return a.length ? a.map(workerProfessionLabel).join(' · ') : '—'; };
const workerPlacesLabel = arr => (Array.isArray(arr)&&arr.length) ? arr.map(v=>Object.fromEntries(WORKER_PLACES)[v]||v).join(' · ') : '—';

const A = {
  token: localStorage.getItem('cuidago_token') || null,
  user: null,
  screen: 'role',       // role | auth | app | order | chat
  authRole: 'family',   // family | caregiver | manager
  authMode: 'login',    // login | register | forgot
  tab: 'home',
  settings: null,
  ads: [],
  orders: [],
  mine: [],
  messages: [],
  inbox: [],
  wallet: null,
  prime: null,
  certInfo: null,
  manager: { people: [], finances: null, ads: [], alerts: [], broadcastCounts: {}, messagePeople: [], orders: [], allOrders: null, monitoring: null, dashboard: null, notifications: [], leads: [], leadCounts: {}, passwordPendencies: null, buscador: null, rentals: null, mega: null, distribui: null, missions: null },
  missionsData: null, missionMethod: 'pix', mgrMissionFilter: 'all',
  buscadorFilter: 'all', buscadorEditSubId: '', buscadorEditPkgId: '', buscadorSearch: '',
  megaSearch: '', megaTimeFilter: 'all', megaStatusFilter: 'all',
  mgrOrderCat: 'all', mgrOrderStatus: 'all', openManagerOrderId: '',
  leadSearch:'', leadCity:'all', leadStatus:'all', leadNeed:'qualquer', leadContact:'qualquer', leadKeyword:'', leadResults:null, leadSearching:false, leadSearchSummary:'', leadCitiesSel:['all'], leadNeedsSel:['all'], leadContactsSel:['all'], leadTypesSel:['all'],
  peopleSearch: '', peopleRoleFilter: 'all', peopleStatusFilter: 'all', highlightPersonId: '', managerNotificationSeenIds: null, openManagerNotificationId: '',
  messageTarget: 'person', messagePersonSearch: '', messagePersonId: '', messagePersonName: '', messageTitle: '', messageBody: '', messageImage: '', unreadMessages: 0, orderMsgDraft: '',
  extras: null, demand: null, shop: null, delivery: null, rentals: null, rentalSelectItem: '', rentalChats: {}, pharmCart: {}, pharmId: '', pharmFulfillment: 'moto', deliveryMethod: 'pix', rideQuote: {}, nearby: null, nearbyBusy: false, tipAmount: 20, tipMethod: 'pix',
  shopCart: {}, shopFulfillment: 'pickup', shopMethod: 'pix', shopFields: {}, shopDeliveryVehicle: 'loja', shopQuoteFee: null, errandVehicle: 'moto', errandPackage: 'pequeno',
  monitorFilter: 'all', monitorSearch: '', monitorSelectedId: null, monitorMap: null, monitorMarkers: {}, monitorMapView: null, monitorSignature: '',
  lastPresenceAt: 0, geoPermission: 'unknown', geoPermissionChecked: false,
  cancelShiftId: null, cancelShiftFields: {},
  locationWarning: '', lastLocationSentAt: 0,
  orderForm: { service: 'caregiver', cleaningSize: 'small', cleaningArrival: '08:00', place: 'home', duration: 12, shift: 'day', h24Mode: 'proportional', date: '', level: null, paymentMethod: 'pix', arrival: '', preferredCaregiverId: '', caregiverSexPreference: 'any', voucherId: '', recurrence: false, weekdays: [], saveAddress: true },
  orderFields: {}, hospitalResults: [], addrSuggestions: [], hospitalGeo: null, hospitalNote: '', addressConfirmed: '', addressNote: '', confirmedGeo: null, confirmingAddress: false, submittingOrder: false, cardDrafts: {},
  sosAlerts: [], sosTimer: null, primeEntries: [], primeTool: null,
  currentOrder: null,
  currentChat: null,
  primeTab: 'tools',
  primeLib: [], primeChecklist: [],
  err: '', msg: '',
  audioUnlocked: false,
  audioCtx: null,
  alertTimer: null,
  alertedOrderIds: new Set(),
  pollTimer: null,
  tickTimer: null,
  lastGps: null,
  gpsDist: null,
  managerSetupNeeded: false,
  managerRecoveryConfigured: null, // null = ainda conferindo; true/false vem de /manager/status
  managerEmailHint: '', // dica mascarada (ex.: p***@gmail.com) de /manager/status
  managerEmail: '',
  payStatus: null, lastSavedCardRefreshAt: 0, shareResult: null, pendingShareCode: '', // {pagamentoReal, pagamentoProvedor, pagamentoAmbiente} de /manager/status
  earlyEnd: { orderId: null, open: false, reason: '', notAlone: false },
  pushState: 'unknown', // unknown|unsupported|default|granted|denied|subscribed
  adIndex: 0, adTimer: null, highlightProductId: '', highlightShopOrderId: '',
  pendingDeepLink: '', managerAdsConfig: null,
  voiceHelpOpen: false, voiceHelpAnswer: '', voiceHelpQuestion: '', voiceListening: false,
  alertedMedicationIds: new Set(),
  installFromQr:false, installHelpOpen:false, installDismissed:false, installDone:false,
  registrationSelfie:null, accountSelfie:null, liveSelfieStreams:{}, liveSelfieSessions:{},
  visitTotal: null, visitToday: null, // contador real de visitas (Bruno 2026-12-22)
};

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BRL = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
// Crédito salvo no app (cancelamento etc.): mostra total, abatimento e
// restante que vai para Pix/cartão. Ex.: R$ 200 - R$ 4 = R$ 196.
function appCreditBalance(){ return Math.max(0, Number((A.wallet||{}).creditBalance)||0); }
function creditBreakdown(total, applied){
  const t=Math.max(0,Math.round(Number(total||0)*100)/100);
  const c=applied!=null?Math.max(0,Math.min(t,Number(applied)||0)):Math.min(t,appCreditBalance());
  return { total:t, credit:Math.round(c*100)/100, charge:Math.round((t-c)*100)/100 };
}
function creditSummaryHtml(total, applied, label){
  const b=creditBreakdown(total, applied);
  if(!(b.credit>0)) return '';
  return `<div class="cert-banner ok" style="border:2px solid #1a9e54">
    <div class="kv"><span>${esc(label||'Total')}</span><b>${BRL(b.total)}</b></div>
    <div class="kv"><span>💰 Seu crédito salvo no app</span><b>− ${BRL(b.credit)}</b></div>
    <div class="kv"><span><b>Você paga no Pix/cartão</b></span><b>${BRL(b.charge)}</b></div>
    <p class="small" style="margin:6px 0 0">Fique tranquilo: o crédito já foi abatido automaticamente, sem você precisar fazer nada.</p></div>`;
}
function creditNoteHtml(total){
  const b=creditBreakdown(total==null?appCreditBalance():total);
  if(!(b.credit>0)) return '';
  return `<div class="cert-banner ok">💰 Você tem <b>${BRL(appCreditBalance())} de crédito salvo no app</b>. Ele abate automaticamente deste pagamento${total!=null?`: <b>${BRL(b.total)} − ${BRL(b.credit)} = ${BRL(b.charge)}</b> no Pix/cartão`:''}.</div>`;
}
const dt = iso => { if (!iso) return '—'; const d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'}); };
const hm = iso => { if (!iso) return '—'; return new Date(iso).toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'}); };
function fmtLeft(ms){ if (ms == null) return '—'; if (ms <= 0) return '00:00:00'; const s = Math.floor(ms/1000); const h = String(Math.floor(s/3600)).padStart(2,'0'), m = String(Math.floor(s%3600/60)).padStart(2,'0'), ss = String(s%60).padStart(2,'0'); return h+':'+m+':'+ss; }
function haversineKm(a, b, c, d){ const R=6371, r=x=>x*Math.PI/180; const dLa=r(c-a), dLo=r(d-b); const x=Math.sin(dLa/2)**2 + Math.cos(r(a))*Math.cos(r(c))*Math.sin(dLo/2)**2; return 2*R*Math.asin(Math.sqrt(x)); }
function fileToDataURL(file,maxSize,quality){
  // Comprime a foto no aparelho (celular gera foto de vários MB; duas fotos
  // no cadastro estouravam o limite de envio e a conexão caía).
  return new Promise((resolve) => {
    const fallback = () => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => resolve(''); r.readAsDataURL(file); };
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const max = maxSize || 1280;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/jpeg', quality || 0.82));
        } catch (e) { URL.revokeObjectURL(url); fallback(); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); fallback(); };
      img.src = url;
    } catch (e) { fallback(); }
  });
}
function readFileDataURL(file){
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Não foi possível ler o arquivo escolhido. Tente de novo.'));
    r.readAsDataURL(file);
  });
}
async function documentFileToDataURL(file,label){
  const docLabel = label || 'atestado de bons antecedentes';
  if (!file || !file.size) throw new Error('Escolha o arquivo do ' + docLabel + '.');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  if (isPdf) {
    if (file.size > 10 * 1024 * 1024) throw new Error('O PDF do ' + docLabel + ' é muito grande. Envie um PDF de até 10 MB ou uma foto legível.');
    return readFileDataURL(file);
  }
  if ((file.type || '').startsWith('image/')) return fileToDataURL(file, 2200, 0.9);
  throw new Error('Envie o ' + docLabel + ' em foto legível ou PDF.');
}
function liveSelfieHtml(context,title){
  const saved = context==='account' ? A.accountSelfie : A.registrationSelfie;
  return `<div class="live-selfie" id="live-selfie-${context}">
    <label>${esc(title||'Foto do rosto ao vivo')} <span class="pill red">obrigatória</span></label>
    <p class="small muted">📸 Tire agora pela câmera do app. <b>Não aceita foto da galeria.</b> Fique de frente, com boa luz e o rosto inteiro dentro da moldura.</p>
    <div class="live-selfie-frame">
      <video id="live-video-${context}" autoplay playsinline muted class="hidden"></video>
      <img id="live-preview-${context}" class="${saved?'':'hidden'}" ${saved?`src="${esc(saved.dataUrl)}"`:''} alt="Foto do rosto tirada agora">
      <div id="live-empty-${context}" class="${saved?'hidden':''}">👤<br><span>Abra a câmera e tire sua foto agora</span></div>
      <div class="live-selfie-oval"></div>
    </div>
    <p class="small" id="live-status-${context}">${saved?'✅ Foto tirada ao vivo. Se não ficou boa, tire outra.':'A câmera ainda não foi aberta.'}</p>
    <div class="row" style="flex-wrap:wrap">
      <button type="button" class="btn btn-blue btn-sm" onclick="A.startLiveSelfie('${context}')">📷 Abrir câmera</button>
      <button type="button" class="btn btn-green btn-sm hidden" id="live-capture-${context}" onclick="A.captureLiveSelfie('${context}')">Tirar foto agora</button>
      <button type="button" class="btn btn-ghost btn-sm ${saved?'':'hidden'}" id="live-redo-${context}" onclick="A.startLiveSelfie('${context}')">Tirar outra</button>
    </div>
  </div>`;
}
function stopLiveSelfie(context){
  const stream=A.liveSelfieStreams[context];
  if(stream){ stream.getTracks().forEach(t=>t.stop()); delete A.liveSelfieStreams[context]; }
}
A.startLiveSelfie = async function(context){
  const status=document.getElementById('live-status-'+context);
  const setStatus=(txt)=>{ if(status) status.textContent=txt; };
  try{
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Este aparelho/navegador não abriu a câmera. Abra o CuidaGo no Chrome/Safari atualizado e permita a câmera.');
    setStatus('Abrindo a câmera… permita o uso da câmera quando o celular perguntar.');
    const session=await api('POST','/identity/capture-session',{});
    A.liveSelfieSessions[context]=session;
    stopLiveSelfie(context);
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:1200}},audio:false});
    A.liveSelfieStreams[context]=stream;
    const video=document.getElementById('live-video-'+context);
    const preview=document.getElementById('live-preview-'+context);
    const empty=document.getElementById('live-empty-'+context);
    const capture=document.getElementById('live-capture-'+context);
    if(!video) throw new Error('Tela da câmera não encontrada. Recarregue e tente de novo.');
    video.srcObject=stream; video.classList.remove('hidden');
    if(preview) preview.classList.add('hidden');
    if(empty) empty.classList.add('hidden');
    if(capture) capture.classList.remove('hidden');
    await video.play().catch(()=>{});
    setStatus('Olhe para a câmera, rosto inteiro na moldura, e toque em “Tirar foto agora”.');
  }catch(e){ setStatus('⚠️ '+(e.message||'Não foi possível abrir a câmera. Permita a câmera e tente de novo.')); }
};
A.captureLiveSelfie = async function(context){
  const video=document.getElementById('live-video-'+context);
  const status=document.getElementById('live-status-'+context);
  const setStatus=(txt)=>{ if(status) status.textContent=txt; };
  try{
    if(!video || !video.videoWidth) throw new Error('Abra a câmera primeiro.');
    let faceDetected=null;
    if('FaceDetector' in window){
      try{
        const detector=new window.FaceDetector({fastMode:true,maxDetectedFaces:3});
        const faces=await detector.detect(video);
        faceDetected=faces.length===1 && faces[0].boundingBox.width>=video.videoWidth*0.16;
        if(!faceDetected) throw new Error('Não reconheci um rosto só, de frente e perto. Centralize seu rosto na moldura e tire de novo.');
      }catch(e){ if(/Não reconheci/.test(e.message)) throw e; faceDetected=null; }
    }
    const targetW=720,targetH=900,srcRatio=video.videoWidth/video.videoHeight,targetRatio=targetW/targetH;
    let sw=video.videoWidth,sh=video.videoHeight,sx=0,sy=0;
    if(srcRatio>targetRatio){ sw=Math.round(sh*targetRatio); sx=Math.round((video.videoWidth-sw)/2); }
    else { sh=Math.round(sw/targetRatio); sy=Math.round((video.videoHeight-sh)/2); }
    const canvas=document.createElement('canvas'); canvas.width=targetW; canvas.height=targetH;
    const ctx=canvas.getContext('2d'); ctx.translate(targetW,0); ctx.scale(-1,1);
    ctx.drawImage(video,sx,sy,sw,sh,0,0,targetW,targetH);
    const dataUrl=canvas.toDataURL('image/jpeg',0.88);
    const session=A.liveSelfieSessions[context]||{};
    const saved={dataUrl,identityCapture:{nonce:session.nonce,capturedAt:Date.now(),faceDetected}};
    if(context==='account') A.accountSelfie=saved; else A.registrationSelfie=saved;
    stopLiveSelfie(context);
    const preview=document.getElementById('live-preview-'+context);
    const capture=document.getElementById('live-capture-'+context);
    const redo=document.getElementById('live-redo-'+context);
    video.classList.add('hidden');
    if(preview){ preview.src=dataUrl; preview.classList.remove('hidden'); }
    if(capture) capture.classList.add('hidden');
    if(redo) redo.classList.remove('hidden');
    setStatus('✅ Foto tirada ao vivo agora. Confira se é você, de frente e nítida.');
  }catch(e){ setStatus('⚠️ '+(e.message||'Não consegui tirar a foto. Tente de novo.')); }
};
function openDataUrlFile(dataUrl, name){
  try {
    const m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error('arquivo inválido');
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: m[1] }));
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    a.download = name || 'atestado-bons-antecedentes';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { A.err = 'Não foi possível abrir o atestado neste aparelho.'; render(); }
}
function backgroundCheckPreviewHtml(bg, openCall){
  if (!bg || !bg.dataUrl) return '<p class="muted"><b>Sem atestado de bons antecedentes enviado.</b></p>';
  const isImage = String(bg.mime || bg.dataUrl).startsWith('image/') || String(bg.dataUrl).startsWith('data:image/');
  return `${isImage ? `<img class="preview" src="${esc(bg.dataUrl)}" alt="Atestado de bons antecedentes">` : ''}
  <div class="kv"><span>Arquivo</span><b>${esc(bg.name || (isImage ? 'foto do atestado' : 'atestado.pdf'))}</b></div>
  ${bg.uploadedAt ? `<div class="kv"><span>Enviado em</span><b>${dt(bg.uploadedAt)}</b></div>` : ''}
  <button type="button" class="btn btn-ghost btn-sm" onclick="${openCall}">Abrir atestado</button>`;
}
function prepaidNote(){ return '<div class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">💳 <b>Pague antes por Pix ou cartão:</b> o valor/estimativa mostrado é pago antes e o serviço só libera depois da confirmação. <b>Não existe pagar depois, na hora ou no fim.</b></div>'; }
function moneyNote(){
  const ps = A.payStatus;
  if (!ps) return ''; // status ainda nao conferido: nao afirma nada
  if (ps.pagamentoReal) {
    const amb = ps.pagamentoAmbiente === 'producao' ? 'produção' : (ps.pagamentoAmbiente || '');
    const prov = ps.pagamentoProvedor ? ps.pagamentoProvedor.charAt(0).toUpperCase() + ps.pagamentoProvedor.slice(1) : 'Asaas';
    return '<div class="money-note ok">✅ Pagamento real ativo — ' + esc(prov) + (amb ? ' ' + esc(amb) : '') + '. Cobranças, estornos e repasses são de verdade.</div>';
  }
  return '<div class="money-note">Atenção: a movimentação de dinheiro real ainda não está ativa — os valores aparecem apenas na carteira dentro do app.</div>';
}
/* Forma de pagamento SEM MIMIMI (Bruno 2026-12-14): todo chamado mostra
   bem destacado se a familia pagou Pix (cai imediato no fim) ou cartao
   (cai em ate 2 dias uteis), antes de aceitar e depois de aceito. */
function payMethodBanner(method, contexto){
  const fim = contexto==='corrida' ? 'no fim da corrida' : contexto==='pedido' ? 'na conclusão do pedido' : contexto==='locacao' ? 'na entrega confirmada' : 'no fim do plantão';
  if (method==='pix') return `<div class="cert-banner ok" style="font-size:1.05em;border:2px solid #1a9e54">⚡ <b>Pagamento em Pix</b> — seu dinheiro cai <b>imediato ${fim}</b>.</div>`;
  if (method==='card') return `<div class="cert-banner" style="font-size:1.05em;background:#fff4d6;border:2px solid #d9a400">💳 <b>Pagamento em cartão</b> — seu dinheiro cai em <b>até 2 dias úteis</b> depois do fim. Não cai na hora.</div>`;
  if (method==='wallet') return `<div class="cert-banner ok" style="font-size:1.05em;border:2px solid #1a9e54">💰 <b>Pagamento com crédito da carteira</b> — cai <b>imediato ${fim}</b>.</div>`;
  return '';
}
function payMethodEntryLabel(e){
  if (!e || e.type==='withdraw') return '';
  if (e.paymentMethod==='pix') return ' · ⚡ Pix (imediato)';
  if (e.paymentMethod==='card') return ' · 💳 Cartão (até 2 dias úteis)';
  if (e.paymentMethod==='wallet') return ' · 💰 crédito da carteira';
  return '';
}
async function refreshPayStatus(){
  try {
    const s = await api('GET','/manager/status');
    const ps = { pagamentoReal: !!s.pagamentoReal, pagamentoProvedor: s.pagamentoProvedor || '', pagamentoAmbiente: s.pagamentoAmbiente || '' };
    const changed = JSON.stringify(A.payStatus) !== JSON.stringify(ps) || A.managerSetupNeeded !== !!s.setupNeeded || A.managerRecoveryConfigured !== !!s.managerRecoveryConfigured || A.managerEmailHint !== (s.managerEmailHint || '');
    A.managerSetupNeeded = !!s.setupNeeded;
    A.managerRecoveryConfigured = !!s.managerRecoveryConfigured;
    A.managerEmailHint = s.managerEmailHint || '';
    A.payStatus = ps;
    if (changed && A.screen === 'app') render();
    return s;
  } catch(e){ return null; }
}

/* ---------- API ---------- */
async function api(method, path, body){
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (A.token) opts.headers['Authorization'] = 'Bearer ' + A.token;
  if (body !== undefined) opts.body = JSON.stringify(body);
  let res;
  try { res = await fetch('/api' + path, opts); }
  catch(e){ throw new Error('Sem internet agora. Confira a conexão e toque de novo — nada foi cobrado por esta tentativa.'); }
  let data = null;
  try { data = await res.json(); } catch(e) { data = null; }
  if (!res.ok) { const err = new Error((data && (data.message || data.error)) || ('Não foi possível agora (erro ' + res.status + '). Tente de novo.')); err.status = res.status; err.data = data; throw err; }
  return data;
}
function saveToken(t){ A.token = t; if (t) localStorage.setItem('cuidago_token', t); else localStorage.removeItem('cuidago_token'); }
// Abertura rápida: guarda só o resumo da conta (sem foto/documentos) para
// desenhar a tela na hora na próxima abertura; o servidor confirma em seguida.
function cacheUserSnapshot(u){
  try {
    if (!u) { localStorage.removeItem('cuidago_user'); return; }
    const snap = { id:u.id, role:u.role, name:u.name, email:u.email, phone:u.phone, cpf:u.cpf,
      online:u.online, approvalStatus:u.approvalStatus, certReview:u.certReview,
      renewalDeadline:u.renewalDeadline, experienceYears:u.experienceYears, city:u.city,
      plate:u.plate, vehicle:u.vehicle, vehicles:u.vehicles, pharmacyName:u.pharmacyName,
      savedCard:u.savedCard || null, prime:u.prime || null, hasPhoto:!!(u.photo||u.hasPhoto), needsFacePhoto:!!u.needsFacePhoto, mustChangePassword:!!u.mustChangePassword,
      hasCertPhoto:!!(u.certPhoto||u.hasCertPhoto), hasSecurityQuestion:!!u.hasSecurityQuestion, securityQuestion:u.securityQuestion||null };
    localStorage.setItem('cuidago_user', JSON.stringify(snap));
  } catch(e){}
}
function cachedUserSnapshot(){
  try { const u = JSON.parse(localStorage.getItem('cuidago_user') || 'null'); return u && u.id && u.role ? u : null; }
  catch(e){ return null; }
}
function cachePublicData(){
  try {
    if (A.settings) localStorage.setItem('cuidago_settings', JSON.stringify(A.settings));
    if (A.ads && A.ads.length) localStorage.setItem('cuidago_ads', JSON.stringify(A.ads));
  } catch(e){}
}
function hydratePublicCache(){
  try {
    const st = JSON.parse(localStorage.getItem('cuidago_settings') || 'null');
    const ads = JSON.parse(localStorage.getItem('cuidago_ads') || 'null');
    if (st) A.settings = st;
    if (Array.isArray(ads)) A.ads = ads;
  } catch(e){}
}
let fullProfileLoadedFor = '';
async function ensureFullProfile(){
  if (!A.token || !A.user || fullProfileLoadedFor === A.user.id) return;
  try {
    const me = await api('GET','/me');
    const fresh = me.user || me;
    if (fresh && fresh.id === A.user.id) {
      A.user = fresh; fullProfileLoadedFor = fresh.id; cacheUserSnapshot(fresh);
      if (!isEditing() && A.screen==='app' && A.tab==='account') render();
    }
  } catch(e){}
}
function savedCardFromUser(){
  const c=A.user&&A.user.savedCard;
  return c&&(c.hasSavedCard||c.last4||c.savedAt||c.brand)?c:null;
}
// Cartao antigo de demonstracao (so no aparelho, sem token) foi ZERADO a
// pedido do Bruno (2026-12-15): apaga o residuo e nunca mais lembra dele.
try{ localStorage.removeItem('cuidago_card'); }catch(e){}
function legacyDeviceCard(){ return null; }
async function refreshSavedCard(force){
  if(!A.token||!A.user) return false;
  const now=Date.now();
  if(!force&&now-(A.lastSavedCardRefreshAt||0)<15000) return false;
  A.lastSavedCardRefreshAt=now;
  try{
    const me=await api('GET','/me?light=1');
    const fresh=me.user||me;
    if(!fresh||fresh.id!==A.user.id) return false;
    const before=JSON.stringify(A.user.savedCard||null);
    A.user.savedCard=fresh.savedCard||null;
    const changed=before!==JSON.stringify(A.user.savedCard||null);
    // Se o cartão foi salvo em outra aba/domínio, troca o formulário pelo
    // botão de um toque mesmo com a tela aberta — só não remonta se a
    // pessoa já digitou número/CVV (para não apagar o que ela escreveu).
    const typedCard=[...document.querySelectorAll('input[id$="-number"],input[id$="-ccv"],input[id$="-expiry"],input[id$="-cep"],input[id$="-address-number"]')].some(el=>el.value.trim());
    if(changed&&(!isEditing()||!typedCard)) render();
    return changed;
  }catch(e){ return false; }
}

/* ---------- app shell ---------- */
function setTabbar(){
  const bar = $('#tabbar');
  if (!A.user) { bar.classList.add('hidden'); bar.innerHTML=''; $('#btn-logout').classList.add('hidden'); $('#top-role').classList.add('hidden'); return; }
  $('#btn-logout').classList.remove('hidden');
  const roleEl = $('#top-role'); roleEl.classList.remove('hidden');
  roleEl.textContent = isCleanerUser(A.user) ? 'Faxineiro(a)' : ({family:'Família',caregiver:'Cuidador(a)',courier:'Motoqueiro',driver:'Motorista',pharmacy:'Farmácia',rental:'Locador',company:'Empresa',worker:'Trabalhador',manager:'Gestora'})[A.user.role] || 'Gestora';
  const tabs = A.user.role === 'family'
    ? [['home','Início','⌂'],['order','Pedir','＋'],['orders','Meus pedidos','🧾'],['delivery','Entrega','🛵'],['tutorial','Tutorial','▶'],['shop','Loja','🛒'],['reports','Relatórios','▤'],['messages','Mensagens','✉'],['account','Conta','⚙']]
    : A.user.role === 'caregiver'
    ? [['home','Início','⌂'],['missions','Missões','🛒'],['agenda','Agenda','▦'],['delivery','Entrega','🛵'],['tutorial','Tutorial','▶'],['prime','Plantão Prime','✦'],['shop','Loja','🛒'],['reports','Relatórios','▤'],['messages','Mensagens','✉'],['account','Conta','⚙']]
    : A.user.role === 'courier' || A.user.role === 'driver'
    ? [['home','Corridas',A.user.role==='driver'?'🚗':'🛵'],['missions','Missões','🛒'],['tutorial','Tutorial','▶'],['messages','Mensagens','✉'],['wallet','Carteira','💰'],['account','Conta','⚙']]
    : A.user.role === 'pharmacy'
    ? [['home','Pedidos','🛵'],['products','Produtos','💊'],['messages','Mensagens','✉'],['wallet','Carteira','💰'],['account','Conta','⚙']]
    : A.user.role === 'rental'
    ? [['home','Pedidos','🛏️'],['items','Meus itens','🧰'],['messages','Mensagens','✉'],['wallet','Carteira','💰'],['account','Conta','⚙']]
    : A.user.role === 'company'
    ? [['home','Minhas missões','🛒'],['new','Lançar missão','＋'],['messages','Mensagens','✉'],['account','Conta','⚙']]
    : A.user.role === 'worker'
    ? [['home','Missões','🧺'],['wallet','Carteira','💰'],['messages','Mensagens','✉'],['account','Conta','⚙']]
    : [['dashboard','Painel','▦'],['orders','Pedidos','🧾'],['missions','Missões Empresas','🛒'],['rentals','Locações','🛏️'],['passwords','Senhas','🔑'],['radar','Radar','◎'],['buscador','Buscador de Clientes','🔎'],['mega','Mega Aulão','🎓'],['materiais','Materiais','📚'],['distribui','Alertas Push','📣'],['alerts','Mensagens','✉'],['people','Pessoas','⚇'],['monitoring','Mapa','◎'],['statement','Extrato','💰'],['finances','Finanças','▤'],['prices','Preços','R$'],['ads','Anúncios','▣']];
  bar.classList.remove('hidden');
  bar.classList.toggle('tabbar-manager', A.user.role==='manager');
  bar.innerHTML = tabs.map(([id,label,ic]) => `<button class="${A.tab===id?'on':''}" onclick="A.goTab('${id}')"><span class="ic">${ic}</span>${label}${id==='messages'&&A.unreadMessages>0?`<span class="msg-badge blink">${A.unreadMessages}</span>`:''}${id==='passwords'&&A.managerPasswordPending>0?`<span class="msg-badge blink">${A.managerPasswordPending}</span>`:''}${id==='rentals'&&A.managerRentalPending>0?`<span class="msg-badge blink">${A.managerRentalPending}</span>`:''}</button>`).join('');
  if (A.user.role==='manager') { const on=bar.querySelector('button.on'); if (on) on.scrollIntoView({block:'nearest',inline:'center'}); }
}
A.goTab = function(tab){ A.tab = tab; A.currentOrder = null; A.currentChat = null; A.err=''; A.msg=''; render();
  if (tab==='account') ensureFullProfile();
  if (tab==='monitoring') A.refreshMonitoring(true);
  if (A.user && A.user.role==='manager' && tab==='dashboard') A.refreshManagerDashboard(true);
  if (A.user && A.user.role==='manager' && tab==='orders') A.refreshManagerOrders(true);
  if (A.user && A.user.role==='manager' && tab==='passwords') A.refreshPasswordPendencies(true);
  if (A.user && A.user.role==='manager' && tab==='statement') A.refreshStatement();
  if (A.user && A.user.role==='manager' && tab==='finances') reloadFinances().then(()=>{ if (A.tab==='finances' && !isEditing()) render(); }).catch(()=>{});
  if (A.user && A.user.role==='manager' && tab==='people') api('GET','/manager/people').then(v=>{ A.manager.people=v; if (A.tab==='people' && !isEditing()) render(); }).catch(()=>{});
  if (A.user && A.user.role==='manager' && tab==='alerts') api('GET','/manager/alerts').then(v=>{ A.manager.alerts=v.alerts||v||[]; A.manager.broadcastCounts=v.counts||{}; A.manager.messagePeople=v.people||[]; if (A.tab==='alerts' && !isEditing()) render(); }).catch(()=>{});
  if (A.user && A.user.role!=='manager' && tab==='messages') { A.unreadMessages=0; api('POST','/messages/read',{}).catch(()=>{}); Promise.all([
      api('GET','/messages').then(v=>{ A.inbox=v||[]; }).catch(()=>{}),
      api('GET','/alerts').then(v=>{ A.alerts=(v&&v.alerts)||v||[]; }).catch(()=>{})
    ]).then(()=>{ if (A.tab==='messages' && !isEditing()) render(); }); }
  if (A.user && A.user.role==='manager' && tab==='radar') A.refreshManagerLeads();
  if (A.user && A.user.role==='manager' && tab==='buscador') A.refreshBuscador();
  if (A.user && A.user.role==='manager' && tab==='mega') A.refreshMega();
  if (A.user && A.user.role==='manager' && tab==='materiais') A.refreshMateriais();
  if (A.user && A.user.role==='manager' && tab==='distribui') A.refreshDistribui();
  if (tab==='rentals' && A.user && A.user.role==='manager') A.refreshManagerRentals();
  if (tab==='missions' && A.user && A.user.role==='manager') A.refreshManagerMissions();
  if (tab==='missions' && A.user && A.user.role!=='manager') registerRolePageVisit(A.user.role==='company' ? 'company' : 'worker', 'missions-tab');
  if (A.user && ['company','worker','caregiver','driver','courier'].includes(A.user.role) && ['home','new','wallet','professionals','missions'].includes(tab)) { if(tab==='professionals') A.loadProfessionals(); reloadMissions().then(()=>{ if (!isEditing()) render(); }).catch(()=>{}); }
  if ((tab==='rentals' || tab==='items' || (tab==='home' && A.user && A.user.role==='rental')) && A.user && ['family','rental'].includes(A.user.role)) reloadRentals().then(()=>{ if (!isEditing()) render(); }).catch(()=>{});
  if (A.user && A.user.role==='manager' && tab==='ads') api('GET','/manager/ads').then(v=>{ A.manager.ads=v.ads||[]; A.managerAdsConfig=v.config||{}; if (A.tab==='ads' && !isEditing()) render(); }).catch(()=>{});
};
// Bruno 2026-12-22: trocar de conta no MESMO aparelho nao pode herdar
// endereco/idoso/pedidos da conta anterior. Limpa todo estado do usuario.
function clearUserState(){
  if (typeof stopMissionTracking === 'function') stopMissionTracking();
  A.orderFields = {}; A.extras = null; A.mine = []; A.currentOrder = null; A.rentals = null; A.rentalSelectItem=''; A.rentalChats = {};
  A.messages = []; A.alerts = []; A.cardDrafts = {}; A.pharmCart = {}; A.pharmId=''; A.openStoreId='';
  A.addressConfirmed = ''; A.addressNote = ''; A.confirmedGeo = null;
  A.hospitalResults = []; A.addrSuggestions = []; A.hospitalGeo = null;
  A.orderForm = { service: 'caregiver', cleaningSize: 'small', cleaningArrival: '08:00', place: 'home', duration: 12, shift: 'day', h24Mode: 'proportional', date: '', level: null, paymentMethod: 'pix', arrival: '', preferredCaregiverId: '', caregiverSexPreference: 'any', voucherId: '', recurrence: false, weekdays: [], saveAddress: true };
}
// Bruno 2026-12-22: "Lojas de entrega" e SO para os lojistas. Nada de
// pedir moto/carro ali dentro (isso ja existe no botao da frente e na
// aba Entrega). Clicar na loja abre os produtos dela.
A.openStores = async function(){ A.goTab('stores');
  try { await reloadDelivery(); } catch(e){}
  if (A.tab==='stores' && !isEditing()) render();
  window.scrollTo(0,0);
};
A.toggleStore = function(id){ A.openStoreId = (A.openStoreId===id ? '' : id); render(); };
A.logout = function(){ const t=A.token; if(t) fetch('/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+t}}).catch(()=>{}); saveToken(null); cacheUserSnapshot(null); fullProfileLoadedFor=''; clearUserState(); A.user=null; A.screen='role'; A.tab='home'; stopPolling(); stopAlert(); render(); };
A.goRole = function(role){ stopLiveSelfie('registration'); registerRolePageVisit(role); A.authRole = role; A.authMode='login'; A.screen='auth'; A.err=''; A.msg=''; render();
  if (role === 'manager') refreshPayStatus().then(() => { if (A.screen==='auth' && A.authRole==='manager') render(); });
};
A.backToRole = function(){ A.screen='role'; A.err=''; A.msg=''; render(); };


/* ---------- Instalar na tela inicial (PWA) ----------
   QR do panfleto abre /?instalar=1: na primeira abertura o aviso aparece
   em destaque. Android/Chrome: prompt nativo (beforeinstallprompt).
   iPhone: o Safari nao tem prompt — instrucao Compartilhar > Adicionar
   a Tela de Inicio. Nenhum site instala sozinho sem o toque da pessoa. */
function isStandaloneApp(){
  try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch(e){ return false; }
}
function isNativeApp(){ return /CuidaGoApp/i.test(navigator.userAgent || '') || new URLSearchParams(location.search).get('app') === 'android'; }
function isIosDevice(){ return /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function installPromptEvent(){ return window.__cuidagoInstallPrompt || null; }
function shouldShowInstallBanner(){
  // Link normal e QR pedem a instalacao ao abrir. Quem ja abriu pelo icone
  // (standalone) nunca ve; quem dispensou nao ve de novo nesta sessao.
  // Logado ve so nas telas calmas (inicio/painel/tutorial/conta), nunca em
  // pedido, pagamento, chat ou SOS.
  if (A.installDone || isStandaloneApp() || isNativeApp()) return false;
  if (A.installFromQr) return true;
  if (A.installDismissed) return false;
  try { if (sessionStorage.getItem('cuidago_install_dismissed_session') === '1') return false; } catch(e){}
  if (['order','chat'].includes(A.screen)) return false;
  if (!['role','auth'].includes(A.screen) && !['home','dashboard','tutorial','account'].includes(A.tab)) return false;
  return true;
}
function installButtonHtml(){
  if (isNativeApp()) return '';
  if (A.installDone || isStandaloneApp()) return '<div class="install-done">✅ CuidaGo instalado neste aparelho. Abra pelo ícone na tela inicial.</div>';
  if (shouldShowInstallBanner()) return '';
  return '<button type="button" class="install-main-btn" onclick="A.installApp()">📲 Instalar CuidaGo na tela do celular</button>';
}
function installBannerHtml(){
  if (!shouldShowInstallBanner()) return '';
  const ios = isIosDevice();
  const ready = !!installPromptEvent();
  const sub = ios
    ? 'No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”.'
    : ready ? 'Toque no botão e confirme “Instalar”. O ícone fica na tela inicial, igual a um aplicativo.'
    : 'Deixe o ícone na tela inicial para abrir com um toque, sem procurar o link de novo.';
  return `<section class="install-banner${A.installFromQr ? ' install-banner-qr' : ''}" aria-label="Instalar CuidaGo">
    <button type="button" class="install-close" aria-label="Fechar aviso de instalação" onclick="A.dismissInstall()">×</button>
    <img src="/icon-192.png" alt="Ícone do CuidaGo" class="install-icon">
    <div class="install-copy">
      <h2>'Deixe o CuidaGo na sua tela'</h2>
      <p>${sub}</p>
      <button type="button" class="install-action" onclick="A.installApp()">📲 Instalar CuidaGo</button>
    </div>
  </section>`;
}
function installHelpHtml(){
  if (!A.installHelpOpen || A.installDone || isStandaloneApp()) return '';
  const ios = isIosDevice();
  const steps = ios
    ? `<ol class="install-steps">
        <li>Toque no botão <b>Compartilhar</b> do Safari <span class="install-share-icon" aria-hidden="true">⎋</span> (quadrado com seta para cima).</li>
        <li>Role a lista e toque em <b>“Adicionar à Tela de Início”</b>.</li>
        <li>Toque em <b>“Adicionar”</b>. Pronto: o ícone do <b>CuidaGo</b> fica na tela do iPhone.</li>
      </ol>
      <p class="small muted">Se você abriu pelo Instagram, WhatsApp ou outro aplicativo, abra <b>cuidagoapp.com.br</b> no Safari primeiro.</p>`
    : `<ol class="install-steps">
        <li>Toque no menu <b>⋮</b> do navegador (canto superior).</li>
        <li>Toque em <b>“Instalar aplicativo”</b> ou <b>“Adicionar à tela inicial”</b>.</li>
        <li>Confirme em <b>“Instalar”</b>. O ícone do <b>CuidaGo</b> fica na tela do celular.</li>
      </ol>`;
  return `<div class="install-backdrop" role="dialog" aria-modal="true" aria-label="Como instalar o CuidaGo">
    <div class="install-panel">
      <button type="button" class="install-close" aria-label="Fechar" onclick="A.closeInstallHelp()">×</button>
      <img src="/icon-192.png" alt="Ícone do CuidaGo" class="install-panel-icon">
      <h2>Colocar o CuidaGo na tela</h2>
      ${steps}
      <button type="button" class="install-action install-action-full" onclick="A.closeInstallHelp()">Entendi</button>
    </div>
  </div>`;
}
A.installApp = async function(){
  const promptEvent = installPromptEvent();
  if (promptEvent && typeof promptEvent.prompt === 'function') {
    try {
      await promptEvent.prompt();
      const choice = promptEvent.userChoice ? await promptEvent.userChoice : null;
      window.__cuidagoInstallPrompt = null;
      if (choice && choice.outcome === 'accepted') {
        A.installDone = true; A.installFromQr = false; A.installHelpOpen = false;
        A.msg = 'CuidaGo instalado! Procure o ícone na tela inicial do celular.';
      } else {
        A.installHelpOpen = true;
      }
      render(); return;
    } catch(e){ window.__cuidagoInstallPrompt = null; }
  }
  A.installHelpOpen = true;
  render();
};
A.dismissInstall = function(){
  A.installDismissed = true; A.installFromQr = false; A.installHelpOpen = false;
  try { sessionStorage.setItem('cuidago_install_dismissed_session','1'); localStorage.removeItem('cuidago_install_dismissed'); } catch(e){}
  render();
};
A.closeInstallHelp = function(){ A.installHelpOpen = false; render(); };
window.addEventListener('cuidago-install-ready', () => { if (!isEditing()) render(true); });
window.addEventListener('cuidago-installed', () => {
  A.installDone = true; A.installFromQr = false; A.installHelpOpen = false;
  A.msg = 'CuidaGo instalado! Procure o ícone na tela inicial do celular.';
  render();
});

/* ---------- render ---------- */
// Rascunho carro/moto/farmacia: tocar Pix/Cartao, trocar aba ou o polling
// nao pode apagar endereco/observacao ja digitados.
function captureDeliveryDraft(){
  A.deliveryDraft = A.deliveryDraft || {};
  const cleared = A._draftCleared || {};
  document.querySelectorAll('input[id],textarea[id],select[id]').forEach(el=>{
    const m = el.id.match(/^(person|errand|pharm|elderly)-/);
    if (m && !cleared[m[1]]) A.deliveryDraft[el.id] = el.value;
  });
  A._draftCleared = {};
}
function restoreDeliveryDraft(){
  const d = A.deliveryDraft || {};
  Object.keys(d).forEach(id=>{ const el=document.getElementById(id); if (el && el.value !== d[id]) el.value = d[id]; });
}
function clearDeliveryDraft(prefix){
  const d = A.deliveryDraft || {};
  Object.keys(d).forEach(id=>{ if (id.startsWith(prefix)) delete d[id]; });
  // O proximo render capturaria o formulario velho ainda na tela; pula uma vez.
  A._draftCleared = A._draftCleared || {};
  A._draftCleared[prefix.replace(/-$/,'')] = true;
}
/* Foto do rosto (Bruno 2026-12-22): quem está sem foto vê alerta
   VERMELHO no topo de toda tela, com botão direto para tirar a foto
   pela câmera ao vivo. Some sozinho quando a foto é colocada. */
function userNeedsFacePhoto(u){
  // Loja não tira foto do rosto: a imagem dela é o logotipo (Bruno 22/12).
  if (!u || u.role==='manager' || u.role==='pharmacy' || u.role==='company') return false;
  // Servidor manda: foto antiga/sem prova ao vivo (pode ser desenho)
  // também precisa refazer, mesmo tendo alguma imagem no cadastro.
  if (typeof u.needsFacePhoto==='boolean') return u.needsFacePhoto;
  return !u.photo && !u.hasPhoto;
}
/* Mensagem nova da Prepara Téc piscando (Bruno 2026-12-22): faixa pulsante
   no topo + selo piscando na aba Mensagens, até a pessoa abrir e ler. */
function unreadMessageAlertHtml(){
  if (!A.user || A.user.role==='manager' || !(A.unreadMessages>0) || A.tab==='messages') return '';
  return `<div class="unread-msg-alert blink-slow" role="alert" onclick="A.goTab('messages')">
    <b>💬 Você tem ${A.unreadMessages} mensagem(ns) nova(s) da Prepara Téc!</b>
    <span>Toque aqui para ler agora ›</span></div>`;
}
function facePhotoAlertHtml(){
  if (!userNeedsFacePhoto(A.user)) return '';
  return `<div class="face-photo-alert" role="alert">
    <div class="face-photo-alert-title">⚠️ Favor colocar a foto do seu rosto</div>
    <p>${A.user.photoRemovedAt?'Sua foto foi <b>removida porque não era foto real</b> tirada ao vivo (desenho/avatar não vale).':A.user.photoSuspect?'Sua foto atual <b>não foi tirada ao vivo pela câmera</b> (pode ser desenho/avatar).':'Seu cadastro está <b>sem a foto do rosto</b>, que é obrigatória por segurança.'} Você só consegue <b>ficar online, pedir e aceitar serviço depois</b> de colocar a foto real do rosto, tirada agora pela câmera.</p>
    <button type="button" class="face-photo-alert-btn" onclick="A.openFacePhoto()">📷 Tirar foto do rosto agora</button>
    <p class="face-photo-alert-note">Foto tirada na hora pela câmera. Foto da galeria não é aceita.</p>
  </div>`;
}
A.openFacePhoto = function(){
  A.screen='app'; A.tab='account'; A.currentOrder=null; A.currentChat=null; A.err=''; A.msg='';
  render(); ensureFullProfile();
  setTimeout(()=>{ const el=document.getElementById('account-photo-card'); if(el) el.scrollIntoView({behavior:'smooth',block:'start'}); },80);
};
function render(preserveScroll){
  captureDeliveryDraft();
  if (A.screen==='app' && A.tab==='order' && typeof captureOrderFields==='function') captureOrderFields();
  const scrollY = preserveScroll ? window.scrollY : null;
  const finish = () => { restoreDeliveryDraft(); if (scrollY!=null) window.scrollTo(0, scrollY); };
  setTabbar();
  const app = $('#app');
  // Emergência SOS: tela VERMELHA cheia na família, em qualquer tela,
  // até confirmar que viu (sirene tocando enquanto isso).
  const sosOverlay = (A.user && A.user.role === 'family') ? sosOverlayHtml() : '';
  const voiceHelp = (A.user && A.user.role === 'family' && ['app','order','chat'].includes(A.screen)) ? voiceHelpHtml() : '';
  const installUi = sosOverlay ? '' : installBannerHtml() + installHelpHtml();
  if (A.user && A.user.mustChangePassword && A.user.role !== 'manager') { app.innerHTML = sosOverlay + viewChangePassword(); finish(); return; }
  if (A.screen === 'role') { app.innerHTML = sosOverlay + installUi + viewRole(); finish(); return; }
  if (A.screen === 'auth') { app.innerHTML = sosOverlay + installUi + viewAuth(); finish(); return; }
  if (A.screen === 'order' && A.currentOrder) { app.innerHTML = sosOverlay + installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewOrderDetail() + voiceHelp; wireOrderTimers(); finish(); return; }
  if (A.screen === 'chat' && A.currentChat) { app.innerHTML = sosOverlay + installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewChat() + voiceHelp; finish(); return; }
  if (!A.user) { app.innerHTML = sosOverlay + installUi + viewRole(); finish(); return; }
  if (A.user.role === 'family') app.innerHTML = sosOverlay + installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewFamily() + voiceHelp;
  else if (A.user.role === 'caregiver') app.innerHTML = installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewCaregiver();
  else if (A.user.role === 'courier' || A.user.role === 'driver') app.innerHTML = installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewCourier();
  else if (A.user.role === 'pharmacy') app.innerHTML = installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewPharmacy();
  else if (A.user.role === 'rental') app.innerHTML = installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewRentalOwner();
  else if (A.user.role === 'company') app.innerHTML = installUi + unreadMessageAlertHtml() + viewCompany();
  else if (A.user.role === 'worker') app.innerHTML = installUi + facePhotoAlertHtml() + unreadMessageAlertHtml() + viewWorker();
  else app.innerHTML = installUi + viewManager();
  if (A.user.role === 'manager' && A.tab === 'monitoring') initManagerMap();
  finish();
}

A.acceptNewTerms = async function(){
  try { const t = await api('GET','/terms?role='+encodeURIComponent(A.user.role||'family'));
    const d = await api('POST','/auth/accept-terms',{termsAccepted:true,termsVersion:t.version});
    if(d.user) A.user=d.user; A.msg='✅ Aceite dos termos registrado com data e hora.'; A.err='';
  } catch(e){ A.err=e.message||'Não consegui registrar o aceite agora.'; }
  render();
};
A.reportIncident = async function(){
  const description = prompt('Descreva a ocorrência (o que, onde, quando, quem). Em emergência ligue 190/192 antes:');
  if(!description) return;
  try { const d = await api('POST','/incidents',{type:'geral',description}); A.msg='✅ '+d.message; A.err=''; }
  catch(e){ A.err=e.message||'Não consegui registrar.'; }
  render();
};
A.privacyRequest = async function(){
  const kind = prompt('Pedido LGPD: digite acesso, correcao, exclusao, portabilidade ou revogacao:','acesso');
  if(!kind) return;
  try { const d = await api('POST','/privacy/request',{kind:kind.trim().toLowerCase()}); A.msg='✅ '+d.message; A.err=''; }
  catch(e){ A.err=e.message||'Não consegui registrar.'; }
  render();
};
A.defenseStatement = async function(){
  const text = prompt('Escreva sua versão/defesa (fica registrada com data e hora):');
  if(!text) return;
  try { const d = await api('POST','/account/defense',{text}); A.msg='✅ '+d.message; A.err=''; }
  catch(e){ A.err=e.message||'Não consegui registrar.'; }
  render();
};
function banner(){
  let h = '';
  if (A.err) h += `<div class="err">${esc(A.err)}</div>`;
  if (A.msg) h += `<div class="ok">${esc(A.msg)}</div>`;
  // Quem ainda não definiu a pergunta de segurança é convidado a definir
  // na Conta, sem travar o uso (Bruno 2026-12-22).
  if (A.user && A.user.role!=='manager' && A.user.termsNeedsAcceptance) {
    h += `<div class="cert-banner renewal">📜 <b>Termos atualizados (versão ${esc(A.user.currentTermsVersion||'')}).</b> Leia em <a href="/termos" target="_blank" rel="noopener">Termos</a> e <a href="/privacidade" target="_blank" rel="noopener">Privacidade</a>. Você continua usando normalmente; toque para registrar o aceite da nova versão. <button type="button" class="btn btn-blue btn-sm" onclick="A.acceptNewTerms()">Li e aceito</button></div>`;
  }
  if (A.user && A.user.role!=='manager' && A.tab==='account') {
    h += `<div class="card"><h3>🛡️ Segurança, ocorrência e seus dados</h3><p class="small">Emergência: ligue <b>190/192/193</b> primeiro. Depois registre aqui e guarde o protocolo.</p><button type="button" class="btn btn-red btn-sm" onclick="A.reportIncident()">Registrar ocorrência</button> <button type="button" class="btn btn-blue btn-sm" onclick="A.privacyRequest()">Pedido LGPD (meus dados)</button> <button type="button" class="btn btn-sm" onclick="A.defenseStatement()">Apresentar minha versão/defesa</button></div>`;
  }
  if (A.user && A.user.role!=='manager' && A.user.hasSecurityQuestion===false && !A.user.mustChangePassword && A.tab!=='account') {
    h += `<div class="cert-banner renewal">🔑 <b>Defina sua pergunta de segurança</b> para refazer a senha sozinho(a) se esquecer, sem depender de ninguém. <button type="button" class="btn btn-blue btn-sm" onclick="A.goTab('account')">Definir agora</button></div>`;
  }
  return h;
}
function adsStrip(){
  const ads = (A.ads || []).filter(ad => ad && ['shop_product','school'].includes(ad.type));
  if (!ads.length) return '';
  if (!A.adTimer && ads.length > 1) {
    A.adTimer = setInterval(() => {
      if (!A.ads || A.ads.length < 2 || isEditing() || A.voiceHelpOpen) return;
      if (!document.querySelector('.ads-rotator')) return;
      A.adIndex = (A.adIndex + 1) % A.ads.length;
      render(true);
    }, 5000);
  }
  const idx = ((A.adIndex % ads.length) + ads.length) % ads.length;
  const ad = ads[idx];
  const price = ad.type === 'shop_product'
    ? `<div class="ad-price">${ad.compareAtPrice?`<s>${BRL(ad.compareAtPrice)}</s> `:''}<b>${BRL(ad.price)}</b></div>` : '';
  return `<h3>${ad.type==='school'?'🎓 Da nossa escola':'🛒 Da nossa lojinha'}</h3>
  <div class="ads-rotator" role="button" tabindex="0" aria-label="${esc(ad.name)}" onclick="A.openAd(${idx})">
    <div class="ad-logo" style="background:${esc(ad.color||'#0b5ed7')}">${esc(ad.icon||ad.initials||'PT')}</div>
    <div class="ad-main"><h4>${esc(ad.name)}</h4><p>${esc(ad.description||'')}</p>${price}
    ${ad.promoLabel?`<span class="pill amber">${esc(ad.promoLabel)}</span>`:''}</div>
    <button type="button" style="background:${esc(ad.color||'#0b5ed7')}">${esc(ad.buttonText||'Ver')}</button>
  </div>
  <div class="ad-dots">${ads.map((x,i)=>`<button type="button" aria-label="Anúncio ${i+1}" class="${i===idx?'on':''}" onclick="event.stopPropagation();A.adIndex=${i};render()"></button>`).join('')}</div>`;
}
A.openAd = async function(idx){
  const ads = (A.ads || []).filter(ad => ad && ['shop_product','school'].includes(ad.type));
  const ad = ads[idx]; if (!ad) return;
  if (ad.type === 'school') {
    const msg = 'Olá! Vi o anúncio da Cursos Prepara Téc no CuidaGo e quero informações sobre os cursos.';
    window.open('https://wa.me/5531982603167?text=' + encodeURIComponent(msg), '_blank');
    return;
  }
  A.highlightProductId = ad.productId || '';
  A.screen = 'app'; A.tab = 'shop'; A.currentOrder = null; A.currentChat = null;
  render();
  try { await reloadShop(); } catch(e){}
  render();
  setTimeout(() => {
    const el = document.getElementById('shop-product-' + A.highlightProductId);
    if (el) el.scrollIntoView({ behavior:'smooth', block:'center' });
  }, 80);
};

/* Ajuda por voz da familia (Bruno 2026-12-15): botao grande em toda tela,
   explica a tela atual e responde duvida falada ou digitada, sem Prime. */
function voiceHelpHtml(){
  if (!A.voiceHelpOpen) {
    return `<button type="button" class="voice-help-fab" onclick="A.openVoiceHelp()" aria-label="Ajuda por voz">🎙️<span>Ajuda<br>por voz</span></button>`;
  }
  const canListen = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const quick = [
    ['Como peço um cuidador?','pedir'],['Como pago Pix ou cartão?','pagamento'],
    ['E se meu favorito estiver em outro plantão?','favorito'],['Como funciona o remédio?','remedio'],
    ['Como compro na lojinha?','lojinha'],['Emergência: o que faço?','emergencia'],
  ];
  return `<div class="voice-help-backdrop" onclick="if(event.target===this)A.closeVoiceHelp()">
    <div class="voice-help-panel" role="dialog" aria-label="Ajuda por voz">
      <button type="button" class="voice-help-close" onclick="A.closeVoiceHelp()" aria-label="Fechar">×</button>
      <h2>🎙️ Ajuda por voz</h2>
      <p>Não entendeu alguma parte? Toque em <b>Ouvir explicação desta tela</b> ou fale sua dúvida.</p>
      <button type="button" class="btn btn-blue" onclick="A.voiceExplainScreen()">🔊 Ouvir explicação desta tela</button>
      <button type="button" class="btn btn-green" ${canListen?'':'disabled'} onclick="A.voiceListen()">${A.voiceListening?'🎙️ Ouvindo… fale agora':'🎙️ Falar minha dúvida'}</button>
      ${canListen?'':'<p class="small muted">Neste aparelho o microfone de dúvida não está disponível. Você pode tocar numa pergunta pronta ou digitar abaixo — a resposta sai escrita e falada.</p>'}
      <div class="voice-quick">${quick.map(([label,key])=>`<button type="button" onclick="A.voiceAsk('${key}')">${label}</button>`).join('')}</div>
      <label>Ou digite sua dúvida</label>
      <div class="row"><input id="voice-help-q" value="${esc(A.voiceHelpQuestion||'')}" placeholder="Ex.: como pago no Pix?" style="margin:0">
      <button type="button" class="btn btn-blue" style="width:auto;margin:0" onclick="A.voiceAskTyped()">Responder</button></div>
      ${A.voiceHelpAnswer?`<div class="voice-answer" role="status">${esc(A.voiceHelpAnswer)}</div>`:''}
      <button type="button" class="btn btn-ghost" onclick="A.voiceStop()">Parar a voz</button>
    </div></div>
    <button type="button" class="voice-help-fab" onclick="A.closeVoiceHelp()" aria-label="Fechar ajuda por voz">🎙️<span>Fechar<br>ajuda</span></button>`;
}
function speakHelp(text){
  A.voiceHelpAnswer = text;
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR'; u.rate = 0.95; u.volume = 1;
      window.speechSynthesis.speak(u);
    }
  } catch(e){}
  render();
}
A.openVoiceHelp = function(){ A.voiceHelpOpen = true; render(); };
A.closeVoiceHelp = function(){ A.voiceHelpOpen = false; A.voiceListening = false; try{window.speechSynthesis.cancel();}catch(e){} render(); };
A.voiceStop = function(){ try{window.speechSynthesis.cancel();}catch(e){} };
function voiceScreenExplanation(){
  if (A.screen === 'order' && A.currentOrder) {
    const o = A.currentOrder;
    if (o.status === 'awaiting_payment') return 'Esta é a tela de pagamento do plantão. Pague Pix ou cartão aqui dentro do CuidaGo. Assim que confirmar, o chamado libera para os cuidadores. Se você pediu seu favorito, ele recebe primeiro depois do pagamento.';
    if (o.status === 'pending') return 'Pagamento confirmado e pedido buscando cuidador. Se o favorito estiver em outro plantão, recusar ou não responder em trinta minutos, o pedido passa automaticamente para outros cuidadores, sem pagar de novo.';
    if (['accepted','arrived','in_progress'].includes(o.status)) return 'Aqui você acompanha o plantão, vê o cuidador, conversa pelo app e confere remédios, relatório e sinais vitais. Em emergência, o cuidador pode acionar o SOS Família e, com risco de vida, ligue cento e noventa e dois, SAMU.';
    return 'Esta tela mostra os detalhes do plantão, pagamento, cuidador, remédios cadastrados, relatório e avaliação.';
  }
  const byTab = {
    home:'Você está no início. O botão vermelho grande pede cuidador. Abaixo ficam seus pedidos ativos, produtos da nossa lojinha em rodízio e seus favoritos.',
    order:'Aqui você pede o cuidador. Escolha casa ou hospital, data e turno, nível do idoso, endereço e pagamento. Se quiser, cadastre o lembrete de remédio, que é opcional. Primeiro paga, depois o chamado libera.',
    orders:'Aqui ficam todos os seus pedidos: aguardando pagamento, buscando cuidador, em andamento, concluídos e cancelados.',
    delivery:'Na aba Entrega você pede moto/carro e encomenda. Para comprar de farmácia, mercado, padaria e outras lojas, toque no botão roxo Lojas de entrega na tela inicial, escolha a loja e veja os produtos. Você paga antes por Pix ou cartão.',
    tutorial:'Este é o tutorial. Ele explica passo a passo como pedir cuidador, pagar e acompanhar o plantão.',
    shop:'Esta é a lojinha da Prepara Téc, com utensílios de cuidado do idoso. Adicione ao carrinho. Buscar na loja não tem taxa e você agenda dia e horário. Na entrega, a taxa pela distância aparece antes de pagar.',
    reports:'Aqui ficam os relatórios e sinais vitais dos plantões concluídos.',
    messages:'Aqui você conversa com o cuidador pelo app, sem mostrar telefone.',
    account:'Aqui ficam seus dados, cartão salvo e configurações da conta.',
  };
  return byTab[A.tab] || byTab.home;
}
A.voiceExplainScreen = function(){ speakHelp(voiceScreenExplanation()); };
function voiceAnswerFor(q){
  const t = String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const has = (...words) => words.some(w => t.includes(w));
  if (has('favorito','outro plantao','nao aceitar','recusar')) return 'Se você pedir seu cuidador favorito, ele recebe primeiro depois do pagamento. Se ele já estiver em outro plantão neste horário, recusar, estiver indisponível ou não responder em trinta minutos, o pedido passa automaticamente para outros cuidadores. Você não precisa fazer outro pedido nem pagar de novo.';
  if (has('remedio','medicamento','dose')) return 'O lembrete de remédio é opcional. No pedido ou na tela do plantão, escreva o medicamento, a dose se quiser, e o horário. No horário, o cuidador recebe o aviso e, depois de dar, toca em Marcar como dado. Você vê a confirmação no app. Confira sempre nome e dose com a receita.';
  if (has('pix','cartao','pagar','pagamento','parcel')) return 'Você paga antes, por Pix ou cartão, aqui dentro do CuidaGo. No Pix, o QR Code e o copia e cola aparecem na tela. No cartão, preencha uma vez e ele pode ficar salvo para pagar com um toque. Se o cartão for negado, aparece a faixa vermelha e você pode tentar outro cartão ou Pix.';
  if (has('lojinha','loja','comprar','fralda','buscar','retirar','entrega da loja')) return 'Na lojinha da Prepara Téc você compra utensílios de cuidado do idoso. Adicione ao carrinho e pague Pix ou cartão. Buscar na loja não tem taxa: escolha dia e horário e, se quiser, toque no botão de WhatsApp com a mensagem pronta. Se escolher entrega, a taxa calculada pela localidade e distância aparece antes de pagar.';
  if (has('emergencia','sos','samu','queda','falta de ar')) return 'Com risco de vida, ligue cento e noventa e dois, SAMU. Durante o plantão, o cuidador tem o botão SOS Família liberado a qualquer momento, mesmo fora da casa. Quando ele aciona, sua tela fica vermelha e toca o alarme.';
  if (has('cancelar','estorno','credito')) return 'Para cancelar, abra o pedido. A tela mostra antes quanto volta como estorno ou crédito no app. Se nenhum cuidador aceitar, você escolhe estorno ou crédito. O crédito salvo abate automaticamente do próximo pagamento.';
  if (has('preco','valor','quanto custa','tabela')) return 'O preço aparece antes de pagar e muda conforme casa ou hospital, nível do idoso, dia, noite ou vinte e quatro horas. Feriado pode ter acréscimo mostrado na tela. Você só paga depois de ver o valor final.';
  if (has('endereco','hospital','upa','casa')) return 'No pedido, primeiro escolha casa ou hospital. Depois digite o endereço ou o nome do hospital e toque na opção certa que aparece. Confira número, bairro e cidade antes de pagar.';
  if (has('data','turno','12','24','noite','dia')) return 'O plantão de doze horas é dia, das sete às dezenove, ou noite, das dezenove às sete. No de vinte e quatro horas, você escolhe entrar agora com vinte e quatro cheias, entrar agora proporcional até às sete, ou agendar das sete às sete.';
  if (has('acompanhar','filho','familia','codigo')) return 'Na tela do plantão, em Acompanhamento da família, gere um código e envie para outro filho ou familiar. Quem entra com o código só vê localização, relatório e sinais vitais. Não cancela nem paga.';
  if (has('entrega','farmacia','mercado','moto','carro')) return 'Para comprar de farmácia, mercado, padaria ou outra loja, toque no botão roxo Lojas de entrega na tela inicial e escolha a loja. Moto, carro e encomenda ficam no botão Pedir carro ou moto e na aba Entrega. Pague antes por Pix ou cartão. Idoso só viaja de carro, nunca de moto.';
  if (has('cadastro','login','senha','entrar')) return 'Entre como cliente e família com seu e-mail e senha. Se esqueceu a senha, toque em esqueci minha senha na tela de entrada e siga o código enviado.';
  if (has('pedir','cuidador','plantao','como funciona')) return 'Toque em Pedir cuidador. Escolha casa ou hospital, data e turno, como está o idoso, endereço e pagamento. Pague Pix ou cartão. Confirmando o pagamento, o chamado libera para os cuidadores e você acompanha tudo no app.';
  return 'Posso ajudar com pedir cuidador, pagamento Pix ou cartão, favorito, remédio, lojinha, entrega, cancelamento e emergência. Toque numa pergunta pronta ou fale de outro jeito, por exemplo: como pago no Pix?';
}
A.voiceAsk = function(key){
  const questions = { pedir:'Como peço um cuidador?', pagamento:'Como pago Pix ou cartão?',
    favorito:'E se meu favorito estiver em outro plantão?', remedio:'Como funciona o remédio?',
    lojinha:'Como compro na lojinha?', emergencia:'Emergência: o que faço?' };
  A.voiceHelpQuestion = questions[key] || key;
  speakHelp(voiceAnswerFor(A.voiceHelpQuestion));
};
A.voiceAskTyped = function(){
  const el = document.getElementById('voice-help-q');
  A.voiceHelpQuestion = el ? el.value.trim() : '';
  if (!A.voiceHelpQuestion) { speakHelp('Digite sua dúvida ou toque em Falar minha dúvida.'); return; }
  speakHelp(voiceAnswerFor(A.voiceHelpQuestion));
};
A.voiceListen = function(){
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) { speakHelp('Neste aparelho o microfone de dúvida não está disponível. Digite a dúvida ou toque numa pergunta pronta.'); return; }
  try {
    const rec = new Rec();
    rec.lang = 'pt-BR'; rec.interimResults = false; rec.maxAlternatives = 1;
    A.voiceListening = true; render();
    rec.onresult = (event) => {
      const text = event.results && event.results[0] && event.results[0][0] ? event.results[0][0].transcript : '';
      A.voiceListening = false; A.voiceHelpQuestion = text;
      speakHelp(text ? voiceAnswerFor(text) : 'Não consegui ouvir. Fale de novo, perto do celular.');
    };
    rec.onerror = () => { A.voiceListening = false; speakHelp('Não consegui ouvir agora. Confira a permissão do microfone ou digite sua dúvida.'); };
    rec.onend = () => { if (A.voiceListening) { A.voiceListening = false; render(); } };
    rec.start();
  } catch(e) {
    A.voiceListening = false;
    speakHelp('Não consegui abrir o microfone. Digite sua dúvida ou toque numa pergunta pronta.');
  }
};
function statusPill(st){
  const map = { awaiting_payment:['red','Aguardando pagamento'], pending:['grey','Pago · buscando profissional'], no_caregiver:['red','Sem profissional — escolha estorno ou crédito'], expired_unpaid:['red','Expirado — conferir pagamento'], accepted:['blue','Confirmado'], arrived:['blue','Chegou'], in_progress:['green','Em andamento'], completed:['green','Concluído'], cancelled:['red','Cancelado'] };
  const m = map[st] || ['grey', st];
  return `<span class="pill ${m[0]}">${m[1]}</span>`;
}
const levelLabel = l => ({independente:'Independente', semi:'Semi-dependente', dependente:'Dependente'})[l] || l || '—';
const placeLabel = p => p === 'hospital' ? 'Hospital' : 'Em casa';
const isCleanerUser = u => !!(u && u.role === 'caregiver' && u.professionalType === 'cleaner');
const isCleaning = o => !!(o && o.serviceType === 'cleaning');
const cleaningSizeLabel = k => ({small:'Casa pequena',medium:'Casa média',large:'Casa grande'})[k] || 'Casa';
const cleaningPrices = () => (A.settings && A.settings.cleaning) || {small:200,medium:250,large:320};


/* Contador de visitas (Bruno 2026-12-22): numero REAL contado pelo servidor
   desde a instalacao do contador. Nada de numero inventado/inflado.
   Conta 1 visita por abertura (sessao do navegador). Na pagina publica o
   numero so aparece ao chegar a 500 visitas reais (metrica combinada
   com Bruno); ate la ele fica so na Gestora, pra numero baixo nao espantar
   cliente nem parecer app parado. */
/* Destaque maximo (Bruno 2027-01-01): selo grande pulsante, numero real,
   total + hoje, sem teto. Abaixo de 500 continua oculto (regra anterior). */
function visitBadgeInner(n){
  const t = Number(A.visitToday) || 0;
  return `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 0 rgba(34,197,94,.7);animation:cgPulse 1.4s infinite;vertical-align:middle;margin-right:8px"></span><span style="font-size:1.7rem;font-weight:900;vertical-align:middle">${n.toLocaleString('pt-BR')}</span> <span style="font-weight:800;vertical-align:middle">visitas ao CuidaGo</span>${t?`<div style="font-size:.95rem;font-weight:700;opacity:.95;margin-top:2px">🔥 ${t.toLocaleString('pt-BR')} ${t===1?'visita':'visitas'} só hoje — o movimento está crescendo!</div>`:''}<style>@keyframes cgPulse{0%{box-shadow:0 0 0 0 rgba(34,197,94,.7)}70%{box-shadow:0 0 0 14px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}</style>`;
}
const VISIT_BADGE_STYLE='text-align:center;margin:16px 0;padding:16px 14px;border-radius:18px;background:linear-gradient(135deg,#0b3d91,#0ea5e9 55%,#16a34a);color:#fff;box-shadow:0 10px 28px rgba(11,61,145,.35);border:2px solid rgba(255,255,255,.35)';
function visitCounterHtml(){
  const n = Number(A.visitTotal) || 0;
  const show = n >= 500;
  return `<div class="visit-counter-slot" role="status" aria-label="Contador de visitas" style="${VISIT_BADGE_STYLE};${show?'':'display:none'}">${show?visitBadgeInner(n):''}</div>`;
}
function paintVisitCounters(){
  const n = Number(A.visitTotal) || 0;
  document.querySelectorAll('.visit-counter-slot').forEach(el=>{
    if (n >= 500) { el.innerHTML = visitBadgeInner(n); el.style.display=''; }
    else { el.innerHTML=''; el.style.display='none'; }
  });
}
/* Origem DESTA visita (Bruno 2026-12-23): sinal fresco primeiro — marca no
   link, depois site de onde clicou (Google/Instagram/Facebook), so entao a
   marca guardada de visita antiga. Assim quem volta direto nao continua
   contando como Instagram para sempre. */
function visitOriginNow(){
  try {
    const q = new URLSearchParams(location.search);
    const tagged = q.get('ref') || q.get('utm_source') || q.get('origem');
    if (tagged) return tagged.slice(0, 80);
    if (q.get('gclid')) return 'google';
    if (q.get('fbclid')) return 'facebook';
    if (document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./,'');
      if (host && !/cuidagoapp\.com\.br|onrender\.com/.test(host)) return 'site: ' + host;
    }
    const saved = localStorage.getItem('cuidago_origin');
    if (saved) return saved;
  } catch(e){}
  return 'direto';
}
function visitReferrerHost(){
  try {
    if (document.referrer) return new URL(document.referrer).hostname.replace(/^www\./,'');
  } catch(e){}
  return '';
}
async function registerVisit(){
  try {
    let counted = false;
    try { counted = sessionStorage.getItem('cuidago_visit_counted') === '1'; } catch(e){}
    const origin = visitOriginNow();
    const isManager = !!(A.user && A.user.role === 'manager'); // abertura da Gestora nao conta
    const data = (counted || isManager)
      ? await api('GET','/visits')
      : await api('POST','/visits',{ page:'app', origin, referrer: visitReferrerHost() });
    if (!counted) { try { sessionStorage.setItem('cuidago_visit_counted','1'); } catch(e){} }
    if (data && typeof data.total === 'number') { A.visitTotal = data.total; A.visitToday = data.today; paintVisitCounters(); }
  } catch(e){}
}

/* Entrada na pagina de cada perfil (Bruno 2026-12-23): conta 1x por sessao
   em cada pagina (cliente, cuidador, faxineiro, motoqueiro/motorista,
   loja/farmacia) pra Gestora mostrar de onde vem o interesse. */
async function registerRolePageVisit(role, page){
  if (A.user && A.user.role === 'manager') return; // Gestora nao conta
  if (!['family','caregiver','cleaner','transport','pharmacy','rental','company','worker'].includes(role)) return;
  try {
    const key = 'cuidago_role_visit_' + role + (page ? '_' + page : '');
    try { if (sessionStorage.getItem(key) === '1') return; sessionStorage.setItem(key,'1'); } catch(e){}
    await api('POST','/visits/role',{ role, page: page || 'role-card', origin: visitOriginNow(), referrer: visitReferrerHost() });
  } catch(e){}
}
/* Origem em linguagem clara pra Gestora (Bruno 2026-12-23): nada de codigo
   interno nem endereco tecnico na tela dele. */
function visitOriginLabel(k){
  const t = String(k||'').toLowerCase();
  if (t.includes('instagram')) return '📷 Instagram';
  if (t.includes('whatsapp')) return '💬 WhatsApp';
  if (t.includes('panfleto') || t.includes('qr')) return '📄 Panfleto / QR code';
  if (t.includes('google')) return '🔎 Google (pesquisa)';
  if (t.includes('facebook')) return '👍 Facebook';
  if (t.includes('tiktok')) return '🎵 TikTok';
  if (t.includes('youtube')) return '▶️ YouTube';
  if (t.includes('telegram')) return '✈️ Telegram';
  if (t === 'direto' || !t) return '🔗 Direto (abriu o CuidaGo sem vir de rede social)';
  if (t.includes('outro site') || t.startsWith('site:')) return '🌐 Outro site';
  return '🔗 Link compartilhado (sem marca de onde veio)';
}

/* ---------- role chooser ---------- */
function viewRole(){
  const card = (role, icon, title, desc) => `<button class="role-card" onclick="A.goRole('${role}')"><span class="role-icon" aria-hidden="true">${icon}</span><span class="role-title">${title}</span><span class="role-desc">${desc}</span></button>`;
  return `<div class="role-head"><div><h1>Bem-vindo(a) ao CuidaGo</h1>
  <p class="muted">Cuidador de idosos, faxina e missões para supermercados e padarias. Escolha como você vai entrar:</p></div>
  <button class="gear-btn" onclick="A.goRole('manager')" aria-label="Configurações" title="Configurações">⚙️</button></div>
  ${installButtonHtml()}
  ${visitCounterHtml()}
  <div class="role-grid">
    ${card('family','👵','Sou cliente / família','Peça cuidador ou faxina, compre na loja e chame carro.')}
    ${card('caregiver','💙','Sou cuidador(a)','Receba pedidos de plantão e ganhe por plantão.')}
    ${card('cleaner','🧹','Sou faxineiro(a)','Receba pedidos de faxina e ganhe por serviço.')}
    ${card('transport','🛵🚗','Sou motorista / motoqueiro','Entregas e transporte em qualquer cidade.')}
    ${card('pharmacy','💊','Sou loja / farmácia','Venda pelo app com entrega própria ou CuidaGo.')}
    ${card('rental','🛏️','Locações — camas e utensílios','Alugue cama hospitalar, cadeira de rodas e utensílios. Você põe seu preço; a família paga antes.') }
    ${card('company','🛒','Mercados / Empresas','Supermercado, padaria, farmácia, restaurante ou outra empresa: lance missão (empacotador, caixa, repositor…), veja profissionais cadastrados, pague antes e chame pelo celular.') }
    ${card('worker','🧺','Sou trabalhador(a)','Aceite missões já pagas de supermercados e padarias: empacotador, caixa, repositor, faxina, estoquista.') }
  </div>`;
}

/* Troca obrigatória após senha provisória (Bruno 2026-12-22): entrou com
   a provisória, cria a senha nova na hora antes de usar o app. */
function viewChangePassword(){
  const first = String((A.user && A.user.name) || '').trim().split(/\s+/)[0];
  return `<h1>🔑 Crie sua senha nova${first ? ', ' + esc(first) : ''}</h1>${banner()}
  <div class="card">
    <p>Você entrou com uma <b>senha provisória</b>. Para sua segurança, crie agora a sua senha definitiva — é rapidinho e só você vai saber.</p>
    <form onsubmit="return A.submitChangePassword(event)">
      <label>Senha provisória (a que você usou para entrar)</label>
      <input name="currentPassword" type="password" required placeholder="••••••••" autocomplete="current-password">
      <label>Sua nova senha</label>
      <input name="newPassword" type="password" required minlength="6" placeholder="Mínimo 6 caracteres, letras e números" autocomplete="new-password">
      <label>Repita a nova senha</label>
      <input name="confirmPassword" type="password" required minlength="6" placeholder="Repita a nova senha" autocomplete="new-password">
      <button class="btn btn-green" type="submit">Salvar minha senha e entrar</button>
    </form>
    <button class="btn btn-ghost" onclick="A.logout()">Sair</button>
  </div>`;
}
A.submitChangePassword = async function(ev){
  ev.preventDefault(); A.err=''; A.msg='';
  const f = new FormData(ev.target);
  const newPassword = String(f.get('newPassword') || '');
  if (newPassword !== String(f.get('confirmPassword') || '')) { A.err='A nova senha e a repetição não são iguais. Confira e tente de novo.'; render(); return false; }
  try {
    const data = await api('POST','/auth/change-password',{currentPassword:f.get('currentPassword'),newPassword});
    A.user = data.user || A.user; A.user.mustChangePassword = false;
    cacheUserSnapshot(A.user);
    A.msg = '✅ Senha criada! Agora é só usar o CuidaGo.';
    A.screen = 'app'; A.tab = 'home';
    render();
    await loadCommon(); startPolling(); initPush().then(()=>{ autoEnableAlerts(true); render(); });
    render();
  } catch(e){ A.err = e.message; render(); }
  return false;
};

/* ---------- auth ---------- */

function pushPasswordBannerHtml(){
  const r=A.pushPassword; if(!r||A.user) return '';
  return `<div class="card" style="border:3px solid #dc2626;background:#fee2e2;text-align:center">
    <h3 class="blink-slow" style="margin:0;color:#b91c1c">🔑 ${r.kind==='senha'?'Essa é sua nova senha':'Seu código'} do CuidaGo</h3>
    <p style="font-size:38px;font-weight:800;letter-spacing:5px;margin:10px 0">${esc(r.value)}</p>
    <button type="button" class="btn btn-green" onclick="A.copyPushPassword()">📋 Copiar ${r.kind==='senha'?'a senha':'o código'}</button>
    <p class="small muted">${r.kind==='senha'?'O campo de senha abaixo já está preenchido: confira seu e-mail e toque em Entrar. Ao entrar, o app pede para criar sua senha definitiva.':'O código abaixo já está preenchido: crie sua senha nova e toque em Redefinir senha.'}</p>
  </div>`;
}
A.copyPushPassword = async function(){
  const r=A.pushPassword; if(!r) return;
  try { await navigator.clipboard.writeText(r.value); A.msg='✅ Copiado! Agora é só entrar/criar sua senha nova.'; A.err=''; }
  catch(e){ A.err='Não consegui copiar sozinho — anote o número grande aí em cima: '+r.value; }
  render();
};
/* Entrar com Google (Bruno 2026-12-22): para todos os papéis, gratuito.
   Conta existente entra direto; conta nova completa o cadastro do papel
   com os documentos obrigatórios, nome/e-mail já preenchidos. */
function googleButtonHtml(label){
  return `<button type="button" class="btn" style="background:#fff;color:#1f2937;border:2px solid #d1d5db;font-weight:700" onclick="A.googleLogin()"><span style="font-weight:900;color:#4285f4">G</span> ${esc(label||'Entrar com Google')}</button>`;
}
A.googleLogin = function(){
  const role = ['family','caregiver','cleaner','transport','pharmacy','rental','company','worker'].includes(A.authRole) ? A.authRole : 'family';
  location.href = '/api/auth/google/start?role=' + encodeURIComponent(role);
};
/* Cadastro pelo Google (Bruno 2026-12-23): a pessoa escolhe o tipo e cai
   nas documentações daquele tipo, sem criar senha nem pergunta de segurança. */
A.googleChooseRole = function(role){
  const form = document.getElementById('reg-form');
  if (form) { const f = new FormData(form);
    A.googleSignupDraft = { name:f.get('name')||'', phone:f.get('phone')||'', cpf:f.get('cpf')||'' }; }
  stopLiveSelfie('registration'); A.registrationSelfie = null;
  A.authRole = role; A.authMode = 'register'; A.err='';
  A.termsText=''; loadTerms(role).then(()=>render()); render();
};
function googleRoleChooserHtml(current){
  const roles=[['family','👨‍👩‍👧 Cliente / família'],['caregiver','🧑‍⚕️ Cuidador(a)'],['cleaner','🧹 Faxineiro(a)'],['transport','🚗🛵 Motorista / motoqueiro'],['pharmacy','🏪 Loja / farmácia'],['rental','🛏️ Locador de cama hospitalar'],['company','🛒 Mercado / empresa'],['worker','🧺 Trabalhador de missões']];
  return `<div class="card"><h3 style="margin-top:0">Você vai entrar como quê?</h3>
    <p class="small muted">Escolha o tipo abaixo e complete as documentações dele. Não precisa criar senha: depois você entra sempre em "Já tem conta? Entre com o Google".</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${roles.map(([r,label])=>`<button type="button" class="btn ${r===current?'btn-blue':'btn-ghost'}" onclick="A.googleChooseRole('${r}')">${label}</button>`).join('')}</div></div>`;
}
async function handleGoogleReturn(){
  try {
    const params = new URLSearchParams(location.search);
    const gErr = params.get('google_erro'), gCode = params.get('google_code'), gSignup = params.get('google_signup');
    if (!gErr && !gCode && !gSignup) {
      try{ const saved=JSON.parse(sessionStorage.getItem('cuidago_google_signup')||'null');
        if(saved && saved.code){ const d=await api('POST','/auth/google/exchange',{code:saved.code});
          if(d.kind==='signup'){ A.googleSignup={code:saved.code,email:d.email||saved.email||'',name:d.name||saved.name||''}; A.authRole=d.role||saved.role||'family'; A.authMode='register'; A.screen='auth'; A.msg='✅ Conta Google confirmada! Complete as documentações abaixo — sem criar senha.'; A.termsText=''; loadTerms(A.authRole).then(()=>render()); render(); return true; } }
      }catch(e){ try{sessionStorage.removeItem('cuidago_google_signup')}catch(_){} }
      return false; }
    history.replaceState(null,'',location.pathname);
    if (gErr) {
      A.err = gErr==='nao_configurado' ? 'O "Entrar com Google" ainda está sendo ligado pela Prepara Téc. Entre com e-mail e senha por enquanto.'
        : gErr==='access_denied' ? 'Você cancelou a escolha da conta Google. Toque em Entrar com Google e escolha sua conta para continuar.'
        : gErr==='sessao_expirada' ? 'O acesso pelo Google demorou e venceu. Toque em Entrar com Google de novo.'
        : gErr==='conta_desativada' ? 'Esta conta Google está ligada a um cadastro desativado no CuidaGo. Fale com a Prepara Téc.'
        : 'Não consegui entrar pelo Google agora ('+gErr+'). Tente de novo ou entre com e-mail e senha.';
      A.screen='auth'; A.authMode='login'; A.termsText=''; loadTerms(A.authRole).then(()=>render()); render(); return true;
    }
    const data = await api('POST','/auth/google/exchange',{code:gCode||gSignup});
    if (data.kind==='login') { await afterLogin(data); A.msg='✅ Você entrou com sua conta Google.'; render(); return true; }
    A.googleSignup = { code:gSignup, email:data.email||'', name:data.name||'' };
    try{ sessionStorage.setItem('cuidago_google_signup', JSON.stringify({code:gSignup,email:data.email||'',name:data.name||'',role:data.role||'family'})); }catch(e){}
    if (data.role) A.authRole = data.role;
    A.authMode = 'register'; A.screen='auth'; A.termsText=''; loadTerms(A.authRole).then(()=>render());
    A.msg = '✅ Conta Google confirmada! Escolha seu tipo e complete as documentações abaixo — sem criar senha.';
    render(); return true;
  } catch(e){ A.err = e.message || 'Não consegui entrar pelo Google agora.'; A.screen='auth'; A.termsText=''; loadTerms(A.authRole).then(()=>render()); render(); return true; }
}
function viewAuth(){
  const role = A.authRole, mode = A.authMode;
  const title = ({family:'Cliente / família',caregiver:'Cuidador(a)',cleaner:'Faxineiro(a)',transport:'Motorista / motoqueiro',courier:'Motorista / motoqueiro',driver:'Motorista / motoqueiro',pharmacy:'Loja / farmácia',rental:'Locações — camas e utensílios',company:'Mercados / Empresas — Missões 5x2',worker:'Trabalhador(a) — Missões 5x2',manager:'Gestora'})[role] || 'Gestora';
  let h = `<button class="btn btn-ghost btn-sm" onclick="A.backToRole()">← Voltar</button><h1>${title}</h1>${banner()}${pushPasswordBannerHtml()}`;
  if (role === 'manager') {
    if (!A.managerSetupNeeded && mode === 'managerForgot') {
      h += `<p class="muted">Recupere a senha sem apagar nenhum dado. O código secreto é o valor que você mesmo criou no Render em <b>MANAGER_RECOVERY_SECRET</b>; ele funciona uma única vez.</p>`;
      if (A.managerEmailHint) h += `<div class="ok">E-mail cadastrado: <b>${esc(A.managerEmailHint)}</b> — digite esse e-mail completo no campo abaixo.</div>`;
      if (A.managerRecoveryConfigured === false) {
        h += `<div class="err"><b>Primeiro ative a recuperação no Render:</b><br>1. Abra o serviço <b>cuidago</b> → <b>Environment</b>.<br>2. Toque em <b>Add variable</b>.<br>3. Em NAME escreva <b>MANAGER_RECOVERY_SECRET</b>.<br>4. Em VALUE invente um código secreto só seu, com pelo menos 12 caracteres. Não use a senha nova e não mande esse código no chat.<br>5. Salve, espere o app reiniciar e volte nesta tela.</div>
        <button class="btn btn-blue" onclick="A.refreshManagerRecovery()">Já salvei no Render — conferir</button>`;
      } else if (A.managerRecoveryConfigured === true) {
        h += `<div class="ok">Recuperação ativada no Render. Digite abaixo o mesmo código secreto que você salvou lá.</div>`;
      } else {
        h += `<p class="muted">Conferindo se a recuperação já foi ativada no Render…</p>`;
      }
      h += `<form onsubmit="return A.submitManagerRecovery(event)">
        <label>E-mail cadastrado da Gestora</label><input name="email" type="email" required value="${esc(A.managerEmail||'')}" placeholder="voce@email.com" autocomplete="username">
        <label>Código secreto do Render</label><input name="recoverySecret" type="password" required minlength="12" placeholder="O código que você salvou no Render" autocomplete="off">
        <label>Nova senha da Gestora</label><input name="newPassword" type="password" required minlength="8" placeholder="Pelo menos 8 caracteres" autocomplete="new-password">
        <label>Repita a nova senha</label><input name="confirmPassword" type="password" required minlength="8" placeholder="Repita a nova senha" autocomplete="new-password">
        <button class="btn btn-green" type="submit">Redefinir senha da Gestora</button>
      </form>
      <button class="btn btn-ghost" onclick="A.setAuthMode('login')">Voltar ao login da Gestora</button>`;
      return h;
    }
    h += `<p class="muted">${A.managerSetupNeeded ? 'Primeiro acesso: crie a conta da Gestora.' : 'Entre com o e-mail e a senha da Gestora.'}</p>
    <form onsubmit="return A.submitManagerAuth(event)">
      <label>Nome ${A.managerSetupNeeded?'(primeiro acesso)':''}</label>
      ${A.managerSetupNeeded?'<input name="name" required placeholder="Seu nome">':''}
      <label>E-mail</label><input name="email" type="email" required value="${esc(A.managerEmail||'')}" placeholder="voce@email.com" autocomplete="username">
      <label>Senha</label><input name="password" type="password" required minlength="6" placeholder="••••••••" autocomplete="current-password">
      <button class="btn btn-blue" type="submit">${A.managerSetupNeeded?'Criar conta da Gestora':'Entrar'}</button>
    </form>`;
    if (!A.managerSetupNeeded) h += `<button class="btn btn-ghost" onclick="A.setAuthMode('managerForgot')">Esqueci a senha da Gestora</button>`;
    return h;
  }
  if (mode === 'login') {
    h += `<form onsubmit="return A.submitLogin(event)">
      <label>E-mail</label><input name="email" type="email" required placeholder="voce@email.com" value="${esc(A.pushPassword&&A.pushPassword.email||'')}">
      <label>Senha</label><input name="password" type="password" required placeholder="••••••••" value="${esc(A.pushPassword&&A.pushPassword.kind==='senha'?A.pushPassword.value:'')}">
      <button class="btn btn-blue" type="submit">Entrar</button>
    </form>
    ${googleButtonHtml('Já tem conta? Entre com o Google')}
    <button class="btn btn-ghost" onclick="A.setAuthMode('register')">Criar minha conta</button>
    <button class="btn" style="background:#fef3c7;color:#92400e;border:2px solid #f59e0b;font-weight:800;font-size:17px" onclick="A.setAuthMode('forgot')">🔑 Esqueci minha senha</button>
    <p class="small muted" style="text-align:center">Esqueceu a senha? Toque aí: você recebe um <b>código automático</b> no celular/e-mail e cria a senha nova na hora, igual Uber e 99.</p>`;
  } else if (mode === 'forgot') {
    h += `<div class="card" style="border:2px solid #f59e0b;background:#fffbeb">
      <h3 style="margin-top:0">🔑 Esqueceu a senha? É rapidinho, igual Uber e 99:</h3>
      <p class="small" style="margin:4px 0"><b>1.</b> Digite seu e-mail abaixo e toque em <b>Enviar código</b>.<br>
      <b>2.</b> Você recebe um <b>código de 6 números automático</b> — no alerta do seu celular e no seu e-mail.<br>
      <b>3.</b> Digite o código e crie sua senha nova. Pronto, já entra.</p>
      <p class="small muted" style="margin:4px 0">O código vale 15 minutos. Ninguém fica sem acesso: se o código não chegar, responda sua pergunta de segurança aqui embaixo; se esquecer a resposta secreta, volte para o código.</p>
    </div>
    <form onsubmit="return A.submitForgot(event)">
      <label>E-mail</label><input name="email" id="forgot-email" type="email" required value="${esc(A.pushPassword&&A.pushPassword.email||'')}">
      <button class="btn btn-blue" type="submit">Enviar código</button>
    </form>
    <div id="forgot-code"></div>
    <div class="card">
      <h3>🔑 Ou responda sua pergunta de segurança</h3>
      <p class="small muted">A pergunta que você definiu no cadastro. Respondendo certo, você cria a senha nova na hora — sem código e sem depender de ninguém. <b>Esqueceu a resposta secreta?</b> Sem problema: use o código automático aqui em cima.</p>
      <div id="forgot-question-box">
        <button type="button" class="btn btn-green" onclick="A.loadSecurityQuestion()">Responder minha pergunta de segurança</button>
      </div>
    </div>
    <form onsubmit="return A.submitReset(event)" class="${A.pushPassword&&A.pushPassword.kind==='codigo'?'':'hidden'}" id="reset-form">
      <label>Código</label><input name="code" required placeholder="Código recebido" value="${esc(A.pushPassword&&A.pushPassword.kind==='codigo'?A.pushPassword.value:'')}">
      <label>Nova senha</label><input name="newPassword" type="password" required minlength="6">
      <button class="btn btn-green" type="submit">Redefinir senha</button>
    </form>
    <button class="btn btn-ghost" onclick="A.setAuthMode('login')">Voltar ao login</button>`;
  } else {
    if (['worker','caregiver','transport','family'].includes(role)) h += visitCounterHtml();
    h += `${A.googleSignup ? `<div class="ok">✅ <b>Conta Google confirmada:</b> ${esc(A.googleSignup.email)}. Complete o cadastro abaixo com os documentos obrigatórios do seu tipo — sem criar senha. Depois você entra sempre em "Já tem conta? Entre com o Google".</div>${googleRoleChooserHtml(role)}` : googleButtonHtml('Primeiro acesso? Cadastre-se com o Google')}
    <form onsubmit="return A.submitRegister(event)" id="reg-form">
      <label>Nome completo</label><input name="name" required placeholder="Seu nome completo" value="${esc((A.googleSignupDraft&&A.googleSignupDraft.name)||(A.googleSignup&&A.googleSignup.name)||'')}">
      <label>E-mail${A.googleSignup?' (da sua conta Google)':''}</label><input name="email" type="email" required placeholder="voce@email.com" ${A.googleSignup?'readonly':''} value="${esc((A.googleSignup&&A.googleSignup.email)||'')}">
      <label>Telefone (WhatsApp)</label><input name="phone" type="tel" required placeholder="(31) 99999-9999" value="${esc((A.googleSignupDraft&&A.googleSignupDraft.phone)||'')}">
      ${role==='company'
        ? `<label>CPF do responsável (opcional)</label><input name="cpf" placeholder="000.000.000-00" value="${esc((A.googleSignupDraft&&A.googleSignupDraft.cpf)||'')}">`
        : `<label>CPF</label><input name="cpf" required placeholder="000.000.000-00" value="${esc((A.googleSignupDraft&&A.googleSignupDraft.cpf)||'')}">`}
      ${A.googleSignup ? '<div class="ok">🔑 <b>Sem senha:</b> seu acesso é pela conta Google confirmada acima. Não precisa criar senha nem pergunta de segurança.</div>' : `
      <label>Senha</label><input name="password" type="password" required minlength="6" placeholder="Mínimo 6 caracteres">
      <label>Pergunta de segurança <span class="pill red">obrigatório</span></label>
      <input name="securityQuestion" required maxlength="140" list="security-question-options" placeholder="Ex.: Qual o nome da sua mãe?">
      <datalist id="security-question-options">
        <option value="Qual o nome da sua mãe?"></option>
        <option value="Em que cidade você nasceu?"></option>
        <option value="Qual o nome do seu primeiro animal de estimação?"></option>
        <option value="Qual era o nome da sua primeira escola?"></option>
        <option value="Qual o nome da rua onde você cresceu?"></option>
      </datalist>
      <label>Resposta da pergunta de segurança <span class="pill red">obrigatório</span></label>
      <input name="securityAnswer" required maxlength="140" placeholder="Só você sabe — guarde bem" autocomplete="off">
      <p class="small muted">🔑 Se um dia esquecer a senha, você responde essa pergunta e cria a senha nova na hora, sozinho(a). A resposta fica guardada protegida, nunca aparece para ninguém.</p>`}
      ${role==='pharmacy'
        ? '<div class="card"><h3 style="margin-top:0">🏪 Loja não tira foto do rosto</h3><p class="small muted">A imagem da sua loja é o <b>logotipo</b> — coloque ele aqui embaixo, no campo do logotipo. Foto do rosto ao vivo é só para cliente, cuidador, faxineiro, motorista e motoqueiro.</p></div>'
        : role==='company'
        ? ''
        : liveSelfieHtml('registration','Foto do rosto ao vivo')}
      ${role==='cleaner' ? `
      <label>Você é mulher ou homem? <span class="pill red">obrigatório</span></label>
      <select name="sex" required>
        <option value="">Selecione…</option>
        <option value="female">👩 Mulher — sou faxineira</option>
        <option value="male">👨 Homem — sou faxineiro</option>
      </select>
      <label>Há quanto tempo você faz faxina?</label>
      <select name="experienceYears" required>
        <option value="">Selecione…</option>
        <option value="0">Menos de 1 ano</option><option value="1">1 ano</option><option value="2">2 anos</option>
        <option value="3">3 anos</option><option value="5">5 anos</option><option value="8">8 anos</option>
        <option value="10">10 anos ou mais</option>
      </select>
      <p class="small muted">✅ <b>Sem certificado:</b> para faxina não pedimos certificado. Só foto do rosto ao vivo e atestado de bons antecedentes conferido.</p>
      <label>Atestado de bons antecedentes <span class="pill red">obrigatório</span></label>
      <input name="backgroundCheck" type="file" accept="image/*,application/pdf,.pdf" required>
      <p class="small muted">Tire o atestado no site da Polícia Civil e envie aqui a <b>foto legível ou o PDF</b>. O app confere na hora se é atestado de antecedentes e se está no seu nome/CPF; documento errado bloqueia o cadastro. <a href="https://www.mg.gov.br/servico/obter-o-atestado-de-antecedentes-criminais" target="_blank" rel="noopener">Abrir o serviço oficial de Minas Gerais</a>.</p>
      <p class="small muted">✅ <b>Liberação imediata:</b> com cadastro e atestado conferido, você já fica online e recebe faxinas, sem esperar aprovação. Transporte de moto/carro até o local é opcional, pelo app.</p>
      <span></span>`
      : role==='caregiver' ? `
      <label>Você é mulher ou homem? <span class="pill red">obrigatório</span></label>
      <select name="sex" required>
        <option value="">Selecione…</option>
        <option value="female">👩 Mulher — sou cuidadora</option>
        <option value="male">👨 Homem — sou cuidador</option>
      </select>
      <p class="small muted">A família pode escolher cuidadora mulher, cuidador homem ou tanto faz. O app chama primeiro quem ela escolheu.</p>
      <label>Há quanto tempo você cuida de idosos?</label>
      <select name="experienceYears" required>
        <option value="">Selecione…</option>
        <option value="0">Menos de 1 ano</option><option value="1">1 ano</option><option value="2">2 anos</option>
        <option value="3">3 anos</option><option value="5">5 anos</option><option value="8">8 anos</option>
        <option value="10">10 anos ou mais</option>
      </select>
      <label>Foto do certificado de cuidador(a) <span class="pill red">obrigatória</span></label>
      <input name="certPhoto" type="file" accept="image/*" required>
      <p class="small muted">Envie a foto inteira e legível do seu certificado. O app confere na hora se é certificado de cuidador(a) e se está no seu nome; foto errada bloqueia o cadastro. Não pedimos data de validade.</p>
      <label>Atestado de bons antecedentes <span class="pill red">obrigatório</span></label>
      <input name="backgroundCheck" type="file" accept="image/*,application/pdf,.pdf" required>
      <p class="small muted">Tire o atestado no site da Polícia Civil e envie aqui a <b>foto legível ou o PDF</b>. O app confere na hora se é atestado de antecedentes e se está no seu nome/CPF; documento errado bloqueia o cadastro. <a href="https://www.mg.gov.br/servico/obter-o-atestado-de-antecedentes-criminais" target="_blank" rel="noopener">Abrir o serviço oficial de Minas Gerais</a>.</p>
      <span></span>`
      : role==='transport' ? `
      <label>Você vai trabalhar com o quê? <span class="pill red">selecione</span></label>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="vehicleMoto" style="width:auto"> <span>🛵 Moto — entregas e transporte do cuidador</span></label>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="vehicleCar" style="width:auto"> <span>🚗 Carro — idoso, cuidador e pacote grande</span></label>
      <p class="small muted">Pode selecionar os dois, se tiver os documentos dos dois veículos.</p>
      <label>Número da CNH</label><input name="cnh" required placeholder="CNH da categoria do seu veículo">
      <label>Foto da CNH <span class="pill red">obrigatória</span></label>
      <input name="cnhPhoto" type="file" accept="image/*,application/pdf,.pdf" required>
      <p class="small muted">Foto inteira e legível da sua CNH. O app confere na hora se é CNH e se nome/CPF/número conferem; foto errada bloqueia o cadastro.</p>
      <label>Cidade onde você atende</label><input name="city" required placeholder="Ex.: Betim" list="cuidago-cidades">
      <label>Placa da moto (se selecionou moto)</label><input name="motoPlate" placeholder="ABC1D23">
      <label>Foto da moto (se selecionou moto)</label><input name="motoPhoto" type="file" accept="image/*">
      <label>Veículo do carro — modelo/cor (se selecionou carro)</label><input name="vehicle" placeholder="Ex.: Onix prata">
      <label>Placa do carro (se selecionou carro)</label><input name="carPlate" placeholder="ABC1D23">
      <label>Atestado de bons antecedentes <span class="pill red">obrigatório</span></label>
      <input name="backgroundCheck" type="file" accept="image/*,application/pdf,.pdf" required>
      <p class="small muted">Tire o atestado no site da Polícia Civil e envie aqui a <b>foto legível ou o PDF</b>. O app confere na hora se é atestado de antecedentes e se está no seu nome/CPF; documento errado bloqueia o cadastro e não fica online. <a href="https://www.mg.gov.br/servico/obter-o-atestado-de-antecedentes-criminais" target="_blank" rel="noopener">Abrir o serviço oficial de Minas Gerais</a>. Só você e a Gestora veem este documento.</p>
      <p class="small muted">✅ <b>Liberação imediata:</b> com cadastro e documentos completos, incluindo o atestado, você já fica online e começa a trabalhar, sem esperar aprovação. Idoso nunca vai de moto — só de carro.</p>`
      : role==='rental' ? `
      <label>Nome da empresa / nome que a família vai ver (opcional)</label><input name="rentalName" placeholder="Ex.: Locações Silva — camas hospitalares">
      <label>Cidade principal</label><input name="city" required placeholder="Ex.: Contagem" list="cuidago-cidades">
      <label>Cidades/bairros onde você entrega, monta e retira <span class="pill red">obrigatório</span></label>
      <input name="rentalAreas" required placeholder="Ex.: Contagem, Betim e BH — Eldorado, Centro, Barreiro">
      <label>Foto do documento (RG ou CNH) <span class="pill red">obrigatória</span></label>
      <input name="docPhoto" type="file" accept="image/*" required>
      <p class="small muted">Envie a foto inteira e legível do seu RG ou CNH. O app confere na hora se é RG/CNH e se está no seu nome/CPF; foto errada bloqueia o cadastro.</p>
      <p class="small muted">🛏️ <b>Como funciona:</b> você cadastra suas camas e utensílios com o preço mensal que <b>você quer receber</b>; o app coloca a taxa por cima no preço da família, sem descontar de você. A família <b>paga primeiro</b> (Pix ou cartão) e só depois você recebe o pedido e o contato. Entrega, montagem e retirada são por sua conta. Seu cadastro passa pela <b>aprovação da Gestora</b> antes de aparecer para a família.</p>`
      : role==='pharmacy' ? `
      <label>Nome da loja / farmácia</label><input name="pharmacyName" required placeholder="Nome da loja">
      <label>Logotipo / foto da loja (aparece na lista para o cliente)</label>
      <input name="storeLogo" type="file" accept="image/*">
      <p class="small muted">Coloque o logotipo ou uma fotinha da sua loja. É assim que o cliente reconhece você na lista de Lojas de entrega. Pode trocar depois na sua conta.</p>
      <label>Tipo da loja</label><select name="storeType"><option value="farmacia">💊 Farmácia</option><option value="mercado">🛒 Supermercado / atacarejo</option><option value="padaria">🥖 Padaria</option><option value="comida">🍔 Comida / restaurante / lanche</option><option value="loja">🏪 Outra loja</option></select>
      <label>CNPJ</label><input name="cnpj" required placeholder="00.000.000/0001-00">
      <label>Responsável</label><input name="responsible" placeholder="Nome do responsável">
      <label>Rua da loja / farmácia</label><input name="phStreet" required placeholder="Rua">
      <div class="row"><div><label>Número</label><input name="phNumber"></div><div><label>Bairro</label><input name="phNeighborhood"></div></div>
      <label>Cidade</label><input name="phCity" required placeholder="Cidade" list="cuidago-cidades">
      <label>Comprovante/cartão do CNPJ ou alvará <span class="pill red">obrigatório</span></label>
      <input name="cnpjDocument" type="file" accept="image/*,application/pdf,.pdf" required>
      <p class="small muted">O app confere na hora se o documento é do CNPJ digitado; documento errado bloqueia o cadastro. Sua loja/farmácia ainda passa pela aprovação da Gestora. Depois você cadastra produtos e preços.</p>`
      : role==='company' ? `
      <label>Nome da empresa</label><input name="companyName" required placeholder="Ex.: Supermercado Bom Preço">
      <label>Tipo da empresa</label><select name="companyType" required>
        <option value="supermercado">🛒 Supermercado / atacarejo</option>
        <option value="padaria">🥖 Padaria</option><option value="casa_repouso">🏡 Casa de repouso / ILPI</option><option value="clinica">🏥 Clínica / hospital</option><option value="farmacia">💊 Farmácia</option><option value="restaurante">🍽️ Restaurante / bar / lanchonete</option><option value="varejo">🏪 Loja / varejo</option><option value="shopping">🛍️ Shopping</option><option value="hotel">🏨 Hotel / motel</option><option value="distribuidora">📦 Distribuidora / depósito</option><option value="pet_shop">🐾 Pet shop</option><option value="academia">🏋️ Academia</option><option value="posto_combustivel">⛽ Posto de combustível</option><option value="acougue">🥩 Açougue</option><option value="empresa_limpeza">🧹 Empresa de limpeza</option><option value="outra">🏢 Outra empresa</option></select>
      <label>CNPJ</label><input name="cnpj" required placeholder="00.000.000/0001-00">
      <label>Responsável</label><input name="responsible" placeholder="Nome do responsável">
      <label>Rua da empresa</label><input name="coStreet" required placeholder="Rua">
      <div class="row"><div><label>Número</label><input name="coNumber"></div><div><label>Bairro</label><input name="coNeighborhood"></div></div>
      <label>Cidade</label><input name="coCity" required placeholder="Cidade" list="cuidago-cidades">
      <div class="row"><div><label>UF</label><input name="coState" maxlength="2" value="MG"></div><div><label>CEP</label><input name="coZip" placeholder="00000-000"></div></div>
      <label>Complemento / referência</label><input name="coComplement" placeholder="Ex.: portaria principal">
      <label>Foto da empresa — logotipo ou fachada <span class="pill red">obrigatória</span></label>
      <input name="companyPhoto" type="file" accept="image/*" required>
      <p class="small muted">É a foto que o trabalhador vê para reconhecer sua empresa e que a Gestora confere na aprovação. Empresa não tira foto do rosto: a imagem dela é o logotipo ou a fachada.</p>
      <label>Comprovante/cartão do CNPJ ou alvará <span class="pill red">obrigatório</span></label>
      <input name="cnpjDocument" type="file" accept="image/*,application/pdf,.pdf" required>
      <p class="small muted">O app confere na hora se o documento é do CNPJ digitado; documento errado bloqueia o cadastro. Sua empresa ainda passa pela aprovação da Gestora antes de lançar missões.</p>
      <p class="small muted">🛒 <b>Como funciona:</b> você lança a missão (função, dia, horário, local e o <b>valor que sua empresa define</b>) e <b>paga antes</b> por Pix ou cartão. Só depois do pagamento o trabalhador vê e aceita pelo celular. O trabalhador recebe o valor mostrado na tela ao lançar a missão, repassado na conclusão.</p>`
      : role==='worker' ? `
      <label>Suas funções / profissões — marque todas que você faz <span class="pill red">obrigatório</span></label>
      <div class="card" style="margin:4px 0 10px">${WORKER_PROFESSIONS.map(([v,l])=>`<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="workerProfessions" value="${v}" style="width:auto"> <span>${l}</span></label>`).join('')}</div>
      <p class="small muted">Pode marcar mais de uma: quem faz caixa e repositor, por exemplo, aparece para a empresa nas duas funções.</p>
      <label>Onde você quer trabalhar? Marque todos os locais <span class="pill red">obrigatório</span></label>
      <div class="card" style="margin:4px 0 10px">${WORKER_PLACES.map(([v,l])=>`<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="workerPlaces" value="${v}" style="width:auto"> <span>${l}</span></label>`).join('')}</div>
      <label>Cidade onde você trabalha</label><input name="city" placeholder="Ex.: Contagem" list="cuidago-cidades">
      <label>Foto/PDF do documento (RG ou CNH) <span class="pill red">obrigatória</span></label>
      <input name="docPhoto" type="file" accept="image/*,application/pdf,.pdf" required>
      <p class="small muted">Envie a foto inteira e legível do seu RG ou CNH (ou o PDF). O app confere na hora se é RG/CNH e se está no seu nome/CPF; documento errado bloqueia o cadastro.</p>
      <p class="small muted">🧺 <b>Como funciona:</b> você só vê missão <b>já paga</b> pela empresa. Aceita pelo celular, comparece, conclui e o repasse cai na sua carteira (Pix imediato; cartão em até 2 dias úteis). Você escolhe quais missões aceitar, sem exclusividade.</p>`
      : `
      <label>Foto do documento (RG ou CNH) <span class="pill red">obrigatória</span></label>
      <input name="docPhoto" type="file" accept="image/*" required>
      <p class="small muted">Envie a foto inteira e legível do seu RG ou CNH. O app confere na hora se é RG/CNH e se está no seu nome/CPF; foto errada bloqueia o cadastro.</p>`}
      <div class="card"><h3>Termos de Uso do CuidaGo ${A.termsVersion?'· versão '+esc(A.termsVersion):''}</h3>
      <details><summary style="cursor:pointer;color:#1e50c8;font-weight:600">Ler os termos</summary>
      <div class="terms-box" id="terms-box" style="margin-top:8px;white-space:pre-wrap">${esc(A.termsText||'Carregando termos…')}</div></details>
      <label style="display:flex;gap:8px;align-items:flex-start;margin-top:10px"><input type="checkbox" name="termsAccepted" required style="width:auto;margin-top:3px"> <span>${termsSummary(role)}</span></label></div>
      <button class="btn btn-blue" type="submit">Criar conta</button>
    </form>
    <button class="btn btn-ghost" onclick="A.setAuthMode('login')">Já tenho conta — Entrar</button>`;
  }
  return h;
}
function termsSummary(role){
  const base='Aceito os Termos de Uso. Entendo que a Prepara Téc/CuidaGo é intermediária (plataforma de tecnologia), sem retirar direitos previstos em lei. ';
  if(role==='transport') return base+'Sei que Pix cai imediato no fim da corrida e cartão cai em até 2 dias úteis. Envio o atestado de bons antecedentes obrigatório e respondo pela minha condução, documentos, multas e acidente causado por mim, e pela mercadoria sob minha guarda da coleta à entrega (extravio, queda ou dano).';
  if(role==='rental') return base+'Sei que cadastro quanto quero receber por mês e o app embute a taxa no preço da família, sem descontar do meu valor. A família paga antes (Pix imediato na entrega confirmada; cartão em até 2 dias úteis) e só depois recebo o pedido e o contato. Entrega, montagem, higiene, manutenção e retirada são minha responsabilidade, e meu cadastro passa pela aprovação da Gestora.';
  if(role==='pharmacy') return base+'Sei que Pix cai imediato na conclusão do pedido e cartão cai em até 2 dias úteis. Cadastro quanto quero receber e o app embute a comissão no preço do cliente, sem descontar do meu valor. Minha loja responde pelo produto, validade, embalagem e nota, e por entregar ao condutor certo conferindo nome/placa/código; depois da coleta, a guarda é do condutor.';
  if(role==='company') return base+'Sei que lanço a missão com o valor que minha empresa define e pago antes (Pix ou cartão); o trabalhador só vê/aceita depois do pagamento confirmado. A forma de trabalho é a que minha empresa oferece e descreve na missão, executada pelo trabalhador autônomo; o CuidaGo só intermedia, registra e processa o pagamento. Ocorrência dentro do trabalho (furto, dano, acidente, conduta) é responsabilidade de quem praticou e, conforme a lei, da minha empresa e/ou do trabalhador — sem excluir responsabilidade legal da plataforma por falha própria dela. Se minha empresa usar a mesma pessoa de forma contínua e direta, a responsabilidade trabalhista dessa contratação é da empresa.';
  if(role==='worker') return base+'Sei que só vejo missão já paga pela empresa, aceito ou recuso livremente pelo celular e recebo o valor mostrado na missão na carteira ao concluir (Pix imediato; cartão em até 2 dias úteis). Sou profissional autônomo, sem vínculo com a Prepara Téc. A forma de trabalho é a que a empresa oferece na missão e a execução é minha; o CuidaGo só intermedia, registra e processa o pagamento. Ocorrência dentro do trabalho (furto, dano, acidente, conduta) é responsabilidade de quem praticou e, conforme a lei, da empresa e/ou minha pelos meus atos — sem excluir responsabilidade legal da plataforma por falha própria dela.';
  if(role==='cleaner') return base+'Sei que Pix cai imediato no fim da faxina e cartão cai em até 2 dias úteis. Respondo pela faxina que eu prestar. Transporte até o local é opcional e escolhido por mim; quem conduz é o motorista/motoqueiro.';
  if(role==='caregiver') return base+'Sei que Pix cai imediato no fim do plantão e cartão cai em até 2 dias úteis. Respondo pelo cuidado que eu prestar. Transporte até o plantão é opcional e escolhido por mim; quem conduz é o motorista/motoqueiro.';
  return base+'Transporte de moto/carro é serviço escolhido por mim e conduzido pelo motorista/motoqueiro; acidente é responsabilidade do condutor/terceiros/seguro. Idoso só de carro.';
}
async function loadTerms(role){
  try { const d = await api('GET','/terms?role='+encodeURIComponent(role||'family')); A.termsText=d.text; A.termsVersion=d.version; A.termsRole=d.role; } catch(e){}
}
A.setAuthMode = function(m){ stopLiveSelfie('registration'); A.authMode=m; if(m==='register'){ A.termsText=''; loadTerms(A.authRole).then(()=>render()); } A.err=''; A.msg=''; render(); if(m==='managerForgot'){ window.scrollTo(0,0); refreshPayStatus().then(()=>{ if(A.screen==='auth'&&A.authRole==='manager') render(); }); } };
A.refreshManagerRecovery = async function(){ A.err=''; A.msg='Conferindo no servidor…'; render(); window.scrollTo(0,0); const s = await refreshPayStatus(); A.msg = s && s.managerRecoveryConfigured ? 'Recuperação ativada. Agora preencha o formulário abaixo.' : ''; if(!s || !s.managerRecoveryConfigured) A.err='Ainda não apareceu como ativada. Confira se salvou a variável MANAGER_RECOVERY_SECRET no serviço cuidago e espere o Render reiniciar.'; render(); window.scrollTo(0,0); };
async function afterLogin(data){
  clearUserState(); // nunca herdar formulario/endereco da conta anterior no aparelho
  saveToken(data.token);
  A.user = data.user;
  A.err=''; A.msg='';
  A.screen = 'app'; A.tab = A.user.role === 'manager' ? 'dashboard' : 'home';
  if (A.user.mustChangePassword && A.user.role !== 'manager') { cacheUserSnapshot(A.user); render(); return; }
  await loadCommon();
  await applyDeepLink();
  startPolling(); initPush().then(()=>{ autoEnableAlerts(true); render(); });
  render();
}
A.submitLogin = async function(ev){
  ev.preventDefault(); A.err=''; A.msg='';
  const f = new FormData(ev.target);
  try { const data = await api('POST','/auth/login',{email:f.get('email'),password:f.get('password')}); await afterLogin(data); }
  catch(e){ A.err = e.message; render(); }
  return false;
};
A.submitRegister = async function(ev){
  ev.preventDefault(); A.err=''; A.msg='';
  const f = new FormData(ev.target);
  const body = { role: A.authRole, name: f.get('name'), email: f.get('email'), phone: f.get('phone'), cpf: f.get('cpf'), password: f.get('password'), securityQuestion: f.get('securityQuestion'), securityAnswer: f.get('securityAnswer'), termsAccepted: !!f.get('termsAccepted'), termsVersion: A.termsVersion };
  try {
    if (!['pharmacy','company'].includes(A.authRole) && (!A.registrationSelfie || !A.registrationSelfie.dataUrl)) throw new Error('Tire a foto do seu rosto agora, pela câmera do app. Foto da galeria não é aceita.');
    if (!body.termsAccepted) throw new Error('É obrigatório ler e aceitar os Termos de Uso.');
    if (!['pharmacy','company'].includes(A.authRole)) { body.photo = A.registrationSelfie.dataUrl; body.identityCapture = A.registrationSelfie.identityCapture; }
    const submitBtn = ev.target.querySelector('button[type="submit"]');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '🔎 Conferindo rosto e documentos…'; }
    if (A.authRole === 'cleaner') {
      const backgroundCheck = f.get('backgroundCheck');
      if (!backgroundCheck || !backgroundCheck.size) throw new Error('Envie a foto ou o PDF do atestado de bons antecedentes para concluir o cadastro.');
      body.backgroundCheck = await documentFileToDataURL(backgroundCheck,'atestado de bons antecedentes');
      body.backgroundCheckName = backgroundCheck.name || 'atestado-bons-antecedentes';
      body.sex = f.get('sex');
      if (!body.sex) throw new Error('Informe se você é mulher ou homem para concluir o cadastro.');
      body.experienceYears = Number(f.get('experienceYears'));
    } else if (A.authRole === 'caregiver') {
      const cert = f.get('certPhoto');
      if (!cert || !cert.size) throw new Error('Envie a foto do seu certificado para concluir o cadastro.');
      body.certPhoto = await documentFileToDataURL(cert,'certificado de cuidador(a)');
      const backgroundCheck = f.get('backgroundCheck');
      if (!backgroundCheck || !backgroundCheck.size) throw new Error('Envie a foto ou o PDF do atestado de bons antecedentes para concluir o cadastro.');
      body.backgroundCheck = await documentFileToDataURL(backgroundCheck,'atestado de bons antecedentes');
      body.backgroundCheckName = backgroundCheck.name || 'atestado-bons-antecedentes';
      body.sex = f.get('sex');
      if (!body.sex) throw new Error('Informe se você é mulher ou homem para concluir o cadastro.');
      body.experienceYears = Number(f.get('experienceYears'));
    } else if (A.authRole === 'transport') {
      body.vehicleTypes = [...(f.get('vehicleMoto')?['moto']:[]), ...(f.get('vehicleCar')?['car']:[])];
      if (!body.vehicleTypes.length) throw new Error('Selecione moto, carro ou os dois.');
      body.cnh = f.get('cnh'); body.city = f.get('city');
      body.motoPlate = f.get('motoPlate'); body.carPlate = f.get('carPlate'); body.vehicle = f.get('vehicle');
      if (body.vehicleTypes.includes('moto') && !String(body.motoPlate||'').trim()) throw new Error('Informe a placa da moto.');
      if (body.vehicleTypes.includes('car') && (!String(body.carPlate||'').trim() || !String(body.vehicle||'').trim())) throw new Error('Informe o veículo (modelo/cor) e a placa do carro.');
      const backgroundCheck = f.get('backgroundCheck');
      if (!backgroundCheck || !backgroundCheck.size) throw new Error('Envie a foto ou o PDF do atestado de bons antecedentes para concluir o cadastro.');
      body.backgroundCheck = await documentFileToDataURL(backgroundCheck,'atestado de bons antecedentes');
      body.backgroundCheckName = backgroundCheck.name || 'atestado-bons-antecedentes';
      const cnhPhoto = f.get('cnhPhoto');
      if (!cnhPhoto || !cnhPhoto.size) throw new Error('Envie a foto da sua CNH para concluir o cadastro.');
      body.cnhPhoto = await documentFileToDataURL(cnhPhoto,'CNH');
      const moto = f.get('motoPhoto');
      if (moto && moto.size) body.motoPhoto = await fileToDataURL(moto);
    } else if (A.authRole === 'rental') {
      body.rentalName = f.get('rentalName'); body.city = f.get('city'); body.rentalAreas = f.get('rentalAreas');
      const doc = f.get('docPhoto');
      if (!doc || !doc.size) throw new Error('Envie a foto do seu documento para concluir o cadastro.');
      body.docPhoto = await documentFileToDataURL(doc,'RG ou CNH');
    } else if (A.authRole === 'pharmacy') {
      body.pharmacyName = f.get('pharmacyName'); body.storeType = f.get('storeType'); body.cnpj = f.get('cnpj'); body.responsible = f.get('responsible');
      body.pharmacyAddress = { street:f.get('phStreet'), number:f.get('phNumber'), neighborhood:f.get('phNeighborhood'), city:f.get('phCity') };
      const cnpjDocument = f.get('cnpjDocument');
      if (!cnpjDocument || !cnpjDocument.size) throw new Error('Envie o comprovante/cartão do CNPJ ou alvará para concluir o cadastro.');
      body.cnpjDocument = await documentFileToDataURL(cnpjDocument,'comprovante do CNPJ ou alvará');
      body.cnpjDocumentName = cnpjDocument.name || 'cnpj';
      const storeLogo = f.get('storeLogo');
      if (storeLogo && storeLogo.size) body.storeLogo = await fileToDataURL(storeLogo, 600, 0.85);
    } else if (A.authRole === 'company') {
      body.companyName = f.get('companyName'); body.companyType = f.get('companyType');
      body.cnpj = f.get('cnpj'); body.responsible = f.get('responsible');
      body.companyAddress = { street:f.get('coStreet'), number:f.get('coNumber'), neighborhood:f.get('coNeighborhood'), city:f.get('coCity'), state:f.get('coState'), zip:f.get('coZip'), complement:f.get('coComplement') };
      const cnpjDocument = f.get('cnpjDocument');
      if (!cnpjDocument || !cnpjDocument.size) throw new Error('Envie o comprovante/cartão do CNPJ ou alvará para concluir o cadastro.');
      body.cnpjDocument = await documentFileToDataURL(cnpjDocument,'comprovante do CNPJ ou alvará');
      body.cnpjDocumentName = cnpjDocument.name || 'cnpj';
      const companyPhoto = f.get('companyPhoto');
      if (!companyPhoto || !companyPhoto.size) throw new Error('Envie a foto da empresa (logotipo ou fachada) para concluir o cadastro.');
      body.companyPhoto = await fileToDataURL(companyPhoto, 900, 0.85);
    } else if (A.authRole === 'worker') {
      body.workerProfessions = f.getAll('workerProfessions'); body.workerProfession = body.workerProfessions[0] || ''; body.city = f.get('city'); body.workerPlaces = f.getAll('workerPlaces');
      if (!body.workerProfessions.length) throw new Error('Marque pelo menos uma função/profissão que você faz para concluir o cadastro.');
      if (!body.workerPlaces.length) throw new Error('Marque pelo menos um local onde você quer trabalhar.');
      const doc = f.get('docPhoto');
      if (!doc || !doc.size) throw new Error('Envie a foto/PDF do seu documento para concluir o cadastro.');
      body.docPhoto = await documentFileToDataURL(doc,'RG ou CNH');
    } else {
      const doc = f.get('docPhoto');
      if (!doc || !doc.size) throw new Error('Envie a foto do seu documento para concluir o cadastro.');
      body.docPhoto = await documentFileToDataURL(doc,'RG ou CNH');
    }
    body.origin = captureOrigin();
    if (A.googleSignup && A.googleSignup.code) body.googleSignupCode = A.googleSignup.code;
    const data = await api('POST','/auth/register', body);
    A.registrationSelfie = null; A.googleSignup = null; A.googleSignupDraft = null; try{sessionStorage.removeItem('cuidago_google_signup')}catch(e){}
    await afterLogin(data);
    if (A.authRole==='caregiver') A.msg = '✅ Cadastro criado e liberado na hora! Fique online para receber plantões.';
    if (A.authRole==='cleaner') A.msg = '✅ Cadastro criado e liberado na hora! Fique online para receber faxinas.';
    if (A.authRole==='transport') A.msg = '✅ Cadastro criado e liberado na hora! Fique online para receber corridas.';
    if (A.authRole==='pharmacy') A.msg = 'Cadastro criado! Aguarde a aprovação da Gestora para cadastrar produtos e vender.';
    if (A.authRole==='rental') A.msg = 'Cadastro criado! Cadastre seus itens na aba Meus itens — eles aparecem para a família depois da aprovação da Gestora.';
    if (A.authRole==='company') A.msg = 'Cadastro criado! Aguarde a aprovação da Gestora para lançar missões 5x2.';
    if (A.authRole==='worker') A.msg = '✅ Cadastro criado! As missões já pagas aparecem aqui para você aceitar pelo celular.';
  } catch(e){
    // Mostra o erro sem remontar a tela, para não apagar o que já foi
    // preenchido nem as fotos escolhidas.
    A.err = e.message || 'Não foi possível concluir o cadastro. Confira os dados e tente de novo.';
    const form = document.getElementById('reg-form');
    const btn = form && form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = false; btn.textContent = 'Criar conta'; }
    if (form) {
      let box = document.getElementById('reg-err');
      if (!box) { box = document.createElement('div'); box.id = 'reg-err'; box.className = 'err'; form.prepend(box); }
      box.textContent = A.err;
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else render();
  }
  return false;
};
A.submitForgot = async function(ev){
  ev.preventDefault(); A.err='';
  const f = new FormData(ev.target);
  try {
    const data = await api('POST','/auth/forgot',{email:f.get('email')});
    A.forgotEmail = f.get('email');
    const box = $('#forgot-code');
    if (box) box.innerHTML = `<div class="ok">${esc(data.message||'Código enviado para o celular cadastrado. Digite abaixo e crie sua senha nova.')}</div>`;
    const rf = $('#reset-form'); if (rf) rf.classList.remove('hidden');
  } catch(e){ A.err = e.message; render(); }
  return false;
};
A.submitReset = async function(ev){
  ev.preventDefault(); A.err='';
  const f = new FormData(ev.target);
  try { await api('POST','/auth/reset',{email: A.forgotEmail, code:f.get('code'), newPassword:f.get('newPassword')}); A.msg='Senha redefinida. Faça login.'; A.authMode='login'; render(); }
  catch(e){ A.err = e.message; render(); }
  return false;
};
A.loadSecurityQuestion = async function(){
  A.err='';
  const emailEl = document.getElementById('forgot-email');
  const email = emailEl ? emailEl.value.trim() : '';
  const box = document.getElementById('forgot-question-box');
  if (!email) { A.err='Digite seu e-mail acima primeiro.'; render(); return; }
  try {
    const data = await api('POST','/auth/forgot-question',{email});
    A.forgotEmail = email;
    if (!box) return;
    if (!data.hasQuestion) {
      box.innerHTML = `<div class="err">Esta conta ainda não tem pergunta de segurança definida. Use o código do alerta/e-mail acima ou fale com a Prepara Téc.</div>`;
      return;
    }
    box.innerHTML = `<form onsubmit="return A.submitResetByQuestion(event)">
      <label>${esc(data.question)}</label>
      <input name="answer" required maxlength="140" placeholder="Sua resposta" autocomplete="off">
      <label>Nova senha</label>
      <input name="newPassword" type="password" required minlength="6" placeholder="Mínimo 6 caracteres, letras e números">
      <button class="btn btn-green" type="submit">Criar minha senha nova</button>
    </form>`;
  } catch(e){ A.err = e.message; render(); }
};
A.submitResetByQuestion = async function(ev){
  ev.preventDefault(); A.err='';
  const f = new FormData(ev.target);
  try { await api('POST','/auth/reset-by-question',{email: A.forgotEmail, answer:f.get('answer'), newPassword:f.get('newPassword')}); A.msg='✅ Senha redefinida! Faça login com a senha nova.'; A.authMode='login'; render(); }
  catch(e){ A.err = e.message; render(); }
  return false;
};
A.submitManagerAuth = async function(ev){
  ev.preventDefault(); A.err='';
  const f = new FormData(ev.target);
  try {
    let data;
    A.managerEmail = String(f.get('email') || '');
    if (A.managerSetupNeeded) data = await api('POST','/manager/setup',{email:f.get('email'),password:f.get('password'),name:f.get('name')});
    else data = await api('POST','/manager/login',{email:f.get('email'),password:f.get('password')});
    await afterLogin(data);
  } catch(e){
    if (e.status === 409) { A.managerSetupNeeded = false; A.err = 'Já existe uma Gestora cadastrada. Faça login.'; }
    else A.err = e.message;
    render();
  }
  return false;
};

A.submitManagerRecovery = async function(ev){
  ev.preventDefault(); A.err=''; A.msg='';
  const f = new FormData(ev.target);
  const email = String(f.get('email') || '').trim();
  const newPassword = String(f.get('newPassword') || '');
  const confirmPassword = String(f.get('confirmPassword') || '');
  A.managerEmail = email;
  if (newPassword.length < 8) { A.err='A nova senha da Gestora precisa ter pelo menos 8 caracteres.'; render(); window.scrollTo(0,0); return false; }
  if (newPassword !== confirmPassword) { A.err='A nova senha e a repetição não são iguais. Confira e tente de novo.'; render(); window.scrollTo(0,0); return false; }
  const submitBtn = ev.target.querySelector('button[type="submit"]');
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Redefinindo a senha…'; }
  try {
    await api('POST','/manager/recover-password',{email, recoverySecret:String(f.get('recoverySecret') || ''), newPassword});
    A.authMode='login';
    A.msg='Senha da Gestora redefinida. Entre agora com o mesmo e-mail e a nova senha.';
    render(); window.scrollTo(0,0);
  } catch(e){
    A.msg='';
    A.err=e.message;
    if (e.status === 503) A.managerRecoveryConfigured = false;
    render(); window.scrollTo(0,0);
  }
  return false;
};

/* ---------- common loads / polling ---------- */
async function loadCommon(){
  // Tudo em paralelo: antes eram até 10 chamadas em fila antes da 1ª tela,
  // e era isso que deixava o app parado só no logo (Bruno 2026-12-15).
  const jobs = [];
  const job = (promise, apply) => jobs.push(Promise.resolve(promise).then(apply).catch(()=>{}));
  job(api('GET','/settings'), v => { A.settings = v; });
  job(api('GET','/ads'), v => { A.ads = v; });
  if (A.user && A.user.role === 'family') {
    job(api('GET','/orders/mine'), v => { A.mine = v; });
    job(api('GET','/messages'), v => { A.inbox = v; });
    job(api('GET','/sos'), v => { A.sosAlerts = v; maybeSosSiren(); });
    job(api('GET','/wallet'), v => { A.wallet = v; });
    job(api('GET','/family/extras'), v => { A.extras = v; });
    job(api('GET','/shop'), v => { A.shop = v; });
    job(api('GET','/delivery'), v => { A.delivery = v; });
    job(api('GET','/rentals'), v => { A.rentals = v; });
    job(api('GET','/alerts'), v => { A.alerts = (v && v.alerts) || v || []; });
  }
  if (A.user && A.user.role === 'caregiver') {
    job(api('GET','/caregiver/me'), v => { A.certInfo = v; });
    job(api('GET','/orders/available'), v => { A.orders = v; });
    job(api('GET','/orders/mine'), v => { A.mine = v; });
    job(api('GET','/wallet'), v => { A.wallet = v; });
    job(api('GET','/prime/status'), v => { A.prime = v; });
    job(api('GET','/messages'), v => { A.inbox = v; });
    job(api('GET','/alerts'), v => { A.alerts = (v && v.alerts) || v || []; });
    job(api('GET','/caregiver/demand'), v => { A.demand = v; });
    job(api('GET','/shop'), v => { A.shop = v; });
    job(api('GET','/delivery'), v => { A.delivery = v; });
  }
  if (A.user && A.user.role === 'rental') {
    job(api('GET','/rentals'), v => { A.rentals = v; });
    job(api('GET','/wallet'), v => { A.wallet = v; });
    job(api('GET','/messages'), v => { A.inbox = v; });
    job(api('GET','/alerts'), v => { A.alerts = (v && v.alerts) || v || []; });
  }
  if (A.user && ['courier','driver','pharmacy'].includes(A.user.role)) {
    job(api('GET','/delivery'), v => { A.delivery = v; });
    job(api('GET','/wallet'), v => { A.wallet = v; });
    job(api('GET','/messages'), v => { A.inbox = v; });
    job(api('GET','/alerts'), v => { A.alerts = (v && v.alerts) || v || []; });
  }
  if (A.user && ['company','worker'].includes(A.user.role)) {
    job(api('GET','/missions'), v => { A.missionsData = v; });
    job(api('GET','/wallet'), v => { A.wallet = v; });
    job(api('GET','/messages'), v => { A.inbox = v; });
    job(api('GET','/alerts'), v => { A.alerts = (v && v.alerts) || v || []; });
  }
  if (A.user && A.user.role === 'manager') {
    // Pessoas/Finanças/Anúncios carregam só ao abrir a aba (são as respostas
    // mais pesadas, com fotos e documentos). A abertura é o Monitoramento.
    job(api('GET','/manager/dashboard'), v => { A.manager.dashboard = v; A.manager.notifications = v.notifications || []; A.managerPasswordPending=(v.attention&&v.attention.passwordPending)||0; A.managerRentalPending=(v.attention&&v.attention.rentalsPending)||0; if (!A.managerNotificationSeenIds) A.managerNotificationSeenIds = new Set((v.notifications||[]).map(n=>n.id)); });
    job(api('GET','/manager/monitoring'), v => { A.manager.monitoring = v; A.monitorSignature = monitoringSignature(v); });
    job(api('GET','/manager/orders'), v => { A.manager.orders = v; });
  }
  await Promise.all(jobs); await googleReturnPromise;
  cachePublicData();
}
/* Presença p/ o mapa da Gestora (Bruno 2026-12-25): com o app aberto,
   avisa "estou aqui" no máximo 1x/minuto. GPS só vai junto se a permissão
   JÁ estiver concedida no aparelho — abrir o app nunca dispara o pedido
   de permissão. Família sem permissão vê um convite suave e opcional;
   só o toque em "Ativar" pede a permissão. A última localização
   autorizada fica guardada e visível só na Gestora, mesmo offline. */
async function refreshGeoPermission(){
  if (!navigator.geolocation) { A.geoPermission = 'denied'; A.geoPermissionChecked = true; return; }
  if (!navigator.permissions || !navigator.permissions.query) { A.geoPermissionChecked = true; return; }
  try {
    const st = await navigator.permissions.query({ name: 'geolocation' });
    const before = A.geoPermission;
    A.geoPermission = st.state; A.geoPermissionChecked = true;
    st.onchange = () => { A.geoPermission = st.state; if (st.state === 'granted') sendPresence(true); if (A.screen==='app' && !isEditing()) render(true); };
    if (before !== st.state && A.screen==='app' && A.tab==='home' && !isEditing()) render(true);
  } catch(e){ A.geoPermissionChecked = true; }
}
async function sendPresence(force){
  if (!A.user || !A.token || A.user.role === 'manager') return;
  const now = Date.now();
  if (!force && now - (A.lastPresenceAt || 0) < 60000) return;
  A.lastPresenceAt = now;
  if (!A.geoPermissionChecked) refreshGeoPermission();
  const payload = {};
  if (A.geoPermission === 'granted' && navigator.geolocation) {
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy:false, timeout:6000, maximumAge:60000 }));
      payload.lat = pos.coords.latitude; payload.lng = pos.coords.longitude; payload.accuracy = pos.coords.accuracy;
    } catch(e){ /* sem GPS agora: presença vai sem localização */ }
  }
  try { await api('POST','/presence/heartbeat', payload); } catch(e){}
}
function locationInviteDismissed(){
  try { return Number(localStorage.getItem('cuidago_loc_invite_dismissed_until') || 0) > Date.now(); } catch(e){ return false; }
}
function locationInviteHtml(){
  if (!A.user || A.user.role !== 'family' || A.user.mustChangePassword) return '';
  if (A.geoPermission === 'granted' || A.geoPermission === 'denied') return '';
  if (locationInviteDismissed()) return '';
  return `<div class="cert-banner renewal">📍 <b>Ative sua localização</b> para o cuidador te encontrar mais rápido e a equipe te ajudar em caso de urgência. É opcional e só a Gestora vê. <button type="button" class="btn btn-blue btn-sm" onclick="A.activateLocation()">Ativar</button> <button type="button" class="btn btn-ghost btn-sm" onclick="A.dismissLocationInvite()">Agora não</button></div>`;
}
A.activateLocation = function(){
  if (!navigator.geolocation) { A.err = 'Este aparelho não liberou GPS. Você pode pedir normalmente pelo endereço.'; render(); return; }
  navigator.geolocation.getCurrentPosition(async pos => {
    A.geoPermission = 'granted';
    try {
      await api('POST','/presence/heartbeat', { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
      A.lastPresenceAt = Date.now();
    } catch(e){}
    A.msg = 'Localização ativada. Obrigado! Ela ajuda o cuidador a te encontrar mais rápido.';
    render();
  }, () => {
    A.geoPermission = 'denied';
    try { localStorage.setItem('cuidago_loc_invite_dismissed_until', String(Date.now() + 30*86400000)); } catch(e){}
    A.msg = 'Sem problema: você pode pedir normalmente informando o endereço.';
    render();
  }, { enableHighAccuracy:false, timeout:10000, maximumAge:60000 });
};
A.dismissLocationInvite = function(){
  try { localStorage.setItem('cuidago_loc_invite_dismissed_until', String(Date.now() + 30*86400000)); } catch(e){}
  render();
};
function startPolling(){
  stopPolling();
  refreshGeoPermission().then(()=>sendPresence(true));
  A.pollTimer = setInterval(pollOnce, 4000);
  A.tickTimer = setInterval(()=>{ document.querySelectorAll('[data-countdown]').forEach(el=>{ const end = Number(el.dataset.countdown); el.textContent = fmtLeft(end - Date.now()); }); }, 1000);
}
function stopPolling(){ if (A.pollTimer) clearInterval(A.pollTimer); if (A.tickTimer) clearInterval(A.tickTimer); A.pollTimer = A.tickTimer = null; }
/* Enquanto a pessoa digita (motivo de cancelamento, chat, relatorio...),
   o polling NAO remonta a tela: remontar fechava o teclado, escondia a
   caixa do motivo e apagava o texto a cada 4 segundos. */
document.addEventListener('input',e=>{ const el=e.target; if(el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA'||el.tagName==='SELECT')){ el.dataset.dirty='1'; A.lastEditAt=Date.now();
  if(el.id&&/^(errand|person|elderly)-/.test(el.id)){ A.errandQuote=null; A.personQuote=null; if(el.id.startsWith('elderly-')){A.elderlyQuote=null;A.elderlyForm=null;} }
}});
document.addEventListener('change',e=>{ const el=e.target; if(el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA'||el.tagName==='SELECT')){ el.dataset.dirty='1'; A.lastEditAt=Date.now(); }});
function isEditing(){
  if (A.lastEditAt && Date.now()-A.lastEditAt < 60000 && document.querySelector('[data-dirty]')) return true;
  const el = document.activeElement;
  if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['checkbox','radio','file','button','submit'].includes(el.type)))) return true;
  const box = document.getElementById('early-end-box');
  return !!(A.earlyEnd && A.earlyEnd.open && box && !box.classList.contains('hidden'));
}
function orderPollSignature(o){
  if(!o) return '';
  const pay=o.payment||{};
  return [o.id,o.status,o.caregiverId||'',o.paymentMethod||'',pay.status||'',pay.asaasStatus||'',pay.chargeId||'',pay.amount||'',pay.declineReason||'',o.refundChoice||'',o.startedAtReal||'',o.endsAt||'',o.completedAt||'',o.caregiverLat||'',o.caregiverLng||'',o.caregiverLocAt||'',(o.vitals||[]).length,o.report?JSON.stringify(o.report):'',o.preferredStatus||'',o.preferredReleasedAt||'',(o.medicationReminders||[]).map(r=>r.id+':'+r.status+':'+(r.givenAt||'')).join(',')].join('|');
}
async function pollOnce(){
  if (!A.user || !A.token) return;
  sendPresence(false);
  if (A.user.role !== 'manager') {
    try { const v = await api('GET','/messages/unread'); const n = (v && v.unread) || 0;
      if (n !== A.unreadMessages) { A.unreadMessages = n; setTabbar(); if (!isEditing() && A.screen==='app') render(true); }
    } catch(e){}
  }
  refreshSavedCard(false);
  try {
    if (A.user.role !== 'manager' && A.screen === 'app' && A.tab === 'messages') {
      const before = JSON.stringify((A.inbox||[]).map(m=>m.id));
      const [inbox, alerts] = await Promise.all([
        api('GET','/messages').catch(()=>A.inbox||[]),
        api('GET','/alerts').catch(()=>A.alerts||[])
      ]);
      A.inbox = inbox || []; A.alerts = (alerts && alerts.alerts) || alerts || [];
      if (JSON.stringify(A.inbox.map(m=>m.id)) !== before && !isEditing()) render(true);
    }
    if (A.user.role === 'caregiver') {
      const avail = await api('GET','/orders/available');
      const prev = new Set(A.orders.map(o=>o.id));
      A.orders = avail;
      avail.forEach(o => { if (!prev.has(o.id) && !A.alertedOrderIds.has(o.id)) A.alertedOrderIds.add(o.id); });
      if (A.certInfo) { try { A.certInfo = await api('GET','/caregiver/me'); } catch(e){} }
      // Compartilha posicao enquanto a caminho (familia ve chegando no mapa)
      try { A.mine = await api('GET','/orders/mine'); } catch(e){}
      const going = (A.mine||[]).find(o=>['accepted','arrived'].includes(o.status));
      if (going && A.shareLocation) A.shareLocation(going.id);
      shareCaregiverLocation();
      if (!isEditing() && A.screen==='app' && A.tab==='home') render(true);
      if (!isEditing() && A.screen==='app' && A.tab==='agenda') render(true);
      if (!isEditing() && A.screen==='app' && A.tab==='missions') { try { await reloadMissions(); render(true); } catch(e){} }
      if (A.screen==='order' && A.currentOrder) { const o = await api('GET','/orders/'+A.currentOrder.id); const changedOrder=orderPollSignature(o)!==orderPollSignature(A.currentOrder); A.currentOrder = o; if (changedOrder && !isEditing()) render(true); }
      maybeMedicationAlert();
      maybeAlert();
    } else if (A.user.role === 'family') {
      try {
        const prevSos = (A.sosAlerts||[]).filter(a=>!a.seenAt).map(a=>a.id).join(',');
        A.sosAlerts = await api('GET','/sos'); maybeSosSiren();
        const nowSos = (A.sosAlerts||[]).filter(a=>!a.seenAt).map(a=>a.id).join(',');
        if (nowSos !== prevSos) render(true); // tela vermelha aparece/some na hora
      } catch(e){}
      const mine = await api('GET','/orders/mine');
      const changed = JSON.stringify(mine.map(o=>orderPollSignature(o))) !== JSON.stringify(A.mine.map(o=>orderPollSignature(o)));
      A.mine = mine;
      if (A.screen==='order' && A.currentOrder) { const o = await api('GET','/orders/'+A.currentOrder.id); const changedOrder=orderPollSignature(o)!==orderPollSignature(A.currentOrder); A.currentOrder = o; if (changedOrder && !isEditing()) render(true); }
      else if (changed && !isEditing() && A.screen==='app' && (A.tab==='home'||A.tab==='reports'||A.tab==='orders')) render(true);
      if (!isEditing() && A.screen==='app' && A.tab==='shop') { try { await reloadShop(); render(true); } catch(e){} }
      if (!isEditing() && A.screen==='app' && (A.tab==='rentals'||A.tab==='items'||(A.tab==='home'&&A.user.role==='rental'))) { try { await reloadRentals(); render(true); } catch(e){} }
      if (!isEditing() && A.screen==='app' && (A.tab==='delivery'||A.tab==='ride'||A.tab==='stores')) { try { await reloadDelivery(); render(true); } catch(e){} }
      if (A.screen==='chat' && A.currentChat) { A.messages = await api('GET','/orders/'+A.currentChat.id+'/messages'); if (!isEditing()) render(true); }
    } else if (['courier','driver','pharmacy'].includes(A.user.role)) {
      if (!isEditing() && A.screen==='app') { try { await reloadDelivery(); shareCourierLocation(); render(true); } catch(e){} }
    } else if (['company','worker'].includes(A.user.role)) {
      if (!isEditing() && A.screen==='app' && ['home','wallet','missions'].includes(A.tab)) { try { await reloadMissions(); render(true); } catch(e){} }
    } else if (A.user.role === 'manager') {
      try {
        const shopOrders = await api('GET','/shop/orders');
        const paid = shopOrders.filter(o => o.payment && o.payment.status === 'paid' && o.status !== 'cancelled');
        if (!A.managerShopSeenIds) A.managerShopSeenIds = new Set(paid.map(o=>o.id));
        else {
          const fresh = paid.filter(o => !A.managerShopSeenIds.has(o.id));
          fresh.forEach(o => A.managerShopSeenIds.add(o.id));
          if (fresh.length) {
            const o = fresh[0]; A.highlightShopOrderId = o.id;
            try { if (navigator.vibrate) navigator.vibrate([500,150,500,150,900]); } catch(e){}
            if (A.audioUnlocked) playBeep();
            A.msg = '🛒 Compra paga na lojinha: ' + (o.items||[]).map(i=>i.quantity+'x '+i.name).join(', ') + ' — ' + BRL(o.total) + '. Abra Finanças → Pedidos da lojinha.';
            if (!isEditing()) { if (A.tab === 'finances') { await reloadFinances(); render(true); } else render(true); }
          }
        }
      } catch(e){}
      try {
        const dash = await api('GET','/manager/dashboard');
        const notes = dash.notifications || [];
        if (!A.managerNotificationSeenIds) A.managerNotificationSeenIds = new Set(notes.map(n=>n.id));
        else {
          const fresh = notes.filter(n=>!A.managerNotificationSeenIds.has(n.id));
          fresh.forEach(n=>A.managerNotificationSeenIds.add(n.id));
          if (fresh.length) {
            try { if (navigator.vibrate) navigator.vibrate([500,150,500,150,900]); } catch(e){}
            if (A.audioUnlocked) playBeep();
            A.msg = fresh[0].title + ' — ' + fresh[0].body;
            A.highlightPersonId = fresh[0].userId || '';
          }
        }
        A.manager.dashboard = dash; A.manager.notifications = notes;
        const pwPending=(dash.attention&&dash.attention.passwordPending)||0;
        if (pwPending !== A.managerPasswordPending) { A.managerPasswordPending=pwPending; setTabbar(); if (A.tab==='passwords' && !isEditing()) await A.refreshPasswordPendencies(true); }
        if (!isEditing() && A.screen==='app' && A.tab==='dashboard') render(true);
      } catch(e){}
      if (A.screen==='app' && A.tab==='orders' && !isEditing()) {
        try { const ao = await api('GET','/manager/all-orders');
          const sig = JSON.stringify((ao.orders||[]).map(o=>[o.id,o.status,o.professionalName||'']));
          if (sig !== A.mgrOrdersSignature) { A.mgrOrdersSignature = sig; A.manager.allOrders = ao; render(true); }
        } catch(e){}
      }
      const monitoring = await api('GET','/manager/monitoring');
      const signature = monitoringSignature(monitoring);
      A.manager.monitoring = monitoring;
      if (signature !== A.monitorSignature) {
        A.monitorSignature = signature;
        if (!isEditing() && A.screen==='app' && A.tab==='monitoring') render(true);
      }
    }
  } catch(e){ /* polling silencioso; token expirado volta ao login na próxima ação */ }
}

/* ---------- caregiver voice/beep alert ---------- */
function unlockAudio(silent){
  const was = A.audioUnlocked;
  try {
    if (!A.audioCtx) A.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (A.audioCtx.state === 'suspended') A.audioCtx.resume();
    A.audioUnlocked = true;
  } catch(e){}
  if (!silent && !was) render();
}
/* Som/sirene sempre ativados: qualquer toque/clique/tecla no app libera o
   audio automaticamente — sem depender de botao 'ativar'. O mesmo primeiro
   toque apos o login dispara o pedido de permissao de notificacao. */
['pointerdown','touchstart','keydown'].forEach(ev =>
  document.addEventListener(ev, () => { unlockAudio(true); autoEnableAlerts(); }, { passive:true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { unlockAudio(true); sendPresence(false); } });
function playBeep(){
  if (!A.audioCtx) return;
  try {
    const t = A.audioCtx.currentTime;
    [0, .18, .36].forEach((off,i)=>{
      const o = A.audioCtx.createOscillator(), g = A.audioCtx.createGain();
      o.type='sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t+off); g.gain.exponentialRampToValueAtTime(0.5, t+off+0.02); g.gain.exponentialRampToValueAtTime(0.0001, t+off+0.16);
      o.connect(g); g.connect(A.audioCtx.destination); o.start(t+off); o.stop(t+off+0.18);
    });
  } catch(e){}
}
function speakAlert(){
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('Preciso de cuidador');
    u.lang = 'pt-BR'; u.rate = 1; u.volume = 1;
    window.speechSynthesis.speak(u);
  } catch(e){}
}
function maybeAlert(){
  const online = A.certInfo && A.certInfo.online;
  const hasNew = A.orders && A.orders.length > 0;
  const active = online && hasNew && A.user && A.user.role==='caregiver';
  if (active) {
    if (!A.alertTimer) {
      const fire = () => { if (A.audioUnlocked) { playBeep(); speakAlert(); } };
      fire();
      A.alertTimer = setInterval(()=>{
        const still = A.orders && A.orders.length>0 && A.certInfo && A.certInfo.online;
        if (!still) { stopAlert(); return; }
        fire();
      }, 3200);
    }
  } else stopAlert();
}
function stopAlert(){ if (A.alertTimer) clearInterval(A.alertTimer); A.alertTimer = null; try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch(e){} }
function maybeMedicationAlert(){
  if (!A.user || A.user.role !== 'caregiver') return;
  const due = [];
  for (const o of (A.mine || [])) {
    for (const r of (o.medicationReminders || [])) {
      if (['due','overdue'].includes(r.status) && !A.alertedMedicationIds.has(r.id)) due.push({ order:o, reminder:r });
    }
  }
  if (!due.length) return;
  due.forEach(x => A.alertedMedicationIds.add(x.reminder.id));
  try { if (navigator.vibrate) navigator.vibrate([500,150,500,150,900]); } catch(e){}
  if (A.audioUnlocked) playBeep();
  try {
    if ('speechSynthesis' in window) {
      const r = due[0].reminder;
      const u = new SpeechSynthesisUtterance('Hora do remédio: ' + r.medication + (r.dose ? ', ' + r.dose : '') + '. Abra o plantão e marque como dado depois de administrar.');
      u.lang = 'pt-BR'; u.rate = 0.95; u.volume = 1;
      window.speechSynthesis.speak(u);
    }
  } catch(e){}
  A.msg = '💊 Hora do remédio: ' + due.map(x=>x.reminder.medication+' às '+x.reminder.time).join(', ') + '. Abra o plantão e marque como dado.';
  if (!isEditing()) render();
}

/* ---------- 14 perto agora / 23 lojinha ---------- */
function nearbyHtml(){
  const n = A.nearby;
  let h = `<div class="card"><h3>📍 Cuidadores online perto de você agora</h3>`;
  if (!n) {
    h += `<p class="small muted">Veja quantos cuidadores estão online perto do endereço e o tempo estimado de chegada. Sem mostrar nome nem local de ninguém antes de aceitar.</p>
    <button class="btn btn-blue btn-sm" ${A.nearbyBusy?'disabled':''} onclick="A.checkNearbyGps()">${A.nearbyBusy?'Procurando…':'Usar meu GPS e ver perto de mim'}</button>
    <button class="btn btn-ghost btn-sm" ${A.nearbyBusy?'disabled':''} onclick="A.checkNearbyAddress()">Ver pelo endereço do pedido / salvo</button>`;
  } else if (n.count > 0) {
    h += `<p style="font-size:18px"><b>${n.count} cuidador(es) online</b> num raio de ${n.radiusKm} km</p>
    <p class="small">⏱️ Chegada estimada: <b>${n.eta ? n.eta.minMinutes + '–' + n.eta.maxMinutes + ' min' : '—'}</b> <span class="muted">(aproximado, sem garantia — depende de quem aceitar)</span></p>
    <button class="btn btn-ghost btn-sm" onclick="A.nearby=null;render()">Atualizar</button>`;
  } else {
    h += `<p><b>Nenhum cuidador online perto deste endereço agora</b> (raio de ${n.radiusKm} km).</p>
    <p class="small muted">${esc(n.note||'')} Você pode pedir mesmo assim: pagando, o chamado fica aguardando quem ficar online.</p>
    <button class="btn btn-blue btn-sm" onclick="A.joinWaitlist()">Entrar na lista de espera da minha região</button>
    <button class="btn btn-ghost btn-sm" onclick="A.nearby=null;render()">Atualizar</button>`;
  }
  return h + `</div>`;
}
A.checkNearbyGps = function(){
  if (!navigator.geolocation) { A.err='Seu aparelho não liberou o GPS. Use o endereço do pedido.'; render(); return; }
  A.nearbyBusy = true; render();
  navigator.geolocation.getCurrentPosition(async pos => {
    A.lastGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    try { A.nearby = await api('POST','/family/nearby',{lat:pos.coords.latitude,lng:pos.coords.longitude}); }
    catch(e){ A.err=e.message; }
    A.nearbyBusy = false; render();
  }, () => { A.nearbyBusy=false; A.err='GPS não autorizado. Use o endereço do pedido/salvo.'; render(); },
  { enableHighAccuracy:true, timeout:10000 });
};
A.checkNearbyAddress = async function(){
  captureOrderFields();
  const street = String(A.orderFields['of-street']||'').trim();
  const saved = ((A.extras||{}).savedAddresses||[])[0];
  const address = street ? { street, number:String(A.orderFields['of-number']||''), neighborhood:String(A.orderFields['of-neighborhood']||''), city:String(A.orderFields['of-city']||'') }
    : saved;
  const geo = A.hospitalGeo || A.lastGps;
  if (!address && !geo) { A.err='Preencha o endereço do pedido (ou salve um endereço) ou use o GPS.'; render(); return; }
  A.nearbyBusy = true; render();
  try { A.nearby = await api('POST','/family/nearby', geo && !street ? {lat:geo.lat,lng:geo.lng} : {address}); }
  catch(e){ A.err=e.message; }
  A.nearbyBusy = false; render();
};
A.joinWaitlist = async function(){
  captureOrderFields();
  const saved = ((A.extras||{}).savedAddresses||[])[0] || {};
  const neighborhood = String(A.orderFields['of-neighborhood']||saved.neighborhood||'').trim();
  const city = String(A.orderFields['of-city']||saved.city||'').trim();
  try {
    const r = await api('POST','/family/waitlist',{neighborhood, city,
      lat: A.lastGps?A.lastGps.lat:undefined, lng: A.lastGps?A.lastGps.lng:undefined});
    A.msg = r.note; render();
  } catch(e){ A.err=e.message; render(); }
};
function cartSuggestion(items){
  const totalWeightKg = Math.round(items.reduce((a,it)=>a+(Number(it.product?it.product.weightKg:it.pr.weightKg)||0)*it.quantity,0)*100)/100;
  const hasLarge = items.some(it=>(it.product?it.product.packageSize:it.pr.packageSize)==='grande');
  return { suggestedVehicle:(hasLarge||totalWeightKg>=10)?'car':'moto', totalWeightKg, hasLarge };
}
function shopCartItems(){
  const products = (A.shop && A.shop.products) || [];
  return Object.keys(A.shopCart||{}).map(id=>{
    const pr = products.find(x=>x.id===id);
    const qty = Math.max(0, Math.round(Number(A.shopCart[id])||0));
    return pr && qty>0 ? { product: pr, quantity: qty, lineTotal: Math.round(pr.price*qty*100)/100 } : null;
  }).filter(Boolean);
}
function captureShopFields(){
  ['shop-street','shop-number','shop-neighborhood','shop-city','shop-complement','shop-note','shop-pickup-date','shop-pickup-time'].forEach(id=>{
    const el=document.getElementById(id); if (el) A.shopFields[id]=el.value;
  });
}
function shopWhatsAppUrl(message){
  return 'https://wa.me/5531982603167?text=' + encodeURIComponent(message);
}
function shopPickupMessage(items, total, scheduleLabel, order){
  const lines = (items || []).map(it => {
    const name = it.name || (it.product && it.product.name) || 'Produto';
    const size = it.size || (it.product && it.product.size) || '';
    return '• ' + it.quantity + 'x ' + name + (size ? ' (' + size + ')' : '');
  }).join('\n');
  return 'Olá! Sou ' + ((A.user && A.user.name) || 'cliente') + ' e fiz uma compra na lojinha da Prepara Téc pelo CuidaGo.\n'
    + (order ? 'Pedido: ' + order.id + '\n' : '')
    + lines + '\nTotal: ' + BRL(total) + '\n'
    + 'Vou BUSCAR na loja, sem taxa de entrega.\n'
    + 'Horário agendado para buscar: ' + (scheduleLabel || 'a combinar') + '.\n'
    + 'Pode confirmar, por favor?';
}
A.shopAddressChanged = function(){ captureShopFields(); A.shopQuoteFee = null; A.shopQuote = null; };
function shopOrderHtml(o){
  const pay = o.payment || {};
  let h = `<div class="card ${A.highlightShopOrderId===o.id?'highlight-card':''}" id="shop-order-${o.id}">${paymentResultBanner(o.payment,'Pagamento da lojinha liberado')}<div class="kv"><span><b>${esc(o.statusLabel||o.status)}</b> · ${o.fulfillment==='delivery'?(o.deliveryVehicle==='car'?'🚗 Entrega de carro':o.deliveryVehicle==='moto'?'🛵 Entrega de moto':'🛵 Entrega'):'🏪 Buscar na loja — sem taxa'} · ${dt(o.createdAt)}</span><b>${BRL(o.total)}</b></div>
  ${(o.items||[]).map(it=>`<div class="kv"><span>${it.quantity}x ${esc(it.name)}${it.size?' ('+esc(it.size)+')':''}${it.packageSize==='grande'?' 📦 grande':''}</span><b>${BRL(it.lineTotal)}</b></div>`).join('')}
  <div class="kv"><span>Produtos</span><b>${BRL(o.subtotal)}</b></div>
  <div class="kv"><span>${o.fulfillment==='delivery'?(o.freeDelivery?'Entrega (frete grátis)':'Taxa de entrega'):'Retirada no local'}</span><b>${o.deliveryFee>0?BRL(o.deliveryFee):'Grátis'}</b></div>
  ${creditSummaryHtml(o.total,o.creditApplied||0,'Total da lojinha')}
  ${o.fulfillment==='pickup'?`<p class="small"><b>🏪 Buscar sem taxa</b>${o.pickupSchedule?' no dia <b>'+esc(o.pickupSchedule.label)+'</b>':''}<br><span class="muted">Local: ${esc(o.pickupAddress||'')}</span></p>
  <a class="btn btn-green" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="${shopWhatsAppUrl(shopPickupMessage(o.items,o.total,o.pickupSchedule&&o.pickupSchedule.label,o))}">💬 Avisar no WhatsApp — 31 98260-3167</a>`:''}
  ${o.fulfillment==='delivery'&&o.address?`<p class="small muted">Entregar em: ${esc([o.address.street,o.address.number,o.address.neighborhood,o.address.city,o.address.complement].filter(Boolean).join(', '))}${o.distanceKm!=null?' · cerca de '+String(o.distanceKm).replace('.',',')+' km':''}${o.deliveryFeeNote?'<br>'+esc(o.deliveryFeeNote):''}</p>`:''}`;
  if (o.status==='awaiting_payment' || o.status==='expired_unpaid') {
    h += `<p class="muted small">${esc(asaasStatusLabel(o))}${o.paymentExpiresAt ? ' · Prazo para confirmar: até '+hm(o.paymentExpiresAt)+'. Se expirar, o pedido continua em Meus pedidos para você conferir.' : ''}</p>`;
    h += paymentDeclinedHtml(o, `A.retryShopPayment('${o.id}',`);
    if (o.pixUnavailable) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Pix aguardando aprovação do Asaas.</b> Seu pedido <b>não foi cancelado</b>: pague com cartão agora ou tente o Pix de novo mais tarde. O estoque só baixa depois do pagamento confirmado.</div>`;
    else if (o.paymentError) h += `<p class="err">${esc(o.paymentError)}</p>`;
    if (o.paymentMethod==='pix' && o.payment && o.payment.chargeId && !o.payment.pixPayload) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>O QR Code Pix ainda não foi gerado pelo Asaas.</b>${o.payment.pixQrError ? ' Motivo: '+esc(o.payment.pixQrError) : ''} Não pague de novo e não precisa entrar no Asaas: toque no botão abaixo para gerar o QR aqui dentro do CuidaGo.</div><button class="btn btn-blue" onclick="A.checkShopPayment('${o.id}')">📷 Gerar QR Code Pix aqui</button>`;
    if (pay.pixQrImage) h += `<img class="preview" alt="QR Code Pix da lojinha" src="data:image/png;base64,${pay.pixQrImage}">`;
    if (pay.pixPayload) h += `<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(pay.pixPayload)}</textarea>`;
    h += cardFormHtml('shop-card-'+o.id,'shop',o.id,o.chargeAmount!=null?o.chargeAmount:o.total);
    h += `<button class="btn btn-green" onclick="A.checkShopPayment('${o.id}')">Já paguei — conferir</button>`;
    if (!pay.chargeId) {
      if (pay.provider==='simulado') h += `<button class="btn btn-ghost" onclick="A.checkShopPayment('${o.id}')">Confirmar pagamento (teste)</button>`;
      else h += `<button class="btn btn-ghost" onclick="A.retryShopPayment('${o.id}','pix')">🔁 Tentar Pix de novo</button>`;
    }
    h += `<button class="btn btn-ghost" onclick="A.cancelShopOrder('${o.id}')">Cancelar pedido</button>`;
  } else if (pay.status==='paid') {
    h += `<div class="cert-banner ok">✅ Pagamento confirmado — dinheiro direto para a Prepara Téc.</div>`;
  }
  return h + `</div>`;
}
function viewShop(){
  const shop = A.shop || { enabled:false, products:[], config:{}, myOrders:[] };
  const cfg = shop.config || {};
  let h = `<h1>🛒 Lojinha da Prepara Téc</h1>${banner()}
  <p class="small muted">Fralda e produtos de cuidado do idoso, vendidos pela <b>própria Prepara Téc</b>. Você paga <b>Pix ou cartão aqui no app</b>, igual aos plantões. <b>Retire no local sem taxa</b> ou peça <b>entrega com taxa</b>${cfg.freeAbove>0?' — <b>frete grátis em compras a partir de '+BRL(cfg.freeAbove)+'</b>':''}.</p>`;
  if ((shop.myOrders||[]).length) {
    h += `<h2>Meus pedidos da lojinha</h2>` + shop.myOrders.map(shopOrderHtml).join('');
  }
  if (!shop.enabled || !(shop.products||[]).length) {
    return h + `<div class="empty">A lojinha está em branco por enquanto.<br>Os produtos aparecem aqui quando a Prepara Téc cadastrar, com foto.</div>`;
  }
  h += shop.products.map(pr=>{
    const qty = Math.max(0, Math.round(Number((A.shopCart||{})[pr.id])||0));
    const avail = pr.stockAvailable!=null ? pr.stockAvailable : pr.stock;
    return `<div class="card ${A.highlightProductId===pr.id?'highlight-card':''}" id="shop-product-${pr.id}">
    ${pr.photo ? `<img class="preview" src="${esc(pr.photo)}" alt="${esc(pr.name)}">` : `<div class="product-icon">${esc(pr.icon||'🛒')}</div>`}
    ${pr.promoLabel?`<span class="pill amber">🏷️ ${esc(pr.promoLabel)}</span>`:''}
    ${pr.category?`<span class="pill blue">${esc(pr.category)}</span>`:''}
    <h3>${esc(pr.name)}${pr.size?' — '+esc(pr.size):''}</h3>
    ${pr.description?`<p>${esc(pr.description)}</p>`:''}${pr.packageSize==='grande'?'<p class="small">📦 <b>Pacote grande</b> — recomendamos entrega de <b>carro</b> (pode não caber na moto).</p>':''}
    <div class="price-big">${pr.compareAtPrice?`<s class="compare-price">${BRL(pr.compareAtPrice)}</s> `:''}${BRL(pr.price)}</div>
    <p class="small ${avail>0?'muted':'err'}">${avail>0?avail+' em estoque':'Esgotado no momento'}</p>
    <div class="row" style="align-items:center">
      <button class="btn btn-ghost" style="width:auto" ${qty<=0?'disabled':''} onclick="A.shopQty('${pr.id}',-1)">−</button>
      <b style="text-align:center">${qty} no carrinho</b>
      <button class="btn btn-blue" style="width:auto" ${qty>=avail?'disabled':''} onclick="A.shopQty('${pr.id}',1)">＋ Adicionar</button>
    </div></div>`;
  }).join('');
  const items = shopCartItems();
  const subtotal = Math.round(items.reduce((a,it)=>a+it.lineTotal,0)*100)/100;
  const sugg = cartSuggestion(items);
  const fee = A.shopFulfillment==='delivery'
    ? (A.shopQuoteFee!=null ? A.shopQuoteFee : null) : 0;
  const f = A.shopFields || {};
  const saved = ((A.extras||{}).savedAddresses||[])[0] || {};
  h += `<div class="card"><h3 style="margin-top:0">🧺 Seu carrinho</h3>`;
  if (!items.length) h += `<p class="small muted">Adicione produtos acima para montar o pedido.</p>`;
  else {
    h += items.map(it=>`<div class="kv"><span>${it.quantity}x ${esc(it.product.name)}${it.product.size?' ('+esc(it.product.size)+')':''}</span><b>${BRL(it.lineTotal)}</b></div>`).join('');
    h += `<div class="kv"><span>Produtos</span><b>${BRL(subtotal)}</b></div>
    <div class="seg">
      ${cfg.pickupEnabled!==false?`<button class="${A.shopFulfillment==='pickup'?'on':''}" onclick="captureShopFields();A.shopFulfillment='pickup';A.shopQuoteFee=null;A.shopQuote=null;render()">🏪 Buscar na loja<br><span class="small">sem taxa · agende o horário</span></button>`:''}
      ${cfg.deliveryEnabled!==false?`<button class="${A.shopFulfillment==='delivery'?'on':''}" onclick="captureShopFields();A.shopFulfillment='delivery';A.shopQuoteFee=null;A.shopQuote=null;render()">🛵🚗 Entrega<br><span class="small">taxa pela distância, antes de pagar</span></button>`:''}
    </div>`;
    if (A.shopFulfillment==='delivery') {
      h += sugg.suggestedVehicle==='car'
        ? `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">📦 <b>Pacote grande/pesado:</b> recomendamos <b>entrega de carro</b> — fralda e pacote grande podem não caber na moto. Você escolhe abaixo.</div>`
        : `<p class="small muted">Pacote pequeno/leve: moto costuma bastar e sai mais barato. Pacote grande/pesado, escolha carro.</p>`;
      h += `<div class="shift-info">📍 A taxa é calculada pela <b>localidade e distância</b> da loja até o endereço. Toque em <b>Calcular taxa de entrega</b> e veja o valor <b>antes de pagar</b>.</div>
      <label>Quem entrega?</label><div class="seg">
        <button class="${A.shopDeliveryVehicle==='loja'?'on':''}" onclick="captureShopFields();A.shopDeliveryVehicle='loja';A.shopQuoteFee=null;A.shopQuote=null;render()">🏪 Entrega da loja<br><span class="small">${cfg.freeAbove>0&&subtotal>=cfg.freeAbove?'frete grátis':'+ '+BRL(cfg.deliveryFee||0)}</span></button>
        <button class="${A.shopDeliveryVehicle==='moto'?'on':''}" onclick="captureShopFields();A.shopDeliveryVehicle='moto';A.shopQuoteFee=null;A.shopQuote=null;render()">🛵 Motoqueiro<br><span class="small">pela distância</span></button>
        <button class="${A.shopDeliveryVehicle==='car'?'on':''}" onclick="captureShopFields();A.shopDeliveryVehicle='car';A.shopQuoteFee=null;A.shopQuote=null;render()">🚗 Carro${sugg.suggestedVehicle==='car'?' ⭐':''}<br><span class="small">pacote grande</span></button>
      </div>`;
    }
    if (A.shopFulfillment==='pickup') {
      const today = saoPauloNow().date;
      const pickupDate = f['shop-pickup-date'] || today;
      const pickupTime = f['shop-pickup-time'] || '10:00';
      const scheduleLabel = pickupDate.split('-').reverse().join('/') + ' às ' + pickupTime;
      h += `<div class="shift-info">🏪 <b>Buscar na loja: sem taxa.</b> Escolha o dia e o horário. Depois de pagar, avisamos aqui quando estiver pronto.</div>
      <div class="row"><div><label>Dia para buscar</label><input id="shop-pickup-date" type="date" min="${today}" value="${esc(pickupDate)}" onchange="captureShopFields();render()"></div>
      <div><label>Horário para buscar</label><input id="shop-pickup-time" type="time" value="${esc(pickupTime)}" onchange="captureShopFields();render()"></div></div>
      <p class="small muted">Local: <b>${esc(cfg.pickupAddress||'')}</b></p>
      <a class="btn btn-green" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="${shopWhatsAppUrl(shopPickupMessage(items,subtotal,scheduleLabel,null))}">💬 Agendar pelo WhatsApp — 31 98260-3167</a>
      <p class="small muted">O botão já abre o WhatsApp com a mensagem pronta. A compra fica confirmada depois do pagamento aqui no app.</p>`;
    } else {
      if (A.shopDeliveryVehicle==='loja' && cfg.freeAbove>0 && subtotal<cfg.freeAbove) h += `<p class="small muted">Faltam ${BRL(cfg.freeAbove-subtotal)} em produtos para a entrega da loja sair grátis. Moto/carro é pela distância, sem frete grátis.</p>`;
      if (A.shopQuote) h += `<div class="cert-banner ok">📍 <b>Taxa de entrega: ${BRL(A.shopQuote.deliveryFee)}</b>${A.shopQuote.distanceKm!=null?' · cerca de '+String(A.shopQuote.distanceKm).replace('.',',')+' km':''} · ${esc(A.shopQuote.locality||'')}<br><span class="small">${esc(A.shopQuote.note||'')}</span></div>`;
      h += `<label>Rua</label><input id="shop-street" oninput="A.shopAddressChanged()" value="${esc(f['shop-street']!=null?f['shop-street']:(saved.street||''))}" placeholder="Rua onde entregar">
      <div class="row"><div><label>Número</label><input id="shop-number" oninput="A.shopAddressChanged()" value="${esc(f['shop-number']!=null?f['shop-number']:(saved.number||''))}"></div>
      <div><label>Bairro</label><input id="shop-neighborhood" oninput="A.shopAddressChanged()" value="${esc(f['shop-neighborhood']!=null?f['shop-neighborhood']:(saved.neighborhood||''))}"></div></div>
      <div class="row"><div><label>Cidade</label><input id="shop-city" oninput="A.shopAddressChanged()" value="${esc(f['shop-city']!=null?f['shop-city']:(saved.city||''))}" list="cuidago-cidades"></div>
      <div><label>Complemento</label><input id="shop-complement" oninput="A.shopAddressChanged()" value="${esc(f['shop-complement']||'')}"></div></div>`;
    }
    h += `<label>Observação (opcional)</label><input id="shop-note" value="${esc(f['shop-note']||'')}" placeholder="Ex.: entregar à tarde">
    ${A.shopFulfillment==='delivery'?`<button class="btn btn-blue" onclick="A.quoteShopDelivery()">📍 Calcular taxa de entrega (${A.shopDeliveryVehicle==='car'?'carro':A.shopDeliveryVehicle==='moto'?'moto':'loja'})</button>`:''}
    <div class="kv"><span>${A.shopFulfillment==='delivery'?(fee===0?'Entrega (frete grátis)':'Taxa de entrega'):'Buscar na loja'}</span><b>${fee==null?'calcule acima antes de pagar':fee>0?BRL(fee):'Sem taxa'}</b></div>
    <div class="kv"><span><b>Total do pedido</b></span><b>${fee==null?BRL(subtotal)+' + entrega':BRL(subtotal+fee)}</b></div>
    ${fee!=null?creditSummaryHtml(subtotal+fee):creditNoteHtml()}
    <div class="seg">
      <button class="${A.shopMethod==='pix'?'on':''}" onclick="captureShopFields();A.shopMethod='pix';render()">Pix</button>
      <button class="${A.shopMethod==='card'?'on':''}" onclick="captureShopFields();A.shopMethod='card';render()">Cartão</button>
    </div>
    <button class="btn btn-green" onclick="A.shopCheckout()">Fechar pedido e pagar${fee!=null?' '+BRL(creditBreakdown(subtotal+fee).charge):''}</button>
    ${prepaidNote()}<p class="small muted">Se o Pix ainda estiver aguardando aprovação do Asaas, você pode pagar com cartão.</p>`;
  }
  return h + `</div>`;
}
A.shopQty = function(id, delta){
  captureShopFields();
  const pr = ((A.shop||{}).products||[]).find(x=>x.id===id);
  const avail = pr ? (pr.stockAvailable!=null?pr.stockAvailable:pr.stock) : 0;
  A.shopCart[id] = Math.min(avail, Math.max(0, (Math.round(Number(A.shopCart[id])||0) + delta)));
  if (!A.shopCart[id]) delete A.shopCart[id];
  A.shopQuoteFee = null; A.shopQuote = null;
  render();
};
async function reloadShop(){
  A.shop = await api('GET','/shop');
  try { A.ads = await api('GET','/ads'); } catch(e){}
  if (A.user && ['family','caregiver'].includes(A.user.role)) { try { A.wallet = await api('GET','/wallet'); } catch(e){} }
}
A.shopCheckout = async function(){
  captureShopFields();
  const items = shopCartItems().map(it=>({productId:it.product.id, quantity:it.quantity}));
  if (!items.length) { A.err='Seu carrinho está vazio.'; render(); return; }
  const f = A.shopFields || {};
  const body = { items, fulfillment: A.shopFulfillment, deliveryVehicle: A.shopDeliveryVehicle, paymentMethod: A.shopMethod,
    note: String(f['shop-note']||'').trim() };
  if (A.shopFulfillment==='pickup') {
    body.pickupDate = String(f['shop-pickup-date']||'').trim();
    body.pickupTime = String(f['shop-pickup-time']||'').trim();
    if (!body.pickupDate || !body.pickupTime) { A.err='Para buscar sem taxa, escolha o dia e o horário da retirada.'; render(); return; }
  }
  if (A.shopFulfillment==='delivery' && A.shopQuoteFee==null) {
    A.err='Toque em Calcular taxa de entrega para ver a taxa pela distância antes de pagar.'; render(); return;
  }
  if (A.shopFulfillment==='delivery') {
    body.address = { street:String(f['shop-street']||'').trim(), number:String(f['shop-number']||'').trim(),
      neighborhood:String(f['shop-neighborhood']||'').trim(), city:String(f['shop-city']||'').trim(),
      complement:String(f['shop-complement']||'').trim() };
    if (!body.address.street || !body.address.city) { A.err='Para entrega, informe rua e cidade.'; render(); return; }
  }
  try {
    const r = await api('POST','/shop/checkout', body);
    A.shopCart = {}; A.shopQuoteFee = null; A.shopQuote = null;
    if (r.order) A.highlightShopOrderId = r.order.id;
    await reloadShop();
    A.msg = r.note || 'Pedido criado. Pague para confirmar.';
    if (r.order && r.order.paymentError) { A.err = r.order.paymentError; A.msg=''; }
    render(); window.scrollTo(0,0);
  } catch(e){ A.err=e.message; render(); }
};
A.quoteShopDelivery = async function(){
  captureShopFields();
  const f = A.shopFields || {};
  const address = { street:String(f['shop-street']||'').trim(), number:String(f['shop-number']||'').trim(),
    neighborhood:String(f['shop-neighborhood']||'').trim(), city:String(f['shop-city']||'').trim(),
    complement:String(f['shop-complement']||'').trim() };
  if (!address.street || !address.city) { A.err='Informe rua e cidade para calcular a entrega pela distância.'; render(); return; }
  const items = shopCartItems();
  const subtotal = Math.round(items.reduce((a,it)=>a+it.lineTotal,0)*100)/100;
  try {
    const r = await api('POST','/shop/delivery-quote',{ address, deliveryVehicle:A.shopDeliveryVehicle, subtotal });
    A.shopQuote = r;
    A.shopQuoteFee = r.deliveryFee;
    A.msg = 'Taxa de entrega: ' + BRL(r.deliveryFee) + (r.distanceKm!=null ? ' · cerca de ' + String(r.distanceKm).replace('.',',') + ' km' : ' · estimativa pela localidade') + '. Esse valor entra no total antes de pagar.';
    A.err = '';
    render();
  } catch(e){ A.err=e.message; render(); }
};
A.checkShopPayment = async function(id){
  try {
    const r = await api('POST','/shop/orders/'+id+'/payment-check',{});
    await reloadShop();
    const cm = paymentCheckMessage(r.order, '✅ Pagamento confirmado! A Gestora já recebeu seu pedido da lojinha.');
    if (cm.state==='err') { A.err=cm.msg; A.msg=''; } else { A.msg=cm.msg; A.err=''; }
    render();
  } catch(e){ A.err=e.message; render(); }
};
A.retryShopPayment = async function(id, method){
  try {
    const r = await api('POST','/shop/orders/'+id+'/payment-retry',{method});
    await reloadShop();
    if (r.order.paymentError) { A.err=r.order.paymentError; A.msg=''; }
    else A.msg = method==='card' ? 'Preencha o cartão aqui no CuidaGo, no formulário do pedido.' : 'Nova tentativa de Pix gerada.';
    render();
  } catch(e){ A.err=e.message; render(); }
};
A.cancelShopOrder = async function(id){
  if (!confirm('Cancelar este pedido da lojinha? Nada foi cobrado ainda.')) return;
  try {
    const r = await api('POST','/shop/orders/'+id+'/cancel',{});
    await reloadShop();
    A.msg = r.note || 'Pedido cancelado.';
    render();
  } catch(e){ A.err=e.message; render(); }
};

/* ---------- CuidaGo Entrega: motoqueiro + farmácias + transporte cuidador -- */
async function reloadDelivery(){ A.delivery = await api('GET','/delivery'); if (A.user && ['family','caregiver'].includes(A.user.role)) { try { A.wallet = await api('GET','/wallet'); } catch(e){} } }
function addrText(a){ return a ? [a.street,a.number,a.neighborhood,a.city,a.complement].filter(Boolean).join(', ') : '—'; }
function deliveryPayHtml(o){
  const pay = o.payment || {}; let h = '';
  if (o.status==='awaiting_payment' || o.status==='expired_unpaid') {
    h += `<p class="muted small">${esc(asaasStatusLabel(o))}</p>` + paymentDeclinedHtml(o, `A.retryDeliveryPayment('${o.id}',`);
    if (o.pixUnavailable) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Pix aguardando aprovação do Asaas.</b> Seu pedido <b>não foi cancelado</b>: pague com cartão agora ou tente o Pix de novo mais tarde.</div>`;
    else if (o.paymentError) h += `<p class="err">${esc(o.paymentError)}</p>`;
    if (o.paymentMethod==='pix' && o.payment && o.payment.chargeId && !o.payment.pixPayload) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>O QR Code Pix ainda não foi gerado pelo Asaas.</b>${o.payment.pixQrError ? ' Motivo: '+esc(o.payment.pixQrError) : ''} Não pague de novo e não precisa entrar no Asaas: toque no botão abaixo para gerar o QR aqui dentro do CuidaGo.</div><button class="btn btn-blue" onclick="A.checkDeliveryPayment('${o.id}')">📷 Gerar QR Code Pix aqui</button>`;
    if (pay.pixQrImage) h += `<img class="preview" alt="QR Code Pix" src="data:image/png;base64,${pay.pixQrImage}">`;
    if (pay.pixPayload) h += `<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(pay.pixPayload)}</textarea>`;
    h += cardFormHtml('delivery-card-'+o.id,'delivery',o.id,o.chargeAmount!=null?o.chargeAmount:o.total);
    h += `<button class="btn btn-green" onclick="A.checkDeliveryPayment('${o.id}')">Já paguei — conferir</button>`;
    if (!pay.chargeId && pay.provider!=='simulado') h += `<button class="btn btn-ghost" onclick="A.retryDeliveryPayment('${o.id}','pix')">🔁 Tentar Pix de novo</button>`;
    h += `<button class="btn btn-ghost" onclick="A.cancelDelivery('${o.id}')">Cancelar</button>`;
  } else if (pay.status==='paid' && ['paid_waiting_pharmacy','waiting_courier'].includes(o.status)) {
    h += `<div class="cert-banner ok">✅ Pagamento confirmado.</div>`;
    if (o.status==='waiting_courier' && !o.courierId) {
      const who = o.vehicleType==='car' ? 'motorista' : 'motoqueiro';
      h += `<div class="card" style="border:2px solid #f59e0b"><h3 style="margin-top:0">🤖 CuidaGo automático</h3>
      <p class="small">Estamos chamando ${who} (busca em raio de <b>${o.searchRadiusKm||25} km</b>, ampliando sozinha). ${o.courierAcceptAlertAt?'Ainda ninguém aceitou — escolha o que fazer, sem depender da Gestora:':'Se demorar, você poderá:'}</p>
      <button class="btn btn-blue btn-sm" onclick="A.deliveryWaitMore('${o.id}')">⏳ Aguardar mais (ampliar busca)</button>
      <label>Aumentar entrega p/ atrair ${who} — bônus 100% dele (R$)</label>
      <div class="row"><input id="bonus-${o.id}" type="number" min="1" max="500" step="1" value="5" style="margin:0">
      <button class="btn btn-green btn-sm" style="width:auto;margin:0" onclick="A.deliveryIncrease('${o.id}')">💰 Aumentar entrega</button></div>
      ${o.vehicleType==='moto'?`<button class="btn btn-ghost btn-sm" onclick="A.deliverySwitchCar('${o.id}')">🚗 Trocar moto por carro</button>`:''}
      ${['pharmacy','shop'].includes(o.kind)?`<button class="btn btn-ghost btn-sm" onclick="A.deliveryPickupInstead('${o.id}')">🏪 Retirar no local (estorna a entrega)</button>`:''}
      <button class="btn btn-red btn-sm" onclick="A.cancelDelivery('${o.id}')">Cancelar com estorno total</button></div>`;
      if (o.extraPayment && ['pending','declined'].includes(o.extraPayment.status)) {
        h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">Valor extra de <b>${BRL(o.extraPayment.amount)}</b> ${o.extraPayment.status==='declined'?'❌ <b>Cartão NEGADO</b> — tente outro cartão ou Pix.':'aguardando pagamento.'}
        ${o.extraPayment.pixQrImage?`<img class="preview" alt="QR Code Pix" src="data:image/png;base64,${o.extraPayment.pixQrImage}">`:''}
        ${o.extraPayment.pixPayload?`<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(o.extraPayment.pixPayload)}</textarea>`:''}
        ${creditSummaryHtml(o.extraPayment.amount,o.extraPayment.creditApplied||0,'Total do valor extra')}${paymentResultBanner(o.extraPayment,'Valor extra liberado')}${cardFormHtml('extra-card-'+o.id,'delivery-extra',o.id,o.extraPayment.chargeAmount!=null?o.extraPayment.chargeAmount:o.extraPayment.amount)}
        <button class="btn btn-green btn-sm" onclick="A.checkDeliveryPayment('${o.id}')">Já paguei o extra — conferir</button></div>`;
      }
    } else {
      h += `<button class="btn btn-ghost btn-sm" onclick="A.cancelDelivery('${o.id}')">Cancelar antes da coleta (estorno total)</button>`;
    }
  }
  return h;
}
function deliveryOrderHtml(o, viewerRole){
  const kindLabel = o.kind==='pharmacy' ? '💊 Farmácia ' + esc(o.pharmacyName||'') + (o.fulfillment==='car'?' · 🚗 entrega de carro':o.fulfillment==='moto'?' · 🛵 entrega de moto':' · entrega da farmácia')
    : o.kind==='elderly_ride' ? '🚗 Carro para o idoso' + (o.roundTrip?' (ida + espera + volta)':' (só ida)') + (o.companion?' + acompanhante':'') + (o.wheelchair?' · cadeira de rodas':'')
    : o.kind==='person_ride' ? (o.vehicleType==='car'?'🚗 Corrida de carro':'🛵 Corrida de moto') + ' — para você'
    : o.kind==='caregiver_ride' ? (o.vehicleType==='car'?'🚗 Carro':'🛵 Moto') + ' — transporte do cuidador até o plantão'
    : o.kind==='shop' ? '🛒 Lojinha Prepara Téc' : '📦 Busca/entrega avulsa';
  let h = `<div class="card">${['family','caregiver'].includes(viewerRole)?paymentResultBanner(o.payment,'Pagamento liberado'):''}<div class="kv"><span><b>${kindLabel}</b></span><b>${BRL(o.total)}</b></div>
  <span class="pill ${o.status==='delivered'?'green':o.status==='cancelled'||o.status==='expired_unpaid'?'red':'blue'}">${esc(o.statusLabel||o.status)}</span>
  <span class="small muted"> ${dt(o.createdAt)}${o.distanceKm!=null?' · '+String(o.distanceKm).replace('.',',')+' km':''}</span>`;
  if ((o.items||[]).length) h += o.items.map(it=>`<div class="kv"><span>${it.quantity}x ${esc(it.name)}${it.size?' ('+esc(it.size)+')':''}</span><b>${BRL(it.lineTotal)}</b></div>`).join('');
  if (o.packageSize==='grande' || o.weightKg>=10) h += `<p class="small">📦 <b>Pacote grande/pesado</b>${o.weightKg?' · '+String(o.weightKg).replace('.',',')+' kg':''} — entrega de ${o.vehicleType==='car'?'carro':'moto'}.</p>`;
  if (o.description) h += `<p class="small">📝 ${esc(o.description)}</p>`;
  if (o.kind==='elderly_ride' && o.roundTrip) {
    const elapsed = o.waitElapsedMinutes!=null ? o.waitElapsedMinutes : (o.waitActualMinutes||0);
    h += `<div class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">🕐 <b>Ida + espera + volta</b>: estimativa paga de <b>${o.waitEstimatedMinutes||0} min</b> de espera (${o.waitFreeMinutes||0} min grátis, depois ${BRL(o.waitPerMinute||0)}/min).${o.status==='waiting_destination'?` <b>Relógio rodando: ${elapsed} min.</b>`:''}${o.waitActualMinutes!=null?` Espera real: <b>${o.waitActualMinutes} min</b>.`:''} Teto: ${o.waitCapMinutes||300} min. <b>Passou do tempo pago, só continua com extensão autorizada e paga antes — não existe pagar depois.</b></div>`;
    if (o.waitAuthorizationRequired) h += `<div class="cert-banner" style="background:#fde8e8;border:1px solid #c0392b">⚠️ <b>Tempo de espera pago acabou.</b> Autorize e pague +1h agora para o motorista continuar esperando.</div>`;
    if (['family','caregiver'].includes(viewerRole) && ['collected','waiting_destination'].includes(o.status)) {
      if (o.extraPayment && ['pending','declined'].includes(o.extraPayment.status)) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">Extensão de espera de <b>${BRL(o.extraPayment.amount)}</b> ${o.extraPayment.status==='declined'?'❌ <b>Cartão NEGADO</b> — tente outro cartão ou Pix.':'aguardando pagamento'} — só vale depois de confirmado, antes de continuar além do tempo pago.${o.extraPayment.pixQrImage?`<img class="preview" alt="QR Code Pix" src="data:image/png;base64,${o.extraPayment.pixQrImage}">`:''}${o.extraPayment.pixPayload?`<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(o.extraPayment.pixPayload)}</textarea>`:''}${creditSummaryHtml(o.extraPayment.amount,o.extraPayment.creditApplied||0,'Total da extensão')}${paymentResultBanner(o.extraPayment,'Extensão liberada')}${cardFormHtml('extra-card-'+o.id,'delivery-extra',o.id,o.extraPayment.chargeAmount!=null?o.extraPayment.chargeAmount:o.extraPayment.amount)}<button class="btn btn-green btn-sm" onclick="A.checkDeliveryPayment('${o.id}')">Já paguei a extensão — conferir</button></div>`;
      else h += `<button class="btn btn-blue btn-sm" onclick="A.extendWaiting('${o.id}')">⏳ Autorizar +1h de espera (${BRL(60*(o.waitPerMinute||0.75))})</button>`;
    }
  }
  if (o.kind==='pharmacy' && ['moto','car'].includes(o.fulfillment) && ['waiting_courier','courier_accepted'].includes(o.status)) {
    h += o.pharmacyPreparing
      ? `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">🧺 <b>Farmácia separando</b> há ${o.preparingMinutes||0} min · ${o.courierId ? (o.vehicleType==='car'?'motorista':'motoqueiro')+' já aceitou e está a caminho — coleta só quando a farmácia marcar pronto.' : (o.vehicleType==='car'?'motorista':'motoqueiro')+' já foi acionado ao mesmo tempo.'}</div>`
      : `<div class="cert-banner ok">🧺 <b>Farmácia marcou pronto</b> para coleta.</div>`;
  }
  if (o.courierAcceptAlertAt && o.status==='waiting_courier' && !o.courierId) h += `<div class="cert-banner" style="background:#fde8e8;border:1px solid #c0392b">⏳ Nenhum ${o.vehicleType==='car'?'motorista':'motoqueiro'} aceitou ainda. Pedido continua pago e aberto; Gestora já foi avisada.</div>`;
  if (o.productSubtotal>0) h += `<div class="kv"><span>Produtos</span><b>${BRL(o.productSubtotal)}</b></div>`;
  h += `<div class="kv"><span>${['caregiver_ride','elderly_ride','person_ride'].includes(o.kind)?'Corrida':'Entrega'}</span><b>${BRL(o.deliveryFee)}</b></div>`;
  if (['family','caregiver'].includes(viewerRole)) h += creditSummaryHtml(o.total,o.creditApplied||0,'Total do pedido');
  if (viewerRole==='courier' && o.courierAmount!=null) h += `<div class="kv"><span>Você recebe</span><b>${BRL(o.courierAmount)}</b></div>`;
  if (viewerRole==='pharmacy' && o.pharmacyAmount!=null) h += `<div class="kv"><span>Sua loja recebe</span><b>${BRL(o.pharmacyAmount)}</b></div>${o.productNetSubtotal!=null?`<p class="small muted">Produtos: você recebe ${BRL(o.productNetSubtotal)} integralmente${o.fulfillment==='pharmacy_own'?' + a taxa da sua entrega':''}. A comissão já estava embutida no preço que o cliente pagou.</p>`:''}`;
  if (viewerRole==='courier') h += payMethodBanner(o.paymentMethod,'corrida');
  if (viewerRole==='pharmacy') h += payMethodBanner(o.paymentMethod,'pedido');
  if (viewerRole==='manager') h += `<button class="btn btn-blue btn-sm" onclick="A.openManagerOrderFrom('${esc(o.id)}')">🧾 Ver o pedido na aba Pedidos</button><div class="kv"><span>Comissão CuidaGo</span><b>${BRL((o.commissionAmount||0)+(o.platformAmount||0))}</b></div>
    <div class="kv"><span>Farmácia / motoqueiro</span><b>${BRL(o.pharmacyAmount||0)} / ${BRL(o.courierAmount||0)}</b></div>`;
  const rideKind = ['caregiver_ride','elderly_ride','person_ride'].includes(o.kind);
  h += `<div class="kv"><span>${rideKind?'Embarque':'Coleta'}</span><b>${esc(addrText(o.pickupAddress))}</b></div>
  <div class="kv"><span>${rideKind?'Destino':'Entrega'}</span><b>${esc(addrText(o.dropoffAddress))}</b></div>`;
  if (o.courierName) h += `<div class="kv"><span>${o.vehicleType==='car'?'Motorista':'Motoqueiro'}</span><b>${esc(o.courierName)}${o.courierPlate?' · placa '+esc(o.courierPlate):''}</b></div>`;
  if (o.courierLat!=null && ['courier_accepted','collected'].includes(o.status)) {
    h += `<p class="small">📍 ${o.vehicleType==='car'?'Motorista':'Motoqueiro'} no mapa: <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${o.courierLat}&mlon=${o.courierLng}#map=16/${o.courierLat}/${o.courierLng}">ver localização</a> <span class="muted">(${dt(o.courierLocAt)})</span></p>`;
  }
  if (o.pickupPhoto) h += `<p class="small muted">Foto da coleta:</p><img class="preview" src="${esc(o.pickupPhoto)}" alt="Foto da coleta">`;
  if (o.deliveryPhoto) h += `<p class="small muted">Foto da entrega${o.receiverName?' — recebeu: '+esc(o.receiverName):''}</p><img class="preview" src="${esc(o.deliveryPhoto)}" alt="Foto da entrega">`;
  if (viewerRole==='family' || viewerRole==='caregiver') h += deliveryPayHtml(o);
  if (viewerRole==='pharmacy' && (o.status==='paid_waiting_pharmacy' || (o.pharmacyPreparing && ['waiting_courier','courier_accepted'].includes(o.status)))) {
    h += ['moto','car'].includes(o.fulfillment)
      ? `<button class="btn btn-green" onclick="A.pharmacyReady('${o.id}')">🧺 Separado — pronto para o ${o.fulfillment==='car'?'motorista':'motoqueiro'} coletar</button>`
      : `<button class="btn btn-green" onclick="A.pharmacyOwnOut('${o.id}')">🛵 Saiu para entrega (entrega própria)</button>`;
  }
  if (viewerRole==='pharmacy' && (o.status==='ready_pickup' || (o.status==='out_for_delivery' && o.fulfillment==='pharmacy_own'))) {
    h += `<label>Foto da entrega</label><input type="file" accept="image/*" id="del-photo-${o.id}">
    <label>Nome de quem recebeu</label><input id="del-receiver-${o.id}" placeholder="Nome de quem recebeu">
    <button class="btn btn-green" onclick="A.deliverOrder('${o.id}')">✅ Confirmar entrega</button>`;
  }
  if (viewerRole==='courier' && o.status==='waiting_courier' && !o.courierId) {
    h += `<button class="btn btn-green" onclick="A.acceptDelivery('${o.id}')">Aceitar corrida — ganho ${BRL(o.courierAmount||0)}</button>
    <p class="small muted">Endereço exato de coleta e entrega aparece depois que você aceitar.</p>`;
  }
  if (viewerRole==='courier' && o.status==='courier_accepted') {
    if (o.pharmacyPreparing) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⏳ <b>Aguardando a farmácia separar</b> (há ${o.preparingMinutes||0} min). Você já foi acionado em paralelo; a coleta libera quando ela marcar pronto.</div>`;
    else {
      if (!['caregiver_ride','elderly_ride','person_ride'].includes(o.kind)) h += `<label>Foto da coleta (encomenda na sua mão)</label><input type="file" accept="image/*" id="col-photo-${o.id}">`;
      h += `<button class="btn btn-green" onclick="A.collectDelivery('${o.id}')">${o.kind==='caregiver_ride'?'✅ Cuidador embarcou':o.kind==='elderly_ride'?'✅ Idoso embarcou':o.kind==='person_ride'?'✅ Passageiro embarcou':'📦 Coletei a encomenda'}</button>`;
    }
    h += `<button class="btn btn-ghost btn-sm" onclick="A.withdrawDelivery('${o.id}')">Não poderei ir — desistir e chamar outro</button>`;
  }
  if (viewerRole==='courier' && o.status==='collected') {
    if (!['caregiver_ride','elderly_ride','person_ride'].includes(o.kind)) h += `<label>Foto da entrega</label><input type="file" accept="image/*" id="del-photo-${o.id}">
    <label>Nome de quem recebeu</label><input id="del-receiver-${o.id}" placeholder="Nome de quem recebeu">`;
    if (o.kind==='elderly_ride' && o.roundTrip) h += `<button class="btn btn-blue" onclick="A.waitStart('${o.id}')">🕐 Cheguei ao destino — iniciar espera</button>`;
    else h += `<button class="btn btn-green" onclick="A.deliverOrder('${o.id}')">${o.kind==='caregiver_ride'?'✅ Chegamos ao plantão':['elderly_ride','person_ride'].includes(o.kind)?'✅ Chegamos ao destino':'✅ Entreguei'}</button>`;
  }
  if (viewerRole==='courier' && o.status==='waiting_destination') {
    h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">🕐 <b>Aguardando no destino: ${o.waitElapsedMinutes||0} min</b> (estimativa paga ${o.waitEstimatedMinutes||0} min). ${o.waitAuthorizationRequired?'<b>Tempo pago acabou: família precisa autorizar e pagar +1h para você continuar esperando.</b>':'Fique por perto.'}</div>
    <button class="btn btn-green" onclick="A.waitEnd('${o.id}')">🚗 Consulta terminou — voltar com o idoso</button>`;
  }
  if (viewerRole==='courier' && o.status==='returning') {
    h += `<button class="btn btn-green" onclick="A.deliverOrder('${o.id}')">✅ Chegamos de volta</button>`;
  }
  if (o.kind==='person_ride' && ['family','courier'].includes(viewerRole) && o.courierId && !['cancelled','expired_unpaid'].includes(o.status)) {
    const msgs = (A.deliveryMessages||{})[o.id];
    h += `<div class="card" style="margin-top:10px"><h3 style="margin-top:0">💬 Conversa da corrida</h3>`;
    if (!msgs) h += `<button class="btn btn-blue btn-sm" onclick="A.loadDeliveryChat('${o.id}')">Abrir conversa</button>`;
    else {
      h += `<div class="chat-box">` + msgs.map(m=>`<div class="msg ${m.fromUserId===A.user.id?'mine':'theirs'}">${esc(m.text)}<div class="t">${dt(m.createdAt)}</div></div>`).join('') + `</div>
      <form onsubmit="return A.sendDeliveryChat(event,'${o.id}')"><div class="row"><input name="text" required placeholder="Escreva sua mensagem…" style="margin:0"><button class="btn btn-blue" style="width:auto;margin:0;padding:11px 18px" type="submit">Enviar</button></div></form>
      <p class="small muted">Sem troca de telefone — a conversa fica só aqui no app.</p>`;
    }
    h += `</div>`;
  }
  if (o.kind==='person_ride' && viewerRole==='family' && o.status==='delivered') {
    h += o.rating
      ? `<p class="small">Sua avaliação: ${'★'.repeat(o.rating.stars)}${'☆'.repeat(5-o.rating.stars)}</p>`
      : `<div class="card" style="margin-top:10px"><h3 style="margin-top:0">⭐ Avalie a corrida</h3><div class="row">${[1,2,3,4,5].map(n=>`<button class="btn btn-ghost" onclick="A.rateDelivery('${o.id}',${n})">${n} ★</button>`).join('')}</div></div>`;
  }
  return h + `</div>`;
}
function deliveryAddressFields(prefix, saved){
  saved = saved || {};
  return `<label>Rua</label><input id="${prefix}-street" value="${esc(saved.street||'')}" placeholder="Rua">
  <div class="row"><div><label>Número</label><input id="${prefix}-number" value="${esc(saved.number||'')}"></div>
  <div><label>Bairro</label><input id="${prefix}-neighborhood" value="${esc(saved.neighborhood||'')}"></div></div>
  <div class="row"><div><label>Cidade</label><input id="${prefix}-city" value="${esc(saved.city||'')}" placeholder="Cidade" list="cuidago-cidades"></div>
  <div><label>Complemento</label><input id="${prefix}-complement" value="${esc(saved.complement||'')}"></div></div>`;
}
function readAddressFields(prefix){
  const v = id => { const el=document.getElementById(prefix+'-'+id); return el ? el.value.trim() : ''; };
  return { street:v('street'), number:v('number'), neighborhood:v('neighborhood'), city:v('city'), complement:v('complement') };
}
function pharmacyCustomerPrice(pr){
  if (!pr) return 0;
  // Preco fixo: nao muda na retirada, entrega da loja ou entrega CuidaGo.
  return Math.round((Number(pr.price)||0)*100)/100;
}
function storeGrossPreview(net, pct){
  const n=Number(net)||0, c=Math.min(90,Math.max(0,Number(pct)||0));
  return Math.round((n/(1-c/100))*100)/100;
}

// Tipo da loja para a lista de lojistas (farmacia, mercado, padaria,
// comida). Cadastro novo escolhe o tipo; loja antiga infere pelo nome.
function storeTypeInfo(ph){
  const t = String((ph&&ph.storeType)||'').toLowerCase();
  const n = String((ph&&ph.name)||'').toLowerCase();
  if (t==='farmacia' || /farm[aá]cia|drogaria/.test(n)) return {icon:'💊', label:'Farmácia'};
  if (t==='mercado' || /supermercado|mercado|mercearia|hortifruti/.test(n)) return {icon:'🛒', label:'Supermercado'};
  if (t==='padaria' || /padaria|panificadora|confeitaria/.test(n)) return {icon:'🥖', label:'Padaria'};
  if (t==='comida' || /restaurante|lanche|pizza|hamburg|marmita|a[cç]a[ií]|comida/.test(n)) return {icon:'🍔', label:'Comida'};
  return {icon:'🏪', label:'Loja'};
}
// SO lojistas: lista de lojas aprovadas; clicar abre produtos/carrinho/
// pedido daquela loja. Sem atalho de moto/carro/encomenda aqui dentro —
// a entrega pela loja ou motoqueiro e escolha do fechamento do pedido.
function storesOnlyHtml(){
  const d = A.delivery || { pharmacies:[], products:[], myOrders:[], config:{} };
  let h = '';
  const pharmacies = (d.pharmacies||[]).filter(ph=>ph.status==='approved');
  h += `<p class="small muted">Toque numa loja para ver os produtos dela e fazer o pedido. Você paga antes, Pix ou cartão.</p>`;
  if (!pharmacies.length) h += (d.pendingStores>0
    ? `<div class="empty">🏪 <b>${d.pendingStores} loja(s) já se cadastraram</b> e estão aguardando aprovação da Gestora.<br>Assim que a Gestora aprovar e a loja cadastrar os produtos, ela aparece aqui para você pedir.</div>`
    : `<div class="empty">Nenhuma loja parceira aprovada ainda.<br>Quando uma farmácia, supermercado ou outra loja se cadastrar e a Gestora aprovar, ela aparece aqui com os produtos.</div>`);
  pharmacies.forEach(ph=>{
    const products = (d.products||[]).filter(pr=>pr.pharmacyId===ph.id && pr.active);
    const ti = storeTypeInfo(ph);
    const open = A.openStoreId===ph.id;
    const logoHtml = ph.logo
      ? `<img src="${esc(ph.logo)}" alt="Logotipo de ${esc(ph.name)}" style="width:64px;height:64px;border-radius:14px;object-fit:cover;flex:0 0 64px;background:#eef2ff">`
      : `<div style="width:64px;height:64px;border-radius:14px;flex:0 0 64px;background:#eef2ff;display:flex;align-items:center;justify-content:center;font-size:32px">${ti.icon}</div>`;
    h += `<div class="card"><div onclick="A.toggleStore('${ph.id}')" style="cursor:pointer;display:flex;gap:12px;align-items:center">${logoHtml}<div style="min-width:0;flex:1"><h3 style="margin:0">${esc(ph.name)} <span class="pill blue">${ti.icon} ${ti.label}</span></h3><p class="small muted" style="margin:4px 0 0">📍 ${esc(addrText(ph.address))}</p><p class="small muted" style="margin:2px 0 0">${products.length?products.length+' produto(s)':'ainda sem produtos'} · <b>${open?'toque para fechar ▲':'toque para ver os produtos ›'}</b></p></div></div>`;
    if (!open) { h += `</div>`; return; }
    if (!products.length) h += `<p class="small muted">✅ Loja aprovada — ainda está cadastrando os produtos e preços. Volte daqui a pouco para pedir.</p>`;
    products.forEach(pr=>{
      const qty = Math.max(0, Math.round(Number((A.pharmCart||{})[pr.id])||0));
      const avail = pr.stockAvailable!=null?pr.stockAvailable:pr.stock;
      const ownOk = ph.ownDelivery!==false, cuidagoOk = ph.motoDelivery!==false;
      const mainPrice = pharmacyCustomerPrice(pr);
      const photoHtml = pr.photo
        ? `<img src="${esc(pr.photo)}" alt="Foto de ${esc(pr.name)}" style="width:112px;height:112px;border-radius:14px;object-fit:cover;flex:0 0 112px;background:#eef2ff">`
        : `<div style="width:112px;height:112px;border-radius:14px;flex:0 0 112px;background:#eef2ff;display:flex;align-items:center;justify-content:center;font-size:44px">${ti.icon}</div>`;
      h += `<div style="display:flex;gap:12px;padding:14px 0;border-top:1px solid var(--line)">${photoHtml}<div style="min-width:0;flex:1">
        <b style="font-size:16px">${esc(pr.name)}</b>${pr.size?' <span class="small muted">— '+esc(pr.size)+'</span>':''}${pr.packageSize==='grande'?' 📦 <b>pacote grande</b>':''}
        ${pr.description?`<p class="small muted" style="margin:4px 0">${esc(pr.description)}</p>`:''}
        <p class="small muted" style="margin:4px 0">${avail>0?avail+' em estoque':'<b style="color:#b91c1c">esgotado</b>'} · preço fixo</p>
        <b style="font-size:18px">${BRL(mainPrice)}</b>
        <div style="display:flex;align-items:center;gap:8px;margin-top:8px">
          <button class="btn btn-ghost btn-sm" style="width:42px;margin:0" ${qty<=0?'disabled':''} onclick="A.pharmQty('${ph.id}','${pr.id}',-1)" aria-label="Diminuir quantidade">−</button>
          <b style="min-width:64px;text-align:center">${qty} no carrinho</b>
          <button class="btn btn-blue btn-sm" style="width:auto;margin:0" ${qty>=avail?'disabled':''} onclick="A.pharmQty('${ph.id}','${pr.id}',1)">＋ Adicionar</button>
        </div></div></div>`;
    });
    h += `</div>`;
  });
  const cartPharmacy = pharmacies.find(ph=>ph.id===A.pharmId) || null;
  if (cartPharmacy && cartPharmacy.ownDelivery===false && A.pharmFulfillment==='pharmacy_own') A.pharmFulfillment='moto';
  if (cartPharmacy && cartPharmacy.motoDelivery===false && A.pharmFulfillment!=='pharmacy_own') A.pharmFulfillment='pharmacy_own';
  const cartItems = Object.keys(A.pharmCart||{}).map(id=>{
    const pr=(d.products||[]).find(x=>x.id===id); const qty=Math.round(Number(A.pharmCart[id])||0);
    const unit=pharmacyCustomerPrice(pr);
    return pr&&qty>0?{pr,qty,unit,line:Math.round(unit*qty*100)/100}:null;
  }).filter(Boolean);
  if (cartItems.length) {
    const subtotal = Math.round(cartItems.reduce((a,it)=>a+it.line,0)*100)/100;
    const saved = ((A.extras||{}).savedAddresses||[])[0] || {};
    h += `<div class="card"><h3 style="margin-top:0">🧺 Carrinho${cartPharmacy?' — '+esc(cartPharmacy.name):''}</h3>
    ${cartItems.map(it=>`<div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)">${it.pr.photo?`<img src="${esc(it.pr.photo)}" alt="" style="width:52px;height:52px;border-radius:10px;object-fit:cover;flex:0 0 52px;background:#eef2ff">`:''}<div style="flex:1;min-width:0"><b>${esc(it.pr.name)}</b><br><span class="small muted">${BRL(it.unit)} cada</span><div style="display:flex;align-items:center;gap:6px;margin-top:4px"><button class="btn btn-ghost btn-sm" style="width:36px;margin:0" onclick="A.pharmQty('${cartPharmacy?cartPharmacy.id:''}','${it.pr.id}',-1)">−</button><b>${it.qty}</b><button class="btn btn-blue btn-sm" style="width:36px;margin:0" onclick="A.pharmQty('${cartPharmacy?cartPharmacy.id:''}','${it.pr.id}',1)">＋</button></div></div><b>${BRL(it.line)}</b></div>`).join('')}
    <div class="kv"><span>Produtos</span><b>${BRL(subtotal)}</b></div>
    <p class="small muted"><b>O preço dos produtos é fixo</b> e não muda conforme quem entrega. Na entrega CuidaGo, a taxa pela distância entra separada; na entrega da loja, não há taxa de entrega do CuidaGo.</p>
    ${cartSuggestion(cartItems.map(it=>({pr:it.pr,quantity:it.qty}))).suggestedVehicle==='car'
      ? '<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">📦 <b>Pacote grande/pesado:</b> recomendamos <b>entrega de carro</b> — pode não caber na moto. Você escolhe abaixo.</div>'
      : '<p class="small muted">Pacote pequeno/leve: moto costuma bastar. Pacote grande/pesado, escolha carro.</p>'}
    <label>Como quer receber?</label><div class="seg">
      <button class="${A.pharmFulfillment==='moto'?'on':''}" ${cartPharmacy&&cartPharmacy.motoDelivery===false?'disabled':''} onclick="A.pharmFulfillment='moto';render()">🛵 Motoqueiro CuidaGo</button>
      <button class="${A.pharmFulfillment==='car'?'on':''}" ${cartPharmacy&&cartPharmacy.motoDelivery===false?'disabled':''} onclick="A.pharmFulfillment='car';render()">🚗 Carro CuidaGo${cartSuggestion(cartItems.map(it=>({pr:it.pr,quantity:it.qty}))).suggestedVehicle==='car'?' ⭐':''}</button>
      <button class="${A.pharmFulfillment==='pharmacy_own'?'on':''}" ${cartPharmacy&&cartPharmacy.ownDelivery===false?'disabled':''} onclick="A.pharmFulfillment='pharmacy_own';render()">🏪 Entrega da loja</button>
    </div>
    <h3>Endereço de entrega</h3>${deliveryAddressFields('pharm-drop', saved)}
    <label>Observação (opcional)</label><input id="pharm-note" placeholder="Ex.: tocar interfone">
    <p class="small muted">Entrega CuidaGo: taxa calculada pela distância, separada do produto. Entrega da loja: sem taxa de entrega do CuidaGo.</p>
    <button class="btn btn-blue btn-sm" onclick="A.quotePharmacy(${subtotal})">Ver taxa de entrega e total</button>
    ${A.pharmQuote&&A.pharmQuote.fulfillment===A.pharmFulfillment?`<div class="kv"><span>Taxa de entrega</span><b>${BRL(A.pharmQuote.deliveryFee)}</b></div><div class="kv"><span>Total (produtos + entrega)</span><b>${BRL(subtotal+A.pharmQuote.deliveryFee)}</b></div><p class="small muted">${esc(A.pharmQuote.note||'')}</p>`:''}${creditNoteHtml()}
    <div class="seg"><button class="${A.deliveryMethod==='pix'?'on':''}" onclick="A.deliveryMethod='pix';render()">Pix</button>
    <button class="${A.deliveryMethod==='card'?'on':''}" onclick="A.deliveryMethod='card';render()">Cartão</button></div>
    <button class="btn btn-green" onclick="A.pharmacyCheckout()">Pagar antes e fechar pedido</button></div>`;
  }
  return h;
}
function viewStores(){
  return `<h1>🛒 Lojas de entrega</h1>${banner()}
  <p class="small muted"><b>Farmácia, mercado, comida e muito mais — pediu, chegou.</b></p>` + storesOnlyHtml();
}
function viewDeliveryFamily(opts){
  opts = opts || {};
  const d = A.delivery || { pharmacies:[], products:[], myOrders:[], config:{} };
  const cfg = d.config || {};
  let h = (opts.skipOrders ? `<h2>🛵 CuidaGo Entrega — encomenda e carro para o idoso</h2>` : `<h1>🛵 CuidaGo Entrega</h1>${banner()}`) + `
  <div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">📦 <b>Só encomendas:</b> remédio, fralda, documento, exame. <b>Não transportamos pessoa/idoso de moto.</b> Não envie dinheiro vivo, joias, armas, drogas ou itens proibidos.</div>
  <p class="small muted">Corrida a partir de ${BRL(cfg.minFee||6)} (base ${BRL(cfg.baseFee||2)} + ${BRL(cfg.perKm||1.1)}/km + ${BRL(cfg.perMinute||0.15)}/min estimado). Você paga antes, Pix ou cartão.</p>${prepaidNote()}`;
  if (!opts.skipOrders && (d.myOrders||[]).length) h += `<h2>Meus pedidos de entrega</h2>` + d.myOrders.map(o=>deliveryOrderHtml(o, A.user.role)).join('');
  const saved = ((A.extras||{}).savedAddresses||[])[0] || {};
  h += `<div class="card"><h3 style="margin-top:0">🚗 Carro para o idoso</h3>
  <p class="small muted">Consulta, exame ou hospital — durante o plantão ou agendado. <b>Idoso só de carro, nunca de moto.</b> Preço a partir de ${BRL(cfg.carMinFee||8)}; você vê o valor antes de confirmar e paga Pix/cartão.</p>
  <label>Destino (consulta/exame/hospital)</label><input id="elderly-desc" placeholder="Ex.: consulta cardiologista" value="${esc(elderlyDraft().description||'')}">
  <label>Data/hora (se agendado)</label><input id="elderly-when" type="datetime-local" value="${esc(elderlyDraft().scheduledAt||'')}">
  <h3>Buscar o idoso em</h3>${deliveryAddressFields('elderly-pickup', elderlyDraft().pickupAddress||saved)}
  <h3>Levar para</h3>${deliveryAddressFields('elderly-drop', elderlyDraft().dropoffAddress||{})}
  ${elderlyOptionsHtml(cfg)}
  <button class="btn btn-blue" onclick="A.quoteElderly()">Ver valor estimado</button>
  ${A.elderlyQuote?`<div class="price-big">${BRL(A.elderlyQuote.deliveryFee)}</div>
  ${A.elderlyForm&&A.elderlyForm.roundTrip?`<p class="small">Ida ${BRL(A.elderlyQuote.oneWayFee)} + volta ${BRL(A.elderlyQuote.oneWayFee)} + espera estimada de ${A.elderlyQuote.waiting.estimatedMinutes} min (${A.elderlyQuote.waiting.freeMinutes} min de tolerância grátis) ${BRL(A.elderlyQuote.waiting.fee)}.</p>`:`<p class="small"><b>Só ida:</b> uma corrida de ${BRL(A.elderlyQuote.oneWayFee)}. Na volta, chame outro carro quando quiser.</p>`}<p class="small">${A.elderlyForm&&A.elderlyForm.companion?'👥 Com acompanhante':'👤 Idoso sozinho'} · ${A.elderlyForm&&A.elderlyForm.wheelchair?'♿ Cadeira de rodas':'Sem cadeira de rodas'}.</p>
  <div class="seg"><button class="${A.deliveryMethod==='pix'?'on':''}" onclick="A.captureElderlyDraft();A.deliveryMethod='pix';render()">Pix</button>
  <button class="${A.deliveryMethod==='card'?'on':''}" onclick="A.captureElderlyDraft();A.deliveryMethod='card';render()">Cartão</button></div>
  ${creditSummaryHtml(A.elderlyQuote.deliveryFee)}${prepaidNote()}<button class="btn btn-green" onclick="A.callElderlyCar()">Pagar estimativa e chamar carro por ${BRL(creditBreakdown(A.elderlyQuote.deliveryFee).charge)}</button>`:''}
  </div>`;
  h += `<div class="card"><h3 style="margin-top:0">📦 Buscar / levar encomenda</h3>
  <p class="small muted">Ex.: buscar remédio numa farmácia, levar exame, buscar documento. Descreva e informe coleta e entrega.</p>
  <label>O que vai buscar/levar?</label><input id="errand-desc" placeholder="Ex.: buscar remédio já pago na farmácia X">
  <label>Tamanho do pacote</label><div class="seg">
    <button class="${A.errandPackage!=='grande'?'on':''}" onclick="A.errandPackage='pequeno';render()">📦 Pequeno/leve</button>
    <button class="${A.errandPackage==='grande'?'on':''}" onclick="A.errandPackage='grande';A.errandVehicle='car';render()">📦 Grande/pesado ⭐ carro</button>
  </div>
  <label>Peso aproximado (kg, opcional)</label><input id="errand-weight" type="number" min="0" step="0.1" placeholder="Ex.: 12">
  ${A.errandPackage==='grande'?'<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">📦 <b>Pacote grande/pesado:</b> recomendamos <b>carro</b> — pode não caber na moto.</div>':''}
  <label>Quem leva?</label><div class="seg">
    <button class="${A.errandVehicle!=='car'?'on':''}" onclick="A.errandVehicle='moto';render()">🛵 Motoqueiro</button>
    <button class="${A.errandVehicle==='car'?'on':''}" onclick="A.errandVehicle='car';render()">🚗 Carro</button>
  </div>
  <h3>Coleta</h3>${deliveryAddressFields('errand-pickup', {})}
  <h3>Entrega</h3>${deliveryAddressFields('errand-drop', saved)}
  <div class="seg"><button class="${A.deliveryMethod==='pix'?'on':''}" onclick="A.deliveryMethod='pix';render()">Pix</button>
  <button class="${A.deliveryMethod==='card'?'on':''}" onclick="A.deliveryMethod='card';render()">Cartão</button></div>
  <button class="btn btn-blue" onclick="A.quoteErrand()">Ver valor estimado</button>
  ${A.errandQuote?`<div class="price-big">${BRL(A.errandQuote.deliveryFee)}</div><p class="small muted">Estimativa pela distância, confirmada antes de pagar.</p>`:''}
  ${creditNoteHtml()}<button class="btn btn-green" onclick="A.errandCheckout()">Pagar estimativa antes e chamar ${A.errandVehicle==='car'?'carro':'motoqueiro'}</button></div>`;
  return h;
}


// Opcoes do carro do idoso: estado guardado em A (nao so no DOM), para a
// marcacao nao sumir quando a tela redesenha (cotacao, Pix/cartao, etc.).
function elderlyOpts(){
  if(!A.elderlyOpts) A.elderlyOpts={tripType:'one_way',companion:false,wheelchair:false,waitMinutes:60};
  return A.elderlyOpts;
}
function elderlyDraft(){ if(!A.elderlyDraft) A.elderlyDraft={}; return A.elderlyDraft; }
A.captureElderlyDraft=function(){
  const d=elderlyDraft(); const g=id=>document.getElementById(id);
  if(g('elderly-desc')) d.description=g('elderly-desc').value;
  if(g('elderly-when')) d.scheduledAt=g('elderly-when').value;
  if(g('elderly-pickup-street')) d.pickupAddress=readAddressFields('elderly-pickup');
  if(g('elderly-drop-street')) d.dropoffAddress=readAddressFields('elderly-drop');
  if(g('elderly-wait')) elderlyOpts().waitMinutes=Number(g('elderly-wait').value||60);
};
A.setElderlyOpt=function(key,value){
  A.captureElderlyDraft();
  elderlyOpts()[key]=value;
  // Mudou a escolha depois de cotar: preco antigo nao vale, cota de novo.
  A.elderlyQuote=null; A.elderlyForm=null;
  render();
};
function elderlyChoiceBtn(key,value,label,sub){
  const on=elderlyOpts()[key]===value;
  return `<button type="button" class="elderly-choice${on?' on':''}" aria-pressed="${on}" onclick="A.setElderlyOpt('${key}',${typeof value==='string'?`'${value}'`:value})"><span class="elderly-check">${on?'✓':'○'}</span><span><b>${label}</b>${sub?`<br><span class="small muted">${sub}</span>`:''}</span></button>`;
}
function elderlyOptionsHtml(cfg){
  const o=elderlyOpts(); const round=o.tripType==='round_wait';
  const waitOpts=[30,60,90,120,180,240,300].map(m=>`<option value="${m}"${Number(o.waitMinutes)===m?' selected':''}>${m<60?'Até '+m+' min':m===60?'Até 1 hora':m===90?'Até 1h30':'Até '+(m/60)+' horas'}</option>`).join('');
  return `<label>Como quer a corrida?</label>
  <div class="elderly-choices">
  ${elderlyChoiceBtn('tripType','one_way','Só ida','Paga uma corrida; na volta, chama outro carro quando quiser')}
  ${elderlyChoiceBtn('tripType','round_wait','Ida + espera + volta','O mesmo motorista espera lá (consulta/exame) e traz o idoso de volta')}
  </div>
  ${round?`<div id="elderly-wait-wrap">
  <label>Quanto tempo ele deve esperar lá? (estimativa)</label>
  <select id="elderly-wait" onchange="A.setElderlyOpt('waitMinutes',Number(this.value))">${waitOpts}</select>
  <p class="small muted">🕐 Espera: <b>${cfg.waitFreeMinutes!=null?cfg.waitFreeMinutes:10} min grátis</b>, depois <b>${BRL(cfg.waitPerMinute!=null?cfg.waitPerMinute:0.75)}/min</b>. O relógio começa quando ele chega ao destino e aparece no app. Se demorar mais, você autoriza e paga +1h pelo app antes de ele continuar esperando; não existe pagar depois. Teto de ${cfg.waitCapMinutes||300} min (até 5 horas).</p>
  </div>`:''}
  <label>Quem vai com o idoso?</label>
  <div class="elderly-choices">
  ${elderlyChoiceBtn('companion',false,'Idoso vai sozinho','Só o motorista busca e leva')}
  ${elderlyChoiceBtn('companion',true,'Vai com acompanhante','Acompanhante/cuidador vai junto no carro')}
  </div>
  <label>Cadeira de rodas?</label>
  <div class="elderly-choices">
  ${elderlyChoiceBtn('wheelchair',false,'Sem cadeira de rodas','Idoso entra e sai do carro sem cadeira')}
  ${elderlyChoiceBtn('wheelchair',true,'Com cadeira de rodas','Motorista já sabe e ajuda no embarque')}
  </div>
  <p class="small"><b>Escolhido:</b> ${round?'Ida + espera + volta':'Só ida'} · ${o.companion?'com acompanhante':'idoso sozinho'} · ${o.wheelchair?'cadeira de rodas':'sem cadeira de rodas'}.</p>`;
}

function rideServiceTabs(vehicle){
  const svc = A.rideService || 'transporte';
  const btn=(k,label)=>`<button class="${svc===k?'on':''}" onclick="A.rideService='${k}';render()">${label}</button>`;
  return vehicle==='moto'
    ? `<label>O que você quer de moto?</label><div class="seg">${btn('transporte','🛵 Transporte — ir de moto')}${btn('entrega','📦 Entrega — encomenda')}</div>
       <p class="small muted">🛵 <b>Moto:</b> transporte da pessoa ou entrega de encomenda. <b>Idoso nunca vai de moto</b> — para o idoso, escolha 🚗 Carro.</p>`
    : `<label>O que você quer de carro?</label><div class="seg">${btn('transporte','🚗 Transporte — ir de carro')}${btn('entrega','📦 Entrega — encomenda')}${btn('idoso','👵 Buscar e levar o idoso')}</div>`;
}
function errandFormHtml(vehicle, cfg, saved){
  // Entrega de encomenda: veiculo ja escolhido na aba (moto ou carro), sem misturar com pessoa/idoso.
  A.errandVehicle = vehicle;
  return `<div class="card"><h3 style="margin-top:0">📦 Entrega de encomenda ${vehicle==='car'?'de carro 🚗':'de moto 🛵'}</h3>
  <p class="small muted">Buscar/levar uma coisa: remédio, exame, documento, pacote. <b>É só a encomenda — não vai pessoa nem idoso junto.</b> Você vê o preço antes, <b>paga Pix ou cartão primeiro</b> e só depois o ${vehicle==='car'?'motorista':'motoqueiro'} é chamado.</p>
  <label>O que vai buscar/levar?</label><input id="errand-desc" placeholder="Ex.: buscar remédio já pago na farmácia X" value="${esc((A.errandForm||{}).description||'')}">
  <label>Tamanho do pacote</label><div class="seg">
    <button class="${A.errandPackage!=='grande'?'on':''}" onclick="A.errandPackage='pequeno';A.errandQuote=null;render()">📦 Pequeno/leve</button>
    <button class="${A.errandPackage==='grande'?'on':''}" onclick="A.errandPackage='grande';A.errandQuote=null;render()">📦 Grande/pesado</button>
  </div>
  <label>Peso aproximado (kg, opcional)</label><input id="errand-weight" type="number" min="0" step="0.1" placeholder="Ex.: 12">
  ${A.errandPackage==='grande'&&vehicle==='moto'?'<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">📦 <b>Pacote grande/pesado:</b> pode não caber na moto. Se for grande mesmo, volte e escolha <b>🚗 Carro → Entrega</b>.</div>':''}
  <h3>Coleta — onde buscar</h3>${deliveryAddressFields('errand-pickup', {})}
  <h3>Entrega — onde levar</h3>${deliveryAddressFields('errand-drop', saved)}
  <button class="btn btn-blue" onclick="A.quoteErrand()">Ver valor estimado</button>
  ${A.errandQuote?`<div class="price-big">${BRL(A.errandQuote.deliveryFee)}</div>
  <p class="small muted">${vehicle==='car'?'🚗 Carro':'🛵 Moto'}${A.errandQuote.distanceKm!=null?' · cerca de '+String(A.errandQuote.distanceKm).replace('.',',')+' km':''} · estimativa pela distância, confirmada antes de pagar.</p>
  <div class="seg"><button class="${A.deliveryMethod==='pix'?'on':''}" onclick="A.deliveryMethod='pix';render()">Pix</button>
  <button class="${A.deliveryMethod==='card'?'on':''}" onclick="A.deliveryMethod='card';render()">Cartão</button></div>
  ${creditSummaryHtml(A.errandQuote.deliveryFee)}${prepaidNote()}
  <button class="btn btn-green" onclick="A.errandCheckout()">Pagar estimativa e chamar ${vehicle==='car'?'carro':'moto'} para a entrega por ${BRL(creditBreakdown(A.errandQuote.deliveryFee).charge)}</button>`:''}
  </div>`;
}
function elderlyFormHtml(cfg, saved){
  return `<div class="card"><h3 style="margin-top:0">👵🚗 Buscar e levar o idoso</h3>
  <p class="small muted">Consulta, exame ou hospital. <b>Idoso só de carro, nunca de moto.</b> Você vê o valor antes, <b>paga Pix ou cartão primeiro</b> e só depois o motorista é chamado.</p>
  <label>Destino (consulta/exame/hospital)</label><input id="elderly-desc" placeholder="Ex.: consulta cardiologista" value="${esc(elderlyDraft().description||'')}">
  <label>Data/hora (se agendado)</label><input id="elderly-when" type="datetime-local" value="${esc(elderlyDraft().scheduledAt||'')}">
  <h3>Buscar o idoso em</h3>${deliveryAddressFields('elderly-pickup', elderlyDraft().pickupAddress||saved)}
  <h3>Levar para</h3>${deliveryAddressFields('elderly-drop', elderlyDraft().dropoffAddress||{})}
  ${elderlyOptionsHtml(cfg)}
  <button class="btn btn-blue" onclick="A.quoteElderly()">Ver valor estimado</button>
  ${A.elderlyQuote?`<div class="price-big">${BRL(A.elderlyQuote.deliveryFee)}</div>
  ${A.elderlyForm&&A.elderlyForm.roundTrip?`<p class="small">Ida ${BRL(A.elderlyQuote.oneWayFee)} + volta ${BRL(A.elderlyQuote.oneWayFee)} + espera estimada de ${A.elderlyQuote.waiting.estimatedMinutes} min (${A.elderlyQuote.waiting.freeMinutes} min grátis) ${BRL(A.elderlyQuote.waiting.fee)}.</p>`:`<p class="small"><b>Só ida:</b> uma corrida de ${BRL(A.elderlyQuote.oneWayFee)}. Na volta, chame outro carro quando quiser.</p>`}<p class="small">${A.elderlyForm&&A.elderlyForm.companion?'👥 Com acompanhante':'👤 Idoso sozinho'} · ${A.elderlyForm&&A.elderlyForm.wheelchair?'♿ Cadeira de rodas':'Sem cadeira de rodas'}.</p>
  <div class="seg"><button class="${A.deliveryMethod==='pix'?'on':''}" onclick="A.captureElderlyDraft();A.deliveryMethod='pix';render()">Pix</button>
  <button class="${A.deliveryMethod==='card'?'on':''}" onclick="A.captureElderlyDraft();A.deliveryMethod='card';render()">Cartão</button></div>
  ${creditSummaryHtml(A.elderlyQuote.deliveryFee)}${prepaidNote()}<button class="btn btn-green" onclick="A.callElderlyCar()">Pagar estimativa e chamar carro por ${BRL(creditBreakdown(A.elderlyQuote.deliveryFee).charge)}</button>`:''}
  </div>`;
}
function viewPersonRide(){
  const d = A.delivery || { myOrders:[], config:{} };
  const cfg = d.config || {};
  const vehicle = A.personVehicle || 'moto';
  if (vehicle==='moto' && A.rideService==='idoso') A.rideService='transporte';
  const svc = A.rideService || 'transporte';
  const saved = ((A.extras||{}).savedAddresses||[])[0] || {};
  let h = `<h1>🛵🚗 Pedir carro ou moto</h1>${banner()}
  <p class="small muted">Escolha primeiro <b>moto ou carro</b>, depois o serviço. Em todos: preço na tela antes, <b>paga Pix ou cartão primeiro</b> e só depois o motorista/motoqueiro certo é chamado. Acompanhe no mapa e converse pelo app.</p>
  <label>Você quer moto ou carro?</label><div class="seg">
    <button class="${vehicle==='moto'?'on':''}" onclick="A.personVehicle='moto';A.personQuote=null;A.errandQuote=null;if(A.rideService==='idoso')A.rideService='transporte';render()">🛵 Moto</button>
    <button class="${vehicle==='car'?'on':''}" onclick="A.personVehicle='car';A.personQuote=null;A.errandQuote=null;render()">🚗 Carro</button>
  </div>
  ${rideServiceTabs(vehicle)}`;
  if (svc==='entrega') {
    h += errandFormHtml(vehicle, cfg, saved);
  } else if (svc==='idoso' && vehicle==='car') {
    h += elderlyFormHtml(cfg, saved);
  } else {
    h += `<div class="card"><h3 style="margin-top:0">${vehicle==='car'?'🚗':'🛵'} Transporte — corrida para você</h3>
    <p class="small muted">Você vai de ${vehicle==='car'?'carro':'moto'} do embarque ao destino. <b>Não é entrega</b> (encomenda é na aba 📦 Entrega)${vehicle==='moto'?' e <b>não é transporte de idoso</b> (idoso só de carro)':''}.</p>
    <h3>Onde você está (embarque)</h3>${deliveryAddressFields('person-pickup', saved)}
    <h3>Para onde você vai (destino)</h3>${deliveryAddressFields('person-drop', {})}
    <label>Observação (opcional)</label><input id="person-note" placeholder="Ex.: estou na portaria, de camisa azul">
    <button class="btn btn-blue" onclick="A.quotePersonRide()">Ver valor estimado</button>`;
    if (A.personQuote) {
      h += `<div class="price-big">${BRL(A.personQuote.deliveryFee)}</div>
      <p class="small muted">${vehicle==='car'?'🚗 Carro':'🛵 Moto'}${A.personQuote.distanceKm!=null?' · cerca de '+String(A.personQuote.distanceKm).replace('.',',')+' km':''} · estimativa pela distância, confirmada antes de pagar.</p>
      <div class="seg"><button class="${A.deliveryMethod==='pix'?'on':''}" onclick="A.deliveryMethod='pix';render()">Pix</button>
      <button class="${A.deliveryMethod==='card'?'on':''}" onclick="A.deliveryMethod='card';render()">Cartão</button></div>
      ${creditSummaryHtml(A.personQuote.deliveryFee)}${prepaidNote()}
      <button class="btn btn-green" onclick="A.callPersonRide()">Pagar estimativa e chamar ${vehicle==='car'?'carro':'moto'} por ${BRL(creditBreakdown(A.personQuote.deliveryFee).charge)}</button>`;
    }
    h += `</div>`;
  }
  const mine = (d.myOrders||[]).filter(o=>['person_ride','errand','elderly_ride'].includes(o.kind));
  if (mine.length) h += `<h2>Minhas corridas e entregas</h2>` + mine.map(o=>deliveryOrderHtml(o, A.user.role)).join('');
  return h;
}
A.quotePersonRide = async function(){
  const pickupAddress = readAddressFields('person-pickup'), dropoffAddress = readAddressFields('person-drop');
  if (!pickupAddress.street || !pickupAddress.city || !dropoffAddress.street || !dropoffAddress.city) { A.err='Informe onde você está e para onde vai, com rua e cidade.'; render(); return; }
  try {
    A.personQuote = await api('POST','/delivery/quote',{pickupAddress,dropoffAddress,vehicleType:A.personVehicle||'moto'});
    A.personForm = { pickupAddress, dropoffAddress, vehicleType:A.personVehicle||'moto',
      description:(document.getElementById('person-note')||{}).value||'' };
    A.err=''; render();
  } catch(e){ A.err=e.message; render(); }
};
A.callPersonRide = async function(){
  try {
    const r = await api('POST','/delivery/checkout',{kind:'person_ride', ...(A.personForm||{}), paymentMethod:A.deliveryMethod});
    A.personQuote = null; clearDeliveryDraft('person-'); await reloadDelivery(); A.msg = r.note;
    if (r.order.paymentError){ A.err=r.order.paymentError; A.msg=''; }
    render(); window.scrollTo(0,0);
  } catch(e){ A.err=e.message; render(); }
};
A.loadDeliveryChat = async function(id){
  try { A.deliveryMessages = A.deliveryMessages||{}; A.deliveryMessages[id] = await api('GET','/delivery/orders/'+id+'/messages'); render(); }
  catch(e){ A.err=e.message; render(); }
};
A.sendDeliveryChat = async function(ev,id){
  ev.preventDefault();
  const text = (new FormData(ev.target).get('text')||'').trim(); if(!text) return false;
  try { const m = await api('POST','/delivery/orders/'+id+'/messages',{text});
    A.deliveryMessages = A.deliveryMessages||{}; (A.deliveryMessages[id]=A.deliveryMessages[id]||[]).push(m); render();
  } catch(e){ A.err=e.message; render(); }
  return false;
};
A.rateDelivery = async function(id,stars){
  try { const r = await api('POST','/delivery/orders/'+id+'/rate',{stars}); await reloadDelivery(); A.msg=r.note; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.pharmQty = function(pharmacyId, productId, delta){
  if (A.pharmId && A.pharmId!==pharmacyId) A.pharmCart = {};
  A.pharmId = pharmacyId;
  const pr = ((A.delivery||{}).products||[]).find(x=>x.id===productId);
  const avail = pr ? (pr.stockAvailable!=null?pr.stockAvailable:pr.stock) : 0;
  A.pharmCart[productId] = Math.min(avail, Math.max(0,(Math.round(Number(A.pharmCart[productId])||0)+delta)));
  if (!A.pharmCart[productId]) delete A.pharmCart[productId];
  render();
};
A.quotePharmacy = async function(subtotal){
  const dropoffAddress = readAddressFields('pharm-drop');
  if (!dropoffAddress.street || !dropoffAddress.city) { A.err='Informe rua e cidade de entrega para ver a taxa.'; render(); return; }
  try { A.pharmQuote = await api('POST','/delivery/pharmacy-quote',{pharmacyId:A.pharmId, fulfillment:A.pharmFulfillment, dropoffAddress}); A.err=''; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.pharmacyCheckout = async function(){
  const items = Object.keys(A.pharmCart||{}).map(id=>({productId:id, quantity:Math.round(Number(A.pharmCart[id])||0)})).filter(x=>x.quantity>0);
  const dropoffAddress = readAddressFields('pharm-drop');
  if (!dropoffAddress.street || !dropoffAddress.city) { A.err='Informe rua e cidade de entrega.'; render(); return; }
  try {
    const r = await api('POST','/delivery/checkout',{kind:'pharmacy', pharmacyId:A.pharmId, items,
      fulfillment:A.pharmFulfillment, dropoffAddress, paymentMethod:A.deliveryMethod,
      note:(document.getElementById('pharm-note')||{}).value||''});
    A.pharmCart = {}; clearDeliveryDraft('pharm-'); await reloadDelivery();
    A.msg = r.note; if (r.order.paymentError) { A.err=r.order.paymentError; A.msg=''; }
    render(); window.scrollTo(0,0);
  } catch(e){ A.err=e.message; render(); }
};
A.quoteErrand = async function(){
  const description = ((document.getElementById('errand-desc')||{}).value||'').trim();
  const pickupAddress = readAddressFields('errand-pickup');
  const dropoffAddress = readAddressFields('errand-drop');
  if (!description) { A.err='Descreva o que vai buscar/levar na entrega.'; render(); return; }
  if (!pickupAddress.street || !pickupAddress.city || !dropoffAddress.street || !dropoffAddress.city) { A.err='Informe coleta e entrega, com rua e cidade.'; render(); return; }
  try {
    A.errandQuote = await api('POST','/delivery/quote',{pickupAddress,dropoffAddress,vehicleType:A.errandVehicle||'moto'});
    A.errandForm = { description, pickupAddress, dropoffAddress, vehicleType:A.errandVehicle||'moto',
      packageSize:A.errandPackage||'pequeno', weightKg:Number((document.getElementById('errand-weight')||{}).value||0) };
    A.err=''; render();
  } catch(e){ A.err=e.message; render(); }
};
A.errandCheckout = async function(){
  const f = A.errandForm || {};
  const description = f.description || ((document.getElementById('errand-desc')||{}).value||'').trim();
  const pickupAddress = f.pickupAddress || readAddressFields('errand-pickup');
  const dropoffAddress = f.dropoffAddress || readAddressFields('errand-drop');
  if (!description) { A.err='Descreva o que vai buscar/levar na entrega.'; render(); return; }
  try {
    const weightKg = f.weightKg!=null ? f.weightKg : Number((document.getElementById('errand-weight')||{}).value||0);
    const r = await api('POST','/delivery/checkout',{kind:'errand', description, pickupAddress, dropoffAddress,
      vehicleType:f.vehicleType||A.errandVehicle||'moto', packageSize:f.packageSize||A.errandPackage||'pequeno', weightKg, paymentMethod:A.deliveryMethod});
    A.errandQuote=null; A.errandForm=null; clearDeliveryDraft('errand-');
    await reloadDelivery(); A.msg=r.note; if (r.order.paymentError) { A.err=r.order.paymentError; A.msg=''; }
    render(); window.scrollTo(0,0);
  } catch(e){ A.err=e.message; render(); }
};
A.quoteElderly = async function(){
  A.captureElderlyDraft();
  const o=elderlyOpts(), d=elderlyDraft();
  const pickupAddress=d.pickupAddress||readAddressFields('elderly-pickup'), dropoffAddress=d.dropoffAddress||readAddressFields('elderly-drop');
  const tripType=o.tripType||'one_way'; const roundTrip=tripType==='round_wait';
  const waitMinutes=Number(o.waitMinutes||60);
  try { A.elderlyQuote=await api('POST','/delivery/quote',{pickupAddress,dropoffAddress,vehicleType:'car',tripType,roundTrip,waitMinutes:roundTrip?waitMinutes:0});
    A.elderlyForm={pickupAddress,dropoffAddress,tripType,roundTrip,waitMinutes:roundTrip?waitMinutes:0,
      companion:!!o.companion, wheelchair:!!o.wheelchair,
      description:d.description||'', scheduledAt:d.scheduledAt||null};
    A.err=''; render(); } catch(e){ A.err=e.message; render(); }
};
A.callElderlyCar = async function(){
  try { const r=await api('POST','/delivery/checkout',{kind:'elderly_ride',vehicleType:'car',
      ...(A.elderlyForm||{}),paymentMethod:A.deliveryMethod});
    A.elderlyQuote=null; await reloadDelivery(); A.msg=r.note;
    if (r.order.paymentError){A.err=r.order.paymentError;A.msg='';}
    render(); window.scrollTo(0,0); } catch(e){ A.err=e.message; render(); }
};
A.checkDeliveryPayment = async function(id){
  try { const r=await api('POST','/delivery/orders/'+id+'/payment-check',{}); await reloadDelivery();
    const cm = (r.order.extraPayment && r.order.extraPayment.status==='declined')
      ? {msg:'❌ Cartão NEGADO no valor extra. Não foi aprovado — tente outro cartão ou Pix.',state:'err'}
      : paymentCheckMessage(r.order, '✅ Pagamento confirmado! Liberado na hora.');
    if (cm.state==='err') { A.err=cm.msg; A.msg=''; } else { A.msg=cm.msg; A.err=''; }
    render(); } catch(e){ A.err=e.message; render(); }
};
A.retryDeliveryPayment = async function(id, method){
  try { const r=await api('POST','/delivery/orders/'+id+'/payment-retry',{method}); await reloadDelivery();
    if (r.order.paymentError) { A.err=r.order.paymentError; A.msg=''; } else A.msg='Nova cobrança gerada.';
    render(); } catch(e){ A.err=e.message; render(); }
};
A.deliveryWaitMore = async function(id){
  try { const r=await api('POST','/delivery/orders/'+id+'/wait-more',{}); await reloadDelivery(); A.msg=r.note; A.err=''; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.extendWaiting = async function(id){
  if (!confirm('Autorizar mais 1 hora de espera do motorista? Você paga agora por Pix/cartão e a extensão só vale após confirmação. Não existe pagar depois.')) return;
  try { const r=await api('POST','/delivery/orders/'+id+'/wait-extend',{method:A.deliveryMethod||'pix'}); await reloadDelivery(); A.msg=r.note; A.err=''; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.waitStart = async function(id){
  try { await api('POST','/delivery/orders/'+id+'/wait-start',{}); await reloadDelivery(); A.msg='Espera iniciada. Relógio rodando para a família ver.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.waitEnd = async function(id){
  try { await api('POST','/delivery/orders/'+id+'/wait-end',{}); await reloadDelivery(); A.msg='Espera encerrada. Boa volta!'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.deliveryIncrease = async function(id){
  const el=document.getElementById('bonus-'+id); const amount=Number(el&&el.value);
  if (!(amount>=1)) { A.err='Informe o bônus (mínimo R$ 1).'; render(); return; }
  if (!confirm('Aumentar a entrega em '+BRL(amount)+'? O bônus vai 100% para o motoqueiro/motorista e você paga agora por Pix.')) return;
  try { const r=await api('POST','/delivery/orders/'+id+'/increase-delivery',{amount,method:'pix'}); await reloadDelivery(); A.msg=r.note; A.err=''; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.deliverySwitchCar = async function(id){
  if (!confirm('Trocar moto por carro? Se houver diferença de preço, ela aparece para você pagar.')) return;
  try { const r=await api('POST','/delivery/orders/'+id+'/switch-car',{method:'pix'}); await reloadDelivery(); A.msg=r.note; A.err=''; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.deliveryPickupInstead = async function(id){
  if (!confirm('Retirar no local? A taxa de entrega é estornada e o motoqueiro não é mais chamado.')) return;
  try { const r=await api('POST','/delivery/orders/'+id+'/pickup-instead',{}); await reloadDelivery(); A.msg=r.note; A.err=''; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.cancelDelivery = async function(id){
  if (!confirm('Cancelar este pedido de entrega? Antes da coleta, o estorno é total.')) return;
  try { const r=await api('POST','/delivery/orders/'+id+'/cancel',{}); await reloadDelivery(); A.msg=r.note; render(); }
  catch(e){ A.err=e.message; render(); }
};
function caregiverRideHtml(o){
  const rides = ((A.delivery||{}).myOrders||[]).filter(x=>x.kind==='caregiver_ride' && x.shiftOrderId===o.id
    && ['awaiting_payment','waiting_courier','courier_accepted','collected','delivered'].includes(x.status));
  const rideWho = A.rideVehicle==='car' ? 'motorista' : 'motoqueiro';
  let h = `<div class="card"><h3 style="margin-top:0">🛵🚗 Transporte para cuidador</h3>`;
  if (rides.length) h += rides.map(x=>deliveryOrderHtml(x,'caregiver')).join('');
  else if (o.status==='accepted') {
    const q = A.rideQuote[o.id];
    h += `<p><b>Deseja chamar transporte do CuidaGo para te levar até o plantão?</b></p>
    <p class="small muted"><b>Só ida</b> até o plantão: você trabalha o plantão e, na volta, chama outro transporte se quiser. Ida + espera + volta é só para o idoso ir ao médico/hospital.</p>
    <p class="small muted">Escolha moto ou carro: quem te busca é o motoqueiro ou o motorista, conforme o veículo escolhido.</p>
    <div class="seg">
      <button class="${(A.rideVehicle||'moto')==='moto'?'on':''}" onclick="A.rideVehicle='moto';delete A.rideQuote['${o.id}'];render()">🛵 Moto</button>
      <button class="${A.rideVehicle==='car'?'on':''}" onclick="A.rideVehicle='car';delete A.rideQuote['${o.id}'];render()">🚗 Carro</button>
    </div>
    <p class="small muted">Você paga a estimativa antes (Pix, cartão ou crédito já existente na carteira); só libera após confirmação. Não existe pagar depois. Se não quiser, é só ignorar — nada acontece.</p>
    <h3>Onde você está?</h3>
    <p class="small muted">O ${rideWho} te busca <b>onde você estiver</b>: toque para usar seu GPS atual e confira/ajuste o ponto de embarque.</p>
    <div class="kv"><span>🏁 Destino automático (local do cuidado)</span><b>${esc(o.place==='hospital'?((o.hospital&&o.hospital.name)||'Hospital')+' — ':'')}${esc(addrText(o.address))}</b></div>
    <p class="small muted">Você não digita o destino: ele vai direto para onde é o cuidado. O ${rideWho} vê o endereço exato depois de aceitar a corrida.</p>
    <button class="btn btn-blue" onclick="A.useRideGps('${o.id}')">📍 Usar minha localização atual</button>
    ${A.rideGps && A.rideGps[o.id] ? '<p class="small">✅ GPS capturado — confira o endereço abaixo e ajuste se precisar.</p>' : ''}
    ${deliveryAddressFields('ride-pickup-'+o.id, (A.ridePickup||{})[o.id] || {})}
    <button class="btn btn-blue" onclick="A.quoteRide('${o.id}')">Ver valor estimado</button>`;
    if (q) h += `<div class="kv"><span>Distância estimada</span><b>${q.distanceKm!=null?String(q.distanceKm).replace('.',',')+' km':'—'}</b></div>
    <div class="price-big">${BRL(q.deliveryFee)}</div>
    <div class="seg">
      <button class="${A.deliveryMethod==='pix'?'on':''}" onclick="A.deliveryMethod='pix';render()">Pix</button>
      <button class="${A.deliveryMethod==='card'?'on':''}" onclick="A.deliveryMethod='card';render()">Cartão</button>
      <button class="${A.deliveryMethod==='wallet'?'on':''}" onclick="A.deliveryMethod='wallet';render()">Crédito da carteira (${BRL((A.wallet||{}).available||0)})</button>
    </div>
    ${creditSummaryHtml(q.deliveryFee)}
    <button class="btn btn-green" onclick="A.callRide('${o.id}')">Pagar estimativa antes e chamar ${rideWho} por ${BRL(creditBreakdown(q.deliveryFee).charge)}</button>`;
  } else h += `<p class="small muted">O transporte para cuidador (moto ou carro) pode ser chamado depois que você aceitar o plantão.</p>`;
  return h + `</div>`;
}
A.useRideGps = function(shiftOrderId){
  if (!navigator.geolocation) { A.err='Este aparelho não liberou GPS. Digite onde você está.'; render(); return; }
  navigator.geolocation.getCurrentPosition(pos=>{
    A.rideGps = A.rideGps || {};
    A.rideGps[shiftOrderId] = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    A.lastGps = A.rideGps[shiftOrderId];
    const cur = readAddressFields('ride-pickup-'+shiftOrderId);
    A.ridePickup = A.ridePickup || {};
    A.ridePickup[shiftOrderId] = { ...cur,
      lat: pos.coords.latitude, lng: pos.coords.longitude };
    A.msg='📍 Localização capturada. Confira a rua e a cidade do embarque abaixo para o valor sair certo.';
    render();
  },()=>{ A.err='Não consegui pegar seu GPS. Permita a localização ou digite onde você está.'; render(); },
  {enableHighAccuracy:true,timeout:10000});
};
A.quoteRide = async function(shiftOrderId){
  const pickupAddress = readAddressFields('ride-pickup-'+shiftOrderId);
  if (A.rideGps && A.rideGps[shiftOrderId]) { pickupAddress.lat=A.rideGps[shiftOrderId].lat; pickupAddress.lng=A.rideGps[shiftOrderId].lng; }
  const o = (A.mine||[]).find(x=>x.id===shiftOrderId) || A.currentOrder;
  if (!pickupAddress.street || !pickupAddress.city) { A.err='Informe onde você está (rua e cidade).'; render(); return; }
  const dropoffAddress = { ...((o&&o.address)||{}),
    complement:[o&&o.place==='hospital'?((o.hospital&&o.hospital.name)||'Hospital'):'', o&&o.address&&o.address.complement].filter(Boolean).join(' · '),
    lat:o&&o.lat, lng:o&&o.lng };
  try { A.rideQuote[shiftOrderId] = await api('POST','/delivery/quote',{pickupAddress, dropoffAddress, vehicleType:A.rideVehicle||'moto'}); A.ridePickup = A.ridePickup||{}; A.ridePickup[shiftOrderId]=pickupAddress; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.callRide = async function(shiftOrderId){
  const pickupAddress = (A.ridePickup||{})[shiftOrderId] || readAddressFields('ride-pickup-'+shiftOrderId);
  try {
    const r = await api('POST','/delivery/checkout',{kind:'caregiver_ride', vehicleType:A.rideVehicle||'moto', shiftOrderId, pickupAddress, paymentMethod:A.deliveryMethod});
    await reloadDelivery(); try { A.wallet = await api('GET','/wallet'); } catch(e){}
    A.msg=r.note; if (r.order.paymentError) { A.err=r.order.paymentError; A.msg=''; }
    render(); window.scrollTo(0,0);
  } catch(e){ A.err=e.message; render(); }
};
function viewDeliveryCaregiver(){
  const d = A.delivery || { myOrders:[] };
  let h = `<h1>🛵🚗 Transporte até o plantão</h1>${banner()}
  <p class="small muted">Ao aceitar um plantão, você pode chamar transporte do CuidaGo — moto ou carro — para te levar até o plantão. Quem te busca é o motoqueiro ou o motorista, conforme o veículo escolhido. O valor aparece antes de confirmar. Se recusar, nada acontece.</p>`;
  const accepted = (A.mine||[]).filter(o=>o.status==='accepted');
  if (!accepted.length && !(d.myOrders||[]).length) h += `<div class="empty">Aceite um plantão para chamar o transporte aqui ou direto no plantão aceito.</div>`;
  accepted.forEach(o=>{ h += caregiverRideHtml(o); });
  const others = (d.myOrders||[]).filter(x=>!accepted.some(o=>o.id===x.shiftOrderId));
  if (others.length) h += `<h2>Meus pedidos e corridas</h2>` + others.map(o=>deliveryOrderHtml(o,'caregiver')).join('');
  h += `<div class="cert-banner ok">🏪 <b>Você também pode comprar:</b> farmácia, padaria, mercado e outras lojas parceiras aqui embaixo, além de busca/entrega de encomenda, carro para o idoso e produtos na aba <b>Loja</b> 🛒. Você paga Pix ou cartão, igual à família.<br><button type="button" class="btn btn-blue btn-sm" onclick="A.openStores()">🛒 Lojas de entrega</button> <button type="button" class="btn btn-ghost btn-sm" onclick="A.goTab('shop')">🛒 Abrir Loja</button></div>`;
  h += viewDeliveryFamily({skipOrders:true});
  return h;
}
function viewCourier(){
  if (A.tab==='missions') return viewWorker();
  if (A.tab==='messages') return viewMessagesList();
  if (A.tab==='tutorial') return viewTutorialMotorista();
  const d = A.delivery || { available:[], myOrders:[], approvalStatus:'pending', online:false };
  const isDriver=A.user.role==='driver';
  if (A.tab==='wallet') return viewWalletGeneric(isDriver?'Motorista':'Motoqueiro');
  if (A.tab==='account') return viewAccountGeneric(isDriver?'Motorista':'Motoqueiro', `<div class="kv"><span>Placa</span><b>${esc(A.user.plate||'—')}</b></div><div class="kv"><span>Cidade</span><b>${esc(A.user.city||'—')}</b></div><div class="kv"><span>Cadastro</span><b>${esc(d.approvalStatus||A.user.approvalStatus||'pending')}</b></div>`) + backgroundCheckAccountHtml();
  let h = `<h1>${isDriver?'🚗':'🛵'} Olá, ${esc((A.user.name||'').split(' ')[0])}</h1>${banner()}`;
  if ((d.approvalStatus||A.user.approvalStatus)!=='approved') {
    return h + `<div class="cert-banner" style="background:#fee2e2;border:1px solid #ef4444">🚫 Seu cadastro de motorista/motoqueiro está <b>bloqueado pela Gestora</b>. Fale com a Prepara Téc para resolver.</div>`;
  }
  if (!(d.hasBackgroundCheck || (A.user.backgroundCheck && A.user.backgroundCheck.dataUrl))) {
    h += `<div class="cert-banner" style="background:#fee2e2;border:1px solid #ef4444"><b>⚠️ Falta o atestado de bons antecedentes.</b><br>Ele é obrigatório para motorista/motoqueiro ficar online e receber corridas. Envie a foto ou o PDF na aba Conta. <button type="button" class="btn btn-blue btn-sm" onclick="A.goTab('account')">Enviar agora</button></div>`;
  }
  h += `<div class="card"><div class="row" style="align-items:center"><div><h3 style="margin:0">Receber corridas</h3>
  <p class="muted small">${d.online?'Você está ONLINE.':'Você está OFFLINE — ative para receber corridas.'}</p></div>
  <label class="toggle"><input type="checkbox" ${d.online?'checked':''} onchange="A.setCourierOnline(this.checked)"><span class="slider"></span></label></div>
  <p class="small muted">📍 Online ou em corrida, sua localização vai para a Gestora e para quem pediu acompanhar. Só encomendas e transporte do cuidador — nunca idoso/pessoa doente.</p></div>`;
  h += pushBannerHtml();
  const mine = (d.myOrders||[]).filter(o=>['courier_accepted','collected','waiting_destination','returning','ready_pickup'].includes(o.status));
  if (mine.length) h += `<h2>Corrida atual</h2>` + mine.map(o=>deliveryOrderHtml(o,'courier')).join('');
  h += `<h2>Corridas disponíveis</h2>`;
  if (!d.online) h += `<div class="empty">Fique online para ver corridas perto da coleta.</div>`;
  else if (!(d.available||[]).length) h += `<div class="empty">Nenhuma corrida aguardando agora.</div>`;
  else h += d.available.map(o=>deliveryOrderHtml(o,'courier')).join('');
  const done = (d.myOrders||[]).filter(o=>o.status==='delivered');
  if (done.length) h += `<h2>Entregues</h2>` + done.slice(0,10).map(o=>deliveryOrderHtml(o,'courier')).join('');
  return h;
}
A.setCourierOnline = async function(on){
  try { await api('POST','/courier/online',{online:on}); await reloadDelivery(); if (on) shareCourierLocation(true); A.msg=on?'Você está online.':'Você está offline.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
function shareCourierLocation(force){
  if (!A.user || !['courier','driver'].includes(A.user.role)) return;
  const d=A.delivery||{}; const active=(d.myOrders||[]).some(o=>['courier_accepted','collected','waiting_destination','returning','ready_pickup'].includes(o.status));
  if (!d.online && !active) return;
  const now=Date.now(); if (!force && now-(A.lastCourierLocAt||0)<12000) return;
  if (!navigator.geolocation) return;
  A.lastCourierLocAt=now;
  navigator.geolocation.getCurrentPosition(async pos=>{
    A.lastGps={lat:pos.coords.latitude,lng:pos.coords.longitude};
    try { await api('POST','/courier/location',{lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy}); } catch(e){}
  },()=>{},{enableHighAccuracy:true,timeout:10000,maximumAge:5000});
}
A.acceptDelivery = async function(id){
  try { await api('POST','/delivery/orders/'+id+'/accept',{}); await reloadDelivery(); shareCourierLocation(true); A.msg='Corrida aceita! Endereço exato liberado abaixo.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
async function photoInputDataUrl(id){
  const el=document.getElementById(id); const file=el&&el.files&&el.files[0];
  if (!file) return null;
  return fileToDataURL(file);
}
A.collectDelivery = async function(id){
  try { const photo=await photoInputDataUrl('col-photo-'+id);
    await api('POST','/delivery/orders/'+id+'/collect',{photo}); await reloadDelivery(); A.msg='Coleta confirmada.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.deliverOrder = async function(id){
  try { const photo=await photoInputDataUrl('del-photo-'+id);
    const receiverName=((document.getElementById('del-receiver-'+id)||{}).value||'').trim();
    await api('POST','/delivery/orders/'+id+'/deliver',{photo,receiverName});
    await reloadDelivery(); try { A.wallet=await api('GET','/wallet'); } catch(e){}
    A.msg='Entrega confirmada. Valor lançado na carteira.'; render(); }
  catch(e){ A.err=e.message; render(); }
};

// Logotipo/fotinha da loja (Bruno 2026-12-22): o lojista coloca no
// cadastro ou troca aqui na conta; na lista de Lojas de entrega aparece
// logo + nome + tipo, e o cliente clica para ver os produtos.
function storeLogoCardHtml(ph){
  if (!ph) return '';
  return `<div class="card"><h3 style="margin-top:0">🏪 Logotipo / foto da loja</h3>
  <div style="display:flex;gap:12px;align-items:center">${ph.logo?`<img src="${esc(ph.logo)}" alt="Logotipo da loja" style="width:72px;height:72px;border-radius:14px;object-fit:cover;background:#eef2ff">`:`<div style="width:72px;height:72px;border-radius:14px;background:#eef2ff;display:flex;align-items:center;justify-content:center;font-size:36px">${storeTypeInfo(ph).icon}</div>`}
  <p class="small muted" style="margin:0">É essa imagem que aparece ao lado do nome da sua loja na lista de <b>Lojas de entrega</b>, para o cliente reconhecer você.</p></div>
  <label>${ph.logo?'Trocar o logotipo / foto':'Colocar o logotipo / foto da loja'}</label>
  <input type="file" accept="image/*" id="store-logo-input">
  <button class="btn btn-blue btn-sm" onclick="A.uploadStoreLogo()">Salvar logotipo</button>
  ${ph.logo?`<button class="btn btn-ghost btn-sm" onclick="A.removeStoreLogo()">Remover logotipo</button>`:''}</div>`;
}
A.uploadStoreLogo = async function(){
  const inp = document.getElementById('store-logo-input');
  if (!inp || !inp.files[0]) { A.err='Escolha a imagem do logotipo ou a foto da loja.'; render(); return; }
  try {
    const logo = await fileToDataURL(inp.files[0], 600, 0.85);
    await api('POST','/pharmacy/logo',{logo});
    await reloadDelivery(); A.msg='✅ Logotipo da loja salvo. Ele já aparece na lista de Lojas de entrega.'; render();
  } catch(e){ A.err=e.message; render(); }
};
A.removeStoreLogo = async function(){
  try { await api('POST','/pharmacy/logo',{logo:''}); await reloadDelivery(); A.msg='Logotipo removido.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
function viewPharmacy(){
  if (A.tab==='messages') return viewMessagesList();
  const d=A.delivery||{myPharmacy:null,products:[],pharmacyOrders:[],approvalStatus:'pending'};
  if (A.tab==='wallet') return viewWalletGeneric('Farmácia');
  if (A.tab==='account') return viewAccountGeneric('Loja', d.myPharmacy?`<div class="kv"><span>Loja</span><b>${esc(d.myPharmacy.name)}</b></div><div class="kv"><span>Tipo</span><b>${storeTypeInfo(d.myPharmacy).icon} ${storeTypeInfo(d.myPharmacy).label}</b></div><div class="kv"><span>Endereço</span><b>${esc(addrText(d.myPharmacy.address))}</b></div><div class="kv"><span>Cadastro</span><b>${esc(d.myPharmacy.status)}</b></div>`:'') + storeLogoCardHtml(d.myPharmacy);
  let h=`<h1>💊 ${esc(d.myPharmacy?d.myPharmacy.name:'Minha farmácia')}</h1>${banner()}`;
  if (!d.myPharmacy || d.myPharmacy.status!=='approved') {
    return h+`<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⏳ Sua loja está <b>aguardando aprovação da Gestora</b>. Depois de aprovada, você cadastra produtos e recebe pedidos. Enquanto isso, já coloque o logotipo:</div>`+storeLogoCardHtml(d.myPharmacy);
  }
  if (A.tab==='products') {
    const cfg=d.config||{}, storePct=cfg.storeCommissionPct!=null?cfg.storeCommissionPct:(cfg.commissionMotoPct!=null?cfg.commissionMotoPct:15);
    h+=`<form class="card" onsubmit="return A.addPharmacyProduct(event)"><h3 style="margin-top:0">➕ Cadastrar produto</h3>
    <div class="cert-banner ok">💰 <b>Você não perde na comissão.</b> Digite quanto quer <b>receber</b>: o app coloca a comissão única de ${storePct}% por cima e cria um <b>preço fixo</b>. Ex.: quer receber <b>R$ 100,00</b> → cliente paga <b>${BRL(storeGrossPreview(100,storePct))}</b> sempre — retirada, entrega da loja ou entrega CuidaGo — e você recebe os R$ 100,00 do produto. A entrega é separada.</div>
    <label>Nome</label><input name="name" required placeholder="Ex.: Fralda geriátrica">
    <label>Tamanho/apresentação</label><input name="size" placeholder="Ex.: G, pacote com 30">
    <div class="row"><div><label>Pacote</label><select name="packageSize"><option value="pequeno">Pequeno/leve (moto)</option><option value="grande">Grande/pesado (carro ⭐)</option></select></div>
    <div><label>Peso (kg)</label><input name="weightKg" type="number" min="0" step="0.1" value="0"></div></div>
    <div class="row"><div><label>Quanto você quer receber (R$)</label><input name="netPrice" type="number" min="0.01" step="0.01" required oninput="A.storePricePreview(this,'new')"></div>
    <div><label>Estoque</label><input name="stock" type="number" min="0" step="1" required></div></div>
    <p class="small" id="store-preview-new">Preço fixo do cliente: <b>—</b>. Você recebe o valor digitado; a entrega é separada.</p>
    <label>Descrição curta</label><input name="description" placeholder="Ex.: pacote com 30 fraldas, tamanho G">
    <label>📷 Foto do produto</label><input name="photo" type="file" accept="image/*" onchange="A.productPhotoPreview(this,'new')">
    <p class="small muted">Coloque a foto do produto (ex.: o pacote de fralda). É essa foto grande que o cliente vê, igual no iFood. A foto é comprimida no aparelho.</p>
    <img id="product-photo-preview-new" alt="Prévia da foto do produto" style="display:none;width:160px;height:160px;border-radius:14px;object-fit:cover;background:#eef2ff">
    <button class="btn btn-green" type="submit">Cadastrar produto</button></form>`;
    const mine=(d.products||[]).filter(pr=>pr.pharmacyId===d.myPharmacy.id);
    h+=`<h2>Meus produtos (${mine.length})</h2>`;
    if(!mine.length) h+=`<div class="empty">Nenhum produto ainda. Cadastre o primeiro acima.</div>`;
    mine.forEach(pr=>{ const net=pr.netPrice!=null?pr.netPrice:pr.price; h+=`<div class="card">${pr.photo?`<img src="${esc(pr.photo)}" alt="Foto de ${esc(pr.name)}" style="width:140px;height:140px;border-radius:14px;object-fit:cover;background:#eef2ff">`:''}<h3>${esc(pr.name)}${pr.size?' — '+esc(pr.size):''}</h3>${pr.description?`<p class="small muted">${esc(pr.description)}</p>`:''}
      <div class="kv"><span>Você recebe</span><b>${BRL(net)}</b></div>
      <div class="kv"><span>Preço fixo do cliente</span><b>${BRL(pr.price)}</b></div>
      <div class="kv"><span>Estoque</span><b>${pr.stock} (${pr.stockAvailable} disponível)</b></div>
      <span class="pill ${pr.active?'green':'red'}">${pr.active?'ativo':'desativado'}</span>
      <form onsubmit="return A.updatePharmacyProduct(event,'${pr.id}')">
      <label>Nome</label><input name="name" value="${esc(pr.name)}">
      <label>Tamanho/apresentação</label><input name="size" value="${esc(pr.size||'')}" placeholder="Ex.: G, pacote com 30">
      <label>Descrição curta</label><input name="description" value="${esc(pr.description||'')}">
      <label>📷 ${pr.photo?'Trocar a foto do produto':'Colocar a foto do produto'}</label><input name="photo" type="file" accept="image/*" onchange="A.productPhotoPreview(this,'${pr.id}')">
      <img id="product-photo-preview-${pr.id}" alt="Prévia da foto do produto" style="display:none;width:140px;height:140px;border-radius:14px;object-fit:cover;background:#eef2ff">
      <div class="row"><div><label>Pacote</label><select name="packageSize"><option value="pequeno" ${pr.packageSize!=='grande'?'selected':''}>Pequeno/leve (moto)</option><option value="grande" ${pr.packageSize==='grande'?'selected':''}>Grande/pesado (carro ⭐)</option></select></div>
      <div><label>Peso (kg)</label><input name="weightKg" type="number" min="0" step="0.1" value="${pr.weightKg||0}"></div></div>
      <div class="row"><div><label>Quanto você quer receber (R$)</label><input name="netPrice" type="number" min="0.01" step="0.01" value="${net}" oninput="A.storePricePreview(this,'${pr.id}')"></div>
      <div><label>Estoque</label><input name="stock" type="number" min="0" step="1" value="${pr.stock}"></div></div>
      <p class="small" id="store-preview-${pr.id}">Preço fixo do cliente: <b>${BRL(pr.price)}</b>. Você recebe <b>${BRL(net)}</b>; a entrega é separada.</p>
      <button class="btn btn-blue btn-sm" type="submit">Salvar produto</button></form>
      <button class="btn btn-ghost btn-sm" onclick="A.togglePharmacyProduct('${pr.id}',${pr.active?'false':'true'})">${pr.active?'Desativar':'Ativar'}</button></div>`; });
    return h;
  }
  h+=`<p class="small muted">Pedido pago chega aqui. Separe e marque pronto: motoqueiro CuidaGo coleta, ou você entrega (entrega própria).</p>`;
  const orders=d.pharmacyOrders||[];
  if(!orders.length) h+=`<div class="empty">Nenhum pedido ainda.</div>`;
  else h+=orders.map(o=>deliveryOrderHtml(o,'pharmacy')).join('');
  return h;
}
A.storePricePreview = function(input,key){
  const cfg=(A.delivery||{}).config||{};
  const storePct=cfg.storeCommissionPct!=null?cfg.storeCommissionPct:(cfg.commissionMotoPct!=null?cfg.commissionMotoPct:15);
  const net=Number(input.value)||0;
  const el=document.getElementById('store-preview-'+key);
  if (el) el.innerHTML = net>0
    ? 'Preço fixo do cliente: <b>'+BRL(storeGrossPreview(net,storePct))+'</b> em qualquer entrega ou retirada. Você recebe <b>'+BRL(net)+'</b>; a entrega é separada.'
    : 'Preço fixo do cliente: <b>—</b>. Você recebe o valor digitado; a entrega é separada.';
};
A.productPhotoPreview = async function(input,key){
  const file = input && input.files && input.files[0];
  const img = document.getElementById('product-photo-preview-'+key);
  if (!file || !img) return;
  const dataUrl = await fileToDataURL(file, 900, 0.85);
  if (dataUrl) { img.src = dataUrl; img.style.display = 'block'; input.dataset.dataUrl = dataUrl; }
};
A.addPharmacyProduct = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  try {
    const photoFile = f.get('photo');
    const photoInput = ev.target.querySelector('input[name="photo"]');
    const photo = (photoInput && photoInput.dataset && photoInput.dataset.dataUrl) || (photoFile && photoFile.size ? await fileToDataURL(photoFile, 900, 0.85) : '');
    await api('POST','/pharmacy/products',{name:f.get('name'),size:f.get('size'),packageSize:f.get('packageSize'),weightKg:Number(f.get('weightKg')||0),netPrice:Number(f.get('netPrice')),stock:Number(f.get('stock')),description:f.get('description'),photo});
    await reloadDelivery(); A.msg='Produto cadastrado.'; render(); }
  catch(e){ A.err=e.message; render(); }
  return false;
};
A.updatePharmacyProduct = async function(ev,id){
  ev.preventDefault(); const f=new FormData(ev.target);
  try {
    const body = {name:f.get('name'),size:f.get('size'),description:f.get('description'),netPrice:Number(f.get('netPrice')),stock:Number(f.get('stock')),packageSize:f.get('packageSize'),weightKg:Number(f.get('weightKg')||0)};
    const photoFile = f.get('photo');
    const photoInput = ev.target.querySelector('input[name="photo"]');
    const photo = (photoInput && photoInput.dataset && photoInput.dataset.dataUrl) || (photoFile && photoFile.size ? await fileToDataURL(photoFile, 900, 0.85) : '');
    if (photo) body.photo = photo;
    await api('POST','/pharmacy/products/'+id+'/update',body);
    await reloadDelivery(); A.msg='Produto atualizado.'; render(); }
  catch(e){ A.err=e.message; render(); }
  return false;
};
A.togglePharmacyProduct = async function(id,activate){
  try { await api('POST','/pharmacy/products/'+id+'/'+(activate?'activate':'deactivate'),{}); await reloadDelivery(); render(); }
  catch(e){ A.err=e.message; render(); }
};
A.pharmacyReady = async function(id){
  try { await api('POST','/delivery/orders/'+id+'/ready',{}); await reloadDelivery(); A.msg='Pronto! Motoqueiros perto foram avisados.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.pharmacyOwnOut = async function(id){
  try { await api('POST','/delivery/orders/'+id+'/own-out',{}); await reloadDelivery(); render(); }
  catch(e){ A.err=e.message; render(); }
};
function viewWalletGeneric(title){
  const w=A.wallet||{available:0,pending:0,entries:[],withdrawRequests:[]};
  let h=`<h1>💰 Carteira — ${esc(title)}</h1>${banner()}${moneyNote()}
  <div class="card"><div class="kv"><span>Disponível para saque</span><b>${BRL(w.available)}</b></div>
  <div class="kv"><span>A receber (pendente)</span><b>${BRL(w.pending)}</b></div>
  <p class="small"><b>⚡ Pix:</b> cai imediato no fim do serviço. <b>💳 Cartão:</b> cai em até 2 dias úteis — fica em “a receber” até liberar.</p>
  <label>Valor do saque (R$)</label><input id="wd-amount" type="number" min="1" step="0.01">
  <label>Chave Pix</label><input id="wd-pix" placeholder="CPF/CNPJ, e-mail, telefone ou aleatória">
  <button class="btn btn-green" onclick="A.withdraw()">Solicitar saque via Pix</button>
  <p class="small muted">A Gestora aprova e paga — não é saque instantâneo. Repasse pendente aparece aqui e em Finanças da Gestora, nunca some.</p></div>
  <h2>Extrato</h2>`;
  const entries=(w.entries||[]).slice().sort((a,b)=>b.createdAt-a.createdAt).slice(0,30);
  if(!entries.length) h+=`<div class="empty">Sem movimentações ainda.</div>`;
  entries.forEach(e=>{ h+=`<div class="card"><div class="kv"><span>${esc(e.kind||e.type)} · ${dt(e.createdAt)}</span><b>${e.type==='withdraw'?'-':'+'} ${BRL(e.amount)}</b></div>
    <p class="small muted">${e.status==='pending'?'⏳ a receber':e.status==='available'?'✅ disponível':esc(e.status||'')}${payMethodEntryLabel(e)}${e.payoutError?' · '+esc(e.payoutError):''}</p></div>`; });
  return h;
}
function accountPhotoCardHtml(){
  if (!A.user || A.user.role==='pharmacy' || A.user.role==='company' || A.user.role==='manager') return '';
  const missing = userNeedsFacePhoto(A.user);
  return `<div class="card" id="account-photo-card" style="${missing?'border:3px solid var(--red)':''}"><h3>${missing?'⚠️ Foto do rosto — falta colocar':'Foto do rosto'}</h3>
  ${A.user.photo ? `<img class="preview" src="${esc(A.user.photo)}" alt="Foto de perfil">${A.user.photoSuspect?'<p class="small" style="color:var(--red-dark)"><b>⚠️ Esta foto não foi tirada ao vivo (pode ser desenho/avatar).</b> Tire a foto do seu rosto de verdade agora pela câmera para liberar seu cadastro.</p>':''}` : `<p class="small" style="color:var(--red-dark)"><b>${A.user.photoRemovedAt?'Sua foto foi removida porque não era foto real (desenho/avatar não vale).':'Sem foto do rosto.'}</b> Tire agora, ao vivo pela câmera — você só fica online depois da foto real.</p>`}
  ${liveSelfieHtml('account', missing?'Colocar foto do rosto ao vivo':'Trocar foto do rosto ao vivo')}
  <button class="btn btn-blue btn-sm" onclick="A.uploadPhoto()">Salvar foto tirada agora</button></div>`;
}
function accountDocumentCardHtml(){
  if (['courier','driver'].includes(A.user.role)) return `<div class="card"><h3>🪪 CNH</h3>
    <p class="small muted">Troque só se precisar. O app confere se é CNH e se nome/CPF/número conferem.</p>
    <label>Foto/PDF da CNH</label><input type="file" accept="image/*,application/pdf,.pdf" id="acc-cnh">
    <button class="btn btn-blue btn-sm" onclick="A.uploadAccountDocument('cnh','acc-cnh','CNH')">Enviar e conferir CNH</button></div>`;
  if (['pharmacy','company'].includes(A.user.role)) return `<div class="card"><h3>🏪 CNPJ/alvará</h3>
    <p class="small muted">Troque só se precisar. O app confere se o documento é do CNPJ cadastrado.</p>
    <label>Foto/PDF do comprovante do CNPJ ou alvará</label><input type="file" accept="image/*,application/pdf,.pdf" id="acc-cnpj">
    <button class="btn btn-blue btn-sm" onclick="A.uploadAccountDocument('cnpj','acc-cnpj','comprovante do CNPJ ou alvará')">Enviar e conferir CNPJ</button></div>`;
  return '';
}
/* Pergunta de segurança na Conta (Bruno 2026-12-22): quem cadastrou antes
   dela existir define aqui, sem travar o uso; depois refaz a senha sozinho. */
function securityQuestionCardHtml(){
  if (!A.user || A.user.role==='manager') return '';
  const has = A.user.hasSecurityQuestion===true;
  return `<div class="card" id="security-question-card" ${has?'':'style="border:3px solid #f59e0b"'}>
  <h3>🔑 Pergunta de segurança</h3>
  ${has
    ? `<p class="small">✅ Definida: <b>${esc(A.user.securityQuestion||'')}</b><br>Se esquecer a senha, responda essa pergunta na tela "Esqueci minha senha" e crie a senha nova na hora, sozinho(a).</p>`
    : `<p class="small"><b>Você ainda não definiu.</b> Defina agora uma pergunta e resposta que só você sabe. Se um dia esquecer a senha, você responde a pergunta e cria a senha nova na hora, sem depender de ninguém.</p>`}
  <form onsubmit="return A.submitSecurityQuestion(event)">
    <label>${has?'Nova pergunta':'Pergunta'} de segurança</label>
    <input name="question" required maxlength="140" list="security-question-options-account" placeholder="Ex.: Qual o nome da sua mãe?">
    <datalist id="security-question-options-account">
      <option value="Qual o nome da sua mãe?"></option>
      <option value="Em que cidade você nasceu?"></option>
      <option value="Qual o nome do seu primeiro animal de estimação?"></option>
      <option value="Qual era o nome da sua primeira escola?"></option>
      <option value="Qual o nome da rua onde você cresceu?"></option>
    </datalist>
    <label>Resposta</label>
    <input name="answer" required maxlength="140" placeholder="Só você sabe — guarde bem" autocomplete="off">
    <label>Sua senha atual (para confirmar)</label>
    <input name="currentPassword" type="password" required placeholder="••••••••" autocomplete="current-password">
    <button class="btn btn-green" type="submit">${has?'Trocar pergunta de segurança':'Salvar pergunta de segurança'}</button>
  </form>
  <p class="small muted">A resposta fica guardada protegida e nunca aparece para ninguém, nem para a Prepara Téc.</p>
  </div>`;
}
A.submitSecurityQuestion = async function(ev){
  ev.preventDefault(); A.err=''; A.msg='';
  const f = new FormData(ev.target);
  try {
    const data = await api('POST','/me/security-question',{question:f.get('question'),answer:f.get('answer'),currentPassword:f.get('currentPassword')});
    A.user = data.user || A.user;
    if (A.user) { A.user.hasSecurityQuestion = true; A.user.securityQuestion = String(f.get('question')||''); }
    cacheUserSnapshot(A.user);
    A.msg = '✅ Pergunta de segurança salva! Se esquecer a senha, você refaz sozinho(a) respondendo a pergunta.';
    render();
  } catch(e){ A.err = e.message; render(); }
  return false;
};
function viewAccountGeneric(title, extra){
  return `<h1>Minha conta — ${esc(title)}</h1>${banner()}
  <div class="card"><div class="kv"><span>Nome</span><b>${esc(A.user.name||'')}</b></div>
  <div class="kv"><span>E-mail</span><b>${esc(A.user.email||'')}</b></div>
  <div class="kv"><span>Telefone</span><b>${esc(A.user.phone||'')}</b></div>${extra||''}</div>
  ${accountPhotoCardHtml()}
  ${securityQuestionCardHtml()}
  ${accountDocumentCardHtml()}
  ${savedCardAccountHtml()}
  ${pushBannerHtml()}`;
}


/* ---------- Locações de camas e utensílios (Bruno 2026-12-23) ---------- */
async function reloadRentals(){ A.rentals = await api('GET','/rentals'); return A.rentals; }
A.openRentals = async function(){ A.goTab('rentals'); try { await reloadRentals(); } catch(e){} if (A.tab==='rentals' && !isEditing()) render(); window.scrollTo(0,0); };
function rentalItemCardHtml(it){
  return `<div class="card">
    ${it.photo?`<img src="${esc(it.photo)}" alt="Foto de ${esc(it.name)}" style="width:100%;max-height:220px;border-radius:14px;object-fit:cover;background:#eef2ff">`:`<div style="font-size:52px;text-align:center;padding:14px">🛏️</div>`}
    <h3 style="margin:8px 0 2px">${esc(it.typeLabel||'')} — ${esc(it.name)}</h3>
    ${it.description?`<p class="small muted">${esc(it.description)}</p>`:''}
    <div class="price-big">${BRL(it.price)}<span class="small muted"> /mês</span></div>
    <p class="small muted">📍 ${esc([it.city,it.areas].filter(Boolean).join(' · ')||'Consulte a entrega')}${it.ownerName?' · locador: '+esc(it.ownerName):''}<br>Entrega, montagem e retirada pelo locador. Você paga primeiro (Pix ou cartão) e o contato abre no chat depois do pagamento.</p>
    <button class="btn btn-green" onclick="A.rentalSelectItem='${it.id}';render();setTimeout(()=>{const el=document.getElementById('rental-checkout');if(el)el.scrollIntoView({behavior:'smooth'})},60)">Alugar este item</button>
  </div>`;
}
function rentalChatHtml(o){
  if (!o.contactOpen) return '';
  const msgs = (A.rentalChats && A.rentalChats[o.id]) || null;
  let h = `<div class="card" style="border:2px solid #1e9e52"><h3 style="margin-top:0">💬 Conversa da locação</h3>`;
  if (msgs === null) h += `<button class="btn btn-blue btn-sm" onclick="A.loadRentalChat('${o.id}')">Abrir conversa</button>`;
  else {
    h += msgs.length ? msgs.map(m=>`<p class="small" style="margin:6px 0"><b>${m.fromUserId===A.user.id?'Você':(A.user.role==='family'?'Locador':'Família')}:</b> ${esc(m.text)} <span class="muted">${dt(m.createdAt)}</span></p>`).join('')
      : '<p class="small muted">Nenhuma mensagem ainda. Combine entrega, montagem e retirada aqui.</p>';
    h += `<div class="row"><input id="rental-chat-${o.id}" placeholder="Escreva para ${A.user.role==='family'?'o locador':'a família'}…" style="flex:1">
      <button class="btn btn-green btn-sm" style="width:auto" onclick="A.sendRentalChat('${o.id}')">Enviar</button></div>`;
  }
  return h + '</div>';
}
A.loadRentalChat = async function(id){
  try { A.rentalChats = A.rentalChats || {}; A.rentalChats[id] = await api('GET','/rentals/orders/'+id+'/messages'); render(); }
  catch(e){ A.err=e.message; render(); }
};
A.sendRentalChat = async function(id){
  const el=document.getElementById('rental-chat-'+id); const text=el?el.value.trim():'';
  if(!text) return;
  try { await api('POST','/rentals/orders/'+id+'/messages',{text}); await A.loadRentalChat(id); }
  catch(e){ A.err=e.message; render(); }
};

function rentalAcceptanceHtml(o){
  const a=o.contractAcceptance; if(!a) return '';
  return `<div class="cert-banner ok">✅ <b>Aceite do termo registrado</b> em ${dt(a.acceptedAt)} · versão ${esc(a.version||'')} · locador ${esc(a.company||'')}
  <details><summary>Ver o termo aceito nesta locação</summary><pre style="white-space:pre-wrap;font:inherit;font-size:13px">${esc(a.termText||'')}</pre></details></div>`;
}
function rentalOrderFamilyHtml(o){
  const pay=o.payment||{};
  let h=`<div class="card" id="rental-order-${o.id}">${paymentResultBanner(o.payment,'Pagamento da locação liberado')}
  <div class="kv"><span><b>${esc(o.statusLabel||o.status)}</b> · ${esc(o.item?o.item.name:'Item')} · ${o.months||1} mês(es)</span><b>${BRL(o.total)}</b></div>
  <p class="small muted">📅 Entrega pedida: ${o.date?esc(o.date.split('-').reverse().join('/')):'—'} · 📍 ${esc(addrText(o.address))}${o.ownerName?'<br>Locador: '+esc(o.ownerName):''}${o.contactOpen&&o.ownerPhone?' · 📞 '+esc(o.ownerPhone):''}</p>
  ${creditSummaryHtml(o.total,o.creditApplied||0,'Total da locação')}`;
  if (o.status==='awaiting_payment' || o.status==='expired_unpaid') {
    h += `<p class="muted small">${esc(asaasStatusLabel(o))} O locador só recebe o pedido e o contato depois do pagamento confirmado.</p>`;
    h += paymentDeclinedHtml(o, `A.retryRentalPayment('${o.id}',`);
    if (o.pixUnavailable) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Pix aguardando aprovação do Asaas.</b> Seu pedido <b>não foi cancelado</b>: pague com cartão agora ou tente o Pix de novo mais tarde.</div>`;
    else if (o.paymentError) h += `<p class="err">${esc(o.paymentError)}</p>`;
    if (o.paymentMethod==='pix' && pay.chargeId && !pay.pixPayload) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>O QR Code Pix ainda não foi gerado pelo Asaas.</b>${pay.pixQrError?' Motivo: '+esc(pay.pixQrError):''} Toque abaixo para gerar aqui dentro do CuidaGo.</div><button class="btn btn-blue" onclick="A.checkRentalPayment('${o.id}')">📷 Gerar QR Code Pix aqui</button>`;
    if (pay.pixQrImage) h += `<img class="preview" alt="QR Code Pix da locação" src="data:image/png;base64,${pay.pixQrImage}">`;
    if (pay.pixPayload) h += `<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(pay.pixPayload)}</textarea>`;
    h += cardFormHtml('rental-card-'+o.id,'rental',o.id,o.chargeAmount!=null?o.chargeAmount:o.total);
    h += `<button class="btn btn-green" onclick="A.checkRentalPayment('${o.id}')">Já paguei — conferir</button>`;
    if (!pay.chargeId) {
      if (pay.provider==='simulado') h += `<button class="btn btn-ghost" onclick="A.checkRentalPayment('${o.id}')">Confirmar pagamento (teste)</button>`;
      else h += `<button class="btn btn-ghost" onclick="A.retryRentalPayment('${o.id}','pix')">🔁 Tentar Pix de novo</button>`;
    }
    h += `<button class="btn btn-ghost" onclick="A.cancelRentalOrder('${o.id}')">Cancelar pedido</button>`;
  } else if (pay.status==='paid' && !['cancelled','refused','returned'].includes(o.status)) {
    h += `<div class="cert-banner ok">✅ Pagamento confirmado — o locador já foi avisado. Combine entrega e montagem pelo chat abaixo.</div>`;
    if (['paid_waiting_owner','accepted'].includes(o.status)) h += `<button class="btn btn-ghost" onclick="A.cancelRentalOrder('${o.id}')">Cancelar antes da entrega (valor volta em crédito)</button>`;
  }
  h += rentalAcceptanceHtml(o);
  h += rentalChatHtml(o);
  return h + '</div>';
}
function viewRentalsFamily(){
  const d=A.rentals||{items:[],myOrders:[]};
  let h=`<h1>🛏️ Locação de camas e utensílios hospitalares</h1>${banner()}
  <img src="svc-cama-v2.jpg" alt="Cama hospitalar, cadeira de rodas e cadeira de banho para alugar" style="width:100%;border-radius:18px;display:block;margin:4px 0 10px">
  <div class="row" style="gap:8px;margin:0 0 10px;flex-wrap:wrap"><span class="pill blue">🛏️ Cama hospitalar</span><span class="pill blue">♿ Cadeira de rodas</span><span class="pill blue">🪑 Cadeira de banho</span></div>
  <p class="small muted">Alugue <b>cama hospitalar, cadeira de rodas, cadeira de banho</b> e outros utensílios de locadores cadastrados e aprovados. O preço é <b>por mês, já com tudo</b>: você paga primeiro por Pix ou cartão, o locador entrega, monta e retira por conta dele, e o contato abre no chat depois do pagamento.</p><div class="cert-banner" style="background:#fff7e6;border:2px solid #f59e0b;font-size:15px">💳 <b>PAGAMENTO SOMENTE DENTRO DO APLICATIVO CuidaGo:</b> quando a locação for pelo CuidaGo, <b>não existe pagamento por fora</b> — nem aluguel, nem caução, nem entrega, nem taxa, nem renovação. Tudo é pago aqui no app, por Pix ou cartão, antes do contato. Se alguém pedir dinheiro, Pix direto ou pagamento na entrega, <b>não pague</b> e avise a Gestora pelo app.</div>${prepaidNote()}`;
  if ((d.myOrders||[]).length) h += `<h2>Meus pedidos de locação</h2>` + d.myOrders.map(rentalOrderFamilyHtml).join('');
  const sel=(d.items||[]).find(it=>it.id===A.rentalSelectItem);
  if (sel) {
    h += `<form class="card" id="rental-checkout" style="border:2px solid #1e9e52" onsubmit="return A.submitRentalCheckout(event,'${sel.id}')">
    <h3 style="margin-top:0">Alugar: ${esc(sel.name)} — ${BRL(sel.price)}/mês</h3>
    <label>Quantos meses?</label><select name="months">${[1,2,3,4,5,6,9,12].map(m=>`<option value="${m}">${m} ${m===1?'mês':'meses'} — total ${BRL(sel.price*m)}</option>`).join('')}</select>
    <label>Data em que precisa da entrega</label><input name="date" type="date" required>
    <label>Rua da entrega</label><input name="street" required placeholder="Rua / avenida">
    <div class="row"><div><label>Número</label><input name="number"></div><div><label>Bairro</label><input name="neighborhood"></div></div>
    <label>Cidade</label><input name="city" required placeholder="Cidade" list="cuidago-cidades" value="${esc(sel.city||'')}">
    <label>Complemento (opcional)</label><input name="complement" placeholder="Apto, bloco, referência">
    <label>Observação (opcional)</label><input name="note" placeholder="Ex.: é para minha mãe, casa térrea">
    <label>Como você vai pagar?</label><select name="paymentMethod"><option value="pix">Pix — libera na hora</option><option value="card">Cartão de crédito</option></select>
    <p class="small muted">Você paga <b>antes</b>, aqui no app. Só depois do pagamento confirmado o locador recebe o pedido e o contato/chat abre. Não existe pagar na entrega nem depois.</p>
    <div class="cert-banner" style="background:#fff7e6;border:2px solid #f59e0b;font-size:15px">💳 <b>PAGAMENTO SOMENTE DENTRO DO APLICATIVO CuidaGo:</b> quando a locação for pelo CuidaGo, <b>não existe pagamento por fora</b> — nem aluguel, nem caução, nem entrega, nem taxa, nem renovação. Tudo é pago aqui no app, por Pix ou cartão, antes do contato. Se alguém pedir dinheiro, Pix direto ou pagamento na entrega, <b>não pague</b> e avise a Gestora pelo app.</div>
    <div class="card" style="border:2px solid #1e50c8;background:#f4f8ff">
      <h3 style="margin-top:0">📄 Termo de locação — ${esc((sel.contract&&sel.contract.company)||sel.ownerName||'locador')}</h3>
      <p class="small">Leia antes de pagar. O <b>CuidaGo, juntamente com a Prepara Téc, é só a empresa intermediadora</b>: quem aluga, entrega, busca, leva, monta e retira é o locador. O aceite vale para <b>esta locação</b> e fica registrado com data, hora e versão.</p>
      <div style="max-height:300px;overflow:auto;background:#fff;border:1px solid #c9d8ff;border-radius:12px;padding:12px"><pre style="white-space:pre-wrap;font:inherit;font-size:13px;margin:0">${esc((sel.contract&&sel.contract.text)||'')}</pre></div>
      <label style="display:flex;gap:10px;align-items:flex-start;margin-top:12px;font-weight:700"><input type="checkbox" name="contractAccepted" required style="width:26px;height:26px;flex:0 0 auto"> Li e aceito o termo de locação acima, com o nome da empresa locadora, para esta locação.</label>
    </div>
    <button class="btn btn-green" type="submit">Aceitei — solicitar e pagar</button>
    <button class="btn btn-ghost" type="button" onclick="A.rentalSelectItem='';render()">Voltar à lista</button></form>`;
  }
  h += `<h2>Itens para alugar (${(d.items||[]).length})</h2>`;
  if (!(d.items||[]).length) h += `<div class="empty">Nenhum item de locação disponível ainda.<br>Os locadores estão se cadastrando — volte em breve.</div>`;
  else h += d.items.map(rentalItemCardHtml).join('');
  return h;
}
A.submitRentalCheckout = async function(ev,itemId){
  ev.preventDefault(); const f=new FormData(ev.target);
  const selItem=((A.rentals&&A.rentals.items)||[]).find(it=>it.id===itemId);
  if(!f.get('contractAccepted')){ A.err='Leia o termo de locação e marque "Li e aceito" para continuar. Sem o aceite não dá para pagar.'; render(); return false; }
  try {
    const r=await api('POST','/rentals/checkout',{itemId,months:Number(f.get('months')),date:f.get('date'),
      address:{street:f.get('street'),number:f.get('number'),neighborhood:f.get('neighborhood'),city:f.get('city'),complement:f.get('complement')},
      note:f.get('note'),paymentMethod:f.get('paymentMethod'),contractAccepted:true,contractVersion:selItem&&selItem.contract?selItem.contract.version:''});
    A.rentalSelectItem=''; await reloadRentals(); try{ A.wallet=await api('GET','/wallet'); }catch(e){}
    A.msg=r.note||'Pedido criado. Pague para liberar.'; render();
    setTimeout(()=>{const el=document.getElementById('rental-order-'+r.order.id); if(el) el.scrollIntoView({behavior:'smooth'});},80);
  } catch(e){ A.err=e.message; render(); }
  return false;
};
A.checkRentalPayment = async function(id){
  try { const r=await api('POST','/rentals/orders/'+id+'/payment-check',{}); await reloadRentals();
    A.msg=r.order&&r.order.payment&&r.order.payment.status==='paid'?'✅ Pagamento confirmado! O locador foi avisado e o chat abriu.':'Ainda não confirmou. Se acabou de pagar, confira de novo em instantes.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.retryRentalPayment = async function(id,method){
  try { await api('POST','/rentals/orders/'+id+'/payment-retry',{method}); await reloadRentals(); render(); }
  catch(e){ A.err=e.message; render(); }
};
A.cancelRentalOrder = async function(id){
  if(!confirm('Cancelar este pedido de locação?')) return;
  try { const r=await api('POST','/rentals/orders/'+id+'/cancel',{}); await reloadRentals(); try{ A.wallet=await api('GET','/wallet'); }catch(e){} A.msg=r.note||'Pedido cancelado.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
function rentalOrderOwnerHtml(o){
  let h=`<div class="card"><div class="kv"><span><b>${esc(o.statusLabel||o.status)}</b> · ${esc(o.item?o.item.name:'Item')} · ${o.months||1} mês(es)</span><b>você recebe ${BRL(o.rentalAmount)}</b></div>
  ${payMethodBanner(o.paymentMethod,'locacao')}
  <p class="small muted">👨‍👩‍👧 ${esc(o.familyName||'Família')}${o.familyPhone?' · 📞 '+esc(o.familyPhone):''}<br>📅 Entrega pedida: ${o.date?esc(o.date.split('-').reverse().join('/')):'—'} · 📍 ${esc(addrText(o.address))}${o.note?'<br>Obs.: '+esc(o.note):''}</p>`;
  if (o.status==='paid_waiting_owner') h += `<button class="btn btn-green" onclick="A.rentalOrderAction('${o.id}','accept')">✅ Aceitar — vou entregar e montar</button>
    <button class="btn btn-red" onclick="A.rentalOrderAction('${o.id}','refuse')">Recusar (valor volta à família)</button>`;
  if (o.status==='accepted') h += `<button class="btn btn-green" onclick="A.rentalOrderAction('${o.id}','deliver')">🛏️ Entreguei e montei</button>
    <button class="btn btn-red" onclick="A.rentalOrderAction('${o.id}','refuse')">Não vou conseguir (valor volta à família)</button>`;
  if (o.status==='in_rental') h += `<button class="btn btn-blue" onclick="A.rentalOrderAction('${o.id}','return')">↩️ Retirei o item — encerrar locação</button>`;
  h += rentalAcceptanceHtml(o);
  h += rentalChatHtml(o);
  return h + '</div>';
}
A.rentalOrderAction = async function(id,action){
  const labels={accept:'Aceitar esta locação?',refuse:'Recusar? O valor pago volta para a família como crédito.',deliver:'Confirmar que entregou e montou? Seu repasse é liberado na carteira.',return:'Confirmar que retirou o item e encerrar a locação?'};
  if(!confirm(labels[action]||'Confirmar?')) return;
  try { await api('POST','/rentals/orders/'+id+'/'+action,{}); await reloadRentals(); try{ A.wallet=await api('GET','/wallet'); }catch(e){} A.msg='✅ Feito!'; render(); }
  catch(e){ A.err=e.message; render(); }
};
function viewRentalOwner(){
  const d=A.rentals||{myItems:[],orders:[],approvalStatus:A.user.approvalStatus,commissionPct:15};
  const pct=d.commissionPct!=null?d.commissionPct:15;
  if (A.tab==='messages') return viewMessagesList();
  if (A.tab==='wallet') return viewWalletGeneric('Locador');
  if (A.tab==='account') return viewAccountGeneric('Locador', `<div class="kv"><span>Nome que a família vê</span><b>${esc(A.user.rentalName||A.user.name||'')}</b></div><div class="kv"><span>Cidades/bairros de entrega</span><b>${esc(A.user.rentalAreas||'—')}</b></div><div class="kv"><span>Cadastro</span><b>${d.approvalStatus==='approved'?'✅ aprovado':'⏳ aguardando aprovação da Gestora'}</b></div>`)
    + `<form class="card" onsubmit="return A.saveRentalProfile(event)"><h3 style="margin-top:0">🛏️ Minha locação</h3>
      <label>Nome da empresa / nome que a família vê</label><input name="rentalName" value="${esc(A.user.rentalName||'')}" placeholder="Ex.: Locações Silva">
      <label>Cidade principal</label><input name="city" value="${esc(A.user.city||'')}" list="cuidago-cidades">
      <label>Cidades/bairros onde você entrega, monta e retira</label><input name="rentalAreas" value="${esc(A.user.rentalAreas||'')}" placeholder="Ex.: Contagem, Betim, BH — Eldorado, Centro">
      <button class="btn btn-blue" type="submit">Salvar</button></form>` + rentalContractOwnerHtml(d);
  let h=`<h1>🛏️ Locações — camas e utensílios</h1>${banner()}`;
  if (d.approvalStatus!=='approved') h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⏳ Seu cadastro está <b>aguardando aprovação da Gestora</b>. Você já pode cadastrar seus itens aqui embaixo — eles só aparecem para a família depois da aprovação, e você só recebe pedido pago depois de aprovado.</div>`;
  if (A.tab==='items') {
    const types=d.types||{cama_manual:'🛏️ Cama hospitalar manual',cama_eletrica:'🛏️ Cama hospitalar elétrica',cadeira_rodas:'♿ Cadeira de rodas',cadeira_banho:'🪑 Cadeira de banho',outro:'🧰 Outro utensílio hospitalar'};
    h+=`<form class="card" onsubmit="return A.addRentalItem(event)"><h3 style="margin-top:0">➕ Cadastrar item para alugar</h3>
    <div class="cert-banner ok">💰 <b>Você não perde na comissão.</b> Digite quanto quer <b>receber por mês</b>: o app coloca a taxa de ${pct}% por cima no preço da família. Ex.: quer receber <b>R$ 300,00/mês</b> → família paga <b>${BRL(storeGrossPreview(300,pct))}/mês</b> e você recebe os R$ 300,00. Entrega, montagem e retirada são por sua conta.</div>
    <label>Tipo do item</label><select name="type">${Object.entries(types).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select>
    <label>Nome do item</label><input name="name" required placeholder="Ex.: Cama hospitalar elétrica com colchão">
    <label>Descrição</label><input name="description" placeholder="Ex.: 3 movimentos, grades laterais, colchão incluso">
    <div class="row"><div><label>Quanto você quer receber (R$/mês)</label><input name="netPrice" type="number" min="0.01" step="0.01" required oninput="A.rentalPricePreview(this,'new')"></div>
    <div><label>Cidade</label><input name="city" value="${esc(A.user.city||'')}" list="cuidago-cidades"></div></div>
    <p class="small" id="rental-preview-new">Preço da família: <b>—</b>. Você recebe o valor digitado.</p>
    <label>Cidades/bairros de entrega deste item</label><input name="areas" value="${esc(A.user.rentalAreas||'')}" placeholder="Ex.: Contagem e Betim">
    <label>📷 Foto do item</label><input name="photo" type="file" accept="image/*" onchange="A.productPhotoPreview(this,'rental-new')">
    <img id="product-photo-preview-rental-new" alt="Prévia da foto do item" style="display:none;width:160px;height:160px;border-radius:14px;object-fit:cover;background:#eef2ff">
    <button class="btn btn-green" type="submit">Cadastrar item</button></form>
    <h2>Meus itens (${(d.myItems||[]).length})</h2>`;
    if(!(d.myItems||[]).length) h+=`<div class="empty">Nenhum item ainda. Cadastre o primeiro acima.</div>`;
    (d.myItems||[]).forEach(it=>{ h+=`<div class="card">${it.photo?`<img src="${esc(it.photo)}" alt="Foto de ${esc(it.name)}" style="width:140px;height:140px;border-radius:14px;object-fit:cover;background:#eef2ff">`:''}
      <h3>${esc(it.typeLabel||'')} — ${esc(it.name)}</h3>${it.description?`<p class="small muted">${esc(it.description)}</p>`:''}
      <div class="kv"><span>Você recebe</span><b>${BRL(it.netPrice)}/mês</b></div>
      <div class="kv"><span>Família paga</span><b>${BRL(it.price)}/mês</b></div>
      <div class="kv"><span>Entrega</span><b>${esc([it.city,it.areas].filter(Boolean).join(' · ')||'—')}</b></div>
      <span class="pill ${it.active&&it.ownerApproved?'green':'red'}">${!it.ownerApproved?'aguardando aprovação da Gestora':it.active?'aparecendo para a família':'desativado'}</span>
      <form onsubmit="return A.updateRentalItem(event,'${it.id}')">
      <label>Nome</label><input name="name" value="${esc(it.name)}">
      <label>Descrição</label><input name="description" value="${esc(it.description||'')}">
      <div class="row"><div><label>Quanto você quer receber (R$/mês)</label><input name="netPrice" type="number" min="0.01" step="0.01" value="${it.netPrice}" oninput="A.rentalPricePreview(this,'${it.id}')"></div>
      <div><label>Cidade</label><input name="city" value="${esc(it.city||'')}" list="cuidago-cidades"></div></div>
      <p class="small" id="rental-preview-${it.id}">Família paga: <b>${BRL(it.price)}/mês</b>. Você recebe <b>${BRL(it.netPrice)}/mês</b>.</p>
      <label>Cidades/bairros de entrega</label><input name="areas" value="${esc(it.areas||'')}">
      <label>📷 ${it.photo?'Trocar a foto do item':'Colocar a foto do item'}</label><input name="photo" type="file" accept="image/*" onchange="A.productPhotoPreview(this,'rental-${it.id}')">
      <img id="product-photo-preview-rental-${it.id}" alt="Prévia da foto do item" style="display:none;width:140px;height:140px;border-radius:14px;object-fit:cover;background:#eef2ff">
      <button class="btn btn-blue btn-sm" type="submit">Salvar item</button></form>
      <button class="btn btn-ghost btn-sm" onclick="A.toggleRentalItem('${it.id}',${it.active?'false':'true'})">${it.active?'Desativar':'Ativar'}</button></div>`; });
    return h;
  }
  h+=`<p class="small muted">Pedido <b>pago</b> chega aqui — a família paga primeiro, sempre. Aceite, entregue, monte e retire por sua conta; combine tudo pelo chat do pedido. Seu repasse libera na carteira quando você confirmar a entrega.</p>`;
  const orders=d.orders||[];
  if(!orders.length) h+=`<div class="empty">Nenhum pedido pago ainda.<br>Cadastre seus itens na aba <b>Meus itens</b>.</div>`;
  else h+=orders.map(rentalOrderOwnerHtml).join('');
  return h;
}
A.rentalPricePreview = function(input,key){
  const pct=(A.rentals&&A.rentals.commissionPct!=null)?A.rentals.commissionPct:15;
  const net=Number(input.value)||0;
  const el=document.getElementById('rental-preview-'+key);
  if (el) el.innerHTML = net>0
    ? 'Família paga: <b>'+BRL(storeGrossPreview(net,pct))+'/mês</b>. Você recebe <b>'+BRL(net)+'/mês</b>.'
    : 'Preço da família: <b>—</b>. Você recebe o valor digitado.';
};
A.addRentalItem = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  try {
    const photoFile=f.get('photo'); const photoInput=ev.target.querySelector('input[name="photo"]');
    const photo=(photoInput&&photoInput.dataset&&photoInput.dataset.dataUrl)||(photoFile&&photoFile.size?await fileToDataURL(photoFile,900,0.85):'');
    await api('POST','/rentals/items',{type:f.get('type'),name:f.get('name'),description:f.get('description'),netPrice:Number(f.get('netPrice')),city:f.get('city'),areas:f.get('areas'),photo});
    await reloadRentals(); A.msg='Item cadastrado.'; render();
  } catch(e){ A.err=e.message; render(); }
  return false;
};
A.updateRentalItem = async function(ev,id){
  ev.preventDefault(); const f=new FormData(ev.target);
  try {
    const body={name:f.get('name'),description:f.get('description'),netPrice:Number(f.get('netPrice')),city:f.get('city'),areas:f.get('areas')};
    const photoFile=f.get('photo'); const photoInput=ev.target.querySelector('input[name="photo"]');
    const photo=(photoInput&&photoInput.dataset&&photoInput.dataset.dataUrl)||(photoFile&&photoFile.size?await fileToDataURL(photoFile,900,0.85):'');
    if(photo) body.photo=photo;
    await api('POST','/rentals/items/'+id+'/update',body);
    await reloadRentals(); A.msg='Item atualizado.'; render();
  } catch(e){ A.err=e.message; render(); }
  return false;
};
A.toggleRentalItem = async function(id,activate){
  try { await api('POST','/rentals/items/'+id+'/'+(activate?'activate':'deactivate'),{}); await reloadRentals(); render(); }
  catch(e){ A.err=e.message; render(); }
};
A.saveRentalProfile = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  try { const r=await api('POST','/rentals/profile',{rentalName:f.get('rentalName'),city:f.get('city'),rentalAreas:f.get('rentalAreas')});
    if(r.user) A.user=r.user; await reloadRentals(); A.msg='Salvo.'; render(); }
  catch(e){ A.err=e.message; render(); }
  return false;
};

function rentalContractOwnerHtml(d){
  const c=d.myContract||null; const f=d.contractTemplateFields||{};
  const status=!c?'Você ainda não enviou sua parte do contrato. A família vê o termo padrão do CuidaGo com o nome da sua empresa.'
    :c.status==='approved'?'✅ Sua parte do contrato foi aprovada pela Gestora (versão '+(c.version||1)+'). É a versão final que a família lê e aceita a cada locação.'
    :c.status==='pending'?'⏳ Sua parte do contrato está aguardando adaptação/aprovação da Gestora. Até aprovar, a família vê a última versão aprovada ou o termo padrão.'
    :'Sua última parte do contrato foi recusada/substituída. Ajuste e envie de novo.';
  return `<form class="card" style="border:2px solid #1e50c8" onsubmit="return A.submitRentalContract(event)">
  <h3 style="margin-top:0">📄 Meu contrato de locação</h3>
  <div class="cert-banner" style="background:#eef4ff;border:1px solid #1e50c8"><b>Parte fixa travada:</b> o CuidaGo, juntamente com a Prepara Téc, é só a empresa intermediadora. Responsabilidade do aluguel, entregar, buscar, levar, montar, retirar, higiene e manutenção é toda sua, locador. Pagamento só dentro do app, antes do contato, com a comissão do CuidaGo. <b>Isso você não consegue tirar nem alterar.</b> Você edita só a sua parte abaixo.</div>
  <div class="cert-banner" style="background:#fff7e6;border:2px solid #f59e0b;font-size:15px">💳 <b>PAGAMENTO SOMENTE DENTRO DO APLICATIVO CuidaGo:</b> quando a locação for pelo CuidaGo, <b>não existe pagamento por fora</b> — nem aluguel, nem caução, nem entrega, nem taxa, nem renovação. Tudo é pago aqui no app, por Pix ou cartão, antes do contato. Se alguém pedir dinheiro, Pix direto ou pagamento na entrega, <b>não pague</b> e avise a Gestora pelo app.</div>
  <p class="small">${esc(status)}</p>
  <div class="cert-banner ok">🔒 <b>Dados da empresa puxados do seu cadastro</b> (fonte única, travados aqui para não divergir):<br>
  Empresa: <b>${esc(f.companyName||'')}</b>${f.cnpj?' · CNPJ/CPF '+esc(f.cnpj):''} · Responsável: ${esc(f.responsible||'')}<br>
  Áreas de entrega: ${esc(f.areas||'—')}<br>
  <span class="small">Precisa corrigir algum dado? Corrija no cadastro acima (“Minha locação”) e envie o contrato de novo — ele volta para aprovação da Gestora. Aqui você adapta só <b>valores, entrega, prazo e condições próprias</b>.</span></div>
  ${d.contractNeedsReapproval?'<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Seus dados de cadastro mudaram</b> depois da aprovação do contrato. Envie de novo abaixo para a Gestora reaprovar — até lá a família vê o termo padrão com os dados atuais.</div>':''}
  <div class="row"><div><label>Prazo mínimo de locação</label><input name="minTerm" value="${esc(f.minTerm||'1 mês')}"></div>
  <div><label>Prazo de entrega</label><input name="deliveryTime" value="${esc(f.deliveryTime||'')}" placeholder="Ex.: até 24h após o pagamento"></div></div>
  <label>Entrega/montagem/retirada — valores e condições</label><textarea name="deliveryInfo" rows="2">${esc(f.deliveryInfo||'')}</textarea>
  <label>Renovação e devolução</label><textarea name="renewal" rows="2">${esc(f.renewal||'')}</textarea>
  <label>Caução/garantia (só vale registrada/cobrada pelo app; nunca dinheiro por fora)</label><textarea name="deposit" rows="2">${esc(f.deposit||'')}</textarea>
  <label>Suas condições próprias (vão para adaptação/aprovação da Gestora)</label><textarea name="extraConditions" rows="4" placeholder="Ex.: colchão incluso; troca em até 48h em caso de defeito...">${esc(f.extraConditions||'')}</textarea>
  <label>Contrato próprio seu (opcional, só como complemento — cole o texto)</label><textarea name="originalText" rows="4" placeholder="Cole aqui o texto do seu contrato, se tiver. O que conflitar com as regras do CuidaGo é sinalizado e não entra na versão final sem aprovação da Gestora."></textarea>
  <label>…ou anexe seu contrato (PDF ou foto, opcional)</label><input name="originalFile" type="file" accept="application/pdf,image/*">
  <button class="btn btn-green" type="submit">Enviar minha parte para aprovação da Gestora</button>
  <p class="small muted">A adaptação é assistida e a aprovação é da Gestora — não é revisão jurídica automática perfeita. Só a versão final aprovada aparece para a família aceitar.</p></form>`;
}
A.submitRentalContract = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  try {
    const file=f.get('originalFile');
    const originalFileDataUrl=(file&&file.size)?await readFileDataURL(file):'';
    const fields={}; ['minTerm','deliveryTime','deliveryInfo','renewal','deposit','extraConditions']
      .forEach(k=>fields[k]=f.get(k));
    const r=await api('POST','/rentals/contract',{fields,originalText:f.get('originalText'),
      originalFileDataUrl,originalFileName:file&&file.size?file.name:''});
    await reloadRentals(); A.msg=r.note||'Contrato enviado para aprovação da Gestora.'; render();
  } catch(e){ A.err=e.message; render(); }
  return false;
};
function viewManagerRentals(){
  const d=A.manager.rentals||{owners:[],items:[],orders:[],commissionPct:15};
  let h=`<h1>🛏️ Locações — camas e utensílios</h1>${banner()}
  <img src="svc-cama-v2.jpg" alt="Cama hospitalar, cadeira de rodas e cadeira de banho" style="width:100%;border-radius:18px;display:block;margin:4px 0 10px">
  <div class="monitor-stats"><div><b>${d.owners.length}</b><span>locadores cadastrados</span></div><div class="${d.owners.filter(x=>x.approvalStatus==='pending').length?'warn':''}"><b>${d.owners.filter(x=>x.approvalStatus==='pending').length}</b><span>aguardando aprovação</span></div><div><b>${d.items.length}</b><span>itens cadastrados</span></div><div><b>${d.orders.length}</b><span>pedidos de locação</span></div></div>
  <form class="card" onsubmit="return A.saveRentalPct(event)"><h3 style="margin-top:0">Taxa das locações</h3>
  <p class="small muted">O locador digita quanto quer <b>receber por mês</b> e o app coloca a taxa por cima no preço da família (família vê só o total). Ex. com ${d.commissionPct}%: locador quer R$ 300,00 → família paga <b>${BRL(storeGrossPreview(300,d.commissionPct))}</b>, locador recebe R$ 300,00, você fica com ${BRL(storeGrossPreview(300,d.commissionPct)-300)}. Também fica em <b>Preços</b>.</p>
  <label>Taxa da locação (%)</label><input name="commissionPct" type="number" min="0" max="90" step="0.01" value="${d.commissionPct}">
  <button class="btn btn-blue" type="submit">Salvar taxa</button></form>
  <h2>📄 Contratos dos locadores (${(d.contracts||[]).length})</h2>
  <p class="small muted">Adaptação assistida: cláusulas fixas do CuidaGo/Prepara Téc intermediadora são travadas e geradas pelo servidor. Confira a parte do locador, os trechos sinalizados e o contrato próprio anexado; edite as condições próprias se precisar e aprove. <b>A aprovação é sua</b> — não é revisão jurídica automática perfeita. Só a versão aprovada aparece para a família aceitar a cada locação.</p>`;
  if(!(d.contracts||[]).length) h+=`<div class="empty">Nenhum contrato de locador enviado ainda. A família aceita o termo padrão com o nome da empresa.</div>`;
  (d.contracts||[]).forEach(c=>{ const f=c.fields||{}; h+=`<div class="card" style="${c.status==='pending'?'border:3px solid #f59e0b':''}">
    <div class="kv"><span><b>${esc(c.ownerName||'')}</b> · enviado em ${dt(c.submittedAt)}</span><span class="pill ${c.status==='approved'?'green':'red'}">${c.status==='approved'?'✅ aprovado v'+(c.version||1):c.status==='pending'?'⏳ aguardando sua aprovação':esc(c.status)}</span></div>
    <p class="small muted">Empresa: <b>${esc(f.companyName||'')}</b>${f.cnpj?' · CNPJ/CPF '+esc(f.cnpj):''}${f.responsible?' · resp. '+esc(f.responsible):''}<br>
    Prazo mínimo: ${esc(f.minTerm||'')} · Entrega: ${esc(f.deliveryTime||'')} · ${esc(f.deliveryInfo||'')}<br>
    Renovação: ${esc(f.renewal||'')}<br>Caução: ${esc(f.deposit||'')}</p>
    ${(c.conflictFlags||[]).length?`<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Trechos sinalizados por possível conflito com o CuidaGo</b> (não entram na versão final sem você aprovar/editando):<br>${c.conflictFlags.map(x=>'• '+esc(x)).join('<br>')}</div>`:''}
    ${c.originalText?`<details><summary>Ver contrato próprio original do locador (complemento)</summary><pre style="white-space:pre-wrap;font:inherit;font-size:13px">${esc(c.originalText)}</pre></details>`:''}
    ${c.originalFile?`<p class="small"><a href="${esc(c.originalFile.dataUrl)}" download="${esc(c.originalFile.name||'contrato')}">⬇️ Baixar contrato anexado (${esc(c.originalFile.name||'arquivo')})</a></p>`:c.hasOriginalFile?`<p class="small muted">Arquivo anexado: ${esc(c.originalFileName||'')}</p>`:''}
    <label>Condições próprias do locador na versão final (você pode editar antes de aprovar)</label>
    <textarea id="rentcontract-extra-${c.id}" rows="4">${esc(f.extraConditions||'')}</textarea>
    <details><summary>Ver termo final como a família vai ler e aceitar</summary><pre style="white-space:pre-wrap;font:inherit;font-size:13px">${esc(c.previewText||'')}</pre></details>
    ${c.status!=='approved'?`<button class="btn btn-green btn-sm" onclick="A.decideRentalContract('${c.id}','approve')">✅ Aprovar versão adaptada</button>`:''}
    ${c.status==='pending'?`<button class="btn btn-red btn-sm" onclick="A.decideRentalContract('${c.id}','reject')">Recusar</button>`:''}
  </div>`; });
  h+=`<h2>Locadores (${d.owners.length})</h2>`;
  if(!d.owners.length) h+=`<div class="empty">Nenhum locador cadastrado ainda.</div>`;
  d.owners.forEach(x=>{ h+=`<div class="card" style="${x.approvalStatus==='pending'?'border:3px solid #f59e0b':''}">
    <div class="kv"><span><b>${esc(x.rentalName||x.name)}</b> · ${esc(x.name)}</span><span class="pill ${x.approvalStatus==='approved'?'green':'red'}">${x.approvalStatus==='approved'?'✅ aprovado':x.approvalStatus==='rejected'?'recusado':'⏳ aguardando aprovação'}</span></div>
    <p class="small muted">📞 ${esc(x.phone||'')} · ✉️ ${esc(x.email||'')}<br>📍 ${esc([x.city,x.rentalAreas].filter(Boolean).join(' · ')||'sem área de entrega')} · ${x.items.length} item(ns) · cadastrou em ${dt(x.createdAt)}</p>
    ${x.items.map(it=>`<div class="kv"><span>${it.photo?'📷 ':''}${esc(it.typeLabel||'')} — ${esc(it.name)}${it.active?'':' (desativado)'}</span><b>locador ${BRL(it.netPrice)} · família ${BRL(it.price)}/mês</b></div>`).join('')||'<p class="small muted">Sem itens cadastrados.</p>'}
    ${x.approvalStatus!=='approved'?`<button class="btn btn-green btn-sm" onclick="A.decideRentalOwner('${x.id}','approve')">✅ Aprovar locador</button>`:''}
    ${x.approvalStatus!=='rejected'?`<button class="btn btn-red btn-sm" onclick="A.decideRentalOwner('${x.id}','reject')">${x.approvalStatus==='approved'?'Bloquear locador':'Recusar locador'}</button>`:''}
  </div>`; });
  h+=`<h2>Pedidos de locação (${d.orders.length})</h2>`;
  if(!d.orders.length) h+=`<div class="empty">Nenhum pedido de locação ainda.</div>`;
  d.orders.forEach(o=>{ h+=`<div class="card"><div class="kv"><span><b>${esc(o.statusLabel||o.status)}</b> · ${esc(o.item?o.item.name:'Item')} · ${o.months||1} mês(es)</span><b>${BRL(o.total)}</b></div>
    <p class="small muted">👨‍👩‍👧 ${esc(o.familyName||'')} ${o.familyPhone?'· 📞 '+esc(o.familyPhone):''} · locador ${esc(o.ownerName||'')} ${o.ownerPhone?'· 📞 '+esc(o.ownerPhone):''}<br>
    📅 Entrega pedida: ${o.date?esc(o.date.split('-').reverse().join('/')):'—'} · 📍 ${esc(addrText(o.address))}<br>
    ${o.contractAcceptance?'✅ Aceite do termo em '+dt(o.contractAcceptance.acceptedAt)+' · versão '+esc(o.contractAcceptance.version||'')+'<br>':'⚠️ Sem aceite registrado (pedido anterior a esta regra)<br>'}Locador recebe <b>${BRL(o.rentalAmount)}</b> · CuidaGo <b>${BRL(o.platformAmount)}</b> · pagamento ${esc(o.paymentMethod||'')} (${esc((o.payment&&o.payment.status)||'sem cobrança')}) · pedido em ${dt(o.createdAt)}</p></div>`; });
  return h;
}
A.refreshManagerRentals = async function(){
  try { A.manager.rentals = await api('GET','/manager/rentals'); if (A.tab==='rentals' && !isEditing()) render(); } catch(e){}
};
A.decideRentalOwner = async function(id,decision){
  if(!confirm(decision==='approve'?'Aprovar este locador? Os itens dele passam a aparecer para a família.':'Recusar/bloquear este locador? Os itens dele somem da lista da família.')) return;
  try { await api('POST','/manager/approve/'+id,{decision}); await A.refreshManagerRentals(); A.msg=decision==='approve'?'✅ Locador aprovado.':'Locador recusado/bloqueado.'; render(); }
  catch(e){ A.err=e.message; render(); }
};

A.decideRentalContract = async function(id,decision){
  if(!confirm(decision==='approve'?'Aprovar esta versão adaptada? É ela que a família vai ler e aceitar a cada locação. A parte fixa do CuidaGo/Prepara Téc intermediadora continua travada.':'Recusar este contrato? A família continua vendo a última versão aprovada ou o termo padrão.')) return;
  try {
    const el=document.getElementById('rentcontract-extra-'+id);
    const r=await api('POST','/manager/rentals/contracts/'+id+'/'+decision,
      decision==='approve'&&el?{fields:{extraConditions:el.value}}:{});
    await A.refreshManagerRentals(); A.msg=r.note||'Feito.'; render();
  } catch(e){ A.err=e.message; render(); }
};
A.saveRentalPct = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  try { A.settings = await api('PUT','/settings',{rental:{commissionPct:Number(f.get('commissionPct'))}});
    await A.refreshManagerRentals(); A.msg='Taxa das locações salva.'; render(); }
  catch(e){ A.err=e.message; render(); }
  return false;
};

/* ---------- family views ---------- */
function viewFamily(){
  if (A.tab==='rentals') return viewRentalsFamily();
  if (A.tab==='ride') return viewPersonRide();
  if (A.tab==='delivery') return viewDeliveryFamily();
  if (A.tab==='stores') return viewStores();
  if (A.tab==='shop') return viewShop();
  if (A.tab==='order') return viewOrderForm();
  if (A.tab==='orders') return viewFamilyOrders();
  if (A.tab==='tutorial') return viewTutorial();
  if (A.tab==='reports') return viewFamilyReports();
  if (A.tab==='messages') return viewMessagesList();
  if (A.tab==='account') return viewFamilyAccount();
  return viewFamilyHome();
}
function activeOrders(){ return A.mine.filter(o=>['awaiting_payment','pending','no_caregiver','accepted','arrived','in_progress'].includes(o.status)
  || (o.status==='expired_unpaid' && o.payment && o.payment.chargeId && !['refunded','credited'].includes(o.payment.status))); }
function asaasStatusLabel(o){
  const st = o.payment && o.payment.asaasStatus;
  if (o.payment && o.payment.status==='declined') return '❌ Cartão NEGADO — pagamento não aprovado. Tente outro cartão ou pague no Pix.';
  if (o.payment && o.payment.status==='paid') return '✅ Pagamento confirmado no Asaas';
  if (o.payment && o.payment.status==='refunded') return '↩️ Estornado no Asaas';
  if (o.payment && o.payment.status==='credited') return '💰 Valor ficou como crédito no app';
  if (st==='AWAITING_RISK_ANALYSIS') return '⏳ Cartão em análise de risco no Asaas — aguardando aprovação';
  if (st==='PENDING') return '⏳ Aguardando confirmação do Asaas';
  if (st==='OVERDUE') return '⚠️ Cobrança vencida no Asaas';
  if (st) return 'Status no Asaas: '+st;
  return o.payment && o.payment.chargeId ? '⏳ Aguardando confirmação do Asaas' : 'Pagamento ainda não gerado';
}
function paymentDeclinedHtml(o, retryCall){
  if(!o.payment || o.payment.status!=='declined') return '';
  return `<div class="cert-banner" style="background:#fde8e8;border:2px solid #c0392b;color:#7b1d12"><b>❌ Cartão NEGADO.</b> ${esc(o.payment.declineReason||'O banco/operadora não aprovou.')} O pedido <b>não foi liberado</b> e nada foi confirmado. Tente outro cartão ou pague no Pix.</div>
  <p class="small"><b>Tente outro cartão no formulário abaixo</b> ou pague no Pix.</p>
  <button class="btn btn-green" onclick="${retryCall}('pix')">Pix — pagar agora</button>`;
}

function paymentResultBanner(payment, label){
  if (!payment) return '';
  if (payment.status==='paid') return `<div role="status" style="background:#15803d;color:#fff;border-radius:12px;padding:14px 16px;margin:0 0 14px;font-size:18px;font-weight:800">✅ ${esc(label||'Pagamento liberado')}</div>`;
  if (payment.status==='declined') return `<div role="alert" style="background:#b91c1c;color:#fff;border-radius:12px;padding:14px 16px;margin:0 0 14px;font-size:18px;font-weight:800">❌ Cartão NEGADO — pagamento não liberado</div>`;
  if (payment.asaasStatus==='AWAITING_RISK_ANALYSIS') return `<div role="status" style="background:#b45309;color:#fff;border-radius:12px;padding:14px 16px;margin:0 0 14px;font-size:17px;font-weight:800">⏳ Cartão em análise — toque em “Já paguei — conferir”</div>`;
  return '';
}
function savedCardLabel(c){ return c ? `${esc(c.brand||'Cartão salvo')}${c.last4?' •••• '+esc(c.last4):''}` : ''; }
function formatCardExpiry(value){
  const digits=String(value||'').replace(/\D/g,'');
  if(digits.length<=2) return digits;
  if(digits.length<=4) return digits.slice(0,2)+'/'+digits.slice(2);
  // Colado/autofill como MMAAAA ou MM/AAAA: mostra só MM/AA.
  return digits.slice(0,2)+'/'+digits.slice(-2);
}
A.maskCardExpiry=function(el,event){
  if(!el) return;
  const digits=el.value.replace(/\D/g,'');
  // Depois de MM/AA completo, uma tecla extra não troca o ano sem querer.
  if(event && event.inputType==='insertText' && el.dataset.expiryComplete==='1' && digits.length>4){
    el.value=el.dataset.expiryValue||formatCardExpiry(digits.slice(0,4));
    return;
  }
  el.value=formatCardExpiry(el.value);
  el.dataset.expiryValue=el.value;
  el.dataset.expiryComplete=el.value.length===5?'1':'0';
};
A.pasteCardExpiry=function(event,el){
  const text=event.clipboardData ? event.clipboardData.getData('text') : '';
  if(!text) return;
  event.preventDefault();
  el.value=formatCardExpiry(text);
  el.dataset.expiryValue=el.value;
  el.dataset.expiryComplete=el.value.length===5?'1':'0';
};
function captureCardDraft(prefix){
  const val=x=>{const el=document.getElementById(prefix+'-'+x);return el?el.value.trim():'';};
  const inst=document.getElementById(prefix+'-installments');
  const save=document.getElementById(prefix+'-save-card');
  A.cardDrafts[prefix]={holderName:val('holder-name'),expiry:formatCardExpiry(val('expiry')),name:val('name'),email:val('email'),cpf:val('cpf'),cep:val('cep'),addressNumber:val('address-number'),phone:val('phone'),installments:inst?inst.value:'1',saveCard:save?save.checked:true};
  return A.cardDrafts[prefix];
}
function cardFieldsHtml(prefix){
  const u=A.user||{};
  const d=A.cardDrafts[prefix]||{};
  const v=(key,fallback)=>esc(d[key]!=null&&d[key]!==''?d[key]:(fallback||''));
  return `<label>Número do cartão</label>
    <input id="${prefix}-number" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" maxlength="23">
    <label>Nome impresso no cartão</label>
    <input id="${prefix}-holder-name" autocomplete="cc-name" value="${v('holderName',u.name)}" placeholder="Nome do titular">
    <div class="row"><div style="flex:1"><label>Validade (MM/AA)</label><input id="${prefix}-expiry" inputmode="numeric" autocomplete="cc-exp" placeholder="12/30" maxlength="7" value="${esc(formatCardExpiry(d.expiry||''))}" oninput="A.maskCardExpiry(this,event)" onpaste="A.pasteCardExpiry(event,this)"></div>
    <div style="flex:1"><label>CVV</label><input id="${prefix}-ccv" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4"></div></div>
    <h4>Dados do titular</h4>
    <label>Nome completo do titular</label><input id="${prefix}-name" autocomplete="name" value="${v('name',u.name)}">
    <label>E-mail do titular</label><input id="${prefix}-email" type="email" autocomplete="email" value="${v('email',u.email)}">
    <label>CPF ou CNPJ do titular</label><input id="${prefix}-cpf" inputmode="numeric" value="${v('cpf',u.cpf||u.cnpj)}" placeholder="Somente números">
    <div class="row"><div style="flex:1"><label>CEP do titular</label><input id="${prefix}-cep" inputmode="numeric" autocomplete="postal-code" placeholder="00000-000" maxlength="9" value="${v('cep')}"></div>
    <div style="flex:1"><label>Número do endereço</label><input id="${prefix}-address-number" placeholder="Ex.: 123" value="${v('addressNumber')}"></div></div>
    <label>Celular do titular com DDD</label><input id="${prefix}-phone" inputmode="tel" autocomplete="tel" value="${v('phone',u.phone)}" placeholder="(31) 99999-9999">`;
}
function showCardError(prefix,msg,btn,originalText){
  A.err=msg; A.msg='';
  let box=document.getElementById(prefix+'-card-error');
  if(!box && btn){ box=document.createElement('div'); box.id=prefix+'-card-error'; box.className='err'; box.setAttribute('role','alert'); btn.before(box); }
  if(box){ box.textContent=msg; box.scrollIntoView({behavior:'smooth',block:'center'}); }
  if(btn){ btn.disabled=false; if(originalText) btn.textContent=originalText; }
}
function cardInstallmentQuote(amount,n){
  const cfg=(A.settings&&A.settings.cardInstallments)||{};
  const ratePct=Math.min(20,Math.max(0,Number(cfg.monthlyRatePct!=null?cfg.monthlyRatePct:2.99)||0));
  const base=Math.round(Number(amount||0)*100)/100;
  const rate=ratePct/100;
  let value=n===1?base:(rate>0?base*rate/(1-Math.pow(1+rate,-n)):base/n);
  value=Math.round(value*100)/100;
  const total=n===1?base:Math.round(value*n*100)/100;
  return {base,installments:n,ratePct,value,total,interest:Math.round(Math.max(0,total-base)*100)/100};
}
function installmentOptions(amount){
  const cfg=(A.settings&&A.settings.cardInstallments)||{};
  const maxCfg=Math.min(12,Math.max(1,Math.round(Number(cfg.maxInstallments)||12)));
  let max=1;
  for(let n=1;n<=maxCfg;n++){ if(n===1||cardInstallmentQuote(amount,n).value>=5) max=n; }
  return Array.from({length:max},(_,i)=>i+1).map(n=>{
    const q=cardInstallmentQuote(amount,n);
    return `<option value="${n}">${n}x de ${BRL(q.value)}${n===1?' (à vista, sem juros)':' — total '+BRL(q.total)+' (juros '+BRL(q.interest)+')'}</option>`;
  }).join('');
}
function installmentSummaryHtml(prefix,amount,installments){
  const q=cardInstallmentQuote(amount,Number(installments||1));
  return `<div id="${prefix}-installment-summary" class="small" style="background:#eff6ff;border:1px solid #93c5fd;border-radius:10px;padding:10px;margin:8px 0">
    <div class="kv"><span>Valor do serviço</span><b>${BRL(q.base)}</b></div>
    <div class="kv"><span>Juros do parcelamento${q.installments>1?' ('+q.ratePct.toFixed(2).replace('.',',')+'% ao mês)':''}</span><b>${BRL(q.interest)}</b></div>
    <div class="kv"><span>Total no cartão${q.installments>1?' em '+q.installments+'x':''}</span><b>${BRL(q.total)}</b></div>
    <p class="small muted" style="margin:6px 0 0">${q.installments>1?'Você paga '+q.installments+'x de '+BRL(q.value)+'. Os juros do parcelamento são do cliente.':'À vista e no Pix não têm juros. Se parcelar, os juros são do cliente e aparecem aqui antes de pagar.'}</p></div>`;
}
A.updateInstallments=function(prefix,amount,selectId,buttonId,buttonLabel){
  const sel=document.getElementById(selectId); if(!sel) return;
  const q=cardInstallmentQuote(amount,Number(sel.value||1));
  const box=document.getElementById(prefix+'-installment-summary');
  if(box) box.innerHTML=`<div class="kv"><span>Valor do serviço</span><b>${BRL(q.base)}</b></div>
    <div class="kv"><span>Juros do parcelamento (${q.ratePct.toFixed(2).replace('.',',')}% ao mês)</span><b>${BRL(q.interest)}</b></div>
    <div class="kv"><span>Total no cartão em ${q.installments}x</span><b>${BRL(q.total)}</b></div>
    <p class="small muted" style="margin:6px 0 0">${q.installments===1?'À vista e no Pix não têm juros.':'Você paga '+q.installments+'x de '+BRL(q.value)+'. Os juros do parcelamento são do cliente.'}</p>`;
  const btn=document.getElementById(buttonId);
  if(btn&&!btn.disabled) btn.textContent=buttonLabel.replace('{total}',BRL(q.total));
};
function cardFormHtml(prefix, kind, id, amount, tipId){
  const u=A.user||{};
  const saved=savedCardFromUser();
  const inst=installmentOptions(amount);
  const tipArg=tipId?`,'${tipId}'`:'';
  let h=`<div class="card" style="border:2px solid #2563eb;margin:12px 0">
    <h3 style="margin-top:0">💳 Pagar com cartão — ${BRL(amount)}</h3>
    <p class="small muted">Resultado na hora: <b style="color:#15803d">tarja verde = liberado</b>, <b style="color:#b91c1c">tarja vermelha = negado</b>.</p>`;
  if(saved){
    h+=`<div style="background:#eff6ff;border:1px solid #93c5fd;border-radius:12px;padding:14px;margin:10px 0">
      <div style="font-size:18px;font-weight:800">💳 ${savedCardLabel(saved)}</div>
      <p class="small muted" style="margin:6px 0">Cartão salvo na sua conta. É só tocar em pagar, sem digitar os dados de novo.</p>
      <label>Parcelas</label><select id="${prefix}-saved-installments" onchange="A.updateInstallments('${prefix}',${Number(amount||0)},'${prefix}-saved-installments','${prefix}-saved-submit','Pagar {total} com ${savedCardLabel(saved)}')">${inst}</select>
      ${installmentSummaryHtml(prefix,amount,(A.cardDrafts[prefix]||{}).installments)}
      <button id="${prefix}-saved-submit" class="btn btn-blue" onclick="A.paySavedCard('${prefix}','${kind}','${id}'${tipArg})">Pagar ${BRL(amount)} com ${savedCardLabel(saved)}</button>
      <div class="row" style="gap:8px;margin-top:8px">
        <button class="btn btn-ghost btn-sm" onclick="document.getElementById('${prefix}-new-card').style.display='block';this.style.display='none'">🔄 Trocar cartão</button>
        <button class="btn btn-ghost btn-sm" onclick="A.removeSavedCard()">Remover cartão salvo</button>
      </div></div>
    <div id="${prefix}-new-card" style="display:none"><h4>🔄 Trocar cartão</h4><p class="small muted">Preencha o cartão novo e pague: ele é salvo e <b>substitui o cartão antigo</b> para os próximos pedidos.</p>`;
  }
  const draft=A.cardDrafts[prefix]||{};
  const instSelected=inst.replace(`value="${draft.installments||'1'}"`,`value="${draft.installments||'1'}" selected`);
  h+=`${cardFieldsHtml(prefix)}
    <label>Parcelas</label><select id="${prefix}-installments" onchange="A.updateInstallments('${prefix}',${Number(amount||0)},'${prefix}-installments','${prefix}-submit','Pagar {total} no cartão')">${instSelected}</select>
    ${saved?'':installmentSummaryHtml(prefix,amount,draft.installments)}
    <label style="display:flex;gap:10px;align-items:flex-start;margin:14px 0;cursor:pointer"><input id="${prefix}-save-card" type="checkbox" checked style="width:auto;margin-top:3px">
      <span><b>Salvar este cartão para pagar com um toque</b><br><span class="small muted">Ao pagar, este cartão fica salvo${saved?' e substitui o antigo':''} para os próximos pedidos, sem digitar de novo. Autorizo o Asaas a guardar um token seguro; o CuidaGo não guarda número nem CVV. Dá para trocar ou remover quando quiser.</span></span></label>
    <button id="${prefix}-submit" class="btn btn-blue" onclick="A.payCard('${prefix}','${kind}','${id}'${tipArg})">${saved?`Pagar ${BRL(amount)} com o cartão novo e salvar`:`Pagar ${BRL(amount)} e salvar este cartão`}</button>
    <p class="small muted">Pagamento processado pelo Asaas dentro do aplicativo, sem abrir página externa.</p>`;
  if(saved) h+=`</div>`;
  return h+`</div>`;
}
async function afterCardPayment(prefix, kind, r){
  if(r.savedCard!==undefined && A.user) A.user.savedCard=r.savedCard;
  if(r.savedCard) try{ localStorage.removeItem('cuidago_card'); }catch(e){}
  if (kind==='order'||kind==='tip') { A.currentOrder=r.order; try{A.mine=await api('GET','/orders/mine');}catch(e){} }
  if (kind==='shop') await reloadShop();
  if (kind==='rental') await reloadRentals();
  if (kind==='delivery'||kind==='delivery-extra') await reloadDelivery();
  if (kind==='mission') await reloadMissions();
  if (kind==='prime') { A.prime=r.order; if(r.result==='paid') A.msg='✅ Prime renovado por 30 dias.'; }
  if (r.result==='declined') A.err=r.message+(r.savedCardError?' '+r.savedCardError:''); else A.msg=r.message+(r.savedCardError?' '+r.savedCardError:'');
  render(); window.scrollTo({top:0,behavior:'smooth'});
}
A.paySavedCard = async function(prefix, kind, id, tipId){
  const sel=document.getElementById(prefix+'-saved-installments');
  const btn=document.getElementById(prefix+'-saved-submit');
  const originalText=btn?btn.textContent:'';
  if (btn) { btn.disabled=true; btn.textContent='⏳ Processando… não toque de novo'; }
  A.err=''; A.msg='';
  try {
    const r=await api('POST','/card-payments',{kind,id,tipId:tipId||null,useSavedCard:true,installments:Number(sel?sel.value:1)});
    await afterCardPayment(prefix,kind,r);
  } catch(e) { showCardError(prefix,e.message||'Não foi possível processar o cartão. Confira os dados e tente de novo.',btn,originalText); }
};
A.removeSavedCard = async function(){
  if(!confirm('Remover o cartão salvo da sua conta?')) return;
  try { const r=await api('DELETE','/me/card'); if(A.user) A.user.savedCard=null; A.msg=r.message; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.payCard = async function(prefix, kind, id, tipId){
  captureCardDraft(prefix);
  const val=x=>{const el=document.getElementById(prefix+'-'+x);return el?el.value.trim():'';};
  const saveEl=document.getElementById(prefix+'-save-card');
  const btn=document.getElementById(prefix+'-submit');
  const originalText=btn?btn.textContent:'';
  if (btn) { btn.disabled=true; btn.textContent='⏳ Processando no Asaas… não toque de novo'; }
  A.err=''; A.msg='';
  try {
    const r=await api('POST','/card-payments',{kind,id,tipId:tipId||null,
      installments:Number(val('installments')||1), saveCard: saveEl ? !!saveEl.checked : true,
      card:{number:val('number'),holderName:val('holder-name'),expiry:formatCardExpiry(val('expiry')),ccv:val('ccv')},
      holder:{name:val('name'),email:val('email'),cpfCnpj:val('cpf'),postalCode:val('cep'),addressNumber:val('address-number'),mobilePhone:val('phone'),phone:val('phone')}});
    await afterCardPayment(prefix,kind,r);
  } catch(e) {
    showCardError(prefix,e.message||'Não foi possível processar o cartão. Confira os dados e tente de novo.',btn,originalText);
  }
};

function savedCardAccountHtml(){
  const c=savedCardFromUser();
  return `<div class="card"><h3>💳 Cartão salvo para pagar com um toque</h3>
  ${c?`<p style="font-size:18px;font-weight:800">${savedCardLabel(c)}</p>
  <p class="small muted">Nas próximas compras, o CuidaGo mostra este cartão e você só toca em pagar — sem digitar número, validade ou CVV de novo.</p>
  <div class="row" style="gap:8px"><button class="btn btn-blue btn-sm" onclick="document.getElementById('acc-card-swap').style.display='block';this.style.display='none'">🔄 Trocar cartão</button>
  <button class="btn btn-ghost btn-sm" onclick="A.removeSavedCard()">Remover cartão salvo</button></div>
  <div id="acc-card-swap" style="display:none"><h4>🔄 Trocar cartão</h4><p class="small muted">Preencha o cartão novo e salve: ele <b>substitui o antigo</b> na hora.</p>`:'<p class="muted small">Nenhum cartão salvo. Cadastre uma vez e depois pague com um toque, igual Uber e 99.</p>'}
  ${cardFieldsHtml('acc-card')}
  <label style="display:flex;gap:10px;align-items:flex-start;margin:14px 0;cursor:pointer"><input id="acc-card-consent" type="checkbox" checked style="width:auto;margin-top:3px">
    <span><b>Autorizo salvar este cartão</b><br><span class="small muted">O Asaas guarda um token seguro; o CuidaGo não guarda número nem CVV. Posso remover quando quiser.</span></span></label>
  <button id="acc-card-submit" class="btn btn-blue" onclick="A.saveCardAccount()">${c?'Salvar cartão novo (substitui o antigo)':'Salvar cartão'}</button>${c?'</div>':''}</div>`;
}
A.saveCardAccount = async function(){
  const prefix='acc-card';
  captureCardDraft(prefix);
  const val=x=>{const el=document.getElementById(prefix+'-'+x);return el?el.value.trim():'';};
  const consent=document.getElementById('acc-card-consent');
  const btn=document.getElementById('acc-card-submit');
  const originalText=btn?btn.textContent:'';
  if(btn){btn.disabled=true;btn.textContent='⏳ Salvando com segurança…';}
  try{
    const r=await api('POST','/me/card',{consent:!!(consent&&consent.checked),
      card:{number:val('number'),holderName:val('holder-name'),expiry:formatCardExpiry(val('expiry')),ccv:val('ccv')},
      holder:{name:val('name'),email:val('email'),cpfCnpj:val('cpf'),postalCode:val('cep'),addressNumber:val('address-number'),mobilePhone:val('phone'),phone:val('phone')}});
    if(A.user) A.user.savedCard=r.savedCard;
    if(r.savedCard) try{ localStorage.removeItem('cuidago_card'); }catch(e){}
    A.msg=r.message; render(); window.scrollTo({top:0,behavior:'smooth'});
  }catch(e){showCardError(prefix,e.message||'Não foi possível salvar o cartão. Confira os dados e tente de novo.',btn,originalText);}
};

function paymentCheckMessage(o, okMsg){
  const st=o.payment&&o.payment.asaasStatus;
  if(o.payment&&o.payment.status==='paid') return {msg:okMsg,state:'ok'};
  if(o.payment&&o.payment.status==='declined') return {msg:'❌ Conferi agora: cartão NEGADO. Não foi aprovado e o pedido não foi liberado. Tente outro cartão ou pague no Pix.',state:'err'};
  if(st==='AWAITING_RISK_ANALYSIS') return {msg:'⏳ Conferi agora: cartão em análise de risco no Asaas. Se aprovar, libera na hora; se negar, aparece NEGADO aqui.',state:'info'};
  if(o.payment&&o.payment.checkError) return {msg:'⚠️ Não consegui consultar o Asaas agora. Confira de novo em alguns segundos.',state:'err'};
  return {msg:'⏳ Conferi agora: ainda aguardando pagamento/confirmação no Asaas. Se o cartão for negado, vai aparecer NEGADO aqui — não fica só pendente.',state:'info'};
}
function payCheckHtml(o){
  const c=A.payCheck;
  if(!c||c.id!==o.id) return '';
  const cls=c.state==='ok'?'ok':c.state==='err'?'err':'cert-banner';
  return `<div id="pay-check-feedback" class="${cls}" role="status" aria-live="polite" style="margin:10px 0">${esc(c.msg)}${c.at?' <span class="small">('+hm(c.at)+')</span>':''}</div>`;
}
function payCheckButton(o){
  const loading=A.payCheck&&A.payCheck.id===o.id&&A.payCheck.state==='loading';
  return `<button class="btn btn-green" ${loading?'disabled':''} onclick="A.checkPayment('${o.id}')">${loading?'⏳ Conferindo no Asaas…':'Já paguei — conferir'}</button>`;
}
function orderPaymentNote(o){
  if (o.status==='awaiting_payment') return asaasStatusLabel(o) + (o.paymentExpiresAt ? ' · pague até '+hm(o.paymentExpiresAt) : '');
  if (o.status==='expired_unpaid') return '⚠️ Pedido expirou sem confirmação — se você pagou, abra e toque em “Já paguei — conferir”. ' + asaasStatusLabel(o);
  if (o.status==='no_caregiver') return '💳 Pago, sem cuidador — escolha estorno ou crédito. ' + asaasStatusLabel(o);
  if (o.status==='cancelled') return asaasStatusLabel(o) + (o.refundChoice==='credit' ? ' · crédito escolhido' : o.refundChoice==='refund' ? ' · estorno escolhido' : '');
  return asaasStatusLabel(o);
}
function viewFamilyOrders(){
  const all = (A.mine||[]).slice().sort((a,b)=>b.createdAt-a.createdAt);
  let h = `<h1>🧾 Meus pedidos</h1>${banner()}
  <p class="muted small">Todos os pedidos que você já fez, com o status do pagamento. Pedido aguardando confirmação, em análise ou expirado <b>não some</b>: fica aqui para você conferir e resolver.</p>`;
  if (!all.length) h += `<div class="empty">Você ainda não fez nenhum pedido.<br><button class="btn btn-red" onclick="A.goTab('order')">Pedir cuidador agora</button></div>`;
  const groups = [
    ['⏳ Aguardando pagamento / análise', all.filter(o=>o.status==='awaiting_payment')],
    ['⚠️ Para resolver (expirado ou sem cuidador)', all.filter(o=>['expired_unpaid','no_caregiver'].includes(o.status))],
    ['✅ Liberados e em andamento', all.filter(o=>['pending','accepted','arrived','in_progress'].includes(o.status))],
    ['✔️ Concluídos', all.filter(o=>o.status==='completed')],
    ['✖️ Cancelados', all.filter(o=>o.status==='cancelled')],
  ];
  groups.forEach(([title,list])=>{
    if (!list.length) return;
    h += `<h2>${title} (${list.length})</h2>`;
    list.forEach(o=>{ h += orderCard(o,true); });
  });
  return h;
}
function verifiedBadge(v){ return v ? ' <span class="pill green">✔ verificado</span>' : ''; }
function insuranceHtml(){
  const ins = (A.extras && A.extras.insurance) || (A.settings && A.settings.insurance);
  return ins && ins.enabled && ins.text ? `<div class="cert-banner ok">🛡️ ${esc(ins.text)}</div>` : '';
}
function familyExtrasHtml(){
  const x = A.extras; if (!x) return '';
  let h = insuranceHtml();
  const vouchers = (x.vouchers||[]).filter(v=>v.status==='available' && (!v.expiresAt || v.expiresAt>Date.now()));
  if (vouchers.length) h += `<div class="cert-banner ok">🎁 Você tem <b>${vouchers.length} voucher(s) de plantão grátis</b> — escolha no próximo pedido. Validade: ${vouchers.map(v=>dt(v.expiresAt)).join(', ')}.</div>`;
  if (x.loyalty && x.loyalty.enabled) h += `<p class="small muted">🎁 Fidelidade: ${x.loyaltyCount||0} plantão(ões) concluído(s). A cada ${x.loyalty.everyN||10}, você ganha 1 plantão grátis.</p>`;
  if ((x.favorites||[]).length) {
    h += `<h2>⭐ Meus cuidadores favoritos</h2>` + preferredExplanationHtml('') + x.favorites.map(c=>`<div class="card"><h3>${esc(c.name)}${verifiedBadge(c.verified)}</h3>
    <p class="small muted">${c.experienceYears!=null?c.experienceYears+' ano(s) de experiência · ':''}${c.online?'online agora':'offline agora'}</p>
    <button class="btn btn-green btn-sm" onclick="A.reorderFavorite('${c.id}')">Pedir de novo para ${esc((c.name||'').split(' ')[0])}</button>
    <button class="btn btn-ghost btn-sm" onclick="A.toggleFavorite('${c.id}',false)">Tirar dos favoritos</button></div>`).join('');
  }
  const past = (x.pastCaregivers||[]).filter(c=>!(x.favorites||[]).some(f=>f.id===c.id));
  if (past.length) h += `<h2>Quem já cuidou aqui</h2>` + past.map(c=>`<div class="card"><h3>${esc(c.name)}${verifiedBadge(c.verified)}</h3>
    <button class="btn btn-blue btn-sm" onclick="A.toggleFavorite('${c.id}',true)">⭐ Favoritar</button></div>`).join('');
  if ((x.recurrences||[]).some(r=>r.active)) {
    const days=['dom','seg','ter','qua','qui','sex','sáb'];
    h += `<h2>🔁 Plantões que se repetem</h2>` + x.recurrences.filter(r=>r.active).map(r=>`<div class="card">
      <b>${r.weekdays.map(d=>days[d]).join(', ')}</b> · ${r.duration}h ${r.shift==='night'?'noite':r.shift==='day'?'dia':''} · ${placeLabel(r.place)}
      <p class="small muted">Cada plantão aparece aqui para você pagar antes — só libera para o cuidador depois do pagamento.</p>
      <button class="btn btn-red btn-sm" onclick="A.cancelRecurrence('${r.id}')">Cancelar repetição</button></div>`).join('');
  }
  if ((x.sharedOrders||[]).length) {
    h += `<h2>👀 Plantões que acompanho</h2>` + x.sharedOrders.map(o=>orderCard(o,true)).join('');
  }
  h += `<div class="card"><h3>👀 Acompanhar plantão de um familiar</h3>
    <p class="small muted">Recebeu um código de outro filho/familiar? Digite aqui para ver localização, relatório e sinais vitais (sem cancelar nem pagar).</p>
    <div class="row"><input id="share-code" placeholder="ACOMP-XXXXXX" style="margin:0" value="${esc(A.pendingShareCode||'')}"><button class="btn btn-blue" style="width:auto;margin:0" onclick="A.claimShare()">Acompanhar</button></div></div>`;
  if (x.referral && x.referral.enabled) h += `<div class="card"><h3>🎉 Indique e ganhe</h3>
    <p class="small">Seu código: <b style="font-size:18px">${esc(x.referralCode||'')}</b><br>
    <span class="muted">Quem você indicar ganha desconto no primeiro plantão e, quando ela concluir, você ganha crédito no app.</span></p>
    <button class="btn btn-ghost btn-sm" onclick="A.copyText('${esc(x.referralCode||'')}')">Copiar código</button></div>`;
  h += supportHtml(x.supportTickets);
  return h;
}
function supportHtml(tickets){
  let h = `<div class="card"><h3>🆘 Suporte / problema no plantão</h3>
  <label>Assunto</label><input id="sup-subject" placeholder="Ex.: cuidador não chegou">
  <label>Explique o problema</label><textarea id="sup-text" placeholder="Conte o que aconteceu…"></textarea>
  <button class="btn btn-blue btn-sm" onclick="A.openSupport()">Abrir chamado para a Gestora</button>`;
  (tickets||[]).slice(0,5).forEach(t=>{
    h += `<div class="card"><b>${esc(t.subject)}</b> <span class="pill ${t.status==='closed'?'grey':'amber'}">${esc(t.status)}</span>
    ${(t.messages||[]).map(m=>`<p class="small"><b>${m.fromRole==='manager'?'Gestora':'Você'}:</b> ${esc(m.text)}</p>`).join('')}
    ${t.status!=='closed'?`<div class="row"><input id="sup-reply-${t.id}" placeholder="Responder…" style="margin:0"><button class="btn btn-ghost btn-sm" style="width:auto;margin:0" onclick="A.replySupport('${t.id}')">Enviar</button></div>`:''}</div>`;
  });
  return h + `</div>`;
}
A.copyText = async function(t){ try { await navigator.clipboard.writeText(t); A.msg='Copiado: '+t; } catch(e){ A.msg='Código: '+t; } render(); };
A.toggleFavorite = async function(id, fav){
  try { await api('POST','/family/favorites',{caregiverId:id, favorite:fav}); A.extras = await api('GET','/family/extras'); A.msg=fav?'Favoritado! No próximo pedido ele recebe primeiro. Se estiver em outro plantão, recusar ou não responder em 30 minutos, passa automaticamente para outros cuidadores.':'Tirado dos favoritos.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.reorderFavorite = function(id){
  A.orderForm.preferredCaregiverId = id;
  const x=A.extras||{};
  if (x.elderProfile && x.elderProfile.name) {
    A.orderFields['of-elder-name']=x.elderProfile.name;
    if (x.elderProfile.age) A.orderFields['of-elder-age']=String(x.elderProfile.age);
    if (x.elderProfile.notes) A.orderFields['of-elder-notes']=x.elderProfile.notes;
    if (x.elderProfile.level) A.orderForm.level=x.elderProfile.level;
  }
  const a=(x.savedAddresses||[])[0];
  if (a) { A.orderFields['of-street']=a.street; A.orderFields['of-number']=a.number; A.orderFields['of-neighborhood']=a.neighborhood; A.orderFields['of-city']=a.city; }
  A.goTab('order');
};
A.cancelRecurrence = async function(id){
  if (!confirm('Cancelar esta repetição? Plantões futuros ainda não pagos serão cancelados.')) return;
  try { await api('POST','/recurrences/'+id+'/cancel'); A.extras=await api('GET','/family/extras'); A.mine=await api('GET','/orders/mine'); A.msg='Repetição cancelada.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.claimShare = async function(){
  const code=(($('#share-code')||{}).value||'').trim(); if(!code){A.err='Digite o código.';render();return;}
  try { const r=await api('POST','/shares/claim',{code}); A.extras=await api('GET','/family/extras'); A.currentOrder=r.order; A.screen='order'; A.msg=r.note; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.openSupport = async function(orderId){
  const subject=(($('#sup-subject')||{}).value||'').trim(), text=(($('#sup-text')||{}).value||'').trim();
  if(!subject||!text){A.err='Escreva assunto e problema.';render();return;}
  try { await api('POST','/support',{subject,text,orderId:orderId||(A.currentOrder?A.currentOrder.id:undefined)});
    if (A.user.role==='family') A.extras=await api('GET','/family/extras');
    A.msg='Chamado aberto. A Gestora responde aqui no app.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.replySupport = async function(id){
  const text=(($('#sup-reply-'+id)||{}).value||'').trim(); if(!text) return;
  try { await api('POST','/support/'+id+'/reply',{text}); if(A.user.role==='family')A.extras=await api('GET','/family/extras'); render(); }
  catch(e){ A.err=e.message; render(); }
};
function viewFamilyHome(){
  const act = activeOrders();
  let h = `<h1>Olá, ${esc((A.user.name||'').split(' ')[0])} 👋</h1>${sosBannerHtml()}
  <div class="svc-grid">
    <button class="svc-tile svc-red btn-glow btn-glow-red" onclick="A.orderForm.service='caregiver';A.goTab('order')"><img class="svc-photo" src="svc-cuidador.jpg" alt="Cuidadora com idosa em casa"><span class="svc-name">Chame seu cuidador aqui</span><span class="svc-sub">Plantão 12h ou 24h, casa ou hospital</span></button>
    <button class="svc-tile svc-blue btn-glow btn-glow-blue" onclick="A.orderForm.service='cleaning';A.goTab('order')"><img class="svc-photo" src="svc-faxina.jpg" alt="Profissional fazendo faxina em casa"><span class="svc-name">Peça sua faxina aqui</span><span class="svc-sub">Preço na tela antes de pagar</span></button>
    <button class="svc-tile svc-cyan" onclick="A.goTab('ride')"><img class="svc-photo svc-photo-carro" src="svc-carro-moto.jpg?v=2" alt="Motoqueiro e carro na rua"><span class="svc-name">Peça carro ou moto aqui</span><span class="svc-sub">Transporte, entrega ou buscar o idoso</span></button>
    <button class="svc-tile svc-purple btn-glow btn-glow-purple" onclick="A.openStores()"><img class="svc-photo" src="svc-lojas.jpg" alt="Loja com sacola de entrega"><span class="svc-name">Farmácia, mercado e padaria</span><span class="svc-sub">Peça aqui e receba em casa — pediu, chegou</span></button>
    <button class="svc-tile svc-orange" onclick="A.openRentals()"><img class="svc-photo" src="svc-cama-v2.jpg" alt="Cama hospitalar, cadeira de rodas e cadeira de banho em casa"><span class="svc-name">Camas hospitalares e insumos</span><span class="svc-sub">Alugue cama, cadeira de rodas e de banho — entrega em casa</span></button>
  </div>
  ${banner()}${locationInviteHtml()}${pushBannerHtml()}${adsStrip()}`;
  const cred = A.wallet && A.wallet.creditBalance;
  if (cred > 0) h += `<div class="cert-banner ok">💰 Você tem <b>${BRL(cred)} de crédito no app</b> — ele abate automaticamente do próximo pagamento (plantão, entrega, lojinha, corrida ou gorjeta).</div>`;
  h += `<h2>Pedidos ativos</h2>`;
  if (!act.length) h += `<div class="empty">Nenhum pedido ativo no momento.<br>Toque em <b>Cuidador de idosos</b> acima para solicitar.</div>`;
  act.forEach(o => { h += orderCard(o, true); });
  const done = A.mine.filter(o=>o.status==='completed');
  if (done.length) { h += `<h2>Últimos concluídos</h2>`; done.slice(0,3).forEach(o => { h += orderCard(o, true); }); }
  h += nearbyHtml();
  h += familyExtrasHtml();
  return h;
}
function orderCard(o, clickable){
  const click = clickable ? `onclick="A.openOrder('${o.id}')"` : '';
  const style = clickable ? 'style="cursor:pointer"' : '';
  return `<div class="order-card" ${click} ${style}>
    <h3>${isCleaning(o) ? '🧹 Faxina · '+cleaningSizeLabel(o.cleaningSize) : placeLabel(o.place)+' '+(o.level? '· '+levelLabel(o.level):'')+' · '+o.duration+'h'} ${statusPill(o.status)}</h3>
    <div class="meta">${isCleaning(o) ? '🧹 '+(o.observation?esc(o.observation)+' · ':'') : '👵 '+esc(o.elder && o.elder.name || 'Idoso(a)')+' · '}${esc(o.address ? [o.address.street, o.address.number, o.address.neighborhood, o.address.city].filter(Boolean).join(', ') : '')}</div>
    <div class="meta">📅 ${o.date?esc(o.date.split('-').reverse().join('/')):dt(o.createdAt)} · ${esc(o.windowLabel||(o.duration+'h'))}${o.arrivalTime?' · chegada '+esc(o.arrivalTime.replace(':00','h')):''} · 💳 ${o.paymentMethod==='pix'?'Pix':'Cartão'}</div>
    <div class="price-big">${BRL(o.total)}</div>
    ${o.creditApplied>0?`<div class="meta">💰 Crédito no app − ${BRL(o.creditApplied)} = <b>${BRL(o.chargeAmount!=null?o.chargeAmount:o.total-o.creditApplied)} no Pix/cartão</b></div>`:''}
    <div class="meta">${esc(orderPaymentNote(o))}</div>
    ${o.preferredStatus==='waiting'&&o.status==='pending'?`<div class="meta">⭐ ${esc(o.preferredCaregiverName||'Favorito')} recebeu primeiro. Se estiver em outro plantão ou não responder em 30 min, passa para outros.</div>`:''}
    ${o.preferredStatus==='released'&&o.status==='pending'?`<div class="meta">⭐ Favorito não pôde — pedido já passou para outros cuidadores.</div>`:''}
    ${o.caregiverSexPreference==='female'&&o.status==='pending'&&o.sexPreferenceStatus==='waiting'?`<div class="meta">👩 Chamando primeiro cuidadoras mulheres…</div>`:''}
    ${o.caregiverSexPreference==='male'&&o.status==='pending'&&o.sexPreferenceStatus==='waiting'?`<div class="meta">👨 Chamando primeiro cuidadores homens…</div>`:''}
    ${o.sexPreferenceStatus==='released'&&o.status==='pending'?`<div class="meta">💙 Não havia ${o.caregiverSexPreference==='female'?'cuidadora mulher':'cuidador homem'} disponível — já encaminhamos também para ${o.caregiverSexPreference==='female'?'cuidadores homens':'cuidadoras mulheres'}.</div>`:''}
    ${(o.medicationReminders||[]).some(r=>['due','overdue'].includes(r.status))?`<div class="meta" style="color:var(--red-dark);font-weight:800">💊 Remédio aguardando confirmação</div>`:''}
    ${A.user && A.user.role==='caregiver' ? payMethodBanner(o.paymentMethod,'plantao') : ''}
    <div class="meta">Pedido feito em ${dt(o.createdAt)}</div>
  </div>`;
}
A.openOrder = async function(id){
  try { await refreshSavedCard(true); A.currentOrder = await api('GET','/orders/'+id); A.screen='order'; render(); }
  catch(e){ A.err = e.message; render(); }
};
A.openOrderAt = async function(id, anchor){
  await A.openOrder(id);
  if (anchor) setTimeout(()=>{ const el=document.getElementById(anchor); if(el) el.scrollIntoView({behavior:'smooth',block:'center'}); }, 80);
};
A.openChecklist = async function(){ A.tab='prime'; A.currentOrder=null; await A.setPrimeTab('checklist'); };
A.backToApp = function(){ A.screen='app'; A.currentOrder=null; A.currentChat=null; render(); };

function basePriceFor(place, level, dur, shift){
  if (!A.settings) return null;
  const key = dur===24 ? 'h24' : ((shift||A.orderForm.shift)==='night' ? 'night12' : 'day12');
  if (place==='hospital') return A.settings.hospital[key];
  const l = A.settings.home[level]; if (!l) return null;
  return l[key];
}
// Preco dinamico: so se a Gestora ativou em Financas. Espelha o servidor;
// o valor que vale e o do pedido criado (mostrado antes de pagar).
function easterSundayClient(year){
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25);
  const g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4;
  const l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
  return new Date(Date.UTC(year,month-1,day));
}
function holidayQuote(dateStr){
  const cfg=A.settings&&A.settings.holidayPricing;
  if(!cfg||!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr||''))) return null;
  const md=String(dateStr).slice(5), year=Number(String(dateStr).slice(0,4));
  const includes=list=>(Array.isArray(list)?list:[]).some(x=>String(x).trim()===dateStr||String(x).trim()===md);
  if(includes(cfg.specialDates)){
    const pct=Math.max(0,Number(cfg.specialPct!=null?cfg.specialPct:50)||0);
    return pct>0?{pct,label:'Natal/Ano Novo'}:null;
  }
  const holidays=new Set(['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'].map(x=>year+'-'+x));
  const easter=easterSundayClient(year);
  holidays.add(new Date(easter.getTime()-2*86400000).toISOString().slice(0,10));
  holidays.add(new Date(easter.getTime()+60*86400000).toISOString().slice(0,10));
  if((holidays.has(dateStr)||includes(cfg.extraHolidayDates))&&!includes(cfg.excludedHolidayDates)){
    const pct=Math.max(0,Number(cfg.holidayPct!=null?cfg.holidayPct:30)||0);
    return pct>0?{pct,label:'feriado'}:null;
  }
  return null;
}
// Bruno 2026-12-23: acrescimo so sobre as horas dentro da data
// especial/feriado, proporcional. Janela em minutos absolutos SP.
function spAbsMinutes(dateStr, hour){
  return Math.floor(Date.parse(dateStr+'T12:00:00Z')/86400000)*1440 + hour*60;
}
function holidayWindowQuote(startAbs, endAbs){
  const cfg=A.settings&&A.settings.holidayPricing;
  if(!cfg||!cfg.enabled||!(endAbs>startAbs)) return null;
  const total=endAbs-startAbs; let weighted=0; const byKey=new Map();
  let dayStart=Math.floor(startAbs/1440)*1440;
  for(let i=0;i<10 && dayStart<endAbs;i++,dayStart+=1440){
    const overlap=Math.min(endAbs,dayStart+1440)-Math.max(startAbs,dayStart);
    if(overlap<=0) continue;
    const dateStr=new Date(dayStart/1440*86400000+12*3600000).toISOString().slice(0,10);
    const h=holidayQuote(dateStr);
    if(h&&h.pct>0){
      weighted+=h.pct*overlap;
      const key=h.label+'|'+h.pct;
      const cur=byKey.get(key)||{label:h.label,pct:h.pct,minutes:0};
      cur.minutes+=overlap; byKey.set(key,cur);
    }
  }
  if(!byKey.size||weighted<=0) return null;
  return { pct: Math.round(weighted/total*10000)/10000,
    applied:[...byKey.values()].map(x=>({label:x.label,pct:x.pct,hours:Math.round(x.minutes/60*100)/100})) };
}
function orderWindowAbs(dateStr, dur, shift){
  const now=saoPauloNow();
  if(dur===24 && A.orderForm.h24Mode==='full_now'){
    const start=spAbsMinutes(now.date,0)+now.minutes;
    return {startAbs:start,endAbs:start+1440};
  }
  if(dur===24 && A.orderForm.h24Mode==='proportional'){
    const start=spAbsMinutes(now.date,0)+now.minutes;
    const end=spAbsMinutes(now.minutes<7*60?now.date:new Date(Date.parse(now.date+'T12:00:00Z')+86400000).toISOString().slice(0,10),7);
    return {startAbs:start,endAbs:end};
  }
  const startHour=dur===24?7:((shift||A.orderForm.shift)==='night'?19:7);
  const start=spAbsMinutes(dateStr,startHour);
  return {startAbs:start,endAbs:start+dur*60};
}
function dynamicQuote(dateStr, dur, shift){
  const win=orderWindowAbs(dateStr,dur,shift);
  const holiday=holidayWindowQuote(win.startAbs,win.endAbs);
  if(holiday) return holiday;
  const cfg = A.settings && A.settings.dynamicPricing;
  if (!cfg || !cfg.enabled || !dateStr) return { pct:0, applied:[] };
  const dow = new Date(dateStr + 'T12:00:00Z').getUTCDay();
  const applied = [];
  const add = (label,pct)=>{ pct=Number(pct||0); if(pct>0) applied.push({label,pct}); };
  if (dow===0||dow===6) add('fim de semana', cfg.weekendPct);
  if ((shift||A.orderForm.shift)==='night' || dur===24) add('noite/madrugada', cfg.nightPct);
  if (Number(A.settings.dynamicDemandWaiting||0) >= Math.max(1,Number(cfg.demandThreshold||3))) add('alta demanda', cfg.demandPct);
  const raw = applied.reduce((a,x)=>a+x.pct,0);
  return { pct: Math.min(raw, Math.max(0,Number(cfg.maxPct!=null?cfg.maxPct:30))), applied };
}
function priceFor(place, level, dur, shift, dateStr){
  const base = basePriceFor(place, level, dur, shift);
  if (base==null) return null;
  const q = dynamicQuote(dateStr || effectiveOrderDate(dur), dur, shift);
  return Math.round(base * (1 + q.pct/100) * 100) / 100;
}
// Faxina Natal/Ano Novo (Bruno 2026-12-24): +30% em 24/25/12 e 31/12 e 01/01.
function cleaningQuote(dateStr){
  const cfg=A.settings&&A.settings.holidayPricing;
  if(!cfg||!cfg.enabled) return {pct:0,applied:[]};
  const dates=Array.isArray(cfg.cleaningSpecialDates)?cfg.cleaningSpecialDates:['12-24','12-25','12-31','01-01'];
  const md=String(dateStr||'').slice(5);
  if(!dates.some(x=>String(x).trim()===dateStr||String(x).trim()===md)) return {pct:0,applied:[]};
  const pct=Math.max(0,Number(cfg.cleaningSpecialPct!=null?cfg.cleaningSpecialPct:30)||0);
  return pct>0?{pct,applied:[{label:'Natal/Ano Novo (faxina)',pct}]}:{pct:0,applied:[]};
}
// Data que o servidor cobra: 24h entrando agora/proporcional = hoje;
// 12h e 24h agendado = data escolhida (antes das 7h, o plantao vigente
// comecou ontem). Preco exibido tem que seguir a mesma data.
function effectiveOrderDate(dur){
  const now = saoPauloNow();
  if (dur===24 && A.orderForm.h24Mode && A.orderForm.h24Mode!=='scheduled') return now.date;
  const chosen = A.orderForm.date || A.orderFields['of-date'];
  if (chosen) return chosen;
  return now.minutes < 7*60
    ? new Date(Date.parse(now.date + 'T12:00:00Z') - 86400000).toISOString().slice(0,10)
    : now.date;
}
function priceFor(place, level, dur, shift, dateStr){
  const base = basePriceFor(place, level, dur, shift);
  if (base==null) return null;
  const q = dynamicQuote(dateStr || effectiveOrderDate(dur), dur, shift);
  return Math.round(base * (1 + q.pct/100) * 100) / 100;
}
// 24h tres modos (Bruno 2026-12-14): cheio entrando agora (pedir 07h-22h,
// sai mesmo horario amanha), proporcional ate 07h, agendado 07h->07h.
function fmtHoursTxt(minutes){
  const h = Math.round(minutes/60*10)/10;
  return h.toString().replace('.',',').replace(',0','') + 'h';
}
function h24Quote(place, level){
  const now = saoPauloNow();
  const minutes = Math.max(1, Math.round((now.minutes < 7*60 ? 7*60 - now.minutes : 1440 - (now.minutes - 7*60))));
  const base24 = basePriceFor(place, level, 24);
  const nowAbs = spAbsMinutes(now.date,0)+now.minutes;
  const qFullNow = holidayWindowQuote(nowAbs, nowAbs+1440);
  const fullNow = base24==null ? null : Math.round(base24*(1+(qFullNow?qFullNow.pct:0)/100)*100)/100;
  const schedDate = A.orderForm.date || A.orderFields['of-date'] || now.date;
  const qSched = holidayWindowQuote(spAbsMinutes(schedDate,7), spAbsMinutes(schedDate,7)+1440);
  const fullScheduled = base24==null ? null : Math.round(base24*(1+(qSched?qSched.pct:0)/100)*100)/100;
  const full = A.orderForm.h24Mode==='scheduled' ? fullScheduled : fullNow;
  const propEnd = spAbsMinutes(now.minutes<7*60?now.date:new Date(Date.parse(now.date+'T12:00:00Z')+86400000).toISOString().slice(0,10),7);
  const qProp = holidayWindowQuote(nowAbs, propEnd);
  const prop = base24==null ? null : Math.round(base24*minutes/1440*(1+(qProp?qProp.pct:0)/100)*100)/100;
  const hh = String(Math.floor(now.minutes/60)).padStart(2,'0'), mm = String(Math.floor(now.minutes%60)).padStart(2,'0');
  return { minutes, hoursTxt: fmtHoursTxt(minutes), full, fullNow, fullScheduled, prop, startTxt: hh+':'+mm, fullNowOk: now.minutes >= 7*60 && now.minutes <= 22*60 };
}
/* Trava de horário fixo (America/Sao_Paulo): diurno 07–19, noturno 19–07, 24h 07–07.
   Hoje, depois das 07:00, diurno e 24h de hoje travam (só noturno);
   depois das 19:00, tudo de hoje trava (só a partir de amanhã). */
function saoPauloNow(){
  try {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(new Date());
    const p={}; parts.forEach(x=>p[x.type]=x.value);
    return { date: p.year+'-'+p.month+'-'+p.day, minutes: (Number(p.hour)%24)*60 + Number(p.minute) + Number(p.second||0)/60 };
  } catch(e){ const d=new Date(); return { date: d.toISOString().slice(0,10), minutes: d.getHours()*60+d.getMinutes() }; }
}
function shiftAvailability(dateStr){
  // Plantao FIXO 12h/24h, valor CHEIO sempre. Pode pedir a qualquer hora
  // dentro do turno vigente (dia ate 19h, noite ate 07h, 24h ate 07h do
  // dia seguinte); so trava turno que JA TERMINOU.
  const now = saoPauloNow();
  const days = d => Math.floor(Date.parse(d + 'T12:00:00Z') / 86400000);
  const nowAbs = days(now.date) * 1440 + now.minutes;
  const win = (dur, shift) => {
    const startAbs = days(dateStr) * 1440 + (shift === 'night' ? 19 : 7) * 60;
    return { startAbs, endAbs: startAbs + dur * 60 };
  };
  const day = win(12, 'day'), night = win(12, 'night'), h24 = win(24, 'day');
  const av = {
    day: nowAbs < day.endAbs, night: nowAbs < night.endAbs, h24: nowAbs < h24.endAbs,
    today: now.date, minDate: now.minutes < 7 * 60
      ? new Date(Date.parse(now.date + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10)
      : now.date,
    nowAbs, windows: { day, night, h24 }, title: '', note: '',
    reasons: { day: '', night: '', h24: '' },
  };
  if (!av.day) av.reasons.day = 'já terminou';
  if (!av.night) av.reasons.night = 'já terminou';
  if (!av.h24) av.reasons.h24 = 'já terminou';
  const emAndamento = w => nowAbs >= w.startAbs && nowAbs < w.endAbs;
  if (dateStr === now.date && now.minutes >= 19 * 60) {
    av.note = '🌙 Plantão da NOITE em andamento (19h–7h): pode pedir agora — valor cheio, sai às 7h.';
  } else if (dateStr === now.date && now.minutes >= 7 * 60) {
    av.note = '☀️ Plantão do DIA em andamento (7h–19h): pode pedir agora — valor cheio, sai às 19h.';
  } else if (emAndamento(night) || emAndamento(h24)) {
    av.note = '🌙 Turno da noite em andamento: pode pedir agora — valor cheio, sai às 7h.';
  } else if (!av.day && !av.night && !av.h24) {
    av.note = '📅 Os plantões dessa data já terminaram — escolha outra data.';
  }
  return av;
}
const OF_IDS = ['of-date','of-hosp-name','of-hosp-sector','of-hosp-floor','of-hosp-bed','of-street','of-number','of-neighborhood','of-city','of-elder-name','of-elder-age','of-elder-notes','of-coupon','of-address-search','of-med-name','of-med-dose','of-med-time','of-med-instructions','of-cleaning-obs'];
function captureOrderFields(){
  OF_IDS.forEach(id=>{ const el=document.getElementById(id); if (el) A.orderFields[id]=el.value; });
  if (A.orderFields['of-date']) A.orderForm.date=A.orderFields['of-date'];
  const arrival=document.getElementById('of-arrival'); if(arrival) A.orderForm.arrival=arrival.value;
  const save=document.getElementById('of-save'); if(save) A.orderForm.saveAddress=save.checked;
  const recurrence=document.getElementById('of-recurrence'); if(recurrence) A.orderForm.recurrence=recurrence.checked;
  const preferred=document.getElementById('of-preferred'); if(preferred) A.orderForm.preferredCaregiverId=preferred.value;
  const voucher=document.getElementById('of-voucher'); if(voucher) A.orderForm.voucherId=voucher.value;
}
const ofVal = id => esc(A.orderFields[id] != null ? A.orderFields[id] : '');
function clearOrderError(){
  A.err='';
  const box=document.getElementById('of-err'); if(box) box.remove();
}
function orderError(msg){
  A.err = msg;
  let box = document.getElementById('of-err');
  if (!box) { box = document.createElement('div'); box.id='of-err'; box.className='err'; const h=document.querySelector('#app h1'); if (h) h.after(box); }
  if (box) { box.textContent = msg; box.scrollIntoView({behavior:'smooth', block:'center'}); }
}
function serviceToggleHtml(){
  const f=A.orderForm;
  return `<label>O que você precisa?</label><div class="seg seg-shift">
    <button type="button" class="${f.service!=='cleaning'?'on':''}" onclick="captureOrderFields();A.orderForm.service='caregiver';render()"><span>💙 Cuidador de idosos</span></button>
    <button type="button" class="${f.service==='cleaning'?'on':''}" onclick="captureOrderFields();A.orderForm.service='cleaning';render()"><span>🧹 Faxina</span></button>
  </div>`;
}
function viewCleaningForm(){
  const f=A.orderForm; const prices=cleaningPrices();
  const spNow=saoPauloNow(); const effDate=f.date||A.orderFields['of-date']||spNow.date;
  const cq=cleaningQuote(effDate);
  const basePrice=Number(prices[f.cleaningSize]||0);
  const price=Math.round(basePrice*(1+cq.pct/100)*100)/100;
  const sizes=[['small','🏠 Casa pequena','Até 2 quartos'],['medium','🏡 Casa média','3 quartos'],['large','🏘️ Casa grande','4 quartos ou mais']];
  let h=`<h1>Pedir faxina</h1>${banner()}${serviceToggleHtml()}`;
  h+=`<label>1️⃣ Tamanho da casa</label><div class="levels">`+sizes.map(([k,t,d])=>`<button type="button" class="level-card ${f.cleaningSize===k?'sel':''}" onclick="captureOrderFields();A.orderForm.cleaningSize='${k}';render()"><span class="level-main"><b>${t}</b><small>${d}</small></span><span class="price">${BRL(Math.round(prices[k]*(1+cq.pct/100)*100)/100)}</span></button>`).join('')+`</div>`;
  h+=`<label>2️⃣ Data da faxina</label><input type="date" id="of-date" required min="${spNow.date}" value="${effDate}" onchange="captureOrderFields();A.orderForm.date=this.value;render()">
  <label>Horário de chegada</label><select id="of-cleaning-arrival" onchange="captureOrderFields();A.orderForm.cleaningArrival=this.value;render()">
  ${[6,7,8,9,10,11,12,13,14,15,16,17,18].map(hr=>{const v=String(hr).padStart(2,'0')+':00';return `<option value="${v}" ${f.cleaningArrival===v?'selected':''}>${hr}h</option>`;}).join('')}</select>`;
  h+=`<h2>3️⃣ Endereço da faxina</h2>
  <label>Digite seu endereço</label>
  <input id="of-address-search" placeholder="Ex.: Avenida João César de Oliveira" value="${ofVal('of-address-search')}" oninput="A.addressSearchInput(this.value)" autocomplete="off">
  <div id="addr-results"></div>
  <div class="row"><div><label>Número</label><input id="of-number" oninput="A.addressTyped()" required placeholder="123" value="${ofVal('of-number')}"></div><div><label>Bairro</label><input id="of-neighborhood" oninput="A.addressTyped()" required placeholder="Ex.: Eldorado" value="${ofVal('of-neighborhood')}"></div><div><label>Cidade</label><input id="of-city" oninput="A.addressTyped()" required placeholder="Ex.: Betim" value="${ofVal('of-city')}" list="cuidago-cidades"></div></div>
  <div id="address-note" class="shift-info" style="${A.addressConfirmed?'':'display:none'}">${esc(A.addressNote||'')}</div>
  <button class="btn btn-ghost btn-block-sm" onclick="A.useMyLocation()">📍 Estou no local — usar minha localização</button>`;
  h+=`<label>4️⃣ Observação para o(a) faxineiro(a) (opcional)</label>
  <textarea id="of-cleaning-obs" placeholder="Ex.: tem cachorro, trazer produtos, focar na cozinha e banheiros…">${ofVal('of-cleaning-obs')}</textarea>
  <h2>Pagamento</h2>
  <div class="seg"><button class="${f.paymentMethod==='pix'?'on':''}" onclick="A.setPay('pix')">Pix</button><button class="${f.paymentMethod==='card'?'on':''}" onclick="A.setPay('card')">Cartão</button></div>
  <div class="shift-info">💳 <b>Primeiro você paga, depois o chamado libera</b> para os faxineiros. Se não conseguir faxineiro, você escolhe: <b>estorno</b> ou <b>crédito no app</b>.${A.wallet&&A.wallet.creditBalance>0?` Seu crédito de <b>${BRL(A.wallet.creditBalance)}</b> abate automaticamente.`:''}</div>
  ${cq.pct>0?`<div class="shift-info">🎄 <b>Natal (+${cq.pct}%):</b> faxina em 24 e 25 de dezembro sai por <b>${BRL(price)}</b> (tabela ${BRL(basePrice)} + ${cq.pct}%). Esse é o preço final, confirmado antes de você pagar.</div>`:''}
  ${price?creditSummaryHtml(price):''}
  <div class="order-summary"><span>🧹 ${cleaningSizeLabel(f.cleaningSize)} · ${esc(effDate.split('-').reverse().join('/'))} · chegada ${esc((f.cleaningArrival||'08:00').replace(':00','h'))}</span><b>${BRL(creditBreakdown(price).charge)}</b></div>
  <button class="btn btn-red" id="of-submit" ${A.submittingOrder?'disabled':''} onclick="A.submitOrder()">${A.submittingOrder?'⏳ Enviando pedido… não toque de novo':'Pagar e pedir faxina · '+BRL(creditBreakdown(price).charge)}</button>`;
  return h;
}
function viewOrderForm(){
  const f = A.orderForm;
  if (f.service==='cleaning') return viewCleaningForm();
  const spNow = saoPauloNow();
  const defaultDate = spNow.minutes < 7*60
    ? new Date(Date.parse(spNow.date + 'T12:00:00Z') - 86400000).toISOString().slice(0,10)
    : spNow.date;
  const effDate = f.date || A.orderFields['of-date'] || defaultDate;
  const av = shiftAvailability(effDate);
  if (f.duration===12 && f.shift==='day' && !av.day && av.night) f.shift='night';
  if (f.duration===12 && f.shift==='night' && !av.night && av.day) f.shift='day';
  const q24 = f.duration===24 ? h24Quote(f.place, f.level) : null;
  if (q24 && f.h24Mode==='full_now' && !q24.fullNowOk) f.h24Mode='proportional';
  const price = f.duration===24
    ? (f.h24Mode==='proportional' ? q24.prop : q24.full)
    : (f.place==='hospital' ? priceFor('hospital', null, f.duration)
      : (f.level ? priceFor('home', f.level, f.duration) : null));
  const shiftLabel = f.duration===24
    ? (f.h24Mode==='proportional' ? '24h proporcional · agora ('+q24.startTxt+') até 07h · '+q24.hoursTxt : f.h24Mode==='full_now' ? '24h cheias · agora ('+q24.startTxt+') até '+q24.startTxt+' de amanhã' : '24h agendado · 07h–07h')
    : (f.shift==='night' ? 'Noite · 19h–07h' : 'Dia · 07h–19h');
  let h = `<h1>Pedir cuidador</h1>${banner()}${serviceToggleHtml()}`;
  // 2) Local
  h += `<label>1️⃣ Onde vai ser o cuidado?</label><div class="seg" role="tablist">
    <button class="${f.place==='home'?'on':''}" onclick="A.setPlace('home')">🏠 Em casa</button>
    <button class="${f.place==='hospital'?'on':''}" onclick="A.setPlace('hospital')">🏥 Hospital</button>
  </div>`;
  // 1) Data (+ faixa discreta da trava, uma linha só)
  h += `<label>2️⃣ Data e turno do plantão</label>
  <input type="date" id="of-date" required min="${av.minDate}" value="${effDate}" onchange="captureOrderFields();A.orderForm.date=this.value;render()">
  ${av.note ? `<div class="shift-lock-bar" role="status">${esc(av.note)}</div>` : ''}`;
  // 4) Duracao / turno (travados discretos)
  h += `<label>Duração do plantão</label><div class="seg seg-shift">
    <button class="${f.duration===12?'on':''}" onclick="A.setDuration(12)"><span>12 horas</span></button>
    <button class="${f.duration===24?'on':''}" onclick="A.setDuration(24)"><span>24 horas</span></button>
  </div>`;
  if (f.duration===24) h += `<label>Como você quer o plantão de 24h? Escolha um:</label><div class="levels">
    <button type="button" class="level-card ${f.h24Mode==='full_now'?'sel':''}" ${q24.fullNowOk?'':'disabled style="opacity:.55"'} onclick="A.setH24Mode('full_now')"><span class="level-main"><b>🕐 Entrar agora — 24h cheias${q24.fullNowOk?'':' 🔒'}</b><small>${q24.fullNowOk?`Começa agora (${q24.startTxt}) e fica <b>24h inteiras</b>, saindo amanhã às <b>${q24.startTxt}</b>. Valor cheio de 24h.`:'Só pode pedir <b>até às 22h</b>, para ninguém sair de madrugada. Agora escolha o proporcional ou o agendado abaixo.'}</small></span><span class="price">${q24.fullNow!=null?BRL(q24.fullNow):'—'}</span></button>
    <button type="button" class="level-card ${f.h24Mode==='proportional'?'sel':''}" onclick="A.setH24Mode('proportional')"><span class="level-main"><b>⚡ Entrar agora — proporcional até 7h</b><small>Começa agora (${q24.startTxt}) e fica até às 7h da manhã: <b>${q24.hoursTxt}</b>. Você paga só essas horas.</small></span><span class="price">${q24.prop!=null?BRL(q24.prop):'—'}</span></button>
    <button type="button" class="level-card ${f.h24Mode==='scheduled'?'sel':''}" onclick="A.setH24Mode('scheduled')"><span class="level-main"><b>📅 Agendar 24h inteiras às 7h</b><small>Começa às 7h da manhã da data escolhida acima e fica 24h inteiras, até 7h do dia seguinte, com um cuidador só.</small></span><span class="price">${q24.fullScheduled!=null?BRL(q24.fullScheduled):'—'}</span></button>
  </div>`;
  if (f.duration===12) h += `<label>Turno</label><div class="seg seg-shift">
    <button class="${f.shift==='day'?'on':''}" ${av.day?'':'disabled'} onclick="A.setShift('day')"><span>☀️ Dia · 07h–19h${av.day?'':' 🔒'}</span>${av.reasons.day?`<small class="lock-reason">${esc(av.reasons.day)}</small>`:''}</button>
    <button class="${f.shift==='night'?'on':''}" ${av.night?'':'disabled'} onclick="A.setShift('night')"><span>🌙 Noite · 19h–07h${av.night?'':' 🔒'}</span>${av.reasons.night?`<small class="lock-reason">${esc(av.reasons.night)}</small>`:''}</button></div>`;
  // 4b) Chegada dentro do turno fixo + explicacao curta (seguranca)
  if (f.duration===24) {
    h += f.h24Mode==='full_now'
      ? `<div class="shift-info">🕐 <b>24h cheias: entra agora (${q24.startTxt}) e sai amanhã às ${q24.startTxt} — 24h inteiras.</b> Valor cheio${q24.fullNow!=null?' de <b>'+BRL(q24.fullNow)+'</b>':''}, confirmado antes de pagar. Só dá para pedir até às 22h, para ninguém sair de madrugada.</div>`
      : f.h24Mode==='proportional'
      ? `<div class="shift-info">🕐 <b>Proporcional: entra agora (${q24.startTxt}) e sai às 7h da manhã — ${q24.hoursTxt} de plantão.</b> Valor proporcional ao preço de 24h${q24.fullNow!=null?' ('+BRL(q24.fullNow)+')':''}: <b>${q24.prop!=null?BRL(q24.prop):'escolha o nível'}</b>, confirmado antes de pagar. Saída fixa às 7h, por segurança.</div>`
      : `<div class="shift-info">🕐 <b>Agendado: 24h inteiras, das 7h da data escolhida até 7h do dia seguinte</b>, um cuidador só, pelo valor cheio de 24h${q24.fullScheduled!=null?' (<b>'+BRL(q24.fullScheduled)+'</b>)':''}. Se a data for hoje e já passou das 7h, escolha amanhã — ou entre agora nas opções acima.</div>`;
  } else {
    const startH = (f.duration===12 && f.shift==='night') ? 19 : 7;
    const endH = (f.duration===12 && f.shift==='night') ? '07h' : (f.duration===24 ? '07h do dia seguinte' : '19h');
    const winSel = f.duration===24 ? av.windows.h24 : (f.shift==='night' ? av.windows.night : av.windows.day);
    const arrivalOpts = [''];
    for (let t = winSel.startAbs; t <= winSel.endAbs - 60; t += 60) {
      if (t < av.nowAbs) continue; // horario que ja passou nao aparece
      arrivalOpts.push(String(Math.floor((t % 1440) / 60)).padStart(2,'0') + ':00');
    }
    if (!arrivalOpts.includes(f.arrival||'')) f.arrival='';
    const chegadaTxt = f.arrival ? f.arrival.replace(':00','h') : (startH+'h');
    h += `<label>Horário de chegada da cuidadora</label>
    <select id="of-arrival" onchange="captureOrderFields();A.orderForm.arrival=this.value;render()">
      ${arrivalOpts.map(o=>`<option value="${o}" ${((f.arrival||'')===o)?'selected':''}>${o?o.replace(':00','h'):(av.nowAbs>=winSel.startAbs?'O quanto antes (agora)':'No início do plantão ('+startH+'h)')}</option>`).join('')}
    </select>
    <div class="shift-info">🕐 <b>${f.duration===24?'Plantão de 24h: 7h às 7h do dia seguinte.':(f.shift==='night'?'Plantão da NOITE: 19h às 7h.':'Plantão do DIA: 7h às 19h.')} Chegou depois? Sai às ${f.duration===24?'7h da manhã seguinte':endH} do mesmo jeito.</b>${f.arrival?` Chegando às <b>${chegadaTxt}</b>, ela fica até às <b>${endH}</b> — não estica depois.`:''} Valor cheio do plantão, mesmo chegando depois — sem desconto proporcional. Plantão fixo por segurança: ninguém sai de madrugada fora do horário.</div>`;
  }
  // 3) Nivel (casa) ou hospital
  if (f.place==='home') {
    const levels = [['independente','Independente','Se vira sozinho(a); companhia e ajuda leve.'],['semi','Semi-dependente','Ajuda para banho, vestir, andar ou comer.'],['dependente','Dependente','Ajuda total e cuidados constantes.']];
    h += `<label>3️⃣ Como está o(a) idoso(a)?</label><div class="levels">` + levels.map(([k,t,d])=>{
      const p = priceFor('home', k, f.duration);
      return `<button type="button" class="level-card ${f.level===k?'sel':''}" onclick="A.setLevel('${k}')"><span class="level-main"><b>${t}</b><small>${d}</small></span><span class="price">${p!=null?BRL(p):'—'}</span></button>`;
    }).join('') + `</div>`;
  } else {
    h += `<label>3️⃣ Digite o nome do hospital/UPA ou o endereço</label><input id="of-hosp-name" required placeholder="Ex.: UPA JK" value="${ofVal('of-hosp-name')}" oninput="A.hospitalInput(this.value)" autocomplete="off"><p class="small muted">As opções aparecem enquanto você digita. <b>Toque na certa e pronto.</b></p>
    <div id="hosp-results"></div>
    <div id="address-note" class="shift-info" style="${A.addressConfirmed?'':'display:none'}">${esc(A.addressNote||'')}</div>
    <div class="row"><div><label>Setor / ala</label><input id="of-hosp-sector" placeholder="Ex.: Clínica médica" value="${ofVal('of-hosp-sector')}"></div><div><label>Andar</label><input id="of-hosp-floor" placeholder="Ex.: 3º andar" value="${ofVal('of-hosp-floor')}"></div></div>
    <label>Leito / quarto</label><input id="of-hosp-bed" placeholder="Ex.: Leito 12, quarto 305" value="${ofVal('of-hosp-bed')}">`;
  }
  // 2) Endereco logo abaixo do nome do local
  if (A.extras && A.extras.elderProfile && A.extras.elderProfile.name) h += `<button type="button" class="btn btn-ghost btn-sm" onclick="A.useElderProfile()">👵 Usar ficha salva de ${esc(A.extras.elderProfile.name)}</button>`;
  h += nearbyHtml();
  if (f.place==='home') h += `<h2>4️⃣ Endereço onde o(a) cuidador(a) deve ir</h2>
  <label>Digite seu endereço</label>
  <input id="of-address-search" placeholder="Ex.: Avenida João César de Oliveira" value="${ofVal('of-address-search')}" oninput="A.addressSearchInput(this.value)" autocomplete="off">
  <div id="addr-results"></div>
  <div class="row"><div><label>Número</label><input id="of-number" oninput="A.addressTyped()" required placeholder="123" value="${ofVal('of-number')}"></div><div><label>Bairro</label><input id="of-neighborhood" oninput="A.addressTyped()" required placeholder="Ex.: Eldorado" value="${ofVal('of-neighborhood')}"></div><div><label>Cidade</label><input id="of-city" oninput="A.addressTyped()" required placeholder="Ex.: Betim" value="${ofVal('of-city')}" list="cuidago-cidades"></div></div>
  <div id="address-note" class="shift-info" style="${A.addressConfirmed?'':'display:none'}">${esc(A.addressNote||'')}</div>
  <button class="btn btn-ghost btn-block-sm" onclick="A.useMyLocation()">📍 Estou no local — usar minha localização</button>
  <div id="gps-note" class="small muted">${A.lastGps ? '✅ GPS do local capturado. Confira o endereço digitado acima.' : ''}</div>`;
  h += `<h2>Quem vai receber o cuidado</h2>
  <label>Nome do(a) idoso(a)</label><input id="of-elder-name" required placeholder="Ex.: Dona Maria" value="${ofVal('of-elder-name')}">
  <div class="row"><div><label>Idade (opcional)</label><input id="of-elder-age" type="number" min="0" max="120" placeholder="78" value="${ofVal('of-elder-age')}"></div></div>
  <label>Observações (opcional)</label><textarea id="of-elder-notes" placeholder="Ex.: usa fralda, toma remédio às 8h…">${ofVal('of-elder-notes')}</textarea>
  <h2>👩👨 Quem você prefere para cuidar?</h2>
  <div class="seg seg-shift">
    <button type="button" class="${f.caregiverSexPreference==='female'?'on':''}" onclick="A.setSexPreference('female')"><span>👩 Mulher</span></button>
    <button type="button" class="${f.caregiverSexPreference==='male'?'on':''}" onclick="A.setSexPreference('male')"><span>👨 Homem</span></button>
    <button type="button" class="${f.caregiverSexPreference==='any'?'on':''}" onclick="A.setSexPreference('any')"><span>💙 Tanto faz</span></button>
  </div>
  ${f.caregiverSexPreference==='female' ? '<div class="shift-info">👩 Chamamos <b>primeiro só cuidadoras mulheres</b>. Se não houver mulher disponível no momento, avisamos você aqui e no celular e encaminhamos também para cuidadores homens, para você não ficar sem cuidado — sem novo pedido e sem pagar de novo.</div>'
    : f.caregiverSexPreference==='male' ? '<div class="shift-info">👨 Chamamos <b>primeiro só cuidadores homens</b>. Se não houver homem disponível no momento, avisamos você aqui e no celular e encaminhamos também para cuidadoras mulheres, para você não ficar sem cuidado — sem novo pedido e sem pagar de novo.</div>'
    : '<div class="shift-info">💙 Chamamos <b>mulheres e homens</b> ao mesmo tempo. Quem aceitar primeiro confirma o plantão.</div>'}
  <h2>Pagamento</h2>
  <div class="seg">
    <button class="${f.paymentMethod==='pix'?'on':''}" onclick="A.setPay('pix')">Pix</button>
    <button class="${f.paymentMethod==='card'?'on':''}" onclick="A.setPay('card')">Cartão</button>
  </div>
  <div class="shift-info">💳 <b>Primeiro você paga, depois o chamado libera.</b> Pagando Pix ou cartão, o pedido é enviado aos cuidadores na hora da confirmação. Se não conseguir cuidador, você escolhe: <b>estorno do valor</b> ou <b>crédito no app</b> para o próximo plantão.${A.wallet && A.wallet.creditBalance>0 ? ` Seu crédito salvo de <b>${BRL(A.wallet.creditBalance)}</b> abate automaticamente${price!=null ? ': <b>'+BRL(price)+' − '+BRL(Math.min(price,A.wallet.creditBalance))+' = '+BRL(Math.max(0,price-A.wallet.creditBalance))+'</b> no Pix/cartão' : ''}. Fique tranquilo, já entra descontado.` : ''}</div>
  <h2>Desconto, voucher e favorito</h2>
  <label>Cupom ou código de indicação (se tiver)</label><input id="of-coupon" placeholder="Ex.: BEMVINDO ou CUIDA-XXXXXX" value="${esc(A.orderFields['of-coupon']||'')}" oninput="A.orderFields['of-coupon']=this.value">
  ${((A.extras&&A.extras.vouchers)||[]).filter(v=>v.status==='available'&&(!v.expiresAt||v.expiresAt>Date.now())).length ? `<label>🎁 Usar voucher de plantão grátis</label>
  <select id="of-voucher" onchange="A.orderForm.voucherId=this.value;render()"><option value="">Não usar voucher</option>
  ${A.extras.vouchers.filter(v=>v.status==='available'&&(!v.expiresAt||v.expiresAt>Date.now())).map(v=>`<option value="${v.id}" ${f.voucherId===v.id?'selected':''}>Plantão grátis — vale até ${dt(v.expiresAt)}</option>`).join('')}</select>
  ${f.voucherId?'<div class="shift-info">🎁 Com o voucher você paga <b>R$ 0</b> neste plantão. O cuidador recebe normalmente, por conta da Prepara Téc.</div>':''}` : ''}
  ${((A.extras&&A.extras.favorites)||[]).length ? `<label>⭐ Pedir direto para meu favorito (ele recebe primeiro)</label>
  <select id="of-preferred" onchange="captureOrderFields();A.orderForm.preferredCaregiverId=this.value;render()"><option value="">Qualquer cuidador disponível</option>
  ${A.extras.favorites.map(c=>`<option value="${c.id}" ${f.preferredCaregiverId===c.id?'selected':''}>${esc(c.name)}${c.verified?' ✔ verificado':''}</option>`).join('')}</select>
  ${f.preferredCaregiverId ? preferredExplanationHtml(((A.extras.favorites||[]).find(c=>c.id===f.preferredCaregiverId)||{}).name) : '<p class="small muted">Escolha um favorito para ele receber primeiro. Se estiver em outro plantão, recusar ou não responder em 30 minutos, passa automaticamente para outros cuidadores.</p>'}` : `<div class="shift-info">⭐ Depois que um cuidador trabalhar para você, toque em <b>Favoritar</b> no plantão. No próximo pedido, ele recebe primeiro; se estiver em outro plantão, recusar ou não responder em 30 minutos, passa automaticamente para outros.</div>`}
  <h2>💊 Lembrete de remédio (opcional)</h2>
  <div class="shift-info">Só preencha se quiser. No horário escolhido, o cuidador recebe o aviso e marca como dado depois de administrar. <b>Deixar em branco não atrapalha o pedido.</b></div>
  <label>Medicamento (opcional)</label><input id="of-med-name" placeholder="Ex.: Losartana" value="${ofVal('of-med-name')}">
  <div class="row"><div><label>Dose (opcional)</label><input id="of-med-dose" placeholder="Ex.: 1 comprimido" value="${ofVal('of-med-dose')}"></div>
  <div><label>Horário do remédio</label><input id="of-med-time" type="time" value="${ofVal('of-med-time')}"></div></div>
  <label>Instruções (opcional)</label><input id="of-med-instructions" placeholder="Ex.: depois do café" value="${ofVal('of-med-instructions')}">
  <p class="small muted">Confira nome, dose e horário com a receita. Você também pode adicionar ou cancelar lembretes depois, na tela do plantão.</p>
  ${!(f.duration===24 && f.h24Mode!=='scheduled') ? `<label style="display:block;margin:10px 0"><input type="checkbox" id="of-recurrence" ${f.recurrence?'checked':''} style="width:auto;margin-right:8px" onchange="captureOrderFields();A.orderForm.recurrence=this.checked;render()">🔁 Repetir toda semana neste horário</label>
  ${f.recurrence ? `<label>Quais dias?</label><div class="row" style="flex-wrap:wrap">${['dom','seg','ter','qua','qui','sex','sáb'].map((d,i)=>`<button type="button" class="btn ${f.weekdays.includes(i)?'btn-blue':'btn-ghost'} btn-sm" style="width:auto" onclick="A.toggleWeekday(${i})">${d}</button>`).join('')}</div>
  <p class="small muted">Cada plantão da repetição aparece para você pagar antes — só libera para o cuidador depois do pagamento. Dá para cancelar a repetição quando quiser.</p>` : ''}` : '<p class="small muted">Entrar agora (24h cheias ou proporcional) não repete toda semana. Para repetir, escolha o 24h agendado às 7h.</p>'}
  ${insuranceHtml()}
  ${(()=>{ const q=dynamicQuote(f.duration===24&&f.h24Mode!=='scheduled'?saoPauloNow().date:effDate, f.duration, f.shift); let base=f.place==='hospital'?basePriceFor('hospital',null,f.duration):(f.level?basePriceFor('home',f.level,f.duration):null); if(f.duration===24&&f.h24Mode==='proportional'&&base!=null) base=Math.round(base*q24.minutes/1440*100)/100;
    return q.pct>0 && base!=null ? `<div class="shift-info">${q.applied.some(x=>/feriado|Natal/.test(x.label))?'🎉':'📈'} <b>${esc(q.applied.map(x=>x.label+(x.hours?' — '+String(x.hours).replace('.',',')+'h do plantão dentro da data (+'+x.pct+'% só nessas horas)':' (+'+x.pct+'%)')).join(', '))}:</b> o plantão sai por <b>${BRL(price)}</b> (tabela ${BRL(base)} + acréscimo proporcional às horas). Esse é o preço final, confirmado antes de você pagar.</div>` : ''; })()}
  ${price!=null&&!f.voucherId?creditSummaryHtml(price):''}
  <div class="order-summary"><span>${esc(shiftLabel)}${f.arrival?' · chegada '+esc(f.arrival.replace(':00','h')):''}${f.place==='home' && f.level ? ' · ' + esc(levelLabel(f.level)) : f.place==='hospital' ? ' · Hospital' : ''}</span><b>${price!=null?BRL(f.voucherId?0:creditBreakdown(price).charge):'Escolha o nível'}</b></div>
  <button class="btn btn-red" id="of-submit" ${A.submittingOrder?'disabled':''} onclick="A.submitOrder()">${A.submittingOrder?'⏳ Enviando pedido… não toque de novo':(f.voucherId?'Usar voucher e pedir cuidador · R$ 0,00':f.recurrence?'Criar repetição e pedir cuidador':'Pagar e pedir cuidador'+(price!=null?' · '+BRL(creditBreakdown(price).charge):''))}</button>`;
  return h;
}
A.useSavedAddress = function(i){ captureOrderFields(); const a=((A.extras||{}).savedAddresses||[])[i]; if(!a)return;
  A.orderFields['of-street']=a.street; A.orderFields['of-number']=a.number; A.orderFields['of-neighborhood']=a.neighborhood; A.orderFields['of-city']=a.city; A.confirmedGeo=null; A.addressConfirmed=A.addressSnapshot(); A.addressNote='✅ Local confirmado: '+[a.street,a.number,a.neighborhood,a.city].filter(Boolean).join(', ')+'. É para esse endereço que o(a) cuidador(a) vai.'; render(); };
A.useElderProfile = function(){ captureOrderFields(); const e=(A.extras||{}).elderProfile||{};
  if(e.name)A.orderFields['of-elder-name']=e.name; if(e.age)A.orderFields['of-elder-age']=String(e.age);
  if(e.notes)A.orderFields['of-elder-notes']=e.notes; if(e.level)A.orderForm.level=e.level; render(); };
A.toggleWeekday = function(d){ captureOrderFields(); const w=A.orderForm.weekdays;
  A.orderForm.weekdays = w.includes(d) ? w.filter(x=>x!==d) : [...w,d].sort(); render(); };
A.setPlace = function(p){ captureOrderFields(); ['of-street','of-number','of-neighborhood','of-city','of-address-search','of-hosp-name'].forEach(id=>{A.orderFields[id]='';}); A.orderForm.place=p; A.addressConfirmed=''; A.addressNote=''; A.confirmedGeo=null; A.hospitalResults=[]; A.addrSuggestions=[]; A.hospitalNote=''; A.hospitalGeo=null; render(); };
A.setDuration = function(d){ captureOrderFields(); A.orderForm.duration=d; A.orderForm.arrival=''; if(d===24 && !A.orderForm.h24Mode) A.orderForm.h24Mode='proportional'; render(); };
A.setH24Mode = function(m){ captureOrderFields(); A.orderForm.h24Mode=m; A.orderForm.arrival=''; if(m!=='scheduled') A.orderForm.recurrence=false; render(); };
A.setShift = function(sh){ captureOrderFields(); A.orderForm.shift=sh; A.orderForm.arrival=''; render(); };
A.setLevel = function(l){ captureOrderFields(); A.orderForm.level=l; render(); };
A.setPay = function(m){ captureOrderFields(); A.orderForm.paymentMethod=m; render(); };
A.setSexPreference = function(v){ captureOrderFields(); A.orderForm.caregiverSexPreference=v; render(); };
A.useMyLocation = function(){
  captureOrderFields();
  if (!confirm('Você está AGORA no local onde o cuidado vai acontecer?\n\nSe não estiver (ex.: você em casa e o cuidado no hospital), toque em Cancelar e use o endereço digitado.')) return;
  if (!navigator.geolocation) { orderError('Seu aparelho não suporta GPS. Digite o endereço manualmente.'); return; }
  navigator.geolocation.getCurrentPosition(pos=>{
    A.lastGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    A.msg='Localização capturada. Confira e complete o endereço digitado.';
    render();
  }, ()=>{ orderError('Não foi possível obter sua localização. Digite o endereço manualmente.'); }, {enableHighAccuracy:true, timeout:10000});
};
A.addressSnapshot = function(){
  const v=id=>String(A.orderFields[id]||'').trim().toLowerCase();
  return [A.orderForm.place,v('of-hosp-name'),v('of-street'),v('of-number'),v('of-neighborhood'),v('of-city')].join('|');
};
A.addressComplete = function(){
  const v=id=>String(A.orderFields[id]||'').trim();
  if (A.orderForm.place==='hospital') return !!(v('of-hosp-name') && v('of-street') && v('of-city'));
  return !!(v('of-street') && v('of-number') && v('of-neighborhood') && v('of-city'));
};
A.autoConfirmManual = function(){
  // Sem botao de prosseguir (Bruno 2026-12-15): endereco completo digitado
  // vale como confirmado; o ponto no mapa e buscado em segundo plano.
  if (!A.addressComplete()) { A.addressConfirmed=''; return; }
  const snap = A.addressSnapshot();
  if (A.addressConfirmed === snap) return;
  A.addressConfirmed = snap; A.confirmedGeo = A.orderForm.place==='hospital' ? A.hospitalGeo : null;
  const v=id=>String(A.orderFields[id]||'').trim();
  A.addressNote = '✅ Local confirmado: '+(A.orderForm.place==='hospital'?v('of-hosp-name')+' — ':'')+[v('of-street'),v('of-number'),v('of-neighborhood'),v('of-city')].filter(Boolean).join(', ')+'. É para esse endereço que o(a) cuidador(a) vai.';
  const note=document.getElementById('address-note');
  if(note){ note.style.display=''; note.textContent=A.addressNote; }
  clearTimeout(A._geoTimer);
  A._geoTimer = setTimeout(async ()=>{
    try { const r=await api('GET','/geocode?q='+encodeURIComponent([v('of-street'),v('of-number'),v('of-neighborhood'),v('of-city')].filter(Boolean).join(', ')));
      if (r && r.lat!=null && A.addressConfirmed===snap) A.confirmedGeo={lat:r.lat,lng:r.lng}; } catch(e){}
  }, 800);
};
A.addressTyped = function(){
  captureOrderFields(); clearOrderError();
  if (A.addressConfirmed && A.addressConfirmed !== A.addressSnapshot()) { A.confirmedGeo=null; }
  A.autoConfirmManual();
  if (!A.addressConfirmed) { const note=document.getElementById('address-note'); if(note) note.style.display='none'; }
};
A.suggestionButtons = function(list, onclickName){
  return list.map((r,i)=>`<button type="button" class="btn btn-ghost" style="text-align:left" onclick="${onclickName}(${i})">${r.kind==='hospital'?'🏥':'📍'} ${esc(r.name)}<br><span class="small muted">${esc([r.address.street, r.address.number, r.address.neighborhood, r.address.city].filter(Boolean).join(', '))}</span></button>`).join('');
};
A.hospitalInput = function(q){
  A.orderFields['of-hosp-name'] = q;
  clearOrderError();
  if (A.addressConfirmed && A.addressConfirmed !== A.addressSnapshot()) A.confirmedGeo=null;
  A.autoConfirmManual();
  clearTimeout(A._hospTimer);
  const seq = (A._hospSeq = (A._hospSeq||0)+1);
  const box=document.getElementById('hosp-results');
  if (q.trim().length < 3) { A.hospitalResults=[]; if(box) box.innerHTML=''; return; }
  if(box) box.innerHTML='<p class="small muted">⏳ Procurando…</p>';
  A._hospTimer = setTimeout(async ()=>{
    try {
      const results = await api('GET','/address/search?q='+encodeURIComponent(q.trim()));
      if (seq !== A._hospSeq) return;
      A.hospitalResults = results || [];
      const b=document.getElementById('hosp-results');
      if(b) b.innerHTML = A.hospitalResults.length ? A.suggestionButtons(A.hospitalResults,'A.pickHospital')
        : '<p class="small muted">Continue digitando o nome do hospital/UPA ou o endereço.</p>';
    } catch(e){ if(seq===A._hospSeq){ const b=document.getElementById('hosp-results'); if(b) b.innerHTML=''; } }
  }, 450);
};
A.addressSearchInput = function(q){
  A.orderFields['of-address-search'] = q;
  A.orderFields['of-street'] = q;
  if (A.addressConfirmed && A.addressConfirmed !== A.addressSnapshot()) A.confirmedGeo=null;
  A.autoConfirmManual();
  clearOrderError();
  clearTimeout(A._addrTimer);
  const seq = (A._addrSeq = (A._addrSeq||0)+1);
  const box=document.getElementById('addr-results');
  if (q.trim().length < 3) { A.addrSuggestions=[]; if(box) box.innerHTML=''; return; }
  if(box) box.innerHTML='<p class="small muted">⏳ Procurando…</p>';
  A._addrTimer = setTimeout(async ()=>{
    try {
      const results = await api('GET','/address/search?q='+encodeURIComponent(q.trim()));
      if (seq !== A._addrSeq) return;
      A.addrSuggestions = results || [];
      const b=document.getElementById('addr-results');
      if(b) b.innerHTML = A.addrSuggestions.length ? A.suggestionButtons(A.addrSuggestions,'A.pickSuggestion')
        : '<p class="small muted">Continue digitando ou complete número e bairro abaixo — vale o que você digitar.</p>';
    } catch(e){ if(seq===A._addrSeq){ const b=document.getElementById('addr-results'); if(b) b.innerHTML=''; } }
  }, 450);
};
A.pickSuggestion = function(i){
  const r = A.addrSuggestions[i]; if (!r) return;
  captureOrderFields();
  if (r.kind==='hospital') {
    A.orderForm.place='hospital';
    A.orderFields['of-hosp-name'] = r.name;
    A.hospitalGeo = (r.lat!=null && r.lng!=null) ? {lat:r.lat,lng:r.lng} : null;
  }
  A.orderFields['of-street'] = r.address.street || A.orderFields['of-street'] || '';
  A.orderFields['of-number'] = r.address.number || A.orderFields['of-number'] || '';
  A.orderFields['of-neighborhood'] = r.address.neighborhood || A.orderFields['of-neighborhood'] || '';
  A.orderFields['of-city'] = r.address.city || A.orderFields['of-city'] || '';
  A.orderFields['of-address-search'] = A.orderFields['of-street'];
  A.addrSuggestions = [];
  clearOrderError();
  A.confirmedGeo = (r.lat!=null && r.lng!=null) ? {lat:r.lat,lng:r.lng} : null;
  A.addressConfirmed = A.addressSnapshot();
  A.addressNote = '✅ Local confirmado: '+(r.kind==='hospital'?r.name+' — ':'')+[A.orderFields['of-street'],A.orderFields['of-number'],A.orderFields['of-neighborhood'],A.orderFields['of-city']].filter(Boolean).join(', ')+'. É para esse endereço que o(a) cuidador(a) vai.';
  render();
  const note=document.getElementById('address-note'); if(note) note.scrollIntoView({behavior:'smooth',block:'center'});
};
A.pickHospital = function(i, silent){
  const r = A.hospitalResults[i]; if (!r) return;
  captureOrderFields();
  A.orderForm.place='hospital';
  A.orderFields['of-hosp-name'] = r.kind==='hospital' ? r.name : (A.orderFields['of-hosp-name'] || r.name);
  A.orderFields['of-street'] = r.address.street || '';
  A.orderFields['of-number'] = r.address.number || '';
  A.orderFields['of-neighborhood'] = r.address.neighborhood || '';
  A.orderFields['of-city'] = r.address.city || '';
  A.hospitalGeo = (r.lat != null && r.lng != null) ? { lat: r.lat, lng: r.lng } : null;
  clearOrderError(); A.hospitalNote=''; A.confirmedGeo=A.hospitalGeo; A.addressConfirmed=A.addressSnapshot(); A.addressNote='✅ Local confirmado: '+r.name+' — '+[r.address.street,r.address.number,r.address.neighborhood,r.address.city].filter(Boolean).join(', ')+'. É para esse endereço que o(a) cuidador(a) vai.';
  A.hospitalResults = [];
  render();
};
A.submitOrder = async function(){
  if(A.submittingOrder) return;
  captureOrderFields(); clearOrderError();
  const f = A.orderForm;
  if (f.service==='cleaning') {
    const v=id=>String(A.orderFields[id]||'').trim();
    const date=v('of-date')||f.date;
    if (!date) return orderError('Escolha a data da faxina.');
    if (!v('of-street')||!v('of-number')||!v('of-neighborhood')||!v('of-city')) return orderError('Digite seu endereço, o número, o bairro e a cidade.');
    if (!A.addressConfirmed || A.addressConfirmed!==A.addressSnapshot()) A.autoConfirmManual();
    const body={serviceType:'cleaning',cleaningSize:f.cleaningSize,observation:v('of-cleaning-obs'),date,arrivalTime:f.cleaningArrival||'08:00',
      address:{street:v('of-street'),number:v('of-number'),neighborhood:v('of-neighborhood'),city:v('of-city')},paymentMethod:f.paymentMethod};
    const geo=A.confirmedGeo||A.lastGps; if(geo){body.lat=geo.lat;body.lng=geo.lng;}
    A.submittingOrder=true;
    const btn=document.getElementById('of-submit'); if(btn){btn.disabled=true;btn.textContent='⏳ Enviando pedido… não toque de novo';}
    try{
      const o=await api('POST','/orders',body);
      A.msg=o.status==='awaiting_payment'?'Falta pagar: assim que o pagamento confirmar, o chamado libera para os faxineiros.':'Pagamento confirmado! Chamado liberado para os faxineiros.';
      A.submittingOrder=false; A.orderFields={}; A.addressConfirmed=''; A.addressNote=''; A.confirmedGeo=null;
      A.mine=await api('GET','/orders/mine'); try{A.extras=await api('GET','/family/extras');}catch(e){}
      A.currentOrder=o; A.screen='order'; A.tab='home'; render();
    }catch(e){ A.submittingOrder=false; const b=document.getElementById('of-submit'); if(b){b.disabled=false;b.textContent='Pagar e pedir faxina';} orderError(e.message||'Não foi possível enviar o pedido.'); }
    return;
  }
  const val = id => String(A.orderFields[id] || '').trim();
  let street=val('of-street'), number=val('of-number'), neighborhood=val('of-neighborhood'), city=val('of-city');
  const elderName=val('of-elder-name');
  if (!val('of-date') && !f.date) return orderError('Escolha a data do plantão.');
  const avSubmit = shiftAvailability(val('of-date') || f.date);
  if (f.duration===24 && f.h24Mode==='full_now') {
    const nowSP = saoPauloNow();
    if (nowSP.minutes < 7*60 || nowSP.minutes > 22*60) return orderError('O 24h cheio entrando agora só pode ser pedido até às 22h. Escolha o proporcional até às 7h ou agende as 24h inteiras começando às 7h.');
  }
  if (f.duration===24 && f.h24Mode==='scheduled') {
    const nowSP = saoPauloNow(); const chosen = val('of-date') || f.date;
    if (chosen < nowSP.date || (chosen === nowSP.date && nowSP.minutes >= 7*60)) {
      return orderError('O 24h agendado começa às 7h da manhã. Para essa data o horário já passou — escolha amanhã ou use o 24h proporcional entrando agora.');
    }
  }
  if ((f.duration===12 && f.shift==='day' && !avSubmit.day) || (f.duration===12 && f.shift==='night' && !avSubmit.night)) {
    render();
    return orderError(avSubmit.note || 'Esse horário de plantão já passou para a data escolhida. Escolha outro turno ou outra data.');
  }
  if (f.place==='home' && !f.level) return orderError('Escolha o nível de dependência do(a) idoso(a): Independente, Semi-dependente ou Dependente.');
  if (f.place==='hospital') {
    const hName = val('of-hosp-name');
    if (!hName) return orderError('Informe o nome do hospital, UPA ou clínica (ex.: UPA JK).');
    if (!street || !city) return orderError('Toque numa opção que aparece enquanto você digita o nome do hospital/UPA ou o endereço.');
  } else if (!street || !number || !neighborhood || !city) {
    return orderError('Digite seu endereço, o número, o bairro e a cidade.');
  }
  if (!A.addressConfirmed || A.addressConfirmed !== A.addressSnapshot()) A.autoConfirmManual();
  if (!elderName) return orderError('Informe o nome do(a) idoso(a).');
  const body = { place: f.place, duration: f.duration, shift: f.duration===12?f.shift:'h24', h24Mode: f.duration===24?f.h24Mode:undefined, date: f.duration===24&&f.h24Mode!=='scheduled'?saoPauloNow().date:(val('of-date') || f.date), level: f.place==='home'?f.level:undefined, address:{street,number,neighborhood,city}, elder:{name:elderName, age: val('of-elder-age')?Number(val('of-elder-age')):undefined, notes: val('of-elder-notes')||undefined}, paymentMethod: f.paymentMethod, arrivalTime: f.duration===24 ? (f.h24Mode==='scheduled'?'07:00':undefined) : (f.arrival || undefined) };
  if (f.place==='hospital') body.hospital = { name: val('of-hosp-name'), sector: val('of-hosp-sector'), floor: val('of-hosp-floor'), bed: val('of-hosp-bed') };
  const couponVal = String(A.orderFields['of-coupon'] || '').trim().toUpperCase();
  if (couponVal) { if (couponVal.startsWith('CUIDA-')) body.referralCode = couponVal; else body.couponCode = couponVal; }
  if (f.voucherId) body.voucherId = f.voucherId;
  if (f.preferredCaregiverId) body.preferredCaregiverId = f.preferredCaregiverId;
  body.caregiverSexPreference = f.caregiverSexPreference || 'any';
  const medName = val('of-med-name'), medDose = val('of-med-dose'), medTime = val('of-med-time'), medInstructions = val('of-med-instructions');
  if (medName || medDose || medTime || medInstructions) {
    if (!medName || !medTime) return orderError('No lembrete de remédio opcional, escreva o medicamento e escolha o horário — ou apague tudo para pedir sem lembrete.');
    body.medicationReminders = [{ medication: medName, dose: medDose, time: medTime, instructions: medInstructions }];
  }
  body.saveAddress = false; body.saveElder = true;
  const geo = A.confirmedGeo || (f.place==='hospital' ? A.hospitalGeo : A.lastGps);
  if (geo) { body.lat = geo.lat; body.lng = geo.lng; }
  if (f.recurrence && !f.weekdays.length) return orderError('Escolha pelo menos um dia da semana para repetir.');
  A.submittingOrder=true;
  const submitBtn=document.getElementById('of-submit');
  if(submitBtn){submitBtn.disabled=true;submitBtn.textContent='⏳ Enviando pedido… não toque de novo';}
  try {
    if (f.recurrence) {
      const r = await api('POST','/recurrences', { ...body, weekdays: f.weekdays, startDate: body.date });
      A.msg = 'Repetição criada! Cada plantão aparece para você pagar antes de liberar.';
      A.submittingOrder=false; A.orderFields = {}; A.orderForm.recurrence = false; A.orderForm.weekdays = [];
      A.mine = await api('GET','/orders/mine'); A.extras = await api('GET','/family/extras');
      const first = (r.orders || [])[0];
      if (first) { A.currentOrder = first; A.screen='order'; A.tab='home'; } else { A.screen='app'; A.tab='home'; }
      render(); return;
    }
    const o = await api('POST','/orders', body);
    A.msg = o.status==='awaiting_payment' ? 'Falta pagar: assim que o pagamento confirmar, o chamado libera para os cuidadores.' : 'Pagamento confirmado! Chamado liberado para os cuidadores.';
    A.submittingOrder=false; A.orderFields = {}; A.hospitalGeo = null; A.hospitalNote = ''; A.addressConfirmed=''; A.addressNote=''; A.confirmedGeo=null;
    A.mine = await api('GET','/orders/mine'); try { A.extras = await api('GET','/family/extras'); } catch(e){}
    A.currentOrder = o; A.screen='order'; A.tab='home'; render();
  } catch(e){
    A.submittingOrder=false;
    const btn=document.getElementById('of-submit'); if(btn){btn.disabled=false;btn.textContent='Pagar e pedir cuidador';}
    orderError(e.message || 'Não foi possível enviar o pedido. Confira os dados e tente de novo.');
  }
};
function tutorialVideoHtml(file, poster, label){
  // Player leve: só baixa metadados/capa; o vídeo (versionado) fica em cache
  // do navegador depois da primeira vez e toca por partes (Range).
  return `<video class="tutorial-video" controls playsinline preload="metadata" poster="${poster}?v=20261215-tutorial-1" src="${file}?v=20261215-tutorial-1" aria-label="${label}"></video>`;
}
function viewTutorial(){
  return `<h1>Tutorial do cliente</h1>${banner()}
  ${tutorialVideoHtml('tutorial-cliente.mp4','tutorial-cliente-poster.jpg','Vídeo tutorial do cliente')}
  <p class="small muted">Vídeo só para cliente/família: cadastro, pedir plantão, endereço, pagamento Pix/cartão salvo, favorito, remédio, lojinha e transporte.</p>
  <h2>Passo a passo</h2>
  <div class="card">
    <p><b>1.</b> Toque em <b>Pedir cuidador</b> aqui embaixo.</p>
    <p><b>2.</b> Escolha onde vai ser: <b>em casa</b> ou no <b>hospital</b>. Logo depois escolha a <b>data e o turno</b>.</p>
    <p><b>3.</b> Em casa, escolha como está o(a) idoso(a): independente, semi-dependente ou dependente — o preço aparece na hora.</p>
    <p><b>4.</b> Escolha o plantão: <b>DIA (7h às 19h)</b>, <b>NOITE (19h às 7h)</b> ou <b>24h</b>. No 24h você escolhe: <b>entrar agora com 24h cheias</b> (pedindo até às 22h, sai no mesmo horário amanhã), <b>entrar agora proporcional</b> até às 7h da manhã (ex.: pediu 16h, fica 15h e paga 15/24), ou <b>agendar 24h inteiras</b> começando às 7h. No 12h o valor é o cheio do plantão.</p>
    <p><b>5.</b> Se quiser, escolha o <b>horário de chegada</b> dentro do plantão — por exemplo, chegada às 9h no plantão do dia: ela fica até às 19h, pelo valor cheio do plantão.</p>
    <p><b>6.</b> Digite o <b>endereço ou o nome do hospital/UPA</b> com calma: as opções aparecem enquanto você digita, <b>toque na certa e vai direto</b>. Confira o local confirmado, depois preencha o nome do(a) idoso(a) e o pagamento (Pix ou cartão).</p>
    <p><b>7.</b> Toque em <b>Pagar e pedir cuidador</b> e pague Pix ou cartão. <b>Primeiro você paga, depois o chamado libera</b> para os cuidadores. Se não conseguir cuidador, você escolhe <b>estorno</b> ou <b>crédito no app</b> para o próximo plantão.</p>
  </div>
  <h2>Favorito, remédio e ajuda por voz</h2>
  <div class="card">
    <p>⭐ <b>Cuidador favorito:</b> ele recebe primeiro depois do pagamento. Se já estiver em outro plantão neste horário, recusar ou não responder em 30 minutos, o pedido passa automaticamente para outros cuidadores. Você não faz outro pedido nem paga de novo.</p>
    <p>💊 <b>Lembrete de remédio (opcional):</b> escreva medicamento e horário no pedido ou na tela do plantão. O cuidador é avisado e marca como dado. Deixar em branco não atrapalha.</p>
    <p>🎙️ <b>Ajuda por voz:</b> toque no botão grande no canto da tela para ouvir a explicação da tela ou falar sua dúvida.</p>
    <p>🛒 <b>Lojinha:</b> buscar na loja não tem taxa e você agenda dia/horário. Na entrega, a taxa pela distância aparece antes de pagar.</p>
  </div>
  <h2>Alertas e emergência</h2>
  <div class="card">
    <p>🔔 Na tela <b>Início</b>, ative os <b>alertas fora do app</b> para receber aviso no celular mesmo com o app fechado.</p>
    <p>🚨 Desde que o cuidador aceita o plantão e durante todo o plantão, mesmo fora da casa, se acontecer uma emergência ele aperta o <b>SOS Família</b> e seu celular toca o alarme com a tela vermelha. Risco de vida: ligue <b>192 (SAMU)</b>.</p>
    <p>💬 Toda conversa com a cuidadora passa pelo app, na aba <b>Mensagens</b> — não compartilhamos telefone de ninguém.</p>
  </div>
  <button class="btn btn-red" onclick="A.goTab('order')">Pedir cuidador agora</button>`;
}

function viewTutorialCuidador(){
  return `<h1>Tutorial do cuidador</h1>${banner()}
  ${tutorialVideoHtml('tutorial-cuidador.mp4','tutorial-cuidador-poster.jpg','Vídeo tutorial do cuidador')}
  <p class="small muted">Vídeo só para cuidador: cadastro com certificado e atestado, ficar online, aceitar plantão, SAMU 192, SOS Família, transporte até o plantão, entrega, lojinha e agenda.</p>
  <div class="card">
    <p><b>1.</b> Cadastre-se com foto do rosto, certificado e atestado de bons antecedentes.</p>
    <p><b>2.</b> Ative <b>Receber pedidos</b> e permita a localização.</p>
    <p><b>3.</b> Confira local, horário e quanto você recebe. Antes de aceitar, veja se foi <b>Pix</b> ou <b>cartão</b>.</p>
    <p><b>4.</b> Ao aceitar, <b>SAMU 192</b> e <b>SOS Família</b> ficam lado a lado. O SOS é liberado durante todo o plantão, mesmo fora da casa.</p>
    <p><b>5.</b> Precisando, chame moto ou carro na aba <b>Entrega</b>: o destino já é o local do cuidado.</p>
    <p><b>6.</b> Pix cai imediato no fim do plantão; cartão em até 2 dias úteis. Prime é opcional.</p>
  </div>
  <button class="btn btn-green" onclick="A.goTab('home')">Ir para receber pedidos</button>`;
}
function viewTutorialMotorista(){
  return `<h1>Tutorial do motorista / motoqueiro</h1>${banner()}
  ${tutorialVideoHtml('tutorial-motorista.mp4','tutorial-motorista-poster.jpg','Vídeo tutorial do motorista e motoqueiro')}
  <p class="small muted">Vídeo só para motorista/motoqueiro: cadastro moto/carro, CNH, placa, atestado de bons antecedentes, ficar online, corridas, carteira e saque.</p>
  <div class="card">
    <p><b>1.</b> Escolha moto, carro ou os dois. Informe CNH, cidade e placa.</p>
    <p><b>2.</b> Envie foto do rosto e atestado de bons antecedentes — sem atestado não fica online.</p>
    <p><b>3.</b> Ative <b>Receber corridas</b> e permita a localização.</p>
    <p><b>4.</b> Idoso só vai de <b>carro</b>, nunca de moto.</p>
    <p><b>5.</b> Pix cai imediato no fim da corrida; cartão em até 2 dias úteis. Saque pela aba Carteira.</p>
  </div>
  <button class="btn btn-green" onclick="A.goTab('home')">Ir para as corridas</button>`;
}
function viewFamilyReports(){
  const done = A.mine.filter(o=>o.status==='completed');
  let h = `<h1>Relatórios</h1>${banner()}${moneyNote()}`;
  if (!done.length) return h + `<div class="empty">Nenhum plantão concluído ainda.</div>`;
  done.forEach(o=>{
    h += `<div class="order-card"><h3>${placeLabel(o.place)} · ${o.duration}h ${statusPill(o.status)}</h3>
    <div class="meta">👵 ${esc(o.elder && o.elder.name || '')} · ${dt(o.completedAt||o.endsAt)}</div>
    ${o.report ? `<p><b>Relatório:</b> ${esc(o.report.descricao||'')}</p><p class="small muted">Medicação: ${esc(o.report.medicacao||'—')} · Alimentação: ${esc(o.report.alimentacao||'—')} · Higiene: ${esc(o.report.higiene||'—')} · Humor/sono: ${esc(o.report.humorSono||'—')} · Ocorrências: ${esc(o.report.ocorrencias||'—')}</p>` : '<p class="muted small">Sem relatório registrado.</p>'}
    ${o.vitals && o.vitals.length ? `<h3>Sinais vitais</h3>` + o.vitals.map(v=>`<div class="kv"><span>${dt(v.at)}</span><span>PA ${esc(v.pressao||'—')} · FC ${esc(v.freqCardiaca||'—')} · T ${esc(v.temperatura||'—')}°C · Sat ${esc(v.saturacao||'—')}% · Glic ${esc(v.glicemia||'—')} · FR ${esc(v.freqRespiratoria||'—')}</span></div>`).join('') : ''}
    ${o.endedEarly ? `<p class="pill amber">Encerramento antecipado: ${esc(o.earlyEndReason||'')}</p>` : ''}
    <div class="kv"><span>Total pago</span><b>${BRL(o.total)}</b></div>
    ${o.ratings && o.ratings.familyToCaregiver ? `<p class="small">Sua avaliação: ${'★'.repeat(o.ratings.familyToCaregiver.stars)}${o.ratings.familyToCaregiver.comment ? ' — ' + esc(o.ratings.familyToCaregiver.comment) : ''}</p>` : `<button class="btn btn-ghost btn-sm" onclick="A.openOrder('${o.id}')">Avaliar cuidador(a)</button>`}
    </div>`;
  });
  return h;
}
function viewMessagesList(){
  let h = `<h1>Mensagens</h1>${banner()}<p class="small muted">Todas as conversas passam pelo app — não compartilhamos telefone de ninguém.</p>`;
  const chats = (A.mine||[]).filter(o=>['accepted','arrived','in_progress','completed'].includes(o.status));
  const broadcastIds = new Set((A.inbox||[]).map(m=>m.broadcastId).filter(Boolean));
  const alertMessages = (A.alerts||[]).filter(a=>!broadcastIds.has(a.id)).map(a=>({id:'alert-'+a.id,broadcastId:a.id,kind:'manager_broadcast',title:a.title,text:a.message,image:a.image||null,createdAt:a.createdAt}));
  const inbox = [...(A.inbox||[]), ...alertMessages].sort((a,b)=>b.createdAt-a.createdAt);
  if (!chats.length && !inbox.length) return h + `<div class="empty">Nenhuma conversa ainda.</div>`;
  chats.forEach(o=>{ h += `<div class="order-card" style="cursor:pointer" onclick="A.openChat('${o.id}')"><h3>💬 Plantão ${placeLabel(o.place)} · ${o.duration}h ${statusPill(o.status)}</h3><div class="meta">👵 ${esc(o.elder && o.elder.name||'')} · ${dt(o.createdAt)}</div><div class="small muted">Toque para abrir a conversa</div></div>`; });
  if (inbox.length) {
    h += `<h2>Mensagens e avisos recebidos</h2>`;
    inbox.slice(0,20).forEach(m=>{ h += `<div class="card"><span class="pill ${m.kind==='vital'?'blue':m.kind==='report'?'green':m.kind==='manager_broadcast'?'red':'grey'}">${m.kind==='manager_broadcast'?'Gestora':esc(m.kind||'chat')}</span>${m.title?`<h3>${esc(m.title)}</h3>`:''}<p>${esc(m.text)}</p>${m.image?`<a href="${m.image}" target="_blank" rel="noopener"><img src="${m.image}" alt="Print enviado pela Gestora" style="width:100%;border-radius:12px;margin:8px 0"></a><div class="small muted">Toque no print para ver grande</div>`:''}<div class="small muted">${dt(m.createdAt)}</div></div>`; });
  }
  return h;
}
function viewFamilyAccount(){
  let h = `<h1>Minha conta</h1>${banner()}${appCreditBalance()>0?`<div class="cert-banner ok">💰 <b>Crédito salvo no app: ${BRL(appCreditBalance())}</b><br>Ele abate automaticamente do próximo pagamento. Exemplo: total de R$ 200,00 − ${BRL(Math.min(200,appCreditBalance()))} de crédito = <b>${BRL(Math.max(0,200-appCreditBalance()))} no Pix/cartão</b>.</div>`:''}
  ${accountPhotoCardHtml()}
  <div class="card"><h3>Meus documentos</h3>
  ${(A.user.documents||[]).map(d=>`<div class="kv"><span>${esc(d.type||'Documento')}</span><span>${esc(d.name||'')} ${d.verification&&d.verification.status==='verified'?'✅ conferido':''}</span></div>`).join('') || '<p class="muted small">Nenhum documento enviado além do cadastro.</p>'}
  <label>Trocar RG ou CNH (foto/PDF legível)</label><input type="file" accept="image/*,application/pdf,.pdf" id="acc-doc"><button class="btn btn-blue btn-sm" onclick="A.uploadDoc()">Enviar e conferir RG/CNH</button>
  <p class="small muted">O app confere se é RG/CNH e se está no seu nome/CPF. Documento errado não entra.</p></div>
  ${savedCardAccountHtml()}
  ${securityQuestionCardHtml()}
  <div class="card"><h3>Meus dados</h3>
  <div class="kv"><span>Nome</span><b>${esc(A.user.name||'')}</b></div>
  <div class="kv"><span>E-mail</span><b>${esc(A.user.email||'')}</b></div>
  <div class="kv"><span>Telefone</span><b>${esc(A.user.phone||'')}</b></div></div>`;
  const x = A.extras || {};
  h += `<div class="card"><h3>👵 Ficha do idoso</h3>
  <label>Nome</label><input id="elder-name" value="${esc((x.elderProfile||{}).name||'')}">
  <label>Idade</label><input id="elder-age" type="number" value="${esc((x.elderProfile||{}).age||'')}">
  <label>Observações (remédios, fralda, rotina…)</label><textarea id="elder-notes">${esc((x.elderProfile||{}).notes||'')}</textarea>
  <button class="btn btn-blue btn-sm" onclick="A.saveElderProfile()">Salvar ficha</button></div>`;
  h += familyExtrasHtml();
  return h;
}
A.removeSavedAddress = async function(i){
  const list = ((A.extras||{}).savedAddresses||[]).filter((_,j)=>j!==i);
  try { await api('PUT','/family/profile-extras',{savedAddresses:list}); A.extras=await api('GET','/family/extras'); A.msg='Endereço excluído.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.saveElderProfile = async function(){
  const elderProfile = { name:(($('#elder-name')||{}).value||'').trim(), age:Number((($('#elder-age')||{}).value||0))||null,
    notes:(($('#elder-notes')||{}).value||'').trim(), level:(A.extras&&A.extras.elderProfile&&A.extras.elderProfile.level)||null };
  try { await api('PUT','/family/profile-extras',{elderProfile}); A.extras=await api('GET','/family/extras'); A.msg='Ficha salva.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.uploadPhoto = async function(){
  if (!A.accountSelfie || !A.accountSelfie.dataUrl) { A.err='Abra a câmera e tire a foto do rosto agora. Foto da galeria não é aceita.'; render(); return; }
  try { const data=await api('POST','/me/photo',{photo:A.accountSelfie.dataUrl,identityCapture:A.accountSelfie.identityCapture}); A.user=data.user||A.user; if(A.user){A.user.needsFacePhoto=false;A.user.hasPhoto=true;} cacheUserSnapshot(A.user); A.accountSelfie=null; A.msg='✅ Foto do rosto colocada e conferida. Cadastro liberado!'; render(); } catch(e){ A.err=e.message; render(); }
};
A.uploadAccountDocument = async function(type,inputId,label){
  const inp = document.getElementById(inputId);
  if (!inp || !inp.files[0]) { A.err='Escolha o arquivo do ' + label + '.'; render(); return; }
  try { const dataUrl = await documentFileToDataURL(inp.files[0],label); const data=await api('POST','/me/documents',{type, dataUrl, name: inp.files[0].name}); A.user=data.user||A.user; A.msg='Documento conferido e salvo.'; render(); } catch(e){ A.err=e.message; render(); }
};
A.uploadDoc = async function(){ return A.uploadAccountDocument('rg-cnh','acc-doc','RG ou CNH'); };

/* ---------- caregiver views ---------- */
function certBannerHtml(){
  const c = A.certInfo; if (!c) return '';
  const st = c.certReview || (A.user && A.user.certReview);
  const hasBackgroundCheck = c.hasBackgroundCheck != null ? c.hasBackgroundCheck : !!(A.user && A.user.backgroundCheck && A.user.backgroundCheck.dataUrl);
  const backgroundWarning = hasBackgroundCheck ? '' : `<div class="cert-banner renewal"><b>⚠️ Falta o atestado de bons antecedentes.</b><br>Envie a foto ou o PDF na aba Conta. <button type="button" class="btn btn-blue btn-sm" onclick="A.goTab('account')">Enviar agora</button></div>`;
  if (st === 'approved') return `<div class="cert-banner ok">✅ Documentos enviados — você já pode ficar online e receber pedidos. A Gestora confere os documentos depois, sem travar seu cadastro.</div>` + backgroundWarning;
  if (st === 'blocked') return `<div class="cert-banner blocked"><b>⛔ Conta bloqueada.</b> Seu certificado não foi aprovado. Envie um certificado válido abaixo para voltar a receber pedidos.</div>` + backgroundWarning;
  if (st === 'renewal') {
    const days = c.daysLeft != null ? c.daysLeft : null;
    return `<div class="cert-banner renewal blink-slow"><b>⚠️ Renove seu certificado!</b><br>Prazo: ${c.renewalDeadline ? dt(c.renewalDeadline) : '—'}${days!=null ? ` · faltam <b>${days} dia(s)</b>` : ''}. Se o prazo passar sem novo certificado, sua conta será bloqueada.</div>` + backgroundWarning;
  }
  return `<div class="cert-banner ok">✅ Documentos enviados — você já pode ficar online e receber pedidos. A Gestora confere os documentos depois, sem travar seu cadastro.</div>` + backgroundWarning;
}
function viewCaregiver(){
  if (A.tab==='missions') return viewWorker();
  if (A.tab==='tutorial') return viewTutorialCuidador();
  if (A.tab==='delivery') return viewDeliveryCaregiver();
  if (A.tab==='stores') return viewStores();
  if (A.tab==='shop') return viewShop();
  if (A.tab==='agenda') return viewCaregiverAgenda();
  if (A.tab==='prime') return viewPrime();
  if (A.tab==='messages') return viewMessagesList();
  if (A.tab==='reports') return viewCaregiverReports();
  if (A.tab==='account') return viewCaregiverAccount();
  return viewCaregiverHome();
}

/* Plantão aceito em destaque na tela inicial do cuidador (Bruno 2026-12-13):
   SAMU + SOS lado a lado e atividades direto, sem procurar em menus. */
function activeShiftPanelHtml(){
  const act = A.mine.filter(o=>['accepted','arrived','in_progress'].includes(o.status));
  if (!act.length) return '';
  return act.map(o=>{
    if (isCleaning(o)) {
      const st=o.status==='accepted'?'Faxina aceita — a caminho':o.status==='arrived'?'Você chegou — inicie a faxina':'Faxina em andamento';
      return `<div class="card active-shift"><h2 style="margin:0">🧹 ${st}</h2>
      <div class="meta">${cleaningSizeLabel(o.cleaningSize)} · 📅 ${esc((o.date||'').split('-').reverse().join('/'))} · chegada ${esc((o.arrivalTime||'').replace(':00','h'))}</div>
      <div class="meta">📍 ${esc(o.address?[o.address.street,o.address.number,o.address.neighborhood,o.address.city].filter(Boolean).join(', '):'')}</div>
      ${o.observation?`<div class="meta">📝 ${esc(o.observation)}</div>`:''}${payMethodBanner(o.paymentMethod,'plantao')}
      ${o.status==='accepted'?caregiverRideHtml(o):''}
      <button class="btn btn-ghost" onclick="A.openChat('${o.id}')">💬 Conversar com o cliente</button>
      <button class="btn btn-green" onclick="A.openOrder('${o.id}')">${o.status==='accepted'?'🚗 Abrir faxina — cheguei no local':o.status==='arrived'?'▶️ Abrir faxina — iniciar':'Abrir faxina'}</button></div>`;
    }
    const arrived = ['arrived','in_progress'].includes(o.status);
    const started = o.status==='in_progress';
    const statusTxt = o.status==='accepted' ? 'Plantão aceito — a caminho' : o.status==='arrived' ? 'Você chegou — inicie o plantão' : 'Plantão em andamento';
    const endTxt = started && o.endsAt ? ` · termina às ${hm(o.endsAt)}` : '';
    const lock = started ? '' : ' disabled style="opacity:.55"';
    const lockNote = started ? '' : '<p class="small muted">Relatório, sinais vitais e checklist liberam ao iniciar o plantão no local.</p>';
    return `<div class="card active-shift">
    <h2 style="margin:0">💙 ${statusTxt}</h2>
    <div class="meta">👵 ${esc(o.elder && o.elder.name || 'Idoso(a)')}${o.elder && o.elder.age ? ' · ' + o.elder.age + ' anos' : ''} · ${placeLabel(o.place)} · ${o.duration}h${endTxt}</div>
    <div class="meta">📍 ${esc(o.address ? [o.address.street, o.address.number, o.address.neighborhood, o.address.city].filter(Boolean).join(', ') : (o.hospital ? o.hospital.name||'' : ''))}</div>${payMethodBanner(o.paymentMethod,'plantao')}
    <div class="emergency-row">
      <a class="btn-emergency btn-samu" href="tel:192">🚨 SAMU<br><b>192</b><span>risco de vida</span></a>
      <button type="button" class="btn-emergency btn-sos" onclick="A.openOrderAt('${o.id}','sos-box')">🚨 SOS Família<span>liberado a qualquer momento</span></button>
    </div>
    ${(() => { const meds=(o.medicationReminders||[]).filter(r=>!['given','cancelled'].includes(r.status));
      if (!meds.length) return '';
      const due=meds.filter(r=>['due','overdue'].includes(r.status));
      const next=meds.slice().sort((a,b)=>a.scheduledAt-b.scheduledAt)[0];
      return `<div class="cert-banner ${due.length?'':'ok'}" style="${due.length?'background:#fde8e8;border:2px solid #c0392b;color:#7b1d12':''}">
        <b>💊 ${due.length?'Hora do remédio: '+esc(due.map(r=>r.medication+' às '+r.time).join(', ')):'Próximo remédio: '+esc(next.medication+' às '+next.time)}</b>
        <button type="button" class="btn ${due.length?'btn-red':'btn-blue'} btn-sm" onclick="A.openOrderAt('${o.id}','medication-box')">${due.length?'Abrir e marcar como dado':'Ver lembretes de remédio'}</button></div>`; })()}
    <h3 style="margin:8px 0 4px">Atividades do plantão</h3>
    <div class="activity-grid">
      <button class="btn btn-blue" onclick="A.openOrderAt('${o.id}','report-box')"${lock}>📋 Relatório</button>
      <button class="btn btn-blue" onclick="A.openOrderAt('${o.id}','vitals-box')"${lock}>🩺 Sinais vitais</button>
      <button class="btn btn-blue" onclick="A.openChecklist()"${lock}>✅ Checklist</button>
      <button class="btn btn-ghost" onclick="A.openChat('${o.id}')">💬 Família</button>
      <button class="btn btn-blue" onclick="A.openOrderAt('${o.id}','medication-box')">💊 Remédios</button>
    </div>
    ${lockNote}
    ${o.status==='accepted' ? caregiverRideHtml(o) : ''}
    <button class="btn btn-green" onclick="A.openOrder('${o.id}')">${o.status==='accepted'?'🚗 Abrir plantão — cheguei no local':o.status==='arrived'?'▶️ Abrir plantão — iniciar':'Abrir plantão completo'}</button>
    </div>`;
  }).join('');
}
function viewCaregiverHome(){
  const c = A.certInfo || {};
  const online = !!c.online;
  const blocked = c.certReview === 'blocked' || (c.certReview==='renewal' && c.daysLeft != null && c.daysLeft <= 0);
  let h = `<h1>Olá, ${esc((A.user.name||'').split(' ')[0])} 💙</h1>${banner()}${certBannerHtml()}` + activeShiftPanelHtml();
  h += `<p class="small muted">🔊 Som de alerta sempre ativado neste aparelho.</p>`;
  h += `<div class="card"><div class="row" style="align-items:center"><div><h3 style="margin:0">Receber pedidos</h3><p class="muted small" style="margin:2px 0 0">${online ? 'Você está ONLINE e pode receber pedidos.' : 'Você está OFFLINE — ative para receber pedidos.'}</p></div>
  <label class="toggle"><input type="checkbox" ${online?'checked':''} ${blocked?'disabled':''} onchange="A.setOnline(this.checked)"><span class="slider"></span></label></div>
  ${blocked ? '<p class="small" style="color:var(--red-dark)">Conta bloqueada — não é possível ficar online.</p>' : ''}
  <p class="small muted">📍 Ao ficar online ou em plantão, sua localização é compartilhada com a Gestora para monitoramento. Quando você aceita um plantão, a família também acompanha sua chegada. Ao ficar offline fora de plantão, o compartilhamento para.</p>
  ${A.locationWarning ? `<p class="small" style="color:var(--red-dark)"><b>${esc(A.locationWarning)}</b></p>` : ''}</div>`;
  h += pushBannerHtml();
  if (A.alerts && A.alerts.length) {
    h += `<h2>Avisos da Gestora</h2>` + A.alerts.map(a=>`<div class="card red"><b>${esc(a.title)}</b><p>${esc(a.message)}</p><div class="small muted">${dt(a.createdAt)}</div></div>`).join('');
  }
  const primeActive = A.prime && A.prime.active;
  if (!primeActive) h += `<div class="banner-prime blink-slow"><h3>✦ Plantão Prime — R$ ${A.settings ? Number(A.settings.primePrice||9.90).toFixed(2).replace('.',',') : '9,90'}/mês</h3><p><b>Oportunidade: preço em conta!</b> 5 dias grátis · Biblioteca de cuidados, assistente do cuidador, checklist e apoio emocional. Opcional — trabalhar pelo app continua grátis.</p><button class="btn" onclick="A.goTab('prime')">Quero testar grátis</button></div>`;
  const demand = (A.demand && A.demand.demand) || [];
  if (demand.length) h += `<h2>📍 Onde está precisando</h2>` + demand.map(d=>`<div class="card">
    <b>${esc(d.area)}</b> · ${d.count} pedido(s) aguardando · ${d.duration}h ${d.shift==='night'?'noite':d.shift==='day'?'dia':''}
    ${d.bonusAmount>0?`<br><span class="pill green">🎁 bônus de ${BRL(d.bonusAmount)} neste plantão</span>`:''}
    <p class="small muted">Endereço exato só aparece depois que você aceitar.</p></div>`).join('');
  h += `<h2>Novos pedidos ${online?'(online)':''}</h2>`;
  if (!online) h += `<div class="empty">Ative o modo online para ver os pedidos disponíveis.</div>`;
  else if (!A.orders.length) h += `<div class="empty">Nenhum pedido disponível no momento.<br>Deixe o som ativado — avisamos quando chegar um.</div>`;
  else A.orders.forEach(o=>{
    const isNew = A.alertedOrderIds.has(o.id);
    h += `<div class="order-card alert"><h3>${isNew?'<span class="blink" style="color:var(--red)">🔔 NOVO PEDIDO</span><br>':''}${isCleaning(o)?'🧹 Faxina · '+cleaningSizeLabel(o.cleaningSize):placeLabel(o.place)+' '+(o.level?'· '+levelLabel(o.level):'')+' · '+o.duration+'h'}</h3>
    <div class="meta">${isCleaning(o)?'📅 '+esc((o.date||'').split('-').reverse().join('/'))+' · chegada '+esc((o.arrivalTime||'').replace(':00','h')):'👵 '+esc(o.elder && o.elder.name || 'Idoso(a)')+(o.elder && o.elder.age ? ' · ' + o.elder.age + ' anos' : '')}</div>
    ${isCleaning(o)&&o.observation?`<div class="meta">📝 ${esc(o.observation)}</div>`:''}
    <div class="meta">📍 ${esc(o.address ? [o.address.street, o.address.number, o.address.neighborhood, o.address.city].filter(Boolean).join(', ') : '')}</div>
    ${o.hospital ? `<div class="meta">🏥 ${esc(o.hospital.name||'')} ${esc(o.hospital.sector||'')} ${esc(o.hospital.bed||'')}</div>` : ''}
    ${o.elder && o.elder.notes ? `<div class="meta">📝 ${esc(o.elder.notes)}</div>` : ''}
    <div class="meta">📅 ${dt(o.createdAt)}</div>${payMethodBanner(o.paymentMethod,'plantao')}
    <div class="price-big">${BRL(o.total)}</div>
    <div class="small muted">Você recebe ${BRL(o.caregiverShare != null ? o.caregiverShare : o.split ? o.split.caregiver : (o.listTotal||o.total) * ((A.settings?A.settings.caregiverPct:75)||75)/100 + (o.bonusAmount||0))}${o.bonusAmount>0?' (inclui bônus de '+BRL(o.bonusAmount)+')':''}${o.preferredCaregiverId===A.user.id?' · ⭐ a família pediu direto para você':''}</div>
    ${moneyNote()}
    <div class="row"><button class="btn btn-green" style="flex:2" onclick="A.acceptOrder('${o.id}')">${isCleaning(o)?'Aceitar faxina':'Aceitar plantão'}</button><button class="btn btn-ghost" onclick="A.refuseOrder('${o.id}')">Recusar</button></div></div>`;
  });
  h += adsStrip();
  return h;
}
A.unlockAudio = function(){ unlockAudio(); };
A.setOnline = async function(on){
  try {
    const r = await api('POST','/caregiver/online',{online:on});
    A.certInfo = Object.assign({}, A.certInfo, r);
    if (!on) { stopAlert(); A.locationWarning=''; }
    if (on) { A.orders = await api('GET','/orders/available'); maybeAlert(); shareCaregiverLocation(true); }
    A.msg = on ? 'Você está online. Ative a localização para aparecer no monitoramento da Gestora.' : 'Você está offline.';
    render();
  }
  catch(e){ A.err = e.message; render(); }
};
function shareCaregiverLocation(force){
  if (!A.user || A.user.role !== 'caregiver') return;
  const active = (A.mine||[]).some(o=>['accepted','arrived','in_progress'].includes(o.status));
  const online = !!(A.certInfo && A.certInfo.online);
  if (!online && !active) return;
  const now = Date.now();
  if (!force && now - (A.lastLocationSentAt || 0) < 12000) return;
  if (!navigator.geolocation) {
    A.locationWarning = 'Este aparelho não liberou o GPS. Você não aparece no mapa da Gestora.';
    return;
  }
  A.lastLocationSentAt = now;
  navigator.geolocation.getCurrentPosition(async pos => {
    A.lastGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    try {
      await api('POST','/caregiver/location', {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      });
      if (A.locationWarning) { A.locationWarning=''; if (A.tab==='home') render(); }
    } catch(e) {}
  }, () => {
    A.locationWarning = 'GPS não autorizado. Permita a localização para aparecer no mapa da Gestora e receber plantões com segurança.';
    if (A.screen==='app' && A.tab==='home' && !isEditing()) render();
  }, { enableHighAccuracy:true, timeout:10000, maximumAge:5000 });
}
A.acceptOrder = async function(id){
  try { const o = await api('POST','/orders/'+id+'/accept'); A.alertedOrderIds.delete(id); stopAlert(); A.mine = await api('GET','/orders/mine'); A.currentOrder = o; A.screen='order'; render(); }
  catch(e){ A.err = e.message; render(); }
};
A.refuseOrder = async function(id){
  try { await api('POST','/orders/'+id+'/refuse'); A.alertedOrderIds.delete(id); A.orders = A.orders.filter(o=>o.id!==id); maybeAlert(); render(); }
  catch(e){ A.err = e.message; render(); }
};
A.withdrawOrder = async function(id){
  const reason = prompt('Motivo da desistência (a Gestora vai avaliar). O chamado reabre na hora para outro profissional:');
  if (!reason) return;
  try { const r = await api('POST','/orders/'+id+'/withdraw',{reason}); A.msg = r.note; A.mine = await api('GET','/orders/mine'); A.screen='app'; render(); }
  catch(e){ A.err = e.message; render(); }
};
A.withdrawDelivery = async function(id){
  const reason = prompt('Motivo da desistência (a Gestora vai avaliar). A corrida reabre na hora para outro motoqueiro/motorista:');
  if (!reason) return;
  try { const r = await api('POST','/delivery/orders/'+id+'/courier-withdraw',{reason}); A.msg = r.note; await reloadDelivery(); render(); }
  catch(e){ A.err = e.message; render(); }
};
function viewCaregiverAgenda(){
  const upcoming = A.mine.filter(o=>['accepted','arrived','in_progress'].includes(o.status));
  const done = A.mine.filter(o=>o.status==='completed');
  let h = `<h1>Agenda</h1>${banner()}`;
  h += `<h2>${isCleanerUser(A.user)?'Faxinas ativas':'Plantões ativos'}</h2>`;
  if (!upcoming.length) h += `<div class="empty">${isCleanerUser(A.user)?'Nenhuma faxina ativa.':'Nenhum plantão ativo.'}</div>`;
  upcoming.forEach(o=>{ h += orderCard(o, true); });
  h += `<h2>Concluídos</h2>`;
  if (!done.length) h += `<div class="empty">${isCleanerUser(A.user)?'Nenhuma faxina concluída ainda.':'Nenhum plantão concluído ainda.'}</div>`;
  done.slice(0,10).forEach(o=>{ h += orderCard(o, true); });
  return h;
}
function viewCaregiverReports(){
  const done = A.mine.filter(o=>o.status==='completed');
  let h = `<h1>Relatórios</h1>${banner()}${moneyNote()}`;
  if (!done.length) return h + `<div class="empty">Nenhum plantão concluído ainda.</div>`;
  done.forEach(o=>{
    h += `<div class="order-card"><h3>${placeLabel(o.place)} · ${o.duration}h ${statusPill(o.status)}</h3>
    <div class="meta">👵 ${esc(o.elder && o.elder.name||'')} · ${dt(o.completedAt||o.endsAt)}</div>
    <div class="kv"><span>Você recebeu</span><b>${BRL(o.split ? o.split.caregiver : o.total*0.8)}</b></div>
    ${o.endedEarly ? `<p class="pill amber">Encerramento antecipado: ${esc(o.earlyEndReason||'')}</p>` : ''}
    ${o.report ? `<p><b>Relatório enviado:</b> ${esc(o.report.descricao||'')}</p>` : ''}
    ${o.ratings && o.ratings.caregiverToFamily ? `<p class="small">Sua avaliação da família: ${'★'.repeat(o.ratings.caregiverToFamily.stars)}</p>` : `<button class="btn btn-ghost btn-sm" onclick="A.openOrder('${o.id}')">Avaliar família</button>`}
    </div>`;
  });
  return h;
}
function backgroundCheckAccountHtml(){
  const has=!!(A.user.backgroundCheck && A.user.backgroundCheck.dataUrl);
  return `<div class="card"><h3>🛡️ Atestado de bons antecedentes</h3>
  <div class="kv"><span>Status</span><b>${has?'Enviado':'Falta enviar — obrigatório'}</b></div>
  ${backgroundCheckPreviewHtml(A.user.backgroundCheck, 'A.openOwnBackgroundCheck()')}
  <label>${has?'Enviar outro atestado (foto ou PDF)':'Enviar atestado (foto ou PDF)'}</label>
  <input type="file" accept="image/*,application/pdf,.pdf" id="acc-background-check">
  <button class="btn btn-blue btn-sm" onclick="A.uploadBackgroundCheck()">Enviar atestado</button>
  <p class="small muted">Tire no site da Polícia Civil. <a href="https://www.mg.gov.br/servico/obter-o-atestado-de-antecedentes-criminais" target="_blank" rel="noopener">Abrir o serviço oficial de Minas Gerais</a>. Só você e a Gestora veem este documento.</p></div>`;
}
function viewCaregiverAccount(){
  const w = A.wallet || {available:0, pending:0, entries:[]};
  const c = A.certInfo || {};
  let h = `<h1>Minha conta</h1>${banner()}${certBannerHtml()}`;
  h += `<div class="card"><h3>💰 Minha carteira</h3>
  ${appCreditBalance()>0?`<div class="cert-banner ok">💰 <b>Crédito salvo no app: ${BRL(appCreditBalance())}</b> — abate automaticamente do próximo pagamento (entrega, lojinha, corrida ou gorjeta).</div>`:''}
  <div class="kv"><span>Disponível para saque</span><b>${BRL(w.available)}</b></div>
  <div class="kv"><span>A receber (pendente)</span><b>${BRL(w.pending)}</b></div>
  <p class="small"><b>⚡ Pix:</b> cai imediato no fim do plantão. <b>💳 Cartão:</b> cai em até 2 dias úteis — fica em “a receber” até liberar.</p>
  ${moneyNote()}
  <label>Valor do saque (R$)</label><input id="wd-amount" type="number" min="1" step="0.01" placeholder="Ex.: 100,00">
  <label>Chave Pix</label><input id="wd-pix" placeholder="CPF, e-mail, telefone ou chave aleatória">
  <button class="btn btn-green" onclick="A.withdraw()">Solicitar saque via Pix</button>
  <p class="small muted">O pedido vai para a Gestora aprovar e pagar — não é saque instantâneo.</p>
  ${(w.withdrawRequests||[]).length?'<h3>Meus pedidos de saque</h3>'+w.withdrawRequests.slice(0,8).map(r=>`<div class="kv"><span>${dt(r.createdAt)} · ${esc(r.status)}</span><b>${BRL(r.amount)}</b></div>${r.note?'<p class="small muted">'+esc(r.note)+'</p>':''}`).join(''):''}
  <h3>Extrato</h3>
  ${(w.entries||[]).slice(0,15).map(e=>`<div class="kv"><span>${esc(e.type==='withdraw'?'Saque':e.kind==='tip'?'💝 Gorjeta (100% sua)':'Recebimento')} · ${dt(e.createdAt)}${e.note?'<br><span class="small muted">'+esc(e.note)+'</span>':''}</span><b>${e.type==='withdraw'?'-':'+'} ${BRL(e.amount)} <span class="pill grey">${e.status==='pending'?'⏳ a receber':e.status==='available'?'✅ disponível':esc(e.status||'')}</span>${payMethodEntryLabel(e)}</b></div>`).join('') || '<p class="muted small">Sem movimentações.</p>'}
  </div>`;
  h += savedCardAccountHtml();
  if (!isCleanerUser(A.user)) h += `<div class="card"><h3>📄 Certificado</h3>
  <div class="kv"><span>Status</span><b>${esc(c.certReview || A.user.certReview || '—')}</b></div>
  ${c.renewalDeadline ? `<div class="kv"><span>Prazo de renovação</span><b>${dt(c.renewalDeadline)}</b></div><div class="kv"><span>Dias restantes</span><b>${c.daysLeft!=null?c.daysLeft:'—'}</b></div>` : ''}
  ${A.user.certPhoto ? `<img class="preview" src="${esc(A.user.certPhoto)}" alt="Certificado">` : ''}
  <label>Enviar novo certificado (foto)</label><input type="file" accept="image/*" id="acc-cert">
  <button class="btn btn-blue btn-sm" onclick="A.uploadCert()">Enviar novo certificado</button>
  <p class="small muted">Ao enviar, o certificado volta para conferência da Gestora.</p></div>`;
  h += `<div class="card"><h3>🛡️ Atestado de bons antecedentes</h3>
  <div class="kv"><span>Status</span><b>${A.user.backgroundCheck && A.user.backgroundCheck.dataUrl ? 'Enviado' : 'Falta enviar'}</b></div>
  ${backgroundCheckPreviewHtml(A.user.backgroundCheck, 'A.openOwnBackgroundCheck()')}
  <label>${A.user.backgroundCheck && A.user.backgroundCheck.dataUrl ? 'Enviar outro atestado (foto ou PDF)' : 'Enviar atestado (foto ou PDF)'}</label>
  <input type="file" accept="image/*,application/pdf,.pdf" id="acc-background-check">
  <button class="btn btn-blue btn-sm" onclick="A.uploadBackgroundCheck()">Enviar atestado</button>
  <p class="small muted">Tire no site da Polícia Civil. <a href="https://www.mg.gov.br/servico/obter-o-atestado-de-antecedentes-criminais" target="_blank" rel="noopener">Abrir o serviço oficial de Minas Gerais</a>. Só você e a Gestora veem este documento.</p></div>`;
  h += accountPhotoCardHtml();
  h += securityQuestionCardHtml();
  h += `<div class="card"><h3>👩👨 Você é mulher ou homem?</h3>
  ${A.user.sex ? `<div class="kv"><span>Cadastrado</span><b>${A.user.sex==='female'?(isCleanerUser(A.user)?'👩 Mulher — faxineira':'👩 Mulher — cuidadora'):(isCleanerUser(A.user)?'👨 Homem — faxineiro':'👨 Homem — cuidador')}</b></div>` : '<div class="cert-banner renewal"><b>Falta informar.</b> A família pode escolher cuidadora mulher ou cuidador homem e o app chama primeiro quem ela escolheu. Sem informar, você só recebe quando o pedido abrir para todos.</div>'}
  <div class="seg seg-shift">
    <button type="button" class="${A.user.sex==='female'?'on':''}" onclick="A.saveSex('female')"><span>👩 Sou mulher</span></button>
    <button type="button" class="${A.user.sex==='male'?'on':''}" onclick="A.saveSex('male')"><span>👨 Sou homem</span></button>
  </div></div>`;
  h += `<div class="card"><h3>Meus dados</h3>
  <div class="kv"><span>Nome</span><b>${esc(A.user.name||'')}</b></div>
  <div class="kv"><span>E-mail</span><b>${esc(A.user.email||'')}</b></div>
  <div class="kv"><span>${isCleanerUser(A.user)?'Tempo de faxina':'Tempo de cuidador(a)'}</span><b>${A.user.experienceYears!=null ? A.user.experienceYears + ' ano(s)' : '—'}</b></div></div>`;
  if ((c.certReview||A.user.certReview)==='blocked') {
    h += `<div class="cert-banner blocked"><b>⛔ Conta bloqueada.</b> Envie um certificado válido acima para solicitar nova conferência.</div>`;
  }
  return h;
}
A.saveSex = async function(sex){
  try { const data = await api('POST','/me/sex',{sex}); A.user = data.user || A.user; A.msg = '✅ Salvo! Agora você entra na primeira chamada quando a família escolher ' + (sex==='female'?'cuidadora mulher':'cuidador homem') + '.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.withdraw = async function(){
  const amount = Number(($('#wd-amount')||{}).value || 0);
  const pixKey = (($('#wd-pix')||{}).value || '').trim();
  if (!amount || amount <= 0) { A.err='Informe o valor do saque.'; render(); return; }
  if (!pixKey) { A.err='Informe sua chave Pix.'; render(); return; }
  try { const r=await api('POST','/wallet/withdraw-request',{amount, pixKey}); A.wallet = await api('GET','/wallet'); A.msg=r.note||'Pedido de saque enviado para a Gestora.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.uploadCert = async function(){
  const inp = $('#acc-cert'); if (!inp || !inp.files[0]) { A.err='Escolha a foto do certificado.'; render(); return; }
  try { const dataUrl = await documentFileToDataURL(inp.files[0],'certificado de cuidador(a)'); const data=await api('POST','/me/certificate',{photo:dataUrl}); A.user=data.user||A.user; A.certInfo = await api('GET','/caregiver/me'); A.msg='Certificado conferido e salvo.'; render(); } catch(e){ A.err=e.message; render(); }
};
A.openOwnBackgroundCheck = function(){
  const bg = A.user && A.user.backgroundCheck;
  if (bg && bg.dataUrl) openDataUrlFile(bg.dataUrl, bg.name);
};
A.uploadBackgroundCheck = async function(){
  const inp = $('#acc-background-check');
  if (!inp || !inp.files[0]) { A.err='Escolha a foto ou o PDF do atestado de bons antecedentes.'; render(); return; }
  try {
    const file = inp.files[0];
    const dataUrl = await documentFileToDataURL(file,'atestado de bons antecedentes');
    const data = await api('POST','/me/background-check',{dataUrl, name:file.name});
    A.user = data.user || A.user;
    if (A.user.role==='caregiver') A.certInfo = await api('GET','/caregiver/me');
    if (['courier','driver'].includes(A.user.role)) await reloadDelivery();
    A.msg='Atestado conferido e salvo.';
    render();
  } catch(e){ A.err=e.message; render(); }
};

/* ---------- Plantão Prime (central completa) ---------- */
const PRIME_CATS = [
 ['🚨 Emergência e ajuda', [
   ['emergencias','🚨','Emergências','O que fazer nas 8 situações graves'],
   ['assistente','🤖','Assistente IA','Pergunte sobre cuidados'],
   ['emocional','💙','Apoio emocional','Conversa por voz, sem julgamento'],
   ['tradutor','🩺','Tradutor de sintomas','Entenda o que os sintomas podem indicar'],
   ['leitor','💊','Leitor de receitas','Foto da receita explicada em voz e texto'],
 ]],
 ['📋 No plantão', [
   ['relatorios','📋','Relatórios','Registro do plantão para a família'],
   ['relatorio_voz','🎙️','Relatório por voz','Fale e vira texto salvo'],
   ['sinais','❤️','Sinais vitais','Pressão, pulso, temperatura e mais'],
   ['checklist','✅','Checklist','Rotina do plantão item a item'],
   ['passagem','🔁','Passagem de plantão','Resumo para quem assume depois'],
   ['ficha','🪪','Ficha do idoso','Dados, remédios e contatos'],
   ['medicacao','💊','Medicação','Horários com alarme falante'],
   ['posicao','🔄','Mudança de posição','Alarme de 2 em 2 horas'],
 ]],
 ['🧡 Cuidados do dia a dia', [
   ['hidratacao','💧','Hidratação','Copos de água do dia'],
   ['pele','🧴','Integridade da pele','Vermelhidão, feridas e prevenção'],
   ['fraldas','🧷','Fraldas e eliminações','Trocas, urina e fezes'],
   ['alimentacao','🍽️','Alimentação','Refeições e aceitação'],
   ['casa_segura','🏠','Casa segura','Riscos de queda e ajustes'],
   ['exercicios','🏃','Exercícios e mobilidade','Movimentos seguros do dia'],
   ['estoque','📦','Estoque domiciliar','O que tem e o que falta'],
 ]],
 ['📚 Aprender', [
   ['biblioteca','📚','Biblioteca / apostila','Guias de cuidado'],
   ['aprender','🎓','Aprender','Lições rápidas da profissão'],
   ['dicionario','📖','Dicionário da saúde','Termos explicados simples'],
 ]],
 ['🌟 Minha vida de cuidadora', [
   ['escala','🗓️','Minha escala','Meus plantões e compromissos'],
   ['consultas','🩺','Consultas','Consultas e exames do idoso'],
   ['financeiro','💰','Financeiro','Ganhos, gastos e metas'],
   ['avaliacoes','⭐','Avaliações','O que as famílias disseram'],
   ['desenvolvimento','📈','Meu desenvolvimento','Metas e conquistas'],
   ['comunidade','👥','Comunidade','Converse com outras cuidadoras'],
   ['carteirinha','🪪','Carteirinha','Sua identificação profissional'],
 ]],
];
const PRIME_TOOLS = {};
PRIME_CATS.forEach(([,tools])=>tools.forEach(([id,icon,name,desc])=>PRIME_TOOLS[id]={id,icon,name,desc}));
const PF = {
 relatorios:[['idoso','Nome do idoso','text'],['texto','Relatório do plantão','textarea']],
 relatorio_voz:[['texto','Relatório ditado (toque no microfone ou escreva)','textarea']],
 passagem:[['para','Passando para quem','text'],['resumo','Resumo: como foi, remédios, intercorrências','textarea']],
 ficha:[['nome','Nome do idoso','text'],['idade','Idade','text'],['doencas','Doenças / condições','textarea'],['remedios','Remédios em uso','textarea'],['alergias','Alergias','text'],['contato','Contato da família','text'],['obs','Observações','textarea']],
 medicacao:[['remedio','Remédio','text'],['dose','Dose (ex.: 1 comprimido)','text'],['horario','Horário','time'],['obs','Observação','text']],
 posicao:[['posicao','Nova posição (ex.: lado esquerdo)','text'],['obs','Observação da pele','text']],
 hidratacao:[['copos','Copos de água oferecidos','number'],['aceitou','Aceitou bem?','text']],
 pele:[['local','Local observado','text'],['estado','Como está (vermelhidão, ferida…)','textarea']],
 fraldas:[['tipo','Troca / urina / fezes','text'],['aspecto','Aspecto e quantidade','text']],
 alimentacao:[['refeicao','Refeição','text'],['comeu','Comeu quanto?','text'],['obs','Engasgo ou dificuldade?','text']],
 casa_segura:[['risco','Risco encontrado','text'],['ajuste','O que foi ajustado','textarea']],
 exercicios:[['exercicio','Exercício feito','text'],['tempo','Tempo / repetições','text']],
 estoque:[['item','Item','text'],['qtd','Quantidade em casa','text'],['falta','Precisa comprar?','text']],
 escala:[['data','Data','date'],['compromisso','Plantão / compromisso','text'],['local','Local','text']],
 consultas:[['data','Data','date'],['medico','Médico / exame','text'],['local','Local','text'],['obs','Preparo / observação','text']],
 financeiro:[['tipo','Ganho ou gasto','text'],['valor','Valor (R$)','number'],['descricao','Descrição','text']],
 desenvolvimento:[['meta','Meta / conquista','text'],['progresso','Como está indo','textarea']],
 comunidade:[['texto','Sua mensagem para a comunidade','textarea']],
};
const EMERGENCIAS = [
 ['Queda','Não levante de uma vez. Veja se está consciente, se sangra ou sente dor forte. Dor forte, deformidade ou desmaio: ligue 192 e não mova.'],
 ['Falta de ar','Sente o idoso, afrouxe roupas, mantenha calma e ligue 192. Se tiver bombinha prescrita, ajude a usar.'],
 ['Dor no peito','Pare tudo, sente o idoso e ligue 192 imediatamente. Não dê remédio por conta própria.'],
 ['Desmaio','Deite de costas, eleve as pernas se não houver ferimento, afrouxe roupas e ligue 192 se não acordar em 1 minuto.'],
 ['Sangramento','Pressione o local com pano limpo sem parar. Sangramento que não para: 192.'],
 ['Febre alta','Meça, ofereça água, pano úmido na testa. Acima de 38,5°C, confusão ou calafrios: avise a família e procure atendimento.'],
 ['Engasgo','Se tosse, incentive tossir. Se não respira nem fala: manobra de Heimlich se souber e ligue 192.'],
 ['Confusão súbita','Pode ser infecção ou AVC. Boca torta, fala enrolada ou fraqueza de um lado: ligue 192 na hora — tempo é cérebro.'],
];
const DICIONARIO = [['Acamado','Pessoa que fica na cama e precisa de ajuda para tudo.'],['Aspiração','Comida ou líquido indo para o pulmão; risco de pneumonia.'],['Bradicardia','Coração batendo devagar, abaixo de 60 por minuto.'],['Decúbito','Posição deitada; mudança de decúbito é virar o idoso.'],['Disfagia','Dificuldade para engolir.'],['Edema','Inchaço por acúmulo de líquido, comum nas pernas.'],['Escara / lesão por pressão','Ferida causada por ficar muito tempo na mesma posição.'],['Glicemia','Quantidade de açúcar no sangue.'],['Hipertensão','Pressão alta.'],['Hipotensão','Pressão baixa.'],['Saturação','Oxigênio no sangue; normal geralmente 95% ou mais.'],['Sonda','Tubo para alimentação ou urina.'],['Taquicardia','Coração acelerado, acima de 100 por minuto em repouso.']];
const LICOES = [['Virar o idoso acamado','Use o lençol para puxar, dobre os joelhos dele, vire em bloco a cada 2 horas e confira a pele.'],['Banho no leito','Água morna, privacidade, comece pelo rosto e termine pela região íntima, secando bem as dobras.'],['Prevenir queda','Calçado fechado, caminho livre, luz acesa à noite e apoio ao levantar devagar.'],['Comunicação com a família','Registre tudo no relatório: remédios, refeições, humor e qualquer mudança.'],['Seu valor profissional','Pontualidade, registro e carinho são o que faz a família chamar você de novo.']];
function primeSpeak(text){ try{ speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(text); u.lang='pt-BR'; speechSynthesis.speak(u);}catch(e){} }
function primeSpeakIdx(kind,i){
  const src = kind==='emerg' ? EMERGENCIAS : kind==='licoes' ? LICOES : null;
  if (src && src[i]) return primeSpeak(src[i][0]+'. '+src[i][1]);
  const it = (A.primeLib||[])[i]; if (it) primeSpeak(it.title+'. '+it.text);
}
function primeEntryText(e){ const d=e.data||{}; return Object.entries(d).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>k+': '+v).join(' · ') || '(sem texto)'; }
function primeRenewHtml(){
  const price=A.settings?A.settings.primePrice:9.90;
  const pay=(A.prime&&A.prime.payment)||null;
  let h=`<div class="card" style="border:2px solid #7c3aed"><h3>✦ Renovar Prime — ${BRL(price)} por 30 dias</h3>
  <p class="small muted"><b>Oportunidade boa, preço em conta.</b> Sem cobrança surpresa: você paga só quando tocar em renovar. Cancelar não cobra nada e trabalhar pelo app continua grátis.</p>
  <button class="btn btn-green" onclick="A.renewPrimePix()">Pagar ${BRL(price)} no Pix</button>`;
  if(pay&&pay.pixQrImage) h+=`<img class="preview" alt="QR Code Pix do Prime" src="data:image/png;base64,${pay.pixQrImage}">`;
  if(pay&&pay.pixPayload) h+=`<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(pay.pixPayload)}</textarea>
  <button class="btn btn-green" onclick="A.checkPrime()">Já paguei — conferir</button>`;
  if(pay&&pay.pixQrError) h+=`<p class="small" style="color:#b91c1c">QR Pix ainda não gerado: ${esc(pay.pixQrError)} Toque em pagar no Pix de novo ou use cartão.</p>`;
  if(pay&&pay.declineReason) h+=`<p class="small" style="color:#b91c1c">❌ Cartão negado: ${esc(pay.declineReason)}</p>`;
  h+=cardFormHtml('prime-card','prime',A.user.id,price)+`</div>`;
  return h;
}
function viewPrime(){
  const p=A.prime||{}; const active=!!p.active;
  const price=A.settings?A.settings.primePrice:9.90;
  let h=`<h1>✦ Plantão Prime</h1>${banner()}
  <div class="samu"><div style="font-size:14px">🚨 Risco de vida? Não use o site. Ligue já — SAMU</div><a href="tel:192">192</a><div style="font-size:12px">Grátis, sempre — com ou sem Prime. Apoio emocional: CVV <b>188</b>.</div></div>`;
  if(!active){
    const trialAvailable=p.trialAvailable!==false&&!p.trialUsedAt;
    h+=`<div class="banner-prime"><h3>✦ Plantão Prime — ${BRL(price)}/mês</h3>
    <p><b>Oportunidade boa: preço em conta!</b> ${trialAvailable?'<b>5 dias grátis.</b> ':''}O app para trabalhar é gratuito; o Prime é opcional e traz as ferramentas abaixo.</p>
    ${trialAvailable?`<label style="color:#fff">Pagamento depois do teste</label><div class="seg">${[['pix','Pix'],['card','Cartão']].map(([m,l])=>`<button class="${(A.primeMethod||'pix')===m?'on':''}" onclick="A.primeMethod='${m}';render()">${l}</button>`).join('')}</div>
    <button class="btn" onclick="A.subscribePrime()">Começar teste grátis de 5 dias</button>`:`<p>Seus dias grátis já foram usados. Renove por ${BRL(price)} e use por mais 30 dias.</p>`}</div>${moneyNote()}`;
    if(!trialAvailable) h+=primeRenewHtml();
    PRIME_CATS.forEach(([cat,tools])=>{ h+=`<h2>${cat}</h2><div class="prime-grid">`+tools.map(([id,icon,name,desc])=>`<button class="prime-tool locked-tool" onclick="A.msg='Assine o Prime para usar ${esc(name)}. Trabalhar pelo app continua grátis.';render()"><span class="pt-icon">${icon}</span><b>${name} 🔒</b><small>${desc}</small></button>`).join('')+`</div>`; });
    return h;
  }
  if(A.primeTool && PRIME_TOOLS[A.primeTool]) return h+viewPrimeTool(A.primeTool);
  h+=`<div class="cert-banner ok">✦ Prime ativo${p.inPaid&&p.paidUntil?' — pago até '+dt(p.paidUntil):(p.trialEndsAt?' — teste grátis até '+dt(p.trialEndsAt):'')}${p.cancelledAt?' · cancelado, sem nova cobrança':''}. Toque numa ferramenta:</div>`;
  PRIME_CATS.forEach(([cat,tools])=>{ h+=`<h2>${cat}</h2><div class="prime-grid">`+tools.map(([id,icon,name,desc])=>`<button class="prime-tool" onclick="A.openPrimeTool('${id}')"><span class="pt-icon">${icon}</span><b>${name}</b><small>${desc}</small></button>`).join('')+`</div>`; });
  h+=primeRenewHtml();
  h+=`<button class="btn btn-ghost" onclick="A.cancelPrime()">Cancelar Prime</button>`;
  return h;
}
function primeEntriesList(tool){
  if(!A.primeEntries.length) return '<p class="muted">Nenhum registro ainda. Salve o primeiro acima.</p>';
  return A.primeEntries.map(e=>`<div class="card"><p>${esc(primeEntryText(e))}</p><div class="small muted">${e.authorName?esc(e.authorName)+' · ':''}${dt(e.createdAt)}</div>${e.mine!==false?`<button class="btn btn-ghost btn-sm" onclick="A.delPrimeEntry('${e.id}')">Apagar</button>`:''}</div>`).join('');
}
function primeForm(tool){
  const fields=PF[tool]||[['texto','Registro','textarea']];
  let h=fields.map(([k,label,type])=> type==='textarea'
    ? `<label>${label}</label><textarea data-pf="${k}" id="pf-${k}"></textarea>`
    : `<label>${label}</label><input data-pf="${k}" id="pf-${k}" type="${type}">`).join('');
  if(tool==='relatorio_voz'||tool==='comunidade') h+=`<button class="btn btn-ghost" onclick="A.primeDictate('pf-texto')">🎙️ Falar em vez de escrever</button>`;
  h+=`<button class="btn btn-blue" onclick="A.savePrimeForm('${tool}')">Salvar</button>`;
  return h;
}
function viewPrimeTool(id){
  const t=PRIME_TOOLS[id];
  let h=`<button class="btn btn-ghost btn-sm" onclick="A.openPrimeTool(null)">← Todas as ferramentas</button><h2>${t.icon} ${t.name}</h2><p class="muted">${t.desc}</p>`;
  if(id==='emergencias'){
    h+=EMERGENCIAS.map(([n,txt],i)=>`<div class="card red"><h3>🚨 ${n}</h3><p>${txt}</p><button class="btn btn-ghost btn-sm" onclick="primeSpeakIdx('emerg',${i})">🔊 Ouvir</button></div>`).join('');
  } else if(id==='assistente'){
    h+=`<label>Sua pergunta</label><textarea id="prime-q" placeholder="Ex.: como virar um idoso acamado com segurança?"></textarea>
    <button class="btn btn-ghost" onclick="A.primeDictate('prime-q')">🎙️ Falar a pergunta</button>
    <button class="btn btn-blue" onclick="A.askPrime()">Perguntar</button><div id="prime-answer"></div>
    <p class="small muted">Respostas por regras de cuidado seguro (IA real ainda não conectada). Emergência: 192.</p>`;
  } else if(id==='emocional'){
    h+=`<p>Converse comigo. Não sou psicólogo; em crise ligue <b>188 (CVV)</b>, grátis 24h.</p>
    <label>Como você está?</label><textarea id="emo-q" placeholder="Fale ou escreva como está se sentindo…"></textarea>
    <button class="btn btn-ghost" onclick="A.primeDictate('emo-q')">🎙️ Falar</button>
    <button class="btn btn-blue" onclick="A.askEmotional()">Conversar</button><div id="emo-answer"></div>`;
  } else if(id==='tradutor'){
    h+=`<label>Descreva os sintomas</label><textarea id="sint-q" placeholder="Ex.: febre, tosse e cansaço desde ontem"></textarea>
    <button class="btn btn-blue" onclick="A.translateSymptoms()">Explicar sintomas</button><div id="sint-answer"></div>
    <p class="small muted">Explicação informativa, sem diagnóstico. Sintoma grave: 192.</p>`;
  } else if(id==='leitor'){
    h+=`<label>Foto da receita</label><input type="file" accept="image/*" id="receita-foto" onchange="A.readPrescription(this)">
    <div id="receita-preview"></div>
    <label>Texto da receita (confira e corrija)</label><textarea id="receita-texto" placeholder="O texto lido aparece aqui; se a foto estiver difícil, escreva o que está na receita"></textarea>
    <button class="btn btn-blue" onclick="A.explainPrescription()">Explicar e ouvir</button><div id="receita-answer"></div>
    <p class="small muted">Leitura automática no aparelho (pode errar letra difícil) — sempre confira com a receita original. Dúvida de dose: pergunte à família/farmacêutico.</p>`;
  } else if(id==='sinais'){
    h+=`<div class="row"><div><label>Pressão (ex.: 120/80)</label><input data-pf="pressao" id="pf-pressao"></div><div><label>Pulso (bpm)</label><input data-pf="pulso" type="number" id="pf-pulso"></div></div>
    <div class="row"><div><label>Temperatura (°C)</label><input data-pf="temperatura" type="number" step="0.1" id="pf-temperatura"></div><div><label>Saturação (%)</label><input data-pf="saturacao" type="number" id="pf-saturacao"></div></div>
    <div class="row"><div><label>Glicemia (mg/dL)</label><input data-pf="glicemia" type="number" id="pf-glicemia"></div><div><label>Respiração (/min)</label><input data-pf="respiracao" type="number" id="pf-respiracao"></div></div>
    <div id="sinais-alerta"></div><button class="btn btn-blue" onclick="A.saveVitals()">Salvar sinais vitais</button><h3>Histórico</h3>`+primeEntriesList(id);
  } else if(id==='checklist'){
    h+=(A.primeChecklist.length?A.primeChecklist.map((it,i)=>`<label class="card" style="display:block;cursor:pointer"><input type="checkbox" style="width:auto;margin-right:8px" ${it.done?'checked':''} onchange="A.toggleChecklist(${i},this.checked)"> ${esc(it.title||it.label||it.text)}</label>`).join(''):'<p class="muted">Carregando…</p>')
    +`<label>Novo item</label><input id="check-new" placeholder="Ex.: trocar fralda às 15h"><button class="btn btn-blue" onclick="A.addChecklistItem()">Adicionar item</button>
    <button class="btn btn-ghost" onclick="A.resetChecklist()">Desmarcar tudo (novo plantão)</button>`;
  } else if(id==='biblioteca'){
    h+=A.primeLib.length?A.primeLib.map((it,i)=>`<div class="card"><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p><button class="btn btn-ghost btn-sm" onclick="primeSpeakIdx('lib',${i})">🔊 Ouvir</button></div>`).join(''):'<p class="muted">Carregando…</p>';
  } else if(id==='aprender'){
    h+=LICOES.map(([n,txt],i)=>`<div class="card"><h3>🎓 ${n}</h3><p>${txt}</p><button class="btn btn-ghost btn-sm" onclick="primeSpeakIdx('licoes',${i})">🔊 Ouvir</button></div>`).join('');
  } else if(id==='dicionario'){
    h+=`<label>Buscar termo</label><input id="dic-q" placeholder="Ex.: saturação" oninput="A.filterDictionary(this.value)"><div id="dic-list">`
      +DICIONARIO.map(([n,txt])=>`<div class="card"><b>${n}</b><p>${txt}</p></div>`).join('')+`</div>`;
  } else if(id==='medicacao'){
    h+=primeForm(id)+`<p class="small muted">Ao salvar com horário, o alarme falante fica armado neste aparelho enquanto o app estiver aberto/minimizado.</p><h3>Remédios registrados</h3>`+primeEntriesList(id);
  } else if(id==='posicao'){
    h+=`<div class="card"><h3>⏰ Próxima mudança</h3><p id="posicao-countdown">${A.posicaoNext?'Faltam '+Math.max(0,Math.round((A.posicaoNext-Date.now())/60000))+' min':'Nenhum alarme armado.'}</p>
    <button class="btn btn-blue" onclick="A.startPositionTimer()">Começar contagem de 2 horas</button></div>`+primeForm(id)+`<h3>Histórico</h3>`+primeEntriesList(id);
  } else if(id==='relatorios'){
    h+=`<button class="btn btn-ghost" onclick="A.goTab('reports')">Ver relatórios dos plantões</button>`+primeForm(id)+`<h3>Registros</h3>`+primeEntriesList(id);
  } else if(id==='escala'){
    const up=(A.mine||[]).filter(o=>['accepted','arrived','in_progress'].includes(o.status));
    h+=`<h3>Plantões aceitos</h3>`+(up.length?up.map(o=>`<div class="card"><b>${esc((o.elder&&o.elder.name)||'Idoso')}</b><p>${o.duration}h · ${esc(o.address||o.hospital||'')} · ${esc(o.date||'')}</p></div>`).join(''):'<p class="muted">Nenhum plantão aceito agora.</p>')
      +primeForm(id)+`<h3>Compromissos</h3>`+primeEntriesList(id);
  } else if(id==='financeiro'){
    const w=A.wallet||{available:0,pending:0};
    h+=`<div class="card"><p>Carteira no app: <b>${BRL(w.available)}</b> disponível · ${BRL(w.pending)} a liberar</p></div>`+primeForm(id)+`<h3>Lançamentos</h3>`+primeEntriesList(id);
  } else if(id==='avaliacoes'){
    const rated=(A.mine||[]).filter(o=>o.ratings&&o.ratings.familyToCaregiver);
    h+=rated.length?rated.map(o=>`<div class="card"><b>${'★'.repeat(o.ratings.familyToCaregiver.stars)}${'☆'.repeat(5-o.ratings.familyToCaregiver.stars)}</b><p>${esc(o.ratings.familyToCaregiver.comment||'Sem comentário')}</p><div class="small muted">${esc((o.elder&&o.elder.name)||'')}</div></div>`).join(''):'<p class="muted">Ainda sem avaliações. Ao fim de cada plantão a família avalia você aqui.</p>';
  } else if(id==='carteirinha'){
    const u=A.user||{};
    h+=`<div class="carteirinha"><div class="cart-head">CUIDADORA DE IDOSOS<span>CBO 5162-10</span></div>
    <div class="cart-body">${u.photo?`<img src="${esc(u.photo)}" alt="Foto">`:'<div class="cart-nophoto">Sem foto</div>'}
    <div><b>${esc(u.name||'')}</b><p>CPF: ${esc(u.cpf||'—')}</p><p>Experiência: ${u.experienceYears!=null?u.experienceYears+' ano(s)':'—'}</p>
    <p>Registro CuidaGo: ${esc(String(u.id||'').slice(-8).toUpperCase())}</p><p>Validade: enquanto o cadastro estiver ativo</p></div></div>
    <div class="cart-qr" aria-label="QR de verificação">${'▦'.repeat(12)}<small>Verificação pelo cadastro no CuidaGo</small></div></div>
    <p class="small muted">Carteirinha digital do app; não substitui documento oficial.</p>`;
  } else {
    h+=primeForm(id)+`<h3>Registros</h3>`+primeEntriesList(id);
  }
  return h;
}
A.primeMethod='pix';
A.openPrimeTool=async function(id){
  A.primeTool=id; A.err=''; 
  if(id){
    try{
      if(id==='biblioteca'&&!A.primeLib.length) A.primeLib=await api('GET','/prime/library');
      else if(id==='checklist') A.primeChecklist=await api('GET','/prime/checklist');
      else if(PF[id]||['sinais','comunidade'].includes(id)) A.primeEntries=await api('GET','/prime/entries?category='+encodeURIComponent(id));
    }catch(e){ A.err=e.message; }
  }
  render(); window.scrollTo(0,0);
};
A.setPrimeTab=async function(t){ // compat: home checklist button
  if(t==='checklist') return A.openPrimeTool('checklist');
  A.primeTool=null; render();
};
A.savePrimeForm=async function(tool){
  const data={}; document.querySelectorAll('[data-pf]').forEach(el=>{ if(el.value.trim()) data[el.dataset.pf]=el.value.trim(); });
  if(!Object.keys(data).length){ A.err='Preencha pelo menos um campo.'; render(); return; }
  try{
    await api('POST','/prime/entries',{category:tool,data});
    if(tool==='medicacao'&&data.horario) A.armMedicationAlarm(data);
    A.msg='Registro salvo.'; await A.openPrimeTool(tool);
  }catch(e){ A.err=e.message; render(); }
};
A.saveVitals=async function(){
  const data={}; document.querySelectorAll('[data-pf]').forEach(el=>{ if(el.value.trim()) data[el.dataset.pf]=el.value.trim(); });
  if(!Object.keys(data).length){ A.err='Preencha pelo menos um sinal vital.'; render(); return; }
  const alerts=[];
  const temp=parseFloat(data.temperatura), sat=parseFloat(data.saturacao), pulso=parseFloat(data.pulso), glic=parseFloat(data.glicemia);
  if(temp>=38) alerts.push('Febre: avise a família; persistindo ou com confusão, 192.');
  if(sat&&sat<94) alerts.push('Saturação baixa: sente o idoso e ligue 192 se houver falta de ar.');
  if(pulso&&(pulso<50||pulso>110)) alerts.push('Pulso fora do comum: registre e avise a família.');
  if(glic&&(glic<70||glic>250)) alerts.push('Glicemia fora da faixa: siga a orientação médica do idoso e avise a família.');
  data.alerta=alerts.join(' ')||'sem alerta';
  try{ await api('POST','/prime/entries',{category:'sinais',data}); A.msg=alerts.length?('⚠️ '+alerts.join(' ')):'Sinais vitais salvos, sem alerta.'; await A.openPrimeTool('sinais'); }
  catch(e){ A.err=e.message; render(); }
};
A.delPrimeEntry=async function(id){ try{ await api('DELETE','/prime/entries/'+id); await A.openPrimeTool(A.primeTool); }catch(e){ A.err=e.message; render(); } };
A.toggleChecklist=async function(i,done){ if(A.primeChecklist[i])A.primeChecklist[i].done=done; try{ A.primeChecklist=await api('POST','/prime/checklist',{items:A.primeChecklist}); }catch(e){ A.err=e.message; } render(); };
A.addChecklistItem=async function(){ const v=(($('#check-new')||{}).value||'').trim(); if(!v)return; A.primeChecklist.push({title:v,done:false}); try{ A.primeChecklist=await api('POST','/prime/checklist',{items:A.primeChecklist}); }catch(e){ A.err=e.message; } render(); };
A.resetChecklist=async function(){ A.primeChecklist.forEach(it=>it.done=false); try{ A.primeChecklist=await api('POST','/prime/checklist',{items:A.primeChecklist}); }catch(e){} render(); };
A.askPrime=async function(){ const q=(($('#prime-q')||{}).value||'').trim(); if(!q){A.err='Digite sua pergunta.';render();return;}
  try{ const r=await api('POST','/prime/ask',{question:q}); const b=$('#prime-answer'); if(b)b.innerHTML=`<div class="card"><b>Resposta:</b><p>${esc(r.answer)}</p><button class="btn btn-ghost btn-sm" onclick="primeSpeak(document.querySelector('#prime-answer p').textContent)">🔊 Ouvir</button></div>`; }
  catch(e){ A.err=e.message; render(); } };
A.askEmotional=async function(){ const q=(($('#emo-q')||{}).value||'').trim();
  try{ const r=await api('POST','/prime/emotional',{message:q}); const b=$('#emo-answer'); if(b)b.innerHTML='<div class="card"><p>'+esc(r.answer)+'</p></div>'; primeSpeak(r.answer); }
  catch(e){ A.err=e.message; render(); } };
A.translateSymptoms=function(){
  const q=(($('#sint-q')||{}).value||'').toLowerCase(); const out=[];
  if(/febre/.test(q))out.push('Febre pode indicar infecção (urina e pulmão são comuns em idosos). Meça, hidrate e avise a família.');
  if(/tosse|falta de ar|cansa/.test(q))out.push('Tosse/falta de ar pode ser infecção respiratória ou coração. Falta de ar forte: 192.');
  if(/dor.*peito|aperto/.test(q))out.push('Dor no peito é emergência: ligue 192 agora.');
  if(/confus|agitad|delírio|delirio/.test(q))out.push('Confusão súbita em idoso costuma ser sinal de infecção ou AVC. Boca torta/fala enrolada: 192.');
  if(/urina|ardência|ardencia|xixi/.test(q))out.push('Ardência ou mudança na urina pode indicar infecção urinária; avise a família.');
  if(/queda|caiu|tontura/.test(q))out.push('Tontura/queda pode ser pressão, remédio ou desidratação. Não levante de uma vez.');
  if(!out.length)out.push('Anote quando começou, o que mudou e os sinais vitais, e compartilhe com a família. Piorou ou sintoma grave: 192.');
  const b=$('#sint-answer'); if(b)b.innerHTML='<div class="card"><p>'+esc(out.join(' '))+'</p><p class="small muted">Informativo, sem diagnóstico.</p></div>';
  primeSpeak(out.join(' '));
};
A.readPrescription=async function(input){
  const f=input.files&&input.files[0]; if(!f)return;
  const prev=$('#receita-preview'); const url=URL.createObjectURL(f);
  if(prev)prev.innerHTML=`<img class="preview" src="${url}" alt="Receita">`;
  const ta=$('#receita-texto'); if(ta)ta.value='Lendo a foto…';
  try{
    if(!window.Tesseract){ await new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload=res; s.onerror=rej; document.head.appendChild(s); }); }
    const r=await window.Tesseract.recognize(f,'por');
    if(ta)ta.value=(r.data.text||'').trim()||'Não consegui ler. Escreva o que está na receita.';
  }catch(e){ if(ta)ta.value='Leitura automática indisponível agora. Escreva o que está na receita.'; }
};
A.explainPrescription=async function(){
  const txt=(($('#receita-texto')||{}).value||'').trim(); if(!txt){A.err='Leia a foto ou escreva o texto da receita.';render();return;}
  const msg='Receita lida: '+txt+'. Confira remédio, dose e horários com a receita original antes de administrar. Dúvida: família ou farmacêutico.';
  const b=$('#receita-answer'); if(b)b.innerHTML='<div class="card"><p>'+esc(msg)+'</p></div>'; primeSpeak(msg);
  try{ await api('POST','/prime/entries',{category:'leitor',data:{texto:txt}}); }catch(e){}
};
A.primeDictate=function(id){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ A.err='Microfone de ditado não disponível neste navegador. Escreva o texto.'; render(); return; }
  const rec=new SR(); rec.lang='pt-BR'; rec.interimResults=false;
  rec.onresult=e=>{ const el=document.getElementById(id); if(el)el.value=(el.value?el.value+' ':'')+e.results[0][0].transcript; };
  rec.onerror=()=>{ A.err='Não consegui ouvir. Tente de novo ou escreva.'; render(); };
  rec.start(); A.msg='Ouvindo… fale agora.'; 
};
A.armMedicationAlarm=function(data){
  const [hh,mm]=data.horario.split(':').map(Number); const when=new Date(); when.setHours(hh,mm,0,0);
  if(when<=new Date())when.setDate(when.getDate()+1);
  setTimeout(()=>{ primeSpeak('Hora do remédio: '+(data.remedio||'')+' '+(data.dose||'')); try{ if(Notification.permission==='granted')new Notification('💊 Hora do remédio',{body:(data.remedio||'')+' '+(data.dose||'')}); }catch(e){} }, when-Date.now());
};
A.startPositionTimer=function(){
  A.posicaoNext=Date.now()+2*3600000; A.msg='Alarme de mudança de posição armado para daqui a 2 horas.'; render();
  setTimeout(()=>{ primeSpeak('Hora de mudar o idoso de posição.'); try{ if(Notification.permission==='granted')new Notification('🔄 Mudança de posição',{body:'Hora de virar o idoso e conferir a pele.'}); }catch(e){} A.posicaoNext=null; },2*3600000);
};
A.filterDictionary=function(q){
  q=q.toLowerCase(); const list=DICIONARIO.filter(([n,t])=>(n+' '+t).toLowerCase().includes(q));
  const b=$('#dic-list'); if(b)b.innerHTML=list.length?list.map(([n,t])=>`<div class="card"><b>${n}</b><p>${t}</p></div>`).join(''):'<p class="muted">Nenhum termo encontrado.</p>';
};
A.cancelPrime=async function(){ if(!confirm('Cancelar o Prime? Sem nova cobrança. Se já pagou, usa até o fim do período.'))return; try{ const r=await api('POST','/prime/cancel'); A.prime=r; if(!r.active)A.primeTool=null; A.msg=r.message||'Prime cancelado.'; render(); }catch(e){ A.err=e.message; render(); } };
A.renewPrimePix=async function(){ try{ const r=await api('POST','/prime/renew-pix'); A.prime=r; A.msg=r.message; render(); }catch(e){ A.err=e.message; render(); } };
A.checkPrime=async function(){ try{ A.prime=await api('GET','/prime/status'); A.msg=A.prime.active?'✅ Prime ativo.':'Ainda aguardando confirmação do Pix. Confira de novo em alguns segundos.'; render(); }catch(e){ A.err=e.message; render(); } };
A.subscribePrime=async function(){ try{ const r=await api('POST','/prime/subscribe',{method:A.primeMethod||'pix'}); A.prime=r; A.msg=r.message||'Prime ativado! Aproveite os 5 dias grátis.'; render(); }catch(e){ A.err=e.message; try{A.prime=await api('GET','/prime/status');}catch(_){} render(); } };


/* ---------- order detail / shift ---------- */
function stepIndex(st){ return {pending:0, accepted:1, arrived:2, in_progress:3, completed:3}[st] ?? 0; }
function preferredExplanationHtml(name){
  return `<div class="shift-info">⭐ <b>${name?esc(name)+' recebe primeiro':'Seu favorito recebe primeiro'}</b> depois que o pagamento confirmar. Se ele <b>já estiver em outro plantão neste horário</b>, recusar, estiver indisponível ou não responder em <b>30 minutos</b>, o pedido <b>passa automaticamente para outros cuidadores</b>. Você <b>não precisa fazer outro pedido nem pagar de novo</b>.</div>`;
}
function preferredStatusHtml(o){
  if (!o || !o.preferredCaregiverId) return '';
  const name = esc(o.preferredCaregiverName || 'Seu favorito');
  if (o.preferredStatus === 'awaiting_payment' || o.status === 'awaiting_payment') {
    return `<div class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">⭐ Pedido direto para <b>${name}</b>: assim que o pagamento confirmar, ele recebe primeiro. Se estiver em outro plantão, recusar ou não responder em 30 minutos, passa automaticamente para outros cuidadores — sem novo pedido e sem pagar de novo.</div>`;
  }
  if (o.preferredStatus === 'waiting' && o.status === 'pending') {
    return `<div class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">⭐ <b>${name}</b> recebeu primeiro e tem até <b>${o.preferredUntil?hm(o.preferredUntil):'30 minutos'}</b> para aceitar. Se estiver em outro plantão, recusar ou não responder, o pedido passa automaticamente para outros cuidadores.</div>`;
  }
  if (o.preferredStatus === 'released' && o.status === 'pending') {
    const why = { busy:'já estava em outro plantão neste horário', refused:'não pôde aceitar',
      timeout:'não respondeu em 30 minutos', unavailable:'não estava disponível' }[o.preferredReleaseReason] || 'não pôde aceitar';
    return `<div class="cert-banner" style="background:#fff4d6;border:2px solid #d9a400">⭐ <b>${name}</b> ${why}. <b>O pedido já passou automaticamente para outros cuidadores.</b> Você não precisa fazer outro pedido nem pagar de novo.</div>`;
  }
  if (o.preferredStatus === 'accepted') return `<div class="cert-banner ok">⭐ Seu favorito <b>${name}</b> aceitou o plantão.</div>`;
  return '';
}
function medicationStatusHtml(r){
  const map = {
    scheduled:['blue','Agendado'], due:['red','⏰ Hora de dar agora'],
    overdue:['red','⚠️ Ainda não marcado como dado'], given:['green','✅ Dado'],
    missed:['grey','Não marcado'], cancelled:['grey','Cancelado'],
  };
  const m = map[r.status] || ['grey',r.status];
  return `<span class="pill ${m[0]}">${m[1]}</span>`;
}
function medicationRemindersHtml(o){
  const me = A.user || {};
  const isFamily = me.role === 'family';
  const isCaregiver = me.role === 'caregiver';
  const reminders = o.medicationReminders || [];
  if (!isFamily && !isCaregiver) return '';
  if (isCaregiver && o.caregiverId !== me.id && !reminders.length) {
    return o.medicationReminderCount ? `<div class="card"><h3>💊 Remédio</h3><p class="small muted">A família cadastrou ${o.medicationReminderCount} lembrete(s). Os detalhes aparecem depois que você aceitar o plantão.</p></div>` : '';
  }
  let h = `<div class="card" id="medication-box"><h3>💊 Lembrete de remédio <span class="small muted">(opcional)</span></h3>`;
  if (!reminders.length) {
    h += isFamily && !o.readOnlyShare
      ? `<p class="small muted">Se quiser, cadastre medicamento e horário. No horário, o cuidador recebe o aviso e marca como dado. Se não quiser, deixe em branco — não é obrigatório.</p>`
      : `<p class="small muted">Nenhum lembrete de remédio cadastrado para este plantão.</p>`;
  } else {
    h += reminders.map(r=>`<div class="medication-row ${['due','overdue'].includes(r.status)?'due':''}">
      <div><b>${esc(r.medication)}</b>${r.dose?' — '+esc(r.dose):''}<br>
      <span class="small">⏰ ${esc(r.time)} · ${dt(r.scheduledAt)} ${medicationStatusHtml(r)}</span>
      ${r.instructions?`<br><span class="small muted">${esc(r.instructions)}</span>`:''}
      ${r.status==='given'?`<br><span class="small">✅ Marcado como dado por ${esc(r.givenByName||'cuidador(a)')} às ${hm(r.givenAt)}.</span>`:''}
      </div>
      <div>
      ${isCaregiver && o.caregiverId===me.id && ['arrived','in_progress'].includes(o.status) && !['given','cancelled'].includes(r.status)
        ? `<button type="button" class="btn btn-green btn-sm" onclick="A.markMedicationGiven('${o.id}','${r.id}')">✅ Marcar como dado</button>` : ''}
      ${isFamily && !o.readOnlyShare && !['given','cancelled'].includes(r.status) && !['completed','cancelled'].includes(o.status)
        ? `<button type="button" class="btn btn-ghost btn-sm" onclick="A.cancelMedicationReminder('${o.id}','${r.id}')">Cancelar lembrete</button>` : ''}
      </div></div>`).join('');
  }
  if (isFamily && !o.readOnlyShare && !['completed','cancelled','no_caregiver'].includes(o.status)) {
    h += `<h4>Adicionar lembrete</h4>
    <label>Medicamento</label><input id="med-name" placeholder="Ex.: Losartana">
    <div class="row"><div><label>Dose (opcional)</label><input id="med-dose" placeholder="Ex.: 1 comprimido"></div>
    <div><label>Horário</label><input id="med-time" type="time"></div></div>
    <label>Instruções (opcional)</label><input id="med-instructions" placeholder="Ex.: depois do café">
    <button type="button" class="btn btn-blue" onclick="A.addMedicationReminder('${o.id}')">💊 Salvar lembrete de remédio</button>
    <p class="small muted">Confira nome, dose e horário com a receita. O lembrete ajuda a não esquecer, mas não substitui a receita.</p>`;
  }
  return h + `</div>`;
}
A.addMedicationReminder = async function(orderId){
  const reminder = {
    medication: String((document.getElementById('med-name')||{}).value||'').trim(),
    dose: String((document.getElementById('med-dose')||{}).value||'').trim(),
    time: String((document.getElementById('med-time')||{}).value||'').trim(),
    instructions: String((document.getElementById('med-instructions')||{}).value||'').trim(),
  };
  if (!reminder.medication || !reminder.time) { A.err='Escreva o medicamento e escolha o horário do lembrete.'; render(); return; }
  try {
    const r = await api('POST','/orders/'+orderId+'/medication-reminders',{ reminder });
    A.currentOrder = r.order; A.msg = r.note; A.err=''; render();
  } catch(e){ A.err=e.message; render(); }
};
A.cancelMedicationReminder = async function(orderId, reminderId){
  if (!confirm('Cancelar este lembrete de remédio?')) return;
  try {
    const r = await api('POST','/orders/'+orderId+'/medication-cancel',{ reminderId });
    A.currentOrder = r.order; A.msg = r.note; A.err=''; render();
  } catch(e){ A.err=e.message; render(); }
};
A.markMedicationGiven = async function(orderId, reminderId){
  if (!confirm('Você já deu este remédio ao idoso? Marque somente depois de administrar.')) return;
  try {
    const r = await api('POST','/orders/'+orderId+'/medication-given',{ reminderId });
    A.currentOrder = r.order; A.msg = r.note; A.err='';
    try { A.mine = await api('GET','/orders/mine'); } catch(e){}
    render();
  } catch(e){ A.err=e.message; render(); }
};
function viewOrderDetail(){
  const o = A.currentOrder, me = A.user;
  const isCaregiver = me.role === 'caregiver';
  const isFamily = me.role === 'family';
  const active = ['accepted','arrived','in_progress'].includes(o.status);
  let h = `<button class="btn btn-ghost btn-sm" onclick="A.backToApp()">← Voltar</button><h1>${isCleaning(o)?'🧹 Faxina · '+cleaningSizeLabel(o.cleaningSize):'Plantão '+placeLabel(o.place)+' · '+o.duration+'h'}</h1>${banner()}${isFamily?paymentResultBanner(o.payment,'Pagamento liberado — chamado liberado'):''}${statusPill(o.status)}${isCaregiver?payMethodBanner(o.paymentMethod,'plantao'):''}`;
  // 4-step tracking
  const steps = ['Confirmado','A caminho','Chegou','Em andamento'];
  const idx = o.status==='pending' ? 0 : stepIndex(o.status);
  h += `<div class="steps">` + steps.map((s,i)=>`<div class="step ${i<=idx && o.status!=='pending' || (o.status==='pending'&&i===0) ? 'done':''}">${s}</div>`).join('') + `</div>`;
  h += `<div class="card">
    ${isCleaning(o)?`<div class="kv"><span>Serviço</span><b>🧹 Faxina · ${cleaningSizeLabel(o.cleaningSize)}</b></div>
    <div class="kv"><span>Data / chegada</span><b>${esc((o.date||'').split('-').reverse().join('/'))} · ${esc((o.arrivalTime||'').replace(':00','h'))}</b></div>
    ${o.observation?`<div class="kv"><span>Observação</span><b>${esc(o.observation)}</b></div>`:''}`
    :`<div class="kv"><span>Idoso(a)</span><b>${esc(o.elder && o.elder.name || '—')}${o.elder && o.elder.age ? ' · ' + o.elder.age + ' anos' : ''}</b></div>
    <div class="kv"><span>Nível</span><b>${o.level ? levelLabel(o.level) : '— (hospital)'}</b></div>`}
    <div class="kv"><span>Endereço</span><b>${esc(o.address ? [o.address.street, o.address.number, o.address.neighborhood, o.address.city].filter(Boolean).join(', ') : '—')}</b></div>
    ${o.hospital ? `<div class="kv"><span>Hospital</span><b>${esc([o.hospital.name,o.hospital.sector,o.hospital.floor,o.hospital.bed].filter(Boolean).join(' · ')||'—')}</b></div>` : ''}
    ${o.elder && o.elder.notes ? `<div class="kv"><span>Observações</span><b>${esc(o.elder.notes)}</b></div>` : ''}
    <div class="kv"><span>Pagamento</span><b>${o.paymentMethod==='pix'?'Pix':'Cartão'}</b></div>
    ${o.dynamicAmount>0 ? `<div class="kv"><span>Valor de tabela</span><b>${BRL(o.baseTotal)}</b></div><div class="kv"><span>📈 ${esc((o.dynamicApplied||[]).map(x=>x.label+(x.hours?' '+String(x.hours).replace('.',',')+'h (+'+x.pct+'% nessas horas)':'')).join(', ')||'Acréscimo')}</span><b>+ ${BRL(o.dynamicAmount)}</b></div>` : ''}
    ${o.listTotal!=null && o.discountAmount>0 ? `<div class="kv"><span>Valor do plantão</span><b>${BRL(o.listTotal)}</b></div><div class="kv"><span>${esc(o.discountLabel||'Desconto')}</span><b>− ${BRL(o.discountAmount)}</b></div>` : ''}
    <div class="kv"><span>Total ${isCleaning(o)?'da faxina':'do plantão'} ${o.voucherId?'(voucher grátis)':''}</span><b>${BRL(o.total)}</b></div>
    ${isFamily?creditSummaryHtml(o.total,o.creditApplied||0,'Total do plantão'):''}
    ${o.caregiverName ? `<div class="kv"><span>${isCleaning(o)?'Faxineiro(a)':'Cuidador(a)'}</span><b>${esc(o.caregiverName)}${verifiedBadge(o.caregiverVerified)}</b></div>` : ''}
    ${o.preferredCaregiverId ? `<div class="kv"><span>Pedido direto</span><b>⭐ ${esc(o.preferredCaregiverName||'favorito')}</b></div>` : ''}
    ${o.caregiverSexPreference&&o.caregiverSexPreference!=='any' ? `<div class="kv"><span>Preferência</span><b>${o.caregiverSexPreference==='female'?'👩 Cuidadora mulher':'👨 Cuidador homem'}${o.sexPreferenceStatus==='waiting'?' · chamando primeiro':o.sexPreferenceStatus==='released'?' · aberto também para o outro sexo':''}</b></div>` : ''}
    ${o.split && !isFamily ? `<div class="kv"><span>${isCleaning(o)?'Faxineiro(a)':'Cuidador(a)'} recebe (${o.rateSnapshot&&o.rateSnapshot.receiverPct!=null?o.rateSnapshot.receiverPct:(A.settings?(isCleaning(o)?(A.settings.cleaningPct!=null?A.settings.cleaningPct:78):A.settings.caregiverPct):(isCleaning(o)?78:75))}%${o.rateSnapshot?' deste pedido':''})</span><b>${BRL(o.split.caregiver)}</b></div><div class="kv"><span>Prepara Téc (${o.rateSnapshot&&o.rateSnapshot.housePct!=null?o.rateSnapshot.housePct:100-(A.settings?(isCleaning(o)?(A.settings.cleaningPct!=null?A.settings.cleaningPct:78):A.settings.caregiverPct):(isCleaning(o)?78:75))}%${o.rateSnapshot?' deste pedido':''})</span><b>${BRL(o.split.manager)}</b></div>` : ''}
    ${o.endedEarly ? `<div class="kv"><span>Encerramento antecipado</span><b>${esc(o.earlyEndReason||'')}</b></div>` : ''}
  </div>`;
  if (isFamily && active) {
    h += `<div class="card"><h3>✅ ${esc(o.caregiverName||(isCleaning(o)?'Faxineiro(a)':'Cuidador(a)'))} confirmou ${isCleaning(o)?'a faxina':'o plantão'}</h3>
    <p class="muted small">${o.status==='accepted'?'Está a caminho. Acompanhe no mapa — a posição atualiza enquanto ele(a) estiver com o app aberto.':o.status==='arrived'?'Chegou ao endereço.':isCleaning(o)?'Faxina em andamento no endereço.':'Plantão em andamento no endereço.'}</p>`;
    if (o.caregiverLat!=null && o.caregiverLng!=null) {
      const bb=[o.caregiverLng-0.01,o.caregiverLat-0.01,o.caregiverLng+0.01,o.caregiverLat+0.01].join(',');
      h += `<iframe title="Mapa do cuidador chegando" style="width:100%;height:260px;border:0;border-radius:12px" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${bb}&layer=mapnik&marker=${o.caregiverLat},${o.caregiverLng}"></iframe>
      <p class="small muted">Posição atualizada às ${o.caregiverLocAt?hm(o.caregiverLocAt):'—'} · <a href="https://www.openstreetmap.org/?mlat=${o.caregiverLat}&mlon=${o.caregiverLng}#map=16/${o.caregiverLat}/${o.caregiverLng}" target="_blank" rel="noopener">Abrir mapa maior</a></p>`;
    } else h += `<p class="small muted">Aguardando a primeira posição do GPS do cuidador…</p>`;
    h += `</div>`;
  }
  if (isFamily && o.status === 'awaiting_payment') {
    const amt = o.chargeAmount != null ? o.chargeAmount : o.total;
    h += `<div class="card"><h3>💳 Pague para liberar o chamado — ${BRL(amt)}</h3>
    <p class="muted small">O pedido <b>só é enviado aos profissionais depois do pagamento confirmado</b>. Se não conseguir profissional, você escolhe estorno ou crédito no app.</p>`;
    h += paymentDeclinedHtml(o, `A.retryPayment('${o.id}',`);
    if (o.pixUnavailable) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Pix aguardando aprovação do Asaas.</b> O Pix só libera com a conta aprovada, prova de vida feita e chave Pix cadastrada no Asaas. Seu pedido <b>não foi cancelado</b>: pague com cartão agora para liberar o chamado, ou tente o Pix de novo mais tarde.</div>`;
    else if (o.paymentError) h += `<p class="err">${esc(o.paymentError)}</p>`;
    if (o.paymentMethod==='pix' && o.payment && o.payment.chargeId && !o.payment.pixPayload) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>O QR Code Pix ainda não foi gerado pelo Asaas.</b>${o.payment.pixQrError ? ' Motivo: '+esc(o.payment.pixQrError) : ''} Não pague de novo e não precisa entrar no Asaas: toque no botão abaixo para gerar o QR aqui dentro do CuidaGo.</div><button class="btn btn-blue" onclick="A.checkPayment('${o.id}')">📷 Gerar QR Code Pix aqui</button>`;
    if (o.payment && o.payment.pixQrImage) h += `<img class="preview" alt="QR Code Pix" src="data:image/png;base64,${o.payment.pixQrImage}">`;
    if (o.payment && o.payment.pixPayload) h += `<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(o.payment.pixPayload)}</textarea>`;
    h += cardFormHtml('order-card-'+o.id,'order',o.id,amt);
    h += `<p class="muted small">${esc(asaasStatusLabel(o))}</p>` + payCheckHtml(o) + payCheckButton(o);
    if (!o.payment || !o.payment.chargeId) {
      if (o.payment && o.payment.provider==='simulado') h += `<button class="btn btn-ghost" onclick="A.retryPayment('${o.id}')">Confirmar pagamento (teste)</button>`;
      else h += `<button class="btn btn-ghost" onclick="A.retryPayment('${o.id}','pix')">🔁 Tentar Pix</button>`;
    }
    h += `<button class="btn btn-ghost" onclick="A.cancelOrder('${o.id}')">Cancelar pedido</button></div>`;
  } else if (isFamily && o.status === 'expired_unpaid') {
    h += `<div class="card"><h3>⚠️ Este pedido expirou sem confirmação de pagamento</h3>
    <p class="muted small">O prazo de 30 minutos para pagar terminou e o chamado <b>não foi enviado aos cuidadores</b>. Seu pedido <b>não foi apagado</b> — ele fica em <b>Meus pedidos</b>.</p>
    <p class="muted small">${esc(asaasStatusLabel(o))}</p>
    <p class="muted small">Se você já pagou (o cartão pode ter descontado e o Asaas confirmar depois), toque abaixo para conferir. Se confirmar, você escolhe aqui mesmo <b>estorno ou crédito no app</b> de ${BRL(o.total)}. Se não pagou, é só fazer um novo pedido.</p>
    ${payCheckHtml(o)}${payCheckButton(o)}
    <button class="btn btn-blue" onclick="A.goTab('order')">Fazer novo pedido</button></div>`;
  } else if (isFamily && ['pending','no_caregiver'].includes(o.status) && !o.caregiverId) {
    const refundable = o.refundableAmount != null ? o.refundableAmount : o.total;
    h += `<div class="card"><h3>${o.status==='pending' ? isCleaning(o)?'✅ Pago — buscando faxineiro':'✅ Pago — buscando cuidador' : isCleaning(o)?'😔 Não conseguimos faxineiro para esta faxina':'😔 Não conseguimos cuidador para este plantão'}</h3>
    <p class="muted small">${o.status==='pending' ? 'Seu chamado está liberado. Se ninguém aceitar até o horário, ou se você cancelar agora, escolha o que fazer com os '+BRL(refundable)+' pagos:' : 'Escolha o que fazer com os '+BRL(refundable)+' pagos:'}</p>
    ${payCheckHtml(o)}<button class="btn btn-blue" onclick="A.refundChoice('${o.id}','credit')">💰 Ficar com crédito no app (${BRL(refundable)})</button>
    <button class="btn btn-ghost" onclick="A.refundChoice('${o.id}','refund')">↩️ Quero o estorno (${BRL(refundable)})</button></div>`;
  } else if (o.payment && o.payment.status === 'paid') {
    h += `<div class="cert-banner ok">✅ Pagamento confirmado.</div>`;
  } else if (o.payment && ['refunded','credited'].includes(o.payment.status)) {
    h += `<div class="cert-banner ok">${o.payment.status==='credited' ? '💰 Valor ficou como crédito no app para o próximo plantão.' : '↩️ Estorno solicitado — volta pelo mesmo meio de pagamento.'}</div>`;
  }
  if (!isCleaning(o)) { h += preferredStatusHtml(o); h += medicationRemindersHtml(o); }
  // live timer
  if (o.status === 'in_progress' && o.startedAtReal && o.endsAt) {
    const endMs = new Date(o.endsAt).getTime();
    h += `<div class="timer-box"><div class="lbl">${isCleaning(o)?'Faxina em andamento':'Plantão em andamento'}</div><div class="big" data-countdown="${endMs}">--:--:--</div>
    <div class="lbl">Início: ${hm(o.startedAtReal)} · Término exato: ${hm(o.endsAt)} (${dt(o.endsAt)})</div></div>`;
  } else if (o.status === 'completed') {
    h += `<div class="cert-banner ok">✅ ${isCleaning(o)?'Faxina concluída':'Plantão concluído'} em ${dt(o.completedAt || o.endsAt)}.</div>`;
  }
  // caregiver actions
  if (isCaregiver && active && isCleaning(o)) {
    if (o.status==='accepted') h += `<div class="card"><h3>🚗 A caminho</h3><p class="muted small">Vá até o endereço — sua posição é compartilhada com o cliente no mapa. Chegada e início só no local ou a até 300 m (GPS).</p>${caregiverRideHtml(o)}<button class="btn btn-blue" onclick="A.arriveOrder('${o.id}')">Cheguei no local</button><button class="btn btn-ghost btn-sm" onclick="A.withdrawOrder('${o.id}')">Não poderei ir — desistir e chamar outro</button></div>`;
    if (o.status==='arrived') h += `<div class="card"><h3>▶️ Iniciar faxina</h3><p class="muted small">A faxina só inicia no local ou a até 300 m (GPS).</p><button class="btn btn-blue" onclick="A.startShift('${o.id}')">Iniciar faxina</button><button class="btn btn-ghost" onclick="A.recheckGps('${o.id}')">📍 Reverificar GPS</button></div>`;
    if (o.status==='in_progress') h += `<div class="card"><h3>⏹️ Encerrar faxina</h3><p class="muted small">Terminou a limpeza? Encerre aqui — o pagamento cai na sua carteira (Pix imediato; cartão em até 2 dias úteis).</p><button type="button" class="btn btn-red" onclick="A.endShift('${o.id}', '')">Encerrar faxina</button></div>`;
    h += `<button class="btn btn-ghost" onclick="A.openChat('${o.id}')">💬 Conversar com o cliente</button>`;
  }
  if (isCaregiver && active && !isCleaning(o)) {
    h += `<div class="emergency-row">
      <a class="btn-emergency btn-samu" href="tel:192">🚨 SAMU<br><b>192</b><span>risco de vida</span></a>
      <button type="button" class="btn-emergency btn-sos" onclick="document.getElementById('sos-box').scrollIntoView({behavior:'smooth',block:'center'})">🚨 SOS Família<span>liberado a qualquer momento</span></button>
    </div>`;
    if (o.status === 'accepted') {
      h += `<div class="card"><h3>🚗 A caminho</h3><p class="muted small">Vá até o endereço — sua posição é compartilhada com a família no mapa. Chegada e início só na casa ou a até 300 m (GPS).</p>
      <button class="btn btn-blue" onclick="A.arriveOrder('${o.id}')">Cheguei no local</button></div>`;
    }
    if (o.status === 'arrived') {
      const distTxt = A.gpsDist != null ? `Distância ao endereço: <b>${A.gpsDist < 1 ? Math.round(A.gpsDist*1000)+' m' : A.gpsDist.toFixed(2)+' km'}</b>` : 'Distância ainda não verificada.';
      h += `<div class="card"><h3>▶️ Iniciar plantão</h3><p class="muted small">O plantão só inicia na casa ou a até 300 m (GPS). O término é fixo no fim do turno, independente da hora que iniciar — iniciar antes não acaba antes.</p>
      <p>${distTxt}</p>
      <button class="btn btn-blue" id="btn-start-shift" onclick="A.startShift('${o.id}')">Iniciar plantão</button>
      <button class="btn btn-ghost" onclick="A.recheckGps('${o.id}')">📍 Reverificar GPS</button></div>`;
    }
    if (o.status === 'in_progress') {
      const endMs = new Date(o.endsAt).getTime();
      const locked = Date.now() < endMs;
      h += `<div class="card"><h3>⏹️ Encerrar plantão</h3>
      <p class="muted small">Término exato: <b>${hm(o.endsAt)}</b> · falta <b data-countdown="${endMs}">--:--:--</b></p>
      ${locked ? `<button type="button" class="btn btn-red" onclick="A.showEarlyEnd('${o.id}')">Cancelar / encerrar antes do horário (com motivo)</button>` : `<button type="button" class="btn btn-red" onclick="A.endShift('${o.id}', '')">Encerrar plantão</button>`}
      <div id="early-end-box" class="${(A.earlyEnd.open && A.earlyEnd.orderId===o.id) ? '' : 'hidden'}"><label>Motivo do cancelamento / encerramento antecipado (obrigatório)</label><textarea id="early-reason" rows="4" placeholder="Ex.: família pediu para encerrar mais cedo…" oninput="A.earlyEndInput(this)">${(A.earlyEnd.orderId===o.id) ? esc(A.earlyEnd.reason) : ''}</textarea>
      <label style="display:block;margin:8px 0"><input type="checkbox" id="early-not-alone" style="width:auto;margin-right:8px" ${(A.earlyEnd.orderId===o.id && A.earlyEnd.notAlone) ? 'checked' : ''} onchange="A.earlyEndNotAlone(this)">Confirmo que o(a) idoso(a) <b>não está sozinho(a)</b></label>
      <p class="small muted">Ao encerrar antes do horário, a Gestora avalia o motivo, o app cria um pedido substituto imediato e o valor do plantão vai para o próximo cuidador. Você recebe só a taxa de saída.</p>
      <p id="early-end-error" class="err hidden"></p>
      <button type="button" class="btn btn-red" onclick="A.endShift('${o.id}', document.getElementById('early-reason').value, document.getElementById('early-not-alone').checked)">Confirmar encerramento antecipado</button></div></div>`;
      h += `<div class="card" id="vitals-box"><h3>🩺 Registrar sinais vitais</h3>
      <div class="row"><div><label>Pressão</label><input id="v-pressao" placeholder="120/80"></div><div><label>Freq. cardíaca</label><input id="v-fc" inputmode="numeric" placeholder="72"></div></div>
      <div class="row"><div><label>Temperatura °C</label><input id="v-temp" inputmode="decimal" placeholder="36,5"></div><div><label>Saturação %</label><input id="v-sat" inputmode="numeric" placeholder="98"></div></div>
      <div class="row"><div><label>Glicemia</label><input id="v-glic" inputmode="numeric" placeholder="110"></div><div><label>Freq. respiratória</label><input id="v-fr" inputmode="numeric" placeholder="16"></div></div>
      <button class="btn btn-blue btn-sm" onclick="A.sendVitals('${o.id}')">Enviar sinais vitais</button></div>`;
      h += `<div class="card" id="report-box"><h3>📋 Relatório do plantão</h3>
      <label>Descrição geral</label><textarea id="r-desc" placeholder="Como foi o plantão?"></textarea>
      <label>Medicação</label><input id="r-med" placeholder="Remédios dados e horários">
      <label>Alimentação</label><input id="r-alim" placeholder="Refeições e líquidos">
      <label>Higiene</label><input id="r-hig" placeholder="Banho, troca de fralda…">
      <label>Humor / sono</label><input id="r-humor" placeholder="Humor, sono, disposição">
      <label>Ocorrências</label><input id="r-ocor" placeholder="Algo fora do normal?">
      <button class="btn btn-blue" onclick="A.sendReport('${o.id}')">Enviar relatório</button></div>`;
    }
    h += `<div class="card red" id="sos-box"><h3>🚨 SOS Família — liberado a qualquer momento</h3><p class="muted small">Emergência com o idoso? Avise a família agora pelo app, sem mostrar telefone. O SOS fica liberado desde que você aceita o plantão e durante todo o plantão, mesmo se precisar sair da casa para comprar alguma coisa.</p>
    <div class="seg" style="flex-wrap:wrap">${[['queda','Queda'],['falta_de_ar','Falta de ar'],['mal_estar','Mal-estar'],['sangramento','Sangramento'],['outro','Outro']].map(([t,l])=>`<button class="${(A.sosType||'queda')===t?'on':''}" onclick="A.sosDesc=(document.getElementById('sos-desc')||{}).value||'';A.sosType='${t}';render()">${l}</button>`).join('')}</div>
    <label>O que ocorreu? Descreva para a família${(A.sosType==='outro')?' (obrigatório)':''}</label><input id="sos-desc" value="${esc(A.sosDesc||'')}" placeholder="Ex.: caiu no banheiro, está consciente, sem sangramento">
    <button class="btn btn-red" onclick="A.sendSos('${o.id}')">🚨 Enviar SOS para a família</button>
    <p class="small muted">Risco de vida? Ligue <a href="tel:192">192 (SAMU)</a>.</p></div>`;
    h += `<button class="btn btn-ghost" onclick="A.openChat('${o.id}')">💬 Conversar com a família</button>`;
  }
  if (isFamily && active && o.cancelPreview) {
    const cp = o.cancelPreview;
    h += `<div class="card"><h3>❌ Cancelar ${isCleaning(o)?'faxina':'plantão'}</h3>
    ${cp.phase==='antes_chegada'
      ? `<p class="muted small">Cancelando <b>antes do cuidador chegar</b>, você paga só a <b>taxa de atendimento de ${BRL(cp.fee)}</b> (${cp.feePct}% de ${BRL(cp.total)}). Os outros <b>${BRL(cp.refundable)}</b> voltam para você:</p>`
      : `<p class="muted small">Cancelando <b>durante o plantão</b>, você paga o <b>proporcional ao tempo que o cuidador ficou: ${BRL(cp.proportional)}</b> (${cp.elapsedMin} min de ${esc(o.durationLabel||o.duration+'h')}). Os outros <b>${BRL(cp.refundable)}</b> voltam para você:</p>
    <label style="display:block;margin:8px 0"><input type="checkbox" id="fam-cancel-not-alone" style="width:auto;margin-right:8px">Confirmo que o(a) idoso(a) <b>não vai ficar sozinho(a)</b></label>`}
    <button class="btn btn-blue" onclick="A.familyCancel('${o.id}','credit')">💰 Cancelar e ficar com crédito (${BRL(cp.refundable)})</button>
    <button class="btn btn-ghost" onclick="A.familyCancel('${o.id}','refund')">↩️ Cancelar e pedir estorno (${BRL(cp.refundable)})</button></div>`;
  }
  if (isFamily && active) {
    h += `<div class="card"><h3>📍 Acompanhamento</h3><p class="muted small">O(a) cuidador(a) registra os sinais vitais e o relatório aqui e na aba Mensagens.</p>
    <button class="btn btn-ghost" onclick="A.openChat('${o.id}')">💬 Conversar com ${isCleaning(o)?'o(a) faxineiro(a)':'o(a) cuidador(a)'}</button></div>`;
    if (o.vitals && o.vitals.length) h += `<div class="card"><h3>Sinais vitais (ao vivo)</h3>` + o.vitals.map(v=>`<div class="kv"><span>${dt(v.at)}</span><span>PA ${esc(v.pressao||'—')} · FC ${esc(v.freqCardiaca||'—')} · T ${esc(v.temperatura||'—')}°C · Sat ${esc(v.saturacao||'—')}%</span></div>`).join('') + `</div>`;
    if (o.report) h += `<div class="card"><h3>Relatório</h3><p>${esc(o.report.descricao||'')}</p><p class="small muted">Medicação: ${esc(o.report.medicacao||'—')} · Alimentação: ${esc(o.report.alimentacao||'—')} · Higiene: ${esc(o.report.higiene||'—')} · Humor/sono: ${esc(o.report.humorSono||'—')} · Ocorrências: ${esc(o.report.ocorrencias||'—')}</p></div>`;
  }
  if (isFamily && !o.readOnlyShare && !isCleaning(o)) {
    const shares = o.shares || [];
    const sr = (A.shareResult && A.shareResult.orderId===o.id) ? A.shareResult : null;
    h += `<div class="card"><h3>👀 Acompanhamento da família</h3>
    <p class="muted small">Gere um código e envie para outro filho/familiar acompanhar este plantão. Quem entra com o código <b>só vê</b> localização, relatório e sinais vitais — não cancela, não paga e não muda nada.</p>
    ${o.caregiverId ? `<button class="btn btn-blue btn-sm" onclick="A.favoriteFromOrder('${o.id}')">⭐ Favoritar ${esc((o.caregiverName||'cuidador').split(' ')[0])} para pedir de novo</button>` : ''}
    <label>Para quem é? (só para você lembrar, opcional)</label>
    <input id="share-contact" placeholder="Ex.: minha filha Ana">
    <button class="btn btn-green" onclick="A.shareOrder('${o.id}')">${shares.some(x=>x.valid&&!x.claimedByName)?'Gerar novo código':'Gerar código de acompanhamento'}</button>
    ${sr ? `<div class="ok"><p>Código: <b style="font-size:24px;letter-spacing:1px">${esc(sr.code)}</b></p>
      <p class="small">Válido até <b>${dt(sr.expiresAt)}</b>. Copie e envie pelo WhatsApp:</p>
      <textarea readonly rows="4" onclick="this.select()">${esc(sr.message)}</textarea>
      <button class="btn btn-blue btn-sm" onclick="A.copyText('${esc(sr.code)}')">📋 Copiar código</button>
      <button class="btn btn-ghost btn-sm" onclick="A.copyShareMessage('${o.id}')">📋 Copiar mensagem pronta</button>
      <a class="btn btn-green btn-sm" style="display:block;text-align:center;text-decoration:none" href="https://wa.me/?text=${encodeURIComponent(sr.message)}" target="_blank" rel="noopener">💬 Enviar pelo WhatsApp</a>
      <button class="btn btn-ghost btn-sm" onclick="A.nativeShare('${o.id}')">Compartilhar…</button></div>` : ''}
    ${shares.length ? `<h4>Códigos deste plantão</h4>` + shares.map(x=>`<div class="kv"><span><b>${esc(x.code)}</b>${x.contact?' · '+esc(x.contact):''}<br><span class="small muted">${x.revokedAt?'revogado':x.claimedByName?'usado por '+esc(x.claimedByName):x.valid?'aguardando uso':'vencido'}${x.expiresAt?' · válido até '+dt(x.expiresAt):''}</span></span>${x.valid?`<button class="btn btn-red btn-sm" style="width:auto" onclick="A.revokeShare('${o.id}','${x.id}')">Revogar</button>`:''}</div>`).join('') : ''}
    </div>`;
  }
  if (o.readOnlyShare) h += `<div class="cert-banner ok">👀 Você está acompanhando este plantão: vê localização, relatório e sinais vitais. Cancelar e pagar é só com a família que pediu.</div>`;
  if (o.insurance && o.insurance.enabled && o.insurance.text) h += `<div class="cert-banner ok">🛡️ ${esc(o.insurance.text)}</div>`;
  if (o.status === 'in_progress' && o.geofenceState) {
    const g = o.geofenceState;
    const gTxt = g.status === 'dentro' ? '✅ GPS dentro do raio do endereço (' + g.radiusM + ' m).'
      : g.status === 'fora_alertado' ? '📍 Alerta: GPS fora do raio de ' + g.radiusM + ' m há alguns minutos' + (g.distanceM!=null ? ' (cerca de ' + g.distanceM + ' m do endereço)' : '') + '. É só um alerta, sem punição — confira pelo chat.'
      : g.status === 'fora_aguardando' ? '📍 GPS fora do raio agora; aguardando alguns minutos para confirmar antes de alertar (evita erro de GPS).'
      : '📍 Sem GPS recente do cuidador (app fechado, GPS desligado ou sem internet). Isso não quer dizer que ele saiu do local.';
    h += `<div class="card"><h3>📍 Localização no plantão</h3><p>${gTxt}</p>
    ${(g.events||[]).slice(-5).map(ev=>`<p class="small muted">${ev.type==='saiu'?'📍 Saiu do raio':'✅ Voltou ao raio'} · ${dt(ev.at)}${ev.distanceM!=null?' · ~'+ev.distanceM+' m':''}</p>`).join('')}
    <p class="small muted">O alerta só funciona com o app do cuidador aberto e GPS ligado durante o plantão.</p></div>`;
  }
  if (isFamily && !o.readOnlyShare && o.status === 'completed' && o.caregiverId) {
    const tips = o.tips || [];
    const pendingTip = tips.find(t=>['pending','overdue','declined'].includes(t.status));
    const paidTips = tips.filter(t=>t.status==='paid');
    h += `<div class="card"><h3>💝 Gorjeta de agradecimento (opcional)</h3>
    <p class="small muted">Se o cuidado foi bom e você quiser agradecer, a gorjeta é <b>100% do cuidador, sem taxa da casa</b>. Sem obrigação e sem constrangimento — só se quiser.</p>
    ${paidTips.map(t=>`<p class="small">💝 Gorjeta de <b>${BRL(t.amount)}</b> enviada — obrigado pelo carinho!</p>`).join('')}
    ${pendingTip ? `<p><b>${pendingTip.status==='declined'?'❌ Cartão NEGADO na gorjeta — tente outro cartão ou Pix.':'Gorjeta de '+BRL(pendingTip.amount)+' aguardando pagamento.'}</b></p>
      ${pendingTip.pixQrImage?`<img class="preview" alt="QR Code Pix da gorjeta" src="data:image/png;base64,${pendingTip.pixQrImage}">`:''}
      ${pendingTip.pixPayload?`<label>Pix copia e cola da gorjeta</label><textarea readonly rows="3" onclick="this.select()">${esc(pendingTip.pixPayload)}</textarea>`:''}
      ${creditSummaryHtml(pendingTip.amount,pendingTip.creditApplied||0,'Total da gorjeta')}${paymentResultBanner(pendingTip,'Gorjeta liberada')}${cardFormHtml('tip-card-'+pendingTip.id,'tip',o.id,pendingTip.chargeAmount!=null?pendingTip.chargeAmount:pendingTip.amount,pendingTip.id)}
      <button class="btn btn-green" onclick="A.checkTip('${o.id}','${pendingTip.id}')">Já paguei a gorjeta — conferir</button>`
    : `<div class="seg">${[10,20,50].map(v=>`<button class="${A.tipAmount===v?'on':''}" onclick="A.tipAmount=${v};render()">${BRL(v)}</button>`).join('')}</div>
    <label>Outro valor (R$)</label><input id="tip-amount" type="number" min="1" max="1000" step="0.01" placeholder="Ex.: 30" oninput="A.tipAmount=Number(this.value)||0">
    <label>Pagar com</label><div class="seg">
      <button class="${A.tipMethod==='pix'?'on':''}" onclick="A.tipMethod='pix';render()">Pix</button>
      <button class="${A.tipMethod==='card'?'on':''}" onclick="A.tipMethod='card';render()">Cartão</button></div>
    ${A.tipAmount>0?creditSummaryHtml(A.tipAmount):creditNoteHtml()}
    <button class="btn btn-green" onclick="A.sendTip('${o.id}')">Enviar gorjeta ${A.tipAmount>0?'pagando '+BRL(creditBreakdown(A.tipAmount).charge)+' no Pix/cartão':''}</button>`}
    </div>`;
  }
  if (isCaregiver && o.status === 'completed' && (o.tips||[]).some(t=>t.status==='paid')) {
    h += `<div class="cert-banner ok">💝 Você recebeu gorjeta neste plantão: <b>${BRL((o.tips||[]).filter(t=>t.status==='paid').reduce((a,t)=>a+t.amount,0))}</b> — 100% sua, na sua carteira.</div>`;
  }
  if (isFamily || isCaregiver) h += supportHtml([]);
  if (o.status === 'completed') {
    const mine = isFamily, theirs = isCaregiver;
    const rated = isFamily ? (o.ratings && o.ratings.familyToCaregiver) : (o.ratings && o.ratings.caregiverToFamily);
    if (!rated) {
      h += `<div class="card"><h3>⭐ Avalie ${isFamily?(isCleaning(o)?'o(a) faxineiro(a)':'o(a) cuidador(a)'):'a família'}</h3>
      <div class="stars" id="rate-stars">${[1,2,3,4,5].map(n=>`<button type="button" class="${A.stars>=n?'on':''}" onclick="A.setStars(${n})">${'★'}</button>`).join('')}</div>
      ${isFamily ? `<label>O que foi bom?</label><div id="rate-tags">${['Pontual','Carinhoso(a)','Atencioso(a)','Profissional','Comunicativo(a)'].map(t=>`<span class="tagchip" onclick="this.classList.toggle('on')">${t}</span>`).join('')}</div>` : ''}
      <label>Comentário (opcional)</label><textarea id="rate-comment" placeholder="Conte como foi…"></textarea>
      <button class="btn btn-blue" onclick="A.sendRating('${o.id}')">Enviar avaliação</button></div>`;
    } else {
      h += `<div class="cert-banner ok">Avaliação enviada: ${'★'.repeat(isFamily?o.ratings.familyToCaregiver.stars:o.ratings.caregiverToFamily.stars)}</div>`;
    }
  }
  return h;
}
A.favoriteFromOrder = async function(id){
  try { const r=await api('POST','/orders/'+id+'/favorite'); A.extras=await api('GET','/family/extras');
    A.msg='⭐ '+(r.caregiver?r.caregiver.name:'Cuidador')+' favoritado! Da próxima vez, peça direto para ele.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.shareOrder = async function(id){
  const contact=(($('#share-contact')||{}).value||'').trim();
  try { const r=await api('POST','/orders/'+id+'/share',{contact, regenerate:true});
    const link=location.origin+'/?acomp='+encodeURIComponent(r.code);
    const message='Oi! Você pode acompanhar o plantão do CuidaGo comigo.\n\nCódigo: '+r.code+'\n\nAbra o app: '+link+'\nEntre como família e toque em Acompanhar plantão, colando esse código. Você só vê localização, relatório e sinais vitais.';
    A.shareResult={orderId:id, code:r.code, expiresAt:r.expiresAt, message};
    A.currentOrder=await api('GET','/orders/'+id);
    A.msg='Código gerado! Copie ou envie pelo WhatsApp.'; render();
  } catch(e){ A.err=e.message; render(); }
};
A.copyShareMessage = async function(id){
  const sr=A.shareResult; if(!sr||sr.orderId!==id) return;
  try { await navigator.clipboard.writeText(sr.message); A.msg='Mensagem pronta copiada — cole no WhatsApp.'; }
  catch(e){ A.msg='Selecione o texto da mensagem e copie.'; }
  render();
};
A.nativeShare = async function(id){
  const sr=A.shareResult; if(!sr||sr.orderId!==id) return;
  if (navigator.share) { try { await navigator.share({title:'Acompanhar plantão CuidaGo', text:sr.message}); } catch(e){} }
  else A.copyShareMessage(id);
};
A.revokeShare = async function(id, shareId){
  if(!confirm('Revogar este código? Quem já entrou com ele deixa de acompanhar este plantão.')) return;
  try { const r=await api('POST','/orders/'+id+'/share-revoke',{shareId});
    A.currentOrder=r.order; if(A.shareResult&&A.shareResult.orderId===id) A.shareResult=null;
    A.msg=r.note; render();
  } catch(e){ A.err=e.message; render(); }
};
A.checkPayment = async function(id){
  if (A.payCheck && A.payCheck.id===id && A.payCheck.state==='loading') return;
  A.payCheck={id,state:'loading',msg:'⏳ Conferindo seu pagamento no Asaas…',at:Date.now()}; A.err=''; A.msg=''; render();
  const fb=document.getElementById('pay-check-feedback'); if(fb) fb.scrollIntoView({behavior:'smooth',block:'center'});
  try {
    A.currentOrder = await api('POST','/orders/'+id+'/payment-check');
    try { A.mine = await api('GET','/orders/mine'); } catch(e){}
    const o=A.currentOrder, st=o.payment&&o.payment.asaasStatus, checkErr=o.payment&&o.payment.checkError;
    let msg,state='info';
    if (o.status==='pending') { msg='✅ Pagamento confirmado! Chamado liberado para os cuidadores.'; state='ok'; }
    else if (o.status==='no_caregiver') { msg='✅ Pagamento confirmado, mas o pedido já tinha expirado — escolha abaixo estorno ou crédito no app.'; state='ok'; }
    else if (o.payment && o.payment.status==='declined') { msg='❌ Conferi agora: cartão NEGADO. Não foi aprovado e o chamado NÃO foi liberado. Tente outro cartão ou pague no Pix pelos botões do pedido.'; state='err'; }
    else if (checkErr) { msg='⚠️ Não consegui consultar o Asaas agora ('+checkErr+'). Seu pedido continua aqui — toque em conferir de novo em alguns segundos.'; state='err'; }
    else if (st==='AWAITING_RISK_ANALYSIS') msg='⏳ Conferi agora: cartão em análise de risco no Asaas. Se aprovar, libera na hora; se negar, aparece NEGADO aqui.';
    else if (st==='PENDING') msg='⏳ Conferi agora: cobrança ainda aguardando pagamento/confirmação no Asaas. Se aprovar, libera na hora; se o cartão for negado, aparece NEGADO aqui.';
    else if (st==='OVERDUE') { msg='⚠️ Conferi agora: a cobrança está vencida no Asaas (OVERDUE) e não foi confirmada. Não pague essa cobrança de novo — gere um novo pagamento ou faça novo pedido.'; state='err'; }
    else if (['REFUNDED','CHARGEBACK_REQUESTED'].includes(st)) { msg='↩️ Conferi agora: o Asaas mostra '+st+' (estorno/chargeback). O chamado não foi liberado.'; state='err'; }
    else if (!o.payment||!o.payment.chargeId) { msg='⚠️ Ainda não há cobrança gerada neste pedido. Use o botão de gerar pagamento acima.'; state='err'; }
    else msg='⏳ Conferi agora: ainda não confirmou no Asaas'+(st?' (status: '+st+')':'')+'. Aguarde alguns segundos e confira de novo; não pague outra vez.';
    A.payCheck={id,state,msg,at:Date.now()}; render();
  } catch(e){
    A.payCheck={id,state:'err',msg:'⚠️ Não consegui conferir agora: '+e.message+'. Seu pedido continua em Meus pedidos — tente de novo.',at:Date.now()}; render();
  }
  const fb2=document.getElementById('pay-check-feedback'); if(fb2) fb2.scrollIntoView({behavior:'smooth',block:'center'});
};
A.retryPayment = async function(id, method){ try { A.currentOrder = await api('POST','/orders/'+id+'/payment-retry', method?{method}:{}); if (A.currentOrder.pixUnavailable) A.err='Pix ainda aguardando aprovação do Asaas — pague com cartão ou tente o Pix mais tarde.'; else if (A.currentOrder.payment && A.currentOrder.payment.chargeId) A.msg='Cobrança gerada — pague para liberar o chamado.'; A.mine = await api('GET','/orders/mine'); render(); } catch(e){ A.err=e.message; render(); } };
A.cancelOrder = async function(id){ try { A.currentOrder = await api('POST','/orders/'+id+'/cancel',{}); A.mine = await api('GET','/orders/mine'); A.wallet = await api('GET','/wallet'); A.msg='Pedido cancelado.'; render(); } catch(e){ A.err=e.message; render(); } };
A.familyCancel = async function(id, choice){
  const o = A.currentOrder; const cp = o && o.cancelPreview;
  const notAloneEl = document.getElementById('fam-cancel-not-alone');
  if (cp && cp.phase==='durante' && !(notAloneEl && notAloneEl.checked)) { A.err='Confirme que o(a) idoso(a) não vai ficar sozinho(a).'; render(); return; }
  const resumo = cp ? (cp.phase==='antes_chegada'
    ? 'Cancelar antes da chegada? Você paga só a taxa de atendimento de '+BRL(cp.fee)+' e recebe '+BRL(cp.refundable)+' de volta ('+(choice==='credit'?'crédito no app':'estorno')+').'
    : 'Cancelar durante o plantão? Você paga o proporcional de '+BRL(cp.proportional)+' e recebe '+BRL(cp.refundable)+' de volta ('+(choice==='credit'?'crédito no app':'estorno')+').') : 'Cancelar este plantão?';
  if (!confirm(resumo)) return;
  try { const r = await api('POST','/orders/'+id+'/cancel',{choice, elderNotAlone: !!(notAloneEl && notAloneEl.checked)}); A.currentOrder = r; A.mine = await api('GET','/orders/mine'); A.wallet = await api('GET','/wallet'); A.msg = choice==='credit' ? 'Plantão cancelado. Crédito guardado no app — abate automaticamente do próximo pagamento.' : 'Plantão cancelado. Estorno solicitado — volta pelo mesmo meio de pagamento.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.refundChoice = async function(id, choice){
  if (!confirm(choice==='credit' ? 'Ficar com o valor como crédito no app para o próximo plantão?' : 'Pedir o estorno do valor pago?')) return;
  try { const r = await api('POST','/orders/'+id+'/refund-choice',{choice}); A.currentOrder = r; A.mine = await api('GET','/orders/mine'); A.wallet = await api('GET','/wallet'); A.msg = choice==='credit' ? 'Crédito guardado no app — abate automaticamente do próximo pagamento.' : 'Estorno solicitado — volta pelo mesmo meio de pagamento.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.stars = 0;
A.setStars = function(n){ A.stars = n; document.querySelectorAll('#rate-stars button').forEach((b,i)=>b.classList.toggle('on', i<n)); };
function wireOrderTimers(){
  document.querySelectorAll('[data-countdown]').forEach(el=>{ const end = Number(el.dataset.countdown); el.textContent = fmtLeft(end - Date.now()); });
}
A.shareLocation = function(id){
  if(!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(async pos=>{
    A.lastGps={lat:pos.coords.latitude,lng:pos.coords.longitude};
    try{ await api('POST','/orders/'+id+'/location',{lat:pos.coords.latitude,lng:pos.coords.longitude}); }catch(e){}
  },()=>{},{enableHighAccuracy:true,timeout:10000});
};
A.arriveOrder = async function(id){
  if(!navigator.geolocation){ A.err='Ative o GPS para confirmar a chegada.'; render(); return; }
  navigator.geolocation.getCurrentPosition(async pos=>{
    try{ A.currentOrder=await api('POST','/orders/'+id+'/arrive',{lat:pos.coords.latitude,lng:pos.coords.longitude}); A.msg='Chegada confirmada no endereço.'; render(); }
    catch(e){ if(e.data&&e.data.distanceKm!=null)A.gpsDist=e.data.distanceKm; A.err=e.message; render(); }
  },()=>{ A.err='Ative o GPS para confirmar a chegada na casa.'; render(); },{enableHighAccuracy:true,timeout:10000});
};
A.recheckGps = async function(id){
  if (!navigator.geolocation) { A.err='Seu aparelho não suporta GPS.'; render(); return; }
  navigator.geolocation.getCurrentPosition(pos=>{
    A.lastGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    const o = A.currentOrder;
    if (o && o.lat != null && o.lng != null) A.gpsDist = haversineKm(pos.coords.latitude, pos.coords.longitude, o.lat, o.lng);
    else A.gpsDist = null;
    A.msg = A.gpsDist != null ? 'GPS verificado: ' + (A.gpsDist<1? Math.round(A.gpsDist*1000)+' m' : A.gpsDist.toFixed(2)+' km') + ' do endereço.' : 'Endereço sem ponto no mapa — avise a família para conferir o endereço.';
    render();
  }, ()=>{ A.err='Não foi possível obter sua localização.'; render(); }, {enableHighAccuracy:true, timeout:10000});
};
A.startShift = async function(id){
  if (!navigator.geolocation) { A.err='GPS indisponível neste aparelho.'; render(); return; }
  navigator.geolocation.getCurrentPosition(async pos=>{
    try {
      const o = await api('POST','/orders/'+id+'/start',{lat: pos.coords.latitude, lng: pos.coords.longitude});
      A.currentOrder = o; A.msg='Plantão iniciado no endereço! Término fixo às '+hm(o.endsAt)+'.'; render();
    } catch(e){
      if (e.data && e.data.distanceKm != null) A.gpsDist = e.data.distanceKm;
      A.err = e.message; render();
    }
  }, ()=>{ A.err='Ative o GPS para iniciar o plantão.'; render(); }, {enableHighAccuracy:true, timeout:10000});
};
A.showEarlyEnd = function(id){
  if (A.earlyEnd.orderId !== id) A.earlyEnd = { orderId: id, open: true, reason: '', notAlone: false };
  else A.earlyEnd.open = true;
  const b = $('#early-end-box'); if (b) b.classList.remove('hidden');
  const t = $('#early-reason');
  if (t) { t.scrollIntoView({behavior:'smooth', block:'center'}); setTimeout(()=>{ try { t.focus({preventScroll:true}); } catch(e){ t.focus(); } }, 250); }
};
A.earlyEndInput = function(el){ A.earlyEnd.open = true; A.earlyEnd.reason = el.value; };
A.earlyEndNotAlone = function(el){ A.earlyEnd.open = true; A.earlyEnd.notAlone = !!el.checked; };
function earlyEndError(msg, focusId){
  const e = $('#early-end-error');
  if (e) { e.textContent = msg; e.classList.remove('hidden'); e.scrollIntoView({behavior:'smooth', block:'center'}); }
  else { A.err = msg; }
  const f = focusId && document.getElementById(focusId);
  if (f) setTimeout(()=>{ try { f.focus({preventScroll:true}); } catch(err){ f.focus(); } }, 150);
}
A.endShift = async function(id, reason, elderNotAlone){
  reason = (reason||'').trim();
  const o = A.currentOrder;
  const isCleaning = o && (o.serviceType==='cleaning' || o.cleaningSize);
  const early = !isCleaning && o && o.endsAt && Date.now() < new Date(o.endsAt).getTime();
  if (early) { A.earlyEnd = { orderId: id, open: true, reason: (document.getElementById('early-reason')||{}).value || reason, notAlone: !!elderNotAlone }; }
  if (early && !reason) { earlyEndError('Para cancelar / encerrar antes do horário, escreva o motivo.', 'early-reason'); return; }
  if (early && !elderNotAlone) { earlyEndError('Confirme que o(a) idoso(a) não está sozinho(a) para encerrar antes do horário.', 'early-not-alone'); return; }
  try { let res; try { res = await api('POST','/orders/'+id+'/end', early?{reason, elderNotAlone:true}:{}); } catch(e2) { if (isCleaning && /menos de 30 minutos/.test(e2.message) && confirm('A faxina começou há menos de 30 minutos. Já terminou mesmo?')) res = await api('POST','/orders/'+id+'/end', {confirmEarly:true}); else throw e2; } A.earlyEnd = { orderId: null, open: false, reason: '', notAlone: false }; A.currentOrder = res; A.mine = await api('GET','/orders/mine'); A.wallet = await api('GET','/wallet'); A.msg = res.substituteOrder ? 'Plantão encerrado. Pedido substituto imediato criado — o valor do plantão vai para o próximo cuidador e a Gestora vai avaliar o motivo.' : isCleaning ? 'Faxina encerrada. Valor liberado na carteira.' : 'Plantão encerrado. Valor liberado na carteira.'; render(); }
  catch(e){ if (early) earlyEndError(e.message, 'early-reason'); else { A.err=e.message; render(); } }
};
A.sendVitals = async function(id){
  const v = id2 => { const el=document.getElementById(id2); return el?el.value.trim():''; };
  try { const o = await api('POST','/orders/'+id+'/vitals',{pressao:v('v-pressao'),freqCardiaca:v('v-fc'),temperatura:v('v-temp'),saturacao:v('v-sat'),glicemia:v('v-glic'),freqRespiratoria:v('v-fr')}); A.currentOrder=o; A.msg='Sinais vitais enviados à família.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.sendReport = async function(id){
  const v = id2 => { const el=document.getElementById(id2); return el?el.value.trim():''; };
  try { const o = await api('POST','/orders/'+id+'/report',{descricao:v('r-desc'),medicacao:v('r-med'),alimentacao:v('r-alim'),higiene:v('r-hig'),humorSono:v('r-humor'),ocorrencias:v('r-ocor')}); A.currentOrder=o; A.msg='Relatório enviado à família.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.sendRating = async function(id){
  const tags = [...document.querySelectorAll('#rate-tags .tagchip.on')].map(t=>t.textContent.trim());
  const comment = (($('#rate-comment')||{}).value||'').trim();
  if (!A.stars) { A.err='Escolha de 1 a 5 estrelas.'; render(); return; }
  try { const o = await api('POST','/orders/'+id+'/rate',{stars:A.stars, tags, comment}); A.currentOrder=o; A.stars=0; A.msg='Obrigado pela avaliação!'; render(); }
  catch(e){ A.err=e.message; render(); }
};

A.sendTip = async function(id){
  const amount = Number(A.tipAmount || 0);
  if (!(amount >= 1)) { A.err='Escolha o valor da gorjeta.'; render(); return; }
  if (!confirm('Enviar gorjeta de ' + BRL(amount) + '? É 100% do cuidador, sem taxa da casa.')) return;
  try {
    const r = await api('POST','/orders/'+id+'/tip',{amount, method:A.tipMethod||'pix'});
    A.currentOrder = r.order; A.mine = await api('GET','/orders/mine'); try { A.wallet = await api('GET','/wallet'); } catch(e){}
    A.msg = r.note; render();
  } catch(e){ A.err=e.message; try { A.currentOrder = await api('GET','/orders/'+id); } catch(_){} render(); }
};
A.checkTip = async function(id, tipId){
  try {
    A.currentOrder = await api('POST','/orders/'+id+'/tip-check',{tipId});
    const t = (A.currentOrder.tips||[]).find(x=>x.id===tipId);
    A.msg = t && t.status==='paid' ? '💝 Gorjeta confirmada e creditada na carteira do cuidador. Obrigado!' : 'Ainda não confirmou. Se já pagou, aguarde alguns segundos e confira de novo.';
    render();
  } catch(e){ A.err=e.message; render(); }
};
A.sosType = 'queda';
A.sendSos = async function(id){
  const descEl = document.getElementById('sos-desc');
  try { const r = await api('POST','/orders/'+id+'/sos',{type:A.sosType||'queda', description: descEl?descEl.value.trim():''}); A.msg = r.message; render(); }
  catch(e){ A.err=e.message; render(); }
};
function sosBannerHtml(){
  const open = (A.sosAlerts||[]).filter(a=>!a.seenAt);
  if (!open.length) return '';
  return open.map(a=>`<div class="sos-banner blink-slow">🚨 EMERGÊNCIA — ${esc(a.label)}${a.elderName?' · '+esc(a.elderName):''}<br><button class="btn" onclick="A.seenSos('${a.id}')">Vi a emergência — parar o alarme</button></div>`).join('');
}
/* Tela vermelha cheia da emergência: tipo + o que ocorreu (descrição do
   cuidador), sirene tocando, até a família confirmar que viu. */
function sosOverlayHtml(){
  const open = (A.sosAlerts||[]).filter(a=>!a.seenAt);
  if (!open.length) return '';
  const typeLabel = { queda:'Queda', falta_de_ar:'Falta de ar', mal_estar:'Mal-estar', sangramento:'Sangramento', outro:'Outro' };
  return open.map(a=>`<div class="sos-overlay" role="alertdialog" aria-label="Emergência">
    <div class="sos-overlay-inner">
      <div class="sos-overlay-icon">🚨</div>
      <h1>EMERGÊNCIA</h1>
      <div class="sos-overlay-type">${esc(typeLabel[a.type] || a.label || 'Emergência')}${a.elderName ? ' · ' + esc(a.elderName) : ''}</div>
      ${a.description ? `<div class="sos-overlay-desc"><span>O que ocorreu (cuidador):</span><p>${esc(a.description)}</p></div>` : ''}
      <p class="sos-overlay-time">Aviso enviado às ${esc(hm(a.createdAt))} · sirene tocando até você confirmar</p>
      <button class="btn sos-overlay-btn" onclick="A.seenSos('${a.id}')">Vi a emergência — parar o alarme</button>
      <p class="sos-overlay-samu">Risco de vida? Ligue <a href="tel:192">192 (SAMU)</a></p>
    </div>
  </div>`).join('');
}
A.seenSos = async function(id){ try { await api('POST','/sos/'+id+'/seen'); A.sosAlerts = await api('GET','/sos'); maybeSosSiren(); render(); } catch(e){ A.err=e.message; render(); } };
function sosSirenOnce(){
  try {
    if (!A.audioCtx) A.audioCtx = new (window.AudioContext||window.webkitAudioContext)();
    const t=A.audioCtx.currentTime;
    [660,990,660,990].forEach((fr,i)=>{ const o=A.audioCtx.createOscillator(),g=A.audioCtx.createGain(); o.type='square'; o.frequency.value=fr; g.gain.value=0.25; o.connect(g); g.connect(A.audioCtx.destination); o.start(t+i*0.35); o.stop(t+i*0.35+0.3); });
    if (navigator.vibrate) navigator.vibrate([400,150,400]);
    const a=(A.sosAlerts||[]).find(x=>!x.seenAt);
    if (a && 'speechSynthesis' in window) { const u=new SpeechSynthesisUtterance('Emergência: '+a.label+(a.description?'. '+a.description:'')); u.lang='pt-BR'; u.volume=1; window.speechSynthesis.speak(u); }
  } catch(e){}
}
function maybeSosSiren(){
  const open=(A.sosAlerts||[]).some(a=>!a.seenAt);
  if (open && !A.sosTimer) { sosSirenOnce(); A.sosTimer=setInterval(sosSirenOnce, 5000); }
  if (!open) stopSosSiren();
}
function stopSosSiren(){ if (A.sosTimer) clearInterval(A.sosTimer); A.sosTimer=null; }
/* ---------- chat ---------- */
A.openChat = async function(id){
  try { A.currentChat = await api('GET','/orders/'+id); A.messages = await api('GET','/orders/'+id+'/messages'); A.screen='chat'; render(); }
  catch(e){ A.err=e.message; render(); }
};
function viewChat(){
  const o = A.currentChat;
  let h = `<button class="btn btn-ghost btn-sm" onclick="A.backToOrder()">← Voltar ao plantão</button><h1>💬 Conversa</h1>${banner()}
  <p class="small muted">Plantão ${placeLabel(o.place)} · ${o.duration}h · ${esc(o.elder && o.elder.name||'')}</p>
  <div class="chat-box">` + (A.messages||[]).map(m=>{
    const mine = m.fromUserId === A.user.id;
    const cls = m.kind && m.kind!=='chat' ? 'sys' : (mine ? 'mine' : 'theirs');
    return `<div class="msg ${cls}">${esc(m.text)}<div class="t">${esc(m.kind||'chat')} · ${dt(m.createdAt)}</div></div>`;
  }).join('') + `</div>
  <form onsubmit="return A.sendChat(event)"><div class="row"><input name="text" required placeholder="Escreva sua mensagem…" style="margin:0"><button class="btn btn-blue" style="width:auto;margin:0;padding:11px 18px" type="submit">Enviar</button></div></form>
  <p class="small muted">Sem troca de telefone — a conversa fica só aqui no app.</p>`;
  return h;
}
A.backToOrder = function(){ A.screen='order'; render(); };
A.sendChat = async function(ev){
  ev.preventDefault();
  const f = new FormData(ev.target); const text = (f.get('text')||'').trim(); if (!text) return false;
  try { const m = await api('POST','/orders/'+A.currentChat.id+'/messages',{text}); A.messages.push(m); render(); } catch(e){ A.err=e.message; render(); }
  return false;
};

/* ---------- manager views ---------- */
/* ---------- Missões Empresas 5x2 (Bruno 2026-12-30) ----------
   Fluxo igual aos apps de missão: empresa lança e paga antes na
   plataforma, trabalhador aceita pelo celular, plataforma repassa na
   conclusão confirmada. Taxa da plataforma definida na Gestora (editável na Gestora),
   travada na missão no lançamento. */
async function reloadMissions(){
  A.missionsData = await api('GET','/missions');
  if (A.user && A.user.role==='worker') { try { A.wallet = await api('GET','/wallet'); } catch(e){} }
  syncMissionTracking();
  return A.missionsData;
}
/* Acompanhamento de rota da missão (2026-12-30): só depois que o
   trabalhador toca "Estou a caminho" consentindo. Com a tela aberta, o
   app reenvia o GPS a cada 30s; "Cheguei"/"Parar" encerram. Sem o toque,
   nada é enviado. Se ele reabrir o app ainda a caminho (consentimento já
   dado e não revogado), o envio retoma sozinho. */
function stopMissionTracking(){
  if (A.missionTrackingTimer) clearInterval(A.missionTrackingTimer);
  A.missionTrackingTimer = null; A.missionTrackingId = null;
}
function sendMissionLocation(id){
  if (!navigator.geolocation || !A.token) return;
  navigator.geolocation.getCurrentPosition(async pos => {
    try { await api('POST','/missions/'+id+'/location',{lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy}); }
    catch(e){ if (e && (e.status===403 || e.status===409)) stopMissionTracking(); }
  }, () => {}, { enableHighAccuracy:true, timeout:10000, maximumAge:15000 });
}
function syncMissionTracking(){
  const list = (A.missionsData && A.missionsData.missions) || [];
  const going = list.find(m => m.mine && m.status==='accepted' && m.tracking
    && m.tracking.consentAt && m.tracking.onWayAt && !m.tracking.arrivedAt && !m.tracking.stoppedAt
    && A.user && m.workerId===A.user.id);
  if (!going) { if (A.missionTrackingTimer) stopMissionTracking(); return; }
  if (A.missionTrackingId === going.id && A.missionTrackingTimer) return;
  stopMissionTracking();
  A.missionTrackingId = going.id;
  A.missionTrackingTimer = setInterval(() => sendMissionLocation(going.id), 30000);
}
function missionTrackingHtml(m, viewerRole){
  const t = m.tracking || {};
  const mapLink = (lat,lng,label) => (lat!=null && lng!=null)
    ? `<a class="btn btn-blue btn-sm" href="https://www.google.com/maps/search/?api=1&query=${lat},${lng}" target="_blank" rel="noopener">🗺️ ${label}</a>` : '';
  if (viewerRole==='worker') {
    if (m.status!=='accepted') return '';
    if (t.arrivedAt) return `<p class="small">✅ <b>Chegada registrada às ${hm(t.arrivedAt)}.</b> A empresa foi avisada e sua localização não é mais compartilhada.</p>`;
    if (t.onWayAt && !t.stoppedAt) return `<div class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">🚗 <b>Você está a caminho</b> desde ${hm(t.onWayAt)} — compartilhando sua localização com a empresa${t.lastAt?' · última atualização às '+hm(t.lastAt):''}.<br><span class="small">Mantenha esta tela aberta para a posição atualizar a cada 30 segundos. Ao chegar, toque em “Cheguei”.</span></div>
      <button class="btn btn-green" onclick="A.missionArrived('${m.id}')">✅ Cheguei</button>
      <button class="btn btn-ghost btn-sm" onclick="A.missionStopTracking('${m.id}')">📍 Parar de compartilhar minha localização</button>`;
    return `<button class="btn btn-blue" onclick="A.missionOnWay('${m.id}')">🚗 Estou a caminho</button>
      <p class="small muted">Ao tocar em “Estou a caminho”, você <b>consente compartilhar sua localização</b> com a empresa desta missão, atualizada enquanto esta tela estiver aberta, até você tocar “Cheguei” ou “Parar de compartilhar”. <b>Sem tocar, nada é compartilhado.</b></p>
      <button class="btn btn-ghost btn-sm" onclick="A.missionArrived('${m.id}')">✅ Já cheguei (registrar chegada)</button>`;
  }
  // empresa / Gestora
  if (!['accepted','awaiting_confirmation','completed'].includes(m.status)) return '';
  if (t.arrivedAt) return `<p class="small">✅ <b>${esc(m.workerName||'Trabalhador')} chegou às ${hm(t.arrivedAt)}</b> (check-in no app).</p>${mapLink(t.arrivedLat,t.arrivedLng,'Ver local da chegada no mapa')}`;
  if (m.status!=='accepted') return '';
  if (t.onWayAt && !t.stoppedAt && t.lastLat!=null) return `<div class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">🚗 <b>${esc(m.workerName||'Trabalhador')} está a caminho</b> desde ${hm(t.onWayAt)}.<br><span class="small">Última posição às <b>${hm(t.lastAt)}</b>${t.lastAccuracy!=null?' (precisão ~'+esc(t.lastAccuracy)+' m)':''} · atualiza enquanto ele estiver com o app aberto.</span></div>${mapLink(t.lastLat,t.lastLng,'Ver última posição no mapa')}`;
  if (t.onWayAt && t.stoppedAt) return `<p class="small muted">🚗 ${esc(m.workerName||'Trabalhador')} avisou que estava a caminho às ${hm(t.onWayAt)}, mas parou de compartilhar a localização às ${hm(t.stoppedAt)}.</p>`;
  return `<p class="small muted">⏳ ${esc(m.workerName||'Trabalhador')} ainda não avisou que está a caminho. A posição no mapa só aparece se ele tocar “Estou a caminho” e consentir compartilhar a localização.</p>`;
}
function missionDateLabel(m){ return String(m.date||'').split('-').reverse().join('/') + ' · ' + esc(m.startTime||'') + '–' + esc(m.endTime||''); }
function missionPayHtml(m){
  const pay = m.payment || {}; let h = '';
  if (!['awaiting_payment','expired_unpaid'].includes(m.status)) return h;
  h += `<p class="muted small">${esc(asaasStatusLabel(m))}</p>` + paymentDeclinedHtml(m, `A.retryMissionPayment('${m.id}',`);
  if (m.pixUnavailable) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Pix aguardando aprovação do Asaas.</b> Sua missão <b>não foi cancelada</b>: pague com cartão agora ou tente o Pix de novo mais tarde. O trabalhador só vê depois do pagamento confirmado.</div>`;
  else if (m.paymentError) h += `<p class="err">${esc(m.paymentError)}</p>`;
  if (m.paymentMethod==='pix' && pay.chargeId && !pay.pixPayload) h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>O QR Code Pix ainda não foi gerado pelo Asaas.</b>${pay.pixQrError ? ' Motivo: '+esc(pay.pixQrError) : ''} Toque no botão abaixo para gerar o QR aqui dentro do CuidaGo.</div><button class="btn btn-blue" onclick="A.checkMissionPayment('${m.id}')">📷 Gerar QR Code Pix aqui</button>`;
  if (pay.pixQrImage) h += `<img class="preview" alt="QR Code Pix" src="data:image/png;base64,${pay.pixQrImage}">`;
  if (pay.pixPayload) h += `<label>Pix copia e cola</label><textarea readonly rows="3" onclick="this.select()">${esc(pay.pixPayload)}</textarea>`;
  if (pay.provider==='simulado') h += `<div class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">🧪 Pagamento <b>simulado</b> (teste local, sem Asaas): toque em “Já paguei — conferir” para liberar a missão para os trabalhadores.</div>`;
  h += cardFormHtml('mission-card-'+m.id,'mission',m.id,m.chargeAmount!=null?m.chargeAmount:m.amount);
  h += `<button class="btn btn-green" onclick="A.checkMissionPayment('${m.id}')">Já paguei — conferir</button>`;
  if (!pay.chargeId && pay.provider!=='simulado') h += `<button class="btn btn-ghost" onclick="A.retryMissionPayment('${m.id}','pix')">🔁 Tentar Pix de novo</button>`;
  return h;
}
function missionCardHtml(m, viewerRole){
  const isCompany = viewerRole==='company', isWorker = viewerRole==='worker', isManager = viewerRole==='manager';
  let h = `<div class="card">
    <div class="kv"><span><b>${esc(m.professionLabel)}</b>${m.title?' — '+esc(m.title):''}</span><span class="pill ${m.status==='open'?'green':m.status==='completed'?'green':m.status==='awaiting_payment'?'red':m.status==='accepted'||m.status==='awaiting_confirmation'?'blue':'grey'}">${esc(m.statusLabel)}</span></div>
    ${m.companyPhoto?`<img src="${m.companyPhoto}" alt="Foto da empresa" style="width:100%;max-height:180px;object-fit:cover;border-radius:12px;margin:6px 0">`:''}
    <p class="small" style="margin:6px 0">🏢 <b>${esc(m.companyName)}</b>${m.companyTypeLabel?' · '+esc(m.companyTypeLabel):''}<br>
    📅 <b>${esc(m.schedulingLabel||'')}</b> · ${missionDateLabel(m)}<br>⏱️ <b>Carga horária: ${esc(m.workloadLabel||((m.hoursLabel||'')+' de trabalho'))}</b>${m.hoursLabel?' ('+esc(m.hoursLabel)+' de trabalho)':''}<br>📍 ${esc(m.addressText||'—')}</p>
    ${isWorker&&m.addressText?`<a class="btn btn-blue btn-sm" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(m.addressText)}" target="_blank" rel="noopener">🧭 Como chegar — abrir rota</a>`:''}
    ${m.description?`<p class="small muted">${esc(m.description)}</p>`:''}`;
  if (isWorker) {
    h += `<div class="price-big">${BRL(m.workerAmount)} <span class="small muted">você recebe · ${m.paymentMethod==='card'?'💳 cartão cai em até 2 dias úteis':'⚡ Pix cai imediato na conclusão'}</span></div>`;
    if (m.status==='open') h += `<p class="small"><b>Oi! Você tem um chamado para trabalhar de ${esc(m.professionLabel)}</b> na empresa <b>${esc(m.companyName)}</b>.</p>
      <button class="btn btn-green" onclick="A.acceptMission('${m.id}')">✅ Aceitar esta missão</button>
      <button class="btn btn-ghost" onclick="A.declineMission('${m.id}')">Recusar</button>
      <p class="small muted">Missão já paga pela empresa. É um profissional só — quem aceitar primeiro fica com ela. Recusar some só da sua lista.</p>`;
    if (m.status==='accepted') h += missionTrackingHtml(m,'worker') + `<button class="btn btn-blue" onclick="A.workerDoneMission('${m.id}')">🏁 Concluí a missão</button>
      <p class="small muted">Compareça no dia/horário/local acima. Você recebe lembrete 1 dia antes e 2 horas antes. Ao terminar, toque em “Concluí” — a empresa confirma e o repasse cai na sua carteira.</p>`;
    if (m.status==='awaiting_confirmation') h += `<p class="small">🏁 Você marcou como concluída. Assim que a empresa confirmar, <b>${BRL(m.workerAmount)}</b> cai na sua carteira.</p>`;
    if (m.status==='completed') h += `<p class="small">✔️ Concluída e repassada: <b>${BRL(m.workerAmount)}</b> na sua carteira (aba Carteira).</p>`;
  }
  if (isCompany || isManager) {
    h += `<div class="kv"><span>Empresa paga</span><b>${BRL(m.amount)}</b></div>
    <div class="kv"><span>Trabalhador recebe</span><b>${BRL(m.workerAmount)}</b></div>
    ${isManager?`<div class="kv"><span>CuidaGo (${esc(m.commissionPct)}% travado na missão)</span><b>${BRL(m.commissionAmount)}</b></div>`:''}
    ${m.creditApplied>0?`<div class="kv"><span>Crédito no app abatido</span><b>− ${BRL(m.creditApplied)}</b></div><div class="kv"><span>A pagar Pix/cartão</span><b>${BRL(m.chargeAmount)}</b></div>`:''}
    ${m.workerName?`<div class="kv"><span>Trabalhador</span><b>${esc(m.workerName)}</b></div>`:''}
    ${missionTrackingHtml(m, isManager?'manager':'company')}
    ${m.refundNote?`<p class="small muted">↩️ ${esc(m.refundNote)}</p>`:''}`;
  }
  if (isCompany) {
    h += missionPayHtml(m);
    if (m.status==='awaiting_confirmation') h += `<button class="btn btn-green" onclick="A.confirmMission('${m.id}')">✔️ Confirmar conclusão e liberar repasse de ${BRL(m.workerAmount)}</button>`;
    if (m.status==='accepted') h += `<p class="small">✅ <b>${esc(m.workerName||'Trabalhador')}</b> aceitou. No fim do horário, ele marca “Concluí” e você confirma aqui para liberar o repasse.</p>
      <button class="btn btn-ghost btn-sm" onclick="A.confirmMission('${m.id}')">✔️ Já concluiu — confirmar e liberar repasse</button>`;
    if (['awaiting_payment','expired_unpaid','open'].includes(m.status)) h += `<button class="btn btn-ghost btn-sm" onclick="A.cancelMission('${m.id}')">Cancelar missão${m.status==='open'?' (valor devolvido)':''}</button>`;
  }
  if (isManager) {
    if (['accepted','awaiting_confirmation'].includes(m.status)) h += `<button class="btn btn-green btn-sm" onclick="A.confirmMission('${m.id}')">✔️ Confirmar conclusão e liberar repasse</button>`;
    if (!['completed','cancelled','expired'].includes(m.status)) h += `<button class="btn btn-ghost btn-sm" onclick="A.cancelMission('${m.id}')">Cancelar missão</button>`;
  }
  return h + `</div>`;
}
A.checkMissionPayment = async function(id){
  A.err=''; A.msg='';
  try { const r = await api('POST','/missions/'+id+'/payment-check',{}); await reloadMissions();
    A.msg = r.mission && r.mission.status==='open' ? '✅ Pagamento confirmado! A missão já está visível para os trabalhadores.' : 'Pagamento ainda não confirmado. Se já pagou o Pix, aguarde alguns segundos e toque de novo.';
  } catch(e){ A.err=e.message; }
  render(); window.scrollTo({top:0,behavior:'smooth'});
};
A.retryMissionPayment = async function(id, method){
  A.err=''; A.msg='';
  try { await api('POST','/missions/'+id+'/payment-retry',{paymentMethod:method||null}); await reloadMissions(); }
  catch(e){ A.err=e.message; }
  render();
};
A.acceptMission = async function(id){
  A.err=''; A.msg='';
  try { const r = await api('POST','/missions/'+id+'/accept',{}); A.msg=r.message||'✅ Missão aceita!'; await reloadMissions(); }
  catch(e){ A.err=e.message; try{ await reloadMissions(); }catch(_){} }
  render(); window.scrollTo({top:0,behavior:'smooth'});
};
A.declineMission = async function(id){
  A.err=''; A.msg='';
  try { const r = await api('POST','/missions/'+id+'/decline',{}); A.msg=r.message||'Missão recusada.'; await reloadMissions(); }
  catch(e){ A.err=e.message; try{ await reloadMissions(); }catch(_){} }
  render();
};
A.missionOnWay = function(id){
  if (!navigator.geolocation) { A.err='Este aparelho não liberou GPS. Sem GPS, nada foi compartilhado com a empresa.'; render(); return; }
  A.err=''; A.msg='📍 Pegando sua localização… permita o GPS para avisar a empresa que você está a caminho.';
  render();
  navigator.geolocation.getCurrentPosition(async pos => {
    A.geoPermission='granted';
    try { const r = await api('POST','/missions/'+id+'/on-way',{consent:true,lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy});
      A.msg=r.message||'🚗 Empresa avisada: você está a caminho.'; await reloadMissions(); }
    catch(e){ A.err=e.message; }
    render();
  }, () => { A.geoPermission='denied'; A.msg=''; A.err='GPS não permitido: nada foi compartilhado com a empresa. Para avisar que está a caminho, permita a localização do CuidaGo nas configurações do celular e toque de novo.'; render(); },
  { enableHighAccuracy:true, timeout:15000, maximumAge:15000 });
};
A.missionArrived = function(id){
  const send = async (coords) => {
    try { const r = await api('POST','/missions/'+id+'/arrived',coords||{});
      stopMissionTracking(); A.msg=r.message||'✅ Chegada registrada!'; await reloadMissions(); }
    catch(e){ A.err=e.message; }
    render(); window.scrollTo({top:0,behavior:'smooth'});
  };
  A.err=''; A.msg='';
  if (!navigator.geolocation) { send(null); return; }
  navigator.geolocation.getCurrentPosition(
    pos => send({lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy}),
    () => send(null), // sem GPS: registra só a hora da chegada
    { enableHighAccuracy:true, timeout:10000, maximumAge:15000 });
};
A.missionStopTracking = async function(id){
  if (!confirm('Parar de compartilhar sua localização com a empresa agora? Ela não verá mais sua posição no mapa.')) return;
  stopMissionTracking();
  try { const r = await api('POST','/missions/'+id+'/stop-tracking',{}); A.msg=r.message||'📍 Compartilhamento encerrado.'; await reloadMissions(); }
  catch(e){ A.err=e.message; }
  render();
};
A.workerDoneMission = async function(id){
  if (!confirm('Você concluiu esta missão? A empresa vai confirmar e liberar seu repasse.')) return;
  A.err=''; A.msg='';
  try { const r = await api('POST','/missions/'+id+'/worker-done',{}); A.msg=r.message||'🏁 Conclusão registrada!'; await reloadMissions(); }
  catch(e){ A.err=e.message; }
  render(); window.scrollTo({top:0,behavior:'smooth'});
};
A.confirmMission = async function(id){
  if (!confirm('Confirmar que a missão foi concluída e liberar o repasse do trabalhador?')) return;
  A.err=''; A.msg='';
  try { const r = await api('POST','/missions/'+id+'/confirm',{}); A.msg=r.message||'✔️ Repasse liberado.';
    if (A.user.role==='manager') await A.refreshManagerMissions(false); else await reloadMissions();
  } catch(e){ A.err=e.message; }
  render(); window.scrollTo({top:0,behavior:'smooth'});
};
A.cancelMission = async function(id){
  if (!confirm('Cancelar esta missão? Se já foi paga e ninguém aceitou, o valor é devolvido (estorno ou crédito no app).')) return;
  A.err=''; A.msg='';
  try { const r = await api('POST','/missions/'+id+'/cancel',{}); A.msg=r.message||'Missão cancelada.';
    if (A.user.role==='manager') await A.refreshManagerMissions(false); else await reloadMissions();
  } catch(e){ A.err=e.message; }
  render(); window.scrollTo({top:0,behavior:'smooth'});
};
function viewCompanyNew(){
  const addr = A.user.companyAddress || {};
  const today = new Date(Date.now()-3*3600000).toISOString().slice(0,10);
  return `<h1>＋ Lançar missão 5x2</h1>${banner()}
  <div class="card">
    <p class="small">Você define <b>função, dia, carga horária (6h, 8h, 10h ou 12h por dia), local e o valor</b> — e <b>paga antes</b> por Pix ou cartão. Só depois do pagamento o trabalhador vê e aceita pelo celular.</p>
    <label>Quando você precisa?</label>
    <div class="row">
      <button type="button" class="btn ${A.missionWhen!=='scheduled'?'btn-blue':'btn-ghost'}" onclick="A.missionWhen='today';render(true)">⚡ Pedir para hoje<br><span class="small">profissional para ainda hoje</span></button>
      <button type="button" class="btn ${A.missionWhen==='scheduled'?'btn-blue':'btn-ghost'}" onclick="A.missionWhen='scheduled';render(true)">📅 Agendar dia<br><span class="small">escolha o dia que precisar</span></button>
    </div>
    <p class="small muted">${A.missionWhen==='scheduled'?'📅 <b>Agendado:</b> fica marcado para o dia escolhido. O trabalhador aceita agora e vai no dia agendado — ele recebe lembrete 1 dia antes e 2 horas antes.':'⚡ <b>Para hoje:</b> escolha o horário de início ainda hoje. O trabalhador aceita pelo celular e vai hoje.'}</p>
    <form onsubmit="return A.submitMission(event)">
      <label>Função</label><select name="profession" required>
        ${WORKER_PROFESSIONS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>
      <label>Título (opcional)</label><input name="title" maxlength="140" placeholder="Ex.: Empacotador sábado de manhã">
      ${A.missionWhen==='scheduled'?`<label>Dia agendado da missão</label><input name="date" type="date" required min="${today}" value="${today}">`:`<input name="date" type="hidden" value="${today}"><p class="small"><b>Dia: hoje</b> (${today.split('-').reverse().join('/')})</p>`}
      <label>Carga horária por dia</label>
      <select name="workloadHours" id="mission-workload" onchange="A.missionWorkload()">
        <option value="6">⏱️ 6 horas por dia</option>
        <option value="8" selected>⏱️ 8 horas por dia</option>
        <option value="10">⏱️ 10 horas por dia</option>
        <option value="12">⏱️ 12 horas por dia</option>
        <option value="">✏️ Personalizada (eu escolho início e fim)</option>
      </select>
      <div class="row"><div><label>Início</label><input name="startTime" id="mission-start" type="time" required value="08:00" onchange="A.missionWorkload()"></div>
      <div><label>Fim <span class="small muted" id="mission-end-note">(calculado: 8h)</span></label><input name="endTime" id="mission-end" type="time" required value="16:00"></div></div>
      <p class="small muted" id="mission-workload-note">⏱️ <b>8h por dia:</b> começa 08:00, termina 16:00. O funcionário vê a carga horária e o valor que ele recebe.</p>
      <label>Valor total que sua empresa paga (R$) <span class="pill red">você define</span></label>
      <input name="amount" id="mission-amount" type="number" min="0" step="0.01" required placeholder="Digite o valor" oninput="A.missionPreview()">
      <div id="mission-preview" class="cert-banner" style="background:#eef6ff;border:1px solid #93c5fd">Digite o valor para ver quanto o trabalhador recebe.</div>
      <label>Local — rua</label><input name="street" required value="${esc(addr.street||'')}" placeholder="Rua">
      <div class="row"><div><label>Número</label><input name="number" value="${esc(addr.number||'')}"></div>
      <div><label>Bairro</label><input name="neighborhood" value="${esc(addr.neighborhood||'')}"></div></div>
      <label>Cidade</label><input name="city" required value="${esc(addr.city||'')}" list="cuidago-cidades">
      <div class="row"><div><label>UF</label><input name="state" maxlength="2" value="${esc(addr.state||'MG')}"></div>
      <div><label>CEP</label><input name="zip" value="${esc(addr.zip||'')}" placeholder="00000-000"></div></div>
      <label>Complemento / ponto de referência</label><input name="complement" value="${esc(addr.complement||'')}" placeholder="Ex.: entrada pela portaria, procurar o gerente">
      <p class="small muted">📍 Endereço completo: o trabalhador vê este endereço e o botão de rota para chegar.</p>
      <label>Descrição / tarefas (opcional)</label><textarea name="description" rows="3" maxlength="1000" placeholder="Ex.: Empacotar compras no caixa 3, uniforme preto, procurar o gerente na chegada."></textarea>
      <label>Forma de pagamento</label>
      <div class="row">
        <button type="button" class="btn ${A.missionMethod!=='card'?'btn-blue':'btn-ghost'}" onclick="A.missionMethod='pix';render(true)">⚡ Pix</button>
        <button type="button" class="btn ${A.missionMethod==='card'?'btn-blue':'btn-ghost'}" onclick="A.missionMethod='card';render(true)">💳 Cartão</button>
      </div>
      <p class="small muted"><b>Pague antes:</b> a missão só libera para os trabalhadores depois da confirmação. Não existe pagar depois, na hora ou no fim.</p>
      <button class="btn btn-green" type="submit" id="mission-submit">Lançar missão e pagar</button>
    </form>
  </div>`;
}
A.missionWorkload = function(){
  const sel=document.getElementById('mission-workload'), st=document.getElementById('mission-start'), en=document.getElementById('mission-end');
  const note=document.getElementById('mission-workload-note'), endNote=document.getElementById('mission-end-note');
  if(!sel||!st||!en) return;
  const h=Number(sel.value);
  if(h){
    const [a,b]=String(st.value||'08:00').split(':').map(Number);
    const endMin=((a*60+(b||0))+h*60)%1440;
    en.value=String(Math.floor(endMin/60)).padStart(2,'0')+':'+String(endMin%60).padStart(2,'0');
    en.readOnly=true;
    if(endNote) endNote.textContent='(calculado: '+h+'h)';
    if(note) note.innerHTML='⏱️ <b>'+h+'h por dia:</b> começa '+esc(st.value)+', termina '+esc(en.value)+(endMin<=(a*60+(b||0))?' do dia seguinte':'')+'. O funcionário vê a carga horária e o valor que ele recebe.';
    if(document.getElementById('mission-amount') && document.getElementById('mission-amount').value) A.missionPreview();
  } else {
    en.readOnly=false;
    if(endNote) endNote.textContent='(você escolhe)';
    if(note) note.innerHTML='✏️ <b>Personalizada:</b> escolha início e fim. O funcionário vê as horas e o valor que ele recebe.';
  }
};
let missionPreviewTimer=null;
A.missionPreview = function(){
  const el = document.getElementById('mission-amount'); const box = document.getElementById('mission-preview');
  const btn = document.getElementById('mission-submit');
  if (!el || !box) return;
  const amount = Number(String(el.value||'').replace(',','.')) || 0;
  const clearRed = () => { el.style.border=''; el.style.background=''; el.style.color=''; if(btn){btn.disabled=false;btn.textContent='Lançar missão e pagar';} };
  if (!(amount>0)) { clearRed(); box.style.background='#eef6ff'; box.style.border='1px solid #93c5fd'; box.innerHTML = 'Digite o valor para ver quanto o trabalhador recebe.'; return; }
  box.innerHTML = 'Sua empresa paga <b>'+BRL(amount)+'</b> · calculando quanto o trabalhador recebe…';
  clearTimeout(missionPreviewTimer);
  missionPreviewTimer=setTimeout(async()=>{
    try{
      const sel=document.getElementById('mission-workload'), st=document.getElementById('mission-start'), en=document.getElementById('mission-end');
      const r=await api('POST','/missions/preview',{amount, workloadHours:sel&&sel.value?Number(sel.value):null, startTime:st?st.value:null, endTime:en?en.value:null});
      const b2=document.getElementById('mission-preview'), el2=document.getElementById('mission-amount'), btn2=document.getElementById('mission-submit');
      if(!b2) return;
      if(r.belowFloor){
        if(el2){ el2.style.border='2px solid #dc2626'; el2.style.background='#fef2f2'; el2.style.color='#991b1b'; }
        b2.style.background='#fef2f2'; b2.style.border='1px solid #dc2626';
        b2.innerHTML='⚠️ <b>Valor menor que o piso.</b>';
        if(btn2){ btn2.disabled=true; btn2.textContent='⚠️ Valor menor que o piso'; }
      } else {
        if(el2){ el2.style.border=''; el2.style.background=''; el2.style.color=''; }
        b2.style.background='#eef6ff'; b2.style.border='1px solid #93c5fd';
        b2.innerHTML='Sua empresa paga <b>'+BRL(r.amount)+'</b> → trabalhador recebe <b>'+BRL(r.workerAmount)+'</b>'+'.';
        if(btn2){ btn2.disabled=false; btn2.textContent='Lançar missão e pagar'; }
      }
    }catch(e){}
  },350);
};
A.submitMission = async function(ev){
  ev.preventDefault(); A.err=''; A.msg='';
  const f = new FormData(ev.target);
  const btn = ev.target.querySelector('button[type="submit"]');
  if (btn) { btn.disabled=true; btn.textContent='⏳ Lançando missão…'; }
  try {
    const r = await api('POST','/missions',{
      profession:f.get('profession'), title:f.get('title'), date:f.get('date'), schedulingMode:A.missionWhen==='scheduled'?'scheduled':'today',
      startTime:f.get('startTime'), endTime:f.get('endTime'), workloadHours:f.get('workloadHours')?Number(f.get('workloadHours')):null,
      amount:Number(String(f.get('amount')||'').replace(',','.')),
      description:f.get('description'), paymentMethod:A.missionMethod||'pix',
      address:{ street:f.get('street'), number:f.get('number'), neighborhood:f.get('neighborhood'), city:f.get('city'), state:f.get('state'), zip:f.get('zip'), complement:f.get('complement') },
    });
    await reloadMissions();
    A.tab='home';
    A.msg = r.mission && r.mission.status==='open'
      ? '✅ Missão lançada e paga! Já está visível para os trabalhadores.'
      : '🛒 Missão lançada! Pague abaixo (Pix ou cartão) — o trabalhador só vê depois do pagamento confirmado.';
    render(); window.scrollTo({top:0,behavior:'smooth'});
  } catch(e){ A.err=e.message; if (btn) { btn.disabled=false; btn.textContent='Lançar missão e pagar'; } render(true); }
  return false;
};
A.loadProfessionals = async function(){
  const prof=(document.getElementById('pro-prof')||{}).value||A.proProf||'';
  const city=(document.getElementById('pro-city')||{}).value||A.proCity||'';
  A.proProf=prof; A.proCity=city;
  try{ A.professionalsData=await api('GET','/missions/professionals?profession='+encodeURIComponent(prof)+'&city='+encodeURIComponent(city)); }catch(e){ A.err=e.message; }
  if(A.tab==='professionals'&&!isEditing()) render();
};
A.inviteProfessional = async function(proId){
  const sel=document.getElementById('invite-mission-'+proId); const missionId=sel?sel.value:'';
  if(!missionId){ A.err='Lance e pague uma missão aberta primeiro, depois chame o profissional para ela.'; render(); return; }
  try{ const r=await api('POST','/missions/'+missionId+'/invite',{professionalId:proId}); A.msg=r.message; }catch(e){ A.err=e.message; }
  render(); window.scrollTo({top:0,behavior:'smooth'});
};
function viewProfessionals(){
  const data=A.professionalsData; const missions=((A.missionsData||{}).missions||[]).filter(m=>m.status==='open');
  let h=`<h1>👥 Profissionais cadastrados</h1>${banner()}<p class="small muted">Veja por profissão e cidade e chame para uma missão sua já paga e aberta. Sem telefone/e-mail aqui — a chamada vai pelo app.</p>
  <div class="card"><label>Profissão</label><select id="pro-prof"><option value="">Todas</option>${WORKER_PROFESSIONS.map(([v,l])=>`<option value="${v}" ${A.proProf===v?'selected':''}>${l}</option>`).join('')}</select>
  <label>Cidade</label><input id="pro-city" value="${esc(A.proCity||'')}" placeholder="Ex.: Contagem" list="cuidago-cidades">
  <button class="btn btn-blue" onclick="A.loadProfessionals()">Buscar profissionais</button></div>`;
  if(!data) return h+`<div class="empty">Carregando profissionais…</div>`;
  const list=data.professionals||[];
  h+=`<h2>${list.length} profissional(is)</h2>`;
  h+=list.length?list.map(p=>`<div class="card"><div class="kv"><span><b>${esc(p.name)}</b></span><span class="pill ${p.online?'green':'grey'}">${p.online?'online':'offline'}</span></div>
  <p class="small">${esc(p.professionLabel)} · ${esc(p.city||'cidade não informada')} · ${esc(p.kind)}</p>
  ${missions.length?`<label>Chamar para qual missão paga?</label><select id="invite-mission-${p.id}">${missions.map(m=>`<option value="${m.id}">${esc(m.professionLabel)} · ${missionDateLabel(m)} · trabalhador recebe ${BRL(m.workerAmount)}</option>`).join('')}</select>
  <button class="btn btn-green" onclick="A.inviteProfessional('${p.id}')">📣 Chamar este profissional</button>`
  :`<p class="small muted">Para chamar: lance uma missão e pague antes. Com ela aberta, o botão de chamar aparece aqui.</p><button class="btn btn-blue btn-sm" onclick="A.goTab('new')">＋ Lançar missão</button>`}</div>`).join('')
  :`<div class="empty">Nenhum profissional aprovado neste filtro ainda.</div>`;
  return h;
}
function viewCompany(){
  if (A.tab==='professionals') return viewProfessionals();
  if (A.tab==='messages') return viewMessagesList();
  if (A.tab==='account') return viewAccountGeneric('Empresa', `
    <div class="kv"><span>Empresa</span><b>${esc(A.user.companyName||'—')}</b></div>
    <div class="kv"><span>Tipo</span><b>${esc(({supermercado:'🛒 Supermercado / atacarejo',padaria:'🥖 Padaria',casa_repouso:'🏡 Casa de repouso / ILPI',clinica:'🏥 Clínica / hospital',farmacia:'💊 Farmácia',restaurante:'🍽️ Restaurante / bar / lanchonete',varejo:'🏪 Loja / varejo',shopping:'🛍️ Shopping',hotel:'🏨 Hotel / motel',distribuidora:'📦 Distribuidora / depósito',pet_shop:'🐾 Pet shop',academia:'🏋️ Academia',posto_combustivel:'⛽ Posto de combustível',acougue:'🥩 Açougue',empresa_limpeza:'🧹 Empresa de limpeza',outra:'🏢 Outra empresa'})[A.user.companyType]||'—')}</b></div>
    <div class="kv"><span>CNPJ</span><b>${esc(A.user.cnpj||'—')}</b></div>
    <div class="kv"><span>Cadastro</span><b>${A.user.approvalStatus==='approved'?'✅ aprovado':'⏳ aguardando aprovação da Gestora'}</b></div>
    ${A.user.companyPhoto?`<img src="${A.user.companyPhoto}" alt="Foto da empresa" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px;margin:8px 0">`:'<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Falta a foto da empresa</b> (logotipo ou fachada). Sem ela você não lança missão.</div>'}
    <label>Foto da empresa — logotipo ou fachada</label><input type="file" accept="image/*" onchange="A.uploadCompanyPhoto(this)">`);
  if (A.tab==='new') {
    if (A.user.approvalStatus!=='approved') return `<h1>＋ Lançar missão 5x2</h1>${banner()}<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⏳ <b>Sua empresa aguarda aprovação da Gestora.</b> Assim que aprovar, você lança a missão aqui, paga antes por Pix/cartão e o trabalhador aceita pelo celular.</div>`;
    return viewCompanyNew();
  }
  const data = A.missionsData;
  let h = `<h1>🛒 Olá, ${esc(A.user.companyName||(A.user.name||'').split(' ')[0])}</h1>${banner()}`;
  if (A.user.approvalStatus!=='approved') h += `<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⏳ <b>Cadastro aguardando aprovação da Gestora.</b> Depois de aprovado, toque em “Lançar missão”, pague antes e o trabalhador aceita pelo celular.</div>`;
  else h += `<button class="btn btn-green" onclick="A.goTab('new')">＋ Lançar missão 5x2</button>
  <p class="small muted">Trabalhador só vê missão já paga e recebe o valor mostrado ao lançar.</p>`;
  if (!data) return h + `<div class="empty">Carregando suas missões…</div>`;
  const missions = data.missions || [];
  if (!missions.length) return h + `<div class="empty">Nenhuma missão ainda. Lance a primeira: função, dia, horário, local e o valor que sua empresa define.</div>`;
  h += `<h2>Suas missões</h2>` + missions.map(m=>missionCardHtml(m,'company')).join('');
  return h;
}
function viewWorker(){
  if (A.tab==='messages') return viewMessagesList();
  if (A.tab==='wallet') return viewWalletGeneric('Trabalhador(a)');
  if (A.tab==='account') return viewAccountGeneric('Trabalhador(a)', `
    <div class="kv"><span>Funções que você faz</span><b>${esc(workerProfessionsLabel(A.user))}</b></div>
    <div class="kv"><span>Locais onde quer trabalhar</span><b>${esc(workerPlacesLabel(A.user.workerPlaces))}</b></div>
    <div class="kv"><span>Cidade</span><b>${esc(A.user.city||'—')}</b></div>`);
  const data = A.missionsData;
  const isWorkerTab = A.user.role==='worker';
  let h = `<h1>${isWorkerTab?'🧺':'🛒'} Olá, ${esc((A.user.name||'').split(' ')[0])}</h1>${banner()}
  <p class="small muted">${isWorkerTab?'Aqui só aparece missão <b>já paga</b> pela empresa.':'<b>Missões de empresas</b> (supermercado, padaria, farmácia…), separadas do pedido de família/corrida. Você pode pegar um bico de outra função: caixa, empacotador, repositor… Só aparece missão <b>já paga</b>.'} Aceite ou recuse pelo celular; compareça, conclua e o repasse cai na sua carteira (Pix imediato; cartão em até 2 dias úteis).</p>`;
  if (!data) return h + `<div class="empty">Carregando missões pagas…</div>`;
  const missions = data.missions || [];
  const mine = missions.filter(m=>m.mine);
  const open = missions.filter(m=>!m.mine && m.status==='open');
  if (mine.length) h += `<h2>Suas missões</h2>` + mine.map(m=>missionCardHtml(m,'worker')).join('');
  h += `<h2>Missões abertas e pagas</h2>`;
  h += open.length ? open.map(m=>missionCardHtml(m,'worker')).join('')
    : `<div class="empty">Nenhuma missão paga aberta agora. Quando uma empresa lançar e pagar, ela aparece aqui com função, valor, horas e local — e você é avisado.</div>`;
  return h;
}
/* Gestora: aba Missões Empresas — comissão editável, missões, empresas e
   trabalhadores (ativar/desativar/editar campos básicos). */
A.refreshManagerMissions = async function(renderAfter){
  try { A.manager.missions = await api('GET','/manager/missions');
    if (renderAfter!==false && A.tab==='missions' && !isEditing()) render();
  } catch(e){ if (renderAfter!==false) { A.err=e.message; render(); } }
};
A.setMgrMissionFilter = function(f){ A.mgrMissionFilter=f; render(); };
A.saveMissionCommission = async function(ev){
  ev.preventDefault(); A.err=''; A.msg='';
  const f = new FormData(ev.target);
  try { const r = await api('PUT','/manager/missions/config',{commissionPct:Number(String(f.get('commissionPct')||'').replace(',','.')), minAmounts:{'6':Number(String(f.get('min6')||'').replace(',','.')), '8':Number(String(f.get('min8')||'').replace(',','.')), '10':Number(String(f.get('min10')||'').replace(',','.')), '12':Number(String(f.get('min12')||'').replace(',','.'))}});
    A.msg=r.message; await A.refreshManagerMissions(false);
    try { A.settings = await api('GET','/settings'); } catch(e){}
  } catch(e){ A.err=e.message; }
  render(); window.scrollTo({top:0,behavior:'smooth'});
  return false;
};
A.mgrMissionPersonSave = async function(id){
  const val = x => { const el=document.getElementById('mp-'+id+'-'+x); return el?el.value.trim():''; };
  const body = { name:val('name'), phone:val('phone'), email:val('email') };
  if (document.getElementById('mp-'+id+'-companyName')) {
    body.companyName=val('companyName'); body.companyType=val('companyType');
    body.cnpj=val('cnpj'); body.responsible=val('responsible');
  }
  if (document.querySelector('input[name="mp-'+id+'-workerProfessions"]')) {
    body.workerProfessions=[...document.querySelectorAll('input[name="mp-'+id+'-workerProfessions"]:checked')].map(el=>el.value);
    if (!body.workerProfessions.length) { A.err='Marque pelo menos uma profissão do trabalhador.'; render(); return; }
    body.workerProfession=body.workerProfessions[0]; body.city=val('city');
  }
  A.err=''; A.msg='';
  try { await api('PATCH','/manager/people/'+id,body); A.msg='✅ Cadastro atualizado.'; await A.refreshManagerMissions(false); }
  catch(e){ A.err=e.message; }
  render();
};
A.uploadCompanyPhoto = async function(input){ const file=input.files&&input.files[0]; if(!file) return; try{ const dataUrl=await fileToDataURL(file,900,0.85); const r=await api('POST','/me/company-photo',{companyPhoto:dataUrl}); A.user=r.user; A.msg='✅ Foto da empresa salva.'; }catch(e){ A.err=e.message; } render(); };
A.mgrMissionPersonToggle = async function(id, action){
  A.err=''; A.msg='';
  try {
    if (action==='approve') { await api('PATCH','/manager/people/'+id,{approvalStatus:'approved',disabled:false}); A.msg='✅ Ativado/aprovado.'; }
    else if (action==='disable') { if(!confirm('Desativar este cadastro? A pessoa/empresa perde o acesso até você reativar.')) return; await api('PATCH','/manager/people/'+id,{disabled:true}); A.msg='🚫 Desativado.'; }
    else if (action==='enable') { await api('PATCH','/manager/people/'+id,{disabled:false,approvalStatus:'approved'}); A.msg='✅ Reativado.'; }
    await A.refreshManagerMissions(false);
  } catch(e){ A.err=e.message; }
  render();
};
A.mgrVerify = async function(id,status){
  const note = prompt(status==='conferido'?'Observação da conferência (opcional):':'Motivo/observação:','') ;
  if(note===null) return;
  A.err=''; A.msg='';
  try{ await api('PATCH','/manager/people/'+id+'/verification',{status,note}); A.msg='✅ Verificação registrada.'; await A.refreshManagerMissions(false); }
  catch(e){ A.err=e.message; }
  render();
};
function mgrMissionPersonHtml(u){
  const isCompany = u.role==='company';
  const status = u.disabledAt ? '🚫 desativado' : u.approvalStatus==='approved' ? '✅ ativo' : u.approvalStatus==='rejected' ? '🚫 recusado' : '⏳ aguardando aprovação';
  const personPhoto = isCompany ? u.companyPhoto : u.photo;
  return `<div class="card">
    ${personPhoto?`<img src="${personPhoto}" alt="${isCompany?'Foto/logo/fachada da empresa':'Foto do rosto do trabalhador (câmera ao vivo)'}" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px;margin-bottom:8px">`:`<div class="cert-banner" style="background:#fef3c7;border:1px solid #f59e0b">⚠️ <b>Sem foto</b> — ${isCompany?'empresa sem logotipo/fachada (cadastro antigo): peça a foto antes de aprovar.':'trabalhador sem foto do rosto ao vivo: não aprove até tirar pela câmera.'}</div>`}
    <div class="kv"><span><b>${esc(isCompany?(u.companyName||u.name):u.name)}</b> <span class="small muted">${esc(u.email||'')}</span></span><span class="pill ${u.disabledAt||u.approvalStatus==='rejected'?'red':u.approvalStatus==='approved'?'green':'amber'}">${status}</span></div>
    <p class="small muted" style="margin:4px 0">${isCompany
      ? esc(({supermercado:'🛒 Supermercado / atacarejo',padaria:'🥖 Padaria',casa_repouso:'🏡 Casa de repouso / ILPI',clinica:'🏥 Clínica / hospital',farmacia:'💊 Farmácia',restaurante:'🍽️ Restaurante / bar / lanchonete',varejo:'🏪 Loja / varejo',shopping:'🛍️ Shopping',hotel:'🏨 Hotel / motel',distribuidora:'📦 Distribuidora / depósito',pet_shop:'🐾 Pet shop',academia:'🏋️ Academia',posto_combustivel:'⛽ Posto de combustível',acougue:'🥩 Açougue',empresa_limpeza:'🧹 Empresa de limpeza',outra:'🏢 Outra empresa'})[u.companyType]||'') + ' · CNPJ ' + esc(u.cnpj||'—') + ' · responsável ' + esc(u.responsible||u.name||'—')
      : esc(workerProfessionsLabel(u)) + (u.city?' · '+esc(u.city):'') + '<br>📍 Quer trabalhar em: ' + esc(workerPlacesLabel(u.workerPlaces))}
      · ${u.missionsCount||0} missão(ões) · cadastro ${dt(u.createdAt)}<br>📜 Termos: ${u.termsVersion?('aceitos · versão '+esc(u.termsVersion)+(u.termsAcceptedAt?' · '+dt(u.termsAcceptedAt):'')):'sem registro de aceite (cadastro antigo)'}<br>🔎 Verificação guardada: <b>${esc((u.verification&&u.verification.status)||'pendente_conferencia_gestora')}</b>${u.verification&&u.verification.docs&&u.verification.docs.length?' · docs: '+esc(u.verification.docs.join(', ')):''}${u.verification&&u.verification.reviewedAt?' · conferido '+dt(u.verification.reviewedAt):''}${u.verification&&u.verification.note?' · obs: '+esc(u.verification.note):''}</p>
    <div class="row" style="gap:8px;margin:4px 0"><button class="btn btn-green btn-sm" onclick="A.mgrVerify('${u.id}','conferido')">🔎 Marcar documentos conferidos</button><button class="btn btn-ghost btn-sm" onclick="A.mgrVerify('${u.id}','recusado')">Recusar verificação</button></div>
    <div class="row"><div><label>Nome</label><input id="mp-${u.id}-name" value="${esc(u.name||'')}"></div>
    <div><label>Telefone</label><input id="mp-${u.id}-phone" value="${esc(u.phone||'')}"></div></div>
    <label>E-mail</label><input id="mp-${u.id}-email" value="${esc(u.email||'')}">
    ${isCompany?`<div class="row"><div><label>Nome da empresa</label><input id="mp-${u.id}-companyName" value="${esc(u.companyName||'')}"></div>
    <div><label>Tipo</label><select id="mp-${u.id}-companyType">
      <option value="supermercado" ${u.companyType==='supermercado'?'selected':''}>🛒 Supermercado / atacarejo</option>
      <option value="padaria" ${u.companyType==='padaria'?'selected':''}>🥖 Padaria</option><option value="casa_repouso" ${u.companyType==='casa_repouso'?'selected':''}>🏡 Casa de repouso / ILPI</option><option value="clinica" ${u.companyType==='clinica'?'selected':''}>🏥 Clínica / hospital</option><option value="farmacia" ${u.companyType==='farmacia'?'selected':''}>💊 Farmácia</option><option value="restaurante" ${u.companyType==='restaurante'?'selected':''}>🍽️ Restaurante / bar / lanchonete</option><option value="varejo" ${u.companyType==='varejo'?'selected':''}>🏪 Loja / varejo</option><option value="shopping" ${u.companyType==='shopping'?'selected':''}>🛍️ Shopping</option><option value="hotel" ${u.companyType==='hotel'?'selected':''}>🏨 Hotel / motel</option><option value="distribuidora" ${u.companyType==='distribuidora'?'selected':''}>📦 Distribuidora / depósito</option><option value="pet_shop" ${u.companyType==='pet_shop'?'selected':''}>🐾 Pet shop</option><option value="academia" ${u.companyType==='academia'?'selected':''}>🏋️ Academia</option><option value="posto_combustivel" ${u.companyType==='posto_combustivel'?'selected':''}>⛽ Posto de combustível</option><option value="acougue" ${u.companyType==='acougue'?'selected':''}>🥩 Açougue</option><option value="empresa_limpeza" ${u.companyType==='empresa_limpeza'?'selected':''}>🧹 Empresa de limpeza</option><option value="outra" ${u.companyType==='outra'?'selected':''}>🏢 Outra empresa</option></select></div></div>
    <div class="row"><div><label>CNPJ</label><input id="mp-${u.id}-cnpj" value="${esc(u.cnpj||'')}"></div>
    <div><label>Responsável</label><input id="mp-${u.id}-responsible" value="${esc(u.responsible||'')}"></div></div>`
    :`<label>Profissões que faz — pode marcar várias</label>
    <div class="card" style="margin:4px 0 10px">${WORKER_PROFESSIONS.map(([v,l])=>`<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="mp-${u.id}-workerProfessions" value="${v}" ${workerProfessionsOf(u).includes(v)?'checked':''} style="width:auto"> <span>${l}</span></label>`).join('')}</div>
    <label>Cidade</label><input id="mp-${u.id}-city" value="${esc(u.city||'')}">`}
    <div class="row" style="gap:8px;margin-top:8px">
      <button class="btn btn-blue btn-sm" onclick="A.mgrMissionPersonSave('${u.id}')">Salvar</button>
      ${u.approvalStatus!=='approved' && !u.disabledAt ? `<button class="btn btn-green btn-sm" onclick="A.mgrMissionPersonToggle('${u.id}','approve')">✅ Aprovar / ativar</button>`:''}
      ${u.disabledAt ? `<button class="btn btn-green btn-sm" onclick="A.mgrMissionPersonToggle('${u.id}','enable')">✅ Reativar</button>`
        : `<button class="btn btn-ghost btn-sm" onclick="A.mgrMissionPersonToggle('${u.id}','disable')">🚫 Desativar</button>`}
    </div>
  </div>`;
}
function viewManagerMissions(){
  const data = A.manager.missions;
  let h = `<h1>🛒 Missões Empresas 5x2</h1>${banner()}
  <p class="small muted">Supermercado/padaria lança a missão, <b>paga antes</b> (Pix/cartão), trabalhador aceita pelo celular e a plataforma repassa na conclusão. Trabalhador nunca vê missão não paga.</p>`;
  if (!data) return h + `<div class="empty">Carregando missões, empresas e trabalhadores…</div><button class="btn btn-blue" onclick="A.refreshManagerMissions(true)">Atualizar agora</button>`;
  const t = data.totals || {};
  h += `<div class="card"><h3 style="margin-top:0">💰 Comissão do CuidaGo</h3>
    <p class="small">Taxa definida aqui na Gestora. Mudar aqui vale só para as <b>próximas</b> missões: missão já lançada mantém a taxa travada dela.</p>
    <form onsubmit="return A.saveMissionCommission(event)">
      <label>Comissão das próximas missões (%)</label>
      <input name="commissionPct" type="number" min="0" max="90" step="0.5" required value="${esc(data.commissionPct)}">
      <label>Piso mínimo que a empresa paga — 6h (R$)</label><input name="min6" type="number" min="0" step="0.01" required value="${esc((data.minAmounts||{})['6']!=null?(data.minAmounts||{})['6']:'')}">
      <label>Piso mínimo que a empresa paga — 8h (R$)</label><input name="min8" type="number" min="0" step="0.01" required value="${esc((data.minAmounts||{})['8']!=null?(data.minAmounts||{})['8']:'')}">
      <label>Piso mínimo que a empresa paga — 10h (R$)</label><input name="min10" type="number" min="0" step="0.01" required value="${esc((data.minAmounts||{})['10']!=null?(data.minAmounts||{})['10']:'')}">
      <label>Piso mínimo que a empresa paga — 12h (R$)</label><input name="min12" type="number" min="0" step="0.01" required value="${esc((data.minAmounts||{})['12']!=null?(data.minAmounts||{})['12']:'')}">
      <p class="small muted">Empresa não vê piso antes: campo valor vazio. Se lançar abaixo, fica <b style="color:#dc2626">vermelho</b>, mostra só “valor menor que o piso” (sem revelar o piso) e <b>não publica nem paga</b> até corrigir.</p>
      <button class="btn btn-green" type="submit">Salvar comissão e piso</button>
    </form></div>
  <div class="card"><div class="kv"><span>Missões</span><b>${t.missions||0}</b></div>
    <div class="kv"><span>Abertas e pagas (aguardando trabalhador)</span><b>${t.open||0}</b></div>
    <div class="kv"><span>Aguardando pagamento da empresa</span><b>${t.awaitingPayment||0}</b></div>
    <div class="kv"><span>Concluídas</span><b>${t.completed||0}</b></div>
    <div class="kv"><span>Comissão ganha (concluídas, antes taxa Asaas)</span><b>${BRL(t.commissionEarned||0)}</b></div>
    <div class="kv"><span>Repassado a trabalhadores</span><b>${BRL(t.workerPaid||0)}</b></div></div>`;
  const filters = [['all','📋 Todas'],['awaiting_payment','💳 Aguard. pagamento'],['open','🟢 Abertas pagas'],['accepted','✅ Aceitas'],['awaiting_confirmation','🏁 Aguard. confirmação'],['completed','✔️ Concluídas'],['cancelled','✖️ Canceladas/expiradas']];
  h += `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">${filters.map(([id,label])=>`<button class="btn btn-sm ${A.mgrMissionFilter===id?'btn-blue':'btn-ghost'}" style="width:auto" onclick="A.setMgrMissionFilter('${id}')">${label}</button>`).join('')}</div>`;
  let missions = data.missions || [];
  if (A.mgrMissionFilter==='cancelled') missions = missions.filter(m=>['cancelled','expired','expired_unpaid'].includes(m.status));
  else if (A.mgrMissionFilter!=='all') missions = missions.filter(m=>m.status===A.mgrMissionFilter);
  h += `<h2>Missões (${missions.length})</h2>`;
  h += missions.length ? missions.slice(0,100).map(m=>missionCardHtml(m,'manager')).join('') : `<div class="empty">Nenhuma missão neste filtro.</div>`;
  h += `<h2>🏢 Empresas (${(data.companies||[]).length})</h2>`;
  h += (data.companies||[]).length ? data.companies.slice(0,100).map(mgrMissionPersonHtml).join('') : `<div class="empty">Nenhuma empresa cadastrada ainda. Ela entra pela página principal em “Mercados / Empresas”.</div>`;
  h += `<h2>🧺 Trabalhadores (${(data.workers||[]).length})</h2>`;
  h += (data.workers||[]).length ? data.workers.slice(0,100).map(mgrMissionPersonHtml).join('') : `<div class="empty">Nenhum trabalhador cadastrado ainda. Ele entra pela página principal em “Sou trabalhador(a)”.</div>`;
  return h;
}

function viewManager(){
  if (A.tab==='dashboard' || A.tab==='home') return viewManagerDashboard();
  if (A.tab==='orders') return viewManagerOrders();
  if (A.tab==='passwords') return viewManagerPasswords();
  if (A.tab==='monitoring') return viewManagerMonitoring();
  if (A.tab==='statement') return viewManagerStatement();
  if (A.tab==='finances') return viewManagerFinances();
  if (A.tab==='ads') return viewManagerAds();
  if (A.tab==='radar') return viewManagerRadar();
  if (A.tab==='buscador') return viewManagerBuscador();
  if (A.tab==='mega') return viewManagerMega();
  if (A.tab==='materiais') return viewManagerMateriais();
  if (A.tab==='distribui') return viewManagerDistribui();
  if (A.tab==='alerts') return viewManagerAlerts();
  if (A.tab==='rentals') return viewManagerRentals();
  if (A.tab==='missions') return viewManagerMissions();
  if (A.tab==='people') return viewManagerPeople();
  return viewManagerPrices();
}

A.refreshManagerDashboard = async function(renderAfter){
  try { const v=await api('GET','/manager/dashboard'); A.manager.dashboard=v; A.manager.notifications=v.notifications||[];
    A.managerPasswordPending=(v.attention&&v.attention.passwordPending)||0;
    A.managerRentalPending=(v.attention&&v.attention.rentalsPending)||0;
    if (!A.managerNotificationSeenIds) A.managerNotificationSeenIds=new Set((v.notifications||[]).map(n=>n.id));
    if (renderAfter && A.tab==='dashboard' && !isEditing()) render();
  } catch(e){ if(renderAfter){A.err=e.message;render();} }
};
A.openManagerPerson = async function(userId, notificationId){
  A.highlightPersonId=userId||''; A.peopleSearch=''; A.peopleRoleFilter='all'; A.peopleStatusFilter='all';
  if (notificationId) { try { const r=await api('POST','/manager/notifications/read',{id:notificationId}); A.manager.notifications=r.notifications||[]; if(A.manager.dashboard){A.manager.dashboard.notifications=A.manager.notifications;A.manager.dashboard.unreadNotifications=r.unread;} } catch(e){} }
  A.goTab('people');
  setTimeout(()=>{ const el=document.getElementById('manager-person-'+userId); if(el) el.scrollIntoView({behavior:'smooth',block:'center'}); },700);
};
A.markManagerNotificationsRead = async function(){
  try { const r=await api('POST','/manager/notifications/read',{}); A.manager.notifications=r.notifications||[];
    if(A.manager.dashboard){A.manager.dashboard.notifications=A.manager.notifications;A.manager.dashboard.unreadNotifications=0;}
    A.msg='Avisos marcados como lidos.'; render(); } catch(e){A.err=e.message;render();}
};
A.openManagerNotification = async function(id){
  A.openManagerNotificationId=id||'';
  render();
  try { const r=await api('POST','/manager/notifications/read',{id}); A.manager.notifications=r.notifications||[];
    if(A.manager.dashboard){A.manager.dashboard.notifications=A.manager.notifications;A.manager.dashboard.unreadNotifications=r.unread;}
    if(A.tab==='dashboard') render();
  } catch(e){}
};
A.closeManagerNotification = function(){ A.openManagerNotificationId=''; render(); };
A.scrollToManagerNotifications = function(){ const el=document.getElementById('manager-notifications'); if(el) el.scrollIntoView({behavior:'smooth',block:'start'}); };
A.managerQuickPeople = function(role,status){ A.peopleRoleFilter=role||'all'; A.peopleStatusFilter=status||'all'; A.peopleSearch=''; A.goTab('people'); };
function managerRoleLabel(u){
  const vt=(u&&u.vehicleTypes)||[];
  if(u.role==='family')return'👨‍👩‍👧 Familiar'; if(u.role==='caregiver'&&u.professionalType==='cleaner')return'🧹 Faxineiro(a)'; if(u.role==='caregiver')return'🧑‍⚕️ Cuidador(a)';
  if(u.role==='pharmacy')return'🏪 Loja/farmácia'; if(u.role==='rental')return'🛏️ Locador de camas/utensílios';
  if(u.role==='company')return'🛒 Empresa (missões 5x2)'; if(u.role==='worker')return'🧺 Trabalhador (missões 5x2)';
  if(vt.includes('moto')&&vt.includes('car'))return'🚗🛵 Motorista/motoqueiro';
  if(vt.includes('car')||u.role==='driver')return'🚗 Motorista'; return'🛵 Motoqueiro';
}
// Aba Pedidos da Gestora (Bruno 2026-12-22): moto, carro, cuidador, faxina,
// farmácia e lojinha num lugar só, com filtro e detalhe ao tocar.
A.refreshManagerOrders = async function(renderAfter){
  try { const v = await api('GET','/manager/all-orders'); A.manager.allOrders = v;
    A.mgrOrdersSignature = JSON.stringify((v.orders||[]).map(o=>[o.id,o.status,o.professionalName||'']));
    if (renderAfter && A.tab==='orders' && !isEditing()) render();
  } catch(e){ if (renderAfter) { A.err = e.message; render(); } }
};
A.setMgrOrderCat = function(c){ A.mgrOrderCat = c; render(); };
A.setMgrOrderStatus = function(st){ A.mgrOrderStatus = st; render(); };
A.openManagerOrder = function(id){ A.openManagerOrderId = id || ''; render(); };
// Pedido clicável de qualquer lugar da Gestora (Bruno 2026-12-22): painel,
// monitoramento, SOS e contadores abrem a aba Pedidos já no detalhe certo.
A.openManagerOrderFrom = async function(id){
  A.mgrOrderCat = 'all'; A.mgrOrderStatus = 'all';
  A.screen = 'app'; A.tab = 'orders'; A.currentOrder = null; A.currentChat = null;
  A.openManagerOrderId = id || '';
  render();
  await A.refreshManagerOrders(false);
  if (id && !(A.manager.allOrders && (A.manager.allOrders.orders||[]).some(o=>o.id===id))) {
    A.err = 'Não achei esse pedido na lista atual. Atualizei a aba Pedidos para você conferir.';
  }
  render();
};
A.managerOrdersTab = function(cat, status){
  A.mgrOrderCat = cat || 'all'; A.mgrOrderStatus = status || 'all'; A.openManagerOrderId = '';
  A.goTab('orders');
};
A.closeManagerOrder = function(){ A.openManagerOrderId = ''; render(); };
function mgrOrderPill(o){
  const map = { aguardando_pagamento:'red', aguardando:'amber', aceito:'blue', em_andamento:'green', concluido:'green', cancelado:'red' };
  return `<span class="pill ${map[o.statusGroup]||'grey'}">${esc(o.statusLabel)}</span>`;
}
function viewManagerOrders(){
  const data = A.manager.allOrders;
  let h = `<h1>🧾 Pedidos</h1>${banner()}`;
  if (!data) return h + `<div class="empty">Carregando todos os pedidos — cuidador, faxina, moto, carro, farmácia e lojinha…</div><button class="btn btn-blue" onclick="A.refreshManagerOrders(true)">Atualizar agora</button>`;
  const all = data.orders || [], counts = data.counts || { byCategory:{}, byStatus:{} };
  const cats = [['all','📋 Todos'],['cuidador','🧑‍⚕️ Cuidador'],['faxina','🧹 Faxina'],['moto','🛵 Moto'],['carro','🚗 Carro'],['farmacia','💊 Farmácia'],['lojinha','🛒 Lojinha']];
  const stats = [['all','Todos'],['aguardando_pagamento','💳 Aguard. pagamento'],['aguardando','⏳ Aguardando'],['aceito','✅ Aceito'],['em_andamento','▶️ Em andamento'],['concluido','✔️ Concluído'],['cancelado','✖️ Cancelado']];
  h += `<p class="muted small">Tudo que as pessoas pediram, do mais novo para o mais antigo. Toque num pedido para ver o detalhe. Atualizado ${ageText(data.generatedAt)}.</p>`;
  h += `<div class="radar-chips">${cats.map(([id,label])=>`<button class="radar-chip ${A.mgrOrderCat===id?'sel':''}" onclick="A.setMgrOrderCat('${id}')">${label} (${id==='all'?(counts.total||0):(counts.byCategory[id]||0)})</button>`).join('')}</div>`;
  h += `<div class="radar-chips">${stats.map(([id,label])=>`<button class="radar-chip ${A.mgrOrderStatus===id?'sel':''}" onclick="A.setMgrOrderStatus('${id}')">${label} (${id==='all'?(counts.total||0):(counts.byStatus[id]||0)})</button>`).join('')}</div>`;
  const list = all.filter(o => (A.mgrOrderCat==='all' || o.category===A.mgrOrderCat) && (A.mgrOrderStatus==='all' || o.statusGroup===A.mgrOrderStatus));
  h += list.length ? list.map(o=>`<div class="card" onclick="A.openManagerOrder('${esc(o.id)}')" style="cursor:pointer">
    <div class="kv"><span><b>${esc(o.categoryLabel)}</b> · ${esc(o.title)}</span><b>${BRL(o.total)}</b></div>
    <div class="meta">👤 ${esc(o.familyName || '—')} · 🕐 ${dt(o.createdAt)}</div>
    <div class="meta">${o.professionalName ? '✅ ' + esc(o.professionalLabel) + ': <b>' + esc(o.professionalName) + '</b>' : '⏳ Nenhum profissional ainda'}</div>
    <div style="margin-top:6px">${mgrOrderPill(o)} <b>Toque para ver o detalhe ›</b></div>
  </div>`).join('')
    : `<div class="empty">Nenhum pedido neste filtro ainda. Quando alguém pedir cuidador, faxina, moto, carro, farmácia ou lojinha, aparece aqui na hora.</div>`;
  const open = all.find(o => o.id === A.openManagerOrderId);
  if (open) {
    h += `<div class="install-backdrop" role="dialog" aria-modal="true" aria-label="Detalhe do pedido" onclick="if(event.target===this)A.closeManagerOrder()"><div class="install-panel">
      <h2 style="margin-top:0">${esc(open.categoryLabel)} — ${esc(open.title)}</h2>
      <div class="kv"><span>Situação</span><b>${esc(open.statusLabel)}</b></div>
      <div class="kv"><span>Quem pediu</span><b>${esc(open.familyName || '—')}</b></div>
      <div class="kv"><span>${esc(open.professionalLabel)}</span><b>${esc(open.professionalName || 'ninguém ainda')}</b></div>
      <div class="kv"><span>Pedido feito em</span><b>${dt(open.createdAt)}</b></div>
      <div class="kv"><span>Valor</span><b>${BRL(open.total)}</b></div>
      ${(open.detail||[]).map(d=>`<div class="kv"><span>${esc(d[0])}</span><b>${esc(d[1])}</b></div>`).join('')}
      <h3 style="margin:14px 0 6px">💬 Mensagem para ${esc(String(open.familyName||'quem pediu').trim().split(/\s+/)[0])}</h3>
      ${(open.thread&&open.thread.length)?open.thread.map(m=>`<div class="card" style="margin:6px 0;padding:10px"><p style="margin:0">${esc(m.text)}</p><div class="small muted">${dt(m.createdAt)} · ${m.readAt?'✅ lida':'⏳ ainda não lida — está piscando no app dela'}</div></div>`).join(''):'<p class="small muted">Nenhuma mensagem neste pedido ainda. Se o pedido não foi concluído, fale com ela daqui mesmo.</p>'}
      ${open.familyId ? `<form onsubmit="return A.sendOrderMessage(event,'${esc(open.id)}','${esc(open.source||'')}','${esc(open.familyId)}','${esc(String(open.familyName||'').replace(/'/g,''))}','${esc(String(open.categoryLabel+' — '+open.title).replace(/'/g,''))}')">
        <textarea name="message" required maxlength="2000" placeholder="Ex.: Olá! Vi seu pedido e ele ficou aguardando pagamento. Quer que eu te ajude a concluir?" oninput="A.orderMsgDraft=this.value">${esc(A.orderMsgDraft||'')}</textarea>
        <button class="btn btn-green" type="submit">💬 Enviar mensagem neste pedido</button></form>
      <button class="btn btn-ghost btn-sm" onclick="A.talkToPerson('${esc(open.familyId)}','${esc(String(open.familyName||'').replace(/'/g,''))}')">Abrir em Mensagens</button>` : ''}
      <button class="btn btn-ghost" onclick="A.closeManagerOrder()">Fechar</button>
    </div></div>`;
  }
  return h;
}

// Aba Senhas pendentes (Bruno 2026-12-22): o envio é AUTOMÁTICO — código
// de recuperação e provisória vão direto ao celular da pessoa. Só aparece
// aqui quem o automático não alcançou (sem notificação ativa no aparelho
// dela). Clicar na notificação/pendência cai direto nesta aba, na pessoa
// certa — nunca na lista de todos. Enviou, sai da lista.
A.refreshPasswordPendencies = async function(renderAfter){
  try { const v=await api('GET','/manager/password-pendencies'); applyPasswordPendencies(v);
    if (renderAfter && A.tab==='passwords' && !isEditing()) render();
  } catch(e){ if(renderAfter){A.err=e.message;render();} }
};
A.openPasswordPendencies = async function(userId){
  A.highlightPasswordUserId=userId||'';
  A.screen='app'; A.tab='passwords'; A.currentOrder=null; A.currentChat=null; A.err=''; A.msg='';
  render();
  await A.refreshPasswordPendencies(false);
  render();
  if (userId) setTimeout(()=>{ const el=document.getElementById('password-pending-'+userId); if(el) el.scrollIntoView({behavior:'smooth',block:'center'}); },120);
};

// Contador da aba Senhas: sempre o número REAL de pendências abertas.
// Resolveu uma (push, WhatsApp ou repasse confirmado), cai na hora —
// 4, 3, 2, 1, 0 e para de piscar (Bruno 2026-12-22).
function applyPasswordPendencies(v){
  if(!v) return;
  A.manager.passwordPendencies=v;
  A.managerPasswordPending=(v.pending||[]).length;
  setTabbar();
}
// Push não chegou: painel de repasse com WhatsApp (abre o WhatsApp do
// Bruno com a mensagem pronta — ele confere e toca enviar lá), copiar
// mensagem e a provisória na tela para repassar conferindo a identidade.
function passwordRelayPanelHtml(){
  const r=A.passwordRelay; if(!r) return '';
  const first=String(r.name||'a pessoa').trim().split(/\s+/)[0];
  const channelsHtml=(r.channels||[]).map(c=>`<p class="small" style="margin:4px 0">${c.sent?'✅':'⚠️'} <b>${esc(c.label)}:</b> ${esc(c.detail||'')}</p>`).join('');
  return `<div class="card" style="border:3px solid #16a34a">
    <h3 style="margin-top:0">📲 Um clique disparou a senha para ${esc(first)}</h3>
    ${channelsHtml}
    <p class="small">A senha provisória é:</p>
    <p style="font-size:34px;font-weight:800;letter-spacing:4px;text-align:center;margin:8px 0">${esc(r.provisional)}</p>
    <p class="small muted">Vale 48 horas, uso único. Ela entra com o e-mail ${esc(r.email||'')} e essa senha, e o app obriga criar a senha nova na hora. Confira a identidade antes de passar.</p>
    ${r.whatsappUrl
      ? `<button type="button" class="btn btn-green" onclick="A.relayWhatsApp()">💬 Enviar pelo WhatsApp para ${esc(r.phone||first)}</button>
         <p class="small muted">Abre o <b>seu</b> WhatsApp com a mensagem pronta — confira e toque em enviar lá. Não é envio automático do sistema.</p>`
      : `<p class="small"><b>Sem WhatsApp nesse número</b> (${esc(r.phone||'sem telefone')}). Use SMS ou ligue para ela aqui embaixo.</p>`}
    ${r.mailtoUrl?`<button type="button" class="btn btn-blue" onclick="A.relayEmail()">📧 Enviar por e-mail para ${esc(r.email)}</button>
    <p class="small muted">Abre o <b>seu</b> e-mail com a mensagem pronta — confira e toque em enviar lá. Gratuito. ${r.autoEmail?'O e-mail automático também está ligado.':'E-mail 100% automático liga quando a conta gratuita de e-mail for configurada.'}</p>`:''}
    ${r.smsUrl?`<button type="button" class="btn btn-ghost btn-sm" onclick="A.relaySms()">✉️ SMS pelo seu celular (gratuito, se ela não tiver WhatsApp)</button>
    <p class="small muted">Abre o app de mensagens do seu celular com o texto pronto. Sai do seu número, sem custo do sistema.</p>`:''}
    ${r.telUrl?`<button type="button" class="btn btn-ghost btn-sm" onclick="A.relayCall()">📞 Ligar do seu celular e falar a senha (gratuito)</button>
    <p class="small muted">Abre o discador do seu celular. Fale a senha provisória aí de cima, devagar, e peça para ela entrar e criar a senha nova na hora. Depois toque em “Já liguei e falei”.</p>`:''}
    ${r.called?`<button type="button" class="btn btn-green" onclick="A.relayConfirm('ligacao')">✅ Já liguei e falei — marcar resolvido</button>`:''}
    <button type="button" class="btn btn-blue" onclick="A.relayCopy()">📋 Copiar mensagem pronta</button>
    ${r.copied?`<button type="button" class="btn btn-green" onclick="A.relayConfirm('copiar')">✅ Já colei e enviei — marcar resolvido</button>`:''}
    <button type="button" class="btn btn-ghost btn-sm" onclick="A.passwordRelay=null;render()">${r.resolved?'Fechar (já resolvido — contador diminuiu)':'Fechar sem repassar (a pendência continua na lista)'}</button>
  </div>`;
}
A.relayWhatsApp = async function(){
  const r=A.passwordRelay; if(!r||!r.whatsappUrl) return;
  window.open(r.whatsappUrl,'_blank');
  await A.relayConfirm('whatsapp');
};
A.relayEmail = async function(){
  const r=A.passwordRelay; if(!r||!r.mailtoUrl) return;
  window.location.href=r.mailtoUrl;
  await A.relayConfirm('email');
};
A.relaySms = async function(){
  const r=A.passwordRelay; if(!r||!r.smsUrl) return;
  window.location.href=r.smsUrl;
  await A.relayConfirm('sms');
};
A.relayCall = function(){
  const r=A.passwordRelay; if(!r||!r.telUrl) return;
  r.called=true; render();
  window.location.href=r.telUrl;
};
A.relayCopy = async function(){
  const r=A.passwordRelay; if(!r) return;
  let ok=false;
  try { await navigator.clipboard.writeText(r.message); ok=true; } catch(e){
    try { const ta=document.createElement('textarea'); ta.value=r.message; document.body.appendChild(ta); ta.select(); ok=document.execCommand('copy'); ta.remove(); } catch(e2){}
  }
  if(ok){ r.copied=true; A.msg='Mensagem copiada. Cole no WhatsApp dela, envie, e toque em “Já colei e enviei” para a pendência sair da lista.'; A.err=''; }
  else { A.err='Não consegui copiar automaticamente. A mensagem é: '+r.message; }
  render();
};
A.relayConfirm = async function(channel){
  const r=A.passwordRelay; if(!r) return;
  try {
    const out=await api('POST','/manager/people/'+encodeURIComponent(r.userId)+'/confirm-password-relay',{channel});
    applyPasswordPendencies(out.passwordPendencies);
    A.passwordRelay=null;
    A.msg=out.note||'Repasse confirmado.';
    A.err='';
    try { A.manager.people = await api('GET','/manager/people'); } catch(e){}
  } catch(e){ A.err=e.message; }
  render();
};
function viewManagerPasswords(){
  const data=A.manager.passwordPendencies;
  let h=`<h1>🔑 Senhas pendentes</h1>${banner()}${passwordRelayPanelHtml()}`;
  h+=`<p class="muted small">O envio é <b>automático</b>: quem toca em “Esqueci minha senha” recebe o código direto no celular e cria a senha nova na hora, sem você fazer nada. Só aparece aqui quem o automático <b>não alcançou</b> — sem notificação ativa no aparelho dela. Toque em enviar e a pessoa sai desta lista.</p>`;
  if(!data) return h+`<div class="empty">Carregando quem está aguardando senha…</div><button class="btn btn-blue" onclick="A.refreshPasswordPendencies(true)">Atualizar agora</button>`;
  const pending=data.pending||[], awaiting=data.awaitingChange||[];
  h+=`<h2>⏳ Aguardando você enviar (${pending.length})</h2>`;
  h+=pending.length?pending.map(u=>`<div class="card" id="password-pending-${esc(u.userId)}" style="${A.highlightPasswordUserId===u.userId?'border:3px solid #dc2626':''}">
    <h3 style="margin:0">🔑 ${esc(u.name)}</h3>
    <div class="meta">${managerRoleLabel(u)}${u.city?' · '+esc(u.city):''} · pediu ${dt(u.requestedAt)}</div>
    <div class="meta">✉️ ${esc(u.email||'—')}${u.phone?' · 📱 '+esc(u.phone):''}</div>
    <p class="small">${esc(u.reasonLabel||'')}</p>
    <button type="button" class="btn btn-blue" onclick="A.sendProvisional('${esc(u.userId)}','${esc(String(u.name||'').replace(/'/g,''))}')">🔑 Enviar senha — 1 clique dispara tudo para ${esc(String(u.name||'').trim().split(/\s+/)[0]||'ela')}</button>
    <button type="button" class="btn btn-ghost btn-sm" onclick="A.talkToPerson('${esc(u.userId)}','${esc(String(u.name||'').replace(/'/g,''))}')">💬 Falar com ela</button>
  </div>`).join('')
    :`<div class="empty">✅ Ninguém aguardando envio. O automático está dando conta: código e provisória chegam direto no celular de quem pede.</div>`;
  if(awaiting.length){
    h+=`<h2>🕐 Provisória enviada, aguardando a pessoa trocar (${awaiting.length})</h2><p class="small muted">Estas já receberam. Ao entrar com a provisória, o app obriga criar a senha nova na hora. Só reenvie se ela perdeu.</p>`;
    h+=awaiting.map(u=>`<div class="card"><h3 style="margin:0">${esc(u.name)}</h3>
      <div class="meta">${managerRoleLabel(u)}${u.city?' · '+esc(u.city):''} · provisória enviada ${dt(u.provisionalSetAt)}${u.provisionalExpiresAt?' · vale até '+dt(u.provisionalExpiresAt):''}</div>
      <button type="button" class="btn btn-ghost btn-sm" onclick="A.sendProvisional('${esc(u.userId)}','${esc(String(u.name||'').replace(/'/g,''))}')">🔑 Reenviar provisória</button>
    </div>`).join('');
  }
  h+=`<button class="btn btn-ghost btn-sm" onclick="A.refreshPasswordPendencies(true)">↻ Atualizar lista</button>`;
  return h;
}
function viewManagerDashboard(){
  const d=A.manager.dashboard;
  let h=`<h1>▦ Painel da Gestora</h1>${banner()}`;
  if(!d)return h+`<div class="empty">Carregando cadastros, pedidos, dinheiro e alertas…</div><button class="btn btn-blue" onclick="A.refreshManagerDashboard(true)">Atualizar agora</button>`;
  const r=d.registrations||{}, o=d.orders||{}, at=d.attention||{}, m=d.money||{}, by=d.byRole||{};
  h+=`<p class="muted small">Atualizado ${ageText(d.generatedAt)} · todo cadastro novo vibra neste celular e fica registrado aqui.</p>`;
  h+=`<div class="card" style="border:3px solid var(--blue)"><h3 style="margin-top:0">🛒 Missões Empresas 5x2</h3><p class="small">Supermercados, padarias e empresas lançam missão; trabalhador aceita. Aqui você edita comissão, missões, empresas e trabalhadores.</p><button class="btn btn-blue" onclick="A.goTab('missions')">Abrir Missões Empresas</button></div>`;
  if(!(d.push&&d.push.managerDevices))h+=`<div class="cert-banner" style="background:#fee2e2;border:1px solid #ef4444"><b>⚠️ Notificação da Gestora ainda não ativada neste celular.</b><br>Toque em Permitir quando o celular pedir. Sem isso, o cadastro aparece no Painel, mas pode não vibrar com o app fechado.</div>`;
  const rent=d.rentals||{}; const rentBy=by.rental||{};
  /* Locacoes no Painel (Bruno 2026-12-23): so o numero de locadores se
     cadastrando, igual aos outros contadores. Itens, precos, aprovacoes e
     pedidos aparecem so dentro da aba Locacoes, ao tocar. */
  h+=`<div class="monitor-stats">
    <div><b>${r.today||0}</b><span>cadastros hoje</span></div>
    <div><b>${r.week||0}</b><span>cadastros 7 dias</span></div>
    <div class="${d.unreadNotifications?'warn':''}" onclick="A.scrollToManagerNotifications()" style="cursor:pointer" title="Toque para ver os avisos"><b>${d.unreadNotifications||0}</b><span>avisos novos · toque para ver</span></div>
    <div onclick="A.managerOrdersTab('all','aguardando')" style="cursor:pointer" title="Toque para ver os pedidos"><b>${o.waiting||0}</b><span>plantões aguardando · toque para ver</span></div>
    <div onclick="A.managerOrdersTab('all','all')" style="cursor:pointer" title="Toque para ver os pedidos"><b>${o.active||0}</b><span>plantões ativos · toque para ver</span></div>
    <div class="${at.openSos?'danger':''}" onclick="A.goTab('monitoring')" style="cursor:pointer" title="Toque para ver no monitoramento"><b>${at.openSos||0}</b><span>SOS abertos · toque para ver</span></div>
    <div class="${rent.pending?'warn':''}" onclick="A.goTab('rentals')" style="cursor:pointer" title="Toque para abrir Locações"><b>${rent.owners!=null?rent.owners:(rentBy.total||0)}</b><span>🛏️ locadores de cama cadastrados · toque para ver</span></div>
  </div>`;
  const vis=d.visits||{};
  /* Origem das visitas (Bruno 2026-12-23): cada canal com numero proprio,
     mesmo zerado, mantendo o link compartilhado e detalhando o que veio
     sem marca. Numero da direita: total (hoje). */
  const visByOrigin=vis.byOrigin||{}, visTodayOrigin=vis.todayByOrigin||{};
  const visOriginRows=[['instagram','📷 Instagram'],['google','🔎 Google (pesquisa)'],['whatsapp','💬 WhatsApp'],['facebook','👍 Facebook'],['panfleto','📄 Panfleto / QR code'],['tiktok','🎵 TikTok'],['youtube','▶️ YouTube'],['telegram','✈️ Telegram'],['outro link','🔗 Link compartilhado (sem marca de onde veio)'],['outro site','🌐 Outro site'],['direto','🔗 Direto (abriu o CuidaGo sem vir de rede social)']]
    .map(([k,label])=>`<div class="kv"><span>${label}</span><b>${Number(visByOrigin[k]||0).toLocaleString('pt-BR')}${visTodayOrigin[k]?` <span class="small muted">(hoje: ${Number(visTodayOrigin[k]).toLocaleString('pt-BR')})</span>`:''}</b></div>`).join('');
  const visOriginDetail=Object.entries(vis.byOriginDetail||{}).sort((a,b)=>b[1]-a[1])
    .map(([k,v])=>{ const p=k.split('|'); const what=p[0]==='outro site'?'clicou no site':'link com a marca';
      return `<div class="kv"><span style="padding-left:18px">↳ ${what} “${esc(p.slice(1).join('|'))}”</span><b>${Number(v).toLocaleString('pt-BR')}</b></div>`; }).join('');
  const visRole=vis.byRolePage||{};
  const visRoleToday=vis.rolePageToday||{};
  const visRoleRows=[['family','👵 Página do cliente'],['caregiver','💙 Página dos cuidadores'],['cleaner','🧹 Página do faxineiro'],['transport','🛵🚗 Página dos motoqueiros e motoristas'],['pharmacy','💊 Página da loja / farmácia'],['rental','🛏️ Página de locações'],['worker','🧺 Missões — quem quer TRABALHAR (Sou trabalhador)'],['company','🛒 Missões — EMPREGADORES/empresas (Mercados/Empresas)']]
    .map(([k,label])=>`<div class="kv"><span>${label}</span><b>${(visRole[k]||0).toLocaleString('pt-BR')} <span class="small muted">(hoje: ${(visRoleToday[k]||0).toLocaleString('pt-BR')})</span></b></div>`).join('');
  h+=`<div class="card"><h3 style="margin-top:0">👀 Visitas ao CuidaGo</h3>
    <div class="kv"><span><b>Total de visitas (todas as páginas)</b></span><b style="font-size:1.25em">${(vis.total||0).toLocaleString('pt-BR')}</b></div>
    <h4 style="margin:12px 0 4px">Quantas entraram em cada página</h4>
    ${visRoleRows}
    <p class="small muted">A quebra por página conta desde ${vis.rolePageStartedAt?dt(vis.rolePageStartedAt):'agora'} (antes não era separada). A mesma pessoa pode abrir mais de uma página, então a soma das páginas pode passar do total de visitas.</p>
    <h4 style="margin:12px 0 4px">De onde as visitas vieram</h4>
    ${visOriginRows}
    ${visOriginDetail?`<p class="small muted" style="margin:8px 0 2px">Detalhe do que veio sem marca de canal, desde ${vis.originDetailStartedAt?dt(vis.originDetailStartedAt):'agora'}:</p>${visOriginDetail}`:''}
    <p class="small muted">Instagram, Google, Facebook e WhatsApp agora se separam sozinhos pelo site de onde a pessoa clicou e pelo navegador dentro do aplicativo. Visita antiga que entrou só como “link compartilhado” não tem como separar depois — não foi gravado de onde ela veio. Para marcar certinho, compartilhe assim: cuidagoapp.com.br/baixar?ref=instagram no Instagram, ?ref=google no Google, ?ref=whatsapp no WhatsApp, ?ref=panfleto no panfleto.</p>
    <div class="kv"><span>Visitas hoje</span><b>${vis.today||0}</b></div>
    <div class="kv"><span>Visitas nos últimos 7 dias</span><b>${vis.week||0}</b></div>
    <div class="kv"><span>Aberturas da primeira página do app</span><b>${(vis.byPage&&vis.byPage.app)||0}</b></div>
    <div class="kv"><span>Aberturas da página de baixar o app</span><b>${(vis.byPage&&vis.byPage.baixar)||0}</b></div>
    <div class="kv"><span>Aberturas das páginas das cidades (busca do Google)</span><b>${(vis.byPage&&vis.byPage.seo)||0}</b></div>
    <p class="small muted">Contagem real desde ${vis.startedAt?dt(vis.startedAt):'a instalação do contador'} — antes disso o site não tinha contador, então visita antiga não foi registrada. Na tela principal e nos cadastros de trabalhador, cuidador, motoqueiro/motorista e cliente, o número aparece em selo grande pulsante ao chegar a 500 visitas reais (total + visitas de hoje, sem teto); até lá, fica só aqui na Gestora.</p></div>`;
  h+=`<h2>👥 Cadastros por tipo</h2><div class="monitor-stats">
    ${[['caregiver','🧑‍⚕️ cuidadores'],['cleaner','🧹 faxineiros'],['courier','🛵 motoqueiros'],['driver','🚗 motoristas'],['family','👨‍👩‍👧 famílias'],['pharmacy','🏪 lojas/farmácias'],['rental','🛏️ locadores de cama'],['company','🛒 empresas missões'],['worker','🧺 trabalhadores missões']].map(([role,label])=>`<div onclick="${role==='rental'?"A.goTab('rentals')":`A.managerQuickPeople('${role}','all')`}" style="cursor:pointer"><b>${(by[role]||{}).total||0}</b><span>${label}</span><br><small>${(by[role]||{}).online||0} online · ${(by[role]||{}).today||0} hoje</small></div>`).join('')}
    <div onclick="A.managerQuickPeople('all','pending')" style="cursor:pointer"><b>${at.documentsPending||0}</b><span>docs pendentes</span></div>
  </div>${by.transportBoth?`<p class="small muted">${by.transportBoth} pessoa(s) com moto e carro contam nos dois: motoqueiros e motoristas.</p>`:''}`;
  h+=`<div class="card"><h3 style="margin-top:0">💰 Dinheiro</h3>
    <div class="kv"><span>Hoje — total pago</span><b>${BRL(m.today&&m.today.gross)}</b></div>
    <div class="kv"><span>Hoje — sua parte estimada</span><b>${BRL(m.today&&m.today.managerShare)}</b></div>
    <div class="kv"><span>7 dias — total pago</span><b>${BRL(m.week&&m.week.gross)}</b></div>
    <div class="kv"><span>30 dias — total pago</span><b>${BRL(m.month&&m.month.gross)}</b></div>
    <button class="btn btn-blue btn-sm" onclick="A.goTab('finances')">Abrir Finanças</button></div>`;
  h+=`<div class="card"><h3 style="margin-top:0">⚡ Ações rápidas</h3><div class="row" style="flex-wrap:wrap">
    <button class="btn btn-green btn-sm" onclick="A.goTab('people')">➕ Adicionar pessoa</button>
    <button class="btn btn-blue btn-sm" onclick="A.goTab('monitoring')">◎ Mapa ao vivo</button>
    <button class="btn btn-ghost btn-sm" onclick="A.goTab('finances')">▤ Finanças</button>
    <button class="btn btn-red btn-sm" onclick="A.goTab('radar')">◎ Radar de famílias</button>
    <button class="btn btn-blue btn-sm" onclick="A.goTab('buscador')">🔎 Buscador de Clientes</button>
    <button class="btn btn-green btn-sm" onclick="A.goTab('rentals')">🛏️ Locações de camas</button>
    <button class="btn btn-ghost btn-sm" onclick="A.goTab('alerts')">✉ Mensagens</button>
    <button class="btn btn-ghost btn-sm" onclick="A.refreshManagerDashboard(true)">↻ Atualizar</button></div>
    ${at.passwordPending>0?`<div class="cert-banner" style="background:#fee2e2;border:2px solid #dc2626"><b>🔑 ${at.passwordPending} pessoa(s) aguardando envio de senha.</b> O automático não alcançou o celular dela(s). Toque para abrir só quem precisa e enviar daqui.<br><button type="button" class="btn btn-red btn-sm" onclick="A.openPasswordPendencies('')">🔑 Abrir Senhas pendentes</button></div>`:''}
    ${at.pharmaciesPending>0?`<div class="cert-banner" style="background:#fef3c7;border:2px solid #f59e0b"><b>🏪 ${at.pharmaciesPending} loja(s)/farmácia(s) aguardando sua aprovação.</b> Cliente só consegue pedir depois que você aprovar e a loja cadastrar produtos.<br><button type="button" class="btn btn-green btn-sm" onclick="A.managerQuickPeople('pharmacy','pending')">✅ Ver e aprovar lojas</button></div>`:''}
    <p class="small muted">Toque para abrir os pedidos: <button type="button" class="btn btn-ghost btn-sm" onclick="A.managerOrdersTab('moto','aguardando')">🛵 Entregas aguardando (${o.deliveriesWaiting||0})</button> <button type="button" class="btn btn-ghost btn-sm" onclick="A.managerOrdersTab('all','em_andamento')">▶️ Em andamento (${o.deliveriesActive||0})</button> <button type="button" class="btn btn-ghost btn-sm" onclick="A.managerOrdersTab('lojinha','aguardando')">🛒 Lojinha aguardando (${o.shopWaiting||0})</button> · suporte aberto: <b>${at.supportOpen||0}</b> · saques pendentes: <b>${at.withdrawalsPending||0}</b> · farmácias aguardando: <b>${at.pharmaciesPending||0}</b>.</p></div>`;
  const notes=d.notifications||[];
  h+=`<h2 id="manager-notifications">🔔 Avisos da Gestora (${notes.length})</h2><p class="small muted">Toque num aviso para abrir e ver o conteúdo completo.</p>`;
  if(notes.some(n=>!n.readAt))h+=`<button class="btn btn-ghost btn-sm" onclick="A.markManagerNotificationsRead()">Marcar todos como lidos</button>`;
  h+=notes.length?notes.slice(0,50).map(n=>`<div class="card" onclick="${n.kind==='password_reset'&&n.userId?`A.openPasswordPendencies('${esc(n.userId)}')`:n.kind==='mega_registration'?`A.openManagerNotification('${esc(n.id)}');A.goTab('mega')`:`A.openManagerNotification('${esc(n.id)}')`}" style="cursor:pointer;${n.readAt?'':'border:2px solid var(--blue)'}"><h3 style="margin:0">${esc(n.title)}</h3><p class="small">${esc(n.body)}</p><div class="meta">${dt(n.createdAt)}${n.readAt?'':' · <b>NOVO</b>'} · <b>${n.kind==='password_reset'?'Toque para enviar a senha ›':'Toque para abrir ›'}</b></div></div>`).join('')
    :'<div class="empty">Nenhum aviso registrado ainda. Quando alguém se cadastrar ou pedir recuperação de senha, aparece aqui e vibra no seu celular.</div>';
  const openNote=notes.find(n=>n.id===A.openManagerNotificationId);
  if(openNote){
    const kindLabel=openNote.kind==='password_reset'?'Recuperação de senha':openNote.type==='registration'?'Novo cadastro':openNote.type==='mega_registration'?'Cadastro no Mega Aulão':'Aviso';
    h+=`<div class="install-backdrop" role="dialog" aria-modal="true" aria-label="Aviso da Gestora" onclick="if(event.target===this)A.closeManagerNotification()"><div class="install-panel"><h2 style="margin-top:0">${esc(openNote.title)}</h2><p>${esc(openNote.body)}</p><div class="kv"><span>Tipo</span><b>${esc(kindLabel)}</b></div><div class="kv"><span>Quando</span><b>${dt(openNote.createdAt)}</b></div><div class="kv"><span>Situação</span><b>${openNote.readAt?'Lido':'Novo'}</b></div>${openNote.userId?`<button class="btn btn-blue" onclick="A.closeManagerNotification();A.openManagerPerson('${esc(openNote.userId)}','${esc(openNote.id)}')">Ver cadastro da pessoa</button>`:''}<button class="btn btn-ghost" onclick="A.closeManagerNotification()">Fechar</button></div></div>`;
  }

  const origins=d.origins||{};
  const originLine=(label,map)=>{ const e=Object.entries(map||{}).sort((a,b)=>b[1]-a[1]); return e.length?`<div class="kv"><span>${label}</span><b>${e.map(([k,v])=>esc(k)+' ('+v+')').join(' · ')}</b></div>`:''; };
  if (originLine('Hoje',origins.today) || originLine('7 dias',origins.week)) h+=`<div class="card"><h3 style="margin-top:0">🧭 De onde vieram os cadastros</h3>${originLine('Hoje',origins.today)}${originLine('7 dias',origins.week)}<p class="small muted">Para saber a origem dos próximos, compartilhe o link com marca: cuidagoapp.com.br/baixar?ref=instagram, ?ref=whatsapp, ?ref=panfleto, ?ref=google.</p></div>`;
  const recent=d.recentUsers||[];
  h+=`<h2>🆕 Cadastros recentes</h2>`+(recent.length?recent.map(u=>`<div class="card"><h3 style="margin:0">${esc(u.name||'')}</h3><div class="meta">${managerRoleLabel(u)}${u.city?' · '+esc(u.city):''} · ${dt(u.createdAt)} · veio de: <b>${esc(u.createdManuallyByManager?'cadastro manual da Gestora':(u.origin||'sem origem registrada'))}</b></div><span class="pill ${u.online?'green':'grey'}">${u.online?'online':'offline'}</span>${u.approvalStatus==='pending'?'<span class="pill amber">aguardando aprovação</span>':''}${u.disabledAt?'<span class="pill red">bloqueado/desativado</span>':''}<div style="margin-top:8px"><button class="btn btn-blue btn-sm" onclick="A.openManagerPerson('${u.id}')">Editar / bloquear / excluir</button></div></div>`).join(''):'<div class="empty">Nenhum cadastro ainda.</div>');
  return h;
}

function monitoringSignature(data){
  if (!data) return '';
  const people = [...(data.employees||[]), ...(data.clients||[])];
  return JSON.stringify({
    minute: Math.floor(Date.now()/60000),
    p: people.map(x=>[x.id,x.online,x.lastSeenAt,x.location&&x.location.lat,x.location&&x.location.lng,x.location&&x.location.at,x.addressApprox&&x.addressApprox.lat,x.activeOrder&&x.activeOrder.id,x.activeOrder&&x.activeOrder.status,x.activeDelivery&&x.activeDelivery.id]),
    w: (data.waitingOrders||[]).map(x=>[x.id,x.status]),
    s: (data.openSos||[]).map(x=>x.id),
  });
}
function ageText(at){
  if (!at) return 'sem horário';
  const sec = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (sec < 10) return 'agora';
  if (sec < 60) return 'há ' + sec + 's';
  const min = Math.round(sec / 60);
  if (min < 60) return 'há ' + min + ' min';
  const h = Math.round(min / 60);
  if (h < 48) return 'há ' + h + 'h';
  return 'há ' + Math.round(h/24) + ' dias';
}
function monitorStatus(cg){
  if (cg.activeOrder && cg.activeOrder.status === 'in_progress') return ['green','Em plantão'];
  if (cg.activeOrder && cg.activeOrder.status === 'arrived') return ['blue','Chegou ao local'];
  if (cg.activeOrder) return ['blue','A caminho'];
  if (cg.online) return ['green','Online'];
  return ['grey','Offline'];
}
function monitorPeople(){
  const d = A.manager.monitoring || {};
  return [...(d.employees||[]), ...(d.clients||[])];
}
function monitorPoint(p){ return p.location || p.addressApprox || null; }
function filteredMonitorPeople(){
  let list = monitorPeople();
  if (A.monitorFilter === 'employees') list = list.filter(x=>x.kind==='employee');
  else if (A.monitorFilter === 'clients') list = list.filter(x=>x.kind==='client');
  else if (A.monitorFilter === 'online') list = list.filter(x=>x.online);
  else if (A.monitorFilter === 'offline') list = list.filter(x=>!x.online);
  else if (A.monitorFilter === 'shift') list = list.filter(x=>x.activeOrder || x.activeDelivery);
  else if (A.monitorFilter === 'nogps') list = list.filter(x=>!x.hasLocation);
  const q = String(A.monitorSearch||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if (q) list = list.filter(x=>String(x.name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(q));
  return list;
}
function filteredMonitorCaregivers(){ return filteredMonitorPeople().filter(x=>x.role==='caregiver'); }
A.setMonitorFilter = function(filter){ A.monitorFilter = filter; render(); };
A.setMonitorSearch = function(v){
  A.monitorSearch = v;
  const el = document.getElementById('monitor-people');
  if (el) el.innerHTML = monitorPeopleHtml();
  initManagerMap();
};
function monitorSeenText(p){
  if (p.online) return 'Online agora' + (p.professionalOnline && !p.lastSeenAt ? ' (botão online ligado)' : '');
  if (p.lastSeenAt) return 'Offline · visto ' + ageText(p.lastSeenAt) + ' (' + dt(p.lastSeenAt) + ')';
  return 'Offline · última vez desconhecida (ainda não abriu o app com o novo registro)';
}
function monitorLocationText(p){
  if (p.location) {
    const when = p.location.at ? ageText(p.location.at) + ' (' + dt(p.location.at) + ')' : 'sem horário';
    return (p.online && p.locationFresh ? 'GPS do aparelho · atualizado ' : 'Última localização conhecida (GPS do aparelho) · ') + when;
  }
  if (p.addressApprox) return 'Endereço do pedido (não é GPS): ' + (p.addressApprox.label || 'endereço geocodificado');
  return 'Sem localização' + (p.kind==='client' ? ' — cliente ainda não ativou o GPS e não tem endereço de pedido no mapa' : '');
}
function monitorPersonCard(p){
  const point = monitorPoint(p);
  const order = p.activeOrder;
  const dist = order && order.distanceKm != null ? (order.distanceKm < 1 ? Math.round(order.distanceKm*1000)+' m do destino' : order.distanceKm.toFixed(1).replace('.',',')+' km do destino') : '';
  const initials = esc((p.name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase());
  let h = `<div class="card monitor-card ${A.monitorSelectedId===p.id?'selected':''}">
    <div class="monitor-person">
      ${p.photo ? `<img class="thumb monitor-photo" src="${esc(p.photo)}" alt="Foto de ${esc(p.name||'')}">` : `<div class="monitor-avatar ${p.kind==='client'?'client':''} ${p.online?'':'offline'}">${initials}</div>`}
      <div style="flex:1;min-width:0">
        <h3 style="margin:0">${esc(p.name||'Sem nome')}</h3>
        <div class="meta">${esc(p.roleLabel||p.role||'')}${p.city?' · '+esc(p.city):''}${p.neighborhood?' · '+esc(p.neighborhood):''} · ${esc(p.phone||'sem telefone')}</div>
        <span class="pill ${p.online?'green':'grey'}">${p.online?'🟢 ONLINE':'⚪ OFFLINE'}</span>
        <span class="pill ${p.kind==='client'?'blue':'amber'}">${p.kind==='client'?'Cliente':'Funcionário'}</span>
        ${p.role==='caregiver' && p.certReview ? `<span class="pill ${p.certReview==='approved'?'green':p.certReview==='blocked'?'red':'amber'}">certificado: ${esc(p.certReview)}</span>` : ''}
        ${p.role==='caregiver' && p.hasBackgroundCheck!=null ? `<span class="pill ${p.hasBackgroundCheck?'green':'red'}">${p.hasBackgroundCheck?'atestado enviado':'sem atestado'}</span>` : ''}
        ${p.plate ? `<span class="pill grey">placa ${esc(p.plate)}</span>` : ''}
        ${p.approvalStatus==='pending' ? '<span class="pill amber">aguardando aprovação</span>' : ''}
      </div>
    </div>
    <div class="kv"><span>Presença</span><b>${esc(monitorSeenText(p))}</b></div>
    <div class="kv"><span>Localização</span><b>${esc(monitorLocationText(p))}</b></div>
    ${p.location && p.location.accuracy ? `<div class="kv"><span>Precisão do GPS</span><b>± ${Math.round(p.location.accuracy)} m</b></div>` : ''}
    ${p.experienceYears!=null ? `<div class="kv"><span>Experiência</span><b>${p.experienceYears} ano(s)</b></div>` : ''}`;
  if (order) {
    h += `<div class="kv"><span>Plantão</span><b>${placeLabel(order.place)} · ${order.duration}h · ${esc(order.elderName||'Idoso(a)')}</b></div>
    <div class="kv"><span>Destino</span><b>${esc(order.addressText||'—')}</b></div>
    ${dist ? `<div class="kv"><span>Distância</span><b>${dist}</b></div>` : ''}
    ${order.endsAt ? `<div class="kv"><span>Termina</span><b>${dt(order.endsAt)}</b></div>` : ''}`;
  }
  if (p.activeDelivery) {
    h += `<div class="kv"><span>Corrida</span><b>${esc(p.activeDelivery.status)} · ${esc(p.activeDelivery.pickupText||'')} → ${esc(p.activeDelivery.dropoffText||'')}</b></div>`;
  }
  h += `<div class="monitor-actions">
      ${point ? `<button class="btn btn-blue btn-sm" onclick="A.selectMonitorPerson('${p.id}')">Ver no mapa</button>
      <a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lng}#map=16/${point.lat}/${point.lng}">Abrir mapa maior</a>` : ''}
      <button type="button" class="btn btn-green btn-sm" onclick="A.talkToPerson('${p.id}','${esc(String(p.name||'').replace(/'/g,''))}')">💬 Falar no app</button>
      ${p.phone ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(String(p.phone).replace(/[^0-9+]/g,''))}">Ligar</a>` : ''}
      ${order ? `<button class="btn btn-blue btn-sm" onclick="A.openManagerOrderFrom('${esc(order.id)}')">🧾 Ver o pedido</button>` : ''}
      ${p.activeDelivery ? `<button class="btn btn-blue btn-sm" onclick="A.openManagerOrderFrom('${esc(p.activeDelivery.id)}')">🧾 Ver a corrida</button>` : ''}
      <button class="btn btn-ghost btn-sm" onclick="A.openManagerPerson('${p.id}')">Ver cadastro</button>
    </div>
  </div>`;
  return h;
}
function monitorPeopleHtml(){
  const list = filteredMonitorPeople();
  let h = `<h2>Funcionários e clientes (${list.length})</h2>`;
  if (!list.length) h += `<div class="empty">Ninguém neste filtro/busca.<br>Online aparece primeiro; offline mostra a última vez visto e a última localização conhecida, quando houver.</div>`;
  h += list.map(monitorPersonCard).join('');
  return h;
}
A.refreshMonitoring = async function(renderAfter){
  try {
    A.manager.monitoring = await api('GET','/manager/monitoring');
    A.monitorSignature = monitoringSignature(A.manager.monitoring);
    if (renderAfter && A.tab==='monitoring') render();
  } catch(e){ if (renderAfter) { A.err=e.message; render(); } }
};
A.managerCancelShift = async function(id){
  const reason = (document.getElementById('mgr-cancel-reason')||{}).value || '';
  if (reason.trim().length < 3) { A.err='Informe o motivo do cancelamento.'; render(); return; }
  const choice = (document.getElementById('mgr-cancel-choice')||{}).value || 'refund';
  const keepFeeEl = document.getElementById('mgr-cancel-keepfee');
  const scopeEl = document.getElementById('mgr-cancel-scope');
  const elderEl = document.getElementById('mgr-cancel-elder');
  if (elderEl && !elderEl.checked) { A.err='Confirme que o(a) idoso(a) não vai ficar sozinho(a).'; render(); return; }
  if (!confirm('Cancelar este plantão? Família e cuidador serão avisados com o motivo.')) return;
  try {
    const r = await api('POST','/manager/orders/'+id+'/cancel', {
      reason: reason.trim(), choice,
      keepFee: !!(keepFeeEl && keepFeeEl.checked),
      scope: scopeEl ? scopeEl.value : 'occurrence',
      elderNotAlone: !!(elderEl && elderEl.checked),
    });
    A.cancelShiftId = null; A.cancelShiftFields = {};
    A.msg = r.note || 'Plantão cancelado.';
    await A.refreshMonitoring(false);
    try { A.manager.finances = await api('GET','/manager/finances'); } catch(e){}
    render();
  } catch(e){ A.err=e.message; render(); }
};
A.selectMonitorPerson = function(id){
  A.monitorSelectedId = id;
  render();
  setTimeout(()=>{
    const el = document.getElementById('manager-map');
    if (el) el.scrollIntoView({behavior:'smooth', block:'center'});
  }, 80);
};
A.selectMonitorCaregiver = A.selectMonitorPerson;
function viewManagerMonitoring(){
  const data = A.manager.monitoring;
  let h = `<h1>◎ Monitoramento</h1>${banner()}`;
  if (!data) {
    return h + `<div class="empty">Carregando cuidadores, plantões e mapa…</div><button class="btn btn-blue" onclick="A.refreshMonitoring(true)">Atualizar agora</button>`;
  }
  const c = data.counts || {};
  h += `<p class="muted small">Atualizado ${ageText(data.generatedAt)} · funcionários e clientes, online ou offline. Online = app aberto nos últimos 3 minutos ou profissional com o botão online ligado. Offline mostra a última vez visto e a última localização conhecida guardada — não é tempo real.</p>`;
  if ((data.openSos||[]).length) {
    h += `<h2 style="color:var(--red-dark)">🚨 SOS abertos (${data.openSos.length})</h2>`;
    data.openSos.forEach(a=>{
      h += `<div class="card red" ${a.orderId?`onclick="A.openManagerOrderFrom('${esc(a.orderId)}')" style="cursor:pointer"`:''}><h3>${esc(a.label || a.type || 'Emergência')} — ${esc(a.elderName || 'Idoso(a)')}</h3>
      <div class="meta">Cuidador(a): <b>${esc(a.caregiverName || '—')}</b> · ${dt(a.createdAt)}</div>
      ${a.description ? `<p>${esc(a.description)}</p>` : ''}${a.orderId?'<div class="meta"><b>Toque para ver o pedido ›</b></div>':''}</div>`;
    });
  }
  h += `<div class="monitor-stats">
    <div><b>${c.employeesOnline||0}</b><span>funcionários online</span></div>
    <div><b>${c.clientsOnline||0}</b><span>clientes online</span></div>
    <div class="${c.openSos?'danger':''}"><b>${c.openSos||0}</b><span>SOS</span></div>
    <div><b>${c.employeesOffline||0}</b><span>funcionários offline</span></div>
    <div><b>${c.clientsOffline||0}</b><span>clientes offline</span></div>
    <div class="${c.withoutLocation?'warn':''}"><b>${c.withoutLocation||0}</b><span>sem localização</span></div>
  </div>
  <div class="monitor-stats" style="margin-top:-2px">
    <div><b>${c.inShift||0}</b><span>em plantão</span></div>
    <div><b>${c.onWay||0}</b><span>a caminho</span></div>
    <div onclick="A.managerOrdersTab('all','aguardando')" style="cursor:pointer" title="Toque para ver os pedidos"><b>${c.waitingOrders||0}</b><span>aguardando · toque para ver</span></div>
  </div>`;
  h += `<div class="monitor-filters">
    ${[['all','Todos'],['employees','Funcionários'],['clients','Clientes'],['online','Só online'],['offline','Só offline']].map(([id,label])=>`<button class="${A.monitorFilter===id?'on':''}" onclick="A.setMonitorFilter('${id}')">${label}</button>`).join('')}
  </div>
  <input id="monitor-search" type="search" placeholder="Buscar por nome…" value="${esc(A.monitorSearch||'')}" oninput="A.setMonitorSearch(this.value)" style="width:100%;box-sizing:border-box;margin:0 0 10px">`;
  h += `<div class="card monitor-map-card"><div id="manager-map" class="manager-map"><div class="empty">Carregando mapa…</div></div>
  <p class="small muted">🟢 pulsante = online · ⚪ cinza = offline (última localização conhecida) · círculo = funcionário · quadrado arredondado = cliente · 📍 destino do plantão. Pino de cliente sem GPS é o <b>endereço do pedido</b>, não onde ela está. Toque no marcador para ver quem é.</p>
  <button class="btn btn-ghost btn-sm" onclick="A.refreshMonitoring(true)">↻ Atualizar monitoramento</button></div>`;
  h += `<div id="monitor-people">${monitorPeopleHtml()}</div>`;
  if ((data.waitingDeliveries||[]).length) {
    h += `<h2>Entregas aguardando (${data.waitingDeliveries.length})</h2>`
      + data.waitingDeliveries.map(o=>deliveryOrderHtml(o,'manager')).join('');
  }
  if ((data.shifts||[]).length) {
    h += `<h2>Plantões (${data.shifts.length})</h2><p class="small muted">Aguardando, aceitos, a caminho e em andamento. Você pode cancelar qualquer um, do cliente ou do cuidador, com motivo — família e cuidador são avisados.</p>`;
    data.shifts.forEach(o=>{
      const pv = o.cancelPreview || {};
      const pvFee = o.cancelPreviewWithFee || pv;
      const open = A.cancelShiftId === o.id;
      h += `<div class="card"><h3>${placeLabel(o.place)} · ${o.duration}h ${statusPill(o.status)}</h3>
      <div class="meta">👵 ${esc(o.elderName||'Idoso(a)')} · Família: <b>${esc(o.familyName||'—')}</b>${o.caregiverName?` · Cuidador(a): <b>${esc(o.caregiverName)}</b>`:''}</div>
      <div class="meta">📍 ${esc(o.addressText||'—')} · ${esc(o.date||'')} ${esc(o.windowLabel||'')} · ${BRL(o.total)}${o.recurrenceId?' · 🔁 recorrente':''}</div>
      ${open ? `<div style="margin-top:10px">
        <label>Motivo do cancelamento (obrigatório)</label>
        <input id="mgr-cancel-reason" placeholder="Ex.: família pediu, cuidador não poderá ir…" value="${esc(A.cancelShiftFields.reason||'')}">
        <label>Devolução para a família</label>
        <select id="mgr-cancel-choice">
          <option value="refund" ${A.cancelShiftFields.choice!=='credit'?'selected':''}>Estorno total no Pix/cartão (padrão, sem taxa)</option>
          <option value="credit" ${A.cancelShiftFields.choice==='credit'?'selected':''}>Crédito no app para o próximo plantão</option>
        </select>
        ${pv.phase==='antes_inicio' ? `<label style="display:block;margin:8px 0"><input type="checkbox" id="mgr-cancel-keepfee" ${A.cancelShiftFields.keepFee?'checked':''} onchange="A.cancelShiftFields.keepFee=this.checked;render()"> Manter taxa de atendimento de ${BRL(pvFee.fee)} (${pvFee.feePct}%) porque o cuidador já se deslocou — cuidador recebe ${BRL(pvFee.caregiverPart)}, família recebe ${BRL(pvFee.refundable)} de volta</label>` : ''}
        ${o.recurrenceId ? `<label>É plantão recorrente: cancelar</label>
        <select id="mgr-cancel-scope">
          <option value="occurrence">Só este plantão</option>
          <option value="series">A série inteira (todos os próximos)</option>
        </select>` : ''}
        ${pv.phase==='durante' ? `<label style="display:block;margin:8px 0"><input type="checkbox" id="mgr-cancel-elder" ${A.cancelShiftFields.elderNotAlone?'checked':''}> Confirmo que o(a) idoso(a) não vai ficar sozinho(a)</label>` : ''}
        <p class="small"><b>Consequências:</b> ${pv.phase==='sem_pagamento' ? 'nada foi cobrado; crédito aplicado e voucher voltam para a família.'
          : pv.phase==='durante' ? `cuidador recebe o proporcional ao tempo trabalhado (${BRL(pv.caregiverPart)}${pv.elapsedMin!=null?', '+pv.elapsedMin+' min':''}); família recebe ${BRL(pv.refundable)} de volta${pv.voucher?'; o voucher volta para a família':''}.`
          : `família recebe ${BRL((A.cancelShiftFields.keepFee?pvFee:pv).refundable)} de volta${pv.voucher?'; o voucher volta para a família':''}${pv.phase==='antes_inicio'&&!A.cancelShiftFields.keepFee?'; sem taxa, cuidador não recebe nada':''}.`}
        Família e cuidador são avisados com o motivo. Nada é apagado do histórico.</p>
        <button class="btn btn-red" onclick="A.managerCancelShift('${o.id}')">Confirmar cancelamento do plantão</button>
        <button class="btn btn-ghost" onclick="A.cancelShiftId=null;A.cancelShiftFields={};render()">Voltar</button>
      </div>` : `<button class="btn btn-blue btn-sm" onclick="A.openManagerOrderFrom('${esc(o.id)}')">🧾 Ver o pedido</button> <button class="btn btn-red btn-sm" onclick="A.cancelShiftId='${o.id}';A.cancelShiftFields={choice:'refund'};render()">Cancelar plantão</button>`}
      </div>`;
    });
  }
  if ((data.waitingOrders||[]).length) {
    h += `<h2>Pedidos aguardando (${data.waitingOrders.length})</h2>`;
    data.waitingOrders.forEach(o=>{
      h += `<div class="card" onclick="A.openManagerOrderFrom('${esc(o.id)}')" style="cursor:pointer"><h3>${placeLabel(o.place)} · ${o.duration}h ${statusPill(o.status)}</h3>
      <div class="meta">👵 ${esc(o.elderName||'Idoso(a)')} · 📍 ${esc(o.addressText||'—')}</div>
      <div class="meta">Família: <b>${esc(o.familyName||'—')}</b> · Pedido ${ageText(o.createdAt)} · ${BRL(o.total)} · <b>Toque para ver o pedido ›</b></div>
      <div class="meta">${esc(orderPaymentNote(o))}${o.refundChoice==='pending'?' · aguardando família escolher estorno/crédito':''}</div>
      <div class="meta small">Diagnóstico cobrança: ${esc(o.paymentMethod==='pix'?'Pix':'Cartão')}${o.asaasBillingType?' · '+esc(o.asaasBillingType):''} · status Asaas <b>${esc(o.asaasStatus||'—')}</b>${o.chargeIdTail?' · cobrança …'+esc(o.chargeIdTail):' · sem cobrança'}${o.lastCheckedAt?' · última conferência '+hm(o.lastCheckedAt):''}${o.lastWebhookEvent?' · webhook '+esc(o.lastWebhookEvent)+(o.lastWebhookAt?' '+hm(o.lastWebhookAt):''):' · sem webhook registrado'}${o.checkError?' · <span class="err">erro consulta: '+esc(o.checkError)+'</span>':''}</div></div>`;
    });
  }
  h += `<p class="small muted">Limites honestos: cliente só aparece no mapa com GPS autorizado no aparelho ou com endereço de pedido já localizado no mapa (rotulado como endereço). Se fechar o app, negar o GPS ou ficar sem internet, a posição para de atualizar e o mapa mostra a última conhecida com horário, selo OFFLINE. Cadastro antigo, que ainda não abriu o app com o novo registro, aparece sem localização e com última vez desconhecida até abrir de novo. Não há rastreio contínuo em segundo plano pelo link.</p>`;
  return h;
}
let leafletPromise = null;
function loadLeaflet(){
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject)=>{
    const css = document.createElement('link');
    css.rel='stylesheet'; css.href='vendor/leaflet.css?v=1.9.4';
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src='vendor/leaflet.js?v=1.9.4';
    js.onload=()=>resolve(window.L);
    js.onerror=()=>reject(new Error('mapa indisponível'));
    document.head.appendChild(js);
  });
  return leafletPromise;
}
async function initManagerMap(){
  const el = document.getElementById('manager-map');
  if (!el || !A.manager.monitoring) return;
  try {
    const L = await loadLeaflet();
    if (!document.getElementById('manager-map')) return;
    if (A.monitorMap) {
      try {
        const center = A.monitorMap.getCenter();
        A.monitorMapView = { lat:center.lat, lng:center.lng, zoom:A.monitorMap.getZoom() };
        A.monitorMap.remove();
      } catch(e){}
      A.monitorMap = null;
    }
    const list = filteredMonitorPeople();
    const points = [];
    list.forEach(p=>{ const pt = monitorPoint(p); if (pt) points.push([pt.lat, pt.lng]);
      if (p.activeOrder && p.activeOrder.lat != null) points.push([p.activeOrder.lat, p.activeOrder.lng]); });
    const selected = list.find(x=>x.id===A.monitorSelectedId && monitorPoint(x));
    const selectedPoint = selected ? monitorPoint(selected) : null;
    const initial = selectedPoint ? [selectedPoint.lat, selectedPoint.lng]
      : A.monitorMapView ? [A.monitorMapView.lat, A.monitorMapView.lng]
      : points[0] || [-19.9317, -44.0539];
    const zoom = selectedPoint ? 16 : (A.monitorMapView ? A.monitorMapView.zoom : (points.length ? 13 : 12));
    el.innerHTML = '';
    const map = L.map(el, { scrollWheelZoom:true }).setView(initial, zoom);
    A.monitorMap = map;
    A.monitorMarkers = {};
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    list.forEach(p=>{
      const order = p.activeOrder;
      if (order && order.lat != null && order.lng != null) {
        const destIcon = L.divIcon({ className:'monitor-dest-icon', html:'📍', iconSize:[30,30], iconAnchor:[15,28] });
        L.marker([order.lat, order.lng], { icon:destIcon }).addTo(map)
          .bindPopup(`<b>Destino do plantão</b><br>${esc(order.elderName||'Idoso(a)')}<br>${esc(order.addressText||'')}`);
      }
      const pt = monitorPoint(p);
      if (!pt) return;
      const cls = (p.online ? 'online' : 'offline') + (p.kind==='client' ? ' client' : ' employee')
        + (p.locationSource==='order_address' ? ' approx' : '');
      const initials = esc((p.name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase());
      const icon = L.divIcon({ className:'monitor-marker-wrap', html:`<div class="monitor-marker ${cls}">${initials}</div>`, iconSize:[38,38], iconAnchor:[19,19] });
      const marker = L.marker([pt.lat, pt.lng], { icon }).addTo(map);
      marker.bindPopup(`<b>${esc(p.name||'Sem nome')}</b><br>${esc(p.roleLabel||'')}<br>${esc(monitorSeenText(p))}<br>${esc(monitorLocationText(p))}${order?'<br>'+esc(order.elderName||'Idoso(a)')+' · '+esc(order.addressText||''):''}`);
      A.monitorMarkers[p.id] = marker;
      if (p.location && order && order.lat != null && order.lng != null) {
        L.polyline([[p.location.lat,p.location.lng],[order.lat,order.lng]], { color:'#1e50c8', weight:3, dashArray:'6 6', opacity:.75 }).addTo(map);
      }
    });
    if (!selectedPoint && !A.monitorMapView && points.length > 1) map.fitBounds(points, { padding:[28,28], maxZoom:15 });
    if (selected && A.monitorMarkers[selected.id]) A.monitorMarkers[selected.id].openPopup();
    setTimeout(()=>{ try { map.invalidateSize(); } catch(e){} }, 80);
  } catch(e) {
    const box = document.getElementById('manager-map');
    if (box) box.innerHTML = '<div class="empty">Não foi possível carregar o mapa agora.<br>A lista abaixo continua atualizada; use “Abrir mapa maior” em cada pessoa com localização.</div>';
  }
}

function viewManagerPrices(){
  const s = A.settings || {home:{independente:{day12:195,night12:215,h24:395},semi:{day12:225,night12:245,h24:455},dependente:{day12:265,night12:295,h24:535}},hospital:{day12:195,night12:215,h24:365},caregiverPct:75,cleaningPct:78,primePrice:9.90,holidayPricing:{enabled:true,holidayPct:30,specialPct:50,specialDates:['12-24','12-25','12-31','01-01'],extraHolidayDates:[],excludedHolidayDates:[]}};
  const hp=s.holidayPricing||{enabled:true,holidayPct:30,specialPct:50,specialDates:['12-24','12-25','12-31','01-01'],extraHolidayDates:[],excludedHolidayDates:[]};
  let h = `<h1>Preços</h1>${banner()}
  <form onsubmit="return A.saveSettings(event)">
  ${[['Independente','ind',s.home.independente],['Semi-dependente','semi',s.home.semi],['Dependente','dep',s.home.dependente]].map(([t,k,v])=>`<div class="card"><h3>Em casa — ${t}</h3><div class="row"><div><label>Diurno 12h 07–19 (R$)</label><input name="${k}Day" type="number" step="0.01" value="${v.day12}"></div><div><label>Noturno 12h 19–07 (R$)</label><input name="${k}Night" type="number" step="0.01" value="${v.night12}"></div><div><label>24h tabela (R$) — agendado inteiro; proporcional cobra a fração</label><input name="${k}24" type="number" step="0.01" value="${v.h24}"></div></div></div>`).join('')}
  <div class="card"><h3>Hospital (valor fixo)</h3><div class="row"><div><label>Diurno 12h (R$)</label><input name="hospDay" type="number" step="0.01" value="${s.hospital.day12}"></div><div><label>Noturno 12h (R$)</label><input name="hospNight" type="number" step="0.01" value="${s.hospital.night12}"></div><div><label>24h tabela (R$) — agendado inteiro; proporcional cobra a fração</label><input name="hosp24" type="number" step="0.01" value="${s.hospital.h24}"></div></div></div>
  <div class="card"><h3>🧹 Faxina</h3><div class="row">
  <div><label>Casa pequena (R$)</label><input name="cleanSmall" type="number" step="0.01" value="${(s.cleaning||{}).small!=null?s.cleaning.small:200}"></div>
  <div><label>Casa média (R$)</label><input name="cleanMedium" type="number" step="0.01" value="${(s.cleaning||{}).medium!=null?s.cleaning.medium:250}"></div>
  <div><label>Casa grande (R$)</label><input name="cleanLarge" type="number" step="0.01" value="${(s.cleaning||{}).large!=null?s.cleaning.large:320}"></div></div>
  <p class="small muted">Cliente vê o preço do tamanho da casa antes de pagar. Divisão da faxina (separada do cuidador): <b>${s.cleaningPct!=null?s.cleaningPct:78}% faxineiro(a) / sua comissão ${100-(s.cleaningPct!=null?s.cleaningPct:78)}%</b>.</p></div>
  <div class="card"><h3>Repartição e Prime</h3>
  <div class="row"><div><label>Sua comissão cuidador (%)</label><input name="caregiverCommissionPct" type="number" min="1" max="99" step="0.01" value="${100-s.caregiverPct}"></div>
  <div><label>Sua comissão faxina (%)</label><input name="cleaningCommissionPct" type="number" min="1" max="99" step="0.01" value="${100-(s.cleaningPct!=null?s.cleaningPct:78)}"></div></div>
  <p class="small muted">Hoje: <b>sua comissão cuidador ${100-s.caregiverPct}%</b> (cuidador(a) recebe <b>${s.caregiverPct}%</b> — ex.: plantão de R$ 215,00 → você <b>${BRL(215*(100-s.caregiverPct)/100)}</b>, cuidador(a) <b>${BRL(215*s.caregiverPct/100)}</b>) · <b>sua comissão faxina ${100-(s.cleaningPct!=null?s.cleaningPct:78)}%</b> (faxineiro(a) recebe <b>${s.cleaningPct!=null?s.cleaningPct:78}%</b>). São campos separados: mexer no cuidador não mexe na faxina. A mudança vale só para pedidos novos — cada pedido guarda a taxa da época e o relatório fiscal mostra pedido a pedido.</p>
  <label>Preço do Prime (R$/mês)</label><input name="primePrice" type="number" step="0.01" value="${s.primePrice}">
  <label>Dias grátis do Prime</label><input name="primeTrialDays" type="number" min="0" value="${s.primeTrialDays||5}">
  <label>Taxa de atendimento — cliente cancela antes do cuidador chegar (% do plantão)</label><input name="cancelFeePct" type="number" min="0" max="90" value="${s.cancelFeePct!=null?s.cancelFeePct:20}">
  <p class="small muted">Cancelando antes da chegada, o cliente paga só essa taxa e o resto volta (estorno ou crédito). Cancelando durante o plantão, paga o proporcional ao tempo que o cuidador ficou.</p></div>
  <div class="card"><h3>🎉 Feriado, Natal e Ano Novo — automático</h3>
  <p class="small muted">Vale para <b>qualquer plantão</b> (casa/hospital, 12h/24h), <b>só sobre as horas dentro da data</b>, proporcional — plantão da noite de 23/12 paga o acréscimo só nas horas do dia 24. Natal/Ano Novo substitui o feriado comum, <b>não soma</b>. A família vê o valor final antes de pagar e o cuidador recebe a porcentagem dele sobre o total.</p>
  <label style="display:block;margin:8px 0"><input type="checkbox" name="holidayEnabled" ${hp.enabled?'checked':''} style="width:auto;margin-right:8px">${hp.enabled?'✅ Automático ATIVADO — desmarque e salve para desligar':'Automático DESLIGADO — marque e salve para ligar'}</label>
  <div class="row"><div><label>Feriado comum (%)</label><input name="holidayPct" type="number" step="0.01" min="0" max="200" value="${hp.holidayPct!=null?hp.holidayPct:30}"></div>
  <div><label>Natal/Ano Novo (%)</label><input name="specialPct" type="number" step="0.01" min="0" max="200" value="${hp.specialPct!=null?hp.specialPct:50}"></div></div>
  <label>Datas Natal/Ano Novo (mês-dia, separadas por vírgula)</label><input name="specialDates" value="${esc((hp.specialDates||[]).join(', '))}" placeholder="12-24, 12-25, 12-31, 01-01">
  <div class="row"><div><label>Faxina Natal/Ano Novo (%)</label><input name="cleaningSpecialPct" type="number" step="0.01" min="0" max="200" value="${hp.cleaningSpecialPct!=null?hp.cleaningSpecialPct:30}"></div>
  <div><label>Datas da faxina Natal/Ano Novo (mês-dia)</label><input name="cleaningSpecialDates" value="${esc((hp.cleaningSpecialDates||['12-24','12-25','12-31','01-01']).join(', '))}" placeholder="12-24, 12-25, 12-31, 01-01"></div></div>
  <label>Feriados locais extras (mês-dia ou ano-mês-dia)</label><input name="extraHolidayDates" value="${esc((hp.extraHolidayDates||[]).join(', '))}" placeholder="Ex.: 08-15, 12-08">
  <label>Datas para NÃO cobrar como feriado</label><input name="excludedHolidayDates" value="${esc((hp.excludedHolidayDates||[]).join(', '))}" placeholder="Ex.: 06-19">
  <p class="small muted">Feriados nacionais, Sexta-feira Santa e Corpus Christi já entram sozinhos. Use os campos acima para feriado local ou exceção.</p></div>
  <div class="card"><h3>🛏️ Locação de camas e utensílios</h3>
  <label>Taxa da locação (%) — colocada por cima do preço do locador</label><input name="rentalPct" type="number" min="0" max="90" step="0.01" value="${(s.rental&&s.rental.commissionPct!=null)?s.rental.commissionPct:15}">
  <p class="small muted">O locador digita quanto quer <b>receber por mês</b> e a família vê só o total com a taxa embutida. Ex. com ${(s.rental&&s.rental.commissionPct!=null)?s.rental.commissionPct:15}%: locador quer R$ 300,00/mês → família paga <b>${BRL(storeGrossPreview(300,(s.rental&&s.rental.commissionPct!=null)?s.rental.commissionPct:15))}/mês</b>, locador recebe R$ 300,00. Aprovar locador e ver pedidos fica na aba <b>Locações</b>.</p></div>
  <button class="btn btn-blue" type="submit">Salvar preços</button></form>
  ${moneyNote()}`;
  return h;
}
A.saveSettings = async function(ev){
  ev.preventDefault();
  const f = new FormData(ev.target); const n = k => Number(f.get(k));
  const body = { cleaning:{small:n('cleanSmall'),medium:n('cleanMedium'),large:n('cleanLarge')}, home:{independente:{day12:n('indDay'),night12:n('indNight'),h24:n('ind24')},semi:{day12:n('semiDay'),night12:n('semiNight'),h24:n('semi24')},dependente:{day12:n('depDay'),night12:n('depNight'),h24:n('dep24')}}, hospital:{day12:n('hospDay'),night12:n('hospNight'),h24:n('hosp24')}, caregiverPct:100-n('caregiverCommissionPct'), cleaningPct:100-n('cleaningCommissionPct'), rental:{commissionPct:n('rentalPct')}, primePrice:n('primePrice'), primeTrialDays:n('primeTrialDays'), cancelFeePct:n('cancelFeePct'),
    holidayPricing:{enabled:!!f.get('holidayEnabled'),holidayPct:n('holidayPct'),specialPct:n('specialPct'),
      specialDates:String(f.get('specialDates')||'').split(/[\s,;]+/).filter(Boolean),
      extraHolidayDates:String(f.get('extraHolidayDates')||'').split(/[\s,;]+/).filter(Boolean),
      excludedHolidayDates:String(f.get('excludedHolidayDates')||'').split(/[\s,;]+/).filter(Boolean),
      cleaningSpecialPct:n('cleaningSpecialPct'),
      cleaningSpecialDates:String(f.get('cleaningSpecialDates')||'').split(/[\s,;]+/).filter(Boolean)} };
  try { A.settings = await api('PUT','/settings', body); A.msg='Preços salvos.'; render(); } catch(e){ A.err=e.message; render(); }
  return false;
};
function managerExtrasHtml(){
  const fin = A.manager.finances || {};
  const st = fin.settings || {};
  const loy = st.loyalty || {}, ref = st.referral || {}, ins = st.insurance || {}, dyn = st.dynamicPricing || {}, cardInst = st.cardInstallments || (A.settings&&A.settings.cardInstallments) || {};
  const families = (A.manager.people||[]).filter(u=>u.role==='family');
  let h = '';
  if ((fin.pendingPayouts||[]).length) h += `<div class="card red"><h3>⚠️ Repasses pendentes ao cuidador: ${BRL(fin.pendingPayoutTotal||0)}</h3>
    <p class="small">Estes valores NÃO sumiram: o Asaas recusou ou falta conta de recebimento. Resolva e pague o cuidador.</p>
    ${fin.pendingPayouts.map(e=>`<div class="kv"><span>${esc(e.userName||'')} · ${dt(e.createdAt)}</span><b>${BRL(e.amount)}</b></div><p class="small muted">${esc(e.payoutError||'pendente')}</p>`).join('')}</div>`;
  const acct = fin.asaasAccountStatus;
  if (acct) h += `<div class="card ${acct.general==='APPROVED'?'':'red'}"><h3>🏦 Conta Asaas — ${acct.general==='APPROVED'?'✅ aprovada':'⚠️ pendente ('+esc(acct.general||'sem status')+')'}</h3>
    <p class="small">${acct.error?'Não consegui consultar o Asaas: '+esc(acct.error):'Documentação: <b>'+esc(acct.documentation||'-')+'</b> · Dados comerciais: <b>'+esc(acct.commercialInfo||'-')+'</b> · Conta bancária: <b>'+esc(acct.bankAccountInfo||'-')+'</b>'}</p>
    ${acct.general!=='APPROVED'?'<p class="small"><b>É isto que trava Pix e pode segurar cartão em análise:</b> reenvie no Asaas a CNH digital completa em PDF com QR Code (exportada da Carteira Digital de Trânsito) + selfie atual da titular, de frente, sem boné/óculos escuros. Enquanto não aprovar, pagamento pode ficar pendente/em análise e o chamado não libera.</p>':''}
    <p class="small muted">Webhook: ${fin.webhookTokenConfigured?'token configurado no servidor (precisa ser o mesmo cadastrado no Asaas)':'sem token no servidor — eventos aceitos; conferência direta no botão Já paguei não depende do webhook'}.</p>
  <p class="small ${fin.asaasWebhook&&fin.asaasWebhook.ok?'':'err'}">${fin.asaasWebhook?(fin.asaasWebhook.ok?'✅ Eventos de cartão negado/análise ligados no Asaas'+(fin.asaasWebhook.updated?' (atualizei agora)':'')+'.':'⚠️ Não consegui ligar eventos de cartão negado no Asaas: '+esc(fin.asaasWebhook.error||'')):'Eventos do webhook ainda não conferidos nesta sessão.'}</p></div>`;
  const antCfg = fin.anticipationConfig;
  h += `<div class="card"><h3>💳 Antecipação automática do cartão (Asaas)</h3>
    <p class="small">${antCfg ? (antCfg.enabled ? '✅ <b>Ligada</b> — cobrança de cartão confirmada solicita antecipação sozinha; dinheiro em até 2 dias úteis. À vista a taxa sai da sua parte; parcelado, os juros do cliente cobrem. O cuidador recebe cheio.' : '⚠️ <b>Não ligou</b>: '+esc(antCfg.error||'verifique a conta Asaas')+' — cartão sem antecipar só libera em até 32 dias.') : 'Aguardando primeira verificação no Asaas.'}</p>
    ${(fin.anticipations||[]).length?`<p class="small muted">Taxas de antecipação registradas: <b>${BRL(fin.anticipationFeeTotal||0)}</b> — à vista sai da sua parte; parcelado, os juros pagos pelo cliente cobrem.</p>`+fin.anticipations.slice(0,10).map(a=>`<div class="kv"><span>${esc(a.status==='credited'?'✅ creditada':a.status==='requested'?'⏳ solicitada (até 2 dias úteis)':a.status==='denied'?'⛔ negada na análise':a.status==='documentation_required'?'📄 pede documentação':esc(a.status||''))} · cobrança ${BRL(a.amount||0)}${a.error?'<br><span class="small muted">'+esc(a.error)+'</span>':''}</span><b>${a.fee!=null?'taxa '+BRL(a.fee):''}</b></div>`).join(''):'<p class="small muted">Nenhuma antecipação solicitada ainda.</p>'}
  </div>`;
  h += `<form class="card" onsubmit="return A.saveCardInstallments(event)"><h3 style="margin-top:0">💳 Juros do parcelamento no cartão — cliente paga</h3>
    <p class="small muted">À vista e Pix: <b>sem juros</b>. Parcelado: o cliente vê valor do serviço, juros, total e cada parcela antes de pagar, e paga os juros por cima. Você recebe o valor do serviço (menos só as taxas normais do cartão), sem bancar o parcelamento.</p>
    <div class="row"><div><label>Taxa de juros (% ao mês)</label><input name="monthlyRatePct" type="number" step="0.01" min="0" max="20" value="${cardInst.monthlyRatePct!=null?cardInst.monthlyRatePct:2.99}"></div>
    <div><label>Máximo de parcelas</label><input name="maxInstallments" type="number" min="1" max="12" value="${cardInst.maxInstallments||12}"></div></div>
    <p class="small muted">Exemplo com a taxa atual em R$ 230,00: ${(()=>{const old=A.settings;A.settings={...(old||{}),cardInstallments:cardInst};const q=cardInstallmentQuote(230,3);A.settings=old;return '3x de '+BRL(q.value)+' — total '+BRL(q.total)+' (juros '+BRL(q.interest)+' do cliente)';})()}.</p>
    <button class="btn btn-blue" type="submit">Salvar juros do parcelamento</button></form>`;
  if ((fin.houseObligations||[]).length) h += `<div class="card"><h3>🏠 Obrigações da casa (voucher/bônus/desconto): ${BRL(fin.houseObligationTotal||0)}</h3>
    <p class="small muted">É o que a Prepara Téc banca para o cuidador receber normal quando a família usa voucher, cupom ou há bônus.</p>
    ${fin.houseObligations.slice(0,10).map(o=>`<div class="kv"><span>${esc(o.date||'')} · ${o.voucher?'voucher':''}${o.bonusAmount?' bônus '+BRL(o.bonusAmount):''}${o.discountAmount?' desconto '+BRL(o.discountAmount):''}</span><b>${BRL(o.amount)}</b></div>`).join('')}</div>`;
  if ((fin.managerCancellations||[]).length) h += `<div class="card"><h3>🚫 Plantões cancelados pela Gestora</h3>
    ${fin.managerCancellations.slice(0,15).map(x=>`<div class="kv"><span>${dt(x.at)} · ${esc(x.familyName||'')}${x.caregiverName?' · '+esc(x.caregiverName):''}<br><span class="small muted">Motivo: ${esc(x.reason||'')} · devolvido ${BRL(x.refundable)} (${x.choice==='credit'?'crédito':'estorno'})${x.caregiverPart?' · cuidador '+BRL(x.caregiverPart):''}${x.voucherReturned?' · voucher voltou':''}</span></span><b>${BRL(x.total)}</b></div>`).join('')}</div>`;
  const wr = (fin.withdrawRequests||[]).filter(r=>r.status==='pending'||r.status==='approved');
  h += `<h2>💸 Pedidos de saque dos cuidadores</h2>`;
  h += wr.length ? wr.map(r=>`<div class="card"><b>${esc(r.userName||'')}</b> quer sacar <b>${BRL(r.amount)}</b>
    <p class="small muted">Chave Pix: ${esc(r.pixKey||'')} · ${dt(r.createdAt)} · ${esc(r.status)}${r.note?' · '+esc(r.note):''}</p>
    ${r.status==='pending'?`<button class="btn btn-green btn-sm" onclick="A.decideWithdraw('${r.id}',true)">Aprovar e pagar Pix</button>
    <button class="btn btn-red btn-sm" onclick="A.decideWithdraw('${r.id}',false)">Recusar</button>`:''}</div>`).join('')
    : '<div class="empty">Nenhum pedido de saque aguardando.</div>';
  h += `<form class="card" onsubmit="return A.createCoupon(event)"><h3 style="margin-top:0">🎟️ Criar cupom</h3>
    <label>Código</label><input name="code" required placeholder="Ex.: BEMVINDO">
    <div class="row"><div><label>Tipo</label><select name="kind"><option value="pct">% de desconto</option><option value="amount">R$ de desconto</option></select></div>
    <div><label>Valor</label><input name="value" type="number" step="0.01" required placeholder="10"></div></div>
    <div class="row"><div><label>Limite de usos (opcional)</label><input name="maxUses" type="number" min="1"></div>
    <div><label>Validade (opcional)</label><input name="validUntil" type="date"></div></div>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="firstShiftOnly" style="width:auto;margin-right:8px">Só primeiro plantão</label>
    <button class="btn btn-blue" type="submit">Criar cupom</button>
    ${(fin.coupons||[]).filter(c=>c.active).map(c=>`<div class="kv"><span><b>${esc(c.code)}</b> · ${c.kind==='pct'?c.value+'%':BRL(c.value)} · usos ${c.usedCount||0}${c.maxUses?'/'+c.maxUses:''}</span>
    <button type="button" class="btn btn-ghost btn-sm" style="width:auto" onclick="A.deactivateCoupon('${c.id}')">Desativar</button></div>`).join('')}</form>`;
  h += `<form class="card" onsubmit="return A.createBonus(event)"><h3 style="margin-top:0">🎁 Bônus horário difícil</h3>
    <label>Quando vale</label><select name="kind"><option value="weekend">Fim de semana</option><option value="night">Madrugada / noite</option>
    <option value="holiday">Natal e Ano-Novo</option><option value="period">Período que eu escolher</option><option value="always">Sempre</option></select>
    <label>Nome do bônus</label><input name="label" placeholder="Ex.: Bônus de Natal">
    <div class="row"><div><label>Valor (R$)</label><input name="amount" type="number" step="0.01" required placeholder="30"></div>
    <div><label>Bairro/cidade (opcional)</label><input name="region" placeholder="Ex.: Eldorado"></div></div>
    <div class="row"><div><label>De (período)</label><input name="from" type="date"></div><div><label>Até</label><input name="to" type="date"></div></div>
    <button class="btn btn-blue" type="submit">Criar bônus</button>
    <p class="small muted">O bônus entra no pagamento do cuidador e aparece para ele aceitar.</p>
    ${(fin.bonusRules||[]).filter(r=>r.active).map(r=>`<div class="kv"><span><b>${esc(r.label||r.kind)}</b> · ${BRL(r.amount)}${r.region?' · '+esc(r.region):''}</span>
    <button type="button" class="btn btn-ghost btn-sm" style="width:auto" onclick="A.deactivateBonus('${r.id}')">Desativar</button></div>`).join('')}</form>`;
  h += `<form class="card" onsubmit="return A.grantVoucher(event)"><h3 style="margin-top:0">🎁 Dar voucher de plantão grátis</h3>
    <label>Família</label><select name="familyId" required><option value="">Escolha a família</option>
    ${families.map(f=>`<option value="${f.id}">${esc(f.name)} — ${esc(f.email||'')}</option>`).join('')}</select>
    <label>Mensagem / motivo</label><input name="note" placeholder="Ex.: você pediu 10 plantões, ganhou 1!">
    <label>Validade (dias)</label><input name="validityDays" type="number" min="1" value="90">
    <button class="btn btn-green" type="submit">Dar voucher</button>
    <p class="small muted">A família paga R$ 0 e o cuidador recebe normal — sai do bolso da Prepara Téc e fica registrado aqui em Finanças.</p>
    ${(fin.vouchers||[]).slice(0,10).map(v=>`<div class="kv"><span>${esc(v.familyName||'')} · ${esc(v.source)} · ${esc(v.status)} · vence ${dt(v.expiresAt)}</span>
    ${v.status==='available'?`<button type="button" class="btn btn-ghost btn-sm" style="width:auto" onclick="A.revokeVoucher('${v.id}')">Cancelar voucher</button>`:''}</div>`).join('')}</form>`;
  h += `<form class="card" onsubmit="return A.saveDynamicPricing(event)"><h3 style="margin-top:0">📈 Preço dinâmico — você decide</h3>
    <p class="small muted">Igual Uber/99 em horário de pico: o preço sobe um percentual que <b>você</b> define. Fica <b>desativado</b> até você marcar e salvar. Desativado, vale o preço normal da tabela. A família vê o preço final antes de pagar, com aviso de horário de maior procura; o cuidador ganha a parte dele sobre o valor dinâmico. Feriado/Natal fica separado em <b>Preços</b> e não empilha com este dinâmico.</p>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="dynEnabled" ${dyn.enabled?'checked':''} style="width:auto;margin-right:8px">${dyn.enabled?'✅ Preço dinâmico ATIVADO — desmarque e salve para desativar':'Preço dinâmico DESATIVADO — marque e salve para ativar'}</label>
    <div class="row"><div><label>Fim de semana (%)</label><input name="weekendPct" type="number" step="0.01" min="0" max="100" value="${dyn.weekendPct!=null?dyn.weekendPct:10}"></div>
    <div><label>Noite / madrugada (%)</label><input name="nightPct" type="number" step="0.01" min="0" max="100" value="${dyn.nightPct!=null?dyn.nightPct:10}"></div></div>
    <div class="row"><div><label>Alta demanda (%)</label><input name="demandPct" type="number" step="0.01" min="0" max="100" value="${dyn.demandPct!=null?dyn.demandPct:15}"></div></div>
    <div class="row"><div><label>Alta demanda a partir de quantos pedidos aguardando sem aceite</label><input name="demandThreshold" type="number" min="1" max="50" value="${dyn.demandThreshold||3}"></div>
    <div><label>Teto máximo total (%)</label><input name="maxPct" type="number" step="0.01" min="0" max="100" value="${dyn.maxPct!=null?dyn.maxPct:30}"></div></div>
    <p class="small muted">As regras somam, mas nunca passam do teto. Agora há ${st.dynamicDemandWaiting||0} pedido(s) aguardando sem aceite.</p>
    <button class="btn btn-blue" type="submit">Salvar preço dinâmico</button></form>`;
  h += `<form class="card" onsubmit="return A.saveGrowthSettings(event)"><h3 style="margin-top:0">🎁 Promoções automáticas — você decide</h3><p class="small muted">Nada aqui entra sozinho. Fica <b>desativado</b> até você marcar e salvar. Cupom e voucher que você dá na mão continuam valendo.</p>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="loyaltyEnabled" ${loy.enabled?'checked':''} style="width:auto;margin-right:8px">${loy.enabled?'✅ Fidelidade automática ATIVADA — desmarque e salve para desativar':'Fidelidade automática DESATIVADA — marque e salve para ativar (a cada N plantões, 1 voucher grátis)'}</label>
    <div class="row"><div><label>A cada quantos plantões ganha 1 grátis</label><input name="everyN" type="number" min="2" value="${loy.everyN||10}"></div>
    <div><label>Validade do voucher (dias)</label><input name="voucherValidityDays" type="number" min="1" value="${loy.voucherValidityDays||90}"></div></div>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="referralEnabled" ${ref.enabled?'checked':''} style="width:auto;margin-right:8px">${ref.enabled?'✅ Indicação automática ATIVADA — desmarque e salve para desativar':'Indicação automática DESATIVADA — marque e salve para ativar (desconto do indicado + crédito de quem indicou)'}</label>
    <div class="row"><div><label>Desconto do indicado (%)</label><input name="discountPct" type="number" step="0.01" value="${ref.discountPct!=null?ref.discountPct:10}"></div>
    <div><label>Crédito de quem indicou (R$)</label><input name="creditAmount" type="number" step="0.01" value="${ref.creditAmount!=null?ref.creditAmount:30}"></div></div>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="insuranceEnabled" ${ins.enabled?'checked':''} style="width:auto;margin-right:8px">Mostrar texto de cobertura/seguro (só ligue se tiver cobertura de verdade)</label>
    <label>Texto da cobertura</label><textarea name="insuranceText" placeholder="Ex.: Plantão com cobertura contratada…">${esc(ins.text||'')}</textarea>
    <button class="btn btn-blue" type="submit">Salvar</button></form>`;
  const near = st.nearbyCaregivers || {}, geo = st.geofence || {}, shopCfg = st.shop || {};
  h += `<form class="card" onsubmit="return A.saveNearbyGeofence(event)"><h3 style="margin-top:0">📍 Perto agora + alerta de saída do local</h3>
    <div class="row"><div><label>Raio “cuidadores perto agora” (km)</label><input name="radiusKm" type="number" min="1" max="100" step="1" value="${near.radiusKm||10}"></div>
    <div><label>Raio do plantão p/ alerta de saída (metros)</label><input name="radiusM" type="number" min="50" max="5000" step="10" value="${geo.radiusM||300}"></div>
    <div><label>Minutos fora antes de alertar</label><input name="minMinutes" type="number" min="0" max="60" step="1" value="${geo.minMinutes!=null?geo.minMinutes:3}"></div></div>
    <p class="small muted">Perto agora mostra só quantidade e tempo estimado, sem nome/local de ninguém. Saída do local é só alerta para família e Gestora, sem punição; sem GPS recente aparece “sem GPS”, sem acusar ninguém.</p>
    <button class="btn btn-blue" type="submit">Salvar</button></form>`;
  const shopCfg2 = fin.shopConfig || shopCfg || {};
  const shopOrders = fin.shopOrders || [];
  h += `<div class="card"><h3 style="margin-top:0">🛒 Lojinha da Prepara Téc — sua loja, sem comissão</h3>
    <p class="small muted">Produto é <b>seu</b>: o cliente paga Pix/cartão no app e o dinheiro cai para você. <b>Retirada sem taxa</b> ou <b>entrega com taxa</b> que você define. A lojinha está <b>em branco para o cliente</b>: nenhum produto aparece até você cadastrar/ativar <b>com a foto original do produto</b>. Compra paga vibra e manda push para a Gestora; tocar abre direto a compra. Vendas pagas registradas: <b>${BRL(fin.shopSalesTotal||0)}</b>.</p>
    <form onsubmit="return A.saveShopConfig(event)">
    <label style="display:block;margin:8px 0"><input type="checkbox" name="shopEnabled" ${shopCfg2.enabled?'checked':''} style="width:auto;margin-right:8px">${shopCfg2.enabled?'✅ Loja ABERTA — desmarque e salve para esconder':'Loja FECHADA — cadastrar produto ativo também abre'}</label>
    <label>Endereço de retirada</label><input name="pickupAddress" value="${esc(shopCfg2.pickupAddress||'')}">
    <div class="row"><div><label>Taxa de entrega fixa (R$)</label><input name="deliveryFee" type="number" step="0.01" min="0" value="${shopCfg2.deliveryFee!=null?shopCfg2.deliveryFee:10}"></div>
    <div><label>Frete grátis a partir de (R$, 0 = nunca)</label><input name="freeAbove" type="number" step="0.01" min="0" value="${shopCfg2.freeAbove!=null?shopCfg2.freeAbove:150}"></div></div>
    <div class="row"><div><label>Taxa extra por km (R$, opcional)</label><input name="deliveryPerKm" type="number" step="0.01" min="0" value="${shopCfg2.deliveryPerKm||0}"></div></div>
    <div class="row"><div><label>Latitude da loja (p/ distância)</label><input name="pickupLat" type="number" step="any" value="${shopCfg2.pickupLat!=null?shopCfg2.pickupLat:''}" placeholder="Automática pelo endereço"></div>
    <div><label>Longitude da loja</label><input name="pickupLng" type="number" step="any" value="${shopCfg2.pickupLng!=null?shopCfg2.pickupLng:''}" placeholder="Automática pelo endereço"></div></div>
    <p class="small muted">Entrega da loja: taxa fixa + valor por km. Moto/carro: fórmula própria pela distância. O cliente vê a taxa antes de pagar. Buscar na loja: sem taxa, com dia/horário agendados.</p>
    <p class="small muted">Sugestão: taxa fixa de R$ 10 na região e frete grátis a partir de R$ 150 — pacote de fralda é pesado, então o cliente prefere entrega, e o frete grátis faz ele comprar mais para atingir o valor. Ajuste quando quiser.</p>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="pickupEnabled" ${shopCfg2.pickupEnabled!==false?'checked':''} style="width:auto;margin-right:8px">Aceitar retirada no local</label>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="deliveryEnabled" ${shopCfg2.deliveryEnabled!==false?'checked':''} style="width:auto;margin-right:8px">Aceitar entrega</label>
    <button class="btn btn-blue" type="submit">Salvar loja e entrega</button></form>
    <form onsubmit="return A.createShopProduct(event)">
    <h3>Cadastrar produto seu</h3>
    <label>Nome do produto</label><input name="name" required placeholder="Ex.: Fralda geriátrica">
    <div class="row"><div><label>Tamanho / apresentação</label><input name="size" placeholder="Ex.: G — pacote com 30"></div>
    <div><label>Preço (R$)</label><input name="price" type="number" step="0.01" min="0.01" required placeholder="49,90"></div>
    <div><label>Estoque</label><input name="stock" type="number" min="0" step="1" value="0" required></div></div>
    <div class="row"><div><label>Pacote</label><select name="packageSize"><option value="pequeno">Pequeno/leve (moto)</option><option value="grande">Grande/pesado (carro ⭐)</option></select></div>
    <div><label>Peso (kg)</label><input name="weightKg" type="number" min="0" step="0.1" value="0"></div></div>
    <p class="small muted">Fralda pacote grande/pesado: marque <b>grande</b> — o app recomenda entrega de carro para o cliente.</p>
    <div class="row"><div><label>Categoria</label><input name="category" placeholder="Ex.: Higiene" value="Cuidado do idoso"></div>
    <div><label>Ícone</label><input name="icon" placeholder="🧷" value="🛒"></div></div>
    <div class="row"><div><label>Preço antes da promoção (opcional)</label><input name="compareAtPrice" type="number" step="0.01" min="0" placeholder="69,90"></div>
    <div><label>Texto da promoção</label><input name="promoLabel" placeholder="Ex.: Promoção da lojinha"></div></div>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="featured" style="width:auto;margin-right:8px">Produto em destaque</label>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="adEnabled" checked style="width:auto;margin-right:8px">Anunciar no rodízio da Início</label>
    <label>📷 Foto original do produto (obrigatória para aparecer ao cliente)</label>
    <input type="file" name="photoFile" accept="image/*" onchange="A.previewShopPhoto(this,'shop-photo-preview')">
    <img id="shop-photo-preview" class="preview hidden" alt="Foto do produto">
    <p class="small muted">Tire a foto do produto de verdade ou escolha da galeria. Sem a sua foto, o produto fica só aqui na Gestora e <b>não aparece para o cliente</b>.</p>
    <label>Descrição</label><textarea name="description" placeholder="Marca, quantidade, observação…"></textarea>
    <button class="btn btn-green" type="submit">Cadastrar produto na minha lojinha</button></form>
    ${(fin.shopProducts||[]).map(pr=>`<div class="card" style="margin-top:10px">
    ${pr.photo?`<img class="preview" src="${esc(pr.photo)}" alt="${esc(pr.name)}">`:`<div class="empty">📷 Sem foto sua ainda — este produto <b>não aparece para o cliente</b>.</div>`}
    <div class="kv"><span><b>${esc(pr.icon||'🛒')} ${esc(pr.name)}</b>${pr.size?' · '+esc(pr.size):''} · ${pr.compareAtPrice?'<s>'+BRL(pr.compareAtPrice)+'</s> ':''}${BRL(pr.price)}${pr.promoLabel?' · '+esc(pr.promoLabel):''} · estoque ${pr.stock} (disponível ${pr.stockAvailable!=null?pr.stockAvailable:pr.stock}) · ${pr.visibleToCustomer?'✅ aparece para o cliente':'🚫 escondido do cliente'}${pr.active?'':' · desativado'}</span></div>
    <label>📷 Foto original deste produto</label>
    <input type="file" accept="image/*" id="shop-photo-${pr.id}" onchange="A.previewShopPhoto(this,'shop-photo-preview-${pr.id}')">
    <img id="shop-photo-preview-${pr.id}" class="preview hidden" alt="Nova foto do produto">
    <div class="row" style="flex-wrap:wrap">
    <button type="button" class="btn btn-blue btn-sm" style="width:auto" onclick="A.uploadShopPhoto('${pr.id}')">Salvar foto</button>
    <button type="button" class="btn btn-ghost btn-sm" style="width:auto" onclick="A.editShopStock('${pr.id}',${pr.stock})">Estoque/preço</button>
    ${pr.active?`<button type="button" class="btn btn-ghost btn-sm" style="width:auto" onclick="A.deactivateShopProduct('${pr.id}')">Desativar</button>`
      :`<button type="button" class="btn btn-green btn-sm" style="width:auto" onclick="A.activateShopProduct('${pr.id}')">Ativar para o cliente</button>`}
    </div></div>`).join('') || '<p class="small muted">Nenhum produto cadastrado ainda — a lojinha está em branco para o cliente.</p>'}
  </div>`;
  h += `<h2>🧾 Pedidos da lojinha</h2>`;
  h += shopOrders.length ? shopOrders.slice(0,20).map(o=>`<div class="card ${A.highlightShopOrderId===o.id?'highlight-card':''}" id="manager-shop-order-${o.id}">
    <div class="kv"><span><b>${esc(o.statusLabel||o.status)}</b> · ${esc(o.userName||'')} · ${o.fulfillment==='delivery'?'🛵 Entrega':'🏪 Retirada'} · ${dt(o.createdAt)}</span><b>${BRL(o.total)}</b></div>
    ${(o.items||[]).map(it=>`<div class="kv"><span>${it.quantity}x ${esc(it.name)}${it.size?' ('+esc(it.size)+')':''}</span><b>${BRL(it.lineTotal)}</b></div>`).join('')}
    <p class="small muted">Produtos ${BRL(o.subtotal)} · ${o.fulfillment==='delivery'?'entrega '+BRL(o.deliveryFee):'retirada grátis'} · pagamento ${esc(o.paymentMethod||'')} ${o.payment?'('+esc(o.payment.status||'')+')':''}${o.userPhone?' · tel. '+esc(o.userPhone):''}</p>
    ${o.fulfillment==='pickup'?`<p class="small"><b>🏪 Buscar na loja sem taxa</b>${o.pickupSchedule?' · agendado para <b>'+esc(o.pickupSchedule.label)+'</b>':''}</p>`:''}
    ${o.fulfillment==='delivery'&&o.address?`<p class="small">Entregar em: ${esc([o.address.street,o.address.number,o.address.neighborhood,o.address.city,o.address.complement].filter(Boolean).join(', '))}${o.distanceKm!=null?' · cerca de '+String(o.distanceKm).replace('.',',')+' km':''}${o.deliveryFeeNote?'<br>'+esc(o.deliveryFeeNote):''}</p>`:''}
    ${o.note?`<p class="small">Obs.: ${esc(o.note)}</p>`:''}
    ${o.status==='paid'?`<button class="btn btn-blue btn-sm" onclick="A.shopOrderStatus('${o.id}','preparing')">🧺 Separar pedido</button>`:''}
    ${['paid','preparing'].includes(o.status)&&o.fulfillment==='pickup'?`<button class="btn btn-green btn-sm" onclick="A.shopOrderStatus('${o.id}','ready_pickup')">✅ Pronto para retirada</button>`:''}
    ${['paid','preparing'].includes(o.status)&&o.fulfillment==='delivery'?`<button class="btn btn-green btn-sm" onclick="A.shopOrderStatus('${o.id}','out_for_delivery')">🛵 Saiu para entrega</button>`:''}
    ${['ready_pickup','out_for_delivery'].includes(o.status)?`<button class="btn btn-green btn-sm" onclick="A.shopOrderStatus('${o.id}','delivered')">${o.fulfillment==='delivery'?'✅ Entregue':'✅ Retirado'}</button>`:''}
    ${['paid','preparing','ready_pickup','out_for_delivery'].includes(o.status)?`<button class="btn btn-red btn-sm" onclick="A.shopOrderStatus('${o.id}','cancelled')">Cancelar e estornar</button>`:''}
  </div>`).join('') : '<div class="empty">Nenhum pedido da lojinha ainda.</div>';
  const delCfg = fin.deliveryConfig || {};
  const delEx = fin.deliveryExamples || [];
  h += `<form class="card" onsubmit="return A.saveDeliveryConfig(event)"><h3 style="margin-top:0">🛵 CuidaGo Entrega — motoqueiro e farmácias</h3>
    <p class="small muted">Comissão inicial do transporte/entrega: <b>20% CuidaGo e 80% motorista/motoboy</b>, editável abaixo. Motoqueiro é quem se cadastrar, em <b>qualquer cidade</b>. Loja parceira também aprova em Pessoas. Sem mensalidade. Sua lojinha continua <b>sem comissão</b>.</p>
    <p class="small"><b>Preço fixo da loja parceira:</b> ela digita quanto quer <b>receber</b> e o app embute a comissão única no preço do cliente. Ex.: líquido R$ 100 → cliente paga <b>R$ 117,65 sempre</b> (retirada, entrega da loja ou entrega CuidaGo); a loja recebe os R$ 100 do produto e você fica com R$ 17,65. A taxa da corrida CuidaGo é separada: cliente paga pela distância, entregador 80% e você 20%. Na entrega própria não há taxa de entrega do CuidaGo e a loja recebe só o líquido do produto.</p>
    <div class="row"><div><label>Comissão única embutida no preço fixo da loja (%)</label><input name="storeCommissionPct" type="number" step="0.01" min="0" max="90" value="${delCfg.storeCommissionPct!=null?delCfg.storeCommissionPct:15}"></div></div>
    <h3>Preço da corrida (encomenda e transporte do cuidador)</h3>
    <div class="row"><div><label>Mínimo (R$)</label><input name="minFee" type="number" step="0.01" min="0" value="${delCfg.minFee!=null?delCfg.minFee:6}"></div>
    <div><label>Base (R$)</label><input name="baseFee" type="number" step="0.01" min="0" value="${delCfg.baseFee!=null?delCfg.baseFee:2}"></div>
    <div><label>Por km (R$)</label><input name="perKm" type="number" step="0.01" min="0" value="${delCfg.perKm!=null?delCfg.perKm:1.1}"></div></div>
    <div class="row"><div><label>Por minuto estimado (R$)</label><input name="perMinute" type="number" step="0.01" min="0" value="${delCfg.perMinute!=null?delCfg.perMinute:0.15}"></div>
    <div><label>Sua comissão inicial da moto (%)</label><input name="errandPlatformPct" type="number" step="0.01" min="0" max="90" value="${delCfg.errandPlatformPct!=null?delCfg.errandPlatformPct:20}"></div>
    <div><label>Raio p/ motoqueiro ver corrida (km)</label><input name="acceptRadiusKm" type="number" min="1" max="200" value="${delCfg.acceptRadiusKm||25}"></div>
    <div><label>Alertar se ninguém aceitar em (minutos)</label><input name="courierAcceptAlertMinutes" type="number" min="1" max="180" value="${delCfg.courierAcceptAlertMinutes||10}"></div></div>
    <div class="row"><div><label>Ampliar raio a cada (minutos)</label><input name="courierRadiusExpandMinutes" type="number" min="1" max="120" value="${delCfg.courierRadiusExpandMinutes||5}"></div>
    <div><label>Ampliar quanto (km)</label><input name="courierRadiusExpandKm" type="number" min="1" max="100" value="${delCfg.courierRadiusExpandKm||10}"></div>
    <div><label>Raio máximo da busca (km)</label><input name="courierMaxRadiusKm" type="number" min="5" max="500" value="${delCfg.courierMaxRadiusKm||100}"></div></div>
    <p class="small muted">Compra na farmácia: ao pagar, a farmácia separa <b>e o motoqueiro/motorista é acionado ao mesmo tempo</b>. Se ninguém aceitar no prazo acima, você, a farmácia e a família são avisados — o pedido pago <b>não cancela</b>. Entrega própria da farmácia não aciona moto.</p>
    <p class="small muted">Exemplos com os valores de hoje (tempo estimado a ${delCfg.avgSpeedKmh||30} km/h):</p>
    ${delEx.map(e=>`<div class="kv"><span>Corrida de ${e.km} km (~${e.minutes} min)</span><b>cliente paga ${BRL(e.price)} · você fica ${BRL(e.commission)} · motoqueiro ${BRL(e.courier)}</b></div>`).join('')}
    <h3>Preço do carro — faixa Uber/99Pop (idoso, cuidador e entrega de pacote grande)</h3>
    <p class="small muted">Padrão pronto: mínimo R$ 8 + base R$ 3 + R$ 1,60/km + R$ 0,25/min, sua comissão 20% e motorista 80%. Uber/99 não têm tabela fixa pública e a comissão deles varia (cerca de 15% a 35%); ajuste aqui quando quiser.</p>
    <div class="row"><div><label>Mínimo carro (R$)</label><input name="carMinFee" type="number" step="0.01" min="0" value="${delCfg.carMinFee!=null?delCfg.carMinFee:8}"></div>
    <div><label>Base carro (R$)</label><input name="carBaseFee" type="number" step="0.01" min="0" value="${delCfg.carBaseFee!=null?delCfg.carBaseFee:3}"></div>
    <div><label>Por km carro (R$)</label><input name="carPerKm" type="number" step="0.01" min="0" value="${delCfg.carPerKm!=null?delCfg.carPerKm:1.6}"></div></div>
    <div class="row"><div><label>Por minuto carro (R$)</label><input name="carPerMinute" type="number" step="0.01" min="0" value="${delCfg.carPerMinute!=null?delCfg.carPerMinute:0.25}"></div>
    <div><label>Sua comissão inicial do carro (%)</label><input name="carPlatformPct" type="number" step="0.01" min="0" max="90" value="${delCfg.carPlatformPct!=null?delCfg.carPlatformPct:20}"></div></div>
    <h3>🕐 Espera do motorista no médico (ida + espera + volta)</h3>
    <p class="small muted">Benchmark: Uber paga espera por minuto após franquia curta (relatos R$ 0,67–1,02/min); motorista particular em BH cobra R$ 70–120/h. Padrão CuidaGo: só ida é uma corrida; ida+espera+volta é opcional, com tolerância grátis de 10 min + valor por minuto abaixo, comissão do carro sobre a espera também. Família escolhe a estimativa, vê o relógio e autoriza +1h pelo app.</p>
    <div class="row"><div><label>Tolerância grátis de espera (min)</label><input name="waitFreeMinutes" type="number" min="0" max="120" value="${delCfg.waitFreeMinutes!=null?delCfg.waitFreeMinutes:10}"></div>
    <div><label>Espera por minuto (R$)</label><input name="waitPerMinute" type="number" step="0.01" min="0" value="${delCfg.waitPerMinute!=null?delCfg.waitPerMinute:0.75}"></div>
    <div><label>Teto de espera (min)</label><input name="waitCapMinutes" type="number" min="30" max="720" value="${delCfg.waitCapMinutes||300}"></div></div>
    <p class="small muted">Exemplos de carro:</p>
    ${(fin.carExamples||[]).map(e=>`<div class="kv"><span>Carro ${e.km} km (~${e.minutes} min)</span><b>cliente paga ${BRL(e.price)} · você fica ${BRL(e.commission)} · motorista ${BRL(e.courier)}</b></div>`).join('')}
    <p class="small muted">Comissões de entrega registradas: <b>${BRL(fin.deliveryCommissionTotal||0)}</b>. Repasse que falhar fica em “Repasses pendentes” no topo de Finanças.</p>
    <button class="btn btn-blue" type="submit">Salvar entrega e comissões</button></form>`;
  h += `<h2>🛵 Pedidos de entrega</h2>`;
  h += (fin.deliveryOrders||[]).length ? fin.deliveryOrders.slice(0,20).map(o=>deliveryOrderHtml(o,'manager')).join('')
    : '<div class="empty">Nenhum pedido de entrega ainda.</div>';
  if ((fin.waitlist||[]).length) h += `<div class="card"><h3>⏳ Lista de espera por região</h3>
    <p class="small muted">Famílias onde não havia cuidador online perto. Use para saber onde divulgar/recrutar.</p>
    ${fin.waitlist.slice(0,15).map(w=>`<div class="kv"><span>${esc(w.familyName||'')} · ${esc([w.neighborhood,w.city].filter(Boolean).join(', '))}</span><b>${dt(w.createdAt)}</b></div>`).join('')}</div>`;
  if ((fin.tips||[]).length) h += `<div class="card"><h3>💝 Gorjetas</h3>
    <p class="small muted">100% do cuidador, sem taxa da casa.</p>
    ${fin.tips.slice(0,10).map(t=>`<div class="kv"><span>${esc(t.familyName||'')} → ${esc(t.caregiverName||'')} · ${esc(t.status)} · ${dt(t.createdAt)}</span><b>${BRL(t.amount)}</b></div>`).join('')}</div>`;
  const tickets = fin.supportTickets || [];
  h += `<h2>🆘 Suporte / disputas</h2>`;
  h += tickets.length ? tickets.slice(0,15).map(t=>`<div class="card"><b>${esc(t.subject)}</b>
    <span class="pill ${t.status==='closed'?'grey':'amber'}">${esc(t.status)}</span>
    <p class="small muted">${esc(t.userName||'')} (${esc(t.role||'')}) · ${dt(t.createdAt)}</p>
    ${(t.messages||[]).map(m=>`<p class="small"><b>${m.fromRole==='manager'?'Gestora':'Pessoa'}:</b> ${esc(m.text)}</p>`).join('')}
    ${t.status!=='closed'?`<div class="row"><input id="mgr-sup-${t.id}" placeholder="Responder…" style="margin:0">
    <button class="btn btn-ghost btn-sm" style="width:auto;margin:0" onclick="A.managerReplySupport('${t.id}')">Responder</button></div>
    <label>Valor (crédito/estorno)</label><input id="mgr-sup-amt-${t.id}" type="number" step="0.01" placeholder="Ex.: 50">
    <button class="btn btn-green btn-sm" onclick="A.decideSupport('${t.id}','credit')">Dar crédito</button>
    <button class="btn btn-blue btn-sm" onclick="A.decideSupport('${t.id}','refund')">Estornar</button>
    <button class="btn btn-red btn-sm" onclick="A.decideSupport('${t.id}','deny')">Negar</button>`:''}</div>`).join('')
    : '<div class="empty">Nenhum chamado de suporte.</div>';
  return h;
}
async function reloadFinances(){ A.manager.finances = await api('GET','/manager/finances'); try { A.manager.people = await api('GET','/manager/people'); } catch(e){} }
A.saveDeliveryConfig = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target); const n=k=>Number(f.get(k));
  try { await api('PUT','/settings',{delivery:{storeCommissionPct:n('storeCommissionPct'),
    errandPlatformPct:n('errandPlatformPct'),
    baseFee:n('baseFee'), perKm:n('perKm'), perMinute:n('perMinute'), minFee:n('minFee'),
    acceptRadiusKm:n('acceptRadiusKm'), courierAcceptAlertMinutes:n('courierAcceptAlertMinutes'), courierRadiusExpandMinutes:n('courierRadiusExpandMinutes'), courierRadiusExpandKm:n('courierRadiusExpandKm'), courierMaxRadiusKm:n('courierMaxRadiusKm'), carBaseFee:n('carBaseFee'), carPerKm:n('carPerKm'),
    carPerMinute:n('carPerMinute'), carMinFee:n('carMinFee'), carPlatformPct:n('carPlatformPct'), waitFreeMinutes:n('waitFreeMinutes'), waitPerMinute:n('waitPerMinute'), waitCapMinutes:n('waitCapMinutes')}});
    A.settings = await api('GET','/settings'); await reloadFinances();
    A.msg='Entrega e comissões salvas. Confira os exemplos de 3, 5 e 10 km.'; render(); }
  catch(e){ A.err=e.message; render(); }
  return false;
};
A.approvePerson = async function(userId, decision){
  try { await api('POST','/manager/approve/'+userId,{decision});
    A.manager.people = await api('GET','/manager/people'); await reloadFinances();
    A.msg = decision==='approve' ? 'Aprovado!' : 'Cadastro recusado.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.decideWithdraw = async function(id, approve){
  if (!confirm(approve?'Aprovar e pagar este saque via Pix?':'Recusar este pedido de saque?')) return;
  try { const r=await api('POST','/manager/withdraw-requests/'+id+(approve?'/approve':'/reject'),{});
    await reloadFinances(); A.msg = approve ? ('Saque: '+r.status+(r.note?' — '+r.note:'')) : 'Pedido de saque recusado.'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.createCoupon = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try { await api('POST','/manager/coupons',{code:f.get('code'),kind:f.get('kind'),value:Number(f.get('value')),
    maxUses:f.get('maxUses')?Number(f.get('maxUses')):null, validUntil:f.get('validUntil')||null, firstShiftOnly:!!f.get('firstShiftOnly')});
    await reloadFinances(); A.msg='Cupom criado.'; render(); } catch(e){ A.err=e.message; render(); } return false; };
A.deactivateCoupon = async function(id){ try { await api('POST','/manager/coupons/'+id+'/deactivate'); await reloadFinances(); render(); } catch(e){ A.err=e.message; render(); } };
A.createBonus = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try { await api('POST','/manager/bonus-rules',{kind:f.get('kind'),label:f.get('label'),amount:Number(f.get('amount')),
    region:f.get('region'),from:f.get('from')||null,to:f.get('to')||null});
    await reloadFinances(); A.msg='Bônus criado — já vale para os próximos pedidos.'; render(); } catch(e){ A.err=e.message; render(); } return false; };
A.deactivateBonus = async function(id){ try { await api('POST','/manager/bonus-rules/'+id+'/deactivate'); await reloadFinances(); render(); } catch(e){ A.err=e.message; render(); } };
A.grantVoucher = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try { const v=await api('POST','/manager/vouchers',{familyId:f.get('familyId'),note:f.get('note'),validityDays:Number(f.get('validityDays')||90)});
    await reloadFinances(); A.msg='Voucher dado para '+(v.familyName||'a família')+'. Ela já vê no app.'; render(); }
  catch(e){ A.err=e.message; render(); } return false; };
A.revokeVoucher = async function(id){ try { await api('POST','/manager/vouchers/'+id+'/revoke'); await reloadFinances(); render(); } catch(e){ A.err=e.message; render(); } };
A.saveCardInstallments = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try { A.settings = await api('PUT','/settings',{cardInstallments:{
    monthlyRatePct:Number(f.get('monthlyRatePct')||0), maxInstallments:Number(f.get('maxInstallments')||12)}});
    await reloadFinances(); A.msg='Juros do parcelamento salvos — quem parcela é o cliente que paga.'; render(); }
  catch(e){ A.err=e.message; render(); } return false; };
A.saveDynamicPricing = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  const on = !!f.get('dynEnabled');
  if (on && !confirm('Ativar o preço dinâmico? Os próximos pedidos nos horários das regras vão sair mais caros para a família, até o teto que você definiu.')) return false;
  try { A.settings = await api('PUT','/settings',{dynamicPricing:{enabled:on,
    weekendPct:Number(f.get('weekendPct')||0), nightPct:Number(f.get('nightPct')||0),
    holidayPct:0, demandPct:Number(f.get('demandPct')||0),
    demandThreshold:Number(f.get('demandThreshold')||3), maxPct:Number(f.get('maxPct')||0)}});
    await reloadFinances(); A.msg = on ? 'Preço dinâmico ATIVADO do jeito que você definiu.' : 'Preço dinâmico desativado — vale o preço normal da tabela.'; render(); }
  catch(e){ A.err=e.message; render(); } return false; };
A.saveGrowthSettings = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try { A.settings = await api('PUT','/settings',{
    loyalty:{enabled:!!f.get('loyaltyEnabled'),everyN:Number(f.get('everyN')||10),voucherValidityDays:Number(f.get('voucherValidityDays')||90)},
    referral:{enabled:!!f.get('referralEnabled'),discountPct:Number(f.get('discountPct')||0),discountAmount:0,creditAmount:Number(f.get('creditAmount')||0)},
    insurance:{enabled:!!f.get('insuranceEnabled'),text:f.get('insuranceText')||''}});
    await reloadFinances(); A.msg='Promoções automáticas salvas do jeito que você deixou.'; render(); }
  catch(e){ A.err=e.message; render(); } return false; };
A.saveNearbyGeofence = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try { A.settings = await api('PUT','/settings',{
    nearbyCaregivers:{radiusKm:Number(f.get('radiusKm')||10)},
    geofence:{radiusM:Number(f.get('radiusM')||300), minMinutes:Number(f.get('minMinutes')||0)}});
    await reloadFinances(); A.msg='Perto agora e alerta de saída salvos.'; render(); }
  catch(e){ A.err=e.message; render(); } return false; };
A.saveShopConfig = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try { A.settings = await api('PUT','/settings',{shop:{
    enabled:!!f.get('shopEnabled'), pickupAddress:f.get('pickupAddress')||'',
    deliveryFee:Number(f.get('deliveryFee')||0), freeAbove:Number(f.get('freeAbove')||0),
    deliveryPerKm:Number(f.get('deliveryPerKm')||0),
    pickupLat:f.get('pickupLat')||'', pickupLng:f.get('pickupLng')||'',
    pickupEnabled:!!f.get('pickupEnabled'), deliveryEnabled:!!f.get('deliveryEnabled')}});
    await reloadFinances(); A.msg='Lojinha e entrega salvos do jeito que você deixou.'; render(); }
  catch(e){ A.err=e.message; render(); } return false; };
A.previewShopPhoto = async function(input, previewId){
  const file = input && input.files && input.files[0]; if(!file) return;
  const dataUrl = await fileToDataURL(file, 1400, 0.85);
  input.dataset.dataUrl = dataUrl;
  const img = document.getElementById(previewId);
  if (img) { img.src = dataUrl; img.classList.remove('hidden'); }
};
A.uploadShopPhoto = async function(id){
  const input = document.getElementById('shop-photo-'+id);
  const file = input && input.files && input.files[0];
  if (!file && !(input && input.dataset.dataUrl)) { A.err='Escolha a foto original do produto primeiro.'; render(); return; }
  try {
    const photo = (input.dataset && input.dataset.dataUrl) || await fileToDataURL(file, 1400, 0.85);
    await api('POST','/manager/shop/products/'+id+'/update',{photo});
    await reloadFinances(); A.msg='Foto salva. Agora toque em Ativar para o cliente.'; render();
  } catch(e){ A.err=e.message; render(); }
};
A.createShopProduct = async function(ev){ ev.preventDefault(); const f=new FormData(ev.target);
  try {
    const fileInput = ev.target.querySelector('input[name="photoFile"]');
    const file = fileInput && fileInput.files && fileInput.files[0];
    const photo = (fileInput && fileInput.dataset.dataUrl) || (file ? await fileToDataURL(file, 1400, 0.85) : '');
    const prod = await api('POST','/manager/shop/products',{name:f.get('name'),size:f.get('size')||'',
    packageSize:f.get('packageSize'),weightKg:Number(f.get('weightKg')||0),
    price:Number(f.get('price')),stock:Number(f.get('stock')||0),
    category:f.get('category')||'',icon:f.get('icon')||'🛒',
    compareAtPrice:Number(f.get('compareAtPrice')||0)||null,promoLabel:f.get('promoLabel')||'',
    featured:!!f.get('featured'),adEnabled:!!f.get('adEnabled'),
    photo,description:f.get('description')||''});
    try { A.ads = await api('GET','/ads'); } catch(e){}
    await reloadFinances();
    A.msg = prod.visibleToCustomer ? 'Produto seu cadastrado com foto — já aparece para o cliente.' : 'Produto cadastrado sem foto: ficou só na Gestora, escondido do cliente. Coloque a foto original e ative.';
    render(); }
  catch(e){ A.err=e.message; render(); } return false; };
A.editShopStock = async function(id, currentStock){
  const stockTxt = prompt('Novo estoque deste produto:', String(currentStock));
  if (stockTxt===null) return;
  const priceTxt = prompt('Novo preço (R$) — deixe vazio para manter:', '');
  const body = { stock: Number(stockTxt) };
  if (priceTxt && Number(priceTxt)>0) body.price = Number(priceTxt);
  try { await api('POST','/manager/shop/products/'+id+'/update', body);
    await reloadFinances(); A.msg='Produto atualizado.'; render(); }
  catch(e){ A.err=e.message; render(); } };
A.deactivateShopProduct = async function(id){
  try { await api('POST','/manager/shop/products/'+id+'/deactivate'); await reloadFinances(); render(); }
  catch(e){ A.err=e.message; render(); } };
A.activateShopProduct = async function(id){
  try { await api('POST','/manager/shop/products/'+id+'/activate'); await reloadFinances(); A.msg='Produto ativado na lojinha.'; render(); }
  catch(e){ A.err=e.message; render(); } };
A.shopOrderStatus = async function(id, status){
  if (status==='cancelled' && !confirm('Cancelar este pedido pago e estornar o valor para o cliente? O estoque volta.')) return;
  try { await api('POST','/manager/shop/orders/'+id+'/status',{status});
    await reloadFinances(); A.msg='Pedido da lojinha atualizado e cliente avisado no app.'; render(); }
  catch(e){ A.err=e.message; render(); } };
A.managerReplySupport = async function(id){
  const text=(($('#mgr-sup-'+id)||{}).value||'').trim(); if(!text) return;
  try { await api('POST','/support/'+id+'/reply',{text}); await reloadFinances(); render(); } catch(e){ A.err=e.message; render(); } };
A.decideSupport = async function(id, decision){
  const amount=Number((($('#mgr-sup-amt-'+id)||{}).value||0));
  if (decision!=='deny' && !(amount>0)) { A.err='Informe o valor.'; render(); return; }
  if (!confirm('Confirmar decisão: '+decision+(amount?' de '+BRL(amount):'')+'?')) return;
  try { await api('POST','/manager/support/'+id+'/decide',{decision,amount}); await reloadFinances(); A.msg='Chamado decidido e registrado.'; render(); }
  catch(e){ A.err=e.message; render(); } };
// Aba Extrato da Gestora (Bruno 2026-12-22): tudo que entrou por serviço,
// parte do profissional x parte da Prepara Téc, estornos, saques e saldo
// no Asaas, com saque caindo no Asaas.
A.refreshStatement = async function(){
  try { A.manager.statement = await api('GET','/manager/statement'); }
  catch(e){ A.err = e.message; }
  if (!A.manager.fiscal) A.refreshFiscal(A.fiscalMonth);
  if (A.tab==='statement' && !isEditing()) render();
};
A.refreshFiscal = async function(month){
  try { A.manager.fiscal = await api('GET','/manager/fiscal-report' + (month ? '?month=' + encodeURIComponent(month) : ''));
    A.fiscalMonth = A.manager.fiscal.month; }
  catch(e){ A.err = e.message; }
  if (A.tab==='statement' && !isEditing()) render();
};
A.fiscalMonthChange = function(month){ A.fiscalMonth = month; A.manager.fiscal = null; render(); A.refreshFiscal(month); };
A.saveMeiCeiling = async function(){
  const el = document.getElementById('fiscal-mei-ceiling');
  const v = Number(el && el.value);
  if (!(v >= 1000 && v <= 1000000)) { A.err = 'Informe o teto MEI anual em reais (ex.: 81000).'; render(); return; }
  try { A.settings = await api('PUT','/settings', { meiCeiling: v });
    A.msg = 'Teto MEI salvo: ' + BRL(v) + '/ano. O medidor conta só sua comissão do CuidaGo.';
    await A.refreshFiscal(A.fiscalMonth); }
  catch(e){ A.err = e.message; }
  render();
};
A.downloadFiscalCsv = async function(){
  try {
    const res = await fetch('/api/manager/fiscal-report.csv?month=' + encodeURIComponent(A.fiscalMonth || ''),
      { headers: A.token ? { 'Authorization': 'Bearer ' + A.token } : {} });
    if (!res.ok) throw new Error('Não consegui gerar o CSV agora (erro ' + res.status + ').');
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cuidago-relatorio-fiscal-' + (A.fiscalMonth || '') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    A.msg = 'CSV do relatório fiscal baixado — é esse arquivo que você manda para o contador.';
  } catch(e){ A.err = e.message; }
  render();
};
A.printFiscal = function(){
  const f = A.manager.fiscal; if (!f) return;
  const t = f.totals;
  const pctTxt = v => v==null ? 'ver taxa' : String(Math.round(v*100)/100).replace('.',',') + '%';
  const rowsHtml = (f.rows||[]).map(r => '<tr><td>' + dt(r.at) + '</td><td>' + esc(r.categoryLabel) + '<br><small>' + esc(r.whatLabel||'') + '</small></td><td>' + esc(r.clientName||'') + '</td><td>' + esc(r.professionalName||'—') + '</td><td style="text-align:right">' + BRL(r.total) + '</td><td style="text-align:right">' + BRL(r.professionalPart) + '</td><td style="text-align:right">' + BRL(r.housePart) + '</td><td style="text-align:right">' + pctTxt(r.housePctApplied) + '<br><small>' + esc(r.rateLabel||'') + '</small></td><td style="text-align:right">' + (r.fee==null ? 'não registrado' : BRL(r.fee)) + '</td></tr>').join('');
  const ym = f.yearMeter || null;
  const yearHtml = ym ? '<h2>Medidor do ano ' + esc(ym.year) + ' / teto MEI</h2>'
    + '<p><small>O teto conta <b>só a comissão/receita da casa</b>. O bruto que passou pelo app não é faturamento e <b>não soma no teto</b>. Receita fora do CuidaGo (cursos/Hotmart) entra à parte — contador confirma ocupação e teto proporcional.</small></p>'
    + '<div class="kv"><span>Comissão acumulada no ano (base que declara)</span><b>' + BRL(ym.commissionAccumulated) + '</b></div>'
    + '<div class="kv"><span>Teto MEI configurado</span><b>' + BRL(ym.ceiling) + '</b></div>'
    + '<div class="kv"><span>Usado do teto (só comissão CuidaGo)</span><b>' + pctTxt(ym.pctOfCeiling) + ' · falta ' + BRL(ym.remaining) + '</b></div>'
    + '<div class="kv"><span>Bruto que passou pelo app no ano (não soma no teto)</span><b>' + BRL(ym.grossAccumulated) + '</b></div>'
    + '<div class="kv"><span>Repasse de terceiro no ano</span><b>' + BRL(ym.repasseAccumulated) + '</b></div>' : '';
  const byCatHtml = (f.byCategory||[]).length
    ? '<h2>Por tipo de serviço</h2><table><tr><th>Tipo</th><th>Pedidos</th><th>Valor dos pedidos</th><th>Valor do recebedor</th><th>Comissão da casa</th><th>% efetiva</th><th>Taxa(s) aplicada(s)</th></tr>'
      + f.byCategory.map(c => '<tr><td>' + esc(c.label) + '</td><td style="text-align:right">' + c.count + '</td><td style="text-align:right">' + BRL(c.gross) + '</td><td style="text-align:right">' + BRL(c.repasse) + '</td><td style="text-align:right">' + BRL(c.commission) + '</td><td style="text-align:right">' + pctTxt(c.effectivePct) + '</td><td><small>' + esc((c.ratesApplied||[]).map(x => x.rateLabel + ' (' + x.count + ')').join(' | ')) + '</small></td></tr>').join('')
      + '</table>' : '';
  const byRateHtml = (f.byRate||[]).length > 1
    ? '<h2>Resumo por taxa aplicada no mês</h2><p><small>A taxa mudou neste mês: cada linha é uma taxa da época, com os pedidos dela. Pedido antigo não é recalculado com taxa nova.</small></p><table><tr><th>Tipo</th><th>Taxa aplicada</th><th>% efetiva da casa</th><th>Pedidos</th><th>Valor dos pedidos</th><th>Valor do profissional</th><th>Comissão da casa</th></tr>'
      + f.byRate.map(c => '<tr><td>' + esc(c.categoryLabel) + '</td><td>' + esc(c.rateLabel) + '<br><small>' + dt(c.firstAt) + ' a ' + dt(c.lastAt) + '</small></td><td style="text-align:right">' + pctTxt(c.effectivePct!=null?c.effectivePct:c.housePctApplied) + '</td><td style="text-align:right">' + c.count + '</td><td style="text-align:right">' + BRL(c.gross) + '</td><td style="text-align:right">' + BRL(c.repasse) + '</td><td style="text-align:right">' + BRL(c.commission) + '</td></tr>').join('')
      + '</table>'
    : '';
  const w = window.open('', '_blank');
  if (!w) { A.err = 'O navegador bloqueou a janela de impressão. Baixe o CSV ou libere pop-ups para imprimir.'; render(); return; }
  w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório fiscal CuidaGo ' + esc(f.month) + '</title>'
    + '<style>body{font-family:Arial,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;width:100%;font-size:12px}td,th{border:1px solid #ccc;padding:5px;text-align:left}.kv{display:flex;justify-content:space-between;border-bottom:1px solid #eee;padding:5px 0}small{color:#555}</style></head><body>'
    + '<h1>Relatório fiscal CuidaGo/Prepara Téc — ' + esc(f.month) + '</h1>'
    + '<p>Bruto que passou pelo Asaas <b>não é faturamento da casa</b>: a maior parte é repasse de terceiro. Receita da casa = comissão.</p>'
    + '<div class="kv"><span>Valor bruto que passou pelo Asaas</span><b>' + BRL(t.gross) + '</b></div>'
    + '<div class="kv"><span>Repasse a profissionais/locadores/lojistas</span><b>' + BRL(t.repasse) + '</b></div>'
    + '<div class="kv"><span>Comissão bruta da casa</span><b>' + BRL(t.commissionGross) + '</b></div>'
    + '<div class="kv"><span>Taxas Asaas registradas (' + t.feesUnknownCount + ' pedido(s) sem taxa registrada)</span><b>' + BRL(t.feesKnown) + '</b></div>'
    + '<div class="kv"><span>Comissão após taxas registradas</span><b>' + BRL(t.commissionNetAfterKnownFees) + '</b></div>'
    + '<div class="kv"><span>Estornos/créditos do mês</span><b>' + BRL(t.refundTotal) + '</b></div>'
    + yearHtml + byCatHtml + byRateHtml
    + '<h2>Detalhe por pedido pago</h2><table><tr><th>Pagamento</th><th>Tipo</th><th>Cliente</th><th>Recebedor</th><th>Valor do pedido</th><th>Valor do profissional</th><th>Comissão da casa</th><th>% efetiva da casa neste pedido</th><th>Taxa Asaas</th></tr>'
    + (rowsHtml || '<tr><td colspan="9">Nenhum pedido pago neste mês.</td></tr>') + '</table>'
    + '<h2>Observações</h2>' + (f.notes||[]).map(n => '<p><small>' + esc(n) + '</small></p>').join('')
    + '<script>window.onload=function(){window.print()}<\/script></body></html>');
  w.document.close();
};
function fiscalReportHtml(){
  const f = A.manager.fiscal;
  const monthLabel = m => { const p = String(m||'').split('-'); const names = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    return p.length === 2 ? (names[Number(p[1])-1] || p[1]) + '/' + p[0] : m; };
  const pctTxt = v => v==null ? 'ver taxa aplicada' : String(Math.round(v*100)/100).replace('.',',') + '%';
  if (!f) return `<div class="card" style="border:2px solid #7c3aed"><h3 style="margin-top:0">🧾 Relatório fiscal (contador / MEI / imposto)</h3><p class="small muted">Carregando o relatório do mês…</p></div>`;
  const t = f.totals;
  return `<div class="card" style="border:2px solid #7c3aed">
  <h3 style="margin-top:0">🧾 Relatório fiscal (contador / MEI / imposto)</h3>
  <p class="small">O dinheiro que passa pelo seu Asaas <b>não é todo seu</b>: a maior parte é <b>repasse</b> de quem trabalhou/alugou/vendeu. Sua receita é só a <b>comissão</b>. Este relatório separa isso mês a mês para o contador não tratar o bruto como faturamento.</p>
  <label>Mês do relatório</label>
  <select onchange="A.fiscalMonthChange(this.value)">${(f.months||[f.month]).map(m => `<option value="${esc(m)}" ${m===f.month?'selected':''}>${esc(monthLabel(m))}</option>`).join('')}</select>
  <div class="kv"><span>💵 Bruto que passou pelo Asaas (${t.count} pedido(s) pagos) — <b>não é seu faturamento</b></span><b>${BRL(t.gross)}</b></div>
  <div class="kv"><span>↪️ Repasse a profissionais/locadores/lojistas (dinheiro de terceiro)</span><b>${BRL(t.repasse)}</b></div>
  <div class="kv"><span><b>✅ Sua comissão bruta (sua receita antes das taxas)</b></span><b>${BRL(t.commissionGross)}</b></div>
  <div class="kv"><span>🏦 Taxas Asaas registradas${t.feesUnknownCount ? ' · ⚠️ ' + t.feesUnknownCount + ' pedido(s) sem taxa registrada (conferir no Asaas)' : ''}</span><b>${BRL(t.feesKnown)}</b></div>
  <div class="kv"><span><b>Sua comissão após taxas registradas</b>${t.feesUnknownCount ? ' (pode baixar com as taxas não registradas)' : ''}</span><b>${BRL(t.commissionNetAfterKnownFees)}</b></div>
  <div class="kv"><span>↩️ Estornos/créditos registrados no mês (${t.refundCount})</span><b>${BRL(t.refundTotal)}</b></div>
  ${Math.abs(t.unclassified) >= 0.01 ? `<div class="kv"><span>❔ Diferença não classificada (bruto − repasse − comissão)</span><b>${BRL(t.unclassified)}</b></div>` : ''}
  ${f.yearMeter ? (() => { const ym = f.yearMeter;
    const pctBar = Math.max(0, Math.min(100, ym.pctOfCeiling || 0));
    const color = ym.level === 'estourou' || ym.level === 'perigo' ? '#c0392b' : ym.level === 'atencao' ? '#e67e22' : '#1a7f37';
    const alert = ym.level === 'estourou' ? '🚨 Passou do teto configurado — fale com o contador já.'
      : ym.level === 'perigo' ? '🚨 Perigo: passou de 90% do teto (só comissão do CuidaGo).'
      : ym.level === 'atencao' ? '⚠️ Atenção: passou de 70% do teto (só comissão do CuidaGo).'
      : '✅ Dentro do teto configurado (só comissão do CuidaGo).';
    return `<div style="border:2px solid ${color};border-radius:12px;padding:10px;margin:10px 0">
    <h4 style="margin:0 0 6px">📏 Medidor do ano ${esc(ym.year)} / teto MEI</h4>
    <p class="small" style="margin:0 0 8px">O teto conta <b>só sua comissão/receita</b> — o bruto que passou pelo app <b>não é seu faturamento e não soma no teto</b>, senão estoura o MEI fácil. Receita fora do CuidaGo (cursos/Hotmart) entra à parte: contador confirma ocupação e teto proporcional.</p>
    <div style="background:#e5e7eb;border-radius:999px;height:16px;overflow:hidden"><div style="background:${color};height:16px;width:${pctBar}%"></div></div>
    <div class="kv"><span><b>Sua comissão acumulada no ano (base que você declara)</b></span><b>${BRL(ym.commissionAccumulated)} · ${pctTxt(ym.pctOfCeiling)} do teto</b></div>
    <div class="kv"><span>Teto MEI anual configurado</span><b>${BRL(ym.ceiling)} · falta ${BRL(ym.remaining)}</b></div>
    <div class="kv"><span>Bruto que passou pelo app no ano — <b>não soma no teto</b></span><b>${BRL(ym.grossAccumulated)}</b></div>
    <div class="kv"><span>Repasse de terceiro no ano</span><b>${BRL(ym.repasseAccumulated)}</b></div>
    <p class="small" style="margin:6px 0"><b>${alert}</b></p>
    <div class="row"><div><label>Teto MEI anual (R$) — editável</label><input id="fiscal-mei-ceiling" type="number" min="1000" step="0.01" value="${ym.ceiling}"></div>
    <div style="display:flex;align-items:flex-end"><button class="btn btn-blue" style="width:auto" onclick="A.saveMeiCeiling()">Salvar teto</button></div></div>
    </div>`; })() : ''}
  ${(f.byCategory||[]).length ? `<h4 style="margin:12px 0 4px">Por tipo de serviço</h4>` + f.byCategory.map(c =>
    `<div class="kv"><span>${esc(c.label)} · ${c.count} pago(s)<br><span class="small muted">taxa(s) do mês: ${esc((c.ratesApplied||[]).map(x => x.rateLabel + ' (' + x.count + ')').join(' | ') || '—')}</span></span><span>valor dos pedidos <b>${BRL(c.gross)}</b> · profissional <b>${BRL(c.repasse)}</b> · sua comissão <b>${BRL(c.commission)}</b> (${pctTxt(c.effectivePct)} efetiva)</span></div>`).join('') : '<p class="small muted">Nenhum pedido pago neste mês — relatório zerado, sem número inventado.</p>'}
  ${(f.byRate||[]).length > 1 ? `<h4 style="margin:12px 0 4px">Resumo por taxa aplicada no mês</h4><p class="small muted">A taxa mudou neste mês: cada linha é a taxa da época, com os pedidos dela. Pedido antigo não é recalculado com a taxa nova.</p>` + f.byRate.map(c =>
    `<div class="kv"><span>${esc(c.categoryLabel)} · <b>${esc(c.rateLabel)}</b> · ${c.count} pedido(s)<br><span class="small muted">${dt(c.firstAt)} a ${dt(c.lastAt)}</span></span><span>pedidos <b>${BRL(c.gross)}</b> · profissional <b>${BRL(c.repasse)}</b> · sua comissão <b>${BRL(c.commission)}</b> (${pctTxt(c.effectivePct!=null?c.effectivePct:c.housePctApplied)} efetiva)</span></div>`).join('') : ''}
  ${(f.byReceiver||[]).length ? `<h4 style="margin:12px 0 4px">Por recebedor</h4>` + f.byReceiver.slice(0,30).map(c =>
    `<div class="kv"><span>${esc(c.name)}${c.label ? ' · ' + esc(c.label) : ''} · ${c.count} pedido(s)</span><span>repasse <b>${BRL(c.repasse)}</b> · sua comissão <b>${BRL(c.commission)}</b></span></div>`).join('') : ''}
  ${(f.rows||[]).length ? `<h4 style="margin:12px 0 4px">Detalhe por pedido pago</h4>` + f.rows.slice(0,100).map(r =>
    `<div class="card" style="margin:6px 0"><div class="kv"><span>${esc(r.categoryLabel)} · ${esc(r.whatLabel||'')}<br><span class="small muted">${dt(r.at)} · ${esc(r.clientName||'cliente')}${r.professionalName ? ' → ' + esc(r.professionalName) : ''}${r.method ? ' · ' + esc(r.method) : ''}${r.chargeId ? ' · cobrança ' + esc(r.chargeId) : ''}</span></span><b>${BRL(r.total)}</b></div>
    <div class="small muted">Valor do pedido: <b>${BRL(r.total)}</b> · Valor do profissional: <b>${BRL(r.professionalPart)}</b> · <b>Sua comissão: ${BRL(r.housePart)} (${pctTxt(r.housePctApplied)} efetiva neste pedido)</b><br>Taxa aplicada: ${esc(r.rateLabel||'—')} · Taxa Asaas: ${r.fee==null ? 'não registrado' : BRL(r.fee)}</div></div>`).join('') : ''}
  ${(f.refunds||[]).length ? `<h4 style="margin:12px 0 4px">Estornos e créditos do mês</h4>` + f.refunds.map(r =>
    `<div class="kv"><span>${esc(r.categoryLabel||'')} · ${esc(r.kind)} · ${dt(r.at)} · ${esc(r.clientName||'')}</span><b>- ${BRL(r.amount)}</b></div>`).join('') : ''}
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
    <button class="btn btn-blue" style="width:auto" onclick="A.downloadFiscalCsv()">⬇️ Baixar CSV para o contador</button>
    <button class="btn btn-ghost" style="width:auto" onclick="A.printFiscal()">🖨️ Imprimir / salvar PDF</button>
  </div>
  <p class="small muted">${(f.notes||[]).map(n => esc(n)).join('<br>')}</p>
  </div>`;
}
A.toggleStatementDetail = function(){ A.statementDetailOpen = !A.statementDetailOpen; render();
  if (A.statementDetailOpen) { const el = document.getElementById('st-detail'); if (el) el.scrollIntoView({behavior:'smooth',block:'start'}); } };
A.toggleStatementItem = function(id){ A.statementOpenItem = A.statementOpenItem === id ? null : id; render(); };
A.statementFilter = function(kind, value){
  A.statementPeriod = A.statementPeriod || '30d';
  A.statementCategory = A.statementCategory || 'todos';
  if (kind==='period') A.statementPeriod = value; else A.statementCategory = value;
  render();
};
function viewManagerStatement(){
  const st = A.manager.statement;
  if (!st) return `<h1>💰 Extrato</h1>${banner()}<div class="empty">Carregando o extrato…</div>`;
  const period = A.statementPeriod || '30d';
  const category = A.statementCategory || 'todos';
  const dayMs = 86400000;
  const since = period==='hoje' ? Math.floor((Date.now()-3*3600000)/dayMs)*dayMs+3*3600000
    : period==='7d' ? Date.now()-7*dayMs : period==='30d' ? Date.now()-30*dayMs : 0;
  const rows = (st.rows||[]).filter(r => r.at >= since && (category==='todos' || r.category===category));
  const sum = fn => rows.reduce((a,r)=>a+(Number(fn(r))||0),0);
  const bal = st.balance || {};
  const asaas = st.asaas || {};
  const payouts = st.payouts || [];
  const payoutsDone = payouts.filter(p=>p.done);
  const payoutsPending = payouts.filter(p=>!p.done);
  const toReceive = bal.toReceive!=null ? bal.toReceive : (bal.available||0)+(bal.openHousePart||0);
  const chip = (kind, value, label, cur) => `<button type="button" class="btn ${cur===value?'btn-blue':'btn-ghost'} btn-sm" style="width:auto" onclick="A.statementFilter('${kind}','${value}')">${label}</button>`;
  const detail = st.toReceiveDetail || [];
  const sitBadge = d => d.situation==='liberado' ? '✅ Liberado para sacar'
    : d.situation==='a_liberar' ? '⏳ A liberar' : '💸 Saque já feito';
  const itemDetail = d => `<div class="small" style="margin-top:6px">
    <div class="kv"><span>O que foi comprado</span><b style="text-align:right">${esc(d.whatLabel||d.categoryLabel||'Serviço')}</b></div>
    ${d.storeName?`<div class="kv"><span>Loja</span><b>${esc(d.storeName)}</b></div>`:''}
    ${d.clientName?`<div class="kv"><span>Cliente</span><b>${esc(d.clientName)}</b></div>`:''}
    ${d.professionalName?`<div class="kv"><span>${esc(d.professionalLabel||'Profissional/loja')}</span><b>${esc(d.professionalName)}</b></div>`:''}
    ${d.serviceDate?`<div class="kv"><span>Dia do serviço</span><b>${esc(String(d.serviceDate).split('-').reverse().join('/'))}</b></div>`:''}
    <div class="kv"><span>Cliente pagou em</span><b>${dt(d.paidAt||d.at)}${d.method?' · '+esc(d.method):''}</b></div>
    ${d.total!=null?`<div class="kv"><span>Valor total pago pelo cliente</span><b>${BRL(d.total)}</b></div>`:''}
    ${d.professionalPart!=null?`<div class="kv"><span>Parte do profissional/loja</span><b>${BRL(d.professionalPart)}</b></div>`:''}
    <div class="kv"><span><b>Sua parte neste item</b></span><b>${d.amount<0?'- ':''}${BRL(Math.abs(d.amount))}</b></div>
    <div class="kv"><span>Situação</span><b>${sitBadge(d)}</b></div>
    <p class="muted" style="margin:4px 0 0">${esc(d.reason||'')}</p></div>`;
  const detailCard = d => `<div class="card" style="cursor:pointer" onclick="A.toggleStatementItem('${esc(d.id)}')">
    <div class="kv"><span>${esc(d.categoryLabel||'')} · ${esc(d.whatLabel||'')}<br>
    <span class="small muted">${d.clientName?esc(d.clientName):''}${d.professionalName?' → '+esc(d.professionalName):''} · ${dt(d.paidAt||d.at)} · ${sitBadge(d)} · toque para detalhar</span></span>
    <b>${d.amount<0?'- ':''}${BRL(Math.abs(d.amount))}</b></div>
    ${A.statementOpenItem===d.id ? itemDetail(d) : ''}</div>`;
  const detailGroup = (title, list, note) => list.length ? `<h3 style="margin:10px 0 4px">${title} — ${BRL(list.reduce((a,d)=>a+d.amount,0))}</h3>
    <p class="small muted">${note}</p>${list.map(detailCard).join('')}` : '';
  const payoutCard = p => `<div class="card"><div class="kv"><span>${esc(p.serviceLabel||'Serviço')} · ${dt(p.at)}<br><span class="small muted">Para: <b>${esc(p.userName||'profissional/loja')}</b> · ${esc(p.kindLabel||'repasse')}${p.method?' · '+esc(p.method):''}</span></span><b>${p.done?'✅':'⏳'} ${BRL(p.amount)}</b></div></div>`;
  let h = `<h1>💰 Extrato — seu dinheiro, explicado</h1>${banner()}
  <div class="card" style="border:2px solid #1a7f37">
  <div class="kv" style="cursor:pointer" onclick="A.toggleStatementDetail()"><span style="font-size:18px"><b>Você tem para receber</b><br><span class="small muted">👆 Toque aqui para ver de onde veio cada real, detalhe por detalhe</span></span><b style="font-size:22px">${BRL(toReceive)}</b></div>
  <p class="small muted">É a <b>sua parte</b> de tudo que os clientes já pagaram: <b>${BRL(bal.available||0)} já liberado</b> para sacar + <b>${BRL(bal.housePendingRelease!=null?bal.housePendingRelease:(bal.openHousePart||0))} a liberar</b> (pedidos pagos ainda em andamento — libera quando o serviço termina).</p>
  ${A.statementDetailOpen ? `<div id="st-detail"><h3 style="margin:10px 0 0">🔍 De onde veio os ${BRL(toReceive)} — detalhe por detalhe</h3>
  <p class="small muted">Cada linha é um produto ou serviço que um cliente pagou, com a sua parte. Toque numa linha para abrir o detalhe completo.</p>
  ${detail.length ? detailGroup('✅ Já liberado para sacar', detail.filter(d=>d.situation==='liberado'), 'Serviços já concluídos: esta parte já pode sacar.')
    + detailGroup('⏳ A liberar', detail.filter(d=>d.situation==='a_liberar'), 'Cliente já pagou, serviço ainda não terminou: libera quando terminar.')
    + detailGroup('💸 Saques que você já fez (descontados)', detail.filter(d=>d.situation==='saque'), 'Dinheiro que você já tirou: sai da conta para não contar duas vezes.')
    + `<div class="kv" style="margin-top:8px"><span><b>Soma de todos os detalhes acima</b></span><b>${BRL(st.detailTotal!=null?st.detailTotal:detail.reduce((a,d)=>a+d.amount,0))}</b></div>
       <p class="small muted">${Math.abs((st.detailTotal!=null?st.detailTotal:detail.reduce((a,d)=>a+d.amount,0)) - toReceive) < 0.01
         ? '✅ Confere: a soma dos detalhes é exatamente o valor de “Você tem para receber”.'
         : '⚠️ A soma dos detalhes não bateu com o total — avise a Muse para conferir taxa/estorno registrado.'}</p>`
    : '<div class="empty">Nenhum recebimento ainda. Quando um cliente pagar, o detalhe aparece aqui.</div>'}
  </div>` : ''}
  <div class="kv"><span>✅ Já repassado aos profissionais/lojas</span><b>${BRL(bal.payoutDoneTotal||0)}</b></div>
  <div class="kv"><span>⏳ Falta repassar aos profissionais/lojas</span><b>${BRL(bal.pendingPayoutTotal||0)}</b></div>
  <div class="kv"><span>🏦 Saldo no Asaas agora</span><b>${asaas.balance!=null?BRL(asaas.balance):'—'}</b></div>
  <p class="small muted">${asaas.balance!=null?'Consultado direto no Asaas: é o dinheiro que está lá dentro agora, esperando você sacar para o seu banco.':asaas.configured?'Não consegui consultar o saldo no Asaas agora'+(asaas.error?': '+esc(asaas.error):'')+'. Confira direto no Asaas — aqui nunca inventamos saldo.':'Asaas ainda não conectado no servidor.'}</p></div>
  <div class="card"><h3 style="margin-top:0">💡 Como funciona o dinheiro</h3>
  <p class="small">O cliente <b>paga antes</b> (Pix ou cartão) e o dinheiro cai na sua conta do <b>Asaas</b>. Depois ele é dividido: a maior parte é de quem trabalhou, e a sua parte fica para você sacar.</p>
  <p class="small"><b>Exemplo de um plantão:</b> cliente pagou <b>R$ 215,00</b> → a cuidadora recebe <b>${BRL(215*((A.settings&&A.settings.caregiverPct)||75)/100)}</b> (${(A.settings&&A.settings.caregiverPct)||75}%) → <b>sua parte é ${BRL(215*(100-((A.settings&&A.settings.caregiverPct)||75))/100)}</b> (${100-((A.settings&&A.settings.caregiverPct)||75)}%) → você saca essa parte pela sua chave Pix, aqui nesta tela.</p>
  <p class="small"><b>O que cada número quer dizer:</b><br>
  • <b>Você tem para receber</b> — sua parte de tudo que já foi pago (liberado + a liberar).<br>
  • <b>Disponível para saque</b> — sua parte já liberada; pode sacar agora.<br>
  • <b>A liberar</b> — sua parte de pedidos pagos ainda em andamento; libera quando o serviço termina.<br>
  • <b>Saldo no Asaas</b> — quanto tem lá dentro neste momento; é esse que saca para o seu banco.<br>
  • <b>Repasse feito</b> — parte do profissional/loja já enviada para ele.<br>
  • <b>Falta repassar</b> — parte do profissional/loja ainda não enviada (ex.: cartão aguardando liberação).<br>
  • <b>Recebimentos</b> — cada pagamento de cliente, um por um, com a divisão.<br>
  • <b>Estorno</b> — dinheiro devolvido ao cliente (cancelamento ou crédito no app).</p>
  <p class="small muted">Divisão: cuidador ${(A.settings&&A.settings.caregiverPct)||75}% / sua comissão ${100-((A.settings&&A.settings.caregiverPct)||75)}%; faxina ${(A.settings&&A.settings.cleaningPct!=null?A.settings.cleaningPct:78)}% faxineiro(a) / sua comissão ${100-(A.settings&&A.settings.cleaningPct!=null?A.settings.cleaningPct:78)}%; moto e carro 80% / 20%; lojas taxa embutida no preço (a loja recebe o valor dela inteiro).</p></div>
  ${fiscalReportHtml()}
  <div class="card"><h3 style="margin-top:0">💸 Sacar a sua parte</h3>
  <div class="kv"><span>Disponível para saque agora (sua parte liberada)</span><b>${BRL(bal.available||0)}</b></div>
  <label>Valor do saque (R$)</label><input id="st-wd-amount" type="number" min="1" step="0.01" placeholder="Ex.: 200,00">
  <label>Sua chave Pix</label><input id="st-wd-pix" placeholder="Sua chave Pix">
  <button class="btn btn-green" onclick="A.statementWithdraw()">💸 Sacar via Pix pelo Asaas</button>
  <a class="btn btn-blue" style="display:block;text-align:center;text-decoration:none" href="https://www.asaas.com/login" target="_blank" rel="noopener">🏦 Abrir minha conta no Asaas</a>
  <p class="small muted">O saque sai do saldo do Asaas para a sua chave Pix. Pix costuma cair em minutos, mas depende da conta Asaas aprovada e do saldo liberado — cartão pode levar até 2 dias úteis com antecipação, ou até 32 dias sem antecipar. Taxa do Asaas, se houver, aparece na confirmação do Asaas.</p></div>
  <div class="card"><h3 style="margin-top:0">Resumo do período</h3>
  <div>${chip('period','hoje','Hoje',period)} ${chip('period','7d','7 dias',period)} ${chip('period','30d','30 dias',period)} ${chip('period','tudo','Tudo',period)}</div>
  <div style="margin-top:6px">${chip('category','todos','Todos',category)} ${chip('category','cuidador','🧑‍⚕️ Cuidador',category)} ${chip('category','faxina','🧹 Faxina',category)} ${chip('category','transporte','🛵🚗 Moto/carro',category)} ${chip('category','lojas','💊 Lojas',category)} ${chip('category','lojinha','🛒 Lojinha',category)}</div>
  <div class="kv"><span>Clientes pagaram (${rows.length} recebimento(s))</span><b>${BRL(sum(r=>r.total))}</b></div>
  <div class="kv"><span>Parte dos profissionais/lojas</span><b>${BRL(sum(r=>r.professionalPart))}</b></div>
  <div class="kv"><span><b>Sua parte (Prepara Téc/CuidaGo)</b></span><b>${BRL(sum(r=>r.housePart))}</b></div>
  ${(st.byCategory||[]).map(c=>`<div class="kv"><span>${esc(c.label)} · ${c.count} pedido(s) pagos</span><span>entrou <b>${BRL(c.gross)}</b> · sua parte <b>${BRL(c.housePart)}</b></span></div>`).join('')}
  <p class="small muted">Taxas de antecipação de cartão registradas: ${BRL((st.totals||{}).anticipationFeeTotal||0)}.</p></div>
  <h2>✅ Repasses feitos aos profissionais/lojas</h2>
  <p class="small muted">Dinheiro já enviado para quem trabalhou ou vendeu. Total repassado: <b>${BRL(bal.payoutDoneTotal||0)}</b>.</p>
  ${payoutsDone.length ? payoutsDone.slice(0,50).map(payoutCard).join('')
    : '<div class="empty">Nenhum repasse feito ainda. Quando um serviço terminar e a parte do profissional for enviada, aparece aqui.</div>'}
  <h2>⏳ Falta repassar</h2>
  <p class="small muted">Parte dos profissionais/lojas ainda não enviada. Total que falta: <b>${BRL(bal.pendingPayoutTotal||0)}</b>.</p>
  ${payoutsPending.length ? payoutsPending.slice(0,50).map(payoutCard).join('')
    : '<div class="empty">Nada pendente: todo repasse devido já foi feito. ✅</div>'}
  <h2>Recebimentos — o que os clientes pagaram</h2>
  ${rows.length ? rows.slice(0,100).map(r=>`<div class="card" style="cursor:pointer" onclick="A.toggleStatementItem('row-${esc(r.id)}')"><div class="kv"><span>${esc(r.categoryLabel)} · ${esc(r.whatLabel||'')} · ${dt(r.at)}<br><span class="small muted">${esc(r.clientName||'cliente')}${r.professionalName?' → '+esc(r.professionalName):''}${r.method?' · '+esc(r.method):''} · toque para detalhar</span></span><b>+ ${BRL(r.total)}</b></div>
  <div class="small muted">Profissional/loja: ${BRL(r.professionalPart)} · <b>Sua parte: ${BRL(r.housePart)}</b></div>
  ${A.statementOpenItem==='row-'+r.id ? itemDetail({whatLabel:r.whatLabel, storeName:r.storeName, clientName:r.clientName,
    professionalName:r.professionalName, professionalLabel:r.professionalLabel, serviceDate:r.serviceDate,
    paidAt:r.at, method:r.method, total:r.total, professionalPart:r.professionalPart, amount:r.housePart,
    situation:['completed','delivered'].includes(r.status)?'liberado':'a_liberar',
    reason:['completed','delivered'].includes(r.status)?'Serviço concluído — sua parte liberada para sacar.':'Cliente já pagou e o serviço ainda não terminou — libera quando terminar.'}) : ''}</div>`).join('')
    : '<div class="empty">Nenhum recebimento neste período. Quando um cliente pagar, aparece aqui na hora.</div>'}`;
  if ((st.refunds||[]).length) h += `<h2>Estornos e créditos devolvidos</h2><p class="small muted">Dinheiro que voltou para o cliente (cancelamento ou crédito no app). Total: <b>${BRL((st.totals||{}).refundTotal||0)}</b>.</p>` +
    st.refunds.slice(0,30).map(r=>`<div class="card"><div class="kv"><span>${esc(r.kind)} · ${dt(r.at)}<br><span class="small muted">${esc(r.clientName||'')}</span></span><b>- ${BRL(r.amount)}</b></div></div>`).join('');
  if ((st.withdrawals||[]).length) h += `<h2>Saques que você já fez</h2>` +
    st.withdrawals.slice(0,30).map(w=>`<div class="card"><div class="kv"><span>Saque Pix · ${dt(w.at)} · ${esc(w.status||'')}</span><b>- ${BRL(w.amount)}</b></div></div>`).join('');
  return h;
}
A.statementWithdraw = async function(){
  const amount = Number(($('#st-wd-amount')||{}).value || 0);
  const pixKey = (($('#st-wd-pix')||{}).value || '').trim();
  if (!amount || amount<=0) { A.err='Informe o valor do saque.'; render(); return; }
  if (!pixKey) { A.err='Informe a sua chave Pix.'; render(); return; }
  if (!confirm('Sacar '+BRL(amount)+' do Asaas para a chave Pix '+pixKey+'?')) return;
  if (A.statementWithdrawBusy) return; A.statementWithdrawBusy = true;
  try { const r = await api('POST','/manager/withdraw',{amount, pixKey});
    A.msg = (r && r.note) || 'Saque Pix enviado.';
    await A.refreshStatement(); }
  catch(e){ A.err=e.message; render(); }
  finally { A.statementWithdrawBusy = false; }
};
function viewManagerFinances(){
  const fin = A.manager.finances || {available:0, entries:[]};
  let h = `<h1>Finanças — Prepara Téc</h1>${banner()}${moneyNote()}
  <div class="card"><div class="kv"><span>Disponível para saque</span><b>${BRL(fin.available)}</b></div>
  <label>Valor do saque (R$)</label><input id="mg-wd-amount" type="number" min="1" step="0.01" placeholder="Ex.: 200,00">
  <label>Chave Pix</label><input id="mg-wd-pix" placeholder="Sua chave Pix">
  <button class="btn btn-green" onclick="A.managerWithdraw()">Sacar via Pix</button></div>
  <h2>Extrato</h2>
  ${(fin.entries||[]).slice(0,20).map(e=>`<div class="card"><div class="kv"><span>${esc(e.type==='withdraw'?'Saque':'Recebimento')} · ${dt(e.createdAt)}</span><b>${e.type==='withdraw'?'-':'+'} ${BRL(e.amount)}</b></div><div class="small muted">${esc(e.status||'')} ${e.orderId?'· Pedido '+esc(e.orderId):''}</div></div>`).join('') || '<div class="empty">Sem movimentações.</div>'}`;
  h += managerExtrasHtml();
  return h;
}
A.managerWithdraw = async function(){
  const amount = Number(($('#mg-wd-amount')||{}).value || 0);
  const pixKey = (($('#mg-wd-pix')||{}).value || '').trim();
  if (!amount || amount<=0) { A.err='Informe o valor.'; render(); return; }
  if (!pixKey) { A.err='Informe a chave Pix.'; render(); return; }
  if (A.managerWithdrawBusy) return; A.managerWithdrawBusy = true;
  try { const r = await api('POST','/manager/withdraw',{amount, pixKey}); A.manager.finances = await api('GET','/manager/finances'); A.msg = (r && r.note) || 'Saque Pix enviado.'; render(); }
  catch(e){ A.err=e.message; render(); }
  finally { A.managerWithdrawBusy = false; }
};
function viewManagerAds(){
  const cfg = A.managerAdsConfig || { schoolEnabled:true, schoolTitle:'Cursos Prepara Téc', schoolDescription:'' };
  const ads = (A.manager.ads && A.manager.ads.length ? A.manager.ads : A.ads) || [];
  let h = `<h1>Anúncios em rodízio</h1>${banner()}
  <div class="card"><h3 style="margin-top:0">🛒 Só produtos próprios + escola opcional</h3>
  <p class="small muted">Na Início da família e do cuidador, os anúncios rodam automaticamente a cada poucos segundos. Entram somente <b>produtos próprios da lojinha</b> ativos, com estoque e anúncio ligado — principalmente promoções/destaques. Clicando, abre direto o produto na lojinha. <b>Farmácia, supermercado ou empresa de terceiros não entra.</b></p>
  <form onsubmit="return A.saveAds(event)">
    <label style="display:block;margin:8px 0"><input type="checkbox" name="schoolEnabled" ${cfg.schoolEnabled!==false?'checked':''} style="width:auto;margin-right:8px">Mostrar também o anúncio da escola (opcional)</label>
    <label>Título do anúncio da escola</label><input name="schoolTitle" value="${esc(cfg.schoolTitle||'Cursos Prepara Téc')}">
    <label>Descrição</label><textarea name="schoolDescription">${esc(cfg.schoolDescription||'')}</textarea>
    <button class="btn btn-blue" type="submit">Salvar anúncio da escola</button>
  </form></div><h2>Rodízio atual</h2>`;
  h += ads.length ? ads.map(ad=>`<div class="card"><b>${esc(ad.icon||'🛒')} ${esc(ad.name)}</b>
    <p class="small muted">${esc(ad.description||'')}</p>
    ${ad.type==='shop_product'?`<p><b>${BRL(ad.price)}</b>${ad.compareAtPrice?' <s>'+BRL(ad.compareAtPrice)+'</s>':''} · estoque ${ad.stockAvailable}</p>`:'<p class="small">Anúncio opcional da escola — clique abre WhatsApp com mensagem pronta.</p>'}
    </div>`).join('') : '<div class="empty">Nenhum produto próprio disponível para anunciar agora. Confira estoque e “anunciar no rodízio” em Finanças → Lojinha.</div>';
  return h;
}
A.saveAds = async function(ev){
  ev.preventDefault(); const f = new FormData(ev.target);
  try {
    const r = await api('PUT','/manager/ads',{ schoolEnabled:!!f.get('schoolEnabled'), schoolTitle:f.get('schoolTitle')||'', schoolDescription:f.get('schoolDescription')||'' });
    A.manager.ads = r.ads || []; A.ads = r.ads || []; A.managerAdsConfig = r.config || {};
    A.msg='Anúncios salvos: produtos próprios em rodízio' + (r.config && r.config.schoolEnabled ? ' + escola.' : ', sem escola.'); render();
  } catch(e){ A.err=e.message; render(); }
  return false;
};
function messagePersonLabel(p){
  if (!p) return '';
  return (p.pharmacyName ? p.pharmacyName+' · ' : '') + (p.name || 'Sem nome');
}
function messagePersonMeta(p){
  return [p.roleLabel, p.phone, p.email, p.city, p.online?'online':''].filter(Boolean).join(' · ');
}
function normalizeMessageSearch(v){
  return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
}
A.setMessageTarget=function(v){ A.messageTarget=v; A.err=''; render(); };
A.setMessagePersonSearch=function(v){
  A.messagePersonSearch=v; render();
  const el=document.getElementById('message-person-search');
  if(el){ el.focus(); el.setSelectionRange(el.value.length,el.value.length); }
};
A.selectMessagePerson=function(id){
  A.messagePersonId=id; const p=(A.manager.messagePeople||[]).find(x=>x.id===id); A.messagePersonName=p?p.name:''; A.err=''; render();
  const el=document.getElementById('message-title'); if(el) el.focus();
};
A.clearMessagePerson=function(){ A.messagePersonId=''; A.messagePersonName=''; A.messagePersonSearch=''; render(); const el=document.getElementById('message-person-search'); if(el) el.focus(); };

/* ---------- Radar da Gestora: só famílias precisando de cuidador ---------- */
A.refreshManagerLeads = async function(){
  try { const v=await api('GET','/manager/leads'); A.manager.leads=v.leads||[]; A.manager.leadCounts=v.counts||{};
    if(A.tab==='radar' && !isEditing()) render();
  } catch(e){ if(A.tab==='radar'){A.err=e.message;render();} }
};
A.setLeadFilter=function(kind,v){ if(kind==='search')A.leadSearch=v; else if(kind==='city')A.leadCity=v; else if(kind==='status')A.leadStatus=v; render();
  if(kind==='search'){const el=document.getElementById('lead-search'); if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length);}} };
A.setLeadHunt=function(kind,v){ if(kind==='keyword')A.leadKeyword=v; };
A.toggleRadarOption=function(kind,v){
  const key=kind==='city'?'leadCitiesSel':kind==='need'?'leadNeedsSel':kind==='type'?'leadTypesSel':'leadContactsSel';
  if(v==='all') A[key]=['all'];
  else {
    let sel=(A[key]||['all']).filter(x=>x!=='all');
    sel=sel.includes(v)?sel.filter(x=>x!==v):[...sel,v];
    A[key]=sel.length?sel:['all'];
  }
  A.msg=''; render();
};
A.searchRadar=async function(){
  A.leadSearching=true; A.err=''; render();
  try{
    const r=await api('POST','/manager/leads/search',{cities:A.leadCitiesSel,needs:A.leadNeedsSel,contacts:A.leadContactsSel,types:A.leadTypesSel,keyword:A.leadKeyword||''});
    A.leadResults=r.leads||[]; A.leadSearchSummary=r.summary||'';
    A.msg=A.leadResults.length?`Busca feita dentro do CuidaGo: ${A.leadResults.length} pessoa(s) encontrada(s) no Radar.`:'Busca feita dentro do CuidaGo: ninguém com essas características no Radar ainda.';
  }catch(e){A.err=e.message;A.leadResults=null;}
  A.leadSearching=false; render();
  const el=document.getElementById('radar-results'); if(el)el.scrollIntoView({behavior:'smooth',block:'start'});
};
A.clearRadarSearch=function(){A.leadResults=null;A.leadSearchSummary='';A.leadKeyword='';A.leadCitiesSel=['all'];A.leadNeedsSel=['all'];A.leadContactsSel=['all'];A.leadTypesSel=['all'];A.msg='';render();};
function leadStatusLabel(st){ return ({aguardando_aprovacao:'⏳ aguardando sua aprovação',confirmar:'❓ confirmar se é família',aprovado:'✅ aprovado para enviar',enviado:'📨 enviado',respondeu:'💬 respondeu',nao_chamar:'🚫 não chamar',sem_interesse:'sem interesse'})[st]||st; }
function leadMessage(l){
  if(l.message) return l.message;
  const first=String(l.name||'').split('(')[0].trim().split(/\s+/)[0]||'';
  if(l.service==='faxina') return `Olá${first?', '+first:''}! Você ainda está precisando de faxina em casa?\n\nSou o Bruno, da Prepara Téc. Lançamos o CuidaGo, agora também com faxina em casa pelo aplicativo: casa pequena ${BRL(cleaningPrices().small)}, média ${BRL(cleaningPrices().medium)} e grande ${BRL(cleaningPrices().large)}. Você escolhe o tamanho, vê o preço antes, paga por Pix ou cartão e acompanha pelo aplicativo.\n\nBaixe aqui:\nhttps://cuidagoapp.com.br/baixar\n\nMe diga sua cidade, bairro e o dia que precisa que eu te ajudo.`;
  return `Olá${first?', '+first:''}! Você ainda está precisando de cuidador para seu familiar?\n\nSou da Prepara Téc e lançamos o CuidaGo, o delivery de cuidadores de idosos: plantão de 12h ou 24h, em casa ou no hospital, com preço justo e acompanhamento pelo aplicativo.\n\nCom o Natal chegando, vale deixar reservado. Baixe aqui:\nhttps://cuidagoapp.com.br/baixar\n\nMe diga sua cidade e o dia que precisa que eu te ajudo a montar o pedido.`;
}
function leadPhoneDigits(l){ const d=String(l.phone||'').replace(/\D/g,''); return d.length>=10 ? (d.startsWith('55')?d:'55'+d) : ''; }
A.copyLeadMessage=async function(id){
  const l=(A.leadResults||[]).find(x=>x.id===id)||(A.manager.leads||[]).find(x=>x.id===id); if(!l)return;
  if(!['aprovado','enviado','respondeu'].includes(l.status)){A.err='Aprove este lead antes de copiar/enviar a mensagem.';render();return;}
  const text=leadMessage(l); let copied=false;
  try{await navigator.clipboard.writeText(text);copied=true;}catch(e){}
  if(!copied){try{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.focus();ta.select();copied=document.execCommand('copy');ta.remove();}catch(e){}}
  if(copied){A.msg='✅ Mensagem pronta copiada. Agora abra o contato do card e cole a mensagem.';A.err='';}
  else{A.msg='Não consegui copiar sozinho neste aparelho. Abra “Mensagem pronta” no card, segure o texto e copie.';A.err='';}
  render();
};
A.deleteLead=async function(id){
  const l=(A.leadResults||[]).find(x=>x.id===id)||(A.manager.leads||[]).find(x=>x.id===id);
  const name=l?l.name:'este lead';
  if(!confirm('Excluir '+name+' do Radar?\n\nEle sai da lista e não volta. Use quando o WhatsApp não abrir ou você não quiser este contato.'))return;
  try{const r=await api('DELETE','/manager/leads/'+encodeURIComponent(id));
    A.manager.leads=r.leads||(A.manager.leads||[]).filter(x=>x.id!==id);
    if(A.leadResults)A.leadResults=A.leadResults.filter(x=>x.id!==id);
    const all=A.manager.leads||[];A.manager.leadCounts={total:all.length,aguardando:all.filter(x=>['aguardando_aprovacao','confirmar'].includes(x.status)).length,aprovados:all.filter(x=>x.status==='aprovado').length,enviados:all.filter(x=>x.status==='enviado').length};
    A.msg='🗑️ '+name+' foi excluído do Radar.';A.err='';}
  catch(e){A.err=e.message;}
  render();
};
A.updateLeadStatus=async function(id,status){
  try{const r=await api('PATCH','/manager/leads/'+encodeURIComponent(id),{status});A.manager.leads=r.leads||A.manager.leads; if(A.leadResults)A.leadResults=A.leadResults.map(x=>x.id===id?{...x,status}:x);
    const all=A.manager.leads||[];A.manager.leadCounts={total:all.length,aguardando:all.filter(x=>['aguardando_aprovacao','confirmar'].includes(x.status)).length,aprovados:all.filter(x=>x.status==='aprovado').length,enviados:all.filter(x=>x.status==='enviado').length};
    A.msg=status==='aprovado'?'Lead aprovado. Agora você pode copiar a mensagem e abrir o contato.':status==='enviado'?'✅ Marcado como ENVIADO. O card ficou verde para você não mandar de novo para a mesma pessoa.':'Lead atualizado.';A.err='';}
  catch(e){A.err=e.message;} render();
};
A.addFamilyLead=async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  const data={service:f.get('service')||'cuidador',name:f.get('name'),city:f.get('city'),neighborhood:f.get('neighborhood'),phone:f.get('phone'),email:f.get('email'),instagram:f.get('instagram'),threads:f.get('threads'),signal:f.get('signal'),source:f.get('source')||'Busca pública no radar',sourceUrl:f.get('sourceUrl'),priority:f.get('priority')||70,status:'aguardando_aprovacao',notes:f.get('notes')};
  try{const r=await api('POST','/manager/leads',data);A.manager.leads=r.leads||[];A.msg='Pessoa adicionada ao radar, aguardando sua aprovação.';A.err='';}
  catch(e){A.err=e.message;} render(); return false;
};
function viewManagerRadar(){
  const all=A.manager.leads||[]; const counts=A.manager.leadCounts||{};
  const leads=A.leadResults||[];
  const chip=(kind,value,label,selected)=>`<button type="button" class="radar-chip${selected?' sel':''}" aria-pressed="${selected?'true':'false'}" onclick="A.toggleRadarOption('${kind}','${value}')">${selected?'✓ ':''}${label}</button>`;
  const chips=(kind,options,selected)=>`<div class="radar-chips">${options.map(o=>chip(kind,o[0],o[1],(selected||['all']).includes(o[0]))).join('')}</div>`;
  let h=`<h1>◎ Radar de clientes</h1>${banner()}
  <p class="muted small"><b>Pessoas precisando de cuidador de idosos ou de faxina em casa</b> em Belo Horizonte, Contagem, Betim e Nova Lima. Sem curso, sem profissionais oferecendo serviço e sem lojas. Contatos públicos/divulgados; <b>nada é enviado automaticamente</b> — você aprova cada família antes de mandar.</p>
  <div class="monitor-stats">
    <div><b>${counts.total!=null?counts.total:all.length}</b><span>pessoas no radar</span></div>
    <div><b>${counts.aguardando||0}</b><span>aguardando aprovação</span></div>
    <div><b>${counts.aprovados||0}</b><span>aprovadas p/ enviar</span></div>
    <div><b>${counts.enviados||0}</b><span>enviadas</span></div>
  </div>
  <div class="radar-legend-enviado">🟩 Card verde = já enviado. Não mande de novo para a mesma pessoa.</div>
  <div class="card"><h3 style="margin-top:0">🔎 Buscar clientes</h3>
    <p class="small"><b>1.</b> Aperte as opções que você quer — ou deixe em <b>Todas</b>.<br><b>2.</b> Aperte <b>Buscar</b>.<br><b>3.</b> As pessoas aparecem aqui no aplicativo.</p>
    <label>Serviço</label>
    ${chips('type',[['all','Todos os serviços'],['cuidador','💙 Cuidador de idosos'],['faxina','🧹 Faxina em casa']],A.leadTypesSel)}
    <label>Cidade</label>
    ${chips('city',[['all','Todas as cidades'],['Belo Horizonte','Belo Horizonte'],['Contagem','Contagem'],['Betim','Betim'],['Nova Lima','Nova Lima']],A.leadCitiesSel)}
    <label>Características</label>
    ${chips('need',[['all','Todas as características'],['mae','Mãe'],['pai','Pai'],['urgente','Urgente'],['fim_de_semana','Fim de semana'],['hospital','Hospital'],['casa','Em casa'],['noite','À noite'],['faxina','🧹 Faxina']],A.leadNeedsSel)}
    <label>Contato disponível</label>
    ${chips('contact',[['all','Todos os contatos'],['whatsapp','WhatsApp'],['instagram','Instagram'],['threads','Threads']],A.leadContactsSel)}
    <label>Bairro ou palavra (opcional)</label>
    <input value="${esc(A.leadKeyword||'')}" oninput="A.setLeadHunt('keyword',this.value)" placeholder="Ex.: Serrano, Prado, faxina, diarista">
    <button class="btn btn-blue" type="button" style="font-size:19px;padding:16px" ${A.leadSearching?'disabled':''} onclick="A.searchRadar()">${A.leadSearching?'⏳ Buscando…':'🔎 BUSCAR'}</button>
    ${A.leadResults?'<button class="btn btn-ghost" type="button" onclick="A.clearRadarSearch()">Voltar para Todas e limpar resultado</button>':''}
    <details style="margin-top:12px"><summary><b>➕ Adicionar pessoa encontrada</b></summary>
    <form onsubmit="return A.addFamilyLead(event)" style="margin-top:10px">
      <label>Serviço</label><select name="service"><option value="cuidador">💙 Cuidador de idosos</option><option value="faxina">🧹 Faxina em casa</option></select>
      <label>Nome</label><input name="name" required placeholder="Nome da pessoa/família">
      <div class="row"><div><label>Cidade</label><select name="city"><option>Contagem</option><option>Belo Horizonte</option><option>Betim</option><option>Nova Lima</option></select></div>
      <div><label>Bairro</label><input name="neighborhood" placeholder="Bairro"></div></div>
      <label>Telefone/WhatsApp público</label><input name="phone" placeholder="31 9....">
      <label>Instagram público</label><input name="instagram" placeholder="@perfil">
      <label>Threads público</label><input name="threads" placeholder="@perfil">
      <label>E-mail público</label><input name="email" type="email" placeholder="email@...">
      <label>Sinal de que precisa do serviço</label><textarea name="signal" required placeholder="Ex.: precisa de cuidadora para a mãe / procura diarista para faxina"></textarea>
      <label>Fonte</label><input name="source" placeholder="Ex.: comentário público">
      <label>Link do post (Facebook/Instagram/Threads)</label><input name="sourceUrl" placeholder="https://...">
      <label>Observação</label><input name="notes" placeholder="Confirmar cidade/data">
      <button class="btn btn-green" type="submit">Adicionar ao radar</button>
    </form></details>
  </div>
  <div class="card" id="radar-results"><h3 style="margin-top:0">👨‍👩‍👧 ${A.leadResults?`Pessoas encontradas (${leads.length})`:'Pessoas encontradas'}</h3>
    ${A.leadResults?'':'<p class="muted">Escolha as opções acima e aperte <b>BUSCAR</b>. As pessoas vão aparecer aqui.</p>'}
  </div>`;
  h += !A.leadResults ? '' : leads.length ? leads.map(l=>{
    const approved=['aprovado','enviado','respondeu'].includes(l.status);
    const digits=leadPhoneDigits(l);
    const insta=String(l.instagram||'').replace(/^@/,'');
    const threads=String(l.threads||'').replace(/^@/,'');
    const sent=['enviado','respondeu'].includes(l.status);
    const fbPost=/^https:\/\/(www\.|m\.)?facebook\.com\//.test(String(l.sourceUrl||''))?l.sourceUrl:'';
    const channel=digits?'WhatsApp':insta?'Instagram':threads?'Threads':l.email?'e-mail':fbPost?'post no Facebook (comentar ou chamar no Messenger)':'contato do card';
    const howTo=sent?'':!approved?`<p class="small" style="background:#eef4ff;border-radius:10px;padding:9px"><b>Para chamar:</b> 1) toque <b>✅ Aprovar para enviar</b> aqui embaixo; 2) toque <b>📋 Copiar mensagem</b>; 3) abra o <b>${channel}</b> e cole a mensagem. Sem aprovar, o botão de contato não aparece.</p>`
      :`<p class="small" style="background:#eef4ff;border-radius:10px;padding:9px"><b>Para chamar:</b> toque <b>📋 Copiar mensagem</b>, abra o <b>${channel}</b> e cole a mensagem.${fbPost&&!digits&&!insta&&!threads&&!l.email?' Este lead não tem telefone público: o caminho é o post dela no Facebook.':''} Se o WhatsApp não abrir, exclua o lead no botão 🗑️.</p>`;
    return `<div class="card${sent?' radar-lead-enviado':''}" style="${l.status==='aguardando_aprovacao'?'border:2px solid var(--blue)':''}">
      <h3 style="margin:0">${sent?'✅ ':''}${esc(l.name)}</h3>
      <div class="meta">${l.service==='faxina'?'🧹 Faxina em casa':'💙 Cuidador de idosos'} · ${esc(l.city||'')}${l.neighborhood?' · '+esc(l.neighborhood):''} · prioridade ${l.priority||0}</div>
      <span class="pill ${sent?'enviado':l.status==='aprovado'?'blue':l.status==='respondeu'?'green':l.status==='nao_chamar'?'red':'amber'}">${l.status==='respondeu'?'💬 RESPONDEU — já enviado, não mandar de novo':sent?'✅ JÁ ENVIADO — não mandar de novo':leadStatusLabel(l.status)}</span>
      ${sent?'<div class="radar-sent-banner">✅ JÁ ENVIADO — aguardando resposta</div>':''}
      <p class="small"><b>Sinal:</b> ${esc(l.signal||'')}</p>
      <p class="small muted"><b>Contato público:</b> ${esc([l.phone,l.instagram,threads?'Threads @'+threads:'',l.email].filter(Boolean).join(' · ')||'—')}<br><b>Fonte:</b> ${esc(l.source||'pública')}${l.notes?`<br>${esc(l.notes)}`:''}</p>
      ${howTo}
      ${approved&&!sent?`<details><summary class="small"><b>Mensagem pronta</b></summary><p class="small" style="white-space:pre-line">${esc(leadMessage(l))}</p></details>`:''}
      <div class="row" style="flex-wrap:wrap;margin-top:8px">
      ${!approved && l.status!=='nao_chamar'?`<button class="btn btn-green btn-sm" onclick="A.updateLeadStatus('${l.id}','aprovado')">✅ Aprovar para enviar</button>`:''}
      ${approved&&!sent?`<button class="btn btn-blue btn-sm" onclick="A.copyLeadMessage('${l.id}')">📋 Copiar mensagem</button>`:''}
      ${approved&&digits?`<a class="btn btn-green btn-sm" target="_blank" rel="noopener" href="https://wa.me/${digits}${sent?'':'?text='+encodeURIComponent(leadMessage(l))}">${sent?'Ver conversa no WhatsApp':'Abrir WhatsApp'}</a>`:''}
      ${approved&&insta?`<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://www.instagram.com/${encodeURIComponent(insta)}/">${sent?'Ver conversa no Instagram':'Abrir Instagram'}</a>`:''}
      ${approved&&threads?`<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://www.threads.com/@${encodeURIComponent(threads)}">${sent?'Ver perfil no Threads':'Abrir perfil no Threads'}</a>`:''}
      ${approved&&fbPost?`<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${esc(fbPost)}">Abrir post no Facebook</a>`:''}
      ${approved&&!sent&&l.email?`<a class="btn btn-ghost btn-sm" href="mailto:${esc(l.email)}?subject=${encodeURIComponent(l.service==='faxina'?'CuidaGo — faxina em casa':'CuidaGo — cuidador de idosos')}&body=${encodeURIComponent(leadMessage(l))}">Abrir e-mail</a>`:''}
      ${l.status==='aprovado'?`<button class="btn btn-ghost btn-sm" onclick="A.updateLeadStatus('${l.id}','enviado')">Marcar enviado</button>`:''}
      ${l.status==='enviado'?`<button class="btn btn-ghost btn-sm" onclick="A.updateLeadStatus('${l.id}','respondeu')">Respondeu</button>`:''}
      ${l.status!=='nao_chamar'?`<button class="btn btn-ghost btn-sm" onclick="A.updateLeadStatus('${l.id}','nao_chamar')">Não chamar</button>`:''}
      <button class="btn btn-ghost btn-sm" style="color:#b00020;border-color:#e5a3ad" onclick="A.deleteLead('${l.id}')">🗑️ Excluir lead</button>
      </div></div>`;
  }).join('') : '<div class="empty">Ninguém com essas características no Radar ainda. Tente outro serviço, cidade ou característica, ou adicione uma pessoa encontrada.</div>';
  return h;
}


/* ---------- 🎓 Mega Aulão (só Gestora, Bruno 2026-12-23) ----------
   Página pública separada /mega-aulao-necropsia; quem se cadastra cai
   aqui: nome, WhatsApp, cidade, horário, vagas reais e grupo. */
A.refreshMega = async function(){
  try { A.manager.mega = await api('GET','/manager/mega-aulao');
    if (A.tab==='mega' && !isEditing()) render();
  } catch(e){ if (A.tab==='mega'){ A.err=e.message; render(); } }
};
function megaApply(r,msg){ A.manager.mega=r; A.msg=msg||''; A.err=''; render(); }
A.setMegaSearch = function(v){ A.megaSearch=v; render();
  const el=document.getElementById('mega-search');
  if (el){ el.focus(); el.setSelectionRange(el.value.length, el.value.length); } };
A.setMegaFilter = function(kind,v){ if(kind==='time')A.megaTimeFilter=v; else A.megaStatusFilter=v; render(); };
A.saveMegaConfig = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  const times=[0,1,2].map(i=>({ id:f.get('timeId'+i), label:f.get('timeLabel'+i), capacity:f.get('timeCap'+i) }))
    .filter(t=>String(t.label||'').trim());
  try {
    const r=await api('PATCH','/manager/mega-aulao/config',{
      open:f.get('open')==='on', date:f.get('date')||'', groupLink:f.get('groupLink')||'',
      note:f.get('note')||'', times });
    megaApply(r,'✅ Mega Aulão atualizado — a página pública já reflete data, horários e vagas.');
  } catch(e){ A.err=e.message; render(); }
  return false;
};
A.setMegaStatus = async function(id,status){
  try { const r=await api('PATCH','/manager/mega-aulao/inscricoes/'+encodeURIComponent(id),{status});
    megaApply(r, status==='cancelado'?'Inscrição cancelada — a vaga voltou para a página.':'✅ Situação atualizada.');
  } catch(e){ A.err=e.message; render(); }
};
A.deleteMegaReg = async function(id){
  const reg=((A.manager.mega||{}).registrations||[]).find(x=>x.id===id);
  if (!confirm('Excluir a inscrição de '+(reg?reg.name:'esta pessoa')+' do Mega Aulão?\n\nSai da lista e libera a vaga. Não apaga ninguém do CuidaGo.')) return;
  try { const r=await api('DELETE','/manager/mega-aulao/inscricoes/'+encodeURIComponent(id));
    megaApply(r,'🗑️ Inscrição excluída do Mega Aulão.');
  } catch(e){ A.err=e.message; render(); }
};
function megaFilteredRegs(){
  const regs=(A.manager.mega||{}).registrations||[];
  const q=A.megaSearch.trim().toLowerCase(), qd=q.replace(/\D/g,'');
  return regs.filter(r=>
    (A.megaTimeFilter==='all'||r.timeId===A.megaTimeFilter) &&
    (A.megaStatusFilter==='all'||r.status===A.megaStatusFilter) &&
    (!q || String(r.name||'').toLowerCase().includes(q) || (qd && String(r.phone||'').includes(qd)) || String(r.city||'').toLowerCase().includes(q)));
}
A.exportMegaCsv = function(){
  const regs=megaFilteredRegs();
  const cell=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  const rows=[['Nome','WhatsApp','Cidade/bairro','Horario','Ja trabalha na area','Situacao','Clicou no grupo','Origem','Cadastrado em']];
  const stLabel={novo:'novo',confirmado:'confirmado',compareceu:'compareceu',faltou:'faltou',cancelado:'cancelado',lista_espera:'lista de espera'};
  regs.forEach(r=>rows.push([r.name,r.phone,r.city,r.timeLabel||r.timeId,typeof r.area==='boolean'?(r.area?'sim':'nao'):'',stLabel[r.status]||r.status,r.groupClickedAt?'sim':'nao',r.ref||'',new Date(r.createdAt).toLocaleString('pt-BR')]));
  const blob=new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='mega-aulao-inscritos.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
};

/* ---------- 📚 Materiais gratuitos + contribuições (Bruno 2027-01-02) ----------
   Página pública /guia-familia: download grátis + contribuição opcional
   Asaas. Aqui a Gestora coloca/edita materiais e vê downloads/contribuições. */
A.refreshMateriais = async function(){
  try { A.manager.materiais = await api('GET','/manager/materiais');
    if (A.tab==='materiais' && !isEditing()) render();
  } catch(e){ if (A.tab==='materiais'){ A.err=e.message; render(); } }
};
function materiaisApply(r,msg){ A.manager.materiais=r; A.msg=msg||''; A.err=''; A.editMaterialId=''; render(); }
function readFileDataUrl(file){
  return new Promise((resolve,reject)=>{
    if(!file) return resolve(null);
    const r=new FileReader();
    r.onload=()=>resolve({dataUrl:r.result,name:file.name});
    r.onerror=()=>reject(new Error('Não consegui ler o arquivo '+file.name));
    r.readAsDataURL(file);
  });
}
A.saveMaterial = async function(ev){
  ev.preventDefault();
  const f=new FormData(ev.target);
  const id=String(f.get('id')||'');
  try{
    const file=await readFileDataUrl(ev.target.querySelector('input[name=file]').files[0]);
    const cover=await readFileDataUrl(ev.target.querySelector('input[name=cover]').files[0]);
    const payload={ title:f.get('title'), description:f.get('description'),
      valores:String(f.get('valores')||''), active:f.get('active')==='on' };
    if(file){ payload.fileDataUrl=file.dataUrl; payload.fileName=file.name; }
    if(cover){ payload.coverDataUrl=cover.dataUrl; }
    if(id) await api('PATCH','/manager/materiais/'+encodeURIComponent(id),payload);
    else await api('POST','/manager/materiais',payload);
    const r=await api('GET','/manager/materiais');
    materiaisApply(r, id?'✅ Material atualizado — a página pública já reflete.':'✅ Material publicado na página /guia-familia.');
  }catch(e){ A.err=e.message; render(); }
  return false;
};
A.editMaterial = function(id){ A.editMaterialId=id||''; render(); window.scrollTo(0,0); };
A.toggleMaterial = async function(id,active){
  try{ await api('PATCH','/manager/materiais/'+encodeURIComponent(id),{active:!!active});
    materiaisApply(await api('GET','/manager/materiais'), active?'✅ Material ativado na página pública.':'⏸️ Material desativado — some da página pública, downloads param.');
  }catch(e){ A.err=e.message; render(); }
};
A.deleteMaterial = async function(id){
  const m=((A.manager.materiais||{}).materiais||[]).find(x=>x.id===id);
  if(!confirm('Excluir o material "'+(m?m.title:id)+'"?\n\nSai da página pública e o arquivo enviado é apagado. Contribuições já feitas continuam registradas.')) return;
  try{ await api('DELETE','/manager/materiais/'+encodeURIComponent(id));
    materiaisApply(await api('GET','/manager/materiais'),'🗑️ Material excluído.');
  }catch(e){ A.err=e.message; render(); }
};
A.syncContribuicoes = async function(){
  try{ const r=await api('POST','/manager/materiais/sync-contribuicoes',{});
    A.msg='🔄 Conferido no Asaas: '+(r.found||0)+' contribuição(ões) localizada(s). Total pago: '+BRL((r.totals||{}).somaPaga||0)+'.';
    A.refreshMateriais();
  }catch(e){ A.err=e.message; render(); }
};
function viewManagerMateriais(){
  const data=A.manager.materiais;
  let h=`<h1>📚 Materiais e Guia da Família</h1>${banner()}
  <p class="muted small"><b>Só você, Gestora, vê esta aba.</b> A página pública é <b>cuidagoapp.com.br/guia-familia</b>: a família baixa o material <b>grátis</b> e, se quiser, contribui pelo Asaas (Pix/cartão, valor sugerido ou livre). Quem recebe aparece na página: Prepara Téc / CuidaGo, CNPJ 64.998.640/0001-15.</p>
  <div class="row" style="flex-wrap:wrap;margin-bottom:10px">
    <a class="btn btn-blue btn-sm" href="/guia-familia" target="_blank" rel="noopener">👀 Abrir a página do guia</a>
    <button class="btn btn-ghost btn-sm" onclick="A.refreshMateriais()">↻ Atualizar</button>
    <button class="btn btn-ghost btn-sm" onclick="A.syncContribuicoes()">🔄 Conferir contribuições no Asaas</button>
  </div>`;
  if(!data) return h+`<div class="empty">Carregando materiais…</div>`;
  const t=data.totals||{};
  h+=`<div class="monitor-stats">
    <div><b>${data.downloadsTotal||0}</b><span>downloads no total</span></div>
    <div><b>${t.pagas||0}</b><span>contribuições pagas</span></div>
    <div><b>${BRL(t.somaPaga||0)}</b><span>contribuído (bruto)</span></div>
    <div><b>${BRL(t.somaLiquida||0)}</b><span>líquido registrado</span></div>
    <div><b>${(data.materiais||[]).length}</b><span>materiais cadastrados</span></div>
    <div><b>${data.pagamentoReal?'✅ Asaas ligado':'⚠️ Asaas desligado'}</b><span>contribuição</span></div>
  </div>`;
  const ranking=[...(data.materiais||[])].sort((x,y)=>(y.downloads||0)-(x.downloads||0));
  const maxDl=Math.max(1,...ranking.map(m=>m.downloads||0));
  h+=`<div class="card" style="border:3px solid #d90429;background:linear-gradient(180deg,#fff5f6,#fff)"><h2 style="margin:0 0 4px;font-size:26px">⬇️ Downloads dos ebooks: ${data.downloadsTotal||0}</h2><p class="small muted" style="margin:0 0 12px">Acompanhe aqui quantas vezes cada ebook foi baixado. Atualiza sozinho a cada download na página pública.</p>`+
    ranking.map((m,i)=>`<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline"><span style="font-weight:700">${i+1}º ${esc(m.title)}</span><b style="font-size:24px;color:#d90429;white-space:nowrap">${m.downloads||0} ⬇️</b></div><div style="height:14px;background:#e8edf5;border-radius:99px;overflow:hidden"><div style="height:100%;width:${Math.round(((m.downloads||0)/maxDl)*100)}%;background:linear-gradient(90deg,#073b8f,#d90429);border-radius:99px"></div></div>${m.lastDownloadAt?`<span class="small muted">último download: ${new Date(m.lastDownloadAt).toLocaleString('pt-BR')}</span>`:''}</div>`).join('')+`</div>`;
  const editing=(data.materiais||[]).find(m=>m.id===A.editMaterialId)||null;
  h+=`<div class="card" style="border:2px solid var(--blue)"><h3 style="margin-top:0">${editing?'✏️ Editar material':'➕ Colocar novo material'}</h3>
  <p class="small muted">PDF ou imagem até ~12 MB. Capa em imagem até ~3 MB. Valores de contribuição separados por ponto e vírgula (ex.: 9,90; 19,90) (a pessoa também pode contribuir valor livre).</p>
  <form onsubmit="return A.saveMaterial(event)">
    <input type="hidden" name="id" value="${editing?esc(editing.id):''}">
    <label>Título</label><input name="title" required maxlength="140" value="${editing?esc(editing.title):''}" placeholder="Ex.: Guia da Família — 30 cuidados com idoso em casa">
    <label>Descrição (aparece na página)</label><textarea name="description" rows="3" maxlength="1200" placeholder="O que a família aprende com este material">${editing?esc(editing.description||''):''}</textarea>
    <div class="row"><div><label>Arquivo (PDF/imagem)${editing?' — deixe vazio p/ manter o atual':''}</label><input type="file" name="file" accept="application/pdf,image/png,image/jpeg,image/webp"></div>
    <div><label>Capa (imagem)${editing?' — vazio mantém':''}</label><input type="file" name="cover" accept="image/png,image/jpeg,image/webp"></div></div>
    <div class="row"><div><label>Valores sugeridos (R$)</label><input name="valores" value="${editing?esc((editing.valores||[]).map(v=>String(v).replace('.',',')).join('; ')):'9,90; 19,90; 29,90; 49,90'}"></div>
    <div><label>Na página pública</label><label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" name="active" ${!editing||editing.active?'checked':''} style="width:auto;margin:0"> Ativo (família vê e baixa)</label></div></div>
    <button class="btn btn-green" type="submit">${editing?'Salvar alterações':'Publicar material'}</button>
    ${editing?`<button class="btn btn-ghost" type="button" onclick="A.editMaterial('')">Cancelar edição</button>`:''}
  </form></div>`;
  h+=`<h2>Materiais (${(data.materiais||[]).length})</h2>`;
  h+=(data.materiais||[]).length ? data.materiais.map(m=>`<div class="card">
    <div class="row" style="align-items:flex-start">
      ${m.coverUrl?`<img src="${esc(m.coverUrl)}" alt="" style="width:64px;border-radius:8px">`:''}
      <div style="flex:1;min-width:200px"><b>${esc(m.title)}</b><br>
      <span class="small muted">${m.active?'🟢 Ativo na página':'⏸️ Desativado'} · <b style="font-size:18px;color:#d90429">⬇️ ${m.downloads||0} download(s)</b> · valores: ${(m.valores||[]).map(v=>BRL(v)).join(' · ')}</span><br>
      <span class="small">${esc(m.description||'')}</span></div>
    </div>
    <div class="row" style="flex-wrap:wrap;margin-top:8px">
      <a class="btn btn-ghost btn-sm" href="${esc(m.downloadUrl)}" target="_blank" rel="noopener">⬇️ Baixar arquivo</a>
      <button class="btn btn-ghost btn-sm" onclick="A.editMaterial('${esc(m.id)}')">✏️ Editar</button>
      <button class="btn btn-ghost btn-sm" onclick="A.toggleMaterial('${esc(m.id)}',${m.active?'false':'true'})">${m.active?'⏸️ Desativar':'🟢 Ativar'}</button>
      <button class="btn btn-ghost btn-sm" style="color:#b00020;border-color:#e5a3ad" onclick="A.deleteMaterial('${esc(m.id)}')">🗑️ Excluir</button>
    </div></div>`).join('')
    : `<div class="empty">Nenhum material ainda. Coloque o primeiro no formulário acima.</div>`;
  const contribs=data.contribuicoes||[];
  h+=`<h2>💰 Contribuições (${contribs.length})</h2>`;
  h+=contribs.length ? contribs.map(c=>`<div class="card"><div class="kv"><span>${c.status==='pago'?'✅ Paga':c.status==='estornado'?'↩️ Estornada':'⏳ Aguardando'} · ${esc(c.materialId||'')}</span><b>${c.valor!=null?BRL(c.valor):'valor livre'}</b></div>
    <p class="small muted" style="margin:4px 0 0">${c.createdAt?new Date(c.createdAt).toLocaleString('pt-BR'):''}${c.paidAt?' · paga em '+new Date(c.paidAt).toLocaleString('pt-BR'):''}${c.metodo?' · '+esc(c.metodo):''}${c.valorLiquido!=null?' · líquido '+BRL(c.valorLiquido):''}</p></div>`).join('')
    : `<div class="empty">Nenhuma contribuição ainda. Divulgue cuidagoapp.com.br/guia-familia no status, story e reel — download é grátis, contribuição é opcional.</div>`;
  return h;
}

function viewManagerMega(){
  const data=A.manager.mega;
  let h=`<h1>🎓 Mega Aulão</h1>${banner()}
  <p class="muted small"><b>Só você, Gestora, vê esta aba.</b> A página pública separada é <b>cuidagoapp.com.br/mega-aulao-necropsia</b> (100% Prepara Téc, sem cara de CuidaGo). Quem se cadastra lá cai aqui: nome, WhatsApp, horário e se entrou no grupo. Sem planilha.</p>
  <div class="row" style="flex-wrap:wrap;margin-bottom:10px">
    <a class="btn btn-blue btn-sm" href="/mega-aulao-necropsia" target="_blank" rel="noopener">👀 Abrir a página do aulão</a>
    <button class="btn btn-ghost btn-sm" onclick="A.refreshMega()">↻ Atualizar inscritos</button>
  </div>`;
  if (!data) return h+`<div class="empty">Carregando inscritos do Mega Aulão…</div>`;
  const cfg=data.config||{}, counts=data.counts||{}, times=cfg.times||[];
  const totalCap=times.reduce((a,t)=>a+(t.capacity||0),0);
  const totalRem=times.reduce((a,t)=>a+(t.remaining||0),0);
  h+=`<div class="monitor-stats">
    <div><b>${counts.ativos||0}</b><span>inscritos ativos</span></div>
    <div><b>${totalRem}</b><span>vagas restantes de ${totalCap}</span></div>
    <div><b>${counts.hoje||0}</b><span>cadastros hoje</span></div>
    <div><b>${counts.grupo||0}</b><span>clicaram p/ entrar no grupo</span></div>
    <div class="${counts.espera?'warn':''}"><b>${counts.espera||0}</b><span>na lista de espera</span></div>
    <div><b>${counts.total||0}</b><span>cadastros no total</span></div>
  </div>
  <div class="card" style="border:2px solid var(--blue)"><h3 style="margin-top:0">⚙️ Configurar o aulão</h3>
  <p class="small muted">${cfg.date?'Data atual na página: <b>'+esc(cfg.date.split('-').reverse().join('/'))+'</b> (com contagem regressiva).':'<b>Sem data definida:</b> a página mostra “próxima turma — inscrições abertas” e já capta cadastro. Defina a data aqui quando decidir.'} Salvar reflete na página na hora.</p>
  <form onsubmit="return A.saveMegaConfig(event)">
    <div class="row"><div><label>Data do aulão</label><input type="date" name="date" value="${esc(cfg.date||'')}"></div>
    <div><label>Inscrições</label><label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" name="open" ${cfg.open!==false?'checked':''} style="width:auto;margin:0"> Abertas na página</label></div></div>
    <label>Link do grupo de WhatsApp (pós-cadastro)</label>
    <input name="groupLink" value="${esc(cfg.groupLink||'')}" placeholder="https://chat.whatsapp.com/...">
    ${times.map((t,i)=>`<div class="row">
      <input type="hidden" name="timeId${i}" value="${esc(t.id)}">
      <div><label>Horário ${i+1}</label><input name="timeLabel${i}" value="${esc(t.label)}" placeholder="Ex.: 18h"></div>
      <div><label>Vagas nesse horário</label><input name="timeCap${i}" type="number" min="0" max="1000" value="${t.capacity}"></div>
      <div><label>Ocupadas / restantes</label><div style="padding:12px 2px;font-weight:900">${t.taken} ocupadas · <span style="color:${t.remaining?'var(--blue-dark)':'#b00020'}">${t.remaining} restantes</span>${t.waitlist?' · '+t.waitlist+' na espera':''}</div></div>
    </div>`).join('')}
    <button class="btn btn-green" type="submit">Salvar configuração do aulão</button>
  </form></div>`;

  const regs=megaFilteredRegs();
  const stLabel={novo:'🆕 novo',confirmado:'✅ confirmado',compareceu:'🎓 compareceu',faltou:'🚫 faltou',cancelado:'✖️ cancelado',lista_espera:'⏳ lista de espera'};
  const stPill={novo:'blue',confirmado:'green',compareceu:'green',faltou:'amber',cancelado:'grey',lista_espera:'amber'};
  h+=`<h2>👥 Inscritos (${regs.length}${regs.length!==(data.registrations||[]).length?' de '+(data.registrations||[]).length:''})</h2>
  <div class="card">
    <label>Buscar por nome, WhatsApp ou cidade</label>
    <input id="mega-search" value="${esc(A.megaSearch)}" placeholder="Ex.: Maria, 99999, Eldorado" oninput="A.setMegaSearch(this.value)">
    <div class="row" style="flex-wrap:wrap;margin-top:8px">
      <div><label>Horário</label><select onchange="A.setMegaFilter('time',this.value)">
        <option value="all" ${A.megaTimeFilter==='all'?'selected':''}>Todos os horários</option>
        ${times.map(t=>`<option value="${esc(t.id)}" ${A.megaTimeFilter===t.id?'selected':''}>${esc(t.label)} (${t.taken}/${t.capacity})</option>`).join('')}
      </select></div>
      <div><label>Situação</label><select onchange="A.setMegaFilter('status',this.value)">
        <option value="all" ${A.megaStatusFilter==='all'?'selected':''}>Todas</option>
        ${Object.keys(stLabel).map(st=>`<option value="${st}" ${A.megaStatusFilter===st?'selected':''}>${stLabel[st]}</option>`).join('')}
      </select></div>
    </div>
    <button class="btn btn-ghost btn-sm" style="margin-top:10px" onclick="A.exportMegaCsv()">⬇️ Exportar esta lista (CSV)</button>
  </div>`;
  if (!regs.length) return h+`<div class="empty">${(data.registrations||[]).length?'Ninguém bate com essa busca/filtro.':'Nenhum inscrito ainda. Divulgue o link <b>cuidagoapp.com.br/mega-aulao-necropsia</b> — cada cadastro aparece aqui na hora.'}</div>`;
  h+=regs.map(r=>{
    const phone=String(r.phone||'').replace(/\D/g,'');
    const wa='https://wa.me/55'+phone+'?text='+encodeURIComponent('Olá, '+(String(r.name||'').split(' ')[0]||'')+'! Aqui é da Prepara Téc. Vi seu cadastro no Mega Aulão Gratuito de Auxiliar de Necropsia, turma das '+(r.timeLabel||r.timeId)+(cfg.date?', dia '+cfg.date.split('-').reverse().join('/'):'')+'. Posso confirmar sua vaga?');
    return `<div class="card" style="${r.status==='cancelado'?'opacity:.6':''}">
    <h3 style="margin:0">${esc(r.name)} <span class="pill ${stPill[r.status]||'grey'}">${stLabel[r.status]||esc(r.status)}</span>
    ${r.groupClickedAt?'<span class="pill green">💬 clicou no grupo</span>':'<span class="pill grey">ainda não clicou no grupo</span>'}</h3>
    <p class="small" style="margin:7px 0">
      🕕 <b>${esc(r.timeLabel||r.timeId)}</b>${r.city?' · 📍 '+esc(r.city):''}${typeof r.area==='boolean'?' · '+(r.area?'já trabalha na área':'começando do zero'):''}<br>
      📱 ${esc(r.phone||'—')} · cadastrado em ${dt(r.createdAt)}${r.ref?' · veio de: '+esc(r.ref):''}
    </p>
    <div class="row" style="flex-wrap:wrap;align-items:center">
      <a class="btn btn-green btn-sm" href="${wa}" target="_blank" rel="noopener">💬 Chamar no WhatsApp</a>
      <select style="width:auto" onchange="A.setMegaStatus('${r.id}',this.value)" aria-label="Situação">
        ${Object.keys(stLabel).map(st=>`<option value="${st}" ${r.status===st?'selected':''}>${stLabel[st]}</option>`).join('')}
      </select>
      <button class="btn btn-ghost btn-sm" style="color:#b00020;border-color:#e5a3ad" onclick="A.deleteMegaReg('${r.id}')">🗑️ Excluir</button>
    </div></div>`;
  }).join('');
  return h;
}

/* ---------- 🔎 Buscador de Clientes (só Gestora, Bruno 2026-12-23) ----------
   Pacotes + assinantes/interessados geridos aqui dentro da Gestora.
   O Radar completo (cartões com telefone de terceiros) fica no Muse,
   privado — não vira link público nem aparece para cliente/cuidador. */
A.refreshBuscador = async function(){
  try { A.manager.buscador = await api('GET','/manager/buscador');
    if (A.tab==='buscador' && !isEditing()) render();
  } catch(e){ if (A.tab==='buscador'){ A.err=e.message; render(); } }
};
A.setBuscadorFilter = function(f){ A.buscadorFilter=f; render(); };
A.setBuscadorSearch = function(v){ A.buscadorSearch=v; render();
  const el=document.getElementById('buscador-search');
  if (el){ el.focus(); el.setSelectionRange(el.value.length, el.value.length); } };
function buscadorApply(r, msg){ A.manager.buscador=r; A.msg=msg||''; A.err=''; render(); }
A.saveBuscadorSubscriber = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  const data={ name:f.get('name'), phone:f.get('phone'), email:f.get('email'),
    niche:f.get('niche'), city:f.get('city'), packageId:f.get('packageId'),
    status:f.get('status'), startsAt:f.get('startsAt'), expiresAt:f.get('expiresAt'), notes:f.get('notes') };
  try {
    const id=A.buscadorEditSubId;
    const r=id ? await api('PATCH','/manager/buscador/subscribers/'+encodeURIComponent(id),data)
               : await api('POST','/manager/buscador/subscribers',data);
    A.buscadorEditSubId='';
    buscadorApply(r, id?'✅ Assinante atualizado.':'✅ Cadastrado no Buscador de Clientes.');
  } catch(e){ A.err=e.message; render(); }
  return false;
};
A.editBuscadorSubscriber = function(id){ A.buscadorEditSubId=id; A.msg=''; A.err=''; render();
  const el=document.getElementById('buscador-sub-form'); if (el) el.scrollIntoView({behavior:'smooth',block:'start'}); };
A.cancelBuscadorEdit = function(){ A.buscadorEditSubId=''; A.buscadorEditPkgId=''; render(); };
A.setBuscadorStatus = async function(id,status){
  try { const r=await api('PATCH','/manager/buscador/subscribers/'+encodeURIComponent(id),{status});
    buscadorApply(r, status==='ativo'?'✅ Assinante ATIVADO.':status==='pausado'?'⏸️ Assinante pausado.':'Situação atualizada.');
  } catch(e){ A.err=e.message; render(); }
};
A.renewBuscadorSubscriber = async function(id){
  const sub=((A.manager.buscador||{}).subscribers||[]).find(x=>x.id===id); if(!sub) return;
  const today=new Date(); today.setHours(0,0,0,0);
  const base=sub.expiresAt && new Date(sub.expiresAt+'T12:00:00')>today ? new Date(sub.expiresAt+'T12:00:00') : today;
  base.setDate(base.getDate()+30);
  const expiresAt=base.toISOString().slice(0,10);
  try { const r=await api('PATCH','/manager/buscador/subscribers/'+encodeURIComponent(id),{status:'ativo',expiresAt});
    buscadorApply(r,'✅ Renovado por +30 dias e ativado. Novo vencimento: '+expiresAt.split('-').reverse().join('/')+'.');
  } catch(e){ A.err=e.message; render(); }
};
A.deleteBuscadorSubscriber = async function(id){
  const sub=((A.manager.buscador||{}).subscribers||[]).find(x=>x.id===id);
  if (!confirm('Excluir '+(sub?sub.name:'este cadastro')+' do Buscador de Clientes?\n\nSai da lista de assinantes. Isso não apaga ninguém do CuidaGo.')) return;
  try { const r=await api('DELETE','/manager/buscador/subscribers/'+encodeURIComponent(id));
    if (A.buscadorEditSubId===id) A.buscadorEditSubId='';
    buscadorApply(r,'🗑️ Cadastro excluído do Buscador.');
  } catch(e){ A.err=e.message; render(); }
};
A.saveBuscadorPackage = async function(ev){
  ev.preventDefault(); const f=new FormData(ev.target);
  const data={ name:f.get('name'), price:f.get('price'), period:f.get('period')||'mês',
    description:f.get('description'), features:f.get('features'), active:f.get('active')==='on' };
  try {
    const id=A.buscadorEditPkgId;
    const r=id ? await api('PATCH','/manager/buscador/packages/'+encodeURIComponent(id),data)
               : await api('POST','/manager/buscador/packages',data);
    A.buscadorEditPkgId='';
    buscadorApply(r, id?'✅ Pacote atualizado.':'✅ Pacote criado.');
  } catch(e){ A.err=e.message; render(); }
  return false;
};
A.editBuscadorPackage = function(id){ A.buscadorEditPkgId=id; A.msg=''; A.err=''; render();
  const el=document.getElementById('buscador-pkg-form'); if (el) el.scrollIntoView({behavior:'smooth',block:'start'}); };
A.toggleBuscadorPackage = async function(id,active){
  try { const r=await api('PATCH','/manager/buscador/packages/'+encodeURIComponent(id),{active});
    buscadorApply(r, active?'✅ Pacote ativado na vitrine.':'⏸️ Pacote pausado (sai da vitrine).');
  } catch(e){ A.err=e.message; render(); }
};
A.deleteBuscadorPackage = async function(id){
  const pkg=((A.manager.buscador||{}).packages||[]).find(x=>x.id===id);
  if (!confirm('Excluir o pacote '+(pkg?pkg.name:'')+'?\n\nQuem já assinou continua na lista com o nome do pacote guardado.')) return;
  try { const r=await api('DELETE','/manager/buscador/packages/'+encodeURIComponent(id));
    if (A.buscadorEditPkgId===id) A.buscadorEditPkgId='';
    buscadorApply(r,'🗑️ Pacote excluído.');
  } catch(e){ A.err=e.message; render(); }
};
function buscadorDateLabel(v){ return v ? String(v).split('-').reverse().join('/') : '—'; }
function viewManagerBuscador(){
  const data=A.manager.buscador;
  let h=`<h1>🔎 Buscador de Clientes</h1>${banner()}
  <p class="muted small"><b>Só você, Gestora, vê esta aba</b> — cliente, cuidador e lojista não veem nem conseguem abrir. Aqui você gere os <b>pacotes</b> e <b>quem usa o Buscador</b> (assinantes e interessados): ativar, pausar, renovar e acompanhar vencimento.</p>`;
  if (!data) return h+`<div class="empty">Carregando pacotes e assinantes…</div><button class="btn btn-blue" onclick="A.refreshBuscador()">Atualizar agora</button>`;
  const counts=data.counts||{}, packages=data.packages||[], subs=data.subscribers||[];
  const today=new Date().toISOString().slice(0,10);
  const isExpired=x=>x.status==='ativo'&&x.expiresAt&&x.expiresAt<today;
  const statusOf=x=>isExpired(x)?'vencido':x.status;
  const statusLabel={ativo:'✅ ATIVO',interessado:'💬 interessado',pausado:'⏸️ pausado',vencido:'🔴 VENCIDO',cancelado:'cancelado'};
  const statusPill={ativo:'green',interessado:'blue',pausado:'amber',vencido:'red',cancelado:'grey'};

  h+=`<div class="monitor-stats">
    <div><b>${counts.ativos||0}</b><span>assinantes ativos</span></div>
    <div><b>${counts.interessados||0}</b><span>interessados</span></div>
    <div class="${counts.vencidos?'danger':''}"><b>${counts.vencidos||0}</b><span>vencidos</span></div>
    <div class="${counts.vencendo7dias?'warn':''}"><b>${counts.vencendo7dias||0}</b><span>vencem em 7 dias</span></div>
    <div><b>${counts.total||0}</b><span>cadastros no total</span></div>
    <div><b>${BRL(counts.receitaMensalPrevista||0)}</b><span>receita mensal prevista*</span></div>
  </div>
  <p class="small muted">* Soma do preço do pacote de quem está ativo. Pacote sem preço definido não entra na conta — defina o preço no pacote aqui embaixo.</p>

  <div class="card" style="border:2px solid var(--blue)"><h3 style="margin-top:0">📡 Abrir o Radar completo</h3>
    <p class="small">Os <b>cartões com telefone de quem está precisando de cliente</b> ficam no <b>Buscador de Clientes do Muse</b> (privado, só seu). Por segurança, telefone de terceiro <b>não vira link público</b> aqui no site — então o caminho é: abra o <b>Muse</b> e toque no espaço <b>“Buscador de Clientes Radar”</b> para buscar e abordar. Aqui na Gestora você controla <b>quem paga/usa</b> o Buscador.</p>
    <button class="btn btn-ghost" type="button" onclick="A.goTab('radar')">◎ Abrir o Radar de famílias do CuidaGo (${counts.radarFamilias||0} no radar)</button>
  </div>

  <h2>📦 Pacotes (vitrine dos planos)</h2>`;
  const editPkg=packages.find(p=>p.id===A.buscadorEditPkgId);
  h+=packages.length?packages.map(p=>`<div class="card" style="${p.active===false?'opacity:.65':''}">
    <h3 style="margin:0">${esc(p.name)} <span class="pill ${p.active===false?'grey':'green'}">${p.active===false?'pausado':'na vitrine'}</span></h3>
    <div style="font-size:22px;font-weight:900;color:var(--blue-dark);margin:4px 0">${typeof p.price==='number'?BRL(p.price)+' <span class="small muted">/ '+esc(p.period||'mês')+'</span>':'<span style="color:var(--red-dark)">Preço a definir</span> <span class="small muted">— toque em Editar e coloque o valor</span>'}</div>
    ${p.description?`<p class="small">${esc(p.description)}</p>`:''}
    ${p.features?`<p class="small muted">${esc(p.features)}</p>`:''}
    <div class="row" style="flex-wrap:wrap;margin-top:6px">
      <button class="btn btn-blue btn-sm" onclick="A.editBuscadorPackage('${p.id}')">✏️ Editar / pôr preço</button>
      ${p.active===false?`<button class="btn btn-green btn-sm" onclick="A.toggleBuscadorPackage('${p.id}',true)">▶️ Voltar p/ vitrine</button>`:`<button class="btn btn-ghost btn-sm" onclick="A.toggleBuscadorPackage('${p.id}',false)">⏸️ Pausar</button>`}
      <button class="btn btn-ghost btn-sm" style="color:#b00020;border-color:#e5a3ad" onclick="A.deleteBuscadorPackage('${p.id}')">🗑️ Excluir</button>
    </div></div>`).join('')
    :'<div class="empty">Nenhum pacote ainda. Crie o primeiro aqui embaixo.</div>';
  h+=`<div class="card" id="buscador-pkg-form"><h3 style="margin-top:0">${editPkg?'✏️ Editar pacote: '+esc(editPkg.name):'➕ Novo pacote'}</h3>
    <form onsubmit="return A.saveBuscadorPackage(event)">
      <label>Nome do pacote</label><input name="name" required value="${esc(editPkg?editPkg.name:'')}" placeholder="Ex.: Essencial">
      <div class="row"><div><label>Preço (R$)</label><input name="price" inputmode="decimal" value="${editPkg&&typeof editPkg.price==='number'?String(editPkg.price).replace('.',','):''}" placeholder="Ex.: 49,90"></div>
      <div><label>Período</label><input name="period" value="${esc(editPkg?editPkg.period||'mês':'mês')}" placeholder="mês"></div></div>
      <label>Descrição curta</label><input name="description" value="${esc(editPkg?editPkg.description||'':'')}" placeholder="Para quem é este pacote">
      <label>O que inclui</label><textarea name="features" placeholder="Ex.: 1 nicho · 1 cidade · mensagem pronta">${esc(editPkg?editPkg.features||'':'')}</textarea>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="active" ${!editPkg||editPkg.active!==false?'checked':''} style="width:auto;margin:0"> Mostrar na vitrine (ativo)</label>
      <button class="btn btn-green" type="submit">${editPkg?'Salvar pacote':'Criar pacote'}</button>
      ${editPkg?'<button class="btn btn-ghost" type="button" onclick="A.cancelBuscadorEdit()">Cancelar edição</button>':''}
    </form></div>`;

  const editSub=subs.find(x=>x.id===A.buscadorEditSubId);
  const pkgOptions=`<option value="">Sem pacote ainda</option>`+packages.map(p=>`<option value="${p.id}" ${editSub&&editSub.packageId===p.id?'selected':''}>${esc(p.name)}${typeof p.price==='number'?' — '+BRL(p.price)+'/'+esc(p.period||'mês'):''}</option>`).join('');
  const stOptions=['interessado','ativo','pausado','cancelado'].map(st=>`<option value="${st}" ${(editSub?editSub.status:'interessado')===st?'selected':''}>${statusLabel[st]}</option>`).join('');
  h+=`<h2>👥 Assinantes e interessados</h2>
  <div class="card" id="buscador-sub-form"><h3 style="margin-top:0">${editSub?'✏️ Editar: '+esc(editSub.name):'➕ Cadastrar assinante / interessado'}</h3>
    <form onsubmit="return A.saveBuscadorSubscriber(event)">
      <label>Nome</label><input name="name" required value="${esc(editSub?editSub.name:'')}" placeholder="Nome da pessoa ou do negócio">
      <div class="row"><div><label>WhatsApp/telefone</label><input name="phone" value="${esc(editSub?editSub.phone||'':'')}" placeholder="31 9...."></div>
      <div><label>E-mail</label><input name="email" type="email" value="${esc(editSub?editSub.email||'':'')}" placeholder="email@..."></div></div>
      <div class="row"><div><label>Nicho (o que a pessoa vende)</label><input name="niche" value="${esc(editSub?editSub.niche||'':'')}" placeholder="Ex.: cabeleireira, cuidador, faxina"></div>
      <div><label>Cidade</label><input name="city" value="${esc(editSub?editSub.city||'':'')}" placeholder="Ex.: Contagem"></div></div>
      <div class="row"><div><label>Pacote</label><select name="packageId">${pkgOptions}</select></div>
      <div><label>Situação</label><select name="status">${stOptions}</select></div></div>
      <div class="row"><div><label>Começou em</label><input name="startsAt" type="date" value="${esc(editSub?editSub.startsAt||'':'')}"></div>
      <div><label>Vence em</label><input name="expiresAt" type="date" value="${esc(editSub?editSub.expiresAt||'':'')}"></div></div>
      <label>Observação</label><input name="notes" value="${esc(editSub?editSub.notes||'':'')}" placeholder="Ex.: pagou no Pix, quer cliente urgente">
      <button class="btn btn-green" type="submit">${editSub?'Salvar alterações':'Cadastrar'}</button>
      ${editSub?'<button class="btn btn-ghost" type="button" onclick="A.cancelBuscadorEdit()">Cancelar edição</button>':''}
    </form></div>`;

  const filters=[['all','Todos'],['ativo','✅ Ativos'],['interessado','💬 Interessados'],['pausado','⏸️ Pausados'],['vencido','🔴 Vencidos']];
  h+=`<div class="radar-chips">${filters.map(([id,label])=>`<button type="button" class="radar-chip ${A.buscadorFilter===id?'sel':''}" onclick="A.setBuscadorFilter('${id}')">${label}</button>`).join('')}</div>
  <input id="buscador-search" value="${esc(A.buscadorSearch||'')}" oninput="A.setBuscadorSearch(this.value)" placeholder="🔎 Buscar por nome, nicho ou cidade" autocomplete="off">`;
  const q=String(A.buscadorSearch||'').toLowerCase();
  const visible=subs.filter(x=>{
    if (A.buscadorFilter!=='all' && statusOf(x)!==A.buscadorFilter) return false;
    if (q && ![x.name,x.niche,x.city,x.phone].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  h+=visible.length?visible.map(x=>{
    const st=statusOf(x);
    const digits=String(x.phone||'').replace(/\D/g,'');
    const wa=digits.length>=10?(digits.startsWith('55')?digits:'55'+digits):'';
    return `<div class="card" style="${st==='vencido'?'border:2px solid #dc2626':st==='ativo'?'border:2px solid #1a9e54':''}">
    <h3 style="margin:0">${esc(x.name)}</h3>
    <div class="meta">${esc([x.niche,x.city].filter(Boolean).join(' · ')||'nicho/cidade não informados')}</div>
    <span class="pill ${statusPill[st]||'grey'}">${statusLabel[st]||st}</span>
    ${x.packageName?`<span class="pill blue">📦 ${esc(x.packageName)}</span>`:''}
    <p class="small" style="margin-top:8px">
      ${x.phone?`<b>WhatsApp:</b> ${esc(x.phone)}<br>`:''}
      ${x.email?`<b>E-mail:</b> ${esc(x.email)}<br>`:''}
      <b>Começou:</b> ${buscadorDateLabel(x.startsAt)} · <b>Vence:</b> ${buscadorDateLabel(x.expiresAt)}${st==='vencido'?' <b style="color:#b00020">(vencido — renove ou pause)</b>':''}
      ${x.notes?`<br><b>Obs.:</b> ${esc(x.notes)}`:''}
    </p>
    <div class="row" style="flex-wrap:wrap;margin-top:6px">
      ${st!=='ativo'?`<button class="btn btn-green btn-sm" onclick="A.setBuscadorStatus('${x.id}','ativo')">✅ Ativar</button>`:''}
      ${st==='ativo'?`<button class="btn btn-ghost btn-sm" onclick="A.setBuscadorStatus('${x.id}','pausado')">⏸️ Pausar</button>`:''}
      ${(st==='ativo'||st==='vencido')?`<button class="btn btn-blue btn-sm" onclick="A.renewBuscadorSubscriber('${x.id}')">🔁 Renovar +30 dias</button>`:''}
      ${wa?`<a class="btn btn-green btn-sm" target="_blank" rel="noopener" href="https://wa.me/${wa}">Abrir WhatsApp</a>`:''}
      <button class="btn btn-ghost btn-sm" onclick="A.editBuscadorSubscriber('${x.id}')">✏️ Editar</button>
      <button class="btn btn-ghost btn-sm" style="color:#b00020;border-color:#e5a3ad" onclick="A.deleteBuscadorSubscriber('${x.id}')">🗑️ Excluir</button>
    </div></div>`;
  }).join('')
  :`<div class="empty">${subs.length?'Ninguém neste filtro/busca. Troque o filtro acima.':'Ninguém cadastrado ainda. Cadastre o primeiro interessado no formulário acima — quando ele pagar, toque em ✅ Ativar.'}</div>`;
  return h;
}


/* ---------- 📣 DISTRIBUI rede de display push (Bruno 2026-12-27) ----------
   Dispara alerta tipo Defesa Civil so para quem permitiu notificacao em
   /alertas e cujo tema+regiao batem. Ninguem obrigado: Entrar/Ignorar. */
A.refreshDistribui = async function(){
  try { A.manager.distribui = await api('GET','/manager/distribui');
    if (A.tab==='distribui' && !isEditing()) render();
  } catch(e){ if (A.tab==='distribui'){ A.err=e.message; render(); } }
};
A.sendDistribui = async function(ev){
  ev.preventDefault();
  const f=ev.target;
  const payload={ theme:f.theme.value, region:f.region.value, title:f.title.value.trim(),
    body:f.body.value.trim(), url:f.url.value.trim(), testOnly:f.testOnly.checked };
  if (!payload.testOnly && !confirm('Disparar este alerta para quem permitiu notificações neste tema e região?\n\nLimite: no máximo 1 alerta por dia por aparelho.')) return false;
  try {
    const r=await api('POST','/manager/distribui/send',payload);
    A.manager.distribui=r.summary;
    const c=r.campaign||{};
    A.msg='📣 Alerta disparado: '+(c.sent||0)+' entregues ao serviço push, '+(c.failed||0)+' falhas, '+(c.skipped||0)+' segurados pelo limite de 1 por dia.';
    A.err=''; render();
  } catch(e){ A.err=e.message; render(); }
  return false;
};
function viewManagerDistribui(){
  const d=A.manager.distribui;
  let h=`<h1>📣 Alertas Push — DISTRIBUI</h1>${banner()}
  <p class="muted small"><b>Só você, Gestora, dispara.</b> Recebe só quem permitiu notificações na página pública <b>cuidagoapp.com.br/alertas</b> e escolheu o tema e a região que batem. Ninguém é obrigado: a pessoa toca em <b>Entrar</b> ou <b>Ignorar</b>. Sem custo por envio, sem lista comprada. Limite anti-spam: no máximo 1 alerta por dia por aparelho.</p>
  <div class="row" style="display:flex;gap:8px;flex-wrap:wrap">
    <a class="btn btn-blue btn-sm" href="/alertas" target="_blank" rel="noopener">👀 Abrir página de aceite</a>
    <button class="btn btn-ghost btn-sm" onclick="A.refreshDistribui()">↻ Atualizar números</button>
  </div>`;
  if (!d) return h+`<div class="empty">Carregando a rede de alertas…</div>`;
  const themeOpts=Object.entries(d.themes).map(([k,v])=>`<option value="${k}">${esc(v)} (${d.byTheme[k]||0} inscritos)</option>`).join('');
  const regionOpts=Object.entries(d.regions).map(([k,v])=>`<option value="${k}">${esc(v)} (${d.byRegion[k]||0})</option>`).join('');
  h+=`<div class="card"><h3>Base que aceitou receber: ${d.total} aparelho(s)</h3>
  <p class="small muted">Por tema: ${Object.entries(d.themes).map(([k,v])=>esc(v)+': <b>'+(d.byTheme[k]||0)+'</b>').join(' · ')}</p>
  <p class="small muted">Por região: ${Object.entries(d.regions).map(([k,v])=>esc(v)+': <b>'+(d.byRegion[k]||0)+'</b>').join(' · ')}</p></div>
  <form class="card" onsubmit="return A.sendDistribui(event)">
    <h3>Disparar alerta</h3>
    <label>Tema</label><select name="theme" required>${themeOpts}</select>
    <label>Região</label><select name="region" required>${regionOpts}</select>
    <label>Título do alerta</label><input name="title" maxlength="90" required placeholder="Ex.: Precisa de cuidador hoje em Contagem?">
    <label>Texto</label><textarea name="body" maxlength="220" required rows="3" placeholder="Ex.: Plantão de 12h a partir de R$195, preço na tela. Toque em Entrar se quiser."></textarea>
    <label>Link de quem tocar em Entrar</label><input name="url" required value="https://cuidagoapp.com.br/baixar">
    <label style="display:flex;gap:8px;align-items:center;margin:12px 0"><input type="checkbox" name="testOnly" style="width:22px;height:22px"> Só teste (só aparelhos marcados como teste, não vai para a base)</label>
    <button class="btn btn-red" type="submit" style="width:100%">📣 Disparar alerta</button>
  </form>
  <h2>Disparos anteriores</h2>`;
  if (!d.campaigns.length) h+=`<div class="empty">Nenhum disparo ainda. Encha a base divulgando <b>cuidagoapp.com.br/alertas</b> (QR na farmácia, link no Instagram, páginas do Google).</div>`;
  else h+=d.campaigns.map(c=>`<div class="card"><h3 style="margin:0">${esc(c.title)}${c.testOnly?' <span class="small">(teste)</span>':''}</h3>
    <p class="small">${esc(c.body)}</p>
    <div class="meta">${esc(d.themes[c.theme]||c.theme)} · ${esc(d.regions[c.region]||c.region)} · ${dt(c.createdAt)}<br>
    Entregues ao push: <b>${c.sent}</b> · Recebidos no aparelho: <b>${c.received}</b> · Entraram: <b>${c.clicks}</b> · Ignoraram: <b>${c.ignores}</b> · Falhas: ${c.failed} · Segurados pelo limite: ${c.skipped}</div></div>`).join('');
  return h;
}
function viewManagerAlerts(){
  const counts=A.manager.broadcastCounts||{};
  const people=A.manager.messagePeople||[];
  const options=[['person','👤 Uma pessoa (individual)'],['all','📣 Todos os cadastrados'],['caregiver','🧑‍⚕️ Cuidadores'],['cleaner','🧹 Faxineiros(as)'],['moto','🛵 Motoqueiros'],['driver','🚗 Motoristas'],['pharmacy','🏪 Lojas/farmácias'],['family','👨‍👩‍👧 Famílias/clientes']];
  // Quem veio do botão "Falar com ela" já está selecionado pelo id, mesmo
  // se a lista de pessoas ainda não carregou — antes o botão Enviar ficava
  // travado/desabilitado e a mensagem não ia (Bruno 2026-12-22).
  const selected=people.find(p=>p.id===A.messagePersonId) || (A.messagePersonId ? { id:A.messagePersonId, name:A.messagePersonName||'Pessoa selecionada', roleLabel:'', city:'', phone:'', email:'' } : null);
  let personHtml='';
  if (A.messageTarget==='person') {
    if (selected) {
      personHtml=`<div class="card" style="border:2px solid var(--blue);margin:10px 0">
        <div class="small muted">Vai receber individualmente:</div>
        <h3 style="margin:4px 0">${esc(messagePersonLabel(selected))}</h3>
        <div class="meta">${esc(messagePersonMeta(selected))}</div>
        <button class="btn btn-ghost btn-sm" type="button" onclick="A.clearMessagePerson()">Trocar pessoa</button>
      </div>`;
    } else {
      const q=normalizeMessageSearch(A.messagePersonSearch);
      const matches=people.filter(p=>{
        if(!q) return true;
        return normalizeMessageSearch([p.name,p.pharmacyName,p.email,p.phone,p.city,p.roleLabel].filter(Boolean).join(' ')).includes(q);
      }).slice(0,30);
      personHtml=`<label>Buscar pessoa cadastrada</label>
      <input id="message-person-search" value="${esc(A.messagePersonSearch||'')}" oninput="A.setMessagePersonSearch(this.value)" placeholder="Digite nome, telefone, e-mail ou cidade" autocomplete="off">
      <p class="small muted">Toque na pessoa certa para selecionar. ${people.length} pessoa(s) disponível(is).</p>
      <div style="display:grid;gap:8px;margin:10px 0">
      ${matches.length ? matches.map(p=>`<button class="btn btn-ghost" type="button" style="text-align:left;height:auto;padding:12px" onclick="A.selectMessagePerson('${p.id}')">
        <b>${esc(messagePersonLabel(p))}</b><br><span class="small muted">${esc(messagePersonMeta(p))}</span>
      </button>`).join('') : '<div class="empty">Nenhuma pessoa encontrada com essa busca.</div>'}
      </div>`;
    }
  }
  let h = `<h1>Mensagens da Gestora</h1>${banner()}<p class="muted small">Escolha uma pessoa ou um grupo. A mensagem fica na aba <b>Mensagens</b> de quem recebe e também vai como notificação no celular de quem permitiu alertas.</p>
  <form class="card" onsubmit="return A.sendAlert(event)">
  <label>Enviar para</label><select name="target" required onchange="A.setMessageTarget(this.value)">${options.map(([v,l])=>`<option value="${v}" ${A.messageTarget===v?'selected':''}>${l}${counts[v]!=null?' ('+counts[v]+')':''}</option>`).join('')}</select>
  ${personHtml}
  <p class="small muted">Nos grupos, quem cadastrou moto e carro recebe nos dois; em “todos”, recebe uma vez só.</p>
  <label>Título</label><input id="message-title" name="title" required maxlength="140" value="${esc(A.messageTitle||'')}" oninput="A.messageTitle=this.value" placeholder="Ex.: Atenção: novos plantões no fim de semana">
  <label>Mensagem</label><textarea name="message" required maxlength="2000" oninput="A.messageBody=this.value" placeholder="Escreva a mensagem…">${esc(A.messageBody||'')}</textarea>
  <label>📸 Print / imagem (opcional)</label>
  <p class="small muted">Anexe o print de quantos pedidos tiveram e quantas pessoas estão online, para estimular o pessoal a ficar online. A imagem aparece na mensagem de quem recebe.</p>
  <input type="file" id="message-image-file" accept="image/*" onchange="A.pickMessageImage(this)">
  ${A.messageImage?`<div style="margin:8px 0"><img src="${A.messageImage}" alt="Print escolhido" style="width:100%;max-height:320px;object-fit:contain;border-radius:12px;border:1px solid #ddd"><button class="btn btn-ghost btn-sm" type="button" onclick="A.clearMessageImage()">Tirar o print</button></div>`:''}
  <label style="display:block;border:2px solid #d40000;border-radius:12px;padding:12px;margin:12px 0">
    <input type="checkbox" id="message-sos" style="width:auto;transform:scale(1.5);margin-right:8px">
    <b>🚨 Enviar como notificação SOS direto na tela</b><br>
    <span class="small muted">Chega direto na tela de quem é <b>cadastrado, instalou o CuidaGo e aceitou notificações</b> — fica vibrando e, ao tocar, abre a tela vermelha piscando com sirene. <b>Não é WhatsApp.</b> Quem não instalou ou não aceitou notificação não recebe: essa pessoa precisa instalar uma vez e aceitar as notificações.</span>
  </label>
  <button class="btn btn-red" type="submit" ${A.messageTarget==='person'&&!selected?'disabled':''}>${A.messageTarget==='person'?'Enviar para esta pessoa':'Enviar mensagem'}</button></form><h2>Histórico de mensagens enviadas</h2>`;
  const list=A.manager.alerts||[];
  h += list.length ? list.map(a=>`<div class="card"><b>${esc(a.title)}</b><p>${esc(a.message)}</p>${a.image?`<img src="${a.image}" alt="Print enviado" style="width:100%;max-height:260px;object-fit:contain;border-radius:12px;margin:6px 0">`:''}
    <div class="small muted">${dt(a.createdAt)} · Para: <b>${esc(a.targetLabel||'Cuidadores')}</b>${a.recipientCount!=null?' · '+a.recipientCount+' pessoa(s)':''}${a.pushSent!=null?' · notificação entregue em '+a.pushSent+' aparelho(s)':''}</div>
    <button class="btn btn-ghost btn-sm" style="color:#b00020;border-color:#e5a3ad;margin-top:8px" onclick="A.deleteAlert('${a.id}')">🗑️ Apagar mensagem</button></div>`).join('')
    : '<div class="empty">Nenhuma mensagem enviada ainda.</div>';
  return h;
}
A.deleteAlert = async function(id){
  const a=(A.manager.alerts||[]).find(x=>x.id===id);
  if (!confirm('Apagar esta mensagem'+(a?' "'+a.title+'"':'')+'?\n\nEla some daqui e da tela de quem recebeu. A notificação que já chegou no celular da pessoa não tem como recolher.')) return;
  try { await api('DELETE','/manager/alerts/'+encodeURIComponent(id));
    A.manager.alerts=(A.manager.alerts||[]).filter(x=>x.id!==id);
    A.msg='Mensagem apagada. Ela sumiu daqui e da tela de quem recebeu.'; A.err=''; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.sendOrderMessage = async function(ev, orderId, source, familyId, familyName, label){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const message = String(f.get('message') || '').trim();
  if (!message) return false;
  const btn = ev.target.querySelector('button[type="submit"]'); if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
  try {
    const r = await api('POST','/manager/alerts',{ target:'person', recipientId:familyId,
      title:'Sobre seu pedido no CuidaGo', message,
      orderRef:{ source, id:orderId, label } });
    A.orderMsgDraft = '';
    A.msg = 'Mensagem enviada para ' + (r.recipientName || familyName || 'a cliente') + '. Está piscando no app dela até ela ler.';
    A.err = '';
    await A.refreshManagerOrders(false);
  } catch(e){ A.err = e.message; }
  render();
  return false;
};
A.clearMessageImage=function(){ A.messageImage=''; render(); };
A.pickMessageImage=function(input){
  const file=input && input.files && input.files[0]; if(!file) return;
  const img=new Image(); const url=URL.createObjectURL(file);
  img.onload=function(){
    try{
      const max=1280, scale=Math.min(1, max/Math.max(img.width,img.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(img.width*scale)); canvas.height=Math.max(1,Math.round(img.height*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      A.messageImage=canvas.toDataURL('image/jpeg',0.82); A.err='';
    }catch(e){ A.err='Não consegui ler essa imagem. Tente outro print.'; }
    URL.revokeObjectURL(url); render();
  };
  img.onerror=function(){ URL.revokeObjectURL(url); A.err='Não consegui ler essa imagem. Tente outro print.'; render(); };
  img.src=url;
};
A.sendAlert = async function(ev){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const target=f.get('target') || A.messageTarget;
  if (target==='person' && !A.messagePersonId) { A.err='Busque e selecione a pessoa que vai receber a mensagem.'; render(); return false; }
  const btn=ev.target.querySelector('button[type="submit"]'); if(btn){btn.disabled=true;btn.textContent='Enviando…';}
  const sos=!!(document.getElementById('message-sos')||{}).checked;
  try { const r=await api('POST','/manager/alerts',{target,recipientId:target==='person'?A.messagePersonId:'',title:f.get('title'), message:f.get('message'), image:A.messageImage||undefined, sos});
    A.manager.alerts=[r,...(A.manager.alerts||[])]; A.manager.broadcastCounts=r.counts||A.manager.broadcastCounts; A.manager.messagePeople=r.people||A.manager.messagePeople;
    A.messageTitle=''; A.messageBody=''; A.messageImage='';
    A.msg=(target==='person' ? 'Mensagem individual enviada para '+(r.recipientName||'a pessoa selecionada')+'.' : 'Mensagem enviada para '+(r.recipientCount||0)+' pessoa(s).')+' Notificação entregue em '+(r.pushSent||0)+' aparelho(s).'; render(); }
  catch(e){ A.err=e.message; render(); }
  return false;
};
function managerPersonFormHtml(role){
  const labels={caregiver:'cuidador(a)',cleaner:'faxineiro(a)',family:'cliente / família',transport:'motorista / motoqueiro',pharmacy:'loja / farmácia'};
  const label=labels[role]||role;
  let extra='';
  if (role==='caregiver') extra='<label>Anos de experiência (opcional)</label><input name="experienceYears" type="number" min="0" step="1" placeholder="Ex.: 3">';
  if (role==='cleaner') extra=`<label>Anos de experiência com faxina (opcional)</label><input name="experienceYears" type="number" min="0" step="1" placeholder="Ex.: 3">
    <label>Atestado de bons antecedentes (foto ou PDF)</label><input name="backgroundCheck" type="file" accept="image/*,application/pdf,.pdf">
    <p class="small muted">Faxina <b>não pede certificado</b>. Sem atestado ainda, entra pendente de documento e só fica online depois de enviar na aba Conta.</p>`;
  if (role==='transport') extra=`<label>Veículo: selecione moto, carro ou os dois</label>
    <label style="display:block"><input type="checkbox" name="vehicleMoto" style="width:auto"> 🛵 Moto</label>
    <label style="display:block"><input type="checkbox" name="vehicleCar" style="width:auto"> 🚗 Carro</label>
    <div class="row"><div><label>CNH</label><input name="cnh" placeholder="Número da CNH"></div>
    <div><label>Cidade onde atende</label><input name="city" placeholder="Qualquer cidade" list="cuidago-cidades"></div></div>
    <div class="row"><div><label>Placa da moto</label><input name="motoPlate" placeholder="ABC1D23"></div>
    <div><label>Placa do carro</label><input name="carPlate" placeholder="ABC1D23"></div></div>
    <label>Veículo do carro (modelo/cor)</label><input name="vehicle" placeholder="Ex.: Onix prata">
    <label>Atestado de bons antecedentes (foto ou PDF)</label><input name="backgroundCheck" type="file" accept="image/*,application/pdf,.pdf">
    <p class="small muted">Se você não enviar agora, a pessoa entra <b>pendente de documento</b> e só fica online depois de enviar o atestado na aba Conta. No primeiro acesso, ela lê e aceita os Termos do motorista/motoqueiro.</p>`;
  if (role==='pharmacy') extra=`<label>Nome da empresa / farmácia</label><input name="pharmacyName" required placeholder="Ex.: Farmácia Saúde">
    <div class="row"><div><label>CNPJ</label><input name="cnpj" placeholder="Somente números"></div>
    <div><label>Responsável</label><input name="responsible" placeholder="Nome do responsável"></div></div>
    <label>Rua</label><input name="phStreet" required placeholder="Rua da empresa">
    <div class="row"><div><label>Número</label><input name="phNumber"></div>
    <div><label>Bairro</label><input name="phNeighborhood"></div>
    <div><label>Cidade</label><input name="phCity" required placeholder="Cidade" list="cuidago-cidades"></div></div>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="ownDelivery" checked style="width:auto;margin-right:8px">Empresa também entrega por conta própria</label>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="motoDelivery" checked style="width:auto;margin-right:8px">Aceita entrega CuidaGo (moto/carro acionado ao pagar)</label>`;
  return `<form class="card" onsubmit="return A.addManagerPerson(event,'${role}')">
  <h3 style="margin-top:0">➕ Adicionar ${label} manualmente</h3>
  <p class="small muted">Você cadastra e já fica <b>aprovado(a)</b> por você. Defina uma senha provisória e passe para a pessoa/empresa entrar com o e-mail dela.${role==='caregiver'?' Sem certificado/atestado ainda, entra marcada como pendente de documento.':role==='cleaner'?' Sem atestado ainda, entra marcada como pendente de documento.':role==='transport'?' Sem atestado ainda, entra pendente de documento e não fica online.':''}</p>
  <label>${role==='pharmacy'?'Nome do responsável / contato':'Nome completo'}</label><input name="name" required placeholder="Nome">
  <label>E-mail (login no app)</label><input name="email" type="email" required placeholder="pessoa@email.com">
  <label>Telefone / WhatsApp</label><input name="phone" required placeholder="(31) 99999-9999">
  <label>CPF (opcional)</label><input name="cpf" placeholder="Somente números">
  ${extra}
  <label>Senha provisória (mínimo 6 caracteres)</label><input name="password" required minlength="6" placeholder="Senha para passar para a pessoa">
  <button class="btn btn-green" type="submit">Adicionar ${label}</button></form>`;
}
function managerEditPersonHtml(u){
  const ph=u.pharmacy||{};
  const addr=ph.address||{};
  return `<details style="margin-top:8px"><summary class="small"><b>✏️ Editar / desativar</b></summary>
  <form onsubmit="return A.editManagerPerson(event,'${u.id}')" style="margin-top:8px">
  <label>Nome</label><input name="name" value="${esc(u.name||'')}">
  <label>E-mail de login</label><input name="email" type="email" value="${esc(u.email||'')}">
  <label>Telefone</label><input name="phone" value="${esc(u.phone||'')}">
  <label>CPF</label><input name="cpf" value="${esc(u.cpf||'')}">
  ${['courier','driver'].includes(u.role)?`<div class="row"><div><label>CNH</label><input name="cnh" value="${esc(u.cnh||'')}"></div>
  <div><label>Placa</label><input name="plate" value="${esc(u.plate||'')}"></div>
  <div><label>Cidade</label><input name="city" value="${esc(u.city||'')}" list="cuidago-cidades"></div></div>
  ${u.role==='driver'?`<label>Veículo</label><input name="vehicle" value="${esc(u.vehicle||'')}">`:''}`:''}
  ${u.role==='pharmacy'?`<label>Nome da empresa</label><input name="pharmacyName" value="${esc(ph.name||u.name||'')}">
  <div class="row"><div><label>CNPJ</label><input name="cnpj" value="${esc(ph.cnpj||u.cnpj||'')}"></div>
  <div><label>Responsável</label><input name="responsible" value="${esc(ph.responsible||'')}"></div></div>
  <label>Rua</label><input name="phStreet" value="${esc(addr.street||'')}">
  <div class="row"><div><label>Número</label><input name="phNumber" value="${esc(addr.number||'')}"></div>
  <div><label>Bairro</label><input name="phNeighborhood" value="${esc(addr.neighborhood||'')}"></div>
  <div><label>Cidade</label><input name="phCity" value="${esc(addr.city||'')}" list="cuidago-cidades"></div></div>
  <label style="display:block;margin:8px 0"><input type="checkbox" name="ownDelivery" ${ph.ownDelivery!==false?'checked':''} style="width:auto;margin-right:8px">Entrega própria da empresa</label>
  <label style="display:block;margin:8px 0"><input type="checkbox" name="motoDelivery" ${ph.motoDelivery!==false?'checked':''} style="width:auto;margin-right:8px">Entrega CuidaGo (moto/carro)</label>`:''}
  <label>Nova senha provisória (opcional)</label><input name="password" minlength="6" placeholder="Deixe vazio para manter">
  <button class="btn btn-blue btn-sm" type="submit">Salvar edição</button>
  ${u.disabledAt
    ? `<button type="button" class="btn btn-green btn-sm" onclick="A.toggleManagerPerson('${u.id}',false)">Reativar</button>`
    : `<button type="button" class="btn btn-ghost btn-sm" onclick="A.toggleManagerPerson('${u.id}',true)">Desativar (sem excluir)</button>`}
  </form></details>`;
}
A.setPeopleSearch=function(v){A.peopleSearch=v;render();const el=document.getElementById('people-search');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length);}};
A.setPeopleFilter=function(kind,v){if(kind==='role')A.peopleRoleFilter=v;else A.peopleStatusFilter=v;render();};
A.blockManagerPerson=async function(userId,blocked){
  if(!confirm(blocked?'Bloquear esta pessoa? Ela perde o acesso e sai do online.':'Liberar esta pessoa novamente?'))return;
  try{await api('PATCH','/manager/people/'+userId,{approvalStatus:blocked?'rejected':'approved',disabled:blocked});
    A.manager.people=await api('GET','/manager/people');A.msg=blocked?'Pessoa bloqueada.':'Pessoa liberada.';A.err='';}
  catch(e){A.err=e.message;} render();
};
function managerPersonMatches(u){
  const q=String(A.peopleSearch||'').trim().toLowerCase();
  if(q && ![u.name,u.email,u.phone,u.city,u.plate,u.cnpj,u.id,u.pharmacyName,u.cpf,u.cnh,u.motoPlate,u.carPlate,(u.plates&&u.plates.moto),(u.plates&&u.plates.car)].filter(Boolean).join(' ').toLowerCase().includes(q))return false;
  if(A.peopleRoleFilter==='cleaner'&&!(u.role==='caregiver'&&u.professionalType==='cleaner'))return false;
  if(A.peopleRoleFilter==='caregiver'&&!(u.role==='caregiver'&&u.professionalType!=='cleaner'))return false;
  if(A.peopleRoleFilter==='courier'&&!((u.vehicleTypes||[]).includes('moto')||u.role==='courier'))return false;
  if(A.peopleRoleFilter==='driver'&&!((u.vehicleTypes||[]).includes('car')||u.role==='driver'))return false;
  if(!['all','courier','driver','cleaner','caregiver'].includes(A.peopleRoleFilter)&&u.role!==A.peopleRoleFilter)return false;
  const st=A.peopleStatusFilter;
  if(st==='online'&&!(u.online&&!(u.role==='caregiver'&&((u.professionalType!=='cleaner'&&!u.certPhoto)||!(u.backgroundCheck&&u.backgroundCheck.dataUrl)))))return false;
  if(st==='pending'&&!(u.approvalStatus==='pending'||(u.role==='caregiver'&&((u.professionalType!=='cleaner'&&!u.certPhoto)||!(u.backgroundCheck&&u.backgroundCheck.dataUrl)))||(['courier','driver'].includes(u.role)&&!(u.backgroundCheck&&u.backgroundCheck.dataUrl))))return false;
  if(st==='blocked'&&!(u.disabledAt||u.approvalStatus==='rejected'||u.certReview==='blocked'))return false;
  if(st==='recent'&&Date.now()-(u.createdAt||0)>7*86400000)return false;
  if(st==='noSecurity'&&u.hasSecurityQuestion)return false;
  return true;
}
function managerBlockButton(u){
  const blocked=!!(u.disabledAt||u.approvalStatus==='rejected'||u.certReview==='blocked');
  return blocked?`<button class="btn btn-green btn-sm" onclick="A.blockManagerPerson('${u.id}',false)">✅ Liberar</button>`
    :`<button class="btn btn-red btn-sm" onclick="A.blockManagerPerson('${u.id}',true)">🚫 Bloquear</button>`;
}

function personAvatarHtml(u){
  if (u.photo) return `<img class="person-avatar" src="${esc(u.photo)}" alt="Foto de ${esc(u.name||'')}" loading="lazy">`;
  const ini = String(u.name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase() || '?';
  // Iniciais em círculo NÃO são foto: é o desenho de "sem foto" (Bruno 22/12).
  return `<div class="person-avatar person-avatar-fallback" title="Sem foto do rosto — só iniciais" aria-label="Sem foto do rosto">${esc(ini)}<span style="display:block;font-size:9px;line-height:1">sem foto</span></div>`;
}
function docThumbHtml(label, dataUrl, openCall, missingText){
  const isImage = dataUrl && String(dataUrl).startsWith('data:image/');
  const visual = isImage
    ? `<img src="${esc(dataUrl)}" alt="${esc(label)}" loading="lazy">`
    : dataUrl
      ? `<div class="doc-missing" style="background:#f4f8ff;border-style:solid;border-color:var(--line);color:var(--blue-dark)">📄 PDF enviado</div>`
      : `<div class="doc-missing">⚠️ ${esc(missingText||'não enviado')} — documento não enviado</div>`;
  return `<div class="doc-thumb">${visual}<div class="doc-label">${esc(label)}</div>${dataUrl&&openCall?`<button type="button" class="btn btn-ghost btn-sm" onclick="${openCall}">Abrir</button>`:''}</div>`;
}
function verificationPillsHtml(u){
  const v=u.documentVerification||{}; const labels={certificate:'certificado',background:'atestado',identity:'RG/CNH',cnh:'CNH',cnpj:'CNPJ'};
  const pills=[];
  if(u.role==='pharmacy') pills.push('<span class="pill green">🏪 loja usa logotipo — sem foto de rosto</span>');
  else if(u.identityVerification&&u.identityVerification.status==='live-camera'&&u.identityVerification.needsVisualReview) pills.push('<span class="pill amber">📸 rosto ao vivo — conferir foto (pode ser desenho/tela)</span>');
  else if(u.identityVerification&&u.identityVerification.status==='live-camera') pills.push('<span class="pill green">📸 rosto ao vivo</span>');
  else if(u.photo) pills.push('<span class="pill red">⚠️ FOTO SUSPEITA — antiga/sem prova ao vivo, pode ser desenho: refazer</span>');
  else pills.push('<span class="pill red">⚠️ SEM FOTO DO ROSTO</span>');
  Object.keys(labels).forEach(k=>{ if(v[k]&&v[k].status==='verified') pills.push(v[k].needsVisualReview?'<span class="pill amber">📄 '+labels[k]+' — conferir documento (PDF ou imagem chapada)</span>':'<span class="pill green">✅ '+labels[k]+' conferido</span>'); });
  // Pergunta de segurança (Bruno 2026-12-22): Bruno acompanha quem ainda
  // não definiu; a resposta nunca aparece para ninguém.
  if (u.role!=='manager') pills.push(u.hasSecurityQuestion
    ? '<span class="pill green">🔑 pergunta de segurança definida</span>'
    : '<span class="pill amber">🔑 sem pergunta de segurança</span>');
  return pills.length?'<div class="person-status">'+pills.join(' ')+'</div>':'';
}
function managerDocumentOf(u,type){ return ((u&&u.documents)||[]).find(d=>d.type===type)||null; }
function managerRemovePhotoButton(u){
  if (!u || u.role==='pharmacy' || u.role==='manager' || !u.photo) return '';
  return `<button type="button" class="btn btn-red btn-sm" onclick="A.removeManagerPhoto('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}')">🗑️ Eliminar foto (desenho)</button>`;
}
A.removeManagerPhoto = async function(userId, name){
  if (!confirm('Eliminar a foto de ' + (name||'esta pessoa') + '?\n\nUse quando a foto for desenho/avatar, não o rosto real. A foto some do cadastro, a pessoa sai do online e só volta a ficar online depois de tirar a foto do rosto ao vivo, pela câmera. Ela recebe o aviso vermelho no app.')) return;
  try {
    const r = await api('POST','/manager/people/'+encodeURIComponent(userId)+'/remove-photo',{});
    A.msg = r.note || 'Foto eliminada.'; A.err='';
    try { A.manager.people = await api('GET','/manager/people'); } catch(e){}
  } catch(e){ A.err=e.message; A.msg=''; }
  render();
};
function managerNotifyPhotoButton(u){
  if (!u || u.role==='pharmacy' || u.role==='manager') return '';
  if (u.photo && !u.photoSuspect && !u.needsFacePhoto) return '';
  const last = u.photoNotifiedAt ? `<span class="pill amber">notificado(a) em ${dt(u.photoNotifiedAt)}${u.photoNotifyCount>1?' ('+u.photoNotifyCount+'x)':''}</span>` : '';
  return `<button type="button" class="btn btn-red btn-sm" onclick="A.notifyFacePhoto('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}')">🔔 Notificar: falta foto do rosto</button>${last}`;
}
// Botão "Falar com ela/ele" (Bruno 2026-12-22): do pedido ou do perfil,
// abre Mensagens já com a pessoa selecionada, canal interno do app.
A.talkToPerson = function(id, name){
  if (!id) return;
  A.openManagerOrderId = '';
  A.messageTarget = 'person';
  A.messagePersonId = id;
  A.messagePersonName = name || '';
  A.messagePersonSearch = '';
  if (!A.messageTitle) A.messageTitle = 'Sobre seu pedido no CuidaGo';
  A.goTab('alerts');
  // goTab limpa msg/err: a orientação entra depois, senão some (Bruno 22/12).
  A.msg = 'Escreva a mensagem para ' + (name || 'esta pessoa') + ' e toque em Enviar. Chega piscando na aba Mensagens dela e como notificação no celular, se ela permitiu alertas.';
  A.err = '';
  render();
};
function managerTalkButton(u){
  if (!u || !u.id) return '';
  const first = String(u.name || '').trim().split(/\s+/)[0] || 'a pessoa';
  return `<button type="button" class="btn btn-green btn-sm" onclick="A.talkToPerson('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}')">💬 Falar com ${esc(first)}</button>`;
}
function managerProvisionalButton(u){
  if (!u || !u.id) return '';
  const pill = u.mustChangePassword ? '<span class="pill amber">🔑 provisória aguardando troca</span>' : '';
  const ask = !u.hasSecurityQuestion
    ? `<button type="button" class="btn btn-ghost btn-sm" onclick="A.askSecurityQuestion('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}')">🔑 Pedir para definir pergunta de segurança</button>` : '';
  return `<button type="button" class="btn btn-blue btn-sm" onclick="A.sendProvisional('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}')">🔑 Enviar senha provisória</button>${pill}${ask}`;
}
A.askSecurityQuestion = function(id, name){
  A.messageTitle = '🔑 Defina sua pergunta de segurança no CuidaGo';
  A.messageBody = 'Olá' + (name ? ', ' + String(name).split(/\s+/)[0] : '') + '! Aqui é a Prepara Téc, do CuidaGo. Para você nunca ficar sem acesso se esquecer a senha, defina sua pergunta de segurança: abra o app, toque na aba Conta e salve uma pergunta e resposta que só você sabe (ex.: Qual o nome da sua mãe?). Depois, se esquecer a senha, você responde a pergunta e cria a senha nova na hora, sozinho(a). Obrigado!';
  A.talkToPerson(id, name);
};
A.sendProvisional = async function(userId, name){
  if (!confirm('Enviar senha para ' + (name||'esta pessoa') + ' com UM clique?\n\nDispara de uma vez: alerta na tela do celular dela + e-mail automático (se ligado) + aviso no app. O WhatsApp abre pronto no painel para você tocar, porque automático no WhatsApp exige API oficial paga da Meta. Ela entra e o app obriga criar a senha nova na hora. Vale 48 horas, uso único. A senha atual dela para de funcionar.')) return;
  try {
    const r = await api('POST','/manager/people/'+encodeURIComponent(userId)+'/send-provisional',{});
    A.msg = r.note || ('Senha provisória enviada para ' + (name||'a pessoa') + '.');
    A.err='';
    // Push falhou: abre o painel de repasse (WhatsApp/copiar). A pendência
    // só sai da lista e o contador só cai após confirmar o repasse.
    A.passwordRelay = r.relay || null;
    if (A.passwordRelay) { A.passwordRelay.channels = r.channels || []; A.passwordRelay.resolved = !!(r.pushSent || r.emailSent); }
    if (r.passwordPendencies) applyPasswordPendencies(r.passwordPendencies);
    try { A.manager.people = await api('GET','/manager/people'); } catch(e){}
    if (A.tab==='passwords') await A.refreshPasswordPendencies(false);
  } catch(e){ A.err=e.message; A.msg=''; }
  render();
};
A.notifyFacePhoto = async function(userId, name){
  if (!confirm('Notificar ' + (name||'esta pessoa') + ' agora?\n\nVai aparecer um ALERTA VERMELHO no topo do app dela: “Favor colocar a foto do seu rosto”, com botão para tirar a foto pela câmera. Também chega mensagem e push no celular, se ela tiver ativado.')) return;
  try {
    const r = await api('POST','/manager/people/'+encodeURIComponent(userId)+'/notify-photo',{});
    A.msg = r.note || ('Notificação enviada para ' + (name||'a pessoa') + '.');
    A.err='';
    try { A.manager.people = await api('GET','/manager/people'); } catch(e){}
  } catch(e){ A.err=e.message; A.msg=''; }
  render();
};
function viewManagerPeople(){
  const allPeople = A.manager.people || [];
  const people = allPeople.filter(managerPersonMatches);
  const caregivers = people.filter(u=>u.role==='caregiver'&&u.professionalType!=='cleaner');
  const cleaners = people.filter(u=>u.role==='caregiver'&&u.professionalType==='cleaner');
  const families = people.filter(u=>u.role==='family');
  let h = `<h1>Pessoas</h1>${banner()}${passwordRelayPanelHtml()}`;
  h += `<div class="card"><h3 style="margin-top:0">🔎 Buscar e filtrar (${people.length} de ${allPeople.length})</h3>
  <label>Nome, e-mail, telefone, cidade ou placa</label><input id="people-search" value="${esc(A.peopleSearch||'')}" oninput="A.setPeopleSearch(this.value)" placeholder="Digite para achar na hora">
  <div class="row"><div><label>Tipo</label><select onchange="A.setPeopleFilter('role',this.value)">
    ${[['all','Todos'],['caregiver','Cuidadores'],['cleaner','Faxineiros'],['family','Familiares'],['driver','Motoristas'],['courier','Motoqueiros'],['pharmacy','Lojas/farmácias'],['rental','Locadores'],['company','Empresas (missões)'],['worker','Trabalhadores (missões)']].map(([v,l])=>`<option value="${v}" ${A.peopleRoleFilter===v?'selected':''}>${l}</option>`).join('')}</select></div>
  <div><label>Situação</label><select onchange="A.setPeopleFilter('status',this.value)">
    ${[['all','Todas'],['recent','Novos 7 dias'],['online','Online'],['pending','Pendentes'],['blocked','Bloqueados'],['noSecurity','🔑 Sem pergunta de segurança']].map(([v,l])=>`<option value="${v}" ${A.peopleStatusFilter===v?'selected':''}>${l}</option>`).join('')}</select></div></div>
  <p class="small muted">Você pode adicionar, editar, bloquear, reativar e excluir qualquer cadastro aqui. Excluir preserva pedidos e financeiro antigos.</p></div>`;
  const semPergunta = allPeople.filter(u=>u.role!=='manager'&&!u.hasSecurityQuestion).length;
  h += `<div class="card"><h3 style="margin-top:0">🔑 Pergunta de segurança</h3>
  <p class="small muted">${semPergunta
    ? `<b>${semPergunta} pessoa(s) ainda não definiram</b> a pergunta de segurança (cadastro antigo). Elas não ficam travadas: o código automático e o seu botão de um clique continuam valendo, e o app pede para elas definirem na Conta ao entrar.`
    : '✅ Todo mundo já definiu a pergunta de segurança e refaz a senha sozinho se esquecer.'}</p>
  ${semPergunta?`<button type="button" class="btn btn-blue btn-sm" onclick="A.managerQuickPeople('all','noSecurity')">Ver quem ainda não definiu</button>`:''}</div>`;
  h += `<div class="card"><h3 style="margin-top:0">📄 Documentos entram automático</h3>
  <p class="small muted">Foto do rosto é tirada ao vivo pela câmera, sem galeria. Certificado, atestado, RG/CNH, CNH e CNPJ são conferidos pelo conteúdo na hora; documento errado/ilegível/de outra pessoa bloqueia. Quando passa, cuidador/motorista/motoqueiro já entra sem seu OK; confira aqui e bloqueie se algo estiver errado.</p></div>`;
  h += managerPersonFormHtml('caregiver');
  h += `<h2>Cuidadores(as) (${caregivers.length})</h2>`;
  if (!caregivers.length) h += `<div class="empty">Nenhum(a) cuidador(a) cadastrado(a) ainda.</div>`;
  caregivers.forEach(u=>{
    const hasBg = !!(u.backgroundCheck && u.backgroundCheck.dataUrl);
    const hasCert = !!u.certPhoto;
    const missing = [!u.photo?'foto do rosto':null, !hasCert?'certificado':null, !hasBg?'atestado de bons antecedentes':null].filter(Boolean);
    const blocked = !!(u.disabledAt || u.approvalStatus==='rejected' || u.certReview==='blocked');
    const status = blocked
      ? '<span class="pill red">🚫 Bloqueado(a) — não fica online</span>'
      : missing.length
        ? `<span class="pill amber">⏳ Pendente: falta ${esc(missing.join(' e '))} — não fica online nem aceita plantão</span>`
        : u.certReview==='renewal'
          ? `<span class="pill amber">✅ Liberado(a)${u.online?' e online':' (offline)'} · renovação do certificado pedida</span>`
          : `<span class="pill green">✅ Liberado(a)${u.online?' e online':' (offline)'}</span>`;
    h += `<div class="card person-card" id="manager-person-${u.id}" style="${A.highlightPersonId===u.id?'border:3px solid var(--blue)':''}">
    <div class="person-head">${personAvatarHtml(u)}<div><h3>${esc(u.name||'')}</h3>
    <div class="meta">${esc(u.email||'')} · ${esc(u.phone||'')} ${u.experienceYears!=null?'· '+u.experienceYears+' ano(s) de experiência':''}</div></div></div>
    <div class="person-status">${status} ${u.sex==='female'?'<span class="pill blue">👩 mulher</span>':u.sex==='male'?'<span class="pill blue">👨 homem</span>':'<span class="pill amber">sexo não informado</span>'}${Date.now()-(u.createdAt||0)<86400000?' <span class="pill blue">novo hoje</span>':''}</div>
    ${verificationPillsHtml(u)}
    <div class="doc-thumbs">
      ${docThumbHtml('Certificado', hasCert?u.certPhoto:null, `A.openManagerCertificate('${u.id}')`, 'sem certificado')}
      ${docThumbHtml('Atestado', hasBg?u.backgroundCheck.dataUrl:null, `A.openManagerBackgroundCheck('${u.id}')`, 'sem atestado')}
    </div>
    <div class="row" style="flex-wrap:wrap;margin-top:8px">
    ${managerTalkButton(u)}${managerProvisionalButton(u)}${managerNotifyPhotoButton(u)}${managerRemovePhotoButton(u)}
    <button type="button" class="btn btn-ghost btn-sm" onclick="A.certReview('${u.id}','renewal')">Pedir renovação (1 mês)</button>
    ${managerBlockButton(u)}<button type="button" class="btn btn-red btn-sm" onclick="A.deleteManagerPerson('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}','cuidador(a)')">Excluir cuidador(a)</button>
    </div>${managerEditPersonHtml(u)}</div>`;
  });
  h += managerPersonFormHtml('cleaner');
  h += `<h2>🧹 Faxineiros(as) (${cleaners.length})</h2>`;
  if (!cleaners.length) h += `<div class="empty">Nenhum(a) faxineiro(a) cadastrado(a) ainda.</div>`;
  cleaners.forEach(u=>{
    const hasBg=!!(u.backgroundCheck&&u.backgroundCheck.dataUrl);
    const blocked=!!(u.disabledAt||u.approvalStatus==='rejected'||u.certReview==='blocked');
    const status=blocked?'<span class="pill red">🚫 Bloqueado(a) — não fica online</span>'
      :(!u.photo||!hasBg)?`<span class="pill amber">⏳ Pendente: falta ${[!u.photo?'foto do rosto':null,!hasBg?'atestado de bons antecedentes':null].filter(Boolean).join(' e ')} — não fica online nem aceita faxina</span>`
      :`<span class="pill green">✅ Liberado(a)${u.online?' e online':' (offline)'}</span>`;
    h+=`<div class="card person-card" id="manager-person-${u.id}" style="${A.highlightPersonId===u.id?'border:3px solid var(--blue)':''}">
    <div class="person-head">${personAvatarHtml(u)}<div><h3>${esc(u.name||'')}</h3>
    <div class="meta">${esc(u.email||'')} · ${esc(u.phone||'')} ${u.experienceYears!=null?'· '+u.experienceYears+' ano(s) de experiência':''}</div></div></div>
    <div class="person-status">${status} ${u.sex==='female'?'<span class="pill blue">👩 mulher</span>':u.sex==='male'?'<span class="pill blue">👨 homem</span>':'<span class="pill amber">sexo não informado</span>'}</div>
    ${verificationPillsHtml(u)}
    <div class="doc-thumbs">${docThumbHtml('Atestado', hasBg?u.backgroundCheck.dataUrl:null, `A.openManagerBackgroundCheck('${u.id}')`, 'sem atestado')}</div>
    <div class="row" style="flex-wrap:wrap;margin-top:8px">${managerTalkButton(u)}${managerProvisionalButton(u)}${managerNotifyPhotoButton(u)}${managerRemovePhotoButton(u)}${managerBlockButton(u)}<button type="button" class="btn btn-red btn-sm" onclick="A.deleteManagerPerson('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}','faxineiro(a)')">Excluir faxineiro(a)</button></div>${managerEditPersonHtml(u)}</div>`;
  });
  const couriers = people.filter(u=>['courier','driver'].includes(u.role));
  const pharmacyUsers = people.filter(u=>u.role==='pharmacy');
  h += managerPersonFormHtml('transport');
  h += `<h2>🛵 Motoqueiros e 🚗 motoristas (${couriers.length})</h2>
  <p class="small muted">Quem se cadastra em qualquer cidade aparece aqui <b>já liberado para trabalhar</b>, sem esperar seu OK. Se algo estiver errado, bloqueie, desative ou exclua.</p>`;
  if (!couriers.length) h += `<div class="empty">Nenhum motoqueiro cadastrado ainda.</div>`;
  couriers.forEach(u=>{
    const hasBg = !!(u.backgroundCheck && u.backgroundCheck.dataUrl);
    const hasCnh = !!(u.cnhPhoto || managerDocumentOf(u,'cnh'));
    const blocked = !!(u.disabledAt || u.approvalStatus==='rejected');
    const status = blocked
      ? '<span class="pill red">🚫 Bloqueado — não fica online</span>'
      : (!u.photo || !hasBg || !hasCnh)
        ? `<span class="pill amber">⏳ Pendente: falta ${[!u.photo?'foto do rosto':null,!hasCnh?'foto da CNH':null,!hasBg?'atestado de bons antecedentes':null].filter(Boolean).join(' e ')} — não fica online nem aceita corrida</span>`
        : `<span class="pill green">✅ Liberado${u.online?' e online':' (offline)'}</span>`;
    h += `<div class="card person-card" id="manager-person-${u.id}" style="${A.highlightPersonId===u.id?'border:3px solid var(--blue)':''}">
    <div class="person-head">${personAvatarHtml(u)}<div><h3>${esc(u.name||'')}</h3>
    <div class="meta">${esc(u.email||'')} · ${esc(u.phone||'')} · placa ${esc(u.plate||'—')} · ${esc(u.city||'')}</div></div></div>
    <div class="person-status">${status}${Date.now()-(u.createdAt||0)<86400000?' <span class="pill blue">novo hoje</span>':''}</div>
    ${verificationPillsHtml(u)}
    <div class="doc-thumbs">
      ${docThumbHtml('CNH', u.cnhPhoto||(managerDocumentOf(u,'cnh')||{}).dataUrl||null, `A.openManagerDocument('${u.id}','cnh')`, 'sem CNH')}
      ${docThumbHtml('Atestado', hasBg?u.backgroundCheck.dataUrl:null, `A.openManagerBackgroundCheck('${u.id}')`, 'sem atestado')}
      ${u.motoPhoto?docThumbHtml('Veículo', u.motoPhoto, `A.openManagerVehiclePhoto('${u.id}')`, ''):''}
    </div>
    <div class="row" style="flex-wrap:wrap;margin-top:8px">
    ${u.approvalStatus!=='approved'&&hasBg&&!blocked?`<button class="btn btn-green btn-sm" onclick="A.approvePerson('${u.id}','approve')">✅ Liberar</button>`:''}
    ${u.approvalStatus!=='rejected'?`<button class="btn btn-red btn-sm" onclick="A.approvePerson('${u.id}','reject')">Bloquear</button>`:''}
    ${managerTalkButton(u)}${managerProvisionalButton(u)}${managerNotifyPhotoButton(u)}${managerRemovePhotoButton(u)}
    <button class="btn btn-red btn-sm" onclick="A.deleteManagerPerson('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}','motoqueiro')">Excluir</button></div>${managerEditPersonHtml(u)}</div>`;
  });
  h += managerPersonFormHtml('pharmacy');
  h += `<h2>🏪 Lojas parceiras — farmácia, supermercado e quem vende (${pharmacyUsers.length})</h2>
  <p class="small muted">Aprove para a farmácia cadastrar produtos e vender. Comissão você define em Finanças.</p>`;
  if (!pharmacyUsers.length) h += `<div class="empty">Nenhuma farmácia cadastrada ainda.</div>`;
  pharmacyUsers.forEach(u=>{
    h += `<div class="card" id="manager-person-${u.id}" style="${A.highlightPersonId===u.id?'border:3px solid var(--blue)':''}"><div class="person-head">${u.pharmacy&&u.pharmacy.logo?`<img class="person-avatar" src="${esc(u.pharmacy.logo)}" alt="Logotipo da loja" loading="lazy">`:'<div class="person-avatar person-avatar-fallback" aria-hidden="true">🏪</div>'}<div><h3>${esc(u.name||'')}</h3></div></div>${Date.now()-(u.createdAt||0)<86400000?'<span class="pill blue">novo hoje</span>':''}
    <div class="meta">${esc(u.email||'')} · ${esc(u.phone||'')} · CNPJ ${esc(u.cnpj||'—')}</div>
    <span class="pill ${u.approvalStatus==='approved'?'green':u.approvalStatus==='rejected'?'red':'amber'}">${u.approvalStatus==='approved'?'aprovada':u.approvalStatus==='rejected'?'recusada':'aguardando aprovação'}</span>
    ${verificationPillsHtml(u)}
    <div class="doc-thumbs">${docThumbHtml('CNPJ/alvará', (managerDocumentOf(u,'cnpj')||{}).dataUrl||null, `A.openManagerDocument('${u.id}','cnpj')`, 'sem CNPJ')}</div>
    <div class="row" style="flex-wrap:wrap;margin-top:8px">
    ${u.approvalStatus!=='approved'?`<button class="btn btn-green btn-sm" onclick="A.approvePerson('${u.id}','approve')">✅ Aprovar loja/farmácia</button>`:''}
    ${u.approvalStatus!=='rejected'?`<button class="btn btn-red btn-sm" onclick="A.approvePerson('${u.id}','reject')">Recusar</button>`:''}
    ${managerTalkButton(u)}${managerProvisionalButton(u)}${managerNotifyPhotoButton(u)}${managerRemovePhotoButton(u)}
    <button class="btn btn-red btn-sm" onclick="A.deleteManagerPerson('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}','empresa')">Excluir</button></div>${u.disabledAt?'<span class="pill red">desativada</span>':''}${managerEditPersonHtml(u)}</div>`;
  });
  h += managerPersonFormHtml('family');
  h += `<h2>Clientes / Famílias (${families.length})</h2>`;
  if (!families.length) h += `<div class="empty">Nenhum cliente cadastrado ainda.</div>`;
  families.forEach(u=>{
    h += `<div class="card person-card" id="manager-person-${u.id}" style="${A.highlightPersonId===u.id?'border:3px solid var(--blue)':''}">
    <div class="person-head">${personAvatarHtml(u)}<div><h3>${esc(u.name||'')}</h3>${Date.now()-(u.createdAt||0)<86400000?'<span class="pill blue">novo hoje</span>':''}
    <div class="meta">${esc(u.email||'')} · ${esc(u.phone||'')}</div></div></div>
    ${verificationPillsHtml(u)}
    <div class="doc-thumbs">${docThumbHtml('RG/CNH', (managerDocumentOf(u,'rg-cnh')||{}).dataUrl||null, `A.openManagerDocument('${u.id}','rg-cnh')`, 'sem documento')}</div>
    <div class="row" style="flex-wrap:wrap;margin-top:8px">${managerTalkButton(u)}${managerProvisionalButton(u)}${managerNotifyPhotoButton(u)}${managerRemovePhotoButton(u)}${managerBlockButton(u)}<button type="button" class="btn btn-red btn-sm" onclick="A.deleteManagerPerson('${u.id}','${esc(String(u.name||'').replace(/'/g,''))}','cliente')">Excluir cliente</button></div>${u.disabledAt?'<span class="pill red">desativado</span>':''}${managerEditPersonHtml(u)}</div>`;
  });
  h += `<form class="card" onsubmit="return A.changeManagerEmail(event)">
  <h3 style="margin-top:0">✉️ Meu e-mail de login da Gestora</h3>
  <p class="small muted">E-mail atual: <b>${esc((A.user&&A.user.email)||'')}</b>. Para corrigir (ex.: trocar @vmail.com por @gmail.com), digite o e-mail certo e confirme com sua senha atual.</p>
  <label>Novo e-mail da Gestora</label><input name="newEmail" type="email" required placeholder="seu@email.com">
  <label>Sua senha atual</label><input name="currentPassword" type="password" required placeholder="Senha da Gestora">
  <button class="btn btn-blue" type="submit">Trocar meu e-mail</button></form>`;
  return h;
}
A.addManagerPerson = async function(ev, role){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const body = { role, name:f.get('name'), email:f.get('email'), phone:f.get('phone'), cpf:f.get('cpf')||'', password:f.get('password') };
  if ((role==='caregiver'||role==='cleaner') && f.get('experienceYears')!=='') body.experienceYears = Number(f.get('experienceYears'));
  if (role==='transport') { body.vehicleTypes=[...(f.get('vehicleMoto')?['moto']:[]),...(f.get('vehicleCar')?['car']:[])]; body.cnh=f.get('cnh')||''; body.motoPlate=f.get('motoPlate')||''; body.carPlate=f.get('carPlate')||''; body.city=f.get('city')||''; body.vehicle=f.get('vehicle')||''; }
  if (role==='pharmacy') { body.pharmacyName=f.get('pharmacyName'); body.cnpj=f.get('cnpj')||''; body.responsible=f.get('responsible')||'';
    body.ownDelivery=!!f.get('ownDelivery'); body.motoDelivery=!!f.get('motoDelivery');
    body.pharmacyAddress={street:f.get('phStreet'),number:f.get('phNumber'),neighborhood:f.get('phNeighborhood'),city:f.get('phCity')}; }
  try {
    const bg = f.get('backgroundCheck');
    if (bg && bg.size) { body.backgroundCheck = await documentFileToDataURL(bg); body.backgroundCheckName = bg.name || 'atestado-bons-antecedentes'; }
    const created = await api('POST','/manager/people', body);
    A.manager.people = await api('GET','/manager/people');
    A.msg = 'Adicionado(a) e já aprovado(a): ' + (created.name||'') + '. Passe o e-mail e a senha provisória que você definiu para entrar.';
    A.err='';
  } catch(e){ A.err=e.message; A.msg=''; }
  render();
  return false;
};
A.editManagerPerson = async function(ev, userId){
  ev.preventDefault();
  const f = new FormData(ev.target);
  const body = { name:f.get('name'), email:f.get('email'), phone:f.get('phone'), cpf:f.get('cpf')||'' };
  if (f.get('password')) body.password = f.get('password');
  ['cnh','plate','city','vehicle','pharmacyName','cnpj','responsible'].forEach(k=>{ if (f.get(k)!=null) body[k]=f.get(k); });
  if (f.get('phStreet')!=null) { body.ownDelivery=!!f.get('ownDelivery'); body.motoDelivery=!!f.get('motoDelivery');
    body.pharmacyAddress={street:f.get('phStreet'),number:f.get('phNumber'),neighborhood:f.get('phNeighborhood'),city:f.get('phCity')}; }
  try { await api('PATCH','/manager/people/'+userId, body);
    A.manager.people = await api('GET','/manager/people'); A.msg='Cadastro atualizado.'; A.err='';
  } catch(e){ A.err=e.message; A.msg=''; }
  render(); return false;
};
A.toggleManagerPerson = async function(userId, disabled){
  if (!confirm(disabled ? 'Desativar esta conta? A pessoa/empresa perde o acesso, mas nada é apagado.' : 'Reativar esta conta?')) return;
  try { await api('PATCH','/manager/people/'+userId,{disabled});
    A.manager.people = await api('GET','/manager/people');
    A.msg = disabled ? 'Conta desativada (sem excluir).' : 'Conta reativada e aprovada.'; A.err='';
  } catch(e){ A.err=e.message; A.msg=''; }
  render();
};
A.deleteManagerPerson = async function(userId, name, kind){
  if (!confirm('Excluir ' + kind + ' ' + name + ' do aplicativo?\n\nA pessoa perde o acesso e sai das listas. Pedidos e financeiro antigos ficam guardados.')) return;
  try {
    await api('DELETE','/manager/people/'+userId);
    A.manager.people = await api('GET','/manager/people');
    A.msg = name + ' foi excluído(a) do aplicativo.';
    A.err='';
  } catch(e){ A.err=e.message; A.msg=''; }
  render();
};
A.changeManagerEmail = async function(ev){
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    const r = await api('POST','/manager/change-email',{ newEmail:f.get('newEmail'), currentPassword:f.get('currentPassword') });
    if (r.user) A.user = Object.assign({}, A.user, r.user);
    A.msg = 'E-mail da Gestora trocado para ' + ((r.user&&r.user.email)||'') + '. Da próxima vez, entre com esse e-mail.';
    A.err='';
  } catch(e){ A.err=e.message; A.msg=''; }
  render();
  return false;
};
A.certReview = async function(userId, decision){
  try { await api('POST','/manager/cert-review/'+userId,{decision}); A.manager.people = await api('GET','/manager/people'); A.msg = decision==='ok' ? 'Certificado aprovado.' : 'Renovação pedida — prazo de 1 mês e alerta enviado ao(à) cuidador(a).'; render(); }
  catch(e){ A.err=e.message; render(); }
};
A.openManagerBackgroundCheck = function(userId){
  const u = (A.manager.people || []).find(x => x.id === userId);
  const bg = u && u.backgroundCheck;
  if (bg && bg.dataUrl) openDataUrlFile(bg.dataUrl, bg.name);
};
A.openManagerCertificate = function(userId){
  const u = (A.manager.people || []).find(x => x.id === userId);
  if (u && u.certPhoto) openDataUrlFile(u.certPhoto, 'certificado-' + String(u.name||'cuidador').replace(/[^\w-]+/g,'-') + '.jpg');
};
A.openManagerDocument = function(userId,type){
  const u = (A.manager.people || []).find(x => x.id === userId);
  const d = managerDocumentOf(u,type);
  if (d && d.dataUrl) openDataUrlFile(d.dataUrl, d.name || type);
};
A.openManagerVehiclePhoto = function(userId){
  const u = (A.manager.people || []).find(x => x.id === userId);
  if (u && u.motoPhoto) openDataUrlFile(u.motoPhoto, 'veiculo-' + String(u.name||'motorista').replace(/[^\w-]+/g,'-') + '.jpg');
};

/* ---------- Web Push: alerta fora do app ----------
   Pedido novo / SOS chegam como notificacao do celular mesmo com o app
   fechado (Android Chrome; iPhone: adicionar a tela inicial, iOS 16.4+).
   O navegador nao abre tela sozinho por cima de outros apps nem fura o
   silencioso — isso so no app instalado da Play Store. Tocar na notificacao
   abre o CuidaGo na tela certa (?abrir=...). */
function pushSupported(){ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
function urlB64ToUint8(base64){
  const pad = '='.repeat((4 - base64.length % 4) % 4);
  const raw = atob((base64 + pad).replace(/-/g,'+').replace(/_/g,'/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}
async function registerSW(){
  if (!('serviceWorker' in navigator)) return null;
  try { return await navigator.serviceWorker.register('/sw.js'); } catch(e){ return null; }
}
async function subscribePush(){
  const reg = await registerSW();
  if (!reg || !pushSupported()) { A.pushState='unsupported'; return false; }
  const { publicKey } = await api('GET','/push/key');
  if (!publicKey) { A.pushState='unsupported'; return false; }
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:urlB64ToUint8(publicKey) });
  await api('POST','/push/subscribe',{ subscription: sub.toJSON() });
  A.pushState='subscribed';
  return true;
}
A.enablePush = async function(){
  unlockAudio();
  if (!pushSupported()) {
    A.err = /iPhone|iPad/i.test(navigator.userAgent)
      ? 'No iPhone, adicione o CuidaGo à tela inicial (Compartilhar → Adicionar à Tela de Início) e abra por lá para ativar os alertas.'
      : 'Este navegador não suporta alerta fora do app. Use o Chrome no Android.';
    render(); return;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { A.pushState='denied'; A.err='Permissão de notificação negada. Ative nas configurações do navegador para receber alertas fora do app.'; render(); return; }
    await subscribePush();
    A.msg=A.user&&A.user.role==='manager'?'Alertas da Gestora ativados: compra paga na lojinha vibra fora do app e tocar abre direto a compra.':'Alertas fora do app ativados neste aparelho. Você recebe pedido novo e SOS mesmo com o app fechado.';
  } catch(e){ A.err='Não foi possível ativar os alertas: ' + e.message; }
  render();
};
A.testPush = async function(){
  try {
    const r = await api('POST','/push/test');
    A.msg = r.sent ? 'Notificação de teste enviada — feche o app e veja se chega.' : 'Nenhum aparelho inscrito ainda. Toque em ativar alertas primeiro.';
  } catch(e){ A.err=e.message; }
  render();
};
function pushBannerHtml(){
  if (!A.user) return '';
  if (A.pushState==='subscribed') return `<div class="push-bar ok-bar">🔔 Alertas fora do app <b>sempre ativados</b> neste aparelho${A.user.role==='manager'?' — compra paga na lojinha vibra e abre direto na compra':''}. <button class="link-btn" onclick="A.testPush()">Testar</button></div>`;
  if (A.pushState==='denied') return `<div class="push-bar" style="background:#fde8e8;border:2px solid #c0392b;color:#7b1410;padding:12px;border-radius:12px;font-weight:600">🔕 <b>ATENÇÃO: notificações bloqueadas neste aparelho.</b> Sem isso você NÃO recebe ${A.user.role==='family'?'o SOS de emergência':'pedido novo'}, <b>nem código/senha quando esquecer a senha</b>, com o app fechado. Abra as configurações do navegador → Notificações → permita para este site, depois feche e abra o CuidaGo de novo.</div>`;
  if (A.pushState==='unsupported') return `<div class="push-bar" style="background:#fff4d6;border:2px solid #d9a400;padding:12px;border-radius:12px">⚠️ ${/iPhone|iPad/i.test(navigator.userAgent) ? 'No iPhone: toque em Compartilhar → <b>Adicionar à Tela de Início</b> e abra o CuidaGo por lá para receber alertas com o app fechado.' : 'Este navegador não suporta alerta fora do app. Use o Chrome no Android para receber alertas com o app fechado.'}</div>`;
  return `<div class="push-bar" style="background:#fff4d6;border:2px solid #d9a400;padding:12px;border-radius:12px">🔔 <b>Ative as notificações:</b> é por elas que chegam <b>pedidos novos e o código/senha se você esquecer a senha</b>. Quando o celular perguntar, toque em <b>Permitir</b>. <button class="link-btn" onclick="A.enablePush()"><b>Ativar agora</b></button></div>`;
}
/* Ativacao automatica (sem botao): pede a permissao de notificacao uma vez,
   logo apos o login / no primeiro toque na primeira tela, e reinscreve o
   push sozinho sempre que ja houver permissao. O navegador exige essa unica
   permissao inicial — nao existe ativar com zero permissao pelo link. */
let autoPushTried = false;
async function autoEnableAlerts(fromLogin){
  if (!A.user || !A.token) return;
  if (!pushSupported()) { if (A.pushState!=='unsupported'){ A.pushState='unsupported'; render(); } return; }
  if (Notification.permission==='granted') {
    if (A.pushState!=='subscribed') { try { await subscribePush(); render(); } catch(e){} }
    return;
  }
  if (Notification.permission==='denied') { if (A.pushState!=='denied'){ A.pushState='denied'; render(); } return; }
  // permission === 'default': pede uma vez (login ou primeiro toque)
  if (autoPushTried) return;
  autoPushTried = true;
  try {
    const perm = await Notification.requestPermission();
    if (perm==='granted') { await subscribePush(); A.msg='Alertas de emergência ativados neste aparelho.'; }
    else if (perm==='denied') A.pushState='denied';
    else { A.pushState='default'; autoPushTried=false; } // dispensou: tenta de novo no proximo toque/sessao
  } catch(e){ autoPushTried=false; }
  render();
}
async function initPush(){
  await registerSW();
  if (!pushSupported()) { A.pushState='unsupported'; return; }
  if (Notification.permission==='denied') { A.pushState='denied'; return; }
  if (Notification.permission==='granted' && A.token) {
    try { await subscribePush(); } catch(e){ A.pushState='granted'; }
  } else A.pushState = Notification.permission; // 'default': autoEnableAlerts pede no login/1o toque
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', async (e) => {
    if (e.data && e.data.type==='push-resubscribe' && A.token) {
      try { await api('POST','/push/subscribe',{ subscription:e.data.subscription }); A.pushState='subscribed'; } catch(err){}
    }
  });
}
function handleDeepLink(){
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('instalar') === '1') { A.installFromQr = true; A.installDismissed = false; try { sessionStorage.removeItem('cuidago_install_dismissed_session'); localStorage.removeItem('cuidago_install_dismissed'); } catch(e){} }
    const acomp = params.get('acomp');
    if (acomp) { A.pendingShareCode = acomp.trim().toUpperCase(); A.msg='Código de acompanhamento recebido: '+A.pendingShareCode+'. Entre como família e toque em Acompanhar.'; }
    // Notificação de senha/código (Bruno 2026-12-22): tocar abre o app
    // com a senha em faixa grande, botão copiar e campo já preenchido.
    // Sai da barra de endereço na hora (replaceState) e fica só nesta sessão.
    const senhaPush = params.get('senha'), codigoPush = params.get('codigo');
    if (senhaPush || codigoPush) {
      A.pushPassword = { value: senhaPush || codigoPush, email: params.get('email') || '', kind: senhaPush ? 'senha' : 'codigo' };
      try { sessionStorage.setItem('cuidago_push_password', JSON.stringify(A.pushPassword)); } catch(e){}
      A.authMode = senhaPush ? 'login' : 'forgot';
      history.replaceState(null,'',location.pathname);
      return;
    }
    try { const saved = sessionStorage.getItem('cuidago_push_password'); if (saved && !A.user) A.pushPassword = JSON.parse(saved); } catch(e){}
    // Links diretos de divulgação (Bruno 2026-12-31): caem direto no
    // cadastro do papel, sem passar pela escolha de perfil.
    // /sou-trabalhador = Missões 5x2; /sou-loja-delivery = loja/farmácia
    // para VENDER produtos com delivery (não é contratar trabalhador).
    // ?ref=/?utm_ já foi guardado por captureOrigin().
    const abrirParam = params.get('abrir');
    const directPath = location.pathname.replace(/\/+$/,'');
    const directRole = (directPath === '/sou-trabalhador' || abrirParam === 'trabalhador-cadastro') ? 'worker'
      : (abrirParam === 'empresa-cadastro') ? 'company'
      : (directPath === '/sou-loja-delivery' || abrirParam === 'loja-cadastro') ? 'pharmacy' : '';
    if (directRole && !A.user) {
      registerRolePageVisit(directRole, directRole === 'worker' ? 'sou-trabalhador' : directRole === 'pharmacy' ? 'sou-loja-delivery' : 'sou-empresa');
      A.authRole = directRole; A.authMode = 'register'; A.screen = 'auth'; A.err = ''; A.msg = '';
      A.termsText = ''; loadTerms(directRole).then(() => { if (A.screen==='auth' && A.authRole===directRole) render(); });
      try { document.title = directRole === 'worker' ? 'Sou trabalhador(a) — cadastro CuidaGo' : directRole === 'pharmacy' ? 'Sou loja / farmácia — venda pelo CuidaGo' : 'Sou empresa — cadastro CuidaGo'; } catch(e){}
      return;
    }
    const abrir = abrirParam;
    if (!abrir) { if (acomp || A.installFromQr || params.get('origem') === 'icone') history.replaceState(null,'',location.pathname); return; }
    A.pendingDeepLink = abrir;
    history.replaceState(null,'',location.pathname);
  } catch(e){}
}
async function applyDeepLink(){
  const abrir = A.pendingDeepLink;
  if (!abrir || !A.user) return;
  A.pendingDeepLink = '';
  try {
    if (abrir==='mensagens' && A.user.role!=='manager') { A.screen='app'; A.goTab('messages'); }
    else if (abrir==='conta-foto' && A.user.role!=='manager') { A.openFacePhoto(); }
    else if (abrir==='pedidos' && A.user.role==='caregiver') { A.screen='app'; A.tab='home'; render(); }
    else if (abrir==='sos' && A.user.role==='family') { A.screen='app'; A.tab='home'; render(); }
    else if (abrir==='sos' && A.user.role==='manager') { A.screen='app'; A.tab='dashboard'; A.msg='🚨 SOS Família acionado — veja os SOS abertos no Painel.'; render(); if(A.refreshManagerDashboard) A.refreshManagerDashboard(true); }
    else if (abrir.startsWith('pedido:')) { const id=abrir.slice(7); if (id) await A.openOrder(id); }
    else if (abrir.startsWith('lojinha:')) {
      A.highlightShopOrderId = abrir.slice(8);
      A.screen='app'; A.tab='shop'; A.currentOrder=null; A.currentChat=null;
      await reloadShop(); render();
      setTimeout(()=>{ const el=document.getElementById('shop-order-'+A.highlightShopOrderId); if(el) el.scrollIntoView({behavior:'smooth',block:'center'}); },80);
    }
    else if (abrir.startsWith('senhas:') && A.user.role==='manager') { await A.openPasswordPendencies(abrir.slice(7)); }
    else if (abrir==='senhas' && A.user.role==='manager') { await A.openPasswordPendencies(''); }
    else if (abrir.startsWith('pessoa:') && A.user.role==='manager') { await A.openManagerPerson(abrir.slice(7)); }
    else if (abrir==='painel' && A.user.role==='manager') { A.screen='app'; A.tab='dashboard'; await A.refreshManagerDashboard(false); render(); }
    else if (abrir==='mega' && A.user.role==='manager') { A.screen='app'; A.tab='mega'; render(); if(A.refreshMega) A.refreshMega(); }
    else if (abrir.startsWith('compra-lojinha:') && A.user.role==='manager') {
      A.highlightShopOrderId = abrir.slice(15);
      A.screen='app'; A.tab='finances'; A.currentOrder=null; A.currentChat=null;
      await reloadFinances(); render();
      setTimeout(()=>{ const el=document.getElementById('manager-shop-order-'+A.highlightShopOrderId); if(el) el.scrollIntoView({behavior:'smooth',block:'center'}); },80);
    }
  } catch(e){}
}

/* Trava em voo: toque duplo em checkout/saque/gorjeta/Prime/aceite nao
   gera segundo pedido/cobranca enquanto o primeiro nao termina (3G lento
   passava da antiga janela de 3s). */
(function lockMoneyActions(){
  A._busyActions = A._busyActions || {};
  ['shopCheckout','callPersonRide','pharmacyCheckout','errandCheckout','callElderlyCar',
   'withdraw','sendTip','renewPrimePix','subscribePrime','acceptOrder','acceptDelivery'].forEach(name=>{
    const orig = A[name]; if (typeof orig !== 'function') return;
    A[name] = async function(){
      const key = name + ':' + (arguments[0] != null ? String(arguments[0]) : '');
      if (A._busyActions[key]) return;
      A._busyActions[key] = true;
      try { return await orig.apply(this, arguments); }
      finally { delete A._busyActions[key]; }
    };
  });
})();

/* Origem do cadastro (Bruno 2026-12-22): ?ref=instagram, ?utm_source=google
   etc. no link (/baixar, panfleto, status) fica guardado e vai no cadastro,
   para a Gestora saber de onde cada pessoa veio. Sem parâmetro, usa o site
   de onde a pessoa clicou (referrer), se houver. */
function captureOrigin(){
  try {
    const q = new URLSearchParams(location.search);
    const tagged = q.get('ref') || q.get('utm_source') || q.get('origem');
    const campaign = q.get('utm_campaign');
    if (tagged) {
      const value = (tagged + (campaign ? ' / ' + campaign : '')).slice(0, 120);
      localStorage.setItem('cuidago_origin', value);
      return value;
    }
    const saved = localStorage.getItem('cuidago_origin');
    if (saved) return saved;
    if (document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./,'');
      if (host && !/cuidagoapp\.com\.br|onrender\.com/.test(host)) return 'site: ' + host;
    }
  } catch(e){}
  return '';
}
captureOrigin();

/* ---------- boot ---------- */
window.A = A;
A.render = render; // exposed for debugging / automated checks
(async function init(){
  // 1) Tela na hora: cache local desenha a abertura sem esperar o servidor.
  hydratePublicCache();
  if (A.token) {
    const snap = cachedUserSnapshot();
    if (snap) { A.user = snap; A.screen = 'app'; A.tab = snap.role === 'manager' ? 'dashboard' : 'home'; }
  }
  handleDeepLink();
  render();
  registerVisit(); // contador real de visitas, sem travar a abertura
  const googleReturnPromise = handleGoogleReturn(); // retorno Google tem prioridade sobre sessão antiga
  registerSW(); // atualiza o cache da casca sem bloquear a abertura
  // 2) Confirmação no servidor em paralelo (nada em fila bloqueando a tela).
  const jobs = [];
  const job = (promise, apply) => jobs.push(Promise.resolve(promise).then(apply).catch(()=>{}));
  job(api('GET','/settings'), v => { A.settings = v; });
  job(api('GET','/ads'), v => { A.ads = v; });
  let meOk = false;
  if (A.token) {
    jobs.push(api('GET','/me?light=1').then(me => {
      const fresh = me.user || me;
      A.user = fresh; meOk = true; A.lastSavedCardRefreshAt = Date.now();
      cacheUserSnapshot(fresh);
      if (A.screen !== 'order' && A.screen !== 'chat' && A.screen !== 'auth') { A.screen = 'app'; if (!A.tab || A.tab==='home') A.tab = fresh.role === 'manager' ? 'dashboard' : 'home'; }
    }).catch(e => {
      if (e && (e.status === 401 || e.status === 403)) { saveToken(null); cacheUserSnapshot(null); A.user = null; A.screen = 'role'; }
    }));
  }
  await Promise.all(jobs); await googleReturnPromise;
  cachePublicData();
  if (A.user && meOk) {
    render();
    startPolling();
    // Dados da tela inicial atrás, sem travar: redesenha quando chegarem.
    loadCommon().then(async () => { await applyDeepLink(); if (!isEditing() && A.screen==='app') render(); }).catch(()=>{});
    if (A.user.role === 'manager') refreshPayStatus();
  } else if (!A.user) {
    render();
    refreshPayStatus(); // só para a área da Gestora (setup/recuperação), atrás
  }
  // Push/service worker por último, fora do caminho da abertura.
  const deferPush = () => initPush().then(()=>{ if (!isEditing() && A.screen==='app') render(); }).catch(()=>{});
  if ('requestIdleCallback' in window) requestIdleCallback(deferPush, { timeout: 2500 });
  else setTimeout(deferPush, 800);
})();
