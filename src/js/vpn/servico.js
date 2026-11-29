// VPN: camada de serviço. É o ÚNICO lugar da interface que fala com o Rust.
// A tela (ui.js) e o estado (estado.js) nunca chamam `invoke` direto.
// Trocar o engine (ex.: outro cliente WireGuard) é mexer só aqui e no Rust.

const VpnService = {
  /** @returns {Promise<WiresockInfo>} */
  info: () => invoke("vpn_info"),
  openWiresockSite: () => invoke("vpn_open_wiresock_site"),
  openProtonSite: () => invoke("vpn_open_proton_site"),
  restartElevated: () => invoke("vpn_restart_elevated"),

  /** @returns {Promise<VpnSettings>} */
  settings: () => invoke("vpn_settings"),
  /** @param {ServerQuery} query @returns {Promise<VpnServer[]>} */
  servers: (query) => invoke("vpn_servers", { query }),

  /** @param {string[]} paths @returns {Promise<ImportReport>} */
  importFiles: (paths) => invoke("vpn_import_files", { paths }),
  /** @returns {Promise<ImportReport>} */
  importText: (text, name) => invoke("vpn_import_text", { text, name }),
  /** Cloudflare WARP grátis, sem conta. @returns {Promise<string>} id do servidor */
  warpSetup: () => invoke("vpn_warp_setup"),
  removeServer: (id) => invoke("vpn_remove_server", { id }),
  removeProfile: (id) => invoke("vpn_remove_profile", { id }),
  setFavorite: (id, on) => invoke("vpn_set_favorite", { id, on }),
  select: (id) => invoke("vpn_select", { id }),
  /** mede o ping de todos (ou de `ids`) */
  probe: (ids = null) => invoke("vpn_probe", { ids }),
  /** @returns {Promise<string>} id do servidor de menor ping */
  fastest: (country = null) => invoke("vpn_fastest", { country }),

  /** @param {TargetKind} kind @returns {Promise<string>} valor normalizado, ou erro em texto */
  validateTarget: (kind, value) => invoke("vpn_validate_target", { kind, value }),
  /** @returns {Promise<SplitReport>} */
  splitReport: () => invoke("vpn_split_report"),
  /** @param {SplitConfig} split @returns {Promise<SplitReport>} */
  saveSplit: (split) => invoke("vpn_save_split", { split }),

  connect: (serverId = null) => invoke("vpn_connect", { serverId }),
  disconnect: () => invoke("vpn_disconnect"),
  /** @returns {Promise<VpnSnapshot>} */
  snapshot: () => invoke("vpn_snapshot"),
};
