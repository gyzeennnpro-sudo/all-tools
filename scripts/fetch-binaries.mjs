import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const binDir = path.join(rootDir, 'bin')
const force = process.argv.includes('--force')

const BINARIES = [
  {
    name: 'yt-dlp',
    url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp_linux',
    sha256: '57fb976d662123be366065e364f0f4a8924007c2988c7b1ca3b309201333cc7a',
  },
  {
    name: 'ffmpeg',
    url: 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-linux-x64',
    sha256: 'e7e7fb30477f717e6f55f9180a70386c62677ef8a4d4d1a5d948f4098aa3eb99',
  },
]

async function sha256File(filePath) {
  const hash = crypto.createHash('sha256')
  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

async function downloadBinary({ name, url, sha256 }) {
  const destination = path.join(binDir, name)
  const tempPath = `${destination}.download`

  if (!force && fs.existsSync(destination)) {
    const existingHash = await sha256File(destination)
    if (existingHash === sha256) {
      await fsp.chmod(destination, 0o755)
      console.log(`[binaries] ${name} sudah tersedia dan valid.`)
      return
    }
    console.log(`[binaries] Hash ${name} tidak cocok, mengunduh ulang...`)
  }

  console.log(`[binaries] Mengunduh ${name} dari ${url}`)
  const response = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'all-tools-build/1.0' },
    signal: AbortSignal.timeout(15 * 60 * 1000),
  })
  if (!response.ok || !response.body) {
    throw new Error(`Gagal mengunduh ${name}: HTTP ${response.status} ${response.statusText}`)
  }

  await fsp.mkdir(binDir, { recursive: true })
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(tempPath))

  const downloadedHash = await sha256File(tempPath)
  if (downloadedHash !== sha256) {
    await fsp.rm(tempPath, { force: true })
    throw new Error(
      `Hash ${name} tidak valid. Diharapkan ${sha256}, didapat ${downloadedHash}`,
    )
  }

  await fsp.rm(destination, { force: true })
  await fsp.rename(tempPath, destination)
  await fsp.chmod(destination, 0o755)

  const stat = await fsp.stat(destination)
  console.log(`[binaries] ${name} siap (${(stat.size / 1024 / 1024).toFixed(1)} MB).`)
}

async function main() {
  for (const binary of BINARIES) {
    try {
      await downloadBinary(binary)
    } catch (error) {
      await fsp.rm(`${path.join(binDir, binary.name)}.download`, { force: true }).catch(() => {})
      throw error
    }
  }
}

main().catch((error) => {
  console.error(`[binaries] ${error.message}`)
  process.exit(1)
})
