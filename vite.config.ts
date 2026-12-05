import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { en as text } from './src/i18n/en'

const locale = 'en'

const tokens = readFileSync(new URL('./src/ui/styles/tokens.css', import.meta.url), 'utf8')
const canvas = tokens.match(/^\s*--canvas:\s*(#[\da-f]{6})\s*;/im)?.[1]
if (!canvas) throw new Error('The --canvas token must be a six-digit hex color for HTML and the PWA manifest.')

const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export default defineConfig({
  base: process.env.RILL_BASE_PATH ?? '/',
  plugins: [
    react(),
    {
      name: 'rill-html',
      transformIndexHtml: (html) => html.replaceAll('__RILL_CANVAS__', canvas).replaceAll('%locale%', locale)
        .replace(/%text\.(\w+)%/g, (_, key: keyof typeof text) => {
          const message = text[key]
          if (typeof message !== 'string') throw new Error(`Expected static HTML copy for ${key}.`)
          return escapeHtml(message)
        }),
    },
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['rill-32.png', 'rill-180.png'],
      manifest: {
        name: text.appName,
        short_name: text.appName,
        description: text.appDescription,
        lang: locale,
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
