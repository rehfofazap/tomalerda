// aplica o tema salvo antes de pintar a tela (evita piscar a cor padrão na abertura)
(() => { try {
  const l = JSON.parse(localStorage.getItem("look") || "{}"), t = l.theme, r = document.documentElement;
  if (typeof t === "string" && /^[a-z]+$/.test(t)) {
    r.dataset.theme = t;
    if (["macos", "terminal", "linux", "xp", "blocos", "recados"].includes(t)) r.classList.add("fullTheme");
    r.dataset.cor = Math.min(2, Math.max(0, (l.fxCor && l.fxCor[t]) | 0));
    r.dataset.de = l.de === "gnome" ? "gnome" : "hypr";
    if (l.leve) r.classList.add("leve", "still");
    else if (l.motion === false) r.classList.add("still");
  }
} catch {} })();
