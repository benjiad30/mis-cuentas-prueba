import { FIREBASE } from './config.js';
import { netoEstimado } from './fiscal.js';

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pn = s => {
  if (typeof s === 'number') return s;
  let t = String(s ?? '').replace(/[\s€%]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/\.(?=\d{3}(\D|$))/g, '');
  const v = parseFloat(t); return isFinite(v) ? v : 0;
};
let NF;
try { NF = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' }); }
catch { NF = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }); }
const eur = v => NF.format(Math.round((+v || 0) * 100) / 100);
const menos = v => (Math.round((+v || 0) * 100) ? '−' : '') + eur(v);
const eur0 = v => eur(v).replace(/,00\s/, ' ');
const inp = v => (v === '' || v == null || !+v) ? '' : (Math.round(v * 100) / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 });
const pct = v => (v >= 0 ? '+' : '') + v.toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' %';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const pad = n => String(n).padStart(2, '0');
const isoDe = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoyISO = () => isoDe(new Date());
const mananaISO = () => { const d = new Date(); d.setDate(d.getDate() + 1); return isoDe(d); };
const mesDe = iso => iso.slice(0, 7);
const mesLbl = m => { const [y, mm] = m.split('-'); return `${MESES[+mm - 1]} ${y}`; };
const mesAdd = (m, k) => { let [y, mm] = m.split('-').map(Number); mm += k; while (mm < 1) { mm += 12; y--; } while (mm > 12) { mm -= 12; y++; } return `${y}-${pad(mm)}`; };
const diasMes = m => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm, 0).getDate(); };
const fechaDia = (m, dia) => `${m}-${pad(Math.min(+dia, diasMes(m)))}`;
const fechaCorta = iso => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

/* ---------- estado ---------- */
let C = null;          // plan y cuentas
let MV = {};           // movimientos {id: {id,f,n,v,tipo,c,cu,de,a,t}}
let ready = false;
let user = null;
let UI = { tab: 'mes', mes: mesDe(hoyISO()), edit: null, tipo: 'g', acc: null };
let W = null;
let api = null;

const TIPOS_CU = { banco: 'Cuenta corriente', ahorro: 'Cuenta de ahorro', inversion: 'Inversión' };
const FIJOS0 = ['Alquiler o hipoteca', 'Luz', 'Agua', 'Internet y móvil', 'Seguros'];
const VARS0 = ['Supermercado', 'Transporte y gasolina', 'Comer fuera y ocio', 'Ropa y cuidado personal', 'Otros gastos'];

/* Datos antiguos → formato actual */
function migrar(c) {
  if (!c) return c;
  if (!c.cuentas || !c.cuentas.length) { c.cuentas = [{ id: 'cp', n: 'Cuenta principal', tipo: 'banco', s: 0, ts: Date.now() }]; }
  if (!c.cPrin || !c.cuentas.some(x => x.id === c.cPrin)) c.cPrin = c.cuentas[0].id;
  if (!c.aport) c.aport = +c.ahorro ? [{ id: uid(), a: '', v: +c.ahorro, dia: '' }] : [];
  c.fijos = (c.fijos || []).map(x => ({ dia: '', ...x }));
  c.vars = c.vars || [];
  c.autoDesde = c.autoDesde || mananaISO();
  c.borr = c.borr || [];
  return c;
}

/* ---------- cálculos ---------- */
const suma = l => (l || []).reduce((a, x) => a + (pn(x.v) || 0), 0);
const ingresoMes = m => {
  const mm = +m.split('-')[1];
  return (+C.neto || 0) + (C.pagas == 14 && (mm === 6 || mm === 12) ? (+C.extra || 0) : 0);
};
const ingresoMedio = c => ((+c.neto || 0) * 12 + (c.pagas == 14 ? (+c.extra || 0) * 2 : 0)) / 12;
const ahorroPlan = c => suma(c.aport);
const movsMes = m => Object.values(MV).filter(x => x.f && mesDe(x.f) === m).sort((a, b) => b.f.localeCompare(a.f) || (b.t || 0) - (a.t || 0));
const catNom = id => (C.vars.find(x => x.id === id) || {}).n || 'Otros';
const cuenta = id => C.cuentas.find(x => x.id === id);
const cuNom = id => (cuenta(id) || {}).n || 'Cuenta borrada';

function efecto(m, id) {
  const v = +m.v || 0;
  if (m.tipo === 't') return (m.a === id ? v : 0) - (m.de === id ? v : 0);
  if ((m.cu || C.cPrin) !== id) return 0;
  return m.tipo === 'g' || m.tipo === 'f' ? -v : v;
}
const saldo = a => (+a.s || 0) + Object.values(MV).reduce((t, m) => (m.t || 0) > (a.ts || 0) ? t + efecto(m, a.id) : t, 0);
const aportado = a => (+a.ap || 0) + Object.values(MV).reduce((t, m) => m.tipo === 't' && (m.t || 0) > (a.apTs || a.ts || 0) ? t + efecto(m, a.id) : t, 0);
const rendAnio = (a, y) => Object.values(MV).reduce((t, m) => m.tipo === 'r' && (m.cu || C.cPrin) === a.id && m.f.startsWith(y) ? t + (+m.v || 0) : t, 0);

/* ---------- movimientos automáticos ---------- */
function autos() {
  const L = [];
  if (+C.diaCobro && +C.neto) L.push({ id: 'nom', tipo: 'n', n: 'Nómina', dia: +C.diaCobro, cu: C.cPrin, v: m => ingresoMes(m) });
  for (const f of C.fijos) if (+f.dia && pn(f.v)) L.push({ id: 'f' + f.id, tipo: 'f', n: f.n, dia: +f.dia, cu: C.cPrin, v: () => pn(f.v) });
  for (const a of C.aport) if (+a.dia && a.a && cuenta(a.a) && pn(a.v)) L.push({ id: 'p' + a.id, tipo: 't', n: 'Ahorro del mes', dia: +a.dia, de: C.cPrin, a: a.a, v: () => pn(a.v) });
  return L;
}
let corriendo = false;
function runAutos() {
  if (!C?.listo || corriendo) return 0;
  corriendo = true;
  const hoy = hoyISO(), L = autos(); let n = 0;
  for (let m = mesDe(C.autoDesde); m <= mesDe(hoy); m = mesAdd(m, 1)) {
    for (const a of L) {
      const f = fechaDia(m, a.dia), id = `a_${m}_${a.id}`;
      if (f < C.autoDesde || f > hoy || MV[id] || C.borr.includes(id)) continue;
      const mv = { id, f, n: a.n, v: Math.round(a.v(m) * 100) / 100, tipo: a.tipo, t: Date.now(), auto: 1 };
      if (a.tipo === 't') { mv.de = a.de; mv.a = a.a; } else mv.cu = a.cu;
      MV[id] = mv; api.putMov(mv); n++;
    }
  }
  corriendo = false;
  return n;
}
function proximos(dias = 31) {
  const hoy = hoyISO(), fin = new Date(); fin.setDate(fin.getDate() + dias); const finI = isoDe(fin);
  const L = autos(), out = [];
  for (let m = mesDe(hoy); m <= mesDe(finI); m = mesAdd(m, 1))
    for (const a of L) { const f = fechaDia(m, a.dia); if (f > hoy && f <= finI && f >= C.autoDesde) out.push({ ...a, f, val: a.v(m) }); }
  return out.sort((x, y) => x.f.localeCompare(y.f));
}

/* ---------- pantallas ---------- */
function show(id) {
  for (const k of ['boot', 'auth', 'wiz', 'app']) $('#' + k).hidden = k !== id;
  $('#fab')?.toggleAttribute('hidden', id !== 'app');
}
function route() {
  if (!ready) return show('boot');
  if (W) return show('wiz');
  if (!C || !C.listo) { startWiz(); return show('wiz'); }
  migrar(C);
  runAutos();
  show('app');
  render();
}

