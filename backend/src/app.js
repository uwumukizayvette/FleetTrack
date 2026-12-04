import express from 'express'
import bcrypt from 'bcryptjs'
import session from 'express-session'

export const validStatuses = new Set(['Available', 'On route', 'Maintenance', 'Standby'])
const passwordRounds = 12
const dummyPasswordHash = bcrypt.hashSync('fleettrack-invalid-account-password', passwordRounds)
const sessionCookieSecure = process.env.SESSION_COOKIE_SECURE === 'true'
const vehicleFields = 'id, unit_number, vehicle_type, location, status, driver, updated_at'

function vehicleValidationError(payload) {
  const { unit_number, vehicle_type, location, status = 'Available', driver } = payload
  const fields = [unit_number, vehicle_type, location, driver]
  if (fields.some((value) => typeof value !== 'string' || value.trim().length < 2)) {
    return 'Vehicle fields must contain at least two characters'
  }
  if (unit_number.length > 16 || vehicle_type.length > 40 || location.length > 80 || driver.length > 80) {
    return 'One or more vehicle fields exceed their maximum length'
  }
  if (!validStatuses.has(status)) return 'Unsupported vehicle status'
  return null
}

function parseVehicleId(value) {
  const vehicleId = Number(value)
  return Number.isInteger(vehicleId) && vehicleId > 0 ? vehicleId : null
}

function saveSessionUser(request, user) {
  return new Promise((resolve, reject) => {
    request.session.regenerate((error) => {
      if (error) return reject(error)
      request.session.user = user
      request.session.save((saveError) => saveError ? reject(saveError) : resolve())
    })
  })
}

