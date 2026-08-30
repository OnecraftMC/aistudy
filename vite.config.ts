import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  root: './src/client',
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        display: path.resolve(__dirname, 'src/client/display/index.html'),
        controller: path.resolve(__dirname, 'src/client/controller/index.html'),
      },
    },
  },
  server: {
    port: 3001,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
      },
      '/api': {
        target: 'http://localhost:3000',
      },
    },
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
});