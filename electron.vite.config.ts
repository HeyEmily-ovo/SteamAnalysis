import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  main: {
    build: {
      outDir: 'dist-electron/main',
      target: 'node18',
      lib: {
        entry: resolve(__dirname, 'electron-main/index.ts'),
        formats: ['cjs']
      }
    }
  },
  preload: {
    build: {
      outDir: 'dist-electron/preload',
      target: 'node18',
      lib: {
        entry: resolve(__dirname, 'electron-main/preload.ts'),
        formats: ['cjs']
      }
    }
  },
  renderer: {
    root: '.',
    build: {
      outDir: 'dist-electron/renderer',
      rollupOptions: {
        input: resolve(__dirname, 'index.html')
      }
    },
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),
        '@assets': resolve(__dirname, 'src/assets')
      }
    },
    plugins: [react()]
  }
})
