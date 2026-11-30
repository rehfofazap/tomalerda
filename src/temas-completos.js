// Temas completos: macOS, Terminal (PowerShell) e Linux (Arch + Hyprland ou Ubuntu + GNOME).
// Cada um troca a barra do topo, a abertura, a entrada e os controles. Tudo o que é criado aqui
// tem a classe "fx fx-<tema>" e o CSS só mostra no tema certo. As ações só chamam o que o app já tem:
// go(página), os botões da janela (#wClose, #wMin, #wHide) e os interruptores da Aparência.
(() => {
  const FULL = ["macos", "terminal", "linux", "xp", "blocos", "recados"];
  const root = document.documentElement;
  const tema = () => root.dataset.theme;
  const $q = (s, r = document) => r.querySelector(s);
  const $all = (s, r = document) => [...r.querySelectorAll(s)];
  const byId = (id) => document.getElementById(id);
  const ir = (p) => { if (typeof go === "function") go(p); };
  const clicar = (id) => byId(id)?.click();
  const aviso = (t) => (typeof toast === "function" ? toast(t) : null);
  const versao = () => (byId("appVer")?.textContent || byId("gateVer")?.textContent || "").trim();
  const icone = (p) => $q(`.navItem[data-page="${p}"] svg`)?.outerHTML || "";
  const svg = (d, vb = "0 0 24 24") => `<svg viewBox="${vb}">${d}</svg>`;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const on = (id) => !!byId(id)?.classList.contains("on");
  const parado = () => root.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pic = () => $q(".tbIcon")?.getAttribute("src") || "icon64.png";

  // páginas do menu lateral (nome, grupo) para menus, Dock, visão geral e abas
  const PAGINAS = $all(".navItem").map((n) => ({
    p: n.dataset.page,
    t: n.textContent.trim(),
    g: n.closest(".navGroup")?.querySelector(".navTitle span")?.textContent.trim() || "",
  }));
  const nomeDe = (p) => PAGINAS.find((x) => x.p === p)?.t || p;
  const ativa = () => $q(".navItem.active")?.dataset.page || "home";

  // ------------------------------------------------------------ menus que abrem (comum aos três)
  let drop = null, dono = null;
  const fechar = () => { drop?.remove(); drop = null; dono?.classList.remove("open"); dono = null; };
  const SEP = { sep: true };
  function abrir(btn, itens, lado = "left") {
    fechar();
    dono = btn; btn.classList.add("open");
    drop = el("div", "fxDrop");
    for (const it of itens) {
      if (it.sep) { drop.append(el("hr")); continue; }
      if (it.head) { drop.append(el("div", "fxHead", "")); drop.lastChild.textContent = it.head; continue; }
      const b = el("button", it.dis ? "dis" : "");
      b.type = "button";
      const chk = it.chk ? (it.chk() ? "✓" : "") : null;
      b.innerHTML = `${chk !== null ? `<span class="chk">${chk}</span>` : ""}<span class="tx"></span>${it.k ? `<kbd>${it.k}</kbd>` : ""}`;
      b.querySelector(".tx").textContent = it.t;
      if (!it.dis) b.addEventListener("click", () => { fechar(); it.f(); });
      drop.append(b);
    }
    document.body.append(drop);
    const r = btn.getBoundingClientRect(), w = drop.offsetWidth;
    const x = lado === "right" ? r.right - w : lado === "center" ? r.left + r.width / 2 - w / 2 : r.left;
    drop.style.left = `${Math.max(6, Math.min(x, innerWidth - w - 6))}px`;
    drop.style.top = `${r.bottom + 4}px`;
  }
  const menuBtn = (label, itens, cls = "", lado) => {
    const b = el("button", cls);
    b.type = "button";
    if (label instanceof Node) b.append(label); else b.innerHTML = label;
    b.addEventListener("click", (e) => { e.stopPropagation(); dono === b ? fechar() : abrir(b, itens(), lado); });
    return b;
  };
  document.addEventListener("click", (e) => { if (drop && !drop.contains(e.target)) fechar(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
  addEventListener("blur", fechar);

  const paginasDe = (grupo) => PAGINAS.filter((x) => x.g === grupo).map((x) => ({ t: x.t, f: () => ir(x.p) }));
  const itensApp = () => [
    { t: "Sobre o tomalerda", f: () => aviso(`tomalerda ${versao()} · by @rehfofazap`.replace("  ", " ")) },
    SEP,
    { t: "Ajustes…", k: "⌘,", f: () => ir("prefs") },
    { t: "Aparência…", f: () => ir("look") },
    SEP,
    { t: "Trocar de conta", f: () => clicar("swapBtn") },
    { t: "Ocultar tomalerda", k: "⌘H", f: () => clicar("wHide") },
    SEP,
    { t: "Encerrar tomalerda", k: "⌘Q", f: () => clicar("wClose") },
  ];
  const itensControle = () => [
    { t: "Animações", chk: () => !!byId("lookMotion")?.checked, f: () => clicar("lookMotion") },
    { t: "Tela de abertura", chk: () => !!byId("lookSplash")?.checked, f: () => clicar("lookSplash") },
    SEP,
    { t: "VPN", chk: () => on("vpnDot"), f: () => ir("vpn") },
    { t: "Modo ausente", chk: () => on("idleDot"), f: () => ir("idle") },
    SEP,
    { t: "Aparência…", f: () => ir("look") },
  ];

  // ------------------------------------------------------------ relógio
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const F = (o) => new Intl.DateTimeFormat("pt-BR", o);
  const relogios = [];
  function tick() {
    const d = new Date();
    const hora = F({ hour: "2-digit", minute: "2-digit" }).format(d);
    const dia = F({ weekday: "short" }).format(d).replace(".", "");
    const mes = F({ month: "short" }).format(d);
    const longa = cap(F({ weekday: "long", day: "numeric", month: "long" }).format(d));
    const txt = {
      mac: `${cap(dia)} ${d.getDate()} de ${mes} ${hora}`,
      gnome: `${dia} ${d.getDate()} de ${mes.replace(".", "")}  ${hora}`,
      hora, longa,
    };
    relogios.forEach(([e, k]) => { e.textContent = txt[k]; });
  }
  const relogio = (e, k) => { relogios.push([e, k]); return e; };

  // ------------------------------------------------------------ bateria de verdade (some em PC sem bateria)
  const baterias = [];
  const bateria = () => {
    const b = el("button", "fxBat", `<span></span><i><b></b></i>`);
    b.hidden = true; b.title = "Bateria"; baterias.push(b); return b;
  };
  navigator.getBattery?.().then((bt) => {
    const up = () => baterias.forEach((b) => {
      b.hidden = bt.level === 1 && bt.charging && bt.chargingTime === 0;
      b.querySelector("span").textContent = `${Math.round(bt.level * 100)}%`;
      b.style.setProperty("--bat", `${Math.max(6, bt.level * 100)}%`);
      b.classList.toggle("low", bt.level <= 0.2 && !bt.charging);
      b.classList.toggle("charging", bt.charging);
    });
    ["levelchange", "chargingchange", "chargingtimechange"].forEach((ev) => bt.addEventListener(ev, up));
    up();
  }).catch(() => {});

  const bar = $q(".titlebar");
  const ICO = {
    vpn: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3z"/>',
    lua: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    cc: '<rect x="3" y="5" width="18" height="6" rx="3"/><circle cx="16" cy="8" r="1.6"/><rect x="3" y="13" width="18" height="6" rx="3"/><circle cx="8" cy="16" r="1.6"/>',
    power: '<path d="M12 3v8M6.3 7.3a8 8 0 1 0 11.4 0"/>',
    rede: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
    som: '<path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>',
  };
  const iconBtn = (titulo, d, f) => { const b = el("button", "", svg(d)); b.type = "button"; b.title = titulo; if (f) b.addEventListener("click", f); return b; };

  // =================================================================== macOS
  const mac = {};
  {
    const menu = el("div", "fx fx-macos macMenu");
    menu.setAttribute("role", "menubar");
    // a maçã fica na cor do texto da barra (máscara), igual no Mac
    const logo = el("span", "maca"); logo.setAttribute("aria-hidden", "true");
    const GRUPOS = [
      ["tomalerda", () => [{ t: "Início", k: "⌘1", f: () => ir("home") }, { t: "Conta e token", f: () => ir("settings") }, { t: "Trocar de conta", f: () => clicar("swapBtn") }], "appName"],
      ["Limpeza", () => paginasDe("Limpeza")],
      ["Conta", () => paginasDe("Conta")],
      ["Rede", () => paginasDe("Rede")],
      ["Janela", () => [
        { t: "Minimizar", k: "⌘M", f: () => clicar("wMin") },
        { t: "Segundo plano", f: () => clicar("wHide") },
        SEP,
        { t: "Mostrar barra lateral", chk: () => !byId("sidebar")?.classList.contains("mini"), f: () => clicar("sideToggle") },
        { t: "Modo ausente", f: () => ir("idle") },
      ]],
      ["Ajuda", () => [
        { t: "Como usar o tomalerda", f: () => { ir("home"); if (byId("tuto")?.classList.contains("shut")) clicar("tutoHead"); setTimeout(() => byId("tuto")?.scrollIntoView({ block: "start", behavior: "smooth" }), 80); } },
        { t: "Whitelist", f: () => ir("whitelist") },
      ]],
    ];
    const botoes = [menuBtn(logo, itensApp, "logoBtn"), ...GRUPOS.map(([t, f, c]) => menuBtn(t, f, c || ""))];
    botoes.forEach((b) => {
      b.addEventListener("mouseenter", () => { if (dono && dono !== b && menu.contains(dono)) b.click(); });
      menu.append(b);
    });
    const st = el("div", "fx fx-macos macStatus");
    mac.vpn = iconBtn("VPN", ICO.vpn, () => ir("vpn"));
    mac.lua = iconBtn("Modo ausente", ICO.lua, () => ir("idle"));
    const cc = menuBtn(svg(ICO.cc), itensControle, "", "right");
    cc.title = "Central de Controle";
    st.append(mac.vpn, mac.lua, bateria(), cc, relogio(el("button", "fxClock"), "mac"));
    bar.append(menu, st);
    mac.logo = logo;

    // tela de bloqueio: data e hora grandes
    const lock = el("div", "fx fx-macos macLock", `<div class="d"></div><div class="t"></div>`);
    relogio(lock.querySelector(".d"), "longa"); relogio(lock.querySelector(".t"), "hora");
    byId("gate")?.prepend(lock);

    // Dock
    const DOCK = ["home", "dm", "servers", "keyword", "media", "backup", "vpn", "idle", "|", "look", "prefs"];
    const dock = el("div", "fx fx-macos macDock");
    const itens = [];
    DOCK.forEach((p) => {
      if (p === "|") { dock.append(el("span", "sep")); return; }
      const b = el("button", "dk", `<span class="lbl"></span><span class="ico">${p === "home" ? `<img alt="" src="${pic()}">` : icone(p)}</span>`);
      b.type = "button"; b.dataset.p = p; b.setAttribute("aria-label", nomeDe(p));
      b.querySelector(".lbl").textContent = p === "home" ? "tomalerda" : nomeDe(p);
      b.addEventListener("click", () => {
        ir(p);
        if (window.anime && !parado()) window.anime.animate(b.querySelector(".ico"), { translateY: [0, -22, 0, -9, 0], duration: 750, ease: "outQuad" });
      });
      dock.append(b); itens.push(b);
    });
    document.body.append(dock);
    const BASE = 50, MAX = 78, ALC = 150;
    dock.addEventListener("mousemove", (e) => {
      if (parado()) return;
      itens.forEach((b) => {
        const r = b.getBoundingClientRect();
        const k = Math.max(0, Math.cos(Math.min(Math.abs(e.clientX - (r.left + r.width / 2)) / ALC, 1) * Math.PI / 2));
        b.style.width = b.style.height = `${BASE + (MAX - BASE) * k}px`;
      });
    });
    dock.addEventListener("mouseleave", () => itens.forEach((b) => { b.style.width = b.style.height = ""; }));
    mac.dock = itens;
  }

  // =================================================================== Terminal (Windows Terminal + PowerShell)
  const term = {};
  {
    const tabs = el("div", "fx fx-terminal wtTabs");
    const tab = el("div", "wtTab on", `<span class="wtIco">${svg('<path d="m5 7 5 5-5 5M12 17h7"/>')}</span><span class="wtName"></span>`);
    const x = iconBtn("Fechar aba (volta ao início)", '<path d="m7 7 10 10M17 7 7 17"/>', () => ir("home"));
    x.className = "wtX";
    tab.append(x);
    const listaPaginas = () => {
      const out = [];
      let g = null;
      PAGINAS.forEach((pg) => { if (pg.g !== g) { g = pg.g; if (g) out.push({ head: g }); } out.push({ t: pg.t, f: () => ir(pg.p) }); });
      return out;
    };
    const mais = menuBtn(svg('<path d="M12 5v14M5 12h14"/>'), listaPaginas, "wtNew");
    mais.title = "Nova aba";
    const seta = menuBtn(svg('<path d="m6 9 6 6 6-6"/>'), () => [...listaPaginas(), SEP, { t: "Configurações", k: "Ctrl+,", f: () => ir("prefs") }, { t: "Aparência", f: () => ir("look") }, SEP, { t: "Sobre", f: itensApp()[0].f }], "wtNew");
    seta.title = "Abrir uma página";
    tabs.append(tab, mais, seta);
    bar.append(tabs);
    term.nome = tab.querySelector(".wtName");

    // linha de status embaixo (estilo oh-my-posh)
    const st = el("div", "fx fx-terminal wtStatus");
    const seg = (cls, f) => { const b = el("button", `seg ${cls}`); b.type = "button"; if (f) b.addEventListener("click", f); st.append(b); return b; };
    term.sUser = seg("s1", () => ir("settings"));
    term.sPage = seg("s2", () => ir("home"));
    term.sVpn = seg("s3", () => ir("vpn"));
    term.sIdle = seg("s4", () => ir("idle"));
    st.append(el("span", "grow"));
    term.sRun = seg("s5");
    term.sClock = relogio(seg("s6"), "hora");
    document.body.append(st);

    // abertura: o terminal "digita" os comandos conforme a barra anda
    term.boot = byId("bootTerm");
  }

  // =================================================================== Linux (GNOME)
  const gnome = {};
  {
    const left = el("div", "fx fx-linux gnOnly gnLeft");
    const atv = el("button", "gnAct", `<span class="pill"><i></i><i></i><i></i></span><span>Atividades</span>`);
    atv.type = "button";
    left.append(atv);
    const center = el("div", "fx fx-linux gnOnly gnCenter");
    const clockBtn = menuBtn(relogio(el("span"), "gnome"), () => [
      { head: cap(F({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())) },
      SEP,
      { t: "Nenhuma notificação", dis: true },
      SEP,
      { t: "Registro de atividade", f: () => ir("home") },
    ], "gnClock", "center");
    center.append(clockBtn);
    const right = el("div", "fx fx-linux gnOnly gnRight");
    const tray = el("span", "gnTray");
    gnome.rede = el("i", "", svg(ICO.rede)); gnome.vpn = el("i", "gnVpn", svg(ICO.vpn)); gnome.som = el("i", "", svg(ICO.som)); gnome.pw = el("i", "", svg(ICO.power));
    tray.append(gnome.vpn, gnome.rede, gnome.som, bateria(), gnome.pw);
    const sys = menuBtn(tray, () => [
      { t: "VPN", chk: () => on("vpnDot"), f: () => ir("vpn") },
      { t: "Modo ausente", chk: () => on("idleDot"), f: () => ir("idle") },
      { t: "Animações", chk: () => !!byId("lookMotion")?.checked, f: () => clicar("lookMotion") },
      SEP,
      { t: "Configurações", f: () => ir("prefs") },
      { t: "Trocar de conta", f: () => clicar("swapBtn") },
      SEP,
      { t: "Minimizar", f: () => clicar("wMin") },
      { t: "Segundo plano", f: () => clicar("wHide") },
      { t: "Desligar (fechar o app)", f: () => clicar("wClose") },
    ], "gnSys", "right");
    right.append(sys);
    bar.append(left, center, right);

    // visão geral (Atividades): busca + grade de "aplicativos" = páginas
    const ov = el("div", "fx fx-linux gnOverview");
    ov.innerHTML = `<div class="gnSearch">${svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>')}<input type="text" placeholder="Digite para pesquisar" spellcheck="false" autocomplete="off"></div><div class="gnGrid"></div>`;
    const grid = ov.querySelector(".gnGrid"), busca = ov.querySelector("input");
    const CORES = ["#3584e4", "#2ec27e", "#e66100", "#c01c28", "#9141ac", "#865e3c", "#1c71d8", "#26a269", "#f5c211", "#e5a50a", "#813d9c", "#5e5c64"];
    PAGINAS.forEach((pg, i) => {
      const b = el("button", "gnApp", `<span class="ic" style="--c:${CORES[i % CORES.length]}">${pg.p === "home" ? `<img alt="" src="${pic()}">` : icone(pg.p)}</span><span class="nm"></span>`);
      b.type = "button"; b.dataset.p = pg.p; b.dataset.q = `${pg.t} ${pg.g}`.toLowerCase();
      b.querySelector(".nm").textContent = pg.t;
      b.addEventListener("click", () => { fecharOv(); ir(pg.p); });
      grid.append(b);
    });
    const filtrar = () => {
      const q = busca.value.trim().toLowerCase();
      $all(".gnApp", grid).forEach((b) => { b.hidden = !!q && !b.dataset.q.includes(q); });
    };
    busca.addEventListener("input", filtrar);
    busca.addEventListener("keydown", (e) => {
      if (e.key === "Enter") $all(".gnApp", grid).find((b) => !b.hidden)?.click();
      if (e.key === "Escape") fecharOv();
    });
    ov.addEventListener("click", (e) => { if (e.target === ov || e.target === grid) fecharOv(); });
    document.body.append(ov);
    function abrirOv() {
      fechar();
      busca.value = ""; filtrar();
      ov.classList.add("show"); atv.classList.add("open");
      setTimeout(() => busca.focus(), 40);
      if (window.anime && !parado()) window.anime.animate($all(".gnApp", grid), { opacity: [0, 1], scale: [0.85, 1], duration: 380, delay: window.anime.stagger(18), ease: "outCubic" });
    }
    function fecharOv() { ov.classList.remove("show"); atv.classList.remove("open"); }
    atv.addEventListener("click", (e) => { e.stopPropagation(); ov.classList.contains("show") ? fecharOv() : abrirOv(); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && ov.classList.contains("show")) fecharOv(); });
    gnome.fecharOv = fecharOv;
    gnome.abrirOv = abrirOv;
  }


  // =================================================================== Linux: Arch + Hyprland (Waybar, rofi, hyprlock)
  const hypr = {};
  {
    const ARCH = '<path d="M12 2.5c-.9 2.2-1.5 3.6-2.3 5.3.5.5 1.1 1 2 1.6-1-.4-1.7-.8-2.2-1.3-1.1 2.3-2.7 5.4-6 11.4 2.6-1.5 4.6-2.4 6.5-2.8-.1-.4-.1-.8-.1-1.2.1-2 1.2-3.5 2.4-3.4 1.2.1 2.1 1.8 2 3.8 0 .4-.1.7-.1 1 1.9.4 3.9 1.3 6.4 2.7-.5-.9-.9-1.7-1.4-2.4-.7-.6-1.5-1.3-3-2.1 1 .3 1.7.6 2.3.9C16.5 9.7 15.3 7 12 2.5z" fill="currentColor" stroke="none"/>';
    const wb = el("div", "fx fx-linux hyOnly hyBar");
    const esq = el("div", "hyMods"), meio = el("div", "hyMods hyMid"), dir = el("div", "hyMods");
    const logo = el("button", "hyMod hyLogo", svg(ARCH)); logo.type = "button"; logo.title = "Aplicativos (Ctrl+Espaço)";
    logo.addEventListener("click", (e) => { e.stopPropagation(); gnome.abrirOv(); });
    // áreas de trabalho = grupos do menu
    const GRUPOS = [];
    PAGINAS.forEach((pg) => { const g = pg.g || "Início"; if (!GRUPOS.find((x) => x.g === g)) GRUPOS.push({ g, p: pg.p }); });
    const ws = el("div", "hyMod hyWs");
    hypr.ws = GRUPOS.map((x, i) => {
      const b = el("button", "", String(i + 1)); b.type = "button"; b.title = x.g; b.dataset.g = x.g;
      b.addEventListener("click", () => ir(x.p)); ws.append(b); return b;
    });
    esq.append(logo, ws);
    hypr.titulo = el("span", "hyMod hyTitle");
    meio.append(hypr.titulo);
    hypr.vpn = iconBtn("VPN", ICO.vpn, () => ir("vpn")); hypr.vpn.className = "hyMod hyVpn";
    const rede = el("span", "hyMod", `${svg(ICO.rede)}<span>conectado</span>`);
    const bat = bateria(); bat.classList.add("hyMod");
    const clock = el("button", "hyMod hyClock"); clock.type = "button";
    clock.innerHTML = svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'); clock.append(relogio(el("span"), "hora"));
    clock.addEventListener("click", () => aviso(cap(F({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()))));
    const pw = menuBtn(svg(ICO.power), () => [
      { t: "Configurações", f: () => ir("prefs") },
      { t: "Trocar de conta", f: () => clicar("swapBtn") },
      SEP,
      { t: "Minimizar", f: () => clicar("wMin") },
      { t: "Segundo plano", f: () => clicar("wHide") },
      { t: "Sair (fechar o app)", f: () => clicar("wClose") },
    ], "hyMod hyPw", "right");
    dir.append(hypr.vpn, rede, bat, clock, pw);
    wb.append(esq, meio, dir);
    bar.append(wb);

    // hyprlock na entrada
    const lock = el("div", "fx fx-linux hyOnly hyLock", `<div class="t"></div><div class="d"></div>`);
    relogio(lock.querySelector(".t"), "hora"); relogio(lock.querySelector(".d"), "longa");
    byId("gate")?.prepend(lock);

    // Ctrl+Espaço abre o launcher (no Hyprland seria Super+Espaço)
    addEventListener("keydown", (e) => {
      if (tema() !== "linux" || root.dataset.de !== "hypr" || document.body.classList.contains("locked")) return;
      if (e.ctrlKey && e.code === "Space") { e.preventDefault(); gnome.abrirOv(); }
    });
    hypr.boot = byId("bootArch");
  }

  // =================================================================== Windows XP (Luna)
  const xp = { hist: [], pos: -1 };
  // ícones do XP (os que o usuário mandou, recortados em src/temas/xp)
  const XPI = {
    home: "computador", dm: "pastaaberta", servers: "rede", keyword: "busca", media: "imagem", package: "documentos",
    perfil: "contas", stats: "painel", friends: "usuarios", leave: "locais", calls: "modem", backup: "cd", hypesquad: "dados",
    vpn: "globo", idle: "mouse", prefs: "config", look: "pincel", whitelist: "seguranca", settings: "chaves",
    ajuda: "ajuda", desligar: "desligar", lixeira: "lixeira", internet: "ie",
  };
  const xi = (k) => (XPI[k] ? `<img class="xi" src="temas/xp/${XPI[k]}.png" alt="" draggable="false">` : icone(k));
  $all(".navItem").forEach((n) => { if (XPI[n.dataset.page]) n.insertAdjacentHTML("afterbegin", `<img class="xi xpNavIco" src="temas/xp/${XPI[n.dataset.page]}.png" alt="" draggable="false">`); });
  {
    const SETA = (d) => svg(d === "l" ? '<path d="M15 5l-7 7 7 7"/>' : d === "r" ? '<path d="m9 5 7 7-7 7"/>' : '<path d="m6 9 6 6 6-6"/>');
    // título da janela (arrastável, igual à barra de título de verdade)
    const capt = el("div", "fx fx-xp xpCap", `<img alt=""><span></span>`);
    capt.setAttribute("data-tauri-drag-region", "");
    capt.querySelectorAll("img, span").forEach((e) => e.setAttribute("data-tauri-drag-region", ""));
    capt.addEventListener("dblclick", () => $q(".tbTitle")?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    bar.prepend(capt);
    xp.capImg = capt.querySelector("img"); xp.capTxt = capt.querySelector("span");

    // moldura azul em volta do conteúdo
    document.body.append(el("div", "fx fx-xp xpFrame"));

    // barra de menus
    const menu = el("div", "fx fx-xp xpMenu");
    menu.setAttribute("role", "menubar");
    const MENUS = [
      ["Arquivo", () => [
        { t: "Início", k: "Ctrl+1", f: () => ir("home") },
        { t: "Conta e token", f: () => ir("settings") },
        SEP,
        { t: "Trocar de conta", f: () => clicar("swapBtn") },
        { t: "Minimizar", k: "Ctrl+M", f: () => clicar("wMin") },
        { t: "Minimizar na barra do Windows", f: () => window.__TAURI__?.window.getCurrentWindow().minimize() },
        { t: "Segundo plano", k: "Ctrl+H", f: () => clicar("wHide") },
        SEP,
        { t: "Fechar", k: "Alt+F4", f: () => clicar("wClose") },
      ]],
      ["Limpeza", () => paginasDe("Limpeza")],
      ["Conta", () => paginasDe("Conta")],
      ["Exibir", () => [
        { t: "Painel de tarefas", chk: () => !byId("sidebar")?.classList.contains("mini"), f: () => clicar("sideToggle") },
        { t: "Barra de status", chk: () => !root.classList.contains("xpSemStatus"), f: () => { root.classList.toggle("xpSemStatus"); dispatchEvent(new Event("resize")); } },
        SEP,
        { t: "Animações", chk: () => !!byId("lookMotion")?.checked, f: () => clicar("lookMotion") },
        { t: "Sons do tema", chk: () => !!window.tmSons?.ligado(), f: () => window.tmSons?.alternar() },
        SEP,
        { t: "Aparência…", f: () => ir("look") },
      ]],
      ["Ferramentas", () => [
        { t: "VPN", chk: () => on("vpnDot"), f: () => ir("vpn") },
        { t: "Modo ausente", chk: () => on("idleDot"), f: () => ir("idle") },
        SEP,
        { t: "Whitelist", f: () => ir("whitelist") },
        { t: "Opções de pasta… (Preferências)", f: () => ir("prefs") },
      ]],
      ["Ajuda", () => [
        { t: "Como usar o tomalerda", f: () => { ir("home"); if (byId("tuto")?.classList.contains("shut")) clicar("tutoHead"); setTimeout(() => byId("tuto")?.scrollIntoView({ block: "start", behavior: "smooth" }), 80); } },
        SEP,
        { t: "Sobre o tomalerda", f: itensApp()[0].f },
      ]],
    ];
    MENUS.forEach(([t, f]) => {
      const b = menuBtn("", f);
      b.textContent = t;
      b.addEventListener("mouseenter", () => { if (dono && dono !== b && menu.contains(dono)) b.click(); });
      menu.append(b);
    });
    document.body.append(menu);

    // barra de ferramentas: Voltar, Avançar, Início, Pastas e o Endereço
    const tool = el("div", "fx fx-xp xpTool");
    const tb = (cls, ico, txt, f, titulo) => {
      const b = el("button", `tb ${cls}`, `<i>${ico}</i>${txt ? `<span></span>` : ""}`);
      b.type = "button"; if (txt) b.querySelector("span").textContent = txt; b.title = titulo || txt;
      b.addEventListener("click", f); tool.append(b); return b;
    };
    xp.back = tb("", SETA("l"), "Voltar", () => andar(-1));
    xp.fwd = tb("", SETA("r"), "", () => andar(1), "Avançar");
    tool.append(el("span", "sep"));
    tb("pg", svg('<path d="M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10"/>'), "Início", () => ir("home"));
    tb("sq", svg('<path d="M3 7h6l2 2h10v10H3z"/>'), "Pastas", () => clicar("sideToggle"), "Mostrar/ocultar o painel de tarefas");
    tool.append(el("span", "sep"));
    const addr = el("div", "addr", `<span>Endereço</span><div class="field"><img alt=""><input type="text" spellcheck="false" autocomplete="off" aria-label="Endereço"></div>`);
    const dd = menuBtn(SETA("d"), () => PAGINAS.map((pg) => ({ t: `C:\\tomalerda\\${pg.t}`, f: () => ir(pg.p) })), "dd", "right");
    dd.title = "Escolher uma página";
    addr.querySelector(".field").append(dd);
    const go = el("button", "go", `<i>${SETA("r")}</i><span>Ir</span>`); go.type = "button";
    addr.append(go);
    tool.append(addr);
    document.body.append(tool);
    xp.addrImg = addr.querySelector("img"); xp.addr = addr.querySelector("input");
    // digitar o nome da página (ou parte dele) e Enter = abrir
    const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const irEndereco = () => {
      const q = semAcento(xp.addr.value.split("\\").pop().trim());
      const pg = q && (PAGINAS.find((x) => semAcento(x.t) === q) || PAGINAS.find((x) => semAcento(x.t).includes(q) || x.p === q));
      if (pg) { ir(pg.p); xp.addr.blur(); }
      else { window.tmSons?.tocar("erro"); aviso(`O tomalerda não encontrou "${xp.addr.value}". Confira o nome e tente de novo.`); }
    };
    xp.addr.addEventListener("keydown", (e) => { if (e.key === "Enter") irEndereco(); if (e.key === "Escape") { xp.addr.blur(); sincronizar(); } });
    xp.addr.addEventListener("focus", () => xp.addr.select());
    go.addEventListener("click", irEndereco);
    function andar(d) {
      const n = xp.pos + d;
      if (n < 0 || n >= xp.hist.length) return;
      xp.pos = n; xp.navegando = true; ir(xp.hist[n]); xp.navegando = false;
    }
    xp.andar = andar;

    // barra de status
    const st = el("div", "fx fx-xp xpStatus", `<span class="msg"></span><span class="pg"></span><span class="net"></span><span class="grip"></span>`);
    document.body.append(st);
    xp.sMsg = st.querySelector(".msg"); xp.sPg = st.querySelector(".pg"); xp.sNet = st.querySelector(".net");

    // barra de tarefas
    const task = el("div", "fx fx-xp xpTask");
    const start = el("button", "xpStartBtn", `<img alt=""><span>iniciar</span>`); start.type = "button"; start.title = "Clique aqui para começar (Ctrl+Esc)";
    const quick = el("div", "xpQuick");
    const q = (titulo, html, f) => { const b = el("button", "", html); b.type = "button"; b.title = titulo; b.addEventListener("click", f); quick.append(b); return b; };
    xp.qHome = q("Início", `<img alt="">`, () => ir("home"));
    q("Mostrar área de trabalho", `<img src="temas/xp/pastajanela.png" alt="">`, () => xp.alternarMin());
    q("Privados", xi("dm"), () => ir("dm"));
    q("Aparência", xi("look"), () => ir("look"));
    const tasks = el("div", "xpTasks");
    const tbtn = el("button", "xpTaskBtn on", `<img alt=""><span></span>`); tbtn.type = "button";
    tbtn.title = "Minimizar / restaurar o tomalerda";
    tbtn.addEventListener("click", () => xp.alternarMin());
    tasks.append(tbtn);
    const tray = el("div", "xpTray");
    xp.tVpn = iconBtn("VPN", ICO.vpn, () => ir("vpn"));
    xp.tLua = iconBtn("Modo ausente", ICO.lua, () => ir("idle"));
    xp.tSom = iconBtn("Sons do tema (clique para ligar/desligar)", ICO.som, () => { window.tmSons?.alternar(); sincronizar(); });
    const relo = relogio(el("button", "fxClock"), "hora");
    relo.addEventListener("click", () => aviso(cap(F({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()))));
    tray.append(xp.tSom, xp.tVpn, xp.tLua, bateria(), relo);
    task.append(start, quick, tasks, tray);
    document.body.append(task);
    xp.startImg = start.querySelector("img"); xp.tImg = tbtn.querySelector("img"); xp.tTxt = tbtn.querySelector("span");

    // menu Iniciar
    const sm = el("div", "fx fx-xp xpStart");
    sm.innerHTML = `<div class="xpStartHead"><img alt=""><b></b></div><div class="xpStartBody"><div class="xpStartL"></div><div class="xpStartR"></div></div><div class="xpStartFoot"></div>`;
    const L = sm.querySelector(".xpStartL"), R = sm.querySelector(".xpStartR"), FOOT = sm.querySelector(".xpStartFoot");
    const fecharStart = () => { sm.classList.remove("show"); start.classList.remove("open"); fechar(); };
    const vai = (f) => () => { fecharStart(); f(); };
    ["home", "dm", "servers", "keyword", "media", "package"].forEach((p) => {
      const pg = PAGINAS.find((x) => x.p === p); if (!pg) return;
      const b = el("button", "", `<span class="ic">${p === "home" ? `<img alt="">` : xi(p)}</span><span class="tx"><b></b><small></small></span>`);
      b.type = "button"; b.dataset.p = p;
      b.querySelector("b").textContent = pg.t; b.querySelector("small").textContent = p === "home" ? "Painel do tomalerda" : pg.g;
      b.addEventListener("click", vai(() => ir(p)));
      L.append(b);
    });
    L.append(el("hr"));
    const todos = el("button", "all", `<span></span><i>${SETA("r")}</i>`); todos.type = "button";
    todos.querySelector("span").textContent = "Todos os programas";
    L.append(todos);
    todos.addEventListener("click", (e) => {
      e.stopPropagation();
      if (dono === todos) return fechar();
      const out = []; let g = null;
      PAGINAS.forEach((pg) => { if (pg.g !== g) { g = pg.g; if (g) out.push({ head: g }); } out.push({ t: pg.t, f: () => { fecharStart(); ir(pg.p); } }); });
      abrir(todos, out);
      drop.classList.add("xpAll");
      const r = todos.getBoundingClientRect();
      drop.style.left = `${Math.min(r.right - 4, innerWidth - drop.offsetWidth - 6)}px`;
      drop.style.top = `${Math.max(6, r.bottom - drop.offsetHeight)}px`;
    });
    const dir = (p, forte) => {
      const pg = PAGINAS.find((x) => x.p === p); if (!pg) return;
      const b = el("button", "", `${xi(p)}<span></span>`); b.type = "button";
      const s = b.querySelector("span"); s.textContent = pg.t; if (forte) s.style.fontWeight = "bold";
      b.addEventListener("click", vai(() => ir(p))); R.append(b);
    };
    ["perfil", "friends", "leave", "backup", "hypesquad"].forEach((p, i) => dir(p, i === 0));
    R.append(el("hr"));
    ["vpn", "idle"].forEach((p) => dir(p));
    R.append(el("hr"));
    ["prefs", "look", "whitelist", "settings"].forEach((p) => dir(p));
    R.append(el("hr"));
    const ajuda = el("button", "", `${xi("ajuda")}<span>Ajuda e suporte</span>`); ajuda.type = "button";
    ajuda.addEventListener("click", vai(() => MENUS[5][1]()[0].f()));
    R.append(ajuda);
    const fb = (cls, ico, txt, f) => { const b = el("button", cls, `<i>${svg(ico)}</i><span></span>`); b.type = "button"; b.querySelector("span").textContent = txt; b.addEventListener("click", vai(f)); FOOT.append(b); };
    fb("off", '<path d="M7 4 3 8l4 4M3 8h13a4 4 0 0 1 4 4M17 20l4-4-4-4M21 16H8a4 4 0 0 1-4-4"/>', "Fazer logoff", () => clicar("swapBtn"));
    fb("down", ICO.power, "Desligar", () => clicar("wClose"));
    FOOT.querySelector(".down i").innerHTML = `<img src="temas/xp/desligar.png" alt="">`;
    document.body.append(sm);
    xp.smImg = sm.querySelector(".xpStartHead img"); xp.smNome = sm.querySelector(".xpStartHead b");
    xp.smHomeImg = L.querySelector("[data-p=home] img");
    function abrirStart() {
      fechar();
      sm.classList.add("show"); start.classList.add("open");
      window.tmSons?.tocar("menu");
      setTimeout(() => L.querySelector("button")?.focus(), 30);
    }
    const alternarStart = () => (sm.classList.contains("show") ? fecharStart() : abrirStart());
    start.addEventListener("click", (e) => { e.stopPropagation(); alternarStart(); });
    document.addEventListener("click", (e) => { if (sm.classList.contains("show") && !sm.contains(e.target) && !drop?.contains(e.target)) fecharStart(); });
    addEventListener("keydown", (e) => {
      if (tema() !== "xp" || document.body.classList.contains("locked")) return;
      if (e.ctrlKey && e.key === "Escape") { e.preventDefault(); alternarStart(); return; }
      if (e.key === "Escape" && sm.classList.contains("show")) fecharStart();
      if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); andar(-1); }
      if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); andar(1); }
      if (e.altKey && e.key === "F4") { e.preventDefault(); clicar("wClose"); }
    });
    // setas dentro do menu Iniciar
    sm.addEventListener("keydown", (e) => {
      if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
      e.preventDefault();
      const bs = $all("button", sm), i = bs.indexOf(document.activeElement);
      bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]?.focus();
    });
    xp.fecharStart = fecharStart;

    // ---- área de trabalho: minimizar a janela DENTRO do tomalerda e ver o fundo
    const invoke = (c, a) => window.__TAURI__?.core?.invoke(c, a);
    const desk = el("div", "fx fx-xp xpDesk");
    desk.setAttribute("data-tauri-drag-region", "");
    const DISCORD = `<svg viewBox="0 0 48 48" class="xiSvg"><rect width="48" height="48" rx="11" fill="#5865f2"/><path fill="#fff" d="M33.6 15.4a22 22 0 0 0-5.5-1.7l-.7 1.4a20.5 20.5 0 0 0-6.8 0l-.7-1.4a22 22 0 0 0-5.5 1.7C10.9 20.6 10 25.6 10.4 30.6a22.3 22.3 0 0 0 6.8 3.4l1.4-2.3a14 14 0 0 1-2.2-1.1l.5-.4a15.8 15.8 0 0 0 14.2 0l.5.4c-.7.4-1.4.8-2.2 1.1l1.4 2.3a22.2 22.2 0 0 0 6.8-3.4c.5-5.8-.9-10.8-4-15.2ZM19.4 27.6c-1.3 0-2.4-1.2-2.4-2.7s1-2.7 2.4-2.7 2.4 1.2 2.4 2.7-1 2.7-2.4 2.7Zm9.2 0c-1.3 0-2.4-1.2-2.4-2.7s1-2.7 2.4-2.7 2.4 1.2 2.4 2.7-1 2.7-2.4 2.7Z"/></svg>`;
    const SPOTIFY = `<svg viewBox="0 0 48 48" class="xiSvg"><circle cx="24" cy="24" r="22" fill="#1ed760"/><g fill="none" stroke="#000" stroke-linecap="round"><path d="M12.5 18.5c7.5-2.3 16.5-1.6 23 2" stroke-width="3.6"/><path d="M14 25.2c6.2-1.8 13.4-1.1 18.8 1.8" stroke-width="3"/><path d="M15.2 31.4c5-1.3 10.4-.8 14.6 1.4" stroke-width="2.5"/></g></svg>`;
    const ATALHOS = [
      { k: "tomalerda", nome: "tomalerda", ico: `<img class="xdPic" alt="">`, f: () => restaurar() },
      { k: "navegador", nome: "Navegador", ico: xi("internet"), msg: "Abrindo o navegador…" },
      { k: "discord", nome: "Discord", ico: DISCORD, msg: "Abrindo o Discord…" },
      { k: "spotify", nome: "Spotify", ico: SPOTIFY, msg: "Abrindo o Spotify…" },
      { k: "lixeira", nome: "Lixeira", ico: xi("lixeira"), msg: "Abrindo a Lixeira…" },
    ];
    const abrirAtalho = async (a) => {
      window.tmSons?.tocar("clique");
      if (a.f) return a.f();
      aviso(a.msg);
      try { await invoke("abrir_programa", { qual: a.k }); }
      catch (e) { window.tmSons?.tocar("erro"); aviso(`Não deu pra abrir: ${e}`); }
    };
    ATALHOS.forEach((a) => {
      const b = el("button", "xdIco", `${a.ico}<span></span>`); b.type = "button"; b.dataset.k = a.k;
      b.querySelector("span").textContent = a.nome;
      b.title = a.k === "tomalerda" ? "Clique duas vezes para voltar ao tomalerda" : `Clique duas vezes para abrir: ${a.nome}`;
      b.addEventListener("click", (e) => { e.stopPropagation(); $all(".xdIco", desk).forEach((x) => x.classList.toggle("sel", x === b)); });
      b.addEventListener("dblclick", (e) => { e.stopPropagation(); abrirAtalho(a); });
      b.addEventListener("keydown", (e) => { if (e.key === "Enter") abrirAtalho(a); });
      desk.append(b);
    });
    desk.addEventListener("click", () => $all(".xdIco", desk).forEach((x) => x.classList.remove("sel")));
    document.body.append(desk);
    xp.deskPic = desk.querySelector(".xdPic");
    // papel de parede: se existir temas/xp/fundo.webp, usa a foto; senão fica o desenho
    { const f = new Image(); f.onload = () => root.classList.add("xpFundoFoto"); f.src = "temas/xp/fundo.webp"; }
    // o nome do navegador padrão (Google Chrome, Edge, Firefox…) embaixo do ícone
    Promise.resolve(invoke("navegador_padrao")).then((n) => { if (n) desk.querySelector("[data-k=navegador] span").textContent = n; }).catch(() => {});
    function minimizar() {
      if (root.classList.contains("xpMin")) return;
      fecharStart(); fechar();
      root.classList.add("xpMin"); tbtn.classList.remove("on");
      window.tmSons?.tocar("menu");
      setTimeout(() => desk.querySelector(".xdIco")?.focus(), 60);
    }
    function restaurar() {
      if (!root.classList.contains("xpMin")) return;
      root.classList.remove("xpMin"); tbtn.classList.add("on");
      window.tmSons?.tocar("menu");
    }
    xp.alternarMin = () => (root.classList.contains("xpMin") ? restaurar() : minimizar());
    xp.restaurar = restaurar;
    new MutationObserver(() => { if (document.body.classList.contains("locked")) restaurar(); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    // o botão "minimizar" da janela, no XP, minimiza pra dentro do tomalerda
    byId("wMin")?.addEventListener("click", (e) => {
      if (tema() !== "xp" || document.body.classList.contains("locked")) return;
      e.stopImmediatePropagation(); minimizar();
    }, true);
    // abriu uma página por outro caminho (menu Iniciar, atalho) = a janela volta
    $all(".navItem").forEach((n) => new MutationObserver(() => { if (n.classList.contains("active")) restaurar(); }).observe(n, { attributes: true, attributeFilter: ["class"] }));

    // ---- tela de entrada: cartão "Nova conta" com o token, a seta verde e o "?"
    {
      const campo = byId("gateToken")?.closest(".gateField");
      const rotulo = campo?.previousElementSibling;
      const linha = byId("gateRemember")?.closest(".gateRow");
      const entrar = byId("gateEnter");
      if (campo && linha && entrar) {
        const card = el("div", "gateNova");
        card.innerHTML = `<div class="fx fx-xp gateNovaPic"><img src="temas/xp/contas.png" alt=""></div><div class="gateNovaCorpo"><b class="fx fx-xp gateNovaNome">Nova conta</b></div>`;
        campo.before(card);
        const corpo = card.querySelector(".gateNovaCorpo");
        if (rotulo?.classList.contains("gateLabel")) corpo.append(rotulo);
        const ajuda = el("button", "fx fx-xp fx-macos gateAjuda", "?"); ajuda.type = "button";
        ajuda.title = "O que é o token?";
        ajuda.addEventListener("click", () => aviso("O token é a chave da sua conta do Discord. Cole aqui pra entrar: ele fica guardado só neste PC, no Cofre do Windows."));
        corpo.append(campo, ajuda, linha, entrar);
        card.after(el("p", "fx fx-macos gateDica", "O token da sua conta é necessário para entrar"));
      }
    }

    // tela de boas-vindas: rodapé com "Desligar"
    const wf = el("div", "fx fx-xp xpWelcomeFoot", `<button type="button"><i>${svg(ICO.power)}</i><span>Desligar o tomalerda</span></button><p>Depois de entrar, você pode adicionar ou trocar de conta.<br>As contas salvas ficam só neste PC.</p>`);
    wf.querySelector("button").addEventListener("click", () => clicar("wClose"));
    byId("gate")?.append(wf);
  }
  // ------------------------------------------------------------ abertura (as três)
  {
    const sp = byId("splash");
    const barra = byId("spBar");
    const macBar = $q(".boot-macos .bootBar i");
    const LINHAS = [
      [0, "PowerShell 7.4.6"],
      [0, ""],
      [4, "PS C:\\Users\\voce> cd .\\tomalerda"],
      [14, "PS C:\\Users\\voce\\tomalerda> Import-Module .\\tomalerda.psd1"],
      [34, "PS C:\\Users\\voce\\tomalerda> Get-Conta | Test-Token"],
      [56, "PS C:\\Users\\voce\\tomalerda> Start-Tomalerda -Painel"],
    ];
    const SYSD = [
      [0, "", ":: running early hook [udev]"], [3, "", ":: running hook [udev]"], [6, "", ":: Triggering uevents..."],
      [10, "OK", "Reached target <b>Local File Systems</b>."], [16, "OK", "Started <b>Network Manager</b>."],
      [22, "OK", "Started <b>Journal Service</b>."], [28, "OK", "Reached target <b>Network</b>."],
      [35, "OK", "Started <b>Discord token vault</b>."], [44, "OK", "Started <b>tomalerda cleaner daemon</b>."],
      [52, "OK", "Started <b>WireSock VPN</b> (sob demanda)."], [62, "OK", "Reached target <b>Graphical Interface</b>."],
      [72, "OK", "Started <b>Hyprland</b>."], [84, "OK", "Started <b>waybar</b>."], [96, "OK", "Started <b>tomalerda</b>."],
    ];
    let mostradasA = -1;
    let mostradas = 0;
    const blocos = (pct) => { const n = Math.round(pct / 5); return `[${"█".repeat(n)}${" ".repeat(20 - n)}] ${String(Math.floor(pct)).padStart(3)}%`; };
    const desenhar = (pct) => {
      if (tema() === "macos" && macBar) macBar.style.width = `${pct}%`;
      if (tema() === "terminal" && term.boot) {
        while (mostradas < LINHAS.length && LINHAS[mostradas][0] <= pct) mostradas++;
        const txt = LINHAS.slice(0, mostradas).map((l) => l[1]).join("\n");
        const prog = pct >= 56 ? `\n  Iniciando o painel ${blocos(pct)}${pct >= 100 ? "\n  pronto." : ""}` : "";
        term.boot.textContent = txt + prog;
        term.boot.classList.toggle("fim", pct >= 100);
      }
      if (tema() === "linux" && hypr.boot) {
        const n = SYSD.filter((l) => l[0] <= pct).length;
        if (n !== mostradasA) {
          mostradasA = n;
          hypr.boot.innerHTML = SYSD.slice(0, n).map(([, s, m]) => s ? `[  <i>${s}</i>  ] ${m}` : m).join("\n");
        }
      }
    };
    if (sp && barra) {
      new MutationObserver(() => desenhar(parseFloat(barra.style.width) || 0)).observe(barra, { attributes: true, attributeFilter: ["style"] });
      desenhar(0);
    }
  }

  // ------------------------------------------------------------ coisas que acompanham o app
  function sincronizar() {
    const p = ativa();
    // macOS
    mac.vpn.classList.toggle("on", on("vpnDot"));
    mac.lua.classList.toggle("on", on("idleDot"));
    mac.dock.forEach((b) => b.classList.toggle("run", b.dataset.p === p || (b.dataset.p === "vpn" && on("vpnDot")) || (b.dataset.p === "idle" && on("idleDot"))));
    // Terminal
    term.nome.textContent = `PowerShell · ${nomeDe(p)}`;
    term.sUser.textContent = ` ${(byId("userName")?.textContent || "visitante").trim()}`;
    term.sPage.textContent = `~\\tomalerda\\${p}`;
    term.sVpn.textContent = `vpn ${on("vpnDot") ? "on" : "off"}`;
    term.sVpn.classList.toggle("ok", on("vpnDot"));
    term.sIdle.textContent = `ausente ${on("idleDot") ? "on" : "off"}`;
    term.sIdle.classList.toggle("ok", on("idleDot"));
    const rodando = !!$q(".activity")?.classList.contains("running");
    term.sRun.textContent = rodando ? `● ${(byId("taskLabel")?.textContent || "rodando").trim()} ${(byId("pct")?.textContent || "").trim()}` : "○ parado";
    term.sRun.classList.toggle("ok", rodando);
    // Linux
    gnome.vpn.classList.toggle("on", on("vpnDot"));
    gnome.vpn.hidden = !on("vpnDot");
    const g = PAGINAS.find((x) => x.p === p)?.g || "Início";
    hypr.ws.forEach((b) => b.classList.toggle("on", b.dataset.g === g));
    hypr.titulo.textContent = `tomalerda — ${nomeDe(p)}`;
    hypr.vpn.classList.toggle("on", on("vpnDot"));
    // Windows XP: histórico (Voltar/Avançar), título, endereço, barra de tarefas e status
    if (!xp.navegando && xp.hist[xp.pos] !== p) { xp.hist = xp.hist.slice(0, xp.pos + 1).concat(p).slice(-50); xp.pos = xp.hist.length - 1; }
    xp.back.disabled = xp.pos <= 0;
    xp.fwd.disabled = xp.pos >= xp.hist.length - 1;
    xp.capTxt.textContent = `tomalerda - ${nomeDe(p)}`;
    xp.tTxt.textContent = `tomalerda - ${nomeDe(p)}`;
    if (document.activeElement !== xp.addr) xp.addr.value = `C:\\tomalerda\\${nomeDe(p)}`;
    xp.tVpn.classList.toggle("on", on("vpnDot")); xp.tVpn.classList.toggle("off", !on("vpnDot"));
    xp.tLua.classList.toggle("on", on("idleDot")); xp.tLua.classList.toggle("off", !on("idleDot"));
    xp.tSom.classList.toggle("off", !window.tmSons?.ligado());
    xp.sMsg.textContent = rodando ? `${(byId("taskLabel")?.textContent || "Rodando").trim()} ${(byId("pct")?.textContent || "").trim()}` : "Pronto";
    xp.sPg.textContent = nomeDe(p);
    xp.sNet.innerHTML = `${svg(ICO.rede)}<span></span>`;
    xp.sNet.querySelector("span").textContent = on("vpnDot") ? "VPN ligada" : "Internet";
    xp.sNet.classList.toggle("ok", on("vpnDot"));
    xp.smNome.textContent = (byId("userName")?.textContent || "visitante").trim();
    // ícone do tema nos lugares criados aqui
    const s = pic();
    [xp.capImg, xp.addrImg, xp.startImg, xp.tImg, xp.qHome.querySelector("img"), xp.smImg, xp.smHomeImg, xp.deskPic, $q(".xpBootPic")].forEach((i) => { if (i && i.getAttribute("src") !== s) i.src = s; });
    $all(".macDock .dk[data-p=home] img, .gnApp[data-p=home] img").forEach((i) => { i.src = s; });
    root.style.setProperty("--fxIcon", `url("${s}")`);
  }
  let agendado = false;
  const agendar = () => { if (!agendado) { agendado = true; requestAnimationFrame(() => { agendado = false; sincronizar(); }); } };
  ["vpnDot", "idleDot", "userName", "taskLabel", "pct"].forEach((id) => { const e = byId(id); if (e) new MutationObserver(agendar).observe(e, { attributes: true, childList: true, characterData: true, subtree: true }); });
  $all(".navItem").forEach((n) => new MutationObserver(agendar).observe(n, { attributes: true, attributeFilter: ["class"] }));
  const act = $q(".activity"); if (act) new MutationObserver(agendar).observe(act, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(agendar).observe($q(".tbIcon"), { attributes: true, attributeFilter: ["src"] });

  // atalhos (Ctrl no Windows), só nos temas completos
  addEventListener("keydown", (e) => {
    if (!FULL.includes(tema()) || !e.ctrlKey || e.altKey || e.shiftKey || document.body.classList.contains("locked")) return;
    const map = { ",": () => ir("prefs"), "1": () => ir("home"), "2": () => ir("dm"), "3": () => ir("servers"), m: () => clicar("wMin"), h: () => clicar("wHide") };
    const f = map[e.key.toLowerCase()];
    if (f) { e.preventDefault(); f(); }
  });

  // ------------------------------------------------------------ entrar/sair de um tema
  const luzes = $q(".titlebar .lights") || $q(".lights");
  const casaLuzes = luzes?.parentElement;
  function aplicar() {
    const t = tema();
    root.classList.toggle("fullTheme", FULL.includes(t));
    fechar();
    gnome.fecharOv();
    xp.fecharStart();
    if (t !== "xp") xp.restaurar();
    if (luzes) {
      const alvo = t === "macos" ? byId("sidebar") : t === "linux" ? $q(".main .topbar") : casaLuzes;
      if (alvo && luzes.parentElement !== alvo) (t === "macos" ? alvo.prepend(luzes) : alvo.append(luzes));
    }
    sincronizar(); tick();
    // o painel Atividade recalcula a altura (Dock e barra de status ocupam espaço)
    setTimeout(() => dispatchEvent(new Event("resize")), 40);
  }
  new MutationObserver(aplicar).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-de", "data-cor"] });
  aplicar();
  setTimeout(() => { tick(); setInterval(tick, 60000); }, (60 - new Date().getSeconds()) * 1000 + 50);

  // janela sem foco: os botões da janela ficam apagados (macOS/GNOME)
  addEventListener("blur", () => document.body.classList.add("blurred"));
  addEventListener("focus", () => document.body.classList.remove("blurred"));
})();
