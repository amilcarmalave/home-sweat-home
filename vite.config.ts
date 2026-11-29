import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Self-signed HTTPS in dev so a phone on the same Wi-Fi may use its camera.
  plugins: [basicSsl()],
  server: { host: true },
  build: {
    rollupOptions: {
      input: { main: 'index.html', display: 'display.html', camera: 'camera.html' },
    },
  },
});
