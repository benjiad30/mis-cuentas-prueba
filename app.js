const KEY='mis-cuentas-v1',KEY_DIRTY='mis-cuentas-dirty',KEY_PREV='mis-cuentas-prev',KEY_RV='mis-cuentas-rv';
const DEF={
  nomina:{bruto:0,pagas:14,prorr:false,contrato:'indefinido',retManual:''},
  cobee:{meses:12,dias:20,restaurante:0,transporte:0,seguro:0,personas:1,guarderia:0,formacion:0},
  ded:{planOverride:'',planEmpresa:0,donativos:0,gymOverride:'',alquiler:0,vet:0,nac:0,alqEleg:false,discap:false,despobl:false},
  presu:{ref:'ordinario',
    extras:[{n:'Otros ingresos',v:0}],
    fijos:[{n:'Alquiler o hipoteca',v:0},{n:'Luz y agua',v:0},{n:'Internet y móvil',v:0},{n:'Seguros',v:0}],
    variables:[{n:'Supermercado',v:0},{n:'Transporte y gasolina',v:0},{n:'Comer fuera y ocio',v:0},{n:'Ropa y cuidado personal',v:0},{n:'Suscripciones',v:0}],
    ahorro:[]},
  inv:[
    {nombre:'Mi banco',p:[{n:'Cuenta corriente',m:0,a:0,s:0,r:0,t:'fijo',modo:'saldo'}]}
  ],
  years:10,
  bienes:[],deudas:[],
  /* empieza de cero: no se aplican los ajustes de los datos de otra persona */
  mig2:true,mig5:true,mig6:true,mig7:true,mig8:true,mig9:true,mig10:true,mig14:true,mig15:true,mig16:true,mig17:true,mig18:true,
  nom2026:true,sheet1:'2026-11-25',usaCobee:false,modo:'completo',
  P:JSON.parse(JSON.stringify(P2026))
};
const clone=o=>JSON.parse(JSON.stringify(o));
let S;
try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){S=null}
/* Momento de los datos con los que arranca este dispositivo: los cambios automáticos al abrir no cuentan como «más nuevos» que la nube */
const LOAD_T=(S&&S._t)||0,LOAD_DIRTY=+(localStorage.getItem('mis-cuentas-dirty')||0);
if(!S||!S.nomina){S=clone(DEF);S._fresh=true}
for(const k in DEF){if(S[k]===undefined)S[k]=clone(DEF[k])}
for(const k in P2026){if(S.P[k]===undefined)S.P[k]=clone(P2026[k])}
function migrate(){S.inv.forEach(pl=>pl.p.forEach(x=>{if(x.a===undefined||x.a===null)x.a=parseFloat(x.s)||0}));if(!Array.isArray(S.hist))S.hist=[];if(S.lastReg===undefined)S.lastReg='';if(!S.esc)S.esc=JSON.parse(JSON.stringify(ESC0));S.inv.forEach(pl=>pl.p.forEach(x=>{if(!x.t)x.t=guessTipo(pl,x)}));if(!S.cobeePrevDic)S.cobeePrevDic={};if(!S.ded.fix)S.ded.fix={};if(!S.mig9){if((S.anio||String(new Date().getFullYear()))==='2026')S.ded.fix.don=60;S.mig9=true}if(!S.mig10){if((S.anio||String(new Date().getFullYear()))==='2026')S.ded.fix.plan=150;S.mig10=true}migrateFlujos();migrateRegla();migrateYears();(S.bienes||[]).forEach(b=>{if(!Array.isArray(b.tits)){const pc=b.parte===undefined||b.parte===''?100:num(b.parte);b.tits=[{pct:pc,der:b.tipo==='inm'&&b.derecho?b.derecho:'pleno',usufTipo:b.usufTipo||'vit',nacUsuf:b.nacUsuf||'',anosRest:b.anosRest||''}];delete b.parte;delete b.derecho}});
  if(!S.hac)S.hac=JSON.parse(JSON.stringify(HAC0));if(!S.dedExtra)S.dedExtra=[];(S.bienes||[]).forEach(b=>{if(!b.tipo)b.tipo=(b.metodo==='hacienda'||/coche|moto|veh/i.test(b.n))?'veh':'otro';if(b.metodo==='anual')b.metodo='deval'});if(!S.bienes)S.bienes=[{id:uid(),n:'Coche',precio:0,compra:'',mat:'',metodo:'hacienda',pct:15}];if(!S.deudas){const c=(S.presu.fijos||[]).find(x=>/coche|pr[eé]stamo/i.test(x.n));S.deudas=[{id:uid(),n:'Préstamo del coche',pend:0,fecha:hoy(),cuota:c?num(c.v):209,tin:0}]}
  if(!S.mig8){S.inv.forEach(pl=>pl.p.forEach(x=>{if(/cartera ahorro/i.test(x.n)&&x.t==='rv')x.t='mon'}));S.mig8=true}
  if(!S.mig7){DLISTS.forEach(k=>(S.presu[k]||[]).forEach(x=>{if(x.d===undefined&&(x.gym||/gimnas|crossfit|\bbox\b/i.test(x.n)))x.d='gym'}));S.mig7=true}
  if(!S.mig6){const rv=S.inv.find(pl=>/revolut/i.test(pl.nombre));if(rv&&!rv.p.some(x=>/conjunta/i.test(x.n)))rv.p.push({id:uid(),n:'Cuenta remunerada conjunta',m:0,a:0,s:0,r:2,t:'fijo',modo:'saldo',pct:50});S.mig6=true}
  if(!S.mig5){const rv=S.inv.find(pl=>/revolut/i.test(pl.nombre));if(rv)rv.p.forEach(x=>{if(/monetario/i.test(x.n))x.modo='saldo'});if(!S.presu.anuales)S.presu.anuales=[];S.mig5=true}if(!S.mig2){if(!S.inv.some(pl=>/revolut/i.test(pl.nombre)))S.inv.push({nombre:'Revolut',p:[{n:'Fondo monetario',m:0,a:0,s:0,r:2}]});S.mig2=true}}

let _lastJ='';
// ---------- SINCRONIZACIÓN ENTRE DISPOSITIVOS ----------
const SY={db:null,base:null,ok:false,busy:false,again:false,timer:null,pending:null,remoteT:0};
const CH=60000;
function syncSt(t,cls){const el=document.getElementById('syncSt');if(el){el.textContent=t;el.className='sync '+(cls||'')}}
function schedPush(){if(!SY.ok||!SY.first)return;if(S._fresh&&!S._synced)return;clearTimeout(SY.timer);syncSt('Guardando…','');SY.timer=setTimeout(pushNow,1200)}
async function pushNow(){if(!SY.ok||!SY.first)return;if(SY.busy){SY.again=true;return}SY.busy=true;
  try{const t0=S._t||Date.now(),t=Math.max(t0,(SY.remoteT||0)+1);S._t=t;const j=JSON.stringify(S),n=Math.ceil(j.length/CH);
    for(let i=0;i<n;i++)await SY.db.doc(SY.base+'/sync-c'+i).set({t,i,d:j.slice(i*CH,(i+1)*CH)});
    await SY.db.doc(SY.base+'/sync').set({t,n,v:1});SY.remoteT=t;S._synced=1;S._fresh=false;try{localStorage.setItem(KEY,JSON.stringify(S));localStorage.setItem(KEY_RV,String(t));if(+(localStorage.getItem(KEY_DIRTY)||0)<=t0)localStorage.removeItem(KEY_DIRTY)}catch(e){}syncSt('Sincronizado','ok')}
  catch(e){syncSt(e&&e.code==='quota_exceeded'?'Sin espacio para sincronizar':'Sin conexión: guardado en este dispositivo','warn')}
  SY.busy=false;if(SY.again){SY.again=false;pushNow()}}
function typing(){const a=document.activeElement;return a&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)}
async function pullNow(meta){if(typing()){SY.pending=meta;return}SY.pending=null;
  try{let j='';for(let i=0;i<meta.n;i++){const d=await SY.db.doc(SY.base+'/sync-c'+i).get();const b=d.exists&&d.data();if(!b||b.t!==meta.t)return;j+=b.d}
    const o=JSON.parse(j);if(!o||!o.nomina)return;let kept=false;const dirty=SY.initPull?LOAD_DIRTY:localStorage.getItem(KEY_DIRTY);SY.initPull=false;try{if(dirty&&!S._fresh&&S.nomina&&syncCmp(S)!==syncCmp(o)){localStorage.setItem(KEY_PREV,JSON.stringify({t:Date.now(),d:S}));kept=true}localStorage.removeItem(KEY_DIRTY)}catch(e){}S=o;S._t=meta.t;S._synced=1;delete S._fresh;migrateAll();persist();SY.remoteT=meta.t;try{localStorage.setItem(KEY_RV,String(meta.t))}catch(e){}
    if(window.renderLists)renderLists();render();syncSt('Sincronizado','ok');if(kept){try{renderBkPrev()}catch(e){}toast('Había cambios en este dispositivo que no se habían subido. He guardado una copia: Tus datos → Recuperar lo de este dispositivo',9000)}}catch(e){syncSt('No se pudo descargar: reintentando','warn')}}
document.addEventListener('focusout',()=>setTimeout(()=>{if(SY.pending&&!typing())pullNow(SY.pending)},300));
async function startSync(){let db=null,us=null;try{if(!(window.claude&&claude.use)){syncSt('Solo en este dispositivo','warn');return}[db,us]=await Promise.all([claude.use('db'),claude.use('user')])}catch(e){}
  const id=us&&await us.id().catch(()=>null);if(!db||!id){syncSt('Solo en este dispositivo','warn');return}
  SY.db=db;SY.base='data/users/'+id;SY.ok=true;setTimeout(()=>{try{renderBk()}catch(e){}},2500);syncSt('Conectando…','');
  const to=setTimeout(()=>syncSt('Sin conexión: guardado en este dispositivo','warn'),10000);
  db.doc(SY.base+'/sync').onSnapshot(snap=>{if(snap.metadata&&snap.metadata.fromCache)return;clearTimeout(to);
    if(!snap.exists){SY.first=true;S._fresh=false;pushNow();return}
    const m=snap.data();if(!m||!m.t)return;syncMeta(m)},
    e=>{clearTimeout(to);syncSt('Sin conexión: guardado en este dispositivo','warn')})}
/* Decide sin fiarse de los relojes: ¿ha cambiado la nube desde la última vez que este dispositivo sincronizó? ¿hay cambios aquí sin subir? */
function syncMeta(m){const first=!SY.first;SY.first=true;
  let rv=SY.remoteT,dirty=!!localStorage.getItem(KEY_DIRTY);
  if(first){const st=+(localStorage.getItem(KEY_RV)||0);dirty=!!LOAD_DIRTY;rv=st||(LOAD_DIRTY?0:LOAD_T);
    if(!st&&LOAD_DIRTY){if(m.t>LOAD_DIRTY){SY.initPull=true;return pullNow(m)}return pushNow()}
    if(S._fresh&&!S._synced){SY.initPull=true;return pullNow(m)}
    if(m.t!==rv){SY.initPull=true;return pullNow(m)}
    SY.remoteT=m.t;S._synced=1;if(localStorage.getItem(KEY_DIRTY))return pushNow();syncSt('Sincronizado','ok');return}
  if(m.t===rv){if(dirty)schedPush();else syncSt('Sincronizado','ok');return}
  if(SY.busy)return;pullNow(m)}
async function syncCheck(){if(!SY.ok||!SY.first||document.hidden)return;try{const d=await SY.db.doc(SY.base+'/sync').get();if(d.exists){const m=d.data();if(m&&m.t)syncMeta(m)}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncCheck()});addEventListener('focus',syncCheck);setInterval(syncCheck,60000);
function syncCmp(x){const c=Object.assign({},x);delete c._t;delete c._synced;delete c._fresh;return JSON.stringify(c)}
function stateJ(){const t=S._t,sy=S._synced;S._t=0;S._synced=0;const j=JSON.stringify(S);S._t=t;S._synced=sy;return j}
function persist(){try{if(S.ejer&&S.anio)S.ejer[S.anio]=pickYear();_lastJ=stateJ();localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
let _why=null;
function fmtNums(root){(root||document).querySelectorAll('input[data-num]').forEach(i=>{if(i===document.activeElement)return;const v=i.value;if(/^-?\d+\.\d+$/.test(v))i.value=v.replace('.',',')})}
addEventListener('DOMContentLoaded',()=>{let t;new MutationObserver(()=>{clearTimeout(t);t=setTimeout(()=>fmtNums(),30)}).observe(document.body,{childList:true,subtree:true});fmtNums()});
document.addEventListener('focusout',e=>{const i=e.target;if(i&&i.matches&&i.matches('input[data-num]'))setTimeout(()=>fmtNums(i.parentNode||document),0)});
function kLabel(k){if(!k)return 'Apunte';if(k==='nom')return 'Nómina';const [t,r]=[k.slice(0,k.indexOf(':')),k.slice(k.indexOf(':')+1)];
  if(t==='r'){const P=S.presu||{};for(const g of ['variables','fijos','subs','anuales','extras','ahorro']){const it=(P[g]||[]).find(x=>x.id===r);if(it)return it.n}if(/^deu_/.test(r)){const d=(S.deudas||[]).find(x=>'deu_'+x.id===r);if(d)return 'Cuota · '+d.n}if(/^ap_/.test(r)){return 'Aportación · '+pName(r.slice(3))}return 'Gasto'}
  if(t==='x'||t==='i'){const n=r||'';return (n.charAt(0).toUpperCase()+n.slice(1))||(t==='x'?'Imprevisto':'Ingreso')}return k}
function balSnap(){const o={};(S.inv||[]).forEach(pl=>pl.p.forEach(x=>{o[x.id]=Math.round(num(x.s)*100)/100}));return o}
function balJournal(why){try{const now=balSnap();if(!S._balSnap){S._balSnap=now;return}S.movLog=S.movLog||[];const ts=Date.now();
  Object.keys(now).forEach(id=>{const a=S._balSnap[id],b=now[id];if(a===undefined){return}const d=Math.round((b-a)*100)/100;if(Math.abs(d)<0.005)return;
    const w=why||'Otro cambio',last=S.movLog[0];
    if(last&&last.pid===id&&last.why===w&&w==='Cambio manual del saldo'&&ts-last.ts<180000){last.d=Math.round((last.d+d)*100)/100;last.s=b;last.ts=ts;if(Math.abs(last.d)<0.005)S.movLog.shift();return}
    S.movLog.unshift({id:uid(),ts,f:hoy(),pid:id,d,s:b,why:w})});
  if(S.movLog.length>1500)S.movLog.length=1500;S._balSnap=now;clearTimeout(window._mvT);window._mvT=setTimeout(()=>{try{const f=document.activeElement;if(!(f&&f.closest&&f.closest('.mvf')))renderMov()}catch(_){}},400)}catch(e){}}
function save(){try{balJournal(_why);_why=null;if(S.ejer&&S.anio)S.ejer[S.anio]=pickYear();const j=stateJ();if(j===_lastJ)return;_lastJ=j;S._t=Date.now();localStorage.setItem(KEY,JSON.stringify(S));localStorage.setItem(KEY_DIRTY,String(S._t));schedPush()}catch(e){}}

const eur=(v,d=0)=>(isFinite(v)?v:0).toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:'always'})+' €';
const eur2=v=>eur(v,2);
const pct=v=>(isFinite(v)?v:0).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
const num=v=>{if(typeof v==='string'&&v.indexOf(',')<0&&/^\s*-?\d{1,3}(\.\d{3})+\s*$/.test(v))v=v.replace(/[\s.]/g,'');if(typeof v==='string'&&v.indexOf(',')>=0)v=v.replace(/\s/g,'').replace(/\./g,'').replace(',','.');const n=parseFloat(v);return isFinite(n)?n:0};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function marginal(base,tr){let prev=0;for(const [lim,t] of tr){const top=lim==null?Infinity:lim;if(base<top)return t;prev=top}return tr[tr.length-1][1]}
function red20(r){if(r<=14852)return 7302;if(r<=17673.52)return 7302-1.75*(r-14852);if(r<=19747.5)return 2364.34-1.14*(r-17673.52);return 0}

function planAnual(){
  const fp=S.ded&&S.ded.fix&&S.ded.fix.plan;if(fp!==undefined&&fp!==''&&fp!==null)return num(fp);
  let t=0;S.inv.forEach(pl=>pl.p.forEach(x=>{if(x.plan)t+=mon(x)*12}));return t;
}
function gymAnual(){return dedCalc().gym}

function cobeeCalc(){
  const P=S.P,c=S.cobee,m=num(c.meses);
  const it=[
    {n:'Ticket restaurante',a:cobeeAnual('restaurante'),lim:P.restDia*num(c.dias)*m},
    {n:'Transporte público',a:cobeeAnual('transporte'),lim:P.transp},
    {n:'Seguro médico',a:cobeeAnual('seguro'),lim:P.seguro*Math.max(1,num(c.personas))},
    {n:'Guardería',a:cobeeAnual('guarderia'),lim:Infinity},
    {n:'Formación',a:cobeeAnual('formacion'),lim:Infinity}];
  let total=0,exento=0;it.forEach(x=>{x.ex=Math.min(x.a,x.lim);total+=x.a;exento+=x.ex});
  return {it,total,exento,sujeto:total-exento};
}

let _ahOv=null;
function irpf(G,exento,ssAnual,planAp,planEmp){
  const P=S.P,d=S.ded;
  const integros=Math.max(0,G-exento);
  const previo=Math.max(0,integros-ssAnual);
  const otros=Math.min(P.otrosGastos,previo);
  const r20=Math.min(red20(previo),previo-otros);
  const rnt=Math.max(0,previo-otros-r20);
  const limMon=Math.min(planAp,P.planInd)+Math.min(planEmp,P.planEmp);
  const redPlan=Math.min(limMon,0.30*rnt);
  const bl=Math.max(0,rnt-redPlan);
  const EA=effEscA();
  const ciE=escala(bl,P.escE),ciA=escala(bl,EA);
  const cmE=escala(Math.min(P.minE,bl),P.escE),cmA=escala(Math.min(P.minA,bl),EA);
  const cuotaE=Math.max(0,ciE-cmE),cuotaA=Math.max(0,ciA-cmA);
  // autonómicas
  const gym=gymAnual();
  const dGym=Math.min(0.15*gym,100);
  const DC=dedCalc();
  const bAh=_ahOv!==null?_ahOv:ahCalc().base,bIng=rnt+bAh;
  const dAlq=(d.alqEleg||d.discap)&&bIng<=25000?Math.min(0.15*DC.alq,d.discap?1500:1200):0;
  const dVet=bIng<=80000?Math.min(0.30*DC.vet,100):0;
  const dNac=0;
  const dedAraw=dGym+dAlq+dVet+dNac;
  const dedA=Math.min(dedAraw,cuotaA);
  // donativos
  const don=DC.don;
  const dDon=Math.min(0.8*Math.min(don,250)+(d.donRec?0.45:0.4)*Math.max(0,don-250),0.10*bl);
  // SMI
  let dSmi=0;
  if(integros<P.dedSmiLim){dSmi=integros<=P.smi?P.dedSmi:Math.max(0,P.dedSmi-0.2*(integros-P.smi))}
  const dOtra=Math.min(DC.otra,Math.max(0,cuotaE+cuotaA-dedA-dDon));
  const antesSmi=Math.max(0,cuotaE+cuotaA-dedA-dDon-dOtra);
  dSmi=Math.min(dSmi,antesSmi);
  const cuota=Math.max(0,antesSmi-dSmi);
  return {integros,previo,otros,r20,rnt,redPlan,bl,ciE,ciA,cmE,cmA,cuotaE,cuotaA,dGym,dAlq,dVet,dNac,dedA,dDon,dSmi,cuota,gym,
    marg:marginal(bl,P.escE)+marginal(bl,EA),DC,dOtra};
}

function calc(){
  const P=S.P,n=S.nomina;
  const G=num(n.bruto);
  const cb=cobeeCalc();
  const segMes=num(n.segEmp),segAn=segMes*12,segEx=Math.min(segAn,P.seguro*Math.max(1,num(n.segPers)||1));
  // SS
  const baseMes=Math.min(Math.max(G/12,P.baseMin),P.baseMax);
  const tipo=P.ssCC+(n.contrato==='temporal'?P.ssDesT:P.ssDesI)+P.ssFP+P.ssMEI;
  let ssMes=G>0?baseMes*tipo/100:0;
  const exc=Math.max(0,G/12-P.baseMax);
  let sol=0;if(exc>0){const b=P.baseMax;const t1=Math.min(exc,0.1*b),t2=Math.min(Math.max(exc-0.1*b,0),0.4*b),t3=Math.max(exc-0.5*b,0);sol=(t1*1.15+t2*1.25+t3*1.46)/100*(4.70/28.30)}
  ssMes+=sol;
  const ssAnual=ssMes*12;
  const planAp=planAnual(),planEmp=num(S.ded.planEmpresa);
  const T=irpf(G,cb.exento+segEx,ssAnual,planAp,planEmp);
  const sinPlan=irpf(G,cb.exento+segEx,ssAnual,0,0);
  const sinCobee=irpf(G,segEx,ssAnual,planAp,planEmp);
  const retEst=T.integros>0?Math.round(T.cuota/T.integros*10000)/100:0;
  const retPct=(n.retManual!==''&&n.retManual!=null)?num(n.retManual):retEst;
  const retAnual=retPct/100*T.integros;
  const pagas=(num(n.pagas)===14&&!n.prorr)?14:12;
  const brutoPaga=G/pagas;
  const cobMes=cb.total/12,exMes=cb.exento/12;
  const ordRet=retPct/100*Math.max(0,brutoPaga-exMes-segEx/12);
  const ord={bruto:brutoPaga,ss:ssMes,ret:ordRet,esp:cobMes,seg:segMes,neto:brutoPaga-ssMes-ordRet-cobMes-segMes};
  const ext=pagas===14?{bruto:brutoPaga,ss:0,ret:retPct/100*brutoPaga,esp:0,seg:0}:null;
  if(ext)ext.neto=ext.bruto-ext.ret;
  const netoAnual=ord.neto*12+(ext?ext.neto*2:0);
  const devol=retAnual-T.cuota;
  return {segMes,segEx,G,cb,ssMes,ssAnual,tipo,sol,T,sinPlan,sinCobee,retEst,retPct,retAnual,pagas,ord,ext,netoAnual,devol,planAp,
    ahorroPlan:sinPlan.cuota-T.cuota,ahorroCobee:sinCobee.cuota-T.cuota,
    netoReal:G-ssAnual-T.cuota-cb.total};
}

function presuCalc(R){
  const ref=S.presu.ref==='promedio'?R.netoAnual/12:R.ord.neto;
  const sum=k=>presuList(k).reduce((a,x)=>a+(k==='variables'?varPlan(x):num(x.v)),0);
  const extras=sum('extras'),fijos=sum('fijos'),vars=sum('variables');let ahorro=sum('ahorro');const anual=(S.presu.anuales||[]).reduce((a,x)=>a+num(x.v),0)/12,subs=(S.presu.subs||[]).reduce((a,x)=>a+subMes(x),0);
  let inv=0,ahP=0;aportRows().forEach(r=>{if(r.ext||r.tras)return;if(r.liq)ahP+=r.plan;else inv+=r.plan});const ahM=ahorro;ahorro+=ahP;
  const ingreso=ref+extras;
  const libre=ingreso-fijos-anual-subs-vars-ahorro-inv;
  return {ref,extras,fijos,anual,subs,vars,ahorro,ahM,ahP,inv,ingreso,libre};
}

// ---------- RENDER ----------
const $=id=>document.getElementById(id);
const tip=$('tip');
function showTip(html,e){tip.innerHTML=html;tip.style.display='block';const x=Math.min(e.clientX+12,window.innerWidth-tip.offsetWidth-8);const y=Math.max(8,e.clientY-tip.offsetHeight-12);tip.style.left=x+'px';tip.style.top=y+'px'}
function hideTip(){tip.style.display='none'}

function rows(arr){return arr.map(r=>{
  if(r==='sep')return '';
  const [l,v,cls]=r;return `<tr class="${cls||''}"><td>${l}</td><td>${v}</td></tr>`}).join('')}

function render(){
  renderTras();renderAutoLog();renderMov();renderCuadre();renderObj();
  if(promoImp()|syncTras()|syncCargos()|syncAportes()){persist();const ae=document.activeElement,q=ae&&ae.dataset&&Object.entries(ae.dataset)[0];renderLists();if(q){const ni=document.querySelector(`[data-${q[0].replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}="${q[1]}"]`);if(ni)ni.focus()}}
  const R=calc(),B=presuCalc(R),T=R.T,GP=gpCalc();
  {const fr=fiscNoRev();$('paramYear').textContent=(fr?S.anio+' (con datos de '+fr+')':S.P.year)+(S.rebajaAnd?' + rebaja andaluza en trámite':'')}
  // KPIs
  const GI=gpCalc(true),LQ=liqTot();
  $('kpis').innerHTML=[
    ['Libre al mes',eur(B.libre),B.libre<0?'Gastas más de lo que entra':'Tras gastos, ahorro e inversión'],
    ['Liquidez y ahorro',eur(LQ.tot),`En tus cuentas y monetarios · ${eur(LQ.int)} de intereses al año`],
    ['Inversiones',`<span class="${cls(GI.g)}">${sg(GI.g,0)}</span>`,`Valen ${eur(GI.v)} de ${eur(GI.a)} aportados (${sp(GI.g,GI.a)})`],
    ['Patrimonio neto',eur(patCalc().neto),'Tienes menos debes (ver Patrimonio)'],
    ['Neto mes ordinario',eur(R.ord.neto),R.ext?`Paga extra: ${eur(R.ext.neto)}`:'12 pagas'],
    [Math.abs(R.devol+ahCalc().res)<1?'Resultado de la renta':R.devol+ahCalc().res>0?'Te devolverán aprox.':'Te tocará pagar aprox.',eur(Math.abs(R.devol+ahCalc().res)),S.nomina.retManual===''?'Pon tu % de retención real en Nómina':`Con retención del ${pct(R.retPct)}`],
    ['Neto anual en dinero',eur(R.netoAnual),S.usaCobee?`Cobee aparte: ${eur(R.cb.total)}`:'Lo que te llega en el año'],
    ['IRPF real del año',eur(T.cuota),`Tipo efectivo ${pct(T.integros?T.cuota/T.integros*100:0)}`]
  ].map(([l,v,n],i)=>`<div class="kpi${i>=6?' adv':''}"><div class="l">${l}</div><div class="v ${i===0&&B.libre<0?'neg':''}">${v}</div><div class="n">${n}</div></div>`).join('');

  // budget chart
  const segs=[['Gastos fijos',B.fijos,'var(--s1)'],['Gastos anuales (÷12)',B.anual,'var(--s5)'],['Suscripciones',B.subs,'var(--s7)'],['Gastos variables',B.vars,'var(--s2)'],['Ahorro',B.ahorro,'var(--s3)'],['Inversión',B.inv,'var(--s4)'],['Libre',Math.max(0,B.libre),'var(--neutral)']];
  const tot=segs.reduce((a,s)=>a+s[1],0)||1;
  if($('budgetLegend'))$('budgetLegend').innerHTML=segs.filter(x=>x[1]>0).map(s=>`<span><i style="background:${s[2]}"></i>${s[0]}: <b>${eur(s[1])}</b> <span style="color:var(--muted)">${pct(B.ingreso?s[1]/B.ingreso*100:0)}</span></span>`).join('');
  if($('budgetNote'))$('budgetNote').textContent=`Ingreso de referencia: ${eur(B.ingreso)}/mes`+(B.libre<0?` · déficit de ${eur(-B.libre)}`:'')+(R.cb.total?` · además, Cobee cubre ${eur(R.cb.total/12)}/mes de gastos`:'');

  $('irpfSummary').innerHTML=rows([
    ['Rendimientos íntegros del trabajo',eur(T.integros)],
    ['Base liquidable',eur(T.bl)],
    ['Tu tipo marginal',pct(T.marg)],
    ['IRPF a pagar (cuota final)',eur(T.cuota),'tot'],
    ['Retenido en nóminas ('+pct(R.retPct)+')',eur(R.retAnual)],
    [Math.abs(R.devol)<1?'Resultado: ni pagar ni devolver':R.devol>0?'Resultado: a devolver':'Resultado: a pagar',`<span class="${R.devol>=0?'pos':'neg'}">${eur(Math.abs(R.devol))}</span>`,'tot'],
    ...(()=>{const A=ahCalc();if(!A.n)return [];const tot=R.devol+A.res;return [['Ventas, intereses y dividendos (base del ahorro)',`<span class="${A.res>=0?'pos':'neg'}">${A.res>=0?'+':'−'}${eur(Math.abs(A.res))}</span>`],[Math.abs(tot)<1?'Resultado total: ni pagar ni devolver':tot>0?'Resultado total: a devolver':'Resultado total: a pagar',`<span class="${tot>=0?'pos':'neg'}">${eur(Math.abs(tot))}</span>`,'tot']]})(),
    ['Ahorro por el plan de pensiones',eur(R.ahorroPlan),'sub'],
    ['Ahorro por Cobee',eur(R.ahorroCobee),'sub'],
    ['Deducciones autonómicas aplicadas',eur(T.dedA),'sub']
  ]);

  // nómina
  const nt=`<tr><th></th><th>Mes ordinario</th>${R.ext?'<th>Paga extra</th>':''}</tr>`+
    [['Bruto','bruto'],['Seguridad Social','ss'],['Retención IRPF','ret'],['Cobee (media mensual)','esp']].concat(num(S.nomina.segEmp)?[['Seguro médico de la empresa (en especie)','seg']]:[]).concat([['Neto en cuenta','neto']]).map(([l,k])=>{
      const neg=k!=='bruto'&&k!=='neto';
      return `<tr class="${k==='neto'?'tot':''}"><td>${l}</td><td>${neg&&R.ord[k]?'−':''}${eur2(R.ord[k])}</td>${R.ext?`<td>${neg&&R.ext[k]?'−':''}${eur2(R.ext[k])}</td>`:''}</tr>`}).join('')+
    `<tr class="sub"><td>Cotización trabajador</td><td>${pct(R.tipo)}</td>${R.ext?'<td></td>':''}</tr>`+
    `<tr class="sub"><td>Retención aplicada${S.nomina.retManual===''?' <span class="badge">estimada</span>':''}</td><td>${pct(R.retPct)}</td>${R.ext?'<td></td>':''}</tr>`;
  $('nominaTable').innerHTML=nt;
  const pn=$('planNote');if(pn)pn.textContent=`Se toma de Inversiones: ${eur(R.planAp)}/año. `+`Reducción aplicada: ${eur(T.redPlan)} (máx. ${eur(S.P.planInd)} o el 30 % de tus rendimientos netos del trabajo). Te ahorra ${eur2(R.ahorroPlan)} de IRPF.`;
  {const D=T.DC,lst=a=>a.length?`<span style="color:var(--muted);font-size:12px"> (${a.map(esc).join(', ')})</span>`:'';
   const row=(l,src,gasto,ded,extra)=>`<tr><td style="white-space:normal">${l}${src}${extra?`<br><span style="color:var(--muted);font-size:12px">${extra}</span>`:''}</td><td>${eur(gasto)}</td><td class="${ded>0?'pos':''}">${eur(ded,2)}</td></tr>`;
   $('dedTable').innerHTML=`<tr><th>Concepto</th><th>Al año</th><th>Ahorro IRPF</th></tr>`+
    row('Plan de pensiones',(S.ded.fix&&S.ded.fix.plan!==undefined&&S.ded.fix.plan!=='')?' <span class="badge">importe fijo</span>':'<span style="color:var(--muted);font-size:12px"> (Inversiones)</span>',R.planAp,R.ahorroPlan,R.planAp?`Reduce tu base ${eur(T.redPlan)} (máx. ${eur(S.P.planInd)} o el 30 % de tus rendimientos del trabajo)`:'Pon la aportación en Inversiones → Plan de pensiones')+
    row('Gimnasio / deporte (Andalucía)',D.fijo.gym?' <span class="badge">importe fijo</span>':lst(D.src.gym),D.gym,T.dGym,'15 %, máx. 100 €'+(D.gym>0&&D.gym<667?` · te faltan ${eur(667-D.gym)}/año para el máximo`:''))+
    row('Donativos (estatal)',D.fijo.don?' <span class="badge">importe fijo</span>':lst(D.src.don),D.don,T.dDon,`80 % de los primeros 250 € y ${S.ded.donRec?'45':'40'} % del resto`)+
    row('Alquiler de vivienda (Andalucía)',D.fijo.alq?' <span class="badge">importe fijo</span>':lst(D.src.alq),D.alq,T.dAlq,D.alq>0&&!(S.ded.alqEleg||S.ded.discap)?'<span class="neg">No se aplica: marca abajo que cumples el requisito</span>':D.alq>0&&T.rnt>25000?'<span class="neg">No se aplica: tu base supera 25.000 €</span>':'15 %, máx. 1.200 €')+
    row('Veterinario (Andalucía)',D.fijo.vet?' <span class="badge">importe fijo</span>':lst(D.src.vet),D.vet,T.dVet,'30 %, máx. 100 €')+
    (D.otra?row('Otras deducciones',lst(D.src.otra),D.otra,T.dOtra,'Importe que se resta directamente del IRPF'):'')+
    `<tr class="tot"><td>Total</td><td></td><td class="pos">${eur(R.ahorroPlan+T.dGym+T.dDon+T.dAlq+T.dVet+(T.dOtra||0),2)}</td></tr>`;}

  $('irpfTable').innerHTML=rows([
    ['Salario bruto',eur2(R.G)],
    ['− Cobee exento',eur2(R.cb.exento)],
    ['= Rendimientos íntegros'+Q('Todo lo que ganas con el trabajo antes de quitar nada: tu sueldo bruto más lo que te dan en especie (por ejemplo, el seguro médico).'),eur2(T.integros),'tot'],
    ['− Seguridad Social',eur2(R.ssAnual)],
    ['− Otros gastos deducibles',eur2(T.otros)],
    ['− Reducción por rendimientos del trabajo',eur2(T.r20)],
    ['= Rendimiento neto / base imponible',eur2(T.rnt),'tot'],
    ['− Plan de pensiones',eur2(T.redPlan)],
    ['= Base liquidable'+Q('Lo que queda de tus ingresos después de restar gastos y reducciones. Sobre esta cifra se aplican los tramos del IRPF.'),eur2(T.bl),'tot'],
    ['Cuota estatal (escala − mínimo '+eur(S.P.minE)+')',eur2(T.cuotaE)],
    ['Cuota Andalucía (escala − mínimo '+eur(S.P.minA)+')',eur2(T.cuotaA)],
    ['− Deducción gimnasio',eur2(T.dGym),'sub'],
    ['− Deducción alquiler',eur2(T.dAlq),'sub'],
    ['− Deducción veterinario',eur2(T.dVet),'sub'],
    ['− Deducción nacimiento/adopción',eur2(T.dNac),'sub'],
    ['− Deducción donativos',eur2(T.dDon),'sub'],
    ['− Otras deducciones',eur2(T.dOtra||0),'sub'],
    ['− Deducción SMI (DA 61.ª)',eur2(T.dSmi),'sub'],
    ['= IRPF a pagar',eur2(T.cuota),'tot'],
    ['Tipo efectivo / marginal',pct(T.integros?T.cuota/T.integros*100:0)+' / '+pct(T.marg)]
  ]);

  // cobee
  $('cobeeTable').innerHTML=`<tr><th>Concepto</th><th>Gasto/año</th><th>Exento</th></tr>`+
    R.cb.it.map(x=>`<tr><td>${x.n}</td><td>${eur(x.a)}</td><td>${eur(x.ex)}${x.a>x.ex?' <span class="neg">⚠</span>':''}</td></tr>`).join('')+
    `<tr class="tot"><td>Total</td><td>${eur(R.cb.total)}</td><td>${eur(R.cb.exento)}</td></tr>`+
    `<tr class="tot"><td>IRPF que te ahorras</td><td></td><td class="pos">${eur2(R.ahorroCobee)}</td></tr>`+
    `<tr class="sub"><td>Al mes</td><td></td><td>${eur2(R.ahorroCobee/12)}</td></tr>`;
  let w='';
  R.cb.it.forEach(x=>{if(x.a>x.ex)w+=`<div class="warn">${x.n}: superas el límite exento en ${eur(x.a-x.ex)}/año. Ese exceso tributa como sueldo normal.</div>`});
  if(R.cb.total>0.3*R.G)w+=`<div class="warn">La retribución en especie no puede pasar del 30 % del salario (${eur(0.3*R.G)}/año).</div>`;
  $('cobeeWarn').innerHTML=w;

  // presupuesto
  $('refNote').textContent=S.presu.ref==='ordinario'?(R.ext?`Mes ordinario: ${eur(R.ord.neto)}. Las dos pagas extra (${eur(R.ext.neto)} cada una) quedan fuera del presupuesto mensual.`:`Nómina: ${eur(R.ord.neto)}/mes.`):`Promedio: ${eur(R.netoAnual/12)}/mes (incluye las pagas extra repartidas).`;
  renderBalance();renderLiq();renderPTop();renderDecl();renderDeclKpi();renderFijosDeu();renderAhorroLk();renderCat();renderRcm();renderCobeeNow();renderCobMini();renderMode();renderTips(R);if(V92)try{renderHero();renderGastoBars();renderBuscar();renderRepCard()}catch(err){console.error(err)}
  renderProj();
  document.querySelectorAll('[data-hac]').forEach(el=>{if(el===document.activeElement)return;const k=el.dataset.hac;el.value=k==='veh'?hacT().join(', '):k==='fuente'?(S.hac.fuente||''):(S.hac.amort[k.split('.')[1]]??'')});
  {const ns=$('normYear');if(ns){const ys=normasAnios(),cur=ns.value||(ys.includes(String(S.anio))?String(S.anio):ys[ys.length-1]);ns.innerHTML=ys.map(y=>`<option value="${y}"${y===cur?' selected':''}>${y}${(S.normas||{})[y]?' · tuyas':' · de la app'}</option>`).join('');const N=normasDe(ns.value),ni=$('normInfo');if(ni)ni.innerHTML=N?`${esc(N.fuente||'')}${N.notas?'<br><b>Notas:</b> '+esc(N.notas):''}`:'';const nd=$('normDel');if(nd)nd.hidden=!(S.normas||{})[ns.value];const nf=$('normFuente');if(nf&&!nf.value){const M=(S.normas||{})[String(S.anio)];nf.value=M&&M.fuente||''}}}
  {const nn=$('normNote'),fr=fiscNoRev();if(nn)nn.innerHTML=fr?`<b>Los datos fiscales de ${S.anio} no están revisados: se usan los de ${fr}.</b> Los tramos del IRPF, los mínimos, las deducciones y la Seguridad Social pueden cambiar; tómalo como una aproximación hasta que se actualicen.`:S.P.year==='2027'?'<b>2027</b>: MEI del trabajador al 0,17 % y nueva deducción del SMI (1.033,58 € hasta 18.004 €, que baja hasta desaparecer en 23.171,89 €; RDL 38/2026). Escalas y mínimos sin cambios aprobados. La base máxima de cotización de 2027 aún no se ha publicado: se usa la de 2026.':'<b>2026</b>: normativa vigente. Para ver cómo te afectarían los cambios ya aprobados para 2027, carga 2027.'}
  const an=$('anualNote');if(an){const A=S.presu.anuales||[],t=A.reduce((a,x)=>a+num(x.v),0),sinMes=A.filter(x=>!num(x.mes)&&num(x.v)).length,cal=A.filter(x=>num(x.mes)&&num(x.v)).sort((a,b)=>num(a.mes)-num(b.mes));
    an.innerHTML=t?`Apartas <b>${eur(t/12,2)}/mes</b> (${eur(t)}/año).`+(cal.length?`<br>Cobros del año: `+cal.map(x=>`${MESES[num(x.mes)-1].toLowerCase()}, ${esc(x.n)} (${eur(num(x.v))})`).join(' · '):'')+(sinMes?`<br><span style="color:var(--s4)">${sinMes===1?'A 1 gasto le falta':'A '+sinMes+' gastos les falta'} el mes de cobro: mientras tanto cuenta${sinMes===1?'':'n'} como 1/12 cada mes.</span>`:'')+'<br>Si guardas ese dinero en una cuenta o hucha hasta pagarlo, márcala en Inversiones como «Solo saldo».':''}
  renderSubs();
  renderGP();
  renderNomBox();
  renderPat();
  renderPatYears();
  renderCobeeLogTable();
  renderControlTotals();
  renderYearSel();
  renderFlujoInfo();
  renderMovInfo();
  renderHist();
  renderEsc();
  renderSheetBox();
  syncInputs();try{renderExtras()}catch(e){console.error(e)}
}

function renderSubs(){const el=$('subsSum');if(!el)return;const L=(S.presu.subs||[]).filter(x=>num(x.v)>0);if(!L.length){el.innerHTML='';return}
  const prox=x=>{const f=subFecha(x);if(!f)return `<span style="color:var(--s4)">Pon ${x.f==='a'?'día y mes':'el día'}</span>`;const t=new Date(hoy()+'T00:00:00Z'),dd=Math.round((f-t)/864e5);return `${f.toLocaleDateString('es-ES',{day:'numeric',month:'short',timeZone:'UTC'})}${x.f==='a'?' '+f.getUTCFullYear():''}<div class="muted">${dd===0?'hoy':dd===1?'mañana':'en '+dd+' días'}</div>`};
  const tm=L.reduce((a,x)=>a+subMes(x),0),nm=L.filter(x=>x.f!=='a').length,na=L.length-nm;
  el.innerHTML=`<div class="kpis k3"><div class="kpi"><div class="l">Suscripciones</div><div class="v">${L.length}</div><div class="n">${nm} mensual${nm===1?'':'es'} · ${na} anual${na===1?'':'es'}</div></div>${(()=>{const n=L.filter(x=>subFecha(x)).sort((a,b)=>subFecha(a)-subFecha(b))[0];if(!n)return '';const f=subFecha(n);return `<div class="kpi"><div class="l">Próximo cargo</div><div class="v">${eur(num(n.v),2)}</div><div class="n">${esc(n.n)} · ${f.toLocaleDateString('es-ES',{day:'numeric',month:'long',timeZone:'UTC'})}</div></div>`})()}<div class="kpi"><div class="l">Te cuestan al año</div><div class="v">${eur(tm*12)}</div><div class="n">Unos ${eur(tm,2)} al mes</div></div></div>
  <table class="subt" style="margin-top:10px"><tr><th>Plataforma</th><th>Al año</th><th>Próximo cobro</th></tr>${L.slice().sort((a,b)=>(subFecha(a)||9e15)-(subFecha(b)||9e15)).map(x=>`<tr><td>${esc(x.n||'Sin nombre')} <span class="muted">· ${eur(num(x.v),2)} ${x.f==='a'?'al año':'al mes'}</span></td><td>${eur(subMes(x)*12)}</td><td>${prox(x)}</td></tr>`).join('')}</table>`}
function renderAhorroLk(){const el=$('list-ahorro-lk');if(!el)return;const L=aportRows().filter(x=>!x.ext&&!x.tras);if(!L.length){el.innerHTML='';return}const grp=(liq,t)=>{const a=L.filter(x=>x.liq===liq);return a.length?`<div class="lkh">${t}</div>`+a.map(x=>`<div class="row rowlk"><span class="lkname">${esc(x.n)} <span class="lk">${x.tx?'traspaso automático':'desde '+(x.liq?'Ahorro':'Inversiones')}${x.dia?' · día '+x.dia:''}</span></span><span class="lkv">${eur2(x.plan)}</span><button class="x lkgo" data-goinv="${x.liq||x.tx?'a':'i'}" aria-label="Editar" title="Se edita en ${x.liq||x.tx?'Ahorro':'Inversiones'}">→</button></div>`).join(''):''};
  el.innerHTML=grp(true,'Ahorro en tus cuentas (liquidez)')+grp(false,'Inversión')+`<p class="note" style="margin-top:4px">Salen solas de lo que pones en <b>Inversiones</b> como aportación de cada producto: lo que va a cuentas, monetarios o renta fija cuenta como ahorro; lo demás, como inversión. Para cambiarlas, hazlo allí. Arriba deja solo el ahorro que no va a ninguna plataforma (por ejemplo, efectivo); si alguna fila de arriba es una de estas, bórrala para no contarla dos veces.</p>`}
function allCats(){const c=new Set();['fijos','variables','anuales'].forEach(k=>(S.presu[k]||[]).forEach(x=>x.cat&&c.add(x.cat.trim())));(S.deudas||[]).forEach(d=>d.cat&&c.add(d.cat.trim()));return [...c].filter(Boolean).sort()}
function renderFijosDeu(){{const dl=document.getElementById('catSug');if(dl)dl.innerHTML=allCats().map(c=>`<option value="${esc(c)}">`).join('')}const el=$('list-fijos-deu');if(!el)return;const L=deudaFijos();
  const dup=L.length&&(S.presu.fijos||[]).some(x=>/pr[eé]stamo|cuota|hipoteca|financiaci/i.test(x.n));
  el.innerHTML=L.map(x=>`<div class="row rowlk"><span class="lkname">${esc(x.n)} <span class="lk">desde Deudas${x.cat?' · '+esc(x.cat):''}${x.dia?' · día '+x.dia:''}</span></span><span class="lkv">${eur2(x.v)}</span><button class="x lkgo" data-gopat="1" aria-label="Editar en Patrimonio" title="Se edita en Patrimonio → Deudas">→</button></div>`).join('')+
  (L.length?`<p class="note" style="margin-top:4px">Las cuotas de tus deudas se suman solas aquí. Para cambiarlas o quitarlas, ve a Patrimonio → Deudas.${dup?' <b>Ojo:</b> si alguna de las filas de arriba es esa misma cuota, bórrala para no contarla dos veces.':''}</p>`:'')}
function srcF(pi,qi,x){if(!num(x.m))return '';const C=ctas().filter(c=>c.id!==x.id),cs=claseSel(`data-q="${pi}.${qi}.clase"`,clase(x));if(!C.length)return cs;return cs+`<label class="mini"><span>Sale de</span><select data-q="${pi}.${qi}.src"><option value="">Ninguna cuenta</option>${C.map(c=>`<option value="${c.id}"${x.src===c.id?' selected':''}>${esc(c.n)}</option>`).join('')}</select></label>`}
function diaF(pi,qi,x){return diaF0(pi,qi,x)+srcF(pi,qi,x)}
function diaF0(pi,qi,x){if(num(x.m)&&x.f==='d')return `<label class="mini"><span>Días que sale</span><div class="d2"><input type="text" inputmode="decimal" data-num="1" min="1" max="31" step="1" inputmode="numeric" data-q="${pi}.${qi}.dia" value="${num(x.dia)||1}" aria-label="Primer día"><span>y</span><input type="text" inputmode="decimal" data-num="1" min="1" max="31" step="1" inputmode="numeric" data-q="${pi}.${qi}.dia2" value="${num(x.dia2)||15}" aria-label="Segundo día"></div></label>`;if(num(x.m)&&x.f==='q')return `<label class="mini"><span>Un día en que salió</span><input type="date" data-q="${pi}.${qi}.ref" value="${x.ref||''}"></label>`;if(num(x.m)&&x.f==='s')return `<label class="mini"><span>Día de la semana</span><select data-q="${pi}.${qi}.wd"><option value=""${x.wd===undefined||x.wd===''?' selected':''}>Elige…</option>${[1,2,3,4,5,6,0].map(d=>`<option value="${d}"${x.wd!==undefined&&x.wd!==''&&+x.wd===d?' selected':''}>${DSEM[d][0].toUpperCase()+DSEM[d].slice(1)}</option>`).join('')}</select></label>`;return num(x.m)&&(x.f||'m')==='m'?`<label class="mini"><span>Día que sale</span><input type="text" inputmode="decimal" data-num="1" min="1" max="31" step="1" inputmode="numeric" placeholder="Fin de mes" data-q="${pi}.${qi}.dia" value="${num(x.dia)||''}"></label>`:''}
function renderLists(){
  if(!S.presu.anuales)S.presu.anuales=[];
  if(!S.presu.subs)S.presu.subs=[];
  const mesSel=(k,i,x,req)=>`<select data-l="${k}.${i}.mes" aria-label="Mes de cobro" class="${req&&!num(x.mes)?'miss':''}"${req?'':' disabled'}>${req?`<option value="">Mes de cobro…</option>`+MESES.map((n,j)=>`<option value="${j+1}"${num(x.mes)===j+1?' selected':''}>Cobro: ${n.toLowerCase()}</option>`).join(''):'<option>Cada mes</option>'}</select>`;
  $('list-anuales').innerHTML=(S.presu.anuales.length?'<div class="row rowa rhead"><span>Concepto</span><span>€ al año</span><span>Mes de cobro</span><span>Deducción</span><span></span></div>':'')+S.presu.anuales.map((x,i)=>`<div class="row rowa"><input data-l="anuales.${i}.n" value="${esc(x.n)}" aria-label="Concepto"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-l="anuales.${i}.v" value="${x.v}" aria-label="€/año" placeholder="€/año">${mesSel('anuales',i,x,true)}<select data-l="anuales.${i}.d" aria-label="Deducción" class="${x.d?'on':''}">${Object.entries(DTAG).map(([v,l])=>`<option value="${v}"${(x.d||'')===v?' selected':''}>${v?l:'Deduce: no'}</option>`).join('')}</select><button class="x" data-del="anuales.${i}" aria-label="Eliminar">×</button></div>`).join('');
  $('list-subs').innerHTML=(S.presu.subs.length?'<div class="row rows rhead"><span>Plataforma</span><span>Importe</span><span>Cada</span><span>Día de cobro (y mes si es anual)</span><span></span></div>':'')+S.presu.subs.map((x,i)=>`<div class="row rows"><input data-l="subs.${i}.n" value="${esc(x.n)}" aria-label="Plataforma" placeholder="Plataforma"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-l="subs.${i}.v" value="${x.v}" aria-label="Importe"><select class="fq2" data-l="subs.${i}.f" aria-label="Cada cuánto">${[['m','€ al mes'],['a','€ al año']].map(([v,l])=>`<option value="${v}"${(x.f||'m')===v?' selected':''}>${l}</option>`).join('')}</select>${x.f==='a'?`<label class="cob"><span>Día y mes de cobro</span><div class="dm"><input type="text" inputmode="decimal" data-num="1" min="1" max="31" step="1" inputmode="numeric" placeholder="Día" data-l="subs.${i}.cobro" value="${num(x.dia)||''}" class="${num(x.dia)?'':'miss'}" aria-label="Día de cobro"><select data-l="subs.${i}.mes" aria-label="Mes de cobro" class="${num(x.mes)?'':'miss'}"><option value="">Mes…</option>${MESES.map((n,j)=>`<option value="${j+1}"${num(x.mes)===j+1?' selected':''}>${n}</option>`).join('')}</select></div></label>`:`<label class="cob"><span>Día de cobro</span><input type="text" inputmode="decimal" data-num="1" min="1" max="31" step="1" inputmode="numeric" placeholder="1–31" data-l="subs.${i}.cobro" value="${num(x.dia)||''}" class="${num(x.dia)?'':'miss'}"></label>`}<button class="x" data-del="subs.${i}" aria-label="Eliminar">×</button>${ctas().length?`<label class="subsrc"><span>Se carga en</span><select data-l="subs.${i}.src"><option value="">Ninguna cuenta</option>${ctas().map(c=>`<option value="${c.id}"${x.src===c.id?' selected':''}>${esc(c.n)}</option>`).join('')}</select></label>`:''}</div>`).join('');
  ['extras','fijos','variables','ahorro'].forEach(k=>{
    $('list-'+k).innerHTML=S.presu[k].map((x,i)=>{const va=k==='variables'?varMedia(x):null,au=va&&va.n>=2;return DLISTS.includes(k)?`<div class="row rowd"><input data-l="${k}.${i}.n" value="${esc(x.n)}" aria-label="Concepto">${au?`<input type="text" inputmode="decimal" data-num="1" class="vauto-in" value="${va.v}" readonly tabindex="-1" aria-label="€/mes (automático)" title="Media de tus últimos ${va.n} meses">`:`<input type="text" inputmode="decimal" data-num="1" step="0.01" data-l="${k}.${i}.v" value="${x.v}" aria-label="${k==='anuales'?'€/año':'€/mes'}">`}<input class="catin" list="catSug" data-l="${k}.${i}.cat" value="${esc(x.cat||'')}" placeholder="Categoría (opcional)" aria-label="Categoría"><select data-l="${k}.${i}.d" aria-label="Deducción" class="${x.d?'on':''}">${Object.entries(DTAG).map(([v,l])=>`<option value="${v}"${(x.d||'')===v?' selected':''}>${v?l:'Deduce: no'}</option>`).join('')}</select><button class="x" data-del="${k}.${i}" aria-label="Eliminar">×</button>${au||x.promo?`<span class="vauto">${x.promo?'Venía de imprevistos (se repite). ':''}${au?`Automático: media de tus últimos ${va.n} meses.`:''}${x.promo?` <button class="lnk" data-unpromo="${i}">Devolver a imprevistos</button>`:''}</span>`:''}</div>`:`<div class="row"><input data-l="${k}.${i}.n" value="${esc(x.n)}" aria-label="Concepto"><input type="text" inputmode="decimal" data-num="1" step="1" data-l="${k}.${i}.v" value="${x.v}" aria-label="€/mes"><button class="x" data-del="${k}.${i}" aria-label="Eliminar">×</button></div>`}).join('');
    if(k==='variables'){const im=impMedia(),Bq=presuCalc(calc()),el=$('impNote');if(el)el.innerHTML=im.n?`<b>Imprevistos:</b> de media tienes ${eur(im.v)} al mes (últimos ${im.n} ${im.n===1?'mes':'meses'}). ${Bq.libre>=im.v?`Lo que te sobra cada mes (${eur(Bq.libre)}) los cubre.`:`Lo que te sobra cada mes (${eur(Bq.libre)}) no llega a cubrirlos: te faltarían ${eur(im.v-Bq.libre)}.`}`:'<b>Imprevistos:</b> no se presupuestan. Los cubre lo que te sobra cada mes; cuando tengas meses completos apuntados verás aquí cuánto sueles tener.'}
  });
  renderFijosDeu();
  const cols=['var(--s1)','var(--s2)','var(--s3)','var(--s4)','var(--s5)','var(--s6)','var(--s7)','var(--s8)'];
  const platsOf=liq=>S.inv.map((pl,pi)=>({pl,pi})).filter(({pl})=>pl.p.some(x=>!!isLiquido(x)===liq)||(!liq&&!pl.p.length));
  const platHTML=(pl,pi,liq)=>`<div class="plat${liq?'':' acc'}"><h3>${liq?'':`<button type="button" class="accb" data-acc="${pi}" aria-expanded="${accOpen(pi)}" aria-label="Mostrar u ocultar los productos">${CHEV}</button>`}<i style="background:${cols[pi%8]}"></i><input data-pn="${pi}" value="${esc(pl.nombre)}" style="font-weight:600;max-width:220px"><button class="x" data-pdel="${pi}.${liq?1:0}" style="width:34px" aria-label="Eliminar plataforma">×</button>${liq?`<span class="pres">${eur(pl.p.filter(isLiquido).reduce((t,x)=>t+val(x),0),2)}</span>`:`<span class="pres" id="pres-${pi}"></span>`}</h3>
    ${liq?'':`<div class="accbody"${accOpen(pi)?'':' hidden'}>`}<div class="phead"><span>Producto</span><span>Aportación</span>${liq?'<span>Saldo / aportado €</span><span>Valor €</span>':'<span>Aportado €</span><span>Valor €</span>'}<span>Tipo de activo</span><span></span></div>
    ${pl.p.map((x,qi)=>({x,qi})).filter(o=>!!isLiquido(o.x)===liq).map(({x,qi})=>`<div class="prow"><input class="pn" data-q="${pi}.${qi}.n" value="${esc(x.n)}" aria-label="Producto"><div class="pf">${isSaldo(x)?`<label class="mini"><span>Saldo €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.s" value="${x.s}"></label><label class="mini"><span>% anual (TAE)</span><input type="text" inputmode="decimal" data-num="1" step="0.01" min="0" data-q="${pi}.${qi}.r" value="${num(x.r)||''}" placeholder="0"></label><label class="mini"><span>Aportación</span><div class="fq"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.m" value="${x.m||''}" placeholder="0"><select data-q="${pi}.${qi}.f" aria-label="Frecuencia"><option value="m"${(x.f||'m')==='m'?' selected':''}>/mes</option><option value="d"${x.f==='d'?' selected':''}>/mes ×2</option><option value="q"${x.f==='q'?' selected':''}>/2 sem</option><option value="s"${x.f==='s'?' selected':''}>/sem</option></select></div></label>${diaF(pi,qi,x)}<label class="mini"><span>Seguimiento</span><select data-q="${pi}.${qi}.modo"><option value="inv"${isSaldo(x)?'':' selected'}>Inversión</option><option value="saldo"${isSaldo(x)?' selected':''}>Solo saldo</option></select></label><label class="mini"><span>Parte tuya %</span><input type="text" inputmode="decimal" data-num="1" step="1" min="0" max="100" data-q="${pi}.${qi}.pct" value="${x.pct===undefined?100:x.pct}"></label>`:`<label class="mini"><span>Aportación</span><div class="fq"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.m" value="${x.m}"><select data-q="${pi}.${qi}.f" aria-label="Frecuencia"><option value="m"${(x.f||'m')==='m'?' selected':''}>/mes</option><option value="d"${x.f==='d'?' selected':''}>/mes ×2</option><option value="q"${x.f==='q'?' selected':''}>/2 sem</option><option value="s"${x.f==='s'?' selected':''}>/sem</option></select></div></label>${diaF(pi,qi,x)}<label class="mini"><span>${(num(x.aR)||num(x.aS)||flujosTo(x).length)?'Aportado por ti €':'Aportado €'}</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.a" value="${x.a}"></label>${(num(x.aR)||flujosTo(x).some(f=>f.k==='red'))?`<label class="mini"><span>Redondeo acumulado €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.aR" value="${num(x.aR)}"></label>`:''}${(num(x.aS)||flujosTo(x).some(f=>f.k==='sb'))?`<label class="mini"><span>Saveback acumulado €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.aS" value="${num(x.aS)}"></label>`:''}<label class="mini"><span>Valor €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.s" value="${x.s}"></label><label class="mini"><span>Tipo de activo</span><select data-q="${pi}.${qi}.t">${Object.entries(TIPOS).map(([k,v])=>`<option value="${k}"${(x.t||'rv')===k?' selected':''}>${v}</option>`).join('')}</select></label>${x.t==='fijo'?`<label class="mini"><span>% anual (TAE)</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-q="${pi}.${qi}.r" value="${x.r}"></label>`:''}<label class="mini"><span>Seguimiento</span><select data-q="${pi}.${qi}.modo"><option value="inv"${isSaldo(x)?'':' selected'}>Inversión</option><option value="saldo"${isSaldo(x)?' selected':''}>Solo saldo</option></select></label><label class="mini"><span>Parte tuya %</span><input type="text" inputmode="decimal" data-num="1" step="1" min="0" max="100" data-q="${pi}.${qi}.pct" value="${x.pct===undefined?100:x.pct}"></label>`}</div><button class="x" data-qdel="${pi}.${qi}" aria-label="Eliminar">×</button><div class="res" id="res-${pi}-${qi}"></div></div>`).join('')}
    <div class="note" style="margin:2px 0 6px">${pl.p.some(x=>x.plan)?'El producto «Plan de pensiones» alimenta la reducción del IRPF. ':''}${pl.p.some(x=>flujosTo(x).length)?'Recibe redondeo o saveback (ver «Redondeo y saveback»).':''}</div>
    <button class="add" data-qadd="${pi}.${liq?1:0}">+ Añadir producto</button>${liq?'':'</div>'}</div>`;
  $('invList').innerHTML=helpInv()+platsOf(false).map(({pl,pi})=>platHTML(pl,pi,false)).join('')+`<button class="add" data-addplat="0" style="margin-top:12px">+ Añadir plataforma de inversión</button>`;
  $('ahoList').innerHTML=helpInv()+platsOf(true).map(({pl,pi})=>platHTML(pl,pi,true)).join('')+`<button class="add" data-addplat="1" style="margin-top:12px">+ Añadir banco o cuenta</button><p class="note">Si es dinero de paso (gastos, huchas) y no llevas la cuenta de lo que metes, deja «Solo saldo» en Seguimiento. Si cambias el tipo de un producto a uno de inversión (bolsa, P2P, cripto…), pasa a la pestaña Inversiones.</p>`;
  (renderFlujos(),renderMoves(),renderPatLists(),renderDedExtra(),renderCobeeLog(),renderControl());
}

const TIPOS={rv:'Renta variable',mon:'Monetario',p2p:'P2P',cripto:'Cripto',pe:'Private equity',fijo:'Tipo fijo'};
const ESC0={rv:[2,5,8],mon:[1,2,2.5],p2p:[-5,5,10],cripto:[-15,0,15],pe:[0,6,10]};
const ESCNM=['Pesimista','Base','Optimista'];
function guessTipo(pl,x){const t=(pl.nombre+' '+x.n).toLowerCase();
  if(/quanloop|p2p|mintos|bondora/.test(t))return 'p2p';
  if(/cripto|crypto|btc|bitcoin|eth|cesta/.test(t))return 'cripto';
  if(/apollo|eqt|private|eltif/.test(t))return 'pe';
  if(/monetario|money market|cartera ahorro/.test(x.n.toLowerCase()))return 'mon';
  if(/cuenta|colch|remunerad|dep[oó]sito/.test(x.n.toLowerCase()))return 'fijo';
  return 'rv'}
function rate(x,k){const t=x.t||'rv';if(t==='fijo')return num(x.r);const e=(S.esc&&S.esc[t])||ESC0[t]||ESC0.rv;return num(e[k])}
function projData(){
  const months=Math.max(1,Math.min(40,num(S.years)))*12,yrs=months/12;
  const sims=[0,1,2].map(k=>simulate(k,months));
  const plats=S.inv.map((pl,pi)=>({name:pl.nombre,aport:pl.p.reduce((t,x)=>t+apt(x),0)+pl.p.reduce((t,x)=>t+monAport(x),0)*months,
    fin:sims.map(sm=>sm.items.filter(it=>it.pi===pi).reduce((t,it)=>t+it.v,0))}));
  const series=sims.map(sm=>sm.yearly),aps=[];
  const a0=S.inv.reduce((t,pl)=>t+pl.p.reduce((u,x)=>u+apt(x),0),0),mm=S.inv.reduce((t,pl)=>t+pl.p.reduce((u,x)=>u+monAport(x),0),0);
  for(let y=0;y<=yrs;y++)aps.push(a0+mm*12*y);
  return {plats,series,aps,yrs};
}
function renderProj(){
  const D=projData(),yrs=D.yrs;
  const cols=['var(--s2)','var(--s1)','var(--s3)'];
  const W=420,H=240,L=44,Rr=86,Tp=12,Bt=26;
  const maxV=Math.max(1,...D.series.flat(),...D.aps),minV=Math.min(0,...D.series.flat());
  const nice=v=>{const p=Math.pow(10,Math.floor(Math.log10(v)));const f=v/p;return (f<=1?1:f<=2?2:f<=5?5:10)*p};
  const top=nice(maxV);
  const X=i=>L+(yrs?i/yrs:0)*(W-L-Rr),Y=v=>Tp+(1-(v-minV)/(top-minV))*(H-Tp-Bt);
  let s=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Proyección en tres escenarios">`;
  for(let k=0;k<=4;k++){const v=minV+(top-minV)*k/4,y=Y(v);s+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-width="1"/><text x="${L-6}" y="${y+4}" text-anchor="end" font-size="12" fill="var(--muted)">${Math.abs(v)>=1000?(v/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+'k':v.toFixed(0)}</text>`}
  const step=yrs>10?Math.ceil(yrs/5):yrs>5?2:1;
  for(let i=0;i<=yrs;i+=step)s+=`<text x="${X(i)}" y="${H-8}" text-anchor="middle" font-size="12" fill="var(--muted)">${i===0?'Hoy':i}</text>`;
  s+=`<polyline fill="none" stroke="var(--text2)" stroke-width="2" stroke-dasharray="5 4" points="${D.aps.map((v,i)=>X(i)+','+Y(v)).join(' ')}"/>`;
  D.series.forEach((ser,k)=>{s+=`<polyline fill="none" stroke="${cols[k]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${ser.map((v,i)=>X(i)+','+Y(v)).join(' ')}"/>`});
  const labs=[...D.series.map((ser,k)=>({y:Y(ser[ser.length-1]),t:ESCNM[k],c:cols[k],v:ser[ser.length-1]})),{y:Y(D.aps[D.aps.length-1]),t:'Aportado',c:'var(--text2)',v:D.aps[D.aps.length-1]}].sort((a,b)=>a.y-b.y);
  for(let i=1;i<labs.length;i++)if(labs[i].y-labs[i-1].y<15)labs[i].y=labs[i-1].y+15;
  labs.forEach(l=>{s+=`<text x="${X(yrs)+8}" y="${l.y+4}" font-size="12.5" fill="var(--text2)">${l.t}</text>`});
  D.series.forEach((ser,k)=>{s+=`<circle cx="${X(yrs)}" cy="${Y(ser[ser.length-1])}" r="4" fill="${cols[k]}" stroke="var(--surface)" stroke-width="2"/>`});
  s+=`<line id="xh" x1="0" x2="0" y1="${Tp}" y2="${H-Bt}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3" style="display:none"/>`;
  s+=`<rect id="hit" x="${L}" y="${Tp}" width="${W-L-Rr}" height="${H-Tp-Bt}" fill="transparent"/></svg>`;
  $('projChart').innerHTML=s;
  const svgEl=$('projChart').querySelector('svg'),hit=svgEl.querySelector('#hit'),xh=svgEl.querySelector('#xh');
  const move=e=>{const r=svgEl.getBoundingClientRect();const px=(e.clientX-r.left)/r.width*W;let i=Math.round((px-L)/(W-L-Rr)*yrs);i=Math.max(0,Math.min(yrs,i));
    xh.setAttribute('x1',X(i));xh.setAttribute('x2',X(i));xh.style.display='';
    showTip(`<b>${i===0?'Hoy':'Año '+i}</b>`+[2,1,0].map(k=>`<div class="r"><span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${cols[k]};margin-right:5px"></span>${ESCNM[k]}</span><span>${eur(D.series[k][i])}</span></div>`).join('')+`<div class="r" style="border-top:1px solid var(--border);margin-top:3px;padding-top:3px"><span>Aportado</span><span>${eur(D.aps[i])}</span></div>`,e)};
  hit.addEventListener('mousemove',move);hit.addEventListener('touchmove',e=>move(e.touches[0]),{passive:true});hit.addEventListener('touchstart',e=>move(e.touches[0]),{passive:true});
  hit.addEventListener('mouseleave',()=>{hideTip();xh.style.display='none'});
  $('projLegend').innerHTML=[2,1,0].map(k=>`<span><i style="background:${cols[k]}"></i>${ESCNM[k]}</span>`).join('')+`<span><i style="background:var(--text2);height:2px;border-radius:0"></i>Aportado (discontinua)</span>`;
  const T=k=>D.plats.reduce((t,p)=>t+p.fin[k],0),tA=D.plats.reduce((t,p)=>t+p.aport,0);
  $('projTable').innerHTML=`<tr><th>En ${yrs} años</th><th>Aport.</th><th>Pes.</th><th>Base</th><th>Opt.</th></tr>`+
    D.plats.map(p=>`<tr><td>${esc(p.name)}</td><td>${eur(p.aport)}</td><td>${eur(p.fin[0])}</td><td>${eur(p.fin[1])}</td><td>${eur(p.fin[2])}</td></tr>`).join('')+
    `<tr class="tot"><td>Total</td><td>${eur(tA)}</td><td>${eur(T(0))}</td><td>${eur(T(1))}</td><td>${eur(T(2))}</td></tr>`+
    `<tr class="sub"><td>Ganancia</td><td></td><td class="${cls(T(0)-tA)}">${sg(T(0)-tA,0)}</td><td class="${cls(T(1)-tA)}">${sg(T(1)-tA,0)}</td><td class="${cls(T(2)-tA)}">${sg(T(2)-tA,0)}</td></tr>`;
}
function renderEsc(){
  const el=$('escTable');if(!el)return;
  el.innerHTML=`<tr><th>Tipo de activo</th><th>Pesim.</th><th>Base</th><th>Optim.</th></tr>`+Object.keys(ESC0).map(t=>`<tr><td>${TIPOS[t]}</td>${[0,1,2].map(k=>`<td><input type="text" inputmode="decimal" data-num="1" step="0.5" data-esc="${t}.${k}" value="${S.esc[t][k]}" style="width:70px;text-align:right" aria-label="${TIPOS[t]} ${ESCNM[k]}"></td>`).join('')}</tr>`).join('')+
    `<tr class="sub"><td>Cuenta a tipo fijo</td><td colspan="3" style="text-align:left;white-space:normal">usa el % que pongas en el propio producto</td></tr>`;
}

// ---------- DATOS DE TUS NÓMINAS 2026 ----------
const NOM2026={ing:{1:1467.69,2:1506.33,3:1599.54,4:1414.35,5:1465.57,6:1411.97,7:1434.60,8:1599.54,9:1417.52,10:1419.78},
  cob:{1:{restaurante:107.60},2:{restaurante:0},3:{restaurante:213.28,transporte:0.49},4:{restaurante:154.65},5:{restaurante:213.02,transporte:3.50},6:{restaurante:190.40},7:{restaurante:0},8:{restaurante:210.11},9:{restaurante:207.50}},
  prevDic:{restaurante:152.20}};
function applyNominas(){
  S.nomBackup=clone({nomina:S.nomina,cobee:S.cobee,cobeeLog:S.cobeeLog,cobeePrevDic:S.cobeePrevDic||{},presuLog:S.presuLog});
  Object.assign(S.nomina,{bruto:24521.64,pagas:12,prorr:false,contrato:'indefinido',retManual:13.37,segEmp:43.47,segPers:1});
  Object.assign(S.cobee,{restaurante:181.10,transporte:0,seguro:0,guarderia:0,formacion:0});
  S.cobeeLog=Object.assign(S.cobeeLog||{},clone(NOM2026.cob));
  S.cobeePrevDic=clone(NOM2026.prevDic);
  Object.entries(NOM2026.ing).forEach(([m,v])=>{S.presuLog[m]=S.presuLog[m]||{rows:{}};if(S.presuLog[m].ing===undefined||S.presuLog[m].ing==='')S.presuLog[m].ing=v});
  S.nom2026=hoy();
}
function renderNomBox(){const el=$('nomBox');if(!el)return;
  if(S.anio!=='2026'){el.innerHTML='';return}
  if(!S.nom2026){el.innerHTML=`<div class="warn" style="background:color-mix(in srgb,var(--s1) 10%,transparent);border-color:color-mix(in srgb,var(--s1) 35%,transparent)">He revisado tus nóminas de enero a octubre de 2026. Con este botón se cargan: bruto, retención, seguro médico de la empresa, lo que has gastado con Cobee y lo que te ha llegado cada mes.<div style="margin-top:8px"><button class="btn" id="loadNom">Cargar datos de mis nóminas</button></div></div>`;return}
  el.innerHTML=S.nomBackup?`<p class="note" style="margin:0 0 10px">Datos de tus nóminas cargados. <button class="add" id="undoNom">Deshacer</button> <button class="add" id="okNom">Todo bien</button></p>`:''}

// ---------- AÑOS, CONTROL MENSUAL Y COBEE REAL ----------
const MESES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const YKEYS=['nomina','cobee','ded','dedExtra','presu','P','rebajaAnd','cobeeLog','presuLog','cobeePrevDic','rcm'];
const CCATS=[['restaurante','Comida'],['transporte','Transporte'],['seguro','Seguro médico'],['guarderia','Guardería'],['formacion','Formación']];
function pickYear(){const o={};YKEYS.forEach(k=>{if(S[k]!==undefined)o[k]=JSON.parse(JSON.stringify(S[k]))});return o}
function migSubs(){const mv=pr=>{if(!pr)return;pr.subs=pr.subs||[];['fijos','variables','anuales'].forEach(k=>{if(!pr[k])return;pr[k]=pr[k].filter(x=>{if(!SUBRX.test(x.n||''))return true;pr.subs.push({id:x.id||uid(),n:x.n,v:num(x.v),f:k==='anuales'?'a':'m',mes:x.mes||''});return false})})};
  mv(S.presu);Object.entries(S.ejer||{}).forEach(([y,e])=>{if(y!==S.anio&&e)mv(e.presu)})}
function migNov26(){const fix=(presuLog,anio)=>{if(String(anio)!=='2026'||!presuLog)return;const L=presuLog[11];if(!L||!L.rows||!L.rows._inv)return;const ch=movs(L.rows._inv).map(num);
  const tot=Math.round(ch.reduce((a,b)=>a+b,0)*100)/100;if(Math.abs(tot-83.15)>0.02)return;
  const all=[];S.inv.forEach(pl=>pl.p.forEach(x=>all.push({pl:pl.nombre||'',x})));const find=f=>{const o=all.find(f);return o&&o.x};
  const etf=find(o=>/trade|^tr$/i.test(o.pl)&&(o.x.f==='d'||/etf|vanguard|ftse|all.?world|msci/i.test(o.x.n))),eqt=find(o=>/eqt/i.test(o.x.n)),apo=find(o=>/apollo/i.test(o.x.n)),cri=find(o=>/cripto|crypto|btc|bitcoin|cesta/i.test(o.pl+' '+o.x.n));
  S.aportLed=S.aportLed||{};const put=(x,arr)=>{if(!x)return false;const id='ap_'+x.id;L.rows[id]=arr;const v=arr.reduce((a,b)=>a+b,0);S.aportLed['2026-11|'+id]={v:Math.round(v*100)/100,auto:false,done:true};return true};
  const ok=[put(etf,[20,20]),put(eqt,[5]),put(apo,[5]),put(cri,[25])];
  const red=(S.flujos||[]).find(f=>f.k==='red');if(red){red.log=red.log||[];[1.06,3.22,3.87].forEach(v=>{if(!red.log.some(e=>e.f.slice(0,7)==='2026-11'&&Math.abs(num(e.v)-v)<0.005))red.log.push({f:'2026-11-27',v,d:red.dest,pre:true})})}
  if(ok.every(Boolean)&&red)delete L.rows._inv;S.migNovInfo=ok.map(Boolean).concat([!!red]).join(',')};
  if(String(S.anio)==='2026')fix(S.presuLog,'2026');else if(S.ejer&&S.ejer['2026'])fix(S.ejer['2026'].presuLog,'2026')}
function migDeudaFijos(){(S.deudas||[]).forEach(d=>{if(!d.id)d.id=uid()});
  const fix=(presu,log)=>{if(!presu||!presu.fijos)return;(S.deudas||[]).forEach(d=>{const c=num(d.cuota);if(!c)return;const j=presu.fijos.findIndex(x=>/coche|pr[eé]stamo|cuota|hipoteca|financiaci/i.test(x.n)&&Math.abs(num(x.v)-c)<0.01);if(j<0)return;const old=presu.fijos[j].id;presu.fijos.splice(j,1);
    if(old&&log)Object.values(log).forEach(l=>{if(l&&l.rows&&l.rows[old]!==undefined){l.rows['deu_'+d.id]=l.rows[old];delete l.rows[old]}})})};
  fix(S.presu,S.presuLog);Object.entries(S.ejer||{}).forEach(([y,e])=>{if(y!==S.anio&&e)fix(e.presu,e.presuLog)})}
function migrateYears(){
  if(!S.anio)S.anio=String(new Date().getFullYear());
  if(!S.ejer)S.ejer={};
  if(!S.cobeeLog)S.cobeeLog={};if(!S.presuLog)S.presuLog={};
  if(!S.presu.subs)S.presu.subs=[];['extras','fijos','variables','ahorro','anuales','subs'].forEach(k=>(S.presu[k]||[]).forEach(x=>{if(!x.id)x.id=uid()}));
  S.ejer[S.anio]=pickYear();
}
function ym(){const d=new Date();return d.getFullYear()*100+d.getMonth()+1}
function deudaActiva(d,m){const y=+S.anio;if(m===undefined)return !d.fin;const k=y*100+m;if(d.alta&&k<d.alta)return false;if(d.fin&&k>d.fin)return false;return true}
function deudaFijos(m){return (S.deudas||[]).concat(S.deudasFin||[]).filter(d=>num(d.cuota)>0&&deudaActiva(d,m)).map(d=>({id:'deu_'+d.id,n:d.n||'Deuda',v:num(d.cuota),deuda:true,dia:num(d.dia)||0,cat:d.cat||''}))}
const SUBRX=/netflix|spotify|hbo|\bmax\b|disney|prime video|amazon prime|\bprime\b|apple ?(music|tv|one|arcade)|icloud|youtube|dazn|filmin|crunchyroll|google one|chatgpt|openai|claude|xbox|game ?pass|playstation|ps ?plus|nintendo|audible|kindle|skyshowtime|rakuten|twitch|patreon|duolingo|canva|notion|adobe|microsoft 365|office 365|suscrip/i;
function esAnual(k,x){return k==='anuales'||(k==='subs'&&x.f==='a')}
function logOf(y){return String(y)===String(S.anio)?(S.presuLog||{}):((((S.ejer||{})[y]||{}).presuLog)||{})}
function desdeOf(y){const pr=String(y)===String(S.anio)?S.presu:((((S.ejer||{})[y]||{}).presu)||{});const d=Math.round(num(pr&&pr.desdeMes));return d>=1&&d<=12?d:1}
function logConDatos(L){return !!L&&(!(L.ing===undefined||L.ing==='')||Object.keys(L.rows||{}).length>0||(L.extra||[]).length>0)}
function mesesPrev(m,f){const n=new Date(),cy=n.getFullYear(),cm=n.getMonth()+1;let y=+S.anio,mm=m||cm;if(y>cy||(y===cy&&mm>cm)){y=cy;mm=cm}const out=[];for(let i=0;i<36&&out.length<6;i++){mm--;if(mm<1){mm=12;y--}const L=logOf(y)[mm],v=f(L,y,mm);if(v!==undefined)out.push(v)}return out}
function varMedia(x,m){const a=mesesPrev(m,(L,y,mm)=>{if(!L)return undefined;const v=rowReal((L.rows||{})[x.id]);if(v!==undefined)return v;return mm>=desdeOf(y)&&logConDatos(L)?0:undefined});return {n:a.length,v:a.length?Math.round(a.reduce((s,v)=>s+v,0)/a.length*100)/100:0}}
function varPlan(x,m){const r=varMedia(x,m);return r.n>=2?r.v:num(x.v)}
function impMedia(m){const a=mesesPrev(m,(L,y,mm)=>L&&mm>=desdeOf(y)&&logConDatos(L)?(L.extra||[]).reduce((s,e)=>s+(rowReal(e.v)||0),0):undefined);return {n:a.length,v:a.length?Math.round(a.reduce((s,v)=>s+v,0)/a.length*100)/100:0}}
function planMes(k,x,m){if(k==='variables')return varPlan(x,m);const v=num(x.v);if(!esAnual(k,x))return v;const ms=num(x.mes);return ms?(m===ms?v:0):v/12}
function hoyLocal(){const [y,m,d]=hoy().split('-').map(Number);return new Date(y,m-1,d)}
function subFecha(x){const t=hoyLocal();const dia=Math.round(num(x.dia));if(!dia)return null;let y=t.getFullYear(),mo=t.getMonth();
  if(x.f==='a'){const ms=num(x.mes);if(!ms)return null;mo=ms-1;let c=fechaCobro(y,mo,dia);if(c<t)c=fechaCobro(y+1,mo,dia);return new Date(Date.UTC(c.getFullYear(),c.getMonth(),c.getDate()))}
  let c=fechaCobro(y,mo,dia);if(c<t){mo++;if(mo>11){mo=0;y++}c=fechaCobro(y,mo,dia)}return new Date(Date.UTC(c.getFullYear(),c.getMonth(),c.getDate()))}
function subMes(x){return x.f==='a'?num(x.v)/12:num(x.v)}
function fijosAll(m){return (S.presu.fijos||[]).concat(deudaFijos(m))}
function presuList(k,m){return k==='fijos'?fijosAll(m):(S.presu[k]||[])}
function mesActual(){const d=new Date(),cy=d.getFullYear(),y=Number(S.anio);return y===cy?d.getMonth()+1:(y>cy?1:12)}
function switchYear(y){
  S.ejer[S.anio]=pickYear();
  if(!S.ejer[y]){
    const G=gpCalc(),PT=patCalc(),f=hoy();
    if(Number(S.anio)<new Date().getFullYear()&&!(S.hist||[]).some(h=>h.cierre===S.anio)){S.hist=(S.hist||[]).filter(h=>h.f!==f);S.hist.push({f,a:G.a,v:G.v,p:G.plats.map(p=>({n:p.n,a:p.a,v:p.v})),act:PT.activos,deu:PT.deudas,pn:PT.neto,cierre:S.anio});S.hist.sort((a,b)=>a.f<b.f?-1:1)}
    const base=pickYear();if(base.ded)base.ded.fix={};base.cobeePrevDic={};base.cobeeLog={};base.presuLog={};base.rcm=[];if(base.presu)base.presu.desdeMes=1;
    {const N=normasDe(y);if(N)base.P=Object.assign(clone(P2026),N);else{const ys=normasAnios(),prev=ys.filter(x=>+x<+y).pop()||ys[0],M=prev&&normasDe(prev);base.P=M?Object.assign(clone(P2026),M,{year:y,heredado:prev}):Object.assign(clone(S.P),{year:y,heredado:(S.P&&(S.P.heredado||S.P.year))||String(+y-1)})}}
    S.ejer[y]=base;
  }
  const d=clone(S.ejer[y]);YKEYS.forEach(k=>{if(d[k]!==undefined)S[k]=d[k];else delete S[k]});
  if(!S.cobeeLog)S.cobeeLog={};if(!S.presuLog)S.presuLog={};
  S.anio=y;S.ctrlMes=mesActual();S.cobMes=mesActual();
}
/* ---------- NORMAS FISCALES POR AÑO ---------- */
const P_CAMPOS=['minE','minA','otrosGastos','smi','dedSmi','dedSmiLim','planInd','planEmp','ssCC','ssDesI','ssDesT','ssFP','ssMEI','baseMin','baseMax','restDia','transp','seguro','escE','escA'];
function normasDe(y){y=String(y);const u=(S.normas||{})[y],b=NORMAS_BASE[y];if(!u&&!b)return null;return Object.assign({},b?clone(b):{},u?clone(u):{},{year:y})}
function normasAnios(){return [...new Set(Object.keys(NORMAS_BASE).concat(Object.keys(S.normas||{})))].sort()}
function normasValidar(o){const err=[];if(!o||typeof o!=='object'||Array.isArray(o))return ['No es un objeto JSON {…}'];
  for(const k of Object.keys(o)){if(['year','fuente','notas','heredado'].includes(k))continue;if(!P_CAMPOS.includes(k)){err.push('Campo desconocido: '+k);continue}
    if(k==='escE'||k==='escA'){const v=o[k];if(!Array.isArray(v)||!v.length||!v.every((r,i)=>Array.isArray(r)&&r.length===2&&(r[0]===null?i===v.length-1:+r[0]>0)&&+r[1]>=0))err.push(k+': debe ser una lista de tramos [[hasta, %], …, [null, %]]')}
    else if(!(typeof o[k]==='number'&&isFinite(o[k])))err.push(k+': debe ser un número')}
  return err}
function fiscNoRev(){const y=String(S.anio);if(normasDe(y)&&!(S.P&&S.P.heredado))return '';const P=S.P||{};return String(P.heredado||(P.year&&P.year!==y?P.year:(+y<2026?'2026':String(+y-1))))}
function renderYearSel(){const el=$('yearSel');if(!el)return;const cy=new Date().getFullYear(),set=new Set(Object.keys(S.ejer||{}));set.add(String(S.anio));for(let y=cy-1;y<=cy+25;y++)set.add(String(y));const ys=[...set].sort();
  el.innerHTML=ys.map(y=>`<option value="${y}"${y===String(S.anio)?' selected':''}>${y}${y===String(cy)?' (actual)':''}${!(S.ejer||{})[y]&&y!==String(S.anio)?' · nuevo':''}</option>`).join('')}
// Cobee: real por mes
function cobCorte(){const c=Math.round(num(S.cobCorte));return c>=2&&c<=28?c:15}
function cobPer(f){let [y,m,d]=f.split('-').map(Number);if(d>=cobCorte()){m++;if(m>12){m=1;y++}}return [y,m]}
function cobYK(Y,M){return M===12?[+Y+1,1]:[+Y,M+1]}
function cobPerLbl(k,y){const pm=k===1?12:k-1;return MESES[pm-1]}
function cobNomina(k){return k===12?'enero':MESES[k].toLowerCase()}
function cobMovs(y,k){return (S.cobeeMov||[]).filter(e=>{const [a,b]=cobPer(e.f);return a===+y&&b===k})}
function cobLogY(y){return String(y)===String(S.anio)?(S.cobeeLog||{}):((S.ejer&&S.ejer[y]&&S.ejer[y].cobeeLog)||{})}
function cobEff(y,k){const l=cobLogY(y)[k]||{},M=cobMovs(y,k),o={has:CCATS.some(([c])=>l[c]!==undefined&&l[c]!=='')||M.length>0,mov:M.reduce((a,e)=>a+num(e.v),0)};CCATS.forEach(([c])=>{o[c]=num(l[c])+M.filter(e=>(e.cat||'restaurante')===c).reduce((a,e)=>a+num(e.v),0)});return o}
function cobeeMesTotal(m){const e=cobEff(S.anio,m);return e.has?CCATS.reduce((a,[k])=>a+e[k],0):null}
function cobeeAnual(cat){const has=l=>l&&CCATS.some(([k])=>l[k]!==undefined&&l[k]!=='');const py=Number(S.anio)-1,pe=cobEff(py,12);const pd=has(S.cobeePrevDic)?S.cobeePrevDic:pe.has?pe:null;let t=pd?num(pd[cat]):num(S.cobee[cat]);for(let m=1;m<=11;m++){const e=cobEff(S.anio,m);t+=e.has?e[cat]:num(S.cobee[cat])}return t}
function donut(el,segs,cl,cv,tipf){if(!el)return;const tot=segs.reduce((a,x)=>a+x[1],0);const R=74,C=2*Math.PI*R;let off=0,h=`<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Reparto"><circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--border)" stroke-width="26"/>`;
  if(tot>0)segs.forEach((x,i)=>{const L=x[1]/tot*C,g=segs.length>1?Math.min(2,L/3):0;h+=`<circle data-i="${i}" cx="100" cy="100" r="${R}" fill="none" stroke="${x[2]}" stroke-width="26" stroke-dasharray="${Math.max(0,L-g)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"/>`;off+=L});
  h+=`<text x="100" y="94" text-anchor="middle" font-size="13" fill="var(--muted)">${cl}</text><text x="100" y="116" text-anchor="middle" font-size="19" font-weight="700" fill="var(--text)">${cv}</text></svg>`;el.innerHTML=h;
  el.querySelectorAll('circle[data-i]').forEach(c=>{const x=segs[+c.dataset.i],f=e=>showTip(`<b>${x[0]}</b>${eur(x[1])} · ${tipf?tipf(x[1]):pct(tot?x[1]/tot*100:0)}`,e);c.addEventListener('mousemove',f);c.addEventListener('mouseleave',hideTip);c.addEventListener('touchstart',e=>f(e.touches[0]),{passive:true})})}
function pc0(x){return (Math.round(x*10)/10).toLocaleString('es-ES',{maximumFractionDigits:1})+' %'}
function consejos(R){const T=[],add=(nivel,pri,tit,txt)=>T.push({nivel,pri,tit,txt}),now=new Date(),cy=now.getFullYear(),esAct=+S.anio===cy,mA=now.getMonth()+1,dia=now.getDate(),dim=new Date(cy,mA,0).getDate();{const ym=hoy().slice(0,7),hecho=(S.cuadres||[]).some(c=>c.f.slice(0,7)===ym),dd=new Date().getDate(),last=new Date(new Date().getFullYear(),new Date().getMonth()+1,0).getDate();if(!hecho&&(dd>=last-3||dd<=5))add('info',2,'Toca cuadrar tus cuentas','Pon el saldo real de cada banco en Ahorro → «Cuadrar cuentas». Así ves si algo automático no ha cuadrado.')};
  const B=presuCalc(R);
  {const fr=fiscNoRev();if(fr)add('aviso',86,`Los datos fiscales de ${S.anio} no están revisados: se usan los de ${fr}`,`Los cálculos de impuestos (IRPF, deducciones y Seguridad Social) de ${S.anio} son aproximados: usan las cifras de ${fr} hasta que se revisen. Puedes verlo en Parámetros → Parámetros fiscales.`)}
  {const le=S.lastExport,dd=le?Math.floor((hoyLocal()-new Date(le+'T00:00'))/864e5):null;if(le===undefined||le===''||dd>31)add('info',62,'Descarga una copia de tus datos',le?`Hace ${dd} días que no guardas una copia en tu dispositivo. Más abajo, en «Tus datos», pulsa «Descargar copia completa». Guárdala en un sitio seguro (por ejemplo, en la nube).`:`Aún no has guardado ninguna copia en tu dispositivo. Más abajo, en «Tus datos», pulsa «Descargar copia completa». Hazlo una vez al mes y guárdala en un sitio seguro.`)}
  // 1 tasa de ahorro (meses apuntados)
  const D=anoData().filter(x=>x.real);if(D.length){const ing=D.reduce((a,x)=>a+x.ing,0),gas=D.reduce((a,x)=>a+x.gas,0),t=ing?(ing-gas)/ing*100:0;
    if(t<10)add('alerta',90,`Ahorras solo el ${pc0(t)} de lo que ingresas`,`En los meses apuntados te ha sobrado ${eur(ing-gas)} de ${eur(ing)}. La referencia habitual es apartar al menos un 10–20 %. Mira abajo en qué gastas más para ver dónde recortar.`);
    else if(t>=20)add('bien',20,`Buen ritmo: ahorras el ${pc0(t)}`,`Te sobra ${eur(ing-gas)} de ${eur(ing)} ingresados en los meses apuntados. Asegúrate de que ese dinero tenga destino (ahorro o inversión) y no se quede parado.`);
    else add('info',40,`Ahorras el ${pc0(t)} de lo que ingresas`,`Vas bien. Si consigues recortar ${eur(ing*.2-(ing-gas))} en total, llegarías al 20 %.`)}
  // 2 ritmo de gasto del mes actual
  if(esAct){const L=(S.presuLog||{})[mA]||{rows:{}},fr=dia/dim;ctrlRows(B,mA).filter(r=>r.g==='Gastos variables').forEach(r=>{const q=realM(L.rows,r.id,mA);if(q.v===undefined||!r.plan)return;
    if(q.v>r.plan*1.05)add('alerta',85,`Te has pasado en ${r.n}`,`Llevas ${eur(q.v,2)} de ${eur(r.plan)} previstos este mes (${pc0(q.v/r.plan*100)}).`);
    else if(fr<0.85&&q.v/fr>r.plan*1.15)add('aviso',70,`${r.n}: vas rápido`,`Llevas ${eur(q.v,2)} y aún queda ${dim-dia===1?'1 día':(dim-dia)+' días'}. A este ritmo acabarías el mes en unos ${eur(q.v/fr)}, por encima de los ${eur(r.plan)} previstos.`)});
    const imp=(L.extra||[]).reduce((a,x)=>a+(rowReal(x.v)||0),0);if(imp>B.ingreso*.1)add('aviso',65,`Imprevistos altos este mes: ${eur(imp)}`,`Son más del 10 % de tu nómina. Si se repiten (bizums, regalos, hogar…), crea una línea de gasto variable para ellos y así no te pillan por sorpresa.`)}
  // 3 fondo de emergencia
  const CL=colchon(B),liq=CL.liq,gm=CL.gm;if(gm>0){const mc=CL.mc,N=CL.meses,ex=CL.obj>0.5?` (sin contar ${eur(CL.obj)} de tus objetivos)`:'',m1=v=>v.toFixed(1).replace('.',',');
    if(N?liq<gm*N:mc<3)add('alerta',N&&mc>=3?70:88,`Colchón de emergencia corto: ${m1(mc)} meses`,`Tienes ${eur(liq)} disponibles${ex} y gastas unos ${eur(gm)} al mes. ${N?`Tu meta son ${N} ${N===1?'mes':'meses'} de gastos (${eur(gm*N)}): te faltan ${eur(gm*N-liq)}.`:`Lo recomendable son 3–6 meses de gastos (${eur(gm*3)}–${eur(gm*6)}).`} Prioriza llenarlo antes de invertir más en productos con riesgo.`);
    else if(mc>(N?N+3:9))add('info',45,`Tienes mucho dinero parado: ${mc.toFixed(0)} meses de gastos`,`Con ${eur(liq)}${ex} cubres de sobra un colchón de ${N||6} meses (${eur(gm*(N||6))}). Lo que pase de ahí podría rendir más invertido a largo plazo, o servir para amortizar deuda.`);
    else add('bien',15,`Colchón de emergencia cubierto`,`Tus ${eur(liq)} disponibles${ex} cubren ${m1(mc)} meses de gastos${N?` (tu meta: ${N})`:''}.`)}
  // 4 cuentas sin remunerar
  S.inv.forEach(pl=>pl.p.forEach(x=>{if(isLiquido(x)&&val(x)>500&&!(num(x.r)>0))add('info',50,`${pl.nombre||''} · ${x.n} no te da intereses`,`Tienes ${eur(val(x))} sin rentabilidad. En una cuenta remunerada o un monetario al ~2 % ganarías unos ${eur(val(x)*.02)} al año.`)}));
  // 5 deudas caras
  (S.deudas||[]).forEach(d=>{const p=deudaHoy(d),tin=num(d.tin);if(p>0&&tin>=6){const ah=p*tin/100;add(liq>gm*6?'aviso':'info',liq>gm*6?75:35,`${d.n}: deuda al ${pc0(tin)}`,`Te quedan ${eur(p)} y pagas unos ${eur(ah)} de intereses al año. Amortizar anticipadamente te ahorra ese ${pc0(tin)} seguro, más de lo que suele dar una cuenta remunerada${liq>gm*6?'; tienes liquidez de sobra para hacerlo en parte':'. Hazlo solo cuando tengas el colchón de emergencia completo'}. Mira antes la comisión por amortización de tu contrato.`)}});
  // 6 suscripciones
  const SU=(S.presu.subs||[]).filter(x=>num(x.v)>0);if(SU.length){const an=SU.reduce((a,x)=>a+subMes(x)*12,0);if(an>300||SU.length>=4)add('info',55,`Suscripciones: ${eur(an)} al año`,`Tienes ${SU.length}. La más cara es ${esc(SU.slice().sort((a,b)=>subMes(b)-subMes(a))[0].n)} (${eur(subMes(SU.slice().sort((a,b)=>subMes(b)-subMes(a))[0])*12)}/año). Revisa si las usas todas; las que no, cancélalas antes de su próximo cobro.`)}
  // 7 plan de pensiones fin de año
  const pa=planAnual(),marg=num(R.T&&R.T.marg);if(esAct&&mA>=10&&pa<1500&&marg>0){const r=1500-pa;add('info',60+(mA===12?20:0),`Plan de pensiones: hasta el 31 de diciembre`,`Llevas ${eur(pa)} este año. Cada euro más hasta 1.500 € te ahorra un ${pc0(marg)} en la renta: aportar los ${eur(r)} que faltan te devolvería unos ${eur(r*marg/100)}. Ese dinero queda bloqueado hasta la jubilación (salvo excepciones).`)}
  // 8 Cobee periodo
  if(esAct){const [y,k]=cobPer(hoy()),e=cobEff(y,k),tot=CCATS.reduce((a,[c])=>a+e[c],0),plan=CCATS.reduce((a,[c])=>a+num(S.cobee[c]),0);if(plan&&tot>plan)add('aviso',72,`Cobee: te has pasado este periodo`,`Llevas ${eur(tot,2)} de ${eur(plan)} previstos (${cobPerLbl(k,y)}). Se te descontará en la nómina de ${cobNomina(k)}, que te llegará más baja.`)}
  {const cb=cobeeCalc();cb.it.forEach(x=>{if(isFinite(x.lim)&&x.a>x.lim+1)add('aviso',68,`Cobee: ${x.n} supera el límite exento`,`Vas a gastar ${eur(x.a)} al año y solo ${eur(x.lim)} están libres de IRPF. Los ${eur(x.a-x.lim)} de más tributan como sueldo normal.`)})}
  // 9 dinero sin asignar
  if(B.libre>150)add('info',30,`Te quedan ${eur(B.libre)} al mes sin destino`,`Según tu presupuesto, cada mes te sobran ${eur(B.libre)} que no van a ningún sitio. Asígnales un destino (colchón, inversión, amortizar deuda) para que no se diluyan en gastos.`);
  else if(B.libre<0)add('alerta',95,`Tu presupuesto no cuadra: faltan ${eur(-B.libre)} al mes`,`Tus gastos, ahorro e inversión previstos superan lo que ingresas. Revisa lo previsto en la pestaña Mes.`);
  // 10 riesgo inversiones
  {let tot=0,ries=0;S.inv.forEach(pl=>pl.p.forEach(x=>{if(isLiquido(x))return;const v=val(x);tot+=v;if(['cripto','p2p'].includes(x.t))ries+=v}));if(tot>500&&ries/tot>0.25)add('aviso',58,`Mucho peso en cripto y P2P: ${pc0(ries/tot*100)}`,`De tus ${eur(tot)} invertidos, ${eur(ries)} están en lo más volátil. Una referencia prudente es que no pase del 10–20 % del total.`)}
  // 11 impuestos del ahorro
  {const A=ahCalc();if(A.n&&A.res<-50)add('aviso',62,`Reserva ${eur(-A.res)} para la renta`,`Por tus ventas, intereses o dividendos te tocará pagar esa cantidad en la renta de ${+S.anio+1}. Apártala ya para que no te pille por sorpresa.`)}
  if(!D.length)add('info',10,'Apunta tu primer mes','Cuando apuntes lo que te llega de nómina y tus gastos en el botón «+ Apuntar», aquí verás consejos según lo que haces de verdad.');
  return T.sort((a,b)=>b.pri-a.pri)}
let _tipsAll=false;
function liqMeses(){const n=new Date(),cy=n.getFullYear(),cm=n.getMonth()+1,y=+S.anio,top=y<cy?12:y>cy?0:cm-1,o=[];for(let m=desdeMes();m<=top;m++)o.push(m);return o}
function liqData(m){const B=presuCalc(calc()),L=(S.presuLog||{})[m]||{rows:{}},hay=logConDatos(L),b=balanceMes(m),rows=[];
  ctrlRows(B,m).forEach(r=>{if(['Ahorro con objetivo','Ahorro en tus cuentas','Inversión'].includes(r.g)||r.id.startsWith('ap_')||r.id.startsWith('fl_'))return;const q=realM(L.rows,r.id,m);let v=q.v;if(v===undefined)v=r.g==='Gastos variables'&&hay?0:r.plan;
    const n=r.n.replace(/ \((día|cuota|÷12)[^)]*\)$/,'').replace(/ \(cuota.*\)$/,'');if(Math.abs(r.plan)<0.005&&Math.abs(v)<0.005)return;rows.push({n,p:r.plan,r:v})});
  const imp=(L.extra||[]).reduce((a,e)=>a+(rowReal(e.v)||0),0);if(imp>0.005)rows.push({n:'Imprevistos',p:0,r:imp,imp:true});
  const gP=rows.reduce((a,x)=>a+x.p,0),gR=rows.reduce((a,x)=>a+x.r,0),sP=b.ingP-gP-b.dP,sR=b.ingR-gR-b.dR;return {rows,gP,gR,iP:b.ingP,iR:b.ingR,dP:b.dP,dR:b.dR,sP,sR,hay}}
function renderLiq(){const el=$('liq'),sel=$('liqSel');if(!el)return;const M=liqMeses();
  if(!M.length){sel.hidden=true;const n=new Date();el.innerHTML=`<p class="note" style="margin:0">Aquí verás cómo te ha ido cada mes frente a lo presupuestado en cuanto termine el primero. ${+S.anio===n.getFullYear()?'El primero que podrás ver es '+MESES[n.getMonth()].toLowerCase()+', a partir del día 1 del mes que viene.':''}</p>`;return}
  sel.hidden=false;let m=+S.liqMes;if(!M.includes(m))m=M[M.length-1];sel.innerHTML=M.map(x=>`<option value="${x}"${x===m?' selected':''}>${MESES[x-1]}</option>`).join('');
  const D=liqData(m),e=v=>eur(Math.round(v)),chip=(d,gasto)=>{if(Math.abs(d)<1)return '<span class="dchip eq">igual</span>';const good=gasto?d<0:d>0;return `<span class="dchip ${good?'ok':'ko'}">${d>0?'+':'−'}${eur(Math.abs(Math.round(d)))}</span>`};
  const k=(l,r,p,gasto,ab)=>{const d=r-p,good=gasto?d<=0.5:d>=-0.5;return `<div><div class="l">${l}</div><div class="v ${Math.abs(d)<1?'':good?'pos':'neg'}">${e(ab?Math.abs(r):r)}</div><div class="p">Previsto ${p<0&&ab?'−'+e(-p):e(p)}</div></div>`};
  const R=D.rows.slice().sort((a,b)=>(b.r-b.p)-(a.r-a.p)),bien=R.filter(x=>x.p-x.r>=1&&!x.imp).sort((a,b)=>(a.r-a.p)-(b.r-b.p)).slice(0,3),mal=R.filter(x=>x.r-x.p>=1).slice(0,3);
  el.innerHTML=`<div class="liqk">${k('Ingresos',D.iR,D.iP,false)}${k('Gastos',D.gR,D.gP,true)}${k(D.sR>=0?'Te sobró':'Te faltó',D.sR,D.sP,false,true)}</div>
  <table class="liqt"><thead><tr><th>Gasto</th><th class="pv">Previsto</th><th>Real</th><th>Diferencia</th></tr></thead><tbody>${R.map(x=>`<tr><td>${esc(x.n)}</td><td class="pv">${e(x.p)}</td><td>${e(x.r)}</td><td>${chip(x.r-x.p,true)}</td></tr>`).join('')}</tbody></table>
  <div class="liqc"><div class="b"><h3>Has mejorado en</h3>${bien.length?`<ul>${bien.map(x=>`<li>${esc(x.n)}: ${e(x.p-x.r)} menos</li>`).join('')}</ul>`:'<p class="note" style="margin:0">Nada por debajo de lo previsto.</p>'}</div><div class="w"><h3>Puedes mejorar en</h3>${mal.length?`<ul>${mal.map(x=>`<li>${esc(x.n)}: ${e(x.r-x.p)} de más</li>`).join('')}</ul>`:'<p class="note" style="margin:0">Todo dentro de lo previsto. ¡Bien!</p>'}</div></div>
  ${D.dR>0.5||D.dP>0.5?`<p class="note" style="margin:10px 0 0">Inversión: ${e(D.dR)} (previsto ${e(D.dP)}). No cuenta como gasto.</p>`:''}`}
const CHEV='<svg class="chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8l5 5 5-5"/></svg>';
function initColap(){document.querySelectorAll('#s-presupuesto .card[data-ck]').forEach(c=>{if(c.classList.contains('colap'))return;const head=c.firstElementChild;if(['ing','fij','var','anu','sub','aho'].includes(c.dataset.ck))c.classList.add('ed');const ds=head.querySelector&&head.querySelector('.desde');const ch=document.createElement('div');ch.className='chead';ch.setAttribute('role','button');ch.tabIndex=0;c.insertBefore(ch,head);ch.appendChild(head);ch.insertAdjacentHTML('beforeend','<span class="csum"></span>'+CHEV);const body=document.createElement('div');body.className='cbody';while(ch.nextSibling)body.appendChild(ch.nextSibling);c.appendChild(body);if(ds){ds.style.marginBottom='10px';ds.style.display='inline-flex';body.insertBefore(ds,body.firstChild)}c.classList.add('colap');if((S.pOpen||{})[c.dataset.ck])c.classList.add('open')})}
function togColap(k,force){const c=document.querySelector(`#s-presupuesto .card[data-ck="${k}"]`);if(!c)return;const o=force===undefined?!c.classList.contains('open'):force;c.classList.toggle('open',o);S.pOpen=S.pOpen||{};if(o)S.pOpen[k]=1;else delete S.pOpen[k];persist();return c}
function renderPTop(){const el=$('ptop');if(!el)return;initColap();const B=presuCalc(calc()),an=(S.presu.anuales||[]).reduce((a,x)=>a+num(x.v),0),m=S.ctrlMes||mesActual();
  const L=[['fij','Gastos fijos',B.fijos,'var(--s1)',(n=>n===1?'1 concepto':n+' conceptos')(presuList('fijos').length)],['var','Gastos variables',B.vars,'var(--s2)','se ajustan con tu media'],['sub','Suscripciones',B.subs,'var(--s7)',(n=>n===1?'1 plataforma':n+' plataformas')((S.presu.subs||[]).length)],['anu','Gastos anuales',B.anual,'var(--s5)',eur(an)+' al año, apartado al mes'],['aho','Ahorro e inversión',B.ahorro+B.inv,'var(--s3)','no es gasto']];
  const ing=B.ingreso,lib=B.libre,tot=Math.max(ing,L.reduce((a,x)=>a+x[2],0))||1;
  el.innerHTML=`<div class="ptl">${L.map(x=>x[2]>0?`<i style="width:${x[2]/tot*100}%;background:${x[3]}"></i>`:'').join('')}${lib>0?`<i style="width:${lib/tot*100}%;background:var(--neutral)"></i>`:''}</div>
  <div class="ptr${(S.pOpen||{}).ing?' on':''}" data-pgo="ing"><span class="dot" style="background:var(--good)"></span><span>Ingresos<span class="sub">nómina${(S.presu.extras||[]).length?' y otros':''}</span></span><b>${eur(ing)}</b><span class="pc">${ing?'100 %':''}</span>${CHEV}</div>
  ${L.map(x=>`<div class="ptr${(S.pOpen||{})[x[0]]?' on':''}" data-pgo="${x[0]}"><span class="dot" style="background:${x[3]}"></span><span>${x[1]}<span class="sub">${x[4]}</span></span><b>${eur(x[2])}</b><span class="pc">${pct(ing?x[2]/ing*100:0)}</span>${CHEV}</div>`).join('')}
  <div class="ptr tot"><span class="dot" style="background:var(--neutral)"></span><span>${lib>=0?'Te queda libre':'Te falta'}</span><b class="${lib<0?'neg':''}">${eur(Math.abs(lib))}</b><span class="pc">${pct(ing?Math.abs(lib)/ing*100:0)}</span>${CHEV}</div>`;
  const sm={ing:eur(B.ingreso),fij:eur(B.fijos),var:eur(B.vars),anu:eur(an)+'/año',sub:eur(B.subs)+'/mes',aho:eur(B.ahorro+B.inv),ctl:MESES[m-1],bal:'',rya:'',ano:'',...(window.CSUM||{})};
  document.querySelectorAll('#s-presupuesto .colap').forEach(c=>{const s=c.querySelector('.csum');if(s)s.textContent=sm[c.dataset.ck]||''})}
document.addEventListener('click',e=>{const h=e.target.closest('#s-presupuesto .colap>.chead');if(h){if(e.target.closest('select,input,button,label'))return;togColap(h.parentElement.dataset.ck);renderPTop();return}
  const r=e.target.closest('[data-pgo]');if(r){const k=r.dataset.pgo,was=!!(S.pOpen||{})[k];const c=togColap(k,!was);renderPTop();if(c&&!was)setTimeout(()=>{const h=document.getElementById('tabs'),hs=h?h.offsetHeight:0;window.scrollTo({top:c.getBoundingClientRect().top+scrollY-hs-10,behavior:'smooth'})},30)}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('chead')){e.preventDefault();togColap(e.target.parentElement.dataset.ck)}});
function fixHeader(){const n=document.getElementById('tabs');if(!n)return;document.documentElement.style.setProperty('--htop',(-n.offsetTop)+'px')}
window.addEventListener('resize',fixHeader);window.addEventListener('load',fixHeader);setTimeout(fixHeader,0);
document.addEventListener('click',e=>{if(e.target.id==='fab2'){e.preventDefault();document.getElementById('fab').click()}});
(()=>{const f=()=>{const t=document.querySelector('.htop');if(!t)return;document.body.classList.toggle('scrolled',t.getBoundingClientRect().bottom<0)};window.addEventListener('scroll',f,{passive:true});setTimeout(f,0)})();
/* ===== Importar documentos y copia de datos ===== */
let _smp=null,IMP={rows:[],acc:'',file:'',busy:false};
(async()=>{try{if(window.claude&&claude.use)_smp=await claude.use('sample')}catch(e){_smp=null}const b=$('impBtn');if(b&&!_smp){$('impMsg').textContent='Leer documentos necesita abrir la app en Claude (navegador o app). Mientras, puedes apuntar a mano con «+ Apuntar».'}})();
const IMPT=[['gasto','Gasto'],['devolucion','Devolución / Bizum recibido'],['nomina','Nómina'],['ingreso','Otro ingreso'],['interes','Interés'],['dividendo','Dividendo'],['venta','Venta'],['traspaso','Traspaso'],['redondeo','Redondeo'],['ignorar','No añadir']];
async function impText(file){const n=file.name.toLowerCase(),t=file.type||'';
  if(t.startsWith('image/'))return {text:'',images:[file]};
  if(n.endsWith('.csv')||n.endsWith('.txt')||t.startsWith('text/'))return {text:await file.text(),images:[]};
  if(n.endsWith('.xlsx')||n.endsWith('.xls')){if(!window.XLSX)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});return {text:wb.SheetNames.map(s=>'## '+s+'\n'+XLSX.utils.sheet_to_csv(wb.Sheets[s])).join('\n\n'),images:[]}}
  if(n.endsWith('.pdf')||t==='application/pdf'){const U='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';if(!window.pdfjsLib)await loadScript(U+'pdf.min.js');try{pdfjsLib.GlobalWorkerOptions.workerPort=new Worker(URL.createObjectURL(new Blob([`importScripts('${U}pdf.worker.min.js')`],{type:'text/javascript'})))}catch(e){pdfjsLib.GlobalWorkerOptions.workerSrc=U+'pdf.worker.min.js'}
    const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;let out='';const N=Math.min(pdf.numPages,40);
    for(let i=1;i<=N;i++){const pg=await pdf.getPage(i),tc=await pg.getTextContent();let line='',lastY=null;const L=[];tc.items.forEach(it=>{const y=Math.round(it.transform[5]);if(lastY!==null&&Math.abs(y-lastY)>2){L.push(line);line=''}line+=(line?' ':'')+it.str;lastY=y});L.push(line);out+='\n--- Página '+i+' ---\n'+L.join('\n')}
    if(out.replace(/[\s-]|Página \d+/g,'').length>40)return {text:out,images:[]};
    const imgs=[];for(let i=1;i<=Math.min(pdf.numPages,4);i++){const pg=await pdf.getPage(i),vp=pg.getViewport({scale:1.6}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;imgs.push(await new Promise(r=>c.toBlob(r,'image/jpeg',.85)))}return {text:'',images:imgs}}
  throw new Error('Formato no admitido. Sube un PDF, CSV, Excel o una imagen.')}
function impCtx(){const prods=[];S.inv.forEach(pl=>pl.p.forEach(x=>prods.push({id:x.id,n:(pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n,cuenta:esBanco(x)})));
  const gastos=[];[['fijos','fijo'],['variables','variable'],['subs','suscripción'],['anuales','anual']].forEach(([k,g])=>presuList(k).forEach(x=>gastos.push({id:'r:'+x.id,n:x.n,grupo:g})));
  const imp=new Set(),ing=new Set();Object.values(S.presuLog||{}).forEach(L=>{(L.extra||[]).forEach(e=>e.n&&imp.add(e.n));(L.inc||[]).forEach(e=>e.n&&ing.add(e.n))});
  return {cuentas:ctas(),productos:prods.map(({id,n})=>({id,n})),gastos,imprevistos:[...imp],ingresos:[...ing]}}
async function impRun(file){if(!_smp){$('impMsg').textContent='Leer documentos solo funciona dentro de Claude.';return}IMP.busy=true;IMP.file=file.name;impStage('Leyendo el documento…');
  try{const D=await impText(file);let txt=D.text;const cut=txt.length>60000;if(cut)txt=txt.slice(0,60000);if(!txt&&!D.images.length)throw new Error('No he podido leer nada en el documento.');
    impStage('Analizando los movimientos…');const C=impCtx();
    const prompt=`Eres el asistente de una app de finanzas personales en España. Extrae los movimientos del documento que te paso (extracto bancario, extracto de tarjeta o informe fiscal de un bróker o banco) y clasifícalos para el usuario.

Datos del usuario (usa SOLO estos ids):
CUENTAS: ${JSON.stringify(C.cuentas)}
PRODUCTOS (cuentas e inversiones): ${JSON.stringify(C.productos)}
GASTOS PRESUPUESTADOS: ${JSON.stringify(C.gastos)}
IMPREVISTOS QUE YA USA: ${JSON.stringify(C.imprevistos)}
OTROS INGRESOS QUE YA USA: ${JSON.stringify(C.ingresos)}

Responde SOLO con JSON válido, sin texto alrededor, con esta forma:
{"cuenta":"<id de CUENTAS a la que pertenece el documento, o \"\">","resumen":"<una frase corta en español>","movimientos":[{"fecha":"YYYY-MM-DD","desc":"<texto corto>","importe":12.34,"sentido":"entrada|salida","tipo":"gasto|devolucion|nomina|ingreso|interes|dividendo|venta|traspaso|redondeo|ignorar","destino":"<ver reglas>","retencion":0,"coste":0}]}

Reglas:
- importe siempre positivo, en euros, con punto decimal. sentido = "salida" si el dinero sale de la cuenta del documento y "entrada" si entra.
- gasto: pagos con tarjeta, recibos, Bizum enviados por un gasto. destino = id de GASTOS PRESUPUESTADOS que mejor encaje (p. ej. restaurantes, supermercado, gasolina); si no encaja ninguno, destino = "x:<nombre corto de imprevisto>" (reutiliza un nombre de IMPREVISTOS si encaja).
- devolucion: dinero que te devuelven por un gasto (Bizum recibido de amigos por una cena, reembolsos). destino = id del gasto al que corresponde.
- nomina: ingreso de la nómina. destino "".
- ingreso: otros ingresos. destino = "i:<nombre>".
- interes / dividendo: destino = id de PRODUCTOS que los paga. importe = bruto; retencion = lo retenido (0 si no aparece).
- venta: venta de un fondo/ETF/acción. importe = lo recibido; coste = lo que costó si aparece; retencion si aparece. destino = id del producto.
- traspaso: dinero entre cuentas propias. destino = id de la OTRA cuenta (de CUENTAS) si se reconoce, si no "".
- redondeo: "round up"/redondeos de tarjeta hacia inversión. destino "".
- ignorar: compras periódicas de planes de inversión automáticos, saveback, saldos, totales, comisiones ya incluidas, o líneas que no son movimientos.
- Si es un informe fiscal anual con totales (intereses, dividendos, ganancias), crea una línea por producto y tipo con el total del periodo y fecha = último día del periodo.
- No inventes movimientos. Si no hay ninguno, devuelve "movimientos":[].
${cut?'\n(El documento era largo y llega recortado.)':''}
DOCUMENTO «${file.name}»:
${txt||'(va en las imágenes adjuntas)'}`;
    const opts={modelTier:'default'};if(D.images.length)opts.images=D.images;
    const r=await _smp.json(prompt,opts);const mv=Array.isArray(r&&r.movimientos)?r.movimientos:[];
    const accs=ctas().map(c=>c.id).concat(C.cuentas.map(c=>c.id));IMP.acc=accs.includes(r.cuenta)?r.cuenta:'';IMP.resumen=String(r.resumen||'');
    const seen=new Set(S.impSeen||[]);
    IMP.rows=mv.map(x=>{const v=Math.abs(num(x.importe)),f=/^\d{4}-\d{2}-\d{2}$/.test(x.fecha||'')?x.fecha:hoy(),tp=IMPT.some(([k])=>k===x.tipo)?x.tipo:'ignorar',k=f+'|'+v.toFixed(2)+'|'+String(x.desc||'').slice(0,40);
      const otro=f.slice(0,4)!==String(S.anio),dup=seen.has(k);return {k,f,dir:x.sentido==='entrada'?'in':'out',desc:String(x.desc||'').slice(0,80),v,tipo:tp,dest:String(x.destino||''),ret:num(x.retencion),coste:num(x.coste),on:!otro&&!dup&&tp!=='ignorar'&&tp!=='traspaso',otro,dup}}).filter(x=>x.v>0);
    IMP.busy=false;impRender()}catch(e){IMP.busy=false;const c=e&&e.code;impStage('');$('impBody').innerHTML=`<p class="warn">${c==='not_granted'?'Necesito tu permiso para leer el documento con Claude.':c==='rate_limited'?'Has hecho muchas lecturas seguidas. Prueba en un rato.':esc((e&&e.message)||'No he podido leer el documento.')}</p>`}}
function impStage(t){$('impDlg').hidden=false;$('impBody').innerHTML=t?`<div class="impwait"><span class="spin"></span>${esc(t)}</div>`:'';$('impGo').hidden=true}
function impDestOpts(r){const C=impCtx(),o=(v,n)=>`<option value="${esc(v)}"${r.dest===v?' selected':''}>${esc(n)}</option>`;
  if(r.tipo==='gasto'||r.tipo==='devolucion'){const G={fijo:'Fijos',variable:'Variables','suscripción':'Suscripciones',anual:'Anuales'};let h=Object.entries(G).map(([g,t])=>{const a=C.gastos.filter(x=>x.grupo===g);return a.length?`<optgroup label="${t}">${a.map(x=>o(x.id,x.n)).join('')}</optgroup>`:''}).join('');
    const ims=new Set(C.imprevistos);if(r.dest.startsWith('x:'))ims.add(r.dest.slice(2));h+=`<optgroup label="Imprevistos">${[...ims].map(n=>o('x:'+n,n)).join('')}${o('xn','Nuevo imprevisto…')}</optgroup>`;return h}
  if(r.tipo==='ingreso'){const s=new Set(C.ingresos);if(r.dest.startsWith('i:'))s.add(r.dest.slice(2));return [...s].map(n=>o('i:'+n,n)).join('')+o('in','Nuevo ingreso…')}
  if(['interes','dividendo','venta'].includes(r.tipo))return o('','Elige producto…')+C.productos.map(x=>o(x.id,x.n)).join('')+o('pn','Otro (sin plataforma en la app)…');
  if(r.tipo==='traspaso')return o('','Elige la otra cuenta…')+C.cuentas.filter(x=>x.id!==IMP.acc).map(x=>o(x.id,x.n)).join('');return ''}
function impRender(){const R=IMP.rows,A=ctas(),n=R.filter(x=>x.on).length;$('impGo').hidden=!R.length;$('impGo').textContent=n?`Añadir ${n} ${n===1?'movimiento':'movimientos'}`:'Marca lo que quieras añadir';$('impGo').disabled=!n;
  if(!R.length){$('impBody').innerHTML=`<p class="note">No he encontrado movimientos en «${esc(IMP.file)}».</p>`;return}
  $('impBody').innerHTML=`${IMP.resumen?`<p class="impres">${esc(IMP.resumen)}</p>`:''}<label class="f">Cuenta del documento<select id="impAcc"><option value="">No tocar saldos</option>${A.map(c=>`<option value="${c.id}"${IMP.acc===c.id?' selected':''}>${esc(c.n)}</option>`).join('')}</select></label>
  <div class="impbar"><button class="add" data-impall="1">Marcar todo</button><button class="add" data-impall="0">Desmarcar todo</button></div>
  <div class="implist">${R.map((r,i)=>{const fx=['interes','dividendo','venta'].includes(r.tipo),dis=r.otro;return `<div class="improw${r.on?'':' off'}"><label class="impchk"><input type="checkbox" data-imp="${i}.on"${r.on?' checked':''}${dis?' disabled':''}></label><div class="impmain"><div class="impl1"><span class="impd">${esc(r.desc||'Sin concepto')}<small>${fecha(r.f)}${r.dup?' · ya importado':''}${r.otro?' · otro año, no se añade':''}</small></span><b>${eur(r.v,2)}</b></div>
    <div class="impl2"><select data-imp="${i}.tipo" aria-label="Tipo">${IMPT.map(([k,t])=>`<option value="${k}"${r.tipo===k?' selected':''}>${t}</option>`).join('')}</select>${r.tipo==='nomina'||r.tipo==='redondeo'||r.tipo==='ignorar'?'':`<select data-imp="${i}.dest" aria-label="Destino">${impDestOpts(r)}</select>`}${r.dest==='xn'||r.dest==='in'||r.dest==='pn'?`<input data-imp="${i}.nn" value="${esc(r.nn||r.desc)}" aria-label="Nombre">`:''}${fx?`<label class="impret"><span>Retención</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-imp="${i}.ret" value="${r.ret||''}" placeholder="0"></label>`:''}${r.tipo==='venta'?`<label class="impret"><span>Coste</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-imp="${i}.coste" value="${r.coste||''}" placeholder="0"></label>`:''}</div></div></div>`}).join('')}</div>
  <p class="note" style="margin:8px 0 0">Revisa antes de añadir. Los traspasos y lo que ya entra solo (aportaciones automáticas, cargos de suscripciones o cuotas) vienen desmarcados para no contarlos dos veces. Intereses, dividendos y ventas van a «Intereses y ventas» sin cambiar el saldo.</p>`}
function impApply(){const acc=IMP.acc,seen=new Set(S.impSeen||[]);let n=0,skip=0;
  IMP.rows.forEach(r=>{if(!r.on||r.otro)return;const m=+r.f.slice(5,7),v=Math.round(r.v*100)/100;S.presuLog[m]=S.presuLog[m]||{rows:{}};const L=S.presuLog[m];L.rows=L.rows||{};
    const nn=(r.nn||r.desc||'').trim()||'Imprevisto',addX=(arr,name,val)=>{const it=arr.find(x=>(x.n||'').toLowerCase()===name.toLowerCase());if(it)it.v=movs(it.v).concat([val]);else arr.push({n:name,v:[val]})};
    if(r.tipo==='gasto'||r.tipo==='devolucion'){const sg=r.tipo==='gasto'?1:-1;let key;if(r.dest.startsWith('r:')){const id=r.dest.slice(2);L.rows[id]=movs(L.rows[id]).concat([sg*v]);key=r.dest}else{const name=r.dest.startsWith('x:')?r.dest.slice(2):nn,rid=impRedirect(name);if(rid){L.rows[rid]=movs(L.rows[rid]).concat([sg*v]);key='r:'+rid}else{L.extra=L.extra||[];addX(L.extra,name,sg*v);key='x:'+name.toLowerCase()}}if(acc)ctaLink(m,key,sg*v,acc,-1)}
    else if(r.tipo==='nomina'){L.ing=v;if(acc){ctaUnlinkAll(m,'nom');ctaLink(m,'nom',v,acc,1)}}
    else if(r.tipo==='ingreso'){const name=r.dest.startsWith('i:')?r.dest.slice(2):nn;L.inc=L.inc||[];addX(L.inc,name,v);if(acc)ctaLink(m,'i:'+name.toLowerCase(),v,acc,1)}
    else if(['interes','dividendo','venta'].includes(r.tipo)&&r.dest==='pn'){S.rcm=S.rcm||[];S.rcm.push({id:uid(),tipo:r.tipo,pid:'',n:nn,f:r.f,v,c:r.tipo==='venta'?num(r.coste):0,com:0,ret:num(r.ret),upd:false})}
    else if(['interes','dividendo','venta'].includes(r.tipo)){const x=findProd(r.dest);if(!x){skip++;return}const pl=S.inv.find(p=>p.p.includes(x));S.rcm=S.rcm||[];S.rcm.push({id:uid(),tipo:r.tipo,pid:x.id,n:(pl&&pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n,f:r.f,v,c:r.tipo==='venta'?num(r.coste):0,com:0,ret:num(r.ret),upd:false})}
    else if(r.tipo==='traspaso'){if(!acc||!r.dest){skip++;return}const e=r.dir!=='in'?moveMoney(acc,r.dest,v):moveMoney(r.dest,acc,v);if(e){skip++;return}}
    else if(r.tipo==='redondeo'){const fi=(S.flujos||[]).findIndex(f=>f.k==='red');if(fi<0||!flujoAdd(fi,v,r.f)){skip++;return}}
    else return;seen.add(r.k);n++});
  S.impSeen=[...seen].slice(-3000);save();renderLists();render();if(typeof renderControl==='function')renderControl();$('impDlg').hidden=true;toast(`Añadidos ${n} movimientos`+(skip?` · ${skip} sin destino, no añadidos`:''))}
document.addEventListener('change',e=>{const t=e.target;if(t.id==='impFile'&&t.files&&t.files[0]){const f=t.files[0];t.value='';impRun(f);return}
  if(t.id==='impAcc'){IMP.acc=t.value;return}if(t.id==='bkFile'&&t.files&&t.files[0]){const f=t.files[0];t.value='';bkRead(f);return}
  if(t.dataset&&t.dataset.imp){const [i,k]=t.dataset.imp.split('.'),r=IMP.rows[+i];if(!r)return;if(k==='on')r.on=t.checked;else if(k==='ret'||k==='coste')r[k]=num(t.value);else if(k==='nn')r.nn=t.value;else{r[k]=t.value;if(k==='tipo'){r.dest='';if(r.tipo!=='ignorar'&&!r.otro)r.on=true;if(r.tipo==='ignorar')r.on=false}}if(k!=='nn'&&k!=='ret'&&k!=='coste')impRender();else{const b=$('impGo');const n=IMP.rows.filter(x=>x.on).length;b.textContent=`Añadir ${n} ${n===1?'movimiento':'movimientos'}`}}});
document.addEventListener('click',e=>{const t=e.target.closest('button,[data-impopen]');if(!t)return;
  if(t.dataset.impopen){$('sheet').hidden=true;$('impFile').click();return}
  if(t.dataset.impclose){if(!IMP.busy)$('impDlg').hidden=true;return}
  if(t.dataset.impall!==undefined){IMP.rows.forEach(r=>{if(!r.otro)r.on=t.dataset.impall==='1'&&r.tipo!=='ignorar'});impRender();return}
  if(t.id==='impGo'){impApply();return}
  if(t.id==='bkJson'||t.id==='bkCsv'){bkSave(t.id==='bkCsv');return}});
/* copia de seguridad */
function bkCsv(){const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"',L=[['Año','Mes','Tipo','Concepto','Importe']];const nm={};['fijos','variables','subs','anuales','ahorro'].forEach(k=>(S.presu[k]||[]).forEach(x=>nm[x.id]=x.n));(S.deudas||[]).forEach(d=>nm['deu_'+d.id]=d.n);aportRows().forEach(r=>nm[r.id]=r.n);
  const years=Object.keys(S.ejer||{});if(!years.includes(String(S.anio)))years.push(String(S.anio));years.sort().forEach(y=>{const PL=String(y)===String(S.anio)?S.presuLog:((S.ejer[y]||{}).presuLog||{});Object.keys(PL||{}).sort((a,b)=>a-b).forEach(m=>{const Lm=PL[m]||{};if(!(Lm.ing===undefined||Lm.ing===''))L.push([y,m,'Ingreso','Nómina',num(Lm.ing)]);(Lm.inc||[]).forEach(e=>movs(e.v).forEach(v=>L.push([y,m,'Ingreso',e.n,num(v)])));Object.entries(Lm.rows||{}).forEach(([id,val])=>movs(val).forEach(v=>L.push([y,m,id.startsWith('ap_')||id.startsWith('fl_')?'Ahorro/inversión':'Gasto',nm[id]||id,num(v)])));(Lm.extra||[]).forEach(e=>movs(e.v).forEach(v=>L.push([y,m,'Imprevisto',e.n,num(v)])))})});
  (S.rcm||[]).forEach(x=>L.push([x.f.slice(0,4),+x.f.slice(5,7),x.tipo==='venta'?'Venta':x.tipo==='dividendo'?'Dividendo':'Interés',x.n,num(x.v)]));
  return '﻿'+L.map(r=>r.map((c,i)=>i===4&&typeof c==='number'?String(c).replace('.',','):q(c)).join(';')).join('\r\n')}
async function bkSave(csv){const m=$('bkMsg');if(!_dl){m.textContent='Las descargas no están disponibles en esta vista.';return}S.ejer=S.ejer||{};S.ejer[S.anio]=pickYear();
  const prevE=S.lastExport;if(!csv)S.lastExport=hoy();const data=csv?bkCsv():JSON.stringify({app:'mi-presupuesto',v:1,fecha:new Date().toISOString(),datos:bkClean()},null,1);
  try{await _dl.save({filename:(csv?'mis-movimientos-':'mi-presupuesto-copia-')+hoy()+(csv?'.csv':'.json'),data:new TextEncoder().encode(data).buffer});if(!csv){save();try{renderTips(calc())}catch(e){}}m.textContent=csv?'Movimientos descargados (se abre en Excel o Numbers).':'Copia descargada. Guárdala en un sitio seguro: tiene todos tus datos.'}catch(e){if(!csv){if(prevE)S.lastExport=prevE;else delete S.lastExport}m.textContent=e&&e.code==='declined'?'Descarga cancelada.':'No se pudo descargar.'}}
/* Copia limpia: todo el estado, sin marcas internas de sincronización ni formularios a medias */
function bkClean(){const o=JSON.parse(JSON.stringify(S));['_t','_synced','_fresh','rcmF','autoLogAll','cuadOpen'].forEach(k=>delete o[k]);return o}
let _bk=null;
async function bkRead(f){const m=$('bkMsg');try{const o=JSON.parse(await f.text());const d=o&&o.app==='mi-presupuesto'?o.datos:o;if(!d||!d.nomina||!d.inv)throw 0;_bk=d;m.innerHTML=`Copia del ${esc(o.fecha?fecha(o.fecha.slice(0,10)):'fecha desconocida')}. Si la restauras, <b>sustituye todo</b> lo que hay ahora en la app. <button class="btn" id="bkOk" style="margin-top:8px;background:var(--bad)">Restaurar esta copia</button>`}catch(e){_bk=null;m.textContent='Ese archivo no es una copia de esta app.'}}
document.addEventListener('click',e=>{if(e.target.id==='bkOk'&&_bk){S=_bk;_bk=null;S._t=Date.now();migrateAll();save();if(window.renderLists)renderLists();render();$('bkMsg').textContent='Copia restaurada.';toast('Copia restaurada')}});

function impNorm(n){return String(n||'').trim().toLowerCase()}
function promoImp(){const now=new Date();if(+S.anio!==now.getFullYear())return false;const cm=now.getMonth()+1,d0=desdeMes(),no=new Set((S.impNo||[]).map(impNorm)),cnt={};
  for(let m=Math.max(d0,cm-5);m<=cm;m++){const L=(S.presuLog||{})[m];if(!L)continue;const seen=new Set();(L.extra||[]).forEach(e=>{const k=impNorm(e.n);if(!k||seen.has(k)||!(rowReal(e.v)>0))return;seen.add(k);(cnt[k]=cnt[k]||{n:String(e.n).trim(),c:0}).c++})}
  let ch=false;Object.entries(cnt).forEach(([k,o])=>{if(o.c<2||no.has(k))return;let row=(S.presu.variables||[]).find(x=>impNorm(x.n)===k);
    if(!row){row={id:uid(),n:o.n,v:0,promo:true};S.presu.variables.push(row);(S._promoNew=S._promoNew||[]).push(o.n)}
    Object.entries(S.presuLog||{}).forEach(([m,L])=>{if(!L.extra)return;const i=L.extra.findIndex(e=>impNorm(e.n)===k);if(i<0)return;const e=L.extra.splice(i,1)[0];L.rows=L.rows||{};L.rows[row.id]=movs(L.rows[row.id]).concat(movs(e.v));(S.ctaMov||[]).forEach(c=>{if(c.ym===ymOf(+m)&&c.k==='x:'+k)c.k='r:'+row.id})});ch=true});
  if(S._promoNew&&S._promoNew.length){const n=S._promoNew;delete S._promoNew;setTimeout(()=>toast(`Pasado a gastos variables: ${n.join(', ')} (se repite cada mes)`),300)}return ch}
function impRedirect(name){const k=impNorm(name),r=(S.presu.variables||[]).find(x=>x.promo&&impNorm(x.n)===k);return r?r.id:null}
function unpromo(i){const x=S.presu.variables[i];if(!x)return;const k=impNorm(x.n);Object.entries(S.presuLog||{}).forEach(([m,L])=>{const v=L.rows&&L.rows[x.id];if(v===undefined)return;delete L.rows[x.id];if(!movs(v).length)return;L.extra=L.extra||[];L.extra.push({n:x.n,v:movs(v)});(S.ctaMov||[]).forEach(c=>{if(c.ym===ymOf(+m)&&c.k==='r:'+x.id)c.k='x:'+k})});S.presu.variables.splice(i,1);S.impNo=(S.impNo||[]).concat([x.n]);save();renderLists();render();toast(x.n+' vuelve a imprevistos')}
/* reparto de tarjetas en columnas, en orden y equilibrado */
const LAY={n:0,ro:null,t:0};
function layCols(){const W=innerWidth,n=W>=1750?3:W>=1100?2:1,ae=document.activeElement;
  document.querySelectorAll('main>section').forEach(sec=>{if(!sec._items){sec._items=[...sec.children].filter(el=>!el.classList.contains('kpis')&&el.id!=='kpis')}
    const items=sec._items;let cols=sec.querySelector(':scope>.cols');
    if(n===1){if(cols){if(ae&&cols.contains(ae)&&sec.classList.contains('on'))return;items.forEach(it=>sec.appendChild(it));cols.remove()}return}
    if(!sec.classList.contains('on')&&cols&&cols.children.length===n)return;
    if(!cols||cols.children.length!==n){if(cols){items.forEach(it=>sec.appendChild(it));cols.remove()}cols=document.createElement('div');cols.className='cols';cols.style.setProperty('--n',n);for(let i=0;i<n;i++){const c=document.createElement('div');c.className='col';cols.appendChild(c)}sec.appendChild(cols)}
    const C=[...cols.children],h=new Array(n).fill(0),want=[];items.forEach(it=>{const vis=it.offsetParent!==null||getComputedStyle(it).display!=='none';const hint=it.dataset.col;let k;if(hint!==undefined)k=Math.min(+hint,n-1);else{k=0;for(let i=1;i<n;i++)if(h[i]<h[k]-1)k=i}want.push(k);if(vis)h[k]+=it.offsetHeight+16});
    if(ae&&sec.contains(ae)&&items.some((it,i)=>it.contains(ae)&&it.parentElement!==C[want[i]]))return;
    items.forEach((it,i)=>{const col=C[want[i]];const prev=items.slice(0,i).filter((x,j)=>want[j]===want[i]).pop();const ref=prev?prev.nextSibling:col.firstChild;if(it.parentElement!==col||it.previousSibling!==(prev||null))col.insertBefore(it,ref)})});
  if(!LAY.ro&&window.ResizeObserver){LAY.ro=new ResizeObserver(()=>{clearTimeout(LAY.t);LAY.t=setTimeout(layCols,120)});document.querySelectorAll('main>section').forEach(sec=>(sec._items||[]).forEach(it=>LAY.ro.observe(it)))}}
addEventListener('resize',()=>{clearTimeout(LAY.t);LAY.t=setTimeout(layCols,80)});
setTimeout(layCols,0);addEventListener('load',()=>setTimeout(layCols,50));
document.addEventListener('click',e=>{if(e.target.closest('nav button'))setTimeout(layCols,30)});
/* ===== Declaración de la Renta del año fiscal anterior ===== */
const fyOf=()=>String(+S.anio-1);
function declD(fy){S.decl=S.decl||{};return S.decl[fy]||(S.decl[fy]={docs:[],trab:null,ah:[],ded:{}})}
function withYear(fy,fn){const d=declHayApp(fy)?(S.ejer||{})[fy]:null,cur={};YKEYS.forEach(k=>cur[k]=S[k]);const tieneApp=!!d;
  try{YKEYS.forEach(k=>{S[k]=d&&d[k]!==undefined?clone(d[k]):(cur[k]===undefined?undefined:clone(cur[k]))});
    if(!d){S.presu=Object.assign(clone(S.presu||{}),{fijos:[],variables:[],anuales:[],subs:[],ahorro:[],extras:[]});S.presuLog={};S.ded=Object.assign(clone(S.ded||{}),{fix:{}});S.dedExtra=[];S.rcm=[];S.cobee=Object.assign(clone(S.cobee||{}),{restaurante:0,transporte:0,seguro:0,guarderia:0,formacion:0})}
    return fn(tieneApp)}finally{YKEYS.forEach(k=>{if(cur[k]===undefined)delete S[k];else S[k]=cur[k]})}}
/* Base del ahorro. Integra intereses/dividendos (RC) y ganancias/pérdidas (GP) por separado; el saldo negativo de uno compensa el positivo del otro hasta el 25 %.
   prev = pérdidas de los 4 años anteriores aún sin usar [{y,gp,rc}] (más antiguas primero): primero con su mismo tipo y luego con el otro, dentro del mismo 25 %. */
function ahCalcL(L,prev){let GP=0,RC=0,ret=0;L.forEach(x=>{if(x.tipo==='venta')GP+=rcmGan(x);else RC+=rcmGan(x);ret+=num(x.ret)});
  let g=GP,r=RC,comp=0,pGP=0,pRC=0,usR=0,usG=0;const capR=0.25*Math.max(0,RC),capG=0.25*Math.max(0,GP);
  if(g<0&&r>=0){comp=Math.min(-g,capR);r-=comp;usR=comp;pGP=-g-comp;g=0}else if(r<0&&g>=0){comp=Math.min(-r,capG);g-=comp;usG=comp;pRC=-r-comp;r=0}else if(g<0&&r<0){pGP=-g;pRC=-r;g=0;r=0}
  let usado=0,disp=0;const rest=[];(prev||[]).forEach(q=>{let a=Math.max(0,num(q.gp)),b=Math.max(0,num(q.rc)),u;disp+=a+b;
    u=Math.min(a,g);g-=u;a-=u;usado+=u;u=Math.min(a,r,Math.max(0,capR-usR));r-=u;usR+=u;a-=u;usado+=u;
    u=Math.min(b,r);r-=u;b-=u;usado+=u;u=Math.min(b,g,Math.max(0,capG-usG));g-=u;usG+=u;b-=u;usado+=u;
    if(a>0.004||b>0.004)rest.push({y:q.y,gp:a,rc:b})});
  const r2=v=>Math.round(v*100)/100,base=Math.max(0,g+r),cuota=escAh(base);
  return {GP,RC,base,comp,pend:r2(pGP+pRC),pGP:r2(pGP),pRC:r2(pRC),usado:r2(usado),disp:r2(disp),rest,cuota,ret,res:ret-cuota}}
/* Líneas del ahorro de un ejercicio: lo apuntado en la app ese año + lo de los documentos de la Renta */
function ahLinesY(y){y=String(y);const D=((S.decl||{})[y])||{ah:[]},dah=D.ah||[],rc=y===String(S.anio)?(S.rcm||[]):(((S.ejer||{})[y]||{}).rcm||[]);
  const docPids=new Set(dah.filter(x=>x.pid).map(x=>x.pid)),appL=rc.filter(x=>!(x.pid&&docPids.has(x.pid)));return {L:appL.concat(dah),appN:appL.length,docN:dah.length,sust:rc.length-appL.length}}
/* Pérdidas de los 4 ejercicios anteriores a y que aún se pueden compensar en y */
function ahAvail(y,memo){y=+y;memo=memo||{};const after=z=>{if(memo[z])return memo[z];let o=[];if(z>=2015){const av=ahAvail(z,memo),X=ahLinesY(z);
    if(X.L.length){const A=ahCalcL(X.L,av);o=A.rest.slice();if(A.pGP>0.004||A.pRC>0.004)o.push({y:z,gp:A.pGP,rc:A.pRC})}
    else{o=av.slice();const m=(S.ahPend||{})[z];if(m&&(num(m.gp)>0||num(m.rc)>0))o.push({y:z,gp:num(m.gp),rc:num(m.rc)})}}return memo[z]=o};
  return y>2015?after(y-1).filter(q=>q.y>=y-4):[]}
function declHayApp(fy){const d=(S.ejer||{})[fy];return !!d&&Object.values(d.presuLog||{}).some(L=>L&&((L.ing!==undefined&&L.ing!=='')||Object.keys(L.rows||{}).length>0))}
function declCalc(fy){const D=declD(fy),hayApp=declHayApp(fy);if(!hayApp&&!D.trab&&!D.ah.length)return null;
  return withYear(fy,()=>{const fx=S.ded.fix=S.ded.fix||{};if(!hayApp)fx.plan=0;Object.entries(D.ded||{}).forEach(([k,v])=>{if(num(v)>0)fx[k]=num(v)});
    const A0=ahCalcL(ahLinesY(fy).L,ahAvail(fy));_ahOv=A0.base;try{
    const R=calc();let T=R.T,ret=R.retAnual,ss=R.ssAnual,integ=T.integros,fuenteT='app';
    if(D.trab&&num(D.trab.integ)>0){integ=num(D.trab.integ);ss=num(D.trab.ss)||R.ssAnual;T=irpf(integ,0,ss,R.planAp,num(S.ded.planEmpresa));ret=num(D.trab.ret);fuenteT='doc'}
    else if(!hayApp)return null;
    const X=ahLinesY(fy),appL={length:X.appN},sust=X.sust,L=X.L,A=ahCalcL(L,ahAvail(fy));
    const DC=dedCalc();return {fy,R,T,integ,ss,ret,fuenteT,A,L,appN:appL.length,docN:D.ah.length,sust,DC,res:(ret-T.cuota)+A.res,hayApp}}finally{_ahOv=null}})}
function renderDecl(){const el=$('declBody');if(!el)return;const fy=fyOf(),D=declD(fy),C=declCalc(fy),e=eur2;
  $('declTit').textContent='Declaración de la Renta '+fy;$('declSub').textContent=`Ejercicio ${fy}. Se presenta entre abril y junio de ${+fy+1}.`;
  $('declHero').innerHTML=C?`<div class="dlh ${C.res>=0?'ok':'ko'}"><span>${Math.abs(C.res)<1?'Te saldría a cero':C.res>0?'Te devolverán':'Tendrás que pagar'}</span><b>${eur(Math.abs(C.res))}</b><small>Con ${D.docs.length?D.docs.length+(D.docs.length===1?' documento':' documentos')+' y ':''}lo que apuntaste en la app${C.hayApp?'':' (no hay datos de la app de '+fy+')'}</small></div>`:`<p class="note" style="margin:0">Aún no hay nada de ${fy}: ni datos en la app ni documentos. Sube el certificado de retenciones de tu empresa y los informes fiscales de tus bancos cuando te lleguen (enero–marzo de ${+fy+1}).</p>`;
  $('declDocs').innerHTML=D.docs.length?D.docs.map((d,i)=>`<div class="row rowlk"><span class="lkname">${esc(d.n)} <span class="lk">${esc(d.kind)}${d.ent?' · '+esc(d.ent):''} · ${esc(d.res||'')}</span></span><span class="lkv">${fecha(d.f)}</span><button class="x" data-decldoc="${i}" aria-label="Quitar">×</button></div>`).join(''):'<p class="note" style="margin:0">Todavía no has subido documentos de este ejercicio.</p>';
  if(!C){const av=ahAvail(fy),t=av.reduce((a,q)=>a+q.gp+q.rc,0);el.innerHTML=(t>0.004?`<p class="note">Pérdidas de años anteriores que puedes compensar: <b>${e(t)}</b>.</p>`:'')+`<p class="note emp">Aquí verás el resultado paso a paso (trabajo, ahorro y deducciones) en cuanto haya algo de ${fy}: tu nómina y gastos apuntados en la app, o un documento subido (certificado de retenciones, informes fiscales de tus bancos).</p>`;return}
  {S.ahPend=S.ahPend||{};const o=S.ahPend[fy],nv=C.A.pGP>0.004||C.A.pRC>0.004?{gp:C.A.pGP,rc:C.A.pRC}:null;if(JSON.stringify(o||null)!==JSON.stringify(nv)){if(nv)S.ahPend[fy]=nv;else delete S.ahPend[fy];persist()}}
  const r=(l,a,b,bold)=>`<tr${bold?' class="tot"':''}><td>${l}</td><td>${a}</td></tr>`;
  el.innerHTML=`<h3>Trabajo (tu nómina)</h3><table class="bal">${r('Rendimientos íntegros'+Q('Todo lo que ganas con el trabajo antes de quitar nada: tu sueldo bruto más lo que te dan en especie.'),e(C.integ))}${r('Seguridad Social',e(C.ss))}${r('Base liquidable'+Q('Lo que queda de tus ingresos después de restar gastos y reducciones. Sobre esta cifra se aplican los tramos del IRPF.'),e(C.T.bl))}${r('Cuota (IRPF que te corresponde)',e(C.T.cuota))}${r('Retenciones de tu nómina',e(C.ret))}${r(C.ret-C.T.cuota>=0?'Por el trabajo, a devolver':'Por el trabajo, a pagar',e(Math.abs(C.ret-C.T.cuota)),1)}</table><p class="note">${C.fuenteT==='doc'?'Sacado del certificado de retenciones de tu empresa.':'Calculado con lo que tienes en la app. Cuando subas el certificado de retenciones de tu empresa, se usarán sus cifras.'}</p>
  <h3>Ahorro (intereses, dividendos y ventas)</h3><table class="bal">${r('Intereses y dividendos',e(C.A.RC))}${r('Ganancias o pérdidas por ventas',e(C.A.GP))}${C.A.comp?r('Compensado',e(C.A.comp)):''}${C.A.disp>0.004?r('Pérdidas de años anteriores que puedes compensar',e(C.A.disp))+r('Compensadas este año',e(C.A.usado)):''}${r('Base del ahorro',e(C.A.base))}${r('Impuesto',e(C.A.cuota))}${r('Ya retenido',e(C.A.ret))}${r(C.A.res>=0?'Por el ahorro, a devolver':'Por el ahorro, a pagar',e(Math.abs(C.A.res)),1)}</table><p class="note">${C.docN} ${C.docN===1?'línea':'líneas'} de documentos y ${C.appN} apuntadas en la app.${C.sust?` ${C.sust} apuntes de la app no se cuentan porque el documento ya trae ese producto.`:''}${C.A.pend?` Pérdidas de ${fy} que podrás compensar en los 4 años siguientes: ${e(C.A.pend)}.`:''}${C.A.rest.length?` De años anteriores te quedan ${e(C.A.rest.reduce((t,q)=>t+q.gp+q.rc,0))} sin usar (cada pérdida caduca a los 4 años).`:''}</p>
  <h3>Deducciones y reducciones aplicadas</h3><table class="bal">${C.T.redPlan?r('Plan de pensiones (reduce la base)',e(C.T.redPlan)):''}${C.T.dDon?r('Donativos',e(C.T.dDon)):''}${C.T.dGym?r('Gimnasio y deporte (Andalucía)',e(C.T.dGym)):''}${C.T.dAlq?r('Alquiler (Andalucía)',e(C.T.dAlq)):''}${C.T.dVet?r('Veterinario (Andalucía)',e(C.T.dVet)):''}${C.T.dSmi?r('Por salario mínimo',e(C.T.dSmi)):''}${!(C.T.redPlan||C.T.dDon||C.T.dGym||C.T.dAlq||C.T.dVet||C.T.dSmi)?'<tr><td colspan="2" style="color:var(--muted)">Ninguna</td></tr>':''}</table>
  <p class="note">Estimación con la normativa de ${fy}. Compárala con el borrador de Hacienda: si algo no cuadra, suele faltar un documento.</p>`}
function renderDeclKpi(){let el=$('declKpi');const K=$('kpis');if(!K)return;if(!el||el.parentElement!==K){el=document.createElement('div');el.className='kpi';el.id='declKpi';K.appendChild(el)}const fy=fyOf(),C=declCalc(fy);if(!C){el.hidden=true;return}el.hidden=false;
  el.innerHTML=`<div class="l">Renta ${fy}</div><div class="v ${C.res>=0?'pos':'neg'}">${eur(Math.abs(C.res))}</div><div class="n">${Math.abs(C.res)<1?'Sale a cero':C.res>0?'Te devolverán':'Tendrás que pagar'} · ${declD(fy).docs.length?'con documentos':'según la app'}</div>`}
let DCL=null;
async function declRun(file){if(!_smp){$('declMsg').textContent='Leer documentos solo funciona dentro de Claude.';return}const fy=fyOf();$('declDlg').hidden=false;$('declDlgBody').innerHTML='<div class="impwait"><span class="spin"></span>Leyendo el documento…</div>';$('declGo').hidden=true;
  try{const D=await impText(file);let txt=D.text;if(txt.length>60000)txt=txt.slice(0,60000);if(!txt&&!D.images.length)throw new Error('No he podido leer nada en el documento.');
    $('declDlgBody').innerHTML='<div class="impwait"><span class="spin"></span>Buscando los datos fiscales…</div>';
    const prods=[];S.inv.forEach(pl=>pl.p.forEach(x=>prods.push({id:x.id,n:(pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n})));
    const prompt=`Eres un asistente fiscal para la declaración de la Renta en España (residente en Andalucía). Lee el documento y extrae SOLO los datos fiscales que contenga. Ejercicio que se analiza: ${fy}.
PRODUCTOS DEL USUARIO (usa estos ids si encajan): ${JSON.stringify(prods)}
Responde SOLO con JSON válido:
{"tipo":"certificado_retenciones|informe_fiscal|donativo|plan_pensiones|otro","ejercicio":${fy},"entidad":"<nombre corto>","resumen":"<una frase en español>",
 "trabajo":{"integros":0,"retenciones":0,"ss":0},
 "ahorro":[{"tipo":"interes|dividendo|venta","producto":"<id o ''>","n":"<texto corto>","importe":0,"coste":0,"retencion":0}],
 "donativos":0,"plan":0}
Reglas: importes en euros con punto decimal. trabajo solo si es un certificado de retenciones o la nómina de diciembre con acumulados del año: integros = rendimientos íntegros dinerarios + en especie (sin ingresos a cuenta), retenciones = retenciones e ingresos a cuenta practicados, ss = cotizaciones a la Seguridad Social (gastos deducibles); si no aplica, pon 0. ahorro: una línea por producto y tipo con totales del ejercicio; en interes/dividendo importe = bruto; en venta importe = valor de transmisión/reembolso y coste = valor de adquisición (si solo aparece la ganancia, importe = ganancia y coste = 0). donativos = total donado en el ejercicio; plan = aportaciones del titular a planes de pensiones. Pon ejercicio = el año al que se refieren los datos. No inventes datos.
DOCUMENTO «${file.name}»:
${txt||'(va en las imágenes adjuntas)'}`;
    const opts={modelTier:'default'};if(D.images.length)opts.images=D.images;const r=await _smp.json(prompt,opts);
    DCL={file:file.name,r,fy:String(num(r&&r.ejercicio)||fy),ah:(Array.isArray(r&&r.ahorro)?r.ahorro:[]).filter(x=>num(x.importe)).map(x=>({tipo:['interes','dividendo','venta'].includes(x.tipo)?x.tipo:'interes',pid:prods.some(p=>p.id===x.producto)?x.producto:'',n:String(x.n||'').slice(0,60),v:num(x.importe),c:num(x.coste),ret:num(x.retencion),on:true}))};declDlgRender()}
  catch(e){const c=e&&e.code;$('declDlgBody').innerHTML=`<p class="warn">${c==='not_granted'?'Necesito tu permiso para leer el documento con Claude.':c==='rate_limited'?'Has hecho muchas lecturas seguidas. Prueba en un rato.':esc((e&&e.message)||'No he podido leer el documento.')}</p>`}}
function declDlgRender(){const r=DCL.r||{},t=r.trabajo||{},po=sel=>'<option value="">Otro (no está en la app)</option>'+S.inv.map(pl=>pl.p.map(x=>`<option value="${x.id}"${sel===x.id?' selected':''}>${esc((pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n)}</option>`).join('')).join('');
  const hasT=num(t.integros)>0,n=(hasT?1:0)+DCL.ah.filter(x=>x.on).length+(num(r.donativos)>0?1:0)+(num(r.plan)>0?1:0);
  $('declDlgBody').innerHTML=`${r.resumen?`<p class="impres">${esc(r.resumen)}</p>`:''}<label class="f">Ejercicio<select id="declFy">${[+fyOf()-1,+fyOf(),+fyOf()+1].map(y=>`<option${String(y)===DCL.fy?' selected':''}>${y}</option>`).join('')}</select></label>
   ${hasT?`<h3>Trabajo</h3><table class="bal"><tr><td>Íntegros</td><td>${eur2(num(t.integros))}</td></tr><tr><td>Retenciones</td><td>${eur2(num(t.retenciones))}</td></tr><tr><td>Seguridad Social</td><td>${eur2(num(t.ss))}</td></tr></table>`:''}
   ${DCL.ah.length?`<h3>Ahorro</h3>${DCL.ah.map((x,i)=>`<div class="improw"><label class="impchk"><input type="checkbox" data-dcl="${i}.on"${x.on?' checked':''}></label><div class="impmain"><div class="impl1"><span class="impd">${esc(x.n||x.tipo)}<small>${x.tipo==='venta'?'Venta'+(x.c?' · costó '+eur2(x.c):''):x.tipo==='dividendo'?'Dividendos':'Intereses'}${x.ret?' · retenido '+eur2(x.ret):''}</small></span><b>${eur2(x.v)}</b></div><div class="impl2"><select data-dcl="${i}.pid" aria-label="Producto">${po(x.pid)}</select></div></div></div>`).join('')}`:''}
   ${num(r.donativos)>0?`<h3>Donativos</h3><p class="note" style="margin:0">${eur2(num(r.donativos))}</p>`:''}${num(r.plan)>0?`<h3>Plan de pensiones</h3><p class="note" style="margin:0">${eur2(num(r.plan))} aportados</p>`:''}
   ${n?'':'<p class="note">No he encontrado datos fiscales en este documento.</p>'}`;
  $('declGo').hidden=!n;$('declGo').textContent='Añadir a la Renta '+DCL.fy}
function declApply(){const r=DCL.r||{},t=r.trabajo||{},fy=DCL.fy,D=declD(fy),id=uid();const parts=[];
  if(num(t.integros)>0){D.trab={integ:num(t.integros),ret:num(t.retenciones),ss:num(t.ss),doc:id};parts.push('trabajo')}
  DCL.ah.filter(x=>x.on).forEach(x=>{const p=x.pid&&findProd(x.pid),pl=p&&S.inv.find(q=>q.p.includes(p));D.ah.push({id:uid(),doc:id,tipo:x.tipo,pid:x.pid,n:p?(pl&&pl.nombre&&pl.nombre!==p.n?pl.nombre+' · ':'')+p.n:(x.n||'Sin producto'),f:fy+'-12-31',v:x.v,c:x.c,com:0,ret:x.ret})});if(DCL.ah.some(x=>x.on))parts.push('ahorro');
  if(num(r.donativos)>0){D.ded.don=num(D.ded.don)+num(r.donativos);(D.dedDoc=D.dedDoc||[]).push({doc:id,k:'don',v:num(r.donativos)});parts.push('donativos')}
  if(num(r.plan)>0){D.ded.plan=num(D.ded.plan)+num(r.plan);(D.dedDoc=D.dedDoc||[]).push({doc:id,k:'plan',v:num(r.plan)});parts.push('plan de pensiones')}
  const K={certificado_retenciones:'Certificado de retenciones',informe_fiscal:'Informe fiscal',donativo:'Certificado de donativos',plan_pensiones:'Plan de pensiones'};
  D.docs.push({id,n:DCL.file,kind:K[r.tipo]||'Documento',ent:String(r.entidad||'').slice(0,40),res:parts.join(', '),f:hoy()});
  save();$('declDlg').hidden=true;renderDecl();renderDeclKpi();toast('Añadido a la Renta '+fy+(fy!==fyOf()?' (lo verás en la vista de '+(+fy+1)+')':''))}
function declDelDoc(i){const fy=fyOf(),D=declD(fy),d=D.docs[i];if(!d)return;if(D.trab&&D.trab.doc===d.id)D.trab=null;D.ah=D.ah.filter(x=>x.doc!==d.id);(D.dedDoc||[]).filter(x=>x.doc===d.id).forEach(x=>{D.ded[x.k]=Math.max(0,num(D.ded[x.k])-x.v);if(!D.ded[x.k])delete D.ded[x.k]});D.dedDoc=(D.dedDoc||[]).filter(x=>x.doc!==d.id);D.docs.splice(i,1);save();renderDecl();renderDeclKpi()}
document.addEventListener('change',e=>{const t=e.target;if(t.id==='declFile'&&t.files&&t.files[0]){const f=t.files[0];t.value='';declRun(f);return}
  if(t.id==='declFy'&&DCL){DCL.fy=t.value;$('declGo').textContent='Añadir a la Renta '+DCL.fy;return}
  if(t.dataset&&t.dataset.dcl&&DCL){const [i,k]=t.dataset.dcl.split('.');DCL.ah[+i][k]=k==='on'?t.checked:t.value;if(k==='on')declDlgRender()}});
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;if(t.id==='declBtn'){$('declFile').click();return}if(t.dataset.declclose!==undefined){$('declDlg').hidden=true;return}if(t.id==='declGo'){declApply();return}if(t.dataset.decldoc!==undefined){if(t.dataset.sure){declDelDoc(+t.dataset.decldoc)}else{t.dataset.sure=1;t.textContent='¿Quitar?';t.style.width='auto';t.style.padding='0 8px'}return}});

document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.amdeu){SH._am=1;SH.deu=t.dataset.amdeu;SH.t='tras';SH.amModo='plazo';const f=$('fab');if(f)f.click();setTimeout(()=>{if(SH.t!=='tras'){SH.t='tras'}const b=document.querySelector('[data-sht="tras"]');if(b&&!b.classList.contains('on'))b.click();setTimeout(()=>{const s=$('shTo');if(s){s.value='deu:'+t.dataset.amdeu;s.dispatchEvent(new Event('change',{bubbles:true}))}},30)},60);return}
  if(t.dataset.ammodo){SH.amModo=t.dataset.ammodo;document.querySelectorAll('#shAmModo button').forEach(b=>b.classList.toggle('on',b===t));amInfo();return}
  if(t.dataset.desam){if(t.dataset.sure){desAmortizar(t.dataset.desam)}else{t.dataset.sure=1;t.textContent='¿Deshacer?';t.style.width='auto';t.style.padding='0 8px'}return}});
document.addEventListener('change',e=>{if(e.target.id==='shTo'){const v=e.target.value;SH.deu=v.startsWith('deu:')?v.slice(4):'';const b=$('shAm');if(b)b.hidden=!SH.deu;const ci=$('shAmCom');if(ci&&SH.deu)ci.value=amComDef(SH.deu);const n=$('shTrNote');if(n)n.textContent=SH.deu?'Amortizar no es un gasto: baja el saldo de la cuenta y lo que debes.':'No cuenta como gasto ni como aportación: solo mueve el saldo de una cuenta a otra.';amInfo()}});
document.addEventListener('input',e=>{if((e.target.id==='shV'||e.target.id==='shAmCom')&&SH.deu)amInfo();if(e.target.id==='shV')redUpd()});
document.addEventListener('change',e=>{if(e.target.id==='shA')redUpd()});
document.addEventListener('click',e=>{if(e.target.closest('#fab,#fab2,.hadd2')){if(!SH._am)SH.deu='';SH._am=0}},true);
/* registro de movimientos automáticos */
function chgName(id){if(id.startsWith('deu_')){const d=(S.deudas||[]).concat(S.deudasFin||[]).find(q=>'deu_'+q.id===id);return d?'Cuota · '+d.n:'Cuota'}const x=(S.presu.subs||[]).find(q=>q.id===id);return x?'Suscripción · '+x.n:'Cargo'}
function autoLog(o){balJournal('Automático · '+(o.k==='chg'?(o.n||'cargo'):o.k==='tra'?'traspaso':'aportación'+(o.to?' a '+pName(o.to):'')));S.autoLog=S.autoLog||[];S.autoLog.unshift(Object.assign({id:uid(),f:hoy(),ts:Date.now()},o));if(S.autoLog.length>300)S.autoLog.length=300}
function pName(id){const p=id&&findProd(id);if(!p)return '';const pl=S.inv.find(q=>q.p.includes(p));return (pl&&pl.nombre&&pl.nombre!==p.n?pl.nombre+' · ':'')+p.n}
function undoAuto(id){const x=(S.autoLog||[]).find(q=>q.id===id);if(!x||x.undo)return;_why='Deshecho · movimiento automático';const r2=v=>Math.round(v*100)/100,a=findProd(x.from),b=findProd(x.to);
  if(x.k==='ap'){const vt=x.vt!=null?num(x.vt):x.v;if(a)a.s=r2(num(a.s)+x.v);if(b){if(isSaldo(b))b.s=r2(num(b.s)-vt);else{b.a=r2(num(b.a)-vt);b.s=r2(num(b.s)-vt)}}const L=S.aportLed[x.key];S.aportLed[x.key]=Object.assign({},L||{},{v:r2(num(L&&L.v)-x.v),lock:true})}
  else if(x.k==='chg'){if(a)a.s=r2(num(a.s)+x.v);if(x.dprev&&x.did){const dd=(S.deudas||[]).find(q=>q.id===x.did);if(dd){dd.pend=x.dprev.pend;dd.fecha=x.dprev.fecha}}else if(/\|deu_/.test(x.key||'')&&x.v>0){const dd=(S.deudas||[]).find(q=>'deu_'+q.id===x.key.split('|')[1]);if(dd&&num(dd.pend)&&!cobrosEntre(dd)){const i=num(dd.tin)/1200;dd.pend=r2((num(dd.pend)+x.v)/(1+i))}}const L=S.chgLed[x.key];S.chgLed[x.key]=Object.assign({},L||{},{v:r2(num(L&&L.v)-x.v),lock:true});if(x.red&&redTake(x.red.id))S.chgLed[x.key].r=r2(num(S.chgLed[x.key].r)-num(x.red.v))}
  else if(x.k==='tra'){if(a)a.s=r2(num(a.s)+x.v);if(b)b.s=r2(num(b.s)-x.v)}
  x.undo=hoy();save();renderLists();render();toast('Movimiento deshecho: ya no se volverá a aplicar este mes')}
function renderMov(){const el=$('mvList');if(!el)return;const L=S.movLog||[],A=$('mvAcc'),M=$('mvMes');
  {const ym=hoy().slice(0,7),n=L.filter(x=>(x.f||x.ym+'-00').startsWith(ym)).length,op=!!S.mvOpen;
   $('mvHead').innerHTML=`<div class="mvhd"><span class="note" style="margin:0">${n?`${n} ${n===1?'cambio':'cambios'} de saldo este mes`:'Sin cambios este mes'}</span><button class="add" id="mvTog">${op?'Ocultar':'Ver'}</button></div>`;
   A.parentNode.hidden=!op;el.hidden=!op;if(!op)return}
  const accs=[...new Set(L.map(x=>x.pid))].filter(findProd);const ms=[...new Set(L.map(x=>(x.f||x.ym+'-00').slice(0,7)))].sort().reverse();
  const fa=S.mvAcc||'',fm=S.mvMes||'';
  A.innerHTML='<option value="">Cuentas</option>'+accs.map(id=>`<option value="${id}"${fa===id?' selected':''}>${esc(pName(id))}</option>`).join('');
  M.innerHTML='<option value="">Meses</option>'+ms.map(m=>{const [y,mm]=m.split('-');return `<option value="${m}"${fm===m?' selected':''}>${MESES[+mm-1]} ${y}</option>`}).join('');
  const R=L.filter(x=>(!fa||x.pid===fa)&&(!fm||(x.f||x.ym+'-00').startsWith(fm)));const sh=R.slice(0,S.mvAll?1500:10);
  let tot=0;R.forEach(x=>tot+=x.d);
  el.innerHTML=R.length?`${fa||fm?`<div class="mvsum">Suma de lo filtrado: <b class="${tot<0?'neg':'pos'}">${tot>0?'+':''}${eur(tot,2)}</b></div>`:''}`+sh.map(x=>{const dt=x.f?new Date(x.ts||x.f).toLocaleDateString('es-ES',{day:'numeric',month:'short'})+(x.ts?' · '+new Date(x.ts).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}):''):(()=>{const [y,mm]=(x.ym||'').split('-');return mm?MESES[+mm-1].toLowerCase()+' (sin fecha exacta)':''})();
    return `<div class="mvr"><div><b>${esc(x.why)}</b><small>${dt} · ${esc(pName(x.pid)||'cuenta borrada')}</small></div><div class="mvv"><span class="${x.d<0?'neg':'pos'}">${x.d>0?'+':''}${eur(x.d,2)}</span>${x.s!=null?`<small>queda ${eur(x.s,2)}</small>`:''}</div></div>`}).join('')+(R.length>sh.length?`<button class="add" id="mvMore">Ver todos (${R.length})</button>`:'')
    :'<p class="note">Aún no hay movimientos. A partir de ahora se irá apuntando aquí cada cambio de saldo.</p>'}
document.addEventListener('change',e=>{if(e.target.id==='mvAcc'){S.mvAcc=e.target.value;persist();renderMov()}else if(e.target.id==='mvMes'){S.mvMes=e.target.value;persist();renderMov()}});
document.addEventListener('click',e=>{if(e.target.id==='mvMore'){S.mvAll=true;renderMov()}else if(e.target.id==='mvTog'){S.mvOpen=!S.mvOpen;S.mvAll=false;persist();renderMov()}});

/* ---------- AGENDA: lo que la app ha movido sola y lo que va a mover ---------- */
const AG_DIAS=14,AG_DS=['dom','lun','mar','mié','jue','vie','sáb'];
function agPad(n){return String(n).padStart(2,'0')}
function agFut(){const t0=hoyLocal(),o=[],y0=+S.anio,ini=new Date(t0.getFullYear(),t0.getMonth(),t0.getDate()+1);
  for(let i=0;i<AG_DIAS;i++){const f=new Date(ini.getFullYear(),ini.getMonth(),ini.getDate()+i),y=f.getFullYear(),m=f.getMonth()+1,d=f.getDate(),dm=new Date(y,m,0).getDate(),ym=y+'-'+agPad(m),iso=ym+'-'+agPad(d);
    const esDia=x=>{x=Math.round(num(x));return x>0&&(x===d||(x>dm&&d===dm))};const misAnio=y===y0;
    // aportaciones
    aportRows().forEach(r=>{if(r.fk||r.tx||r.ref)return;const p=findProd(r.pid),src=p&&p.src&&findProd(p.src);if(!p||!src||src===p)return;let v=0;
      if(r.wd>=0){if(f.getDay()===r.wd)v=r.m}else if(r.d2){if(r.d2.some(esDia))v=r.m/2}else if(esDia(r.dia))v=r.m;if(!(v>0))return;
      const k=ym+'|'+r.id,L=misAnio?(S.aportLed||{})[k]:null,mens=r.wd<0&&!r.d2,salt=!!(L&&L.lock&&!num(L.v));if(mens&&L&&!salt&&L.done!==false&&num(L.v)>0)return;
      const k0=sh(p)||1;o.push({f:iso,t:'ap',ref:p.id,fr:r.wd>=0?'s':r.d2?'d':'m',n:r.n,v,from:src.id,to:p.id,extra:k0<1?`con la otra parte: ${eur(v/k0,2)} en total`:'',key:mens&&misAnio?k:'',salt})});
    // cuotas y suscripciones
    deudaFijos(m).forEach(x=>{const dd=(S.deudas||[]).concat(S.deudasFin||[]).find(q=>'deu_'+q.id===x.id);if(!dd||!dd.src||!esDia(x.dia))return;const k=ym+'|'+x.id,L=misAnio?(S.chgLed||{})[k]:null,salt=!!(L&&L.lock&&!num(L.v));if(L&&!salt&&num(L.v)>0)return;o.push({f:iso,t:'chg',ref:'deu:'+dd.id,n:'Cuota · '+x.n,v:x.v,from:dd.src,key:misAnio?k:'',salt})});
    (S.presu.subs||[]).forEach(x=>{if(!x.src||!esDia(x.dia))return;if(x.f==='a'&&num(x.mes)!==m)return;const k=ym+'|'+x.id,L=misAnio?(S.chgLed||{})[k]:null,salt=!!(L&&L.lock&&!num(L.v));if(L&&!salt&&num(L.v)>0)return;const ri=redInfo(),rd=ri&&ri.src===x.src?redDe(num(x.v)):0;o.push({f:iso,t:'chg',ref:'sub:'+x.id,n:'Suscripción · '+x.n,v:num(x.v),from:x.src,extra:rd?`+ redondeo ${eur(rd,2)} a la bolsa`:'',key:misAnio?k:'',salt})});
    // traspasos programados
    (S.autoTras||[]).forEach(x=>{if(!esDia(x.dia)||!num(x.v))return;if(x.alta&&iso<x.alta)return;if(x.fin&&iso>x.fin)return;const k=y+'-'+m+'|'+x.id,L=(S.traLed||{})[k],salt=!!(L&&L.skip);if(L&&!salt)return;o.push({f:iso,t:'tra',ref:'tra:'+x.id,n:'Traspaso programado',v:num(x.v),from:x.f,to:x.t,key:k,salt})});
    // redondeos: pregunta del lunes
    if(f.getDay()===1&&(S.redBolsa||[]).length){const tot=(S.redBolsa||[]).filter(b=>b.f<iso).reduce((a,b)=>a+num(b.v),0);if(tot>0)o.push({f:iso,t:'red',n:'Te preguntaré por los redondeos',v:tot,extra:'Tú confirmas lo que ha invertido el banco'})}}
  return o}
function agPas(){const t=hoyLocal(),lim=new Date(t.getFullYear(),t.getMonth(),t.getDate()-AG_DIAS+1),li=lim.getFullYear()+'-'+agPad(lim.getMonth()+1)+'-'+agPad(lim.getDate());return (S.autoLog||[]).filter(x=>x.f>=li&&!x.undo)}
function agDia(iso){const [y,m,d]=iso.split('-').map(Number),f=new Date(y,m-1,d),t=hoyLocal(),df=Math.round((f-t)/864e5);return df===0?'hoy':df===1?'mañana':df===-1?'ayer':AG_DS[f.getDay()]+' '+d}
function agRow(x,fut){const from=pName(x.from),to=pName(x.to);const dir=x.t==='chg'||x.k==='chg'?`desde ${esc(from||'—')}`:x.t==='red'?esc(x.extra||''):`${esc(from||'—')} → ${esc(to||'—')}`;
  const ex=x.t!=='red'&&x.extra?`<small>${esc(x.extra)}</small>`:'';const edk=fut&&x.ref?x.t+'|'+x.ref:'',edb=edk?`<button class="btn sec agb" data-aged="${esc(edk)}">${AG_ED===edk?'Cerrar':'Editar'}</button>`:'';const btn=fut?(x.key?(x.salt?`<button class="btn sec agb" data-agon="${x.t}|${esc(x.key)}">Reactivar</button>`:`<button class="btn sec agb" data-agskip="${x.t}|${esc(x.key)}" title="No lo hará sola este mes (por ejemplo, si ya lo has apuntado tú)">Saltar</button>`):''):`<button class="x" data-undoauto="${x.id}" aria-label="Deshacer" title="Deshacer">↶</button>`;
  return `<div class="alrow agrow ${fut?'agfut':'agpas'}${x.salt?' undone':''}"><span class="alf">${agDia(x.f)}</span><span class="aln">${esc(fut?x.n:(x.txt||''))}<small>${dir}</small>${ex}</span><b class="alv">${x.salt?'saltado':eur2(Math.abs(num(x.v)))}</b>${fut?`<span class="agbs">${edb}${btn}</span>`:btn}</div>${AG_ED&&AG_ED===edk&&!AG_SHOWN.has(edk)?(AG_SHOWN.add(edk),agForm(x)):''}`}
let AG_ED='';const AG_SHOWN=new Set();
function agCfg(t,ref){if(t==='ap'){const p=findProd(ref);return p?{o:p,v:num(p.m),dia:p.dia,dia2:p.dia2,wd:p.wd,src:p.src}:null}const [k,id]=ref.split(':');
  if(k==='deu'){const d=(S.deudas||[]).concat(S.deudasFin||[]).find(q=>q.id===id);return d?{o:d,v:num(d.cuota),dia:d.dia,src:d.src}:null}
  if(k==='sub'){const x=(S.presu.subs||[]).find(q=>q.id===id);return x?{o:x,v:num(x.v),dia:x.dia,src:x.src}:null}
  if(k==='tra'){const x=(S.autoTras||[]).find(q=>q.id===id);return x?{o:x,v:num(x.v),dia:x.dia,src:x.f}:null}return null}
function agForm(x){const c=agCfg(x.t,x.ref);if(!c)return '';const fr=x.t==='ap'?x.fr:'m',vlab=fr==='s'?'Cada semana €':fr==='d'?'Cada vez €':x.t==='ap'?'Cada mes €':'Importe €',vv=fr==='d'?num(c.v)/2:num(c.v);
  const opts=ctas().filter(a=>a.id!==(x.t==='ap'?x.ref:x.to)).map(a=>`<option value="${a.id}"${a.id===c.src?' selected':''}>${esc(a.n)}</option>`).join('');
  const diaF=fr==='s'?`<label class="mini"><span>Día de la semana</span><select id="agWd">${[1,2,3,4,5,6,0].map(d=>`<option value="${d}"${+c.wd===d?' selected':''}>${['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][d]}</option>`).join('')}</select></label>`
    :fr==='d'?`<label class="mini"><span>Días del mes</span><div class="agd2"><input id="agDia" type="text" inputmode="numeric" value="${esc(String(c.dia||''))}" aria-label="Primer día"><input id="agDia2" type="text" inputmode="numeric" value="${esc(String(c.dia2||''))}" aria-label="Segundo día"></div></label>`
    :`<label class="mini"><span>Día del mes</span><input id="agDia" type="text" inputmode="numeric" value="${esc(String(c.dia||''))}"></label>`;
  return `<div class="agform" data-agf="${esc(x.t+'|'+x.ref)}"><label class="mini"><span>${vlab}</span><input id="agV" type="text" inputmode="decimal" value="${String(Math.round(vv*100)/100).replace('.',',')}"></label>${diaF}<label class="mini agsrc"><span>Sale de</span><select id="agSrc">${opts}</select></label>
    <p class="note">El cambio vale a partir de ahora: lo que ya se ha movido no se toca.</p><div class="agfb"><button class="btn" data-agsave="${esc(x.t+'|'+x.ref)}">Guardar</button><button class="btn sec" data-aged="${esc(x.t+'|'+x.ref)}">Cancelar</button></div></div>`}
function renderAgenda(){const el=$('agenda');if(!el)return;AG_SHOWN.clear();const F=agFut().sort((a,b)=>a.f<b.f?-1:a.f>b.f?1:0),P=agPas();if(!F.length&&!P.length){el.hidden=true;return}el.hidden=false;
  const tab=S.agTab==='pas'?'pas':'fut',tot=F.filter(x=>!x.salt&&x.t!=='red').reduce((a,x)=>a+(x.t==='chg'?num(x.v):0),0);
  const head=`<div class="aghd"><h2>Movimientos automáticos</h2><div class="seg agseg" role="tablist"><button role="tab" data-agtab="fut" aria-selected="${tab==='fut'}" class="${tab==='fut'?'on':''}">Lo que viene</button><button role="tab" data-agtab="pas" aria-selected="${tab==='pas'}" class="${tab==='pas'?'on':''}">Lo que ha hecho</button></div></div>`;
  const body=tab==='fut'?(F.length?`<p class="note" style="margin:0 0 4px">Próximos ${AG_DIAS} días. Si algo ya lo has apuntado tú, pulsa «Saltar» y no lo repetirá.${tot?` Cargos: ${eur2(tot)}.`:''}</p>`+F.map(x=>agRow(x,true)).join(''):`<p class="note">No hay nada programado en los próximos ${AG_DIAS} días.</p>`)
    :(P.length?`<p class="note" style="margin:0 0 4px">Últimos ${AG_DIAS} días. Si algo no ha pasado de verdad en tu banco, deshazlo con ↶.</p>`+P.map(x=>agRow(x,false)).join(''):`<p class="note">En los últimos ${AG_DIAS} días no ha movido nada.</p>`);
  el.innerHTML=head+body}
document.addEventListener('click',e=>{const t=e.target.closest('[data-agtab],[data-agskip],[data-agon],[data-aged],[data-agsave]');if(!t)return;
  if(t.dataset.aged){AG_ED=AG_ED===t.dataset.aged?'':t.dataset.aged;renderAgenda();return}
  if(t.dataset.agsave){const [ty,...rr]=t.dataset.agsave.split('|'),ref=rr.join('|'),c=agCfg(ty,ref);if(!c)return;const v=parseImp($('agV').value);if(!(v>0)){$('agV').focus();return}
    const day=i=>{const n=Math.round(num(i&&i.value));return n>=1&&n<=31?n:null},src=$('agSrc').value,o=c.o,fr=ty==='ap'?(o.f||'m'):'m';
    if(ty==='ap'){o.m=fr==='d'?Math.round(v*2*100)/100:v;if(fr==='s'){o.wd=+$('agWd').value}else{const d1=day($('agDia'));if(!d1){$('agDia').focus();return}o.dia=d1;if(fr==='d'){const d2=day($('agDia2'));if(!d2){$('agDia2').focus();return}o.dia2=d2}}if(src)o.src=src}
    else{const d1=day($('agDia'));if(!d1){$('agDia').focus();return}const k=ref.split(':')[0];if(k==='deu'){o.cuota=v;o.dia=d1;if(src)o.src=src}else if(k==='sub'){o.v=v;o.dia=d1;if(src)o.src=src}else if(k==='tra'){o.v=String(v);o.dia=String(d1);if(src)o.f=src}}
    AG_ED='';save();render();renderAgenda();toast('Guardado: a partir de ahora será así');return}
  if(t.dataset.agtab){S.agTab=t.dataset.agtab;persist();renderAgenda();return}
  const [ty,key]=(t.dataset.agskip||t.dataset.agon).split('|').length>2?[t.dataset.agskip?t.dataset.agskip.split('|')[0]:t.dataset.agon.split('|')[0],(t.dataset.agskip||t.dataset.agon).split('|').slice(1).join('|')]:(t.dataset.agskip||t.dataset.agon).split('|');
  const on=!!t.dataset.agon;
  if(ty==='ap'){S.aportLed=S.aportLed||{};if(on)delete S.aportLed[key];else S.aportLed[key]={v:0,auto:true,done:true,lock:true}}
  else if(ty==='chg'){S.chgLed=S.chgLed||{};if(on)delete S.chgLed[key];else{const L=S.chgLed[key];S.chgLed[key]=Object.assign({},L||{},{v:0,lock:true})}}
  else if(ty==='tra'){S.traLed=S.traLed||{};if(on)delete S.traLed[key];else S.traLed[key]={v:0,skip:1}}
  save();renderAgenda();toast(on?'Reactivado: lo hará sola ese día':'Saltado este mes: no lo hará sola')});
function renderAutoNote(){const el=$('autoNote');if(!el)return;if(S.autoSeen===undefined){S.autoSeen=Date.now();persist()}
  const L=(S.autoLog||[]).filter(x=>(x.ts||0)>S.autoSeen&&!x.undo);if(!L.length){el.hidden=true;return}el.hidden=false;
  el.innerHTML=`<h2 style="margin-bottom:4px">La app ha movido dinero sola</h2><p class="note" style="margin:0 0 6px">Si algo no ha pasado de verdad en tu banco, deshazlo con ↶.</p>`+L.slice(0,8).map(x=>{const from=pName(x.from),to=pName(x.to),dir=x.k==='chg'?`desde ${esc(from)}`:`${esc(from||'—')} → ${esc(to||'—')}`;return `<div class="alrow"><span class="alf">${fecha(x.f).slice(0,5)}</span><span class="aln">${esc(x.txt||'')}<small>${dir}</small></span><b class="alv">${eur2(Math.abs(x.v))}</b><button class="x" data-undoauto="${x.id}" aria-label="Deshacer" title="Deshacer">↶</button></div>`}).join('')+(L.length>8?`<p class="note">Y ${L.length-8} más en Dinero → Ahorro.</p>`:'')+`<button class="btn" id="autoOk" style="margin-top:10px">Entendido</button>`}
document.addEventListener('click',e=>{const t=e.target;if(t.id==='autoOk'){S.autoSeen=Date.now();save();renderAutoNote();setTimeout(()=>{try{layCols()}catch(_){}},30)}
  else if(t.closest&&t.closest('#goCuad')){const b=document.querySelector('nav button[data-t=ahorro]');if(b)b.click();S.cuadOpen=true;renderCuadre();setTimeout(()=>{const c=$('cuadreCard');if(c)c.scrollIntoView({behavior:'smooth',block:'start'})},80)}});
/* ===== Bolsa de redondeos: se aparta al pagar y se invierte cuando confirmas el lunes ===== */
function redBolsa(){return S.redBolsa||(S.redBolsa=[])}
function redPut(v,f,src,txt){const a=findProd(src);if(!a||!(v>0))return null;a.s=Math.round((num(a.s)-v)*100)/100;const e={id:uid(),f,v,src,txt};redBolsa().push(e);return e}
function redTake(id){const B=redBolsa(),j=B.findIndex(x=>x.id===id);if(j<0)return false;const e=B[j],a=findProd(e.src);if(a)a.s=Math.round((num(a.s)+num(e.v))*100)/100;B.splice(j,1);return true}
function redLunes(f){const d=new Date(f+'T00:00');d.setDate(d.getDate()+(((8-d.getDay())%7)||7));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function redDue(){const h=hoy();return redBolsa().filter(x=>redLunes(x.f)<=h)}
function renderRedNote(){const el=$('redNote');if(!el)return;const B=redBolsa(),I=redInfo();if(!B.length||!I){el.hidden=true;return}el.hidden=false;
  const D=redDue(),pide=D.length&&S.redSkip!==hoy(),L=(pide?D:B).slice().sort((a,b)=>a.f<b.f?-1:1),tot=Math.round(L.reduce((t,x)=>t+num(x.v),0)*100)/100,sig=B.map(x=>redLunes(x.f)).sort()[0];
  const rows=L.map(x=>`<div class="alrow"><span class="alf">${fecha(x.f).slice(0,5)}</span><span class="aln">${esc(x.txt||'Pago con tarjeta')}</span><b class="alv">${eur2(num(x.v))}</b><button class="x" data-redx="${x.id}" aria-label="Quitar este redondeo" title="Quitar">×</button></div>`).join('');
  el.innerHTML=pide?`<h2 style="margin-bottom:4px">Redondeos para invertir</h2><p class="note" style="margin:0 0 8px">Trade Republic invierte los lunes lo que ha ido apartando. Mira en el banco cuánto ha invertido en ${esc(I.dest.n)} y comprueba que coincide.</p>${rows}
   <div class="redtot"><span>Según la app</span><b>${eur2(tot)}</b></div>
   <label class="f" style="margin-top:10px">Lo que ha invertido el banco (€)<input type="text" inputmode="decimal" id="redBank" value="${tot.toFixed(2).replace('.',',')}"></label><p class="note" id="redDif" style="margin:4px 0 0"></p>
   <div class="redbtns"><button class="btn" data-redok="1">Añadir a ${esc(I.dest.n)}</button><button class="btn sec" data-redskip="1">Ahora no</button></div>`
   :`<details class="redmini"><summary><span>Redondeos apartados</span><b>${eur2(tot)}</b><small>Te preguntaré el lunes ${fecha(sig).slice(0,5)}</small></summary>${rows}</details>`}
function redDifUpd(){const i=$('redBank'),o=$('redDif');if(!i||!o)return;const tot=Math.round(redDue().reduce((t,x)=>t+num(x.v),0)*100)/100,a=parseImp(i.value);if(a===null){o.textContent='';return}const d=Math.round((tot-a)*100)/100;o.textContent=Math.abs(d)<0.005?'Coincide con lo apuntado.':`No coincide: el banco ha invertido ${eur2(Math.abs(d))} ${d>0?'menos':'más'} de lo apuntado. Al añadirlo, ${d>0?'devuelvo':'resto'} esa diferencia ${d>0?'a':'de'} la cuenta para que cuadre.`}
document.addEventListener('input',e=>{if(e.target.id==='redBank')redDifUpd()});
document.addEventListener('click',e=>{const t=e.target.closest('[data-redok],[data-redskip],[data-redx]');if(!t)return;
  if(t.dataset.redx){const id=t.dataset.redx,B=redBolsa(),x=B.find(q=>q.id===id),snap=x&&Object.assign({},x);if(!redTake(id))return;save();render();toast('Redondeo quitado · '+eur2(num(snap.v))+' vuelto a la cuenta',5500,()=>{if(redBolsa().some(q=>q.id===id))return;redPut(snap.v,snap.f,snap.src,snap.txt);redBolsa()[redBolsa().length-1].id=id;save();render()});return}
  if(t.dataset.redskip){S.redSkip=hoy();save();render();return}
  const I=redInfo(),D=redDue(),a=parseImp(($('redBank')||{}).value||'');if(!I||!D.length)return;if(a===null||a<0){$('redDif').textContent='Pon la cantidad que ha invertido el banco.';return}
  const f=S.flujos[I.fi],d=I.dest,tot=Math.round(D.reduce((t,x)=>t+num(x.v),0)*100)/100,dif=Math.round((tot-a)*100)/100,src=findProd(D[0].src),bk=D.map(x=>Object.assign({},x)),kk=FKEY[f.k],old={aR:d[kk],s:d.s,src:src&&src.s};
  _why='Redondeos invertidos';f.log=f.log||[];const le={id:uid(),f:hoy(),v:a,d:d.id,bolsa:1};f.log.push(le);flujoMov(f,d.id,a,'');if(src&&Math.abs(dif)>0.004)src.s=Math.round((num(src.s)+dif)*100)/100;
  S.redBolsa=redBolsa().filter(x=>!D.includes(x));delete S.redSkip;save();renderLists();render();
  toast(`Añadido a ${d.n}: ${eur2(a)}`+(Math.abs(dif)>0.004?` · cuenta ajustada ${dif>0?'+':'−'}${eur2(Math.abs(dif))}`:''),6000,()=>{const j=f.log.indexOf(le);if(j<0)return;f.log.splice(j,1);d[kk]=old.aR;d.s=old.s;if(src)src.s=old.src;S.redBolsa=bk.concat(redBolsa());save();renderLists();render()})});
function renderAutoLog(){renderAutoNote();renderRedNote();try{renderAgenda()}catch(e){}const el=$('autoLogList');if(!el)return;const L=(S.autoLog||[]).slice(0,S.autoLogAll?300:12);
  el.innerHTML=L.length?L.map(x=>{const from=pName(x.from),to=pName(x.to),dir=x.k==='chg'?`desde ${esc(from)}`:`${esc(from||'—')} → ${esc(to||'—')}`;return `<div class="alrow${x.undo?' undone':''}"><span class="alf">${fecha(x.f).slice(0,5)}</span><span class="aln">${esc(x.txt||'')}<small>${dir}${x.undo?' · deshecho':''}</small></span><b class="alv">${eur2(Math.abs(x.v))}</b>${x.undo?'<span></span>':`<button class="x" data-undoauto="${x.id}" aria-label="Deshacer" title="Deshacer">↶</button>`}</div>`}).join('')+((S.autoLog||[]).length>12?`<button class="add" data-alall="1" style="margin-top:8px">${S.autoLogAll?'Ver menos':'Ver todos ('+S.autoLog.length+')'}</button>`:''):'<p class="note" style="margin:0">Aún no ha movido nada sola. Aquí verás cada aportación, cuota, suscripción o traspaso que se apunte automáticamente.</p>'}
/* cuadrar cuentas */
function cuadApp(p){return (sh(p)||1)<1?num(p.s):val(p)}
function renderCuadre(){const el=$('cuadreBody');if(!el)return;const A=bankAccs(),last=(S.cuadres||[])[0],ym=hoy().slice(0,7),hecho=(S.cuadres||[]).some(c=>c.f.slice(0,7)===ym);
  $('cuadreEstado').innerHTML=last?`Último cuadre: <b>${fecha(last.f)}</b>${hecho?' · este mes ya está hecho':' · toca hacerlo este mes'}.`:'Aún no has cuadrado ninguna vez.';
  el.innerHTML=S.cuadOpen?`<div class="cuadl">${A.map(c=>`<div class="cuadr"><span>${esc(c.n)}<small>${(()=>{const p=findProd(c.id),k=sh(p)||1;return k<1?`En la app: ${eur2(num(p.s))} en total · tu parte ${eur2(val(p))} (${Math.round(k*100)} %)`:`En la app: ${eur2(val(p))}`})()}</small></span><input type="text" inputmode="decimal" data-cuad="${c.id}" placeholder="${(sh(findProd(c.id))||1)<1?'Saldo total':'Saldo real'}" aria-label="Saldo real de ${esc(c.n)}"><b class="cuadd" id="cd-${c.id}"></b></div>`).join('')}</div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="cuadOk">Guardar cuadre</button><button class="add" id="cuadNo">Cancelar</button></div><p class="note">Deja vacías las que ya cuadren. La diferencia se guarda como «descuadre» y el saldo pasa a ser el real. En las cuentas compartidas pon lo que hay en total en el banco: la app calcula tu parte.</p>`:`<button class="btn" id="cuadGo">Cuadrar ahora</button>`;
  const H=(S.cuadres||[]).slice(0,6);$('cuadreHist').innerHTML=H.length?'<h3 style="margin-top:14px">Descuadres encontrados</h3>'+H.map(c=>`<div class="row rowlk"><span class="lkname">${fecha(c.f)} <span class="lk">${c.items.length?c.items.map(i=>esc(i.n)+' '+(i.dif>0?'+':'')+eur2(i.dif)).join(' · '):'todo cuadraba'}</span></span><span class="lkv ${Math.abs(c.items.reduce((a,i)=>a+i.dif,0))<0.01?'':'neg'}">${eur2(c.items.reduce((a,i)=>a+i.dif,0))}</span></div>`).join(''):''}
function cuadSave(){const items=[];document.querySelectorAll('[data-cuad]').forEach(i=>{if(i.value.trim()==='')return;const p=findProd(i.dataset.cuad);if(!p)return;const k=sh(p)||1,app=cuadApp(p),real=num(i.value),dt=Math.round((real-app)*100)/100;if(Math.abs(dt)>=0.01){p.s=Math.round(real*100)/100;const dif=Math.round(dt*k*100)/100;items.push({id:p.id,n:pName(p.id),app:Math.round(app*k*100)/100,real:Math.round(real*k*100)/100,dif})}});
  balJournal('Cuadre con el banco');S.cuadres=S.cuadres||[];S.cuadres.unshift({f:hoy(),items});S.cuadOpen=false;save();renderLists();render();toast(items.length?`Cuadrado: ${items.length} ${items.length===1?'cuenta ajustada':'cuentas ajustadas'}`:'Todo cuadraba')}
/* objetivos de ahorro */
function objCalc(o){const P=(o.cuentas||[]).map(findProd).filter(Boolean),comp=P.some(p=>sh(p)<1),tot=comp&&o.total!==false,act=P.reduce((a,p)=>a+(tot?num(p.s):val(p)),0),meta=num(o.meta);
  const ids=new Set(o.cuentas||[]),rit=aportRows().filter(r=>ids.has(r.pid)&&!r.fk).reduce((a,r)=>a+r.plan,0)+(tot?num(o.otros):0);const falta=Math.max(0,meta-act);let est=null,nec=null;
  if(falta>0&&rit>0){const m=Math.ceil(falta/rit),d=new Date();d.setMonth(d.getMonth()+m);est=d}if(o.fecha&&falta>0){const d=new Date(o.fecha),n=(d.getFullYear()-new Date().getFullYear())*12+d.getMonth()-new Date().getMonth();nec=n>0?falta/n:falta}
  const dd=o.tipo==='deu'&&(S.deudas||[]).find(x=>x.id===o.deu);if(dd)return objDeu(o,dd,act,rit,comp,tot);
  return {act,meta,falta,rit,est,nec,comp,tot,pct:meta?Math.min(100,act/meta*100):0}}
function objDeu(o,d,act,rit,comp,tot){const com=num(amComDef(d.id))/100,i=num(d.tin)/1200,c=num(d.cuota);let P=deudaHoy(d);const meta=P*(1+com),nat=mesesRestantes(d);
  let n=0,sv=act,ok=false,intAh=0;while(n<600){if(sv>=P*(1+com)-0.005){ok=true;break}if(P<=0.01)break;const it=P*i;P=P+it-Math.min(c,P+it);sv+=rit;n++;if(i&&c<=it&&rit<=0)break}
  if(ok){let Q=P;for(let k=0;k<600&&Q>0.01;k++){const it=Q*i;intAh+=it;Q=Q+it-Math.min(c,Q+it)}intAh-=P*com}
  const est=ok||P<=0.01?(()=>{const x=new Date();x.setMonth(x.getMonth()+n);return x})():null;
  return {deu:true,dn:d.n,act,meta,falta:Math.max(0,meta-act),rit,est,n,nat,adel:ok&&nat!==null?Math.max(0,nat-n):0,intAh:Math.max(0,intAh),comAm:com,nec:null,comp,tot,pct:meta?Math.min(100,act/meta*100):0,pagada:!ok&&P<=0.01}}
const OBJ_ED=new Set();
function objDeuTxt(c,mes){const base=`<b>${eur(c.act)}</b> de ${eur(c.meta)} (${c.pct.toFixed(0)} %)<br>`;
  if(c.falta<=0)return base+'<b>¡Ya puedes liquidarla!</b>';if(c.pagada)return base+`A este ritmo no llegas antes: la terminarás con las cuotas hacia <b>${mes(c.est)}</b>`;
  if(!c.est)return base+'Elige las cuentas donde apartas el dinero';
  return base+`Podrás liquidarla hacia <b>${mes(c.est)}</b>`+(c.adel?`, ${c.adel} ${c.adel===1?'mes':'meses'} antes`:'')+(c.intAh>1?` · te ahorras unos <b>${eur(c.intAh)}</b> de intereses`:'')}
/* Objetivos: cuentas y también fondos monetarios u otros productos líquidos */
function objAccs(){const o=[];S.inv.forEach(pl=>pl.p.forEach(x=>{if(isLiquido(x))o.push({id:x.id,n:(pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n})}));return o}
function renderObj(){const el=$('objList');if(!el)return;const A=objAccs();let fix=false;(S.objetivos||[]).forEach(o=>{if(!o.id){o.id=uid();fix=true}});if(fix)save();el.innerHTML=(S.objetivos||[]).map((o,i)=>{const c=objCalc(o),mes=d=>d.toLocaleDateString('es-ES',{month:'long',year:'numeric'}),ed=OBJ_ED.has(o.id);return `<div class="obj${ed?' editing':''}"><div class="objsum"><span class="objname${o.n?'':' empty'}">${o.n?esc(o.n):'Sin nombre'}</span><button class="add objedit" data-obed="${i}" aria-expanded="${ed}">${ed?'Listo':'Editar'}</button></div>
  ${ed?`<div class="objed"><div class="objh"><input data-ob="${i}.n" value="${esc(o.n)}" placeholder="Nombre del objetivo" aria-label="Nombre"><button class="x" data-obdel="${i}" aria-label="Quitar">×</button></div>
  <div class="seg objtipo"><button data-obtipo="${i}.aho" class="${o.tipo==='deu'?'':'on'}">Ahorrar</button><button data-obtipo="${i}.deu" class="${o.tipo==='deu'?'on':''}">Amortizar deuda</button></div>
  ${o.tipo==='deu'?`<label class="mini objdeu"><span>Deuda</span><select data-ob="${i}.deu">${(S.deudas||[]).filter(d=>num(d.pend)).map(d=>`<option value="${d.id}"${o.deu===d.id?' selected':''}>${esc(d.n)}</option>`).join('')||'<option value="">No tienes deudas apuntadas</option>'}</select></label><p class="note" style="margin:4px 0 0">Elige abajo las cuentas donde vas apartando el dinero. La app suma lo que ya tienes, lo que aportas cada mes y lo que bajan las cuotas. La meta es lo que debes hoy más la comisión por amortizar.</p>`:`<div class="objg"><label class="mini"><span>Meta €</span><input type="text" inputmode="decimal" data-ob="${i}.meta" value="${o.meta||''}"></label><label class="mini"><span>Para (opcional)</span><input type="date" data-ob="${i}.fecha" value="${o.fecha||''}"></label></div>`}
  <div class="objc">${A.map(a=>`<button class="chip${(o.cuentas||[]).includes(a.id)?' on':''}" data-obc="${i}.${a.id}">${esc(a.n)}</button>`).join('')}</div>
  ${c.comp?`<div class="objtot"><div class="seg"><button data-obtot="${i}.1" class="${c.tot?'on':''}">Contar el total</button><button data-obtot="${i}.0" class="${c.tot?'':'on'}">Solo mi parte</button></div>${c.tot?`<label class="mini"><span>Lo que aporta tu pareja al mes €</span><input type="text" inputmode="decimal" data-ob="${i}.otros" value="${o.otros||''}" placeholder="0"></label>`:''}<p class="note" style="margin:4px 0 0">${c.tot?'Hay una cuenta conjunta: cuenta todo el saldo, también lo de tu pareja. Tu patrimonio sigue contando solo tu parte.':'Cuenta solo tu parte de las cuentas conjuntas.'}</p></div>`:''}</div>`:''}
  <div class="objbar"><i style="width:${c.pct}%"></i></div><p class="note" style="margin:6px 0 0">${c.deu?objDeuTxt(c,mes):`<b>${eur(c.act)}</b> de ${eur(c.meta)} (${c.pct.toFixed(0)} %)<br>${c.falta<=0&&c.meta?'<b>¡Conseguido!</b>':c.est?`Al ritmo actual (${eur(c.rit)}/mes) lo tendrás hacia <b>${mes(c.est)}</b>`:c.meta&&(o.cuentas||[]).length?'No hay aportaciones automáticas a esas cuentas':'Elige en qué cuentas está'}${c.nec?` · para llegar a tiempo: <b>${eur(c.nec)}/mes</b>`:''}`}</p></div>`}).join('')||'<p class="note" style="margin:0">Por ejemplo: «Fondo de emergencia» de 6.000 € en tus cuentas remuneradas.</p>'}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.undoauto){if(t.dataset.sure)undoAuto(t.dataset.undoauto);else{t.dataset.sure=1;t.textContent='¿Deshacer?';t.style.width='auto';t.style.padding='0 8px'}return}
  if(t.dataset.alall){S.autoLogAll=!S.autoLogAll;persist();renderAutoLog();return}
  if(t.id==='cuadGo'){S.cuadOpen=true;renderCuadre();const f=document.querySelector('[data-cuad]');if(f)f.focus();return}if(t.id==='cuadNo'){S.cuadOpen=false;renderCuadre();return}if(t.id==='cuadOk'){cuadSave();return}
  if(t.id==='objAdd'){S.objetivos=S.objetivos||[];const no={id:uid(),n:'',meta:'',fecha:'',cuentas:[]};S.objetivos.push(no);OBJ_ED.add(no.id);save();renderObj();const ins=document.querySelectorAll('[data-ob$=".n"]');if(ins.length)ins[ins.length-1].focus();return}
  if(t.dataset.obed!==undefined){const o=S.objetivos[+t.dataset.obed];if(o){if(OBJ_ED.has(o.id))OBJ_ED.delete(o.id);else OBJ_ED.add(o.id)}renderObj();return}
  if(t.dataset.obtipo){const [i,v]=t.dataset.obtipo.split('.');const o=S.objetivos[+i];o.tipo=v;if(v==='deu'&&!o.deu){const d=(S.deudas||[]).find(x=>num(x.pend));if(d){o.deu=d.id;if(!o.n)o.n='Liquidar '+d.n}}save();renderObj();return}
  if(t.dataset.obtot){const [i,v]=t.dataset.obtot.split('.');S.objetivos[+i].total=v==='1';save();renderObj();return}
  if(t.dataset.obdel!==undefined){const d=S.objetivos.splice(+t.dataset.obdel,1)[0];if(d)OBJ_ED.delete(d.id);save();renderObj();return}
  if(t.dataset.obc){const [i,id]=t.dataset.obc.split('.');const o=S.objetivos[+i];o.cuentas=o.cuentas||[];const k=o.cuentas.indexOf(id);if(k>=0)o.cuentas.splice(k,1);else o.cuentas.push(id);save();renderObj();return}});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.cuad){const p=findProd(t.dataset.cuad),o=$('cd-'+t.dataset.cuad);if(o&&p){if(t.value.trim()===''){o.textContent='';return}const k=sh(p)||1,d=Math.round((num(t.value)-cuadApp(p))*100)/100;o.textContent=Math.abs(d)<0.01?'cuadra':(d>0?'+':'')+eur2(d)+(k<1?` (tu parte ${d>0?'+':''}${eur2(Math.round(d*k*100)/100)})`:'');o.className='cuadd '+(Math.abs(d)<0.01?'pos':'neg')}return}
  if(t.dataset.ob){const [i,k]=t.dataset.ob.split('.');S.objetivos[+i][k]=t.value;persist();clearTimeout(window._obT);window._obT=0}});
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.ob){save();if(/\.deu$/.test(e.target.dataset.ob)){renderObj();return}setTimeout(()=>{const l=$('objList');if(l&&!l.contains(document.activeElement))renderObj()},0)}});
document.addEventListener('focusout',e=>{if(e.target.dataset&&e.target.dataset.ob)setTimeout(()=>{const l=$('objList');if(l&&!l.contains(document.activeElement))renderObj()},0)});
/* copias automáticas semanales (en tu cuenta, 4 últimas) */
async function autoBackup(force){if(!SY.ok||!SY.db)return;if(S._fresh&&!S._synced)return;const now=Date.now();if(!force&&S.bkLast&&now-S.bkLast<7*864e5)return;const slot=((S.bkSlot||0)+1)%4,j=stateJ(),n=Math.ceil(j.length/CH);
  try{for(let i=0;i<n;i++)await SY.db.doc(SY.base+'/bk'+slot+'-c'+i).set({t:now,i,d:j.slice(i*CH,(i+1)*CH)});await SY.db.doc(SY.base+'/bk'+slot).set({t:now,n});S.bkSlot=slot;S.bkLast=now;persist();schedPush&&schedPush();renderBk()}catch(e){}}
function bkPrevGet(){try{const o=JSON.parse(localStorage.getItem(KEY_PREV)||'null');return o&&o.d&&o.d.nomina?o:null}catch(e){return null}}
function renderBkPrev(){const el=$('bkPrev');if(!el)return;const P=bkPrevGet();if(!P){el.innerHTML='';return}const d=new Date(P.t);
  el.innerHTML=`<h3 style="margin-top:14px">Lo de este dispositivo</h3><p class="note" style="margin-top:0">Llegaron datos más nuevos de otro dispositivo cuando aquí había cambios sin subir. Los de aquí están guardados por si los necesitas.</p><div class="bkr"><span>Copia del ${d.toLocaleDateString('es-ES',{day:'numeric',month:'long'})}<small>${d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</small></span><span class="bkrb"><button class="add" data-bkprevx="1">Descartar</button><button class="add" data-bkprev="1">Recuperar lo de este dispositivo</button></span></div>`}
async function bkPrevRestore(){const P=bkPrevGet();if(!P)return;try{await autoBackup(true)}catch(e){}const keep={bkSlot:S.bkSlot,bkLast:S.bkLast};S=P.d;Object.assign(S,keep);delete S._fresh;S._t=Date.now();migrateAll();localStorage.removeItem(KEY_PREV);_lastJ='';save();renderLists();render();renderBkPrev();toast('Recuperado lo de este dispositivo'+(SY.ok?' (y antes he guardado una copia de lo que había)':''))}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.bkprev!==undefined){if(t.dataset.sure)bkPrevRestore();else{t.dataset.sure=1;t.textContent='Pulsa otra vez: sustituye lo actual'}return}
  if(t.dataset.bkprevx!==undefined){if(t.dataset.sure){localStorage.removeItem(KEY_PREV);renderBkPrev();toast('Copia descartada')}else{t.dataset.sure=1;t.textContent='¿Descartar?'}return}});
setTimeout(()=>{try{renderBkPrev()}catch(e){}},0);
async function bkList(){if(!SY.ok||!SY.db)return [];const out=[];for(let s=0;s<4;s++){try{const d=await SY.db.doc(SY.base+'/bk'+s).get();if(d.exists){const m=d.data();out.push({s,t:m.t,n:m.n})}}catch(e){}}return out.sort((a,b)=>b.t-a.t)}
async function renderBk(){const el=$('bkAuto');if(!el)return;if(!SY.ok){el.innerHTML='<p class="note" style="margin:0">Las copias automáticas se guardan en tu cuenta cuando la app está sincronizada.</p>';return}const L=await bkList();
  el.innerHTML=(L.length?L.map(b=>`<div class="bkr"><span>Copia del ${new Date(b.t).toLocaleDateString('es-ES',{day:'numeric',month:'long'})}<small>${new Date(b.t).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</small></span><button class="add" data-bkres="${b.s}">Volver a esta</button></div>`).join(''):'<p class="note" style="margin:0">Aún no hay copias. La primera se hace sola hoy.</p>')+`<button class="add" id="bkNow" style="margin-top:8px">Hacer una copia ahora</button>`}
async function bkRestore(slot){try{const m=await SY.db.doc(SY.base+'/bk'+slot).get();if(!m.exists)return;const meta=m.data();let j='';for(let i=0;i<meta.n;i++){const d=await SY.db.doc(SY.base+'/bk'+slot+'-c'+i).get();const b=d.exists&&d.data();if(!b||b.t!==meta.t){toast('Esa copia está incompleta');return}j+=b.d}
  await autoBackup(true);const o=JSON.parse(j),keep={bkSlot:S.bkSlot,bkLast:S.bkLast};S=o;Object.assign(S,keep);S._t=Date.now();migrateAll();localStorage.setItem(KEY,JSON.stringify(S));_lastJ='';save();renderLists();render();toast('Copia restaurada (y antes he guardado una del estado actual)')}catch(e){toast('No se pudo restaurar')}}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;if(t.id==='bkNow'){autoBackup(true).then(()=>toast('Copia guardada'));return}
  if(t.dataset.bkres!==undefined){if(t.dataset.sure)bkRestore(+t.dataset.bkres);else{t.dataset.sure=1;t.textContent='Pulsa otra vez: sustituye lo actual'}return}});
setInterval(()=>autoBackup(),30*60*1000);setTimeout(()=>{try{renderBk()}catch(e){}},0);setTimeout(()=>autoBackup(),20000);
document.addEventListener('click',e=>{const t=e.target.closest('[data-estilo]');if(!t)return;S.estilo=t.dataset.estilo;persist();renderMode();setTimeout(()=>{try{fixHeader();layCols()}catch(_){}},50)});
function renderTips(R){const el=$('tips');if(!el)return;const T=consejos(R),N=_tipsAll?T.length:Math.min(5,T.length),IC={alerta:['ti','var(--s8)','!'],aviso:['ti','var(--s4)','!'],info:['ti','var(--s1)','i'],bien:['ti','var(--s3)','✓']};
  el.innerHTML=T.slice(0,N).map(t=>{const c=IC[t.nivel]||IC.info;return `<div class="cons"><span class="tic" style="background:${c[1]}">${c[2]}</span><div><b>${t.tit}</b><p>${t.txt}</p></div></div>`}).join('');
  const m=$('tipsMore');if(m){m.hidden=T.length<=5;m.textContent=_tipsAll?'Ver menos':`Ver los ${T.length} consejos`}}
function toast(t,ms,undo){const el=$('toast');if(!el)return;toast._u=typeof undo==='function'?undo:null;if(toast._u){el.innerHTML='<span class="tmsg"></span><button type="button" class="tundo">Deshacer</button>';el.querySelector('.tmsg').textContent=t;ms=Math.max(ms||0,5000)}else el.textContent=t;el.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>{el.hidden=true;toast._u=null},ms||Math.max(2200,Math.min(9000,t.length*55)))}
function modo(){return S.modo==='completo'?'completo':'sencillo'}
function renderMode(){document.body.classList.toggle('mod',(S.estilo||'mod')==='mod');document.querySelectorAll('[data-estilo]').forEach(b=>b.classList.toggle('on',b.dataset.estilo===(S.estilo||'mod')));const sm=modo()==='sencillo';document.body.classList.toggle('simple',sm);document.querySelectorAll('[data-modo]').forEach(b=>b.classList.toggle('on',b.dataset.modo===modo()));
  
  const on=document.querySelector('#tabsAll button.on');if(sm&&on&&['nomina','ajustes','cobee','renta'].includes(on.dataset.t))document.querySelector('nav button[data-t=resumen]').click();if(typeof navUpdate==='function')navUpdate()}
let SH={t:'gasto'};
function ctas(){const o=[];S.inv.forEach(pl=>pl.p.forEach(x=>{if(isSaldo(x))o.push({id:x.id,n:(pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n})}));return o}
function ymOf(m){return S.anio+'-'+String(m).padStart(2,'0')}
function ctaApply(pid,d){const x=findProd(pid);if(!x)return;x.s=Math.round((num(x.s)+d)*100)/100}
function ctaLink(m,k,v,pid,sign){if(!pid)return null;S.ctaMov=S.ctaMov||[];const e={id:uid(),ym:ymOf(m),k,v,pid,sg:sign};S.ctaMov.push(e);ctaApply(pid,sign*v);balJournal(kLabel(k));S.ctaDef=S.ctaDef||{};S.ctaDef[k]=pid;S.ctaDef._last=pid;return e}
function ctaUnlinkE(e){const L=S.ctaMov||[],i=e?L.indexOf(e):-1;if(i<0)return false;ctaApply(e.pid,-e.sg*e.v);L.splice(i,1);balJournal('Deshecho · '+kLabel(e.k));return true}
function ctaUnlink(m,k,v){const L=S.ctaMov||[];const i=L.findIndex(e=>e.ym===ymOf(m)&&e.k===k&&(v===undefined||Math.abs(e.v-v)<0.005));if(i<0)return false;const e=L[i];ctaApply(e.pid,-e.sg*e.v);L.splice(i,1);balJournal('Borrado · '+kLabel(e.k));return true}
function ctaUnlinkAll(m,k){while(ctaUnlink(m,k));}
/* Redondeo de la tarjeta: al euro siguiente, sale de la cuenta de origen del producto del redondeo */
function redInfo(){const fi=(S.flujos||[]).findIndex(f=>f.k==='red');if(fi<0)return null;const d=findProd(S.flujos[fi].dest);return d&&d.src?{fi,src:d.src,dest:d}:null}
function redDe(v){if(!(v>0))return 0;const r=Math.round((Math.ceil(v-1e-9)-v)*100)/100;return r>0.004?r:1}
function redUpd(){const w=$('shRw');if(!w)return;const I=redInfo(),a=$('shA');const on=SH.t==='gasto'&&I&&a&&a.value===I.src;w.hidden=!on;if(!on)return;const v=parseImp(($('shV')||{}).value||''),r=redDe(v||0);$('shRedV').textContent=r>0?eur(r,2):'0 €'}
function ctaSel(k){const C=ctas();if(!C.length)return '';const d=(S.ctaDef||{})[k]||'';return `<label class="f">Cuenta (opcional)<select id="shA"><option value="">No vincular a ninguna cuenta</option>${C.map(c=>`<option value="${c.id}"${d===c.id?' selected':''}>${esc(c.n)}</option>`).join('')}</select></label><p class="note" style="margin:2px 0 0">Si eliges una cuenta, su saldo ${SH.t==='gasto'?'baja':'sube'} solo.</p>${SH.t==='gasto'&&redInfo()?`<label class="c shred" id="shRw" hidden><input type="checkbox" id="shRed" checked><span>Pagado con tarjeta: aparta <b id="shRedV">0 €</b> de redondeo (te preguntaré el lunes si lo añado a ${esc(redInfo().dest.n)})</span></label>`:''}`}
function shKey(){const c=$('shC');if(!c)return SH.t;const v=c.value;if(v==='dev'){const g=$('shG');if(!g||!g.value)return 'dev';if(g.value.startsWith('r:'))return g.value;const L=(S.presuLog||{})[shMes()]||{};const it=(L.extra||[])[+g.value.slice(2)];return 'x:'+((it&&it.n)||'').toLowerCase()}if(v.startsWith('r:'))return v;if(v==='nom')return 'nom';if(v==='nv'||v==='nf')return 'n:'+v;const t=v.startsWith('x')||v==='xn'?'x':'i';let n='';if(v==='xn'||v==='in')n=($('shN')&&$('shN').value||'').trim();else{const L=(S.presuLog||{})[shMes()]||{};const it=(t==='x'?L.extra:L.inc)[+v.slice(2)];n=it&&it.n||''}return t+':'+n.toLowerCase()}
function shMes(){if(SH.mes)return SH.mes;const n=new Date();return String(n.getFullYear())===String(S.anio)?n.getMonth()+1:(S.ctrlMes||12)}
function renderSheet(){if(!SH.gt)SH.gt=S.shGt||'var';if(SH.fresh){SH.fresh=false;const l=S.shLast;if(l&&l.t===SH.t){if(l.t==='gasto'&&l.gt)SH.gt=l.gt;SH.want={c:l.c,n:l.n,byName:l.byName}}}SH.rec=shRecent();const b=$('shBody');document.querySelectorAll('[data-sht]').forEach(x=>x.classList.toggle('on',x.dataset.sht===SH.t));const m=shMes(),L=(S.presuLog||{})[m]||{};let h='';
  if(SH.t==='gasto'){const gt=SH.gt||'var',R=ctrlRows(presuCalc(calc()),m).filter(r=>!/Ahorro|Inversi/.test(r.g));const ex=(L.extra||[]).map((x,j)=>x.n).filter(Boolean);
    const sub=`<div class="seg shgt">${[['var','Variable'],['fijo','Fijo'],['imp','Imprevisto']].map(([k,n])=>`<button data-shgt="${k}" class="${gt===k?'on':''}">${n}</button>`).join('')}</div>`;
    let sel='';if(gt==='var'){const V=R.filter(r=>r.g==='Gastos variables');sel=V.map(r=>`<option value="r:${r.id}">${esc(r.n)}</option>`).join('')+'<option value="nv">+ Nuevo gasto variable…</option>'}
    else if(gt==='fijo'){const G={};R.filter(r=>r.g!=='Gastos variables').forEach(r=>{(G[r.g]=G[r.g]||[]).push(r)});sel=Object.entries(G).map(([g,a])=>`<optgroup label="${esc(g)}">${a.map(r=>`<option value="r:${r.id}">${esc(r.n)}</option>`).join('')}</optgroup>`).join('')+'<option value="nf">+ Nuevo gasto fijo…</option>'}
    else sel=ex.map((n,j)=>`<option value="x:${j}">${esc(n)}</option>`).join('')+'<option value="xn">Otro imprevisto…</option>';
    h=sub+`<label class="f">Concepto<select id="shC">${sel}</select></label><label class="f" id="shNw"${(gt==='imp'&&!ex.length)||(gt!=='imp'&&!R.some(r=>gt==='var'?r.g==='Gastos variables':r.g!=='Gastos variables'))?'':' hidden'}>${gt==='imp'?'¿Qué es?':'Nombre del concepto nuevo'}<input id="shN" placeholder="${gt==='var'?'p. ej. Farmacia':gt==='fijo'?'p. ej. Seguro del móvil':'p. ej. Regalo'}"></label>${gt!=='imp'?`<p class="note" id="shNn" hidden style="margin:2px 0 0">Se crea en tus gastos ${gt==='var'?'variables (el presupuesto se ajustará solo con la media)':'fijos (ponle luego su importe mensual en Presupuesto)'}.</p>`:''}`}
  else if(SH.t==='ingreso'){const ex=(L.inc||[]).map(x=>x.n).filter(Boolean);const ing=L.ing!==undefined&&L.ing!=='';const RG=ctrlRows(presuCalc(calc()),m).filter(r=>!/Ahorro|Inversi/.test(r.g)&&!/^deu_/.test(r.id)&&!(S.presu.subs||[]).some(x=>x.id===r.id)),GG={};RG.forEach(r=>{(GG[r.g]=GG[r.g]||[]).push(r)});const exs=(L.extra||[]).map((x,j)=>[j,x.n]).filter(a=>a[1]);
    const devSel=`<label class="f" id="shDw" hidden>¿De qué gasto es?<select id="shG">${Object.entries(GG).sort((x,y)=>(x[0]==='Gastos variables'?-1:0)-(y[0]==='Gastos variables'?-1:0)).map(([g,a])=>`<optgroup label="${esc(g)}">${a.map(r=>`<option value="r:${r.id}">${esc(r.n)}</option>`).join('')}</optgroup>`).join('')}${exs.length?`<optgroup label="Imprevistos">${exs.map(([j,n])=>`<option value="x:${j}">${esc(n)}</option>`).join('')}</optgroup>`:''}</select></label><p class="note" id="shDn" hidden style="margin:2px 0 0">Se resta de ese gasto: si pagaste 100 € en restaurantes y te devuelven 80 €, contará que gastaste 20 €.</p>`;
    h=`<label class="f">Concepto<select id="shC"><option value="nom">Nómina (lo que te ha llegado)</option><option value="dev">Te devuelven parte de un gasto (Bizum…)</option>${ex.map((n,j)=>`<option value="i:${j}">${esc(n)}</option>`).join('')}<option value="in">Nuevo (bizum, devolución…)</option></select></label><label class="f" id="shNw" hidden>¿De qué es?<input id="shN" placeholder="p. ej. Bizum de Ana"></label>${devSel}<p class="note" id="shNomN" style="margin:2px 0 0">${ing?`Ya tenías apuntada ${eur(num(L.ing),2)}: se sustituye.`:`Prevista: ${eur(ingresoMes(presuCalc(calc()),m).v,2)}.`}</p>`}
  else if(SH.t==='cobee'){h=`<label class="f">Tipo<select id="shC">${CCATS.filter(([c])=>c!=='seguro'&&c!=='guarderia'||num(S.cobee[c])).map(([c,n])=>`<option value="${c}">${n}</option>`).join('')}</select></label><label class="f">Fecha<input type="date" id="shF" value="${hoy()}"></label>`}
  else if(SH.t==='tras'){const P=[];S.inv.forEach(pl=>pl.p.forEach(x=>(isSaldo(x)||x.t==='fijo')&&P.push({id:x.id,n:(pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n,v:val(x)})));const T=S.trasDef||{};
    const op=sel=>P.map(o=>`<option value="${o.id}"${sel===o.id?' selected':''}>${esc(o.n)} (${eur(o.v)})</option>`).join('');
    h=`<label class="f">Sale de<select id="shFrom">${op(T.f||'')}</select></label><label class="f">Va a<select id="shTo">${op(T.t||(P[1]&&P[1].id)||'')}${(S.deudas||[]).filter(d=>num(d.pend)).length?`<optgroup label="Amortizar un préstamo">${(S.deudas||[]).filter(d=>num(d.pend)).map(d=>`<option value="deu:${d.id}"${SH.deu===d.id?' selected':''}>${esc(d.n)} (quedan ${eur(deudaHoy(d))})</option>`).join('')}</optgroup>`:''}</select></label>
    <div id="shAm"${SH.deu?'':' hidden'}><div class="seg" style="margin-top:10px" id="shAmModo"><button type="button" data-ammodo="plazo" class="${(SH.amModo||'plazo')==='plazo'?'on':''}">Reducir plazo</button><button type="button" data-ammodo="cuota" class="${SH.amModo==='cuota'?'on':''}">Reducir cuota</button></div><label class="f">Comisión del banco (%), se paga aparte<input type="text" inputmode="decimal" id="shAmCom" value="${SH.deu?amComDef(SH.deu):''}" placeholder="0 si tu contrato no la tiene"></label><p class="note" id="shAmInfo" style="margin:6px 0 0"></p></div>
    <p class="note" style="margin:4px 0 0" id="shTrNote">${SH.deu?'Amortizar no es un gasto: baja el saldo de la cuenta y lo que debes.':'No cuenta como gasto ni como aportación: solo mueve el saldo de una cuenta a otra.'}</p>`}
  else h=`<p class="note" style="margin:4px 0">Lo que te ha redondeado Trade Republic. Se suma al producto de destino y a la inversión del mes.</p>`;
  {const ch=shChips(),ci=h.indexOf('<label class="f">');if(ch&&ci>=0)h=h.slice(0,ci)+ch+h.slice(ci)}
  b.innerHTML=h+`<label class="f">Importe (€)<input type="text" inputmode="decimal" id="shV" placeholder="0,00"></label>`+(SH.t==='gasto'||SH.t==='ingreso'?`<label class="f">Mes<select id="shMesSel">${MESES.map((n,i)=>`<option value="${i+1}"${shMes()===i+1?' selected':''}>${n} ${S.anio}${(()=>{const d=new Date();return String(d.getFullYear())===String(S.anio)&&d.getMonth()===i?' (este mes)':''})()}</option>`).join('')}</select></label>`:'')+(SH.t==='gasto'||SH.t==='ingreso'?'<div id="shAw"></div>':'')+(SH.t!=='cobee'&&SH.t!=='tras'?`<p class="note" style="margin:4px 0 0">Se apunta en ${MESES[m-1].toLowerCase()}.</p>`:'');
  const upA=()=>{const w=$('shAw');if(w)w.innerHTML=ctaSel(shKey());redUpd()};const c=$('shC');if(c)c.onchange=()=>{const w=$('shNw');if(w)w.hidden=!(c.value==='xn'||c.value==='in');const nn0=$('shNn');if(nn0)nn0.hidden=!(c.value==='nv'||c.value==='nf');if(c.value==='nv'||c.value==='nf'){const w=$('shNw');if(w)w.hidden=false}const nn=$('shNomN');if(nn)nn.hidden=c.value!=='nom';const dw=$('shDw');if(dw){dw.hidden=c.value!=='dev';$('shDn').hidden=c.value!=='dev'}upA()};const g2=$('shG');if(g2)g2.onchange=upA;if(c)c.addEventListener('change',()=>{document.querySelectorAll('.shchip.on').forEach(x=>x.classList.remove('on'))});if(SH.want){const w=SH.want;SH.want=null;shApply(w)}upA();$('shMsg').textContent='';{const ms=$('shMesSel');if(ms)ms.onchange=()=>{const v=$('shV').value;SH.mes=+ms.value;renderSheet();$('shV').value=v}}}
function shSave(){const v=parseImp($('shV').value);if(v===null){$('shMsg').textContent='Pon el importe.';return}_why=SH.t==='tras'?'Traspaso':SH.t==='cobee'?'Cobee':SH.t==='red'?'Redondeo':'Apunte';
  {const c=$('shC');if(c&&(c.value==='nv'||c.value==='nf')){const nm=(($('shN')||{}).value||'').trim();if(!nm){$('shMsg').textContent='Ponle nombre al concepto nuevo.';return}const lst=c.value==='nv'?'variables':'fijos';S.presu[lst]=S.presu[lst]||[];const it={id:uid(),n:nm,v:0};S.presu[lst].push(it);save();const o=document.createElement('option');o.value='r:'+it.id;o.textContent=nm;c.appendChild(o);c.value='r:'+it.id}}const m=shMes();const acc=$('shA')?$('shA').value:'',key=shKey();S.presuLog[m]=S.presuLog[m]||{rows:{}};const L=S.presuLog[m];L.rows=L.rows||{};let msg='',undo=null;
  if(SH.t==='gasto'){const c=$('shC').value;if(c.startsWith('r:')){const id=c.slice(2);L.rows[id]=movs(L.rows[id]).concat([v]);msg=$('shC').selectedOptions[0].textContent;undo=undoRow(m,id,v)}else if(c.startsWith('x:')){const it=L.extra[+c.slice(2)];it.v=movs(it.v).concat([v]);msg=it.n;undo=undoItem(m,'extra',it,v,false)}else{const n=($('shN').value||'Imprevisto').trim(),rid=impRedirect(n);if(rid){L.rows[rid]=movs(L.rows[rid]).concat([v]);msg=n;undo=undoRow(m,rid,v)}else{L.extra=L.extra||[];const it=L.extra.find(x=>(x.n||'').toLowerCase()===n.toLowerCase());if(it){it.v=movs(it.v).concat([v]);undo=undoItem(m,'extra',it,v,false)}else{const ni={n,v:[v]};L.extra.push(ni);undo=undoItem(m,'extra',ni,v,true)}msg=n}}}
  else if(SH.t==='ingreso'&&$('shC').value==='dev'){const g=$('shG')&&$('shG').value;if(!g){$('shMsg').textContent='No tienes gastos a los que asignarlo.';return}if(g.startsWith('r:')){const id=g.slice(2);L.rows[id]=movs(L.rows[id]).concat([-v]);msg='Devolución de '+$('shG').selectedOptions[0].textContent;undo=undoRow(m,id,-v)}else{const it=L.extra[+g.slice(2)];it.v=movs(it.v).concat([-v]);msg='Devolución de '+it.n;undo=undoItem(m,'extra',it,-v,false)}
    if(acc){const ce=ctaLink(m,key,-v,acc,-1);const cn=ctas().find(c=>c.id===acc);msg+=' · sumado a '+(cn?cn.n:'la cuenta');{const u0=undo;undo=()=>{const r=u0();if(r&&!ctaUnlinkE(ce))ctaUnlink(m,key,-v);return r}}}save();renderLists();render();if(typeof renderControl==='function')renderControl();$('sheet').hidden=true;toast(msg+' · −'+eur(v,2)+' de gasto',5500,shUndoFn(undo,msg));return}
  else if(SH.t==='ingreso'&&$('shC').value==='nom'){const prevI=L.ing,snap=(S.ctaMov||[]).filter(e=>e.ym===ymOf(m)&&e.k==='nom').map(e=>Object.assign({},e));ctaUnlinkAll(m,'nom');L.ing=v;msg='Nómina';undo=()=>{if(L.ing!==v)return false;if(acc)ctaUnlink(m,'nom',v);if(prevI===undefined)delete L.ing;else L.ing=prevI;snap.forEach(e=>{ctaApply(e.pid,e.sg*e.v);S.ctaMov=S.ctaMov||[];S.ctaMov.push(e)});return true}}
  else if(SH.t==='ingreso'){const c=$('shC').value;if(c.startsWith('i:')){const it=L.inc[+c.slice(2)];it.v=movs(it.v).concat([v]);msg=it.n;undo=undoItem(m,'inc',it,v,false)}else{const n=($('shN').value||'Entrada extra').trim();L.inc=L.inc||[];const it=L.inc.find(x=>(x.n||'').toLowerCase()===n.toLowerCase());if(it){it.v=movs(it.v).concat([v]);undo=undoItem(m,'inc',it,v,false)}else{const ni={n,v:[v]};L.inc.push(ni);undo=undoItem(m,'inc',ni,v,true)}msg=n}}
  else if(SH.t==='tras'&&$('shTo').value.startsWith('deu:')){const f=$('shFrom').value,r=amortizar(f,$('shTo').value.slice(4),v,SH.amModo||'plazo');if(r.err){$('shMsg').textContent=r.err;return}S.trasDef={f,t:''};SH.deu='';msg=r.msg}
  else if(SH.t==='tras'){const f=$('shFrom').value,to=$('shTo').value,pf=findProd(f),pt=findProd(to),snap=[pf,pt].map(p=>p?{p,d:{s:p.s,a:p.a,aR:p.aR,aS:p.aS}}:null),r=moveMoney(f,to,v);if(r){$('shMsg').textContent=r;return}S.trasDef={f,t:to};if(snap[0]&&snap[1]&&S.movs&&S.movs[0]&&Math.abs(num(S.movs[0].imp)-Math.round(v*100)/100)<0.005){const mv0=S.movs[0];undo=()=>{if(S.movs[0]!==mv0)return false;snap.forEach(o=>['s','a','aR','aS'].forEach(k=>{if(o.d[k]===undefined)delete o.p[k];else o.p[k]=o.d[k]}));S.movs.shift();return true}}const a=findProd(f),b2=findProd(to);msg=`Traspaso ${a?a.n:''} → ${b2?b2.n:''}`}
  else if(SH.t==='cobee'){S.cobeeMov=S.cobeeMov||[];const f=$('shF').value||hoy(),ce={id:uid(),f,v,cat:$('shC').value};S.cobeeMov.push(ce);undo=()=>{const i=S.cobeeMov.indexOf(ce);if(i<0)return false;S.cobeeMov.splice(i,1);return true};msg='Cobee (nómina de '+cobNomina(cobPer(f)[1])+')'}
  else{const I=redInfo(),be=I&&redPut(v,hoy(),I.src,'Redondeo apuntado a mano');if(!be){$('shMsg').textContent='Configura antes el redondeo en Inversiones (producto y cuenta de origen).';return}msg='Redondeo apartado (te preguntaré el lunes)';undo=()=>redTake(be.id)}
  if(SH.t==='gasto'||SH.t==='ingreso'||SH.t==='cobee'){const sc=$('shC');if(sc){const o=sc.selectedOptions[0],bn=/^(x|i):\d+$/.test(sc.value)||sc.value==='xn'||sc.value==='in';S.shLast={t:SH.t,gt:SH.gt,c:sc.value,byName:bn,n:bn?(sc.value==='xn'||sc.value==='in'?($('shN')&&$('shN').value||'').trim():(o?o.textContent.trim():'')):''}}}
  if(acc&&(SH.t==='gasto'||SH.t==='ingreso')){const ce=ctaLink(m,key,v,acc,SH.t==='gasto'?-1:1);const cn=ctas().find(c=>c.id===acc);msg+=' · '+(SH.t==='gasto'?'restado de ':'sumado a ')+(cn?cn.n:'la cuenta');if(undo&&key!=='nom'){const u0=undo;undo=()=>{const r=u0();if(r&&!ctaUnlinkE(ce))ctaUnlink(m,key,v);return r}}}
  if(SH.t==='gasto'&&acc){const I=redInfo(),cb=$('shRed'),rd=redDe(v);if(I&&acc===I.src&&cb&&cb.checked&&rd>0){const fe=m===mesActual()?hoy():S.anio+'-'+String(m).padStart(2,'0')+'-01',be=redPut(rd,fe,acc,msg.split(' · ')[0]);if(be){msg+=' + redondeo '+eur(rd,2)+' apartado';const u1=undo;undo=()=>{const r=u1?u1():true;if(r)redTake(be.id);return r}}}}
  save();renderLists();render();if(typeof renderControl==='function')renderControl();$('sheet').hidden=true;toast('Apuntado: '+msg+' · '+eur(v,2),5500,shUndoFn(undo,msg))}
function cobNow(){const t=hoy();return cobPer(t)}
function renderCobeeNow(){const el=$('cobNowKpis');if(!el)return;const [y,k]=cobNow(),M=cobMovs(y,k),e=cobEff(y,k),tot=CCATS.reduce((a,[c])=>a+e[c],0),plan=CCATS.reduce((a,[c])=>a+num(S.cobee[c]),0);
  $('cobNowTit').textContent='Cobee que irá en la nómina de '+cobNomina(k);
  const dfin=new Date(y,k-1,cobCorte()-1),dl=Math.max(0,Math.round((dfin-hoyLocal())/864e5));
  el.innerHTML=[['Llevas gastado',eur(tot,2),M.length+(M.length===1?' gasto apuntado':' gastos apuntados')],['Te queda',`<span class="${plan-tot<0?'neg':'pos'}">${eur(plan-tot,2)}</span>`,'De '+eur(plan)+' previstos'],['Se descontará en',cobNomina(k)[0].toUpperCase()+cobNomina(k).slice(1),dl?`Lo que gastes en ${dl} días más también va a esta nómina`:'Hoy es el último día para esta nómina']].map(([l,v,n])=>`<div class="kpi"><div class="l">${l}</div><div class="v" style="font-size:18px">${v}</div><div class="n">${n}</div></div>`).join('');
  $('cobNowBar').innerHTML=`<i style="width:${plan?Math.min(100,tot/plan*100):0}%;background:${tot>plan?'var(--s8)':'var(--s3)'}"></i>`;$('cobNowPct').textContent=plan?`${eur(tot,2)} de ${eur(plan)}`:eur(tot,2);$('cobNowPct').title=plan?pct(tot/plan*100):'';
  const qc=$('cobQc');if(qc&&!qc.options.length)qc.innerHTML=CCATS.filter(([c])=>c!=='seguro'&&c!=='guarderia'||num(S.cobee[c])).map(([c,n])=>`<option value="${c}">${n}</option>`).join('');const qf=$('cobQf');if(qf&&!qf.value)qf.value=hoy();
  $('cobNowChips').innerHTML=M.slice().reverse().map(e=>`<span class="chip" title="${fecha(e.f)}">${fecha(e.f).slice(0,5)} · ${eur(num(e.v),2)}<button data-cobdel="${e.id}" aria-label="Quitar">×</button></span>`).join('');
  $('cobNowNote').textContent='Apunta cada gasto el día que lo haces y la app lo coloca solo en su mes y su nómina.'}
function renderCobMini(){{const ci=$('cobCorteIn');if(ci&&document.activeElement!==ci)ci.value=S.cobCorte||''}const el=$('cobMiniBar');if(!el)return;const [y,k]=cobPer(hoy()),e=cobEff(y,k),tot=CCATS.reduce((a,[c])=>a+e[c],0),plan=CCATS.reduce((a,[c])=>a+num(S.cobee[c]),0);
  $('cobMiniTit').textContent='Cobee para la nómina de '+cobNomina(k);el.innerHTML=`<i style="width:${plan?Math.min(100,tot/plan*100):0}%;background:${tot>plan?'var(--s8)':'var(--s3)'}"></i>`;$('cobMiniV').textContent=plan?`${eur(tot,2)} de ${eur(plan)}`:eur(tot,2);
  $('cobMiniN').innerHTML=`${plan?`De ${eur(plan)} previstos · te quedan <b class="${plan-tot<0?'neg':'pos'}">${eur(plan-tot,2)}</b>. `:''}Se descuenta en la nómina de ${cobNomina(k)}. Apunta cada gasto con «+ Apuntar» → Cobee.`}
function renderCobeeLog(){const el=$('cobLog');if(!el)return;const n0=new Date();const M=S.cobMesN||(+S.anio===n0.getFullYear()?n0.getMonth()+1:12);
  const key=M===1?'pd':String(M-1),l=M===1?(S.cobeePrevDic||{}):((S.cobeeLog||{})[M-1]||{});const mv=M===1?cobMovs(+S.anio-1,12):cobMovs(S.anio,M-1);
  el.innerHTML=`<label class="f" style="max-width:240px">Mes de la nómina<select id="cobMesSel">${MESES.map((n,i)=>`<option value="${i+1}"${i+1===M?' selected':''}>${n}</option>`).join('')}</select></label>${mv.length?`<p class="note">Gastos apuntados uno a uno que se descuentan en esta nómina: <b>${eur(mv.reduce((a,e)=>a+num(e.v),0),2)}</b> (se suman a lo de abajo).</p>`:''}
  <div class="pf" style="margin-top:8px">${CCATS.map(([k,n])=>`<label class="mini"><span>${n} descontado €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-cl="${key}.${k}" value="${l[k]??''}" placeholder="${num(S.cobee[k])||''}"></label>`).join('')}</div>
  <button class="add" data-clclear="${key}" style="margin-top:8px">Borrar lo apuntado en ${MESES[M-1].toLowerCase()}</button>`}
function cobNomMes(){const [y,k]=cobPer(hoy());return k===12?[y+1,1]:[y,k+1]}
function renderCobeeLogTable(){const el=$('cobLogTable');if(!el)return;let tr=0,tp=0;const plan=CCATS.reduce((a,[k])=>a+num(S.cobee[k]),0),[ny,nm]=cobNomMes(),n0=new Date(),cy=n0.getFullYear(),cm=n0.getMonth()+1;
  el.innerHTML=`<tr><th>Mes</th><th>Previsto</th><th>Descontado</th><th>Diferencia</th></tr>`+MESES.map((n,i)=>{const M=i+1,r=cobeeMesAnterior(M).c,cur=ny===+S.anio&&nm===M,fut=+S.anio>cy||(+S.anio===cy&&M>cm);tp+=plan;if(r!==null)tr+=r;
    return `<tr${cur?' class="curm"':''}><td>${n}${cur?' <span class="autot">acumulando</span>':''}</td><td>${eur(plan,2)}</td><td>${r===null?'<span style="color:var(--muted)">—</span>':eur(r,2)}</td><td>${r===null||cur||fut?'':`<span class="${r>plan?'neg':'pos'}">${sg(r-plan)}</span>`}</td></tr>`}).join('')+
  `<tr class="tot"><td>Total ${S.anio}</td><td>${eur(tp)}</td><td colspan="2">${eur(tr)} <span style="color:var(--muted);font-weight:400;font-size:12px">descontado</span></td></tr>`}
// Presupuesto: previsto vs real por mes
function movs(v){if(Array.isArray(v))return v;if(v===undefined||v===''||v===null)return [];return [num(v)]}
function apExtra(m){return ((S.aportExtra||{})[S.anio+'-'+String(m).padStart(2,'0')])||{}}
function aportRows(mm){const r=[],EX=mm?apExtra(mm):{};S.inv.forEach(pl=>pl.p.forEach(x=>{if(x.ext||!(mon(x)>0||Math.abs(num(EX[x.id]))>0.004))return;r.push({id:'ap_'+x.id,pid:x.id,f:x.f||'m',m:num(x.m),wd:x.f==='s'&&x.wd!==undefined&&x.wd!==''?+x.wd:-1,d2:x.f==='d'?[Math.round(num(x.dia))||1,Math.round(num(x.dia2))||15]:null,ref:x.f==='q'&&/^\d{4}-\d{2}-\d{2}$/.test(x.ref||'')?x.ref:'',n:(pl.nombre&&pl.nombre.trim().toLowerCase()!==String(x.n).trim().toLowerCase()?pl.nombre+' · ':'')+x.n,plan:mon(x),liq:clase(x)==='aho',tras:clase(x)==='tras',dia:(x.f||'m')==='m'?Math.round(num(x.dia)):0})}));
  (S.autoTras||[]).forEach(t=>{const c=t.clase||'tras',v=num(t.v),d=Math.round(num(t.dia));if(c==='tras'||!v||!t.f||!t.t||t.f===t.t)return;const a=findProd(t.f),b=findProd(t.t);if(!a||!b)return;if(t.fin&&mm&&new Date(+S.anio,mm-1,1)>new Date(t.fin+'T00:00'))return;r.push({id:'tr_'+t.id,tx:true,pid:t.t,f:'m',m:v,wd:-1,d2:null,ref:'',n:a.n+' → '+b.n,plan:v,liq:c==='aho',tras:false,dia:d||0})});
  (S.flujos||[]).forEach(f=>{const d=findProd(f.dest);if(!d||!(mon(f)>0||(mm&&flujoMes(f,+S.anio,mm)>0)))return;r.push({id:'fl_'+f.k,fk:f.k,pid:d.id,n:f.n+' → '+d.n,plan:mon(f),liq:isLiquido(d),dia:0,ext:!!f.ext})});return r}
const DSEM=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
function diasSemana(y,m,wd,hasta){let n=0;const dm=new Date(y,m,0).getDate();for(let d=1;d<=dm;d++){const f=new Date(y,m-1,d);if(f.getDay()===wd&&(!hasta||f<=hasta))n++}return n}
function diasQuincena(y,m,ref,hasta){const [ry,rm,rd]=ref.split('-').map(Number),r0=Date.UTC(ry,rm-1,rd),dm=new Date(y,m,0).getDate();let n=0;for(let d=1;d<=dm;d++){const u=Date.UTC(y,m-1,d),k=Math.round((u-r0)/864e5);if(((k%14)+14)%14===0&&(!hasta||new Date(y,m-1,d)<=hasta))n++}return n}
function apPlan(row,m){return row.d2?row.m:row.wd>=0?row.m*diasSemana(+S.anio,m,row.wd):row.ref?row.m*diasQuincena(+S.anio,m,row.ref):row.plan}
function aportStat(row,m,hasta){const y=+S.anio,t=hasta||hoyLocal(),fin=new Date(y,m,0),done=fin<=t;
  if(row.d2){const n=row.d2.filter(d=>fechaCobro(y,m-1,d)<=t).length;return {v:Math.round(row.m/2*n*100)/100,due:n>0,done}}
  if(row.wd>=0){const n=diasSemana(y,m,row.wd,t);return {v:row.m*n,due:n>0,done}}
  if(row.ref){const n=diasQuincena(y,m,row.ref,t);return {v:row.m*n,due:n>0,done}}
  const d=row.dia>0?fechaCobro(y,m-1,row.dia):fin;return {v:row.plan,due:d<=t,done:d<=t}}
function aportDue(row,m){return aportStat(row,m).due}
function ledKey(m,id){return S.anio+'-'+m+'|'+id}
function esBanco(x){return !!x&&(isSaldo(x)||x.t==='fijo')}
const CLASES=[['aho','Ahorro'],['inv','Inversión'],['tras','Traspaso (no cuenta)']];
function claseAuto(x){return esTras(x)?'tras':isLiquido(x)?'aho':'inv'}
function clase(x){return ['aho','tras','inv'].includes(x&&x.clase)?x.clase:claseAuto(x)}
function claseSel(attr,val){return `<label class="mini clsel"><span>Cuenta como</span><select ${attr}>${CLASES.map(([v,n])=>`<option value="${v}"${val===v?' selected':''}>${n}</option>`).join('')}</select></label>`}
function esTras(x){const s=x&&x.src&&findProd(x.src);return esBanco(x)&&esBanco(s)&&s!==x}
function bankAccs(){const o=[];S.inv.forEach(pl=>pl.p.forEach(x=>{if(isSaldo(x)||x.t==='fijo')o.push({id:x.id,n:(pl.nombre&&pl.nombre!==x.n?pl.nombre+' · ':'')+x.n})}));return o}
function renderTras(){const el=$('traList');if(!el)return;const A=bankAccs(),L=S.autoTras||[];const op=(sel)=>(sel&&A.some(c=>c.id===sel)?'':'<option value="" selected>Elige cuenta</option>')+A.map(c=>`<option value="${c.id}"${sel===c.id?' selected':''}>${esc(c.n)}</option>`).join('');
  el.innerHTML=L.length?L.map((t,i)=>{let nxD=null;const nx=(()=>{const d=Math.round(num(t.dia));if(!d)return '';const tt=hoyLocal();let c=fechaCobro(tt.getFullYear(),tt.getMonth(),d);if(c<=tt)c=fechaCobro(tt.getFullYear(),tt.getMonth()+1,d);nxD=c;return c.toLocaleDateString('es-ES',{day:'numeric',month:'short'})})();
    return `<div class="trow"><label class="mini"><span>Sale de</span><select data-tr="${i}.f">${op(t.f)}</select></label><span class="tarr">→</span><label class="mini"><span>Va a</span><select data-tr="${i}.t">${op(t.t)}</select></label><label class="mini"><span>Importe €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-tr="${i}.v" value="${t.v||''}"></label><label class="mini"><span>Día del mes</span><input type="text" inputmode="decimal" data-num="1" min="1" max="31" inputmode="numeric" data-tr="${i}.dia" value="${t.dia||''}" placeholder="1–31"></label><label class="mini tfin"><span>Hasta (opcional)</span><input type="date" data-tr="${i}.fin" value="${t.fin||''}" min="${hoy()}"></label>${claseSel(`data-tr="${i}.clase"`,t.clase||'tras')}<button class="x" data-trdel="${i}" aria-label="Quitar">×</button>${(()=>{const fl=t.fin?new Date(t.fin+'T00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'}):'';const nxd=nx&&t.fin&&nxD>new Date(t.fin+'T23:59');return nx||fl?`<span class="tnx">${nx&&!nxd?'Próximo: '+nx:'No quedan más traspasos'}${fl?` · se quita solo después del ${fl}`:' · sin fecha de fin'}</span>`:''})()}</div>`}).join(''):(A.length<2?'<p class="note">Necesitas al menos dos cuentas bancarias abajo.</p>':'')}
function tagM(y,m){return +y!==new Date().getFullYear()?' · '+MESES[m-1].toLowerCase()+' '+y:''}
/* Ejecuta fn con el contexto de otro año (datos del año, S.anio) sin tocar el año que se está viendo */
function enYear(y,fn){y=String(y);if(y===String(S.anio))return fn();const sv=S.anio,cur={};YKEYS.forEach(k=>cur[k]=S[k]);const has=!!(S.ejer&&S.ejer[y]);let d=has?S.ejer[y]:null,j0='';
  if(!d){d=pickYear();if(d.ded)d.ded.fix={};d.cobeePrevDic={};d.cobeeLog={};d.presuLog={};d.rcm=[];if(d.presu)d.presu.desdeMes=1}else j0=JSON.stringify(d);
  try{YKEYS.forEach(k=>{if(d[k]!==undefined)S[k]=clone(d[k]);else delete S[k]});if(!S.presuLog)S.presuLog={};if(!S.presu)S.presu=clone(cur.presu||{});S.anio=y;return fn()}
  finally{if(has){const o=pickYear();if(JSON.stringify(o)!==j0)S.ejer[y]=o}S.anio=sv;YKEYS.forEach(k=>{if(cur[k]===undefined)delete S[k];else S[k]=cur[k]})}}
function syncTras(){const now=new Date(),cy=now.getFullYear(),cm=now.getMonth()+1;if(!S.traDesde)S.traDesde=hoy();const [dy,dm,dd]=S.traDesde.split('-').map(Number);S.traLed=S.traLed||{};let ch=false;const tl=hoyLocal();
  (S.autoTras||[]).forEach(t=>{const d=Math.round(num(t.dia)),v=Math.round(num(t.v)*100)/100;if(!d||!v||!t.f||!t.t||t.f===t.t)return;if(!t.alta)t.alta=hoy();const [ay,am,ad]=t.alta.split('-').map(Number);
    const from=new Date(Math.max(new Date(dy,dm-1,dd),new Date(ay,am-1,ad)));
    for(let y=Math.max(dy,ay,cy-1);y<=cy;y++)for(let m=1;m<=(y<cy?12:cm);m++){const k=y+'-'+m+'|'+t.id;if(S.traLed[k])continue;const f=fechaCobro(y,m-1,d);if(f>tl)continue;if(t.fin&&f>new Date(t.fin+'T23:59'))continue;
      if(f<=from){continue}
      const a=findProd(t.f),b=findProd(t.t);if(!a||!b)continue;a.s=Math.round((num(a.s)-v)*100)/100;b.s=Math.round((num(b.s)+v)*100)/100;S.traLed[k]={v,f:t.f,t:t.t};autoLog({k:'tra',key:k,v,from:t.f,to:t.t,txt:'Traspaso automático'+tagM(y,m)});ch=true}});const td=hoy(),n0=(S.autoTras||[]).length;S.autoTras=(S.autoTras||[]).filter(t=>!(t.fin&&t.fin<td));if(S.autoTras.length!==n0){ch=true;if(typeof renderTras==='function')setTimeout(renderTras,0)}return ch}
function syncCargos(){const now=new Date(),cy=now.getFullYear(),cm=now.getMonth()+1;if(!S.chgDesde){S.chgDesde=hoy();S.chgLed={}}const [dy,dm,dd]=S.chgDesde.split('-').map(Number);S.chgLed=S.chgLed||{};let ch=false;
  for(let y=Math.max(dy,cy-1);y<=cy;y++){if(enYear(y,()=>chgYear(y,y<cy?12:cm,dy,dm,dd)))ch=true}return ch}
function chgYear(y,mMax,dy,dm,dd){let ch=false;
  const items=m=>{const o=[];deudaFijos(m).forEach(x=>{const d=(S.deudas||[]).concat(S.deudasFin||[]).find(q=>'deu_'+q.id===x.id);if(d&&d.src)o.push({id:x.id,src:d.src,dia:x.dia})});(S.presu.subs||[]).forEach(x=>{if(x.src)o.push({id:x.id,src:x.src,dia:num(x.dia),mes:x.f==='a'?num(x.mes):0,sub:1})});return o};const RI=redInfo();
  for(let m=1;m<=mMax;m++){if(y*100+m<dy*100+dm)continue;const L=((S.presuLog||{})[m]||{}).rows||{};
    items(m).forEach(it=>{if(it.mes&&it.mes!==m)return;const k=y+'-'+m+'|'+it.id,led=S.chgLed[k];if(led&&led.lock)return;const acc=findProd(it.src);if(!acc)return;const q=realM(L,it.id,m),tgt=Math.round((q.v===undefined?0:q.v)*100)/100;
      let prev=led?led.v:0;if(!led&&y===dy&&m===dm&&it.dia&&it.dia<=dd)prev=tgt;
      const dl=Math.round((tgt-prev)*100)/100;let red=null;if(Math.abs(dl)>0.004){acc.s=Math.round((num(acc.s)-dl)*100)/100;ch=true;
        if(it.sub&&RI&&it.src===RI.src&&dl>0){const rd=Math.round((redDe(tgt)-num(led&&led.r))*100)/100;if(rd>0.004){const fe=y+'-'+String(m).padStart(2,'0')+'-'+String(Math.min(28,Math.max(1,it.dia||1))).padStart(2,'0'),be=redPut(rd,fe<=hoy()?fe:hoy(),it.src,chgName(it.id));if(be)red={id:be.id,v:rd}}}
        let dprev=null;if(dl>0&&/^deu_/.test(it.id)){const dd=(S.deudas||[]).find(q=>'deu_'+q.id===it.id);if(dd)dprev=deudaAvanza(dd)}autoLog({k:'chg',key:k,v:dl,from:acc.id,txt:chgName(it.id)+tagM(y,m)+(red?' + redondeo '+eur(red.v,2):''),red,dprev,did:dprev?it.id.slice(4):undefined})}
      if(!led||led.v!==tgt||led.src!==it.src){if(led&&led.src!==it.src&&led.v){const old=findProd(led.src);if(old){old.s=Math.round((num(old.s)+led.v)*100)/100;acc.s=Math.round((num(acc.s)-led.v)*100)/100}}S.chgLed[k]={v:tgt,src:it.src};if(led&&led.r)S.chgLed[k].r=led.r;ch=true}if(red)S.chgLed[k].r=Math.round((num(led&&led.r)+red.v)*100)/100})}
  return ch}
function syncAportes(dry){const now=new Date(),cy=now.getFullYear(),cm=now.getMonth()+1;if(!S.aportDesde)return false;S.aportLed=S.aportLed||{};let ch=false;
  for(let y=Math.max(Math.floor(S.aportDesde/100),cy-1);y<=cy;y++){if(enYear(y,()=>apYear(dry,y<cy?12:cm)))ch=true}
  if(ch&&!dry){applyRegla()}return ch}
function apYear(dry,mMax){let ch=false;
  const rows=aportRows();for(let m=1;m<=mMax;m++){if(+S.anio*100+m<S.aportDesde)continue;const L=((S.presuLog||{})[m]||{}).rows||{};
    rows.forEach(row=>{if(row.fk||row.tx)return;{const pp=findProd(row.pid);if(pp&&pp.src&&!findProd(pp.src))return}const k=ledKey(m,row.id),led=S.aportLed[k];if(led&&led.lock)return;const man=row.ext?undefined:rowReal(L[row.id]);let tgt,auto;
      let dn=true;if(man!==undefined){tgt=man;auto=false}else if(led&&led.auto&&led.done!==false){tgt=led.v;auto=true}else{const st=aportStat(row,m);if(st.due){tgt=st.v;auto=true;dn=st.done}else if(led){tgt=0;auto=true;dn=st.done}else return}
      tgt=Math.round(tgt*100)/100;let base=0;if(!led&&+S.anio*100+m===S.aportDesde&&S.aportDesdeF){const [yy,mm,dd]=S.aportDesdeF.split('-').map(Number),st0=aportStat(row,m,new Date(yy,mm-1,dd));if(st0.due)base=st0.v;else if(row.wd<0&&!row.dia)base=Math.round(row.plan*dd/new Date(yy,mm,0).getDate()*100)/100;else if(row.ref)base=0}const dl=Math.round((tgt-(led?led.v:base))*100)/100;
      if(!dry&&Math.abs(dl)>0.004){const p=findProd(row.pid),kk0=p&&!row.fk?(sh(p)||1):1,dlT=Math.round(dl/kk0*100)/100;{const src=p&&p.src&&findProd(p.src);if(src&&src!==p&&!row.fk){src.s=Math.round((num(src.s)-dl)*100)/100}autoLog({k:'ap',key:k,v:dl,vt:kk0<1?dlT:undefined,from:src&&src!==p?src.id:'',to:p?p.id:'',txt:row.n+tagM(S.anio,m)+(kk0<1?` (con la otra parte: ${eur(dlT,2)} en total)`:'')})}if(p){const r2=v=>Math.round(v*100)/100;if(row.fk){const kk=FKEY[row.fk];p[kk]=r2(num(p[kk])+dl);p.s=r2(num(p.s)+dl)}else if(isSaldo(p))p.s=r2(num(p.s)+dlT);else{p.a=r2(num(p.a)+dlT);p.s=r2(num(p.s)+dlT)}ch=true}}
      if(!led||led.v!==tgt||led.auto!==auto||(led.done!==false)!==dn){S.aportLed[k]={v:tgt,auto,done:dn};ch=true}})}
  return ch}
function autoMap(m){const o={},t=hoyLocal(),y=+S.anio,due=d=>{d=Math.round(num(d));return d>0&&fechaCobro(y,m-1,d)<=t};
  deudaFijos(m).forEach(x=>{if(due(x.dia))o[x.id]=x.v});
  (S.presu.subs||[]).forEach(x=>{if(!num(x.v)||!due(x.dia))return;if(x.f==='a'){if(num(x.mes)===m)o[x.id]=num(x.v)}else o[x.id]=num(x.v)});
  aportRows().forEach(r=>{if(r.ext)return;const led=(S.aportLed||{})[ledKey(m,r.id)];if(led&&led.auto&&led.done!==false)o[r.id]=led.v;else{const st=aportStat(r,m);if(st.due)o[r.id]=st.v}});return o}
function realM(rows,id,m){if(String(id).startsWith('fl_')){const f=(S.flujos||[]).find(q=>'fl_'+q.k===id);const n=f?(f.log||[]).filter(e=>e.f.slice(0,7)===S.anio+'-'+String(m).padStart(2,'0')).length:0;return n?{v:flujoMes(f,+S.anio,m),auto:false,fl:true}:{v:undefined,auto:false}}const v=rowReal((rows||{})[id]);let ex=0;if(String(id).startsWith('ap_'))ex=num(apExtra(m)[id.slice(3)]);if(v!==undefined)return {v:v+ex,auto:false,ex};const a=autoMap(m)[id];if(a===undefined)return Math.abs(ex)>0.004?{v:ex,auto:false,ex}:{v:undefined,auto:false};return {v:a+ex,auto:true,ex}}
function rowReal(v){const a=movs(v);return a.length?a.reduce((s,x)=>s+num(x),0):undefined}
function parseImp(t){t=String(t).trim().replace(/\s/g,'');if(!t)return null;const parts=t.split('+');let s=0;for(const p of parts){const n=parseFloat(p.replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));if(!isFinite(n))return null;s+=n}return Math.round(s*100)/100}
function cobeeMesAnterior(m){
  if(m>1){const r=cobeeMesTotal(m-1);return {mes:cobPerLbl(m-1),c:r===null?null:r}}
  const py=String(Number(S.anio)-1),pe=cobEff(py,12),pd=S.cobeePrevDic,pl=(pd&&CCATS.some(([k])=>pd[k]!==undefined&&pd[k]!=='')?pd:(pe.has?pe:null));
  const r=pl&&CCATS.some(([k])=>pl[k]!==undefined&&pl[k]!=='')?CCATS.reduce((a,[k])=>a+num(pl[k]),0):null;return {mes:'diciembre de '+py,c:r}}
function ingresoMes(B,m){
  if(S.presu.ref==='promedio')return {v:B.ingreso,nota:''};
  const R=calc(),pa=cobeeMesAnterior(m),plan=CCATS.reduce((a,[k])=>a+num(S.cobee[k]),0),c=pa.c===null?plan:pa.c;
  const ratio=R.cb.total>0?R.cb.exento/R.cb.total:1,ex=c*ratio;
  const neto=R.ord.bruto-R.ord.ss-R.retPct/100*Math.max(0,R.ord.bruto-ex-R.segEx/12)-c-R.segMes;
  return {v:neto+B.extras,nota:c?`Descuenta ${eur(c,2)} de Cobee${pa.c===null?' (previsto)':''}`:''}}
function ctrlRows(B,m){m=m||S.ctrlMes||mesActual();const r=[],LG=((S.presuLog||{})[m]||{}).rows||{};[['fijos','Gastos fijos'],['anuales','Gastos anuales (este mes)'],['subs','Suscripciones'],['variables','Gastos variables'],['ahorro','Ahorro con objetivo']].forEach(([k,g])=>presuList(k,m).forEach(x=>{const pl=planMes(k,x,m);if(esAnual(k,x)&&num(x.mes)&&!pl&&rowReal(LG[x.id])===undefined)return;r.push({id:x.id,cat:(x.cat||'').trim(),g,n:x.n+(x.deuda?' (cuota'+(x.dia?', día '+x.dia:'')+')':'')+(esAnual(k,x)&&!num(x.mes)?' (÷12)':'')+(k==='subs'&&num(x.dia)?' (día '+num(x.dia)+')':''),plan:pl})}));
  const AR=aportRows(m).filter(x=>!x.ext&&!x.tras);const lb=x=>x.n+(x.d2?' ('+eur2(x.m/2)+' los días '+x.d2[0]+' y '+x.d2[1]+')':x.dia?' (día '+x.dia+')':x.wd>=0?' ('+eur2(x.m)+' cada '+DSEM[x.wd]+')':x.f==='s'?' ('+eur2(x.m)+'/semana)':x.f==='q'?' ('+eur2(x.m)+' cada 2 semanas)':'');AR.filter(x=>x.liq).forEach(x=>r.push({id:x.id,g:'Ahorro en tus cuentas',n:lb(x),plan:apPlan(x,m)}));AR.filter(x=>!x.liq).forEach(x=>r.push({id:x.id,g:'Inversión',n:lb(x),plan:apPlan(x,m)}));
  if(rowReal(LG._inv)!==undefined)r.push({id:'_inv',g:'Inversión',n:'Aportaciones (sin desglosar)',plan:0});return r}
function renderControl(){const el=$('ctrlBox');if(!el)return;const B=presuCalc(calc()),m=S.ctrlMes||mesActual(),L=(S.presuLog||{})[m]||{rows:{}};let g0='';
  el.innerHTML=`<label class="f" style="max-width:220px">Mes<select id="ctrlMesSel">${MESES.map((n,i)=>`<option value="${i+1}"${i+1===m?' selected':''}>${n}</option>`).join('')}</select></label>
  <div style="overflow-x:auto;margin-top:8px"><table class="ctrl"><tr><th>Concepto</th><th>Previsto</th><th>Real</th><th>Diferencia</th></tr>
  <tr><td><b>Ingresos</b>${(()=>{const n=ingresoMes(B,m).nota;return n?`<div class="muted" style="font-size:11.5px;font-weight:400">${n}</div>`:''})()}</td><td>${eur(ingresoMes(B,m).v,2)}</td><td><input type="text" inputmode="decimal" data-num="1" step="0.01" data-pl="${m}._ing" value="${L.ing??''}" placeholder="Nómina real"></td><td id="cd-_ing"></td></tr>
  ${(L.inc||[]).map((x,j)=>`<tr class="xrow"><td><input data-pi="${m}.${j}.n" value="${esc(x.n)}" class="xname" placeholder="¿De qué es?" aria-label="Concepto"></td><td class="muted">Entrada extra</td><td class="realc"><div class="rin"><b id="it-${m}-${j}" class="pos">${rowReal(x.v)===undefined?'—':'+'+eur(rowReal(x.v),2)}</b><div class="addm"><input type="text" inputmode="decimal" placeholder="+ importe" data-mvin="${m}.i${j}" aria-label="Añadir importe a ${esc(x.n)}"><button class="x" data-mvadd="${m}.i${j}" aria-label="Añadir">+</button></div><div class="chips">${movs(x.v).map((v,k)=>`<span class="chip">${eur(num(v),2)}<button data-mvdel="${m}.i${j}.${k}" aria-label="Quitar">×</button></span>`).join('')}</div></div></td><td><button class="x" data-pidel="${m}.${j}" aria-label="Quitar esta entrada" title="Quitar esta entrada">×</button></td></tr>`).join('')}
  <tr><td colspan="4"><button class="add" data-piadd="${m}">+ Añadir entrada extra (bizum, devolución…)</button></td></tr>
  ${ctrlRows(B,m).map(x=>{const h=x.g!==g0?`<tr><td colspan="4" style="color:var(--text2);font-weight:600;padding-top:10px">${x.g}</td></tr>`:'';g0=x.g;return h+`<tr><td style="white-space:normal">${esc(x.n)}</td><td>${eur(x.plan,2)}</td><td class="realc"><div class="rin"><b id="rt-${x.id}">${(()=>{const r=realM(L.rows,x.id,m);return r.v===undefined?'—':eur(r.v,2)})()}</b><div class="addm"><input type="text" inputmode="decimal" placeholder="+ importe" data-mvin="${m}.${x.id}" aria-label="Añadir importe a ${esc(x.n)}"><button class="x" data-mvadd="${m}.${x.id}" aria-label="Añadir">+</button></div><div class="chips">${(()=>{const q=realM(L.rows,x.id,m);return q.ex&&Math.abs(q.ex)>0.004?`<span class="autot" title="Lo cambiaste en el Aportado del producto">${q.ex>0?'+':'−'}${eur(Math.abs(q.ex),2)} desde ${x.g==='Inversión'?'Inversiones':'Ahorro'}</span>`:''})()}${String(x.id).startsWith('fl_')?(()=>{const fi=(S.flujos||[]).findIndex(q=>'fl_'+q.k===x.id),f=S.flujos[fi];return (f&&f.log||[]).map((e,j)=>({e,j})).filter(o=>o.e.f.slice(0,7)===S.anio+'-'+String(m).padStart(2,'0')).map(o=>`<span class="chip">${eur(num(o.e.v),2)}<button data-fldel="${fi}.${o.j}" aria-label="Quitar">×</button></span>`).join('')})():''}${realM(L.rows,x.id,m).auto?'<span class="autot" title="Se ha marcado solo al pasar el día de cobro. Si te cobraron otra cantidad, añádela con +">automático</span>':''}${(String(x.id).startsWith('fl_')?[]:movs((L.rows||{})[x.id])).map((v,k)=>`<span class="chip">${eur(num(v),2)}<button data-mvdel="${m}.${x.id}.${k}" aria-label="Quitar">×</button></span>`).join('')}</div></div></td><td id="cd-${x.id}"></td></tr>`}).join('')}
  <tr><td colspan="4" style="color:var(--text2);font-weight:600;padding-top:10px">Imprevistos (sin presupuestar)</td></tr>
  ${(L.extra||[]).map((x,j)=>`<tr class="xrow"><td><input data-px="${m}.${j}.n" value="${esc(x.n)}" class="xname" aria-label="Concepto"></td><td class="muted">Sin presupuestar</td><td class="realc"><div class="rin"><b id="xt-${m}-${j}">${rowReal(x.v)===undefined?'—':eur(rowReal(x.v),2)}</b><div class="addm"><input type="text" inputmode="decimal" placeholder="+ importe" data-mvin="${m}.x${j}" aria-label="Añadir importe a ${esc(x.n)}"><button class="x" data-mvadd="${m}.x${j}" aria-label="Añadir">+</button></div><div class="chips">${movs(x.v).map((v,k)=>`<span class="chip">${eur(num(v),2)}<button data-mvdel="${m}.x${j}.${k}" aria-label="Quitar">×</button></span>`).join('')}</div></div></td><td><button class="x" data-pxdel="${m}.${j}" aria-label="Quitar este imprevisto" title="Quitar este imprevisto">×</button></td></tr>`).join('')}
  <tr><td colspan="4"><button class="add" data-pxadd="${m}">+ Añadir gasto imprevisto</button></td></tr>
  <tr class="tot"><td>Total gastado</td><td id="ct-plan"></td><td id="ct-real"></td><td id="ct-dif"></td></tr>
  <tr class="tot"><td>Te queda</td><td id="ct-lp"></td><td id="ct-lr"></td><td></td></tr></table></div>
  <p class="note">Cada gasto se apunta por separado: escribe el importe y pulsa + (o Intro) y se suma al total. También puedes poner varios de golpe, como 12,50+8+20. Para quitar uno, pulsa su ×. Las cuotas de deudas y las suscripciones se marcan solas como pagadas («automático») cuando pasa su día de cobro; si el cargo fue distinto, añade el importe real con + y sustituye al automático. Lo que no tenías previsto (una avería, un regalo…) añádelo en Imprevistos. El dinero que te entra aparte de la nómina (bizums, devoluciones…) va en «Entrada extra» y suma a lo que te queda.</p>`}
function balanceMes(m){const B=presuCalc(calc()),L=(S.presuLog||{})[m]||{rows:{}},R0=L.rows||{},IM=ingresoMes(B,m);
  const G=[['fijos','Gastos fijos','var(--s1)'],['anuales','Gastos anuales','var(--s5)'],['subs','Suscripciones','var(--s7)'],['variables','Gastos variables','var(--s2)'],['ahorro','Ahorro con objetivo','var(--s3)']];
  let pend=0,apunt=0,apP=0,apR=0;const grp=G.map(([k,n,c])=>{let p=0,r=0;presuList(k,m).forEach(x=>{const pl=planMes(k,x,m);p+=pl;const RM=realM(R0,x.id,m),v=RM.v,rr=v===undefined?pl:v;if(v===undefined){r+=pl;if(pl)pend++}else{r+=v;if(!RM.auto)apunt++}
    if(esAnual(k,x)&&num(x.mes)){const mm=num(x.v)/12;apP+=mm-pl;apR+=mm-rr}});return {k,n,c,p,r}});
  {const AR=aportRows(m).filter(x=>!x.ext&&!x.tras),acc=(liq)=>{let p=0,r=0;AR.filter(x=>x.liq===liq).forEach(x=>{const pp=apPlan(x,m);p+=pp;const q=realM(R0,x.id,m);if(q.v===undefined){r+=pp;if(pp)pend++}else{r+=q.v;if(!q.auto)apunt++}});return {p,r}};
    const a1=acc(true),a2=acc(false),lv=rowReal(R0._inv);if(lv!==undefined){a2.r+=lv;apunt++}
    if(a1.p||a1.r)grp.push({k:'ahliq',n:'Ahorro en tus cuentas',c:'var(--s6)',p:a1.p,r:a1.r});grp.push({k:'inv',n:'Inversión',c:'var(--s4)',p:a2.p,r:a2.r})}
  const nomP0=IM.v-B.extras,ingSet=!(L.ing===undefined||L.ing===''),nomR=ingSet?num(L.ing):nomP0,nomP=nomR;if(ingSet)apunt++;
  const inc=(L.inc||[]).reduce((a,x)=>a+(rowReal(x.v)||0),0),imp=(L.extra||[]).reduce((a,x)=>a+(rowReal(x.v)||0),0);if(inc||imp)apunt++;
  const gastos=grp.filter(x=>!['ahorro','ahliq','inv'].includes(x.k));gastos.push({k:'imp',n:'Imprevistos',c:'var(--s8)',p:0,r:imp});
  const destino=grp.filter(x=>['ahorro','ahliq','inv'].includes(x.k));if(Math.abs(apP)>0.005||Math.abs(apR)>0.005)destino.push({k:'apart',n:apR<0?'Usado de lo apartado para pagos anuales':'Apartado para pagos anuales',c:'var(--s5)',p:apP,r:apR});
  const ingP=nomP+B.extras,ingR=nomR+B.extras+inc,gP=gastos.reduce((a,x)=>a+x.p,0),gR=gastos.reduce((a,x)=>a+x.r,0),dP=destino.reduce((a,x)=>a+x.p,0),dR=destino.reduce((a,x)=>a+x.r,0);
  return {m,nomP,nomP0,nomR,ingSet,extras:B.extras,inc,imp,ingP,ingR,gastos,destino,gP,gR,difP:ingP-gP,difR:ingR-gR,dP,dR,libreP:ingP-gP-dP,libreR:ingR-gR-dR,tasaP:ingP?(ingP-gP)/ingP*100:0,tasaR:ingR?(ingR-gR)/ingR*100:0,pend,apunt,nota:IM.nota}}
function difSpan(x,gasto){if(Math.abs(x)<0.005)return '';const bad=gasto?x>0:x<0;return `<span class="${bad?'neg':'pos'}">${sg(x)}</span>`}
function renderBalance(){const el=$('presuTable');if(!el)return;const m=S.ctrlMes||mesActual(),b=balanceMes(m),e=eur2;
  $('balTit').textContent='Balance de '+MESES[m-1].toLowerCase();
  $('balKpis').innerHTML=[['Ingresos',b.ingR,b.ingP,''],['Gastos',b.gR,b.gP,''],[b.difR>=0?'Te sobra':'Te falta',b.difR,b.difP,b.difR<0?'neg':'pos']].map(([l,v,p,c])=>`<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${eur(Math.abs(v))}</div><div class="n">Previsto ${eur(Math.abs(p))}</div></div>`).join('');
  const mx=Math.max(b.ingR,b.gR,1);
  $('balBars').innerHTML=`<div class="hbar"><span>Ingresos</span><div><i style="width:${b.ingR/mx*100}%;background:var(--s3)"></i></div><b>${e(b.ingR)}</b></div><div class="hbar"><span>Gastos</span><div>${b.gastos.filter(x=>x.r>0).map(x=>`<i style="width:${x.r/mx*100}%;background:${x.c}" title="${x.n}: ${e(x.r)}"></i>`).join('')}</div><b>${e(b.gR)}</b></div>`;
  const tr=(l,p,r,dif,c)=>`<tr class="${c||''}"><td>${l}</td><td>${p}</td><td>${r}</td><td>${dif||''}</td></tr>`,h=t=>`<tr class="grp"><td colspan="4">${t}</td></tr>`;
  el.innerHTML=`<tr><th></th><th>Previsto</th><th>Real</th><th>Diferencia</th></tr>`+h('Ingresos')+
   tr('Nómina'+(b.ingSet?(Math.abs(b.nomR-b.nomP0)>0.5?` <span class="muted">· previsto ajustado a lo que cobraste (calculado: ${e(b.nomP0)})</span>`:''):' <span class="muted">· sin apuntar</span>'),e(b.nomP),e(b.nomR),difSpan(b.nomR-b.nomP))+
   tr('Otros ingresos (bizums, devoluciones…)',e(b.extras),e(b.extras+b.inc),difSpan(b.inc))+
   tr('Total ingresos',e(b.ingP),e(b.ingR),difSpan(b.ingR-b.ingP),'tot')+h('Gastos')+
   b.gastos.map(x=>tr(`<i class="dot" style="background:${x.c}"></i>`+x.n,e(x.p),e(x.r),difSpan(x.r-x.p,true))).join('')+
   tr('Total gastos',e(b.gP),e(b.gR),difSpan(b.gR-b.gP,true),'tot')+
   tr('Ingresos − gastos',`<span class="${b.difP<0?'neg':'pos'}">${e(b.difP)}</span>`,`<span class="${b.difR<0?'neg':'pos'}">${e(b.difR)}</span>`,difSpan(b.difR-b.difP),'tot big')+
   tr('Tasa de ahorro',pct(b.tasaP),pct(b.tasaR),'','sub')+h('Lo que te sobra, a dónde va')+
   b.destino.map(x=>tr(x.n,e(x.p),e(x.r),'')).join('')+
   tr('Sin asignar',e(b.libreP),`<span class="${b.libreR<0?'neg':''}">${e(b.libreR)}</span>`,'','tot');
  $('balNote').innerHTML=(b.apunt?'Lo <b>real</b> sale de lo que apuntas en <b>Control del mes</b>'+(b.pend?`; los ${b.pend} conceptos que aún no has apuntado cuentan con lo previsto.`:'.'):'Aún no has apuntado nada de este mes en <b>Control del mes</b>: lo real coincide con lo previsto.')+' El ahorro y la inversión no son gastos: es dinero que sigue siendo tuyo, por eso van aparte. Para ver otro mes, cámbialo en Control del mes.';
  renderAno()}
let _anoW=0;window.addEventListener('resize',()=>{const el=$('anoChart');if(el&&el.clientWidth&&Math.abs(el.clientWidth-_anoW)>20){_anoW=el.clientWidth;renderAno()}});
function desdeMes(){const d=Math.round(num(S.presu&&S.presu.desdeMes));return d>=1&&d<=12?d:1}
function anoData(){const out=[];for(let m=desdeMes();m<=12;m++){const b=balanceMes(m);out.push({m,b,real:b.apunt>0,ing:b.ingR,gas:b.gR,dif:b.difR})}return out}
function renderAno(){const el=$('anoChart');if(!el)return;{const ds=$('desdeSel');if(ds&&document.activeElement!==ds)ds.innerHTML=MESES.map((n,i)=>`<option value="${i+1}"${i+1===desdeMes()?' selected':''}>${n}</option>`).join('')}const D=anoData(),e=eur,R=D.filter(x=>x.real),cur=S.ctrlMes||mesActual();
  const sum=(a,k)=>a.reduce((t,x)=>t+x[k],0),iR=sum(R,'ing'),gR=sum(R,'gas'),iA=sum(D,'ing'),gA=sum(D,'gas');
  const rango=R.length?(R.length===1?MESES[R[0].m-1]:`${R.length} meses apuntados`):'ningún mes apuntado';
  $('anoKpis').innerHTML=R.length?[['Ingresado',e(iR),rango,''],['Gastado',e(gR),rango,''],[iR-gR>=0?'Te ha sobrado':'Te ha faltado',e(Math.abs(iR-gR)),'Tasa de ahorro '+pct(iR?(iR-gR)/iR*100:0),iR-gR<0?'neg':'pos'],[desdeMes()>1?'Hasta diciembre':'Año completo',sg(iA-gA,0),'Con lo previsto en los meses que faltan',iA-gA<0?'neg':'']].map(([l,v,n,c])=>`<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${v}</div><div class="n">${n}</div></div>`).join(''):`<p class="note" style="margin:0">Cuando apuntes ingresos o gastos en Control del mes, aquí verás cómo va tu año.</p>`;
  const W=Math.max(320,Math.round(el.clientWidth||420)),H=W>600?260:230,L=40,Rr=8,Tp=12,Bt=26,mx=Math.max(1,...D.map(x=>Math.max(x.ing,x.gas)));
  const nice=v=>{const p=Math.pow(10,Math.floor(Math.log10(v)));const f=v/p;return (f<=1?1:f<=2?2:f<=5?5:10)*p},top=nice(mx);
  const NM=D.length,cw=(W-L-Rr)/NM,bw=Math.min(NM<4?34:18,cw*.34),Y=v=>Tp+(1-v/top)*(H-Tp-Bt);
  let s=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ingresos y gastos de cada mes">`;
  for(let k=0;k<=4;k++){const v=top*k/4,y=Y(v);s+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" stroke="var(--border)"/><text x="${L-6}" y="${y+4}" text-anchor="end" font-size="11.5" fill="var(--muted)">${v>=1000?(v/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+'k':v.toFixed(0)}</text>`}
  D.forEach((x,i)=>{const cx=L+cw*i+cw/2,o=x.real?1:.3;
    s+=`<rect x="${cx-bw-1}" y="${Y(x.ing)}" width="${bw}" height="${Math.max(0,H-Bt-Y(x.ing))}" rx="2" fill="var(--s3)" opacity="${o}"/><rect x="${cx+1}" y="${Y(x.gas)}" width="${bw}" height="${Math.max(0,H-Bt-Y(x.gas))}" rx="2" fill="var(--s2)" opacity="${o}"/>`;
    s+=`<text x="${cx}" y="${H-8}" text-anchor="middle" font-size="11.5" fill="${x.m===cur?'var(--text)':'var(--muted)'}" font-weight="${x.m===cur?700:400}">${NM<7?MESES[x.m-1]:MESES[x.m-1].slice(0,3)}</text>`;
    s+=`<rect class="hitm" data-i="${i}" x="${L+cw*i}" y="${Tp}" width="${cw}" height="${H-Tp-Bt+18}" fill="transparent"/>`});
  el.innerHTML=s+'</svg>';
  el.querySelectorAll('.hitm').forEach(r=>{const x=D[+r.dataset.i];const h=ev=>showTip(`<b>${MESES[x.m-1]}${x.real?'':' (previsto)'}</b><div class="r"><span>Ingresos</span><span>${eur2(x.ing)}</span></div><div class="r"><span>Gastos</span><span>${eur2(x.gas)}</span></div><div class="r" style="border-top:1px solid var(--border);margin-top:3px;padding-top:3px"><span>${x.dif>=0?'Sobra':'Falta'}</span><span>${eur2(Math.abs(x.dif))}</span></div>`,ev);r.addEventListener('mousemove',h);r.addEventListener('mouseleave',hideTip);r.addEventListener('touchstart',ev=>h(ev.touches[0]),{passive:true});r.addEventListener('click',()=>{S.ctrlMes=x.m;save();renderControl();render()})});
  $('anoLegend').innerHTML=`<span><i style="background:var(--s3)"></i>Ingresos</span><span><i style="background:var(--s2)"></i>Gastos</span><span><i style="background:var(--neutral)"></i>Claro: mes sin apuntar (previsto)</span>`;
  // reparto de gastos (meses apuntados, o el año previsto si no hay)
  const base=R.length?R:D,cats={};base.forEach(x=>x.b.gastos.forEach(g=>{cats[g.k]=cats[g.k]||{n:g.n.replace(' (apartado al mes)',''),c:g.c,v:0};cats[g.k].v+=g.r}));
  const cl=Object.values(cats).filter(c=>c.v>0.005).sort((a,b)=>b.v-a.v),ct=cl.reduce((a,c)=>a+c.v,0)||1;
  $('anoReparto').innerHTML=`<div class="stack">${cl.map(c=>`<i style="width:${c.v/ct*100}%;background:${c.c}"></i>`).join('')}</div><div class="legend">${cl.map(c=>`<span><i style="background:${c.c}"></i>${c.n}: <b>${eur(c.v)}</b> (${pct(c.v/ct*100)})</span>`).join('')}</div>`;
  $('anoTable').innerHTML=`<tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Diferencia</th></tr>`+D.map(x=>`<tr class="${x.real?'':'prev'}"><td>${MESES[x.m-1]}${x.real?'':' <span class="muted">· previsto</span>'}</td><td>${eur(x.ing)}</td><td>${eur(x.gas)}</td><td><span class="${x.dif<0?'neg':'pos'}">${sg(x.dif,0)}</span></td></tr>`).join('')+
   (R.length?`<tr class="tot"><td>Meses apuntados</td><td>${eur(iR)}</td><td>${eur(gR)}</td><td><span class="${iR-gR<0?'neg':'pos'}">${sg(iR-gR,0)}</span></td></tr>`:'')+`<tr class="tot"><td>${desdeMes()>1?MESES[desdeMes()-1]+' a diciembre':'Año completo'}</td><td>${eur(iA)}</td><td>${eur(gA)}</td><td><span class="${iA-gA<0?'neg':'pos'}">${sg(iA-gA,0)}</span></td></tr>`;
  $('anoNote').innerHTML=(desdeMes()>1?`Solo se cuentan los meses desde <b>${MESES[desdeMes()-1].toLowerCase()}</b>, cuando empezaste a llevar el control. `:'')+'Un mes cuenta como apuntado en cuanto metes algo en Control del mes (la nómina, un gasto, un bizum…). Dentro de ese mes, lo que no hayas apuntado cuenta con lo previsto. El ahorro y la inversión no se cuentan como gasto. Toca una barra para ver el detalle o para abrir ese mes.'}
function renderControlTotals(){if(!$('ct-plan'))return;const B=presuCalc(calc()),m=S.ctrlMes||mesActual(),L=(S.presuLog||{})[m]||{rows:{}},rows=ctrlRows(B,m);
  const exM=l=>(l&&l.extra||[]).reduce((a,x)=>a+(rowReal(x.v)||0),0);let tp=0,tr=exM(L);rows.forEach(x=>{tp+=x.plan;const v=realM(L.rows,x.id,m).v;const c=$('cd-'+x.id);if(v===undefined){if(c)c.textContent='';return}tr+=v;if(c){const d=v-x.plan,sav=/Ahorro|Inversi/.test(x.g);c.innerHTML=Math.abs(d)<0.005?'<span class="okp">✓ lo previsto</span>':`<span class="${(sav?d<0:d>0)?'neg':'pos'}">${sg(d)}</span><span class="dlbl">${sav?(d>0?'más de lo previsto':'menos de lo previsto'):(d>0?'te has pasado':'por debajo')}</span>`}});
  const IM=ingresoMes(B,m).v;const ing=L.ing===undefined||L.ing===''?null:num(L.ing),ci=$('cd-_ing');if(ci)ci.innerHTML=ing===null?'':`<span class="${ing<IM-0.005?'neg':'pos'}">${sg(ing-IM)}</span>`;
  $('ct-plan').textContent=eur(tp,2);$('ct-real').textContent=eur(tr,2);$('ct-dif').innerHTML=`<span class="${tr>tp?'neg':'pos'}">${sg(tr-tp)}</span>`;
  $('ct-lp').textContent=eur(IM-tp,2);$('ct-lr').textContent=eur((ing===null?IM:ing)+(L.inc||[]).reduce((a,x)=>a+(rowReal(x.v)||0),0)-tr,2);
  const yt=$('ctrlYear');if(yt){let a=0,b=0;yt.innerHTML=`<tr><th>Mes</th><th>Previsto</th><th>Real</th><th>Diferencia</th></tr>`+MESES.map((n,i)=>{if(i+1<desdeMes())return '';const l=(S.presuLog||{})[i+1];const rM=ctrlRows(B,i+1),tp=rM.reduce((t,x)=>t+x.plan,0),ids=new Set(rM.map(x=>x.id)),vals=rM.map(x=>[x.id,realM(l&&l.rows,x.id,i+1)]).filter(([,q])=>q.v!==undefined);const ex=exM(l),has=vals.some(([,q])=>!q.auto)||ex>0;const r=has?vals.reduce((s,[,q])=>s+num(q.v),0)+ex:null;if(has){a+=tp;b+=r}return `<tr><td>${n}</td><td>${eur(tp)}</td><td>${r===null?'<span style="color:var(--muted)">—</span>':eur(r)}</td><td>${r===null?'':`<span class="${r>tp?'neg':'pos'}">${sg(r-tp,0)}</span>`}</td></tr>`}).join('')+(a?`<tr class="tot"><td>Meses apuntados</td><td>${eur(a)}</td><td>${eur(b)}</td><td><span class="${b>a?'neg':'pos'}">${sg(b-a,0)}</span></td></tr>`:'')}}
function renderPatYears(){const el=$('patYears');if(!el)return;const by={};(S.hist||[]).filter(h=>h.pn!==undefined).forEach(h=>{const y=h.cierre||h.f.slice(0,4);if(!by[y]||h.cierre||!by[y].cierre)by[y]=h});const ys=Object.keys(by).sort();
  el.innerHTML=ys.length?`<tr><th>Año</th><th>Patrimonio neto</th><th>Cambio</th></tr>`+ys.map((y,i)=>{const d=i?by[y].pn-by[ys[i-1]].pn:null;return `<tr><td>${y}</td><td><b>${eur(by[y].pn)}</b></td><td>${d===null?'':`<span class="${cls(d)}">${sg(d,0)}</span>`}</td></tr>`}).join(''):'<tr><td style="color:var(--muted);white-space:normal">Aún no hay fotos guardadas. Se usa la última foto de cada año.</td></tr>'}

// ---------- PATRIMONIO ----------
const COEF_HAC=[[1,1],[2,.84],[3,.67],[4,.56],[5,.47],[6,.39],[7,.34],[8,.28],[9,.24],[10,.19],[11,.17],[12,.13],[Infinity,.10]];
function yearsBetween(a,b){const d1=new Date(a),d2=new Date(b);if(isNaN(d1)||isNaN(d2))return 0;return Math.max(0,(d2-d1)/(365.2425*864e5))}
function hacT(){return (S.hac&&S.hac.veh)||HAC0.veh}
function coefHac(y){const t=hacT();const i=Math.max(0,Math.ceil(y)-1);return num(t[Math.min(i,t.length-1)])/100}
function amortPct(tipo){return num(((S.hac&&S.hac.amort)||HAC0.amort)[tipo]||0)}
const BTIPOS={veh:'Coche o todoterreno',moto:'Moto o quad',tec:'Ordenador, móvil, tablet',elec:'Electrónica (TV, audio, consola…)',hogar:'Muebles',enseres:'Electrodomésticos y otros enseres',inm:'Vivienda o local',oro:'Oro, joyas y relojes',col:'Coleccionismo y arte',otro:'Otro'};
const BDEF={veh:'hacienda',moto:'hacienda',tec:'amort',elec:'amort',hogar:'amort',enseres:'amort',inm:'catastro',oro:'manual',col:'manual',otro:'deval'};
function bienValor(b,fechaRef){
  const ref=fechaRef||hoy(),precio=num(b.precio);
  if(b.metodo==='manual'||b.metodo==='catastro')return num(b.manual)||precio;
  if(!precio)return 0;
  if(b.metodo==='anual'||b.metodo==='deval'){const y=yearsBetween(b.compra||ref,ref);return precio*Math.pow(Math.max(0,1-num(b.pct)/100),y)}
  if(b.metodo==='reval'){const y=yearsBetween(b.compra||ref,ref);return precio*Math.pow(1+num(b.pct)/100,y)}
  if(b.metodo==='amort'){const y=yearsBetween(b.compra||ref,ref);return precio*Math.max(0,1-amortPct(b.tipo)/100*y)}
  if(b.metodo!=='hacienda')return precio;
  // Hacienda: el precio de compra ya refleja la antigüedad que tenía al comprarlo
  const mat=b.mat||b.compra||ref;const c0=coefHac(yearsBetween(mat,b.compra||ref)),c1=coefHac(yearsBetween(mat,ref));
  return precio*c1/c0;
}
function usufPct(t){
  if((t.usufTipo||'vit')==='tem'){const a=Math.floor(num(t.anosRest));return Math.min(70,a<1?2:2*a)}
  if(!num(t.nacUsuf))return null;const edad=new Date().getFullYear()-num(t.nacUsuf);return Math.max(10,Math.min(70,89-edad));
}
function titFactor(t){const p=Math.max(0,num(t.pct))/100;if(!t.der||t.der==='pleno')return p;const u=usufPct(t);if(u===null)return 0;return p*(t.der==='usuf'?u/100:(100-u)/100)}
function tits(b){if(!Array.isArray(b.tits)||!b.tits.length)b.tits=[{pct:100,der:'pleno'}];return b.tits}
function bienMio(b,f){return bienValor(b,f)*tits(b).reduce((a,t)=>a+titFactor(t),0)}
function fechaCobro(y,mo,dia){const dm=new Date(y,mo+1,0).getDate();return new Date(y,mo,Math.min(dia,dm))}
function cobrosEntre(d,hasta){const dia=Math.round(num(d.dia));const f0=new Date(d.fecha||hoy());if(isNaN(f0))return 0;const h=hasta||new Date(hoy());
  if(!dia||dia<1||dia>31)return Math.max(0,Math.floor(yearsBetween(d.fecha||hoy(),hoy())*12));
  let n=0,y=f0.getFullYear(),mo=f0.getMonth();for(let k=0;k<1200;k++){const c=fechaCobro(y,mo,dia);if(c>h)break;if(c>f0)n++;mo++;if(mo>11){mo=0;y++}}return n}
function proxCobro(d){const dia=Math.round(num(d.dia));if(!dia||dia<1||dia>31)return null;const t=new Date(hoy());let y=t.getFullYear(),mo=t.getMonth();let c=fechaCobro(y,mo,dia);if(c<=t){mo++;if(mo>11){mo=0;y++}c=fechaCobro(y,mo,dia)}return c}
function amComDef(did){const d=(S.deudas||[]).find(x=>x.id===did);if(!d)return '';if(d.comAm!==undefined&&d.comAm!=='')return String(d.comAm).replace('.',',');const n=mesesRestantes(d);return n!==null&&n<=12?'0,5':'1'}
const pctIn=()=>{const el=$('shAmCom');if(!el)return 0;const v=parseFloat(String(el.value).replace(',','.'));return isFinite(v)&&v>0?v:0};
function amortizar(accId,did,v,modo){_why='Amortización de préstamo';const pc=pctIn(),com=Math.round(v*pc/100*100)/100;const a=findProd(accId),d=(S.deudas||[]).find(x=>x.id===did);if(!a||!d)return {err:'Elige la cuenta y el préstamo.'};v=Math.round(v*100)/100;
  const P=deudaHoy(d);if(v>P+0.005)return {err:`Es más de lo que te queda: ${eur(P,2)}.`};if(v+com>num(a.s)+0.005)return {err:`No hay tanto: ${a.n} tiene ${eur(num(a.s),2)}${com?` y necesitas ${eur(v+com,2)} con la comisión`:''}.`};
  const prev={pend:d.pend,fecha:d.fecha,cuota:d.cuota},nAntes=mesesRestantes(d),i=num(d.tin)/1200,P2=Math.round((P-v)*100)/100;
  d.pend=P2;d.fecha=hoy();if(modo==='cuota'&&nAntes&&P2>0){d.cuota=Math.round((i?P2*i/(1-Math.pow(1+i,-nAntes)):P2/nAntes)*100)/100}
  const out=v+com;if(isSaldo(a))a.s=Math.round((num(a.s)-out)*100)/100;else{const q=num(a.s)>0?out/num(a.s):0;['a','aR','aS'].forEach(k=>{const mv=Math.round(num(a[k])*q*100)/100;if(mv)a[k]=Math.round((num(a[k])-mv)*100)/100});a.s=Math.round((num(a.s)-out)*100)/100}
  d.comAm=pc;let cm=null;if(com>0&&String(new Date().getFullYear())===String(S.anio)){cm=new Date().getMonth()+1;S.presuLog[cm]=S.presuLog[cm]||{rows:{}};const L=S.presuLog[cm];L.extra=L.extra||[];const nm='Comisión amortización';const it=L.extra.find(x=>x.n===nm);if(it)it.v=movs(it.v).concat([com]);else L.extra.push({n:nm,v:[com]})}
  S.amort=S.amort||[];S.amort.unshift({id:uid(),f:hoy(),did,dn:d.n,acc:accId,an:a.n,v,com,cm,modo,prev,cuotaN:d.cuota});
  const nDesp=mesesRestantes(d);return {msg:`Amortizados ${eur(v,2)} de ${d.n}`+(com?` + ${eur(com,2)} de comisión`:'')+(P2<=0.005?' · ¡préstamo saldado!':modo==='cuota'?` · nueva cuota ${eur(d.cuota,2)}`:nAntes&&nDesp?` · ${nAntes-nDesp} cuotas menos`:'')}}
function desAmortizar(id){const k=(S.amort||[]).findIndex(x=>x.id===id);if(k<0)return;const x=S.amort[k],d=(S.deudas||[]).find(q=>q.id===x.did),a=findProd(x.acc);if(k!==0&&S.amort.slice(0,k).some(y=>y.did===x.did)){toast('Deshaz antes las amortizaciones más recientes de ese préstamo');return}
  if(d){d.pend=x.prev.pend;d.fecha=x.prev.fecha;d.cuota=x.prev.cuota}if(a)a.s=Math.round((num(a.s)+x.v+num(x.com))*100)/100;
  if(x.com&&x.cm){const L=(S.presuLog||{})[x.cm],it=L&&(L.extra||[]).find(e=>e.n==='Comisión amortización');if(it){const arr=movs(it.v),j=arr.findIndex(q=>Math.abs(num(q)-x.com)<0.005);if(j>=0)arr.splice(j,1);it.v=arr;if(!arr.length)L.extra=L.extra.filter(e=>e!==it)}}S.amort.splice(k,1);save();renderLists();render();toast('Amortización deshecha')}
function amInfo(){const el=$('shAmInfo');if(!el||!SH.deu)return;const d=(S.deudas||[]).find(x=>x.id===SH.deu),v=parseImp(($('shV')||{}).value||'');if(!d){el.textContent='';return}const P=deudaHoy(d);if(!v||v<=0){el.textContent=`Te quedan ${eur(P,2)}. Pon cuánto amortizas.`;return}
  const c=clone(d),n0=mesesRestantes(d),i=num(d.tin)/1200,P2=Math.max(0,P-v);c.pend=P2;c.fecha=hoy();if((SH.amModo||'plazo')==='cuota'&&n0&&P2>0)c.cuota=i?P2*i/(1-Math.pow(1+i,-n0)):P2/n0;const n1=P2>0?mesesRestantes(c):0,ri0=deudaInt(d).pend,ri1=P2>0?deudaInt(c).pend:0;
  const pc=pctIn(),com=Math.round(v*pc/100*100)/100,ah=Math.max(0,ri0-ri1);
  el.innerHTML=(com?`Comisión: <b>${eur(com,2)}</b>, aparte. De la cuenta salen <b>${eur(v+com,2)}</b>. `:'')+(P2<=0.005?'Saldas el préstamo entero.':(SH.amModo==='cuota'?`Nueva cuota: <b>${eur(c.cuota,2)}</b> (antes ${eur(num(d.cuota),2)}), mismo plazo.`:`Terminas <b>${n0&&n1?n0-n1:0} cuotas antes</b>, con la misma cuota.`)+(num(d.tin)?` Te ahorras unos ${eur(ah,2)} de intereses${com?`; descontando la comisión, <b>${ah-com>=0?'ganas '+eur(ah-com,2):'pierdes '+eur(com-ah,2)}</b>`:''}.`:'')+(P2<=0.005?'':''))}
function renderAmort(){const el=$('amortList');if(!el)return;const L=S.amort||[];el.innerHTML=L.length?'<h3 style="margin-top:14px">Amortizaciones hechas</h3>'+L.map(x=>`<div class="row rowlk"><span class="lkname">${esc(x.dn)} <span class="lk">desde ${esc(x.an)} · ${x.modo==='cuota'?'reduce cuota':'reduce plazo'}${x.com?' · comisión '+eur2(x.com):''} · ${fecha(x.f)}</span></span><span class="lkv">${eur2(x.v)}</span><button class="x" data-desam="${x.id}" aria-label="Deshacer" title="Deshacer">×</button></div>`).join(''):''}
function deudaPlan(d){const P0=num(d.pend),i=num(d.tin)/1200,c=num(d.cuota),dia=Math.round(num(d.dia));const out=[];if(!P0||!c||!dia)return out;const f0=new Date(d.fecha||hoy());if(isNaN(f0))return out;
  let P=P0,y=f0.getFullYear(),mo=f0.getMonth();for(let k=0;k<720&&P>0.005;k++){const f=fechaCobro(y,mo,dia);mo++;if(mo>11){mo=0;y++}if(f<=f0)continue;const int=P*i,cap=Math.min(P,c-int);if(cap<=0&&i)break;out.push({f,int,cap,cuota:int+cap});P=Math.max(0,P-cap)}return out}
function deudaInt(d){const L=deudaPlan(d),t=new Date(hoy()),y=t.getFullYear();let ano=0,anoPag=0,pend=0,totPend=0;L.forEach(x=>{if(x.f.getFullYear()===y){ano+=x.int;if(x.f<=t)anoPag+=x.int}if(x.f>t){pend+=x.int;totPend+=x.cuota}});return {ano,anoPag,pend,totPend,fin:L.length?L[L.length-1].f:null}}
function renderDeuTot(){const el=$('deuTot');if(!el)return;const D=(S.deudas||[]).filter(d=>num(d.pend));if(!D.length){el.innerHTML='';return}let pen=0,ano=0,ip=0;D.forEach(d=>{pen+=deudaHoy(d);const r=deudaInt(d);ano+=r.ano;ip+=r.pend});const y=new Date().getFullYear();
  el.innerHTML=`<div class="kpis" style="margin:4px 0 6px">${[['Te queda por pagar',eur(pen),'Capital pendiente hoy'],['Intereses en '+y,eur(ano,2),'Lo que se lleva el banco este año'],['Intereses que te quedan',eur(ip,2),'Hasta acabar todas, si pagas al ritmo actual']].map(([l,v,n])=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="n">${n}</div></div>`).join('')}</div>`}
/* Tras cobrar una cuota, el pendiente guardado pasa a ser el de hoy (así coincide con lo que ves en el banco) */
function deudaAvanza(d){if(!d||!num(d.pend)||!cobrosEntre(d))return null;const prev={pend:d.pend,fecha:d.fecha};d.pend=Math.round(deudaHoy(d)*100)/100;d.fecha=hoy();return prev}
function deudaHoy(d){
  let P=num(d.pend);if(!P)return 0;const n=cobrosEntre(d),i=num(d.tin)/1200,c=num(d.cuota);
  for(let k=0;k<n&&P>0;k++)P=P*(1+i)-c;return Math.max(0,P);
}
function mesesRestantes(d){let P=deudaHoy(d);const i=num(d.tin)/1200,c=num(d.cuota);if(!P||!c)return null;let n=0;while(P>0.01&&n<600){P=P*(1+i)-c;n++;if(i&&c<=P*i)return null}return n}
function patCalc(){
  const G=gpCalc();
  const bienes=(S.bienes||[]).reduce((t,b)=>t+bienMio(b),0);
  const deudas=(S.deudas||[]).reduce((t,d)=>t+deudaHoy(d),0);
  return {inv:G.riesgo,liq:G.liquidez,bienes,deudas,activos:G.v+G.liq+bienes,neto:G.v+G.liq+bienes-deudas};
}
function renderPatLists(){
  const bl=$('bienesList');if(!bl)return;
  bl.innerHTML=(S.bienes||[]).map((b,i)=>`<div class="plat"><h3><input data-bn="${i}.n" value="${esc(b.n)}" style="font-weight:600;max-width:260px"><button class="x" data-bdel="${i}" style="width:34px" aria-label="Eliminar">×</button><span class="pres" id="bval-${i}"></span></h3>
    <div class="pf">
      <label class="mini"><span>Precio de compra €</span><input type="text" inputmode="decimal" data-num="1" step="1" data-bn="${i}.precio" value="${b.precio||''}"></label>
      <label class="mini"><span>Fecha de compra</span><input type="date" data-bn="${i}.compra" value="${b.compra||''}"></label>
      <label class="mini"><span>Tipo de bien</span><select data-bn="${i}.tipo">${Object.entries(BTIPOS).map(([k,v])=>`<option value="${k}"${(b.tipo||'otro')===k?' selected':''}>${v}</option>`).join('')}</select></label>
      <label class="mini"><span>Cómo cambia su valor</span><select data-bn="${i}.metodo">${(b.tipo==='veh'||b.tipo==='moto')?`<option value="hacienda"${b.metodo==='hacienda'?' selected':''}>Tabla de Hacienda (vehículos)</option>`:''}${['tec','elec','hogar','enseres'].includes(b.tipo)?`<option value="amort"${b.metodo==='amort'?' selected':''}>Tabla oficial de amortización (${amortPct(b.tipo)} %/año)</option>`:''}${b.tipo==='inm'?`<option value="catastro"${b.metodo==='catastro'?' selected':''}>Valor de referencia del Catastro</option>`:''}<option value="deval"${b.metodo==='deval'||b.metodo==='anual'?' selected':''}>Pierde % al año</option><option value="reval"${b.metodo==='reval'?' selected':''}>Gana % al año</option><option value="manual"${b.metodo==='manual'?' selected':''}>Valor a mano</option></select></label>
      ${b.metodo==='hacienda'?`<label class="mini"><span>1.ª matriculación</span><input type="date" data-bn="${i}.mat" value="${b.mat||''}"></label>`:''}
      ${(b.metodo==='anual'||b.metodo==='deval'||b.metodo==='reval')?`<label class="mini"><span>% que ${b.metodo==='reval'?'gana':'pierde'} al año</span><input type="text" inputmode="decimal" data-num="1" step="0.5" min="0" data-bn="${i}.pct" value="${b.pct||''}"></label>`:''}
      ${b.metodo==='catastro'?`<label class="mini"><span>Valor de referencia €</span><input type="text" inputmode="decimal" data-num="1" step="1" data-bn="${i}.manual" value="${b.manual||''}"></label><label class="mini"><span>Año del valor</span><input type="text" inputmode="decimal" data-num="1" step="1" data-bn="${i}.vrAnio" value="${b.vrAnio||''}"></label>`:''}${b.metodo==='manual'?`<label class="mini"><span>Valor actual €</span><input type="text" inputmode="decimal" data-num="1" step="1" data-bn="${i}.manual" value="${b.manual||''}"></label>`:''}
    </div>
    <h3 style="margin:10px 0 6px">Lo que te pertenece${Q('Nuda propiedad: eres el dueño de un bien pero otra persona (el usufructuario) puede usarlo o vivir en él mientras viva o durante unos años. Tu parte vale menos mientras dure ese derecho. Pleno dominio es ser dueño sin ninguna limitación.')}</h3>
    ${tits(b).map((t,j)=>`<div class="pf tit" style="margin-bottom:6px">
      <label class="mini"><span>%</span><input type="text" inputmode="decimal" data-num="1" step="0.01" min="0" max="100" data-tt="${i}.${j}.pct" value="${t.pct}"></label>
      <label class="mini"><span>Derecho</span><select data-tt="${i}.${j}.der"><option value="pleno"${(t.der||'pleno')==='pleno'?' selected':''}>Pleno dominio</option><option value="nuda"${t.der==='nuda'?' selected':''}>Nuda propiedad</option><option value="usuf"${t.der==='usuf'?' selected':''}>Usufructo</option></select></label>
      ${t.der==='nuda'||t.der==='usuf'?`<label class="mini"><span>Usufructo</span><select data-tt="${i}.${j}.usufTipo"><option value="vit"${(t.usufTipo||'vit')==='vit'?' selected':''}>Vitalicio</option><option value="tem"${t.usufTipo==='tem'?' selected':''}>Temporal</option></select></label>
      ${(t.usufTipo||'vit')==='vit'?`<label class="mini"><span>Año nac. usufructuario</span><input type="text" inputmode="decimal" data-num="1" step="1" data-tt="${i}.${j}.nacUsuf" value="${t.nacUsuf||''}"></label>`:`<label class="mini"><span>Años que quedan</span><input type="text" inputmode="decimal" data-num="1" step="1" data-tt="${i}.${j}.anosRest" value="${t.anosRest||''}"></label>`}`:''}
      ${tits(b).length>1?`<button class="x" data-ttdel="${i}.${j}" aria-label="Quitar" style="align-self:end">×</button>`:''}
    </div>`).join('')}
    <button class="add" data-ttadd="${i}">+ Añadir otro derecho (p. ej. una parte en nuda propiedad)</button>
    <p class="note" id="binfo-${i}"></p></div>`).join('');
  const dl=$('deudasList');
  dl.innerHTML=(S.deudas||[]).map((d,i)=>`<div class="plat"><h3><input data-dn="${i}.n" value="${esc(d.n)}" style="font-weight:600;max-width:260px"><button class="x" data-ddel="${i}" style="width:34px" aria-label="Eliminar">×</button><span class="pres neg" id="dval-${i}"></span></h3>
    <div class="pf">
      <label class="mini"><span>Pendiente €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-dn="${i}.pend" value="${d.pend||''}"></label>
      <label class="mini"><span>A fecha de</span><input type="date" data-dn="${i}.fecha" value="${d.fecha||''}"></label>
      <label class="mini"><span>Cuota €/mes</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-dn="${i}.cuota" value="${d.cuota||''}"></label>
      <label class="mini"><span>Día de cobro</span><input type="text" inputmode="decimal" data-num="1" step="1" min="1" max="31" inputmode="numeric" placeholder="1–31" data-dn="${i}.dia" value="${d.dia||''}"></label>
      <label class="mini"><span>Categoría</span><input list="catSug" data-dn="${i}.cat" value="${esc(d.cat||'')}" placeholder="Opcional"></label>
      <label class="mini"><span>Se carga en</span><select data-dn="${i}.src"><option value="">Ninguna cuenta</option>${ctas().map(c=>`<option value="${c.id}"${d.src===c.id?' selected':''}>${esc(c.n)}</option>`).join('')}</select></label>
      <label class="mini"><span>TIN %</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-dn="${i}.tin" value="${d.tin||''}"></label>
    </div><p class="note" id="dinfo-${i}"></p>${num(d.pend)?`<button class="add" data-amdeu="${d.id}" style="margin-top:4px">Amortizar</button>`:''}</div>`).join('');
}
function renderPat(){
  if(!$('patKpis'))return;const P=patCalc();
  $('patKpis').innerHTML=[['Patrimonio neto',eur(P.neto),'Lo que tienes menos lo que debes'],['Lo que tienes',eur(P.activos),'Inversiones, liquidez y bienes'],['Lo que debes',`<span class="${P.deudas>0?'neg':''}">${eur(P.deudas)}</span>`,'Capital pendiente estimado']]
    .map(([l,v,n])=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="n">${n}</div></div>`).join('');
  const segs=[['Inversiones',P.inv,'var(--s1)'],['Liquidez',P.liq,'var(--s3)'],['Bienes',P.bienes,'var(--s4)']];
  const tot0=segs.reduce((a,s)=>a+Math.max(0,s[1]),0),tot=tot0||1;let x=0;const W=600,H=36;
  let svg=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Composición de lo que tienes">`;
  segs.forEach((s,i)=>{if(s[1]<=0)return;const w=s[1]/tot*W;svg+=`<rect data-i="${i}" x="${x}" y="0" width="${Math.max(0,w-2)}" height="${H}" rx="4" fill="${s[2]}"></rect>`;x+=w});
  $('patChart').innerHTML=tot0>0?svg+'</svg>':`<div class="patempty"><div class="ring"></div><p>Aún no hay nada que repartir. Cuando apuntes cuentas, inversiones o bienes, verás aquí cómo se reparte lo que tienes.</p></div>`;
  $('patChart').querySelectorAll('rect').forEach(r=>{const s=segs[+r.dataset.i];const h=e=>showTip(`<b>${s[0]}</b>${eur(s[1])} · ${pct(s[1]/tot*100)}`,e);r.addEventListener('mousemove',h);r.addEventListener('mouseleave',hideTip);r.addEventListener('touchstart',e=>h(e.touches[0]),{passive:true})});
  $('patLegend').hidden=!(tot0>0);$('patLegend').innerHTML=segs.map(s=>`<span><i style="background:${s[2]}"></i>${s[0]}: <b>${eur(s[1])}</b> <span style="color:var(--muted)">${pct(s[1]/tot*100)}</span></span>`).join('');
  $('patTable').innerHTML=rows([['Inversiones (bolsa, P2P, cripto, private equity…)',eur2(P.inv)],['Liquidez (cuentas, monetarios, huchas)',eur2(P.liq)],['Bienes',eur2(P.bienes)],['Total de lo que tienes',eur2(P.activos),'tot'],['Deudas pendientes','−'+eur2(P.deudas)],['Patrimonio neto',`<span class="${cls(P.neto)}">${eur2(P.neto)}</span>`,'tot']]);
  (S.bienes||[]).forEach((b,i)=>{const v=bienValor(b),mio=bienMio(b),el=$('bval-'+i),inf=$('binfo-'+i);if(el)el.textContent=v?eur(mio):'';
    if(!inf)return;if(!v){inf.textContent=b.metodo==='catastro'||b.metodo==='manual'?'Pon el valor.':'Pon el precio y la fecha de compra.';return}
    const d1=new Date();d1.setFullYear(d1.getFullYear()+1);const f1=d1.toISOString().slice(0,10);const v1=bienValor(b,f1);
    const perd=num(b.precio)-v;
    inf.innerHTML=`Vale unos <b>${eur(v)}</b> `+(!num(b.precio)?'':Math.abs(perd)<0.5?'(lo mismo que pagaste)':`(${perd>0?'ha perdido':'ha ganado'} ${eur(Math.abs(perd))}, un ${pct(Math.abs(perd)/num(b.precio)*100)} desde que lo compraste)`)+((b.metodo==='hacienda'||b.metodo==='amort'||((b.metodo==='deval'||b.metodo==='reval')&&num(b.pct)))?` · dentro de un año: ~${eur(v1)}`:'')+((b.metodo==='deval'||b.metodo==='reval'||b.metodo==='anual')&&!num(b.pct)?'<br><span style="color:var(--muted)">Pon el % al año; mientras tanto se usa el precio de compra.</span>':'')+(b.metodo==='amort'?`<br><span style="color:var(--muted)">Tabla oficial de amortización: pierde un ${amortPct(b.tipo)} % del precio cada año, hasta llegar a 0 a los ${Math.ceil(100/amortPct(b.tipo))} años.</span>`:'')+(b.metodo==='catastro'?`<br><span style="color:var(--muted)">${num(b.vrAnio)&&num(b.vrAnio)<new Date().getFullYear()?'<span class="neg">Actualízalo: el Catastro publica uno nuevo cada año.</span> ':''}Consúltalo gratis en la Sede Electrónica del Catastro (valor de referencia).</span>`:'')+(b.metodo==='hacienda'?`<br><span style="color:var(--muted)">Coeficiente de Hacienda por antigüedad: hoy ${Math.round(coefHac(yearsBetween(b.mat||b.compra,hoy()))*100)} % del valor de nuevo (${esc((S.hac&&S.hac.fuente)||HAC0.fuente)}). No tiene en cuenta kilómetros ni estado.</span>`:'');
    {const T=tits(b),simple=T.length===1&&(T[0].der||'pleno')==='pleno'&&num(T[0].pct)===100;
     if(!simple){const lines=T.map(t=>{const u=(t.der==='nuda'||t.der==='usuf')?usufPct(t):null;
        const lbl=t.der==='nuda'?'nuda propiedad':t.der==='usuf'?'usufructo':'pleno dominio';
        if((t.der==='nuda'||t.der==='usuf')&&u===null)return `${num(t.pct)} % en ${lbl}: <span class="neg">falta el año de nacimiento del usufructuario</span>`;
        const f=t.der==='nuda'?`× ${100-u} % (el usufructo vale el ${u} %)`:t.der==='usuf'?`× ${u} %`:'';
        return `${num(t.pct)} % en ${lbl} ${f} = ${eur(v*titFactor(t))}`});
      const pd=T.filter(t=>(t.der||'pleno')!=='usuf').reduce((a,t)=>a+num(t.pct),0),pu=T.filter(t=>(t.der||'pleno')!=='nuda').reduce((a,t)=>a+num(t.pct),0);
      inf.innerHTML+=`<br><b>Lo tuyo: ${eur(mio)}</b><br>`+lines.join('<br>')+(pd>100.001||pu>100.001?'<br><span class="neg">Revisa los porcentajes: la propiedad (pleno dominio + nuda) o el uso (pleno dominio + usufructo) suman más del 100 %.</span>':'')+
        (T.some(t=>(t.der==='nuda'||t.der==='usuf')&&(t.usufTipo||'vit')==='vit')?'<br><span style="color:var(--muted)">Usufructo vitalicio: 89 − edad del usufructuario, entre el 10 % y el 70 %. Se recalcula solo cada año.</span>':'')+
        (T.some(t=>(t.der==='nuda'||t.der==='usuf')&&t.usufTipo==='tem')?'<br><span style="color:var(--muted)">Usufructo temporal: 2 % por cada año que queda, hasta el 70 %.</span>':'')}}
  });
  renderDeuTot();renderAmort();(S.deudas||[]).forEach((d,i)=>{const v=deudaHoy(d),el=$('dval-'+i),inf=$('dinfo-'+i);if(el)el.textContent=num(d.pend)?'−'+eur(v):'';
    if(!inf)return;if(!num(d.pend)){inf.textContent='Pon el capital pendiente que marca tu banco, la fecha de ese dato y la cuota.';return}
    const m=mesesRestantes(d),pc=proxCobro(d),i2=num(d.tin)/1200,c2=num(d.cuota),tras=Math.max(0,v*(1+i2)-c2),int=v*i2,n0=cobrosEntre(d);
    const fdia=x=>x.toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});let fin='';if(m&&pc){const f=new Date(pc);f.setMonth(f.getMonth()+m-1);fin=f.toLocaleDateString('es-ES',{month:'long',year:'numeric'})}
    inf.innerHTML=`Te queda hoy: <b>${eur(v,2)}</b> <span style="color:var(--muted)">(${n0?(n0===1?'1 cuota cobrada':n0+' cuotas cobradas')+' desde esa fecha':'se actualiza solo con cada cuota; si el banco te da otra cifra, ponla en «Pendiente»'})</span>`+
      (pc&&v>0?`<br>Próximo cobro: <b>${fdia(pc)}</b> · ${eur(c2,2)}${num(d.tin)?` (unos ${eur(int,2)} de intereses y ${eur(Math.max(0,c2-int),2)} de capital)`:''} · después te quedarán <b>${eur(tras,2)}</b>`:'')+
      (m?`<br>Te quedan unas <b>${m}</b> cuotas (${Math.floor(m/12)} años y ${m%12} meses)${fin?`; la última, hacia <b>${fin}</b>`:''}`:'')+
      (num(d.tin)&&num(d.dia)?(r=>`<br>Intereses: <b>${eur(r.ano,2)}</b> en ${new Date().getFullYear()} (${eur(r.anoPag,2)} ya pagados) · te quedan <b>${eur(r.pend,2)}</b> hasta acabar, así que en total aún pagarás ${eur(r.totPend,2)} por ${eur(v,2)} de capital.`)(deudaInt(d)):'')+
      (!num(d.dia)?'<br><span style="color:var(--muted)">Pon el día de cobro para que descuente cada cuota justo el día que te la cobran (sin él, se descuenta una por mes completo).</span>':'')+
      (num(d.tin)?'':'<br><span style="color:var(--muted)">Sin TIN: se descuenta la cuota entera cada mes.</span>')+
      `<br><span style="color:var(--muted)">Si alguna vez amortizas o el banco te da otra cifra, pon el nuevo pendiente y su fecha.</span>`;});
  const H2=(S.hist||[]).filter(h=>h.pn!==undefined);
  $('patHist').innerHTML=H2.length?`<tr><th>Fecha</th><th>Tienes</th><th>Debes</th><th>Neto</th></tr>`+H2.slice().reverse().map(h=>`<tr><td>${fecha(h.f)}</td><td>${eur(h.act)}</td><td>${eur(h.deu)}</td><td><b>${eur(h.pn)}</b></td></tr>`).join(''):'<tr><td style="color:var(--muted);white-space:normal">Pulsa «Guardar foto de hoy» (aquí o en Inversiones) una vez al mes y verás cómo evoluciona tu patrimonio.</td></tr>';
}

// ---------- DEDUCCIONES DESDE EL PRESUPUESTO ----------
const DTAG={'':'Sin deducción',gym:'Gimnasio / deporte',don:'Donativo',alq:'Alquiler vivienda',vet:'Veterinario'};
const DLISTS=['fijos','variables','anuales'];
function dedCalc(){
  const o={gym:0,don:0,alq:0,vet:0,src:{gym:[],don:[],alq:[],vet:[]}};
  o.real={gym:0,don:0,alq:0,vet:0};
  DLISTS.forEach(k=>(S.presu[k]||[]).forEach(x=>{if(!x.d||!o.src[x.d])return;let an=0;
    for(let m=1;m<=12;m++){const r=rowReal(((S.presuLog||{})[m]||{rows:{}}).rows?.[x.id]);if(r!==undefined){an+=r;o.real[x.d]+=r}else an+=planMes(k,x,m)}
    o[x.d]+=an;o.src[x.d].push(x.n)}));
  o.otra=0;o.src.otra=[];
  (S.dedExtra||[]).forEach(x=>{const t=x.t||'don',v=num(x.v);if(!v)return;if(t==='otra'){o.otra+=v;o.src.otra.push(x.n)}else if(o.src[t]){o[t]+=v;o.real[t]+=v;o.src[t].push(x.n)}});
  o.fijo={};const fx=(S.ded&&S.ded.fix)||{};['gym','don','alq','vet'].forEach(t=>{if(fx[t]!==undefined&&fx[t]!==''&&fx[t]!==null){o[t]=num(fx[t]);o.fijo[t]=true}});
  return o;
}
const DXT={don:'Donativo (80 % / 40 %)',gym:'Gimnasio / deporte (15 %)',alq:'Alquiler vivienda (15 %)',vet:'Veterinario (30 %)',otra:'Otra deducción (importe directo)'};
function renderDedExtra(){const el=$('dedExtraList');if(!el)return;
  el.innerHTML=(S.dedExtra||[]).map((x,i)=>`<div class="row rowd"><input data-dx="${i}.n" value="${esc(x.n)}" aria-label="Concepto"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-dx="${i}.v" value="${x.v}" aria-label="€ al año"><select data-dx="${i}.t" class="on">${Object.entries(DXT).map(([v,l])=>`<option value="${v}"${(x.t||'don')===v?' selected':''}>${l}</option>`).join('')}</select><button class="x" data-dxdel="${i}" aria-label="Eliminar">×</button></div>`).join('')}
function effEscA(){const e=S.P.escA;if(!S.rebajaAnd)return e;return e.map((t,i)=>i<4?[t[0],Math.round((t[1]-0.25)*100)/100]:t)}

// ---------- REDONDEO Y SAVEBACK ----------
function uid(){return 'p'+Math.random().toString(36).slice(2,9)}
function isSaldo(x){return x.modo==='saldo'}
function isLiquido(x){return isSaldo(x)||x.t==='fijo'||x.t==='mon'}
function sh(x){return x.pct===undefined||x.pct===''||x.pct===null?1:Math.max(0,Math.min(100,num(x.pct)))/100}
function val(x){return num(x.s)*sh(x)}
function apt(x){return isSaldo(x)?0:(num(x.a)+num(x.aR))*sh(x)}
function sbOf(x){return isSaldo(x)?0:num(x.aS)*sh(x)}
function monAport(x){return isSaldo(x)?0:mon(x)+flujosTo(x).filter(f=>!f.ext).reduce((t,f)=>t+mon(f),0)}
function flujosTo(x){return (S.flujos||[]).filter(f=>f.dest&&f.dest===x.id)}
function monIn(x){return isSaldo(x)?0:mon(x)+flujosTo(x).reduce((t,f)=>t+mon(f),0)}
/* Dónde se usa una cuenta (para avisar antes de borrarla) y cómo desvincularla */
function acctRefs(ids){const I=new Set(ids),o=new Set(),subsAll=[].concat((S.presu&&S.presu.subs)||[],...Object.entries(S.ejer||{}).filter(([y])=>y!==String(S.anio)).map(([y,d])=>(d.presu&&d.presu.subs)||[]));
  S.inv.forEach(pl=>pl.p.forEach(x=>{if(!I.has(x.id)&&x.src&&I.has(x.src))o.add('aportaciones')}));
  if((S.autoTras||[]).some(t=>I.has(t.f)||I.has(t.t)))o.add('traspasos automáticos');
  if((S.deudas||[]).concat(S.deudasFin||[]).some(d=>I.has(d.src)))o.add('cuotas de préstamos');
  if(subsAll.some(x=>I.has(x.src)))o.add('suscripciones');
  if((S.objetivos||[]).some(b=>(b.cuentas||[]).some(id=>I.has(id))))o.add('objetivos de ahorro');
  if((S.flujos||[]).some(f=>I.has(f.dest)))o.add('redondeos y otros ahorros automáticos');
  if(S.regla&&S.regla.on&&(I.has(S.regla.desde)||I.has(S.regla.a)))o.add('la regla de excedente');
  return [...o]}
function unlinkAcct(ids){const I=new Set(ids);S.inv.forEach(pl=>pl.p.forEach(x=>{if(x.src&&I.has(x.src))x.src=''}));
  (S.autoTras||[]).forEach(t=>{if(I.has(t.f))t.f='';if(I.has(t.t))t.t=''});
  (S.deudas||[]).concat(S.deudasFin||[]).forEach(d=>{if(I.has(d.src))d.src=''});
  [S.presu].concat(Object.entries(S.ejer||{}).filter(([y])=>y!==String(S.anio)).map(([y,d])=>d.presu)).forEach(P=>((P&&P.subs)||[]).forEach(x=>{if(I.has(x.src))x.src=''}));
  (S.objetivos||[]).forEach(b=>{if(b.cuentas)b.cuentas=b.cuentas.filter(id=>!I.has(id))});
  (S.flujos||[]).forEach(f=>{if(I.has(f.dest))f.dest=''});
  (S.ctaMov||[]).forEach(c=>{if(I.has(c.pid))c.pid=''});
  if(S.regla&&(I.has(S.regla.desde)||I.has(S.regla.a))){S.regla.on=false;if(I.has(S.regla.desde))S.regla.desde='';if(I.has(S.regla.a))S.regla.a=''}}
function delAsk(t,ids,qu){const R=acctRefs(ids);if(!R.length||t.dataset.sure)return false;t.dataset.sure=1;t.textContent='¿Borrar?';t.style.width='auto';t.style.padding='0 10px';t.style.color='var(--bad)';
  const pl=ids.length>1;toast(`${qu} se usa en: ${R.join(', ')}. Si ${pl?'las borras, se desvinculan':'la borras, se desvincula'} de todo eso (no se mueve dinero). Pulsa «¿Borrar?» para confirmar.`,8000);return true}
function findProd(id){for(const pl of S.inv)for(const x of pl.p)if(x.id===id)return x;return null}
const FKEY={red:'aR',sb:'aS'};
function migrateFlujos(){
  S.inv.forEach(pl=>pl.p.forEach(x=>{if(!x.id)x.id=uid()}));
  if(S.flujos)return;
  const tr=S.inv.find(pl=>/trade\s*republic|^tr$/i.test(pl.nombre));
  let dest=null;
  if(tr)dest=tr.p.find(x=>/vanguard|all.?cap|ftse|etf/i.test(x.n))||tr.p.find(x=>(x.t||'rv')==='rv'&&!/redondeo|saveback/i.test(x.n))||null;
  const mk=(k,n,re,fdef)=>{let m=0,f=fdef;
    if(tr&&dest){const i=tr.p.findIndex(x=>re.test(x.n));
      if(i>=0){const x=tr.p[i];m=num(x.m);f=x.f||fdef;const key=FKEY[k];
        dest[key]=Math.round((num(dest[key])+num(x.a))*100)/100;dest.s=Math.round((num(dest.s)+num(x.s))*100)/100;tr.p.splice(i,1)}}
    return {k,n,m,f,dest:dest?dest.id:'',ext:k==='sb'}};
  S.flujos=[mk('red','Redondeo',/redondeo/i,'s'),mk('sb','Saveback',/saveback/i,'m')];
}
function renderFlujos(){
  const el=$('flujos');if(!el)return;
  const opts=sel=>`<option value="">— Sin destino —</option>`+S.inv.map(pl=>`<optgroup label="${esc(pl.nombre)}">${pl.p.map(x=>`<option value="${x.id}"${x.id===sel?' selected':''}>${esc(x.n)}</option>`).join('')}</optgroup>`).join('');
  el.innerHTML=(S.flujos||[]).map((f,i)=>`<div class="plat"><h3>${f.n}${f.ext?' <span class="badge">lo pone TR</span>':''}</h3>
    <div class="grid">
      <label class="f">Media prevista<div class="fq"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-fl="${i}.m" value="${f.m}"><select data-fl="${i}.f" aria-label="Frecuencia"><option value="m"${f.f==='m'?' selected':''}>/mes</option><option value="q"${f.f==='q'?' selected':''}>/2 sem</option><option value="s"${f.f==='s'?' selected':''}>/sem</option></select></div></label>
      <label class="f">Va a<select data-fl="${i}.dest">${opts(f.dest)}</select></label>
    </div>
    <div class="flog"><div class="lbl">${f.k==='sb'?'Neto: lo que se invirtió en el ETF':'Apunta cada vez lo que te da'}</div><div class="addm"><input type="text" inputmode="decimal" placeholder="${f.k==='sb'?'+ neto (p. ej. 4,05)':'+ importe (p. ej. 0,45)'}" data-flin="${i}" aria-label="Añadir importe de ${f.n}"><button class="x" data-fladd="${i}" aria-label="Añadir">+</button></div>${f.k==='sb'?`<div class="addm sbret"><input type="text" inputmode="decimal" placeholder="Retención € (lo que te quitaron)" data-sbret="${i}" aria-label="Retención del saveback"><button class="btn sec r19" type="button" data-sb19="${i}">19 %</button></div><p class="note" style="margin:4px 0 0">Arriba el <b>neto</b> (lo que se invirtió); aquí lo que te <b>retuvieron</b>, o pulsa 19 % y se calcula. El bruto lo saca la app (neto + retención) y lo apunta en «Intereses» para la renta.</p>`:''}
      <div class="chips">${(f.log||[]).map((e,j)=>({e,j})).filter(o=>o.e.f.slice(0,7)===hoy().slice(0,7)).reverse().map(o=>`<span class="chip" title="${fecha(o.e.f)}${o.e.ret?' · retención '+eur(num(o.e.ret),2):''}">${eur(num(o.e.v),2)}${o.e.ret?`<small class="chret">−${eur(num(o.e.ret),2)}</small>`:''}<button data-fldel="${i}.${o.j}" aria-label="Quitar">×</button></span>`).join('')}</div></div>
    <p class="note" id="flinfo-${i}"></p></div>`).join('')+
    `<p class="note">Cada importe que apuntes se suma al momento al producto de destino (a su redondeo o saveback acumulado y a su valor), y en Presupuesto → Control del mes aparece en su mes. La <b>media prevista</b> solo sirve para el presupuesto. Puedes poner varios de golpe, como 0,45+1,20. Si cambias el destino, lo ya acumulado se queda en el producto anterior (ahí está invertido) y lo nuevo irá al nuevo. El saveback lo aporta TR: no resta de tu presupuesto ni cuenta como aportado tuyo; suma como ganancia.</p>`;
}
function flujoMes(f,y,m){const k=y+'-'+String(m).padStart(2,'0');return (f.log||[]).filter(e=>e.f.slice(0,7)===k).reduce((t,e)=>t+num(e.v),0)}
function flujoMov(f,dest,v,src){const d=findProd(dest);if(!d)return;const kk=FKEY[f.k],r2=x=>Math.round(x*100)/100;d[kk]=r2(num(d[kk])+v);d.s=r2(num(d.s)+v);const o=src&&findProd(src);if(o&&o!==d)o.s=r2(num(o.s)-v)}
function flujoAdd(i,v,fe){const f=S.flujos[i];if(!f||!findProd(f.dest))return false;f.log=f.log||[];const sp=f.k==='red'?(findProd(f.dest).src||''):'';f.log.push({f:fe||hoy(),v,d:f.dest,s:sp||undefined});flujoMov(f,f.dest,v,sp);return true}
function renderFlujoInfo(){
  (S.flujos||[]).forEach((f,i)=>{const el=$('flinfo-'+i);if(!el)return;const key=FKEY[f.k];
    const acc=S.inv.reduce((t,pl)=>t+pl.p.reduce((u,x)=>u+num(x[key]),0),0);const d=findProd(f.dest);
    const mesT=flujoMes(f,+hoy().slice(0,4),+hoy().slice(5,7));el.innerHTML=`Este mes: <b>${eur(mesT,2)}</b>${(()=>{const n=(f.log||[]).filter(e=>e.f.slice(0,7)===hoy().slice(0,7)).length;return n?` (${n} ${n===1?'apunte':'apuntes'})`:''})()} · ${(f.f==='s'||f.f==='q')&&num(f.m)?`media prevista ≈ ${eur(mon(f),2)}/mes · `:''}Acumulado en total: <b>${eur(acc,2)}</b>${d?` · ahora va a <b>${esc(d.n)}</b>`:' · <span class="neg">sin destino: no se cuenta</span>'}`});
}

// ---------- MOVIMIENTOS Y REGLA ----------
function prodOpts(sel,empty){return (empty?`<option value="">${empty}</option>`:'')+S.inv.map(pl=>`<optgroup label="${esc(pl.nombre)}">${pl.p.map(x=>`<option value="${x.id}"${x.id===sel?' selected':''}>${esc(x.n)}</option>`).join('')}</optgroup>`).join('')}
function migrateRegla(){
  if(S.regla)return;
  const mi=S.inv.find(pl=>/myinvestor/i.test(pl.nombre));
  let desde='',a='';
  if(mi){const c=mi.p.find(x=>/cuenta|colch|remunerad/i.test(x.n));let f=mi.p.find(x=>/monetario/i.test(x.n));
    if(!f){f={id:uid(),n:'Fondo monetario',m:0,a:0,s:0,r:2,t:'mon'};mi.p.push(f)}
    desde=c?c.id:'';a=f.id}
  S.regla={on:false,desde,a,umbral:1000};
}
function moveMoney(fromId,toId,amt,auto){
  const f=findProd(fromId),t=findProd(toId);
  if(!f||!t||f===t)return 'Elige dos productos distintos.';
  amt=Math.round(amt*100)/100;
  if(!(amt>0))return 'Pon un importe mayor que 0.';
  if(amt>num(f.s)+0.005)return `No hay tanto: ${f.n} vale ${eur(num(f.s),2)}.`;
  const q=num(f.s)>0?amt/num(f.s):0;
  if(isSaldo(f)){if(!isSaldo(t))t.a=Math.round((num(t.a)+amt)*100)/100}
  else ['a','aR','aS'].forEach(k=>{const mv=Math.round(num(f[k])*q*100)/100;if(!mv)return;f[k]=Math.round((num(f[k])-mv)*100)/100;if(!isSaldo(t))t[k]=Math.round((num(t[k])+mv)*100)/100});
  f.s=Math.round((num(f.s)-amt)*100)/100;t.s=Math.round((num(t.s)+amt)*100)/100;
  S.movs=S.movs||[];S.movs.unshift({f:hoy(),de:f.n,a:t.n,imp:amt,auto:!!auto});S.movs=S.movs.slice(0,30);
  return '';
}
function applyRegla(){
  const r=S.regla;if(!r||!r.on)return 0;const f=findProd(r.desde),t=findProd(r.a);if(!f||!t||f===t)return 0;
  const ex=Math.round((num(f.s)-num(r.umbral))*100)/100;
  if(ex>0.005){moveMoney(r.desde,r.a,ex,true);return ex}return 0;
}
function renderMoves(){
  const el=$('movBox');if(!el)return;const r=S.regla||{};
  el.innerHTML=`<div class="grid">
      <label class="f">Desde<select id="mvFrom">${prodOpts('', 'Elige producto')}</select></label>
      <label class="f">A<select id="mvTo">${prodOpts('', 'Elige producto')}</select></label>
      <label class="f">Importe (€)<input type="text" inputmode="decimal" data-num="1" step="0.01" id="mvAmt" placeholder="0,00"></label>
    </div>
    <button class="btn" id="doMove" style="margin-top:10px">Mover</button>
    <p class="note" id="moveMsg"></p>
    <h3>Regla automática</h3>
    <label class="c"><input type="checkbox" data-rg="on"${r.on?' checked':''}> Activa</label>
    <div class="grid" style="margin-top:8px">
      <label class="f">Cuando este producto…<select data-rg="desde">${prodOpts(r.desde,'— Elige —')}</select></label>
      <label class="f">…supere (€)<input type="text" inputmode="decimal" data-num="1" step="10" data-rg="umbral" value="${num(r.umbral)}"></label>
      <label class="f">…el exceso va a<select data-rg="a">${prodOpts(r.a,'— Elige —')}</select></label>
    </div>
    <button class="btn sec" id="applyRule" style="margin-top:10px">Aplicar ahora</button>
    <p class="note" id="ruleMsg"></p>`;
}
function renderMovInfo(){
  const r=S.regla||{},f=findProd(r.desde),t=findProd(r.a),m=$('ruleMsg');
  if(m)m.innerHTML=!r.on?'Desactivada. Actívala cuando tengas la misma regla funcionando en tu banco.':(!f||!t||f===t)?'<span class="neg">Elige dos productos distintos.</span>':
    `Se aplica al pulsar «Apuntar aportaciones del mes» o «Aplicar ahora», y también en la proyección. Ahora ${esc(f.n)} vale ${eur(num(f.s),2)}${num(f.s)>num(r.umbral)?`: se moverían <b>${eur(num(f.s)-num(r.umbral),2)}</b> a ${esc(t.n)}.`:', por debajo del límite.'}`;
  const tb=$('movTable');if(!tb)return;const M=S.movs||[];
  tb.innerHTML=M.length?`<tr><th>Fecha</th><th style="text-align:left">Desde → a</th><th>Importe</th></tr>`+M.slice(0,10).map(x=>`<tr><td>${fecha(x.f)}</td><td style="white-space:normal;text-align:left">${esc(x.de)} → ${esc(x.a)}${x.auto?' <span class="badge">regla</span>':''}</td><td>${eur(x.imp,2)}</td></tr>`).join(''):'<tr><td style="color:var(--muted)">Todavía no has movido nada.</td></tr>';
}
function simulate(k,months){
  const items=S.inv.flatMap((pl,pi)=>pl.p.filter(x=>!isSaldo(x)).map(x=>({pi,id:x.id,v:val(x),r:rate(x,k)/100,m:monIn(x)})));
  const byId=Object.fromEntries(items.map(it=>[it.id,it]));
  const r=S.regla,rule=r&&r.on&&byId[r.desde]&&byId[r.a]&&r.desde!==r.a?r:null;
  const yearly=[items.reduce((t,x)=>t+x.v,0)];
  for(let i=1;i<=months;i++){
    items.forEach(x=>{x.v=x.v*(1+x.r/12)+x.m});
    if(rule){const f=byId[rule.desde],t=byId[rule.a],ex=f.v-num(rule.umbral);if(ex>0){f.v-=ex;t.v+=ex}}
    if(i%12===0)yearly.push(items.reduce((t,x)=>t+x.v,0));
  }
  return {items,yearly};
}

// ---------- HOJA DE NUMBERS (25/11/2026) ----------
const FREQ={m:1,d:1,q:26/12,s:52/12};
function mon(x){return num(x.m)*(FREQ[x.f]||1)}
function applySheet(){
  S.invBackup=clone(S.inv);
  const plat=(re,name)=>{let pl=S.inv.find(p=>re.test(p.nombre));if(!pl){pl={nombre:name,p:[]};S.inv.push(pl)}return pl};
  const prod=(pl,re,name,def)=>{let x=pl.p.find(q=>re.test(q.n));if(!x){x=Object.assign({n:name,m:0,a:0,s:0,r:5},def||{});pl.p.push(x)}return x};
  const set=(x,o)=>Object.assign(x,o);
  set(prod(plat(/quanloop/i,'Quanloop'),/quanloop/i,'Quanloop'),{a:275,s:312.53,m:25,f:'m'});
  set(prod(plat(/crypto|cripto/i,'Crypto.com'),/cesta|crypto\.com|btc/i,'Cesta BTC/ETH/SOL (Crypto.com)'),{a:812.15,s:611.88,m:25,f:'m'});
  set(prod(plat(/revolut/i,'Revolut'),/cripto|crypto/i,'Criptomonedas',{r:0}),{a:611.42,s:219.38});
  const tr=plat(/trade\s*republic|^tr$/i,'Trade Republic');
  set(prod(tr,/cripto|crypto/i,'Criptomonedas',{r:0}),{a:18,s:5.83});
  set(prod(tr,/vanguard|all.?cap|ftse/i,'Vanguard FTSE Global All-Cap',{r:6}),{a:40,aR:8.15,s:48.24,m:40,f:'m'});
  tr.p.forEach(x=>{if(/redondeo/i.test(x.n)){x.a=0;x.s=0}});
  set(prod(tr,/apollo/i,'Apollo',{r:6}),{a:25,s:25.46,m:5,f:'m'});
  set(prod(tr,/eqt/i,'EQT',{r:6}),{a:25,s:25.46,m:5,f:'m'});
  set(prod(plat(/myinvestor/i,'MyInvestor'),/plan/i,'Plan de pensiones',{r:6}),{a:210.24,s:221.99,plan:true});
  S.sheet1=hoy();
}
function renderSheetBox(){
  const el=$('sheetBox');if(!el)return;
  if(!S.sheet1){el.innerHTML=`<div class="warn" style="background:color-mix(in srgb,var(--s1) 10%,transparent);border-color:color-mix(in srgb,var(--s1) 35%,transparent)">Tienes pendiente cargar los datos de tu hoja de Numbers (25/11/2026). Actualiza Aportado, Valor y aportación de los productos que salen en ella, y no borra nada de lo demás.<div style="margin-top:8px"><button class="btn" id="loadSheet">Cargar mi hoja</button></div></div>`}
  else el.innerHTML=S.invBackup?`<p class="note" style="margin:0 0 10px">Datos de tu hoja cargados el ${fecha(S.sheet1)}. <button class="add" id="undoSheet" style="margin-left:6px">Deshacer</button> <button class="add" id="okSheet">Todo bien</button></p>`:'';
}

// ---------- INFORMES PDF ----------
let _dl=null;
(async()=>{try{if(window.claude&&claude.use){_dl=await claude.use('downloads')}}catch(e){_dl=null}const b=$('repBtn');if(b&&!_dl){$('repMsg').textContent='Las descargas no están disponibles en esta vista. Abre la herramienta en el navegador o en la app de Claude.'}})();
function loadScript(src){return new Promise((ok,ko)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>ko(new Error('No se pudo cargar '+src));document.head.appendChild(s)})}
async function ensurePdf(){if(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API.autoTable)return;
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');}
const e0=v=>eur(v),e2=v=>eur(v,2);
function repSections(){
  const R=calc(),B=presuCalc(R),T=R.T,G=gpCalc(),P=patCalc(),out=[];
  const on=k=>$('rep-'+k)&&$('rep-'+k).checked;
  if(on('resumen'))out.push({t:'Resumen',rows:[['Nómina neta (mes ordinario)',e0(R.ord.neto)],['Libre al mes',e0(B.libre)],['IRPF del año',e0(T.cuota)],['Patrimonio neto',e0(P.neto)],['Ganancia o pérdida de inversiones',sg(G.g,0)+' ('+sp(G.g,G.a)+')']]});
  if(on('presu')){const bm=balanceMes(S.ctrlMes||mesActual());if(bm.apunt)out.push({t:'Balance de '+MESES[bm.m-1].toLowerCase()+' (real)',rows:[['Ingresos',e2(bm.ingR)],...bm.gastos.filter(x=>x.r).map(x=>[x.n,e2(x.r)]),['Total gastos',e2(bm.gR)],['Ingresos - gastos',e2(bm.difR)],['Tasa de ahorro',pct(bm.tasaR)],...bm.destino.map(x=>[x.n,e2(x.r)]),['Sin asignar',e2(bm.libreR)]]});const AD=anoData(),AR=AD.filter(x=>x.real);if(AR.length)out.push({t:'Año '+S.anio+': ingresos y gastos (meses apuntados)',rows:[...AR.map(x=>[MESES[x.m-1],e0(x.ing)+' / '+e0(x.gas)+' / '+sg(x.dif,0)]),['Total (ingresos / gastos / diferencia)',e0(AR.reduce((t,x)=>t+x.ing,0))+' / '+e0(AR.reduce((t,x)=>t+x.gas,0))+' / '+sg(AR.reduce((t,x)=>t+x.dif,0),0)]]})}
  if(on('presu'))out.push({t:'Presupuesto mensual (previsto)',rows:[['Ingresos',e2(B.ingreso)],['Gastos fijos',e2(B.fijos)],['Gastos anuales (apartado al mes)',e2(B.anual)],['Suscripciones (media al mes)',e2(B.subs)],['Gastos variables',e2(B.vars)],['Ahorro con objetivo',e2(B.ahorro)],['Inversión',e2(B.inv)],['Libre',e2(B.libre)],['Tasa de ahorro + inversión',pct(B.ingreso?(B.ahorro+B.inv)/B.ingreso*100:0)]]});
  if(on('irpf'))out.push({t:'Nómina e IRPF ('+S.P.year+')',rows:[['Salario bruto anual',e2(R.G)],['Seguridad Social',e2(R.ssAnual)],['Base liquidable',e2(T.bl)],['IRPF a pagar',e2(T.cuota)],['Tipo efectivo / marginal',pct(T.integros?T.cuota/T.integros*100:0)+' / '+pct(T.marg)],['Retenido en nóminas',e2(R.retAnual)],[Math.abs(R.devol)<1?'Resultado de la renta':R.devol>0?'A devolver (estimado)':'A pagar (estimado)',e2(Math.abs(R.devol))],['Ahorro por plan de pensiones',e2(R.ahorroPlan)],['Otras deducciones',e2(T.dGym+T.dDon+T.dAlq+T.dVet+(T.dOtra||0))]]});
  if(on('inv'))out.push({t:'Inversiones',head:['Plataforma','Aportado','Valor','Resultado'],rows:G.plats.filter(p=>p.a||p.v).map(p=>[p.n,e0(p.a),e0(p.v),sg(p.g,0)+' ('+sp(p.g,p.a)+')']).concat([['Total',e0(G.a),e0(G.v),sg(G.g,0)+' ('+sp(G.g,G.a)+')']]),foot:`Liquidez: ${e0(G.liquidez)} · Invertido con riesgo: ${e0(G.riesgo)}`});
  if(on('pat'))out.push({t:'Patrimonio',rows:[['Inversiones',e0(P.inv)],['Liquidez',e0(P.liq)],['Bienes',e0(P.bienes)],['Deudas',e0(P.deudas)],['Patrimonio neto',e0(P.neto)]]});
  if(on('evo')){const H=(S.hist||[]).filter(h=>h.pn!==undefined).slice(-12);if(H.length)out.push({t:'Evolución (últimas fotos)',head:['Fecha','Tienes','Debes','Neto'],rows:H.map(h=>[fecha(h.f),e0(h.act),e0(h.deu),e0(h.pn)])})}
  const clean=x=>String(x).replace(/\u2212/g,'-').replace(/[\u202F\u2009\u2007]/g,' ').replace(/[\u2013\u2014]/g,'-');
  return out.map(sec=>({...sec,t:clean(sec.t),head:sec.head&&sec.head.map(clean),rows:sec.rows.map(r=>r.map(clean)),foot:sec.foot&&clean(sec.foot)}));
}
async function makePdf(){
  await ensurePdf();
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'a4'});
  const W=doc.internal.pageSize.getWidth();let y=56;
  doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('Informe financiero',40,y);
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(110);doc.text('Generado el '+fecha(hoy())+' · Andalucía · normativa '+S.P.year+' · cifras estimadas',40,y+16);doc.setTextColor(0);y+=36;
  repSections().forEach(sec=>{
    if(y>720){doc.addPage();y=56}
    doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text(sec.t,40,y);y+=8;
    doc.autoTable({startY:y,head:sec.head?[sec.head]:undefined,body:sec.rows,theme:'plain',margin:{left:40,right:40},styles:{font:'helvetica',fontSize:10,cellPadding:4},headStyles:{fontStyle:'bold',textColor:90},
      columnStyles:{0:{cellWidth:sec.head?150:300}},didParseCell:d=>{if(d.column.index>0)d.cell.styles.halign='right';if(d.section==='body'&&/^(Total|Libre|Patrimonio neto|IRPF a pagar)$/.test(d.row.raw[0]))d.cell.styles.fontStyle='bold'},
      didDrawCell:d=>{if(d.section==='body'){doc.setDrawColor(230);doc.line(d.cell.x,d.cell.y+d.cell.height,d.cell.x+d.cell.width,d.cell.y+d.cell.height)}}});
    y=doc.lastAutoTable.finalY+(sec.foot?14:22);
    if(sec.foot){doc.setFontSize(9);doc.setTextColor(110);doc.text(sec.foot,40,y);doc.setTextColor(0);y+=20}
  });
  doc.setFontSize(8);doc.setTextColor(130);doc.text('Estimación orientativa. No sustituye al borrador de la Agencia Tributaria.',40,812);
  return doc.output('arraybuffer');
}

// ---------- GANANCIAS ----------
function gpCalc(onlyInv){
  const plats=S.inv.map(pl=>{const PP=onlyInv?pl.p.filter(x=>!isLiquido(x)):pl.p,a=PP.reduce((t,x)=>t+apt(x),0),v=PP.reduce((t,x)=>t+(isSaldo(x)?0:val(x)),0),liq=pl.p.reduce((t,x)=>t+(isSaldo(x)?val(x):0),0),liqT=pl.p.reduce((t,x)=>t+(!isSaldo(x)&&isLiquido(x)?val(x):0),0);return {n:pl.nombre,a,v,g:v-a,liq,liqT}});
  const a=plats.reduce((t,p)=>t+p.a,0),v=plats.reduce((t,p)=>t+p.v,0),liq=plats.reduce((t,p)=>t+p.liq,0),liqT=plats.reduce((t,p)=>t+p.liqT,0);
  const sb=S.inv.reduce((t,pl)=>t+pl.p.reduce((u,x)=>u+sbOf(x),0),0);
  return {plats,a,v,g:v-a,liq,liqT,liquidez:liq+liqT,riesgo:v-liqT,sb};
}
function sg(v,d=2){return (v>0.005?'+':v<-0.005?'−':'')+eur(Math.abs(v),d)}
function sp(g,a){return a>0?((g>=0?'+':'−')+pct(Math.abs(g/a*100))):'—'}
function cls(v){return v>0.005?'pos':v<-0.005?'neg':''}
function hoy(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fecha(f){const [y,m,d]=f.split('-');return d?`${d}/${m}/${y}`:`${m}/${y}`}
function renderGP(){
  const G=gpCalc(true),GA=gpCalc();renderAhorro();
  $('gpKpis').innerHTML=[['Aportado',eur(G.a),'Todo lo que has metido'],['Valor actual',eur(G.v),'Lo que marcan tus apps'],[G.g>=0?'Ganancia':'Pérdida',`<span class="${cls(G.g)}">${sg(G.g)}</span>`,sp(G.g,G.a)+(G.sb>0.005?` · incluye ${eur(G.sb,2)} de saveback`:'')],['Aportas al mes',eur(aportRows().filter(r=>!r.liq&&!r.ext).reduce((t,r)=>t+r.plan,0)),'A tus inversiones']]
    .map(([l,v,n])=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="n">${n}</div></div>`).join('');
  $('gpTable').innerHTML=`<tr><th colspan="5" style="text-align:left">Inversiones</th></tr><tr><th>Plataforma</th><th>Aportado</th><th>Valor</th><th>Gan./pérd.</th><th>%</th></tr>`+
    G.plats.filter(p=>p.a||p.v).map(p=>`<tr><td>${esc(p.n)}</td><td>${eur(p.a)}</td><td>${eur(p.v)}</td><td class="${cls(p.g)}">${sg(p.g,0)}</td><td class="${cls(p.g)}">${sp(p.g,p.a)}</td></tr>`).join('')+
    `<tr class="tot"><td>Total</td><td>${eur(G.a)}</td><td>${eur(G.v)}</td><td class="${cls(G.g)}">${sg(G.g,0)}</td><td class="${cls(G.g)}">${sp(G.g,G.a)}</td></tr>`;
  S.inv.forEach((pl,pi)=>{
    const P=G.plats[pi],ps=$('pres-'+pi);if(ps){ps.className='pres '+cls(P.g);ps.textContent=P.a||P.v?`${sg(P.g)} (${sp(P.g,P.a)})`:''}
    pl.p.forEach((x,qi)=>{const el=$(`res-${pi}-${qi}`);if(!el)return;const shr=sh(x)<1?` · <b>tu parte (${num(x.pct)} %): ${eur(val(x),2)}</b>`:'';if(isSaldo(x)){el.innerHTML=`<span style="color:var(--muted)">Solo saldo · suma a tu patrimonio, pero no a ganancias ni a la proyección</span>${shr}`;return}const a=apt(x),v=val(x),g=v-a;const brk=(num(x.aR)||num(x.aS)||flujosTo(x).length)?`<br><span style="color:var(--muted)">Aportado por ti ${eur(a,2)} (directo ${eur(num(x.a),2)} + redondeo ${eur(num(x.aR),2)})${num(x.aS)?` · saveback recibido ${eur(num(x.aS),2)}: no es dinero tuyo, cuenta como ganancia`:''}</span>`:'';
      const fx=x.f==='d'&&num(x.m)?`<span style="color:var(--muted)">${eur(num(x.m)/2,2)} cada vez · </span>`:(x.f==='s'||x.f==='q')&&num(x.m)?`<span style="color:var(--muted)">≈ ${eur(mon(x),2)}/mes · </span>`:'';el.innerHTML=fx+(a||v?`${g>=0?'Ganas':'Pierdes'} <b class="${cls(g)}">${sg(g)}</b> <span class="${cls(g)}">(${sp(g,a)})</span>`:'<span style="color:var(--muted)">Sin datos todavía</span>')+(isLiquido(x)?`<br><span style="color:var(--muted)">Cuenta como liquidez en tu patrimonio</span>`:'')+(sh(x)<1?`<br><span style="color:var(--muted)">Cuenta compartida: se usa tu parte (${num(x.pct)} %) del aportado y del valor</span>`:'')+brk})});
  const ym=hoy().slice(0,7);
  $('regNote').innerHTML=`<b>Las aportaciones se apuntan solas.</b> Cada mes, cuando llega el día en que sale cada aportación (o a fin de mes si no pones día), se suma a su <b>Aportado</b> y a su <b>Valor</b>; en las cuentas de «Solo saldo», al saldo. El redondeo y el saveback, a fin de mes. Si en <b>Presupuesto → Control del mes</b> apuntas otra cantidad (o 0 si un mes no aportaste), se corrige sola.<br>Puedes cambiar a mano cualquier cifra cuando quieras: lo automático sigue a partir de ahí. Abre de vez en cuando cada app y corrige el <b>Valor</b>, porque la herramienta no sabe si ha subido o bajado.<br><b>Guardar foto de hoy</b>: guarda cómo estás hoy para ver la evolución mes a mes.`
}
const CATG={'Gastos fijos':['Fijos','var(--s1)'],'Gastos anuales (este mes)':['Anuales','var(--s5)'],'Suscripciones':['Suscripciones','var(--s7)'],'Gastos variables':['Variables','var(--s2)'],'Imprevistos':['Imprevistos','var(--s8)'],'Ahorro con objetivo':['Ahorro','var(--s3)'],'Ahorro en tus cuentas':['Ahorro en cuentas','var(--s6)'],'Inversión':['Inversión','var(--s4)']};
function catData(){const now=new Date(),cy=now.getFullYear(),y=+S.anio,d0=desdeMes();const hasta=S.catModo==='ano'||y<cy?12:y>cy?0:now.getMonth()+1;
  const G={},I={},D={},add=(o,k,n,g,v)=>{if(!v)return;const e=o[k]||(o[k]={n,g,v:0});e.v+=v;e.n=n},B=presuCalc(calc());let meses=0,reales=0;
  for(let m=d0;m<=hasta;m++){meses++;const L=(S.presuLog||{})[m]||{rows:{}},b=balanceMes(m);if(b.apunt)reales++;
    add(I,'nom','Nómina','Nómina',b.nomR);(S.presu.extras||[]).forEach(x=>add(I,'ex:'+x.n.toLowerCase(),x.n,'Previstos',num(x.v)));
    (L.inc||[]).forEach(x=>{const n=(x.n||'Otros').trim()||'Otros';add(I,'in:'+n.toLowerCase(),n,'Bizums y devoluciones',rowReal(x.v)||0)});
    ctrlRows(B,m).forEach(r=>{const q=realM(L.rows,r.id,m),v=q.v===undefined?r.plan:q.v,dest=['Ahorro con objetivo','Ahorro en tus cuentas','Inversión'].includes(r.g);if(r.g==='Suscripciones'&&!r.cat)r.cat='Suscripciones';add(dest?D:G,!dest&&r.cat?'cat:'+r.cat.toLowerCase():r.id,!dest&&r.cat?r.cat:r.n.replace(/ \((día|cuota|÷12)[^)]*\)$/,'').replace(/ \(.*cada .*\)$/,''),r.g,v)});
    (L.extra||[]).forEach(x=>{const n=(x.n||'Imprevisto').trim()||'Imprevisto';add(G,'imp:'+n.toLowerCase(),n,'Imprevistos',rowReal(x.v)||0)})}
  const arr=o=>Object.values(o).filter(x=>Math.abs(x.v)>0.005).sort((a,b)=>b.v-a.v);return {G:arr(G),I:arr(I),D:arr(D),meses,reales,d0,hasta}}
function catList(L,tot,colOf,noTag){const mx=Math.max(...L.map(x=>x.v),1);return L.map((x,i)=>{const c=colOf(x,i);return `<div class="catr"><div class="cn">${esc(x.n)}<span class="cg"${noTag?' hidden':x.g===x.n?' style="visibility:hidden"':''}><i style="background:${c}"></i>${esc(CATG[x.g]?CATG[x.g][0]:x.g)}</span></div><div class="cb"><i style="width:${Math.max(1.5,x.v/mx*100)}%;background:${c}"></i></div><div class="cv">${eur(x.v)}<span>${pct(tot?x.v/tot*100:0)}</span></div></div>`}).join('')||'<p class="note">Nada todavía.</p>'}
function renderDonut(DSano,tiAno,C){const modo=S.dnModo==='ano'?'ano':'mes';document.querySelectorAll('[data-dnm]').forEach(b=>b.classList.toggle('on',b.dataset.dnm===modo));let DS,ti,tit;
  if(modo==='ano'){DS=DSano;ti=tiAno;tit=`En lo que llevas de año · ${C.meses?(C.d0===C.hasta?MESES[C.d0-1].toLowerCase():MESES[C.d0-1].toLowerCase()+' a '+MESES[C.hasta-1].toLowerCase()):'sin datos'}`}
  else{const n=new Date(),m=+S.anio===n.getFullYear()?n.getMonth()+1:(S.ctrlMes||12),b=balanceMes(m);ti=b.ingR;const gr={};b.gastos.forEach(g=>{const k=g.k==='fijos'?'Gastos fijos':g.k==='anuales'?'Gastos anuales (este mes)':g.k==='subs'?'Suscripciones':g.k==='imp'?'Imprevistos':'Gastos variables';gr[k]=(gr[k]||0)+g.r});
    DS=Object.entries(gr).filter(([,v])=>v>0.005).sort((a,b)=>b[1]-a[1]).map(([g,v])=>[CATG[g][0],v,CATG[g][1]]);if(b.dR>0)DS.push(['Ahorro e inversión',b.dR,'var(--s3)']);const sob=b.ingR-b.gR-b.dR;if(sob>0.5)DS.push(['Te sobra',sob,'var(--neutral)']);
    tit=`${MESES[m-1]} de ${S.anio}`+(b.apunt?'':' · aún sin apuntar, con lo previsto')}
  $('dnAnoTit').textContent=tit;donut($('dnAno'),DS,modo==='ano'?'Ingresado':'Te ha llegado',eur(ti),v=>pct(ti?v/ti*100:0)+' de lo ingresado');
  $('dnAnoLeg').innerHTML=DS.map(([n,v,c])=>`<span><i style="background:${c}"></i>${n}: <b>${eur(v)}</b> <span style="color:var(--muted)">${pct(ti?v/ti*100:0)}</span></span>`).join('')}
function renderCat(){const el=$('catGastos');if(!el)return;const C=catData(),sum=a=>a.reduce((t,x)=>t+x.v,0),tg=sum(C.G),ti=sum(C.I),td=sum(C.D);
  document.querySelectorAll('[data-catm]').forEach(b=>b.classList.toggle('on',b.dataset.catm===(S.catModo==='ano'?'ano':'hoy')));
  $('catTit').innerHTML=`Tu año en detalle`+(C.meses?`<span class="tsub">${C.d0===C.hasta?MESES[C.d0-1]:MESES[C.d0-1]+' a '+MESES[C.hasta-1].toLowerCase()} de ${S.anio}</span>`:'');
  $('catKpis').innerHTML=[['Ingresos',eur(ti),''],['Gastos',eur(tg),''],[ti-tg>=0?'Te sobra':'Te falta',eur(Math.abs(ti-tg)),ti-tg<0?'neg':'pos']].map(([l,v,c])=>`<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${v}</div></div>`).join('');
  $('catNote').innerHTML=C.meses?`Suma ${C.meses===1?'1 mes':C.meses+' meses'} (${C.reales} con algo apuntado). Usa lo real que apuntas en Control del mes; lo que no hayas apuntado cuenta con lo previsto${S.catModo==='ano'?', y los meses que faltan, con el presupuesto':''}. El ahorro y la inversión no se cuentan como gasto.`:'Aún no hay meses que mostrar para este año.';
  const gr={};C.G.forEach(x=>{const k=CATG[x.g]?x.g:'Gastos variables';gr[k]=(gr[k]||0)+x.v});const GL=Object.entries(gr).sort((a,b)=>b[1]-a[1]);
  const DS=GL.map(([g,v])=>[CATG[g][0],v,CATG[g][1]]);if(td>0)DS.push(['Ahorro e inversión',td,'var(--s3)']);if(ti-tg-td>0.5)DS.push(['Te sobra',ti-tg-td,'var(--neutral)']);
  renderDonut(DS,ti,C)
  el.innerHTML=catList(C.G,tg,(x,i)=>'var(--s'+(i%8+1)+')',true);
  const IC={'Nómina':'var(--s3)','Previstos':'var(--s6)','Bizums y devoluciones':'var(--s1)'};
  $('catIng').innerHTML=catList(C.I,ti,x=>IC[x.g]||'var(--s3)').replace(/<span class="cg"><i style="background:([^"]+)"><\/i>([^<]*)<\/span>/g,(m,c,g)=>`<span class="cg"><i style="background:${c}"></i>${g==='Nómina'?'Nómina':g}</span>`);
  {const inv=C.D.filter(x=>x.g==='Inversión').reduce((a,x)=>a+x.v,0),ah=ti-tg-inv,L=[['Ahorro',ah,'var(--s3)'],['Inversión',inv,'var(--s4)']],mx=Math.max(1,...L.map(x=>Math.abs(x[1])));
   $('catDest').innerHTML=C.meses&&ti?`<p class="note" style="margin-top:0">En total guardas <b>${eur(ah+inv)}</b>, el ${pct((ah+inv)/ti*100)} de lo que has ingresado. Los porcentajes son sobre tus ingresos; el ahorro es lo que te queda tras gastos e inversión.</p>`+L.map(([n,v,c])=>`<div class="catr"><div class="cn">${n}</div><div class="cb"><i style="width:${v>0?Math.min(100,Math.max(1.5,v/ti*100)):0}%;background:${c}"></i></div><div class="cv${v<0?' neg':''}">${eur(v)}<span>${pct(v/ti*100)}</span></div></div>`).join(''):'<p class="note">Todavía no hay ahorro ni inversión en estos meses.</p>'}}
const ESC_AH=[[6000,.19],[50000,.21],[200000,.23],[300000,.27],[Infinity,.30]];
function escAh(b){let c=0,prev=0;for(const [lim,t] of ESC_AH){if(b<=prev)break;c+=(Math.min(b,lim)-prev)*t;prev=lim}return c}
function rcmGan(x){return x.tipo==='venta'?num(x.v)-num(x.c)-num(x.com):num(x.v)-(x.comR?num(x.com):0)}
/* Intereses/dividendos: bruto − comisión − retención = neto */
function rcmNeto(x){return Math.round((num(x.v)-num(x.com)-num(x.ret))*100)/100}
function rcmRetBase(F){return Math.max(0,num(F.v)-(F.comR?num(F.com):0))}
/* Desde lo que te llegó (neto), calcula bruto, comisión (si es %) y retención del 19 % */
function rcmSolve(F){const n=num(String(F.neto||'').trim().replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));if(!(n>0))return false;const pc=F.comPct!==undefined&&F.comPct!==''?num(F.comPct)/100:null,c=pc===null?num(F.com):0,rt=0.19;let v;
  if(pc!==null)v=n/(1-pc-rt*(F.comR?1-pc:1));else v=F.comR?n/(1-rt)+c:(n+c)/(1-rt);v=Math.round(v*100)/100;const cc=pc!==null?Math.round(v*pc*100)/100:c;F.v=v.toFixed(2);F.com=cc?cc.toFixed(2):'';F.ret=(Math.round((v-cc-n)*100)/100).toFixed(2);return true}
function rcmSync(F,src){['v','com','ret','neto'].forEach(k=>{const i=document.querySelector(`[data-rf="${k}"]`);if(i&&i!==src)i.value=F[k]||''});const fx=$('rcmFx');if(fx){const h=rcmFormula(F);fx.innerHTML=h;fx.hidden=!h}const on=!!(num(F.com)||F.comPct);document.querySelectorAll('.rcmcr').forEach(e=>e.hidden=!on);const b=document.querySelector('[data-c20]');if(b){b.classList.toggle('on',!!F.comPct);b.setAttribute('aria-pressed',F.comPct?'true':'false')}}
function rcmFormula(F){const v=num(F.v),c=num(F.com),r=num(F.ret);if(!v||!c)return '';return `Bruto <b>${eur(v,2)}</b> − comisión <b>${eur(c,2)}</b> − retención <b>${eur(r,2)}</b> = te llega <b>${eur(v-c-r,2)}</b>`}
function ahCalc(){const L=S.rcm||[];return Object.assign({n:L.length},ahCalcL(L,ahAvail(S.anio)))}
function prodOpts(sel){let o='<option value="">Otro (no está en la app)</option>';S.inv.forEach(pl=>pl.p.forEach(x=>{o+=`<option value="${x.id}"${sel===x.id?' selected':''}>${esc(pl.nombre)} · ${esc(x.n)}</option>`}));return o}
function renderRcm(){const el=$('rcmTable');if(!el)return;S.rcm=S.rcm||[];const A=ahCalc();
  $('rcmKpis').innerHTML=[['Ganancias por ventas',`<span class="${cls(A.GP)}">${sg(A.GP,0)}</span>`,'Venta − lo que te costó'],['Intereses y dividendos',eur(A.RC),(S.rcm||[]).some(x=>x.comR&&num(x.com))?'Lo que tributa (bruto − comisiones que restan)':'Importe bruto'],[Math.abs(A.res)<1?'En la renta':A.res>0?'Te devolverán':'Te tocará pagar',`<span class="${A.res>=0?'pos':'neg'}">${eur(Math.abs(A.res))}</span>`,`Impuesto ${eur(A.cuota)} − retenido ${eur(A.ret)}`]].map(([l,v,n])=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="n">${n}</div></div>`).join('');
  const F=S.rcmF||(S.rcmF={tipo:'venta',pid:'',f:hoy(),v:'',c:'',com:'',ret:'',upd:true});if(F.pid&&!findProd(F.pid)){F.pid='';F.upd=false}
  if(!document.activeElement||!document.activeElement.closest||!document.activeElement.closest('#rcmForm')){
  $('rcmForm').innerHTML=`<div class="pf rcmg"><label class="mini"><span>Qué es</span><select data-rf="tipo"><option value="venta"${F.tipo==='venta'?' selected':''}>Venta</option><option value="interes"${F.tipo==='interes'?' selected':''}>Intereses</option><option value="divid"${F.tipo==='divid'?' selected':''}>Dividendos</option></select></label>
   <label class="mini wide"><span>Producto</span><select data-rf="pid">${prodOpts(F.pid)}</select></label>
   ${F.pid?'':`<label class="mini"><span>Nombre</span><input data-rf="n" value="${esc(F.n||'')}" placeholder="p. ej. Acciones X"></label>`}
   <label class="mini"><span>Fecha</span><input type="date" data-rf="f" value="${F.f||hoy()}"></label>
   ${F.tipo!=='venta'?`<label class="mini"><span>Me llegó (neto) €</span><input type="text" inputmode="decimal" data-rf="neto" value="${esc(F.neto||'')}" placeholder="Lo que te ingresaron"></label>`:''}
   <label class="mini"><span>${F.tipo==='venta'?'Importe de la venta €':'Importe bruto €'}</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-rf="v" value="${F.v}"></label>
   ${F.tipo==='venta'?`<label class="mini"><span>Lo que te costó €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-rf="c" value="${F.c}" placeholder="${rcmCosteSug(F)}"></label><label class="mini"><span>Comisiones €</span><input type="text" inputmode="decimal" data-num="1" step="0.01" data-rf="com" value="${F.com}" placeholder="0"></label>`:`<label class="mini"><span>Comisión €</span><div class="fq"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-rf="com" value="${F.com||''}" placeholder="0"><button class="btn sec r19${F.comPct?' on':''}" data-c20="1" type="button" aria-pressed="${F.comPct?'true':'false'}" title="Comisión del 20 % sobre el bruto">20 %</button></div></label>`}
   <label class="mini"><span>Te retuvieron €</span><div class="fq"><input type="text" inputmode="decimal" data-num="1" step="0.01" data-rf="ret" value="${F.ret}" placeholder="0"><button class="btn sec r19" data-r19="1" type="button">19 %</button></div></label></div>
   ${F.pid?`<label class="c" style="margin-top:8px"><input type="checkbox" data-rf="upd"${F.upd?' checked':''}> ${F.tipo==='venta'?'Restar la venta del producto (su aportado y su valor)':'Sumar también al saldo de la cuenta'}</label>${F.tipo!=='venta'?'<p class="note" style="margin:4px 0 0">Sin marcar, solo se apunta para la renta y no toca tus cuentas (lo normal si ya actualizas tú el saldo). Pon lo que te llegó y calculo el bruto y la retención del 19 %; si esa cuenta no retiene, deja la retención a 0.</p>':''}`:''}
   ${F.tipo!=='venta'?`<p class="note rcmfx" id="rcmFx"${rcmFormula(F)?'':' hidden'}>${rcmFormula(F)}</p><label class="c rcmcr"${num(F.com)||F.comPct?'':' hidden'}><input type="checkbox" data-rf="comR"${F.comR?' checked':''}> La comisión resta del rendimiento en la renta</label><p class="note rcmcr" style="margin:2px 0 0"${num(F.com)||F.comPct?'':' hidden'}>Sin marcar, tributas por el bruto: la ley del IRPF solo deja restar los gastos de administración y depósito de valores (art. 26.1.a). Márcalo solo si tu informe fiscal ya da el rendimiento descontando la comisión.</p>`:''}
   <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap"><button class="btn" data-rcmadd="1">Apuntar</button><span class="note" id="rcmMsg" style="margin:0"></span></div>`}
  const L=S.rcm.map((x,i)=>({x,i})).sort((a,b)=>a.x.f<b.x.f?1:-1);
  el.innerHTML=L.length?`<tr><th>Concepto</th><th>Resultado</th><th>Retenido</th><th></th></tr>`+L.map(({x,i})=>{const g=rcmGan(x),T={venta:'Venta',interes:'Intereses',divid:'Dividendos'}[x.tipo];return `<tr><td>${esc(x.n)}<span style="display:block;color:var(--muted);font-size:12px">${fecha(x.f)} · ${T}${x.tipo==='venta'?` · ${eur(num(x.v))} − ${eur(num(x.c)+num(x.com))}`:num(x.com)?` · ${eur(num(x.v),2)} − ${eur(num(x.com),2)} comisión${x.comR?'':' (no resta en la renta)'} − ${eur(num(x.ret),2)} = ${eur(rcmNeto(x),2)}`:''}</span></td><td class="${cls(g)}">${sg(g)}</td><td>${num(x.ret)?eur(num(x.ret),2):'—'}</td><td style="width:34px"><button class="x" data-rcmdel="${i}" aria-label="Borrar" style="height:28px;width:28px">×</button></td></tr>`}).join(''):'<tr><td class="note">Aún no has apuntado ninguna venta ni intereses este año.</td></tr>';
  $('rcmNote').innerHTML=A.n?`Base del ahorro: <b>${eur(A.base,2)}</b> → impuesto <b>${eur(A.cuota,2)}</b> (19 % hasta 6.000 €, 21 % hasta 50.000 €, 23 % hasta 200.000 €, 27 % hasta 300.000 € y 30 % por encima).`+(A.comp?` Las pérdidas compensan ${eur(A.comp,2)} de tus intereses y dividendos (como máximo, el 25 % de ellos).`:'')+(A.disp>0.004?` Pérdidas de años anteriores que puedes compensar: <b>${eur(A.disp,2)}</b>${A.usado>0.004?` (este año usas ${eur(A.usado,2)})`:''}.`:'')+(A.pend>0.005?` <b>Te quedan ${eur(A.pend,2)} de pérdidas</b> que podrás compensar en los 4 años siguientes.`:'')+' Ojo: si vuelves a comprar lo mismo en los 2 meses antes o después de vender con pérdidas (1 año si no cotiza en bolsa), esa pérdida no se puede usar todavía. Los traspasos entre fondos no cuentan como venta y no tributan. Esto se suma a la renta de tu nómina en el Resumen.':'Los intereses de cuentas remuneradas y la venta de fondos suelen llevar ya un 19 % de retención; la venta de ETF, acciones y cripto normalmente no. Si no lo sabes, míralo en el extracto o el informe fiscal de cada plataforma.';
  const ar=$('ahoRcm');if(ar){const I=(S.rcm||[]).filter(x=>x.tipo==='interes');ar.innerHTML=I.length?`Este año has apuntado <b>${eur(I.reduce((t,x)=>t+num(x.v),0),2)}</b> de intereses brutos, con <b>${eur(I.reduce((t,x)=>t+num(x.ret),0),2)}</b> ya retenidos.`:'Los intereses que te pagan tributan en la renta (base del ahorro). Apúntalos cuando te los paguen para saber cuánto te toca pagar.'}}
function rcmCosteN(F){const x=F.pid&&findProd(F.pid);if(!x||!num(F.v)||!val(x))return null;return Math.round(apt(x)*Math.min(1,num(F.v)/val(x))*100)/100}
function rcmCosteSug(F){const c=rcmCosteN(F);return c===null?'precio de compra':'aprox. '+c.toFixed(2).replace('.',',')}
function rcmApply(e,sign){const x=e.pid&&findProd(e.pid);if(!x||!e.upd)return;const r2=v=>Math.round(v*100)/100;
  if(e.tipo==='venta'){if(isSaldo(x))x.s=r2(num(x.s)-sign*num(e.v));else{x.a=r2(Math.max(0,num(x.a)-sign*num(e.c)));x.s=r2(num(x.s)-sign*num(e.v))}}
  else x.s=r2(num(x.s)+sign*rcmNeto(e))}
/* Colchón: dinero disponible (tu parte de las cuentas conjuntas) sin lo reservado para objetivos que no son el colchón */
function colchon(B){const res=new Set();(S.objetivos||[]).forEach(o=>{if(/colch|emergen|imprevist/i.test(o.n||''))return;(o.cuentas||[]).forEach(id=>res.add(id))});
  let liq=0,obj=0;S.inv.forEach(pl=>pl.p.forEach(x=>{if(!isLiquido(x))return;const v=val(x);if(res.has(x.id))obj+=v;else liq+=v}));
  const gm=B?B.fijos+B.anual+B.subs+B.vars:0,n=Math.round(num(S.colchonMeses));const meses=n>=1&&n<=36?n:0;return {liq,obj,gm,meses,mc:gm>0?liq/gm:0,meta:gm*(meses||6)}}
function renderColchon(){const el=$('colNote');if(!el)return;const C=colchon(presuCalc(calc())),i=$('colMesIn');if(i&&document.activeElement!==i)i.value=C.meses||'';
  const ex=C.obj>0.5?` (sin contar ${eur(C.obj)} reservados para tus objetivos)`:'';
  el.innerHTML=!(C.gm>0)?`Pon tus gastos en el presupuesto para calcular cuánto colchón necesitas.`:C.meses?`Tu meta: <b>${eur(C.gm*C.meses)}</b> (${C.meses} ${C.meses===1?'mes':'meses'} de unos ${eur(C.gm)} de gastos). Tienes <b>${eur(C.liq)}</b> disponibles${ex}${C.liq>=C.gm*C.meses?': cubierto.':`: te faltan ${eur(C.gm*C.meses-C.liq)}.`}`:`Lo habitual son 3–6 meses de gastos: entre <b>${eur(C.gm*3)}</b> y <b>${eur(C.gm*6)}</b>. Tienes <b>${eur(C.liq)}</b> disponibles${ex}. Pon un número para fijar tu meta.`}
document.addEventListener('input',e=>{if(e.target.id!=='colMesIn')return;const v=e.target.value.replace(/\D/g,'').slice(0,2);if(v!==e.target.value)e.target.value=v;const n=+v;if(v===''||n<1)delete S.colchonMeses;else S.colchonMeses=Math.min(36,n);save();renderColchon()});
document.addEventListener('focusout',e=>{if(e.target.id==='colMesIn')setTimeout(()=>{try{renderColchon();renderTips(calc())}catch(_){}},0)});
function liqTot(){let tot=0,int=0;S.inv.forEach(pl=>pl.p.forEach(x=>{if(!isLiquido(x))return;const v=val(x);tot+=v;int+=v*num(x.r)/100}));return {tot,int}}
function renderAhorro(){const el=$('ahoTable');if(!el)return;try{renderColchon()}catch(e){}const R=[];S.inv.forEach(pl=>pl.p.forEach(x=>{if(!isLiquido(x))return;R.push({pl:pl.nombre,n:x.n,v:val(x),r:num(x.r),t:isSaldo(x)?'Cuenta':TIPOS[x.t]||'Cuenta',m:mon(x)})}));
  const tot=R.reduce((t,x)=>t+x.v,0),int=R.reduce((t,x)=>t+x.v*x.r/100,0),ap=R.reduce((t,x)=>t+x.m,0);
  $('ahoKpis').innerHTML=[['Total ahorrado',eur(tot),'Tu parte, en todas tus cuentas'],['Intereses al año',eur(int),'Estimados con la rentabilidad de cada una'],['Aportas al mes',eur(ap),'A tus cuentas y monetarios']].map(([l,v,n])=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="n">${n}</div></div>`).join('');
  el.innerHTML=R.length?`<tr><th>Cuenta</th><th>Saldo</th><th>Rent.</th><th>Interés/año</th></tr>`+R.sort((a,b)=>b.v-a.v).map(x=>`<tr><td>${esc(x.n)}<span style="display:block;color:var(--muted);font-size:12px">${esc(x.pl)} · ${x.t}</span></td><td>${eur(x.v)}</td><td>${x.r?pct(x.r):'—'}</td><td>${eur(x.v*x.r/100)}</td></tr>`).join('')+`<tr class="tot"><td>Total</td><td>${eur(tot)}</td><td>${tot?pct(int/tot*100):'—'}</td><td>${eur(int)}</td></tr>`:'<tr><td class="note">Añade tus bancos y cuentas abajo.</td></tr>'}
function renderHist(){
  const H=S.hist||[];
  $('histTable').innerHTML=H.length?`<tr><th>Fecha</th><th>Aportado</th><th>Valor</th><th>Gan./pérd.</th><th></th></tr>`+
    H.map((h,i)=>({h,i})).reverse().map(({h,i})=>{const g=h.v-h.a;return `<tr><td>${fecha(h.f)}</td><td>${eur(h.a)}</td><td>${eur(h.v)}</td><td class="${cls(g)}">${sg(g,0)} <span style="font-size:12px">${sp(g,h.a)}</span></td><td style="width:34px"><button class="x" data-hdel="${i}" aria-label="Borrar foto" style="height:28px;width:28px">×</button></td></tr>`}).join(''):'';
  if(H.length<2){$('histChart').innerHTML=`<p class="note" style="margin:0">Pulsa «Guardar foto de hoy» una vez al mes (por ejemplo, el día que cobras). Con dos fotos o más verás aquí cómo evolucionan lo aportado y el valor.</p>`;$('histLegend').innerHTML='';return}
  const W=420,Hh=200,L=48,Rr=70,Tp=10,Bt=24;
  const ts=H.map(h=>Date.parse(h.f)),t0=ts[0],t1=ts[ts.length-1];
  const all=H.flatMap(h=>[h.a,h.v]);let lo=Math.min(...all),hi=Math.max(...all);const pad=Math.max((hi-lo)*0.12,hi*0.03,1);lo=Math.max(0,lo-pad);hi=hi+pad;
  const X=t=>L+(t1>t0?(t-t0)/(t1-t0):0.5)*(W-L-Rr),Y=v=>Tp+(1-(v-lo)/(hi-lo))*(Hh-Tp-Bt);
  let s=`<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Evolución de lo aportado y el valor">`;
  for(let k=0;k<=3;k++){const v=lo+(hi-lo)*k/3,y=Y(v);s+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" stroke="var(--border)"/><text x="${L-6}" y="${y+4}" text-anchor="end" font-size="12" fill="var(--muted)">${v>=1000?(v/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+'k':v.toFixed(0)}</text>`}
  [0,H.length-1].forEach(i=>{s+=`<text x="${X(ts[i])}" y="${Hh-6}" text-anchor="${i?'end':'start'}" font-size="12" fill="var(--muted)">${fecha(H[i].f)}</text>`});
  const line=(k,col,dash)=>`<polyline fill="none" stroke="${col}" stroke-width="2" ${dash?'stroke-dasharray="5 4"':''} stroke-linejoin="round" stroke-linecap="round" points="${H.map((h,i)=>X(ts[i])+','+Y(h[k])).join(' ')}"/>`;
  s+=line('a','var(--text2)',true)+line('v','var(--s1)',false);
  const last=H[H.length-1];let ya=Y(last.a),yv=Y(last.v);if(Math.abs(ya-yv)<15){if(yv<=ya)ya=yv+15;else yv=ya+15}
  s+=`<circle cx="${X(t1)}" cy="${Y(last.v)}" r="4" fill="var(--s1)" stroke="var(--surface)" stroke-width="2"/><text x="${X(t1)+8}" y="${yv+4}" font-size="12.5" fill="var(--text2)">Valor</text><text x="${X(t1)+8}" y="${ya+4}" font-size="12.5" fill="var(--text2)">Aportado</text>`;
  s+=`<line id="hxh" y1="${Tp}" y2="${Hh-Bt}" stroke="var(--muted)" stroke-dasharray="3 3" style="display:none"/><rect id="hhit" x="${L}" y="${Tp}" width="${W-L-Rr}" height="${Hh-Tp-Bt}" fill="transparent"/></svg>`;
  $('histChart').innerHTML=s;
  const svg=$('histChart').querySelector('svg'),hit=svg.querySelector('#hhit'),xh=svg.querySelector('#hxh');
  const move=e=>{const r=svg.getBoundingClientRect();const px=(e.clientX-r.left)/r.width*W;let bi=0,bd=Infinity;ts.forEach((t,i)=>{const d=Math.abs(X(t)-px);if(d<bd){bd=d;bi=i}});
    const h=H[bi],g=h.v-h.a;xh.setAttribute('x1',X(ts[bi]));xh.setAttribute('x2',X(ts[bi]));xh.style.display='';
    showTip(`<b>${fecha(h.f)}</b><div class="r"><span>Aportado</span><span>${eur(h.a)}</span></div><div class="r"><span>Valor</span><span>${eur(h.v)}</span></div><div class="r" style="border-top:1px solid var(--border);margin-top:3px;padding-top:3px"><span>${g>=0?'Ganancia':'Pérdida'}</span><span>${sg(g,0)}</span></div>`,e)};
  hit.addEventListener('mousemove',move);hit.addEventListener('touchstart',e=>move(e.touches[0]),{passive:true});hit.addEventListener('touchmove',e=>move(e.touches[0]),{passive:true});
  hit.addEventListener('mouseleave',()=>{hideTip();xh.style.display='none'});
  $('histLegend').innerHTML=`<span><i style="background:var(--s1)"></i>Valor</span><span><i style="background:var(--text2);height:2px;border-radius:0"></i>Aportado (discontinua)</span>`;
}

// ---------- INPUTS ----------
function getPath(p){return p.split('.').reduce((o,k)=>o==null?o:o[k],S)}
function setPath(p,v){const ks=p.split('.');let o=S;ks.slice(0,-1).forEach(k=>o=o[k]);o[ks[ks.length-1]]=v}
function syncInputs(){document.querySelectorAll('[data-k]').forEach(el=>{if(el===document.activeElement)return;const v=getPath(el.dataset.k);
  if(el.type==='checkbox')el.checked=!!v;else if(el.dataset.json)el.value=JSON.stringify(v);else el.value=v==null?'':v})}
document.addEventListener('focusin',e=>{const el=e.target;if(el.dataset&&el.dataset.q&&/\.a$/.test(el.dataset.q))el.dataset.orig=el.value});
document.addEventListener('change',e=>{const el=e.target;if(!(el.dataset&&el.dataset.q&&/\.a$/.test(el.dataset.q)&&el.dataset.orig!==undefined))return;const [pi,qi]=el.dataset.q.split('.').map(Number),x=S.inv[pi]&&S.inv[pi].p[qi];if(!x||isSaldo(x)||x.ext)return;const d=Math.round((num(el.value)-num(el.dataset.orig))*100)/100;el.dataset.orig=el.value;if(Math.abs(d)<0.005)return;
  const k=hoy().slice(0,7);if(k.slice(0,4)!==String(S.anio))return;S.aportExtra=S.aportExtra||{};const o=S.aportExtra[k]=S.aportExtra[k]||{};o[x.id]=Math.round((num(o[x.id])+d)*100)/100;if(Math.abs(o[x.id])<0.005)delete o[x.id];save();render();if(typeof renderControl==='function')renderControl()});
document.addEventListener('change',e=>{if(e.target.id==='liqSel'){S.liqMes=+e.target.value;persist();renderLiq()}});
document.addEventListener('input',e=>{const el=e.target;
  if(el.dataset.k){let v;if(el.type==='checkbox')v=el.checked;else if(el.dataset.json){try{v=JSON.parse(el.value)}catch(_){return}}
    else if(el.type==='number'||el.dataset.num){const sv=String(el.value).trim();v=sv===''?'':num(sv);if(sv!==''&&!isFinite(v))return;
      const keepBlank=['nomina.retManual','ded.planOverride','ded.gymOverride','ded.fix.plan','ded.fix.don','ded.fix.gym','ded.fix.alq','ded.fix.vet','nomina.segEmp','cobeePrevDic.restaurante'].includes(el.dataset.k);if(v===''&&!keepBlank)v=0}
    else v=el.value;
    if(el.dataset.k==='nomina.pagas')v=parseInt(v);
    setPath(el.dataset.k,v)}
  else if(el.id==='cobCorteIn'){S.cobCorte=el.value===''?'':Math.round(num(el.value));save();render();return}
  else if(el.dataset.tr){const [i,f]=el.dataset.tr.split('.');const T=S.autoTras[+i];T[f]=(f==='v'||f==='dia')?el.value:el.value;save();return}
  else if(el.dataset.rf){const F=S.rcmF;const k=el.dataset.rf;F[k]=el.type==='checkbox'?el.checked:el.value;if(k==='com')delete F.comPct;if(k==='v'&&F.tipo!=='venta'){F.neto='';if(F.comPct)F.com=(Math.round(num(F.v)*num(F.comPct))/100).toFixed(2)}if(F.tipo!=='venta'&&['neto','com','comR'].includes(k)){rcmSolve(F);rcmSync(F,el);persist();return}if(k==='v'&&F.tipo!=='venta'){rcmSync(F,el);persist();return}if(k==='ret'&&F.tipo!=='venta'){rcmSync(F,el)}
    if(k==='pid'||k==='tipo'){const x=findProd(F.pid);F.upd=!!x&&F.tipo==='venta';if(k==='pid'&&x&&!F.n)F.n=x.n}if(k==='tipo'||k==='pid'){persist();const f=document.activeElement;if(f)f.blur();renderRcm();return}if(k==='v'){const c=document.querySelector('[data-rf="c"]');if(c)c.placeholder=rcmCosteSug(F)}persist();return}
  else if(el.dataset.l&&el.dataset.l.endsWith('.cobro')){const [k,i]=el.dataset.l.split('.');const x=S.presu[k][+i],v=el.value;x.dia=v===''?'':Math.min(31,Math.max(1,Math.round(num(v))));el.classList.toggle('miss',!v)}
  else if(el.dataset.l){const [k,i,f]=el.dataset.l.split('.');S.presu[k][i][f]=f==='v'?num(el.value):f==='mes'?(el.value?+el.value:''):el.value;if(f==='d'){el.className=el.value?'on':''}if(f==='mes')el.classList.toggle('miss',!el.value&&!el.disabled);if(f==='f'){save();renderLists();render();return}}
  else if(el.dataset.q){const [pi,qi,f]=el.dataset.q.split('.');if(f==='s')_why='Cambio manual del saldo';const X=S.inv[pi].p[qi],hadM=num(X.m)>0;X[f]=(f==='n'||f==='f'||f==='t'||f==='modo'||f==='ref'||f==='src'||f==='clase')?el.value:f==='wd'?(el.value===''?'':+el.value):num(el.value);if(f==='t'||f==='modo'||f==='f'||f==='clase'||(f==='m'&&hadM!==(num(X.m)>0))){const q=el.dataset.q;save();renderLists();render();const ni=document.querySelector(`[data-q="${q}"]`);if(ni&&f==='m'){ni.focus();try{const L=ni.value.length;ni.setSelectionRange&&ni.setSelectionRange(L,L)}catch(_){}}return}}
  else if(el.dataset.pn!=null){S.inv[el.dataset.pn].nombre=el.value}
  else if(el.dataset.dx){const [i,f]=el.dataset.dx.split('.');S.dedExtra[+i][f]=f==='v'?num(el.value):el.value}
  else if(el.dataset.hac){const k=el.dataset.hac;if(k==='veh'){const a=el.value.split(/[,;\s]+/).map(Number).filter(x=>isFinite(x)&&x>0);if(!a.length)return;S.hac.veh=a}else if(k==='fuente')S.hac.fuente=el.value;else S.hac.amort[k.split('.')[1]]=num(el.value)}
  else if(el.dataset.cl&&el.dataset.cl.startsWith('pd.')){const k=el.dataset.cl.slice(3);S.cobeePrevDic=S.cobeePrevDic||{};S.cobeePrevDic[k]=el.value===''?'':num(el.value)}
  else if(el.dataset.cl){const [m,k]=el.dataset.cl.split('.');S.cobeeLog[m]=S.cobeeLog[m]||{};S.cobeeLog[m][k]=el.value===''?'':num(el.value);if(CCATS.every(([c])=>S.cobeeLog[m][c]===undefined||S.cobeeLog[m][c]===''))delete S.cobeeLog[m]}
  else if(el.dataset.pi){const [m,j]=el.dataset.pi.split('.');S.presuLog[m].inc[+j].n=el.value}
  else if(el.dataset.px){const [m,j,f]=el.dataset.px.split('.');const x=S.presuLog[m].extra[+j];x[f]=f==='v'?(el.value===''?'':num(el.value)):el.value}
  else if(el.dataset.pl){const [m,id]=el.dataset.pl.split('.');S.presuLog[m]=S.presuLog[m]||{rows:{}};if(id==='_ing'){S.presuLog[m].ing=el.value===''?'':num(el.value);const lk=(S.ctaMov||[]).find(e=>e.ym===ymOf(m)&&e.k==='nom');if(lk){const nv=el.value===''?0:num(el.value);ctaApply(lk.pid,nv-lk.v);lk.v=nv;if(!nv)S.ctaMov=S.ctaMov.filter(e=>e!==lk)}}else S.presuLog[m].rows[id]=el.value===''?'':num(el.value)}
  else if(el.id==='desdeSel'){S.presu.desdeMes=+el.value;save();render();return}
  else if(el.id==='ctrlMesSel'){S.ctrlMes=+el.value;save();renderControl();render();return}
  else if(el.id==='cobMesSel'){S.cobMesN=+el.value;save();renderCobeeLog();render();return}
  else if(el.id==='normYear'){render();return}
  else if(el.id==='yearSel'){const v=el.value,y=v.startsWith('new:')?v.slice(4):v;if(y!==S.anio){switchYear(y);save();renderLists();render()}return}
  else if(el.dataset.tt){const [i,j,f]=el.dataset.tt.split('.');const t=tits(S.bienes[+i])[+j];t[f]=['pct','nacUsuf','anosRest'].includes(f)?num(el.value):el.value;if(f==='der'||f==='usufTipo'){save();renderLists();render();return}}
  else if(el.dataset.bn){const [i,f]=el.dataset.bn.split('.');const b=S.bienes[+i];b[f]=['precio','pct','manual','vrAnio'].includes(f)?num(el.value):el.value;if(f==='tipo'){b.metodo=BDEF[b.tipo]||'deval';if((b.metodo==='manual'||b.metodo==='catastro')&&!b.manual)b.manual=num(b.precio)}if(['metodo','tipo'].includes(f)){save();renderLists();render();return}}
  else if(el.dataset.dn){const [i,f]=el.dataset.dn.split('.');S.deudas[+i][f]=['pend','cuota','tin','dia'].includes(f)?num(el.value):el.value}
  else if(el.dataset.rg){const f=el.dataset.rg;S.regla[f]=el.type==='checkbox'?el.checked:(f==='umbral'?num(el.value):el.value)}
  else if(el.dataset.fl){const [i,f]=el.dataset.fl.split('.');S.flujos[+i][f]=f==='m'?num(el.value):el.value;if(f==='dest'){save();renderLists();render();return}}
  else if(el.dataset.esc){const [t,k]=el.dataset.esc.split('.');S.esc[t][+k]=num(el.value)}
  else return;
  save();render()});
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.tr&&/\.(fin|dia|clase)$/.test(e.target.dataset.tr))setTimeout(()=>{renderTras();if(/clase$/.test(e.target.dataset.tr)){renderLists();render()}},0);if(e.target.matches('select,input[type=checkbox]'))e.target.dispatchEvent(new Event('input',{bubbles:true}))});
const ADDSEL='[data-mvadd],[data-fladd],[data-r19],[data-rcmadd],[data-cobadd],[data-shsave]';
document.addEventListener('mousedown',e=>{if(e.target.closest&&e.target.closest(ADDSEL))e.preventDefault()});
document.addEventListener('touchend',e=>{const b=e.target.closest&&e.target.closest(ADDSEL);if(!b)return;e.preventDefault();b.click()},{passive:false});
document.addEventListener('keydown',e=>{const t=e.target;if(e.key==='Enter'&&t.dataset&&t.dataset.flin!==undefined){e.preventDefault();const b=document.querySelector(`[data-fladd="${t.dataset.flin}"]`);if(b)b.click();return}if(e.key==='Enter'&&t.id==='shV'){e.preventDefault();shSave();return}if(e.key==='Enter'&&t.id==='cobQv'){e.preventDefault();document.querySelector('[data-cobadd]').click();return}if(e.key==='Escape'&&!$('sheet').hidden){$('sheet').hidden=true;return}if(e.key==='Enter'&&t.dataset&&t.dataset.mvin){e.preventDefault();const b=document.querySelector(`[data-mvadd="${t.dataset.mvin}"]`);if(b)b.click()}});
document.addEventListener('click',e=>{const t=e.target;
  if(t.closest&&t.closest('.tundo')){const f=toast._u;toast._u=null;$('toast').hidden=true;if(f)f();return}
  if(t.dataset.t){if(['ahorro','inversiones'].includes(t.dataset.t)){renderLists();render()}document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b===t));document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id==='s-'+t.dataset.t));window.scrollTo(0,0);if(t.dataset.t==='presupuesto')renderAno();return}
  if(t.dataset.add){if(!S.presu[t.dataset.add])S.presu[t.dataset.add]=[];S.presu[t.dataset.add].push(t.dataset.add==='subs'?{id:uid(),n:'',v:0,f:'m'}:{id:uid(),n:'Nuevo',v:0});save();renderLists();render();const ns=document.querySelectorAll(`[data-l^="${t.dataset.add}."][data-l$=".n"]`);if(ns.length)ns[ns.length-1].focus();return}
  else if(t.dataset.unpromo!==undefined){unpromo(+t.dataset.unpromo);return}
  else if(t.dataset.del){const [k,i]=t.dataset.del.split('.');const gone=S.presu[k][i];S.presu[k].splice(i,1);if(gone&&gone.id)Object.values(S.presuLog||{}).forEach(l=>{if(l.rows)delete l.rows[gone.id]})}
  else if(t.dataset.qadd!=null){const [pi,lq]=t.dataset.qadd.split('.').map(Number);S.inv[pi].p.push(lq?{id:uid(),n:'Nueva cuenta',m:0,a:0,s:0,r:2,t:'fijo',modo:'saldo'}:{id:uid(),n:'Nuevo producto',m:0,a:0,s:0,r:2,t:'rv'})}
  else if(t.dataset.qdel){const [pi,qi]=t.dataset.qdel.split('.');const x=S.inv[pi]&&S.inv[pi].p[qi];if(x&&delAsk(t,[x.id],'Esta cuenta'))return;S.inv[pi].p.splice(qi,1);if(x)unlinkAcct([x.id])}
  else if(t.dataset.pdel!=null){const [pi,lq]=t.dataset.pdel.split('.').map(Number),pl=S.inv[pi];if(pl){const gone=pl.p.filter(x=>!!isLiquido(x)===!!lq).map(x=>x.id);if(delAsk(t,gone,gone.length>1?'Alguna de sus cuentas':'Esta cuenta'))return;pl.p=pl.p.filter(x=>!!isLiquido(x)!==!!lq);if(!pl.p.length)S.inv.splice(pi,1);unlinkAcct(gone)}}
  else if(t.dataset.addplat!=null){const lq=t.dataset.addplat==='1';S.inv.push({nombre:lq?'Nuevo banco':'Nueva plataforma',p:[lq?{id:uid(),n:'Cuenta',m:0,a:0,s:0,r:2,t:'fijo',modo:'saldo'}:{id:uid(),n:'Producto',m:0,a:0,s:0,r:6,t:'rv'}]});save();renderLists();render();const el=[...document.querySelectorAll(`[data-pn="${S.inv.length-1}"]`)].find(e=>e.offsetParent);if(el){el.focus();el.select()}return}
  else if(t.id==='addPlat'){S.inv.push({nombre:'Nuevo banco',p:[{id:uid(),n:'Producto',m:0,a:0,s:0,r:2,t:'fijo'}]});save();renderLists();render();const el=document.querySelector(`[data-pn="${S.inv.length-1}"]`);if(el){el.focus();el.select()}return}
  else if(t.id==='snap'||t.id==='snap2'){const G=gpCalc(),PT=patCalc(),f=hoy();S.hist=(S.hist||[]).filter(h=>h.f!==f);S.hist.push({f,a:G.a,v:G.v,p:G.plats.map(p=>({n:p.n,a:p.a,v:p.v})),act:PT.activos,deu:PT.deudas,pn:PT.neto});S.hist.sort((x,y)=>x.f<y.f?-1:1)}
  else if(t.dataset.hdel!=null){S.hist.splice(+t.dataset.hdel,1)}

  else if(t.id==='loadSheet'){applySheet();migrate()}
  else if(t.id==='undoSheet'){if(S.invBackup)S.inv=S.invBackup;delete S.invBackup;S.sheet1=''}
  else if(t.id==='okSheet'){delete S.invBackup}
  else if(t.id==='doMove'){const msg=moveMoney($('mvFrom').value,$('mvTo').value,num($('mvAmt').value),false);if(msg){$('moveMsg').innerHTML=`<span class="neg">${msg}</span>`;return}}
  else if(t.id==='applyRule'){if(!S.regla.on){$('ruleMsg').innerHTML='<span class="neg">Activa la regla primero.</span>';return}const ex=applyRegla();if(!ex){$('ruleMsg').textContent='No hay exceso que mover.';return}}
  else if(t.id==='addDed'){S.dedExtra=S.dedExtra||[];S.dedExtra.push({n:'Donativo',t:'don',v:0})}
  else if(t.dataset.dxdel!=null){S.dedExtra.splice(+t.dataset.dxdel,1)}
  else if(t.dataset.ttadd!=null){tits(S.bienes[+t.dataset.ttadd]).push({pct:0,der:'nuda',usufTipo:'vit'})}
  else if(t.dataset.ttdel){const [i,j]=t.dataset.ttdel.split('.');tits(S.bienes[+i]).splice(+j,1)}
  else if(t.dataset.mvadd){const [m,id]=t.dataset.mvadd.split('.');const inp=document.querySelector(`[data-mvin="${m}.${id}"]`);const v=parseImp(inp&&inp.value);if(v===null){if(inp)inp.focus();return}if(id.startsWith('fl_')){const fi=(S.flujos||[]).findIndex(q=>'fl_'+q.k===id);const cur=hoy();const fe=cur.slice(0,7)===S.anio+'-'+String(m).padStart(2,'0')?cur:(S.anio+'-'+String(m).padStart(2,'0')+'-'+String(new Date(+S.anio,+m,0).getDate()).padStart(2,'0'));flujoAdd(fi,v,fe);save();renderControl();renderLists();render();const ni=document.querySelector(`[data-mvin="${m}.${id}"]`);if(ni)ni.focus();return}S.presuLog[m]=S.presuLog[m]||{rows:{}};const L=S.presuLog[m];L.rows=L.rows||{};if(/^[xi]\d+$/.test(id)){const it=(id[0]==='x'?L.extra:L.inc)[+id.slice(1)];it.v=movs(it.v).concat([v])}else L.rows[id]=movs(L.rows[id]).concat([v]);save();renderControl();render();const ni=document.querySelector(`[data-mvin="${m}.${id}"]`);if(ni)ni.focus();return}
  else if(t.dataset.mvdel){const [m,id,k]=t.dataset.mvdel.split('.');const L=S.presuLog[m];if(/^[xi]\d+$/.test(id)){const it=(id[0]==='x'?L.extra:L.inc)[+id.slice(1)];const a=movs(it.v);ctaUnlink(m,id[0]+':'+(it.n||'').toLowerCase(),num(a[+k]));a.splice(+k,1);it.v=a}else{const a=movs(L.rows[id]);ctaUnlink(m,'r:'+id,num(a[+k]));a.splice(+k,1);if(a.length)L.rows[id]=a;else delete L.rows[id]}}
  else if(t.dataset.piadd){const m=t.dataset.piadd;S.presuLog[m]=S.presuLog[m]||{rows:{}};S.presuLog[m].inc=S.presuLog[m].inc||[];S.presuLog[m].inc.push({n:'',v:[]});save();renderControl();render();const ni=document.querySelector(`[data-pi="${m}.${S.presuLog[m].inc.length-1}.n"]`);if(ni)ni.focus();return}
  else if(t.dataset.pidel){const [m,j]=t.dataset.pidel.split('.');const it=S.presuLog[m].inc[+j];if(it)ctaUnlinkAll(m,'i:'+(it.n||'').toLowerCase());S.presuLog[m].inc.splice(+j,1)}
  else if(t.dataset.pxadd){const m=t.dataset.pxadd;S.presuLog[m]=S.presuLog[m]||{rows:{}};S.presuLog[m].extra=S.presuLog[m].extra||[];S.presuLog[m].extra.push({n:'',v:[]});save();renderControl();render();const ni=document.querySelector(`[data-px="${m}.${S.presuLog[m].extra.length-1}.n"]`);if(ni){ni.placeholder='¿Qué ha sido?';ni.focus()}return}
  else if(t.dataset.pxdel){const [m,j]=t.dataset.pxdel.split('.');const it=S.presuLog[m].extra[+j];if(it)ctaUnlinkAll(m,'x:'+(it.n||'').toLowerCase());S.presuLog[m].extra.splice(+j,1)}
  else if(t.dataset.clclear){if(t.dataset.clclear==='pd')S.cobeePrevDic={};else delete S.cobeeLog[t.dataset.clclear]}
  else if(t.id==='loadNom'){applyNominas()}
  else if(t.id==='undoNom'){if(S.nomBackup)Object.assign(S,clone(S.nomBackup));delete S.nomBackup;S.nom2026=''}
  else if(t.id==='okNom'){delete S.nomBackup}
  else if(t.id==='addBien'){S.bienes.push({id:uid(),n:'Nuevo bien',tipo:'otro',precio:0,compra:'',mat:'',metodo:'deval',pct:''})}
  else if(t.dataset.bdel!=null){S.bienes.splice(+t.dataset.bdel,1)}
  else if(t.id==='addDeuda'){S.deudas.push({id:uid(),n:'Nueva deuda',pend:0,fecha:hoy(),cuota:0,tin:0,alta:ym()})}
  else if(t.dataset.ddel!=null){const d=S.deudas.splice(+t.dataset.ddel,1)[0];if(d&&num(d.cuota)>0&&d.alta!==ym()){S.deudasFin=S.deudasFin||[];S.deudasFin.push(Object.assign({},d,{fin:ym()}))}}
  else if(t.dataset.sb19!=null){const i=t.dataset.sb19,v=parseImp((document.querySelector(`[data-flin="${i}"]`)||{}).value||''),r=document.querySelector(`[data-sbret="${i}"]`);if(v===null||!r)return;r.value=(Math.round((v/0.81-v)*100)/100).toFixed(2).replace('.',',');return}
  else if(t.dataset.fladd!=null){const i=+t.dataset.fladd,inp=document.querySelector(`[data-flin="${i}"]`),v=parseImp(inp&&inp.value);if(v===null){if(inp)inp.focus();return}if(!flujoAdd(i,v)){if(inp){inp.value='';inp.placeholder='Elige antes a qué producto va'}return}
    {const f=S.flujos[i],ri=document.querySelector(`[data-sbret="${i}"]`),rt=f.k==='sb'&&ri?parseImp(ri.value):null;if(rt>0){const le=f.log[f.log.length-1],rc={id:uid(),tipo:'interes',pid:'',n:'Saveback Trade Republic',f:le.f,v:Math.round((v+rt)*100)/100,c:0,com:0,ret:rt,upd:false,sb:1};S.rcm=S.rcm||[];S.rcm.push(rc);le.id=le.id||uid();le.ret=rt;le.rcm=rc.id;toast(`Saveback ${eur(v,2)} al ETF · en Intereses: bruto ${eur(rc.v,2)}, retención ${eur(rt,2)}`,5000)}}
    save();renderLists();render();if(typeof renderControl==='function')renderControl();const ni=document.querySelector(`[data-flin="${i}"]`);if(ni)ni.focus();return}
  else if(t.dataset.fldel!=null){const [i,j]=t.dataset.fldel.split('.').map(Number),f=S.flujos[i],e=f&&f.log&&f.log[j];if(e){if(!e.pre)flujoMov(f,e.d||f.dest,-num(e.v),e.s);if(e.rcm)S.rcm=(S.rcm||[]).filter(x=>x.id!==e.rcm);f.log.splice(j,1)}save();renderLists();render();if(typeof renderControl==='function')renderControl();return}
  else if(t.dataset.r19){const F=S.rcmF;const base=F.tipo==='venta'?Math.max(0,num(F.v)-(F.c!==''?num(F.c):(rcmCosteN(F)||0))-num(F.com)):rcmRetBase(F);F.ret=(Math.round(base*0.19*100)/100).toString();const i=document.querySelector('[data-rf="ret"]');if(i)i.value=F.ret;if(F.tipo!=='venta'){if(num(F.neto)>0)F.neto='';rcmSync(F)}persist();return}
  else if(t.dataset.c20){const F=S.rcmF;if(F.comPct){delete F.comPct}else{F.comPct=20;if(!rcmSolve(F)&&num(F.v))F.com=(Math.round(num(F.v)*20)/100).toFixed(2)}rcmSync(F);persist();return}
  else if(t.dataset.rcmadd){const F=S.rcmF,x=F.pid&&findProd(F.pid);if(!num(F.v)){$('rcmMsg').textContent='Pon el importe.';return}if(F.tipo==='venta'&&F.c===''){const sug=rcmCosteN(F);if(sug!==null)F.c=String(sug);else{$('rcmMsg').textContent='Pon lo que te costó lo que has vendido.';return}}
    const e={id:uid(),tipo:F.tipo,pid:F.pid||'',n:x?(S.inv.find(pl=>pl.p.includes(x)).nombre+' · '+x.n):(F.n||'Sin nombre'),f:F.f||hoy(),v:num(F.v),c:F.tipo==='venta'?num(F.c):0,com:num(F.com),ret:num(F.ret),upd:!!(x&&F.upd)};if(F.tipo!=='venta'&&e.com&&F.comR)e.comR=true;
    S.rcm=S.rcm||[];S.rcm.push(e);rcmApply(e,1);S.rcmF={tipo:F.tipo,pid:F.pid,f:hoy(),v:'',c:'',com:'',ret:'',neto:'',upd:F.tipo==='venta'?F.upd:false};if(F.comPct)S.rcmF.comPct=F.comPct;if(F.comR)S.rcmF.comR=true;const ae=document.activeElement;if(ae)ae.blur();save();renderLists();render();$('rcmMsg').textContent='Apuntado.';return}
  else if(t.dataset.rcmdel!=null){const e=S.rcm[+t.dataset.rcmdel];if(e){rcmApply(e,-1);S.rcm.splice(+t.dataset.rcmdel,1)}save();renderLists();render();return}
  else if(t.dataset.gorcm){document.querySelector('nav button[data-t=inversiones]').click();const c=$('rcmCard');if(c)c.scrollIntoView({block:'start'});return}
  else if(t.id==='tipsMore'){_tipsAll=!_tipsAll;renderTips(calc());return}
  else if(t.id==='fab'){$('sheet').hidden=false;SH.fresh=true;SH.mes=null;renderSheet();return}
  else if(t.dataset.shclose||t.id==='sheet'){$('sheet').hidden=true;return}
  else if(t.dataset.sht){SH.t=t.dataset.sht;renderSheet();return}
  else if(t.dataset.shchip!==undefined){shChip(+t.dataset.shchip);return}
  else if(t.dataset.shgt){const v=$('shV')&&$('shV').value;SH.gt=t.dataset.shgt;S.shGt=SH.gt;renderSheet();if(v)$('shV').value=v;return}
  else if(t.dataset.shsave){shSave();return}
  else if(t.dataset.modo){S.modo=t.dataset.modo;save();renderMode();return}
  else if(t.dataset.showplan){document.body.classList.toggle('showplan');t.textContent=document.body.classList.contains('showplan')?'Ocultar lo previsto':'Editar lo previsto (fijos, variables, suscripciones…)';return}
  else if(t.dataset.traadd){const A=bankAccs();S.autoTras=S.autoTras||[];S.autoTras.push({id:uid(),f:A[0]?A[0].id:'',t:A[1]?A[1].id:'',v:'',dia:'',alta:hoy()});save();renderTras();return}
  else if(t.dataset.trdel!=null){S.autoTras.splice(+t.dataset.trdel,1);save();renderTras();return}
  else if(t.dataset.gocob){S.modo='completo';save();renderMode();document.querySelector('nav button[data-t=cobee]').click();return}
  else if(t.dataset.showmas){document.body.classList.toggle('showmas');t.textContent=document.body.classList.contains('showmas')?'Ocultar lo avanzado':'Más: impuestos, redondeo, evolución y proyección';return}
  else if(t.dataset.cobadd){const v=parseImp($('cobQv').value);if(v===null){$('cobQv').focus();return}S.cobeeMov=S.cobeeMov||[];S.cobeeMov.push({id:uid(),f:$('cobQf').value||hoy(),v,cat:$('cobQc').value||'restaurante'});const fq=$('cobQf').value||hoy();$('cobQv').value='';$('cobQf').value=hoy();save();renderLists();render();toast('Apuntado en Cobee · se descuenta en la nómina de '+cobNomina(cobPer(fq)[1]));return}
  else if(t.dataset.cobdel){S.cobeeMov=(S.cobeeMov||[]).filter(e=>e.id!==t.dataset.cobdel);save();renderLists();render();return}
  else if(t.dataset.dnm){S.dnModo=t.dataset.dnm;save();renderCat();return}
  else if(t.dataset.catm){S.catModo=t.dataset.catm;save();renderCat();return}
  else if(t.dataset.goinv){const tb=t.dataset.goinv==='a'?'ahorro':'inversiones';document.querySelector(`nav button[data-t=${tb}]`).click();const il=$(tb==='ahorro'?'ahoList':'invList');if(il)il.scrollIntoView({block:'start'});return}
  else if(t.dataset.gopat){document.querySelector('nav button[data-t=patrimonio]').click();const dl=$('deudasList');if(dl)dl.scrollIntoView({block:'center'});return}
  else if(t.id==='resetHac'){S.hac=clone(HAC0)}
  else if(t.id==='repBtn'){const m=$('repMsg');if(!_dl){m.textContent='Las descargas no están disponibles en esta vista.';return}
    if(!repSections().length){m.textContent='Elige al menos una sección.';return}
    m.textContent='Generando…';
    makePdf().then(buf=>_dl.save({filename:'informe-financiero-'+hoy()+'.pdf',data:buf})).then(()=>{m.textContent='Informe descargado.'},e=>{const c=e&&e.code;m.textContent=c==='declined'?'Descarga cancelada.':c==='host_unavailable'?'Esta app no puede guardar archivos: abre la herramienta en el navegador.':c==='rate_limited'?'Espera un momento y vuelve a intentarlo.':'No se pudo generar el informe'+(e&&e.message?': '+e.message:'.')});return}
  else if(t.id==='resetEsc'){S.esc=clone(ESC0)}
  else if(t.id==='resetP'){const N=normasDe(S.anio);S.P=N?Object.assign(clone(P2026),N):clone(P2026)}
  else if(t.id==='normLoad'){const y=$('normYear').value,N=normasDe(y);if(!N)return;S.P=Object.assign(clone(P2026),N,{year:String(S.anio)});if(y!==String(S.anio))S.P.heredado=y;toast(`Cargadas las normas de ${y} en ${S.anio}`)}
  else if(t.id==='normSave'){S.normas=S.normas||{};const o={};P_CAMPOS.forEach(k=>{if(S.P[k]!==undefined)o[k]=clone(S.P[k])});o.fuente=($('normFuente').value||'').trim()||'Guardadas por mí';const nt=($('normNotas').value||'').trim();if(nt)o.notas=nt;S.normas[String(S.anio)]=o;delete S.P.heredado;S.P.year=String(S.anio);toast(`Guardadas como normas de ${S.anio}`)}
  else if(t.id==='normImp'){const ta=$('normJson'),out=$('normImpMsg');let o;try{o=JSON.parse(ta.value)}catch(e){out.textContent='No es un JSON válido: '+e.message;out.className='note neg';return}
    const err=normasValidar(o);if(err.length){out.innerHTML=err.map(esc).join('<br>');out.className='note neg';return}
    const y=String(o.year||S.anio);if(!/^\d{4}$/.test(y)){out.textContent='El año no es válido';out.className='note neg';return}
    S.normas=S.normas||{};S.normas[y]=Object.assign(S.normas[y]||{},o);delete S.normas[y].year;
    if(y===String(S.anio)){S.P=Object.assign(clone(P2026),normasDe(y));}else if(S.ejer&&S.ejer[y]){S.ejer[y].P=Object.assign(clone(P2026),normasDe(y))}
    ta.value='';out.textContent=`Importadas las normas de ${y} (${Object.keys(o).filter(k=>P_CAMPOS.includes(k)).length} valores).`;out.className='note pos';toast(`Normas de ${y} importadas`)}
  else if(t.id==='normCopy'){const o={year:String(S.anio)};P_CAMPOS.forEach(k=>{if(S.P[k]!==undefined)o[k]=S.P[k]});const j=JSON.stringify(o,null,1);try{navigator.clipboard.writeText(j).then(()=>toast('Copiado'),()=>{$('normJson').value=j;toast('Te lo he dejado en el cuadro de importar')})}catch(e){$('normJson').value=j}return}
  else if(t.id==='normDel'){const y=$('normYear').value;if(S.normas&&S.normas[y]){delete S.normas[y];toast(`Quitadas tus normas de ${y}`)}}
  else if(t.id==='resetAll'){if(t.dataset.c!=='1'){t.dataset.c='1';t.textContent='Pulsa otra vez para confirmar';return}S=clone(DEF);t.dataset.c='';t.textContent='Borrar todo'}
  else if(t.id==='copyData'){S.lastExport=hoy();const txt=JSON.stringify(bkClean());$('dataBox').value=txt;
    (navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(()=>$('dataMsg').textContent='Copiado al portapapeles.',()=>{$('dataBox').select();$('dataMsg').textContent='Selecciona el texto y cópialo.'});return}
  else if(t.id==='importData'){try{const o=JSON.parse($('dataBox').value);if(!o.nomina)throw 0;S=Object.assign(clone(DEF),o);delete S._fresh;migrateAll();$('dataMsg').textContent='Datos importados.'}catch(_){$('dataMsg').textContent='El texto pegado no es válido.';return}}
  else return;
  save();renderLists();render()});

function migAportPend(){if(!S.aportDesde||!S.aportDesdeF||!S.aportLed)return;const [yy,mm,dd]=S.aportDesdeF.split('-').map(Number);if(String(yy)!==String(S.anio))return;const base=new Date(yy,mm-1,dd);
  aportRows().forEach(r=>{if(r.fk||r.tx||r.wd>=0||r.d2||r.ref||!(r.dia>0))return;const k=ledKey(mm,r.id),led=S.aportLed[k];if(!led||!led.auto||led.done===false)return;if(fechaCobro(yy,mm-1,r.dia)>base)delete S.aportLed[k]})}
function migrateAll(){migrate();if(!S.mig21){try{(S.deudas||[]).forEach(d=>{if(d.src)deudaAvanza(d)})}catch(e){}S.mig21=true}if(!S.mig20){try{const L=[];(S.ctaMov||[]).forEach(e=>L.push({id:uid(),ts:0,f:null,ym:e.ym,pid:e.pid,d:Math.round(e.sg*e.v*100)/100,s:null,why:kLabel(e.k)}));
  (S.autoLog||[]).forEach(x=>{if(x.undo)return;if(x.from)L.push({id:uid(),ts:x.ts||0,f:x.f,pid:x.from,d:-x.v,s:null,why:'Automático · '+(x.k==='chg'?(x.n||'cargo'):x.k==='tra'?'traspaso':'aportación')});if(x.to&&x.k!=='chg')L.push({id:uid(),ts:x.ts||0,f:x.f,pid:x.to,d:x.v,s:null,why:'Automático · '+(x.k==='tra'?'traspaso':'aportación')})});
  (S.cuadres||[]).forEach(c=>(c.items||[]).forEach(it=>L.push({id:uid(),ts:0,f:c.f,pid:it.id,d:it.dif,s:null,why:'Cuadre con el banco'})));
  L.sort((a,b)=>((b.f||b.ym+'-00')+String(b.ts).padStart(15,'0')).localeCompare((a.f||a.ym+'-00')+String(a.ts).padStart(15,'0')));S.movLog=L;S._balSnap=balSnap()}catch(e){}S.mig20=true}if(!S.mig19){try{migAportPend()}catch(e){}S.mig19=true}if(!S.mig18){if(S.anio==='2026'&&S.P&&S.P.year==='2027')S.P=clone(P2026);if(S.ejer&&S.ejer['2026']&&S.ejer['2026'].P&&S.ejer['2026'].P.year==='2027')S.ejer['2026'].P=clone(P2026);S.mig18=true}if(!S.mig11){migDeudaFijos();S.mig11=true}if(!S.mig12){migSubs();S.mig12=true}if(!S.aportDesdeF&&S.aportDesde){const d=new Date();if(S.aportDesde===d.getFullYear()*100+d.getMonth()+1)S.aportDesdeF=hoy()}if(!S.mig17){migNov26();S.mig17=true}if(!S.mig16){if(S.anio==='2026')S.presu.desdeMes=11;else if(S.ejer&&S.ejer['2026']&&S.ejer['2026'].presu)S.ejer['2026'].presu.desdeMes=11;S.mig16=true}if(!S.mig15){S.inv.forEach(pl=>{if(/trade\s*republic|^tr$/i.test(pl.nombre))pl.p.forEach(x=>{if(x.f==='q'){x.f='d';if(num(x.m)===20)x.m=40;x.dia=x.dia||1;x.dia2=x.dia2||15;delete x.ref}})});S.mig15=true}if(!S.mig14){S.inv.forEach(pl=>{if(/myinvestor/i.test(pl.nombre))pl.p.forEach(x=>{if(num(x.m)===50&&(x.f||'m')==='m')x.f='s'})});S.mig14=true}if(!S.mig13){const d=new Date();S.aportDesde=d.getFullYear()*100+d.getMonth()+1;S.aportDesdeF=hoy();S.aportLed={};syncAportes(true);if(S.lastReg===hoy().slice(0,7))aportRows().forEach(r=>{const k=ledKey(d.getMonth()+1,r.id);if(!S.aportLed[k])S.aportLed[k]={v:Math.round(r.plan*100)/100,auto:true}});S.mig13=true}}
/* ===== v93: acordeón, ayudas, escalas, evolución, previsión, resumen pareja ===== */
const ACC={};
function accOpen(pi){return ACC[pi]!==undefined?ACC[pi]:!(window.matchMedia&&matchMedia('(max-width:600px)').matches)}
function Q(t){return `<details class="qd"><summary aria-label="Qué significa">?</summary><em>${t}</em></details>`}
function helpInv(){return `<details class="qhelp"><summary>¿Qué significan «Parte tuya %» y «Solo saldo»?</summary><p><b>Parte tuya %</b>: si la cuenta es compartida (por ejemplo con tu pareja), pon el porcentaje del dinero que es tuyo. Solo se cuenta esa parte en tu patrimonio. Si es solo tuya, deja 100.</p><p><b>Solo saldo</b>: para cuentas de las que solo quieres saber cuánto dinero hay, sin llevar la cuenta de lo aportado ni de las ganancias. Es lo mejor para cuentas de paso, como la del día a día.</p></details>`}
const ESCTN={escE:'Estatal',escA:'Andalucía'};
function escSync(key){document.querySelectorAll(`textarea[data-k="P.${key}"]`).forEach(t=>t.value=JSON.stringify(S.P[key]))}
function renderEscT(force){const el=$('escTbls');if(!el||!S.P)return;if(!force&&el.contains(document.activeElement))return;
  el.innerHTML=['escE','escA'].map(key=>{const a=S.P[key]||[];return `<div class="esct"><h4>${ESCTN[key]}</h4><table class="esc"><tr><th>Hasta €</th><th>Tipo %</th><th></th></tr>${a.map((r,i)=>{const last=i===a.length-1&&(r[0]===null||r[0]==='');return `<tr><td>${last?'<span class="mut">En adelante</span>':`<input type="text" inputmode="decimal" data-num="1" data-sc="${key}.${i}.0" value="${r[0]??''}" aria-label="Hasta euros">`}</td><td><input type="text" inputmode="decimal" data-num="1" data-sc="${key}.${i}.1" value="${r[1]}" aria-label="Tipo por ciento"></td><td><button type="button" class="x" data-scdel="${key}.${i}" aria-label="Quitar tramo">×</button></td></tr>`}).join('')}</table><button type="button" class="add" data-scadd="${key}">+ Añadir tramo</button></div>`}).join('');
  escSync('escE');escSync('escA')}
function autoSnap(){const d=new Date(),ym=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');if(String(S.anio)!==String(d.getFullYear()))return;
  if(!Array.isArray(S.patHist))S.patHist=[];if(S.patHist.some(h=>h.ym===ym))return;if((S.hist||[]).some(h=>h.pn!==undefined&&h.f&&h.f.slice(0,7)===ym))return;
  const P=patCalc();if(!(P.activos>0||P.deudas>0))return;
  S.patHist.push({ym,tienes:Math.round(P.activos*100)/100,debes:Math.round(P.deudas*100)/100,neto:Math.round(P.neto*100)/100,liquidez:Math.round(P.liq*100)/100,inversiones:Math.round(P.inv*100)/100});S.patHist.sort((a,b)=>a.ym<b.ym?-1:1);save()}
function patSeries(){const m=new Map();(S.patHist||[]).forEach(h=>m.set(h.ym,{ym:h.ym,tienes:h.tienes,debes:h.debes,neto:h.neto}));
  (S.hist||[]).filter(h=>h.pn!==undefined&&h.f).forEach(h=>{const ym=h.f.slice(0,7),o=m.get(ym);if(!o||!o.f||h.f>=o.f)m.set(ym,{ym,f:h.f,tienes:h.act,debes:h.deu,neto:h.pn})});
  return [...m.values()].sort((a,b)=>a.ym<b.ym?-1:1).slice(-24)}
const MC=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
function ymLbl(ym){const [y,m]=ym.split('-');return MC[+m-1]+' '+y.slice(2)}
function renderPatEvo(){const el=$('patEvo');if(!el)return;
  const cb=$('patReal'),ii=$('patInfl');if(cb)cb.checked=!!S.patReal;if(ii&&document.activeElement!==ii)ii.value=S.patInfl===undefined||S.patInfl===''?'':String(S.patInfl).replace('.',',');
  const real=!!S.patReal,inf=(S.patInfl===undefined||S.patInfl===''?2.5:num(S.patInfl))/100,now=new Date(),nm=now.getFullYear()*12+now.getMonth();
  const ser=patSeries().map(h=>{const [y,m]=h.ym.split('-').map(Number),n=Math.max(0,nm-(y*12+m-1));return {...h,v:real?h.neto*Math.pow(1+inf,n/12):h.neto}});
  if(ser.length<2){el.innerHTML=`<p class="note emp">${ser.length?`Ya tienes la primera foto (${ymLbl(ser[0].ym)}: ${eur(ser[0].v)}). Cuando haya una segunda, el mes que viene, aparecerá aquí la línea.`:'Todavía no hay fotos. Se guarda una sola cada mes, la primera vez que abras la herramienta con datos apuntados.'}</p>`;return}
  const W=Math.max(260,el.clientWidth||600),H=190,pl=58,pr=12,pt=14,pb=26;let mn=Math.min(...ser.map(x=>x.v)),mx=Math.max(...ser.map(x=>x.v));if(mn>0)mn=Math.min(mn,0)+0*mn;if(mx<0)mx=0;if(mx-mn<1){mx=mn+1}
  const xs=i=>pl+(ser.length===1?0:i/(ser.length-1)*(W-pl-pr)),ys=v=>pt+(mx-v)/(mx-mn)*(H-pt-pb);
  const mnA=Math.min(...ser.map(x=>x.v)),yb=mnA>=0?mn:mn;
  let g=`<svg class="evo" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Evolución de tu patrimonio neto">`;
  const ticks=[mx,(mx+mn)/2,mn];ticks.forEach(t=>{g+=`<line x1="${pl}" x2="${W-pr}" y1="${ys(t)}" y2="${ys(t)}" class="gl"/><text x="${pl-6}" y="${ys(t)+4}" text-anchor="end" class="gt">${Math.abs(t)>=10000?Math.round(t/1000)+'k':Math.round(t).toLocaleString('es-ES')}</text>`});
  if(mn<0&&mx>0)g+=`<line x1="${pl}" x2="${W-pr}" y1="${ys(0)}" y2="${ys(0)}" class="gz"/>`;
  g+=`<polyline fill="none" class="gline" points="${ser.map((x,i)=>xs(i).toFixed(1)+','+ys(x.v).toFixed(1)).join(' ')}"/>`;
  ser.forEach((x,i)=>{g+=`<circle cx="${xs(i).toFixed(1)}" cy="${ys(x.v).toFixed(1)}" r="${i===ser.length-1?4.5:3}" class="gdot" data-i="${i}"/>`});
  const step=Math.max(1,Math.ceil(ser.length/(W<400?4:8)));ser.forEach((x,i)=>{if(i%step===0||i===ser.length-1){if(i!==ser.length-1&&ser.length-1-i<step)return;g+=`<text x="${xs(i)}" y="${H-6}" text-anchor="${i===0?'start':i===ser.length-1?'end':'middle'}" class="gt">${ymLbl(x.ym)}</text>`}});
  el.innerHTML=g+'</svg>'+(real?`<p class="note" style="margin:4px 0 0">Todo en euros de hoy, descontando una inflación del ${String(inf*100).replace('.',',')} % al año.</p>`:'');
  el.querySelectorAll('circle').forEach(c=>{const x=ser[+c.dataset.i];const h=e=>showTip(`<b>${ymLbl(x.ym)}</b>Neto: ${eur(x.v)}`,e);c.addEventListener('mousemove',h);c.addEventListener('mouseleave',hideTip);c.addEventListener('touchstart',e=>h(e.touches[0]),{passive:true})})}
function forecastCalc(){const R=calc(),B=presuCalc(R),C=colchon(B),d=new Date(),out=[];let bal=liqTot().tot;const start=bal;
  for(let k=1;k<=6;k++){const dt=new Date(d.getFullYear(),d.getMonth()+k,1),mm=dt.getMonth()+1;
    const ing=ingresoMes(B,mm).v,g=key=>presuList(key,mm).reduce((a,x)=>a+planMes(key,x,mm),0);
    const fij=g('fijos'),sub=g('subs'),vr=g('variables'),anu=g('anuales');let inv=0;aportRows(mm).forEach(r=>{if(r.ext||r.tras||r.liq)return;inv+=apPlan(r,mm)});
    const out1=fij+sub+vr+anu,sal=ing-out1-inv;bal+=sal;out.push({dt,mm,ing,out:out1,inv,sal,bal})}
  return {start,out,meta:C.meses?C.gm*C.meses:0,meses:C.meses,gm:C.gm}}
function renderPrev(){const el=$('prevBody');if(!el)return;const F=forecastCalc(),ml=d=>d.toLocaleDateString('es-ES',{month:'short',year:'2-digit'}).replace('.','');
  const bad=F.out.filter(x=>x.bal<0),low=F.meta?F.out.filter(x=>x.bal>=0&&x.bal<F.meta):[];
  let w='';if(bad.length)w=`<p class="warn">Ojo: en <b>${ml(bad[0].dt)}</b> tu saldo bajaría de 0 €.</p>`;else if(low.length)w=`<p class="warn">Ojo: en <b>${ml(low[0].dt)}</b> tu saldo quedaría por debajo de tu colchón (${eur(F.meta)}).</p>`;else w=`<p class="note prevok">${F.meta?`En los próximos 6 meses te mantienes por encima de tu colchón (${eur(F.meta)}).`:'En los próximos 6 meses no bajas de 0 €. Pon tus meses de colchón arriba para que te avise si te acercas.'}</p>`;
  el.innerHTML=`<table class="prevt"><tr><th>Mes</th><th>Entra</th><th>Sale</th><th>Invierto</th><th>Saldo</th></tr><tr class="ini"><td>Hoy</td><td></td><td></td><td></td><td><b>${eur(F.start)}</b></td></tr>${F.out.map(x=>`<tr><td>${ml(x.dt)}</td><td>${eur(x.ing)}</td><td>${eur(x.out)}</td><td>${eur(x.inv)}</td><td class="${x.bal<0?'neg':F.meta&&x.bal<F.meta?'amb':''}"><b>${eur(x.bal)}</b></td></tr>`).join('')}</table>${w}<p class="note">Sale = fijos, deudas, suscripciones, variables (tu media) y anuales en su mes (o repartidos entre 12 si no tienen fecha). Invierto = aportaciones a productos que no son cuentas. Es una estimación: no cuenta imprevistos.</p>`}
function renderExtras(){autoSnap();renderEscT();renderPatEvo();renderPrev()}
/* Resumen para la pareja */
function parData(){const m=mesActual(),ap=aportRows(m),acc=[],ids=new Set();let tot=0,mio=0;
  S.inv.forEach(pl=>pl.p.forEach(x=>{const p=sh(x);if(!(p<1)||!(p>0)&&p!==0)return;if(p>=1)return;ids.add(x.id);const t=num(x.s),a=ap.filter(r=>r.pid===x.id&&!r.ext).reduce((q,r)=>q+apPlan(r,m),0);tot+=t;mio+=t*p;
    acc.push({n:(pl.nombre&&pl.nombre.trim().toLowerCase()!==String(x.n).trim().toLowerCase()?pl.nombre+' · ':'')+x.n,t,pct:p*100,mio:t*p,otro:t*(1-p),ap:a,apMio:a*p})}));
  const obj=(S.objetivos||[]).filter(o=>(o.cuentas||[]).some(id=>ids.has(id))).map(o=>{const c=objCalc(o);return {n:o.n||'Sin nombre',act:c.act,meta:c.meta,pct:c.pct}});
  return {m,acc,obj,tot,mio}}
function parLines(){const D=parData(),f=x=>x.toFixed(0).replace(/\.0$/,''),L=[];const hoyS=new Date().toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});
  L.push({t:'Resumen de cuentas conjuntas',k:'h'},{t:hoyS,k:'s'});
  if(!D.acc.length){L.push({t:'No hay cuentas compartidas apuntadas. Pon «Parte tuya %» por debajo de 100 en una cuenta para que salga aquí.',k:'p'});return L}
  L.push({t:'Saldo total: '+eur(D.tot,2),k:'b'},{t:'Tu parte: '+eur(D.mio,2)+' · Parte de tu pareja: '+eur(D.tot-D.mio,2),k:'p'},{t:'',k:'p'});
  D.acc.forEach(a=>{L.push({t:a.n,k:'b'},{t:`Saldo ${eur(a.t,2)} · tuyo ${eur(a.mio,2)} (${pct(a.pct)}) · de tu pareja ${eur(a.otro,2)} (${pct(100-a.pct)})`,k:'p'},{t:`Aportación prevista este mes: ${eur(a.ap,2)}${a.ap?` (tu parte ${eur(a.apMio,2)})`:''}`,k:'p'})});
  L.push({t:'',k:'p'},{t:'Objetivos conjuntos',k:'b'});
  if(!D.obj.length)L.push({t:'Todavía no hay objetivos ligados a estas cuentas.',k:'p'});else D.obj.forEach(o=>L.push({t:`${o.n}: ${eur(o.act)} de ${eur(o.meta)} (${Math.round(o.pct)} %)`,k:'p'}));
  return L}
function parText(){return parLines().map(l=>l.t).join('\n').replace(/\n{3,}/g,'\n\n')}
async function parImage(){const L=parLines(),sc=2,W=720,pad=28,c=document.createElement('canvas'),x=c.getContext('2d');c.width=W*sc;const font={h:'700 24px system-ui,sans-serif',s:'400 14px system-ui,sans-serif',b:'600 16px system-ui,sans-serif',p:'400 15px system-ui,sans-serif'},lh={h:34,s:24,b:26,p:22};
  const wrap=(t,f)=>{x.font=f;const ws=t.split(' '),r=[];let cur='';ws.forEach(w=>{const n=cur?cur+' '+w:w;if(x.measureText(n).width>W-2*pad&&cur){r.push(cur);cur=w}else cur=n});r.push(cur);return r};
  c.height=10;const rows=[];let H=pad;L.forEach(l=>{if(!l.t){H+=10;return}wrap(l.t,font[l.k]).forEach(s=>{rows.push({s,k:l.k,y:H+lh[l.k]-6});H+=lh[l.k]})});H+=pad;
  c.height=H*sc;x.scale(sc,sc);x.fillStyle='#ffffff';x.fillRect(0,0,W,H);rows.forEach(r=>{x.font=font[r.k];x.fillStyle=r.k==='h'?'#0b6b4a':r.k==='s'?'#6b7570':'#16201b';x.fillText(r.s,pad,r.y)});
  return await new Promise(ok=>c.toBlob(ok,'image/png'))}
async function parSave(blob,name){const buf=await blob.arrayBuffer();if(_dl){await _dl.save({filename:name,data:buf});return}const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
document.addEventListener('click',async e=>{const t=e.target.closest?e.target.closest('button,summary'):null;if(!t)return;
  if(t.dataset&&t.dataset.acc!==undefined){const pi=t.dataset.acc,pl=t.closest('.plat'),b=pl&&pl.querySelector('.accbody');if(!b)return;const o=b.hidden;ACC[pi]=o;b.hidden=!o;t.setAttribute('aria-expanded',o);return}
  if(t.dataset&&t.dataset.scadd){const k=t.dataset.scadd,a=S.P[k];const lastN=a.length&&(a[a.length-1][0]===null);if(!lastN)a.push([null,(a.length?num(a[a.length-1][1]):0)+2]);const n=a.length;a.splice(n-1,0,[(n>1?num(a[n-2][0])||0:0)+10000,num(a[n-1][1])]);save();renderEscT(true);render();return}
  if(t.dataset&&t.dataset.scdel){const [k,i]=t.dataset.scdel.split('.'),a=S.P[k];if(a.length<=1)return;a.splice(+i,1);a[a.length-1][0]=null;save();renderEscT(true);render();return}
  if(t.id==='parBtn'){$('parTxt').textContent=parText();$('parMsg').textContent='';$('parSheet').hidden=false;return}
  if(t.dataset&&t.dataset.parclose){$('parSheet').hidden=true;return}
  if(t.id==='parCopy'){const tx=parText(),m=$('parMsg');try{await navigator.clipboard.writeText(tx);m.textContent='Texto copiado.'}catch(_){try{const ta=document.createElement('textarea');ta.value=tx;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();const ok=document.execCommand('copy');ta.remove();m.textContent=ok?'Texto copiado.':'No se ha podido copiar. Selecciona el texto y cópialo a mano.'}catch(_2){m.textContent='No se ha podido copiar. Selecciona el texto y cópialo a mano.'}}return}
  if(t.id==='parImg'){const m=$('parMsg');try{const b=await parImage();await parSave(b,'resumen-pareja-'+hoy()+'.png');m.textContent='Imagen descargada.'}catch(err){m.textContent=err&&err.code==='declined'?'Descarga cancelada.':'No se ha podido crear la imagen.'}return}
});
document.addEventListener('click',e=>{if(e.target.id==='parSheet')$('parSheet').hidden=true});
document.addEventListener('input',e=>{const el=e.target;if(!el.dataset)return;
  if(el.dataset.sc){const [k,i,j]=el.dataset.sc.split('.'),r=S.P[k]&&S.P[k][+i];if(!r)return;const sv=String(el.value).trim();const v=sv===''?(j==='0'?0:0):num(sv);if(!isFinite(v))return;r[+j]=v;escSync(k);save();render();return}
  if(el.id==='patInfl'){const sv=el.value.trim();if(sv==='')delete S.patInfl;else{const v=num(sv);if(!isFinite(v))return;S.patInfl=v}save();renderPatEvo()}});
document.addEventListener('change',e=>{const el=e.target;if(!el.dataset)return;
  if(el.dataset.sc){const k=el.dataset.sc.split('.')[0],a=S.P[k];if(a&&a.length>1){const last=a.pop();a.sort((x,y)=>num(x[0])-num(y[0]));a.push([null,last[1]])}escSync(k);save();renderEscT(true);render();return}
  if(el.id==='patReal'){S.patReal=el.checked;save();renderPatEvo()}});
if(window.ResizeObserver){const pe=$('patEvo');if(pe){let lw=0;new ResizeObserver(()=>{const w=pe.clientWidth;if(w&&Math.abs(w-lw)>2){lw=w;try{renderPatEvo()}catch(_){}}}).observe(pe)}}
migrateAll();_lastJ=stateJ();persist();renderLists();render();startSync();
(async()=>{try{if(!(window.claude&&claude.use))return;const d=await claude.use('desktop');if(!d||!d.app||!d.app.dock)return;
  const img=new Image();img.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(img,0,0,256,256);d.app.dock.setIcon(c.toDataURL('image/png')).catch(()=>{})}catch(e){}};img.src='data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2096%2096%22%3E%3Crect%20width%3D%2296%22%20height%3D%2296%22%20rx%3D%2226%22%20fill%3D%22%230f3b2c%22/%3E%3Cpath%20d%3D%22M48%2017%20L75%2039%20Q78%2042%2078%2046%20V74%20Q78%2080%2072%2080%20H24%20Q18%2080%2018%2074%20V46%20Q18%2042%2021%2039%20Z%22%20fill%3D%22%231baf7a%22/%3E%3Crect%20x%3D%2230%22%20y%3D%2260%22%20width%3D%229%22%20height%3D%2212%22%20rx%3D%224.5%22%20fill%3D%22%230f3b2c%22/%3E%3Crect%20x%3D%2243.5%22%20y%3D%2252%22%20width%3D%229%22%20height%3D%2220%22%20rx%3D%224.5%22%20fill%3D%22%230f3b2c%22/%3E%3Crect%20x%3D%2257%22%20y%3D%2243%22%20width%3D%229%22%20height%3D%2229%22%20rx%3D%224.5%22%20fill%3D%22%237ff0c4%22/%3E%3C/svg%3E';}catch(e){}})();

/* ===== v92 ===== */
var V92=0;
// --- Deshacer ---
function popMov(arr,v){const a=movs(arr).slice();let i=a.length-1;for(;i>=0;i--)if(Math.abs(num(a[i])-v)<0.0005)break;if(i<0)return null;a.splice(i,1);return a}
function undoRow(m,id,v){return()=>{const L=(S.presuLog||{})[m];if(!L||!L.rows)return false;const a=popMov(L.rows[id],v);if(!a)return false;if(a.length)L.rows[id]=a;else delete L.rows[id];return true}}
function undoItem(m,list,it,v,created){return()=>{const L=(S.presuLog||{})[m];if(!L||!L[list])return false;const a=popMov(it.v,v);if(!a)return false;it.v=a;if(created&&!a.length){const i=L[list].indexOf(it);if(i>=0)L[list].splice(i,1)}return true}}
function shUndoFn(undo,msg){if(!undo)return null;const S0=S,y0=String(S.anio);return()=>{let ok=false;try{ok=S===S0&&String(S.anio)===y0&&undo()}catch(e){ok=false}if(ok){save();renderLists();render();if(typeof renderControl==='function')renderControl();toast('Deshecho: '+msg)}else toast('No se ha podido deshacer')}}
// --- Recientes ---
function shRecent(){const t=SH.t;if(t!=='gasto'&&t!=='ingreso'&&t!=='cobee')return [];const m=shMes(),map=new Map(),add=(k,o,w)=>{const e=map.get(k)||Object.assign({sc:0},o);e.sc+=w;map.set(k,e)};
  if(t==='cobee'){const lim=new Date(Date.now()-60*864e5),ls=lim.getFullYear()+'-'+String(lim.getMonth()+1).padStart(2,'0')+'-'+String(lim.getDate()).padStart(2,'0');(S.cobeeMov||[]).forEach(e=>{if(e.f>=ls&&CCATS.some(([c])=>c===e.cat&&(c!=='seguro'&&c!=='guarderia'||num(S.cobee[c]))))add(e.cat,{k:e.cat,n:(CCATS.find(([c])=>c===e.cat)||[0,e.cat])[1],c:e.cat},1)})}
  else{const R=t==='gasto'?ctrlRows(presuCalc(calc()),m).filter(r=>!/Ahorro|Inversi/.test(r.g)):[];const nm={};R.forEach(r=>nm[r.id]=r);
    [m,m-1].filter(x=>x>=1).forEach(mm=>{const L=(S.presuLog||{})[mm]||{},w=1+(mm===m?.01:0);
      if(t==='gasto'){Object.keys(L.rows||{}).forEach(id=>{const r=nm[id];if(!r)return;const n=movs(L.rows[id]).filter(x=>num(x)>0).length;if(n)add('r:'+id,{k:'r:'+id,n:r.n.replace(/ \((día|cuota|÷12)[^)]*\)$/,'').replace(/ \(cuota.*\)$/,''),gt:r.g==='Gastos variables'?'var':'fijo',c:'r:'+id},n*w)});
        (L.extra||[]).forEach(x=>{const n=movs(x.v).filter(y=>num(y)>0).length;if(n&&x.n)add('x:'+x.n.toLowerCase(),{k:'x:'+x.n.toLowerCase(),n:x.n,gt:'imp',byName:true},n*w)})}
      else(L.inc||[]).forEach(x=>{const n=movs(x.v).filter(y=>num(y)>0).length;if(n&&x.n)add('i:'+x.n.toLowerCase(),{k:'i:'+x.n.toLowerCase(),n:x.n,byName:true},n*w)})})}
  return [...map.values()].sort((a,b)=>b.sc-a.sc).slice(0,6)}
function shChips(){const r=SH.rec||[];if(!r.length)return '';return `<div class="shrec"><span class="shrl">Recientes</span><div class="shrc">${r.map((x,i)=>`<button type="button" class="shchip${SH.chip===x.k?' on':''}" data-shchip="${i}">${esc(x.n)}</button>`).join('')}</div></div>`}
function shApply(w){const c=$('shC');if(!c||!w)return false;const opts=[...c.options];let ok=false;
  let o=w.byName?opts.find(o=>/^(x|i):\d+$/.test(o.value)&&o.textContent.trim().toLowerCase()===String(w.n||'').toLowerCase()):opts.find(o=>o.value===w.c);
  if(o){c.value=o.value;ok=true}else if(w.byName&&w.n){const nv=SH.t==='gasto'?'xn':'in';if(opts.some(o=>o.value===nv)){c.value=nv;const n=$('shN');if(n)n.value=w.n;ok=true}}
  if(ok&&c.onchange)c.onchange();return ok}
function shChip(i){const r=(SH.rec||[])[i];if(!r)return;const v=$('shV')?$('shV').value:'';if(SH.t==='gasto'&&r.gt){SH.gt=r.gt;S.shGt=r.gt}SH.want={c:r.c,n:r.n,byName:!!r.byName};SH.chip=r.k;renderSheet();if(v&&$('shV'))$('shV').value=v;const b=$('shV');if(b)b.focus()}
// teclado de iOS: el panel sigue a la zona visible
addEventListener('DOMContentLoaded',()=>{const vv=window.visualViewport;if(!vv)return;document.querySelectorAll('.sheetbg').forEach(s=>{const f=()=>{if(s.hidden){s.style.top='';s.style.height='';s.style.bottom='';return}s.style.top=vv.offsetTop+'px';s.style.height=vv.height+'px';s.style.bottom='auto'};vv.addEventListener('resize',f);vv.addEventListener('scroll',f);new MutationObserver(f).observe(s,{attributes:true,attributeFilter:['hidden']})})});

// --- ¿Voy bien? ---
function renderHero(){const box=$('heroWrap'),el=$('hero');if(!el||!box)return;const now=new Date();if(+S.anio!==now.getFullYear()){box.hidden=true;return}box.hidden=false;
  const m=now.getMonth()+1,d=now.getDate(),N=new Date(now.getFullYear(),m,0).getDate(),left=N-d+1,b=balanceMes(m),R0=((S.presuLog||{})[m]||{}).rows||{};
  const g=k=>b.gastos.find(x=>x.k===k)||{p:0,r:0},comp=['fijos','anuales','subs'].reduce((a,k)=>a+Math.max(g(k).p,g(k).r),0);
  let vb=0,vs=0;presuList('variables',m).forEach(x=>{vb+=planMes('variables',x,m);const q=realM(R0,x.id,m).v;if(q!==undefined)vs+=q});
  const q=b.ingR-comp-vs-b.imp-b.dP,perDay=Math.max(0,q)/left,tp=Math.min(1,d/N);
  let sem='g',txt='Vas bien';
  let hnota='';
  if(q<0){sem='r';txt='Te estás pasando';hnota=b.imp>=-q&&!(vb>0&&vs>vb)?`Lo que te deja en negativo son los imprevistos (${eur(b.imp)}); en variables vas bien. Así no llegas a apartar todo el ahorro previsto.`:'En conjunto vas en negativo: así no llegas a apartar todo el ahorro previsto.'}
  else if(vb>0&&vs>vb){sem='a';txt='Ojo con los variables';hnota=`Te has pasado en variables, pero en conjunto aún te quedan ${eur(q)}.`}
  else if(vb>0&&(vs/vb)/Math.max(tp,.1)>1.05){sem='a';txt='Ojo, vas algo rápido';hnota=`Vas rápido en variables, pero en conjunto aún te quedan ${eur(q)}.`}
  else if(b.ingR>0&&q<b.ingR*.1){sem='a';txt='Ojo, vas justo';hnota='Te queda poco margen este mes.'}
  const base=vb>0?vb:Math.max(vs+b.imp+Math.max(q,0),1),sp=Math.min(100,(vb>0?vs:vs+b.imp)/base*100);
  const cap=(vb>0?`Día ${d} de ${N} (la marca blanca) · llevas ${eur(vs)} de ${eur(vb)} en gastos variables`:`Día ${d} de ${N} · llevas ${eur(vs+b.imp)} gastados fuera de lo fijo`)+(hnota?`<br><b>${hnota}</b>`:'');
  const lib=presuCalc(calc()).libre,des=[['Entra este mes',b.ingR,1],['Fijos, cuotas y suscripciones',comp],['Variables (llevas)',vs],['Imprevistos',b.imp],['Ahorro e inversión previstos',b.dP]].filter(r=>Math.abs(r[1])>0.005);
  const hdes=`<div class="hdes">${des.map(([l,v,pos])=>`<div><span>${l}</span><b>${pos?'':'−'}${eur(v)}</b></div>`).join('')}${(q<0)!==(lib<0)?`<p>«Libre al mes» (${eur(lib)}) es el plan con tu nómina media y sin imprevistos; aquí cuenta lo que ya ha pasado este mes.</p>`:''}</div>`;
  el.innerHTML=`<div class="hmain"><div class="hh"><span class="hl">${MESES[m-1]}</span><span class="hsem"><i class="semd ${sem}"></i>${txt}</span></div>
  <div class="hv"><small>${q<0?'Te faltan':'Te quedan'}</small><b class="${q<0?'neg':''}">${eur(Math.abs(q))}</b><small>este mes</small></div>
  <div class="hd">${q<0?'Lo que entra no cubre todo lo previsto este mes':`≈ <b>${eur(perDay)}</b> al día hasta fin de mes`}</div></div>
  <div class="hside"><div class="htrack" role="img" aria-label="Has gastado el ${Math.round(sp)} % de tus gastos variables y va el ${Math.round(tp*100)} % del mes"><i class="hfill ${sem==='g'?'':sem}" style="width:${sp}%"></i><i class="hmark" style="left:${tp*100}%"></i></div><div class="hcap">${cap}</div>${hdes}</div>`}

// --- En qué se va tu dinero ---
var GCOL={'Gastos fijos':'var(--s1)','Gastos variables':'var(--s2)','Suscripciones':'var(--s7)','Gastos anuales (este mes)':'var(--s5)'};
function limpiaN(n){return n.replace(/ \((día|cuota|÷12)[^)]*\)$/,'').replace(/ \(cuota.*\)$/,'')}
function fillMesSel(sel,all,cur){if(!sel)return;if(sel.options.length===(all?13:12)){if(sel.value!==String(cur)&&document.activeElement!==sel)sel.value=String(cur);return}sel.innerHTML=(all?'<option value="0">Todo el año</option>':'')+MESES.map((n,i)=>`<option value="${i+1}">${n}</option>`).join('');sel.value=String(cur)}
var CATS={m:0},BUS={m:0};
function gastoItems(m){const B=presuCalc(calc()),L=(S.presuLog||{})[m]||{rows:{}},o=[];ctrlRows(B,m).forEach(r=>{if(/Ahorro|Inversi/.test(r.g)||r.id.startsWith('ap_')||r.id.startsWith('fl_')||r.id==='_inv')return;const v=realM(L.rows,r.id,m).v;if(v!==undefined&&v>0.005)o.push({n:limpiaN(r.n),v,c:GCOL[r.g]||'var(--s1)'})});(L.extra||[]).forEach(x=>{const v=rowReal(x.v);if(v!==undefined&&v>0.005&&x.n)o.push({n:x.n,v,c:'var(--s8)'})});return o}
function renderGastoBars(){const el=$('catBars');if(!el)return;if(!CATS.m)CATS.m=mesActual();fillMesSel($('catM'),false,CATS.m);
  const A={};gastoItems(CATS.m).forEach(x=>{const k=x.n.toLowerCase();if(A[k])A[k].v+=x.v;else A[k]=Object.assign({},x)});let it=Object.values(A).sort((a,b)=>b.v-a.v);const tot=it.reduce((a,x)=>a+x.v,0);
  window.CSUM=Object.assign(window.CSUM||{},{cat:tot>0?MESES[CATS.m-1].slice(0,3).toLowerCase()+' · '+eur(tot):''});const cs=document.querySelector('#s-presupuesto .catcard .csum');if(cs)cs.textContent=window.CSUM.cat;
  if(!it.length){el.innerHTML=`<p class="note" style="margin:10px 0 0">Aún no hay gastos apuntados en ${MESES[CATS.m-1].toLowerCase()}. Cuando apuntes alguno con «+ Apuntar», verás aquí en qué se va.</p>`;return}
  if(it.length>9){const rest=it.slice(8),ov=rest.reduce((a,x)=>a+x.v,0);it=it.slice(0,8).concat([{n:'Otros ('+rest.length+')',v:ov,c:'var(--neutral)'}])}
  const mx=Math.max(...it.map(x=>x.v));el.innerHTML=`<p class="bust">Total gastado: <b>${eur2(tot)}</b></p>`+it.map(x=>`<div class="cbr"><div class="cbt"><span>${esc(x.n)}</span><b>${eur2(x.v)}<small>${Math.round(x.v/tot*100)} %</small></b></div><div class="cbb"><i style="width:${Math.max(2,x.v/mx*100)}%;background:${x.c}"></i></div></div>`).join('')}
// --- Buscar ---
var nrm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function renderBuscar(){const el=$('busRes');if(!el)return;fillMesSel($('busM'),true,BUS.m);const q=nrm(($('busQ')||{}).value).trim(),mm=+($('busM')||{}).value||0;
  if(!q&&!mm){el.innerHTML='<p class="note" style="margin:10px 0 0">Escribe un concepto (por ejemplo «gasolina») o elige un mes para ver lo que has apuntado.</p>';return}
  const out=[];for(let m=1;m<=12;m++){if(mm&&m!==mm)continue;const L=(S.presuLog||{})[m];if(!L)continue;const names={};ctrlRows(presuCalc(calc()),m).forEach(r=>names[r.id]=limpiaN(r.n));
    Object.keys(L.rows||{}).forEach(id=>{const n=names[id];if(!n)return;movs(L.rows[id]).forEach(v=>{if(num(v))out.push({m,n,v:num(v)})})});(L.extra||[]).forEach(x=>movs(x.v).forEach(v=>{if(x.n&&num(v))out.push({m,n:x.n,v:num(v)})}));(L.inc||[]).forEach(x=>movs(x.v).forEach(v=>{if(x.n&&num(v))out.push({m,n:x.n,v:num(v),inc:1})}))}
  const R=out.filter(x=>!q||nrm(x.n).includes(q)).sort((a,b)=>b.m-a.m);if(!R.length){el.innerHTML='<p class="note" style="margin:10px 0 0">No hay movimientos que coincidan.</p>';return}
  const tot=R.reduce((a,x)=>a+(x.inc?0:x.v),0),shown=R.slice(0,60);
  el.innerHTML=`<p class="bust">${R.length} ${R.length===1?'movimiento':'movimientos'} · gastado: <b>${eur2(tot)}</b>${R.length>60?' · se muestran los 60 más recientes':''}</p>`+shown.map(x=>`<div class="busr"><span>${esc(x.n)}</span><b class="${x.inc?'pos':''}">${x.inc?'+':''}${eur2(x.v)}</b><small>${MESES[x.m-1]}${x.inc?' · ingreso':''}</small></div>`).join('')}
document.addEventListener('input',e=>{if(e.target.id==='busQ')renderBuscar();if(e.target.id==='repNota'){const k=repKey();S.notasMes=S.notasMes||{};S.notasMes[k]=e.target.value;save()}});
document.addEventListener('change',e=>{if(e.target.id==='busM'){BUS.m=+e.target.value;renderBuscar()}if(e.target.id==='catM'){CATS.m=+e.target.value;renderGastoBars()}});

// --- Navegación por grupos ---
var NGR=[['resumen',['resumen']],['mes',['presupuesto','cobee']],['dinero',['ahorro','inversiones','patrimonio']],['nomren',['nomina','renta']],['ajustes',['ajustes']]];
var NLAB={resumen:'Resumen',presupuesto:'Presupuesto',cobee:'Cobee',ahorro:'Ahorro',inversiones:'Inversiones',patrimonio:'Patrimonio',nomina:'Nómina',renta:'Renta',ajustes:'Parámetros'},NLAST={};
function navVis(t){const b=document.querySelector(`#tabsAll button[data-t=${t}]`);return !!b&&getComputedStyle(b).display!=='none'}
function navCenter(b){const n=b&&b.parentElement;if(!n||n.scrollWidth<=n.clientWidth+1)return;const r=b.getBoundingClientRect(),q=n.getBoundingClientRect();n.scrollTo({left:n.scrollLeft+(r.left-q.left)-(q.width-r.width)/2,behavior:'smooth'})}
function navUpdate(){if(!V92)return;const on=document.querySelector('#tabsAll button.on'),t=on?on.dataset.t:'resumen';let act=null;
  NGR.forEach(([g,L])=>{const vis=L.filter(navVis),b=document.querySelector(`#tabs [data-g=${g}]`);if(!b)return;b.hidden=!vis.length;const is=L.includes(t);b.classList.toggle('on',is);if(is){act=[g,vis];NLAST[g]=t}});
  const sn=$('subnav');if(!sn)return;if(act&&act[1].length>1){sn.hidden=false;sn.innerHTML=act[1].map(x=>`<button type="button" data-st="${x}" class="${x===t?'on':''}">${NLAB[x]}</button>`).join('')}else{sn.hidden=true;sn.innerHTML=''}
  requestAnimationFrame(()=>{navCenter(document.querySelector('#tabs button.on'));navCenter(document.querySelector('#subnav button.on'));if(typeof fixHeader==='function')fixHeader()})}
document.addEventListener('click',e=>{const gb=e.target.closest('[data-g]');if(gb){const L=(NGR.find(x=>x[0]===gb.dataset.g)||[0,[]])[1].filter(navVis),t=L.includes(NLAST[gb.dataset.g])?NLAST[gb.dataset.g]:L[0];const b=t&&document.querySelector(`#tabsAll button[data-t=${t}]`);if(b)b.click();return}
  const sb=e.target.closest('[data-st]');if(sb){const b=document.querySelector(`#tabsAll button[data-t=${sb.dataset.st}]`);if(b)b.click();return}
  if(e.target.closest('#tabsAll button'))navUpdate()});

// --- Repaso del mes ---
var REP={step:0,m:0};
function repMes(){const n=new Date(),d=n.getDate();if(+S.anio!==n.getFullYear())return +S.ctrlMes||12;const cm=n.getMonth()+1;return d<=7&&cm>1?cm-1:cm}
function repKey(){return S.anio+'-'+String(REP.m||repMes()).padStart(2,'0')}
function renderRepCard(){const c=$('repCard'),l=$('repLink');if(!c)return;const n=new Date(),d=n.getDate(),N=new Date(n.getFullYear(),n.getMonth()+1,0).getDate(),m=repMes(),k=S.anio+'-'+String(m).padStart(2,'0'),hecho=(S.repasos||{})[k],ven=+S.anio===n.getFullYear()&&(d>=N-3||d<=7);
  c.hidden=!(ven&&!hecho);if(!c.hidden)c.innerHTML=`<h2>Repaso del mes</h2><p>Es buen momento para cerrar ${MESES[m-1].toLowerCase()}: sube tu extracto, cuadra tus cuentas y mira cómo te ha ido. Son 4 pasos cortos.</p><button class="btn" data-repopen="1">Empezar el repaso</button>`;
  if(l)l.textContent=hecho?`Repaso de ${MESES[m-1].toLowerCase()} hecho el ${fecha(hecho)} · volver a verlo`:'Hacer el repaso del mes'}
function repOpen(){REP.m=repMes();REP.step=0;$('repDlg').hidden=false;renderRep()}
function renderRep(){const m=REP.m,k=repKey(),st=REP.step,T=['Sube tu extracto','Cuadra tus cuentas','Previsto frente a real','Nota del mes'];
  $('repTit').textContent='Repaso de '+MESES[m-1].toLowerCase();$('repDots').innerHTML=T.map((x,i)=>`<i class="${i<=st?'on':''}"></i>`).join('');let h=`<h3>Paso ${st+1} de 4 · ${T[st]}</h3>`;
  if(st===0)h+=`<p>Si subes el extracto de tu banco (PDF, Excel, CSV o foto), apunto los movimientos por ti. Si ya lo has hecho o no lo tienes, pasa al siguiente paso.</p><button class="btn wide" data-repimp="1">Subir extracto</button>`;
  else if(st===1){const l=(S.cuadres||[])[0],n=bankAccs().length;h+=`<p>Compara el saldo que ve la app con el que tienes de verdad en el banco.${l?` La última vez que cuadraste fue el ${fecha(l.f)}.`:''}</p>${n?`<button class="btn wide" data-repcuad="1">Cuadrar mis ${n===1?'cuenta':'cuentas'}</button>`:'<p>Aún no tienes cuentas bancarias en Ahorro.</p>'}`}
  else if(st===2){const D=liqData(m),e=v=>eur(Math.round(v)),kk=(l,r,p,gasto,ab)=>{const dd=r-p,good=gasto?dd<=0.5:dd>=-0.5;return `<div><div class="l">${l}</div><div class="v ${Math.abs(dd)<1?'':good?'pos':'neg'}">${e(ab?Math.abs(r):r)}</div><div class="p">Previsto ${p<0&&ab?'−'+e(-p):e(p)}</div></div>`},mal=D.rows.filter(x=>x.r-x.p>=1).sort((a,b)=>(b.r-b.p)-(a.r-a.p)).slice(0,3);
    h+=`<div class="liqk">${kk('Ingresos',D.iR,D.iP,false)}${kk('Gastos',D.gR,D.gP,true)}${kk(D.sR>=0?'Te sobró':'Te faltó',D.sR,D.sP,false,true)}</div>${D.hay?'':'<p>Aún no has apuntado gastos de este mes: se usa lo previsto.</p>'}${mal.length?`<p style="margin-bottom:0"><b>Puedes mejorar en</b></p><ul>${mal.map(x=>`<li>${esc(x.n)}: ${e(x.r-x.p)} de más</li>`).join('')}</ul>`:D.hay?'<p>Todo dentro de lo previsto. ¡Bien!</p>':''}`}
  else{const hecho=(S.repasos||{})[k];h+=`<p>Apunta lo que quieras recordar de ${MESES[m-1].toLowerCase()}: un gasto raro, algo que cambiar el mes que viene…</p><textarea id="repNota" placeholder="Por ejemplo: gasté de más en ocio por el cumpleaños.">${esc((S.notasMes||{})[k]||'')}</textarea>${hecho?`<p style="margin-bottom:0">Ya cerraste este mes el ${fecha(hecho)}.</p>`:''}`}
  $('repBody').innerHTML=h;$('repFoot').innerHTML=(st?'<button class="btn sec" data-repbk="1">Atrás</button>':'')+(st<3?`<button class="btn" data-repnx="1">${st===0?'Siguiente':'Siguiente'}</button>`:'<button class="btn" data-repend="1">Cerrar el mes</button>')}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
  if(d.repopen){repOpen();return}if(d.repclose){$('repDlg').hidden=true;return}if(d.repnx){REP.step=Math.min(3,REP.step+1);renderRep();return}if(d.repbk){REP.step=Math.max(0,REP.step-1);renderRep();return}
  if(d.repimp){$('repDlg').hidden=true;$('impFile').click();return}
  if(d.repcuad){$('repDlg').hidden=true;document.querySelector('nav button[data-t=ahorro]').click();S.cuadOpen=true;renderCuadre();const c=$('cuadreBody');if(c)setTimeout(()=>{c.scrollIntoView({block:'center'});const f=document.querySelector('[data-cuad]');if(f)f.focus({preventScroll:true})},60);return}
  if(d.repend){const k=repKey();S.repasos=S.repasos||{};S.repasos[k]=hoy();save();$('repDlg').hidden=true;renderRepCard();toast('Repaso de '+MESES[REP.m-1].toLowerCase()+' cerrado');return}});
document.addEventListener('mousedown',e=>{if(e.target.id==='repDlg')$('repDlg').hidden=true});
V92=1;try{renderHero();renderGastoBars();renderBuscar();renderRepCard()}catch(err){console.error(err)}navUpdate();

