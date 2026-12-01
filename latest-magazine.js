/* A página principal acompanha o catálogo público da Revista do Podcast. */
(function (root) {
  'use strict';
  const base = 'https://prazeres-interrompidos.github.io/revista-prazeres-interrompidos/';
  const reader = 'https://www.prazeresinterrompidos.pt/revista-do-podcast/Edicao-Atual';
  function coverURL(edition) {
    if (typeof edition?.cover !== 'string' || !edition.cover.trim()) return '';
    try {
      const url = new URL(edition.cover, base);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  }
  function latestEdition(catalog) {
    if (catalog?.version !== 1 || !Array.isArray(catalog.editions)) return null;
    return catalog.editions.filter(edition => edition?.released === true &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(edition.id) && coverURL(edition))
      .sort((a, b) => b.id.localeCompare(a.id))[0] || null;
  }
  function editionLabel(edition) {
    let number = String(edition.number ?? '').trim();
    if (/^\d+$/.test(number)) number = String(Number(number));
    return (number ? 'N.º ' + number + ' • ' : '') +
      String(edition.month || edition.id).toLocaleUpperCase('pt-PT');
  }
  if (typeof module !== 'undefined') module.exports = { latestEdition, coverURL, editionLabel };
  if (!root.document) return;
  const feature = root.document.querySelector('[data-latest-magazine]');
  if (!feature) return;
  const link = feature.querySelector('a');
  const image = feature.querySelector('[data-magazine-cover]');
  const label = feature.querySelector('[data-magazine-edition]');
  let loading = false, checkedAt = 0;
  async function refresh() {
    if (loading) return;
    loading = true;
    checkedAt = Date.now();
    try {
      const response = await root.fetch(base + 'catalog.json?v=' + Math.floor(checkedAt / 60000), {
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw Error('Catálogo indisponível.');
      const edition = latestEdition(await response.json());
      if (!edition) return;
      const source = coverURL(edition);
      if (image.src !== source || !image.complete || !image.naturalWidth) {
        // Trocar a capa apenas depois de a nova imagem ter sido carregada.
        await new Promise((resolve, reject) => {
          const preload = new root.Image();
          const timeout = root.setTimeout(() => reject(Error('Capa indisponível.')), 12000);
          preload.onload = () => { root.clearTimeout(timeout); resolve(); };
          preload.onerror = () => { root.clearTimeout(timeout); reject(Error('Capa indisponível.')); };
          preload.src = source;
        });
      }
      const text = editionLabel(edition);
      image.src = source;
      image.alt = 'Capa da Revista do Podcast — ' + text;
      label.textContent = text;
      link.href = reader;
      link.setAttribute('aria-label', 'Ler a Revista do Podcast — ' + text + ' (abre num novo separador)');
    } catch {
      // A capa incluída na página continua disponível durante falhas de rede.
    } finally { loading = false; }
  }
  refresh();
  root.setInterval(() => { if (!root.document.hidden) refresh(); }, 300000);
  root.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  root.document.addEventListener('visibilitychange', () => {
    if (!root.document.hidden && Date.now() - checkedAt > 60000) refresh();
  });
})(typeof window === 'undefined' ? globalThis : window);
