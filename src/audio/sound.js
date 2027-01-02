// Sonidos sintetizados: no hay archivos de audio. El contexto se crea con la primera
// pulsación, porque el navegador no deja sonar nada antes.
import { setIcon } from '../icons.js';
import { createMusic } from './music.js';
import { createRoom } from './room.js';
import { createSea } from './sea.js';
import { createSuspense } from './suspense.js';
import { createThunder } from './thunder.js';

const MUTE_KEY = 'pesca.musica';
const between = (a, b) => a + Math.random() * (b - a);

/** Efectos sobre cualquier contexto de audio (también uno sin altavoz, para medirlos). */
export function createEffects(audio, out) {
  const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = noise.getChannelData(0);
  let low = 0;
  for (let i = 0; i < data.length; i++) { // ruido suave, con más graves que agudos
    low += (Math.random() * 2 - 1 - low) * 0.35;
    data[i] = low * 1.6;
  }

  /** Ráfaga de ruido filtrado cuyo tono va de `from` a `to` Hz. */
  function burst({ type = 'bandpass', from, to, q = 1, volume, attack = 0.004, length, delay = 0 }) {
    const t = audio.currentTime + delay;
    const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(audio, { type, frequency: from, Q: q });
    const gain = new GainNode(audio, { gain: 0 });
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(t, Math.random() * 1.5);
    source.stop(t + length + 0.02);
  }

  /** Una burbuja al cerrarse: el «plic» del agua. Su tono sube un poco mientras se apaga. */
  function bubble(pitch, volume, delay = 0) {
    const t = audio.currentTime + delay;
    const length = Math.min(0.12, 22 / pitch + 0.012);
    const tone = new OscillatorNode(audio, { frequency: pitch });
    const gain = new GainNode(audio, { gain: 0 });
    tone.frequency.setValueAtTime(pitch, t);
    tone.frequency.exponentialRampToValueAtTime(pitch * between(1.15, 1.6), t + length);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    tone.connect(gain).connect(out);
    tone.start(t);
    tone.stop(t + length + 0.01);
  }

  /** Nota de marimba con cola: para los logros. */
  function chime(pitch, volume, delay) {
    const t = audio.currentTime + delay;
    for (const [ratio, level, length] of [[1, 1, 1.1], [3.93, 0.25, 0.3]]) {
      const tone = new OscillatorNode(audio, { frequency: pitch * ratio });
      const gain = new GainNode(audio, { gain: 0 });
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume * level, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      tone.connect(gain).connect(out);
      tone.start(t);
      tone.stop(t + length + 0.02);
    }
  }

  function water(strength, spread = 0.5) {
    burst({ type: 'lowpass', from: 1500, to: 380, q: 0.4, volume: 0.2 * strength, attack: 0.025, length: 0.3 + 0.35 * strength });
    burst({ from: 2600, to: 1300, q: 0.5, volume: 0.05 * strength, attack: 0.05, length: 0.45 + 0.3 * strength, delay: 0.03 });
    const count = Math.round(5 + 13 * strength);
    for (let i = 0; i < count; i++) {
      const late = Math.random() ** 1.6;
      bubble(between(380, 1500) * (0.8 + 0.7 * late), between(0.012, 0.04) * strength * (1 - 0.6 * late), late * spread);
    }
  }

  return {
    cast: () => burst({ from: 420, to: 1900, q: 0.9, volume: 0.13, attack: 0.09, length: 0.42 }),
    water,
    drip: () => bubble(between(750, 1700), between(0.008, 0.02)),
    /** Coletazo: golpe sordo y húmedo. size: largo del pez en el mundo. */
    flop(strength, size) {
      const deep = 1 / (0.75 + size);
      for (let i = 0; i < 3; i++) {
        const delay = i * between(0.11, 0.15);
        const v = strength * (1 - 0.28 * i);
        burst({ type: 'lowpass', from: 620 * deep, to: 170, q: 0.5, volume: 0.13 * v, attack: 0.012, length: 0.12, delay });
        if (Math.random() < 0.6) bubble(between(600, 1200), 0.01 * v, delay + 0.05);
      }
    },
    /** El pez sale: el agua resbala y gotea. */
    rise() {
      burst({ type: 'lowpass', from: 700, to: 1500, q: 0.3, volume: 0.1, attack: 0.35, length: 1.3 });
      for (let i = 0; i < 16; i++) bubble(between(450, 1400), between(0.008, 0.022), 0.2 + 1.5 * Math.random());
    },
    snap() {
      burst({ type: 'highpass', from: 3200, to: 1800, volume: 0.6, attack: 0.001, length: 0.05 });
      burst({ from: 1300, to: 380, q: 4, volume: 0.4, attack: 0.001, length: 0.16 });
      burst({ from: 2600, to: 700, q: 1.2, volume: 0.12, attack: 0.03, length: 0.35, delay: 0.03 });
    },
    /** Logro nuevo: arpegio de marimba. */
    award: () => [523.3, 659.3, 784, 1046.5].forEach((pitch, i) => chime(pitch, 0.05, 0.35 + i * 0.11)),
    /** Soplido de la ballena: aire a presión, lejano y ronco. */
    whaleBlow(strength) {
      burst({ from: 420, to: 900, q: 0.5, volume: 0.17 * strength, attack: 0.07, length: 1.15 });
      burst({ from: 2300, to: 1200, q: 0.4, volume: 0.05 * strength, attack: 0.1, length: 1.5 });
      burst({ type: 'lowpass', from: 260, to: 110, q: 0.6, volume: 0.13 * strength, attack: 0.05, length: 0.7 });
    },
    /** La ballena rompe la superficie (0,45) o cae (1). */
    whaleBreach(strength) {
      burst({ type: 'lowpass', from: 170, to: 45, q: 0.7, volume: 0.6 * strength, attack: 0.03, length: 1.5 });
      burst({ type: 'lowpass', from: 1900, to: 300, q: 0.3, volume: 0.27 * strength, attack: 0.06, length: 2.4 });
      burst({ from: 3000, to: 1500, q: 0.4, volume: 0.07 * strength, attack: 0.25, length: 2.8, delay: 0.15 });
      for (let i = 0; i < 26 * strength; i++) bubble(between(300, 1100), between(0.008, 0.024) * strength, 0.4 + 2 * Math.random());
    },
    /** Algo asoma en la oscuridad: agua que se abre, y el gruñido sordo si es el cocodrilo. */
    predator(croc) {
      burst({ type: 'lowpass', from: 320, to: 620, q: 0.4, volume: 0.05, attack: 0.5, length: 1.6 });
      if (croc) for (let i = 0; i < 9; i++) burst({ type: 'lowpass', from: 150, to: 85, q: 2.5, volume: 0.13 * Math.sin((Math.PI * (i + 1)) / 10), attack: 0.02, length: 0.085, delay: 0.5 + i * 0.075 });
    },
    /** Sílaba al hablar: el pelícano, un graznido grave y suave; 'human', una vocal de hombre a media voz. */
    voice(kind) {
      if (kind === 'human') {
        const t = audio.currentTime;
        const [low, high] = [[650, 1080], [480, 1750], [430, 820], [560, 1400]][Math.floor(Math.random() * 4)];
        const pitch = between(104, 138);
        const long = between(0.09, 0.13);
        const tone = new OscillatorNode(audio, { type: 'sawtooth', frequency: pitch });
        tone.frequency.linearRampToValueAtTime(pitch * between(0.88, 1.08), t + long);
        const gain = new GainNode(audio, { gain: 0 });
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.05, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + long);
        for (const [frequency, level] of [[low, 1], [high, 0.35]]) {
          tone.connect(new BiquadFilterNode(audio, { type: 'bandpass', frequency, Q: 5 })).connect(new GainNode(audio, { gain: level })).connect(gain);
        }
        gain.connect(out);
        tone.start(t);
        tone.stop(t + long + 0.02);
        return;
      }
      const t = audio.currentTime;
      const pitch = between(125, 185);
      const tone = new OscillatorNode(audio, { type: 'sawtooth', frequency: pitch });
      const throat = new BiquadFilterNode(audio, { type: 'bandpass', frequency: between(420, 760), Q: 2.2 });
      const gain = new GainNode(audio, { gain: 0 });
      tone.frequency.linearRampToValueAtTime(pitch * between(0.8, 1.15), t + 0.09);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      tone.connect(throat).connect(gain).connect(out);
      tone.start(t);
      tone.stop(t + 0.12);
    },
    /** Obturador de una cámara: el espejo sube y baja. */
    shutter() {
      burst({ from: 3200, to: 1500, q: 1.2, volume: 0.09, attack: 0.001, length: 0.03 });
      burst({ from: 1900, to: 800, q: 1.4, volume: 0.07, attack: 0.001, length: 0.045, delay: 0.07 });
    },
    /** Monedas que caen en la mano. */
    coins: () => [0, 0.07, 0.17].forEach((delay, i) => chime(1318 * [1, 1.26, 1.12][i], 0.022, delay)),
    tick: (volume, pitch) => burst({ from: pitch, to: pitch * 0.75, q: 2.5, volume, attack: 0.001, length: 0.02 }),
  };
}

