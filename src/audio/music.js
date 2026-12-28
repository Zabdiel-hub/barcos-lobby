// Música tranquila generada al vuelo: guitarra punteada sobre un colchón suave. Nunca se
// repite igual: el acompañamiento es fijo, la melodía se improvisa sobre la escala.
const VOLUME = 0.5;
const BEAT = 60 / 66;     // s
const AHEAD = 0.35;       // s que se programan por adelantado
const STRING_RATE = 24000;

// Acordes en notas MIDI: bajo, y cuerdas de agudo a grave para el punteo. Re mayor.
const CHORDS = [
  { bass: 38, notes: [57, 62, 66, 69] },  // Re
  { bass: 35, notes: [57, 62, 66, 69] },  // Si m7
  { bass: 43, notes: [59, 62, 66, 69] },  // Sol maj7
  { bass: 33, notes: [57, 62, 64, 69] },  // La sus4
  { bass: 38, notes: [57, 62, 66, 69] },  // Re
  { bass: 42, notes: [57, 61, 66, 69] },  // Fa# m
  { bass: 43, notes: [59, 62, 67, 71] },  // Sol
  { bass: 33, notes: [57, 61, 64, 69] },  // La
];
const PICKING = [0, 1, 2, 3, 2, 1, 2, 1];                // una nota por corchea
const SCALE = [69, 71, 74, 76, 78, 81, 83];              // pentatónica mayor
const RHYTHMS = [[0, 3, 4], [2, 3, 5], [0, 2, 6], [1, 4], [4, 6, 7]]; // corcheas donde canta la melodía

const frequency = (note) => 440 * 2 ** ((note - 69) / 12);

/** Cuerda pulsada (Karplus-Strong): un golpe de ruido que da vueltas y se va apagando. */
function pluck(audio, note) {
  const hz = frequency(note);
  const period = STRING_RATE / hz;
  const size = Math.floor(period - 0.5);
  const slide = period - 0.5 - size;       // resto de la afinación
  const allpass = (1 - slide) / (1 + slide);
  const seconds = note < 50 ? 3.6 : 2.8;
  const buffer = audio.createBuffer(1, Math.round(STRING_RATE * seconds), STRING_RATE);
  const data = buffer.getChannelData(0);
  const string = new Float32Array(size);
  let soft = 0;
  for (let i = 0; i < size; i++) {
    soft += (Math.random() * 2 - 1 - soft) * 0.38; // yema del dedo, no púa
    string[i] = soft;
  }
  const hit = Math.max(1, Math.round(size * 0.22)); // se pulsa cerca de la boca
  const shaped = string.map((v, i) => v - string[(i + hit) % size]);
  const mean = shaped.reduce((a, b) => a + b, 0) / size;
  const decay = 0.001 ** (1 / (hz * (note < 50 ? 4.6 : 3.4)));
  let previous = 0;
  let x1 = 0;
  let y1 = 0;
  let peak = 0;
  for (let i = 0, k = 0; i < data.length; i++) {
    const v = shaped[k] - (i < size ? mean : 0);
    const x = decay * 0.5 * (v + previous);
    previous = v;
    const y = allpass * x + x1 - allpass * y1;
    x1 = x;
    y1 = y;
    shaped[k] = y;
    k = (k + 1) % size;
    data[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  const fade = data.length * 0.25;
  const attack = STRING_RATE * 0.004;
  for (let i = 0; i < data.length; i++) data[i] *= (Math.min(1, i / attack) * Math.min(1, (data.length - i) / fade)) / peak;
  return buffer;
}

export function createMusic(audio, out, random = Math.random) {
  const between = (a, b) => a + random() * (b - a);
  const master = new GainNode(audio, { gain: 0 });
  const warm = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 2600, Q: 0.3 });
  warm.connect(master).connect(out);
  const strings = new Map();
  let next = 0;        // s de la próxima corchea
  let step = 0;
  let degree = 2;
  let rhythm = null;
  let muted = false;
  let started = false;

  function play(note, time, volume) {
    if (!strings.has(note)) strings.set(note, pluck(audio, note));
    const source = new AudioBufferSourceNode(audio, { buffer: strings.get(note), detune: 0 });
    source.connect(new GainNode(audio, { gain: volume })).connect(warm);
    source.start(Math.max(audio.currentTime, time + between(0, 0.014)));
  }

  /** Colchón: dos voces apenas desafinadas que entran y salen muy despacio. */
  function pad(notes, time, length) {
    for (const note of notes) for (const drift of [-4, 4]) {
      const tone = new OscillatorNode(audio, { type: 'triangle', frequency: frequency(note), detune: drift });
      const gain = new GainNode(audio, { gain: 0 });
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(0.018, time + length * 0.45);
      gain.gain.linearRampToValueAtTime(0, time + length * 1.25);
      tone.connect(gain).connect(warm);
      tone.start(time);
      tone.stop(time + length * 1.25 + 0.05);
    }
  }

  function eighth(time) {
    const bar = Math.floor(step / 8);
    const i = step % 8;
    const chord = CHORDS[bar % CHORDS.length];
    if (i === 0) {
      play(chord.bass, time, 0.34);
      pad([chord.notes[0], chord.notes[2]], time, BEAT * 4);
      // Frases de dos compases y dos de descanso, tras una vuelta solo de acompañamiento.
      rhythm = bar >= 4 && bar % 4 < 2 ? RHYTHMS[Math.floor(random() * RHYTHMS.length)] : null;
    }
    if (i === 4 && random() < 0.6) play(chord.bass + 12, time, 0.16);
    if (i > 0 || random() < 0.5) play(chord.notes[PICKING[i]], time, between(0.11, 0.17) * (i % 2 ? 0.85 : 1));
    if (rhythm?.includes(i)) {
      degree = Math.max(0, Math.min(SCALE.length - 1, degree + Math.round(between(-2, 2))));
      play(SCALE[degree], time, between(0.2, 0.27));
    }
    step++;
  }

  return {
    /** Programa lo que toca hasta `until`. Llamar a menudo. */
    update(until = audio.currentTime + AHEAD) {
      if (muted) {
        next = 0;
        return;
      }
      const now = audio.currentTime;
      if (!started) {
        started = true;
        master.gain.setTargetAtTime(VOLUME, now, 1.4);
      }
      if (next < now) next = now + 0.1; // primera vez, o al volver de una pausa
      for (; next < until; next += BEAT / 2) eighth(next + (step % 2) * 0.02);
    },
    setMuted(value) {
      muted = value;
      if (started) master.gain.setTargetAtTime(muted ? 0 : VOLUME, audio.currentTime, muted ? 0.25 : 0.8);
    },
  };
}
