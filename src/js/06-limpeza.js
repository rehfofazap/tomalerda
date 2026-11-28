// ================= privados =================
function selectedTasks() {
  return $$(".task:checked").map((c) => c.value);
}
function updateStartButton() {
  const n = selectedTasks().length;
  const btn = $("startBtn");
  if (!btn.classList.contains("confirm")) btn.textContent = `Iniciar processos (${n}/4)`;
  btn.disabled = n === 0 || state.running;
}
$$(".task").forEach((c) => c.addEventListener("change", updateStartButton));

// palavras-chave das ações adicionais (dá pra pôr várias)
let batchWords = [];
try { batchWords = JSON.parse(localStorage.getItem("palavras") || "[]"); } catch {}
function renderWords() {
  const ul = $("batchKwList");
  ul.innerHTML = "";
  batchWords.forEach((w, i) => {
    const li = document.createElement("li");
    li.textContent = w;
    const rm = document.createElement("button");
    rm.textContent = "×";
    rm.title = "Tirar";
    rm.onclick = () => { batchWords.splice(i, 1); saveWords(); };
    li.append(rm);
    ul.append(li);
  });
}
function saveWords() {
  try { localStorage.setItem("palavras", JSON.stringify(batchWords)); } catch {}
  renderWords();
}
function addWord() {
  const w = val("batchKw");
  if (!w) return $("batchKw").focus();
  if (!batchWords.some((x) => x.toLowerCase() === w.toLowerCase())) batchWords.push(w);
  $("batchKw").value = "";
  if (!$("kwTask").checked) { $("kwTask").checked = true; updateStartButton(); }
  saveWords();
}
$("batchKwAdd").addEventListener("click", addWord);
$("batchKw").addEventListener("keydown", (e) => e.key === "Enter" && addWord());
renderWords();

$("startBtn").addEventListener("click", () => {
  if (needUser()) return;
  const sel = selectedTasks();
  // palavra digitada e não adicionada: vale também
  if (sel.includes("keyword") && val("batchKw")) addWord();
  if (sel.includes("keyword") && !batchWords.length) {
    $("batchKw").focus();
    return toast("Digite a palavra-chave e clique no +.");
  }
  guarded($("startBtn"), CONFIRM, function dmTasks() {
    const tasks = [];
    const add = (label, extra) => tasks.push({ label, config: { ...baseConfig(), ...extra } });
    // ordem: palavra e mídias antes, porque "fechar conversa" tira o PV da lista
    if (sel.includes("keyword")) batchWords.forEach((w) => add(`Palavra “${w}” nos PVs`, { mode: "dms", content: w }));
    if (sel.includes("media")) add("Mídias e arquivos nos PVs", { mode: "dms", onlyAttachments: true });
    if (sel.includes("friends")) add("PVs com todos os amigos", { mode: "friends", unfriendAfter: $("unfriendAfter").checked });
    if (sel.includes("dms")) add("PVs e DMs abertas", { mode: "dms", closeAfter: $("closeAfter").checked });
    startQueue(tasks);
  });
});

$("dmGo").addEventListener("click", () => {
  const id = val("dmId");
  if (!checkId("dmId")) return;
  const who = $("dmTName").textContent;
  guarded($("dmGo"), "Confirmar?", function singleDm() {
    run(who && !$("dmTarget").classList.contains("bad") ? `PV ${who}` : `PV ${id}`, { mode: "channel", channelId: id });
  });
});

// prévia de quem é o ID: foto, nome e @ (sozinho ao colar, ou na lupa)
let lookSeq = 0, lookTimer = 0;
function fillTargetAvatar(el, t) {
  el.innerHTML = "";
  if (t && t.avatar) {
    const img = document.createElement("img");
    img.alt = "";
    img.src = t.avatar;
    img.onerror = () => (el.textContent = (t.name || "?").replace("#", "")[0].toUpperCase());
    el.append(img);
  } else if (t && t.kind === "group") {
    el.innerHTML = `<svg viewBox="0 0 24 24">${ICONS.users}</svg>`;
  } else if (t && t.kind === "channel") {
    el.innerHTML = `<svg viewBox="0 0 24 24">${ICONS.hash}</svg>`;
  } else {
    el.textContent = t ? (t.name || "?")[0].toUpperCase() : "?";
  }
}
async function lookupDm() {
  const id = val("dmId");
  const box = $("dmTarget");
  if (!isId(id)) { box.hidden = true; return; }
  const my = ++lookSeq;
  box.hidden = false;
  box.classList.remove("bad");
  box.classList.add("loading");
  $("dmTName").textContent = "Procurando…";
  $("dmTSub").textContent = id;
  fillTargetAvatar($("dmTAv"), null);
  try {
    if (!state.token) throw "Conecte a conta primeiro.";
    const t = await invoke("lookup_target", { token: state.token, isBot: isBot(), id });
    if (my !== lookSeq) return;
    if (!t) throw "Não achei esse ID.";
    $("dmTName").textContent = t.name;
    $("dmTSub").textContent = t.sub;
    fillTargetAvatar($("dmTAv"), t);
  } catch (e) {
    if (my !== lookSeq) return;
    box.classList.add("bad");
    $("dmTName").textContent = "Não achei esse ID";
    $("dmTSub").textContent = String(e).slice(0, 220);
    $("dmTSub").title = String(e);
  } finally {
    if (my === lookSeq) box.classList.remove("loading");
  }
}
$("dmId").addEventListener("input", () => {
  clearTimeout(lookTimer);
  if (!isId(val("dmId"))) { lookSeq++; $("dmTarget").hidden = true; return; }
  lookTimer = setTimeout(lookupDm, 450);
});
$("dmId").addEventListener("keydown", (e) => e.key === "Enter" && lookupDm());
$("dmFind").addEventListener("click", () => (checkId("dmId") ? lookupDm() : null));

