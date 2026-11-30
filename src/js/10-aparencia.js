// ================= aparência =================
// desenhos de fundo dos temas (formas simples, geradas aqui)
const svgUrl = (w, h, body) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`)}")`;
const heart = (x, y, s, o, r = 0) =>
  `<path transform='translate(${x} ${y}) rotate(${r}) scale(${s})' d='M0 6C-5-2-15 1-12 10-10 15 0 22 0 22 0 22 10 15 12 10 15 1 5-2 0 6z' fill='white' fill-opacity='${o}'/>`;
const sparkle = (x, y, s, o) =>
  `<path transform='translate(${x} ${y}) scale(${s})' d='M0-10C1-2 2-1 10 0 2 1 1 2 0 10-1 2-2 1-10 0-2-1-1-2 0-10z' fill='white' fill-opacity='${o}'/>`;
const flower = (x, y, s, o, r = 0) => {
  let p = "";
  for (let k = 0; k < 5; k++) p += `<path transform='rotate(${k * 72})' d='M0 0C-7-5-7-14-2-18L0-15 2-18C7-14 7-5 0 0z'/>`;
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='white' fill-opacity='${o}'>${p}<circle r='2.5' fill-opacity='${o * 1.5}'/></g>`;
};
const petal = (x, y, s, o, r) =>
  `<path transform='translate(${x} ${y}) rotate(${r}) scale(${s})' d='M0 0C-7-5-7-14-2-18L0-15 2-18C7-14 7-5 0 0z' fill='white' fill-opacity='${o}'/>`;
function spiral(x, y, s, o) {
  let d = "M0 0";
  for (let t = 0.2; t < Math.PI * 6; t += 0.2) d += `L${(Math.cos(t) * t * 1.6).toFixed(1)} ${(Math.sin(t) * t * 1.6).toFixed(1)}`;
  return `<path transform='translate(${x} ${y}) scale(${s})' d='${d}' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='2.2' stroke-linecap='round'/>`;
}
function web() {
  const cx = 900, angs = [], out = [];
  for (let a = 90; a <= 180.1; a += 11.25) angs.push((a * Math.PI) / 180);
  for (const t of angs) out.push(`<line x1='${cx}' y1='0' x2='${(cx + Math.cos(t) * 1300).toFixed(0)}' y2='${(Math.sin(t) * 1300).toFixed(0)}'/>`);
  for (let r = 60; r < 1300; r += r * 0.3 + 24) {
    const pts = angs.map((t) => `${(cx + Math.cos(t) * r).toFixed(1)},${(Math.sin(t) * r).toFixed(1)}`).join(" ");
    out.push(`<polyline points='${pts}' fill='none'/>`);
  }
  return svgUrl(900, 900, `<g stroke='white' stroke-opacity='.10' stroke-width='1.4'>${out.join("")}</g>`);
}
const ring = (x, y, r, o) => `<circle cx='${x}' cy='${y}' r='${r}' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='2'/>`;
const dot = (x, y, r, o) => `<circle cx='${x}' cy='${y}' r='${r}' fill='white' fill-opacity='${o}'/>`;
const cloud = (x, y, s, o) =>
  `<path transform='translate(${x} ${y}) scale(${s})' d='M-22 8a10 10 0 0 1 2-18 13 13 0 0 1 24-5 11 11 0 0 1 18 9 9 9 0 0 1-1 14z' fill='white' fill-opacity='${o}'/>`;
// One Piece: caveirinha com ossos, chapéu de palha e ondinhas
const skull = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})' fill='white' fill-opacity='${o}'>` +
  `<path d='M-16-12 16 12M16-12-16 12' stroke='white' stroke-opacity='${o}' stroke-width='4' stroke-linecap='round'/>` +
  `<path d='M-9 4a10 10 0 1 1 18 0v5h-18z'/></g>`;
const hat = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='white' fill-opacity='${o}'>` +
  `<ellipse cx='0' cy='4' rx='20' ry='4'/><path d='M-11 3a11 10 0 0 1 22 0z'/></g>`;
const wave = (x, y, s, o) =>
  `<path transform='translate(${x} ${y}) scale(${s})' d='M-24 0q6-7 12 0t12 0 12 0 12 0' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='2.4' stroke-linecap='round'/>`;
// Dexter: lâmina, seringa, gotas e respingos de sangue
const blade = (x, y, s, o, r) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M-30 0 6-6h8v12H6z' fill='white' fill-opacity='${o}'/>` +
  `<rect x='14' y='-4' width='22' height='8' rx='3' fill='white' fill-opacity='${o * 1.6}'/>` +
  `<path d='M-24 2 4 1' stroke='white' stroke-opacity='${o * 1.8}' stroke-width='1'/></g>`;
const syringe = (x, y, s, o, r) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' stroke='white' stroke-opacity='${o * 1.4}' stroke-width='2' fill='none' stroke-linecap='round'>` +
  `<rect x='-14' y='-5' width='28' height='10' rx='2'/><rect x='-14' y='-5' width='14' height='10' fill='#d3121f' fill-opacity='.18' stroke='none'/>` +
  `<path d='M14 0h16M-14 0h-8M-22-6v12M-8-5v4M-2-5v4M4-5v4'/></g>`;
const drop = (x, y, s, o) =>
  `<path transform='translate(${x} ${y}) scale(${s})' d='M0-12C4-5 8-1 8 4a8 8 0 0 1-16 0c0-5 4-9 8-16z' fill='#ff2a36' fill-opacity='${o}'/>`;
const splat = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})' fill='#ff2a36' fill-opacity='${o}'>` +
  `<circle r='9'/><circle cx='12' cy='-5' r='4'/><circle cx='-11' cy='7' r='3.5'/><circle cx='4' cy='13' r='2.5'/>` +
  `<circle cx='-16' cy='-8' r='2'/><circle cx='20' cy='6' r='1.8'/><circle cx='-3' cy='-17' r='1.6'/><circle cx='25' cy='-12' r='1.2'/></g>`;
