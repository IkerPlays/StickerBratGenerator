const Transcribe = (() => {
  let worker = null;

  /* Whisper quiere una sola pista a 16 kHz. */
  async function resample(buffer) {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new Offline(1, Math.ceil(buffer.duration * 16000), 16000);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
    return (await ctx.startRendering()).getChannelData(0);
  }

  async function run(buffer, language, onStatus) {
    const samples = await resample(buffer);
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
          resolve(data.text.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪/g, '').replace(/\s+/g, ' ').trim());
        } else {
          fail(data.message);
        }
      };
      onStatus('Preparando reconocedor de voz…');
      worker.postMessage({ samples, language }, [samples.buffer]);
    });
  }

  return { run };
})();
