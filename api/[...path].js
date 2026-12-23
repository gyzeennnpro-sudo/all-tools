import app, { initializeSystems } from '../server/galion-universal-downloader/server.js';

let initialized;

async function ensureInitialized() {
  if (!initialized) {
    initialized = initializeSystems();
  }
  await initialized;
}

export default async function handler(req, res) {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (error) {
    console.error('Galion initialization failed', error);
    res.status(500).json({
      error: 'Galion tidak dapat dimuat pada runtime ini',
      detail: error.message,
    });
  }
}

export const config = {
  maxDuration: 300,
};
