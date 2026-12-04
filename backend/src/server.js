import { setTimeout as delay } from 'node:timers/promises'
import pg from 'pg'
import session from 'express-session'
import connectPgSimple from 'connect-pg-simple'
import { createApp } from './app.js'

const { Pool } = pg
const PgSessionStore = connectPgSimple(session)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://fleettrack:local-demo-only@localhost:5432/fleettrack',
  max: Number(process.env.DB_POOL_SIZE ?? 10),
  connectionTimeoutMillis: 5000,
})

const sampleVehicles = [
  ['FT-204', 'Electric van', 'North depot', 'On route', 'Maya Chen'],
  ['FT-118', 'Box truck', 'Riverside hub', 'Available', 'Jonah Reed'],
  ['FT-327', 'Electric van', 'Central depot', 'Maintenance', 'Avery Patel'],
  ['FT-091', 'Refrigerated truck', 'Market district', 'On route', 'Sam Okafor'],
  ['FT-156', 'Cargo van', 'North depot', 'Standby', 'Lena Ortiz'],
  ['FT-412', 'Box truck', 'East cross-dock', 'Available', 'Noah Kim'],
]
const sessionSecret = process.env.SESSION_SECRET

if (!sessionSecret || Buffer.byteLength(sessionSecret, 'utf8') < 32) {
  console.error('SESSION_SECRET must be set to at least 32 bytes')
  process.exit(1)
}

const sessionStore = new PgSessionStore({
  pool,
  tableName: 'fleettrack_sessions',
  createTableIfMissing: true,
})

async function initializeDatabase() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id BIGSERIAL PRIMARY KEY,
          name VARCHAR(80) NOT NULL,
          email VARCHAR(254) NOT NULL UNIQUE,
          password_hash VARCHAR(100) NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `)
      await pool.query(`
        CREATE TABLE IF NOT EXISTS vehicles (
          id BIGSERIAL PRIMARY KEY,
          unit_number VARCHAR(16) NOT NULL UNIQUE,
          vehicle_type VARCHAR(40) NOT NULL,
          location VARCHAR(80) NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'Available',
          driver VARCHAR(80) NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT vehicles_status_check CHECK (status IN ('Available', 'On route', 'Maintenance', 'Standby'))
        )
      `)
      const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM vehicles')
      if (rows[0].count === 0) {
        await pool.query(
          `INSERT INTO vehicles (unit_number, vehicle_type, location, status, driver)
           SELECT * FROM UNNEST($1::varchar[], $2::varchar[], $3::varchar[], $4::varchar[], $5::varchar[])
           ON CONFLICT (unit_number) DO NOTHING`,
          sampleVehicles[0].map((_, column) => sampleVehicles.map((vehicle) => vehicle[column])),
        )
      }
      return
    } catch (error) {
      if (attempt === 30) throw error
      console.warn(`Database is not ready (attempt ${attempt}/30); retrying in 2 seconds`)
      await delay(2000)
    }
  }
}

const app = createApp(pool, { sessionStore, sessionSecret })
const port = Number(process.env.PORT ?? 8000)

try {
  await initializeDatabase()
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`FleetTrack API listening on port ${port}`)
  })

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      server.close(async () => {
        await pool.end()
        process.exit(0)
      })
    })
  }
} catch (error) {
  console.error('Could not initialize FleetTrack API:', error.message)
  await pool.end()
  process.exit(1)
}