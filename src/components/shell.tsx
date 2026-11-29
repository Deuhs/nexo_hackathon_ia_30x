import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, CircleHelp, FlaskConical, FolderOpen, House, Layers2, ListChecks, Moon, Plus, Sun, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'

const destinations = [
  { route: '/', title: 'Inicio', Icon: House },
  { route: '/fondos', title: 'Fondos', Icon: Wallet },
  { route: '/proyectos', title: 'Proyectos', Icon: FolderOpen },
  { route: '/pagos', title: 'Pagos', Icon: ListChecks },
] as const
const demoDestination = { route: '/demo', title: 'Recorrido de prueba', Icon: FlaskConical } as const

export function useRoute() {
  const read = () => window.location.hash.slice(1) || '/'
  const [route, setRoute] = useState(read)
  const current = useRef(route)
  const positions = useRef(new Map<string, number>())
  useEffect(() => {
    function onChange() {
      const next = read()
      positions.current.set(current.current, window.scrollY)
      current.current = next
      setRoute(next)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  useEffect(() => {
    if (!route.includes('#')) window.scrollTo(0, positions.current.get(route) ?? 0)
  }, [route])
  return route
}

function currentTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem('nexo.theme')
  return saved === 'light' || saved === 'dark'
    ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function Destination({ item, route, href = '#' + item.route }: {
  item: typeof destinations[number] | typeof demoDestination; route: string; href?: string
}) {
  const { Icon, title } = item
  const active = item.route === '/' ? route === '/' : route.startsWith(item.route)
  return (
    <a className="nav-item" href={href} aria-current={active ? 'page' : undefined}>
      <Icon aria-hidden="true" size={19} strokeWidth={1.8} /><span>{title}</span>
    </a>
  )
}

export function Shell({ route, children, onHelp, demoHref, companyName = 'Estudio Norte' }: {
  route: string; children: ReactNode; onHelp: () => void; demoHref: string; companyName?: string
}) {
  const [theme, setTheme] = useState(currentTheme)
  const showDock = destinations.some((item) => item.route === route)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const query = matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setTheme(currentTheme())
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [theme])
  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('nexo.theme', next)
    setTheme(next)
  }
  return (
    <div className={showDock ? 'shell shell-with-dock' : 'shell'}>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        document.getElementById('main-content')?.focus()
      }}>Saltar al contenido</a>
      <aside className="sidebar">
        <a className="brand" href="#/"><span className="brand-mark"><Layers2 size={22} aria-hidden="true" /></span><span>Nexo</span></a>
        <nav aria-label="Navegación principal">
          {destinations.map((item) => <Destination key={item.route} item={item} route={route} />)}
          <Destination item={demoDestination} route={route} href={demoHref} />
        </nav>
        <a className="nav-item prepare-link" href="#/pagos/preparar"><Plus size={19} aria-hidden="true" /><span>Preparar pagos</span></a>
        <div className="sidebar-footer"><span className="tag">Modo demo</span><small>No se mueve dinero real.</small></div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="company"><span className="company-avatar" aria-hidden="true">N</span><span><strong>{companyName}</strong><small>Empresa de demostración</small></span></div>
          <div className="toolbar">
            <Button variant="ghost" size="icon" aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema oscuro'} onClick={toggleTheme}>
              {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </Button>
            <Button variant="ghost" size="icon" aria-label="Ayuda" onClick={onHelp}><CircleHelp aria-hidden="true" /></Button>
            <a className="toolbar-link" aria-label="Avisos de pagos" href="#/pagos"><Bell size={18} aria-hidden="true" /></a>
          </div>
        </header>
        <nav className="mobile-demo-nav" aria-label="Accesos de demostración">
          <Destination item={demoDestination} route={route} href={demoHref} />
        </nav>
        <main id="main-content" tabIndex={-1}>{children}</main>
      </div>
      {showDock && <nav className="dock" aria-label="Navegación móvil">
        <Destination item={destinations[0]} route={route} /><Destination item={destinations[1]} route={route} />
        <a className="dock-prepare" href="#/pagos/preparar"><span><Plus size={23} aria-hidden="true" /></span>Preparar</a>
        <Destination item={destinations[2]} route={route} /><Destination item={destinations[3]} route={route} />
      </nav>}
    </div>
  )
}
