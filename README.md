# Introvert Room

Ruang virtual 2D malam hujan. Tiap host membuat ruangannya sendiri, masing-masing untuk maksimal 10 orang. Di dalamnya ada ruang Utama dan ruang Meeting. Batasnya bisa diubah lewat `MAX_PLAYERS` di `public/world.js` (tambahkan juga titik di `SPAWNS`, dan kursi meeting di `MEETING_SEATS` serta `public/scene-meeting.js`).

## Jalankan di komputer sendiri

Butuh Node.js 20.12 atau lebih baru.

```bash
npm install
npm start        # http://localhost:3000
```

Port bisa diganti lewat `PORT` di `.env` (contohnya di `.env.example`). Setiap perubahan `.env` butuh restart server.

## Ruangan, host & kode undangan

Layar masuk punya tiga pilihan:

- **Buat baru**: membuat ruangan sendiri dengan kata sandi host (minimal 8 karakter). Server membuat kode undangan acak.
- **Diundang**: masuk sebagai tamu dengan kode atau tautan undangan, tanpa kata sandi.
- **Saya host**: masuk lagi ke ruangan sendiri dengan kode ruangan dan kata sandi host. Kode lama yang sudah diganti tetap berlaku di sini.

Yang perlu diketahui:

- Tiap ruangan terpisah: orang, obrolan, voice, catatan, gambar, dan puzzle-nya tidak bercampur.
- Host melihat kode, mengganti kode, dan mengganti kata sandi lewat jumlah orang (mis. `3/10`) > **Undang teman**. Siapa pun yang masuk dengan kata sandi adalah host.
- Setelah kode diganti, yang sudah di dalam tetap di dalam, tapi butuh kode baru kalau keluar atau koneksinya terputus.
- Batasnya 200 ruangan per server (`MAX_ROOMS`) dan 10 ruangan baru per IP per hari (`ROOMS_PER_DAY`). Ruangan yang 60 hari tidak dipakai dihapus beserta isinya.
- Kata sandi disimpan sebagai hash di `data/access.json`, jadi tidak bisa dibaca kembali kalau lupa.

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
| Puzzle bersama | Duduk di meja tengah, tekan Puzzle, pilih gambar (atau tambahkan gambar sendiri) dan jumlah keping; teman ikut dari kursi seberang | Sama |
| Rakit balok bersama | Duduk di meja tengah, tekan Rakit balok, pilih tokoh atau rakit bebas; pilih balok lalu ketuk tempatnya | Sama |
| Petualangan berdua | Klik jam dinding, pilih satu dari lima bab, lalu masing-masing pilih satu peran | Sama |
| Gulat Hewan (2-8 orang) | Tombol Gulat di bar atas, pilih hewan, lalu Mulai | Ikon tapak di bar atas |
| Seri 3D "Rumah Pukul 11.11" | Klik jam dinding, lalu Rumah Pukul 11.11 | Sama |
| Main dengan stick (Xbox, PlayStation, dan sejenisnya) | Analog kiri atau D-pad untuk jalan, tombol bawah (A / ✕) untuk memakai benda yang menyala. Saat duduk, arah memilih permainan dan tombol kanan (B / ○) untuk berdiri; saat membawa barang, D-pad memilih tombolnya. Tombol Menu / Options untuk memilih tombol di layar | Sama, kalau stick-nya tersambung ke HP |
| Keyboard di petualangan | WASD / panah untuk jalan, `E` pakai benda, `Spasi` dan `Q` tindakan, `1`-`4` simbol atau gaya dansa | - |
| Fitur berdua (pasangan, surat, titipan, dan lainnya) | Tombol Kita, atau klik orangnya | Sama |
| Ganti gaya rambut | Tombol Gaya | Ikon gunting |
| Pindah ruangan | Tombol Meeting / Utama di kiri atas; Meeting langsung memakai voice | Sama |
| Voice chat di ruang utama | Tombol Voice untuk mendengar, lalu Bicara untuk menyalakan mikrofon | Sama |
| Share layar | Tombol Share layar di ruang meeting; tampil di TV. Klik TV untuk memperbesar | Android: Bagikan foto, karena browsernya belum bisa share layar |
| Jalan di ruang meeting | WASD / panah / klik lantai; klik kursi kosong untuk duduk, atau `E` untuk berdiri dan duduk di kursi terdekat | Tap lantai / tap kursi |
| Papan catatan di ruang meeting | Klik papan di kanan TV (isinya sama dengan papan di ruang Utama) | HP tegak: buka dari ruang Utama |

