// ================= barra do topo =================
function toast(msg, ms = 3200) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), ms);
}
try {
  const win = window.__TAURI__.window.getCurrentWindow();
  $("wClose").addEventListener("click", () => win.close());
  $("wMin").addEventListener("click", () => win.minimize());
  $("wHide").addEventListener("click", async () => {
    await win.hide();
    log("Em segundo plano — clique no ícone perto do relógio para voltar.", "info");
  });
  // versão instalada (vem do próprio app) na barra lateral e na abertura
  window.__TAURI__.app.getVersion().then((v) => {
    for (const [id, txt] of [["appVer", `v${v}`], ["spVer", `versão ${v}`], ["gateVer", `v${v}`]]) {
      const el = $(id);
      if (el) { el.textContent = txt; el.hidden = false; }
    }
  }).catch(() => {});
  // dois cliques na barra = maximizar / voltar
  document.querySelector(".tbTitle").addEventListener("dblclick", () => win.toggleMaximize());
  // maximizada = cantos retos; normal = arredondada
  const syncMax = async () => {
    try { document.body.classList.toggle("maxed", await win.isMaximized()); } catch {}
  };
  win.onResized(syncMax);
  syncMax();
} catch (e) {
  console.error(e);
}

// ================= atualização =================
// Confere ao abrir, a cada 1 min e quando a janela volta pro foco (o latest.json tem
// menos de 1 KB). Achou versão nova: instala sozinho assim que o app
// estiver parado (sem processo rodando e sem modo ausente ligado) e reabre na hora.
// O botão na barra lateral continua lá pra quem quiser atualizar na mão.
const upd = { version: null, installing: false, failed: 0 };
async function installUpdate(auto) {
  if (upd.installing) return;
  upd.installing = true;
  const btn = $("updBtn");
  btn.disabled = true;
  $("updText").textContent = "Baixando…";
  if (auto) toast(`Atualizando pra v${upd.version}… o app reabre sozinho.`);
  const off = await window.__TAURI__.event.listen("update-progress", (e) => ($("updText").textContent = `Baixando ${e.payload}%`));
  try {
    await invoke("install_update"); // o app reabre sozinho no fim
  } catch (e) {
    off();
    upd.installing = false;
    upd.failed++;
    btn.disabled = false;
    $("updText").textContent = "Tentar de novo";
    toast(`Não deu pra atualizar: ${e}`);
  }
}
const busy = () => state.running || (typeof idle !== "undefined" && idle.on);
async function checkUpdate() {
  if (upd.installing) return;
  try {
    const v = await invoke("check_update");
    if (!v) return;
    upd.version = v;
    $("updText").textContent = `Atualizar (v${v})`;
    $("updBtn").hidden = false;
    // automático: só se não estiver no meio de nada e sem ter falhado 2x seguidas
    if (!busy() && upd.failed < 2) installUpdate(true);
  } catch (e) {
    console.warn("atualização:", e);
  }
}
$("updBtn").addEventListener("click", () => installUpdate(false));
setTimeout(checkUpdate, 4000);
// a cada minuto: se já sabe da versão nova (esperando um processo acabar), tenta instalar;
// senão, confere no servidor
setInterval(() => {
  if (upd.version) { if (!upd.installing && !busy() && upd.failed < 2) installUpdate(true); }
  else checkUpdate();
}, 60 * 1000);
// voltou pra janela: confere na hora (no máximo 1x a cada 20 s)
let lastFocusCheck = 0;
window.addEventListener("focus", () => {
  if (Date.now() - lastFocusCheck < 20000) return;
  lastFocusCheck = Date.now();
  checkUpdate();
});

// ================= segurança da interface =================
// sem menu do botão direito (exceto em campos de texto) e sem atalhos de recarregar/inspecionar
document.addEventListener("contextmenu", (e) => {
  if (!e.target.closest("input, textarea")) e.preventDefault();
});
document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "f5" || k === "f12" || (e.ctrlKey && (k === "r" || k === "u" || k === "p")) || (e.ctrlKey && e.shiftKey && (k === "i" || k === "j" || k === "c"))) {
    e.preventDefault();
  }
});
// pausa as animações do fundo quando a janela está escondida/minimizada (economiza CPU)
document.addEventListener("visibilitychange", () => document.documentElement.classList.toggle("paused", document.hidden));

