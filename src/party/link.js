// Conexión directa entre navegadores (WebRTC). Un servidor público de PeerJS solo los presenta: por él
// pasan el código de la sala y las direcciones de red; el juego y la voz van de un jugador a otro.
import { SIZE } from '../together/wire.js';

const BROKER = 'wss://0.peerjs.com/peerjs?key=peerjs&version=1.5.4';
const ICE = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    // Repetidor para redes que no dejan conectar en directo: el que PeerJS ofrece a todo el mundo.
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
  ],
};
const STATES = [32, SIZE * 4]; // bytes de una posición: barco propio, o persona en el bote compartido
const HELLO = 9000;    // ms para contestar
const SILENCE = 16000; // ms sin noticias antes de dar a alguien por perdido
const MAX = 16000;     // letras por mensaje: lo que llegue más largo se ignora

export const randomId = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => 'abcdefghijkmnpqrstuvwxyz23456789'[v % 32]).join('');

/** Buzón en el servidor. onLetter({ type, src, payload }) · onGone(): se perdió y no se pudo recuperar. */
function openMailbox(id, { onLetter, onGone = () => {} }) {
  const token = randomId();
  let socket = null;
  let beat = 0;
  let closed = false;
  let tries = 0;
  const connect = () => new Promise((resolve, reject) => {
    const s = new WebSocket(`${BROKER}&id=${id}&token=${token}`);
    const late = setTimeout(() => { s.close(); reject(new Error('sin respuesta')); }, HELLO);
    let ready = false;
    s.onmessage = ({ data }) => {
      let letter;
      try { letter = JSON.parse(data); } catch { return; }
      if (letter.type === 'OPEN') {
        clearTimeout(late);
        ready = true;
        tries = 0;
        socket = s;
        clearInterval(beat);
        beat = setInterval(() => { if (s.readyState === 1) s.send('{"type":"HEARTBEAT"}'); }, 5000);
        resolve();
      } else if (letter.type === 'ID-TAKEN') {
        clearTimeout(late);
        reject(new Error('ocupado'));
        s.close();
      } else onLetter(letter);
    };
    s.onclose = () => {
      clearTimeout(late);
      reject(new Error('cerrado'));
      if (!ready || closed || socket !== s) return;
      clearInterval(beat);
      again();
    };
  });
  // El teléfono corta el buzón al apagar la pantalla: se vuelve a abrir.
  function again() {
    if (closed) return;
    if (++tries > 6) { onGone(); return; }
    setTimeout(() => { if (!closed) connect().catch(again); }, 700 * tries);
  }
  return {
    connect,
    send(type, dst, payload) { if (socket?.readyState === 1) socket.send(JSON.stringify({ type, dst, payload })); },
    close() {
      closed = true;
      clearInterval(beat);
      socket?.close();
    },
  };
}

/**
 * Malla de conexiones: todos con todos.
 * on: { open(id), message(id, datos), state(id, Float32Array), voice(id, MediaStream), close(id) }
 */
