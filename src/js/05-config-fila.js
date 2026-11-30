// ================= config =================
function dateToMs(value, endOfDay = false) {
  if (!value) return null;
  const d = new Date(value + (endOfDay ? "T23:59:59" : "T00:00:00"));
  return isNaN(d) ? null : d.getTime();
}

const isBot = () => state.tokenType === "bot";
const val = (id) => $(id).value.trim();
const isId = (s) => /^\d{15,21}$/.test(s);
// confere um campo de ID: vazio passa (se opcional), formato errado avisa e foca
function checkId(id, optional = false) {
  const v = val(id);
  if (!v && optional) return true;
  if (isId(v)) return true;
  $(id).focus();
  $(id).classList.add("bad");
  setTimeout(() => $(id).classList.remove("bad"), 1200);
  toast(v ? "Esse ID não parece certo — tem que ser só números." : "Preencha o ID.");
  return false;
}

function baseConfig() {
  const useDates = $("useDates").checked;
  return {
    token: state.token,
    isBot: isBot(),
    mode: null,
    guildId: null,
    channelId: null,
    authorId: null,
    content: null,
    afterMs: useDates ? dateToMs($("after").value) : null,
    beforeMs: useDates ? dateToMs($("before").value, true) : null,
    delayMs: $("useDelay").checked ? parseInt($("delay").value, 10) : 1200,
    dryRun: false,
    onlyAttachments: false,
    whitelist: $("useWhitelist").checked ? [...state.whitelist, ...state.wlGuilds] : [],
    leaveGroups: false,
    packagePath: null,
    packageScope: null,
  };
}

function hasToken() {
  if (state.token) return true;
  log("Conecte um token primeiro.", "error");
  lockApp();
  return false;
}
function needUser() {
  if (!isBot()) return false;
  log("Essa função só funciona com token de usuário.", "error");
  return true;
}

// ================= fila de processos =================
function startQueue(tasks) {
  if (state.running || !tasks.length || !hasToken()) return;
  state.queue = tasks;
  state.base = { scanned: 0, deleted: 0, skipped: 0 };
  $("bar").style.width = "0";
  showProgress({ scanned: 0, deleted: 0, skipped: 0, dryRun: false });
  setRunning(true);
  runNext();
}

async function runNext() {
  const task = state.queue.shift();
  if (!task) {
    state.current = null;
    setRunning(false);
    return;
  }
  state.current = task;
  state.taskStart = Date.now();
  state.taskDelay = task.config.delayMs || 1200;
  state.lastP = null;
  state.delStart = 0;
  state.countingSeen = false;
  $("countLine").textContent = "";
  $("taskLabel").textContent = task.label;
  $("bar").style.width = "0";
  log(`▶ ${task.label}`, "ok");
  try {
    await invoke("start_deletion", { config: task.config });
  } catch (e) {
    log(String(e), "error");
    runNext();
  }
}

const run = (label, extra) => startQueue([{ label, config: { ...baseConfig(), ...extra } }]);

// Tudo é de verdade: exige sempre um segundo clique pra confirmar
function guarded(button, confirmHtml, fn) {
  if (state.pendingStart === fn.name) {
    clearTimeout(state.confirmTimer);
    if (state.pendingStart) {
      button.classList.remove("confirm");
      button.innerHTML = button.dataset.html;
    }
    state.pendingStart = null;
    fn();
    updateStartButton();
    return;
  }
  state.pendingStart = fn.name;
  button.dataset.html = button.innerHTML;
  button.innerHTML = confirmHtml;
  button.classList.add("confirm");
  state.confirmTimer = setTimeout(() => {
    state.pendingStart = null;
    button.classList.remove("confirm");
    button.innerHTML = button.dataset.html;
    updateStartButton();
  }, 4000);
}
const CONFIRM = "Clique de novo para confirmar";

// ================= componentes =================
$$(".segmented").forEach((seg) => {
  seg.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      seg.dispatchEvent(new Event("change"));
    })
  );
});
const segVal = (id) => $(id).querySelector("button.on").dataset.v;

$$(".expandable").forEach((opt) => {
  const toggle = opt.querySelector(".toggle input");
  opt.addEventListener("click", (e) => {
    if (e.target.closest(".expand, .toggle, input, select, textarea, button, a")) return;
    opt.classList.toggle("open");
  });
  toggle.addEventListener("change", () => toggle.checked && opt.classList.add("open"));
});
$$(".option:not(.expandable):not(.optWrap)").forEach((opt) => {
  const t = opt.querySelector(".toggle input");
  // clicar na linha vira a chave, mas não quando o clique foi num campo, lista, botão ou link dela
  if (t) opt.addEventListener("click", (e) => { if (!e.target.closest(".toggle, input, select, textarea, button, a, label, .expand")) t.click(); });
});

