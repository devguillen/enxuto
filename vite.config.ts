import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Caminhos relativos: o mesmo build serve no GitHub Pages (/enxuto/) ou na raiz de um domínio.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: process.env.VITE_PWA === 'off',
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Enxuto: documentos no tamanho que o site pede',
        short_name: 'Enxuto',
        description: 'Junte, endireite e comprima fotos e PDFs até caber no limite do site, sem enviar nada para a internet.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#e8ebee',
        theme_color: '#2448d8',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,mjs}'],
        // O decodificador de HEIC (1,3 MB) só é baixado por quem abre foto de iPhone fora do Safari.
        globIgnores: ['**/heic2any-*.js'],
        runtimeCaching: [
          { urlPattern: /heic2any-.*\.js$/, handler: 'CacheFirst', options: { cacheName: 'enxuto-heic' } },
        ],
        // O leitor de PDF e o decodificador de HEIC também ficam disponíveis sem internet.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
  worker: { format: 'es' },
});