Klik kucing: avatar berjalan mendekat, lalu mengelusnya. Elus 5 kali beruntun (boleh bergantian) supaya ia berguling. Efek suara (dengkur dan gitar) bisa dimatikan lewat tombol suara. Tombol `?` menunjukkan semua benda yang bisa diklik.

## Kita berdua

Tekan **Kita**, pilih orangnya, lalu tunggu persetujuannya. Satu ruangan punya satu pasangan.

| Fitur | Cara memakai |
| --- | --- |
| Gandengan, peluk, dansa | Klik orangnya, lalu pilih. Bisa dengan siapa saja, dan selalu perlu disetujui. Bersandar muncul saat duduk berdua di sofa |
| Pertanyaan malam ini | Satu pertanyaan per hari. Jawaban baru terbuka setelah keduanya menjawab, lalu tersimpan di buku harian |
| Surat bersegel | Klik rak surat di bawah jendela. Isinya baru dikirim ke penerima pada tanggal yang dipilih |
| Titip sesuatu | Kopi, bunga, atau pelukan untuk yang sedang tidak ada, menunggu di meja bawah jendela |
| Hari spesial | Klik kalender. Ruangan berhias sendiri pada harinya |
| Melihat bintang | Klik jendela. Tiap kenangan menjadi satu bintang di rasi kalian |
| Bioskop sofa | Tempel tautan YouTube. Putar, jeda, dan geser berlaku untuk semua yang ikut menonton |
| Kucing | Klik mangkuknya untuk memberi makan. Ia tumbuh, bisa dinamai dan didandani, dan lebih sering mendekati yang paling menyayanginya |

- Pasangan dikenali dari perangkat, bukan dari nama. Untuk memakai perangkat lain, masuk dari sana, tekan Kita, lalu minta persetujuan dari perangkat yang sudah tersambung.
- Surat, jawaban, dan isi bintang tidak dikirim ke orang lain di ruangan. Di server semuanya tersimpan sebagai teks biasa di `data/rooms.json`, jadi pengelola server bisa membacanya.
- Mengakhiri pasangan menghapus semua surat, jawaban, titipan, dan kenangan.
- Bioskop memuat pemutar dari YouTube di tiap perangkat, jadi YouTube melihat alamat IP penonton. Video yang pemiliknya melarang diputar di situs lain tidak bisa ditonton di sini.
- Kucing mau makan lagi setelah 3 jam (`CAT_MEAL_MINUTES`).

## Rumah Pukul 11.11 (seri 3D untuk berdua)

Lima episode bersambung: Bengkel Jam, Rumah Kaca, Perpustakaan Surat, Loteng, dan Menara Jam. Tiap pemain memakai perangkat dan kameranya sendiri, dan melihat hal yang berbeda: Si Terang melihat kenangan Nala, Si Gema melihat kenangan Bayu. Teka-tekinya baru bisa dipecahkan setelah keduanya saling bercerita.

| Aksi | Keyboard & mouse | Stick | HP | Remote TV |
| --- | --- | --- | --- | --- |
| Jalan | WASD / panah, atau klik lantai | Analog kiri | Jempol kiri | Panah |
| Kamera | Seret mouse, atau `Q` / `R` | Analog kanan, LB / RB | Jempol kanan | Mengikuti sendiri |
| Pakai benda | `E` / Enter, atau klik bendanya | A / ✕ | Pakai | OK |
| Mundur dari mesin | Esc | B / ○ | Mundur | Pilih Mundur |
| Menunjuk sesuatu ke teman | `F` | X / □ | Tunjuk | - |
| Peta, tas, dan jurnal | `M` | Menu | Tombol tiga titik | OK di tempat kosong |

- Progres tersimpan per ruangan. Kalau salah satu keluar atau sinyalnya putus, permainan menunggu lalu lanjut dari titik yang sama.
- Petunjuk terbuka bertahap setelah beberapa menit di teka-teki yang sama (`HINT_SECONDS`). Kalau semua petunjuk sudah keluar, teka-tekinya bisa dilewati asal berdua setuju.
- Butuh browser dengan WebGL2. Di perangkat lemah gambarnya otomatis lebih ringan; bisa diganti di menu.

