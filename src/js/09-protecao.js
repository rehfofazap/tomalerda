// ================= whitelist =================
// Duas listas: pessoas/PVs/canais e servidores. Salva sozinho. Os nomes (de quem
// é cada ID) ficam guardados à parte, só pra mostrar na lista.
let wlNames = {};
try { wlNames = JSON.parse(localStorage.getItem("whitelistNomes") || "{}"); } catch {}
const WL = {
  u: { list: () => state.whitelist, key: "whitelist", ul: "wlList", input: "wlInput", count: "wlCountU" },
  g: { list: () => state.wlGuilds, key: "whitelistServidores", ul: "wlgList", input: "wlgInput", count: "wlCountG" },
};
function renderWhitelist() {
  for (const k of ["u", "g"]) {
    const w = WL[k], ul = $(w.ul);
    ul.innerHTML = "";
    w.list().forEach((id, i) => {
      const li = document.createElement("li");
      const ico = document.createElement("span");
      ico.className = "wlIco";
      ico.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[k === "u" ? "shield" : "server"]}</svg>`;
      const t = document.createElement("span");
      t.className = "wlText";
      const b = document.createElement("b");
      b.textContent = wlNames[id] || (k === "u" ? "ID protegido" : "Servidor protegido");
      const s = document.createElement("small");
      s.textContent = id;
      t.append(b, s);
      const rm = document.createElement("button");
      rm.className = "wlRm";
      rm.title = "Tirar da whitelist";
      rm.innerHTML = `<svg viewBox="0 0 24 24">${ICONS.trash}</svg>`;
      rm.onclick = () => { w.list().splice(i, 1); saveWhitelist(); };
      li.append(ico, t, rm);
      ul.append(li);
    });
    $(w.count).textContent = w.list().length;
  }
}
function saveWhitelist() {
  try {
    localStorage.setItem("whitelist", JSON.stringify(state.whitelist));
    localStorage.setItem("whitelistServidores", JSON.stringify(state.wlGuilds));
    localStorage.setItem("whitelistNomes", JSON.stringify(wlNames));
  } catch {}
  renderWhitelist();
}
function addWhitelist(k) {
  const w = WL[k], id = val(w.input);
  if (!isId(id)) return checkId(w.input);
  if (!w.list().includes(id)) w.list().push(id);
  $(w.input).value = "";
  if (!$("useWhitelist").checked) { $("useWhitelist").checked = true; $("useWhitelist").dispatchEvent(new Event("change")); }
  saveWhitelist();
  // descobre de quem é (pessoa/PV/canal) pra mostrar o nome
  if (k === "u" && state.token && !wlNames[id]) {
    invoke("lookup_target", { token: state.token, isBot: isBot(), id })
      .then((t) => { if (t && t.name) { wlNames[id] = t.name; saveWhitelist(); } })
      .catch(() => {});
  }
}
for (const k of ["u", "g"]) {
  $(k === "u" ? "wlAdd" : "wlgAdd").addEventListener("click", () => addWhitelist(k));
  $(WL[k].input).addEventListener("keydown", (e) => e.key === "Enter" && addWhitelist(k));
}
try {
  state.whitelist = JSON.parse(localStorage.getItem("whitelist") || "[]");
  state.wlGuilds = JSON.parse(localStorage.getItem("whitelistServidores") || "[]");
  $("useWhitelist").checked = localStorage.getItem("usarWhitelist") === "1";
} catch {}
$("useWhitelist").addEventListener("change", () => {
  try { localStorage.setItem("usarWhitelist", $("useWhitelist").checked ? "1" : ""); } catch {}
});
renderWhitelist();
const protectedId = (...ids) =>
  $("useWhitelist").checked && ids.some((id) => id && (state.whitelist.includes(id) || state.wlGuilds.includes(id)));

// ================= opções =================
$("useDelay").addEventListener("change", () => $("delayBox").classList.toggle("show", $("useDelay").checked));
// atalhos (whitelist / delay) nas páginas de limpeza: espelho das chaves de Preferências
function syncChips() {
  $$("[data-sync]").forEach((c) => (c.checked = $(c.dataset.sync).checked));
}
$$("[data-sync]").forEach((c) => c.addEventListener("change", () => {
  const orig = $(c.dataset.sync);
  orig.checked = c.checked;
  orig.dispatchEvent(new Event("change"));
}));
["useWhitelist", "useDelay"].forEach((id) => $(id).addEventListener("change", syncChips));
setTimeout(syncChips);
$("useDates").addEventListener("change", () => $("dateBox").classList.toggle("show", $("useDates").checked));
$("delay").addEventListener("input", () => ($("delayVal").textContent = `${$("delay").value} ms`));

