const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

const port = 3199;
const dbFile = path.join('/tmp', `aquaponto-test-${process.pid}.db`);
const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  cwd: path.join(__dirname, '..'),
  env: { ...process.env, PORT: String(port), DATABASE_FILE: dbFile, DATA_DIR: '/tmp/aquaponto-tests', AUTH_EMAIL: 'admin@test.local', AUTH_PASSWORD: 'secret', AUTH_NAME: 'Teste Admin', AUTH_ROLE: 'admin' },
  stdio: ['ignore', 'pipe', 'pipe']
});
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(url, options) { return fetch(`http://127.0.0.1:${port}${url}`, options); }
function jsonOptions(method, body, csrf, cookie) { return { method, headers: { 'content-type': 'application/json', ...(csrf ? { 'x-csrf-token': csrf } : {}), ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }; }

(async () => {
  try {
    let response;
    for (let i = 0; i < 30; i += 1) { try { response = await request('/api/health'); if (response.ok) break; } catch {} await wait(100); }
    assert.equal(response?.status, 200, 'health responde 200');
    const health = await response.json(); assert.equal(health.database, 'sqlite'); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');

    const testDb = new Database(dbFile);
    const importedAt = new Date().toISOString();
    testDb.prepare('INSERT INTO imports(source, status, count, started_at, finished_at) VALUES (?, ?, ?, ?, ?)').run('Overpass API', 'success', 1, importedAt, importedAt);
    testDb.prepare(`INSERT INTO points(id, osm_type, osm_id, name, location_text, latitude, longitude, community, type, state, source_type, source_name, source_url, source_id, source_date, verification_note, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('osm-node-test', 'node', 'test', 'Ponto de teste da fonte', 'Viana, Luanda', -9.04, 13.38, 'Viana', 'Ponto de água', 'NAO_VERIFICADO', 'public_source', 'OpenStreetMap / Overpass API', 'https://www.openstreetmap.org/node/test', 'node/test', importedAt, 'Registo de teste isolado.', importedAt, importedAt, importedAt);
    testDb.close();

    const sessionResponse = await request('/api/session'); assert.equal(sessionResponse.status, 200);
    const sessionPayload = await sessionResponse.json(); const csrf = sessionPayload.csrfToken; const csrfCookie = sessionResponse.headers.get('set-cookie')?.split(';')[0] || `aquaponto_csrf=${csrf}`; assert.ok(csrf);
    const routesResponse = await request('/manus-routes.json'); assert.equal(routesResponse.status, 200); const routes = await routesResponse.json(); assert.ok(routes.routes.some((route) => route.path === '/'));
    const managementResponse = await request('/api/management/summary'); assert.equal(managementResponse.status, 401);
    const invalidCsrf = await request('/api/reports', jsonOptions('POST', {}, undefined, csrfCookie)); assert.equal(invalidCsrf.status, 403);
    const invalidReport = await request('/api/reports', jsonOptions('POST', {}, csrf, csrfCookie)); assert.equal(invalidReport.status, 400);

    let firstReference;
    for (let i = 0; i < 5; i += 1) {
      const validReport = await request('/api/reports', jsonOptions('POST', { pointId: 'osm-node-test', category: 'DANIFICADO', description: `Descrição de teste válida número ${i}.`, contact: '' }, csrf, csrfCookie));
      assert.equal(validReport.status, 201); if (i === 0) firstReference = (await validReport.json()).reference;
    }
    const limitedReport = await request('/api/reports', jsonOptions('POST', { pointId: 'osm-node-test', category: 'OUTRO', description: 'Sexta submissão bloqueada pelo limite.', contact: '' }, csrf, csrfCookie)); assert.equal(limitedReport.status, 429);

    const loginResponse = await request('/api/login', jsonOptions('POST', { email: 'admin@test.local', password: 'secret' }, csrf, csrfCookie)); assert.equal(loginResponse.status, 200);
    const sessionCookie = loginResponse.headers.get('set-cookie')?.split(';')[0]; assert.ok(sessionCookie); const operatorCookie = `${csrfCookie}; ${sessionCookie}`;
    const summaryResponse = await request('/api/management/summary', { headers: { cookie: operatorCookie } }); assert.equal(summaryResponse.status, 200); assert.equal((await summaryResponse.json()).totalReports, 5);

    const dbForReport = new Database(dbFile); const report = dbForReport.prepare('SELECT id, status FROM reports WHERE reference = ?').get(firstReference); dbForReport.close(); assert.equal(report.status, 'PENDENTE_DE_VERIFICACAO');
    const triage = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'EM_TRIAGEM', assignedTo: 'Técnico Teste', note: 'Triagem iniciada.' }, csrf, operatorCookie)); assert.equal(triage.status, 200);
    const forward = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'ENCAMINHADA', assignedTo: 'Técnico Teste', note: 'Encaminhada para visita.' }, csrf, operatorCookie)); assert.equal(forward.status, 200);
    const prematureResolve = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'RESOLVIDA', assignedTo: 'Técnico Teste', note: 'Sem intervenção.' }, csrf, operatorCookie)); assert.equal(prematureResolve.status, 400);
    const intervention = await request('/api/management/interventions', jsonOptions('POST', { reportId: report.id, technician: 'Técnico Teste', status: 'CONCLUIDA', startDate: '2026-11-19', endDate: '2026-11-19', description: 'Verificação técnica concluída.', result: 'Equipamento encaminhado para reparação.' }, csrf, operatorCookie)); assert.equal(intervention.status, 201);
    const resolved = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'RESOLVIDA', assignedTo: 'Técnico Teste', note: 'Resolvida após intervenção.' }, csrf, operatorCookie)); assert.equal(resolved.status, 200);

    const finalDb = new Database(dbFile); assert.equal(finalDb.prepare('SELECT status FROM reports WHERE id = ?').get(report.id).status, 'RESOLVIDA'); assert.ok(finalDb.prepare('SELECT COUNT(*) AS count FROM audit_log').get().count >= 3); finalDb.close();
    const pointsResponse = await request('/api/points?refresh=0'); assert.equal(pointsResponse.status, 200); const points = await pointsResponse.json(); assert.ok(Array.isArray(points.points)); assert.equal(points.points[0].source_type, 'public_source');
    console.log('Testes OK — health, headers, sessão/CSRF, rotas, rate limit, login, gestão, intervenção, auditoria e pontos.');
  } finally {
    child.kill('SIGTERM');
    try { fs.unlinkSync(dbFile); } catch {}
  }
})().catch((error) => { console.error(error); child.kill('SIGTERM'); process.exitCode = 1; });
