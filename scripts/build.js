const fs = require('fs');
const path = require('path');
const required = ['public/index.html', 'public/styles.css', 'public/app.js', 'public/manus-routes.json', 'server.js', 'package.json', '.env.example', 'README.md'];
for (const file of required) {
  const target = path.join(__dirname, '..', file);
  if (!fs.existsSync(target)) throw new Error(`Ficheiro obrigatório em falta: ${file}`);
  if (!fs.statSync(target).size) throw new Error(`Ficheiro vazio: ${file}`);
}
const routes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public/manus-routes.json'), 'utf8'));
if (!Array.isArray(routes.routes) || !routes.routes.some((route) => route.path === '/')) throw new Error('manus-routes.json sem rota inicial');
const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
if (!source.includes('overpass-api.de') || !source.includes("source_type = 'public_source'")) throw new Error('Fonte pública não encontrada no backend');
console.log(`Build OK — ${required.length} ficheiros verificados.`);
