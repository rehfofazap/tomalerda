// painel Atividade: anel de progresso, altura da coluna inteira e tempo decorrido.
// Só lê o que o app já escreve (#pct, #bar, .activity.running); não muda nenhuma lógica.
(() => {
  const act = document.querySelector(".activity");
  const now = act?.querySelector(".now");
  if (!act || !now) return;
  const $id = (id) => document.getElementById(id);

  // ---- altura: o painel ocupa a coluna toda e o registro cresce junto
  const content = document.querySelector(".content");
  const fit = () => {
    if (!content) return;
    const pad = parseFloat(getComputedStyle(content).paddingBottom) || 0;
    act.style.setProperty("--actH", `${Math.max(content.clientHeight - pad, 420)}px`);
  };
  addEventListener("resize", fit);
  new ResizeObserver(fit).observe(content);
  fit();

  // ---- anel de progresso ao lado do nome da tarefa
  const R = 24, C = 2 * Math.PI * R;
  const body = document.createElement("div");
  body.className = "nowBody";
  body.innerHTML = `
    <div class="ring" aria-hidden="true">
      <svg viewBox="0 0 60 60">
        <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="var(--a)"/><stop offset="1" stop-color="var(--a2)"/>
        </linearGradient></defs>
        <circle class="ringBg" cx="30" cy="30" r="${R}"/>
        <circle class="ringFg" cx="30" cy="30" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/>
      </svg>
      <b class="ringTxt"></b>
      <svg class="ringIdle" viewBox="0 0 24 24"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>
    </div>
    <div class="nowInfo"></div>`;
  const info = body.querySelector(".nowInfo");
  [".nowTop", ".nowCount", ".nowFoot"].forEach((s) => { const el = now.querySelector(s); if (el) info.append(el); });
  now.prepend(body);
  // a barra continua embaixo, fininha, como apoio
  const bar = now.querySelector(".bar");
  if (bar) now.append(bar);

  const fg = body.querySelector(".ringFg"), txt = body.querySelector(".ringTxt");
  const sync = () => {
    const raw = ($id("pct")?.textContent || "").trim();
    const n = parseFloat(raw.replace(",", "."));
    const has = raw !== "" && !Number.isNaN(n);
    const spin = !!bar?.classList.contains("indeterminate") && act.classList.contains("running");
    body.classList.toggle("has", has);
    body.classList.toggle("spin", spin && !has);
    txt.textContent = has ? `${Math.round(n)}%` : "";
    fg.style.strokeDashoffset = String(C * (1 - (has ? Math.min(Math.max(n, 0), 100) : spin ? 25 : 0) / 100));
  };
  const pct = $id("pct");
  if (pct) new MutationObserver(sync).observe(pct, { childList: true, characterData: true, subtree: true });
  if (bar) new MutationObserver(sync).observe(bar, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(sync).observe(act, { attributes: true, attributeFilter: ["class"] });
  sync();

  // ---- tempo decorrido no selo de status enquanto roda
  const pill = $id("statusPill");
  let t0 = 0, tick;
  const clock = Object.assign(document.createElement("span"), { className: "actClock" });
  pill?.append(clock);
  const fmt = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:` : "") + `${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  new MutationObserver(() => {
    const on = act.classList.contains("running");
    if (on && !tick) {
      t0 = Date.now();
      clock.textContent = "00:00";
      tick = setInterval(() => { clock.textContent = fmt(Math.floor((Date.now() - t0) / 1000)); }, 1000);
    } else if (!on && tick) {
      clearInterval(tick); tick = null; clock.textContent = "";
    }
  }).observe(act, { attributes: true, attributeFilter: ["class"] });
})();
