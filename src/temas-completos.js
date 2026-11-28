// Temas completos: macOS, Terminal (PowerShell) e Linux (Arch + Hyprland ou Ubuntu + GNOME).
// Cada um troca a barra do topo, a abertura, a entrada e os controles. Tudo o que é criado aqui
// tem a classe "fx fx-<tema>" e o CSS só mostra no tema certo. As ações só chamam o que o app já tem:
// go(página), os botões da janela (#wClose, #wMin, #wHide) e os interruptores da Aparência.
(() => {
  const FULL = ["macos", "terminal", "linux"];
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
    const logo = el("img"); logo.alt = ""; logo.src = pic();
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
    // ícone do tema nos lugares criados aqui
    const s = pic();
    mac.logo.src = s;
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
