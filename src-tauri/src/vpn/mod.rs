//! Aba VPN: WireSock (cliente WireGuard com split tunneling) + servidores da Proton.
//!
//! Camadas, de baixo para cima:
//! - `types`    formatos que atravessam para a interface;
//! - `split`    regras de split tunneling (validação e conversão);
//! - `proton`   leitura dos `.conf` da Proton e catálogo de servidores;
//! - `store`    configurações em disco e chave no Cofre do Windows;
//! - `net`      IP público e ping;
//! - `wiresock` geração do `.conf`, processo do túnel e estatísticas;
//! - este arquivo: comandos do Tauri e o estado em tempo real.

pub mod net;
pub mod proton;
pub mod split;
pub mod store;
pub mod types;
pub mod warp;
pub mod wiresock;

use std::collections::BTreeMap;
use std::net::{IpAddr, ToSocketAddrs};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};
use types::*;
use wiresock::Polled;

const LOG_TAIL: usize = 30;
const ADMIN_MSG: &str = "O WireSock precisa de administrador. Use \"Reabrir como administrador\".";

#[derive(Default)]
pub struct VpnRuntime {
    inner: Mutex<Inner>,
}

#[derive(Default)]
struct Inner {
    runner: Option<wiresock::Runner>,
    status: ConnStatus,
    server: Option<VpnServer>,
    error: Option<String>,
    confirmed: bool,
    original_ip: Option<String>,
    public_ip: Option<String>,
    ip_at: Option<Instant>,
    latency: Option<u32>,
    lat_at: Option<Instant>,
    counters: Option<(u64, u64)>,
    prev: Option<(Instant, u64, u64)>,
    rates: Option<(u64, u64)>,
    stats_at: Option<Instant>,
    last_log: Vec<String>,
}

impl VpnRuntime {
    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }
}

fn due(t: Option<Instant>, secs: u64) -> bool {
    t.is_none_or(|t| t.elapsed() >= Duration::from_secs(secs))
}

/// Fecha o túnel ao sair do app.
pub fn shutdown(app: &AppHandle) {
    if let Some(rt) = app.try_state::<VpnRuntime>() {
        let runner = rt.lock().runner.take();
        drop(runner);
    }
}

// ---------------------------------------------------------------------------
// Instalação e configurações
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn vpn_info() -> WiresockInfo {
    let eng = wiresock::locate();
    // `elevated` = "pode rodar": o Secure Connect usa um serviço e não pede administrador
    let elevated = eng.as_ref().is_none_or(|e| !e.needs_admin()) || wiresock::is_elevated();
    WiresockInfo { installed: eng.is_some(), path: eng.map(|e| e.path.display().to_string()), elevated }
}

#[tauri::command]
pub fn vpn_open_wiresock_site() {
    crate::abrir_no_navegador("https://www.wiresock.net/");
}

/// Página da conta Proton onde se baixam os `.conf` do WireGuard (para ter outros países).
#[tauri::command]
pub fn vpn_open_proton_site() {
    crate::abrir_no_navegador("https://account.protonvpn.com/downloads#wireguard-configuration");
}

/// Reabre o app como administrador (o WireSock exige). O PowerShell espera o app
/// atual fechar, por causa da trava de instância única.
#[tauri::command]
pub fn vpn_restart_elevated(app: AppHandle) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let ps = format!(
        "Start-Sleep -Seconds 2; Start-Process -FilePath '{}' -Verb RunAs",
        exe.display().to_string().replace('\'', "''")
    );
    net::quiet(std::process::Command::new("powershell").args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps]))
        .spawn()
        .map_err(|e| format!("Não consegui reabrir como administrador: {e}"))?;
    shutdown(&app);
    app.exit(0);
    Ok(())
}

fn countries_of(servers: &[VpnServer]) -> Vec<(String, String)> {
    let map: BTreeMap<&str, &str> = servers
        .iter()
        .filter(|s| !s.country.is_empty())
        .map(|s| (s.country.as_str(), s.country_name.as_str()))
        .collect();
    map.into_iter().map(|(c, n)| (c.to_string(), n.to_string())).collect()
}

