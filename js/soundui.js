/* Controles de la pestaña Sonido. */
const SoundUI = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'stickerbrat.freesound';
  const preview = new Audio();
  let useText = () => {};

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

    $('btnRecord').addEventListener('click', async () => {
      if (Sound.isRecording()) {
        Sound.stopRecording();
        return;
      }
      try {
        await Sound.record((error) => {
          $('btnRecord').textContent = '🎙️ Grabar';
          note(error ? 'No se ha podido leer la grabación.' : 'Grabación añadida.');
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
        const text = await Transcribe.run(Sound.trimmed(), $('language').value, note);
        if (!text) {
          note('No he entendido ninguna palabra en ese sonido.');
          return;
        }
        $('transcriptText').value = text;
        $('transcript').hidden = false;
        note('Revisa el texto y pulsa "Ponerlo en el sticker".');
      } catch (error) {
        note(`No se ha podido transcribir: ${error.message}`);
      } finally {
        button.disabled = false;
      }
    });
    $('btnUseText').addEventListener('click', () => useText($('transcriptText').value));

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
