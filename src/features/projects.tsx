import { useState, type FormEvent } from 'react'
import { ArrowLeft, FolderOpen, Plus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CurrencyLabel } from '@/components/currency-label'
import { Card } from '@/components/ui/card'
import { Panel } from '@/components/panel'
import { displayAmount, displayDate, displayDestination } from '@/lib/presentation'
import { stateLabel, type Collaborator, type CommitmentInput, type Overview, type Project, type Proposal } from '@/lib/model'
import { isLocalCurrency, localCurrencyFor } from '@/lib/currency-catalog'
import type { LocalBackend } from '@/lib/local-supabase'
import { DestinationCheck } from './destination-check'

export type Mutate = <T>(name: string, args: Record<string, unknown>) => Promise<T>

function commitmentDraft(today: string): CommitmentInput {
  return { collaborator_id: '', concept: '', due_date: today, amount: '', currency: 'USDC' }
}

function Back({ to = '/proyectos', children = 'Volver a proyectos' }) {
  return <a className="back-link" href={'#' + to}><ArrowLeft size={16} aria-hidden="true" />{children}</a>
}

function ReadOnly() {
  return <p className="notice">Se requiere acceso de administrador y un saldo verificado para guardar cambios.</p>
}

function CollaboratorForm({ mutate, onSaved }: { mutate?: Mutate; onSaved: (id: string, currency: string) => void }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [country, setCountry] = useState('CO')
  const [currency, setCurrency] = useState('USDC')
  const suggested = localCurrencyFor(country)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mutate || pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      const id = await mutate<string>('nexo_add_collaborator', {
        p_name: fields.get('name'), p_country: fields.get('country'),
        p_currency: fields.get('currency'), p_demo_suffix: fields.get('suffix'),
      })
      onSaved(id, currency)
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo registrar.') }
    finally { setPending(false) }
  }
  if (!mutate) return <ReadOnly />
  return <form className="fields" onSubmit={submit}>
    <label>Nombre<input name="name" required maxLength={120} autoComplete="off" /></label>
    <div className="field-grid">
      <label>País (código de dos letras)<input name="country" required pattern="[A-Za-z]{2}" maxLength={2}
        value={country} onChange={event => setCountry(event.target.value.toUpperCase())} /></label>
      <label>Moneda de cobro<input name="currency" required pattern="[A-Za-z]{3,8}" maxLength={8}
        value={currency} onChange={event => setCurrency(event.target.value.toUpperCase())} /></label>
    </div>
    {suggested && suggested !== currency && <div className="actions">
      <span className="small-note">Moneda local sugerida: {suggested}. La ruta se valida al preparar el pago.</span>
      <Button type="button" size="sm" variant="outline" onClick={() => setCurrency(suggested)}>Usar {suggested}</Button>
    </div>}
    <label>Terminación ficticia (2 a 4 caracteres)<input name="suffix" required pattern="[A-Za-z0-9]{2,4}" autoComplete="off" /></label>
    <p className="small-note">No ingreses una dirección de pago real.</p>
    {error && <p className="notice error" role="alert">{error}</p>}
    <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar colaborador'}</Button>
  </form>
}

