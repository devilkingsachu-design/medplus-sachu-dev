import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const env = loadEnv(process.env.NODE_ENV || 'production', rootDir, '');
const geminiApiKey =
  process.env.VITE_GEMINI_API_KEY ||
  env.VITE_GEMINI_API_KEY ||
  process.env.GEMINI_API_KEY ||
  env.GEMINI_API_KEY ||
  '';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'copy-unbundled-src-assets',
      apply: 'build',
      closeBundle(error?: Error): void {
        const distDir = path.resolve(rootDir, 'dist');
        const srcAssets = path.resolve(rootDir, 'src/assets');
        const distAssets = path.resolve(distDir, 'src/assets');
        if (!error && fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
          fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
        }
      },
    },
  ],
  define: {
    'import.meta.env.VITE_GEMINI_API_KEY': JSON.stringify(geminiApiKey),
    'process.env.VITE_GEMINI_API_KEY': JSON.stringify(geminiApiKey),
    'process.env.GEMINI_API_KEY': JSON.stringify(geminiApiKey),
  },
  resolve: {
    alias: {
      '@': rootDir,
    },
  },
});
