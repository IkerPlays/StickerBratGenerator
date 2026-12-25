/* Detección de voz: dónde suena algo, y cuándo debe salir cada palabra. */
const Voice = (() => {
  const FRAME = 0.02; // segundos

  /* Tramos con sonido, ignorando el ruido de fondo. */
  function segments(data, rate) {
    const size = Math.max(1, Math.round(rate * FRAME));
    const levels = [];
    for (let i = 0; i < data.length; i += size) {
      const end = Math.min(data.length, i + size);
      let sum = 0;
      for (let j = i; j < end; j++) sum += data[j] * data[j];
      levels.push(Math.sqrt(sum / (end - i)));
    }
    if (!levels.length) return [];
    const sorted = [...levels].sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.1)];
    const top = sorted[Math.floor(sorted.length * 0.95)];
    if (top < 0.004) return []; // silencio
    // El umbral sube con el ruido, pero nunca tanto como para tapar la voz.
    const threshold = Math.max(0.004, Math.min(top * 0.5, Math.max(floor * 2.5, top * 0.1)));

    const found = [];
    levels.forEach((level, i) => {
      if (level < threshold) return;
      const start = i * FRAME;
      const last = found[found.length - 1];
      if (last && start - last.end < 0.2) last.end = start + FRAME;
      else found.push({ start, end: start + FRAME });
    });
    const total = data.length / rate;
    return found.filter((s) => s.end - s.start >= 0.06)
      .map((s) => ({ start: Math.max(0, s.start - 0.04), end: Math.min(total, s.end + 0.06) }));
  }

  const letters = (word) => (word.match(/[\p{L}\p{N}]/gu) || []).length;

  /* Sin marcas: reparte las palabras por los tramos con voz según su longitud. */
  function spread(words, voiced, length) {
    const parts = voiced.length ? voiced : [{ start: 0, end: length }];
    const speech = parts.reduce((sum, s) => sum + (s.end - s.start), 0);
    const weights = words.map((w) => letters(w) + 1);
    const total = weights.reduce((a, b) => a + b, 0);
    let before = 0;
    return weights.map((weight) => {
      let at = (before / total) * speech;
      before += weight;
      for (const s of parts) {
        const d = s.end - s.start;
        if (at < d - 1e-6) return s.start + at;
        at -= d;
      }
      return parts[parts.length - 1].end;
    });
  }

  /* Con marcas (de Whisper o a toques): se adaptan al número de palabras del sticker. */
  function fit(count, marks, length) {
    return Array.from({ length: count }, (_, i) => {
      const at = (i * marks.length) / count;
      const k = Math.floor(at);
      const next = k + 1 < marks.length ? marks[k + 1] : Math.min(length, marks[k] + 0.4);
      return marks[k] + (next - marks[k]) * (at - k);
    });
  }

  /* Segundo (dentro del recorte) en el que aparece cada palabra del sticker. */
  function times(text, clip) {
    const tokens = text.split(/\s+/).filter(Boolean);
    const spoken = tokens.filter((t) => letters(t));
    const end = clip.start + clip.length;
    const marks = (clip.marks || []).filter((m) => m >= clip.start - 0.15 && m < end)
      .map((m) => Math.max(0, m - clip.start));
    let base;
    if (marks.length) {
      base = fit(spoken.length, marks, clip.length);
    } else {
      const { buffer } = clip;
      const rate = buffer.sampleRate;
      const cut = buffer.getChannelData(0).subarray(Math.floor(clip.start * rate), Math.floor(end * rate));
      base = spread(spoken, segments(cut, rate), clip.length);
    }
    // Los emojis sueltos salen junto a la palabra anterior.
    let i = 0;
    return tokens.map((t) => (letters(t) ? base[i++] : base[Math.max(0, i - 1)] || 0));
  }

  /* Whisper suele marcar un poco tarde: cada marca se pega al arranque de voz más cercano. */
  function snap(marks, voiced) {
    const used = new Set();
    return marks.map((mark) => {
      let best = null;
      for (const s of voiced) {
        const gap = Math.abs(s.start - mark);
        if (gap <= 0.4 && !used.has(s) && (!best || gap < Math.abs(best.start - mark))) best = s;
      }
      if (!best) return mark;
      used.add(best);
      return best.start;
    });
  }

  return { segments, times, snap };
})();
