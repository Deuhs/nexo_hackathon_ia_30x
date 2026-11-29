import { PGliteWorker } from '@electric-sql/pglite/worker'
import { workspaceClient, type WorkspaceClient } from './browser-workspace-rpc'

let client: Promise<WorkspaceClient> | null = null

export function openBrowserWorkspace() {
  if (!client) client = (async () => {
    const thread = new Worker(new URL('./browser-workspace.worker.ts', import.meta.url), { type: 'module' })
    try {
      const db = await PGliteWorker.create(thread, { id: 'nexo-workspace-v1', dataDir: 'idb://nexo-workspace-v1' })
      return workspaceClient(db)
    } catch (error) {
      thread.terminate()
      client = null
      throw error
    }
  })()
  return client
}
