// ================= API avulsa =================
async function api(method, path, body = null, token = state.token, bot = isBot()) {
  const [status, text] = await invoke("api_call", { token, isBot: bot, method, path, body });
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { status, ok: status >= 200 && status < 300, data };
}

// ================= hypesquad =================
const HOUSES = { 1: "Bravery", 2: "Brilliance", 3: "Balance" };
async function setHouse(n) {
  if (!hasToken() || needUser()) return;
  try {
    const r = n ? await api("POST", "/hypesquad/online", { house_id: n }) : await api("DELETE", "/hypesquad/online");
    if (!r.ok) throw r.data?.message || `HTTP ${r.status}`;
    $$(".house").forEach((h) => h.classList.toggle("on", +h.dataset.house === n));
    const msg = n ? `Agora você é da casa ${HOUSES[n]}.` : "Você saiu da HypeSquad.";
    $("houseMsg").textContent = msg;
    log(msg, "ok");
  } catch (e) {
    $("houseMsg").textContent = `Erro: ${e}`;
    log(`HypeSquad: ${e}`, "error");
  }
}
$$(".house").forEach((h) => h.addEventListener("click", () => setHouse(+h.dataset.house)));
$("houseRemove").addEventListener("click", () => setHouse(0));

