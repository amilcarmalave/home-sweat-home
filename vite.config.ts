import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: './',
  // Self-signed HTTPS in dev so a phone on the same Wi-Fi may use its camera.
  // `vite --mode http` serves plain HTTP instead (desktop-only testing, preview panes).
  plugins: mode === 'http' ? [] : [basicSsl()],
  server: { host: true },
  build: {
    rollupOptions: {
      input: { main: 'index.html', game: 'game.html', display: 'display.html', camera: 'camera.html' },
    },
  },
}));
