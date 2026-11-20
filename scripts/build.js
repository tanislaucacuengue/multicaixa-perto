const fs = require('fs');
const path = require('path');
const required = ['public/index.html', 'public/styles.css', 'public/app.js', 'public/manus-routes.json', 'server.js', 'api/index.js', 'package.json', '.env.example', 'README.md', 'TODO.md', 'docs/fontes-e-dados.md', 'docs/seguranca-e-limitacoes.md'];
for (const file of required) {
  const target = path.join(__dirname, '..', file);
  if (!fs.existsSync(target)) throw new Error(`Ficheiro obrigatório em falta: ${file}`);
  if (!fs.statSync(target).size) throw new Error(`Ficheiro vazio: ${file}`);
}
const routes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public/manus-routes.json'), 'utf8'));
if (!Array.isArray(routes.routes) || !routes.routes.some((route) => route.path === '/')) throw new Error('manus-routes.json sem rota inicial');
const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
for (const contract of ['CREATE TABLE IF NOT EXISTS atms', 'CREATE TABLE IF NOT EXISTS atm_reports', "app.get('/api/atms'", "app.get('/api/atms/:id'", "app.post('/api/atms/:id/reports'", "app.post('/api/management/atms/import'", 'temporaryProductionStorage']) {
  if (!source.includes(contract)) throw new Error(`Contrato ATM em falta no backend: ${contract}`);
}
const html = fs.readFileSync(path.join(__dirname, '..', 'public/index.html'), 'utf8');
if (!html.includes('Multicaixa Perto') || !html.includes('locationButton') || !html.includes('cashFilter') || !html.includes('OpenStreetMap contributors')) throw new Error('Interface sem pesquisa, privacidade ou atribuição de mapa.');
if (/pontos de água|potabilidade|fonte para beber/i.test(html)) throw new Error('A interface principal ainda apresenta vocabulário da aplicação de água.');
const client = fs.readFileSync(path.join(__dirname, '..', 'public/app.js'), 'utf8');
if (!html.includes('id="leafletLibrary" async') || !html.includes('id="mapStatus"') || !client.includes("leafletScript.addEventListener('load', initMap, { once: true })") || !client.includes("leafletScript.addEventListener('error', () => shell.classList.add('hidden'), { once: true })")) throw new Error('O mapa opcional bloqueia ou não tem fallback para a lista.');
console.log(`Build OK — ${required.length} ficheiros e contratos do localizador verificados.`);
