/* Rituel — silhouette anatomique face et dos. Les muscles sont nommés comme dans l'index des fiches (chest, lats, quadriceps…).
   bodyMap(primaires[], secondaires[], {side:'front'|'back'|'both', size}) rend le SVG : muscles au repos en gris, muscles du jour allumés. */
(function(){
  const FR={abdominals:'abdominaux',abductors:'abducteurs',adductors:'adducteurs',biceps:'biceps',calves:'mollets',chest:'pectoraux',forearms:'avant-bras',glutes:'fessiers',hamstrings:'ischio-jambiers',lats:'dorsaux',"lower back":'lombaires',"middle back":'milieu du dos',neck:'cou',quadriceps:'quadriceps',shoulders:'épaules',traps:'trapèzes',triceps:'triceps'};
  // Moitié gauche de chaque muscle (x < 100) ; la droite est le miroir. Repère 200 × 400.
  const F={
    neck:'M90 50 L90 66 L98 68 L100 68 L100 50 Z',
    traps:'M100 66 L88 68 L62 80 L70 84 L100 76 Z',
    shoulders:'M48 86 C46 72 66 66 80 74 C86 86 78 102 60 104 C50 102 46 96 48 86 Z',
    chest:'M100 78 L70 86 C60 96 60 116 72 124 C86 130 100 126 100 120 Z',
    biceps:'M46 106 C38 122 36 146 44 164 C54 166 62 156 62 138 C62 122 58 110 46 106 Z',
    forearms:'M42 166 C34 184 28 206 32 232 C40 236 50 230 52 216 C56 198 54 176 50 166 Z',
    abdominals:'M88 128 L99 128 L99 150 L88 152 Z M88 156 L99 156 L99 178 L88 180 Z M88 184 L99 184 L99 212 L88 210 Z',
    obliques:'M72 128 C66 146 66 180 74 206 L86 208 L86 130 Z',
    adductors:'M94 230 C96 250 96 280 98 300 L100 300 L100 230 Z',
    quadriceps:'M66 230 C54 258 54 300 64 330 C74 342 88 340 94 326 C100 296 100 254 92 230 Z',
    calves:'M70 344 C62 360 62 382 70 396 C80 400 92 396 94 378 C94 360 88 346 78 342 Z'
  };
  const B={
    neck:'M90 50 L90 66 L100 68 L100 50 Z',
    traps:'M100 64 L76 70 L60 86 L86 140 L100 154 Z',
    shoulders:'M48 86 C46 72 66 66 80 74 C86 86 78 102 60 104 C50 102 46 96 48 86 Z',
    "middle back":'M100 154 L86 140 L84 176 L100 182 Z',
    lats:'M60 92 C54 124 62 164 84 180 L100 182 L100 154 L86 140 L70 110 Z',
    "lower back":'M84 180 L100 182 L100 216 L86 214 Z',
    triceps:'M46 106 C38 122 36 146 44 164 C54 166 62 156 62 138 C62 122 58 110 46 106 Z',
    forearms:'M42 166 C34 184 28 206 32 232 C40 236 50 230 52 216 C56 198 54 176 50 166 Z',
    glutes:'M66 218 C56 236 58 262 76 268 C92 272 100 262 100 244 L100 218 Z',
    hamstrings:'M64 272 C58 296 60 324 70 338 C80 342 92 338 96 322 C98 300 98 278 94 270 Z',
    calves:'M68 344 C60 360 60 384 70 396 C80 400 92 396 94 378 C94 360 88 346 78 342 Z',
    abductors:'M62 222 C56 236 56 256 60 266 L66 262 C62 250 62 236 66 222 Z'
  };
  const OUT='M100 38 L91 40 C91 50 90 60 86 64 C72 70 56 76 50 86 C42 102 36 140 34 170 C32 200 28 222 26 236 C30 244 40 246 46 240 C50 220 54 196 56 176 C58 158 62 140 66 128 C68 150 66 180 66 206 C62 220 58 240 58 262 C56 292 58 320 62 346 C64 372 64 388 66 400 L96 400 L97 320 L100 236 Z';
  const ALIAS={obliques:'abdominals','erector spinae':'lower back','rear delts':'shoulders','front delts':'shoulders','upper back':'middle back','rhomboids':'middle back','hip flexors':'quadriceps','hips':'glutes'};
  const norm=l=>(l||[]).map(m=>ALIAS[m]||m);
  function side(S,prim,sec,which){
    const regs=Object.entries(S).map(([m,d])=>{ const k=m==='obliques'?'abdominals':m; const cls=prim.includes(k)?'p':sec.includes(k)?'s':'r'; return `<path class="mu ${cls}" data-m="${k}" d="${d}"/>`; }).join('');
    return `<svg viewBox="0 0 200 400" class="bodyfig ${which}" aria-hidden="true"><defs><filter id="bg${which}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter></defs><g class="half"><circle class="sil" cx="100" cy="24" r="20"/><path class="sil" d="${OUT}"/>${regs}</g><g class="half" transform="translate(200 0) scale(-1 1)"><circle class="sil" cx="100" cy="24" r="20"/><path class="sil" d="${OUT}"/>${regs}</g></svg>`;
  }
  window.bodyMap=function(prim,sec,o){ o=o||{}; prim=norm(prim); sec=norm(sec).filter(m=>!prim.includes(m));
    const needB=['traps','lats','middle back','lower back','triceps','glutes','hamstrings'].some(m=>prim.includes(m)||sec.includes(m));
    const needF=['chest','biceps','abdominals','quadriceps','adductors','shoulders','forearms','calves','neck'].some(m=>prim.includes(m)||sec.includes(m));
    let which=o.side||'both'; if(which==='auto') which=needB&&!needF?'back':!needB&&needF?'front':'both';
    const parts=[]; if(which!=='back') parts.push(side(F,prim,sec,'front')); if(which!=='front') parts.push(side(B,prim,sec,'back'));
    return `<div class="bodywrap ${which}">${parts.join('')}</div>`; };
  window.bodyNames=function(prim){ const seen=[]; norm(prim).forEach(m=>{ const f=FR[m]||m; if(!seen.includes(f)) seen.push(f); }); return seen; };
  window.bodyFr=m=>FR[ALIAS[m]||m]||m;
})();
