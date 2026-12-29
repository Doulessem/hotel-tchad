import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

const base = process.env.GITHUB_ACTIONS === 'true' ? '/hotel-tchad/' : '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Application de commande',
        short_name: 'Commande',
        description: 'Application de commande par QR code.',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#111111',
        background_color: '#F7F7F7',
        icons: [
          { src: `${base}icon.svg`, sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
          { src: `${base}icon.svg`, sizes: '512x512', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallbackDenylist: [
          /^\/rest\/v1\//,
          /^\/auth\/v1\//,
          /^\/functions\/v1\//,
        ],
      },
    }),
  ],
})
