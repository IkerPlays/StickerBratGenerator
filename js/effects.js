/* Efectos sobre el canvas. Reutilizan lienzos para no crear basura en cada fotograma. */
const Effects = (() => {
  function makeCanvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  }

  const pool = new Map();

  /* Lienzo auxiliar reutilizable, siempre limpio. */
  function scratch(name, size) {
    let c = pool.get(name);
    if (!c) {
      c = makeCanvas(size);
      pool.set(name, c);
    }
    const ctx = c.getContext('2d');
    if (c.width !== size) c.width = c.height = size;
    else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.filter = 'none';
      ctx.clearRect(0, 0, size, size);
    }
    return c;
  }

  /* Chrome, Edge y Firefox desenfocan con la GPU; Safari todavía no. */
  const nativeBlur = (() => {
    const ctx = makeCanvas(1).getContext('2d');
    if (!('filter' in ctx)) return false;
    ctx.filter = 'blur(1px)';
    return ctx.filter === 'blur(1px)';
  })();

  let bufferA = null;
  let bufferB = null;

  /* Media móvil en una dirección (RGBA, bordes repetidos). */
  function boxPass(src, dst, size, radius, horizontal) {
    const inv = 1 / (radius * 2 + 1);
    const step = horizontal ? 4 : size * 4;
    const lineStep = horizontal ? size * 4 : 4;
    const last = size - 1;
    for (let line = 0; line < size; line++) {
      for (let ch = 0; ch < 4; ch++) {
        const base = line * lineStep + ch;
        let sum = src[base] * radius;
        for (let i = 0; i <= radius; i++) sum += src[base + Math.min(last, i) * step];
        for (let i = 0; i < size; i++) {
          dst[base + i * step] = sum * inv;
          const add = i + radius + 1;
          const sub = i - radius;
          sum += src[base + (add > last ? last : add) * step] - src[base + (sub < 0 ? 0 : sub) * step];
        }
      }
    }
  }

  /* Desenfoque por software: tres pasadas de caja sobre color premultiplicado. */
  function softwareBlur(canvas, radius) {
    const size = canvas.width;
    const ctx = canvas.getContext('2d');
    const image = ctx.getImageData(0, 0, size, size);
    const px = image.data;
    if (!bufferA || bufferA.length !== px.length) {
      bufferA = new Uint8ClampedArray(px.length);
      bufferB = new Uint8ClampedArray(px.length);
    }
    const a = bufferA;
    for (let i = 0; i < px.length; i += 4) {
      const alpha = px[i + 3];
      if (alpha === 255) {
        a[i] = px[i];
        a[i + 1] = px[i + 1];
        a[i + 2] = px[i + 2];
      } else {
        a[i] = (px[i] * alpha) / 255;
        a[i + 1] = (px[i + 1] * alpha) / 255;
        a[i + 2] = (px[i + 2] * alpha) / 255;
      }
      a[i + 3] = alpha;
    }
    for (let n = 0; n < 3; n++) {
      boxPass(a, bufferB, size, radius, true);
      boxPass(bufferB, a, size, radius, false);
    }
    for (let i = 0; i < px.length; i += 4) {
      const alpha = a[i + 3];
      const k = alpha === 255 || !alpha ? 1 : 255 / alpha;
      px[i] = a[i] * k;
      px[i + 1] = a[i + 1] * k;
      px[i + 2] = a[i + 2] * k;
      px[i + 3] = alpha;
    }
    ctx.putImageData(image, 0, 0);
  }

  function blur(canvas, amount, opaque) {
    if (amount <= 0) return;
    if (!nativeBlur) {
      softwareBlur(canvas, Math.max(1, Math.round(amount)));
      return;
    }
    const size = canvas.width;
    const copy = scratch('blur', size);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    const ctx = canvas.getContext('2d');
    ctx.save();
    // Con fondo opaco se deja debajo el original para que los bordes no se transparenten.
    if (!opaque) ctx.clearRect(0, 0, size, size);
    ctx.filter = `blur(${Math.sqrt(amount * (amount + 1))}px)`;
    ctx.drawImage(copy, 0, 0);
    ctx.restore();
  }

  /* Reduce y vuelve a ampliar: suave = baja resolución, sin suavizado = píxeles. */
  function resample(canvas, factor, smooth) {
    if (factor <= 1) return;
    const size = canvas.width;
    const small = scratch(smooth ? 'lowres' : 'pixel', Math.max(8, Math.round(size / factor)));
    const sctx = small.getContext('2d');
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'medium';
    sctx.drawImage(canvas, 0, 0, small.width, small.height);

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = smooth;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, size, size);
    ctx.restore();
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  /* Recomprime en JPEG de mala calidad, conservando la transparencia. */
  async function fry(canvas, level) {
    if (!level) return;
    const size = canvas.width;
    const original = scratch('fry-alpha', size);
    original.getContext('2d').drawImage(canvas, 0, 0);

    // Comprimir una copia más pequeña hace que los artefactos se noten más.
    const flat = scratch('fry', Math.round(size / (1 + level * 0.12)));
    const fctx = flat.getContext('2d');
    fctx.fillStyle = '#fff';
    fctx.fillRect(0, 0, flat.width, flat.height);
    fctx.drawImage(canvas, 0, 0, flat.width, flat.height);
    const img = await loadImage(flat.toDataURL('image/jpeg', Math.max(0.01, 0.3 - level * 0.029)));

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(original, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* Contorno alrededor de todo lo dibujado (para stickers transparentes). */
  function outline(canvas, width, color) {
    if (!width) return canvas;
    const size = canvas.width;
    const silhouette = scratch('silhouette', size);
    const sctx = silhouette.getContext('2d');
    sctx.drawImage(canvas, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, size, size);

    const out = scratch('outline', size);
    const octx = out.getContext('2d');
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      octx.drawImage(silhouette, Math.cos(angle) * width, Math.sin(angle) * width);
    }
    octx.drawImage(canvas, 0, 0);
    return out;
  }

  return { makeCanvas, blur, resample, fry, outline };
})();