#[tauri::command]
pub fn vpn_settings(app: AppHandle) -> SettingsView {
    let st = store::load(&app);
    SettingsView {
        countries: countries_of(&st.servers),
        server_count: st.servers.len(),
        split: st.split,
        selected: st.selected,
        profiles: st.profiles,
    }
}

// ---------------------------------------------------------------------------
// Servidores
// ---------------------------------------------------------------------------

pub fn filter_servers(servers: &[VpnServer], favorites: &[String], q: &ServerQuery) -> Vec<ServerRow> {
    let needle = q.search.trim().to_lowercase();
    let mut rows: Vec<ServerRow> = servers
        .iter()
        .filter(|s| {
            let text_ok = needle.is_empty()
                || s.name.to_lowercase().contains(&needle)
                || s.country.to_lowercase().contains(&needle)
                || s.country_name.to_lowercase().contains(&needle)
                || s.city.as_deref().is_some_and(|c| c.to_lowercase().contains(&needle));
            text_ok
                && q.country.as_deref().is_none_or(|c| c.is_empty() || s.country.eq_ignore_ascii_case(c))
                && (!q.free_only || s.free)
                && (!q.favorites_only || favorites.contains(&s.id))
                && q.max_latency.is_none_or(|m| s.latency_ms.is_some_and(|l| l <= m))
                && q.max_load.is_none_or(|m| s.load.is_some_and(|l| l <= m))
        })
        .map(|s| ServerRow { server: s.clone(), favorite: favorites.contains(&s.id) })
        .collect();
    match q.sort.as_str() {
        "name" => rows.sort_by_key(|r| r.server.name.to_lowercase()),
        "country" => rows.sort_by_key(|r| (r.server.country_name.clone(), r.server.name.to_lowercase())),
        _ => rows.sort_by_key(|r| (r.server.latency_ms.is_none(), r.server.latency_ms, r.server.name.to_lowercase())),
    }
    rows
}

#[tauri::command]
pub fn vpn_servers(app: AppHandle, query: ServerQuery) -> Vec<ServerRow> {
    let st = store::load(&app);
    filter_servers(&st.servers, &st.favorites, &query)
}

fn import_one(st: &mut store::Settings, text: &str, file_name: &str) -> Result<(), String> {
    let parsed = proton::parse_conf(text)?;
    let (mut server, profile) = proton::build(&parsed, file_name);
    store::save_key(&profile.id, &parsed.private_key)?;
    if !st.profiles.iter().any(|p| p.id == profile.id) {
        st.profiles.push(profile);
    }
    match st.servers.iter_mut().find(|s| s.id == server.id) {
        Some(old) => {
            server.latency_ms = old.latency_ms;
            *old = server;
        }
        None => st.servers.push(server),
    }
    Ok(())
}

fn finish_import(st: &mut store::Settings) {
    if st.selected.is_none() {
        st.selected = st.servers.first().map(|s| s.id.clone());
    }
}

/// Importa vários `.conf` de uma vez (escolhidos no seletor de arquivos).
#[tauri::command]
pub fn vpn_import_files(app: AppHandle, paths: Vec<String>) -> Result<ImportReport, String> {
    if paths.len() > 500 {
        return Err("Escolha no máximo 500 arquivos por vez.".into());
    }
    // ler e resolver endpoints antes de travar o arquivo de configurações
    let mut items: Vec<(String, Result<String, String>)> = Vec::new();
    for p in &paths {
        let path = std::path::Path::new(p);
        let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let ext = path.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        match ext.as_str() {
            "zip" => match read_zip(path) {
                Ok(list) if list.is_empty() => items.push((name, Err("o .zip não tem nenhum .conf".into()))),
                Ok(list) => items.extend(list),
                Err(e) => items.push((name, Err(e))),
            },
            "conf" | "txt" => items.push((name, read_conf_file(path))),
            _ => items.push((name, Err("não é um arquivo .conf (nem .zip com .conf)".into()))),
        }
    }
    let items: Vec<(String, Result<String, String>)> =
        items.into_iter().map(|(n, r)| (n, r.and_then(|t| proton::resolve_endpoint(&t)))).collect();
    let mut report = ImportReport::default();
    store::update(&app, |st| {
        for (name, res) in items {
            match res.and_then(|t| import_one(st, &t, &name)) {
                Ok(()) => report.imported += 1,
                Err(e) => report.skipped.push(format!("{name}: {e}")),
            }
        }
        finish_import(st);
        Ok(())
    })?;
    Ok(report)
}

