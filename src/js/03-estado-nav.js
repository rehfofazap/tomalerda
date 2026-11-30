const state = {
  tokenType: "user",
  user: null,
  token: null, // só é preenchido depois que o Discord aceitou o token
  whitelist: [], // pessoas, PVs, grupos, canais
  wlGuilds: [],  // servidores
  queue: [],
  current: null,
  base: { scanned: 0, deleted: 0, skipped: 0 },
  running: false,
  confirmTimer: null,
  pendingStart: null,
};

const PAGES = {
  home:      { title: "Início", sub: "Escolha o que fazer — tudo separado por assunto." },
  dm:        { title: "Privados", sub: "Apague suas mensagens em PVs, DMs e grupos." },
  servers:   { title: "Servidores", sub: "Um canal, ou o servidor todo com as menções." },
  keyword:   { title: "Palavra-chave", sub: "Apague só as mensagens que tiverem uma palavra." },
  media:     { title: "Mídias e arquivos", sub: "Fotos, vídeos, áudios e anexos que você mandou." },
  package:   { title: "Pacote de dados", sub: "Use o package.zip do Discord pra achar tudo." },
  perfil:    { title: "Meu perfil", sub: "Sua conta: insígnias, Nitro, impulso e conexões." },
  stats:     { title: "Estatísticas", sub: "Com quem você mais conversa, quando e como." },
  backup:    { title: "Backup e exportar", sub: "Guarde mensagens, amigos e servidores antes de limpar." },
  vpn:       { title: "VPN", sub: "Cloudflare WARP grátis ou servidores da Proton, com split tunneling." },
  friends:   { title: "Amigos e PVs", sub: "Desfaça amizades e feche conversas em massa." },
  leave:     { title: "Sair de servidores", sub: "Sai de todos de uma vez." },
  calls:     { title: "Calls", sub: "Veja quem está em call, mova, mute ou desconecte e fique em call." },
  hypesquad: { title: "HypeSquad", sub: "Troque a casa que aparece no seu perfil." },
  idle:      { title: "Modo ausente", sub: "O app cuida da conta enquanto você está fora." },
  settings:  { title: "Conta e token", sub: "Conecte a conta que será usada." },
  prefs:     { title: "Preferências", sub: "Velocidade e período — valem pra tudo." },
  whitelist: { title: "Whitelist", sub: "Gerencie usuários e servidores protegidos." },
  look:      { title: "Aparência", sub: "Tema e fundo do app." },
};

// ================= navegação =================
function go(page, focus) {
  $$(".navItem").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  // abrir uma página por um atalho (ex.: card do Início) abre o grupo dela
  const grp = document.querySelector(`.navItem[data-page="${page}"]`)?.closest(".navGroup.shut");
  if (grp) { grp.classList.remove("shut"); grp.querySelector(".navTitle").setAttribute("aria-expanded", "true"); }
  $$(".page").forEach((p) => p.classList.toggle("active", p.dataset.page === page));
  $("pageTitle").textContent = PAGES[page].title;
  $("tbPage").textContent = PAGES[page].title;
  $("pageSub").textContent = PAGES[page].sub;
  $("pageIcon").innerHTML = document.querySelector(`.navItem[data-page="${page}"] svg`).outerHTML;
  document.querySelector(".content").scrollTop = 0;
  const el = focus && $(focus);
  if (el) {
    setTimeout(() => {
      // rola só a área de conteúdo (scrollIntoView rolava a janela toda e cortava a barra do topo)
      const box = document.querySelector(".content"), r = el.getBoundingClientRect(), cr = box.getBoundingClientRect();
      box.scrollBy({ top: r.top - cr.top - Math.max(0, (cr.height - r.height) / 2), behavior: "smooth" });
      el.classList.remove("flash");
      void el.offsetWidth;
      el.classList.add("flash");
    }, 60);
  }
}
$$(".navItem").forEach((b) => b.addEventListener("click", () => go(b.dataset.page)));

// mini tutorial do Início: abre/fecha e lembra a escolha
(() => {
  const box = $("tuto"), head = $("tutoHead");
  if (!box || !head) return;
  const set = (shut) => {
    box.classList.toggle("shut", shut);
    head.setAttribute("aria-expanded", String(!shut));
    try { localStorage.setItem("tutoShut", shut ? "1" : ""); } catch {}
  };
  try { if (localStorage.getItem("tutoShut") === "1") { box.classList.add("shut"); head.setAttribute("aria-expanded", "false"); } } catch {}
  head.addEventListener("click", () => set(!box.classList.contains("shut")));
})();

// categorias do menu: clicar no título abre/fecha o grupo (a escolha fica salva)
(() => {
  let shut = [];
  try { shut = JSON.parse(localStorage.getItem("navShut") || "[]"); } catch {}
  $$("nav .navTitle").forEach((p) => {
    const name = p.textContent.trim();
    const group = document.createElement("div");
    group.className = "navGroup";
    const head = document.createElement("button");
    head.className = "navTitle";
    head.type = "button";
    head.innerHTML = `<span>${name}</span><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>`;
    p.before(group);
    group.append(head);
    for (let n = p.nextElementSibling; n && n.classList.contains("navItem"); n = p.nextElementSibling) group.append(n);
    p.remove();
    group.classList.toggle("shut", shut.includes(name));
    head.setAttribute("aria-expanded", String(!group.classList.contains("shut")));
    head.addEventListener("click", () => {
      const on = group.classList.toggle("shut");
      head.setAttribute("aria-expanded", String(!on));
      shut = shut.filter((x) => x !== name).concat(on ? [name] : []);
      try { localStorage.setItem("navShut", JSON.stringify(shut)); } catch {}
    });
  });
})();

// menu recolhido (só ícones): o nome aparece num balãozinho ao lado; a escolha fica salva
const navTip = document.createElement("div");
navTip.className = "navTip";
document.body.appendChild(navTip);
$$(".navItem").forEach((b) => {
  b.addEventListener("mouseenter", () => {
    if (!$("sidebar").classList.contains("mini")) return;
    const r = b.getBoundingClientRect();
    navTip.textContent = b.textContent.trim();
    navTip.style.left = `${r.right + 14}px`;
    navTip.style.top = `${r.top + r.height / 2}px`;
    navTip.classList.add("show");
  });
  b.addEventListener("mouseleave", () => navTip.classList.remove("show"));
  b.addEventListener("click", () => navTip.classList.remove("show"));
});
function setMini(on) {
  $("sidebar").classList.toggle("mini", on);
  $("sideToggle").title = on ? "Abrir menu" : "Recolher menu";
  try { localStorage.setItem("menuMini", on ? "1" : ""); } catch {}
}
$("sideToggle").addEventListener("click", () => setMini(!$("sidebar").classList.contains("mini")));
try { setMini(localStorage.getItem("menuMini") === "1"); } catch {}
$$("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go, b.dataset.focus)));


// Nada fora da área de conteúdo pode ficar rolado: se algum container com overflow
// hidden for rolado por código (foco, scrollIntoView), volta pro zero na hora.
document.addEventListener("scroll", (e) => {
  const el = e.target === document ? document.scrollingElement : e.target;
  if (!el || el.nodeType !== 1 || el.closest?.(".content, #lkGaleria, #novidades, #busca")) return;
  if ((el.scrollTop || el.scrollLeft) && getComputedStyle(el).overflowY === "hidden") { el.scrollTop = 0; el.scrollLeft = 0; }
}, true);