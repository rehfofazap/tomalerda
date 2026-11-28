// ================= eventos do backend =================
listen("deletion-progress", (e) => showProgress(e.payload));
listen("deletion-log", (e) => log(e.payload.message, e.payload.level));
listen("deletion-finished", (e) => {
  const p = e.payload;
  showProgress(p);
  state.base.scanned += p.scanned;
  state.base.deleted += p.deleted;
  state.base.skipped += p.skipped;
  log(`✔ ${state.current?.label ?? "Processo"}: ${p.deleted} ${p.dryRun ? "encontradas" : "feitas"}, ${p.skipped} puladas.`, "ok");
  if (p.cancelled) state.queue = [];
  runNext();
});
listen("deletion-error", (e) => {
  log(`Erro: ${e.payload}`, "error");
  runNext();
});

go("home");
updateStartButton();
idleStats();

// conta quem usa o app: manda só o ID e o nome da conta do Discord (nunca o token)
function avisarUso(u) {
  try {
    const versao = (window.__TAURI__ && window.__TAURI__.app) ? window.__TAURI__.app.getVersion() : Promise.resolve("");
    versao.catch(() => "").then((v) => fetch("https://discord.tomalerda.com/api/cl/uso", {
      method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ id: u.id, nome: u.global_name || u.username, versao: v || "" }),
    })).catch(() => {});
  } catch (_) { /* sem internet: tudo bem */ }
}