/* ---------- filas editables ---------- */
const ROWS = {
  fijos: { cols: ['Concepto', '€ al mes', 'Día'], dia: true, ph: 'Ej. Gimnasio' },
  vars: { cols: ['Concepto', '€ al mes'], ph: 'Ej. Regalos' },
  cuentas: { cols: ['Nombre', 'Saldo hoy'], ph: 'Ej. Cuenta de ahorro', vf: 's' },
  aport: { cols: ['A dónde va', '€ al mes', 'Día'], dia: true, sel: true }
};
function rowsHtml(key, list, accs = []) {
  const R = ROWS[key], vf = R.vf || 'v', cl = R.dia ? 'row d' : 'row';
  const opts = sel => `<option value="">Sin cuenta</option>` + accs.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.n || 'Sin nombre')}</option>`).join('');
  return `<div class="rows" data-k="${key}">
    <div class="${cl} h">${R.cols.map(c => `<span>${c}</span>`).join('')}<span></span></div>
    ${list.map(x => `<div class="${cl}" data-id="${x.id}">
      ${R.sel ? `<select data-f="a" aria-label="Cuenta de destino">${opts(x.a)}</select>` : `<input data-f="n" value="${esc(x.n)}" placeholder="${esc(R.ph)}" aria-label="${R.cols[0]}">`}
      <input data-f="${vf}" class="n" inputmode="decimal" value="${esc(inp(pn(x[vf])))}" placeholder="0" aria-label="${R.cols[1]}">
      ${R.dia ? `<input data-f="dia" class="n" inputmode="numeric" maxlength="2" value="${esc(x.dia || '')}" placeholder="–" aria-label="Día del mes">` : ''}
      <button class="x" type="button" data-rm="${x.id}" aria-label="Quitar">×</button></div>`).join('')}
  </div>
  <button class="lnk addrow" type="button" data-add="${key}">+ Añadir ${key === 'cuentas' ? 'otra cuenta' : 'otro'}</button>`;
}
function readRows(root, d) {
  root.querySelectorAll('.rows').forEach(r => {
    const k = r.dataset.k;
    d[k] = [...r.querySelectorAll('.row[data-id]')].map(x => {
      const o = { ...(d[k].find(y => y.id === x.dataset.id) || {}), id: x.dataset.id };
      x.querySelectorAll('[data-f]').forEach(i => { o[i.dataset.f] = i.value; });
      if ('dia' in o) { const n = Math.round(pn(o.dia)); o.dia = n >= 1 && n <= 31 ? n : ''; }
      return o;
    });
  });
}
function rowsClick(t, root, d, rerender, collect) {
  if (t.dataset.add) {
    collect();
    const k = t.dataset.add, n = { id: uid(), n: '', v: '' };
    if (k === 'cuentas') Object.assign(n, { s: '', tipo: 'ahorro' });
    if (k === 'aport') Object.assign(n, { a: '', dia: d.diaCobro || 1 });
    d[k].push(n); rerender();
    const rows = root.querySelectorAll(`.rows[data-k="${k}"] .row[data-id]`);
    rows[rows.length - 1]?.querySelector('input,select')?.focus();
    return true;
  }
  if (t.dataset.rm) {
    collect();
    for (const k of ['fijos', 'vars', 'cuentas', 'aport']) if (d[k]) d[k] = d[k].filter(x => x.id !== t.dataset.rm);
    if (d.aport) d.aport.forEach(a => { if (a.a === t.dataset.rm) a.a = ''; });
    rerender(); return true;
  }
  return false;
}
const nv = x => ({ ...x, v: pn(x.v) });

/* ---------- asistente de inicio ---------- */
const WSTEPS = 7;
function startWiz() {
  const c1 = uid(), c2 = uid();
  W = {
    step: 0,
    d: {
      nombre: '', bruto: '', pagas: 14, neto: '', extra: '', diaCobro: '',
      cuentas: [{ id: c1, n: 'Cuenta nómina', s: '', tipo: 'banco' }, { id: c2, n: 'Ahorro', s: '', tipo: 'ahorro' }],
      fijos: FIJOS0.map(n => ({ id: uid(), n, v: '', dia: '' })),
      vars: VARS0.map(n => ({ id: uid(), n, v: '' })),
      aport: [{ id: uid(), a: c2, v: '', dia: '' }]
    }
  };
  if (C) {
    const c = JSON.parse(JSON.stringify(migrar(C)));
    c.cuentas = c.cuentas.map(a => ({ ...a, s: Math.round(saldo(a) * 100) / 100 }));
    Object.assign(W.d, c);
  }
  wizRender();
}
function wizRender() {
  const d = W.d, s = W.step;
  const bars = Array.from({ length: WSTEPS }, (_, i) => `<i class="${i <= s ? 'on' : ''}"></i>`).join('');
  let h = '';
  if (s === 0) h = `
    <h2>¡Hola! Vamos a montar tu presupuesto</h2>
    <p class="sub">Son unos pasos cortos: tu sueldo, tus cuentas, lo que pagas cada mes, lo que sueles gastar y lo que quieres ahorrar. Todo se puede cambiar luego.</p>
    <label class="f">¿Cómo te llamas?<input id="wNom" value="${esc(d.nombre)}" autocomplete="given-name" placeholder="Tu nombre"></label>`;
  if (s === 1) {
    const e = netoEstimado(pn(d.bruto), d.pagas);
    h = `
    <h2>Tu sueldo</h2>
    <p class="sub">Con el sueldo bruto anual (el del contrato) calculo lo que te llega. Si ya sabes lo que cobras, ponlo abajo y manda eso.</p>
    <div class="grid">
      <label class="f">Sueldo bruto al año<input id="wBruto" class="n" inputmode="decimal" value="${esc(inp(pn(d.bruto)))}" placeholder="Ej. 22.000"></label>
      <div class="f"><span class="flbl">Número de pagas</span>
        <div class="seg" id="wPagas"><button type="button" data-p="12" class="${d.pagas == 12 ? 'on' : ''}">12</button><button type="button" data-p="14" class="${d.pagas == 14 ? 'on' : ''}">14</button></div></div>
    </div>
    <div class="est" id="wEst">${estHtml(e, d.pagas)}</div>
    <div class="grid" style="margin-top:12px">
      <label class="f">Lo que te llega cada mes (neto)<input id="wNeto" class="n" inputmode="decimal" value="${esc(inp(pn(d.neto)))}" placeholder="${e ? inp(Math.round(e.paga)) : 'Ej. 1.400'}"></label>
      ${d.pagas == 14 ? `<label class="f">Paga extra (junio y diciembre)<input id="wExtra" class="n" inputmode="decimal" value="${esc(inp(pn(d.extra)))}" placeholder="${e ? inp(Math.round(e.paga)) : 'Igual que la nómina'}"></label>` : ''}
      <label class="f">Día del mes en que cobras<input id="wDia" class="n" inputmode="numeric" maxlength="2" value="${esc(d.diaCobro || '')}" placeholder="Ej. 28"></label>
    </div>
    <p class="note">Si dejas el neto vacío, uso el cálculo (aproximado: Andalucía, contrato indefinido). Con el día de cobro, la nómina se apunta sola cada mes.</p>`;
  }
  if (s === 2) h = `
    <h2>Tus cuentas</h2>
    <p class="sub">Pon cada cuenta con el dinero que tiene hoy. La primera es donde cobras y desde donde pagas los recibos. Si tienes algo invertido (fondos, acciones…), añádelo también.</p>
    ${rowsHtml('cuentas', d.cuentas)}
    <p class="note">Si es de ahorro o de inversión, y su rentabilidad, lo ajustas luego en «Cuentas».</p>`;
  if (s === 3) h = `
    <h2>Lo que pagas cada mes sí o sí</h2>
    <p class="sub">Alquiler, recibos, seguros, cuotas… Si pones el día en que te lo cobran, se apunta solo. Si alguno no lo tienes, déjalo vacío o quítalo.</p>
    ${rowsHtml('fijos', d.fijos)}`;
  if (s === 4) h = `
    <h2>Lo que sueles gastar en el día a día</h2>
    <p class="sub">Cuánto quieres gastar al mes en cada cosa. Cuando apuntes un gasto, eliges en cuál va y ves cómo vas.</p>
    ${rowsHtml('vars', d.vars)}`;
  if (s === 5) {
    const libre = ingresoMedio(wizNums(d)) - suma(d.fijos) - suma(d.vars);
    const otras = d.cuentas.filter((a, i) => i > 0 && a.n.trim());
    h = `
    <h2>¿Cuánto quieres ahorrar al mes?</h2>
    <p class="sub">Con lo que has puesto, cada mes te sobran unos <b class="num ${libre < 0 ? 'neg' : ''}">${eur0(libre)}</b>. ${libre > 0 ? 'Lo normal es apartarlo nada más cobrar: pon a qué cuenta va y qué día, y se mueve solo.' : 'Revisa los gastos: ahora mismo no llega.'}</p>
    ${otras.length ? rowsHtml('aport', d.aport, otras) : '<p class="note">Para apartar dinero automáticamente necesitas otra cuenta. Vuelve atrás y añade una de ahorro, o sigue sin ella.</p>'}
    ${libre > 0 && otras.length ? `<div class="chips"><button class="btn sm" type="button" data-ah="${Math.floor(ingresoMedio(wizNums(d)) * 0.1)}">10 % del sueldo</button><button class="btn sm" type="button" data-ah="${Math.floor(libre)}">Todo lo que sobra</button></div>` : ''}`;
  }
  if (s === 6) {
    const c = wizNums(d), im = ingresoMedio(c), f = suma(c.fijos), v = suma(c.vars), a = ahorroPlan(c), l = im - f - v - a;
    const pat = c.cuentas.reduce((t, x) => t + pn(x.s), 0);
    h = `
    <h2>Listo${d.nombre ? ', ' + esc(d.nombre) : ''}</h2>
    <p class="sub">Así queda tu mes normal:</p>
    <div class="kv"><span>Te entra (media)</span><span class="num">${eur(im)}</span></div>
    <div class="kv"><span>Gastos fijos</span><span class="num">${menos(f)}</span></div>
    <div class="kv"><span>Día a día</span><span class="num">${menos(v)}</span></div>
    <div class="kv"><span>Ahorro</span><span class="num">${menos(a)}</span></div>
    <div class="kv t"><span>Margen libre</span><span class="num ${l < 0 ? 'neg' : 'pos'}">${eur(l)}</span></div>
    <div class="kv" style="margin-top:8px"><span>Tu patrimonio hoy</span><span class="num">${eur(pat)}</span></div>
    <p class="note">${l < 0 ? 'No llega: puedes empezar igualmente y ajustarlo en «Mi plan».' : 'Ese margen es tu colchón para imprevistos.'} Los movimientos automáticos empiezan mañana.</p>`;
  }
  $('#wiz').innerHTML = `<div class="card wizc"><div class="steps">${bars}</div>${h}
    <div class="wbtn">${s > 0 ? '<button class="btn" type="button" id="wBack">Atrás</button>' : (C?.listo ? '<button class="btn" type="button" id="wCancel">Cancelar</button>' : '')}
    <button class="btn pri" type="button" id="wNext">${s === WSTEPS - 1 ? 'Empezar' : 'Siguiente'}</button></div></div>`;
  const f = $('#wiz input'); if (f && s < 2 && matchMedia('(min-width:700px)').matches) f.focus();
}
function estHtml(e, pagas) {
  if (!e) return 'Pon el bruto y te digo cuánto te llegaría.';
  return `Te llegarían unos <b class="num">${eur0(Math.round(e.paga))}</b> en cada paga${pagas == 14 ? ' (14 al año)' : ''}.<br>
    <span style="color:var(--muted)">Seguridad Social ${eur0(Math.round(e.ss))} y IRPF ${eur0(Math.round(e.irpf))} al año (${e.tipo.toFixed(1).replace('.', ',')} %).</span>`;
}
function wizNums(d) {
  const e = netoEstimado(pn(d.bruto), d.pagas);
  const neto = pn(d.neto) || (e ? Math.round(e.paga) : 0);
  const dc = Math.round(pn(d.diaCobro));
  return {
    nombre: d.nombre.trim(), bruto: pn(d.bruto), pagas: d.pagas, neto, diaCobro: dc >= 1 && dc <= 31 ? dc : '',
    extra: d.pagas == 14 ? (pn(d.extra) || neto) : 0,
    cuentas: d.cuentas.map(a => ({ ...a, s: pn(a.s) })), fijos: d.fijos.map(nv), vars: d.vars.map(nv), aport: d.aport.map(nv)
  };
}
function wizCollect() {
  const d = W.d;
  if ($('#wNom')) d.nombre = $('#wNom').value;
  if ($('#wBruto')) d.bruto = $('#wBruto').value;
  if ($('#wNeto')) d.neto = $('#wNeto').value;
  if ($('#wExtra')) d.extra = $('#wExtra').value;
  if ($('#wDia')) d.diaCobro = $('#wDia').value;
  if ($('#wiz .rows')) readRows($('#wiz'), d);
}
document.addEventListener('click', e => {
  if (!W || $('#wiz').hidden) return;
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'wCancel') { W = null; route(); return; }
  if (t.id === 'wNext' || t.id === 'wBack') {
    wizCollect();
    if (t.id === 'wNext' && W.step === 1 && !pn(W.d.neto) && !pn(W.d.bruto)) { toast('Pon el bruto o lo que te llega al mes.'); return; }
    if (t.id === 'wNext' && W.step === 2 && !W.d.cuentas.some(a => a.n.trim())) { toast('Pon al menos la cuenta donde cobras.'); return; }
    if (t.id === 'wNext' && W.step === WSTEPS - 1) return wizFin();
    W.step += t.id === 'wNext' ? 1 : -1;
    if (W.step === 5) { // por defecto, el ahorro va a la 2.ª cuenta el día de cobro
      const otras = W.d.cuentas.filter((a, i) => i > 0 && a.n.trim());
      W.d.aport.forEach(a => { if (!otras.some(o => o.id === a.a)) a.a = otras[0]?.id || ''; if (!a.dia) a.dia = Math.round(pn(W.d.diaCobro)) || 1; });
    }
    wizRender(); window.scrollTo(0, 0); return;
  }
  if (t.dataset.p) { wizCollect(); W.d.pagas = +t.dataset.p; wizRender(); return; }
  if (t.dataset.ah) { const i = $('#wiz .rows[data-k=aport] [data-f=v]'); if (i) i.value = inp(+t.dataset.ah); return; }
  rowsClick(t, $('#wiz'), W.d, wizRender, wizCollect);
});
document.addEventListener('input', e => {
  if (e.target.id === 'wBruto') {
    const ev = netoEstimado(pn(e.target.value), W.d.pagas);
    $('#wEst').innerHTML = estHtml(ev, W.d.pagas);
    const ph = ev ? inp(Math.round(ev.paga)) : 'Ej. 1.400';
    $('#wNeto').placeholder = ph; if ($('#wExtra')) $('#wExtra').placeholder = ev ? ph : 'Igual que la nómina';
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && W && !$('#wiz').hidden && e.target.tagName === 'INPUT') { e.preventDefault(); $('#wNext').click(); }
});
function wizFin() {
  const c = wizNums(W.d), now = Date.now();
  c.cuentas = c.cuentas.filter(a => a.n.trim()).map((a, i) => {
    const prev = C?.cuentas?.find(x => x.id === a.id) || {};
    const o = { ...prev, id: a.id, n: a.n.trim(), tipo: a.tipo || prev.tipo || (i ? 'ahorro' : 'banco'), s: a.s, ts: now };
    if (o.tipo === 'inversion' && prev.ap == null) { o.ap = a.s; o.apTs = now; }
    return o;
  });
  c.cPrin = c.cuentas.some(a => a.id === C?.cPrin) ? C.cPrin : c.cuentas[0].id;
  c.fijos = c.fijos.filter(x => x.n.trim() && x.v > 0);
  c.vars = c.vars.filter(x => x.n.trim());
  c.aport = c.aport.filter(x => x.v > 0).map(x => ({ ...x, a: c.cuentas.some(a => a.id === x.a) ? x.a : '' }));
  c.listo = true; c.creado = C?.creado || now;
  c.autoDesde = C?.autoDesde && C.listo ? C.autoDesde : mananaISO();
  c.borr = C?.borr || [];
  C = c; W = null; api.saveCfg(C); route();
}

/* ---------- app principal ---------- */
function render() {
  if (!C) return;
  $('#hola').textContent = C.nombre ? `Hola, ${C.nombre}` : 'Mis cuentas';
  $('#mLbl').textContent = mesLbl(UI.mes);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === UI.tab));
  document.querySelectorAll('main section').forEach(s => s.classList.toggle('on', s.id === 't-' + UI.tab));
  $('.mnav').style.visibility = UI.tab === 'mes' || UI.tab === 'gastos' ? 'visible' : 'hidden';
  renderMes(); renderGastos(); renderCuentas(); if (!UI.edit) renderPlan(); renderAjustes(); syncLbl();
}

function calcMes(m) {
  const L = movsMes(m);
  const gastos = L.filter(x => x.tipo === 'g'), ingr = L.filter(x => x.tipo === 'i');
  const entra = ingresoMes(m) + suma(ingr);
  const fijos = suma(C.fijos), ahorro = ahorroPlan(C), gastado = suma(gastos);
  return { L, gastos, ingr, entra, fijos, ahorro, gastado, queda: entra - fijos - ahorro - gastado };
}

function renderMes() {
  const m = UI.mes, k = calcMes(m), hoy = hoyISO(), act = mesDe(hoy) === m, fut = m > mesDe(hoy);
  const dias = diasMes(m), quedanDias = act ? dias - +hoy.slice(8) + 1 : (fut ? dias : 0);
  const porCat = {}; k.gastos.forEach(x => { const c = C.vars.some(v => v.id === x.c) ? x.c : '_o'; porCat[c] = (porCat[c] || 0) + (+x.v || 0); });
  const cats = C.vars.map(v => ({ id: v.id, n: v.n, p: +v.v || 0, g: porCat[v.id] || 0 }));
  if (porCat._o) cats.push({ id: '_o', n: 'Sin categoría', p: 0, g: porCat._o });

  const hint = k.queda < 0
    ? (act || !fut ? 'Has gastado más de lo que entra este mes, contando el ahorro.' : 'Con el ahorro previsto, este mes no llega.')
    : act ? `Quedan ${quedanDias} ${quedanDias === 1 ? 'día' : 'días'}: unos <b class="num">${eur0(Math.floor(k.queda / quedanDias))}</b> al día.`
      : fut ? 'Previsión antes de gastar nada.' : 'Lo que te sobró ese mes, después de ahorrar.';
  const lbl = act || fut ? 'Te queda para gastar' : (k.queda < 0 ? 'Te faltó' : 'Te sobró');

  $('#t-mes').innerHTML = `
    <div class="card hero ${k.queda < 0 ? 'ko' : ''}">
      <div class="lbl">${lbl}</div>
      <div class="big num ${k.queda < 0 ? 'neg' : ''}">${eur(act || fut ? k.queda : Math.abs(k.queda))}</div>
      <p class="hint">${hint}</p>
    </div>
    <div class="card">
      <h2>Cómo vas en el día a día</h2>
      ${cats.length ? cats.map(c => {
        const pc = c.p ? c.g / c.p * 100 : (c.g ? 100 : 0), cl = pc > 100 ? 'o' : pc > 85 ? 'w' : '';
        const r = c.p ? (c.g > c.p ? `Te has pasado ${eur0(c.g - c.p)}` : `Quedan ${eur0(c.p - c.g)}`) : '';
        return `<div class="cat"><div class="l"><b>${esc(c.n)}</b><span class="num">${eur0(c.g)}${c.p ? ` <span style="color:var(--muted)">/ ${eur0(c.p)}</span>` : ''}</span></div>
          <div class="bar"><i class="${cl}" style="width:${Math.min(100, pc).toFixed(1)}%"></i></div>${r ? `<div class="r ${c.g > c.p ? 'neg' : ''}">${r}</div>` : ''}</div>`;
      }).join('') : '<p class="empty">No tienes categorías. Añádelas en «Mi plan».</p>'}
    </div>
    <div class="card">
      <h2>Las cuentas de ${MESES[+m.slice(5) - 1]}</h2>
      <div class="kv"><span>Nómina${C.pagas == 14 && /-(06|12)$/.test(m) ? ' + paga extra' : ''}</span><span class="num">${eur(ingresoMes(m))}</span></div>
      ${k.ingr.length ? `<div class="kv"><span>Otros ingresos</span><span class="num">+${eur(suma(k.ingr))}</span></div>` : ''}
      <div class="kv"><span>Gastos fijos</span><span class="num">${menos(k.fijos)}</span></div>
      <div class="kv"><span>Ahorro</span><span class="num">${menos(k.ahorro)}</span></div>
      <div class="kv"><span>Gastado en el día a día</span><span class="num">${menos(k.gastado)}</span></div>
      <div class="kv t"><span>Queda</span><span class="num ${k.queda < 0 ? 'neg' : 'pos'}">${eur(k.queda)}</span></div>
    </div>`;
}

const optCuentas = (sel, filtro) => C.cuentas.filter(filtro || (() => true)).map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.n)}</option>`).join('');
function renderGastos() {
  const sec = $('#t-gastos');
  if (!sec.querySelector('.addf')) {
    sec.innerHTML = `
    <div class="card">
      <h2>Apuntar</h2>
      <form class="addf" id="addF" novalidate>
        <div class="tipo seg" id="tipoSeg"><button type="button" data-tipo="g" class="on">Gasto</button><button type="button" data-tipo="i">Ingreso</button><button type="button" data-tipo="t">Traspaso</button><button type="button" data-tipo="r">Interés</button></div>
        <label class="f">Importe<input id="gV" class="n" inputmode="decimal" placeholder="0,00" autocomplete="off"></label>
        <label class="f">Concepto<input id="gN" placeholder="Ej. Mercadona" autocomplete="off"></label>
        <label class="f full" id="gCw">Categoría<select id="gC"></select></label>
        <label class="f full" id="gCuw">Cuenta<select id="gCu"></select></label>
        <label class="f full" id="gDew">De<select id="gDe"></select></label>
        <label class="f full" id="gAw">A<select id="gA"></select></label>
        <label class="f full">Fecha<input id="gF" type="date"></label>
        <button class="btn pri go full" type="submit">Apuntar</button>
      </form>
    </div>
    <div class="card"><h2 id="lstT"></h2><div id="lst"></div></div>`;
  }
  const keep = (id, html, def) => { const s = $(id), p = s.value; s.innerHTML = html; s.value = [...s.options].some(o => o.value === p) ? p : def; };
  keep('#gC', C.vars.map(v => `<option value="${v.id}">${esc(v.n)}</option>`).join('') + '<option value="_o">Otros</option>', C.vars[0]?.id || '_o');
  keep('#gCu', optCuentas(), C.cPrin);
  keep('#gDe', optCuentas(), C.cPrin);
  keep('#gA', optCuentas(), C.cuentas.find(a => a.id !== C.cPrin)?.id || C.cPrin);
  const f = $('#gF'), hoy = hoyISO();
  if (!f.value || mesDe(f.value) !== UI.mes) f.value = mesDe(hoy) === UI.mes ? hoy : UI.mes + '-01';
  const T = UI.tipo, varias = C.cuentas.length > 1;
  $('#gCw').hidden = T !== 'g';
  $('#gCuw').hidden = T === 't' || (!varias && T !== 'r');
  $('#gDew').hidden = $('#gAw').hidden = T !== 't';
  $('#tipoSeg').querySelector('[data-tipo=t]').hidden = !varias;
  document.querySelectorAll('#tipoSeg button').forEach(b => b.classList.toggle('on', b.dataset.tipo === T));
  $('#gN').placeholder = { g: 'Ej. Mercadona', i: 'Ej. Bizum, devolución', t: 'Ej. Para el viaje', r: 'Ej. Intereses de noviembre' }[T];

  const L = movsMes(UI.mes);
  $('#lstT').textContent = `Movimientos de ${MESES[+UI.mes.slice(5) - 1]}`;
  if (!L.length) { $('#lst').innerHTML = '<p class="empty">Todavía no hay nada apuntado este mes.</p>'; return; }
  let h = '', dia = '';
  for (const x of L) {
    if (x.f !== dia) { dia = x.f; const d = new Date(x.f + 'T12:00'); h += `<div class="day">${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</div>`; }
    const cu = varias ? ' · ' + esc(cuNom(x.cu || C.cPrin)) : '';
    let nom = x.n, sub, signo = '−', cls = '';
    if (x.tipo === 'g') { nom = nom || catNom(x.c); sub = esc(catNom(x.c)) + cu; }
    if (x.tipo === 'i') { nom = nom || 'Ingreso'; sub = 'Ingreso' + cu; signo = '+'; cls = 'pos'; }
    if (x.tipo === 'r') { nom = nom || 'Intereses'; sub = 'Rendimiento' + cu; signo = '+'; cls = 'pos'; }
    if (x.tipo === 'n') { sub = 'Automático' + cu; signo = '+'; cls = 'pos'; }
    if (x.tipo === 'f') { sub = 'Fijo automático' + cu; }
    if (x.tipo === 't') { nom = nom || 'Traspaso'; sub = `${x.auto ? 'Automático · ' : ''}${esc(cuNom(x.de))} → ${esc(cuNom(x.a))}`; signo = ''; cls = 'mut'; }
    h += `<div class="mov"><div class="c"><b>${esc(nom)}</b><small>${sub}</small></div>
      <span class="v num ${cls}">${signo}${eur(x.v)}</span>
      <button class="x" data-delm="${x.id}" aria-label="Borrar">×</button></div>`;
  }
  $('#lst').innerHTML = h;
}

