'use strict';
/* Página inicial: campo de traços, vitrine em movimento e efeitos ligados à rolagem */
(()=>{
const $$=s=>[...document.querySelectorAll(s)],still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp=v=>Math.min(1,Math.max(0,v));

/* Traços que se viram para o mouse; sem mouse, seguem um ponto que passeia sozinho */
const mouse={x:0,y:0,at:-1e9};
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){mouse.x=e.clientX;mouse.y=e.clientY;mouse.at=performance.now()}},{passive:true});
const fields=$$('.field').map(cv=>{
  const f={cv,ctx:cv.getContext('2d'),rgb:cv.dataset.rgb,on:false,x:null,y:0,w:0,h:0};
  const size=()=>{const d=Math.min(devicePixelRatio||1,1.5);f.w=cv.clientWidth;f.h=cv.clientHeight;cv.width=f.w*d;cv.height=f.h*d;f.ctx.setTransform(d,0,0,d,0,0);draw(f,0)};
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(e=>{f.on=e.at(-1).isIntersecting;if(f.on&&f.wake)f.wake()}).observe(cv);
  return f});
function draw(f,t){
  const {ctx,w,h}=f;if(!w)return;
  let tx=w*(.62+.3*Math.sin(t/2900)),ty=h*(.4+.28*Math.cos(t/2100));
  if(t-mouse.at<2500){const r=f.cv.getBoundingClientRect();tx=mouse.x-r.left;ty=mouse.y-r.top}
  if(f.x===null){f.x=tx;f.y=ty}f.x+=(tx-f.x)*.07;f.y+=(ty-f.y)*.07;
  ctx.clearRect(0,0,w,h);ctx.lineCap='round';ctx.lineWidth=2;
  const gap=w<700?34:46,reach=w<700?230:430;
  for(let y=gap/2;y<h;y+=gap)for(let x=gap/2;x<w;x+=gap){
    const dx=f.x-x,dy=f.y-y,d=Math.hypot(dx,dy)||1,near=Math.max(0,1-d/reach),n=near*near,len=2+n*17,ux=dx/d*len/2,uy=dy/d*len/2;
    ctx.strokeStyle=`rgba(${f.rgb},${.13+n*.75})`;ctx.beginPath();ctx.moveTo(x-ux,y-uy);ctx.lineTo(x+ux,y+uy);ctx.stroke()}
}

/* Objetivos: a imagem troca conforme o item apontado */
const paths=$$('.paths a');
paths.forEach(a=>['pointerenter','focus'].forEach(ev=>a.addEventListener(ev,()=>paths.forEach(p=>p.classList.toggle('on',p===a)))));

/* Frase de contato: monta a mensagem do WhatsApp sem guardar nada */
const [who,goal,biz,go]=['ph-name','ph-goal','ph-biz','ph-send'].map(i=>document.getElementById(i));
const write=()=>{const v=e=>e.value.replace(/\s+/g,' ').trim();
  go.href='https://wa.me/5515997696477?text='+encodeURIComponent('Olá, InfoTech! '+(v(who)?'Meu nome é '+v(who)+' e quero ':'Quero ')+goal.value+(v(biz)?' para '+v(biz):'')+'. Pode me explicar como funciona, quanto tempo leva e me passar uma proposta?')};
[who,goal,biz].forEach(e=>e.addEventListener('input',write));write();
if(still)return;

/* Abertura: a palavra, a cor e a imagem trocam juntas */
const hero=document.querySelector('.hero'),swap=hero.querySelector('.swap'),words=[...swap.children],shots=[...hero.querySelectorAll('.hero-show img')],show=hero.querySelector('.hero-show');
let now=0,wait=false;
const fit=()=>{swap.style.width=words[now].offsetWidth+'px'};
fit();document.fonts.ready.then(fit);addEventListener('resize',fit);
let busy=false;
async function next(){
  if(wait||busy||document.hidden||!fields[0].on)return;
  busy=true;const old=now,to=(now+1)%words.length;
  await shots[to].decode().catch(()=>{}); /* só troca com a imagem pronta, para não travar */
  now=to;
  [words,shots].forEach(g=>g.forEach((e,i)=>{e.className=i===to?'on':i===old?'out':''}));
  const rgb=words[to].dataset.rgb;hero.style.setProperty('--tone',rgb);fields[0].rgb=rgb.split(',').map(v=>Math.min(255,+v+60)).join(',');fit();busy=false;
}
setInterval(next,2800);
show.addEventListener('pointerenter',e=>{wait=e.pointerType==='mouse'});show.addEventListener('pointerleave',()=>{wait=false});
hero.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const r=hero.getBoundingClientRect();hero.style.setProperty('--mx',(e.clientX-r.left)/r.width-.5);hero.style.setProperty('--my',(e.clientY-r.top)/r.height-.5)},{passive:true});