fn read_conf_file(path: &std::path::Path) -> Result<String, String> {
    match std::fs::metadata(path) {
        Ok(m) if m.is_file() && m.len() as usize <= proton::MAX_CONF_BYTES => {
            std::fs::read(path).map_err(|e| e.to_string()).and_then(|b| proton::text_from_bytes(&b))
        }
        Ok(_) => Err("arquivo grande demais para ser um .conf".into()),
        Err(e) => Err(e.to_string()),
    }
}

/// Todos os `.conf` de dentro de um `.zip` (ex.: vários servidores baixados juntos).
fn read_zip(path: &std::path::Path) -> Result<Vec<(String, Result<String, String>)>, String> {
    let f = std::fs::File::open(path).map_err(|e| format!("não consegui abrir: {e}"))?;
    let mut zip = zip::ZipArchive::new(f).map_err(|e| format!("não parece um .zip válido: {e}"))?;
    let mut out = Vec::new();
    for i in 0..zip.len().min(500) {
        let Ok(mut entry) = zip.by_index(i) else { continue };
        let Ok(full) = entry.name().map(|n| n.to_string()) else { continue };
        if entry.is_dir() || !full.to_ascii_lowercase().ends_with(".conf") {
            continue;
        }
        let name = full.rsplit(['/', '\\']).next().unwrap_or(&full).to_string();
        if entry.size() as usize > proton::MAX_CONF_BYTES {
            out.push((name, Err("arquivo grande demais para ser um .conf".into())));
            continue;
        }
        let mut bytes = Vec::new();
        let res = std::io::Read::read_to_end(&mut entry, &mut bytes).map_err(|e| e.to_string()).and_then(|_| proton::text_from_bytes(&bytes));
        out.push((name, res));
    }
    Ok(out)
}

/// Importa um `.conf` colado como texto.
#[tauri::command]
pub fn vpn_import_text(app: AppHandle, text: String, name: String) -> Result<ImportReport, String> {
    let text = proton::resolve_endpoint(&text)?;
    store::update(&app, |st| {
        import_one(st, &text, if name.trim().is_empty() { "servidor" } else { &name })?;
        finish_import(st);
        Ok(())
    })?;
    Ok(ImportReport { imported: 1, skipped: vec![] })
}

/// Cloudflare WARP grátis, sem conta: registra este PC e entra na lista como "Cloudflare WARP".
/// Chamar de novo troca o registro antigo por um novo.
#[tauri::command]
pub async fn vpn_warp_setup(app: AppHandle) -> Result<String, String> {
    let conf = warp::register().await?;
    let parsed = proton::parse_conf(&conf)?;
    let (mut server, profile) = proton::build(&parsed, "Cloudflare WARP");
    server.name = "Cloudflare WARP".into();
    server.free = true;
    store::save_key(&profile.id, &parsed.private_key)?;
    let id = server.id.clone();
    store::update(&app, |st| {
        // um WARP só: o registro anterior (e a chave dele) sai
        let old: Vec<String> = st.servers.iter().filter(|s| s.name == "Cloudflare WARP" && s.id != id).map(|s| s.profile_id.clone()).collect();
        st.servers.retain(|s| !(s.name == "Cloudflare WARP" && s.id != id));
        for pid in old.iter().filter(|p| **p != profile.id) {
            if !st.servers.iter().any(|s| &s.profile_id == pid) {
                st.profiles.retain(|p| &p.id != pid);
                store::delete_key(pid);
            }
        }
        if !st.profiles.iter().any(|p| p.id == profile.id) {
            st.profiles.push(profile);
        }
        st.servers.retain(|s| s.id != id);
        st.servers.insert(0, server);
        st.selected = Some(id.clone());
        Ok(())
    })?;
    Ok(id)
}

fn is_busy(rt: &VpnRuntime) -> bool {
    rt.lock().runner.is_some()
}

