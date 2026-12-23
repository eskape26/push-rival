import { cpSync } from 'node:fs'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Le moteur MediaPipe est servi par le site lui-même : aucun appel à un tiers.
cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'public/pose/wasm', { recursive: true, filter: f => !f.includes('mask_tracker') })

// Le site ne peut parler qu'à lui-même et aux deux relais (coupe aussi les statistiques de MediaPipe).
const CSP = "default-src 'self'; connect-src 'self' data: blob: wss://broker.hivemq.com:8884 wss://broker.emqx.io:8084; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; worker-src 'self' blob:"
const csp = { name: 'csp', apply: 'build' as const, transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' as const }] }

export default defineConfig({ base: './', plugins: [react(), tailwind(), csp], build: { target: 'es2022', chunkSizeWarningLimit: 900 } })
