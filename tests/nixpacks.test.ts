import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function readManifest(name: string) {
  return JSON.parse(readFileSync(new URL('../' + name, import.meta.url), 'utf8'))
}

describe('plan de despliegue de Nixpacks', () => {
  it('reemplaza el Node detectado por un Node 24 de un archivo Nixpkgs inmutable', () => {
    const { buildImage, phases } = readManifest('nixpacks.json')
    expect(buildImage).toMatch(/^ghcr\.io\/railwayapp\/nixpacks:ubuntu-\d+@sha256:[a-f0-9]{64}$/)
    expect(phases.setup.nixPkgs).toEqual(['nodejs_24'])
    expect(phases.setup.nixpkgsArchive).toMatch(/^[a-f0-9]{40}$/)
    expect(phases.caddy.nixpkgsArchive).toBe(phases.setup.nixpkgsArchive)
    expect(readManifest('package.json').engines.node).toBe('^22.12.0 || ^24.0.0')
  })

  it('conserva los binarios opcionales de Linux al instalar con lockfile', () => {
    const { phases } = readManifest('nixpacks.json')
    const lock = readManifest('package-lock.json')
    expect(phases.install.cmds).toContain('npm ci --include=dev --include=optional')
    expect(lock.packages['node_modules/@rolldown/binding-linux-x64-gnu']).toMatchObject({
      version: lock.packages['node_modules/rolldown'].version,
      os: ['linux'], cpu: ['x64'], optional: true,
    })
  })

  it('compila y sirve dist en el puerto del contenedor sin usar Vite dev', () => {
    const { phases, start } = readManifest('nixpacks.json')
    const { scripts } = readManifest('package.json')
    const caddy = readFileSync(new URL('../Caddyfile', import.meta.url), 'utf8')
    expect(phases.build.dependsOn).toEqual(['install', 'caddy'])
    expect(phases.build.cmds).toEqual(['npm run build'])
    expect(phases.caddy.nixPkgs).toEqual(['caddy'])
    expect(start.cmd).toBe('npm start')
    expect(scripts.start).toBe('node --experimental-strip-types server/start.ts')
    expect(caddy).toContain(':{$PORT:3000}')
    expect(caddy).toMatch(/^\s*root \* dist\s*$/m)
    expect(caddy).toMatch(/^\s*file_server\s*$/m)
    expect(caddy).toContain('handle /api/assistant/*')
    expect(caddy).toContain('reverse_proxy 127.0.0.1:')
  })
})