#[tauri::command]
pub fn vpn_remove_server(app: AppHandle, rt: State<'_, VpnRuntime>, id: String) -> Result<(), String> {
    if is_busy(&rt) {
        return Err("Desconecte antes de remover servidores.".into());
    }
    store::update(&app, |st| {
        st.servers.retain(|s| s.id != id);
        st.favorites.retain(|f| *f != id);
        if st.selected.as_deref() == Some(id.as_str()) {
            st.selected = None;
        }
        let used: Vec<String> = st.servers.iter().map(|s| s.profile_id.clone()).collect();
        st.profiles.retain(|p| {
            let keep = used.contains(&p.id);
            if !keep {
                store::delete_key(&p.id);
            }
            keep
        });
        Ok(())
    })
}

/// Remove um perfil (a chave sai do Cofre) e os servidores que dependem dele.
#[tauri::command]
pub fn vpn_remove_profile(app: AppHandle, rt: State<'_, VpnRuntime>, id: String) -> Result<(), String> {
    if is_busy(&rt) {
        return Err("Desconecte antes de remover o perfil.".into());
    }
    store::update(&app, |st| {
        let gone: Vec<String> = st.servers.iter().filter(|s| s.profile_id == id).map(|s| s.id.clone()).collect();
        st.servers.retain(|s| s.profile_id != id);
        st.favorites.retain(|f| !gone.contains(f));
        if st.selected.as_ref().is_some_and(|s| gone.contains(s)) {
            st.selected = None;
        }
        st.profiles.retain(|p| p.id != id);
        store::delete_key(&id);
        Ok(())
    })
}

#[tauri::command]
pub fn vpn_set_favorite(app: AppHandle, id: String, on: bool) -> Result<(), String> {
    store::update(&app, |st| {
        st.favorites.retain(|f| *f != id);
        if on && st.servers.iter().any(|s| s.id == id) {
            st.favorites.push(id.clone());
        }
        Ok(())
    })
}

#[tauri::command]
pub fn vpn_select(app: AppHandle, id: String) -> Result<(), String> {
    store::update(&app, |st| {
        if !st.servers.iter().any(|s| s.id == id) {
            return Err("Servidor não encontrado.".into());
        }
        st.selected = Some(id.clone());
        Ok(())
    })
}

/// Mede o ping de vários servidores ao mesmo tempo e guarda o resultado.
async fn probe(app: &AppHandle, ids: Option<Vec<String>>) -> Result<usize, String> {
    let targets: Vec<(String, String)> = store::load(app)
        .servers
        .iter()
        .filter(|s| ids.as_ref().is_none_or(|v| v.contains(&s.id)))
        .take(500)
        .map(|s| (s.id.clone(), s.endpoint_ip.clone()))
        .collect();
    let results = tauri::async_runtime::spawn_blocking(move || {
        let mut out: Vec<(String, Option<u32>)> = Vec::new();
        for chunk in targets.chunks(24) {
            let part: Vec<(String, Option<u32>)> = std::thread::scope(|sc| {
                let hs: Vec<_> = chunk.iter().map(|(id, ip)| sc.spawn(move || (id.clone(), net::ping_ms(ip)))).collect();
                hs.into_iter().filter_map(|h| h.join().ok()).collect()
            });
            out.extend(part);
        }
        out
    })
    .await
    .map_err(|e| e.to_string())?;
    let n = results.len();
    store::update(app, |st| {
        for (id, ms) in results {
            if let Some(s) = st.servers.iter_mut().find(|s| s.id == id) {
                s.latency_ms = ms;
            }
        }
        Ok(())
    })?;
    Ok(n)
}

#[tauri::command]
pub async fn vpn_probe(app: AppHandle, ids: Option<Vec<String>>) -> Result<usize, String> {
    probe(&app, ids).await
}

