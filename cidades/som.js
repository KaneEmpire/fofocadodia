// Sons feitos em código, sem nenhum arquivo: toques curtos, mar e cidade ao fundo. Só começa depois do primeiro clique, como o navegador exige.
(function () {
'use strict';
const CHAVE = 'cidades-reais:som'; let ctx = null, saida, mar, rua, ligado = true, ultimo = {};
try { ligado = localStorage.getItem(CHAVE) !== '0'; } catch (x) { /* sem memória: começa ligado */ }
// Monta a mesa de som num contexto; separado para os testes poderem gravar o resultado.
function mesa(c) {
  const s = c.createGain(), lim = c.createDynamicsCompressor(); s.gain.value = 0.8; s.connect(lim); lim.connect(c.destination); return s;
}
function chiado(c, seg = 2) { const b = c.createBuffer(1, c.sampleRate * seg, c.sampleRate), d = b.getChannelData(0); let r = 1, v = 0; for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; v = v * 0.97 + (r / 1073741824 - 1) * 0.03; d[i] = v * 6; } for (let i = 0; i < 2000; i++) d[i] = d[i] * i / 2000 + d[d.length - 2000 + i] * (1 - i / 2000); return b; }
function nota(c, s, f, em, dura, vol, tipo = 'triangle', fim = f) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + em; o.type = tipo; o.frequency.setValueAtTime(f, t); if (fim !== f) o.frequency.exponentialRampToValueAtTime(fim, t + dura);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dura); o.connect(g); g.connect(s); o.start(t); o.stop(t + dura + 0.02);
}
function sopro(c, s, grave, em, dura, vol) {
  const b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + em; b.buffer = chiado(c, 1); f.type = 'bandpass'; f.frequency.value = grave; f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dura); b.connect(f); f.connect(g); g.connect(s); b.start(t); b.stop(t + dura);
}
const SONS = {
  clique: (c, s) => nota(c, s, 620, 0, 0.05, 0.3),
  construir: (c, s) => { sopro(c, s, 500, 0, 0.14, 0.5); nota(c, s, 196, 0, 0.12, 0.3); nota(c, s, 294, 0.07, 0.14, 0.22); },
  demolir: (c, s) => { sopro(c, s, 220, 0, 0.35, 0.9); nota(c, s, 130, 0, 0.3, 0.3, 'triangle', 55); },
  nao: (c, s) => { nota(c, s, 185, 0, 0.1, 0.2); nota(c, s, 147, 0.1, 0.16, 0.2); },
  dinheiro: (c, s) => { nota(c, s, 988, 0, 0.08, 0.16); nota(c, s, 1319, 0.07, 0.25, 0.16); },
  meta: (c, s) => [392, 494, 587, 784].forEach((f, i) => nota(c, s, f, i * 0.1, i === 3 ? 0.6 : 0.2, 0.22)),
  obra: (c, s) => { [262, 330, 392, 523, 659].forEach((f, i) => nota(c, s, f, i * 0.12, 0.5, 0.2)); [262, 392, 523].forEach(f => nota(c, s, f, 0.62, 1.1, 0.14)); },
  ruim: (c, s) => { nota(c, s, 330, 0, 0.2, 0.2); nota(c, s, 262, 0.16, 0.35, 0.2); },
  aviso: (c, s) => { nota(c, s, 523, 0, 0.16, 0.18); nota(c, s, 523, 0.2, 0.16, 0.18); nota(c, s, 698, 0.4, 0.35, 0.18); },
  chuva: (c, s) => { sopro(c, s, 1400, 0, 2.8, 0.55); sopro(c, s, 90, 0.5, 1.6, 2.2); },
  samba: (c, s) => { for (let i = 0; i < 8; i++) { sopro(c, s, 3000, i * 0.125, 0.06, i % 4 === 3 ? 0.5 : 0.25); if (i % 4 === 2 || i === 0) nota(c, s, i % 4 === 2 ? 82 : 110, i * 0.125, 0.22, 0.5, 'sine'); } }
};
function fundo(c, s) {                                   // mar e cidade: chiado filtrado; a onda sobe e desce devagar
  const faz = (freq, vol) => { const b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); b.buffer = chiado(c, 4); b.loop = true; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol; b.connect(f); f.connect(g); g.connect(s); b.start(); return g; };
  const m = c.createGain(); m.gain.value = 0; m.connect(s); const onda = c.createGain(); onda.gain.value = 0.6; onda.connect(m);
  const b = c.createBufferSource(), f = c.createBiquadFilter(), l = c.createOscillator(), lg = c.createGain(); b.buffer = chiado(c, 4); b.loop = true; f.type = 'lowpass'; f.frequency.value = 700; l.frequency.value = 0.12; lg.gain.value = 0.35; l.connect(lg); lg.connect(onda.gain); b.connect(f); f.connect(onda); b.start(); l.start();
  return { mar: m, rua: faz(160, 0) };
}
function iniciar() {
  if (ctx || !ligado) return; const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return;
  try { ctx = new A(); saida = mesa(ctx); ({ mar, rua } = fundo(ctx, saida)); } catch (x) { ctx = null; }
}
const Som = globalThis.Som = {
  SONS, mesa, fundo, get ligado() { return ligado; }, get ativo() { return !!ctx && ctx.state === 'running'; },
  tocar(nome) { if (!ligado || !ctx || ctx.state !== 'running' || document.hidden) return; const t = ctx.currentTime; if (t - (ultimo[nome] ?? -9) < 0.08) return; ultimo[nome] = t; SONS[nome](ctx, saida); },
  // perto: 0 a 1, quanto de mar há na tela; gente: moradores
  ambiente(perto, gente) { if (!ctx) return; const t = ctx.currentTime; mar.gain.setTargetAtTime(ligado ? 0.08 * perto : 0, t, 0.8); rua.gain.setTargetAtTime(ligado ? Math.min(0.06, gente / 300000) * (1 - perto * 0.5) : 0, t, 0.8); },
  ligar(sim) { ligado = sim; try { localStorage.setItem(CHAVE, sim ? '1' : '0'); } catch (x) { /* vale só agora */ } if (sim) { iniciar(); if (ctx) ctx.resume(); } else if (ctx) ctx.suspend(); }
};
for (const q of ['pointerdown', 'keydown']) addEventListener(q, () => { iniciar(); if (ctx && ligado && ctx.state === 'suspended') ctx.resume(); }, true);
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden || !ligado ? ctx.suspend() : ctx.resume(); });
})();