## Gulat Hewan (3D, 2-8 orang)

Meja tengah berubah jadi arena raksasa. Satu pertandingan terdiri dari enam ronde, dan poin terbanyak jadi juara:

1. **Gulat Meja**: pukul sampai pingsan, angkat, lempar ke luar. Yang terakhir bertahan menang.
2. **Raja Bantal**: paling lama berdiri di tengah bantal.
3. **Meja Menyusut**: pinggir meja runtuh tiap 8 detik.
4. **Rebutan Ikan**: dua tim, bawa ikan ke keranjang sendiri.
5. **Sepak Bola Hewan**: dua tim, bolanya gulungan wol.
6. **Kabur dari Kucing Raksasa**: hindari cakarnya dan lompati ekornya. Semua yang selamat dapat poin.

| Aksi | Keyboard & mouse | Stick | HP |
| --- | --- | --- | --- |
| Jalan | WASD / panah | Analog kiri | Jempol kiri |
| Lompat, atau berontak saat diangkat | `Spasi` | A / ✕ | Lompat |
| Pukul | `J` / klik kiri | X / □ | Pukul |
| Pegang, lalu lempar | `E` / klik kanan | Y / △ | Pegang |
| Keluar di tengah pertandingan | `Esc` dua kali | Menu dua kali | Tombol silang dua kali |

- Kursi kosong diisi lawan komputer sampai minimal empat hewan dan jumlahnya genap. Bisa dimatikan di layar pilih hewan.
- Yang datang di tengah pertandingan menonton dulu, lalu ikut di ronde berikutnya. Kalau sinyalnya putus, poinnya tetap ada saat kembali.
- Semua pukulan dan tabrakan dihitung di server (30 langkah per detik) dan dikirim 15 kali per detik, sekitar 5 KB per detik untuk tiap orang. Hasil pertandingan tidak disimpan.

## Struktur

