const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const vm = require('node:vm');

const port = 3199;
const dbFile = path.join('/tmp', `aquaponto-test-${process.pid}.db`);
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${dbFile}${suffix}`, { force: true });
const legacyDb = new Database(dbFile);
legacyDb.exec(`CREATE TABLE points (id TEXT PRIMARY KEY, osm_type TEXT NOT NULL, osm_id TEXT NOT NULL, name TEXT NOT NULL, location_text TEXT NOT NULL, latitude REAL, longitude REAL, community TEXT NOT NULL, type TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'NAO_VERIFICADO', source_type TEXT NOT NULL DEFAULT 'public_source', source_name TEXT NOT NULL, source_url TEXT, source_id TEXT NOT NULL, source_date TEXT, verification_note TEXT NOT NULL, imported_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE UNIQUE INDEX points_source_idx ON points(source_type, source_id);`);
const legacyTimestamp = new Date().toISOString();
legacyDb.prepare(`INSERT INTO points(id, osm_type, osm_id, name, location_text, latitude, longitude, community, type, state, source_type, source_name, source_url, source_id, source_date, verification_note, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('osm-node-preserved-before-pivot', 'node', 'legacy-1', 'Registo legado preservado', 'Viana, Luanda', -9.1, 13.3, 'Viana', 'Ponto de água', 'NAO_VERIFICADO', 'public_source', 'OpenStreetMap', 'https://www.openstreetmap.org/node/legacy-1', 'node/legacy-1', legacyTimestamp, 'Fixture antiga de teste.', legacyTimestamp, legacyTimestamp, legacyTimestamp);
legacyDb.close();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(url, options) { return fetch(`http://127.0.0.1:${port}${url}`, options); }
function jsonOptions(method, body, csrf, cookie) { return { method, headers: { 'content-type': 'application/json', ...(csrf ? { 'x-csrf-token': csrf } : {}), ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }; }
const appSource = fs.readFileSync(path.join(__dirname, '..', 'public/app.js'), 'utf8');
const escapeDeclaration = appSource.match(/const escapeHtml = .*;\n/);
assert.ok(escapeDeclaration, 'helper de escaping do frontend existe');
const escapeHtml = vm.runInNewContext(escapeDeclaration[0].replace(/^.*?=\s*/, '').trim().replace(/;$/, ''));
assert.equal(escapeHtml('<script>alert("x")&\''), '&lt;script&gt;alert(&quot;x&quot;)&amp;&#39;');
const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  cwd: path.join(__dirname, '..'),
  env: { ...process.env, PORT: String(port), DATABASE_FILE: dbFile, DATA_DIR: '/tmp/aquaponto-tests', AUTH_EMAIL: 'admin@test.local', AUTH_PASSWORD: 'secret', AUTH_NAME: 'Teste Admin', AUTH_ROLE: 'admin' },
  stdio: ['ignore', 'pipe', 'pipe']
});

(async () => {
  try {
    let response;
    for (let i = 0; i < 30; i += 1) { try { response = await request('/api/health'); if (response.ok) break; } catch {} await wait(100); }
    assert.equal(response?.status, 200, 'health responde 200');
    const health = await response.json(); assert.equal(health.database.engine, 'sqlite'); assert.equal(health.database.mode, 'local'); assert.equal(health.database.communityReportsEnabled, true); assert.equal(health.schemaVersion, 2); assert.equal(Object.hasOwn(health, 'AUTH_PASSWORD'), false); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');

    const testDb = new Database(dbFile);
    assert.equal(testDb.prepare('SELECT name FROM points WHERE id = ?').get('osm-node-preserved-before-pivot').name, 'Registo legado preservado');
    const importedAt = new Date().toISOString();
    testDb.prepare('INSERT INTO imports(source, status, count, started_at, finished_at) VALUES (?, ?, ?, ?, ?)').run('Overpass API', 'success', 1, importedAt, importedAt);
    testDb.prepare(`INSERT INTO points(id, osm_type, osm_id, name, location_text, latitude, longitude, community, type, state, source_type, source_name, source_url, source_id, source_date, verification_note, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('osm-node-test', 'node', 'test', 'Ponto de teste da fonte', 'Viana, Luanda', -9.04, 13.38, 'Viana', 'Ponto de água', 'NAO_VERIFICADO', 'public_source', 'OpenStreetMap / Overpass API', 'https://www.openstreetmap.org/node/test', 'node/test', importedAt, 'Registo de teste isolado.', importedAt, importedAt, importedAt);
    testDb.prepare(`INSERT INTO atms(id, source_type, source_name, source_id, source_url, attribution, bank_name, terminal_name, address, neighborhood, municipality, province, latitude, longitude, operational_status, cash_status, observed_at, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('atm-test-1', 'official', 'Fixture isolada de teste', 'fixture-1', null, 'Fixture apenas em base temporária de teste.', 'Banco de teste', 'Terminal de teste', 'Rua de teste', 'Bairro de teste', 'Luanda', 'Luanda', -9.04, 13.38, 'not_operational', 'available', importedAt, importedAt, importedAt, importedAt);
    const conflictInsert = testDb.prepare(`INSERT INTO atms(id, canonical_id, source_type, source_name, source_id, attribution, bank_name, terminal_name, address, neighborhood, municipality, province, latitude, longitude, operational_status, cash_status, observed_at, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    conflictInsert.run('atm-conflict-official', 'canonical-conflict', 'official', 'Fonte oficial A', 'fixture-a', 'Fixture apenas em base temporária de teste.', 'Banco divergente', 'Terminal conflituoso', 'Rua teste', 'Bairro teste', 'Luanda', 'Luanda', -9.05, 13.37, 'operational', 'available', importedAt, importedAt, importedAt, importedAt);
    conflictInsert.run('atm-conflict-partner', 'canonical-conflict', 'licensed_partner', 'Fonte autorizada B', 'fixture-b', 'Fixture apenas em base temporária de teste.', 'Banco divergente', 'Terminal conflituoso', 'Rua teste', 'Bairro teste', 'Luanda', 'Luanda', -9.05, 13.37, 'not_operational', 'empty', importedAt, importedAt, importedAt, importedAt);
    const staleObservedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    testDb.prepare(`INSERT INTO atms(id, source_type, source_name, source_id, attribution, bank_name, terminal_name, latitude, longitude, operational_status, cash_status, observed_at, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('atm-stale-1', 'official', 'Fonte antiga', 'fixture-stale', 'Fixture apenas em base temporária de teste.', 'Banco antigo', 'Terminal antigo', -9.06, 13.36, 'operational', 'available', staleObservedAt, importedAt, importedAt, importedAt);
    testDb.close();

    const sessionResponse = await request('/api/session'); assert.equal(sessionResponse.status, 200);
    const sessionPayload = await sessionResponse.json(); const csrf = sessionPayload.csrfToken; const csrfCookie = sessionResponse.headers.get('set-cookie')?.split(';')[0] || `aquaponto_csrf=${csrf}`; assert.ok(csrf);
    const routesResponse = await request('/manus-routes.json'); assert.equal(routesResponse.status, 200); const routes = await routesResponse.json(); assert.ok(routes.routes.some((route) => route.path === '/'));
    const atmResponse = await request('/api/atms?bank=Banco%20de%20teste&lat=-9&lon=13.4&radius=20'); assert.equal(atmResponse.status, 200); const atmPayload = await atmResponse.json(); assert.equal(atmPayload.meta.total, 1); assert.equal(atmPayload.atms[0].official.operational.status, 'not_operational'); assert.equal(atmPayload.atms[0].official.cash.status, 'available'); assert.ok(atmPayload.atms[0].distanceKm > 0);
    const conflictingAtmResponse = await request('/api/atms?q=Terminal%20conflituoso'); const conflictingAtmPayload = await conflictingAtmResponse.json(); assert.equal(conflictingAtmPayload.meta.total, 1); assert.equal(conflictingAtmPayload.atms[0].official.operational.status, 'unknown'); assert.equal(conflictingAtmPayload.atms[0].official.operational.conflict, true); assert.equal(conflictingAtmPayload.atms[0].official.cash.conflict, true);
    const contradictoryStatusFilter = await request('/api/atms?q=Terminal%20conflituoso&operational=operational'); assert.equal((await contradictoryStatusFilter.json()).meta.total, 0);
    const staleAtmResponse = await request('/api/atms?q=Terminal%20antigo'); const staleAtm = (await staleAtmResponse.json()).atms[0]; assert.equal(staleAtm.official.operational.status, 'unknown'); assert.equal(staleAtm.official.operational.lastRecordedStatus, 'operational'); assert.equal(staleAtm.official.operational.fresh, false);
    const invalidAtmFilter = await request('/api/atms?cash=money'); assert.equal(invalidAtmFilter.status, 400);
    const atmDetail = await request('/api/atms/atm-test-1'); assert.equal(atmDetail.status, 200); assert.equal((await atmDetail.json()).atm.source_name, 'Fixture isolada de teste');
    const missingAtmCsrf = await request('/api/atms/atm-test-1/reports', jsonOptions('POST', { category: 'cash', cashStatus: 'empty' }, undefined, csrfCookie)); assert.equal(missingAtmCsrf.status, 403);
    const firstAtmReport = await request('/api/atms/atm-test-1/reports', jsonOptions('POST', { category: 'cash', cashStatus: 'empty' }, csrf, csrfCookie)); assert.equal(firstAtmReport.status, 201); const firstAtmReportPayload = await firstAtmReport.json(); assert.equal(firstAtmReportPayload.validationStatus, 'pending'); assert.ok(firstAtmReportPayload.expiresAt);
    const secondAtmReport = await request('/api/atms/atm-test-1/reports', jsonOptions('POST', { category: 'cash', cashStatus: 'available' }, csrf, csrfCookie)); assert.equal(secondAtmReport.status, 201);
    const atmAfterReports = await request('/api/atms/atm-test-1'); const atmAfterReportsPayload = await atmAfterReports.json(); assert.equal(atmAfterReportsPayload.atm.official.cash.status, 'available'); assert.equal(atmAfterReportsPayload.atm.community.cash.divergent, true); assert.equal(atmAfterReportsPayload.atm.community.cash.count, 2); assert.equal(Object.hasOwn(atmAfterReportsPayload.atm.community.cash, 'ip'), false);
    const badAtmReport = await request('/api/atms/atm-test-1/reports', jsonOptions('POST', { category: 'cash', cashStatus: 'large_amount' }, csrf, csrfCookie)); assert.equal(badAtmReport.status, 400);
    const managementResponse = await request('/api/management/summary'); assert.equal(managementResponse.status, 401);
    assert.equal((await request('/api/management/atms/summary')).status, 401);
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
    const atmManagementSummary = await request('/api/management/atms/summary', { headers: { cookie: operatorCookie } }); assert.equal(atmManagementSummary.status, 200); assert.equal((await atmManagementSummary.json()).pendingReports, 2);
    const atmReportsList = await request('/api/management/atm-reports', { headers: { cookie: operatorCookie } }); const atmReportsListPayload = await atmReportsList.json(); assert.equal(atmReportsListPayload.reports.length, 2);
    const atmReportRow = atmReportsListPayload.reports.find((item) => item.reference === firstAtmReportPayload.reference);
    const reviewAtmReport = await request(`/api/management/atm-reports/${atmReportRow.id}`, jsonOptions('PATCH', { validationStatus: 'verified' }, csrf, operatorCookie)); assert.equal(reviewAtmReport.status, 200);
    const reviewedAtm = await request('/api/atms/atm-test-1'); assert.equal((await reviewedAtm.json()).atm.official.cash.status, 'available');
    const expiryDb = new Database(dbFile); expiryDb.prepare('UPDATE atm_reports SET expires_at = ? WHERE reference = ?').run(new Date(Date.now() - 1000).toISOString(), firstAtmReportPayload.reference); expiryDb.close();
    const expiredAtm = await request('/api/atms/atm-test-1'); const expiredAtmPayload = await expiredAtm.json(); assert.equal(expiredAtmPayload.atm.community.cash.count, 1); assert.equal(expiredAtmPayload.atm.community.cash.divergent, false);
    for (let i = 0; i < 3; i += 1) { const permittedAtmReport = await request('/api/atms/atm-test-1/reports', jsonOptions('POST', { category: 'cash', cashStatus: 'available' }, csrf, csrfCookie)); assert.equal(permittedAtmReport.status, 201); }
    const limitedAtmReport = await request('/api/atms/atm-test-1/reports', jsonOptions('POST', { category: 'cash', cashStatus: 'empty' }, csrf, csrfCookie)); assert.equal(limitedAtmReport.status, 429);
    const atmCountBeforeRejectedImport = (await (await request('/api/atms?limit=100')).json()).meta.allTotal;
    const invalidImportCsv = 'source_id,terminal_name,latitude,longitude\nnode/would-be-valid,Registo não aplicado,-8.84,13.29\nnode/invalid,Coordenada fora de Angola,0,0';
    const rejectedImport = await request('/api/management/atms/import', jsonOptions('POST', { sourceType: 'osm', sourceName: 'OpenStreetMap', attribution: '© OpenStreetMap contributors, ODbL 1.0', authorizationNote: '', format: 'csv', data: invalidImportCsv }, csrf, operatorCookie)); assert.equal(rejectedImport.status, 400); assert.equal((await rejectedImport.json()).rejected, 2); assert.equal((await (await request('/api/atms?limit=100')).json()).meta.allTotal, atmCountBeforeRejectedImport);
    const duplicateImportCsv = 'source_id,terminal_name,latitude,longitude\nnode/duplicate,Primeiro registo,-8.84,13.29\nnode/duplicate,Segundo registo,-8.85,13.30';
    const duplicateImport = await request('/api/management/atms/import', jsonOptions('POST', { sourceType: 'osm', sourceName: 'OpenStreetMap', attribution: '© OpenStreetMap contributors, ODbL 1.0', authorizationNote: '', format: 'csv', data: duplicateImportCsv }, csrf, operatorCookie)); assert.equal(duplicateImport.status, 400); assert.equal((await duplicateImport.json()).rejected, 2); assert.equal((await (await request('/api/atms?limit=100')).json()).meta.allTotal, atmCountBeforeRejectedImport);
    const importCsv = 'source_id,terminal_name,latitude,longitude,municipality,province\nnode/test-import,Caixa OSM de teste,-8.84,13.29,Luanda,Luanda';
    const atmImport = await request('/api/management/atms/import', jsonOptions('POST', { sourceType: 'osm', sourceName: 'OpenStreetMap', sourceUrl: 'https://www.openstreetmap.org/copyright', attribution: '© OpenStreetMap contributors, ODbL 1.0', authorizationNote: '', format: 'csv', data: importCsv }, csrf, operatorCookie)); assert.equal(atmImport.status, 201); assert.equal((await atmImport.json()).imported, 1);
    const importedAtm = await request('/api/atms?q=Luanda'); assert.equal(importedAtm.status, 200); const importedAtmRows = (await importedAtm.json()).atms; const osmFixture = importedAtmRows.find((item) => item.source_id === 'node/test-import'); assert.ok(osmFixture); assert.equal(osmFixture.official.operational.status, 'unknown'); assert.equal(osmFixture.official.cash.status, 'unknown');
    const rollbackSetup = new Database(dbFile); rollbackSetup.exec(`CREATE TRIGGER fail_atm_import_audit BEFORE INSERT ON audit_log WHEN NEW.action = 'IMPORT_ATMS' BEGIN SELECT RAISE(ABORT, 'simulated audit failure'); END;`); rollbackSetup.close();
    const rollbackImportCsv = 'source_id,terminal_name,latitude,longitude\nnode/rolled-back,Registo deve reverter,-8.84,13.29';
    const rolledBackImport = await request('/api/management/atms/import', jsonOptions('POST', { sourceType: 'osm', sourceName: 'OpenStreetMap', sourceUrl: 'https://www.openstreetmap.org/copyright', attribution: '© OpenStreetMap contributors, ODbL 1.0', authorizationNote: '', format: 'csv', data: rollbackImportCsv }, csrf, operatorCookie)); assert.equal(rolledBackImport.status, 500); const rollbackPayload = await rolledBackImport.json(); assert.equal(rollbackPayload.error, 'IMPORTACAO_FALHOU'); assert.equal(rollbackPayload.rejected, 1);
    const rollbackCheck = new Database(dbFile); assert.equal(rollbackCheck.prepare('SELECT COUNT(*) AS count FROM atms WHERE source_id = ?').get('node/rolled-back').count, 0); const failedImportRow = rollbackCheck.prepare("SELECT status, rejected_count FROM atm_imports WHERE status = 'error' ORDER BY id DESC LIMIT 1").get(); assert.equal(failedImportRow.rejected_count, 1); assert.equal(rollbackCheck.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'IMPORT_ATMS'").get().count, 1); rollbackCheck.exec('DROP TRIGGER fail_atm_import_audit'); rollbackCheck.close();

    const dbForReport = new Database(dbFile); const report = dbForReport.prepare('SELECT id, status FROM reports WHERE reference = ?').get(firstReference); dbForReport.close(); assert.equal(report.status, 'PENDENTE_DE_VERIFICACAO');
    const triage = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'EM_TRIAGEM', assignedTo: 'Técnico Teste', note: 'Triagem iniciada.' }, csrf, operatorCookie)); assert.equal(triage.status, 200);
    const forward = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'ENCAMINHADA', assignedTo: 'Técnico Teste', note: 'Encaminhada para visita.' }, csrf, operatorCookie)); assert.equal(forward.status, 200);
    const prematureResolve = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'RESOLVIDA', assignedTo: 'Técnico Teste', note: 'Sem intervenção.' }, csrf, operatorCookie)); assert.equal(prematureResolve.status, 400);
    const intervention = await request('/api/management/interventions', jsonOptions('POST', { reportId: report.id, technician: 'Técnico Teste', status: 'CONCLUIDA', startDate: '2026-11-19', endDate: '2026-11-19', description: 'Verificação técnica concluída.', result: 'Equipamento encaminhado para reparação.' }, csrf, operatorCookie)); assert.equal(intervention.status, 201);
    const resolved = await request(`/api/management/reports/${report.id}`, jsonOptions('PATCH', { status: 'RESOLVIDA', assignedTo: 'Técnico Teste', note: 'Resolvida após intervenção.' }, csrf, operatorCookie)); assert.equal(resolved.status, 200);

    const finalDb = new Database(dbFile); assert.equal(finalDb.prepare('SELECT status FROM reports WHERE id = ?').get(report.id).status, 'RESOLVIDA'); assert.ok(finalDb.prepare('SELECT COUNT(*) AS count FROM audit_log').get().count >= 3); finalDb.close();
    const pointsResponse = await request('/api/points?refresh=0'); assert.equal(pointsResponse.status, 200); const points = await pointsResponse.json(); assert.ok(Array.isArray(points.points)); assert.equal(points.points[0].source_type, 'public_source');
    console.log('Testes OK — health/persistência, headers, sessão/CSRF, rotas, filtros/proximidade ATM, estados independentes, relatos/divergências, revisão/importação, rate limit, gestão, intervenção e auditoria. Fixtures ATM existem apenas na base temporária do teste.');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => { if (child.exitCode !== null || child.signalCode !== null) resolve(); else child.once('exit', resolve); });
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${dbFile}${suffix}`, { force: true });
  }
})().catch((error) => { console.error(error); child.kill('SIGTERM'); process.exitCode = 1; });