// ================= servidores =================
$("chBtn").addEventListener("click", () => {
  const ch = val("chId");
  if (!checkId("chId") || !checkId("chGuild", true) || !checkId("authorId", true)) return;
  const guild = val("chGuild") || null;
  const mode = !isBot() && guild ? "search" : "channel";
  guarded($("chBtn"), CONFIRM, function channelTask() {
    run(`Canal ${ch}`, { mode, channelId: ch, guildId: mode === "search" ? guild : null, authorId: val("authorId") || null });
  });
});

$("serverBtn").addEventListener("click", () => {
  const g = val("guildId");
  if (!checkId("guildId")) return;
  if (needUser()) return;
  const mentions = $("alsoMentions").checked;
  guarded($("serverBtn"), CONFIRM, function guildTask() {
    run(mentions ? `Servidor ${g} + menções` : `Servidor ${g}`, { mode: mentions ? "guildmentions" : "search", guildId: g });
  });
});

// ================= alvo (palavra-chave / mídias) =================
function wireTarget(segId, inputId) {
  const upd = () => {
    const v = segVal(segId);
    $(inputId).style.display = v === "dms" ? "none" : "";
    $(inputId).placeholder = v === "guild" ? "ID do servidor" : "ID do PV, grupo ou canal";
  };
  $(segId).addEventListener("change", upd);
  upd();
}
wireTarget("kwWhere", "kwId");
wireTarget("mdWhere", "mdId");

function targetConfig(segId, inputId) {
  const where = segVal(segId);
  const id = val(inputId);
  if (where === "dms") return needUser() ? null : { mode: "dms" };
  if (!checkId(inputId)) return null;
  if (where === "guild") return needUser() ? null : { mode: "search", guildId: id };
  return { mode: "channel", channelId: id };
}

$("kwBtn").addEventListener("click", () => {
  const word = val("kwText");
  if (!word) return $("kwText").focus();
  const t = targetConfig("kwWhere", "kwId");
  if (!t) return;
  guarded($("kwBtn"), CONFIRM, function keywordTask() {
    run(`Palavra “${word}”`, { ...t, content: word });
  });
});

$("mdBtn").addEventListener("click", () => {
  const t = targetConfig("mdWhere", "mdId");
  if (!t) return;
  guarded($("mdBtn"), CONFIRM, function mediaTask() {
    run("Mídias e arquivos", { ...t, onlyAttachments: true });
  });
});

// ================= pacote =================
async function pick(directory) {
  if (!dialog) return log("Seletor de arquivos indisponível — cole o caminho.", "error");
  const p = await dialog.open({
    multiple: false,
    directory,
    filters: directory ? undefined : [{ name: "Pacote do Discord", extensions: ["zip"] }],
  });
  if (p) $("pkgPath").value = p;
}
$("pkgZip").addEventListener("click", () => pick(false));
$("pkgDir").addEventListener("click", () => pick(true));

$("pkgBtn").addEventListener("click", () => {
  const path = val("pkgPath");
  if (!path) return $("pkgPath").focus();
  if (needUser()) return;
  guarded($("pkgBtn"), CONFIRM, function packageTask() {
    run("Pacote de dados", { mode: "package", packagePath: path, packageScope: segVal("pkgScope") });
  });
});

// ================= amigos / PVs / servidores =================
$("unfriendBtn").addEventListener("click", () => {
  if (needUser()) return;
  guarded($("unfriendBtn"), CONFIRM, function unfriendTask() {
    run("Remover todos os amigos", { mode: "removefriends" });
  });
});
$("closeBtn").addEventListener("click", () => {
  if (needUser()) return;
  const groups = $("leaveGroups").checked;
  guarded($("closeBtn"), CONFIRM, function closeTask() {
    run(groups ? "Fechar PVs e sair dos grupos" : "Fechar todos os PVs", { mode: "closedms", leaveGroups: groups });
  });
});
$("leaveBtn").addEventListener("click", () => {
  guarded($("leaveBtn"), CONFIRM, function leaveTask() {
    run("Sair de todos os servidores", { mode: "leaveguilds" });
  });
});

