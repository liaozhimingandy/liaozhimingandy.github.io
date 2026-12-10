import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 迁移期独立工程：默认 5175，代理到与 Vue 前端相同的本地后端。
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5175,
    // 本地同时支持 localhost 与 127.0.0.1，避免浏览器解析 IPv6 时连不上。
    host: true,
    proxy: {
      '/v1': {
        target: process.env.AP_DEV_API || 'http://127.0.0.1:8003',
        changeOrigin: true,
      },
      '/images': {
        target: process.env.AP_DEV_API || 'http://127.0.0.1:8003',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})