```
server.js              Express + Socket.io, room di memory, semua validasi
public/world.js        Posisi kursi, rintangan, batas teks (dipakai server & klien)
public/scene.js        Semua gambar Canvas
public/app.js          Input, sinkronisasi, UI
public/gamepad.js      Stick controller
public/audio.js        Hujan & lo-fi sintetis
public/puzzle.js       Puzzle bersama: gambar, bentuk keping, meja
public/bricks.js       Meja rakit balok (gambar isometrik & kontrol)
public/bricks-data.js  Ukuran, model & aturan balok (dipakai server & klien)
public/quest.js        Petualangan "Di Balik Jam Dinding" (gambar & kontrol)
public/quest-data.js   Peta & aturan jalannya (dipakai server & klien)
public/quest-box.js    Bab 4 "Kotak Musik" (gambar)
public/box-data.js     Aturan bab 4 (dipakai server & klien)
public/quest-yarn.js   Bab 5 "Dunia Benang" (gambar)
public/yarn-data.js    Aturan bab 5 (dipakai server & klien)
couple-server.js       Fitur berdua: pasangan, surat, titipan, atap, bioskop, kucing
pertanyaan.js          Daftar pertanyaan malam ini (tambahkan hanya di akhir)
public/us.js           Halaman "Kita berdua", ajakan, dan gestur
public/us-data.js      Batas & aturannya (dipakai server & klien)
public/scene-us.js     Gambar meja surat, titipan, hiasan, dan aksesori kucing
public/roof.js         Atap dan rasi bintang
public/film.js         Bioskop sofa
saga-server.js         Seri 3D: peran, progres, dan pengecekan tindakan
public/saga/ep1-5.js   Isi tiap episode: ruangan, teka-teki, cerita
public/saga/engine.js  Aturan dunia 3D (dipakai server & klien)
public/saga/kinds.js   Jenis-jenis teka-teki (dipakai server & klien)
public/saga/view.js    Gambar 3D (Three.js); model di mold, props, build, boards
public/saga/ui.js      Kendali, tulisan di layar, menu
brawl-server.js        Gulat Hewan: kursi, ronde, skor, dan dunia tiap ruangan
brawl-bots.js          Gulat Hewan: lawan komputer
public/brawl/rules.js  Gulat Hewan: fisika & enam mode (dipakai server & klien)
public/brawl/view.js   Gulat Hewan: gambar 3D (Three.js)
public/brawl/ui.js     Gulat Hewan: kendali, prediksi gerak, tulisan di layar
public/rtc.js          Sambungan WebRTC antar browser
public/voice.js        Voice chat
public/denoise.js      Peredam bising RNNoise
public/scene-meeting.js Ruang meeting: meja, kursi, TV, papan catatan
public/meeting-walk.js  Jalan, duduk, dan berdiri di ruang meeting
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
nano .env                               # isi TURN_HOST, TURN_SECRET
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

- Catatan tempel, gambar, puzzle, rakitan balok, dan progres petualangan disimpan di `data/rooms.json` (di Docker: volume `room-data`), jadi tetap ada setelah restart. Ruangan yang 60 hari tidak dipakai dibersihkan.
- Gambar puzzle unggahan disimpan di `data/photos/`, paling banyak 12 per ruangan. Browser memperkecilnya dulu menjadi JPEG baru (maks. 300 KB), jadi data lokasi dari kamera tidak ikut terkirim. Semua orang di meja bisa menambah; yang bisa menghapus hanya host dan pengunggahnya. Alamat gambarnya acak, tapi siapa pun yang mendapat alamat itu bisa membukanya. Gambar ikut terhapus bersama ruangannya.
- 20 pesan chat terakhir disimpan di memory server untuk orang yang baru masuk, tidak pernah ditulis ke disk, dan hilang saat ruangan kosong.
- Pemandangan jendela mengikuti jam perangkat, dan hujannya kadang reda. Untuk mencoba suasana lain, buka alamat dengan `?jam=17:45` atau `?hujan=0`.
- Kata kasar di nama, chat, dan catatan diganti `***`. Daftarnya di `kata-kasar.js`; restart server setelah mengubahnya. Ejaan yang sengaja diakali dan gambar di papan tetap bisa lolos.
- Host bisa langsung mengeluarkan siapa pun lewat daftar orang. Tamu memakai voting, yang butuh minimal 3 orang dan persetujuan lebih dari separuh orang lainnya. Yang dikeluarkan tidak bisa masuk selama 15 menit dari perangkat atau IP yang sama; kalau IP-nya dipakai bersama orang lain di ruangan, hanya tab itu yang ditolak. Kalau ia terus kembali, ganti kode undangannya.
- Mendengar voice bisa tanpa mikrofon dan tanpa HTTPS. Berbicara dan share layar butuh HTTPS (atau `localhost`). Suaranya langsung antar browser dan terenkripsi; server hanya mengantar perkenalan lewat Socket.io. Kalau jaringan memblokir sambungan langsung, suara dan layar diteruskan oleh coturn di VPS, tetap terenkripsi. Browser menghubungi server STUN publik Cloudflare dan Google, dan IP peserta bisa terlihat oleh peserta voice lain.
- Orang yang sedang di ruang Meeting tetap terlihat di ruang Utama dengan kacamata VR; barang bawaannya ditaruh.
- Ruang meeting adalah saluran voice terpisah: suaranya tidak terdengar di ruang Utama, dan sebaliknya. Siapa pun di ruangan bisa masuk, jadi meeting ini tidak privat. Hanya satu orang yang bisa berbagi layar pada satu waktu.
- Share layar dikirim terpisah ke tiap penonton. Upload pembaginya paling banyak sekitar 8 Mbps (2,5 Mbps per penonton).
- coturn memakai port 3478 (UDP dan TCP). Jaringan yang hanya mengizinkan port 443 tetap tidak bisa memakai voice. Sensor kata kasar tidak berlaku untuk suara.
- Lagu pindah sendiri tiap 4 menit (`SONG_MINUTES`).
- Untuk memasang di HP: buka lewat HTTPS, lalu pilih "Tambahkan ke layar utama" di menu browser.
- Kucing pindah tempat rata-rata tiap 90 detik (`CAT_SECONDS`).
- Jalankan satu instance saja. Beberapa instance butuh penyimpanan bersama (mis. Redis).
- Siapa pun yang tahu alamat web bisa membuat ruangan sendiri, tapi hanya bisa masuk ke ruangan orang lain dengan kode undangannya. Salah kode atau kata sandi 10 kali memblokir IP itu selama 5 menit.
- Warna baju tidak boleh sama dalam satu ruangan, jadi jumlah `COLORS` harus minimal `MAX_PLAYERS`.
