<<<<<<< HEAD
# All Tools GYZN

Kumpulan tools web (React + Vite) dengan downloader TikTok, YouTube, dan Instagram yang berjalan di Express. Frontend dan backend berada dalam satu repo dan bisa dideploy penuh ke Vercel.

## Fitur Downloader

- **TikTok**: video tanpa watermark, video watermark, audio MP3, cover, dan slideshow foto (ZIP + unduh per slide).
- **YouTube**: daftar format video (MP4/WebM) dan audio (M4A/MP3) yang diunduh lewat `yt-dlp` + `ffmpeg`.
- **Instagram**: post/carousel foto (ZIP + unduh per slide), reel/video (MP4 + MP3), dan audio MP3.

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

Di localhost, frontend otomatis memanggil backend `http://localhost:3000`. File hasil unduhan disimpan di `~/Downloads/Galion/downloads` (bisa diubah lewat `GALION_HOME_DIR` / `GALION_DOWNLOADS_DIR`).

## Environment

Salin `.env.example` menjadi `.env` (root) atau `server/.env` bila perlu. Variabel penting:

| Variabel | Keterangan |
| --- | --- |
| `VITE_API_URL` | Kosongkan untuk production satu domain. Di localhost otomatis `http://localhost:3000`. |
| `CLIENT_ORIGIN` | Origin frontend yang diizinkan CORS (pisahkan dengan koma). Default lokal `http://localhost:5173`. |
| `GALION_HOME_DIR` | Root folder penyimpanan lokal. Default `~/Downloads/Galion`; di Vercel default `/tmp/all-tools`. |
| `GALION_DOWNLOADS_DIR` | Override folder downloads (opsional). |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | Batas request endpoint `/api` (default 100 request / 15 menit). |
| `BLOB_READ_WRITE_TOKEN` | Token Vercel Blob. Terisi otomatis bila Blob store dihubungkan ke project. |
| `BLOB_ACCESS` | `public` (default) atau `private`, mengikuti mode Blob store. Mismatch dicoba ulang otomatis. |
| `YTDLP_PATH`, `FFMPEG_PATH` | Opsional, path custom binary. Di Vercel otomatis memakai binary bundled di `bin/`. |

Variabel berawalan `VITE_` terlihat di browser, jadi jangan menaruh rahasia di sana.

## Deploy ke Vercel (Full Vercel)

Repo ini sudah disiapkan untuk frontend Vite + backend Express dalam satu deployment Vercel:

1. Import repo ke Vercel (atau jalankan `vercel` dari root project).
2. Buat **Blob store** di dashboard Vercel (Storage → Blob) lalu hubungkan ke project. Ini mengisi kredensial Blob (`BLOB_READ_WRITE_TOKEN`, atau `BLOB_STORE_ID` dengan OIDC Vercel) sehingga file hasil unduhan bisa diakses lintas instance function.
3. Set `BLOB_ACCESS` sesuai mode store (`public` atau `private`). Jika tidak diisi, default `public` dan akan otomatis mencoba mode lain saat mismatch.
4. Deploy (`vercel --prod` atau lewat Git push). Vercel menjalankan `npm run vercel-build`:
   - `node scripts/fetch-binaries.mjs` mengunduh `yt-dlp_linux` dan `ffmpeg-linux-x64` ke `bin/` (sekali per build, terverifikasi SHA-256).
   - `vite build` membangun frontend ke `dist/`.
   - `vercel.json` menyertakan `bin/**` ke function `api/[...path].js`.

Cara kerja di Vercel:

- `api/[...path].js` memanggil gateway Express yang sama dengan lokal (`server/gateway.mjs`) secara in-process, tanpa spawn server terpisah.
- Hasil unduhan ditulis sementara ke `/tmp/all-tools/downloads`, lalu diunggah ke Vercel Blob dengan prefix `downloads/<runId>/...`. Path yang dikembalikan ke frontend sudah ber-prefix sehingga `/api/files/*` dan `/api/zip?path=<folder>` tetap kompatibel.
- `/api/files/*` dan `/api/zip` di-proxy/stream dari Vercel Blob (same-origin, tanpa masalah CORS redirect). ZIP dibuat streaming dari daftar blob di folder tersebut.
- Jika kredensial Blob tidak tersedia, gateway jatuh ke penyimpanan lokal `/tmp` (hanya andal pada instance yang sama), jadi Blob store sangat disarankan untuk production.
- Rewrite `/tiktok-downloader`, `/youtube-downloader`, `/instagram-downloader` → `/` ada di `vercel.json`, sementara React memilih halaman berdasarkan `window.location.pathname`.

Catatan:

- `vercel.json` memakai `maxDuration: 300` dan `memory: 3008`. Jika paket Vercel Anda membatasi durasi function, turunkan `maxDuration` di `vercel.json` (dan `export const config` di `api/[...path].js`) sesuai limit paket.
- Ukuran file yang diunggah ke Blob dibatasi 500 MB per file di gateway. Request ke function hanya berisi JSON URL (jauh di bawah limit body Vercel 4.5 MB); upload file dilakukan dari function ke Blob.
- Untuk menguji build binary secara manual: `node scripts/fetch-binaries.mjs` (tambahkan `--force` untuk mengunduh ulang). Folder `bin/` diabaikan Git.

## Endpoint API

- `GET /api/status` — status gateway, daftar platform, mode storage (`local` / `vercel-blob`).
- `GET /api/platforms` — daftar platform terdaftar.
- `POST /api/parse`, `POST /api/analyze`, `POST /api/info` — parse/analisis URL.
- `POST /api/download` — unduh media TikTok/Instagram (atau YouTube single video) dan kembalikan `{ status, events, result }`.
- `POST /api/youtube/formats` — daftar format video/audio YouTube.
- `POST /api/youtube/download` — unduh format YouTube terpilih, kembalikan `{ path, name }`.
- `GET /api/files/*` — ambil file hasil unduhan.
- `GET /api/zip?path=<folder>` — buat ZIP dari folder hasil unduhan.

## Build & Lint

```bash
npm run build
npm run lint
```
=======
# all-tools
my tools downloader
>>>>>>> c208c7b49ea88822ef77ac23daddfdb0b3547bd3
