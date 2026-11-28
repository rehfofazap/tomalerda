//! Onde a VPN guarda as coisas:
//! - configurações e lista de servidores: `vpn/settings.json` na pasta de dados do app (sem segredo);
//! - chave privada do WireGuard: Cofre de credenciais do Windows, uma entrada por perfil.

use super::types::{ProfileMeta, SplitConfig, VpnServer};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

static COUNTER: AtomicU64 = AtomicU64::new(0);

/// ID curto e único para alvos do split tunneling.
pub fn new_id() -> String {
    let n = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    format!("{:x}{:x}", n & 0xffff_ffff_ffff, COUNTER.fetch_add(1, Ordering::Relaxed))
}

#[derive(Serialize, Deserialize, Default, Clone)]
#[serde(default)]
pub struct Settings {
    pub split: SplitConfig,
    pub favorites: Vec<String>,
    pub selected: Option<String>,
    pub servers: Vec<VpnServer>,
    pub profiles: Vec<ProfileMeta>,
}

pub fn dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("vpn");
    std::fs::create_dir_all(&d).map_err(|e| format!("Não consegui criar a pasta da VPN: {e}"))?;
    Ok(d)
}

/// Lê as configurações. Arquivo ausente ou estragado vira configuração vazia.
pub fn load(app: &AppHandle) -> Settings {
    dir(app)
        .ok()
        .and_then(|d| std::fs::read_to_string(d.join("settings.json")).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

/// Grava sem deixar o arquivo pela metade: escreve num temporário e troca.
pub fn save(app: &AppHandle, s: &Settings) -> Result<(), String> {
    let d = dir(app)?;
    let tmp = d.join("settings.json.tmp");
    let json = serde_json::to_string_pretty(s).map_err(|e| e.to_string())?;
    std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, d.join("settings.json")).map_err(|e| e.to_string())
}

static LOCK: Mutex<()> = Mutex::new(());

/// Lê, altera e grava de uma vez, com um cadeado: ações simultâneas não se perdem.
/// Se `f` der erro, nada é gravado.
pub fn update<T>(app: &AppHandle, f: impl FnOnce(&mut Settings) -> Result<T, String>) -> Result<T, String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut s = load(app);
    let out = f(&mut s)?;
    save(app, &s)?;
    Ok(out)
}

fn key_entry(profile_id: &str) -> Result<keyring::Entry, String> {
    if profile_id.is_empty() || profile_id.len() > 24 || !profile_id.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err("Perfil inválido.".into());
    }
    keyring::Entry::new("tomalerda", &format!("vpn-key:{profile_id}")).map_err(|e| e.to_string())
}

pub fn save_key(profile_id: &str, key: &str) -> Result<(), String> {
    key_entry(profile_id)?.set_password(key).map_err(|e| format!("Não consegui guardar a chave no Cofre do Windows: {e}"))
}

pub fn load_key(profile_id: &str) -> Result<String, String> {
    key_entry(profile_id)?
        .get_password()
        .map_err(|_| "A chave deste perfil não está no Cofre do Windows. Importe o .conf de novo.".into())
}

pub fn delete_key(profile_id: &str) {
    if let Ok(e) = key_entry(profile_id) {
        let _ = e.delete_credential();
    }
}
