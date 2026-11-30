// ================= modo ausente (gateway) =================
const IDLE_CHECKS = ["idLeaveGroups", "idClose", "idAfk", "idReply", "idMute", "idDeaf"];
const IDLE_TEXTS = ["idGuild", "idChannel", "idMsg"];
const idle = {
  on: false, ws: null, hb: null, seq: null, ackd: true,
  sessionId: null, resumeUrl: null, token: null, me: null,
  groups: new Set(), lastReply: {}, voiceTimer: null, lastVoice: 0,
  stats: { groups: 0, closed: 0, replies: 0 },
};
const opt = (id) => $(id).checked;

function saveIdle() {
  const o = {};
  IDLE_CHECKS.forEach((id) => (o[id] = $(id).checked));
  IDLE_TEXTS.forEach((id) => (o[id] = $(id).value));
  try { localStorage.setItem("idle", JSON.stringify(o)); } catch {}
}
try {
  const o = JSON.parse(localStorage.getItem("idle") || "{}");
  IDLE_CHECKS.forEach((id) => id in o && ($(id).checked = o[id]));
  IDLE_TEXTS.forEach((id) => id in o && ($(id).value = o[id]));
} catch {}
[...IDLE_CHECKS, ...IDLE_TEXTS].forEach((id) => $(id).addEventListener("change", saveIdle));
["idAfk", "idGuild", "idChannel", "idMute", "idDeaf"].forEach((id) =>
  $(id).addEventListener("change", () => idle.me && (opt("idAfk") ? joinVoice() : leaveVoice()))
);

function idleUi(kind, title, sub) {
  $("idleBig").className = "bigDot " + kind;
  $("idleTitle").textContent = title;
  if (sub) $("idleSub").textContent = sub;
  $("idleDot").classList.toggle("on", kind === "on");
  $("idleDot").classList.toggle("wait", kind === "wait");
  const btn = $("idleBtn");
  btn.textContent = idle.on ? "Desligar" : "Ligar";
  btn.classList.toggle("off", idle.on);
}
function idleStats() {
  $("iGroups").textContent = idle.stats.groups;
  $("iClosed").textContent = idle.stats.closed;
  $("iReplies").textContent = idle.stats.replies;
}
const ilog = (m, l = "info") => log(`💤 ${m}`, l);

$("idleBtn").addEventListener("click", () => (idle.on ? idleStop() : idleStart()));

// logins no gateway hoje (somados com a aba Calls): o Discord desloga a conta se passar do limite
const GW_TETO = 25;
function gwLogins(somar) {
  let r = {};
  try { r = JSON.parse(localStorage.getItem("gwLogins") || "{}"); } catch {}
  const hoje = new Date().toDateString();
  if (r.dia !== hoje) r = { dia: hoje, n: 0 };
  if (somar) { r.n++; try { localStorage.setItem("gwLogins", JSON.stringify(r)); } catch {} }
  return r.n;
}

function idleStart() {
  if (!hasToken() || needUser()) return;
  if (gwLogins() >= GW_TETO) { ilog("Muitas conexões hoje: pra proteger sua conta, o Modo ausente volta amanhã.", "error"); return; }
  idle.tries = 0; idle.rejoins = [];
  idle.on = true;
  idle.token = state.token.trim().replace(/^"|"$/g, "");
  idle.sessionId = null;
  idle.seq = null;
  idleUi("wait", "Conectando…");
  gwConnect(false);
}

function idleStop() {
  idle.on = false;
  leaveVoice();
  clearInterval(idle.hb);
  clearTimeout(idle.voiceTimer);
  try { idle.ws?.close(1000); } catch {}
  idle.ws = null;
  idle.me = null;
  idle.ready = null;
  idleUi("off", "Desligado", "Liga e o tomalerda fica cuidando da sua conta enquanto o app estiver aberto.");
  ilog("Modo ausente desligado.", "warn");
}

function send(op, d) {
  if (idle.ws?.readyState === 1) idle.ws.send(JSON.stringify({ op, d }));
}

