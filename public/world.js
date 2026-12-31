// Data dunia & aturan yang dipakai bersama oleh server.js dan klien.
// Ubah posisi perabot di sini, lalu sesuaikan gambarnya di scene.js.

export const W = 1400;
export const H = 800;

export const FLOOR = { left: 40, right: 1360, top: 345, bottom: 775 };

// x,y = posisi avatar saat duduk; exitX,exitY = titik di lantai untuk duduk/berdiri.
export const SEATS = {
  left: { kind: 'chair', x: 588, y: 560, exitX: 580, exitY: 615, dir: 'right' },
  right: { kind: 'chair', x: 812, y: 560, exitX: 820, exitY: 615, dir: 'left' },
  sofa1: { kind: 'sofa', x: 247, y: 468, exitX: 247, exitY: 500, dir: 'down' },
  sofa2: { kind: 'sofa', x: 333, y: 468, exitX: 333, exitY: 500, dir: 'down' },
  stool1: { kind: 'stool', x: 1150, y: 440, exitX: 1150, exitY: 474, dir: 'right' },
  stool2: { kind: 'stool', x: 1260, y: 440, exitX: 1260, exitY: 474, dir: 'left' },
  bean1: { kind: 'bean', x: 975, y: 628, exitX: 975, exitY: 668, dir: 'right' },
  bean2: { kind: 'bean', x: 1085, y: 590, exitX: 1085, exitY: 632, dir: 'down' },
  bean3: { kind: 'bean', x: 1195, y: 628, exitX: 1195, exitY: 668, dir: 'left' },
  bean4: { kind: 'bean', x: 1170, y: 730, exitX: 1096, exitY: 728, dir: 'left' },
};
export const SIT_RANGE = 90;

// Tempat kucing tidur. `kind` = jenis tempat duduk di dekatnya; kucing suka menyusul orang yang duduk.
export const CAT_SPOTS = [
  { x: 290, y: 655 }, // bantalnya sendiri
  { x: 700, y: 650, kind: 'chair' },
  { x: 290, y: 560, kind: 'sofa' },
  { x: 1205, y: 540, kind: 'stool' },
  { x: 1030, y: 705, kind: 'bean' },
  { x: 540, y: 405 },
  { x: 468, y: 690, kind: 'bowl' }, // hanya didatangi saat mangkuknya diisi
];
export const BOWL = CAT_SPOTS.at(-1);
export const BOWL_AT = { x: 424, y: 693 };
export const BOWL_SPOT = { x: 392, y: 716, dir: 'right' }; // tempat berdiri untuk mengisinya
export const CAT_SPEED = 75; // px per detik

export const PET_RANGE = 30;

// Barang yang bisa dibawa, dan tempat berdiri untuk mengambil/menaruhnya. Gitar hanya ada satu.
export const ITEMS = {
  coffee: { label: 'kopi', x: 1325, y: 428, dir: 'up' },
  water: { label: 'air', x: 1132, y: 428, dir: 'up' },
  book: { label: 'buku', x: 175, y: 362, dir: 'up' },
  guitar: { label: 'gitar', x: 1251, y: 616, dir: 'right', single: true },
};
export const ITEM_RANGE = 40;
export const ITEM_MS = 480; // lama barang berpindah antara tangan dan tempatnya
export const BREW_MS = 24_000; // lama menyeduh kopi (sesuai durasi moka-brew.mp3)
export const WATER_MS = 1000; // lama mengambil air dari galon
export const FRESHENER_MS = 1000; // lama semprotan air freshener (air-freshener.mp3)
export const VR_MS = 1100; // lama memasang / melepas kacamata VR saat masuk / keluar Meeting
export const SIP_MS = 3000; // lama satu seruputan kopi / air (sesuai durasi slurp.mp3)
// Baris atas mayor, bawah minor; nadanya di CHORD_NOTES, audio.js
export const CHORDS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Cm', 'Dm', 'Em', 'Fm', 'Gm', 'Am', 'Bm'];

export const MAX_PLAYERS = 10;

// Satu titik muncul per orang, supaya tidak bertumpuk saat baru masuk.
export const SPAWNS = [
  { x: 640, y: 700 }, { x: 760, y: 700 }, { x: 520, y: 700 }, { x: 880, y: 700 }, { x: 1000, y: 710 },
  { x: 430, y: 560 }, { x: 940, y: 540 }, { x: 1050, y: 480 }, { x: 460, y: 430 }, { x: 930, y: 430 },
];

