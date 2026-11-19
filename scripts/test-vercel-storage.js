const assert = require('node:assert/strict');
const path = require('node:path');

process.env.VERCEL = '1';
delete process.env.DATA_DIR;
delete process.env.DATABASE_FILE;

const { DB_FILE: ficheiroSqlite, db: baseSqlite } = require('../server');
assert.equal(ficheiroSqlite, path.join('/tmp', 'aquaponto', 'aquaponto.db'));
baseSqlite.close();

console.log('Teste OK — o SQLite da função Vercel usa /tmp/aquaponto.');