/* Vitrine: gira sozinha em velocidade constante e pode ser arrastada como uma roda, com o mouse ou o dedo */
const list=document.querySelector('.reel ul'),count=list.children.length;
[...list.children].forEach(li=>{const c=li.cloneNode(true);c.setAttribute('aria-hidden','true');c.firstElementChild.tabIndex=-1;list.append(c)});
let turn=1;
const lap=()=>{const w=list.children[count].offsetLeft-list.children[0].offsetLeft;list.style.setProperty('--lap',-w+'px');list.style.setProperty('--time',w/42+'s');turn=w/42*1000};
lap();let wide=innerWidth;addEventListener('resize',()=>{if(innerWidth!==wide){wide=innerWidth;lap()}});
list.classList.add('run');
const spin=list.getAnimations()[0];
if(spin){
 const pull=dx=>{spin.currentTime=((spin.currentTime-dx/42*1000)%turn+turn)%turn};
 let id=null,x0=0,last=0,moved=false,trail=[],coast=0;
 const hold=on=>list.classList.toggle('held',on);
 const roll=v=>{let t=performance.now();const step=n=>{const dt=Math.min(.05,(n-t)/1000);t=n;v=-42+(v+42)*Math.exp(-dt/.55);pull(v*dt);if(Math.abs(v+42)>4)coast=requestAnimationFrame(step);else{coast=0;hold(false)}};coast=requestAnimationFrame(step)};
 list.addEventListener('dragstart',e=>e.preventDefault());
 list.addEventListener('pointerenter',()=>{if(id===null&&!coast)list.classList.remove('free')});
 list.addEventListener('pointerdown',e=>{if(e.button||id!==null)return;cancelAnimationFrame(coast);coast=0;id=e.pointerId;x0=last=e.clientX;moved=false;trail=[[e.timeStamp,last]];hold(true)});
 list.addEventListener('pointermove',e=>{
  if(e.pointerId!==id)return;
  if(!moved){if(Math.abs(e.clientX-x0)<6)return;moved=true;last=e.clientX;list.setPointerCapture(id);list.classList.add('drag')}
  pull(e.clientX-last);last=e.clientX;trail.push([e.timeStamp,last]);trail=trail.filter(p=>e.timeStamp-p[0]<90)});
 const drop=e=>{
  if(e.pointerId!==id)return;id=null;list.classList.remove('drag');
  if(!moved){hold(false);return}
  list.classList.add('free');const a=trail[0],dt=e.timeStamp-a[0];
  roll(dt>0&&trail.length>1&&e.timeStamp-trail.at(-1)[0]<90?Math.max(-3200,Math.min(3200,(last-a[1])/dt*1000)):0)};
 addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
 list.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false}},true);
}

const rows=$$('.gains li'),cases=$$('.case');
function onScroll(){
  const vh=innerHeight;
  /* primeiro lê todas as medidas, depois escreve, para a rolagem não travar */
  const a=rows.map(r=>r.getBoundingClientRect()),b=cases.map(c=>c.getBoundingClientRect());
  rows.forEach((r,i)=>r.style.setProperty('--p',clamp((vh*.85-a[i].top)/(a[i].height+vh*.15))));
  cases.forEach((c,i)=>{if(b[i+1])c.firstElementChild.style.setProperty('--s',1-.05*clamp((b[i].bottom-b[i+1].top)/b[i].height))});
  queued=false;
}
let queued=false;const queue=()=>{if(!queued){queued=true;requestAnimationFrame(onScroll)}};
addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);queue();

/* só anima enquanto um dos fundos está na tela */
let running=false;
function loop(t){const live=fields.filter(f=>f.on);live.forEach(f=>draw(f,t));running=live.length>0;if(running)requestAnimationFrame(loop)}
fields.forEach(f=>f.wake=()=>{if(!running){running=true;requestAnimationFrame(loop)}});fields.forEach(f=>f.on&&f.wake());
})();