export function createSound(button) {
  let audio = null;
  let effects = null;
  let music = null;
  let room = null;
  let sea = null;
  let suspense = null;
  let thunder = null;
  let song = '';
  let click = 0;
  let playing = false;
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === 'no'; } catch { /* sin almacenamiento */ }

  function unlock() {
    if (!audio) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      audio = new Context();
      room = createRoom(audio);
      effects = createEffects(audio, room.effects);
      music = createMusic(audio, room.music, {
        onSong(name) {
          song = name;
          label();
        },
      });
      music.setMuted(muted);
    }
    if (audio.state !== 'running' && !document.hidden) audio.resume().catch(() => {}); // iOS lo rechaza hasta levantar el dedo
  }

  function label() {
    setIcon(button, muted ? 'musicOff' : 'music', muted ? 'Música apagada (M)' : `Música: ${song || 'sí'} (M)`);
    button.setAttribute('aria-pressed', String(!muted));
  }
  function toggleMusic() {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? 'no' : 'sí'); } catch { /* sin almacenamiento */ }
    label();
    unlock();
    music?.setMuted(muted);
    button.blur(); // que Espacio siga siendo el freno
  }
  label();
  button.addEventListener('click', toggleMusic);
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && playing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleMusic();
  });
  // Con la pestaña o el teléfono en segundo plano no suena nada.
  document.addEventListener('visibilitychange', () => {
    if (!audio) return;
    if (document.hidden) audio.suspend().catch(() => {});
    else audio.resume().catch(() => {});
  });

  return {
    unlock,
    /** Contexto de audio, o null antes de la primera pulsación: para la voz. */
    get context() { return audio; },
    /** Empiezan la música y el mar: al pulsar Jugar. */
    start() {
      playing = true;
      unlock();
    },
    cast: () => effects?.cast(),
    splash: (strength) => effects?.water(strength),
    drip: () => effects?.drip(),
    flop: (strength, size) => effects?.flop(strength, size),
    rise: () => effects?.rise(),
    snap: () => effects?.snap(),
    award: () => effects?.award(),
    voice: (kind) => effects?.voice(kind),
    coins: () => effects?.coins(),
    shutter: () => effects?.shutter(),
    whaleBlow: (strength) => effects?.whaleBlow(strength),
    whaleBreach: (strength) => effects?.whaleBreach(strength),
    predator: (croc) => effects?.predator(croc),
    /** Trueno. seconds: lo que tarda en llegar · near: 0 lejos .. 1 cerca. Sin argumentos, solo lo prepara. */
    thunder(seconds, near) {
      if (!playing || !audio || audio.state !== 'running') return;
      thunder ??= createThunder(audio, room.effects);
      if (seconds === undefined) thunder.prepare(); else thunder.play(seconds, near);
    },
    /** Mar, lluvia y suspenso. speed: m/s del barco · rain y menace: 0..1. Se llama en cada fotograma. */
    ambience(speed, rain, menace) {
      if (!playing || !audio || audio.state !== 'running') return;
      sea ??= createSea(audio, room.sea);
      sea.update(speed, rain);
      if (menace > 0.01) suspense ??= createSuspense(audio, room.effects);
      suspense?.update(menace);
      music.soften(menace);
    },
    /** Se llama en cada fotograma. reel: 0..1, ritmo de la manivela · run: 0..1, línea que saca el pez. */
    update(dt, reel, run) {
      if (!audio || audio.state !== 'running') return;
      if (playing) music.update();
      // Trinquete del carrete: lento al recoger, rápido cuando el pez saca línea.
      click -= dt * Math.max(reel, run * 2);
      if ((reel > 0 || run > 0.05) && click <= 0) {
        click = 0.06;
        if (run > reel) effects.tick(0.05 + 0.04 * run, between(1500, 1700));
        else effects.tick(0.045, between(2000, 2300));
      }
    },
  };
}