// Area yang tidak bisa diinjak (dihitung dari titik kaki avatar).
export const OBSTACLES = [
  { x: 530, y: 490, w: 340, h: 98 }, // meja + kursi
  { x: 1050, y: 300, w: 350, h: 108 }, // konter kopi
  { x: 208, y: 622, w: 164, h: 62 }, // bantal kucing
  { x: 98, y: 425, w: 64, h: 32 }, // lampu lantai
  { x: 1296, y: 726, w: 104, h: 74 }, // tanaman kanan
  { x: 0, y: 720, w: 125, h: 80 }, // tanaman kiri
  { x: 185, y: 420, w: 210, h: 58 }, // sofa
  { x: 1120, y: 400, w: 60, h: 50 }, // bangku konter
  { x: 1230, y: 400, w: 60, h: 50 },
  { x: 930, y: 604, w: 90, h: 38 }, // bean bag
  { x: 1040, y: 566, w: 90, h: 38 },
  { x: 1150, y: 604, w: 90, h: 38 },
  { x: 1125, y: 706, w: 90, h: 38 },
  { x: 1064, y: 654, w: 42, h: 24 }, // lentera
  { x: 1262, y: 588, w: 56, h: 26 }, // gitar
  { x: 868, y: 330, w: 154, h: 36 }, // meja piringan hitam
  { x: 412, y: 330, w: 92, h: 46 }, // papan gambar
];

export const EMOTES = ['wave', 'coffee', 'heart', 'nod', 'sleepy', 'laugh', 'clap', 'shock', 'dance'];

// Piringan hitam: tempat berdiri + daftar lagu (nadanya di SONGS, audio.js, dengan urutan yang sama)
export const PLAYER_SPOT = { x: 945, y: 378, dir: 'up' };
export const TRACKS = [
  { title: 'Hujan di Kaca', mood: 'Lo-fi santai' },
  { title: 'Lampu Kota', mood: 'Lo-fi pelan' },
  { title: 'Cangkir Terakhir', mood: 'Lo-fi hangat' },
  { title: 'Tetes di Atap', mood: 'Kotak musik' },
  { title: 'Kucing di Jendela', mood: 'Waltz ringan' },
  { title: 'Sofa Hari Minggu', mood: 'Gitar petik' },
  { title: 'Kereta Terakhir', mood: 'Synth malam' },
  { title: 'Kopi Susu', mood: 'Bossa nova' },
  { title: 'Bintang Redup', mood: 'Ambient, tanpa ketukan' },
  { title: 'Buku Bekas', mood: 'Jazz kafe' },
  { title: 'Selimut Wol', mood: 'Lo-fi mengantuk' },
  { title: 'Sebelum Subuh', mood: 'Gitar sendu' },
];

// Papan gambar bersama
export const PAINT = {
  w: 1000, h: 600, maxPoints: 20000,
  colors: ['#3a2630', '#c8453d', '#e0a03b', '#5f9a63', '#3f7fae', '#8d63ad', '#fff8ea'], // terakhir = penghapus
  sizes: [5, 12, 28],
};

// Puzzle bersama di meja tengah. Bingkai gambarnya di x,y berukuran pw x ph; sisanya tempat keping berserakan.
export const PUZZLE = {
  w: 800, h: 920, x: 100, y: 30, pw: 600, ph: 450,
  sizes: { 12: [4, 3], 24: [6, 4], 48: [8, 6] }, // jumlah keping -> kolom, baris
  maxPhotos: 12, photoBytes: 300_000, // gambar unggahan per ruangan, dan ukuran tiap berkasnya
  pictures: ['Senja di Pantai', 'Balon Udara', 'Kucing Berdua', 'Kebun Kincir'], // gambarnya di puzzle.js, urutannya sama
};

// Reaksi untuk pesan di log chat (nama ikon di icons.js)
export const REACTIONS = ['heart', 'laugh', 'clap', 'shock', 'nod'];

/** Minimal orang di ruangan supaya bisa voting mengeluarkan seseorang. */
export const VOTE_MIN_PLAYERS = 3;

export const GENDERS = { l: 'Laki-laki', p: 'Perempuan' };

// Gaya rambut per gender; yang pertama jadi bawaan. Bentuknya digambar di scene.js
export const HAIRS = {
  l: { pendek: 'Pendek', jabrik: 'Jabrik', keriting: 'Keriting', belah: 'Belah tengah' },
  p: { panjang: 'Panjang', bob: 'Bob', kuncir: 'Kuncir kuda', kuncir2: 'Kuncir dua', cepol: 'Cepol' },
};
export const hairFor = (gender, hair) => (Object.hasOwn(HAIRS[gender], hair ?? '') ? hair : Object.keys(HAIRS[gender])[0]);

// Tiap orang di ruangan memakai warna berbeda, jadi jumlahnya harus >= MAX_PLAYERS.
export const COLORS = {
  '#c8553d': 'Bata',
  '#e0a03b': 'Madu',
  '#6f9a6a': 'Lumut',
  '#3f8f95': 'Toska',
  '#5b74c4': 'Denim',
  '#9a6bb5': 'Lavender',
  '#d7819b': 'Mawar',
  '#d9d2c5': 'Gandum',
  '#8fc7e8': 'Langit',
  '#b9cc4a': 'Limau',
  '#8a6248': 'Cokelat',
  '#5c5f6e': 'Arang',
};

export const NOTE_COLORS = ['#f6d978', '#f2a9a0', '#a9d6b8', '#a8c8ec'];

export const LIMITS = { name: 16, password: 64, chat: 240, note: 120, notes: 20, history: 20 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const clampTo = (floor, x, y) => ({ x: clamp(x, floor.left, floor.right), y: clamp(y, floor.top, floor.bottom) });
const blockedIn = (floor, obstacles, x, y) => x < floor.left || x > floor.right || y < floor.top || y > floor.bottom
  || obstacles.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h);

