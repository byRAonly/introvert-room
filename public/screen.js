// Share layar di ruang meeting: satu orang mengirim, yang lain menonton.
import { createLinks, tuneSender } from './rtc.js';

// Gambar dikirim terpisah ke tiap penonton, jadi jatah upload dibagi rata
const TOTAL_BITRATE = 8_000_000;
const MAX_BITRATE = 2_500_000;
const MAX_FPS = 15; // tulisan yang tajam lebih penting daripada gerakan yang mulus

export const canShare = () => Boolean(navigator.mediaDevices?.getDisplayMedia);

/**
 * onView(stream | null): layar orang lain mulai / berhenti tampil.
 * onEnded(): berhenti lewat tombol bawaan browser.
 */
export function createScreen({ signal, onFail, onView, onEnded }) {
  let stream = null; // layar kita sendiri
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
  }

  return {
    get active() { return Boolean(stream); },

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
