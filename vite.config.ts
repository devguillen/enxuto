import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Caminhos relativos: o mesmo build serve no GitHub Pages (/enxuto/) ou na raiz de um domínio.
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
});
