import { FIREBASE } from './config.js';
import { netoEstimado } from './fiscal.js';

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pn = s => {
  if (typeof s === 'number') return s;
  let t = String(s ?? '').replace(/[\s€]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/\.(?=\d{3}(\D|$))/g, '');
  const v = parseFloat(t); return isFinite(v) ? v : 0;
};
let NF;
try { NF = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' }); }
catch { NF = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }); }
const eur = v => NF.format(Math.round((+v || 0) * 100) / 100);
const eur0 = v => eur(v).replace(/,00\s/, ' ');
const inp = v => (v === '' || v == null || !+v) ? '' : (Math.round(v * 100) / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const pad = n => String(n).padStart(2, '0');
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const mesDe = iso => iso.slice(0, 7);
const mesLbl = m => { const [y, mm] = m.split('-'); return `${MESES[+mm - 1]} ${y}`; };
const mesAdd = (m, k) => { let [y, mm] = m.split('-').map(Number); mm += k; while (mm < 1) { mm += 12; y--; } while (mm > 12) { mm -= 12; y++; } return `${y}-${pad(mm)}`; };
const diasMes = m => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm, 0).getDate(); };

/* ---------- estado ---------- */
let C = null;          // plan: nombre, sueldo, fijos, variables, ahorro
let MV = {};           // movimientos {id: {id,f,n,v,c,tipo}}
let ready = false;
let user = null;
let UI = { tab: 'mes', mes: mesDe(hoyISO()), edit: null, tipo: 'g' };
let W = null;          // asistente
let api = null;

const FIJOS0 = ['Alquiler o hipoteca', 'Luz', 'Agua', 'Internet y móvil', 'Seguros'];
const VARS0 = ['Supermercado', 'Transporte y gasolina', 'Comer fuera y ocio', 'Ropa y cuidado personal', 'Otros gastos'];

const ingresoMes = m => {
  if (!C) return 0;
  const mm = +m.split('-')[1];
  return (+C.neto || 0) + (C.pagas == 14 && (mm === 6 || mm === 12) ? (+C.extra || 0) : 0);
};
const ingresoMedio = c => ((+c.neto || 0) * 12 + (c.pagas == 14 ? (+c.extra || 0) * 2 : 0)) / 12;
const suma = l => (l || []).reduce((a, x) => a + (+x.v || 0), 0);
const movsMes = m => Object.values(MV).filter(x => x.f && mesDe(x.f) === m).sort((a, b) => b.f.localeCompare(a.f) || (b.t || 0) - (a.t || 0));
const catNom = id => (C.vars.find(x => x.id === id) || {}).n || 'Otros';

/* ---------- pantallas ---------- */
function show(id) {
  for (const k of ['boot', 'auth', 'wiz', 'app']) $('#' + k).hidden = k !== id;
  $('#fab')?.toggleAttribute('hidden', id !== 'app');
}
function route() {
  if (!ready) return show('boot');
  if (W) return show('wiz');
  if (!C || !C.listo) { startWiz(); return show('wiz'); }
  show('app');
  render();
}

