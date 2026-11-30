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

  const COR_NITRO = ["#c7814f", "#b9c2cc", "#f2c14e", "#3aa0ff", "#8a63ff", "#42d392", "#ff4f7b", "#c9b8ff"];
  const COR_IMPULSO = ["#ff73fa", "#ff73fa", "#ff73fa", "#d16cff", "#d16cff", "#a66bff", "#a66bff", "#7f6bff", "#5b8cff"];
  // ícones oficiais das insígnias (CDN do Discord), um por nível
  const ICO_URL = (h) => `https://cdn.discordapp.com/badge-icons/${h}.png`;
  const ICO_NITRO = ["4f33c4a9c64ce221936bd256c356f91f", "4514fab914bdbfb4ad2fa23df76121a6", "2895086c18d5531d499862e41d1155a6", "0334688279c8359120922938dcb1d6f8", "0d61871f72bb9a33a7ae568c1fb4f20a", "11e2d339068b55d3a506cff34d3780f3", "cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4", "5b154df19c53dce2af92c9b61e6be5e2"].map(ICO_URL);
  const ICO_IMPULSO = ["51040c70d4f20a921ad6674ff86fc95c", "0e4080d1d333bc7ad29ef6528b6f2fb7", "72bed924410c304dbe3d00a6e593ff59", "df199d2050d3ed4ebf84d64ae83989f8", "996b3e870e8a22ce519b3a50e6bdd52f", "991c9f39ee33d7537d9f408c3e53141e", "cb3ae83c15e970e8f3d410bc62cb8b99", "7142225d31238f6387d9f09efaa02759", "ec92202290b48d0879b7413d2dde3bab"].map(ICO_URL);
  const ICO_NITRO_BASE = ICO_URL("2ba85e8026a8614b640c2837bcdfe21b");
  const NOME_IMPULSO = IMPULSO.map((m) => m >= 12 && m % 12 === 0 ? `${m / 12} ano${m > 12 ? "s" : ""}` : `${m} ${m === 1 ? "mês" : "meses"}`);
  const insig = (src, cls = "") => `<img class="bdg ${cls}" src="${esc(src)}" alt="" draggable="false" loading="lazy">`;
  const icone = (b) => b?.icon_url ? `<img src="${esc(b.icon_url)}" alt="" loading="lazy">` : `<span class="nxSemIco"></span>`;
  const hora = (v) => new Date(v).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  /** Cartão de progresso: insígnia atual → barra → próxima, e a fileira com todos os níveis. */
  function progresso({ tipo, titulo, ico, desde, degraus, nomes, icones, cores, verbo, pill, fatos }) {
    const e = escada(desde, degraus);
    const dias = e.dataProx ? Math.max(0, Math.ceil((e.dataProx - Date.now()) / 86400000)) : 0;
    const cor = cores[Math.max(0, e.prox >= 0 ? e.prox : e.atual)];
    const atual = e.atual >= 0
      ? `<div class="pgLado">${insig(icones[e.atual], "g")}<b>${esc(nomes[e.atual])}</b><small>Atual</small></div>`
      : `<div class="pgLado">${insig(icones[0], "g apagada")}<b>Começando</b><small>Atual</small></div>`;
    const prox = e.prox >= 0 ? `<div class="pgLado">${insig(icones[e.prox], "g futura")}<b>${esc(nomes[e.prox])}</b><small>Próximo</small></div>` : "";
    const meio = e.prox >= 0
      ? `<div class="pgMeio"><div class="pgBar"><i style="width:${e.pct.toFixed(1)}%"></i></div><b>${num(dias)} ${dias === 1 ? "dia restante" : "dias restantes"}</b><small>${esc(hora(e.dataProx))}</small></div>`
      : `<div class="pgMeio"><b class="pgMax">Você chegou no último nível</b></div>`;
    return `<section class="pgCard pg-${tipo}" style="--c:${cor}">
      <header><span class="pgIco">${ico}</span><div><b>${titulo}</b><small>${tempo(e.meses)} ${verbo} · nível ${e.atual + 1} de ${degraus.length}</small></div>${pill || ""}</header>
      <div class="pgLinha">${atual}${meio}${prox}</div>
      ${fatos?.length ? `<ul class="pgFatos">${fatos.map((l) => `<li>${l}</li>`).join("")}</ul>` : ""}
      <div class="pgTodos"><small>Todos os níveis</small><div class="pgFila">${degraus.map((m, i) =>
        `<div class="pgNiv${i <= e.atual ? " feito" : ""}${i === e.prox ? " prox" : ""}" title="${esc(nomes[i])}: ${m} ${m === 1 ? "mês" : "meses"}">${insig(icones[i])}<span>${m >= 12 && m % 12 === 0 ? `${m / 12}a` : `${m}m`}</span></div>`).join("")}</div></div>
    </section>`;
  }
  const SVG_NITRO = '<svg viewBox="0 0 24 24"><path d="M12 3c.4 3.6 1.9 5.1 5.5 5.5-3.6.4-5.1 1.9-5.5 5.5-.4-3.6-1.9-5.1-5.5-5.5C10.1 8.1 11.6 6.6 12 3Z"/><path d="M18.5 14c.2 1.7.9 2.4 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.1 2.3-.8 2.5-2.5Z"/></svg>';
  const SVG_BOOST = '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';

  function blocoNitro(d) {
    const plano = PLANO[d.premium_type];
    const a = d.assinatura;
    let pill = "", fatos = [];
    if (a) {
      const fim = a.fim_periodo ? dataBR(a.fim_periodo, true) : "";
      if (a.status === 1 && !a.cancelada_em) { pill = `<span class="nxPill ok">Ativo</span>`; if (fim) fatos.push(`Renova em <b>${esc(fim)}</b> (${faltam(new Date(a.fim_periodo))})`); }
      else if (a.status === 1 || a.status === 3) { pill = `<span class="nxPill aviso">Cancelado</span>`; if (fim) fatos.push(`Termina em <b>${esc(fim)}</b> (${faltam(new Date(a.fim_periodo))}). A renovação foi cancelada${a.cancelada_em ? ` em ${esc(dataBR(a.cancelada_em))}` : ""}.`); }
      else if (a.status === 2 || a.status === 6) { pill = `<span class="nxPill ruim">Pagamento pendente</span>`; if (fim) fatos.push(`O pagamento não passou. Vence em <b>${esc(fim)}</b>.`); }
      else pill = `<span class="nxPill">Encerrado</span>`;
      if (a.teste_ate && new Date(a.teste_ate) > Date.now()) fatos.push(`Teste grátis até <b>${esc(dataBR(a.teste_ate, true))}</b>.`);
    } else if (plano) {
      pill = `<span class="nxPill ok">Ativo</span>`;
      fatos.push("Sem assinatura recorrente (Nitro de presente ou de outro jeito), então a data de fim não aparece.");
    }
    if (!plano || !d.premium_since)
      return `<section class="pgCard pg-nitro vazio" style="--c:#8a63ff"><header><span class="pgIco">${SVG_NITRO}</span><div><b>Progresso Nitro</b><small>Você não tem Nitro agora</small></div>${pill}</header>
        <div class="pgVazio">${insig(ICO_NITRO_BASE, "g apagada")}<p>Com Nitro, a insígnia sobe sozinha: Bronze no 1º mês, depois Prata, Ouro, Platina, Diamante, Esmeralda, Rubi e Opala.</p></div>
        <div class="pgTodos"><small>Todos os níveis</small><div class="pgFila">${NITRO.map(([m, n], i) => `<div class="pgNiv" title="${n}: ${m} meses">${insig(ICO_NITRO[i])}<span>${m >= 12 && m % 12 === 0 ? `${m / 12}a` : `${m}m`}</span></div>`).join("")}</div></div></section>`;
    fatos.push(`${esc(plano)} desde ${esc(dataBR(d.premium_since, true))}. Se a assinatura cair, a contagem recomeça.`);
    return progresso({ tipo: "nitro", titulo: "Progresso Nitro", ico: SVG_NITRO, desde: d.premium_since, degraus: NITRO.map((x) => x[0]), nomes: NITRO.map((x) => x[1]), icones: ICO_NITRO, cores: COR_NITRO, verbo: "de Nitro", pill, fatos });
  }

  function blocoImpulso(d) {
    const ativos = d.impulsos.filter((x) => x.servidor);
    let h;
    if (!d.boost_since)
      h = `<section class="pgCard pg-boost vazio" style="--c:#ff73fa"><header><span class="pgIco">${SVG_BOOST}</span><div><b>Progresso Impulso</b><small>Você não está impulsionando nenhum servidor</small></div></header>
        <div class="pgVazio">${insig(ICO_IMPULSO[0], "g apagada")}<p>Impulsionando um servidor, a insígnia muda com 1, 2, 3, 6, 9, 12, 15, 18 e 24 meses.</p></div></section>`;
    else
      h = progresso({ tipo: "boost", titulo: "Progresso Impulso", ico: SVG_BOOST, desde: d.boost_since, degraus: IMPULSO, nomes: NOME_IMPULSO, icones: ICO_IMPULSO, cores: COR_IMPULSO, verbo: "impulsionando",
        pill: `<span class="nxPill ok">${ativos.length} impulso${ativos.length === 1 ? "" : "s"}</span>`,
        fatos: [`Impulsionando desde ${esc(dataBR(d.boost_since, true))}. Se parar de impulsionar, o nível volta pro começo.`] });
    if (d.impulsos.length)
      h += `<section class="pgCard pgImpulsos"><header><span class="pgIco">${SVG_BOOST}</span><div><b>Seus impulsos</b><small>Onde cada um está e quando dá pra trocar</small></div></header><ul class="nxLista">${d.impulsos.map((x) => {
        const troca = x.troca_em && new Date(x.troca_em) > Date.now() ? `pode trocar de servidor em ${esc(dataBR(x.troca_em))}` : "pode trocar de servidor agora";
        return `<li><b>${x.servidor ? esc(x.servidor) : "Livre (sem servidor)"}</b><small>${x.cancelado ? "cancelado, some no fim do mês" : x.servidor ? troca : "use em qualquer servidor"}</small></li>`;
      }).join("")}</ul></section>`;
    return h;
  }

  function blocoInsignias(d) {
    if (!d.badges.length) return `<section class="pgCard"><header><div><b>Suas insígnias</b><small>Nenhuma insígnia no perfil</small></div></header></section>`;
    const extra = (b) =>
      b.id.startsWith("premium") && d.premium_since ? `desde ${dataBR(d.premium_since)}`
      : b.id.startsWith("guild_booster") && d.boost_since ? `desde ${dataBR(d.boost_since)}`
      : b.id === "legacy_username" ? "nome antigo, do tempo do #0000"
      : b.id.startsWith("quest") ? "de uma missão do Discord"
      : "";
    return `<section class="pgCard pgInsignias"><header><div><b>Suas insígnias</b><small>${d.badges.length} no perfil</small></div></header><ul class="nxBadges">${d.badges.map((b) =>
      `<li>${icone(b)}<div><b>${esc(b.description)}</b>${extra(b) ? `<small>${esc(extra(b))}</small>` : ""}</div></li>`).join("")}</ul></section>`;
  }

  // completa o topo do perfil (insígnias ao lado do nome) e os cartões Nitro / Impulso
  function completarPerfil(d) {
    const fila = $("pfBadges");
    if (fila) fila.innerHTML = d.badges.map((b) => b.icon_url ? `<img src="${esc(b.icon_url)}" alt="" title="${esc(b.description)}" draggable="false">` : "").join("");
    const p = (id, valor, sub) => { const el = $(id); if (!el) return; el.querySelector("b").innerHTML = valor; el.querySelector("small").textContent = sub; };
    const desde = (v) => `desde ${dataBR(v, true)} · há ${tempo(mesesDesde(v))}`;
    const nitroB = d.badges.find((b) => b.id.startsWith("premium")), boostB = d.badges.find((b) => b.id.startsWith("guild_booster"));
    p("pfInfoNitro", PLANO[d.premium_type] ? `${nitroB?.icon_url ? insig(nitroB.icon_url, "mini") : ""}${esc(PLANO[d.premium_type])}` : "Sem Nitro", d.premium_since && PLANO[d.premium_type] ? desde(d.premium_since) : "");
    p("pfInfoBoost", d.boost_since ? `${boostB?.icon_url ? insig(boostB.icon_url, "mini") : ""}Impulsionando` : "Sem impulso", d.boost_since ? desde(d.boost_since) : "");
  }

  let nitroCarregando = false;
  window.tmNitro = async () => {
    const out = $("nitroOut"); if (!out || nitroCarregando) return;
    if (!state.token) { out.innerHTML = `<p class="profNone">Conecte a conta primeiro.</p>`; return; }
    if (isBot()) { out.innerHTML = `<p class="profNone">Bots não têm Nitro nem insígnias de perfil.</p>`; return; }
    nitroCarregando = true;
    if (!out.querySelector(".pgCard")) out.innerHTML = `<div class="pgCard carregando"></div><div class="pgCard carregando"></div>`;
    try {
      const d = await invoke("minhas_insignias", { token: state.token, isBot: isBot() });
      completarPerfil(d);
      out.innerHTML = `<div class="pgGrade">${blocoNitro(d)}${blocoImpulso(d)}</div>${blocoInsignias(d)}`;
      out.querySelectorAll("img.bdg").forEach((img) => img.addEventListener("error", () => img.classList.add("falhou"), { once: true }));
    } catch (e) {
      out.innerHTML = `<p class="profNone err">Erro: ${esc(e)}</p>`;
    } finally { nitroCarregando = false; }
  };
  // ---------------------------------------------------------------- resumo na tela inicial
  // Dois cartões pequenos (Nitro e Impulso) com a barra até a próxima insígnia.
  // Busca no máximo a cada 30 min; o resto do tempo usa o que já veio.
  let miniCache = null, miniHora = 0, miniToken = null;
  function cartaoMini(tipo, titulo, desde, degraus, nomes, cores, icoAtual, vazio) {
    const cab = (dir) => `<header><span class="hnIco">${tipo === "nitro" ? '<svg viewBox="0 0 24 24"><path d="M12 3c.4 3.6 1.9 5.1 5.5 5.5-3.6.4-5.1 1.9-5.5 5.5-.4-3.6-1.9-5.1-5.5-5.5C10.1 8.1 11.6 6.6 12 3Z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>'}</span><b>${titulo}</b><small>${dir}</small></header>`;
    if (!desde) return `<section class="hnCard hn-${tipo} vazio">${cab("")}<p>${vazio}</p></section>`;
    const e = escada(desde, degraus);
    const dias = e.dataProx ? Math.max(0, Math.ceil((e.dataProx - Date.now()) / 86400000)) : 0;
    const bolinha = (i, grande) => `<span class="hnNiv${grande ? " g" : ""}${i > e.atual ? " futura" : ""}" style="--c:${cores[Math.max(0, i)]}">${icoAtual[Math.max(0, i)] ? `<img src="${esc(icoAtual[Math.max(0, i)])}" alt="" draggable="false">` : ""}</span>`;
    const lado = (i, txt) => `<div class="hnLado">${bolinha(i, true)}<small>${esc(txt)}</small></div>`;
    const meio = e.prox >= 0
      ? `<div class="hnMeio"><div class="hnBar" style="--c:${cores[e.prox]}"><i style="width:${e.pct.toFixed(1)}%"></i></div><small>${num(dias)} ${dias === 1 ? "dia restante" : "dias restantes"}</small></div>`
      : `<div class="hnMeio"><small class="hnMax">nível máximo</small></div>`;
    return `<section class="hnCard hn-${tipo}">${cab(tempo(e.meses))}
      <div class="hnLinha">${lado(e.atual, e.atual >= 0 ? nomes[e.atual] : "início")}${meio}${e.prox >= 0 ? lado(e.prox, nomes[e.prox]) : ""}</div>
      <div class="hnTrilha">${degraus.map((_, i) => `<i class="${i <= e.atual ? "feito" : ""}${i === e.prox ? " prox" : ""}" style="--c:${cores[i]}" title="${esc(nomes[i])}"></i>`).join("")}</div></section>`;
  }
  window.tmNitroMini = async (forcar = false) => {
    const out = $("homeNitro"); if (!out) return;
    if (!state.token || isBot()) { out.innerHTML = ""; out.hidden = true; return; }
    out.hidden = false;
    if (miniToken !== state.token) { miniCache = null; miniToken = state.token; }
    if (!miniCache || forcar || Date.now() - miniHora > 30 * 60 * 1000) {
      if (!miniCache) out.innerHTML = `<section class="hnCard carregando"></section><section class="hnCard carregando"></section>`;
      try { miniCache = await invoke("minhas_insignias", { token: state.token, isBot: false }); miniHora = Date.now(); }
      catch { if (!miniCache) { out.innerHTML = `<section class="hnCard vazio"><p>Não deu pra carregar o Nitro agora.</p></section>`; return; } }
    }
    const d = miniCache;
    out.innerHTML =
      cartaoMini("nitro", "Progresso Nitro", PLANO[d.premium_type] ? d.premium_since : null, NITRO.map((x) => x[0]), NITRO.map((x) => x[1]), COR_NITRO, ICO_NITRO, "Você não tem Nitro agora.") +
      cartaoMini("boost", "Progresso Impulso", d.boost_since, IMPULSO, NOME_IMPULSO, COR_IMPULSO, ICO_IMPULSO, "Você não está impulsionando nenhum servidor.") +
      `<button class="hnVer" data-go-perfil>Ver tudo no Meu perfil →</button>`;
    out.querySelector("[data-go-perfil]").addEventListener("click", () => go("perfil", "cardNitro"));
  };
  quando("home", () => window.tmNitroMini());
  setTimeout(() => window.tmNitroMini(), 1500);

  // ================================================================ estatísticas
  const DIAS =["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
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
    h = h.replace(/&lt;(a?):([A-Za-z0-9_]{1,32}):(\d{15,21})&gt;/g, (_, a, n, id) => `<img class="emo" src="https://cdn.discordapp.com/emojis/${id}.${a ? "gif" : "webp"}?size=48&quality=lossless" data-id="${id}" data-anim="${a ? 1 : ""}" alt=":${n}:" title=":${n}:" draggable="false">`);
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
    // emoji de servidor: tenta PNG, depois GIF, antes de desistir
    const id = img.dataset.id || (img.src.match(/emojis\/(\d{15,21})/) || [])[1];
    const tent = +(img.dataset.tent || 0);
    if (id && tent < 2) {
      img.dataset.tent = tent + 1;
      img.src = `https://cdn.discordapp.com/emojis/${id}.${tent === 0 ? "png" : img.dataset.anim ? "webp" : "gif"}?size=48`;
      return;
    }
    const nome = (img.closest(".eTile")?.title.split(" · ")[0] || img.alt || "").replace(/:/g, "");
    if (img.classList.contains("emo")) { s.className = "emoTxt"; s.textContent = `:${nome}:`; }
    else { s.className = "eFalta"; s.textContent = nome.slice(0, 2) || "?"; s.title = `:${nome}: (apagado do servidor)`; }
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
      // aceita "nome:id", "nome:id:a" (atual) e "<:nome:id>" / só "nome" (análises antigas)
      let semId = 0;
      const servidor = (r.top_custom || []).map((e, i) => {
        const bruto = String(e.nome);
        const id = (bruto.match(/\d{15,21}/) || [])[0];
        const anim = /^<a:|:a$/.test(bruto);
        const nome = bruto.replace(/[<>]/g, "").split(":").find((p) => p && p !== "a" && !/^\d+$/.test(p)) || "emoji";
        if (!id) semId++;
        const ico = id
          ? `<img class="eSrv" src="https://cdn.discordapp.com/emojis/${id}.${anim ? "gif" : "webp"}?size=48&quality=lossless" data-id="${id}" data-anim="${anim ? 1 : ""}" alt=":${esc(nome)}:" loading="lazy" draggable="false">`
          : `<span class="eFalta">${esc(nome.slice(0, 2))}</span>`;
        return tile(ico, e.total, `:${nome}:`, i);
      });
      h += `<div class="pkGrid">`;
      h += caixa("Emojis", normais.length ? `<div class="eGrid">${normais.join("")}</div><p class="eCredito">desenhos do Twemoji, os mesmos do Discord (CC-BY 4.0)</p>` : `<p class="profNone">Nenhum emoji.</p>`, "", nota);
      h += caixa("Emojis de servidor", servidor.length ? `<div class="eGrid">${servidor.join("")}</div>${semId ? `<p class="eCredito">${semId} ${semId === 1 ? "emoji veio" : "emojis vieram"} de uma análise antiga, sem a imagem. Faça a análise de novo pra ver todos.</p>` : ""}` : `<p class="profNone">Nenhum emoji de servidor.</p>`, "", nota);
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