function ProjectForm({ data, project, mutate }: { data: Overview; project?: Project; mutate?: Mutate }) {
  const [kind, setKind] = useState<'project' | 'payroll'>('project')
  const [rows, setRows] = useState(() => [commitmentDraft(data.today)])
  const [inlinePerson, setInlinePerson] = useState<number | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  function update(index: number, patch: Partial<CommitmentInput>) {
    setRows((prior) => prior.map((row, position) => position === index ? { ...row, ...patch } : row))
  }
  function selectPerson(index: number, collaborator?: Pick<Collaborator, 'id' | 'currency'>) {
    const previous = rows[index]
    const receives = collaborator?.currency && isLocalCurrency(collaborator.currency) ? collaborator.currency : undefined
    update(index, { collaborator_id: collaborator?.id ?? '', currency: receives ? 'USDC' : collaborator?.currency ?? 'USDC',
      amount: receives || previous?.receive_currency ? '' : previous?.amount ?? '',
      receive_currency: receives, receive_amount: receives ? '' : undefined })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mutate || pending) return
    const fields = new FormData(event.currentTarget)
    const entries = rows.map((row) => ({ ...row, amount: row.amount.replace(',', '.'),
      receive_amount: row.receive_amount?.replace(',', '.') }))
    const invalid = entries.findIndex((row) => !/^[0-9]{1,14}(\.[0-9]{1,6})?$/.test(row.amount) || !/[1-9]/.test(row.amount))
    if (invalid >= 0) {
      setError('Ingresa un importe positivo de hasta seis decimales.')
      document.getElementById('commitment-amount-' + invalid)?.focus()
      return
    }
    const invalidReceive = entries.findIndex(row => row.receive_currency &&
      (!row.receive_amount || !/[1-9]/.test(row.receive_amount) ||
        !(row.receive_currency === 'CLP' ? /^[0-9]{1,14}$/ : /^[0-9]{1,14}(\.[0-9]{1,2})?$/).test(row.receive_amount)))
    if (invalidReceive >= 0) {
      setError('Ingresa un importe de cobro positivo: pesos chilenos sin decimales y las demás monedas con hasta dos.')
      document.getElementById('commitment-receive-' + invalidReceive)?.focus()
      return
    }
    setPending(true)
    setError('')
    try {
      const id = project?.id ?? await mutate<string>('nexo_add_project', {
        p_name: fields.get('name'), p_kind: kind, p_period: kind === 'payroll' ? fields.get('period') : null,
        p_commitments: entries,
      })
      if (project) await mutate('nexo_add_commitments', { p_project_id: project.id, p_commitments: entries })
      window.location.hash = '/proyectos/' + id
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo guardar.') }
    finally { setPending(false) }
  }
  return <>
    <Back to={project ? '/proyectos/' + project.id : '/proyectos'}>{project ? 'Volver al proyecto' : undefined}</Back>
    <div className="page-heading"><div><h1>{project ? 'Agregar pago' : 'Crear proyecto o nómina'}</h1><p>Guardar programa compromisos; no envía pagos.</p></div></div>
    {!mutate ? <ReadOnly /> : <form className="fields surface form-surface" onSubmit={submit}>
      {!project && <div className="field-grid">
        <label>Nombre<input name="name" required maxLength={120} /></label>
        <label>Tipo<select value={kind} onChange={event => setKind(event.target.value as typeof kind)}><option value="project">Proyecto</option><option value="payroll">Nómina</option></select></label>
        {kind === 'payroll' && <label>Período<input name="period" required type="month" /></label>}
      </div>}
      {rows.map((row, index) => <fieldset key={index} className="commitment-fields">
        <legend>Compromiso {index + 1}</legend>
        <div className="field-grid">
          <label>Colaborador<select required value={row.collaborator_id}
            onChange={event => selectPerson(index, data.collaborators.find(person => person.id === event.target.value))}>
            <option value="">Selecciona un colaborador</option>{data.collaborators.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select></label>
          <Button type="button" variant="outline" className="align-end" onClick={() => setInlinePerson(index)}><Plus aria-hidden="true" /> Nuevo colaborador</Button>
        </div>
        <label>Concepto<input value={row.concept} required maxLength={160} onChange={event => update(index, { concept: event.target.value })} /></label>
        <div className="field-grid">
          <label>Vencimiento<input type="date" required value={row.due_date} onChange={event => update(index, { due_date: event.target.value })} /></label>
          <label>{row.receive_currency ? 'Tope de débito en USDC' : 'Importe'}
            <input id={'commitment-amount-' + index} inputMode="decimal" required value={row.amount} onChange={event => update(index, { amount: event.target.value })} />
          </label>
          {row.receive_currency ? <label>Importe que recibe ({row.receive_currency})
            <input id={'commitment-receive-' + index} required inputMode={row.receive_currency === 'CLP' ? 'numeric' : 'decimal'}
              value={row.receive_amount ?? ''} onChange={event => update(index, { receive_amount: event.target.value })} />
          </label> : <label>Moneda<input required pattern="[A-Z]{3,8}" value={row.currency} onChange={event => update(index, { currency: event.target.value.toUpperCase() })} /></label>}
        </div>
        {row.receive_currency && <p className="small-note">El tope reserva USDC e incluye la comisión. No se envían fondos al guardar.</p>}
        {rows.length > 1 && <Button type="button" variant="ghost" onClick={() => setRows(prior => prior.filter((_, position) => position !== index))}>Quitar compromiso {index + 1}</Button>}
      </fieldset>)}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="actions">
        <Button type="button" variant="outline" disabled={rows.length >= 50} onClick={() => setRows([...rows, commitmentDraft(data.today)])}>Agregar compromiso</Button>
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : project ? 'Guardar compromiso' : kind === 'payroll' ? 'Guardar nómina' : 'Guardar proyecto'}</Button>
      </div>
    </form>}
    <Panel title="Nuevo colaborador" description="Registra una terminación ficticia sin perder este borrador." open={inlinePerson !== null} onClose={() => setInlinePerson(null)}>
      <CollaboratorForm mutate={mutate} onSaved={(id, currency) => {
        if (inlinePerson !== null) selectPerson(inlinePerson, { id, currency })
        setInlinePerson(null)
      }} />
    </Panel>
  </>
}

