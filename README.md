# Introvert Room

Ruang virtual 2D malam hujan untuk maksimal 10 orang. Ada ruang Utama dan ruang Meeting. Batasnya bisa diubah lewat `MAX_PLAYERS` di `public/world.js` (tambahkan juga titik di `SPAWNS`).

## Jalankan di komputer sendiri

Butuh Node.js 20.12 atau lebih baru.

```bash
npm install
cp .env.example .env   # lalu isi ROOM_PASSWORD
npm start        # http://localhost:3000
```

`ROOM_PASSWORD` adalah satu kata sandi bersama untuk semua orang. Kalau kosong, siapa pun bisa masuk. Port bisa diganti lewat `PORT`. Setiap perubahan `.env` butuh restart server.

## Kontrol

| Aksi | Desktop | HP |
| --- | --- | --- |
| Jalan | WASD / panah / klik lantai | Tap lantai |
| Melihat sekeliling | Tahan klik lalu geser | Geser dengan satu jari |
| Duduk | Klik kursi, atau `E` untuk yang terdekat | Tap kursi |
| Berdiri | Klik lantai, jalan, atau `E` | Tap lantai |
| Mulai / selesai mengetik | `Enter` / `Esc` | Tap kolom pesan / tap ruangan |
| Elus kucing / buka papan catatan | Klik kucing atau papan di dinding | Tap; geser ruangan dulu kalau belum terlihat |
| Ambil kopi, buku, atau gitar | Klik mesin kopi, rak buku, atau gitar | Tap |
| Menyeruput kopi / memetik gitar | Tombol di atas kolom chat saat membawanya | Sama |
| Mengembalikan barang | Tombol Taruh, atau klik tempat asalnya | Sama |
| Putar musik untuk semua | Klik piringan hitam di bawah jendela, lalu pilih dari 12 lagu | Sama |
| Papan gambar bersama | Klik papan gambar di kiri jendela | Sama |
| Balas pesan / beri reaksi | Buka log chat, lalu tombol `…` di samping pesan | Sama |
| Lihat siapa di sini / voting keluarkan orang | Klik jumlah orang (mis. `3/10`) | Sama |
| Tic-tac-toe | Duduk berdua di meja tengah, tekan Tic-tac-toe, lalu lawan menerima ajakannya | Sama |
| Ganti gaya rambut | Tombol Gaya | Ikon gunting |
| Pindah ruangan | Tombol Meeting / Utama di kiri atas; Meeting langsung memakai voice | Sama |
| Voice chat di ruang utama | Tombol Voice untuk mendengar, lalu Bicara untuk menyalakan mikrofon | Sama |
| Share layar | Tombol Share layar di ruang meeting | Android: Bagikan foto, karena browsernya belum bisa share layar |

Klik kucing: avatar berjalan mendekat, lalu mengelusnya. Elus 5 kali beruntun (boleh bergantian) supaya ia berguling. Efek suara (dengkur dan gitar) bisa dimatikan lewat tombol suara. Tombol `?` menunjukkan semua benda yang bisa diklik.

## Struktur

```
server.js              Express + Socket.io, room di memory, semua validasi
public/world.js        Posisi kursi, rintangan, batas teks (dipakai server & klien)
public/scene.js        Semua gambar Canvas
public/app.js          Input, sinkronisasi, UI
public/audio.js        Hujan & lo-fi sintetis
public/rtc.js          Sambungan WebRTC antar browser
public/voice.js        Voice chat
public/denoise.js      Peredam bising RNNoise
public/screen.js       Share layar & foto di ruang meeting
public/weather.js      Jam & cuaca di luar jendela
public/icons.js        Ikon tombol & emote
deploy/nginx.conf      Contoh reverse proxy
```

## Deploy ke VPS Ubuntu

