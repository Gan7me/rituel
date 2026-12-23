/* Tests de bout en bout — Rituel.
   Lance l'app dans Chromium sans tête avec un Firebase simulé (aucun réseau, aucun coût),
   parcourt les écrans critiques et échoue à la première erreur JS ou à la première assertion fausse.
   Usage : node tests/e2e.js  (nécessite puppeteer-core et un Chromium ; voir README). */
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..', 'public');
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const PORT = 8791;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, r) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
    });
    srv.listen(PORT, () => res(srv));
  });
}

// Firebase simulé : auth, Firestore (meta, coach, logs…), fonctions.
function stub() {
  let metaCb = null, coachCb = null;
  window.__setMeta = (docs) => metaCb && metaCb({ docs: docs.map(d => ({ id: d.id, data: () => d.data })), docChanges: () => docs.map(d => ({ type: 'modified', doc: { id: d.id, data: () => d.data } })), metadata: { fromCache: false } });
  window.__setCoach = (docs) => coachCb && coachCb({ docs: docs.map(d => ({ id: d.id, data: () => d.data })) });
  window.__writes = [];
  // Écho Firestore : chaque écriture dans une collection écoutée revient par le listener, comme en vrai (copie, pas la même référence).
  const listeners = {}; let echo = false; window.__echo = (on) => { echo = on; };
  window.__pushDoc = (name, id, data) => { const cb = listeners[name]; if (cb) cb({ docChanges: () => [{ type: 'modified', doc: { id, data: () => JSON.parse(JSON.stringify(data)) } }], docs: [], metadata: {} }); };
  const docObj = (name, id) => ({ get: async () => ({ exists: false }), set: async (d) => { window.__writes.push({ name, id, d }); if (echo) setTimeout(() => window.__pushDoc(name, id, d), 10); }, delete: async () => {}, collection: (n) => colObj(n) });
  const colObj = (n) => ({ onSnapshot: (a, b) => { const cb = typeof a === 'function' ? a : b; /* onSnapshot(options, cb) comme le vrai Firestore */ if (n === 'coach') coachCb = cb; if (n === 'meta') { metaCb = cb; cb({ docs: [], docChanges: () => [], metadata: { fromCache: false } }); return () => {}; } listeners[n] = cb; cb({ docChanges: () => [], docs: [], metadata: {} }); return () => {}; }, orderBy() { return this; }, limit() { return this; }, where() { return this; }, doc: (id) => docObj(n, id) });
  window.firebase = {
    initializeApp: () => ({}),
    auth: Object.assign(() => ({ useDeviceLanguage() {}, getRedirectResult: () => Promise.resolve(), onAuthStateChanged: (cb) => { window.__auth = cb; setTimeout(() => cb(location.search.includes('noauth') ? null : { uid: 'u1', displayName: 'Test', email: 'test@nexisafe.com', emailVerified: true, providerData: [{ providerId: 'password' }] }), 30); }, signOut: async () => {}, signInWithEmailAndPassword: async () => { throw { code: 'auth/invalid-credential' }; }, createUserWithEmailAndPassword: async () => ({ user: { updateProfile: async () => {}, sendEmailVerification: async () => {} } }), sendPasswordResetEmail: async () => {} }), {}),
    firestore: () => ({ settings() {}, enablePersistence: () => Promise.resolve(), collection: () => ({ doc: () => ({ collection: (n) => colObj(n) }) }) }),
    app: () => ({ functions: () => ({ httpsCallable: (name) => async (p) => { window.__calls = (window.__calls || []).concat([{ name, p }]); await new Promise(r => setTimeout(r, 120)); return { data: { text: 'Réponse du coach.' } }; } }) })
  };
}

