// Salida común: un poco de eco suave para que nada suene seco, y un limitador al final.
export function createRoom(audio) {
  const limiter = new DynamicsCompressorNode(audio, { threshold: -14, knee: 12, ratio: 5, attack: 0.004, release: 0.25 });
  limiter.connect(audio.destination);

  const length = Math.round(audio.sampleRate * 2.2);
  const tail = audio.createBuffer(2, length, audio.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = tail.getChannelData(c);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      low += (Math.random() * 2 - 1 - low) * (0.42 - 0.34 * t); // se vuelve más grave al apagarse
      data[i] = low * Math.min(1, t * 90) * (1 - t) ** 3;
    }
  }
  const echo = new ConvolverNode(audio, { buffer: tail });
  echo.connect(limiter);

  const channel = (dry, wet) => {
    const input = new GainNode(audio);
    input.connect(new GainNode(audio, { gain: dry })).connect(limiter);
    input.connect(new GainNode(audio, { gain: wet })).connect(echo);
    return input;
  };
  return { effects: channel(2, 0.32), music: channel(0.75, 0.5), sea: channel(1, 0.12) };
}
