import pg from 'pg';
import { env } from './env.js';
import { DEFAULT_CAMPUS_LOCATIONS } from './campusLocations.js';

const { Pool } = pg;

let pool = null;
let postgresReady = false;
let postgresError = null;

export async function initPostgresDb(demoSeedProvider = null) {
  if (!env.databaseUrl) return false;
  if (postgresReady && pool) return true;

  try {
    pool = new Pool({
      connectionString: env.databaseUrl,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    });

    await pool.query('SELECT 1');
    await createSchema(pool);
    await seedInitialData(pool, demoSeedProvider);

    postgresReady = true;
    postgresError = null;
    return true;
  } catch (err) {
    postgresReady = false;
    postgresError = err.message;
    console.warn('[PostgreSQL/Supabase] Connection failed:', err.message);
    if (pool) {
      await pool.end().catch(() => {});
      pool = null;
    }
    return false;
  }
}

async function createSchema(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT DEFAULT '',
      display_name TEXT NOT NULL,
      department TEXT DEFAULT '',
      student_year TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'student',
      notify_in_app BOOLEAN NOT NULL DEFAULT TRUE,
      notify_email BOOLEAN NOT NULL DEFAULT FALSE,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS campus_locations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      zone TEXT NOT NULL DEFAULT 'Campus',
      aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
      nearby JSONB NOT NULL DEFAULT '[]'::jsonb
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
      owner_id TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
      owner_name TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      incident_date TEXT NOT NULL,
      location_id TEXT DEFAULT '',
      location_text TEXT NOT NULL,
      location_detail TEXT DEFAULT '',
      color TEXT DEFAULT '',
      brand TEXT DEFAULT '',
      distinctive_features TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'reported',
      ai_suggested_attributes JSONB DEFAULT NULL,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS report_private (
      report_id TEXT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL,
      verification_prompt TEXT DEFAULT '',
      private_identifier TEXT DEFAULT '',
      handoff_preference TEXT DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS images (
      id TEXT PRIMARY KEY,
      uploaded_by TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      url TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS match_suggestions (
      id TEXT PRIMARY KEY,
      lost_report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      found_report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      participant_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      score INTEGER NOT NULL,
      confidence_label TEXT NOT NULL,
      explanation TEXT NOT NULL,
      factors JSONB NOT NULL DEFAULT '[]'::jsonb,
      date_within_window BOOLEAN DEFAULT TRUE,
      disclaimer TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'suggested',
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS claims (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      report_owner_id TEXT NOT NULL,
      matched_lost_report_id TEXT DEFAULT NULL,
      claimant_id TEXT NOT NULL,
      claimant_name TEXT NOT NULL,
      ownership_proof TEXT NOT NULL,
      distinctive_detail TEXT DEFAULT '',
      preferred_contact TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'claim_submitted',
      reviewer_note TEXT DEFAULT '',
      reviewed_by TEXT DEFAULT NULL,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS recoveries (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      claim_id TEXT DEFAULT NULL,
      participant_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      current_state TEXT NOT NULL,
      handoff_location TEXT DEFAULT '',
      history JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      related_report_id TEXT DEFAULT NULL,
      read BOOLEAN NOT NULL DEFAULT FALSE,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function seedInitialData(client, demoSeedProvider) {
  const { rows: locCount } = await client.query('SELECT COUNT(*)::int AS cnt FROM campus_locations');
  if (locCount[0].cnt === 0) {
    for (const loc of DEFAULT_CAMPUS_LOCATIONS) {
      await client.query(
        `INSERT INTO campus_locations (id, name, zone, aliases, nearby)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [loc.id, loc.name, loc.zone, JSON.stringify(loc.aliases || []), JSON.stringify(loc.nearby || [])]
      );
    }
  }

  if (!env.demoModeFlag || typeof demoSeedProvider !== 'function') return;

  const { rows: userCount } = await client.query('SELECT COUNT(*)::int AS cnt FROM users');
  if (userCount[0].cnt > 0) return;

  const seed = demoSeedProvider();

  for (const u of seed.users) {
    await client.query(
      `INSERT INTO users (uid, email, password_hash, display_name, department, student_year, role, notify_in_app, notify_email, is_demo, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)
       ON CONFLICT (uid) DO NOTHING`,
      [
        u.uid,
        u.email.toLowerCase(),
        u.passwordHash || '',
        u.displayName,
        u.department || '',
        u.studentYear || '',
        u.role,
        u.notifyInApp !== false,
        Boolean(u.notifyEmail),
        true,
        u.createdAt
      ]
    );
  }

  for (const r of seed.reports) {
    await client.query(
      `INSERT INTO reports (id, type, owner_id, owner_name, title, category, description, incident_date, location_id, location_text, location_detail, color, brand, distinctive_features, image_url, status, ai_suggested_attributes, is_demo, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19,$20)
       ON CONFLICT (id) DO NOTHING`,
      [
        r.id,
        r.type,
        r.ownerId,
        r.ownerName,
        r.title,
        r.category,
        r.description,
        r.incidentDate,
        r.locationId || '',
        r.locationText,
        r.locationDetail || '',
        r.color || '',
        r.brand || '',
        r.distinctiveFeatures || '',
        r.imageUrl || '',
        r.status,
        r.aiSuggestedAttributes ? JSON.stringify(r.aiSuggestedAttributes) : null,
        true,
        r.createdAt,
        r.updatedAt
      ]
    );
  }

  for (const priv of Object.values(seed.reportPrivate)) {
    await client.query(
      `INSERT INTO report_private (report_id, owner_id, verification_prompt, private_identifier, handoff_preference)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (report_id) DO NOTHING`,
      [
        priv.reportId,
        priv.ownerId,
        priv.verificationPrompt || '',
        priv.privateIdentifier || '',
        priv.handoffPreference || ''
      ]
    );
  }

  for (const m of seed.matchSuggestions) {
    await client.query(
      `INSERT INTO match_suggestions (id, lost_report_id, found_report_id, participant_ids, score, confidence_label, explanation, factors, status, is_demo, created_at, updated_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8::jsonb,$9,$10,$11,$11)
       ON CONFLICT (id) DO NOTHING`,
      [
        m.id,
        m.lostReportId,
        m.foundReportId,
        JSON.stringify(m.participantIds || []),
        m.score,
        m.confidenceLabel,
        m.explanation,
        JSON.stringify(m.factors || []),
        m.status || 'suggested',
        true,
        m.createdAt
      ]
    );
  }

  for (const c of seed.claims) {
    await client.query(
      `INSERT INTO claims (id, report_id, report_owner_id, matched_lost_report_id, claimant_id, claimant_name, ownership_proof, distinctive_detail, preferred_contact, status, reviewer_note, reviewed_by, is_demo, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (id) DO NOTHING`,
      [
        c.id,
        c.reportId,
        c.reportOwnerId,
        c.matchedLostReportId || null,
        c.claimantId,
        c.claimantName,
        c.ownershipProof,
        c.distinctiveDetail || '',
        c.preferredContact,
        c.status,
        c.reviewerNote || '',
        c.reviewedBy || null,
        true,
        c.createdAt,
        c.updatedAt
      ]
    );
  }

  for (const rec of seed.recoveries) {
    await client.query(
      `INSERT INTO recoveries (id, report_id, claim_id, participant_ids, current_state, handoff_location, history, is_demo, created_at, updated_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10)
       ON CONFLICT (id) DO NOTHING`,
      [
        rec.id,
        rec.reportId,
        rec.claimId || null,
        JSON.stringify(rec.participantIds || []),
        rec.currentState,
        rec.handoffLocation || '',
        JSON.stringify(rec.history || []),
        true,
        rec.createdAt,
        rec.updatedAt
      ]
    );
  }

  for (const n of seed.notifications) {
    await client.query(
      `INSERT INTO notifications (id, user_id, type, title, message, related_report_id, read, is_demo, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO NOTHING`,
      [n.id, n.userId, n.type, n.title, n.message, n.relatedReportId || null, Boolean(n.read), true, n.createdAt]
    );
  }

  for (const ev of seed.auditEvents) {
    await client.query(
      `INSERT INTO audit_events (id, actor_id, actor_name, action, target_type, target_id, summary, timestamp)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO NOTHING`,
      [ev.id, ev.actorId, ev.actorName, ev.action, ev.targetType, ev.targetId, ev.summary, ev.timestamp]
    );
  }
}

export function getPgPool() {
  return pool;
}

export function isPostgresReady() {
  return postgresReady;
}

export function getPostgresError() {
  return postgresError;
}
