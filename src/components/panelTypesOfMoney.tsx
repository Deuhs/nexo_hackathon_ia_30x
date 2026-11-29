export default function PanelTypesOfMoney() {
  const currencies = [
    {
      code: "USDC",
      name: "Dólar digital",
      rate: "4,5%",
      base: "Moneda actual",
      extra: "",
      yieldLabel: "Base actual",
      annual: "+13,50 USDC",
      badge: null,
      accent: false,
      recommended: false,
    },
    {
      code: "USDT",
      name: "Tether · Dólar digital",
      rate: "5,4%",
      base: "",
      extra: "+2,70 USDC vs. actual",
      yieldLabel: "",
      annual: "+16,20 USDC",
      badge: "Actual",
      accent: true,
      recommended: false,
    },
    {
      code: "EURC",
      name: "Euro digital · Mayor rendimiento estable",
      rate: "6,2%",
      base: "Recomendado por Agente",
      extra: "+5,10 USDC vs. actual",
      yieldLabel: "",
      annual: "+18,60 USDC",
      badge: null,
      accent: true,
      recommended: true,
    },
    {
      code: "ARS Digital",
      name: "Pesos digitales · tasa local alta",
      rate: "28,0%",
      base: "Alta tasa · Volatil",
      extra: "+70,50 USDC vs. actual",
      yieldLabel: "",
      annual: "+84,00 USDC",
      badge: null,
      accent: false,
      recommended: false,
    },
  ]

  return (
    <section
      aria-label="Comparativa de monedas"
      className="w-full max-w-[750px] rounded-[18px] p-5"
      style={{ fontFamily: "Inter, Arial, sans-serif" }}
    >
     <header className="mb-4 flex items-center justify-between">
        <h2 className="text-[16px] font-semibold tracking-[0.08em] text-[#ffffff]">
          COMPARATIVA DE MONEDAS
        </h2>
        <span className="text-[12px] text-[#8293a8]">Tasa anual (TNA)</span>
      </header>

      <div className="space-y-10">
        {currencies.map((currency) => (
          <article
            key={currency.code}
            className={`grid grid-cols-[1fr_auto] rounded-[15px] border px-5 py-4 transition-colors ${
              currency.recommended
                ? "border-[#2dfbb3] bg-[#0ffa9412]"
                : null
            }`}
          >
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <strong className="text-[18px] text-[#f4f7fb]">
                  {currency.code}
                </strong>
                {currency.base && (
                  <span
                    className={`rounded-md px-2 py-1 text-[12px] ${
                      currency.recommended
                        ? "bg-[#26385c] text-[#9fb6d7]"
                        : currency.code === "USDT"
                          ? "bg-[#0e4a3d] text-[#35ddae]"
                          : "bg-[#26385c] text-[#d0a95c]"
                    }`}
                  >
                    {currency.base}
                  </span>
                )}
              </div>

              <p className="truncate text-[14px] text-[#91a2b8]">
                {currency.name}
              </p>

              {currency.extra && (
                <p
                  className={`mt-2 text-[13px] font-semibold ${
                    currency.recommended
                      ? "text-[#8aeb65]"
                      : currency.code === "ARS Digital"
                        ? "text-[#e0d96a]"
                        : "text-[#35ddae]"
                  }`}
                >
                  {currency.extra}
                </p>
              )}

              {currency.yieldLabel && (
                <p className="mt-2 text-[13px] text-[#71869f]">
                  {currency.yieldLabel}
                </p>
              )}
            </div>

            <div className="min-w-[118px] text-right">
              <div
                className={`text-[21px] font-bold ${
                  currency.accent ? "text-[#f4f7fb]" : "text-[#f4f7fb]"
                }`}
              >
                {currency.rate}
              </div>
              <div className="mt-1 text-[14px] font-semibold text-[#dbe5ef]">
                {currency.annual}
              </div>
              <div className="mt-1 text-[12px] text-[#8293a8]">en 1 año</div>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
