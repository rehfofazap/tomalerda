// ================= insígnias de alguém · backup de servidor =================
// Só leitura. O Rust faz o trabalho (src-tauri/src/extras.rs e servidor.rs). As estatísticas ficam em 16-estatisticas-nitro.js.

(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const num = (n) => Number(n || 0).toLocaleString("pt-BR");
  const dataBR = (v) => { if (!v) return ""; const d = new Date(v); return isNaN(d) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }); };
  const quando = (page, fn) => {
    const pg = document.querySelector(`.page[data-page="${page}"]`); if (!pg) return;
    new MutationObserver(() => { if (pg.classList.contains("active")) fn(); }).observe(pg, { attributes: true, attributeFilter: ["class"] });
  };
  const msg = (id, t, ruim = false) => { const e = $(id); if (!e) return; e.textContent = t; e.classList.toggle("err", ruim); };

  // ------------------------------------------------------------ insígnias
  const chipInsignia = (b) => {
    const ico = b.icon_url ? `<img src="${esc(b.icon_url)}" alt="" loading="lazy">` : "";
    return `<span class="profChip bdg" title="${esc(b.description)}">${ico}<span>${esc(b.description)}</span></span>`;
  };
  const listaInsignias = (p) => {
    const extra = [];
    if (p.premium_since) extra.push(`<span class="profChip bdg nitro" title="Nitro desde ${esc(dataBR(p.premium_since))}"><span>Nitro desde ${esc(dataBR(p.premium_since))}</span></span>`);
    if (p.boost_since) extra.push(`<span class="profChip bdg boost" title="Impulsionando desde ${esc(dataBR(p.boost_since))}"><span>Impulsionando desde ${esc(dataBR(p.boost_since))}</span></span>`);
    const todas = p.badges.map(chipInsignia).concat(extra);
    return todas.length ? todas.join("") : `<span class="profNone">Nenhuma insígnia.</span>`;
  };

  async function verInsignias() {
    if (!hasToken()) return;
    const id = $("bdgId").value.trim();
    if (!isId(id)) { $("bdgId").classList.add("bad"); setTimeout(() => $("bdgId").classList.remove("bad"), 600); return msg("bdgMsg", "O ID tem só números (15 a 21).", true); }
    msg("bdgMsg", "Carregando…");
    $("bdgGo").disabled = true;
    try {
      const p = await invoke("user_badges", { token: state.token, isBot: isBot(), userId: id });
      const out = $("bdgOut");
      const av = p.avatar_url ? `<img class="bdgAv" src="${esc(p.avatar_url)}" alt="">` : `<span class="bdgAv vazio">${esc((p.global_name || p.username || "?")[0])}</span>`;
      out.innerHTML = `<div class="bdgWho">${av}<div><b>${esc(p.global_name || p.username)}</b><small>@${esc(p.username)} · conta de ${esc(dataBR(p.created_ms))}</small></div></div>
        <div class="profBadges">${listaInsignias(p)}</div>${p.bio ? `<p class="bdgBio">${esc(p.bio)}</p>` : ""}`;
      out.hidden = false;
      msg("bdgMsg", p.full ? "" : "Só os selos públicos apareceram (o perfil completo não abriu pra essa conta).");
    } catch (e) {
      $("bdgOut").hidden = true;
      msg("bdgMsg", `Erro: ${e}`, true);
    } finally { $("bdgGo").disabled = false; }
  }
  $("bdgGo")?.addEventListener("click", verInsignias);
  $("bdgId")?.addEventListener("keydown", (e) => { if (e.key === "Enter") verInsignias(); });

  // ------------------------------------------------------------ backup de servidor
  let sbOcupado = false;
  let sbCarregado = false;
  async function carregarServidores() {
    const sel = $("sbGuild"); if (!sel) return;
    if (!state.token) { sel.innerHTML = `<option value="">Conecte a conta primeiro</option>`; return; }
    sel.innerHTML = `<option value="">Carregando servidores…</option>`;
    try {
      const lista = await invoke("listar_servidores", { token: state.token, isBot: isBot() });
      sel.innerHTML = `<option value="">Escolha o servidor (${lista.length})</option>` +
        lista.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}${g.owner ? " (seu)" : ""}</option>`).join("");
      sbCarregado = true;
    } catch (e) {
      sel.innerHTML = `<option value="">Não deu pra carregar: ${esc(e)}</option>`;
    }
  }
  quando("backup", () => { if (!sbCarregado) carregarServidores(); });
  $("sbReload")?.addEventListener("click", carregarServidores);
  const sbBusy = (on) => { sbOcupado = on; $("sbGo").textContent = on ? "Parar" : "Fazer backup do servidor"; $("sbGo").classList.toggle("off", on); };
  $("sbGo")?.addEventListener("click", async () => {
    if (sbOcupado) { invoke("stop_deletion"); return msg("sbMsg", "Parando…"); }
    if (!hasToken()) return;
    const guildId = $("sbGuild").value;
    if (!guildId) return msg("sbMsg", "Escolha o servidor.", true);
    if (!$("bkDir").value) return msg("sbMsg", "Escolha a pasta de destino no cartão de backup de mensagens.", true);
    sbBusy(true);
    msg("sbMsg", "Começando…");
    try {
      await invoke("backup_servidor", { config: { token: state.token, isBot: isBot(), guildId, withImages: $("sbImgs").checked, outDir: $("bkDir").value } });
    } catch (e) { sbBusy(false); msg("sbMsg", String(e), true); }
  });
  listen("srvbk-progress", (e) => msg("sbMsg", String(e.payload)));
  listen("srvbk-finished", (e) => {
    sbBusy(false);
    const r = e.payload;
    msg("sbMsg", `Pronto: ${r.name} · ${r.categorias} categorias, ${r.canais} canais, ${r.cargos} cargos, ${r.emojis} emojis, ${r.figurinhas} figurinhas${r.imagens ? ` (${r.imagens} imagens)` : ""}. Pasta: ${r.path}`);
    log(`✔ Backup do servidor ${r.name} salvo em ${r.path}`, "ok");
    toast("Backup do servidor concluído.");
  });
  listen("srvbk-error", (e) => { sbBusy(false); msg("sbMsg", String(e.payload), true); });

})();
