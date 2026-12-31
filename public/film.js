// Bioskop sofa: YouTube di tiap perangkat, dengan putar, jeda, dan posisi yang disamakan lewat server.
import { videoId } from './us-data.js';

const DRIFT = 1.5; // detik: selisih yang masih dibiarkan
const clock = (s) => {
  const v = Math.max(0, Math.floor(s || 0));
  const [h, m, d] = [Math.floor(v / 3600), Math.floor(v / 60) % 60, v % 60];
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(d).padStart(2, '0')}`;
};

let loading = null;
/** Skrip pemutar resmi YouTube; baru diunduh saat bioskopnya dibuka. */
function loadApi() {
  loading ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const script = document.createElement('script');
    const giveUp = () => {
      loading = null;
      script.remove();
      reject(new Error('YouTube tidak terjangkau'));
    };
    const timer = setTimeout(giveUp, 15_000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      resolve(window.YT);
    };
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      clearTimeout(timer);
      giveUp();
    };
    document.head.append(script);
    return undefined;
  });
  return loading;
}

export function createFilm({ $, socket, send, openDialog, iconSvg, nameOf, myId, hush, onToggle }) {
  let want = null; // { v, playing, pos, at } yang disepakati bersama
  let recent = [];
  let who = [];
  let player = null;
  let ready = false;
  let shown = null; // video yang sedang dimuat di pemutar
  let quietUntil = 0; // perubahan dari kita sendiri, bukan ketukan orangnya
  let stuckAt = 0;
  let seekAt = 0;
  let patience = 4000; // jeda antar koreksi, memanjang kalau koneksinya lambat
  let sliding = false;
  let timer = null;
  let note = null; // { text, until }
  let making = 0;

  const isOpen = () => $('filmDialog').open;
  const now = () => performance.now();
  const wantPos = () => (want ? want.pos + (want.playing ? (now() - want.at) / 1000 : 0) : 0);
  const length = () => (ready ? player.getDuration() || 0 : 0);

  function tell(text, ms = 3500) {
    note = { text, until: now() + ms };
    renderStatus();
  }
  function renderStatus() {
    if (note && now() > note.until) note = null;
    const others = who.filter((id) => id !== myId()).map(nameOf).filter(Boolean);
    const text = note?.text ?? (others.length ? `Menonton bareng ${others.join(', ')}.` : 'Belum ada yang ikut. Orang lain bisa menekan Ikut nonton di ruangan.');
    if ($('filmStatus').textContent !== text) $('filmStatus').textContent = text;
  }
  function render() {
    $('filmBar').hidden = !want;
    $('filmEmpty').hidden = Boolean(want && ready);
    if (!want) $('filmEmpty').textContent = 'Tempel tautan YouTube di bawah, lalu tekan Putar.';
    const playing = Boolean(want?.playing);
    if ($('filmPlay').dataset.icon !== (playing ? 'pause' : 'play')) {
      $('filmPlay').dataset.icon = playing ? 'pause' : 'play';
      $('filmPlay').innerHTML = iconSvg(playing ? 'pause' : 'play');
      $('filmPlay').setAttribute('aria-label', playing ? 'Jeda' : 'Putar');
    }
    $('filmRecent').replaceChildren(...recent.filter((f) => f.v !== want?.v).slice(0, 6).map((f) => {
      const b = document.createElement('button');
      b.textContent = f.title || `Video ${f.v}`;
      b.addEventListener('click', () => put(f.v));
      return b;
    }));
    renderStatus();
  }

  function destroy() {
    making += 1;
    ready = false;
    shown = null;
    try { player?.destroy(); } catch { /* sudah hilang */ }
    player = null;
    $('filmScreen').querySelectorAll('iframe, #filmFrame').forEach((el) => el.remove());
    const frame = document.createElement('div');
    frame.id = 'filmFrame';
    $('filmScreen').prepend(frame);
  }

  async function show() {
    if (!want || !isOpen()) return;
    if (player) return ready ? follow() : undefined;
    const mine = ++making;
    $('filmEmpty').textContent = 'Memuat video…';
    let YT;
    try {
      YT = await loadApi();
    } catch {
      if (mine === making) $('filmEmpty').textContent = 'YouTube tidak bisa dibuka dari jaringan ini. Coba jaringan lain, lalu buka lagi bioskopnya.';
      return;
    }
    if (mine !== making || !want || !isOpen()) return;
    shown = want.v;
    quietUntil = now() + 4000;
    player = new YT.Player('filmFrame', {
      host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: want.v,
      playerVars: { autoplay: want.playing ? 1 : 0, start: Math.floor(wantPos()), controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: window.location.origin },
      events: {
        onReady() {
          if (mine !== making) return;
          ready = true;
          follow();
          render();
        },
        onStateChange: ({ data }) => mine === making && changed(data),
        onError: ({ data }) => mine === making && tell(
          data === 100 ? 'Videonya tidak ditemukan atau dibuat pribadi.' : data === 101 || data === 150 ? 'Pemilik video ini tidak mengizinkannya diputar di luar YouTube. Coba video lain.' : 'Videonya tidak bisa diputar. Coba tautan lain.', 9000,
        ),
      },
    });
  }

  /** Samakan pemutar di perangkat ini dengan yang disepakati. */
  function follow(jump = true) {
    if (!ready || !want) return;
    quietUntil = now() + 1500;
    if (shown !== want.v) {
      shown = want.v;
      if (want.playing) player.loadVideoById({ videoId: want.v, startSeconds: wantPos() });
      else player.cueVideoById({ videoId: want.v, startSeconds: wantPos() });
      return;
    }
    if (jump && Math.abs(player.getCurrentTime() - wantPos()) > (want.playing ? 0.8 : 0.3)) player.seekTo(wantPos(), true);
    if (want.playing) player.playVideo();
    else player.pauseVideo();
  }

  /** Orangnya mengetuk videonya langsung, atau videonya habis. */
  function changed(state) {
    if (state === 1) {
      stuckAt = 0;
      $('filmStart').hidden = true;
      const title = player.getVideoData?.().title;
      if (title && recent.some((f) => f.v === want?.v && !f.title)) socket.emit('film_title', { v: want.v, title });
    }
    if (!want || now() < quietUntil) return;
    if (state === 1 && !want.playing) set(true, player.getCurrentTime());
    else if (state === 2 && want.playing && !document.hidden) set(false, player.getCurrentTime()); // HP menjeda sendiri saat layarnya ditinggal
    else if (state === 0 && want.playing) set(false, player.getCurrentTime());
  }

  function set(playing, pos) {
    if (!want) return;
    const end = length();
    const to = Math.max(0, end ? Math.min(end, pos) : pos);
    want = { ...want, playing, pos: to, at: now() };
    follow();
    render();
    send('film_set', { v: want.v, playing, pos: to });
  }
  const put = (text) => {
    const v = videoId(text);
    if (!v) return tell('Itu bukan tautan video YouTube. Salin dari tombol Bagikan di YouTube.', 5000);
    $('filmUrl').value = '';
    return send('film_load', { v });
  };

  function tick() {
    if (!isOpen()) return;
    renderStatus();
    if (!want) return;
    const end = length();
    const pos = Math.min(end || Infinity, wantPos());
    if (!sliding) {
      $('filmSeek').max = Math.max(1, Math.floor(end));
      $('filmSeek').value = Math.floor(pos);
    }
    $('filmTime').textContent = `${clock(sliding ? $('filmSeek').value : pos)} / ${clock(end)}`;
    if (!ready || document.hidden) return;
    const state = player.getPlayerState();
    // Browser menolak memutar sendiri: butuh satu ketukan di perangkat ini
    if (want.playing && state !== 1 && state !== 3 && !(end && wantPos() >= end - 1)) stuckAt ||= now();
    else stuckAt = 0;
    $('filmStart').hidden = !stuckAt || now() - stuckAt < 2500;
    if (want.playing && state === 1 && Math.abs(player.getCurrentTime() - wantPos()) > DRIFT) {
      if (now() - seekAt < patience) return;
      seekAt = now();
      patience = Math.min(30_000, patience * 1.6);
      quietUntil = now() + 1500;
      player.seekTo(wantPos(), true);
    } else if (now() - seekAt > 40_000) patience = 4000;
  }

  function load(state, by = null) {
    recent = state.recent;
    const joined = state.who.filter((id) => !who.includes(id) && id !== myId());
    if (isOpen() && who.length && joined.length) tell(`${joined.map(nameOf).filter(Boolean).join(', ')} ikut menonton.`);
    who = state.who;
    const before = want;
    want = state.film && { ...state.film, at: now() };
    if (by && by.id !== myId()) {
      const text = { play: 'melanjutkan videonya', pause: 'menjeda videonya', seek: `pindah ke ${clock(want?.pos)}`, load: 'memutar video baru' }[by.act];
      if (text) tell(`${by.name} ${text}.`);
    }
    if (want && (!before || before.turn !== want.turn || !player)) show();
    render();
  }

  function open() {
    send('film_open', {}, (ok, res) => {
      if (!ok) return;
      if (!isOpen()) {
        who = [];
        openDialog('filmDialog');
        hush(true);
        timer = setInterval(tick, 500);
      }
      load(res);
      onToggle();
    });
  }

  $('filmForm').addEventListener('submit', (e) => {
    e.preventDefault();
    put($('filmUrl').value);
  });
  $('filmPlay').addEventListener('click', () => want && set(!want.playing, wantPos()));
  $('filmBack').addEventListener('click', () => want && set(want.playing, wantPos() - 10));
  $('filmSkip').addEventListener('click', () => want && set(want.playing, wantPos() + 10));
  $('filmSeek').addEventListener('input', () => { sliding = true; });
  $('filmSeek').addEventListener('change', () => {
    sliding = false;
    if (want) set(want.playing, Number($('filmSeek').value));
  });
  $('filmFull').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else $('filmScreen').requestFullscreen?.().catch(() => tell('Layar penuh tidak didukung browser ini.'));
  });
  $('filmStart').addEventListener('click', () => {
    stuckAt = now();
    $('filmStart').hidden = true;
    follow();
  });
  document.addEventListener('visibilitychange', () => !document.hidden && isOpen() && follow());
  $('filmDialog').addEventListener('close', () => {
    clearInterval(timer);
    destroy();
    want = null;
    who = [];
    note = null;
    $('filmStart').hidden = true;
    hush(false);
    if (socket.connected) socket.emit('film_close', {});
    onToggle();
  });
  socket.on('film', (state, by) => isOpen() && load(state, by));

  return { open, tell, resume: () => isOpen() && open() };
}
