// ================= novidades =================
// Depois de atualizar, na primeira abertura da versão nova aparece uma janela com o
// que mudou. As notas vão dentro do app (nada de baixar nada), uma entrada por versão,
// a mais nova primeiro. Clicar na versão da barra lateral abre de novo.

const NOVIDADES = [
  {
    v: "0.1.35", data: "2026-12-14",
    novidades: [],
    correcoes: [
      ["Apagar PV com todos os amigos", "parava no primeiro amigo que dava erro (bloqueou você, conta apagada, captcha) e não apagava nada. Agora pula só esse amigo e segue. Também reaproveita os PVs que já estão abertos em vez de abrir de novo, o que evita o Discord pedir captcha."],
      ["PVs e DMs abertas", "uma conversa com erro não para mais as outras."],
      ["Atalho do Início", "PV com todos os amigos agora leva direto pra opção."],
    ],
    melhorias: [
      ["Abrindo PVs", "enquanto abre os PVs com os amigos aparece quantos faltam, com a barra andando."],
    ],
  },
  {
    v: "0.1.34", data: "2026-11-30",
    novidades: [
      ["Tema completo Blocos", "no estilo dos jogos de blocos: HUD com corações (caem quando dá erro), armadura (VPN ligada), comida (gasta enquanto limpa) e nível (itens feitos), barra verde de experiência = progresso, 9 espaços de atalho (teclas 1 a 9 ou a rodinha), painéis cinza de crafting, letreiro de pedra na abertura e um gatinho dormindo no registro. Dá pra trocar o logo e o fundo pelas suas imagens. Cores Grama, Caverna e Neve."],
      ["Tema completo Recados", "no estilo das redes sociais dos anos 2000: barra azul com logo, abas e pesquisa, sua foto na esquerda, Bem-vindo com recados, comunidades, fãs e confiável/legal/sexy, recado do dia, mosaico de amigos e comunidades com as fotos de verdade e a entrada com o logo grande. Dá pra trocar o logo e o fundo pelas suas imagens. Cores Clássico, Rosa e Menta."],
      ["Clonar servidor", "em Backup e exportar: copia cargos, categorias, canais, permissões e configurações de um servidor seu (ou onde você é admin) pra outro servidor seu. Emojis, nome e ícone vão se você quiser."],
    ],
    correcoes: [
      ["Conta deslogando com a aba Calls", "a aba não abre mais uma conexão própria com a sua conta. Com o Modo ausente ligado, usa a conexão dele e mostra ao vivo; desligado, só busca quando você clica em ↻ (no máximo a cada 3 minutos)."],
      ["Barra do topo cortada", "abrir um atalho rolava a janela inteira e escondia a barra. Agora só a área do conteúdo rola."],
      ["Emojis de servidor bugados", "nas Estatísticas os emojis de servidor agora carregam em melhor qualidade, tentam outro formato se o primeiro falhar e, se o emoji foi apagado, aparece um quadradinho no lugar do texto quebrado."],
      ["Temas de personagens sumidos", "o filtro Personagens da galeria voltou a mostrar os 9 temas."],
    ],
    melhorias: [
      ["Busca no app", "botão Buscar na barra do topo (ou Ctrl+K): ache qualquer página, cartão, opção ou tema e vá direto."],
      ["Calls com mais respiro", "botões e opções menos grudados."],
      ["Proteção na clonagem", "o destino precisa ser seu e você digita o nome dele pra confirmar, porque o que tem lá pode ser apagado."],
      ["Acesso rápido", "atalho pro Clonar servidor na tela inicial."],
    ],
  },
  {
    v: "0.1.33", data: "2026-11-30",
    novidades: [
      ["Janela de novidades", "depois de cada atualização o app mostra o que mudou, como esta aqui. Dá pra abrir de novo clicando na versão na barra lateral."],
      ["Você escolhe quando atualizar", "o app avisa que tem versão nova e só instala quando você clicar em Atualizar."],
      ["Meu perfil novo", "banner e cor do seu perfil, insígnias ao lado do nome, ID e usuário com botão de copiar, e o progresso do Nitro e do impulso com as insígnias oficiais de cada nível."],
      ["Galeria de temas", "em Aparência, clique em Explorar temas: busca, filtros e uma prévia de cada tema. Clicou, já aplica."],
      ["Tela inicial", "o tutorial continua, e agora tem o Acesso rápido com tudo do app e o progresso do seu Nitro e impulso."],
    ],
    correcoes: [
      ["Conta deslogando do Discord", "a aba Calls e o Modo ausente conectavam de novo na conta sem limite quando a conexão caía, e o Discord trocava o token. Agora retomam a sessão, esperam entre as tentativas e têm um teto por dia."],
      ["AFK em call brigando com você", "se você muda de call pelo Discord, ele pausa em vez de te puxar de volta. Se cair muitas vezes seguidas, ele para."],
      ["Opções virando sozinhas", "clicar num campo ou botão dentro de uma opção não liga nem desliga mais a chave dela."],
    ],
    melhorias: [
      ["Exportar listas", "amigos e servidores viraram dois cartões com ícone, mais fáceis de achar."],
      ["Botões", "os botões secundários ganharam cantos arredondados e respiro em todas as telas."],
    ],
  },
  {
    v: "0.1.32", data: "2026-11-30",
    novidades: [
      ["Aba Calls", "veja quem está em cada call ao vivo e desconecte, mova, mute ou ensurdeça quem você marcar (onde você tem permissão)."],
      ["Elevador", "a pessoa passa por até 5 canais e volta pra call de onde saiu. Uma volta por clique."],
      ["Seguir amigo", "quando ele troca de call, você entra junto. Só a sua conta se mexe."],
      ["Modo leve", "em Aparência: tira desfoque, sombras e animações pra PC fraco."],
    ],
    correcoes: [],
    melhorias: [
      ["Palavras nas Estatísticas", "lista das 20 palavras que você mais fala e emojis iguais aos do Discord, inclusive os dos servidores."],
    ],
  },
];

