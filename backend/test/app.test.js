import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from '../src/app.js'

const vehicles = [
  { id: 1, unit_number: 'FT-118', vehicle_type: 'Box truck', location: 'Riverside hub', status: 'Available', driver: 'Jonah Reed', updated_at: new Date().toISOString() },
]
const calls = []
const users = new Map()
let nextUserId = 1
let nextVehicleId = 2
const pool = {
  async query(sql, values = []) {
    calls.push({ sql, values })
    if (sql === 'SELECT 1') return { rows: [{ '?column?': 1 }], rowCount: 1 }
    if (sql.includes('INSERT INTO users')) {
      if (users.has(values[1])) {
        const error = new Error('duplicate key')
        error.code = '23505'
        throw error
      }
      const user = { id: nextUserId++, name: values[0], email: values[1], password_hash: values[2] }
      users.set(user.email, user)
      return { rows: [{ id: user.id, name: user.name, email: user.email }], rowCount: 1 }
    }
    if (sql.includes('SELECT id, email, name, password_hash FROM users')) {
      const user = users.get(values[0])
      return { rows: user ? [user] : [], rowCount: user ? 1 : 0 }
    }
    if (sql.includes('INSERT INTO vehicles')) {
      if (vehicles.some((vehicle) => vehicle.unit_number === values[0])) {
        const error = new Error('duplicate key')
        error.code = '23505'
        throw error
      }
      const vehicle = { id: nextVehicleId++, unit_number: values[0], vehicle_type: values[1], location: values[2], status: values[3], driver: values[4], updated_at: new Date().toISOString() }
      vehicles.push(vehicle)
      return { rows: [vehicle], rowCount: 1 }
    }
    if (sql.includes('UPDATE vehicles SET unit_number')) {
      const [unitNumber, vehicleType, location, status, driver, vehicleId] = values
      const vehicle = vehicles.find((entry) => entry.id === vehicleId)
      if (!vehicle) return { rows: [], rowCount: 0 }
      if (vehicles.some((entry) => entry.id !== vehicleId && entry.unit_number === unitNumber)) {
        const error = new Error('duplicate key')
        error.code = '23505'
        throw error
      }
      Object.assign(vehicle, { unit_number: unitNumber, vehicle_type: vehicleType, location, status, driver, updated_at: new Date().toISOString() })
      return { rows: [vehicle], rowCount: 1 }
    }
    if (sql.includes('DELETE FROM vehicles')) {
      const index = vehicles.findIndex((vehicle) => vehicle.id === values[0])
      if (index < 0) return { rows: [], rowCount: 0 }
      const [deleted] = vehicles.splice(index, 1)
      return { rows: [{ id: deleted.id }], rowCount: 1 }
    }
    if (sql.includes('UPDATE vehicles SET status')) {
      const vehicle = vehicles.find((entry) => entry.id === values[1])
      if (!vehicle) return { rows: [], rowCount: 0 }
      vehicle.status = values[0]
      return { rows: [vehicle], rowCount: 1 }
    }
    if (sql.includes('ILIKE')) {
      const status = sql.includes('status = $1') ? values[0] : ''
      const searchTerm = String(values.at(-1)).replace(/^%|%$/g, '').toLowerCase()
      const rows = vehicles.filter((vehicle) => {
        const matchesStatus = !status || vehicle.status === status
        const matchesSearch = [vehicle.unit_number, vehicle.vehicle_type, vehicle.location, vehicle.driver]
          .some((value) => value.toLowerCase().includes(searchTerm))
        return matchesStatus && matchesSearch
      })
      return { rows, rowCount: rows.length }
    }
    if (sql.includes('FROM vehicles WHERE id')) {
      const vehicle = vehicles.find((entry) => entry.id === values[0])
      return { rows: vehicle ? [vehicle] : [], rowCount: vehicle ? 1 : 0 }
    }
    if (sql.includes('FROM vehicles WHERE status')) return { rows: vehicles.filter((vehicle) => vehicle.status === values[0]), rowCount: 1 }
    if (sql.includes('FROM vehicles')) return { rows: vehicles, rowCount: vehicles.length }
    throw new Error(`Unexpected SQL in test: ${sql}`)
  },
}

let server
let baseUrl

before(async () => {
  server = createApp(pool, { sessionSecret: 'fleettrack-test-session-secret-with-sufficient-length' }).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
})

