// ================= busca (Ctrl+K) =================
// Botão na barra do topo + atalho Ctrl+K. Procura em páginas, atalhos, cartões e
// opções do app e leva direto pra elas. O índice é montado lendo a própria tela.

(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ""}</svg>`;
  const LUPA = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>';

  // botão na barra do topo
  const tb = document.querySelector(".titlebar");
  if (tb && !$("tbBusca")) {
    const b = document.createElement("button");
    b.id = "tbBusca"; b.className = "tbBusca"; b.type = "button"; b.title = "Buscar (Ctrl+K)";
    b.innerHTML = `${LUPA}<span>Buscar no app</span><kbd>Ctrl K</kbd>`;
    tb.insertBefore(b, tb.querySelector(".lights"));
    b.addEventListener("click", abrir);
  }

  let indice = null;
  function montar() {
    const itens = [], visto = new Set();
    const add = (o) => { const k = `${o.page}|${o.focus || ""}|${norm(o.titulo)}`; if (!o.titulo || visto.has(k)) return; visto.add(k); itens.push(o); };
    const nomePag = (p) => (typeof PAGES !== "undefined" && PAGES[p]?.title) || p;
    // páginas
    document.querySelectorAll(".navItem[data-page]").forEach((n) => {
      const p = n.dataset.page;
      add({ tipo: "Página", ico: n.querySelector("svg")?.outerHTML || "", titulo: n.textContent.trim(), sub: (typeof PAGES !== "undefined" && PAGES[p]?.sub) || "", page: p });
    });
    // atalhos do Acesso rápido
    document.querySelectorAll(".hqChip[data-go]").forEach((c) => {
      add({ tipo: "Atalho", ico: c.querySelector("svg")?.outerHTML || "", titulo: c.textContent.trim(), sub: `${c.closest(".hqGrupo")?.querySelector("header b")?.textContent || ""} · ${nomePag(c.dataset.go)}`, page: c.dataset.go, focus: c.dataset.focus });
    });
    // cartões com título
    document.querySelectorAll(".page .card[id]").forEach((c) => {
      const t = c.querySelector(".cardHead b, .clnTopo b")?.textContent.trim();
      const p = c.closest(".page")?.dataset.page;
      if (t && p) add({ tipo: "Cartão", ico: svg("arrow"), titulo: t, sub: `${nomePag(p)}${c.querySelector(".cardHead small")?.textContent ? ` · ${c.querySelector(".cardHead small").textContent.trim()}` : ""}`, page: p, focus: c.id });
    });
    // opções (linhas com chave liga/desliga e afins)
    document.querySelectorAll(".page .switchRow, .page .option").forEach((r) => {
      const t = r.querySelector("b")?.textContent.trim();
      const p = r.closest(".page")?.dataset.page;
      if (t && p && !r.closest(".lkVelho")) add({ tipo: "Opção", ico: svg("sliders"), titulo: t, sub: `${nomePag(p)}${r.querySelector("small")?.textContent ? ` · ${r.querySelector("small").textContent.trim()}` : ""}`, page: p, el: r });
    });
    // temas
    document.querySelectorAll(".theme[data-t]").forEach((th) => add({ tipo: "Tema", ico: svg("palette"), titulo: `Tema ${th.querySelector("b")?.textContent.trim()}`, sub: "Aparência", page: "look", tema: th }));
    itens.forEach((o) => (o.chave = norm(`${o.titulo} ${o.sub} ${o.tipo}`)));
    return itens;
  }

  let res = [], sel = 0;
  function buscar(q) {
    const termos = norm(q).split(/\s+/).filter(Boolean);
    if (!termos.length) {
      res = indice.filter((o) => o.tipo === "Página");
    } else {
      res = indice
        .filter((o) => termos.every((t) => o.chave.includes(t)))
        .map((o) => ({ o, n: (norm(o.titulo).startsWith(termos[0]) ? 0 : norm(o.titulo).includes(termos[0]) ? 1 : 2) + ({ Página: 0, Atalho: 0.1, Cartão: 0.2, Opção: 0.3, Tema: 0.4 }[o.tipo] || 0) }))
        .sort((a, b) => a.n - b.n)
        .map((x) => x.o)
        .slice(0, 40);
    }
    sel = 0;
    pintar(q);
  }
  function pintar(q) {
    const lista = $("buscaLista");
    if (!res.length) { lista.innerHTML = `<p class="bsNada">Nada com “${esc(q)}”.</p>`; return; }
    let ultimoTipo = "";
    lista.innerHTML = res.map((o, i) => {
      const cab = o.tipo !== ultimoTipo ? `<small class="bsGrupo">${o.tipo === "Página" ? "Páginas" : o.tipo === "Atalho" ? "Atalhos" : o.tipo === "Cartão" ? "Cartões" : o.tipo === "Opção" ? "Opções" : "Temas"}</small>` : "";
      ultimoTipo = o.tipo;
      return `${cab}<button class="bsItem${i === sel ? " on" : ""}" data-i="${i}"><span class="bsIco">${o.ico}</span><span class="bsTxt"><b>${esc(o.titulo)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ""}</span><span class="bsIr">${svg("arrow")}</span></button>`;
    }).join("");
    lista.querySelector(".bsItem.on")?.scrollIntoView({ block: "nearest" });
  }
  function ir(o) {
    if (!o) return;
    fechar();
    if (o.tema) { go("look"); o.tema.click(); toast(`Tema ${o.tema.querySelector("b")?.textContent.trim()} aplicado.`); return; }
    if (o.focus) return go(o.page, o.focus);
    go(o.page);
    if (o.el) setTimeout(() => {
      const box = document.querySelector(".content"), r = o.el.getBoundingClientRect(), cr = box.getBoundingClientRect();
      box.scrollBy({ top: r.top - cr.top - Math.max(0, (cr.height - r.height) / 2), behavior: "smooth" });
      o.el.classList.remove("flash"); void o.el.offsetWidth; o.el.classList.add("flash");
    }, 60);
  }

  function abrir() {
    if ($("busca")) return;
    indice = montar();
    const el = document.createElement("div");
    el.id = "busca";
    el.innerHTML = `<div class="bsFundo"></div><div class="bsCaixa" role="dialog" aria-modal="true" aria-label="Buscar no app">
      <label class="bsCampo">${LUPA}<input id="buscaQ" placeholder="Buscar página, cartão, opção ou tema…" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></label>
      <div class="bsLista" id="buscaLista"></div>
      <footer class="bsRodape"><span><kbd>↑</kbd><kbd>↓</kbd> escolher</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Ctrl K</kbd> abre de qualquer lugar</span></footer></div>`;
    document.body.append(el);
    const q = $("buscaQ");
    q.addEventListener("input", () => buscar(q.value));
    q.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!res.length) return; sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + res.length) % res.length; pintar(q.value); }
      else if (e.key === "Enter") { e.preventDefault(); ir(res[sel]); }
      else if (e.key === "Escape") { e.preventDefault(); fechar(); }
    });
    el.querySelector(".bsFundo").addEventListener("click", fechar);
    $("buscaLista").addEventListener("click", (e) => { const b = e.target.closest(".bsItem"); if (b) ir(res[+b.dataset.i]); });
    $("buscaLista").addEventListener("mousemove", (e) => { const b = e.target.closest(".bsItem"); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; $("buscaLista").querySelectorAll(".bsItem").forEach((x) => x.classList.toggle("on", +x.dataset.i === sel)); } });
    buscar("");
    requestAnimationFrame(() => el.classList.add("on"));
    q.focus();
  }
  function fechar() { const el = $("busca"); if (!el) return; el.classList.remove("on"); setTimeout(() => el.remove(), 160); }

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      if ($("gate") && !$("gate").hidden && getComputedStyle($("gate")).display !== "none") return; // ainda na tela de entrada
      e.preventDefault();
      $("busca") ? fechar() : abrir();
    }
  });
  window.tmBusca = abrir;
})();
