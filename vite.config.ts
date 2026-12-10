import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

const publicFirebaseEnv = [
  'VITE_FIREBASE_WEB_API_KEY',
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_DATABASE_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
];

const normalizeEnv = (val?: string) =>
  typeof val === 'string' ? val.trim().replace(/^["']|["']$/g, '') : '';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), publicFirebaseEnv);
  return {
    plugins: [react(), tailwindcss()],
    envPrefix: [],
    define: Object.fromEntries(publicFirebaseEnv.map(key => [
      `import.meta.env.${key}`,
      JSON.stringify(normalizeEnv(env[key] ?? process.env[key])),
    ])),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
