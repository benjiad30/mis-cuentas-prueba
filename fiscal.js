/* Estimación del sueldo neto (Andalucía). Es aproximada: la nómina real manda. */
const PARAM = {
  2026: { ss: 6.50, baseMin: 950.98, baseMax: 5101.20, minE: 5550, minA: 5790, otros: 2000, smi: 17094, dedSmi: 590.89, dedSmiLim: 20048.45 },
  2027: { ss: 6.52, baseMin: 950.98, baseMax: 5101.20, minE: 5550, minA: 5790, otros: 2000, smi: 18004, dedSmi: 1033.58, dedSmiLim: 23171.89 }
};
const ESC_E = [[12450, 9.5], [20200, 12], [35200, 15], [60000, 18.5], [300000, 22.5], [null, 24.5]];
const ESC_A = [[13000, 9.5], [21100, 12], [35200, 15], [60000, 18.5], [null, 22.5]];

function escala(base, tr) {
  let c = 0, prev = 0;
  for (const [lim, t] of tr) {
    const top = lim == null ? Infinity : lim;
    if (base > prev) c += (Math.min(base, top) - prev) * t / 100;
    prev = top;
    if (base <= top) break;
  }
  return c;
}
function red20(r) {
  if (r <= 14852) return 7302;
  if (r <= 17673.52) return 7302 - 1.75 * (r - 14852);
  if (r <= 19747.5) return 2364.34 - 1.14 * (r - 17673.52);
  return 0;
}

export function netoEstimado(bruto, pagas, year = new Date().getFullYear()) {
  const P = PARAM[year] || PARAM[year > 2027 ? 2027 : 2026];
  const G = Math.max(0, +bruto || 0);
  if (!G) return null;
  const baseMes = Math.min(Math.max(G / 12, P.baseMin), P.baseMax);
  const ss = baseMes * P.ss / 100 * 12;
  const previo = Math.max(0, G - ss);
  const otros = Math.min(P.otros, previo);
  const r20 = Math.min(red20(previo), previo - otros);
  const bl = Math.max(0, previo - otros - r20);
  const cE = Math.max(0, escala(bl, ESC_E) - escala(Math.min(P.minE, bl), ESC_E));
  const cA = Math.max(0, escala(bl, ESC_A) - escala(Math.min(P.minA, bl), ESC_A));
  let dSmi = 0;
  if (G < P.dedSmiLim) dSmi = G <= P.smi ? P.dedSmi : Math.max(0, P.dedSmi - 0.2 * (G - P.smi));
  const irpf = Math.max(0, cE + cA - dSmi);
  const anual = G - ss - irpf;
  return { ss, irpf, anual, paga: anual / pagas, tipo: irpf / G * 100 };
}
