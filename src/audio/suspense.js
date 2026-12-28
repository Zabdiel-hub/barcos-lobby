// Suspenso nocturno: un zumbido grave, un racimo de notas agudas que chirría muy bajito y un
// latido. Crece según lo cerca que esté el animal y nunca tapa al mar.
export const SUSPENSE = { volume: 0.5 };

export function createSuspense(audio, out) {
  const main = new GainNode(audio, { gain: 0 });
  main.connect(out);

  const dark = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 190, Q: 0.8 });
  const drone = new GainNode(audio, { gain: 0.11 });
  dark.connect(drone).connect(main);
  for (const [frequency, detune] of [[49, 0], [49, 9], [51.9, 0], [73.4, -6]]) {
    const tone = new OscillatorNode(audio, { type: 'sawtooth', frequency, detune });
    tone.connect(new GainNode(audio, { gain: 0.4 })).connect(dark);
    tone.start();
  }
  // El filtro respira: el zumbido parece acercarse y alejarse.
  const breath = new OscillatorNode(audio, { frequency: 0.11 });
  breath.connect(new GainNode(audio, { gain: 75 })).connect(dark.frequency);
  breath.start();

  const high = new GainNode(audio, { gain: 0 });
  high.connect(main);
  [622.3, 659.3, 698.5, 932.3].forEach((frequency, i) => { // semitonos seguidos: tensión
    const tone = new OscillatorNode(audio, { type: 'triangle', frequency });
    const gain = new GainNode(audio, { gain: 0.25 });
    const shiver = new OscillatorNode(audio, { frequency: 4.3 + i * 0.7 });
    shiver.connect(new GainNode(audio, { gain: 0.11 })).connect(gain.gain);
    const slide = new OscillatorNode(audio, { frequency: 0.07 + i * 0.013 });
    slide.connect(new GainNode(audio, { gain: 22 })).connect(tone.detune);
    tone.connect(gain).connect(high);
    for (const node of [tone, shiver, slide]) node.start();
  });

  function beat(time, volume) {
    const tone = new OscillatorNode(audio, { frequency: 62 });
    const gain = new GainNode(audio, { gain: 0 });
    tone.frequency.setValueAtTime(62, time);
    tone.frequency.exponentialRampToValueAtTime(38, time + 0.16);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.3);
    tone.connect(gain).connect(main);
    tone.start(time);
    tone.stop(time + 0.32);
  }

  let nextBeat = 0;
  return {
    /** level: 0..1 */
    update(level, until = audio.currentTime + 0.4) {
      const now = audio.currentTime;
      main.gain.setTargetAtTime(SUSPENSE.volume * level ** 0.8, now, 0.7);
      high.gain.setTargetAtTime(0.03 * level * level, now, 0.9);
      if (level < 0.15) {
        nextBeat = 0;
        return;
      }
      if (nextBeat < now) nextBeat = now + 0.05;
      for (; nextBeat < until; nextBeat += 1.7 - 0.7 * level) {
        beat(nextBeat, 0.34 * level);
        beat(nextBeat + 0.26, 0.22 * level);
      }
    },
  };
}