export const clampToFloor = (x, y) => clampTo(FLOOR, x, y);
export const isBlocked = (x, y) => blockedIn(FLOOR, OBSTACLES, x, y);

/** Tempat berdiri untuk mengelus, per tempat tidur kucing; handX,handY = titik yang disentuh tangan. */
export const PET_SPOTS = CAT_SPOTS.map(({ x, y }) => [
  { x: x + 84, y: y + 21, dir: 'left', handX: x + 43, handY: y - 25 },
  { x: x - 84, y: y + 21, dir: 'right', handX: x - 43, handY: y - 39 },
  { x: x + 42, y: y - 39, dir: 'down', handX: x + 32, handY: y - 41 },
  { x: x - 44, y: y - 39, dir: 'down', handX: x - 30, handY: y - 49 },
].filter((s) => !isBlocked(s.x, s.y)));

/* ---------- Pencarian jalur (BFS di grid + pelurusan garis) ---------- */

const CELL = 20;
const COLS = W / CELL;
const ROWS = H / CELL;
const center = (i) => ({ x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL });

/** Pencari jalur untuk satu ruangan. */
function createPathfinder(floor, blocked) {
  const FREE = Array.from({ length: COLS * ROWS }, (_, i) => {
    const c = center(i);
    return !blocked(c.x, c.y);
  });

  function nearestFreeCell(x, y) {
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < FREE.length; i++) {
      if (!FREE[i]) continue;
      const c = center(i);
      const d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  function lineIsClear(a, b) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (blocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
    }
    return true;
  }

  /** Mengembalikan daftar titik yang harus dilalui dari `from` ke dekat `to`. */
  function findPath(from, to) {
    let goal = clampTo(floor, to.x, to.y);
    const goalCell = nearestFreeCell(goal.x, goal.y);
    if (blocked(goal.x, goal.y)) goal = center(goalCell);
    if (lineIsClear(from, goal)) return [goal];

    const startCell = nearestFreeCell(from.x, from.y);
    const prev = new Int32Array(FREE.length).fill(-1);
    prev[startCell] = startCell;
    const queue = [startCell];
    for (let q = 0; q < queue.length && prev[goalCell] === -1; q++) {
      const cur = queue[q];
      const cx = cur % COLS;
      const cy = Math.floor(cur / COLS);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const next = ny * COLS + nx;
        if (!FREE[next] || prev[next] !== -1) continue;
        if (dx && dy && (!FREE[cy * COLS + nx] || !FREE[ny * COLS + cx])) continue; // jangan potong sudut
        prev[next] = cur;
        queue.push(next);
      }
    }
    if (prev[goalCell] === -1) return [];

    const cells = [];
    for (let c = goalCell; c !== startCell; c = prev[c]) cells.push(center(c));
    const points = [from, center(startCell), ...cells.reverse(), goal];

    const path = [];
    let i = 0;
    while (i < points.length - 1) {
      let j = points.length - 1;
      while (j > i + 1 && !lineIsClear(points[i], points[j])) j--;
      path.push(points[j]);
      i = j;
    }
    return path;
  }

  return findPath;
}

export const findPath = createPathfinder(FLOOR, isBlocked);

/* ---------- Ruang meeting ---------- */

// Koordinat jalan di ruang meeting, sama untuk semua perangkat. Tata letak HP di scene-meeting.js menggambarnya dengan
// menarik atau merapatkan ruangan di titik-titik `xs` dan `ys`, jadi tepi rintangan di bawah harus ada di sana.
export const MEETING = {
  floor: { left: 60, right: 1340, top: 380, bottom: 738 },
  obstacles: [
    { x: 300, y: 446, w: 800, h: 262 }, // meja dengan kursi di belakang dan depannya
    { x: 225, y: 545, w: 950, h: 65 }, // kursi di kedua ujung meja
    { x: 60, y: 380, w: 100, h: 50 }, // tanaman
    { x: 1240, y: 380, w: 100, h: 50 },
  ],
  xs: [60, 160, 225, 300, 1100, 1175, 1240, 1340],
  ys: [380, 430, 446, 545, 610, 708, 738],
};
/** Titik di lantai untuk duduk/berdiri. Diisi berurutan, letak kursinya di scene-meeting.js; jumlahnya harus >= MAX_PLAYERS. */
export const MEETING_SEATS = [
  { exitX: 618, exitY: 438 }, { exitX: 782, exitY: 438 }, { exitX: 455, exitY: 438 }, { exitX: 945, exitY: 438 },
  { exitX: 212, exitY: 586 }, { exitX: 1188, exitY: 586 },
  { exitX: 620, exitY: 718 }, { exitX: 780, exitY: 718 }, { exitX: 460, exitY: 718 }, { exitX: 940, exitY: 718 },
];

export const clampToMeeting = (x, y) => clampTo(MEETING.floor, x, y);
export const isMeetingBlocked = (x, y) => blockedIn(MEETING.floor, MEETING.obstacles, x, y);
export const findMeetingPath = createPathfinder(MEETING.floor, isMeetingBlocked);
