// ================= log / progresso =================
function log(message, level = "info") {
  const li = document.createElement("li");
  li.className = level;
  li.title = message;
  const dot = document.createElement("i");
  const msg = document.createElement("span");
  msg.textContent = message;
  const t = document.createElement("time");
  t.textContent = new Date().toLocaleTimeString().slice(0, 5);
  li.append(dot, msg, t);
  const box = $("log");
  box.append(li);
  while (box.children.length > 600) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
}

function showProgress(p) {
  $("sScanned").textContent = state.base.scanned + p.scanned;
  $("sDeleted").textContent = state.base.deleted + p.deleted;
  $("sSkipped").textContent = state.base.skipped + p.skipped;
  $("lDeleted").textContent = p.dryRun ? "encontradas" : "feitas";
  state.lastP = p;
  // várias conversas: mostra em qual está (ex.: "PVs e DMs abertas · 6/14")
  if (state.current) $("taskLabel").textContent = p.steps > 0 && p.step > 0 && !p.counting && !p.opening ? `${state.current.label} · ${p.step}/${p.steps}` : state.current.label;
  // o tempo restante conta a partir de quando terminou de contar as mensagens
  if (p.counting) state.countingSeen = true;
  else if (state.countingSeen && !state.delStart) state.delStart = Date.now();
  // total de mensagens e quantas já foram
  const n = (x) => Number(x || 0).toLocaleString("pt-BR");
  const total = p.grandTotal != null ? p.grandTotal : !p.steps ? p.total : null;
  const cl = $("countLine");
  if (p.opening) cl.innerHTML = `Abrindo os PVs com seus amigos… <b>${n(p.step)}/${n(p.steps)}</b>`;
  else if (p.counting) cl.innerHTML = `Contando suas mensagens… <b>${n(p.step)}/${n(p.steps)}</b> conversas · <b>${n(p.grandTotal)}</b> achadas`;
  else if (total != null) cl.innerHTML = `<b>${n(p.deleted)}</b> de <b>${n(total)}</b> mensage${total === 1 ? "m apagada" : "ns apagadas"}`;
  else if (state.running) cl.innerHTML = `<b>${n(p.deleted)}</b> apagada${p.deleted === 1 ? "" : "s"}`;
  else cl.textContent = "";
  showEta();
  const bar = $("bar").parentElement;
  // % do processo inteiro vem pronta do Rust (já conta várias conversas); senão, pelo total
  const pc = p.percent != null ? p.percent : p.total ? ((p.deleted + p.skipped) / p.total) * 100 : null;
  if (pc != null) {
    bar.classList.remove("indeterminate");
    const v = Math.min(100, Math.max(0, pc));
    $("bar").style.width = v + "%";
    $("pct").textContent = `${Math.floor(v)}%`;
  } else {
    bar.classList.toggle("indeterminate", state.running);
    $("pct").textContent = "";
  }
}

// ================= tempo estimado =================
// Usa a velocidade real do processo (itens feitos ÷ tempo passado). Antes de ter
// dados suficientes, chuta pelo delay configurado (+ ~350 ms de rede por item).
function fmtDur(ms) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}
function showEta() {
  const p = state.lastP;
  if (!state.running || !p || !state.taskStart) { $("eta").textContent = ""; $("rate").textContent = ""; return; }
  if (p.counting || p.opening) { $("eta").textContent = p.opening ? "abrindo PVs antes de apagar…" : "contando antes de apagar…"; $("rate").textContent = ""; return; }
  const el = Date.now() - (state.delStart || state.taskStart);
  const done = p.deleted + p.skipped;
  const perMin = el > 5000 && done ? (done / el) * 60000 : 0;
  $("rate").textContent = perMin ? `${perMin >= 10 ? Math.round(perMin) : perMin.toFixed(1)} por min` : "";
  // com % (várias conversas, ou contagem feita antes): tempo que falta = proporcional
  if (p.percent != null && (p.steps > 0 || !p.total)) {
    if (p.percent >= 99.5) { $("eta").textContent = "terminando…"; return; }
    if (p.percent < 1 || el < 4000) { $("eta").textContent = "calculando o tempo…"; return; }
    $("eta").textContent = `falta ~${fmtDur((el * (100 - p.percent)) / p.percent)}`;
    return;
  }
  if (!p.total) {
    $("eta").textContent = `rodando há ${fmtDur(el)}`;
    return;
  }
  const left = Math.max(0, p.total - done);
  if (!left) { $("eta").textContent = "terminando…"; return; }
  const msEach = done >= 3 && el > 5000 ? el / done : state.taskDelay + 350;
  $("eta").textContent = `falta ~${fmtDur(left * msEach)}`;
}
setInterval(showEta, 1000);

const ACTION_BTNS = ["dmGo", "chBtn", "serverBtn", "kwBtn", "mdBtn", "pkgBtn", "unfriendBtn", "closeBtn", "leaveBtn"];

function setRunning(on) {
  state.running = on;
  $("statusDot").classList.toggle("on", on);
  $("statusPill").classList.toggle("on", on);
  document.querySelector(".activity").classList.toggle("running", on);
  if (!on) $("pct").textContent = "";
  $("statusText").textContent = on ? "Executando…" : "Parado";
  $("stopBtn").disabled = !on;
  ACTION_BTNS.forEach((id) => ($(id).disabled = on));
  $("bar").parentElement.classList.toggle("indeterminate", on);
  if (!on) $("taskLabel").textContent = "Nenhum processo";
  updateStartButton();
}

