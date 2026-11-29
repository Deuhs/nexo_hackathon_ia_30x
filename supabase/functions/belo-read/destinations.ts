export type DestinationSummary = { currency: string; network: string; masked: string }
type Access = { companyId: string; userId: string; collaboratorId: string }
type Destination = { currency: string; network: string; destination: string }
export type DestinationStore = {
  save: (access: Access, destination: Destination) => Promise<DestinationSummary | null>
  summary: (access: Access) => Promise<DestinationSummary | null>
}
type Rpc = (name: 'nexo_store_test_destination' | 'nexo_test_destination_summary',
  fields: Record<string, string>) => Promise<unknown>

export function createDestinationStore(secret: string, rpc: Rpc): DestinationStore {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(secret)) throw new Error('Invalid destination key')
  const keyBytes = Uint8Array.from(atob(secret), c => c.charCodeAt(0))
  const key = () => crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt'])
  const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  const args = (access: Access) => ({
    p_company_id: access.companyId, p_collaborator_id: access.collaboratorId, p_actor_id: access.userId,
  })
  return {
    async save(access, { currency, network, destination }) {
      const masked = '••••' + (destination.length > 8 ? destination.slice(-4) : '')
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const encoder = new TextEncoder()
      const additionalData = encoder.encode(JSON.stringify([
        'nexo-test-destination-v1', access.companyId, access.collaboratorId, currency, network,
      ]))
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData },
        await key(), encoder.encode(destination))
      const stored = await rpc('nexo_store_test_destination', { ...args(access),
        p_currency: currency, p_network: network, p_masked: masked,
        p_nonce: encode(iv), p_ciphertext: encode(new Uint8Array(ciphertext)),
      })
      if (stored === false) return null
      if (stored !== true) throw new Error('Unexpected destination write result')
      return { currency, network, masked }
    },
    async summary(access) {
      const result = await rpc('nexo_test_destination_summary', args(access))
      if (result === null) return null
      const { currency, network, masked } = result as Partial<DestinationSummary>
      if (typeof currency !== 'string' || !/^(COLt|USDC)$/.test(currency) ||
        typeof network !== 'string' || !/^(BASE|ARBITRUM_ONE|BELOTAG)$/.test(network) ||
        typeof masked !== 'string' || !/^••••[A-Za-z0-9_.-]{0,4}$/.test(masked)) {
        throw new Error('Invalid destination summary')
      }
      return { currency, network, masked }
    },
  }
}
