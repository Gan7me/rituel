/* Captures : accueil et séance en cours, thème sombre, pour contrôle visuel. */
const path = require('path'); const http = require('http'); const fs = require('fs'); const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..', 'public'); const PORT = 8795; const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const OUT = process.env.OUT || '/home/claude';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((req, r) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(PORT);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const prog = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'program.json'), 'utf8')); prog.generatedAt = prog.generatedAt || Date.now();
  const b = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] }); const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await pg.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await pg.setRequestInterception(true); pg.on('request', r => { if (/gstatic|googleapis/.test(r.url())) r.abort(); else r.continue(); });
  await pg.evaluateOnNewDocument((prog) => { localStorage.setItem('rituel.hadUser', '1'); localStorage.setItem('rituel.meta', JSON.stringify({ profile: { name: 'Ganème' }, program: prog, history: null, at: Date.now() })); window.firebase = { initializeApp: () => ({}), auth: Object.assign(() => ({ useDeviceLanguage() {}, onAuthStateChanged() {} }), {}), firestore: () => ({ settings() {}, enablePersistence: () => Promise.resolve(), collection: () => ({ doc: () => ({ collection: () => ({ onSnapshot: () => () => {} }) }) }) }), app: () => ({ functions: () => ({ httpsCallable: () => () => Promise.reject(new Error('offline')) }) }) }; }, prog);
  await pg.goto('http://localhost:' + PORT + '/', { waitUntil: 'load' }); await sleep(1600);
  await pg.screenshot({ path: OUT + '/shot-home.png' });
  await pg.evaluate(() => document.querySelector('.tabs button[data-tab=seance]').click()); await sleep(500);
  await pg.screenshot({ path: OUT + '/shot-seance.png' }); await pg.screenshot({ path: OUT + '/shot-seance-full.png', fullPage: true });
  await pg.evaluate(() => document.querySelector('.tabs button[data-tab=programme]').click()); await sleep(500);
  await pg.screenshot({ path: OUT + '/shot-prog.png' });
  await pg.evaluate(() => document.querySelector('.tabs button[data-tab=suivi]').click()); await sleep(500); await pg.screenshot({ path: OUT + '/shot-suivi.png' });
  await pg.evaluate(() => document.querySelector('.tabs button[data-tab=coach]').click()); await sleep(500); await pg.screenshot({ path: OUT + '/shot-coach.png' });
  await pg.evaluate(() => { window.PROFILE = window.PROFILE || null; openComposer(); }); await sleep(400); await pg.screenshot({ path: OUT + '/shot-cmp1.png' });
  await pg.evaluate(() => { document.querySelectorAll('.zc[data-z]').forEach(b => { if (['pectoraux','dos','biceps','quadriceps','hanches'].includes(b.dataset.z)) b.click(); }); }); await sleep(300); await pg.screenshot({ path: OUT + '/shot-cmp1b.png' });
  await pg.evaluate(() => document.querySelector('#cmpNext').click()); await sleep(300); await pg.screenshot({ path: OUT + '/shot-cmp2.png' });
  await pg.evaluate(() => { document.querySelector('.seg6 button[data-z=quadriceps][data-q=force]').click(); }); await sleep(200); await pg.evaluate(() => { document.querySelector('.seg6 button[data-z=hanches][data-q=souplesse]').click(); }); await sleep(200); await pg.evaluate(() => document.querySelector('#cmpNext').click()); await sleep(300); await pg.screenshot({ path: OUT + '/shot-cmp3.png' }); await pg.screenshot({ path: OUT + '/shot-cmp3-full.png', fullPage: true });
  await b.close(); srv.close();
})();