/// Escolhe o servidor de menor ping (opcionalmente dentro de um país).
#[tauri::command]
pub async fn vpn_fastest(app: AppHandle, country: Option<String>) -> Result<String, String> {
    let pick = |st: &store::Settings| -> Vec<VpnServer> {
        st.servers
            .iter()
            .filter(|s| country.as_deref().is_none_or(|c| c.is_empty() || s.country.eq_ignore_ascii_case(c)))
            .cloned()
            .collect()
    };
    let cands = pick(&store::load(&app));
    if cands.is_empty() {
        return Err("Nenhum servidor importado para escolher.".into());
    }
    // mede os que ainda não têm ping (até 60, para não demorar)
    let unknown: Vec<String> = cands.iter().filter(|s| s.latency_ms.is_none()).take(60).map(|s| s.id.clone()).collect();
    if !unknown.is_empty() || cands.iter().all(|s| s.latency_ms.is_none()) {
        probe(&app, Some(cands.iter().take(60).map(|s| s.id.clone()).collect())).await?;
    }
    pick(&store::load(&app))
        .into_iter()
        .filter_map(|s| s.latency_ms.map(|l| (l, s.id)))
        .min()
        .map(|(_, id)| id)
        .ok_or_else(|| "Nenhum servidor respondeu ao ping.".into())
}

// ---------------------------------------------------------------------------
// Split tunneling
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn vpn_validate_target(kind: TargetKind, value: String) -> Result<String, String> {
    split::normalize(kind, &value)
}

fn resolve_dns(host: &str) -> Vec<IpAddr> {
    let mut v: Vec<IpAddr> = (host, 0u16).to_socket_addrs().map(|it| it.map(|a| a.ip()).collect()).unwrap_or_default();
    v.sort();
    v.dedup();
    v
}

/// Prévia do `.conf` com as regras atuais (sem rede: domínios só entram ao conectar).
fn report_for(st: &store::Settings) -> SplitReport {
    let server = st
        .selected
        .as_ref()
        .and_then(|id| st.servers.iter().find(|s| &s.id == id))
        .or(st.servers.first())
        .cloned()
        .unwrap_or_else(|| VpnServer {
            id: String::new(), name: "(escolha um servidor)".into(), country: String::new(), country_name: String::new(),
            city: None, endpoint_ip: "0.0.0.0".into(), port: 51820, public_key: "(do servidor escolhido)".into(),
            free: false, profile_id: String::new(), latency_ms: None, load: None,
        });
    let profile = st.profiles.iter().find(|p| p.id == server.profile_id).cloned().unwrap_or(ProfileMeta {
        id: String::new(), address: "(do seu perfil)".into(), dns: None,
    });
    let summary = split::summary(&st.split);
    let ipv6 = profile.address.contains(':');
    match split::render(&st.split, ipv6, &|_| vec![]) {
        Ok(r) => {
            let mut warnings = r.warnings.clone();
            if st.split.targets.iter().any(|t| t.enabled && t.kind == TargetKind::Domain) {
                warnings.push("Domínios viram IPs na hora de conectar; se o site mudar de IP, reconecte.".into());
            }
            SplitReport { summary, warnings, preview: wiresock::render_config("", &profile, &server, &r, true) }
        }
        Err(e) => SplitReport { summary, warnings: vec![e], preview: String::new() },
    }
}

#[tauri::command]
pub fn vpn_split_report(app: AppHandle) -> SplitReport {
    report_for(&store::load(&app))
}

/// Valida, normaliza e salva as regras. Devolve as regras ativas e a prévia.
#[tauri::command]
pub fn vpn_save_split(app: AppHandle, split: SplitConfig) -> Result<SplitReport, String> {
    let clean = split::validate_all(&split)?;
    let st = store::update(&app, |st| {
        st.split = clean.clone();
        Ok(st.clone())
    })?;
    Ok(report_for(&st))
}

