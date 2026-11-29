// VPN: tela. Lê o estado (estado.js), chama o serviço (servico.js) e desenha.
// Cada bloco `render*` redesenha uma parte da página a partir do estado.

(() => {
  const S = vpnStore;
  const $v = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ico = (n) => `<svg viewBox="0 0 24 24">${ICONS[n] || ""}</svg>`;
  const msg = (e) => String(e?.message ?? e);

  const fmtRate = (b) => (b == null ? "—" : b < 1024 ? `${b} B/s` : b < 1048576 ? `${Math.round(b / 1024)} KB/s` : `${(b / 1048576).toFixed(1)} MB/s`);
  const fmtTime = (s) => {
    if (s == null) return "—";
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? `${h}h ${String(m).padStart(2, "0")}m` : m ? `${m}m ${String(x).padStart(2, "0")}s` : `${x}s`;
  };
  const pingClass = (ms) => (ms == null ? "" : ms < 60 ? "good" : ms < 150 ? "mid" : "bad");
  const KIND_NAME = { app: "Programa", ip: "IP", cidr: "Faixa", domain: "Domínio" };
  const KIND_HINT = { app: "chrome.exe", ip: "203.0.113.7", cidr: "10.0.0.0/8", domain: "exemplo.com" };

  let lastError = null;
  let loaded = false;

  // ---------------------------------------------------------------- carregar
  async function loadInfo() {
    try { S.set({ info: await VpnService.info() }); } catch (e) { lastError = msg(e); }
  }
  async function loadServers() {
    const q = S.get().query;
    try { S.set({ servers: await VpnService.servers({ ...q, country: q.country || null }) }); } catch (e) { lastError = msg(e); }
  }
  async function loadAll() {
    await loadInfo();
    try {
      const settings = await VpnService.settings();
      S.set({ settings, split: settings.split });
    } catch (e) { lastError = msg(e); }
    await loadServers();
    try { S.set({ report: await VpnService.splitReport() }); } catch (e) { lastError = msg(e); }
    loaded = true;
  }
  async function poll() {
    try { S.set({ snap: await VpnService.snapshot() }); } catch (e) { /* tela segue com o último estado */ }
  }

  let timer = null;
  const onPage = () => document.querySelector(".page.active")?.dataset.page === "vpn";
  function schedule() {
    clearTimeout(timer);
    const live = ["connecting", "connected"].includes(S.get().snap?.status);
    const ms = onPage() ? 1500 : live ? 6000 : 0; // fora da aba só acompanha se houver túnel
    if (ms) timer = setTimeout(async () => { await poll(); schedule(); }, ms);
  }

  // ---------------------------------------------------------------- aviso de instalação
  function renderNotice() {
    const { info, settings } = S.get();
    const rows = [];
    if (info && !info.installed) {
      rows.push(`<div class="vNote"><div><b>WireSock não encontrado</b><small>O app usa o WireSock Secure Connect como motor do túnel. Instale e volte aqui.</small></div>
        <button class="ghost small" data-n="site">Baixar o WireSock</button><button class="ghost small" data-n="recheck">Verificar de novo</button></div>`);
    } else if (info && !info.elevated) {
      rows.push(`<div class="vNote"><div><b>Precisa de administrador</b><small>Esse WireSock (o VPN Client antigo) só funciona com o app aberto como administrador. O WireSock Secure Connect não precisa disso.</small></div>
        <button class="primary small" data-n="admin">Reabrir como administrador</button></div>`);
    }
    if (settings && settings.server_count === 0) {
      rows.push(`<div class="vNote"><div><b>Nenhum servidor ainda</b><small>Use a Cloudflare WARP, grátis e sem conta (1 clique), ou importe os .conf da sua conta Proton.</small></div>
        <button class="primary small" data-n="warp">Usar Cloudflare WARP</button><button class="ghost small" data-n="import">Importar da Proton</button></div>`);
    }
    const box = $v("vNotice");
    box.hidden = rows.length === 0;
    box.innerHTML = rows.join("");
  }

  // ---------------------------------------------------------------- cabeçalho e números
  function renderHero() {
    const { snap, settings, servers, busy } = S.get();
    const st = snap?.status ?? "disconnected";
    const sel = servers.find((s) => s.id === settings?.selected);
    const titles = { disconnected: "Desconectado", connecting: "Conectando…", connected: "Conectado", error: "Erro" };
    let sub = "Escolha um servidor e conecte.";
    if (st === "connecting") sub = "Aguardando o WireSock abrir o túnel.";
    else if (st === "connected") sub = `${snap.server?.name ?? ""}${snap.server?.country_name ? " · " + snap.server.country_name : ""}${snap.confirmed ? "" : " · sem confirmação do WireSock"}`;
    else if (st === "error") sub = snap.error || "O túnel parou.";
    else if (lastError) sub = lastError;
    else if (sel) sub = `Pronto para conectar em ${sel.name}.`;
    $v("vTitle").textContent = titles[st];
    $v("vSub").textContent = sub;
    $v("vSub").classList.toggle("err", st === "error" || (st === "disconnected" && !!lastError));
    const dot = $v("vDot");
    dot.className = "bigDot" + (st === "connected" ? " on" : st === "connecting" ? " wait" : st === "error" ? " err" : "");
    const btn = $v("vToggle");
    const active = st === "connected" || st === "connecting";
    btn.textContent = busy.conn ? "…" : active ? (st === "connecting" ? "Cancelar" : "Desconectar") : "Conectar";
    btn.classList.toggle("off", active);
    btn.disabled = !!busy.conn;
    const nav = $v("vpnDot");
    if (nav) nav.className = "live" + (st === "connected" ? " on" : st === "connecting" ? " wait" : "");
  }

  function renderStats() {
    const { snap } = S.get();
    const on = snap && ["connecting", "connected"].includes(snap.status);
    $v("vIp").textContent = snap?.public_ip ?? "—";
    const mask = $v("vMask");
    if (snap?.status === "connected" && snap.public_ip) {
      mask.textContent = snap.masked ? "mascarado" : "igual ao original";
      mask.className = snap.masked ? "ok" : "warn";
    } else {
      mask.textContent = "";
      mask.className = "";
    }
    $v("vSrv").textContent = on && snap.server ? snap.server.name : "—";
    $v("vPing").textContent = on && snap.latency_ms != null ? `${snap.latency_ms} ms` : "—";
    $v("vDown").textContent = on ? fmtRate(snap.rx_bps) : "—";
    $v("vUp").textContent = on ? fmtRate(snap.tx_bps) : "—";
    $v("vTime").textContent = on ? fmtTime(snap.since_secs) : "—";
    const hint = $v("vIpHint");
    hint.textContent = snap?.status === "connected" && !snap.masked
      ? "O IP mostrado é o do próprio tomalerda. Com split tunneling ele só muda se o tomalerda estiver nas regras da VPN."
      : "";
    $v("vLog").textContent = snap?.log_tail?.length ? snap.log_tail.join("\n") : "Nada ainda.";
  }

  // ---------------------------------------------------------------- servidores
  function renderCountries() {
    const sel = $v("vCountry");
    const list = S.get().settings?.countries ?? [];
    const cur = S.get().query.country || "";
    sel.innerHTML = `<option value="">Todos os países</option>` + list.map(([c, n]) => `<option value="${esc(c)}">${esc(n || c)} (${esc(c)})</option>`).join("");
    sel.value = list.some(([c]) => c === cur) ? cur : "";
  }

  function renderServers() {
    const { servers, settings, snap, busy } = S.get();
    const box = $v("vList");
    // "Quer outro país?" só enquanto não há servidor com país (a WARP não tem)
    $v("vCountries").hidden = !settings?.server_count || (settings.countries?.length ?? 0) > 0;
    if (!servers.length) {
      box.innerHTML = `<p class="vEmpty">${settings?.server_count ? "Nenhum servidor com esses filtros." : "Use a Cloudflare WARP (grátis) ou importe os .conf da Proton para ver os servidores."}</p>`;
      return;
    }
    const connectedId = snap?.status === "connected" || snap?.status === "connecting" ? snap.server?.id : null;
    box.innerHTML = servers.map((s) => {
      const ms = s.latency_ms;
      const isSel = s.id === settings?.selected;
      const isOn = s.id === connectedId;
      return `<div class="vRow${isSel ? " sel" : ""}${isOn ? " on" : ""}" data-id="${esc(s.id)}">
        <span class="vCc">${esc(s.country || "??")}</span>
        <div class="vInfo"><b>${esc(s.name)}${s.free ? '<i class="vTag">free</i>' : ""}</b><small>${esc(s.country_name || "País desconhecido")} · ${esc(s.endpoint_ip)}</small></div>
        <span class="vPingTag ${pingClass(ms)}">${ms == null ? "—" : ms + " ms"}</span>
        <button class="vStar${s.favorite ? " on" : ""}" data-act="fav" title="Favorito">${ico("star")}</button>
        <button class="ghost small" data-act="go"${busy.conn ? " disabled" : ""}>${isOn ? "Conectado" : "Conectar"}</button>
        <button class="vX" data-act="del" title="Remover servidor">${ico("close")}</button>
      </div>`;
    }).join("");
  }

  // ---------------------------------------------------------------- split tunneling
  function renderSplit() {
    const { split, report } = S.get();
    $v("sMode").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === split.mode));
    $v("sModeHint").textContent = split.mode === "exclude"
      ? "Todo o tráfego passa pela VPN. Os alvos da lista ficam de fora e usam a internet normal."
      : "Só os alvos da lista passam pela VPN. O resto do PC usa a internet normal.";
    const list = $v("sList");
    list.innerHTML = split.targets.length
      ? split.targets.map((t) => `<div class="vT${t.enabled ? "" : " off"}" data-id="${esc(t.id)}">
          <span class="vKind">${KIND_NAME[t.kind]}</span><code>${esc(t.value)}</code>
          <label class="toggle"><input type="checkbox" data-act="tog"${t.enabled ? " checked" : ""} /><span></span></label>
          <button class="vX" data-act="rm" title="Remover">${ico("close")}</button></div>`).join("")
      : `<p class="vEmpty">Nenhum alvo ainda.</p>`;
    $v("sSummary").innerHTML = (report?.summary ?? []).map((l) => `<li>${esc(l)}</li>`).join("");
    $v("sWarn").innerHTML = (report?.warnings ?? []).map((w) => `<p>${esc(w)}</p>`).join("");
    $v("sPreview").textContent = report?.preview || "(sem configuração para mostrar)";
  }

  function renderProfiles() {
    const { settings, servers } = S.get();
    const box = $v("vProfiles");
    const profiles = settings?.profiles ?? [];
    if (!profiles.length) { box.innerHTML = `<p class="vEmpty">Nenhum perfil importado.</p>`; return; }
    box.innerHTML = profiles.map((p) => `<div class="vProf" data-id="${esc(p.id)}">
      <div class="vInfo"><b>Chave ${esc(p.id.slice(1, 7))}</b><small>${esc(p.address)}${p.dns ? " · DNS " + esc(p.dns) : ""}</small></div>
      <button class="ghost small" data-act="rmprof">Remover</button></div>`).join("");
  }

  // cada bloco só redesenha quando os dados dele mudam (a tela recebe estado a cada 1,5 s)
  const last = {};
  const when = (key, data, fn) => {
    const sig = JSON.stringify(data);
    if (last[key] === sig) return;
    last[key] = sig;
    fn();
  };
  function renderAll() {
    const st = S.get();
    renderHero();
    renderStats();
    when("notice", [st.info, st.settings?.server_count], renderNotice);
    when("countries", st.settings?.countries, renderCountries);
    when("servers", [st.servers, st.settings?.selected, st.settings?.server_count, st.snap?.status, st.snap?.server?.id, st.busy.conn], renderServers);
    when("split", [st.split, st.report], renderSplit);
    when("profiles", st.settings?.profiles, renderProfiles);
  }
  S.subscribe(renderAll);

  // ---------------------------------------------------------------- ações
  const guard = async (key, fn) => {
    S.busy(key, true);
    try { return await fn(); } catch (e) { lastError = msg(e); toast(msg(e), 5200); log(`VPN: ${msg(e)}`, "error"); } finally { S.busy(key, false); }
  };

  async function connect(id) {
    const { info, settings } = S.get();
    if (!info?.installed) return toast("Instale o WireSock primeiro.");
    if (!info.elevated) return toast("Abra o app como administrador (botão no aviso).");
    if (!settings?.server_count) { setTab("profile"); return toast("Importe os servidores da Proton primeiro."); }
    lastError = null;
    await guard("conn", async () => {
      if (["connected", "connecting"].includes(S.get().snap?.status)) await VpnService.disconnect();
      await VpnService.connect(id);
      await poll();
    });
    await loadAll();
    schedule();
  }

  async function toggle() {
    const st = S.get().snap?.status;
    if (st === "connected" || st === "connecting") {
      await guard("conn", async () => { await VpnService.disconnect(); lastError = null; await poll(); });
    } else {
      await connect(null);
    }
  }

  async function importFiles() {
    if (!dialog) return toast("Seletor de arquivos indisponível.");
    const picked = await dialog.open({ multiple: true, filters: [{ name: "WireGuard (.conf ou .zip)", extensions: ["conf", "zip"] }, { name: "Todos os arquivos", extensions: ["*"] }] });
    const paths = Array.isArray(picked) ? picked : picked ? [picked] : [];
    if (!paths.length) return;
    await guard("import", async () => showImport(await VpnService.importFiles(paths)));
    await loadAll();
  }

  async function setupWarp() {
    await guard("import", async () => {
      toast("Registrando na Cloudflare WARP…");
      await VpnService.warpSetup();
      toast("Cloudflare WARP pronta. É só conectar.");
    });
    await loadAll();
  }

  function showImport(r) {
    const skipped = r.skipped.length ? ` ${r.skipped.length} ignorado(s): ${r.skipped.slice(0, 3).join("; ")}${r.skipped.length > 3 ? "…" : ""}` : "";
    $v("vImportMsg").textContent = `${r.imported} servidor(es) importado(s).${skipped}`;
    if (r.imported) toast(`${r.imported} servidor(es) importado(s).${r.skipped.length ? ` ${r.skipped.length} com problema.` : ""}`);
    // nada entrou: o motivo precisa aparecer na hora, não só na aba Perfil
    else if (r.skipped.length) toast(`Não importei: ${r.skipped[0]}${r.skipped.length > 1 ? ` (e mais ${r.skipped.length - 1})` : ""}`);
  }

  function setTab(t) {
    S.set({ tab: t });
    $v("vTabs").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    document.querySelectorAll(".vPane").forEach((p) => p.classList.toggle("on", p.dataset.t === t));
  }

  // ---------------------------------------------------------------- split: adicionar alvo
  let valTimer = null;
  const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  async function checkTarget() {
    const input = $v("sValue"), kind = $v("sKind").value, v = input.value.trim();
    input.classList.remove("bad");
    $v("sMsg").textContent = ""; $v("sMsg").className = "hint";
    if (!v) return null;
    try {
      const norm = await VpnService.validateTarget(kind, v);
      if (norm !== v) $v("sMsg").textContent = `Vai salvar como ${norm}`;
      return norm;
    } catch (e) {
      input.classList.add("bad");
      $v("sMsg").textContent = msg(e); $v("sMsg").className = "hint err";
      return null;
    }
  }
  async function saveSplit(split) {
    try {
      const report = await VpnService.saveSplit(split);
      S.set({ split, report });
      lastError = null;
    } catch (e) {
      $v("sMsg").textContent = msg(e); $v("sMsg").className = "hint err";
    }
  }
  async function addTarget() {
    const kind = $v("sKind").value;
    const value = await checkTarget();
    if (!value) { if (!$v("sValue").value.trim()) $v("sValue").focus(); return; }
    const cur = S.get().split;
    if (cur.targets.some((t) => t.kind === kind && t.value.toLowerCase() === value.toLowerCase())) {
      $v("sMsg").textContent = "Esse alvo já está na lista."; return;
    }
    $v("sValue").value = "";
    $v("sMsg").textContent = "";
    await saveSplit({ ...cur, targets: [...cur.targets, { id: newId(), kind, value, enabled: true }] });
  }

  // ---------------------------------------------------------------- eventos
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const refilter = debounce(loadServers, 150);

  $v("vToggle").addEventListener("click", toggle);

  $v("vNotice").addEventListener("click", async (e) => {
    const n = e.target.closest("[data-n]")?.dataset.n;
    if (n === "site") VpnService.openWiresockSite();
    else if (n === "recheck") { await loadInfo(); renderAll(); }
    else if (n === "admin") guard("admin", () => VpnService.restartElevated());
    else if (n === "import") importFiles();
    else if (n === "warp") setupWarp();
  });

  $v("vTabs").addEventListener("click", (e) => { const t = e.target.closest("button")?.dataset.t; if (t) setTab(t); });

  $v("vSearch").addEventListener("input", (e) => { S.get().query.search = e.target.value; refilter(); });
  $v("vCountry").addEventListener("change", (e) => { S.get().query.country = e.target.value || null; loadServers(); });
  $v("vSort").addEventListener("change", (e) => { S.get().query.sort = e.target.value; loadServers(); });
  $v("vFav").addEventListener("change", (e) => { S.get().query.favorites_only = e.target.checked; loadServers(); });
  $v("vFree").addEventListener("change", (e) => { S.get().query.free_only = e.target.checked; loadServers(); });
  $v("vMaxPing").addEventListener("input", (e) => {
    const v = +e.target.value, none = v >= 520;
    S.get().query.max_latency = none ? null : v;
    $v("vMaxPingVal").textContent = none ? "sem limite" : `${v} ms`;
    refilter();
  });

  $v("vProbe").addEventListener("click", () => guard("probe", async () => {
    toast("Medindo o ping dos servidores…");
    await VpnService.probe(); await loadServers(); toast("Ping medido.");
  }));
  $v("vFast").addEventListener("click", () => guard("fast", async () => {
    toast("Procurando o servidor mais rápido…");
    const id = await VpnService.fastest(S.get().query.country || null);
    await VpnService.select(id);
    await loadAll();
    const s = S.get().servers.find((x) => x.id === id);
    toast(`Mais rápido: ${s?.name ?? ""}${s?.latency_ms != null ? " (" + s.latency_ms + " ms)" : ""}`);
    await connect(id);
  }));
  $v("vImport").addEventListener("click", importFiles);
  $v("vWarp").addEventListener("click", setupWarp);
  $v("vProtonSite").addEventListener("click", () => VpnService.openProtonSite());
  $v("vImport3").addEventListener("click", importFiles);
  $v("vImport2").addEventListener("click", importFiles);
  $v("vPasteBtn").addEventListener("click", () => $v("vPasteBox").classList.toggle("show"));
  $v("vPasteGo").addEventListener("click", () => guard("import", async () => {
    showImport(await VpnService.importText($v("vPaste").value, $v("vPasteName").value));
    $v("vPaste").value = "";
    $v("vPasteBox").classList.remove("show");
    await loadAll();
  }));

  $v("vList").addEventListener("click", async (e) => {
    const row = e.target.closest(".vRow"); if (!row) return;
    const id = row.dataset.id, act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "fav") {
      const on = !row.querySelector(".vStar").classList.contains("on");
      await guard("fav", () => VpnService.setFavorite(id, on)); await loadServers();
    } else if (act === "del") {
      await guard("del", () => VpnService.removeServer(id)); await loadAll();
    } else if (act === "go") {
      await connect(id);
    } else {
      await guard("sel", () => VpnService.select(id));
      const settings = await VpnService.settings();
      S.set({ settings });
    }
  });

  $v("vProfiles").addEventListener("click", async (e) => {
    const btn = e.target.closest('[data-act="rmprof"]'); if (!btn) return;
    if (!btn.dataset.sure) {
      btn.dataset.sure = "1"; btn.textContent = "Clique de novo para remover";
      setTimeout(() => { delete btn.dataset.sure; btn.textContent = "Remover"; }, 3000);
      return;
    }
    await guard("rmprof", () => VpnService.removeProfile(btn.closest(".vProf").dataset.id));
    await loadAll();
  });

  // split
  $v("sMode").addEventListener("click", (e) => {
    const v = e.target.closest("button")?.dataset.v; if (!v) return;
    saveSplit({ ...S.get().split, mode: v });
  });
  $v("sKind").addEventListener("change", () => {
    const k = $v("sKind").value;
    $v("sValue").placeholder = KIND_HINT[k];
    $v("sPickApp").style.display = k === "app" ? "" : "none";
    checkTarget();
  });
  $v("sValue").addEventListener("input", () => { clearTimeout(valTimer); valTimer = setTimeout(checkTarget, 220); });
  $v("sValue").addEventListener("keydown", (e) => { if (e.key === "Enter") addTarget(); });
  $v("sAdd").addEventListener("click", addTarget);
  $v("sPickApp").addEventListener("click", async () => {
    if (!dialog) return;
    const p = await dialog.open({ multiple: false, filters: [{ name: "Programa", extensions: ["exe"] }] });
    if (p) { $v("sValue").value = String(p).split(/[\\/]/).pop(); checkTarget(); }
  });
  $v("sList").addEventListener("click", (e) => {
    const row = e.target.closest(".vT"); if (!row) return;
    const cur = S.get().split, id = row.dataset.id;
    if (e.target.closest('[data-act="rm"]')) saveSplit({ ...cur, targets: cur.targets.filter((t) => t.id !== id) });
  });
  $v("sList").addEventListener("change", (e) => {
    const row = e.target.closest(".vT"); if (!row || e.target.dataset.act !== "tog") return;
    const cur = S.get().split;
    saveSplit({ ...cur, targets: cur.targets.map((t) => (t.id === row.dataset.id ? { ...t, enabled: e.target.checked } : t)) });
  });

  // entrar e sair da aba: carregar na primeira vez e ligar/desligar o acompanhamento
  new MutationObserver(() => {
    if (onPage()) {
      if (!loaded) loadAll();
      else loadInfo();
      poll().then(schedule);
    }
    schedule();
  }).observe(document.querySelector('.page[data-page="vpn"]'), { attributes: true, attributeFilter: ["class"] });
  // Nada é consultado ao abrir o app: IP e estado só são pedidos com a aba aberta ou com túnel ativo.
})();
