import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: { main: 'index.html', display: 'display.html', camera: 'camera.html' },
    },
  },
});
