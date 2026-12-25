
'use strict';
(function(){
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const year=$('[data-year]');if(year)year.textContent=String(Math.max(2027,new Date().getFullYear()));
/* Menu: a sombra enche por onde o ponteiro entra, desliza entre os itens, seca por onde ele sai e continua acesa ao trocar de página */
const bar=$('.nav-links');
if(bar){
 const items=[...bar.children],glow=document.createElement('i');glow.className='nav-glow';bar.prepend(glow);
 let at=null,start=null,on=false,mouse=false,kept=false;
 const point=(a,e)=>{if(!e||e.clientX===undefined)return;const r=a.getBoundingClientRect(),c=(v,m)=>Math.max(0,Math.min(m,v))+'px';glow.style.setProperty('--gx',c(e.clientX-r.left,r.width));glow.style.setProperty('--gy',c(e.clientY-r.top,r.height))};
 const show=(a,e,now)=>{
  if(a===at)return;
  const slide=!!a&&!a.matches('.nav-wa');
  if(slide){
   const wet=on||parseFloat(getComputedStyle(glow).getPropertyValue('--r'))>1;
   if(!on)point(a,e);
   if(!wet||now)glow.style.transition=now?'none':'--r .7s cubic-bezier(.35,.1,.3,1)';
   glow.style.width=a.offsetWidth+'px';glow.style.transform='translateX('+a.offsetLeft+'px)';
   glow.style.setProperty('--r',Math.ceil(Math.hypot(a.offsetWidth,a.offsetHeight))+'px');
   if(!wet||now){glow.offsetWidth;if(now)requestAnimationFrame(()=>{glow.style.transition=''});else glow.style.transition=''}
  }else if(on){point(at,e);glow.style.setProperty('--r','0px')}
  on=slide;bar.classList.toggle('live',on);items.forEach(i=>i.classList.toggle('lit',i===a));at=a;
 };
 const under=e=>items.find(i=>{const r=i.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top-30&&e.clientY<=r.bottom+30})||null;
 bar.addEventListener('pointermove',e=>{mouse=e.pointerType==='mouse';if(mouse||start){const a=under(e);if(a||start)show(a,e)}});
 bar.addEventListener('pointerleave',e=>{if(!start)show(null,e)});
 bar.addEventListener('pointerdown',e=>{mouse=e.pointerType==='mouse';if(mouse)return;start=under(e);show(start,e)});
 bar.addEventListener('pointerup',e=>{if(!start)return;const end=under(e),first=start;start=null;if(end&&end!==first)end.click();setTimeout(show,180,null,e)});
 bar.addEventListener('pointercancel',()=>{start=null;show(null)});
 bar.addEventListener('focusin',e=>{const a=e.target.closest('a');if(a&&a.matches(':focus-visible'))show(a)});
 bar.addEventListener('focusout',()=>{if(!bar.matches(':hover')&&!kept)show(null)});
 bar.addEventListener('click',e=>{const i=items.indexOf(e.target.closest('a'));if(mouse&&i>=0&&!items[i].target)try{sessionStorage.setItem('menu',i)}catch{}});
 try{const i=sessionStorage.getItem('menu');sessionStorage.removeItem('menu');if(i!==null&&items[i]){kept=true;show(items[i],null,true)}}catch{}
 if(kept)addEventListener('pointermove',e=>{kept=false;if(!bar.contains(e.target))show(null,e)},{once:true,capture:true});
 addEventListener('pageshow',e=>{if(e.persisted)show(null)});
}
const cards=$$('[data-card]'),search=$('#search-project'),results=$('#results'),empty=$('#empty-search');
if(cards.length){let category='Todos';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
function render(){let count=0;cards.forEach(card=>{const match=(category==='Todos'||card.dataset.category===category)&&(!search||norm(card.dataset.search).includes(norm(search.value.trim())));card.hidden=!match;if(match)count++});if(results)results.textContent=count===1?'1 projeto encontrado':count+' projetos encontrados';if(empty)empty.hidden=count>0;$$('[data-filter]').forEach(b=>{let active=b.dataset.filter===category;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))})}
$$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{category=b.dataset.filter;render()}));if(search)search.addEventListener('input',render);
const reset=$('#reset-filters');if(reset)reset.addEventListener('click',()=>{category='Todos';search.value='';render();search.focus()});render()}
const model=$('#model-select'),goal=$('#goal-select'),brief=$('#brief-description'),send=$('#send-request'),feedback=$('#brief-feedback'),customer=$('#client-name'),business=$('#business-name');
if(model&&goal&&brief&&send){
 const params=new URLSearchParams(location.search);
 const pre=params.get('modelo');
 if(pre&&Array.from(model.options).some(o=>o.value===pre))model.value=pre;
 const preGoal=params.get('objetivo');
 if(preGoal&&Array.from(goal.options).some(o=>o.value===preGoal))goal.value=preGoal;
 const clean=v=>String(v||'').replace(/\s+/g,' ').trim();
 const safeValue=(v)=>clean(v)||'Não informado';
 const buildMessage=()=>{
   const lines=['Olá, InfoTech.io! Gostaria de solicitar uma proposta para meu projeto.','','*PEDIDO PELO SITE INFOTECH.IO*'];
   if(clean(customer?.value))lines.push('*Nome:* '+clean(customer.value));
   if(clean(business?.value))lines.push('*Negócio/marca:* '+clean(business.value));
   lines.push('*Projeto de referência:* '+(model.value?clean(model.selectedOptions[0]?.textContent):'Ideia própria, sem modelo definido'));
   lines.push('*Tipo de solução:* '+safeValue(goal.selectedOptions[0]?.textContent));
   lines.push('*Detalhes da ideia:* '+(brief.value.trim()||'Gostaria de conversar para definir os detalhes.'));
   lines.push('');
   lines.push('Gostaria de saber as possibilidades, o prazo e receber um orçamento. Obrigado!');
   return lines.join('\n');
 };
 send.addEventListener('click',()=>{
   const url='https://wa.me/5515997696477?text='+encodeURIComponent(buildMessage());
   send.href=url;
   if(feedback)feedback.textContent='O WhatsApp abrirá com seu pedido preenchido. Confira e toque em Enviar para falar com a InfoTech.io.';
 });
}
})();


