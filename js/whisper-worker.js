/* Voz a texto con Whisper (código abierto) dentro del navegador: el audio no sale del móvil. */
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

let loading = null;

function load() {
  if (!loading) {
    const files = {};
    loading = pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p) => {
        if (p.status !== 'progress') return;
        files[p.file] = [p.loaded, p.total];
        const [loaded, total] = Object.values(files).reduce((a, [l, t]) => [a[0] + l, a[1] + t], [0, 0]);
        self.postMessage({ type: 'progress', loaded, total });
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
    const transcriber = await load();
    self.postMessage({ type: 'working' });
    const result = await transcriber(data.samples, {
      language: data.language, task: 'transcribe', chunk_length_s: 30,
    });
    self.postMessage({ type: 'done', text: result.text });
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error && error.message ? error.message : error) });
  }
};
