// ================= conta =================
// Entrada obrigatória: a tela de entrada cobre o app até um token ser aceito pelo
// Discord. Nela ficam as contas salvas (um clique) e o campo pra colar um token novo.
// Contas salvas: o token fica no Cofre do Windows (save_account); aqui só nome/foto/@.
let contas = [];
try { contas = JSON.parse(localStorage.getItem("contas") || "[]").filter((c) => c && isId(c.id)); } catch {}
const saveContas = () => { try { localStorage.setItem("contas", JSON.stringify(contas)); } catch {} };
function fillAvatar(av, u) {
  const name = u.global_name || u.name || u.username || "?";
  av.textContent = "";
  // só monta a URL da foto se id e hash tiverem o formato esperado
  if (u.avatar && isId(u.id) && /^(a_)?[0-9a-f]{32}$/.test(u.avatar)) {
    const img = new Image();
    img.alt = "";
    img.src = `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128`;
    img.onerror = () => (av.textContent = name[0].toUpperCase());
    av.append(img);
  } else {
    av.textContent = name[0].toUpperCase();
  }
}
function upsertConta(u) {
  const c = { id: u.id, name: u.global_name || u.username, username: u.username, avatar: u.avatar || null, bot: !!u.bot };
  contas = [c, ...contas.filter((x) => x.id !== u.id)].slice(0, 12);
  saveContas();
}
async function removeConta(id) {
  await invoke("forget_account", { id }).catch(() => {});
  contas = contas.filter((x) => x.id !== id);
  saveContas();
  renderContas();
}
function renderContas() {
  const box = $("gateAccs");
  box.innerHTML = "";
  $("gateSaved").hidden = !contas.length;
  for (const c of contas) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gateAcc";
    const av = document.createElement("span");
    av.className = "avatar";
    fillAvatar(av, c);
    const t = document.createElement("span");
    t.className = "meText";
    const n = document.createElement("b");
    n.textContent = c.name;
    const s = document.createElement("small");
    s.textContent = `${c.username}${c.bot ? " (bot)" : ""} · ${c.id}`;
    t.append(n, s);
    const x = document.createElement("span");
    x.className = "gateAccX";
    x.title = "Tirar esta conta do PC";
    x.innerHTML = `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
    x.addEventListener("click", (e) => { e.stopPropagation(); removeConta(c.id); });
    b.append(av, t, x);
    b.addEventListener("click", () => enterSaved(c, b));
    box.append(b);
  }
}
function lockApp() {
  $("gate").classList.remove("out");
  document.body.classList.add("locked");
  document.querySelector(".app").inert = true;
  $("gateErr").textContent = "";
  renderContas();
  setTimeout(() => $("gateToken").focus(), 50);
}
function unlockApp() {
  if (!document.body.classList.contains("locked")) return;
  $("gate").classList.add("out");
  document.body.classList.remove("locked");
  document.querySelector(".app").inert = false;
  go("home");
}
lockApp();

// Entra com um token: confere no Discord, libera o app e (se pedido) guarda a conta.
async function login(tk, bot, remember) {
  const u = await invoke("check_token", { token: tk, isBot: bot });
  state.user = u;
  state.token = tk;
  state.tokenType = bot ? "bot" : "user";
  state.prev = null;
  $("token").value = tk;
  $$("#tokenType button").forEach((b) => b.classList.toggle("on", b.dataset.v === state.tokenType));
  unlockApp();
  showUser(u);
  log(`Conectado como ${u.global_name || u.username}`, "ok");
  avisarUso(u);
  if (remember) {
    try {
      await invoke("save_account", { id: u.id, token: tk, isBot: bot });
      upsertConta(u);
    } catch (e) { log(`Não deu pra salvar a conta: ${e}`, "warn"); }
  } else if (contas.some((c) => c.id === u.id)) {
    upsertConta(u); // já estava salva: só atualiza nome e foto
  }
  $("remember").checked = contas.some((c) => c.id === u.id);
  return u;
}
async function enterSaved(c, btn) {
  $("gateErr").textContent = "";
  $$(".gateAcc").forEach((b) => (b.disabled = true));
  try {
    const saved = await invoke("load_account", { id: c.id });
    if (!saved) {
      $("gateErr").textContent = "O token dessa conta não está mais salvo neste PC.";
      await removeConta(c.id);
      return;
    }
    const [tk, bot] = saved;
    await login(tk, bot, true);
  } catch (e) {
    $("gateErr").textContent = `${c.name}: ${e}`;
  } finally {
    $$(".gateAcc").forEach((b) => (b.disabled = false));
  }
}
async function gateEnter() {
  const tk = $("gateToken").value.trim();
  if (!tk) { $("gateErr").textContent = "Cole o token primeiro."; return; }
  const btn = $("gateEnter");
  btn.disabled = true;
  $("gateErr").textContent = "";
  try {
    await login(tk, false, $("gateRemember").checked); // só conta de usuário (login por bot saiu na 0.1.14)
    $("gateToken").value = "";
    $("gateToken").type = "password";
  } catch (e) {
    $("gateErr").textContent = `${e}`;
  } finally {
    btn.disabled = false;
  }
}
$("gateEnter").addEventListener("click", gateEnter);
$("gateToken").addEventListener("keydown", (e) => e.key === "Enter" && !$("gateEnter").disabled && gateEnter());
$("gateEye").addEventListener("click", () => {
  const t = $("gateToken");
  t.type = t.type === "password" ? "text" : "password";
});
$("token").addEventListener("keydown", (e) => e.key === "Enter" && !$("checkBtn").disabled && connect(true));

$("eyeBtn").addEventListener("click", () => {
  const t = $("token");
  t.type = t.type === "password" ? "text" : "password";
});

$("checkBtn").addEventListener("click", async () => {
  await connect(true);
});

// "Criar meu perfil": o app gera um código preso à sua conta e abre o site
$("perfilBtn").addEventListener("click", async () => {
  if (!state.token) { toast("Conecte sua conta em Conta e token primeiro."); go("settings"); return; }
  const b = $("perfilBtn");
  b.disabled = true;
  try {
    await invoke("link_criar_perfil", { token: state.token, isBot: state.tokenType === "bot" });
    toast("Abrindo o tomalerda.com no navegador…");
  } catch (e) {
    toast(String(e).slice(0, 160), 5000);
  } finally {
    b.disabled = false;
  }
});

function showUser(u) {
  const name = u.global_name || u.username;
  $("account").textContent = `Conectado como ${name}.`;
  $("helloName").textContent = name;
  setTimeout(() => window.tmNitroMini?.(), 300); // cartões de Nitro/impulso da tela inicial
  $("helloSub").textContent = u.bot ? "Conta de bot" : "Conta de usuário";
  $("userName").textContent = name;
  $("userTag").textContent = u.username;
  fillAvatar($("avatar"), u);
  $("switchBtn").hidden = false;
}

// menuzinho da conta no perfil do canto de baixo: trocar de conta ou sair
function closeUserMenu() {
  $("userMenu").hidden = true;
  $("meBtn").classList.remove("open");
}
$("meBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  if (!state.user) return go("settings"); // desconectado: vai direto pra conectar
  const open = $("userMenu").hidden;
  $("userMenu").hidden = !open;
  $("meBtn").classList.toggle("open", open);
});
document.addEventListener("click", (e) => { if (!e.target.closest(".userWrap")) closeUserMenu(); });
document.addEventListener("keydown", (e) => e.key === "Escape" && closeUserMenu());
$("umAccount").addEventListener("click", () => { closeUserMenu(); go("settings"); });
$("umSwitch").addEventListener("click", () => { closeUserMenu(); switchAccount(); });
$("umLogout").addEventListener("click", () => { closeUserMenu(); switchAccount(false); });

// ================= trocar de conta =================
// Volta pra tela de entrada com o campo limpo. A conta anterior fica guardada
// só na memória, pra dar pra voltar nela se clicou sem querer.
// keep = false: "Sair da conta" (sem o atalho de voltar; a conta salva continua na lista)
function switchAccount(keep = true) {
  if (state.running) return toast(keep ? "Pare o processo antes de trocar de conta." : "Pare o processo antes de sair.");
  if (idle.on) { idleStop(); log("Modo ausente desligado pra trocar de conta.", "warn"); }
  state.prev = keep && state.user ? { user: state.user, token: state.token, type: state.tokenType } : null;
  if (!keep && state.user) log(`Saiu da conta ${state.user.global_name || state.user.username}.`, "warn");
  state.user = null;
  state.token = null;
  $("token").value = "";
  $("token").type = "password";
  $("account").textContent = "";
  $("userName").textContent = "Desconectado";
  $("userTag").textContent = "clique pra conectar";
  $("avatar").textContent = "?";
  $("dmTarget").hidden = true;
  $("helloName").textContent = "visitante";
  window.tmNitroMini?.();
  $("switchBtn").hidden = true;
  const p = state.prev;
  $("gateBack").hidden = !p;
  if (p) $("gateBackName").textContent = p.user.global_name || p.user.username;
  $("gateSub").textContent = p ? "Escolha outra conta ou cole um token novo." : "Cole seu token pra entrar no painel.";
  lockApp();
}
function backToPrev() {
  const p = state.prev;
  if (!p) return;
  state.user = p.user;
  state.token = p.token;
  state.tokenType = p.type;
  $$("#tokenType button").forEach((b) => b.classList.toggle("on", b.dataset.v === p.type));
  $("token").value = p.token;
  state.prev = null;
  unlockApp();
  showUser(p.user);
  log(`De volta pra ${p.user.global_name || p.user.username}`, "ok");
}
$("swapBtn").addEventListener("click", () => switchAccount());
$("switchBtn").addEventListener("click", () => switchAccount());
$("gateBack").addEventListener("click", backToPrev);

async function connect(fromButton) {
  const btn = $("checkBtn");
  btn.disabled = true;
  $("account").textContent = "Conectando…";
  try {
    const tk = $("token").value.trim();
    if (!tk) throw "cole o token primeiro.";
    const remember = $("remember").checked;
    const u = await login(tk, isBot(), fromButton && remember);
    if (fromButton && remember) toast("Conta guardada no Cofre do Windows.");
    if (fromButton && !remember && contas.some((c) => c.id === u.id)) await removeConta(u.id);
  } catch (e) {
    $("account").textContent = `Erro: ${e}`;
  } finally {
    btn.disabled = false;
  }
}

$("remember").addEventListener("change", async () => {
  if (!state.user) return;
  if ($("remember").checked) {
    try {
      await invoke("save_account", { id: state.user.id, token: state.token, isBot: isBot() });
      upsertConta(state.user);
      toast("Conta guardada no Cofre do Windows.");
    } catch (e) { toast(`Não deu pra salvar: ${e}`); $("remember").checked = false; }
  } else {
    await removeConta(state.user.id);
    toast("Conta apagada deste PC.");
  }
});

// Versões até a 0.1.10 guardavam um token só: vira uma conta salva da tela de entrada.
(async () => {
  try {
    const old = await invoke("load_token");
    if (!old) return;
    const [tk, bot] = old;
    const u = await invoke("check_token", { token: tk, isBot: bot });
    await invoke("save_account", { id: u.id, token: tk, isBot: bot });
    upsertConta(u);
    await invoke("forget_token");
    if (document.body.classList.contains("locked")) renderContas();
  } catch {}
})();

