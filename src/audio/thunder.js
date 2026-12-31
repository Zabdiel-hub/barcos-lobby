// Trueno sintetizado como suena de verdad: el sonido de cada tramo del rayo llega en un momento distinto,
// así que es la suma de muchos golpes de aire, juntos al principio y dispersos y graves al final.
const LENGTH = 8; // s

function build(audio, random) {
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(2, Math.round(LENGTH * rate), rate);
  // Los mismos golpes en los dos oídos, con algo de diferencia.
  const claps = Array.from({ length: 230 }, (_, i) => {
    const near = i < 70;
    const at = near ? 0.02 + 0.5 * random() ** 1.6 : 0.2 + 6.6 * random() ** 1.5;
    const roll = 0.55 + 0.45 * Math.sin(at * 2.3 + 0.7) * Math.sin(at * 1.1); // retumba a oleadas
    return { at, length: near ? 0.004 + 0.016 * random() : 0.018 + 0.05 * random() + 0.006 * at, power: (near ? 0.5 : 0.75 * roll) * (0.25 + random() ** 2) * Math.exp(-at * 0.42) * (random() < 0.5 ? -1 : 1), side: random() };
  });
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (const { at, length, power, side } of claps) {
      const start = Math.floor((at + (c ? side : 1 - side) * 0.004) * rate);
      const n = Math.floor(length * rate);
      for (let i = 0; i < n && start + i < data.length; i++) {
        const t = i / n;
        data[start + i] += power * (1 - 2 * t) * Math.min(1, t * 12, (1 - t) * 12); // onda en N
      }
    }
    // Aire revuelto por debajo.
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      low += (random() * 2 - 1 - low) * 0.03;
      data[i] = (data[i] * 0.5 + low * 1.5 * Math.exp(-t * 0.5) * Math.min(1, t * 6)) * Math.min(1, (LENGTH - t) / 2.5);
    }
  }
  return buffer;
}

export function createThunder(audio, out, random = Math.random) {
  const claps = [];
  return {
    /** Lo calcula antes de que haga falta. */
    prepare() { while (claps.length < 2) claps.push(build(audio, random)); },
    /** delay: s que tarda en llegar · near: 0 lejos .. 1 cerca. */
    play(delay, near) {
      this.prepare();
      const t = audio.currentTime + delay;
      const source = new AudioBufferSourceNode(audio, { buffer: claps[Math.floor(random() * claps.length)], playbackRate: 0.82 + 0.25 * random() });
      const air = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 420 + 2600 * near ** 1.5, Q: 0.3 }); // de lejos solo llega lo grave
      air.frequency.setValueAtTime(420 + 2600 * near ** 1.5, t);
      air.frequency.exponentialRampToValueAtTime(260, t + 3.5);
      const deep = new BiquadFilterNode(audio, { type: 'highpass', frequency: 32, Q: 0.3 });
      const gain = new GainNode(audio, { gain: 0.3 + 0.35 * near });
      source.connect(air).connect(deep).connect(gain).connect(out);
      source.start(t);
    },
  };
}
