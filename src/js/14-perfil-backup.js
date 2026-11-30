// ================= meu perfil · backup · exportar =================
// Só leitura: nada aqui apaga nem envia mensagem. O Rust (src-tauri/src/extras.rs) faz o trabalho.

(() => {
  const when = (page, fn) =>
    new MutationObserver(() => { if (document.querySelector(`.page[data-page="${page}"]`).classList.contains("active")) fn(); })
      .observe(document.querySelector(`.page[data-page="${page}"]`), { attributes: true, attributeFilter: ["class"] });
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ---------------------------------------------------------------- meu perfil
  const ageText = (ms) => {
    if (!ms) return "–";
    const days = Math.floor((Date.now() - ms) / 86400000);
    if (days >= 730) return `${Math.floor(days / 365)} anos`;
    if (days >= 60) return `${Math.floor(days / 30)} meses`;
    return `${Math.max(days, 0)} dias`;
  };

  async function loadProfile() {
    const hint = $("profHint");
    if (!state.token) { hint.textContent = "Conecte um token primeiro (Conta e token)."; return; }
    $("profReload").disabled = true;
    hint.textContent = "Carregando…";
    try {
      const p = await invoke("my_profile", { token: state.token, isBot: isBot() });
      const nome = p.global_name || p.username;
      $("profName").textContent = nome;
      $("profTag").textContent = `@${p.username}`;
      $("profNitro").textContent = p.premium === "Sem Nitro" ? "" : p.premium;
      $("profNitro").hidden = p.premium === "Sem Nitro";
      const img = $("profAvatar");
      img.hidden = !p.avatar_url;
      if (p.avatar_url) img.src = p.avatar_url;
      $("pfInicial").textContent = p.avatar_url ? "" : [...nome][0] || "?";
      // banner: a imagem do perfil; sem imagem, a cor do perfil; sem cor, a do tema
      const ban = $("pfBanner");
      ban.style.backgroundImage = p.banner_url ? `url("${p.banner_url.replace(/["\\]/g, "")}")` : "";
      ban.style.setProperty("--pfCor", p.accent_color != null ? `#${p.accent_color.toString(16).padStart(6, "0")}` : "");
      ban.classList.toggle("img", !!p.banner_url);
      $("profFriends").textContent = p.friends ?? "–";
      $("profGuilds").textContent = p.guilds ?? "–";
      $("profAge").textContent = ageText(p.created_ms);
      $("pfMfa").textContent = p.mfa ? "ligada" : "desligada";
      $("pfMfa").classList.toggle("ruim", !p.mfa);
      // cartões de informação; Nitro e impulso são completados pelo tmNitro (16-estatisticas-nitro.js)
      const svg = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ""}</svg>`;
      const criada = new Date(p.created_ms);
      const item = (id, ico, rot, valor, sub = "", copiar = "") =>
        `<div class="pfItem" id="${id}"><span class="pfRot">${svg(ico)}${rot}</span><b>${valor}${copiar ? `<button class="pfCopiar" data-copiar="${esc(copiar)}" title="Copiar">${svg("copy")}</button>` : ""}</b><small>${sub}</small></div>`;
      $("pfInfo").innerHTML =
        item("pfId", "hash", "ID", `<code>${esc(p.id)}</code>`, "", p.id) +
        item("pfUser", "user", "Usuário", esc(p.username), "", p.username) +
        item("pfCriada", "calendar", "Conta criada", criada.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }), `há ${ageText(p.created_ms)}`) +
        item("pfIdioma", "globe", "Idioma", esc(p.locale || "?"), p.mfa ? "2FA ligada" : "2FA desligada: ligue nas configurações do Discord") +
        item("pfInfoNitro", "crown", "Nitro", esc(p.premium), "carregando…") +
        item("pfInfoBoost", "zap", "Impulso", "–", "carregando…");
      // insígnias, Nitro e impulso: cartão próprio (js/16-estatisticas-nitro.js)
      window.tmNitro?.();
      $("profConns").innerHTML = p.connections.length
        ? p.connections.map((c) => `<span class="profChip">${esc(c.kind)} · ${esc(c.name)}${c.verified ? " ✓" : ""}</span>`).join("")
        : `<span class="profNone">${isBot() ? "Bots não têm contas conectadas." : "Nenhuma conta conectada."}</span>`;
      hint.textContent = `2FA ${p.mfa ? "ligado" : "desligado"} · idioma ${p.locale || "?"}`;
    } catch (e) {
      hint.textContent = `Erro: ${e}`;
    } finally {
      $("profReload").disabled = false;
    }
  }
  $("profReload").addEventListener("click", loadProfile);
  $("pfInfo").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copiar]"); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.classList.add("ok"); toast("Copiado."); setTimeout(() => b.classList.remove("ok"), 1200); } catch { toast("Não deu pra copiar."); }
  });
  when("perfil", loadProfile);

  // ---------------------------------------------------------------- backup
  let busy = false;
  const setMsg = (t, bad = false) => { $("bkMsg").textContent = t; $("bkMsg").classList.toggle("err", bad); };
  const setBusy = (on) => {
    busy = on;
    $("bkGo").textContent = on ? "Parar" : "Fazer backup";
    $("bkGo").classList.toggle("off", on);
  };

  try { $("bkDir").value = localStorage.getItem("bkDir") || ""; } catch {}
  $("bkFormat").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $("bkFormat").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  });
  $("bkPick").addEventListener("click", async () => {
    if (!dialog) return setMsg("Seletor de pastas indisponível.", true);
    const p = await dialog.open({ multiple: false, directory: true });
    if (p) { $("bkDir").value = p; try { localStorage.setItem("bkDir", p); } catch {} }
  });

  $("bkGo").addEventListener("click", async () => {
    if (busy) { invoke("stop_deletion"); return setMsg("Parando…"); }
    if (!hasToken()) return;
    const channelId = $("bkChannel").value.trim();
    if (!isId(channelId)) { $("bkChannel").classList.add("bad"); setTimeout(() => $("bkChannel").classList.remove("bad"), 600); return setMsg("O ID do canal tem só números (15 a 21).", true); }
    if (!$("bkDir").value) return setMsg("Escolha a pasta de destino.", true);
    setMsg("Começando…");
    setBusy(true);
    try {
      await invoke("backup_messages", {
        config: {
          token: state.token, isBot: isBot(), channelId,
          onlyMine: $("bkMine").checked, format: segVal("bkFormat") ?? $("bkFormat").querySelector("button.on").dataset.v,
          withMedia: $("bkMedia").checked, outDir: $("bkDir").value,
        },
      });
    } catch (e) { setBusy(false); setMsg(String(e), true); }
  });

  listen("backup-progress", (e) => {
    const p = e.payload;
    setMsg(p.phase === "media" ? `${p.media} anexo(s) baixado(s)…` : `${p.saved} mensagem(ns) lida(s)…`);
  });
  listen("backup-finished", (e) => {
    setBusy(false);
    const r = e.payload;
    setMsg(`Pronto: ${r.messages} mensagem(ns)${r.media ? `, ${r.media} anexo(s)` : ""}. Pasta: ${r.path}`);
    log(`✔ Backup salvo em ${r.path}`, "ok");
    toast("Backup concluído.");
  });
  listen("backup-error", (e) => { setBusy(false); setMsg(String(e.payload), true); });

  // ---------------------------------------------------------------- exportar listas
  async function exportList(kind) {
    if (!hasToken()) return;
    if (!$("bkDir").value) { $("exMsg").textContent = "Escolha a pasta de destino no cartão de cima."; $("exMsg").classList.add("err"); return; }
    $("exMsg").classList.remove("err");
    $("exMsg").textContent = "Exportando…";
    try {
      const path = await invoke("export_list", { token: state.token, isBot: isBot(), kind, outDir: $("bkDir").value });
      $("exMsg").textContent = `Salvo em ${path}`;
      toast("Lista exportada.");
    } catch (e) {
      $("exMsg").textContent = `Erro: ${e}`;
      $("exMsg").classList.add("err");
    }
  }
  $("exFriends").addEventListener("click", () => exportList("friends"));
  $("exGuilds").addEventListener("click", () => exportList("guilds"));
})();