export function createApp(pool, { sessionStore = new session.MemoryStore(), sessionSecret = process.env.SESSION_SECRET } = {}) {
  if (!sessionSecret || Buffer.byteLength(sessionSecret, 'utf8') < 32) {
    throw new Error('SESSION_SECRET must be set to at least 32 bytes')
  }
  const app = express()
  app.use(express.json({ limit: '32kb' }))
  app.use(session({
    name: 'fleettrack.sid',
    secret: sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: sessionCookieSecure,
      maxAge: 24 * 60 * 60 * 1000,
    },
  }))

  app.get('/health', async (_request, response) => {
    await pool.query('SELECT 1')
    response.json({ status: 'ok', database: 'connected' })
  })

  app.get('/api/auth/me', (request, response) => {
    response.json(request.session.user ?? null)
  })

  app.post('/api/auth/register', async (request, response) => {
    const { name, email, password } = request.body ?? {}
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      return response.status(422).json({ detail: 'Name must be between 2 and 80 characters' })
    }
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return response.status(422).json({ detail: 'Enter a valid email address' })
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return response.status(422).json({ detail: 'Password must be at least 8 characters and no more than 72 UTF-8 bytes' })
    }

    try {
      const passwordHash = await bcrypt.hash(password, passwordRounds)
      const result = await pool.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, email, name',
        [name.trim(), normalizedEmail, passwordHash],
      )
      const user = result.rows[0]
      return response.status(201).json(user)
    } catch (error) {
      if (error.code === '23505') {
        return response.status(409).json({ detail: 'An account with that email already exists' })
      }
      throw error
    }
  })

  app.post('/api/auth/login', async (request, response) => {
    const { email, password } = request.body ?? {}
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (!normalizedEmail || typeof password !== 'string') {
      return response.status(422).json({ detail: 'Email and password are required' })
    }

    const result = await pool.query(
      'SELECT id, email, name, password_hash FROM users WHERE email = $1',
      [normalizedEmail],
    )
    const account = result.rows[0]
    const passwordMatches = await bcrypt.compare(password, account?.password_hash ?? dummyPasswordHash)
    if (!account || !passwordMatches) {
      return response.status(401).json({ detail: 'Email or password is incorrect' })
    }

    const user = { id: account.id, email: account.email, name: account.name }
    await saveSessionUser(request, user)
    return response.json(user)
  })

  app.post('/api/auth/logout', (request, response, next) => {
    request.session.destroy((error) => {
      if (error) return next(error)
      response.clearCookie('fleettrack.sid', {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: sessionCookieSecure,
      })
      return response.json({ ok: true })
    })
  })

  app.use('/api', (request, response, next) => {
    if (!request.session.user) {
      return response.status(401).json({ detail: 'Please sign in to continue' })
    }
    return next()
  })

  app.get('/api/vehicles', async (request, response) => {
    const { status } = request.query
    const result = status
      ? await pool.query(
          'SELECT id, unit_number, vehicle_type, location, status, driver, updated_at FROM vehicles WHERE status = $1 ORDER BY unit_number',
          [status],
        )
      : await pool.query(
          'SELECT id, unit_number, vehicle_type, location, status, driver, updated_at FROM vehicles ORDER BY unit_number',
        )
    response.json(result.rows)
  })

  app.get('/api/vehicles/export', async (request, response) => {
    const status = typeof request.query.status === 'string' ? request.query.status : ''
    const searchTerm = typeof request.query.search === 'string' ? request.query.search.trim() : ''
    if (status && !validStatuses.has(status)) {
      return response.status(422).json({ detail: 'Unsupported vehicle status' })
    }
    if (searchTerm.length > 100) {
      return response.status(422).json({ detail: 'Search text must be 100 characters or fewer' })
    }

    const conditions = []
    const values = []
    if (status) {
      values.push(status)
      conditions.push(`status = $${values.length}`)
    }
    if (searchTerm) {
      values.push(`%${searchTerm}%`)
      const parameter = `$${values.length}`
      conditions.push(`(unit_number ILIKE ${parameter} OR vehicle_type ILIKE ${parameter} OR location ILIKE ${parameter} OR driver ILIKE ${parameter})`)
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const result = await pool.query(`SELECT ${vehicleFields} FROM vehicles ${where} ORDER BY unit_number`, values)
    const csvValue = (value) => {
      const text = String(value ?? '')
      const safe = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text
      return `"${safe.replaceAll('"', '""')}"`
    }
    const headers = ['Unit number', 'Vehicle type', 'Status', 'Location', 'Driver', 'Updated at']
    const rows = result.rows.map((vehicle) => [
      vehicle.unit_number,
      vehicle.vehicle_type,
      vehicle.status,
      vehicle.location,
      vehicle.driver,
      vehicle.updated_at,
    ])
    const content = [headers, ...rows].map((row) => row.map(csvValue).join(',')).join('\r\n')
    const date = new Date().toISOString().slice(0, 10)
    return response
      .status(200)
      .type('text/csv')
      .set('Content-Disposition', `attachment; filename="fleettrack-vehicles-${date}.csv"`)
      .send(`\ufeff${content}`)
  })

  app.get('/api/vehicles/:vehicleId', async (request, response) => {
    const vehicleId = parseVehicleId(request.params.vehicleId)
    if (!vehicleId) return response.status(422).json({ detail: 'Vehicle ID must be a positive integer' })
    const result = await pool.query(`SELECT ${vehicleFields} FROM vehicles WHERE id = $1`, [vehicleId])
    if (result.rowCount === 0) return response.status(404).json({ detail: 'Vehicle not found' })
    return response.json(result.rows[0])
  })

  app.post('/api/vehicles', async (request, response) => {
    const { unit_number, vehicle_type, location, status = 'Available', driver } = request.body ?? {}
    const validationError = vehicleValidationError(request.body ?? {})
    if (validationError) return response.status(422).json({ detail: validationError })

    try {
      const result = await pool.query(
        `INSERT INTO vehicles (unit_number, vehicle_type, location, status, driver, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         RETURNING ${vehicleFields}`,
        [unit_number.trim(), vehicle_type.trim(), location.trim(), status, driver.trim()],
      )
      return response.status(201).json(result.rows[0])
    } catch (error) {
      if (error.code === '23505') {
        return response.status(409).json({ detail: 'Unit number already exists' })
      }
      throw error
    }
  })

  app.put('/api/vehicles/:vehicleId', async (request, response) => {
    const vehicleId = parseVehicleId(request.params.vehicleId)
    if (!vehicleId) return response.status(422).json({ detail: 'Vehicle ID must be a positive integer' })
    const validationError = vehicleValidationError(request.body ?? {})
    if (validationError) return response.status(422).json({ detail: validationError })

    const { unit_number, vehicle_type, location, status = 'Available', driver } = request.body
    try {
      const result = await pool.query(
        `UPDATE vehicles SET unit_number = $1, vehicle_type = $2, location = $3,
           status = $4, driver = $5, updated_at = NOW()
         WHERE id = $6 RETURNING ${vehicleFields}`,
        [unit_number.trim(), vehicle_type.trim(), location.trim(), status, driver.trim(), vehicleId],
      )
      if (result.rowCount === 0) return response.status(404).json({ detail: 'Vehicle not found' })
      return response.json(result.rows[0])
    } catch (error) {
      if (error.code === '23505') {
        return response.status(409).json({ detail: 'Unit number already exists' })
      }
      throw error
    }
  })

  app.delete('/api/vehicles/:vehicleId', async (request, response) => {
    const vehicleId = parseVehicleId(request.params.vehicleId)
    if (!vehicleId) return response.status(422).json({ detail: 'Vehicle ID must be a positive integer' })
    const result = await pool.query('DELETE FROM vehicles WHERE id = $1 RETURNING id', [vehicleId])
    if (result.rowCount === 0) return response.status(404).json({ detail: 'Vehicle not found' })
    return response.status(204).end()
  })

  app.patch('/api/vehicles/:vehicleId/status', async (request, response) => {
    const vehicleId = parseVehicleId(request.params.vehicleId)
    const { status } = request.body ?? {}
    if (!vehicleId) return response.status(422).json({ detail: 'Vehicle ID must be a positive integer' })
    if (!validStatuses.has(status)) {
      return response.status(422).json({ detail: 'Unsupported vehicle status' })
    }

    const result = await pool.query(
      `UPDATE vehicles SET status = $1, updated_at = NOW() WHERE id = $2
      RETURNING ${vehicleFields}`,
      [status, vehicleId],
    )
    if (result.rowCount === 0) {
      return response.status(404).json({ detail: 'Vehicle not found' })
    }
    return response.json(result.rows[0])
  })

  app.use((error, _request, response, _next) => {
    if (error instanceof SyntaxError && 'body' in error) {
      return response.status(400).json({ detail: 'Request body must be valid JSON' })
    }
    console.error('Unhandled API error:', error.message)
    return response.status(500).json({ detail: 'Internal server error' })
  })

  return app
}