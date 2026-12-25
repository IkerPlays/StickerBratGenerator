(() => {
  const STORAGE_KEY = 'stickerbrat.v1';
  const MAX_BYTES = 100 * 1024; // límite de WhatsApp para stickers estáticos

  const DEFAULTS = {
    text: 'pasame la tarea 🥰',
    bg: '#ffffff', color: '#000000', transparent: false, outline: 0,
    blur: 2, lowres: 1.6, pixel: 1, fry: 0,
    align: 'justify', valign: 'middle', scale: 100, condense: 78, leading: 100, margin: 26,
    lowercase: false, bold: false, mirror: false,
  };

  const BASE_STYLE = { bg: '#ffffff', color: '#000000', transparent: false, outline: 0, blur: 2, lowres: 1.6, pixel: 1, fry: 0 };
  const PRESETS = {
    clasico: {},
    brat: { bg: '#8ace00', blur: 2, lowres: 2.2 },
    negro: { bg: '#000000', color: '#ffffff' },
    pixel: { blur: 0, lowres: 1, pixel: 6 },
    frito: { blur: 1, lowres: 2.6, fry: 9 },
    transparente: { transparent: true, outline: 10, blur: 1, lowres: 1.3 },
  };

  const EMOJIS = {
    '😀': '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👻 👽 🤖 🫠 🫡 🫢 🫣 🥹',
    '👍': '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 💅 🤳 💪 👀 👁️ 👄 🫦 🧠 🗣️ 👤 🤷 🤦 🙋 💁 🙅 🙆 🏃 💃 🕺',
    '❤️': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ✨ ⭐ 🌟 💫 💥 💢 💦 💨 🔥 💯 ✅ ❌ ❓ ❗ ‼️ ⁉️ 💤 🎵 🎶 ⚠️ 🚫 🆗 🆒',
    '🐱': '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦅 🦉 🐺 🐴 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🦀 🐠 🐬 🐳 🦈 🐊 🌸 🌹 🌻 🌵 🍀 🌈 ☀️ 🌙 ⚡ ❄️',
    '🎮': '🍎 🍌 🍓 🍑 🍒 🥑 🌶️ 🍕 🍔 🍟 🌮 🍿 🍩 🍪 🎂 🍫 🍭 ☕ 🧉 🥤 🍺 🎮 🕹️ 👾 🎲 🎯 ⚽ 🏀 🎸 🎤 🎧 🎬 📸 💻 📱 📚 ✏️ 🎒 💸 💎 👑 🎀 🎉 🎁 🎄 🎅 🚗 ✈️ 🚀 🏠',
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $('canvas');
  const overlay = $('overlay');
  const textArea = $('text');
  const fields = document.querySelectorAll('[data-key]');

  let state = loadState();
  let items = [];
  let selected = null;
  let emojiMode = null;
  let category = Object.keys(EMOJIS)[0];
  let drawing = false;
  let dirty = false;
  let lastRender = Promise.resolve();

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const out = { ...DEFAULTS };
      for (const key of Object.keys(DEFAULTS)) {
        if (saved && typeof saved[key] === typeof DEFAULTS[key]) out[key] = saved[key];
      }
      return out;
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* sin almacenamiento */ }
  }

  const setStatus = (message) => { $('status').textContent = message; };

  /* ---------- Dibujado ---------- */

  function update() {
    dirty = true;
    saveState();
    drawOverlay();
    if (!drawing) lastRender = loop();
    return lastRender;
  }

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

  /* ---------- Controles ---------- */

  function syncFields() {
    textArea.value = state.text;
    for (const field of fields) {
      const value = state[field.dataset.key];
      if (field.type === 'checkbox') field.checked = value;
      else field.value = value;
      showValue(field);
    }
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

  textArea.addEventListener('input', () => {
    state.text = textArea.value;
    update();
  });

  document.querySelectorAll('[data-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      Object.assign(state, BASE_STYLE, PRESETS[button.dataset.preset]);
      syncFields();
      update();
    });
  });

  $('btnReset').addEventListener('click', () => {
    state = { ...DEFAULTS };
    items = [];
    select(null);
    syncFields();
    update();
  });

  /* ---------- Emojis ---------- */

  function fillGrid() {
    $('emojiGrid').replaceChildren(...EMOJIS[category].split(' ').map((char) => {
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

  function openEmojis(mode) {
    emojiMode = emojiMode === mode ? null : mode;
    $('emojiPanel').hidden = !emojiMode;
    $('btnEmojiText').setAttribute('aria-expanded', emojiMode === 'text');
    $('btnEmojiFree').setAttribute('aria-expanded', emojiMode === 'free');
    if (emojiMode) fillGrid();
  }

  $('btnEmojiText').addEventListener('click', () => openEmojis('text'));
  $('btnEmojiFree').addEventListener('click', () => openEmojis('free'));

  function pickEmoji(char) {
    if (emojiMode === 'free') {
      addItem({ type: 'emoji', char, size: 130 });
      openEmojis('free');
      return;
    }
    // Sin focus() para que en el móvil no se abra el teclado con cada emoji.
    const { selectionStart, selectionEnd } = textArea;
    textArea.setRangeText(char, selectionStart, selectionEnd, 'end');
    state.text = textArea.value;
    update();
  }

  /* ---------- Elementos sueltos ---------- */

  function addItem(data) {
    const offset = (items.length % 5) * 24;
    const item = { x: 370 - offset, y: 370 - offset, rot: 0, ...data };
    items.push(item);
    select(item);
    update();
  }

  function select(item) {
    selected = item;
    $('itemCard').hidden = !item;
    if (item) {
      $('itemSize').value = item.size;
      $('itemRot').value = item.rot;
    }
    drawOverlay();
  }

  $('itemSize').addEventListener('input', (e) => { selected.size = Number(e.target.value); update(); });
  $('itemRot').addEventListener('input', (e) => { selected.rot = Number(e.target.value); update(); });
  $('btnDelete').addEventListener('click', () => {
    items = items.filter((i) => i !== selected);
    select(null);
    update();
  });
  $('btnFront').addEventListener('click', () => {
    items = [...items.filter((i) => i !== selected), selected];
    update();
  });

  $('imageInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      addItem({ type: 'image', image, size: 220 });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setStatus('No se ha podido abrir esa imagen.');
    };
    image.src = url;
  });

  /* ---------- Arrastrar ---------- */

  let drag = null;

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

  overlay.addEventListener('pointerdown', (event) => {
    const p = point(event);
    const item = hit(p);
    select(item);
    if (!item) return;
    drag = { item, dx: item.x - p.x, dy: item.y - p.y };
    overlay.setPointerCapture(event.pointerId);
    overlay.classList.add('dragging');
  });

  // Evita que la página haga scroll al arrastrar un elemento con el dedo.
  overlay.addEventListener('touchstart', (event) => {
    if (hit(point(event.touches[0]))) event.preventDefault();
  }, { passive: false });

  overlay.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const p = point(event);
    drag.item.x = Math.min(Renderer.SIZE, Math.max(0, p.x + drag.dx));
    drag.item.y = Math.min(Renderer.SIZE, Math.max(0, p.y + drag.dy));
    update();
  });

  const endDrag = () => { drag = null; overlay.classList.remove('dragging'); };
  overlay.addEventListener('pointerup', endDrag);
  overlay.addEventListener('pointercancel', endDrag);

  /* ---------- Exportar ---------- */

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
    const slug = state.text.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 30);
    return `sticker-${slug.replace(/-$/, '') || 'brat'}.${ext}`;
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
    setStatus('Este navegador no crea WebP: te lo he bajado en PNG, que también sirve.');
  });

  /* Compartir en PNG: las galerías y WhatsApp lo admiten en todos los móviles.
     El archivo se prepara antes del clic porque Safari exige compartir al momento. */
  $('btnShare').addEventListener('click', async () => {
    await lastRender;
    const blob = await toBlob(canvas, 'image/png');
    const file = new File([blob], fileName('png'), { type: 'image/png' });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) {
      download(blob, file.name);
      return;
    }
    try {
      await navigator.share({ files: [file] });
      setStatus('');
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
      setStatus('Tu navegador no deja copiar imágenes; usa Descargar.');
    }
  });

  /* ---------- Inicio ---------- */

  $('year').textContent = new Date().getFullYear();
  syncFields();
  update();
  if (document.fonts) {
    Promise.all([document.fonts.load('400 100px Arimo'), document.fonts.load('700 100px Arimo')])
      .then(update)
      .catch(() => {});
  }
})();
