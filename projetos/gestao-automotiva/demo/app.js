// Cópia de demonstração, sem banco de dados: usa somente dados-exemplo.js.
window.DETAILNOW_CONFIG=Object.freeze({supabaseUrl:'demo',supabasePublishableKey:'demo'});

;
/* DetailNow: acesso exclusivamente autenticado via Supabase; dados isolados por workspace. */
const CLOUD = {
  client:null, active:false, workspace:null, workspaces:[], user:null, revision:0,
  pending:Promise.resolve(), pendingCount:0, blocked:false,
  async init(){
    this.refreshUI();
    if(!window.supabase?.createClient){this.show('Não foi possível carregar o serviço de acesso. Verifique sua conexão e recarregue.');return;}
    try {
      const cfg=window.DETAILNOW_CONFIG;
      this.client=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
      this.client.auth.onAuthStateChange?.((event)=>{if(event==='PASSWORD_RECOVERY'){this.recovery=true;this.show('Escolha uma nova senha para sua conta.');}});
      const session=await this.client.auth.getSession(); if(!session.data?.session){this.show();return;} const {data,error}=await this.client.auth.getUser();
      if(error||!data?.user){this.show();return;}
      this.user=data.user;
      if(this.recovery){this.show();return;}
      await this.loadWorkspaces(true);
    }catch(err){console.warn('Supabase indisponível:',err?.message);this.refreshUI();this.show('Não foi possível conectar agora. Verifique sua internet e tente novamente.');}
  },
  refreshUI(){
    const company=this.active?this.workspace.name:'Minha empresa';
    document.getElementById('sidebarCompany').textContent=company;
    document.getElementById('sidebarAccount').textContent=this.active?'Espaço privado':'Aguardando acesso';
    const summary=document.getElementById('workspaceSummary');
    summary.innerHTML=this.active?'<span class="live-dot"></span><span>☁ Empresa conectada</span>':'<span class="live-dot local-dot"></span><span>Entre para acessar sua empresa</span>'; 
    document.getElementById('cloudButton').textContent=this.user?'☁ Conta':'☁ Entrar';
    document.getElementById('appFooter').textContent=this.active?`${company} • InfoTech.io • Salve cópias periódicas dos seus dados`:'InfoTech.io • Gestão automotiva • Acesso restrito';
    const wrap=document.getElementById('workspaceSwitch'), sel=document.getElementById('workspaceSelect');
    wrap.hidden=!this.active;
    if(this.active){sel.innerHTML=this.workspaces.map(w=>`<option value="${e(w.id)}" ${w.id===this.workspace.id?'selected':''}>${e(w.name)}</option>`).join('');}
  },
  lock(message){const block=document.getElementById('syncBlocker');block.hidden=false;document.getElementById('syncBlockerText').textContent=message||'Sincronizando com segurança…';},
  unlock(){if(!this.blocked&&this.pendingCount===0)document.getElementById('syncBlocker').hidden=true;},
  async loadWorkspaces(openWhenEmpty=true){
    const {data,error}=await this.client.from('detailnow_workspaces').select('id,name,created_at').order('created_at',{ascending:true});
    if(error)throw error;
    this.workspaces=data||[];
    if(!this.workspaces.length){this.active=false;db=emptyData();this.refreshUI();render();this.show();return;}
    let desired=null;try{desired=localStorage.getItem('detailnow_workspace_id')}catch(_){}
    await this.selectWorkspace(this.workspaces.find(w=>w.id===desired)?.id||this.workspaces[0].id);
  },
  async selectWorkspace(id){
    if(this.blocked){this.showError('Existe um erro de sincronização. Salve o backup antes de trocar de empresa.');return;}
    await this.pending;
    const match=this.workspaces.find(w=>w.id===id);
    if(!match)throw new Error('Empresa não autorizada.');
    this.lock('Carregando dados desta empresa…');
    try{
      const {data,error}=await this.client.from('detailnow_state').select('data,revision').eq('workspace_id',id).single();
      if(error)throw error;
      const state=data?.data;
      if(state?.version!==1||!['clients','orders','transactions','bills'].every(k=>Array.isArray(state[k])))throw new Error('Dados da empresa estão em formato não suportado.');
      this.workspace=match;this.revision=data.revision;this.active=true;
      db=state;page='dashboard';q='';filter='all';closeModal();
      try{localStorage.setItem('detailnow_workspace_id',id)}catch(_){}
      this.refreshUI();render();this.hide();
      
    }finally{this.unlock();}
  },
  queueSave(snapshot){
    if(!this.active||this.blocked)return;
    this.pendingCount++;
    this.lock('Salvando…');
    const id=this.workspace.id;
    this.pending=this.pending.then(async()=>{
      if(this.blocked||!this.active||this.workspace.id!==id)throw Error('O workspace foi alterado antes de sincronizar.');
      const {data,error}=await this.client.rpc('detailnow_save_state',{p_workspace:id,p_revision:this.revision,p_data:snapshot});
      if(error)throw error;
      this.revision=Number(data);
    }).catch(error=>{
      console.error('Sincronização interrompida:',error);
      this.blocked=true;
      this.showError('Não foi possível salvar na nuvem: '+(error?.message||'erro desconhecido')+' Baixe uma cópia dos dados atuais e recarregue antes de continuar.');
    }).finally(()=>{
      this.pendingCount=Math.max(0,this.pendingCount-1);
      if(!this.blocked){this.unlock();if(this.pendingCount===0)notice('Salvo na demonstração ✓');}
    });
  },
  showError(message){
    this.blocked=true;
    const block=document.getElementById('syncBlocker');block.hidden=false;
    document.getElementById('syncBlockerText').innerHTML=`<strong>Sincronização interrompida</strong><p>${e(message)}</p><div class="error-actions"><button class="btn btn-primary" data-cloud-action="backup">Baixar cópia dos dados</button><button class="btn btn-outline" data-cloud-action="reload">Recarregar</button></div>`;
  },
  hide(){if(!this.active)return;document.getElementById('authRoot').innerHTML='';},
  show(message=''){
    let body='';
    if(!this.client){body='<p>Não foi possível carregar a conexão segura. Verifique a internet e recarregue a página.</p><button class="btn btn-primary" data-cloud-action="reload">Recarregar</button>';}
    else if(this.recovery){body='<p class="auth-subtitle">Defina uma senha nova para proteger sua conta.</p><form id="cloudPassword" class="auth-form"><label>Nova senha<input name="password" type="password" autocomplete="new-password" required minlength="10"></label><button type="submit" class="btn btn-primary">Salvar nova senha</button></form>'; }
    else if(!this.user){body=`<p class="auth-subtitle">Entre para guardar dados na nuvem e manter cada empresa separada.</p><form id="cloudLogin" class="auth-form"><label>ID do usuário<input name="email" type="text" autocomplete="username" required placeholder="Digite seu ID"></label><label>Senha<input name="password" type="password" autocomplete="current-password" required minlength="8" placeholder="Mínimo de 8 caracteres"></label><button class="btn btn-primary" type="submit" name="mode" value="login">Entrar na conta</button><button class="btn btn-outline" type="submit" name="mode" value="signup">Criar conta</button></form><a class="link-button it-login-help" href="https://www.instagram.com/infotech.io/" target="_blank" rel="noopener noreferrer">Esqueci minha senha</a>`;}
    else {body=`<p class="auth-subtitle">Conectado como <strong>${e(this.user.email||'usuário')}</strong>.</p>${this.workspaces.length?`<div class="workspace-list">${this.workspaces.map(w=>`<button class="workspace-choice ${this.active&&w.id===this.workspace.id?'selected':''}" data-cloud-action="switch" data-id="${e(w.id)}"><span>🏢 ${e(w.name)}</span><small>${this.active&&w.id===this.workspace.id?'Em uso':'Abrir empresa →'}</small></button>`).join('')}</div>`:'<p>Crie uma empresa para começar com o banco vazio, sem misturar os dados de outras estéticas.</p>'}<form id="cloudCompany" class="auth-form"><label>Nova empresa<input name="name" required minlength="2" maxlength="90" placeholder="Ex.: Estética Modelo"></label><button type="submit" class="btn btn-primary">+ Criar empresa isolada</button></form><div class="auth-bottom"><button class="btn btn-danger" data-cloud-action="logout">Sair da conta</button></div>`;}
    if(this.resetMode&&!this.user){body='<p class="auth-subtitle">Informe seu e-mail para receber o link de recuperação. O link precisa voltar para este endereço do sistema.</p><form id="cloudReset" class="auth-form"><label>E-mail<input name="email" type="email" autocomplete="email" required></label><button type="submit" class="btn btn-primary">Enviar link</button><button type="button" class="btn btn-outline" data-cloud-action="back-login">Voltar ao acesso</button></form>'; }
    document.getElementById('authRoot').innerHTML=`<div class="auth-backdrop"><div class="auth-panel" role="dialog" aria-modal="true" aria-label="Acesso à nuvem"><div class="auth-title"><img src="mark.svg" alt=""><div><b>DetailNow</b><small>by InfoTech.io • Gestão para estéticas</small></div>${this.active?'<button data-cloud-action="close" class="modal-close" aria-label="Fechar">×</button>':''}</div>${message?`<div class="auth-message" role="status">${e(message)}</div>`:''}${body}</div></div>`;
  },
  async login(form,mode){
    if(!this.client)return;
    const email=form.elements.email.value.trim(),password=form.elements.password.value;
    if(!form.reportValidity())return;
    this.lock('Conectando com o Supabase…');
    try{
      const {data,error}=mode==='signup'?await this.client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):await this.client.auth.signInWithPassword({email,password});
      if(error)throw error;
      if(!data?.session){this.show('Cadastro recebido. Confira o e-mail de confirmação e depois faça login.');return;}
      this.user=data.user;await this.loadWorkspaces();if(!this.active)this.show();
    }catch(err){this.show(err.message||'Falha no acesso.');}
    finally{this.unlock();}
  },
  async requestPasswordReset(form){
    if(!form.reportValidity())return;
    try{const {error}=await this.client.auth.resetPasswordForEmail(form.elements.email.value.trim(),{redirectTo:location.origin+location.pathname});if(error)throw error;this.resetMode=false;this.show('Se esse e-mail tiver uma conta, enviaremos instruções para redefinir a senha.');}
    catch(err){this.show(err?.message||'Não foi possível solicitar a recuperação.');}
  },
  async changePassword(form){
    if(!form.reportValidity())return;
    try{const {error}=await this.client.auth.updateUser({password:form.elements.password.value});if(error)throw error;this.recovery=false;this.user=(await this.client.auth.getUser()).data?.user;await this.loadWorkspaces();if(!this.active)this.show('Senha alterada. Selecione sua empresa.');else this.hide();notice('Senha atualizada com sucesso.');}
    catch(err){this.show(err?.message||'Não foi possível atualizar a senha.');}
  },
  async createCompany(form){
    if(!form.reportValidity())return;
    this.lock('Criando empresa e permissões…');
    try{
      const {data,error}=await this.client.rpc('detailnow_create_workspace',{p_name:form.elements.name.value.trim()});
      if(error)throw error;
      await this.loadWorkspaces();await this.selectWorkspace(data);
      this.hide();notice('Empresa criada. Banco de dados iniciado vazio e isolado.');
    }catch(err){this.show(err?.message||'Falha ao criar empresa.');}
    finally{this.unlock();}
  }
};
document.addEventListener('click',async ev=>{
  const button=ev.target.closest('[data-cloud-action]');if(!button)return;
  const action=button.dataset.cloudAction;
  try{
    if(action==='open')CLOUD.show();
    if(action==='forgot'){CLOUD.resetMode=true;CLOUD.show();}
    if(action==='back-login'){CLOUD.resetMode=false;CLOUD.show();}
    if(action==='close')CLOUD.hide();
    if(action==='reload')location.reload();
    if(action==='backup')download(`detailnow-recuperacao-${iso()}.json`,JSON.stringify(db,null,2),'application/json;charset=utf-8');
    if(action==='switch'){await CLOUD.selectWorkspace(button.dataset.id);CLOUD.show();}
    if(action==='logout'){
      await CLOUD.pending;if(CLOUD.blocked)return;
      const {error}=await CLOUD.client.auth.signOut();if(error)throw error;
      CLOUD.user=null;CLOUD.active=false;CLOUD.workspace=null;CLOUD.workspaces=[];db=emptyData();page='dashboard';q='';CLOUD.refreshUI();render();CLOUD.show();
    }
  }catch(err){CLOUD.show(err?.message||'Não foi possível concluir a ação.');}
});
document.addEventListener('submit',ev=>{
  if(ev.target.id==='cloudLogin'){
    ev.preventDefault();const mode=ev.submitter?.value||'login';CLOUD.login(ev.target,mode);
  }else if(ev.target.id==='cloudReset'){ev.preventDefault();CLOUD.requestPasswordReset(ev.target);
  }else if(ev.target.id==='cloudPassword'){ev.preventDefault();CLOUD.changePassword(ev.target);
  }else if(ev.target.id==='cloudCompany'){
    ev.preventDefault();CLOUD.createCompany(ev.target);
  }
});
document.getElementById('workspaceSelect').addEventListener('change',async ev=>{
  try{await CLOUD.selectWorkspace(ev.target.value);}catch(err){CLOUD.show(err.message);}
});

