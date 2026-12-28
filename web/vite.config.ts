import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { puzzleApi } from './server/puzzleApi'

const engineFiles = new Map([
  ['bin/stockfish-19-lite-single.js', '2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c'],
  ['bin/stockfish-19-lite-single.wasm', 'ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de'],
  ['Copying.txt', ''],
])
const assets = [...engineFiles].map(([file, hash]) => {
  const source = readFileSync('node_modules/stockfish/' + file)
  if (hash && createHash('sha256').update(source).digest('hex') !== hash)
    throw Error('Stockfish checksum mismatch')
  return { fileName: 'engine/' + file.split('/').pop(), source }
})
const notices = [
  'chess.js',
  'lucide-react',
  'react',
  'react-dom',
  'scheduler',
  '@fontsource-variable/dm-sans',
  '@fontsource-variable/fraunces',
  '@radix-ui/react-slot',
  '@radix-ui/react-compose-refs',
  '@radix-ui/utils',
  'class-variance-authority',
  'tailwindcss',
  'three',
  'clsx',
  'tailwind-merge',
]
  .map((name) => {
    const file = name === 'clsx' ? 'license' : name === 'tailwind-merge' ? 'LICENSE.md' : 'LICENSE'
    return name + '\n\n' + readFileSync('node_modules/' + name + '/' + file, 'utf8')
  })
  .concat(readFileSync('public/shadcn-license.txt', 'utf8'))
  .join('\n\n')
assets.push({ fileName: 'notices.txt', source: Buffer.from(notices) })

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'puzzle-database',
      configureServer(server) {
        server.middlewares.use('/api/puzzles', puzzleApi())
      },
      configurePreviewServer(server) {
        server.middlewares.use('/api/puzzles', puzzleApi())
      },
    },
    {
      name: 'stockfish-lite',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const asset = assets.find((a) => '/' + a.fileName === req.url)
          if (!asset) return next()
          res.setHeader(
            'Content-Type',
            asset.fileName.endsWith('.wasm')
              ? 'application/wasm'
              : asset.fileName.endsWith('.js')
                ? 'text/javascript'
                : 'text/plain',
          )
          res.end(asset.source)
        })
      },
      generateBundle() {
        for (const asset of assets) this.emitFile({ type: 'asset', ...asset })
      },
    },
  ],
})
