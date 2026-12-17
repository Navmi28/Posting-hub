import { mkdir, writeFile } from 'node:fs/promises'

const { default: app } = await import('./dist/server/index.js')
const output = new URL('./.vercel-static/', import.meta.url)
for (const [route, filename] of [
  ['/', 'index.html'],
  ['/excel.js', 'excel.js'],
  ['/daily.json', 'daily.json'],
  ['/backups.json', 'backups.json'],
  ['/sheets.txt', 'sheets.txt'],
  ['/static/RBC.xlsx', 'static/RBC.xlsx'],
]) {
  const response = await app.fetch(new Request('https://localhost' + route))
  if (!response.ok) throw new Error(`Could not build ${route}: ${response.status}`)
  const file = new URL(filename, output)
  await mkdir(new URL('.', file), { recursive: true })
  await writeFile(file, Buffer.from(await response.arrayBuffer()))
}