;
/* InfoTech.io. Aplicação autenticada e separação de workspaces com Supabase Auth + RLS. */
'use strict';
const NAV = [
  {id:'dashboard',name:'Visão geral',icon:'grid'},
  {id:'orders',name:'Atendimentos',icon:'car'},
  {id:'budgets',name:'Orçamentos',icon:'clipboard'},
  {id:'agenda',name:'Agenda',icon:'calendar'},
  {id:'clients',name:'Clientes e veículos',icon:'users'},
  {id:'finance',name:'Financeiro',icon:'wallet'},
  {id:'reports',name:'Relatórios',icon:'chart'},
  {id:'stock',name:'Estoque · futuro',icon:'package'}
];
const PATHS={grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',car:'<path d="M5 17h14l1-5-2-5H6l-2 5 1 5Z"/><path d="M4 12h16M7 17v2m10-2v2M7 14h.01M17 14h.01"/>',clipboard:'<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="m9 13 2 2 4-4"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 4h.01m5 0h.01"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m14-13a4 4 0 0 1 0 8m6 5v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',wallet:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M16 15h2M5 5V3h13"/>',chart:'<path d="M3 3v18h18M8 16v-5m5 5V7m5 9V5"/>',package:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/>',plus:'<path d="M12 5v14M5 12h14"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',check:'<path d="m4 12 5 5L20 6"/>',alert:'<path d="m12 3 10 18H2L12 3Zm0 6v5m0 3h.01"/>',money:'<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h.01M18 15h.01"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M5 17v4h14v-4"/>',phone:'<path d="M22 16.9v3a2 2 0 0 1-2.18 2 19 19 0 0 1-8.28-2.94 19 19 0 0 1-5.83-5.83A19 19 0 0 1 2.77 4.8 2 2 0 0 1 4.75 2.6h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.68 2.79a2 2 0 0 1-.45 2.11L8.1 11.1a16 16 0 0 0 4.8 4.8l1.88-1.88a2 2 0 0 1 2.11-.45c.9.32 1.83.55 2.79.68A2 2 0 0 1 22 16.9Z"/>',file:'<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v7h7M8 13h8m-8 4h8"/>',trash:'<path d="M3 6h18m-2 0-1 15H6L5 6m3 0V3h8v3m-6 4v7m4-7v7"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M19 13a7 7 0 0 0 0-2l2-1-2-4-2 1a8 8 0 0 0-2-1l-1-3h-4L9 6a8 8 0 0 0-2 1L5 6 3 10l2 1a7 7 0 0 0 0 2l-2 1 2 4 2-1a8 8 0 0 0 2 1l1 3h4l1-3a8 8 0 0 0 2-1l2 1 2-4-2-1Z"/>',spark:'<path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z"/>'};
const icon=(name)=>`<svg class="icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]||PATHS.grid}</svg>`;
const e=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=(n)=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const iso=(d=new Date())=>{let z=new Date(d.getTime()-d.getTimezoneOffset()*60000);return z.toISOString().slice(0,10)};
const shift=(days)=>{let d=new Date();d.setDate(d.getDate()+days);return iso(d)};
const human=(v,opts={day:'2-digit',month:'short',year:'numeric'})=>v?new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR',opts):'Não definido';
const timeNow=()=>new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
const uid=()=>`${Date.now().toString(36)}${Math.random().toString(36).slice(2,8)}`;
const num=(v)=>{let s=String(v??'').trim().replace(/\s/g,''); if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');return Number(s)};
const safeAmt=(v)=>Number.isFinite(num(v))&&num(v)>=0?Math.round(num(v)*100)/100:NaN;
const SERVICES=[{name:'Lavagem completa',price:0},{name:'Lavagem técnica',price:0},{name:'Aspiração interna',price:0},{name:'Limpeza do painel',price:0},{name:'Lavagem do motor',price:0},{name:'Aplicação de cera',price:0},{name:'Higienização interna',price:0},{name:'Polimento técnico',price:0},{name:'Vitrificação',price:0}];
const STATUSES={orcamento:['Orçamento','pending'],agendado:['Agendado','scheduled'],em_andamento:['Em execução','progress'],pronto:['Pronto','ready'],entregue:['Entregue','delivered'],cancelado:['Cancelado','cancelled']};
const status=(s)=>{const [label,cls]=STATUSES[s]||['Desconhecido','pending'];return `<span class="status ${cls}">${label}</span>`};
const isWork=(o)=>o.status!=='orcamento'&&o.status!=='cancelado';
const total=(o)=>o.services.reduce((sum,s)=>sum+Number(s.price||0),0);
const initials=(str)=>String(str||'OA').trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
const FIELD=(label,name,opts={})=>`<div class="field ${opts.full?'full':''}"><label for="f_${e(name)}">${e(label)} ${opts.required?'<em>*</em>':''}</label>${opts.textarea?`<textarea id="f_${e(name)}" name="${e(name)}" placeholder="${e(opts.placeholder||'')}" ${opts.required?'required':''}>${e(opts.value||'')}</textarea>`:`<input id="f_${e(name)}" name="${e(name)}" type="${e(opts.type||'text')}" value="${e(opts.value??'')}" placeholder="${e(opts.placeholder||'')}" ${opts.required?'required':''} ${opts.min!==undefined?`min="${e(opts.min)}"`:''} ${opts.maxlength?`maxlength="${e(opts.maxlength)}"`:''} ${opts.step?`step="${e(opts.step)}"`:''}>`}${opts.hint?`<span class="field-hint">${e(opts.hint)}</span>`:''}</div>`;
const SELECT=(label,name,options,value='',full=false)=>`<div class="field ${full?'full':''}"><label for="f_${e(name)}">${e(label)}</label><select name="${e(name)}" id="f_${e(name)}">${options.map(o=>`<option value="${e(o[0])}" ${String(o[0])===String(value)?'selected':''}>${e(o[1])}</option>`).join('')}</select></div>`;
function emptyData(){return {version:1,clients:[],orders:[],transactions:[],bills:[],nextId:1001}}
let db=emptyData(),page='dashboard',q='',filter='all',period='day',modal=null,toastTimer=null;
function save(){if(!CLOUD.active){notice('Entre na sua empresa para salvar os dados.','error');return false}CLOUD.queueSave(JSON.parse(JSON.stringify(db)));return true}
function notice(msg,type='ok'){const t=document.getElementById('toastRoot');clearTimeout(toastTimer);t.innerHTML=`<div class="toast ${type==='error'?'error':''}">${e(msg)}</div>`;toastTimer=setTimeout(()=>t.innerHTML='',3800)}
function client(id){return db.clients.find(c=>c.id===id)}
function veh(o){return client(o.clientId)?.vehicles.find(v=>v.plate===o.plate)||{plate:o.plate,model:'Veículo',color:''}}
function clientName(o){return client(o.clientId)?.name||'Cliente não encontrado'}
function dateSpan(p){const today=iso();const start=new Date(`${today}T12:00:00`);if(p==='week'){let day=(start.getDay()+6)%7;start.setDate(start.getDate()-day)}return {from:iso(start),to:today}}
function txInRange(p){let r=dateSpan(p);return db.transactions.filter(t=>t.date>=r.from&&t.date<=r.to)}
function metrics(p='day'){let tx=txInRange(p);let income=tx.filter(t=>t.type==='entrada').reduce((s,t)=>s+t.amount,0);let costs=tx.filter(t=>t.type==='saida').reduce((s,t)=>s+t.amount,0);let range=dateSpan(p);let completed=db.orders.filter(o=>o.finishedAt&&o.finishedAt>=range.from&&o.finishedAt<=range.to&&o.status!=='cancelado');return {income,costs,balance:income-costs,completed:completed.length,orders:db.orders.filter(o=>isWork(o)&&o.scheduledDate===iso()).length,pending:db.orders.filter(o=>isWork(o)&&!o.paid).reduce((s,o)=>s+total(o),0),unpaidBills:db.bills.filter(b=>!b.paid).reduce((s,b)=>s+b.amount,0)} }
function pageHead(eyebrow,title,description,actions=''){return `<div class="page-heading"><div><div class="eyebrow">${e(eyebrow)}</div><h1>${e(title)}</h1><p>${e(description)}</p></div><div class="heading-actions">${actions}</div></div>`}
function metricCard(label,value,foot,iconName,variant=''){return `<div class="metric"><div class="metric-top"><span class="metric-label">${e(label)}</span><span class="metric-icon ${variant}">${icon(iconName)}</span></div><div class="metric-value">${value}</div><div class="metric-foot">${foot}</div></div>`}
function empty(what='Nenhum registro encontrado.',action=''){return `<div class="empty">${icon('clipboard')}<strong>${e(what)}</strong>${action||'Cadastre um registro para começar ou ajuste os filtros.'}</div>`}
function renderNav(){document.getElementById('sidebarNav').innerHTML=NAV.map(n=>`<button class="nav-item ${page===n.id?'active':''}" data-action="go" data-page="${n.id}">${icon(n.icon)}<span>${e(n.name)}</span>${n.id==='orders'?`<span class="nav-count">${db.orders.filter(o=>o.status==='em_andamento').length}</span>`:''}</button>`).join('');let mobile=[...NAV.slice(0,2),{id:'create',name:'Novo',icon:'plus'},NAV[3],NAV[5]];document.getElementById('mobileNav').innerHTML=mobile.map(n=>`<button class="mobile-link ${page===n.id?'active':''} ${n.id==='create'?'plus-link':''}" data-action="${n.id==='create'?'new-order':'go'}" ${n.id==='create'?'':`data-page="${n.id}"`}>${icon(n.icon)}<span>${e(n.name)}</span></button>`).join('');document.getElementById('breadcrumb').textContent=NAV.find(n=>n.id===page)?.name||'Visão geral';document.getElementById('topDate').textContent=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'});}
function render(){renderNav();const app=document.getElementById('app');if(!CLOUD.active){app.innerHTML='<div class="welcome-screen"><div class="welcome-icon">✦</div><span class="welcome-kicker">INFOTECH.IO / GESTÃO AUTOMOTIVA</span><h1>Uma operação impecável começa aqui.</h1><p>Organize clientes, veículos, agenda, ordens de serviço e financeiro em um único espaço privado. Entre para acessar os dados da sua empresa.</p><button class="btn btn-primary" data-cloud-action="open">Acessar minha empresa →</button><div class="welcome-foot">🔒 Acesso por conta • Dados separados por empresa</div></div>';closeModal();return}app.innerHTML=({dashboard:dashboardView,orders:ordersView,budgets:budgetsView,agenda:agendaView,clients:clientsView,finance:financeView,reports:reportsView,stock:stockView}[page]||dashboardView)();renderModal()}
function todayRows(){return db.orders.filter(o=>isWork(o)&&o.scheduledDate===iso()).sort((a,b)=>a.scheduledTime.localeCompare(b.scheduledTime))}
function orderTable(rows){if(!rows.length)return empty('Nenhum atendimento encontrado.');return `<div class="table-scroll"><table><thead><tr><th>Veículo / cliente</th><th>Serviço</th><th>Horário</th><th>Valor</th><th>Situação</th><th>Ação</th></tr></thead><tbody>${rows.map(o=>`<tr><td><strong>${e(veh(o).model)}</strong><small class="plate">${e(o.plate)} · ${e(clientName(o))}</small></td><td><strong>${e(o.services.map(s=>s.name).slice(0,2).join(' + '))}</strong>${o.services.length>2?`<small>+ ${o.services.length-2} serviço(s)</small>`:''}</td><td><strong>${e(o.scheduledTime||'—')}</strong><small>${human(o.scheduledDate,{day:'2-digit',month:'2-digit'})}</small></td><td><strong>${money(total(o))}</strong><small>${o.paid?'Pago':'A receber'}</small></td><td>${status(o.status)}</td><td><button class="btn btn-outline btn-sm" data-action="view-order" data-id="${e(o.id)}">Abrir ${icon('arrow')}</button></td></tr>`).join('')}</tbody></table></div>`}
function dashboardView(){let m=metrics(),today=todayRows(),upcoming=db.orders.filter(o=>isWork(o)&&o.scheduledDate>=iso()&&o.status!=='entregue').sort((a,b)=>(a.scheduledDate+a.scheduledTime).localeCompare(b.scheduledDate+b.scheduledTime)).slice(0,4), bills=db.bills.filter(b=>!b.paid).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,3);return `${pageHead('CENTRAL DE OPERAÇÕES','Bom trabalho, equipe! 👋',`Acompanhe os atendimentos e os números da ${e(CLOUD.workspace.name)} em um só lugar.`,`<button class="btn btn-outline" data-action="go" data-page="reports">${icon('chart')} Ver relatório</button>`)}<div class="hero"><div class="hero-copy"><div class="hero-label">CONTROLE TOTAL DO SEU DIA</div><h2>Seu negócio, organizado.</h2><p>Do primeiro contato até a entrega do carro. Tudo registrado, sem depender das conversas do WhatsApp.</p><button class="btn" data-action="new-order">${icon('plus')} Registrar atendimento</button></div><div class="hero-art"><svg viewBox="0 0 290 140"><path d="M20 96h250l-11-31-29-10-22-32H89L59 60l-28 8-11 28ZM74 94h148M83 60l24-26h89l21 26H83ZM57 96a20 20 0 1 0 40 0m96 0a20 20 0 1 0 40 0M28 75h27m180 0h26M145 34v26"/></svg></div></div><div class="metric-grid">${metricCard('Recebido hoje',money(m.income),'Pagamentos registrados','money')}${metricCard('Atendimentos hoje',m.orders,'Agendados para hoje','car','blue')}${metricCard('Em execução',db.orders.filter(o=>o.status==='em_andamento').length,'Veículos em andamento','clock','orange')}${metricCard('Contas pendentes',money(m.unpaidBills),`${db.bills.filter(b=>!b.paid).length} conta(s) a pagar`,'alert','red')}</div><div class="dashboard-grid"><section class="panel"><div class="panel-title"><div><h3>Atendimentos de hoje</h3><p>O que está acontecendo na estética</p></div><button class="link-button" data-action="go" data-page="orders">Ver todos →</button></div>${orderTable(today)}</section><section class="panel"><div class="panel-title"><div><h3>Próximos horários</h3><p>Programação da equipe</p></div><button class="link-button" data-action="go" data-page="agenda">Agenda →</button></div>${upcoming.length?`<div class="mini-list">${upcoming.map(o=>`<div class="mini-row"><div class="mini-time">${e(o.scheduledTime||'—')}</div><div class="mini-info"><strong>${e(veh(o).model)} · ${e(o.plate)}</strong><small>${e(o.services.map(s=>s.name).join(', '))}</small></div><span class="mini-right">${human(o.scheduledDate,{day:'2-digit',month:'2-digit'})}</span></div>`).join('')}</div>`:empty('Agenda livre.')}</section><section class="panel"><div class="panel-title"><div><h3>Resumo financeiro de hoje</h3><p>Recebimentos e despesas efetivos</p></div><button class="link-button" data-action="go" data-page="finance">Financeiro →</button></div>${financeBars(m)}<div class="separator"></div><div class="split-top text-sm"><span class="muted">Saldo do dia (entradas − saídas)</span><strong class="${m.balance>=0?'currency-positive':'currency-negative'}">${money(m.balance)}</strong></div></section><section class="panel"><div class="panel-title"><div><h3>Contas a pagar</h3><p>Vencimentos que merecem atenção</p></div><button class="link-button" data-action="go" data-page="finance">Ver contas →</button></div>${bills.length?`<div class="mini-list">${bills.map(b=>`<div class="mini-row"><div class="mini-time" style="min-width:60px">${human(b.due,{day:'2-digit',month:'2-digit'})}</div><div class="mini-info"><strong>${e(b.description)}</strong><small>${b.due<iso()?'Vencida':b.due===iso()?'Vence hoje':'A vencer'}</small></div><strong class="text-sm">${money(b.amount)}</strong></div>`).join('')}</div>`:empty('Nenhuma conta pendente.')}</section></div>`}
function financeBars(m){let max=Math.max(m.income,m.costs,1);return `<div class="finance-bars"><div class="bar-row"><span>Entradas</span><div class="bar-track"><div class="bar-fill" style="width:${m.income/max*100}%"></div></div><strong>${money(m.income)}</strong></div><div class="bar-row"><span>Saídas</span><div class="bar-track"><div class="bar-fill expense" style="width:${m.costs/max*100}%"></div></div><strong>${money(m.costs)}</strong></div></div>`}
function orderCards(rows){if(!rows.length)return empty('Nenhum atendimento encontrado.');return `<div class="order-cards">${rows.map(o=>`<article class="order-card"><div class="order-card-head"><span class="order-id">${e(o.id)}</span>${status(o.status)}</div><div class="order-vehicle">${icon('car')}<div><strong>${e(veh(o).model)}</strong><span>${e(o.plate)} · ${e(clientName(o))}</span></div></div><div class="order-services"><small>SERVIÇOS</small><p>${e(o.services.map(s=>s.name).join(' • '))}</p></div><div class="order-card-meta"><div><small>DATA E HORA</small><b>${human(o.scheduledDate,{day:'2-digit',month:'2-digit'})} · ${e(o.scheduledTime||'A definir')}</b></div><div><small>VALOR</small><b>${money(total(o))}</b></div></div><div class="order-card-foot"><span class="${o.paid?'currency-positive':'muted'}">${o.paid?'✓ Pago':'A receber'}</span><button class="btn btn-primary btn-sm" data-action="view-order" data-id="${e(o.id)}">Abrir ${icon('arrow')}</button></div></article>`).join('')}</div>`}
function ordersView(){const rows=db.orders.filter(o=>o.status!=='orcamento').filter(o=>filter==='all'||o.status===filter).filter(o=>{let s=[o.id,clientName(o),o.plate,veh(o).model,o.services.map(z=>z.name).join(' ')].join(' ').toLocaleLowerCase('pt-BR');return s.includes(q.toLocaleLowerCase('pt-BR'))}).sort((a,b)=>(b.scheduledDate+b.scheduledTime).localeCompare(a.scheduledDate+a.scheduledTime));return `${pageHead('OPERAÇÃO','Atendimentos','Controle cada carro, acompanhe os serviços e registre a entrega.',`<button class="btn btn-primary" data-action="new-order">${icon('plus')} Novo atendimento</button>`)}<div class="kpi-inline"><div class="mini-stat">Em execução <b>${db.orders.filter(o=>o.status==='em_andamento').length}</b></div><div class="mini-stat">Aguardando serviço <b>${db.orders.filter(o=>o.status==='agendado').length}</b></div><div class="mini-stat">Prontos <b>${db.orders.filter(o=>o.status==='pronto').length}</b></div><div class="mini-stat">A receber <b>${money(metrics().pending)}</b></div></div><div class="toolbar"><div class="search">${icon('search')}<input id="search" autocomplete="off" placeholder="Buscar por cliente, placa ou serviço..." value="${e(q)}" aria-label="Buscar atendimentos"></div><select class="select" id="statusFilter" aria-label="Filtrar situação"><option value="all">Todas as situações</option>${Object.entries(STATUSES).filter(([k])=>k!=='orcamento').map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v[0]}</option>`).join('')}</select></div><section class="orders-area">${orderCards(rows)}</section>`}
function budgetsView(){let rows=db.orders.filter(o=>o.status==='orcamento').sort((a,b)=>b.createdAt.localeCompare(a.createdAt));return `${pageHead('PROPOSTAS','Orçamentos','Selecione serviços, defina os valores e transforme o orçamento aprovado em atendimento.',`<button class="btn btn-primary" data-action="new-budget">${icon('plus')} Novo orçamento</button>`)}<div class="note info-note mb-16">${icon('clipboard')} Confira os valores informados antes de apresentar a proposta. Os serviços do orçamento são uma proposta. Somente após aprovação eles entram no fluxo de atendimento e no valor a receber.</div><section class="panel">${rows.length?`<div class="table-scroll"><table><thead><tr><th>Orçamento</th><th>Cliente / veículo</th><th>Serviços</th><th>Total proposto</th><th>Ações</th></tr></thead><tbody>${rows.map(o=>`<tr><td><strong>${e(o.id)}</strong><small>${human(o.createdAt)}</small></td><td><strong>${e(clientName(o))}</strong><small>${e(veh(o).model)} · ${e(o.plate)}</small></td><td>${e(o.services.map(s=>s.name).join(', '))}</td><td><strong>${money(total(o))}</strong></td><td><button class="btn btn-outline btn-sm" data-action="view-order" data-id="${e(o.id)}">Detalhes ${icon('arrow')}</button></td></tr>`).join('')}</tbody></table></div>`:empty('Nenhum orçamento em aberto.','Crie uma proposta para começar.')}</section>`}
function agendaView(){let days=[0,1,2,3,4,5,6].map(i=>shift(i)),all=db.orders.filter(o=>isWork(o)&&o.scheduledDate>=iso()&&o.scheduledDate<=shift(6)).sort((a,b)=>(a.scheduledDate+a.scheduledTime).localeCompare(b.scheduledDate+b.scheduledTime));return `${pageHead('PROGRAMAÇÃO','Agenda de serviços','Planejamento interno dos próximos sete dias.',`<button class="btn btn-primary" data-action="new-order">${icon('plus')} Agendar serviço</button>`)}<div class="note info-note mb-16">Agenda exclusiva da equipe. Clientes não precisam criar conta nem agendar pelo site.</div>${days.map(day=>{let items=all.filter(o=>o.scheduledDate===day);return `<section class="agenda-section"><div class="agenda-day">${day===iso()?'Hoje · ':day===shift(1)?'Amanhã · ':''}${human(day,{weekday:'long',day:'2-digit',month:'long'})} <span class="muted">(${items.length})</span></div><div class="panel agenda-table">${items.length?orderTable(items):empty('Sem agendamentos neste dia.','Nenhum atendimento marcado.')}</div></section>`}).join('')}`}

function clientsView(){let clients=db.clients.filter(c=>[c.name,c.phone,...c.vehicles.flatMap(v=>[v.plate,v.model])].join(' ').toLocaleLowerCase('pt-BR').includes(q.toLocaleLowerCase('pt-BR')));return `${pageHead('CADASTRO','Clientes e veículos','Consulte informações e histórico sem procurar mensagens antigas.',`<button class="btn btn-primary" data-action="new-client">${icon('plus')} Cadastrar cliente</button>`)}<div class="toolbar"><div class="search">${icon('search')}<input id="search" autocomplete="off" placeholder="Buscar nome, telefone ou placa..." value="${e(q)}" aria-label="Buscar clientes"></div></div>${clients.length?`<div class="cards-grid">${clients.map(c=>`<div class="client-card"><div class="client-head"><div class="client-avatar">${e(initials(c.name))}</div><div><strong>${e(c.name)}</strong><small>${c.phone?e(c.phone):'Telefone não cadastrado'}</small></div></div><div class="client-cars">${c.vehicles.map(v=>`<div>${icon('car')} <b>${e(v.plate)}</b> · ${e(v.model)} ${v.color?`· ${e(v.color)}`:''}</div>`).join('')}</div><div class="card-actions"><button class="btn btn-outline btn-sm" data-action="view-client" data-id="${e(c.id)}">Ver histórico</button><button class="btn btn-outline btn-sm" data-action="new-order" data-client="${e(c.id)}">Novo serviço</button></div></div>`).join('')}</div>`:empty('Cliente não encontrado.')}`}
function transactionTable(items){if(!items.length)return empty('Nenhuma movimentação nesse período.');return `<div class="table-scroll"><table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Tipo</th><th class="right">Valor</th></tr></thead><tbody>${items.map(t=>`<tr><td>${human(t.date,{day:'2-digit',month:'2-digit',year:'numeric'})}</td><td><strong>${e(t.description)}</strong></td><td>${e(t.category||'Outros')}</td><td><span class="status ${t.type==='entrada'?'paid':'pending'}">${t.type==='entrada'?'Entrada':'Saída'}</span></td><td class="right"><strong class="${t.type==='entrada'?'currency-positive':'currency-negative'}">${t.type==='entrada'?'+':'−'} ${money(t.amount)}</strong></td></tr>`).join('')}</tbody></table></div>`}
function financeView(){let m=metrics(period),bills=db.bills.slice().sort((a,b)=>Number(a.paid)-Number(b.paid)||a.due.localeCompare(b.due));return `${pageHead('CONTROLE FINANCEIRO','Financeiro','Registre entradas, despesas, contas e recebimentos sem confundir faturamento com dinheiro em caixa.',`<button class="btn btn-outline" data-action="new-bill">${icon('calendar')} Conta a pagar</button><button class="btn btn-primary" data-action="new-expense">${icon('plus')} Lançar movimentação</button>`)}<div class="toolbar"><select id="periodFilter" class="select" aria-label="Período financeiro"><option value="day" ${period==='day'?'selected':''}>Hoje</option><option value="week" ${period==='week'?'selected':''}>Esta semana (seg. até hoje)</option></select></div><div class="metric-grid">${metricCard('Entradas recebidas',money(m.income),'Pagamentos efetivamente registrados','money')}${metricCard('Saídas pagas',money(m.costs),'Despesas efetivamente pagas','wallet','orange')}${metricCard('Saldo do período',money(m.balance),'Entradas menos saídas','chart',m.balance<0?'red':'')}${metricCard('Serviços a receber',money(m.pending),'Valor em ordens ainda não pagas','clock','blue')}</div><div class="finance-grid"><section class="panel"><div class="panel-title"><div><h3>Movimentações</h3><p>Entradas e saídas lançadas no caixa</p></div></div>${transactionTable(txInRange(period).slice().sort((a,b)=>b.date.localeCompare(a.date)))}</section><section class="panel"><div class="panel-title"><div><h3>Contas a pagar</h3><p>Marque como paga para contabilizar a saída</p></div></div>${bills.length?`<div class="mini-list">${bills.map(b=>`<div class="mini-row"><div class="mini-time" style="min-width:60px">${human(b.due,{day:'2-digit',month:'2-digit'})}</div><div class="mini-info"><strong>${e(b.description)}</strong><small>${e(b.category)} · ${b.paid?'Paga':b.due<iso()?'Vencida':'Em aberto'}</small></div><div class="right"><strong class="text-sm">${money(b.amount)}</strong><div style="margin-top:6px">${b.paid?'<span class="status paid">Paga</span>':`<button class="btn btn-outline btn-sm" data-action="pay-bill" data-id="${e(b.id)}">Pagar</button>`}</div></div></div>`).join('')}</div>`:empty('Nenhuma conta cadastrada.')}</section></div><div class="section-spacer"></div>`}
function reportsView(){let m=metrics(period),range=dateSpan(period),orders=db.orders.filter(o=>o.finishedAt&&o.finishedAt>=range.from&&o.finishedAt<=range.to&&o.status!=='cancelado'),counts={};for(const o of orders)for(const s of o.services)if(s.done)counts[s.name]=(counts[s.name]||0)+1;let ranking=Object.entries(counts).sort((a,b)=>b[1]-a[1]);return `${pageHead('INTELIGÊNCIA DO NEGÓCIO','Relatórios','Fechamento diário e semanal para acompanhar resultados e tomar decisões.',`<button class="btn btn-outline" data-action="export-json">${icon('download')} Backup dos dados</button><button class="btn btn-primary" data-action="export-report">${icon('download')} Exportar CSV</button>`)}<div class="toolbar"><select id="periodFilter" class="select" aria-label="Período do relatório"><option value="day" ${period==='day'?'selected':''}>Hoje</option><option value="week" ${period==='week'?'selected':''}>Esta semana (seg. até hoje)</option></select><span class="pill">${human(range.from)} até ${human(range.to)}</span></div><div class="metric-grid">${metricCard('Recebimentos',money(m.income),'Entradas do período','money')}${metricCard('Despesas pagas',money(m.costs),'Saídas do período','wallet','orange')}${metricCard('Saldo de caixa',money(m.balance),'Entradas − saídas, não é lucro','chart')}${metricCard('Serviços concluídos',m.completed,'Veículos finalizados no período','check','blue')}</div><div class="finance-grid"><section class="panel"><div class="panel-title"><div><h3>Resumo dos valores</h3><p>Recebimentos e despesas registrados</p></div></div>${financeBars(m)}<div class="separator"></div><p class="report-summary">Ordens não pagas (todas as datas): <b>${money(m.pending)}</b><br>Contas em aberto (todas as datas): <b>${money(m.unpaidBills)}</b><br>Orçamentos em análise: <b>${db.orders.filter(o=>o.status==='orcamento').length}</b></p></section><section class="panel"><div class="panel-title"><div><h3>Serviços realizados</h3><p>Quantidade por serviço concluído</p></div></div>${ranking.length?`<div class="mini-list">${ranking.map(([name,count])=>`<div class="split-top text-sm"><span>${e(name)}</span><strong>${count}x</strong></div>`).join('')}</div>`:empty('Nenhum serviço concluído no período.')}</section></div><div class="section-spacer"></div><section class="panel"><div class="panel-title"><div><h3>Detalhes dos atendimentos finalizados</h3><p>Baseado na data de finalização dos veículos</p></div></div>${orderTable(orders)}</section><div class="section-spacer"></div><div class="note">Relatório operacional simples: recebimentos e despesas são lançamentos de caixa, enquanto “serviços concluídos” usa a data de finalização. Sem apuração de impostos, margens, conciliação bancária ou DRE nesta versão.</div>`}
function stockView(){return `${pageHead('PRÓXIMA ETAPA','Controle de estoque','Módulo planejado para uma versão futura, conforme solicitado.')}<div class="stock-card">${icon('package')}<h2>Estoque vem depois.</h2><p>Podemos incluir produtos, quantidade disponível, estoque mínimo, entradas e consumo por serviço. Nesta primeira versão, o foco está nos atendimentos, ordens de serviço, agenda e números financeiros — sem fingir que um controle ainda não construído já funciona.</p><button class="btn btn-outline" data-action="go" data-page="dashboard">Voltar ao painel ${icon('arrow')}</button></div>`}
function modalShell(title,kicker,body,footer='',wide=false){return `<div class="modal-backdrop" data-action="backdrop"><div class="modal ${wide?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><div><div class="eyebrow">${e(kicker)}</div><h2 id="modalTitle">${e(title)}</h2></div><button class="modal-close" data-action="close-modal" aria-label="Fechar">×</button></div><div class="modal-body">${body}</div>${footer?`<div class="modal-footer">${footer}</div>`:''}</div></div>`}
function openModal(which,id){modal={which,id};renderModal()}
function renderModal(){const root=document.getElementById('modalRoot');if(!modal){root.innerHTML='';return}root.innerHTML=({orderForm:orderFormView,clientForm:clientFormView,expenseForm:expenseFormView,billForm:billFormView,orderDetail:orderDetailView,clientDetail:clientDetailView,paymentForm:paymentFormView}[modal.which]||(()=>''))();let focus=root.querySelector('input:not([type=hidden]), select, button.modal-close');if(focus)focus.focus({preventScroll:true})}
function closeModal(){modal=null;document.getElementById('modalRoot').innerHTML=''}
function orderFormView(){const budget=modal.id?.budget,selectedClient=modal.id?.clientId||'',opts=[['','Novo cliente (cadastrar junto)'],...db.clients.map(c=>[c.id,`${c.name} · ${c.vehicles.map(v=>v.plate).join(', ')}`])];let body=`<form id="orderForm"><input type="hidden" name="kind" value="${budget?'budget':'order'}"><div class="form-section">01 / Cliente e veículo</div><div class="form-grid">${SELECT('Cliente já cadastrado','clientId',opts,selectedClient,true)}<div id="newClientFields" class="full"><div class="form-grid">${FIELD('Nome do cliente','name',{required:!selectedClient,placeholder:'Ex.: João Silva'})}${FIELD('Telefone / WhatsApp','phone',{type:'tel',placeholder:'(15) 99999-9999'})}</div></div>${FIELD('Placa','plate',{required:true,placeholder:'ABC1D23',maxlength:8})}${FIELD('Modelo do veículo','model',{required:true,placeholder:'Ex.: Honda Civic'})}${FIELD('Cor (opcional)','color',{placeholder:'Ex.: Branco'})}</div><div class="form-section">02 / Serviços e orçamento <span class="muted text-sm">Marque e ajuste os valores</span></div>${SERVICES.map((s,i)=>`<div class="service-line"><input type="checkbox" id="service_${i}" name="serviceSelected" value="${i}" ${i===0&&!budget?'checked':''}><label for="service_${i}">${e(s.name)}</label><input type="number" aria-label="Preço de ${e(s.name)}" min="0" max="1000000" step="0.01" name="servicePrice_${i}" value="${s.price}"></div>`).join('')}<div class="form-grid mt-16">${FIELD('Serviço personalizado (opcional)','customName',{placeholder:'Ex.: Remoção de manchas'})}${FIELD('Valor personalizado (R$)','customPrice',{type:'number',value:'0',min:0,step:'.01'})}</div><div class="order-total"><span>Total estimado</span><strong id="formTotal">${money(budget?0:90)}</strong></div><div class="form-section">03 / Organização do atendimento</div><div class="form-grid">${FIELD('Data prevista','scheduledDate',{type:'date',value:iso()})}${FIELD('Horário','scheduledTime',{type:'time',value:budget?'':'09:00'})}${SELECT('Forma de pagamento prevista','paymentMethod',[['','A combinar'],['Pix','Pix'],['Dinheiro','Dinheiro'],['Débito','Cartão de débito'],['Crédito','Cartão de crédito'],['Transferência','Transferência'],['Outro','Outro']])}${FIELD('Observações e cuidados','notes',{textarea:true,full:true,placeholder:'Instruções específicas, itens a verificar, observações do cliente...'})}</div></form>`;let footer=`<span class="muted text-sm">* Campos obrigatórios</span><div class="right-actions"><button class="btn btn-outline" data-action="close-modal">Cancelar</button><button class="btn btn-primary" type="submit" form="orderForm">${icon('check')} ${budget?'Salvar orçamento':'Criar atendimento'}</button></div>`;setTimeout(syncClientFields,0);return modalShell(budget?'Novo orçamento':'Novo atendimento',budget?'PROPOSTA COMERCIAL':'CADASTRO RÁPIDO',body,footer,true)}
function syncClientFields(){const form=document.getElementById('orderForm');if(!form)return;const selected=form.elements.clientId.value;const wrap=document.getElementById('newClientFields');wrap.classList.toggle('hidden',!!selected);const name=form.elements.name;name.required=!selected;if(selected){let c=client(selected);if(c&&c.vehicles.length){form.elements.plate.value=c.vehicles[0].plate;form.elements.model.value=c.vehicles[0].model;form.elements.color.value=c.vehicles[0].color||''}}else{form.elements.plate.value='';form.elements.model.value='';form.elements.color.value=''}}
function syncTotal(){const f=document.getElementById('orderForm');if(!f)return;let sum=SERVICES.reduce((a,s,i)=>a+(f.querySelector(`#service_${i}`).checked?(safeAmt(f.elements[`servicePrice_${i}`].value)||0):0),0);if(f.elements.customName.value.trim())sum+=safeAmt(f.elements.customPrice.value)||0;document.getElementById('formTotal').textContent=money(sum)}
function clientFormView(){let body=`<form id="clientForm" class="form-grid">${FIELD('Nome completo','name',{required:true,placeholder:'Nome do cliente'})}${FIELD('Telefone / WhatsApp','phone',{type:'tel',placeholder:'(15) 99999-9999'})}${FIELD('Placa','plate',{required:true,placeholder:'ABC1D23',maxlength:8})}${FIELD('Modelo do carro','model',{required:true,placeholder:'Ex.: VW Polo'})}${FIELD('Cor','color',{placeholder:'Opcional'})}</form>`;return modalShell('Cadastrar cliente e veículo','NOVO CADASTRO',body,`<span class="muted text-sm">Cadastro na empresa selecionada • acesso protegido</span><div class="right-actions"><button class="btn btn-outline" data-action="close-modal">Cancelar</button><button class="btn btn-primary" form="clientForm" type="submit">Salvar cliente</button></div>`)}
function expenseFormView(){let body=`<form id="expenseForm" class="form-grid">${SELECT('Tipo de lançamento','type',[['saida','Saída (despesa paga)'],['entrada','Entrada avulsa recebida']])}${FIELD('Valor (R$)','amount',{type:'number',min:'.01',step:'.01',required:true,placeholder:'0,00'})}${FIELD('Descrição','description',{required:true,full:true,placeholder:'Ex.: Compra de produtos de limpeza'})}${FIELD('Categoria','category',{placeholder:'Ex.: Insumos'})}${FIELD('Data efetiva','date',{type:'date',value:iso(),required:true})}</form>`;return modalShell('Registrar movimentação','CAIXA',body,`<span class="muted text-sm">Use "Registrar pagamento" no atendimento para receber serviços.</span><div class="right-actions"><button class="btn btn-outline" data-action="close-modal">Cancelar</button><button class="btn btn-primary" form="expenseForm" type="submit">Registrar</button></div>`)}
function billFormView(){let body=`<form id="billForm" class="form-grid">${FIELD('Descrição','description',{required:true,full:true,placeholder:'Ex.: Fornecedor de produtos'})}${FIELD('Valor (R$)','amount',{type:'number',min:'.01',step:'.01',required:true})}${FIELD('Vencimento','due',{type:'date',value:shift(7),required:true})}${FIELD('Categoria','category',{placeholder:'Ex.: Fornecedor'})}</form>`;return modalShell('Cadastrar conta a pagar','COMPROMISSOS',body,`<span class="muted text-sm">A conta só entra nas saídas quando for marcada como paga.</span><div class="right-actions"><button class="btn btn-outline" data-action="close-modal">Cancelar</button><button class="btn btn-primary" form="billForm" type="submit">Salvar conta</button></div>`)}
function orderDetailView(){let o=db.orders.find(z=>z.id===modal.id);if(!o)return modalShell('Não encontrado','ATENDIMENTO',empty('Registro não encontrado.'));let c=client(o.clientId),v=veh(o),budget=o.status==='orcamento';let detail=`<div class="detail-grid"><div class="detail-cell"><small>Cliente</small><strong>${e(c?.name||'Não encontrado')}</strong></div><div class="detail-cell"><small>Veículo</small><strong>${e(v.model)} · ${e(o.plate)}</strong></div><div class="detail-cell"><small>Agendamento</small><strong>${human(o.scheduledDate,{day:'2-digit',month:'2-digit'})} ${e(o.scheduledTime||'')}</strong></div><div class="detail-cell"><small>Situação</small>${status(o.status)}</div><div class="detail-cell"><small>Pagamento</small><strong>${o.paid?'Recebido':'Não registrado'}</strong></div><div class="detail-cell"><small>Forma de pagamento</small><strong>${e(o.paymentMethod||'A definir')}</strong></div></div>${o.notes?`<div class="note mb-16"><strong>Observações:</strong> ${e(o.notes)}</div>`:''}<div class="form-section">${budget?'Serviços do orçamento':'Checklist de execução'} <span class="muted text-sm">${budget?'Proposta, ainda não executada':`${o.services.filter(s=>s.done).length}/${o.services.length} concluídos`}</span></div><div class="detail-list">${o.services.map((s,i)=>`<div class="detail-service"><label>${budget?icon('clipboard'):`<input type="checkbox" data-action="toggle-task" data-id="${e(o.id)}" data-index="${i}" ${s.done?'checked':''} ${['cancelado','entregue'].includes(o.status)?'disabled':''}>`}<span style="${s.done&&!budget?'text-decoration:line-through;opacity:.7':''}">${e(s.name)}</span></label><strong>${money(s.price)}</strong></div>`).join('')}</div><div class="order-total"><span>${budget?'Total do orçamento':'Valor do atendimento'}</span><strong>${money(total(o))}</strong></div><div class="form-section">Acompanhamento</div><div class="timeline">${(o.history||[]).slice().reverse().map(h=>`<div class="timeline-item"><strong>${e(h.note)}</strong>${e(new Date(h.at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))}</div>`).join('')}</div>${!budget?``:''}`;let actions=budget?`<button class="btn btn-outline" data-action="print">${icon('file')} Imprimir / PDF</button><button class="btn btn-primary" data-action="advance" data-id="${e(o.id)}" data-next="agendado">${icon('check')} Aprovar e agendar</button>`:o.status==='cancelado'?`<span class="muted text-sm">Atendimento cancelado</span>`:`${o.status==='agendado'?`<button class="btn btn-primary" data-action="advance" data-id="${e(o.id)}" data-next="em_andamento">Iniciar serviço ${icon('arrow')}</button>`:''}${o.status==='em_andamento'?`<button class="btn btn-primary" data-action="advance" data-id="${e(o.id)}" data-next="pronto">Marcar como pronto ${icon('check')}</button>`:''}${o.status==='pronto'?`<button class="btn btn-primary" data-action="advance" data-id="${e(o.id)}" data-next="entregue">Confirmar entrega ${icon('check')}</button>`:''}${!o.paid?`<button class="btn btn-outline" data-action="payment" data-id="${e(o.id)}">${icon('money')} Registrar pagamento</button>`:''}<button class="btn btn-outline" data-action="whatsapp" data-id="${e(o.id)}">${icon('phone')} Avisar cliente</button>`;let footer=`<span class="muted text-sm">${e(o.id)} · ${e(o.plate)}</span><div class="right-actions detail-actions">${actions}<button class="btn btn-outline" data-action="close-modal">Fechar</button></div>`;return modalShell(`${budget?'Orçamento':'Atendimento'} ${o.id}`,budget?'PROPOSTA':'ORDEM DE SERVIÇO',detail,footer,true)}
function clientDetailView(){let c=client(modal.id);if(!c)return modalShell('Cliente não encontrado','CADASTRO',empty());let orders=db.orders.filter(o=>o.clientId===c.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));let body=`<div class="client-head"><div class="client-avatar">${e(initials(c.name))}</div><div><strong>${e(c.name)}</strong><small>${e(c.phone||'Telefone não cadastrado')}</small></div></div><div class="form-section">Veículos cadastrados</div><div class="pills">${c.vehicles.map(v=>`<span class="pill">${e(v.model)} · ${e(v.plate)} ${v.color?`· ${e(v.color)}`:''}</span>`).join('')}</div><div class="form-section">Histórico de orçamentos e atendimentos</div>${orders.length?`<div class="detail-list">${orders.map(o=>`<div class="detail-service"><div><strong>${e(o.id)} · ${e(o.plate)}</strong><div class="muted text-sm">${human(o.createdAt)} · ${e(o.services.map(s=>s.name).join(', '))}</div></div><button class="btn btn-outline btn-sm" data-action="view-order" data-id="${e(o.id)}">Ver</button></div>`).join('')}</div>`:empty('Nenhum atendimento para este cliente.')}`;return modalShell(c.name,'HISTÓRICO DO CLIENTE',body,`<span class="muted text-sm">${c.vehicles.length} veículo(s) cadastrado(s)</span><div class="right-actions"><button class="btn btn-primary" data-action="new-order" data-client="${e(c.id)}">Novo serviço</button><button class="btn btn-outline" data-action="close-modal">Fechar</button></div>`)}
function paymentFormView(){let o=db.orders.find(z=>z.id===modal.id);if(!o)return '';let body=`<div class="note info-note mb-16">Pagamento de <strong>${e(o.id)}</strong>, ${e(clientName(o))}. O valor total será lançado como entrada efetivamente recebida.</div><form id="paymentForm" class="form-grid"><input type="hidden" name="orderId" value="${e(o.id)}">${FIELD('Valor recebido (R$)','amount',{value:total(o),type:'number',min:'.01',step:'.01',required:true})}${SELECT('Forma de pagamento','method',[['Pix','Pix'],['Dinheiro','Dinheiro'],['Débito','Cartão de débito'],['Crédito','Cartão de crédito'],['Transferência','Transferência'],['Outro','Outro']],o.paymentMethod||'Pix')}${FIELD('Data do pagamento','date',{type:'date',value:iso(),required:true,full:true})}</form><div class="note mt-16">Nesta versão, o pagamento é integral. Pagamentos parciais, estornos e parcelamentos requerem regras adicionais antes do uso real.</div>`;return modalShell('Registrar recebimento','PAGAMENTO',body,`<span class="muted text-sm">Total do serviço: ${money(total(o))}</span><div class="right-actions"><button class="btn btn-outline" data-action="close-modal">Cancelar</button><button class="btn btn-primary" type="submit" form="paymentForm">Confirmar recebimento</button></div>`)}
function formSubmit(ev){const f=ev.target;if(!['orderForm','clientForm','expenseForm','billForm','paymentForm'].includes(f.id))return;if(!CLOUD.active){ev.preventDefault();CLOUD.show('Entre na conta para registrar informações.');return;}ev.preventDefault();if(!f.reportValidity())return;const v=Object.fromEntries(new FormData(f).entries());try{
 if(f.id==='orderForm'){
  const plate=String(v.plate||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate)){notice('Confira a placa: use 7 caracteres (ex.: ABC1D23).','error');return}
  let selected=SERVICES.flatMap((s,i)=>f.querySelector(`#service_${i}`).checked?[{name:s.name,price:safeAmt(f.elements[`servicePrice_${i}`].value),done:false}]:[]);if(v.customName.trim())selected.push({name:v.customName.trim(),price:safeAmt(v.customPrice),done:false});if(!selected.length||selected.some(s=>!Number.isFinite(s.price))){notice('Selecione pelo menos um serviço e informe valores válidos.','error');return}
  const existingOwner=db.clients.find(c=>c.vehicles.some(z=>z.plate===plate));
  if(existingOwner&&existingOwner.id!==v.clientId){notice('Esta placa já pertence a outro cadastro. Selecione o cliente existente.','error');return}
  if(v.kind!=='budget'&&v.scheduledTime&&db.orders.some(o=>isWork(o)&&o.status!=='entregue'&&o.scheduledDate===v.scheduledDate&&o.scheduledTime===v.scheduledTime)&&!confirm('Já existe um atendimento marcado para este horário. Deseja continuar mesmo assim?'))return;
  let customer=v.clientId?client(v.clientId):null;if(!customer){if(!String(v.name||'').trim()){notice('Informe o nome do cliente.','error');return}customer={id:uid(),name:v.name.trim(),phone:String(v.phone||'').trim(),vehicles:[]};db.clients.push(customer)}
  let vehicle=customer.vehicles.find(z=>z.plate===plate);if(!vehicle){vehicle={plate,model:String(v.model||'').trim(),color:String(v.color||'').trim()};customer.vehicles.push(vehicle)}else if(v.model.trim()){vehicle.model=v.model.trim();vehicle.color=v.color.trim()}
  let type=v.kind==='budget'?'orcamento':'agendado',id=`${type==='orcamento'?'ORC':'OS'}-${db.nextId++}`,order={id,clientId:customer.id,plate,status:type,scheduledDate:v.scheduledDate||iso(),scheduledTime:v.scheduledTime||'',createdAt:iso(),finishedAt:null,services:selected,notes:v.notes.trim(),paymentMethod:v.paymentMethod||'',paid:false,paidAt:null,history:[{at:new Date().toISOString(),note:type==='orcamento'?'Orçamento criado':'Atendimento cadastrado'}]};db.orders.push(order);save();page=type==='orcamento'?'budgets':'orders';q='';filter='all';closeModal();render();notice(type==='orcamento'?'Orçamento criado com sucesso.':'Atendimento cadastrado com sucesso.');openModal('orderDetail',id);return;
 }
 if(f.id==='clientForm'){let plate=String(v.plate||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate)){notice('Confira a placa informada.','error');return}if(db.clients.some(c=>c.vehicles.some(z=>z.plate===plate))){notice('Esta placa já está vinculada a um cliente.','error');return}db.clients.push({id:uid(),name:v.name.trim(),phone:v.phone.trim(),vehicles:[{plate,model:v.model.trim(),color:v.color.trim()}]});page='clients';q='';}
 if(f.id==='expenseForm'){let amount=safeAmt(v.amount);if(!Number.isFinite(amount)||amount<=0){notice('Informe um valor positivo.','error');return}db.transactions.push({id:uid(),type:v.type==='entrada'?'entrada':'saida',amount,description:v.description.trim(),category:v.category.trim()||'Outros',date:v.date});page='finance';}
 if(f.id==='billForm'){let amount=safeAmt(v.amount);if(!Number.isFinite(amount)||amount<=0){notice('Informe um valor positivo.','error');return}db.bills.push({id:uid(),description:v.description.trim(),amount,due:v.due,category:v.category.trim()||'Outros',paid:false});page='finance';}
 if(f.id==='paymentForm'){let o=db.orders.find(z=>z.id===v.orderId);if(!o||o.paid||!isWork(o)){notice('Pagamento não pode ser registrado.','error');return}let amount=safeAmt(v.amount);if(!Number.isFinite(amount)||amount!==Math.round(total(o)*100)/100){notice('Nesta versão, registre exatamente o valor integral da ordem de serviço.','error');return}o.paid=true;o.paidAt=v.date;o.paymentMethod=v.method;o.history.push({at:new Date().toISOString(),note:`Pagamento recebido via ${v.method} (${money(amount)})`});db.transactions.push({id:uid(),type:'entrada',amount,description:`Recebimento ${o.id}`,category:'Serviço',date:v.date,orderId:o.id});}
 save();closeModal();render();notice('Registro salvo com sucesso.');
 }catch(err){console.error(err);notice('Não foi possível salvar. Verifique os dados.','error')}}
