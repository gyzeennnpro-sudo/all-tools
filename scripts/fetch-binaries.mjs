import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import zlib from 'node:zlib'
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
  {
    name: 'usque',
    url: 'https://github.com/Diniboy1123/usque/releases/download/v5.0.0/usque_5.0.0_linux_amd64.zip',
    sha256: '685eaae54fb08cbc4f4723032801b00ab519ab7216deaa28d9adf403c27f7084',
    archiveSha256: '5a59df1db181e4bb3b8f362534c033d5a547477656c231b6bea906b01ce7be72',
    archiveEntry: 'usque',
  },
]

function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

async function sha256File(filePath) {
  const hash = crypto.createHash('sha256')
  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

function extractZipEntry(zipBuffer, entryName) {
  let eocd = -1
  for (let i = zipBuffer.length - 22; i >= Math.max(0, zipBuffer.length - 65557); i -= 1) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Struktur ZIP tidak valid (EOCD tidak ditemukan)')

  const totalEntries = zipBuffer.readUInt16LE(eocd + 10)
  let offset = zipBuffer.readUInt32LE(eocd + 16)
  for (let i = 0; i < totalEntries; i += 1) {
    if (offset + 46 > zipBuffer.length || zipBuffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Central directory ZIP tidak valid')
    }
    const method = zipBuffer.readUInt16LE(offset + 10)
    const compressedSize = zipBuffer.readUInt32LE(offset + 20)
    const uncompressedSize = zipBuffer.readUInt32LE(offset + 24)
    const nameLength = zipBuffer.readUInt16LE(offset + 28)
    const extraLength = zipBuffer.readUInt16LE(offset + 30)
    const commentLength = zipBuffer.readUInt16LE(offset + 32)
    const localOffset = zipBuffer.readUInt32LE(offset + 42)
    const name = zipBuffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8')
    if (name === entryName) {
      if (zipBuffer.readUInt32LE(localOffset) !== 0x04034b50) {
        throw new Error('Local header ZIP tidak valid')
      }
      const localNameLength = zipBuffer.readUInt16LE(localOffset + 26)
      const localExtraLength = zipBuffer.readUInt16LE(localOffset + 28)
      const dataStart = localOffset + 30 + localNameLength + localExtraLength
      const compressed = zipBuffer.subarray(dataStart, dataStart + compressedSize)
      let extracted
      if (method === 0) extracted = Buffer.from(compressed)
      else if (method === 8) extracted = zlib.inflateRawSync(compressed)
      else throw new Error(`Metode kompresi ZIP tidak didukung: ${method}`)
      if (extracted.length !== uncompressedSize) {
        throw new Error(`Ukuran hasil ekstrak ${entryName} tidak sesuai`)
      }
      return extracted
    }
    offset += 46 + nameLength + extraLength + commentLength
  }
  throw new Error(`Entry ${entryName} tidak ditemukan di dalam ZIP`)
}

async function downloadBinary({ name, url, sha256, archiveSha256, archiveEntry }) {
  const destination = path.join(binDir, name)
  const tempPath = `${destination}.download`
  const extractPath = `${destination}.extract`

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

  if (archiveEntry) {
    const archiveHash = await sha256File(tempPath)
    if (archiveHash !== archiveSha256) {
      throw new Error(
        `Hash arsip ${name} tidak valid. Diharapkan ${archiveSha256}, didapat ${archiveHash}`,
      )
    }
    const archiveBuffer = await fsp.readFile(tempPath)
    const extracted = extractZipEntry(archiveBuffer, archiveEntry)
    const extractedHash = sha256Buffer(extracted)
    if (extractedHash !== sha256) {
      throw new Error(
        `Hash binari ${name} tidak valid. Diharapkan ${sha256}, didapat ${extractedHash}`,
      )
    }
    await fsp.writeFile(extractPath, extracted)
    await fsp.rm(destination, { force: true })
    await fsp.rename(extractPath, destination)
  } else {
    const downloadedHash = await sha256File(tempPath)
    if (downloadedHash !== sha256) {
      throw new Error(
        `Hash ${name} tidak valid. Diharapkan ${sha256}, didapat ${downloadedHash}`,
      )
    }
    await fsp.rm(destination, { force: true })
    await fsp.rename(tempPath, destination)
  }

  await fsp.rm(tempPath, { force: true })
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
      await fsp.rm(`${path.join(binDir, binary.name)}.extract`, { force: true }).catch(() => {})
      throw error
    }
  }
}

main().catch((error) => {
  console.error(`[binaries] ${error.message}`)
  process.exit(1)
})
