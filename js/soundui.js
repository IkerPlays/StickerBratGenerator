/* Controles de la pestaña Sonido. */
const SoundUI = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'stickerbrat.freesound';
  const preview = new Audio();
  let useText = () => {};
  let text = () => '';
  let taps = null; // marcando a toques
  let tapSource = null;

  const note = (message) => { $('soundNote').textContent = message; };

  function stored() {
    try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
  }

  function drawWave() {
    const clip = Sound.get();
    const canvas = $('wave');
    if (!clip || !canvas.clientWidth) return;
    canvas.width = canvas.clientWidth * 2;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const data = clip.buffer.getChannelData(0);
    const step = data.length / canvas.width;
    const from = (clip.start / clip.buffer.duration) * canvas.width;
    const to = ((clip.start + clip.length) / clip.buffer.duration) * canvas.width;
    for (let x = 0; x < canvas.width; x += 3) {
      let peak = 0;
      const end = Math.min(data.length, Math.floor((x + 3) * step));
      for (let i = Math.floor(x * step); i < end; i += 8) peak = Math.max(peak, Math.abs(data[i]));
      const h = Math.max(2, peak * 92);
      ctx.fillStyle = x >= from && x <= to ? '#8ace00' : '#555';
      ctx.fillRect(x, 48 - h / 2, 2, h);
    }
  }

  function refresh() {
    const clip = Sound.get();
    $('clip').hidden = !clip;
    if (!clip) return;
    const total = clip.buffer.duration;
    $('clipName').textContent = clip.name;
    $('clipCredit').textContent = clip.credit;
    $('clipStart').max = Math.max(0, total - 0.1).toFixed(1);
    $('clipStart').value = clip.start;
    $('clipLength').max = Math.min(Sound.MAX, total).toFixed(1);
    $('clipLength').value = clip.length;
    $('startOut').textContent = `${clip.start.toFixed(1)} s`;
    $('lengthOut').textContent = `${clip.length.toFixed(1)} s`;
    drawWave();
  }

  function row(result) {
    const item = document.createElement('li');
    const info = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = result.name;
    const meta = document.createElement('small');
    meta.textContent = `${result.author} · ${result.license}${result.seconds ? ` · ${result.seconds.toFixed(1)} s` : ''}`;
    info.append(name, meta);

    const listen = document.createElement('button');
    listen.type = 'button';
    listen.textContent = '▶';
    listen.setAttribute('aria-label', `Escuchar ${result.name}`);
    listen.addEventListener('click', () => {
      if (preview.src === result.url && !preview.paused) {
        preview.pause();
        return;
      }
      preview.src = result.url;
      preview.play().catch(() => note('No se puede reproducir ese sonido.'));
    });

    const use = document.createElement('button');
    use.type = 'button';
    use.textContent = 'Usar';
    use.addEventListener('click', async () => {
      preview.pause();
      note('Descargando sonido…');
      try {
        const response = await fetch(result.url);
        if (!response.ok) throw new Error();
        await Sound.load(await response.arrayBuffer(), result.name, `${result.name} — ${result.author} (${result.license})`);
        note('Sonido añadido.');
      } catch {
        note('No se ha podido usar ese sonido; prueba otro.');
      }
    });

    item.append(info, listen, use);
    return item;
  }

  async function search(event) {
    event.preventDefault();
    const query = $('query').value.trim();
    if (!query) return;
    $('results').replaceChildren();
    note('Buscando…');
    try {
      const key = $('apiKey').value.trim();
      const found = $('provider').value === 'freesound'
        ? await Library.freesound(query, key)
        : await Library.openverse(query);
      $('results').replaceChildren(...found.map(row));
      note(found.length ? '' : 'Sin resultados. Prueba en inglés.');
    } catch (error) {
      note(error instanceof TypeError ? 'No se ha podido conectar. Revisa la conexión y la API key.' : error.message);
    }
  }

  function init(options) {
    useText = options.useText;
    text = options.text;

    $('btnRecord').addEventListener('click', async () => {
      if (Sound.isRecording()) {
        Sound.stopRecording();
        return;
      }
      try {
        let loudest = 0;
        await Sound.record((error) => {
          $('btnRecord').textContent = '🎙️ Grabar';
          $('level').hidden = true;
          if (error) note('No se ha podido leer la grabación.');
          else note(loudest < 0.08 ? 'Se te oye muy bajo: acerca el móvil y repite.' : 'Grabación añadida.');
        }, (level) => {
          loudest = Math.max(loudest, level);
          $('level').hidden = false;
          $('level').value = level;
        });
        $('btnRecord').textContent = '⏹ Parar';
        note('Grabando… (máximo 30 s)');
      } catch (error) {
        note(error.name === 'NotAllowedError' ? 'Permite el micrófono para grabar.' : 'No se puede usar el micrófono.');
      }
    });

    $('soundInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        await Sound.load(file, file.name);
        note('Sonido añadido.');
      } catch {
        note('Ese archivo no tiene un audio que se pueda abrir.');
      }
    });

    $('synths').replaceChildren(...Sound.SYNTHS.map((name) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.addEventListener('click', () => {
        Sound.synth(name);
        Sound.play();
      });
      return button;
    }));

    $('clipStart').addEventListener('input', (e) => Sound.trim(Number(e.target.value), Sound.get().length));
    $('clipLength').addEventListener('input', (e) => Sound.trim(Sound.get().start, Number(e.target.value)));
    $('btnListen').addEventListener('click', () => Sound.play());
    $('btnStopSound').addEventListener('click', () => Sound.stop());
    $('btnRemoveSound').addEventListener('click', () => {
      Sound.remove();
      $('transcript').hidden = true;
    });

    $('btnTranscribe').addEventListener('click', async () => {
      const button = $('btnTranscribe');
      button.disabled = true;
      try {
        const clip = Sound.get();
        const from = clip.start;
        const result = await Transcribe.run(Sound.trimmed(), $('language').value, $('precise').checked, note);
        if (Sound.get() !== clip) return; // se cambió de sonido mientras tanto
        if (!result.text) {
          note('No he entendido ninguna palabra en ese sonido.');
          return;
        }
        const voiced = Voice.segments(clip.buffer.getChannelData(0), clip.buffer.sampleRate);
        Sound.mark(Voice.snap(result.words.map((w) => from + w.start), voiced));
        $('transcriptText').value = result.text;
        $('transcript').hidden = false;
        note('Revisa el texto y pulsa "Ponerlo en el sticker".');
      } catch (error) {
        note(`No se ha podido transcribir: ${error.message}`);
      } finally {
        button.disabled = false;
      }
    });
    $('btnUseText').addEventListener('click', () => useText($('transcriptText').value));

    /* Marcar a toques: un toque por palabra mientras suena. */
    const finishTaps = () => {
      if (!taps) return;
      const marks = taps;
      taps = null;
      tapSource.onended = null;
      Sound.stop();
      $('btnTap').textContent = '👆 Marcar a toques';
      if (!marks.length) return note('No has marcado ninguna palabra.');
      Sound.mark(marks);
      note('Palabras marcadas.');
      useText(text());
    };
    $('btnTap').addEventListener('click', () => {
      const words = text().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
      if (!taps) {
        if (!words.length) return note('Escribe primero el texto del sticker.');
        options.beforeTap();
        taps = [];
        const clip = Sound.get();
        tapSource = Sound.play();
        tapSource.began = Sound.audio().currentTime;
        tapSource.onended = finishTaps;
        $('btnTap').textContent = `👆 Toca: ${words[0]}`;
        note('Toca el botón justo cuando oigas cada palabra.');
        return;
      }
      const clip = Sound.get();
      taps.push(clip.start + Sound.audio().currentTime - tapSource.began);
      if (taps.length >= words.length) finishTaps();
      else $('btnTap').textContent = `👆 Toca: ${words[taps.length]}`;
    });

    $('provider').addEventListener('change', () => {
      $('keyRow').hidden = $('provider').value !== 'freesound';
    });
    $('apiKey').value = stored();
    $('apiKey').addEventListener('change', () => {
      try { localStorage.setItem(KEY, $('apiKey').value.trim()); } catch { /* sin almacenamiento */ }
    });
    $('searchForm').addEventListener('submit', search);

    Sound.onChange(refresh);
    refresh();
  }

  return { init, drawWave };
})();