function download(name,data,mime){const blob=new Blob([data],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2500)}
function exportReport(){let r=dateSpan(period),tx=txInRange(period),completed=db.orders.filter(o=>o.finishedAt&&o.finishedAt>=r.from&&o.finishedAt<=r.to&&o.status!=='cancelado'),rows=[[`${CLOUD.workspace.name.toLocaleUpperCase('pt-BR')} - RELATÓRIO INFOTECH.IO`],['Período',r.from,r.to],[],['Data','Tipo','Descrição','Categoria','Valor (R$)'],...tx.map(t=>[t.date,t.type,t.description,t.category,t.amount.toFixed(2).replace('.',',')]),[],['RESUMO'],['Entradas',metrics(period).income.toFixed(2).replace('.',',')],['Saídas',metrics(period).costs.toFixed(2).replace('.',',')],['Saldo',metrics(period).balance.toFixed(2).replace('.',',')],['Serviços finalizados',completed.length],[],['Atendimento','Placa','Cliente','Data finalização','Serviços','Valor'],...completed.map(o=>[o.id,o.plate,clientName(o),o.finishedAt,o.services.map(s=>s.name).join(' + '),total(o).toFixed(2).replace('.',',')])];let csv='\uFEFF'+rows.map(row=>row.map(v=>`"${String(v??'').replaceAll('"','""').replace(/^[=+@\-\t\r]/,m=>"'"+m)}"`).join(';')).join('\r\n');download(`detailnow-relatorio-${r.from}-${r.to}.csv`,csv,'text/csv;charset=utf-8');notice('Relatório CSV gerado.')}
function setStatus(o,next){if(next==='agendado'&&o.scheduledTime&&db.orders.some(other=>other.id!==o.id&&isWork(other)&&other.status!=='entregue'&&other.scheduledDate===o.scheduledDate&&other.scheduledTime===o.scheduledTime)&&!confirm('Já existe um atendimento neste horário. Aprovar mesmo assim?'))return;const permitted={orcamento:['agendado'],agendado:['em_andamento'],em_andamento:['pronto'],pronto:['entregue'],entregue:[],cancelado:[]};if(!permitted[o.status]?.includes(next))return notice('Mudança de situação não permitida.','error');if(next==='pronto'&&o.services.some(s=>!s.done))return notice('Marque todos os serviços do checklist antes de finalizar.','error');o.status=next;let label={agendado:'Orçamento aprovado e agendado',em_andamento:'Serviço iniciado',pronto:'Serviço concluído; veículo pronto',entregue:'Veículo entregue'}[next];if(next==='pronto')o.finishedAt=iso();o.history.push({at:new Date().toISOString(),note:label});save();render();openModal('orderDetail',o.id);notice(label+'.')}
function whatsApp(o){const c=client(o.clientId),digits=String(c?.phone||'').replace(/\D/g,'');if(digits.length<10||digits.length>13){notice('Cadastre um telefone válido com DDD para avisar este cliente.','error');return}let phone=digits.startsWith('55')?digits:`55${digits}`;const business=CLOUD.workspace.name;const msg=o.status==='pronto'?`Olá, ${c.name}! Aqui é da ${business}. O seu veículo ${veh(o).model} (${o.plate}) está pronto e pode ser retirado. Obrigado!`:o.status==='entregue'?`Olá, ${c.name}! A ${business} agradece pela preferência. O serviço do veículo ${veh(o).model} (${o.plate}) foi finalizado e entregue.`:`Olá, ${c.name}! Aqui é da ${business}. Estamos entrando em contato sobre o atendimento do veículo ${veh(o).model} (${o.plate}).`;window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,'_blank','noopener,noreferrer');notice('Mensagem preparada no WhatsApp; confirme o envio por lá.')}
function clickAction(ev){const btn=ev.target.closest('[data-action]');if(!btn)return;const action=btn.dataset.action,id=btn.dataset.id;if(!CLOUD.active){CLOUD.show('Entre na conta e escolha uma empresa para continuar.');return;}if(action==='backdrop'){if(ev.target===btn)closeModal();return}if(action==='toggle-menu'){document.querySelector('.sidebar').classList.toggle('mobile-open');return}if(action==='close-modal'){closeModal();return}if(action==='go'){page=btn.dataset.page||'dashboard';q='';filter='all';closeModal();document.querySelector('.sidebar').classList.remove('mobile-open');render();window.scrollTo(0,0);return}if(action==='new-order'){openModal('orderForm',{budget:false,clientId:btn.dataset.client||''});return}if(action==='new-budget'){openModal('orderForm',{budget:true});return}if(action==='new-client'){openModal('clientForm');return}if(action==='view-order'){openModal('orderDetail',id);return}if(action==='view-client'){openModal('clientDetail',id);return}if(action==='new-expense'){openModal('expenseForm');return}if(action==='new-bill'){openModal('billForm');return}if(action==='payment'){openModal('paymentForm',id);return}if(action==='advance'){let o=db.orders.find(z=>z.id===id);if(o)setStatus(o,btn.dataset.next);return}if(action==='toggle-task'){let o=db.orders.find(z=>z.id===id),i=Number(btn.dataset.index);if(!o||!isWork(o)||['cancelado','entregue'].includes(o.status)||!o.services[i])return;o.services[i].done=btn.checked;o.history.push({at:new Date().toISOString(),note:`${o.services[i].name}: ${btn.checked?'concluído':'reaberto'}`});save();renderModal();return}if(action==='whatsapp'){let o=db.orders.find(z=>z.id===id);if(o)whatsApp(o);return}if(action==='print'){window.print();return}if(action==='pay-bill'){let b=db.bills.find(z=>z.id===id);if(!b||b.paid)return;if(!confirm(`Confirmar pagamento de ${money(b.amount)} referente a ${b.description}?`))return;b.paid=true;b.paidAt=iso();db.transactions.push({id:uid(),type:'saida',amount:b.amount,description:`Pagamento: ${b.description}`,category:b.category,date:iso(),billId:b.id});save();render();notice('Conta paga e saída registrada.');return}if(action==='export-report'){exportReport();return}if(action==='export-json'){download(`detailnow-backup-${iso()}.json`,JSON.stringify(db,null,2),'application/json;charset=utf-8');notice('Cópia JSON baixada. Guarde o arquivo com segurança.');return}}
document.addEventListener('click',clickAction);
document.addEventListener('submit',formSubmit);
document.addEventListener('change',ev=>{if(ev.target.id==='statusFilter'){filter=ev.target.value;render()}else if(ev.target.id==='periodFilter'){period=ev.target.value;render()}else if(ev.target.name==='clientId'&&ev.target.form?.id==='orderForm'){syncClientFields()}else if(ev.target.closest('#orderForm'))syncTotal()});
document.addEventListener('input',ev=>{if(ev.target.id==='search'){q=ev.target.value;const start=ev.target.selectionStart;render();let input=document.getElementById('search');if(input){input.focus();input.setSelectionRange(start,start)}}else if(ev.target.closest('#orderForm'))syncTotal()});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'){if(modal)closeModal();else document.querySelector('.sidebar').classList.remove('mobile-open')}});
render();
queueMicrotask(()=>CLOUD.init());
;
/* InfoTech.io: login Google, identidade visual e uma empresa por conta.
   Complemento carregado junto ao aplicativo; preserva empresas legadas existentes. */
