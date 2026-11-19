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
`);

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=()');
  next();
});

function now() {
  return new Date().toISOString();
}
function idToken(bytes = 18) {
  return crypto.randomBytes(bytes).toString('hex');
}
function cookieOptions(maxAge) {
  return [`Path=/`, `HttpOnly`, `SameSite=Lax`, process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1' ? 'Secure' : '', `Max-Age=${maxAge}`].filter(Boolean).join('; ');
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
    const secure = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `aquaponto_csrf=${encodeURIComponent(token)}; Path=/; SameSite=Lax${secure}; Max-Age=86400`);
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
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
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

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'aquaponto', database: 'sqlite', time: now(), lastImport: lastImport() });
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
  const source = await maybeImport(refresh);
  const rows = pointRows();
  res.json({ points: rows, source: { name: 'OpenStreetMap / Overpass API', mode: source.mode, count: source.count, importedAt: source.importedAt, rateLimited: requestedRefresh && !refresh, message: requestedRefresh && !refresh ? 'Atualização limitada para proteger a fonte pública; a mostrar o último snapshot disponível.' : (source.error || 'Dados carregados da fonte pública.') }, limitations: ['Um registo cartográfico não confirma operação, acesso ou potabilidade.', 'A área de trabalho é uma aproximação geográfica de Viana e pode não coincidir com uma fronteira administrativa oficial.'] });
});
app.get('/api/points/:id', async (req, res) => {
  const point = db.prepare('SELECT * FROM points WHERE id = ?').get(cleanText(req.params.id, 160));
  if (!point) return res.status(404).json({ error: 'PONTO_NAO_ENCONTRADO' });
  res.json({ point });
});
app.post('/api/import', requireCsrf, requireOperator, async (req, res) => {
  const result = await importOverpass();
  audit('IMPORT_POINTS', 'import', result.importedAt || now(), req.session.name, result);
  res.json(result);
});
app.post('/api/reports', requireCsrf, (req, res) => {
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
app.get('/api/management/reports', requireOperator, (req, res) => {
  const reports = db.prepare(`SELECT reports.*, points.name AS point_name, points.location_text FROM reports JOIN points ON points.id = reports.point_id ORDER BY reports.created_at DESC`).all();
  res.json({ reports });
});
app.patch('/api/management/reports/:id', requireCsrf, requireOperator, (req, res) => {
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
app.post('/api/management/interventions', requireCsrf, requireOperator, (req, res) => {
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

module.exports = { app, db, importOverpass, overpassQuery, DB_FILE };
