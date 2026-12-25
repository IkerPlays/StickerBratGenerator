/* El sonido del sticker: cargarlo, grabarlo, recortarlo y reproducirlo. */
const Sound = (() => {
  const MAX = 5; // segundos: el vídeo de un sticker con sonido admite hasta 5
  let context = null;
  let clip = null; // { buffer, start, length, name, credit }
  let source = null;
  const listeners = [];

  function audio() {
    if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === 'suspended') context.resume();
    return context;
  }

  const get = () => clip;
  const onChange = (fn) => listeners.push(fn);
  const emit = () => listeners.forEach((fn) => fn(clip));

  function set(buffer, name, credit = '', autoTrim = false) {
    stop();
    let start = 0;
    let end = buffer.duration;
    // Se quitan solos los silencios del principio y del final.
    const voiced = autoTrim ? Voice.segments(buffer.getChannelData(0), buffer.sampleRate) : [];
    if (voiced.length) {
      start = Math.max(0, voiced[0].start - 0.1);
      end = Math.min(end, voiced[voiced.length - 1].end + 0.2);
    }
    // marks: segundos del audio en los que empieza cada palabra.
    clip = { buffer, name, credit, start, length: Math.min(MAX, end - start), marks: null };
    emit();
  }

  function mark(marks) {
    if (!clip) return;
    clip.marks = marks;
    emit();
  }

  function remove() {
    stop();
    clip = null;
    emit();
  }

  function trim(start, length) {
    if (!clip) return;
    const total = clip.buffer.duration;
    clip.start = Math.max(0, Math.min(start, total - 0.1));
    clip.length = Math.max(0.1, Math.min(length, MAX, total - clip.start));
    emit();
  }

  /* Sirve para audios y también para la pista de audio de un vídeo. */
  async function load(data, name, credit) {
    const bytes = data instanceof ArrayBuffer ? data : await data.arrayBuffer();
    const buffer = await audio().decodeAudioData(bytes);
    set(buffer, name, credit, true);
  }

  /* El recorte elegido, como AudioBuffer nuevo. total añade silencio al final. */
  function trimmed(total = 0) {
    const { buffer, start, length } = clip;
    const rate = buffer.sampleRate;
    const from = Math.floor(start * rate);
    const frames = Math.max(1, Math.floor(length * rate));
    const size = Math.max(frames, Math.floor(total * rate));
    const out = audio().createBuffer(buffer.numberOfChannels, size, rate);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      out.copyToChannel(buffer.getChannelData(ch).slice(from, from + frames), ch);
    }
    return out;
  }

  function play(loop = false, total = 0) {
    stop();
    if (!clip) return null;
    const ctx = audio();
    source = ctx.createBufferSource();
    source.buffer = trimmed(total);
    source.loop = loop;
    source.connect(ctx.destination);
    source.start();
    return source;
  }

  function stop() {
    if (!source) return;
    try { source.stop(); } catch { /* ya estaba parado */ }
    source = null;
  }

  /* ---------- Micrófono ---------- */

  let recorder = null;

  async function record(onStop, onLevel) {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('Este navegador no puede grabar.');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    const chunks = [];
    recorder = new MediaRecorder(stream);
    const limit = setTimeout(stopRecording, 30000);
    // Medidor para ver si el micrófono te está oyendo.
    const ctx = audio();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const input = ctx.createMediaStreamSource(stream);
    input.connect(analyser);
    const wave = new Uint8Array(analyser.fftSize);
    const meter = setInterval(() => {
      analyser.getByteTimeDomainData(wave);
      let peak = 0;
      for (const v of wave) peak = Math.max(peak, Math.abs(v - 128));
      onLevel(peak / 128);
    }, 60);

    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      clearTimeout(limit);
      clearInterval(meter);
      input.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const type = recorder.mimeType;
      recorder = null;
      try {
        await load(new Blob(chunks, { type }), 'Mi grabación');
        onStop(null);
      } catch (error) {
        onStop(error);
      }
    };
    recorder.start();
  }

  function stopRecording() {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }

  const isRecording = () => !!recorder;

  /* ---------- Sonidos incluidos (generados aquí, sin licencias) ---------- */

  const TAU = Math.PI * 2;
  const SYNTHS = {
    'Pop': [0.25, (t) => Math.sin(TAU * (600 - 1400 * t) * t) * Math.exp(-t * 22)],
    'Ding': [1.4, (t) => (Math.sin(TAU * 1318 * t) + 0.5 * Math.sin(TAU * 2637 * t)) * 0.6 * Math.exp(-t * 3.5)],
    'Boing': [1, (t) => Math.sin(TAU * (160 * t + 9 * Math.sin(TAU * 7 * t) * Math.exp(-t * 2))) * Math.exp(-t * 3)],
    'Error': [0.6, (t) => (Math.sin(TAU * 150 * t) > 0 ? 0.4 : -0.4) * (t % 0.3 < 0.22 ? 1 : 0)],
    'Moneda': [0.7, (t) => (Math.sin(TAU * (t < 0.09 ? 988 : 1319) * t) > 0 ? 0.35 : -0.35) * Math.exp(-t * 4)],
    'Redoble': [1.6, (t) => (Math.random() * 2 - 1) * (t < 1.2 ? 0.25 + t * 0.3 : Math.exp(-(t - 1.2) * 9))
      * (t < 1.2 ? Math.abs(Math.sin(TAU * 11 * t)) : 1)],
    'Triste': [1.8, (t) => {
      const f = [392, 370, 349, 330][Math.min(3, Math.floor(t / 0.4))];
      return Math.sin(TAU * f * t + Math.sin(TAU * 6 * t)) * 0.6 * Math.min(1, (1.8 - t) * 3);
    }],
  };

  function synth(name) {
    const [seconds, wave] = SYNTHS[name];
    const ctx = audio();
    const buffer = ctx.createBuffer(1, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = wave(i / ctx.sampleRate) * 0.8;
    set(buffer, name);
  }

  return { MAX, audio, get, set, mark, remove, trim, load, trimmed, play, stop, record, stopRecording, isRecording,
    synth, SYNTHS: Object.keys(SYNTHS), onChange };
})();
