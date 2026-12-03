import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 使用相對路徑 './' 讓 GitHub Pages 在任何倉庫名稱子路徑下都能正確載入靜態資源
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
