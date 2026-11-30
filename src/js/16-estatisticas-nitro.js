// ================= estatísticas (aba própria) · insígnias, Nitro e impulso =================
// Só leitura. Rust: src-tauri/src/analise.rs (analisar_conta / analisar_pacote) e extras.rs (minhas_insignias).

(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const num = (n) => Number(n || 0).toLocaleString("pt-BR");
  const dataBR = (v, longo = false) => {
    if (!v) return "";
    const d = new Date(v);
    // datas do Discord vêm em UTC: mostra o dia em UTC pra não cair um dia antes no Brasil
    return isNaN(d) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: longo ? "long" : "short", year: "numeric", ...(typeof v === "string" ? { timeZone: "UTC" } : {}) });
  };
  const quando = (page, fn) => {
    const pg = document.querySelector(`.page[data-page="${page}"]`); if (!pg) return;
    new MutationObserver(() => { if (pg.classList.contains("active")) fn(); }).observe(pg, { attributes: true, attributeFilter: ["class"] });
  };
  const msg = (id, t, ruim = false) => { const e = $(id); if (!e) return; e.textContent = t; e.classList.toggle("err", ruim); };

  // ================================================================ Nitro e insígnias
  const NITRO = [[1, "Bronze"], [3, "Prata"], [6, "Ouro"], [12, "Platina"], [24, "Diamante"], [36, "Esmeralda"], [60, "Rubi"], [72, "Opala"]];
  const IMPULSO = [1, 2, 3, 6, 9, 12, 15, 18, 24];
  const PLANO = { 1: "Nitro Classic", 2: "Nitro", 3: "Nitro Basic" };

  const mesesDesde = (ini, ate = new Date()) => {
    const a = new Date(ini);
    let m = (ate.getFullYear() - a.getFullYear()) * 12 + (ate.getMonth() - a.getMonth());
    if (ate.getDate() < a.getDate()) m--;
    return Math.max(0, m);
  };
  const somaMeses = (ini, n) => { const d = new Date(ini); const dia = d.getDate(); d.setMonth(d.getMonth() + n); if (d.getDate() < dia) d.setDate(0); return d; };
  const faltam = (d) => { const n = Math.ceil((d - Date.now()) / 86400000); return n <= 0 ? "hoje" : n === 1 ? "falta 1 dia" : `faltam ${num(n)} dias`; };
  const tempo = (m) => m >= 12 ? `${Math.floor(m / 12)} ano${m >= 24 ? "s" : ""}${m % 12 ? ` e ${m % 12} ${m % 12 === 1 ? "mês" : "meses"}` : ""}` : `${m} ${m === 1 ? "mês" : "meses"}`;

  /** Nível atual e próximo de uma escada de meses. */
  function escada(desde, degraus) {
    const m = mesesDesde(desde);
    let atual = -1;
    degraus.forEach((d, i) => { if (m >= d) atual = i; });
    const prox = atual + 1 < degraus.length ? atual + 1 : -1;
    const iniAtual = atual >= 0 ? somaMeses(desde, degraus[atual]) : new Date(desde);
    const dataProx = prox >= 0 ? somaMeses(desde, degraus[prox]) : null;
    const pct = dataProx ? Math.min(100, Math.max(0, ((Date.now() - iniAtual) / (dataProx - iniAtual)) * 100)) : 100;
    return { meses: m, atual, prox, dataProx, pct };
  }

  const barra = (pct) => `<div class="nxBar"><i style="width:${pct.toFixed(1)}%"></i></div>`;
  const COR_NITRO = ["#c7814f", "#b9c2cc", "#f2c14e", "#7fd3e8", "#9ad7ff", "#42d392", "#ff4f7b", "#c9b8ff"];
  const COR_IMPULSO = ["#ff73fa", "#ff73fa", "#ff73fa", "#d16cff", "#d16cff", "#a66bff", "#a66bff", "#7f6bff", "#5b8cff"];

  /** Trilha com todos os níveis: os já ganhos acesos, o próximo piscando. */
  const trilha = (degraus, nomes, e, cores) =>
    `<div class="nxTrilha" style="--n:${degraus.length}">${degraus.map((m, i) =>
      `<div class="nxDeg${i <= e.atual ? " feito" : ""}${i === e.prox ? " prox" : ""}" style="--c:${cores[i]}" title="${esc(nomes[i])}: ${m} ${m === 1 ? "mês" : "meses"}"><i></i><span>${esc(nomes[i])}</span><small>${m >= 12 && m % 12 === 0 ? `${m / 12}a` : `${m}m`}</small></div>`).join("")}</div>`;

  /** Linha do nível: texto + barra à esquerda, contagem grande à direita. */
  const nivel = (atualTxt, proxTxt, e, cor) => {
    const dias = e.dataProx ? Math.max(0, Math.ceil((e.dataProx - Date.now()) / 86400000)) : 0;
    return `<div class="nxNivel" style="--c:${cor}"><div class="nxNivelTxt"><span>${atualTxt}</span>${e.prox >= 0 ? `<span>${proxTxt}</span>${barra(e.pct)}` : `<span>${proxTxt}</span>`}</div>${e.prox >= 0 ? `<div class="nxConta"><b>${num(dias)}</b><small>${dias === 1 ? "dia" : "dias"}</small></div>` : `<div class="nxConta max"><b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7Z"/></svg></b><small>máximo</small></div>`}</div>`;
  };
  const icone = (b) => b?.icon_url ? `<img src="${esc(b.icon_url)}" alt="" loading="lazy">` : `<span class="nxSemIco"></span>`;

  function blocoNitro(d) {
    const nitroB = d.badges.find((b) => b.id.startsWith("premium"));
    const plano = PLANO[d.premium_type];
    const a = d.assinatura;
    let h = `<section class="nxBloco nxNitro"><div class="nxTopo">${icone(nitroB)}<div><b>${plano || "Sem Nitro"}</b><small>${d.premium_since ? `Assinante desde ${esc(dataBR(d.premium_since, true))}` : plano ? "" : "Você não tem Nitro agora."}</small></div>`;
    let pill = "", linhas = [];
    if (a) {
      const fim = a.fim_periodo ? dataBR(a.fim_periodo, true) : "";
      if (a.status === 1 && !a.cancelada_em) { pill = `<span class="nxPill ok">Ativo</span>`; if (fim) linhas.push(`Renova em <b>${esc(fim)}</b> (${faltam(new Date(a.fim_periodo))})`); }
      else if (a.status === 1 || a.status === 3) { pill = `<span class="nxPill aviso">Cancelado</span>`; if (fim) linhas.push(`Termina em <b>${esc(fim)}</b> (${faltam(new Date(a.fim_periodo))}). A renovação foi cancelada${a.cancelada_em ? ` em ${esc(dataBR(a.cancelada_em))}` : ""}.`); }
      else if (a.status === 2 || a.status === 6) { pill = `<span class="nxPill ruim">Pagamento pendente</span>`; if (fim) linhas.push(`O pagamento não passou. Vence em <b>${esc(fim)}</b>.`); }
      else { pill = `<span class="nxPill">Encerrado</span>`; }
      if (a.teste_ate && new Date(a.teste_ate) > Date.now()) linhas.push(`Teste grátis até <b>${esc(dataBR(a.teste_ate, true))}</b>.`);
    } else if (plano) {
      pill = `<span class="nxPill ok">Ativo</span>`;
      linhas.push("Não achei assinatura recorrente (deve ser Nitro de presente ou de outro jeito), então a data de fim não aparece.");
    }
    h += pill + `</div>`;
    if (d.premium_since && plano) {
      const e = escada(d.premium_since, NITRO.map((x) => x[0]));
      const atual = e.atual >= 0 ? NITRO[e.atual] : null;
      h += nivel(
        `Insígnia atual: <b>${atual ? atual[1] : "nenhuma ainda"}</b> · ${tempo(e.meses)} de Nitro`,
        e.prox >= 0 ? `Próxima: <b>${NITRO[e.prox][1]}</b> em <b>${esc(dataBR(e.dataProx, true))}</b>` : "Você já tem a última insígnia do Nitro (Opala).",
        e, COR_NITRO[Math.max(0, e.prox >= 0 ? e.prox : e.atual)]);
      h += trilha(NITRO.map((x) => x[0]), NITRO.map((x) => x[1]), e, COR_NITRO);
      linhas.push("A insígnia conta os meses com Nitro a partir de \"assinante desde\". Se a assinatura cair, a contagem para.");
    }
    if (linhas.length) h += `<ul class="nxFatos">${linhas.map((l) => `<li>${l}</li>`).join("")}</ul>`;
    return h + `</section>`;
  }

  function blocoImpulso(d) {
    const boostB = d.badges.find((b) => b.id.startsWith("guild_booster"));
    const ativos = d.impulsos.filter((x) => x.servidor);
    let h = `<section class="nxBloco nxBoost"><div class="nxTopo">${icone(boostB)}<div><b>Impulso de servidor</b><small>${d.boost_since ? `Impulsionando desde ${esc(dataBR(d.boost_since, true))}` : "Você não está impulsionando nenhum servidor."}</small></div>${d.boost_since ? `<span class="nxPill ok">${ativos.length} impulso${ativos.length === 1 ? "" : "s"}</span>` : ""}</div>`;
    if (d.boost_since) {
      const e = escada(d.boost_since, IMPULSO);
      h += nivel(
        `Insígnia atual: <b>${e.atual >= 0 ? `Nível ${e.atual + 1}` : "nenhuma ainda"}</b> · ${tempo(e.meses)} impulsionando`,
        e.prox >= 0 ? `Próxima: <b>Nível ${e.prox + 1}</b> em <b>${esc(dataBR(e.dataProx, true))}</b>` : "Você já tem a última insígnia de impulso (24 meses).",
        e, COR_IMPULSO[Math.max(0, e.prox >= 0 ? e.prox : e.atual)]);
      h += trilha(IMPULSO, IMPULSO.map((_, i) => `Nível ${i + 1}`), e, COR_IMPULSO);
    }
    if (d.impulsos.length) {
      h += `<p class="section">Seus impulsos</p><ul class="nxLista">${d.impulsos.map((x) => {
        const troca = x.troca_em && new Date(x.troca_em) > Date.now() ? `pode trocar de servidor em ${esc(dataBR(x.troca_em))}` : "pode trocar de servidor agora";
        return `<li><b>${x.servidor ? esc(x.servidor) : "Livre (sem servidor)"}</b><small>${x.cancelado ? "cancelado, some no fim do mês" : x.servidor ? troca : "use em qualquer servidor"}</small></li>`;
      }).join("")}</ul>`;
    }
    if (d.boost_since) h += `<ul class="nxFatos"><li>Se você parar de impulsionar, o nível volta pro começo.</li></ul>`;
    return h + `</section>`;
  }

  function blocoInsignias(d) {
    if (!d.badges.length) return `<section class="nxBloco"><b>Insígnias</b><p class="profNone">Nenhuma insígnia no perfil.</p></section>`;
    const extra = (b) =>
      b.id.startsWith("premium") && d.premium_since ? `desde ${dataBR(d.premium_since)}`
      : b.id.startsWith("guild_booster") && d.boost_since ? `desde ${dataBR(d.boost_since)}`
      : b.id === "legacy_username" ? "nome antigo, do tempo do #0000"
      : b.id.startsWith("quest") ? "de uma missão do Discord"
      : "";
    return `<section class="nxBloco"><b>Suas insígnias (${d.badges.length})</b><ul class="nxBadges">${d.badges.map((b) =>
      `<li>${icone(b)}<div><b>${esc(b.description)}</b>${extra(b) ? `<small>${esc(extra(b))}</small>` : ""}</div></li>`).join("")}</ul></section>`;
  }

  let nitroCarregando = false;
  window.tmNitro = async () => {
    const out = $("nitroOut"); if (!out || nitroCarregando) return;
    if (!state.token) { out.innerHTML = `<p class="profNone">Conecte a conta primeiro.</p>`; return; }
    if (isBot()) { out.innerHTML = `<p class="profNone">Bots não têm Nitro nem insígnias de perfil.</p>`; return; }
    nitroCarregando = true;
    out.innerHTML = `<p class="profNone">Carregando…</p>`;
    try {
      const d = await invoke("minhas_insignias", { token: state.token, isBot: isBot() });
      out.innerHTML = blocoInsignias(d) + blocoNitro(d) + blocoImpulso(d);
    } catch (e) {
      out.innerHTML = `<p class="profNone err">Erro: ${esc(e)}</p>`;
    } finally { nitroCarregando = false; }
  };

  // ================================================================ estatísticas
  const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const DIAS_LONGO = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  // barras: a maior ganha destaque e o número em cima
  const barras = (vals, rot) => {
    const max = Math.max(1, ...vals);
    const top = vals.indexOf(Math.max(...vals));
    return `<div class="pkBars">${vals.map((v, i) => `<div class="${i === top && v ? "top" : ""}" title="${esc(rot(i))}: ${num(v)}" style="--d:${i * 18}ms"><i style="height:${Math.max(2, Math.round((v / max) * 100))}%">${i === top && v ? `<em>${num(v)}</em>` : ""}</i><span>${esc(rot(i, true))}</span></div>`).join("")}</div>`;
  };
  // cor fixa por nome (a "bolinha" com a inicial)
  const corDe = (t) => { let h = 0; for (const c of String(t)) h = (h * 31 + c.codePointAt(0)) >>> 0; return `hsl(${h % 360} 62% 58%)`; };
  const ranking = (lista, vazio, total = 0) => {
    if (!lista?.length) return `<p class="profNone">${vazio}</p>`;
    const max = lista[0].total || 1;
    return `<ol class="pkRank">${lista.map((x, i) => `<li class="${i < 3 ? `pod p${i + 1}` : ""}" style="--d:${i * 30}ms"><span class="pos">${i + 1}</span><span class="nm" title="${esc(x.nome)}"><span class="ini" style="--c:${corDe(x.nome)}">${esc([...String(x.nome)][0] || "?")}</span><span>${esc(x.nome)}</span></span><span class="bar"><i style="width:${Math.max(3, (x.total / max) * 100)}%"></i></span><b>${num(x.total)}</b>${total ? `<small>${((x.total / total) * 100).toFixed(1).replace(".", ",")}%</small>` : ""}</li>`).join("")}</ol>`;
  };
  // Emojis normais com o mesmo desenho do Discord (Twemoji, licença CC-BY 4.0).
  // Nome do arquivo = códigos do emoji em hex separados por "-"; o FE0F sai, menos em sequências com 200D.
  const TWEMOJI = "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/";
  const twemojiUrl = (e) => {
    const s = e.includes("‍") ? e : e.replace(/️/g, "");
    return TWEMOJI + [...s].map((c) => c.codePointAt(0).toString(16)).join("-") + ".svg";
  };
  const twemoji = (e, cls = "tw") => `<img class="${cls}" src="${twemojiUrl(e)}" alt="${esc(e)}" draggable="false">`;
  const EMOJI_RE = /[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}(?:️|[\u{1F3FB}-\u{1F3FF}]|⃣)*(?:‍\p{Extended_Pictographic}(?:️|[\u{1F3FB}-\u{1F3FF}])*)*/gu;

  /** Texto de mensagem do Discord → HTML seguro: emojis viram imagem, markdown básico vira negrito/título. */
  function discordTexto(t) {
    let h = esc(t).replace(EMOJI_RE, (e) => (/^[©®™]$/.test(e) ? e : twemoji(e, "emo")));
    h = h.replace(/&lt;(a?):([A-Za-z0-9_]{1,32}):(\d{15,21})&gt;/g, (_, a, n, id) => `<img class="emo" src="https://cdn.discordapp.com/emojis/${id}.${a ? "gif" : "webp"}?size=32" alt=":${n}:" title=":${n}:">`);
    h = h.replace(/&lt;@[!&amp;]*\d{15,21}&gt;/g, `<span class="men">@alguém</span>`).replace(/&lt;#\d{15,21}&gt;/g, `<span class="men">#canal</span>`);
    h = h.replace(/^(#{1,3}) (.+)$/gm, (_, n, x) => `<span class="h${n.length}">${x}</span>`).replace(/^-# (.+)$/gm, `<small>$1</small>`);
    h = h.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/__(.+?)__/g, "<u>$1</u>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>").replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/~~(.+?)~~/g, "<s>$1</s>");
    return h;
  }
  // emoji de servidor que não carrega (apagado do servidor): mostra o nome no lugar
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.closest(".eTile, .pkMaior")) return;
    const s = document.createElement("span");
    if (img.src.startsWith(TWEMOJI)) { s.textContent = img.alt; img.replaceWith(s); return; } // sem Twemoji: emoji do Windows
    const nome = img.closest(".eTile")?.title.split(" · ")[0] || img.alt || "";
    s.className = img.classList.contains("emo") ? "emoTxt" : "eTxt";
    s.textContent = nome;
    img.replaceWith(s);
  }, true);
  document.addEventListener("click", (e) => {
    const b = e.target.closest('[data-acao="maior"]'); if (!b) return;
    const m = $("pkMaior"); if (!m) return;
    const fechada = m.classList.toggle("fechada");
    b.textContent = fechada ? "ver a mensagem inteira" : "mostrar menos";
  });
  const caixa = (titulo, corpo, cls = "", nota = "") => `<section class="pkBox ${cls}"><h4>${esc(titulo)}${nota ? `<small>${esc(nota)}</small>` : ""}</h4>${corpo}</section>`;
  const stat = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`;

  // ícones próprios das curiosidades (SVG duotone: .f = mancha de cor, traço = desenho)
  const ICO = {
    hora: '<circle class="f" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/><circle class="p" cx="12" cy="12" r="1.2"/>',
    dia: '<rect class="f" x="3.5" y="5" width="17" height="5" rx="2"/><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><rect class="p" x="13.5" y="13.5" width="3.5" height="3.5" rx="1"/>',
    lua: '<path class="f" d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10Z"/><path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10Z"/><path d="M17 3.5v3M15.5 5h3"/>',
    pv: '<path class="f" d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5Z"/><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5Z"/><circle class="p" cx="8.5" cy="10" r="1"/><circle class="p" cx="12" cy="10" r="1"/><circle class="p" cx="15.5" cy="10" r="1"/>',
    casa: '<path class="f" d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z"/><path d="M3 11.2 12 4l9 7.2"/><path d="M5 10v9a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-9"/><path d="M10 20.5v-5h4v5"/>',
    fogo: '<path class="f" d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.7 3-5.6 3.6-9.3 2.6 1.4 4 3.6 4.1 6 1-.7 1.6-1.9 1.7-3.2 2 1.6 3.6 3.9 3.6 6.5 0 3.6-2.6 6.2-6.5 6.2Z"/><path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.7 3-5.6 3.6-9.3 2.6 1.4 4 3.6 4.1 6 1-.7 1.6-1.9 1.7-3.2 2 1.6 3.6 3.9 3.6 6.5 0 3.6-2.6 6.2-6.5 6.2Z"/><path d="M12 21c-1.7 0-2.8-1.1-2.8-2.6 0-1.6 1.4-2.4 2.8-4 1.4 1.6 2.8 2.4 2.8 4 0 1.5-1.1 2.6-2.8 2.6Z"/>',
    raio: '<path class="f" d="M13.5 3 5 13.5h6L10 21l8.5-10.5h-6Z"/><path d="M13.5 3 5 13.5h6L10 21l8.5-10.5h-6Z"/>',
    livro: '<path class="f" d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5Z"/><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Zm0 0v13"/><path d="M15 9.5c1.2-.4 2.4-.5 3.5-.4M15 12.5c1.2-.4 2.4-.5 3.5-.4"/>',
  };
  const icoSvg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
  // cor de cada ícone (matiz)
  const COR_ICO = { hora: 200, dia: 265, lua: 235, pv: 320, casa: 150, fogo: 18, raio: 45, livro: 290 };
  // curiosidades viram cartõezinhos: [ícone, número grande, texto]
  function curiosidades(r) {
    const f = [];
    if (r.lidas) {
      const h = r.hora.indexOf(Math.max(...r.hora));
      const d = r.semana.indexOf(Math.max(...r.semana));
      f.push(["hora", `${h}h`, "é o seu horário favorito pra conversar"]);
      f.push(["dia", DIAS_LONGO[d][0].toUpperCase() + DIAS_LONGO[d].slice(1), "é o dia da semana que você mais fala"]);
      const madrugada = r.hora.slice(0, 6).reduce((a, b) => a + b, 0);
      f.push(["lua", `${Math.round((madrugada / r.lidas) * 100)}%`, "das suas mensagens são de madrugada"]);
    }
    if (r.top_pvs[0]) f.push(["pv", esc(r.top_pvs[0].nome), `é quem mais recebe mensagem sua no PV (${num(r.top_pvs[0].total)})`]);
    if (r.top_servidores[0]) f.push(["casa", esc(r.top_servidores[0].nome), `é o servidor onde você mais fala (${num(r.top_servidores[0].total)})`]);
    if (r.fonte === "pacote") {
      if (r.dia_top.total) f.push(["fogo", esc(r.dia_top.data), `foi seu dia mais tagarela, com ${num(r.dia_top.total)} mensagens`]);
      if (r.sequencia > 1) f.push(["raio", `${num(r.sequencia)} dias`, "seguidos mandando mensagem, seu recorde"]);
      if (r.palavras) f.push(["livro", num(Math.round(r.palavras / 250)), `páginas de livro (${num(r.palavras)} palavras)`]);
    } else if (r.total && r.media) {
      const palavras = Math.round((r.palavras / Math.max(1, r.lidas)) * r.total);
      f.push(["livro", num(Math.round(palavras / 250)), `páginas de livro, uns ${num(palavras)} palavras (estimativa)`]);
    }
    return f;
  }
  const fatos = (r) => `<div class="stFatos">${curiosidades(r).map(([ico, big, txt], i) => `<div style="--d:${i * 40}ms"><span class="ico" style="--h:${COR_ICO[ico]}">${icoSvg(ico)}</span><b>${big}</b><small>${txt}</small></div>`).join("")}</div>`;

  const painel = {
    resumo(r) {
      const c = r.conversas;
      const sub = r.fonte === "pacote"
        ? `de ${esc(dataBR(r.primeira_ms))} até ${esc(dataBR(r.ultima_ms))} · ${num(r.dias_ativos)} dias com mensagem`
        : "contadas pela busca do Discord, em tudo que está aberto na sua conta";
      let h = `<div class="stHero"><div class="stHeroNum"><small>${r.fonte === "conta" ? "mensagens suas" : "mensagens no pacote"}</small><b>${num(r.total)}</b><span>${sub}</span></div>
        <div class="stHeroMini"><div><b>${num(c.pvs)}</b><span>PVs</span></div><div><b>${num(c.grupos)}</b><span>grupos</span></div><div><b>${num(c.servidores)}</b><span>servidores</span></div></div></div>`;
      if (r.fonte === "pacote") {
        h += `<div class="miniStats pkStats">${stat(num(r.palavras), "palavras")}${stat(num(r.anexos), "com anexo")}${stat(num(r.links), "links")}${stat(num(r.mencoes), "menções")}</div>`;
      }
      h += caixa("Curiosidades", fatos(r));
      h += `<div class="pkGrid">${caixa("Top PVs", ranking(r.top_pvs.slice(0, 5), "Nenhum PV."))}${caixa("Top servidores", ranking(r.top_servidores.slice(0, 5), "Nenhum servidor."))}</div>`;
      return h;
    },
    conversas(r) {
      let h = `<div class="pkGrid">`;
      h += caixa("Quem você mais manda mensagem (PV)", ranking(r.top_pvs, "Nenhum PV.", r.total));
      h += caixa("Servidores onde você mais fala", ranking(r.top_servidores, "Nenhum servidor.", r.total));
      h += caixa("Grupos", ranking(r.top_grupos, "Nenhum grupo.", r.total));
      if (r.fonte === "pacote") h += caixa("Canais", ranking(r.top_canais, "Nenhum canal.", r.total));
      h += `</div>`;
      if (r.fonte === "conta") h += `<p class="hint">Só aparecem PVs que estão abertos na sua lista e servidores em que você ainda está.${r.puladas ? ` ${num(r.puladas)} conversa(s) não deixaram buscar e foram puladas.` : ""}</p>`;
      return h;
    },
    horarios(r) {
      const nota = r.fonte === "conta" ? `${num(r.lidas)} mensagens recentes` : "";
      let h = `<div class="pkGrid">`;
      h += caixa("Por hora do dia", barras(r.hora, (i, curto) => (curto ? (i % 3 === 0 ? `${i}h` : "") : `${i}h`)), "", nota);
      h += caixa("Por dia da semana", barras(r.semana, (i, curto) => (curto ? DIAS[i] : DIAS_LONGO[i])), "", nota);
      h += `</div>`;
      const meses = Object.entries(r.meses).slice(-24);
      if (r.fonte === "pacote" && meses.length) {
        h += caixa("Por mês (últimos 24)", barras(meses.map((m) => m[1]), (i, curto) => {
          const [y, mo] = meses[i][0].split("-");
          return curto ? (mo === "01" ? `'${y.slice(2)}` : MESES[+mo - 1][0]) : `${MESES[+mo - 1]} de ${y}`;
        }), "largo");
      }
      return h;
    },
    palavras(r) {
      const nota = r.fonte === "conta" ? `${num(r.lidas)} mensagens recentes` : "";
      const ws = r.top_palavras || [];
      let h = "";

      // top 20 em lista (duas colunas), o resto em etiquetas pequenas
      if (ws.length) {
        const top = ws.slice(0, 20), max = top[0].total || 1;
        const soma = top.reduce((a, w) => a + w.total, 0) || 1;
        h += caixa("Top 20 palavras que você mais fala", `<ol class="wTop">${top.map((w, i) =>
          `<li class="${i < 3 ? `pod p${i + 1}` : ""}" style="--d:${i * 25}ms"><span class="pos">${i + 1}</span><span class="w" title="${esc(w.nome)}">${esc(w.nome)}</span><span class="bar"><i style="width:${Math.max(4, (w.total / max) * 100)}%"></i></span><b>${num(w.total)}</b><small>${((w.total / soma) * 100).toFixed(1).replace(".", ",")}%</small></li>`).join("")}</ol>`, "", nota);
        const resto = ws.slice(20);
        if (resto.length) h += caixa("Outras que aparecem bastante", `<div class="wMais">${resto.map((w) => `<span title="${num(w.total)} vezes">${esc(w.nome)}<small>${num(w.total)}</small></span>`).join("")}</div>`);
      } else h += caixa("Palavras", `<p class="profNone">Nada.</p>`);

      // emojis em quadradinhos: os normais e os de servidor (com a imagem)
      const tile = (ico, total, nome, i) => `<div class="eTile" title="${esc(nome)} · ${num(total)} vezes" style="--d:${i * 20}ms"><span class="e">${ico}</span><b>${num(total)}</b></div>`;
      const normais = (r.top_emojis || []).map((e, i) => tile(twemoji(e.nome), e.total, e.nome, i));
      const servidor = (r.top_custom || []).map((e, i) => {
        const [nome, id, a] = String(e.nome).split(":");
        const ico = /^\d{15,21}$/.test(id || "") ? `<img src="https://cdn.discordapp.com/emojis/${id}.${a ? "gif" : "webp"}?size=48" alt="" loading="lazy">` : `<span class="eTxt">:${esc(nome)}:</span>`;
        return tile(ico, e.total, `:${nome}:`, i);
      });
      h += `<div class="pkGrid">`;
      h += caixa("Emojis", normais.length ? `<div class="eGrid">${normais.join("")}</div><p class="eCredito">desenhos do Twemoji, os mesmos do Discord (CC-BY 4.0)</p>` : `<p class="profNone">Nenhum emoji.</p>`, "", nota);
      h += caixa("Emojis de servidor", servidor.length ? `<div class="eGrid">${servidor.join("")}</div>` : `<p class="profNone">Nenhum emoji de servidor.</p>`, "", nota);
      h += `</div>`;

      if (r.fonte === "conta") h += `<div class="miniStats pkStats">${stat(num(r.anexos), "com anexo")}${stat(num(r.links), "links")}${stat(num(r.mencoes), "menções")}${stat(Math.round(r.media), "letras por mensagem")}</div>`;
      if (r.maior.tamanho) {
        const cortada = r.maior.tamanho > [...r.maior.texto].length;
        h += caixa(`Sua maior mensagem (${num(r.maior.tamanho)} letras)`,
          `<div class="pkMaior fechada" id="pkMaior">${discordTexto(r.maior.texto)}${cortada ? "…" : ""}</div>${[...r.maior.texto].length > 260 ? `<button class="link pkMaiorBtn" data-acao="maior">ver a mensagem inteira</button>` : ""}`, "", nota);
      }
      return h;
    },
    conta(r) {
      const c = r.conta;
      if (!c?.id) return `<p class="profNone">O pacote não tinha os dados da conta.</p>`;
      const gasto = c.gasto && Object.keys(c.gasto).length
        ? Object.entries(c.gasto).map(([m, v]) => { try { return (v / 100).toLocaleString("pt-BR", { style: "currency", currency: m }); } catch { return `${(v / 100).toFixed(2)} ${m}`; } }).join(" + ")
        : "R$ 0";
      let h = `<div class="miniStats pkStats">${stat(esc(dataBR(c.criada_ms)), "conta criada")}${stat(num(c.amigos), "amigos")}${stat(num(c.bloqueados), "bloqueados")}${stat(num(c.pedidos), "pedidos pendentes")}</div>`;
      h += `<div class="miniStats pkStats">${stat(esc(gasto), `gasto no Discord${c.compras ? ` (${c.compras} compra${c.compras === 1 ? "" : "s"})` : ""}`)}${stat(num((c.conexoes || []).length), "contas conectadas")}</div>`;
      if (c.conexoes?.length) h += caixa("Contas conectadas", `<div class="profConns">${c.conexoes.map((x) => `<span class="profChip">${esc(x.tipo)} · ${esc(x.nome)}</span>`).join("")}</div>`);
      return h;
    },
  };

  let ultimo = null;
  let aba = "resumo";
  function mostrar(r) {
    ultimo = r;
    $("stOut").hidden = false;
    $("stTabs").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === aba));
    $("stPanel").innerHTML = painel[aba](r);
    $("stQuando").textContent = `${r.fonte === "conta" ? "Da conta" : "Do pacote"} · feita em ${dataBR(r.feito_ms)}`;
  }
  $("stTabs").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || !ultimo) return;
    aba = b.dataset.v;
    mostrar(ultimo);
  });
  try { const s = JSON.parse(localStorage.getItem("tmStats") || "null"); if (s?.total != null) mostrar(s); } catch {}
  const guardar = (r) => { try { localStorage.setItem("tmStats", JSON.stringify(r)); } catch {} };

  // fonte: conta ou pacote
  $("stFonte").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $("stFonte").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    $("stConta").hidden = b.dataset.v !== "conta";
    $("stPacote").hidden = b.dataset.v !== "pacote";
    msg("stMsg", "");
  });
  quando("stats", () => { if (!$("stPkgPath").value && $("pkgPath").value) $("stPkgPath").value = $("pkgPath").value; });
  const escolher = async (directory) => {
    if (!dialog) return msg("stMsg", "Seletor indisponível. Cole o caminho.", true);
    const p = await dialog.open({ multiple: false, directory, filters: directory ? undefined : [{ name: "Pacote do Discord", extensions: ["zip"] }] });
    if (p) $("stPkgPath").value = p;
  };
  $("stPkgZip").addEventListener("click", () => escolher(false));
  $("stPkgDir").addEventListener("click", () => escolher(true));

  // pela conta (em segundo plano, com progresso)
  let rodando = false;
  const ocupado = (on) => {
    rodando = on;
    $("stGo").textContent = on ? "Parar" : "Analisar minha conta";
    $("stGo").classList.toggle("off", on);
    $("stProg").hidden = !on;
  };
  $("stGo").addEventListener("click", async () => {
    if (rodando) { invoke("stop_deletion"); return msg("stMsg", "Parando…"); }
    if (!hasToken()) return;
    if (isBot()) return msg("stMsg", "A análise automática precisa da sua conta (não funciona com bot).", true);
    ocupado(true);
    $("stBarFill").style.width = "0%";
    msg("stMsg", "");
    try {
      await invoke("analisar_conta", { config: { token: state.token, isBot: false, tzMin: -new Date().getTimezoneOffset() } });
    } catch (e) { ocupado(false); msg("stMsg", String(e), true); }
  });
  listen("stats-progress", (e) => {
    const p = e.payload;
    $("stBarFill").style.width = `${p.total ? Math.min(100, (p.feito / p.total) * 100) : 0}%`;
    $("stProgTxt").textContent = `${p.texto} (${num(p.feito)} de ~${num(p.total)})`;
  });
  listen("stats-finished", (e) => {
    ocupado(false);
    aba = "resumo";
    guardar(e.payload);
    mostrar(e.payload);
    msg("stMsg", `Pronto: ${num(e.payload.total)} mensagens suas contadas.`);
    toast("Análise da conta pronta.");
  });
  listen("stats-error", (e) => { ocupado(false); msg("stMsg", String(e.payload), true); });

  // pelo pacote
  let lendo = false;
  $("stPkgGo").addEventListener("click", async () => {
    if (lendo) return;
    const path = $("stPkgPath").value.trim();
    if (!path) return msg("stMsg", "Escolha o package.zip ou a pasta.", true);
    lendo = true;
    $("stPkgGo").disabled = true;
    msg("stMsg", "Lendo o pacote… (pacotes grandes levam um tempinho)");
    try {
      const r = await invoke("analisar_pacote", { path, tzMin: -new Date().getTimezoneOffset() });
      aba = "resumo";
      guardar(r);
      mostrar(r);
      msg("stMsg", `Pronto: ${num(r.total)} mensagens analisadas.`);
    } catch (e) {
      msg("stMsg", String(e), true);
    } finally { lendo = false; $("stPkgGo").disabled = false; }
  });
})();
