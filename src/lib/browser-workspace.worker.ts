import { PGlite } from '@electric-sql/pglite'
import { worker } from '@electric-sql/pglite/worker'
import { initializeBrowserWorkspace } from './browser-workspace-db'

worker({
  async init(options) {
    const db = await PGlite.create({ dataDir: options.dataDir })
    await initializeBrowserWorkspace(db)
    return db
  },
})
