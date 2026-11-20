const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

process.env.VERCEL = '1';
process.env.NODE_ENV = 'production';
process.env.DATA_DIR = path.join('/tmp', `aquaponto-vercel-test-${process.pid}`);
process.env.DATABASE_FILE = path.join(process.env.DATA_DIR, 'aquaponto.db');
process.env.AUTH_EMAIL = 'vercel-test@example.invalid';
process.env.AUTH_PASSWORD = 'only-for-isolated-test';
process.env.AUTH_NAME = 'Vercel storage test';
process.env.AUTH_ROLE = 'admin';

const { app, db: sqlite, DB_FILE: sqliteFile, temporaryProductionStorage } = require('../server');
(async () => {
  let server;
  try {
    assert.equal(sqliteFile, process.env.DATABASE_FILE);
    assert.equal(temporaryProductionStorage(), true);
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
      listener.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const healthResponse = await fetch(`${base}/api/health`);
    const health = await healthResponse.json();
    assert.equal(healthResponse.status, 200);
    assert.equal(health.database.mode, 'temporary');
    assert.equal(health.database.durable, false);
    assert.equal(health.database.communityReportsEnabled, false);
    const emptyAtmsResponse = await fetch(`${base}/api/atms`);
    const emptyAtms = await emptyAtmsResponse.json();
    assert.equal(emptyAtmsResponse.status, 200);
    assert.equal(emptyAtms.meta.allTotal, 0);
    assert.equal(emptyAtms.sourceStatus, 'empty');
    assert.match(emptyAtms.emptyMessage, /BNA/);

    const sessionResponse = await fetch(`${base}/api/session`);
    const session = await sessionResponse.json();
    const csrfCookie = sessionResponse.headers.get('set-cookie')?.split(';')[0];
    assert.ok(session.csrfToken && csrfCookie);
    const loginResponse = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: csrfCookie, 'x-csrf-token': session.csrfToken }, body: JSON.stringify({ email: process.env.AUTH_EMAIL, password: process.env.AUTH_PASSWORD }) });
    assert.equal(loginResponse.status, 200);
    const sessionCookie = loginResponse.headers.get('set-cookie')?.split(';')[0];
    const operatorCookie = `${csrfCookie}; ${sessionCookie}`;
    const csrfHeaders = { 'content-type': 'application/json', cookie: operatorCookie, 'x-csrf-token': session.csrfToken };

    const importedAt = new Date().toISOString();
    sqlite.prepare(`INSERT INTO atms(id, source_type, source_name, source_id, attribution, terminal_name, latitude, longitude, imported_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('atm-vercel-storage-test', 'official', 'Fixture isolada', 'vercel-test', 'Apenas fixture de teste.', 'ATM de teste', -8.8, 13.2, importedAt, importedAt, importedAt);
    const atmReport = await fetch(`${base}/api/atms/atm-vercel-storage-test/reports`, { method: 'POST', headers: csrfHeaders, body: JSON.stringify({ category: 'cash', cashStatus: 'empty' }) });
    assert.equal(atmReport.status, 503);
    assert.equal((await atmReport.json()).error, 'ARMAZENAMENTO_NAO_DURAVEL');
    const atmImport = await fetch(`${base}/api/management/atms/import`, { method: 'POST', headers: csrfHeaders, body: JSON.stringify({ sourceType: 'osm', sourceName: 'Fixture', attribution: 'Teste isolado', format: 'csv', data: 'source_id,latitude,longitude\ntest,-8.8,13.2' }) });
    assert.equal(atmImport.status, 503);
    const legacyReports = await fetch(`${base}/api/reports`, { method: 'POST', headers: csrfHeaders, body: JSON.stringify({ pointId: 'legacy-test', category: 'OUTRO', description: 'Pedido de teste não deve persistir.', contact: '' }) });
    assert.equal(legacyReports.status, 503);
    const legacyPoints = await fetch(`${base}/api/points?refresh=1`);
    assert.equal(legacyPoints.status, 200);
    assert.equal((await legacyPoints.json()).source.mode, 'legacy-read-only');
    console.log('Teste OK — modo Vercel temporário validado por HTTP: health declara leitura, relatos/importações recebem 503 e a rota legada não importa automaticamente. Base e sessão são fixtures isoladas.');
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    sqlite.close();
    fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
