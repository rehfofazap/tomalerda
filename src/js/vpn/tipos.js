// VPN: formatos que o Rust (src-tauri/src/vpn/types.rs) manda e recebe.
// Só documentação (JSDoc): o editor usa isto para completar e avisar erro de campo.

/** @typedef {"disconnected"|"connecting"|"connected"|"error"} ConnStatus */
/** @typedef {"include"|"exclude"} SplitMode  include = só a lista passa pela VPN; exclude = tudo, menos a lista */
/** @typedef {"app"|"ip"|"cidr"|"domain"} TargetKind */

/** @typedef {{ id: string, kind: TargetKind, value: string, enabled: boolean }} SplitTarget */
/** @typedef {{ mode: SplitMode, targets: SplitTarget[] }} SplitConfig */

/**
 * @typedef {Object} VpnServer
 * @property {string} id
 * @property {string} name
 * @property {string} country         código ("NL")
 * @property {string} country_name
 * @property {string|null} city
 * @property {string} endpoint_ip
 * @property {number} port
 * @property {boolean} free
 * @property {number|null} latency_ms  ping medido neste PC
 * @property {number|null} load        só existe com fonte de API (não há no .conf)
 * @property {boolean} [favorite]      presente nas linhas da lista
 */

/** @typedef {{ id: string, address: string, dns: string|null }} ProfileMeta */

/**
 * @typedef {Object} ServerQuery
 * @property {string} search
 * @property {string|null} country
 * @property {boolean} favorites_only
 * @property {boolean} free_only
 * @property {number|null} max_latency
 * @property {number|null} max_load
 * @property {"latency"|"name"|"country"} sort
 */

/**
 * @typedef {Object} VpnSnapshot
 * @property {ConnStatus} status
 * @property {VpnServer|null} server
 * @property {number|null} since_secs
 * @property {string|null} public_ip
 * @property {string|null} original_ip
 * @property {boolean} masked        IP atual diferente do original
 * @property {boolean} confirmed     handshake confirmado pelo WireSock
 * @property {number|null} latency_ms
 * @property {number|null} rx_bps
 * @property {number|null} tx_bps
 * @property {string|null} error
 * @property {string[]} log_tail
 */

/** @typedef {{ installed: boolean, path: string|null, elevated: boolean }} WiresockInfo */
/** @typedef {{ split: SplitConfig, selected: string|null, profiles: ProfileMeta[], server_count: number, countries: [string,string][] }} VpnSettings */
/** @typedef {{ summary: string[], warnings: string[], preview: string }} SplitReport */
/** @typedef {{ imported: number, skipped: string[] }} ImportReport */
