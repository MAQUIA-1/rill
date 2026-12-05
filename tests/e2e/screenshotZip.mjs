import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { crc32 } from 'node:zlib'

const outputDir = new URL('../../test-results/', import.meta.url)
const archive = new URL('rill-screenshots.zip', outputDir)

export async function writeScreenshotZip(shots) {
  // PNGs are already compressed, so store them directly in the ZIP.
  const contents = []
  const directory = []
  let offset = 0
  let directorySize = 0
  const now = new Date()
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  for (const [name, png] of shots) {
    const filename = Buffer.from(name)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc32(png), 14)
    local.writeUInt32LE(png.length, 18)
    local.writeUInt32LE(png.length, 22)
    local.writeUInt16LE(filename.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4)
    local.copy(entry, 6, 4, 30)
    entry.writeUInt32LE(offset, 42)
    contents.push(local, filename, png)
    directory.push(entry, filename)
    offset += local.length + filename.length + png.length
    directorySize += entry.length + filename.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(shots.size, 8)
  end.writeUInt16LE(shots.size, 10)
  end.writeUInt32LE(directorySize, 12)
  end.writeUInt32LE(offset, 16)

  await mkdir(outputDir, { recursive: true })
  const pending = new URL(`rill-screenshots-${randomUUID()}.tmp`, outputDir)
  try {
    await writeFile(pending, Buffer.concat([...contents, ...directory, end]))
    await rename(pending, archive)
  } finally {
    await rm(pending, { force: true })
  }
}
