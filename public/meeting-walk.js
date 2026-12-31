// Jalan, duduk, dan berdiri di ruang meeting. Posisinya terpisah dari ruang Utama: `p.stroll` hanya ada selama orangnya berdiri.
import { MEETING, MEETING_SEATS, findMeetingPath, isMeetingBlocked } from './world.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const begin = ({ x, y, dir }) => ({ x, y, tx: x, ty: y, dir, moving: false, walk: 0, stride: 0 });

/** `me()` = pemain kita, `people()` = semua orang di meeting, `emit` tanpa jawaban, `send` dengan jawaban. */
export function createMeetingWalk({ me, people, send, emit, toast, facing, speed, every }) {
  let path = [];
  let target = null; // nomor kursi yang dituju
  let pending = null; // 'sit' | 'stand' selama menunggu jawaban server
  let last = { at: 0 };

  function stop() {
    path = [];
    target = null;
  }

  /** Terapkan keadaan dari server ke pemain `p`. */
  function apply(p, data, isMe) {
    const { meetingSeat: seat, meetingAt: at } = data;
    if (isMe && pending === 'stand' && seat !== null) return; // sudah berdiri duluan di layar sendiri
    p.meetingSeat = seat;
    if (!at) {
      p.stroll = null;
      if (isMe) stop();
    } else if (!p.stroll) p.stroll = begin(at);
    else if (!isMe) Object.assign(p.stroll, { tx: at.x, ty: at.y, dir: at.dir });
  }

  function report(s, now) {
    if (s.x === last.x && s.y === last.y && s.dir === last.dir) return;
    last = { x: s.x, y: s.y, dir: s.dir, at: now };
    emit('meeting_move', { x: s.x, y: s.y, dir: s.dir });
  }

  function stand() {
    const p = me();
    if (!p || p.stroll || pending || !MEETING_SEATS[p.meetingSeat]) return false;
    const { exitX, exitY } = MEETING_SEATS[p.meetingSeat];
    p.meetingSeat = null;
    p.stroll = begin({ x: exitX, y: exitY, dir: 'down' });
    pending = 'stand';
    send('meeting_stand', {}, () => { pending = null; });
    return true;
  }

  function walkTo(point) {
    const p = me();
    if (!p || pending === 'sit' || (!p.stroll && !stand())) return false;
    stop();
    path = findMeetingPath(p.stroll, point);
    return true;
  }

  function sitAt(seat) {
    if (me()?.meetingSeat === seat) return;
    const sitter = people().find((p) => p.meetingSeat === seat);
    if (sitter) toast(`Kursi itu dipakai ${sitter.name}.`);
    else if (walkTo({ x: MEETING_SEATS[seat].exitX, y: MEETING_SEATS[seat].exitY })) target = seat;
  }

  /** Berdiri kalau sedang duduk; kalau berdiri, ke kursi kosong terdekat. */
  function toggle() {
    const p = me();
    if (!p?.stroll) return void stand();
    const taken = new Set(people().map((o) => o.meetingSeat));
    const reach = (i) => distance(p.stroll, { x: MEETING_SEATS[i].exitX, y: MEETING_SEATS[i].exitY });
    const [nearest] = [...MEETING_SEATS.keys()].filter((i) => !taken.has(i)).sort((a, b) => reach(a) - reach(b));
    if (nearest !== undefined) sitAt(nearest);
  }

  function moveMe(p, kx, ky, dt, now) {
    if (pending === 'sit') return;
    if ((kx || ky) && !p.stroll && !stand()) return;
    const s = p.stroll;
    if (!s) return;
    if (kx || ky) {
      stop();
      const step = (speed * dt) / Math.max(1, Math.hypot(kx, ky)); // analog setengah = jalan pelan
      if (!isMeetingBlocked(s.x + kx * step, s.y)) s.x += kx * step;
      if (!isMeetingBlocked(s.x, s.y + ky * step)) s.y += ky * step;
      s.dir = facing(kx, ky, s.dir);
      s.moving = true;
    } else if (path.length) {
      let left = speed * dt;
      while (left > 0 && path.length) {
        const d = distance(path[0], s);
        if (d > 1) s.dir = facing(path[0].x - s.x, path[0].y - s.y, s.dir);
        const f = d <= left ? 1 : left / d;
        s.x += (path[0].x - s.x) * f;
        s.y += (path[0].y - s.y) * f;
        left -= d;
        if (f === 1) path.shift();
      }
      s.moving = true;
    }
    if (!path.length && target !== null && !pending) {
      const seat = target;
      target = null;
      report(s, now); // server memeriksa jaraknya ke kursi
      pending = 'sit';
      send('meeting_sit', { seat }, () => { pending = null; });
    } else if (now - last.at >= every && pending !== 'stand') report(s, now);
  }

  /** Satu frame untuk semua orang; `kx`, `ky` = arah dari tombol atau stick kita. */
  function update(kx, ky, dt, now) {
    const self = me();
    for (const p of people()) {
      if (p.stroll) p.stroll.moving = false;
      if (p === self) moveMe(p, kx, ky, dt, now);
      else if (p.stroll) {
        const s = p.stroll;
        const d = Math.hypot(s.tx - s.x, s.ty - s.y);
        s.moving = d > 2.5;
        const k = d > 320 || d < 0.3 ? 1 : 1 - Math.exp(-11 * dt);
        s.x += (s.tx - s.x) * k;
        s.y += (s.ty - s.y) * k;
      }
      const s = p.stroll;
      if (!s) continue;
      s.stride += ((s.moving ? 1 : 0) - s.stride) * (1 - Math.exp(-14 * dt));
      s.walk = s.moving || s.stride > 0.02 ? s.walk + dt * 11 : 0;
    }
  }

  return {
    apply, update, stop, walkTo, sitAt, toggle,
    /** Orang lain bergerak. */
    moved(p, at) {
      if (p.stroll) Object.assign(p.stroll, { tx: at.x, ty: at.y, dir: at.dir });
    },
  };
}
