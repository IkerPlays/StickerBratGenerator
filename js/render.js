/* Maquetación del texto y dibujado del sticker (512x512). */
const Renderer = (() => {
  const SIZE = 512;
  const EMOJI_SCALE = 1.4; // líneas formadas solo por emojis
  const FONT = 'Arimo, Arial, "Liberation Sans", Helvetica, sans-serif';
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

  const segmenter = window.Intl && Intl.Segmenter ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;
  const graphemes = (s) => (segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s));
  const isEmoji = (g) => EMOJI_RE.test(g) && !/^[©®™]$/.test(g);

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
    run.emoji ? `${px}px ${EMOJI_FONT}` : `${state.bold ? 700 : 400} ${px}px ${FONT}`;

  /* Ancho de una palabra con letra de 100px. */
  function measureWord(ctx, word, state) {
    const parts = runs(word);
    let width = 0;
    for (const run of parts) {
      ctx.font = fontFor(run, 100, state);
      run.width = ctx.measureText(run.text).width * (run.emoji ? 1 : state.condense / 100);
      width += run.width;
    }
    return { parts, width, emojiOnly: parts.every((r) => r.emoji) };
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
        if (current.length && width + space + w > maxWidth) {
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
    if (state.lowercase) text = text.toLocaleLowerCase('es');
    if (!text) return null;
    const paragraphs = text.split('\n').map((p) => p.split(/\s+/).filter(Boolean).map((w) => measureWord(ctx, w, state)));
    const max = SIZE - state.margin * 2;
    let low = 4;
    let high = 420;
    for (let i = 0; i < 14; i++) {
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

  function drawText(ctx, state) {
    const result = layout(ctx, state);
    if (!result) return;
    const { margin, align, valign } = state;
    const max = SIZE - margin * 2;
    let y = margin;
    if (valign === 'middle') y = margin + (max - result.height) / 2;
    if (valign === 'bottom') y = SIZE - margin - result.height;

    ctx.fillStyle = state.color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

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
        for (const run of word.parts) {
          ctx.font = fontFor(run, px, state);
          ctx.save();
          ctx.translate(x, middle + (run.emoji ? px * 0.04 : 0));
          if (!run.emoji) ctx.scale(state.condense / 100, 1);
          ctx.fillText(run.text, 0, 0);
          ctx.restore();
          x += run.width * k;
        }
        x += gap;
      }
      y += line.height;
    }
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

  async function render(state, items) {
    let content = Effects.makeCanvas(SIZE, SIZE);
    const cctx = content.getContext('2d');
    if (state.mirror) {
      cctx.save();
      cctx.translate(SIZE, 0);
      cctx.scale(-1, 1);
      drawText(cctx, state);
      cctx.restore();
    } else {
      drawText(cctx, state);
    }
    drawItems(cctx, items);
    content = Effects.outline(content, state.outline, '#fff');

    const out = Effects.makeCanvas(SIZE, SIZE);
    const ctx = out.getContext('2d', { willReadFrequently: true });
    if (!state.transparent) {
      ctx.fillStyle = state.bg;
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
    ctx.drawImage(content, 0, 0);

    Effects.resample(out, state.lowres, true);
    Effects.blur(out, state.blur);
    Effects.resample(out, state.pixel, false);
    await Effects.fry(out, state.fry);
    return out;
  }

  return { SIZE, render, itemBox, graphemes };
})();
