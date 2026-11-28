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
      $("profName").textContent = p.global_name || p.username;
      $("profTag").textContent = `@${p.username} · ID ${p.id}`;
      $("profNitro").textContent = p.premium;
      $("profNitro").classList.toggle("on", p.premium !== "Sem Nitro");
      const img = $("profAvatar");
      img.hidden = !p.avatar_url;
      if (p.avatar_url) img.src = p.avatar_url;
      $("profFriends").textContent = p.friends ?? "–";
      $("profGuilds").textContent = p.guilds ?? "–";
      $("profAge").textContent = ageText(p.created_ms);
      $("profBadges").innerHTML = p.badges.length
        ? p.badges.map((b) => `<span class="profChip">${esc(b)}</span>`).join("")
        : `<span class="profNone">Nenhum selo.</span>`;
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