function renderCuentas() {
  const sec = $('#t-cuentas'), y = hoyISO().slice(0, 4);
  if (UI.acc) {
    const nuevo = UI.acc === 'new', a = nuevo ? { n: '', tipo: 'ahorro', s: 0 } : cuenta(UI.acc);
    if (!a) { UI.acc = null; return renderCuentas(); }
    const sal = nuevo ? '' : inp(saldo(a)), ap = a.tipo === 'inversion' && !nuevo ? inp(aportado(a)) : '';
    sec.innerHTML = `
    <div class="card"><h2>${nuevo ? 'Nueva cuenta' : 'Editar cuenta'}</h2>
      <div class="grid">
        <label class="f">Nombre<input id="aN" value="${esc(a.n)}" placeholder="Ej. Cuenta naranja"></label>
        <label class="f">Tipo<select id="aT">${Object.entries(TIPOS_CU).map(([k, v]) => `<option value="${k}" ${k === a.tipo ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="f"><span id="aSl">${a.tipo === 'inversion' ? 'Valor hoy' : 'Saldo hoy'}</span><input id="aS" class="n" inputmode="decimal" value="${esc(sal)}" placeholder="0"></label>
        <label class="f" id="aApw" ${a.tipo === 'inversion' ? '' : 'hidden'}>Dinero que has metido<input id="aAp" class="n" inputmode="decimal" value="${esc(ap)}" placeholder="0"></label>
        <label class="f" id="aTw" ${a.tipo === 'inversion' ? 'hidden' : ''}>Interés anual (TAE %)<input id="aTae" class="n" inputmode="decimal" value="${esc(inp(a.tae))}" placeholder="Opcional"></label>
        <label class="f">Objetivo (€)<input id="aM" class="n" inputmode="decimal" value="${esc(inp(a.meta))}" placeholder="Opcional"></label>
      </div>
      <p class="note">Pon el saldo que te dice el banco hoy: a partir de ahí se suman y restan solos los movimientos.${a.tipo === 'inversion' ? ' En inversiones, actualiza el valor de vez en cuando y verás cuánto ganas.' : ''}</p>
      <div class="wbtn">${!nuevo && a.id !== C.cPrin ? '<button class="btn del" type="button" id="aDel">Borrar</button>' : ''}<button class="btn" type="button" id="aCancel">Cancelar</button><button class="btn pri" type="button" id="aSave">Guardar</button></div>
    </div>`;
    return;
  }
  const accs = C.cuentas.map(a => ({ a, s: saldo(a) }));
  const total = accs.reduce((t, x) => t + x.s, 0);
  const inv = accs.filter(x => x.a.tipo === 'inversion').reduce((t, x) => t + x.s, 0);
  const prox = proximos(31);
  sec.innerHTML = `
    <div class="card hero ${total < 0 ? 'ko' : ''}">
      <div class="lbl">Tu patrimonio</div>
      <div class="big num ${total < 0 ? 'neg' : ''}">${eur(total)}</div>
      <p class="hint">${inv ? `En cuentas ${eur0(total - inv)} · Invertido ${eur0(inv)}` : 'Todo lo que tienes en tus cuentas'}</p>
    </div>
    <div class="card"><h2>Tus cuentas</h2>
      ${accs.map(({ a, s }) => {
        let info = TIPOS_CU[a.tipo] || '';
        if (a.id === C.cPrin) info += ' · cobras y pagas aquí';
        let extra = '';
        if (a.tipo === 'inversion') {
          const ap = aportado(a), g = s - ap;
          if (ap > 0) extra = `<div class="rent"><span>Has metido ${eur0(ap)}</span><span class="num ${g < 0 ? 'neg' : 'pos'}">${g >= 0 ? '+' : ''}${eur(g)} (${pct(g / ap * 100)})</span></div>`;
        } else if (+a.tae) {
          extra = `<div class="rent"><span>TAE ${inp(a.tae)} %</span><span class="num pos">≈ ${eur0(s * a.tae / 100)} al año</span></div>`;
        }
        const r = rendAnio(a, y);
        if (r) extra += `<div class="rent"><span>Intereses cobrados en ${y}</span><span class="num pos">+${eur(r)}</span></div>`;
        if (+a.meta) { const p = Math.max(0, Math.min(100, s / a.meta * 100)); extra += `<div class="rent"><span>Objetivo ${eur0(a.meta)}</span><span class="num">${p.toFixed(0)} %</span></div><div class="bar"><i style="width:${p}%"></i></div>`; }
        return `<button class="acc" type="button" data-acc="${a.id}"><div class="ah"><div class="c"><b>${esc(a.n)}</b><small>${info}</small></div><span class="num v ${s < 0 ? 'neg' : ''}">${eur(s)}</span><span class="chev">›</span></div>${extra}</button>`;
      }).join('')}
      <button class="lnk addrow" type="button" id="accNew">+ Añadir cuenta</button>
    </div>
    <div class="card"><h2>Próximos automáticos</h2>
      ${prox.length ? prox.map(p => `<div class="kv"><span>${fechaCorta(p.f)} · ${esc(p.n)}${p.tipo === 't' ? ' → ' + esc(cuNom(p.a)) : ''}</span><span class="num ${p.tipo === 'n' ? 'pos' : ''}">${p.tipo === 'n' ? '+' : p.tipo === 't' ? '' : '−'}${eur(p.val)}</span></div>`).join('')
        : '<p class="empty">No hay nada programado. En «Mi plan», pon el día de cobro y el día de cada recibo y aportación.</p>'}
      ${prox.length ? '<p class="note">Se apuntan solos el día que toca. Si alguno no se cobra, bórralo en «Gastos». Se cambian en «Mi plan».</p>' : ''}
    </div>`;
}

function renderPlan() {
  const sec = $('#t-plan');
  if (UI.edit) {
    const d = UI.edit, e = netoEstimado(pn(d.bruto), d.pagas);
    const otras = C.cuentas.filter(a => a.id !== d.cPrin);
    sec.innerHTML = `
    <div class="card"><h2>Sueldo</h2>
      <div class="grid">
        <label class="f">Nombre<input id="pNom" value="${esc(d.nombre)}"></label>
        <label class="f">Bruto al año<input id="pBruto" class="n" inputmode="decimal" value="${esc(inp(pn(d.bruto)))}"></label>
        <div class="f"><span class="flbl">Pagas</span>
          <div class="seg" id="pPagas"><button type="button" data-pp="12" class="${d.pagas == 12 ? 'on' : ''}">12</button><button type="button" data-pp="14" class="${d.pagas == 14 ? 'on' : ''}">14</button></div></div>
        <label class="f">Neto al mes<input id="pNeto" class="n" inputmode="decimal" value="${esc(inp(pn(d.neto)))}"></label>
        ${d.pagas == 14 ? `<label class="f">Paga extra (jun. y dic.)<input id="pExtra" class="n" inputmode="decimal" value="${esc(inp(pn(d.extra)))}"></label>` : ''}
        <label class="f">Día de cobro<input id="pDia" class="n" inputmode="numeric" maxlength="2" value="${esc(d.diaCobro || '')}" placeholder="–"></label>
        <label class="f">Cobras y pagas en<select id="pPrin">${optCuentas(d.cPrin)}</select></label>
      </div>
      ${e ? `<p class="note">Con ese bruto calculo unos ${eur0(Math.round(e.paga))} por paga. <button class="lnk" type="button" id="pUsar">Usar este cálculo</button></p>` : ''}
    </div>
    <div class="card"><h2>Gastos fijos</h2>${rowsHtml('fijos', d.fijos)}<p class="note">Con día, se apuntan solos cada mes. Sin día, solo cuentan en el presupuesto.</p></div>
    <div class="card"><h2>Día a día</h2>${rowsHtml('vars', d.vars)}</div>
    <div class="card"><h2>Ahorro</h2>${otras.length ? rowsHtml('aport', d.aport, otras) : '<p class="note" style="margin-top:0">Añade una cuenta de ahorro en «Cuentas» para apartar dinero cada mes.</p>'}
      <div class="tot"><span>Margen libre</span><span class="num" id="pLibre"></span></div></div>
    <div class="wbtn" style="margin-bottom:12px"><button class="btn" type="button" id="pCancel">Cancelar</button><button class="btn pri" type="button" id="pSave">Guardar</button></div>`;
    planLibre();
    return;
  }
  const im = ingresoMedio(C), f = suma(C.fijos), v = suma(C.vars), a = ahorroPlan(C), l = im - f - v - a;
  const lista = (L, dia) => L.length ? L.map(x => `<div class="kv"><span>${esc(x.n)}${dia && x.dia ? ` <small class="dia">día ${x.dia}</small>` : ''}</span><span class="num">${eur(x.v)}</span></div>`).join('') : '<p class="empty">Nada todavía.</p>';
  sec.innerHTML = `
    <div class="card"><h2>Tu mes normal</h2>
      <div class="kv"><span>Te entra (media)</span><span class="num">${eur(im)}</span></div>
      <div class="kv"><span>Gastos fijos</span><span class="num">${menos(f)}</span></div>
      <div class="kv"><span>Día a día</span><span class="num">${menos(v)}</span></div>
      <div class="kv"><span>Ahorro</span><span class="num">${menos(a)}</span></div>
      <div class="kv t"><span>Margen libre</span><span class="num ${l < 0 ? 'neg' : 'pos'}">${eur(l)}</span></div>
      <p class="note">Nómina de ${eur(C.neto)}${C.pagas == 14 ? ` y dos pagas extra de ${eur(C.extra)}` : ''}${C.diaCobro ? `, el día ${C.diaCobro} en ${esc(cuNom(C.cPrin))}` : ''}${C.bruto ? ` · bruto ${eur0(C.bruto)} al año` : ''}.</p>
    </div>
    <div class="card"><h2>Gastos fijos</h2>${lista(C.fijos, true)}</div>
    <div class="card"><h2>Día a día</h2>${lista(C.vars)}</div>
    <div class="card"><h2>Ahorro</h2>${lista(C.aport.map(x => ({ ...x, n: x.a ? cuNom(x.a) : 'Sin cuenta' })), true)}</div>
    <button class="btn pri wide" type="button" id="pEdit" style="margin-bottom:12px">Cambiar el plan</button>`;
}
function planCollect() {
  const d = UI.edit; if (!d) return;
  d.nombre = $('#pNom').value; d.bruto = $('#pBruto').value; d.neto = $('#pNeto').value;
  if ($('#pExtra')) d.extra = $('#pExtra').value;
  d.diaCobro = $('#pDia').value; d.cPrin = $('#pPrin').value;
  readRows($('#t-plan'), d);
}
function planLibre() {
  const d = UI.edit; planCollect();
  const c = { neto: pn(d.neto), extra: pn(d.extra) || pn(d.neto), pagas: d.pagas };
  const l = ingresoMedio(c) - suma(d.fijos) - suma(d.vars) - suma(d.aport);
  const el = $('#pLibre'); el.textContent = eur(l); el.className = 'num ' + (l < 0 ? 'neg' : 'pos');
}

function renderAjustes() {
  $('#t-ajustes').innerHTML = `
    <div class="card"><h2>Cuenta</h2>
      ${api.local ? `<p class="note" style="margin-top:0">Modo prueba: los datos se guardan solo en este dispositivo. Para tenerlos en el móvil y el ordenador hay que conectar Firebase (archivo <code>config.js</code>).</p>`
      : `<div class="kv"><span>Email</span><span>${esc(user?.email)}</span></div>
         <div class="kv"><span>Estado</span><span id="sync2"></span></div>
         <button class="btn" type="button" id="logout" style="margin-top:12px">Cerrar sesión</button>`}
    </div>
    <div class="card"><h2>Instalar como app</h2>
      <p class="note" style="margin-top:0"><b>iPhone:</b> ábrela en Safari → botón Compartir → «Añadir a pantalla de inicio».<br>
      <b>Android:</b> en Chrome → menú ⋮ → «Instalar aplicación».<br>
      <b>Ordenador:</b> en Chrome o Edge, el icono de instalar de la barra de direcciones.</p>
    </div>
    <div class="card"><h2>Copia de seguridad</h2>
      <p class="note" style="margin-top:0">Descarga un archivo con todo. Sirve para guardarlo aparte o para recuperarlo.</p>
      <div class="wbtn"><button class="btn" type="button" id="exp">Descargar copia</button><button class="btn" type="button" id="impB">Recuperar copia</button></div>
      <input type="file" id="impF" accept="application/json,.json" hidden>
    </div>
    <div class="card"><h2>Empezar de nuevo</h2>
      <div class="wbtn"><button class="btn" type="button" id="reWiz">Repetir el asistente</button><button class="btn del" type="button" id="wipe">Borrar todo</button></div>
      <p class="note">«Repetir el asistente» mantiene tus movimientos. «Borrar todo» no se puede deshacer.</p>
    </div>`;
  syncLbl();
}

/* ---------- eventos de la app ---------- */
$('nav').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if ((UI.edit || UI.acc) && !confirm('Tienes cambios sin guardar. ¿Salir sin guardar?')) return;
  UI.edit = null; UI.acc = null;
  UI.tab = b.dataset.t; render(); window.scrollTo(0, 0);
});
$('#mPrev').onclick = () => { UI.mes = mesAdd(UI.mes, -1); render(); };
$('#mNext').onclick = () => { UI.mes = mesAdd(UI.mes, 1); render(); };

document.addEventListener('click', e => {
  if ($('#app').hidden) return;
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'fab') { UI.tab = 'gastos'; UI.tipo = 'g'; UI.edit = UI.acc = null; render(); window.scrollTo(0, 0); setTimeout(() => $('#gV').focus(), 50); return; }
  if (t.dataset.tipo) { UI.tipo = t.dataset.tipo; renderGastos(); return; }
  if (t.dataset.delm) {
    const x = MV[t.dataset.delm]; if (!x) return;
    if (!confirm(`¿Borrar «${x.n || 'movimiento'}» de ${eur(x.v)}?${x.auto ? ' No se volverá a apuntar este mes.' : ''}`)) return;
    delete MV[x.id]; api.delMov(x.id);
    if (x.auto) { C.borr = [...C.borr, x.id].slice(-300); api.saveCfg(C); }
    render(); return;
  }
  // cuentas
  if (t.dataset.acc) { UI.acc = t.dataset.acc; renderCuentas(); window.scrollTo(0, 0); return; }
  if (t.id === 'accNew') { UI.acc = 'new'; renderCuentas(); window.scrollTo(0, 0); $('#aN').focus(); return; }
  if (t.id === 'aCancel') { UI.acc = null; renderCuentas(); return; }
  if (t.id === 'aDel') {
    const a = cuenta(UI.acc);
    if (!confirm(`¿Borrar «${a.n}»? Sus movimientos se quedan, pero ya no contará en el patrimonio.`)) return;
    C.cuentas = C.cuentas.filter(x => x.id !== a.id);
    C.aport.forEach(x => { if (x.a === a.id) x.a = ''; });
    UI.acc = null; api.saveCfg(C); render(); return;
  }
  if (t.id === 'aSave') {
    const n = $('#aN').value.trim(); if (!n) { toast('Ponle un nombre.'); $('#aN').focus(); return; }
    const nuevo = UI.acc === 'new', now = Date.now();
    const a = nuevo ? { id: uid() } : cuenta(UI.acc);
    const tipo = $('#aT').value, s = pn($('#aS').value);
    const cambiaSaldo = nuevo || Math.abs(s - saldo(a)) > 0.004;
    Object.assign(a, { n, tipo, tae: tipo === 'inversion' ? 0 : pn($('#aTae').value), meta: pn($('#aM').value) });
    if (cambiaSaldo) { a.s = s; a.ts = now; }
    if (tipo === 'inversion') {
      const ap = pn($('#aAp').value);
      if (nuevo || a.ap == null || Math.abs(ap - aportado(a)) > 0.004) { a.ap = ap || (nuevo ? s : 0); a.apTs = now; }
    }
    if (nuevo) C.cuentas.push(a);
    UI.acc = null; api.saveCfg(C); render(); toast('Cuenta guardada'); return;
  }
  // plan
  if (t.id === 'pEdit') { UI.edit = JSON.parse(JSON.stringify(C)); renderPlan(); return; }
  if (t.id === 'pCancel') { UI.edit = null; render(); return; }
  if (t.dataset.pp) { planCollect(); UI.edit.pagas = +t.dataset.pp; if (UI.edit.pagas == 14 && !pn(UI.edit.extra)) UI.edit.extra = UI.edit.neto; renderPlan(); return; }
  if (t.id === 'pUsar') { planCollect(); const ev = netoEstimado(pn(UI.edit.bruto), UI.edit.pagas); UI.edit.neto = UI.edit.extra = Math.round(ev.paga); renderPlan(); return; }
  if (t.id === 'pSave') {
    planCollect(); const d = UI.edit, dc = Math.round(pn(d.diaCobro));
    C = { ...C, nombre: d.nombre.trim(), bruto: pn(d.bruto), pagas: d.pagas, neto: pn(d.neto), extra: d.pagas == 14 ? (pn(d.extra) || pn(d.neto)) : 0,
      diaCobro: dc >= 1 && dc <= 31 ? dc : '', cPrin: d.cPrin,
      fijos: d.fijos.map(nv).filter(x => x.n.trim() && x.v > 0), vars: d.vars.map(nv).filter(x => x.n.trim()),
      aport: d.aport.map(nv).filter(x => x.v > 0) };
    UI.edit = null; api.saveCfg(C); runAutos(); render(); toast('Plan guardado'); return;
  }
  if (UI.edit && UI.tab === 'plan' && rowsClick(t, $('#t-plan'), UI.edit, () => renderPlan(), planCollect)) return;
  // ajustes
  if (t.id === 'logout') { api.signOut(); return; }
  if (t.id === 'exp') {
    const blob = new Blob([JSON.stringify({ app: 'mis-cuentas', v: 2, fecha: new Date().toISOString(), plan: C, movimientos: Object.values(MV) }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mis-cuentas-${hoyISO()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return;
  }
  if (t.id === 'impB') { $('#impF').click(); return; }
  if (t.id === 'reWiz') { if (!confirm('Vas a repasar todo desde el principio. Tus movimientos se quedan. ¿Seguir?')) return; W = null; startWiz(); show('wiz'); return; }
  if (t.id === 'wipe') {
    if (!confirm('Se borran el plan, las cuentas y todos los movimientos, en todos tus dispositivos. ¿Seguro?')) return;
    for (const id of Object.keys(MV)) api.delMov(id);
    MV = {}; C = null; api.saveCfg(null); W = null; route(); return;
  }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'aT') {
    const inv = e.target.value === 'inversion';
    $('#aApw').hidden = !inv; $('#aTw').hidden = inv; $('#aSl').textContent = inv ? 'Valor hoy' : 'Saldo hoy';
    if (inv && !$('#aAp').value) $('#aAp').value = $('#aS').value;
    return;
  }
  if (e.target.id === 'pPrin' && UI.edit) { planCollect(); renderPlan(); return; }
  if (e.target.id !== 'impF') return;
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'mis-cuentas' || !d.plan) throw 0;
    if (!confirm(`Copia del ${new Date(d.fecha).toLocaleString('es-ES')}. Se sustituye el plan y se añaden los movimientos que falten. ¿Seguir?`)) return;
    C = migrar(d.plan); api.saveCfg(C);
    for (const m of d.movimientos) if (!MV[m.id]) { MV[m.id] = m; api.putMov(m); }
    render(); toast('Copia recuperada');
  } catch { toast('Ese archivo no es una copia de esta app.'); }
});
document.addEventListener('input', e => { if (UI.edit && e.target.closest('#t-plan')) planLibre(); });
document.addEventListener('submit', e => {
  if (e.target.id !== 'addF') return;
  e.preventDefault();
  const v = pn($('#gV').value);
  if (!(v > 0)) { $('#gV').focus(); toast('Pon el importe.'); return; }
  const T = UI.tipo, f = $('#gF').value || hoyISO();
  const m = { id: uid(), f, n: $('#gN').value.trim(), v: Math.round(v * 100) / 100, tipo: T, t: Date.now() };
  if (T === 'g') m.c = $('#gC').value;
  if (T === 't') { m.de = $('#gDe').value; m.a = $('#gA').value; if (m.de === m.a) { toast('Elige dos cuentas distintas.'); return; } }
  else m.cu = $('#gCu').value || C.cPrin;
  MV[m.id] = m; api.putMov(m);
  $('#gV').value = ''; $('#gN').value = '';
  if (mesDe(f) !== UI.mes) UI.mes = mesDe(f);
  render();
  toast(`${{ g: 'Gasto', i: 'Ingreso', t: 'Traspaso', r: 'Interés' }[T]} de ${eur(v)} apuntado`);
  if (matchMedia('(min-width:700px)').matches) $('#gV').focus(); else $('#gV').blur();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && C?.listo && !$('#app').hidden && runAutos()) render(); });

/* ---------- avisos ---------- */
let toastT;
function toast(t) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div'); el.id = 'toast';
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));background:var(--text);color:var(--bg);padding:10px 16px;border-radius:10px;font-size:14px;z-index:20;max-width:calc(100% - 32px);text-align:center;transition:opacity .2s';
    document.body.appendChild(el);
  }
  el.textContent = t; el.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => el.style.opacity = 0, 2400);
}

/* ---------- sincronización ---------- */
let SY = { pend: false, off: false };
function syncLbl() {
  const txt = api?.local ? 'Modo prueba'
    : SY.off ? 'Sin conexión · se subirá al volver' : SY.pend ? 'Guardando…' : 'Sincronizado';
  const cls = api?.local ? '' : SY.off ? 'off' : SY.pend ? 'pend' : 'ok';
  for (const id of ['#sync', '#sync2']) { const el = $(id); if (el) { el.textContent = txt; el.className = 'sync ' + cls; } }
}
addEventListener('online', () => { SY.off = false; syncLbl(); });
addEventListener('offline', () => { SY.off = true; syncLbl(); });
SY.off = !navigator.onLine;

function localApi() {
  const K = 'mis-cuentas-local';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || { c: null, m: {} }; } catch { return { c: null, m: {} }; } };
  const save = d => localStorage.setItem(K, JSON.stringify(d));
  const d = load(); C = d.c; MV = d.m || {}; ready = true;
  addEventListener('storage', e => { if (e.key === K && !UI.edit && !UI.acc) { const n = load(); C = n.c; MV = n.m || {}; route(); } });
  return {
    local: true,
    saveCfg(c) { const n = load(); n.c = c; save(n); },
    putMov(m) { const n = load(); n.m[m.id] = m; save(n); },
    delMov(id) { const n = load(); delete n.m[id]; save(n); },
    signOut() {}
  };
}

async function firebaseApi() {
  const B = 'https://www.gstatic.com/firebasejs/13.4.0/';
  const [{ initializeApp }, A, F] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]);
  const app = initializeApp(FIREBASE);
  const auth = A.getAuth(app); auth.languageCode = 'es';
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { db = F.getFirestore(app); }
  let unsub = [], ref = null, col = null;
  const fail = err => { console.error(err); toast('No se ha podido guardar: ' + (err.code || err.message)); };

  A.onAuthStateChanged(auth, u => {
    unsub.forEach(f => f()); unsub = [];
    user = u; C = null; MV = {}; W = null; ready = false;
    if (!u) { show('auth'); return; }
    show('boot');
    ref = F.doc(db, 'users', u.uid); col = F.collection(db, 'users', u.uid, 'movs');
    let gotC = false, gotM = false;
    const waitT = setTimeout(() => { if (!gotC) $('#boot').textContent = 'Conectando… La primera vez en un dispositivo hace falta internet.'; }, 5000);
    const upd = () => { ready = gotC && gotM; if (ready) { clearTimeout(waitT); if (!UI.edit && !UI.acc) route(); else syncLbl(); } };
    unsub.push(F.onSnapshot(ref, { includeMetadataChanges: true }, s => {
      if (s.exists()) { if (!UI.edit && !UI.acc) C = s.data().c || null; gotC = true; }
      else if (!s.metadata.fromCache) { C = null; gotC = true; }
      SY.pend = s.metadata.hasPendingWrites; upd();
    }, fail));
    unsub.push(F.onSnapshot(col, { includeMetadataChanges: true }, qs => {
      MV = {}; qs.forEach(d => { MV[d.id] = d.data(); }); gotM = true;
      SY.pend = SY.pend || qs.metadata.hasPendingWrites; upd();
    }, fail));
  });

  // formulario de acceso
  let crear = false;
  const msg = (t, cls = 'bad') => { const m = $('#aMsg'); m.hidden = !t; m.textContent = t || ''; m.className = 'msg ' + cls; };
  const ERR = {
    'auth/invalid-credential': 'Email o contraseña incorrectos.', 'auth/wrong-password': 'Contraseña incorrecta.', 'auth/user-not-found': 'No hay ninguna cuenta con ese email.',
    'auth/email-already-in-use': 'Ya hay una cuenta con ese email. Pulsa «Entrar».', 'auth/weak-password': 'La contraseña necesita al menos 6 caracteres.',
    'auth/invalid-email': 'Ese email no es válido.', 'auth/too-many-requests': 'Demasiados intentos. Espera un poco.', 'auth/network-request-failed': 'Sin conexión a internet.',
    'auth/operation-not-allowed': 'El acceso por email no está activado en Firebase.', 'auth/admin-restricted-operation': 'No se pueden crear cuentas nuevas.'
  };
  $('#aMode').onclick = () => {
    crear = !crear; msg('');
    $('#aGo').textContent = crear ? 'Crear cuenta' : 'Entrar';
    $('#aMode').textContent = crear ? 'Ya tengo cuenta' : '¿Primera vez? Crear cuenta';
    $('#aPass').autocomplete = crear ? 'new-password' : 'current-password';
  };
  $('#aForgot').onclick = async () => {
    const em = $('#aEmail').value.trim(); if (!em) { msg('Escribe tu email arriba y vuelve a pulsar.'); return; }
    try { await A.sendPasswordResetEmail(auth, em); msg('Te he enviado un email para cambiar la contraseña.', 'good'); }
    catch (e) { msg(ERR[e.code] || e.message); }
  };
  $('#authF').onsubmit = async e => {
    e.preventDefault(); msg('');
    const em = $('#aEmail').value.trim(), pw = $('#aPass').value;
    if (!em || !pw) { msg('Rellena el email y la contraseña.'); return; }
    $('#aGo').disabled = true;
    try { crear ? await A.createUserWithEmailAndPassword(auth, em, pw) : await A.signInWithEmailAndPassword(auth, em, pw); }
    catch (e2) { msg(ERR[e2.code] || e2.message); }
    finally { $('#aGo').disabled = false; }
  };

  return {
    local: false,
    saveCfg(c) { (c ? F.setDoc(ref, { c: JSON.parse(JSON.stringify(c)), t: F.serverTimestamp() }) : F.deleteDoc(ref)).catch(fail); },
    putMov(m) { F.setDoc(F.doc(col, m.id), m).catch(fail); },
    delMov(id) { F.deleteDoc(F.doc(col, id)).catch(fail); },
    signOut() { if (confirm('¿Cerrar sesión en este dispositivo?')) A.signOut(auth); }
  };
}

/* ---------- arranque ---------- */
const fab = document.createElement('button');
fab.id = 'fab'; fab.className = 'fab'; fab.type = 'button'; fab.textContent = '+ Apuntar'; fab.hidden = true;
document.body.appendChild(fab);

(async () => {
  try {
    if (FIREBASE.apiKey && !new URLSearchParams(location.search).has('local')) api = await firebaseApi();
    else { api = localApi(); route(); }
  } catch (e) {
    console.error(e);
    $('#boot').textContent = 'No se ha podido cargar. Comprueba la conexión y vuelve a abrir.';
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
setInterval(() => { if (C?.listo && !$('#app').hidden && !UI.edit && !UI.acc && runAutos()) render(); }, 60000);
