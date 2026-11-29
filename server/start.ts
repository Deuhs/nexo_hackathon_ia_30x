import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createAssistantHandler } from './assistant.ts'

const handler = createAssistantHandler(process.env, 'published', fetch, issues => {
  if (issues.length) console.warn('[nexo-assistant] Desactivado: ' + issues.join('; '))
  else console.info('[nexo-assistant] Configuración del servidor válida.')
})
const relay = createServer((req, res) => { void handler(req, res, () => res.writeHead(404).end()) })
relay.listen(0, '127.0.0.1', () => {
  const address = relay.address()
  if (!address || typeof address === 'string') throw new Error('Could not bind the Nexo assistant relay')
  const caddy = spawn('caddy', ['run', '--config', 'Caddyfile', '--adapter', 'caddyfile'], {
    stdio: 'inherit', windowsHide: true,
    env: { ...process.env, NEXO_ASSISTANT_RELAY_PORT: String(address.port) },
  })
  const stop = () => { caddy.kill(); relay.close() }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  caddy.once('error', () => { console.error('Caddy could not start.'); process.exitCode = 1; relay.close() })
  caddy.once('exit', (code, signal) => { process.exitCode = code ?? (signal ? 0 : 1); relay.close() })
})
