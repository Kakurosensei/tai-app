import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  return {
    base: env.VITE_BASE_PATH || '/',
    plugins: [react()],
    server: {
      port: 5173,
      allowedHosts: ['.ngrok-free.app'],
      proxy: {
        '/api': 'http://localhost:3001',
        '/audio': 'http://localhost:3001'
      }
    }
  };
});
