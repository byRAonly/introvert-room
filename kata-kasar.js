// Sensor kata kasar. Ubah daftar di bawah sesuai selera, lalu restart server.
// Tulis kata dasarnya saja, huruf kecil: variasi seperti "4nj1ng", "anjiiing", dan "a.n.j.i.n.g" ikut tertangkap.
// Hanya kata utuh yang disensor, jadi "tai" tidak mengenai "pantai".

const INDONESIA = `
  anjing anjg anjng ajg asu babi bajingan bangsat bgst brengsek bego goblok goblog gblk tolol
  kontol kntl memek mmk pepek ngentot ngentod entot ngntt jembut jancok jancuk dancok jncok
  lonte perek keparat kampret pantek pukimak kimak puki tai bencong
`;
const INGGRIS = `
  fuck motherfuck shit bullshit bitch asshole bastard cunt pussy whore slut nigger nigga faggot retard
`;

const words = (list) => list.trim().split(/\s+/);
/** Tiap huruf boleh diulang: "bego" cocok dengan "begooo". */
const stretchy = (word) => word.replace(/(.)\1*/g, (run, letter) => `${letter}{${run.length},}`);
const alternatives = (list) => words(list).map(stretchy).join('|');
const PATTERN = new RegExp(
  `^(?:(?:${alternatives(INDONESIA)})(?:n+y+a+|m+u+|k+u+|l+a+h+)?|(?:${alternatives(INGGRIS)})(?:s+|e+d+|i+n+g*|e+r+s*|y+)?)$`,
);

const DIGITS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g' };
const SYMBOLS = { '@': 'a', $: 's', '!': 'i' };
const SPLIT = /([^\p{L}\p{N}@$!]+)/u;

function isRude(part) {
  const plain = part.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  if (!/\p{L}/u.test(plain)) return false; // angka atau tanda baca saja
  const letters = plain.replace(/\d/g, (d) => DIGITS[d] ?? d);
  // Simbol bisa berarti huruf ("b@ngsat") atau sekadar tanda baca ("bangsat!")
  return PATTERN.test(letters.replace(/[@$!]/g, (s) => SYMBOLS[s]).replace(/[^\p{L}]/gu, ''))
    || PATTERN.test(letters.replace(/[^\p{L}]/gu, ''));
}

/** Ganti kata kasar dengan ***. */
export function censor(text) {
  return text
    // Huruf yang dieja satu-satu: "a n j i n g", "a.n.j.i.n.g"
    .replace(/(?<![\p{L}\p{N}])[\p{L}\p{N}@$!](?:[\s._*-]+[\p{L}\p{N}@$!](?![\p{L}\p{N}])){2,}/gu, (run) => (isRude(run) ? '***' : run))
    .split(' ')
    .map((token) => {
      const parts = token.split(SPLIT).map((part) => (isRude(part) ? '***' : part)).join('');
      return parts === token && /^[^/:]+$/.test(token) && isRude(token) ? '***' : parts;
    })
    .join(' ');
}
