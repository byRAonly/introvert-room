// Suasana di luar jendela mengikuti jam perangkat; hujan datang dan reda sama untuk semua orang.
// Untuk mencoba: buka alamat dengan ?jam=17:45 dan/atau ?hujan=0 (atau 1).

const query = new URLSearchParams(location.search);
const fixedHour = /^\d{1,2}:\d{2}$/.test(query.get('jam') ?? '')
  ? Number(query.get('jam').split(':')[0]) + Number(query.get('jam').split(':')[1]) / 60 : null;
const fixedRain = query.has('hujan') ? Number(query.get('hujan') !== '0') : null;

const KEYS = [
  [0, 'night'], [4.7, 'night'], [5.7, 'dawn'], [7, 'day'], [16.3, 'day'], [17.8, 'dusk'], [18.8, 'night'], [24, 'night'],
];
const DAYLIGHT = { night: 0, dawn: 0.45, day: 1, dusk: 0.4 };
const SLOT_MS = 20 * 60_000;
const CHANGE_MS = 90_000;

function isWet(slot) {
  let x = Math.imul(slot ^ 0x5bd1e995, 0x27d4eb2d);
  x ^= x >>> 15;
  return (x >>> 0) % 100 < 65;
}

/** -> { from, to, mix, daylight, rain } dengan mix, daylight, rain bernilai 0..1 */
export function outside(date = new Date()) {
  const hour = fixedHour ?? date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const i = Math.max(1, KEYS.findIndex(([h]) => h > hour));
  const [h0, from] = KEYS[i - 1];
  const [h1, to] = KEYS[i];
  const mix = (hour - h0) / (h1 - h0);

  const now = date.getTime();
  const slot = Math.floor(now / SLOT_MS);
  const change = Math.min(1, (now % SLOT_MS) / CHANGE_MS);
  const rain = fixedRain ?? Number(isWet(slot - 1)) * (1 - change) + Number(isWet(slot)) * change;
  return { from, to, mix, daylight: DAYLIGHT[from] * (1 - mix) + DAYLIGHT[to] * mix, rain };
}
