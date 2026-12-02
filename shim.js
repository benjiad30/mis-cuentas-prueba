/* Hace de puente entre la app y Firebase: la app pide «db» y «user» como hacía dentro de Claude,
   y aquí se le entregan los de Firebase cuando la persona ha iniciado sesión. */
(function () {
  let resolver;
  const listo = new Promise(r => { resolver = r; });
  window.__fbListo = c => resolver(c);
  const descargas = {
    save: async ({ filename, data }) => {
      const u = URL.createObjectURL(new Blob([data]));
      const a = document.createElement('a'); a.href = u; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 3000);
    }
  };
  window.claude = {
    use: async name => {
      if (name === 'db') return (await listo).db;
      if (name === 'user') { const c = await listo; return { id: async () => c.uid }; }
      if (name === 'downloads') return descargas;
      return null; // sin IA: leer documentos no está disponible
    }
  };
})();
