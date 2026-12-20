import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'

const rootDir = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    entries: [resolve(rootDir, 'index.html'), 'src/pages/**/*.tsx']
  },
  resolve: {
    alias: {
      '@': resolve(rootDir, 'src'),
      '@assets': resolve(rootDir, 'src/assets')
    }
  }
})
