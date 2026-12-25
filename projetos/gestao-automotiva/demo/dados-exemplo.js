// Dados fictícios e banco em memória: nenhuma chamada sai desta página.
(()=>{
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
window.demoData=()=>{
 const cat=[['Lavagem completa',70],['Lavagem técnica',120],['Aspiração interna',40],['Limpeza do painel',50],['Lavagem do motor',90],['Aplicação de cera',110],['Higienização interna',320],['Polimento técnico',650],['Vitrificação',1400]].map(([name,price])=>({name,price,active:true}));
 const cl=[['Marina Lopes','Honda Fit','Prata'],['Carlos Prado','Jeep Compass','Preto'],['Renata Dias','VW Polo','Branco'],['Felipe Souza','Toyota Corolla','Cinza'],['Aline Castro','Fiat Pulse','Vermelho'],['João Pedro Reis','Chevrolet S10','Branco'],['Bruna Martins','Hyundai HB20','Azul'],['Sérgio Nunes','Ford Ranger','Preto']]
  .map(([name,model,color],i)=>({id:'c'+i,name,phone:`(00) 90000-000${i+1}`,vehicles:[{plate:`DEM0A0${i+1}`,model,color}]}));
 const orders=[],transactions=[];let n=1001;
 const add=(c,st,d,t,sv,paid)=>{const budget=st==='orcamento',id=(budget?'ORC-':'OS-')+n++,done=['pronto','entregue'].includes(st),services=sv.map((s,i)=>({name:cat[s].name,price:cat[s].price,done:done||(st==='em_andamento'&&i===0)}));
  orders.push({id,clientId:cl[c].id,plate:cl[c].vehicles[0].plate,status:st,scheduledDate:day(d),scheduledTime:t,createdAt:day(Math.min(d,0)-1),finishedAt:done?day(d):null,services,notes:'',paymentMethod:paid?'Pix':'',paid:!!paid,paidAt:paid?day(d):null,history:[{at:new Date().toISOString(),note:budget?'Orçamento criado':'Atendimento cadastrado'}]});
  if(paid)transactions.push({id:'t'+id,type:'entrada',amount:services.reduce((a,s)=>a+s.price,0),description:'Recebimento '+id,category:'Serviço',date:day(d),orderId:id})};
 add(0,'entregue',0,'08:00',[0,5],1);add(1,'pronto',0,'09:30',[6],0);add(2,'em_andamento',0,'10:30',[1,4],0);add(3,'em_andamento',0,'13:00',[7,5],0);add(4,'agendado',0,'15:00',[0,2],0);
 add(5,'agendado',1,'09:00',[8],0);add(6,'agendado',2,'14:00',[6,3],0);add(7,'orcamento',3,'10:00',[7,8],0);add(2,'orcamento',4,'11:00',[6],0);
 [[5,-1,[1,5]],[6,-1,[0]],[7,-2,[7]],[0,-3,[6]],[3,-4,[0,2]],[4,-5,[1]],[1,-6,[8]]].forEach(([c,d,s],i)=>add(c,'entregue',d,`${9+i}:00`.padStart(5,'0'),s,1));
 [['Shampoo e ceras',85,'Produtos',0],['Panos de microfibra',60,'Produtos',-2],['Conta de água',210,'Despesas fixas',-4]].forEach(([description,amount,category,d],i)=>transactions.push({id:'s'+i,type:'saida',amount,description,category,date:day(d)}));
 const bills=[['Aluguel',1800,'Despesas fixas',5],['Energia elétrica',340,'Despesas fixas',2]].map(([description,amount,category,d],i)=>({id:'b'+i,description,amount,category,due:day(d),paid:false}));
 return{version:1,clients:cl,orders,transactions,bills,nextId:n,servicesCatalog:cat}};
let state=window.demoData(),rev=1;const ok=data=>Promise.resolve({data,error:null}),W={id:'demo',name:'Estética Modelo',created_at:day(0),status:'active'};
window.demoReset=()=>{state=window.demoData();rev=1};
const from=t=>{const run=()=>ok(t==='detailnow_state'?{data:JSON.parse(JSON.stringify(state)),revision:rev}:t==='detailnow_memberships'?[{workspace_id:'demo',role:'owner'}]:[W]);const q={select:()=>q,order:()=>q,eq:()=>q,single:run,then:(a,b)=>run().then(a,b)};return q};
const user={id:'demo',email:'demonstração'};
window.supabase={createClient:()=>({from,rpc:(n,a)=>{if(n==='detailnow_save_state'){state=a.p_data;return ok(++rev)}return ok(false)},auth:{onAuthStateChange(){},getSession:()=>ok({session:{user}}),getUser:()=>ok({user}),signOut:()=>ok(null)}})};
})();
