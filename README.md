# Dunia Serangga — Shaheen Explorer

Game eksplorasi 3D bergaya miniatur planet bundar berbasis **Three.js (r187)** dan ES Modules murni (tanpa build step). Jelajahi **Desa Rimba**, sapa para warga, dan kumpulkan seluruh **8 jenis serangga** ke dalam Buku Serangga!

## Mainkan Langsung
👉 **https://dunia-serangga-shaheen.pages.dev/**

## Fitur Utama
- **Planet Miniatur 3D Interaktif**: Alun-Alun Desa Rimba, Perumahan & Jalan Tikus, Taman Kenanga, Sungai Kecil (dengan 3 jembatan penyeberangan), Kolam Tenang, Padang Bunga, Bukit Pandang, Hutan Rindang, Celah Kunang-Kunang, dan Puncak Kincir.
- **Kampung Seribu Gang & Hutan Purba**: Dua area padat yang terasa seperti labirin alami. Rumah warga berdempetan di antara gang berkelok, dan pohon, batu, serta semak merapat di tepi jalan setapak. Dua serangga langka hanya hidup di sini, bersama 9 bintang tersembunyi.
- **Pandangan Tembus**: Atap dan pohon yang menghalangi kamera memudar di sekitar Shaheen.
- **8 Jenis Serangga & Buku Serangga**: Setiap serangga memiliki habitat dan perilaku unik (serangga langka mudah kabur bila berlari — gunakan mode mengendap untuk mendekatinya), lengkap dengan pelacak kompas.
- **Kustomisasi Karakter Shaheen**: 5 tema pakaian, 4 gaya topi 3D, 3 bentuk jaring serangga 3D (`Bambu`, `Pinus`, `Bintang`), serta aksesori kacamata, syal leher, dan ransel toples spesimen.
- **Musik & Suasana Alam Adaptif**: Musik latar *Soft Ukulele Breeze* yang lembut berpadu dengan suara angin, gemericik sungai berbasis jarak, dan kicau burung, dengan 3 kontrol volume terpisah (`Musik`, `Suasana Alam`, `Efek Suara`).
- **Kontrol Desktop & Mobile**: Mendukung keyboard (`WASD` / panah, `Shift` mengendap, `Spasi` ayun jaring) serta joystick sentuh dinamis di mana saja pada layar mobile.

## Menjalankan Secara Lokal
Karena game menggunakan ES Modules, jalankan lewat server HTTP lokal apa saja:

```bash
python3 -m http.server 8123
```

Lalu buka `http://localhost:8123` di browser.

## Deploy
Setiap push ke `main` di-deploy ke Cloudflare Pages oleh `.github/workflows/deploy.yml`. Workflow ini membutuhkan dua secret repo: `CLOUDFLARE_API_TOKEN` (izin *Cloudflare Pages: Edit*) dan `CLOUDFLARE_ACCOUNT_ID`.

## Struktur Project
- `index.html` — Halaman utama, HUD, Buku Serangga, dan panel Pengaturan & Gaya
- `styles.css` — Gaya antarmuka responsif desktop & mobile
- `src/main.js` — Loop utama, kamera, intro planet, dan penyimpanan lokal
- `src/planet.js` — Geometri planet bundar, biome, jembatan, langit, dan awan
- `src/props.js` — Bangunan desa, taman, pohon, rumput, dan dekorasi lingkungan
- `src/denseAreas.js` — Tata letak gang & jalan setapak Kampung Seribu Gang dan Hutan Purba
- `src/denseProps.js` — Rumah kampung, sumur, pohon purba, dan isi kedua area padat
- `src/hiddenStars.js` — Bintang tersembunyi dan penyimpanannya
- `src/shapes.js` — Bentuk dasar halus yang dipakai semua model
- `src/character.js` — Karakter 3D Shaheen, kontrol gerak, dan kustomisasi gaya
- `src/npcs.js` — Warga desa dan sapaan otomatis berbasis jarak
- `src/insects.js` — 8 spesies serangga beserta AI dan efek tangkapan
- `src/insectModels.js` — Model 3D serangga dan potretnya untuk Buku Serangga
- `src/audio.js` — Pemutar BGM loop mulus, suasana alam adaptif, dan SFX
- `src/ui.js` — Pengelola HUD, joystick sentuh, Buku Serangga, dan panel pengaturan
- `src/utils.js` — Utilitas matematika sferis, noise, dan shader toon
- `assets/bgm-cozy.m4a` — Musik latar akustik *Soft Ukulele Breeze*
