# React + Vite

## API environment

Salin `.env.local.example` menjadi `.env.local`, lalu isi nilai yang diperlukan:

```env
VITE_API_URL=https://api.example.com
VITE_API_KEY=isi-hanya-jika-key-ini-aman-untuk-browser
```

Restart `npm run dev` setelah mengubah file environment.

Variabel bernama `VITE_*` tersedia ke JavaScript browser dan bukan tempat untuk
API key rahasia. Untuk key rahasia, simpan key di backend (misalnya
`API_KEY=...`) dan buat React memanggil endpoint backend milikmu.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
