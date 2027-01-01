/* Rolê: game rules and simulation. No DOM here, so it can be tested on its own.
   One tick = one second of game time. The same tick runs live and offline,
   so coming back after 3 hours gives the same result as watching for 3 hours. */
(function (root) {
  'use strict';

  var TICK_CAP = 8 * 3600;          // offline cap: 8 hours
  var PIQUE_MAX = 8 * 60;           // pique in minutes of hunting
  var PIQUE_BACK = 10;              // tired hero goes back by himself with this much pique
  var PIQUE_REGEN_SEC = 120;        // 1 minute of pique back every 2 minutes resting
  var KIOSK_MGR = { name: 'Dona Jurema', level: 5, cost: 20000, cut: 0.1 }; // kiosk manager (owner, 3 Dec)
  var KIOSK_CAP_H = 8;              // kiosk stores up to 8 hours of sales
  var BOSS_KILLS = 100;             // kills to fill the arrastão meter
  var VIRAL_CHANCE = 0.02;          // golden "viral" enemy

  var DIFFS = [
    { id: 0, name: 'Tranquilo', mult: 1,   reward: 1,   unlock: 1 },
    { id: 1, name: 'De Boa',    mult: 2.2, reward: 2.4, unlock: 6 },
    { id: 2, name: 'Sinistro',  mult: 3.2, reward: 4.5, unlock: 12 },
    { id: 3, name: 'Bandeira Vermelha', mult: 5.5, reward: 8, unlock: 20 },
    // Phases 9, 11 and 13 (owner, 2 Dec: "crie o maximo possivel"). telao = live scoreboard, fogos = fireworks bursts.
    { id: 4, name: 'Telão da Copa', mult: 6.2, reward: 10, unlock: 38, telao: true },
    { id: 5, name: 'Réveillon na Areia', mult: 7.5, reward: 13, unlock: 43, fogos: true },
    { id: 6, name: 'Paparazzi na Areia', mult: 9, reward: 17, unlock: 48 }
  ];
  // Telão da Copa: every 90 s of rolê the "Germânia" scores (enemies +6% each, up to 7 goals); after the 7th,
  // the "gol de honra" gives 60 s of double grana; the score resets every 12 min. Réveillon: 20 s of fireworks
  // every 2 min (double grana, enemies hit for half). Both run on s.showT, which only moves while out on the rolê.
  var TELAO = { goalEvery: 90, max: 7, step: 0.06, honra: 60, cycle: 720 };
  var FOGOS = { every: 120, secs: 20, grana: 2, atk: 0.5 };
  // Paparazzo: his flash dazes the hero for 1 s; each óculos tier blocks a third. furo = chance of triple grana.
  var PAPARAZZO = { furo: 0.12 };
  function copaShow(s) {
    var d = DIFFS[s.diff] || DIFFS[0], t = s.showT || 0, o = { gols: 0, honra: false, fogos: false, t: t };
    if (d.telao) { var c = t % TELAO.cycle, end = TELAO.max * TELAO.goalEvery; o.gols = Math.min(TELAO.max, Math.floor(c / TELAO.goalEvery)); o.honra = c >= end && c < end + TELAO.honra; o.honraLeft = o.honra ? end + TELAO.honra - c : 0; o.nextGol = o.gols < TELAO.max ? TELAO.goalEvery - c % TELAO.goalEvery : 0; }
    if (d.fogos) { var f = t % FOGOS.every; o.fogos = f >= FOGOS.every - FOGOS.secs; o.fogosIn = o.fogos ? 0 : FOGOS.every - FOGOS.secs - f; o.fogosLeft = o.fogos ? FOGOS.every - f : 0; }
    return o;
  }
  // Boia do Salva-vidas: one-time buy, halves the damage from the sea villains (A Vala, Ressaca).
  var BOIA = { cost: 40000, cut: 0.5 };
  // Tralhas (owner, 2 Dec: "continue construindo"): bought once, each with a joke. docs/SPEC.md "Itens novos".
  var GEAR = {
    canga: { name: 'Canga Estampada', cost: 2500, grana: 0.15, cangaX: 2, txt: '+15% de grana em cada briga na praia. Mas o Ladrão de Canga aparece 2 vezes mais' },
    pochete: { name: 'Pochete de Turista', cost: 4000, mate: 0.75, txt: 'O Mate Tigrão recupera 75% da vida (antes 60%). Custo: zero estilo' },
    bilhete: { name: 'Bilhete Quase Único', cost: 6000, ret: 2, fail: 0.1, centro: true, txt: 'No Centro, a volta com a bolsa fica 2s mais rápida. 1 em cada 10 vezes dá "saldo insuficiente" e ela volta a pé' },
    som: { name: 'Caixa de Som', cost: 9000, atk: 0.1, def: -0.05, txt: '+10% de ataque. Todo mundo reclama do pagode: -5% de defesa' },
    cadeira: { name: 'Cadeira de Praia', cost: 7000, regen: 1.5, txt: 'Descansando, o pique volta 50% mais rápido. Difícil é levantar depois' },
    ajudante: { name: 'Dona Marlene (ajudante)', cost: 15000, speed: 2 / 3, pay: 1.25, txt: 'A vizinha da barraca ao lado ajuda no quiosque: os Pedidos do Seu Tião levam 1/3 menos tempo e pagam 25% a mais. Cobra em fofoca' },
    garrafa: { name: 'Garrafinha d\'Água', cost: 6000, fase: 5, stairs: 0.12, txt: 'Na Escadaria da Lapa ela chega ao topo com mais fôlego: +12% de velocidade nos degraus. Dá pra beber no caminho (e a água é de verdade)' },
    guarda: { name: 'Guarda-chuva', cost: 8000, rain: 0.3, dry: 1.1, centro: true, txt: 'No Toró de Verão e no Granizo os tropeços doem bem menos (e o granizo acerta menos você). Em dia de sol ele espeta todo mundo: tropeços 10% piores' },
    // Itens de corrida (owner, 3 Dec: "mais itens que ajudem a Rosângela correndo"). docs/SPEC.md "Itens de corrida".
    xuxinha: { name: 'Xuxinha de Cabelo', cost: 3500, corrida: true, spd: 0.02, centro: true, txt: 'Cabelo preso, vento a favor: +2% de velocidade em toda corrida' },
    joelheira: { name: 'Joelheira de Vôlei', cost: 7000, corrida: true, trip: 0.65, centro: true, txt: 'Tropeçou, quicou, levantou: os tropeços atrasam 35% menos. Moda duvidosa' },
    grau: { name: 'Óculos de Grau', cost: 9000, corrida: true, lose: 8, centro: true, txt: 'Agora ela enxerga o ladrão de longe: ele só some 8 m mais adiante' },
    relogio: { name: 'Relógio Fitness do Paraguai', cost: 12000, corrida: true, start: 3, centro: true, txt: 'Vibra antes do bote: toda perseguição começa 3 m mais perto. Jura que ela já deu 80 mil passos' },
    megafone: { name: 'Megafone de Camelô', cost: 14000, corrida: true, chance: 0.03, pull: 3, centro: true, txt: 'PEGA LADRÃO! De vez em quando alguém do povo atrapalha a fuga dele' },
    // Itens de fase (owner, 3 Dec: "cada tipo de fase deve ter seus itens específicos"): work only in their stage.
    listafesta: { name: 'Lista da Dona Marlene', cost: 6000, stage: 13, premio: 0.2, txt: 'Nada fica pra trás e sobra troco: +20% de grana' },
    sacolao: { name: 'Conversa com o Gerente', cost: 8000, stage: 13, atraso: 0.8, txt: 'Porta já descendo? O gerente atende assim mesmo: atraso paga 80% em vez da metade' },
    bloquinho: { name: 'Bloquinho de Preços', cost: 14000, stage: 14, pechincha: 0.1, txt: 'Mostra o preço da loja ao lado: fecha negócio mais rápido' },
    rasteirinha: { name: 'Rasteirinha de Saara', cost: 11000, stage: 14, vel: 0.012, txt: 'Anda de loja em loja um pouco mais rápido (+1,2%)' },
    carrinhofeira: { name: 'Carrinho de Feira', cost: 30000, stage: 15, premio: 0.2, txt: 'Leva tudo de uma vez e ainda revende o excesso: +20% de grana' },
    fregues: { name: 'Fama de Freguesa Antiga', cost: 36000, stage: 15, pechincha: 0.1, txt: 'O vendedor já chega com desconto: fecha negócio mais rápido' },
    lupa: { name: 'Lupa de Colecionadora', cost: 13000, stage: 16, pechincha: 0.1, txt: 'Reconhece a peça de longe: acha mais rápido em cada loja' },
    vitrine: { name: 'Vitrine Cor-de-Rosa', cost: 28000, stage: 16, premio: 0.2, txt: 'A coleção exposta atrai oferta boa: +20% de grana' },
    granameia: { name: 'Dinheiro na Meia', cost: 7000, stage: 17, premio: 0.15, txt: 'Prevenido: sobra pro biscoito, +15% de grana' },
    chinelorampa: { name: 'Chinelo de Rampa', cost: 11000, stage: 17, vel: 0.02, txt: 'Gasto no ponto certo: sobe a rampa 2% mais rápido' },
    chapeujornal: { name: 'Chapéu de Jornal', cost: 15000, stage: 18, tombo: 0.6, txt: 'Sem sol na cara: tropeços atrasam 40% menos' },
    capasaco: { name: 'Capa de Saco', cost: 24000, stage: 18, her: 0.3, premio: 0.1, txt: 'Copo voador escorre e só acerta o outro; +10% de grana' },
    bandeirao: { name: 'Bandeira do Urubu', cost: 40000, stage: 19, premio: 0.2, txt: 'A Geral inteira abre alas: +20% de grana' },
    biscoitobolso: { name: 'Biscoito Bobo no Bolso', cost: 32000, stage: 19, vel: 0.015, txt: 'Combustível de geraldino: 1,5% mais rápido' },
    capacete: { name: 'Capacete de Obra', cost: 9000, stage: 12, her: 0.08, txt: 'Quase toda pedra de gelo quica no capacete e só o ladrão apanha' },
    galocha: { name: 'Galocha Amarela', cost: 6000, stage: 12, tombo: 0.6, txt: 'No gelo ninguém derruba: tropeços atrasam 40% menos' },
    balde: { name: 'Balde de Gelo', cost: 12000, stage: 12, premio: 0.2, txt: 'Ela recolhe o granizo e vende pro quiosque: +20% de grana' },
    // Roupas de academia (Maromba na Orla): invented brands, no logos. Only the one she wears counts (roupa, rBonus, rSerie).
    olimpico: { name: 'Conjunto Olímpico de Feira', cost: 8000, stage: 20, roupa: true, rBonus: 0.08, rSerie: 0.02, txt: 'O básico que encolhe na primeira lavagem' },
    nicecorre: { name: 'Conjunto Nice Corre', cost: 22000, stage: 20, roupa: true, rBonus: 0.15, rSerie: 0.05, txt: 'Preto com rosa: ela já se sente mais rápida' },
    tresmarias: { name: 'Conjunto Três Marias', cost: 22000, stage: 20, roupa: true, rBonus: 0.15, rSerie: 0.05, txt: 'Agasalho retrô que combina com tudo' },
    alozen: { name: 'Conjunto Alô Zen', cost: 55000, stage: 20, roupa: true, rBonus: 0.25, rSerie: 0.09, txt: 'Tom pastel, tecido que nem sua. A orla inteira repara' },
    // Acessórios de treino (dono, 4 Dec): só no Leme, marcas nenhuma.
    toalhinha: { name: 'Toalhinha Laranja', cost: 5000, stage: 20, atraso: 0.75, txt: 'Enxuga o suor e não para: com o sol fritando o treino ainda paga 75% em vez da metade' },
    galao: { name: 'Galão de 2 Litros', cost: 7000, stage: 20, prazo: 6, txt: 'Hidratada, ela aguenta o sol: 6 segundos a mais antes de esquentar' },
    luvas: { name: 'Luvas de Treino', cost: 9000, stage: 20, pechincha: 0.02, txt: 'Mão sem calo segura mais uma repetição' },
    cronometro: { name: 'Cronômetro de Pulso', cost: 15000, stage: 20, volta: 2, txt: 'Descanso contado no segundo: o próximo treino começa 2 s antes' },
    cintao: { name: 'Cinto de Força', cost: 24000, stage: 20, premio: 0.2, txt: 'Postura de campeã: a orla paga 20% a mais pra ver' },
    fonao: { name: 'Fonezão de Arco', cost: 30000, stage: 20, serie: 0.04, txt: 'Música no talo e o mundo some: a série fecha bem mais rápido' },
    binoculo: { name: 'Binóculo de Ópera', cost: 30000, stage: 21, silencio: 0.08, txt: 'Enxerga a batuta do maestro e já sabe quando vem a pausa' },
    meiafeltro: { name: 'Meia de Feltro', cost: 45000, stage: 21, shh: 0.5, txt: 'Anda sem fazer barulho: cada "shhh" custa a metade' },
    tamborim: { name: 'Tamborim de Bolso', cost: 40000, stage: 22, batida: 0.08, txt: 'Marca o compasso na mão e quase não perde a batida' },
    sandaliapassista: { name: 'Sandália de Passista', cost: 60000, stage: 22, premio: 0.2, txt: 'Chega na Apoteose com estilo: +20% de grana' },
    antienjoo: { name: 'Pulseira Anti-enjoo', cost: 50000, stage: 23, equilibrio: 0.15, txt: 'A baía balança e ela nem sente' },
    pochetevedada: { name: 'Pochete Impermeável', cost: 75000, stage: 23, premio: 0.2, txt: 'Nada molha, nada some: +20% de grana' },
    sacolaoxxl: { name: 'Sacolão Reforçado', cost: 2000000, stage: 28, her: 0.12, txt: 'Vira escudo: só 12% das sacoladas acertam ela' },
    megafonepromo: { name: 'Megafone de Pechincha', cost: 3500000, stage: 28, premio: 0.2, txt: '"Dá licença!" no último volume: +20% de grana' },
    cotoveleira: { name: 'Cotoveleira de Metrô', cost: 4000000, stage: 29, equilibrio: 0.15, txt: 'Segura o empurra-empurra: quase não perde o equilíbrio' },
    bilheteouro: { name: 'Bilhete Dourado', cost: 5000000, stage: 29, premio: 0.2, txt: 'Passa na catraca com classe: +20% de grana' },
    sacoleiro: { name: 'Sacoleiro Particular', top: true, sp: true, cost: 20000000, stage: 28, passo: 0.02, ouro: 0.4, txt: 'Ele carrega, ela corre: +40% de grana e +2% de velocidade' },
    vagaovip: { name: 'Vagão Particular', top: true, sp: true, cost: 30000000, stage: 29, passo: 0.02, ouro: 0.4, txt: 'Porta que abre só pra ela: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 38-43 (owner, 7 Dec)
    tamanco: { name: 'Chinelo no Compasso', cost: 6000000, stage: 30, batida: 0.15, txt: 'Marca o tempo sozinho: erra bem menos a batida' },
    lanternasorte: { name: 'Lanterna da Sorte', cost: 7000000, stage: 30, premio: 0.2, txt: 'Ilumina a bolsa certa: +20% de grana' },
    karaokeouro: { name: 'Karaokê Portátil Dourado', top: true, sp: true, cost: 40000000, stage: 30, passo: 0.02, ouro: 0.4, txt: 'Canta e corre: +40% de grana e +2% de velocidade' },
    papelmanteiga: { name: 'Embrulho Reforçado', cost: 8000000, stage: 31, borda: 0.8, txt: 'A mortadela não foge: mesmo sem fatia paga 80%' },
    fidelidade: { name: 'Cartão Fidelidade', cost: 9000000, stage: 31, premio: 0.2, txt: 'Dez sanduíches, uma bolsa mais gorda: +20% de grana' },
    chapaouro: { name: 'Chapeiro Particular', top: true, sp: true, cost: 55000000, stage: 31, passo: 0.02, ouro: 0.4, txt: 'Lanche sempre pronto: +40% de grana e +2% de velocidade' },
    caraparede: { name: 'Cara de Paisagem', cost: 10000000, stage: 32, silencio: 0.25, txt: 'Fica imóvel como profissional: quase não leva bronca' },
    chapeumoedas: { name: 'Chapéu de Moedas', cost: 12000000, stage: 32, premio: 0.2, txt: 'Passa o chapéu na volta: +20% de grana' },
    triorua: { name: 'Banda de Rua Particular', top: true, sp: true, cost: 70000000, stage: 32, passo: 0.02, ouro: 0.4, txt: 'A Paulista abre caminho: +40% de grana e +2% de velocidade' },
    patins: { name: 'Patins Turbinados', cost: 13000000, stage: 33, bicicleta: 0.85, txt: 'Chega na bicicleta antes dele quase sempre' },
    isotonico: { name: 'Isotônico da Madrugada', cost: 15000000, stage: 33, degrau: 0.15, txt: 'Sobe a ladeira sem perder o fôlego' },
    personal5h: { name: 'Personal das Cinco da Manhã', top: true, sp: true, cost: 90000000, stage: 33, passo: 0.02, ouro: 0.4, txt: 'Grita "só mais uma!": +40% de grana e +2% de velocidade' },
    capacete_rosa: { name: 'Capacete Cor-de-rosa', cost: 17000000, stage: 34, her: 0.12, txt: 'Retrovisor nenhum pega: só 12% acertam ela' },
    banana: { name: 'Casca de Banana Estratégica', cost: 19000000, stage: 34, escorrega: 0.03, txt: 'Na garoa, o ladrão escorrega muito mais' },
    helicoptero: { name: 'Helicóptero de Aplicativo', top: true, sp: true, cost: 120000000, stage: 34, passo: 0.02, ouro: 0.4, txt: 'Marginal? Que Marginal? +40% de grana e +2% de velocidade' },
    pulseiravip: { name: 'Pulseira VIP', cost: 22000000, stage: 35, ibope: 3, txt: 'Cada desvio vira assunto na fila: o hype sobe mais' },
    saltofirme: { name: 'Salto Equilibrista', cost: 25000000, stage: 35, equilibrio: 0.2, txt: 'A fila empurra e ela nem balança' },
    hostessparticular: { name: 'Hostess Particular', top: true, sp: true, cost: 150000000, stage: 35, passo: 0.02, ouro: 0.4, txt: 'O nome dela está em todas as listas: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 44-49 (owner, 9 Dec: "comece a desenvolver novas fases para sao paulo")
    campainha: { name: 'Campainha Estridente', cost: 27000000, stage: 36, bicicleta: 0.85, txt: 'Trim-trim e a bicicleta compartilhada é dela antes dele quase sempre' },
    joelhopatins: { name: 'Joelheira de Patins', cost: 30000000, stage: 36, equilibrio: 0.2, txt: 'O povo do elevado empurra e ela nem balança' },
    fonedj: { name: 'Fone de DJ', cost: 33000000, stage: 37, batida: 0.15, txt: 'Ouve a batida da caixa de som de longe: erra bem menos o compasso' },
    purpurina: { name: 'Purpurina da Augusta', cost: 36000000, stage: 37, premio: 0.2, txt: 'Brilha na calçada inteira: +20% de grana' },
    cabinedj: { name: 'Cabine de DJ Particular', top: true, sp: true, cost: 220000000, stage: 37, passo: 0.02, ouro: 0.4, txt: 'A rua inteira dança no ritmo dela: +40% de grana e +2% de velocidade' },
    tuktuk: { name: 'Tuk-tuk Particular', top: true, sp: true, cost: 180000000, stage: 36, passo: 0.02, ouro: 0.4, txt: 'Buzininha e caminho livre no elevado: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 46-47 (owner, 11 Dec: "a Rosângela conhece alguém e sai pra aprender a andar de patins na marquise do ibirapuera... Pedalar na marginal Pinheiros")
    freiopatins: { name: 'Freio de Borracha Novo', cost: 39000000, stage: 38, silencio: 0.25, txt: 'Para na hora do apito: quase não cai na parada' },
    rodinhasgel: { name: 'Rodinhas de Gel', cost: 42000000, stage: 38, premio: 0.2, txt: 'Desliza bonito e a plateia joga moeda: +20% de grana' },
    pistaparticular: { name: 'Pista de Patins Particular', top: true, sp: true, cost: 260000000, stage: 38, passo: 0.02, ouro: 0.4, txt: 'A marquise inteira só pra ela: +40% de grana e +2% de velocidade' },
    luvaspedal: { name: 'Luvas de Ciclista', cost: 45000000, stage: 39, bicicleta: 0.85, txt: 'Pega o vácuo do pelotão antes dele quase sempre' },
    marchaleve: { name: 'Marcha Leve', cost: 48000000, stage: 39, degrau: 0.15, txt: 'Sobe a ponte sem perder o fôlego' },
    biketurbo: { name: 'Bike Turbo Particular', top: true, sp: true, cost: 300000000, stage: 39, passo: 0.02, ouro: 0.4, txt: 'Motorzinho silencioso na ciclovia: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 48-50 (owner, 11 Dec: graffiti alley, Brás at dawn and the 24-hour kart race against Caio)
    oculosprotecao: { name: 'Óculos de Proteção', cost: 52000000, stage: 40, her: 0.15, txt: 'O jato de spray quase nunca pega nela' },
    jaquetarespingada: { name: 'Jaqueta Respingada', cost: 56000000, stage: 40, premio: 0.2, txt: 'Virou obra de arte ambulante: +20% de grana' },
    muralparticular: { name: 'Mural Particular', top: true, sp: true, cost: 340000000, stage: 40, passo: 0.02, ouro: 0.4, txt: 'Um muro inteiro com o rosto dela: +40% de grana e +2% de velocidade' },
    carrinhodobravel: { name: 'Carrinho Dobrável', cost: 60000000, stage: 41, borda: 0.95, txt: 'Com sacola caindo ou não, a compra paga quase inteira (95%)' },
    pochetefeirante: { name: 'Pochete de Feirante', cost: 64000000, stage: 41, premio: 0.2, txt: 'Troco sempre à mão: +20% de grana' },
    vanparticular: { name: 'Van de Mercadoria Particular', top: true, sp: true, cost: 380000000, stage: 41, passo: 0.02, ouro: 0.4, txt: 'A mercadoria vai de van até a loja: +40% de grana e +2% de velocidade' },
    farolmilha: { name: 'Farol de Milha', cost: 68000000, stage: 42, farol: 0.35, txt: 'Enxerga a curva de noite: roda bem menos no escuro' },
    macacaopiloto: { name: 'Macacão de Piloto', cost: 72000000, stage: 42, premio: 0.2, txt: 'Patrocínio de padaria no peito: +20% de grana' },
    kartoficial: { name: 'Kart Oficial da Equipe', top: true, sp: true, cost: 420000000, stage: 42, passo: 0.02, ouro: 0.4, txt: 'Motor regulado e pneu novo: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 51-53 (owner, 11 Dec: plan to 100; CEASA, back to the Mercadão and to Liberdade)
    luvacarregador: { name: 'Luva de Carregador', cost: 76000000, stage: 43, borda: 0.95, txt: 'Caixote caindo ou não, a carga paga quase inteira (95%)' },
    aventalceasa: { name: 'Avental do CEASA', cost: 80000000, stage: 43, premio: 0.2, txt: 'Bolso cheio de troco de feirante: +20% de grana' },
    caminhaofrutas: { name: 'Caminhão de Frutas Particular', top: true, sp: true, cost: 460000000, stage: 43, passo: 0.02, ouro: 0.4, txt: 'A carga vai de caminhão até a loja: +40% de grana e +2% de velocidade' },
    espatulachapa: { name: 'Espátula de Chapeiro', cost: 84000000, stage: 44, batida: 0.15, txt: 'Vira o pastel no tempo certo: erra bem menos a batida da chapa' },
    aventalconcurso: { name: 'Avental do Concurso', cost: 88000000, stage: 44, premio: 0.2, txt: 'O jurado gostou do avental: +20% de grana' },
    pastelariaparticular: { name: 'Pastelaria Particular', top: true, sp: true, cost: 500000000, stage: 44, passo: 0.02, ouro: 0.4, txt: 'Óleo sempre quente e massa pronta: +40% de grana e +2% de velocidade' },
    lequeseda: { name: 'Leque de Seda', cost: 92000000, stage: 45, equilibrio: 0.2, txt: 'A multidão da feira empurra e ela nem balança' },
    gatosorte: { name: 'Gatinho da Sorte', cost: 96000000, stage: 45, premio: 0.2, txt: 'Acena com a patinha e a bolsa engorda: +20% de grana' },
    barracafeira: { name: 'Barraca Particular na Feira', top: true, sp: true, cost: 540000000, stage: 45, passo: 0.02, ouro: 0.4, txt: 'Um cantinho só dela na praça: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 54-56 (owner, 12 Dec: "pode fazer as fases 54 a 56")
    sacolanatal: { name: 'Sacola de Presente Gigante', cost: 100000000, stage: 46, her: 0.15, txt: 'Vira escudo na promoção: só 15% das caixas de presente acertam ela' },
    botaneve: { name: 'Bota de Neve de Mentira', cost: 104000000, stage: 46, equilibrio: 0.2, txt: 'A multidão da véspera empurra e ela nem balança' },
    trenoparticular: { name: 'Trenó Particular de Entregas', top: true, sp: true, cost: 580000000, stage: 46, passo: 0.02, ouro: 0.4, txt: 'Renas de pelúcia puxando as sacolas: +40% de grana e +2% de velocidade' },
    fitametrica: { name: 'Fita Métrica de Estilista', cost: 108000000, stage: 47, ibope: 8, txt: 'Cada desvio vira pose de passarela: a plateia sobe mais' },
    brochelantejoula: { name: 'Broche de Lantejoula', cost: 112000000, stage: 47, premio: 0.2, txt: 'Brilha mais que o holofote: +20% de grana' },
    passarelaparticular: { name: 'Passarela Particular', top: true, sp: true, cost: 620000000, stage: 47, passo: 0.02, ouro: 0.4, txt: 'Tapete vermelho até a porta: +40% de grana e +2% de velocidade' },
    tenisprova: { name: 'Tênis de Prova', cost: 116000000, stage: 48, degrau: 0.15, txt: 'Sobe a ladeira da corrida sem perder o fôlego' },
    medalhaparticipacao: { name: 'Medalha de Participação', cost: 120000000, stage: 48, premio: 0.2, txt: 'Todo mundo ganha, ela ganha mais: +20% de grana' },
    carroapoio: { name: 'Carro de Apoio Particular', top: true, sp: true, cost: 660000000, stage: 48, passo: 0.02, ouro: 0.4, txt: 'Água, banana e torcida a cada quilômetro: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 57-59 (owner, 14 Dec: "continue until phase 70")
    marcapaginas: { name: 'Marcador de Páginas de Veludo', cost: 124000000, stage: 49, silencio: 0.25, txt: 'Abafa o passo entre as estantes: quase nenhum "shhh" pega ela' },
    oculosleitura: { name: 'Óculos de Leitura', cost: 128000000, stage: 49, premio: 0.2, txt: 'Lê o preço antes de todo mundo: +20% de grana' },
    estanteparticular: { name: 'Estante Particular Giratória', top: true, sp: true, cost: 700000000, stage: 49, passo: 0.02, ouro: 0.4, txt: 'Os livros se arrumam sozinhos pra ela: +40% de grana e +2% de velocidade' },
    sapatosilencio: { name: 'Sapato de Solado Mudo', cost: 132000000, stage: 50, silencio: 0.25, txt: 'Nenhum rangido no corredor do museu: quase não leva bronca' },
    lanternamuseu: { name: 'Lanterna do Vigia Noturno', cost: 136000000, stage: 50, premio: 0.2, txt: 'Acha o caminho no escuro: +20% de grana' },
    alaparticular: { name: 'Ala Particular do Museu', top: true, sp: true, cost: 740000000, stage: 50, passo: 0.02, ouro: 0.4, txt: 'Uma sala inteira só pra ela: +40% de grana e +2% de velocidade' },
    bilheteplus: { name: 'Bilhete Único Premium', cost: 140000000, stage: 51, premio: 0.2, txt: 'Catraca abre sozinha: +20% de grana' },
    botaplataforma: { name: 'Bota de Plataforma', cost: 144000000, stage: 51, silencio: 0.25, txt: 'Firme no vão da plataforma: quase não cai na parada do apito' },
    vagaoparticular: { name: 'Vagão Particular de Domingo', top: true, sp: true, cost: 780000000, stage: 51, passo: 0.02, ouro: 0.4, txt: 'Vagão vazio só pra ela e pro Caio: +40% de grana e +2% de velocidade' },
    // São Paulo, phase 60 (Ibirapuera skate race against Caio)
    rodinhaspremium: { name: 'Rodinhas Premium', cost: 148000000, stage: 52, tombo: 0.7, txt: 'Rolamento novo: tropeços atrasam 30% menos' },
    faixapatins: { name: 'Faixa de Patrocínio', cost: 152000000, stage: 52, premio: 0.2, txt: 'Padaria patrocina o peito: +20% de grana' },
    pistaparticularibira: { name: 'Pista Particular do Ibirapuera', top: true, sp: true, cost: 820000000, stage: 52, passo: 0.02, ouro: 0.4, txt: 'Pista liberada só pra eles dois: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 61-62 (Guarapiranga: stand-up paddle and the sailing regatta)
    coleterosa: { name: 'Colete Salva-Vidas Rosa', cost: 156000000, stage: 53, equilibrio: 0.2, txt: 'A marola da lancha chega e ela nem balança' },
    remocarbono: { name: 'Remo de Fibra de Carbono', cost: 160000000, stage: 53, premio: 0.2, txt: 'Remada leve e certeira: +20% de grana' },
    pranchaparticular: { name: 'Prancha Inflável Particular', top: true, sp: true, cost: 860000000, stage: 53, passo: 0.02, ouro: 0.4, txt: 'Prancha gigante só pra ela: +40% de grana e +2% de velocidade' },
    luvamarinheiro: { name: 'Luva de Marinheiro', cost: 164000000, stage: 54, tombo: 0.7, txt: 'Segura a corda firme: tropeços atrasam 30% menos' },
    bonecapitao: { name: 'Boné de Capitã', cost: 168000000, stage: 54, premio: 0.2, txt: 'Autoridade de capitã: +20% de grana' },
    veleiroparticular: { name: 'Veleiro Particular da Represa', top: true, sp: true, cost: 900000000, stage: 54, passo: 0.02, ouro: 0.4, txt: 'Vento a favor o dia todo: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 63-65 (Villa-Lobos picnic, Jaraguá trail, Embu craft fair)
    chapeulargo: { name: 'Chapéu de Palha Largo', cost: 172000000, stage: 55, her: 0.15, txt: 'Faz sombra e escudo: só 15% das bolas e frisbees acertam ela' },
    cestapiquenique: { name: 'Cesta de Piquenique', cost: 176000000, stage: 55, premio: 0.2, txt: 'Sanduíche pra todo mundo e gorjeta pra ela: +20% de grana' },
    toldoparticular: { name: 'Toldo Particular do Parque', top: true, sp: true, cost: 960000000, stage: 55, passo: 0.02, ouro: 0.4, txt: 'Um cantinho de sombra só dela: +40% de grana e +2% de velocidade' },
    botajaragua: { name: 'Bota de Trilha', cost: 180000000, stage: 56, degrau: 0.15, txt: 'Pisa firme nos degraus de pedra sem perder o fôlego' },
    garrafatermica: { name: 'Garrafa Térmica', cost: 184000000, stage: 56, premio: 0.2, txt: 'Café quente no topo do pico: +20% de grana' },
    miranteparticular: { name: 'Mirante Particular do Pico', top: true, sp: true, cost: 1000000000, stage: 56, passo: 0.02, ouro: 0.4, txt: 'Vista só dela e neblina que abre na hora: +40% de grana e +2% de velocidade' },
    sacolareforcada: { name: 'Sacola Reforçada de Feira', cost: 188000000, stage: 57, borda: 0.95, txt: 'Bibelô caindo ou não, a compra paga quase inteira (95%)' },
    pochetetroco: { name: 'Pochete de Troco', cost: 192000000, stage: 57, premio: 0.2, txt: 'Sempre com troco miúdo na mão: +20% de grana' },
    barracaembu: { name: 'Barraca Particular em Embu', top: true, sp: true, cost: 1040000000, stage: 57, passo: 0.02, ouro: 0.4, txt: 'Um ponto fixo na feira só dela: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 66-68 (Pinheiros boat ride, Faria Lima banks, Oscar Freire)
    ancoradebolso: { name: 'Âncora de Bolso', cost: 196000000, stage: 58, equilibrio: 0.2, txt: 'Firma o pé quando o barco balança: a onda mal mexe com ela' },
    coolergelado: { name: 'Cooler de Bebidas Geladas', cost: 200000000, stage: 58, premio: 0.2, txt: 'Todo mundo no barco quer uma gelada: +20% de grana' },
    barcoparticular: { name: 'Barco Particular no Pinheiros', top: true, sp: true, cost: 1080000000, stage: 58, passo: 0.02, ouro: 0.4, txt: 'Um barquinho só dela: +40% de grana e +2% de velocidade' },
    pastaexecutiva: { name: 'Pasta Executiva de Couro', cost: 204000000, stage: 59, silencio: 0.25, txt: 'Abafa o passo no corredor do banco: quase nenhum "shhh" pega ela' },
    cafeexpresso: { name: 'Café Expresso do Gerente', cost: 208000000, stage: 59, premio: 0.2, txt: 'Gerente de bom humor libera mais crédito: +20% de grana' },
    salaparticular: { name: 'Sala de Reunião Particular', top: true, sp: true, cost: 1120000000, stage: 59, passo: 0.02, ouro: 0.4, txt: 'Uma sala só dela com vista pra avenida: +40% de grana e +2% de velocidade' },
    sacolagrife: { name: 'Sacola de Grife Vazia', cost: 212000000, stage: 60, ibope: 8, txt: 'Quem carrega sacola de grife atrai olhar: a plateia sobe mais' },
    cartaodourado: { name: 'Cartão Dourado de Lojista', cost: 216000000, stage: 60, premio: 0.2, txt: 'Desconto de lojista pra quem sabe pedir: +20% de grana' },
    vitrineparticular: { name: 'Vitrine Particular na Oscar Freire', top: true, sp: true, cost: 1160000000, stage: 60, passo: 0.02, ouro: 0.4, txt: 'Uma vitrine só dela na rua mais chique: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 69-70 (Shopping Jardim Imperial visit, Boutique inauguration)
    tenisesteira: { name: 'Tênis de Esteira', cost: 220000000, stage: 61, degrau: 0.1, txt: 'Rodinhas na sola: sobe a escada rolante bem mais depressa' },
    cartaofidelidade: { name: 'Cartão Fidelidade do Shopping', cost: 224000000, stage: 61, premio: 0.2, txt: 'Quem compra sempre ganha desconto e brinde: +20% de grana' },
    coberturashopping: { name: 'Cobertura Particular no Shopping', top: true, sp: true, cost: 1200000000, stage: 61, passo: 0.02, ouro: 0.4, txt: 'Uma cobertura só dela com vista pro shopping inteiro: +40% de grana e +2% de velocidade' },
    bandejadourada: { name: 'Bandeja Dourada de Taças', cost: 228000000, stage: 62, borda: 0.9, txt: 'A borda dourada segura as taças: o prejuízo quase some mesmo quando uma cai (90%)' },
    saltoinaugural: { name: 'Salto Firme de Inauguração', cost: 232000000, stage: 62, equilibrio: 0.2, txt: 'Salto largo e firme: a onda de clientes mal mexe com ela' },
    boutiqueparticular: { name: 'Boutique Particular da Rosângela', top: true, sp: true, cost: 1240000000, stage: 62, passo: 0.02, ouro: 0.4, txt: 'A vitrine inteira só dela: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 71-73 (Augusta street festival, Vila Madalena bloco, Theatro Municipal de SP)
    baquetadourada: { name: 'Baqueta de Festival', cost: 236000000, stage: 63, batida: 0.12, txt: 'Marca o compasso da rua inteira: erra bem menos a batida' },
    copofestival: { name: 'Copo Reutilizável de Festival', cost: 240000000, stage: 63, premio: 0.2, txt: 'Todo mundo quer o copo da edição: +20% de grana' },
    palcoparticular: { name: 'Palquinho Particular na Augusta', top: true, sp: true, cost: 1280000000, stage: 63, passo: 0.02, ouro: 0.4, txt: 'Um palquinho só dela na rua da festa: +40% de grana e +2% de velocidade' },
    estandartebolso: { name: 'Estandarte de Bolso', cost: 244000000, stage: 64, batida: 0.12, txt: 'O bloco inteiro segue o estandarte: ela quase não perde a batida' },
    cordaobloco: { name: 'Cordão do Bloco', cost: 248000000, stage: 64, premio: 0.2, txt: 'Quem está no cordão ganha gorjeta de folião: +20% de grana' },
    trioparticular: { name: 'Trio Elétrico Particular', top: true, sp: true, cost: 1320000000, stage: 64, passo: 0.02, ouro: 0.4, txt: 'Um trio elétrico só dela: +40% de grana e +2% de velocidade' },
    luvaveludo: { name: 'Luva de Veludo', cost: 252000000, stage: 65, silencio: 0.25, txt: 'Abafa até o rangido do piso: quase nenhum "shhh" pega ela' },
    binoculoopera: { name: 'Binóculo de Ópera', cost: 256000000, stage: 65, premio: 0.2, txt: 'Quem enxerga o palco todo faz a melhor gorjeta: +20% de grana' },
    camaroteparticular: { name: 'Camarote Particular no Theatro', top: true, sp: true, cost: 1360000000, stage: 65, passo: 0.02, ouro: 0.4, txt: 'Um camarote só dela com vista pro palco: +40% de grana e +2% de velocidade' },
    // São Paulo, phases 74-76 (Bixiga Italian feast, Paulista New Year's Eve, downtown rooftop viewpoint)
    luvaforno: { name: 'Luva de Forno', cost: 260000000, stage: 66, tombo: 0.65, txt: 'Mão firme e passo seguro entre as mesas: tropeços atrasam 35% menos' },
    tabuleiromassa: { name: 'Tabuleiro da Nonna', cost: 264000000, stage: 66, premio: 0.2, txt: 'Receita de família vende sozinha: +20% de grana' },
    cantinaparticular: { name: 'Cantina Particular no Bixiga', top: true, sp: true, cost: 1400000000, stage: 66, passo: 0.02, ouro: 0.4, txt: 'Uma barraca de cantina só dela na festa: +40% de grana e +2% de velocidade' },
    chapeuvirada: { name: 'Chapéu de Virada', cost: 268000000, stage: 67, her: 0.15, txt: 'Aba larga e confete escorrega: só 15% do papel picado acerta ela' },
    tacadourada: { name: 'Taça Dourada da Meia-Noite', cost: 272000000, stage: 67, premio: 0.2, txt: 'Brinde de ano novo rende gorjeta dobrada: +20% de grana' },
    varandavirada: { name: 'Varanda Particular na Paulista', top: true, sp: true, cost: 1440000000, stage: 67, passo: 0.02, ouro: 0.4, txt: 'Uma varanda só dela com vista pros fogos: +40% de grana e +2% de velocidade' },
    tenisgrudado: { name: 'Tênis de Sola Grudenta', cost: 276000000, stage: 68, degrau: 0.1, txt: 'Gruda no degrau e sobe a escada do prédio bem mais depressa' },
    lunetamirante: { name: 'Luneta do Mirante', cost: 280000000, stage: 68, premio: 0.2, txt: 'Quem olha a cidade toda dá gorjeta de turista: +20% de grana' },
    terracoparticular: { name: 'Terraço Particular no Centro', top: true, sp: true, cost: 1480000000, stage: 68, passo: 0.02, ouro: 0.4, txt: 'Um terraço só dela com telescópio: +40% de grana e +2% de velocidade' },
    // phases 77-79 (owner, 16 Dec: "produza ate a 100 sem parar")
    pulseiraneon: { name: 'Pulseira Neon de Festa', cost: 284000000, stage: 69, ibope: 8, txt: 'Quem brilha na festa atrai olhar: a plateia sobe mais' },
    convitecobertura: { name: 'Convite da Cobertura', cost: 288000000, stage: 69, premio: 0.2, txt: 'Convidada de honra ganha o melhor lugar: +20% de grana' },
    caixadefesta: { name: 'Caixa de Som da Rosângela', top: true, sp: true, cost: 1520000000, stage: 69, passo: 0.02, ouro: 0.4, txt: 'A caixa de som só dela, e o vizinho nem reclama: +40% de grana e +2% de velocidade' },
    cobertorfelpudo: { name: 'Cobertor Felpudo', cost: 292000000, stage: 70, silencio: 0.25, txt: 'Abafa até o passo na ponta dos pés: quase nenhum "shhh" pega ela' },
    baldepipoca: { name: 'Balde de Pipoca Premiado', cost: 296000000, stage: 70, premio: 0.2, txt: 'Pipoca na mão e gorjeta no bolso: +20% de grana' },
    cinemaparticular: { name: 'Cinema Particular no Minhocão', top: true, sp: true, cost: 1560000000, stage: 70, passo: 0.02, ouro: 0.4, txt: 'Um projetor só dela no elevado: +40% de grana e +2% de velocidade' },
    luvaatacado: { name: 'Luva de Lã do Atacado', cost: 300000000, stage: 71, tombo: 0.65, txt: 'Mão firme com a bandeja de enfeites: tropeços atrasam 35% menos' },
    listanatal: { name: 'Lista de Natal', cost: 304000000, stage: 71, premio: 0.2, txt: 'Quem tem a lista na mão vende o dobro de bolas: +20% de grana' },
    barracanatal: { name: 'Barraca Particular na Feira de Natal', top: true, sp: true, cost: 1600000000, stage: 71, passo: 0.02, ouro: 0.4, txt: 'Uma barraca só dela na feira de Natal: +40% de grana e +2% de velocidade' },
    microfonedourado: { name: 'Microfone Dourado', cost: 308000000, stage: 72, voz: 0.12, txt: 'Voz afinada de palco: a plateia gosta mais do que ouve' },
    letrapremiada: { name: 'Letra Premiada', cost: 312000000, stage: 72, premio: 0.2, txt: 'Quem sabe a letra inteira canta melhor: +20% de grana' },
    palcokaraoke: { name: 'Palco Particular na Liberdade', top: true, sp: true, cost: 1640000000, stage: 72, passo: 0.02, ouro: 0.4, txt: 'Um palco só dela com lanterna vermelha: +40% de grana e +2% de velocidade' },
    agogoensaio: { name: 'Agogô de Ensaio', cost: 316000000, stage: 73, batida: 0.12, txt: 'Marca o ritmo da escola inteira: erra bem menos a batida' },
    camisaescola: { name: 'Camisa da Escola', cost: 320000000, stage: 73, premio: 0.2, txt: 'Quem veste a camisa ganha gorjeta de sambista: +20% de grana' },
    quadraescola: { name: 'Quadra Particular da Escola', top: true, sp: true, cost: 1680000000, stage: 73, passo: 0.02, ouro: 0.4, txt: 'Uma quadra só dela com surdo de plantão: +40% de grana e +2% de velocidade' },
    chuteirafirme: { name: 'Chuteira Firme', cost: 324000000, stage: 74, equilibrio: 0.2, txt: 'Pé firme no gramado: a torcida empurra e ela quase não cai' },
    bandeirinhavarzea: { name: 'Bandeirinha de Escanteio', cost: 328000000, stage: 74, premio: 0.2, txt: 'Bandeira na mão rende gorjeta de torcedor: +20% de grana' },
    arquibancadaparticular: { name: 'Arquibancada Particular', top: true, sp: true, cost: 1720000000, stage: 74, passo: 0.02, ouro: 0.4, txt: 'Um camarote só dela no Pacaembu: +40% de grana e +2% de velocidade' },
    controleretro: { name: 'Controle Retrô', cost: 332000000, stage: 75, ibope: 8, txt: 'Plateia da feira cola nela: audiência sobe mais rápido' },
    ingressogamer: { name: 'Ingresso de Colecionador', cost: 336000000, stage: 75, premio: 0.2, txt: 'Ingresso dourado rende gorjeta de fã: +20% de grana' },
    estandegames: { name: 'Estande Particular de Games', top: true, sp: true, cost: 1760000000, stage: 75, passo: 0.02, ouro: 0.4, txt: 'Um estande só dela na feira: +40% de grana e +2% de velocidade' },
    botaparada: { name: 'Bota de Desfile', cost: 340000000, stage: 76, degrau: 0.12, txt: 'Marcha firme na subida do monumento sem perder o fôlego' },
    faixaparque: { name: 'Faixa de Honra', cost: 344000000, stage: 76, premio: 0.2, txt: 'A faixa de honra rende gorjeta de plateia: +20% de grana' },
    coretoparticular: { name: 'Coreto Particular', top: true, sp: true, cost: 1800000000, stage: 76, passo: 0.02, ouro: 0.4, txt: 'Um coreto só dela no parque: +40% de grana e +2% de velocidade' },
    botasflor: { name: 'Botas de Borracha do Mercado', cost: 348000000, stage: 77, her: 0.15, txt: 'Pisa firme na lama e só 15% dos vasos e pétalas pegam' },
    buqueembrulhado: { name: 'Buquê Embrulhado', cost: 352000000, stage: 77, premio: 0.2, txt: 'Buquê de brinde rende gorjeta de florista: +20% de grana' },
    bancaparticular: { name: 'Banca Particular de Flores', top: true, sp: true, cost: 1840000000, stage: 77, passo: 0.02, ouro: 0.4, txt: 'Uma banca só dela no mercado: +40% de grana e +2% de velocidade' },
    pantufasilenciosa: { name: 'Pantufas Silenciosas', cost: 356000000, stage: 78, silencio: 0.25, txt: 'Pisa sem fazer um ruído: quase nenhum "shhh" pega ela' },
    sacoladelivros: { name: 'Sacola de Livros', cost: 360000000, stage: 78, premio: 0.2, txt: 'A sacola cheia rende gorjeta de leitor: +20% de grana' },
    livrariaparticular: { name: 'Livraria Particular', top: true, sp: true, cost: 1880000000, stage: 78, passo: 0.02, ouro: 0.4, txt: 'Uma livraria só dela na Paulista: +40% de grana e +2% de velocidade' },
    pagaiafirme: { name: 'Remo de Caiaque', cost: 364000000, stage: 79, equilibrio: 0.2, txt: 'Remada firme: a marola balança e ela quase não vira' },
    coleteremo: { name: 'Colete Salva-vidas', cost: 368000000, stage: 79, premio: 0.2, txt: 'Colete laranja chama a plateia do píer: +20% de grana' },
    caiaqueparticular: { name: 'Caiaque Duplo Particular', top: true, sp: true, cost: 1920000000, stage: 79, passo: 0.02, ouro: 0.4, txt: 'Um caiaque só dela na represa: +40% de grana e +2% de velocidade' },
    sapatilhagaleria: { name: 'Sapatilha de Galeria', cost: 372000000, stage: 80, silencio: 0.25, txt: 'Pisa leve entre as obras: quase nenhum "shhh" pega ela' },
    catalogobienal: { name: 'Catálogo da Bienal', cost: 376000000, stage: 80, premio: 0.2, txt: 'O catálogo debaixo do braço rende gorjeta de colecionador: +20% de grana' },
    galeriaparticular: { name: 'Galeria Particular', top: true, sp: true, cost: 1960000000, stage: 80, passo: 0.02, ouro: 0.4, txt: 'Uma galeria só dela no Ibirapuera: +40% de grana e +2% de velocidade' },
    luvapiloto: { name: 'Luva de Piloto', cost: 380000000, stage: 81, tombo: 0.7, txt: 'Pegada firme no volante: tropeços atrasam 30% menos' },
    capacetebranco: { name: 'Capacete Branco', cost: 384000000, stage: 81, premio: 0.2, txt: 'Capacete de campeã chama patrocinador: +20% de grana' },
    trofeudupla: { name: 'Taça Dupla da Granja', top: true, sp: true, cost: 2000000000, stage: 81, passo: 0.02, ouro: 0.4, txt: 'Duas taças na estante: +40% de grana e +2% de velocidade' },
    violaoromantico: { name: 'Violão Romântico', cost: 388000000, stage: 82, batida: 0.12, txt: 'O violão marca o ritmo do coração: erra bem menos a batida' },
    buquerosas: { name: 'Buquê de Rosas', cost: 392000000, stage: 82, premio: 0.2, txt: 'Buquê chama aplauso do mirante inteiro: +20% de grana' },
    mirantecasal: { name: 'Mirante Só do Casal', top: true, sp: true, cost: 2040000000, stage: 82, passo: 0.02, ouro: 0.4, txt: 'Um mirante só deles ao pôr do sol: +40% de grana e +2% de velocidade' },
    clickerpitch: { name: 'Controle de Slides', cost: 396000000, stage: 83, ibope: 8, txt: 'Slide na hora certa: a audiência da sala sobe mais rápido' },
    cartaoouro: { name: 'Cartão de Visita Dourado', cost: 400000000, stage: 83, premio: 0.2, txt: 'Todo investidor guarda o cartão: +20% de grana' },
    salapitch: { name: 'Sala de Pitch Particular', top: true, sp: true, cost: 2080000000, stage: 83, passo: 0.02, ouro: 0.4, txt: 'Uma sala de vidro só dela na Faria Lima: +40% de grana e +2% de velocidade' },
    solamolas: { name: 'Tênis de Sola de Mola', cost: 404000000, stage: 84, degrau: 0.12, txt: 'Sobe degrau quicando sem perder o fôlego' },
    mochilaexecutiva: { name: 'Mochila Executiva', cost: 408000000, stage: 84, premio: 0.2, txt: 'Mochila cheia de cartões de visita: +20% de grana' },
    garagempatinete: { name: 'Garagem de Patinete Particular', top: true, sp: true, cost: 2120000000, stage: 84, passo: 0.02, ouro: 0.4, txt: 'Patinete novo todo dia na garagem: +40% de grana e +2% de velocidade' },
    redeacouro: { name: 'Rédea de Couro', cost: 412000000, stage: 85, tombo: 0.7, txt: 'Rédea firme na curva: tropeços atrasam 30% menos' },
    bonejoquei: { name: 'Boné de Jóquei', cost: 416000000, stage: 85, premio: 0.2, txt: 'Boné de campeã levanta a torcida: +20% de grana' },
    camarotejockey: { name: 'Camarote do Hipódromo', top: true, sp: true, cost: 2160000000, stage: 85, passo: 0.02, ouro: 0.4, txt: 'Um camarote só dela no Grande Prêmio: +40% de grana e +2% de velocidade' },
    luvasjardim: { name: 'Luvas de Jardinagem', cost: 420000000, stage: 86, silencio: 0.25, txt: 'Mãos leves entre os vasos: quase nenhum "shhh" pega ela' },
    regadorfino: { name: 'Regador Fino', cost: 424000000, stage: 86, premio: 0.2, txt: 'Todo botânico elogia o cuidado dela: +20% de grana' },
    estufaparticular: { name: 'Estufa Particular', top: true, sp: true, cost: 2200000000, stage: 86, passo: 0.02, ouro: 0.4, txt: 'Uma estufa só dela no Jardim Botânico: +40% de grana e +2% de velocidade' },
    passagemexecutiva: { name: 'Passagem Executiva', cost: 440000000, stage: 87, equilibrio: 0.2, txt: 'Poltrona larga: o ônibus freia e ela quase não balança' },
    travesseiropescoco: { name: 'Travesseiro de Pescoço', cost: 445000000, stage: 87, premio: 0.2, txt: 'Viagem tranquila rende gorjeta: +20% de grana' },
    onibusparticular: { name: 'Ônibus Particular', top: true, sp: true, cost: 2300000000, stage: 87, passo: 0.02, ouro: 0.4, txt: 'Um ônibus só dela rumo à praia: +40% de grana e +2% de velocidade' },
    aventalestrelado: { name: 'Avental Estrelado', cost: 460000000, stage: 88, tombo: 0.65, txt: 'Mão firme com a bandeja de pratos: tropeços atrasam 35% menos' },
    toucaalta: { name: 'Touca Alta de Chef', cost: 464000000, stage: 88, premio: 0.2, txt: 'Touca alta chama a atenção dos jurados: +20% de grana' },
    cozinhaparticular: { name: 'Cozinha Particular', top: true, sp: true, cost: 2400000000, stage: 88, passo: 0.02, ouro: 0.4, txt: 'Uma cozinha profissional só dela: +40% de grana e +2% de velocidade' },
    lanternavermelha: { name: 'Lanterna Vermelha', cost: 480000000, stage: 89, batida: 0.12, txt: 'A lanterna marca o tambor do dragão: erra bem menos a batida' },
    envelopevermelho: { name: 'Envelope Vermelho', cost: 484000000, stage: 89, premio: 0.2, txt: 'Envelope da sorte chama aplauso da rua inteira: +20% de grana' },
    arcoparticular: { name: 'Arco Particular', top: true, sp: true, cost: 2500000000, stage: 89, passo: 0.02, ouro: 0.4, txt: 'Um arco da Liberdade só dela: +40% de grana e +2% de velocidade' },
    gorronatal: { name: 'Gorro de Natal', cost: 500000000, stage: 90, equilibrio: 0.2, txt: 'Gorro firme na cabeça: a multidão empurra e ela quase não balança' },
    sacoembrulho: { name: 'Sacola de Presentes', cost: 505000000, stage: 90, premio: 0.2, txt: 'Sacola cheia chama a fila inteira: +20% de grana' },
    arvoreparticular: { name: 'Árvore Particular', top: true, sp: true, cost: 2600000000, stage: 90, passo: 0.02, ouro: 0.4, txt: 'Uma árvore de Natal só dela no shopping: +40% de grana e +2% de velocidade' },
    botatrilhafirme: { name: 'Bota de Trilha Firme', cost: 520000000, stage: 91, degrau: 0.12, txt: 'Pisa firme em qualquer degrau molhado sem perder o fôlego' },
    garrafacafe: { name: 'Garrafa Térmica de Café', cost: 525000000, stage: 91, premio: 0.2, txt: 'Café quente anima a trilha inteira: +20% de grana' },
    mirantenascer: { name: 'Mirante do Nascer do Sol', top: true, sp: true, cost: 2700000000, stage: 91, passo: 0.02, ouro: 0.4, txt: 'Um mirante só dela para ver o sol nascer: +40% de grana e +2% de velocidade' },
    medalhasp: { name: 'Medalha da Cidade', cost: 540000000, stage: 92, premio: 0.2, txt: 'Medalha da cidade inteira: +20% de grana' },
    tenisdourados: { name: 'Tênis Dourados', cost: 545000000, stage: 92, equilibrio: 0.2, txt: 'Tênis de campeã: a multidão empurra e ela quase não balança' },
    skylineparticular: { name: 'Skyline Particular', top: true, sp: true, cost: 3000000000, stage: 92, passo: 0.02, ouro: 0.4, txt: 'Uma maquete da cidade inteira só dela: +40% de grana e +2% de velocidade' },
    solacalcada: { name: "Sola de Calçada", cost: 560000000, stage: 93, degrau: 0.12, txt: "Sola que gruda na pedra polida: sobe a ladeira sem perder o fôlego" },
    manjericao: { name: "Manjericão da Sorte", cost: 565000000, stage: 93, premio: 0.2, txt: "As vizinhas aplaudem quem passa com um: +20% de grana" },
    bondinhoparticular: { name: "Bondinho Particular", top: true, sp: true, cost: 3100000000, stage: 93, passo: 0.02, ouro: 0.4, txt: "Um bondinho só dela, esse ninguém roubou: +40% de grana e +2% de velocidade" },
    luvapastel: { name: "Luva de Pasteleiro", cost: 580000000, stage: 94, tombo: 0.65, txt: "Mão firme na bandeja quente: tropeços atrasam 35% menos" },
    botafivela: { name: "Botas de Fivela", cost: 585000000, stage: 94, equilibrio: 0.2, txt: "A excursão empurra e ela quase não balança" },
    fornoparticular: { name: "Forno de Pastel Particular", top: true, sp: true, cost: 3220000000, stage: 94, passo: 0.02, ouro: 0.4, txt: "Pastel quentinho a qualquer hora: +40% de grana e +2% de velocidade" },
    xalefado: { name: "Xale de Fadista", cost: 600000000, stage: 95, silencio: 0.25, txt: "Ninguém faz \"shhh\" para quem está de xale" },
    palhetadourada: { name: "Palheta Dourada", cost: 605000000, stage: 95, premio: 0.2, txt: "O guitarrista reconhece e a casa inteira dá gorjeta: +20% de grana" },
    casadefados: { name: "Casa de Fados Particular", top: true, sp: true, cost: 3340000000, stage: 95, passo: 0.02, ouro: 0.4, txt: "Lugar cativo na primeira mesa: +40% de grana e +2% de velocidade" },
    guardachuvamala: { name: "Guarda-chuva Antimala", cost: 620000000, stage: 96, her: 0.15, txt: "Cabo de aço: só 15% das malas acertam a Rosângela" },
    bilhetedourado: { name: "Bilhete Dourado", cost: 625000000, stage: 96, premio: 0.2, txt: "Primeira classe rende gorjeta: +20% de grana" },
    vagaoluxo: { name: "Vagão de Luxo Particular", top: true, sp: true, cost: 3460000000, stage: 96, passo: 0.02, ouro: 0.4, txt: "Poltrona, cortina e silêncio: +40% de grana e +2% de velocidade" },
    lanternalatao: { name: "Lanterna de Latão", cost: 640000000, stage: 97, silencio: 0.25, txt: "Enxerga o galho antes de pisar: quase nenhum barulho entrega ela" },
    bastaoserra: { name: "Bastão da Serra", cost: 645000000, stage: 97, degrau: 0.12, txt: "Sobe a escadaria do palácio sem perder o fôlego" },
    palacioparticular: { name: "Palácio Particular", top: true, sp: true, cost: 3580000000, stage: 97, passo: 0.02, ouro: 0.4, txt: "Pequeno, mas com torre: +40% de grana e +2% de velocidade" },
    botachumbo: { name: "Botas de Chumbo", cost: 660000000, stage: 98, equilibrio: 0.2, txt: "O vento empurra e ela quase não sai do lugar" },
    birutadourada: { name: "Biruta Dourada", cost: 665000000, stage: 98, premio: 0.2, txt: "Os turistas pagam para saber de que lado vem o vento: +20% de grana" },
    farolparticular: { name: "Farol Particular", top: true, sp: true, cost: 3700000000, stage: 98, passo: 0.02, ouro: 0.4, txt: "Luz própria no fim do mapa: +40% de grana e +2% de velocidade" },
    luvasbaia: { name: "Luvas da Baía", cost: 680000000, stage: 99, bicicleta: 0.85, txt: "Pega a bicicleta livre antes dele quase sempre" },
    buzinabaia: { name: "Buzina da Baía", cost: 685000000, stage: 99, premio: 0.2, txt: "Todo mundo abre passagem e aplaude: +20% de grana" },
    iateparticular: { name: "Iate Particular", top: true, sp: true, cost: 3820000000, stage: 99, passo: 0.02, ouro: 0.4, txt: "Fica parado, mas impressiona: +40% de grana e +2% de velocidade" },
    sapatilhabaile: { name: "Sapatilhas de Baile", cost: 700000000, stage: 100, batida: 0.12, txt: "O pé acerta o passo sozinho: erra bem menos a batida" },
    pandeirofitas: { name: "Pandeiro de Fitas", cost: 705000000, stage: 100, premio: 0.2, txt: "O baile inteiro bate palma: +20% de grana" },
    barcotejo: { name: "Barco Particular", top: true, sp: true, cost: 3940000000, stage: 100, passo: 0.02, ouro: 0.4, txt: "Atravessa o rio quando quiser: +40% de grana e +2% de velocidade" },
    bandejaantiga: { name: "Bandeja de Prata", cost: 720000000, stage: 101, her: 0.15, txt: "Antiga e firme: serve de escudo quando a prateleira cai em cima dela" },
    lupaantiquario: { name: "Lupa de Antiquário", cost: 725000000, stage: 101, premio: 0.2, txt: "Acha relíquia no meio da tralha: +20% de grana" },
    lojaazulejo: { name: "Loja de Azulejos Particular", top: true, sp: true, cost: 4060000000, stage: 101, passo: 0.02, ouro: 0.4, txt: "A fachada da base secreta em Lisboa: +40% de grana e +2% de velocidade" },
    botasagente: { name: "Botas de Agente", cost: 740000000, stage: 102, equilibrio: 0.2, txt: "Sola magnética: o bonde passa raspando e ela quase não balança" },
    relogioagente: { name: "Relógio de Agente", cost: 745000000, stage: 102, premio: 0.2, txt: "Marca a hora e a recompensa: +20% de grana" },
    trofeubonde: { name: "Bonde de Ouro", top: true, sp: true, cost: 4180000000, stage: 102, passo: 0.02, ouro: 0.4, txt: "Lisboa agradece: +40% de grana e +2% de velocidade" },
    // fase 111
    bandejatermica: { name: "Bandeja Térmica", cost: 610000000, stage: 103, tombo: 0.65, txt: "O sorvete não derrete e ela não tropeça à toa: tropeços atrasam 35% menos" },
    conchadourada: { name: "Concha Dourada", cost: 790000000, stage: 103, premio: 0.2, txt: "Encostou no ouvido, tocou \"caixa registradora\": +20% de grana" },
    cabineparticular: { name: "Cabine de Praia Particular", top: true, sp: true, cost: 6400000000, stage: 103, passo: 0.02, ouro: 0.4, txt: "Listrada, com gancho para a bolsa: +40% de grana e +2% de velocidade" },
    // fase 112
    capacetepluma: { name: "Capacete de Pluma", cost: 656000000, stage: 104, her: 0.15, txt: "Amassado, mas honesto: só 15% dos baldes acertam a Rosângela" },
    sandaliatrilha: { name: "Sandália de Trilha", cost: 849000000, stage: 104, degrau: 0.12, txt: "Sobe a escadaria do forte sem perder o fôlego" },
    forteparticular: { name: "Forte Particular", top: true, sp: true, cost: 6880000000, stage: 104, passo: 0.02, ouro: 0.4, txt: "Pequeno, redondo e com bandeirinha: +40% de grana e +2% de velocidade" },
    // fase 113
    sapatilhasurfe: { name: "Sapatilha de Surfe", cost: 705000000, stage: 105, tombo: 0.65, txt: "Gruda até em prancha encerada: tropeços atrasam 35% menos" },
    parafinadourada: { name: "Parafina Dourada", cost: 913000000, stage: 105, premio: 0.2, txt: "Os juízes dão nota alta só pelo brilho: +20% de grana" },
    pranchapedestal: { name: "Prancha de Pedestal", top: true, sp: true, cost: 7400000000, stage: 105, passo: 0.02, ouro: 0.4, txt: "Dourada, no pedestal, à espera de uma onda: +40% de grana e +2% de velocidade" },
    // fase 114
    oculosareia: { name: "Óculos de Areia", cost: 758000000, stage: 106, equilibrio: 0.2, txt: "A rajada vem e ela enxerga: quase não balança" },
    saquinhovento: { name: "Saquinho de Vento", cost: 981000000, stage: 106, premio: 0.2, txt: "Vento engarrafado na origem vende bem: +20% de grana" },
    cataventoparticular: { name: "Cata-vento Particular", top: true, sp: true, cost: 7950000000, stage: 106, passo: 0.02, ouro: 0.4, txt: "Gira até com fofoca: +40% de grana e +2% de velocidade" },
    // fase 115
    galochavermelha: { name: "Galocha Vermelha", cost: 815000000, stage: 107, equilibrio: 0.2, txt: "Firme no trilho: o trenzinho passa e ela quase não balança" },
    sinodetrem: { name: "Sino de Trem", cost: 1055000000, stage: 107, premio: 0.2, txt: "Tocou, todo mundo acha que é promoção: +20% de grana" },
    trenzinhoparticular: { name: "Trenzinho Particular", top: true, sp: true, cost: 8550000000, stage: 107, passo: 0.02, ouro: 0.4, txt: "Para onde ela quiser, inclusive na porta de casa: +40% de grana e +2% de velocidade" },
    // fase 116
    chapeupescador: { name: "Chapéu de Pescador", cost: 876000000, stage: 108, her: 0.15, txt: "Aba larga: só 15% das sardinhas acertam a Rosângela" },
    balancadourada: { name: "Balança Dourada", cost: 1134000000, stage: 108, premio: 0.2, txt: "Pesa sempre a favor dela: +20% de grana" },
    traineiraparticular: { name: "Traineira Particular", top: true, sp: true, cost: 9190000000, stage: 108, passo: 0.02, ouro: 0.4, txt: "Pintada de azul, vermelho e exagero: +40% de grana e +2% de velocidade" },
    // fase 117
    meiadela: { name: "Meia de Lã", cost: 941000000, stage: 109, silencio: 0.25, txt: "Pisa em folha seca e ninguém escuta: quase nenhum barulho entrega ela" },
    cajadotrilha: { name: "Cajado de Trilha", cost: 1219000000, stage: 109, degrau: 0.12, txt: "A serra sobe, o fôlego fica" },
    cabanaparticular: { name: "Cabana Particular", top: true, sp: true, cost: 9880000000, stage: 109, passo: 0.02, ouro: 0.4, txt: "Vista para a enseada e nenhum vizinho: +40% de grana e +2% de velocidade" },
    // fase 118
    sapatilhaprata: { name: "Sapatilha Prateada", cost: 1012000000, stage: 110, tombo: 0.65, txt: "Brilha e não escorrega: tropeços atrasam 35% menos" },
    apitodourado: { name: "Apito Dourado", cost: 1311000000, stage: 110, premio: 0.2, txt: "Um apito e a plateia paga de novo: +20% de grana" },
    golfinhoparticular: { name: "Golfinho de Ouro Particular", top: true, sp: true, cost: 10620000000, stage: 110, passo: 0.02, ouro: 0.4, txt: "Estátua, sorridente e sem conta de peixe: +40% de grana e +2% de velocidade" },
    // fase 119
    capaceteobra: { name: "Capacete de Engenheira", cost: 1088000000, stage: 111, her: 0.15, txt: "Castelo cai, capacete segura: só 15% da areia acerta a Rosângela" },
    pazinhadourada: { name: "Pazinha Dourada", cost: 1409000000, stage: 111, premio: 0.2, txt: "Achou moeda romana na primeira cavada: +20% de grana" },
    casteloareiaparticular: { name: "Castelo de Areia Particular", top: true, sp: true, cost: 11410000000, stage: 111, passo: 0.02, ouro: 0.4, txt: "Com torre, ponte e fiscal contra maré: +40% de grana e +2% de velocidade" },
    // fase 120
    botamagnetica: { name: "Bota Magnética", cost: 1170000000, stage: 112, equilibrio: 0.2, txt: "Gruda no cais: onda solta passa e ela quase não balança" },
    ondaengarrafada: { name: "Onda Engarrafada", cost: 1515000000, stage: 112, premio: 0.2, txt: "Faz \"chuá\" quando abre: +20% de grana" },
    trofeuonda: { name: "Troféu da Onda", top: true, sp: true, cost: 12270000000, stage: 112, passo: 0.02, ouro: 0.4, txt: "De ouro, e não molha o tapete: +40% de grana e +2% de velocidade" },
    // fase 121
    sapatoborracha: { name: "Sapato de Borracha", cost: 1257000000, stage: 113, degrau: 0.12, txt: "Sobe a rua do Chiado sem perder o fôlego nem a pose" },
    marcadordourado: { name: "Marcador Dourado", cost: 1628000000, stage: 113, premio: 0.2, txt: "Sabe sempre onde parou o dinheiro: +20% de grana" },
    livrariaesquina: { name: "Livraria de Esquina Particular", top: true, sp: true, cost: 13190000000, stage: 113, passo: 0.02, ouro: 0.4, txt: "Com vitrine, poltrona e cheiro de papel: +40% de grana e +2% de velocidade" },
    // fase 122
    pantufaazul: { name: "Pantufa Azul", cost: 1352000000, stage: 114, silencio: 0.25, txt: "Passo de nuvem: quase nenhum barulho entrega ela" },
    carimbodourado: { name: "Carimbo Dourado", cost: 1750000000, stage: 114, premio: 0.2, txt: "Carimbou, valorizou: +20% de grana" },
    estanteinfinita: { name: "Estante Infinita Particular", top: true, sp: true, cost: 14180000000, stage: 114, passo: 0.02, ouro: 0.4, txt: "Vai até o teto e tem escadinha de rodas: +40% de grana e +2% de velocidade" },
    // fase 123
    sapatobaile: { name: "Sapato de Baile", cost: 1453000000, stage: 115, tombo: 0.65, txt: "Fivela firme, passo certo: tropeços atrasam 35% menos" },
    lequedourado: { name: "Leque Dourado", cost: 1882000000, stage: 115, premio: 0.2, txt: "Abana e as gorjetas voam até ela: +20% de grana" },
    carruagemparticular: { name: "Carruagem Particular", top: true, sp: true, cost: 15240000000, stage: 115, passo: 0.02, ouro: 0.4, txt: "Dourada, com porta-copo de época: +40% de grana e +2% de velocidade" },
    // fase 124
    meiaveludo: { name: "Meia de Veludo", cost: 1562000000, stage: 116, silencio: 0.25, txt: "Desliza no mármore: quase nenhum barulho entrega ela" },
    escadinhadobravel: { name: "Escadinha Dobrável", cost: 2023000000, stage: 116, degrau: 0.12, txt: "Sobe dois andares de estante sem perder o fôlego" },
    bibliotecaparticular: { name: "Biblioteca Particular", top: true, sp: true, cost: 16390000000, stage: 116, passo: 0.02, ouro: 0.4, txt: "Em miniatura, com globo e tudo: +40% de grana e +2% de velocidade" },
    // fase 125
    escudolivro: { name: "Escudo de Capa Dura", cost: 1679000000, stage: 117, her: 0.15, txt: "Capa dura de verdade: só 15% dos livros acertam a Rosângela" },
    penadourada: { name: "Pena Dourada", cost: 2174000000, stage: 117, premio: 0.2, txt: "Assina, e o autógrafo vale mais que o livro: +20% de grana" },
    torreparticular: { name: "Torre de Livros Particular", top: true, sp: true, cost: 17620000000, stage: 117, passo: 0.02, ouro: 0.4, txt: "Sete andares de leitura atrasada: +40% de grana e +2% de velocidade" },
    // fase 126
    galochaancora: { name: "Galocha com Âncora", cost: 1805000000, stage: 118, equilibrio: 0.2, txt: "A ventania passa, ela fica: quase não balança" },
    caixacorreio: { name: "Caixa de Correio Dourada", cost: 2338000000, stage: 118, premio: 0.2, txt: "Chegou carta, e tinha dinheiro: +20% de grana" },
    veleiropapel: { name: "Veleiro de Papel Particular", top: true, sp: true, cost: 18940000000, stage: 118, passo: 0.02, ouro: 0.4, txt: "Navega e ainda dá para ler a vela: +40% de grana e +2% de velocidade" },
    // fase 127
    tamancopintado: { name: "Tamanco Pintado", cost: 1940000000, stage: 119, equilibrio: 0.2, txt: "Toc, toc, toc: firme na onda de papel, quase não balança" },
    medalhapapel: { name: "Medalha de Papel Dourado", cost: 2513000000, stage: 119, premio: 0.2, txt: "Ninguém conferiu e todo mundo respeitou: +20% de grana" },
    farolondaparticular: { name: "Farol da Onda Particular", top: true, sp: true, cost: 20360000000, stage: 119, passo: 0.02, ouro: 0.4, txt: "Ilumina, avisa e se exibe: +40% de grana e +2% de velocidade" },
    // fase 128
    elmopluma: { name: "Elmo de Pluma", cost: 2086000000, stage: 120, her: 0.15, txt: "Faz \"tóin\" e protege: só 15% das laranjas acertam a Rosângela" },
    chaveantiga: { name: "Chave Antiga", cost: 2701000000, stage: 120, premio: 0.2, txt: "Abre a porta do cofre certo: +20% de grana" },
    casteloparticular: { name: "Castelo Particular", top: true, sp: true, cost: 21880000000, stage: 120, passo: 0.02, ouro: 0.4, txt: "Com ponte levadiça e campainha: +40% de grana e +2% de velocidade" },
    // fase 129
    bandejamadeira: { name: "Bandeja de Madeira", cost: 2242000000, stage: 121, tombo: 0.65, txt: "Cabe um livro aberto e dois bolos: tropeços atrasam 35% menos" },
    oculosleitor: { name: "Óculos de Leitor", cost: 2904000000, stage: 121, premio: 0.2, txt: "Lê o preço miudinho antes dos outros: +20% de grana" },
    barracaparticular: { name: "Barraca de Livros Particular", top: true, sp: true, cost: 23530000000, stage: 121, passo: 0.02, ouro: 0.4, txt: "Toldo vermelho e cadeira para a freguesia: +40% de grana e +2% de velocidade" },
    // fase 130
    botasilenciosa: { name: "Bota Silenciosa", cost: 2410000000, stage: 122, silencio: 0.25, txt: "Sola de agente: quase nenhum barulho entrega ela" },
    canetaagente: { name: "Caneta de Agente", cost: 3122000000, stage: 122, premio: 0.2, txt: "Escreve, grava e assina recibo: +20% de grana" },
    trofeulivro: { name: "Troféu do Livro", top: true, sp: true, cost: 25290000000, stage: 122, passo: 0.02, ouro: 0.4, txt: "De ouro, e sem erro de digitação: +40% de grana e +2% de velocidade" },
    // fase 131
    pantufamuseu: { name: "Pantufa de Museu", cost: 2591000000, stage: 123, silencio: 0.25, txt: "Desliza no piso encerado sem um pio: quase nenhum barulho entrega ela" },
    pincelprata: { name: "Pincel de Prata", cost: 3356000000, stage: 123, premio: 0.2, txt: "Um retoque aqui, outro ali, e a bolsa vale mais: +20% de grana" },
    paineloparticular: { name: "Painel Particular", top: true, sp: true, cost: 27190000000, stage: 123, passo: 0.02, ouro: 0.4, txt: "Azulejo do chão ao teto, com a Rosângela no meio: +40% de grana e +2% de velocidade" },
    // fase 132
    tenisplataforma: { name: "Tênis de Plataforma", cost: 2786000000, stage: 124, equilibrio: 0.2, txt: "Gruda no chão da estação: a multidão empurra e ela quase não balança" },
    passedourado: { name: "Passe Dourado", cost: 3607000000, stage: 124, premio: 0.2, txt: "Passa em qualquer catraca, com tapete vermelho: +20% de grana" },
    estacaoparticular: { name: "Estação Particular", top: true, sp: true, cost: 29230000000, stage: 124, passo: 0.02, ouro: 0.4, txt: "Um banco, um relógio e nenhuma fila: +40% de grana e +2% de velocidade" },
    // fase 133
    chinelovaral: { name: "Chinelo de Varal", cost: 2994000000, stage: 125, degrau: 0.12, txt: "Foi secar no sol e voltou leve: sobe a escadaria sem perder o fôlego" },
    pregadordourado: { name: "Pregador Dourado", cost: 3878000000, stage: 125, premio: 0.2, txt: "Prende até nota ao vento: +20% de grana" },
    varalparticular: { name: "Varal Particular", top: true, sp: true, cost: 31420000000, stage: 125, passo: 0.02, ouro: 0.4, txt: "Três andares de roupa e uma vista: +40% de grana e +2% de velocidade" },
    // fase 134
    sapatilhaladeira: { name: "Sapatilha de Ladeira", cost: 3219000000, stage: 126, degrau: 0.12, txt: "Sola de borracha para subir a Graça sem perder a graça" },
    postalraro: { name: "Postal Raro", cost: 4169000000, stage: 126, premio: 0.2, txt: "O último que ainda mostra a cidade azul: +20% de grana" },
    miranteazul: { name: "Mirante Azul Particular", top: true, sp: true, cost: 33770000000, stage: 126, passo: 0.02, ouro: 0.4, txt: "Com luneta, sombra e nenhuma selfie alheia: +40% de grana e +2% de velocidade" },
    // fase 135
    botajardim: { name: "Bota de Jardim", cost: 3460000000, stage: 127, equilibrio: 0.2, txt: "Pé firme na grama: a correria passa e ela quase não balança" },
    regadorprata: { name: "Regador de Prata", cost: 4482000000, stage: 127, premio: 0.2, txt: "Rega e a grana floresce: +20% de grana" },
    coretojardim: { name: "Coreto de Jardim Particular", top: true, sp: true, cost: 36310000000, stage: 127, passo: 0.02, ouro: 0.4, txt: "Com banda só para ela: +40% de grana e +2% de velocidade" },
    // fase 136
    capaceteceramica: { name: "Capacete de Cerâmica", cost: 3720000000, stage: 128, her: 0.15, txt: "Pintado à mão e à prova de espuma: só 15% dos moldes acertam a Rosângela" },
    azulejoouro: { name: "Azulejo de Ouro", cost: 4818000000, stage: 128, premio: 0.2, txt: "Peça única, brilho duplo: +20% de grana" },
    fornoazulejo: { name: "Forno de Azulejo Particular", top: true, sp: true, cost: 39030000000, stage: 128, passo: 0.02, ouro: 0.4, txt: "Assa azulejo de manhã e pão à tarde: +40% de grana e +2% de velocidade" },
    // fase 137
    chapeumoleira: { name: "Chapéu de Moleira", cost: 3999000000, stage: 129, her: 0.15, txt: "Aba larga e muita farinha: só 15% das almofadas acertam a Rosângela" },
    botamuralha: { name: "Bota de Muralha", cost: 5179000000, stage: 129, degrau: 0.12, txt: "Sobe degrau de castelo como quem vai à padaria" },
    moinhoparticular: { name: "Moinho Particular", top: true, sp: true, cost: 41960000000, stage: 129, passo: 0.02, ouro: 0.4, txt: "Mói trigo, café e fofoca: +40% de grana e +2% de velocidade" },
    // fase 138
    sandaliapraca: { name: "Sandália de Praça", cost: 4299000000, stage: 130, equilibrio: 0.2, txt: "Tira larga e sola firme: a excursão empurra e ela quase não balança" },
    sombrinhadourada: { name: "Sombrinha Dourada", cost: 5567000000, stage: 130, premio: 0.2, txt: "Única sombra da praça, com ingresso: +20% de grana" },
    templodebolso: { name: "Templo de Bolso", top: true, sp: true, cost: 45100000000, stage: 130, passo: 0.02, ouro: 0.4, txt: "Quatorze colunas, dobrável: +40% de grana e +2% de velocidade" },
    // fase 139
    alpargatacozinha: { name: "Alpargata de Cozinha", cost: 4621000000, stage: 131, silencio: 0.25, txt: "Pisa macio até em casca de ovo: quase nenhum barulho entrega ela" },
    formadourada: { name: "Forma Dourada", cost: 5985000000, stage: 131, premio: 0.2, txt: "Todo doce sai no ponto e no preço: +20% de grana" },
    cozinhamosteiro: { name: "Cozinha Particular do Mosteiro", top: true, sp: true, cost: 48490000000, stage: 131, passo: 0.02, ouro: 0.4, txt: "Fogão para trinta panelas e uma Rosângela: +40% de grana e +2% de velocidade" },
    // fase 140
    galochaazul: { name: "Galocha Azul", cost: 4968000000, stage: 132, silencio: 0.25, txt: "Pisa na água sem fazer \"ploc\": quase nenhum barulho entrega ela" },
    frascoazul: { name: "Frasco de Azul", cost: 6434000000, stage: 132, premio: 0.2, txt: "O azul verdadeiro, colhido na nascente: +20% de grana" },
    trofeuazulejo: { name: "Troféu do Azulejo", top: true, sp: true, cost: 52120000000, stage: 132, passo: 0.02, ouro: 0.4, txt: "Pintado à mão pela cidade inteira: +40% de grana e +2% de velocidade" },
    // fase 141
    chapeumala: { name: "Chapéu Amortecedor", cost: 5341000000, stage: 133, her: 0.15, txt: "Forrado de meia de viagem: só 15% das malas acertam a Rosângela" },
    etiquetadourada: { name: "Etiqueta Dourada", cost: 6916000000, stage: 133, premio: 0.2, txt: "Mala com etiqueta dourada sai primeiro: +20% de grana" },
    carrinhoparticular: { name: "Carrinho de Mala Particular", top: true, sp: true, cost: 56030000000, stage: 133, passo: 0.02, ouro: 0.4, txt: "Motorista, buzina e tapete: +40% de grana e +2% de velocidade" },
    // fase 142
    meianeoprene: { name: "Meia de Neoprene", cost: 5741000000, stage: 134, silencio: 0.25, txt: "Pisa no molhado sem fazer \"chlep\": quase nenhum barulho entrega ela" },
    escamadourada: { name: "Escama Dourada", cost: 7435000000, stage: 134, premio: 0.2, txt: "Presente do peixe mais fofoqueiro: +20% de grana" },
    aquarioparticular: { name: "Aquário Particular", top: true, sp: true, cost: 60230000000, stage: 134, passo: 0.02, ouro: 0.4, txt: "Com um peixe que escuta tudo e não conta nada: +40% de grana e +2% de velocidade" },
    // fase 143
    coletevento: { name: "Colete Corta-Vento", cost: 6172000000, stage: 135, equilibrio: 0.2, txt: "Fecha até o pescoço: a rajada vem e ela quase não balança" },
    farolprata: { name: "Farol de Prata", cost: 7993000000, stage: 135, premio: 0.2, txt: "Ilumina a ponte e o caminho da grana: +20% de grana" },
    ponteparticular: { name: "Ponte Particular", top: true, sp: true, cost: 64750000000, stage: 135, passo: 0.02, ouro: 0.4, txt: "Liga a cozinha à varanda, sem pedágio: +40% de grana e +2% de velocidade" },
    // fase 144
    caixotedecabeca: { name: "Caixote de Cabeça", cost: 6635000000, stage: 136, her: 0.15, txt: "Tem até janelinha: só 15% dos pacotes acertam a Rosângela" },
    botaarmazem: { name: "Bota de Armazém", cost: 8592000000, stage: 136, degrau: 0.12, txt: "Sobe a escada de ferro do armazém sem ranger nem cansar" },
    leilaoparticular: { name: "Salão de Leilão Particular", top: true, sp: true, cost: 69610000000, stage: 136, passo: 0.02, ouro: 0.4, txt: "Quem dá mais é sempre ela: +40% de grana e +2% de velocidade" },
    // fase 145
    sapatoconves: { name: "Sapato de Convés", cost: 7132000000, stage: 137, tombo: 0.65, txt: "Sola que não escorrega: tropeços atrasam 35% menos" },
    ancoradourada: { name: "Âncora Dourada", cost: 9237000000, stage: 137, premio: 0.2, txt: "Segura a grana no lugar: +20% de grana" },
    barcodasseis: { name: "Barco das Seis Particular", top: true, sp: true, cost: 74830000000, stage: 137, passo: 0.02, ouro: 0.4, txt: "Sai na hora que ela chegar: +40% de grana e +2% de velocidade" },
    // fase 146
    botasalina: { name: "Bota de Salina", cost: 7667000000, stage: 138, equilibrio: 0.2, txt: "Cano alto e pé firme no sal: a revoada passa e ela quase não balança" },
    penarosa: { name: "Pena Cor-de-Rosa", cost: 9929000000, stage: 138, premio: 0.2, txt: "Presente de um flamingo que não quis se identificar: +20% de grana" },
    salinaparticular: { name: "Salina Particular", top: true, sp: true, cost: 80440000000, stage: 138, passo: 0.02, ouro: 0.4, txt: "Tempera a cidade inteira: +40% de grana e +2% de velocidade" },
    // fase 147
    sapatoembarque: { name: "Sapato de Embarque", cost: 8242000000, stage: 139, equilibrio: 0.2, txt: "Firme na plataforma: a despedida empurra e ela quase não balança" },
    botinaestacao: { name: "Botina de Estação", cost: 10674000000, stage: 139, degrau: 0.12, txt: "Sobe a escadaria com o trem apitando e não perde o fôlego" },
    vagaoparis: { name: "Vagão-Leito Particular", top: true, sp: true, cost: 86470000000, stage: 139, passo: 0.02, ouro: 0.4, txt: "Cama, abajur e janela com vista para a fofoca: +40% de grana e +2% de velocidade" },
    // fase 148
    sapatilhafila: { name: "Sapatilha de Fila", cost: 8860000000, stage: 140, silencio: 0.25, txt: "Avança na fila sem ninguém notar: quase nenhum barulho entrega ela" },
    senhadourada: { name: "Senha Dourada", cost: 11475000000, stage: 140, premio: 0.2, txt: "É sempre a próxima a ser chamada: +20% de grana" },
    guicheparticular: { name: "Guichê Particular", top: true, sp: true, cost: 92960000000, stage: 140, passo: 0.02, ouro: 0.4, txt: "Atende só ela, com cafezinho: +40% de grana e +2% de velocidade" },
    // fase 149
    tenisembarque: { name: "Tênis de Portão", cost: 9525000000, stage: 141, equilibrio: 0.2, txt: "Corre do portão 1 ao 90: a multidão empurra e ela quase não balança" },
    milhasdouradas: { name: "Milhas Douradas", cost: 12335000000, stage: 141, premio: 0.2, txt: "Acumula até andando a pé: +20% de grana" },
    jatinhofofoca: { name: "Jatinho da Fofoca", top: true, sp: true, cost: 99930000000, stage: 141, passo: 0.02, ouro: 0.4, txt: "Decola com notícia fresca: +40% de grana e +2% de velocidade" },
    // fase 150
    botaturbina: { name: "Bota Antiturbina", cost: 10239000000, stage: 142, equilibrio: 0.2, txt: "Pesa na hora certa: a hélice sopra e ela quase não balança" },
    oculosaviadora: { name: "Óculos de Aviadora", cost: 13260000000, stage: 142, premio: 0.2, txt: "Enxerga a grana acima das nuvens: +20% de grana" },
    trofeumala: { name: "Troféu da Mala", top: true, sp: true, cost: 107430000000, stage: 142, passo: 0.02, ouro: 0.4, txt: "De ouro, com rodinhas: +40% de grana e +2% de velocidade" },
    // @@GEAR
    capacetelivro: { name: 'Capacete de Enciclopédia', cost: 90000, stage: 24, her: 0.12, txt: 'Livro que cai ali fica ali: só 12% dos livros acertam ela' },
    carrinholivros: { name: 'Carrinho de Livros', cost: 120000, stage: 24, premio: 0.2, txt: 'Entrega de acervo dá gorjeta: +20% de grana' },
    luvaescalada: { name: 'Luva de Escalada', cost: 130000, stage: 25, equilibrio: 0.15, txt: 'Segura firme no corrimão: a ventania balança pouco' },
    chapeuamarrado: { name: 'Chapéu com Cordão', cost: 150000, stage: 25, premio: 0.2, txt: 'O vento não leva nem o sagui: +20% de grana' },
    trianguloforro: { name: 'Triângulo de Bolso', cost: 170000, stage: 26, batida: 0.08, txt: 'Marca o compasso do forró e quase não perde a batida' },
    chapeucouro: { name: 'Chapéu de Couro', cost: 190000, stage: 26, premio: 0.2, txt: 'Estilo de vaqueiro na feira: +20% de grana' },
    lanterna: { name: 'Lanterna de Neblina', cost: 220000, stage: 27, silencio: 0.08, txt: 'Enxerga dois passos na névoa e sabe quando ela vem' },
    botatrilha: { name: 'Bota de Trilha', cost: 250000, stage: 27, shh: 0.5, txt: 'Pisa firme no escuro: cada tropeço custa a metade' },
    furafila: { name: 'Cupom Fura-Fila', cost: 5000, stage: 1, tombo: 0.65, txt: 'Passa na frente de todo mundo: tropeços atrasam 35% menos' },
    listona: { name: 'Lista de Presentes', cost: 8000, stage: 1, premio: 0.2, txt: 'Já sabe o que comprar com a recompensa: +20% de grana' },
    capa: { name: 'Capa de Chuva Amarela', cost: 9000, stage: 2, vel: 0.012, txt: 'Seca e leve: um pouco mais rápida no toró (+1,2%)' },
    rodo: { name: 'Rodo Emprestado', cost: 13000, stage: 2, escorrega: 0.04, txt: 'Ela puxa água pro caminho dele: o ladrão escorrega o dobro' },
    vip: { name: 'Pulseira VIP de Papel', cost: 15000, stage: 3, longe: 8, txt: 'Entra em qualquer calçada: ele só some 8 m mais adiante' },
    cotovelo: { name: 'Cotovelo de Sexta', cost: 22000, stage: 3, tombo: 0.65, txt: 'Abre caminho entre as mesas: tropeços atrasam 35% menos' },
    radinho: { name: 'Radinho de Pilha', cost: 20000, stage: 4, tombo: 0.6, txt: 'Sabe a hora do intervalo e desvia da multidão: tropeços atrasam 40% menos' },
    revista: { name: 'Revista Babado Quente', cost: 30000, stage: 4, premio: 0.2, txt: 'Vende o spoiler do último capítulo: +20% de grana' },
    apitao: { name: 'Apito de Mestre', cost: 28000, stage: 5, apito: 0.025, txt: 'Ela apita também: o ladrão é apontado bem mais vezes' },
    viseira: { name: 'Viseira Anticonfete', cost: 42000, stage: 5, confete: 0.4, txt: 'Confete não entra no olho: as nuvens escondem o ladrão bem menos' },
    cadeado: { name: 'Senha da Bicicleta', cost: 38000, stage: 6, bicicleta: 0.85, txt: 'Ela quase sempre chega antes na bike' },
    capacetebike: { name: 'Capacete de Ciclista', cost: 55000, stage: 6, pedalada: 4, txt: 'Pedala sem medo: cada bike dela rende 4 m a mais' },
    meia: { name: 'Meia de Compressão', cost: 14000, stage: 7, degrau: 0.05, txt: 'Panturrilha de aço: +5% de velocidade na escadaria' },
    relogiao: { name: 'Relógio da Estação', cost: 12000, stage: 8, prazo: 5, txt: 'Ganha 5 segundos antes do trem das 18h sair' },
    cracha: { name: 'Atestado de Atraso', cost: 18000, stage: 8, atraso: 0.8, txt: 'Perdeu o trem? O chefe entende: paga 80% em vez da metade' },
    po: { name: 'Pó de Arroz de TV', cost: 26000, stage: 9, ibope: 3, txt: 'Sem brilho na testa: cada desvio sobe mais a audiência' },
    ponto: { name: 'Ponto no Ouvido', cost: 39000, stage: 9, corta: 0.3, txt: 'Ouve o "corta!" antes: o diretor interrompe bem menos e cada desvio e escolha rende mais' },
    gengibre: { name: 'Pastilha de Gengibre', cost: 9000, stage: 10, voz: 0.08, txt: 'Garganta nova: a galera gosta mais do que ouve' },
    micouro: { name: 'Microfone Dourado', cost: 14000, stage: 10, premio: 0.2, txt: 'Brilha tanto que o cachê sobe 20%' },
    bandejao: { name: 'Bandeja com Borda', cost: 16000, stage: 11, borda: 0.95, txt: 'A borda segura o prejuízo: mesmo com chopp derramado a conta paga quase inteira (95%)' },
    sapatao: { name: 'Sapato de Garçom', cost: 24000, stage: 11, vel: 0.01, txt: '30 anos de salão no solado: +1% de velocidade' },
    // Itens das praias (owner, 3 Dec: "crie novos itens para as fases de Copacabana"): `praia` = difficulty where they work.
    raquete: { name: 'Raquete de Frescobol', cost: 1500, praia: 0, atk: 0.08, txt: 'Saque pesado na cabeça do pombo: +8% de ataque' },
    peneira: { name: 'Peneira de Moedas', cost: 2500, praia: 0, premio: 0.2, txt: 'Peneira a areia depois da briga: +20% de grana' },
    apitosalva: { name: 'Apito de Salva-vidas', cost: 4000, praia: 1, chefe: 4, txt: 'Apitou, juntou gente: o Arrastão chega 25% mais rápido' },
    vinagre: { name: 'Vinagre da Vovó', cost: 5000, praia: 1, agua: 0.2, txt: 'Receita antiga: a Água-Viva machuca 80% menos' },
    chapeu: { name: 'Chapéu de Palha', cost: 9000, praia: 2, burn: 0.2, txt: 'Sombra própria: o Sol de Rachar quase não queima o seu pique' },
    chinelao: { name: 'Chinelo Voador', cost: 11000, praia: 2, crit: 0.08, txt: 'Pontaria de mãe: +8% de golpe crítico' },
    pedepato: { name: 'Pé de Pato', cost: 18000, praia: 3, mar: 0.5, txt: 'Foge nadando: a Vala e a Ressaca machucam metade' },
    prancha: { name: 'Prancha Remendada', cost: 24000, praia: 3, maratk: 0.35, txt: 'Dá pranchada na onda: +35% de ataque contra a Vala e a Ressaca' },
    corneta: { name: 'Corneta de Plástico', cost: 40000, praia: 4, gol: 0.5, txt: 'Abafa a comemoração: cada gol da Germânia anima os inimigos pela metade' },
    camisa: { name: 'Camisa da Sorte Furada', cost: 50000, praia: 4, premio: 0.2, txt: 'Nunca lavada, nunca perdeu: +20% de grana' },
    branco: { name: 'Roupa Branca de Virada', cost: 55000, praia: 5, leve: 0.85, txt: 'Paz no ano novo: você leva 15% menos dano' },
    lentilha: { name: 'Lentilha da Sorte', cost: 65000, praia: 5, premio: 0.2, txt: 'No bolso desde a ceia: +20% de grana' },
    peruca: { name: 'Peruca de Disfarce', cost: 70000, praia: 6, flash: 0.4, txt: 'Ninguém reconhece: os flashes do Paparazzo acontecem 60% menos' },
    exclusiva: { name: 'Contrato de Exclusividade', cost: 85000, praia: 6, furo: 2.5, txt: 'O Bafafá paga pra ver: o furo de reportagem acontece bem mais' }
  };
  // Um item top por fase (owner, 5 Dec: "itens mais caros"; docs/SPEC.md "Um item top por fase"). [id, name, area, sub, path position, joke]
  // Their own effect keys, so they add to the older items instead of competing with them: see topFx.
  [['cadeirarei', 'Trono de Praia do Rei', 0, 0, 1, 'Reclina em sete posições e o pombo respeita'],
    ['guardablindado', 'Guarda-Sol Blindado', 0, 1, 2, 'Aguenta ventania, bolada e opinião alheia'],
    ['sapatodoce', 'Sapato de Mil Passos', 1, 0, 3, 'Palmilha de nuvem para quem almoça correndo'],
    ['carrinholuxo', 'Carrinho de Praia Turbinado', 0, 2, 4, 'Tem sombra, som e porta-biscoito'],
    ['personalescada', 'Aula com a Personal da Escadaria', 1, 7, 5, 'Ela grita "mais um degrau" até dar certo'],
    ['carregador', 'Carregador Particular', 1, 13, 6, 'Leva as sacolas e ainda negocia'],
    ['cartaodiamante', 'Cartão Cliente Diamante', 1, 1, 7, 'Fura a fila da liquidação com classe'],
    ['guardatitanio', 'Guarda-chuva de Titânio', 1, 12, 8, 'O granizo bate e pede desculpa'],
    ['jetboia', 'Jet Boia Dourada', 0, 3, 9, 'Passa por cima da ressaca acenando'],
    ['assentovip', 'Assento Reservado Vitalício', 1, 8, 10, 'O trem espera. Quase sempre'],
    ['costureira', 'Costureira Exclusiva', 1, 14, 11, 'Fantasia sob medida antes de o bloco sair'],
    ['capaespacial', 'Capa Espacial', 1, 2, 12, 'Testada em toró e promessa de político'],
    ['certificado', 'Certificado de Autenticidade', 1, 16, 13, 'Assinado por alguém muito sério'],
    ['cativa', 'Cadeira Cativa', 1, 17, 14, 'Entra pela porta da frente, sem rampa lotada'],
    ['personalorla', 'Treinador da Orla', 1, 20, 15, 'Conta a série e finge que não viu a pausa'],
    ['cantora', 'Professora de Canto Italiana', 1, 10, 16, 'Mamma mia, agora afina'],
    ['tenisled', 'Tênis de LED', 1, 3, 17, 'Ilumina a calçada e assusta o ladrão'],
    ['telaobolso', 'Telão de Bolso', 0, 4, 18, 'Assiste ao gol da Germânia e nem liga'],
    ['cartola', 'Capa de Chuva do Cartola', 1, 18, 19, 'Quem manda no estádio não se molha'],
    ['bandejaprata', 'Bandeja de Prata Maciça', 1, 11, 20, 'Pesa tanto que ninguém derruba'],
    ['noelcontratado', 'Papai Noel Contratado', 1, 15, 21, 'Abre caminho no Saara tocando o sino'],
    ['tvbolso', 'TV de Bolso 8K', 1, 4, 22, 'Corre sem perder o último capítulo'],
    ['brancogrife', 'Branco de Grife', 0, 5, 23, 'Pulou sete ondas com etiqueta e tudo'],
    ['bandeiraoseda', 'Bandeirão de Seda', 1, 19, 24, 'A Geral levanta e deixa passar'],
    ['destaque', 'Fantasia de Destaque', 1, 5, 25, 'Pluma até o teto: o bloco abre alas'],
    ['seguranca', 'Segurança Particular', 0, 6, 26, 'De terno na areia, coitado'],
    ['bikeeletrica', 'Bicicleta Elétrica', 1, 6, 27, 'Greve? Que greve?'],
    ['camarim', 'Camarim Estrelado', 1, 9, 28, 'Estrela na porta e toalha quentinha'],
    ['camaroteopera', 'Camarote de Veludo', 1, 21, 20.5, 'Porta exclusiva, atalho garantido'],
    ['carroalegorico', 'Carro Alegórico Próprio', 1, 22, 21.5, 'Desfila de carona e acena pro povo'],
    ['lancha', 'Lancha Particular', 1, 23, 22.5, 'Chega em Niterói antes do apito'],
    ['cartaoleitor', 'Cartão de Leitor Vitalício', 1, 24, 28.5, 'O acervo inteiro abre pra ela'],
    ['cabinevip', 'Cabine Exclusiva do Bondinho', 1, 25, 29.5, 'Sobe sozinha e sem fila'],
    ['trioforro', 'Trio de Forró Particular', 1, 26, 30.5, 'A feira inteira dança no ritmo dela'],
    ['trempanoramico', 'Trem Panorâmico Particular', 1, 27, 31.5, 'Chega ao Corcovado antes da neblina']
  ].forEach(function (r) {
    var g = { name: r[1], top: true, cost: 5000 * Math.round((100000 + (r[4] - 1) * 900000 / 27) / 5000), ouro: 0.4 }, sub = r[3], help;
    if (r[2] === 0) { g.praia = sub; g.escudo = 0.85; help = '15% menos dano'; }
    else {
      g.stage = sub;
      if ([13, 14, 15, 16, 20].indexOf(sub) >= 0) { g.labia = 0.05; help = sub === 20 ? 'série mais rápida' : 'fecha negócio mais rápido'; }
      else if (sub === 8) { g.folga = 4; help = '4 s a mais antes do trem'; }
      else if (sub === 10) { g.gogo = 0.06; help = 'a plateia gosta mais'; }
      else { g.passo = 0.02; help = '+2% de velocidade'; }
    }
    g.txt = r[5] + ': +40% de grana e ' + help;
    GEAR[r[0]] = g;
  });
  // Effect `k` of the owned top item of the phase being played (beach or stage), or `d`.
  function topFx(s, k, d) {
    var g = s.gear; if (g) for (var id in g) { var it = GEAR[id]; if (it && it.top && it[k] != null && (s.area === 0 ? it.praia === s.diff : it.stage === s.run.stage)) return it[k]; }
    return d;
  }
  // Effect `k` of an owned item of the stage being played, or `d`.
  function fase(s, k, d) { var g = s.gear; if (g) for (var id in g) { var it = GEAR[id]; if (it && it.stage === s.run.stage && it[k] != null) return it[k]; } return d; }
  // Same for the beach items: effect `k` of an owned item of the Copacabana difficulty being played, or `d`.
  function praia(s, k, d) { var g = s.gear; if (g && s.area === 0) for (var id in g) { var it = GEAR[id]; if (it && it.praia === s.diff && it[k] != null) return it[k]; } return d; }
  // The gym outfit she is wearing ('' = her usual clothes) and its effect `k`.
  function roupaDe(s) { var id = s.run.roupa; return id && has(s, id) && GEAR[id] && GEAR[id].roupa ? id : ''; }
  function roupaFx(s, k) { var id = roupaDe(s); return id && stage(s).shop && stage(s).shop.gym ? GEAR[id][k] || 0 : 0; }
  function vestir(s, id) { if (!has(s, id) || !GEAR[id] || !GEAR[id].roupa) return false; s.run.roupa = id; return true; }
  function loseAt(s) { return (stage(s).loseGap || RUN.loseGap) + (has(s, 'grau') ? GEAR.grau.lose : 0) + fase(s, 'longe', 0); }
  // The stage's tripping penalty; the Guarda-chuva softens the rain and pokes people on dry days.
  function tripMult(s, st) { var m = st.trip || 1; if (!has(s, 'guarda')) return m; return st.trip ? 1 + (st.trip - 1) * GEAR.guarda.rain : m * GEAR.guarda.dry; }
  function has(s, id) { return !!(s.gear && s.gear[id]); }
  function buyGear(s, id) { var g = GEAR[id]; if (!g || has(s, id) || s.grana < g.cost || (g.centro && !ouvidorOpen(s)) || (g.stage != null && !phaseUnlocked(s, phaseOf(1, g.stage))) || (g.praia != null && !phaseUnlocked(s, phaseOf(0, g.praia))) || (g.fase && openPhases(s) < g.fase)) return false; s.grana -= g.cost; if (!s.gear) s.gear = {}; s.gear[id] = 1; if (g.roupa) s.run.roupa = id; return true; }
  // Isopor: two snacks sold from kiosk level 1, in the same 1h slot as the dishes; the price grows with the level.
  var ISOPOR = [{ id: 'milho', name: 'Milho Cozido', base: 60 }, { id: 'caldo', name: 'Caldo de Cana', base: 80 }];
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
    'sol-de-rachar':  { name: 'Sol de Rachar',     hp: 30, atk: 2.4, xp: 11, grana: 7,  weight: 2, minDiff: 1, burn: 0.3, noNight: true },
    'guarda-sol':     { name: 'Guarda-Sol Voador', hp: 30, atk: 2.6, xp: 12, grana: 8,  weight: 2, minDiff: 2, fly: true, noNight: true },
    'vala':           { name: 'A Vala',            hp: 48, atk: 4.5, xp: 18, grana: 10, weight: 2, minDiff: 3, sea: true },
    'ressaca':        { name: 'Ressaca',           hp: 60, atk: 5,  xp: 22, grana: 12, weight: 1, minDiff: 3, sea: true },
    'paparazzo':      { name: 'Paparazzo',         hp: 34, atk: 3,  xp: 14, grana: 10, weight: 4, minDiff: 6, flash: 0.35, person: true },
    // Réveillon at night only (owner, 7 Dec): no sun; a runaway rocket that explodes and a vendor selling a spot on the sand.
    'rojao':          { name: 'Rojão Desgovernado', hp: 30, atk: 2.4, xp: 11, grana: 7, weight: 2, minDiff: 5, onlyNight: true, fly: true, boom: 0.2 },
    'cercadinho':     { name: 'Quiosqueiro do Cercadinho', hp: 30, atk: 2.2, xp: 11, grana: 9, weight: 2, minDiff: 5, onlyNight: true, distract: 0.25, person: true },
    'espumante':      { name: 'Estourador de Espumante', hp: 30, atk: 2.2, xp: 11, grana: 9, weight: 2, minDiff: 5, onlyNight: true, boom: 0.15, distract: 0.2, person: true },
    'tio-selfie':     { name: 'Tio do Pau de Selfie', hp: 30, atk: 2.2, xp: 11, grana: 8, weight: 2, minDiff: 5, onlyNight: true, flash: 0.3, person: true },
    'sete-ondas':     { name: 'Pulador das Sete Ondas', hp: 32, atk: 2.3, xp: 12, grana: 8, weight: 2, minDiff: 5, onlyNight: true, boom: 0.2, person: true },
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
  // Coleção de modelos (owner, 3 Dec: "mais modelos de óculos e tênis ... coleção na mochila"; then "precisam dar
  // algum bônus"). fx = bonus while worn, on top of the Loja tier stats (glasses: grana, crit, xp; shoes: spd, dodge, premio). Parody names and art without logos or brand marks.
  // tier = comes with that Loja tier; cost = bought with grana in the Mochila collection.
  var MODELOS = {
    oculos: [
      { id: 'camelo', name: 'Óculos de Camelô', tier: 1 },
      { id: 'espelhado', name: 'Óculos Espelhado', tier: 2 },
      { id: 'polarizado', name: 'Óculos Polarizado', tier: 3 },
      { id: 'redondinho', name: 'Redondinho de Santa', cost: 2000, fx: { xp: 0.05 } },
      { id: 'gatinha', name: 'Gatinha de Ipanema', cost: 3000, fx: { grana: 0.03 } },
      { id: 'quadradao', name: 'Quadradão da Bossa', cost: 5000, fx: { crit: 0.02 } },
      { id: 'aviador', name: 'Aviador do Síndico', cost: 8000, fx: { grana: 0.05 } },
      { id: 'coracao', name: 'Coração de Carnaval', cost: 12000, fx: { xp: 0.12 } },
      { id: 'persiana', name: 'Persiana do Bloco', cost: 20000, fx: { grana: 0.08 } },
      { id: 'lupa', name: 'Lupa do Pagodeiro', cost: 45000, fx: { crit: 0.05 } },
      { id: 'julieta', name: 'Julieta do Baile', cost: 90000, fx: { grana: 0.1, crit: 0.05 } }
    ],
    tenis: [
      { id: 'scarpin', name: 'Scarpin do Banco', tier: 0 },
      { id: 'sapatilha', name: 'Sapatilha', tier: 1 },
      { id: 'caminhada', name: 'Tênis de Caminhada', tier: 2 },
      { id: 'corrida', name: 'Tênis de Corrida', tier: 3 },
      { id: 'foguete', name: 'Tênis Foguete', tier: 4 },
      { id: 'lona', name: 'Lona de Show', cost: 3000, fx: { dodge: 0.01 } },
      { id: 'branquinho', name: 'Branquinho da Força', cost: 8000, fx: { premio: 0.04 } },
      { id: 'concha', name: 'Bico de Concha', cost: 15000, fx: { spd: 0.01 } },
      { id: 'pantufa', name: 'Pantufa de Grife', cost: 25000, fx: { dodge: 0.02 } },
      { id: 'bolha', name: 'Bolha de Ar', cost: 40000, fx: { spd: 0.015 } },
      { id: 'colmeia', name: 'Colmeia Profética', cost: 60000, fx: { premio: 0.1 } },
      { id: 'molas', name: 'Pisante de Mola', cost: 90000, fx: { spd: 0.02, dodge: 0.02 } },
      { id: 'voadao', name: 'Voadão 1', cost: 150000, fx: { spd: 0.03, dodge: 0.03, premio: 0.05 } }
    ]
  };
  function modelo(kind, id) { return (MODELOS[kind] || []).filter(function (m) { return m.id === id; })[0] || null; }
  function tierOf(s, kind) { return kind === 'oculos' ? s.oculos : s.run.shoes; }
  function hasModelo(s, kind, id) {
    var m = modelo(kind, id); if (!m) return false;
    return m.cost ? !!(s.modelos && s.modelos[kind + ':' + id]) : tierOf(s, kind) >= m.tier;
  }
  // What the hero shows: the chosen model, or else the one of the current Loja tier ('' = no glasses).
  function lookOf(s, kind) {
    var pick = s.look && s.look[kind];
    if (pick && hasModelo(s, kind, pick)) return pick;
    var own = MODELOS[kind].filter(function (m) { return m.tier === tierOf(s, kind); })[0];
    return own ? own.id : '';
  }
  // Bonus of what is being worn (glasses + shoes) for one effect.
  function lookFx(s, key) {
    return ['oculos', 'tenis'].reduce(function (sum, kind) { var m = modelo(kind, lookOf(s, kind)); return sum + ((m && m.fx && m.fx[key]) || 0); }, cameloFx(s, key)); // + Camelô upgrades in SP
  }
  function buyModelo(s, kind, id) {
    var m = modelo(kind, id); if (!m || !m.cost || hasModelo(s, kind, id) || s.grana < m.cost) return false;
    if (kind === 'tenis' && !ouvidorOpen(s)) return false;
    s.grana -= m.cost; s.modelos[kind + ':' + id] = 1; s.look[kind] = id; return true;
  }
  // Wear an owned model; tapping the chosen one again goes back to following the Loja tier.
  function useModelo(s, kind, id) {
    if (!hasModelo(s, kind, id)) return false;
    s.look[kind] = s.look[kind] === id ? '' : id; return true;
  }
  // Protetor Solar Fator Mil (owner, 2 Dec: "item pra todas as fases"): 1h of rolê in any area.
  // Copacabana: the Sol de Rachar never burns pique and hits for half. Centro: +10% dodge on the obstacles.
  var PROTETOR = { cost: 250, secs: 3600, dodge: 0.1, solCut: 0.5 };
  var MATE_COST = 15;
  // Biscoito Bobo (parody snack): sold in the shop for pique; the pombo steals it and drops it when beaten.
  // The drop pays a small grana bonus, never pique (pombos are too common: pique drops made it endless).
  var BISCOITO = { cost: 60, pique: 60, dropChance: 0.1, dropGrana: 2 };
  // São Paulo has no Seu Tião: the Camelô do Terminal sells the same Mate Tigrão and Biscoito Bobo, much dearer
  // (owner, 9 Dec: "precisamos de uma vendinha ou um camelo que venda, mas em SP eles tem q custar mto mais").
  // Camelô do Terminal upgrades (owner, 11 Dec: "itens de melhoria no camelô e que ajudam nas fases"). docs/SPEC.md.
  // Each one is bought once, counts only in São Paulo, and adds to every SP phase (same keys as the glasses and sneaker models).
  var CAMELO_UP = [
    { id: 'capinha', ic: '📱', name: 'Capinha Brilhante', cost: 2000000, fx: { grana: 0.05 }, txt: 'Brilha tanto que o povo dá gorjeta: +5% de grana' },
    { id: 'bone', ic: '🧢', name: 'Boné de Aba Reta', cost: 2600000, fx: { crit: 0.01 }, txt: 'Aba no olho, mira certeira: +1% de golpe crítico' },
    { id: 'garrafa', ic: '🥤', name: 'Garrafinha Térmica', cost: 3400000, fx: { spd: 0.01 }, txt: 'Água gelada o dia todo: +1% de velocidade' },
    { id: 'carregador', ic: '🔋', name: 'Carregador "Dura Mais"', cost: 4400000, fx: { xp: 0.05 }, txt: 'Celular sempre ligado no mapa: +5% de experiência' },
    { id: 'guardachuva', ic: '☂️', name: 'Guarda-chuva de Garoa', cost: 5700000, fx: { dodge: 0.01 }, txt: 'Fechado vira escudo: +1% de esquiva' },
    { id: 'pochete', ic: '👝', name: 'Pochete Antifurto', cost: 7400000, fx: { grana: 0.06 }, txt: 'Zíper escondido, nada cai: +6% de grana' },
    { id: 'palmilha', ic: '👟', name: 'Palmilha de Gel', cost: 9700000, fx: { spd: 0.015 }, txt: 'Pisa na nuvem até no paralelepípedo: +1,5% de velocidade' },
    { id: 'oculos', ic: '🕶️', name: 'Óculos Espelhado', cost: 12500000, fx: { crit: 0.01 }, txt: 'O ladrão se vê no reflexo e trava: +1% de golpe crítico' },
    { id: 'marmita', ic: '🍱', name: 'Marmita de Isopor', cost: 16300000, fx: { xp: 0.05 }, txt: 'Almoço garantido, cabeça no lugar: +5% de experiência' },
    { id: 'leque', ic: '🪭', name: 'Leque de Plástico', cost: 21200000, fx: { dodge: 0.01 }, txt: 'Abanou, desviou: +1% de esquiva' },
    { id: 'cinto', ic: '🪙', name: 'Cinto Porta-Moedas', cost: 27600000, fx: { grana: 0.08 }, txt: 'Troco sempre à mão: +8% de grana' },
    { id: 'fone', ic: '🎧', name: 'Fone Sem Fio Genérico', cost: 35800000, fx: { xp: 0.05 }, txt: 'Audiolivro de pechincha no ouvido: +5% de experiência' },
    { id: 'tiara', ic: '👑', name: 'Tiara de LED', cost: 46600000, fx: { crit: 0.015 }, txt: 'Pisca na cara do ladrão: +1,5% de golpe crítico' },
    { id: 'tenismola', ic: '🦘', name: 'Tênis de Mola', cost: 60600000, fx: { spd: 0.015 }, txt: 'Cada passo é um pulinho: +1,5% de velocidade' },
    { id: 'apito', ic: '📯', name: 'Apito de Fiscal', cost: 78700000, fx: { dodge: 0.015 }, txt: 'Apitou, abriram caminho: +1,5% de esquiva' },
    { id: 'relogio', ic: '⌚', name: 'Relógio Dourado do Terminal', cost: 102000000, fx: { grana: 0.1 }, txt: 'Parece de ouro, e o povo acredita: +10% de grana' },
    { id: 'radinho', ic: '📻', name: 'Radinho de Pilha', cost: 133000000, fx: { xp: 0.1 }, txt: 'Notícia do trânsito antes de todo mundo: +10% de experiência' },
    { id: 'patinete', ic: '🛴', name: 'Patinete Dobrável', cost: 173000000, fx: { spd: 0.02 }, txt: 'Desce a ladeira voando: +2% de velocidade' },
    { id: 'maleta', ic: '💼', name: 'Maleta de Sacoleira', cost: 225000000, fx: { grana: 0.1, dodge: 0.01 }, txt: 'Cabe tudo e ainda serve de escudo: +10% de grana e +1% de esquiva' },
    // owner, 11 Dec: item 20 is the shop itself (a stall would clash with the Box na 25 business): buying it opens the Loja da Rosângela
    { id: 'loja', ic: '🏬', name: 'Loja da Rosângela', cost: 450000000, fx: {}, opens: 'lojarosa', txt: 'Com as outras 19 melhorias ela vira lojista: abre a Loja da Rosângela, um negócio novo na praça de São Paulo' }
  ];
  // the first publish (11 Dec, clo1) saved the upgrades under s.CAMELO_UP by mistake: move them to s.camelo
  function cameloFix(s) { if (s && s.CAMELO_UP) { s.camelo = s.camelo || {}; for (var k in s.CAMELO_UP) s.camelo[k] = 1; delete s.CAMELO_UP; } }
  function hasCamelo(s, id) { return !!(s.camelo && s.camelo[id]); }
  function cameloFx(s, key) {
    if (spCity(s) !== 'sp' || !s.camelo) return 0;
    return CAMELO_UP.reduce(function (sum, c) { return sum + (s.camelo[c.id] ? c.fx[key] || 0 : 0); }, 0);
  }
  function cameloAll(s) { return CAMELO_UP.every(function (c) { return hasCamelo(s, c.id); }); }
  // a business still closed: phase not reached; the Rosângela shop never opens here, only through Camelô item 20 (buyCamelo)
  function bizLocked(s, d) { return !!(d.lx && !s.lx) || openPhases(s) < d.fase || !!d.camelo || !!(d.moves && !bizGet(s, d.moves)); }
  function buyCamelo(s, id) {
    var c = CAMELO_UP.filter(function (x) { return x.id === id; })[0];
    if (!c || spCity(s) !== 'sp' || hasCamelo(s, id) || !(s.grana >= c.cost)) return false;
    if (c.opens && (!CAMELO_UP.every(function (x) { return x === c || hasCamelo(s, x.id); }) || bizGet(s, c.opens) || lxSold(s))) return false; // the shop comes last (and not after São Paulo was sold)
    s.grana -= c.cost; s.camelo = s.camelo || {}; s.camelo[id] = 1;
    if (c.opens) { if (!s.biz) s.biz = {}; s.biz[c.opens] = { lvl: 1, stock: 0, acc: 0, mgr: 0, t: 0, ev: 0 }; }
    return true;
  }
  var SP_SNACK = 100; // owner, 9 Dec: "suba pra 1000x", then "diminua para 100x"
  function snackMult(s) { return spCity(s) === 'sp' ? SP_SNACK : 1; }
  function mateCost(s, n) { return MATE_COST * (n || 1) * snackMult(s); }
  function biscoitoCost(s) { return BISCOITO.cost * snackMult(s); }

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
    'rei-ouvidor': { name: 'Rei do Ouvidor', spd: 1.08, xp: 220, grana: 260, boss: true },
    // One boss for each new area (owner, 2 Dec: "um chefe próprio para cada área nova"). Each comes after 25 bags, like the Rei.
    // tired = his speed on the Lapa steps (he runs out of breath); trainBonus = extra seconds before the 18h train leaves
    // (he delays it); cut = chance per second that he shouts "Corta!" and the audience drops by 8.
    'rei-flanelao': { name: 'Rei do Flanelão', spd: 1.08, xp: 220, grana: 260, boss: true, tired: 0.8 },
    'superdemora': { name: 'SuperDemora', spd: 1.08, xp: 220, grana: 260, boss: true, trainBonus: 15 },
    'plateia': { name: 'Plateia', spd: 1, xp: 30, grana: 22 },
    'caloteiro': { name: 'Caloteiro', spd: 1, xp: 30, grana: 22 },
    'rei-do-fiado': { name: 'Rei do Fiado', spd: 1.08, xp: 220, grana: 260, boss: true },
    'diretor': { name: 'Diretor Corta-Já', spd: 1.08, xp: 220, grana: 260, boss: true, cut: 0.025 },
    'vendedor': { name: 'Vendedor', spd: 1, xp: 30, grana: 22 },
    // Geral do Maracanã (owner, 3 Dec). Butico: a cocky, huge Bacalhau FC fan who is a perfect gentleman;
    // gentil = chance per second he stops to be polite and Seu Geraldo gains ground.
    'cambista': { name: 'Cambista', spd: 1, xp: 30, grana: 22 },
    'corneteiro': { name: 'Corneteiro', spd: 1, xp: 30, grana: 22 },
    'perna-de-pau': { name: 'Perna de Pau', spd: 1, xp: 30, grana: 22 },
    'butico': { name: 'Butico', spd: 1.08, xp: 220, grana: 260, boss: true, gentil: 0.035 },
    'fantasma': { name: 'Fantasma do Municipal', spd: 1.08, xp: 220, grana: 260, boss: true },
    'rei-momo-falso': { name: 'Falso Rei Momo', spd: 1.08, xp: 220, grana: 260, boss: true },
    'pirata': { name: 'Pirata da Baía', spd: 1.08, xp: 220, grana: 260, boss: true },
    'guardiao-acervo': { name: 'Guardião do Acervo', spd: 1.08, xp: 220, grana: 260, boss: true },
    'rei-dos-micos': { name: 'Rei dos Micos', spd: 1.08, xp: 220, grana: 260, boss: true },
    'sanfoneiro-mascarado': { name: 'Sanfoneiro Mascarado', spd: 1.08, xp: 220, grana: 260, boss: true },
    'rei-do-rio': { name: 'Rei do Rio', spd: 1.1, xp: 260, grana: 320, boss: true },
    'rei-paraguaizinho': { name: 'Rei do Paraguaizinho', spd: 1.1, xp: 280, grana: 340, boss: true },
    'mestre-karaoke': { name: 'Mestre do Karaokê', spd: 1.1, xp: 290, grana: 355, boss: true },
    'barao-mortadela': { name: 'Barão da Mortadela', spd: 1.09, xp: 300, grana: 370, boss: true },
    'estatua-viva': { name: 'Estátua Viva', fem: true, spd: 1.11, xp: 310, grana: 385, boss: true },
    'coach-5h': { name: 'Coach das Cinco', spd: 1.12, xp: 320, grana: 400, boss: true },
    'motoboy-fantasma': { name: 'Motoboy Fantasma', spd: 1.12, xp: 330, grana: 415, boss: true },
    'hostess-lista': { name: 'Hostess da Lista', fem: true, spd: 1.11, xp: 340, grana: 430, boss: true },
    'patinador-turbo': { name: 'Patinador Turbo', spd: 1.12, xp: 350, grana: 440, boss: true },
    'dj-calcada': { name: 'DJ da Calçada', spd: 1.12, xp: 360, grana: 450, boss: true },
    'rei-da-marquise': { name: 'Rei da Marquise', spd: 1.12, xp: 370, grana: 460, boss: true },
    'rei-do-pedal': { name: 'Rei do Pedal', spd: 1.12, xp: 380, grana: 470, boss: true },
    'grafiteiro-sem-moldura': { name: 'Grafiteiro Sem Moldura', spd: 1.12, xp: 390, grana: 480, boss: true },
    'rei-do-atacado': { name: 'Rei do Atacado', spd: 1.12, xp: 400, grana: 490, boss: true },
    'caio-kart': { name: 'Caio', spd: 1, xp: 120, grana: 160, rival: true }, // 50: no thief, Caio is the rival in the kart race
    'caio-madrugada': { name: 'Caio na Madrugada', spd: 1.1, xp: 410, grana: 500, boss: true, rival: true },
    'rei-do-caixote': { name: 'Rei do Caixote', spd: 1.12, xp: 420, grana: 510, boss: true },
    'pasteleiro-fantasma': { name: 'Pasteleiro Fantasma', spd: 1.12, xp: 430, grana: 520, boss: true },
    'colecionador-de-leque': { name: 'Colecionador de Leque', spd: 1.12, xp: 440, grana: 530, boss: true },
    'papai-noel-falsificado': { name: 'Papai Noel Falsificado', spd: 1.12, xp: 450, grana: 540, boss: true },
    'estilista-copiao': { name: 'Estilista Copião', spd: 1.12, xp: 460, grana: 550, boss: true },
    'corredor-de-fantasia': { name: 'Corredor de Fantasia', spd: 1.12, xp: 470, grana: 560, boss: true },
    'traca-de-oculos': { name: 'Traça de Óculos', fem: true, spd: 1.12, xp: 480, grana: 570, boss: true },
    'estatua-que-anda': { name: 'Estátua Que Anda', fem: true, spd: 1.12, xp: 490, grana: 580, boss: true },
    'bilheteiro-sumido': { name: 'Bilheteiro Sumido', spd: 1.12, xp: 500, grana: 590, boss: true },
    'caio-patins': { name: 'Caio', spd: 1, xp: 135, grana: 190, rival: true }, // 60: no thief, Caio races her on skates
    'caio-patins-turbo': { name: 'Caio de Patins Turbo', spd: 1.12, xp: 510, grana: 600, boss: true, rival: true },
    'lanchinha-pirata': { name: 'Lanchinha Pirata', fem: true, spd: 1.12, xp: 520, grana: 610, boss: true },
    'caio-regata': { name: 'Caio', spd: 1, xp: 140, grana: 200, rival: true }, // 62: no thief, Caio races her under sail
    'caio-capitao': { name: 'Caio Capitão', spd: 1.12, xp: 530, grana: 620, boss: true, rival: true },
    'formiga-gigante': { name: 'Formiga Gigante', fem: true, spd: 1.12, xp: 540, grana: 630, boss: true },
    'guia-perdido': { name: 'Guia Perdido', spd: 1.12, xp: 550, grana: 640, boss: true },
    'rei-do-bibelo': { name: 'Rei do Bibelô', spd: 1.12, xp: 560, grana: 650, boss: true },
    'capivara-rei': { name: 'Capivara-Rei', fem: true, spd: 1.12, xp: 570, grana: 660, boss: true },
    'gerente-do-juro-alto': { name: 'Gerente do Juro Alto', spd: 1.12, xp: 580, grana: 670, boss: true },
    'influencer-do-provador': { name: 'Influencer do Provador', fem: true, spd: 1.12, xp: 590, grana: 680, boss: true },
    'seguranca-do-shopping': { name: 'Segurança do Shopping', fem: true, spd: 1.12, xp: 600, grana: 690, boss: true },
    'concorrente-da-frente': { name: 'Concorrente da Frente', spd: 1.12, xp: 610, grana: 700, boss: true },
    'dj-do-poste': { name: 'DJ do Poste', spd: 1.12, xp: 620, grana: 710, boss: true },
    'foliao-de-pernas-de-pau': { name: 'Folião de Pernas de Pau', spd: 1.12, xp: 630, grana: 720, boss: true },
    'fantasma-do-camarote': { name: 'Fantasma do Camarote', spd: 1.12, xp: 640, grana: 730, boss: true },
    'nonno-das-massas': { name: 'Nonno das Massas', spd: 1.12, xp: 650, grana: 740, boss: true },
    'estourador-de-champanhe': { name: 'Estourador de Champanhe', spd: 1.12, xp: 660, grana: 750, boss: true },
    'ascensorista-sumido': { name: 'Ascensorista Sumido', spd: 1.12, xp: 670, grana: 760, boss: true },
    'vizinho-do-som-alto': { name: 'Vizinho do Som Alto', spd: 1.12, xp: 680, grana: 770, boss: true },
    'pipoqueiro-barulhento': { name: 'Pipoqueiro Barulhento', spd: 1.12, xp: 690, grana: 780, boss: true },
    'rei-do-atacado-ii': { name: 'Rei do Atacado', spd: 1.12, xp: 700, grana: 790, boss: true },
    'caio-falsete': { name: 'Caio Falsete', spd: 1.12, xp: 710, grana: 800, boss: true },
    'mestre-sala-trapaceiro': { name: 'Mestre-Sala Trapaceiro', spd: 1.12, xp: 720, grana: 810, boss: true },
    'gandula-ladrao': { name: 'Gandula Ladrão', spd: 1.12, xp: 730, grana: 820, boss: true },
    'cosplayer-de-armadura': { name: 'Cosplayer de Armadura', spd: 1.12, xp: 740, grana: 830, boss: true },
    'cavaleiro-de-fantasia': { name: 'Cavaleiro de Fantasia', spd: 1.12, xp: 750, grana: 840, boss: true },
    'rei-das-orquideas': { name: 'Rei das Orquídeas', spd: 1.12, xp: 760, grana: 850, boss: true },
    'sebista-sorrateiro': { name: 'Sebista Sorrateiro', spd: 1.12, xp: 770, grana: 860, boss: true },
    'remador-mascarado': { name: 'Remador Mascarado', spd: 1.12, xp: 780, grana: 870, boss: true },
    'artista-invisivel': { name: 'Artista Invisível', spd: 1.12, xp: 790, grana: 880, boss: true },
    'bigode-campeao': { name: 'Bigode Campeão', spd: 1.12, xp: 800, grana: 890, boss: true, rival: true },
    'caio-dupla': { name: 'Caio', spd: 1, xp: 150, grana: 210, rival: true },
    'sol-poente': { name: 'Sol Poente', spd: 1.12, xp: 810, grana: 900, boss: true },
    'investidor-anjo-caido': { name: 'Investidor Anjo Caído', spd: 1.12, xp: 820, grana: 910, boss: true },
    'investidor-abutre': { name: 'Investidor Abutre', spd: 1.12, xp: 830, grana: 920, boss: true },
    'joquei-de-bigode': { name: 'Jóquei de Bigode', spd: 1.12, xp: 840, grana: 930, boss: true, rival: true },
    'caio-hipodromo': { name: 'Caio', spd: 1, xp: 150, grana: 210, rival: true },
    'colecionador-de-mudas': { name: 'Colecionador de Mudas', spd: 1.12, xp: 850, grana: 940, boss: true },
    'mala-fujona': { name: 'Mala Fujona', fem: true, spd: 1.12, xp: 870, grana: 960, boss: true },
    'chef-estrelado-falso': { name: 'Chef Estrelado Falso', spd: 1.12, xp: 890, grana: 980, boss: true },
    'dragao-de-papel': { name: 'Dragão de Papel', spd: 1.12, xp: 910, grana: 1000, boss: true },
    'papai-noel-do-shopping': { name: 'Papai Noel do Shopping', spd: 1.12, xp: 930, grana: 1020, boss: true },
    'nevoeiro-teimoso': { name: 'Nevoeiro Teimoso', spd: 1.12, xp: 950, grana: 1040, boss: true },
    'rei-de-sao-paulo': { name: 'Rei de São Paulo', spd: 1.12, xp: 1000, grana: 1100, boss: true },
    'estagiario-do-mes': { name: "Estagiário do Mês", spd: 1.12, xp: 1040, grana: 1140, boss: true },
    'pasteleiro-infiltrado': { name: "Pasteleiro Infiltrado", spd: 1.12, xp: 1080, grana: 1180, boss: true },
    'maestro-sem-orquestra': { name: "Maestro Sem Orquestra", spd: 1.12, xp: 1120, grana: 1220, boss: true },
    'revisor-de-mentira': { name: "Revisor de Mentira", spd: 1.12, xp: 1160, grana: 1260, boss: true },
    'conde-de-quase-nada': { name: "Conde de Quase Nada", spd: 1.12, xp: 1200, grana: 1300, boss: true },
    'faroleiro-apagado': { name: "Faroleiro Apagado", spd: 1.12, xp: 1240, grana: 1340, boss: true },
    'salva-vidas-de-piscina': { name: "Salva-Vidas de Piscina", spd: 1.12, xp: 1280, grana: 1380, boss: true },
    'capitao-de-agua-doce': { name: "Capitão de Água Doce", spd: 1.12, xp: 1320, grana: 1420, boss: true },
    'colecionador-de-azulejo': { name: "Colecionador de Azulejo", spd: 1.12, xp: 1360, grana: 1460, boss: true },
    'barao-do-trilho': { name: "Barão do Trilho", spd: 1.12, xp: 1400, grana: 1500, boss: true },
    'banhista-de-escritorio': { name: "Banhista de Escritório", spd: 1.12, xp: 1440, grana: 1540, boss: true },
    'guardiao-da-sombra': { name: "Guardião da Sombra", spd: 1.12, xp: 1480, grana: 1580, boss: true },
    'surfista-de-secador': { name: "Surfista de Secador", spd: 1.12, xp: 1520, grana: 1620, boss: true },
    'vendedor-de-vento': { name: "Vendedor de Vento", spd: 1.12, xp: 1560, grana: 1660, boss: true },
    'mergulhador-de-aquario': { name: "Mergulhador de Aquário", spd: 1.12, xp: 1600, grana: 1700, boss: true },
    'pescador-de-conversa': { name: "Pescador de Conversa", spd: 1.12, xp: 1640, grana: 1740, boss: true },
    'guia-sem-bussola': { name: "Guia Sem Bússola", spd: 1.12, xp: 1680, grana: 1780, boss: true },
    'treinador-de-sardinha': { name: "Treinador de Sardinha", spd: 1.12, xp: 1720, grana: 1820, boss: true },
    'sereio-de-aluguel': { name: "Sereio de Aluguel", spd: 1.12, xp: 1760, grana: 1860, boss: true },
    'almirante-banheira': { name: "Almirante Banheira", spd: 1.12, xp: 1800, grana: 1900, boss: true },
    'leitor-de-orelha': { name: "Leitor de Orelha", spd: 1.12, xp: 1840, grana: 1940, boss: true },
    'bibliotecario-barulhento': { name: "Bibliotecário Barulhento", spd: 1.12, xp: 1880, grana: 1980, boss: true },
    'marques-do-rodape': { name: "Marquês do Rodapé", spd: 1.12, xp: 1920, grana: 2020, boss: true },
    'cacador-de-traca': { name: "Caçador de Traça", spd: 1.12, xp: 1960, grana: 2060, boss: true },
    'poeta-de-rima-pobre': { name: "Poeta de Rima Pobre", spd: 1.12, xp: 2000, grana: 2100, boss: true },
    'carteiro-atrasado': { name: "Carteiro Atrasado", spd: 1.12, xp: 2040, grana: 2140, boss: true },
    'contador-de-vantagem': { name: "Contador de Vantagem", spd: 1.12, xp: 2080, grana: 2180, boss: true },
    'cavaleiro-de-papelao': { name: "Cavaleiro de Papelão", spd: 1.12, xp: 2120, grana: 2220, boss: true },
    'tradutora-de-mimica': { name: "Tradutora de Mímica", fem: true, spd: 1.12, xp: 2160, grana: 2260, boss: true },
    'dona-errata': { name: "Dona Errata", fem: true, spd: 1.12, xp: 2200, grana: 2300, boss: true },
    'restaurador-de-canetinha': { name: "Restaurador de Canetinha", spd: 1.12, xp: 2240, grana: 2340, boss: true },
    'fiscal-de-catraca-aberta': { name: "Fiscal de Catraca Aberta", spd: 1.12, xp: 2280, grana: 2380, boss: true },
    'lavadeira-de-dinheiro-miudo': { name: "Lavadeira de Dinheiro Miúdo", fem: true, spd: 1.12, xp: 2320, grana: 2420, boss: true },
    'fotografo-de-dedo-na-lente': { name: "Fotógrafo de Dedo na Lente", spd: 1.12, xp: 2360, grana: 2460, boss: true },
    'pintor-de-meia-parede': { name: "Pintor de Meia Parede", spd: 1.12, xp: 2400, grana: 2500, boss: true },
    'oleiro-de-mao-mole': { name: "Oleiro de Mão Mole", spd: 1.12, xp: 2440, grana: 2540, boss: true },
    'dona-do-moinho-parado': { name: "Dona do Moinho Parado", fem: true, spd: 1.12, xp: 2480, grana: 2580, boss: true },
    'guia-de-olho-fechado': { name: "Guia de Olho Fechado", spd: 1.12, xp: 2520, grana: 2620, boss: true },
    'confeiteiro-de-acucar-fino': { name: "Confeiteiro de Açúcar Fino", spd: 1.12, xp: 2560, grana: 2660, boss: true },
    'madame-alvejante': { name: "Madame Alvejante", fem: true, spd: 1.12, xp: 2600, grana: 2700, boss: true },
    'carregador-de-desculpas': { name: "Carregador de Desculpas", spd: 1.12, xp: 2640, grana: 2740, boss: true },
    'tratador-de-peixe-palhaco': { name: "Tratador de Peixe-Palhaço", spd: 1.12, xp: 2680, grana: 2780, boss: true },
    'engenheiro-de-maquete': { name: "Engenheiro de Maquete", spd: 1.12, xp: 2720, grana: 2820, boss: true },
    'leiloeiro-afobado': { name: "Leiloeiro Afobado", spd: 1.12, xp: 2760, grana: 2860, boss: true },
    'marujo-de-pedalinho': { name: "Marujo de Pedalinho", spd: 1.12, xp: 2800, grana: 2900, boss: true },
    'observador-de-pombo': { name: "Observador de Pombo", spd: 1.12, xp: 2840, grana: 2940, boss: true },
    'maquinista-de-brinquedo': { name: "Maquinista de Brinquedo", spd: 1.12, xp: 2880, grana: 2980, boss: true },
    'atendente-de-outro-guiche': { name: "Atendente de Outro Guichê", spd: 1.12, xp: 2920, grana: 3020, boss: true },
    'piloto-de-simulador': { name: "Piloto de Simulador", spd: 1.12, xp: 2960, grana: 3060, boss: true },
    'comandante-sem-bagagem': { name: "Comandante Sem Bagagem", spd: 1.12, xp: 3000, grana: 3100, boss: true },
    // @@CHASERS
    'furador-de-fila': { name: 'Furador de Fila Supremo', spd: 1.1, xp: 300, grana: 360, boss: true }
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
      obstacles: ['mesa na calçada', 'roda de samba', 'garçom com bandeja', 'cadeira de plástico', 'turma saindo do trabalho', 'fila do pastel', 'cavaquinho no meio da rua'] },
    // Phases 10, 12 and 14. novela = 60 s cycle: 40 s on air (empty street), 20 s commercial break (everyone pours out).
    // sides = 3-sided crowd forks; confetti = chance per second a confetti cloud hides him; apito = the whistle points at him.
    // bikes = chance per second of a bike-share station: whoever grabs the bike gains distance.
    { id: 4, name: 'Último Capítulo', unlock: 35, thief: 1.12, reward: 10, obstacle: 0.25, forks: [200], novela: { cycle: 60, show: 40, calm: 0.04, rush: 0.6 },
      obstacles: ['fila do banheiro no intervalo', 'gente saindo do bar pra ver a TV', 'vendedor de pipoca', 'cadeira virada pra TV', 'turma discutindo o final', 'fila do pastel no intervalo', 'garçom olhando a novela'] },
    { id: 5, name: 'Bloco no Ouvidor', unlock: 42, thief: 1.13, reward: 14, obstacle: 0.28, forks: [110, 230, 340], sides: 3, confetti: 0.05, apito: 0.05,
      obstacles: ['folião de pirata', 'cordão do bloco', 'fantasia de sereia', 'serpentina no pé', 'bateria passando', 'estandarte do bloco', 'ambulante de água'] },
    { id: 6, name: 'Dia da Greve', unlock: 50, thief: 1.14, reward: 19, obstacle: 0.24, forks: [180], bikes: 0.035,
      obstacles: ['fila do ponto sem ônibus', 'gente andando no meio da rua', 'patinete abandonado', 'fila do táxi', 'grupo de caminhada improvisado', 'carrinho de supermercado', 'van lotada parada'] },
    // Phases 15 to 17 (owner, 2 Dec: "continue criando as áreas novas"), same chase engine in a new place.
    // stairs = a stretch of steps where both slow down and the one with more breath wins; train = the 18h train leaves
    // after `limit` seconds, a late bag pays `late` of the prize; live = the audiometer (dodge/fork raise it, trips lower
    // it) multiplies the pay and at the top counts as a "recorde de audiência".
    { id: 7, place: 'Lapa', boss: 'rei-flanelao', name: 'Escadaria Colorida', unlock: 10, thief: 1.07, reward: 4, obstacle: 0.25, forks: [110, 300],
      stairs: { from: 150, len: 100, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 },
      obstacles: ['artista de rua', 'azulejo solto', 'turista com selfie stick', 'vendedor de caipirinha sem álcool', 'cachorro na escada', 'banda de choro', 'fila do bondinho', 'flanelinha oferecendo vaga'] },
    { id: 8, place: 'Central do Brasil', boss: 'superdemora', name: 'Trem das 18h', unlock: 16, thief: 1.10, reward: 2.3, obstacle: 0.27, forks: [], train: { limit: 25, late: 0.5, run: 150, ret: 3, squeeze: { base: 0.14, perLevel: 0.004, max: 0.5 } },
      obstacles: ['catraca emperrada', 'fila da bilheteria', 'mala com rodinha', 'ambulante de fone de ouvido', 'tropa do pastel', 'maré de gente saindo do trem', 'aviso de plataforma trocada', 'escada rolante parada'] },
    { id: 9, place: 'Estúdio da Rede Bolha', boss: 'diretor', name: 'Ao Vivo', unlock: 90, thief: 1.14, reward: 13, obstacle: 0.26, forks: [130, 260], live: { dodge: 3, trip: 8, fork: 12, decay: 1, caught: 30, reset: 60 },
      obstacles: ['câmera passando', 'fio de microfone no chão', 'figurante distraído', 'carrinho de figurino', 'assistente de palco', 'cenário caindo', 'refletor quente', 'fã pedindo autógrafo'] },
    // Karaokê da Lapa (owner, 2 Dec; v2: "mudar a dinâmica"): no chase. One run = one song of `song` seconds; the crowd's mood
    // (run.mood) moves with random events (a song request, someone who wants her turn, the drink queue, the crowd's opinion).
    // Above `boo` at the end the song pays min + span * mood / 100 of the prize; at or below it the crowd boos her off.
    { id: 10, place: 'Lapa', foe: 'plateia', name: 'Karaokê', unlock: 30, reward: 3, thief: 1, obstacle: 0, forks: [], obstacles: [],
      karaoke: { song: 40, rate: 0.22, boo: 15, min: 0.4, span: 1.5, comboFrom: 5, comboBonus: 0.1, ret: 3, stunSec: 8, chopp: 0.25 } },
    // Boteco do Jabuti (owner, 2 Dec: "ser o garçom lá"): same chase, Zeca the waiter runs after a customer who skipped the bill.
    // bandeja = chopps on the tray: each trip spills one, a paid bill pays min + (1 - min) * tray / max of the prize.
    { id: 11, place: 'Leblon', boss: 'rei-do-fiado', foe: 'caloteiro', garcom: true, name: 'Boteco do Jabuti', unlock: 38, thief: 1.12, reward: 8, obstacle: 0.27, forks: [110, 260], bandeja: { max: 6, min: 0.5 },
      obstacles: ['mesa com bandeja de bolinho', 'cadeira de plástico', 'cliente pedindo a saideira', 'garçom com chopp', 'fila do caixa', 'cachorro de freguês', 'turma do futebol', 'carrinho de amendoim'] },
    // Chuva de granizo (owner, 3 Dec): path phase 7. granizo = every `cycle` s a `hail` s downpour; each of those seconds
    // `pelt` chance a stone hits her or the thief (`stone` metres). guarda = share of stones that hit her with the umbrella.
    { id: 12, place: 'Cinelândia', name: 'Chuva de Granizo', unlock: 16, thief: 1.08, reward: 3, obstacle: 0.27, forks: [130, 280], trip: 1.5, granizo: { cycle: 40, hail: 15, pelt: 0.2, stone: 3, guarda: 0.25 },
      obstacles: ['poça cheia de gelo', 'camelô recolhendo a lona', 'galho caído', 'gente correndo pra marquise', 'toldo rasgado', 'bueiro entupido de gelo', 'carro com o alarme disparado'] },
    // Mercado do Saara (owner, 3 Dec): no thief. shop = a shopping list: `items` bought one store at a time along `run`
    // metres; at each door she haggles (a chance per second). All bought within `limit` s pays full, later pays `late`.
    { id: 13, place: 'Saara', foe: 'vendedor', name: 'Aniversário da Dona Marlene', unlock: 11, thief: 1, reward: 4.15, obstacle: 0.26, forks: [],
      shop: { run: 200, limit: 55, late: 0.5, ret: 3, items: ['balões', 'velas', 'chapéus de festa', 'toalha de mesa'], haggle: { base: 0.16, perLevel: 0.003, max: 0.55 } },
      obstacles: ['carregador com fardo', 'balão gigante na calçada', 'fila da loja de festa', 'manequim no meio do caminho', 'vendedor de capa de celular', 'caixa de papelão', 'locutor de promoção'] },
    { id: 14, place: 'Saara', foe: 'vendedor', name: 'Fantasia de Carnaval', unlock: 16, thief: 1, reward: 6.25, obstacle: 0.28, forks: [],
      shop: { run: 220, limit: 55, late: 0.5, ret: 3, items: ['tiara de sereia', 'saia de tule', 'glitter', 'máscara de baile'], haggle: { base: 0.15, perLevel: 0.003, max: 0.55 } },
      obstacles: ['rolo de tule no chão', 'nuvem de glitter', 'folião provando peruca', 'fila do provador', 'arara de fantasias', 'pluma voando', 'carrinho de entrega'] },
    { id: 15, place: 'Saara', foe: 'vendedor', name: 'Presentes de Natal', unlock: 36, thief: 1, reward: 7.37, obstacle: 0.31, forks: [],
      shop: { run: 240, limit: 58, late: 0.5, ret: 3, items: ['chinelo do Seu Tião', 'dominó da Cidinha', 'caneca do amigo secreto', 'pisca-pisca'], haggle: { base: 0.14, perLevel: 0.003, max: 0.55 } },
      obstacles: ['fila do embrulho', 'Papai Noel de porta de loja', 'sacolas gigantes', 'árvore de Natal na calçada', 'promoção relâmpago', 'caixa de som com jingle', 'multidão do 13º'] },
    // Garimpo (owner, 3 Dec): the same engine as the shopping lists, but she hunts the five pieces of an invented
    // collectible set ("A Madame e o Malandro") in antique shops; a run = one complete set.
    { id: 16, place: 'Saara', foe: 'vendedor', name: 'Coleção A Madame e o Malandro', unlock: 28, thief: 1, reward: 6.6, obstacle: 0.28, forks: [],
      shop: { hunt: true, run: 250, limit: 66, late: 0.5, ret: 3, items: ['a Madame', 'o Malandro', 'o jantar de macarrão', 'o amigo buldogue', 'os três filhotes'], stores: ['Antiquário do Nacib', 'Brechó da Zuleica', 'Relíquias do Quim', 'Sebo & Louças', 'Baú da Vovó'], haggle: { base: 0.15, perLevel: 0.003, max: 0.55 } },
      obstacles: ['pilha de discos velhos', 'colecionador de cotovelo aberto', 'cristaleira na calçada', 'caixa de louça no chão', 'abajur sem cúpula', 'fila do brechó', 'vendedor oferecendo relíquia "legítima"'] },
    // Geral do Maracanã: the hero is Seu Geraldo, Urubu FC fan (invented clubs only). geral = what the common foe
    // took; when Butico shows up it is always the club flag.
    { id: 17, place: 'Maracanã', boss: 'butico', foe: 'cambista', name: 'A Rampa', unlock: 12, thief: 1.08, reward: 5.3, obstacle: 0.28, forks: [120, 270],
      geral: { item: 'o ingresso', roubo: 'LEVARAM MEU INGRESSO!', de: 'Bilheteria', ate: 'Fim da rampa' },
      obstacles: ['fila da bilheteria', 'vendedor de bandeira', 'torcedor do Bacalhau FC provocando', 'isopor no meio da rampa', 'roda de batuque', 'poça de mate', 'outro cambista', 'radinho no último volume'] },
    { id: 18, place: 'Maracanã', boss: 'butico', foe: 'corneteiro', name: 'Sol, Chuva e Radinho', unlock: 24, thief: 1.1, reward: 6.37, obstacle: 0.27, forks: [150, 300],
      geral: { item: 'o radinho', roubo: 'CADÊ MEU RADINHO?!', de: 'Grade', ate: 'Fim da Geral' }, granizo: { cycle: 40, hail: 12, pelt: 0.2, stone: 3, guarda: 0.25 },
      obstacles: ['geraldino de guarda-chuva aberto', 'poça no cimento', 'corneta no pé do ouvido', 'fantasiado de morcego', 'mágico mascarado fazendo truque', 'Vovó da Bandeira e o biscoito dela', 'o homem do "Pra frente!"'] },
    { id: 19, place: 'Maracanã', boss: 'butico', foe: 'perna-de-pau', name: 'Bola na Geral', unlock: 80, thief: 1.08, reward: 2.61, obstacle: 0.3, forks: [100, 220, 330], confetti: 0.04,
      geral: { item: 'a bola', roubo: 'A BOLA CAIU E SUMIU!', de: 'Escanteio', ate: 'Outro lado da Geral' },
      obstacles: ['pelada improvisada', 'chuva de papel picado', 'bandeirão desenrolando', 'geraldino comemorando de braços abertos', 'zagueiro de fim de semana', 'copo de mate voando', 'abraço coletivo do gol'] },
    // Maromba na Orla (owner, 3 Dec): the shopping-list engine as a beach gym circuit. items = the apparatus, haggle = finishing the set.
    { id: 20, place: 'Leme', foe: 'vendedor', name: 'Maromba na Orla', unlock: 30, thief: 1, reward: 7.49, obstacle: 0.27, forks: [],
      shop: { gym: true, run: 220, limit: 58, late: 0.5, ret: 3, items: ['barra fixa', 'paralelas', 'prancha de abdominal', 'supino de cimento', 'remo no cabo', 'agachamento'], haggle: { base: 0.15, perLevel: 0.003, max: 0.55 } },
      obstacles: ['fila do aparelho', 'marombeiro contando série alto', 'garrafão de água no caminho', 'frescobol sem direção', 'areia quente', 'selfie no espelho de ninguém', 'cachorro cavando buraco'] },
    // Three phases that each play differently (owner, 5 Dec). opera = loud/quiet cycle, nobody runs in the quiet part and a
    // noise ("shhh") costs metres; samba = a beat streak makes her faster and the bag pays more; ondas = a wave every cycle.
    // leve = barely levels her, so later goals keep their length. de/ate = ends of the progress bar.
    { id: 21, place: 'Cinelândia', boss: 'fantasma', leve: true, name: 'Noite de Ópera', unlock: 58, thief: 1.12, reward: 7.1, obstacle: 0.26, forks: [140, 290], opera: { cycle: 20, loud: 13, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Escadaria', ate: 'Porta dos fundos',
      obstacles: ['cadeira rangendo', 'senhora de binóculo', 'tenor aquecendo a voz', 'tapete vermelho enrolado', 'fila do guarda-volumes', 'harpa no meio do corredor', 'buquê gigante', 'celular tocando na plateia'] },
    { id: 22, place: 'Sambódromo', boss: 'rei-momo-falso', leve: true, name: 'Dia de Desfile', unlock: 65, thief: 1.13, reward: 2.93, obstacle: 0.28, forks: [130, 270], samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Concentração', ate: 'Apoteose',
      obstacles: ['ala das baianas girando', 'carro alegórico atravessado', 'passista sambando', 'surdo no meio da pista', 'pluma gigante caída', 'fiscal de evolução', 'chuva de confete', 'fantasia de três metros'] },
    { id: 23, place: 'Praça XV', boss: 'pirata', leve: true, name: 'Barca para Niterói', unlock: 75, thief: 1.12, reward: 4.05, obstacle: 0.27, forks: [150, 300], ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 5, him: 0.5 }, de: 'Popa', ate: 'Proa',
      obstacles: ['banco molhado', 'bicicleta amarrada', 'passageiro enjoado', 'balde do marinheiro', 'corda enrolada', 'gaivota abusada', 'fila do café', 'isopor de biscoito'] },
    // Rio goes up to phase 35 (owner, 6 Dec). Each reuses a mechanic with its own skin (st.skin = pop texts, TV lines _s<id>).
    { id: 24, place: 'Biblioteca Nacional', boss: 'guardiao-acervo', leve: true, name: 'Chuva de Livros', unlock: 100, thief: 1.14, reward: 8, obstacle: 0.26, forks: [130, 280],
      granizo: { cycle: 14, hail: 5, pelt: 0.45, stone: 4, guarda: 0.3 }, stairs: { from: 150, len: 110, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Portaria', ate: 'Salão de Obras Raras',
      skin: { granizo: 'CHUVA DE LIVROS!', pedHer: 'AI, UM LIVRO!', pedHim: 'LIVRO NELE!' },
      obstacles: ['carrinho de livros', 'escada de biblioteca rolando', 'pilha de enciclopédias', 'estudante dormindo no caminho', 'fila da carteirinha', 'fichário aberto', 'globo giratório', 'bibliotecária pedindo silêncio'] },
    { id: 25, place: 'Urca', boss: 'rei-dos-micos', leve: true, name: 'Bondinho do Pão de Açúcar', unlock: 105, thief: 1.15, reward: 6.5, obstacle: 0.27, forks: [140, 290],
      ondas: { cycle: 14, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, stairs: { from: 100, len: 130, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Estação da Urca', ate: 'Morro do Pão de Açúcar',
      skin: { onda: 'VENTANIA!', balHer: 'BALANÇOU!', balHim: 'ELE BALANÇOU!' },
      obstacles: ['sagui atrevido', 'corrimão molhado', 'turista com selfie stick', 'chapéu voando', 'fila do bondinho', 'degrau de pedra solta', 'vendedor de coco', 'guia de excursão'] },
    { id: 26, place: 'São Cristóvão', boss: 'sanfoneiro-mascarado', leve: true, name: 'Forró na Feira', unlock: 110, thief: 1.15, reward: 16, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Portão da Feira', ate: 'Palco do Forró',
      skin: { compasso: 'NO FORRÓ!', atravessou: 'PERDEU O TOM!' },
      obstacles: ['barraca de carne de sol', 'roda de dança', 'sanfona no chão', 'fila do baião de dois', 'mesa de forró', 'carrinho de tapioca', 'zabumba rolando', 'banca de cordel'] },
    { id: 27, place: 'Corcovado', boss: 'rei-do-rio', leve: true, name: 'O Último Rolê', unlock: 115, thief: 1.16, reward: 12.5, obstacle: 0.27, forks: [150, 300],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 180, len: 130, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Estação do Trem', ate: 'Aos pés do Cristo',
      skin: { pausa: 'A NEBLINA CHEGOU!', forte: 'A NEBLINA SUBIU!', shhHer: 'TROPEÇOU NO ESCURO!', shhHim: 'ELE TROPEÇOU!' },
      obstacles: ['neblina baixa', 'degrau escorregadio', 'turista perdido', 'raiz de árvore', 'trilho do trem', 'guia de lanterna', 'macaco curioso', 'pedra molhada'] },
    // São Paulo, chapter 2 (owner, 7 Dec). sp = the stage pays into the São Paulo wallet.
    { id: 28, place: '25 de Março', boss: 'rei-paraguaizinho', leve: true, sp: true, name: 'Promoção Relâmpago', unlock: 118, thief: 1.11, reward: 28, obstacle: 0.28, forks: [120, 250], sides: 3,
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: 'Porto Geral', ate: 'Armarinho',
      skin: { granizo: 'PROMOÇÃO RELÂMPAGO!', pedHer: 'LEVOU SACOLADA!', pedHim: 'SACOLADA NELE!' },
      obstacles: ['sacola do tamanho de um fusca', 'manequim sem braço', 'carrinho de pipoca', 'pilha de guarda-chuvas', 'locutor de megafone', 'rolo de tecido', 'banca de capinha de celular', 'cliente medindo cortina'] },
    { id: 29, place: 'Sé', boss: 'furador-de-fila', leve: true, sp: true, name: 'Hora do Rush', unlock: 122, thief: 1.17, reward: 16, obstacle: 0.28, forks: [140, 290],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, stairs: { from: 150, len: 110, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Catraca', ate: 'Plataforma lotada',
      skin: { onda: 'ABRIU A PORTA!', balHer: 'EMPURRARAM!', balHim: 'ELE FOI NA ONDA!' },
      obstacles: ['catraca emperrada', 'mochila nas costas de alguém', 'escada rolante parada', 'fila do pão de queijo', 'mala de rodinha atravessada', 'guarda-chuva pingando', 'gente parada do lado esquerdo', 'cartaz de piso molhado'] },
    { id: 30, place: 'Liberdade', boss: 'mestre-karaoke', leve: true, sp: true, name: 'Festival das Lanternas', unlock: 126, thief: 1.14, reward: 22.7, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Portal vermelho', ate: 'Praça',
      skin: { compasso: 'NO REFRÃO!', atravessou: 'DESAFINOU!' },
      obstacles: ['lanterna baixa', 'fila do guioza', 'carrinho de lámen', 'caixa de som do karaokê', 'barraca de bonsai', 'guarda-chuva transparente', 'banco de praça lotado', 'vendedor de balão de peixe'] },
    { id: 31, place: 'Mercadão', boss: 'barao-mortadela', leve: true, sp: true, name: 'Sanduíche Gigante', unlock: 130, thief: 1.12, reward: 34.5, obstacle: 0.28, forks: [130, 270],
      bandeja: { max: 6, min: 0.5 }, de: 'Banca de frutas', ate: 'Vitral',
      obstacles: ['caixa de pitaya', 'amostra grátis insistente', 'carrinho de gelo', 'peça de mortadela rolando', 'saco de bacalhau', 'turista de boca cheia', 'pilha de azeitonas', 'escada molhada'] },
    { id: 32, place: 'Paulista', boss: 'estatua-viva', leve: true, sp: true, name: 'Domingo de Rua Aberta', unlock: 134, thief: 1.11, reward: 41.1, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      opera: { cycle: 20, loud: 13, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Vão do museu', ate: 'Consolação',
      skin: { pausa: 'CAIU A MOEDA: ESTÁTUA!', forte: 'LIBEROU!', shhHer: 'SE MEXEU!', shhHim: 'ELE SE MEXEU!' },
      obstacles: ['patinete largado', 'roda de capoeira', 'bateria de rua', 'cachorro de roupinha', 'feira de pulseira', 'ciclista de fone', 'mímico carente', 'fila do sorvete artesanal'] },
    { id: 33, place: 'Ibirapuera', boss: 'coach-5h', leve: true, sp: true, name: 'Madrugada Fitness', unlock: 138, thief: 1.22, reward: 33.2, obstacle: 0.28, forks: [140, 290],
      bikes: 0.05, stairs: { from: 130, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Portão 3', ate: 'Lago',
      obstacles: ['ganso mal-humorado', 'grupo de corrida em bando', 'patinador sem freio', 'tapete de ioga', 'raiz gigante', 'coach gravando vídeo', 'carrinho de água de coco', 'poça de orvalho'] },
    { id: 34, place: 'Marginal', boss: 'motoboy-fantasma', leve: true, sp: true, name: 'Trânsito Parado', unlock: 142, thief: 1.12, reward: 36.5, obstacle: 0.28, forks: [120, 270],
      granizo: { cycle: 13, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, slip: 0.02, de: 'Ponte', ate: 'Próxima ponte',
      skin: { granizo: 'CORREDOR DE MOTO!', pedHer: 'RETROVISOR!', pedHim: 'BUZINOU NELE!' },
      obstacles: ['porta de carro abrindo', 'vendedor de água no corredor', 'caminhão atravessado', 'cone solto', 'para-choque no chão', 'motorista dormindo de porta aberta', 'poça de óleo', 'caixa de entrega voadora'] },
    { id: 35, place: 'Vila Madalena', boss: 'hostess-lista', leve: true, sp: true, name: 'A Fila do Bar da Moda', unlock: 146, thief: 1.12, reward: 20, obstacle: 0.28, forks: [130, 270],
      live: { dodge: 6, fork: 10, trip: 8, caught: 20, decay: 1, reset: 40 }, ondas: { cycle: 13, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Beco', ate: 'Porta do bar',
      skin: { onda: 'A FILA ANDOU!', balHer: 'EMPURRARAM!', balHim: 'BARRARAM ELE!' },
      obstacles: ['cordão de isolamento', 'mesa na calçada', 'influenciador filmando', 'balde de gelo', 'degrau de mosaico', 'garçom com bandeja', 'fila do banheiro', 'patinete na porta'] },
    // São Paulo, phases 44-49 (owner, 9 Dec). 44: Sunday on the elevated highway, closed to cars.
    { id: 36, place: 'Minhocão', boss: 'patinador-turbo', leve: true, sp: true, name: 'Domingo no Elevado', unlock: 150, thief: 1.14, reward: 45, obstacle: 0.28, forks: [130, 270],
      bikes: 0.05, ondas: { cycle: 14, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Rampa de acesso', ate: 'Fim do elevado',
      skin: { onda: 'LIBEROU O ELEVADO!', balHer: 'ATROPELO DE PATINS!', balHim: 'ELE FOI NA ONDA!' },
      obstacles: ['cadeira de praia no asfalto', 'roda de ciclistas', 'cachorro com coleira longa', 'piquenique na pista', 'aula de dança ao ar livre', 'patinete deitado', 'carrinho de pipoca', 'faixa de pedestre pintada à mão'] },
    // 45: Friday night on Rua Augusta: run on the beat of the sound boxes, three-way forks.
    { id: 37, place: 'Rua Augusta', boss: 'dj-calcada', leve: true, sp: true, name: 'Sexta na Augusta', unlock: 154, thief: 1.14, reward: 33, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Esquina de cima', ate: 'Esquina de baixo',
      skin: { compasso: 'NO GRAVE!', atravessou: 'PERDEU A BATIDA!' },
      obstacles: ['caixa de som na calçada', 'fila da balada', 'mesa de bar na rua', 'carrinho de espetinho', 'roda de dança', 'poste com lambe-lambe', 'grupo tirando selfie', 'cone de obra'] },
    // 46: a rollerblading lesson under the Marquise do Ibirapuera with Caio, the instructor she just met: freeze on the whistle (opera reskin).
    { id: 38, place: 'Marquise do Ibirapuera', boss: 'rei-da-marquise', leve: true, sp: true, name: 'Aula de Patins', unlock: 158, thief: 1.14, reward: 80, obstacle: 0.28, forks: [130, 270],
      opera: { cycle: 20, loud: 13, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Pilar da entrada', ate: 'Fim da marquise',
      skin: { pausa: 'APITOU: TODO MUNDO PARADO!', forte: 'LIBEROU A PISTA!', shhHer: 'CAIU SENTADA!', shhHim: 'ELE CAIU!' },
      obstacles: ['cone da aula', 'skatista fazendo manobra', 'roda de patinação artística', 'pilar de concreto', 'adulto de triciclo', 'caixa de som da aula de dança', 'mochila largada', 'poça de água de coco'] },
    // 47: pedalling on the Marginal Pinheiros cycle path with Caio at sunset: bikes (catch the peloton's slipstream) + the climb of the bridge.
    { id: 39, place: 'Marginal Pinheiros', boss: 'rei-do-pedal', leve: true, sp: true, name: 'Pedal no Fim de Tarde', unlock: 162, thief: 1.2, reward: 56, obstacle: 0.28, forks: [140, 290],
      bikes: 0.05, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Entrada da ciclovia', ate: 'Ponte estaiada',
      obstacles: ['ciclista parado no meio', 'capivara atravessando', 'garrafinha rolando', 'grupo de pedal em fila', 'cone de obra', 'poça de chuva', 'ciclista de fone', 'bicicleta de entrega'] },
    // 48: Caio shows her a graffiti alley: spray jets (granizo reskin) and Caio closes the alley ahead of the thief now and then.
    { id: 40, place: 'Beco do Grafite', boss: 'grafiteiro-sem-moldura', leve: true, sp: true, name: 'Passeio de Arte', unlock: 166, thief: 1.13, reward: 60, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, caio: { ajuda: 0.05, pull: 5 }, de: 'Entrada do beco', ate: 'Fim do muro',
      skin: { granizo: 'JATO DE SPRAY!', pedHer: 'TINTA NELA!', pedHim: 'PINTOU O LADRÃO!' },
      obstacles: ['escada de grafiteiro', 'lata de tinta no chão', 'turista fotografando o muro', 'cavalete de artista', 'balde de rolo', 'grupo de excursão', 'mesa de bar do beco', 'cachorro do ateliê'] },
    // 49: 4 a.m. at the Brás with Caio, buying stock for her shop: a pile of bags (bandeja reskin) and Caio catches the falling ones.
    { id: 41, place: 'Brás', boss: 'rei-do-atacado', leve: true, sp: true, name: 'Madrugada da Feirinha', unlock: 170, thief: 1.12, reward: 70, obstacle: 0.28, forks: [130, 280],
      bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Portão da feirinha', ate: 'Ponto da van',
      obstacles: ['fardo de roupa no chão', 'carrinho de carga', 'banca de capinha', 'fila do pastel da madrugada', 'arara de roupa', 'sacoleira com dez sacolas', 'caixa de papelão', 'vendedor gritando preço'] },
    // 50: the 24-hour kart race at Granja Viana. No thief: Caio is the rival, r.gap is his lead. She wins the stint by overtaking him.
    { id: 42, place: 'Kartódromo da Granja Viana', foe: 'caio-kart', boss: 'caio-madrugada', leve: true, sp: true, name: '24 Horas de Kart', unlock: 174, thief: 1.12, reward: 5.6, obstacle: 0.26, forks: [110, 250, 350],
      kart: { night: { cycle: 48, dark: 20, spin: 0.1, him: 0.7 }, spin: 4, pit: 0.04, pitHer: 0.6, pitWin: 7, pitLose: 6, vacuo: { near: 10, boost: 0.12 } }, de: 'Largada', ate: 'Bandeirada',
      skin: { forkR: 'POR DENTRO!', forkL: 'POR FORA...' },
      obstacles: ['zebra da curva', 'mancha de óleo', 'kart rodado na pista', 'pneu de barreira solto', 'cone da organização', 'retardatário', 'poça da madrugada', 'curva do S'] },
    // 51: CEASA at 4 a.m. buying fruit for the shop: a pile of crates (bandeja reskin), Caio catches the falling ones.
    { id: 43, place: 'CEASA', boss: 'rei-do-caixote', leve: true, sp: true, name: 'Madrugada das Caixas', unlock: 178, thief: 1.12, reward: 75, obstacle: 0.28, forks: [130, 280],
      bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Portão do galpão', ate: 'Caminhão da loja',
      obstacles: ['pilha de caixote', 'carrinho de carga', 'laranja rolando', 'empilhadeira dando ré', 'feirante gritando preço', 'poça do lava-jato', 'palete no chão', 'caminhão manobrando'] },
    // 52: back at the Mercadão for a pastel contest: fry on the beat (samba reskin).
    { id: 44, place: 'Mercadão', boss: 'pasteleiro-fantasma', leve: true, sp: true, name: 'Concurso do Pastel', unlock: 182, thief: 1.14, reward: 57.5, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Banca de frutas', ate: 'Mesa do júri',
      skin: { compasso: 'NO PONTO!', atravessou: 'QUEIMOU O PASTEL!' },
      obstacles: ['fila do concurso', 'panela de óleo', 'jurado provando', 'saco de farinha', 'turista com câmera', 'caixa de palmito', 'mesa de massa aberta', 'balcão de mortadela'] },
    // 53: back in Liberdade for the Sunday fair: crowd waves (ondas) and Caio cuts the thief off.
    { id: 45, place: 'Liberdade', boss: 'colecionador-de-leque', leve: true, sp: true, name: 'Feira de Domingo', unlock: 186, thief: 1.13, reward: 69.5, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 13, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, caio: { ajuda: 0.05, pull: 5 }, de: 'Saída do metrô', ate: 'Portal vermelho',
      skin: { onda: 'A FEIRA ENCHEU!', balHer: 'EMPURRARAM!', balHim: 'ELE SE PERDEU NA MULTIDÃO!' },
      obstacles: ['barraca de guioza', 'fila do tempurá', 'banca de leque', 'vaso de bonsai', 'turista de mapa aberto', 'carrinho de sorvete', 'lanterna baixa', 'banquinho de plástico'] },
    // 54: back at the 25 de Março on Christmas Eve: the flash sale throws gift boxes (granizo) and the shop doors let crowds out (ondas).
    { id: 46, place: '25 de Março', boss: 'papai-noel-falsificado', leve: true, sp: true, name: 'Véspera de Natal', unlock: 190, thief: 1.13, reward: 82.5, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, ondas: { cycle: 13, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Ladeira Porto Geral', ate: 'Loja de enfeites',
      skin: { granizo: 'PROMOÇÃO DE NATAL!', pedHer: 'CAIXA DE PRESENTE NELA!', pedHim: 'PRESENTE NA CABEÇA DELE!', onda: 'ABRIU A LOJA!', balHer: 'EMPURRARAM!', balHim: 'ELE SE PERDEU NAS SACOLAS!' },
      obstacles: ['árvore de Natal de plástico', 'pilha de pisca-pisca', 'cliente com dez sacolas', 'Papai Noel tirando foto', 'caixa de bola de Natal', 'rena inflável', 'fila do panetone', 'vendedor de gorro'] },
    // 55: Bom Retiro, a fashion show on the street: the crowd's hype pays more (live), like the studio.
    { id: 47, place: 'Bom Retiro', boss: 'estilista-copiao', leve: true, sp: true, name: 'Desfile na Rua', unlock: 194, thief: 1.13, reward: 59.4, obstacle: 0.28, forks: [130, 270],
      live: { dodge: 6, fork: 10, trip: 8, caught: 20, decay: 1, reset: 40 }, de: 'Oficina de costura', ate: 'Fim da passarela',
      obstacles: ['arara de roupa', 'manequim de vitrine', 'rolo de tecido', 'fotógrafo deitado no chão', 'modelo fazendo pose', 'cadeira da primeira fila', 'cabo do holofote', 'máquina de costura na calçada'] },
    // 56: back on the Paulista for the year-end street race: three ways at every fork and the climb up the avenue (stairs).
    { id: 48, place: 'Paulista', boss: 'corredor-de-fantasia', leve: true, sp: true, name: 'Corrida de Fim de Ano', unlock: 198, thief: 1.13, reward: 48.5, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Largada', ate: 'Chegada',
      obstacles: ['mesa de água', 'corredor fantasiado de banana', 'cone da prova', 'grupo de torcida', 'copinho amassado', 'corredor parado pra selfie', 'faixa de quilômetro', 'banda tocando na calçada'] },
    // 57: the Livraria do Conjunto at the Conjunto Nacional, an autograph night: hush between the shelves (opera reskin) and books falling (granizo reskin).
    { id: 49, place: 'Conjunto Nacional', boss: 'traca-de-oculos', leve: true, sp: true, name: 'Noite de Autógrafos', unlock: 202, thief: 1.13, reward: 128, obstacle: 0.28, forks: [130, 270],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, granizo: { cycle: 16, hail: 4, pelt: 0.3, stone: 3, guarda: 0.3 }, de: 'Porta da livraria', ate: 'Mesa de autógrafos',
      skin: { pausa: 'SILÊNCIO NA LIVRARIA!', forte: 'LIBEROU A CONVERSA!', shhHer: 'ESBARROU NA PILHA!', shhHim: 'ELE ESBARROU!', granizo: 'CAIU A ESTANTE!', pedHer: 'LIVRO NA CABEÇA!', pedHim: 'LIVRO NA CABEÇA DELE!' },
      obstacles: ['pilha de best-seller', 'leitor parado no corredor', 'carrinho de reposição', 'fila do autógrafo', 'fã pedindo selfie com o autor', 'banquinho de escada', 'cesta de marcador', 'caixa de lançamento'] },
    // 58: night at the museum in the Luz district: the statues watch (opera reskin).
    { id: 50, place: 'Luz', boss: 'estatua-que-anda', leve: true, sp: true, name: 'Noite no Museu', unlock: 206, thief: 1.13, reward: 137, obstacle: 0.28, forks: [120, 250],
      opera: { cycle: 20, loud: 13, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Entrada do museu', ate: 'Sala das estátuas',
      skin: { pausa: 'AS ESTÁTUAS ESTÃO OLHANDO!', forte: 'ELAS PISCARAM: CORRE!', shhHer: 'RANGEU O PISO!', shhHim: 'ELE RANGEU O PISO!' },
      obstacles: ['cordão de veludo', 'placa não toque', 'vitrine de moedas', 'estátua de bronze', 'guarda cochilando', 'banco de sala', 'quadro torto', 'carrinho de limpeza'] },
    // 59: a Sunday train at the Estação da Luz: the whistle freezes the platform and three platforms to choose from.
    { id: 51, place: 'Estação da Luz', boss: 'bilheteiro-sumido', leve: true, sp: true, name: 'Trem de Domingo', unlock: 210, thief: 1.13, reward: 200, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      opera: { cycle: 20, loud: 13, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Hall da estação', ate: 'Plataforma 3',
      skin: { pausa: 'APITOU: TODO MUNDO PARADO!', forte: 'PODE CORRER!', shhHer: 'TROPEÇOU NO TRILHO!', shhHim: 'ELE TROPEÇOU NO TRILHO!' },
      obstacles: ['mala com rodinha', 'catraca emperrada', 'vendedor de bala', 'família de excursão', 'banco de espera', 'aviso de plataforma trocada', 'carrinho de pipoca', 'pombo no trilho'] },
    // 60: special. Ibirapuera skate race, Rosângela x Caio (kart reskin without night or pit stops, no thief).
    { id: 52, place: 'Ibirapuera', foe: 'caio-patins', boss: 'caio-patins-turbo', leve: true, sp: true, name: 'Corrida de Patins', unlock: 214, thief: 1.13, reward: 9, obstacle: 0.26, forks: [110, 250, 350],
      kart: { night: { cycle: 48, dark: 0, spin: 0, him: 0 }, spin: 4, pit: 0, pitHer: 0.6, pitWin: 7, pitLose: 6, vacuo: { near: 10, boost: 0.12 } }, de: 'Largada na marquise', ate: 'Linha de chegada',
      skin: { forkR: 'POR DENTRO!', forkL: 'POR FORA...' },
      obstacles: ['faixa de pedestre', 'pombo na ciclofaixa', 'cone da marquise', 'poça da grama', 'corredor distraído', 'cachorro de passeio', 'banco de granito', 'rachadura na calçada'] },
    // 61: Guarapiranga reservoir, a stand-up paddle lesson: waves from motorboats (ondas reskin).
    { id: 53, place: 'Represa de Guarapiranga', boss: 'lanchinha-pirata', leve: true, sp: true, name: 'Aula de Stand-up Paddle', unlock: 218, thief: 1.13, reward: 125, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Doca do clube', ate: 'Boia da represa',
      skin: { onda: 'MAROLA DE LANCHA!', balHer: 'BALANÇOU NA PRANCHA!', balHim: 'ELE CAIU NA ÁGUA!' },
      obstacles: ['boia solta', 'pato de passeio', 'pedalinho de cisne', 'pescador de varanda', 'remador distraído', 'alga na prancha', 'jet ski de aluguel', 'banco de areia'] },
    // 62: special-ish. Sailing regatta Rosângela x Caio at the same reservoir (kart reskin, no thief, no night).
    { id: 54, place: 'Represa de Guarapiranga', foe: 'caio-regata', boss: 'caio-capitao', leve: true, sp: true, name: 'Regata de Veleiro', unlock: 222, thief: 1.13, reward: 10, obstacle: 0.26, forks: [110, 250, 350],
      kart: { night: { cycle: 48, dark: 0, spin: 0, him: 0 }, spin: 4, pit: 0, pitHer: 0.6, pitWin: 7, pitLose: 6, vacuo: { near: 10, boost: 0.12 } }, de: 'Largada no cais', ate: 'Boia de chegada',
      skin: { forkR: 'A FAVOR DO VENTO!', forkL: 'CONTRA O VENTO...' },
      obstacles: ['boia de balizamento', 'pedalinho de cisne', 'lancha de passeio', 'pescador de caniço', 'rajada de vento', 'banco de areia', 'barco parado', 'pato na raia'] },
    // 63: Villa-Lobos picnic: frisbees and balls rain on the lawn (granizo reskin).
    { id: 55, place: 'Parque Villa-Lobos', boss: 'formiga-gigante', leve: true, sp: true, name: 'Piquenique no Parque', unlock: 226, thief: 1.13, reward: 152, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: 'Portão do parque', ate: 'Gramado central',
      skin: { granizo: 'CHOVEU FRISBEE!', pedHer: 'BOLA NA CABEÇA!', pedHim: 'FRISBEE NA CABEÇA DELE!' },
      obstacles: ['toalha de piquenique', 'cesta aberta', 'ciclista distraído', 'jogo de frisbee', 'carrinho de pipoca', 'cachorro solto', 'roda de violão', 'balde de gelo'] },
    // 64: Jaraguá peak trail: stone steps (stairs) and a fog that hides the path (opera reskin).
    { id: 56, place: 'Pico do Jaraguá', boss: 'guia-perdido', leve: true, sp: true, name: 'Trilha da Neblina', unlock: 230, thief: 1.13, reward: 52, obstacle: 0.28, forks: [130, 270],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Portaria do parque', ate: 'Mirante do pico',
      skin: { pausa: 'NEBLINA: NADA SE VÊ!', forte: 'ABRIU O TEMPO!', shhHer: 'ESCORREGOU NA PEDRA!', shhHim: 'ELE ESCORREGOU NA PEDRA!' },
      obstacles: ['raiz atravessada', 'pedra solta', 'grupo de trilheiros', 'placa torta', 'poça de lama', 'macaco na trilha', 'degrau quebrado', 'mochilão no caminho'] },
    // 65: Embu craft fair: a pile of purchases (bandeja reskin) and Caio catches the falling ones.
    { id: 57, place: 'Embu das Artes', boss: 'rei-do-bibelo', leve: true, sp: true, name: 'Feira de Artesanato', unlock: 234, thief: 1.13, reward: 170, obstacle: 0.28, forks: [130, 280],
      bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Portão da feira', ate: 'Carro estacionado',
      obstacles: ['banca de cerâmica', 'cavalete de pintura', 'turista de câmera', 'fila do pastel de angu', 'tapete pendurado', 'artesão de madeira', 'caixa de bibelô', 'vendedor de incenso'] },
    // 66: Rio Pinheiros boat ride: waves from passing boats (ondas reskin).
    { id: 58, place: 'Rio Pinheiros', boss: 'capivara-rei', leve: true, sp: true, name: 'Passeio de Barco', unlock: 238, thief: 1.13, reward: 127, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Píer do clube', ate: 'Ponte da Cidade Jardim',
      skin: { onda: 'MARÉ DE BARCO!', balHer: 'O BARCO BALANÇOU!', balHim: 'ELE CAIU NO RIO!' },
      obstacles: ['garrafa boiando', 'aguapé enorme', 'pato de borracha', 'barco de pesca', 'capivara de carona', 'caiaque desgovernado', 'boia de sinalização', 'pescador de domingo'] },
    // 67: Faria Lima bank round: a credit meeting that demands silence (opera reskin).
    { id: 59, place: 'Faria Lima', boss: 'gerente-do-juro-alto', leve: true, sp: true, name: 'Rodada de Bancos', unlock: 242, thief: 1.13, reward: 204, obstacle: 0.28, forks: [130, 270],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Saguão do primeiro banco', ate: 'Sala do gerente',
      skin: { pausa: 'REUNIÃO DE CRÉDITO: SILÊNCIO!', forte: 'INTERVALO DO CAFÉ!', shhHer: 'ELA INTERROMPEU A REUNIÃO!', shhHim: 'ELE INTERROMPEU A REUNIÃO!' },
      obstacles: ['catraca do banco', 'fila do caixa', 'segurança de terno', 'pilha de contratos', 'carrinho de café', 'estagiário correndo', 'porta giratória', 'vaso de planta do saguão'] },
    // 68: Oscar Freire luxury windows: influencers film everything and the crowd's hype pays more (live reskin).
    { id: 60, place: 'Oscar Freire', boss: 'influencer-do-provador', leve: true, sp: true, name: 'Vitrines de Luxo', unlock: 246, thief: 1.13, reward: 118, obstacle: 0.28, forks: [130, 270],
      live: { dodge: 6, fork: 10, trip: 8, caught: 20, decay: 1, reset: 40 }, de: 'Alameda Lorena', ate: 'Boutique',
      obstacles: ['manequim de vitrine', 'sacola de grife', 'influencer filmando', 'carro blindado', 'cachorro de bolsa', 'vendedor de gravata', 'pufe da loja', 'fila do provador'] },
    // 69: Shopping Jardim Imperial (invented), visit to the future shop: escalators (stairs) and three ways at every fork.
    { id: 61, place: 'Shopping Jardim Imperial', boss: 'seguranca-do-shopping', leve: true, sp: true, name: 'Visita ao Ponto', unlock: 250, thief: 1.13, reward: 78, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Entrada do shopping', ate: 'Ponto da boutique',
      obstacles: ['manequim no corredor', 'promotora de perfume', 'quiosque de celular', 'fila do cinema', 'faxineiro com placa', 'promotor com balão', 'banco da praça de alimentação', 'carrinho de compras perdido'] },
    // 70: SPECIAL, the Boutique opens: waves of customers (ondas) and a tray of glasses (bandeja), Caio helps.
    { id: 62, place: 'Shopping Jardim Imperial', boss: 'concorrente-da-frente', leve: true, sp: true, name: 'Inauguração da Boutique', unlock: 254, thief: 1.13, reward: 187, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 13, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Porta da boutique', ate: 'Balcão de champanhe',
      skin: { onda: 'ONDA DE CLIENTES!', balHer: 'A MULTIDÃO EMPURROU ELA!', balHim: 'ELE FOI ENGOLIDO PELA FILA!' },
      obstacles: ['arara de vestidos', 'cliente indeciso', 'garçom com bandeja', 'tapete vermelho', 'balão dourado', 'fila do provador', 'vendedora com fita métrica', 'cavalete de promoção'] },
    // 71: Augusta street festival (V): the beat (samba) and three ways at every fork.
    { id: 63, place: 'Rua Augusta', boss: 'dj-do-poste', leve: true, sp: true, name: 'Festival de Rua', unlock: 258, thief: 1.14, reward: 142, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Palco da esquina', ate: 'Palco da praça',
      skin: { compasso: 'NO GRAVE DO FESTIVAL!', atravessou: 'PERDEU O COMPASSO!' },
      obstacles: ['caixa de som gigante', 'barraca de espetinho', 'malabarista na faixa', 'roda de dança', 'poste de lambe-lambe', 'grupo de selfie', 'carrinho de pipoca', 'cone de palco'] },
    // 72: Vila Madalena carnival bloco (V): the beat, three ways and confetti hiding the thief.
    { id: 64, place: 'Vila Madalena', boss: 'foliao-de-pernas-de-pau', leve: true, sp: true, name: 'Bloco de Carnaval', unlock: 262, thief: 1.14, reward: 172, obstacle: 0.28, forks: [110, 230, 340], sides: 3, confetti: 0.05,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Largo da concentração', ate: 'Beco do batuque',
      skin: { compasso: 'NO SURDO DO BLOCO!', atravessou: 'ERROU O SURDO!' },
      obstacles: ['folião de pirata', 'cordão do bloco', 'bateria passando', 'estandarte do bloco', 'serpentina no pé', 'carrinho de água', 'fantasia de sereia', 'perna de pau passando'] },
    // 73: Theatro Municipal de São Paulo: opera night (opera reskin), silence on the pauses.
    { id: 65, place: 'Theatro Municipal de SP', boss: 'fantasma-do-camarote', leve: true, sp: true, name: 'Noite de Ópera', unlock: 266, thief: 1.13, reward: 263, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Escadaria do Viaduto', ate: 'Camarote central',
      skin: { pausa: 'SILÊNCIO NA PLATEIA!', forte: 'ÁRIA FORTE!', shhHer: 'ELA FEZ BARULHO!', shhHim: 'ELE FEZ BARULHO!' },
      obstacles: ['cadeira rangendo', 'senhora de binóculo', 'tenor aquecendo', 'tapete vermelho', 'fila do guarda-volumes', 'harpa no corredor', 'buquê gigante', 'celular tocando'] },
    // 74: Bixiga Italian feast: a tall stack of pizzas (bandeja reskin) and Caio catches the falling ones.
    { id: 66, place: 'Bixiga', boss: 'nonno-das-massas', leve: true, sp: true, name: 'Festa Italiana', unlock: 270, thief: 1.13, reward: 285, obstacle: 0.28, forks: [130, 280],
      bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Início da festa', ate: 'Forno da cantina',
      obstacles: ['mesa de toalha xadrez', 'garçom de avental', 'fila da pizza', 'carrinho de massa', 'violonista italiano', 'varal de bandeirinhas', 'barril de vinho', 'cadeira dobrável'] },
    // 75: Paulista New Year's Eve: confetti hail (granizo reskin).
    { id: 67, place: 'Paulista', boss: 'estourador-de-champanhe', leve: true, sp: true, name: 'Virada de Ano', unlock: 274, thief: 1.13, reward: 290, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: 'Esquina da Consolação', ate: 'Palco da contagem',
      skin: { granizo: 'CHOVEU PAPEL PICADO!', pedHer: 'PAPEL PICADO NO OLHO!', pedHim: 'PAPEL PICADO NA CARA DELE!' },
      obstacles: ['vendedor de fogos', 'grupo de roupa branca', 'carrinho de champanhe', 'barraca de chapéu de ano novo', 'galera de selfie', 'trio de samba', 'poste enfeitado', 'ambulante de pipoca'] },
    // 76: downtown rooftop viewpoint: stairs and a crowded elevator that shoves everyone (ondas reskin).
    { id: 68, place: 'Terraço do Centro', boss: 'ascensorista-sumido', leve: true, sp: true, name: 'Mirante', unlock: 278, thief: 1.13, reward: 70, obstacle: 0.28, forks: [130, 270],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Térreo do prédio', ate: 'Terraço do mirante',
      skin: { onda: 'ELEVADOR LOTADO!', balHer: 'APERTOU NO ELEVADOR!', balHim: 'ELE FICOU PRENSADO!' },
      obstacles: ['porta de elevador', 'turista de câmera', 'caixa d\'água', 'cadeira de bar', 'fila do elevador', 'vaso de planta', 'vendedor de picolé', 'placa do mirante'] },
    // 77: Copan terrace party: the crowd (live reskin) and the Vizinho do Som Alto.
    { id: 69, place: 'Copan', boss: 'vizinho-do-som-alto', leve: true, sp: true, name: 'Festa no Terraço', unlock: 282, thief: 1.13, reward: 185, obstacle: 0.28, forks: [130, 270],
      live: { dodge: 6, fork: 10, trip: 8, caught: 20, decay: 1, reset: 40 }, de: 'Portaria do Copan', ate: 'Cobertura da festa',
      obstacles: ['caixa de som', 'convidado de copo', 'mesa de bebidas', 'puff de balada', 'DJ com fone', 'vaso de planta', 'fila do bar', 'luz de laser'] },
    // 78: open-air cinema on the Minhocão: silence (opera reskin).
    { id: 70, place: 'Minhocão', boss: 'pipoqueiro-barulhento', leve: true, sp: true, name: 'Cinema ao Ar Livre', unlock: 286, thief: 1.13, reward: 375, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Escada do elevado', ate: 'Primeira fileira do telão',
      skin: { pausa: 'SILÊNCIO NO FILME!', forte: 'CENA DE AÇÃO!', shhHer: 'ELA FEZ BARULHO!', shhHim: 'ELE FEZ BARULHO!' },
      obstacles: ['cadeira de praia', 'balde de pipoca', 'cobertor no chão', 'carrinho de pipoca', 'casal de pufe', 'caixa de projetor', 'poste de luz', 'fila do banheiro'] },
    // 79: Brás Christmas fair: tray of ornaments (bandeja reskin), Caio catches.
    { id: 71, place: 'Brás', boss: 'rei-do-atacado-ii', leve: true, sp: true, name: 'Feira de Natal', unlock: 290, thief: 1.13, reward: 395, obstacle: 0.28, forks: [130, 280],
      bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Portão da feira', ate: 'Barraca do Papai Noel',
      obstacles: ['barraca de enfeites', 'carrinho de bolas', 'árvore de Natal', 'fila do atacado', 'caixa de pisca-pisca', 'varal de guirlandas', 'saco de presentes', 'banquinho'] },
    // 80 (special): karaoke duel on the Liberdade, Rosângela x Caio. No chase: one song per run (karaoke reskin).
    { id: 72, place: 'Liberdade', boss: 'caio-falsete', foe: 'caio-falsete', leve: true, sp: true, name: 'Duelo de Karaokê', unlock: 294, reward: 7.5, thief: 1, obstacle: 0, forks: [], obstacles: [],
      karaoke: { song: 40, rate: 0.22, boo: 15, min: 0.4, span: 1.5, comboFrom: 5, comboBonus: 0.1, ret: 3, stunSec: 8, chopp: 0.25 } },
    // 81: Anhembi samba-school rehearsal (samba reskin)
    { id: 73, place: 'Anhembi', boss: 'mestre-sala-trapaceiro', leve: true, sp: true, name: 'Ensaio da Escola', unlock: 298, thief: 1.13, reward: 233, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Portão do Anhembi', ate: 'Cabine de som da avenida',
      skin: { compasso: 'NO RITMO DA ESCOLA!', atravessou: 'PERDEU O COMPASSO!' },
      obstacles: ['tamborim no chão', 'passista ensaiando', 'carro alegórico parado', 'barraca de caldo', 'fila do ensaio', 'cabo de som', 'bandeira da escola', 'cone da avenida'] },
    // 82: Pacaembu amateur-league final (ondas reskin: the crowd shoves)
    { id: 74, place: 'Pacaembu', boss: 'gandula-ladrao', leve: true, sp: true, name: 'Final da Várzea', unlock: 302, thief: 1.13, reward: 347, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Portão do Pacaembu', ate: 'Gol da torcida',
      skin: { onda: 'A TORCIDA EMPURROU!', balHer: 'GOL! ELA CAMBALEOU!', balHim: 'O LADRÃO TROPEÇOU NA TORCIDA!' },
      obstacles: ['bola perdida', 'carrinho de pipoca', 'bandeira caída', 'rede de gol', 'vendedor de água', 'torcedor distraído', 'banco de reservas', 'faixa de torcida'] },
    // 83: Games fair at the Pavilhão (live reskin)
    { id: 75, place: 'Pavilhão de Feiras', boss: 'cosplayer-de-armadura', leve: true, sp: true, name: 'Feira de Games', unlock: 306, thief: 1.13, reward: 264, obstacle: 0.28, forks: [130, 270],
      live: { dodge: 6, fork: 10, trip: 8, caught: 20, decay: 1, reset: 40 }, de: 'Entrada do pavilhão', ate: 'Palco dos campeonatos',
      obstacles: ['estande de jogos', 'fila do ingresso', 'cabo no chão', 'cosplayer posando', 'caixa de som', 'tela gigante', 'mesa de troca de cartas', 'puff gamer'] },
    // 84: Ipiranga park parade (sides 3 + stairs reskin)
    { id: 76, place: 'Ipiranga', boss: 'cavaleiro-de-fantasia', leve: true, sp: true, name: 'Desfile no Parque', unlock: 310, thief: 1.13, reward: 171, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Portão do Parque', ate: 'Monumento',
      obstacles: ['banda de metais', 'carrinho de sorvete', 'bandeira no chão', 'cavalo de brinquedo', 'grupo de turistas', 'coreto do parque', 'banco de jardim', 'faixa do desfile'] },
    // 85: CEASA flower market (granizo reskin: petals and pots rain)
    { id: 77, place: 'CEASA', boss: 'rei-das-orquideas', leve: true, sp: true, name: 'Mercado de Flores', unlock: 314, thief: 1.13, reward: 544, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: 'Portão do mercado', ate: 'Banca do fundo',
      skin: { granizo: 'CHOVEU PÉTALA!', pedHer: 'VASO NA CABEÇA!', pedHim: 'VASO NA CABEÇA DELE!' },
      obstacles: ['balde de flores', 'caixa de madeira', 'carrinho de mão', 'banca de rosas', 'vaso pendurado', 'feirante apressado', 'mangueira no chão', 'caminhão de entrega'] },
    // 86: Book fair at the Conjunto Nacional (opera reskin: silence in the bookstore)
    { id: 78, place: 'Conjunto Nacional', boss: 'sebista-sorrateiro', leve: true, sp: true, name: 'Feira do Livro', unlock: 318, thief: 1.13, reward: 613, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Porta da livraria', ate: 'Mesa de autógrafos',
      skin: { pausa: 'SILÊNCIO NA LIVRARIA!', forte: 'LANÇAMENTO AO VIVO!', shhHer: 'ELA FEZ BARULHO!', shhHim: 'ELE FEZ BARULHO!' },
      obstacles: ['pilha de livros', 'escada de biblioteca', 'carrinho de livros', 'mesa de lançamentos', 'leitor distraído', 'estante giratória', 'cadeira de leitura', 'fila de autógrafos'] },
    // 87: Guarapiranga kayak festival (ondas reskin: the lake rocks the boats)
    { id: 79, place: 'Represa de Guarapiranga', boss: 'remador-mascarado', leve: true, sp: true, name: 'Festival de Caiaque', unlock: 322, thief: 1.13, reward: 495, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Píer de largada', ate: 'Boia de chegada',
      skin: { onda: 'MAROLA NA REPRESA!', balHer: 'O CAIAQUE BALANÇOU!', balHim: 'ELE CAIU NA REPRESA!' },
      obstacles: ['boia de largada', 'pedalinho', 'lancha de passeio', 'pescador de caniço', 'banco de areia', 'rajada de vento', 'caiaque encalhado', 'bandeirola solta'] },
    // 88: Ibirapuera art biennial (opera reskin: silence among the artworks)
    { id: 80, place: 'Ibirapuera', boss: 'artista-invisivel', leve: true, sp: true, name: 'Bienal de Arte', unlock: 326, thief: 1.13, reward: 726, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Entrada do pavilhão', ate: 'Obra final',
      skin: { pausa: 'SILÊNCIO NA OBRA!', forte: 'PERFORMANCE AO VIVO!', shhHer: 'ELA FEZ BARULHO!', shhHim: 'ELE FEZ BARULHO!' },
      obstacles: ['escultura de espirais', 'pedestal baixo', 'visitante parado', 'quadro no chão', 'rampa curva', 'instalação de luz', 'banco de galeria', 'cordão de isolamento'] },
    // 89: Granja Viana pairs kart race (kart reskin with rival Caio, no thief)
    { id: 81, place: 'Kartódromo da Granja Viana', boss: 'bigode-campeao', leve: true, sp: true, name: 'Kart em Dupla', unlock: 330, thief: 1.13, reward: 44.7, obstacle: 0.28, foe: 'caio-dupla', forks: [110, 250, 350],
      kart: { night: { cycle: 48, dark: 0, spin: 0, him: 0 }, spin: 4, pit: 0, pitHer: 0.6, pitWin: 7, pitLose: 6, vacuo: { near: 10, boost: 0.12 } }, de: 'Grid de largada', ate: 'Bandeirada',
      skin: { forkR: 'POR DENTRO!', forkL: 'POR FORA...' },
      obstacles: ['pneu solto', 'zebra alta', 'mancha de óleo', 'kart quebrado', 'cone caído', 'bandeira amarela', 'poça da pista', 'fiscal atravessando'] },
    // 90: SPECIAL: Caio proposes at the sunset viewpoint (samba/rhythm reskin: arrive before sunset)
    { id: 82, place: 'Mirante do Pôr do Sol', boss: 'sol-poente', leve: true, sp: true, name: 'Pedido de Namoro', unlock: 334, thief: 1.13, reward: 418, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Estacionamento do parque', ate: 'Mirante',
      skin: { compasso: 'NO RITMO DO CORAÇÃO!', atravessou: 'PERDEU O COMPASSO!' },
      obstacles: ['banco de praça', 'casal de turistas', 'vendedor de algodão doce', 'cone da trilha', 'cachorro passeando', 'tripé de fotógrafo', 'poça do chafariz', 'corredor de parque'] },
    // 91: Faria Lima investor pitch (live/ibope reskin)
    { id: 83, place: 'Faria Lima', boss: 'investidor-anjo-caido', leve: true, sp: true, name: 'Apresentação para Investidores', unlock: 338, thief: 1.13, reward: 446, obstacle: 0.28, forks: [130, 270],
      live: { dodge: 6, fork: 10, trip: 8, caught: 20, decay: 1, reset: 40 }, de: 'Recepção do auditório', ate: 'Rodada de investimento',
      obstacles: ['pasta executiva', 'crachá no chão', 'café derramado', 'cadeira giratória', 'notebook aberto', 'fila do credenciamento', 'tripé do telão', 'plateia de braços cruzados'] },
    // 92: Faria Lima scooter between meetings (stairs reskin)
    { id: 84, place: 'Faria Lima', boss: 'investidor-abutre', leve: true, sp: true, name: 'Patinete entre Reuniões', unlock: 342, thief: 1.13, reward: 190, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Reunião das nove', ate: 'Reunião das dez',
      obstacles: ['pasta no chão', 'executivo ao telefone', 'bicicleta compartilhada', 'cone da obra', 'carrinho de café', 'poça da chuva', 'banco de calçada', 'porta giratória'] },
    // 93: Hipodromo Grand Prix (kart reskin on horseback, rival Caio, no thief)
    { id: 85, place: 'Hipódromo', boss: 'joquei-de-bigode', leve: true, sp: true, name: 'Grande Prêmio', unlock: 346, thief: 1.13, reward: 57, obstacle: 0.28, foe: 'caio-hipodromo', forks: [110, 250, 350],
      kart: { night: { cycle: 48, dark: 0, spin: 0, him: 0 }, spin: 4, pit: 0, pitHer: 0.6, pitWin: 7, pitLose: 6, vacuo: { near: 10, boost: 0.12 } }, de: 'Portão de largada', ate: 'Linha de chegada',
      skin: { forkR: 'POR DENTRO!', forkL: 'POR FORA...' },
      obstacles: ['obstáculo da pista', 'poça de lama', 'cavalo atrasado', 'cerca baixa', 'fiscal de pista', 'bandeira no chão', 'barreira de feno', 'poeira na curva'] },
    // 94: Jardim Botanico orchid greenhouse (opera reskin: shhh among the orchids)
    { id: 86, place: 'Jardim Botânico', boss: 'colecionador-de-mudas', leve: true, sp: true, name: 'Estufa de Orquídeas', unlock: 350, thief: 1.13, reward: 1045, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: 'Portão da estufa', ate: 'Bancada das raras',
      skin: { pausa: 'SILÊNCIO NA ESTUFA!', forte: 'PODE ANDAR!', shhHer: 'ELA ESBARROU NO VASO!', shhHim: 'ELE ESBARROU NO VASO!' },
      obstacles: ['vaso de orquídea', 'mangueira no chão', 'carrinho de adubo', 'bancada baixa', 'samambaia pendurada', 'regador esquecido', 'degrau de pedra', 'visitante fotografando'] },
    // 95: Bus station beach trip (ondas reskin: the bus sways)
    { id: 87, place: 'Rodoviária', boss: 'mala-fujona', leve: true, sp: true, name: 'Ônibus para a Praia', unlock: 354, thief: 1.13, reward: 823, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Plataforma 12', ate: 'Porta do ônibus',
      skin: { onda: 'O ÔNIBUS FREOU!', balHer: 'ELA BALANÇOU NO CORREDOR!', balHim: 'ELE TOMBOU COM AS MALAS!' },
      obstacles: ['mala de rodinhas', 'carrinho de bagagem', 'fila do guichê', 'banco de espera', 'degrau do ônibus', 'sacola de lanche', 'vendedor de água', 'cone de plataforma'] },
    // 96: Pinheiros chef duel (bandeja + Caio reskin: plates fall, Caio catches)
    { id: 88, place: 'Pinheiros', boss: 'chef-estrelado-falso', leve: true, sp: true, name: 'Duelo de Chefs', unlock: 358, thief: 1.13, reward: 1045, obstacle: 0.28, forks: [130, 280],
      bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Portão da cozinha', ate: 'Bancada dos jurados',
      obstacles: ['carrinho de pratos', 'fogão ligado', 'caixa de legumes', 'garçom apressado', 'tapete de cozinha', 'panela no chão', 'balde de gelo', 'fila do pass'] },
    // 97: Liberdade lunar new year (samba/rhythm reskin: follow the dragon drums)
    { id: 89, place: 'Liberdade', boss: 'dragao-de-papel', leve: true, sp: true, name: 'Ano Novo Lunar', unlock: 362, thief: 1.13, reward: 642, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: 'Arco da Liberdade', ate: 'Praça das lanternas',
      skin: { compasso: 'NO RITMO DO TAMBOR!', atravessou: 'PERDEU O COMPASSO!' },
      obstacles: ['banca de lanternas', 'dançarino de leão', 'carrinho de pastel', 'poste de lanterna', 'fila do bolinho', 'turista fotografando', 'caixa de fogos', 'tapete vermelho'] },
    // 98: Shopping Christmas rush (ondas reskin: the crowd pushes)
    { id: 90, place: 'Shopping Jardim Imperial', boss: 'papai-noel-do-shopping', leve: true, sp: true, name: 'Natal da Boutique', unlock: 366, thief: 1.13, reward: 1000, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: 'Entrada do shopping', ate: 'Árvore gigante',
      skin: { onda: 'A MULTIDÃO EMPURROU!', balHer: 'ELA BALANÇOU NA FILA!', balHim: 'ELE TOMBOU COM OS PRESENTES!' },
      obstacles: ['pilha de presentes', 'carrinho de compras', 'fila do Papai Noel', 'árvore de enfeite', 'sacola caída', 'caixa de embrulho', 'cliente apressado', 'degrau da escada rolante'] },
    // 99: Jaragua summit sunrise climb (stairs reskin)
    { id: 91, place: 'Pico do Jaraguá', boss: 'nevoeiro-teimoso', leve: true, sp: true, name: 'Nascer do Sol', unlock: 370, thief: 1.2, reward: 1085, obstacle: 0.33, forks: [110, 230, 340], sides: 3,
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: 'Portaria do parque', ate: 'Mirante do nascer do sol',
      obstacles: ['degrau de pedra solta', 'raiz no caminho', 'poça de orvalho', 'trilheiro com mochila', 'placa torta', 'tronco caído', 'nuvem baixa', 'macaco-prego curioso'] },
    // 100: GRAND FINALE: Rosangela and Caio race all of Sao Paulo against the Rei de Sao Paulo (ondas + stairs + bandeja + Caio)
    { id: 92, place: 'São Paulo', boss: 'rei-de-sao-paulo', leve: true, sp: true, name: 'Corrida por SP Inteira', unlock: 374, thief: 1.2, reward: 1060, obstacle: 0.33, forks: [110, 230, 340],
      ondas: { cycle: 13, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, stairs: { from: 160, len: 110, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: 'Largada na Paulista', ate: 'Linha de chegada',
      skin: { onda: 'ONDA DE TORCEDORES!', balHer: 'A MULTIDÃO EMPURROU ELA!', balHim: 'ELE FOI ENGOLIDO PELA MULTIDÃO!' },
      obstacles: ['bandeirinha caída', 'cone de largada', 'fita da arquibancada', 'carrinho de pipoca', 'degrau do viaduto', 'poça da garoa', 'balão de festa', 'cavalete de patrocínio'] },
    // 101: Alfama
    { id: 93, place: "Alfama", boss: 'estagiario-do-mes', leve: true, sp: true, mundo: true, name: "Trilho Sem Bonde", unlock: 378, thief: 1.2, reward: 1242, obstacle: 0.33, forks: [110, 230, 340], sides: 3,
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Largo sem bonde", ate: "Alto da ladeira",
      obstacles: ["calçada polida", "varal baixo", "vaso de manjericão", "gato no degrau", "grelha de sardinha", "trilho vazio", "caixote de limão", "vizinha na janela"] },
    // 102: Baixa
    { id: 94, place: "Baixa", boss: 'pasteleiro-infiltrado', leve: true, sp: true, mundo: true, name: "Interrogatório com Pastel", unlock: 382, thief: 1.13, reward: 1405, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Arco da praça", ate: "Fim da rua dos cafés",
      skin: {"onda": "EXCURSÃO DE TURISTAS!", "balHer": "LEVARAM ELA NA EXCURSÃO!", "balHim": "ELE CAIU NA EXCURSÃO!"},
      obstacles: ["mesinha de café", "turista com mapa", "pombo na calçada", "mala de rodinha", "bandeja esquecida", "grupo de selfie", "cavalete de cardápio", "poça da fonte"] },
    // 103: Bairro Alto
    { id: 95, place: "Bairro Alto", boss: 'maestro-sem-orquestra', leve: true, sp: true, mundo: true, name: "Noite de Fado", unlock: 386, thief: 1.13, reward: 1848, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: "Porta da taberna", ate: "Fim da rua dos fados",
      skin: {"pausa": "SILÊNCIO, É FADO!", "forte": "PODE BATER PALMA!", "shhHer": "ELA FEZ BARULHO!", "shhHim": "ELE FEZ BARULHO!"},
      obstacles: ["mesa na calçada", "cadeira de palha", "lampião baixo", "guitarra encostada", "garçom com bandeja", "degrau de pedra", "bandeirinha caída", "cliente chorando"] },
    // 104: Rossio
    { id: 96, place: "Rossio", boss: 'revisor-de-mentira', leve: true, sp: true, mundo: true, name: "O Trem das Sete", unlock: 390, thief: 1.13, reward: 1757, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: "Bilheteria", ate: "Plataforma 3",
      skin: {"granizo": "CHUVA DE MALAS!", "pedHer": "MALA NA CABEÇA!", "pedHim": "MALA NA CABEÇA DELE!"},
      obstacles: ["mala de rodinha", "carrinho de bagagem", "catraca travada", "banco da estação", "fila do bilhete", "guarda-chuva aberto", "vão da plataforma", "passageiro dormindo"] },
    // 105: Sintra
    { id: 97, place: "Sintra", boss: 'conde-de-quase-nada', leve: true, sp: true, mundo: true, name: "Palácio na Neblina", unlock: 394, thief: 1.13, reward: 463, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Portão do bosque", ate: "Terraço do palácio",
      skin: {"pausa": "BAIXOU A NEBLINA!", "forte": "ABRIU O TEMPO!", "shhHer": "ELA PISOU NUM GALHO!", "shhHim": "ELE PISOU NUM GALHO!"},
      obstacles: ["raiz de árvore", "degrau com musgo", "estátua sem nariz", "samambaia gigante", "armadura vazia", "convidado do casamento", "fonte de pedra", "galho seco"] },
    // 106: Cabo da Roca
    { id: 98, place: "Cabo da Roca", boss: 'faroleiro-apagado', leve: true, sp: true, mundo: true, name: "Onde a Terra Acaba", unlock: 398, thief: 1.13, reward: 1624, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: "Portão do farol", ate: "Beira do penhasco",
      skin: {"onda": "RAJADA DO ATLÂNTICO!", "balHer": "O VENTO LEVOU ELA!", "balHim": "O VENTO LEVOU ELE!"},
      obstacles: ["chapéu voando", "cerca de madeira", "pedra solta", "guarda-chuva virado", "turista agarrado no poste", "moita de flor", "tripé caído", "placa balançando"] },
    // 107: Cascais
    { id: 99, place: "Cascais", boss: 'salva-vidas-de-piscina', leve: true, sp: true, mundo: true, name: "Ciclovia da Baía", unlock: 402, thief: 1.13, reward: 2838, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      bikes: 0.05, de: "Baía dos pescadores", ate: "Farol listrado",
      obstacles: ["prancha no chão", "bicicleta parada", "rede de pesca", "carrinho de sorvete", "boia de pato", "areia na ciclovia", "gaivota com fome", "canga estendida"] },
    // 108: Almada
    { id: 100, place: "Almada", boss: 'capitao-de-agua-doce', leve: true, sp: true, mundo: true, name: "Baile na Outra Margem", unlock: 406, thief: 1.13, reward: 1321, obstacle: 0.28, forks: [110, 230, 340], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: "Cais do barco", ate: "Coreto do baile",
      skin: {"compasso": "NO PASSO DO BAILE!", "atravessou": "PISOU NO PÉ DO PAR!"},
      obstacles: ["barraca de festa", "corda do barco", "par dançando", "fio de bandeirinha", "barril de limonada", "caixote de peixe", "banda no caminho", "poça da maré"] },
    // 109: Campo de Santa Clara
    { id: 101, place: "Campo de Santa Clara", boss: 'colecionador-de-azulejo', leve: true, sp: true, mundo: true, name: "Feira da Ladra", unlock: 410, thief: 1.13, reward: 2355, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Primeira banca", ate: "Escadaria da igreja",
      skin: {"granizo": "CAIU A PRATELEIRA!", "pedHer": "VASO NELA!", "pedHim": "VASO NELE!"},
      obstacles: ["banca de discos", "pilha de azulejo", "relógio parado", "boneca de louça", "cadeira de três pés", "lustre no chão", "moldura vazia", "tapete enrolado"] },
    // 110: Belém
    { id: 102, place: "Belém", boss: 'barao-do-trilho', leve: true, sp: true, mundo: true, name: "O Último Bonde", unlock: 414, thief: 1.2, reward: 1463, obstacle: 0.33, forks: [110, 230, 340],
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Jardim da torre", ate: "O último bonde",
      skin: {"onda": "BONDE DESGOVERNADO!", "balHer": "O BONDE PASSOU RASPANDO!", "balHim": "O BONDE PASSOU RASPANDO NELE!"},
      obstacles: ["trilho solto", "bonde parado", "catraca do parque", "degrau do monumento", "turista na frente", "pilha de sal grosso", "sino no chão", "fila do pastel"] },
    // 111: Estoril
    { id: 103, place: "Estoril", boss: 'banhista-de-escritorio', leve: true, sp: true, mundo: true, name: "A Praia Sem Mar", unlock: 418, thief: 1.13, reward: 2380, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Primeira cadeira", ate: "Passeio da praia",
      skin: {"onda": "ACHARAM O MAR! CORRE!", "balHer": "LEVARAM ELA JUNTO!", "balHim": "LEVARAM ELE JUNTO!"},
      obstacles: ["balde de praia", "cadeira de lona", "guarda-sol fechado", "barquinho tombado", "toalha esticada", "castelinho de areia", "fila do sorvete", "boia vazia"] },
    // 112: Oeiras
    { id: 104, place: "Oeiras", boss: 'guardiao-da-sombra', leve: true, sp: true, mundo: true, name: "O Forte Desconfiado", unlock: 422, thief: 1.2, reward: 2212, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Portão do forte", ate: "Alto da muralha",
      skin: {"granizo": "CHUVA DE BALDES!", "pedHer": "BALDE NELA!", "pedHim": "BALDE NELE!"},
      obstacles: ["canhão antigo", "balde rolando", "degrau gasto", "corda no chão", "poça salgada", "turma do passeio", "espreguiçadeira", "barril de sal"] },
    // 113: Ericeira
    { id: 105, place: "Ericeira", boss: 'surfista-de-secador', leve: true, sp: true, mundo: true, name: "Campeonato Sem Onda", unlock: 426, thief: 1.13, reward: 1712, obstacle: 0.28, forks: [120, 260],
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: "Palanque", ate: "Fim da praia",
      skin: {"compasso": "PEGOU A ONDA!", "atravessou": "CAIU DA ONDA!"},
      obstacles: ["prancha fincada", "roupa de borracha", "caixa de som", "mesa dos juízes", "bandeirola solta", "secador ligado", "toalha no varal", "surfista sentado"] },
    // 114: Guincho
    { id: 106, place: "Guincho", boss: 'vendedor-de-vento', leve: true, sp: true, mundo: true, name: "Vento de Sobra", unlock: 430, thief: 1.13, reward: 3867, obstacle: 0.28, forks: [120, 260], sides: 3,
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bikes: 0.05, de: "Passarela", ate: "Última duna",
      skin: {"onda": "RAJADA DO GUINCHO!", "balHer": "O VENTO LEVOU ELA!", "balHim": "O VENTO LEVOU ELE!"},
      obstacles: ["montinho de areia", "capim deitado", "pipa enroscada", "passarela solta", "canga voando", "chapéu sem dono", "bicicleta virada", "placa torta"] },
    // 115: Costa da Caparica
    { id: 107, place: "Costa da Caparica", boss: 'mergulhador-de-aquario', leve: true, sp: true, mundo: true, name: "O Trenzinho Apressado", unlock: 434, thief: 1.13, reward: 2844, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: "Primeira parada", ate: "Falésia",
      skin: {"onda": "LÁ VEM O TRENZINHO!", "balHer": "O TRENZINHO LEVOU ELA!", "balHim": "O TRENZINHO LEVOU ELE!"},
      obstacles: ["trilho com areia", "caixa de bolinho", "cadeira de praia", "bagagem de verão", "cabana aberta", "rede de vôlei", "guarda-sol voador", "fila do trenzinho"] },
    // 116: Sesimbra
    { id: 108, place: "Sesimbra", boss: 'pescador-de-conversa', leve: true, sp: true, mundo: true, name: "Chuva de Sardinha", unlock: 438, thief: 1.13, reward: 3364, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: "Entrada do porto", ate: "Fim do cais",
      skin: {"granizo": "CHUVA DE SARDINHA!", "pedHer": "SARDINHA NELA!", "pedHim": "SARDINHA NELE!"},
      obstacles: ["caixa de peixe", "rede esticada", "barco no seco", "gelo no chão", "gato de tocaia", "boia de rede", "balde de sardinha", "corda enrolada"] },
    // 117: Arrábida
    { id: 109, place: "Arrábida", boss: 'guia-sem-bussola', leve: true, sp: true, mundo: true, name: "Silêncio na Serra", unlock: 442, thief: 1.13, reward: 597, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Começo da trilha", ate: "Mirante da serra",
      skin: {"pausa": "PÁSSARO RARO! SHHH!", "forte": "O PÁSSARO VOOU!", "shhHer": "ELA PISOU NUMA PINHA!", "shhHim": "ELE PISOU NUM GALHO!"},
      obstacles: ["pinha no chão", "raiz atravessada", "pedra solta", "galho seco", "caiaque no seco", "mochila largada", "placa apagada", "cabra curiosa"] },
    // 118: Setúbal
    { id: 110, place: "Setúbal", boss: 'treinador-de-sardinha', leve: true, sp: true, mundo: true, name: "O Show dos Golfinhos", unlock: 446, thief: 1.13, reward: 2319, obstacle: 0.28, forks: [120, 260], sides: 3,
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, bikes: 0.05, de: "Cais dos barcos", ate: "Palco do show",
      skin: {"compasso": "NO RITMO DA MARIMBA!", "atravessou": "PERDEU O COMPASSO!"},
      obstacles: ["bola colorida", "arco de show", "barco pintado", "balde de peixe", "corda do cais", "marimba no caminho", "plateia de pé", "poça d’água"] },
    // 119: Tróia
    { id: 111, place: "Tróia", boss: 'sereio-de-aluguel', leve: true, sp: true, mundo: true, name: "Castelos de Areia", unlock: 450, thief: 1.13, reward: 4149, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Primeira torre", ate: "Ruínas na areia",
      skin: {"granizo": "DESABOU O CASTELO!", "pedHer": "AREIA NELA!", "pedHim": "AREIA NELE!"},
      obstacles: ["torre de areia", "fosso fundo", "pincel de escavação", "ruína baixinha", "pazinha esquecida", "moeda antiga", "passadiço quebrado", "concha pontuda"] },
    // 120: Parque das Nações
    { id: 112, place: "Parque das Nações", boss: 'almirante-banheira', leve: true, sp: true, mundo: true, name: "As Ondas Engarrafadas", unlock: 454, thief: 1.13, reward: 511, obstacle: 0.28, forks: [120, 260],
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Estação do teleférico", ate: "A última garrafa",
      skin: {"onda": "ONDA SOLTA!", "balHer": "A ONDA PEGOU ELA!", "balHim": "A ONDA PEGOU ELE!"},
      obstacles: ["garrafa gigante", "rolha rolando", "mangueira solta", "cabine do teleférico", "esfregão", "poça salgada", "tapete molhado", "patinho de borracha"] },
    // 121: Chiado
    { id: 113, place: "Chiado", boss: 'leitor-de-orelha', leve: true, sp: true, mundo: true, name: "Pegadas de Tinta", unlock: 458, thief: 1.2, reward: 3540, obstacle: 0.33, forks: [110, 230, 340], sides: 3,
      stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Porta da livraria", ate: "Alto do largo",
      obstacles: ["pilha de livros", "mesinha de café", "cesto de flores", "caixa de engraxate", "poça de tinta", "vitrine aberta", "guarda-chuva molhado", "leitor distraído"] },
    // 122: Biblioteca
    { id: 114, place: "Biblioteca", boss: 'bibliotecario-barulhento', leve: true, sp: true, mundo: true, name: "Shhh!", unlock: 462, thief: 1.13, reward: 5711, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: "Balcão de empréstimo", ate: "Última estante",
      skin: {"pausa": "SHHHHH!", "forte": "SAIU TODO MUNDO PRO CAFÉ!", "shhHer": "A CADEIRA RANGEU!", "shhHim": "CAIU O DICIONÁRIO!"},
      obstacles: ["escada de rodinha", "livro no chão", "luminária baixa", "cadeira que range", "carrinho de livros", "leitor dormindo", "tapete enrolado", "globo terrestre"] },
    // 123: Queluz
    { id: 115, place: "Queluz", boss: 'marques-do-rodape', leve: true, sp: true, mundo: true, name: "Baile do Palácio", unlock: 466, thief: 1.13, reward: 3089, obstacle: 0.28, forks: [120, 260],
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: "Escadaria do jardim", ate: "Salão do baile",
      skin: {"compasso": "NO PASSO DO MINUETO!", "atravessou": "PISOU NA CAUDA!"},
      obstacles: ["cauda de vestido", "peruca caída", "castiçal baixo", "estátua empoada", "fonte ligada", "bandeja de doces", "cadeira de veludo", "convidado desmaiado"] },
    // 124: Mafra
    { id: 116, place: "Mafra", boss: 'cacador-de-traca', leve: true, sp: true, mundo: true, name: "A Biblioteca do Palácio", unlock: 470, thief: 1.13, reward: 834, obstacle: 0.28, forks: [140, 290],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Porta do palácio", ate: "Estante de cima",
      skin: {"pausa": "OS MORCEGOS DORMIRAM!", "forte": "ELES SAÍRAM PRA JANTAR!", "shhHer": "ELA ESCORREGOU!", "shhHim": "CAÍRAM AS CHAVES!"},
      obstacles: ["molho de chaves", "piso encerado", "escada de estante", "castiçal aceso", "livro acorrentado", "busto de mármore", "morcego dorminhoco", "corda de veludo"] },
    // 125: Óbidos
    { id: 117, place: "Óbidos", boss: 'poeta-de-rima-pobre', leve: true, sp: true, mundo: true, name: "Toró de Livros", unlock: 474, thief: 1.13, reward: 5535, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: "Porta da vila", ate: "Torre do castelo",
      skin: {"granizo": "CHUVA DE LIVROS!", "pedHer": "LIVRO NELA!", "pedHim": "LIVRO NELE!"},
      obstacles: ["pilha na porta", "carrinho de livros", "degrau da muralha", "vaso de flor", "arauto distraído", "caixote de poesia", "banco de pedra", "capa solta"] },
    // 126: Peniche
    { id: 118, place: "Peniche", boss: 'carteiro-atrasado', leve: true, sp: true, mundo: true, name: "Páginas ao Vento", unlock: 478, thief: 1.13, reward: 5469, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: "Cais de Peniche", ate: "Pedras empilhadas",
      skin: {"onda": "VENDAVAL DE PÁGINAS!", "balHer": "A PÁGINA LEVOU ELA!", "balHim": "A PÁGINA LEVOU ELE!"},
      obstacles: ["folha molhada", "pedra em camadas", "rede de pesca", "carta perdida", "almofada de renda", "caixa de selos", "corda do barco", "poça de maré"] },
    // 127: Nazaré
    { id: 119, place: "Nazaré", boss: 'contador-de-vantagem', leve: true, sp: true, mundo: true, name: "A Onda de Papel", unlock: 482, thief: 1.13, reward: 726, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Areia dos barcos", ate: "Farol da falésia",
      skin: {"onda": "ONDA DE PAPEL!", "balHer": "A ONDA DOBROU ELA!", "balHim": "A ONDA DOBROU ELE!"},
      obstacles: ["secador de peixe", "barco colorido", "papel amassado", "cesta de tremoço", "sete saias no varal", "tripé de fotógrafo", "degrau da falésia", "rede dobrada"] },
    // 128: Tomar
    { id: 120, place: "Tomar", boss: 'cavaleiro-de-papelao', leve: true, sp: true, mundo: true, name: "O Castelo Enigmático", unlock: 486, thief: 1.2, reward: 4554, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Ponte levadiça", ate: "Torre redonda",
      skin: {"granizo": "CHUVA DE LARANJA!", "pedHer": "LARANJA NELA!", "pedHim": "LARANJA NELE!"},
      obstacles: ["laranja rolando", "ponte levadiça", "cerca viva", "armadura vazia", "degrau redondo", "estandarte caído", "bobo da corte", "escudo de papelão"] },
    // 129: Santarém
    { id: 121, place: "Santarém", boss: 'tradutora-de-mimica', leve: true, sp: true, mundo: true, name: "A Feira do Livro Perdido", unlock: 490, thief: 1.13, reward: 6860, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Primeira barraca", ate: "Mirante do jardim",
      skin: {"onda": "TUDO PELA METADE!", "balHer": "A MULTIDÃO LEVOU ELA!", "balHim": "A MULTIDÃO LEVOU ELE!"},
      obstacles: ["barraca de livros", "torre de romances", "lupa esquecida", "fila do autógrafo", "banco do jardim", "caixote de gibi", "poste com luzinha", "tapete de leitura"] },
    // 130: Cais do Sodré
    { id: 122, place: "Cais do Sodré", boss: 'dona-errata', leve: true, sp: true, mundo: true, name: "O Último Capítulo", unlock: 494, thief: 1.13, reward: 10843, obstacle: 0.28, forks: [140, 290], sides: 3,
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, bikes: 0.05, de: "Beira do rio", ate: "O último trem",
      skin: {"pausa": "ELA ESTÁ CORRIGINDO!", "forte": "VIROU A PÁGINA!", "shhHer": "ERROU A CONCORDÂNCIA!", "shhHim": "ELE FALOU ERRADO!"},
      obstacles: ["mala de livros", "página no trilho", "banco da estação", "carrinho de correções", "tinteiro aberto", "degrau do vagão", "borracha gigante", "fila do último trem"] },
    // 131: Museu do Azulejo
    { id: 123, place: "Museu do Azulejo", boss: 'restaurador-de-canetinha', leve: true, sp: true, mundo: true, name: "A Parede em Branco", unlock: 498, thief: 1.13, reward: 9968, obstacle: 0.28, forks: [120, 260],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: "Entrada do museu", ate: "Painel da cidade",
      skin: {"pausa": "PSIU! ESCUTA O AZUL!", "forte": "A VIGIA FOI TOMAR CAFÉ!", "shhHer": "O PISO CANTOU!", "shhHim": "CAIU A PLAQUINHA!"},
      obstacles: ["painel sem cor", "balde de cola", "escada de restauro", "corda de museu", "caixa de azulejo", "banco de pedra", "grupo do audioguia", "lupa de pé"] },
    // 132: Metrô de Lisboa
    { id: 124, place: "Metrô de Lisboa", boss: 'fiscal-de-catraca-aberta', leve: true, sp: true, mundo: true, name: "Próxima Estação: Branco", unlock: 502, thief: 1.13, reward: 7973, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: "Primeira catraca", ate: "Fim da linha",
      skin: {"onda": "CHEGOU TREM!", "balHer": "A MULTIDÃO LEVOU ELA!", "balHim": "A MULTIDÃO LEVOU ELE!"},
      obstacles: ["catraca", "mala de rodinha", "músico da estação", "escada rolante parada", "placa em branco", "banco da plataforma", "balde de tinta", "fila da máquina"] },
    // 133: Mouraria
    { id: 125, place: "Mouraria", boss: 'lavadeira-de-dinheiro-miudo', leve: true, sp: true, mundo: true, name: "Varal Sem Cor", unlock: 506, thief: 1.13, reward: 842, obstacle: 0.28, forks: [120, 260],
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Pé da escadinha", ate: "Largo das janelas",
      skin: {"compasso": "NO COMPASSO!", "atravessou": "PERDEU O REFRÃO!"},
      obstacles: ["varal baixo", "bacia de roupa", "gato dormindo", "vaso de manjericão", "cadeira na porta", "degrau torto", "cesto de lençol", "guitarra encostada"] },
    // 134: Graça
    { id: 126, place: "Graça", boss: 'fotografo-de-dedo-na-lente', leve: true, sp: true, mundo: true, name: "Mirante Sem Vista", unlock: 510, thief: 1.13, reward: 1559, obstacle: 0.28, forks: [120, 260],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Início da ladeira", ate: "Alto do mirante",
      skin: {"pausa": "OLHA A FOTO! PARADOS!", "forte": "SAIU A FOTO!", "shhHer": "SAIU TREMIDA!", "shhHim": "ELE FEZ POSE!"},
      obstacles: ["tripé de câmera", "luneta de moeda", "banco do mirante", "carrinho de suco", "pombo parado", "mochila de turista", "degrau de pedra", "cavalete sem tela"] },
    // 135: Jardim da Estrela
    { id: 127, place: "Jardim da Estrela", boss: 'pintor-de-meia-parede', leve: true, sp: true, mundo: true, name: "O Jardim Pálido", unlock: 514, thief: 1.13, reward: 12962, obstacle: 0.28, forks: [120, 260], sides: 3,
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bikes: 0.05, de: "Portão do jardim", ate: "Coreto",
      skin: {"onda": "VIROU BAILE!", "balHer": "LEVARAM ELA PRA RODA!", "balHim": "LEVARAM ELE PRA RODA!"},
      obstacles: ["lata de tinta", "pato atrevido", "cadeira do coreto", "carrinho de flores", "rolo de pintura", "banco molhado", "cerquinha", "bicicleta de passeio"] },
    // 136: Azeitão
    { id: 128, place: "Azeitão", boss: 'oleiro-de-mao-mole', leve: true, sp: true, mundo: true, name: "A Fábrica Que Desbotou", unlock: 518, thief: 1.13, reward: 11972, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Portão da fábrica", ate: "Sala do forno",
      skin: {"granizo": "CHUVA DE MOLDE!", "pedHer": "MOLDE NELA!", "pedHim": "MOLDE NELE!"},
      obstacles: ["pilha de azulejo", "carrinho de barro", "molde de espuma", "forno desligado", "balde de esmalte", "mesa de pintura", "caixa de queijo", "torno girando"] },
    // 137: Palmela
    { id: 129, place: "Palmela", boss: 'dona-do-moinho-parado', leve: true, sp: true, mundo: true, name: "Castelo de Giz", unlock: 522, thief: 1.2, reward: 9411, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Porta da muralha", ate: "Torre do castelo",
      skin: {"granizo": "CHUVA DE FARINHA!", "pedHer": "ALMOFADA NELA!", "pedHim": "ALMOFADA NELE!"},
      obstacles: ["saco de farinha", "vela de moinho", "degrau do castelo", "carroça parada", "almofada de palha", "bandeira branca", "poço antigo", "gansa brava"] },
    // 138: Évora
    { id: 130, place: "Évora", boss: 'guia-de-olho-fechado', leve: true, sp: true, mundo: true, name: "Praça Sem Sombra", unlock: 526, thief: 1.13, reward: 11779, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, de: "Porta da cidade", ate: "Templo",
      skin: {"onda": "A SOMBRA ANDOU!", "balHer": "A EXCURSÃO LEVOU ELA!", "balHim": "A EXCURSÃO LEVOU ELE!"},
      obstacles: ["coluna antiga", "guia com bandeirinha", "barraca de chapéu", "fonte sem água", "mesa da praça", "burrinho teimoso", "mapa aberto", "fila da sombra"] },
    // 139: Alcobaça
    { id: 131, place: "Alcobaça", boss: 'confeiteiro-de-acucar-fino', leve: true, sp: true, mundo: true, name: "A Cozinha do Mosteiro", unlock: 530, thief: 1.13, reward: 16068, obstacle: 0.28, forks: [120, 260],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Porta da cozinha", ate: "Chaminé grande",
      skin: {"pausa": "PSIU! O DOCE CRESCE!", "forte": "O FORNO APITOU!", "shhHer": "CAIU A FORMA!", "shhHim": "ELE ESPIRROU AÇÚCAR!"},
      obstacles: ["tacho de cobre", "saco de açúcar", "mesa de doces", "colher gigante", "monge cochilando", "pilha de formas", "cesto de ovos", "porta baixa"] },
    // 140: Aqueduto
    { id: 132, place: "Aqueduto", boss: 'madame-alvejante', leve: true, sp: true, mundo: true, name: "A Nascente do Azul", unlock: 534, thief: 1.13, reward: 1961, obstacle: 0.28, forks: [120, 260],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Primeiro arco", ate: "Tanque do azul",
      skin: {"pausa": "ELA ESTÁ ESCUTANDO O ECO!", "forte": "A TORNEIRA ABRIU!", "shhHer": "PLOC! O ECO CONTOU!", "shhHim": "O ECO ENTREGOU ELE!"},
      obstacles: ["tanque de azul", "balde de espuma", "cano comprido", "degrau molhado", "arco de pedra", "escovão gigante", "pilha de esponja", "poça azul"] },
    // 141: Estação do Oriente
    { id: 133, place: "Estação do Oriente", boss: 'carregador-de-desculpas', leve: true, sp: true, mundo: true, name: "A Mala Errada", unlock: 538, thief: 1.13, reward: 15630, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, de: "Escada da estação", ate: "Última plataforma",
      skin: {"granizo": "CHUVA DE MALA!", "pedHer": "MALA NELA!", "pedHim": "MALA NELE!"},
      obstacles: ["mala sem dono", "carrinho de bagagem", "escada de ferro", "banco da estação", "mochila gigante", "fila do táxi", "placa apagada", "guarda-chuva aberto"] },
    // 142: Oceanário
    { id: 134, place: "Oceanário", boss: 'tratador-de-peixe-palhaco', leve: true, sp: true, mundo: true, name: "O Peixe Viu Tudo", unlock: 542, thief: 1.13, reward: 19728, obstacle: 0.28, forks: [120, 260],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, de: "Entrada azul", ate: "Tanque grande",
      skin: {"pausa": "PSIU! O PEIXE VAI FALAR!", "forte": "O PEIXE FOI COMER!", "shhHer": "CHLEP! QUE BARULHO!", "shhHim": "BATEU NO VIDRO!"},
      obstacles: ["balde de ração", "piso molhado", "excursão parada", "banco redondo", "pinguim de pelúcia", "corda de fila", "carrinho de limpeza", "placa de silêncio"] },
    // 143: Ponte Comprida
    { id: 135, place: "Ponte Comprida", boss: 'engenheiro-de-maquete', leve: true, sp: true, mundo: true, name: "Dezessete Quilômetros de Fofoca", unlock: 546, thief: 1.13, reward: 23133, obstacle: 0.28, forks: [120, 260], sides: 3,
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bikes: 0.05, de: "Começo da ponte", ate: "Outra margem",
      skin: {"onda": "RAJADA!", "balHer": "O VENTO LEVOU ELA!", "balHim": "O VENTO LEVOU ELE!"},
      obstacles: ["cone de trânsito", "placa de vento", "gaivota folgada", "cabo de aço", "caixa de ferramentas", "bicicleta caída", "mureta", "chapéu voando"] },
    // 144: Marvila
    { id: 136, place: "Marvila", boss: 'leiloeiro-afobado', leve: true, sp: true, mundo: true, name: "O Armazém das Malas", unlock: 550, thief: 1.2, reward: 14236, obstacle: 0.28, forks: [120, 260],
      granizo: { cycle: 14, hail: 5, pelt: 0.35, stone: 3, guarda: 0.3 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Porta do armazém", ate: "Mezanino",
      skin: {"granizo": "CHUVA DE PACOTE!", "pedHer": "PACOTE NELA!", "pedHim": "PACOTE NELE!"},
      obstacles: ["pilha de malas", "martelo de leilão", "caixote de madeira", "escada de ferro", "cadeira dobrável", "empilhadeira parada", "tapete enrolado", "relógio de parede"] },
    // 145: Barreiro
    { id: 137, place: "Barreiro", boss: 'marujo-de-pedalinho', leve: true, sp: true, mundo: true, name: "O Barco das Seis", unlock: 554, thief: 1.13, reward: 12331, obstacle: 0.28, forks: [120, 260],
      samba: { base: 0.6, perLevel: 0.003, max: 0.9, combo: 10, speed: 0.008, pay: 0.05 }, de: "Cais de embarque", ate: "Proa do barco",
      skin: {"compasso": "NO BALANÇO!", "atravessou": "PERDEU O PASSO!"},
      obstacles: ["boia salva-vidas", "corda enrolada", "banco do barco", "tambor de ferro", "rádio ligado", "marmita aberta", "escadinha do cais", "balde de peixe"] },
    // 146: Alcochete
    { id: 138, place: "Alcochete", boss: 'observador-de-pombo', leve: true, sp: true, mundo: true, name: "Flamingo Não Fala", unlock: 558, thief: 1.13, reward: 18944, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Entrada das salinas", ate: "Ninho dos flamingos",
      skin: {"onda": "REVOADA!", "balHer": "OS FLAMINGOS EMPURRARAM ELA!", "balHim": "OS FLAMINGOS EMPURRARAM ELE!"},
      obstacles: ["monte de sal", "rodo de madeira", "flamingo parado", "passarela de tábua", "poça rasa", "carrinho de mão", "binóculo no tripé", "cesto de sal"] },
    // 147: Santa Apolônia
    { id: 139, place: "Santa Apolônia", boss: 'maquinista-de-brinquedo', leve: true, sp: true, mundo: true, name: "O Trem Para Paris", unlock: 562, thief: 1.21, reward: 18300, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Saguão", ate: "Plataforma do trem",
      skin: {"onda": "O TREM APITOU!", "balHer": "ABRAÇARAM ELA!", "balHim": "ABRAÇARAM ELE!"},
      obstacles: ["baú de viagem", "lenço de despedida", "carrinho de jornal", "relógio da estação", "escadinha do vagão", "buquê esquecido", "fila do embarque", "mala de chapéu"] },
    // 148: Achados e Perdidos
    { id: 140, place: "Achados e Perdidos", boss: 'atendente-de-outro-guiche', leve: true, sp: true, mundo: true, name: "Procura-se um Caio", unlock: 566, thief: 1.13, reward: 3312, obstacle: 0.28, forks: [120, 260],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, stairs: { from: 140, len: 120, thief: 0.7, base: 0.5, perLevel: 0.004, cap: 0.92 }, de: "Porta giratória", ate: "Arquivo do alto",
      skin: {"pausa": "SENHA 902! SILÊNCIO!", "forte": "HORA DO CAFÉ!", "shhHer": "ELA SUSPIROU!", "shhHim": "ELE GRITOU BINGO!"},
      obstacles: ["caixa de guarda-chuvas", "pilha de senhas", "escada de arquivo", "carimbo gigante", "cadeira de espera", "luva sem par", "ficheiro aberto", "urso empalhado"] },
    // 149: Aeroporto
    { id: 141, place: "Aeroporto", boss: 'piloto-de-simulador', leve: true, sp: true, mundo: true, name: "Raio X da Fofoca", unlock: 570, thief: 1.13, reward: 21735, obstacle: 0.28, forks: [120, 260],
      ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Raio X", ate: "Portão 90",
      skin: {"onda": "MUDOU O PORTÃO!", "balHer": "A MULTIDÃO LEVOU ELA!", "balHim": "A MULTIDÃO LEVOU ELE!"},
      obstacles: ["bandeja de raio X", "cinto no chão", "carrinho de mala", "fila do portão", "esteira rolante", "travesseiro de pescoço", "frasco gigante", "placa de portão"] },
    // 150: Pista do Aeroporto
    { id: 142, place: "Pista do Aeroporto", boss: 'comandante-sem-bagagem', leve: true, sp: true, mundo: true, name: "Última Chamada", unlock: 574, thief: 1.13, reward: 27257, obstacle: 0.28, forks: [120, 260],
      opera: { cycle: 22, loud: 14, base: 0.6, perLevel: 0.003, max: 0.92, shh: 3, him: 0.2 }, ondas: { cycle: 12, base: 0.5, perLevel: 0.003, max: 0.85, push: 6, him: 0.5 }, bandeja: { max: 6, min: 0.5 }, caio: { segura: 0.35 }, de: "Portão da pista", ate: "Escada do avião",
      skin: {"pausa": "A TORRE ESTÁ FALANDO!", "forte": "PISTA LIVRE!", "shhHer": "A TORRE OUVIU ELA!", "shhHim": "ELE DISSE CÂMBIO!", "onda": "HÉLICE LIGADA!", "balHer": "A HÉLICE SOPROU ELA!", "balHim": "A HÉLICE SOPROU ELE!"},
      obstacles: ["cone da pista", "carrinho de bagagem", "escada do avião", "mala da Diretoria", "biruta caída", "mangueira enrolada", "luz da pista", "calço de roda"] },
    // @@STAGES
  ];
  var GERAL_XP = 0.25; // Seu Geraldo's wins barely level the bancária, so her later goals keep their length
  function geralItem(s) { var g = stage(s).geral; return !g ? '' : CHASERS[s.run.chaser].boss ? 'a bandeira' : g.item; }
  function haggleChance(s) { var h = stage(s).shop.haggle; return Math.min(h.max, h.base + (s.run.level - 1) * h.perLevel) + fase(s, 'pechincha', 0) + fase(s, 'serie', 0) + topFx(s, 'labia', 0) + roupaFx(s, 'rSerie'); }
  function shopLimit(s) { var sh = stage(s).shop; return sh ? sh.limit + fase(s, 'prazo', 0) : 0; }
  function shopDoor(s) { var sh = stage(s).shop; return sh.run * Math.min(sh.items.length, s.run.door + 1) / sh.items.length; }
  function trainLimit(s) { var st = stage(s), c = CHASERS[s.run.chaser]; return st.train ? st.train.limit + (c && c.trainBonus || 0) + fase(s, 'prazo', 0) + topFx(s, 'folga', 0) : 0; }
  function stairsFactor(s, st) { var k = st.stairs; return Math.min(k.cap, k.base + (s.run.level - 1) * k.perLevel + (has(s, 'garrafa') ? GEAR.garrafa.stairs : 0) + fase(s, 'degrau', 0)); }
  function lvlChance(s, o, key) { return Math.min(o.max, o.base + (s.run.level - 1) * o.perLevel + fase(s, key, 0)); }
  function operaQuiet(s) { var o = stage(s).opera; return !!o && ((s.run.clock || 0) % o.cycle) >= o.loud; }
  var BIKE = { her: 0.55, win: 8, lose: 6 };
  var BLOCO = { right: 0.45, medal: 0.7, lose: 6, confetti: 3, apito: 3 };
  function novelaOn(s) { var n = stage(s).novela; return !!n && ((s.run.clock || 0) % n.cycle) < n.show; }
  function stage(s) { return STAGES[s.run.stage] || STAGES[0]; }
  function unlockedStages(s) { return STAGES.filter(function (g) { return phaseUnlocked(s, phaseOf(1, g.id)); }); }
  function setStage(s, id) {
    if (!STAGES[id] || !phaseUnlocked(s, phaseOf(1, id))) return false;
    if (s.run.stage === id) return true;
    s.run.stage = id;
    if (s.area === 1 && !s.run.stun) startRun(s);
    spSync(s);
    return true;
  }
  // December pack (Centro only): Panetone gives pique, the fan halves recovery. (The Protetor moved to every area.)
  var DEZ = { panetone: { cost: 150, pique: 120 }, protetor: PROTETOR, leque: { cost: 3000, stunSec: 4 } };
  // Centro items (owner, 2 Dec). Medalha de Nossa Senhora Aparecida: in the crowd she picks the right side more often
  // (the true story: "Deus me ajudou a escolher ir para a direita"). Spray de pimenta: once per chase, when she gets
  // within 8 m, half the time she sprays, he sneezes and drops the bag (comic, no injury shown).
  var CENTRO = { medalha: { cost: 2000, forkRight: 0.8 }, spray: { cost: 12000, near: 8, chance: 0.5 } };

  function newRun() {
    return { level: 1, xp: 0, shoes: 0, escapes: 0, caught: 0, dist: 0, gap: RUN.startGap, chaser: 'trombadao', meter: 0, bossWins: 0, stun: 0, fan: 0, phase: 'chase', ret: 0, fork: 0, forkN: 0, stage: 0, medal: 0, spray: 0, sprayed: 0, clock: 0, t: 0, aud: 0, byStage: {}, onTime: 0, topWins: 0, byBoss: {}, combo: 0, tray: 0, mood: 0, pg: 0, sa1: 0, sa2: 0, sa3: 0, sa4: 0, mk1: 0, mk2: 0, mk3: 0, ma1: 0, roupa: '' };
  }
  function runXpToNext(level) { return Math.round(40 * Math.pow(level, 2.1)); }
  function runSpeed(s) { return RUN.heroSpd * (1 + SHOES[s.run.shoes].spd + (snackFx(s).spd || 0) + (has(s, 'xuxinha') ? GEAR.xuxinha.spd : 0) + fase(s, 'vel', 0) + topFx(s, 'passo', 0) + lookFx(s, 'spd')) * (1 + (s.run.level - 1) * RUN.heroLvl); }
  function thiefSpeed(s) { return RUN.thiefSpd * CHASERS[s.run.chaser].spd * stage(s).thief * (1 + (s.run.level - 1) * RUN.thiefLvl); }
  function dodgeChance(s) {
    var d = Math.min(0.92, 0.6 + (s.run.level - 1) * 0.01 + SHOES[s.run.shoes].dodge + (snackFx(s).dodge || 0) + lookFx(s, 'dodge'));
    return s.sun > 0 ? Math.min(0.95, d + PROTETOR.dodge) : d;
  }
  function ouvidorOpen(s) { return s.bossWins > 0; } // phase 3 (Centro) opens with the 1st Arrastão won

  function startRun(s) {
    var r = s.run;
    r.dist = 0; r.gap = RUN.startGap - (has(s, 'relogio') ? GEAR.relogio.start : 0); r.phase = 'chase'; r.ret = 0; r.fork = 0; r.forkN = 0; r.sprayed = 0; r.t = 0; r.door = 0; r.beat = 0;
    r.chaser = r.meter >= RUN.bossEvery && !stage(s).karaoke && !stage(s).shop ? (stage(s).boss || 'rei-ouvidor') : (stage(s).foe || 'trombadao');
    if (stage(s).karaoke) { r.mood = 50; r.meter = 0; }
    r.tray = stage(s).bandeja ? stage(s).bandeja.max : 0;
    event(s, CHASERS[r.chaser].boss ? 'runBoss' : 'alert', r.chaser);
  }

  // Karaoke night (owner, 2 Dec). Skill = chance a request, duet or the crowd goes her way.
  function karaokeSkill(s) { return Math.min(0.9, 0.5 + (s.run.level - 1) * 0.006 + fase(s, 'voz', 0) + topFx(s, 'gogo', 0)); }
  function karaokeTick(s) {
    var r = s.run, k = stage(s).karaoke, st = stage(s), c = CHASERS[r.chaser];
    if (r.phase === 'return') { // applause: the song is over, the cachê is counted
      r.ret -= 1;
      if (r.ret > 0) return;
      var xp = Math.round(c.xp * st.reward * (1 + (r.level - 1) * 0.08));
      var grana = Math.round(c.grana * st.reward * (1 + (r.level - 1) * 0.06) * (0.8 + rand(s) * 0.4) * (k.min + k.span * r.mood / 100) * (r.combo >= k.comboFrom ? 1 + k.comboBonus : 1) * (1 + fase(s, 'premio', 0)) * (1 + topFx(s, 'ouro', 0)) * (1 + lookFx(s, 'grana')) * (1 + lookFx(s, 'premio')));
      r.byStage[st.id] = (r.byStage[st.id] || 0) + 1;
      s.grana += grana; s.totalGrana += grana; r.escapes += 1;
      s.lastLoot = 'Música cantada! A plateia aplaudiu (' + Math.round(r.mood) + '%) e o cachê foi de ' + grana + ' grana';
      event(s, 'escape', { grana: grana });
      r.xp += xp;
      while (r.xp >= runXpToNext(r.level)) { r.xp -= runXpToNext(r.level); r.level += 1; event(s, 'runLevel', r.level); }
      startRun(s);
      return;
    }
    if (rand(s) < k.rate) {
      var sk = karaokeSkill(s), roll = rand(s), kind, ok, lost = 0;
      if (roll < 0.3) { kind = 'pedido'; ok = rand(s) < sk; r.mood += ok ? 8 : -6; if (ok) r.combo += 1; else r.combo = 0; }
      else if (roll < 0.5) { kind = 'vez'; ok = rand(s) < sk - 0.1; r.mood += ok ? 10 : -4; if (ok) r.combo += 1; else { r.combo = 0; r.t += 4; } }
      else if (roll < 0.62) { kind = 'drink'; ok = rand(s) < 0.5; r.t += 3; if (ok) r.mood += 4; }
      // owner 4 Dec: in the middle of the song she knocks over the chopp of the front table and pays for a new one
      else if (roll < 0.7) { kind = 'chopp'; ok = rand(s) < 0.4 + sk * 0.4; if (!ok) { lost = Math.min(s.grana, Math.round(c.grana * st.reward * (1 + (r.level - 1) * 0.06) * (k.chopp || 0.25))); s.grana -= lost; } }
      else { kind = 'galera'; ok = rand(s) < sk; r.mood += ok ? 10 : -12; if (ok) r.combo += 1; else r.combo = 0; }
      r.mood = Math.max(0, Math.min(100, r.mood));
      event(s, 'kev', { k: kind, ok: ok, lost: lost });
    }
    if (r.t >= k.song) {
      if (r.mood > k.boo) { r.phase = 'return'; r.ret = k.ret; event(s, 'cantou'); }
      else { // booed off the stage
        r.caught += 1; r.stun = k.stunSec; r.combo = 0;
        s.lastLoot = 'A plateia vaiou! Rosângela desce do palco e tenta outra música.';
        event(s, 'caught');
      }
    }
  }

  // Central do Brasil (owner, 3 Dec): no thief here. She runs along the platform and then squeezes into the packed car.
  // Boarding before the whistle pays full and counts for the phase; after it, the next train pays only part.
  function squeezeChance(s) { var q = stage(s).train.squeeze; return Math.min(q.max, q.base + (s.run.level - 1) * q.perLevel); }
  function trainTick(s) {
    var r = s.run, st = stage(s), tr = st.train, c = CHASERS[r.chaser];
    if (r.phase === 'return') { // inside the car, the doors closed behind her
      r.ret -= 1;
      if (r.ret > 0) return;
      var xp = Math.round(c.xp * st.reward * (1 + (r.level - 1) * 0.08));
      var grana = Math.round(c.grana * st.reward * (1 + (r.level - 1) * 0.06) * (0.8 + rand(s) * 0.4) * (1 + fase(s, 'premio', 0)) * (1 + topFx(s, 'ouro', 0)) * (1 + lookFx(s, 'grana')) * (1 + lookFx(s, 'premio')));
      var late = r.t > trainLimit(s);
      if (late) grana = Math.round(grana * fase(s, 'atraso', tr.late)); else r.onTime += 1;
      event(s, 'trem', late ? 'late' : 'ok');
      r.byStage[st.id] = (r.byStage[st.id] || 0) + 1;
      s.grana += grana; s.totalGrana += grana; r.escapes += 1;
      if (c.boss) { r.byBoss[r.chaser] = (r.byBoss[r.chaser] || 0) + 1; r.meter = 0; event(s, 'runBossWin', r.chaser); }
      else r.meter = Math.min(RUN.bossEvery, r.meter + 1);
      s.lastLoot = (late ? 'Pegou o trem seguinte, atrasada' : 'Entrou no trem antes do apito') + ' · +' + grana + ' grana';
      event(s, 'escape', { grana: grana });
      r.xp += xp;
      while (r.xp >= runXpToNext(r.level)) { r.xp -= runXpToNext(r.level); r.level += 1; event(s, 'runLevel', r.level); }
      startRun(s);
      return;
    }
    if (r.t === trainLimit(s) + 1) event(s, 'partiu');
    if (!r.door) { // running along the platform
      r.dist += runSpeed(s);
      if (rand(s) < st.obstacle) {
        var ob = st.obstacles[Math.floor(rand(s) * st.obstacles.length)];
        if (rand(s) < dodgeChance(s)) s.lastRun = { kind: 'dodge', what: ob };
        else { r.dist = Math.max(0, r.dist - RUN.trip * 2 * tripMult(s, st) * (has(s, 'joelheira') ? GEAR.joelheira.trip : 1) * fase(s, 'tombo', 1)); s.lastRun = { kind: 'trip', what: ob }; }
      }
      if (r.dist >= tr.run) { r.dist = tr.run; r.door = 1; event(s, 'porta'); }
    } else if (rand(s) < squeezeChance(s)) {
      r.phase = 'return'; r.ret = tr.ret; event(s, 'entrou');
    } else event(s, 'aperto');
  }

  function shopTick(s) {
    var r = s.run, st = stage(s), sh = st.shop, c = CHASERS[r.chaser];
    if (r.phase === 'return') { // list done, she takes the bags home
      r.ret -= 1;
      if (r.ret > 0) return;
      var xp = Math.round(c.xp * st.reward * (1 + (r.level - 1) * 0.08) * (sh.gym ? GERAL_XP : 1)); // like the Geral: an added phase barely levels her, so later goals keep their length
      var grana = Math.round(c.grana * st.reward * (1 + (r.level - 1) * 0.06) * (0.8 + rand(s) * 0.4) * (1 + fase(s, 'premio', 0)) * (1 + topFx(s, 'ouro', 0)) * (1 + lookFx(s, 'grana')) * (1 + lookFx(s, 'premio')) * (1 + roupaFx(s, 'rBonus')));
      var late = r.t > shopLimit(s);
      if (late) grana = Math.round(grana * fase(s, 'atraso', sh.late));
      event(s, 'compras', late ? 'late' : 'ok');
      r.byStage[st.id] = (r.byStage[st.id] || 0) + 1;
      s.grana += grana; s.totalGrana += grana; r.escapes += 1;
      s.lastLoot = (sh.gym ? (late ? 'Treino fechado com o sol já fritando' : 'Treino completo antes de o sol esquentar') : sh.hunt ? (late ? 'Coleção completa, com as portas descendo' : 'Coleção completa antes de o Saara baixar as portas') : late ? 'Lista fechada com as portas descendo' : 'Lista fechada antes de o Saara baixar as portas') + ' · +' + grana + ' grana';
      event(s, 'escape', { grana: grana });
      r.xp += xp;
      while (r.xp >= runXpToNext(r.level)) { r.xp -= runXpToNext(r.level); r.level += 1; event(s, 'runLevel', r.level); }
      startRun(s);
      return;
    }
    if (r.t === shopLimit(s) + 1) event(s, 'fecha');
    var door = shopDoor(s);
    if (r.dist < door) { // walking to the next store
      r.dist += runSpeed(s);
      if (rand(s) < st.obstacle) {
        var ob = st.obstacles[Math.floor(rand(s) * st.obstacles.length)];
        if (rand(s) < dodgeChance(s)) s.lastRun = { kind: 'dodge', what: ob };
        else { r.dist = Math.max(0, r.dist - RUN.trip * 2 * tripMult(s, st) * (has(s, 'joelheira') ? GEAR.joelheira.trip : 1) * fase(s, 'tombo', 1)); s.lastRun = { kind: 'trip', what: ob }; }
      }
      if (r.dist >= door) { r.dist = door; event(s, 'loja', r.door); }
    } else if (rand(s) < haggleChance(s)) {
      event(s, 'comprou', r.door);
      r.door += 1;
      if (r.door >= sh.items.length) { r.phase = 'return'; r.ret = sh.ret - fase(s, 'volta', 0); }
    } else event(s, 'pechincha');
  }

  function runTick(s) {
    var r = s.run, c = CHASERS[r.chaser], st = stage(s);
    r.clock = ((r.clock || 0) + 1) % 3600;
    if (st.novela) { var nc = r.clock % st.novela.cycle; if (nc === 0) event(s, 'novela'); else if (nc === st.novela.show) event(s, 'intervalo'); }
    if (r.stun > 0) { r.stun -= 1; if (st.live) r.aud = Math.max(0, r.aud - st.live.decay); if (r.stun === 0) startRun(s); return; }
    if (!((st.train || st.shop) && r.phase === 'return')) r.t += 1; // inside the train the whistle no longer matters
    if (st.karaoke) { karaokeTick(s); return; }
    if (st.train) { trainTick(s); return; }
    if (st.shop) { shopTick(s); return; }

    if (r.phase === 'return') { // back to the restaurant, the doormen right behind her
      r.ret -= 1;
      if (r.ret > 0) return;
      var xp = Math.round(c.xp * st.reward * (1 + (r.level - 1) * 0.08) * (st.geral ? GERAL_XP : st.leve ? 0.05 : 1));
      var grana = Math.round(c.grana * st.reward * (1 + (r.level - 1) * 0.06) * (0.8 + rand(s) * 0.4) * (1 + fase(s, 'premio', 0)) * (1 + topFx(s, 'ouro', 0)) * (1 + lookFx(s, 'grana')) * (1 + lookFx(s, 'premio')));
      if (st.live) { grana = Math.round(grana * (1 + r.aud / 100)); if (r.aud >= 100) { r.topWins += 1; r.aud = st.live.reset; event(s, 'topo'); } }
      if (st.samba) grana = Math.round(grana * (1 + st.samba.pay * (r.beat || 0)));
      if (st.bandeja) { var bm = fase(s, 'borda', st.bandeja.min); grana = Math.round(grana * (bm + (1 - bm) * Math.max(0, r.tray) / st.bandeja.max)); }
      r.byStage[st.id] = (r.byStage[st.id] || 0) + 1;
      s.grana += grana; s.totalGrana += grana; r.escapes += 1;
      if (c.boss) { if (r.chaser === 'rei-ouvidor') r.bossWins += 1; else r.byBoss[r.chaser] = (r.byBoss[r.chaser] || 0) + 1; r.meter = 0; event(s, 'runBossWin', r.chaser); }
      else r.meter = Math.min(RUN.bossEvery, r.meter + 1);
      s.lastLoot = st.kart ? 'Bandeirada! Ganhou do ' + c.name + ' e a conta é dele · +' + grana + ' grana' : st.geral ? (c.boss ? 'Butico devolveu a bandeira e ainda apertou a mão do Seu Geraldo · +' : 'Seu Geraldo recuperou ' + st.geral.item + '! Urubu FC, minha vida · +') + grana + ' grana' : st.garcom ? 'Conta cobrada! O ' + c.name + ' pagou tudo e ainda deixou gorjeta · +' + grana + ' grana' : 'Bolsa recuperada! ' + (c.boss && st.id ? (c.fem ? 'A ' : 'O ') + c.name + ' se rendeu' : soltoTxt(st.id, c)) + ' · +' + grana + ' grana';
      event(s, 'escape', { grana: grana });
      r.xp += xp;
      while (r.xp >= runXpToNext(r.level)) { r.xp -= runXpToNext(r.level); r.level += 1; event(s, 'runLevel', r.level); }
      startRun(s);
      return;
    }

    var v = runSpeed(s), t = thiefSpeed(s), op = st.opera, quiet = operaQuiet(s);
    if (op) {
      var oc = r.clock % op.cycle;
      if (oc === op.loud) event(s, 'pausa'); else if (oc === 0) event(s, 'forte');
      if (quiet) { // the orchestra stops: so does everybody
        v = 0; t = 0;
        if (r.gap > 0 && rand(s) >= lvlChance(s, op, 'silencio')) { r.gap += op.shh * fase(s, 'shh', 1); event(s, 'shh', 'her'); }
        if (r.gap > 0 && rand(s) < op.him) { r.gap -= op.shh; event(s, 'shh', 'him'); }
      }
    }
    if (st.samba) {
      if (rand(s) < lvlChance(s, st.samba, 'batida')) { r.beat = Math.min(st.samba.combo, (r.beat || 0) + 1); if (r.beat === st.samba.combo && (r.clock % 7) === 0) event(s, 'compasso'); }
      else { if (r.beat >= 5) event(s, 'atravessou'); r.beat = 0; }
      v *= 1 + st.samba.speed * (r.beat || 0);
    }
    if (st.ondas && r.clock % st.ondas.cycle === 0) {
      var on = st.ondas;
      event(s, 'onda');
      if (r.gap > 0 && rand(s) >= lvlChance(s, on, 'equilibrio')) { r.gap += on.push; event(s, 'balanco', 'her'); }
      if (r.gap > 0 && rand(s) < on.him) { r.gap -= on.push; event(s, 'balanco', 'him'); }
    }
    if (st.stairs) { var sk = st.stairs, on = r.dist >= sk.from && r.dist < sk.from + sk.len; if (on) { v *= stairsFactor(s, st); t *= sk.thief * (c.tired || 1); } if (r.dist < sk.from && r.dist + v >= sk.from) event(s, 'escada'); }
    var kt = st.kart;
    if (kt) { // 50, 24 Horas de Kart: night falls, karts spin, both pit, and close behind him she gets the slipstream
      var kc = r.clock % kt.night.cycle, dark = kc >= kt.night.cycle - kt.night.dark;
      if (kc === kt.night.cycle - kt.night.dark) event(s, 'noite'); else if (kc === 0) event(s, 'dia');
      if (dark && rand(s) < kt.night.spin * fase(s, 'farol', 1)) { r.gap += kt.spin; event(s, 'rodou', 'her'); }
      if (dark && r.gap > 0 && rand(s) < kt.night.spin * kt.night.him) { r.gap -= kt.spin; event(s, 'rodou', 'him'); }
      if (rand(s) < kt.pit) { if (rand(s) < fase(s, 'box', kt.pitHer)) { r.gap -= kt.pitWin; event(s, 'box', 'her'); } else { r.gap += kt.pitLose; event(s, 'box', 'him'); } }
      if (r.gap > 0 && r.gap < kt.vacuo.near) { v *= 1 + kt.vacuo.boost; if (r.clock % 9 === 0) event(s, 'vacuo'); }
    }
    r.dist += v;
    r.gap += quiet ? 0 : (t - v) + (rand(s) - 0.5) * RUN.noise;
    var forkAt = st.forks[r.forkN];
    if (!quiet && forkAt != null && r.dist >= forkAt) { // a crowd: she can't see him and must pick a side
      r.forkN += 1;
      if (st.sides === 3) { // the bloco: left, middle or right, and the confetti makes it harder
        var ok3 = rand(s) < (r.medal ? BLOCO.medal : BLOCO.right), side = Math.floor(rand(s) * 3);
        if (ok3) { r.fork = 1; r.gap -= RUN.forkWin; } else { r.fork = 2; r.gap += BLOCO.lose; }
        event(s, 'fork3', { ok: ok3, side: side, medal: !!r.medal });
      } else if (rand(s) < (r.medal ? CENTRO.medalha.forkRight : RUN.forkRight)) { r.fork = 1; r.gap -= RUN.forkWin; if (st.live) r.aud = Math.min(100, r.aud + st.live.fork + (fase(s, 'corta', 1) < 1 ? 4 : 0)); event(s, 'fork', r.medal ? 'medal' : 'right'); }
      else { r.fork = 2; r.gap += RUN.forkLose; event(s, 'fork', 'left'); }
    } else if (!quiet && rand(s) < (st.novela ? (novelaOn(s) ? st.novela.calm : st.novela.rush) : st.obstacle)) {
      var ob = st.obstacles[Math.floor(rand(s) * st.obstacles.length)];
      if (rand(s) < dodgeChance(s)) { s.lastRun = { kind: 'dodge', what: ob }; if (st.live) r.aud = Math.min(100, r.aud + st.live.dodge + fase(s, 'ibope', 0)); }
      else { r.gap += RUN.trip * tripMult(s, st) * (has(s, 'joelheira') ? GEAR.joelheira.trip : 1) * fase(s, 'tombo', 1) * (1 + rand(s)); s.lastRun = { kind: 'trip', what: ob }; if (st.live) r.aud = Math.max(0, r.aud - st.live.trip); if (st.bandeja && r.tray > 0) { if (st.caio && rand(s) < st.caio.segura) event(s, 'caioSegura'); else { r.tray -= 1; event(s, 'derruba', r.tray); } } }
      var gc = snackFx(s).garcom;
      if (gc && r.gap > 0 && rand(s) < gc) { r.gap -= RUN.trip; event(s, 'garcom'); } // a friendly waiter trips the thief
    }
    if (c.cut && r.gap > 0 && rand(s) < c.cut * fase(s, 'corta', 1)) { r.aud = Math.max(0, r.aud - 8); event(s, 'corta'); } // the director shouts "Corta!"
    if (c.gentil && r.gap > 0 && rand(s) < c.gentil) { r.gap = Math.max(0.1, r.gap - 4); event(s, 'gentil'); } // Butico stops to be polite
    if (st.granizo) { // hail over Cinelândia: during the downpour a stone may hit her or him
      var gz = st.granizo, cg = r.clock % gz.cycle;
      if (cg === 0) event(s, 'granizo');
      if (cg < gz.hail && r.gap > 0 && rand(s) < gz.pelt) {
        if (rand(s) < fase(s, 'her', has(s, 'guarda') ? gz.guarda : 0.5)) { r.gap += gz.stone; event(s, 'pedrada', 'her'); } else { r.gap -= gz.stone; event(s, 'pedrada', 'him'); }
      }
    }
    if (st.caio && st.caio.ajuda && r.gap > 0 && rand(s) < st.caio.ajuda) { r.gap = Math.max(0.1, r.gap - st.caio.pull); event(s, 'caio'); } // 48: Caio closes the alley
    if (st.slip && r.gap > 0 && rand(s) < st.slip + fase(s, 'escorrega', 0)) { r.gap -= RUN.trip; event(s, 'slip'); } // rain: the thief slips too
    if (st.confetti && rand(s) < st.confetti * fase(s, 'confete', 1)) { r.gap += BLOCO.confetti; event(s, 'confete'); } // a confetti cloud hides him
    if (st.apito && r.gap > 0 && rand(s) < st.apito + fase(s, 'apito', 0)) { r.gap -= BLOCO.apito; event(s, 'apito'); } // the mestre de bateria points
    if (st.bikes && rand(s) < st.bikes) { // a bike-share station on the street: who grabs it first?
      if (rand(s) < fase(s, 'bicicleta', BIKE.her)) { r.gap -= BIKE.win + fase(s, 'pedalada', 0); event(s, 'bike', 'her'); } else { r.gap += BIKE.lose; event(s, 'bike', 'him'); }
    }
    if (has(s, 'megafone') && r.gap > 0 && rand(s) < GEAR.megafone.chance) { r.gap -= GEAR.megafone.pull; event(s, 'povo'); } // the crowd helps
    if (r.spray && !r.sprayed && r.gap > 0 && r.gap <= CENTRO.spray.near) { // close enough for the pepper spray
      r.sprayed = 1;
      if (rand(s) < CENTRO.spray.chance) { r.gap = 0; event(s, 'spray'); }
    }
    if (r.gap <= 0) { // she reaches him and grabs the bag back
      r.gap = 0; r.phase = 'return'; r.ret = snackFx(s).ret || RUN.returnSec;
      if (has(s, 'bilhete')) { if (rand(s) < GEAR.bilhete.fail) event(s, 'bilheteFail'); else r.ret = Math.max(1, r.ret - GEAR.bilhete.ret); }
      s.lastLoot = st.kart ? 'Ultrapassou o ' + c.name + '! Agora é segurar até a bandeirada...' : st.geral ? 'Seu Geraldo alcançou e pegou ' + geralItem(s) + '! Agora é voltar pro lugar...' : st.garcom ? 'Pegou o caloteiro! Agora é só levar a conta de volta pro balcão...' : 'Pegou a bolsa de volta! ' + scene(st.id).pegou;
      event(s, 'grab');
    } else if (r.gap >= loseAt(s) || r.dist >= RUN.length) { // he vanished in the crowd; nothing lost but time
      r.caught += 1; r.stun = r.fan ? DEZ.leque.stunSec : RUN.stunSec;
      r.meter = Math.max(0, r.meter - 3);
      if (st.live) r.aud = Math.max(0, r.aud - st.live.caught);
      s.lastLoot = st.kart ? 'O ' + c.name + ' abriu vantagem e levou a volta! A Rosângela ' + scene(st.id).retry + ' e tenta de novo.' : st.geral ? 'O ' + c.name + ' sumiu no mar de gente com ' + geralItem(s) + '! Seu Geraldo respira e tenta de novo.' : st.garcom ? 'O ' + c.name + ' sumiu na multidão (' + st.name + ')! Zeca volta ao bar e tenta de novo.' : (c.fem ? 'A ' : 'O ') + c.name + ' sumiu na multidão (' + st.name + ')! A Rosângela ' + scene(st.id).retry + ' e tenta de novo.';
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
    'rojao': ['Alerta do Plantão: rojão desgovernado na areia! Fogos é com profissional, minha gente!', 'O foguete errou o céu e escolheu a orla. KABUM!'],
    'cercadinho': ['Cercadinho VIP na areia pública? O Quiosqueiro jura que o metro quadrado subiu na virada!', 'Reserva seu lugar na areia! Pagamento adiantado, vista para as costas de alguém.'],
    'espumante': ['PLOC! O Estourador de Espumante abriu a garrafa três horas antes da virada!', 'Cuidado com a rolha, minha gente: aponta pro mar, nunca pro povo!'],
    'tio-selfie': ['O Tio do Pau de Selfie quer filmar os fogos... na frente de todo mundo!', 'Dica do Plantão: na multidão, celular bem guardado e bastão baixo!'],
    'sete-ondas': ['Já está na quarta onda e não olha pra trás! Sai da frente do Pulador das Sete Ondas!', 'Dica do Plantão: mar à noite pede cuidado, pula as ondas só no rasinho!'],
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
    escape: ['Os porteiros seguraram o gatuno! Alguém chama a polícia!', 'Bolsa recuperada! E o restaurante descobriu que ela não saiu sem pagar!', 'O 13º da Rosângela está salvo! Feliz Natal, Trombadão... na delegacia!', 'Bolinha, filma os porteiros segurando o ladrão! Que coincidência a câmera estar aqui, né?'],
    stage20: ['Orla do Leme! A Rosângela chegou nos aparelhos e prometeu: hoje é só uma série. Mentira, são quatro!', 'Plantão Sangue na areia: bancária troca o crachá pela barra fixa!'],
    stage0: ['Hora do almoço no Ouvidor! Restaurante lotado, e tem gente de olho na bolsa da bancária!'],
    stage1: ['Liquidação de Natal no Centro! Sacola pra todo lado, Papai Noel de loja e fila do presente. E o Trombadão no meio!', 'Plantão Sangue na Liquidação de Natal! O 13º caiu e a Rua do Ouvidor virou um formigueiro!'],
    stage2: ['TORÓ DE VERÃO no Centro! Céu preto às quatro da tarde, poça em toda esquina... e a perseguição continua!', 'Olha o guarda-chuva! Dez reais! O Centro inteiro correndo da chuva, menos a Rosângela!'],
    stage3: ['Sexta à noite no Ouvidor! Mesa na calçada, roda de samba e a turma saindo do trabalho. Perfeito pro Trombadão sumir!', 'Sextou no Centro! E o Plantão Sangue está ao vivo da Rua do Ouvidor!'],
    stage4: ['Último capítulo da novela das nove! O Centro inteiro parou na frente da TV do bar... menos o Trombadão!', 'Plantão Sangue interrompe a novela? Nunca! Só no intervalo, minha gente!'],
    stage17: ['Direto da rampa do Maracanã: Seu Geraldo, doente pelo Urubu FC, e o cambista com o ingresso dele!', 'Dia de clássico! Urubu FC contra Bacalhau FC, bilheteria lotada e cambista solto na rampa!'],
    stage18: ['Na Geral, quarenta graus e pancada de chuva no mesmo tempo! E levaram o radinho do Seu Geraldo!', 'Plantão Sangue na Geral: o corneteiro fugiu com um radinho. O jogo continua, o desespero também!'],
    stage19: ['A bola caiu na Geral e virou pelada! Seu Geraldo atrás do Perna de Pau!', 'Plantão direto do escanteio: bola sumida, papel picado e Geral em festa!'],
    runBoss17: ['É ELE! Butico, o Bacalhau mais forte do Rio, pega a bandeira do Urubu... e pede licença!', 'Butico na área: marrento, bombado e educadíssimo. "Com todo respeito, essa bandeira vem comigo."'],
    runBoss18: ['Butico apareceu sem camisa de chuva e com muita classe: levou a bandeira e desejou boa tarde!', '"Seu Geraldo, nada pessoal. É que o Urubu merece menos." Butico, sempre um cavalheiro.'],
    runBoss19: ['No meio da pelada, Butico faz três embaixadinhas, cumprimenta a todos e some com a bandeira!', 'Butico: bíceps de aço, modos de lorde. E a bandeira do Seu Geraldo debaixo do braço!'],
    runBossWin17: ['Butico entrega a bandeira, aperta a mão e promete revanche. Que cavalheiro, minha gente!'],
    runBossWin18: ['"Mereceu, Seu Geraldo." Butico devolve a bandeira dobradinha. A Geral aplaude os dois!'],
    runBossWin19: ['Butico perdeu a disputa, mas não a pose: devolveu a bandeira e ainda ofereceu um mate!'],
    alertM: ['Pega! Levaram coisa do Seu Geraldo no meio da Geral!', 'Seu Geraldo largou o biscoito e saiu correndo. É coisa séria!'],
    escapeM: ['Recuperado! Seu Geraldo volta pro lugar dele e o Urubu agradece.'],
    grabM: ['Alcançou! Seu Geraldo corre mais que muito ponta do Urubu FC!'],
    porteirosM: ['A Geral inteira abre caminho: deixa o homem passar!'],
    caughtM: ['Sumiu no mar de gente! Seu Geraldo culpa o juiz.', 'Perdeu de vista! "É roubado!", grita Seu Geraldo.'],
    forkRightM: ['Direita! Seu Geraldo conhece cada degrau desse cimento!'],
    forkLeftM: ['Esquerda... era a torcida do Bacalhau FC. Climão!'],
    runLevelM: ['Seu Geraldo subiu de nível: agora é geraldino de carteirinha!'],
    gentil: ['"Primeiro a senhora." Butico para no meio da fuga pra dar passagem!', 'Butico para pra devolver um chinelo perdido. Educação em primeiro lugar!', '"Mil perdões pelo esbarrão!" Butico volta pra pedir desculpa.'],
    copos: ['Choveu copo na Geral depois do gol perdido! Abaixa, Seu Geraldo!', 'Copo voador! A Geral protesta do jeito dela.'],
    stage5: ['Bloco no Ouvidor! Confete, serpentina e um Trombadão fantasiado no meio dos foliões!', 'O bloco saiu e a Rosângela também: atrás do ladrão, no ritmo da bateria!'],
    runBoss7: ['URGENTE! O Rei do Flanelão em pessoa levou a bolsa e subiu a escadaria cobrando vaga de todo mundo!', 'O Rei do Flanelão atacou na Lapa! Coroa de tampinha e colete laranja: ele não vai longe... ou vai?'],
    runBoss8: ['URGENTE! SuperDemora está segurando a porta do trem: 15 segundos a mais pra entrar!', 'SuperDemora na Central! O herói que sempre chega depois do horário atrasou o trem de novo!'],
    runBoss9: ['URGENTE! O Diretor Corta-Já interrompeu a transmissão e levou a bolsa no meio do jornal!', 'Silêncio no estúdio! O Diretor Corta-Já grita "corta" até na hora de roubar bolsa!'],
    runBossWin7: ['O Rei do Flanelão perdeu o fôlego no degrau 150 e a bolsa voltou! A Lapa aplaude de pé!', 'Flanelão preso na escadaria! Sem fôlego, sem vaga, sem coroa!'],
    runBossWin8: ['A Rosângela entrou e o SuperDemora ficou na plataforma esperando o próximo trem!', 'Prêmio de chefe! O SuperDemora chegou atrasado até pra fechar a porta!'],
    runBossWin9: ['O Diretor Corta-Já recebeu o último corte da carreira: a bolsa voltou para a Rosângela!', 'Corta! Gravou! A bolsa voltou e o Diretor foi pra escanteio!'],
    corta: ['CORTA! A audiência despencou no meio da perseguição!', 'O Diretor gritou corta e metade do Brasil trocou de canal!'],
    stage7: ['Escadaria Colorida na Lapa! Cento e cinquenta degraus de azulejo e o Trombadão correndo escada acima. Quem tem fôlego, chega!', 'Plantão Sangue na Lapa! Música, artista de rua e uma bancária subindo degrau por degrau!'],
    stage8: ['Central do Brasil, seis da tarde! O trem sai em 25 segundos e a Rosângela corre pra não perder!', 'Hora do rush na Central! Catraca, fila e um vagão onde não cabe nem pensamento!'],
    trainGo: ['Lá vem o trem! Corre, Rosângela, que o próximo é só Deus sabe quando!', 'Plataforma lotada e o trem encostando! Perna pra que te quero!'],
    porta: ['Chegou na porta! Agora é encolher a barriga e pedir licença!', 'O vagão está abarrotado, mas brasileiro sempre dá um jeitinho!'],
    partiu: ['O trem partiu sem ela! Já vem outro, mas o prêmio cai!', 'Apito, porta fechada e tchau! Rosângela espera o próximo.'],
    stage10: ['Karaokê na Lapa! A Rosângela pegou o microfone e a plateia já está pedindo música!', 'Plantão Sangue na Lapa: karaokê lotado, fila do drink e o microfone na mão da bancária!'],
    kPedidoOk: ['Pediram "Evidências" e a Rosângela sabia a letra inteira! A casa cantou junto!', 'Pedido atendido! A bancária mandou o refrão sem olhar o telão!'],
    kPedidoFail: ['Pediram uma música que a Rosângela não sabia... ela inventou a letra e ninguém caiu!', 'A bancária não sabia a letra e foi de "lá lá lá"!'],
    kVezOk: ['Alguém quis cantar na vez da Rosângela e virou dueto! A plateia foi à loucura!', 'Dividiram o microfone e o refrão foi a dois! A casa veio abaixo!'],
    kVezFail: ['Furaram a vez da Rosângela! Ela perdeu a vez e voltou pro fim da fila!', 'O animado do fundo tomou o microfone da bancária!'],
    kDrinkOk: ['Fila do drink! Mas um fã trouxe um suco geladinho pra Rosângela!', 'A fila do bar tava imensa, mas o suco chegou na mesa!'],
    kDrink: ['Fila do drink dando a volta no balcão! Rosângela perdeu uns segundos de música.', 'Todo mundo na fila do bar e a música esperando!'],
    kChoppOk: ['A Rosângela esbarrou no chopp da mesa da frente... e segurou o copo no ar sem errar a letra!', 'Quase! O chopp da mesa balançou, mas não caiu!'],
    kChopp: ['Rosângela derrubou o chopp da mesa da frente no meio do refrão! Teve que pagar outro.', 'Microfone numa mão, braço solto na outra: lá se foi o chopp do cliente. A conta veio pra ela!'],
    kGaleraOk: ['A galera amou! Palmas, assobios e isqueiro no ar!', 'Plateia de pé! A Rosângela mandou bem demais!'],
    kGaleraFail: ['A galera não gostou da música... ou da cantoria! Vaia no karaokê!', 'Vaia! Alguém na plateia pediu pra trocar de música!'],
    cantou: ['Música terminada! A casa aplaudiu e o cachê tá a caminho!'],
    stage12: ['CHUVA DE GRANIZO na Cinelândia! Pedra de gelo do tamanho de azeitona e o Trombadão correndo na frente do teatro!', 'Plantão Sangue na Cinelândia! O céu desabou em gelo e a Rosângela não larga a perseguição!'],
    granizo: ['Lá vem pancada de granizo! Todo mundo na marquise, menos a Rosângela!', 'O céu abriu a geladeira! Granizo forte no Centro!'],
    pedradaHer: ['Ai! Uma pedra de gelo bem no cocuruto da bancária!', 'O granizo pegou a Rosângela e o ladrão ganhou terreno!'],
    pedradaHim: ['TOC! Granizo na cabeça do Trombadão! O céu está do lado dela!', 'O ladrão levou uma pedrada de gelo e perdeu o passo!'],
    stage21: ['Theatro Municipal! Levaram a bolsa da soprano e a Rosângela vai atrás na ponta do pé. Na pausa, silêncio!'],
    stage22: ['Sambódromo em festa! Para alcançar o ladrão, a Rosângela tem que correr no ritmo da bateria!'],
    stage23: ['Todos a bordo! A barca saiu para Niterói com o ladrão dentro e a Rosângela também!'],
    stage28: ['25 de Março, direto de São Paulo! A Rosângela mal chegou e já levaram a bolsa no meio da promoção!'],
    stage29: ['Estação da Sé, seis da tarde! A bolsa sumiu no meio de meio milhão de pessoas!'],
    runBoss28: ['URGENTE! O Rei do Paraguaizinho em pessoa fugiu com a bolsa e uma sacola de relógios que não funcionam!'],
    runBoss29: ['URGENTE! O Furador de Fila Supremo passou na frente de todo mundo com a bolsa!'],
    runBossWin28: ['O Rei do Paraguaizinho devolveu a bolsa e ainda ofereceu garantia de três minutos!'],
    runBossWin29: ['O Furador de Fila finalmente pegou o fim da fila! Bolsa de volta!'],
    stage30: ['Liberdade acesa de lanternas! A Rosângela subiu pra cantar e levaram a bolsa!'],
    stage31: ['Mercadão lotado! Ela largou o sanduíche pela metade pra correr atrás da bolsa!'],
    stage32: ['Domingo na Paulista! A bolsa sumiu no meio de uma roda de estátuas vivas!'],
    stage33: ['Cinco da manhã no Ibirapuera! O coach mandou correr e o ladrão obedeceu com a bolsa dela!'],
    stage34: ['Marginal parada há três horas! Só quem anda é o ladrão da bolsa!'],
    stage35: ['Vila Madalena! Duas horas de fila e o meliante furou levando a bolsa!'],
    stage37: ['Sexta à noite na Augusta! A rua inteira dança e o ladrão sai no grave com a bolsa!'],
    stage38: ['Aula de patins na Marquise do Ibirapuera! O Caio apita, a turma para... e o ladrão desliza com a bolsa!'],
    stage39: ['Pôr do sol na ciclovia do Rio Pinheiros! A Rosângela e o Caio pedalam, e o ladrão pedala mais rápido com a bolsa!'],
    stage40: ['Beco do Grafite, Vila Madalena! O Caio mostra os murais, o spray voa e um ladrão some com a bolsa entre as latas!'],
    stage41: ['Quatro da manhã no Brás! A Rosângela compra mercadoria pra loja, o Caio carrega sacola e o ladrão leva a bolsa!'],
    stage42: ['24 Horas de Kart na Granja Viana! Sem ladrão hoje: é a Rosângela contra o Caio, e quem perder paga o jantar!'],
    stage43: ['Quatro da manhã no CEASA! A Rosângela compra fruta pra loja, o Caio carrega caixote e o ladrão leva a bolsa!'],
    stage44: ['Concurso do Pastel no Mercadão! A Rosângela frita no ritmo da chapa e o ladrão leva a bolsa do júri!'],
    stage45: ['Domingo de feira na Liberdade! A multidão aperta, o Caio conhece os atalhos e o ladrão leva a bolsa!'],
    stage46: ['Véspera de Natal na 25 de Março! A Rosângela compra enfeite pra loja e o ladrão leva a bolsa no meio da promoção!'],
    stage47: ['Desfile de moda na rua do Bom Retiro! A plateia aplaude e o ladrão leva a bolsa da primeira fila!'],
    stage48: ['Corrida de fim de ano na Paulista! A Rosângela corre com número no peito e o ladrão leva a bolsa na largada!'],
    stage49: ['Noite de autógrafos na livraria do Conjunto Nacional! Silêncio entre as estantes, livros caindo e o ladrão leva a bolsa da fila!'],
    stage50: ['Noite no museu da Luz! As estátuas parecem olhar e o ladrão leva a bolsa no meio das salas escuras!'],
    stage51: ['Domingo de trem na Estação da Luz! O apito congela a plataforma e o ladrão leva a bolsa da bilheteria!'],
    stage52: ['Corrida de patins no Ibirapuera! Sem ladrão hoje: é a Rosângela contra o Caio, e quem perder paga o açaí!'],
    stage53: ['Aula de stand-up paddle na represa de Guarapiranga! A marola das lanchas balança a prancha e o ladrão foge de pedalinho com a bolsa!'],
    stage54: ['Regata de veleiro na Guarapiranga! Sem ladrão hoje: é a Rosângela contra o Caio, e quem perder paga o pastel de camarão!'],
    stage55: ['Piquenique no Parque Villa-Lobos! Frisbee e bola voando pelo gramado e o ladrão leva a bolsa da toalha!'],
    stage56: ['Trilha no Pico do Jaraguá! Neblina na trilha, degrau de pedra e o ladrão leva a bolsa morro acima!'],
    stage57: ['Feira de artesanato em Embu das Artes! Compras nos braços, o Caio ajudando e o ladrão leva a bolsa entre as bancas!'],
    stage58: ['Passeio de barco no Rio Pinheiros! O barco balança com a onda dos outros barcos e o ladrão leva a bolsa do convés!'],
    stage59: ['Rodada de bancos na Faria Lima! Reunião pede silêncio e o ladrão leva a bolsa do saguão!'],
    stage60: ['Vitrines de luxo na Oscar Freire! Influencer filmando tudo, a plateia vibrando e o ladrão leva a bolsa da vitrine!'],
    stage61: ['Visita ao Shopping Jardim Imperial! Escada rolante, três caminhos em cada cruzamento e o ladrão levando a bolsa pelo corredor!'],
    stage62: ['Inauguração da Boutique da Rosângela! Ondas de clientes, bandeja de taças e o ladrão levando a bolsa pelo salão!'],
    stage63: ['Festival de rua na Augusta! O grave manda no passo e o ladrão leva a bolsa pela rua cheia de palco!'],
    stage64: ['Bloco de Carnaval na Vila Madalena! Surdo no compasso, confete no ar e o ladrão levando a bolsa!'],
    stage65: ['Noite de Ópera no Theatro Municipal de São Paulo! Silêncio na pausa e o ladrão leva a bolsa pelo saguão!'],
    stage66: ['Festa Italiana no Bixiga! Pizzas empilhadas nos braços, o Caio ajudando e o ladrão levando a bolsa entre as mesas!'],
    stage67: ['Virada de Ano na Paulista! Chove papel picado e o ladrão leva a bolsa no meio da multidão de branco!'],
    stage68: ['Mirante no terraço do Centro! Escada, elevador lotado e o ladrão levando a bolsa pela vista!'],
    stage69: ['Festa no terraço do Copan! A plateia vibra, o som está altíssimo e o ladrão leva a bolsa entre os convidados!'],
    stage70: ['Cinema ao ar livre no Minhocão! Silêncio durante o filme e o ladrão leva a bolsa entre as cadeiras!'],
    stage71: ['Feira de Natal no Brás! Bandeja de enfeites nos braços, o Caio ajudando e o ladrão levando a bolsa entre as barracas!'],
    stage72: ['Duelo de karaokê na Liberdade! A Rosângela e o Caio disputam a plateia música por música, sem ladrão e sem correria!'],
    stage73: ['Ensaio da escola de samba no Anhembi! O compasso manda na avenida, três caminhos e o ladrão levando a bolsa no ritmo!'],
    stage74: ['Final de várzea no Pacaembu! A torcida empurra pra todo lado e o ladrão tenta fugir pelo meio do gramado!'],
    stage75: ['Feira de games no Pavilhão! Os flashes e a plateia mandam: quanto mais gente, mais a bolsa vale!'],
    stage76: ['Desfile no Parque da Independência! Três pistas pela avenida e a subida do monumento no meio do caminho!'],
    stage77: ['Madrugada no mercado de flores do CEASA! Vasos e pétalas caem das prateleiras e o ladrão se esconde entre as bancas!'],
    stage78: ['Feira do livro no Conjunto Nacional! A livraria exige silêncio e o ladrão tenta passar entre as estantes!'],
    stage79: ['Festival de caiaque na Guarapiranga! A marola balança os barcos e o ladrão rema como se a água fosse dele!'],
    stage80: ['Bienal de Arte no Ibirapuera! As obras pedem silêncio e o ladrão tenta se passar por escultura!'],
    stage81: ['Kart em dupla na Granja Viana! A Rosângela e o Caio largam lado a lado e quem perder lava os dois karts!'],
    stage82: ['O Caio vai pedir a Rosângela em namoro no mirante ao pôr do sol! Ela tem que chegar antes de o sol se pôr!'],
    stage83: ['Pitch para investidores na Faria Lima! A plateia só aplaude se a audiência da sala não cair!'],
    stage84: ['Patinete entre reuniões na Faria Lima! Degrau no caminho é só mais um obstáculo!'],
    stage85: ['Grande Prêmio no hipódromo! A Rosângela e o Caio largam lado a lado e quem perder paga o almoço do camarote!'],
    stage86: ['Estufa de orquídeas no Jardim Botânico! Cada passo em falso derruba um vaso e o guarda pede silêncio!'],
    stage87: ['Rodoviária lotada rumo à praia! O ônibus freia e todo mundo balança, menos o ladrão de malas!'],
    stage88: ['Duelo de chefs em Pinheiros! Bandeja de pratos gourmet nos braços, o Caio ajudando e o ladrão levando a bolsa entre os fogões!'],
    stage89: ['Ano Novo Lunar na Liberdade! Siga o tambor do dragão e não perca o compasso entre as lanternas!'],
    stage90: ['Natal na boutique do shopping! A multidão empurra de todo lado e o ladrão leva a bolsa no meio da fila!'],
    stage91: ['Nascer do sol no Pico do Jaraguá! Degraus de pedra no escuro e uma subida que não acaba!'],
    stage92: ['A GRANDE FINAL! Rosângela e Caio atravessam São Paulo inteira contra o Rei de São Paulo, com multidão, escadarias e bandejas pelo caminho!'],
    stage93: ["LISBOA AMANHECEU SEM BONDES! A agente Rosângela desembarca em Alfama e já levaram a bolsa dela ladeira acima!"],
    stage94: ["A Baixa está cheia de testemunhas e de excursões! A Rosângela interroga com uma bandeja de pastel na mão!"],
    stage95: ["Noite de fado no Bairro Alto! Quando a cantora fechar os olhos, silêncio total... até na perseguição!"],
    stage96: ["Estação do Rossio! O trem das sete vai sair e já está chovendo mala na plataforma!"],
    stage97: ["Sintra, neblina e um palácio lá no alto! Quando não der para ver nada, melhor não pisar em galho!"],
    stage98: ["Cabo da Roca, onde a terra acaba e o vento começa! Segura o cabelo, que as marcas de trilho vão até a beirada!"],
    stage99: ["Cascais, sol e uma ciclovia inteira para perseguir ladrão! O Caio já entrou no mar... de roupa!"],
    stage100: ["Baile no cais de Almada! Aqui se persegue ladrão no passo da concertina, e sem pisar no pé de ninguém!"],
    stage101: ["Feira da Ladra! Com esse nome, a Rosângela veio preparada: hoje quem garimpa é a agente!"],
    stage102: ["OS BONDES ESTÃO EM BELÉM! A agente Rosângela contra o Barão do Trilho, em cima do último bonde!"],
    stage103: ["SUMIRAM AS ONDAS DO ESTORIL! A Rosângela atravessa a praia seca com uma bandeja de sorvete na mão!"],
    stage104: ["O forte de Oeiras está jogando balde em todo mundo! A Rosângela sobe a escadaria de capacete!"],
    stage105: ["Campeonato sem onda na Ericeira! A Rosângela entra na bateria e surfa no seco!"],
    stage106: ["O vento do Guincho está desempregado e furioso! A Rosângela segura o cabelo e corre!"],
    stage107: ["O trenzinho da Caparica passa apitando! A Rosângela corre ao lado do trilho atrás da bolsa!"],
    stage108: ["Chove sardinha no porto de Sesimbra! A Rosângela entra de avental e sai com a prova!"],
    stage109: ["Pssst! Pássaro raro na Arrábida! A Rosângela persegue o ladrão na ponta da bota!"],
    stage110: ["Show dos golfinhos sem golfinhos! A Rosângela assume o palco do cais de Setúbal!"],
    stage111: ["Desabam castelos em Tróia! A Rosângela passa de capacete com uma maquete na bandeja!"],
    stage112: ["FINAL! As ondas roubadas estão no Parque das Nações! A Rosângela vai abrir uma por uma!"],
    stage113: ["UM LIVRO FUGIU DA LIVRARIA! A Rosângela segue as pegadas de tinta verde pelo Chiado!"],
    stage114: ["Perseguição na biblioteca! Correr pode, respirar alto não! A Rosângela vai de pantufa!"],
    stage115: ["Baile em Queluz! A Rosângela dança o minueto e persegue ao mesmo tempo, com muita classe!"],
    stage116: ["Biblioteca do palácio de Mafra! Os morcegos estão dormindo e a Rosângela corre de meia!"],
    stage117: ["Chove livro nas muralhas de Óbidos! A Rosângela levanta o escudo e corre!"],
    stage118: ["Voam páginas em Peniche! A Rosângela corre contra o vento para juntar o capítulo do meio!"],
    stage119: ["ONDA GIGANTE DE PAPEL NA NAZARÉ! A Rosângela sobe a falésia de tamanco!"],
    stage120: ["Chove laranja no castelo de Tomar! A Rosângela põe o elmo e sobe a escadaria!"],
    stage121: ["Feira do livro em Santarém! A Rosângela atravessa a multidão do desconto com bolo na bandeja!"],
    stage122: ["FINAL! O livro fugitivo está no último trem do Cais do Sodré, e a Dona Errata vem com a borracha!"],
    stage123: ["SUMIU O AZUL DO MUSEU! A Rosângela corre na ponta do pé entre paredes branquinhas!"],
    stage124: ["Todas as estações ficaram iguais! A Rosângela atravessa a multidão que desceu no lugar errado!"],
    stage125: ["Varal todo branco na Mouraria! A Rosângela sobe a escadinha no ritmo da guitarra!"],
    stage126: ["Todo mundo parado para a foto! A Rosângela sobe a Graça sem sair tremida!"],
    stage127: ["O jardim perdeu a cor! A Rosângela desvia de bicicleta, pato e lata de tinta!"],
    stage128: ["Chove molde de espuma em Azeitão! A Rosângela protege a bandeja de queijo e corre!"],
    stage129: ["O castelo joga almofada de farinha em todo mundo! A Rosângela sobe a escadaria de chapéu!"],
    stage130: ["A sombra mudou de lugar! A Rosângela atravessa a praça de Évora contra a excursão!"],
    stage131: ["Silêncio que o doce está crescendo! A Rosângela atravessa a cozinha com a bandeja na mão!"],
    stage132: ["FINAL! O azul de Lisboa está preso no Aqueduto, e a Madame Alvejante vem com o escovão!"],
    stage133: ["QUINHENTAS MALAS IGUAIS! A Rosângela procura a da Diretoria enquanto chove bagagem!"],
    stage134: ["Silêncio que o peixe vai depor! A Rosângela atravessa o Oceanário na ponta do pé!"],
    stage135: ["Vento na ponte! A Rosângela cruza o rio segurando o cabelo e a dignidade!"],
    stage136: ["Dou-lhe uma, dou-lhe duas! A Rosângela invade o leilão atrás da mala da Diretoria!"],
    stage137: ["O barco virou baile! A Rosângela corre pelo convés no balanço do rio!"],
    stage138: ["Revoada cor-de-rosa em Alcochete! A Rosângela protege a bandeja e procura a mala!"],
    stage139: ["O CAIO SUMIU! A Rosângela procura a mala, o trem e o Caio, nessa ordem!"],
    stage140: ["Senha 902! A Rosângela atravessa os Achados e Perdidos em silêncio atrás do Caio!"],
    stage141: ["O CAIO VOLTOU, COM CROISSANT! A Rosângela finge que nem notou e corre atrás da mala!"],
    stage142: ["FINAL! O avião da Diretoria está na pista e o Comandante corre com a mala!"],
    // @@LSTAGE
    stage36: ['Domingo no Minhocão! Elevado fechado pros carros e aberto pro ladrão de bolsa!'],
    runBoss30: ['URGENTE! O Mestre do Karaokê fugiu com a bolsa cantando em falsete!'],
    runBoss31: ['URGENTE! O Barão da Mortadela escondeu a bolsa dentro de um sanduíche de um quilo!'],
    runBoss32: ['URGENTE! A Estátua Viva não era estátua: levantou e levou a bolsa!'],
    runBoss33: ['URGENTE! O Coach das Cinco correu com a bolsa gritando que é mentalidade!'],
    runBoss34: ['URGENTE! O Motoboy Fantasma passou no corredor e a bolsa foi junto!'],
    runBoss35: ['URGENTE! A Hostess da Lista confiscou a bolsa: o nome dela não está na lista!'],
    runBoss37: ['URGENTE! O DJ da Calçada soltou o grave e a bolsa sumiu no meio da pista!'],
    runBoss38: ['URGENTE! O Rei da Marquise fez um giro de 360 graus e saiu deslizando com a bolsa!'],
    runBoss39: ['URGENTE! O Rei do Pedal de bermuda de lycra levou a bolsa na ciclovia!'],
    runBoss40: ['URGENTE! O Grafiteiro Sem Moldura pintou a bolsa de cinza e saiu com ela pelo beco!'],
    runBoss41: ['URGENTE! O Rei do Atacado jogou a bolsa no meio de um fardo de cem peças!'],
    runBoss42: ['Turno da madrugada! O Caio tomou três cafés, acendeu o farol e virou outro piloto!'],
    runBoss43: ['URGENTE! O Rei do Caixote escondeu a bolsa numa pilha de mil caixotes de laranja!'],
    runBoss44: ['URGENTE! O Pasteleiro Fantasma enfiou a bolsa dentro de um pastel gigante!'],
    runBoss45: ['URGENTE! O Colecionador de Leque abriu cem leques e sumiu com a bolsa no meio!'],
    runBoss46: ['URGENTE! Um Papai Noel Falsificado enfiou a bolsa no saco de presentes!'],
    runBoss47: ['URGENTE! O Estilista Copião copiou a bolsa dela e fugiu com a original!'],
    runBoss48: ['URGENTE! Um Corredor de Fantasia de peru de Natal pegou a bolsa no quilômetro cinco!'],
    runBoss49: ['URGENTE! Uma Traça de Óculos roeu a alça e levou a bolsa pra trás da estante de raridades!'],
    runBoss50: ['URGENTE! Uma Estátua Que Anda desceu do pedestal com a bolsa debaixo do braço de bronze!'],
    runBoss51: ['URGENTE! O Bilheteiro Sumido vendeu a bolsa como passagem de ida e sumiu na plataforma!'],
    runBoss52: ['Volta final! O Caio calçou os patins turbo, ajeitou o capacete e virou outro patinador!'],
    runBoss53: ['URGENTE! A Lanchinha Pirata levantou a bandeira preta e levou a bolsa pro meio da represa!'],
    runBoss54: ['Volta final! O Caio vestiu o quepe de capitão, enfunou a vela e virou outro velejador!'],
    runBoss55: ['URGENTE! Uma Formiga Gigante carregou a bolsa pro formigueiro embaixo da árvore!'],
    runBoss56: ['URGENTE! O Guia Perdido levou a bolsa e jura que conhece um atalho pelo mato!'],
    runBoss57: ['URGENTE! O Rei do Bibelô escondeu a bolsa numa pilha de mil bibelôs de cerâmica!'],
    runBoss58: ['URGENTE! A Capivara-Rei, de coroa e tudo, levou a bolsa pro meio do rio!'],
    runBoss59: ['URGENTE! O Gerente do Juro Alto prendeu a bolsa como garantia do empréstimo!'],
    runBoss60: ['URGENTE! A Influencer do Provador levou a bolsa e está gravando um vídeo de "look do dia"!'],
    runBoss61: ['URGENTE! A Segurança do Shopping achou que a bolsa era dos achados e perdidos e saiu correndo com ela!'],
    runBoss62: ['URGENTE! O Concorrente da Frente fez a fila inteira fugir pra loja dele e levou a bolsa de brinde!'],
    runBoss63: ['URGENTE! O DJ do Poste plugou a bolsa na caixa de som e saiu tocando pela rua!'],
    runBoss64: ['URGENTE! O Folião de Pernas de Pau passou por cima do bloco com a bolsa nos braços!'],
    runBoss65: ['URGENTE! O Fantasma do Camarote saiu das cortinas com a bolsa da soprano!'],
    runBoss66: ['URGENTE! O Nonno das Massas enrolou a bolsa na massa e saiu correndo com o rolo na mão!'],
    runBoss67: ['URGENTE! O Estourador de Champanhe estourou a rolha e a bolsa voou junto!'],
    runBoss68: ['URGENTE! O Ascensorista Sumido apertou todos os botões e levou a bolsa pro último andar!'],
    runBoss69: ['URGENTE! O Vizinho do Som Alto desligou a festa inteira e fugiu com a bolsa e a caixa de som!'],
    runBoss70: ['URGENTE! O Pipoqueiro Barulhento estourou pipoca no meio do filme e saiu correndo com a bolsa!'],
    runBoss71: ['URGENTE! O Rei do Atacado levou a bolsa no carrinho de carga junto com mil caixas de enfeite!'],
    runBoss72: ['O Caio Falsete subiu no palco com a peruca dourada e quer a plateia inteira!'],
    runBoss73: ['URGENTE! O Mestre-Sala Trapaceiro girou na avenida e saiu dançando com a bolsa!'],
    runBoss74: ['URGENTE! O Gandula Ladrão pegou a bolsa e saiu correndo com a bola embaixo do braço!'],
    runBoss75: ['URGENTE! O Cosplayer de Armadura saiu tilintando pelo corredor com a bolsa debaixo da capa!'],
    runBoss76: ['URGENTE! O Cavaleiro de Fantasia disparou pelo gramado com a bolsa na lança de brinquedo!'],
    runBoss77: ['URGENTE! O Rei das Orquídeas saiu correndo pelo corredor com a bolsa escondida na capa de pétalas!'],
    runBoss78: ['URGENTE! O Sebista Sorrateiro enfiou a bolsa no casacão e saiu pela porta lateral!'],
    runBoss79: ['URGENTE! O Remador Mascarado enfiou a bolsa no caiaque amarelo e saiu remando na direção do sol!'],
    runBoss80: ['URGENTE! O Artista Invisível sumiu sob um lençol com a bolsa dela e só os sapatos aparecem!'],
    runBoss81: ['URGENTE! O Bigode Campeão entrou na pista de kart dourado, com a bolsa do prêmio presa no banco!'],
    runBoss82: ['URGENTE! O Sol Poente roubou a bolsa e está descendo rápido no horizonte! Alcance antes que escureça!'],
    runBoss83: ['URGENTE! O Investidor Anjo Caído saiu da sala de reunião com a bolsa e o halo torto!'],
    runBoss84: ['URGENTE! O Investidor Abutre pegou a bolsa e fugiu de patinete rumo à próxima reunião!'],
    runBoss85: ['URGENTE! O Jóquei de Bigode entrou no páreo com a bolsa do prêmio na sela e a torcida inteira de pé!'],
    runBoss86: ['URGENTE! O Colecionador de Mudas enfiou a bolsa na mochila de plantas e está na ponta dos pés rumo à saída!'],
    runBoss87: ['URGENTE! A Mala Fujona enfiou a bolsa no malotão e saiu rolando pela plataforma 12!'],
    runBoss88: ['URGENTE! O Chef Estrelado Falso serviu a bolsa dela como se fosse prato do dia e saiu pela porta dos fundos!'],
    runBoss89: ['URGENTE! O Dragão de Papel enrolou a bolsa na cauda e saiu dançando pela rua das lanternas!'],
    runBoss90: ['URGENTE! O Papai Noel do Shopping enfiou a bolsa no saco de presentes e saiu correndo pela escada rolante!'],
    runBoss91: ['URGENTE! O Nevoeiro Teimoso encobriu a trilha e sumiu no topo com a bolsa dela!'],
    runBoss92: ['URGENTE! O Rei de São Paulo apareceu de coroa de arranha-céus e saiu correndo com a bolsa pela Paulista!'],
    runBoss93: ["URGENTE! O Estagiário do Mês largou a pilha de cópias e fugiu com a bolsa! Ele quer ser efetivado!"],
    runBoss94: ["URGENTE! O Pasteleiro Infiltrado escondeu a bolsa debaixo do avental e saiu correndo com a fornada!"],
    runBoss95: ["URGENTE! O Maestro Sem Orquestra regeu a rua inteira e saiu assobiando com a bolsa!"],
    runBoss96: ["URGENTE! O Revisor de Mentira carimbou a bolsa da Rosângela e tentou embarcar sem bilhete!"],
    runBoss97: ["URGENTE! O Conde de Quase Nada disse que a bolsa é herança de família e fugiu pela escadaria!"],
    runBoss98: ["URGENTE! O Faroleiro Apagado desligou o farol e fugiu com a bolsa no escuro das três da tarde!"],
    runBoss99: ["URGENTE! O Salva-Vidas de Piscina fugiu com a bolsa, mas pelo lado da areia: do mar ele tem medo!"],
    runBoss100: ["URGENTE! O Capitão de Água Doce roubou a bolsa e zarpou... no carrossel do baile!"],
    runBoss101: ["URGENTE! O Colecionador de Azulejo juntou a bolsa à coleção e saiu correndo sem dar um pio!"],
    runBoss102: ["URGENTE! O Barão do Trilho pulou no último bonde com a bolsa e está assobiando de trás pra frente!"],
    runBoss103: ["URGENTE! O Banhista de Escritório fechou a planilha e fugiu com a bolsa, de gravata e boia!"],
    runBoss104: ["URGENTE! O Guardião da Sombra fechou o guarda-sol e saiu correndo com a bolsa pela muralha!"],
    runBoss105: ["URGENTE! O Surfista de Secador ajeitou o topete e escapou com a bolsa debaixo da prancha!"],
    runBoss106: ["URGENTE! O Vendedor de Vento abriu dois sacos de uma vez e voou com a bolsa!"],
    runBoss107: ["URGENTE! O Mergulhador de Aquário encheu o capacete e fugiu com a bolsa, soluçando bolha!"],
    runBoss108: ["URGENTE! O Pescador de Conversa disse que a bolsa era DESTE tamanho e fugiu com ela!"],
    runBoss109: ["URGENTE! O Guia Sem Bússola pegou a trilha errada com a bolsa certa!"],
    runBoss110: ["URGENTE! O Treinador de Sardinha apitou duas vezes e a bolsa sumiu do palco!"],
    runBoss111: ["URGENTE! O Sereio de Aluguel arrastou a cauda e a bolsa para trás das dunas!"],
    runBoss112: ["URGENTE! O Almirante Banheira declarou guerra ao oceano e zarpou com a bolsa, soluçando!"],
    runBoss113: ["URGENTE! O Leitor de Orelha julgou a bolsa pela capa e saiu correndo com ela!"],
    runBoss114: ["URGENTE! O Bibliotecário Barulhento bateu os pratos e fugiu com a bolsa no susto!"],
    runBoss115: ["URGENTE! O Marquês do Rodapé leu as letrinhas miúdas e disse que a bolsa era dele!"],
    runBoss116: ["URGENTE! O Caçador de Traça armou a rede e levou a bolsa achando que era mariposa!"],
    runBoss117: ["URGENTE! O Poeta de Rima Pobre rimou \"bolsa\" com \"bolsa\" e fugiu com ela!"],
    runBoss118: ["URGENTE! O Carteiro Atrasado entregou a bolsa no endereço errado: o dele!"],
    runBoss119: ["URGENTE! O Contador de Vantagem disse que já roubou mil bolsas e fugiu com esta!"],
    runBoss120: ["URGENTE! O Cavaleiro de Papelão levantou a ponte com a bolsa do lado de dentro!"],
    runBoss121: ["URGENTE! A Tradutora de Mímica fez o gesto de \"tchau\" e levou a bolsa!"],
    runBoss122: ["URGENTE! A Dona Errata riscou o nome da Rosângela e levou a bolsa, espirrando vírgula!"],
    runBoss123: ["URGENTE! O Restaurador de Canetinha rabiscou um azulejo, assinou e fugiu com a bolsa!"],
    runBoss124: ["URGENTE! O Fiscal de Catraca Aberta deixou todo mundo passar, inclusive ele, com a bolsa!"],
    runBoss125: ["URGENTE! A Lavadeira de Dinheiro Miúdo torceu a bolsa, pendurou no ombro e sumiu na escadinha!"],
    runBoss126: ["URGENTE! O Fotógrafo de Dedo na Lente gritou \"olha o passarinho\" e fugiu com a bolsa!"],
    runBoss127: ["URGENTE! O Pintor de Meia Parede pintou meia fuga e correu a outra metade com a bolsa!"],
    runBoss128: ["URGENTE! O Oleiro de Mão Mole fez um vaso torto, botou a bolsa dentro e fugiu!"],
    runBoss129: ["URGENTE! A Dona do Moinho Parado levantou uma nuvem de farinha e sumiu com a bolsa!"],
    runBoss130: ["URGENTE! O Guia de Olho Fechado apontou para o lado errado e fugiu com a bolsa pelo outro!"],
    runBoss131: ["URGENTE! O Confeiteiro de Açúcar Fino polvilhou o corredor e deslizou com a bolsa!"],
    runBoss132: ["URGENTE! A Madame Alvejante calçou as galochas, riu com eco e levou a bolsa!"],
    runBoss133: ["URGENTE! O Carregador de Desculpas disse \"foi sem querer\" e saiu correndo com a bolsa!"],
    runBoss134: ["URGENTE! O Tratador de Peixe-Palhaço soltou uma piada ruim e fugiu com a bolsa!"],
    runBoss135: ["URGENTE! O Engenheiro de Maquete achou que a ponte era de papelão e correu com a bolsa!"],
    runBoss136: ["URGENTE! O Leiloeiro Afobado bateu o martelo, vendeu a própria cadeira e fugiu com a bolsa!"],
    runBoss137: ["URGENTE! O Marujo de Pedalinho pedalou no seco e escapou com a bolsa!"],
    runBoss138: ["URGENTE! O Observador de Pombo confundiu a bolsa com um ninho e saiu correndo!"],
    runBoss139: ["URGENTE! O Maquinista de Brinquedo apitou com a boca e partiu com a bolsa!"],
    runBoss140: ["URGENTE! O Atendente de Outro Guichê fechou para o almoço e levou a bolsa!"],
    runBoss141: ["URGENTE! O Piloto de Simulador apertou o botão errado e decolou a pé com a bolsa!"],
    runBoss142: ["URGENTE! O Comandante Sem Bagagem subiu a escada do avião com a bolsa e a mala!"],
    // @@LBOSS
    runBoss36: ['URGENTE! O Patinador Turbo passou de patins e a bolsa foi junto!'],
    runBossWin30: ['O Mestre do Karaokê perdeu a voz e devolveu a bolsa!'],
    runBossWin31: ['O Barão da Mortadela devolveu a bolsa, um pouco engordurada!'],
    runBossWin32: ['A Estátua Viva devolveu a bolsa e voltou a não se mexer, de vergonha!'],
    runBossWin33: ['O Coach das Cinco pediu pra descansar! Bolsa de volta!'],
    runBossWin34: ['O Motoboy Fantasma apareceu, entregou a bolsa e pediu cinco estrelas!'],
    runBossWin35: ['A Hostess achou o nome dela: VIP! Bolsa devolvida com pulseirinha!'],
    runBossWin37: ['O DJ da Calçada errou a virada, a música parou e a bolsa voltou!'],
    runBossWin38: ['O Rei da Marquise não parou no apito, caiu sentado e a bolsa voltou!'],
    runBossWin39: ['O Rei do Pedal furou o pneu na subida da ponte e a bolsa voltou!'],
    runBossWin40: ['O Grafiteiro Sem Moldura escorregou na própria tinta e a bolsa voltou!'],
    runBossWin41: ['O Rei do Atacado vendeu a bolsa de volta por um real! Ou melhor: devolveu!'],
    runBossWin42: ['Amanheceu e a Rosângela passou o Caio da madrugada na última curva! Ele paga o café da manhã também!'],
    runBossWin43: ['O Rei do Caixote tropeçou na própria pilha! Bolsa de volta e caixote de manga de brinde!'],
    runBossWin44: ['O Pasteleiro Fantasma foi desclassificado! A Rosângela levou a bolsa e o troféu de pastel!'],
    runBossWin45: ['O Colecionador de Leque fechou os leques e devolveu a bolsa! O Caio ganhou um leque de lembrança!'],
    runBossWin46: ['O Papai Noel Falsificado perdeu a barba! Bolsa de volta e panetone de brinde!'],
    runBossWin47: ['O Estilista Copião foi vaiado na passarela! A Rosângela recuperou a bolsa original!'],
    runBossWin48: ['O Corredor de Fantasia tropeçou na própria fantasia! Bolsa de volta e medalha no peito!'],
    runBossWin49: ['A Traça de Óculos foi pega na estante de raridades! Bolsa de volta e autógrafo no livro!'],
    runBossWin50: ['A Estátua Que Anda voltou pro pedestal! Bolsa devolvida e o vigia aplaudiu!'],
    runBossWin51: ['O Bilheteiro Sumido foi achado no último vagão! Bolsa de volta antes do apito!'],
    runBossWin52: ['A Rosângela passou o Caio de Patins Turbo na última curva da marquise! Ele paga o açaí e o picolé!'],
    runBossWin53: ['A Lanchinha Pirata ficou sem gasolina no meio da represa! Bolsa de volta e aula concluída!'],
    runBossWin54: ['A Rosângela passou o Caio Capitão na boia de chegada! Ele paga o pastel de camarão e a cerveja sem álcool!'],
    runBossWin55: ['A Formiga Gigante soltou a bolsa e foi pro formigueiro de mãos abanando! Piquenique salvo!'],
    runBossWin56: ['O Guia Perdido foi achado no mirante, olhando o mapa de cabeça pra baixo! Bolsa de volta!'],
    runBossWin57: ['O Rei do Bibelô tropeçou na própria pilha! Bolsa de volta e nenhum bibelô quebrou!'],
    runBossWin58: ['A Capivara-Rei abdicou do trono e a bolsa voltou seca pro convés!'],
    runBossWin59: ['O Gerente do Juro Alto foi vencido pelo silêncio! Bolsa devolvida sem juros!'],
    runBossWin60: ['A Influencer do Provador perdeu os seguidores na hora! Bolsa de volta!'],
    runBossWin61: ['A Segurança do Shopping reconheceu a dona e devolveu a bolsa com continência!'],
    runBossWin62: ['O Concorrente da Frente perdeu a freguesia e a bolsa voltou! A boutique abriu lotada!'],
    runBossWin63: ['O DJ do Poste perdeu o sinal e a bolsa voltou! A rua toda aplaudiu o remix!'],
    runBossWin64: ['O Folião de Pernas de Pau tropeçou no próprio estandarte! Bolsa de volta!'],
    runBossWin65: ['O Fantasma do Camarote foi vaiado em silêncio! Bolsa devolvida, aplauso no fim!'],
    runBossWin66: ['O Nonno das Massas escorregou na própria farinha! Bolsa de volta e pizza pra todo mundo!'],
    runBossWin67: ['O Estourador de Champanhe ficou sem espuma! Bolsa devolvida na contagem regressiva!'],
    runBossWin68: ['O Ascensorista Sumido foi achado no andar errado! Bolsa de volta com vista pro Centro!'],
    runBossWin69: ['O Vizinho do Som Alto foi pego pelo síndico! Bolsa de volta e festa liberada até o amanhecer!'],
    runBossWin70: ['O Pipoqueiro Barulhento levou um shhh da plateia inteira! Bolsa de volta e pipoca pra todo mundo!'],
    runBossWin71: ['O Rei do Atacado tropeçou nos próprios enfeites! Bolsa de volta e desconto de Natal!'],
    runBossWin72: ['A Rosângela venceu o duelo! O Caio Falsete desafinou e a plateia gritou o nome dela!'],
    runBossWin73: ['O Mestre-Sala Trapaceiro perdeu o passo na frente da bateria! Bolsa de volta e aplauso da arquibancada!'],
    runBossWin74: ['O Gandula Ladrão tropeçou na bandeirinha de escanteio! Bolsa de volta e apito final!'],
    runBossWin75: ['O Cosplayer de Armadura travou na porta estreita! Bolsa de volta e o público em pé!'],
    runBossWin76: ['O Cavaleiro de Fantasia caiu do cavalinho de pau! Bolsa de volta e a banda tocou o hino da vitória!'],
    runBossWin77: ['O Rei das Orquídeas escorregou na mangueira! Bolsa de volta e pétalas pra todo lado!'],
    runBossWin78: ['O Sebista Sorrateiro tropeçou na escada da biblioteca! Bolsa de volta e todos pediram silêncio!'],
    runBossWin79: ['O Remador Mascarado virou o caiaque no meio da represa! Bolsa de volta, seca e salva!'],
    runBossWin80: ['O Artista Invisível tropeçou no próprio lençol! Bolsa de volta e a plateia achou que era performance!'],
    runBossWin81: ['O Bigode Campeão rodou na última curva! A bolsa do prêmio é da Rosângela!'],
    runBossWin82: ['O Sol Poente deu mais cinco minutos de luz! Bolsa de volta e o pedido aconteceu na hora certa!'],
    runBossWin83: ['O Investidor Anjo Caído escorregou no carpete! Bolsa de volta e investimento fechado!'],
    runBossWin84: ['O Investidor Abutre caiu do patinete no degrau! Bolsa de volta e reunião remarcada!'],
    runBossWin85: ['O Jóquei de Bigode escorregou na curva da lama! A bolsa do prêmio é da Rosângela e a torcida cantou o hino!'],
    runBossWin86: ['O Colecionador de Mudas derrubou o vaso! Bolsa de volta e as orquídeas todas de pé!'],
    runBossWin87: ['A Mala Fujona tropeçou nas próprias rodinhas! Bolsa de volta e viagem salva!'],
    runBossWin88: ['O Chef Estrelado Falso queimou o molho e perdeu as estrelas! Bolsa de volta e jurados aplaudindo!'],
    runBossWin89: ['O Dragão de Papel se embolou no próprio corpo comprido! Bolsa de volta e festa liberada!'],
    runBossWin90: ['O Papai Noel do Shopping tropeçou no próprio saco! Bolsa de volta e Natal salvo!'],
    runBossWin91: ['O Nevoeiro Teimoso se dissipou com o primeiro raio de sol! Bolsa de volta e vista de tirar o fôlego!'],
    runBossWin92: ['O Rei de São Paulo perdeu a coroa na linha de chegada! Bolsa de volta e a cidade inteira em festa!'],
    runBossWin93: ["O Estagiário do Mês escorregou nas próprias cópias! Bolsa de volta e nada de efetivação!"],
    runBossWin94: ["O Pasteleiro Infiltrado tropeçou no próprio rolo! Bolsa de volta, com um pouco de canela!"],
    runBossWin95: ["O Maestro Sem Orquestra perdeu o compasso e a bolsa! Ele jura que só rouba a cena!"],
    runBossWin96: ["O Revisor de Mentira furou o próprio quepe! Bolsa de volta, com três carimbos!"],
    runBossWin97: ["O Conde de Quase Nada tropeçou na própria capa! Bolsa de volta e o título também era alugado!"],
    runBossWin98: ["O Faroleiro Apagado dormiu em pé no meio da fuga! Bolsa de volta e farol aceso!"],
    runBossWin99: ["O Salva-Vidas de Piscina parou na primeira ondinha! Bolsa de volta e boia confiscada!"],
    runBossWin100: ["O Capitão de Água Doce enjoou em terra firme! Bolsa de volta e o remo também!"],
    runBossWin101: ["O Colecionador de Azulejo quebrou o próprio recorde e dois pratos! Bolsa de volta!"],
    runBossWin102: ["O Barão do Trilho perdeu o bonde e a bolsa! \"Eu sou só o gerente... a diretoria fica em Paris!\""],
    runBossWin103: ["O Banhista de Escritório pediu reembolso das férias! Bolsa de volta, com areia na planilha!"],
    runBossWin104: ["O Guardião da Sombra pegou sol e desistiu! Bolsa de volta, fresquinha!"],
    runBossWin105: ["O Surfista de Secador perdeu o topete e a bateria! Bolsa de volta, escovada!"],
    runBossWin106: ["O Vendedor de Vento ficou sem estoque! Bolsa de volta, bem arejada!"],
    runBossWin107: ["O Mergulhador de Aquário ficou sem água e sem fôlego! Bolsa de volta, com um peixinho emprestado!"],
    runBossWin108: ["O Pescador de Conversa foi medido com régua! Bolsa de volta, do tamanho certo!"],
    runBossWin109: ["O Guia Sem Bússola deu a volta e caiu no colo dela! Bolsa de volta, com um mapa de outro país!"],
    runBossWin110: ["O Treinador de Sardinha foi vaiado pela própria sardinha! Bolsa de volta, sob aplausos!"],
    runBossWin111: ["O Sereio de Aluguel tropeçou na própria cauda! Bolsa de volta, com cheiro de sardinha!"],
    runBossWin112: ["O Almirante Banheira ficou sem tampa! Bolsa de volta, e as ondas também!"],
    runBossWin113: ["O Leitor de Orelha não chegou ao fim da fuga! Bolsa de volta, sem spoiler!"],
    runBossWin114: ["O Bibliotecário Barulhento levou \"shhh\" de quatrocentas pessoas! Bolsa de volta, em silêncio!"],
    runBossWin115: ["O Marquês do Rodapé caiu na própria nota! Bolsa de volta, ver página 2!"],
    runBossWin116: ["O Caçador de Traça caiu na própria rede! Bolsa de volta, sem um furinho!"],
    runBossWin117: ["O Poeta de Rima Pobre ficou sem palavras! Bolsa de volta, em prosa!"],
    runBossWin118: ["O Carteiro Atrasado chegou atrasado na própria fuga! Bolsa de volta, com selo de 1962!"],
    runBossWin119: ["O Contador de Vantagem contou errado! Bolsa de volta, com a verdade junto!"],
    runBossWin120: ["O Cavaleiro de Papelão pegou chuva e amoleceu! Bolsa de volta, sem fita adesiva!"],
    runBossWin121: ["A Tradutora de Mímica ficou presa na caixa invisível! Bolsa de volta, sem uma palavra!"],
    runBossWin122: ["A Dona Errata encontrou um ponto final! Bolsa de volta, e o livro também!"],
    runBossWin123: ["A canetinha do Restaurador secou! Bolsa de volta, com um bigode desenhado!"],
    runBossWin124: ["O Fiscal travou na própria catraca! Bolsa de volta, com passagem de ida!"],
    runBossWin125: ["A Lavadeira escorregou no sabão! Bolsa de volta, cheirosa e passada!"],
    runBossWin126: ["O Fotógrafo tropeçou no próprio tripé! Bolsa de volta, e a foto saiu com dedo!"],
    runBossWin127: ["O Pintor sentou no banco pintado por ele! Bolsa de volta, listrada!"],
    runBossWin128: ["O vaso do Oleiro desmanchou na mão dele! Bolsa de volta, com digital de barro!"],
    runBossWin129: ["A Dona do Moinho espirrou e girou sozinha! Bolsa de volta, enfarinhada!"],
    runBossWin130: ["O Guia deu de cara com uma coluna! Bolsa de volta, com desconto no passeio!"],
    runBossWin131: ["O doce do Confeiteiro murchou, e ele também! Bolsa de volta, açucarada!"],
    runBossWin132: ["A Madame Alvejante caiu no tanque e saiu azul! Bolsa de volta, e a cor da cidade também!"],
    runBossWin133: ["O Carregador ficou sem desculpa! Bolsa de volta, com pedido de perdão por escrito!"],
    runBossWin134: ["Ninguém riu da piada do Tratador, nem o peixe! Bolsa de volta, um pouco úmida!"],
    runBossWin135: ["O Engenheiro descobriu o tamanho da ponte! Bolsa de volta, na metade do caminho!"],
    runBossWin136: ["Dou-lhe três! O Leiloeiro foi arrematado pela polícia! Bolsa de volta!"],
    runBossWin137: ["O Marujo enjoou no cais! Bolsa de volta, em terra firme!"],
    runBossWin138: ["O Observador foi observado por duzentos flamingos! Bolsa de volta, salgadinha!"],
    runBossWin139: ["O Maquinista descarrilou na própria pilha! Bolsa de volta! E o Caio?"],
    runBossWin140: ["O Atendente foi mandado para outro guichê, o da polícia! Bolsa de volta, em três vias!"],
    runBossWin141: ["O Piloto pediu pausa no jogo! Bolsa de volta, em pouso forçado!"],
    runBossWin142: ["O Comandante ficou em terra! Bolsa de volta, e a mala da Diretoria também!"],
    // @@LWIN
    runBossWin36: ['O Patinador Turbo freou de cara no canteiro e devolveu a bolsa!'],
    stage24: ['Biblioteca Nacional! Levaram a bolsa dela entre as estantes e a Rosângela vai atrás, em silêncio... ou quase!'],
    stage25: ['Bondinho do Pão de Açúcar! O ladrão subiu o morro com a bolsa e a ventania não ajuda ninguém!'],
    stage26: ['Feira de São Cristóvão! Forró, barraca e o Trombadão no meio do baile! Atrás dele, no compasso!'],
    stage27: ['Corcovado, o último rolê do Rio! Neblina, escadaria e o Rei do Rio com a bolsa nas mãos!'],
    runBoss24: ['URGENTE! O Guardião do Acervo saiu das estantes com a bolsa debaixo do braço!'],
    runBoss25: ['URGENTE! O Rei dos Micos tomou o bondinho e levou a bolsa, com o sagui de guarda-costas!'],
    runBoss26: ['URGENTE! O Sanfoneiro Mascarado invadiu o baile e fugiu tocando com a bolsa!'],
    runBoss27: ['URGENTE! É ELE, O REI DO RIO! A bolsa está na mão do último chefe do Rolê!'],
    runBossWin24: ['O Guardião do Acervo devolveu a bolsa e ainda pediu silêncio!'],
    runBossWin25: ['O Rei dos Micos caiu da própria coroa de banana! Bolsa de volta!'],
    runBossWin26: ['O Sanfoneiro tirou a máscara, devolveu a bolsa e pediu a próxima dança!'],
    runBossWin27: ['O Rei do Rio se rendeu! O Rolê do Rio chegou ao fim... e São Paulo espera!'],
    runBoss21: ['URGENTE! O Fantasma do Municipal saiu dos bastidores com a bolsa na mão!'],
    runBoss22: ['URGENTE! O Falso Rei Momo invadiu o desfile com a bolsa debaixo da capa!'],
    runBoss23: ['URGENTE! O Pirata da Baía tomou a barca e levou a bolsa!'],
    runBossWin21: ['O Fantasma devolveu a bolsa e ainda pediu um autógrafo da soprano!'],
    runBossWin22: ['Caiu o reinado! O Falso Rei Momo devolveu tudo na Apoteose!'],
    runBossWin23: ['O Pirata enjoou e se rendeu no meio da baía!'],
    shhHer: ['Shhh! A senhora do binóculo não perdoa!'],
    shhHim: ['O ladrão derrubou um programa e levou um shhh do teatro inteiro!'],
    compasso: ['Que evolução! A Rosângela está no compasso da bateria!'],
    atravessou: ['Atravessou o samba! Recupera a batida, mulher!'],
    onda: ['Segura que a baía está agitada!'],
    stage11: ['Boteco do Jabuti, Leblon! O Zeca, garçom há trinta anos, viu o freguês sair sem pagar e correu com a bandeja na mão!', 'Plantão Sangue no boteco: chopp na bandeja, conta na mão e um caloteiro na calçada!'],
    runBoss11: ['URGENTE! O Rei do Fiado apareceu com o caderninho de contas penduradas e saiu sem pagar nenhuma!'],
    runBossWin11: ['O Rei do Fiado pagou o fiado de uma vez! O boteco inteiro aplaude de pé!'],
    derrubaG: ['Ops! Escorregou um chopp da bandeja! Mas o Zeca nunca perde a pose.'],
    forkRightG: ['Direita! Trinta anos de bandeja: o Zeca conhece cada mesa!'],
    forkLeftG: ['Esquerda... era o boteco do lado! Volta, Zeca!'],
    runLevelG: ['O Zeca está mais rápido! Nível novo!'],
    alertG: ['"Zeca, o cliente da mesa sete saiu sem pagar!" O garçom largou o pano e correu!', 'Calote no Leblon! O freguês fugiu com a conta na mão e o Zeca atrás com a bandeja!'],
    porteirosG: ['O dono do boteco já está esperando no balcão com a maquininha na mão!'],
    grabG: ['PEGOU! O Zeca segurou o caloteiro pela camisa florida!', 'Conta na mesa, freguês! O Zeca não deixa fiado!'],
    escapeG: ['Conta paga, com gorjeta e tudo! O boteco respira aliviado!', 'O caloteiro pagou e ainda pediu a saideira!'],
    caughtG: ['O caloteiro sumiu na multidão do boteco! Mas o Zeca anota o rosto dele!'],
    stage9: ['Estúdio da Rede Bolha, AO VIVO! A audiência sobe a cada desvio e despenca a cada tropeço. Câmera na bancária!', 'Silêncio no estúdio... luz vermelha acesa: a perseguição é ao vivo, em rede nacional!'],
    escada: ['Escadaria! Os dois desaceleram e agora é fôlego contra fôlego!', 'Degrau, degrau, degrau... o ladrão também está cansando!'],
    tremOk: ['Entrou ANTES do apito! Espremida, mas dentro do trem das 18h!', 'Deu tempo! Prêmio cheio e um cotovelo desconhecido nas costas!'],
    tremLate: ['Pegou o trem seguinte. Chegou atrasada e o prêmio encolheu!', 'Entrou no próximo! O chefe vai olhar o relógio e o prêmio caiu!'],
    topo: ['RECORDE DE AUDIÊNCIA! O audiômetro estourou e a Rede Bolha comemora com bolo!', 'Topo da audiência! Dobraram o prêmio da bancária e vão repetir no jornal da noite!'],
    stage6: ['Dia da Greve! Nada de ônibus, o Rio inteiro a pé... e o Trombadão de olho nas bikes Laranjinha!', 'Greve geral no Centro! A cidade descobriu que tem perna, e a Rosângela tem duas bem rápidas!'],
    diff4: ['Telão da Copa na areia! A seleção do Brasilzão contra a Germânia, e a orla lotada!', 'Plantão Sangue direto do telão de Copacabana: olho no jogo e olho no arrastão!'],
    diff5: ['Réveillon na areia! Dois milhões de pessoas de branco, fogos no céu... e o arrastão querendo aproveitar!', 'Feliz Ano Novo, Copacabana! O Plantão Sangue está ao vivo da virada!'],
    diff6: ['URGENTE! O casal Kaká Brilho e Dudu Sarado terminou na areia e a orla virou um enxame de paparazzi!', 'Fofoca ao vivo! Os paparazzi invadiram Copacabana atrás do casal do momento!'],
    gol: ['GOOOL... DA GERMÂNIA! A areia ficou pistola e a próxima onda vem mais forte!', 'Mais um da Germânia! O telão treme e a galera desconta no nosso herói!', 'Que fase, seleção! Mais um gol deles e a torcida ficou brava!'],
    honra: ['GOL DE HONRA! O Brasilzão marcou e a orla explode: grana em dobro por um minuto!', 'Saiu o gol de honra! Ninguém lembra do placar, só da festa!'],
    fogos: ['QUEIMA DE FOGOS! Todo mundo olhando pro céu: grana em dobro e o arrastão distraído!', 'Fogos na orla! Os inimigos param pra ver e o herói aproveita!'],
    flash: ['FLASH! O paparazzo cegou o nosso herói por um segundo!', 'Clique, clique, FLASH! Bota um óculos escuro, campeão!'],
    flashBlock: ['O óculos escuro segurou o flash! Estilo e proteção!'],
    furo: ['FURO DE REPORTAGEM! O paparazzo largou as fotos do casal e o herói vendeu pro O Bafafá!', 'Fotos exclusivas! O Bafafá paga caro pelo furo!'],
    novela: ['Voltou a novela! O Centro esvaziou: todo mundo na frente da TV. Corre, Rosângela!'],
    intervalo: ['INTERVALO COMERCIAL! O bar inteiro saiu pra rua ao mesmo tempo!', 'Intervalo! Fila do banheiro, fila do pastel e a Rosângela no meio!'],
    confete: ['Nuvem de confete! Não dá pra ver nada, cadê o Trombadão?'],
    povo: ['PEGA LADRÃO! O pipoqueiro esticou o carrinho na frente do Trombadão!', 'O povo da rua ouviu o megafone e fechou a passagem dele!'],
    apito: ['O mestre de bateria apitou e apontou: o ladrão foi por ali!', 'PRIIII! O apito do mestre entregou o Trombadão!'],
    bikeHer: ['A Rosângela pegou uma bike Laranjinha! Pedala, bancária!', 'De bike na greve! A Rosângela encostou no ladrão!'],
    bikeHim: ['O Trombadão pegou a última bike da estação! Volta aqui!', 'O ladrão saiu pedalando! A Rosângela vai ter que correr dobrado!'],
    fork3Ok: ['Esquerda, meio ou direita? No meio do bloco ela acertou! Lá está ele, fantasiado de pirata!', 'Acertou o lado no meio do confete! O ladrão está logo ali!'],
    fork3Bad: ['Errou o lado no meio do bloco! Só tem folião de sereia aqui!', 'Lado errado! O bloco engoliu a Rosângela!'],
    garcom: ['O garçom amigo passou a rasteira no Trombadão! Freguês de casa é outra coisa!', 'Os garçons amigos fecharam a passagem do ladrão! A Rosângela é cliente da casa!'],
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
    grab: ['PEGOU! A bolsa voltou pra dona!', 'Rosângela arrancou a bolsa do larápio!'],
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
      diff: 0, showT: 0, adDay: '', adCount: 0, gear: {}, collects: 0, dishCount: 0, daily: { day: '', tasks: [], chest: false }, streak: { last: '', n: 0, best: 0 }, bicho: null, bichoLast: null, altinha: { day: '', n: 0, best: 0 }, act: actFresh(), conq: {}, ev: {}, bichoWins: 0, pedido: null, pedidos: 0, profile: { nick: '', pid: '' }, friends: {}, hunting: true, tired: 0, pique: PIQUE_MAX, piqueAcc: 0,
      kioskLevel: 1, kioskStock: 0, kioskAcc: 0, kioskBoost: 0, kioskMgr: 0, kioskPaid: 0, biz: {}, ritmo: 2, feitas: 0,
      enemy: null, bossMeter: 0, bossWins: 0, faintLeft: 0,
      kills: 0, bestiary: {}, totalGrana: 0, lastLoot: '', modelos: {}, look: { oculos: '', tenis: '' },
      area: 0, run: newRun(), sp: null, caso: null, mundo: null, lx: null,
      log: [], events: []
    };
  }
  // Saves from before phase 2 get the new fields.
  function migrate(s) { cameloFix(s); if (s.sp && s.sp.route === 'venda') fechaPedido(s); /* sold before 24 Dec 2026 with an order open: it was stuck */ if (s.tired == null) s.tired = s.hunting ? 0 : 1; /* old saves: he stopped because the pique ended, let him go back once */ if (s.sp === undefined) s.sp = null; if (s.caso === undefined) s.caso = null; if (s.mundo === undefined) s.mundo = null; if (s.lx === undefined) s.lx = null; if (!s.modelos) s.modelos = {}; if (!s.look) s.look = { oculos: '', tenis: '' }; if (s.enemy && !ENEMIES[s.enemy.id]) s.enemy = null; if (s.boia == null) s.boia = 0; if (!s.run) s.run = newRun(); if (s.area == null) s.area = 0; if (s.sun == null) s.sun = s.run.sun || 0; if (s.toalha == null) { s.toalha = 0; s.oculos = 0; } if (s.snackLeft == null) { s.snack = ''; s.snackLeft = 0; } if (s.run.fan == null) s.run.fan = 0; if (s.run.medal == null) { s.run.medal = 0; s.run.spray = 0; s.run.sprayed = 0; } if (!s.run.phase) { s.run.phase = 'chase'; s.run.ret = 0; s.run.fork = 0; } if (s.run.stage == null) { s.run.stage = 0; s.run.forkN = s.run.fork ? 1 : 0; } if (s.showT == null) s.showT = 0; if (s.adCount == null) { s.adDay = ''; s.adCount = 0; } if (!s.gear) s.gear = {}; if (s.collects == null) { s.collects = 0; s.dishCount = 0; } if (!s.daily || !s.daily.tasks) s.daily = { day: '', tasks: [], chest: false }; if (!s.streak) s.streak = { last: '', n: 0, best: 0 }; if (!s.altinha) s.altinha = { day: '', n: 0, best: 0 }; if (!s.act || !s.act.n) s.act = actFresh(); if (!s.profile) s.profile = { nick: '', pid: '' }; if (!s.friends) s.friends = {}; if (s.pedido === undefined) s.pedido = null; if (!s.pedidos) s.pedidos = 0; if (!s.conq) s.conq = {}; if (!s.ev) s.ev = {}; if (!s.lanches) s.lanches = 0; if (!s.bichoWins) s.bichoWins = 0; if (s.bicho === undefined) s.bicho = null; if (s.bichoLast === undefined) s.bichoLast = null; if (s.run.clock == null) s.run.clock = 0; if (s.run.t == null) { s.run.t = 0; s.run.aud = 0; s.run.onTime = 0; s.run.topWins = 0; } if (!s.run.byStage) s.run.byStage = {}; if (!s.run.byBoss) s.run.byBoss = {}; if (s.run.combo == null) s.run.combo = 0; if (s.run.tray == null) s.run.tray = 0; if (s.run.mood == null) s.run.mood = 0; if (s.run.door == null) s.run.door = 0; if (s.act && s.act.n && s.act.n.vagao == null) s.act.n.vagao = 0; if (s.act && s.act.vgWins == null) s.act.vgWins = 0; if (s.act && s.act.n && s.act.n.camelo == null) s.act.n.camelo = 0; if (s.act && s.act.cmWins == null) s.act.cmWins = 0; if (s.act && s.act.n && s.act.n.gringo == null) s.act.n.gringo = 0; if (s.act && s.act.grWins == null) s.act.grWins = 0; if (s.act && s.act.sandBest == null) s.act.sandBest = 0; if (!s.biz) s.biz = {}; if (!s.kioskMgr) { s.kioskMgr = 0; s.kioskPaid = 0; } if (s.kioskBoost == null) s.kioskBoost = 0; if (!DIFFS[s.diff]) s.diff = 0; if (!STAGES[s.run.stage]) s.run.stage = 0; var paced = s.ritmo === 2; if (!paced) keepPhases(s); addPhases(s, paced); return dailyFix(s); }
  // Phases added to the middle of the path later: a save already past that spot gets them as done. `feitas` counts
  // phases by position, so it moves up by one for each new phase inside it.
  function addPhases(s, paced) {
    if (paced) PHASES.forEach(function (p, i) { if (/^(sa|mk|ma|th|sb|ba|bn|bv|fc|co)/.test(p.grant || '') && s.run[p.grant] == null && i < (s.feitas || 0)) s.feitas += 1; });
    PHASES.forEach(function (p) { if (p.grant && s.run[p.grant] == null) s.run[p.grant] = pastBefore(s, p.grant) ? 1 : 0; });
  }
  // Was everything before the phase with this grant already done? Then an old save keeps what it had opened.
  function pastBefore(s, grant) { for (var i = 0; i < PHASES.length && PHASES[i].grant !== grant; i++) if (!goalMet(s, i)) return false; return true; }

  // Count the phases a save had finished under the old needs; those stay finished.
  function keepPhases(s) {
    var n = 0;
    for (; n < PHASES.length; n++) {
      var p = PHASES[n], newGrant = p.grant && s.run[p.grant] == null; // a phase added later counts if all before it were done
      if (!(newGrant || goalHave(s, n) >= OLD_NEED[n] || (n === 0 && s.bossWins > 0) || (p.grant && s.run[p.grant]))) break;
    }
    s.feitas = n; s.ritmo = 2;
  }
  function xpToNext(level) { return Math.round(70 * Math.pow(level, 2.3)); }
  function maxHp(s) { return Math.round((60 + (s.level - 1) * 12) * (1 + ABADAS[s.abada].hp)); }
  function heroAtk(s) { return (8 + (s.level - 1) * 1.45) * (1 + CORDS[s.cord].atk) * (1 + (snackFx(s).atk || 0)) * (1 + (has(s, 'som') ? GEAR.som.atk : 0)) * (1 + praia(s, 'atk', 0)); }
  function heroDef(s) { return Math.max(0, Math.min(0.6, ABADAS[s.abada].def + (snackFx(s).def || 0) + (has(s, 'som') ? GEAR.som.def : 0))); } // share of damage blocked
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
    chopp: { atk: -0.2, garcom: 0.1, ret: 3, txt: 'A altinha fica torta: -20% de ataque. Mas no Ouvidor os garçons viram amigos: às vezes passam a rasteira no ladrão, e a volta com a bolsa cai pra 3s' },
    pastel: { atk: 0.15, crit: -0.05, txt: '+15% de ataque. Mão engordurada: a bola escorrega, -5% de crítico' },
    espetinho: { def: 0.1, spd: -0.02, txt: '+10% de defesa. Pesadinho: -2% de velocidade na corrida' },
    suco: { spd: 0.03, dodge: 0.05, atk: -0.05, txt: '+3% de velocidade e +5% de desvio na corrida. Zen demais: -5% de ataque' },
    batata: { crit: 0.08, pomboX: 3, txt: '+8% de crítico. Mas os pombos querem sua batata: aparecem 3 vezes mais' },
    'bolinho-feijoada': { def: 0.12, rest: 0.06, atk: 0.08, spd: -0.06, txt: '+12% de defesa, +8% de ataque e +6% de vida entre brigas. Bate a moleza de sábado: -6% de velocidade na corrida' },
    milho: { def: 0.08, rest: 0.04, crit: -0.04, txt: '+8% de defesa e +4% de vida entre brigas. Fica no dente: -4% de crítico' },
    caldo: { atk: 0.06, spd: 0.04, def: -0.05, txt: '+6% de ataque e +4% de velocidade. Ligadão demais: -5% de defesa' },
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
  function dishCost(d, s) { return d.base ? Math.round(d.base * (1 + (s ? s.level : 1) / 4)) : Math.round(100 * Math.pow(1.6, d.lvl - 2)); }
  function dish(id) { for (var i = 0; i < KIOSK_MENU.length; i++) if (KIOSK_MENU[i].id === id) return KIOSK_MENU[i]; for (var j = 0; j < ISOPOR.length; j++) if (ISOPOR[j].id === id) return ISOPOR[j]; return null; }
  function snackFx(s) { return (s.snackLeft > 0 && DISH_FX[s.snack]) || {}; }
  function orderDish(s, id) {
    var d = dish(id);
    if (!d || d.lvl > s.kioskLevel || s.grana < dishCost(d, s)) return false;
    s.grana -= dishCost(d, s); s.snack = id; s.snackLeft = SNACK_SECS; s.dishCount = (s.dishCount || 0) + 1; return true;
  }
  function kioskMenu(s) { return KIOSK_MENU.filter(function (m) { return m.lvl <= s.kioskLevel; }); }
  function nextKioskDish(s) { for (var i = 0; i < KIOSK_MENU.length; i++) if (KIOSK_MENU[i].lvl === s.kioskLevel + 1) return KIOSK_MENU[i]; return null; }
  var KIOSK_GROWTH = 1.8; // was 2.1: the last levels were out of reach (level 17 cost 36M, about 20 years at 5 h a day); now ~3.8M in total
  function kioskUpgradeCost(s) { return Math.round(250 * Math.pow(KIOSK_GROWTH, s.kioskLevel - 1)); }
  function unlockedDiffs(s) { return DIFFS.filter(function (d) { return phaseUnlocked(s, phaseOf(0, d.id)); }); }

  /* The Rolê path (owner, 2 Dec: "precisamos criar uma ordem mais clara"): one numbered path of 8 phases that alternates
     Copacabana (jogador de altinha) and the Centro (bancária). Each phase has one goal; meeting it opens the next phase.
     Any open phase can be replayed. The Copacabana difficulties and the Ouvidor stages are now just phases on this path. */
  // Ritmo das fases (owner, 3 Dec: "equilibrar a duração das fases"): needs calibrated by simulation, ~10 min rising to ~9 h (~86 h total, as before).
  // OLD_NEED: the previous values, so a save from before keeps every phase it had finished (s.feitas).
  var OLD_NEED = [6, 1, 8, 20, 30, 0, 16, 30, 30, 25, 0, 25, 0, 0, 0, 60, 10, 38, 0, 30, 0, 0, 0, 40, 0, 43, 0, 48, 48, 80, 10, 0, 0, 0, 0];
  var PHASES = [
    { area: 0, sub: 0, goal: 'level', need: 4, goalTxt: 'Jogador de altinha no nível 4' },
    { area: 0, sub: 1, goal: 'bossWins', need: 2, goalTxt: 'Desmontar 2 Arrastões' },
    { area: 1, sub: 0, goal: 'runLevel', need: 3, goalTxt: 'Bancária no nível 3' }, // was 5 (~40 min idle); 14 opened phase 3, only 5 passed it (owner, 18 Dec)
    { area: 0, sub: 2, goal: 'level', need: 9, goalTxt: 'Jogador de altinha no nível 9' },
    // After phase 4 the path leaves Copacabana and the Centro more often (owner, 2 Dec: "as primeiras fases ainda estao
    // muito focadas no centro e copacabana, reorganize depois da 4 fase"): the Lapa is phase 5, the Central do Brasil
    // phase 8 and the Estúdio phase 17. stageBags = bags recovered in that very stage, onTime = bags back before the
    // train left, topWins = audience records.
    { area: 1, sub: 7, goal: 'stageBags', need: 30, goalTxt: 'Recuperar 30 bolsas na Lapa' },
    { area: 1, sub: 13, goal: 'stageBags', need: 40, grant: 'sa1', goalTxt: 'Fechar 40 listas da festa no Saara' },
    { area: 1, sub: 1, goal: 'runLevel', need: 12, goalTxt: 'Bancária no nível 12' },
    // grant = run field that counts the goal as met (saves that were already past this spot when the phase was added)
    { area: 1, sub: 12, goal: 'stageBags', need: 175, grant: 'pg', goalTxt: 'Recuperar 175 bolsas debaixo do granizo' },
    { area: 0, sub: 3, goal: 'level', need: 13, goalTxt: 'Jogador de altinha no nível 13' },
    { area: 1, sub: 8, goal: 'onTime', need: 300, goalTxt: 'Pegar o trem das 18h 300 vezes' },
    { area: 1, sub: 14, goal: 'stageBags', need: 270, grant: 'sa2', goalTxt: 'Fechar 270 listas de fantasia no Saara' },
    { area: 1, sub: 2, goal: 'runLevel', need: 40, goalTxt: 'Bancária no nível 40' },
    { area: 1, sub: 16, goal: 'stageBags', need: 300, grant: 'sa4', goalTxt: 'Completar 300 coleções no Saara' },
    // Geral do Maracanã, after the phase the furthest player was in (owner, 3 Dec: the Saara is phase 13 and the Rampa 14), never back to back.
    { area: 1, sub: 17, goal: 'stageBags', need: 1100, grant: 'mk1', goalTxt: 'Recuperar 1.100 vezes na Rampa do Maracanã' },
    { area: 1, sub: 20, goal: 'stageBags', need: 375, grant: 'ma1', goalTxt: 'Completar 375 treinos na orla do Leme' },
    { area: 1, sub: 10, goal: 'stageBags', need: 440, goalTxt: 'Cantar 440 músicas no Karaokê da Lapa' },
    { area: 1, sub: 3, goal: 'reiWins', need: 100, goalTxt: 'Prender o Rei do Ouvidor 100 vezes' },
    { area: 0, sub: 4, goal: 'level', need: 21, goalTxt: 'Jogador de altinha no nível 21' },
    { area: 1, sub: 18, goal: 'stageBags', need: 1500, grant: 'mk2', goalTxt: 'Recuperar 1.500 vezes na Geral debaixo de sol e chuva' },
    { area: 1, sub: 11, goal: 'stageBags', need: 1700, goalTxt: 'Cobrar 1.700 contas no Boteco do Jabuti' },
    { area: 1, sub: 21, goal: 'stageBags', need: 1200, grant: 'th1', goalTxt: 'Recuperar 1.200 bolsas na Noite de Ópera' },
    { area: 1, sub: 15, goal: 'stageBags', need: 620, grant: 'sa3', goalTxt: 'Fechar 620 listas de Natal no Saara' },
    { area: 1, sub: 22, goal: 'stageBags', need: 1500, grant: 'sb1', goalTxt: 'Recuperar 1.500 bolsas no Sambódromo' },
    { area: 1, sub: 4, goal: 'runLevel', need: 80, goalTxt: 'Bancária no nível 80' },
    { area: 1, sub: 23, goal: 'stageBags', need: 1400, grant: 'ba1', goalTxt: 'Recuperar 1.400 bolsas na barca' },
    { area: 0, sub: 5, goal: 'level', need: 29, goalTxt: 'Jogador de altinha no nível 29' },
    { area: 1, sub: 19, goal: 'stageBags', need: 2600, grant: 'mk3', goalTxt: 'Salvar a pelada 2.600 vezes na Geral' },
    { area: 1, sub: 5, goal: 'runLevel', need: 95, goalTxt: 'Bancária no nível 95' },
    { area: 0, sub: 6, goal: 'level', need: 34, goalTxt: 'Jogador de altinha no nível 34' },
    { area: 1, sub: 6, goal: 'runLevel', need: 115, goalTxt: 'Bancária no nível 115' },
    { area: 1, sub: 9, goal: 'topWins', need: 630, goalTxt: 'Bater o recorde de audiência 630 vezes' },
    { area: 1, sub: 24, goal: 'stageBags', need: 1600, grant: 'bn1', goalTxt: 'Recuperar 1.600 bolsas na Biblioteca Nacional' },
    { area: 1, sub: 25, goal: 'stageBags', need: 1900, grant: 'bv1', goalTxt: 'Recuperar 1.900 bolsas no Bondinho do Pão de Açúcar' },
    { area: 1, sub: 26, goal: 'stageBags', need: 2100, grant: 'fc1', goalTxt: 'Recuperar 2.100 bolsas na Feira de São Cristóvão' },
    { area: 1, sub: 27, goal: 'stageBags', need: 2400, grant: 'co1', goalTxt: 'Recuperar 2.400 bolsas no Corcovado (final do Rio)' },
    // São Paulo: only open after the holding/sale choice. No `grant`: an old save never gets these as already done.
    { area: 1, sub: 28, sp: true, goal: 'stageBags', need: 750, goalTxt: 'Recuperar 750 bolsas na 25 de Março' },
    { area: 1, sub: 29, sp: true, goal: 'stageBags', need: 1200, goalTxt: 'Recuperar 1.200 bolsas na Estação da Sé' },
    { area: 1, sub: 30, sp: true, goal: 'stageBags', need: 950, goalTxt: 'Recuperar 950 bolsas na Liberdade' },
    { area: 1, sub: 31, sp: true, goal: 'stageBags', need: 900, goalTxt: 'Recuperar 900 bolsas no Mercadão' },
    { area: 1, sub: 32, sp: true, goal: 'stageBags', need: 800, goalTxt: 'Recuperar 800 bolsas na Paulista' },
    { area: 1, sub: 33, sp: true, goal: 'stageBags', need: 1000, goalTxt: 'Recuperar 1.000 bolsas no Ibirapuera' },
    { area: 1, sub: 34, sp: true, goal: 'stageBags', need: 1000, goalTxt: 'Recuperar 1.000 bolsas na Marginal' },
    { area: 1, sub: 35, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Vila Madalena' },
    { area: 1, sub: 36, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Minhocão' },
    { area: 1, sub: 37, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Rua Augusta' },
    { area: 1, sub: 38, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Marquise do Ibirapuera' },
    { area: 1, sub: 39, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Marginal Pinheiros' },
    { area: 1, sub: 40, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Beco do Grafite' },
    { area: 1, sub: 41, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Brás' },
    { area: 1, sub: 42, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Ganhar 1.100 voltas do Caio nas 24 Horas de Kart' },
    { area: 1, sub: 43, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no CEASA' },
    { area: 1, sub: 44, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Concurso do Pastel' },
    { area: 1, sub: 45, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Feira da Liberdade' },
    { area: 1, sub: 46, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Véspera de Natal' },
    { area: 1, sub: 47, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Desfile do Bom Retiro' },
    { area: 1, sub: 48, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Corrida da Paulista' },
    { area: 1, sub: 49, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Noite de Autógrafos' },
    { area: 1, sub: 50, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Noite no Museu' },
    { area: 1, sub: 51, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Trem de Domingo' },
    { area: 1, sub: 52, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Ganhar 1.100 voltas do Caio na Corrida de Patins' },
    { area: 1, sub: 53, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Aula de Stand-up Paddle' },
    { area: 1, sub: 54, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Ganhar 1.100 bordos do Caio na Regata de Veleiro' },
    { area: 1, sub: 55, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Piquenique no Parque' },
    { area: 1, sub: 56, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Trilha da Neblina' },
    { area: 1, sub: 57, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Feira de Artesanato' },
    { area: 1, sub: 58, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Passeio de Barco' },
    { area: 1, sub: 59, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Rodada de Bancos' },
    { area: 1, sub: 60, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas nas Vitrines de Luxo' },
    { area: 1, sub: 61, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Visita ao Ponto' },
    { area: 1, sub: 62, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Inauguração da Boutique' },
    { area: 1, sub: 63, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Festival de Rua' },
    { area: 1, sub: 64, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Bloco de Carnaval' },
    { area: 1, sub: 65, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Noite de Ópera' },
    { area: 1, sub: 66, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Festa Italiana' },
    { area: 1, sub: 67, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Virada de Ano' },
    { area: 1, sub: 68, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Mirante' },
    { area: 1, sub: 69, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Festa no Terraço' },
    { area: 1, sub: 70, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Cinema ao Ar Livre' },
    { area: 1, sub: 71, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Feira de Natal' },
    { area: 1, sub: 72, sp: true, goal: 'stageBags', need: 600, goalTxt: 'Cantar 600 músicas no Duelo de Karaokê' },
    { area: 1, sub: 73, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Ensaio da Escola' },
    { area: 1, sub: 74, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Final da Várzea' },
    { area: 1, sub: 75, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Feira de Games' },
    { area: 1, sub: 76, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Desfile no Parque' },
    { area: 1, sub: 77, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Mercado de Flores' },
    { area: 1, sub: 78, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Feira do Livro' },
    { area: 1, sub: 79, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Festival de Caiaque' },
    { area: 1, sub: 80, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Bienal de Arte' },
    { area: 1, sub: 81, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Ganhar 1.100 voltas do Caio no Kart em Dupla' },
    { area: 1, sub: 82, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Pedido de Namoro' },
    { area: 1, sub: 83, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Apresentação para Investidores' },
    { area: 1, sub: 84, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Patinete entre Reuniões' },
    { area: 1, sub: 85, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Ganhar 1.100 páreos do Caio no Grande Prêmio' },
    { area: 1, sub: 86, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Estufa de Orquídeas' },
    { area: 1, sub: 87, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Ônibus para a Praia' },
    { area: 1, sub: 88, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Duelo de Chefs' },
    { area: 1, sub: 89, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Ano Novo Lunar' },
    { area: 1, sub: 90, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Natal da Boutique' },
    { area: 1, sub: 91, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas no Nascer do Sol' },
    { area: 1, sub: 92, sp: true, goal: 'stageBags', need: 1100, goalTxt: 'Recuperar 1.100 bolsas na Corrida por SP Inteira' },
    { area: 1, sub: 93, sp: true, mundo: true, goal: 'stageBags', need: 80, goalTxt: "Ganhar 80 perseguições em Alfama", pista: "O condutor ouviu: o ladrão assobia de trás pra frente" },
    { area: 1, sub: 94, sp: true, mundo: true, goal: 'stageBags', need: 120, goalTxt: "Ganhar 120 perseguições na Baixa", pista: "A confeiteira viu luvas roxas nas DUAS mãos" },
    { area: 1, sub: 95, sp: true, mundo: true, goal: 'stageBags', need: 120, goalTxt: "Ganhar 120 perseguições no Bairro Alto", pista: "A fadista cantou: \"foi pra uma serra com palácio e neblinaaa\"" },
    { area: 1, sub: 96, sp: true, mundo: true, goal: 'stageBags', need: 130, goalTxt: "Ganhar 130 perseguições no Rossio", pista: "O bagageiro lembra: três malas de sal grosso, sem devolver o carrinho" },
    { area: 1, sub: 97, sp: true, mundo: true, porta: 'onde', goal: 'stageBags', need: 240, goalTxt: "Ganhar 240 perseguições em Sintra", pista: "Na maçaneta do palácio: fios de um bigode torto, um lado pra cima e outro pra baixo" },
    { area: 1, sub: 98, sp: true, mundo: true, goal: 'stageBags', need: 190, goalTxt: "Ganhar 190 perseguições no Cabo da Roca", pista: "As marcas de trilho param na beira: os bondes foram embora de BARCO" },
    { area: 1, sub: 99, sp: true, mundo: true, goal: 'stageBags', need: 130, goalTxt: "Ganhar 130 perseguições em Cascais", pista: "Os pescadores viram um barco cheio de amarelo SUBINDO o rio" },
    { area: 1, sub: 100, sp: true, mundo: true, goal: 'stageBags', need: 250, goalTxt: "Ganhar 250 perseguições em Almada", pista: "O marinheiro viu luz amarela perto da TORRE, em Belém" },
    { area: 1, sub: 101, sp: true, mundo: true, goal: 'stageBags', need: 190, goalTxt: "Ganhar 190 perseguições no Campo de Santa Clara", pista: "O sino do bonde estava à venda: quem vendeu tinha as TRÊS marcas juntas" },
    { area: 1, sub: 102, sp: true, mundo: true, porta: 'quem', goal: 'stageBags', need: 300, goalTxt: "Ganhar 300 perseguições em Belém", pista: "Os bondes voltaram. \"A diretoria fica em Paris\"" },
    { area: 1, sub: 103, sp: true, mundo: true, goal: 'stageBags', need: 255, goalTxt: "Ganhar 255 perseguições no Estoril", pista: "Na areia seca há pegadas de dois chinelos... os dois do pé esquerdo" },
    { area: 1, sub: 104, sp: true, mundo: true, goal: 'stageBags', need: 280, goalTxt: "Ganhar 280 perseguições em Oeiras", pista: "A guia ouviu passar um caminhão que soluçava: \"hic... hic...\"" },
    { area: 1, sub: 105, sp: true, mundo: true, goal: 'stageBags', need: 320, goalTxt: "Ganhar 320 perseguições na Ericeira", pista: "A juíza achou um coco com canudo no caminhão das ondas" },
    { area: 1, sub: 106, sp: true, mundo: true, goal: 'stageBags', need: 215, goalTxt: "Ganhar 215 perseguições no Guincho", pista: "Venderam quarenta sacos de vento para levar as ondas a um porto com castelo no alto" },
    { area: 1, sub: 107, sp: true, mundo: true, goal: 'stageBags', need: 285, goalTxt: "Ganhar 285 perseguições na Caparica", pista: "O carregamento cheirava a peixe fresco: as ondas viajaram em caixas de peixe" },
    { area: 1, sub: 108, sp: true, mundo: true, porta: 'onde2', goal: 'stageBags', need: 210, goalTxt: "Ganhar 210 perseguições em Sesimbra", pista: "No cais ficou outra pegada: chinelo esquerdo, chinelo esquerdo" },
    { area: 1, sub: 109, sp: true, mundo: true, goal: 'stageBags', need: 355, goalTxt: "Ganhar 355 perseguições na Arrábida", pista: "Alguém deixou outro coco com canudo no mirante, ainda gelado" },
    { area: 1, sub: 110, sp: true, mundo: true, goal: 'stageBags', need: 340, goalTxt: "Ganhar 340 perseguições em Setúbal", pista: "A sardinha treinada imita o chefe das ondas: ela faz \"hic\"" },
    { area: 1, sub: 111, sp: true, mundo: true, goal: 'stageBags', need: 225, goalTxt: "Ganhar 225 perseguições em Tróia", pista: "Atrás da duna: duas marcas de chinelo esquerdo e um \"hic\" gravado no gravador do arqueólogo" },
    { area: 1, sub: 112, sp: true, mundo: true, porta: 'quem2', goal: 'stageBags', need: 555, goalTxt: "Ganhar 555 perseguições no Parque das Nações", pista: "As ondas voltaram! No fundo da banheira havia uma página molhada, com pegadas de tinta verde" },
    { area: 1, sub: 113, sp: true, mundo: true, goal: 'stageBags', need: 270, goalTxt: "Ganhar 270 perseguições no Chiado", pista: "A florista viu uma lente só, brilhando atrás de um jornal" },
    { area: 1, sub: 114, sp: true, mundo: true, goal: 'stageBags', need: 215, goalTxt: "Ganhar 215 perseguições na Biblioteca", pista: "O dicionário mais velho tem marcas de dedo em tinta verde" },
    { area: 1, sub: 115, sp: true, mundo: true, goal: 'stageBags', need: 350, goalTxt: "Ganhar 350 perseguições em Queluz", pista: "Um convidado espirrou e saiu voando uma vírgula" },
    { area: 1, sub: 116, sp: true, mundo: true, goal: 'stageBags', need: 400, goalTxt: "Ganhar 400 perseguições em Mafra", pista: "A restauradora achou mais dedos de tinta verde, desta vez numa carta de amor" },
    { area: 1, sub: 117, sp: true, mundo: true, goal: 'stageBags', need: 245, goalTxt: "Ganhar 245 perseguições em Óbidos", pista: "A livreira viu: as pegadas cheiravam a sal e iam para onde as pedras parecem páginas empilhadas" },
    { area: 1, sub: 118, sp: true, mundo: true, porta: 'onde3', goal: 'stageBags', need: 315, goalTxt: "Ganhar 315 perseguições em Peniche", pista: "Na página 48, no lugar do ponto final, tinha uma vírgula espirrada" },
    { area: 1, sub: 119, sp: true, mundo: true, goal: 'stageBags', need: 585, goalTxt: "Ganhar 585 perseguições na Nazaré", pista: "O fotógrafo revelou a foto: um reflexo de óculos com uma lente só" },
    { area: 1, sub: 120, sp: true, mundo: true, goal: 'stageBags', need: 355, goalTxt: "Ganhar 355 perseguições em Tomar", pista: "O enigma dizia: \"quem corrige o mundo suja os dedos e perde uma lente\"" },
    { area: 1, sub: 121, sp: true, mundo: true, goal: 'stageBags', need: 315, goalTxt: "Ganhar 315 perseguições em Santarém", pista: "Atrás da barraca alguém espirrou: atchim, vírgula, atchim, vírgula" },
    { area: 1, sub: 122, sp: true, mundo: true, porta: 'quem3', goal: 'stageBags', need: 235, goalTxt: "Ganhar 235 perseguições no Cais do Sodré", pista: "O livro voltou! Na última página, um azulejo desenhado... e apagado pela metade" },
    { area: 1, sub: 123, sp: true, mundo: true, goal: 'stageBags', need: 235, goalTxt: "Ganhar 235 perseguições no Museu do Azulejo", pista: "No pó branco do chão ficou uma pegada de galocha" },
    { area: 1, sub: 124, sp: true, mundo: true, goal: 'stageBags', need: 340, goalTxt: "Ganhar 340 perseguições no Metrô de Lisboa", pista: "No último vagão ficou um cheiro forte de limão" },
    { area: 1, sub: 125, sp: true, mundo: true, goal: 'stageBags', need: 750, goalTxt: "Ganhar 750 perseguições na Mouraria", pista: "De trás do lençol veio uma risada que respondia para si mesma: \"há, há, há\"" },
    { area: 1, sub: 126, sp: true, mundo: true, goal: 'stageBags', need: 470, goalTxt: "Ganhar 470 perseguições na Graça", pista: "A foto revelada mostra um caminhão levando o azul para onde tem forno de azulejo e cheiro de queijo" },
    { area: 1, sub: 127, sp: true, mundo: true, goal: 'stageBags', need: 300, goalTxt: "Ganhar 300 perseguições na Estrela", pista: "A jardineira viu galochas brancas saindo do canteiro, sem um respingo de lama" },
    { area: 1, sub: 128, sp: true, mundo: true, porta: 'onde4', goal: 'stageBags', need: 280, goalTxt: "Ganhar 280 perseguições em Azeitão", pista: "O cano do azul cheira a limão e vai para um castelo no alto do morro" },
    { area: 1, sub: 129, sp: true, mundo: true, goal: 'stageBags', need: 405, goalTxt: "Ganhar 405 perseguições em Palmela", pista: "Na torre, a risada bateu na muralha e voltou três vezes" },
    { area: 1, sub: 130, sp: true, mundo: true, goal: 'stageBags', need: 390, goalTxt: "Ganhar 390 perseguições em Évora", pista: "O vendedor de chapéu vendeu um para alguém de galochas brancas, num sol de rachar" },
    { area: 1, sub: 131, sp: true, mundo: true, goal: 'stageBags', need: 285, goalTxt: "Ganhar 285 perseguições em Alcobaça", pista: "O doceiro ouviu no cano a risada de três ecos, vindo de um aqueduto" },
    { area: 1, sub: 132, sp: true, mundo: true, porta: 'quem4', goal: 'stageBags', need: 565, goalTxt: "Ganhar 565 perseguições no Aqueduto", pista: "O azul voltou! No fundo do tanque havia uma mala com etiqueta: \"Diretoria, Paris\"" },
    { area: 1, sub: 133, sp: true, mundo: true, goal: 'stageBags', need: 310, goalTxt: "Ganhar 310 perseguições na Estação do Oriente", pista: "O carregador lembra de uma etiqueta de mala pendurada num pescoço" },
    { area: 1, sub: 134, sp: true, mundo: true, goal: 'stageBags', need: 290, goalTxt: "Ganhar 290 perseguições no Oceanário", pista: "O peixe contou, em bolhas: quem levou a mala tinha um sapato que range" },
    { area: 1, sub: 135, sp: true, mundo: true, goal: 'stageBags', need: 340, goalTxt: "Ganhar 340 perseguições na Ponte Comprida", pista: "Uma ciclista ouviu alguém dizer \"bonjur, minha gente\" com sotaque inventado" },
    { area: 1, sub: 136, sp: true, mundo: true, goal: 'stageBags', need: 440, goalTxt: "Ganhar 440 perseguições em Marvila", pista: "Dentro da mala vendida havia só uma pena cor-de-rosa e um punhado de sal: a verdadeira já foi embora" },
    { area: 1, sub: 137, sp: true, mundo: true, goal: 'stageBags', need: 475, goalTxt: "Ganhar 475 perseguições no Barreiro", pista: "A mestra do barco viu a mala rumo às salinas, onde moram as aves cor-de-rosa" },
    { area: 1, sub: 138, sp: true, mundo: true, porta: 'onde5', goal: 'stageBags', need: 405, goalTxt: "Ganhar 405 perseguições em Alcochete", pista: "A salineira confirma: a mala saiu daqui na mão de um sapato que range" },
    { area: 1, sub: 139, sp: true, mundo: true, goal: 'stageBags', need: 465, goalTxt: "Ganhar 465 perseguições em Santa Apolônia", pista: "O maquinista ouviu \"mercy bocú\" num sotaque que não é de lugar nenhum" },
    { area: 1, sub: 140, sp: true, mundo: true, goal: 'stageBags', need: 560, goalTxt: "Ganhar 560 perseguições nos Achados e Perdidos", pista: "No livro de entrada, alguém assinou com etiqueta de mala no lugar do nome. Ao lado, uma migalha de croissant" },
    { area: 1, sub: 141, sp: true, mundo: true, goal: 'stageBags', need: 460, goalTxt: "Ganhar 460 perseguições no Aeroporto", pista: "A fiscal viu no raio X: sapato com mola que range, e um convite dentro da mala" },
    { area: 1, sub: 142, sp: true, mundo: true, porta: 'quem5', goal: 'stageBags', need: 410, goalTxt: "Ganhar 410 perseguições na Pista do Aeroporto", pista: "A mala abriu! Dentro havia só um convite: \"Paris espera por você, Rosângela\"" },
    // @@PHASES
  ];
  /* Rolê pelo Mundo (docs/PLANO_LISBOA.md): phases 101+ open when phase 100 is done AND the player opened the lining of the bag
     (s.mundo). Two phases have a door: the player must decide where to go (onde) and who did it (quem). A wrong answer costs
     nothing. s.mundo = null or { onde, quem, erros }. on: true for everyone since 2026-12-23 (owner: "pode publicar"). */
  // ate: the last phase a player can see (game.js raises it on this PC while new cases are being built).
  // casos: de = index of the first phase, ate = number of the last one; its doors are the keys used in PHASES[].porta and s.mundo.
  var MUNDO = { on: true, first: 100, ate: 150, casos: [{ n: 1, nome: 'O Roubo dos Bondes', de: 100, ate: 110, onde: 'onde', quem: 'quem' }, { n: 2, nome: 'A Onda Sumida', de: 110, ate: 120, onde: 'onde2', quem: 'quem2' }, { n: 3, nome: 'O Livro que Fugiu', de: 120, ate: 130, onde: 'onde3', quem: 'quem3' }, { n: 4, nome: 'O Apagão dos Azulejos', de: 130, ate: 140, onde: 'onde4', quem: 'quem4' }, { n: 5, nome: 'A Mala da Diretoria', de: 140, ate: 150, onde: 'onde5', quem: 'quem5' }],
    certo: { onde: 'sintra', quem: 'barao', onde2: 'sesimbra', quem2: 'almirante', onde3: 'peniche', quem3: 'errata', onde4: 'azeitao', quem4: 'alvejante', onde5: 'alcochete', quem5: 'comandante' },
    opcoes: { onde: ['cascais', 'sintra', 'almada'], quem: ['maestro', 'conde', 'barao', 'colecionador'], onde2: ['arrabida', 'setubal', 'sesimbra'], quem2: ['surfista', 'almirante', 'mergulhador', 'sereio'], onde3: ['peniche', 'nazare', 'tomar'], quem3: ['bibliotecario', 'poeta', 'tradutora', 'errata'], onde4: ['palmela', 'azeitao', 'evora'], quem4: ['fotografo', 'pintor', 'alvejante', 'confeiteiro'], onde5: ['montijo', 'cacilhas', 'alcochete'], quem5: ['leiloeiro', 'comandante', 'maquinista', 'piloto'] },
    // three marks per case, in the order of `marcas`; only the culprit has all of them
    marcas: { quem: ['luvas roxas', 'bigode torto', 'assobio'], quem2: ['dois chinelos do pé esquerdo', 'coco com canudo', 'soluço'], quem3: ['óculos de uma lente', 'dedos de tinta', 'espirro de vírgula'], quem4: ['galochas brancas', 'cheiro de limão', 'risada com eco'], quem5: ['etiqueta no pescoço', 'sapato que range', 'sotaque inventado'] },
    suspeitos: { quem: { maestro: [1, 0, 1], conde: [0, 1, 1], colecionador: [1, 1, 0], barao: [1, 1, 1] }, quem2: { surfista: [1, 1, 0], mergulhador: [0, 1, 1], sereio: [1, 0, 1], almirante: [1, 1, 1] }, quem3: { bibliotecario: [1, 1, 0], poeta: [0, 1, 1], tradutora: [1, 0, 1], errata: [1, 1, 1] }, quem4: { fotografo: [1, 1, 0], pintor: [0, 1, 1], confeiteiro: [1, 0, 1], alvejante: [1, 1, 1] }, quem5: { leiloeiro: [1, 1, 0], maquinista: [0, 1, 1], piloto: [1, 0, 1], comandante: [1, 1, 1] } } };
  function mundoCaso(i) { return MUNDO.casos.filter(function (c) { return i >= c.de && i < c.ate; })[0] || null; } // the case of phase index i
  function mundoReady(s) { return MUNDO.on && !!s.sp && !s.mundo && phaseUnlocked(s, MUNDO.first - 1) && goalMet(s, MUNDO.first - 1); }
  function mundoStart(s) { if (!mundoReady(s)) return false; s.mundo = { onde: 0, quem: 0, erros: 0 }; return true; }
  function mundoPorta(s) { // the decision waiting now: 'onde', 'quem' or ''
    if (!MUNDO.on || !s.mundo) return '';
    for (var i = MUNDO.first; i < Math.min(MUNDO.ate, PHASES.length); i++) { var p = PHASES[i].porta; if (p && !s.mundo[p]) return i > MUNDO.first && phaseUnlocked(s, i - 1) && goalMet(s, i - 1) ? p : ''; }
    return '';
  }
  function mundoGuess(s, id) { // null = nothing to decide; true/false = right or wrong
    var p = mundoPorta(s); if (!p || MUNDO.opcoes[p].indexOf(id) < 0) return null;
    if (id !== MUNDO.certo[p]) { s.mundo.erros += 1; return false; }
    s.mundo[p] = 1; return true;
  }
  function mundoPistas(s, caso) { // the clues of one case (default: the case of the last open phase)
    caso = caso || mundoCaso(openPhases(s) - 1); if (!s.mundo || !caso) return [];
    return PHASES.filter(function (p, i) { return i >= caso.de && i < caso.ate && p.mundo && phaseUnlocked(s, i) && goalMet(s, i); }).map(function (p) { return p.pista; });
  }

  function phaseOf(area, sub) { for (var i = 0; i < PHASES.length; i++) if (PHASES[i].area === area && PHASES[i].sub === sub) return i; return -1; }
  function phaseName(i) { var p = PHASES[i]; return p.area === 0 ? 'Copacabana · ' + DIFFS[p.sub].name : (STAGES[p.sub].place || 'Centro') + ' · ' + STAGES[p.sub].name; }
  function goalHave(s, i) { var g = PHASES[i].goal; return g === 'level' ? s.level : g === 'bossWins' ? s.bossWins : g === 'runLevel' ? s.run.level : g === 'stageBags' ? (s.run.byStage[PHASES[i].sub] || 0) : g === 'onTime' ? s.run.onTime : g === 'topWins' ? s.run.topWins : s.run.bossWins; }
  // Beating an Arrastão also counts for phase 1 (in real play it takes ~100 kills, far past level 6).
  function goalMet(s, i) { return i < (s.feitas || 0) || goalHave(s, i) >= PHASES[i].need || (i === 0 && s.bossWins > 0) || !!(PHASES[i].grant && s.run[PHASES[i].grant]); }
  function phaseUnlocked(s, i) {
    if (i < 0 || i >= PHASES.length) return false;
    if (PHASES[i].sp && !(SP.on && s.sp)) return false;
    if (PHASES[i].mundo && (!(MUNDO.on && s.mundo) || i >= MUNDO.ate)) return false;
    for (var k = 0; k < i; k++) if (!goalMet(s, k)) return false;
    if (PHASES[i].mundo) for (k = MUNDO.first; k <= i; k++) if (PHASES[k].porta && !s.mundo[PHASES[k].porta]) return false; // a decision the player has not made yet
    return true;
  }
  function openPhases(s) { var n = 0; while (n < PHASES.length && phaseUnlocked(s, n)) n++; return n; }
  function pathLen(s) { return MUNDO.on && s.mundo ? Math.min(MUNDO.ate, PHASES.length) : SP.on && s.sp ? MUNDO.first : SP.rioPhases; } // phases the player can see
  function currentPhase(s) { return phaseOf(s.area, s.area === 0 ? s.diff : s.run.stage); }
  function setPhase(s, i) {
    if (!phaseUnlocked(s, i)) return false;
    var p = PHASES[i];
    if (p.area === 1) { s.run.stage = p.sub; if (s.area === 1) { if (!s.run.stun) startRun(s); } else setArea(s, 1); }
    else { s.diff = p.sub; s.enemy = null; setArea(s, 0); }
    spSync(s);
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
      var pool = Object.keys(ENEMIES).filter(function (k) { var e = ENEMIES[k]; return !e.boss && (e.minDiff || 0) <= s.diff && !(e.noNight && d.fogos) && !(e.onlyNight && !d.fogos); });
      var px = snackFx(s).pomboX || 1, wt = function (k) { return ENEMIES[k].weight * (k === 'pombo-brigao' ? px : 1) * (k === 'ladrao-canga' && has(s, 'canga') ? GEAR.canga.cangaX : 1); };
      var total = pool.reduce(function (a, k) { return a + wt(k); }, 0);
      var r = rand(s) * total;
      id = pool[pool.length - 1];
      for (var i = 0; i < pool.length; i++) { r -= wt(pool[i]); if (r < 0) { id = pool[i]; break; } }
    }
    var e = ENEMIES[id];
    var viral = !e.boss && rand(s) < VIRAL_CHANCE;
    var lv = 1 + (s.level - 1) * 0.18, gm = d.mult * (1 + TELAO.step * praia(s, 'gol', 1) * copaShow(s).gols);
    var hp = Math.round(e.hp * gm * lv * (viral ? 3 : 1));
    var atk = e.atk * gm * (1 + (s.level - 1) * 0.16) * (viral ? 2 : 1);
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
    var sh = copaShow(s), mult = d.reward * (en.viral ? 5 : 1) * (sh.honra || sh.fogos ? FOGOS.grana : 1);
    if (base.flash && rand(s) < PAPARAZZO.furo * praia(s, 'furo', 1)) { mult *= 3; event(s, 'furo'); }
    var xp = Math.round(base.xp * mult * (1 + (s.level - 1) * 0.05) * (1 + lookFx(s, 'xp')));
    var grana = Math.round(base.grana * mult * (1 + (s.level - 1) * 0.04) * (0.8 + rand(s) * 0.4) * (has(s, 'canga') ? 1 + GEAR.canga.grana : 1) * (1 + praia(s, 'premio', 0)) * (1 + topFx(s, 'ouro', 0)) * (1 + lookFx(s, 'grana')));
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
    else s.bossMeter = Math.min(BOSS_KILLS, s.bossMeter + 1 + (s.kills % praia(s, 'chefe', Infinity) === 0 ? 1 : 0));
    event(s, 'kill', { id: en.id, viral: en.viral, grana: grana });
    gainXp(s, xp);
    s.enemy = null;
  }

  /* Advance one second of game time. */
  function tick(s) {
    if (s.biz) bizTick(s);
    spPay(s, 1); lxPay(s, 1);
    // Kiosk sells all the time, up to its cap.
    var rate = kioskNow(s), cap = kioskRate(s) * KIOSK_CAP_H + (rate - kioskRate(s)) * KIOSK_BOOST.secs / 3600; // the boost's extra fits on top of a full till
    if (s.kioskBoost > 0) s.kioskBoost -= 1;
    if (s.sp) {} // after São Paulo the kiosk is part of the holding, or sold
    else if (s.kioskMgr) { // the manager takes the money as it comes in and keeps her cut; no 8h limit
      s.kioskAcc += rate * (1 - KIOSK_MGR.cut) / 3600;
      if (s.kioskAcc >= 1) { var km = Math.floor(s.kioskAcc); s.kioskAcc -= km; s.grana += km; s.totalGrana += km; s.kioskPaid += km; }
    } else if (s.kioskStock < cap) {
      s.kioskAcc += rate / 3600;
      if (s.kioskAcc >= 1) { var add = Math.floor(s.kioskAcc); s.kioskAcc -= add; s.kioskStock = Math.min(cap, s.kioskStock + add); }
    }

    if (s.pedido && s.pedido.left > 0) s.pedido.left -= 1;

    if (!s.hunting || s.pique <= 0) {
      if (s.hunting && s.pique <= 0) { s.hunting = false; s.tired = 1; event(s, 'tired'); }
      s.piqueAcc += has(s, 'cadeira') ? GEAR.cadeira.regen : 1;
      if (s.piqueAcc >= PIQUE_REGEN_SEC) { s.piqueAcc = 0; s.pique = Math.min(PIQUE_MAX, s.pique + 1); if (s.pique >= PIQUE_BACK) wakeUp(s); }
      s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * 0.02);
      s.enemy = null;
      return;
    }

    // Hunting uses 1 minute of pique per 60 seconds.
    s.piqueAcc += 1;
    if (s.piqueAcc >= 60) {
      s.piqueAcc = 0; s.pique -= 1;
      if (s.pique <= 0) { s.pique = 0; s.hunting = false; s.tired = 1; s.enemy = null; event(s, 'tired'); return; }
    }

    if (s.sun > 0) s.sun -= 1; // the protetor wears off only while out on the rolê
    if (s.snackLeft > 0) s.snackLeft -= 1;
    if (s.area === 1) { runTick(s); return; }
    var dd = DIFFS[s.diff];
    if (dd.telao || dd.fogos) { // the show clock of phases 9 and 11 (moves only while out on the rolê)
      s.showT = ((s.showT || 0) + 1) % TELAO.cycle;
      if (dd.telao) { var tc = s.showT % TELAO.cycle; if (tc && tc % TELAO.goalEvery === 0 && tc <= TELAO.max * TELAO.goalEvery) event(s, tc === TELAO.max * TELAO.goalEvery ? 'honra' : 'gol', tc / TELAO.goalEvery); }
      if (dd.fogos && s.showT % FOGOS.every === FOGOS.every - FOGOS.secs) event(s, 'fogos');
    }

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
    if (s.enemy.daze) { s.enemy.daze = 0; s.lastHit = { dmg: 0, miss: true }; } // dazed by the paparazzo's flash
    else if (foe.distract && rand(s) < foe.distract) { s.lastHit = { dmg: 0, miss: true }; event(s, 'miss'); }
    else {
    var crit = rand(s) < 0.1 + OCULOS[s.oculos].crit + lookFx(s, 'crit') + (snackFx(s).crit || 0) + praia(s, 'crit', 0) ? 2 : 1;
    var dmg = heroAtk(s) * (0.85 + rand(s) * 0.3) * crit * (foe.sea ? 1 + praia(s, 'maratk', 0) : 1);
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
    if (dd.fogos && copaShow(s).fogos) taken *= FOGOS.atk; // everyone is looking at the fireworks
    taken *= topFx(s, 'escudo', 1) * praia(s, 'leve', 1) * (ENEMIES[s.enemy.id].sea ? praia(s, 'mar', 1) : 1) * (s.enemy.id === 'agua-viva' ? praia(s, 'agua', 1) : 1);
    var en0 = ENEMIES[s.enemy.id];
    if (en0.boom && rand(s) < en0.boom) { taken *= 1.8; event(s, 'estouro'); } // the rocket goes off
    s.hp -= taken;
    if (en0.flash && rand(s) < en0.flash * praia(s, 'flash', 1)) { if (rand(s) < s.oculos / 3) event(s, 'flashBlock'); else { s.enemy.daze = 1; event(s, 'flash'); } }
    if (en0.burn && !(s.sun > 0) && !snackFx(s).noBurn && s.pique > 1 && rand(s) < en0.burn * praia(s, 'burn', 1)) { s.pique -= 1; s.burns = (s.burns || 0) + 1; event(s, 'burn'); }

    if (s.autoMate && s.hp < maxHp(s) * 0.4 && s.mates > 0) {
      s.mates -= 1; s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * (has(s, 'pochete') ? GEAR.pochete.mate : 0.6)); event(s, 'mate');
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
    var before = { level: s.level, grana: s.grana, kills: s.kills, kiosk: s.kioskStock, kioskPaid: s.kioskPaid || 0, biz: bizStockTotal(s), bossWins: s.bossWins, escapes: s.run.escapes, caught: s.run.caught, runLevel: s.run.level, runBoss: s.run.bossWins };
    for (var i = 0; i < capped; i++) tick(s);
    if (secs > capped) gainPique(s, Math.floor((secs - capped) * (has(s, 'cadeira') ? GEAR.cadeira.regen : 1) / PIQUE_REGEN_SEC)); // past the 8h he only rests
    spPay(s, Math.min(secs, SP.saleHours * 3600) - capped); lxPay(s, Math.min(secs, LX.saleHours * 3600) - capped);
    s.lastTick += secs * 1000;
    return {
      secs: secs, capped: capped,
      levels: s.level - before.level, grana: s.grana - before.grana,
      kills: s.kills - before.kills, kiosk: s.kioskStock - before.kiosk, kioskPaid: (s.kioskPaid || 0) - before.kioskPaid, biz: bizStockTotal(s) - before.biz, bossWins: s.bossWins - before.bossWins,
      escapes: s.run.escapes - before.escapes, caught: s.run.caught - before.caught,
      runLevels: s.run.level - before.runLevel, runBossWins: s.run.bossWins - before.runBoss
    };
  }

  /* Player actions. Each returns true if it worked. */
  function buyCord(s) { var n = CORDS[s.cord + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.cord += 1; return true; }
  function buyAbada(s) { var n = ABADAS[s.abada + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.abada += 1; return true; }
  function buyBoia(s) { if (s.boia || s.grana < BOIA.cost) return false; s.grana -= BOIA.cost; s.boia = 1; return true; }
  function buyMates(s, n) { var c = mateCost(s, n); if (s.grana < c) return false; s.grana -= c; s.mates += n; lanche(s); return true; }
  function lanche(s) { if (spCity(s) === 'sp') s.lanches = (s.lanches || 0) + 1; } // orders at the Camelô do Terminal (São Paulo and Lisbon)
  function setArea(s, a) {
    if (a === 1 && !ouvidorOpen(s)) return false;
    if (a !== 0 && a !== 1) return false;
    if (s.area === a) return true;
    s.area = a; s.enemy = null; spSync(s);
    if (a === 1 && !s.run.stun) startRun(s);
    return true;
  }
  function buyPanetone(s) {
    if (!ouvidorOpen(s) || s.grana < DEZ.panetone.cost || s.pique >= PIQUE_MAX) return false;
    s.grana -= DEZ.panetone.cost; gainPique(s, DEZ.panetone.pique); return true;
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
    var c = biscoitoCost(s); if (s.grana < c || s.pique >= PIQUE_MAX) return false;
    s.grana -= c; gainPique(s, BISCOITO.pique); lanche(s); return true;
  }
  function collectKiosk(s) { var g = s.kioskStock; if (g <= 0) return 0; s.grana += g; s.totalGrana += g; s.kioskStock = 0; s.collects = (s.collects || 0) + 1; return g; }
  function hireKioskMgr(s) {
    if (s.sp || s.kioskMgr || s.kioskLevel < KIOSK_MGR.level || s.grana < KIOSK_MGR.cost) return false;
    s.grana -= KIOSK_MGR.cost; s.kioskMgr = 1;
    if (!collectKiosk(s)) s.collects = (s.collects || 0) + 1; // today's "collect the till" mission must not get stuck
    return true;
  }
  function upgradeKiosk(s) { var c = kioskUpgradeCost(s); if (spSold(s) || spCity(s) === 'sp' || s.grana < c) return false; s.grana -= c; s.kioskLevel += 1; return true; }
  /* Negócios cariocas (owner, 3 Dec: "transformar a tab quiosque em um jogo de criar diferentes negócios cariocas").
     Seu Tião's kiosk is unchanged; these thirteen add income (owner, 4 Dec: farinha, açaí, pastel and the plant shop added). `fase` = phase of the Caminho that must be open (owner,
     4 Dec: the salão needed player level 25, which only Copacabana raises, so it came very late). Events are counted in the tick and only the player's choice
     rolls the dice, so offline == live holds and nothing here moves the random stream unless the player acts. */
  var BIZ_MAX = 10, BIZ_CAP_H = 8, BIZ_EVENT_SECS = 7200, BIZ_MGR_LEVEL = 5, BIZ_MGR_CUT = 0.1;
  var BIZ = [
    { id: 'mate', emoji: '🧉', name: 'Carrinho de Mate e Biscoito Bobo', fase: 2, open: 2000, base: 170,
      ev: { title: 'Sol de rachar!', a: 'Reforçar o estoque', ah: 1, b: 'Esperar o calor apertar', p: 0.6, bh: 2.5, ok: 'A praia ferveu e o mate sumiu!', fail: 'Veio o toró e o estoque virou prejuízo.' } },
    { id: 'farinha', emoji: '🌾', name: 'Empório da Farinha de Mandioca', fase: 3, open: 3500, base: 230,
      ev: { title: 'Saco de farinha furado!', a: 'Varrer e costurar o saco', ah: 0.8, b: 'Vender como farofa pronta', p: 0.6, bh: 2.6, ok: 'A farofa da casa virou febre no almoço de domingo!', fail: 'Farofa sem tempero ninguém quis. Foi tudo pros pombos.' } },
    { id: 'cadeira', emoji: '⛱️', name: 'Aluguel de Cadeira e Guarda-sol', fase: 4, open: 6000, base: 450,
      ev: { title: 'O vento levou o guarda-sol!', a: 'Correr atrás', ah: 1, b: 'Cobrar do banhista', p: 0.5, bh: 3, ok: 'O banhista pagou sem discutir.', fail: 'Deu bate-boca e a freguesia foi embora.' } },
    { id: 'camelo', emoji: '🧢', name: 'Camelô da Uruguaiana', fase: 6, open: 12000, base: 800,
      ev: { title: 'Olha o rapa!', a: 'Juntar a lona', ah: 0.5, b: 'Arriscar mais uma venda', p: 0.55, bh: 3, ok: 'O rapa passou direto. Venda recorde!', fail: 'O rapa levou a mercadoria.' } },
    { id: 'verde', emoji: '🪴', name: 'Floricultura Mato Verde', fase: 7, open: 16000, base: 1000,
      ev: { title: 'Encomenda de casamento!', a: 'Entregar os vasos de sempre', ah: 1, b: 'Montar um arco de samambaia gigante', p: 0.6, bh: 2.6, ok: 'A noiva chorou de emoção. Choveu encomenda!', fail: 'O arco desabou em cima do bolo. Ninguém pagou.' } },
    { id: 'jornal', emoji: '📰', name: 'Banca de Jornal O Bafafá', fase: 8, open: 20000, base: 1200,
      ev: { title: 'Manchete bombástica!', a: 'Vender muito', ah: 1, b: 'Subir o preço', p: 0.6, bh: 2.5, ok: 'Ninguém reclamou: a fofoca valia.', fail: 'Era barriga do jornal. Freguês quer o dinheiro de volta.' } },
    { id: 'podrao', emoji: '🌭', name: 'Trailer de Podrão', fase: 10, open: 40000, base: 2200,
      ev: { title: 'Fila da madrugada', a: 'Despachar rápido', ah: 1, b: 'Caprichar no podrão', p: 0.65, bh: 2.2, ok: 'Viralizou: "o melhor podrão do Rio".', fail: 'Demorou tanto que a fila desistiu.' } },
    { id: 'salao', emoji: '💅', name: 'Salão Unha & Fofoca', fase: 12, open: 90000, base: 4600,
      ev: { title: 'Cliente com babado', a: 'Atender mais gente', ah: 1, b: 'Parar pra ouvir', p: 0.6, bh: 2.5, ok: 'O babado era forte: salão lotado a semana toda.', fail: 'O babado era sobre o próprio salão. Climão.' } },
    { id: 'acai', emoji: '🍇', name: 'Açaí na Tigela da Orla', fase: 13, open: 150000, base: 8000,
      ev: { title: 'Acabou o gelo!', a: 'Buscar gelo no quiosque', ah: 1, b: 'Inventar o açaí batido "cremoso"', p: 0.55, bh: 2.8, ok: 'O "cremoso" fez fila até o posto 6!', fail: 'Virou suco roxo. A galera da academia reclamou.' } },
    { id: 'rifa', emoji: '🎟️', name: 'Barraca da Rifa do Bicho', fase: 15, open: 250000, base: 12000,
      ev: { title: 'Dia de sorteio na quermesse', a: 'Sortear logo', ah: 1, b: 'Vender mais um bloco de rifas', p: 0.55, bh: 2.8, ok: 'Esgotou tudo! O jacaré de pelúcia fez sucesso.', fail: 'A galera cansou de esperar o sorteio.' } },
    { id: 'roda', emoji: '🥁', name: 'Roda de Samba do Boteco', fase: 19, open: 600000, base: 27000,
      ev: { title: 'O cavaquinho não veio', a: 'Pagar um substituto', ah: 0.8, b: 'Improvisar no gogó', p: 0.5, bh: 3.2, ok: 'A roda pegou fogo no improviso!', fail: 'Desafinou geral e a mesa pediu a conta.' } },
    { id: 'pastel', emoji: '🥟', name: 'Pastel com Caldo de Cana da Feira', fase: 21, open: 900000, base: 40000,
      ev: { title: 'A moenda da cana travou', a: 'Vender só pastel', ah: 0.9, b: 'Moer na força do braço', p: 0.5, bh: 3.2, ok: 'Caldo de cana feito no muque: a feira inteira veio ver!', fail: 'O braço cansou antes da fila. Teve pastel sem caldo.' } },
    { id: 'barracao', emoji: '🎭', name: 'Barracão de Fantasia', fase: 23, open: 1200000, base: 50000,
      ev: { title: 'O ensaio é amanhã!', a: 'Entregar o que dá', ah: 1, b: 'Virar a noite', p: 0.6, bh: 2.5, ok: 'Fantasias prontas e lindas. Pagaram na hora.', fail: 'Dormiu em cima das lantejoulas.' } },
    { id: 'cafe', emoji: '☕', name: 'Café do Theatro', fase: 25, open: 2000000, base: 100000,
      ev: { title: 'Intervalo da ópera!', a: 'Servir o que tem', ah: 1, b: 'Lançar o cafezinho da soprano', p: 0.6, bh: 2.5, ok: 'A fila deu a volta no saguão e a soprano pediu bis!', fail: 'O sino tocou antes do café esfriar. Sobrou xícara.' } },
    { id: 'camarote', emoji: '🥂', name: 'Camarote da Avenida', fase: 27, open: 3500000, base: 160000,
      ev: { title: 'Chegou a ala dos famosos!', a: 'Abrir a porta normal', ah: 1, b: 'Fazer tapete vermelho', p: 0.55, bh: 2.8, ok: 'Foto na avenida e camarote lotado até a Apoteose!', fail: 'O tapete engatou no salto de alguém. Climão.' } },
    { id: 'barca', emoji: '🥪', name: 'Lanchonete da Barca', fase: 29, open: 6000000, base: 270000,
      ev: { title: 'Barca balançando!', a: 'Segurar as bandejas', ah: 0.9, b: 'Vender o pastel de ondas', p: 0.55, bh: 3, ok: 'Quem estava enjoado comprou o antienjoo e levou o lanche!', fail: 'Uma onda veio e o café virou cartão-postal de Niterói.' } },
    { id: 'estudio', emoji: '📺', name: 'Estúdio Fofoca ao Vivo', fase: 31, open: 10000000, base: 440000,
      ev: { title: 'Furo de última hora!', a: 'Soltar a nota normal', ah: 1, b: 'Entrar ao vivo agora', p: 0.6, bh: 2.7, ok: 'A audiência bateu recorde e o patrocinador mandou a cota extra!', fail: 'Entrou ao vivo com o microfone desligado. Ninguém ouviu.' } },
    // São Paulo (owner, 7 Dec): same management as Rio, own wallet, about 48 h to pay back at level 1.
    { id: 'box25', sp: true, emoji: '🛍️', name: 'Box na 25 de Março', fase: 36, open: 20000000, base: 420000,
      ev: { title: 'Chegou o caminhão de capinhas!', a: 'Vender no preço de sempre', ah: 1, b: 'Lançar o pacote de três', p: 0.6, bh: 2.5, ok: 'Sacoleira levou a carga inteira!', fail: 'Eram capinhas de um celular que ninguém tem.' } },
    { id: 'padoca', sp: true, emoji: '🥖', name: 'Padoca da Rosa', fase: 37, open: 35000000, base: 730000,
      ev: { title: 'Fila do pão na chapa!', a: 'Atender no ritmo', ah: 1, b: 'Inventar o pingado gigante', p: 0.6, bh: 2.5, ok: 'Virou a padoca do bairro inteiro!', fail: 'O pingado transbordou no notebook do cliente.' } },
    { id: 'yaki', sp: true, emoji: '🍜', name: 'Yakisoba da Calçada', fase: 38, open: 60000000, base: 1250000,
      ev: { title: 'Começou a garoa!', a: 'Puxar o toldo', ah: 0.9, b: 'Anunciar caldo pro frio', p: 0.55, bh: 2.8, ok: 'Fila de guarda-chuva dando a volta na praça!', fail: 'Abriu o sol e ninguém quis caldo.' } },
    { id: 'truck', sp: true, emoji: '🥪', name: 'Food Truck de Mortadela', fase: 39, open: 100000000, base: 2100000,
      ev: { title: 'Festival de rua!', a: 'Estacionar no lugar de sempre', ah: 1, b: 'Disputar a vaga da frente', p: 0.55, bh: 2.8, ok: 'Primeiro da fila: vendeu até a peça de enfeite!', fail: 'Levou multa e perdeu o almoço.' } },
    { id: 'moto', sp: true, emoji: '🏍️', name: 'Frota de Motoboy', fase: 41, open: 170000000, base: 3500000,
      ev: { title: 'Temporal na cidade!', a: 'Entregar com calma', ah: 0.8, b: 'Cobrar taxa de chuva', p: 0.5, bh: 3, ok: 'Todo mundo pagou pra não sair de casa!', fail: 'A frota inteira parou debaixo do viaduto.' } },
    { id: 'cowork', sp: true, emoji: '💻', name: 'Coworking da Garoa', fase: 43, open: 280000000, base: 5800000,
      ev: { title: 'Uma startup quer o andar inteiro!', a: 'Alugar o de sempre', ah: 1, b: 'Aceitar pagamento em ações', p: 0.4, bh: 4, ok: 'A startup vendeu por uma fortuna!', fail: 'A startup virou um grupo de mensagem.' } },
    // owner, 11 Dec: "qdo ela tiver os 20 itens, devemos abrir a opção de abrir uma loja". Opens only with every Camelô upgrade.
    { id: 'lojarosa', sp: true, camelo: true, emoji: '🏬', name: 'Loja da Rosângela', fase: 36, open: 450000000, base: 9400000,
      ev: { title: 'Fila na porta da loja!', a: 'Atender com calma', ah: 1, b: 'Fazer liquidação relâmpago', p: 0.5, bh: 3, ok: 'Vendeu o estoque inteiro em uma hora!', fail: 'A liquidação virou empurra-empurra e quebraram a vitrine.' } },
    // owner, 12 Dec: "revise os negocios e crie mais negocios em sao paulo": three to fill the 43 -> 51 gap, one for the Liberdade revisit.
    { id: 'brecho', sp: true, emoji: '🧥', name: 'Brechó da Augusta', fase: 45, open: 360000000, base: 7500000,
      ev: { title: 'Chegou um casaco de vó com cara de antigo!', a: 'Pôr na arara normal', ah: 1, b: 'Leiloar no grupo da Augusta', p: 0.55, bh: 2.8, ok: 'Três estilistas brigaram pelo casaco!', fail: 'Era cortina velha costurada. Ninguém deu lance.' } },
    { id: 'bike', sp: true, emoji: '🚲', name: 'Bicicletaria do Pedal', fase: 47, open: 460000000, base: 9600000,
      ev: { title: 'Pneu furado em massa na ciclovia!', a: 'Remendar na ordem da fila', ah: 1, b: 'Lançar o socorro de bike em 10 minutos', p: 0.55, bh: 2.8, ok: 'A ciclovia inteira virou cliente!', fail: 'A bike do socorro furou o pneu no caminho.' } },
    { id: 'galeria', sp: true, emoji: '🎨', name: 'Galeria do Beco', fase: 48, open: 520000000, base: 10800000,
      ev: { title: 'Um colecionador quer uma tela gigante!', a: 'Vender os quadrinhos de sempre', ah: 1, b: 'Pintar a tela gigante ao vivo', p: 0.5, bh: 3, ok: 'Vendeu a tela ainda molhada!', fail: 'Choveu e a tela escorreu pela calçada.' } },
    // owner, 11 Dec: "precisamos criar mais negocios que acompanhem a evolucao do jogo" (docs/PLANO_SP_51_100.md)
    { id: 'frutas', sp: true, emoji: '🍉', name: 'Banca de Frutas do CEASA', fase: 51, open: 750000000, base: 15500000,
      ev: { title: 'Chegou a safra da manga!', a: 'Vender no preço de sempre', ah: 1, b: 'Fazer a promoção da caixa fechada', p: 0.55, bh: 2.8, ok: 'Os restaurantes levaram tudo de madrugada!', fail: 'Era manga verde. Ninguém quis.' } },
    { id: 'mochi', sp: true, emoji: '🍡', name: 'Doceria do Mochi da Liberdade', fase: 53, open: 960000000, base: 20000000,
      ev: { title: 'Fila do mochi de morango!', a: 'Fazer no ritmo de sempre', ah: 1, b: 'Lançar o mochi gigante de pote', p: 0.55, bh: 2.8, ok: 'Virou foto obrigatória da feira de domingo!', fail: 'O mochi gigante grudou na mesa e no cliente.' } },
    // owner, 12 Dec, with phases 54-56 (docs/PLANO_SP_51_100.md)
    { id: 'atelie', sp: true, emoji: '🧵', name: 'Ateliê de Costura do Bom Retiro', fase: 55, open: 1200000000, base: 25000000,
      ev: { title: 'Uma noiva quer o vestido pra amanhã!', a: 'Fazer o modelo de sempre', ah: 1, b: 'Virar a noite num vestido de cauda', p: 0.5, bh: 3, ok: 'A noiva chorou de alegria e mandou as madrinhas!', fail: 'A cauda ficou maior que a igreja.' } },
    // owner, 14 Dec: plan docs/PLANO_SP_51_100.md, phase 58 (Café da Livraria, 2 bi)
    { id: 'livraria', sp: true, emoji: '📚', name: 'Café da Livraria', fase: 58, open: 2000000000, base: 41000000,
      ev: { title: 'Um autor famoso marcou o lançamento no café!', a: 'Servir o cafezinho de sempre', ah: 1, b: 'Fazer a noite de autógrafos com bolo', p: 0.55, bh: 2.8, ok: 'A fila deu duas voltas no quarteirão!', fail: 'O autor não veio e o bolo ficou pra gente.' } },
    // owner, 12 Dec: "um omakase pequeno e exclusivo no itaim", then "na fase 60"
    { id: 'omakase', sp: true, emoji: '🍣', name: 'Omakase do Itaim', fase: 60, open: 2250000000, base: 47000000,
      ev: { title: 'Chegou um peixe raro no mercado!', a: 'Servir no menu de sempre', ah: 1, b: 'Fazer um jantar secreto só com reserva', p: 0.5, bh: 3, ok: 'A lista de espera passou de três meses!', fail: 'Ninguém achou o endereço secreto. Balcão vazio.' } },
    // owner plan 11 Dec, phase 61: Escola de Stand-up Paddle at the Guarapiranga (3,3 bi)
    { id: 'standup', sp: true, emoji: '🏄', name: 'Escola de Stand-up Paddle', fase: 61, open: 3300000000, base: 68000000,
      ev: { title: 'Uma turma de empresa quer aula de domingo!', a: 'Dar a aula de sempre', ah: 1, b: 'Fechar o lago pra uma regata de equipes', p: 0.5, bh: 3, ok: 'A empresa fechou o ano inteiro de aulas!', fail: 'Choveu e a turma inteira caiu na água de roupa.' } },
    { id: 'artesanato', sp: true, emoji: '🏺', name: 'Banca de Artesanato de Embu', fase: 65, open: 5400000000, base: 112000000,
      ev: { title: 'Uma decoradora quer encomendar cem peças!', a: 'Vender as peças de sempre', ah: 1, b: 'Fazer a encomenda sob medida', p: 0.5, bh: 3, ok: 'A decoradora levou tudo e pediu mais cem!', fail: 'A encomenda chegou rachada e voltou pra oficina.' } },
    // owner, 14 Dec: more businesses with phases 71-73 (about 48 h to pay back, like the others)
    { id: 'boutique', sp: true, moves: 'lojarosa', emoji: '👗', name: 'Boutique da Rosângela no Shopping', fase: 70, open: 5000000000, base: 28200000,
      ev: { title: 'Uma estilista famosa quer vestir a vitrine!', a: 'Montar a vitrine de sempre', ah: 1, b: 'Fazer o desfile de inauguração no corredor', p: 0.55, bh: 2.8, ok: 'O shopping inteiro parou pra assistir e as araras esvaziaram!', fail: 'A modelo escorregou no piso encerado e o desfile virou piada.' } },
    { id: 'casashows', sp: true, emoji: '🎤', name: 'Casa de Shows da Augusta', fase: 71, open: 6200000000, base: 128000000,
      ev: { title: 'Uma banda famosa quer fechar a casa!', a: 'Vender os ingressos de sempre', ah: 1, b: 'Fazer a noite especial com a banda', p: 0.5, bh: 3, ok: 'Esgotou em dez minutos e a fila deu a volta!', fail: 'O amplificador queimou e a banda foi embora.' } },
    { id: 'fantasias', sp: true, emoji: '🎭', name: 'Ateliê de Fantasias do Bloco', fase: 72, open: 7000000000, base: 145000000,
      ev: { title: 'O bloco inteiro quer fantasia nova!', a: 'Vender as fantasias de sempre', ah: 1, b: 'Lançar a fantasia exclusiva do ano', p: 0.55, bh: 2.8, ok: 'Todo o bloco saiu com a fantasia da casa!', fail: 'Choveu e a purpurina escorreu pela rua.' } },
    { id: 'bistro', sp: true, emoji: '🥂', name: 'Bistrô do Theatro', fase: 73, open: 7900000000, base: 163000000,
      ev: { title: 'A estreia da temporada lotou o saguão!', a: 'Servir o cardápio de sempre', ah: 1, b: 'Fazer o jantar de gala da estreia', p: 0.5, bh: 3, ok: 'Os camarotes pediram jantar e brindaram a casa!', fail: 'A ópera atrasou e o jantar esfriou.' } },
    // owner, 15 Dec: more businesses with phases 74-76 (about 48 h to pay back)
    { id: 'cantina', sp: true, emoji: '🍕', name: 'Cantina Italiana do Bixiga', fase: 74, open: 9000000000, base: 185000000,
      ev: { title: 'Uma turma grande quer a mesa dos fundos!', a: 'Servir o cardápio de sempre', ah: 1, b: 'Fazer o rodízio de massas da nonna', p: 0.5, bh: 3, ok: 'A turma pediu bis e a cantina fechou lotada!', fail: 'O molho queimou e a turma foi pra pizzaria da frente.' } },
    { id: 'emporio', sp: true, emoji: '🎊', name: 'Empório da Virada', fase: 75, open: 10200000000, base: 210000000,
      ev: { title: 'Chegou a semana do réveillon!', a: 'Vender os kits de sempre', ah: 1, b: 'Lançar o kit completo de virada', p: 0.55, bh: 2.8, ok: 'Acabou o estoque de chapéu e confete em dois dias!', fail: 'Choveu no dia 31 e os kits ficaram na prateleira.' } },
    { id: 'cafemirante', sp: true, emoji: '☕', name: 'Café do Mirante', fase: 76, open: 11600000000, base: 239000000,
      ev: { title: 'Um casal quer pedir a mão no terraço!', a: 'Servir o café de sempre', ah: 1, b: 'Montar o jantar ao pôr do sol', p: 0.5, bh: 3, ok: 'Ela disse sim e a casa inteira aplaudiu!', fail: 'Nublou e a vista sumiu junto com a reserva.' } },
    // owner plan 11 Dec, phase 77: Bar de Terraço no Centro
    { id: 'barterraco', sp: true, emoji: '🍸', name: 'Bar de Terraço no Centro', fase: 77, open: 12100000000, base: 252000000,
      ev: { title: 'Uma festa de empresa quer o terraço inteiro!', a: 'Servir o cardápio de sempre', ah: 1, b: 'Montar o open bar com DJ', p: 0.5, bh: 3, ok: 'A festa lotou e o bar vendeu o estoque da semana!', fail: 'O som estourou e a vizinhança chamou a polícia.' } },
    { id: 'podcastfofoca', sp: true, emoji: '🎙️', name: 'Estúdio de Podcast de Fofoca', fase: 82, open: 17800000000, base: 371000000,
      ev: { title: 'Um famoso quer dar entrevista exclusiva!', a: 'Gravar o episódio de sempre', ah: 1, b: 'Montar o episódio ao vivo com plateia', p: 0.5, bh: 3, ok: 'O episódio bombou e todo mundo compartilhou o corte!', fail: 'O convidado desistiu na hora e o estúdio ficou no silêncio.' } },
    { id: 'editorarosangela', sp: true, emoji: '📚', name: 'Editora da Rosângela', fase: 86, open: 24200000000, base: 504000000,
      ev: { title: 'Uma autora famosa quer lançar o livro com a editora!', a: 'Lançar do jeito de sempre', ah: 1, b: 'Fazer noite de autógrafos com fila na porta', p: 0.5, bh: 3, ok: 'A fila deu a volta no quarteirão e esgotou a tiragem!', fail: 'A autora atrasou e a fila foi embora.' } },
    { id: 'marcamoda', sp: true, emoji: '👗', name: 'Marca Própria de Moda', fase: 91, open: 35800000000, base: 746000000,
      ev: { title: 'Uma influenciadora quer vestir a coleção no desfile!', a: 'Entregar a coleção de sempre', ah: 1, b: 'Montar um desfile só da marca', p: 0.5, bh: 3, ok: 'O desfile viralizou e esgotou a coleção em uma hora!', fail: 'A passarela alagou e o desfile foi cancelado.' } },
    { id: 'franquiaboutique', sp: true, emoji: '🏬', name: 'Rede de Franquias da Boutique', fase: 95, open: 49800000000, base: 1040000000,
      ev: { title: 'Um investidor quer abrir cinco lojas da boutique de uma vez!', a: 'Abrir uma loja por vez', ah: 1, b: 'Abrir as cinco lojas juntas', p: 0.5, bh: 3, ok: 'As cinco inaugurações lotaram e bateram o recorde da rede!', fail: 'O fornecedor atrasou e as lojas abriram com prateleira vazia.' } },
    { id: 'spadayuse', sp: true, emoji: '🧖‍♀️', name: 'Spa e Day Use da Rosângela', fase: 98, open: 63000000000, base: 1310000000,
      ev: { title: 'Um grupo de empresárias quer fechar o spa para o fim de semana!', a: 'Atender com o pacote de sempre', ah: 1, b: 'Montar o fim de semana de luxo com chef e massagem', p: 0.5, bh: 3, ok: 'O fim de semana de luxo lotou e todo mundo voltou renovado!', fail: 'A sauna quebrou no sábado e o grupo pediu reembolso.' } },
    { id: 'camarotefinal', sp: true, emoji: '🏆', name: 'Camarote da Grande Final', fase: 100, open: 85000000000, base: 1770000000,
      ev: { title: 'A cidade inteira quer ver a Grande Final do seu camarote!', a: 'Abrir as portas do jeito de sempre', ah: 1, b: 'Fazer a festa de gala com transmissão ao vivo', p: 0.5, bh: 3, ok: 'A festa de gala bombou e o camarote bateu todos os recordes!', fail: 'A transmissão caiu na hora do gol e a festa esfriou.' } },
    // Lisbon (owner, 23 Dec: "criar novos negocios pra lisboa"): lx = only in the phases from 101 on, after the choice about São Paulo
    { id: 'pastelaria', sp: true, lx: true, emoji: '🥧', name: 'Fábrica de Pastel de Nata', fase: 101, open: 60000000000, base: 1300000000,
      ev: { title: 'Chegou uma excursão inteira pedindo pastel!', a: 'Servir na ordem da fila', ah: 1, b: 'Assar mil pastéis de uma vez', p: 0.55, bh: 2.8, ok: 'Os mil pastéis sumiram antes de esfriar!', fail: 'Queimou a fornada. O bairro inteiro sentiu.' } },
    { id: 'chapelaria', sp: true, lx: true, emoji: '🎩', name: 'Chapelaria Cabeça Fria', fase: 102, open: 68000000000, base: 1480000000,
      ev: { title: 'Bateu um vento e os chapéus saíram correndo!', a: 'Recolher um por um', ah: 1, b: 'Vender como chapéu que passeia', p: 0.55, bh: 2.8, ok: 'Todo mundo quis um chapéu com vida própria!', fail: 'Os chapéus pegaram o bonde e foram embora.' } },
    { id: 'tuktuk', sp: true, lx: true, emoji: '🛺', name: 'Tuk-Tuk da Rosângela', fase: 103, open: 78000000000, base: 1700000000,
      ev: { title: 'Um casal quer ver Lisboa inteira em uma hora!', a: 'Fazer o passeio de sempre', ah: 1, b: 'Subir todas as ladeiras de uma vez', p: 0.55, bh: 2.8, ok: 'Viram tudo e deixaram gorjeta em cada miradouro!', fail: 'O tuk-tuk desceu de ré até o rio.' } },
    { id: 'castanhas', sp: true, lx: true, emoji: '🌰', name: 'Castanhas do Rossio', fase: 104, open: 88000000000, base: 1920000000,
      ev: { title: 'A fumaça das castanhas cobriu a praça!', a: 'Abanar e pedir desculpa', ah: 1, b: 'Anunciar como neblina com sabor', p: 0.55, bh: 2.8, ok: 'Vieram respirar a neblina e levaram três cartuchos cada!', fail: 'Ninguém achou a barraca no meio da fumaça.' } },
    { id: 'casafado', sp: true, lx: true, emoji: '🎶', name: 'Casa de Fados da Rosa', fase: 105, open: 100000000000, base: 2200000000,
      ev: { title: 'A plateia pede uma música triste de verdade!', a: 'Cantar a de sempre', ah: 1, b: 'Deixar o Caio contar a vida dele', p: 0.5, bh: 3, ok: 'Choraram tanto que pediram bis e sobremesa!', fail: 'O Caio esqueceu o fim da história.' } },
    { id: 'fimdomundo', sp: true, lx: true, emoji: '🧭', name: 'Lojinha do Fim do Mundo', fase: 106, open: 114000000000, base: 2500000000,
      ev: { title: 'Um turista quer comprar o horizonte!', a: 'Vender o cartão-postal', ah: 1, b: 'Vender o horizonte em prestações', p: 0.5, bh: 3, ok: 'Vendeu o horizonte e ainda alugou o pôr do sol!', fail: 'Ele devolveu: disse que o horizonte não chegava nunca.' } },
    { id: 'azulejaria', sp: true, lx: true, emoji: '🟦', name: 'Ateliê de Azulejos', fase: 107, open: 130000000000, base: 2850000000,
      ev: { title: 'Um palácio encomendou uma parede inteira!', a: 'Pintar no ritmo da casa', ah: 1, b: 'Prometer a parede para amanhã', p: 0.5, bh: 3, ok: 'A parede ficou linda e virou cartão-postal!', fail: 'Montaram a parede de cabeça para baixo.' } },
    { id: 'antiquario', sp: true, lx: true, emoji: '🕰️', name: 'Antiquário Nada Novo', fase: 109, open: 149000000000, base: 3250000000,
      ev: { title: 'Um relógio antigo só anda para trás!', a: 'Vender como enfeite', ah: 1, b: 'Vender como máquina de rejuvenescer', p: 0.5, bh: 3, ok: 'Fila de gente querendo voltar para os vinte e cinco!', fail: 'O comprador voltou para ontem e pediu o dinheiro de volta.' } },
    { id: 'hotel', sp: true, lx: true, emoji: '🛎️', name: 'Hotel Boa Rosa', fase: 110, open: 170000000000, base: 3700000000,
      ev: { title: 'Um hóspede jura que o quarto tem fantasma!', a: 'Trocar o hóspede de quarto', ah: 1, b: 'Vender noite com fantasma', p: 0.55, bh: 2.8, ok: 'Esgotou o ano inteiro com fila de assustados!', fail: 'O fantasma era o encanador. Pediu hora extra.' } },
    { id: 'fortefestas', sp: true, lx: true, emoji: '🏰', name: 'Forte das Festas', fase: 112, open: 194000000000, base: 4250000000,
      ev: { title: 'Dois casamentos marcados na mesma hora!', a: 'Pôr um em cada torre', ah: 1, b: 'Juntar tudo num festão só', p: 0.55, bh: 2.8, ok: 'As famílias se adoraram e já marcaram o batizado do barco!', fail: 'Um noivo subiu no altar errado e demorou para notar.' } },
    { id: 'surfe', sp: true, lx: true, emoji: '🏄', name: 'Escola de Surfe Sem Onda', fase: 113, open: 220000000000, base: 4800000000,
      ev: { title: 'O mar sumiu bem no dia do campeonato!', a: 'Dar aula na areia', ah: 1, b: 'Inventar o surfe na ladeira', p: 0.5, bh: 3, ok: 'O surfe de ladeira virou febre!', fail: 'A turma inteira foi parar numa peixaria.' } },
    { id: 'bolaberlim', sp: true, lx: true, emoji: '🍩', name: 'Bola de Berlim da Areia', fase: 115, open: 250000000000, base: 5450000000,
      ev: { title: 'As gaivotas descobriram o tabuleiro!', a: 'Fechar a tampa', ah: 1, b: 'Contratar as gaivotas para entregar', p: 0.5, bh: 3, ok: 'Entrega aérea em dois minutos! A praia inteira pediu!', fail: 'As gaivotas comeram o pedido e a comissão.' } },
    { id: 'conservas', sp: true, lx: true, emoji: '🐟', name: 'Conservas Dona Sardinha', fase: 116, open: 285000000000, base: 6200000000,
      ev: { title: 'A gata da vizinha provou e aprovou a sardinha!', a: 'Vender a lata de sempre', ah: 1, b: 'Fazer da gata a garota-propaganda', p: 0.55, bh: 2.8, ok: 'A gata ficou famosa e a lata esgotou!', fail: 'A gata cobrou cachê em sardinha.' } },
    { id: 'casteloareia', sp: true, lx: true, emoji: '🏖️', name: 'Escola de Castelos de Areia', fase: 118, open: 325000000000, base: 7100000000,
      ev: { title: 'A maré está subindo no dia da formatura!', a: 'Mudar a turma para as dunas', ah: 1, b: 'Lançar o castelo flutuante', p: 0.55, bh: 2.8, ok: 'O castelo boiou, e a turma se formou navegando!', fail: 'O diploma, o castelo e o professor foram com a maré.' } },
    { id: 'barcotejo2', sp: true, lx: true, emoji: '⛴️', name: 'Barcos do Tejo', fase: 120, open: 370000000000, base: 8000000000,
      ev: { title: 'Querem um casamento no meio do rio!', a: 'Alugar o barco pequeno', ah: 1, b: 'Juntar três barcos com um tapete', p: 0.5, bh: 3, ok: 'O casamento foi lindo e ninguém caiu na água!', fail: 'O bolo foi parar em Almada.' } },
    { id: 'pantufas', sp: true, lx: true, emoji: '🤫', name: 'Fábrica de Pantufas Shhh', fase: 122, open: 420000000000, base: 9150000000,
      ev: { title: 'Um lote de pantufas saiu fazendo barulho!', a: 'Trocar as solas', ah: 1, b: 'Lançar a pantufa que apita', p: 0.5, bh: 3, ok: 'Agora ninguém mais perde a pantufa. Esgotou!', fail: 'A biblioteca inteira fez "shhh" ao mesmo tempo.' } },
    { id: 'livrariatejo', sp: true, lx: true, emoji: '📚', name: 'Livraria Página Virada', fase: 124, open: 480000000000, base: 10400000000,
      ev: { title: 'Um livro voltou sozinho para a estante!', a: 'Vender como usado', ah: 1, b: 'Anunciar o livro que anda', p: 0.5, bh: 3, ok: 'Fila na porta para ver o livro passear!', fail: 'O livro saiu para almoçar e não voltou.' } },
    { id: 'rendas', sp: true, lx: true, emoji: '🧵', name: 'Ateliê de Rendas da Maré', fase: 126, open: 545000000000, base: 11900000000,
      ev: { title: 'Pediram uma renda do tamanho de uma rede de pesca!', a: 'Entregar em pedaços', ah: 1, b: 'Fazer inteira e pescar com ela', p: 0.5, bh: 3, ok: 'Pescou três encomendas e uma capa de revista!', fail: 'O polvo gostou da renda e não devolveu.' } },
    { id: 'trembolo', sp: true, lx: true, emoji: '🚋', name: 'Bonde-Café Particular', fase: 129, open: 620000000000, base: 13500000000,
      ev: { title: 'O bonde ficou sem freio e cheio de clientes!', a: 'Parar e servir o café', ah: 1, b: 'Transformar a descida em passeio', p: 0.5, bh: 3, ok: 'Ninguém derramou uma gota e todos querem repetir!', fail: 'O café foi todo parar no teto.' } },
    { id: 'bacalhau', sp: true, lx: true, emoji: '🐟', name: 'Bacalhau Mil e Uma Receitas', fase: 130, open: 800000000000, base: 17400000000,
      ev: { title: 'Um cliente quer provar as mil e uma receitas hoje!', a: 'Servir as dez mais pedidas', ah: 1, b: 'Servir todas, sem parar', p: 0.5, bh: 3, ok: 'Ele provou todas e pediu a mil e dois!', fail: 'Na receita 38 ele dormiu em cima do prato.' } },
    // @@BIZ
    // owner plan 11 Dec, phase 70: the Loja da Rosângela moves to the shopping (level and manager stay, income x3)
  ];
  /* Decisões de gestão (owner, 4 Dec): at levels 3, 6 and 9 each business takes a choice with a downside. b.d[slot]
     is 0 (not chosen, behaves as before), 1 or 2. Slots: 0 price, 1 team, 2 style. docs/SPEC.md has the table. */
  var BIZ_DEC_LVL = [3, 6, 9], BIZ_DEC_TITLE = ['Preço', 'Equipe', 'Estilo'], BIZ_DEC_REFORM = 0.5;
  var BIZ_DEC_TXT = [
    ['o caixa guarda 16 h de vendas', 'rende +30%, mas o caixa só guarda 4 h e perrengue sem resposta corta as vendas pela metade'],
    ['gerente custa a metade e fica com 5%', 'rende +20%, mas o gerente fica com 25%'],
    ['rende +15%, com perrengue a cada 4 h', 'perrengue a cada 1 h: mais chances de ganhar (e de errar)']];
  var BIZ_DEC_NAMES = {
    mate: [['Mate no preço de sempre', 'Mate com limão siciliano'], ['Chamar o primo', 'Vendedor com uniforme'], ['Grito clássico na areia', 'Mate de skate pela orla']],
    farinha: [['Farinha a granel', 'Farinha artesanal de Saquarema'], ['O tio na balança', 'Balconista que sabe tudo de farofa'], ['Só farinha', 'Farofa pronta de 5 sabores']],
    cadeira: [['Aluguel camarada', 'Área VIP com espreguiçadeira'], ['A família monta tudo', 'Rapaziada treinada'], ['Guarda-sol de sempre', 'Delivery de cadeira correndo']],
    camelo: [['Tudo a 10', 'Réplica premium de nada'], ['Cunhado na lona', 'Vendedor com microfone'], ['Ponto fixo na Uruguaiana', 'Lona itinerante']],
    verde: [['Muda a preço de feira', 'Orquídea de exposição'], ['A avó que conversa com as plantas', 'Paisagista formado'], ['Samambaia clássica', 'Jardim vertical na varanda']],
    jornal: [['Banca do bairro', 'Revista importada e café'], ['Netos no balcão', 'Jornaleiro formado'], ['Só notícia confirmada', 'Manchete no grito']],
    podrao: [['Podrão raiz', 'Podrão gourmet'], ['A tia na chapa', 'Chapeiro de concurso'], ['Receita da casa', 'Sabor do mês surpresa']],
    salao: [['Unha popular', 'Spa das divas'], ['Sobrinhas no esmalte', 'Manicure de revista'], ['Fofoca com moderação', 'Fofoca ao vivo']],
    acai: [['Tigela tradicional', 'Tigela fit com 12 complementos'], ['O sobrinho surfista', 'Atendente de academia'], ['Açaí com banana', 'Sabor do verão surpresa']],
    rifa: [['Rifa baratinha', 'Rifa com ursão gigante'], ['Vizinhas vendendo', 'Locutor de quermesse'], ['Sorteio de domingo', 'Sorteio relâmpago']],
    roda: [['Couvert simbólico', 'Mesa reservada'], ['Os amigos do bairro', 'Músicos de estúdio'], ['Samba de raiz', 'Pedido da plateia']],
    pastel: [['Pastel de feira raiz', 'Pastel gigante de 4 queijos'], ['A família na fritura', 'Pasteleiro campeão da feira'], ['Barraca de sábado', 'Feira todo dia da semana']],
    barracao: [['Fantasia pra todo mundo', 'Alta costura de avenida'], ['Mutirão da comunidade', 'Ateliê profissional'], ['Molde tradicional', 'Enredo maluco']],
    cafe: [['Cafezinho de sempre', 'Café com pão de queijo de camarote'], ['A tia da copa', 'Barista de gravata'], ['Balcão do saguão', 'Carrinho de café pelos corredores']],
    camarote: [['Ingresso camarada', 'Open bar de guaraná e espumante'], ['Os primos na porta', 'Recepcionista de lista'], ['Mesa simples', 'Pista com DJ de samba']],
    barca: [['Sanduíche de queijo', 'Sanduíche natural com suco'], ['O cunhado no balcão', 'Atendente com colete'], ['Cardápio fixo', 'Prato do dia surpresa']],
    estudio: [['Fofoca de bancada', 'Fofoca com convidado famoso'], ['O sobrinho na câmera', 'Equipe de rede nacional'], ['Programa gravado', 'Direto da rua']],
    box25: [['Preço de atacado', 'Capinha "de grife" sem grife'], ['A prima no caixa', 'Vendedor de megafone'], ['Box arrumadinho', 'Banca na calçada também']],
    padoca: [['Pão na chapa de sempre', 'Fermentação natural de 48 horas'], ['A família no balcão', 'Padeiro premiado'], ['Balcão clássico', 'Bufê de café da manhã']],
    yaki: [['Porção honesta', 'Yakisoba trufado'], ['O tio na chapa', 'Cozinheiro de restaurante'], ['Receita da casa', 'Molho secreto do dia']],
    truck: [['Sanduíche clássico', 'Mortadela importada'], ['O cunhado dirigindo', 'Chef de televisão'], ['Ponto fixo', 'Rota de festivais']],
    moto: [['Taxa popular', 'Entrega premium'], ['Os primos de moto', 'Pilotos com uniforme'], ['Só entrega perto', 'Entrega em qualquer ponte']],
    casashows: [['Palco de sempre', 'Palco com luz de show'], ['O primo na portaria', 'Produtor de eventos'], ['Show de sempre', 'Festival toda sexta']],
    fantasias: [['Fantasia de sempre', 'Fantasia de luxo com pluma'], ['A tia da costura', 'Costureira de ateliê'], ['Arara do bloco', 'Desfile de fantasias toda semana']],
    bistro: [['Cardápio de sempre', 'Cardápio de gala'], ['O garçom da casa', 'Maître de smoking'], ['Mesinha do saguão', 'Jantar harmonizado toda estreia']],
    cantina: [['Massa de sempre', 'Massa fresca da nonna'], ['O primo no salão', 'Garçom de avental'], ['Mesa de toalha xadrez', 'Rodízio toda sexta']],
    emporio: [['Chapéu de sempre', 'Kit completo de virada'], ['A tia no caixa', 'Vendedora de gorro'], ['Banca na calçada', 'Loja na Paulista']],
    cafemirante: [['Café de sempre', 'Café com vista'], ['O sobrinho no balcão', 'Barista de avental'], ['Mesinha no terraço', 'Jantar ao pôr do sol']],
    barterraco: [['Drinque de sempre', 'Drinque autoral'], ['O primo no balcão', 'Barman de colete'], ['Mesinha de plástico', 'Sofá com vista']],
    podcastfofoca: [['Episódio de sempre', 'Episódio com convidado famoso'], ['O primo na edição', 'Editor profissional'], ['Microfone emprestado', 'Estúdio com isolamento acústico']],
    editorarosangela: [['Capa de sempre', 'Capa ilustrada'], ['Gráfica parceira', 'Gráfica própria'], ['Lançamento na livraria', 'Lançamento com noite de autógrafos']],
    marcamoda: [['Coleção de sempre', 'Coleção cápsula'], ['Costureira da casa', 'Ateliê com equipe'], ['Venda na loja', 'Desfile e loja online']],
    franquiaboutique: [['Uma loja por vez', 'Franquia em rede'], ['Estoque da casa', 'Centro de distribuição'], ['Vitrine simples', 'Vitrine padronizada']],
    spadayuse: [['Pacote de sempre', 'Day use premium'], ['Toalhas da casa', 'Enxoval de hotel'], ['Sala simples', 'Sala de massagem']],
    camarotefinal: [['Portas abertas', 'Lista VIP'], ['Buffet da casa', 'Chef convidado'], ['Telão simples', 'Transmissão ao vivo']],
    pastelaria: [['Pastel com canela', 'Pastel recheado do dia'], ['A vizinha no forno', 'Mestre pasteleiro'], ['Vitrine na rua', 'Pastelaria sobre rodas']],
    tuktuk: [['Passeio curtinho', 'Passeio com champanhe sem álcool'], ['O primo no guidão', 'Guia que fala sete línguas'], ['Roteiro de sempre', 'Ladeira secreta']],
    casafado: [['Couvert de lencinho', 'Jantar com fadista'], ['O tio na guitarra', 'Trio de concurso'], ['Fado das nove', 'Fado surpresa na calçada']],
    azulejaria: [['Azulejo avulso', 'Painel pintado à mão'], ['A sobrinha no pincel', 'Mestre azulejista'], ['Azul e branco', 'Coleção com a cara do cliente']],
    hotel: [['Diária com café', 'Suíte com vista para o rio'], ['A tia na recepção', 'Concierge de luvas'], ['Lençol cheiroso', 'Quarto temático']],
    surfe: [['Prancha emprestada', 'Prancha sob medida'], ['O primo parafinado', 'Campeã aposentada'], ['Aula na areia', 'Aula ao nascer do sol']],
    conservas: [['Lata clássica', 'Lata de colecionador'], ['A peixeira no balcão', 'Chef das latinhas'], ['Prateleira colorida', 'Lata surpresa']],
    barcotejo2: [['Travessia simples', 'Passeio com pôr do sol'], ['O marinheiro da casa', 'Capitã de verdade'], ['Rota de sempre', 'Rota dos golfinhos']],
    livrariatejo: [['Usado baratinho', 'Edição rara'], ['A avó no balcão', 'Livreiro de óculos'], ['Cantinho quieto', 'Lançamento com pijama']],
    trembolo: [['Café no assento', 'Brunch sobre trilhos'], ['O condutor sem bonde', 'Maître de vagão'], ['Volta no bairro', 'Destino secreto']],
    chapelaria: [['Boina de sempre', 'Cartola sob medida'], ['O avô na fita métrica', 'Chapeleira de teatro'], ['Chapéu na prateleira', 'Desfile no meio da rua']],
    castanhas: [['Cartucho de jornal', 'Castanha com flor de sal'], ['A tia no abanador', 'Assador de concurso'], ['Carrinho na praça', 'Carrinho atrás do cliente']],
    fimdomundo: [['Cartão-postal', 'Diploma de quem chegou ao fim'], ['O faroleiro no caixa', 'Guia que aponta para o nada'], ['Lembrancinha de sempre', 'Vento engarrafado']],
    antiquario: [['Tudo com pó original', 'Peça com certificado'], ['O avô que conta histórias', 'Avaliador de lupa'], ['Vitrine quieta', 'Leilão no grito']],
    fortefestas: [['Salão simples', 'Banquete na muralha'], ['Os primos de garçom', 'Cerimonialista de luvas'], ['Festa até as dez', 'Baile com canhão de confete']],
    bolaberlim: [['Com ou sem creme', 'Recheio do dia'], ['O vizinho com o tabuleiro', 'Vendedor com voz de ópera'], ['Uma volta na praia', 'Entrega dentro do mar']],
    casteloareia: [['Balde emprestado', 'Pá de arquiteto'], ['O tio com o balde', 'Engenheira de areia'], ['Castelo de sempre', 'Palácio com elevador']],
    pantufas: [['Pantufa de feltro', 'Pantufa de rainha'], ['A avó no tricô', 'Testador de soneca'], ['Cinza discreto', 'Pantufa de bicho']],
    rendas: [['Paninho de mesa', 'Vestido de gala'], ['As vizinhas na almofada', 'Mestra rendeira'], ['Ponto clássico', 'Renda com desenho de onda']],
    bacalhau: [['Prato do dia', 'Menu de vinte tempos'], ['A cunhada no fogão', 'Chef de avental bordado'], ['Receita da casa', 'Roleta de receitas']],
    // @@BIZDEC
    boutique: [['Vitrine de sempre', 'Vitrine com manequim de grife'], ['A prima na provadora', 'Consultora de estilo'], ['Araras clássicas', 'Desfile toda sexta']],
    lojarosa: [['Vitrine simples', 'Vitrine com luz de neon'], ['A prima no caixa', 'Vendedora com microfone'], ['Preço de camelô', 'Preço de shopping']],
    brecho: [['Tudo a 20 na arara', 'Peça vintage selecionada'], ['A amiga no provador', 'Consultora de estilo'], ['Arara na calçada', 'Desfile no meio da Augusta']],
    bike: [['Conserto camarada', 'Revisão completa com lavagem'], ['O vizinho com a chave de boca', 'Mecânico de equipe de corrida'], ['Só na loja', 'Oficina volante na ciclovia']],
    galeria: [['Pôster baratinho', 'Tela original assinada'], ['Os amigos do beco', 'Curador de galeria'], ['Parede do beco', 'Vernissage com DJ']],
    atelie: [['Ajuste de barra', 'Alta costura sob medida'], ['A vizinha na máquina', 'Costureira premiada'], ['Só por encomenda', 'Coleção própria na vitrine']],
    livraria: [['Café coado de sempre', 'Café especial com livro de brinde'], ['O sobrinho no balcão', 'Barista que indica livro'], ['Mesinha no canto', 'Clube de leitura toda quinta']],
    artesanato: [['Peças de sempre na banca', 'Peças assinadas com selo do artesão'], ['O primo no caixa', 'Vendedora que conta a história da peça'], ['Banca de lona', 'Banca fixa com toldo e vitrine']],
    standup: [['Aula de grupo de sempre', 'Aula particular ao pôr do sol'], ['A prima instrutora', 'Instrutor campeão da represa'], ['Prancha emprestada', 'Frota de pranchas novas']],
    omakase: [['Menu do dia', 'Degustação de 20 tempos'], ['O sous-chef da casa', 'Mestre sushiman de Osaka'], ['Balcão de 8 lugares', 'Endereço secreto só por convite']],
    mochi: [['Mochi tradicional', 'Mochi recheado de sorvete'], ['A tia na massa', 'Doceira de confeitaria'], ['Balcão da feira', 'Caixinha de presente para viagem']],
    frutas: [['Preço de feira', 'Fruta selecionada de exportação'], ['O Caio no caixote', 'Carregadores contratados'], ['Só no CEASA', 'Entrega em restaurante de madrugada']],
    cowork: [['Mesa compartilhada', 'Sala de vidro com café especial'], ['Um estagiário pra tudo', 'Gerente de comunidade'], ['Silêncio e foco', 'Happy hour toda sexta']] };
  function bizPick(b, slot) { return (b && b.d && b.d[slot]) || 0; }
  function bizCapH(s, id) { var p = bizPick(bizGet(s, id), 0); return p === 1 ? 16 : p === 2 ? 4 : BIZ_CAP_H; }
  function bizCut(s, id) { var p = bizPick(bizGet(s, id), 1); return p === 1 ? 0.05 : p === 2 ? 0.25 : BIZ_MGR_CUT; }
  function bizEvSecs(s, id) { var p = bizPick(bizGet(s, id), 2); return p === 1 ? 14400 : p === 2 ? 3600 : BIZ_EVENT_SECS; }
  // what it is selling right now, per hour: a chique business with a perrengue waiting sells half
  function bizNow(s, id) { var b = bizGet(s, id); return bizRate(s, id) * (b && b.ev && bizPick(b, 0) === 2 ? 0.5 : 1); }
  function bizDecPending(s, id) { var b = bizGet(s, id); return b ? BIZ_DEC_LVL.filter(function (lv, i) { return b.lvl >= lv && !bizPick(b, i); }).length : 0; }
  function bizDecCost(s, id, slot) { var d = bizDef(id); return d && bizPick(bizGet(s, id), slot) ? Math.round(BIZ_DEC_REFORM * d.open) : 0; }
  function bizDecide(s, id, slot, pick) {
    var b = bizGet(s, id); if (!b || !bizMine(s, bizDef(id)) || (pick !== 1 && pick !== 2) || !(b.lvl >= BIZ_DEC_LVL[slot]) || bizPick(b, slot) === pick) return false;
    var c = bizDecCost(s, id, slot); if (s.grana < c) return false;
    s.grana -= c; if (!b.d) b.d = [0, 0, 0]; b.d[slot] = pick; return true;
  }
  function bizDef(id) { for (var i = 0; i < BIZ.length; i++) if (BIZ[i].id === id) return BIZ[i]; return null; }
  function bizGet(s, id) { return (s.biz && s.biz[id]) || null; }
  function bizRate(s, id) { // grana per hour
    var b = bizGet(s, id), d = bizDef(id); if (!b || !d || b.moved) return 0;
    return Math.round(d.base * b.lvl * (bizPick(b, 0) === 2 ? 1.3 : 1) * (bizPick(b, 1) === 2 ? 1.2 : 1) * (bizPick(b, 2) === 1 ? 1.15 : 1) + 1e-6);
  }
  // Winning Preço de Gringo (owner, 3 Dec): the whole kiosk earns `mult` times more for `secs` seconds, online or not.
  var KIOSK_BOOST = { mult: 3, secs: 3600 };
  function kioskNow(s) { return kioskRate(s) * (s.kioskBoost > 0 ? KIOSK_BOOST.mult : 1); }
  function bizUpCost(s, id) { var b = bizGet(s, id), d = bizDef(id); return b && d && b.lvl < BIZ_MAX ? Math.round(0.4 * d.open * Math.pow(1.4, b.lvl - 1)) : 0; }
  function bizMgrCost(id, s) { var d = bizDef(id); return d ? d.open * (s && bizPick(bizGet(s, id), 1) === 1 ? 1 : 2) : 0; }
  function bizTotalRate(s) { var t = 0; bizHere(s).forEach(function (d) { var b = bizGet(s, d.id); if (b) t += bizNow(s, d.id) * (b.mgr ? 1 - bizCut(s, d.id) : 1); }); return t; }
  function bizStockTotal(s) { var t = 0; bizHere(s).forEach(function (d) { var b = bizGet(s, d.id); if (b) t += b.stock; }); return t; }
  function bizEvents(s) { return bizHere(s).filter(function (d) { var b = bizGet(s, d.id); return b && b.ev; }).length; }
  // every perrengue she can solve from where she is: the city's own and the holding's, from any city (owner, 23 Dec: one screen for all)
  function bizOpenEvs(s) { return BIZ.filter(function (d) { var b = bizGet(s, d.id); return b && b.ev && !b.moved && !bizSold(s, d) && (bizHeld(s, d) || bizCityOf(d) === bizCity(s)); }); }
  function bizSafeAll(s) { var n = 0, g = 0; bizOpenEvs(s).forEach(function (d) { var r = bizChoose(s, d.id, 'a'); if (r) { n += 1; g += r.grana; } }); return { n: n, grana: g }; }
  // the risky twin (owner, 27 Dec): each business rolls its own chance, exactly like tapping them one by one
  function bizRiskAll(s) { var o = { n: 0, ok: 0, grana: 0, list: [] }; bizOpenEvs(s).forEach(function (d) { var r = bizChoose(s, d.id, 'b'); if (r) { o.n += 1; if (r.win) o.ok += 1; o.grana += r.grana; o.list.push({ id: d.id, name: d.name, win: r.win, grana: r.grana, text: r.text }); } }); return o; }
  function spCity(s) { return s.sp && s.sp.city === 'sp' ? 'sp' : 'rio'; }
  // the businesses of the city she is in; the ones sold to the Sargento are not hers any more
  function bizHere(s) { var c = bizCity(s); return BIZ.filter(function (d) { return bizCityOf(d) === c && !bizSold(s, d) && !(d.lx && d.fase > MUNDO.ate) && !(s.biz && s.biz[d.id] && s.biz[d.id].moved); }); }
  // money can only move in the city she is in, so s.grana is always the right wallet
  function bizMine(s, d) { return bizCityOf(d) === bizCity(s) && !bizSold(s, d); }
  function bizCityOf(d) { return d.lx ? 'lx' : d.sp ? 'sp' : 'rio'; }
  function bizCity(s) { return spCity(s) === 'rio' ? 'rio' : s.lx && s.area === 1 && stage(s).mundo ? 'lx' : 'sp'; } // before the choice, the São Paulo square goes with her to Lisbon
  function bizSold(s, d) { return d.lx ? false : d.sp ? lxSold(s) : spSold(s); }
  function bizHeld(s, d) { return d.lx ? false : d.sp ? !!s.lx : !!s.sp; } // run by the holding (or sold): no till and no manager of its own
  function bizOpen(s, id) {
    var d = bizDef(id); if (!d || !bizMine(s, d) || bizGet(s, id) || bizLocked(s, d) || s.grana < d.open) return false;
    s.grana -= d.open; if (!s.biz) s.biz = {}; s.biz[id] = { lvl: 1, stock: 0, acc: 0, mgr: 0, t: 0, ev: 0 }; if (d.moves) bizMoveShop(s, id, d.moves); return true;
  }
  // the old shop closes and its level, manager and choices go with her to the new place (the old stock is paid out first)
  function bizMoveShop(s, id, from) {
    var o = bizGet(s, from), nb = bizGet(s, id); if (!o || !nb) return false;
    bizCollect(s, from); nb.lvl = o.lvl; nb.mgr = o.mgr; if (o.d) nb.d = o.d.slice(); o.moved = 1; o.stock = 0; o.ev = 0; o.acc = 0; return true;
  }
  function bizUpgrade(s, id) { var c = bizUpCost(s, id); if (!c || !bizMine(s, bizDef(id)) || s.grana < c) return false; s.grana -= c; bizGet(s, id).lvl += 1; return true; }
  function bizCollect(s, id) { var b = bizGet(s, id); if (!b || b.stock <= 0) return 0; var g = b.stock; if (bizDef(id).sp && s.sp) spGive(s, g); else s.grana += g; s.totalGrana += g; b.stock = 0; return g; }
  function bizCollectAll(s) { var t = 0; bizHere(s).forEach(function (d) { t += bizCollect(s, d.id); }); return t; }
  function bizHire(s, id) {
    var b = bizGet(s, id), c = bizMgrCost(id, s); if (!b || bizHeld(s, bizDef(id)) || !bizMine(s, bizDef(id)) || b.mgr || b.lvl < BIZ_MGR_LEVEL || s.grana < c) return false;
    s.grana -= c; b.mgr = 1; bizCollect(s, id); return true;
  }
  // pick 'a' = safe, 'b' = risky. Returns { win, grana, text } or null.
  function bizChoose(s, id, pick) {
    var b = bizGet(s, id), d = bizDef(id); if (!b || !d || !b.ev || (pick !== 'a' && pick !== 'b')) return null;
    var e = d.ev, win = pick === 'a' || rand(s) < e.p, g = 0, text;
    b.ev = 0;
    if (d.sp && !d.lx && lxSold(s)) return null;
    if (bizHeld(s, d)) {
      g = win ? Math.round(bizRate(s, id) * SP.share * (pick === 'a' ? e.ah : e.bh)) : -Math.min(Math.floor(spWallet(s, 'sp')), Math.round(bizRate(s, id) * SP.share / 2));
      spGive(s, g); if (g > 0) s.totalGrana += g;
      return { win: win, grana: g, text: win ? (pick === 'a' ? 'Resolvido sem susto.' : e.ok) : e.fail };
    }
    if (d.sp && spCity(s) !== 'sp') { b.ev = 1; return null; }
    if (win) { g = Math.round(bizRate(s, id) * (pick === 'a' ? e.ah : e.bh)); s.grana += g; s.totalGrana += g; text = pick === 'a' ? 'Resolvido sem susto.' : e.ok; }
    else if (b.mgr) { g = -Math.min(Math.floor(s.grana), Math.round(bizRate(s, id) / 2)); s.grana += g; text = e.fail; } // no register to lose
    else { g = -Math.floor(b.stock / 2); b.stock += g; text = e.fail; }
    return { win: win, grana: g, text: text };
  }
  function bizTick(s) {
    for (var i = 0; i < BIZ.length; i++) {
      var d = BIZ[i], b = s.biz[d.id]; if (!b || b.moved || bizSold(s, d)) continue;
      var rate = bizNow(s, d.id), cap = bizRate(s, d.id) * bizCapH(s, d.id);
      if (bizHeld(s, d)) {} // holding: no till of its own, only the troubles from far away
      else if (b.mgr) {
        b.acc += rate * (1 - bizCut(s, d.id)) / 3600;
        if (b.acc >= 1) { var m = Math.floor(b.acc); b.acc -= m; if (d.sp) spGive(s, m); else s.grana += m; s.totalGrana += m; }
      } else if (b.stock < cap) {
        b.acc += rate / 3600;
        if (b.acc >= 1) { var a = Math.floor(b.acc); b.acc -= a; b.stock = Math.min(cap, b.stock + a); }
      }
      if (!b.ev) { b.t += 1; if (b.t >= bizEvSecs(s, d.id)) { b.t = 0; b.ev = 1; } }
    }
  }

  /* São Paulo, chapter 2 (owner, 7 Dec; docs/SPEC.md). Hidden until SP.on: the choice is "holding" (Rio keeps paying
     40%) or "venda" (7 days of that, paid at once; Rio stops). Each city has its own wallet: s.grana is the one of the
     city the hero is in, s.sp.other the other one. */
  // Open to everyone since 9 Dec (owner: "libere as fases de sao paulo para qualquer jogador que ja tenha completado a fase 35"); spReady still asks for phase 35 done.
  var SP = { on: true, rioPhases: 35, share: 0.4, saleHours: 7 * 24 };
  function spReady(s) { return SP.on && !s.sp && phaseUnlocked(s, SP.rioPhases - 1) && goalMet(s, SP.rioPhases - 1); }
  function spSold(s) { return !!(s.sp && s.sp.route === 'venda'); }
  function rioHourly(s) { var t = kioskRate(s); BIZ.forEach(function (d) { if (!d.sp) t += bizRate(s, d.id); }); return t; }
  function holdingHourly(s) { return rioHourly(s) * SP.share; }
  function saleValue(s) { return Math.round(holdingHourly(s) * SP.saleHours); }
  function spChoose(s, route) {
    if (!spReady(s) || (route !== 'holding' && route !== 'venda')) return false;
    if (!collectKiosk(s)) s.collects = (s.collects || 0) + 1; // today's "collect the till" mission must not get stuck
    bizCollectAll(s); // the tills go to the Rio wallet before leaving
    var sale = route === 'venda' ? saleValue(s) : 0;
    if (route === 'venda') fechaPedido(s);
    s.sp = { route: route, city: 'sp', other: s.grana, acc: 0, paid: 0, sale: sale };
    s.grana = sale; s.totalGrana += sale; s.kioskBoost = 0; s.kioskAcc = 0;
    if (route === 'venda') BIZ.forEach(function (d) { var b = bizGet(s, d.id); if (b) b.ev = 0; });
    dailyFix(s);
    return true;
  }
  function spTravel(s, city) {
    if (!s.sp || (city !== 'rio' && city !== 'sp') || s.sp.city === city) return false;
    var g = s.grana; s.grana = s.sp.other; s.sp.other = g; s.sp.city = city; return true;
  }
  function spSync(s) { if (s.sp) spTravel(s, s.area === 1 && stage(s).sp ? 'sp' : 'rio'); }
  function spWallet(s, city) { return !s.sp ? (city === 'rio' ? s.grana : 0) : s.sp.city === city ? s.grana : s.sp.other; }
  function spGive(s, g) { if (s.sp.city === 'sp') s.grana += g; else s.sp.other += g; }
  function spPay(s, secs) { // the holding's transfer, always into the São Paulo wallet
    if (!s.sp || s.sp.route !== 'holding' || secs <= 0) return 0;
    s.sp.acc += holdingHourly(s) * secs / 3600;
    var m = Math.floor(s.sp.acc + 1e-6); if (m < 1) return 0;
    s.sp.acc -= m; s.sp.paid += m; s.totalGrana += m; spGive(s, m); return m;
  }

  /* Lisbon businesses (owner, 23 Dec; docs/SPEC.md "Negócios de Lisboa"): on the way to phase 101 the São Paulo businesses go
     to the holding (40%, no stop) or are sold (7 days of that at once). The São Paulo wallet goes with her: it is the same one.
     s.lx = null or { route, sale, acc, paid }. on: false on the site until the owner says "pode publicar"; game.js turns it on here. */
  var LX = { on: true, share: 0.4, saleHours: 7 * 24 };
  function lxReady(s) { return LX.on && !!s.mundo && !s.lx; }
  function lxSold(s) { return !!(s.lx && s.lx.route === 'venda'); }
  function lxHourly(s) { var t = 0; BIZ.forEach(function (d) { if (d.sp && !d.lx) t += bizRate(s, d.id); }); return t * LX.share; }
  function lxSale(s) { return Math.round(lxHourly(s) * LX.saleHours); }
  function lxChoose(s, route) {
    if (!lxReady(s) || (route !== 'holding' && route !== 'venda')) return false;
    BIZ.forEach(function (d) { if (d.sp && !d.lx) bizCollect(s, d.id); }); // nothing stays in the tills
    var sale = route === 'venda' ? lxSale(s) : 0;
    if (sale) { spGive(s, sale); s.totalGrana += sale; BIZ.forEach(function (d) { var b = bizGet(s, d.id); if (b && d.sp && !d.lx) b.ev = 0; }); }
    s.lx = { route: route, sale: sale, acc: 0, paid: 0 }; return true;
  }
  function lxPay(s, secs) {
    if (!s.lx || s.lx.route !== 'holding' || secs <= 0) return 0;
    s.lx.acc += lxHourly(s) * secs / 3600;
    var m = Math.floor(s.lx.acc + 1e-6); if (m < 1) return 0;
    s.lx.acc = Math.max(0, s.lx.acc - m); s.lx.paid += m; s.totalGrana += m; spGive(s, m); return m;
  }

  /* Minicaso "A Bolsa Trocada" (docs/PILOTO_BOLSA.md, part A): three witnesses, then where and who. A wrong guess never
     takes anything: it only counts and gives one more hint. The screens are in minicaso.js.
     s.caso = null (not started) or { p: [witnesses heard], onde, quem (solved: 1), erros, done }.
     Open to everyone since 23 Dec (owner: "pode publicar A Bolsa Trocada"). */
  var CASO = {
    on: true, after: 5, // opens with the goal of phase 5 done
    quem: ['ambulante', 'musico', 'porteiro'],
    onde: ['central', 'leme', 'maracana'], ondeOk: 'central',
    suspeitas: { traca: { chapeu: 'verde', cheiro: 'naftalina' }, perfume: { chapeu: 'verde', cheiro: 'perfume' }, roxa: { chapeu: 'roxo', cheiro: 'naftalina' } },
    pistas: { chapeu: 'verde', cheiro: 'naftalina' }
  };
  function casoReady(s) { return CASO.on && !(s.caso && s.caso.done) && phaseUnlocked(s, CASO.after); }
  function casoStep(s) { // where the player is: intro, pistas, onde, quem, fim
    var c = s.caso; return !c ? 'intro' : c.done ? 'fim' : c.p.length < CASO.quem.length ? 'pistas' : !c.onde ? 'onde' : 'quem';
  }
  function casoStart(s) { if (!casoReady(s) || s.caso) return false; s.caso = { p: [], onde: 0, quem: 0, erros: 0, done: 0 }; return true; }
  function casoAsk(s, id) { if (!casoReady(s) || !s.caso || CASO.quem.indexOf(id) < 0) return false; if (s.caso.p.indexOf(id) < 0) s.caso.p.push(id); return true; }
  function casoPrize(s) { // one hour of what she earns now
    var h = (s.sp ? holdingRate(s) : kioskRate(s)) + bizTotalRate(s); return Math.max(300, Math.round(h));
  }
  function holdingRate(s) { return (s.sp && s.sp.route === 'holding' ? holdingHourly(s) : 0) + (s.lx && s.lx.route === 'holding' ? lxHourly(s) : 0); }
  function casoMatch(id) { var a = CASO.suspeitas[id]; return !!a && a.chapeu === CASO.pistas.chapeu && a.cheiro === CASO.pistas.cheiro; }
  // null = not allowed now; { ok: false } = wrong; { ok: true, grana } = right (grana only when the case closes)
  function casoGuess(s, id) {
    var step = casoReady(s) ? casoStep(s) : '', c = s.caso, ok;
    if (step === 'onde' && CASO.onde.indexOf(id) >= 0) { ok = id === CASO.ondeOk; if (ok) c.onde = 1; }
    else if (step === 'quem' && CASO.suspeitas[id]) { ok = casoMatch(id); if (ok) c.quem = 1; }
    else return null;
    if (!ok) { c.erros += 1; return { ok: false }; }
    if (!c.quem) return { ok: true, grana: 0 };
    var g = casoPrize(s); c.done = 1; s.grana += g; s.totalGrana += g;
    return { ok: true, grana: g };
  }

  function setDiff(s, id) { if (!unlockedDiffs(s).some(function (d) { return d.id === id; })) return false; s.diff = id; s.enemy = null; return true; }
  function setHunting(s, on) { if (on && s.pique <= 0) return false; s.hunting = !!on; s.tired = 0; if (!on) s.enemy = null; return true; }
  // Pique back: a hero who stopped only because it ended (tired) goes back by himself; one paused by the player stays paused.
  function wakeUp(s) { if (s.tired && s.pique > 0) { s.tired = 0; s.hunting = true; s.piqueAcc = 0; } }
  function gainPique(s, n) { var was = s.pique; s.pique = Math.min(PIQUE_MAX, s.pique + n); wakeUp(s); return s.pique - was; }

  /* Rewarded videos (owner, 2 Dec: "videos de ads para monetizar"): the player chooses to watch; the bonus is applied here,
     outside tick, so offline == live still holds. 6 a day in all (Brasília date passed in by the page). */
  var AD = { daily: 6, pique: 120, kioskH: 1, offlineCapH: 8 };
  function adLeft(s, today) { return s.adDay === today ? Math.max(0, AD.daily - (s.adCount || 0)) : AD.daily; }
  function adCan(s, spot, amount) {
    if (spot === 'pique') return s.pique < PIQUE_MAX;
    if (spot === 'kiosk') return !s.sp && s.kioskStock < kioskRate(s) * KIOSK_CAP_H;
    if (spot === 'offline') return amount > 0;
    return false;
  }
  function adReward(s, spot, today, amount) {
    if (!adLeft(s, today) || !adCan(s, spot, amount)) return 0;
    var got = 0;
    if (spot === 'pique') { got = gainPique(s, AD.pique); if (got > 0) { s.hunting = true; s.tired = 0; } }
    else if (spot === 'kiosk') { var cap = kioskRate(s) * KIOSK_CAP_H; got = s.kioskMgr ? Math.round(kioskRate(s) * AD.kioskH) : Math.min(cap, s.kioskStock + Math.round(kioskRate(s) * AD.kioskH)) - s.kioskStock; if (s.kioskMgr) { s.grana += got; s.totalGrana += got; } else s.kioskStock += got; }
    else if (spot === 'offline') { got = Math.round(Math.min(amount, kioskRate(s) * AD.offlineCapH)); s.grana += got; s.totalGrana += got; }
    if (s.adDay !== today) { s.adDay = today; s.adCount = 0; }
    s.adCount += 1;
    return got;
  }


  /* Missões do dia + sequência de dias (owner, 2 Dec: "construa"). Like the rewarded videos, all of it runs outside
     tick, on the Brasília date the page passes in, so offline == live still holds. Tasks count a counter minus its
     value when the day started. docs/SPEC.md "Missões do dia e sequência de dias". */
  var MISSIONS = {
    kills: { txt: 'Derrote {n} inimigos na praia', have: function (s) { return s.kills; }, need: function (s) { return Math.min(200, 30 + 2 * s.level); } },
    pombo: { txt: 'Derrote {n} Pombos Brigões', have: function (s) { return (s.bestiary && s.bestiary['pombo-brigao']) || 0; }, need: function (s) { return Math.min(30, 6 + Math.floor(s.level / 3)); } },
    grana: { txt: 'Ganhe {n} de grana', have: function (s) { return s.totalGrana; }, need: function (s) { return Math.round(kioskRate(s) * 0.5 + 150 * s.level); } },
    collect: { txt: 'Recolha o caixa do Seu Tião', have: function (s) { return s.collects || 0; }, need: function () { return 1; }, ok: function (s) { return !s.kioskMgr && !s.sp; } },
    dish: { txt: 'Peça um prato no quiosque', have: function (s) { return s.dishCount || 0; }, need: function () { return 1; }, ok: function (s) { return s.kioskLevel >= 2 && !spSold(s); } },
    bags: { txt: 'Recupere {n} bolsas no Centro', have: function (s) { return s.run.escapes; }, need: function (s) { return Math.min(25, 4 + Math.floor(s.run.level / 4)); }, ok: function (s) { return ouvidorOpen(s); } },
    boss: { txt: 'Desmonte um Arrastão ou prenda o Rei do Ouvidor', have: function (s) { return s.bossWins + s.run.bossWins; }, need: function () { return 1; }, ok: function (s) { return s.level >= 6; } }
  };
  var DAILY = { tasks: 3, streakCap: 7, chestMates: 2, chestPique: 60, weekMates: 3 };
  function dayNum(day) { var p = String(day).split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  function missionReward(s) { return Math.round(kioskRate(s) * 0.5 + 100 * s.level); }
  function streakReward(s, n) { return Math.round((100 * s.level + kioskRate(s) * 0.25) * Math.min(n, DAILY.streakCap)); }
  // First call of a new day: pays the streak, draws the 3 tasks. Returns null when the day has already started.
  function dailyStart(s, day) {
    var dn = dayNum(day);
    if (!isFinite(dn) || s.daily.day === day) return null;
    if (s.streak.last && dn <= dayNum(s.streak.last)) return null; // clock set back: nothing
    var n = (s.streak.last && dn - dayNum(s.streak.last) === 1) ? s.streak.n + 1 : 1;
    var g = streakReward(s, n), week = n % DAILY.streakCap === 0;
    s.grana += g; s.totalGrana += g;
    if (week) { s.mates += DAILY.weekMates; gainPique(s, PIQUE_MAX); }
    s.streak = { last: day, n: n, best: Math.max(s.streak.best || 0, n) };
    var ids = Object.keys(MISSIONS).filter(function (id) { return !MISSIONS[id].ok || MISSIONS[id].ok(s); });
    var seed = (dn * 2654435761) >>> 0, tasks = [];
    while (tasks.length < DAILY.tasks && ids.length) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var id = ids.splice(seed % ids.length, 1)[0];
      tasks.push({ id: id, need: MISSIONS[id].need(s), base: MISSIONS[id].have(s), done: false });
    }
    s.daily = { day: day, tasks: tasks, chest: false };
    return { streak: n, grana: g, week: week };
  }
  // Sold the Rio businesses with today's "peça um prato" still open: it became impossible, so another mission takes its place.
  function dailyFix(s) {
    if (!spSold(s) || !s.daily) return s;
    s.daily.tasks.forEach(function (t, i) {
      if (t.id !== 'dish' || t.done || missionHave(s, t) >= t.need) return;
      var id = ['bags', 'kills', 'pombo', 'grana'].filter(function (k) { return (!MISSIONS[k].ok || MISSIONS[k].ok(s)) && !s.daily.tasks.some(function (o) { return o.id === k; }); })[0];
      if (id) s.daily.tasks[i] = { id: id, need: MISSIONS[id].need(s), base: MISSIONS[id].have(s), done: false };
    });
    return s;
  }
  function missionHave(s, t) { return Math.max(0, Math.min(t.need, MISSIONS[t.id].have(s) - t.base)); }
  function missionText(t) { return MISSIONS[t.id].txt.replace('{n}', Math.floor(t.need).toLocaleString('pt-BR')); }
  function claimMission(s, i) {
    var t = s.daily.tasks[i];
    if (!t || t.done || missionHave(s, t) < t.need) return 0;
    var g = missionReward(s); t.done = true; s.grana += g; s.totalGrana += g;
    // the prize must not finish the "ganhe grana" task of the same day by itself
    s.daily.tasks.forEach(function (o) { if (o.id === 'grana' && !o.done) o.base += g; });
    return g;
  }
  function chestReady(s) { return s.daily.tasks.length > 0 && !s.daily.chest && s.daily.tasks.every(function (t) { return t.done; }); }
  function claimChest(s) {
    if (!chestReady(s)) return null;
    var g = missionReward(s) * 2, pq = gainPique(s, DAILY.chestPique);
    s.daily.chest = true; s.grana += g; s.totalGrana += g; s.mates += DAILY.chestMates;
    return { grana: g, mates: DAILY.chestMates, pique: pq };
  }
  function dailyClaimable(s) { return chestReady(s) || s.daily.tasks.some(function (t) { return !t.done && missionHave(s, t) >= t.need; }); }

  /* Bicho da Sorte (owner, 2 Dec: "o jogador deve comprar um ticket do bicho da sorte usando grana"). A daily raffle with
     play grana only. Runs outside tick on the Brasília date; the page gives the salt. docs/SPEC.md "Bicho da Sorte". */
  var BICHOS = [{ id: 'capivara', name: 'Capivara', e: '🦫' }, { id: 'pombo', name: 'Pombo', e: '🐦' }, { id: 'mico', name: 'Mico', e: '🐒' }, { id: 'gaivota', name: 'Gaivota', e: '🕊️' },
    { id: 'siri', name: 'Siri', e: '🦀' }, { id: 'tucano', name: 'Tucano', e: '🦜' }, { id: 'viralata', name: 'Vira-lata', e: '🐕' }, { id: 'jacare', name: 'Jacaré', e: '🐊' }];
  var BICHO = { level: 3, mult: 6, min: 50 };
  function bichoCost(s) { return Math.max(BICHO.min, Math.round(missionReward(s) * 0.5)); }
  function bichoDrawn(day, salt) { var x = (dayNum(day) * 2654435761 + (salt >>> 0) * 40503 + 12345) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; x = Math.imul(x, 3266489917) >>> 0; x ^= x >>> 16; return (x >>> 0) % BICHOS.length; }
  function bichoCan(s, day) { return s.level >= BICHO.level && !s.bicho && !(s.bichoLast && s.bichoLast.bought === day); }
  function buyBicho(s, day, pick, salt) {
    pick = Math.floor(pick); var c = bichoCost(s);
    if (!isFinite(dayNum(day)) || !bichoCan(s, day) || !(pick >= 0 && pick < BICHOS.length) || s.grana < c) return false;
    s.grana -= c; s.bicho = { day: day, pick: pick, cost: c, salt: (salt >>> 0) };
    return true;
  }
  // On a later day than the ticket's: shows the draw and pays. Returns null while there is nothing to show.
  function bichoResolve(s, day) {
    var b = s.bicho; if (!b || !(dayNum(day) > dayNum(b.day))) return null;
    var drawn = bichoDrawn(b.day, b.salt), prize = drawn === b.pick ? b.cost * BICHO.mult : 0;
    s.grana += prize; s.bicho = null; if (prize) s.bichoWins = (s.bichoWins || 0) + 1;
    s.bichoLast = { day: b.day, pick: b.pick, drawn: drawn, prize: prize, bought: b.day };
    return s.bichoLast;
  }

  /* Roda de Altinha: tap minigame (docs/SPEC.md). The page plays the round and reports the touches; the prize is capped. */
  var ALTINHA = { daily: 3, cap: 50 };
  function altinhaPer(s) { return Math.max(2, Math.round(missionReward(s) * 0.02)); }
  function altinhaLeft(s, day) {
    var a = s.altinha; if (!isFinite(dayNum(day))) return 0;
    if (a.day && dayNum(day) < dayNum(a.day)) return 0; // clock set back
    return a.day === day ? Math.max(0, ALTINHA.daily - a.n) : ALTINHA.daily;
  }
  function altinhaClaim(s, day, touches) {
    var t = Math.floor(touches); if (!isFinite(t) || t < 0) t = 0;
    var left = altinhaLeft(s, day), record = t > s.altinha.best, g = 0;
    if (record) s.altinha.best = t;
    if (left > 0 && t > 0) {
      g = altinhaPer(s) * Math.min(t, ALTINHA.cap);
      s.altinha.n = (s.altinha.day === day ? s.altinha.n : 0) + 1; s.altinha.day = day;
      s.grana += g; s.totalGrana += g;
    }
    return { grana: g, record: record, touches: t };
  }

  /* Atividades enquanto espera (docs/SPEC.md, owner 2026-12-02): Quiz da Fofoca, Caça na areia, Futevôlei, Dominó.
     The page plays them (atividades.js) and reports the result; prizes and daily limits live here, in s.act. */
  var ACT = { quiz: { daily: 3, share: 0.4 }, areia: { daily: 3, lives: 2, share: [0.3, 0.5, 0.7, 0.9, 1.1], phases: [{ n: 'Posto 2', w: 7, h: 8, m: 7 }, { n: 'Posto 6', w: 8, h: 9, m: 12 }, { n: 'Arpoador', w: 8, h: 11, m: 17 }, { n: 'Leme', w: 9, h: 11, m: 21 }, { n: 'Réveillon', w: 9, h: 13, m: 27 }] }, volei: { daily: 3, per: 0.03, cap: 30 }, domino: { daily: 3, win: 0.6, lose: 0.1 }, vagao: { daily: 3, win: 0.8, perRow: 0.1, trains: 5 }, camelo: { daily: 3, win: 0.8, per: 0.05, trains: 5 }, gringo: { daily: 3, per: 0.15 } };
  function actFresh() { return { vgBy: {}, cmBy: {}, dmBy: {}, day: '', n: { quiz: 0, areia: 0, volei: 0, domino: 0, vagao: 0, camelo: 0, gringo: 0 }, dug: [], quiz: [], voleiBest: 0, dominoWins: 0, vgWins: 0, cmWins: 0, grWins: 0, sandBest: 0 }; }
  function actDay(s, day) { // rolls the counters over to a new day; false if the day is not valid or the clock went back
    if (!s.act) s.act = actFresh();
    var dn = dayNum(day); if (!isFinite(dn)) return false;
    if (s.act.day && dn < dayNum(s.act.day)) return false;
    if (s.act.day !== day) { s.act.day = day; s.act.n = { quiz: 0, areia: 0, volei: 0, domino: 0, vagao: 0, camelo: 0, gringo: 0 }; s.act.dug = []; s.act.quiz = []; }
    return true;
  }
  function actLeft(s, kind, day) {
    if (!ACT[kind] || !isFinite(dayNum(day))) return 0;
    var a = s.act || actFresh();
    if (a.day && dayNum(day) < dayNum(a.day)) return 0;
    return a.day === day ? Math.max(0, ACT[kind].daily - (a.n[kind] || 0)) : ACT[kind].daily;
  }
  function actGive(s, g) { g = Math.max(0, Math.round(g)); s.grana += g; s.totalGrana += g; return g; }
  // Caça na areia (minefield): the board is played in atividades.js; only a cleared board pays. s.act.sandBest = phases beaten.
  function areiaPhase(s) { return Math.min(ACT.areia.phases.length - 1, s.act && s.act.sandBest || 0); } // newest phase open
  function areiaClaim(s, day, ph, won) {
    if (!(ph === Math.floor(ph) && ph >= 0 && ph <= areiaPhase(s)) || !actDay(s, day)) return null;
    var r = { grana: 0, mates: 0, unlocked: false, won: !!won };
    if (!won) return r;
    if (ph === (s.act.sandBest || 0)) { s.act.sandBest = ph + 1; r.unlocked = ph + 1 < ACT.areia.phases.length; }
    if (actLeft(s, 'areia', day)) {
      if (!s.act.n.areia) { r.mates = 1; s.mates += 1; }
      r.grana = actGive(s, missionReward(s) * ACT.areia.share[ph]); s.act.n.areia += 1;
    }
    return r;
  }
  function quizClaim(s, day, qi, right) {
    qi = Math.floor(qi);
    if (!(qi >= 0 && qi < ACT.quiz.daily) || !actLeft(s, 'quiz', day) || !actDay(s, day) || s.act.quiz.indexOf(qi) >= 0) return null;
    s.act.quiz.push(qi); s.act.n.quiz += 1;
    return { grana: right ? actGive(s, missionReward(s) * ACT.quiz.share) : 0, right: !!right };
  }
  function voleiPer(s) { return Math.max(2, Math.round(missionReward(s) * ACT.volei.per)); }
  function voleiClaim(s, day, hits) {
    var t = Math.floor(hits); if (!isFinite(t) || t < 0) t = 0;
    if (!actDay(s, day)) return { grana: 0, record: false, hits: t };
    var record = t > s.act.voleiBest, g = 0;
    if (record) s.act.voleiBest = t;
    if (actLeft(s, 'volei', day) && t > 0) { g = actGive(s, voleiPer(s) * Math.min(t, ACT.volei.cap)); s.act.n.volei += 1; }
    return { grana: g, record: record, hits: t };
  }
  // Dominó (owner, 18 Dec): the prize follows the phase (same base as the Vagão) and each phase has its own ladder of
  // levels 1..9: every win in the phase raises the level (smarter Cidinha, bigger prize). Old saves: wins so far count for the phase she is in.
  function dominoWins(s) {
    var a = s.act, k = s.run.stage;
    if (!a) return 0;
    if (!a.dmBy) a.dmBy = (a.dominoWins ? (function (o) { o[k] = a.dominoWins; return o; })({}) : {});
    return a.dmBy[k] || 0;
  }
  function dominoLevel(s) { return Math.min(8, dominoWins(s)) + 1; }
  function dominoSmart(s) { return Math.min(0.9, (dominoLevel(s) - 1) * 0.11); } // chance per turn that the Cidinha thinks before she plays
  function dominoPrize(s) { return Math.round(vagaoBase(s) * ACT.domino.win * (1 + VAGAO.tierBonus * (dominoLevel(s) - 1))); }
  function dominoClaim(s, day, win) {
    if (!actDay(s, day)) return { grana: 0, level: 1 };
    var lvl = dominoLevel(s), mult = 1 + VAGAO.tierBonus * (lvl - 1);
    if (win) { s.act.dominoWins += 1; s.act.dmBy[s.run.stage] = dominoWins(s) + 1; }
    if (!actLeft(s, 'domino', day)) return { grana: 0, level: lvl };
    s.act.n.domino += 1;
    return { grana: actGive(s, vagaoBase(s) * (win ? ACT.domino.win * mult : ACT.domino.lose)), level: lvl };
  }

  /* Vagão Lotado (owner, 3 Dec): falling groups of passengers in a packed car. A full row is a row that fits;
     enough rows before the doors close and she is in. Each win raises the goal by one row, up to `max` (owner, 3 Dec),
     with more time and a bigger prize. Pure state here, the page only draws it. y = 0 is the top. */
  // Owner, 11 Dec: a bigger car (8x14, was 6x10) with more time per row, two new groups (the line of 4, the zig-zag)
  // and a peek at the next group (g.next).
  var VAGAO = { w: 8, h: 14, secs: 90, secsPerRow: 18, goal: 4, max: 12, fall: 650, minFall: 340, speedStep: 35, tierBonus: 0.12, catches: 12,
    shapes: [[[0, 0], [0, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [0, 1], [0, 2], [1, 2]],
      [[0, 0], [1, 0], [2, 0], [3, 0]], [[1, 0], [2, 0], [0, 1], [1, 1]]] };
  function vagaoRand(g) { g.rng = (Math.imul(g.rng, 1664525) + 1013904223) >>> 0; return g.rng / 4294967296; }
  function vagaoFits(g, cells, x, y) {
    return cells.every(function (c) { var cx = x + c[0], cy = y + c[1]; return cx >= 0 && cx < g.w && cy >= 0 && cy < g.h && !g.cells[cy * g.w + cx]; });
  }
  function vagaoPick(g) {
    var k = Math.floor(vagaoRand(g) * VAGAO.shapes.length);
    return { cells: VAGAO.shapes[k].map(function (c) { return c.slice(); }), color: 1 + Math.floor(vagaoRand(g) * 7) };
  }
  function vagaoSpawn(g) { // the waiting group gets in; a new one waits on the platform
    var n = g.next || vagaoPick(g); g.next = vagaoPick(g);
    var wide = Math.max.apply(null, n.cells.map(function (c) { return c[0]; })) + 1;
    var p = { cells: n.cells, x: Math.floor((g.w - wide) / 2), y: 0, color: n.color };
    if (!vagaoFits(g, p.cells, p.x, p.y)) { g.over = true; g.piece = null; return; }
    g.piece = p;
  }
  function vagaoLand(g) { // where the group would stop if dropped now (the shadow on the floor)
    if (!g.piece) return null;
    var y = g.piece.y; while (vagaoFits(g, g.piece.cells, g.piece.x, y + 1)) y += 1;
    return y;
  }
  // Owner, 17 Dec: the prize follows the income of the phase she is in (a win is worth `catches` ordinary catches of that
  // phase, never less than the old kiosk-based reward), and each phase has its own ladder of levels: level n asks for
  // goal + n - 1 rows, makes the group fall faster and pays 12% more per level on top of the longer goal.
  function vagaoCatch(s) { var st = stage(s), c = CHASERS[st.foe || 'trombadao'] || CHASERS.trombadao; return Math.round(c.grana * st.reward * (1 + ((s.run.level || 1) - 1) * 0.06) * (1 + fase(s, 'premio', 0))); }
  function vagaoBase(s) { return Math.max(missionReward(s), Math.round(vagaoCatch(s) * VAGAO.catches)); }
  function vagaoWins(s) {
    var a = s.act, k = s.run.stage;
    if (!a) return 0;
    if (!a.vgBy) a.vgBy = (a.vgWins ? (function (o) { o[k] = a.vgWins; return o; })({}) : {}); // old saves: the wins so far count for the phase she is in
    return a.vgBy[k] || 0;
  }
  function vagaoLevel(s) { return Math.min(VAGAO.max - VAGAO.goal, vagaoWins(s)) + 1; }
  function vagaoGoal(s) { return VAGAO.goal + vagaoLevel(s) - 1; }
  function vagaoPrize(s) { var lvl = vagaoLevel(s); return Math.round(vagaoBase(s) * ACT.vagao.win * vagaoGoal(s) / VAGAO.goal * (1 + VAGAO.tierBonus * (lvl - 1))); }
  function vagaoFall(s) { return Math.max(VAGAO.minFall, VAGAO.fall - VAGAO.speedStep * (vagaoLevel(s) - 1)); }
  function vagaoSecs(goal) { return VAGAO.secs + VAGAO.secsPerRow * Math.max(0, goal - VAGAO.goal); }
  function vagaoNew(seed, goal) {
    var g = { w: VAGAO.w, h: VAGAO.h, goal: goal || VAGAO.goal, cells: [], rows: 0, over: false, won: false, piece: null, rng: (seed >>> 0) || 1 };
    for (var i = 0; i < g.w * g.h; i++) g.cells.push(0);
    vagaoSpawn(g);
    return g;
  }
  function vagaoMove(g, dx) {
    if (g.over || !vagaoFits(g, g.piece.cells, g.piece.x + dx, g.piece.y)) return false;
    g.piece.x += dx; return true;
  }
  function vagaoRotate(g) {
    if (g.over) return false;
    var p = g.piece, maxY = Math.max.apply(null, p.cells.map(function (c) { return c[1]; }));
    var turned = p.cells.map(function (c) { return [maxY - c[1], c[0]]; }), kick = [0, -1, 1, -2, 2, -3]; // the line of 4 needs a longer kick off the wall
    for (var i = 0; i < kick.length; i++) if (vagaoFits(g, turned, p.x + kick[i], p.y)) { p.cells = turned; p.x += kick[i]; return true; }
    return false;
  }
  function vagaoStep(g) { // one step of gravity; locks the group when it cannot go down
    if (g.over) return;
    var p = g.piece;
    if (vagaoFits(g, p.cells, p.x, p.y + 1)) { p.y += 1; return; }
    p.cells.forEach(function (c) { g.cells[(p.y + c[1]) * g.w + p.x + c[0]] = p.color; });
    for (var y = g.h - 1; y >= 0; y--) {
      var row = g.cells.slice(y * g.w, (y + 1) * g.w);
      if (row.every(Boolean)) {
        g.cells.splice(y * g.w, g.w);
        for (var i = 0; i < g.w; i++) g.cells.unshift(0);
        g.rows += 1; y += 1; // look at the same line again
      }
    }
    if (g.rows >= g.goal) { g.won = true; g.over = true; g.piece = null; return; }
    vagaoSpawn(g);
  }
  function vagaoDrop(g) {
    if (g.over) return;
    while (vagaoFits(g, g.piece.cells, g.piece.x, g.piece.y + 1)) g.piece.y += 1;
    vagaoStep(g);
  }
  function vagaoClaim(s, day, rows) {
    rows = Math.floor(rows); if (!isFinite(rows) || rows < 0) rows = 0;
    var goal = vagaoGoal(s), lvl = vagaoLevel(s), won = rows >= goal, none = { grana: 0, trains: 0, won: won, goal: goal, level: lvl };
    if (!rows || !actDay(s, day)) return none;
    var base = vagaoBase(s);
    if (won) { s.act.vgWins = (s.act.vgWins || 0) + 1; s.act.vgBy[s.run.stage] = vagaoWins(s) + 1; } // the next game of this phase asks for one more row, prize or not
    if (!actLeft(s, 'vagao', day)) return none;
    s.act.n.vagao += 1;
    var trains = won && phaseUnlocked(s, phaseOf(1, 8)) ? ACT.vagao.trains : 0;
    s.run.onTime = (s.run.onTime || 0) + trains;
    return { grana: actGive(s, base * (won ? ACT.vagao.win * goal / VAGAO.goal * (1 + VAGAO.tierBonus * (lvl - 1)) : ACT.vagao.perRow * rows)), trains: trains, won: won, goal: goal, level: lvl };
  }

  /* Camelô do Vagão (owner, 3 Dec): up to three passengers wait with an order; tap the product to serve the most
     impatient one who wants it. Reach the sales goal before the next station. Each win raises the goal. Times in ms. */
  var CAMELO = { seats: 3, lives: 3, goal: 8, step: 2, max: 24, patience: 8000, faster: 400, minPatience: 4200, gap: 600, wrong: 2000, doubleFrom: 3, double: 0.35,
    items: [{ e: '🍬', name: 'Bala' }, { e: '🎧', name: 'Fone' }, { e: '📱', name: 'Capinha' }, { e: '☂️', name: 'Guarda-chuva' }, { e: '🔌', name: 'Carregador' }, { e: '🥜', name: 'Amendoim' }] };
  // owner, 18 Dec: like the Vagão, the prize follows the phase and every phase has its own ladder (wins in cmBy[stage]); old saves seed the phase she is in
  function camelWins(s) {
    var a = s.act, k = s.run.stage;
    if (!a) return 0;
    if (!a.cmBy) a.cmBy = (a.cmWins ? (function (o) { o[k] = a.cmWins; return o; })({}) : {});
    return a.cmBy[k] || 0;
  }
  function camelLevel(s) { return Math.min((CAMELO.max - CAMELO.goal) / CAMELO.step, camelWins(s)); }
  function camelPrize(s) { return Math.round(vagaoBase(s) * ACT.camelo.win * camelGoal(s) / CAMELO.goal * (1 + VAGAO.tierBonus * camelLevel(s))); }
  function camelGoalAt(level) { return Math.min(CAMELO.max, CAMELO.goal + CAMELO.step * level); }
  function camelGoal(s) { return camelGoalAt(camelLevel(s)); }
  function camelSecs(goal) { return 20 + Math.round(goal * 3.5); }
  function camelPatience(level) { return Math.max(CAMELO.minPatience, CAMELO.patience - CAMELO.faster * level); }
  function camelPick(g) {
    var n = CAMELO.items.length, first = Math.floor(vagaoRand(g) * n), wants = [first];
    if (g.level >= CAMELO.doubleFrom && vagaoRand(g) < CAMELO.double) wants.push((first + 1 + Math.floor(vagaoRand(g) * (n - 1))) % n);
    var max = camelPatience(g.level) * (wants.length > 1 ? 1.4 : 1);
    return { face: 1 + Math.floor(vagaoRand(g) * 8), wants: wants, left: max, max: max };
  }
  function camelNew(seed, level) {
    level = level || 0;
    var g = { level: level, goal: camelGoalAt(level), time: camelSecs(camelGoalAt(level)) * 1000, seats: [], wait: [], sales: 0, lost: 0, over: false, won: false, rng: (seed >>> 0) || 1 };
    for (var i = 0; i < CAMELO.seats; i++) { g.seats.push(null); g.wait.push(i * CAMELO.gap); }
    g.seats[0] = camelPick(g);
    return g;
  }
  function camelStep(g, dt) {
    if (g.over) return;
    g.time -= dt;
    g.seats.forEach(function (p, i) {
      if (!p) { g.wait[i] -= dt; if (g.wait[i] <= 0) g.seats[i] = camelPick(g); return; }
      p.left -= dt;
      if (p.left <= 0) { g.seats[i] = null; g.wait[i] = CAMELO.gap; g.lost += 1; }
    });
    if (g.lost >= CAMELO.lives || g.time <= 0) { g.time = Math.max(0, g.time); g.over = true; }
  }
  function camelSell(g, item) { // 'sale', 'part' (one of two items), 'wrong' or null when the game is over
    if (g.over) return null;
    var best = -1;
    g.seats.forEach(function (p, i) { if (p && p.wants.indexOf(item) >= 0 && (best < 0 || p.left < g.seats[best].left)) best = i; });
    if (best < 0) { g.time -= CAMELO.wrong; if (g.time <= 0) { g.time = 0; g.over = true; } return 'wrong'; }
    var q = g.seats[best];
    q.wants.splice(q.wants.indexOf(item), 1);
    if (q.wants.length) return 'part';
    g.seats[best] = null; g.wait[best] = CAMELO.gap; g.sales += 1;
    if (g.sales >= g.goal) { g.won = true; g.over = true; }
    return 'sale';
  }
  function camelClaim(s, day, sales) {
    sales = Math.floor(sales); if (!isFinite(sales) || sales < 0) sales = 0;
    var goal = camelGoal(s), won = sales >= goal, none = { grana: 0, trains: 0, won: won, goal: goal };
    if (!sales || !actDay(s, day)) return none;
    var lvl = camelLevel(s);
    if (won) { s.act.cmWins = (s.act.cmWins || 0) + 1; s.act.cmBy[s.run.stage] = camelWins(s) + 1; }
    if (!actLeft(s, 'camelo', day)) return none;
    s.act.n.camelo += 1;
    var trains = won && phaseUnlocked(s, phaseOf(1, 8)) ? ACT.camelo.trains : 0;
    s.run.onTime = (s.run.onTime || 0) + trains;
    return { grana: actGive(s, vagaoBase(s) * (won ? ACT.camelo.win * goal / CAMELO.goal * (1 + VAGAO.tierBonus * lvl) : ACT.camelo.per * sales)), trains: trains, won: won, goal: goal };
  }

  /* Preço de Gringo (owner, 3 Dec): a tourist asks in their own language, serve the right dish; Seu Tião charges
     three times more (the prize is 3x the other games'). One customer at a time. Times in ms. */
  var GRINGO = { lives: 3, goal: 6, max: 15, patience: 12000, faster: 300, minPatience: 6500, gap: 500, wrongCut: 0.35, hintAt: 0.6, // easier (owner 4 Dec)
    doubleFrom: 3, double: 0.35,
    dishes: [{ id: 'coco', name: 'Água de coco' }, { id: 'milho', name: 'Milho' }, { id: 'pastel', name: 'Pastel' }, { id: 'acai', name: 'Açaí' }, { id: 'picole', name: 'Picolé' }, { id: 'batata', name: 'Batata frita' }],
    langs: [
      { id: 'en', name: 'inglês', from: 0, ask: ['Hello! %s, please!', 'Can I get %s?'], and: ' and ', words: ['a coconut water', 'a corn on the cob', 'a fried pastry', 'that purple bowl', 'a popsicle', 'some French fries'] },
      { id: 'es', name: 'espanhol', from: 0, ask: ['¡Hola! %s, por favor.', '¿Me das %s?'], and: ' y ', words: ['un agua de coco', 'un choclo', 'una empanada frita', 'el bol morado', 'una paleta', 'unas papas fritas'] },
      { id: 'fr', name: 'francês', from: 2, ask: ["Bonjour ! %s, s'il vous plaît.", 'Je voudrais %s.'], and: ' et ', words: ['une eau de coco', 'un épi de maïs', 'un beignet salé', 'le bol violet', 'une glace à l’eau', 'des frites'] },
      { id: 'it', name: 'italiano', from: 2, ask: ['Ciao! %s, per favore.', 'Vorrei %s.'], and: ' e ', words: ['un’acqua di cocco', 'una pannocchia', 'un fagottino fritto', 'la coppa viola', 'un ghiacciolo', 'delle patatine'] },
      { id: 'de', name: 'alemão', from: 4, ask: ['Hallo! %s, bitte.', 'Ich hätte gern %s.'], and: ' und ', words: ['ein Kokoswasser', 'einen Maiskolben', 'eine Teigtasche', 'die lila Schale', 'ein Eis am Stiel', 'Pommes'] },
      // Japanese tourist (owner, 3 Dec): written in roman letters; `face` = his own portrait.
      { id: 'ja', name: 'japonês', from: 0, face: 8, ask: ['Konnichiwa! %s, kudasai!', 'Sumimasen, %s o kudasai.'], and: ' to ', words: ['kokonattsu juusu', 'yaki koon', 'age pai', 'asai booru', 'aisu kyandii', 'furaido poteto'] }] };
  function gringoLevel(s) { return Math.min(GRINGO.max - GRINGO.goal, s.act && s.act.grWins || 0); }
  function gringoGoal(s) { return GRINGO.goal + gringoLevel(s); }
  function gringoSecs(goal) { return 20 + goal * 6; }
  function gringoNext(g) {
    var langs = GRINGO.langs.filter(function (l) { return g.level >= l.from; }), l = langs[Math.floor(vagaoRand(g) * langs.length)], n = GRINGO.dishes.length;
    var wants = [Math.floor(vagaoRand(g) * n)];
    if (g.level >= GRINGO.doubleFrom && vagaoRand(g) < GRINGO.double) wants.push((wants[0] + 1 + Math.floor(vagaoRand(g) * (n - 1))) % n);
    var said = l.ask[Math.floor(vagaoRand(g) * l.ask.length)].replace('%s', wants.map(function (w) { return l.words[w]; }).join(l.and));
    var max = Math.max(GRINGO.minPatience, GRINGO.patience - GRINGO.faster * g.level) * (wants.length > 1 ? 1.4 : 1);
    return { lang: l.id, langName: l.name, say: said.charAt(0).toUpperCase() + said.slice(1), wants: wants, face: gringoFace(l, vagaoRand(g)), left: max, max: max };
  }
  function gringoFace(l, r) { return l.face != null ? l.face : Math.floor(r * 8); }
  function gringoNew(seed, level) {
    level = level || 0;
    var goal = Math.min(GRINGO.max, GRINGO.goal + level);
    var g = { level: level, goal: goal, time: gringoSecs(goal) * 1000, who: null, wait: 0, sales: 0, lost: 0, over: false, won: false, rng: (seed >>> 0) || 1 };
    g.who = gringoNext(g);
    return g;
  }
  function gringoMiss(g) { g.lost += 1; g.who = null; g.wait = GRINGO.gap; if (g.lost >= GRINGO.lives) g.over = true; }
  function gringoStep(g, dt) {
    if (g.over) return;
    g.time -= dt;
    if (g.time <= 0) { g.time = 0; g.over = true; return; }
    if (!g.who) { g.wait -= dt; if (g.wait <= 0) g.who = gringoNext(g); return; }
    g.who.left -= dt;
    if (g.who.left <= 0) gringoMiss(g);
  }
  function gringoServe(g, dish) { // 'sale', 'part', 'wrong' or null when there is nobody to serve
    if (g.over || !g.who) return null;
    var i = g.who.wants.indexOf(dish);
    if (i < 0) { g.who.left -= g.who.max * GRINGO.wrongCut; g.who.hint = true; if (g.who.left <= 0) gringoMiss(g); return 'wrong'; } // owner 4 Dec: a wrong dish costs patience, not a heart
    g.who.wants.splice(i, 1);
    if (g.who.wants.length) return 'part';
    g.who = null; g.wait = GRINGO.gap; g.sales += 1;
    if (g.sales >= g.goal) { g.won = true; g.over = true; }
    return 'sale';
  }
  function gringoClaim(s, day, sales) {
    sales = Math.floor(sales); if (!isFinite(sales) || sales < 0) sales = 0;
    var goal = gringoGoal(s), won = sales >= goal, none = { grana: 0, won: won, goal: goal };
    if (!sales || !actDay(s, day)) return none;
    if (won) s.act.grWins = (s.act.grWins || 0) + 1;
    if (!actLeft(s, 'gringo', day)) return none;
    s.act.n.gringo += 1;
    if (won) s.kioskBoost = KIOSK_BOOST.secs; // a new win starts the hour again; it does not stack
    return { grana: actGive(s, missionReward(s) * ACT.gringo.per * sales), boost: won, won: won, goal: goal };
  }

  /* Conquistas com manchete do Bafafá (docs/SPEC.md). Fixed prizes, each paid once. */
  var TRALHAS = ['canga', 'pochete', 'bilhete', 'som', 'cadeira', 'guarda'];
  function gearCount(s) { var n = 0; TRALHAS.forEach(function (k) { if (has(s, k)) n += 1; }); return n; }
  var CONQ = [
    { id: 'estreia', name: 'Primeiro dia de orla', txt: 'Derrote 10 inimigos', grana: 200, have: function (s) { return s.kills; }, need: 10, head: 'Novato sobrevive ao primeiro dia de orla e já se acha local' },
    { id: 'cem', name: 'Cem na conta', txt: 'Derrote 100 inimigos', grana: 1500, have: function (s) { return s.kills; }, need: 100, head: 'Jogador de altinha derruba 100 e a praia aplaude de pé' },
    { id: 'mil', name: 'Xerife da areia', txt: 'Derrote 1.000 inimigos', grana: 15000, have: function (s) { return s.kills; }, need: 1000, head: '"A orla nunca esteve tão calma", diz ambulante, desconfiado' },
    { id: 'pombos', name: 'Terror dos pombos', txt: 'Derrote 50 Pombos Brigões', grana: 2000, have: function (s) { return (s.bestiary && s.bestiary['pombo-brigao']) || 0; }, need: 50, head: 'Pombos convocam assembleia contra jogador de altinha' },
    { id: 'arrastao', name: 'Aqui não', txt: 'Desmonte um Arrastão', grana: 1500, have: function (s) { return s.bossWins; }, need: 1, head: 'Arrastão é desmontado na base da altinha' },
    { id: 'arrastao10', name: 'Dez arrastões', txt: 'Desmonte 10 Arrastões', grana: 10000, have: function (s) { return s.bossWins; }, need: 10, head: 'Chefe do Arrastão pede transferência para outra praia' },
    { id: 'bolsas', name: 'Lenda do Ouvidor', txt: 'Recupere 25 bolsas no Centro', grana: 3000, have: function (s) { return s.run.escapes; }, need: 25, head: 'Bancária recupera 25 bolsas e vira lenda da Rua do Ouvidor' },
    { id: 'chefes', name: 'Chefes de todo lugar', txt: 'Prenda o chefe da Lapa, da Central e do Estúdio', grana: 25000, have: function (s) { var b = s.run.byBoss || {}; return ['rei-flanelao', 'superdemora', 'diretor'].filter(function (k) { return b[k] > 0; }).length; }, need: 3, head: 'Rosângela prende os chefes da Lapa, da Central e do Estúdio e vira a bancária mais temida do Rio' },
    { id: 'rei', name: 'Xeque no Rei', txt: 'Prenda o Rei do Ouvidor', grana: 8000, have: function (s) { return s.run.bossWins; }, need: 1, head: 'Rei do Ouvidor é preso por bancária de salto alto' },
    { id: 'nivel10', name: 'Nível 10', txt: 'Chegue ao nível 10', grana: 2000, have: function (s) { return s.level; }, need: 10, head: 'Especialistas confirmam: o jogador de altinha está ficando bom' },
    { id: 'nivel25', name: 'Nível 25', txt: 'Chegue ao nível 25', grana: 20000, have: function (s) { return s.level; }, need: 25, head: 'Lenda viva de Copacabana recusa selfie: "tô no meio do rolê"' },
    { id: 'tiao5', name: 'Sócio do Seu Tião', txt: 'Quiosque no nível 5', grana: 3000, have: function (s) { return s.kioskLevel; }, need: 5, head: 'Quiosque do Seu Tião ganha fila e ninguém sabe explicar' },
    { id: 'tiao10', name: 'Império do isopor', txt: 'Quiosque no nível 10', grana: 15000, have: function (s) { return s.kioskLevel; }, need: 10, head: 'Seu Tião abre filial (mentira, é só um isopor maior)' },
    { id: 'semana', name: 'Batendo ponto', txt: '7 dias seguidos de rolê', grana: 5000, have: function (s) { return (s.streak && s.streak.best) || 0; }, need: 7, head: 'Uma semana sem faltar ao rolê: o patrão já desconfia' },
    { id: 'altinha20', name: 'Não deixa cair', txt: '20 toques na Roda de Altinha', grana: 3000, have: function (s) { return (s.altinha && s.altinha.best) || 0; }, need: 20, head: 'Vinte toques sem cair: a praia inteira para pra ver' },
    { id: 'bicho', name: 'Deu na cabeça', txt: 'Acerte o Bicho da Sorte', grana: 2000, have: function (s) { return s.bichoWins || 0; }, need: 1, head: 'Sortudo acerta o bicho e paga rodada de mate pra todo mundo' },
    { id: 'tralhas', name: 'Turista profissional', txt: 'Tenha as 6 tralhas da Loja', grana: 5000, have: function (s) { return gearCount(s); }, need: 6, head: 'De canga, pochete, cadeira e caixa de som: carioca é confundido com turista' },
    { id: 'milhao', name: 'Primeiro milhão', txt: 'Ganhe 1.000.000 de grana no total', grana: 25000, have: function (s) { return s.totalGrana; }, need: 1000000, head: 'Milionário de grana garante: "continuo humilde"' }
  ];
  function conq(id) { for (var i = 0; i < CONQ.length; i++) if (CONQ[i].id === id) return CONQ[i]; return null; }
  function conqDone(s, id) { return !!(s.conq && s.conq[id]); }
  function conqReady(s, id) { var c = conq(id); return !!c && !conqDone(s, id) && c.have(s) >= c.need; }
  function conqClaimable(s) { return CONQ.filter(function (c) { return conqReady(s, c.id); }).length; }
  function conqProgress(s, c) { return Math.max(0, Math.min(1, c.have(s) / c.need)); }
  // The unfinished, not yet claimable conquista that is closest to done (null when none is left).
  function conqNext(s) {
    var best = null;
    CONQ.forEach(function (c) { if (!conqDone(s, c.id) && !conqReady(s, c.id) && (!best || conqProgress(s, c) > conqProgress(s, best))) best = c; });
    return best;
  }
  function claimConq(s, id) {
    if (!conqReady(s, id)) return 0;
    var g = conq(id).grana; if (!s.conq) s.conq = {}; s.conq[id] = 1; s.grana += g; s.totalGrana += g;
    s.daily.tasks.forEach(function (o) { if (o.id === 'grana' && !o.done) o.base += g; });
    return g;
  }

  /* Pedidos do Seu Tião: timed jobs (docs/SPEC.md). The countdown is in tick. */
  var PEDIDOS = [
    { id: 'gelo', name: 'Buscar gelo', txt: 'O gelo acabou. Um pulo no depósito e volta.', secs: 900, k: 0.1, m: 10, mates: 0 },
    { id: 'coco', name: 'Carga de coco', txt: 'O caminhão do coco parou na outra esquina.', secs: 3600, k: 0.5, m: 50, mates: 0 },
    { id: 'festa', name: 'Encomenda de festa', txt: 'Aniversário na cobertura: 200 pastéis para entregar.', secs: 14400, k: 2, m: 200, mates: 1 }
  ];
  function pedido(id) { for (var i = 0; i < PEDIDOS.length; i++) if (PEDIDOS[i].id === id) return PEDIDOS[i]; return null; }
  function pedidoPay(s, id) { var p = pedido(id); return p ? Math.round((kioskRate(s) * p.k + s.level * p.m) * (has(s, 'ajudante') ? GEAR.ajudante.pay : 1)) : 0; }
  function pedidoSecs(s, id) { var p = pedido(id); return p ? Math.round(p.secs * (has(s, 'ajudante') ? GEAR.ajudante.speed : 1)) : 0; }
  function startPedido(s, id) { var p = pedido(id); if (!p || s.pedido) return false; s.pedido = { id: id, left: pedidoSecs(s, id), grana: pedidoPay(s, id) }; return true; }
  // Sold Rio (route 'venda'): the kiosk is gone, so its open order is delivered and paid, always into the Rio wallet.
  function fechaPedido(s) {
    if (!s.pedido || !pedido(s.pedido.id)) return null;
    var fora = s.sp && s.sp.city === 'sp', g0 = s.grana; s.pedido.left = 0;
    var r = collectPedido(s); if (r && fora) { s.grana = g0; s.sp.other += r.grana; }
    return r;
  }
  function pedidoReady(s) { return !!s.pedido && s.pedido.left <= 0; }
  function collectPedido(s) {
    if (!pedidoReady(s)) return null;
    var p = pedido(s.pedido.id), g = s.pedido.grana; s.pedido = null;
    s.grana += g; s.totalGrana += g; s.mates += p.mates; s.pedidos = (s.pedidos || 0) + 1;
    return { grana: g, mates: p.mates, name: p.name };
  }

  /* Amigos e ranking (docs/SPEC.md): friend codes, no server. Pure functions; the page makes the random id and the clock. */
  var FRIENDS_MAX = 50;
  var CONVITE = { mates: 5, max: 10 }; // prize for each NEW friend in the ranking, both sides, each friend once
  var RANK_METRICS = [
    { id: 'level', name: 'Nível', get: function (e) { return e.level; } },
    { id: 'phase', name: 'Fase', get: function (e) { return e.phase; } },
    { id: 'grana', name: 'Grana total', get: function (e) { return e.grana; } },
    { id: 'conq', name: 'Conquistas', get: function (e) { return e.conq; } },
    { id: 'altinha', name: 'Altinha', get: function (e) { return e.altinha; } },
    { id: 'streak', name: 'Dias seguidos', get: function (e) { return e.streak; } }
  ];
  var BAD_NICK = /(porra|caralh|merd|puta|viad|buceta|fdp|cuz[aã]o|arrombad|nazi|hitler|estupr|pedofil|racis)/i;
  function cleanNick(n) {
    n = String(n == null ? '' : n);
    if (n.normalize) n = n.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return n.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
  }
  function nickOk(n) { return /^[A-Za-z0-9_-]{3,16}$/.test(n) && !BAD_NICK.test(n); }
  function setProfile(s, nick, pid) {
    var n = cleanNick(nick); if (!nickOk(n)) return false;
    if (!s.profile) s.profile = { nick: '', pid: '' };
    s.profile.nick = n; if (!s.profile.pid) s.profile.pid = String(pid || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
    return s.profile.pid.length >= 6;
  }
  function conqCount(s) { return CONQ.filter(function (c) { return conqDone(s, c.id); }).length; }
  function snapshot(s, now) {
    return { nick: s.profile.nick, pid: s.profile.pid, level: s.level, grana: Math.floor(s.totalGrana), kills: s.kills, phase: openPhases(s), conq: conqCount(s),
      altinha: (s.altinha && s.altinha.best) || 0, streak: (s.streak && s.streak.best) || 0, t: Math.floor(now / 60000) };
  }
  function hash3(str) { var h = 5381; for (var i = 0; i < str.length; i++) h = (Math.imul(h, 33) ^ str.charCodeAt(i)) >>> 0; return (h % 46656).toString(36); }
  function pad3(x) { while (x.length < 3) x = '0' + x; return x; }
  function profileCode(s, now) {
    if (!s.profile || !s.profile.nick || !s.profile.pid) return null;
    var e = snapshot(s, now), f = [e.nick, e.level, e.grana, e.kills, e.phase, e.conq, e.altinha, e.streak].map(function (x, i) { return i === 0 ? x : x.toString(36); });
    f.push(e.pid, e.t.toString(36));
    var body = 'ROLE1.' + f.join('.');
    return body + '.' + pad3(hash3('role-v1' + body));
  }
  function parseCode(str) {
    var c = String(str == null ? '' : str).trim().replace(/^.*[?&]amigo=/, '').replace(/[\s"'<>]/g, '');
    var p = c.split('.'); if (p.length !== 12 || p[0] !== 'ROLE1') return null;
    var body = p.slice(0, 11).join('.'); if (pad3(hash3('role-v1' + body)) !== p[11]) return null;
    if (!nickOk(p[1]) || !/^[a-z0-9]{6,8}$/.test(p[9])) return null;
    var n = [2, 3, 4, 5, 6, 7, 8, 10].map(function (i) { return /^[0-9a-z]{1,12}$/.test(p[i]) ? parseInt(p[i], 36) : NaN; });
    if (n.some(function (x) { return !isFinite(x) || x < 0; })) return null;
    var e = { nick: p[1], pid: p[9], level: n[0], grana: n[1], kills: n[2], phase: n[3], conq: n[4], altinha: n[5], streak: n[6], t: n[7] };
    if (e.level < 1 || e.level > 500 || e.phase < 1 || e.phase > PHASES.length || e.conq > CONQ.length || e.streak > 100000 || e.altinha > 100000 || e.grana > 1e15) return null;
    return e;
  }
  function addFriend(s, str) {
    var e = parseCode(str); if (!e) return { ok: false, why: 'code' };
    if (s.profile && e.pid === s.profile.pid) return { ok: false, why: 'self' };
    if (!s.friends) s.friends = {};
    var old = s.friends[e.pid];
    if (!old && Object.keys(s.friends).length >= FRIENDS_MAX) return { ok: false, why: 'full' };
    if (old && old.t >= e.t) return { ok: true, entry: old, updated: false, old: true };
    s.friends[e.pid] = e;
    var prize = 0;
    if (!s.conv) s.conv = {};
    if (!old && !s.conv[e.pid] && Object.keys(s.conv).length < CONVITE.max) { s.conv[e.pid] = 1; s.mates += CONVITE.mates; prize = CONVITE.mates; }
    return { ok: true, entry: e, updated: !!old, prize: prize };
  }
  function removeFriend(s, pid) { if (s.friends && s.friends[pid]) { delete s.friends[pid]; return true; } return false; }
  // Me and the friends, best first (ties by level, then nick); rank is shared by equal values.
  function ranking(s, metricId, now) {
    var m = RANK_METRICS.filter(function (x) { return x.id === metricId; })[0] || RANK_METRICS[0], rows = [];
    Object.keys(s.friends || {}).forEach(function (k) { var e = s.friends[k]; rows.push({ pid: k, nick: e.nick, me: false, value: m.get(e), level: e.level, t: e.t }); });
    if (s.profile && s.profile.nick) { var me = snapshot(s, now); rows.push({ pid: me.pid, nick: me.nick, me: true, value: m.get(me), level: me.level, t: me.t }); }
    rows.sort(function (a, b) { return (b.value - a.value) || (b.level - a.level) || (a.nick < b.nick ? -1 : a.nick > b.nick ? 1 : 0); });
    rows.forEach(function (r, i) { r.rank = i && rows[i - 1].value === r.value ? rows[i - 1].rank : i + 1; });
    return rows;
  }


  /* ---------- Eventos de data: Réveillon e Carnaval (docs/SPEC.md "Eventos de data") ----------
     A window of days with its own goals. Goals count from the first time the player opens the game inside the window
     (a snapshot of the counters), pay a fixed grana scaled by level, and finishing all of them leaves a trophy for good.
     Nothing here runs inside tick: the date comes from outside, so offline play stays equal to live play. */
  var CARNAVAL_TUE = { 2026: '2026-02-17', 2027: '2027-02-09', 2028: '2028-02-29', 2029: '2029-02-13', 2030: '2030-03-05', 2031: '2031-02-25', 2032: '2032-02-10' };
  function addDays(d, n) { return new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10); }
  function daysTo(a, b) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000); }
  var EVENTS = {
    reveillon: { name: 'Réveillon na Areia', trofeu: 'Troféu da Virada', emoji: '🎆', head: 'FOGO NO CÉU: ARRASTÃO LEVA BRONCA ATÉ DE IEMANJÁ', intro: 'A virada chegou na orla! Cumpra as metas do Réveillon até 2 de janeiro e ganhe o Troféu da Virada.',
      cidade: { sp: { name: 'Réveillon na Paulista', head: 'VIRADA NA PAULISTA: LADRÃO PEDE TRÉGUA ATÉ O ANO QUE VEM', intro: 'A virada chegou na Paulista! Cumpra as metas de São Paulo até 2 de janeiro e ganhe o Troféu da Virada.' },
        lx: { name: 'Réveillon no Tejo', head: 'FOGO SOBRE O TEJO: LADRÃO COME AS DOZE PASSAS E ENTREGA A BOLSA', intro: 'A virada chegou ao Tejo! Cumpra as metas de Portugal até 2 de janeiro e ganhe o Troféu da Virada.' } },
      windows: function (y) { return [{ key: 'reveillon-' + y, year: y, from: y + '-12-26', to: (y + 1) + '-01-02' }]; } },
    carnaval: { name: 'Carnaval', emoji: '🎭', head: 'CARNAVAL TOMA O RIO E O LADRÃO VIRA FOLIÃO SEM QUERER', intro: 'O bloco está na rua! Cumpra as metas do Carnaval até a Quarta de Cinzas e ganhe o Troféu do Bloco.',
      windows: function (y) { var t = CARNAVAL_TUE[y]; return t ? [{ key: 'carnaval-' + y, year: y, from: addDays(t, -4), to: addDays(t, 1) }] : []; } }
  };
  function evWindows(y) { var out = []; Object.keys(EVENTS).forEach(function (id) { EVENTS[id].windows(y).forEach(function (w) { w.id = id; out.push(w); }); }); return out; }
  // The event running on a Brasília date string (or null), and the next one that has not started.
  function eventActive(date) {
    var y = +date.slice(0, 4), all = evWindows(y - 1).concat(evWindows(y));
    for (var i = 0; i < all.length; i++) if (date >= all[i].from && date <= all[i].to) { var w = all[i]; return { id: w.id, key: w.key, year: w.year, from: w.from, to: w.to, name: EVENTS[w.id].name, left: daysTo(date, w.to) + 1 }; }
    return null;
  }
  function eventNext(date) {
    var y = +date.slice(0, 4), all = evWindows(y).concat(evWindows(y + 1)).filter(function (w) { return w.from > date; });
    all.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    return all.length ? { id: all[0].id, name: EVENTS[all[0].id].name, from: all[0].from, in: daysTo(date, all[0].from) } : null;
  }
  // The city of the goals (owner, 27 Dec: "de acordo com a cidade em q o jogador esta"): where she is now, not which businesses she runs.
  function evCity(s) { return s.area !== 1 ? 'rio' : stageCity(stage(s)); }
  function evText(s, id) { var E = EVENTS[id], c = (E.cidade || {})[evCity(s)] || E; return { emoji: E.emoji, name: c.name, head: c.head, intro: c.intro }; }
  function stageCity(g) { return !g.sp ? 'rio' : g.mundo ? 'lx' : 'sp'; }
  function bagsIn(s, city) { return STAGES.reduce(function (t, g) { return t + (stageCity(g) === city ? s.run.byStage[g.id] || 0 : 0); }, 0); }
  var EV_COUNT = {
    bagsRio: function (s) { return bagsIn(s, 'rio'); }, bagsSp: function (s) { return bagsIn(s, 'sp'); }, bagsLx: function (s) { return bagsIn(s, 'lx'); }, lanches: function (s) { return s.lanches || 0; },
    kills: function (s) { return s.kills; }, bags: function (s) { return s.run.escapes; }, pratos: function (s) { return s.dishCount || 0; },
    pedidos: function (s) { return s.pedidos || 0; }, boss: function (s) { return s.bossWins; }, rei: function (s) { return s.run.bossWins; }
  };
  var EV_GOALS = {
    reveillon: [
      { id: 'kills', txt: 'Derrotar {n} inimigos na orla', count: 'kills', need: 200, mult: 1,
        cidade: { sp: { txt: 'Recuperar {n} bolsas em São Paulo', count: 'bagsSp', need: 10 }, lx: { txt: 'Recuperar {n} bolsas em Portugal', count: 'bagsLx', need: 10 } } },
      { id: 'pratos', txt: 'Pedir {n} pratos no quiosque do Seu Tião', count: 'pratos', need: 3, mult: 1, semQuiosque: { txt: 'Recuperar {n} bolsas no Centro', count: 'bagsRio', need: 10 },
        cidade: { sp: { txt: 'Fazer {n} pedidos no Camelô do Terminal', count: 'lanches', need: 3 }, lx: { txt: 'Fazer {n} pedidos no Camelô do Terminal', count: 'lanches', need: 3 } } },
      { id: 'boss', txt: 'Desmontar {n} Arrastão', count: 'boss', need: 1, mult: 2,
        cidade: { sp: { txt: 'Virar o ano com {n} bolsas em São Paulo', count: 'bagsSp', need: 50 }, lx: { txt: 'Virar o ano com {n} bolsas em Portugal', count: 'bagsLx', need: 50 } } }
    ],
    carnaval: [
      { id: 'kills', txt: 'Derrotar {n} inimigos na orla', count: 'kills', need: 200, mult: 1 },
      { id: 'bags', txt: 'Recuperar {n} bolsas no Centro', count: 'bags', need: 10, mult: 1, needsCentro: true },
      { id: 'pedidos', txt: 'Fazer {n} Pedidos no quiosque', count: 'pedidos', need: 2, mult: 1, semQuiosque: { txt: 'Desmontar {n} Arrastão', count: 'boss', need: 1 } }
    ]
  };
  function evPrize(s, mult) { return Math.round(mult * (1500 + s.level * 400)); }
  function evTrophyPrize(s) { return evPrize(s, 3); }
  // Start counting the first time the player is in the window.
  function evEnter(s, date) {
    var a = eventActive(date); if (!a) return null;
    if (!s.ev) s.ev = {};
    if (!s.ev[a.key]) { var st = {}; Object.keys(EV_COUNT).forEach(function (k) { st[k] = EV_COUNT[k](s); }); s.ev[a.key] = { start: st, claimed: {}, trophy: false }; }
    var e = s.ev[a.key];
    // before 28 Dec 2026 the bags of any city met this goal for who sold the Rio businesses: one already met then stays met
    if (a.id === 'reveillon' && e.start.bagsRio == null && spSold(s) && !e.claimed.pratos && s.run.escapes - (e.start.bags || 0) >= 10) e.pronta = { pratos: 1 };
    Object.keys(EV_COUNT).forEach(function (k) { if (e.start[k] == null) e.start[k] = EV_COUNT[k](s); }); // counters created after she entered start from now
    return a;
  }
  // Without the kiosk (sold in São Paulo) its goal keeps the id and the prize but asks for something else, unless it was already met.
  // Each city has its own version of a goal, with the same id and prize. The one of the city she is in is shown; a version already met anywhere stays met.
  function evHave(s, e, count) { return e.start[count] == null ? 0 : EV_COUNT[count](s) - e.start[count]; }
  function evGoalFor(s, e, g) {
    var c = g.cidade || {}, rio = g.semQuiosque && spSold(s) ? g.semQuiosque : g, now = c[evCity(s)] || rio;
    var met = [c[evCity(s)], g, rio, c.sp, c.lx].filter(function (v) { return v && evHave(s, e, v.count) >= v.need; })[0], v = met || now;
    var ja = !!(e.pronta && e.pronta[g.id]); if (ja) v = rio;
    return { id: g.id, txt: v.txt, count: v.count, need: v.need, mult: g.mult, ja: ja };
  }
  function evGoals(s, a) {
    var e = s.ev && s.ev[a.key]; if (!e) return [];
    return EV_GOALS[a.id].filter(function (g) { return !g.needsCentro || ouvidorOpen(s); }).map(function (g0) {
      var g = evGoalFor(s, e, g0), have = g.ja ? g.need : Math.min(g.need, evHave(s, e, g.count)), done = !!e.claimed[g.id];
      return { id: g.id, txt: g.txt.replace('{n}', g.need), have: Math.max(0, have), need: g.need, prize: evPrize(s, g.mult), claimed: done, ready: !done && have >= g.need };
    });
  }
  function evClaim(s, date, goalId) {
    var a = eventActive(date), e = a && s.ev && s.ev[a.key]; if (!e) return 0;
    var g = evGoals(s, a).filter(function (x) { return x.id === goalId; })[0];
    if (!g || !g.ready) return 0;
    e.claimed[goalId] = 1; var pay = g.prize;
    if (!e.trophy && evGoals(s, a).every(function (x) { return x.claimed; })) { e.trophy = true; pay += evTrophyPrize(s); }
    s.grana += pay; s.totalGrana += pay; return pay;
  }
  function evTrophies(s) {
    return Object.keys(s.ev || {}).filter(function (k) { return s.ev[k].trophy; }).sort().map(function (k) { var id = k.slice(0, k.lastIndexOf('-')); return { key: k, id: id, year: +k.slice(k.lastIndexOf('-') + 1), name: EVENTS[id] ? EVENTS[id].trofeu || EVENTS[id].name : id, emoji: EVENTS[id] ? EVENTS[id].emoji : '🏆' }; });
  }
  function evReady(s, date) { var a = eventActive(date); return a && s.ev && s.ev[a.key] ? evGoals(s, a).filter(function (g) { return g.ready; }).length : 0; }

  function claimAllConq(s) {
    var got = [], total = 0;
    CONQ.forEach(function (c) { if (conqReady(s, c.id)) { var g = claimConq(s, c.id); if (g > 0) { got.push(c); total += g; } } });
    return { items: got, grana: total };
  }

  function tip(id, r) { var l = TIPS[id]; return l ? l[Math.floor(r * l.length) % l.length] : ''; }
  function hasLine(k) { return !!LINES[k]; }
  // Texts of each place (owner, 5 Dec: "adapte ao ambiente"). The restaurant and its doormen belong only to
  // Hora do Almoço (stage 0, the true story), which keeps the original lines. {c} = who she is chasing.
  var SCENE = {
    0: { fim: 'Fim do Ouvidor', de: 'Restaurante', volta: 'Voltando ao restaurante · porteiros atrás dela!', solto: 'Os porteiros seguraram o {c} e chamaram a polícia', pegou: 'Agora os porteiros acham que ela saiu sem pagar...', retry: 'volta ao restaurante' },
    1: { de: 'Loja', fim: 'Fim do Ouvidor', volta: 'Voltando à loja com a bolsa!', solto: 'O Papai Noel da loja segurou o {c} e chamou a polícia', pegou: 'Agora é furar a fila do embrulho na volta...', retry: 'volta pra porta da loja',
      alert: ['"Moça, a sua bolsa!" No meio da liquidação o Trombadão passou a mão e sumiu entre as sacolas!', 'Plantão na liquidação: levaram a bolsa na fila do embrulho!'],
      escape: ['O Papai Noel da loja segurou o pilantra! Esse vai ficar sem presente!', 'Bolsa recuperada em plena liquidação! O 13º está salvo!'],
      porteiros: 'A fila inteira da liquidação está aplaudindo a bancária!', caught: 'Sumiu no mar de sacolas! Mas a Rosângela não desiste!', forkLeft: 'Esquerda? Só tem fila do embrulho aqui! Perdeu uns metros!',
      boss: 'URGENTE! O Rei do Ouvidor em pessoa levou a bolsa no meio da liquidação!', bossWin: 'O Rei do Ouvidor foi embrulhado pra viagem! Bolsa de volta!' },
    2: { de: 'Marquise', fim: 'Fim do Ouvidor', volta: 'Voltando pra marquise com a bolsa!', solto: 'O vendedor de guarda-chuva travou o {c} e chamou a polícia', pegou: 'Agora é voltar pra marquise sem escorregar...', retry: 'volta pra marquise',
      alert: ['"Moça, a bolsa!" Levaram a bolsa dela debaixo da marquise, no meio do toró!', 'Chuva caindo e o Trombadão fugindo com a bolsa! Lá vai a Rosângela, de guarda-chuva e tudo!'],
      escape: ['O vendedor de guarda-chuva enganchou o espertinho pelo pé! Polícia a caminho!', 'Bolsa recuperada, molhada mas inteira!'],
      porteiros: 'Quem estava na marquise saiu na chuva só pra comemorar!', caught: 'Sumiu atrás de um monte de guarda-chuva! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem poça! Perdeu uns metros!',
      boss: 'URGENTE! O Rei do Ouvidor levou a bolsa no meio do temporal!', bossWin: 'O Rei do Ouvidor escorregou na própria pose! Bolsa de volta!' },
    3: { de: 'Mesa do bar', fim: 'Fim do Ouvidor', volta: 'Voltando pra mesa com a bolsa!', solto: 'A roda de samba cercou o {c} e chamou a polícia', pegou: 'Agora é voltar pra mesa antes que o chopp esquente...', retry: 'volta pra mesa',
      alert: ['"Sua bolsa!" Levaram a bolsa da cadeira bem na hora do brinde!', 'Sexta à noite e o Trombadão passou entre as mesas com a bolsa dela!'],
      escape: ['A roda de samba parou o mão-leve no refrão! Polícia a caminho!', 'Bolsa recuperada! A calçada inteira pediu bis!'],
      porteiros: 'A turma da mesa levantou o copo pra comemorar!', caught: 'Sumiu na multidão do happy hour! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem mesa na calçada! Perdeu uns metros!',
      boss: 'URGENTE! O Rei do Ouvidor levou a bolsa no meio do samba!', bossWin: 'O Rei do Ouvidor desafinou na fuga! Bolsa de volta!' },
    4: { de: 'TV do bar', fim: 'Fim do Ouvidor', volta: 'Voltando pra frente da TV com a bolsa!', solto: 'A turma da novela segurou o {c} e chamou a polícia', pegou: 'Agora é voltar correndo antes do fim da novela...', retry: 'volta pra frente da TV',
      alert: ['"A bolsa!" Aproveitaram a cena final da novela pra levar a bolsa dela!', 'Todo mundo de olho na TV e o Trombadão saiu de fininho com a bolsa!'],
      escape: ['A turma da novela segurou o gatuno: ninguém atrapalha o último capítulo!', 'Bolsa recuperada! E ainda deu tempo de ver o casamento!'],
      porteiros: 'O bar inteiro tirou o olho da TV pra aplaudir!', caught: 'Sumiu na multidão do intervalo! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem fila do banheiro do intervalo! Perdeu uns metros!',
      boss: 'URGENTE! O Rei do Ouvidor levou a bolsa bem na revelação do vilão!', bossWin: 'O vilão da vida real se deu mal: Rei do Ouvidor devolve a bolsa!' },
    5: { de: 'Concentração', fim: 'Dispersão', volta: 'Voltando pro bloco com a bolsa!', solto: 'Os foliões cercaram o {c} e chamaram a polícia', pegou: 'Agora é voltar pro bloco cheia de confete...', retry: 'volta pro bloco',
      alert: ['"Moça, a bolsa!" Levaram a bolsa dela no meio do bloco!', 'O bloco passando e o Trombadão fantasiado sumindo com a bolsa!'],
      escape: ['Os foliões fecharam a roda no meliante! Polícia a caminho!', 'Bolsa recuperada! O bloco toca em homenagem!'],
      porteiros: 'O bloco inteiro está atrás dela cantando marchinha!', caught: 'Sumiu no meio dos foliões! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem serpentina! Perdeu uns metros!',
      boss: 'URGENTE! O Rei do Ouvidor levou a bolsa no meio da folia!', bossWin: 'Tiraram a coroa do Rei do Ouvidor no meio do bloco! Bolsa de volta!' },
    6: { de: 'Ponto de ônibus', fim: 'Fim do Ouvidor', volta: 'Voltando pro ponto com a bolsa!', solto: 'A fila do ponto segurou o {c} e chamou a polícia', pegou: 'Agora é voltar pro ponto, e a pé...', retry: 'volta pro ponto',
      alert: ['"Sua bolsa!" Levaram a bolsa dela no ponto, esperando o ônibus que não vem!', 'Dia de greve e o Trombadão fugindo a pé com a bolsa!'],
      escape: ['A fila do ponto segurou o larápio: pelo menos alguma coisa chegou!', 'Bolsa recuperada! Falta só o ônibus!'],
      porteiros: 'O povo do ponto saiu atrás pra comemorar!', caught: 'Sumiu na multidão a pé! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem fila da van! Perdeu uns metros!',
      boss: 'URGENTE! O Rei do Ouvidor levou a bolsa em pleno dia de greve!', bossWin: 'O Rei do Ouvidor cansou de andar a pé e se rendeu! Bolsa de volta!' },
    7: { de: 'Pé da escada', fim: 'Alto da escadaria', volta: 'Descendo a escadaria com a bolsa!', solto: 'Os artistas de rua seguraram o {c} e chamaram a polícia', pegou: 'Agora é descer tudo sem tropeçar...', retry: 'volta pro pé da escada',
      alert: ['"Moça, a bolsa!" Levaram a bolsa dela no primeiro degrau!', 'O Trombadão subiu a escadaria com a bolsa e a Rosângela foi atrás!'],
      escape: ['Os artistas de rua seguraram o pilantra no meio do show!', 'Bolsa recuperada! A Lapa aplaude dos degraus!'],
      porteiros: 'Quem estava sentado na escada levantou pra aplaudir!', caught: 'Sumiu escada acima! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem azulejo e turista! Perdeu uns metros!' },
    9: { de: 'Bancada', fim: 'Saída do estúdio', volta: 'Voltando pra bancada com a bolsa!', solto: 'A equipe do estúdio segurou o {c} e chamou a polícia', pegou: 'Agora é voltar pro ar com a bolsa na mão...', retry: 'volta pra bancada',
      alert: ['"A bolsa!" Levaram a bolsa dela AO VIVO, na frente das câmeras!', 'O Trombadão cruzou o cenário com a bolsa e a audiência subiu!'],
      escape: ['O cinegrafista deu uma rasteira com o cabo! Espertinho no chão, ao vivo!', 'Bolsa recuperada em rede nacional!'],
      porteiros: 'A plateia do estúdio levantou: que final!', caught: 'Sumiu atrás do cenário! Ela tenta de novo!', forkLeft: 'Esquerda? Era o camarim! Perdeu uns metros!' },
    12: { de: 'Marquise', fim: 'Fim da praça', volta: 'Voltando pra marquise com a bolsa!', solto: 'O pipoqueiro segurou o {c} e chamou a polícia', pegou: 'Agora é voltar desviando das pedras de gelo...', retry: 'volta pra marquise',
      alert: ['"Sua bolsa!" Levaram a bolsa dela na Cinelândia e o céu começou a jogar gelo!', 'O Trombadão disparou pela praça com a bolsa, debaixo de granizo!'],
      escape: ['O pipoqueiro segurou o mão-leve debaixo do toldo!', 'Bolsa recuperada! Um galo na testa, mas recuperada!'],
      porteiros: 'Quem estava abrigado na escadaria do teatro está aplaudindo!', caught: 'Sumiu na correria da praça! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem pombo se escondendo! Perdeu uns metros!',
      boss: 'URGENTE! O Rei do Ouvidor levou a bolsa no meio do granizo!', bossWin: 'Uma pedra de gelo na coroa e o Rei do Ouvidor se rendeu! Bolsa de volta!' },
    21: { de: 'Escadaria', fim: 'Porta dos fundos', volta: 'Voltando ao palco com a bolsa!', solto: 'O {c} foi entregue à segurança do teatro', pegou: 'Agora é voltar pro palco sem fazer barulho...', retry: 'volta pra escadaria do teatro', pop: 'A BOLSA DA SOPRANO!',
      alert: ['"A minha bolsa!", cantou a soprano. A Rosângela já saiu na ponta do pé atrás!', 'Levaram a bolsa da soprano no meio da ária!'],
      escape: ['A lanterninha iluminou o gatuno e a segurança chegou! Bravo!', 'Bolsa de volta ao camarim! A plateia aplaude de pé!'],
      porteiros: 'O teatro inteiro pede bis!', caught: 'Sumiu atrás da cortina! Ela tenta de novo!', forkLeft: 'Esquerda? Era o fosso da orquestra! Perdeu uns metros!' },
    22: { de: 'Concentração', fim: 'Apoteose', volta: 'Voltando pra concentração com a bolsa!', solto: 'O {c} foi entregue à segurança do desfile', pegou: 'Agora é voltar pra ala no ritmo...', retry: 'volta pra concentração',
      alert: ['"Pega a bolsa!" Levaram a bolsa na concentração, com a peça da fantasia dentro!', 'O Trombadão entrou na avenida com a bolsa e a Rosângela foi no ritmo atrás!'],
      escape: ['A ala das baianas girou e o meliante não passou!', 'Bolsa recuperada! Nota dez em perseguição!'],
      porteiros: 'A arquibancada inteira está cantando o nome dela!', caught: 'Sumiu no meio das alas! Ela tenta de novo!', forkLeft: 'Esquerda? Era a ala dos pernas de pau! Perdeu uns metros!' },
    23: { de: 'Popa', fim: 'Proa', volta: 'Voltando pro banco com a bolsa!', solto: 'O {c} foi entregue à tripulação da barca', pegou: 'Agora é voltar pro banco sem enjoar...', retry: 'volta pra popa',
      alert: ['"Minha bolsa!" O ladrão correu pro convés com a barca já em movimento!', 'Levaram a bolsa na fila do café da barca!'],
      escape: ['O marinheiro laçou o larápio com a corda! Esse desce algemado em Niterói!', 'Bolsa recuperada antes de atracar!'],
      porteiros: 'Até quem estava cochilando acordou pra aplaudir!', caught: 'Sumiu no meio dos passageiros! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem colete salva-vidas! Perdeu uns metros!' },
    24: { de: 'Portaria', fim: 'Salão de Obras Raras', volta: 'Voltando à portaria com a bolsa!', solto: 'O {c} foi entregue à segurança da biblioteca', pegou: 'Agora é descer sem derrubar nenhum livro...', retry: 'volta pra portaria',
      alert: ['"Minha bolsa!" Levaram a bolsa dela no meio do salão de leitura!', 'Silêncio quebrado na Biblioteca Nacional: o Trombadão passou com a bolsa e uma pilha de fichas!'],
      escape: ['A bibliotecária carimbou o pilantra e chamou a segurança! Silêncio, por favor!', 'Bolsa recuperada entre as estantes! A leitura continua!'],
      porteiros: 'Os leitores levantaram os olhos do livro pra aplaudir bem baixinho!', caught: 'Sumiu entre as estantes! Ela tenta de novo!', forkLeft: 'Esquerda? Só tem a seção de dicionários! Perdeu uns metros!',
      ev: { granizo: ['Cuidado com a estante! Chove livro no salão de leitura!', 'A estante cedeu e começou a chover enciclopédia!'], pedradaHer: ['Ai! Uma enciclopédia bem na cabeça da bancária!', 'Livro de capa dura acertou a Rosângela e o ladrão ganhou terreno!'], pedradaHim: ['TOC! Um dicionário na cabeça do Trombadão! A cultura vence!', 'O ladrão levou um livro de direito na testa e perdeu o passo!'] } },
    25: { de: 'Estação da Urca', fim: 'Morro do Pão de Açúcar', volta: 'Voltando à estação com a bolsa!', solto: 'O {c} foi entregue ao guarda do bondinho', pegou: 'Agora é descer a trilha com o vento no rosto...', retry: 'volta pra estação da Urca',
      alert: ['"A minha bolsa!" Um sagui avisou e a Rosângela já saiu trilha acima!', 'Levaram a bolsa dela perto do bondinho, com Guanabara de fundo!'],
      escape: ['O guarda do bondinho agarrou o espertinho! Vista de cartão-postal!', 'Bolsa recuperada lá no alto! O Rio inteiro aplaude!'],
      porteiros: 'A fila do bondinho inteira bateu palma!', caught: 'Sumiu atrás de uma pedra! Ela tenta de novo!', forkLeft: 'Esquerda? Era o caminho dos micos! Perdeu uns metros!',
      ev: { onda: ['Segura o chapéu! Lá vem uma ventania na trilha!', 'Rajada de vento no Morro da Urca! Todo mundo se agarra!'] , balHer: ['O vento balançou a Rosângela e ela perdeu terreno!'], balHim: ['A ventania pegou o ladrão! Ele rodou no corrimão!'] } },
    26: { de: 'Portão da Feira', fim: 'Palco do Forró', volta: 'Voltando pro portão com a bolsa!', solto: 'O {c} foi entregue à segurança da feira', pegou: 'Agora é voltar dançando pro portão...', retry: 'volta pro portão da feira',
      alert: ['"Cadê minha bolsa?" Levaram na hora do forró na Feira de São Cristóvão!', 'O Trombadão aproveitou o baile e sumiu com a bolsa entre as barracas!'],
      escape: ['A roda de forró fechou em volta do mão-leve! Polícia a caminho!', 'Bolsa recuperada! A sanfona tocou o hino da vitória!'],
      porteiros: 'O forró parou pra aplaudir a bancária!', caught: 'Sumiu na roda de dança! Ela tenta de novo!', forkLeft: 'Esquerda? Era a barraca de tapioca! Perdeu uns metros!',
      ev: { compasso: ['Que gingado! A Rosângela está no ritmo do forró!'], atravessou: ['Atravessou o baião! Pega o compasso, mulher!'], fork3Ok: ['Barraca certa! Lá está ele, escondido na roda de forró!'], fork3Bad: ['Barraca errada! Só tem fila do baião de dois!'] } },
    27: { de: 'Estação do Trem', fim: 'Aos pés do Cristo', volta: 'Voltando à estação com a bolsa!', solto: 'O {c} foi entregue à guarda do Corcovado', pegou: 'Agora é descer o morro na neblina...', retry: 'volta pra estação do trem',
      alert: ['"Minha bolsa!" Levaram a bolsa dela no Corcovado, com o Rio inteiro lá embaixo!', 'O último rolê começou: o Trombadão subiu o morro com a bolsa na neblina!'],
      escape: ['A guarda do Corcovado segurou o gatuno na neblina! Fim do rolê dele!', 'Bolsa recuperada lá no alto! O Rio inteiro bate palma!'],
      porteiros: 'Os turistas de lanterna aplaudiram no meio da neblina!', caught: 'Sumiu na neblina! Ela tenta de novo!', forkLeft: 'Esquerda? Era um precipício! Quer dizer, uma mureta. Perdeu uns metros!',
      ev: { shhHer: ['Tropeçou numa raiz no escuro! A neblina não perdoa!'], shhHim: ['O ladrão tropeçou numa pedra na neblina e perdeu o passo!'] } },
    28: { de: 'Porto Geral', fim: 'Armarinho', volta: 'Voltando à ladeira com a bolsa!', solto: 'O {c} foi entregue ao fiscal da rua', pegou: 'Agora é subir a ladeira sem comprar nada...', retry: 'volta pra Ladeira Porto Geral',
      alert: ['"Minha bolsa!" Levaram no meio da liquidação da 25 de Março!', 'O meliante sumiu entre as sacolas com a bolsa dela!'],
      escape: ['Um exército de sacoleiras cercou o meliante! Ninguém fura a promoção!', 'Bolsa recuperada! E ainda saiu com três capinhas de brinde!'],
      porteiros: 'Os lojistas anunciaram a vitória no megafone, com desconto!', caught: 'Sumiu numa galeria! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do pastel! Perdeu uns metros!',
      ev: { granizo: ['PROMOÇÃO RELÂMPAGO! Todo mundo corre pro mesmo balcão!', 'Três por dez reais! Segura que lá vem a multidão!'], pedradaHer: ['Sacolada na bancária! Aqui ninguém pede desculpa!'], pedradaHim: ['O ladrão levou um rolo de tecido na testa!'], fork3Ok: ['Galeria certa! Lá está ele, entre as capinhas!'], fork3Bad: ['Galeria errada! Só tem gente pechinchando aqui!'] } },
    29: { de: 'Catraca', fim: 'Plataforma', volta: 'Voltando à catraca com a bolsa!', solto: 'O {c} foi entregue à segurança do metrô', pegou: 'Agora é voltar na contramão da multidão...', retry: 'volta pra catraca',
      alert: ['"A minha bolsa!" Levaram na catraca da Sé em pleno horário de pico!', 'O pilantra entrou na multidão com a bolsa dela!'],
      escape: ['A segurança do metrô segurou o pilantra na porta do trem!', 'Bolsa recuperada antes da porta fechar!'],
      porteiros: 'A plataforma inteira aplaudiu, sem tirar o fone!', caught: 'Entrou no trem e a porta fechou! Ela tenta de novo!', forkLeft: 'Esquerda? Era o sentido contrário! Perdeu uns metros!',
      ev: { onda: ['Abriu a porta do trem! Lá vem a multidão!', 'Segura, que desembarcou um vagão inteiro!'], balHer: ['Empurraram a Rosângela e o ladrão ganhou terreno!'], balHim: ['O ladrão foi arrastado pela multidão pro lado errado!'] } },
    30: { de: 'Portal vermelho', fim: 'Praça', volta: 'Voltando ao portal com a bolsa!', solto: 'O {c} foi entregue aos organizadores do festival', pegou: 'Agora é voltar desviando das lanternas...', retry: 'volta pro portal vermelho',
      alert: ['"Minha bolsa!" Levaram no meio do festival das lanternas!', 'O mão-leve sumiu entre as barracas de lámen com a bolsa dela!'],
      escape: ['A fila do guioza inteira cercou o mão-leve!', 'Bolsa recuperada! A praça pediu bis!'],
      porteiros: 'A praça soltou lanterna em homenagem a ela!', caught: 'Sumiu entre as lanternas! Ela tenta de novo!', forkLeft: 'Esquerda? Era o palco do karaokê! Perdeu uns metros!',
      ev: { compasso: ['No refrão! A Rosângela corre no ritmo da música!'], atravessou: ['Desafinou feio e perdeu o passo!'], fork3Ok: ['Lado certo! Lá está ele, escondido atrás das lanternas!'], fork3Bad: ['Lado errado! Era só mais uma fila de guioza!'] } },
    31: { de: 'Banca de frutas', fim: 'Vitral', volta: 'Voltando à banca com a bolsa!', solto: 'O {c} foi entregue ao fiscal do mercado', pegou: 'Agora é voltar sem aceitar amostra grátis...', retry: 'volta pra banca de frutas',
      alert: ['"A minha bolsa!" Levaram bem na hora da primeira mordida!', 'O meliante entrou nos corredores do mercado com a bolsa dela!'],
      escape: ['O pessoal da banca trancou o corredor com caixas de manga!', 'Bolsa recuperada! E o sanduíche ainda estava quente!'],
      porteiros: 'Os feirantes bateram palma com as facas guardadas!', caught: 'Sumiu atrás dos bacalhaus! Ela tenta de novo!', forkLeft: 'Esquerda? Era a degustação! Perdeu uns metros!' },
    32: { de: 'Vão do museu', fim: 'Consolação', volta: 'Voltando ao vão com a bolsa!', solto: 'O {c} foi entregue ao guarda da avenida', pegou: 'Agora é voltar sem virar atração...', retry: 'volta pro vão do museu',
      alert: ['"Minha bolsa!" Levaram em plena Paulista fechada pra carro!', 'O larápio entrou na multidão do domingo com a bolsa dela!'],
      escape: ['A roda de capoeira fechou em volta do larápio!', 'Bolsa recuperada! A Paulista inteira filmou!'],
      porteiros: 'Os artistas de rua tocaram o tema da vitória!', caught: 'Se pintou de prata e sumiu! Ela tenta de novo!', forkLeft: 'Esquerda? Era um show de banda cover! Perdeu uns metros!',
      ev: { shhHer: ['Se mexeu na hora errada! O público vaiou!'], shhHim: ['O ladrão espirrou no meio da estátua!'], fork3Ok: ['Lado certo! Lá vai ele, no meio dos artistas de rua!'], fork3Bad: ['Lado errado! Era só uma aula de dança na avenida!'] } },
    33: { de: 'Portão 3', fim: 'Lago', volta: 'Voltando ao portão com a bolsa!', solto: 'O {c} foi entregue à guarda do parque', pegou: 'Agora é voltar sem entrar no treino de ninguém...', retry: 'volta pro portão 3',
      alert: ['"A bolsa!" Levaram no escuro, antes do sol nascer!', 'O espertinho entrou na pista de corrida com a bolsa dela!'],
      escape: ['Os gansos do lago cercaram o espertinho!', 'Bolsa recuperada antes das seis da manhã!'],
      porteiros: 'O grupo de corrida deu volta olímpica!', caught: 'Sumiu no meio do pelotão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a aula de ioga! Perdeu uns metros!',
      ev: { escada: ['Subida da passarela! Agora é fôlego contra fôlego!'], bikeHer: ['A Rosângela pegou uma bike do parque! Pedala!'], bikeHim: ['O ladrão saiu pedalando pela ciclovia!'] } },
    34: { de: 'Ponte', fim: 'Próxima ponte', volta: 'Voltando pelo corredor com a bolsa!', solto: 'O {c} foi entregue à polícia de trânsito', pegou: 'Agora é voltar de carro em carro...', retry: 'volta pra ponte',
      alert: ['"Minha bolsa!" Levaram pela janela no trânsito parado!', 'O gatuno saiu correndo entre os carros com a bolsa dela!'],
      escape: ['Trezentos motoristas buzinaram até o gatuno se entregar!', 'Bolsa recuperada! O trânsito continua igual!'],
      porteiros: 'Os caminhoneiros tocaram a buzina de comemoração!', caught: 'Sumiu atrás de uma carreta! Ela tenta de novo!', forkLeft: 'Esquerda? Era a faixa dos caminhões! Perdeu uns metros!',
      ev: { granizo: ['Corredor de moto aberto! Cuidado com o retrovisor!'], pedradaHer: ['Levou um retrovisor no ombro!'], pedradaHim: ['O motoboy buzinou no ouvido do ladrão!'] } },
    35: { de: 'Beco', fim: 'Porta do bar', volta: 'Voltando ao beco com a bolsa!', solto: 'O {c} foi entregue ao segurança do bar', pegou: 'Agora é voltar sem perder o lugar na fila...', retry: 'volta pro beco',
      alert: ['"Minha bolsa!" Levaram na fila do bar da moda!', 'O larápio furou o cordão com a bolsa dela!'],
      escape: ['A fila inteira se uniu: ninguém fura aqui!', 'Bolsa recuperada! E ela ainda entrou sem pagar!'],
      porteiros: 'O bar inteiro levantou o copo pra ela!', caught: 'Entrou na área VIP e sumiu! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do banheiro! Perdeu uns metros!',
      ev: { onda: ['A fila andou de uma vez! Segura o empurrão!'], balHer: ['Empurraram a Rosângela pra fora do cordão!'], balHim: ['O segurança barrou o ladrão!'], topo: ['HYPE NO MÁXIMO! A fila inteira só fala dela: prêmio gordo!'] } },
    36: { de: 'Rampa de acesso', fim: 'Fim do elevado', volta: 'Voltando pela rampa com a bolsa!', solto: 'O {c} foi entregue à guarda do parque', pegou: 'Agora é voltar desviando de patins e piquenique...', retry: 'volta pra rampa',
      alert: ['"Minha bolsa!" Levaram no meio do piquenique do Minhocão!', 'O pilantra desceu o elevado com a bolsa dela!'],
      escape: ['O elevado inteiro fez corrente humana: ninguém passa!', 'Bolsa recuperada! E ainda ganhou pipoca!'],
      porteiros: 'Os ciclistas tocaram a campainha pra ela!', caught: 'Sumiu no meio da aula de dança! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila da pipoca! Perdeu uns metros!',
      ev: { onda: ['Liberou o elevado! Todo mundo subiu de uma vez!'], balHer: ['Um patinador atropelou a Rosângela!'], balHim: ['O ladrão foi levado pela onda de gente!'], bikeHer: ['A Rosângela pegou uma bike no elevado! Pedala, bancária!'], bikeHim: ['O ladrão saiu pedalando pelo elevado! Ela vai ter que correr dobrado!'] } },
    37: { de: 'Esquina de cima', fim: 'Esquina de baixo', volta: 'Subindo a Augusta com a bolsa!', solto: 'O {c} foi entregue ao segurança da balada', pegou: 'Agora é subir a ladeira no ritmo...', retry: 'volta pra esquina de cima',
      alert: ['"Minha bolsa!" Levaram na porta da balada!', 'O espertinho desceu a Augusta dançando com a bolsa dela!'],
      escape: ['A fila da balada inteira fechou a calçada: ninguém passa!', 'Bolsa recuperada! A rua soltou o grave pra ela!'],
      porteiros: 'Os seguranças das baladas aplaudiram de braço cruzado!', caught: 'Sumiu numa roda de dança! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do banheiro do bar! Perdeu uns metros!',
      ev: { compasso: ['No grave! A Rosângela corre no ritmo da caixa de som!'], atravessou: ['Perdeu a batida e tropeçou no próprio passo!'], fork3Ok: ['Lado certo! Lá está ele, na porta da balada!'], fork3Bad: ['Lado errado! Era só mais um bar lotado!'] } },
    38: { de: 'Pilar da entrada', fim: 'Fim da marquise', volta: 'Voltando pela marquise com a bolsa!', solto: 'O {c} foi entregue à guarda do parque', pegou: 'Agora é voltar sem cair na frente do Caio...', retry: 'volta pro pilar da entrada',
      alert: ['"Minha bolsa!" Levaram no meio da aula de patins!', 'O mão-leve saiu deslizando pela marquise com a bolsa dela!'],
      escape: ['A turma da aula fez um trenzinho de patins e fechou a passagem!', 'Bolsa recuperada! O Caio jura que foi a melhor aluna do dia!'],
      porteiros: 'A turma de patins bateu palmas com as luvas!', caught: 'Sumiu no meio da roda de patinação! Ela tenta de novo!', forkLeft: 'Esquerda? Era a pista dos skatistas! Perdeu uns metros!',
      ev: { shhHer: ['Não parou no apito e caiu sentada! O Caio estendeu a mão!'], shhHim: ['O ladrão não ouviu o apito e caiu de patins!'], fork3Ok: ['Lado certo! Lá vai ele, entre os pilares!'], fork3Bad: ['Lado errado! Era só a fila da água de coco!'] } },
    39: { de: 'Entrada da ciclovia', fim: 'Ponte estaiada', volta: 'Voltando pela ciclovia com a bolsa!', solto: 'O {c} foi entregue ao guarda da ciclovia', pegou: 'Agora é pedalar de volta antes de escurecer...', retry: 'volta pra entrada da ciclovia',
      alert: ['"Minha bolsa!" Levaram da cestinha da bicicleta!', 'O gatuno disparou pela ciclovia com a bolsa dela!'],
      escape: ['Um pelotão inteiro de ciclistas fechou a ciclovia!', 'Bolsa recuperada! E o pôr do sol ainda estava lindo!'],
      porteiros: 'Os ciclistas tocaram a campainha em coro!', caught: 'Sumiu no meio do pelotão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a saída pra avenida! Perdeu uns metros!',
      ev: { escada: ['Subida da ponte! Marcha leve e perna forte!'], bikeHer: ['A Rosângela pegou o vácuo de um pelotão! Voa!'], bikeHim: ['O ladrão pegou o vácuo de um caminhão de entrega!'] } },
    40: { de: 'Entrada do beco', fim: 'Fim do muro', volta: 'Voltando pelo beco com a bolsa!', solto: 'O {c} foi entregue ao guarda da praça', pegou: 'Agora é voltar sem esbarrar em tinta fresca...', retry: 'volta pra entrada do beco',
      alert: ['"Minha bolsa!" Levaram enquanto ela fotografava um mural!', 'O meliante correu pelo beco com a bolsa, pulando lata de tinta!'],
      escape: ['Os grafiteiros fecharam o beco com uma escada!', 'Bolsa recuperada! O Caio já quer pintar a cena no muro!'],
      porteiros: 'Os artistas do beco aplaudiram com a lata na mão!', caught: 'Sumiu atrás de um mural novo! Ela tenta de novo!', forkLeft: 'Esquerda? Era um beco sem saída, só com mural! Perdeu uns metros!',
      ev: { granizo: ['Jato de spray no beco! Tinta pra todo lado!'], pedradaHer: ['Pegou tinta rosa na Rosângela! Virou arte!'], pedradaHim: ['O ladrão levou um jato de spray e ficou verde!'], caio: ['O Caio deu a volta no quarteirão e fechou o beco na frente do ladrão!', 'O Caio conhece todo grafiteiro do beco: fecharam a saída!'] } },
    41: { de: 'Portão da feirinha', fim: 'Ponto da van', volta: 'Voltando pra van com a bolsa e as sacolas!', solto: 'O {c} foi entregue à segurança da feira', pegou: 'Agora é voltar sem derrubar sacola...', retry: 'volta pro portão da feirinha',
      alert: ['"Minha bolsa!" Levaram no meio do empurra-empurra da feirinha!', 'O larápio sumiu entre as araras com a bolsa dela!'],
      escape: ['Os feirantes fecharam o corredor com um fardo de jeans!', 'Bolsa recuperada! E a mercadoria da loja veio junto!'],
      porteiros: 'Os feirantes gritaram: leva três, paga dois!', caught: 'Sumiu entre as araras! Ela tenta de novo!', forkLeft: 'Esquerda? Era o corredor das capinhas! Perdeu uns metros!',
      ev: { derruba: ['Caiu uma sacola de mercadoria no chão do Brás!'], caioSegura: ['O Caio pegou a sacola no ar! Que reflexo!', 'Sacola salva! O Caio já está com seis nos braços!'] } },
    42: { de: 'Largada', fim: 'Bandeirada', volta: 'Volta de honra! O Caio vem atrás, rindo!', solto: 'O {c} vai pagar o jantar', pegou: 'Agora é segurar a ponta até a bandeirada...', retry: 'volta pro box', pop: 'LARGADA!',
      alert: ['Bandeira verde! A Rosângela e o Caio largam lado a lado!', 'Mais uma volta nas 24 Horas: quem perder lava o kart!'],
      escape: ['Bandeirada! A Rosângela cruzou na frente do Caio!', 'Ganhou a volta! O Caio pediu revanche na hora!'],
      porteiros: 'A equipe do box bateu na placa de tempo!', caught: 'O Caio abriu vantagem e levou a volta! Ela tenta de novo!', forkLeft: 'Por fora? A curva era por dentro! Perdeu uns metros!',
      ev: { noite: ['Anoiteceu na Granja Viana! Farol aceso e olho na zebra!'], dia: ['Amanheceu! O sol nasce e a pista seca!'], rodouHer: ['A Rosângela rodou na curva do S! O Caio passou buzinando!'], rodouHim: ['O Caio rodou no escuro e ficou de ré na grama!'], boxHer: ['Pit stop perfeito! A Rosângela saiu do box na frente!'], boxHim: ['A equipe do Caio trocou o pneu em tempo recorde!'], vacuo: ['No vácuo do Caio! Ela cola na traseira dele!'], grab: ['ULTRAPASSOU! A Rosângela passou o Caio por dentro!', 'Passou! Agora é segurar até a bandeirada!'], forkRight: ['Por dentro! Fechou a curva e ganhou terreno!'] } },
    43: { de: 'Portão do galpão', fim: 'Caminhão da loja', volta: 'Voltando pro caminhão com a bolsa e os caixotes!', solto: 'O {c} foi entregue à segurança do CEASA', pegou: 'Agora é voltar sem derrubar caixote...', retry: 'volta pro portão do galpão',
      alert: ['"Minha bolsa!" Levaram enquanto ela escolhia manga!', 'O pilantra correu entre as pilhas de caixote com a bolsa dela!'],
      escape: ['Os carregadores fecharam o corredor com um palete!', 'Bolsa recuperada! E as frutas da loja vieram junto!'],
      porteiros: 'Os feirantes deram uma banana de presente!', caught: 'Sumiu atrás de um caminhão! Ela tenta de novo!', forkLeft: 'Esquerda? Era o corredor das cebolas! Perdeu uns metros!',
      ev: { derruba: ['Caiu um caixote de laranja no chão do CEASA!'], caioSegura: ['O Caio pegou o caixote no ar! Nem uma laranja caiu!', 'Caixote salvo! O Caio já está com seis nos braços!'] } },
    44: { de: 'Banca de frutas', fim: 'Mesa do júri', volta: 'Voltando pra chapa com a bolsa!', solto: 'O {c} foi entregue ao fiscal do concurso', pegou: 'Agora é voltar sem queimar o pastel...', retry: 'volta pra banca de frutas',
      alert: ['"Minha bolsa!" Levaram no meio do concurso!', 'O espertinho correu pelo Mercadão com a bolsa e um pastel na boca!'],
      escape: ['Os pasteleiros fecharam o corredor com a mesa de massa!', 'Bolsa recuperada! E o pastel saiu no ponto!'],
      porteiros: 'O júri deu nota dez!', caught: 'Sumiu atrás da banca de mortadela! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do bacalhau! Perdeu uns metros!',
      ev: { compasso: ['No ponto! A Rosângela vira pastel no ritmo da chapa!'], atravessou: ['Passou do ponto! O pastel grudou na chapa!'], fork3Ok: ['Corredor certo! Lá está ele, com farelo de pastel na gola!'], fork3Bad: ['Corredor errado! Era só a banca de azeitona!'] } },
    45: { de: 'Saída do metrô', fim: 'Portal vermelho', volta: 'Voltando pela feira com a bolsa!', solto: 'O {c} foi entregue ao guarda da praça', pegou: 'Agora é voltar sem esbarrar na barraca de guioza...', retry: 'volta pra saída do metrô',
      alert: ['"Minha bolsa!" Levaram enquanto ela provava um guioza!', 'O mão-leve sumiu entre as barracas com a bolsa dela!'],
      escape: ['Os feirantes fecharam a rua com as barracas!', 'Bolsa recuperada! O Caio comprou um leque pra ela!'],
      porteiros: 'A feira inteira aplaudiu!', caught: 'Sumiu no meio da multidão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do tempurá! Perdeu uns metros!',
      ev: { caio: ['O Caio conhece um atalho pela galeria e fechou o caminho do ladrão!', 'O Caio pediu ajuda à moça do leque: fecharam a passagem!'], onda: ['Lá vem a multidão de domingo! A feira inteira anda junto!'] } },
    46: { de: 'Ladeira Porto Geral', fim: 'Loja de enfeites', volta: 'Voltando pela ladeira com a bolsa e os enfeites!', solto: 'O {c} foi entregue ao fiscal da rua', pegou: 'Agora é voltar sem levar caixa de presente na cabeça...', retry: 'volta pra Ladeira Porto Geral',
      alert: ['"Minha bolsa!" Levaram enquanto ela escolhia pisca-pisca!', 'O gatuno sumiu entre as árvores de Natal com a bolsa dela!'],
      escape: ['As sacoleiras fizeram um cordão de Natal em volta dele!', 'Bolsa recuperada! E a loja vai ter enfeite até o teto!'],
      porteiros: 'Os lojistas tocaram sininho pra ela!', caught: 'Sumiu atrás de uma rena inflável! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do panetone! Perdeu uns metros!',
      ev: { granizo: ['PROMOÇÃO DE NATAL! Choveu caixa de presente na ladeira!'], pedradaHer: ['Caixa de presente na Rosângela! Ainda bem que era de pantufa!'], pedradaHim: ['O ladrão levou uma caixa de bola de Natal na cabeça!'], onda: ['Abriu a loja de enfeites! Todo mundo de uma vez!'], balHer: ['Empurraram a Rosângela pra dentro de uma árvore de Natal!'], balHim: ['O ladrão foi levado pela multidão de sacolas!'] } },
    47: { de: 'Oficina de costura', fim: 'Fim da passarela', volta: 'Voltando pela passarela com a bolsa!', solto: 'O {c} foi entregue ao segurança do desfile', pegou: 'Agora é desfilar de volta com estilo...', retry: 'volta pra oficina de costura',
      alert: ['"Minha bolsa!" Levaram da primeira fila do desfile!', 'O meliante atravessou a passarela com a bolsa dela!'],
      escape: ['As costureiras fecharam a rua com as araras!', 'Bolsa recuperada! E a plateia achou que era parte do desfile!'],
      porteiros: 'A plateia inteira levantou e aplaudiu!', caught: 'Sumiu atrás das araras! Ela tenta de novo!', forkLeft: 'Esquerda? Era o camarim das modelos! Perdeu uns metros!',
      ev: { topo: ['A PLATEIA FOI À LOUCURA! A Rosângela virou a estrela do desfile: prêmio gordo!'] } },
    48: { de: 'Largada', fim: 'Chegada', volta: 'Voltando pela Paulista com a bolsa!', solto: 'O {c} foi entregue à organização da prova', pegou: 'Agora é voltar até a largada sem parar...', retry: 'volta pra largada',
      alert: ['"Minha bolsa!" Levaram no meio da largada!', 'O larápio disparou pela avenida no meio dos corredores!'],
      escape: ['Os corredores fizeram uma barreira humana!', 'Bolsa recuperada! E ela ainda bateu o recorde pessoal!'],
      porteiros: 'A torcida da calçada gritou o nome dela!', caught: 'Sumiu no meio do pelotão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a saída pra rua de trás! Perdeu uns metros!',
      ev: { escada: ['Subida da avenida! Perna forte e respiração no ritmo!'], fork3Ok: ['Pista certa! Lá está ele, fantasiado de peru!'], fork3Bad: ['Pista errada! Era só um corredor de fantasia parecida!'] } },
    49: { de: 'Porta da livraria', fim: 'Mesa de autógrafos', volta: 'Voltando pela livraria com a bolsa!', solto: 'O {c} foi entregue ao gerente da livraria', pegou: 'Agora é voltar em silêncio entre as estantes...', retry: 'volta pra porta da livraria',
      alert: ['"Minha bolsa!" Levaram da fila do autógrafo!', 'O pilantra correu entre as estantes com a bolsa dela!'],
      escape: ['Os leitores fecharam o corredor com as pilhas de livro!', 'Bolsa recuperada! E o autor ainda autografou a sacola!'],
      porteiros: 'A fila inteira bateu palma sem fazer barulho!', caught: 'Sumiu atrás da estante de raridades! Ela tenta de novo!', forkLeft: 'Esquerda? Era a seção de autoajuda! Perdeu uns metros!',
      ev: { shhHer: ['Esbarrou numa pilha e levou um shhh da livraria inteira!'], shhHim: ['O ladrão derrubou uma pilha e levou um shhh do gerente!'], granizo: ['Caiu a estante de lançamentos! Choveu livro!'], pedradaHer: ['Um dicionário na cabeça da Rosângela! Ainda bem que era de bolso!'], pedradaHim: ['O ladrão levou uma enciclopédia na cabeça!'] } },
    50: { de: 'Entrada do museu', fim: 'Sala das estátuas', volta: 'Voltando pelas salas escuras com a bolsa!', solto: 'O {c} foi entregue ao vigia do museu', pegou: 'Agora é voltar sem acordar ninguém...', retry: 'volta pra entrada do museu',
      alert: ['"Minha bolsa!" Levaram no escuro da sala das moedas!', 'O espertinho sumiu entre as estátuas com a bolsa dela!'],
      escape: ['As estátuas ficaram na frente dele um segundo!', 'Bolsa recuperada! O vigia jura que nenhuma estátua se mexeu!'],
      porteiros: 'O vigia noturno piscou a lanterna pra ela!', caught: 'Sumiu atrás de uma estátua igualzinha a ele! Ela tenta de novo!', forkLeft: 'Esquerda? Era a sala do dinossauro! Perdeu uns metros!',
      ev: { shhHer: ['O piso rangeu e as estátuas olharam pra ela!'], shhHim: ['O ladrão fez o piso ranger e a estátua piscou!'] } },
    51: { de: 'Hall da estação', fim: 'Plataforma 3', volta: 'Voltando pela estação com a bolsa!', solto: 'O {c} foi entregue ao chefe da estação', pegou: 'Agora é voltar antes do trem sair...', retry: 'volta pro hall da estação',
      alert: ['"Minha bolsa!" Levaram da bilheteria!', 'O mão-leve pulou a catraca com a bolsa dela!'],
      escape: ['A excursão fechou a plataforma de mala e de bandeirinha!', 'Bolsa recuperada! E o trem de domingo ainda esperou ela!'],
      porteiros: 'O maquinista deu duas buzinadas pra ela!', caught: 'Sumiu no meio da excursão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a plataforma de carga! Perdeu uns metros!',
      ev: { shhHer: ['Tropeçou no trilho quando o apito soou! O Caio segurou o braço!'], shhHim: ['O ladrão não ouviu o apito e tropeçou no trilho!'], fork3Ok: ['Plataforma certa! Lá vai ele, com o bilhete na boca!'], fork3Bad: ['Plataforma errada! Era só um turista de excursão!'] } },
    52: { de: 'Largada na marquise', fim: 'Linha de chegada', volta: 'Volta de honra! O Caio vem atrás, rindo!', solto: 'O {c} vai pagar o açaí', pegou: 'Agora é segurar a ponta até a linha de chegada...', retry: 'volta pra largada', pop: 'LARGADA!',
      alert: ['Apito de largada! A Rosângela e o Caio saem lado a lado na marquise!', 'Mais uma volta no Ibirapuera: quem perder paga o açaí!'],
      escape: ['Linha de chegada! A Rosângela cruzou na frente do Caio!', 'Ganhou a volta! O Caio pediu revanche na hora!'],
      porteiros: 'A torcida da grama gritou o nome dela!', caught: 'O Caio abriu vantagem e levou a volta! Ela tenta de novo!', forkLeft: 'Por fora? A curva era por dentro! Perdeu uns metros!',
      ev: { vacuo: ['No vácuo do Caio! Ela cola nas costas dele!'], grab: ['ULTRAPASSOU! A Rosângela passou o Caio por dentro!', 'Passou! Agora é segurar até a linha de chegada!'], forkRight: ['Por dentro! Fechou a curva e ganhou terreno!'] } },
    53: { de: 'Doca do clube', fim: 'Boia da represa', volta: 'Voltando pra doca com a bolsa!', solto: 'O {c} foi entregue ao guarda-vidas', pegou: 'Agora é voltar sem cair na água...', retry: 'volta pra doca do clube',
      alert: ['"Minha bolsa!" Levaram da doca enquanto ela ajeitava o colete!', 'O gatuno pulou num pedalinho com a bolsa dela!'],
      escape: ['Uma fila de pedalinhos fechou a raia dele!', 'Bolsa recuperada! E a instrutora aplaudiu a remada!'],
      porteiros: 'O instrutor gritou: rema, Rosângela, rema!', caught: 'Sumiu atrás de um pedalinho de cisne! Ela tenta de novo!', forkLeft: 'Esquerda? Era o canal dos jet skis! Perdeu uns metros!',
      ev: { onda: ['Lá vem a marola de uma lancha! Segura o remo!', 'Passou uma lancha gigante! A represa toda balançou!'], balHer: ['A marola balançou a prancha e a Rosângela perdeu terreno!'], balHim: ['A marola derrubou o ladrão do pedalinho!'] } },
    54: { de: 'Largada no cais', fim: 'Boia de chegada', volta: 'Volta de honra! O Caio vem atrás, rindo!', solto: 'O {c} vai pagar o pastel de camarão', pegou: 'Agora é segurar a ponta até a boia de chegada...', retry: 'volta pro cais', pop: 'LARGADA!',
      alert: ['Tiro de largada! A Rosângela e o Caio saem lado a lado com as velas abertas!', 'Mais um bordo na represa: quem perder paga o pastel de camarão!'],
      escape: ['Boia de chegada! A Rosângela cruzou na frente do Caio!', 'Ganhou o bordo! O Caio pediu revanche na hora!'],
      porteiros: 'A torcida do cais gritou o nome dela!', caught: 'O Caio abriu vantagem e levou o bordo! Ela tenta de novo!', forkLeft: 'Contra o vento? Era a raia errada! Perdeu uns metros!',
      ev: { vacuo: ['No vento do Caio! Ela cola na popa dele!'], grab: ['ULTRAPASSOU! A Rosângela passou o Caio pela boia!', 'Passou! Agora é segurar até a boia de chegada!'], forkRight: ['A favor do vento! A vela encheu e ela ganhou terreno!'] } },
    55: { de: 'Portão do parque', fim: 'Gramado central', volta: 'Voltando pelo gramado com a bolsa!', solto: 'O {c} foi entregue ao guarda do parque', pegou: 'Agora é voltar sem levar frisbee na cabeça...', retry: 'volta pro portão do parque',
      alert: ['"Minha bolsa!" Levaram da toalha de piquenique!', 'O meliante correu pelo gramado com a bolsa dela e um sanduíche!'],
      escape: ['Uma roda de violão fechou o caminho dele!', 'Bolsa recuperada! E sobrou sanduíche pra todo mundo!'],
      porteiros: 'A turma do piquenique aplaudiu da toalha!', caught: 'Sumiu atrás de uma árvore enorme! Ela tenta de novo!', forkLeft: 'Esquerda? Era a pista de skate! Perdeu uns metros!',
      ev: { granizo: ['Começou o jogo de frisbee! Chovem discos e bolas no gramado!'], pedradaHer: ['Uma bola de vôlei na cabeça da Rosângela!'], pedradaHim: ['Um frisbee acertou o ladrão em cheio!'] } },
    56: { de: 'Portaria do parque', fim: 'Mirante do pico', volta: 'Voltando pela trilha com a bolsa!', solto: 'O {c} foi entregue ao guarda-parque', pegou: 'Agora é descer sem escorregar na pedra...', retry: 'volta pra portaria do parque',
      alert: ['"Minha bolsa!" Levaram na primeira curva da trilha!', 'O larápio subiu o morro com a bolsa dela!'],
      escape: ['Um grupo de trilheiros fechou a trilha estreita!', 'Bolsa recuperada! E a vista do pico ainda estava de graça!'],
      porteiros: 'O guarda-parque acenou da guarita!', caught: 'Sumiu na neblina! Ela tenta de novo!', forkLeft: 'Esquerda? Era a trilha das cachoeiras! Perdeu uns metros!',
      ev: { escada: ['Degraus de pedra! Perna forte e respiração no ritmo!'], shhHer: ['A neblina fechou e ela escorregou na pedra!'], shhHim: ['A neblina fechou e o ladrão escorregou na pedra!'] } },
    57: { de: 'Portão da feira', fim: 'Carro estacionado', volta: 'Voltando pro carro com a bolsa e as compras!', solto: 'O {c} foi entregue ao fiscal da feira', pegou: 'Agora é voltar sem derrubar bibelô...', retry: 'volta pro portão da feira',
      alert: ['"Minha bolsa!" Levaram enquanto ela escolhia cerâmica!', 'O pilantra correu entre as bancas com a bolsa dela!'],
      escape: ['Os artesãos fecharam o corredor com um cavalete!', 'Bolsa recuperada! E o artesão ainda deu um brinde!'],
      porteiros: 'Os artesãos acenaram de cada banca!', caught: 'Sumiu atrás de uma banca de tapete! Ela tenta de novo!', forkLeft: 'Esquerda? Era a praça de alimentação! Perdeu uns metros!',
      ev: { derruba: ['Caiu um bibelô de cerâmica no chão da feira!'], caioSegura: ['O Caio pegou o bibelô no ar! Nada quebrou!', 'Bibelô salvo! O Caio já está com seis nos braços!'] } },
    58: { de: 'Píer do clube', fim: 'Ponte da Cidade Jardim', volta: 'Voltando pro píer com a bolsa!', solto: 'O {c} foi entregue ao capitão do barco', pegou: 'Agora é voltar sem cair no rio...', retry: 'volta pro píer do clube',
      alert: ['"Minha bolsa!" Levaram do convés enquanto ela tirava foto!', 'O espertinho pulou num barquinho de pesca com a bolsa dela!'],
      escape: ['Uma capivara atravessou o rio e fechou a passagem dele!', 'Bolsa recuperada! E a capivara ainda ganhou um biscoito!'],
      porteiros: 'O capitão tocou a buzina do barco!', caught: 'Sumiu atrás de uma ilha de aguapé! Ela tenta de novo!', forkLeft: 'Esquerda? Era o braço do rio sem saída! Perdeu uns metros!',
      ev: { onda: ['Lá vem um barco grande! A onda vem forte!', 'Passou uma lancha a toda! O rio inteiro balançou!'], balHer: ['A onda balançou o barco e a Rosângela perdeu terreno!'], balHim: ['A onda derrubou o ladrão do barquinho!'] } },
    59: { de: 'Saguão do primeiro banco', fim: 'Sala do gerente', volta: 'Voltando pelo corredor com a bolsa!', solto: 'O {c} foi entregue ao segurança do banco', pegou: 'Agora é voltar sem atrapalhar nenhuma reunião...', retry: 'volta pro saguão do banco',
      alert: ['"Minha bolsa!" Levaram na fila do caixa!', 'O mão-leve disparou pelo corredor dos bancos com a bolsa dela!'],
      escape: ['Uma reunião de crédito travou o corredor inteiro!', 'Bolsa recuperada! E o empréstimo da boutique foi aprovado!'],
      porteiros: 'Os gerentes bateram palmas de terno e gravata!', caught: 'Sumiu atrás de uma porta giratória! Ela tenta de novo!', forkLeft: 'Esquerda? Era a sala de investimentos! Perdeu uns metros!',
      ev: { shhHer: ['Barulho na reunião de crédito! Ela levou bronca do gerente!'], shhHim: ['O ladrão interrompeu a reunião e o gerente o expulsou!'] } },
    60: { de: 'Alameda Lorena', fim: 'Boutique', volta: 'Voltando pela rua com a bolsa!', solto: 'O {c} foi entregue ao segurança da loja', pegou: 'Agora é voltar posando pras câmeras...', retry: 'volta pra Alameda Lorena',
      alert: ['"Minha bolsa!" Levaram na frente da vitrine!', 'O gatuno correu pela rua mais chique com a bolsa dela!'],
      escape: ['Uma fila de influencers fechou a calçada!', 'Bolsa recuperada! E o vídeo viralizou na hora!'],
      porteiros: 'Os vendedores aplaudiram das vitrines!', caught: 'Sumiu dentro de um provador! Ela tenta de novo!', forkLeft: 'Esquerda? Era a loja só de gravata! Perdeu uns metros!',
      ev: { topo: ['A PLATEIA ENLOUQUECEU! A Rosângela virou a atração da Oscar Freire: prêmio gordo!'] } },
    61: { de: 'Entrada do shopping', fim: 'Ponto da boutique', volta: 'Voltando pelo corredor com a bolsa!', solto: 'O {c} foi entregue à central de segurança', pegou: 'Agora é voltar sem tropeçar na escada rolante...', retry: 'volta pra entrada do shopping',
      alert: ['"Minha bolsa!" Levaram na porta da loja que ela ia alugar!', 'O meliante disparou pela praça de alimentação com a bolsa dela!'],
      escape: ['Uma fila de carrinhos fechou o corredor inteiro!', 'Bolsa recuperada! E a loja do ponto ainda ganhou desconto no aluguel!'],
      porteiros: 'Os lojistas aplaudiram das portas!', caught: 'Sumiu atrás de um quiosque de celular! Ela tenta de novo!', forkLeft: 'Esquerda? Era o corredor da manutenção! Perdeu uns metros!',
      ev: { escada: ['Escada rolante! Perna firme que o degrau não espera!'], fork3Ok: ['Corredor certo! Lá está ele, escondido atrás de um balão!'], fork3Bad: ['Corredor errado! Era só uma promotora de perfume!'] } },
    62: { de: 'Porta da boutique', fim: 'Balcão de champanhe', volta: 'Voltando pelo salão com a bolsa e as taças!', solto: 'O {c} foi entregue ao cerimonial', pegou: 'Agora é voltar sem derrubar nenhuma taça...', retry: 'volta pra porta da boutique',
      alert: ['"Minha bolsa!" Levaram na hora do corte da fita!', 'O larápio correu entre os convidados com a bolsa dela!'],
      escape: ['Uma onda de clientes fechou a passagem dele!', 'Bolsa recuperada! E o primeiro vestido já foi vendido!'],
      porteiros: 'Os convidados aplaudiram a inauguração!', caught: 'Sumiu atrás de uma arara de vestidos! Ela tenta de novo!', forkLeft: 'Esquerda? Era o estoque dos fundos! Perdeu uns metros!',
      ev: { onda: ['Lá vem a onda de clientes! Todo mundo quer entrar!', 'A fila dobrou a esquina! É empurra-empurra de gente chique!'], balHer: ['A multidão empurrou a Rosângela e ela perdeu terreno!'], balHim: ['A fila engoliu o ladrão no meio do salão!'], derruba: ['Uma taça escorregou da bandeja e quebrou!'], caioSegura: ['O Caio pegou a taça no ar! Nenhuma gota caiu!', 'Taça salva! O Caio fez a reverência!'] } },
    63: { de: 'Palco da esquina', fim: 'Palco da praça', volta: 'Voltando pela Augusta com a bolsa!', solto: 'O {c} foi entregue ao produtor do festival', pegou: 'Agora é voltar no ritmo da caixa...', retry: 'volta pro palco da esquina',
      alert: ['"Minha bolsa!" Levaram na fila do palco!', 'O pilantra desceu a Augusta no meio da multidão com a bolsa dela!'],
      escape: ['A multidão do festival fechou a rua inteira!', 'Bolsa recuperada! E o grave soltou o bis!'],
      porteiros: 'Os seguranças do palco aplaudiram!', caught: 'Sumiu atrás da caixa de som! Ela tenta de novo!', forkLeft: 'Esquerda? Era o camarim dos fundos! Perdeu uns metros!',
      ev: { compasso: ['No grave! A Rosângela corre no ritmo do festival!'], atravessou: ['Perdeu o compasso e tropeçou no próprio passo!'], fork3Ok: ['Lado certo! Lá está ele, atrás do palco!'], fork3Bad: ['Lado errado! Era só um grupo de selfie!'] } },
    64: { de: 'Largo da concentração', fim: 'Beco do batuque', volta: 'Voltando pelo bloco com a bolsa!', solto: 'O {c} foi entregue ao mestre da bateria', pegou: 'Agora é voltar no compasso do surdo...', retry: 'volta pro largo da concentração',
      alert: ['"Minha bolsa!" Levaram no meio do bloco!', 'O espertinho pulou o cordão e fugiu com a bolsa dela!'],
      escape: ['O bloco inteiro fechou a ladeira com a bateria!', 'Bolsa recuperada! E o bloco ainda cantou o nome dela!'],
      porteiros: 'Os foliões bateram palma de fantasia e tudo!', caught: 'Sumiu na nuvem de confete! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do banheiro químico! Perdeu uns metros!',
      ev: { compasso: ['No surdo! A Rosângela samba no compasso do bloco!'], atravessou: ['Errou o surdo e quase caiu na serpentina!'], fork3Ok: ['Lado certo! Lá está ele, escondido na bateria!'], fork3Bad: ['Lado errado! Era só um perna de pau passando!'] } },
    65: { de: 'Escadaria do Viaduto', fim: 'Camarote central', volta: 'Voltando pelo saguão com a bolsa!', solto: 'O {c} foi entregue à bilheteria', pegou: 'Agora é voltar na ponta do pé...', retry: 'volta pra escadaria do Viaduto',
      alert: ['"Minha bolsa!" Levaram da poltrona da soprano!', 'O mão-leve correu pelo saguão com a bolsa dela!'],
      escape: ['Uma harpa apareceu no corredor e fechou a passagem!', 'Bolsa recuperada! E a plateia pediu bis!'],
      porteiros: 'Os lanterninhas fizeram positivo em silêncio!', caught: 'Sumiu atrás da cortina vermelha! Ela tenta de novo!', forkLeft: 'Esquerda? Era o depósito dos cenários! Perdeu uns metros!',
      ev: { shhHer: ['Barulho na plateia! Ela levou um "shhh" de camarote!'], shhHim: ['O ladrão fez barulho e a plateia inteira o mandou calar!'] } },
    66: { de: 'Início da festa', fim: 'Forno da cantina', volta: 'Voltando pra festa com a bolsa e as pizzas!', solto: 'O {c} foi entregue ao dono da cantina', pegou: 'Agora é voltar sem derrubar pizza...', retry: 'volta pro início da festa',
      alert: ['"Minha bolsa!" Levaram enquanto ela equilibrava as pizzas!', 'O gatuno correu entre as mesas xadrez com a bolsa dela!'],
      escape: ['Os garçons da cantina fecharam a rua com uma mesa comprida!', 'Bolsa recuperada! E a pizza chegou quente na mesa!'],
      porteiros: 'A festa inteira gritou "Bravo!" pra ela!', caught: 'Sumiu atrás do forno a lenha! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do canoli! Perdeu uns metros!',
      ev: { derruba: ['Lá se foi uma pizza pro chão do Bixiga!'], caioSegura: ['O Caio pegou a pizza no ar! Nem o queijo escorreu!', 'Pizza salva! O Caio só pediu a borda em troca!'] } },
    67: { de: 'Esquina da Consolação', fim: 'Palco da contagem', volta: 'Voltando pela Paulista com a bolsa!', solto: 'O {c} foi entregue à segurança da festa', pegou: 'Agora é voltar antes da contagem regressiva...', retry: 'volta pra esquina da Consolação',
      alert: ['"Minha bolsa!" Levaram na hora da foto de branco!', 'O meliante sumiu no papel picado com a bolsa dela!'],
      escape: ['A multidão de branco fechou a avenida na frente dele!', 'Bolsa recuperada! E ainda deu tempo da contagem regressiva!'],
      porteiros: 'A Paulista inteira contou junto: três, dois, um!', caught: 'Sumiu na multidão de branco! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do banheiro químico! Perdeu uns metros!',
      ev: { granizo: ['Estourou o canhão de papel picado! Ninguém enxerga a avenida!'], pedradaHer: ['Papel picado bem no olho da Rosângela! Ela perdeu o passo!'], pedradaHim: ['O ladrão engoliu papel picado e parou pra tossir!'] } },
    68: { de: 'Térreo do prédio', fim: 'Terraço do mirante', volta: 'Descendo do mirante com a bolsa!', solto: 'O {c} foi entregue ao zelador do prédio', pegou: 'Agora é descer sem ficar presa no elevador...', retry: 'volta pro térreo do prédio',
      alert: ['"Minha bolsa!" Levaram na fila do elevador!', 'O larápio subiu pela escada do prédio com a bolsa dela!'],
      escape: ['O zelador travou a porta do terraço na cara dele!', 'Bolsa recuperada! E com vista pro Centro inteiro!'],
      porteiros: 'Os turistas do terraço bateram palma e foto!', caught: 'Sumiu quando a porta do elevador fechou! Ela tenta de novo!', forkLeft: 'Esquerda? Era a casa de máquinas! Perdeu uns metros!',
      ev: { onda: ['Elevador lotado! Entrou mais gente do que cabe!'], balHer: ['Apertaram a Rosângela no fundo do elevador!'], balHim: ['O ladrão ficou prensado na porta do elevador!'], escada: ['Acabou o elevador! O resto é de escada, e haja perna!'] } },
    69: { de: 'Portaria do Copan', fim: 'Cobertura da festa', volta: 'Voltando pra portaria com a bolsa!', solto: 'O {c} foi entregue ao síndico do Copan', pegou: 'Agora é voltar sem perder a música...', retry: 'volta pra portaria do Copan',
      alert: ['"Minha bolsa!" Levaram no meio da pista!', 'O pilantra atravessou a festa dançando com a bolsa dela!'],
      escape: ['O DJ parou o som e todo mundo apontou pro ladrão!', 'Bolsa recuperada! E a festa voltou com o volume no máximo!'],
      porteiros: 'Os convidados abriram uma roda só pra ela!', caught: 'Sumiu atrás da caixa de som! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do bar! Perdeu uns metros!',
      ev: { topo: ['A PISTA ENLOUQUECEU! A Rosângela virou a atração do terraço: prêmio gordo!'] } },
    70: { de: 'Escada do elevado', fim: 'Primeira fileira do telão', volta: 'Voltando pro cobertor com a bolsa!', solto: 'O {c} foi entregue ao lanterninha', pegou: 'Agora é voltar sem passar na frente do telão...', retry: 'volta pra escada do elevado',
      alert: ['"Minha bolsa!" Levaram bem na cena mais triste do filme!', 'O espertinho passou abaixado na frente do telão com a bolsa dela!'],
      escape: ['A primeira fileira esticou as pernas e o ladrão caiu!', 'Bolsa recuperada! E deu tempo de ver o final do filme!'],
      porteiros: 'A plateia aplaudiu baixinho, sem perder o filme!', caught: 'Sumiu no escuro atrás do telão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila da pipoca! Perdeu uns metros!',
      ev: { shhHer: ['Pisou num saco de pipoca! A fileira inteira fez "shhh"!'], shhHim: ['O ladrão tropeçou no projetor e levou um "shhh" de todo mundo!'] } },
    71: { de: 'Portão da feira', fim: 'Barraca do Papai Noel', volta: 'Voltando pro portão com a bolsa e os enfeites!', solto: 'O {c} foi entregue à segurança da feira', pegou: 'Agora é voltar sem quebrar enfeite...', retry: 'volta pro portão da feira',
      alert: ['"Minha bolsa!" Levaram enquanto ela escolhia bola de Natal!', 'O mão-leve correu entre as barracas com a bolsa dela!'],
      escape: ['Os lojistas fecharam o corredor com uma árvore de Natal!', 'Bolsa recuperada! E os enfeites chegaram inteiros!'],
      porteiros: 'Os feirantes acenderam o pisca-pisca pra ela!', caught: 'Sumiu atrás da árvore de Natal! Ela tenta de novo!', forkLeft: 'Esquerda? Era o corredor das guirlandas! Perdeu uns metros!',
      ev: { derruba: ['Crec! Um enfeite de Natal se espatifou no chão do Brás!'], caioSegura: ['O Caio pegou o enfeite no ar! Nem um arranhão!', 'Enfeite salvo! O Caio já parece uma árvore de Natal!'] } },
    72: { de: 'Palco do karaokê', fim: 'Fim da música', volta: 'Agradecendo os aplausos!', solto: 'O {c} pediu revanche', pegou: 'Agora é agradecer a plateia...', retry: 'volta pro palco',
      alert: ['Luz no palco! A Rosângela pegou o microfone!'], escape: ['Fim da música! A plateia da Liberdade pediu bis!'],
      porteiros: 'A plateia levantou as lanterninhas!', caught: 'Vaia! Ela respira fundo e tenta de novo!', forkLeft: 'Errou a entrada da música!',
      ev: { kVezOk: ['O Caio entrou no refrão e virou dueto! A plateia foi à loucura!', 'Dividiram o microfone e a Liberdade inteira cantou junto!'], kVezFail: ['O Caio Falsete tomou o microfone no meio do refrão!', 'Furaram a vez da Rosângela! Ela voltou pro fim da fila!'] } },
    73: { de: 'Portão do Anhembi', fim: 'Cabine de som da avenida', volta: 'Voltando pela avenida com a bolsa!', solto: 'O {c} foi entregue à diretoria da escola', pegou: 'Agora é voltar sem atravessar o samba...', retry: 'volta pro portão do Anhembi',
      alert: ['"Minha bolsa!" Levaram no esquenta da bateria!', 'O gatuno entrou na avenida com a bolsa dela!'],
      escape: ['A ala das baianas girou e o ladrão não passou!', 'Bolsa recuperada! Nota dez em perseguição!'],
      porteiros: 'A arquibancada cantou o nome dela!', caught: 'Sumiu atrás do carro alegórico! Ela tenta de novo!', forkLeft: 'Esquerda? Era o barracão das fantasias! Perdeu uns metros!',
      ev: { compasso: ['No ritmo da escola! A Rosângela virou destaque do ensaio!'], atravessou: ['Perdeu o compasso! O mestre de bateria levou a mão na cabeça!'], fork3Ok: ['Lado certo! Lá está ele, no meio da bateria!'], fork3Bad: ['Lado errado! Era só a ala das baianas ensaiando!'] } },
    74: { de: 'Portão do Pacaembu', fim: 'Gol da torcida', volta: 'Voltando pela lateral com a bolsa!', solto: 'O {c} foi entregue ao árbitro', pegou: 'Agora é voltar sem levar bolada...', retry: 'volta pro portão do Pacaembu',
      alert: ['"Minha bolsa!" Levaram na hora do pênalti!', 'O meliante invadiu o campo com a bolsa dela!'],
      escape: ['A zaga inteira fechou a saída! Impedimento do ladrão!', 'Bolsa recuperada! E a torcida gritou gol!'],
      porteiros: 'A arquibancada fez uma ola pra ela!', caught: 'Sumiu no meio da torcida! Ela tenta de novo!', forkLeft: 'Esquerda? Era o vestiário! Perdeu uns metros!',
      ev: { onda: ['Quase gol! A torcida desceu a arquibancada de uma vez!'], balHer: ['A torcida empurrou e a Rosângela perdeu terreno!'], balHim: ['O ladrão foi abraçado por uma torcida que ele nem conhece!'] } },
    75: { de: 'Entrada do pavilhão', fim: 'Palco dos campeonatos', volta: 'Voltando pra entrada com a bolsa!', solto: 'O {c} foi entregue à segurança do pavilhão', pegou: 'Agora é voltar sem tropeçar nos cabos...', retry: 'volta pra entrada do pavilhão',
      alert: ['"Minha bolsa!" Levaram na fila do lançamento!', 'O larápio correu entre os estandes com a bolsa dela!'],
      escape: ['Uma fila de cosplayers fechou o corredor! Fim de jogo!', 'Bolsa recuperada! Fase concluída!'],
      porteiros: 'Os jogadores largaram o controle pra aplaudir!', caught: 'Sumiu atrás da tela gigante! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do ingresso! Perdeu uns metros!',
      ev: { topo: ['RECORDE NO TELÃO! A feira inteira assiste à Rosângela: prêmio gordo!'] } },
    76: { de: 'Portão do Parque', fim: 'Monumento', volta: 'Voltando pelo jardim com a bolsa!', solto: 'O {c} foi entregue ao guarda do parque', pegou: 'Agora é voltar no passo da banda...', retry: 'volta pro portão do parque',
      alert: ['"Minha bolsa!" Levaram no meio do desfile!', 'O pilantra entrou na fanfarra com a bolsa dela!'],
      escape: ['A banda de metais fechou a escadaria em formação!', 'Bolsa recuperada! E a banda tocou mais alto!'],
      porteiros: 'O desfile inteiro bateu continência pra ela!', caught: 'Sumiu atrás do coreto! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do sorvete! Perdeu uns metros!',
      ev: { escada: ['Escadaria do monumento! Agora é fôlego contra fôlego!'], fork3Ok: ['Lado certo! Lá está ele, escondido na fanfarra!'], fork3Bad: ['Lado errado! Era só um grupo de turistas!'] } },
    77: { de: 'Portão do mercado', fim: 'Banca do fundo', volta: 'Voltando pro portão com a bolsa e um buquê!', solto: 'O {c} foi entregue à segurança do CEASA', pegou: 'Agora é voltar sem pisar nas flores...', retry: 'volta pro portão do mercado',
      alert: ['"Minha bolsa!" Levaram enquanto ela cheirava um lírio!', 'O espertinho correu entre as bancas de rosas com a bolsa dela!'],
      escape: ['Os floristas fecharam o corredor com um carrinho de girassóis!', 'Bolsa recuperada! E ela ainda ganhou um buquê!'],
      porteiros: 'Os floristas jogaram pétalas pra ela passar!', caught: 'Sumiu atrás das samambaias! Ela tenta de novo!', forkLeft: 'Esquerda? Era a câmara fria das tulipas! Perdeu uns metros!',
      ev: { granizo: ['A prateleira balançou! Chove pétala e vaso no corredor!'], pedradaHer: ['Um vaso de violeta na cabeça da Rosângela!'], pedradaHim: ['O ladrão ganhou um vaso de chapéu!'] } },
    78: { de: 'Porta da livraria', fim: 'Mesa de autógrafos', volta: 'Voltando pra porta com a bolsa!', solto: 'O {c} foi entregue ao gerente da livraria', pegou: 'Agora é voltar na ponta do pé...', retry: 'volta pra porta da livraria',
      alert: ['"Minha bolsa!" Levaram na fila do autógrafo!', 'O mão-leve sumiu entre as estantes com a bolsa dela!'],
      escape: ['Um carrinho de livros fechou o corredor bem na hora!', 'Bolsa recuperada! E ela saiu com um livro autografado!'],
      porteiros: 'Os leitores aplaudiram virando a página!', caught: 'Sumiu atrás da estante giratória! Ela tenta de novo!', forkLeft: 'Esquerda? Era a seção de autoajuda! Perdeu uns metros!',
      ev: { shhHer: ['Derrubou um livro de capa dura! A livraria inteira fez "shhh"!'], shhHim: ['O ladrão espirrou no silêncio e o gerente apontou a porta!'] } },
    79: { de: 'Píer de largada', fim: 'Boia de chegada', volta: 'Remando de volta pro píer com a bolsa!', solto: 'O {c} foi entregue ao salva-vidas', pegou: 'Agora é remar de volta sem virar...', retry: 'volta pro píer de largada',
      alert: ['"Minha bolsa!" Levaram do píer enquanto ela vestia o colete!', 'O gatuno saiu remando com a bolsa dela!'],
      escape: ['Os pedalinhos fecharam a passagem do ladrão!', 'Bolsa recuperada! E sem molhar nem a alça!'],
      porteiros: 'Os pescadores tiraram o chapéu pra ela!', caught: 'Sumiu atrás dos veleiros! Ela tenta de novo!', forkLeft: 'Esquerda? Era um banco de areia! Perdeu uns metros!',
      ev: { onda: ['Passou uma lancha! Lá vem marola na represa!'], balHer: ['O caiaque balançou e a Rosângela perdeu o embalo!'], balHim: ['O ladrão virou o caiaque e engoliu meia represa!'] } },
    80: { de: 'Entrada do pavilhão', fim: 'Obra final', volta: 'Voltando pela rampa com a bolsa!', solto: 'O {c} foi entregue ao segurança da Bienal', pegou: 'Agora é voltar sem encostar em nenhuma obra...', retry: 'volta pra entrada do pavilhão',
      alert: ['"Minha bolsa!" Levaram enquanto ela tentava entender uma obra!', 'O meliante desceu a rampa curva com a bolsa dela!'],
      escape: ['Os visitantes acharam que era performance e fecharam a roda!', 'Bolsa recuperada! Um crítico deu cinco estrelas!'],
      porteiros: 'Os visitantes aplaudiram achando que era arte!', caught: 'Sumiu no meio de uma instalação! Ela tenta de novo!', forkLeft: 'Esquerda? Era a saída de emergência! Perdeu uns metros!',
      ev: { shhHer: ['O salto ecoou no pavilhão! O segurança fez "shhh"!'], shhHim: ['O ladrão esbarrou numa escultura e todo mundo olhou feio!'] } },
    81: { de: 'Grid de largada', fim: 'Bandeirada', volta: 'Volta de honra! O Caio vem atrás, buzinando!', solto: 'O {c} vai lavar os dois karts', pegou: 'Agora é segurar a ponta até a bandeirada...', retry: 'volta pro grid', pop: 'LARGADA!',
      alert: ['Bandeira verde! Os karts largam lado a lado!', 'Mais uma volta na Granja Viana: quem perder lava os dois karts!'],
      escape: ['Bandeirada! A Rosângela cruzou na frente!', 'Ganhou a volta! E o balde de lavar kart já tem dono!'],
      porteiros: 'A equipe do box levantou a placa: primeira!', caught: 'Abriram vantagem e levaram a volta! Ela tenta de novo!', forkLeft: 'Por fora? A curva era por dentro! Perdeu uns metros!',
      ev: { vacuo: ['No vácuo! Ela cola na traseira e ganha embalo!'], grab: ['ULTRAPASSOU! A Rosângela passou por dentro!', 'Passou! Agora é segurar até a bandeirada!'], forkRight: ['Por dentro! Fechou a curva e ganhou terreno!'] } },
    82: { de: 'Estacionamento do parque', fim: 'Mirante', volta: 'Voltando pro mirante com a bolsa!', solto: 'O {c} foi entregue ao guarda do parque', pegou: 'Agora é correr, que o Caio está esperando...', retry: 'volta pro estacionamento do parque',
      alert: ['"Minha bolsa!" Logo hoje, com o Caio esperando no mirante!', 'O larápio correu pela trilha com a bolsa dela e o sol já está baixo!'],
      escape: ['O violeiro esticou o pé e o ladrão caiu no gramado!', 'Bolsa recuperada! E o sol ainda nem encostou no horizonte!'],
      porteiros: 'O parque inteiro está torcendo pelo pedido!', caught: 'Sumiu atrás do chafariz! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do algodão doce! Perdeu uns metros!',
      ev: { compasso: ['No ritmo do coração! Nada segura a Rosângela!'], atravessou: ['O coração disparou e ela perdeu o compasso!'], fork3Ok: ['Caminho certo! Lá está ele, perto do mirante!'], fork3Bad: ['Caminho errado! Era só um casal tirando foto!'] } },
    83: { de: 'Recepção do auditório', fim: 'Rodada de investimento', volta: 'Voltando pro palco com a bolsa!', solto: 'O {c} foi entregue à recepção', pegou: 'Agora é voltar antes do próximo slide...', retry: 'volta pra recepção do auditório',
      alert: ['"Minha bolsa!" Levaram no meio do segundo slide!', 'O pilantra saiu do auditório com a bolsa dela!'],
      escape: ['Os investidores levantaram todos juntos e fecharam a porta!', 'Bolsa recuperada! E a plateia pediu pra ver os números!'],
      porteiros: 'A plateia descruzou os braços pra aplaudir!', caught: 'Sumiu atrás do telão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a sala do cafezinho! Perdeu uns metros!',
      ev: { topo: ['A PLATEIA LEVANTOU! Todo mundo quer investir na Rosângela: prêmio gordo!'] } },
    84: { de: 'Reunião das nove', fim: 'Reunião das dez', volta: 'Voltando de patinete com a bolsa!', solto: 'O {c} foi entregue à portaria do prédio', pegou: 'Agora é voltar sem perder a reunião...', retry: 'volta pra reunião das nove',
      alert: ['"Minha bolsa!" Levaram na porta giratória!', 'O espertinho disparou de patinete com a bolsa dela!'],
      escape: ['Uma fila de executivos fechou a ciclovia sem tirar o olho do celular!', 'Bolsa recuperada! E a reunião das dez nem começou!'],
      porteiros: 'Os executivos tiraram o fone pra aplaudir!', caught: 'Sumiu atrás de um prédio espelhado! Ela tenta de novo!', forkLeft: 'Esquerda? Era a garagem do prédio! Perdeu uns metros!',
      ev: { escada: ['Escada no caminho! Patinete no braço e perna pra que te quero!'], fork3Ok: ['Calçada certa! Lá está ele, na frente do café!'], fork3Bad: ['Calçada errada! Era só gente esperando carro de aplicativo!'] } },
    85: { de: 'Portão de largada', fim: 'Linha de chegada', volta: 'Volta de honra! O Caio vem atrás, coberto de poeira!', solto: 'O {c} vai pagar o almoço do camarote', pegou: 'Agora é segurar a ponta até a linha de chegada...', retry: 'volta pro portão de largada', pop: 'LARGADA!',
      alert: ['Abriu o portão! Os cavalos largam lado a lado!', 'Mais um páreo: quem perder paga o almoço do camarote!'],
      escape: ['Cruzou a linha! A Rosângela ganhou por uma cabeça!', 'Ganhou o páreo! O cavalo dela já pediu cenoura!'],
      porteiros: 'O camarote inteiro jogou o chapéu pro alto!', caught: 'Abriram vantagem e levaram o páreo! Ela tenta de novo!', forkLeft: 'Por fora? A curva era por dentro! Perdeu uns metros!',
      ev: { vacuo: ['Colou atrás do outro cavalo e ganhou embalo!'], grab: ['ULTRAPASSOU! A Rosângela passou por dentro a galope!', 'Passou! Agora é segurar até a linha de chegada!'], forkRight: ['Por dentro! Fechou a curva e ganhou terreno!'] } },
    86: { de: 'Portão da estufa', fim: 'Bancada das raras', volta: 'Voltando pro portão com a bolsa!', solto: 'O {c} foi entregue ao guarda do Jardim Botânico', pegou: 'Agora é voltar sem encostar em nenhum vaso...', retry: 'volta pro portão da estufa',
      alert: ['"Minha bolsa!" Levaram enquanto ela fotografava uma orquídea!', 'O mão-leve entrou na estufa com a bolsa dela!'],
      escape: ['O jardineiro abriu a mangueira e o ladrão escorregou!', 'Bolsa recuperada! E nenhuma orquídea perdeu a pose!'],
      porteiros: 'Os jardineiros aplaudiram de luva!', caught: 'Sumiu atrás das samambaias! Ela tenta de novo!', forkLeft: 'Esquerda? Era o canteiro das plantas carnívoras! Perdeu uns metros!',
      ev: { shhHer: ['Esbarrou num vaso! O guarda pediu silêncio pelas orquídeas!'], shhHim: ['O ladrão derrubou um regador e acordou a estufa inteira!'] } },
    87: { de: 'Plataforma 12', fim: 'Porta do ônibus', volta: 'Voltando pra plataforma com a bolsa!', solto: 'O {c} foi entregue ao fiscal da rodoviária', pegou: 'Agora é voltar antes de o ônibus sair...', retry: 'volta pra plataforma 12',
      alert: ['"Minha bolsa!" Levaram na fila do guichê!', 'O gatuno correu entre as malas com a bolsa dela!'],
      escape: ['Um carrinho de bagagem atravessou na frente do ladrão!', 'Bolsa recuperada! E o motorista esperou por ela!'],
      porteiros: 'Os passageiros acenaram das janelas!', caught: 'Sumiu atrás de uma pilha de malas! Ela tenta de novo!', forkLeft: 'Esquerda? Era a plataforma 21! Perdeu uns metros!',
      ev: { onda: ['O ônibus freou! Segura na barra, minha gente!'], balHer: ['A Rosângela balançou no corredor e perdeu terreno!'], balHim: ['O ladrão caiu sentado em cima das malas!'] } },
    88: { de: 'Portão da cozinha', fim: 'Bancada dos jurados', volta: 'Voltando pra cozinha com a bolsa e os pratos!', solto: 'O {c} foi entregue aos jurados', pegou: 'Agora é voltar sem derrubar prato...', retry: 'volta pro portão da cozinha',
      alert: ['"Minha bolsa!" Levaram na hora de empratar!', 'O meliante correu entre os fogões com a bolsa dela!'],
      escape: ['Os cozinheiros fecharam a saída com um carrinho de pratos!', 'Bolsa recuperada! E o molho não passou do ponto!'],
      porteiros: 'Os jurados levantaram a placa de nota dez!', caught: 'Sumiu na fumaça do fogão! Ela tenta de novo!', forkLeft: 'Esquerda? Era a câmara fria! Perdeu uns metros!',
      ev: { derruba: ['Crash! Um prato se espatifou no chão da cozinha!'], caioSegura: ['O Caio pegou o prato no ar! Nem o molho escorreu!', 'Prato salvo! O Caio só provou um pedacinho!'] } },
    89: { de: 'Arco da Liberdade', fim: 'Praça das lanternas', volta: 'Voltando pelo arco com a bolsa!', solto: 'O {c} foi entregue à organização da festa', pegou: 'Agora é voltar no ritmo do tambor...', retry: 'volta pro Arco da Liberdade',
      alert: ['"Minha bolsa!" Levaram no começo da dança do dragão!', 'O larápio passou por baixo do dragão com a bolsa dela!'],
      escape: ['A dança do leão fechou a rua e cercou o ladrão!', 'Bolsa recuperada! Começou bem o ano novo!'],
      porteiros: 'Os tamborileiros tocaram em homenagem a ela!', caught: 'Sumiu atrás das lanternas vermelhas! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila do bolinho! Perdeu uns metros!',
      ev: { compasso: ['No ritmo do tambor! A Rosângela corre junto com o dragão!'], atravessou: ['Perdeu a batida do tambor! O dragão passou na frente!'], fork3Ok: ['Lado certo! Lá está ele, debaixo do dragão!'], fork3Bad: ['Lado errado! Era só um turista fotografando lanterna!'] } },
    90: { de: 'Entrada do shopping', fim: 'Árvore gigante', volta: 'Voltando pra boutique com a bolsa!', solto: 'O {c} foi entregue à segurança do shopping', pegou: 'Agora é voltar, que a boutique está cheia...', retry: 'volta pra entrada do shopping',
      alert: ['"Minha bolsa!" Levaram na fila do embrulho!', 'O pilantra correu entre os presentes com a bolsa dela!'],
      escape: ['A fila do Papai Noel fechou o corredor inteiro!', 'Bolsa recuperada! E a boutique vendeu até a vitrine!'],
      porteiros: 'Os clientes aplaudiram com as mãos cheias de sacola!', caught: 'Sumiu atrás da árvore gigante! Ela tenta de novo!', forkLeft: 'Esquerda? Era a fila da troca de presentes! Perdeu uns metros!',
      ev: { onda: ['Anunciaram desconto no alto-falante! A multidão veio toda de uma vez!'], balHer: ['A multidão empurrou a Rosângela pra fila do embrulho!'], balHim: ['O ladrão foi levado pela fila do Papai Noel!'] } },
    91: { de: 'Portaria do parque', fim: 'Mirante do nascer do sol', volta: 'Descendo a trilha com a bolsa!', solto: 'O {c} foi entregue ao guarda-parque', pegou: 'Agora é descer com o sol nascendo...', retry: 'volta pra portaria do parque',
      alert: ['"Minha bolsa!" Levaram no escuro, antes do primeiro degrau!', 'O espertinho subiu a trilha no escuro com a bolsa dela!'],
      escape: ['Os trilheiros acenderam as lanternas na cara do ladrão!', 'Bolsa recuperada! E bem na hora de o sol nascer!'],
      porteiros: 'Os trilheiros bateram palma de luva!', caught: 'Sumiu na nuvem baixa! Ela tenta de novo!', forkLeft: 'Esquerda? Era a trilha dos macacos! Perdeu uns metros!',
      ev: { escada: ['Degraus de pedra no escuro! Um de cada vez, sem parar!'], fork3Ok: ['Trilha certa! Lá está ele, perto do mirante!'], fork3Bad: ['Trilha errada! Era só um macaco-prego com uma banana!'] } },
    92: { de: 'Largada na Paulista', fim: 'Linha de chegada', volta: 'Voltando pela Paulista com a bolsa!', solto: 'O {c} foi entregue à organização da corrida', pegou: 'Agora é voltar com São Paulo inteira olhando...', retry: 'volta pra largada na Paulista',
      alert: ['"Minha bolsa!" Levaram bem no tiro de largada!', 'O mão-leve atravessa São Paulo inteira com a bolsa dela!'],
      escape: ['A cidade inteira fechou a rua na frente do ladrão!', 'Bolsa recuperada! São Paulo grita o nome da Rosângela!'],
      porteiros: 'São Paulo inteira aplaudiu das janelas!', caught: 'Sumiu na multidão da chegada! Ela tenta de novo!', forkLeft: 'Esquerda? Era o desvio da obra! Perdeu uns metros!',
      ev: { onda: ['Onda de torcedores! A avenida inteira veio junto!'], balHer: ['A multidão empurrou a Rosângela e ela perdeu terreno!'], balHim: ['O ladrão foi engolido pela torcida!'], escada: ['Escadaria do viaduto! Último fôlego da cidade!'], derruba: ['Caiu um copo da bandeja! A avenida ficou mais molhada!'], caioSegura: ['O Caio pegou o copo no ar! Nem uma gota!', 'Copo salvo! O Caio corre, segura e ainda acena!'] } },
    93: { de: "Largo sem bonde", fim: "Alto da ladeira", volta: "Descendo Alfama com a bolsa!", solto: "O {c} foi entregue às vizinhas da janela", pegou: "Agora é descer a ladeira de pedra...", retry: "volta pro começo (Largo sem bonde)",
      alert: ["\"Minha bolsa!\" Levaram entre um varal e outro!", "O gatuno subiu a ladeira com a bolsa dela!"], escape: ["Uma vizinha puxou o varal e o ladrão ficou preso nas meias!", "Bolsa recuperada! Alfama bateu panela da janela!"],
      porteiros: "As vizinhas aplaudiram das janelas!", caught: "Sumiu num beco de Alfama! Ela tenta de novo!", forkLeft: "Esquerda? Era um beco sem saída com um gato! Perdeu uns metros!",
      ev: {"escada": ["Ladeira de pedra polida! Devagar que escorrega!"], "fork3Ok": ["Beco certo! Lá está ele, enrolado num varal!"], "fork3Bad": ["Beco errado! Só tinha uma sardinha assando!"]} },
    94: { de: "Arco da praça", fim: "Fim da rua dos cafés", volta: "Voltando pela rua dos cafés com a bolsa!", solto: "O {c} foi entregue ao guia da excursão", pegou: "Agora é atravessar a praça sem perder o pastel...", retry: "volta pro começo (Arco da praça)",
      alert: ["\"Minha bolsa!\" Levaram enquanto ela perguntava da canela!", "O meliante atravessou a praça com a bolsa dela!"], escape: ["Um turista abriu o mapa bem na cara do ladrão!", "Bolsa recuperada! A praça pediu mais uma rodada de pastel!"],
      porteiros: "Os garçons aplaudiram com as bandejas!", caught: "Sumiu no meio da excursão! Ela tenta de novo!", forkLeft: "Esquerda? Era a fila do banheiro! Perdeu uns metros!",
      ev: {"onda": ["Desceu uma excursão inteira do ônibus! Segura!"], "balHer": ["A excursão levou a Rosângela até o ponto turístico seguinte!"], "balHim": ["O ladrão saiu em quarenta fotos de turista!"], "derruba": ["Lá se foi um pastel! Os pombos agradecem!"], "caioSegura": ["O Caio pegou o pastel no ar! E comeu!", "Pastel salvo! O Caio diz que é prova do crime!"]} },
    95: { de: "Porta da taberna", fim: "Fim da rua dos fados", volta: "Voltando na ponta dos pés com a bolsa!", solto: "O {c} foi entregue ao dono da taberna", pegou: "Agora é voltar antes do próximo fado...", retry: "volta pro começo (Porta da taberna)",
      alert: ["\"Minha bolsa!\" Levaram bem na nota mais triste!", "O larápio saiu da taberna com a bolsa dela!"], escape: ["O guitarrista esticou o pé sem errar uma nota!", "Bolsa recuperada! A casa pediu bis!"],
      porteiros: "A rua inteira aplaudiu baixinho!", caught: "Sumiu entre duas tabernas! Ela tenta de novo!", forkLeft: "Esquerda? Era o camarim da fadista! Perdeu uns metros!",
      ev: {"shhHer": ["O salto bateu na calçada! A taberna inteira fez \"shhh\"!"], "shhHim": ["O ladrão espirrou no meio do fado! Que vergonha!"]} },
    96: { de: "Bilheteria", fim: "Plataforma 3", volta: "Voltando pela plataforma com a bolsa!", solto: "O {c} foi entregue à chefe da estação", pegou: "Agora é voltar antes do apito...", retry: "volta pro começo (Bilheteria)",
      alert: ["\"Minha bolsa!\" Levaram na fila do bilhete!", "O pilantra pulou a catraca com a bolsa dela!"], escape: ["A chefe da estação fechou a porta na cara do ladrão!", "Bolsa recuperada! O trem apitou de alegria!"],
      porteiros: "Os passageiros aplaudiram da janela do trem!", caught: "Sumiu entre dois vagões! Ela tenta de novo!", forkLeft: "Esquerda? Era o trem de carga! Perdeu uns metros!",
      ev: {"granizo": ["O trem apitou e o bagageiro abriu! Chove mala!"], "pedradaHer": ["Uma mala acertou a Rosângela! E pesava, viu?"], "pedradaHim": ["O ladrão levou uma mala de rodinha na testa!"]} },
    97: { de: "Portão do bosque", fim: "Terraço do palácio", volta: "Descendo do palácio com a bolsa!", solto: "O {c} foi entregue ao guarda do palácio", pegou: "Agora é descer enquanto dá para ver o degrau...", retry: "volta pro começo (Portão do bosque)",
      alert: ["\"Minha bolsa!\" Levaram e a neblina fechou!", "O espertinho subiu para o palácio com a bolsa dela!"], escape: ["A noiva perdida jogou o buquê e acertou o ladrão!", "Bolsa recuperada! Os convidados jogaram arroz!"],
      porteiros: "Os convidados do casamento aplaudiram!", caught: "Sumiu na neblina! Ela tenta de novo!", forkLeft: "Esquerda? Era o jardim do labirinto! Perdeu uns metros!",
      ev: {"shhHer": ["Craque! Um galho entregou a Rosângela!"], "shhHim": ["Craque! O ladrão pisou num galho e gritou de susto!"], "escada": ["Escadaria do palácio! Quem fez isso não tinha pressa!"]} },
    98: { de: "Portão do farol", fim: "Beira do penhasco", volta: "Voltando contra o vento com a bolsa!", solto: "O {c} foi entregue à faroleira", pegou: "Agora é voltar segurando a bolsa e o cabelo...", retry: "volta pro começo (Portão do farol)",
      alert: ["\"Minha bolsa!\" Não foi o vento, foi ladrão mesmo!", "O mão-leve correu para o penhasco com a bolsa dela!"], escape: ["O vento virou o guarda-chuva do ladrão e ele parou no ar!", "Bolsa recuperada! A faroleira piscou o farol três vezes!"],
      porteiros: "Os turistas aplaudiram com uma mão, a outra segurava o chapéu!", caught: "Sumiu atrás do farol! Ela tenta de novo!", forkLeft: "Esquerda? Era o mirante sem corrimão! Perdeu uns metros!",
      ev: {"onda": ["Lá vem a rajada do Atlântico! Segura no que der!"], "balHer": ["O vento virou a Rosângela de lado!"], "balHim": ["O ladrão virou pipa por três segundos!"]} },
    99: { de: "Baía dos pescadores", fim: "Farol listrado", volta: "Pedalando de volta com a bolsa!", solto: "O {c} foi entregue aos pescadores", pegou: "Agora é voltar pela beira do mar...", retry: "volta pro começo (Baía dos pescadores)",
      alert: ["\"Minha bolsa!\" Levaram na hora do sorvete!", "O gatuno saiu pela ciclovia com a bolsa dela!"], escape: ["O surfista largou a prancha no caminho do ladrão!", "Bolsa recuperada! Os pescadores buzinaram os barcos!"],
      porteiros: "A praia inteira aplaudiu de canga!", caught: "Sumiu atrás das palmeiras! Ela tenta de novo!", forkLeft: "Esquerda? Era a rampa dos barcos! Molhou o pé e perdeu uns metros!",
      ev: {"bikeHer": ["Bicicleta livre! A Rosângela disparou pela baía!"], "bikeHim": ["O ladrão pegou uma bicicleta! Com cestinha!"], "fork3Ok": ["Caminho certo! Lá está ele, fugindo de uma gaivota!"], "fork3Bad": ["Caminho errado! Era a fila do sorvete!"]} },
    100: { de: "Cais do barco", fim: "Coreto do baile", volta: "Voltando pelo baile com a bolsa!", solto: "O {c} foi entregue ao marinheiro dançarino", pegou: "Agora é voltar sem perder o passo...", retry: "volta pro começo (Cais do barco)",
      alert: ["\"Minha bolsa!\" Levaram no meio da rodada!", "O meliante furou a roda com a bolsa dela!"], escape: ["A roda fechou e o ladrão teve que dançar!", "Bolsa recuperada! A concertina tocou o hino da bolsa!"],
      porteiros: "O baile inteiro rodou de alegria!", caught: "Sumiu entre as barracas! Ela tenta de novo!", forkLeft: "Esquerda? Era a barraca do beijo! Perdeu uns metros!",
      ev: {"compasso": ["No passo certinho! O baile abriu a roda!"], "atravessou": ["Pisou no pé de um marinheiro! Perdeu o passo!"], "fork3Ok": ["Caminho certo! Lá está ele, tonto de tanto rodar!"], "fork3Bad": ["Caminho errado! Puxaram a Rosângela pra uma quadrilha!"]} },
    101: { de: "Primeira banca", fim: "Escadaria da igreja", volta: "Voltando entre as bancas com a bolsa!", solto: "O {c} foi entregue ao antiquário, com etiqueta de preço", pegou: "Agora é voltar sem quebrar nada...", retry: "volta pro começo (Primeira banca)",
      alert: ["\"Minha bolsa!\" Já estavam pondo preço nela!", "O larápio correu entre as bancas com a bolsa dela!"], escape: ["O antiquário soltou um tapete e o ladrão enrolou!", "Bolsa recuperada! E sem pagar nada por ela!"],
      porteiros: "Os feirantes aplaudiram e já ofereceram desconto!", caught: "Sumiu atrás de um armário! Ela tenta de novo!", forkLeft: "Esquerda? Era a banca que só vende um pé de sapato! Perdeu uns metros!",
      ev: {"granizo": ["A prateleira cedeu! Chove relíquia!"], "pedradaHer": ["Um vaso na cabeça da Rosângela! Era falso, ainda bem!"], "pedradaHim": ["O ladrão ganhou um abajur de chapéu!"], "derruba": ["Quebrou uma relíquia! Quem quebra, paga... o Caio!"], "caioSegura": ["O Caio pegou a relíquia no ar! E perguntou o preço!"]} },
    102: { de: "Jardim da torre", fim: "O último bonde", volta: "Voltando de bonde com a bolsa!", solto: "O {c} foi entregue ao condutor, que chorou de alegria", pegou: "Agora é voltar antes que o bonde saia...", retry: "volta pro começo (Jardim da torre)",
      alert: ["\"Minha bolsa!\" Levaram e pularam no bonde!", "O pilantra corre pelos trilhos com a bolsa dela!"], escape: ["O condutor puxou a alavanca e o bonde parou na frente do ladrão!", "Bolsa recuperada! Todos os bondes tocaram o sino!"],
      porteiros: "Lisboa inteira tocou o sino!", caught: "Sumiu atrás da torre! Ela tenta de novo!", forkLeft: "Esquerda? Era a fila do pastel, e ninguém fura essa fila! Perdeu uns metros!",
      ev: {"onda": ["Bonde desgovernado! Sai do trilho!"], "balHer": ["O bonde passou raspando na Rosângela!"], "balHim": ["O ladrão quase virou passageiro!"], "escada": ["A escada do monumento! Último fôlego do caso!"], "derruba": ["Caiu um café! O Caio pediu um minuto de silêncio!"], "caioSegura": ["O Caio salvou o café! Prioridades!"]} },
    103: { de: "Primeira cadeira", fim: "Passeio da praia", volta: "Voltando pela areia com a bolsa!", solto: "O {c} foi entregue à salva-vidas", pegou: "Agora é voltar antes que o sorvete vire suco...", retry: "volta pro começo (Primeira cadeira)",
      alert: ["\"Minha bolsa!\" Levaram enquanto ela procurava o mar!", "O espertinho atravessou a praia seca com a bolsa dela!"], escape: ["A salva-vidas jogou a boia e laçou o ladrão!", "Bolsa recuperada! A praia aplaudiu de pé, porque não dava para nadar!"],
      porteiros: "Os banhistas aplaudiram com os chinelos!", caught: "Sumiu atrás das cabines! Ela tenta de novo!", forkLeft: "Esquerda? Era a fila do chuveiro! Perdeu uns metros!",
      ev: {"onda": ["Alguém gritou \"achei o mar!\" e a praia inteira correu!"], "balHer": ["Levaram a Rosângela junto na corrida atrás do mar!"], "balHim": ["O ladrão foi parar no colo de um banhista!"], "derruba": ["Lá se foi um sorvete! A areia agradece!"], "caioSegura": ["O Caio pegou o sorvete no ar! E ele pingou na camisa!", "Sorvete salvo! O Caio já deu uma provadinha!"]} },
    104: { de: "Portão do forte", fim: "Alto da muralha", volta: "Descendo a muralha com a bolsa!", solto: "O {c} foi entregue à guia do forte", pegou: "Agora é descer sem levar balde na cabeça...", retry: "volta pro começo (Portão do forte)",
      alert: ["\"Minha bolsa!\" Levaram na hora da foto com o canhão!", "O mão-leve subiu a muralha com a bolsa dela!"], escape: ["O pescador esticou a vara e pescou o ladrão!", "Bolsa recuperada! O forte içou a bandeirinha!"],
      porteiros: "Os guias aplaudiram do alto da muralha!", caught: "Sumiu numa guarita! Ela tenta de novo!", forkLeft: "Esquerda? Era o depósito de baldes! Perdeu uns metros!",
      ev: {"granizo": ["Abriram o depósito lá em cima! Chove balde!"], "pedradaHer": ["Um balde encaixou certinho na cabeça da Rosângela!"], "pedradaHim": ["O ladrão ganhou um chapéu de plástico!"], "escada": ["Escadaria do forte! Cada degrau tem trezentos anos!"]} },
    105: { de: "Palanque", fim: "Fim da praia", volta: "Voltando no gingado com a bolsa!", solto: "O {c} foi entregue aos juízes", pegou: "Agora é voltar sem perder o ritmo...", retry: "volta pro começo (Palanque)",
      alert: ["\"Minha bolsa!\" Levaram no meio da pose!", "O gatuno saiu surfando na areia com a bolsa dela!"], escape: ["Um surfista abriu a prancha e fechou o caminho!", "Bolsa recuperada! Nota dez da banca!"],
      porteiros: "Os juízes levantaram nota dez!", caught: "Sumiu atrás das pranchas! Ela tenta de novo!", forkLeft: "Esquerda? Era a sala de secar cabelo! Perdeu uns metros!",
      ev: {"compasso": ["Entrou no gingado! A praia bate palma junto!"], "atravessou": ["Perdeu a onda imaginária! Recomeça o gingado!"]} },
    106: { de: "Passarela", fim: "Última duna", volta: "Voltando contra o vento com a bolsa!", solto: "O {c} foi entregue ao pessoal da pipa", pegou: "Agora é voltar com o vento na cara...", retry: "volta pro começo (Passarela)",
      alert: ["\"Minha bolsa!\" O vento distraiu e o ladrão levou!", "O meliante subiu a duna com a bolsa dela!"], escape: ["Uma pipa enrolou o ladrão da cabeça aos pés!", "Bolsa recuperada! O vento assobiou de alegria!"],
      porteiros: "O pessoal da pipa aplaudiu lá de cima!", caught: "Sumiu numa nuvem de areia! Ela tenta de novo!", forkLeft: "Esquerda? Era a duna errada! Perdeu uns metros!",
      ev: {"bikeHer": ["Bicicleta sem dono na duna! A Rosângela pedalou a favor do vento!"], "bikeHim": ["O ladrão pegou a bicicleta e o vento pegou o ladrão!"], "onda": ["Lá vem rajada! Segura o chapéu, a canga e o Caio!"], "balHer": ["A rajada fez a Rosângela dar meia-volta!"], "balHim": ["O ladrão foi parar em cima de uma pipa!"], "bike": ["Bicicleta sem ciclista! E com campainha!"]} },
    107: { de: "Primeira parada", fim: "Falésia", volta: "Voltando pelo trilho com a bolsa!", solto: "O {c} foi entregue ao maquinista", pegou: "Agora é voltar antes do próximo apito...", retry: "volta pro começo (Primeira parada)",
      alert: ["\"Minha bolsa!\" Levaram na plataforma da praia!", "O larápio pulou no último vagão com a bolsa dela!"], escape: ["O vendedor soltou a caixa de bolinhos e o ladrão escorregou no açúcar!", "Bolsa recuperada! O trenzinho apitou três vezes!"],
      porteiros: "Os passageiros acenaram do trenzinho!", caught: "Sumiu entre as cabanas! Ela tenta de novo!", forkLeft: "Esquerda? Era o estacionamento do trenzinho! Perdeu uns metros!",
      ev: {"onda": ["Piuí! O trenzinho passou lotado e atrasado!"], "balHer": ["A Rosângela pegou carona sem querer!"], "balHim": ["O ladrão ficou preso na porta do vagão!"]} },
    108: { de: "Entrada do porto", fim: "Fim do cais", volta: "Voltando entre as caixas de peixe!", solto: "O {c} foi entregue à peixeira", pegou: "Agora é voltar sem virar almoço de gato...", retry: "volta pro começo (Entrada do porto)",
      alert: ["\"Minha bolsa!\" Levaram na pesagem do peixe!", "O pilantra pulou as redes com a bolsa dela!"], escape: ["A peixeira acertou o ladrão com um robalo!", "Bolsa recuperada! O porto bateu caixa!"],
      porteiros: "As peixeiras gritaram o nome dela, bem alto!", caught: "Sumiu atrás dos barcos! Ela tenta de novo!", forkLeft: "Esquerda? Era a câmara de gelo! Perdeu uns metros!",
      ev: {"granizo": ["Os peixes perderam o caminho de casa! Chove sardinha!"], "pedradaHer": ["Uma sardinha entrou no lenço da Rosângela!"], "pedradaHim": ["O ladrão levou uma sardinhada na orelha!"]} },
    109: { de: "Começo da trilha", fim: "Mirante da serra", volta: "Descendo a serra com a bolsa!", solto: "O {c} foi entregue ao monitor do caiaque", pegou: "Agora é descer sem pisar em galho...", retry: "volta pro começo (Começo da trilha)",
      alert: ["\"Minha bolsa!\", ela gritou... bem baixinho!", "O espertinho subiu a trilha com a bolsa dela!"], escape: ["Uma cabra curiosa barrou o ladrão!", "Bolsa recuperada! A serra inteira cochichou parabéns!"],
      porteiros: "Os trilheiros aplaudiram com luva de lã!", caught: "Sumiu atrás de um pinheiro! Ela tenta de novo!", forkLeft: "Esquerda? Era a trilha do Guia Sem Bússola! Perdeu uns metros!",
      ev: {"shhHer": ["A Rosângela pisou numa pinha! O pássaro fez cara feia!"], "shhHim": ["O ladrão pisou num galho seco! A serra inteira ouviu!"], "escada": ["A trilha empinou! Sobe, sobe, sobe!"]} },
    110: { de: "Cais dos barcos", fim: "Palco do show", volta: "Voltando pelo cais com a bolsa!", solto: "O {c} foi entregue à bióloga", pegou: "Agora é voltar no ritmo da marimba...", retry: "volta pro começo (Cais dos barcos)",
      alert: ["\"Minha bolsa!\" Levaram na hora dos aplausos!", "O mão-leve pulou de barco em barco com a bolsa dela!"], escape: ["A sardinha de óculos escuros passou a rasteira!", "Bolsa recuperada! A plateia pediu bis!"],
      porteiros: "A plateia jogou flores e uma sardinha!", caught: "Sumiu dentro de um barco pintado! Ela tenta de novo!", forkLeft: "Esquerda? Era o camarim da sardinha! Perdeu uns metros!",
      ev: {"bikeHer": ["Bicicleta livre no cais! A Rosângela foi, com golfinho inflável e tudo!"], "bikeHim": ["O ladrão pedalou até a corda do barco!"], "compasso": ["No compasso da marimba! O cais inteiro dança!"], "atravessou": ["Desafinou o passo! Recomeça a marimba!"], "bike": ["Bicicleta no cais! Com um golfinho inflável na garupa!"]} },
    111: { de: "Primeira torre", fim: "Ruínas na areia", volta: "Voltando entre as torres com a bolsa!", solto: "O {c} foi entregue ao arqueólogo", pegou: "Agora é voltar sem derrubar nada...", retry: "volta pro começo (Primeira torre)",
      alert: ["\"Minha bolsa!\" Levaram na inauguração da torre!", "O gatuno passou pela ponte levadiça com a bolsa dela!"], escape: ["A escultora fechou o portão de areia no ladrão!", "Bolsa recuperada! O condomínio aprovou por unanimidade!"],
      porteiros: "Os síndicos dos castelos aplaudiram!", caught: "Sumiu num labirinto de areia! Ela tenta de novo!", forkLeft: "Esquerda? Era o fosso! Perdeu uns metros!",
      ev: {"granizo": ["Rachou a torre maior! Chove areia!"], "pedradaHer": ["Meia torre caiu no capacete da Rosângela!"], "pedradaHim": ["O ladrão virou escultura por três segundos!"], "derruba": ["Lá se foi uma maquete! O arquiteto chorou!"], "caioSegura": ["O Caio segurou a maquete! E sentou em outra!", "Maquete salva! O Caio já se mudou para ela!"]} },
    112: { de: "Estação do teleférico", fim: "A última garrafa", volta: "Voltando pelo cais com a bolsa!", solto: "O {c} foi entregue à equipe do aquário", pegou: "Agora é voltar antes que a garrafa abra...", retry: "volta pro começo (Estação do teleférico)",
      alert: ["\"Minha bolsa!\" Levaram na hora de tirar a rolha!", "O meliante subiu a rampa com a bolsa dela!"], escape: ["Uma onda recém-solta derrubou o ladrão, com gosto!", "Bolsa recuperada! O mar mandou um \"chuá\" de obrigado!"],
      porteiros: "O aquário inteiro bateu nadadeira!", caught: "Sumiu atrás das garrafas! Ela tenta de novo!", forkLeft: "Esquerda? Era a sala das rolhas! Perdeu uns metros!",
      ev: {"onda": ["Estourou uma rolha! Onda solta no cais!"], "balHer": ["A onda passou por cima e penteou a Rosângela!"], "balHim": ["A onda reconheceu o ladrão e foi atrás dele!"], "escada": ["Rampa do teleférico! Ladeira molhada!"], "derruba": ["Lá se foi um café! A onda bebeu!"], "caioSegura": ["O Caio salvou o café! E perdeu o sapato!", "Café salvo! O Caio está encharcado e sorrindo!"]} },
    113: { de: "Porta da livraria", fim: "Alto do largo", volta: "Descendo o Chiado com a bolsa!", solto: "O {c} foi entregue ao engraxate", pegou: "Agora é descer sem borrar as pegadas...", retry: "volta pro começo (Porta da livraria)",
      alert: ["\"Minha bolsa!\" Levaram na página mais interessante!", "O larápio subiu a rua com a bolsa dela!"], escape: ["A florista abriu o guarda-chuva na cara do ladrão!", "Bolsa recuperada! O café serviu uma rodada de aplausos!"],
      porteiros: "Os garçons do café levantaram as xícaras!", caught: "Sumiu entre duas estantes! Ela tenta de novo!", forkLeft: "Esquerda? Era a seção de autoajuda! Perdeu uns metros!",
      ev: {"escada": ["Rua empinada do Chiado! Fôlego de personagem principal!"], "fork3Ok": ["Rua certa! A tinta ainda está fresca!"], "fork3Bad": ["Rua errada! Era só um pintor de parede!"]} },
    114: { de: "Balcão de empréstimo", fim: "Última estante", volta: "Voltando na ponta da pantufa!", solto: "O {c} foi entregue à leitora", pegou: "Agora é voltar antes do próximo \"shhh\"...", retry: "volta pro começo (Balcão de empréstimo)",
      alert: ["\"Minha bolsa!\", escreveu ela num bilhete!", "O pilantra sumiu entre as estantes com a bolsa dela!"], escape: ["A leitora ergueu um dedo e o ladrão congelou!", "Bolsa recuperada! A sala inteira sorriu em silêncio!"],
      porteiros: "Os leitores aplaudiram virando as páginas!", caught: "Sumiu na letra M! Ela tenta de novo!", forkLeft: "Esquerda? Era o depósito de dicionários! Perdeu uns metros!",
      ev: {"shhHer": ["A cadeira rangeu! Quatrocentas cabeças viraram para a Rosângela!"], "shhHim": ["O ladrão derrubou um dicionário! De A a Z!"]} },
    115: { de: "Escadaria do jardim", fim: "Salão do baile", volta: "Voltando no passo do minueto!", solto: "O {c} foi entregue ao mestre do baile", pegou: "Agora é voltar dançando...", retry: "volta pro começo (Escadaria do jardim)",
      alert: ["\"Minha bolsa!\" Levaram na hora da reverência!", "O espertinho atravessou o salão com a bolsa dela!"], escape: ["O violinista esticou o arco e o ladrão tropeçou!", "Bolsa recuperada! O salão pediu mais uma valsa!"],
      porteiros: "Os convidados aplaudiram de luva!", caught: "Sumiu atrás de uma cortina! Ela tenta de novo!", forkLeft: "Esquerda? Era o armário das perucas! Perdeu uns metros!",
      ev: {"compasso": ["Um, dois, três! O salão inteiro no compasso dela!"], "atravessou": ["Pisou na cauda da condessa! Recomeça o minueto!"]} },
    116: { de: "Porta do palácio", fim: "Estante de cima", volta: "Voltando de meia pelo mármore!", solto: "O {c} foi entregue ao guarda", pegou: "Agora é voltar sem acordar ninguém...", retry: "volta pro começo (Porta do palácio)",
      alert: ["\"Minha bolsa!\", ela sussurrou para o guarda!", "O mão-leve subiu a escada de rodas com a bolsa dela!"], escape: ["Um morcego pousou no nariz do ladrão!", "Bolsa recuperada! Os morcegos bateram asa baixinho!"],
      porteiros: "Os morcegos aplaudiram de cabeça para baixo!", caught: "Sumiu atrás de um globo! Ela tenta de novo!", forkLeft: "Esquerda? Era a sala do encerador! Perdeu uns metros!",
      ev: {"shhHer": ["A meia escorregou no mármore! Um morcego abriu um olho!"], "shhHim": ["O ladrão derrubou o molho de chaves! Que barulheira!"], "escada": ["Escada da estante! Dois andares de livro!"]} },
    117: { de: "Porta da vila", fim: "Torre do castelo", volta: "Voltando pela muralha com a bolsa!", solto: "O {c} foi entregue à livreira", pegou: "Agora é voltar antes da próxima pilha...", retry: "volta pro começo (Porta da vila)",
      alert: ["\"Minha bolsa!\" Levaram entre o prefácio e o capítulo um!", "O gatuno correu pela muralha com a bolsa dela!"], escape: ["Uma enciclopédia completa caiu no ladrão, volume por volume!", "Bolsa recuperada! O arauto tocou a corneta, enfim na hora!"],
      porteiros: "A vila aplaudiu das janelas floridas!", caught: "Sumiu atrás de uma pilha! Ela tenta de novo!", forkLeft: "Esquerda? Era a prateleira de contas a pagar! Perdeu uns metros!",
      ev: {"granizo": ["Desabou a pilha da muralha! Chove livro!"], "pedradaHer": ["Um romance de setecentas páginas acertou a Rosângela!"], "pedradaHim": ["O ladrão levou um dicionário na testa! Aprendeu a palavra \"ai\"!"]} },
    118: { de: "Cais de Peniche", fim: "Pedras empilhadas", volta: "Voltando contra o vento com a bolsa!", solto: "O {c} foi entregue ao pescador", pegou: "Agora é voltar segurando as páginas...", retry: "volta pro começo (Cais de Peniche)",
      alert: ["\"Minha bolsa!\" Levaram na virada da página!", "O meliante correu pelas pedras com a bolsa dela!"], escape: ["A rendeira jogou a renda e enrolou o ladrão!", "Bolsa recuperada! As gaivotas gritaram o final!"],
      porteiros: "Os pescadores acenaram com as páginas pescadas!", caught: "Sumiu entre as pedras! Ela tenta de novo!", forkLeft: "Esquerda? Era a caixa de cartas perdidas! Perdeu uns metros!",
      ev: {"onda": ["Voou o capítulo inteiro! Segura essa página!"], "balHer": ["Uma folha grudou no rosto da Rosângela! Ela leu e gostou!"], "balHim": ["O ladrão foi embrulhado para presente!"]} },
    119: { de: "Areia dos barcos", fim: "Farol da falésia", volta: "Descendo a falésia com a bolsa!", solto: "O {c} foi entregue ao fotógrafo", pegou: "Agora é descer antes da próxima dobra...", retry: "volta pro começo (Areia dos barcos)",
      alert: ["\"Minha bolsa!\" Levaram na hora da foto!", "O larápio subiu a falésia com a bolsa dela!"], escape: ["Sete saias rodaram ao mesmo tempo e o ladrão ficou tonto!", "Bolsa recuperada! O farol piscou para ela!"],
      porteiros: "As vendedoras rodaram as sete saias!", caught: "Sumiu numa dobra da onda! Ela tenta de novo!", forkLeft: "Esquerda? Era a fila da selfie! Perdeu uns metros!",
      ev: {"onda": ["Dobrou lá em cima! Onda de papel descendo!"], "balHer": ["A onda dobrou a Rosângela em forma de barquinho!"], "balHim": ["O ladrão virou aviãozinho!"], "escada": ["Ladeira da falésia! De tamanco é mais bonito!"]} },
    120: { de: "Ponte levadiça", fim: "Torre redonda", volta: "Descendo a torre com a bolsa!", solto: "O {c} foi entregue à cavaleira", pegou: "Agora é descer sem virar suco...", retry: "volta pro começo (Ponte levadiça)",
      alert: ["\"Minha bolsa!\" Levaram na hora do enigma!", "O pilantra subiu a torre com a bolsa dela!"], escape: ["O bobo da corte trocou a placa do labirinto!", "Bolsa recuperada! A cavaleira ergueu a xícara!"],
      porteiros: "A corte aplaudiu com armadura e tudo!", caught: "Sumiu no labirinto! Ela tenta de novo!", forkLeft: "Esquerda? Era o labirinto! Perdeu uns metros!",
      ev: {"granizo": ["As laranjeiras acordaram! Chove laranja!"], "pedradaHer": ["Tóin! Laranja no elmo da Rosângela!"], "pedradaHim": ["O ladrão virou alvo de suco!"], "escada": ["Escada em caracol! Tonteira medieval!"]} },
    121: { de: "Primeira barraca", fim: "Mirante do jardim", volta: "Voltando pela feira com a bolsa!", solto: "A {c} foi entregue ao livreiro", pegou: "Agora é voltar antes do próximo desconto...", retry: "volta pro começo (Primeira barraca)",
      alert: ["\"Minha bolsa!\" Levaram na fila do autógrafo!", "O espertinho furou a fila com a bolsa dela!"], escape: ["A avó leitora fechou o livro no dedo do ladrão!", "Bolsa recuperada! A feira deu desconto para comemorar!"],
      porteiros: "Os livreiros aplaudiram batendo capa com capa!", caught: "Sumiu atrás de uma barraca! Ela tenta de novo!", forkLeft: "Esquerda? Era a fila do banheiro! Perdeu uns metros!",
      ev: {"onda": ["\"TUDO PELA METADE!\" E a feira inteira correu!"], "balHer": ["A multidão levou a Rosângela até a seção de culinária!"], "balHim": ["O ladrão foi levado e saiu com três romances!"], "derruba": ["Lá se foi um bolo! As formigas agradecem!"], "caioSegura": ["O Caio salvou o bolo! Quase inteiro!", "Bolo salvo! O Caio diz que as migalhas são prova!"]} },
    122: { de: "Beira do rio", fim: "O último trem", volta: "Voltando pela plataforma com a bolsa!", solto: "A {c} foi entregue à maquinista", pegou: "Agora é voltar antes da próxima correção...", retry: "volta pro começo (Beira do rio)",
      alert: ["\"Minha bolsa!\" Levaram entre o parágrafo e a vírgula!", "O mão-leve pulou no trem com a bolsa dela!"], escape: ["O livro fechou de repente e prendeu o ladrão!", "Bolsa recuperada! Fim. Quer dizer, continua!"],
      porteiros: "Os passageiros aplaudiram do último trem!", caught: "Sumiu numa nota de rodapé! Ela tenta de novo!", forkLeft: "Esquerda? Era o vagão dos rascunhos! Perdeu uns metros!",
      ev: {"bikeHer": ["Bicicleta livre na estação! A Rosângela pedalou entre os dicionários!"], "bikeHim": ["O ladrão pegou uma bicicleta sem freio e sem vírgula!"], "shhHer": ["A Rosângela suspirou alto! A Dona Errata riscou o suspiro!"], "shhHim": ["O ladrão disse \"menas\"! A Dona Errata quase desmaiou!"], "bike": ["Bicicleta no cais! Carregada de dicionários!"]} },
    123: { de: "Entrada do museu", fim: "Painel da cidade", volta: "Voltando pelos corredores com a bolsa!", solto: "O {c} foi entregue à vigia do museu", pegou: "Agora é voltar sem espirrar perto da vitrine...", retry: "volta pro começo (Entrada do museu)",
      alert: ["\"Minha bolsa!\" Levaram enquanto ela lia a plaquinha!", "O meliante correu pelo museu com a bolsa dela!"], escape: ["A restauradora passou cola no chão e o ladrão ficou!", "Bolsa recuperada! O audioguia narrou tudo em três línguas!"],
      porteiros: "As vigias aplaudiram de luva, sem fazer barulho!", caught: "Sumiu atrás de um painel! Ela tenta de novo!", forkLeft: "Esquerda? Era a lojinha do museu! Perdeu uns metros!",
      ev: {"shhHer": ["O tênis da Rosângela cantou no piso encerado!"], "shhHim": ["O ladrão derrubou a plaquinha de \"não toque\"!"]} },
    124: { de: "Primeira catraca", fim: "Fim da linha", volta: "Voltando pela plataforma com a bolsa!", solto: "O {c} foi entregue à segurança da estação", pegou: "Agora é voltar antes do próximo trem...", retry: "volta pro começo (Primeira catraca)",
      alert: ["\"Minha bolsa!\" Levaram quando a porta apitou!", "O meliante pulou a catraca com a bolsa dela!"], escape: ["A maquinista fechou a porta na hora certa!", "Bolsa recuperada! O vagão inteiro bateu palma!"],
      porteiros: "Os passageiros aplaudiram, sem saber em que estação!", caught: "Sumiu na baldeação! Ela tenta de novo!", forkLeft: "Esquerda? Era a saída para a rua errada! Perdeu uns metros!",
      ev: {"onda": ["Chegou trem! Desceu todo mundo de uma vez!"], "balHer": ["A multidão levou a Rosângela até a outra plataforma!"], "balHim": ["O ladrão foi carregado para dentro do vagão!"]} },
    125: { de: "Pé da escadinha", fim: "Largo das janelas", volta: "Descendo no ritmo com a bolsa!", solto: "A {c} foi entregue às vizinhas", pegou: "Agora é descer sem perder o compasso...", retry: "volta pro começo (Pé da escadinha)",
      alert: ["\"Minha bolsa!\" Levaram bem no refrão!", "O meliante passou por baixo do lençol com a bolsa dela!"], escape: ["A vizinha soltou o varal e embrulhou o ladrão!", "Bolsa recuperada! Teve bis em todas as janelas!"],
      porteiros: "As vizinhas aplaudiram das janelas!", caught: "Sumiu entre os lençóis! Ela tenta de novo!", forkLeft: "Esquerda? Era um beco com roupa molhada! Perdeu uns metros!",
      ev: {"compasso": ["Entrou no compasso! As janelas batem palma junto!"], "atravessou": ["Tropeçou na bacia e perdeu o refrão! Recomeça!"], "escada": ["Escadinha da Mouraria! Sobe cantando!"]} },
    126: { de: "Início da ladeira", fim: "Alto do mirante", volta: "Descendo a ladeira com a bolsa!", solto: "O {c} foi entregue à moça do suco", pegou: "Agora é descer sem estragar a foto de ninguém...", retry: "volta pro começo (Início da ladeira)",
      alert: ["\"Minha bolsa!\" Levaram na hora do \"xis\"!", "O meliante atravessou a foto do grupo com a bolsa dela!"], escape: ["O flash disparou e o ladrão correu para o lado errado!", "Bolsa recuperada! Agora sim, foto do grupo!"],
      porteiros: "Os turistas aplaudiram e pediram mais uma!", caught: "Sumiu atrás do tripé! Ela tenta de novo!", forkLeft: "Esquerda? Era a fila da luneta! Perdeu uns metros!",
      ev: {"shhHer": ["A Rosângela saiu tremida na foto! Todo mundo olhou!"], "shhHim": ["O ladrão fez pose sem querer! Saiu ótimo!"], "escada": ["Ladeira da Graça! Quem ri, cansa em dobro!"]} },
    127: { de: "Portão do jardim", fim: "Coreto", volta: "Voltando pelas alamedas com a bolsa!", solto: "O {c} foi entregue à jardineira", pegou: "Agora é voltar sem encostar em nada pintado...", retry: "volta pro começo (Portão do jardim)",
      alert: ["\"Minha bolsa!\" Levaram enquanto ela discutia com um pato!", "O meliante cortou caminho pelo coreto com a bolsa dela!"], escape: ["O pato bicou o ladrão e não se arrependeu!", "Bolsa recuperada! A banda tocou a versão completa!"],
      porteiros: "A banda do coreto fez um solo para ela!", caught: "Sumiu atrás da estufa! Ela tenta de novo!", forkLeft: "Esquerda? Era o lago dos patos! Perdeu uns metros!",
      ev: {"onda": ["A banda acelerou e o jardim inteiro dançou para o lado!"], "balHer": ["A Rosângela entrou na roda sem ser convidada!"], "balHim": ["O ladrão foi parar no meio da dança!"], "bike": ["Bicicleta na alameda! Com cesta, flor e pressa!"], "bikeHer": ["A Rosângela pegou a bicicleta da florista! Voa pétala para todo lado!"], "bikeHim": ["O ladrão pegou uma bicicleta e um pato foi na garupa!"], "fork3Ok": ["Alameda certa! Lá está ele, atrás do coreto!"], "fork3Bad": ["Alameda errada! Só tinha um pato, e ele não gostou!"]} },
    128: { de: "Portão da fábrica", fim: "Sala do forno", volta: "Voltando entre as prateleiras com a bolsa!", solto: "O {c} foi entregue à mestra dos azulejos", pegou: "Agora é voltar antes que a prateleira trema...", retry: "volta pro começo (Portão da fábrica)",
      alert: ["\"Minha bolsa!\" Levaram enquanto ela segurava a bandeja!", "O meliante saiu com a bolsa dela e um queijo!"], escape: ["A mestra girou o torno e o ladrão girou junto!", "Bolsa recuperada! Saiu até azulejo comemorativo!"],
      porteiros: "Os oleiros aplaudiram e sujaram todo mundo!", caught: "Sumiu atrás do forno! Ela tenta de novo!", forkLeft: "Esquerda? Era o depósito de barro! Perdeu uns metros!",
      ev: {"granizo": ["A prateleira tremeu! Chove molde de espuma!"], "pedradaHer": ["Um molde quicou na cabeça da Rosângela!"], "pedradaHim": ["O ladrão ganhou um chapéu quadrado!"], "derruba": ["Lá se foi um queijo! Rolou ladeira abaixo!"], "caioSegura": ["O Caio abraçou o queijo no ar! E não quer soltar!", "Queijo salvo! O Caio pede só uma fatia!"]} },
    129: { de: "Porta da muralha", fim: "Torre do castelo", volta: "Descendo a muralha com a bolsa!", solto: "A {c} foi entregue ao guarda da torre", pegou: "Agora é descer sem virar bolinho...", retry: "volta pro começo (Porta da muralha)",
      alert: ["\"Minha bolsa!\" Levaram no meio da nuvem de farinha!", "O meliante subiu a muralha com a bolsa dela!"], escape: ["A gansa brava cercou o ladrão contra o poço!", "Bolsa recuperada! O castelo tocou a corneta!"],
      porteiros: "Os guardas aplaudiram e levantaram pó!", caught: "Sumiu numa seteira! Ela tenta de novo!", forkLeft: "Esquerda? Era o galinheiro do castelo! Perdeu uns metros!",
      ev: {"granizo": ["Abriram as sacas lá em cima! Chove almofada!"], "pedradaHer": ["Almofada na Rosângela! Virou bolinho!"], "pedradaHim": ["O ladrão ficou empanado!"], "escada": ["Escadaria do castelo! Um degrau para cada século!"]} },
    130: { de: "Porta da cidade", fim: "Templo", volta: "Voltando pela praça com a bolsa!", solto: "O {c} foi entregue à arqueóloga", pegou: "Agora é voltar antes que a sombra ande...", retry: "volta pro começo (Porta da cidade)",
      alert: ["\"Minha bolsa!\" Levaram na disputa pela sombra!", "O meliante cortou pela excursão com a bolsa dela!"], escape: ["A arqueóloga esticou a trena e o ladrão tropeçou nela!", "Bolsa recuperada! A praça abriu um espaço na sombra para ela!"],
      porteiros: "A excursão aplaudiu, em fila!", caught: "Sumiu atrás das colunas! Ela tenta de novo!", forkLeft: "Esquerda? Era a rua do sol! Perdeu uns metros!",
      ev: {"onda": ["A sombra andou! E a excursão inteira foi atrás!"], "balHer": ["A excursão levou a Rosângela para o passeio completo!"], "balHim": ["O ladrão ganhou um adesivo e um guia!"]} },
    131: { de: "Porta da cozinha", fim: "Chaminé grande", volta: "Voltando na ponta do pé com a bolsa!", solto: "O {c} foi entregue ao monge cozinheiro", pegou: "Agora é voltar antes que o forno apite...", retry: "volta pro começo (Porta da cozinha)",
      alert: ["\"Minha bolsa!\" Ela gritou baixinho: levaram!", "O meliante saiu de mansinho com a bolsa dela!"], escape: ["O monge esticou a colher gigante e parou o ladrão!", "Bolsa recuperada! O doce cresceu de emoção!"],
      porteiros: "Os monges aplaudiram em silêncio!", caught: "Sumiu na despensa! Ela tenta de novo!", forkLeft: "Esquerda? Era a câmara do açúcar! Perdeu uns metros!",
      ev: {"shhHer": ["Uma forma caiu perto da Rosângela! O doce murchou!"], "shhHim": ["O ladrão espirrou no açúcar! Nevou!"], "derruba": ["Lá se foi um pastel de nata! Um minuto de silêncio!"], "caioSegura": ["O Caio salvou o doce! Com a boca fechada, milagre!", "Doce salvo! O Caio só lambeu o dedo!"]} },
    132: { de: "Primeiro arco", fim: "Tanque do azul", volta: "Descendo do aqueduto com a bolsa!", solto: "A {c} foi entregue à guardiã do aqueduto", pegou: "Agora é descer antes que o eco conte tudo...", retry: "volta pro começo (Primeiro arco)",
      alert: ["\"Minha bolsa!\" O eco repetiu três vezes!", "O meliante correu pelos arcos com a bolsa dela!"], escape: ["A guardiã abriu a comporta e o ladrão desceu de tobogã!", "Bolsa recuperada! Bolsa recuperada! Era o eco!"],
      porteiros: "O eco aplaudiu junto!", caught: "Sumiu num arco! Ela tenta de novo!", forkLeft: "Esquerda? Era o cano do escovão! Perdeu uns metros!",
      ev: {"shhHer": ["\"Ploc!\" A Rosângela pisou na poça e o eco contou!"], "shhHim": ["O ladrão tossiu e o eco respondeu \"saúde\"!"], "escada": ["Escada molhada do aqueduto! Um pé de cada vez!"], "derruba": ["Lá se foi um frasco! O degrau ficou lindo!"], "caioSegura": ["O Caio salvou o frasco! E ficou com a mão azul!", "Azul salvo! O Caio parece um azulejo feliz!"]} },
    133: { de: "Escada da estação", fim: "Última plataforma", volta: "Voltando pela plataforma com a bolsa!", solto: "O {c} foi entregue à fiscal de bagagem", pegou: "Agora é voltar antes que a esteira ligue...", retry: "volta pro começo (Escada da estação)",
      alert: ["\"Minha bolsa!\" Trocaram por uma mala igualzinha às outras!", "O meliante sumiu no meio das malas com a bolsa dela!"], escape: ["A fiscal colou uma etiqueta no ladrão e despachou!", "Bolsa recuperada! Conferida, pesada e carimbada!"],
      porteiros: "Os carregadores aplaudiram com as rodinhas!", caught: "Sumiu na esteira! Ela tenta de novo!", forkLeft: "Esquerda? Era o depósito de malas! Perdeu uns metros!",
      ev: {"granizo": ["A esteira enlouqueceu! Chove mala lá de cima!"], "pedradaHer": ["Uma mala macia caiu na Rosângela! Era só pijama!"], "pedradaHim": ["O ladrão foi despachado sem querer!"]} },
    134: { de: "Entrada azul", fim: "Tanque grande", volta: "Voltando pelos corredores com a bolsa!", solto: "O {c} foi entregue à mergulhadora", pegou: "Agora é voltar sem acordar o tubarão...", retry: "volta pro começo (Entrada azul)",
      alert: ["\"Minha bolsa!\" Levaram na frente de trezentos peixes!", "O meliante correu entre os tanques com a bolsa dela!"], escape: ["O polvo segurou o ladrão com quatro braços e acenou com os outros!", "Bolsa recuperada! O peixe soltou uma bolha de alegria!"],
      porteiros: "Os visitantes aplaudiram e os peixes bateram a cauda!", caught: "Sumiu atrás de um tanque! Ela tenta de novo!", forkLeft: "Esquerda? Era a sala dos pinguins! Perdeu uns metros!",
      ev: {"shhHer": ["O sapato molhado da Rosângela fez \"chlep\"! O peixe se calou!"], "shhHim": ["O ladrão bateu a testa no vidro! O tubarão riu!"]} },
    135: { de: "Começo da ponte", fim: "Outra margem", volta: "Voltando contra o vento com a bolsa!", solto: "O {c} foi entregue ao pessoal da ponte", pegou: "Agora é voltar. São só dezessete quilômetros...", retry: "volta pro começo (Começo da ponte)",
      alert: ["\"Minha bolsa!\" O vento levou o grito e o ladrão levou a bolsa!", "O meliante pegou vento a favor com a bolsa dela!"], escape: ["A operária esticou a faixa e o ladrão ficou embrulhado!", "Bolsa recuperada! Os barcos lá embaixo buzinaram!"],
      porteiros: "O pessoal da ponte aplaudiu de capacete!", caught: "Sumiu numa rajada! Ela tenta de novo!", forkLeft: "Esquerda? Era o recuo das gaivotas! Perdeu uns metros!",
      ev: {"onda": ["Rajada na ponte! Segura o que der!"], "balHer": ["O vento fez a Rosângela correr de ré!"], "balHim": ["O ladrão virou pipa por três segundos!"], "bike": ["Bicicleta sem freio! E com vento a favor!"], "bikeHer": ["A Rosângela pegou uma bicicleta do passeio! Com vento a favor, é um foguete!"], "bikeHim": ["O ladrão subiu na bicicleta e o vento desceu ele!"]} },
    136: { de: "Porta do armazém", fim: "Mezanino", volta: "Descendo do mezanino com a bolsa!", solto: "O {c} foi entregue à chefe do armazém", pegou: "Agora é descer sem coçar a cabeça...", retry: "volta pro começo (Porta do armazém)",
      alert: ["\"Minha bolsa!\" Venderam em dou-lhe duas!", "O meliante arrematou a corrida com a bolsa dela!"], escape: ["A chefe do armazém baixou a rede e pescou o ladrão!", "Bolsa recuperada! Arrematada por zero grana!"],
      porteiros: "Os compradores levantaram as plaquinhas!", caught: "Sumiu entre os caixotes! Ela tenta de novo!", forkLeft: "Esquerda? Era o lote dos tapetes! Perdeu uns metros!",
      ev: {"granizo": ["Caiu a prateleira do mezanino! Chove pacote!"], "pedradaHer": ["Um pacote fofo acertou a Rosângela! Era travesseiro!"], "pedradaHim": ["O ladrão foi embrulhado para presente!"], "escada": ["Escada de ferro! Sobe rápido que ela range!"]} },
    137: { de: "Cais de embarque", fim: "Proa do barco", volta: "Voltando no balanço com a bolsa!", solto: "O {c} foi entregue à mestra do barco", pegou: "Agora é voltar sem perder o balanço...", retry: "volta pro começo (Cais de embarque)",
      alert: ["\"Minha bolsa!\" Levaram na virada da música!", "O meliante atravessou o convés com a bolsa dela!"], escape: ["O barco balançou e o ladrão voltou sozinho!", "Bolsa recuperada! O barco inteiro pediu bis!"],
      porteiros: "Os passageiros aplaudiram no ritmo!", caught: "Sumiu na casa de máquinas! Ela tenta de novo!", forkLeft: "Esquerda? Era a fila da marmita! Perdeu uns metros!",
      ev: {"compasso": ["Entrou no balanço! O barco bate palma junto!"], "atravessou": ["Uma onda trocou o passo dela! Recomeça!"]} },
    138: { de: "Entrada das salinas", fim: "Ninho dos flamingos", volta: "Voltando pela passarela com a bolsa!", solto: "O {c} foi entregue à salineira", pegou: "Agora é voltar sem assustar ninguém cor-de-rosa...", retry: "volta pro começo (Entrada das salinas)",
      alert: ["\"Minha bolsa!\" Levaram no meio da revoada!", "O meliante correu pelo sal com a bolsa dela!"], escape: ["Um flamingo esticou a perna e o ladrão voou!", "Bolsa recuperada! Os flamingos trocaram de perna em sinal de respeito!"],
      porteiros: "As salineiras aplaudiram com os rodos!", caught: "Sumiu atrás do monte de sal! Ela tenta de novo!", forkLeft: "Esquerda? Era a poça funda! Perdeu uns metros!",
      ev: {"onda": ["Os flamingos levantaram voo! É pena para todo lado!"], "balHer": ["A revoada fez a Rosângela dançar balé!"], "balHim": ["O ladrão ganhou um topete cor-de-rosa!"], "derruba": ["Lá se foi um bolinho! Um flamingo olhou e não disse nada!"], "caioSegura": ["O Caio pegou o bolinho no ar! Com sal extra!", "Bolinho salvo! O Caio dividiu com um flamingo!"]} },
    139: { de: "Saguão", fim: "Plataforma do trem", volta: "Voltando pela plataforma com a bolsa!", solto: "O {c} foi entregue à chefe da estação", pegou: "Agora é voltar. E achar o Caio...", retry: "volta pro começo (Saguão)",
      alert: ["\"Minha bolsa!\" E ninguém respondeu \"eu ajudo\"!", "O meliante aproveitou a despedida e levou a bolsa dela!"], escape: ["A chefe da estação baixou a bandeira e o ladrão parou!", "Bolsa recuperada! Faltou o Caio para tropeçar na comemoração!"],
      porteiros: "Os passageiros acenaram com os lenços!", caught: "Sumiu na fumaça! Ela tenta de novo!", forkLeft: "Esquerda? Era o vagão da carga! Perdeu uns metros!",
      ev: {"onda": ["O trem apitou! E a multidão inteira foi se despedir!"], "balHer": ["Três desconhecidos abraçaram a Rosângela e choraram!"], "balHim": ["O ladrão ganhou um abraço e um sanduíche!"], "escada": ["Escadaria da estação! O trem não espera!"]} },
    140: { de: "Porta giratória", fim: "Arquivo do alto", volta: "Descendo do arquivo com a bolsa!", solto: "O {c} foi entregue à arquivista", pegou: "Agora é descer sem perder a senha...", retry: "volta pro começo (Porta giratória)",
      alert: ["\"Minha bolsa!\" \"Pegue uma senha\", respondeu o balcão!", "O meliante furou a fila com a bolsa dela!"], escape: ["A arquivista fechou a gaveta e prendeu o casaco do ladrão!", "Bolsa recuperada! Carimbada: \"achada\"!"],
      porteiros: "A fila inteira aplaudiu, sem sair do lugar!", caught: "Sumiu no arquivo morto! Ela tenta de novo!", forkLeft: "Esquerda? Era outro guichê! Perdeu uns metros!",
      ev: {"shhHer": ["A Rosângela suspirou o nome do Caio! Todo mundo ouviu!"], "shhHim": ["O ladrão gritou \"bingo!\" na chamada da senha!"], "escada": ["Escada do arquivo! O que ela procura está sempre em cima!"]} },
    141: { de: "Raio X", fim: "Portão 90", volta: "Voltando pela esteira com a bolsa!", solto: "O {c} foi entregue à fiscal do raio X", pegou: "Agora é voltar antes que mudem o portão...", retry: "volta pro começo (Raio X)",
      alert: ["\"Minha bolsa!\" Entrou no raio X e não saiu!", "O meliante correu para o portão com a bolsa dela!"], escape: ["O Caio abriu os braços, tropeçou e derrubou o ladrão!", "Bolsa recuperada! Pode tirar o cinto e comemorar!"],
      porteiros: "Os passageiros aplaudiram, como em todo pouso!", caught: "Sumiu no portão errado! Ela tenta de novo!", forkLeft: "Esquerda? Era o embarque de ontem! Perdeu uns metros!",
      ev: {"onda": ["\"MUDANÇA DE PORTÃO!\" E o aeroporto inteiro correu!"], "balHer": ["A multidão levou a Rosângela até a loja de perfume!"], "balHim": ["O ladrão foi parar na fila de outro voo!"], "derruba": ["Lá se foi um croissant! O Caio fez um minuto de silêncio!"], "caioSegura": ["O Caio salvou o croissant! Ele treinou para isso!", "Croissant salvo! O Caio só cheirou!"]} },
    142: { de: "Portão da pista", fim: "Escada do avião", volta: "Voltando pela pista com a bolsa!", solto: "O {c} foi entregue à controladora da torre", pegou: "Agora é voltar antes da próxima decolagem...", retry: "volta pro começo (Portão da pista)",
      alert: ["\"Minha bolsa!\" A hélice engoliu o grito!", "O meliante correu pela pista com a bolsa dela!"], escape: ["A controladora acendeu a luz vermelha e o ladrão obedeceu!", "Bolsa recuperada! Tripulação, preparar para comemorar!"],
      porteiros: "O pessoal da pista aplaudiu com as raquetes de luz!", caught: "Sumiu atrás do avião! Ela tenta de novo!", forkLeft: "Esquerda? Era o hangar vazio! Perdeu uns metros!",
      ev: {"shhHer": ["A Rosângela atendeu o celular e a torre ouviu tudo!"], "shhHim": ["O ladrão respondeu \"câmbio\" sem ninguém perguntar!"], "onda": ["A hélice girou! Segura o chapéu, a bandeja e o Caio!"], "balHer": ["O vento da hélice levou a Rosângela de volta!"], "balHim": ["O ladrão deu meia-volta no ar!"], "derruba": ["Lá se foi um croissant! Decolou sozinho!"], "caioSegura": ["O Caio salvou o croissant na pista! Pouso perfeito!", "Croissant salvo! O Caio bateu continência!"]} },
  };
  var SCENE_AUTO = {};
  function scene(id) {
    if (SCENE[id]) return SCENE[id];
    var st = STAGES[id];
    if (!st || !st.de) return SCENE[0];
    if (!SCENE_AUTO[id]) SCENE_AUTO[id] = { de: st.de, fim: st.ate || SCENE[0].fim, volta: 'Voltando a ' + st.de + ' com a bolsa!', solto: 'O {c} foi entregue à segurança do lugar', pegou: 'Agora é voltar com a bolsa...', retry: 'volta pro começo (' + st.de + ')' };
    return SCENE_AUTO[id];
  }
  Object.keys(SCENE).forEach(function (id) {
    var sc = SCENE[id], k = '_s' + id;
    if (sc.alert) LINES['alert' + k] = sc.alert;
    Object.keys(sc.ev || {}).forEach(function (e) { LINES[e + k] = sc.ev[e]; });
    if (STAGES[id] && STAGES[id].mundo && STAGES[id].sides === 3 && !LINES['fork3Ok' + k]) { LINES['fork3Ok' + k] = ['Caminho certo! Lá está ele, disfarçado de turista!']; LINES['fork3Bad' + k] = ['Caminho errado! Era só uma excursão parada!']; }
    if (sc.escape) LINES['escape' + k] = sc.escape;
    ['porteiros', 'caught', 'forkLeft'].forEach(function (n) { if (sc[n]) LINES[n + k] = [sc[n]]; });
    if (sc.boss) LINES['runBoss' + k] = [sc.boss];
    if (sc.bossWin) LINES['runBossWin' + k] = [sc.bossWin];
  });
  // "O {c}" or "A {c}" in a scene text: the article follows the thief
  function soltoTxt(id, c) { return scene(id).solto.replace(/([OoAa]) \{c\}/g, function (m, a) { var art = c.fem ? 'a' : 'o'; return (a === a.toUpperCase() ? art.toUpperCase() : art) + ' ' + c.name; }); }
  function lineKey(kind, id) { return LINES[kind + '_s' + id] ? kind + '_s' + id : kind; }
  function line(kind, r) { var l = LINES[kind] || LINES.kill; return l[Math.floor(r * l.length) % l.length]; }

  function valid(s) {
    var nums = ['level', 'xp', 'grana', 'hp', 'pique', 'mates', 'kioskStock', 'kills', 'bossMeter', 'boia', 'toalha', 'oculos', 'sun', 'snackLeft', 'showT', 'adCount'];
    for (var i = 0; i < nums.length; i++) { var v = s[nums[i]]; if (typeof v !== 'number' || !isFinite(v) || v < 0) return nums[i]; }
    if (s.hp > maxHp(s) + 0.001) return 'hp>max';
    if (s.pique > PIQUE_MAX) return 'pique>max';
    if (s.snack && !DISH_FX[s.snack]) return 'snack';
    if (s.kioskBoost != null && !(s.kioskBoost >= 0 && s.kioskBoost <= KIOSK_BOOST.secs)) return 'kioskBoost';
    if (s.biz) for (var bz in s.biz) { var bo = s.biz[bz]; if (!bizDef(bz) || !bo || !(bo.lvl >= 1 && bo.lvl <= BIZ_MAX) || !isFinite(bo.stock) || bo.stock < 0 || !isFinite(bo.acc) || !isFinite(bo.t) || bo.t < 0 || (bo.d !== undefined && !(Array.isArray(bo.d) && bo.d.length === 3 && bo.d.every(function (v) { return v === 0 || v === 1 || v === 2; })))) return 'biz.' + bz; }
    if (s.mundo && Object.keys(s.mundo).concat('onde', 'quem', 'erros').some(function (k) { var v = s.mundo[k]; return !isFinite(v) || v < 0; })) return 'mundo';
    if (s.lx && ((s.lx.route !== 'holding' && s.lx.route !== 'venda') || [s.lx.sale, s.lx.acc, s.lx.paid].some(function (v) { return typeof v !== 'number' || !isFinite(v) || v < 0; }))) return 'lx';
    if (s.caso && (!Array.isArray(s.caso.p) || s.caso.p.some(function (k) { return CASO.quem.indexOf(k) < 0; }) || !isFinite(s.caso.erros) || s.caso.erros < 0)) return 'caso';
    if (!DIFFS[s.diff]) return 'diff';
    if (s.daily) { if (!Array.isArray(s.daily.tasks)) return 'daily'; for (var d = 0; d < s.daily.tasks.length; d++) { var dt = s.daily.tasks[d]; if (!MISSIONS[dt.id] || !isFinite(dt.need) || !isFinite(dt.base)) return 'daily.task'; } }
    if (s.pedido && (!pedido(s.pedido.id) || !isFinite(s.pedido.left) || !isFinite(s.pedido.grana) || s.pedido.grana < 0)) return 'pedido';
    if (s.altinha && (!isFinite(s.altinha.n) || !isFinite(s.altinha.best) || s.altinha.n < 0 || s.altinha.best < 0)) return 'altinha';
    if (s.act) { var an = s.act.n; if (!an || !Array.isArray(s.act.dug) || !Array.isArray(s.act.quiz) || !isFinite(s.act.voleiBest) || s.act.voleiBest < 0 || !isFinite(s.act.dominoWins)) return 'act'; if (s.act.sandBest != null && !(s.act.sandBest >= 0 && s.act.sandBest <= ACT.areia.phases.length)) return 'act.sandBest'; for (var ak in ACT) if (!isFinite(an[ak]) || an[ak] < 0) return 'act.' + ak; }
    if (s.bicho && (!BICHOS[s.bicho.pick] || !isFinite(s.bicho.cost) || s.bicho.cost < 0 || !isFinite(dayNum(s.bicho.day)))) return 'bicho';
    if (s.ev) { if (typeof s.ev !== 'object') return 'ev'; for (var ek in s.ev) { var eo = s.ev[ek]; if (!eo || !eo.start || !eo.claimed) return 'ev.' + ek; for (var sk in eo.start) if (!isFinite(eo.start[sk]) || eo.start[sk] < 0) return 'ev.start'; } }
    if (s.streak && (typeof s.streak.n !== 'number' || !isFinite(s.streak.n) || s.streak.n < 0)) return 'streak';
    if (s.modelos && typeof s.modelos !== 'object') return 'modelos'; if (s.look && typeof s.look !== 'object') return 'look';
    if (!TOALHAS[s.toalha]) return 'toalha'; if (!OCULOS[s.oculos]) return 'oculos';
    if (s.run) {
      var rn = ['level', 'xp', 'shoes', 'escapes', 'caught', 'dist', 'gap', 'meter', 'bossWins', 'stun', 'fan', 'ret', 'fork', 'forkN', 'stage', 'medal', 'spray', 'sprayed', 'clock', 't', 'aud', 'onTime', 'topWins', 'combo', 'tray', 'mood'];
      for (var k = 0; k < rn.length; k++) { var x = s.run[rn[k]]; if (typeof x !== 'number' || !isFinite(x) || x < 0) return 'run.' + rn[k]; }
      if (!SHOES[s.run.shoes]) return 'run.shoes';
      if (!STAGES[s.run.stage]) return 'run.stage';
      if (s.run.phase !== 'chase' && s.run.phase !== 'return') return 'run.phase';
    }
    return null;
  }

  root.RoleLogic = {
    KIOSK_MGR: KIOSK_MGR, hireKioskMgr: hireKioskMgr,
    TICK_CAP: TICK_CAP, PIQUE_MAX: PIQUE_MAX, PIQUE_BACK: PIQUE_BACK, BOSS_KILLS: BOSS_KILLS, KIOSK_CAP_H: KIOSK_CAP_H,
    DIFFS: DIFFS, ENEMIES: ENEMIES, CORDS: CORDS, ABADAS: ABADAS, COSTUMES: COSTUMES, MATE_COST: MATE_COST, BISCOITO: BISCOITO, TIPS: TIPS, tip: tip, DEZ: DEZ, buyPanetone: buyPanetone, buyProtetor: buyProtetor, PROTETOR: PROTETOR, TOALHAS: TOALHAS, OCULOS: OCULOS, buyToalha: buyToalha, buyOculos: buyOculos, buyLeque: buyLeque, buyMedalha: buyMedalha, buySpray: buySpray, CENTRO: CENTRO,
    RUN: RUN, SHOES: SHOES, CHASERS: CHASERS, geralItem: geralItem, STAGES: STAGES, stairsFactor: stairsFactor, trainLimit: trainLimit, squeezeChance: squeezeChance, haggleChance: haggleChance, shopLimit: shopLimit, shopDoor: shopDoor, VAGAO: VAGAO, vagaoNew: vagaoNew, vagaoMove: vagaoMove, vagaoRotate: vagaoRotate, vagaoStep: vagaoStep, vagaoDrop: vagaoDrop, vagaoLand: vagaoLand, vagaoClaim: vagaoClaim, CAMELO: CAMELO, camelNew: camelNew, camelStep: camelStep, camelSell: camelSell, camelClaim: camelClaim, GRINGO: GRINGO, gringoNew: gringoNew, gringoStep: gringoStep, gringoServe: gringoServe, gringoClaim: gringoClaim, gringoGoal: gringoGoal, gringoLevel: gringoLevel, camelGoal: camelGoal, camelLevel: camelLevel, camelSecs: camelSecs, camelPatience: camelPatience, vagaoGoal: vagaoGoal, vagaoLevel: vagaoLevel, vagaoFall: vagaoFall, vagaoBase: vagaoBase, vagaoPrize: vagaoPrize, vagaoSecs: vagaoSecs, stage: stage, unlockedStages: unlockedStages, setStage: setStage, migrate: migrate, newRun: newRun,
    runXpToNext: runXpToNext, runSpeed: runSpeed, thiefSpeed: thiefSpeed, dodgeChance: dodgeChance, ouvidorOpen: ouvidorOpen, scene: scene, soltoTxt: soltoTxt, lineKey: lineKey,
    setArea: setArea, buyShoes: buyShoes, MODELOS: MODELOS, hasModelo: hasModelo, lookOf: lookOf, lookFx: lookFx, buyModelo: buyModelo, useModelo: useModelo,
    ACT: ACT, actLeft: actLeft, areiaPhase: areiaPhase, areiaClaim: areiaClaim, quizClaim: quizClaim, voleiPer: voleiPer, voleiClaim: voleiClaim, dominoClaim: dominoClaim, dominoLevel: dominoLevel, dominoSmart: dominoSmart, dominoPrize: dominoPrize, dominoWins: dominoWins, camelWins: camelWins, camelPrize: camelPrize,
    newState: newState, tick: tick, catchUp: catchUp,
    xpToNext: xpToNext, maxHp: maxHp, heroAtk: heroAtk, heroDef: heroDef,
    kioskRate: kioskRate, kioskNow: kioskNow, KIOSK_BOOST: KIOSK_BOOST, kioskUpgradeCost: kioskUpgradeCost, unlockedDiffs: unlockedDiffs, PHASES: PHASES, phaseName: phaseName, goalHave: goalHave, goalMet: goalMet, phaseUnlocked: phaseUnlocked, openPhases: openPhases, currentPhase: currentPhase, setPhase: setPhase,
    SP: SP, pathLen: pathLen, spSync: spSync, LX: LX, lxReady: lxReady, lxSold: lxSold, lxHourly: lxHourly, lxSale: lxSale, lxChoose: lxChoose, bizCity: bizCity, bizCityOf: bizCityOf, bizOpenEvs: bizOpenEvs, bizRiskAll: bizRiskAll, bizSafeAll: bizSafeAll, bizHeld: bizHeld, bizSold: bizSold, spReady: spReady, spSold: spSold, spChoose: spChoose, spTravel: spTravel, spWallet: spWallet, rioHourly: rioHourly, holdingHourly: holdingHourly, saleValue: saleValue,
    MUNDO: MUNDO, mundoReady: mundoReady, mundoStart: mundoStart, mundoPorta: mundoPorta, mundoCaso: mundoCaso, mundoGuess: mundoGuess, mundoPistas: mundoPistas,
    CASO: CASO, casoReady: casoReady, casoStep: casoStep, casoStart: casoStart, casoAsk: casoAsk, casoGuess: casoGuess, casoPrize: casoPrize, casoMatch: casoMatch,
    AD: AD, adLeft: adLeft, adCan: adCan, adReward: adReward,
    GEAR: GEAR, roupaDe: roupaDe, vestir: vestir, tripMult: tripMult, loseAt: loseAt, fase: fase, praia: praia, topFx: topFx, phaseOf: phaseOf, has: has, buyGear: buyGear, ISOPOR: ISOPOR, dish: dish,
    PEDIDOS: PEDIDOS, pedidoSecs: pedidoSecs, pedidoPay: pedidoPay, startPedido: startPedido, pedidoReady: pedidoReady, collectPedido: collectPedido,
    RANK_METRICS: RANK_METRICS, FRIENDS_MAX: FRIENDS_MAX, CONVITE: CONVITE, cleanNick: cleanNick, nickOk: nickOk, setProfile: setProfile, profileCode: profileCode, parseCode: parseCode, addFriend: addFriend, removeFriend: removeFriend, ranking: ranking,
    EVENTS: EVENTS, eventActive: eventActive, eventNext: eventNext, evEnter: evEnter, evCity: evCity, evText: evText, evGoals: evGoals, evClaim: evClaim, evTrophies: evTrophies, evReady: evReady, evTrophyPrize: evTrophyPrize, CONQ: CONQ, conqProgress: conqProgress, conqNext: conqNext, claimAllConq: claimAllConq, conqDone: conqDone, conqReady: conqReady, conqClaimable: conqClaimable, claimConq: claimConq,
    ALTINHA: ALTINHA, altinhaPer: altinhaPer, altinhaLeft: altinhaLeft, altinhaClaim: altinhaClaim,
    BICHOS: BICHOS, BICHO: BICHO, bichoCost: bichoCost, bichoCan: bichoCan, bichoDrawn: bichoDrawn, buyBicho: buyBicho, bichoResolve: bichoResolve,
    MISSIONS: MISSIONS, DAILY: DAILY, dailyStart: dailyStart, missionHave: missionHave, missionText: missionText, missionReward: missionReward, streakReward: streakReward, claimMission: claimMission, chestReady: chestReady, claimChest: claimChest, dailyClaimable: dailyClaimable,
    TELAO: TELAO, FOGOS: FOGOS, PAPARAZZO: PAPARAZZO, copaShow: copaShow, BIKE: BIKE, BLOCO: BLOCO, novelaOn: novelaOn, operaQuiet: operaQuiet, lvlChance: lvlChance,
    buyCord: buyCord, buyAbada: buyAbada, buyBoia: buyBoia, BOIA: BOIA, buyMates: buyMates, DISH_FX: DISH_FX, dishCost: dishCost, orderDish: orderDish, snackFx: snackFx, SNACK_SECS: SNACK_SECS, buyBiscoito: buyBiscoito, mateCost: mateCost, biscoitoCost: biscoitoCost, SP_SNACK: SP_SNACK, CAMELO_UP: CAMELO_UP, cameloAll: cameloAll, cameloFix: cameloFix, bizLocked: bizLocked, hasCamelo: hasCamelo, cameloFx: cameloFx, buyCamelo: buyCamelo, collectKiosk: collectKiosk,
    BIZ: BIZ, BIZ_MAX: BIZ_MAX, BIZ_CAP_H: BIZ_CAP_H, BIZ_EVENT_SECS: BIZ_EVENT_SECS, BIZ_MGR_LEVEL: BIZ_MGR_LEVEL, bizGet: bizGet, bizRate: bizRate, BIZ_DEC_LVL: BIZ_DEC_LVL, BIZ_DEC_TITLE: BIZ_DEC_TITLE, BIZ_DEC_TXT: BIZ_DEC_TXT, BIZ_DEC_NAMES: BIZ_DEC_NAMES, bizPick: bizPick, bizCapH: bizCapH, bizCut: bizCut, bizEvSecs: bizEvSecs, bizNow: bizNow, bizDecPending: bizDecPending, bizDecCost: bizDecCost, bizDecide: bizDecide, bizUpCost: bizUpCost, bizMgrCost: bizMgrCost, bizTotalRate: bizTotalRate, bizStockTotal: bizStockTotal, bizEvents: bizEvents, bizOpen: bizOpen, bizMoveShop: bizMoveShop, bizUpgrade: bizUpgrade, bizCollect: bizCollect, bizCollectAll: bizCollectAll, bizHere: bizHere, bizHire: bizHire, bizChoose: bizChoose,
    hasLine: hasLine, upgradeKiosk: upgradeKiosk, KIOSK_MENU: KIOSK_MENU, kioskMenu: kioskMenu, nextKioskDish: nextKioskDish, setDiff: setDiff, setHunting: setHunting, line: line, valid: valid
  };
})(typeof window !== 'undefined' ? window : globalThis);
