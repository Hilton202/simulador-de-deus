import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Gera UM único arquivo HTML (dist/index.html) com tudo dentro.
// Assim dá para hospedar grátis em qualquer lugar (Netlify, GitHub Pages)
// ou até abrir o arquivo direto, sem servidor.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
});
