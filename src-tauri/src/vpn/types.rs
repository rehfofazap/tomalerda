//! Tipos da aba VPN. Tudo que vai para a interface é serde.
//! A chave privada do WireGuard NUNCA aparece em nenhum destes tipos:
//! ela fica no Cofre de credenciais do Windows (ver `store.rs`).

use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
#[serde(rename_all = "lowercase")]
pub enum ConnStatus {
    #[default]
    Disconnected,
    Connecting,
    Connected,
    Error,
}

/// `Include`: só o que está na lista passa pela VPN.
/// `Exclude`: tudo passa pela VPN, menos o que está na lista.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
#[serde(rename_all = "lowercase")]
pub enum SplitMode {
    Include,
    #[default]
    Exclude,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum TargetKind {
    /// Programa (`chrome.exe`) ou caminho completo.
    App,
    /// Um IP só.
    Ip,
    /// Faixa de IPs (`10.0.0.0/8`).
    Cidr,
    /// Domínio: resolvido para IPs na hora de conectar.
    Domain,
}

fn yes() -> bool {
    true
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct SplitTarget {
    pub id: String,
    pub kind: TargetKind,
    pub value: String,
    #[serde(default = "yes")]
    pub enabled: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq)]
pub struct SplitConfig {
    #[serde(default)]
    pub mode: SplitMode,
    #[serde(default)]
    pub targets: Vec<SplitTarget>,
}

/// Servidor Proton vindo de um `.conf` importado.
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct VpnServer {
    pub id: String,
    pub name: String,
    /// Código do país (`CH`, `NL`…), em maiúsculas. `""` se não deu para saber.
    pub country: String,
    pub country_name: String,
    pub city: Option<String>,
    pub endpoint_ip: String,
    pub port: u16,
    pub public_key: String,
    pub free: bool,
    /// Perfil (chave + endereço) usado para este servidor.
    pub profile_id: String,
    /// Medido pelo app (ping até o servidor).
    #[serde(default)]
    pub latency_ms: Option<u32>,
    /// Carga do servidor: só existe se vier de uma fonte com API (ver `proton.rs`).
    #[serde(default)]
    pub load: Option<u8>,
}

/// Linha da lista de servidores (servidor + favorito).
#[derive(Serialize, Clone, Debug)]
pub struct ServerRow {
    #[serde(flatten)]
    pub server: VpnServer,
    pub favorite: bool,
}

/// Dados públicos de um perfil (sem a chave).
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ProfileMeta {
    pub id: String,
    pub address: String,
    pub dns: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct ServerQuery {
    pub search: String,
    pub country: Option<String>,
    pub favorites_only: bool,
    pub free_only: bool,
    pub max_latency: Option<u32>,
    pub max_load: Option<u8>,
    /// `latency` | `name` | `country`
    pub sort: String,
}

/// Tudo que a tela precisa saber da conexão, de uma vez só.
#[derive(Serialize, Clone, Debug, Default)]
pub struct VpnSnapshot {
    pub status: ConnStatus,
    pub server: Option<VpnServer>,
    pub since_secs: Option<u64>,
    /// IP público visto agora por este app.
    pub public_ip: Option<String>,
    /// IP público antes de conectar.
    pub original_ip: Option<String>,
    /// `true` quando o IP atual é diferente do original.
    pub masked: bool,
    /// `true` quando o WireSock confirmou o handshake do WireGuard.
    pub confirmed: bool,
    pub latency_ms: Option<u32>,
    pub rx_bps: Option<u64>,
    pub tx_bps: Option<u64>,
    pub rx_total: Option<u64>,
    pub tx_total: Option<u64>,
    pub error: Option<String>,
    pub log_tail: Vec<String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct WiresockInfo {
    pub installed: bool,
    pub path: Option<String>,
    pub elevated: bool,
}

#[derive(Serialize, Clone, Debug)]
pub struct SettingsView {
    pub split: SplitConfig,
    pub selected: Option<String>,
    pub profiles: Vec<ProfileMeta>,
    pub server_count: usize,
    pub countries: Vec<(String, String)>,
}

#[derive(Serialize, Clone, Debug)]
pub struct SplitReport {
    pub summary: Vec<String>,
    pub warnings: Vec<String>,
    pub preview: String,
}

#[derive(Serialize, Clone, Debug, Default)]
pub struct ImportReport {
    pub imported: usize,
    pub skipped: Vec<String>,
}
