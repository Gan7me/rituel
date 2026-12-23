/* Table des méthodes et recommandation : cohérence des libellés (français, sans jargon) et des chiffres. */
const M = require('../functions/methods.js');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const jargon = /\b(RIR|rest.?pause|drop ?set|top ?set|back.?off|myo.?reps|cluster|AMRAP|superset)\b/i;
Object.entries(M.METHODES).forEach(([q, list]) => {
  ok(list.length >= 2, `${q} : ${list.length} méthodes`);
  list.forEach(m => { ok(!jargon.test(m.nom + ' ' + m.texte), `${q} · ${m.nom} : pas de jargon`); ok(m.texte.length > 40, `${q} · ${m.nom} : consigne écrite`); });
});
ok(M.methodesPour('muscle', 'debutant').every(m => m.pour.includes('debutant')), 'un débutant ne voit que les méthodes de son niveau');
ok(M.methodesPour('force', 'avance').length >= 4, 'un avancé a au moins quatre méthodes de force');
const r1 = M.recommander({ pectoraux: 'muscle', dos: 'muscle', biceps: 'muscle', quadriceps: 'force', hanches: 'souplesse' }, { level: 'confirme', minutes: 70 });
ok(r1 && r1.seances === 4, `profil 4 zones + souplesse, confirmé : ${r1 && r1.seances} séances (attendu 4)`);
ok(r1 && r1.exercices >= 5 && r1.exercices <= 7, `exercices par séance : ${r1 && r1.exercices}`);
ok(r1 && r1.cycle === 5, `cycle : ${r1 && r1.cycle} semaines`);
ok(r1 && r1.complements.some(c => c.zone === 'triceps'), 'triceps suggérés avec les pectoraux');
ok(r1 && r1.alternatives.length === 2, 'deux alternatives de nombre de séances, avec leur effet');
const r2 = M.recommander({ pectoraux: 'muscle', dos: 'muscle' }, { level: 'debutant', minutes: 45 });
ok(r2 && r2.seances <= 3, `débutant deux zones : ${r2 && r2.seances} séances`);
const r3 = M.recommander({ pectoraux: 'muscle', dos: 'muscle', epaules: 'muscle', biceps: 'muscle', triceps: 'muscle', quadriceps: 'muscle', ischios: 'muscle', fessiers: 'muscle' }, { level: 'avance', minutes: 75 });
ok(r3 && r3.seances >= 4, `avancé huit zones : ${r3 && r3.seances} séances`);
const r4 = M.recommander({ pectoraux: 'muscle', dos: 'muscle', quadriceps: 'force' }, { level: 'confirme', minutes: 70, seances: 3 });
ok(r4 && r4.seances === 3 && /une fois/.test(r4.alternatives[0].effet), 'séances forcées à 3 : alternative à 2 avec son effet');
console.log(`\n${fails} échec(s)`); process.exit(fails ? 1 : 0);