/* Infotech Solutions V4, mobile switcher */
(()=>{const root=document.querySelector('.offer-stage');if(!root)return;const bs=[...document.querySelectorAll('[data-service-tab]')],ps=[...document.querySelectorAll('[data-service-panel]')];if(!bs.length)return;
const show=id=>{for(const b of bs){const a=b.dataset.serviceTab===id;b.classList.toggle('s4-current',a);b.setAttribute('aria-pressed',String(a))}for(const p of ps)p.classList.toggle('s4-current',p.dataset.servicePanel===id);};
bs.forEach(b=>b.addEventListener('click',()=>show(b.dataset.serviceTab)));show(ps.some(p=>'#'+p.id===location.hash)?location.hash.slice(1):'sites');root.classList.add('s4-ready')})();


/* V11: blocos surgem ao rolar */
(()=>{
document.documentElement.classList.add('js');
/* O preenchimento entra por onde o mouse chegou e sai por onde ele foi embora */
document.querySelectorAll('.button,.nav-wa').forEach(b=>{
 const at=e=>{const r=b.getBoundingClientRect();b.style.setProperty('--px',Math.max(0,Math.min(r.width,e.clientX-r.left))+'px');b.style.setProperty('--py',Math.max(0,Math.min(r.height,e.clientY-r.top))+'px');b.style.setProperty('--fill',Math.ceil(Math.hypot(r.width,r.height)/5)+2)};
 const area=b.closest('.case a')||b;['pointerenter','pointerleave'].forEach(n=>area.addEventListener(n,at))});
if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const items=[...document.querySelectorAll('[data-rise],.work-card,.s4-card,.st5-steps article,.portfolio-help,.end-cta:not(.final),.next-case')].filter(el=>el.getBoundingClientRect().top>innerHeight*.9);
const seen=new IntersectionObserver(list=>{let n=0;list.forEach(({isIntersecting,target})=>{if(!isIntersecting)return;target.style.setProperty('--d',Math.min(n++*.08,.4)+'s');target.classList.add('seen');seen.unobserve(target)})},{rootMargin:'0px 0px -8% 0px'});
items.forEach(el=>{el.classList.add('rise');seen.observe(el)});
})();

/* Fundo do site: os mesmos traços da abertura, atrás de tudo. Áreas brancas, azuis, cartões e fotos ficam por cima e os cobrem */
(()=>{
const still=matchMedia('(prefers-reduced-motion:reduce)').matches,hero=document.querySelector('.hero .field');
const cv=document.createElement('canvas'),ctx=cv.getContext('2d');cv.className='backdrop';cv.setAttribute('aria-hidden','true');document.body.prepend(cv);
const mouse={x:0,y:0,at:-1e9};let w=0,h=0,x=null,y=0,raf=0;
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){mouse.x=e.clientX;mouse.y=e.clientY;mouse.at=performance.now()}},{passive:true});
function draw(t){
  let tx=w*(.5+.38*Math.sin(t/2900)),ty=h*(.5+.32*Math.cos(t/2100));
  if(t-mouse.at<2500){tx=mouse.x;ty=mouse.y}
  if(x===null){x=tx;y=ty}x+=(tx-x)*.07;y+=(ty-y)*.07;
  ctx.clearRect(0,0,w,h);ctx.lineCap='round';ctx.lineWidth=2;
  /* a abertura já tem os próprios traços; aqui começa logo abaixo dela, na mesma malha */
  const box=hero?hero.getBoundingClientRect():null,from=box?box.bottom:0,gap=w<700?34:46,reach=w<700?230:430;
  const base=box?box.top:-scrollY;let py=base+gap/2+Math.ceil((Math.max(0,from)-base-gap/2)/gap)*gap;
  for(;py<h+gap;py+=gap)for(let px=gap/2;px<w;px+=gap){
    const dx=x-px,dy=y-py,d=Math.hypot(dx,dy)||1,near=Math.max(0,1-d/reach),n=near*near,len=2+n*17,ux=dx/d*len/2,uy=dy/d*len/2;
    ctx.strokeStyle=`rgba(70,130,255,${.13+n*.75})`;ctx.beginPath();ctx.moveTo(px-ux,py-uy);ctx.lineTo(px+ux,py+uy);ctx.stroke()}
}
const size=()=>{const d=Math.min(devicePixelRatio||1,1.5);w=cv.clientWidth;h=cv.clientHeight;cv.width=w*d;cv.height=h*d;ctx.setTransform(d,0,0,d,0,0);draw(0)};
new ResizeObserver(size).observe(cv);size();
if(still){addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw(0)})},{passive:true});return}
const loop=t=>{draw(t);requestAnimationFrame(loop)};requestAnimationFrame(loop);
})();
