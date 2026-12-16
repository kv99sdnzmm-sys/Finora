
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Pour GitHub Pages : BASE_PATH=/nom-du-depot/ npm run build
const base = process.env.BASE_PATH || './'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'logo.png', 'logo-mark.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Finora',
        short_name: 'Finora',
        description: 'Gérez · Épargnez · Réalisez vos projets',
        lang: 'fr',
        theme_color: '#071329',
        background_color: '#071329',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'], navigateFallback: 'index.html' },
    }),
  ],
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
})
