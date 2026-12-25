# All Tools GYZN

Kumpulan tools web (React + Vite) dengan downloader TikTok, YouTube, dan Instagram yang berjalan di Express. Frontend dan backend berada dalam satu repo dan bisa dideploy penuh ke Vercel.

## Fitur Downloader

- **TikTok**: video tanpa watermark, video watermark, audio MP3, cover, dan slideshow foto (ZIP + unduh per slide).
- **YouTube**: daftar format video (MP4/WebM) dan audio (M4A/MP3) yang diunduh lewat `yt-dlp` + `ffmpeg`.
- **Instagram**: post/carousel foto (ZIP + unduh per slide), reel/video (MP4), dan thumbnail.

Semua tool memakai accent merah, menampilkan identitas platform di header, dan urutan hasil yang seragam: profil → thumbnail/preview → judul/caption → pilihan format.

## Development Lokal

Prasyarat: Node.js 20+ dan `yt-dlp` + `ffmpeg` tersedia di `PATH` (Windows: mis. `winget install yt-dlp` dan pastikan folder `ffmpeg` masuk `PATH`).

```bash
npm install
# terminal 1 - backend Express (port 3000)
node server/index.js
# terminal 2 - frontend Vite (port 5173)
npm run dev
```

Buka `http://localhost:5173`. Halaman downloader:

- `http://localhost:5173/tiktok-downloader`
- `http://localhost:5173/youtube-downloader`
- `http://localhost:5173/instagram-downloader`

Di localhost, frontend otomatis memanggil backend `http://localhost:3000`. Mode default memakai URL media langsung dari sumber dan diproxy same-origin lewat `/api/media`, sehingga tidak bergantung pada folder penyimpanan lokal.

## Environment

Salin `.env.example` menjadi `.env` (root) atau `server/.env` bila perlu. Variabel penting:

| Variabel | Keterangan |
| --- | --- |
| `VITE_API_URL` | Kosongkan untuk production satu domain. Di localhost otomatis `http://localhost:3000`. |
| `CLIENT_ORIGIN` | Origin frontend yang diizinkan CORS (pisahkan dengan koma). Default lokal `http://localhost:5173`. |
| `GALION_HOME_DIR` | Root folder penyimpanan lokal. Default `~/Downloads/Galion`; di Vercel default `/tmp/all-tools`. |
| `GALION_DOWNLOADS_DIR` | Override folder downloads (opsional). |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | Batas request endpoint `/api` (default 100 request / 15 menit). |
| `BLOB_READ_WRITE_TOKEN` | Opsional. Token Vercel Blob, hanya dipakai untuk fallback file lokal lama. |
| `BLOB_ACCESS` | `public` (default) atau `private`, mengikuti mode Blob store. |
| `YTDLP_PATH`, `FFMPEG_PATH` | Opsional, path custom binary. Di Vercel otomatis memakai binary bundled di `bin/`. |

Variabel berawalan `VITE_` terlihat di browser, jadi jangan menaruh rahasia di sana.

## Deploy ke Vercel (Full Vercel)

Repo ini sudah disiapkan untuk frontend Vite + backend Express dalam satu deployment Vercel:

1. Import repo ke Vercel (atau jalankan `vercel` dari root project). Vercel otomatis menjalankan `buildCommand` di `vercel.json`:
   - `node scripts/fetch-binaries.mjs` mengunduh `yt-dlp_linux` dan `ffmpeg-linux-x64` ke `bin/` (terverifikasi SHA-256).
   - `vite build` membangun frontend ke `dist/`.
   - `vercel.json` menyertakan `bin/**` ke function `api/index.js`.
2. Deploy (`vercel --prod` atau lewat Git push). **Blob store tidak wajib.**

Cara kerja di Vercel:

- `vercel.json` me-rewrite semua `/api/*` (termasuk path bertingkat seperti `/api/files/...`, `/api/youtube/formats`, `/api/media`) ke function `api/index.js` yang memanggil gateway Express yang sama dengan lokal (`server/gateway.mjs`).
- TikTok (TikWM) dan Instagram (yt-dlp metadata) mengembalikan `sourceUrl` media langsung dari CDN. Frontend memutar preview dan mengunduh file lewat proxy same-origin `/api/media?url=...&name=...` yang mendukung `Range`/`206`, jadi file tidak perlu disimpan di `/tmp` Vercel.
- Slideshow TikTok/Instagram di-ZIP on-the-fly lewat `POST /api/zip` (streaming dari URL media), sehingga tidak bergantung pada file lokal.
- YouTube: `/api/youtube/download` mengunduh satu format dengan `yt-dlp` ke folder sementara per-request lalu meng-stream file langsung di response yang sama (`Content-Disposition: attachment`).
- Bila Vercel Blob dikonfigurasi, fallback file lokal tetap diunggah ke Blob dengan prefix `downloads/<runId>/...`; bila tidak, hasil `sourceUrl` tetap dipakai tanpa Blob.
- Rewrite `/tiktok-downloader`, `/youtube-downloader`, `/instagram-downloader` → `/` ada di `vercel.json`, sementara React memilih halaman berdasarkan `window.location.pathname`.

Catatan:

- `vercel.json` memakai `maxDuration: 300` dan `memory: 2048`. Jika paket Vercel Anda membatasi durasi function, turunkan `maxDuration` di `vercel.json` (dan `export const config` di `api/index.js`).
- Response yang di-stream tidak terkena limit body 4.5 MB Vercel, tetapi tetap dibatasi `maxDuration`.
- Untuk menguji build binary secara manual: `node scripts/fetch-binaries.mjs` (tambahkan `--force` untuk mengunduh ulang). Folder `bin/` diabaikan Git.

## Endpoint API

- `GET /api/status` — status gateway, daftar platform, mode storage.
- `GET /api/platforms` — daftar platform terdaftar.
- `POST /api/parse`, `POST /api/analyze`, `POST /api/info` — parse/analisis URL.
- `POST /api/download` — proses media TikTok/Instagram (atau YouTube single video) dan kembalikan `{ status, events, result }`.
- `GET /api/media?url=<mediaUrl>&name=<fileName>` — proxy media same-origin (host CDN di-allowlist, dukung `Range`/`206` dan `HEAD`).
- `POST /api/youtube/formats` — daftar format video/audio YouTube.
- `POST /api/youtube/download` — unduh format YouTube terpilih sebagai stream file.
- `GET /api/files/*` — ambil file hasil unduhan lokal/Blob (fallback).
- `GET /api/zip?path=<folder>` — buat ZIP dari folder lokal/Blob.
- `POST /api/zip` — body `{ files: [{ url, name }], name }`, buat ZIP streaming dari daftar URL media.

## Build & Lint

```bash
npm run build
npm run lint
```
