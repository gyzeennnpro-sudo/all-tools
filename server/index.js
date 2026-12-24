require('dotenv').config()

const fs = require('fs')
const path = require('path')

const serverEnvPath = path.join(__dirname, '.env')
if (fs.existsSync(serverEnvPath)) {
  require('dotenv').config({ path: serverEnvPath, override: false })
}

const port = Number(process.env.PORT || 3000)

async function start() {
  const { createGateway } = await import('./gateway.mjs')
  const app = await createGateway()
  app.listen(port, () => {
    console.log(`Gateway aktif di http://localhost:${port}`)
  })
}

start().catch((error) => {
  console.error(error)
  process.exit(1)
})
