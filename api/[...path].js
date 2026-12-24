import { createGateway } from '../server/gateway.mjs'

let appPromise

function getApp() {
  if (!appPromise) {
    appPromise = createGateway().catch((error) => {
      appPromise = null
      throw error
    })
  }
  return appPromise
}

export default async function handler(req, res) {
  try {
    const app = await getApp()
    return app(req, res)
  } catch (error) {
    console.error('Gateway initialization failed', error)
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Server gagal dimuat pada runtime ini',
        detail: error.message,
      })
    }
  }
}

export const config = {
  maxDuration: 300,
}