function gwConnect(resume) {
  const base = resume && idle.resumeUrl ? idle.resumeUrl : "wss://gateway.discord.gg";
  const ws = new WebSocket(`${base}/?v=10&encoding=json`);
  idle.ws = ws;
  ws.onmessage = (e) => {
    if (ws !== idle.ws) return;
    let p;
    try { p = JSON.parse(e.data); } catch { return; }
    onPacket(p, resume);
  };
  ws.onclose = (e) => {
    if (ws !== idle.ws) return;
    clearInterval(idle.hb);
    if (!idle.on) return;
    if ([4004, 4010, 4011, 4012, 4013, 4014].includes(e.code)) {
      ilog(e.code === 4004 ? "Token inválido." : `Discord recusou a conexão (${e.code}).`, "error");
      idleStop();
      return;
    }
    // limite: o Discord troca o token (desloga a conta) se ela fizer login demais
    idle.tries = (idle.tries || 0) + 1;
    if (idle.tries > 6) { ilog("A conexão caiu muitas vezes seguidas. Desliguei o Modo ausente pra proteger sua conta; ligue de novo daqui a pouco.", "error"); idleStop(); return; }
    if (!idle.sessionId && gwLogins() >= GW_TETO) { ilog("Muitas conexões hoje. Desliguei o Modo ausente pra proteger sua conta.", "error"); idleStop(); return; }
    idleUi("wait", "Reconectando…");
    const wait = Math.min(120000, 5000 * 2 ** (idle.tries - 1)); setTimeout(() => idle.on && gwConnect(!!idle.sessionId), wait);
  };
}

function onPacket(p, resume) {
  if (p.s != null) idle.seq = p.s;
  switch (p.op) {
    case 10: {
      const every = p.d.heartbeat_interval;
      idle.ackd = true;
      clearInterval(idle.hb);
      setTimeout(() => send(1, idle.seq), Math.random() * every);
      idle.hb = setInterval(() => {
        if (!idle.ackd) { idle.ws?.close(4000); return; }
        idle.ackd = false;
        send(1, idle.seq);
      }, every);
      if (resume && idle.sessionId) {
        send(6, { token: idle.token, session_id: idle.sessionId, seq: idle.seq });
      } else {
        gwLogins(true);
        send(2, { token: idle.token, properties: { os: "Windows", browser: "Chrome", device: "" }, compress: false });
      }
      break;
    }
    case 11: idle.ackd = true; break;
    case 1: send(1, idle.seq); break;
    case 7: idle.ws?.close(4000); break;
    case 9:
      if (!p.d) { idle.sessionId = null; idle.seq = null; }
      setTimeout(() => idle.ws?.close(4000), 2000 + Math.random() * 3000);
      break;
    case 0: dispatch(p.t, p.d); break;
  }
}

function dispatch(t, d) {
  // a aba Calls usa esta mesma conexão (não abre outra): guarda o READY e repassa o que interessa
  if (t === "READY") idle.ready = d;
  if (["READY", "GUILD_CREATE", "VOICE_STATE_UPDATE", "CHANNEL_CREATE", "CHANNEL_UPDATE"].includes(t)) {
    try { window.dispatchEvent(new CustomEvent("tm-gw", { detail: { t, d } })); } catch {}
  }
  switch (t) {
    case "READY":
      idle.me = d.user;
      idle.sessionId = d.session_id;
      idle.tries = 0;
      idle.resumeUrl = d.resume_gateway_url;
      idle.groups = new Set((d.private_channels || []).filter((c) => c.type === 3).map((c) => c.id));
      idleUi("on", "Ligado", `Cuidando da conta ${d.user.global_name || d.user.username}.`);
      ilog("Modo ausente ligado.", "ok");
      if (opt("idAfk")) joinVoice();
      break;
    case "RESUMED":
      idleUi("on", "Ligado");
      if (opt("idAfk")) joinVoice();
      break;
    case "CHANNEL_CREATE":
      if (d.type === 3) {
        idle.groups.add(d.id);
        if (opt("idLeaveGroups") && d.owner_id !== idle.me?.id && !protectedId(d.id, d.owner_id)) leaveGroup(d);
      }
      break;
    case "MESSAGE_CREATE":
      onDm(d);
      break;
    case "VOICE_STATE_UPDATE":
      if (d.user_id === idle.me?.id && opt("idAfk") && d.channel_id !== val("idChannel")) {
        clearTimeout(idle.voiceTimer);
        // você mesmo entrou em outra call (pelo Discord): não briga, só pausa o AFK
        if (d.channel_id) { ilog("Você foi pra outra call: AFK em call pausado até você escolher de novo.", "warn"); $("idAfk").checked = false; saveIdle(); break; }
        // caiu: volta, mas no máximo 4 vezes a cada 10 minutos
        idle.rejoins = (idle.rejoins || []).filter((x) => Date.now() - x < 600000);
        if (idle.rejoins.length >= 4) { ilog("Caiu da call muitas vezes. AFK em call pausado pra proteger sua conta.", "error"); $("idAfk").checked = false; saveIdle(); break; }
        idle.voiceTimer = setTimeout(() => {
          if (!idle.on || !opt("idAfk")) return;
          idle.rejoins.push(Date.now());
          ilog("Saiu da call — voltando.", "warn");
          joinVoice();
        }, 8000);
      }
      break;
  }
}