/* ---------- asistente de inicio ---------- */
function startWiz() {
  W = {
    step: 0,
    d: {
      nombre: '', bruto: '', pagas: 14, neto: '', extra: '',
      fijos: FIJOS0.map(n => ({ id: uid(), n, v: '' })),
      vars: VARS0.map(n => ({ id: uid(), n, v: '' })),
      ahorro: ''
    }
  };
  if (C) Object.assign(W.d, JSON.parse(JSON.stringify(C)));
  wizRender();
}
const WSTEPS = 6;
function wizRender() {
  const d = W.d, s = W.step;
  const bars = Array.from({ length: WSTEPS }, (_, i) => `<i class="${i <= s ? 'on' : ''}"></i>`).join('');
  let h = '';
  if (s === 0) h = `
    <h2>¡Hola! Vamos a montar tu presupuesto</h2>
    <p class="sub">Son 5 pasos cortos: tu sueldo, lo que pagas cada mes, lo que sueles gastar y lo que quieres ahorrar. Todo se puede cambiar luego.</p>
    <label class="f">¿Cómo te llamas?<input id="wNom" value="${esc(d.nombre)}" autocomplete="given-name" placeholder="Tu nombre"></label>`;
  if (s === 1) {
    const e = netoEstimado(pn(d.bruto), d.pagas);
    h = `
    <h2>Tu sueldo</h2>
    <p class="sub">Con el sueldo bruto anual (el que pone en el contrato) calculo lo que te llega. Si ya sabes lo que cobras, ponlo abajo y manda eso.</p>
    <div class="grid">
      <label class="f">Sueldo bruto al año<input id="wBruto" class="n" inputmode="decimal" value="${esc(inp(pn(d.bruto)))}" placeholder="Ej. 22.000"></label>
      <div class="f"><span class="lbl2" style="font-size:13px;color:var(--text2);margin-bottom:4px;display:block">Número de pagas</span>
        <div class="seg" id="wPagas"><button type="button" data-p="12" class="${d.pagas == 12 ? 'on' : ''}">12</button><button type="button" data-p="14" class="${d.pagas == 14 ? 'on' : ''}">14</button></div></div>
    </div>
    <div class="est" id="wEst">${estHtml(e, d.pagas)}</div>
    <div class="grid" style="margin-top:12px">
      <label class="f">Lo que te llega cada mes (neto)<input id="wNeto" class="n" inputmode="decimal" value="${esc(inp(pn(d.neto)))}" placeholder="${e ? inp(Math.round(e.paga)) : 'Ej. 1.400'}"></label>
      ${d.pagas == 14 ? `<label class="f">Paga extra (junio y diciembre)<input id="wExtra" class="n" inputmode="decimal" value="${esc(inp(pn(d.extra)))}" placeholder="${e ? inp(Math.round(e.paga)) : 'Igual que la nómina'}"></label>` : ''}
    </div>
    <p class="note">Si lo dejas vacío, uso el cálculo. Es aproximado (Andalucía, contrato indefinido); con tu primera nómina puedes ajustarlo en «Mi plan».</p>`;
  }
  if (s === 2) h = `
    <h2>Lo que pagas cada mes sí o sí</h2>
    <p class="sub">Gastos fijos: alquiler, recibos, seguros, cuotas… Pon cuánto es al mes. Si alguno no lo tienes, déjalo vacío o quítalo.</p>
    ${rowsHtml('fijos', d.fijos, 'Ej. Gimnasio')}`;
  if (s === 3) h = `
    <h2>Lo que sueles gastar en el día a día</h2>
    <p class="sub">Un cálculo de cuánto quieres gastar al mes en cada cosa. Luego, cuando apuntes un gasto, eliges en cuál va y ves cómo vas.</p>
    ${rowsHtml('vars', d.vars, 'Ej. Regalos')}`;
  if (s === 4) {
    const libre = ingresoMedio(wizNums(d)) - suma(d.fijos.map(nv)) - suma(d.vars.map(nv));
    h = `
    <h2>¿Cuánto quieres ahorrar al mes?</h2>
    <p class="sub">Con lo que has puesto, cada mes te sobran unos <b class="num ${libre < 0 ? 'neg' : ''}">${eur0(libre)}</b>.${libre > 0 ? ' Lo normal es apartar una parte nada más cobrar.' : ' Revisa los gastos: ahora mismo no llega.'}</p>
    <label class="f">Ahorro al mes<input id="wAh" class="n" inputmode="decimal" value="${esc(inp(pn(d.ahorro)))}" placeholder="${libre > 0 ? inp(Math.floor(libre * 0.5 / 10) * 10) : '0'}"></label>
    ${libre > 0 ? `<div class="wbtn" style="margin-top:10px"><button class="btn" type="button" data-ah="${Math.floor(ingresoMedio(wizNums(d)) * 0.1)}">10 % del sueldo</button><button class="btn" type="button" data-ah="${Math.floor(libre)}">Todo lo que sobra</button></div>` : ''}`;
  }
  if (s === 5) {
    const c = wizNums(d), im = ingresoMedio(c), f = suma(c.fijos), v = suma(c.vars), a = +c.ahorro || 0, l = im - f - v - a;
    h = `
    <h2>Listo${d.nombre ? ', ' + esc(d.nombre) : ''}</h2>
    <p class="sub">Así queda tu mes normal:</p>
    <div class="kv"><span>Te entra (media)</span><span class="num">${eur(im)}</span></div>
    <div class="kv"><span>Gastos fijos</span><span class="num">−${eur(f)}</span></div>
    <div class="kv"><span>Día a día</span><span class="num">−${eur(v)}</span></div>
    <div class="kv"><span>Ahorro</span><span class="num">−${eur(a)}</span></div>
    <div class="kv t"><span>Margen libre</span><span class="num ${l < 0 ? 'neg' : 'pos'}">${eur(l)}</span></div>
    <p class="note">${l < 0 ? 'No llega: puedes empezar igualmente y ajustarlo en «Mi plan».' : 'Ese margen es tu colchón para imprevistos.'}</p>`;
  }
  $('#wiz').innerHTML = `<div class="card wizc"><div class="steps">${bars}</div>${h}
    <div class="wbtn">${s > 0 ? '<button class="btn" type="button" id="wBack">Atrás</button>' : (C?.listo ? '<button class="btn" type="button" id="wCancel">Cancelar</button>' : '')}
    <button class="btn pri" type="button" id="wNext">${s === WSTEPS - 1 ? 'Empezar' : 'Siguiente'}</button></div></div>`;
  const f = $('#wiz input'); if (f && s !== 2 && s !== 3 && matchMedia('(min-width:700px)').matches) f.focus();
}
function estHtml(e, pagas) {
  if (!e) return 'Pon el bruto y te digo cuánto te llegaría.';
  return `Te llegarían unos <b class="num">${eur0(Math.round(e.paga))}</b> en cada paga${pagas == 14 ? ' (14 al año)' : ''}.<br>
    <span style="color:var(--muted)">Seguridad Social ${eur0(Math.round(e.ss))} y IRPF ${eur0(Math.round(e.irpf))} al año (${e.tipo.toFixed(1).replace('.', ',')} %).</span>`;
}
const nv = x => ({ ...x, v: pn(x.v) });
function wizNums(d) {
  const e = netoEstimado(pn(d.bruto), d.pagas);
  const neto = pn(d.neto) || (e ? Math.round(e.paga) : 0);
  return {
    nombre: d.nombre.trim(), bruto: pn(d.bruto), pagas: d.pagas, neto,
    extra: d.pagas == 14 ? (pn(d.extra) || neto) : 0,
    fijos: d.fijos.map(nv), vars: d.vars.map(nv), ahorro: pn(d.ahorro)
  };
}
function wizCollect() {
  const d = W.d;
  if ($('#wNom')) d.nombre = $('#wNom').value;
  if ($('#wBruto')) d.bruto = $('#wBruto').value;
  if ($('#wNeto')) d.neto = $('#wNeto').value;
  if ($('#wExtra')) d.extra = $('#wExtra').value;
  if ($('#wAh')) d.ahorro = $('#wAh').value;
  if ($('#wiz .rows')) readRows($('#wiz'), d);
}
document.addEventListener('click', e => {
  if (!W || $('#wiz').hidden) return;
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'wCancel') { W = null; route(); return; }
  if (t.id === 'wNext' || t.id === 'wBack') {
    wizCollect();
    if (t.id === 'wNext' && W.step === 1 && !pn(W.d.neto) && !pn(W.d.bruto)) { toast('Pon el bruto o lo que te llega al mes.'); return; }
    if (t.id === 'wNext' && W.step === WSTEPS - 1) return wizFin();
    W.step += t.id === 'wNext' ? 1 : -1; wizRender(); window.scrollTo(0, 0); return;
  }
  if (t.dataset.p) { wizCollect(); W.d.pagas = +t.dataset.p; wizRender(); return; }
  if (t.dataset.ah) { $('#wAh').value = inp(+t.dataset.ah); return; }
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
  const c = wizNums(W.d);
  c.fijos = c.fijos.filter(x => x.n.trim() && x.v > 0);
  c.vars = c.vars.filter(x => x.n.trim());
  c.listo = true; c.creado = C?.creado || Date.now();
  C = c; W = null; api.saveCfg(C); route();
}

