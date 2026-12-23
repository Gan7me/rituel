'use strict';
/* Méthodes de travail et recommandation de programme.
   Indépendant de l'interface : c'est ce que « Composer » appelle pour proposer les séances par semaine, les exercices par séance,
   et les méthodes possibles pour un exercice selon la qualité visée. Tous les libellés sont en français, sans jargon. */

// Qualités visées par zone. `dose` = séries × répétitions, repos (s), réserve (répétitions à garder), tempo par défaut.
const QUALITES = {
  force: { label: 'Force', dose: { sets: [3, 5], reps: '3-5', rest: [180, 300], reserve: 2, tempo: '3-1-X-0' }, freq: 2, setsWeek: [8, 12] },
  muscle: { label: 'Prise de muscle', dose: { sets: [3, 4], reps: '8-12', rest: [90, 180], reserve: 2, tempo: '3-0-1-0' }, freq: 2, setsWeek: [12, 16] },
  seche: { label: 'Sécher', dose: { sets: [3, 4], reps: '10-15', rest: [60, 90], reserve: 1, tempo: '2-0-1-0' }, freq: 2, setsWeek: [12, 16] },
  endurance: { label: 'Endurance musculaire', dose: { sets: [2, 3], reps: '15-30', rest: [60, 120], reserve: 2, tempo: '2-0-1-0' }, freq: 2, setsWeek: [8, 12] },
  puissance: { label: 'Puissance', dose: { sets: [3, 4], reps: '3-5', rest: [120, 180], reserve: 3, tempo: '1-0-X-0' }, freq: 2, setsWeek: [6, 10] },
  souplesse: { label: 'Souplesse', dose: { sets: [2, 3], reps: '30-60 s', rest: [15, 30], reserve: null, tempo: '' }, freq: 5, setsWeek: [10, 18] },
  mobilite: { label: 'Mobilité', dose: { sets: [2, 3], reps: '8-12', rest: [30, 45], reserve: null, tempo: '3-1-3-0' }, freq: 4, setsWeek: [8, 12] }
};

