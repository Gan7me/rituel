/* Composer : zones + qualité par zone → semaine. Vérifie la couverture des zones, la fréquence, les doses par qualité et la conformité. */
process.env.RITUEL_TEST = '1';
const path = require('path');
const { _engine: E } = require(path.join(__dirname, '..', 'functions', 'index.js'));
const M = require(path.join(__dirname, '..', 'functions', 'methods.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const cases = [
  { name: 'Ganème', zones: { pectoraux: 'muscle', dos: 'muscle', biceps: 'muscle', quadriceps: 'force', hanches: 'souplesse' }, level: 'confirme', minutes: 70, gear: ['salle'] },
  { name: 'Claire', zones: { fessiers: 'muscle', abdominaux: 'seche' }, level: 'debutant', minutes: 45, gear: ['halteres', 'elastiques'] },
  { name: 'Karim', zones: { pectoraux: 'force', dos: 'force', epaules: 'muscle', triceps: 'muscle', biceps: 'muscle', quadriceps: 'puissance', ischios: 'muscle', fessiers: 'muscle' }, level: 'avance', minutes: 80, gear: ['salle', 'barre'] },
  { name: 'Léa', zones: { dos: 'endurance', epaules: 'endurance', mollets: 'endurance' }, level: 'intermediaire', minutes: 50, gear: ['traction', 'halteres'] }
];
for (const c of cases) {
  const reco = M.recommander(c.zones, { level: c.level, minutes: c.minutes });
  const p = { name: c.name, age: 35, level: c.level, goals: ['masse'], days: reco.seances, minutes: c.minutes, gear: c.gear, spec: { goalMain: 'masse', composer: { zones: c.zones, seances: reco.seances, exercices: reco.exercices } } };
  const plan = E.LIB.selectExercises(E.planStructure(p), p, 'seed-' + c.name);
  const prog = E.programFromPlan(plan, p, '2026-12-22');
  let check = E.checkProgram(prog, p); if (check.errors.length) { E.repairProgram(prog, p, plan); check = E.checkProgram(prog, p); }
  console.log(`\n${c.name} · ${reco.seances} séances · ${reco.exercices} ex/séance · ${plan.sessions.map(s => s.name).join(' | ')}`);
  ok(plan.sessions.length === reco.seances, `nombre de séances = recommandation (${plan.sessions.length})`);
  const zonesSeen = {}; plan.sessions.forEach(s => s.slots.forEach(sl => { if (sl.zone) zonesSeen[sl.zone] = (zonesSeen[sl.zone] || 0) + 1; }));
  Object.keys(c.zones).forEach(z => ok(zonesSeen[z] >= (reco.seances >= 4 ? 2 : 1), `${z} travaillé ${zonesSeen[z] || 0} fois dans la semaine`));
  const unknown = plan.sessions.flatMap(s => s.slots).filter(sl => !sl.zone && !['core', 'cond', 'carry', 'mobility'].includes(sl.pattern)).length;
  ok(unknown <= plan.sessions.length, `emplacements hors zones choisies : ${unknown} (complément autorisé : 1 par séance)`);
  plan.sessions.forEach(s => s.slots.forEach(sl => { if (sl.quality === 'force' && sl.role === 'main') ok(/^[1-6](-[1-8])?$/.test(String(sl.reps)), `${s.name} · ${sl.ex.name} : force en ${sl.reps}`); if (sl.quality === 'endurance') ok(parseInt(String(sl.reps).split('-').pop()) >= 15, `${s.name} · ${sl.ex.name} : endurance en ${sl.reps}`); }));
  // le muscle choisi est bien visé par l'exercice retenu
  let hit = 0, tot = 0; plan.sessions.forEach(s => s.slots.forEach(sl => { if (!sl.muscles) return; tot++; if ((sl.ex.p || []).some(m => sl.muscles.some(z => m.startsWith(z)))) hit++; }));
  ok(hit / Math.max(1, tot) >= 0.8, `exercices qui visent le muscle choisi en primaire : ${hit}/${tot}`);
  ok(!check.errors.length, `conforme (${check.errors.length} erreur)`);
  plan.sessions.forEach(s => console.log('   ' + s.name + ' : ' + s.slots.map(sl => `${sl.ex.name} ${sl.sets}×${sl.reps}${sl.zone ? ' [' + sl.zone + '/' + sl.quality + ']' : ''}`).join(' · ')));
}
console.log(`\n${fails} échec(s)`); process.exit(fails ? 1 : 0);
