// animações (anime.js) das páginas novas: VPN, Meu perfil, Backup e as categorias do menu.
// Carrega depois do anim.js, então já respeita "Animações" desligado e o reduzir movimento.
(() => {
  if (!window.anime) return;
  const A = (alvo, p) => window.anime.animate(alvo, p);
  const { stagger } = window.anime;
  const visiveis = (raiz, sel) => [...raiz.querySelectorAll(sel)].filter((e) => e.offsetParent).slice(0, 30);
  const entrar = (els, extra = {}) => els.length && A(els, { opacity: [0, 1], translateY: [10, 0], duration: 420, delay: stagger(28), ease: "outCubic", ...extra });

  // ---- entrada das páginas novas (o anim.js cuida do resto: cartões, títulos, ícone)
  const PAGINAS = {
    vpn: ".vStats > div, .vSeg, .vNote",
    perfil: ".profTop, .profChip, .prof .miniStats > *",
    backup: "#cardBackup > *",
  };
  document.querySelectorAll(".page").forEach((p) => {
    const sel = PAGINAS[p.dataset.page];
    if (!sel) return;
    new MutationObserver((ms) => {
      if (p.classList.contains("active") && ms.some((m) => !m.oldValue?.includes("active"))) {
        entrar(visiveis(p, sel), { delay: stagger(35, { start: 120 }) });
        const av = p.querySelector(".profAvatar");
        if (av) A(av, { scale: [0.6, 1], rotate: [-8, 0], duration: 600, ease: "outBack" });
      }
    }).observe(p, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  });

  // ---- VPN: abas (a aba que abre entra em cascata)
  document.querySelectorAll(".vPane").forEach((p) => {
    new MutationObserver((ms) => {
      if (p.classList.contains("on") && ms.some((m) => !m.oldValue?.includes("on")))
        entrar(visiveis(p, ".vRow, .vT, .vProf, .vFilters > *, .card, .section, .vRules li"), { delay: stagger(24) });
    }).observe(p, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  });

  // ---- VPN: linhas que aparecem depois de um redesenho (servidores, alvos, perfis)
  ["vList", "sList", "vProfiles"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    new MutationObserver((ms) => {
      const novas = ms.flatMap((m) => [...m.addedNodes]).filter((n) => n.nodeType === 1 && n.matches?.(".vRow, .vT, .vProf"));
      if (novas.length && novas.length <= 80) entrar(novas.slice(0, 20), { translateY: [8, 0], duration: 360, delay: stagger(18) });
    }).observe(el, { childList: true });
  });

  // ---- VPN: estado da conexão (anel ao conectar, giro ao conectar-se, tremida no erro)
  const dot = document.getElementById("vDot");
  if (dot) {
    let giro;
    new MutationObserver((ms) => {
      if (!ms.some((m) => m.oldValue !== dot.className)) return;
      giro?.pause();
      const ico = dot.querySelector("svg");
      if (dot.classList.contains("on")) {
        const anel = Object.assign(document.createElement("span"), { className: "vRingFx" });
        dot.append(anel);
        A(anel, { scale: [1, 2.4], opacity: [0.7, 0], duration: 900, ease: "outCubic", onComplete: () => anel.remove() });
        ico && A(ico, { scale: [0.5, 1.15, 1], rotate: [-25, 0], duration: 650, ease: "outBack" });
      } else if (dot.classList.contains("wait")) {
        giro = ico && A(ico, { rotate: [0, 360], duration: 1400, ease: "linear", loop: true });
      } else if (dot.classList.contains("err")) {
        A(dot, { translateX: [0, -6, 6, -4, 4, 0], duration: 420, ease: "outQuad" });
      }
    }).observe(dot, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  }

  // ---- VPN: números que mudam dão um pulinho (IP, latência, tempo, tráfego)
  const stats = document.querySelector(".vStats");
  if (stats)
    new MutationObserver((ms) => {
      const vistos = new Set();
      ms.forEach((m) => {
        const b = (m.target.nodeType === 3 ? m.target.parentElement : m.target)?.closest("b");
        if (b && stats.contains(b) && !vistos.has(b)) { vistos.add(b); A(b, { opacity: [0.4, 1], translateY: [4, 0], duration: 320, ease: "outQuad" }); }
      });
    }).observe(stats, { characterData: true, childList: true, subtree: true });

  // ---- menu: categoria que abre faz os itens entrarem; a setinha gira junto (CSS)
  document.querySelectorAll(".navGroup").forEach((g) => {
    new MutationObserver((ms) => {
      if (!g.classList.contains("shut") && ms.some((m) => m.oldValue?.includes("shut")))
        A(g.querySelectorAll(".navItem"), { opacity: [0, 1], translateX: [-10, 0], duration: 320, delay: stagger(40), ease: "outCubic" });
    }).observe(g, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  });

  // ---- painel Atividade: entrada em cascata ao abrir o app e número que dá pulinho
  addEventListener("DOMContentLoaded", () => {
    A(".activity .actHead, .activity .st, .activity .now, .activity .logHead, .activity #log, .activity .danger", {
      opacity: [0, 1], translateY: [14, 0], duration: 560, delay: stagger(60, { start: 900 }), ease: "outExpo",
    });
  });
  const act = document.querySelector(".activity");
  if (act)
    new MutationObserver((ms) => {
      if (ms.some((m) => m.oldValue?.includes("running") !== act.classList.contains("running")))
        A(act, { scale: act.classList.contains("running") ? [1, 1.015, 1] : [1, 0.99, 1], duration: 520, ease: "outBack" });
    }).observe(act, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });

  // ---- estrela de favorito
  document.addEventListener("click", (e) => {
    const s = e.target.closest(".vStar");
    if (s) A(s.querySelector("svg") || s, { scale: [0.6, 1.3, 1], rotate: [-20, 0], duration: 500, ease: "outBack" });
  });
})();
