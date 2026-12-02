/* Ajustes propios de esta versión: Cobee opcional y pantalla de bienvenida */
(function () {
  const $ = id => document.getElementById(id);
  function aplica() {
    document.body.classList.toggle('sinCobee', !S.usaCobee);
    for (const id of ['usaCobee', 'bCobee']) { const c = $(id); if (c) c.checked = !!S.usaCobee; }
    const b = $('bienv'); if (b) b.hidden = !!S.bienvenidaOk;
    if (typeof navUpdate === 'function') try { navUpdate(); } catch (e) {}
  }
  const r0 = window.render;
  window.render = render = function () { const out = r0.apply(this, arguments); try { aplica(); } catch (e) {} return out; };
  document.addEventListener('change', e => {
    if (e.target.id === 'usaCobee' || e.target.id === 'bCobee') { S.usaCobee = e.target.checked; save(); aplica(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ir]');
    if (b) {
      if (S.modo !== 'completo') { const m = document.querySelector('[data-modo=completo]'); if (m) m.click(); }
      const t = document.querySelector(`#tabsAll button[data-t=${b.dataset.ir}]`); if (t) t.click();
      window.scrollTo(0, 0); return;
    }
    if (e.target.id === 'bOk') { S.bienvenidaOk = 1; save(); aplica(); }
  });
  aplica();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
