import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Caminhos relativos: o mesmo build serve no GitHub Pages (/enxuto/) ou na raiz de um domínio.
  base: './',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
});
