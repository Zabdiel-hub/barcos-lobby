// Ambiente envolvente: fondo de mar, olas que cruzan de un lado a otro, agua contra el casco y lluvia.
// Los fondos son bucles estéreo con un canal distinto en cada oído.
const between = (a, b) => a + Math.random() * (b - a);
const AHEAD = 0.6; // s que se programan por adelantado

export const SEA = { volume: 1, bed: 0.1, waves: 0.2, hull: 0.055, wash: 0.14, rain: 0.13 };

/** Bucle estéreo sin costura: el final se funde con el principio. fill(datos, canal) lo rellena. */
function createLoop(audio, seconds, fill) {
  const length = Math.round(seconds * audio.sampleRate);
  const fade = Math.round(0.4 * audio.sampleRate);
  const buffer = audio.createBuffer(2, length, audio.sampleRate);
  for (let c = 0; c < 2; c++) {
    const raw = new Float32Array(length + fade);
    fill(raw, c);
    for (let i = 0; i < fade; i++) {
      const k = (i / fade) * (Math.PI / 2);
      raw[i] = raw[i] * Math.sin(k) + raw[length + i] * Math.cos(k);
    }
    buffer.copyToChannel(raw.subarray(0, length), c);
  }
  return buffer;
}

function pinkNoise(data) { // filtro de Paul Kellet
  let a = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < data.length; i++) {
    const w = Math.random() * 2 - 1;
    a = 0.99765 * a + w * 0.099046;
    b = 0.963 * b + w * 0.2965164;
    c = 0.57 * c + w * 1.0526913;
    data[i] = (a + b + c + w * 0.1848) * 0.16;
  }
}

/** Gotas sueltas sobre la lona: golpecitos cortos, unos graves y otros agudos. */
function patter(data, rate) {
  for (let n = Math.round((data.length / rate) * 85); n > 0; n--) {
    const start = Math.floor(Math.random() * data.length);
    const length = Math.floor(rate * between(0.004, 0.014));
    const pitch = (Math.PI * 2 * between(260, 1500)) / rate;
    const volume = 0.35 * Math.random() ** 3 + 0.03;
    for (let i = 0; i < length && start + i < data.length; i++) {
      const fall = (1 - i / length) ** 3 * Math.min(1, i / 12);
      data[start + i] += volume * fall * (Math.sin(i * pitch) * 0.6 + (Math.random() * 2 - 1) * 0.5);
    }
  }
}

export function createSea(audio, out) {
  const main = new GainNode(audio, { gain: 0 });
  main.connect(out);
  main.gain.setValueAtTime(0, audio.currentTime);
  main.gain.linearRampToValueAtTime(SEA.volume, audio.currentTime + 4);
  const noise = createLoop(audio, 9, pinkNoise);

  /** Bucle continuo con filtros; devuelve su volumen. */
  function layer(buffer, volume, filters) {
    const source = new AudioBufferSourceNode(audio, { buffer, loop: true });
    const gain = new GainNode(audio, { gain: volume });
    filters.reduce((node, options) => node.connect(new BiquadFilterNode(audio, options)), source).connect(gain).connect(main);
    source.start(0, Math.random() * buffer.duration);
    return gain.gain;
  }
  layer(noise, SEA.bed, [{ type: 'lowpass', frequency: 420, Q: 0.3 }, { type: 'highpass', frequency: 45, Q: 0.3 }]);
  const wash = layer(noise, 0, [{ type: 'lowpass', frequency: 1500, Q: 0.3 }, { type: 'highpass', frequency: 220, Q: 0.3 }]);
  let hiss = null; // la lluvia se crea la primera vez que hace falta
  let drops = null;

  /** Una ola: crece, rompe con más agudos y se retira, moviéndose de un lado al otro. */
  function wave(at) {
    const rise = between(1.6, 3);
    const fall = between(2.6, 4.6);
    const volume = SEA.waves * between(0.45, 1);
    const from = between(-0.9, 0.9);
    const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 240, Q: 0.4 });
    const gain = new GainNode(audio, { gain: 0 });
    filter.frequency.setValueAtTime(240, at);
    filter.frequency.exponentialRampToValueAtTime(between(1100, 2300), at + rise);
    filter.frequency.exponentialRampToValueAtTime(320, at + rise + fall);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + rise);
    gain.gain.setTargetAtTime(0, at + rise, fall / 3.5);
    source.connect(filter).connect(gain);
    if (audio.createStereoPanner) { // Safari antiguo no lo tiene
      const pan = new StereoPannerNode(audio, { pan: from });
      pan.pan.setValueAtTime(from, at);
      pan.pan.linearRampToValueAtTime(-from * between(0.3, 1), at + rise + fall);
      gain.connect(pan).connect(main);
    } else gain.connect(main);
    source.start(at, Math.random() * 8);
    source.stop(at + rise + fall * 1.6);
  }

  /** Chapoteo contra el casco: un golpe de agua blando y alguna burbuja. */
  function lap(at, strength) {
    const length = between(0.18, 0.4);
    const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(audio, { type: 'bandpass', frequency: between(300, 620), Q: 0.8 });
    const gain = new GainNode(audio, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(SEA.hull * 5 * strength, at + length * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(main);
    source.start(at, Math.random() * 8);
    source.stop(at + length + 0.02);
    for (let i = Math.floor(between(0, 4)); i > 0; i--) {
      const t = at + length * between(0.3, 1);
      const pitch = between(320, 800);
      const tone = new OscillatorNode(audio, { frequency: pitch });
      const soft = new GainNode(audio, { gain: 0 });
      tone.frequency.setValueAtTime(pitch, t);
      tone.frequency.exponentialRampToValueAtTime(pitch * 1.4, t + 0.05);
      soft.gain.setValueAtTime(0, t);
      soft.gain.linearRampToValueAtTime(SEA.hull * 0.35 * strength, t + 0.004);
      soft.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      tone.connect(soft).connect(main);
      tone.start(t);
      tone.stop(t + 0.07);
    }
  }

  let nextWave = audio.currentTime + 0.3;
  let nextLap = audio.currentTime + 2;
  return {
    /** speed: m/s del barco · rain: 0..1 */
    update(speed, rain, until = audio.currentTime + AHEAD) {
      const now = audio.currentTime;
      const pace = Math.min(1, Math.abs(speed) / 4);
      wash.setTargetAtTime(SEA.wash * pace ** 1.4, now, 0.35);
      if (rain > 0.01 && !hiss) {
        hiss = layer(noise, 0, [{ type: 'highpass', frequency: 1400, Q: 0.3 }, { type: 'lowpass', frequency: 7500, Q: 0.3 }]);
        drops = layer(createLoop(audio, 6, (data) => patter(data, audio.sampleRate)), 0, [{ type: 'lowpass', frequency: 5200, Q: 0.3 }]);
      }
      hiss?.setTargetAtTime(SEA.rain * 1.6 * rain ** 1.3, now, 0.6);
      drops?.setTargetAtTime(SEA.rain * 3 * rain, now, 0.6);

      // Tras una pausa larga no se recuperan las olas perdidas.
      nextWave = Math.max(nextWave, now);
      nextLap = Math.max(nextLap, now);
      while (nextWave < until) {
        wave(nextWave);
        nextWave += between(2.4, 5);
      }
      while (nextLap < until) {
        lap(nextLap, between(0.35, 0.8) + 0.5 * pace);
        nextLap += between(0.7, 2.6) / (1 + 1.5 * pace);
      }
    },
  };
}