(() => {
  'use strict';
  const logo = 'mark.svg';
  function useOfficialLogo(root=document) {
    root.querySelectorAll('img[src="mark.svg"]').forEach(img => {
      img.alt = 'Logo oficial InfoTech.io';
      img.addEventListener('error', () => {img.src='mark.svg';}, {once:true});
      img.src = logo;
    });
  }
  const oldShow = CLOUD.show.bind(CLOUD);
  CLOUD.show = function(message='') {
    oldShow(message);
    const root = document.getElementById('authRoot');
    const heading = root.querySelector('.auth-title');
    if(heading) {
      heading.querySelector('b').textContent='InfoTech.io';
      heading.querySelector('small').textContent='Sistema de gestão para estéticas automotivas';
    }
    useOfficialLogo(root);
    if(this.user) {
      const companyForm=root.querySelector('#cloudCompany');
      if(this.workspaces.length && companyForm) companyForm.remove();
      const companies=root.querySelector('.workspace-list');
      if(companies && this.workspaces.length===1) {
        const current=document.createElement('div');
        current.className='workspace-current';
        current.textContent='Empresa vinculada: '+this.workspaces[0].name;
        companies.replaceWith(current);
      } else if(companies && this.workspaces.length>1) {
        // A conta já possuía duas empresas antes da regra nova. Não excluir nem ocultar dados.
        const warning=document.createElement('p');
        warning.className='auth-message legacy-company-warning';
        warning.textContent='Esta conta já tem mais de uma empresa cadastrada. Os dados existentes foram preservados; escolha uma empresa abaixo. Novos cadastros de empresa nesta conta estão bloqueados.';
        companies.before(warning);
      }
      if(!this.workspaces.length && companyForm) {
        const label=companyForm.querySelector('label');
        if(label)label.firstChild.textContent='Nome da sua empresa';
        const create=companyForm.querySelector('button[type="submit"]');
        if(create)create.textContent='Criar minha empresa';
      }
    }
  };
  const oldRefresh=CLOUD.refreshUI.bind(CLOUD);
  CLOUD.refreshUI=function() {
    oldRefresh();
    document.getElementById('workspaceSwitch').hidden=true;
    const footer=document.getElementById('appFooter');
    footer.textContent=footer.textContent.replaceAll('DetailNow by InfoTech.io','InfoTech.io').replaceAll('DetailNow • by InfoTech.io','InfoTech.io');
    useOfficialLogo();
  };
  const oldCreateCompany=CLOUD.createCompany.bind(CLOUD);
  CLOUD.createCompany=function(form) {
    if(this.workspaces.length) {
      this.show('Cada conta pode criar somente uma empresa. Para outro estabelecimento, utilize outra conta.');
      return;
    }
    return oldCreateCompany(form);
  };
  const oldRender=render;
  render=function(...args){
    const result=oldRender(...args);
    const kicker=document.querySelector('.welcome-kicker');
    if(kicker)kicker.textContent='INFOTECH.IO / GESTÃO AUTOMOTIVA';
    return result;
  };
  const style=document.createElement('style');
  style.textContent='.google-divider{text-align:center;color:#8da1ba;font-size:11px;margin:13px 0 10px}.google-login{display:flex;width:100%;background:#fff;color:#26354b;border:1px solid #cfd8e4;font-weight:800}.google-login:before{content:"G";display:grid;place-items:center;font-weight:900;font-size:16px;width:23px;height:23px;border-radius:50%;color:#4285f4;background:#eff5ff}.google-login:hover{background:#f2f6fc}.workspace-current{border:1px solid #36557c;border-radius:9px;background:#14263f;padding:14px;margin:14px 0;color:#d8e8ff;font-size:12px;font-weight:700}.legacy-company-warning{margin-top:14px}.brand-mark{background:#111d30}.brand-mark img,.auth-title img{object-fit:contain;background:#111d30}';
  document.head.appendChild(style);
  CLOUD.refreshUI();
  if(!CLOUD.active && document.getElementById('authRoot').querySelector('.auth-panel'))CLOUD.show();
})();;
/* InfoTech.io | versão comercial: catálogo por empresa, acesso restrito e orçamentos para impressão. */
(() => {
 'use strict';
 const defaults=SERVICES.map(s=>({name:s.name,price:s.price,active:true}));
 const owner=()=>CLOUD.active&&CLOUD.roleByWorkspace?.[CLOUD.workspace?.id]==='owner';
 const catalogue=()=>Array.isArray(db.servicesCatalog)?db.servicesCatalog:defaults;
 const syncServices=()=>SERVICES.splice(0,SERVICES.length,...catalogue().filter(s=>s.active!==false).map(s=>({name:String(s.name),price:Number(s.price)||0})));
 const style=document.createElement('style');
 style.textContent=`
 .page-heading p,.metric-foot,.panel-title p,.welcome-screen>p,.welcome-foot,.info-note,.workspace-summary,.workspace-label,.sidebar-label,.app-footer,.auth-subtitle,.auth-bottom small{display:none!important}
 #platformAdminShortcut,#ownerInvite{display:none!important}
 .page-content{min-width:0}.it-services .panel{padding:22px}.it-service-row{display:grid;grid-template-columns:minmax(0,2fr) minmax(130px,1fr) auto;gap:12px;align-items:end;margin:14px 0;padding:13px;border:1px solid #304661;border-radius:12px}
 .it-service-row .field{min-width:0}.it-service-row input{width:100%;min-width:0}.it-service-actions{display:flex;gap:8px;flex-wrap:wrap}.it-service-hint{font-size:12px;color:#b2c9df}
 .it-service-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;position:sticky;top:0;z-index:3;background:#102137;padding:10px 0 14px;margin-bottom:4px;border-bottom:1px solid #304661}.it-service-toolbar h3{margin:0}.it-service-toolbar .it-service-actions{margin-left:auto;justify-content:flex-end}@media(max-width:600px){.it-service-toolbar{position:static}.it-service-toolbar .it-service-actions{width:100%;margin-left:0}.it-service-toolbar .btn{white-space:normal}}
 .service-line input[type=number][readonly]{background:rgba(36,52,74,.55);color:#d4e5f8;cursor:default}
 @media(max-width:900px){.page-content{padding:18px 14px 105px!important}.topbar{padding:10px 14px!important}.heading-actions{flex-wrap:wrap}.modal{max-width:calc(100vw - 20px)!important}.table-scroll{max-width:100%;overflow-x:auto}.main-content{min-width:0}.finance-grid,.metric-grid,.form-grid{min-width:0}}
 @media(max-width:600px){.topbar-actions{gap:6px;min-width:0}.topbar-date{display:none!important}.top-new{padding:8px!important;font-size:12px!important}.page-heading{flex-direction:column;align-items:stretch!important;gap:12px}.heading-actions{width:100%}.heading-actions>.btn{flex:1;justify-content:center}.metric-grid,.finance-grid,.cards-grid{grid-template-columns:1fr!important}.it-service-row{grid-template-columns:minmax(0,1fr);padding:12px}.it-service-actions{justify-content:stretch}.it-service-actions .btn{flex:1}.service-line{display:grid;grid-template-columns:25px minmax(0,1fr) minmax(92px,110px);gap:7px}.service-line label{min-width:0;overflow-wrap:anywhere}.service-line input[type=number]{width:100%;min-width:0}.modal-backdrop{padding:7px}.modal{width:100%!important;max-height:95dvh!important;overflow:auto}.modal-body{padding:14px!important}.modal-footer{padding:12px!important;gap:8px;flex-wrap:wrap}.right-actions{flex-wrap:wrap}.right-actions .btn{flex:1}.topbar-start{min-width:0}.breadcrumbs{font-size:12px}.mobile-nav{z-index:200}}
 `;document.head.appendChild(style);
 const stockIdx=NAV.findIndex(n=>n.id==='stock');if(stockIdx>=0)NAV.splice(stockIdx,1);
 NAV.push({id:'services',name:'Serviços e preços',icon:'wallet'});
 const oldNav=renderNav;
 renderNav=function(){const idx=NAV.findIndex(n=>n.id==='services');let service;
   if(idx>=0&&!owner())service=NAV.splice(idx,1)[0];
   try{return oldNav()}finally{if(service)NAV.push(service)}
 };
 const oldRender=render;
 render=function(){if(page==='services'&&!owner())page='dashboard';
   const result=oldRender();const app=document.getElementById('app');
   if(CLOUD.active&&page==='services')app.innerHTML=servicePage();
   app.querySelectorAll('.note').forEach(n=>{if(/Relatório operacional simples:|clientes não precisam criar conta|confira os valores informados|apenas preparada no WhatsApp|saldo exibido não inclui/i.test(n.textContent))n.remove()});
   return result;
 };
 function servicePage(){return `<div class="it-services"><div class="page-heading"><div><div class="eyebrow">CONFIGURAÇÕES</div><h1>Serviços e preços</h1></div></div><section class="panel"><form id="it-catalog-form"><div class="panel-title it-service-toolbar"><h3>Tabela de preços</h3><div class="it-service-actions"><button class="btn btn-outline" type="button" id="it-add-service">+ Novo serviço</button><button class="btn btn-primary" type="submit">Salvar alterações</button></div></div><div id="it-catalog-rows">${catalogue().map((s,i)=>serviceRow(s,i)).join('')}</div></form></section></div>`}
 function serviceRow(s,i){return `<div class="it-service-row" data-row><div class="field"><label>Serviço</label><input required maxlength="90" name="service_name" value="${e(s.name)}" placeholder="Nome do serviço"></div><div class="field"><label>Valor (R$)</label><input type="number" name="service_price" value="${e(s.price)}" min="0" max="1000000" step="0.01" required></div><div class="field"><label>Disponibilidade</label><select name="service_active"><option value="true" ${s.active!==false?'selected':''}>Ativo</option><option value="false" ${s.active===false?'selected':''}>Inativo</option></select></div></div>`}
 document.addEventListener('click',ev=>{if(ev.target?.id!=='it-add-service')return;if(!owner())return;const root=document.getElementById('it-catalog-rows');root.insertAdjacentHTML('beforeend',serviceRow({name:'',price:0,active:true},root.childElementCount));root.lastElementChild.querySelector('input').focus()});
 document.addEventListener('submit',ev=>{if(ev.target?.id!=='it-catalog-form')return;ev.preventDefault();if(!owner()||CLOUD.blocked)return notice('Somente o proprietário altera os preços.','error');const rows=[...ev.target.querySelectorAll('[data-row]')];if(rows.length>100)return notice('Limite de 100 serviços.','error');
   const result=rows.map(row=>({name:row.querySelector('[name="service_name"]').value.trim(),price:safeAmt(row.querySelector('[name="service_price"]').value),active:row.querySelector('[name="service_active"]').value==='true'}));
   if(result.some(s=>!s.name||!Number.isFinite(s.price))||new Set(result.map(s=>s.name.toLocaleLowerCase('pt-BR'))).size!==result.length)return notice('Confira nomes, valores e serviços duplicados.','error');
   db.servicesCatalog=result;syncServices();save();render();notice('Tabela de preços atualizada.');
 });
 const prevSelect=CLOUD.selectWorkspace.bind(CLOUD);
 CLOUD.selectWorkspace=async function(id){const r=await prevSelect(id);if(!this.active||this.workspace?.id!==id)return r;
   if(!Array.isArray(db.servicesCatalog)&&owner()&&!this.blocked){db.servicesCatalog=defaults.map(s=>({...s}));save()}
   syncServices();render();return r;
 };
 CLOUD.loadWorkspaces=async function(){
   const [admin,members,workspaces]=await Promise.all([this.client.rpc('detailnow_is_platform_admin'),this.client.from('detailnow_memberships').select('workspace_id,role'),this.client.from('detailnow_workspaces').select('id,name,created_at,status').order('created_at',{ascending:true})]);this.isPlatformAdmin=!admin.error&&admin.data===true;
   if(members.error)throw members.error;
   this.roleByWorkspace=Object.fromEntries((members.data||[]).map(m=>[m.workspace_id,m.role]));
   const {data,error}=workspaces;if(error)throw error;
   this.workspaces=(data||[]).filter(w=>w.status!=='deleted');const active=this.workspaces.filter(w=>w.status==='active');
   if(!active.length){this.workspace=null;this.active=false;db=emptyData();syncServices();this.refreshUI();render();this.show(this.workspaces.length?'Estabelecimento suspenso. Contate a InfoTech.io.':'Acesso não autorizado. Solicite o cadastro à InfoTech.io.');return}
   let preferred=null;try{preferred=localStorage.getItem('detailnow_workspace_id')}catch(_){ }
   await this.selectWorkspace(active.find(w=>w.id===preferred)?.id||active[0].id);
 };
 const oldRefresh=CLOUD.refreshUI.bind(CLOUD);
 CLOUD.refreshUI=function(){oldRefresh();document.getElementById('platformAdminShortcut')?.remove();const btn=document.getElementById('cloudButton');if(btn){btn.textContent=this.user?'Sair':'Entrar';btn.dataset.cloudAction=this.user?'logout':'open'}const select=document.getElementById('workspaceSwitch');if(select)select.hidden=true};
 const oldShow=CLOUD.show.bind(CLOUD);
 CLOUD.show=function(message=''){oldShow(message);const root=document.getElementById('authRoot');root.querySelectorAll('#ownerInvite,#cloudCompany,a[href="admin.html"],.workspace-list').forEach(el=>el.remove());root.querySelectorAll('[value="signup"],[data-cloud-action="signup"]').forEach(el=>el.remove());root.querySelectorAll('button').forEach(b=>{if(/criar conta|cadastro|registrar/i.test(b.textContent)&&!b.closest('#cloudPassword'))b.remove()});root.querySelectorAll('p,small,.auth-message').forEach(p=>{if(/convite|criar conta|dados separados por empresa|sistema funciona/i.test(p.textContent))p.remove()});const title=root.querySelector('.auth-title b');if(title)title.textContent='InfoTech.io';const subtitle=root.querySelector('.auth-title small');if(subtitle)subtitle.textContent='Gestão automotiva';root.querySelectorAll('.auth-title img').forEach(img=>img.src='mark.svg')};
 const originalLogin=CLOUD.login.bind(CLOUD);
 CLOUD.login=function(form){return originalLogin(form,'login')};
 const prevModal=renderModal;
 renderModal=function(){const result=prevModal();if(modal?.which==='orderForm'){const f=document.getElementById('orderForm');if(f){f.querySelectorAll('[name^="servicePrice_"]').forEach(inp=>inp.readOnly=!owner());if(!owner()){const c=f.elements.customName?.closest('.field');const p=f.elements.customPrice?.closest('.field');if(c)c.style.display='none';if(p)p.style.display='none';}const section=f.querySelector('.form-section .muted');if(section)section.textContent=owner()?'Valores ajustáveis neste orçamento':'';syncTotal()}}return result};
 const oldOrderForm=orderFormView;
 orderFormView=function(){return oldOrderForm().replace('Marque e ajuste os valores','Selecione os serviços').replace('Serviço personalizado (opcional)',owner()?'Serviço personalizado (opcional)':'')};
 function quoteMarkup(o){const v=veh(o),c=client(o.clientId),business=CLOUD.workspace?.name||'InfoTech.io';const items=o.services.map((s,i)=>`<tr><td class="n">${i+1}</td><td>${e(s.name)}</td><td class="right">${money(s.price)}</td></tr>`).join('');return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orçamento ${e(o.id)} · ${e(business)}</title><style>
 @page{size:A4;margin:13mm 14mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff!important;color:#182539!important;font:12px/1.4 Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{max-width:182mm;margin:auto}header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1759b7;padding:0 0 15px;margin-bottom:20px}.brand{display:flex;gap:11px;align-items:center}.mark{width:44px;height:44px;border:2px solid #1759b7;border-radius:13px;display:grid;place-items:center;font:bold 17px Arial;color:#1759b7}.brand strong{display:block;font-size:17px}.brand small{display:block;font-size:10px;letter-spacing:.08em;color:#4e637d}.number{text-align:right}.number strong{font-size:19px;display:block}.number small{color:#66758a}h1{font-size:22px;margin:0 0 5px}.subtitle{color:#536780;margin:0 0 20px}.details{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px}.detail{border:1px solid #dfe6f0;border-radius:8px;padding:12px;min-height:81px}.detail h2{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#2768c2;margin:0 0 7px}.detail div{margin:2px 0}.detail b{color:#182539}table{width:100%;border-collapse:collapse;margin-bottom:0}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}th{background:#eaf1fb;color:#243b59;text-transform:uppercase;font-size:10px;letter-spacing:.05em;text-align:left;padding:12px 10px;border-bottom:1px solid #c7d8ef}td{padding:11px 10px;border-bottom:1px solid #e5ebf3}td.n{color:#8090a3;width:30px}.right{text-align:right;white-space:nowrap}.summary{display:flex;justify-content:flex-end;margin-top:17px;break-inside:avoid}.total{min-width:220px;background:#eaf1fb;border-radius:9px;padding:13px 16px;display:flex;justify-content:space-between;align-items:center;gap:16px;font-weight:bold}.total strong{font-size:19px;color:#164e9a}.notes{margin-top:20px;border-top:1px solid #dee7f1;padding-top:12px;white-space:pre-wrap;overflow-wrap:anywhere}.footer{margin-top:27px;padding-top:9px;border-top:1px solid #d9e1ec;color:#66758a;font-size:10px;display:flex;justify-content:space-between}@media screen{body{padding:18px;background:white}}@media print{body{padding:0}.no-print{display:none!important}}
 </style></head><body><header><div class="brand"><div class="mark">IT</div><div><strong>${e(business)}</strong><small>GESTÃO AUTOMOTIVA · INFOTECH.IO</small></div></div><div class="number"><strong>${e(o.id)}</strong><small>Emitido em ${human(o.createdAt||iso())}</small></div></header><h1>Proposta de serviços</h1><p class="subtitle">Orçamento para cuidados e estética automotiva</p><div class="details"><div class="detail"><h2>Cliente</h2><div><b>${e(c?.name||'Cliente')}</b></div>${c?.phone?`<div>${e(c.phone)}</div>`:''}</div><div class="detail"><h2>Veículo</h2><div><b>${e(v.model)}</b> · ${e(o.plate)}</div>${v.color?`<div>Cor: ${e(v.color)}</div>`:''}${o.scheduledDate?`<div>Previsão: ${human(o.scheduledDate)} ${e(o.scheduledTime||'')}</div>`:''}</div></div><table><thead><tr><th class="n">#</th><th>Descrição do serviço</th><th class="right">Valor</th></tr></thead><tbody>${items}</tbody></table><div class="summary"><div class="total"><span>Valor total</span><strong>${money(total(o))}</strong></div></div>${o.notes?`<div class="notes"><b>Observações</b><br>${e(o.notes)}</div>`:''}<div class="footer"><span>${e(business)}</span><span>Proposta ${e(o.id)}</span></div></body></html>`}
 window.infotechQuoteMarkup=quoteMarkup;
 document.addEventListener('click',ev=>{const print=ev.target.closest('[data-action="print"]');if(!print)return;ev.preventDefault();ev.stopImmediatePropagation();if(!CLOUD.active)return;const o=db.orders.find(x=>x.id===print.dataset.id||x.id===modal?.id);if(!o)return notice('Orçamento não encontrado.','error');const pop=window.open('','_blank');if(!pop)return notice('Permita a abertura da proposta no navegador.','error');pop.addEventListener('load',()=>{pop.focus();pop.print()},{once:true});pop.document.open();pop.document.write(quoteMarkup(o));pop.document.close();},true);
 CLOUD.refreshUI();
})();;
/* Marca final: força o ícone vetorial integrado ao aplicativo. */
(() => {
 'use strict';
 const path='mark.svg';
 function apply(){document.querySelectorAll('.brand-mark img,.auth-title img').forEach(img=>{if(img.getAttribute('src')!==path){img.src=path;img.alt='InfoTech.io'}})}
 const observer=new MutationObserver(apply);
 observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
 apply();
})();;
/* InfoTech.io: menu da equipe, formulários e tabelas sem corte em telas pequenas. */
(() => {
 'use strict';
 const allowed=new Set(['dashboard','orders','budgets']);
 const employee=()=>CLOUD.active&&CLOUD.workspace&&CLOUD.roleByWorkspace?.[CLOUD.workspace.id]==='editor';
 const style=document.createElement('style');
 style.textContent=`
 *,*::before,*::after{box-sizing:border-box}
 html,body,.app-shell{width:100%;max-width:100%;margin:0}
 .main-content{width:0;flex:1 1 0;min-width:0}
 .page-content,#app,.topbar,.topbar-start,.topbar-actions,.page-heading,.heading-actions,
 .metric-grid,.dashboard-grid,.finance-grid,.cards-grid,.order-cards,.agenda-grid,.report-cards,
 .panel,.hero,.hero-copy,.metric,.order-card,.mini-row,.mini-info,.panel-title,.form-grid,
 .field,.detail-grid,.detail-cell,.toolbar,.table-scroll,.modal,.modal-head,.modal-body,
 .modal-footer,.right-actions,.auth-panel,.it-services{min-width:0;max-width:100%}
 .page-content,.mini-info,.order-card,.panel,.detail-cell{overflow-wrap:anywhere}
 .field input,.field select,.field textarea,.search input,.it-service-row input,
 .it-service-row select{min-width:0;max-width:100%}
 .table-scroll{width:100%;max-width:100%;overflow-x:auto}
 .modal-backdrop{overflow:hidden}
 .modal,.modal.wide{display:flex;flex-direction:column;min-height:0;overflow:hidden;
   max-height:min(92dvh,900px);max-width:calc(100vw - 24px)}
 .modal-head,.modal-footer{flex:0 0 auto;min-width:0}
 .modal-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain}
 .modal-footer{position:relative;z-index:2}
 .it-employee-home .metric-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
 @media(max-width:1100px){
   .metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
   .dashboard-grid,.finance-grid{grid-template-columns:minmax(0,1fr)}
   .cards-grid,.order-cards,.agenda-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
   .topbar,.topbar-start,.topbar-actions{gap:8px}
 }
 @media(max-width:760px){
   .app-shell{display:block}.main-content{width:100%}
   .sidebar{position:fixed;width:min(265px,85vw);max-width:85vw}
   .topbar{height:auto;min-height:60px;width:100%;padding:10px 12px!important;gap:8px}
   .topbar-start{flex:1 1 auto}.topbar-actions{flex:0 0 auto;gap:5px}
   .topbar-date,.top-new{display:none!important}
   .breadcrumbs{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
   .page-content{width:100%;padding:16px 12px calc(85px + env(safe-area-inset-bottom))!important}
   .page-heading{flex-direction:column;align-items:stretch!important;gap:12px}
   .page-heading>div,.heading-actions{width:100%;max-width:100%}
   .heading-actions{justify-content:stretch}.heading-actions .btn{flex:1 1 auto;min-width:0}
   .metric-grid,.it-employee-home .metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
   .cards-grid,.order-cards,.agenda-grid,.report-cards{grid-template-columns:minmax(0,1fr)}
   .modal-backdrop{inset:0;padding:8px 8px calc(8px + env(safe-area-inset-bottom));
     align-items:center;justify-content:center;overflow:hidden}
   .modal,.modal.wide{width:100%!important;max-width:100%!important;
     max-height:calc(100dvh - 16px - env(safe-area-inset-bottom));border-radius:13px}
   .modal-head,.modal-body{padding:14px!important}
   .modal-footer{padding:12px!important;display:flex;flex-direction:column;align-items:stretch;gap:8px}
   .modal-footer>.muted{display:none}
   .modal-footer .right-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;gap:8px}
   .modal-footer .right-actions .btn{width:100%;min-width:0;white-space:normal;text-align:center}
   .form-grid{grid-template-columns:minmax(0,1fr)!important;gap:12px}
   .field.full,.form-grid>.full{grid-column:1/-1}
   .form-section,.order-total,.panel-title,.split-top,.detail-service,.mini-row,
   .order-card-head,.order-card-foot{flex-wrap:wrap}
   .detail-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
   .table-scroll{overflow:visible}
   .table-scroll table,.table-scroll tbody,.table-scroll tr,.table-scroll td{
     display:block;width:100%;min-width:0;max-width:100%}
   .table-scroll thead{display:none}
   .table-scroll tr{background:var(--panel,#fff);border:1px solid var(--border,#304661);
     border-radius:10px;margin-bottom:10px;padding:5px 9px}
   .table-scroll td{display:grid;grid-template-columns:minmax(70px,36%) minmax(0,1fr);
     align-items:start;gap:8px;border-bottom:1px solid var(--border,#304661);
     padding:10px 3px;overflow-wrap:anywhere;text-align:left!important;white-space:normal!important}
   .table-scroll td:last-child{border-bottom:0}
   .table-scroll td::before{content:attr(data-it-label);font-size:10px;font-weight:800;
     text-transform:uppercase;color:var(--muted,#93a3b5);overflow-wrap:anywhere}
   .table-scroll td>*{min-width:0;max-width:100%}
   .bar-row{grid-template-columns:minmax(52px,20%) minmax(0,1fr) minmax(64px,27%)}
   .service-line{grid-template-columns:20px minmax(0,1fr) minmax(70px,90px);padding:8px;gap:6px}
   .service-line input[type=number]{min-width:0;width:100%}
   .mobile-nav{width:100%;grid-template-columns:repeat(5,minmax(0,1fr))}
   .mobile-link{min-width:0;overflow-wrap:anywhere}
   .auth-panel{width:100%;max-width:calc(100vw - 20px)}
 }
 @media(max-width:400px){
   .metric-grid,.it-employee-home .metric-grid,.detail-grid{grid-template-columns:minmax(0,1fr)}
   .topbar-actions .account-btn{padding:7px 9px!important;min-height:36px;font-size:11px}
   .modal-footer .right-actions{grid-template-columns:minmax(0,1fr)}
   .modal-footer .right-actions .btn{min-height:42px}
   .it-service-row{grid-template-columns:minmax(0,1fr)!important}
 }`;
 document.head.appendChild(style);
 function labels(root){
   root?.querySelectorAll('.table-scroll table').forEach(table=>{
     const headings=[...table.querySelectorAll('thead th')].map(x=>x.textContent.trim());
     table.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>{
       if(td.tagName==='TD'&&!td.dataset.itLabel)td.dataset.itLabel=headings[i]||'Informação';
     }));
   });
 }
 const beforeNav=renderNav;
 renderNav=function(...args){
   if(!employee())return beforeNav(...args);
   if(!allowed.has(page))page='dashboard';
   const nav=NAV.filter(x=>allowed.has(x.id));
   document.getElementById('sidebarNav').innerHTML=nav.map(n=>`<button class="nav-item ${page===n.id?'active':''}" data-action="go" data-page="${n.id}">${icon(n.icon)}<span>${e(n.name)}</span></button>`).join('');
   document.getElementById('mobileNav').innerHTML=nav.map(n=>`<button class="mobile-link ${page===n.id?'active':''}" data-action="go" data-page="${n.id}">${icon(n.icon)}<span>${e(n.name)}</span></button>`).join('');
   document.getElementById('breadcrumb').textContent=nav.find(n=>n.id===page)?.name||'Visão Geral';
   document.getElementById('topDate').textContent=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'});
 };
 const beforeDashboard=dashboardView;
 dashboardView=function(...args){
   if(!employee())return beforeDashboard(...args);
   const today=db.orders.filter(o=>!['orcamento','cancelado'].includes(o.status)&&o.scheduledDate===iso());
   const working=db.orders.filter(o=>o.status==='em_andamento');
   const quotes=db.orders.filter(o=>o.status==='orcamento');
   return `<div class="it-employee-home">${pageHead('EQUIPE','Visão Geral','Atendimentos e orçamentos do estabelecimento.')}
    <div class="metric-grid">${metricCard('Atendimentos hoje',today.length,'Programação do dia','car','blue')}
    ${metricCard('Em execução',working.length,'Serviços em andamento','clock','orange')}
    ${metricCard('Orçamentos',quotes.length,'Propostas cadastradas','clipboard','blue')}</div>
    <section class="panel"><div class="panel-title"><h3>Atendimentos de hoje</h3><button class="link-button" data-action="go" data-page="orders">Ver atendimentos →</button></div>${orderTable(today)}</section></div>`;
 };
 const beforeRender=render;
 render=function(...args){if(employee()&&!allowed.has(page))page='dashboard';const output=beforeRender(...args);labels(document.getElementById('app'));return output;};
 const beforeOpen=openModal;
 openModal=function(which,id){
   if(employee()&&!['orderForm','orderDetail'].includes(which)){
     notice('Acesso restrito à Visão Geral, Atendimentos e Orçamento.','error');return;
   }
   return beforeOpen(which,id);
 };
 const beforeModal=renderModal;
 renderModal=function(...args){
   const output=beforeModal(...args),root=document.getElementById('modalRoot');
   labels(root);
   if(root.querySelector('#billForm')&&!employee()){
     const footer=root.querySelector('.modal-footer');
     if(footer){
       let button=footer.querySelector('button[form="billForm"][type="submit"]');
       if(!button){button=document.createElement('button');button.type='submit';button.setAttribute('form','billForm');button.className='btn btn-primary';(footer.querySelector('.right-actions')||footer).append(button);}
       button.hidden=false;button.disabled=false;button.textContent='Salvar conta';
     }
   }
   return output;
 };
 document.addEventListener('click',ev=>{
   if(!employee())return;
   const btn=ev.target.closest('[data-action]');if(!btn)return;
   const blocked=(btn.dataset.action==='go'&&!allowed.has(btn.dataset.page||'dashboard'))||
     ['new-client','new-bill','new-expense','pay-bill','payment','export','export-report','download-report'].includes(btn.dataset.action);
   if(blocked){ev.preventDefault();ev.stopImmediatePropagation();notice('Esta função está disponível somente para o proprietário.','error');}
 },true);
 document.addEventListener('submit',ev=>{
   if(employee()&&['clientForm','expenseForm','billForm','paymentForm','it-catalog-form'].includes(ev.target.id)){
     ev.preventDefault();ev.stopImmediatePropagation();notice('Esta função está disponível somente para o proprietário.','error');
   }
 },true);
 CLOUD.refreshUI();render();
})();;
/* InfoTech.io | Fecha o menu lateral móvel ao tocar fora, sem acionar o conteúdo atrás. */
(() => {
  'use strict';
  const mobile = () => window.matchMedia('(max-width: 760px)').matches;
  const sidebar = () => document.querySelector('.sidebar');

  function isOpen() {
    if (!mobile()) return false;
    const menu = sidebar();
    if (!menu) return false;
    const rect = menu.getBoundingClientRect();
    const css = window.getComputedStyle(menu);
    // A barra fechada é deslocada para fora da tela. Use a posição real
    // em vez de adivinhar qual classe o código principal alterna.
    return rect.width > 0 && rect.height > 0 &&
      rect.left >= -12 && rect.right > Math.min(72, window.innerWidth * 0.25) &&
      css.display !== 'none' && css.visibility !== 'hidden' &&
      Number(css.opacity) !== 0;
  }

  function closeMenu() {
    if (!isOpen()) return false;
    // Usa o próprio controle do aplicativo para manter classe, animação
    // e estado de acessibilidade sincronizados.
    const toggle = document.querySelector('[data-action="toggle-menu"]');
    if (!toggle) return false;
    toggle.click();
    return true;
  }

  document.addEventListener('click', (event) => {
    if (!isOpen()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (sidebar()?.contains(target) || target.closest('[data-action="toggle-menu"]')) return;
    // Um toque na área externa apenas fecha o menu: não dispara botões
    // ou links que ficaram atrás dele.
    event.preventDefault();
    event.stopImmediatePropagation();
    closeMenu();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return;
    event.preventDefault();
    if (closeMenu()) document.querySelector('[data-action="toggle-menu"]')?.focus();
  });
})();
;
/* InfoTech.io — identidade visual por empresa, sincronizada no workspace. */
(() => {
 'use strict';
 const owner=()=>CLOUD.active&&CLOUD.roleByWorkspace?.[CLOUD.workspace?.id]==='owner';
 const logoValid=value=>typeof value==='string'&&value.length<=120000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
 const currentLogo=()=>CLOUD.active&&logoValid(db.companyLogo)?db.companyLogo:'';
 const companyName=()=>CLOUD.active?String(CLOUD.workspace?.name||'Minha empresa'):'';
 const initials=name=>String(name).trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase('pt-BR')||'IT';
 const mark=(container,logo,name)=>{
  container.replaceChildren();
  if(logoValid(logo)){
   const img=document.createElement('img');img.src=logo;img.alt='Logo de '+name;
   img.addEventListener('error',()=>{container.textContent=initials(name)},{once:true});
   container.append(img);
  }else container.textContent=initials(name);
 };
 const style=document.createElement('style');
 style.textContent=`
 .topbar .it-company-identity,#app .it-company-identity{display:flex;align-items:center;gap:11px;min-width:0;flex:1}
 .topbar .it-company-logo,#app .it-company-logo,.it-logo-preview{flex-shrink:0;display:grid;place-items:center;overflow:hidden;width:43px;height:43px;border:1px solid #4e7aa9;border-radius:11px;background:#0a192c;color:#eaf5ff;font-size:16px;font-weight:800;letter-spacing:.03em}
 .it-company-logo img,.it-logo-preview img,.it-sidebar-logo img{width:100%;height:100%;object-fit:contain;display:block;padding:3px}
 .topbar .it-company-copy,#app .it-company-copy{min-width:0;flex:1}
 .topbar .it-company-eyebrow,#app .it-company-eyebrow{display:block;font-size:10px;font-weight:700;letter-spacing:.09em;color:#a6c8eb;margin-bottom:3px}
 .topbar .it-company-name,#app .it-company-name{font-size:clamp(16px,2.1vw,25px);line-height:1.18;margin:0;color:#f6faff!important;-webkit-text-fill-color:#f6faff!important;background:none!important;opacity:1!important;filter:none!important;font-weight:800;letter-spacing:-.025em;overflow-wrap:anywhere;white-space:normal}
 body.it-company-connected .topbar .breadcrumbs,body.it-company-connected .topbar #topDate,body.it-company-connected .topbar #cloudButton,body.it-company-connected .topbar .top-new{display:none!important}
 #app .it-dashboard-tools{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin:0 0 18px;padding:15px 18px;border:1px solid #315575;border-radius:13px;background:#102137}
 #app .it-dashboard-date{font-size:14px;font-weight:650;color:#d7e7f9;white-space:normal;text-align:right}
 #app .it-dashboard-actions{margin-left:auto;justify-content:flex-end}
 body.it-company-dashboard .topbar .it-company-identity{display:none!important}
 @media(min-width:761px){body.it-company-dashboard .topbar{display:none!important}}
 @media(max-width:760px){#app .it-dashboard-actions .it-dashboard-date{flex:0 0 auto;font-size:12px;text-align:left}#app .it-dashboard-actions .btn{flex:0 1 auto}#app .it-dashboard-actions{justify-content:flex-start;margin-left:0}#app .it-company-name{font-size:clamp(15px,4.3vw,20px)}}
 #app .it-dashboard-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
 #app .it-dashboard-actions .top-new,#app .it-dashboard-actions #cloudButton{display:inline-flex!important}
 body.it-company-connected .topbar #cloudButton.it-on-other-page,body.it-company-connected .topbar .top-new.it-on-other-page{display:inline-flex!important}
 #sidebarCompany{color:#f2f7ff!important;-webkit-text-fill-color:#f2f7ff!important;opacity:1!important;overflow-wrap:anywhere}
 .sidebar-user .it-sidebar-logo{overflow:hidden;border-radius:10px;flex-shrink:0;color:#eaf5ff;font-weight:800;display:grid;place-items:center}
 .it-sidebar-logo img{padding:2px}
 .it-brand-dialog{background:#102137;color:#eaf5ff;border:1px solid #345878;border-radius:18px;width:min(450px,calc(100% - 24px));max-height:calc(100dvh - 30px);overflow:auto;padding:22px;box-shadow:0 20px 70px #0009}
 .it-brand-dialog::backdrop{background:#020914d9}.it-brand-dialog h2{font-size:22px;margin:0 0 14px}
 .it-brand-dialog p{line-height:1.5;color:#c0d1e3;font-size:13px}.it-brand-dialog label{display:block;font-size:13px;font-weight:700;margin:14px 0 6px}
 .it-brand-dialog input[type=file]{display:block;width:100%;min-width:0;padding:10px;background:#091626;border:1px solid #345878;border-radius:9px;color:#eaf5ff}
 .it-brand-dialog .it-logo-preview{width:100px;height:100px;margin:12px auto}.it-brand-dialog .it-dialog-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
 .it-brand-dialog .it-dialog-feedback{min-height:18px;overflow-wrap:anywhere}.it-brand-dialog button:disabled{opacity:.5;cursor:not-allowed}
 @media(max-width:760px){.topbar .it-company-logo{width:36px;height:36px;font-size:14px}.topbar .it-company-name{font-size:clamp(15px,4.3vw,20px)}.topbar .it-company-identity{gap:8px}#app .it-dashboard-tools{padding:12px;gap:10px}#app .it-dashboard-actions{width:100%}#app .it-dashboard-actions .btn{flex:1;justify-content:center;white-space:normal}body.it-company-connected .topbar .top-new.it-on-other-page{display:none!important}}

 #app .it-dashboard-fusion{min-width:0;margin:0 0 18px;border:1px solid #315575;border-radius:18px;background:radial-gradient(ellipse at 95% 0%,#214b783b,transparent 62%),linear-gradient(135deg,#142c49,#0c1c31 78%);box-shadow:0 10px 30px #02091435;overflow:hidden}
 #app .it-dashboard-fusion>.it-dashboard-tools{margin:0;padding:18px 24px;border:0;border-bottom:1px solid #547a9e38;border-radius:0;background:transparent;box-shadow:none;gap:16px}
 #app .it-dashboard-fusion>.hero{margin:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;padding:22px 24px 26px;min-width:0}
 #app .it-dashboard-fusion>.hero::before,#app .it-dashboard-fusion>.hero::after{display:none}
 #app .it-dashboard-fusion .it-company-logo{width:48px;height:48px;border-color:#597b9f;background:#0a192c}
 #app .it-dashboard-fusion .it-dashboard-date{color:#c0d5eb;font-size:13px}
 @media(max-width:760px){#app .it-dashboard-fusion{border-radius:14px}#app .it-dashboard-fusion>.it-dashboard-tools{padding:14px;gap:12px}#app .it-dashboard-fusion>.hero{padding:17px 14px 20px}#app .it-dashboard-fusion .it-company-logo{width:40px;height:40px}#app .it-dashboard-fusion .it-dashboard-actions{gap:7px}#app .it-dashboard-fusion .it-dashboard-actions .it-dashboard-date{flex:0 0 auto}#app .it-dashboard-fusion .it-dashboard-actions .btn{flex:1 1 auto;min-width:0}}

 `;
 document.head.append(style);
 function decorate(){
  const app=document.getElementById('app');
  const avatar=document.querySelector('.sidebar-user .avatar');
  if(avatar){avatar.classList.add('it-sidebar-logo');mark(avatar,currentLogo(),companyName()||'InfoTech');}
  const start=document.querySelector('.topbar-start');
  const topbar=document.querySelector('.topbar');
  const active=!!CLOUD.active;
  const dashboard=active&&page==='dashboard';
  document.body.classList.toggle('it-company-connected',active);
  document.body.classList.toggle('it-company-dashboard',dashboard);
  const topAccount=topbar?.querySelector('#cloudButton'),topNew=topbar?.querySelector('.top-new');
  topAccount?.classList.toggle('it-on-other-page',active&&!dashboard);
  topNew?.classList.toggle('it-on-other-page',active&&!dashboard);
  let identity=start?.querySelector('.it-company-identity');
  if(!active){identity?.remove();return;}
  if(start&&!identity){
   identity=document.createElement('div');identity.className='it-company-identity';
   const logo=document.createElement('div');logo.className='it-company-logo';
   const copy=document.createElement('div');copy.className='it-company-copy';
   const label=document.createElement('span');label.className='it-company-eyebrow';
   const name=document.createElement('strong');name.className='it-company-name';
   copy.append(label,name);identity.append(logo,copy);start.append(identity);
  }
  if(identity){
   mark(identity.querySelector('.it-company-logo'),currentLogo(),companyName());
   identity.querySelector('.it-company-name').textContent=companyName();
   identity.querySelector('.it-company-eyebrow').textContent=(document.getElementById('breadcrumb')?.textContent||'Visão geral').toLocaleUpperCase('pt-BR');
  }
  if(!dashboard||!app)return;
  const previous=app.querySelector('.page-heading');if(!previous)return;
  const tools=document.createElement('section');tools.className='it-dashboard-tools';tools.setAttribute('aria-label','Ações da visão geral');
  const date=document.createElement('span');date.className='it-dashboard-date';date.textContent=document.getElementById('topDate')?.textContent||new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
  const actions=document.createElement('div');actions.className='it-dashboard-actions';
  const logout=document.createElement('button');logout.type='button';logout.className='btn btn-outline';logout.dataset.cloudAction='logout';logout.textContent='Sair';
  actions.append(date,logout);
  if(topNew){const newOrder=topNew.cloneNode(true);newOrder.removeAttribute('id');actions.append(newOrder);}
  const dashboardIdentity=identity?.cloneNode(true);
  if(dashboardIdentity){mark(dashboardIdentity.querySelector('.it-company-logo'),currentLogo(),companyName());tools.append(dashboardIdentity);}
  tools.append(actions);
  const hero=app.querySelector('.hero');
  if(hero&&!previous.contains(hero)&&!hero.contains(previous)){
   const fusion=document.createElement('section');fusion.className='it-dashboard-fusion';fusion.setAttribute('aria-label','Visão geral da empresa');
   previous.replaceWith(fusion);fusion.append(tools,hero);
  }else previous.replaceWith(tools);
 }
 const previousRender=render;
 render=function(...args){const result=previousRender(...args);decorate();return result;};
 async function prepareLogo(file){
  if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Escolha uma imagem PNG, JPG ou WebP de até 10 MB.');
  const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Não foi possível ler a imagem.'));reader.readAsDataURL(file);});
  {
   const img=new Image();img.src=dataUrl;await img.decode();
   if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>25000000)throw Error('A imagem é muito grande.');
   for(const size of [320,256,192,128]){
    const ratio=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    const context=canvas.getContext('2d');if(!context)throw Error('Não foi possível preparar a imagem.');
    context.drawImage(img,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/webp',.85);
    if(logoValid(data))return data;
   }
   throw Error('Não foi possível reduzir a imagem. Tente outra logo.');
  }
 }
 function editLogo(){
  if(!owner()||CLOUD.blocked||CLOUD.pendingCount>0||document.querySelector('.it-brand-dialog'))return;
  const workspace=CLOUD.workspace.id;const name=companyName();let draft=currentLogo(),busy=false,selection=0;
  const dialog=document.createElement('dialog');dialog.className='it-brand-dialog';dialog.setAttribute('aria-labelledby','it-company-logo-title');
  dialog.innerHTML='<h2 id="it-company-logo-title">Logo da empresa</h2><p>Envie sua própria logo. Ela ficará visível para a equipe neste estabelecimento.</p><div class="it-logo-preview"></div><label for="it-company-logo-file">Selecionar imagem</label><input id="it-company-logo-file" type="file" accept="image/png,image/jpeg,image/webp"><p class="it-dialog-feedback" role="status"></p><div class="it-dialog-actions"><button type="button" class="btn btn-primary" data-brand-save>Salvar logo</button><button type="button" class="btn btn-outline" data-brand-remove>Remover logo</button><button type="button" class="btn btn-outline" data-brand-cancel>Cancelar</button></div>';
  const preview=dialog.querySelector('.it-logo-preview'),input=dialog.querySelector('input'),feedback=dialog.querySelector('.it-dialog-feedback'),saveButton=dialog.querySelector('[data-brand-save]'),remove=dialog.querySelector('[data-brand-remove]'),cancel=dialog.querySelector('[data-brand-cancel]');
  const update=()=>{mark(preview,draft,name);saveButton.disabled=busy||draft===currentLogo();remove.disabled=busy||!draft;input.disabled=busy;};
  input.addEventListener('change',async()=>{const file=input.files?.[0];if(!file)return;const request=++selection;busy=true;feedback.textContent='Preparando imagem…';update();try{const data=await prepareLogo(file);if(request===selection&&dialog.isConnected){draft=data;feedback.textContent='Prévia pronta. Salve para aplicar.';}}catch(error){if(dialog.isConnected)feedback.textContent=error.message||'Não foi possível abrir a imagem.';}finally{if(request===selection&&dialog.isConnected){busy=false;update();}}});
  remove.addEventListener('click',()=>{if(busy)return;draft='';input.value='';feedback.textContent='As iniciais da empresa voltarão a aparecer.';update();});
  cancel.addEventListener('click',()=>{if(!busy)dialog.close();});
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  saveButton.addEventListener('click',async()=>{
   if(busy||!owner()||CLOUD.workspace?.id!==workspace||CLOUD.blocked||CLOUD.pendingCount>0){feedback.textContent='Não foi possível salvar agora.';return;}
   busy=true;update();cancel.disabled=true;feedback.textContent='Salvando…';
   const old=db.companyLogo;db.companyLogo=draft;
   try{
    if(!save())throw Error('Não foi possível iniciar a sincronização.');
    await CLOUD.pending;
    if(CLOUD.blocked||!owner()||CLOUD.workspace?.id!==workspace)throw Error('A logo não foi confirmada pelo servidor. Confira a sincronização.');
    dialog.close();render();notice('Logo da empresa atualizada.');
   }catch(error){
    if(CLOUD.workspace?.id===workspace){if(old===undefined)delete db.companyLogo;else db.companyLogo=old;}
    feedback.textContent=error.message;
   }finally{if(dialog.isConnected){busy=false;cancel.disabled=false;update();}}
  });
  dialog.addEventListener('close',()=>{selection++;dialog.remove();},{once:true});
  document.body.append(dialog);update();dialog.showModal();
 }
 document.addEventListener('click',event=>{if(!event.target.closest('[data-company-brand="edit"]'))return;event.preventDefault();editLogo();});
 decorate();
})();;
/* InfoTech.io — relatório visual baseado nos lançamentos reais do período. */
(() => {
 'use strict';
 const style=document.createElement('style');
 style.textContent=`
 .it-report-chart{margin:0 0 20px;padding:22px;border:1px solid #315575;border-radius:16px;background:linear-gradient(145deg,#142942,#0d1c2e);box-shadow:0 8px 24px #0002;min-width:0}
 .it-report-chart h3{margin:0;font-size:18px;color:#f3f8ff}.it-chart-intro{color:#b9cce1;font-size:12px;margin:6px 0 0}
 .it-chart-header{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap}
 .it-chart-legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:#d7e6f6}.it-chart-legend span{display:flex;align-items:center;gap:6px}.it-chart-dot{width:10px;height:10px;border-radius:3px;background:#58adff}.it-chart-dot.expense{background:#f9a96c}
 .it-chart-scroll{overflow-x:auto;max-width:100%;padding-top:12px}.it-chart-svg{display:block;width:100%;min-width:330px;height:auto;max-height:320px}
 .it-chart-empty{padding:30px 12px;text-align:center;color:#b9cce1;font-size:13px;border:1px dashed #35516e;border-radius:10px;margin-top:18px}
 .it-report-chart details{margin-top:10px;color:#b9cce1;font-size:12px}.it-report-chart summary{cursor:pointer;font-weight:600;padding:5px 0}.it-chart-values{width:100%;border-collapse:collapse;margin-top:7px}.it-chart-values td,.it-chart-values th{padding:8px 6px;text-align:right;border-bottom:1px solid #29435e;color:#d8e8f7;font-size:12px}.it-chart-values th:first-child,.it-chart-values td:first-child{text-align:left}
 @media(max-width:600px){.it-report-chart{padding:14px}.it-chart-header{gap:8px}.it-chart-legend{gap:9px}.it-chart-svg{min-width:300px}.it-chart-values td,.it-chart-values th{font-size:11px;padding:7px 4px}}
 `;document.head.append(style);
 function dailySeries(from,to,transactions){
  const rows=[];const day=new Date(from+'T12:00:00');
  for(let i=0;i<7;i++){
   const date=iso(day);if(date>to)break;
   let income=0,expense=0;
   for(const tx of transactions||[]){if(tx.date!==date)continue;const value=Number(tx.amount);if(!Number.isFinite(value)||value<0)continue;if(tx.type==='entrada')income+=value;else if(tx.type==='saida')expense+=value;}
   rows.push({date,income,expense});day.setDate(day.getDate()+1);
  }
  return rows;
 }
 function chartMarkup(rows){
  const legend='<div class="it-chart-legend"><span><i class="it-chart-dot"></i> Recebimentos</span><span><i class="it-chart-dot expense"></i> Despesas</span></div>';
  const header='<div class="it-chart-header"><div><h3>Movimentação financeira</h3><p class="it-chart-intro">Recebimentos e despesas por dia, no período selecionado.</p></div>'+legend+'</div>';
  const maximum=Math.max(0,...rows.flatMap(r=>[r.income,r.expense]));
  const emptyNote=maximum===0?'<div class="it-chart-empty">Nenhuma movimentação financeira registrada neste período.</div>':'';
  const magnitude=maximum>0?Math.pow(10,Math.floor(Math.log10(maximum))):1;
  const ceiling=maximum>0?Math.ceil(maximum/magnitude)*magnitude:1;
  const left=108,right=730,top=18,bottom=210,plotHeight=bottom-top,group=(right-left)/rows.length;
  const barWidth=Math.min(46,group*.27),gap=Math.min(9,group*.06);
  const y=value=>bottom-value/ceiling*plotHeight;
  const formatTick=value=>new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1}).format(value);
  let grid='';for(let i=0;i<=4;i++){const val=ceiling*i/4,yy=y(val);grid+='<line x1="'+left+'" y1="'+yy+'" x2="'+right+'" y2="'+yy+'" stroke="#2c4662" stroke-width="1"/><text x="'+(left-9)+'" y="'+(yy+4)+'" text-anchor="end" fill="#b9cce1" font-size="11">R$ '+e(formatTick(val))+'</text>';}
  let bars='';for(let i=0;i<rows.length;i++){const r=rows[i],center=left+group*(i+.5);for(const [value,color,x,label] of [[r.income,'#58adff',center-barWidth-gap/2,'Recebimentos'],[r.expense,'#f9a96c',center+gap/2,'Despesas']]){const height=bottom-y(value);if(height>0)bars+='<rect x="'+x+'" y="'+y(value)+'" width="'+barWidth+'" height="'+height+'" rx="'+Math.min(4,height/2)+'" fill="'+color+'"><title>'+e(human(r.date)+' — '+label+': '+money(value))+'</title></rect>';}
   bars+='<text x="'+center+'" y="232" text-anchor="middle" fill="#d7e6f6" font-size="12">'+e(human(r.date,{day:'2-digit',month:'2-digit'}))+'</text>';
  }
  const table='<details><summary>Ver valores por dia</summary><table class="it-chart-values"><thead><tr><th>Data</th><th>Recebimentos</th><th>Despesas</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+e(human(r.date,{day:'2-digit',month:'2-digit'}))+'</td><td>'+e(money(r.income))+'</td><td>'+e(money(r.expense))+'</td></tr>').join('')+'</tbody></table></details>';
  return '<section class="it-report-chart" aria-label="Gráfico financeiro">'+header+'<div class="it-chart-scroll"><svg class="it-chart-svg" viewBox="0 0 750 248" role="img" aria-label="Gráfico de barras de recebimentos e despesas por dia">'+grid+bars+'</svg></div>'+emptyNote+table+'</section>';
 }
 const oldReports=reportsView;
 reportsView=function(...args){
  const result=oldReports(...args);
  if(!CLOUD.active||CLOUD.roleByWorkspace?.[CLOUD.workspace?.id]!=='owner')return result;
  const range=dateSpan(period);
  const chart=chartMarkup(dailySeries(range.from,range.to,db.transactions));
  const anchor='<div class="finance-grid">';
  return result.includes(anchor)?result.replace(anchor,()=>chart+anchor):result+chart;
 };
})();
;
// Ajustes só da demonstração.
window.confirm=()=>true;
whatsApp=o=>notice('No sistema real, aqui abre o WhatsApp com a mensagem pronta para '+clientName(o)+'.');
document.getElementById('demoReset').onclick=async()=>{window.demoReset();await CLOUD.selectWorkspace('demo');notice('Demonstração reiniciada.')};
window.addEventListener('click',ev=>{const b=ev.target.closest?.('[data-action="print"]');if(!b)return;ev.preventDefault();ev.stopImmediatePropagation();
 const o=db.orders.find(x=>x.id===b.dataset.id||x.id===modal?.id);if(!o)return;
 const d=document.createElement('dialog');d.className='demo-quote';const c=document.createElement('button');c.textContent='Fechar orçamento';c.onclick=()=>d.close();const f=document.createElement('iframe');f.title='Orçamento '+o.id;f.srcdoc=window.infotechQuoteMarkup(o);d.append(c,f);d.onclose=()=>d.remove();document.body.append(d);d.showModal()},true);
