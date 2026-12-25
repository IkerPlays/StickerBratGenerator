/* Buscadores de sonidos con licencia libre. */
const Library = (() => {
  const licenseName = (url) => {
    if (/zero|cc0|publicdomain/.test(url)) return 'CC0';
    const match = /licenses\/([a-z-]+)/.exec(url);
    return match ? `CC ${match[1].toUpperCase()}` : url;
  };

  async function getJSON(url) {
    const response = await fetch(url);
    if (response.status === 429) throw new Error('Límite de búsquedas alcanzado. Prueba más tarde o usa Freesound.');
    if (response.status === 401) throw new Error('La API key de Freesound no es válida.');
    if (!response.ok) throw new Error(`El buscador ha respondido ${response.status}.`);
    return response.json();
  }

  /* Openverse (proyecto de WordPress, código abierto): no necesita clave. */
  async function openverse(query) {
    const params = new URLSearchParams({ q: query, page_size: '15', license: 'cc0,by' });
    const data = await getJSON(`https://api.openverse.org/v1/audio/?${params}`);
    return data.results.map((r) => ({
      name: r.title || 'Sin título',
      author: r.creator || 'anónimo',
      license: r.license === 'cc0' ? 'CC0' : `CC ${r.license.toUpperCase()}`,
      seconds: r.duration ? r.duration / 1000 : null,
      url: r.url,
    }));
  }

  /* Freesound: con la API key gratuita de cada uno (freesound.org/apiv2/apply). */
  async function freesound(query, key) {
    if (!key) throw new Error('Pega tu API key de Freesound.');
    const params = new URLSearchParams({
      query, token: key, page_size: '15', fields: 'name,username,license,previews,duration',
    });
    const data = await getJSON(`https://freesound.org/apiv2/search/?${params}`);
    return data.results.map((r) => ({
      name: r.name,
      author: r.username,
      license: licenseName(r.license),
      seconds: r.duration,
      url: r.previews['preview-hq-mp3'],
    }));
  }

  return { openverse, freesound };
})();
