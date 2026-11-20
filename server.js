const express = require('express');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL === '1' ? path.join('/tmp', 'aquaponto') : path.join(ROOT, 'data'));
const DB_FILE = process.env.DATABASE_FILE || path.join(DATA_DIR, 'aquaponto.db');
const OVERPASS_URLS = String(process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter').split(',').map((url) => url.trim()).filter(Boolean);
const OVERPASS_MINUTES = Number(process.env.OVERPASS_MINUTES || 5);
const VIANA_BBOX = process.env.VIANA_BBOX || '-9.25,13.25,-8.85,13.55';
const SESSION_DAYS = 7;
const REPORT_WINDOW_MS = 10 * 60 * 1000;
const REPORT_LIMIT = 5;
const reportAttempts = new Map();
const publicRefreshes = new Map();
const loginAttempts = new Map();

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS points (
    id TEXT PRIMARY KEY,
    osm_type TEXT NOT NULL,
    osm_id TEXT NOT NULL,
    name TEXT NOT NULL,
    location_text TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    community TEXT NOT NULL,
    type TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'NAO_VERIFICADO',
    source_type TEXT NOT NULL DEFAULT 'public_source',
    source_name TEXT NOT NULL,
    source_url TEXT,
    source_id TEXT NOT NULL,
    source_date TEXT,
    verification_note TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS points_source_idx ON points(source_type, source_id);
  CREATE TABLE IF NOT EXISTS imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    status TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    error TEXT
  );
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    point_id TEXT NOT NULL REFERENCES points(id),
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    contact TEXT,
    status TEXT NOT NULL DEFAULT 'PENDENTE_DE_VERIFICACAO',
    assigned_to TEXT,
    resolution_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS report_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL REFERENCES reports(id),
    from_status TEXT,
    to_status TEXT NOT NULL,
    actor TEXT NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS interventions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL REFERENCES reports(id),
    technician TEXT NOT NULL,
    status TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    description TEXT NOT NULL,
    result TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    actor TEXT NOT NULL,
    metadata TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    name TEXT NOT NULL,
    csrf_token TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS atm_schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS atms (
    id TEXT PRIMARY KEY,
    canonical_id TEXT,
    source_type TEXT NOT NULL,
    source_name TEXT NOT NULL,
    source_id TEXT NOT NULL,
    source_url TEXT,
    attribution TEXT NOT NULL,
    bank_name TEXT,
    terminal_name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    neighborhood TEXT NOT NULL DEFAULT '',
    municipality TEXT NOT NULL DEFAULT '',
    province TEXT NOT NULL DEFAULT '',
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    operational_status TEXT NOT NULL DEFAULT 'unknown' CHECK (operational_status IN ('operational','not_operational','unknown')),
    cash_status TEXT NOT NULL DEFAULT 'unknown' CHECK (cash_status IN ('available','low','empty','unknown')),
    observed_at TEXT,
    imported_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(source_type, source_id)
  );
  CREATE INDEX IF NOT EXISTS atms_bank_idx ON atms(bank_name COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS atms_municipality_idx ON atms(municipality COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS atms_operational_idx ON atms(operational_status);
  CREATE INDEX IF NOT EXISTS atms_cash_idx ON atms(cash_status);
  CREATE INDEX IF NOT EXISTS atms_coordinates_idx ON atms(latitude, longitude);
  CREATE TABLE IF NOT EXISTS atm_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    atm_id TEXT NOT NULL REFERENCES atms(id),
    category TEXT NOT NULL CHECK (category IN ('operational','cash')),
    operational_status TEXT CHECK (operational_status IS NULL OR operational_status IN ('operational','not_operational')),
    cash_status TEXT CHECK (cash_status IS NULL OR cash_status IN ('available','low','empty')),
    validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending','verified','rejected')),
    source TEXT NOT NULL DEFAULT 'community',
    submitted_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    reviewed_at TEXT,
    reviewed_by TEXT,
    CHECK ((category = 'operational' AND operational_status IS NOT NULL AND cash_status IS NULL) OR (category = 'cash' AND cash_status IS NOT NULL AND operational_status IS NULL))
  );
  CREATE INDEX IF NOT EXISTS atm_reports_recent_idx ON atm_reports(atm_id, validation_status, expires_at, submitted_at);
  CREATE TABLE IF NOT EXISTS atm_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_type TEXT NOT NULL,
    source_name TEXT NOT NULL,
    source_url TEXT,
    attribution TEXT NOT NULL,
    authorization_note TEXT,
    status TEXT NOT NULL CHECK (status IN ('success','error')),
    imported_count INTEGER NOT NULL DEFAULT 0,
    rejected_count INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    error TEXT
  );
`);
const atmColumns = new Set(db.pragma('table_info(atms)').map((column) => column.name));
if (!atmColumns.has('canonical_id')) db.exec('ALTER TABLE atms ADD COLUMN canonical_id TEXT');
db.exec('CREATE INDEX IF NOT EXISTS atms_canonical_idx ON atms(canonical_id)');
db.prepare('INSERT OR IGNORE INTO atm_schema_migrations(version, applied_at) VALUES (?, ?)').run(1, new Date().toISOString());
db.prepare('INSERT OR IGNORE INTO atm_schema_migrations(version, applied_at) VALUES (?, ?)').run(2, new Date().toISOString());

app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self)');
  next();
});

function now() {
  return new Date().toISOString();
}
function idToken(bytes = 18) {
  return crypto.randomBytes(bytes).toString('hex');
}
function cookieOptions(maxAge) {
  const secure = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1';
  return [`Path=/`, `HttpOnly`, secure ? 'SameSite=None' : 'SameSite=Lax', secure ? 'Secure' : '', `Max-Age=${maxAge}`].filter(Boolean).join('; ');
}
function parseCookies(req) {
  const header = req.headers.cookie || '';
  return Object.fromEntries(header.split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const index = part.indexOf('=');
    return [index === -1 ? part : part.slice(0, index), decodeURIComponent(index === -1 ? '' : part.slice(index + 1))];
  }));
}
function ensureCsrf(req, res) {
  const cookies = parseCookies(req);
  if (!cookies.aquaponto_csrf) {
    const token = idToken(16);
    const secure = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1';
    res.setHeader('Set-Cookie', `aquaponto_csrf=${encodeURIComponent(token)}; Path=/; ${secure ? 'SameSite=None; Secure' : 'SameSite=Lax'}; Max-Age=86400`);
    return token;
  }
  return cookies.aquaponto_csrf;
}
function currentSession(req) {
  const token = parseCookies(req).aquaponto_session;
  if (!token) return null;
  const session = db.prepare('SELECT * FROM sessions WHERE token = ? AND expires_at > ?').get(token, now());
  return session || null;
}
function requireOperator(req, res, next) {
  const session = currentSession(req);
  if (!session || !['admin', 'technician'].includes(session.role)) {
    return res.status(401).json({ error: 'AUTENTICACAO_NECESSARIA', message: 'A área de gestão exige um perfil autorizado.' });
  }
  req.session = session;
  next();
}
function requireCsrf(req, res, next) {
  const cookies = parseCookies(req);
  const header = req.get('x-csrf-token');
  if (!header || !cookies.aquaponto_csrf || header !== cookies.aquaponto_csrf) {
    return res.status(403).json({ error: 'CSRF_INVALIDO', message: 'Token de segurança inválido.' });
  }
  next();
}
function cleanText(value, max) {
  return String(value == null ? '' : value).trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
}
function clientIp(req) {
  return String(req.ip || req.socket.remoteAddress || 'unknown');
}
function audit(action, entityType, entityId, actor, metadata = {}) {
  db.prepare('INSERT INTO audit_log(action, entity_type, entity_id, actor, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(action, entityType, String(entityId), actor, JSON.stringify(metadata), now());
}
function mapSourceUrl(type, id) {
  return `https://www.openstreetmap.org/${type}/${id}`;
}
function sourceLabel(tags) {
  if (tags.amenity === 'drinking_water') return 'Fonte para beber';
  if (tags.amenity === 'water_point') return 'Ponto de água';
  return 'Poço';
}
function locationFromTags(tags) {
  return [tags['addr:street'], tags['addr:suburb'], tags['addr:quarter'], tags['addr:city']]
    .filter(Boolean).join(', ') || 'Viana, Luanda';
}
function communityFromTags(tags) {
  return cleanText(tags['addr:suburb'] || tags['addr:quarter'] || tags['addr:city'] || 'Viana', 120);
}
function normaliseElement(element, importedAt) {
  const tags = element.tags || {};
  const coordinates = element.type === 'node' ? { lat: element.lat, lon: element.lon } : (element.center || {});
  if (!Number.isFinite(coordinates.lat) || !Number.isFinite(coordinates.lon)) return null;
  const name = cleanText(tags.name || tags['water:description'] || sourceLabel(tags), 160);
  const type = sourceLabel(tags);
  const osmType = element.type;
  const sourceId = `${osmType}/${element.id}`;
  return {
    id: `osm-${osmType}-${element.id}`,
    osm_type: osmType,
    osm_id: String(element.id),
    name,
    location_text: locationFromTags(tags),
    latitude: Number(coordinates.lat.toFixed(6)),
    longitude: Number(coordinates.lon.toFixed(6)),
    community: communityFromTags(tags),
    type,
    state: 'NAO_VERIFICADO',
    source_type: 'public_source',
    source_name: 'OpenStreetMap / Overpass API',
    source_url: mapSourceUrl(osmType, element.id),
    source_id: sourceId,
    source_date: importedAt,
    verification_note: 'Registo cartográfico público. A operação, acessibilidade e potabilidade não foram verificadas pelo AquaPonto.',
    imported_at: importedAt,
    created_at: importedAt,
    updated_at: importedAt
  };
}
function overpassQuery() {
  return `[out:json][timeout:25];(node[amenity=drinking_water](${VIANA_BBOX});way[amenity=drinking_water](${VIANA_BBOX});relation[amenity=drinking_water](${VIANA_BBOX});node[amenity=water_point](${VIANA_BBOX});way[amenity=water_point](${VIANA_BBOX});relation[amenity=water_point](${VIANA_BBOX});node[man_made=water_well](${VIANA_BBOX});way[man_made=water_well](${VIANA_BBOX});relation[man_made=water_well](${VIANA_BBOX}););out center tags;`;
}
async function importOverpass() {
  const started = now();
  const errors = [];
  try {
    let payload;
    for (const endpoint of OVERPASS_URLS) {
      try {
        const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'AquaPonto/1.0 (community water information)' }, body: new URLSearchParams({ data: overpassQuery() }), signal: AbortSignal.timeout(12000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        payload = await response.json();
        break;
      } catch (error) {
        errors.push(`${endpoint}: ${error.message}`);
      }
    }
    if (!payload) throw new Error(errors.join(' | ').slice(0, 1000) || 'Nenhum endpoint Overpass respondeu.');
    const importedAt = now();
    const normalised = [];
    const seen = new Set();
    for (const element of Array.isArray(payload.elements) ? payload.elements : []) {
      const item = normaliseElement(element, importedAt);
      if (item && !seen.has(item.source_id)) { seen.add(item.source_id); normalised.push(item); }
    }
    const insert = db.prepare(`INSERT INTO points(id, osm_type, osm_id, name, location_text, latitude, longitude, community, type, state, source_type, source_name, source_url, source_id, source_date, verification_note, imported_at, created_at, updated_at) VALUES (@id, @osm_type, @osm_id, @name, @location_text, @latitude, @longitude, @community, @type, @state, @source_type, @source_name, @source_url, @source_id, @source_date, @verification_note, @imported_at, @created_at, @updated_at)`);
    const upsert = db.prepare(`INSERT INTO points(id, osm_type, osm_id, name, location_text, latitude, longitude, community, type, state, source_type, source_name, source_url, source_id, source_date, verification_note, imported_at, created_at, updated_at) VALUES (@id, @osm_type, @osm_id, @name, @location_text, @latitude, @longitude, @community, @type, @state, @source_type, @source_name, @source_url, @source_id, @source_date, @verification_note, @imported_at, @created_at, @updated_at) ON CONFLICT(id) DO UPDATE SET osm_type=excluded.osm_type, osm_id=excluded.osm_id, name=excluded.name, location_text=excluded.location_text, latitude=excluded.latitude, longitude=excluded.longitude, community=excluded.community, type=excluded.type, source_name=excluded.source_name, source_url=excluded.source_url, source_id=excluded.source_id, source_date=excluded.source_date, verification_note=excluded.verification_note, imported_at=excluded.imported_at, updated_at=excluded.updated_at`);
    const replace = db.transaction((items) => {
      const seen = new Set(items.map((item) => item.id));
      const referenced = new Set(db.prepare('SELECT point_id FROM reports').all().map((row) => row.point_id));
      for (const existing of db.prepare("SELECT id FROM points WHERE source_type = 'public_source'").all()) {
        if (!seen.has(existing.id) && !referenced.has(existing.id)) db.prepare('DELETE FROM points WHERE id = ?').run(existing.id);
      }
      for (const item of items) upsert.run(item);
    });
    replace(normalised);
    db.prepare('INSERT INTO imports(source, status, count, started_at, finished_at) VALUES (?, ?, ?, ?, ?)').run('Overpass API', 'success', normalised.length, started, importedAt);
    return { mode: 'realtime', count: normalised.length, importedAt, error: null };
  } catch (error) {
    const finished = now();
    db.prepare('INSERT INTO imports(source, status, count, started_at, finished_at, error) VALUES (?, ?, ?, ?, ?, ?)').run('Overpass API', 'error', 0, started, finished, error.message);
    const cached = db.prepare("SELECT COUNT(*) AS count, MAX(imported_at) AS importedAt FROM points WHERE source_type = 'public_source'").get();
    return { mode: cached.count ? 'cache' : 'empty', count: cached.count, importedAt: cached.importedAt, error: cached.count ? 'A fonte externa não respondeu; o resultado apresentado é o último snapshot real disponível.' : 'A fonte externa não respondeu e ainda não existe um snapshot real local.' };
  }
}
function lastImport() {
  return db.prepare('SELECT * FROM imports ORDER BY id DESC LIMIT 1').get() || null;
}
async function maybeImport(force = false) {
  const last = lastImport();
  const age = last ? Date.now() - Date.parse(last.finished_at) : Infinity;
  if (!force && last && age < OVERPASS_MINUTES * 60 * 1000) {
    const count = db.prepare("SELECT COUNT(*) AS count FROM points WHERE source_type = 'public_source'").get().count;
    return { mode: count ? 'cache' : 'empty', count, importedAt: last.finished_at, error: last.status === 'error' ? (last.error || 'A fonte externa não respondeu.') : null };
  }
  return importOverpass();
}
function pointRows() {
  return db.prepare('SELECT * FROM points ORDER BY community COLLATE NOCASE, name COLLATE NOCASE').all();
}
function reportWithPoint(id) {
  return db.prepare(`SELECT reports.*, points.name AS point_name, points.location_text FROM reports JOIN points ON points.id = reports.point_id WHERE reports.id = ?`).get(id);
}

