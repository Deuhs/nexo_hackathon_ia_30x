const scenarios = [
  { code: 'USDC', name: 'Dólar digital de referencia', rate: '4,5 %', estimate: '+13,50 USDC', difference: null },
  { code: 'USDT', name: 'Tether', rate: '5,4 %', estimate: '+16,20 USDC', difference: '+2,70 USDC' },
  { code: 'EURC', name: 'Euro digital', rate: '6,2 %', estimate: '+18,60 USDC', difference: '+5,10 USDC' },
  { code: 'ARS Digital', name: 'Pesos argentinos', rate: '28,0 %', estimate: '+84,00 USDC', difference: '+70,50 USDC' },
]

export default function PanelTypesOfMoney() {
  return <section aria-label="Escenarios simulados">
    <ul className="line-items">
      {scenarios.map(scenario => <li key={scenario.code}>
        <span>
          <strong>{scenario.code}</strong>
          <small>{scenario.name}</small>
          {scenario.difference && <small>{scenario.difference} frente a USDC</small>}
        </span>
        <span className="line-right">
          <strong>{scenario.rate} TNA</strong>
          <small>{scenario.estimate} en un año</small>
        </span>
      </li>)}
    </ul>
    <p className="small-note">El ejemplo no incluye comisiones ni cambios en el tipo de cambio.</p>
  </section>
}
