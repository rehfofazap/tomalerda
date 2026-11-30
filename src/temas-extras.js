// Temas completos "Blocos" (mundo de blocos em pixel) e "Recados" (rede social dos anos 2000).
// Tudo desenhado aqui: as texturas são geradas na hora (canvas), sem arquivo de jogo ou site.
// Igual aos outros temas completos: o que é criado tem a classe "fx fx-<tema>" e o CSS só
// mostra no tema certo. As ações só chamam o que o app já tem (go, toast, os botões da janela).
(() => {
  const root = document.documentElement;
  const tema = () => root.dataset.theme;
  const $q = (s) => document.querySelector(s);
  const $all = (s) => [...document.querySelectorAll(s)];
  const byId = (id) => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const ir = (p) => { if (typeof go === "function") go(p); };
  const ativa = () => $q(".navItem.active")?.dataset.page || "home";
  const nomeDe = (p) => $q(`.navItem[data-page="${p}"] span`)?.textContent.trim() || $q(`.navItem[data-page="${p}"]`)?.textContent.trim() || p;
  const icone = (p) => $q(`.navItem[data-page="${p}"] svg`)?.outerHTML || "";
  const on = (id) => !!byId(id)?.classList.contains("on");
  const bar = $q(".titlebar");
  if (!bar) return;

  // ================================================================= texturas em pixel (16x16, geradas)
  function textura(cores, { semente = 1, faixa = null, tabuas = false } = {}) {
    const c = document.createElement("canvas"); c.width = c.height = 16;
    const g = c.getContext("2d");
    let s = semente;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let cor = cores[Math.floor(rnd() * cores.length)];
      if (faixa && y < faixa.altura + (rnd() < 0.5 ? 1 : 0)) cor = faixa.cores[Math.floor(rnd() * faixa.cores.length)];
      if (tabuas && (y % 4 === 3)) cor = tabuas;
      g.fillStyle = cor; g.fillRect(x, y, 1, 1);
    }
    return `url("${c.toDataURL()}")`;
  }
  const TEX = {
    terra: textura(["#866043", "#79553a", "#966c4a", "#6b4a32", "#8b6446", "#5d4330"], { semente: 7 }),
    grama: textura(["#866043", "#79553a", "#966c4a", "#6b4a32"], { semente: 11, faixa: { altura: 4, cores: ["#5d9b3a", "#6aab44", "#4f8a30", "#79bb52"] } }),
    pedra: textura(["#7f7f7f", "#747474", "#8a8a8a", "#6b6b6b", "#959595", "#7a7a7a"], { semente: 3 }),
    escura: textura(["#3d3d43", "#45454c", "#36363b", "#4d4d55", "#2f2f34"], { semente: 5 }),
    neve: textura(["#f0f6fb", "#e6eef5", "#fafdff", "#dbe6ef", "#eef4f9"], { semente: 9 }),
    tabua: textura(["#a2824e", "#9a7a48", "#ad8b55", "#8f7041"], { semente: 13, tabuas: "#6e5532" }),
  };
  Object.entries(TEX).forEach(([k, v]) => root.style.setProperty(`--bx-${k}`, v));

  // ================================================================= Blocos
  const bx = {};
  {
    // título na barra do topo
    const t = el("div", "fx fx-blocos bxTopo", `<span class="bxCubo" aria-hidden="true"><i></i><i></i><i></i></span><b>tomalerda</b><span class="bxPag"></span>`);
    t.setAttribute("data-tauri-drag-region", "");
    t.querySelectorAll("*").forEach((x) => x.setAttribute("data-tauri-drag-region", ""));
    bar.prepend(t);
    bx.pag = t.querySelector(".bxPag");

    // barra de atalhos embaixo (9 espaços) + barra de experiência = progresso da tarefa
    const HOT = ["home", "dm", "servers", "keyword", "media", "calls", "backup", "look", "prefs"];
    const hot = el("div", "fx fx-blocos bxHot");
    const xp = el("div", "bxXp", `<i></i><b></b>`);
    const slots = el("div", "bxSlots");
    bx.slots = HOT.filter((p) => $q(`.navItem[data-page="${p}"]`)).map((p, i) => {
      const b = el("button", "bxSlot", `${icone(p)}<em>${i + 1}</em>`);
      b.type = "button"; b.dataset.p = p; b.title = `${nomeDe(p)} (${i + 1})`;
      b.addEventListener("click", () => ir(p));
      slots.append(b);
      return b;
    });
    // ---- sprites em pixel (desenho próprio): coração, armadura, coxinha e o gato
    const sprite = (linhas, pal) => {
      const w = Math.max(...linhas.map((l) => l.length)), h = linhas.length;
      let r = "";
      linhas.forEach((l, y) => [...l].forEach((c, x) => { if (pal[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[c]}"/>`; }));
      return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${r}</svg>`)}")`;
    };
    const CORACAO = [".kk...kk.", "kwrk.krrk", "krrrkrrrk", "krrrrrrdk", ".krrrrdk.", "..krrdk..", "...kdk...", "....k...."];
    const ARMADURA = [".kkk.kkk.", "kwwwkwwwk", "kwwwwwwwk", ".kwwwwwk.", ".kwwwwwk.", ".kwwwwgk.", ".kwwgggk.", ".kkkkkkk."];
    const COXA = ["......kk.", ".....kwwk", "....kbbk.", "..kkbbk..", ".kmmmk...", "kmmmmk...", "kmmdmk...", "kmddk....", ".kkk....."];
    const GATO = [
      ".g...g..................",
      ".gg.gg..................",
      ".ggggg...............GG.",
      "gweggeg..............G..",
      "gwwwwwg.ggGggGggGgg..G..",
      ".gwpwgrgggggggggggggGG..",
      "..gwwgrgggGggGggGgggg...",
      "...ggggggggggggggggg....",
      "...ww.ww.........ww.ww..",
    ];
    const S = {
      cheio: sprite(CORACAO, { k: "#1b0000", r: "#e8211c", d: "#9c0c0c", w: "#ffd6d6" }),
      vazio: sprite(CORACAO, { k: "#1b0000", r: "#3b1010", d: "#2a0a0a", w: "#4a1515" }),
      arm: sprite(ARMADURA, { k: "#1c1c22", w: "#e9e9f0", g: "#b5b5c2" }),
      armV: sprite(ARMADURA, { k: "#1c1c22", w: "#4a4a50", g: "#3c3c42" }),
      coxa: sprite(COXA, { k: "#1e0f05", w: "#f4f0e0", b: "#d6ccb0", m: "#b4561e", d: "#7c2f12" }),
      coxaV: sprite(COXA, { k: "#1e0f05", w: "#5a5448", b: "#4a4438", m: "#3e2a1c", d: "#2e1e14" }),
      gato: sprite(GATO, { g: "#9a9a9a", G: "#5c5c5c", w: "#f0f0f0", e: "#3f7a33", p: "#e58fb0", r: "#c22d2d" }),
    };
    Object.entries(S).forEach(([k, v]) => root.style.setProperty(`--bxs-${k}`, v));
    const hud = el("div", "bxHud", `<div class="bxHudE"><div class="bxLinha" data-l="arm"></div><div class="bxLinha" data-l="vida"></div></div><b class="bxNivel"></b><div class="bxHudD"><div class="bxLinha" data-l="fome"></div></div>`);
    bx.linha = (k, n, cheio, vazio) => { hud.querySelector(`[data-l="${k}"]`).innerHTML = Array.from({ length: 10 }, (_, i) => `<i style="background-image:var(--bxs-${i < n ? cheio : vazio})"></i>`).join(""); };
    bx.hud = hud;
    const dica = el("div", "bxDica");
    hot.append(dica, hud, xp, slots);
    document.body.append(hot);
    bx.xp = xp; bx.dica = dica;
    let dicaT = null;
    bx.mostrarDica = (txt) => { dica.textContent = txt; dica.classList.remove("on"); void dica.offsetWidth; dica.classList.add("on"); clearTimeout(dicaT); dicaT = setTimeout(() => dica.classList.remove("on"), 1800); };

    // teclas 1–9 trocam de espaço (fora de campos de texto)
    addEventListener("keydown", (e) => {
      if (tema() !== "blocos" || e.ctrlKey || e.altKey || e.metaKey || document.body.classList.contains("locked")) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]") || byId("busca") || byId("lkGaleria")) return;
      const n = +e.key;
      if (n >= 1 && n <= bx.slots.length) { e.preventDefault(); ir(bx.slots[n - 1].dataset.p); }
    });
    // rodinha do mouse em cima da barra também troca
    slots.addEventListener("wheel", (e) => {
      e.preventDefault();
      const i = bx.slots.findIndex((b) => b.classList.contains("on"));
      const n = (Math.max(0, i) + (e.deltaY > 0 ? 1 : -1) + bx.slots.length) % bx.slots.length;
      ir(bx.slots[n].dataset.p);
    }, { passive: false });

    // frases amarelas da abertura e da entrada (próprias)
    const FRASES = ["Agora com clonar servidor!", "Bloco por bloco!", "Feito no Brasil!", "Ctrl+K pra buscar!", "Também tem VPN!", "Limpa até o fim!", "Sem lag!", "100% pixel!", "Ouça os sons!", "Por @rehfofazap!", "Aperte 1 a 9!", "Tem modo ausente!"];
    const frase = FRASES[Math.floor(Math.random() * FRASES.length)];
    $all(".bxFrase").forEach((f) => (f.textContent = frase));
    const gb = byId("gate")?.querySelector(".gateHead");
    if (gb) gb.append(el("span", "fx fx-blocos bxFrase bxFraseGate", frase));
  }

  // ================================================================= Recados (rede social anos 2000)
  const rc = {};
  {
    const LOGO = `<span class="rcLogoTxt">tomalerda</span>`;
    // ---- barra do topo: logo, abas, Sair e a pesquisa
    const LINKS = [["home", "Início"], ["perfil", "Perfil"], ["dm", "Página de Recados"], ["friends", "Amigos"], ["servers", "Comunidades"]];
    const t = el("div", "fx fx-recados rcTopo");
    t.innerHTML = `<span class="rcLogo">${LOGO}</span><div class="rcLinks"></div><button type="button" class="rcSair">Sair</button><label class="rcPesq"><input placeholder="pesquisa do tomalerda" spellcheck="false"><button type="button" title="Pesquisar"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="m20 20-5-5"/></svg></button></label>`;
    t.setAttribute("data-tauri-drag-region", "");
    rc.links = LINKS.filter(([p]) => $q(`.navItem[data-page="${p}"]`)).map(([p, n]) => {
      const a = el("button", "", n); a.type = "button"; a.dataset.p = p;
      a.addEventListener("click", () => ir(p));
      t.querySelector(".rcLinks").append(a);
      return a;
    });
    t.querySelector(".rcLogo").addEventListener("click", () => ir("home"));
    t.querySelector(".rcSair").addEventListener("click", () => byId("swapBtn")?.click());
    const pq = t.querySelector(".rcPesq input");
    const pesquisar = () => {
      const q = pq.value.trim(); pq.value = "";
      window.tmBusca?.();
      if (q) setTimeout(() => { const i = byId("buscaQ"); if (i) { i.value = q; i.dispatchEvent(new Event("input")); } }, 30);
    };
    pq.addEventListener("keydown", (e) => { if (e.key === "Enter") pesquisar(); });
    t.querySelector(".rcPesq button").addEventListener("click", pesquisar);
    bar.prepend(t);

    // ---- coluna da esquerda: a foto grande em cima do menu
    const foto = el("div", "fx fx-recados rcFoto", `<img alt=""><b></b><small></small>`);
    byId("sidebar")?.querySelector(".brand")?.after(foto);
    rc.foto = foto;

    // ---- Início: Bem-vindo + números + recado do dia, e na direita amigos e comunidades
    const RECADOS = [
      "Hoje é um bom dia pra fazer backup antes de limpar.",
      "Um amigo antigo vai lembrar de você.",
      "Mensagem apagada não volta: pense duas vezes.",
      "Sua paciência vai ser recompensada até o fim da semana.",
      "Alguém quer muito te mandar um recado hoje.",
      "Organizar a bagunça traz paz. Comece pelos privados.",
      "Uma comunidade nova vai te fazer rir.",
      "Seu próximo servidor vai ser o melhor de todos.",
      "Não deixe pra amanhã o que o modo ausente faz por você.",
      "Quem tem amigo tem tudo. Até call às 3 da manhã.",
      "A sorte favorece quem lê os avisos antes de clicar.",
      "Hoje é dia de deixar um recado pra quem você gosta.",
    ];
    const d = new Date();
    const recado = RECADOS[(d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % RECADOS.length];
    const ICO = {
      recados: '<svg viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" fill="#fff" stroke="#8a8a8a"/><path d="M4 12 12 4l1.5 1.5-8 8H4z" fill="#f2c94c" stroke="#a07a10"/><path d="M4 12v1.5h1.5" fill="#e88"/></svg>',
      fotos: '<svg viewBox="0 0 16 16"><rect x="1.5" y="4" width="13" height="9" rx="1" fill="#ddd" stroke="#777"/><rect x="5" y="2.5" width="4" height="2" fill="#999"/><circle cx="8" cy="8.5" r="2.6" fill="#7fa7d9" stroke="#456"/></svg>',
      fas: '<svg viewBox="0 0 16 16"><path d="m8 1.5 2 4.3 4.6.5-3.4 3.1 1 4.6L8 11.6 3.8 14l1-4.6L1.4 6.3 6 5.8z" fill="#f7d33a" stroke="#b58a00"/></svg>',
      msgs: '<svg viewBox="0 0 16 16"><rect x="1.5" y="3.5" width="13" height="9" fill="#fff" stroke="#6b7c99"/><path d="m1.5 3.5 6.5 5 6.5-5" fill="none" stroke="#6b7c99"/></svg>',
    };
    const carinha = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="#f7cf3c" stroke="#c7951a"/><circle cx="5.8" cy="6.6" r=".9" fill="#5a3b00"/><circle cx="10.2" cy="6.6" r=".9" fill="#5a3b00"/><path d="M5 9.4q3 3 6 0" fill="none" stroke="#5a3b00" stroke-width="1.1"/></svg>';
    const gelo = '<svg viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" rx="2.5" fill="#bfe8ff" stroke="#3aa0d8"/><path d="M4.5 5.5h4" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>';
    const coracao = '<svg viewBox="0 0 16 16"><path d="M8 14S1.5 9.8 1.5 5.6A3.3 3.3 0 0 1 8 4a3.3 3.3 0 0 1 6.5 1.6C14.5 9.8 8 14 8 14z" fill="#e8344a" stroke="#a5122a"/></svg>';
    const home = $q('.page[data-page="home"]');
    const grade = el("div", "fx fx-recados rcGrade");
    grade.innerHTML = `
      <div class="rcCentro">
        <section class="rcBox rcBemvindo">
          <h2>Bem-vindo, <span class="rcNome">visitante</span></h2>
          <div class="rcNums">
            <button type="button" data-go="dm"><small>recados</small><span>${ICO.recados}<b data-n="pvs">—</b></span></button>
            <button type="button" data-go="servers"><small>comunidades</small><span>${ICO.fotos}<b data-n="servidores">—</b></span></button>
            <button type="button" data-go="friends"><small>fãs</small><span>${ICO.fas}<b data-n="amigos">—</b></span></button>
            <button type="button" data-go="perfil"><small>conexões</small><span>${ICO.msgs}<b data-n="conexoes">—</b></span></button>
            <div class="rcNota"><small>confiável</small><span>${carinha.repeat(3)}</span></div>
            <div class="rcNota"><small>legal</small><span>${gelo.repeat(3)}</span></div>
            <div class="rcNota"><small>sexy</small><span>${coracao.repeat(3)}</span></div>
          </div>
          <p class="rcDoDia"><b>RECADO DO DIA:</b> <span></span></p>
          <div class="rcPostar"><span>Clique pra limpar suas mensagens, sair de servidores ou fazer um backup.</span>
            <div><button type="button" class="rcBtn" data-go="dm">limpar</button><button type="button" class="rcBtn" data-go="backup">backup</button><em>scrapbook</em></div></div>
        </section>
      </div>
      <div class="rcDireita">
        <section class="rcBox rcAmigos"><h3>meus amigos <small>(<span data-n="amigos">0</span>)</small></h3><div class="rcMosaico" data-lista="amigos"></div>
          <p class="rcVer"><button type="button" class="rcLink" data-go="friends">ver todos</button> <button type="button" class="rcLink" data-go="friends">gerenciar</button></p></section>
        <section class="rcBox rcComus"><h3>minhas comunidades <small>(<span data-n="servidores">0</span>)</small></h3><div class="rcMosaico" data-lista="servidores"></div>
          <p class="rcVer"><button type="button" class="rcLink" data-go="servers">ver todas</button> <button type="button" class="rcLink" data-go="leave">gerenciar</button></p></section>
      </div>`;
    grade.querySelector(".rcDoDia span").textContent = recado;
    grade.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) ir(b.dataset.go); });
    home?.prepend(grade);
    rc.grade = grade;

    const num = (k, v) => grade.querySelectorAll(`[data-n="${k}"]`).forEach((x) => (x.textContent = v == null ? "—" : Number(v).toLocaleString("pt-BR")));
    const mosaico = (k, itens) => {
      const m = grade.querySelector(`[data-lista="${k}"]`);
      m.innerHTML = itens.length ? itens.slice(0, 9).map((x) => `<button type="button" class="rcQ" title="${String(x.nome).replace(/"/g, "&quot;")}" data-go="${k === "amigos" ? "friends" : "servers"}"><span class="rcQi">${x.img ? `<img src="${x.img}" alt="" loading="lazy" onerror="this.remove()">` : ""}<i>${String(x.nome).trim().charAt(0).toUpperCase() || "?"}</i></span><span class="rcQn"></span></button>`).join("") : `<p class="rcVazio">${k === "amigos" ? "Conecte a conta pra ver seus amigos." : "Conecte a conta pra ver suas comunidades."}</p>`;
      m.querySelectorAll(".rcQn").forEach((n, i) => (n.textContent = itens[i].nome));
    };
    mosaico("amigos", []); mosaico("servidores", []);
    let carregadoPara = null;
    rc.carregar = async () => {
      if (tema() !== "recados" || typeof state === "undefined" || !state.token || (typeof isBot === "function" && isBot())) return;
      if (carregadoPara === state.token) return;
      carregadoPara = state.token;
      try {
        const p = await invoke("my_profile", { token: state.token, isBot: false });
        num("conexoes", p.connections?.length ?? 0);
        if (p.avatar_url) rc.fotoUrl = p.avatar_url;
        sincronizar();
      } catch {}
      try {
        const a = await invoke("amigos_vitrine", { token: state.token });
        num("amigos", a.total);
        mosaico("amigos", a.lista.map((x) => ({ nome: x.nome, img: x.avatar })));
      } catch {}
      try {
        const s = await invoke("listar_servidores", { token: state.token, isBot: false });
        num("servidores", s.length);
        mosaico("servidores", s.map((x) => ({ nome: x.name, img: x.icon_url })));
      } catch {}
      try { const pv = await invoke("contar_pvs", { token: state.token }); num("pvs", pv); } catch {}
    };
  }

  // ---- tela de entrada (Recados): logo grande à esquerda, entrada à direita, rodapé
  {
    const gate = byId("gate"), box = gate?.querySelector(".gateBox");
    if (gate && box) {
      const esq = el("div", "fx fx-recados rcGateEsq", `<span class="rcGateLogo"><span class="rcLogoTxt">tomalerda</span><sup>beta</sup></span>
        <p><b>Limpe</b> suas mensagens, privados e servidores do Discord</p>
        <p><b>Proteja</b> quem importa com a whitelist e o backup</p>
        <p><b>Organize</b> seus amigos, calls e comunidades num lugar só</p>`);
      const tit = el("div", "fx fx-recados rcGateTit", `Entre no <b>tomalerda</b> com sua<br><span class="rcDc">conta do Discord</span>`);
      box.prepend(tit);
      const novo = el("div", "fx fx-recados rcGateNovo", `<span>Ainda não sabe pegar o token?</span><button type="button" class="rcLink">VEJA COMO</button>`);
      novo.querySelector("button").addEventListener("click", () => byId("gateHelp")?.click() || $q(".gateAjuda")?.click());
      const rod = el("div", "fx fx-recados rcGateRod", `©${new Date().getFullYear()} tomalerda - <u>Sobre o tomalerda</u> - <u>Central de segurança</u> - <u>Privacidade</u> - <u>Termos</u>`);
      gate.prepend(esq);
      box.after(novo);
      gate.append(rod);
    }
  }
  // ================================================================= abertura dos dois
  {
    const barra = byId("spBar");
    const bxBarra = $q(".boot-blocos .bxBarra i"), rcBarra = $q(".boot-recados .rcBarra i");
    const bxEtapa = $q(".boot-blocos .bxEtapa");
    const ETAPAS = [[0, "Gerando o mundo"], [30, "Carregando o terreno"], [65, "Preparando os blocos"], [92, "Entrando no mundo"]];
    const desenhar = (pct) => {
      if (tema() === "blocos") {
        if (bxBarra) bxBarra.style.width = `${pct}%`;
        if (bxEtapa) bxEtapa.textContent = [...ETAPAS].reverse().find(([p]) => pct >= p)[1];
      }
      if (tema() === "recados" && rcBarra) rcBarra.style.width = `${pct}%`;
    };
    if (barra) { new MutationObserver(() => desenhar(parseFloat(barra.style.width) || 0)).observe(barra, { attributes: true, attributeFilter: ["style"] }); desenhar(0); }
  }

  // ================================================================= imagens da pessoa (logo e fundo)
  // Ficam só neste PC (IndexedDB), por tema. Nada disso vai no instalador.
  {
    const TEMAS = ["blocos", "recados"];
    let dbP = null;
    const db = () => (dbP ||= new Promise((ok, erro) => { const r = indexedDB.open("tomalerda-temas", 1); r.onupgradeneeded = () => r.result.createObjectStore("imgs"); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); }));
    const idb = async (modo, f) => { const d = await db(); return new Promise((ok, erro) => { const tx = d.transaction("imgs", modo); const q = f(tx.objectStore("imgs")); tx.oncomplete = () => ok(q?.result); tx.onerror = () => erro(tx.error); }); };
    const urls = {};
    async function aplicarImgs() {
      const tm = tema();
      for (const k of ["logo", "fundo"]) {
        let u = null;
        if (TEMAS.includes(tm)) {
          const chave = `${tm}:${k}`;
          if (!(chave in urls)) { try { const b = await idb("readonly", (s) => s.get(chave)); urls[chave] = b ? URL.createObjectURL(b) : null; } catch { urls[chave] = null; } }
          u = urls[chave];
        }
        if (tema() !== tm) return; // trocou de tema no meio
        root.classList.toggle(k === "logo" ? "tmLogoProprio" : "tmFundoProprio", !!u);
        if (u) root.style.setProperty(k === "logo" ? "--tmLogo" : "--tmFundo", `url("${u}")`);
        else root.style.removeProperty(k === "logo" ? "--tmLogo" : "--tmFundo");
      }
      desenhar();
    }
    async function guardar(k, arquivo) {
      if (!/^image\//.test(arquivo.type)) return window.toast?.("Escolha uma imagem (PNG, JPG, GIF ou WEBP).");
      if (arquivo.size > 8 * 1024 * 1024) return window.toast?.("Imagem grande demais (máximo 8 MB).");
      const chave = `${tema()}:${k}`;
      await idb("readwrite", (s) => s.put(arquivo, chave));
      if (urls[chave]) URL.revokeObjectURL(urls[chave]);
      delete urls[chave];
      aplicarImgs();
      window.toast?.(k === "logo" ? "Logo trocado." : "Fundo trocado.");
    }
    async function apagar(k) {
      const chave = `${tema()}:${k}`;
      await idb("readwrite", (s) => s.delete(chave));
      if (urls[chave]) URL.revokeObjectURL(urls[chave]);
      delete urls[chave];
      aplicarImgs();
    }
    const opts = byId("fxOpts");
    let linha = null;
    if (opts) {
      linha = el("div", "fxOptRow fxImgRow");
      opts.append(linha);
    }
    function desenhar() {
      if (!linha) return;
      linha.hidden = !TEMAS.includes(tema());
      if (linha.hidden) return;
      const tm = tema();
      linha.innerHTML = `<span class="fxOptLbl">Imagens</span><div><div class="fxSons">${[["logo", "Logo"], ["fundo", "Fundo"]].map(([k, n]) => `<span class="fxSom${urls[`${tm}:${k}`] ? " meu" : ""}"><span>${n}</span><button type="button" class="link" data-troca="${k}">Trocar</button>${urls[`${tm}:${k}`] ? `<button type="button" class="link" data-apaga="${k}">padrão</button>` : ""}</span>`).join("")}</div>
        <p class="fxSomHint">Use as imagens que quiser (PNG com fundo transparente fica melhor no logo). Elas ficam <b>só neste PC</b>, só neste tema.</p></div>`;
      linha.querySelectorAll("[data-troca]").forEach((b) => b.addEventListener("click", () => {
        const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
        inp.addEventListener("change", () => { if (inp.files[0]) guardar(b.dataset.troca, inp.files[0]); });
        inp.click();
      }));
      linha.querySelectorAll("[data-apaga]").forEach((b) => b.addEventListener("click", () => apagar(b.dataset.apaga)));
    }
    new MutationObserver(aplicarImgs).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    aplicarImgs();
  }
  // ================================================================= acompanha o app
  function sincronizar() {
    const p = ativa();
    bx.pag.textContent = `· ${nomeDe(p)}`;
    bx.slots.forEach((b) => b.classList.toggle("on", b.dataset.p === p));
    const rodando = !!$q(".activity")?.classList.contains("running");
    const pct = parseFloat((byId("pct")?.textContent || "0").replace(",", ".")) || 0;
    bx.xp.querySelector("i").style.width = `${rodando ? pct : 0}%`;
    bx.xp.querySelector("b").textContent = rodando ? `${Math.round(pct)}` : "";
    bx.xp.classList.toggle("on", rodando);
    // vida = 10 menos os erros do registro; armadura = VPN; comida gasta enquanto roda; nível = feitas
    const erros = $all("#log li").filter((li) => /err/.test(li.className)).length;
    bx.linha("vida", Math.max(1, 10 - erros), "cheio", "vazio");
    bx.linha("arm", on("vpnDot") ? 10 : 0, "arm", "armV");
    bx.linha("fome", rodando ? Math.max(3, 10 - Math.round(pct / 15)) : 10, "coxa", "coxaV");
    bx.hud.querySelector(".bxNivel").textContent = (($q(".activity .st.done b")?.textContent || "0").trim().replace(/\D/g, "") || "0").replace(/^0+(?=\d)/, "");
    bx.hud.title = `Vida: ${Math.max(1, 10 - erros)}/10 (cai com erros) · Armadura: VPN ${on("vpnDot") ? "ligada" : "desligada"} · Nível: itens feitos`;
    rc.links.forEach((a) => a.classList.toggle("on", a.dataset.p === p));
    const nome = (byId("userName")?.textContent || "").trim();
    const logado = nome && nome !== "Desconectado";
    rc.grade.querySelector(".rcNome").textContent = logado ? nome : "visitante";
    rc.foto.querySelector("b").textContent = logado ? nome : "visitante";
    rc.foto.querySelector("small").textContent = (byId("userTag")?.textContent || "").trim();
    const img = rc.foto.querySelector("img");
    const av = rc.fotoUrl || $q(".me .avatar img")?.getAttribute("src") || "";
    if (av && img.getAttribute("src") !== av) img.src = av;
    rc.foto.classList.toggle("semFoto", !av);
    if (logado) rc.carregar();
  }
  let ag = false;
  const agendar = () => { if (!ag) { ag = true; requestAnimationFrame(() => { ag = false; sincronizar(); }); } };
  ["vpnDot", "idleDot", "userName", "taskLabel", "pct"].forEach((id) => { const e = byId(id); if (e) new MutationObserver(agendar).observe(e, { attributes: true, childList: true, characterData: true, subtree: true }); });
  $all(".navItem").forEach((n) => new MutationObserver(agendar).observe(n, { attributes: true, attributeFilter: ["class"] }));
  const act = $q(".activity"); if (act) new MutationObserver(agendar).observe(act, { attributes: true, attributeFilter: ["class"] });
  [byId("log"), $q(".activity .st.done b")].forEach((e) => e && new MutationObserver(agendar).observe(e, { childList: true, characterData: true, subtree: true }));

  // trocou de página no Blocos: o nome aparece em cima da barra, como item na mão
  let ultima = ativa();
  $all(".navItem").forEach((n) => new MutationObserver(() => {
    if (!n.classList.contains("active") || n.dataset.page === ultima) return;
    ultima = n.dataset.page;
    if (tema() === "blocos") bx.mostrarDica(nomeDe(ultima));
  }).observe(n, { attributes: true, attributeFilter: ["class"] }));

  new MutationObserver(() => { sincronizar(); setTimeout(() => dispatchEvent(new Event("resize")), 40); }).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-cor"] });
  sincronizar();
})();