function amountSummary(rows: CommitmentInput[]) {
  const totals = new Map<string, bigint>()
  for (const row of rows) {
    const [whole = '0', fraction = ''] = (row.receive_amount ?? row.amount).split('.')
    const currency = row.receive_currency ?? row.currency
    totals.set(currency, (totals.get(currency) ?? 0n) + BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0')))
  }
  return [...totals].map(([currency, quantity]) => displayAmount(
    (quantity / 1_000_000n) + '.' + (quantity % 1_000_000n).toString().padStart(6, '0'), currency,
  )).join(' · ') || '—'
}

export function Projects({ data, route, mutate, readBelo }: {
  data: Overview; route: string; mutate?: Mutate; readBelo?: LocalBackend['readBelo']
}) {
  const [filter, setFilter] = useState('all')
  const [personOpen, setPersonOpen] = useState(false)
  const [checkingId, setCheckingId] = useState<string | null>(null)
  const [preparingId, setPreparingId] = useState<string | null>(null)
  const [prepareError, setPrepareError] = useState('')
  const selectedPerson = data.collaborators.find(person => person.id === checkingId)
  const project = data.projects.find(entry => entry.id === route.split('/')[2])
  async function prepare(id: string) {
    if (!mutate || preparingId) return
    setPreparingId(id)
    setPrepareError('')
    try {
      const proposal = await mutate<Proposal>('nexo_prepare', { p_commitment_id: id })
      window.location.hash = '/pagos/' + proposal.id
    } catch (failure) {
      setPrepareError(failure instanceof Error ? failure.message : 'No se pudo preparar el pago.')
    } finally { setPreparingId(null) }
  }
  if (route === '/proyectos/nuevo' || (project && route.endsWith('/agregar'))) {
    return <ProjectForm key={route} project={project} data={data} mutate={mutate} />
  }
  if (route === '/proyectos/colaboradores') return <>
    <Back />
    <div className="page-heading"><div><h1>Colaboradores</h1><p>Personas y destinos enmascarados de la empresa.</p></div>
      <Button disabled={!mutate} onClick={() => setPersonOpen(true)}><Plus aria-hidden="true" /> Nuevo colaborador</Button></div>
    <Card className="surface list-surface">{data.collaborators.length === 0 ? <div className="empty-block">Todavía no hay colaboradores registrados.</div> :
      <ul className="line-items">{data.collaborators.map(person => <li key={person.id}>
        <span><strong>{person.name}</strong><small>{person.country} · {displayDestination(person.destination)}</small></span>
        <span className="line-right"><CurrencyLabel code={person.currency} />
          {readBelo && data.role === 'admin' && <Button type="button" variant="outline" size="sm"
            aria-label={'Validar destino de ' + person.name} onClick={() => setCheckingId(person.id)}>Validar destino</Button>}
        </span>
      </li>)}</ul>}</Card>
    <Panel title="Nuevo colaborador" description="Solo se guardará una terminación ficticia." open={personOpen} onClose={() => setPersonOpen(false)}>
      <CollaboratorForm mutate={mutate} onSaved={() => setPersonOpen(false)} />
    </Panel>
    {readBelo && data.role === 'admin' && <Panel title="Validar destino"
      description="Comprueba la compatibilidad de una ruta sin guardar el destino, cotizar ni enviar fondos."
      open={Boolean(selectedPerson)} onClose={() => setCheckingId(null)}>
      {selectedPerson && <DestinationCheck key={selectedPerson.id} person={selectedPerson} companyId={data.company.id} read={readBelo} />}
    </Panel>}
  </>
  if (project) {
    const rows = data.commitments.filter(row => row.project_id === project.id)
    const realized = rows.filter(row => row.state === 'realized')
    return <>
      <Back />
      <div className="page-heading"><div><h1>{project.name}</h1><p>{project.kind === 'payroll' ? 'Nómina · ' + project.period : 'Proyecto'}</p></div>
        <Button nativeButton={false} render={<a href={'#/proyectos/' + project.id + '/agregar'} />}><Plus aria-hidden="true" /> Agregar pago</Button>
      </div>
      <dl className="metric-grid">
        <div><dt>Programado</dt><dd>{amountSummary(rows)}</dd></div>
        <div><dt>Realizado</dt><dd>{amountSummary(realized)}</dd></div>
        <div><dt>Pendiente</dt><dd>{amountSummary(rows.filter(row => row.state !== 'realized'))}</dd></div>
      </dl>
      <h2 className="block-title">Compromisos</h2>
      {prepareError && <p className="notice error" role="alert">{prepareError}</p>}
      <Card className="surface list-surface">{rows.length === 0 ? <div className="empty-block">Agrega un pago para programar un compromiso.</div> : <ul className="line-items">
        {rows.map(row => {
          const person = data.collaborators.find(item => item.id === row.collaborator_id)
          const proposal = data.proposals.find(item => item.commitment_id === row.id)
          const operation = data.operations.find(item => item.commitment_id === row.id && item.state !== 'failed')
          const ready = proposal?.state === 'ready' && Date.parse(proposal.expires_at) > Date.now()
          return <li key={row.id}>
          <span><strong>{person?.name ?? 'Colaborador'}</strong><small>{row.concept} · {displayDate(row.due_date)}</small>
            {person && <small>{person.country} · {displayDestination(person.destination)}</small>}
            {operation
              ? <a className="inline-link" href={'#/fondos/' + operation.id}>Ver movimiento</a>
              : proposal && (ready || !mutate)
                ? <a className="inline-link" href={'#/pagos/' + proposal.id}>Revisar pago</a>
                : row.state === 'pending' && mutate &&
                  <Button variant="outline" size="sm" disabled={preparingId !== null} aria-label={'Preparar pago para ' + (person?.name ?? 'colaborador')}
                    onClick={() => void prepare(row.id)}>{preparingId === row.id ? 'Preparando…' : 'Preparar pago'}</Button>}
          </span>
          <span className="line-right"><strong>{displayAmount(row.receive_amount ?? row.amount, row.receive_currency ?? row.currency)}</strong>
            {row.receive_currency && <small>Tope programado: {displayAmount(row.amount, row.currency)}</small>}
            <small>{stateLabel[row.state]}</small>
          </span>
        </li> })}
      </ul>}</Card>
    </>
  }
  const projects = data.projects.filter(entry => filter === 'all' || entry.kind === filter)
  return <>
    <div className="page-heading"><div><h1>Proyectos</h1><p>Organiza proyectos, nóminas y compromisos por fecha y moneda.</p></div>
      <Button nativeButton={false} render={<a href="#/proyectos/nuevo" />}><Plus aria-hidden="true" /> Crear proyecto o nómina</Button>
    </div>
    <div className="filter-bar"><label>Tipo de registro <select value={filter} onChange={event => setFilter(event.target.value)}>
      <option value="all">Todos</option><option value="project">Proyecto</option><option value="payroll">Nómina</option>
    </select></label><Button variant="outline" nativeButton={false} render={<a href="#/proyectos/colaboradores" />}><Users aria-hidden="true" /> Colaboradores</Button></div>
    <Card className="surface list-surface">{projects.length === 0
      ? <div className="empty-block"><strong>No se encontraron proyectos.</strong><p>Cambia el filtro o registra un proyecto.</p></div>
      : <ul className="line-items">{projects.map(item => {
        const rows = data.commitments.filter(row => row.project_id === item.id)
        return <li key={item.id}><span><a className="record-link" href={'#/proyectos/' + item.id}><FolderOpen size={17} aria-hidden="true" />{item.name}</a>
          <small>{item.kind === 'payroll' ? 'Nómina · ' + item.period : 'Proyecto'}</small></span>
          <span className="line-right"><strong>{amountSummary(rows.filter(row => row.state !== 'realized'))}</strong>
            <small>Pendiente · Realizado: {amountSummary(rows.filter(row => row.state === 'realized'))}</small></span></li>
      })}</ul>}</Card>
  </>
}