/* ---------- filas editables (fijos / variables) ---------- */
function rowsHtml(key, list, ph) {
  return `<div class="rows" data-k="${key}">
    <div class="row h"><span>Concepto</span><span>€ al mes</span><span></span></div>
    ${list.map(x => `<div class="row" data-id="${x.id}">
      <input data-f="n" value="${esc(x.n)}" placeholder="${esc(ph)}" aria-label="Concepto">
      <input data-f="v" class="n" inputmode="decimal" value="${esc(inp(pn(x.v)))}" placeholder="0" aria-label="Euros al mes">
      <button class="x" type="button" data-rm="${x.id}" aria-label="Quitar">×</button></div>`).join('')}
  </div>
  <button class="lnk addrow" type="button" data-add="${key}">+ Añadir otro</button>`;
}
function readRows(root, d) {
  root.querySelectorAll('.rows').forEach(r => {
    const k = r.dataset.k;
    d[k] = [...r.querySelectorAll('.row[data-id]')].map(x => ({
      id: x.dataset.id, n: x.querySelector('[data-f=n]').value, v: x.querySelector('[data-f=v]').value
    }));
  });
}
function rowsClick(t, root, d, rerender, collect) {
  if (t.dataset.add) {
    collect(); d[t.dataset.add].push({ id: uid(), n: '', v: '' }); rerender();
    const rows = root.querySelectorAll(`.rows[data-k="${t.dataset.add}"] .row[data-id] [data-f=n]`);
    rows[rows.length - 1]?.focus();
    return true;
  }
  if (t.dataset.rm) {
    collect(); for (const k of ['fijos', 'vars']) if (d[k]) d[k] = d[k].filter(x => x.id !== t.dataset.rm); rerender();
    return true;
  }
  return false;
}