// Méthodes : pour une qualité, plusieurs façons de travailler le même exercice. `pour` = niveaux ; `fatigue` 1 (faible) à 3 (forte) ;
// `ou` = où elle a sa place dans la séance ; `machine` = convient surtout aux machines et poulies ; `texte` = la consigne affichée.
const METHODES = {
  muscle: [
    { id: 'classique', nom: 'Séries classiques', sets: '3-4', reps: '8-12', rest: 120, pour: ['debutant', 'intermediaire', 'confirme', 'avance'], fatigue: 1, ou: 'partout', texte: '3 à 4 séries de 8 à 12, deux minutes de repos. Quand tu atteins 12 partout, tu montes la charge.', regle: 'double progression' },
    { id: 'pause_reprise', nom: 'Pause-reprise', sets: '1 (= 3)', reps: '8-10 + 3-5 + 3-5', rest: 15, pour: ['confirme', 'avance'], fatigue: 3, ou: 'principal ou second', machine: true, texte: 'Une série jusqu\'à l\'échec, 15 secondes de repos, 3 à 5 répétitions de plus, encore une fois. Trois séries en une.' },
    { id: 'degressive', nom: 'Série dégressive', sets: '3', reps: '8-12 puis −30 %', rest: 90, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'fin de séance', machine: true, texte: 'Trois séries de 8 à 12. La dernière se termine à charge réduite de 30 %, sans repos, jusqu\'à l\'échec.' },
    { id: 'fractionnee', nom: 'Répétitions fractionnées', sets: '1 + 5', reps: '12-15 puis 5 × 3-5', rest: 10, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'isolation', machine: true, texte: 'Une série d\'activation de 12 à 15, puis cinq mini-séries de 3 à 5 avec cinq respirations entre chaque.' },
    { id: 'descente_lente', nom: 'Descente lente', sets: '3', reps: '6-8', rest: 120, pour: ['debutant', 'intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'partout', texte: 'Trois séries de 6 à 8 avec quatre secondes de descente. Tension longue, articulations protégées.', tempo: '4-0-1-0' },
    { id: 'un_et_demi', nom: 'Répétitions un et demi', sets: '3', reps: '8-10', rest: 90, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'isolation', texte: 'Une répétition complète puis une demi-répétition dans la partie basse : cela compte pour une. Trois séries de 8 à 10.' }
  ],
  force: [
    { id: 'classique', nom: 'Séries classiques', sets: '5', reps: '3-5', rest: 180, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'principal', texte: 'Cinq séries de 3 à 5, trois minutes de repos, deux répétitions en réserve. Même charge sur toutes les séries.' },
    { id: 'max_allegement', nom: 'Série maximale, puis allègement', sets: '1 + 3', reps: '3 puis 5', rest: 180, pour: ['confirme', 'avance'], fatigue: 3, ou: 'principal', texte: 'Une série lourde de 3 à une répétition de la limite, puis trois séries de 5 à 90 % de cette charge.' },
    { id: 'grappes', nom: 'Séries en grappes', sets: '4', reps: '3 + 3 + 2', rest: 180, pour: ['confirme', 'avance'], fatigue: 2, ou: 'principal', texte: 'Quatre séries de 3 + 3 + 2 répétitions, 15 secondes entre les grappes, avec une charge de 6 répétitions. Force et volume.' },
    { id: 'vagues', nom: 'Vagues', sets: '6', reps: '5-3-1, 5-3-1', rest: 180, pour: ['avance'], fatigue: 3, ou: 'principal', texte: 'Deux vagues de trois séries : 5, 3, 1 répétition en montant la charge, la seconde vague un cran au-dessus de la première.' },
    { id: 'isometrie', nom: 'Tenue isométrique', sets: '3', reps: '5-8 s', rest: 150, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'second', texte: 'Trois tenues de 5 à 8 secondes au point le plus dur du mouvement, avec une charge proche du maximum.' }
  ],
  seche: [
    { id: 'classique', nom: 'Séries classiques', sets: '3-4', reps: '10-15', rest: 75, pour: ['debutant', 'intermediaire', 'confirme', 'avance'], fatigue: 1, ou: 'partout', texte: '3 à 4 séries de 10 à 15, 75 secondes de repos, une répétition en réserve. Les charges ne doivent pas baisser.' },
    { id: 'superset', nom: 'Deux exercices enchaînés', sets: '3', reps: '10-12 + 10-12', rest: 90, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'partout', texte: 'Deux exercices de muscles opposés enchaînés sans repos, puis 90 secondes. Trois tours.' },
    { id: 'degressive', nom: 'Série dégressive', sets: '3', reps: '10-15 puis −30 %', rest: 75, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'fin de séance', machine: true, texte: 'Trois séries, la dernière se termine à charge réduite de 30 % jusqu\'à l\'échec.' },
    { id: 'densite', nom: 'Densité', sets: 'bloc de 10 min', reps: 'le plus de séries de 10', rest: 0, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 3, ou: 'fin de séance', texte: 'En dix minutes, le plus de séries de 10 possible avec une charge de 15 répétitions. Tu notes le nombre de séries et tu le bats la fois suivante.' }
  ],
  endurance: [
    { id: 'classique', nom: 'Séries longues', sets: '2-3', reps: '15-30', rest: 90, pour: ['debutant', 'intermediaire', 'confirme', 'avance'], fatigue: 1, ou: 'fin de séance', texte: 'Deux à trois séries de 15 à 30 répétitions, 90 secondes de repos.' },
    { id: 'emom', nom: 'Une série chaque minute', sets: '8-12 min', reps: '30 % du maximum', rest: 0, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'principal', texte: 'Chaque minute, une série de 30 % de ton maximum, pendant 8 minutes. Une minute de plus chaque semaine.' },
    { id: 'circuit', nom: 'Circuit', sets: '3-4 tours', reps: '12-20', rest: 60, pour: ['debutant', 'intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'fin de séance', texte: 'Trois à quatre exercices enchaînés, 12 à 20 répétitions chacun, une minute entre les tours.' },
    { id: 'echelle', nom: 'Échelle', sets: 'montée-descente', reps: '2, 4, 6, 8, 6, 4, 2', rest: 30, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'principal', texte: 'Tu montes de deux en deux jusqu\'à une série confortable, puis tu redescends. 30 secondes entre les barreaux.' }
  ],
  puissance: [
    { id: 'explosif', nom: 'Répétitions explosives', sets: '4', reps: '3-5', rest: 150, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'début de séance', texte: 'Quatre séries de 3 à 5 à 40-60 % du maximum, le plus vite possible en montée, descente contrôlée.' },
    { id: 'plyo', nom: 'Pliométrie', sets: '4', reps: '5', rest: 120, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'début de séance', texte: 'Quatre séries de 5 sauts ou lancers, qualité maximale, arrêt dès que la hauteur baisse.' },
    { id: 'contraste', nom: 'Contraste', sets: '4', reps: '3 lourd + 5 explosif', rest: 180, pour: ['confirme', 'avance'], fatigue: 3, ou: 'principal', texte: 'Une série lourde de 3, puis une série explosive légère de 5 du même geste. Quatre paires.' }
  ],
  souplesse: [
    { id: 'tenu', nom: 'Étirements tenus', sets: '2-3', reps: '30-60 s', rest: 20, pour: ['debutant', 'intermediaire', 'confirme', 'avance'], fatigue: 1, ou: 'fin de séance', texte: 'Deux à trois tenues de 30 à 60 secondes, tension nette sans douleur, respiration lente.' },
    { id: 'contracte_relache', nom: 'Contracté-relâché', sets: '3', reps: '6 s + 20 s', rest: 20, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'fin de séance', texte: 'Tu pousses contre la résistance six secondes, tu relâches, tu gagnes de l\'amplitude pendant vingt secondes. Trois fois.' },
    { id: 'actif', nom: 'Souplesse active', sets: '2-3', reps: '8-12', rest: 30, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'échauffement', texte: 'Tu tiens la position par la force des muscles opposés, 8 à 12 montées lentes.' },
    { id: 'charge', nom: 'Souplesse chargée', sets: '3', reps: '6-8', rest: 60, pour: ['confirme', 'avance'], fatigue: 2, ou: 'fin de séance', texte: 'Le mouvement complet avec une charge légère, cinq secondes de descente, deux secondes en bas. Gains durables.' }
  ],
  mobilite: [
    { id: 'controle', nom: 'Amplitude contrôlée', sets: '2-3', reps: '8-12', rest: 30, pour: ['debutant', 'intermediaire', 'confirme', 'avance'], fatigue: 1, ou: 'échauffement', texte: 'Deux à trois séries de 8 à 12 mouvements lents sur toute l\'amplitude, sans élan.' },
    { id: 'pause_fin', nom: 'Pause en fin d\'amplitude', sets: '3', reps: '6-8', rest: 45, pour: ['intermediaire', 'confirme', 'avance'], fatigue: 2, ou: 'échauffement', texte: 'Trois séries de 6 à 8 avec deux secondes d\'arrêt au point le plus ouvert.' }
  ]
};

const ZONES = {
  pectoraux: { label: 'Pectoraux', portions: ['haut', 'milieu', 'bas'], patterns: ['hpush'], groupe: 'haut' },
  dos: { label: 'Dorsaux', portions: ['largeur', 'épaisseur'], patterns: ['vpull', 'hpull'], groupe: 'haut' },
  trapezes: { label: 'Trapèzes', patterns: ['carry'], groupe: 'haut' },
  epaules: { label: 'Épaules', portions: ['avant', 'côté', 'arrière'], patterns: ['vpush', 'latdelt', 'reardelt'], groupe: 'haut' },
  biceps: { label: 'Biceps', patterns: ['biceps'], groupe: 'haut' },
  triceps: { label: 'Triceps', patterns: ['triceps'], groupe: 'haut' },
  avant_bras: { label: 'Avant-bras', patterns: ['carry'], groupe: 'haut' },
  abdominaux: { label: 'Abdominaux', portions: ['grand droit', 'obliques'], patterns: ['core'], groupe: 'tronc' },
  lombaires: { label: 'Lombaires', patterns: ['hinge'], groupe: 'tronc' },
  fessiers: { label: 'Fessiers', patterns: ['hinge'], groupe: 'bas' },
  quadriceps: { label: 'Quadriceps', patterns: ['squat', 'kneeext', 'lunge'], groupe: 'bas' },
  ischios: { label: 'Ischio-jambiers', patterns: ['kneeflex', 'hinge'], groupe: 'bas' },
  mollets: { label: 'Mollets', patterns: ['calf'], groupe: 'bas' },
  hanches: { label: 'Hanches', patterns: ['flex'], groupe: 'bas' }
};
// Oublis logiques signalés par Kai : un muscle choisi en appelle un autre.
const COMPLEMENTS = { pectoraux: ['triceps'], dos: ['biceps'], quadriceps: ['ischios'], epaules: ['dos'], biceps: ['triceps'] };

function methodesPour(qualite, level, opts) {
  const list = METHODES[qualite] || METHODES.muscle; const lv = level || 'intermediaire'; const o = opts || {};
  return list.filter(m => m.pour.includes(lv)).map(m => Object.assign({}, m, { recommande: m.id === (o.recommande || 'classique') || (o.recommande === undefined && m.id === 'classique') }));
}

/* Recommandation : à partir des zones choisies et de l'objectif par zone, propose séances par semaine, exercices par séance,
   durée, fréquence par muscle, séries par muscle et par semaine, longueur du cycle, avec les raisons et l'effet d'un autre nombre de séances. */
function recommander(choix, profil) {
  const p = profil || {}; const level = p.level || 'intermediaire'; const minutes = Number(p.minutes) || 70;
  const zones = Object.keys(choix || {}).filter(z => ZONES[z]); if (!zones.length) return null;
  const parZone = zones.map(z => ({ zone: z, label: ZONES[z].label, qualite: QUALITES[choix[z]] ? choix[z] : 'muscle', groupe: ZONES[z].groupe }));
  const musculaires = parZone.filter(x => !['souplesse', 'mobilite'].includes(x.qualite));
  const souplesse = parZone.filter(x => ['souplesse', 'mobilite'].includes(x.qualite));
  // séries hebdomadaires visées : milieu de fourchette par zone musculaire, ajusté au niveau
  const facteur = { debutant: 0.75, intermediaire: 0.9, confirme: 1, avance: 1.1 }[level] || 1;
  const setsSemaine = musculaires.reduce((t, x) => { const [a, b] = QUALITES[x.qualite].setsWeek; return t + Math.round(((a + b) / 2) * facteur); }, 0);
  // une séance de 70 min porte 18 à 22 séries de travail, moins si les repos sont longs (force)
  const forceShare = musculaires.length ? musculaires.filter(x => x.qualite === 'force' || x.qualite === 'puissance').length / musculaires.length : 0;
  const setsParSeance = Math.round((minutes >= 80 ? 22 : minutes >= 60 ? 20 : 16) * (1 - 0.2 * forceShare));
  let seances = Math.max(2, Math.min(6, Math.round(setsSemaine / Math.max(12, setsParSeance))));
  // chaque muscle deux fois par semaine : avec plus de 4 zones, il faut au moins 3 séances ; au-delà de 6 zones, 4
  seances = Math.max(seances, Math.ceil(2 * musculaires.length / 3)); // deux passages par zone, trois zones par séance au plus
  if ((level === 'confirme' || level === 'avance') && musculaires.length >= 4) seances = Math.max(seances, 4); // confirmé : haut / bas séparés, chaque zone deux fois avec du volume utile
  if (p.seances) seances = Math.max(2, Math.min(6, Number(p.seances)));
  const perEx = forceShare > 0.5 ? 11 : 9; const fixe = 10 + (souplesse.length ? 15 : 0);
  const exercices = Math.max(4, Math.min(8, Math.round(setsParSeance / 3.2), Math.floor((minutes - fixe) / perEx))); // jamais plus d'exercices que le temps n'en permet
  const duree = Math.round((exercices * perEx + fixe) / 5) * 5;
  const cycle = level === 'debutant' ? 4 : level === 'avance' ? 6 : 5;
  const raisons = [
    `Chaque muscle est travaillé ${seances >= 4 ? 'deux fois' : seances === 3 ? 'une à deux fois' : 'une fois'} par semaine : c'est la fréquence qui fait progresser.`,
    `${musculaires.length} zone${musculaires.length > 1 ? 's' : ''} en travail musculaire, soit environ ${setsSemaine} séries par semaine à répartir, ${setsParSeance} séries par séance au plus pour rester efficace.`,
    souplesse.length ? `${souplesse.map(x => x.label).join(', ')} en souplesse : quinze minutes en fin de chaque séance, le gain vient de la régularité, pas de la durée.` : null,
    `Cycle de ${cycle} semaines : repères, montée, progression, ${cycle >= 6 ? 'progression, intensification' : 'intensification'}, décharge.`
  ].filter(Boolean);
  const alternatives = [seances - 1, seances + 1].filter(n => n >= 2 && n <= 6).map(n => ({
    seances: n,
    effet: n < seances ? `À ${n} séances, certains muscles ne passent qu'une fois par semaine : la progression sera plus lente, surtout en force.` : `À ${n} séances, les séances sont plus courtes et chaque muscle garde ses deux passages : utile si tu as le temps, pas indispensable.`
  }));
  const complements = zones.flatMap(z => (COMPLEMENTS[z] || []).filter(c => !zones.includes(c)).map(c => ({ zone: c, label: ZONES[c].label, pourquoi: `${ZONES[c].label} travaille avec ${ZONES[z].label.toLowerCase()}.` }))).filter((x, i, a) => a.findIndex(y => y.zone === x.zone) === i);
  return { seances, exercices, duree, cycle, setsSemaine, setsParSeance, frequence: seances >= 4 ? 2 : seances === 3 ? 1.5 : 1, parZone, raisons, alternatives, complements };
}

const API = { QUALITES, METHODES, ZONES, COMPLEMENTS, methodesPour, recommander };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (typeof window !== 'undefined') window.RMETHODS = API;