// Rick and Morty: espaço — saturno, planetas com cratera, portal verde, disco voador e estrelas
const saturn = (x, y, s, o, r = -18) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round'>` +
  `<path d='M-30 0A30 8 0 0 1 30 0' stroke-opacity='${o * 0.8}'/>` +
  `<circle r='15' fill='white' fill-opacity='${o}' stroke='none'/>` +
  `<path d='M-11-6h22M-14 1h28' stroke-opacity='${o * 0.7}' stroke-width='1.4'/>` +
  `<path d='M30 0A30 8 0 0 1-30 0' stroke-opacity='${o * 1.6}'/></g>`;
const planet = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})'><circle r='12' fill='white' fill-opacity='${o}'/>` +
  `<circle cx='-4' cy='-3' r='3' fill='black' fill-opacity='.25'/><circle cx='5' cy='4' r='2' fill='black' fill-opacity='.22'/><circle cx='3' cy='-7' r='1.3' fill='black' fill-opacity='.2'/></g>`;
function portal(x, y, s, o) {
  let d = "";
  for (let k = 0; k <= 48; k++) {
    const t = (k / 48) * Math.PI * 2, r = 22 + Math.sin(t * 5) * 2.2 + Math.cos(t * 3) * 1.6;
    d += `${k ? "L" : "M"}${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r * 1.12).toFixed(1)}`;
  }
  return `<g transform='translate(${x} ${y}) scale(${s})'>` +
    `<path d='${d}z' fill='#8fe04a' fill-opacity='${o}'/>` +
    `<path d='M-12-6Q0-18 12-6T0 10Q-8 8-6 0' fill='none' stroke='#e8ffc4' stroke-opacity='${o * 1.6}' stroke-width='2.2' stroke-linecap='round'/>` +
    `<circle r='5' fill='#e8ffc4' fill-opacity='${o * 1.4}'/></g>`;
}
const saucer = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='white'>` +
  `<path d='M-9-3a9 8 0 0 1 18 0z' fill-opacity='${o * 0.8}'/><ellipse rx='22' ry='5.5' fill-opacity='${o * 1.2}'/>` +
  `<circle cx='-11' cy='0' r='1.4' fill='#b6f0ff' fill-opacity='.5'/><circle cx='0' cy='1' r='1.4' fill='#b6f0ff' fill-opacity='.5'/><circle cx='11' cy='0' r='1.4' fill='#b6f0ff' fill-opacity='.5'/></g>`;
function stars(w, h, n, seed) {
  let s = seed, out = "";
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let k = 0; k < n; k++) out += dot((rnd() * w).toFixed(0), (rnd() * h).toFixed(0), (0.6 + rnd() * 1.1).toFixed(1), (0.12 + rnd() * 0.3).toFixed(2));
  return out;
}
// One Piece: leme, âncora, bússola, gaivotas, X do tesouro e chapéu de palha dourado
function helm(x, y, s, o) {
  let k = "";
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4, c = Math.cos(t), n = Math.sin(t);
    k += `<path d='M${(c * 5).toFixed(1)} ${(n * 5).toFixed(1)}L${(c * 20).toFixed(1)} ${(n * 20).toFixed(1)}'/>` +
      `<circle cx='${(c * 22).toFixed(1)}' cy='${(n * 22).toFixed(1)}' r='2.8' fill='white' stroke='none'/>`;
  }
  return `<g transform='translate(${x} ${y}) scale(${s})' fill='none' stroke='white' stroke-opacity='${o}' fill-opacity='${o}' stroke-width='2.4'>` +
    `<circle r='14'/><circle r='4.5'/>${k}</g>`;
}
const anchor = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='2.6' stroke-linecap='round'>` +
  `<circle cy='-18' r='4'/><path d='M0-14V18M-9-8H9M-16 6Q-14 18 0 18Q14 18 16 6M-16 6l-4 4M-16 6l4 3M16 6l4 4M16 6l-4 3'/></g>`;
const compass = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})'>` +
  `<circle r='17' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='1.6' stroke-dasharray='2 3'/>` +
  `<path d='M0-22 4-4 22 0 4 4 0 22-4 4-22 0-4-4z' fill='white' fill-opacity='${o}'/>` +
  `<path d='M0-22 4-4 0 0-4-4z' fill='#e0322f' fill-opacity='${Math.min(1, o * 2.4)}'/></g>`;
const gull = (x, y, s, o) =>
  `<path transform='translate(${x} ${y}) scale(${s})' d='M-10 0Q-5-7 0 0Q5-7 10 0' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='1.8' stroke-linecap='round'/>`;
const strawHat = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<ellipse cy='4' rx='23' ry='4.6' fill='#f5b922' fill-opacity='${o}'/>` +
  `<path d='M-12 3a12 11 0 0 1 24 0z' fill='#f5b922' fill-opacity='${o}'/>` +
  `<rect x='-10.6' y='-3.2' width='21.2' height='3.8' fill='#e0322f' fill-opacity='${Math.min(1, o * 1.5)}'/></g>`;
const treasureX = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})' fill='none' stroke-linecap='round'>` +
  `<path d='M-40 14q14-16 26-6t22-4' stroke='white' stroke-opacity='${o * 0.8}' stroke-width='1.6' stroke-dasharray='3 4'/>` +
  `<path d='M2-6 14 6M14-6 2 6' stroke='#e0322f' stroke-opacity='${Math.min(1, o * 2)}' stroke-width='3'/></g>`;