let failures = 0; const errors = [];
function assert(cond, msg) { if (!cond) { failures++; console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = await serve();
  const b = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-gpu'], headless: true });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
  p.on('error', e => console.log('  ! page crash : ' + e.message));
  p.on('dialog', d => { console.log('  ! dialogue : ' + d.message()); d.accept(); });
  p.on('pageerror', e => { errors.push(e.message); console.log('  ! erreur JS : ' + e.message); });
  await p.evaluateOnNewDocument(stub);
  // Pas de service worker pendant le test : son activation recharge la page (controllerchange) et casse les handles Puppeteer.
  await p.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { value: { register: () => new Promise(() => {}), getRegistration: async () => null, addEventListener() {}, controller: null }, configurable: true }); } catch (e) {} });
  // Photos de démonstration : image locale (data URL) pour ne pas dépendre du réseau.
  await p.evaluateOnNewDocument(() => { window.__DEMO_BASE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==#'; });
  const prog = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'program.json'), 'utf8'));
  const base = `http://localhost:${PORT}/index.html`;

  console.log('Accueil');
  await p.goto(base + '?noauth=1', { waitUntil: 'networkidle0' }); await sleep(1000); // écran de démarrage animé (0,9 s) avant toute interaction
  assert(await p.$('.gate .logo'), 'logo affiché');
  assert(await p.$('input[name=email]') && await p.$('input[name=password]'), 'formulaire de connexion');
  await p.type('input[name=email]', 'a@b.fr'); await p.type('input[name=password]', '12345678'); await p.click('#authForm button[type=submit]'); await sleep(200);
  assert((await p.$eval('#authMsg', e => e.textContent)).includes('incorrect'), 'erreur de connexion lisible');
  await p.click('[data-mode=signup]'); await sleep(100);
  assert(await p.$('input[name=name]'), 'écran de création de compte');

  console.log('Onboarding');
  await p.goto(base, { waitUntil: 'networkidle0' }); await sleep(200);
  assert(await p.$('#ivForm') && (await p.$$('.ivopt[data-f=activity]')).length === 3, 'entretien : écran 1 (identité, journées en dehors du sport)');
  await p.evaluate(() => { const i = document.querySelector('input[name=name]'); i.value = 'Léo'; }); await p.type('input[name=age]', '19'); await p.type('input[name=height]', '180'); await p.type('input[name=weight]', '72');
  await p.click('#ivNext'); await sleep(120);
  await p.click('#ivNext'); await sleep(120);
  assert(await p.$('.ivcard[data-f=goalMain]'), 'objectif obligatoire : reste à l\'écran 2');
  await p.evaluate(() => document.querySelector('.ivcard[data-v=masse]').click()); await p.click('#ivNext'); await sleep(120);
  await p.click('#ivNext'); await sleep(120); // second objectif facultatif
  await p.evaluate(() => { document.querySelector('.ivopt[data-f=years][data-v="2"]').click(); const set = (sel, v) => { const i = document.querySelector(sel); i.value = v; i.dispatchEvent(new Event('change')); }; set('[data-perf="pullups"]', '8'); set('[data-perf="squat.w"]', '90'); set('[data-perf="squat.r"]', '5'); }); await sleep(50);
  assert((await p.$eval('#ivLevelSay', e => e.textContent)).includes('intermédiaire'), 'niveau déduit des chiffres (8 tractions, squat 90 × 5 à 78 kg = intermédiaire)');
  await p.evaluate(() => { const set = (sel, v) => { const i = document.querySelector(sel); i.value = v; i.dispatchEvent(new Event('change')); }; set('[data-perf="pullups"]', '35'); set('[data-perf="squat.w"]', '140'); set('[data-perf="squat.r"]', '5'); set('[data-perf="deadlift.w"]', '180'); set('[data-perf="deadlift.r"]', '3'); }); await sleep(50);
  assert((await p.$eval('#ivLevelSay', e => e.textContent)).includes('avancé') && (await p.$eval('#ivLevelSay', e => e.textContent)).includes('35 tractions'), 'niveau avancé reconnu (35 tractions, squat 140 × 5, soulevé 180 × 3) et dit à l\'athlète');
  await p.evaluate(() => { const set = (sel, v) => { const i = document.querySelector(sel); i.value = v; i.dispatchEvent(new Event('change')); }; set('[data-perf="pullups"]', '8'); set('[data-perf="squat.w"]', '90'); set('[data-perf="deadlift.w"]', ''); set('[data-perf="deadlift.r"]', ''); }); await sleep(50);
  await p.click('#ivNext'); await sleep(120);
  await p.evaluate(() => document.querySelector('.ivcard[data-f=place][data-v=salle]').click()); await sleep(50);
  await p.evaluate(() => { ['machines','poulies','barres','halteres'].forEach(v => document.querySelector('.ivchip[data-f=gymGear][data-v=' + v + ']').click()); }); await p.click('#ivNext'); await sleep(120);
  await p.evaluate(() => { [0, 2, 4, 5].forEach(k => document.querySelector('.ivday[data-v="' + k + '"]').click()); document.querySelector('.ivopt[data-f=minutes][data-v="60"]').click(); }); await p.click('#ivNext'); await sleep(120);
  assert((await p.$$('.ivse')).length === 4, 'aperçu de la semaine : 4 séances pour 4 jours');
  await p.click('#ivNext'); await sleep(120);
  await p.evaluate(() => document.querySelector('.ivchip[data-f=zones][data-v=genou]').click()); await sleep(50);
  await p.click('#ivNext'); await sleep(120);
  assert(await p.$('.ivopt[data-f="zoneSev.genou"]'), 'gravité obligatoire pour une zone cochée');
  await p.evaluate(() => document.querySelector('.ivopt[data-f="zoneSev.genou"][data-v=douleur]').click()); await p.click('#ivNext'); await sleep(120);
  await p.evaluate(() => document.querySelector('.ivchip[data-f=refuse][data-v=cardio]').click()); await p.click('#ivNext'); await sleep(120);
  assert(await p.$('#adjLower') && await p.$('#adjWantQ'), 'écran réglages : répartition, abdos en fin, exercices voulus ou évités');
  await p.evaluate(() => { document.querySelector('#adjCore').click(); document.querySelector('.stepper button[data-d="1"]').click(); }); await p.click('#ivNext'); await sleep(120);
  assert((await p.$eval('.ivrecap', e => e.textContent)).includes('Léo') && (await p.$eval('.ivrecap', e => e.textContent)).includes('genou'), 'fiche récapitulative');
  await p.click('#ivNext'); await sleep(300);
  const profWrite = await p.evaluate(() => window.__writes.find(w => w.name === 'meta' && w.id === 'profile'));
  if (!profWrite) console.log('   writes:', JSON.stringify(await p.evaluate(() => window.__writes)).slice(0, 300));
  assert(profWrite && profWrite.d.name === 'Léo' && profWrite.d.goals.includes('masse') && profWrite.d.level === 'intermediaire' && profWrite.d.days === 4 && profWrite.d.gear.includes('salle') && /genou/.test(profWrite.d.constraints) && profWrite.d.spec && profWrite.d.spec.zones[0].sev === 'douleur', 'profil enregistré : champs compatibles + fiche structurée');
  assert(profWrite && profWrite.d.spec && profWrite.d.spec.coreEnd === true && profWrite.d.spec.split && profWrite.d.spec.split.lower === 3 && profWrite.d.spec.split.upper === 1, 'réglages de séance enregistrés dans la fiche (3 bas / 1 haut, abdos en fin)');
  assert(await p.evaluate(() => { const t = Object.values(S.tests || {})[0]; return !!t && t.reps === 8 && t.source === 'entretien' && S.loads && S.loads.back_squat && S.loads.back_squat.kg > 0; }), 'chiffres de l\'entretien devenus références : test de tractions et charge habituelle de squat');
  await p.evaluate(() => { S.tests = {}; S.loads = {}; save(); }); // le reste du scénario part d'un journal vide
  assert(await p.$('#genBtn'), 'écran de génération');
  await p.click('#genBtn'); await sleep(50);
  assert(await p.evaluate(() => (window.__calls || []).some(c => c.p && c.p.mode === 'program')), 'génération demandée au coach');
  await p.evaluate(() => window.__setMeta([{ id: 'profile', data: { name: 'Léo' } }, { id: 'usage', data: { program: 1 } }])); await sleep(100);
  assert(await p.evaluate(() => !document.querySelector('#genWait').hidden && document.querySelector('#genBtn').hidden), 'écran d\'attente conservé quand le compteur d\'usage s\'écrit');

  console.log('Programme générique');
  await p.evaluate((pg) => { const g = JSON.parse(JSON.stringify(pg)); delete g.generatedAt; window.__setMeta([{ id: 'profile', data: { name: 'Test', level: 'confirme', weight: 69 } }, { id: 'program', data: g }]); }, prog); await sleep(300);
  assert(await p.evaluate(() => !PROGRAM_LOADED && !!document.querySelector('#genBtn')), 'copie d\'un programme de base : jamais affichée à un autre compte, écran de génération');
  console.log('Séance');
  await p.evaluate((pg) => window.__setMeta([{ id: 'profile', data: { name: 'Test', level: 'confirme', weight: 69 } }, { id: 'program', data: pg }]), prog);
  await sleep(300);
  console.log('Point du lundi');
  await p.evaluate(() => { S.homeFull = true; save(); renderHome(); }); // accueil complet pour ce scénario (l'accueil simple est testé plus bas)
  await p.click('.tabs button[data-tab="home"]'); await sleep(200);
  await p.evaluate(() => { const t = todayISO(); S.logs['seed'] = { date: t, session: PROGRAM.sessions[0].id, done: true, sets: {} }; renderHome(); }); await sleep(150);
  assert((await p.$$('.feelcard [data-feel]')).length === 3, 'accueil : ressenti de la semaine en trois gestes');
  await p.evaluate(() => document.querySelector('#ckMore').click()); await sleep(200);
  assert(await p.$('#sheet.on #checkin .ckscale[data-k=sleep]'), 'détail : point complet (sommeil, fatigue, courbatures, envie) dans un volet');
  await p.evaluate(() => hideSheet()); await sleep(150);
  await p.evaluate(() => document.querySelector('.feelcard [data-feel=low]').click()); await sleep(250);
  assert(await p.evaluate(() => { const c = Object.values(S.checkins || {})[0]; return !!c && c.readiness < 2.6 && c.mod && c.mod.sets === 0.8 && !document.querySelector('.feelcard'); }), 'fatigué → semaine allégée (−20 % de séries, RIR +1), carte refermée');
  await p.evaluate(() => { delete S.logs['seed']; });
  assert(await p.evaluate(() => { const ex = PROGRAM.sessions[0].exercises[0]; const wk = curWeek(); const W = WEEKS[wk - 1]; S.checkins[W.from] = Object.values(S.checkins)[0]; const r = rx(ex, wk); return r.sets < ex.sets + (ex.star && wk > 1 && wk < WEEKS.length ? 1 : 0) || r.weekMod; }), 'prescription de la semaine modulée par le point');
  await p.evaluate(() => { S.checkins = {}; save(); });
  await p.click('.tabs button[data-tab="seance"]'); await sleep(250);
  assert(await p.$('.dayrow [data-day=fatigue]'), 'séance : ressenti du jour en une ligne');
  const setsBefore = await p.$eval('.ex.cur .rx3 b', e => parseInt(e.textContent));
  await p.evaluate(() => document.querySelector('.dayrow [data-day=fatigue]').click()); await sleep(200);
  assert(await p.$eval('.ex.cur .rx3 b', e => parseInt(e.textContent)) === setsBefore - 1 && await p.$('.dayban'), 'adaptation du jour : fatigué → une série de moins, bandeau affiché');
  await p.evaluate(() => document.querySelector('.dayban [data-day=reset]').click()); await sleep(200);
  assert(await p.$eval('.ex.cur .rx3 b', e => parseInt(e.textContent)) === setsBefore, 'adaptation annulée : séance d\'origine');
  await p.evaluate(() => document.querySelector('.dayrow [data-day=ok]').click()); await sleep(150);
  await p.click('.tabs button[data-tab="home"]'); await sleep(250);
  console.log('Aujourd\'hui');
  assert(await p.evaluate(() => !document.querySelector('#tab-home').hidden && document.querySelector('#tab-home .hm-tname') && !!document.querySelector('#homeStart, #homeOpen') && document.querySelectorAll('#tab-home .hm-stats b').length >= 2 && !!document.querySelector('#homeBody')), 'accueil : séance du jour en grand, deux repères, silhouette, bouton');
  assert((await p.$$('.dots .dot')).length === 7, 'accueil : 7 pastilles de la semaine');
  assert((await p.$$('#tab-home .card')).length <= 3 && !(await p.$('#tab-home .howto')), 'accueil épuré : trois cartes au plus, pas de mode d\'emploi');
  await p.evaluate(() => document.querySelector('#homeStart').click()); await sleep(250);
  assert(await p.evaluate(() => document.body.classList.contains('focus') && !document.querySelector('#tab-seance').hidden), 'Démarrer ouvre le mode séance plein écran');
  assert(await p.$('.fhead .fprog'), 'en-tête plein écran avec progression');
  assert(await p.evaluate(() => getComputedStyle(document.querySelector('.tabs')).display === 'none'), 'barre d\'onglets masquée en plein écran');
  await p.evaluate(() => document.querySelector('.fnav [data-open]').click()); await sleep(200);
  assert(await p.evaluate(() => document.querySelector('.ex.cur').dataset.ex !== document.querySelectorAll('.exrow')[0]?.dataset.open), 'navigation exercice suivant');
  await p.click('#fExit'); await sleep(200);
  assert(await p.evaluate(() => !document.body.classList.contains('focus')), 'sortie du mode plein écran');
  await p.evaluate(() => { S.openEx = null; });
  assert(await p.$('#seDays'), 'bouton changer de séance');
  await p.click("#seDays"); await sleep(150); await p.click(".days button[data-s=\"jambesA\"]"); await sleep(200);
  assert((await p.$$('.ex.cur')).length === 1, 'un seul exercice déplié');
  const rows = (await p.$$('.exrow')).length; assert(rows >= 4, 'autres exercices en lignes compactes (' + rows + ')');
  await p.evaluate(() => document.querySelector('.ex.cur input[data-f="w"][data-i="0"]').scrollIntoView({ block: 'center' }));
  await p.click('.ex.cur [data-step="2.5"][data-i="0"]'); await p.click('.ex.cur [data-step="2.5"][data-i="0"]');
  assert(await p.$eval('.ex.cur input[data-f="w"][data-i="0"]', e => e.value) === '5', 'bouton + ajoute 2,5 kg');
  await p.type('.ex.cur input[data-f="r"][data-i="0"]', '8');
  await p.click('.ex.cur [data-rir="1"][data-i="0"]');
  await p.click('.ex.cur .go[data-i="0"]'); await sleep(300);
  assert(await p.$('.timer.on'), 'chrono lancé');
  assert(await p.$('.ex.cur .go[data-i="0"].done'), 'série cochée');
  const set0 = await p.evaluate(() => { const l = Object.values(JSON.parse(localStorage.getItem('rituel.v1')).logs).find(x => x.session === 'jambesA'); return l && l.sets['jambesA-1'] && l.sets['jambesA-1'][0]; });
  assert(set0 && set0.w === 5 && set0.r === 8 && set0.rir === 1 && set0.done, 'série enregistrée (kg, reps, ressenti)');
  assert(await p.evaluate(() => window.__writes.some(w => w.name === 'logs')), 'séance envoyée au cloud');
  await p.click('.ex.cur [data-menu]'); await sleep(250);
  assert(await p.$('#sheet.on'), 'menu ⋯ ouvert');
  await p.click('#sheet [data-act="skip"]'); await sleep(250);
  assert(await p.evaluate(() => document.querySelector('.ex.cur').dataset.ex !== 'jambesA-1'), 'exercice sauté, le suivant devient courant');
  await p.click('.exrow[data-open="jambesA-1"]'); await sleep(200);
  assert(await p.evaluate(() => document.querySelector('.ex.cur').dataset.ex === 'jambesA-1'), 'réouverture d\'un exercice');
  await p.click('.ex.cur [data-lex="ressenti"]'); await sleep(200);
  assert((await p.$eval('#sheet .sheet-body', e => e.textContent)).includes('facile'), 'lexique du ressenti');
  await p.click('#sheet .sheet-bg'); await sleep(200);
  await p.evaluate(() => document.querySelector('#endBtn').click()); await sleep(400);
  assert(await p.evaluate(() => !!document.querySelector('.unlock.summary.on') && document.querySelectorAll('.sstats div').length === 3 && /\+\d+ XP/.test(document.querySelector('.sxp b').textContent)), 'écran de fin de séance : chiffres et XP');
  await p.evaluate(() => document.querySelector('#uKai').click()); await sleep(600);
  assert(await p.evaluate(() => !document.querySelector('.unlock.summary') && (window.__calls || []).some(c => c.p && c.p.mode === 'analyse')), 'analyse lancée depuis l\'écran de fin');
  assert(await p.evaluate(() => document.querySelector('.tabs button[data-tab="coach"]').getAttribute('aria-selected') === 'true'), 'bascule sur Coach');

  console.log('Coach');
  await p.evaluate(() => window.__setCoach([
    { id: 'a1', data: { title: 'Jambes A · S1', createdAt: Date.now(), analysis: 'Verdict court.', exercises: [{ exId: 'jambesA-1', name: 'Pendulum squat', done: '4×5 à 80 kg', read: 'ok', status: 'up' }], adjustments: [{ exId: 'jambesA-1', name: 'Pendulum squat', change: '4 × 6-8 à 82,5 kg', reason: 'x', load: 82.5 }], nextFocus: 'Pousser.' } },
    { id: 'week-1', data: { type: 'bilan', title: 'Bilan S1', createdAt: Date.now() - 1000, analysis: 'Semaine correcte.', highlights: [{ label: 'Séances', value: '3/4', status: 'ok' }], nextWeek: 'RIR 2.', alerts: [] } },
    { id: 'n1', data: { type: 'nudge', title: 'Trois jours sans séance', createdAt: Date.now() - 2000, analysis: 'Reprends.' } }
  ])); await sleep(200);
  assert((await p.$$('.exc')).length === 1, 'fiche exercice de l\'analyse');
  assert(await p.$('.ana.bilan .hl'), 'bilan hebdomadaire avec repères');
  assert(await p.$('.ana.nudge'), 'relance affichée');
  await p.evaluate(() => document.querySelector('[data-apply="a1"]').click()); await sleep(200);
  assert(await p.evaluate(() => window.__writes.some(w => w.name === 'overrides' && w.id === 'jambesA')), 'ajustements appliqués');
  assert(await p.$('.kact') && await p.$('.ksec'), 'coach : action du moment et sections');
  assert(await p.evaluate(() => document.querySelector('.chead h2').textContent === COACH_NAME && !!document.querySelector('.chead .cav')), 'coach : identité (nom + avatar)');
  await p.evaluate(() => startJob('test', ['a', 'b'], 2000)); await sleep(300);
  assert(await p.evaluate(() => document.querySelector('#jobbar.on .cav.busy') && document.querySelector('#jobFill').style.width !== ''), 'barre de travail visible avec progression');
  await p.evaluate(() => endJob(true, 'ok')); await sleep(100);
  assert(await p.evaluate(() => !!document.querySelector('#jobbar .cav.ok')), 'barre de travail : état terminé');
  assert((await p.$$('.exc.hasimg .dthumb img')).length >= 1, 'coach : photo du mouvement dans l\'analyse');
  assert(await p.$('.ana .anaf [data-detail]') && await p.$('.ana .anaf [data-apply]'), 'analyse : lire la suite et appliquer les charges');
  await p.evaluate(() => document.querySelector('.ana .anaf [data-detail]').click()); await sleep(200);
  assert(await p.$('#sheet.on .exl'), 'détail de l\'analyse en feuille');
  await p.evaluate(() => hideSheet()); await sleep(150);
  await p.evaluate(() => document.querySelector('#chatNew').click()); await sleep(250);
  assert(await p.evaluate(() => COACH.view === 'chat' && !!document.querySelector('.kask #askInput') && document.body.classList.contains('chatmode') && getComputedStyle(document.querySelector('.tabs')).display === 'none'), 'conversation plein écran, barre d\'onglets masquée');
  assert((await p.$$('.ksug .chip2')).length === 3, 'suggestions de départ');
  await p.evaluate(() => window.__echo(true));
  await p.type('#askInput', 'Question ?'); await p.click('#askForm button[type=submit]'); await sleep(400);
  assert((await p.$$('.kchat .msg')).length === 2, 'chat : question et réponse affichées malgré l\'écho Firestore');
  await p.type('#askInput', 'Deuxième ?'); await p.click('#askForm button[type=submit]'); await sleep(400);
  assert((await p.$$('.kchat .msg')).length === 4, 'chat : deuxième échange conservé (4 messages)');
  await p.evaluate(() => window.__echo(false));
  assert(await p.evaluate(() => Object.values(S.chats).filter(t => t.messages.length).length === 1 && window.__writes.some(w => w.name === 'chats')), 'conversation enregistrée et synchronisée');
  await p.click('#kMenu'); await sleep(200); await p.evaluate(() => document.querySelector('#sheet [data-act="list"]').click()); await sleep(200);
  assert(await p.evaluate(() => COACH.view === 'chats') && (await p.$$('.krow-w')).length === 1, 'liste des conversations');
  await p.evaluate(() => { window.confirm = () => true; document.querySelector('[data-del-thread]').click(); }); await sleep(200);
  assert(await p.evaluate(() => Object.values(S.chats).filter(t => t.messages.length).length === 0), 'conversation supprimée');
  await p.evaluate(() => { COACH.view = 'home'; renderCoach(); }); await sleep(100);
  await p.click('.tabs button[data-tab="seance"]'); await sleep(200);
  assert(await p.$('.ex.cur .dhero img'), 'séance : illustration en tête de l\'exercice en cours');
  await p.evaluate(() => document.querySelector('.ex.cur .dhero').click()); await sleep(400);
  assert(await p.$('#sheet.on #dplay') && (await p.$$('#sheet.on .tabs2 button')).length >= 2 && (await p.$$('#sheet.on .pts[data-tab=exec] li')).length >= 1, 'fiche : illustration animée, onglets Exécution / Pourquoi / Cible en points');
  if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + '/fiche.png', fullPage: false });
  await p.evaluate(() => document.querySelectorAll('#sheet.on .tabs2 button')[1].click()); await sleep(100);
  assert(await p.evaluate(() => document.querySelector('#sheet.on .pts[data-tab=exec]').hidden && !document.querySelector('#sheet.on .pts:not([hidden])').hidden), 'fiche : changement d\'onglet');
  assert(await p.$('#sheet.on .mmap .m.p'), 'carte musculaire avec muscle cible');
  await p.evaluate(() => hideSheet()); await sleep(200);

  console.log('Suivi, Programme, Réglages');
  await p.click('.tabs button[data-tab="suivi"]'); await sleep(200);
  assert((await p.$$('.rings .ring3')).length === 3 && (await p.$$('.trends .tr')).length === 3, 'progrès : trois anneaux et 3 tendances');
  await p.click('.seg [data-view="force"]'); await sleep(200);
  assert((await p.$$('.chip2')).length >= 4 && await p.$('.spark2'), 'progrès : force par exercice avec courbe');
  await p.click('.seg [data-view="corps"]'); await sleep(200);
  await p.click('[data-bw="0.1"]'); await p.click('#bwAdd'); await sleep(200);
  assert(await p.evaluate(() => window.__writes.some(w => w.name === 'bw')), 'pesée enregistrée');
  await p.click('.seg [data-view="journal"]'); await sleep(200);
  assert((await p.$$('.jrow')).length >= 1, 'journal en cartes');
  await p.evaluate(() => document.querySelector('.jrow').click()); await sleep(250);
  assert(await p.$('#sheet.on .hl2'), 'détail de séance en feuille');
  await p.evaluate(() => hideSheet()); await sleep(150);
  await p.click('.tabs button[data-tab="programme"]'); await sleep(200);
  assert((await p.$$('.pses')).length >= 4, 'programme listé en cartes');
  assert((await p.$$('.pses.is-open .prow')).length >= 3, 'séance du jour dépliée');
  await p.evaluate(() => document.querySelector('.pses:not(.is-open) [data-toggle]').click()); await sleep(100);
  assert((await p.$$('.pses.is-open')).length === 1, 'une seule séance dépliée à la fois');
  assert(await p.evaluate(() => { const el = document.querySelector('#tab-programme .cyc .prom'); return !!el && el.textContent.includes('+2 kg'); }), 'programme : promesse en un chiffre dans la carte du cycle');
  await p.evaluate(() => document.querySelector('#cycBtn').click()); await sleep(250);
  assert(await p.evaluate(() => { const d = document.querySelector('#sheet.on .doc'); return !!d && d.querySelector('.promise') && d.textContent.includes('Ta promesse') && !!d.querySelector('.recov') && /Marche 30 min|Cardio facile/.test(d.textContent); }), 'lire le cycle : promesse détaillée, récupération, nutrition derrière un tap');
  await p.evaluate(() => hideSheet()); await sleep(150);
  await p.evaluate(() => document.querySelector('[data-wk="3"]').click()); await sleep(150);
  assert(await p.evaluate(() => document.querySelector('[data-wk="3"]').getAttribute('aria-pressed') === 'true' && !!document.querySelector('#wkAuto') && curWeek() === 3), 'semaine 3 activée depuis Programme');
  await p.click('.tabs button[data-tab="seance"]'); await sleep(200);
  assert(await p.evaluate(() => document.querySelector('#wkChip').textContent.includes('Semaine 3')), 'la séance suit la semaine choisie');
  await p.evaluate(() => document.querySelector('#wkChip').click()); await sleep(150);
  assert(await p.evaluate(() => document.querySelectorAll('[data-pick]').length === WEEKS.length), 'sélecteur de semaine depuis la séance');
  await p.evaluate(() => document.querySelector('#wkAutoBtn').click()); await sleep(200);
  assert(await p.evaluate(() => !S.weekOverride), 'retour au calcul automatique');
  await p.click('.tabs button[data-tab="programme"]'); await sleep(200);
  await p.click('#settingsBtn'); await sleep(200);
  assert(await p.evaluate(() => !document.querySelector('#tab-reglages').hidden), 'réglages via l\'avatar');
  console.log('Abonnement');
  await p.evaluate(() => document.querySelector('#planCard').click()); await sleep(300);
  assert(await p.evaluate(() => !!document.querySelector('.premium.on') && document.querySelectorAll('.pplan').length === 2 && !!document.querySelector('.pplan.sel[data-period="yearly"]') && !!document.querySelector('#plCta') && document.querySelectorAll('.ben').length === 4 && document.querySelectorAll('.cmp .c3').length >= 8), 'navigateur : page Premium (bénéfices, deux formules, annuel présélectionné, appel à l\'action)');
  await p.evaluate(() => { NATIVE = true; BILLING.available = true; BILLING.packages = [{ id: '$rc_annual', type: 'ANNUAL', price: '59,99 €', period: 'P1Y', priceAmount: 59.99, currency: 'EUR' }, { id: '$rc_monthly', type: 'MONTHLY', price: '9,99 €', period: 'P1M' }]; renderOffers(); }); await sleep(150);
  assert(await p.evaluate(() => document.querySelector('.pplan[data-period="yearly"] b').textContent === '59,99 €' && /5,00/.test(document.querySelector('.pplan[data-period="yearly"] small').textContent) && document.querySelector('#plPrice').textContent.includes('59,99')), 'app : prix réels, annuel avec prix par mois, total affiché sous le bouton');
  await p.evaluate(() => { window.__native = []; window.ReactNativeWebView = { postMessage: (m) => window.__native.push(JSON.parse(m)) }; document.querySelector('.pplan[data-period="monthly"]').click(); document.querySelector('#plCta').click(); });
  assert(await p.evaluate(() => window.__native.some(m => m.type === 'purchase' && m.packageId === '$rc_monthly')), 'achat de la formule choisie demandé à la coquille');
  await p.evaluate(() => onPurchaseResult({ ok: true, premium: true })); await sleep(300);
  assert(await p.evaluate(() => !document.querySelector('.premium') && document.querySelector('#planRow').textContent.includes('Premium')), 'achat confirmé : page fermée, forfait Premium affiché');
  await p.evaluate(() => document.querySelector('#planRow').click()); await sleep(300);
  assert(await p.evaluate(() => !!document.querySelector('.premium.on .phead.prem') && document.querySelectorAll('.qrow').length === 4), 'page Abonnement Premium : forfait et jauges du mois');
  await p.evaluate(() => document.querySelector('#plClose').click()); await sleep(300);
  await p.evaluate(() => { NATIVE = false; BILLING.premium = false; });
  console.log('Apple Santé');
  await p.evaluate(() => { NATIVE = true; window.__native = []; window.ReactNativeWebView = { postMessage: (m) => window.__native.push(JSON.parse(m)) }; S.bw['2026-09-20'] = { date: '2026-09-20', kg: 70.2, updatedAt: 1 }; onHealthResult({ action: 'authorize', ok: true, available: true }); });
  assert(await p.evaluate(() => S.health === true && window.__native.some(m => m.type === 'health' && m.action === 'readWeight')), 'autorisation → lecture du poids demandée');
  await p.evaluate(() => onHealthResult({ action: 'readWeight', ok: true, available: true, samples: [{ date: '2026-09-21', kg: 69.4 }, { date: '2026-09-20', kg: 71 }] })); await sleep(100);
  assert(await p.evaluate(() => S.bw['2026-09-21'] && S.bw['2026-09-21'].source === 'health' && S.bw['2026-09-20'].kg === 70.2), 'pesées importées, la saisie manuelle garde la priorité');
  await p.evaluate(() => { const l = Object.values(S.logs).find(x => Object.values(x.sets || {}).flat().some(s => s && s.done && s.t)); healthExportSession(l); });
  assert(await p.evaluate(() => window.__native.some(m => m.type === 'health' && m.action === 'writeWorkout' && m.workout.title.startsWith('Rituel'))), 'séance exportée comme entraînement');
  await p.evaluate(() => { NATIVE = false; S.health = false; });
  assert((await p.$$('.grp')).length >= 3 && !!(await p.$('.phero.prof .pstats')), 'profil en tête avec stats, réglages en groupes');
  await p.evaluate(() => document.querySelector('#themeSeg [data-theme="dark"]').click()); await sleep(100);
  assert(await p.evaluate(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(11, 13, 16)'), 'apparence sombre forcée depuis Profil');
  await p.evaluate(() => document.querySelector('#themeSeg [data-theme="auto"]').click()); await sleep(100);
  assert(await p.evaluate(() => !document.documentElement.dataset.theme), 'apparence auto rétablie');
  await p.evaluate(() => document.querySelector('#profAvatar').click()); await sleep(300);
  assert(await p.evaluate(() => !!document.querySelector('.trophies.on') && document.querySelectorAll('.lrow').length === RANKS.length && !!document.querySelector('.lrow.now') && document.querySelectorAll('.xprules div').length === 5), 'écran Trophées : échelle des 8 rangs, rang actuel, règles d\'XP');
  await p.evaluate(() => document.querySelector('[data-tv="medailles"]').click()); await sleep(200);
  assert(await p.evaluate(() => document.querySelectorAll('.bcell').length === BADGES.length && document.querySelectorAll('.bcell:not(.lock)').length >= 1), 'volet Médailles : toutes les médailles, au moins une obtenue');
  await p.evaluate(() => document.querySelector('.bcell.lock').click()); await sleep(300);
  assert(await p.evaluate(() => !!document.querySelector('.bdetail.on') && !!document.querySelector('.bdprog') && !document.querySelector('#bdShare')), 'détail d\'une médaille à obtenir : progression, pas de partage');
  await p.evaluate(() => document.querySelector('#bdBack').click()); await sleep(300);
  await p.evaluate(() => document.querySelector('.bcell:not(.lock)').click()); await sleep(300);
  assert(await p.evaluate(() => !!document.querySelector('.bdetail.on .bdok') && !!document.querySelector('#bdShare')), 'détail d\'une médaille obtenue : date et partage');
  await p.evaluate(() => document.querySelector('#bdClose').click()); await sleep(300);
  await p.evaluate(() => document.querySelector('#tClose').click()); await sleep(300);
  assert(await p.evaluate(() => !document.querySelector('.trophies') && !document.body.classList.contains('unlocking')), 'écran Trophées fermé');
  await p.click('#profBtn'); await sleep(250);
  assert(await p.$('.iv .ivrecap') && (await p.$eval('.onb.iv .eyebrow', e => e.textContent)).includes('11 sur 11'), 'profil : entretien rouvert sur la fiche');
  await p.evaluate(() => { window.confirm = () => false; document.querySelector('#ivNext').click(); }); await sleep(300);
  assert(await p.evaluate(() => !!document.querySelector('#tab-reglages') && !document.querySelector('.onb.iv')), 'retour aux réglages après la fiche');
  await p.click('.tabs button[data-tab="home"]'); await sleep(200);
  await p.evaluate(() => { S.homeFull = false; renderHome(); }); await sleep(200);
  assert(await p.evaluate(() => Object.values(S.logs).filter(l => l.done).length < 3 ? (!document.querySelector('.card.howto') && !document.querySelector('#tab-home .avcard') && !document.querySelector('#tab-home .chal')) : true), 'nouveau compte : ni mode d\'emploi, ni médailles ni défis sur l\'accueil');
  if (process.env.SHOTDIR) { const D = process.env.SHOTDIR; await p.evaluate(() => { S.homeFull = true; renderHome(); }); await sleep(200); await p.screenshot({ path: D + '/home.png', fullPage: true });
    await p.click('.tabs button[data-tab="seance"]'); await sleep(300); await p.screenshot({ path: D + '/seance.png', fullPage: true });
    await p.evaluate(() => { const b = document.querySelector('#tab-seance .excard button, #tab-seance [data-ex]'); }); 
    await p.click('.tabs button[data-tab="programme"]'); await sleep(300); await p.screenshot({ path: D + '/programme.png', fullPage: true });
    await p.click('.tabs button[data-tab="coach"]'); await sleep(300); await p.screenshot({ path: D + '/coach.png', fullPage: true });
    await p.click('.tabs button[data-tab="suivi"]'); await sleep(300); await p.screenshot({ path: D + '/suivi.png', fullPage: true });
    await p.click('.tabs button[data-tab="home"]'); await sleep(200); }
  if (process.env.SHOT) { await p.evaluate(() => { S.homeFull = false; renderHome(); }); await sleep(200); await p.screenshot({ path: process.env.SHOT, fullPage: true }); await p.evaluate(() => { S.homeFull = true; renderHome(); }); await sleep(200); }
  assert(await p.evaluate(() => !!document.querySelector('#homeAvatar .rank') && (document.querySelectorAll('#tab-home .tiles3 .tr').length === 3 || document.querySelectorAll('#tab-home .prog3 .pt').length === 3) && !document.querySelector('#bwQuick')), 'accueil : rang, trois chiffres de progression, pas de formulaire');
  assert(await p.evaluate(() => { const P = sinceStart(); return !!P && P.sessions >= 1 && !!document.querySelector('#tab-home .prog3 .pt b'); }), 'progression depuis le début calculée et affichée en trois tuiles (force, test, poids)');
  assert(await p.evaluate(() => { const start = WEEKS[0].from; const mk = (d, w) => ({ date: d, session: 's1', done: true, sets: { 'old-1': [{ done: true, w, r: 5 }], 'old-2': [{ done: true, w: w - 20, r: 8 }] } }); S.logs['h1'] = mk(addDays(start, -28), 80); S.logs['h2'] = mk(addDays(start, -21), 85); S.logs['h3'] = mk(addDays(start, -14), 90); S.logs['h4'] = mk(addDays(start, -7), 95); const P = sinceStart(); const ok = !!P.force && P.force.delta > 10 && P.cycles.length >= 2 && P.cycles[0].reconstructed && P.cycles[0].sessions === 4; delete S.logs.h1; delete S.logs.h2; delete S.logs.h3; delete S.logs.h4; return ok; }), 'quatre semaines d\'un cycle précédent (sans archive) : progression de force calculée et cycle listé dans « Où j\'en suis »');
  await p.evaluate(() => { SUIVI_VIEW = 'forme'; renderSuivi(); }); await p.click('.tabs button[data-tab="suivi"]'); await sleep(250);
  assert(await p.evaluate(() => !!document.querySelector('#tab-suivi .card.since .prog3')), 'progrès : carte « Depuis le début » en tête');
  assert(await p.evaluate(() => !!document.querySelector('#tab-suivi .chal') && document.querySelectorAll('#tab-suivi .avcard .badge').length >= 1 ), 'progrès : défis et médailles déplacés ici');
  await p.click('.tabs button[data-tab="home"]'); await sleep(200);

  console.log('Ajuster mon programme');
  await p.click('.tabs button[data-tab="programme"]'); await sleep(200);
  await p.evaluate(() => document.querySelector('#adjBtn').click()); await sleep(250);
  assert(await p.evaluate(() => !!document.querySelector('.onb.iv') && document.querySelector('.onb.iv .eyebrow').textContent.includes('2 sur 11')), 'ajuster = entretien rouvert sur l\'objectif');
  await p.evaluate(() => IV.go(10)); await sleep(150);
  await p.evaluate(() => { window.__calls = []; document.querySelector('#ivNext').click(); }); await sleep(400);
  assert(await p.evaluate(() => (window.__calls || []).some(c => c.name === 'coach') && !document.querySelector('.onb.iv')), 'fiche validée : nouveau cycle demandé');
  await p.evaluate((pg) => window.__setMeta([{ id: 'profile', data: { name: 'Test', level: 'confirme', weight: 69 } }, { id: 'program', data: pg }]), prog); await sleep(300);
  await p.click('.tabs button[data-tab="home"]'); await sleep(200);

  console.log('Déblocage');
  await p.evaluate(() => { S.badgesSeen = progressFacts().unlocked.filter(id => id !== 's1'); S.badgesSeenV = 2; checkUnlocks(); }); await sleep(400);
  assert(await p.evaluate(() => !!document.querySelector('.unlock.on') && document.querySelector('.unlock h2').textContent === 'Première séance' && !!document.querySelector('.unlock .badge img')), 'cérémonie de déblocage affichée pour le nouveau badge');
  await p.evaluate(() => document.querySelector('#uClose').click()); await sleep(400);
  assert(await p.evaluate(() => !document.querySelector('.unlock') && S.badgesSeen.includes('s1')), 'cérémonie fermée, badge marqué vu');

  console.log('Semaine de test');
  const okTest = await p.evaluate(() => { if (!document.querySelector('#tab-home')) return true; const keep = WEEKS; const t = todayISO(); WEEKS = [{ n: 1, label: 'S1', from: addDays(t, -3), to: addDays(t, 3) }]; renderHome(); const shown = !!document.querySelector('.card.testdue #tDue'); const f = document.querySelector('#tDue'); if (f) { f.querySelector('input').value = '41'; f.requestSubmit(); } const noted = S.tests[t] && S.tests[t].reps === 41; const hidden = !document.querySelector('.card.testdue'); WEEKS = keep; renderHome(); return shown && noted && hidden; });
  assert(okTest, 'dernière semaine du cycle : test dû sur l\'accueil, noté en un geste, bannière refermée');


  console.log('Thème sombre');
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]); await sleep(150);
  const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert(bg === 'rgb(11, 13, 16)', 'fond sombre appliqué (' + bg + ')');
  if (process.env.SHOTDIR) { await p.click('.tabs button[data-tab="home"]'); await sleep(200); await p.screenshot({ path: process.env.SHOTDIR + '/home_dark.png', fullPage: false }); await p.click('.tabs button[data-tab="programme"]'); await sleep(200); await p.screenshot({ path: process.env.SHOTDIR + '/prog_dark.png', fullPage: false }); }

  await b.close(); srv.close();
  console.log(`\n${failures} échec(s), ${errors.length} erreur(s) JS`);
  process.exit(failures || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