test('health endpoint checks the database', async () => {
  const response = await fetch(`${baseUrl}/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok', database: 'connected' })
})

function cookieFrom(response) {
  return response.headers.get('set-cookie')?.split(';', 1)[0]
}

async function register(email = 'operator@example.test') {
  return fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Fleet Operator', email, password: 'secure-test-pass-2026' }),
  })
}

async function registerAndLogin(email) {
  await register(email)
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'secure-test-pass-2026' }),
  })
  return cookieFrom(response)
}

test('requires authentication before returning fleet data', async () => {
  const response = await fetch(`${baseUrl}/api/vehicles`)
  assert.equal(response.status, 401)
  assert.equal((await response.json()).detail, 'Please sign in to continue')
})

test('registers accounts, normalizes email, and rejects duplicate addresses', async () => {
  const response = await register('Operator@Example.Test ')
  assert.equal(response.status, 201)
  assert.equal(cookieFrom(response), undefined)
  const user = await response.json()
  assert.deepEqual(user, { id: 1, name: 'Fleet Operator', email: 'operator@example.test' })
  assert.equal((await fetch(`${baseUrl}/api/vehicles`)).status, 401)

  const duplicate = await register()
  assert.equal(duplicate.status, 409)

  const invalid = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'X', email: 'not-an-email', password: 'short' }),
  })
  assert.equal(invalid.status, 422)
})

test('logs in, exposes the current account, and destroys the session on logout', async () => {
  const wrongPassword = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'operator@example.test', password: 'incorrect-password' }),
  })
  assert.equal(wrongPassword.status, 401)

  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'OPERATOR@example.test', password: 'secure-test-pass-2026' }),
  })
  assert.equal(response.status, 200)
  const cookie = cookieFrom(response)
  assert.ok(cookie)

  const currentUser = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } })
  assert.equal((await currentUser.json()).email, 'operator@example.test')

  const logout = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { cookie } })
  assert.equal(logout.status, 200)
  assert.equal((await logout.json()).ok, true)
  assert.equal((await fetch(`${baseUrl}/api/vehicles`, { headers: { cookie } })).status, 401)
})

test('lists vehicles and supports status filtering for an authenticated account', async () => {
  const cookie = await registerAndLogin('reader@example.test')
  assert.equal((await (await fetch(`${baseUrl}/api/vehicles`, { headers: { cookie } })).json()).length, 1)
  assert.equal((await fetch(`${baseUrl}/api/vehicles?status=Available`, { headers: { cookie } })).status, 200)
  assert.equal(calls.at(-1).values[0], 'Available')
})

test('exports authenticated filtered vehicle results as a CSV attachment', async () => {
  const cookie = await registerAndLogin('exporter@example.test')
  const response = await fetch(`${baseUrl}/api/vehicles/export?status=Available&search=Box`, { headers: { cookie } })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/csv/)
  assert.match(response.headers.get('content-disposition'), /attachment; filename="fleettrack-vehicles-/)
  const csv = await response.text()
  assert.match(csv, /Unit number,|"Unit number"/)
  assert.match(csv, /FT-118/)
  assert.doesNotMatch(csv, /FT-204/)
  assert.equal((await fetch(`${baseUrl}/api/vehicles/export`)).status, 401)
})

test('creates, reads, edits, and deletes a vehicle', async () => {
  const cookie = await registerAndLogin('creator@example.test')
  const payload = { unit_number: 'FT-900', vehicle_type: 'Electric van', location: 'West depot', status: 'Available', driver: 'Taylor Morgan' }
  const created = await fetch(`${baseUrl}/api/vehicles`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(payload) })
  assert.equal(created.status, 201)
  const createdVehicle = await created.json()
  assert.equal(createdVehicle.unit_number, 'FT-900')

  const readOne = await fetch(`${baseUrl}/api/vehicles/${createdVehicle.id}`, { headers: { cookie } })
  assert.equal(readOne.status, 200)
  assert.equal((await readOne.json()).driver, 'Taylor Morgan')

  const updated = await fetch(`${baseUrl}/api/vehicles/${createdVehicle.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ ...payload, unit_number: 'FT-901', vehicle_type: 'Box truck', location: 'East depot', status: 'On route', driver: 'Casey Lin' }),
  })
  assert.equal(updated.status, 200)
  assert.deepEqual(
    (({ unit_number, vehicle_type, location, status, driver }) => ({ unit_number, vehicle_type, location, status, driver }))(await updated.json()),
    { unit_number: 'FT-901', vehicle_type: 'Box truck', location: 'East depot', status: 'On route', driver: 'Casey Lin' },
  )

  const duplicate = await fetch(`${baseUrl}/api/vehicles`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ ...payload, unit_number: 'FT-118' }) })
  assert.equal(duplicate.status, 409)

  const duplicateUpdate = await fetch(`${baseUrl}/api/vehicles/${createdVehicle.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ ...payload, unit_number: 'FT-118' }),
  })
  assert.equal(duplicateUpdate.status, 409)

  const invalid = await fetch(`${baseUrl}/api/vehicles`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ ...payload, status: 'Unknown' }) })
  assert.equal(invalid.status, 422)

  const deleted = await fetch(`${baseUrl}/api/vehicles/${createdVehicle.id}`, { method: 'DELETE', headers: { cookie } })
  assert.equal(deleted.status, 204)
  assert.equal((await fetch(`${baseUrl}/api/vehicles/${createdVehicle.id}`, { headers: { cookie } })).status, 404)
  assert.equal((await fetch(`${baseUrl}/api/vehicles/${createdVehicle.id}`, { method: 'DELETE', headers: { cookie } })).status, 404)
})

test('updates status and reports missing vehicles', async () => {
  const cookie = await registerAndLogin('manager@example.test')
  const updated = await fetch(`${baseUrl}/api/vehicles/1/status`, { method: 'PATCH', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ status: 'On route' }) })
  assert.equal(updated.status, 200)
  assert.equal((await updated.json()).status, 'On route')

  const missing = await fetch(`${baseUrl}/api/vehicles/999/status`, { method: 'PATCH', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ status: 'Available' }) })
  assert.equal(missing.status, 404)
})