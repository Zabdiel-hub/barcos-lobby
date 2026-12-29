// Voz por cercanía: cada jugador suena desde su barco, más bajo cuanto más lejos.
export const HEAR = { near: 4, far: 45 }; // m: a tope hasta `near`, nada a partir de `far`
export const loudness = (d) => {
  const t = Math.min(1, Math.max(0, (HEAR.far - d) / (HEAR.far - HEAR.near)));
  return t * t;
};

export function createVoice(sound) {
  const people = new Map(); // id -> { stream, tag, source, gain, pan, meter }
  let mic = null;
  let track = null;

  function build(p) {
    const audio = sound.context;
    if (p.source || !audio || !p.stream) return;
    p.source = audio.createMediaStreamSource(p.stream);
    p.gain = new GainNode(audio, { gain: 0 });
    p.meter = new AnalyserNode(audio, { fftSize: 256 });
    p.source.connect(p.meter);
    p.source.connect(p.gain);
    p.pan = audio.createStereoPanner ? audio.createStereoPanner() : null; // Safari antiguo no lo tiene
    (p.pan ? p.gain.connect(p.pan) : p.gain).connect(audio.destination);
  }
  const samples = new Uint8Array(128);

  return {
    get on() { return Boolean(track); },
    /** Pide el micrófono. Devuelve la pista. */
    async open() {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      [track] = mic.getAudioTracks();
      return track;
    },
    mute() {
      mic?.getTracks().forEach((t) => t.stop()); // apaga también el aviso de micrófono en uso
      mic = track = null;
    },
    add(id, stream) {
      this.remove(id);
      // Chrome no entrega la voz a Web Audio si no hay también un elemento de audio con ella.
      const tag = new Audio();
      tag.muted = true;
      tag.srcObject = stream;
      tag.play().catch(() => {});
      people.set(id, { stream, tag });
    },
    remove(id) {
      const p = people.get(id);
      if (!p) return;
      p.source?.disconnect();
      p.gain?.disconnect();
      p.pan?.disconnect();
      p.tag.srcObject = null;
      people.delete(id);
    },
    /** distance: m hasta su barco · side: -1 izquierda, 1 derecha. Devuelve si está hablando. */
    place(id, distance, side) {
      const p = people.get(id);
      if (!p) return false;
      build(p);
      if (!p.source) return false;
      const { currentTime } = sound.context;
      const level = loudness(distance);
      p.gain.gain.setTargetAtTime(level * 1.25, currentTime, 0.12);
      p.pan?.pan.setTargetAtTime(side * 0.7 * Math.min(1, distance / 4), currentTime, 0.12);
      if (level <= 0) return false;
      p.meter.getByteTimeDomainData(samples);
      let peak = 0;
      for (const v of samples) peak = Math.max(peak, Math.abs(v - 128));
      if (peak > 6) p.spoke = currentTime;
      return currentTime - (p.spoke ?? -1) < 0.35;
    },
    close() {
      this.mute();
      for (const id of [...people.keys()]) this.remove(id);
    },
  };
}
