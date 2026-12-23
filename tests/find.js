// Recherche de motifs dans le client (numéros de ligne + extrait), sans afficher d'adresse e-mail.
const fs = require('fs'); const path = require('path');
const t = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8').split('\n');
const width = Number(process.env.W || 160);
process.argv.slice(2).forEach(p => {
  const re = new RegExp(p);
  const hits = t.map((l, i) => re.test(l) ? (i + 1) + ': ' + l.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<mail>').slice(0, width) : null).filter(Boolean);
  console.log('## ' + p + ' (' + hits.length + ')'); hits.slice(0, Number(process.env.N || 12)).forEach(h => console.log(h));
});