// ================= tela de abertura =================
(function splash() {
  const sp = $("splash");
  if (!look.splash) { sp.remove(); return; }
  const hearts = $("spHearts");
  for (let i = 0; i < 18; i++) {
    const h = document.createElement("span");
    h.textContent = ["♥", "✦", "♡"][i % 3];
    h.style.left = Math.random() * 100 + "%";
    h.style.fontSize = 10 + Math.random() * 18 + "px";
    h.style.animationDuration = 4 + Math.random() * 4 + "s";
    h.style.animationDelay = -Math.random() * 6 + "s";
    hearts.append(h);
  }
  const eraserDone = splashEraser(sp); // a borrachinha apaga o nome e ele volta escrito
  const MSGS = ["acordando…", "apagando a bagunça…", "polindo o vidro…", "escolhendo as cores…", "quase lá…", "pronto!"];
  let pct = 0;
  (function tick() {
    pct = Math.min(100, pct + 1 + Math.random() * 2.6);   // ~4 s, junto com a borrachinha
    $("spBar").style.width = pct + "%";
    $("spPct").textContent = Math.floor(pct) + "%";
    $("spMsg").textContent = MSGS[Math.min(MSGS.length - 1, Math.floor(pct / 20))];
    if (pct < 100) return setTimeout(tick, 60 + Math.random() * 70);
    // só sai depois que a borrachinha terminou (no máximo 2 s de espera)
    Promise.race([eraserDone, new Promise((r) => setTimeout(r, 2000))]).then(() =>
      setTimeout(() => {
        sp.classList.add("out");
        setTimeout(() => sp.remove(), 650);
      }, 260));
  })();
})();

// Abertura: aparecem umas mensagens velhas no lugar do nome e um cursor apaga letra por letra
// (como backspace), até sobrar o "tomalerda" escrito. Limpo e com cara de "apagar mensagens".
async function splashEraser(sp) {
  const card = sp.querySelector(".spCard"), logo = sp.querySelector(".spLogo");
  if (!card || !logo) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const final = logo.textContent.trim();
  const txt = document.createElement("span");
  const cur = document.createElement("i");
  cur.className = "spCursor";
  logo.textContent = "";
  logo.classList.add("digitando");
  logo.append(txt, cur);

  const escrever = async (s, ms) => { for (const ch of s) { txt.textContent += ch; await sleep(ms + Math.random() * 30); } };
  const apagar = async (ms) => {
    while (txt.textContent.length) {
      txt.textContent = txt.textContent.slice(0, -1);
      cur.classList.remove("bate"); void cur.offsetWidth; cur.classList.add("bate");
      await sleep(ms);
    }
  };

  await sleep(500);                                   // deixa o cartão terminar de entrar
  // o nome já aparece escrito, o cursor apaga tudo e escreve de novo
  txt.textContent = final;
  await sleep(700);
  await apagar(55);
  await sleep(250);
  await escrever(final, 75);
  await sleep(350);
  cur.classList.add("some");
  await sleep(300);
  logo.classList.remove("digitando");
  logo.textContent = final;
  logo.classList.add("shine");
  setTimeout(() => logo.classList.remove("shine"), 700);
}

// caixas extras que só aparecem com a opção ligada
[["idAfk", "afkBox"], ["idReply", "replyBox"]].forEach(([t, box]) => {
  const upd = () => $(box).classList.toggle("show", $(t).checked);
  $(t).addEventListener("change", upd);
  setTimeout(upd);
});

$("stopBtn").addEventListener("click", async () => {
  state.queue = [];
  $("statusText").textContent = "Parando…";
  await invoke("stop_deletion");
});
$("clearLog").addEventListener("click", () => ($("log").innerHTML = ""));

