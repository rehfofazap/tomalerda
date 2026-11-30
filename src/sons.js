// Sons dos temas completos (XP, macOS, Terminal e Linux).
// Os sons são feitos aqui mesmo, na hora, com a Web Audio API (nada de arquivo copiado de sistema).
// Cada som pode ser trocado por um arquivo da pessoa (fica só neste PC, no IndexedDB).
// Liga/desliga e volume ficam em Aparência → Temas completos, e no ícone de som de cada tema.
(() => {
  const root = document.documentElement;
  const FULL = ["macos", "terminal", "linux", "xp", "blocos", "recados"];
  const EVENTOS = [
    ["inicio", "Abertura"], ["entrar", "Entrar"], ["sair", "Sair / fechar"],
    ["aviso", "Aviso"], ["erro", "Erro"], ["menu", "Abrir menu"], ["clique", "Trocar de página"],
  ];
  let cfg = { on: true, vol: 70 };
  try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem("sons") || "{}") }; } catch {}
  const salvar = () => { try { localStorage.setItem("sons", JSON.stringify(cfg)); } catch {} };
  const tema = () => root.dataset.theme;
  // no Linux cada ambiente tem os seus
  const chave = () => (tema() === "linux" ? (root.dataset.de === "gnome" ? "gnome" : "hypr") : tema());

  // ------------------------------------------------------------ áudio
  let ctx = null, mestre = null;
  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      mestre = ctx.createGain();
      // um compressor leve pra nada estourar quando dois sons tocam juntos
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      mestre.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    mestre.gain.value = (cfg.vol / 100) * 0.9;
    return ctx;
  }
  // o navegador só libera o som depois do primeiro clique/tecla
  const destravar = () => { ac(); removeEventListener("pointerdown", destravar, true); removeEventListener("keydown", destravar, true); };
  addEventListener("pointerdown", destravar, true);
  addEventListener("keydown", destravar, true);

  // nota → frequência (A4 = 440)
  const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // um tom com envelope simples
  function tom(c, { f, t = 0, d = 0.4, tipo = "sine", g = 0.25, a = 0.01, glide = 0, det = 0, filtro = 0, saida }) {
    const t0 = c.currentTime + t;
    const o = c.createOscillator(), v = c.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f, t0); o.detune.value = det;
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * glide), t0 + d);
    v.gain.setValueAtTime(0.0001, t0);
    v.gain.exponentialRampToValueAtTime(g, t0 + a);
    v.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    let no = o.connect(v);
    if (filtro) { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = filtro; no = v.connect(lp); }
    no.connect(saida || mestre);
    o.start(t0); o.stop(t0 + d + 0.05);
  }
  // sino: fundamental + parciais que somem antes
  function sino(c, f, t, d = 1.2, g = 0.18, saida) {
    tom(c, { f, t, d, g, saida });
    tom(c, { f: f * 2.01, t, d: d * 0.55, g: g * 0.35, saida });
    tom(c, { f: f * 3.02, t, d: d * 0.3, g: g * 0.15, saida });
  }
  // marimba: ataque curto e um "toc" de madeira
  function marimba(c, f, t, g = 0.22) {
    tom(c, { f, t, d: 0.45, g, a: 0.004 });
    tom(c, { f: f * 4, t, d: 0.08, g: g * 0.25, a: 0.002 });
  }
  // pad macio (vários osciladores levemente desafinados)
  function pad(c, notas, t, d, g = 0.07, filtro = 1800) {
    notas.forEach((n) => [-7, 7].forEach((det) => tom(c, { f: N(n), t, d, g, a: d * 0.35, tipo: "sawtooth", det, filtro })));
  }
  // ruído curto (clique, tecla, toc)
  let ruidoBuf = null;
  function ruido(c, { t = 0, d = 0.03, g = 0.2, freq = 3000, q = 1, tipo = "bandpass" } = {}) {
    if (!ruidoBuf) {
      ruidoBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
      const ch = ruidoBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    }
    const t0 = c.currentTime + t;
    const s = c.createBufferSource(); s.buffer = ruidoBuf;
    const bp = c.createBiquadFilter(); bp.type = tipo; bp.frequency.value = freq; bp.Q.value = q;
    const v = c.createGain();
    v.gain.setValueAtTime(g, t0); v.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    s.connect(bp).connect(v).connect(mestre);
    s.start(t0); s.stop(t0 + d + 0.02);
  }
  // eco leve (para a abertura do XP e do Mac)
  function eco(c, tempo = 0.28, volta = 0.3) {
    const e = c.createDelay(1); e.delayTime.value = tempo;
    const fb = c.createGain(); fb.gain.value = volta;
    const ent = c.createGain();
    ent.connect(mestre); ent.connect(e); e.connect(fb).connect(e); e.connect(mestre);
    return ent;
  }

  // ------------------------------------------------------------ os sons de cada tema (composições próprias)
  const SONS = {
    xp: {
      inicio(c) {
        const out = eco(c, 0.32, 0.28);
        pad(c, [51, 58, 63, 67], 0, 3.2, 0.05);
        [[75, 0.1], [70, 0.42], [79, 0.74], [82, 1.1]].forEach(([n, t]) => sino(c, N(n), t, 1.6, 0.13, out));
        tom(c, { f: N(39), t: 0, d: 2.8, g: 0.12, a: 0.6 });
        return 3.4;
      },
      entrar(c) { const out = eco(c, 0.22, 0.2); [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36]].forEach(([n, t]) => sino(c, N(n), t, 1, 0.12, out)); pad(c, [60, 64, 67], 0, 1.4, 0.04); return 1.6; },
      sair(c) { const out = eco(c, 0.26, 0.22); [[79, 0], [76, 0.16], [72, 0.32], [67, 0.5]].forEach(([n, t]) => sino(c, N(n), t, 1.1, 0.12, out)); pad(c, [55, 60, 64], 0.1, 1.6, 0.04); return 1.9; },
      aviso(c) { tom(c, { f: N(81), d: 0.12, g: 0.14 }); tom(c, { f: N(88), t: 0.09, d: 0.22, g: 0.12 }); return 0.4; },
      erro(c) { sino(c, N(57), 0, 0.7, 0.16); sino(c, N(64), 0, 0.6, 0.1); tom(c, { f: N(45), d: 0.3, g: 0.12, tipo: "triangle" }); return 0.8; },
      menu(c) { ruido(c, { d: 0.025, g: 0.18, freq: 2600, q: 2 }); return 0.1; },
      clique(c) { ruido(c, { d: 0.018, g: 0.14, freq: 4200, q: 3 }); ruido(c, { t: 0.03, d: 0.02, g: 0.08, freq: 2200, q: 3 }); return 0.1; },
    },
    macos: {
      inicio(c) {
        const out = eco(c, 0.4, 0.25);
        [48, 55, 60, 64, 67, 72].forEach((n, i) => { tom(c, { f: N(n), d: 4, g: 0.09 - i * 0.008, a: 0.02, tipo: "triangle", saida: out }); tom(c, { f: N(n), d: 3.5, g: 0.04, a: 0.02, det: 6, saida: out }); });
        return 4.2;
      },
      entrar(c) { tom(c, { f: N(84), d: 0.9, g: 0.12 }); tom(c, { f: N(91), t: 0.08, d: 0.9, g: 0.08 }); return 1; },
      sair(c) { tom(c, { f: 900, d: 0.5, g: 0.08, glide: 0.4 }); ruido(c, { d: 0.35, g: 0.06, freq: 1200, q: 0.7 }); return 0.6; },
      aviso(c) { sino(c, N(93), 0, 0.9, 0.1); sino(c, N(100), 0.06, 0.8, 0.06); return 1; },
      erro(c) { tom(c, { f: N(45), d: 0.35, g: 0.25, tipo: "triangle" }); tom(c, { f: N(40), t: 0.04, d: 0.3, g: 0.15 }); return 0.45; },
      menu(c) { ruido(c, { d: 0.012, g: 0.1, freq: 5000, q: 4 }); return 0.05; },
      clique(c) { tom(c, { f: N(96), d: 0.05, g: 0.05 }); return 0.08; },
    },
    terminal: {
      inicio(c) {
        // teclado digitando + bipe de pronto
        let t = 0;
        for (let i = 0; i < 22; i++) { t += 0.05 + Math.random() * 0.07; ruido(c, { t, d: 0.02, g: 0.16, freq: 1800 + Math.random() * 1500, q: 2 }); }
        tom(c, { f: 1000, t: t + 0.15, d: 0.12, g: 0.1, tipo: "square", filtro: 3000 });
        return t + 0.4;
      },
      entrar(c) { tom(c, { f: 660, d: 0.08, g: 0.08, tipo: "square", filtro: 2500 }); tom(c, { f: 990, t: 0.1, d: 0.1, g: 0.08, tipo: "square", filtro: 2500 }); return 0.3; },
      sair(c) { tom(c, { f: 990, d: 0.08, g: 0.08, tipo: "square", filtro: 2500 }); tom(c, { f: 495, t: 0.1, d: 0.16, g: 0.08, tipo: "square", filtro: 2500 }); return 0.35; },
      aviso(c) { tom(c, { f: 880, d: 0.09, g: 0.07, tipo: "square", filtro: 2500 }); return 0.15; },
      erro(c) { tom(c, { f: 220, d: 0.12, g: 0.12, tipo: "square", filtro: 1500 }); tom(c, { f: 220, t: 0.17, d: 0.12, g: 0.12, tipo: "square", filtro: 1500 }); return 0.35; },
      menu(c) { ruido(c, { d: 0.02, g: 0.15, freq: 2400, q: 2 }); return 0.05; },
      clique(c) { ruido(c, { d: 0.02, g: 0.12, freq: 3000, q: 2 }); return 0.05; },
    },
    // Blocos: piano calmo de mundo aberto, "toc" de bloco, quebra em ruído e "plim" de experiência
    blocos: {
      inicio(c) {
        const out = eco(c, 0.36, 0.3);
        // melodia própria, lenta, em mi menor com sétima
        [[64, 0], [71, 0.55], [67, 1.1], [69, 1.65], [66, 2.2], [62, 2.75], [64, 3.3]].forEach(([n, t]) => { tom(c, { f: N(n), t, d: 1.6, g: 0.14, a: 0.008, tipo: "triangle", saida: out }); tom(c, { f: N(n + 12), t, d: 0.6, g: 0.03, a: 0.005, saida: out }); });
        [[40, 0], [47, 1.1], [43, 2.2], [40, 3.3]].forEach(([n, t]) => tom(c, { f: N(n), t, d: 2, g: 0.09, a: 0.02, tipo: "triangle" }));
        return 4.6;
      },
      entrar(c) { ruido(c, { d: 0.09, g: 0.32, freq: 380, q: 0.9 }); [[76, 0.12], [79, 0.2], [84, 0.28]].forEach(([n, t]) => tom(c, { f: N(n), t, d: 0.35, g: 0.08, tipo: "triangle" })); return 0.7; },
      sair(c) { for (let i = 0; i < 4; i++) ruido(c, { t: i * 0.06, d: 0.07, g: 0.28 - i * 0.05, freq: 900 - i * 150, q: 0.8 }); tom(c, { f: 220, t: 0.05, d: 0.35, g: 0.08, glide: 0.5, tipo: "square", filtro: 900 }); return 0.5; },
      aviso(c) { [[83, 0], [88, 0.07], [95, 0.14]].forEach(([n, t]) => tom(c, { f: N(n), t, d: 0.22, g: 0.07, a: 0.004 })); return 0.4; },
      erro(c) { tom(c, { f: 330, d: 0.22, g: 0.16, glide: 0.45, tipo: "square", filtro: 1400 }); tom(c, { f: 165, t: 0.02, d: 0.25, g: 0.1, glide: 0.5, tipo: "square", filtro: 700 }); return 0.3; },
      menu(c) { ruido(c, { d: 0.05, g: 0.3, freq: 520, q: 1.2 }); tom(c, { f: 140, d: 0.06, g: 0.12, tipo: "square", filtro: 600 }); return 0.1; },
      clique(c) { ruido(c, { d: 0.03, g: 0.22, freq: 1700, q: 2.5 }); tom(c, { f: N(79), t: 0.005, d: 0.05, g: 0.05, tipo: "square", filtro: 2500 }); return 0.08; },
    },
    // Recados: bolhas, sininho de recado novo e um "plin-plon" anos 2000
    recados: {
      inicio(c) {
        const out = eco(c, 0.18, 0.22);
        [[72, 0], [76, 0.14], [79, 0.28], [84, 0.42], [88, 0.62]].forEach(([n, t]) => tom(c, { f: N(n), t, d: 0.7, g: 0.12, a: 0.004, glide: 1.01, saida: out }));
        pad(c, [60, 64, 67, 71], 0, 2, 0.04, 2400);
        return 2.2;
      },
      entrar(c) { tom(c, { f: 420, d: 0.12, g: 0.14, glide: 2.4 }); tom(c, { f: N(84), t: 0.1, d: 0.6, g: 0.1 }); tom(c, { f: N(91), t: 0.18, d: 0.6, g: 0.07 }); return 0.8; },
      sair(c) { tom(c, { f: N(88), d: 0.4, g: 0.09 }); tom(c, { f: N(81), t: 0.12, d: 0.45, g: 0.09 }); tom(c, { f: 700, t: 0.2, d: 0.2, g: 0.1, glide: 0.35 }); return 0.7; },
      aviso(c) { sino(c, N(91), 0, 0.8, 0.1); sino(c, N(86), 0.12, 0.9, 0.09); return 1; },
      erro(c) { tom(c, { f: N(62), d: 0.18, g: 0.14, tipo: "triangle" }); tom(c, { f: N(58), t: 0.16, d: 0.3, g: 0.14, tipo: "triangle" }); return 0.5; },
      menu(c) { tom(c, { f: 500, d: 0.08, g: 0.12, glide: 2.2 }); return 0.1; },
      clique(c) { tom(c, { f: 900, d: 0.05, g: 0.08, glide: 1.6 }); return 0.07; },
    },
    gnome: {
      inicio(c) { [[60, 0], [64, 0.18], [67, 0.36], [72, 0.54], [69, 0.8], [76, 1.0]].forEach(([n, t]) => marimba(c, N(n), t)); tom(c, { f: N(36), t: 0, d: 1.8, g: 0.1, a: 0.02 }); return 1.8; },
      entrar(c) { [[67, 0], [72, 0.12], [76, 0.24]].forEach(([n, t]) => marimba(c, N(n), t, 0.18)); return 0.8; },
      sair(c) { [[76, 0], [72, 0.12], [67, 0.24], [60, 0.4]].forEach(([n, t]) => marimba(c, N(n), t, 0.18)); return 0.9; },
      aviso(c) { tom(c, { f: 500, d: 0.18, g: 0.14, glide: 2.2 }); return 0.25; },
      erro(c) { ruido(c, { d: 0.08, g: 0.3, freq: 400, q: 1.2 }); tom(c, { f: N(50), d: 0.2, g: 0.12 }); return 0.3; },
      menu(c) { marimba(c, N(84), 0, 0.06); return 0.1; },
      clique(c) { ruido(c, { d: 0.015, g: 0.1, freq: 3500, q: 3 }); return 0.05; },
    },
    hypr: {
      inicio(c) { tom(c, { f: 110, d: 2.4, g: 0.12, glide: 4, tipo: "sawtooth", filtro: 1400, a: 0.3 }); pad(c, [57, 64, 69, 76], 0.6, 2.2, 0.05, 2600); return 2.8; },
      entrar(c) { tom(c, { f: 300, d: 0.35, g: 0.1, glide: 3, tipo: "triangle" }); return 0.4; },
      sair(c) { tom(c, { f: 900, d: 0.45, g: 0.1, glide: 0.3, tipo: "triangle" }); return 0.5; },
      aviso(c) { tom(c, { f: N(88), d: 0.1, g: 0.08, tipo: "triangle" }); tom(c, { f: N(95), t: 0.07, d: 0.16, g: 0.07, tipo: "triangle" }); return 0.3; },
      erro(c) { tom(c, { f: 160, d: 0.25, g: 0.14, tipo: "sawtooth", filtro: 700, glide: 0.6 }); return 0.3; },
      menu(c) { tom(c, { f: N(96), d: 0.04, g: 0.05, tipo: "triangle" }); return 0.06; },
      clique(c) { ruido(c, { d: 0.012, g: 0.09, freq: 5000, q: 4 }); return 0.05; },
    },
  };

  // ------------------------------------------------------------ arquivos da pessoa (IndexedDB)
  let dbP = null;
  const db = () => (dbP ||= new Promise((ok, erro) => {
    const r = indexedDB.open("tomalerda-sons", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("arquivos");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  }));
  const idb = async (modo, f) => { const d = await db(); return new Promise((ok, erro) => { const tx = d.transaction("arquivos", modo); const q = f(tx.objectStore("arquivos")); tx.oncomplete = () => ok(q?.result); tx.onerror = () => erro(tx.error); }); };
  const meus = new Map();       // "tema:evento" -> AudioBuffer
  const temMeu = new Set();     // chaves com arquivo próprio
  idb("readonly", (s) => s.getAllKeys()).then((ks) => { (ks || []).forEach((k) => temMeu.add(k)); desenharLista(); }).catch(() => {});
  async function bufferMeu(k) {
    if (meus.has(k)) return meus.get(k);
    const blob = await idb("readonly", (s) => s.get(k));
    if (!blob) return null;
    const buf = await ac().decodeAudioData(await blob.arrayBuffer());
    meus.set(k, buf);
    return buf;
  }
  async function guardarMeu(ev, arquivo) {
    const k = `${chave()}:${ev}`;
    if (arquivo.size > 4 * 1024 * 1024) { window.toast?.("Esse arquivo é grande demais (máximo 4 MB)."); return; }
    try { await ac().decodeAudioData(await arquivo.arrayBuffer()); }
    catch { window.toast?.("Não consegui ler esse arquivo de som. Tente MP3, WAV ou OGG."); return; }
    await idb("readwrite", (s) => s.put(arquivo, k));
    meus.delete(k); temMeu.add(k); desenharLista();
    tocar(ev, true);
  }
  async function apagarMeu(ev) {
    const k = `${chave()}:${ev}`;
    await idb("readwrite", (s) => s.delete(k));
    meus.delete(k); temMeu.delete(k); desenharLista();
  }

  // ------------------------------------------------------------ tocar
  const ultimo = {};
  // devolve quanto tempo (s) o som dura
  async function tocar(ev, forcar = false) {
    if (!forcar && (!cfg.on || !FULL.includes(tema()))) return 0;
    const c = ac(); if (!c) return 0;
    // o mesmo som várias vezes seguidas vira um só
    const agora = performance.now();
    if (!forcar && agora - (ultimo[ev] || 0) < 90) return 0;
    ultimo[ev] = agora;
    const k = `${chave()}:${ev}`;
    if (temMeu.has(k)) {
      try {
        const buf = await bufferMeu(k);
        if (buf) { const s = c.createBufferSource(); s.buffer = buf; s.connect(mestre); s.start(); return buf.duration; }
      } catch {}
    }
    const f = SONS[chave()]?.[ev];
    return f ? f(c) : 0;
  }

  // ------------------------------------------------------------ quando cada som toca
  const ligado = () => cfg.on;
  function alternar(v = !cfg.on) {
    cfg.on = v; salvar(); sincronizarUI();
    if (v) tocar("aviso");
    window.toast?.(v ? "Sons do tema ligados" : "Sons do tema desligados");
  }

  // abertura: quando a tela de abertura some (ou logo, se ela estiver desligada)
  let tocouInicio = false;
  const inicio = () => { if (!tocouInicio) { tocouInicio = true; tocar("inicio"); } };
  const sp = document.getElementById("splash");
  if (sp) new MutationObserver(() => { if (sp.classList.contains("out")) inicio(); }).observe(sp, { attributes: true, attributeFilter: ["class"] });
  addEventListener("load", () => setTimeout(() => { if (!document.getElementById("splash")) inicio(); }, 300));

  // entrar/sair da conta (a tela de entrada some ou volta)
  let travado = null;
  new MutationObserver(() => {
    const t = document.body.classList.contains("locked");
    if (travado !== null && t !== travado) tocar(t ? "sair" : "entrar");
    travado = t;
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

  // fechar o app: toca o som de sair antes de fechar de verdade
  let fechando = false;
  document.getElementById("wClose")?.addEventListener("click", (e) => {
    if (fechando || !cfg.on || !FULL.includes(tema())) return;
    e.stopImmediatePropagation(); e.preventDefault();
    fechando = true;
    Promise.resolve(tocar("sair", true)).then((d) => setTimeout(() => { document.getElementById("wClose").click(); fechando = false; }, Math.min(2200, (d || 0.5) * 1000)));
  }, true);

  // avisos (o balão/notificação de cada tema)
  const toastEl = document.getElementById("toast");
  if (toastEl) new MutationObserver(() => { if (toastEl.classList.contains("show")) tocar("aviso"); }).observe(toastEl, { attributes: true, attributeFilter: ["class"] });

  // erros: linha de erro no registro ou campo marcado como errado
  const logEl = document.getElementById("log");
  if (logEl) new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((n) => n.classList && /err|erro|error/.test(n.className)))) tocar("erro"); }).observe(logEl, { childList: true });
  new MutationObserver((ms) => { if (ms.some((m) => m.target.classList?.contains("bad") && !(m.oldValue || "").includes("bad"))) tocar("erro"); })
    .observe(document.body, { attributes: true, attributeFilter: ["class"], attributeOldValue: true, subtree: true });

  // trocar de página e abrir menus
  let pagina = null;
  document.querySelectorAll(".navItem").forEach((n) => new MutationObserver(() => {
    if (!n.classList.contains("active") || n.dataset.page === pagina) return;
    if (pagina !== null) tocar("clique");
    pagina = n.dataset.page;
  }).observe(n, { attributes: true, attributeFilter: ["class"] }));
  pagina = document.querySelector(".navItem.active")?.dataset.page || null;
  new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((n) => n.classList?.contains("fxDrop")))) tocar("menu"); }).observe(document.body, { childList: true });

  // ------------------------------------------------------------ Aparência: ligar, volume e trocar sons
  const opts = document.getElementById("fxOpts");
  let lista = null, chk = null, vol = null, nomeTema = null;
  if (opts) {
    const linha = document.createElement("div");
    linha.className = "fxOptRow fxSomRow";
    linha.innerHTML = `<span class="fxOptLbl">Sons</span>
      <label class="toggle" title="Ligar/desligar os sons do tema"><input type="checkbox" id="fxSomOn"><span></span></label>
      <div class="fxSomVol"><input type="range" id="fxSomVol" min="0" max="100" step="5" aria-label="Volume dos sons"><em id="fxSomVolV"></em></div>`;
    const linha2 = document.createElement("div");
    linha2.className = "fxOptRow fxSomRow";
    linha2.innerHTML = `<span class="fxOptLbl"></span><div><div class="fxSons" id="fxSons"></div><p class="fxSomHint">Clique pra ouvir. <b>Trocar</b> usa um arquivo seu (MP3, WAV ou OGG, até 4 MB) só neste tema e só neste PC. <span id="fxSomTema"></span></p></div>`;
    opts.append(linha, linha2);
    chk = linha.querySelector("#fxSomOn"); vol = linha.querySelector("#fxSomVol"); lista = linha2.querySelector("#fxSons"); nomeTema = linha2.querySelector("#fxSomTema");
    chk.addEventListener("change", () => alternar(chk.checked));
    vol.addEventListener("input", () => { cfg.vol = +vol.value; salvar(); linha.querySelector("#fxSomVolV").textContent = `${cfg.vol}%`; if (mestre) mestre.gain.value = (cfg.vol / 100) * 0.9; });
    vol.addEventListener("change", () => tocar("aviso", true));
  }
  const NOMES = { blocos: "Blocos", recados: "Recados", xp: "Windows XP", macos: "macOS", terminal: "Terminal", gnome: "Ubuntu · GNOME", hypr: "Arch · Hyprland" };
  function desenharLista() {
    if (!lista) return;
    const k = chave();
    if (nomeTema) nomeTema.textContent = NOMES[k] ? `(sons do ${NOMES[k]})` : "";
    lista.replaceChildren(...EVENTOS.map(([ev, nome]) => {
      const meu = temMeu.has(`${k}:${ev}`);
      const w = document.createElement("span");
      w.className = "fxSom" + (meu ? " meu" : "");
      w.innerHTML = `<button type="button" class="link" title="Ouvir"><svg viewBox="0 0 24 24"><path d="M7 5v14l11-7z" fill="currentColor" stroke="none"/></svg></button><span></span><button type="button" class="link">Trocar</button>${meu ? `<button type="button" class="link" title="Voltar ao som do tema">padrão</button>` : ""}`;
      w.querySelector("span").textContent = nome;
      const [ouvir, trocar, padrao] = w.querySelectorAll("button");
      ouvir.addEventListener("click", () => tocar(ev, true));
      trocar.addEventListener("click", () => {
        const inp = document.createElement("input");
        inp.type = "file"; inp.accept = "audio/*";
        inp.addEventListener("change", () => { if (inp.files[0]) guardarMeu(ev, inp.files[0]); });
        inp.click();
      });
      padrao?.addEventListener("click", () => apagarMeu(ev));
      return w;
    }));
  }
  function sincronizarUI() {
    if (chk) chk.checked = cfg.on;
    if (vol) { vol.value = cfg.vol; const v = document.getElementById("fxSomVolV"); if (v) v.textContent = `${cfg.vol}%`; }
    desenharLista();
  }
  new MutationObserver(sincronizarUI).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-de"] });
  sincronizarUI();

  window.tmSons = { tocar, ligado, alternar };
})();
