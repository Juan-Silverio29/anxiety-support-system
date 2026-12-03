import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: { enabled: false },
      includeAssets: ['icons/app-icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Anxiety Support System',
        short_name: 'Anxiety Support',
        description: 'Herramientas personales para registrar y acompañar tu bienestar emocional.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        theme_color: '#176b58',
        background_color: '#f3f6fb',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{css,html,ico,js,png,svg,webmanifest}'],
        navigateFallbackDenylist: [/^\/api\//]
      }
    })
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          const modulePath = id.replace(/\\/g, '/');
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(modulePath)) {
            return 'react-vendor';
          }
          if (/\/node_modules\/(react-router|react-router-dom)\//.test(modulePath)) {
            return 'router-vendor';
          }
          if (/\/node_modules\/(recharts|d3-[^/]+|victory-vendor)\//.test(modulePath)) {
            return 'charts-vendor';
          }
          if (/\/node_modules\/axios\//.test(modulePath)) {
            return 'http-vendor';
          }
          return undefined;
        }
      }
    }
  }
})