// Hora de Aventura: arco-íris, espada, balinha, estrelas coloridas e nuvens
function rainbow(x, y, s, o) {
  const cs = ["#ff5a5a", "#ffa23a", "#ffe14d", "#7cd957", "#4cc3ff", "#a77bff"];
  return `<g transform='translate(${x} ${y}) scale(${s})' fill='none' stroke-width='3.4' stroke-linecap='round'>` +
    cs.map((c, i) => { const r = 32 - i * 3.4; return `<path d='M${-r} 0A${r} ${r} 0 0 1 ${r} 0' stroke='${c}' stroke-opacity='${o}'/>`; }).join("") + `</g>`;
}
const sword = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M-3.2-30 0-37 3.2-30V6H-3.2z' fill='white' fill-opacity='${o}'/>` +
  `<rect x='-11' y='6' width='22' height='4.4' rx='2.2' fill='#ffcf3a' fill-opacity='${Math.min(1, o * 1.6)}'/>` +
  `<rect x='-2.3' y='10.4' width='4.6' height='12' rx='1.6' fill='#b0703c' fill-opacity='${Math.min(1, o * 1.8)}'/>` +
  `<circle cy='24.5' r='3.2' fill='#ffcf3a' fill-opacity='${Math.min(1, o * 1.6)}'/></g>`;
const candy = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M-6 0-16-7-13 0-16 7zM6 0 16-7 13 0 16 7z' fill='#ff7eb6' fill-opacity='${o}'/>` +
  `<circle r='7.5' fill='#ff7eb6' fill-opacity='${o}'/>` +
  `<path d='M-5-4 3 6M-1-7 6 2' stroke='white' stroke-opacity='${o}' stroke-width='1.6' stroke-linecap='round'/></g>`;