Arahkan DNS (A record) domain ke IP VPS, lalu pasang Docker dan Nginx:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo apt install -y nginx
```

Ambil kode dari GitHub, lalu jalankan:

```bash
git clone https://github.com/byRAonly/introvert-room.git
cd introvert-room
cp .env.example .env
openssl rand -hex 32                    # salin hasilnya untuk TURN_SECRET
curl -4 https://ifconfig.me             # IP publik VPS untuk TURN_HOST
nano .env                               # isi ROOM_PASSWORD, TURN_HOST, TURN_SECRET
sudo docker compose up -d --build
curl http://127.0.0.1:3000/healthz      # {"ok":true,"rooms":0}
```

Buka port untuk voice. Kalau penyedia VPS punya firewall sendiri di panelnya, buka port yang sama di sana:

```bash
sudo ufw allow 3478
sudo ufw allow 49160:49759/udp
```

Pasang reverse proxy. Isi `DOMAIN` dengan domainmu:

```bash
DOMAIN=room.domainkamu.com
sudo cp deploy/nginx.conf /etc/nginx/sites-available/introvert-room
sudo sed -i "s/room.contoh.com/$DOMAIN/" /etc/nginx/sites-available/introvert-room
sudo ln -s /etc/nginx/sites-available/introvert-room /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Aktifkan HTTPS:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d "$DOMAIN"
```

Bagian Nginx yang wajib untuk WebSocket (sudah ada di `deploy/nginx.conf`):

```nginx
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection $connection_upgrade;
```

Memperbarui aplikasi: `git pull`, lalu `sudo docker compose up -d --build`. Melihat log: `sudo docker compose logs -f`.

### Kalau voice tidak jalan

- Muncul "Browser hanya mengizinkan mikrofon di alamat HTTPS": situs dibuka lewat `http://` atau alamat IP. Pakai domain dengan HTTPS.
- Muncul "Suara dengan … tidak bisa tersambung": periksa `sudo docker compose logs turn`, isi `TURN_HOST`, dan port di atas. Setelah mengubah `.env`, jalankan `sudo docker compose up -d`.

## Perlu diketahui

- Catatan tempel dan gambar disimpan di `data/rooms.json` (di Docker: volume `room-data`), jadi tetap ada setelah restart. Ruangan yang 60 hari tidak dipakai dibersihkan.
- 20 pesan chat terakhir disimpan di memory server untuk orang yang baru masuk, tidak pernah ditulis ke disk, dan hilang saat ruangan kosong.
- Pemandangan jendela mengikuti jam perangkat, dan hujannya kadang reda. Untuk mencoba suasana lain, buka alamat dengan `?jam=17:45` atau `?hujan=0`.
- Kata kasar di nama, chat, dan catatan diganti `***`. Daftarnya di `kata-kasar.js`; restart server setelah mengubahnya. Ejaan yang sengaja diakali dan gambar di papan tetap bisa lolos.
- Voting mengeluarkan orang butuh minimal 3 orang dan persetujuan lebih dari separuh orang lainnya. Yang dikeluarkan tidak bisa masuk selama 15 menit dari perangkat atau IP yang sama; kalau IP-nya dipakai bersama orang lain di ruangan, hanya tab itu yang ditolak. Kalau ia terus kembali, ganti `ROOM_PASSWORD`.
- Mendengar voice bisa tanpa mikrofon dan tanpa HTTPS. Berbicara dan share layar butuh HTTPS (atau `localhost`). Suaranya langsung antar browser dan terenkripsi; server hanya mengantar perkenalan lewat Socket.io. Kalau jaringan memblokir sambungan langsung, suara dan layar diteruskan oleh coturn di VPS, tetap terenkripsi. Browser menghubungi server STUN publik Cloudflare dan Google, dan IP peserta bisa terlihat oleh peserta voice lain.
- Orang yang sedang di ruang Meeting tetap terlihat di ruang Utama dengan kacamata VR; barang bawaannya ditaruh.
- Ruang meeting adalah saluran voice terpisah: suaranya tidak terdengar di ruang Utama, dan sebaliknya. Siapa pun di ruangan bisa masuk, jadi meeting ini tidak privat. Hanya satu orang yang bisa berbagi layar pada satu waktu.
- Share layar dikirim terpisah ke tiap penonton. Upload pembaginya paling banyak sekitar 8 Mbps (2,5 Mbps per penonton).
- coturn memakai port 3478 (UDP dan TCP). Jaringan yang hanya mengizinkan port 443 tetap tidak bisa memakai voice. Sensor kata kasar tidak berlaku untuk suara.
- Lagu pindah sendiri tiap 4 menit (`SONG_MINUTES`).
- Untuk memasang di HP: buka lewat HTTPS, lalu pilih "Tambahkan ke layar utama" di menu browser.
- Kucing pindah tempat rata-rata tiap 90 detik (`CAT_SECONDS`).
- Jalankan satu instance saja. Beberapa instance butuh penyimpanan bersama (mis. Redis).
- Siapa pun yang tahu alamat web dan kata sandinya bisa masuk. Salah kata sandi 10 kali memblokir IP itu selama 5 menit.
- Warna baju tidak boleh sama dalam satu ruangan, jadi jumlah `COLORS` harus minimal `MAX_PLAYERS`.
