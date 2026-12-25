/* Efectos sobre el canvas. No usan ctx.filter porque Safari/iOS no lo soporta. */
const Effects = (() => {
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /* Media móvil en una dirección (RGBA premultiplicado, bordes repetidos). */
  function boxPass(src, dst, size, radius, horizontal) {
    const div = radius * 2 + 1;
    const step = horizontal ? 4 : size * 4;
    const lineStep = horizontal ? size * 4 : 4;
    for (let line = 0; line < size; line++) {
      const start = line * lineStep;
      for (let ch = 0; ch < 4; ch++) {
        const base = start + ch;
        let sum = 0;
        for (let i = -radius; i <= radius; i++) {
          sum += src[base + Math.min(size - 1, Math.max(0, i)) * step];
        }
        for (let i = 0; i < size; i++) {
          dst[base + i * step] = sum / div;
          sum += src[base + Math.min(size - 1, i + radius + 1) * step]
               - src[base + Math.max(0, i - radius) * step];
        }
      }
    }
  }

  /* Tres pasadas de caja ≈ desenfoque gaussiano. El canvas debe ser cuadrado. */
  function blur(canvas, amount) {
    const radius = Math.round(amount);
    const extra = amount > 0 && radius === 0 ? 1 : radius;
    if (!extra) return;
    const size = canvas.width;
    const ctx = canvas.getContext('2d');
    const image = ctx.getImageData(0, 0, size, size);
    const px = image.data;
    const a = new Float32Array(px.length);
    const b = new Float32Array(px.length);

    for (let i = 0; i < px.length; i += 4) {
      const alpha = px[i + 3] / 255;
      a[i] = px[i] * alpha;
      a[i + 1] = px[i + 1] * alpha;
      a[i + 2] = px[i + 2] * alpha;
      a[i + 3] = px[i + 3];
    }
    for (let n = 0; n < 3; n++) {
      boxPass(a, b, size, extra, true);
      boxPass(b, a, size, extra, false);
    }
    for (let i = 0; i < px.length; i += 4) {
      const alpha = a[i + 3] / 255;
      px[i] = alpha ? a[i] / alpha : 0;
      px[i + 1] = alpha ? a[i + 1] / alpha : 0;
      px[i + 2] = alpha ? a[i + 2] / alpha : 0;
      px[i + 3] = a[i + 3];
    }
    ctx.putImageData(image, 0, 0);
  }

  /* Reduce y vuelve a ampliar: suave = baja resolución, sin suavizado = píxeles. */
  function resample(canvas, factor, smooth) {
    if (factor <= 1) return;
    const size = canvas.width;
    const small = makeCanvas(Math.max(8, Math.round(size / factor)), Math.max(8, Math.round(size / factor)));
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
    const original = makeCanvas(size, size);
    original.getContext('2d').drawImage(canvas, 0, 0);

    const flat = makeCanvas(size, size);
    const fctx = flat.getContext('2d');
    // Comprimir una copia más pequeña hace que los artefactos se noten más.
    flat.width = flat.height = Math.round(size / (1 + level * 0.12));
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
    const silhouette = makeCanvas(size, size);
    const sctx = silhouette.getContext('2d');
    sctx.drawImage(canvas, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, size, size);

    const out = makeCanvas(size, size);
    const octx = out.getContext('2d');
    for (let i = 0; i < 32; i++) {
      const angle = (i / 32) * Math.PI * 2;
      octx.drawImage(silhouette, Math.cos(angle) * width, Math.sin(angle) * width);
    }
    octx.drawImage(canvas, 0, 0);
    return out;
  }

  return { makeCanvas, blur, resample, fry, outline };
})();
