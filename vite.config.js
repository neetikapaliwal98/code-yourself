import { defineConfig } from 'vite';

// GitHub Pages serves this site from /code-yourself/. Local dev stays at /.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/code-yourself/' : '/',
}));
