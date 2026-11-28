// VPN: estado da aba. Um objeto só, com inscrição para mudanças.
// A tela lê daqui e escreve com `vpnStore.set(...)`; o serviço (servico.js) só entra em ações.

const vpnStore = (() => {
  /** @type {{
   *  info: WiresockInfo|null, snap: VpnSnapshot|null, settings: VpnSettings|null,
   *  servers: VpnServer[], query: ServerQuery, tab: string,
   *  split: SplitConfig, report: SplitReport|null, busy: Record<string, boolean>
   * }} */
  const s = {
    info: null,
    snap: null,
    settings: null,
    servers: [],
    query: { search: "", country: null, favorites_only: false, free_only: false, max_latency: null, max_load: null, sort: "latency" },
    tab: "servers",
    split: { mode: "exclude", targets: [] },
    report: null,
    busy: {},
  };
  const subs = new Set();
  return {
    get: () => s,
    set(patch) {
      Object.assign(s, patch);
      subs.forEach((f) => f(s));
    },
    /** marca uma ação como "em andamento" (desliga botões e mostra "…") */
    busy(key, on) {
      s.busy = { ...s.busy, [key]: on };
      subs.forEach((f) => f(s));
    },
    subscribe(f) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
})();