/* ---------- app principal ---------- */
function render() {
  if (!C) return;
  $('#hola').textContent = C.nombre ? `Hola, ${C.nombre}` : 'Mis cuentas';
  $('#mLbl').textContent = mesLbl(UI.mes);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === UI.tab));
  document.querySelectorAll('main section').forEach(s => s.classList.toggle('on', s.id === 't-' + UI.tab));
  $('.mnav').style.visibility = UI.tab === 'mes' || UI.tab === 'gastos' ? 'visible' : 'hidden';
  renderMes(); renderGastos(); if (!UI.edit) renderPlan(); renderAjustes(); syncLbl();
}

function calcMes(m) {
  const L = movsMes(m);
  const gastos = L.filter(x => x.tipo !== 'i'), ingr = L.filter(x => x.tipo === 'i');
  const entra = ingresoMes(m) + suma(ingr);
  const fijos = suma(C.fijos), ahorro = +C.ahorro || 0, gastado = suma(gastos);
  const presu = suma(C.vars);
  return { L, gastos, ingr, entra, fijos, ahorro, gastado, presu, queda: entra - fijos - ahorro - gastado };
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
    <div class="card hero">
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
      <div class="kv"><span>Gastos fijos</span><span class="num">−${eur(k.fijos)}</span></div>
      <div class="kv"><span>Ahorro</span><span class="num">−${eur(k.ahorro)}</span></div>
      <div class="kv"><span>Gastado en el día a día</span><span class="num">−${eur(k.gastado)}</span></div>
      <div class="kv t"><span>Queda</span><span class="num ${k.queda < 0 ? 'neg' : 'pos'}">${eur(k.queda)}</span></div>
    </div>`;
}

function renderGastos() {
  const sec = $('#t-gastos');
  if (!sec.querySelector('.addf')) {
    sec.innerHTML = `
    <div class="card">
      <h2>Apuntar</h2>
      <form class="addf" id="addF" novalidate>
        <div class="tipo seg" id="tipoSeg"><button type="button" data-tipo="g" class="on">Gasto</button><button type="button" data-tipo="i">Ingreso extra</button></div>
        <label class="f">Importe<input id="gV" class="n" inputmode="decimal" placeholder="0,00" autocomplete="off"></label>
        <label class="f">Concepto<input id="gN" placeholder="Ej. Mercadona" autocomplete="off"></label>
        <label class="f full" id="gCw">Categoría<select id="gC"></select></label>
        <label class="f full">Fecha<input id="gF" type="date"></label>
        <button class="btn pri go full" type="submit">Apuntar</button>
      </form>
    </div>
    <div class="card"><h2 id="lstT"></h2><div id="lst"></div></div>`;
  }
  const sel = $('#gC'), prev = sel.value;
  sel.innerHTML = C.vars.map(v => `<option value="${v.id}">${esc(v.n)}</option>`).join('') + '<option value="_o">Otros</option>';
  if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  const f = $('#gF'), hoy = hoyISO();
  if (!f.value || mesDe(f.value) !== UI.mes) f.value = mesDe(hoy) === UI.mes ? hoy : UI.mes + '-01';
  $('#gCw').hidden = UI.tipo === 'i';
  document.querySelectorAll('#tipoSeg button').forEach(b => b.classList.toggle('on', b.dataset.tipo === UI.tipo));
  $('#gN').placeholder = UI.tipo === 'i' ? 'Ej. Bizum, devolución' : 'Ej. Mercadona';

  const L = movsMes(UI.mes);
  $('#lstT').textContent = `Movimientos de ${MESES[+UI.mes.slice(5) - 1]}`;
  if (!L.length) { $('#lst').innerHTML = '<p class="empty">Todavía no hay nada apuntado este mes.</p>'; return; }
  let h = '', dia = '';
  for (const x of L) {
    if (x.f !== dia) { dia = x.f; const d = new Date(x.f + 'T12:00'); h += `<div class="day">${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</div>`; }
    const i = x.tipo === 'i';
    h += `<div class="mov"><div class="c"><b>${esc(x.n || (i ? 'Ingreso' : catNom(x.c)))}</b><small>${i ? 'Ingreso extra' : esc(catNom(x.c))}</small></div>
      <span class="v num ${i ? 'pos' : ''}">${i ? '+' : '−'}${eur(x.v)}</span>
      <button class="x" data-delm="${x.id}" aria-label="Borrar">×</button></div>`;
  }
  $('#lst').innerHTML = h;
}

function renderPlan() {
  const sec = $('#t-plan');
  if (UI.edit) {
    const d = UI.edit, e = netoEstimado(pn(d.bruto), d.pagas);
    sec.innerHTML = `
    <div class="card"><h2>Sueldo</h2>
      <div class="grid">
        <label class="f">Nombre<input id="pNom" value="${esc(d.nombre)}"></label>
        <label class="f">Bruto al año<input id="pBruto" class="n" inputmode="decimal" value="${esc(inp(pn(d.bruto)))}"></label>
        <div class="f"><span style="font-size:13px;color:var(--text2);margin-bottom:4px;display:block">Pagas</span>
          <div class="seg" id="pPagas"><button type="button" data-pp="12" class="${d.pagas == 12 ? 'on' : ''}">12</button><button type="button" data-pp="14" class="${d.pagas == 14 ? 'on' : ''}">14</button></div></div>
        <label class="f">Neto al mes<input id="pNeto" class="n" inputmode="decimal" value="${esc(inp(pn(d.neto)))}"></label>
        ${d.pagas == 14 ? `<label class="f">Paga extra (jun. y dic.)<input id="pExtra" class="n" inputmode="decimal" value="${esc(inp(pn(d.extra)))}"></label>` : ''}
      </div>
      ${e ? `<p class="note">Con ese bruto calculo unos ${eur0(Math.round(e.paga))} por paga. <button class="lnk" type="button" id="pUsar">Usar este cálculo</button></p>` : ''}
    </div>
    <div class="card"><h2>Gastos fijos</h2>${rowsHtml('fijos', d.fijos, 'Concepto')}</div>
    <div class="card"><h2>Día a día</h2>${rowsHtml('vars', d.vars, 'Concepto')}</div>
    <div class="card"><h2>Ahorro</h2><label class="f">Al mes<input id="pAh" class="n" inputmode="decimal" value="${esc(inp(pn(d.ahorro)))}"></label>
      <div class="tot"><span>Margen libre</span><span class="num" id="pLibre"></span></div></div>
    <div class="wbtn" style="margin-bottom:12px"><button class="btn" type="button" id="pCancel">Cancelar</button><button class="btn pri" type="button" id="pSave">Guardar</button></div>`;
    planLibre();
    return;
  }
  const im = ingresoMedio(C), f = suma(C.fijos), v = suma(C.vars), a = +C.ahorro || 0, l = im - f - v - a;
  const lista = (L) => L.length ? L.map(x => `<div class="kv"><span>${esc(x.n)}</span><span class="num">${eur(x.v)}</span></div>`).join('') : '<p class="empty">Nada todavía.</p>';
  sec.innerHTML = `
    <div class="card"><h2>Tu mes normal</h2>
      <div class="kv"><span>Te entra (media)</span><span class="num">${eur(im)}</span></div>
      <div class="kv"><span>Gastos fijos</span><span class="num">−${eur(f)}</span></div>
      <div class="kv"><span>Día a día</span><span class="num">−${eur(v)}</span></div>
      <div class="kv"><span>Ahorro</span><span class="num">−${eur(a)}</span></div>
      <div class="kv t"><span>Margen libre</span><span class="num ${l < 0 ? 'neg' : 'pos'}">${eur(l)}</span></div>
      <p class="note">Nómina de ${eur(C.neto)}${C.pagas == 14 ? ` y dos pagas extra de ${eur(C.extra)}` : ''}${C.bruto ? ` · bruto ${eur0(C.bruto)} al año` : ''}.</p>
    </div>
    <div class="card"><h2>Gastos fijos</h2>${lista(C.fijos)}</div>
    <div class="card"><h2>Día a día</h2>${lista(C.vars)}</div>
    <button class="btn pri wide" type="button" id="pEdit" style="margin-bottom:12px">Cambiar el plan</button>`;
}
function planCollect() {
  const d = UI.edit; if (!d) return;
  d.nombre = $('#pNom').value; d.bruto = $('#pBruto').value; d.neto = $('#pNeto').value;
  if ($('#pExtra')) d.extra = $('#pExtra').value;
  d.ahorro = $('#pAh').value; readRows($('#t-plan'), d);
}
function planLibre() {
  const d = UI.edit; planCollect();
  const c = { neto: pn(d.neto), extra: pn(d.extra) || pn(d.neto), pagas: d.pagas };
  const l = ingresoMedio(c) - suma(d.fijos.map(nv)) - suma(d.vars.map(nv)) - pn(d.ahorro);
  const el = $('#pLibre'); el.textContent = eur(l); el.className = 'num ' + (l < 0 ? 'neg' : 'pos');
}

function renderAjustes() {
  $('#t-ajustes').innerHTML = `
    <div class="card"><h2>Cuenta</h2>
      ${api.local ? `<p class="note" style="margin-top:0">Modo prueba: los datos se guardan solo en este dispositivo. Para tenerlos en el móvil y el ordenador hay que conectar Firebase (archivo <code>js/config.js</code>).</p>`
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
      <p class="note">«Repetir el asistente» mantiene tus gastos apuntados. «Borrar todo» no se puede deshacer.</p>
    </div>`;
  syncLbl();
}

/* ---------- eventos de la app ---------- */
$('nav').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (UI.edit && b.dataset.t !== 'plan' && !confirm('Tienes cambios del plan sin guardar. ¿Salir sin guardar?')) return;
  if (b.dataset.t !== 'plan') UI.edit = null;
  UI.tab = b.dataset.t; render(); window.scrollTo(0, 0);
});
$('#mPrev').onclick = () => { UI.mes = mesAdd(UI.mes, -1); render(); };
$('#mNext').onclick = () => { UI.mes = mesAdd(UI.mes, 1); render(); };

document.addEventListener('click', e => {
  if ($('#app').hidden) return;
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'fab') { UI.tab = 'gastos'; UI.tipo = 'g'; render(); window.scrollTo(0, 0); setTimeout(() => $('#gV').focus(), 50); return; }
  if (t.dataset.tipo) { UI.tipo = t.dataset.tipo; renderGastos(); return; }
  if (t.dataset.delm) {
    const x = MV[t.dataset.delm]; if (!x) return;
    if (!confirm(`¿Borrar «${x.n || catNom(x.c)}» de ${eur(x.v)}?`)) return;
    delete MV[x.id]; api.delMov(x.id); render(); return;
  }
  // plan
  if (t.id === 'pEdit') { UI.edit = JSON.parse(JSON.stringify(C)); renderPlan(); return; }
  if (t.id === 'pCancel') { UI.edit = null; render(); return; }
  if (t.dataset.pp) { planCollect(); UI.edit.pagas = +t.dataset.pp; if (UI.edit.pagas == 14 && !pn(UI.edit.extra)) UI.edit.extra = UI.edit.neto; renderPlan(); return; }
  if (t.id === 'pUsar') { planCollect(); const ev = netoEstimado(pn(UI.edit.bruto), UI.edit.pagas); UI.edit.neto = UI.edit.extra = Math.round(ev.paga); renderPlan(); return; }
  if (t.id === 'pSave') {
    planCollect(); const d = UI.edit;
    const c = { ...C, nombre: d.nombre.trim(), bruto: pn(d.bruto), pagas: d.pagas, neto: pn(d.neto), extra: d.pagas == 14 ? (pn(d.extra) || pn(d.neto)) : 0, ahorro: pn(d.ahorro),
      fijos: d.fijos.map(nv).filter(x => x.n.trim() && x.v > 0), vars: d.vars.map(nv).filter(x => x.n.trim()) };
    C = c; UI.edit = null; api.saveCfg(C); render(); toast('Plan guardado'); return;
  }
  if (UI.edit && UI.tab === 'plan' && rowsClick(t, $('#t-plan'), UI.edit, () => renderPlan(), planCollect)) return;
  // ajustes
  if (t.id === 'logout') { api.signOut(); return; }
  if (t.id === 'exp') {
    const blob = new Blob([JSON.stringify({ app: 'mis-cuentas', v: 1, fecha: new Date().toISOString(), plan: C, movimientos: Object.values(MV) }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mis-cuentas-${hoyISO()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return;
  }
  if (t.id === 'impB') { $('#impF').click(); return; }
  if (t.id === 'reWiz') { if (!confirm('Vas a repasar el plan desde el principio. Tus gastos apuntados se quedan. ¿Seguir?')) return; W = null; startWiz(); show('wiz'); return; }
  if (t.id === 'wipe') {
    if (!confirm('Se borra el plan y todos los gastos, en todos tus dispositivos. ¿Seguro?')) return;
    for (const id of Object.keys(MV)) api.delMov(id);
    MV = {}; C = null; api.saveCfg(null); W = null; route(); return;
  }
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'impF') return;
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'mis-cuentas' || !d.plan) throw 0;
    if (!confirm(`Copia del ${new Date(d.fecha).toLocaleString('es-ES')}. Se sustituye el plan y se añaden ${d.movimientos.length} movimientos que falten. ¿Seguir?`)) return;
    C = d.plan; api.saveCfg(C);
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
  const f = $('#gF').value || hoyISO();
  const m = { id: uid(), f, n: $('#gN').value.trim(), v: Math.round(v * 100) / 100, tipo: UI.tipo, t: Date.now() };
  if (UI.tipo === 'g') m.c = $('#gC').value;
  MV[m.id] = m; api.putMov(m);
  $('#gV').value = ''; $('#gN').value = '';
  if (mesDe(f) !== UI.mes) UI.mes = mesDe(f);
  render();
  toast(`${UI.tipo === 'i' ? 'Ingreso' : 'Gasto'} de ${eur(v)} apuntado`);
  if (matchMedia('(min-width:700px)').matches) $('#gV').focus(); else $('#gV').blur();
});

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
  addEventListener('storage', e => { if (e.key === K) { const n = load(); C = n.c; MV = n.m || {}; route(); } });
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
    unsub.push(F.onSnapshot(ref, { includeMetadataChanges: true }, s => {
      if (s.exists()) { if (!UI.edit) C = s.data().c || null; gotC = true; }
      else if (!s.metadata.fromCache) { C = null; gotC = true; }
      SY.pend = s.metadata.hasPendingWrites; syncLbl();
      ready = gotC && gotM; if (ready) clearTimeout(waitT);
      if (ready) route();
    }, fail));
    unsub.push(F.onSnapshot(col, { includeMetadataChanges: true }, qs => {
      MV = {}; qs.forEach(d => { MV[d.id] = d.data(); }); gotM = true;
      SY.pend = SY.pend || qs.metadata.hasPendingWrites; syncLbl();
      ready = gotC && gotM; if (ready) clearTimeout(waitT);
      if (ready) route();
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
fab.id = 'fab'; fab.className = 'fab'; fab.type = 'button'; fab.textContent = '+ Gasto'; fab.hidden = true;
document.body.appendChild(fab);

(async () => {
  try {
    if (FIREBASE.apiKey) api = await firebaseApi();
    else { api = localApi(); route(); }
  } catch (e) {
    console.error(e);
    $('#boot').textContent = 'No se ha podido cargar. Comprueba la conexión y vuelve a abrir.';
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
