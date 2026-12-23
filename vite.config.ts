import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative asset paths + hash routing: the same build runs on a GitHub Pages
  // sub-path today and on a custom domain later, with no code change.
  base: './',
  // Shown in Settings, so it's easy to tell whether a phone is on the latest version.
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-64.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'KAIRIX',
        short_name: 'KAIRIX',
        description: 'KAIRIX. Your moment. Earned. Training, nutrition, physique and goals in one place.',
        theme_color: '#060a08',
        background_color: '#060a08',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Launch and share images are fetched when needed, not stored offline up front.
        globIgnores: ['**/splash-*.png', '**/social-share-*.png', '**/avatar-*.png'],
        // Food photos are kept once seen, so the plate works in a gym with no signal.
        runtimeCaching: [{ urlPattern: /\/food\/[a-z]+\.webp$/, handler: 'CacheFirst', options: { cacheName: 'food-photos', expiration: { maxEntries: 80 } } }],
      },
    }),
  ],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