const FRESH_REPORT_MINUTES = Math.max(1, Math.min(1440, Number(process.env.ATM_REPORT_FRESH_MINUTES || 60)));
const OFFICIAL_FRESH_MINUTES = Math.max(1, Math.min(10080, Number(process.env.ATM_OFFICIAL_FRESH_MINUTES || 60)));
const ATM_REPORT_LIMIT = Math.max(1, Math.min(20, Number(process.env.ATM_REPORT_LIMIT || 5)));
const ATM_REPORT_WINDOW_MS = Math.max(60000, Math.min(3600000, Number(process.env.ATM_REPORT_WINDOW_MINUTES || 10) * 60000));
const atmReportAttempts = new Map();
function temporaryProductionStorage() {
  return process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
}
function requireDurableStorage(req, res, next) {
  if (temporaryProductionStorage()) return res.status(503).json({ error: 'ARMAZENAMENTO_NAO_DURAVEL', message: 'A publicação está em modo de consulta. Relatos e alterações só serão activados quando houver armazenamento persistente configurado.' });
  next();
}
function haversineKm(lat1, lon1, lat2, lon2) {
  const rad = (value) => value * Math.PI / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell); cell = '';
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw new Error('CSV inválido: campo entre aspas sem fecho.');
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('CSV sem cabeçalho e registos.');
  const headers = rows.shift().map((value) => value.trim().toLowerCase());
  if (new Set(headers).size !== headers.length || headers.some((header) => !header)) throw new Error('CSV contém cabeçalhos vazios ou repetidos.');
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
}
function parseImportRecords(format, data) {
  if (typeof data !== 'string' || !data.trim() || data.length > 500000) throw new Error('O ficheiro de importação está vazio ou excede 500 KB.');
  if (format === 'csv') return parseCsv(data);
  if (format !== 'geojson') throw new Error('Formato não suportado. Usa CSV ou GeoJSON.');
  const payload = JSON.parse(data);
  if (payload.type !== 'FeatureCollection' || !Array.isArray(payload.features)) throw new Error('GeoJSON inválido: espera-se uma FeatureCollection.');
  return payload.features.map((feature) => ({ ...(feature.properties || {}), source_id: feature.id || feature.properties?.source_id || feature.properties?.osm_id || '', longitude: feature.geometry?.coordinates?.[0], latitude: feature.geometry?.coordinates?.[1] }));
}
function validateImportRecord(record, sourceType, sourceName, sourceUrl, attribution, importedAt) {
  const sourceId = cleanText(record.source_id || record.external_id || record.osm_id || record.id, 160);
  const latitude = Number(record.latitude);
  const longitude = Number(record.longitude);
  if (!sourceId || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -18.5 || latitude > -4.2 || longitude < 11.5 || longitude > 24.1) throw new Error('Identificador ou coordenadas inválidos; as coordenadas devem ficar dentro da área aproximada de Angola.');
  const operationalStatus = sourceType === 'osm' ? 'unknown' : cleanText(record.operational_status || record.operationalStatus || 'unknown', 32);
  const cashStatus = sourceType === 'osm' ? 'unknown' : cleanText(record.cash_status || record.cashStatus || 'unknown', 32);
  if (!['operational', 'not_operational', 'unknown'].includes(operationalStatus)) throw new Error('Estado operacional não permitido.');
  if (!['available', 'low', 'empty', 'unknown'].includes(cashStatus)) throw new Error('Estado de numerário não permitido.');
  const observedAtRaw = cleanText(record.observed_at || record.observedAt, 40);
  const observedAt = observedAtRaw ? new Date(observedAtRaw) : null;
  if (observedAtRaw && (!observedAt || Number.isNaN(observedAt.getTime()) || observedAt.getTime() > Date.now() + 60000)) throw new Error('Data de observação inválida ou futura.');
  const terminalName = cleanText(record.terminal_name || record.name || record.terminal || 'Caixa automático', 160);
  const bankName = cleanText(record.bank_name || record.bank || '', 120) || null;
  const address = cleanText(record.address || record.street || '', 240);
  const neighborhood = cleanText(record.neighborhood || record.bairro || '', 120);
  const municipality = cleanText(record.municipality || record.municipio || '', 120);
  const province = cleanText(record.province || record.provincia || '', 120);
  const externalUrl = cleanText(record.source_url || record.url || '', 500);
  const url = externalUrl || sourceUrl || null;
  if (url && !/^https:\/\//i.test(url)) throw new Error('URLs de proveniência têm de usar HTTPS.');
  const id = `atm-${crypto.createHash('sha256').update(`${sourceType}\n${sourceId}`).digest('hex').slice(0, 24)}`;
  return { id, canonical_id: cleanText(record.canonical_id || record.canonicalId, 160) || null, source_type: sourceType, source_name: sourceName, source_id: sourceId, source_url: url, attribution, bank_name: bankName, terminal_name: terminalName, address, neighborhood, municipality, province, latitude, longitude, operational_status: operationalStatus, cash_status: cashStatus, observed_at: observedAt ? observedAt.toISOString() : null, imported_at: importedAt, created_at: importedAt, updated_at: importedAt };
}
function recentReports(atmId) {
  const cutoff = now();
  return db.prepare(`SELECT category, operational_status AS operationalStatus, cash_status AS cashStatus, validation_status AS validationStatus, submitted_at AS submittedAt, expires_at AS expiresAt FROM atm_reports WHERE atm_id = ? AND validation_status IN ('pending','verified') AND expires_at > ? ORDER BY submitted_at DESC`).all(atmId, cutoff);
}
function atmForResponse(row, lat, lon) {
  const sourceRows = row.canonical_id ? db.prepare('SELECT * FROM atms WHERE canonical_id = ?').all(row.canonical_id) : [row];
  const recent = row.canonical_id
    ? db.prepare(`SELECT r.category, r.operational_status AS operationalStatus, r.cash_status AS cashStatus, r.validation_status AS validationStatus, r.submitted_at AS submittedAt, r.expires_at AS expiresAt FROM atm_reports r JOIN atms a ON a.id = r.atm_id WHERE a.canonical_id = ? AND r.validation_status IN ('pending','verified') AND r.expires_at > ? ORDER BY r.submitted_at DESC`).all(row.canonical_id, now())
    : recentReports(row.id);
  const operational = recent.filter((report) => report.category === 'operational');
  const cash = recent.filter((report) => report.category === 'cash');
  const summarize = (reports) => {
    if (!reports.length) return null;
    const statuses = [...new Set(reports.map((report) => reports[0].category === 'operational' ? report.operationalStatus : report.cashStatus))];
    return { count: reports.length, latestAt: reports[0].submittedAt, status: statuses.length === 1 ? statuses[0] : null, divergent: statuses.length > 1, validation: reports.some((report) => report.validationStatus === 'verified') ? 'some_reviewed' : 'pending' };
  };
  const freshSourceRows = sourceRows.filter((source) => ['official', 'licensed_partner', 'field_verified'].includes(source.source_type) && source.observed_at && Date.now() - Date.parse(source.observed_at) >= 0 && Date.now() - Date.parse(source.observed_at) <= OFFICIAL_FRESH_MINUTES * 60000);
  const domainStatus = (field) => {
    const meaningful = freshSourceRows.filter((source) => source[field] !== 'unknown').sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at));
    const values = [...new Set(meaningful.map((source) => source[field]))];
    const conflict = values.length > 1;
    const ordered = sourceRows.filter((source) => source.observed_at).sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at));
    const chosen = (conflict ? meaningful : meaningful.length ? meaningful : ordered)[0] || row;
    const status = conflict ? 'unknown' : (meaningful.length ? chosen[field] : 'unknown');
    return { status, lastRecordedStatus: conflict ? 'conflict' : (chosen[field] || 'unknown'), observedAt: chosen.observed_at || null, fresh: !conflict && meaningful.length > 0, conflict, sourceType: chosen.source_type, sourceName: chosen.source_name, sourceUrl: chosen.source_url, attribution: chosen.attribution, sources: meaningful.filter((source) => source[field] !== 'unknown').map((source) => ({ name: source.source_name, type: source.source_type, status: source[field], observedAt: source.observed_at })) };
  };
  const representative = sourceRows.slice().sort((a, b) => (Date.parse(b.updated_at || '') || 0) - (Date.parse(a.updated_at || '') || 0))[0] || row;
  return { ...row, distanceKm: Number.isFinite(lat) && Number.isFinite(lon) ? haversineKm(lat, lon, row.latitude, row.longitude) : null,
    official: { operational: domainStatus('operational_status'), cash: domainStatus('cash_status'), sourceType: representative.source_type, sourceName: representative.source_name, sourceUrl: representative.source_url, attribution: representative.attribution, importedAt: representative.imported_at, sources: sourceRows.map((source) => ({ name: source.source_name, type: source.source_type, url: source.source_url, observedAt: source.observed_at })) },
    community: { operational: summarize(operational), cash: summarize(cash), freshnessMinutes: FRESH_REPORT_MINUTES } };
}
function publicAtmRows(query) {
  const clauses = [];
  const values = [];
  const q = cleanText(query.q || query.text, 120);
  const bank = cleanText(query.bank, 120);
  const operational = cleanText(query.operational || query.state, 32);
  const cash = cleanText(query.cash, 32);
  if (q) { clauses.push('(terminal_name LIKE ? OR bank_name LIKE ? OR address LIKE ? OR neighborhood LIKE ? OR municipality LIKE ? OR province LIKE ?)'); const term = `%${q}%`; values.push(term, term, term, term, term, term); }
  if (bank) { clauses.push('bank_name = ? COLLATE NOCASE'); values.push(bank); }
  const sourceRows = db.prepare(`SELECT * FROM atms ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}`).all(...values);
  const grouped = new Map();
  for (const row of sourceRows) {
    const key = row.canonical_id ? `canonical:${row.canonical_id}` : `id:${row.id}`;
    const current = grouped.get(key);
    if (!current || (Date.parse(row.updated_at || '') || 0) > (Date.parse(current.updated_at || '') || 0)) grouped.set(key, row);
  }
  const rows = [...grouped.values()];
  const lat = query.lat == null ? NaN : Number(query.lat);
  const lon = query.lon == null ? NaN : Number(query.lon);
  const hasLocation = Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
  const boundsRaw = cleanText(query.bbox, 100);
  let filtered = rows;
  if (boundsRaw) {
    const bounds = boundsRaw.split(',').map(Number);
    if (bounds.length !== 4 || bounds.some((value) => !Number.isFinite(value)) || bounds[0] >= bounds[1] || bounds[2] >= bounds[3]) throw new Error('Caixa geográfica inválida; usa sul,norte,oeste,este.');
    filtered = filtered.filter((row) => row.latitude >= bounds[0] && row.latitude <= bounds[1] && row.longitude >= bounds[2] && row.longitude <= bounds[3]);
  }
  const radius = query.radius == null ? NaN : Number(query.radius);
  if (query.radius != null && (!Number.isFinite(radius) || radius <= 0 || radius > 1000 || !hasLocation)) throw new Error('O raio exige localização autorizada e um valor entre 0 e 1 000 km.');
  let mapped = filtered.map((row) => atmForResponse(row, hasLocation ? lat : NaN, hasLocation ? lon : NaN));
  if (operational) mapped = mapped.filter((row) => row.official.operational.status === operational && !row.official.operational.conflict);
  if (cash) mapped = mapped.filter((row) => row.official.cash.status === cash && !row.official.cash.conflict);
  if (hasLocation) mapped.sort((a, b) => a.distanceKm - b.distanceKm);
  else mapped.sort((a, b) => a.municipality.localeCompare(b.municipality, 'pt') || a.terminal_name.localeCompare(b.terminal_name, 'pt'));
  const withinRadius = Number.isFinite(radius) && radius > 0 && radius <= 1000 ? mapped.filter((row) => row.distanceKm !== null && row.distanceKm <= radius) : mapped;
  const page = Math.max(1, Math.min(100000, Number.parseInt(query.page || '1', 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(query.limit || '50', 10) || 50));
  return { rows: withinRadius.slice((page - 1) * limit, page * limit), total: withinRadius.length, page, limit };
}

app.get('/api/health', (req, res) => {
  const temporary = temporaryProductionStorage();
  res.json({ ok: true, service: 'multicaixa-perto', version: '2.0.0', schemaVersion: db.prepare('SELECT MAX(version) AS version FROM atm_schema_migrations').get().version || 0, reportFreshnessMinutes: FRESH_REPORT_MINUTES, database: { engine: 'sqlite', mode: temporary ? 'temporary' : 'local', durable: !temporary, communityReportsEnabled: !temporary }, time: now(), lastImport: db.prepare('SELECT source_name, status, imported_count, finished_at FROM atm_imports ORDER BY id DESC LIMIT 1').get() || null });
});
app.get('/api/atms', (req, res) => {
  const operational = cleanText(req.query.operational || req.query.state, 32);
  const cash = cleanText(req.query.cash, 32);
  if (operational && !['operational', 'not_operational', 'unknown'].includes(operational)) return res.status(400).json({ error: 'FILTRO_INVALIDO', message: 'Filtro de funcionamento inválido.' });
  if (cash && !['available', 'low', 'empty', 'unknown'].includes(cash)) return res.status(400).json({ error: 'FILTRO_INVALIDO', message: 'Filtro de numerário inválido.' });
  try {
    const result = publicAtmRows(req.query);
    const banks = db.prepare("SELECT DISTINCT bank_name AS bank FROM atms WHERE bank_name IS NOT NULL AND bank_name != '' ORDER BY bank_name COLLATE NOCASE").all().map((row) => row.bank);
    const lastImport = db.prepare('SELECT source_name, status, imported_count, finished_at FROM atm_imports ORDER BY id DESC LIMIT 1').get() || null;
    const allTotal = db.prepare('SELECT COUNT(DISTINCT COALESCE(canonical_id, id)) AS count FROM atms').get().count;
    const schemaVersion = db.prepare('SELECT MAX(version) AS version FROM atm_schema_migrations').get().version || 0;
    res.json({ atms: result.rows, meta: { total: result.total, allTotal, page: result.page, limit: result.limit, schemaVersion, lastImport, persistence: temporaryProductionStorage() ? 'temporary-read-only' : 'local' }, banks, sourceStatus: result.total ? 'records_available' : 'empty', emptyMessage: allTotal ? 'Não há caixas que correspondam a estes filtros.' : 'Ainda não há caixas com dados verificáveis nesta área. Consulta o localizador oficial do BNA; a localização cartográfica, quando importada, não confirma funcionamento nem numerário.' });
  } catch (error) {
    res.status(400).json({ error: 'FILTRO_INVALIDO', message: error.message });
  }
});
app.get('/api/atms/:id', (req, res) => {
  const atm = db.prepare('SELECT * FROM atms WHERE id = ?').get(cleanText(req.params.id, 160));
  if (!atm) return res.status(404).json({ error: 'ATM_NAO_ENCONTRADO', message: 'Não há um registo verificável para esta caixa.' });
  res.json({ atm: atmForResponse(atm, NaN, NaN) });
});
app.post('/api/atms/:id/reports', requireCsrf, requireDurableStorage, (req, res) => {
  const atmId = cleanText(req.params.id, 160);
  if (!db.prepare('SELECT id FROM atms WHERE id = ?').get(atmId)) return res.status(404).json({ error: 'ATM_NAO_ENCONTRADO', message: 'Não há um registo verificável para esta caixa.' });
  const ip = clientIp(req);
  if (atmReportAttempts.size > 5000) {
    for (const [key, stamps] of atmReportAttempts) {
      if (!stamps.some((stamp) => Date.now() - stamp < ATM_REPORT_WINDOW_MS)) atmReportAttempts.delete(key);
      if (atmReportAttempts.size <= 5000) break;
    }
    if (atmReportAttempts.size > 5000) return res.status(429).json({ error: 'LIMITE_TEMPORARIO', message: 'O serviço está sob carga. Tenta novamente mais tarde.' });
  }
  const attempts = (atmReportAttempts.get(ip) || []).filter((stamp) => Date.now() - stamp < ATM_REPORT_WINDOW_MS);
  if (attempts.length >= ATM_REPORT_LIMIT) return res.status(429).json({ error: 'LIMITE_TEMPORARIO', message: 'Limite temporário de relatos atingido. Tenta novamente mais tarde.' });
  const category = cleanText(req.body.category, 32);
  const operationalStatus = cleanText(req.body.operationalStatus, 32);
  const cashStatus = cleanText(req.body.cashStatus, 32);
  const validOperational = category === 'operational' && ['operational', 'not_operational'].includes(operationalStatus) && !cashStatus;
  const validCash = category === 'cash' && ['available', 'low', 'empty'].includes(cashStatus) && !operationalStatus;
  if (!validOperational && !validCash) return res.status(400).json({ error: 'RELATO_INVALIDO', message: 'Indica uma única categoria e um estado permitido. Não incluas dados bancários nem contactos.' });
  const submittedAt = now();
  const expiresAt = new Date(Date.now() + FRESH_REPORT_MINUTES * 60000).toISOString();
  const reference = `MP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${idToken(3).toUpperCase()}`;
  db.prepare('INSERT INTO atm_reports(reference, atm_id, category, operational_status, cash_status, validation_status, source, submitted_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(reference, atmId, category, validOperational ? operationalStatus : null, validCash ? cashStatus : null, 'pending', 'community', submittedAt, expiresAt);
  attempts.push(Date.now()); atmReportAttempts.set(ip, attempts);
  res.status(201).json({ ok: true, reference, validationStatus: 'pending', submittedAt, expiresAt, message: 'Relato recebido para revisão. Não é uma confirmação do banco e não garante disponibilidade à chegada.' });
});
app.get('/api/management/atm-reports', requireOperator, (req, res) => {
  const reports = db.prepare(`SELECT r.id, r.reference, r.category, r.operational_status AS operationalStatus, r.cash_status AS cashStatus, r.validation_status AS validationStatus, r.submitted_at AS submittedAt, r.expires_at AS expiresAt, a.terminal_name AS terminalName, a.bank_name AS bankName, a.municipality FROM atm_reports r JOIN atms a ON a.id = r.atm_id ORDER BY r.submitted_at DESC LIMIT 200`).all();
  res.json({ reports });
});
app.patch('/api/management/atm-reports/:id', requireCsrf, requireOperator, requireDurableStorage, (req, res) => {
  const id = Number(req.params.id);
  const validationStatus = cleanText(req.body.validationStatus, 20);
  if (!Number.isInteger(id) || !['verified', 'rejected'].includes(validationStatus)) return res.status(400).json({ error: 'REVISAO_INVALIDA', message: 'A revisão tem de ser verificada ou rejeitada.' });
  const report = db.prepare('SELECT id, validation_status, reference FROM atm_reports WHERE id = ?').get(id);
  if (!report) return res.status(404).json({ error: 'RELATO_NAO_ENCONTRADO' });
  if (report.validation_status !== 'pending') return res.status(409).json({ error: 'RELATO_JA_REVISTO', message: 'Este relato já foi revisto.' });
  const reviewedAt = now();
  db.transaction(() => {
    db.prepare('UPDATE atm_reports SET validation_status = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?').run(validationStatus, reviewedAt, req.session.name, id);
    audit('REVIEW_ATM_REPORT', 'atm_report', id, req.session.name, { reference: report.reference, validationStatus });
  })();
  res.json({ ok: true, validationStatus, message: 'A revisão não altera o estado oficial do banco.' });
});
app.post('/api/management/atms/import', requireCsrf, requireOperator, requireDurableStorage, (req, res) => {
  const startedAt = now();
  const sourceType = cleanText(req.body.sourceType, 32);
  const sourceName = cleanText(req.body.sourceName, 160);
  const sourceUrl = cleanText(req.body.sourceUrl, 500) || null;
  const attribution = cleanText(req.body.attribution, 300);
  const authorizationNote = cleanText(req.body.authorizationNote, 500);
  let imported = 0;
  let attemptedCount = 0;
  try {
    if (!['osm', 'official', 'licensed_partner', 'field_verified'].includes(sourceType) || !sourceName || attribution.length < 8) throw new Error('Indica fonte permitida, nome e atribuição/licença.');
    if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) throw new Error('O URL da fonte tem de usar HTTPS.');
    if (sourceType !== 'osm' && authorizationNote.length < 12) throw new Error('Para dados não-OSM, descreve a autorização ou documentação pública de reutilização.');
    const records = parseImportRecords(cleanText(req.body.format, 12), req.body.data);
    attemptedCount = records.length;
    if (!records.length || records.length > 2500) throw new Error('A importação deve conter entre 1 e 2 500 registos.');
    const importedAt = now();
    const normalised = records.map((record) => validateImportRecord(record, sourceType, sourceName, sourceUrl, attribution, importedAt));
    if (new Set(normalised.map((row) => row.source_id)).size !== normalised.length) throw new Error('A importação contém identificadores externos duplicados.');
    const upsert = db.prepare(`INSERT INTO atms(id, canonical_id, source_type, source_name, source_id, source_url, attribution, bank_name, terminal_name, address, neighborhood, municipality, province, latitude, longitude, operational_status, cash_status, observed_at, imported_at, created_at, updated_at) VALUES (@id, @canonical_id, @source_type, @source_name, @source_id, @source_url, @attribution, @bank_name, @terminal_name, @address, @neighborhood, @municipality, @province, @latitude, @longitude, @operational_status, @cash_status, @observed_at, @imported_at, @created_at, @updated_at) ON CONFLICT(source_type, source_id) DO UPDATE SET canonical_id=COALESCE(excluded.canonical_id, atms.canonical_id), source_name=excluded.source_name, source_url=excluded.source_url, attribution=excluded.attribution, bank_name=excluded.bank_name, terminal_name=excluded.terminal_name, address=excluded.address, neighborhood=excluded.neighborhood, municipality=excluded.municipality, province=excluded.province, latitude=excluded.latitude, longitude=excluded.longitude, operational_status=excluded.operational_status, cash_status=excluded.cash_status, observed_at=excluded.observed_at, imported_at=excluded.imported_at, updated_at=excluded.updated_at`);
    const finishedAt = now();
    imported = normalised.length;
    db.transaction(() => {
      for (const row of normalised) upsert.run(row);
      db.prepare('INSERT INTO atm_imports(source_type, source_name, source_url, attribution, authorization_note, status, imported_count, rejected_count, started_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(sourceType, sourceName, sourceUrl, attribution, authorizationNote || null, 'success', imported, 0, startedAt, finishedAt);
      audit('IMPORT_ATMS', 'atm_import', sourceName, req.session.name, { sourceType, imported, format: req.body.format });
    })();
    res.status(201).json({ ok: true, imported, rejected: 0, importedAt: finishedAt, message: 'Importação validada. Dados cartográficos não confirmam funcionamento nem numerário.' });
  } catch (error) {
    const finishedAt = now();
    const storageFailure = typeof error.code === 'string' && error.code.startsWith('SQLITE_');
    const message = storageFailure ? 'Falha ao gravar e auditar a importação; o lote foi revertido.' : cleanText(error.message, 300);
    db.prepare('INSERT INTO atm_imports(source_type, source_name, source_url, attribution, authorization_note, status, imported_count, rejected_count, started_at, finished_at, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(sourceType || 'unknown', sourceName || 'Fonte não indicada', sourceUrl, attribution || 'Sem atribuição', authorizationNote || null, 'error', 0, attemptedCount, startedAt, finishedAt, message);
    res.status(storageFailure ? 500 : 400).json({ error: storageFailure ? 'IMPORTACAO_FALHOU' : 'IMPORTACAO_INVALIDA', message, imported: 0, rejected: attemptedCount });
  }
});
app.get('/api/session', (req, res) => {
  const csrfToken = ensureCsrf(req, res);
  const session = currentSession(req);
  res.json({ authenticated: Boolean(session), user: session ? { name: session.name, role: session.role } : null, csrfToken });
});
app.post('/api/login', requireCsrf, (req, res) => {
  const ip = clientIp(req);
  const attempts = (loginAttempts.get(ip) || []).filter((stamp) => Date.now() - stamp < REPORT_WINDOW_MS);
  if (attempts.length >= REPORT_LIMIT) return res.status(429).json({ error: 'LIMITE_TEMPORARIO', message: 'Limite temporário de tentativas atingido.' });
  attempts.push(Date.now());
  loginAttempts.set(ip, attempts);
  const email = cleanText(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');
  const expectedEmail = String(process.env.AUTH_EMAIL || '').toLowerCase();
  const expectedPassword = String(process.env.AUTH_PASSWORD || '');
  if (!expectedEmail || !expectedPassword || email !== expectedEmail || password !== expectedPassword) {
    return res.status(401).json({ error: 'CREDENCIAIS_INVALIDAS', message: 'As credenciais não foram aceites.' });
  }
  const token = idToken(32);
  const csrfToken = parseCookies(req).aquaponto_csrf || idToken(16);
  const createdAt = now();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  db.prepare('INSERT INTO sessions(token, role, name, csrf_token, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)').run(token, process.env.AUTH_ROLE === 'technician' ? 'technician' : 'admin', process.env.AUTH_NAME || 'Operador AquaPonto', csrfToken, createdAt, expiresAt);
  res.setHeader('Set-Cookie', `aquaponto_session=${encodeURIComponent(token)}; ${cookieOptions(SESSION_DAYS * 86400)}`);
  res.json({ ok: true, user: { name: process.env.AUTH_NAME || 'Operador AquaPonto', role: process.env.AUTH_ROLE === 'technician' ? 'technician' : 'admin' } });
});
app.post('/api/logout', requireCsrf, (req, res) => {
  const token = parseCookies(req).aquaponto_session;
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.setHeader('Set-Cookie', `aquaponto_session=; ${cookieOptions(0)}`);
  res.json({ ok: true });
});
app.get('/api/points', async (req, res) => {
  const requestedRefresh = req.query.refresh === '1';
  const ip = clientIp(req);
  const lastPublicRefresh = publicRefreshes.get(ip) || 0;
  const refresh = requestedRefresh && (Date.now() - lastPublicRefresh >= OVERPASS_MINUTES * 60 * 1000 || !lastPublicRefresh);
  if (refresh) publicRefreshes.set(ip, Date.now());
  const source = temporaryProductionStorage()
    ? { mode: 'legacy-read-only', count: db.prepare("SELECT COUNT(*) AS count FROM points WHERE source_type = 'public_source'").get().count, importedAt: db.prepare("SELECT MAX(imported_at) AS importedAt FROM points WHERE source_type = 'public_source'").get().importedAt, error: 'A consulta automática desta rota legada está desligada em produção.' }
    : await maybeImport(refresh);
  const rows = pointRows();
  res.json({ points: rows, source: { name: 'OpenStreetMap / Overpass API', mode: source.mode, count: source.count, importedAt: source.importedAt, rateLimited: requestedRefresh && !refresh, message: requestedRefresh && !refresh ? 'Atualização limitada para proteger a fonte pública; a mostrar o último snapshot disponível.' : (source.error || 'Dados carregados da fonte pública.') }, limitations: ['Um registo cartográfico não confirma operação, acesso ou potabilidade.', 'A área de trabalho é uma aproximação geográfica de Viana e pode não coincidir com uma fronteira administrativa oficial.'] });
});
app.get('/api/points/:id', async (req, res) => {
  const point = db.prepare('SELECT * FROM points WHERE id = ?').get(cleanText(req.params.id, 160));
  if (!point) return res.status(404).json({ error: 'PONTO_NAO_ENCONTRADO' });
  res.json({ point });
});
app.post('/api/import', requireCsrf, requireOperator, async (req, res) => {
  if (temporaryProductionStorage()) return res.status(503).json({ error: 'ARMAZENAMENTO_NAO_DURAVEL', message: 'A publicação está em modo de consulta; as importações ficam desligadas sem armazenamento persistente.' });
  const result = await importOverpass();
  audit('IMPORT_POINTS', 'import', result.importedAt || now(), req.session.name, result);
  res.json(result);
});
app.post('/api/reports', requireCsrf, (req, res) => {
  if (temporaryProductionStorage()) return res.status(503).json({ error: 'ARMAZENAMENTO_NAO_DURAVEL', message: 'A publicação está em modo de consulta; as ocorrências comunitárias estão temporariamente desligadas.' });
  const ip = clientIp(req);
  const current = (reportAttempts.get(ip) || []).filter((stamp) => Date.now() - stamp < REPORT_WINDOW_MS);
  if (current.length >= REPORT_LIMIT) return res.status(429).json({ error: 'LIMITE_TEMPORARIO', message: 'Limite temporário atingido. Tenta novamente dentro de alguns minutos.' });
  const pointId = cleanText(req.body.pointId, 160);
  const category = cleanText(req.body.category, 80);
  const description = cleanText(req.body.description, 1200);
  const contact = cleanText(req.body.contact, 160) || null;
  const allowedCategories = new Set(['SEM_AGUA', 'ACESSO_DIFICIL', 'DANIFICADO', 'QUALIDADE_SUSPEITA', 'OUTRO']);
  if (!pointId || !category || !description || description.length < 10 || !allowedCategories.has(category)) return res.status(400).json({ error: 'VALIDACAO_INVALIDA', message: 'Seleciona um ponto, uma categoria e descreve a situação com pelo menos 10 caracteres.' });
  const point = db.prepare('SELECT id FROM points WHERE id = ?').get(pointId);
  if (!point) return res.status(400).json({ error: 'PONTO_INVALIDO', message: 'O ponto selecionado não existe no snapshot atual.' });
  const reference = `AP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${idToken(3).toUpperCase()}`;
  const createdAt = now();
  const insert = db.transaction(() => {
    const result = db.prepare('INSERT INTO reports(reference, point_id, category, description, contact, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(reference, pointId, category, description, contact, 'PENDENTE_DE_VERIFICACAO', createdAt, createdAt);
    db.prepare('INSERT INTO report_history(report_id, from_status, to_status, actor, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(result.lastInsertRowid, null, 'PENDENTE_DE_VERIFICACAO', 'comunidade', 'Ocorrência submetida.', createdAt);
    audit('CREATE_REPORT', 'report', result.lastInsertRowid, 'comunidade', { reference, category });
  });
  insert();
  current.push(Date.now());
  reportAttempts.set(ip, current);
  res.status(201).json({ ok: true, reference, status: 'PENDENTE_DE_VERIFICACAO', message: 'Ocorrência registada. Guarda a referência para acompanhamento.' });
});
app.get('/api/management/summary', requireOperator, (req, res) => {
  const totalPoints = db.prepare('SELECT COUNT(*) AS count FROM points').get().count;
  const totalReports = db.prepare('SELECT COUNT(*) AS count FROM reports').get().count;
  const statuses = db.prepare('SELECT status, COUNT(*) AS count FROM reports GROUP BY status ORDER BY status').all();
  const last = lastImport();
  res.json({ totalPoints, totalReports, statuses, lastImport: last });
});
app.get('/api/management/atms/summary', requireOperator, (req, res) => {
  const totalAtms = db.prepare('SELECT COUNT(DISTINCT COALESCE(canonical_id, id)) AS count FROM atms').get().count;
  const pendingReports = db.prepare("SELECT COUNT(*) AS count FROM atm_reports WHERE validation_status = 'pending'").get().count;
  const lastImport = db.prepare('SELECT source_name AS sourceName, status, imported_count AS importedCount, finished_at AS finishedAt FROM atm_imports ORDER BY id DESC LIMIT 1').get() || null;
  res.json({ totalAtms, pendingReports, lastImport });
});
app.get('/api/management/reports', requireOperator, (req, res) => {
  const reports = db.prepare(`SELECT reports.*, points.name AS point_name, points.location_text FROM reports JOIN points ON points.id = reports.point_id ORDER BY reports.created_at DESC`).all();
  res.json({ reports });
});
app.patch('/api/management/reports/:id', requireCsrf, requireOperator, requireDurableStorage, (req, res) => {
  const report = reportWithPoint(Number(req.params.id));
  if (!report) return res.status(404).json({ error: 'OCORRENCIA_NAO_ENCONTRADA' });
  const status = cleanText(req.body.status, 60);
  const note = cleanText(req.body.note, 1000);
  const assignedTo = cleanText(req.body.assignedTo, 160) || null;
  const transitions = { PENDENTE_DE_VERIFICACAO: new Set(['EM_TRIAGEM', 'REJEITADA']), EM_TRIAGEM: new Set(['ENCAMINHADA', 'REJEITADA']), ENCAMINHADA: new Set(['RESOLVIDA', 'REJEITADA']), REJEITADA: new Set(), RESOLVIDA: new Set() };
  const intervention = db.prepare("SELECT id FROM interventions WHERE report_id = ? AND status = 'CONCLUIDA' AND result IS NOT NULL AND length(trim(result)) > 0 ORDER BY id DESC LIMIT 1").get(report.id);
  if (!transitions[report.status]?.has(status) || (status === 'REJEITADA' && note.length < 10) || (status === 'RESOLVIDA' && !intervention)) return res.status(400).json({ error: 'TRANSICAO_INVALIDA', message: status === 'RESOLVIDA' ? 'Uma ocorrência só pode ser resolvida depois de uma intervenção concluída com resultado.' : 'Estado inválido ou justificação insuficiente.' });
  const updatedAt = now();
  db.transaction(() => {
    db.prepare('UPDATE reports SET status = ?, assigned_to = ?, resolution_note = ?, updated_at = ? WHERE id = ?').run(status, assignedTo, note || null, updatedAt, report.id);
    db.prepare('INSERT INTO report_history(report_id, from_status, to_status, actor, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(report.id, report.status, status, req.session.name, note || null, updatedAt);
    audit('UPDATE_REPORT', 'report', report.id, req.session.name, { from: report.status, to: status });
  })();
  res.json({ ok: true, status });
});
app.post('/api/management/interventions', requireCsrf, requireOperator, requireDurableStorage, (req, res) => {
  const reportId = Number(req.body.reportId);
  const technician = cleanText(req.body.technician, 160);
  const status = cleanText(req.body.status, 60);
  const startDate = cleanText(req.body.startDate, 30);
  const endDate = cleanText(req.body.endDate, 30) || null;
  const description = cleanText(req.body.description, 1200);
  const result = cleanText(req.body.result, 1200);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && (!endDate || /^\d{4}-\d{2}-\d{2}$/.test(endDate)) && (!endDate || endDate >= startDate);
  if (!reportId || !technician || !new Set(['PLANEADA', 'EM_CURSO', 'CONCLUIDA']).has(status) || !validDate || !description || (status === 'CONCLUIDA' && !result)) return res.status(400).json({ error: 'INTERVENCAO_INVALIDA', message: 'Técnico, estado, datas válidas, descrição e resultado são obrigatórios para concluir.' });
  const report = db.prepare('SELECT id FROM reports WHERE id = ?').get(reportId);
  if (!report) return res.status(404).json({ error: 'OCORRENCIA_NAO_ENCONTRADA' });
  const createdAt = now();
  const info = db.prepare('INSERT INTO interventions(report_id, technician, status, start_date, end_date, description, result, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(reportId, technician, status, startDate, endDate, description, result || null, createdAt);
  audit('CREATE_INTERVENTION', 'intervention', info.lastInsertRowid, req.session.name, { reportId, status });
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(ROOT, 'public', 'index.html'));
});
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'ERRO_INTERNO', message: 'Não foi possível concluir o pedido.' });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => console.log(`AquaPonto a escutar na porta ${PORT}`));
}

module.exports = { app, db, importOverpass, overpassQuery, DB_FILE, temporaryProductionStorage };