// ---------------------------------------------------------------------------
// Conexão
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn vpn_connect(app: AppHandle, rt: State<'_, VpnRuntime>, server_id: Option<String>) -> Result<(), String> {
    let exe = wiresock::locate().ok_or("WireSock não encontrado. Instale o WireSock Secure Connect (wiresock.net).")?;
    if exe.needs_admin() && !wiresock::is_elevated() {
        return Err(ADMIN_MSG.into());
    }
    if is_busy(&rt) {
        return Err("Já existe um túnel ativo.".into());
    }
    let st = store::load(&app);
    let id = server_id.or(st.selected.clone()).ok_or("Escolha um servidor primeiro.")?;
    let server = st.servers.iter().find(|s| s.id == id).cloned().ok_or("Servidor não encontrado.")?;
    let profile = st.profiles.iter().find(|p| p.id == server.profile_id).cloned().ok_or("Perfil do servidor não encontrado.")?;
    let key = store::load_key(&profile.id)?;
    let ipv6 = profile.address.contains(':');
    let split_cfg = st.split.clone();
    let rendered = tauri::async_runtime::spawn_blocking(move || split::render(&split_cfg, ipv6, &resolve_dns))
        .await
        .map_err(|e| e.to_string())??;
    let conf = wiresock::render_config(&key, &profile, &server, &rendered, false);
    let before = net::public_ip().await.ok();
    let dir = store::dir(&app)?;
    let runner = tauri::async_runtime::spawn_blocking(move || wiresock::start(&exe, &dir, &conf)).await.map_err(|e| e.to_string())??;
    store::update(&app, |s| {
        s.selected = Some(id.clone());
        Ok(())
    })?;
    let mut g = rt.lock();
    g.runner = Some(runner);
    g.status = ConnStatus::Connecting;
    g.server = Some(server);
    g.error = None;
    g.confirmed = false;
    g.original_ip = before.or_else(|| g.public_ip.clone()).or_else(|| g.original_ip.clone());
    g.ip_at = None;
    g.latency = None;
    g.lat_at = None;
    g.counters = None;
    g.prev = None;
    g.rates = None;
    g.stats_at = None;
    g.last_log.clear();
    Ok(())
}

#[tauri::command]
pub async fn vpn_disconnect(rt: State<'_, VpnRuntime>) -> Result<(), String> {
    let runner = {
        let mut g = rt.lock();
        let r = g.runner.take();
        g.status = ConnStatus::Disconnected;
        g.error = None;
        g.confirmed = false;
        g.server = None;
        g.latency = None;
        g.counters = None;
        g.prev = None;
        g.rates = None;
        g.ip_at = None;
        r
    };
    // o Drop derruba o túnel e apaga a chave (no Secure Connect isso chama o cli, então fora da thread da tela)
    let _ = tauri::async_runtime::spawn_blocking(move || drop(runner)).await;
    Ok(())
}

