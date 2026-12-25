/* Voz a texto con Whisper (código abierto) dentro del navegador: el audio no sale del móvil. */
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

let loading = null;
let loaded = null;

/* Los modelos "_timestamped" dan el momento de cada palabra. */
function load(precise) {
  const model = `onnx-community/whisper-${precise ? 'small' : 'base'}_timestamped`;
  if (!loading || loaded !== model) {
    loaded = model;
    const files = {};
    loading = pipeline('automatic-speech-recognition', model, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p) => {
        if (p.status !== 'progress') return;
        files[p.file] = [p.loaded, p.total];
        const [done, total] = Object.values(files).reduce((a, [l, t]) => [a[0] + l, a[1] + t], [0, 0]);
        self.postMessage({ type: 'progress', loaded: done, total });
      },
    }).catch((error) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

self.onmessage = async ({ data }) => {
  try {
    const transcriber = await load(data.precise);
    self.postMessage({ type: 'working' });
    const result = await transcriber(data.samples, {
      language: data.language, task: 'transcribe', return_timestamps: 'word',
    });
    const words = (result.chunks || []).map((c) => ({ text: c.text, start: c.timestamp[0] }));
    self.postMessage({ type: 'done', words });
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error && error.message ? error.message : error) });
  }
};