async function leaveGroup(d) {
  await new Promise((r) => setTimeout(r, 1200));
  const name = d.name || (d.recipients || []).map((u) => u.username).join(", ") || d.id;
  try {
    const r = await api("DELETE", `/channels/${d.id}?silent=true`, null, idle.token, false);
    if (!r.ok) throw r.data?.message || `HTTP ${r.status}`;
    idle.groups.delete(d.id);
    idle.stats.groups++;
    idleStats();
    ilog(`Saiu do grupo: ${name}`, "ok");
  } catch (e) {
    ilog(`Não saiu do grupo ${name}: ${e}`, "error");
  }
}

async function onDm(m) {
  if (!idle.me || m.guild_id || m.author?.id === idle.me.id || m.author?.bot) return;
  if (idle.groups.has(m.channel_id)) return; // só PV, não grupo
  if (protectedId(m.channel_id, m.author?.id)) return;
  const who = m.author?.global_name || m.author?.username || "alguém";

  if (opt("idReply") && val("idMsg")) {
    const last = idle.lastReply[m.channel_id] || 0;
    if (Date.now() - last > 10 * 60 * 1000) {
      idle.lastReply[m.channel_id] = Date.now();
      await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1500));
      try {
        const r = await api("POST", `/channels/${m.channel_id}/messages`, { content: $("idMsg").value }, idle.token, false);
        if (!r.ok) throw r.data?.message || `HTTP ${r.status}`;
        idle.stats.replies++;
        idleStats();
        ilog(`Respondeu ${who}`, "ok");
      } catch (e) {
        ilog(`Não respondeu ${who}: ${e}`, "error");
      }
    }
  }

  if (opt("idClose")) {
    await new Promise((r) => setTimeout(r, 1500));
    try {
      const r = await api("DELETE", `/channels/${m.channel_id}`, null, idle.token, false);
      if (!r.ok) throw r.data?.message || `HTTP ${r.status}`;
      idle.stats.closed++;
      idleStats();
      ilog(`Fechou o PV com ${who}`, "ok");
    } catch (e) {
      ilog(`Não fechou o PV com ${who}: ${e}`, "error");
    }
  }
}

function joinVoice() {
  const ch = val("idChannel");
  if (!idle.me || !ch) {
    if (opt("idAfk") && !ch) ilog("Informe o ID do canal de voz para ficar AFK.", "warn");
    return;
  }
  if (Date.now() - idle.lastVoice < 4000) return;
  idle.lastVoice = Date.now();
  send(4, { guild_id: val("idGuild") || null, channel_id: ch, self_mute: opt("idMute"), self_deaf: opt("idDeaf") });
  ilog(`Entrando na call ${ch}…`);
}
function leaveVoice() {
  if (!idle.me) return;
  send(4, { guild_id: val("idGuild") || null, channel_id: null, self_mute: false, self_deaf: false });
}