export function createLinks(on) {
  const me = `pescamat-${randomId(12)}`;
  const links = new Map(); // id -> conexión
  let door = null;         // buzón con el código de la sala: lo abre el anfitrión
  let doorId = '';
  let track = null;        // micrófono
  const mailbox = openMailbox(me, { onLetter: (letter) => read(letter, mailbox) });

  function drop(id) {
    const link = links.get(id);
    if (!link) return;
    links.delete(id);
    link.pc.close();
    if (link.open) on.close(id);
  }

  /** Sobre con el formato de PeerJS: el servidor corta a quien no lo respeta. */
  const plain = (d) => ({ type: d.type, sdp: d.sdp });
  const byTicket = (ticket) => [...links.values()].find((l) => l.ticket === ticket);

  /** ticket: el connectionId de PeerJS, igual en los dos lados. */
  function create(id, box, address, ticket) {
    const pc = new RTCPeerConnection(ICE);
    const link = { id, ticket, pc, box, address, open: false, events: null, fast: null, heard: performance.now(), early: [], sender: null, described: false };
    links.set(id, link);
    link.drop = () => drop(link.id);
    pc.onicecandidate = ({ candidate }) => { if (candidate) box.send('CANDIDATE', link.address, { candidate: candidate.toJSON(), type: 'data', connectionId: ticket }); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) link.drop(); };
    pc.ontrack = ({ track: heard }) => {
      link.stream = new MediaStream([heard]);
      if (link.open) on.voice(link.id, link.stream);
    };
    return link;
  }
  function wire(link, channel) {
    if (channel.label === 'rapido') {
      channel.binaryType = 'arraybuffer';
      link.fast = channel;
      channel.onmessage = ({ data }) => {
        link.heard = performance.now();
        if (link.open && data instanceof ArrayBuffer && STATES.includes(data.byteLength)) on.state(link.id, new Float32Array(data));
      };
      return;
    }
    link.events = channel;
    const ready = () => {
      if (link.open) return;
      link.open = true;
      link.heard = performance.now();
      if (link.stream) on.voice(link.id, link.stream);
      on.open(link.id);
      link.ready?.();
    };
    // Quien contesta sabe quién llama; quien llama a una sala espera a que le digan quién abrió.
    channel.onopen = () => {
      if (link.ready) return;
      channel.send(JSON.stringify({ t: 'soyyo', id: me }));
      ready();
    };
    channel.onclose = () => drop(link.id);
    channel.onmessage = ({ data }) => {
      link.heard = performance.now();
      if (typeof data !== 'string' || data.length > MAX) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (!message || typeof message !== 'object' || message.t === 'latido') return;
      if (message.t === 'soyyo') {
        if (link.open || !link.ready || typeof message.id !== 'string' || (links.has(message.id) && links.get(message.id) !== link)) return;
        links.delete(link.id);
        link.id = message.id;
        links.set(link.id, link);
        ready();
      } else if (link.open) on.message(link.id, message);
    };
  }
  async function describe(link, description) {
    await link.pc.setRemoteDescription(description);
    link.described = true;
    for (const c of link.early.splice(0)) link.pc.addIceCandidate(c).catch(() => {});
  }

  async function read({ type, src, payload }, box) {
    if (type === 'EXPIRE') { // nadie recoge en esa dirección
      for (const link of links.values()) if (link.address === src && !link.described) link.fail?.(new Error('no existe'));
      return;
    }
    const ticket = payload?.connectionId;
    if (typeof src !== 'string' || typeof ticket !== 'string' || src === me) return;
    if (type === 'OFFER') {
      if (links.has(src) || links.size > 12) return;
      const link = create(src, box, src, ticket);
      link.pc.ondatachannel = ({ channel }) => wire(link, channel);
      try {
        await describe(link, payload.sdp);
        const [voice] = link.pc.getTransceivers();
        if (voice) { // la voz ya queda negociada; encender el micrófono solo cambia la pista
          voice.direction = 'sendrecv';
          link.sender = voice.sender;
          if (track) await voice.sender.replaceTrack(track);
        }
        await link.pc.setLocalDescription(await link.pc.createAnswer());
        box.send('ANSWER', src, { sdp: plain(link.pc.localDescription), type: 'data', connectionId: ticket });
      } catch { link.drop(); }
      return;
    }
    const link = byTicket(ticket);
    if (!link || link.address !== src) return;
    if (type === 'ANSWER' && !link.described) await describe(link, payload.sdp).catch(() => drop(link.id));
    else if (type === 'CANDIDATE') {
      if (link.described) link.pc.addIceCandidate(payload.candidate).catch(() => {});
      else link.early.push(payload.candidate);
    }
  }

  /** Conecta con alguien. address: su buzón, o el código de la sala. Devuelve su nombre de red. */
  function call(address) {
    if (links.has(address)) return Promise.resolve(address);
    return new Promise((resolve, reject) => {
      const link = create(address, mailbox, address, `dc_${randomId(11)}`);
      const late = setTimeout(() => link.fail(new Error('sin respuesta')), HELLO * 1.7);
      link.fail = (error) => {
        clearTimeout(late);
        if (link.open) return;
        links.delete(link.id);
        link.pc.close();
        reject(error);
      };
      link.ready = () => {
        clearTimeout(late);
        resolve(link.id);
      };
      const { pc, ticket } = link;
      const events = pc.createDataChannel('sucesos');
      wire(link, events);
      wire(link, pc.createDataChannel('rapido', { ordered: false, maxRetransmits: 0 }));

      link.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      (track ? link.sender.replaceTrack(track) : Promise.resolve())
        .then(() => pc.createOffer()).then((offer) => pc.setLocalDescription(offer))
        .then(() => mailbox.send('OFFER', address, { sdp: plain(pc.localDescription), type: 'data', connectionId: ticket, label: ticket, reliable: true, serialization: 'json' }))
        .catch(link.fail);
    });
  }

  const watch = setInterval(() => {
    const now = performance.now();
    for (const link of [...links.values()]) {
      if (link.open && now - link.heard > SILENCE) drop(link.id);
      else if (link.events?.readyState === 'open') link.events.send('{"t":"latido"}');
    }
  }, 2500);

  return {
    me,
    connect: mailbox.connect,
    call,
    /** Abre la puerta de la sala: quien llame a ese código llega aquí. */
    async openDoor(id) {
      door?.close();
      doorId = id;
      const box = openMailbox(id, { onLetter: (letter) => read(letter, box) });
      door = box;
      await box.connect();
    },
    get hasDoor() { return Boolean(doorId); },
    send(message, id) {
      const text = JSON.stringify(message);
      for (const link of links.values()) if ((!id || link.id === id) && link.events?.readyState === 'open') link.events.send(text);
    },
    /** Posición: si la red va llena, se salta y ya irá la siguiente. */
    sendState(values) {
      for (const { fast } of links.values()) if (fast?.readyState === 'open' && fast.bufferedAmount < 256) fast.send(values);
    },
    /** Micrófono: la pista, o null para callar. */
    setVoice(next) {
      track = next;
      for (const { sender } of links.values()) sender?.replaceTrack(next).catch(() => {});
    },
    drop,
    close() {
      clearInterval(watch);
      door?.close();
      mailbox.close();
      for (const id of [...links.keys()]) {
        links.get(id).pc.close();
        links.delete(id);
      }
    },
  };
}
