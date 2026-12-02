/* Rolê: game rules and simulation. No DOM here, so it can be tested on its own.
   One tick = one second of game time. The same tick runs live and offline,
   so coming back after 3 hours gives the same result as watching for 3 hours. */
(function (root) {
  'use strict';

  var TICK_CAP = 8 * 3600;          // offline cap: 8 hours
  var PIQUE_MAX = 8 * 60;           // pique in minutes of hunting
  var PIQUE_REGEN_SEC = 120;        // 1 minute of pique back every 2 minutes resting
  var KIOSK_CAP_H = 8;              // kiosk stores up to 8 hours of sales
  var BOSS_KILLS = 100;             // kills to fill the arrastão meter
  var VIRAL_CHANCE = 0.02;          // golden "viral" enemy

  var DIFFS = [
    { id: 0, name: 'Tranquilo', mult: 1,   reward: 1,   unlock: 1 },
    { id: 1, name: 'De Boa',    mult: 2.2, reward: 2.4, unlock: 6 },
    { id: 2, name: 'Sinistro',  mult: 3.2, reward: 4.5, unlock: 12 },
    { id: 3, name: 'Bandeira Vermelha', mult: 5.5, reward: 8, unlock: 20 }
  ];
  // Boia do Salva-vidas: one-time buy, halves the damage from the sea villains (A Vala, Ressaca).
  var BOIA = { cost: 40000, cut: 0.5 };
  // Bola de Futevôlei: a stray ball hits the hero now and then during a fight (small, never knocks him out).
  var BOLA = { chance: 1 / 120, dmg: 0.05 };

  // Enemy families for Copacabana. hp/atk at difficulty 1, before scaling.
  var ENEMIES = {
    'pombo-brigao':   { name: 'Pombo Brigão',      hp: 16, atk: 1.7, xp: 6,  grana: 4,  weight: 4 },
    'barata-voadora': { name: 'Barata Voadora',    hp: 26, atk: 2.5, xp: 9,  grana: 5,  weight: 3 },
    'assaltante':     { name: 'Assaltante de Praia', hp: 40, atk: 4, xp: 14, grana: 9, weight: 2 },
    // Summer villains (from the real dangers of a Rio beach). minDiff = first difficulty where they show up.
    'ladrao-canga':   { name: 'Ladrão de Canga',   hp: 18, atk: 1.8, xp: 6,  grana: 5,  weight: 3, minDiff: 0 },
    'ambulante':      { name: 'Ambulante do Grito', hp: 22, atk: 1.6, xp: 7,  grana: 5,  weight: 2, minDiff: 0, distract: 0.3 },
    'agua-viva':      { name: 'Água-Viva Grudenta', hp: 22, atk: 2.2, xp: 9,  grana: 5,  weight: 3, minDiff: 1 },
    'sol-de-rachar':  { name: 'Sol de Rachar',     hp: 30, atk: 2.4, xp: 11, grana: 7,  weight: 2, minDiff: 1, burn: 0.3 },
    'guarda-sol':     { name: 'Guarda-Sol Voador', hp: 30, atk: 2.6, xp: 12, grana: 8,  weight: 2, minDiff: 2, fly: true },
    'vala':           { name: 'A Vala',            hp: 48, atk: 4.5, xp: 18, grana: 10, weight: 2, minDiff: 3, sea: true },
    'ressaca':        { name: 'Ressaca',           hp: 60, atk: 5,  xp: 22, grana: 12, weight: 1, minDiff: 3, sea: true },
    'chefe-arrastao': { name: 'Chefe do Arrastão', hp: 170, atk: 6, xp: 150, grana: 120, weight: 0, boss: true }
  };

  // Gear: altinha balls raise attack (saved as 'cord' for old saves), abadás raise defense.
  var CORDS = [
    { name: 'Bola Murcha', atk: 0, cost: 0 },
    { name: 'Bola de Plástico', atk: 0.15, cost: 300 },
    { name: 'Bola de Couro', atk: 0.35, cost: 2500 },
    { name: 'Bola de Altinha Pro', atk: 0.6, cost: 15000 },
    { name: 'Bola Autografada', atk: 0.9, cost: 60000 },
    { name: 'Bola de Ouro', atk: 1.3, cost: 200000 }
  ];
  var ABADAS = [
    { name: 'Regata Furada', def: 0, hp: 0, cost: 0 },
    { name: 'Abadá de Bloco', def: 0.08, hp: 0.1, cost: 400 },
    { name: 'Abadá Reforçado', def: 0.16, hp: 0.2, cost: 3500 },
    { name: 'Abadá de Camarote', def: 0.25, hp: 0.35, cost: 20000 },
    { name: 'Abadá Blindado', def: 0.34, hp: 0.5, cost: 80000 }
  ];
  // Toalhas (owner, 2 Dec: "vários níveis de toalha"): lying on a better towel between fights heals more,
  // and after fainting he is back sooner. rest = extra share of max life healed between fights (base 8%).
  var TOALHAS = [
    { name: 'Toalha de Rosto', rest: 0, faint: 10, cost: 0 },
    { name: 'Toalha Listrada', rest: 0.03, faint: 9, cost: 800 },
    { name: 'Toalha Felpuda', rest: 0.06, faint: 8, cost: 6000 },
    { name: 'Toalha do Urubus FC', rest: 0.1, faint: 7, cost: 30000 },
    { name: 'Toalha Gigante de Grife', rest: 0.15, faint: 5, cost: 120000 }
  ];
  // Óculos de sol (owner, 2 Dec): he sees the ball against the sun, so more critical hits (base 10%).
  var OCULOS = [
    { name: 'Sem Óculos', crit: 0, cost: 0 },
    { name: 'Óculos de Camelô', crit: 0.04, cost: 1200 },
    { name: 'Óculos Espelhado', crit: 0.08, cost: 10000 },
    { name: 'Óculos Polarizado', crit: 0.13, cost: 50000 }
  ];
  // Protetor Solar Fator Mil (owner, 2 Dec: "item pra todas as fases"): 1h of rolê in any area.
  // Copacabana: the Sol de Rachar never burns pique and hits for half. Centro: +10% dodge on the obstacles.
  var PROTETOR = { cost: 250, secs: 3600, dodge: 0.1, solCut: 0.5 };
  var MATE_COST = 15;
  // Biscoito Bobo (parody snack): sold in the shop for pique; the pombo steals it and drops it when beaten.
  // The drop pays a small grana bonus, never pique (pombos are too common: pique drops made it endless).
  var BISCOITO = { cost: 60, pique: 60, dropChance: 0.1, dropGrana: 2 };

  /* ---------- Phase 2: Centro, Rua do Ouvidor (chase mode, after a true story) ---------- */
  // A thief (ADULT) steals Rosângela's bag inside a lunch restaurant. Someone warns her, she chases him
  // through the lunch-hour crowd, picks a side (right!), grabs the bag back, runs back to the restaurant,
  // the doormen chase her thinking she left without paying, then hold the thief and call the police.
  // gap = metres the thief is ahead. 0 = she grabs the bag. >= loseGap or end of street = he got away.
  var RUN = { length: 400, startGap: 12, loseGap: 45, bossEvery: 25, heroSpd: 6, thiefSpd: 5.5, obstacleChance: 0.22, stunSec: 8, noise: 5, heroLvl: 0.01, thiefLvl: 0.01, trip: 3, forkAt: 150, forkRight: 0.6, forkWin: 6, forkLose: 4, returnSec: 6 };
  var SHOES = [
    { name: 'Scarpin da Agência', spd: 0, dodge: 0, cost: 0 },
    { name: 'Sapatilha Confortável', spd: 0.015, dodge: 0.04, cost: 600 },
    { name: 'Tênis de Caminhada', spd: 0.03, dodge: 0.08, cost: 5000 },
    { name: 'Tênis de Corrida', spd: 0.045, dodge: 0.12, cost: 25000 },
    { name: 'Tênis Foguete', spd: 0.06, dodge: 0.16, cost: 100000 }
  ];
  var CHASERS = {
    'trombadao': { name: 'Trombadão', spd: 1, xp: 30, grana: 22 },
    'rei-ouvidor': { name: 'Rei do Ouvidor', spd: 1.08, xp: 220, grana: 260, boss: true }
  };
  var OBSTACLES = ['camelô', 'bueiro aberto', 'pombo', 'turista tirando foto', 'poça suspeita', 'fila do banco', 'carrinho de mate', 'fila do 13º', 'camelô de pisca-pisca', 'multidão do amigo secreto', 'promoção relâmpago'];
  // Stages of the Rua do Ouvidor (owner, 2 Dec: "crie mais fases para a rua do ouvidor"). Unlocked by run level.
  // thief = speed multiplier, reward = grana and XP multiplier, forks = metres where the crowd makes her pick a side,
  // trip = obstacle penalty multiplier, slip = chance per second that the thief slips (rain), loseGap = he vanishes sooner.
  var STAGES = [
    { id: 0, name: 'Hora do Almoço', unlock: 1, thief: 1, reward: 1, obstacle: 0.22, forks: [150], obstacles: OBSTACLES },
    { id: 1, name: 'Liquidação de Natal', unlock: 8, thief: 1.06, reward: 2.2, obstacle: 0.3, forks: [120, 280],
      obstacles: ['Papai Noel de loja', 'fila do presente', 'sacolas de compras', 'camelô de pisca-pisca', 'amigo secreto da firma', 'promoção relâmpago', 'coral de Natal', 'vendedor de panetone'] },
    { id: 2, name: 'Toró de Verão', unlock: 16, thief: 1.09, reward: 4, obstacle: 0.26, forks: [160], trip: 1.6, slip: 0.04,
      obstacles: ['poça gigante', 'guarda-chuva virado', 'vendedor de guarda-chuva', 'marquise pingando', 'bueiro transbordando', 'gente correndo da chuva', 'chinelo boiando'] },
    { id: 3, name: 'Sexta à Noite', unlock: 25, thief: 1.11, reward: 7, obstacle: 0.3, forks: [100, 220, 330], loseGap: 38,
      obstacles: ['mesa na calçada', 'roda de samba', 'garçom com bandeja', 'cadeira de plástico', 'turma saindo do trabalho', 'fila do pastel', 'cavaquinho no meio da rua'] }
  ];
  function stage(s) { return STAGES[s.run.stage] || STAGES[0]; }
  function unlockedStages(s) { return STAGES.filter(function (g) { return phaseUnlocked(s, phaseOf(1, g.id)); }); }
  function setStage(s, id) {
    if (!STAGES[id] || !phaseUnlocked(s, phaseOf(1, id))) return false;
    if (s.run.stage === id) return true;
    s.run.stage = id;
    if (s.area === 1 && !s.run.stun) startRun(s);
    return true;
  }
  // December pack (Centro only): Panetone gives pique, the fan halves recovery. (The Protetor moved to every area.)
  var DEZ = { panetone: { cost: 150, pique: 120 }, protetor: PROTETOR, leque: { cost: 3000, stunSec: 4 } };
  // Centro items (owner, 2 Dec). Medalha de Nossa Senhora Aparecida: in the crowd she picks the right side more often
  // (the true story: "Deus me ajudou a escolher ir para a direita"). Spray de pimenta: once per chase, when she gets
  // within 8 m, half the time she sprays, he sneezes and drops the bag (comic, no injury shown).
  var CENTRO = { medalha: { cost: 2000, forkRight: 0.8 }, spray: { cost: 12000, near: 8, chance: 0.5 } };

  function newRun() {
    return { level: 1, xp: 0, shoes: 0, escapes: 0, caught: 0, dist: 0, gap: RUN.startGap, chaser: 'trombadao', meter: 0, bossWins: 0, stun: 0, fan: 0, phase: 'chase', ret: 0, fork: 0, forkN: 0, stage: 0, medal: 0, spray: 0, sprayed: 0 };
  }
  function runXpToNext(level) { return Math.round(40 * Math.pow(level, 2.1)); }
  function runSpeed(s) { return RUN.heroSpd * (1 + SHOES[s.run.shoes].spd + (snackFx(s).spd || 0)) * (1 + (s.run.level - 1) * RUN.heroLvl); }
  function thiefSpeed(s) { return RUN.thiefSpd * CHASERS[s.run.chaser].spd * stage(s).thief * (1 + (s.run.level - 1) * RUN.thiefLvl); }
  function dodgeChance(s) {
    var d = Math.min(0.92, 0.6 + (s.run.level - 1) * 0.01 + SHOES[s.run.shoes].dodge + (snackFx(s).dodge || 0));
    return s.sun > 0 ? Math.min(0.95, d + PROTETOR.dodge) : d;
  }
  function ouvidorOpen(s) { return s.bossWins > 0; } // phase 3 (Centro) opens with the 1st Arrastão won

  function startRun(s) {
    var r = s.run;
    r.dist = 0; r.gap = RUN.startGap; r.phase = 'chase'; r.ret = 0; r.fork = 0; r.forkN = 0; r.sprayed = 0;
    r.chaser = r.meter >= RUN.bossEvery ? 'rei-ouvidor' : 'trombadao';
    event(s, CHASERS[r.chaser].boss ? 'runBoss' : 'alert');
  }

  function runTick(s) {
    var r = s.run, c = CHASERS[r.chaser], st = stage(s);
    if (r.stun > 0) { r.stun -= 1; if (r.stun === 0) startRun(s); return; }

    if (r.phase === 'return') { // back to the restaurant, the doormen right behind her
      r.ret -= 1;
      if (r.ret > 0) return;
      var xp = Math.round(c.xp * st.reward * (1 + (r.level - 1) * 0.08));
      var grana = Math.round(c.grana * st.reward * (1 + (r.level - 1) * 0.06) * (0.8 + rand(s) * 0.4));
      s.grana += grana; s.totalGrana += grana; r.escapes += 1;
      if (c.boss) { r.bossWins += 1; r.meter = 0; event(s, 'runBossWin'); }
      else r.meter = Math.min(RUN.bossEvery, r.meter + 1);
      s.lastLoot = 'Bolsa recuperada! Os porteiros seguraram o ' + c.name + ' e chamaram a polícia · +' + grana + ' grana';
      event(s, 'escape', { grana: grana });
      r.xp += xp;
      while (r.xp >= runXpToNext(r.level)) { r.xp -= runXpToNext(r.level); r.level += 1; event(s, 'runLevel', r.level); }
      startRun(s);
      return;
    }

    var v = runSpeed(s), t = thiefSpeed(s);
    r.dist += v;
    r.gap += (t - v) + (rand(s) - 0.5) * RUN.noise;
    var forkAt = st.forks[r.forkN];
    if (forkAt != null && r.dist >= forkAt) { // a crowd: she can't see him and must pick a side
      r.forkN += 1;
      if (rand(s) < (r.medal ? CENTRO.medalha.forkRight : RUN.forkRight)) { r.fork = 1; r.gap -= RUN.forkWin; event(s, 'fork', r.medal ? 'medal' : 'right'); }
      else { r.fork = 2; r.gap += RUN.forkLose; event(s, 'fork', 'left'); }
    } else if (rand(s) < st.obstacle) {
      var ob = st.obstacles[Math.floor(rand(s) * st.obstacles.length)];
      if (rand(s) < dodgeChance(s)) s.lastRun = { kind: 'dodge', what: ob };
      else { r.gap += RUN.trip * (st.trip || 1) * (1 + rand(s)); s.lastRun = { kind: 'trip', what: ob }; }
      var gc = snackFx(s).garcom;
      if (gc && r.gap > 0 && rand(s) < gc) { r.gap -= RUN.trip; event(s, 'garcom'); } // a friendly waiter trips the thief
    }
    if (st.slip && r.gap > 0 && rand(s) < st.slip) { r.gap -= RUN.trip; event(s, 'slip'); } // rain: the thief slips too
    if (r.spray && !r.sprayed && r.gap > 0 && r.gap <= CENTRO.spray.near) { // close enough for the pepper spray
      r.sprayed = 1;
      if (rand(s) < CENTRO.spray.chance) { r.gap = 0; event(s, 'spray'); }
    }
    if (r.gap <= 0) { // she reaches him and grabs the bag back
      r.gap = 0; r.phase = 'return'; r.ret = snackFx(s).ret || RUN.returnSec;
      s.lastLoot = 'Pegou a bolsa de volta! Agora os porteiros acham que ela saiu sem pagar...';
      event(s, 'grab');
    } else if (r.gap >= (st.loseGap || RUN.loseGap) || r.dist >= RUN.length) { // he vanished in the crowd; nothing lost but time
      r.caught += 1; r.stun = r.fan ? DEZ.leque.stunSec : RUN.stunSec;
      r.meter = Math.max(0, r.meter - 3);
      s.lastLoot = 'O ' + c.name + ' sumiu no meio da ' + st.name + '! Rosângela volta ao restaurante e tenta de novo.';
      event(s, 'caught');
    }
  }

  // Cosmetics: shown in the shop, not sold in the beta (we count interest).
  var COSTUMES = [
    { id: 'pirata', name: 'Fantasia de Pirata de Bloco' },
    { id: 'baiana', name: 'Fantasia de Baiana Estilosa' },
    { id: 'super-heroi', name: 'Super-Herói de Bloco' },
    { id: 'malandro', name: 'Terno de Malandro' },
    { id: 'abada-ouro', name: 'Abadá Dourado VIP' }
  ];

  // Real beach-safety tips the Plantão Sangue gives when a summer villain shows up.
  var TIPS = {
    'ladrao-canga': ['Dica do Plantão: não deixa celular e carteira sozinhos na canga enquanto vai pro mar!', 'Foi dar um mergulho? Leva só o necessário. O Ladrão de Canga agradece... mas não!'],
    'ambulante': ['Olha o Mate Tigrão! Olha o Biscoito Bobo! O ambulante mais barulhento da orla chegou!'],
    'guarda-sol': ['Dica do Plantão: dia de vento? Finca bem o guarda-sol na areia, senão ele sai voando!'],
    'agua-viva': ['Dica do Plantão: queimou com água-viva? Não esfrega! Lava com água do mar e procura o salva-vidas.'],
    'sol-de-rachar': ['Dica do Plantão: protetor solar, chapéu e muita água! O sol do Rio no verão não perdoa!', 'Insolação não é brincadeira: sombra entre 10h e 16h, minha gente!'],
    'vala': ['Dica do Plantão: pego pela vala? NÃO nade contra! Nade de lado, paralelo à praia, até sair.', 'Cansou na vala? Flutua e acena pro salva-vidas! E desconfia daquela faixa de mar calminha sem onda!', 'Dica do Plantão: nade sempre perto do posto do salva-vidas!'],
    'ressaca': ['Bandeira vermelha é pra respeitar! Hoje o mar não está pra peixe, nem pra você!', 'Dica do Plantão: banho de mar à noite? Nem pensar! Não dá pra ver corrente nem buraco.']
  };

  var LINES = {
    runStart: ['Plantão Sangue no Centro! Roubaram a bolsa de uma bancária do Banco da Brasa dentro de um restaurante na Rua do Ouvidor!', 'Bolinha, corre pro Ouvidor! Hora do almoço e tem perseguição ao vivo!', 'O 13º caiu e o Centro virou um formigueiro! E tem gente de olho na bolsa da bancária!', 'Intervalo comercial! Banco da Brasa: manda brasa no seu crédito! Voltamos com a perseguição!'],
    start: ['Bom dia, Rio! O Plantão Sangue está de olho na orla!', 'Atenção! Movimentação suspeita no calçadão!'],
    kill: ['PÁ! Mais um que vai pro mar!', 'Que chapéu! Domínio no peito e bolada, minha gente!', 'Bota o close nele, Bolinha!', 'É o Plantão Sangue mostrando a verdade!'],
    viral: ['URGENTE! Um inimigo VIRAL apareceu! Todo mundo filmando!', 'Isso vai dar audiência! Bolinha, não para de gravar!'],
    boss: ['PLANTÃO URGENTE! O Chefe do Arrastão está na orla!', 'O chefão chegou! Que coincidência a câmera já estar aqui, né?'],
    bossWin: ['INACREDITÁVEL! O arrastão foi desmontado ao vivo!', 'Copacabana respira! Mas o Plantão volta depois dos comerciais!'],
    faint: ['Desmaiou no calçadão! Alguém traz um Mate Tigrão!', 'Que fase! Nosso herói foi pro chão!'],
    level: ['Subiu de nível! O Rio está vendo!', 'Nível novo! O Plantão já quer exclusiva!'],
    tired: ['Acabou o pique! Hora de descansar na sombra.'],
    escape: ['Os porteiros seguraram o meliante! Alguém chama a polícia!', 'Bolsa recuperada! E o restaurante descobriu que ela não saiu sem pagar!', 'O 13º da Rosângela está salvo! Feliz Natal, Trombadão... na delegacia!', 'Bolinha, filma os porteiros segurando o ladrão! Que coincidência a câmera estar aqui, né?'],
    stage0: ['Hora do almoço no Ouvidor! Restaurante lotado, e tem gente de olho na bolsa da bancária!'],
    stage1: ['Liquidação de Natal no Centro! Sacola pra todo lado, Papai Noel de loja e fila do presente. E o Trombadão no meio!', 'Plantão Sangue na Liquidação de Natal! O 13º caiu e a Rua do Ouvidor virou um formigueiro!'],
    stage2: ['TORÓ DE VERÃO no Centro! Céu preto às quatro da tarde, poça em toda esquina... e a perseguição continua!', 'Olha o guarda-chuva! Dez reais! O Centro inteiro correndo da chuva, menos a Rosângela!'],
    stage3: ['Sexta à noite no Ouvidor! Mesa na calçada, roda de samba e a turma saindo do trabalho. Perfeito pro Trombadão sumir!', 'Sextou no Centro! E o Plantão Sangue está ao vivo da Rua do Ouvidor!'],
    garcom: ['O garçom amigo passou a rasteira no Trombadão! Freguês de casa é outra coisa!', 'Os garçons do Ouvidor fecharam a passagem do ladrão! A Rosângela é cliente de casa!'],
    chopp: ['Saiu um chopp gelado no quiosque do Seu Tião! A altinha vai ficar torta, mas no Ouvidor os garçons agora são amigos!', 'Chopp na mesa! Bolinha, filma a bola caindo! Beba com moderação, minha gente!'],
    slip: ['ESCORREGOU! O Trombadão pisou na poça e foi de bunda no chão!', 'Chão molhado não perdoa ninguém! O ladrão escorregou!'],
    caught: ['Sumiu na multidão do almoço! Rua do Ouvidor ao meio-dia não é brincadeira!', 'Perdeu ele de vista! Mas a Rosângela não desiste!'],
    runBoss: ['URGENTE! Foi o Rei do Ouvidor em pessoa que levou a bolsa!', 'O Rei do Ouvidor atacou no restaurante! Que coincidência a câmera estar no Centro, né?'],
    runBossWin: ['INACREDITÁVEL! Rosângela pegou a bolsa de volta do Rei do Ouvidor!', 'O Rei do Ouvidor foi segurado pelos porteiros! O Plantão volta depois dos comerciais!'],
    alert: ['"Moça, roubaram sua bolsa!" Alguém avisou e a Rosângela já saiu correndo!', 'Um cliente gritou: o ladrão está saindo do restaurante com a bolsa!'],
    forkMedal: ['Com a medalha de Nossa Senhora Aparecida no peito, ela escolheu a direita! Lá está ele!', 'A medalhinha não falha: direita! O ladrão está logo ali!'],
    spray: ['PSSSHHH! Spray de pimenta! O ladrão espirrou tanto que largou a bolsa!', 'ATCHIM! O ladrão não aguentou a pimenta e soltou a bolsa no chão!'],
    forkRight: ['Não dava pra ver nada na multidão... graças a Deus ela escolheu a direita! Lá está ele!', 'Direita! Intuição de bancária: o ladrão está logo ali!'],
    forkLeft: ['Foi pela esquerda... nada! Volta, Rosângela, volta!', 'Esquerda? Só tem fila do 13º aqui! Perdeu uns metros!'],
    grab: ['PEGOU! A bolsa voltou pra dona!', 'Rosângela arrancou a bolsa do meliante!'],
    porteiros: ['Os porteiros do restaurante estão correndo atrás dela! Acharam que ela saiu sem pagar!'],
    runLevel: ['A bancária está mais rápida! Nível novo!'],
    miss: ['OLHA O MATE TIGRÃO! MATE TIGRÃO GELADINHO! O jogador de altinha deixou a bola cair!', 'O grito do ambulante fez o golpe passar raspando!'],
    bola: ['BOLADA! A bola do futevôlei acertou em cheio! Pede desculpa, galera!', 'Futevôlei sem noção na área! Bolada no meio da roda!'],
    burn: ['Insolação! O Sol de Rachar torrou um pouco do pique!'],
    biscoito: ['O pombo largou o Biscoito Bobo roubado! Justiça na orla!', 'Recuperado! O Biscoito Bobo volta pro dono!']
  };

  /* Seeded random number generator (mulberry32). State is one integer. */
  function rand(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function newState(now, seed) {
    return {
      v: 1, created: now, lastTick: now,
      rng: (seed == null ? (now % 2147483647) : seed) | 0,
      level: 1, xp: 0, grana: 0, hp: 60,
      cord: 0, abada: 0, boia: 0, toalha: 0, oculos: 0, sun: 0, snack: '', snackLeft: 0, mates: 5, autoMate: true,
      diff: 0, hunting: true, pique: PIQUE_MAX, piqueAcc: 0,
      kioskLevel: 1, kioskStock: 0, kioskAcc: 0,
      enemy: null, bossMeter: 0, bossWins: 0, faintLeft: 0,
      kills: 0, bestiary: {}, totalGrana: 0, lastLoot: '',
      area: 0, run: newRun(),
      log: [], events: []
    };
  }
  // Saves from before phase 2 get the new fields.
  function migrate(s) { if (s.enemy && !ENEMIES[s.enemy.id]) s.enemy = null; if (s.boia == null) s.boia = 0; if (!s.run) s.run = newRun(); if (s.area == null) s.area = 0; if (s.sun == null) s.sun = s.run.sun || 0; if (s.toalha == null) { s.toalha = 0; s.oculos = 0; } if (s.snackLeft == null) { s.snack = ''; s.snackLeft = 0; } if (s.run.fan == null) s.run.fan = 0; if (s.run.medal == null) { s.run.medal = 0; s.run.spray = 0; s.run.sprayed = 0; } if (!s.run.phase) { s.run.phase = 'chase'; s.run.ret = 0; s.run.fork = 0; } if (s.run.stage == null) { s.run.stage = 0; s.run.forkN = s.run.fork ? 1 : 0; } return s; }

  function xpToNext(level) { return Math.round(70 * Math.pow(level, 2.3)); }
  function maxHp(s) { return Math.round((60 + (s.level - 1) * 12) * (1 + ABADAS[s.abada].hp)); }
  function heroAtk(s) { return (8 + (s.level - 1) * 1.45) * (1 + CORDS[s.cord].atk) * (1 + (snackFx(s).atk || 0)); }
  function heroDef(s) { return Math.max(0, Math.min(0.6, ABADAS[s.abada].def + (snackFx(s).def || 0))); } // share of damage blocked
  function kioskRate(s) { return 300 * s.kioskLevel * (1 + 0.15 * (s.kioskLevel - 1)); } // grana per hour
  // Seu Tião's menu: each kiosk upgrade puts one carioca kiosk classic on the menu (owner, 2 Dec; the rate formula
  // above is unchanged, so the economy and the bot tests stay the same). Chopp is sold to the adult customers only:
  // the hero never drinks and it gives no bonus (owner's call: "é um clássico carioca"). No real brands.
  var KIOSK_MENU = [
    { lvl: 2, id: 'coco', name: 'Água de Coco' },
    { lvl: 3, id: 'chopp', name: 'Chopp Gelado' },
    { lvl: 4, id: 'pastel', name: 'Pastel de Queijo' },
    { lvl: 5, id: 'espetinho', name: 'Espetinho de Queijo Coalho' },
    { lvl: 6, id: 'suco', name: 'Suco Natural' },
    { lvl: 7, id: 'bolinho-feijoada', name: 'Bolinho de Feijoada' },
    { lvl: 8, id: 'batata', name: 'Batata Frita' },
    { lvl: 9, id: 'pastel-camarao', name: 'Pastel de Camarão com Requeijão' },
    { lvl: 10, id: 'gurjao', name: 'Gurjão de Peixe' },
    { lvl: 11, id: 'dadinho', name: 'Dadinho de Tapioca' },
    { lvl: 12, id: 'acai', name: 'Açaí na Tigela' },
    { lvl: 13, id: 'picole', name: 'Picolé de Fruta' },
    { lvl: 14, id: 'camarao', name: 'Camarão ao Alho e Óleo' },
    { lvl: 15, id: 'sanduiche', name: 'Sanduíche Natural' },
    { lvl: 16, id: 'samba', name: 'Roda de Samba ao Vivo' },
    { lvl: 17, id: 'moqueca', name: 'Moqueca Gourmet' }
  ];
  // Pedidos no quiosque (owner, 2 Dec: "vamos fazer brincadeiras, beber o chopp piora a altinha mas melhora ... convencer
  // os garçons no ouvidor"). Each dish can be ordered: one at a time, it lasts 1h of rolê (like the protetor) and has an
  // upside and a joke downside. Chopp: the owner's call; adults only, the altinha gets worse, the Ouvidor waiters and
  // doormen get friendlier. Effects: atk/def/crit/rest (Copacabana), spd/dodge (chase), noBurn, pomboX (pombo weight),
  // garcom (chance a waiter trips the thief at an obstacle), ret (seconds back to the restaurant).
  var DISH_FX = {
    coco: { rest: 0.05, noBurn: 1, spd: -0.03, txt: 'Hidrata: o Sol de Rachar não queima o pique, +5% de vida entre brigas. Mas a Rosângela vai ao banheiro toda hora: -3% de velocidade' },
    chopp: { atk: -0.2, garcom: 0.1, ret: 3, txt: 'A altinha fica torta: -20% de ataque. Mas no Ouvidor os garçons viram amigos: às vezes passam a rasteira no ladrão, e os porteiros liberam em 3s' },
    pastel: { atk: 0.15, crit: -0.05, txt: '+15% de ataque. Mão engordurada: a bola escorrega, -5% de crítico' },
    espetinho: { def: 0.1, spd: -0.02, txt: '+10% de defesa. Pesadinho: -2% de velocidade na corrida' },
    suco: { spd: 0.03, dodge: 0.05, atk: -0.05, txt: '+3% de velocidade e +5% de desvio na corrida. Zen demais: -5% de ataque' },
    batata: { crit: 0.08, pomboX: 3, txt: '+8% de crítico. Mas os pombos querem sua batata: aparecem 3 vezes mais' },
    'bolinho-feijoada': { def: 0.12, rest: 0.06, atk: 0.08, spd: -0.06, txt: '+12% de defesa, +8% de ataque e +6% de vida entre brigas. Bate a moleza de sábado: -6% de velocidade na corrida' },
    'pastel-camarao': { atk: 0.25, def: -0.1, txt: '+25% de ataque. Pesadão: -10% de defesa' },
    gurjao: { rest: 0.08, pomboX: 2, txt: '+8% de vida entre brigas. Cheiro de peixe frito: pombos em dobro' },
    dadinho: { crit: 0.05, dodge: 0.05, rest: -0.03, txt: '+5% de crítico e +5% de desvio. Viciante: você para pra pedir mais, -3% de vida entre brigas' },
    acai: { atk: 0.2, spd: 0.03, def: -0.05, txt: '+20% de ataque e +3% de velocidade. Bigode roxo: -5% de defesa (ninguém leva você a sério)' },
    picole: { noBurn: 1, dodge: 0.05, atk: -0.05, txt: 'Refresca: o Sol de Rachar não queima o pique, +5% de desvio. Dor de cabeça de sorvete: -5% de ataque' },
    camarao: { atk: 0.3, crit: 0.05, def: -0.1, txt: '+30% de ataque e +5% de crítico. Demora pra chegar e você briga com a boca cheia: -10% de defesa' },
    sanduiche: { rest: 0.06, def: 0.05, crit: -0.03, txt: '+6% de vida entre brigas e +5% de defesa. Natureba demais: -3% de crítico' },
    samba: { atk: 0.15, spd: 0.04, garcom: 0.15, rest: -0.05, txt: '+15% de ataque, +4% de velocidade e os garçons sambam do seu lado. Sambou demais: -5% de vida entre brigas' },
    moqueca: { atk: 0.2, def: 0.15, rest: 0.1, spd: -0.05, txt: '+20% de ataque, +15% de defesa, +10% de vida entre brigas. Pesada: -5% de velocidade na corrida' }
  };
  var SNACK_SECS = 3600;
  function dishCost(d) { return Math.round(100 * Math.pow(1.6, d.lvl - 2)); }
  function dish(id) { for (var i = 0; i < KIOSK_MENU.length; i++) if (KIOSK_MENU[i].id === id) return KIOSK_MENU[i]; return null; }
  function snackFx(s) { return (s.snackLeft > 0 && DISH_FX[s.snack]) || {}; }
  function orderDish(s, id) {
    var d = dish(id);
    if (!d || d.lvl > s.kioskLevel || s.grana < dishCost(d)) return false;
    s.grana -= dishCost(d); s.snack = id; s.snackLeft = SNACK_SECS; return true;
  }
  function kioskMenu(s) { return KIOSK_MENU.filter(function (m) { return m.lvl <= s.kioskLevel; }); }
  function nextKioskDish(s) { for (var i = 0; i < KIOSK_MENU.length; i++) if (KIOSK_MENU[i].lvl === s.kioskLevel + 1) return KIOSK_MENU[i]; return null; }
  function kioskUpgradeCost(s) { return Math.round(250 * Math.pow(2.1, s.kioskLevel - 1)); }
  function unlockedDiffs(s) { return DIFFS.filter(function (d) { return phaseUnlocked(s, phaseOf(0, d.id)); }); }

  /* The Rolê path (owner, 2 Dec: "precisamos criar uma ordem mais clara"): one numbered path of 8 phases that alternates
     Copacabana (jogador de altinha) and the Centro (bancária). Each phase has one goal; meeting it opens the next phase.
     Any open phase can be replayed. The Copacabana difficulties and the Ouvidor stages are now just phases on this path. */
  var PHASES = [
    { area: 0, sub: 0, goal: 'level', need: 6, goalTxt: 'Jogador de altinha no nível 6' },
    { area: 0, sub: 1, goal: 'bossWins', need: 1, goalTxt: 'Desmontar 1 Arrastão' },
    { area: 1, sub: 0, goal: 'runLevel', need: 8, goalTxt: 'Bancária no nível 8' },
    { area: 0, sub: 2, goal: 'level', need: 20, goalTxt: 'Jogador de altinha no nível 20' },
    { area: 1, sub: 1, goal: 'runLevel', need: 16, goalTxt: 'Bancária no nível 16' },
    { area: 0, sub: 3, goal: 'level', need: 30, goalTxt: 'Jogador de altinha no nível 30' },
    { area: 1, sub: 2, goal: 'runLevel', need: 25, goalTxt: 'Bancária no nível 25' },
    { area: 1, sub: 3, goal: 'reiWins', need: 10, goalTxt: 'Prender o Rei do Ouvidor 10 vezes' }
  ];
  function phaseOf(area, sub) { for (var i = 0; i < PHASES.length; i++) if (PHASES[i].area === area && PHASES[i].sub === sub) return i; return -1; }
  function phaseName(i) { var p = PHASES[i]; return p.area === 0 ? 'Copacabana · ' + DIFFS[p.sub].name : 'Centro · ' + STAGES[p.sub].name; }
  function goalHave(s, i) { var g = PHASES[i].goal; return g === 'level' ? s.level : g === 'bossWins' ? s.bossWins : g === 'runLevel' ? s.run.level : s.run.bossWins; }
  // Beating an Arrastão also counts for phase 1 (in real play it takes ~100 kills, far past level 6).
  function goalMet(s, i) { return goalHave(s, i) >= PHASES[i].need || (i === 0 && s.bossWins > 0); }
  function phaseUnlocked(s, i) {
    if (i < 0 || i >= PHASES.length) return false;
    for (var k = 0; k < i; k++) if (!goalMet(s, k)) return false;
    return true;
  }
  function openPhases(s) { var n = 0; while (n < PHASES.length && phaseUnlocked(s, n)) n++; return n; }
  function currentPhase(s) { return phaseOf(s.area, s.area === 0 ? s.diff : s.run.stage); }
  function setPhase(s, i) {
    if (!phaseUnlocked(s, i)) return false;
    var p = PHASES[i];
    if (p.area === 1) { s.run.stage = p.sub; if (s.area === 1) { if (!s.run.stun) startRun(s); } else setArea(s, 1); }
    else { s.diff = p.sub; s.enemy = null; setArea(s, 0); }
    return true;
  }

  function event(s, kind, extra) {
    s.events.push({ kind: kind, extra: extra || null });
    if (s.events.length > 40) s.events.shift();
  }

  function pickEnemy(s, forceBoss) {
    var d = DIFFS[s.diff];
    var id;
    if (forceBoss) id = 'chefe-arrastao';
    else {
      var pool = Object.keys(ENEMIES).filter(function (k) { return !ENEMIES[k].boss && (ENEMIES[k].minDiff || 0) <= s.diff; });
      var px = snackFx(s).pomboX || 1, wt = function (k) { return ENEMIES[k].weight * (k === 'pombo-brigao' ? px : 1); };
      var total = pool.reduce(function (a, k) { return a + wt(k); }, 0);
      var r = rand(s) * total;
      id = pool[pool.length - 1];
      for (var i = 0; i < pool.length; i++) { r -= wt(pool[i]); if (r < 0) { id = pool[i]; break; } }
    }
    var e = ENEMIES[id];
    var viral = !e.boss && rand(s) < VIRAL_CHANCE;
    var lv = 1 + (s.level - 1) * 0.18;
    var hp = Math.round(e.hp * d.mult * lv * (viral ? 3 : 1));
    var atk = e.atk * d.mult * (1 + (s.level - 1) * 0.16) * (viral ? 2 : 1);
    s.enemy = { id: id, hp: hp, maxHp: hp, atk: atk, viral: viral, boss: !!e.boss };
    if (TIPS[id] && rand(s) < 0.35) event(s, 'tip', id);
    if (viral) event(s, 'viral', id);
    if (e.boss) event(s, 'boss', id);
  }

  function gainXp(s, xp) {
    s.xp += xp;
    while (s.xp >= xpToNext(s.level)) {
      s.xp -= xpToNext(s.level);
      s.level += 1;
      s.hp = maxHp(s);
      event(s, 'level', s.level);
    }
  }

  function killEnemy(s) {
    var en = s.enemy, base = ENEMIES[en.id], d = DIFFS[s.diff];
    var mult = d.reward * (en.viral ? 5 : 1);
    var xp = Math.round(base.xp * mult * (1 + (s.level - 1) * 0.05));
    var grana = Math.round(base.grana * mult * (1 + (s.level - 1) * 0.04) * (0.8 + rand(s) * 0.4));
    s.grana += grana; s.totalGrana += grana;
    s.kills += 1;
    s.bestiary[en.id] = (s.bestiary[en.id] || 0) + 1;
    s.lastLoot = base.name + (en.viral ? ' VIRAL' : '') + ' · +' + grana + ' grana';
    if (en.id === 'pombo-brigao' && rand(s) < BISCOITO.dropChance) {
      var bonus = grana * BISCOITO.dropGrana; // the recovered packet is worth twice the kill
      s.grana += bonus; s.totalGrana += bonus;
      s.biscoitos = (s.biscoitos || 0) + 1;
      s.lastLoot += ' · recuperou um Biscoito Bobo (+' + bonus + ' grana)';
      event(s, 'biscoito');
    }
    if (en.boss) { s.bossWins += 1; s.bossMeter = 0; s.mates += 3; event(s, 'bossWin', en.id); }
    else s.bossMeter = Math.min(BOSS_KILLS, s.bossMeter + 1);
    event(s, 'kill', { id: en.id, viral: en.viral, grana: grana });
    gainXp(s, xp);
    s.enemy = null;
  }

  /* Advance one second of game time. */
  function tick(s) {
    // Kiosk sells all the time, up to its cap.
    var cap = kioskRate(s) * KIOSK_CAP_H;
    if (s.kioskStock < cap) {
      s.kioskAcc += kioskRate(s) / 3600;
      if (s.kioskAcc >= 1) { var add = Math.floor(s.kioskAcc); s.kioskAcc -= add; s.kioskStock = Math.min(cap, s.kioskStock + add); }
    }

    if (!s.hunting || s.pique <= 0) {
      if (s.hunting && s.pique <= 0) { s.hunting = false; event(s, 'tired'); }
      s.piqueAcc += 1;
      if (s.piqueAcc >= PIQUE_REGEN_SEC) { s.piqueAcc = 0; s.pique = Math.min(PIQUE_MAX, s.pique + 1); }
      s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * 0.02);
      s.enemy = null;
      return;
    }

    // Hunting uses 1 minute of pique per 60 seconds.
    s.piqueAcc += 1;
    if (s.piqueAcc >= 60) {
      s.piqueAcc = 0; s.pique -= 1;
      if (s.pique <= 0) { s.pique = 0; s.hunting = false; s.enemy = null; event(s, 'tired'); return; }
    }

    if (s.sun > 0) s.sun -= 1; // the protetor wears off only while out on the rolê
    if (s.snackLeft > 0) s.snackLeft -= 1;
    if (s.area === 1) { runTick(s); return; }

    if (s.faintLeft > 0) {
      s.faintLeft -= 1;
      if (s.faintLeft === 0) s.hp = maxHp(s);
      return;
    }

    if (!s.enemy) { // one second to walk to the next one, catching breath on the way
      s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * Math.max(0.02, 0.08 + TOALHAS[s.toalha].rest + (snackFx(s).rest || 0)));
      pickEnemy(s, s.bossMeter >= BOSS_KILLS); return;
    }

    // Hero hits (the Ambulante do Grito sometimes makes him miss: "OLHA O MATE TIGRÃO!").
    var foe = ENEMIES[s.enemy.id];
    if (foe.distract && rand(s) < foe.distract) { s.lastHit = { dmg: 0, miss: true }; event(s, 'miss'); }
    else {
    var crit = rand(s) < 0.1 + OCULOS[s.oculos].crit + (snackFx(s).crit || 0) ? 2 : 1;
    var dmg = heroAtk(s) * (0.85 + rand(s) * 0.3) * crit;
    s.enemy.hp -= dmg;
    s.lastHit = { dmg: Math.round(dmg), crit: crit > 1 };
    if (s.enemy.hp <= 0) { killEnemy(s); return; }
    }
    // A stray futevôlei ball, now and then.
    if (rand(s) < BOLA.chance) { s.hp -= maxHp(s) * BOLA.dmg; event(s, 'bola'); if (s.hp <= 1) s.hp = 1; }

    // Enemy hits back every other second.
    s.enemy.turn = (s.enemy.turn || 0) + 1;
    if (s.enemy.turn % 2) return;
    var taken = Math.max(1, s.enemy.atk * (0.8 + rand(s) * 0.4) * (1 - heroDef(s)));
    if (s.boia && ENEMIES[s.enemy.id].sea) taken *= BOIA.cut;
    if (s.sun > 0 && ENEMIES[s.enemy.id].burn) taken *= PROTETOR.solCut;
    s.hp -= taken;
    var en0 = ENEMIES[s.enemy.id];
    if (en0.burn && !(s.sun > 0) && !snackFx(s).noBurn && s.pique > 1 && rand(s) < en0.burn) { s.pique -= 1; s.burns = (s.burns || 0) + 1; event(s, 'burn'); }

    if (s.autoMate && s.hp < maxHp(s) * 0.4 && s.mates > 0) {
      s.mates -= 1; s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * 0.6); event(s, 'mate');
    }
    if (s.hp <= 0) {
      s.hp = 0; s.faintLeft = TOALHAS[s.toalha].faint; s.enemy = null; s.faints = (s.faints || 0) + 1;
      s.bossMeter = Math.max(0, s.bossMeter - 10);
      event(s, 'faint');
    }
  }

  /* Run elapsed real time. Returns a summary of what happened. */
  function catchUp(s, now) {
    var secs = Math.floor((now - s.lastTick) / 1000);
    if (secs <= 0) return null;
    var capped = Math.min(secs, TICK_CAP);
    migrate(s);
    var before = { level: s.level, grana: s.grana, kills: s.kills, kiosk: s.kioskStock, bossWins: s.bossWins, escapes: s.run.escapes, caught: s.run.caught, runLevel: s.run.level, runBoss: s.run.bossWins };
    for (var i = 0; i < capped; i++) tick(s);
    s.lastTick += secs * 1000;
    return {
      secs: secs, capped: capped,
      levels: s.level - before.level, grana: s.grana - before.grana,
      kills: s.kills - before.kills, kiosk: s.kioskStock - before.kiosk, bossWins: s.bossWins - before.bossWins,
      escapes: s.run.escapes - before.escapes, caught: s.run.caught - before.caught,
      runLevels: s.run.level - before.runLevel, runBossWins: s.run.bossWins - before.runBoss
    };
  }

  /* Player actions. Each returns true if it worked. */
  function buyCord(s) { var n = CORDS[s.cord + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.cord += 1; return true; }
  function buyAbada(s) { var n = ABADAS[s.abada + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.abada += 1; return true; }
  function buyBoia(s) { if (s.boia || s.grana < BOIA.cost) return false; s.grana -= BOIA.cost; s.boia = 1; return true; }
  function buyMates(s, n) { var c = MATE_COST * n; if (s.grana < c) return false; s.grana -= c; s.mates += n; return true; }
  function setArea(s, a) {
    if (a === 1 && !ouvidorOpen(s)) return false;
    if (a !== 0 && a !== 1) return false;
    if (s.area === a) return true;
    s.area = a; s.enemy = null;
    if (a === 1 && !s.run.stun) startRun(s);
    return true;
  }
  function buyPanetone(s) {
    if (!ouvidorOpen(s) || s.grana < DEZ.panetone.cost || s.pique >= PIQUE_MAX) return false;
    s.grana -= DEZ.panetone.cost; s.pique = Math.min(PIQUE_MAX, s.pique + DEZ.panetone.pique); return true;
  }
  function buyProtetor(s) {
    if (s.grana < PROTETOR.cost || s.sun > 0) return false;
    s.grana -= PROTETOR.cost; s.sun = PROTETOR.secs; return true;
  }
  function buyToalha(s) { var n = TOALHAS[s.toalha + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.toalha += 1; return true; }
  function buyOculos(s) { var n = OCULOS[s.oculos + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.oculos += 1; return true; }
  function buyMedalha(s) {
    if (!ouvidorOpen(s) || s.grana < CENTRO.medalha.cost || s.run.medal) return false;
    s.grana -= CENTRO.medalha.cost; s.run.medal = 1; return true;
  }
  function buySpray(s) {
    if (!ouvidorOpen(s) || s.grana < CENTRO.spray.cost || s.run.spray) return false;
    s.grana -= CENTRO.spray.cost; s.run.spray = 1; return true;
  }
  function buyLeque(s) {
    if (!ouvidorOpen(s) || s.grana < DEZ.leque.cost || s.run.fan) return false;
    s.grana -= DEZ.leque.cost; s.run.fan = 1; return true;
  }
  function buyShoes(s) { var n = SHOES[s.run.shoes + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.run.shoes += 1; return true; }
  function buyBiscoito(s) {
    if (s.grana < BISCOITO.cost || s.pique >= PIQUE_MAX) return false;
    s.grana -= BISCOITO.cost; s.pique = Math.min(PIQUE_MAX, s.pique + BISCOITO.pique); return true;
  }
  function collectKiosk(s) { var g = s.kioskStock; if (g <= 0) return 0; s.grana += g; s.totalGrana += g; s.kioskStock = 0; return g; }
  function upgradeKiosk(s) { var c = kioskUpgradeCost(s); if (s.grana < c) return false; s.grana -= c; s.kioskLevel += 1; return true; }
  function setDiff(s, id) { if (!unlockedDiffs(s).some(function (d) { return d.id === id; })) return false; s.diff = id; s.enemy = null; return true; }
  function setHunting(s, on) { if (on && s.pique <= 0) return false; s.hunting = !!on; if (!on) s.enemy = null; return true; }

  function tip(id, r) { var l = TIPS[id]; return l ? l[Math.floor(r * l.length) % l.length] : ''; }
  function line(kind, r) { var l = LINES[kind] || LINES.kill; return l[Math.floor(r * l.length) % l.length]; }

  function valid(s) {
    var nums = ['level', 'xp', 'grana', 'hp', 'pique', 'mates', 'kioskStock', 'kills', 'bossMeter', 'boia', 'toalha', 'oculos', 'sun', 'snackLeft'];
    for (var i = 0; i < nums.length; i++) { var v = s[nums[i]]; if (typeof v !== 'number' || !isFinite(v) || v < 0) return nums[i]; }
    if (s.hp > maxHp(s) + 0.001) return 'hp>max';
    if (s.pique > PIQUE_MAX) return 'pique>max';
    if (s.snack && !DISH_FX[s.snack]) return 'snack';
    if (!TOALHAS[s.toalha]) return 'toalha'; if (!OCULOS[s.oculos]) return 'oculos';
    if (s.run) {
      var rn = ['level', 'xp', 'shoes', 'escapes', 'caught', 'dist', 'gap', 'meter', 'bossWins', 'stun', 'fan', 'ret', 'fork', 'forkN', 'stage', 'medal', 'spray', 'sprayed'];
      for (var k = 0; k < rn.length; k++) { var x = s.run[rn[k]]; if (typeof x !== 'number' || !isFinite(x) || x < 0) return 'run.' + rn[k]; }
      if (!SHOES[s.run.shoes]) return 'run.shoes';
      if (!STAGES[s.run.stage]) return 'run.stage';
      if (s.run.phase !== 'chase' && s.run.phase !== 'return') return 'run.phase';
    }
    return null;
  }

  root.RoleLogic = {
    TICK_CAP: TICK_CAP, PIQUE_MAX: PIQUE_MAX, BOSS_KILLS: BOSS_KILLS, KIOSK_CAP_H: KIOSK_CAP_H,
    DIFFS: DIFFS, ENEMIES: ENEMIES, CORDS: CORDS, ABADAS: ABADAS, COSTUMES: COSTUMES, MATE_COST: MATE_COST, BISCOITO: BISCOITO, TIPS: TIPS, tip: tip, DEZ: DEZ, buyPanetone: buyPanetone, buyProtetor: buyProtetor, PROTETOR: PROTETOR, TOALHAS: TOALHAS, OCULOS: OCULOS, buyToalha: buyToalha, buyOculos: buyOculos, buyLeque: buyLeque, buyMedalha: buyMedalha, buySpray: buySpray, CENTRO: CENTRO,
    RUN: RUN, SHOES: SHOES, CHASERS: CHASERS, STAGES: STAGES, stage: stage, unlockedStages: unlockedStages, setStage: setStage, migrate: migrate, newRun: newRun,
    runXpToNext: runXpToNext, runSpeed: runSpeed, thiefSpeed: thiefSpeed, dodgeChance: dodgeChance, ouvidorOpen: ouvidorOpen,
    setArea: setArea, buyShoes: buyShoes,
    newState: newState, tick: tick, catchUp: catchUp,
    xpToNext: xpToNext, maxHp: maxHp, heroAtk: heroAtk, heroDef: heroDef,
    kioskRate: kioskRate, kioskUpgradeCost: kioskUpgradeCost, unlockedDiffs: unlockedDiffs, PHASES: PHASES, phaseName: phaseName, goalHave: goalHave, goalMet: goalMet, phaseUnlocked: phaseUnlocked, openPhases: openPhases, currentPhase: currentPhase, setPhase: setPhase,
    buyCord: buyCord, buyAbada: buyAbada, buyBoia: buyBoia, BOIA: BOIA, buyMates: buyMates, DISH_FX: DISH_FX, dishCost: dishCost, orderDish: orderDish, snackFx: snackFx, SNACK_SECS: SNACK_SECS, buyBiscoito: buyBiscoito, collectKiosk: collectKiosk,
    upgradeKiosk: upgradeKiosk, KIOSK_MENU: KIOSK_MENU, kioskMenu: kioskMenu, nextKioskDish: nextKioskDish, setDiff: setDiff, setHunting: setHunting, line: line, valid: valid
  };
})(typeof window !== 'undefined' ? window : globalThis);