(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ""}</svg>`;
  const BRILHO = '<svg viewBox="0 0 24 24"><path d="M12 3c.4 3.6 1.9 5.1 5.5 5.5-3.6.4-5.1 1.9-5.5 5.5-.4-3.6-1.9-5.1-5.5-5.5C10.1 8.1 11.6 6.6 12 3Z"/><path d="M18.5 14c.2 1.7.9 2.4 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.1 2.3-.8 2.5-2.5Z"/><path d="M6 15.5c.15 1.2.65 1.7 1.8 1.8-1.15.15-1.65.65-1.8 1.8-.15-1.15-.65-1.65-1.8-1.8 1.15-.1 1.65-.6 1.8-1.8Z"/></svg>';
  const CORRIGE = '<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L4 16.7V20h3.3l5.3-5.3a4 4 0 0 0 5.1-5.4l-2.5 2.5-2.4-.6-.6-2.4Z"/></svg>';
  const cmp = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  const dataBR = (d) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  const total = (n) => n.novidades.length + n.correcoes.length + n.melhorias.length;

  const bloco = (tipo, titulo, ico, itens) => !itens.length ? "" : `
    <section class="nvBloco nv-${tipo}">
      <header><span class="nvBIco">${ico}</span><b>${titulo}</b><em>${itens.length}</em></header>
      <ul>${itens.map(([t, d]) => `<li><b>${esc(t)}</b><span>: ${esc(d)}</span></li>`).join("")}</ul>
    </section>`;

  function conteudo(n) {
    $("nvVer").textContent = `Versão ${n.v}`;
    $("nvMeta").textContent = `${dataBR(n.data)} · ${total(n)} ${total(n) === 1 ? "alteração" : "alterações"}`;
    const esq = bloco("novo", "Novidades", BRILHO, n.novidades);
    const dir = bloco("corr", "Correções", CORRIGE, n.correcoes) + bloco("melh", "Melhorias", svg("zap"), n.melhorias);
    $("nvCorpo").innerHTML = esq && dir ? `<div class="nvCol">${esq}</div><div class="nvCol">${dir}</div>` : `<div class="nvCol nvUnica">${esq || dir}</div>`;
    $("nvCorpo").scrollTop = 0;
    $$("#nvVersoes button").forEach((b) => b.classList.toggle("on", b.dataset.v === n.v));
  }

  function abrir(lista) {
    if (!lista.length) return;
    fechar(true);
    const el = document.createElement("div");
    el.id = "novidades";
    el.innerHTML = `
      <div class="nvFundo"></div>
      <div class="nvJanela" role="dialog" aria-modal="true" aria-labelledby="nvVer">
        <div class="nvBarra"></div>
        <header class="nvTopo">
          <span class="nvIco">${BRILHO}</span>
          <div><small>NOVIDADES</small><h2 id="nvVer"></h2><p id="nvMeta"></p></div>
          <button class="nvX" title="Fechar">${svg("close")}</button>
        </header>
        <div id="nvVersoes" role="tablist"${lista.length > 1 ? "" : " hidden"}>${lista.map((n) => `<button data-v="${esc(n.v)}">v${esc(n.v)}</button>`).join("")}</div>
        <div class="nvCorpo" id="nvCorpo"></div>
        <footer class="nvRodape">
          <span class="nvCoracao">♥ <b>Valeu por usar o tomalerda</b></span>
          <button class="nvGit">${svg("arrow")} Todas as versões</button>
          <button class="nvOk">Entendi!</button>
        </footer>
      </div>`;
    document.body.append(el);
    conteudo(lista[0]);
    el.querySelector(".nvFundo").addEventListener("click", () => fechar());
    el.querySelector(".nvX").addEventListener("click", () => fechar());
    el.querySelector(".nvOk").addEventListener("click", () => fechar());
    el.querySelector(".nvGit").addEventListener("click", () => invoke("abrir_versoes").catch(() => {}));
    el.querySelector("#nvVersoes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) conteudo(lista.find((n) => n.v === b.dataset.v)); });
    document.addEventListener("keydown", teclaEsc);
    requestAnimationFrame(() => el.classList.add("on"));
    setTimeout(() => el.querySelector(".nvOk")?.focus(), 50);
  }
  const teclaEsc = (e) => { if (e.key === "Escape") fechar(); };
  function fechar(ja) {
    const el = $("novidades"); if (!el) return;
    document.removeEventListener("keydown", teclaEsc);
    if (ja) return el.remove();
    el.classList.remove("on"); el.classList.add("sai");
    setTimeout(() => el.remove(), 260);
  }
  window.tmNovidades = (v) => abrir(v ? NOVIDADES.filter((n) => n.v === v) : NOVIDADES.slice(0, 3));

  // primeira abertura depois de atualizar: mostra as versões que a pessoa ainda não viu
  window.__TAURI__?.app.getVersion().then((atual) => {
    let vista = null;
    try { vista = localStorage.getItem("versaoVista"); } catch {}
    try { localStorage.setItem("versaoVista", atual); } catch {}
    // instalação nova (sem nada salvo) não mostra; quem já usava antes desta janela existir mostra a atual
    const jaUsava = !!(localStorage.getItem("look") || localStorage.getItem("prefs") || localStorage.getItem("whitelist"));
    if (vista === atual || (!vista && !jaUsava)) return;
    const lista = NOVIDADES.filter((n) => cmp(n.v, atual) <= 0 && (!vista || cmp(n.v, vista) > 0)).slice(0, 3);
    if (!lista.length) return;
    const esperar = () => (document.getElementById("splash") ? setTimeout(esperar, 400) : setTimeout(() => abrir(lista), 500));
    esperar();
  }).catch(() => {});

  // a versão na barra lateral abre as novidades
  const ver = $("appVer");
  if (ver) { ver.style.cursor = "pointer"; ver.title = "Ver as novidades"; ver.addEventListener("click", () => window.tmNovidades()); }
})();
