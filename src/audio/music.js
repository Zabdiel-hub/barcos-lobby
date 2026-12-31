// Toca las canciones de songs.js una tras otra: guitarra o marimba sobre un colchón suave.
import { SONGS } from './songs.js';

const VOLUME = 0.32;
const AHEAD = 0.35;       // s que se programan por adelantado
const REST = 4.5;         // s de mar entre canción y canción
const STRING_RATE = 24000;
const SLICE = 5000;       // muestras que se calculan de una vez: una nota entera daría un tirón

const frequency = (note) => 440 * 2 ** ((note - 69) / 12);

/** Cuerda pulsada (Karplus-Strong): un golpe de ruido que da vueltas y se va apagando. Se calcula a trozos. */
function* pluck(audio, note) {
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
    if (i % SLICE === SLICE - 1) yield;
  }
  const fade = data.length * 0.25;
  const attack = STRING_RATE * 0.004;
  for (let i = 0; i < data.length; i++) data[i] *= (Math.min(1, i / attack) * Math.min(1, (data.length - i) / fade)) / peak;
  return buffer;
}

/** Lámina de marimba: fundamental y armónicos que se apagan antes. */
function strike(audio, note) {
  const hz = frequency(note);
  const buffer = audio.createBuffer(1, Math.round(STRING_RATE * 1.4), STRING_RATE);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / STRING_RATE;
    const w = 2 * Math.PI * hz * t;
    data[i] = Math.min(1, t / 0.003) * Math.min(1, (1.4 - t) / 0.2)
      * (0.8 * Math.sin(w) * Math.exp(-t * 4.2) + 0.22 * Math.sin(w * 3.93) * Math.exp(-t * 15) + 0.06 * Math.sin(w * 9.2) * Math.exp(-t * 45));
  }
  return buffer;
}

/** onSong(nombre): avisa cuando empieza otra canción. */
export function createMusic(audio, out, { random = Math.random, onSong = () => {} } = {}) {
  const between = (a, b) => a + random() * (b - a);
  const master = new GainNode(audio, { gain: 0 });
  const warm = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 2600, Q: 0.3 });
  warm.connect(master);
  const duck = new GainNode(audio); // baja en los momentos de suspenso
  const strings = new Map();
  const bars = new Map();
  let song = SONGS[0];
  let waiting = SONGS.slice(1);
  master.connect(duck).connect(out);
  let next = 0;        // s de la próxima corchea
  let step = 0;
  let degree = 2;
  let rhythm = null;
  let muted = false;
  let started = false;

  const queue = []; // notas de cuerda de la canción que aún no están calculadas
  let work = null;  // { note, steps } a medio calcular

  /** Un trozo de la siguiente nota. */
  function prepare() {
    while (!work && queue.length) {
      const note = queue.shift();
      if (!strings.has(note)) work = { note, steps: pluck(audio, note) };
    }
    if (!work) return;
    const { value, done } = work.steps.next();
    if (!done) return;
    strings.set(work.note, value);
    work = null;
  }
  /** La nota hace falta ya: se calcula entera. */
  function finish(note) {
    const steps = work?.note === note ? work.steps : pluck(audio, note);
    if (work?.note === note) work = null;
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
  }

  function play(note, time, volume, marimba = false) {
    const cache = marimba ? bars : strings;
    if (!cache.has(note)) cache.set(note, marimba ? strike(audio, note) : finish(note));
    const source = new AudioBufferSourceNode(audio, { buffer: cache.get(note) });
    source.connect(new GainNode(audio, { gain: volume })).connect(warm);
    source.start(Math.max(audio.currentTime, time + between(0, 0.014)));
  }

  /** Colchón: dos voces apenas desafinadas que entran y salen muy despacio. */
  function pad(notes, time, length) {
    for (const note of notes) for (const drift of [-4, 4]) {
      const tone = new OscillatorNode(audio, { type: 'triangle', frequency: frequency(note), detune: drift });
      const gain = new GainNode(audio, { gain: 0 });
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(0.018 * song.pad, time + length * 0.45);
      gain.gain.linearRampToValueAtTime(0, time + length * 1.25);
      tone.connect(gain).connect(warm);
      tone.start(time);
      tone.stop(time + length * 1.25 + 0.05);
    }
  }

  /** Toca una corchea. Devuelve false cuando la canción ha terminado. */
  function eighth(time) {
    const { beat, meter, chords, picking, scale, rhythms, lead } = song;
    const bar = Math.floor(step / meter);
    const i = step % meter;
    if (bar >= song.bars) { // acorde final, arpegiado
      const { bass, notes } = chords[0];
      [bass, ...notes].forEach((note, k) => play(note, time + k * 0.09, k ? 0.16 : 0.32));
      return false;
    }
    const chord = chords[bar % chords.length];
    if (i === 0) {
      play(chord.bass, time, 0.34);
      pad([chord.notes[0], chord.notes[2]], time, (beat * meter) / 2);
      // Frases de dos compases y dos de descanso, tras una vuelta solo de acompañamiento.
      rhythm = bar >= 4 && bar % 4 < 2 ? rhythms[Math.floor(random() * rhythms.length)] : null;
    }
    if (i === meter / 2 && random() < 0.6) play(chord.bass + 12, time, 0.16);
    const string = picking[i];
    if (string !== null && (i > 0 || random() < 0.5)) play(chord.notes[string], time, between(0.11, 0.17) * (i % 2 ? 0.85 : 1));
    if (rhythm?.includes(i)) {
      degree = Math.max(0, Math.min(scale.length - 1, degree + Math.round(between(-2, 2))));
      const marimba = lead === 'marimba';
      play(scale[degree], time, between(0.2, 0.27) * (marimba ? 0.95 : 1), marimba);
    }
    step++;
    return true;
  }

  /** La siguiente sale al azar, sin repetir hasta que hayan sonado todas. */
  function change() {
    if (!waiting.length) waiting = SONGS.filter((s) => s !== song);
    [song] = waiting.splice(Math.floor(random() * waiting.length), 1);
    step = 0;
    degree = 2;
    rhythm = null;
    const { chords, scale, lead } = song;
    queue.length = 0;
    queue.push(...chords.flatMap((c) => [c.bass, ...c.notes]), ...(lead === 'marimba' ? [] : scale), ...chords.map((c) => c.bass + 12));
    onSong(song.name);
  }

  return {
    /** Programa lo que toca hasta `until`. Llamar a menudo. */
    update(until = audio.currentTime + AHEAD) {
      prepare();
      if (muted) {
        next = 0;
        return;
      }
      const now = audio.currentTime;
      if (!started) {
        started = true;
        master.gain.setTargetAtTime(VOLUME, now, 1.4);
        onSong(song.name);
      }
      if (next < now) next = now + 0.1; // primera vez, o al volver de una pausa
      while (next < until) {
        if (eighth(next + (step % 2) * 0.02)) next += song.beat / 2;
        else {
          next += REST;
          change();
        }
      }
    },
    /** Deja sitio al suspenso. amount: 0..1. */
    soften(amount) { duck.gain.setTargetAtTime(1 - 0.92 * amount, audio.currentTime, 0.8); },
    setMuted(value) {
      muted = value;
      if (started) master.gain.setTargetAtTime(muted ? 0 : VOLUME, audio.currentTime, muted ? 0.25 : 0.8);
    },
  };
}
