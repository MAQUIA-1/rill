import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const tokens = readFileSync(new URL('./src/ui/styles/tokens.css', import.meta.url), 'utf8')
const canvas = tokens.match(/^\s*--canvas:\s*(#[\da-f]{6})\s*;/im)?.[1]
if (!canvas) throw new Error('The --canvas token must be a six-digit hex color for HTML and the PWA manifest.')

export default defineConfig({
  base: process.env.RILL_BASE_PATH ?? '/',
  plugins: [
    react(),
    { name: 'rill-theme-color', transformIndexHtml: (html) => html.replaceAll('__RILL_CANVAS__', canvas) },
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['rill-32.png', 'rill-180.png'],
      manifest: {
        name: 'rill',
        short_name: 'rill',
        description: '핸드드립 추출 계측과 레시피',
        lang: 'ko',
        display: 'standalone',
        theme_color: canvas,
        background_color: canvas,
        start_url: './',
        scope: './',
        icons: [
          { src: 'rill-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'rill-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'rill-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['index.html', 'assets/*.{js,css}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/dot-spike\.html$/],
      },
    }),
  ],
  build: {
    rollupOptions: {
      input: {
        app: fileURLToPath(new URL('./index.html', import.meta.url)),
        dotSpike: fileURLToPath(new URL('./dot-spike.html', import.meta.url)),
      },
    },
  },
})
