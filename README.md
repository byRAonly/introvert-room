# Introvert Room (Edisi Berdua)

Ruang virtual 2D malam hujan untuk maksimal 2 orang per Room Code. Chat hanya terbuka saat keduanya duduk di Meja Berdua.

## Jalankan di komputer sendiri

Butuh Node.js 20 atau lebih baru.

```bash
npm install
npm start        # http://localhost:3000
```

Port bisa diganti lewat environment variable `PORT`.

## Kontrol

| Aksi | Desktop | HP |
| --- | --- | --- |
| Jalan | WASD / panah / klik lantai | Tap lantai |
| Duduk | Klik kursi, tombol Duduk, atau `E` | Tap kursi atau tombol Duduk |
| Berdiri | Jalan, tombol Berdiri, atau `E` | Tap lantai atau tombol Berdiri |
| Mulai mengetik | `Enter` | Tap kolom pesan |
| Elus kucing / buka papan catatan | Klik | Tap |

## Struktur

```
server.js              Express + Socket.io, room di memory, semua validasi
public/world.js        Posisi kursi, rintangan, batas teks (dipakai server & klien)
public/scene.js        Semua gambar Canvas
public/app.js          Input, sinkronisasi, UI
public/audio.js        Hujan & lo-fi sintetis
public/icons.js        Ikon tombol & emote
deploy/nginx.conf      Contoh reverse proxy
```

## Deploy ke VPS Ubuntu

Arahkan DNS (A record) domain ke IP VPS, lalu pasang Docker dan Nginx:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo apt install -y nginx
```

Salin folder proyek ini ke VPS, masuk ke foldernya, lalu jalankan:

```bash
sudo docker compose up -d --build
curl http://127.0.0.1:3000/healthz      # {"ok":true,"rooms":0}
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

Memperbarui aplikasi: salin kode baru, lalu `sudo docker compose up -d --build`. Melihat log: `sudo docker compose logs -f`.

## Perlu diketahui

- Room dan catatan tempel hanya ada di memory: hilang saat kedua orang keluar atau server restart.
- Isi chat tidak disimpan di server. Log chat hanya ada di browser masing-masing dan hilang saat halaman di-refresh.
- Jalankan satu instance saja. Beberapa instance butuh penyimpanan bersama (mis. Redis).
- Room Code adalah satu-satunya kunci masuk, jadi pakai "Buat Kode" daripada kode yang mudah ditebak.
