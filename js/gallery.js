/* "Mis stickers": se guardan en este navegador, con todo lo necesario para editarlos. */
const Gallery = (() => {
  const KEY = 'stickerbrat.gallery';
  const LIMIT = 40;

  function list() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function write(entries) {
    try {
      localStorage.setItem(KEY, JSON.stringify(entries));
      return true;
    } catch {
      return false;
    }
  }

  function add(canvas, state, items) {
    const thumb = Effects.makeCanvas(192);
    thumb.getContext('2d').drawImage(canvas, 0, 0, 192, 192);
    const entry = {
      id: Date.now().toString(36),
      thumb: thumb.toDataURL('image/png'),
      state: { ...state },
      items: items.map(({ image, ...data }) => data), // las imágenes se rehacen desde data.src
    };
    return write([entry, ...list()].slice(0, LIMIT));
  }

  const remove = (id) => write(list().filter((e) => e.id !== id));

  function render(container, emptyHint, onOpen) {
    const entries = list();
    emptyHint.hidden = entries.length > 0;
    container.replaceChildren(...entries.map((entry) => {
      const figure = document.createElement('figure');

      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'open';
      open.setAttribute('aria-label', `Editar: ${entry.state.text || 'sticker'}`);
      const img = document.createElement('img');
      img.src = entry.thumb;
      img.alt = '';
      open.append(img);
      open.addEventListener('click', () => onOpen(entry));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'remove';
      del.textContent = '✕';
      del.setAttribute('aria-label', 'Eliminar sticker guardado');
      del.addEventListener('click', () => {
        if (!confirm('¿Eliminar este sticker guardado?')) return;
        remove(entry.id);
        render(container, emptyHint, onOpen);
      });

      figure.append(open, del);
      return figure;
    }));
  }

  return { add, render };
})();
