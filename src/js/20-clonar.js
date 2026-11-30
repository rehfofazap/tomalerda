// ================= clonar servidor =================
// Origem: só servidores seus ou onde você é admin. Destino: só servidores seus.
// O nome do destino tem que ser digitado pra liberar o botão (o Rust confere de novo).
// Rust: src-tauri/src/clonar.rs

(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const pg = document.querySelector('.page[data-page="backup"]');
  if (!$("cardClone") || !pg) return;
  let lista = [], ocupado = false, carregado = null;
  const msg = (t, ruim = false) => { $("clnMsg").textContent = t; $("clnMsg").classList.toggle("err", ruim); };
  const nomeDestino = () => lista.find((g) => g.id === $("clnDestino").value)?.name || "";

  async function carregar() {
    if (!state.token || isBot()) { $("clnOrigem").innerHTML = $("clnDestino").innerHTML = `<option value="">${isBot() ? "Use a sua conta, não um bot" : "Conecte a conta primeiro"}</option>`; return; }
    if (carregado === state.token) return;
    try {
      lista = await invoke("listar_servidores", { token: state.token, isBot: false });
      carregado = state.token;
      const origens = lista.filter((g) => g.admin), destinos = lista.filter((g) => g.owner);
      $("clnOrigem").innerHTML = `<option value="">${origens.length ? `Escolha a origem (${origens.length})` : "Nenhum servidor seu ou com admin"}</option>` + origens.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}${g.owner ? " (seu)" : " (admin)"}</option>`).join("");
      $("clnDestino").innerHTML = `<option value="">${destinos.length ? `Escolha o destino (${destinos.length})` : "Você não é dono de nenhum servidor"}</option>` + destinos.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("");
    } catch (e) { msg(`Não deu pra carregar os servidores: ${e}`, true); }
  }

  function conferir() {
    const o = $("clnOrigem").value, d = $("clnDestino").value, nome = nomeDestino();
    $("clnConfirmaBox").hidden = !d;
    $("clnConfirmaTxt").innerHTML = d ? `Pra confirmar, digite <b>${esc(nome)}</b>` : "";
    $("clnAviso").classList.toggle("leve", !$("clnApagar").checked);
    $("clnAviso").querySelector("span").innerHTML = $("clnApagar").checked
      ? "O servidor de destino vai ter os canais e cargos <b>apagados e trocados</b>. Isso não tem volta. Faça o backup dele antes, no cartão de cima, se quiser guardar."
      : "Sem apagar: os canais e cargos da origem são <b>somados</b> aos que o destino já tem.";
    const ok = o && d && o !== d && $("clnConfirma").value.trim().toLowerCase() === nome.trim().toLowerCase();
    $("clnGo").disabled = !ocupado && !ok;
    if (o && d && o === d) msg("A origem e o destino não podem ser o mesmo servidor.", true);
  }
  ["clnOrigem", "clnDestino", "clnApagar"].forEach((id) => $(id).addEventListener("change", () => { if (id === "clnDestino") $("clnConfirma").value = ""; conferir(); }));
  $("clnConfirma").addEventListener("input", conferir);
  // não deixa colar: tem que digitar o nome mesmo
  $("clnConfirma").addEventListener("paste", (e) => e.preventDefault());

  const botao = (on) => {
    ocupado = on;
    $("clnGo").innerHTML = on ? `<svg viewBox="0 0 24 24">${ICONS.close}</svg>Parar` : `<svg viewBox="0 0 24 24">${ICONS.copy}</svg>Iniciar clonagem`;
    $("clnGo").classList.toggle("off", on);
    ["clnOrigem", "clnDestino", "clnApagar", "clnEmojis", "clnNome", "clnConfirma"].forEach((id) => ($(id).disabled = on));
    conferir();
  };
  $("clnGo").addEventListener("click", async () => {
    if (ocupado) { invoke("stop_deletion"); return msg("Parando…"); }
    if (!hasToken()) return;
    $("clnProg").hidden = false; $("clnBarra").style.width = "0%"; $("clnPassos").textContent = "Começando…";
    botao(true);
    try {
      await invoke("clonar_servidor", { config: { token: state.token, origem: $("clnOrigem").value, destino: $("clnDestino").value, apagar: $("clnApagar").checked, emojis: $("clnEmojis").checked, nomeIcone: $("clnNome").checked, confirmacao: $("clnConfirma").value } });
      log("🧬 Clonando servidor…", "info");
    } catch (e) { botao(false); msg(String(e), true); }
  });
  listen("clone-progress", (e) => {
    const p = e.payload || {};
    $("clnBarra").style.width = `${p.total ? Math.round((p.feito / p.total) * 100) : 0}%`;
    $("clnPassos").textContent = `${p.txt || ""}${p.total ? ` · ${p.feito}/${p.total}` : ""}`;
  });
  listen("clone-finished", (e) => {
    const r = e.payload || {};
    botao(false);
    $("clnConfirma").value = ""; conferir();
    $("clnBarra").style.width = "100%";
    $("clnPassos").textContent = `${r.cargos} cargos, ${r.canais} canais${r.emojis ? `, ${r.emojis} emojis` : ""} copiados de ${r.origem} pra ${r.destino}.`;
    msg(r.erros ? `Pronto, com ${r.erros} ${r.erros === 1 ? "item que não deu" : "itens que não deram"}${r.avisos?.length ? `: ${r.avisos.join(" · ")}` : "."}` : "Pronto. Tudo copiado.", false);
    log(`🧬 Clonagem concluída: ${r.origem} → ${r.destino}`, "ok");
    toast("Servidor clonado.");
    carregado = null; // a lista de servidores pode ter mudado (nome)
  });
  listen("clone-error", (e) => { botao(false); msg(String(e.payload), true); log(`🧬 ${e.payload}`, "error"); });

  new MutationObserver(() => { if (pg.classList.contains("active")) carregar(); }).observe(pg, { attributes: true, attributeFilter: ["class"] });
})();