function star5(x, y, s, o, c = "#ffe14d") {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4.4 : 10, t = -Math.PI / 2 + (i * Math.PI) / 5;
    d += `${i ? "L" : "M"}${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r).toFixed(1)}`;
  }
  return `<path transform='translate(${x} ${y}) scale(${s})' d='${d}z' fill='${c}' fill-opacity='${o}' stroke='${c}' stroke-opacity='${o}' stroke-width='2' stroke-linejoin='round'/>`;
}
// Tokyo Ghoul: lírio-aranha vermelho, olho vermelho no preto, centopeia, tentáculos e café
function lily(x, y, s, o, r = 0, c = "#e3192b", c2 = "#ff4a55") {
  let p = "";
  for (let k = 0; k < 6; k++) {
    p += `<g transform='rotate(${k * 60})'>` +
      `<path d='M0 0C2-5 7-10 5-19C4-23 0-22 1.5-19C3-11-1-5 0 0z' fill='${c}' fill-opacity='${o}'/>` +
      `<path d='M0 0C-1-10 3-21 10-29' fill='none' stroke='${c2}' stroke-opacity='${o}' stroke-width='0.9'/>` +
      `<circle cx='10' cy='-29' r='1.4' fill='${c2}' fill-opacity='${o}'/></g>`;
  }
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>${p}</g>`;
}
const redEye = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})'>` +
  `<path d='M-21 0Q0-15 21 0Q0 15-21 0z' fill='black' fill-opacity='.85' stroke='white' stroke-opacity='${o}' stroke-width='1.4'/>` +
  `<path d='M-15-2-9-1M-16 3-10 1.5M15-2 9-1M16 3 10 1.5' stroke='#e3192b' stroke-opacity='${Math.min(1, o * 2.5)}' stroke-width='0.9'/>` +
  `<circle r='7.5' fill='#e3192b' fill-opacity='${Math.min(1, o * 3)}'/><circle r='2.6' fill='black'/></g>`;
function centipede(x, y, s, o, r = 0) {
  let b = "";
  for (let i = 0; i < 12; i++) {
    const cx = i * 7, cy = (Math.sin(i * 0.7) * 5).toFixed(1);
    b += `<path d='M${cx} ${cy}l-2-7M${cx} ${cy}l-2 7' stroke='white' stroke-opacity='${o}' stroke-width='1'/>` +
      `<ellipse cx='${cx}' cy='${cy}' rx='4.2' ry='3' fill='white' fill-opacity='${o}'/>`;
  }
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>${b}` +
    `<path d='M-3-1-10-6M-3 1-10 6' stroke='white' stroke-opacity='${o}' stroke-width='1'/></g>`;
}
const tendril = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M0 0C18-6 30-24 60-31C42-18 31-3 6 9z' fill='#e3192b' fill-opacity='${o}'/>` +
  `<path d='M4 3C20-4 34-18 53-27' fill='none' stroke='#ff7a82' stroke-opacity='${Math.min(1, o * 1.4)}' stroke-width='1'/></g>`;
const coffee = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='1.8' stroke-linecap='round'>` +
  `<path d='M-10-4h20v6a10 9 0 0 1-20 0z' fill='white' fill-opacity='${o * 0.5}'/>` +
  `<path d='M10-1a4 4 0 0 1 0 7M-15 11h30M-4-8q-3-4 0-7t0-7M3-8q-3-4 0-7'/></g>`;

// Hello Kitty: laço vermelho, maçã, corações, florzinhas e estrelas
const bow = (x, y, s, o, r = 0, c = "#ff3b6b") =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='${c}' fill-opacity='${o}'>` +
  `<path d='M0 0C-5-9-19-12-19 0S-5 9 0 0zM0 0C5-9 19-12 19 0S5 9 0 0z'/>` +
  `<path d='M-3 2-8 13-3 11zM3 2 8 13 3 11z'/><circle r='4.2' fill-opacity='${Math.min(1, o * 1.3)}'/>` +
  `<path d='M-14-2C-11-5-7-5-5-2M14-2C11-5 7-5 5-2' fill='none' stroke='white' stroke-opacity='${o * 0.8}' stroke-width='1.2' stroke-linecap='round'/></g>`;
const apple = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M0-6C-6-11-15-8-15 2-15 12-7 18 0 15 7 18 15 12 15 2 15-8 6-11 0-6z' fill='#ff3b55' fill-opacity='${o}'/>` +
  `<path d='M0-6Q1-12 4-15' fill='none' stroke='#8a4a2a' stroke-opacity='${Math.min(1, o * 1.6)}' stroke-width='1.6' stroke-linecap='round'/>` +
  `<path d='M2-11Q9-17 13-11Q7-8 2-11z' fill='#6fd36b' fill-opacity='${Math.min(1, o * 1.4)}'/>` +
  `<path d='M-9-1Q-9-5-6-6' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='1.6' stroke-linecap='round'/></g>`;
const pinkHeart = (x, y, s, o, r = 0, c = "#ff8fbf") =>
  `<path transform='translate(${x} ${y}) rotate(${r}) scale(${s})' d='M0 6C-5-2-15 1-12 10-10 15 0 22 0 22 0 22 10 15 12 10 15 1 5-2 0 6z' fill='${c}' fill-opacity='${o}'/>`;
// Naruto: shuriken, kunai, tigela de lámen, folhas e pergaminho
const shuriken = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M0-18 4-4 18 0 4 4 0 18-4 4-18 0-4-4z' fill='white' fill-opacity='${o}'/>` +
  `<circle r='3' fill='black' fill-opacity='.5'/></g>`;
const kunai = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M0-28 5.5-9 0-5-5.5-9z' fill='white' fill-opacity='${o}'/>` +
  `<rect x='-1.8' y='-5' width='3.6' height='15' rx='1' fill='#ff8a1f' fill-opacity='${Math.min(1, o * 1.6)}'/>` +
  `<circle cy='14.5' r='3.6' fill='none' stroke='white' stroke-opacity='${o}' stroke-width='1.6'/></g>`;
const ramen = (x, y, s, o) =>
  `<g transform='translate(${x} ${y}) scale(${s})'>` +
  `<path d='M-20 0h40a20 15 0 0 1-40 0z' fill='white' fill-opacity='${o}'/>` +
  `<path d='M-17 5h34' stroke='#ff8a1f' stroke-opacity='${Math.min(1, o * 2)}' stroke-width='2'/>` +
  `<path d='M-6-3 14-22M-1-2 19-20' stroke='white' stroke-opacity='${Math.min(1, o * 1.4)}' stroke-width='1.6' stroke-linecap='round'/>` +
  `<path d='M-12-5q-3-4 0-8t0-8M-4-5q-3-4 0-8' fill='none' stroke='white' stroke-opacity='${o * 0.8}' stroke-width='1.4' stroke-linecap='round'/>` +
  `<circle cx='8' cy='-1' r='4' fill='white' fill-opacity='${Math.min(1, o * 1.5)}'/>` +
  `<path d='M8-1m-2 0a2 2 0 1 1 2 2' fill='none' stroke='#ff6aa0' stroke-opacity='.8' stroke-width='1'/></g>`;
const leaf = (x, y, s, o, r = 0, c = "#7cd957") =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<path d='M0 12C-10 4-10-8 0-14 10-8 10 4 0 12z' fill='${c}' fill-opacity='${o}'/>` +
  `<path d='M0 12V-12' stroke='black' stroke-opacity='.25' stroke-width='1'/></g>`;
const scroll = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<rect x='-16' y='-7' width='32' height='14' rx='2' fill='white' fill-opacity='${o}'/>` +
  `<rect x='-20' y='-8.5' width='5' height='17' rx='2.5' fill='#ff8a1f' fill-opacity='${Math.min(1, o * 1.8)}'/>` +
  `<rect x='15' y='-8.5' width='5' height='17' rx='2.5' fill='#ff8a1f' fill-opacity='${Math.min(1, o * 1.8)}'/>` +
  `<path d='M-9-2h18M-9 2h12' stroke='black' stroke-opacity='.3' stroke-width='1.2'/></g>`;
// Homem-Aranha: aranhinha pendurada no fio e prédios no fim da tela
const spider = (x, y, s, o, fio = 0) =>
  `<g transform='translate(${x} ${y}) scale(${s})' stroke='white' stroke-opacity='${o}' stroke-width='1.4' fill='none' stroke-linecap='round'>` +
  (fio ? `<path d='M0-6V${-fio}' stroke-width='.8'/>` : "") +
  `<path d='M-3-2-10-8-13-4M-3 0-11-2-14 3M-3 2-10 6-12 11M-2 3-6 10-6 15M3-2 10-8 13-4M3 0 11-2 14 3M3 2 10 6 12 11M2 3 6 10 6 15'/>` +
  `<ellipse cy='-2' rx='3.4' ry='4' fill='white' fill-opacity='${o}' stroke='none'/><ellipse cy='5' rx='4.4' ry='5.4' fill='white' fill-opacity='${o}' stroke='none'/></g>`;
function skyline(w, h, o) {
  let s = 7, x = 0, d = "";
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  while (x < w) {
    const bw = 26 + rnd() * 40, bh = 60 + rnd() * 150;
    d += `<rect x='${x.toFixed(0)}' y='${(h - bh).toFixed(0)}' width='${(bw - 3).toFixed(0)}' height='${bh.toFixed(0)}'/>`;
    for (let wy = h - bh + 10; wy < h - 8; wy += 14) for (let wx = x + 5; wx < x + bw - 9; wx += 9)
      if (rnd() > 0.62) d += `<rect x='${wx.toFixed(0)}' y='${wy.toFixed(0)}' width='3' height='5' fill='#ffd36e' fill-opacity='${Math.min(1, o * 4)}'/>`;
    x += bw;
  }
  return svgUrl(w, h, `<g fill='white' fill-opacity='${o}'>${d}</g>`);
}
// Zero Two: flor de cerejeira rosa, pétalas caindo e estrelinhas
function sakura(x, y, s, o, r = 0) {
  let p = "";
  for (let k = 0; k < 5; k++) p += `<path transform='rotate(${k * 72})' d='M0 0C-7-4-8-13-3-17L0-14 3-17C8-13 7-4 0 0z'/>`;
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='#ffb3c9' fill-opacity='${o}'>${p}` +
    `<circle r='3' fill='#ff4f7a' fill-opacity='${Math.min(1, o * 1.8)}'/></g>`;
}
const pinkPetal = (x, y, s, o, r) =>
  `<path transform='translate(${x} ${y}) rotate(${r}) scale(${s})' d='M0 0C-6-4-7-12-2-16L0-13 2-16C7-12 6-4 0 0z' fill='#ffb3c9' fill-opacity='${o}'/>`;
// Dexter: lâmina de vidro com gota de sangue
const slide = (x, y, s, o, r = 0) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>` +
  `<rect x='-24' y='-8' width='48' height='16' rx='1.5' fill='white' fill-opacity='${o * 0.6}' stroke='white' stroke-opacity='${o * 1.5}' stroke-width='1'/>` +
  `<circle cx='6' cy='0' r='4.5' fill='#ff2a36' fill-opacity='${Math.min(1, o * 3)}'/>` +
  `<rect x='-21' y='-5' width='9' height='10' fill='white' fill-opacity='${o}'/></g>`;

const PATTERNS = {
  // respingos, faca, seringa, lâminas de vidro com sangue e gotas
  dexter: { img: svgUrl(360, 340, splat(60, 60, 1.4, 0.132) + blade(240, 70, 1.4, 0.096, -28) + syringe(95, 215, 1.5, 0.084, 32) + slide(250, 170, 1.1, 0.096, 12) + slide(270, 190, 1.1, 0.078, 22) + drop(160, 140, 0.9, 0.144) + drop(180, 165, 0.5, 0.12) + splat(280, 300, 0.7, 0.108) + blade(150, 315, 0.8, 0.072, 160) + drop(330, 40, 0.6, 0.12) + splat(25, 300, 0.5, 0.096)), size: "360px", pos: "0 0", rep: "repeat" },
  // mar aberto: leme, chapéu de palha, âncora, bússola, caveira pirata, gaivotas, ondas e o X do tesouro
  onepiece: { img: svgUrl(380, 360, helm(75, 75, 1.35, 0.14) + strawHat(275, 95, 1.6, 0.3, -12) + skull(285, 250, 1.1, 0.12) + anchor(85, 255, 1.25, 0.14, 14) + compass(185, 185, 0.95, 0.16) + wave(40, 170, 0.9, 0.16) + wave(330, 185, 0.8, 0.14) + wave(180, 330, 1.1, 0.16) + wave(345, 20, 0.7, 0.12) + wave(200, 290, 0.6, 0.12) + gull(180, 40, 1, 0.24) + gull(205, 56, 0.7, 0.2) + gull(345, 320, 0.8, 0.2) + treasureX(330, 345, 0.8, 0.22) + strawHat(160, 255, 0.6, 0.22, 16) + sparkle(130, 125, 0.5, 0.2) + sparkle(25, 335, 0.4, 0.18)), size: "380px", pos: "0 0", rep: "repeat" },
  // laços vermelhos, maçãs, corações rosa, florzinhas brancas e estrelinhas amarelas
  kitty: { img: svgUrl(320, 300, bow(60, 55, 1.5, 0.189, -12) + apple(235, 80, 1.15, 0.18, 10) + pinkHeart(160, 150, 1, 0.135, -8) + flower(270, 220, 1.1, 0.072, 15) + bow(95, 225, 0.9, 0.162, 18) + star5(175, 35, 0.75, 0.189, "#ffe14d") + pinkHeart(20, 140, 0.6, 0.126, 12, "#ffffff") + apple(180, 270, 0.65, 0.153, -15) + star5(300, 150, 0.5, 0.171, "#ffe14d") + flower(30, 290, 0.7, 0.063) + sparkle(130, 95, 0.7, 0.135) + pinkHeart(290, 20, 0.55, 0.117)), size: "320px", pos: "0 0", rep: "repeat" },
  // teia no canto, aranhas penduradas e prédios da cidade embaixo
  aranha: { img: `${web()}, ${skyline(1200, 260, 0.035)}, ${svgUrl(420, 380, spider(90, 120, 1.3, 0.11, 120) + spider(300, 70, 0.9, 0.09, 70) + spider(220, 300, 0.7, 0.08, 90) + spider(380, 250, 0.6, 0.075, 60))}`, size: "900px, 1200px 260px, 420px", pos: "right top, left bottom, 0 0", rep: "no-repeat, repeat-x, repeat" },
  // flores de cerejeira, pétalas caindo, corações e estrelinhas
  zerotwo: { img: svgUrl(320, 300, sakura(65, 60, 1.5, 0.15, 10) + sakura(230, 195, 1.1, 0.13, -20) + pinkPetal(200, 55, 0.9, 0.16, 40) + pinkPetal(95, 215, 0.8, 0.15, -60) + pinkPetal(280, 110, 0.6, 0.14, 120) + pinkPetal(25, 150, 0.6, 0.14, 200) + pinkPetal(150, 130, 0.5, 0.13, 80) + pinkHeart(150, 260, 0.7, 0.11, -10, "#ff4f7a") + sparkle(285, 30, 0.6, 0.15) + sparkle(40, 270, 0.5, 0.13) + sakura(300, 285, 0.6, 0.11, 30)), size: "320px", pos: "0 0", rep: "repeat" },
  // shuriken, kunai, lámen, folhas, pergaminho e espirais
  naruto: { img: svgUrl(360, 340, shuriken(70, 65, 1.3, 0.1, 15) + kunai(260, 80, 1.2, 0.1, 35) + ramen(180, 200, 1.3, 0.1) + leaf(40, 220, 1.1, 0.16, -30) + leaf(320, 230, 0.8, 0.14, 40) + scroll(300, 310, 1, 0.1, -12) + spiral(170, 60, 0.8, 0.08) + spiral(70, 310, 0.6, 0.07) + shuriken(320, 160, 0.6, 0.09, -10) + kunai(110, 140, 0.7, 0.08, -50) + leaf(220, 20, 0.6, 0.13, 10)), size: "360px", pos: "0 0", rep: "repeat" },
  // espaço: saturno, planetas, portal verde, disco voador e muitas estrelas
  rick: { img: svgUrl(360, 360, stars(360, 360, 60, 7) + saturn(85, 80, 1.4, 0.2) + portal(270, 215, 1.2, 0.3) + planet(280, 60, 1, 0.17) + planet(70, 285, 0.7, 0.15) + saucer(160, 300, 1.15, 0.18, -10) + saturn(300, 330, 0.55, 0.15, 20) + sparkle(185, 140, 0.7, 0.28) + sparkle(335, 130, 0.45, 0.24) + sparkle(30, 180, 0.5, 0.24) + planet(185, 30, 0.45, 0.18)), size: "360px", pos: "0 0", rep: "repeat" },
  // terra de Ooo: arco-íris, espada, balinhas, estrelas coloridas e nuvens
  aventura: { img: svgUrl(360, 340, cloud(65, 55, 1.5, 0.12) + rainbow(255, 100, 1.25, 0.3) + sword(85, 215, 1.15, 0.2, -28) + candy(210, 235, 1.15, 0.32, 20) + star5(175, 45, 0.95, 0.38) + star5(320, 260, 0.65, 0.34, "#ff7eb6") + star5(30, 315, 0.55, 0.32, "#7cd957") + star5(150, 150, 0.45, 0.3, "#4cc3ff") + cloud(280, 300, 0.95, 0.1) + candy(335, 25, 0.75, 0.28, -30) + sparkle(120, 110, 0.7, 0.22) + sparkle(250, 175, 0.5, 0.2) + rainbow(120, 330, 0.6, 0.24) + dot(300, 200, 2, 0.3) + dot(40, 120, 1.6, 0.26)), size: "360px", pos: "0 0", rep: "repeat" },
  // lírios-aranha, olho vermelho, tentáculos vermelhos, centopeia, café e gotas
  // mais branco: lírios brancos, centopeia e café em branco; o vermelho só no olho, num lírio e nas gotas
  tokyoghoul: { img: svgUrl(380, 360, redEye(90, 80, 1.3, 0.1) + lily(275, 90, 1.25, 0.18, 15, "#ffffff", "#ffffff") + tendril(10, 235, 1.3, 0.084, -12) + centipede(205, 265, 1, 0.132, -20) + coffee(320, 315, 1, 0.132) + drop(165, 175, 0.6, 0.08) + lily(95, 320, 0.7, 0.156, -20, "#ffffff", "#ffffff") + lily(190, 40, 0.55, 0.18, 40) + sparkle(320, 20, 0.6, 0.18) + sparkle(250, 190, 0.6, 0.18) + sparkle(40, 150, 0.45, 0.156)), size: "380px", pos: "0 0", rep: "repeat" },
};

const THEMES = ["preto", "rosa", "azul", "roxo", "vermelho", "cinza", "menta", "dourado", "oceano", "kitty", "aranha", "zerotwo", "naruto", "onepiece", "dexter", "rick", "aventura", "tokyoghoul", "macos", "terminal", "linux", "xp", "blocos", "recados"];
// temas completos: mudam o app inteiro (temas-completos.js + tema-*.css)
const FULL_THEMES = ["macos", "terminal", "linux", "xp", "blocos", "recados"];
const STYLES = ["solido", "translucido", "vidro", "glass", "acrilico", "neon"];
const LOOK_DEF = { theme: "rosa", style: "vidro", motion: true, leve: false, splash: true, blur: 6, dim: 45, pk: 100, pb: 100, fxCor: {}, de: "hypr" };
// as 3 cores de cada tema completo: [nome, cor de destaque, fundo]
const FX_CORES = {
  macos: [["Grafite", "#a1a1a6", "#2a2a2d"], ["Meia-noite", "#8fa4c4", "#1a2233"], ["Areia", "#c8b59b", "#2b2622"]],
  terminal: [["Clássico", "#16c60c", "#0c0c0c"], ["Âmbar", "#ffb224", "#100c06"], ["Gelo", "#88c0d0", "#0f151b"]],
  linux: [["Arch", "#1793d1", "#0e1521"], ["Ubuntu", "#e95420", "#2c001e"], ["Rosé", "#c4a7e7", "#191724"]],
  xp: [["Azul", "#0055eb", "#3a7ed6"], ["Oliva", "#8ba169", "#6f9a4b"], ["Prateado", "#c3c3d4", "#6b7d9c"]],
  blocos: [["Grama", "#6aab44", "#866043"], ["Caverna", "#3fc9c0", "#3d3d43"], ["Neve", "#7cc4f5", "#e6eef5"]],
  recados: [["Clássico", "#3b6cb4", "#d4dded"], ["Rosa", "#c0167a", "#f6d9e6"], ["Menta", "#2b8a6e", "#d3ece4"]],
};
let look = { ...LOOK_DEF };
try { look = { ...LOOK_DEF, ...JSON.parse(localStorage.getItem("look") || "{}") }; } catch {}
if (!THEMES.includes(look.theme)) look.theme = LOOK_DEF.theme;
if (!STYLES.includes(look.style)) look.style = LOOK_DEF.style;
if (!look.fxCor || typeof look.fxCor !== "object") look.fxCor = {};
if (look.de !== "gnome") look.de = "hypr";

// ícone de cada tema (aparece na abertura, na entrada, na barra do topo e no cartão
// do tema). Arquivo faltando = volta pra gatinha.
const THEME_PIC = {
  kitty: "kitty.png",
  rosa: "temas/rosa.png", azul: "temas/azul.png", roxo: "temas/roxo.png", dourado: "temas/dourado.png",
  aranha: "temas/aranha.png", zerotwo: "temas/zerotwo.png", naruto: "temas/naruto.png",
  rick: "temas/rick.png", aventura: "temas/aventura.png", tokyoghoul: "temas/tokyoghoul.png",
  vermelho: "temas/vermelho.png", onepiece: "temas/onepiece.png", dexter: "temas/dexter.png",
  preto: "temas/preto.png", cinza: "temas/cinza.png", menta: "temas/menta.png", oceano: "temas/oceano.png",
  macos: "temas/macos.png", terminal: "temas/terminal.png", linux: "temas/linux.png", xp: "temas/xp.png", blocos: "temas/blocos.png", recados: "temas/recados.png",
};
// temas completos: um ícone por cor (e, no Linux, por ambiente). Só letras minúsculas: o Rust só aceita isso.
const FX_ICONES = {
  macos: ["macos", "macosnoite", "macosareia"],
  terminal: ["terminal", "terminalambar", "terminalgelo"],
  linuxhypr: ["archazul", "archlaranja", "archrose"],
  linuxgnome: ["pinguimarch", "pinguimubuntu", "pinguimrose"],
  xp: ["xp", "xpoliva", "xpprata"],
  blocos: ["blocos", "blocoscaverna", "blocosneve"],
  recados: ["recados", "recadosrosa", "recadosmenta"],
};
Object.values(FX_ICONES).flat().forEach((k) => { THEME_PIC[k] = `temas/${k}.png`; });
function iconKey() {
  const t = look.theme;
  if (!FULL_THEMES.includes(t)) return t;
  const lista = FX_ICONES[t === "linux" ? `linux${look.de}` : t];
  return lista?.[Math.min(2, Math.max(0, look.fxCor?.[t] | 0))] || t;
}
const picFor = (t) => THEME_PIC[t] || "kitty.png";
function setPic(img, src) {
  if (!img || img.getAttribute("src") === src) return;
  img.onerror = () => { img.onerror = null; img.src = "kitty.png"; };
  img.src = src;
}
// cartões dos temas: o ícone entra no lugar do emoji
$$(".theme").forEach((t) => {
  if (!THEME_PIC[t.dataset.t]) return;
  const img = document.createElement("img");
  img.className = "tPic";
  img.alt = "";
  img.onerror = () => img.remove();
  img.src = THEME_PIC[t.dataset.t];
  img.onload = () => t.querySelector(".tPrev em")?.remove();
  t.querySelector(".tPrev").append(img);
});

function applyLook() {
  const root = document.documentElement;
  const ik = iconKey();
  const pic = picFor(ik);
  setPic(document.querySelector(".spPic img"), pic);
  setPic($$(".gatePic")[0], pic);
  setPic($$(".brandPic")[0], pic);
  setPic($$(".tbIcon")[0], THEME_PIC[ik] ? pic : "icon64.png");
  // ícone da barra de tarefas do Windows e do relógio
  if (ik !== state.iconTheme) {
    state.iconTheme = ik;
    invoke("set_theme_icon", { theme: ik }).catch((e) => console.warn("ícone:", e));
  }
  // troca tudo no mesmo quadro, sem transições pela metade
  root.classList.add("switching");
  root.dataset.theme = look.theme;
  root.classList.toggle("fullTheme", FULL_THEMES.includes(look.theme));
  const cor = Math.min(2, Math.max(0, look.fxCor[look.theme] | 0));
  root.dataset.cor = cor;
  root.dataset.de = look.de;
  // opções do tema completo (cores e, no Linux, o ambiente)
  const opts = $("fxOpts");
  if (opts) {
    opts.hidden = !FULL_THEMES.includes(look.theme);
    const lista = FX_CORES[look.theme];
    if (lista && opts.dataset.t !== look.theme) {
      opts.dataset.t = look.theme;
      $("fxCores").replaceChildren(...lista.map(([nome, a, b], i) => {
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = "fxCor"; btn.dataset.i = i;
        btn.style.setProperty("--ca", a); btn.style.setProperty("--cb", b);
        btn.innerHTML = "<i></i><b></b>";
        btn.querySelector("b").textContent = nome;
        btn.addEventListener("click", () => { look.fxCor = { ...look.fxCor, [look.theme]: i }; applyLook(); });
        return btn;
      }));
    }
    $$("#fxCores .fxCor").forEach((b) => b.classList.toggle("on", +b.dataset.i === cor));
    $("fxDeRow").hidden = look.theme !== "linux";
    $$("#fxDe button").forEach((b) => b.classList.toggle("on", b.dataset.de === look.de));
  }
  root.dataset.style = look.style;
  root.classList.toggle("leve", !!look.leve);
  root.classList.toggle("still", !look.motion || !!look.leve);
  const pat = PATTERNS[look.theme], el = $("pattern");
  el.style.backgroundImage = pat ? pat.img : "none";
  if (pat) Object.assign(el.style, { backgroundSize: pat.size, backgroundPosition: pat.pos, backgroundRepeat: pat.rep });
  root.style.setProperty("--bgBlur", `${look.blur}px`);
  root.style.setProperty("--bgDim", look.dim / 100);
  root.style.setProperty("--k", look.pk / 100);   // intensidade do estilo dos painéis
  root.style.setProperty("--kb", look.pb / 100);  // desfoque dos painéis
  $("pnK").value = look.pk; $("pnKV").textContent = `${look.pk}%`;
  $("pnB").value = look.pb; $("pnBV").textContent = `${look.pb}%`;
  $$(".theme").forEach((t) => t.classList.toggle("on", t.dataset.t === look.theme));
  $$(".style").forEach((t) => t.classList.toggle("on", t.dataset.s === look.style));
  $("lookMotion").checked = look.motion;
  $("lookLeve").checked = !!look.leve;
  $("lookSplash").checked = look.splash;
  $("bgBlur").value = look.blur; $("bgBlurV").textContent = look.blur;
  $("bgDim").value = look.dim; $("bgDimV").textContent = `${look.dim}%`;
  try { localStorage.setItem("look", JSON.stringify(look)); } catch {}
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("switching")));
}
$$(".theme").forEach((t) => t.addEventListener("click", () => { if (look.theme !== t.dataset.t) { look.theme = t.dataset.t; applyLook(); } }));
$$("#fxDe button").forEach((b) => b.addEventListener("click", () => { if (look.de !== b.dataset.de) { look.de = b.dataset.de; applyLook(); } }));
$$(".style").forEach((t) => t.addEventListener("click", () => { if (look.style !== t.dataset.s) { look.style = t.dataset.s; applyLook(); } }));
$("lookMotion").addEventListener("change", () => { look.motion = $("lookMotion").checked; applyLook(); });
$("lookLeve").addEventListener("change", () => { look.leve = $("lookLeve").checked; applyLook(); });
$("lookSplash").addEventListener("change", () => { look.splash = $("lookSplash").checked; applyLook(); });
$("bgBlur").addEventListener("input", () => { look.blur = +$("bgBlur").value; applyLook(); });
$("bgDim").addEventListener("input", () => { look.dim = +$("bgDim").value; applyLook(); });
$("pnK").addEventListener("input", () => { look.pk = +$("pnK").value; applyLook(); });
$("pnB").addEventListener("input", () => { look.pb = +$("pnB").value; applyLook(); });
$("lookReset").addEventListener("click", () => {
  Object.assign(look, { pk: LOOK_DEF.pk, pb: LOOK_DEF.pb, blur: LOOK_DEF.blur, dim: LOOK_DEF.dim });
  applyLook();
});
applyLook();

// ---------- imagem/GIF de fundo (guardada no IndexedDB, só neste PC) ----------
const bgDb = () => new Promise((ok, err) => {
  const r = indexedDB.open("tomalerda", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("fundo");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => err(r.error);
});
async function bgStore(mode, fn) {
  const db = await bgDb();
  return new Promise((ok, err) => {
    const tx = db.transaction("fundo", mode), req = fn(tx.objectStore("fundo"));
    tx.oncomplete = () => ok(req && req.result);
    tx.onerror = () => err(tx.error);
  });
}
let bgUrl = null;
function showBg(blob) {
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  bgUrl = blob ? URL.createObjectURL(blob) : null;
  const css = bgUrl ? `url("${bgUrl}")` : "";
  $("bgImg").style.backgroundImage = css;
  $("bgThumb").style.backgroundImage = css;
  $("bgThumb").classList.toggle("on", !!bgUrl);
  document.documentElement.classList.toggle("hasBg", !!bgUrl);
  $("bgRemove").disabled = !bgUrl;
}
$("bgChoose").addEventListener("click", () => $("bgFile").click());
$("bgFile").addEventListener("change", async () => {
  const file = $("bgFile").files[0];
  $("bgFile").value = "";
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return toast("Escolha uma imagem PNG, JPG, WEBP ou GIF.");
  if (file.size > 30 * 1024 * 1024) return toast("Arquivo grande demais — o limite é 30 MB.");
  try {
    await bgStore("readwrite", (s) => s.put(file, "img"));
    showBg(file);
    toast(file.type === "image/gif" ? "GIF de fundo aplicado!" : "Imagem de fundo aplicada!");
  } catch (e) {
    toast(`Não deu pra salvar a imagem: ${e}`);
  }
});
$("bgRemove").addEventListener("click", async () => {
  try { await bgStore("readwrite", (s) => s.delete("img")); } catch {}
  showBg(null);
  toast("Fundo removido.");
});
bgStore("readonly", (s) => s.get("img")).then((b) => showBg(b instanceof Blob ? b : null)).catch(() => showBg(null));

