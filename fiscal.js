/* Parámetros fiscales: Seguridad Social, IRPF (escalas estatal y andaluza), SMI y tablas de Hacienda */
const P2027_DIFF={year:'2027',ssMEI:0.17,smi:18004,dedSmi:1033.58,dedSmiLim:23171.89};
const P2026={year:'2026',minE:5550,minA:5790,otrosGastos:2000,smi:17094,dedSmi:590.89,dedSmiLim:20048.45,planInd:1500,planEmp:8500,
  ssCC:4.70,ssDesI:1.55,ssDesT:1.60,ssFP:0.10,ssMEI:0.15,baseMin:950.98,baseMax:5101.20,
  restDia:11,transp:1500,seguro:500,
  escE:[[12450,9.5],[20200,12],[35200,15],[60000,18.5],[300000,22.5],[null,24.5]],
  escA:[[13000,9.5],[21100,12],[35200,15],[60000,18.5],[null,22.5]]};
function escala(base,tr){let c=0,prev=0;for(const [lim,t] of tr){const top=lim==null?Infinity:lim;if(base>prev)c+=(Math.min(base,top)-prev)*t/100;prev=top;if(base<=top)break}return c}
const HAC0={fuente:'Orden HAC/1501/2025 (ejercicio 2026)',veh:[100,84,67,56,47,39,34,28,24,19,17,13,10],amort:{tec:25,elec:20,hogar:10,enseres:15}};
/* Biblioteca de normas por año incluida en la app. Las que cargues tú se guardan en S.normas y mandan sobre estas. */
const NORMAS_BASE={'2026':Object.assign(JSON.parse(JSON.stringify(P2026)),{fuente:'Normativa vigente en 2026 (LIRPF, Ley andaluza 5/2021, Orden de cotización 2026)'}),
  '2027':Object.assign(JSON.parse(JSON.stringify(P2026)),P2027_DIFF,{fuente:'2026 + SMI y MEI aprobados para 2027'})};
