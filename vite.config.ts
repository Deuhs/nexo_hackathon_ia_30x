import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { createAssistantHandler } from './server/assistant.ts'

function assistantRelay(env: Record<string, string | undefined>): Plugin {
  return {
    name: 'nexo-assistant-relay',
    configureServer(server) { server.middlewares.use(createAssistantHandler(env, 'local')) },
    configurePreviewServer(server) { server.middlewares.use(createAssistantHandler(env, 'local')) },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), assistantRelay({ ...loadEnv(mode, process.cwd(), 'NEXO_ASSISTANT_'), ...process.env })],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@electric-sql/pglite', '@electric-sql/pglite/worker'] },
  test: { include: ['tests/**/*.test.ts'] },
}))
