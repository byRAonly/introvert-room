// Voice chat: tiap orang di saluran yang sama saling tersambung langsung.
import { createMeter, silentStream } from './audio.js';
import { denoise, loadDenoiser } from './denoise.js';
import { createLinks, tuneSender, warmUp } from './rtc.js';

// Suara dikirim terpisah ke tiap orang, jadi kualitasnya turun sedikit saat ramai supaya upload tetap ringan
const bitrateFor = (listeners) => (listeners <= 5 ? 64_000 : 40_000);
const SPEAKING_LEVEL = 0.018;
const LOUD_LEVEL = 0.12; // mulut avatar terbuka penuh
const SPEAKING_HOLD = 350; // ms, supaya tandanya tidak berkedip di sela kata

/**
 * onFail(id): suara ke orang itu tidak bisa tersambung.
 * onMicLost(): mikrofon dicabut atau izinnya ditarik.
 */
export function createVoice({ signal, onFail, onMicLost }) {
  let mic = null; // { raw, stream, track, cleaner, meter, spokeAt, silent }; silent = tanpa mikrofon, hanya mendengar
  let clean = true; // peredam bising RNNoise
  let selfId = null;
  let members = new Set(); // id orang lain di saluran yang sama
  let request = 0; // membatalkan permintaan mikrofon yang sudah basi

  const setBitrate = ({ pc }) => {
    for (const sender of pc.getSenders()) tuneSender(sender, { maxBitrate: bitrateFor(members.size) });
  };

  const links = createLinks({
    kind: 'voice',
    signal,
    onFail,
    onConnected: setBitrate,
    onOpen(link) {
      Object.assign(link, { audio: new Audio(), meter: null, spokeAt: -Infinity });
      link.audio.autoplay = true;
      link.pc.addTrack(mic.track, mic.stream);
      link.pc.ontrack = ({ track, streams }) => {
        const stream = streams[0] ?? new MediaStream([track]);
        link.audio.srcObject = stream;
        link.audio.play().catch(() => { /* dicoba lagi lewat wake() */ });
        link.meter?.stop();
        link.meter = createMeter(stream);
      };
    },
    onClose(link) {
      link.meter?.stop();
      link.audio.srcObject = null;
    },
  });

  const stopTracks = (stream) => stream.getTracks().forEach((t) => t.stop());

  function release(source) {
    source.meter.stop();
    source.cleaner?.stop();
    stopTracks(source.raw);
  }

  /** Buka mikrofon. Kalau RNNoise tidak bisa dipakai, kembali ke peredam bawaan browser. */
  async function capture(withCleaner) {
    if (withCleaner) withCleaner = await loadDenoiser().then(() => true, () => false);
    const raw = await navigator.mediaDevices.getUserMedia({
      // Dua peredam sekaligus membuat suara terdengar tertelan, jadi pakai salah satu
      audio: { echoCancellation: true, noiseSuppression: !withCleaner, autoGainControl: true, channelCount: 1, sampleRate: 48_000 },
    });
    let cleaner = null;
    try {
      if (withCleaner) cleaner = await denoise(raw);
      const stream = cleaner?.stream ?? raw;
      const [track] = stream.getAudioTracks();
      track.contentHint = 'speech';
      return { raw, stream, track, cleaner, meter: createMeter(stream), spokeAt: -Infinity };
    } catch (err) {
      cleaner?.stop();
      stopTracks(raw);
      if (!withCleaner) throw err;
      console.warn('Peredam bising tidak bisa dipakai:', err.message);
      return capture(false);
    }
  }

  /** Pengganti mikrofon berupa suara hening: tersambung supaya bisa mendengar, tanpa izin apa pun. */
  function silence() {
    const stream = silentStream();
    return { raw: stream, stream, track: stream.getAudioTracks()[0], cleaner: null, meter: createMeter(stream), spokeAt: -Infinity, silent: true };
  }

  const applyMute = (source, muted) => {
    for (const track of [source.track, ...source.raw.getTracks()]) track.enabled = !muted;
  };

  /** Pakai sumber suara ini di semua sambungan, menggantikan yang lama. */
  function use(next) {
    const old = mic;
    applyMute(next, next.silent || (Boolean(old) && !old.silent && !old.track.enabled));
    mic = next;
    if (!next.silent) next.raw.getAudioTracks()[0].onended = () => mic === next && onMicLost(); // tidak dipanggil saat kita sendiri yang menghentikannya
    for (const { pc } of links.all()) for (const sender of pc.getSenders()) sender.replaceTrack(next.track).catch(() => {});
    if (old) release(old);
  }

  /** Nyalakan mikrofon (butuh HTTPS & izin); false kalau keburu dibatalkan. */
  async function useMic() {
    const mine = ++request;
    const next = await capture(clean);
    if (mine !== request) {
      release(next);
      return false;
    }
    use(next);
    return true;
  }

  return {
    get active() { return Boolean(mic); },
    get muted() { return Boolean(mic) && !mic.track.enabled; },
    /** Ikut voice tanpa mikrofon. */
    get listening() { return Boolean(mic?.silent); },
    /** RNNoise benar-benar sedang bekerja, bukan sekadar dipilih. */
    get cleaning() { return Boolean(mic?.cleaner); },

    /** Ikut voice sebagai pendengar; juga dipakai saat mikrofonnya terputus. */
    listen() {
      request++;
      use(silence());
    },

    openMic: useMic,

    /** Dipanggil saat dialog voice dibuka, supaya gabungnya terasa cepat. */
    prepare() {
      warmUp();
      if (clean) loadDenoiser().catch(() => { /* capture() yang menangani */ });
    },

    /** Nyalakan / matikan RNNoise, juga di tengah obrolan. */
    async setClean(on) {
      if (on === clean) return;
      clean = on;
      if (mic && !mic.silent) await useMic();
    },

    /** Samakan sambungan dengan daftar orang di saluran ini. Dari tiap pasangan, id yang lebih kecil yang menelepon. */
    sync(id, ids) {
      if (!mic) return;
      selfId = id;
      members = new Set(ids);
      links.keep(members);
      for (const other of members) if (selfId < other && !links.alive(other)) links.call(other);
      for (const link of links.all()) if (link.pc.connectionState === 'connected') setBitrate(link);
    },

    receive(from, data) {
      if (!mic || !members.has(from)) return;
      if (data.type === 'offer' && selfId < from) return; // giliran kita yang menelepon
      links.receive(from, data);
    },

    setMuted(muted) {
      if (mic && !mic.silent) applyMute(mic, muted);
    },

    /** Orang yang sedang bicara, termasuk diri sendiri: id -> keras suaranya (0-1). */
    speakers(now) {
      const speaking = new Map();
      if (!mic) return speaking;
      const check = (id, source) => {
        const level = source.meter?.level() ?? 0;
        if (level > SPEAKING_LEVEL) source.spokeAt = now;
        if (now - source.spokeAt < SPEAKING_HOLD) speaking.set(id, Math.min(1, level / LOUD_LEVEL));
      };
      check(selfId, mic);
      for (const link of links.all()) check(link.id, link);
      return speaking;
    },

    /** Browser kadang menahan suara sampai layar diketuk. */
    wake() {
      mic?.cleaner?.wake();
      for (const { audio } of links.all()) if (audio.srcObject && audio.paused) audio.play().catch(() => {});
    },

    /** Koneksi server putus: tutup sambungan, mikrofon tetap siap untuk menyambung ulang. */
    hangUp() {
      links.closeAll();
      members = new Set();
    },

    stop() {
      request++;
      this.hangUp();
      if (mic) release(mic);
      mic = null;
    },
  };
}
