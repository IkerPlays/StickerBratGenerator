(() => {
  const STORAGE_KEY = 'stickerbrat.v1';
  const RECENT_KEY = 'stickerbrat.recent';
  const MAX_BYTES = 100 * 1024; // límite de WhatsApp para stickers estáticos

  const DEFAULTS = {
    text: 'pasame la tarea 🥰',
    bg: '#ffffff', color: '#000000', transparent: false, outline: 0,
    blur: 2, lowres: 1.6, pixel: 1, fry: 0,
    font: 'arial', align: 'justify', valign: 'middle', scale: 100, condense: 78, leading: 100, margin: 26,
    textCase: 'normal', oneWord: false, bold: false, mirror: false, stroke: 0, strokeColor: '#000000',
  };

  // Lo que cambia un estilo; el texto y la maquetación se respetan.
  const BASE_STYLE = {
    bg: '#ffffff', color: '#000000', transparent: false, outline: 0, blur: 2, lowres: 1.6, pixel: 1, fry: 0,
    font: 'arial', condense: 78, stroke: 0, strokeColor: '#000000',
  };
  const PRESETS = {
    'Clásico': {},
    'Verde brat': { bg: '#8ace00', lowres: 2.2 },
    'Negro': { bg: '#000000', color: '#ffffff' },
    'Rosa': { bg: '#ff8ad8' },
    'Azul': { bg: '#1f3cff', color: '#ffffff' },
    'Meme': { font: 'impact', color: '#ffffff', stroke: 8, condense: 95, bg: '#3a3a3a', blur: 0.5, lowres: 1 },
    'Pixelado': { blur: 0, lowres: 1, pixel: 6 },
    'Frito': { blur: 1, lowres: 2.6, fry: 9 },
    'Transparente': { transparent: true, outline: 10, blur: 1, lowres: 1.3 },
  };

  const EMOJIS = {
    '🕘': '',
    '😀': '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👻 👽 🤖 🫠 🫡 🫢 🫣 🥹',
    '👍': '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 💅 🤳 💪 👀 👁️ 👄 🫦 🧠 🗣️ 👤 🤷 🤦 🙋 💁 🙅 🙆 🏃 💃 🕺',
    '❤️': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ✨ ⭐ 🌟 💫 💥 💢 💦 💨 🔥 💯 ✅ ❌ ❓ ❗ ‼️ ⁉️ 💤 🎵 🎶 ⚠️ 🚫 🆗 🆒',
    '🐱': '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦅 🦉 🐺 🐴 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🦀 🐠 🐬 🐳 🦈 🐊 🌸 🌹 🌻 🌵 🍀 🌈 ☀️ 🌙 ⚡ ❄️',
    '🎮': '🍎 🍌 🍓 🍑 🍒 🥑 🌶️ 🍕 🍔 🍟 🌮 🍿 🍩 🍪 🎂 🍫 🍭 ☕ 🧉 🥤 🍺 🎮 🕹️ 👾 🎲 🎯 ⚽ 🏀 🎸 🎤 🎧 🎬 📸 💻 📱 📚 ✏️ 🎒 💸 💎 👑 🎀 🎉 🎁 🎄 🎅 🚗 ✈️ 🚀 🏠',
  };

  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const canvas = $('canvas');
  const overlay = $('overlay');
  const textArea = $('text');
  const fields = document.querySelectorAll('[data-key]');

  let state = sanitize(readJSON(STORAGE_KEY));
  let items = [];
  let selected = null;
  let emojiMode = 'text';
  const storedRecent = readJSON(RECENT_KEY);
  let recent = Array.isArray(storedRecent) ? storedRecent.filter((e) => typeof e === 'string') : [];
  let category = recent.length ? '🕘' : '😀';

  /* ---------- Almacenamiento ---------- */

  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento */ }
  }

  function sanitize(saved) {
    const out = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) {
      if (saved && typeof saved[key] === typeof DEFAULTS[key]) out[key] = saved[key];
    }
    if (saved && saved.lowercase === true) out.textCase = 'lower'; // versión anterior
    if (!Renderer.FONTS[out.font]) out.font = 'arial';
    return out;
  }

  const setStatus = (message) => { $('status').textContent = message; };

  /* ---------- Dibujado ---------- */

  let drawing = false;
  let dirty = false;
  let lastRender = Promise.resolve();
  let pngBlob = null; // preparado de antemano para compartir sin esperas
  let idleTimer = 0;
  let version = 0;

  function update() {
    dirty = true;
    version++;
    pngBlob = null;
    drawOverlay();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(onIdle, 350);
    if (!drawing) lastRender = loop();
    return lastRender;
  }

  /* Como mucho un render por fotograma, aunque lleguen muchos cambios. */
  async function loop() {
    drawing = true;
    try {
      while (dirty) {
        await new Promise(requestAnimationFrame);
        dirty = false;
        const result = await Renderer.render(state, items);
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(result, 0, 0);
      }
    } finally {
      drawing = false;
    }
  }

  /* Trabajo que no hace falta repetir en cada movimiento. */
  async function onIdle() {
    writeJSON(STORAGE_KEY, state);
    record();
    const current = version;
    await lastRender;
    const blob = await toBlob(canvas, 'image/png');
    if (current === version) pngBlob = blob;
  }

  function drawOverlay() {
    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    if (!selected) return;
    const { w, h } = Renderer.itemBox(selected);
    ctx.save();
    ctx.translate(selected.x, selected.y);
    ctx.rotate((selected.rot * Math.PI) / 180);
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.strokeStyle = '#ff2d95';
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  /* ---------- Deshacer / rehacer ---------- */

  const history = [];
  let position = -1;

  const snapshot = () => ({ state: { ...state }, items: items.map((i) => ({ ...i })) });
  const signature = (s) => JSON.stringify([s.state, s.items.map(({ image, src, ...data }) => [data, src && src.length])]);

  function record() {
    const next = snapshot();
    if (position >= 0 && signature(history[position]) === signature(next)) return;
    history.splice(position + 1);
    history.push(next);
    if (history.length > 80) history.shift();
    position = history.length - 1;
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    $('btnUndo').disabled = position <= 0;
    $('btnRedo').disabled = position >= history.length - 1;
  }

  function travel(step) {
    clearTimeout(idleTimer);
    record(); // guarda lo que aún estuviera pendiente
    const target = history[position + step];
    if (!target) return;
    position += step;
    state = { ...target.state };
    items = target.items.map((i) => ({ ...i }));
    select(null);
    syncFields();
    update();
    updateHistoryButtons();
  }

  $('btnUndo').addEventListener('click', () => travel(-1));
  $('btnRedo').addEventListener('click', () => travel(1));
  document.addEventListener('keydown', (e) => {
    const typing = e.target === textArea;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      travel(e.shiftKey ? 1 : -1);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected && !typing) {
      e.preventDefault();
      removeSelected();
    }
  });

  /* ---------- Pestañas y controles ---------- */

  function openTab(name) {
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === name));
    document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
    document.querySelector('.panels').scrollTop = 0;
    if (name === 'texto') autoGrow();
    if (name === 'emojis') fillGrid();
    if (name === 'mios') Gallery.render($('gallery'), $('galleryEmpty'), openSaved);
  }

  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => openTab(button.dataset.tab));
  });

  function syncFields() {
    textArea.value = state.text;
    autoGrow();
    for (const field of fields) {
      const value = state[field.dataset.key];
      if (field.type === 'checkbox') field.checked = value;
      else field.value = value;
      showValue(field);
    }
    document.querySelectorAll('[data-segment] button').forEach((b) => {
      b.setAttribute('aria-pressed', state[b.parentElement.dataset.segment] === b.dataset.value);
    });
    document.querySelectorAll('#fonts button').forEach((b) => {
      b.setAttribute('aria-pressed', state.font === b.dataset.font);
    });
  }

  function showValue(field) {
    const output = field.parentElement.querySelector('output');
    if (output) output.textContent = field.value;
  }

  for (const field of fields) {
    field.addEventListener('input', () => {
      const key = field.dataset.key;
      if (field.type === 'checkbox') state[key] = field.checked;
      else if (field.type === 'range') state[key] = Number(field.value);
      else state[key] = field.value;
      showValue(field);
      update();
    });
  }

  document.querySelectorAll('[data-segment] button').forEach((button) => {
    button.addEventListener('click', () => {
      state[button.parentElement.dataset.segment] = button.dataset.value;
      syncFields();
      update();
    });
  });

  $('presets').replaceChildren(...Object.entries(PRESETS).map(([name, preset]) => {
    const style = { ...BASE_STYLE, ...preset };
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    if (!style.transparent) {
      button.style.background = style.bg;
      button.style.color = style.color;
    }
    button.addEventListener('click', () => {
      Object.assign(state, style);
      loadFont(state.font);
      syncFields();
      update();
    });
    return button;
  }));

  /* ---------- Fuentes ---------- */

  function loadFont(id) {
    if (!document.fonts) return;
    const family = `"${Renderer.FONTS[id].load}"`;
    Promise.all([document.fonts.load(`400 100px ${family}`), document.fonts.load(`700 100px ${family}`)])
      .then(() => { Renderer.clearCache(); update(); })
      .catch(() => {});
  }

  $('fonts').replaceChildren(...Object.entries(Renderer.FONTS).map(([id, font]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.font = id;
    button.textContent = font.name;
    button.style.fontFamily = font.family;
    button.addEventListener('click', () => {
      state.font = id;
      loadFont(id);
      syncFields();
      update();
    });
    return button;
  }));

  /* ---------- Escritura ---------- */

  function autoGrow() {
    textArea.style.height = 'auto';
    if (textArea.scrollHeight) textArea.style.height = `${textArea.scrollHeight + 2}px`;
  }

  function setText(value) {
    textArea.value = value;
    state.text = value;
    autoGrow();
    update();
  }

  textArea.addEventListener('input', () => setText(textArea.value));
  textArea.addEventListener('focus', () => app.classList.add('typing'));
  textArea.addEventListener('blur', () => app.classList.remove('typing'));

  // Que estos botones no cierren el teclado mientras se escribe.
  document.querySelectorAll('[data-panel="texto"] button').forEach((b) => {
    b.addEventListener('pointerdown', (e) => e.preventDefault());
  });

  $('btnClear').addEventListener('click', () => {
    setText('');
    textArea.focus();
  });

  $('btnPaste').addEventListener('click', async () => {
    try {
      const clip = await navigator.clipboard.readText();
      textArea.setRangeText(clip, textArea.selectionStart, textArea.selectionEnd, 'end');
      setText(textArea.value);
    } catch {
      setStatus('Mantén pulsado el texto y elige Pegar.');
    }
  });

  function startTyping() {
    openTab('texto');
    textArea.focus({ preventScroll: true });
    textArea.setSelectionRange(textArea.value.length, textArea.value.length);
  }

  /* El teclado del móvil reduce la parte visible: la app se ajusta a ella. */
  function fitViewport() {
    const view = window.visualViewport;
    if (view && view.scale > 1.01) return; // el usuario está haciendo zoom
    document.documentElement.style.setProperty('--app-h', `${view ? view.height : window.innerHeight}px`);
    document.documentElement.style.setProperty('--app-top', `${view ? view.offsetTop : 0}px`);
  }

  if (window.visualViewport) {
    visualViewport.addEventListener('resize', fitViewport);
    visualViewport.addEventListener('scroll', fitViewport);
  }
  window.addEventListener('resize', fitViewport);

  /* ---------- Emojis ---------- */

  function fillGrid() {
    const list = category === '🕘' ? recent : EMOJIS[category].split(' ');
    $('emojiGrid').replaceChildren(...list.map((char) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = char;
      button.addEventListener('click', () => pickEmoji(char));
      return button;
    }));
    for (const tab of $('emojiTabs').children) tab.setAttribute('aria-pressed', tab.textContent === category);
  }

  $('emojiTabs').replaceChildren(...Object.keys(EMOJIS).map((name) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => { category = name; fillGrid(); });
    return button;
  }));

  $('emojiMode').addEventListener('click', (e) => {
    const { value } = e.target.dataset;
    if (!value) return;
    emojiMode = value;
    for (const b of $('emojiMode').children) b.setAttribute('aria-pressed', b.dataset.value === value);
  });

  function pickEmoji(char) {
    recent = [char, ...recent.filter((c) => c !== char)].slice(0, 32);
    writeJSON(RECENT_KEY, recent);
    if (emojiMode === 'free') {
      addItem({ type: 'emoji', char, size: 130 });
      return;
    }
    textArea.setRangeText(char, textArea.selectionStart, textArea.selectionEnd, 'end');
    setText(textArea.value);
  }

  /* ---------- Elementos sueltos ---------- */

  function addItem(data) {
    const offset = (items.length % 5) * 28;
    const item = { x: 370 - offset, y: 370 - offset, rot: 0, ...data };
    items.push(item);
    select(item);
    update();
  }

  function select(item) {
    selected = item;
    $('itemBar').hidden = !item;
    syncItemBar();
    drawOverlay();
  }

  function syncItemBar() {
    if (!selected) return;
    $('itemSize').value = selected.size;
    $('itemRot').value = selected.rot;
  }

  function removeSelected() {
    items = items.filter((i) => i !== selected);
    select(null);
    update();
  }

  $('itemSize').addEventListener('input', (e) => { selected.size = Number(e.target.value); update(); });
  $('itemRot').addEventListener('input', (e) => { selected.rot = Number(e.target.value); update(); });
  $('btnDelete').addEventListener('click', removeSelected);
  $('btnDuplicate').addEventListener('click', () => {
    const { x, y, ...data } = selected;
    addItem(data);
  });
  $('btnFront').addEventListener('click', () => {
    items = [...items.filter((i) => i !== selected), selected];
    update();
  });

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  /* Las imágenes se reducen a 512px: pesan poco y se pueden guardar. */
  async function addImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const original = await loadImage(url);
      const k = Math.min(1, 512 / Math.max(original.width, original.height));
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(original.width * k));
      small.height = Math.max(1, Math.round(original.height * k));
      small.getContext('2d').drawImage(original, 0, 0, small.width, small.height);
      const src = small.toDataURL('image/png');
      addItem({ type: 'image', src, image: await loadImage(src), size: 220 });
    } catch {
      setStatus('No se ha podido abrir esa imagen.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  $('imageInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) addImage(file);
  });

  document.addEventListener('paste', (e) => {
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    addImage(file);
  });

  /* ---------- Gestos: arrastrar con un dedo, escalar y girar con dos ---------- */

  const pointers = new Map();
  let drag = null;
  let pinch = null;
  let tap = false;

  function point(event) {
    const rect = overlay.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * Renderer.SIZE,
      y: ((event.clientY - rect.top) / rect.height) * Renderer.SIZE,
    };
  }

  function hit({ x, y }) {
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      const { w, h } = Renderer.itemBox(item);
      const a = (-item.rot * Math.PI) / 180;
      const dx = x - item.x;
      const dy = y - item.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) return item;
    }
    return null;
  }

  function measurePinch() {
    const [a, b] = [...pointers.values()];
    return { distance: Math.hypot(b.x - a.x, b.y - a.y) || 1, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
  }

  overlay.addEventListener('pointerdown', (event) => {
    const p = point(event);
    pointers.set(event.pointerId, p);
    overlay.setPointerCapture(event.pointerId);
    if (pointers.size === 2 && selected) {
      drag = null;
      tap = false;
      pinch = { ...measurePinch(), size: selected.size, rot: selected.rot };
      return;
    }
    const item = hit(p);
    tap = !item && !selected; // tocar fuera primero deselecciona
    select(item);
    if (!item) return;
    drag = { dx: item.x - p.x, dy: item.y - p.y };
    overlay.classList.add('dragging');
  });

  overlay.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const p = point(event);
    pointers.set(event.pointerId, p);
    if (pinch && selected && pointers.size === 2) {
      const now = measurePinch();
      selected.size = Math.round(Math.min(600, Math.max(30, pinch.size * (now.distance / pinch.distance))));
      const turn = pinch.rot + now.angle - pinch.angle;
      selected.rot = Math.round(((((turn + 180) % 360) + 360) % 360) - 180);
    } else if (drag && selected) {
      selected.x = Math.min(Renderer.SIZE, Math.max(0, p.x + drag.dx));
      selected.y = Math.min(Renderer.SIZE, Math.max(0, p.y + drag.dy));
    } else {
      return;
    }
    syncItemBar();
    update();
  });

  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) {
      drag = null;
      overlay.classList.remove('dragging');
    }
  }
  overlay.addEventListener('pointerup', endPointer);
  overlay.addEventListener('pointercancel', endPointer);
  overlay.addEventListener('mousedown', (e) => e.preventDefault()); // no quitar el foco al texto
  overlay.addEventListener('click', () => { if (tap) startTyping(); });

  /* ---------- Guardar y exportar ---------- */

  const toBlob = (source, type, quality) => new Promise((resolve) => source.toBlob(resolve, type, quality));

  /* Devuelve un WebP de menos de 100 KB, o null si el navegador no sabe crearlos. */
  async function webpBlob() {
    for (const quality of [1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.1]) {
      const blob = await toBlob(canvas, 'image/webp', quality);
      if (!blob || blob.type !== 'image/webp') return null;
      if (blob.size <= MAX_BYTES) return blob;
    }
    return null;
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setStatus(`Descargado ${name} (${Math.ceil(blob.size / 1024)} KB)`);
  }

  const fileName = (ext) => {
    const slug = state.text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().slice(0, 30).replace(/^-|-$/g, '');
    return `sticker-${slug || 'brat'}.${ext}`;
  };

  $('btnPng').addEventListener('click', async () => {
    await lastRender;
    download(await toBlob(canvas, 'image/png'), fileName('png'));
  });

  $('btnWebp').addEventListener('click', async () => {
    await lastRender;
    const blob = await webpBlob();
    if (blob) return download(blob, fileName('webp'));
    download(await toBlob(canvas, 'image/png'), fileName('png'));
    setStatus('Sin WebP en este navegador: bajado en PNG.');
  });

  $('btnShare').addEventListener('click', async () => {
    let blob = pngBlob;
    if (!blob) {
      await lastRender;
      blob = await toBlob(canvas, 'image/png');
    }
    const file = new File([blob], fileName('png'), { type: 'image/png' });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) {
      download(blob, file.name);
      return;
    }
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name !== 'AbortError') download(blob, file.name);
    }
  });

  $('btnCopy').addEventListener('click', async () => {
    try {
      // La promesa va dentro del ClipboardItem para que Safari acepte la copia.
      const png = lastRender.then(() => toBlob(canvas, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      setStatus('Copiado al portapapeles.');
    } catch {
      setStatus('Tu navegador no deja copiar imágenes; usa PNG.');
    }
  });

  $('btnSave').addEventListener('click', async () => {
    await lastRender;
    const ok = Gallery.add(canvas, state, items);
    setStatus(ok ? 'Guardado en "Míos" ⭐' : 'No queda sitio: borra algún guardado.');
    if (!document.querySelector('[data-panel="mios"]').hidden) openTab('mios');
  });

  async function openSaved(entry) {
    record();
    const restored = await Promise.all(entry.items.map(async (data) => {
      if (data.type !== 'image') return { ...data };
      try { return { ...data, image: await loadImage(data.src) }; } catch { return null; }
    }));
    state = sanitize(entry.state);
    items = restored.filter(Boolean);
    select(null);
    loadFont(state.font);
    syncFields();
    update();
    setStatus('Sticker cargado para editar.');
  }

  $('btnReset').addEventListener('click', () => {
    record();
    state = { ...DEFAULTS, text: '' };
    items = [];
    select(null);
    syncFields();
    update();
    startTyping();
  });

  /* ---------- Inicio ---------- */

  $('year').textContent = new Date().getFullYear();
  fitViewport();
  syncFields();
  record();
  update();
  loadFont(state.font);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
