// Sonidos sintetizados: no hay archivos de audio. El contexto se crea con la primera
// pulsación, porque el navegador no deja sonar nada antes.
export function createSound() {
  let audio = null;
  let noise = null;
  let drag = null;
  let click = 0;

  function unlock() {
    if (!audio) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      audio = new Context();
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      // Freno del carrete: suena mientras el pez saca línea.
      drag = { gain: audio.createGain(), tone: audio.createOscillator() };
      drag.gain.gain.value = 0;
      drag.tone.type = 'sawtooth';
      const filter = new BiquadFilterNode(audio, { type: 'bandpass', frequency: 2100, Q: 2.5 });
      drag.tone.connect(filter).connect(drag.gain).connect(audio.destination);
      drag.tone.start();
    }
    audio.resume();
  }

  /** Ráfaga de ruido filtrado cuyo tono va de `from` a `to` Hz. */
  function burst({ type = 'bandpass', from, to, q = 1, volume, attack = 0.004, length, delay = 0 }) {
    if (!audio) return;
    const t = audio.currentTime + delay;
    const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(audio, { type, frequency: from, Q: q });
    const gain = new GainNode(audio, { gain: 0 });
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(t, Math.random() * 0.5);
    source.stop(t + length + 0.02);
  }

  return {
    unlock,
    cast: () => burst({ from: 500, to: 2600, q: 1.4, volume: 0.16, attack: 0.08, length: 0.42 }),
    splash(strength) {
      burst({ from: 1500, to: 350, q: 0.7, volume: 0.22 * strength, length: 0.5 });
      burst({ from: 420, to: 160, q: 1.2, volume: 0.25 * strength, length: 0.22 });
    },
    snap() {
      burst({ type: 'highpass', from: 3200, to: 1800, volume: 0.6, attack: 0.001, length: 0.05 });
      burst({ from: 1300, to: 380, q: 5, volume: 0.4, attack: 0.001, length: 0.16 });
      burst({ from: 3000, to: 700, q: 2, volume: 0.12, attack: 0.03, length: 0.35, delay: 0.03 });
    },
    /** Se llama en cada fotograma. reel: 0..1, ritmo de la manivela · run: 0..1, línea que saca el pez. */
    update(dt, reel, run) {
      if (!audio) return;
      drag.gain.gain.setTargetAtTime(run * 0.035, audio.currentTime, 0.04);
      drag.tone.frequency.setTargetAtTime(38 + run * 70, audio.currentTime, 0.05);
      click -= dt * reel;
      if (reel > 0 && click <= 0) {
        click = 0.055;
        burst({ from: 2600, to: 1900, q: 6, volume: 0.05, attack: 0.001, length: 0.018 });
      }
    },
  };
}
