/* Maquetación del texto y dibujado del sticker (512x512). */
const Renderer = (() => {
  const SIZE = 512;
  const EMOJI_SCALE = 1.4; // líneas formadas solo por emojis
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

  const FONTS = {
    arial: { name: 'Brat', family: 'Arimo, Arial, "Liberation Sans", Helvetica, sans-serif', load: 'Arimo' },
    impact: { name: 'Meme', family: 'Anton, Impact, "Arial Black", sans-serif', load: 'Anton' },
    serif: { name: 'Clásica', family: 'Tinos, "Times New Roman", serif', load: 'Tinos' },
    comic: { name: 'Cómic', family: '"Comic Neue", "Comic Sans MS", cursive', load: 'Comic Neue' },
    hand: { name: 'A mano', family: 'Caveat, cursive', load: 'Caveat' },
    mono: { name: 'Máquina', family: '"Courier Prime", "Courier New", monospace', load: 'Courier Prime' },
  };

  const segmenter = window.Intl && Intl.Segmenter ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;
  const graphemes = (s) => (segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s));
  const isEmoji = (g) => EMOJI_RE.test(g) && !/^[©®™]$/.test(g);

  const measureCache = new Map();
  const textCanvas = Effects.makeCanvas(SIZE);
  const moved = Effects.makeCanvas(SIZE);
  const content = Effects.makeCanvas(SIZE);
  const output = Effects.makeCanvas(SIZE);
  let textKey = '';
  let queue = Promise.resolve();

  /* Hay que llamarlo cuando termina de cargar una fuente. */
  function clearCache() {
    measureCache.clear();
    textKey = '';
  }

  /* Divide una palabra en tramos de texto y de emoji (los emojis no se estrechan). */
  function runs(word) {
    const out = [];
    for (const g of graphemes(word)) {
      const emoji = isEmoji(g);
      const last = out[out.length - 1];
      if (last && !emoji && !last.emoji) last.text += g;
      else out.push({ text: g, emoji });
    }
    return out;
  }

  const fontFor = (run, px, state) =>
    run.emoji ? `${px}px ${EMOJI_FONT}` : `${state.bold ? 700 : 400} ${px}px ${(FONTS[state.font] || FONTS.arial).family}`;

  /* Ancho de una palabra con letra de 100px. */
  function measureWord(ctx, word, state) {
    const key = `${state.font}|${state.bold}|${state.condense}|${word}`;
    let result = measureCache.get(key);
    if (result) return result;
    const parts = runs(word);
    let width = 0;
    for (const run of parts) {
      ctx.font = fontFor(run, 100, state);
      run.width = ctx.measureText(run.text).width * (run.emoji ? 1 : state.condense / 100);
      width += run.width;
    }
    result = { parts, width, emojiOnly: parts.every((r) => r.emoji) };
    if (measureCache.size > 2000) measureCache.clear();
    measureCache.set(key, result);
    return result;
  }

  /* Reparte las palabras en líneas para un tamaño de letra dado. */
  function wrap(paragraphs, size, maxWidth, state) {
    const k = size / 100;
    const space = 27 * (state.condense / 100) * k;
    const lines = [];
    let height = 0;
    let fits = true;

    const push = (words) => {
      const emojiOnly = words.length > 0 && words.every((w) => w.emojiOnly);
      let scale = emojiOnly ? EMOJI_SCALE : 1;
      const width = words.reduce((sum, w) => sum + w.width, 0) * k * scale + space * Math.max(0, words.length - 1);
      if (emojiOnly && width > maxWidth) scale *= maxWidth / width;
      const lineHeight = size * scale * (state.leading / 100);
      lines.push({ words, scale, height: lineHeight });
      height += lineHeight;
    };

    for (const words of paragraphs) {
      let current = [];
      let width = 0;
      for (const word of words) {
        const w = word.width * k;
        if (w > maxWidth + 0.5) fits = false;
        if (current.length && (state.oneWord || width + space + w > maxWidth)) {
          push(current);
          current = [];
          width = 0;
        }
        width += (current.length ? space : 0) + w;
        current.push(word);
      }
      push(current);
    }
    return { lines, height, fits, size, space };
  }

  /* Busca la letra más grande con la que todo cabe en el cuadrado. */
  function layout(ctx, state) {
    let text = state.text.replace(/\s+$/, '');
    if (state.textCase === 'lower') text = text.toLocaleLowerCase('es');
    if (state.textCase === 'upper') text = text.toLocaleUpperCase('es');
    if (!text) return null;
    const paragraphs = text.split('\n').map((p) => p.split(/\s+/).filter(Boolean).map((w) => measureWord(ctx, w, state)));
    const max = SIZE - state.margin * 2;
    let low = 4;
    let high = 420;
    while (high - low > 0.5) {
      const mid = (low + high) / 2;
      const result = wrap(paragraphs, mid, max, state);
      if (result.fits && result.height <= max) low = mid;
      else high = mid;
    }
    // Al reducir el tamaño se mantiene el mismo reparto de líneas, así el texto no salta.
    const best = wrap(paragraphs, low, max, state);
    const k = state.scale / 100;
    best.size *= k;
    best.space *= k;
    best.height *= k;
    best.lines.forEach((l) => { l.height *= k; });
    return best;
  }

  function drawText(ctx, state, reveal, shown) {
    const result = layout(ctx, state);
    if (!result) return;
    const { margin, align, valign } = state;
    const max = SIZE - margin * 2;
    let y = margin;
    if (valign === 'middle') y = margin + (max - result.height) / 2;
    if (valign === 'bottom') y = SIZE - margin - result.height;

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';

    const total = result.lines.reduce((sum, l) => sum + l.words.length, 0);
    // Las dos últimas "casillas" dejan la frase completa un momento antes de repetir.
    let left = reveal >= 1 ? total : Math.min(total, Math.floor(reveal * (total + 2)) + 1);
    if (shown !== null) left = shown; // sincronizado con la voz

    for (const line of result.lines) {
      const px = result.size * line.scale;
      const k = px / 100;
      const wordsWidth = line.words.reduce((sum, w) => sum + w.width * k, 0);
      const count = line.words.length;
      let gap = result.space;
      let x = margin;
      const free = max - wordsWidth - gap * Math.max(0, count - 1);
      if (align === 'justify' && count > 1) gap = (max - wordsWidth) / (count - 1);
      else if (align === 'center') x += free / 2;
      else if (align === 'right') x += free;

      const middle = y + line.height / 2;
      for (const word of line.words) {
        if (left-- <= 0) return;
        for (const run of word.parts) {
          ctx.font = fontFor(run, px, state);
          ctx.save();
          ctx.translate(x, middle + (run.emoji ? px * 0.04 : 0));
          if (!run.emoji) ctx.scale(state.condense / 100, 1);
          if (state.stroke && !run.emoji) {
            ctx.strokeStyle = state.strokeColor;
            ctx.lineWidth = (px * state.stroke) / 60;
            ctx.strokeText(run.text, 0, 0);
          }
          ctx.fillStyle = state.color;
          ctx.fillText(run.text, 0, 0);
          ctx.restore();
          x += run.width * k;
        }
        x += gap;
      }
      y += line.height;
    }
  }

  /* El texto solo se vuelve a maquetar si cambia algo que le afecte. */
  function updateTextLayer(state, reveal, shown) {
    const key = JSON.stringify([state.text, state.textCase, state.font, state.bold, state.condense, state.leading,
      state.margin, state.scale, state.align, state.valign, state.oneWord, state.color, state.stroke,
      state.strokeColor, state.mirror, reveal, shown]);
    if (key === textKey) return;
    textKey = key;
    const ctx = textCanvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (state.mirror) ctx.setTransform(-1, 0, 0, 1, SIZE, 0);
    drawText(ctx, state, reveal, shown);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* Medidas de un elemento suelto (emoji o imagen), centradas en su posición. */
  function itemBox(item) {
    if (item.type === 'emoji') return { w: item.size * 1.15, h: item.size * 1.15 };
    const ratio = item.image.width / item.image.height;
    return ratio >= 1 ? { w: item.size, h: item.size / ratio } : { w: item.size * ratio, h: item.size };
  }

  function drawItems(ctx, items) {
    for (const item of items) {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate((item.rot * Math.PI) / 180);
      if (item.type === 'emoji') {
        ctx.font = `${item.size}px ${EMOJI_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000';
        ctx.fillText(item.char, 0, item.size * 0.04);
      } else {
        const { w, h } = itemBox(item);
        ctx.drawImage(item.image, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
    }
  }

  /* Coloca el contenido según el fotograma de la animación. */
  function transform(layer, f) {
    const ctx = moved.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (!f.visible) return moved;
    const offsets = f.wrap ? [0, SIZE] : [0];
    for (const offset of offsets) {
      ctx.save();
      ctx.translate(SIZE / 2 + f.x + offset, SIZE / 2 + f.y);
      ctx.rotate((f.rot * Math.PI) / 180);
      ctx.scale(f.sx, f.sy);
      ctx.drawImage(layer, -SIZE / 2, -SIZE / 2);
      ctx.restore();
    }
    return moved;
  }

  async function draw(state, items, target, time, shown) {
    const f = time === null || state.anim === 'none' ? null
      : Animation.frame(state.anim, time, state.speed, state.intensity);
    let reveal = 1;
    if (f) {
      // Se cuantiza para no volver a maquetar en cada fotograma.
      reveal = state.anim === 'words' ? Math.floor(f.reveal * 60) / 60 : 1;
    }
    updateTextLayer(state, reveal, shown);
    const cctx = content.getContext('2d');
    cctx.clearRect(0, 0, SIZE, SIZE);
    cctx.drawImage(textCanvas, 0, 0);
    drawItems(cctx, items);
    let layer = Effects.outline(content, state.outline, '#fff');
    if (f) layer = transform(layer, f);

    const ctx = output.getContext('2d');
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (!state.transparent) {
      ctx.fillStyle = state.bg;
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
    ctx.drawImage(layer, 0, 0);

    Effects.resample(output, state.lowres, true);
    Effects.blur(output, state.blur + (f ? f.blur : 0), !state.transparent);
    Effects.resample(output, state.pixel, false);
    await Effects.fry(output, state.fry);

    const out = target.getContext('2d');
    out.clearRect(0, 0, SIZE, SIZE);
    out.drawImage(output, 0, 0);
  }

  /* Dibuja en target. time = null para el sticker quieto, o 0..1 dentro de la animación.
     shown = cuántas palabras se ven (null = las que toquen).
     Los render van en cola porque comparten lienzos. */
  function render(state, items, target, time = null, shown = null) {
    const job = queue.then(() => draw(state, items, target, time, shown));
    queue = job.catch(() => {});
    return job;
  }

  return { SIZE, FONTS, render, itemBox, clearCache };
})();
