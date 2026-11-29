import { useState } from 'react'
import { Landmark } from 'lucide-react'
import { getCurrency } from '@/lib/currency-catalog'

function AssetIcon({ src }: { src: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? null : <img src={src} width={32} height={32} alt="" onError={() => setFailed(true)} />
}

export function CurrencyLabel({ code }: { code: string }) {
  const currency = getCurrency(code)
  if (!currency) return <span>{code}</span>
  return <span className="currency-label">
    {currency.icon ? <AssetIcon key={currency.icon} src={currency.icon} /> :
      currency.kind === 'fiat' ? <Landmark size={16} aria-hidden="true" /> : null}
    <span><strong>{currency.code}</strong> · {currency.name}</span>
  </span>
}