/// Estado em tempo real. A tela chama a cada ~1,5 s com a aba aberta.
#[tauri::command]
pub async fn vpn_snapshot(rt: State<'_, VpnRuntime>) -> Result<VpnSnapshot, String> {
    // 1) olhar o processo e decidir o que precisa ser medido
    let (do_ip, do_lat, do_stats, target) = {
        let mut g = rt.lock();
        let polled = g.runner.as_mut().map(|r| (r.poll(), r.started, r.tail(LOG_TAIL)));
        if let Some((p, started, tail)) = polled {
            match p {
                Polled::Exited { code } => {
                    g.runner = None;
                    g.status = if code == Some(0) { ConnStatus::Disconnected } else { ConnStatus::Error };
                    g.error = (code != Some(0)).then(|| wiresock::explain_exit(code, &tail));
                    g.last_log = tail;
                    g.latency = None;
                    g.counters = None;
                    g.prev = None;
                    g.rates = None;
                }
                Polled::Running { confirmed } => {
                    g.confirmed |= confirmed;
                    if g.status == ConnStatus::Connecting && (g.confirmed || started.elapsed() >= Duration::from_secs(10)) {
                        g.status = ConnStatus::Connected;
                    }
                    g.last_log = tail;
                }
            }
        }
        let live = g.runner.is_some();
        let connected = g.status == ConnStatus::Connected;
        (
            due(g.ip_at, if connected { 30 } else { 60 }),
            live && due(g.lat_at, 5),
            connected && due(g.stats_at, 2),
            g.server.as_ref().map(|s| s.endpoint_ip.clone()),
        )
    };

    // 2) medir sem segurar o cadeado
    let ip = if do_ip { net::public_ip().await.ok() } else { None };
    let lat = match (do_lat, target) {
        (true, Some(t)) => tauri::async_runtime::spawn_blocking(move || net::ping_ms(&t)).await.ok().flatten(),
        _ => None,
    };
    let counters = if do_stats { tauri::async_runtime::spawn_blocking(wiresock::adapter_counters).await.ok().flatten() } else { None };

    // 3) guardar e montar a resposta
    let mut g = rt.lock();
    let now = Instant::now();
    if do_ip {
        g.ip_at = Some(now);
        if let Some(ip) = ip {
            if g.runner.is_none() {
                g.original_ip = Some(ip.clone());
            }
            g.public_ip = Some(ip);
        }
    }
    if do_lat {
        g.lat_at = Some(now);
        g.latency = lat;
    }
    if do_stats {
        g.stats_at = Some(now);
        if let Some((rx, tx)) = counters {
            if let Some((t, prx, ptx)) = g.prev {
                let dt = t.elapsed().as_secs_f64().max(0.001);
                g.rates = Some(((rx.saturating_sub(prx) as f64 / dt) as u64, (tx.saturating_sub(ptx) as f64 / dt) as u64));
            }
            g.prev = Some((now, rx, tx));
            g.counters = Some((rx, tx));
        }
    }
    let live = g.runner.is_some();
    let masked = live
        && g.status == ConnStatus::Connected
        && matches!((&g.public_ip, &g.original_ip), (Some(a), Some(b)) if a != b);
    Ok(VpnSnapshot {
        status: g.status,
        server: g.server.clone(),
        since_secs: g.runner.as_ref().map(|r| r.started.elapsed().as_secs()),
        public_ip: g.public_ip.clone(),
        original_ip: g.original_ip.clone(),
        masked,
        confirmed: g.confirmed,
        latency_ms: g.latency,
        rx_bps: g.rates.map(|r| r.0),
        tx_bps: g.rates.map(|r| r.1),
        rx_total: g.counters.map(|c| c.0),
        tx_total: g.counters.map(|c| c.1),
        error: g.error.clone(),
        log_tail: g.last_log.clone(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn srv(id: &str, name: &str, cc: &str, ms: Option<u32>, free: bool) -> VpnServer {
        VpnServer {
            id: id.into(), name: name.into(), country: cc.into(), country_name: proton::country_name(cc).into(), city: None,
            endpoint_ip: "1.1.1.1".into(), port: 51820, public_key: "k".into(), free, profile_id: "p".into(), latency_ms: ms, load: None,
        }
    }

    #[test]
    fn filters_and_sorts() {
        let all = vec![
            srv("a", "NL-2", "NL", Some(40), false),
            srv("b", "US-FREE#1", "US", Some(120), true),
            srv("c", "NL-1", "NL", None, false),
            srv("d", "CH-9", "CH", Some(25), false),
        ];
        let favs = vec!["b".to_string()];
        let by_ping = filter_servers(&all, &favs, &ServerQuery::default());
        assert_eq!(by_ping.iter().map(|r| r.server.id.as_str()).collect::<Vec<_>>(), ["d", "a", "b", "c"]);
        let nl = filter_servers(&all, &favs, &ServerQuery { country: Some("nl".into()), ..Default::default() });
        assert_eq!(nl.len(), 2);
        let fav = filter_servers(&all, &favs, &ServerQuery { favorites_only: true, ..Default::default() });
        assert!(fav.len() == 1 && fav[0].favorite);
        let free = filter_servers(&all, &favs, &ServerQuery { free_only: true, ..Default::default() });
        assert_eq!(free[0].server.id, "b");
        let fast = filter_servers(&all, &favs, &ServerQuery { max_latency: Some(50), ..Default::default() });
        assert_eq!(fast.len(), 2);
        let text = filter_servers(&all, &favs, &ServerQuery { search: "suíça".into(), ..Default::default() });
        assert_eq!(text[0].server.id, "d");
    }

    #[test]
    fn preview_never_shows_the_key() {
        let st = store::Settings {
            split: SplitConfig { mode: SplitMode::Exclude, targets: vec![] },
            ..Default::default()
        };
        let r = report_for(&st);
        assert!(r.preview.contains("AllowedIPs = 0.0.0.0/0"));
        assert!(!r.warnings.is_empty());
    }
}
