// Sambungan langsung antar browser (WebRTC), dipakai voice chat dan share layar.
// Server hanya mengantar pesan perkenalan (offer, answer, candidate).

// STUN membantu browser menemukan alamatnya sendiri; suara & gambar tidak lewat sini.
const STUN_SERVERS = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
// TURN meneruskan suara & gambar kalau sambungan langsung diblokir jaringan. Kredensialnya dari server.
let turnServers = [];
export const setTurnServers = (servers) => { turnServers = servers; };
const MAX_TRIES = 3;

/**
 * kind: 'voice' | 'screen'
 * signal(to, data): kirim pesan perkenalan lewat server.
 * onOpen(link), onConnected(link), onClose(link): link = { id, pc, sid, caller, ... }
 * onFail(id): tidak berhasil tersambung setelah beberapa kali dicoba.
 */
export function createLinks({ kind, signal, onOpen, onConnected, onClose, onFail }) {
  const links = new Map(); // id orang -> link
  const tries = new Map(); // id orang -> jumlah kegagalan

  function close(id) {
    const link = links.get(id);
    if (!link) return;
    links.delete(id);
    clearTimeout(link.retry);
    link.pc.close();
    onClose?.(link);
  }

  function open(id, sid, caller) {
    close(id);
    const pc = new RTCPeerConnection({ iceServers: [...STUN_SERVERS, ...turnServers] });
    const link = { id, pc, sid, caller, queue: Promise.resolve(), retry: null };
    links.set(id, link);
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate?.candidate) return;
      const { candidate: text, sdpMid, sdpMLineIndex } = candidate;
      signal(id, { kind, type: 'candidate', sid, candidate: { candidate: text, sdpMid, sdpMLineIndex } });
    };
    pc.onconnectionstatechange = () => {
      if (links.get(id) !== link) return;
      if (pc.connectionState === 'connected') {
        tries.delete(id);
        onConnected?.(link);
      } else if (pc.connectionState === 'failed') {
        const count = (tries.get(id) ?? 0) + 1;
        tries.set(id, count);
        if (count >= MAX_TRIES) onFail(id);
        else if (caller) link.retry = setTimeout(() => call(id), 1500);
      }
    };
    onOpen(link);
    return link;
  }

  /** Langkah negosiasi per orang dijalankan berurutan; kesalahan di sambungan yang sudah ditutup diabaikan. */
  function enqueue(link, step) {
    const current = () => links.get(link.id) === link;
    link.queue = link.queue.then(() => current() && step()).catch((err) => {
      if (current()) console.warn(`WebRTC ${kind}:`, err.message);
    });
  }

  function call(id) {
    const link = open(id, crypto.getRandomValues(new Uint32Array(2)).join('-'), true);
    enqueue(link, async () => {
      await link.pc.setLocalDescription(await link.pc.createOffer());
      signal(id, { kind, type: 'offer', sid: link.sid, sdp: link.pc.localDescription.sdp });
    });
  }

  function receive(from, data) {
    if (data.type === 'offer') {
      const link = open(from, data.sid, false);
      enqueue(link, async () => {
        await link.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
        await link.pc.setLocalDescription(await link.pc.createAnswer());
        signal(from, { kind, type: 'answer', sid: link.sid, sdp: link.pc.localDescription.sdp });
      });
      return;
    }
    const link = links.get(from);
    if (link?.sid !== data.sid) return; // sisa dari sambungan sebelumnya
    enqueue(link, () => (data.type === 'answer'
      ? link.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp })
      : link.pc.addIceCandidate(data.candidate)));
  }

  return {
    call,
    receive,
    has: (id) => links.has(id),
    /** Tersambung atau masih mencoba; false kalau belum ada atau sudah gagal. */
    alive: (id) => links.has(id) && !(links.get(id).pc.connectionState === 'failed' && (tries.get(id) ?? 0) >= MAX_TRIES),
    all: () => links.values(),
    /** Tutup sambungan ke orang yang sudah tidak ada di `members`. */
    keep(members) {
      for (const id of [...links.keys()]) if (!members.has(id)) close(id);
      for (const id of [...tries.keys()]) if (!members.has(id)) tries.delete(id);
    },
    closeAll() {
      for (const id of [...links.keys()]) close(id);
      tries.clear();
    },
  };
}

let warmed = false;
/** Offer pertama di Chrome bisa tertahan beberapa detik (memeriksa codec di GPU), jadi pancing lebih awal. */
export function warmUp() {
  if (warmed || !window.RTCPeerConnection) return;
  warmed = true;
  const pc = new RTCPeerConnection(); // tidak pernah tersambung ke mana pun
  pc.addTransceiver('audio');
  pc.createOffer().catch(() => {}).finally(() => pc.close());
}

/** Atur batas kualitas kiriman; diabaikan kalau browser tidak mendukungnya. */
export function tuneSender(sender, encoding, extra = {}) {
  const params = sender.getParameters();
  if (!params.encodings?.length) return;
  if (Object.entries(encoding).every(([key, value]) => params.encodings[0][key] === value)) return;
  Object.assign(params.encodings[0], encoding);
  Object.assign(params, extra);
  sender.setParameters(params).catch(() => {});
}
