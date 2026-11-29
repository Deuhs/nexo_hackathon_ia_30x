import { ArrowDownToLine, ArrowRight, ArrowUpRight, CalendarDays, Eye, EyeOff, FolderPlus, History, ListChecks, Sparkles, Users, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { displayAmount, displayDate } from '@/lib/presentation'

export type HomeSnapshot = {
  balance: string | null
  reserved: string | null
  free: string | null
  currency: string
  cutoff: string
  upcoming: Array<{ id: string; name: string; concept: string; amount: string | null; date: string; currency: string }>
}

const shortcuts = [
  { label: 'Nuevo proyecto', href: '#/proyectos/nuevo', Icon: FolderPlus, hue: 'mint' },
  { label: 'Colaboradores', href: '#/proyectos/colaboradores', Icon: Users, hue: 'violet' },
  { label: 'Aprobaciones', href: '#/pagos', Icon: ListChecks, hue: 'mint' },
  { label: 'Movimientos', href: '#/fondos#movimientos', Icon: History, hue: 'violet' },
]

export function Home({ snapshot, loading, onDeposit, onCutoff }: {
  snapshot: HomeSnapshot; loading: boolean; onDeposit: () => void; onCutoff?: (date: string) => void
}) {
  const [hidden, setHidden] = useState(false)
  const amount = (value: string | null, currency = snapshot.currency) => value === null ? 'No disponible' : hidden ? '••••••' : displayAmount(value, currency)
  return (
    <>
      <div className="page-heading">
        <div><h1>Inicio</h1><p>Organiza tus pagos sin perder de vista lo que ya está comprometido.</p></div>
        <Popover>
          <PopoverTrigger render={<Button variant="outline" className="cutoff-control" />}>
            <CalendarDays aria-hidden="true" /> Corte: {displayDate(snapshot.cutoff)}
          </PopoverTrigger>
          <PopoverContent align="end" className="cutoff-popover">
            <strong>Fecha de corte</strong>
            <p>Incluye los compromisos pendientes que vencen hasta ese día.</p>
            {onCutoff
              ? <input type="date" aria-label="Fecha de corte" value={snapshot.cutoff} onChange={event => { if (event.target.value) onCutoff(event.target.value) }} />
              : <time dateTime={snapshot.cutoff}>{displayDate(snapshot.cutoff)}</time>}
          </PopoverContent>
        </Popover>
      </div>

      <div className="home-top">
        <Card className="surface balance-card" aria-busy={loading}>
          <div className="section-heading">
            <h2><Wallet size={19} aria-hidden="true" /> Fondos disponibles</h2>
            <Button variant="ghost" size="icon" aria-label={hidden ? 'Mostrar importes' : 'Ocultar importes'} onClick={() => setHidden(!hidden)}>
              {hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
          {loading
            ? <span className="skeleton balance-skeleton" role="status" aria-label="Cargando fondos" />
            : <div className="balance-value" data-testid="free-balance">{amount(snapshot.free)}</div>}
          <p>Dinero libre después de proteger los compromisos del corte.</p>
          <dl className="balance-breakdown">
            <div><dt>Saldo en cuenta</dt><dd>{loading ? <span className="skeleton" /> : amount(snapshot.balance)}</dd></div>
            <div><dt>Compromisos protegidos</dt><dd>{loading ? <span className="skeleton" /> : amount(snapshot.reserved)}</dd></div>
          </dl>
        </Card>
        <Card className="surface deposit-card">
          <span className="feature-icon violet"><ArrowDownToLine size={22} aria-hidden="true" /></span>
          <div><h2>Recargar fondos</h2><p>Consulta cómo funcionaría un depósito en la demostración.</p></div>
          <Button variant="outline" onClick={onDeposit}>Recargar <ArrowRight aria-hidden="true" /></Button>
        </Card>
      </div>

      <section className="assistant-strip" aria-labelledby="assistant-title">
        <span className="feature-icon violet"><Sparkles size={22} aria-hidden="true" /></span>
        <div><h2 id="assistant-title">Asistente de pagos</h2><p>Prepara una propuesta y revisa cuánto quedaría libre antes de decidir.</p></div>
        <Button nativeButton={false} render={<a href="#/pagos/preparar" />}>Preparar pagos <ArrowRight aria-hidden="true" /></Button>
      </section>

      <section className="page-heading" aria-labelledby="demo-journey-title">
        <div><h2 id="demo-journey-title">Prueba el flujo sin dinero real</h2><p>Revisa una cotización ficticia, prueba un faltante y consulta el resultado de un pago simulado.</p></div>
        <a href="#/demo" data-slot="button" data-variant="outline" className={buttonVariants({ variant: 'outline' })}>
          Ver recorrido de prueba <ArrowRight aria-hidden="true" />
        </a>
      </section>

      <div className="home-bottom">
        <section aria-labelledby="shortcuts-title">
          <h2 id="shortcuts-title" className="block-title">Atajos</h2>
          <div className="shortcut-grid">
            {shortcuts.map(({ label, href, Icon, hue }) =>
              <a className="shortcut" key={label} href={href}>
                <span className={'feature-icon '+hue}><Icon size={19} aria-hidden="true" /></span>
                <span>{label}</span><ArrowUpRight size={15} aria-hidden="true" className="shortcut-arrow" />
              </a>,
            )}
          </div>
        </section>
        <section aria-labelledby="upcoming-title">
          <div className="section-heading upcoming-heading"><h2 id="upcoming-title" className="block-title">Próximos vencimientos</h2><a href="#/proyectos">Ver proyectos</a></div>
          <Card className="surface list-surface">
            {loading ? <div className="empty-block" role="status">Cargando vencimientos…</div> : snapshot.upcoming.length === 0
              ? <div className="empty-block"><strong>No hay vencimientos pendientes.</strong><p>Crea un proyecto para programar un compromiso.</p><a href="#/proyectos/nuevo">Crear proyecto</a></div>
              : <ul className="line-items">{snapshot.upcoming.map((item) => <li key={item.id}>
                <span><strong>{item.name}</strong><small>{item.concept}</small></span>
                <span className="line-right"><strong>{amount(item.amount, item.currency)}</strong><small>{displayDate(item.date)}</small></span>
              </li>)}</ul>}
          </Card>
        </section>
      </div>
    </>
  )
}
