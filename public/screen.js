// Share layar atau foto di ruang meeting: satu orang mengirim, yang lain menonton.
import { createLinks, tuneSender } from './rtc.js';

// Gambar dikirim terpisah ke tiap penonton, jadi jatah upload dibagi rata
const TOTAL_BITRATE = 8_000_000;
const MAX_BITRATE = 2_500_000;
const MAX_PHOTO = 1920; // px, sisi terpanjang
const MAX_FPS = 15; // tulisan yang tajam lebih penting daripada gerakan yang mulus

export const canShare = () => Boolean(navigator.mediaDevices?.getDisplayMedia);

/**
 * onView(stream | null): layar orang lain mulai / berhenti tampil.
 * onEnded(): berhenti lewat tombol bawaan browser.
 */
export function createScreen({ signal, onFail, onView, onEnded }) {
  let stream = null; // layar kita sendiri
  let photoTimer = null; // terisi selama yang dibagikan adalah foto
  let viewers = new Set();

  const setQuality = ({ pc }) => {
    const maxBitrate = Math.round(Math.min(MAX_BITRATE, TOTAL_BITRATE / Math.max(1, viewers.size)));
    for (const sender of pc.getSenders()) {
      if (sender.track) tuneSender(sender, { maxBitrate, maxFramerate: MAX_FPS }, { degradationPreference: 'maintain-resolution' });
    }
  };

  const links = createLinks({
    kind: 'screen',
    signal,
    onFail,
    onConnected: (link) => link.caller && setQuality(link),
    onOpen(link) {
      if (link.caller) link.pc.addTrack(stream.getVideoTracks()[0], stream);
      else link.pc.ontrack = ({ track, streams }) => onView(streams[0] ?? new MediaStream([track]));
    },
    onClose: (link) => !link.caller && onView(null),
  });

  function stop() {
    links.closeAll();
    viewers = new Set();
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    if (photoTimer) onView(null);
    clearInterval(photoTimer);
    photoTimer = null;
  }

  return {
    get active() { return Boolean(stream); },
    get isPhoto() { return Boolean(photoTimer); },

    /** Buka pemilih layar bawaan browser. */
    async pick() {
      const picked = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: MAX_FPS } },
        audio: false,
      });
      const [track] = picked.getVideoTracks();
      track.contentHint = 'detail';
      stream = picked;
      track.onended = () => stream === picked && onEnded();
    },

    /** Bagikan foto, untuk HP yang browsernya tidak bisa share layar. Dikirim sebagai video dari canvas. */
    async pickPhoto(file) {
      const image = await createImageBitmap(file);
      const scale = Math.min(1, MAX_PHOTO / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      // Sebagian encoder video hanya menerima ukuran genap
      canvas.width = Math.max(2, Math.round((image.width * scale) / 2) * 2);
      canvas.height = Math.max(2, Math.round((image.height * scale) / 2) * 2);
      const c = canvas.getContext('2d');
      const draw = () => {
        c.fillStyle = '#fff'; // latar untuk PNG transparan
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.drawImage(image, 0, 0, canvas.width, canvas.height);
      };
      stop();
      draw();
      stream = canvas.captureStream(2);
      stream.getVideoTracks()[0].contentHint = 'detail';
      photoTimer = setInterval(draw, 500); // canvas yang diam tidak mengirim gambar ke penonton baru
      onView(stream);
    },

    /** Kirim ke semua penonton, termasuk yang baru bergabung. */
    share(ids) {
      if (!stream) return;
      viewers = new Set(ids);
      links.keep(viewers);
      for (const id of viewers) if (!links.has(id)) links.call(id);
      for (const link of links.all()) if (link.pc.connectionState === 'connected') setQuality(link);
    },

    /** Tonton orang ini saja (null = tidak ada yang berbagi). */
    watch(id) {
      if (!stream) links.keep(new Set(id ? [id] : []));
    },

    receive(from, data) {
      if (data.type === 'offer' && stream) return;
      links.receive(from, data);
    },

    hangUp: () => links.closeAll(),
    stop,
  };
}
