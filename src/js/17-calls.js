// ================= calls =================
// Uma conexão própria com o gateway (só enquanto a página está aberta) traz quem
// está em cada canal de voz e atualiza ao vivo. As ações (mover, desconectar, mutar,
// ensurdecer) vão pelo Rust (src-tauri/src/calls.rs), uma pessoa por vez.
// "Ficar em call" reaproveita o AFK em call do Modo ausente (12-modo-ausente.js).

(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const pg = document.querySelector('.page[data-page="calls"]');
  const VOZ = [2, 13]; // canal de voz e palco

  const cl = {
    ws: null, hb: null, seq: null, ackd: true, me: null,
    guilds: new Map(),     // id -> { id, name, icon, canais: Map(id -> {id,name,type,pos}), vs: Map(userId -> estado) }
    users: new Map(),      // id -> { id, nome, avatar }
    marcados: new Set(),   // userIds
    seguindo: null,        // { uid, nome } de quem você está seguindo
    ocupado: false,
  };

  const status = (t, ruim = false) => { $("clStatus").textContent = t; $("clStatus").classList.toggle("err", ruim); };
  const msg = (t, ruim = false) => { $("clMsg").textContent = t; $("clMsg").classList.toggle("err", ruim); };

  // ---------------------------------------------------------------- de onde vem a lista
  // A aba Calls NÃO mantém conexão própria com o Discord: duas sessões do app na mesma
  // conta fazem o Discord desconfiar e trocar o token (desloga tudo). Então:
  // - Modo ausente ligado: usa a conexão dele (12-modo-ausente.js manda os eventos em "tm-gw");
  // - desligado: só quando a pessoa clica em ↻, uma foto rápida (entra, lê, sai), no máximo
  //   uma a cada 3 minutos e contando no mesmo teto diário do Modo ausente.
  const INTERVALO_FOTO = 3 * 60 * 1000;
  const modoAusenteAoVivo = () => typeof idle !== "undefined" && idle.on && !!idle.me;
  window.addEventListener("tm-gw", (e) => { if (e.detail) evento(e.detail.t, e.detail.d, true); });

  function conectar(manual = false) {
    if (!state.token) { status("Conecte a conta primeiro.", true); render(); return; }
    if (isBot()) { status("Use a sua conta (não bot) pra ver as calls.", true); return; }
    if (modoAusenteAoVivo()) {
      if (idle.ready && (!cl.me || manual)) evento("READY", idle.ready, true);
      status(`Ao vivo pelo Modo ausente · ${cl.guilds.size} servidores`);
      return;
    }
    if (!manual) {
      status(cl.guilds.size ? "Lista parada. Clique em ↻ pra atualizar, ou ligue o Modo ausente pra ver ao vivo." : "Clique em ↻ pra carregar quem está em call.");
      render();
      return;
    }
    if (cl.ws) return;
    let ultima = 0; try { ultima = +localStorage.getItem("clFoto") || 0; } catch {}
    const falta = INTERVALO_FOTO - (Date.now() - ultima);
    if (falta > 0) { status(`Pra proteger sua conta, dá pra atualizar de novo em ${Math.ceil(falta / 1000)}s. Ao vivo: ligue o Modo ausente.`, true); return; }
    if (typeof gwLogins === "function" && gwLogins() >= GW_TETO) { status("Muitas conexões hoje: pra proteger sua conta, a lista volta amanhã.", true); return; }
    try { localStorage.setItem("clFoto", String(Date.now())); } catch {}
    if (typeof gwLogins === "function") gwLogins(true);
    status("Carregando…");
    const token = state.token.trim().replace(/^"|"$/g, "");
    const ws = new WebSocket("wss://gateway.discord.gg/?v=10&encoding=json");
    cl.ws = ws;
    const sair = () => { if (cl.ws === ws) cl.ws = null; try { ws.close(1000); } catch {} };
    const limite = setTimeout(() => { sair(); if (!cl.guilds.size) status("O Discord demorou pra responder. Tente de novo daqui a pouco.", true); }, 20000);
    ws.onmessage = (e) => {
      let p; try { p = JSON.parse(e.data); } catch { return; }
      if (p.op === 10) ws.send(JSON.stringify({ op: 2, d: { token, properties: { os: "Windows", browser: "Chrome", device: "" }, compress: false } }));
      else if (p.op === 9) { clearTimeout(limite); sair(); status("O Discord recusou agora. Tente de novo em alguns minutos.", true); }
      else if (p.op === 0 && p.t === "READY") {
        evento("READY", p.d, false);
        clearTimeout(limite);
        setTimeout(sair, 1500); // leu, sai
      }
    };
    ws.onclose = (e) => {
      clearTimeout(limite);
      if (cl.ws === ws) cl.ws = null;
      if (e.code === 4004) status("Token inválido ou trocado. Conecte a conta de novo.", true);
    };
  }
  function desconectar() { const ws = cl.ws; cl.ws = null; try { ws?.close(1000); } catch {} }
  const guardarUser = (u) => {
    if (!u?.id) return;
    cl.users.set(u.id, { id: u.id, nome: u.global_name || u.username || u.id, avatar: u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : null });
  };
  function guardarGuild(g) {
    const p = g.properties || g;
    const canais = new Map();
    for (const c of g.channels || []) if (VOZ.includes(c.type)) canais.set(c.id, { id: c.id, name: c.name, type: c.type, pos: c.position ?? 0 });
    const vs = new Map();
    for (const v of g.voice_states || []) {
      if (!v.channel_id) continue;
      vs.set(v.user_id, v);
      if (v.member?.user) guardarUser(v.member.user);
    }
    for (const m of g.members || []) guardarUser(m.user);
    cl.guilds.set(g.id, { id: g.id, name: p.name || g.name || `Servidor ${String(g.id).slice(-4)}`, canais, vs });
  }

  function evento(t, d, aoVivo) {
    if (t === "READY") {
      cl.me = d.user;
      cl.guilds.clear();
      (d.users || []).forEach(guardarUser);
      guardarUser(d.user);
      (d.guilds || []).forEach(guardarGuild);
      status(aoVivo ? `Ao vivo pelo Modo ausente · ${cl.guilds.size} servidores` : `Atualizado às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · ligue o Modo ausente pra ver ao vivo`);
      preencherGuilds();
      render();
    } else if (t === "GUILD_CREATE") {
      guardarGuild(d);
      preencherGuilds();
      render();
    } else if (t === "VOICE_STATE_UPDATE") {
      const g = cl.guilds.get(d.guild_id); if (!g) return;
      if (d.member?.user) guardarUser(d.member.user);
      if (d.channel_id) g.vs.set(d.user_id, d); else { g.vs.delete(d.user_id); cl.marcados.delete(d.user_id); }
      if (cl.seguindo?.uid === d.user_id && d.channel_id) irPara(d.guild_id, d.channel_id);
      if (d.guild_id === $("clGuild").value) render(); else preencherGuilds();
    } else if (t === "CHANNEL_CREATE" || t === "CHANNEL_UPDATE") {
      const g = cl.guilds.get(d.guild_id);
      if (g && VOZ.includes(d.type)) { g.canais.set(d.id, { id: d.id, name: d.name, type: d.type, pos: d.position ?? 0 }); render(); }
    }
  }

  // ---------------------------------------------------------------- tela
  const pessoasNa = (g) => [...g.vs.values()].filter((v) => g.canais.has(v.channel_id) || v.channel_id).length;
  function preencherGuilds() {
    const sel = $("clGuild"), atual = sel.value || localStorage.getItem("clGuild") || "";
    const gs = [...cl.guilds.values()].sort((a, b) => pessoasNa(b) - pessoasNa(a) || a.name.localeCompare(b.name));
    sel.innerHTML = gs.length ? gs.map((g) => { const n = pessoasNa(g); return `<option value="${esc(g.id)}">${esc(g.name)}${n ? ` · ${n} em call` : ""}</option>`; }).join("") : `<option value="">Nenhum servidor</option>`;
    if (gs.some((g) => g.id === atual)) sel.value = atual;
    else if (gs[0]) sel.value = gs[0].id;
  }

  const ICO_MUDO = '<svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-.4 1.5M9 9v2a3 3 0 0 0 4.6 2.5"/><path d="M5 11a7 7 0 0 0 11.5 5.4M19 11a7 7 0 0 1-.6 2.8M12 18v3M4 4l16 16"/></svg>';
  const ICO_SURDO = '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 13.7-5.7M20 12v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M4 4l16 16"/></svg>';

  function pessoa(v) {
    const u = cl.users.get(v.user_id) || { id: v.user_id, nome: v.user_id, avatar: null };
    if (!cl.users.has(v.user_id)) buscarNome(v.user_id);
    const marc = cl.marcados.has(v.user_id);
    const prot = typeof protectedId === "function" && protectedId(v.channel_id, v.user_id);
    const tags = [
      v.mute || v.self_mute ? `<span class="clTag${v.mute ? " srv" : ""}" title="${v.mute ? "Mutado pelo servidor" : "Se mutou"}">${ICO_MUDO}</span>` : "",
      v.deaf || v.self_deaf ? `<span class="clTag${v.deaf ? " srv" : ""}" title="${v.deaf ? "Ensurdecido pelo servidor" : "Se ensurdeceu"}">${ICO_SURDO}</span>` : "",
      v.self_stream ? `<span class="clLive">AO VIVO</span>` : "",
      v.self_video ? `<span class="clLive cam">CÂMERA</span>` : "",
    ].join("");
    const av = u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : `<span>${esc([...String(u.nome)][0] || "?")}</span>`;
    const eu = v.user_id === cl.me?.id ? `<small class="clEu">você</small>` : "";
    return `<label class="clPessoa${marc ? " on" : ""}${prot ? " prot" : ""}" title="${prot ? "Na whitelist: ações pulam essa pessoa" : ""}"><input type="checkbox" data-u="${esc(v.user_id)}"${marc ? " checked" : ""}><span class="clAv">${av}</span><span class="clNome">${esc(u.nome)}${eu}</span>${tags}</label>`;
  }

  function render() {
    const lista = $("clLista");
    const g = cl.guilds.get($("clGuild").value);
    const antes = [$("clDestino").value, $("clFarmCanal").value];
    $("clDestino").innerHTML = `<option value="">Mover pra qual canal?</option>`;
    $("clFarmCanal").innerHTML = `<option value="">Escolha a call</option>`;
    if (!g) { lista.innerHTML = `<p class="profNone">${cl.ws ? "Escolha um servidor." : "Abra esta página com a conta conectada."}</p>`; contarMarcados(); return; }
    const canais = [...g.canais.values()].sort((a, b) => a.pos - b.pos);
    const opts = canais.map((c) => `<option value="${esc(c.id)}">${c.type === 13 ? "🎙 " : "🔊 "}${esc(c.name)}</option>`).join("");
    $("clDestino").innerHTML += opts;
    $("clFarmCanal").innerHTML += opts;
    if (g.canais.has(antes[0])) $("clDestino").value = antes[0];
    if (g.canais.has(antes[1])) $("clFarmCanal").value = antes[1];
    const porCanal = new Map();
    for (const v of g.vs.values()) { if (!porCanal.has(v.channel_id)) porCanal.set(v.channel_id, []); porCanal.get(v.channel_id).push(v); }
    const comGente = canais.filter((c) => porCanal.has(c.id));
    if (!comGente.length) { lista.innerHTML = `<p class="profNone clVazio">Ninguém em call nesse servidor agora.</p>`; contarMarcados(); return; }
    lista.innerHTML = comGente.map((c) => {
      const vs = porCanal.get(c.id).sort((a, b) => (cl.users.get(a.user_id)?.nome || "").localeCompare(cl.users.get(b.user_id)?.nome || ""));
      const todos = vs.every((v) => cl.marcados.has(v.user_id));
      return `<section class="clCanal"><header><span class="clCanalIco">${c.type === 13 ? ICO_PALCO : ICO_VOZ}</span><b>${esc(c.name)}</b><small>${vs.length} ${vs.length === 1 ? "pessoa" : "pessoas"}</small>
        <label class="mini"><input type="checkbox" data-canal="${esc(c.id)}"${todos ? " checked" : ""}><span></span>todos</label></header><div class="clPessoas">${vs.map(pessoa).join("")}</div></section>`;
    }).join("");
    contarMarcados();
  }
  const ICO_VOZ = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9Z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
  const ICO_PALCO = '<svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

  function contarMarcados() {
    const n = cl.marcados.size;
    $("clSel").textContent = n ? `${n} ${n === 1 ? "pessoa marcada" : "pessoas marcadas"}` : "Ninguém marcado. Marque as pessoas na lista de cima.";
  }

  // nome de quem não veio no READY: busca uma vez (perfil pelo ID)
  const buscando = new Set();
  let fila = Promise.resolve();
  async function buscarNome(id) {
    if (buscando.has(id) || buscando.size >= 12) return;
    buscando.add(id);
    await (fila = fila.then(() => new Promise((r) => setTimeout(r, 1200))));
    try {
      const t = await invoke("lookup_target", { token: state.token, isBot: isBot(), id });
      cl.users.set(id, { id, nome: t.name || id, avatar: t.avatar || null });
      render();
    } catch {}
  }

  $("clGuild").addEventListener("change", () => { cl.marcados.clear(); try { localStorage.setItem("clGuild", $("clGuild").value); } catch {} render(); });
  $("clReload").addEventListener("click", () => conectar(true));
  $("clLista").addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.u) { t.checked ? cl.marcados.add(t.dataset.u) : cl.marcados.delete(t.dataset.u); }
    else if (t.dataset.canal) {
      const g = cl.guilds.get($("clGuild").value);
      for (const v of g?.vs.values() || []) if (v.channel_id === t.dataset.canal) t.checked ? cl.marcados.add(v.user_id) : cl.marcados.delete(v.user_id);
    } else return;
    render();
  });

  // abre/fecha a conexão junto com a página
  new MutationObserver(() => {
    if (pg.classList.contains("active")) conectar();
  }).observe(pg, { attributes: true, attributeFilter: ["class"] });

  // ---------------------------------------------------------------- ações
  const NOME_ACAO = { elevador: "Elevador", desconectar: "Desconectar", mutar: "Mutar", desmutar: "Desmutar", ensurdecer: "Ensurdecer", desensurdecer: "Tirar ensurdecer", mover: "Mover" };
  let armado = null, armadoTimer = null;
  $("cardCallAcoes").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cl]"); if (!b || cl.ocupado) return;
    const acao = b.dataset.cl;
    const g = cl.guilds.get($("clGuild").value);
    if (!g) return msg("Escolha um servidor.", true);
    const alvos = [...cl.marcados].filter((id) => g.vs.has(id));
    if (!alvos.length) return msg("Marque pelo menos uma pessoa na lista.", true);
    const destino = $("clDestino").value;
    if (acao === "mover" && !destino) return msg("Escolha o canal de destino.", true);

    // segundo clique pra confirmar
    if (armado !== b) {
      document.querySelectorAll("#cardCallAcoes [data-cl].confirma").forEach((x) => { x.classList.remove("confirma"); x.textContent = NOME_ACAO[x.dataset.cl]; });
      armado = b; b.classList.add("confirma"); b.textContent = `Confirmar (${alvos.length})`;
      clearTimeout(armadoTimer);
      armadoTimer = setTimeout(() => { armado = null; b.classList.remove("confirma"); b.textContent = NOME_ACAO[acao]; }, 4000);
      return;
    }
    clearTimeout(armadoTimer); armado = null; b.classList.remove("confirma"); b.textContent = NOME_ACAO[acao];

    if (acao === "elevador") return elevador(g, alvos);
    cl.ocupado = true;
    let ok = 0, pulou = 0, erros = 0, ultimoErro = "";
    for (const [i, uid] of alvos.entries()) {
      const v = g.vs.get(uid);
      const nome = cl.users.get(uid)?.nome || uid;
      if (typeof protectedId === "function" && protectedId(v?.channel_id, uid)) { pulou++; continue; }
      msg(`${NOME_ACAO[acao]}: ${i + 1} de ${alvos.length} (${nome})…`);
      try {
        await invoke("call_acao", { token: state.token, guildId: g.id, userId: uid, acao, canal: acao === "mover" ? destino : null });
        ok++;
        log(`📞 ${NOME_ACAO[acao]}: ${nome}`, "ok");
      } catch (err) {
        erros++; ultimoErro = String(err);
        log(`📞 Não deu pra ${NOME_ACAO[acao].toLowerCase()} ${nome}: ${err}`, "error");
        if (/permissão/.test(ultimoErro)) break; // sem permissão: nem tenta o resto
      }
      await new Promise((r) => setTimeout(r, 450));
    }
    cl.ocupado = false;
    if (acao === "desconectar" || acao === "mover") cl.marcados.clear();
    render();
    msg(`${NOME_ACAO[acao]}: ${ok} feito${ok === 1 ? "" : "s"}${pulou ? `, ${pulou} na whitelist` : ""}${erros ? `, ${erros} com erro (${ultimoErro})` : ""}.`, erros > 0 && ok === 0);
  });

  // Elevador: brincadeira entre amigos. Uma volta por clique, no máximo 3 pessoas,
  // passa por até 5 canais e devolve cada uma pra call em que estava. Sem repetição automática.
  async function elevador(g, alvos) {
    const pessoas = alvos.filter((id) => !(typeof protectedId === "function" && protectedId(g.vs.get(id)?.channel_id, id))).slice(0, 3);
    if (!pessoas.length) return msg("Quem você marcou está na whitelist.", true);
    const canais = [...g.canais.values()].filter((c) => c.type === 2).sort((a, b) => a.pos - b.pos);
    if (canais.length < 2) return msg("Precisa ter pelo menos 2 canais de voz no servidor.", true);
    cl.ocupado = true;
    let erro = "";
    for (const uid of pessoas) {
      const origem = g.vs.get(uid)?.channel_id;
      const nome = cl.users.get(uid)?.nome || uid;
      const rota = canais.filter((c) => c.id !== origem).slice(0, 5);
      try {
        for (const [i, c] of rota.entries()) {
          msg(`Elevador: ${nome} no andar ${i + 1} de ${rota.length}…`);
          await invoke("call_acao", { token: state.token, guildId: g.id, userId: uid, acao: "mover", canal: c.id });
          await new Promise((r) => setTimeout(r, 900));
          if (!g.vs.has(uid)) throw "saiu da call";
        }
        if (origem) await invoke("call_acao", { token: state.token, guildId: g.id, userId: uid, acao: "mover", canal: origem });
        log(`📞 Elevador: ${nome} deu a volta e voltou pra call`, "ok");
      } catch (e) { erro = String(e); log(`📞 Elevador parou em ${nome}: ${e}`, "error"); if (/permissão/.test(erro)) break; }
    }
    cl.ocupado = false;
    render();
    msg(erro ? `Elevador parou: ${erro}.` : `Elevador pronto: ${pessoas.length === 1 ? "a pessoa voltou" : "todos voltaram"} pra call de onde saíram.`, !!erro);
  }

  // ---------------------------------------------------------------- seguir amigo
  // Você vai atrás do amigo: quando ele troca de call, a SUA conta entra na nova
  // (pelo Modo ausente). Não mexe em ninguém além de você.
  let ultimoPulo = 0;
  function irPara(gid, canal) {
    if (Date.now() - ultimoPulo < 1500 || $("idChannel").value === canal) return;
    ultimoPulo = Date.now();
    $("idGuild").value = gid; $("idChannel").value = canal; $("idAfk").checked = true;
    if (typeof saveIdle === "function") saveIdle();
    if (typeof idle !== "undefined" && idle.on) joinVoice(); else if (typeof idleStart === "function") idleStart();
    const nome = cl.guilds.get(gid)?.canais.get(canal)?.name || "outra call";
    $("clFarmMsg").textContent = `Seguindo ${cl.seguindo.nome}: agora em ${nome}.`;
  }
  $("clSeguir").addEventListener("click", () => {
    const g = cl.guilds.get($("clGuild").value);
    const alvos = [...cl.marcados].filter((id) => g?.vs.has(id) && id !== cl.me?.id);
    if (alvos.length !== 1) { $("clFarmMsg").textContent = "Marque só uma pessoa (que não seja você) pra seguir."; return; }
    const uid = alvos[0];
    cl.seguindo = { uid, nome: cl.users.get(uid)?.nome || uid };
    $("idMute").checked = $("clFarmMute").checked; $("idDeaf").checked = $("clFarmDeaf").checked;
    $("clSeguirParar").hidden = false;
    irPara(g.id, g.vs.get(uid).channel_id);
    toast(`Seguindo ${cl.seguindo.nome} nas calls.`);
  });
  $("clSeguirParar").addEventListener("click", () => {
    cl.seguindo = null; $("clSeguirParar").hidden = true;
    $("clFarmMsg").textContent = "Parou de seguir. Você continua na call atual (desligue o AFK em call pra sair).";
  });

  // ---------------------------------------------------------------- ficar em call (Modo ausente)
  $("clFarm").addEventListener("click", () => {
    const gid = $("clGuild").value, canal = $("clFarmCanal").value;
    if (!gid || !canal) { $("clFarmMsg").textContent = "Escolha o servidor e a call."; return; }
    $("idGuild").value = gid;
    $("idChannel").value = canal;
    $("idAfk").checked = true;
    $("idMute").checked = $("clFarmMute").checked;
    $("idDeaf").checked = $("clFarmDeaf").checked;
    if (typeof saveIdle === "function") saveIdle();
    const nomeCanal = $("clFarmCanal").selectedOptions[0]?.textContent.replace(/^\S+\s/, "") || canal;
    if (typeof idle !== "undefined" && idle.on) { joinVoice(); }
    else if (typeof idleStart === "function") { idleStart(); }
    $("clFarmMsg").textContent = `Ficando em ${nomeCanal}. Pra sair, desligue o Modo ausente ou o "AFK em call" lá.`;
    toast("Modo ausente ligado: ficando na call.");
  });
})();
