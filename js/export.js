/* Ventana de exportar: genera el archivo y luego deja compartirlo o descargarlo. */
const Exporter = (() => {
  const $ = (id) => document.getElementById(id);
  const MAX_STATIC = 100 * 1024;
  const FPS = 15;
  let current = null; // { file, url }
  let job = null; // { state, items }
  let busy = false;

  const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  const note = (message) => { $('exportNote').textContent = message; };
  const nextTick = () => new Promise((resolve) => setTimeout(resolve));

  const fileName = (ext) => {
    const slug = job.state.text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().slice(0, 30).replace(/^-|-$/g, '');
    return `sticker-${slug || 'brat'}.${ext}`;
  };

  const synced = (state) => !!(state.sync && Sound.get());
  const moving = (state) => state.anim !== 'none' || synced(state);

  /* Duración de una vuelta: la del sonido si lo hay (con un respiro al final para leer). */
  const seconds = (state) => {
    const clip = Sound.get();
    if (!clip) return state.duration;
    return Math.max(1, synced(state) ? Math.min(Sound.MAX, clip.length + 0.6) : clip.length);
  };

  /* Cuántas palabras se ven en el segundo t; null si no va sincronizado. */
  let cache = { key: '', times: [] };
  function shownAt(state, t) {
    if (!synced(state)) return null;
    const clip = Sound.get();
    const key = JSON.stringify([state.text, clip.start, clip.length, clip.marks]);
    if (cache.key !== key || cache.buffer !== clip.buffer) {
      cache = { key, buffer: clip.buffer, times: Voice.times(state.text, clip) };
    }
    return cache.times.filter((at) => at <= t + 0.02).length;
  }

  async function still(type) {
    const canvas = Effects.makeCanvas(Renderer.SIZE);
    await Renderer.render(job.state, job.items, canvas);
    if (type === 'image/png') return { blob: await toBlob(canvas, type), ext: 'png' };
    for (const quality of [1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.1]) {
      const blob = await toBlob(canvas, type, quality);
      if (!blob || blob.type !== type) break;
      if (blob.size <= MAX_STATIC) return { blob, ext: 'webp' };
    }
    note('Este navegador no crea WebP: te lo doy en PNG.');
    return { blob: await toBlob(canvas, 'image/png'), ext: 'png' };
  }

  async function frames(total, fps, onFrame) {
    const canvas = Effects.makeCanvas(Renderer.SIZE);
    const count = Math.round(total * fps);
    for (let i = 0; i < count; i++) {
      await Renderer.render(job.state, job.items, canvas, i / count, shownAt(job.state, (i / count) * total));
      await onFrame(canvas, i, count);
      note(`Preparando fotogramas… ${i + 1}/${count}`);
      if (i % 3 === 0) await nextTick();
    }
    return count;
  }

  async function gif() {
    const { GIFEncoder, quantize, applyPalette } = await import('../vendor/gifenc.js');
    const total = seconds(job.state);
    const clear = job.state.transparent;
    const format = clear ? 'rgba4444' : 'rgb565';
    const data = [];
    await frames(total, FPS, (canvas) => {
      data.push(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data);
    });

    // Una paleta común sacada de varios fotogramas evita parpadeos de color.
    const picks = data.filter((_, i) => i % Math.ceil(data.length / 8) === 0);
    const sample = new Uint8ClampedArray(picks.length * data[0].length);
    picks.forEach((d, i) => sample.set(d, i * d.length));
    const palette = quantize(sample, 256, { format, oneBitAlpha: clear });
    const hole = clear ? palette.findIndex((c) => c[3] === 0) : -1;

    const encoder = GIFEncoder();
    const delay = Math.round((total * 1000) / data.length);
    for (let i = 0; i < data.length; i++) {
      encoder.writeFrame(applyPalette(data[i], palette, format), Renderer.SIZE, Renderer.SIZE, {
        palette: i === 0 ? palette : undefined,
        delay,
        transparent: hole >= 0,
        transparentIndex: Math.max(0, hole),
        dispose: hole >= 0 ? 2 : -1,
      });
      note(`Montando GIF… ${i + 1}/${data.length}`);
      if (i % 3 === 0) await nextTick();
    }
    encoder.finish();
    return { blob: new Blob([encoder.bytes()], { type: 'image/gif' }), ext: 'gif' };
  }

  const videoType = () => [
    'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4',
    'video/webm;codecs=vp9,opus', 'video/webm',
  ].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));

  async function video() {
    const type = videoType();
    const canvas = Effects.makeCanvas(Renderer.SIZE);
    if (!type || !canvas.captureStream) throw new Error('Este navegador no puede crear vídeos.');
    const clip = Sound.get();
    const ac = clip ? Sound.audio() : null; // dentro del toque del usuario
    const total = seconds(job.state);
    const images = [];
    await frames(total, moving(job.state) ? 24 : 1, async (frame) => {
      images.push(await createImageBitmap(frame));
    });

    const ctx = canvas.getContext('2d');
    const paint = (i) => {
      ctx.fillStyle = '#fff'; // el vídeo no admite transparencia
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(images[i], 0, 0);
    };
    paint(0);
    canvas.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(canvas); // Safari solo graba lienzos que están en la página
    const stream = canvas.captureStream(30);
    let source = null;
    if (clip) {
      const destination = ac.createMediaStreamDestination();
      source = ac.createBufferSource();
      source.buffer = Sound.trimmed(total);
      source.connect(destination);
      stream.addTrack(destination.stream.getAudioTracks()[0]);
    }

    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2500000 });
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
    note('Grabando vídeo… no cambies de aplicación.');
    recorder.start();
    if (source) source.start();
    const began = performance.now();
    await new Promise((resolve) => {
      const step = () => {
        const t = (performance.now() - began) / 1000;
        if (t >= total) return resolve();
        paint(Math.floor((t / total) * images.length));
        requestAnimationFrame(step);
      };
      step();
    });
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((t) => t.stop());
    canvas.remove();
    images.forEach((i) => i.close());
    const mime = type.split(';')[0];
    return { blob: new Blob(chunks, { type: mime }), ext: mime === 'video/mp4' ? 'mp4' : 'webm' };
  }

  const FORMATS = { png: () => still('image/png'), webp: () => still('image/webp'), gif, video };

  const HELP = {
    png: 'En WhatsApp: stickers → Crear → elige la imagen.',
    webp: 'En WhatsApp: stickers → Crear → elige la imagen.',
    gif: 'En WhatsApp: stickers → Crear → elige el GIF. Quedará animado.',
    video: 'En WhatsApp: stickers → Crear → elige el vídeo → botón de sonido → deja el audio original.',
  };

  function clearResult() {
    if (current) URL.revokeObjectURL(current.url);
    current = null;
    $('result').hidden = true;
    $('resultView').replaceChildren();
  }

  async function generate(kind) {
    if (busy) return;
    busy = true;
    clearResult();
    $('formats').classList.add('busy');
    note('Preparando…');
    try {
      const { blob, ext } = await FORMATS[kind]();
      const file = new File([blob], fileName(ext), { type: blob.type });
      current = { file, url: URL.createObjectURL(blob) };
      const view = document.createElement(kind === 'video' ? 'video' : 'img');
      view.src = current.url;
      if (kind === 'video') {
        view.controls = true;
        view.loop = true;
        view.playsInline = true;
      } else {
        view.alt = 'Resultado';
      }
      $('resultView').replaceChildren(view);
      $('result').hidden = false;
      $('btnCopy').hidden = !blob.type.startsWith('image/') || kind === 'gif';
      $('btnShare').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
      let message = `${file.name} · ${Math.ceil(blob.size / 1024)} KB. ${HELP[kind]}`;
      if (ext === 'webm') message += ' Este navegador crea WebM; para WhatsApp usa Chrome o Safari (MP4).';
      note(message);
    } catch (error) {
      note(`No se ha podido crear: ${error.message}`);
    } finally {
      busy = false;
      $('formats').classList.remove('busy');
    }
  }

  function open(next) {
    job = next;
    clearResult();
    const animated = moving(job.state);
    const sound = !!Sound.get();
    $('formats').querySelector('[data-format=gif]').hidden = !animated;
    $('formats').querySelector('[data-format=video]').hidden = !animated && !sound;
    note(sound ? 'Para que lleve sonido elige Vídeo (el GIF y las imágenes son mudos).'
      : animated ? 'Elige GIF para un sticker animado.' : 'Elige un formato. Para GIF, pon una animación en "Animar".');
    $('exportDialog').showModal();
  }

  function download() {
    const link = document.createElement('a');
    link.href = current.url;
    link.download = current.file.name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  function init() {
    $('formats').addEventListener('click', (e) => {
      const button = e.target.closest('[data-format]');
      if (button) generate(button.dataset.format);
    });
    $('btnDownload').addEventListener('click', download);
    $('btnShare').addEventListener('click', async () => {
      try {
        await navigator.share({ files: [current.file] });
      } catch (error) {
        if (error.name !== 'AbortError') download();
      }
    });
    $('btnCopy').addEventListener('click', async () => {
      try {
        let blob = current.file;
        if (blob.type !== 'image/png') blob = (await still('image/png')).blob;
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        note('Copiado al portapapeles.');
      } catch {
        note('Tu navegador no deja copiar imágenes.');
      }
    });
    $('btnCloseExport').addEventListener('click', () => $('exportDialog').close());
    $('exportDialog').addEventListener('close', clearResult);
  }

  return { init, open, seconds, shownAt };
})();
