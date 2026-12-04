import { useEffect, useRef, useState } from 'react'
import { Activity, ArrowDown, ArrowUpRight, Boxes, ChevronDown, CircleHelp, Clock3, Gauge, LogOut, MapPin, Pencil, Plus, RefreshCw, Search, Settings2, Trash2, Truck, Wrench, X } from 'lucide-react'
import { AuthScreen, type AuthMode, type AuthValues } from './AuthScreen'

type Status = 'Available' | 'On route' | 'Maintenance' | 'Standby'
type Vehicle = { id: number; unit_number: string; vehicle_type: string; location: string; status: Status; driver: string; updated_at: string }
type NewVehicle = Omit<Vehicle, 'id' | 'updated_at'>
type User = { id: number; name: string; email: string }

const statusOptions: Status[] = ['Available', 'On route', 'Maintenance', 'Standby']

function timeAgo(value: string): string {
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  if (elapsedSeconds < 60) return 'Just now'
  const elapsedMinutes = Math.floor(elapsedSeconds / 60)
  if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`
  return `${Math.floor(elapsedMinutes / 60)} hr ago`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.detail ?? `Request failed (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [authBusy, setAuthBusy] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [authForm, setAuthForm] = useState<AuthValues>({ name: '', email: '', password: '' })
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [filter, setFilter] = useState('All vehicles')
  const [search, setSearch] = useState('')
  const [activeNav, setActiveNav] = useState('Overview')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null)
  const [modalNotice, setModalNotice] = useState('')
  const [savingVehicle, setSavingVehicle] = useState(false)
  const [deletingVehicle, setDeletingVehicle] = useState(false)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [connection, setConnection] = useState<'connecting' | 'connected' | 'offline'>('connecting')
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState<NewVehicle>({ unit_number: '', vehicle_type: 'Electric van', location: '', status: 'Available', driver: '' })

  async function loadVehicles(showLoading = false) {
    if (showLoading) setLoading(true)
    try {
      setVehicles(await request<Vehicle[]>('/api/vehicles'))
      setNotice('')
      setConnection('connected')
      setLastSyncedAt(new Date())
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load fleet data')
      setConnection('offline')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    request<User | null>('/api/auth/me')
      .then((currentUser) => { if (active) setUser(currentUser) })
      .catch((error: unknown) => {
        if (active) setAuthNotice(error instanceof Error ? error.message : 'Could not check your session')
      })
      .finally(() => { if (active) setAuthLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!authLoading && !user && window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [authLoading, user])

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
      if (event.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setSearch('')
        searchInputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', handleSearchShortcut)
    return () => window.removeEventListener('keydown', handleSearchShortcut)
  }, [])

  useEffect(() => {
    if (user) void loadVehicles(true)
  }, [user])

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthBusy(true)
    setAuthNotice('')
    try {
      const path = authMode === 'register' ? '/api/auth/register' : '/api/auth/login'
      const payload = authMode === 'register'
        ? authForm
        : { email: authForm.email, password: authForm.password }
      const authenticatedUser = await request<User>(path, { method: 'POST', body: JSON.stringify(payload) })
      if (authMode === 'register') {
        setAuthMode('login')
        setAuthForm({ name: '', email: authenticatedUser.email, password: '' })
        setAuthNotice('Account created. Sign in with your email and password to continue.')
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
        return
      }
      setFilter('All vehicles')
      setSearch('')
      setUser(authenticatedUser)
      setAuthForm({ name: '', email: '', password: '' })
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    } catch (error) {
      setAuthNotice(error instanceof Error ? error.message : 'Could not sign in')
    } finally {
      setAuthBusy(false)
    }
  }

  async function logout() {
    try {
      await request('/api/auth/logout', { method: 'POST' })
      setUser(null)
      setVehicles([])
      setFilter('All vehicles')
      setSearch('')
      setAuthMode('login')
      setAuthNotice('')
      setNotice('')
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not sign out')
    }
  }

  const counts = {
    total: vehicles.length,
    active: vehicles.filter((vehicle) => vehicle.status === 'On route').length,
    available: vehicles.filter((vehicle) => vehicle.status === 'Available').length,
    service: vehicles.filter((vehicle) => vehicle.status === 'Maintenance').length,
  }
  const maintenanceVehicles = vehicles.filter((vehicle) => vehicle.status === 'Maintenance')
  const visible = vehicles.filter((vehicle) => {
    const matchesFilter = filter === 'All vehicles' || vehicle.status === filter
    const term = search.trim().toLowerCase()
    return matchesFilter && (!term || [vehicle.unit_number, vehicle.vehicle_type, vehicle.location, vehicle.driver].some((value) => value.toLowerCase().includes(term)))
  })

  async function changeStatus(vehicle: Vehicle, status: Status) {
    try {
      await request(`/api/vehicles/${vehicle.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      await loadVehicles()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not update vehicle')
    }
  }

  function startAddVehicle() {
    setEditingId(null)
    setModalNotice('')
    setForm({ unit_number: '', vehicle_type: 'Electric van', location: '', status: 'Available', driver: '' })
    setShowForm(true)
  }

  function startEditVehicle(vehicle: Vehicle) {
    setEditingId(vehicle.id)
    setModalNotice('')
    setForm({
      unit_number: vehicle.unit_number,
      vehicle_type: vehicle.vehicle_type,
      location: vehicle.location,
      status: vehicle.status,
      driver: vehicle.driver,
    })
    setShowForm(true)
  }

  function closeVehicleForm() {
    setShowForm(false)
    setEditingId(null)
    setModalNotice('')
  }

  async function saveVehicle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavingVehicle(true)
    setModalNotice('')
    try {
      await request(editingId ? `/api/vehicles/${editingId}` : '/api/vehicles', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      })
      setForm({ unit_number: '', vehicle_type: 'Electric van', location: '', status: 'Available', driver: '' })
      setEditingId(null)
      setShowForm(false)
      await loadVehicles()
    } catch (error) {
      setModalNotice(error instanceof Error ? error.message : 'Could not save vehicle')
    } finally {
      setSavingVehicle(false)
    }
  }

  async function deleteVehicle() {
    if (!deleteTarget) return
    setDeletingVehicle(true)
    setModalNotice('')
    try {
      await request(`/api/vehicles/${deleteTarget.id}`, { method: 'DELETE' })
      setDeleteTarget(null)
      await loadVehicles()
    } catch (error) {
      setModalNotice(error instanceof Error ? error.message : 'Could not delete vehicle')
    } finally {
      setDeletingVehicle(false)
    }
  }

  function exportVehicles() {
    const params = new URLSearchParams()
    if (filter !== 'All vehicles') params.set('status', filter)
    if (search.trim()) params.set('search', search.trim())
    const query = params.toString()
    const link = document.createElement('a')
    link.href = `/api/vehicles/export${query ? `?${query}` : ''}`
    link.hidden = true
    document.body.append(link)
    link.click()
    link.remove()
  }

  if (authLoading) {
    return <main className="auth-loading" aria-live="polite">Checking your session…</main>
  }
  if (!user) {
    return <AuthScreen mode={authMode} form={authForm} busy={authBusy} notice={authNotice} onFormChange={setAuthForm} onModeChange={(mode) => { setAuthMode(mode); setAuthForm((current) => ({ ...current, password: '' })); setAuthNotice('') }} onSubmit={submitAuth} />
  }

  const userInitials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="FleetTrack home"><span className="brand-mark"><Truck size={20} /></span><span>fleet<span className="brand-light">track</span></span></a>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace"><span className="workspace-icon">F</span><span><b>Fleet Operations</b><small>Vehicle management</small></span><ChevronDown size={15} /></div>
        <div className="nav-label">OPERATIONS</div>
        <nav className="nav-list" aria-label="Main navigation">
          <a className={activeNav === 'Overview' ? 'nav-item active' : 'nav-item'} href="#overview" onClick={() => setActiveNav('Overview')}><Gauge size={17} /> Overview</a>
          <a className={activeNav === 'Fleet' ? 'nav-item active' : 'nav-item'} href="#fleet" onClick={() => { setActiveNav('Fleet'); setFilter('All vehicles') }}><Truck size={17} /> Fleet <span className="nav-count">{counts.total}</span></a>
          <a className={activeNav === 'Dispatch' ? 'nav-item active' : 'nav-item'} href="#fleet" onClick={() => { setActiveNav('Dispatch'); setFilter('On route') }}><MapPin size={17} /> Dispatch</a>
          <a className={activeNav === 'Maintenance' ? 'nav-item active' : 'nav-item'} href="#fleet" onClick={() => { setActiveNav('Maintenance'); setFilter('Maintenance') }}><Wrench size={17} /> Maintenance <span className="nav-alert">{counts.service}</span></a>
          <a className={activeNav === 'Service queue' ? 'nav-item active' : 'nav-item'} href="#maintenance" onClick={() => setActiveNav('Service queue')}><Activity size={17} /> Service queue</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="profile"><div className="avatar">{userInitials}</div><span><b>{user.name}</b><small>{user.email}</small></span></div>
        </div>
      </aside>

      <main className="main-content" id="overview">
          <header className="topbar"><div className="breadcrumb"><span>Fleet Operations</span><span className="crumb-slash">/</span><b>Overview</b></div><div className="top-actions"><span className="today"><span className={`live-dot ${connection}`} />{connection === 'connecting' ? 'Connecting' : connection === 'connected' ? 'Connected' : 'Offline'}</span><button className="icon-button signout-topbar" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button></div></header>
        <section className="page-heading"><div><div className="eyebrow">{new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date()).toUpperCase()} <span className="eyebrow-line" /></div><h1>Fleet overview<span className="heading-period">.</span></h1><p>Monitor vehicle availability, dispatch, and maintenance.</p></div><button className="primary-button" onClick={startAddVehicle}><Plus size={17} /> Add vehicle</button></section>

        {notice && <div className="notice" role="alert"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss"><X size={16} /></button></div>}

        <section className="metrics" aria-label="Fleet summary">
          <Metric icon={<Boxes size={17} />} label="Total vehicles" value={counts.total} change="Fleet register" tone="green" />
          <Metric icon={<ArrowUpRight size={17} />} label="On route" value={counts.active} change="Active dispatches" tone="blue" />
          <Metric icon={<Activity size={17} />} label="Available" value={counts.available} change="Ready to assign" tone="orange" />
          <Metric icon={<Wrench size={17} />} label="In service" value={counts.service} change="Needs attention" tone="red" />
        </section>

        <section className="operations-strip"><div className="strip-left"><div className="strip-icon"><Clock3 size={18} /></div><div><b>Fleet utilization</b><span>Share of vehicles currently on route</span></div></div><div className="utilization"><div className="util-copy"><strong>{counts.total ? Math.round((counts.active / counts.total) * 100) : 0}%</strong><span>on route</span></div><div className="meter"><span style={{ width: `${counts.total ? (counts.active / counts.total) * 100 : 0}%` }} /></div></div><a href="#fleet" className="strip-link">View vehicles <ArrowUpRight size={15} /></a></section>

        <section className="fleet-section" id="fleet">
          <div className="section-heading"><div><div className="section-kicker">FLEET MANAGEMENT</div><h2>Vehicle status</h2></div><div className="section-actions"><button className="export-button" onClick={() => void loadVehicles(true)} disabled={loading} title="Refresh fleet"><RefreshCw size={15} /> Refresh</button><button className="export-button" onClick={exportVehicles} title="Export current vehicle view as CSV"><ArrowDown size={15} /> Export CSV</button></div></div>
          <div className="table-toolbar"><div className="filter-tabs" role="tablist" aria-label="Filter vehicles">{['All vehicles', 'On route', 'Available', 'Maintenance', 'Standby'].map((option) => <button key={option} role="tab" aria-selected={filter === option} className={filter === option ? 'filter-tab selected' : 'filter-tab'} onClick={() => { setFilter(option); setActiveNav(option === 'On route' ? 'Dispatch' : option === 'Maintenance' ? 'Maintenance' : 'Fleet') }}>{option}{option === 'All vehicles' && <span>{counts.total}</span>}</button>)}</div><label className="search-box"><Search size={16} /><input ref={searchInputRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search fleet..." aria-label="Search vehicles" /><kbd>Ctrl / ⌘ K</kbd></label></div>
          <div className="table-wrap"><table><thead><tr><th>VEHICLE</th><th>STATUS</th><th>LOCATION</th><th>ASSIGNED DRIVER</th><th>UPDATED</th><th>ACTIONS</th></tr></thead><tbody>
            {loading ? <tr><td className="empty-state" colSpan={6}>Connecting to fleet services…</td></tr> : visible.length === 0 ? <tr><td className="empty-state" colSpan={6}>No vehicles match this view.</td></tr> : visible.map((vehicle) => <tr key={vehicle.id}><td><div className="vehicle-cell"><div className={`vehicle-icon ${vehicle.vehicle_type.toLowerCase().includes('electric') ? 'electric' : ''}`}><Truck size={17} /></div><span><b>{vehicle.unit_number}</b><small>{vehicle.vehicle_type}</small></span></div></td><td><StatusSelect vehicle={vehicle} onChange={changeStatus} /></td><td><span className="location-cell"><MapPin size={14} />{vehicle.location}</span></td><td><span className="driver-cell"><span className="driver-avatar">{vehicle.driver.split(' ').map((part) => part[0]).join('')}</span>{vehicle.driver}</span></td><td><span className="updated-cell">{timeAgo(vehicle.updated_at)}</span></td><td><div className="row-actions"><button type="button" className="row-action" aria-label={`Edit ${vehicle.unit_number}`} title={`Edit ${vehicle.unit_number}`} onClick={() => startEditVehicle(vehicle)}><Pencil size={15} /></button><button type="button" className="row-action delete-action" aria-label={`Delete ${vehicle.unit_number}`} title={`Delete ${vehicle.unit_number}`} onClick={() => { setModalNotice(''); setDeleteTarget(vehicle) }}><Trash2 size={15} /></button></div></td></tr>)}
          </tbody></table></div>
          <div className="table-footer"><span>Showing <b>{visible.length}</b> of <b>{vehicles.length}</b> vehicles</span><span className="footer-sync"><span className={`live-dot ${connection}`} />{loading ? 'Refreshing…' : lastSyncedAt ? `Updated ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(lastSyncedAt)}` : 'Not synced'}</span></div>
        </section>

        <section className="bottom-grid" id="maintenance">
          <div className="activity-panel">
            <div className="bottom-heading"><div><div className="section-kicker">SERVICE STATUS</div><h2>Maintenance queue</h2></div><span className="queue-count">{maintenanceVehicles.length} vehicles</span></div>
            {maintenanceVehicles.length === 0 ? <p className="empty-queue">No vehicles currently need maintenance.</p> : maintenanceVehicles.map((vehicle) => <div className="activity-item" key={vehicle.id}><div className="activity-icon amber"><Wrench size={15} /></div><div className="activity-copy"><b>{vehicle.unit_number} · {vehicle.vehicle_type}</b><span>{vehicle.location} · {vehicle.driver}</span></div><span className="queue-status">Maintenance</span></div>)}
          </div>
          <div className="service-panel"><div className="service-visual"><div className="service-ring"><span><b>{counts.total ? Math.round(((counts.total - counts.service) / counts.total) * 100) : 0}%</b><small>fleet ready</small></span></div></div><div className="service-copy"><div className="section-kicker">FLEET HEALTH</div><h3>{counts.service === 0 ? 'All fleet ready.' : 'Maintenance tracked.'}</h3><p>{counts.service ? `${counts.service} vehicle${counts.service === 1 ? '' : 's'} currently flagged for maintenance.` : 'No vehicles are currently flagged for maintenance.'}</p><a href="#fleet">Review vehicles <ArrowUpRight size={14} /></a></div></div>
        </section>
        <footer className="page-footer"><span>FleetTrack Operations</span><span>Last checked {new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date())}</span></footer>
      </main>

      {showForm && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingVehicle) closeVehicleForm() }}><form className="vehicle-modal" onSubmit={saveVehicle}><div className="modal-heading"><div><div className="section-kicker">FLEET REGISTER</div><h2>{editingId ? 'Edit vehicle' : 'Add vehicle'}</h2></div><button type="button" className="icon-button modal-close" onClick={closeVehicleForm} aria-label="Close"><X size={18} /></button></div>{modalNotice && <div className="notice modal-notice" role="alert">{modalNotice}</div>}<label>Unit number<input required minLength={2} maxLength={16} placeholder="FT-500" value={form.unit_number} onChange={(event) => setForm({ ...form, unit_number: event.target.value.toUpperCase() })} /></label><label>Vehicle type<select value={form.vehicle_type} onChange={(event) => setForm({ ...form, vehicle_type: event.target.value })}><option>Electric van</option><option>Cargo van</option><option>Box truck</option><option>Refrigerated truck</option></select></label><div className="form-row"><label>Location<input required placeholder="North depot" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></label><label>Driver<input required placeholder="Full name" value={form.driver} onChange={(event) => setForm({ ...form, driver: event.target.value })} /></label></div><label>Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Status })}>{statusOptions.map((option) => <option key={option}>{option}</option>)}</select></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={closeVehicleForm} disabled={savingVehicle}>Cancel</button><button className="primary-button" type="submit" disabled={savingVehicle}>{savingVehicle ? 'Saving…' : editingId ? 'Save changes' : <><Plus size={16} /> Add to fleet</>}</button></div></form></div>}
      {deleteTarget && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletingVehicle) { setDeleteTarget(null); setModalNotice('') } }}><section className="vehicle-modal delete-confirm" role="alertdialog" aria-labelledby="delete-title" aria-describedby="delete-description"><div className="modal-heading"><div><div className="section-kicker">REMOVE FROM FLEET</div><h2 id="delete-title">Delete {deleteTarget.unit_number}?</h2></div><button type="button" className="icon-button modal-close" onClick={() => { setDeleteTarget(null); setModalNotice('') }} aria-label="Close"><X size={18} /></button></div><p id="delete-description">This permanently removes the vehicle record. This action cannot be undone.</p>{modalNotice && <div className="notice modal-notice" role="alert">{modalNotice}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={() => { setDeleteTarget(null); setModalNotice('') }} disabled={deletingVehicle}>Keep vehicle</button><button type="button" className="danger-button" onClick={() => void deleteVehicle()} disabled={deletingVehicle}>{deletingVehicle ? 'Deleting…' : 'Delete vehicle'}</button></div></section></div>}
    </div>
  )
}

function Metric({ icon, label, value, change, tone }: { icon: React.ReactNode; label: string; value: number; change: string; tone: string }) {
  return <article className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><div className="metric-label">{label}</div><div className="metric-bottom"><strong>{value.toString().padStart(2, '0')}</strong><span>{change}</span></div></article>
}

function StatusSelect({ vehicle, onChange }: { vehicle: Vehicle; onChange: (vehicle: Vehicle, status: Status) => void }) {
  const tone = vehicle.status.toLowerCase().replace(' ', '-')
  return <label className={`status-pill ${tone}`}><span className="status-dot" /><select aria-label={`Status for ${vehicle.unit_number}`} value={vehicle.status} onChange={(event) => onChange(vehicle, event.target.value as Status)}>{statusOptions.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={12} /></label>
}

export default App