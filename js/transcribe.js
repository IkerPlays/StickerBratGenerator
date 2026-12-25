const Transcribe = (() => {
  let worker = null;

  /* Whisper quiere una sola pista a 16 kHz. De paso se quitan los graves y se sube el volumen. */
  async function prepare(buffer) {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new Offline(1, Math.ceil((buffer.duration + 0.5) * 16000), 16000);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 80;
    source.connect(highpass);
    highpass.connect(ctx.destination);
    source.start();
    const data = (await ctx.startRendering()).getChannelData(0);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    const gain = peak > 0 ? Math.min(20, 0.95 / peak) : 1;
    for (let i = 0; i < data.length; i++) data[i] *= gain;
    return data;
  }

  /* Frases que Whisper se inventa cuando solo oye ruido o música. */
  const MADE_UP = /amara\.org|subt[ií]tulos? (realizados|por)|gracias por ver|suscr[ií]bete|thanks for watching/i;

  async function run(buffer, language, precise, onStatus) {
    const samples = await prepare(buffer);
    if (!Voice.segments(samples, 16000).length) return { text: '', words: [] };
    if (!worker) worker = new Worker('js/whisper-worker.js', { type: 'module' });
    return new Promise((resolve, reject) => {
      const fail = (message) => {
        worker.terminate();
        worker = null;
        reject(new Error(message));
      };
      worker.onerror = () => fail('No se ha podido cargar el reconocedor de voz (¿sin conexión?).');
      worker.onmessage = ({ data }) => {
        if (data.type === 'progress') {
          onStatus(`Descargando reconocedor… ${Math.round(data.loaded / 1e6)} MB (solo la primera vez)`);
        } else if (data.type === 'working') {
          onStatus('Escuchando…');
        } else if (data.type === 'done') {
          // Se quitan las anotaciones tipo [Música] o (risas).
          let noted = false;
          const words = data.words.filter((w) => {
            const opens = /^\s*[[(*♪]/.test(w.text);
            const closes = /[\])*♪]\W*$/.test(w.text);
            const skip = noted || opens;
            noted = skip && !closes;
            return !skip && /[\p{L}\p{N}]/u.test(w.text);
          }).map((w) => ({ text: w.text.trim(), start: w.start }));
          const text = words.map((w) => w.text).join(' ');
          resolve(MADE_UP.test(text) ? { text: '', words: [] } : { text, words });
        } else {
          fail(data.message);
        }
      };
      onStatus('Preparando reconocedor de voz…');
      worker.postMessage({ samples, language, precise }, [samples.buffer]);
    });
  }

  return { run };
})();
