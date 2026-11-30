// ================= galeria de temas =================
// Na Aparência, a grade antiga de temas vira um cartão "seu tema" + uma galeria
// em janela, com busca e filtros. A galeria só aperta os botões .theme antigos
// (10-aparencia.js), então salvar e aplicar continua do mesmo jeito.

(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ""}</svg>`;
  const pg = document.querySelector('.page[data-page="look"]');
  if (!pg) return;

  const DESC = {
    preto: "Escuro puro, contraste alto e nada de cor no caminho.",
    rosa: "O tomalerda de sempre: rosa vivo sobre fundo vinho.",
    azul: "Azul elétrico com fundo de madrugada.",
    roxo: "Roxo profundo, cara de noite de jogo.",
    vermelho: "Vermelho quente, pra quem gosta de chamar atenção.",
    cinza: "Neutro e calmo, sem distrair.",
    menta: "Verde menta fresco no escuro.",
    dourado: "Dourado e âmbar, meio de luxo.",
    oceano: "Ciano de fundo do mar.",
    kitty: "Rosa, laços e muito fofo.",
    aranha: "Vermelho e azul da teia, com o desenho no fundo.",
    zerotwo: "Rosa e vermelho intensos, com chifrinhos.",
    naruto: "Laranja ninja e o redemoinho da folha.",
    onepiece: "Amarelo de chapéu de palha e vermelho pirata.",
    dexter: "Vermelho sangue no preto. Arrumadinho demais.",
    rick: "Verde portal e roxo de outra dimensão.",
    aventura: "Azul céu e amarelo, cores de desenho.",
    tokyoghoul: "Preto, branco e vermelho de máscara.",
    macos: "Barra de menu, dock, janelas e controles de Mac.",
    terminal: "Tudo em texto, como um prompt do Windows.",
    linux: "Arch com Hyprland ou Ubuntu com GNOME.",
    xp: "Luna azul, menu Iniciar, relógio e o morro verde.",
    blocos: "Mundo de blocos em pixel: botões de pedra, barra de 9 atalhos e sons de bloco.",
    recados: "Rede social dos anos 2000: caixas brancas, links azuis, sorte do dia e sons de bolha.",
  };
  const CATS = [["todos", "Todos"], ["cores", "Cores"], ["personagens", "Personagens"], ["completos", "Temas completos"]];

  // lê os temas dos botões que já existem
  const grades = [...pg.querySelectorAll(".themes")];
  // pela seção onde o botão está (o emoji do cartão some quando a imagem do tema carrega)
  const catDe = (g) => {
    if (g.querySelector(".theme.full")) return "completos";
    let p = g.previousElementSibling;
    while (p && !p.classList.contains("section")) p = p.previousElementSibling;
    return /personage|character/i.test(p?.textContent || "") ? "personagens" : "cores";
  };
  const temas = grades.flatMap((g) => [...g.querySelectorAll(".theme")].map((b) => ({
    id: b.dataset.t, nome: b.querySelector("b")?.textContent.trim() || b.dataset.t, cat: catDe(g), btn: b,
    c0: b.style.getPropertyValue("--c0"), c1: b.style.getPropertyValue("--c1"), c2: b.style.getPropertyValue("--c2"),
  })));
  if (!temas.length) return;

  // esconde a grade antiga (fica no HTML pros cliques e pro tema salvo)
  grades.forEach((g) => { g.classList.add("lkVelho"); const t = g.previousElementSibling; if (t?.classList.contains("section")) t.classList.add("lkVelho"); });
  pg.querySelector(".fullHint")?.classList.add("lkVelho");
  pg.querySelectorAll(".fullHint + .themes").forEach((g) => g.classList.add("lkVelho"));
  pg.querySelectorAll("p.section").forEach((p) => { if (p.textContent.trim() === "Temas completos") p.classList.add("lkVelho"); });

  const foto = (t) => (typeof THEME_PIC !== "undefined" && THEME_PIC[t.id]) || "";
  const mock = (t) => `
    <span class="lkMock" style="--m0:${t.c0};--m1:${t.c1};--m2:${t.c2}">
      <span class="lkMLado"><i></i><i></i><i></i><i></i></span>
      <span class="lkMMeio"><span class="lkMTopo"><i></i><i></i></span><span class="lkMCards"><i></i><i></i></span><span class="lkMLinha"></span></span>
      ${foto(t) ? `<img src="${esc(foto(t))}" alt="" draggable="false" onerror="this.remove()">` : ""}
    </span>`;

  // ---------------------------------------------------------------- cartão do tema atual
  const atual = document.createElement("div");
  atual.className = "card lkAtual";
  atual.innerHTML = `<div class="lkAtualMock" id="lkAtualMock"></div>
    <div class="lkAtualTxt"><small>SEU ESTILO, SEU PAINEL</small><b id="lkAtualNome"></b><span id="lkAtualDesc"></span></div>
    <button class="ghost lkExplorar" id="lkExplorar">${svg("palette")}Explorar temas${svg("arrow")}</button>`;
  const primeiro = grades[0].previousElementSibling?.classList.contains("section") ? grades[0].previousElementSibling : grades[0];
  primeiro.before(atual);
  const pintarAtual = () => {
    const t = temas.find((x) => x.id === look.theme) || temas[0];
    $("lkAtualMock").innerHTML = mock(t);
    $("lkAtualNome").textContent = t.nome;
    $("lkAtualDesc").textContent = DESC[t.id] || "";
  };
  pintarAtual();
  new MutationObserver(pintarAtual).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  // ---------------------------------------------------------------- galeria
  let filtro = "todos", busca = "", inicial = null;
  function cartoes() {
    const q = busca.trim().toLowerCase();
    const lista = temas.filter((t) => (filtro === "todos" || t.cat === filtro) && (!q || `${t.nome} ${DESC[t.id] || ""}`.toLowerCase().includes(q)));
    $("lkConta").textContent = `${lista.length} ${lista.length === 1 ? "opção" : "opções"}`;
    $("lkGrade").innerHTML = lista.length ? lista.map((t, i) => `
      <button class="lkCartao${t.id === look.theme ? " on" : ""}" data-t="${esc(t.id)}" style="--d:${Math.min(i, 12) * 25}ms">
        ${mock(t)}
        ${t.id === look.theme ? `<span class="lkUso">${svg("check")}Em uso</span>` : ""}
        <span class="lkInfo"><b>${esc(t.nome)}${t.cat === "completos" ? `<em>completo</em>` : ""}</b><span class="lkCores"><i style="background:${t.c0}"></i><i style="background:${t.c1}"></i><i style="background:${t.c2}"></i></span></span>
        <small>${esc(DESC[t.id] || "")}</small>
      </button>`).join("") : `<p class="lkNada">Nenhum tema com “${esc(busca)}”.</p>`;
  }
  function abrir() {
    inicial = look.theme;
    const el = document.createElement("div");
    el.id = "lkGaleria";
    el.innerHTML = `
      <div class="lkFundo"></div>
      <div class="lkJanela" role="dialog" aria-modal="true" aria-labelledby="lkTitulo">
        <header class="lkTopo">
          <span class="lkTIco">${svg("palette")}</span>
          <div><small>PERSONALIZAÇÃO</small><h2 id="lkTitulo">Um tomalerda com a sua cara.</h2><p>Clique num tema pra ver na hora. Ele já fica salvo.</p></div>
          <button class="lkX" title="Fechar">${svg("close")}</button>
        </header>
        <div class="lkCorpo">
          <div class="lkFiltros">
            <label class="lkBusca"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg><input id="lkBusca" placeholder="Buscar um tema…" autocomplete="off"></label>
            <div class="lkChips">${CATS.map(([k, n]) => `<button data-cat="${k}"${k === filtro ? ' class="on"' : ""}>${n}</button>`).join("")}</div>
          </div>
          <section class="lkHero">
            <div><small>${svg("star")}6 TEMAS QUE MUDAM TUDO</small><h3>Temas completos</h3><p>macOS, Terminal, Linux, Windows XP, Blocos e Recados trocam a abertura, os menus, a janela, os controles e os sons do app.</p>
              <button class="lkHeroBtn" data-cat="completos">Ver os temas completos ${svg("arrow")}</button></div>
            <div class="lkHeroFotos">${["macos", "terminal", "linux", "xp", "blocos", "recados"].map((k, i) => `<img src="temas/${k}.png" alt="" style="--i:${i}" draggable="false" onerror="this.remove()">`).join("")}</div>
          </section>
          <div class="lkTitGrade"><b>Explore os temas</b><small id="lkConta"></small></div>
          <div class="lkGrade" id="lkGrade"></div>
        </div>
        <footer class="lkRodape"><span>${svg("check")}Prévia ao vivo · o tema fica salvo sozinho</span><button class="ghost small lkDesfazer" hidden>Voltar pro anterior</button><button class="lkOk">Concluir ${svg("arrow")}</button></footer>
      </div>`;
    document.body.append(el);
    cartoes();
    const desfazer = el.querySelector(".lkDesfazer");
    el.querySelector(".lkFundo").addEventListener("click", fechar);
    el.querySelector(".lkX").addEventListener("click", fechar);
    el.querySelector(".lkOk").addEventListener("click", fechar);
    desfazer.addEventListener("click", () => { temas.find((t) => t.id === inicial)?.btn.click(); desfazer.hidden = true; cartoes(); });
    el.querySelector("#lkBusca").addEventListener("input", (e) => { busca = e.target.value; cartoes(); });
    el.addEventListener("click", (e) => {
      const c = e.target.closest("[data-cat]");
      if (c) { filtro = c.dataset.cat; el.querySelectorAll(".lkChips button").forEach((b) => b.classList.toggle("on", b.dataset.cat === filtro)); cartoes(); if (c.classList.contains("lkHeroBtn")) $("lkTitulo").closest(".lkJanela").querySelector(".lkTitGrade").scrollIntoView({ behavior: "smooth" }); return; }
      const k = e.target.closest(".lkCartao");
      if (k && k.dataset.t !== look.theme) { temas.find((t) => t.id === k.dataset.t)?.btn.click(); desfazer.hidden = k.dataset.t === inicial; cartoes(); }
    });
    document.addEventListener("keydown", tecla);
    requestAnimationFrame(() => el.classList.add("on"));
    setTimeout(() => el.querySelector("#lkBusca")?.focus(), 80);
  }
  const tecla = (e) => { if (e.key === "Escape") fechar(); };
  function fechar() {
    const el = $("lkGaleria"); if (!el) return;
    document.removeEventListener("keydown", tecla);
    el.classList.remove("on"); el.classList.add("sai");
    setTimeout(() => el.remove(), 240);
    pintarAtual();
  }
  $("lkExplorar").addEventListener("click", abrir);
  window.tmGaleriaTemas = abrir;
})();
