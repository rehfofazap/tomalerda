//! Integração com o WireSock (cliente WireGuard com split tunneling).
//!
//! O app NÃO traz o WireSock: ele procura o que estiver instalado.
//! - WireSock Secure Connect 3.x (o atual): importa um `.conf` como perfil `tomalerda-vpn`,
//!   roda `wiresock-connect-cli connect tomalerda-vpn` e, ao sair, desconecta e apaga o perfil.
//!   Conferido no 3.9.4.1: import/list/connect/status/disconnect/delete e as linhas do log.
//! - WireSock VPN Client antigo: `wiresock-client run -config <arquivo>`, como administrador.
//!
//! Sem confirmação do handshake, o app passa para "conectado" depois de 10 s e marca
//! "sem confirmação"; sem contadores do adaptador, a tela mostra "—".

use super::net::quiet;
use super::split::Rendered;
use super::types::{ProfileMeta, VpnServer};
use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;

const LOG_MAX: usize = 200;

/// Qual WireSock está instalado.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    /// WireSock VPN Client antigo: `wiresock-client run -config <arquivo>`, precisa de administrador.
    Client,
    /// WireSock Secure Connect (3.x): um serviço do Windows faz o túnel e o
    /// `wiresock-connect-cli` só manda nele (import/connect/disconnect). Não precisa de administrador.
    Connect,
}

#[derive(Clone, Debug)]
pub struct Engine {
    pub path: PathBuf,
    pub kind: Kind,
}

impl Engine {
    pub fn needs_admin(&self) -> bool {
        self.kind == Kind::Client
    }
}

/// Nome do perfil que o app cria no Secure Connect (o nome vem do arquivo importado).
const PROFILE: &str = "tomalerda-vpn";

/// Procura o cliente nas pastas padrão da instalação (o Secure Connect primeiro).
pub fn locate() -> Option<Engine> {
    let bases: Vec<_> = ["ProgramFiles", "ProgramFiles(x86)"].iter().filter_map(|v| std::env::var_os(v)).collect();
    let find = |rels: &[&str]| bases.iter().flat_map(|b| rels.iter().map(move |r| Path::new(b).join(r))).find(|p| p.is_file());
    if let Some(path) = find(&["WireSock Secure Connect\\command-line\\wiresock-connect-cli.exe"]) {
        return Some(Engine { path, kind: Kind::Connect });
    }
    find(&["WireSock VPN Client\\bin\\wiresock-client.exe", "WireSock VPN Client\\wiresock-client.exe"])
        .map(|path| Engine { path, kind: Kind::Client })
}

/// O app está rodando como administrador?
#[cfg(windows)]
pub fn is_elevated() -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    unsafe {
        let mut token: HANDLE = std::ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let mut elev = TOKEN_ELEVATION { TokenIsElevated: 0 };
        let mut len = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            &mut elev as *mut _ as *mut _,
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut len,
        );
        CloseHandle(token);
        ok != 0 && elev.TokenIsElevated != 0
    }
}
#[cfg(not(windows))]
pub fn is_elevated() -> bool {
    false
}

/// Gera o `.conf` do WireSock. Com `redact`, a chave privada sai mascarada (para a prévia na tela).
pub fn render_config(private_key: &str, profile: &ProfileMeta, server: &VpnServer, r: &Rendered, redact: bool) -> String {
    let mut s = String::new();
    s.push_str("[Interface]\n");
    s.push_str(&format!("PrivateKey = {}\n", if redact { "••••••••(guardada no Cofre do Windows)" } else { private_key }));
    s.push_str(&format!("Address = {}\n", profile.address));
    if let Some(d) = &profile.dns {
        s.push_str(&format!("DNS = {d}\n"));
    }
    s.push_str("\n[Peer]\n");
    s.push_str(&format!("PublicKey = {}\n", server.public_key));
    s.push_str(&format!("Endpoint = {}:{}\n", server.endpoint_ip, server.port));
    s.push_str(&format!("AllowedIPs = {}\n", r.allowed_ips.join(", ")));
    for (key, list) in [
        ("DisallowedIPs", &r.disallowed_ips),
        ("AllowedApps", &r.allowed_apps),
        ("DisallowedApps", &r.disallowed_apps),
    ] {
        if !list.is_empty() {
            s.push_str(&format!("{key} = {}\n", list.join(", ")));
        }
    }
    s.push_str("PersistentKeepalive = 25\n");
    s
}

/// Um túnel em execução.
pub struct Runner {
    child: Child,
    pub log: Arc<Mutex<VecDeque<String>>>,
    pub handshake: Arc<AtomicBool>,
    pub started: Instant,
    conf_path: PathBuf,
    engine: Engine,
}

pub enum Polled {
    Running { confirmed: bool },
    Exited { code: Option<i32> },
}

fn pump<R: Read + Send + 'static>(src: R, log: Arc<Mutex<VecDeque<String>>>, hs: Arc<AtomicBool>) {
    std::thread::spawn(move || {
        for line in BufReader::new(src).lines().map_while(Result::ok) {
            let mut l = line.trim().to_string();
            if l.is_empty() {
                continue;
            }
            // o Secure Connect escreve cada linha como JSON: fica só a mensagem
            if l.starts_with('{') {
                if let Some(m) = serde_json::from_str::<serde_json::Value>(&l).ok().and_then(|v| v.get("message")?.as_str().map(str::to_string)) {
                    l = m;
                }
            }
            let low = l.to_ascii_lowercase();
            if handshake_done(&low) {
                hs.store(true, Ordering::SeqCst);
            }
            let mut g = log.lock().unwrap_or_else(|e| e.into_inner());
            if g.len() >= LOG_MAX {
                g.pop_front();
            }
            g.push_back(l);
        }
    });
}

/// Deixa o arquivo (que tem a chave privada) legível só pelo usuário atual.
fn lock_down(path: &Path) {
    if let Some(user) = std::env::var_os("USERNAME") {
        let grant = format!("{}:F", user.to_string_lossy());
        let _ = quiet(Command::new("icacls").arg(path).args(["/inheritance:r", "/grant:r", &grant])).output();
    }
}

fn wipe(path: &Path) {
    if let Ok(meta) = std::fs::metadata(path) {
        let _ = std::fs::write(path, vec![0u8; meta.len() as usize]);
    }
    let _ = std::fs::remove_file(path);
}

/// A linha do log que diz que o servidor respondeu (o túnel está de pé).
/// Secure Connect: "[TUN]: Handshake response received from …". "Sending Handshake packet … success"
/// é só o pedido saindo, não conta.
fn handshake_done(low: &str) -> bool {
    if !low.contains("handshake") || low.contains("sent") || low.contains("sending") || low.contains("did not") {
        return false;
    }
    ["response received", "complet", "establish"].iter().any(|k| low.contains(k))
}

/// Roda um comando curto do `wiresock-connect-cli` e devolve (código, saída).
fn cli(exe: &Path, args: &[&std::ffi::OsStr]) -> (Option<i32>, String) {
    match quiet(Command::new(exe).args(args)).output() {
        Ok(o) => (o.status.code(), format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr)).trim().to_string()),
        Err(e) => (None, e.to_string()),
    }
}

fn os(s: &str) -> &std::ffi::OsStr {
    std::ffi::OsStr::new(s)
}

/// Desliga o túnel do Secure Connect e apaga o perfil do app (ele guarda a chave privada).
fn connect_cleanup(exe: &Path) {
    let (_, st) = cli(exe, &[os("status")]);
    if st.contains(PROFILE) {
        let _ = cli(exe, &[os("disconnect")]);
    }
    let _ = cli(exe, &[os("delete"), os(PROFILE)]);
}

pub fn start(engine: &Engine, dir: &Path, conf: &str) -> Result<Runner, String> {
    let exe = engine.path.as_path();
    let conf_path = dir.join(format!("{PROFILE}.conf"));
    std::fs::write(&conf_path, conf).map_err(|e| format!("Não consegui gravar a configuração: {e}"))?;
    lock_down(&conf_path);
    let mut cmd = Command::new(exe);
    match engine.kind {
        Kind::Client => {
            cmd.arg("run").arg("-config").arg(&conf_path);
        }
        Kind::Connect => {
            // perfil velho de uma sessão que caiu: some antes de importar o novo
            connect_cleanup(exe);
            let (code, out) = cli(exe, &[os("import"), conf_path.as_os_str()]);
            wipe(&conf_path); // o serviço já copiou; não fica chave solta na pasta do app
            if code != Some(0) {
                return Err(format!("O WireSock recusou a configuração: {}", if out.is_empty() { "sem detalhes".into() } else { out }));
            }
            cmd.args(["connect", PROFILE]);
        }
    }
    cmd.args(["-log-level", "info"]).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    quiet(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| {
        wipe(&conf_path);
        if engine.kind == Kind::Connect {
            connect_cleanup(exe);
        }
        format!("Não consegui iniciar o WireSock: {e}")
    })?;
    let log = Arc::new(Mutex::new(VecDeque::new()));
    let handshake = Arc::new(AtomicBool::new(false));
    if let Some(o) = child.stdout.take() {
        pump(o, log.clone(), handshake.clone());
    }
    if let Some(e) = child.stderr.take() {
        pump(e, log.clone(), handshake.clone());
    }
    Ok(Runner { child, log, handshake, started: Instant::now(), conf_path, engine: engine.clone() })
}

impl Runner {
    pub fn poll(&mut self) -> Polled {
        match self.child.try_wait() {
            Ok(Some(st)) => Polled::Exited { code: st.code() },
            _ => Polled::Running { confirmed: self.handshake.load(Ordering::SeqCst) },
        }
    }

    pub fn tail(&self, n: usize) -> Vec<String> {
        let g = self.log.lock().unwrap_or_else(|e| e.into_inner());
        g.iter().rev().take(n).rev().cloned().collect()
    }
}

impl Drop for Runner {
    /// Fechar o app (ou desconectar) derruba o túnel e apaga o arquivo com a chave.
    fn drop(&mut self) {
        if self.engine.kind == Kind::Connect {
            // o túnel vive no serviço: matar o cli não basta
            connect_cleanup(&self.engine.path);
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
        wipe(&self.conf_path);
    }
}

/// Bytes recebidos/enviados pelo adaptador do WireSock ("WireSock Virtual Adapter").
/// No modo transparente do Secure Connect o adaptador fica parado; aí volta `None` e a tela mostra "—".
pub fn adapter_counters() -> Option<(u64, u64)> {
    let script = "$a = Get-NetAdapter | Where-Object { $_.InterfaceDescription -like '*WireSock*' -or $_.Name -like '*WireSock*' } | Select-Object -First 1; if ($a -and $a.Status -eq 'Up') { Get-NetAdapterStatistics -Name $a.Name | Select-Object ReceivedBytes,SentBytes | ConvertTo-Json -Compress }";
    let out = quiet(Command::new("powershell").args(["-NoProfile", "-NonInteractive", "-Command", script])).output().ok()?;
    let v: serde_json::Value = serde_json::from_slice(&out.stdout).ok()?;
    Some((v.get("ReceivedBytes")?.as_u64()?, v.get("SentBytes")?.as_u64()?))
}

/// Traduz a saída do processo numa mensagem para a tela.
pub fn explain_exit(code: Option<i32>, tail: &[String]) -> String {
    let all = tail.join(" ").to_ascii_lowercase();
    if ["administrator", "elevat", "access is denied", "access denied", "privilege"].iter().any(|k| all.contains(k)) {
        return "O WireSock precisa rodar como administrador. Use \"Reabrir como administrador\".".into();
    }
    match tail.iter().rev().find(|l| !l.is_empty()) {
        Some(last) => format!("O WireSock parou: {last}"),
        None => format!("O WireSock fechou sozinho (código {}).", code.map_or("?".into(), |c| c.to_string())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn server() -> VpnServer {
        VpnServer {
            id: "s1".into(), name: "NL-1".into(), country: "NL".into(), country_name: "Países Baixos".into(), city: None,
            endpoint_ip: "185.1.1.1".into(), port: 51820, public_key: "PUB".into(), free: false,
            profile_id: "p1".into(), latency_ms: None, load: None,
        }
    }
    fn profile() -> ProfileMeta {
        ProfileMeta { id: "p1".into(), address: "10.2.0.2/32".into(), dns: Some("10.2.0.1".into()) }
    }

    #[test]
    fn config_has_split_keys_and_hides_the_key() {
        let r = Rendered {
            allowed_ips: vec!["0.0.0.0/0".into()],
            disallowed_ips: vec!["192.168.0.0/16".into()],
            disallowed_apps: vec!["steam.exe".into()],
            ..Default::default()
        };
        let real = render_config("SEGREDO", &profile(), &server(), &r, false);
        assert!(real.contains("PrivateKey = SEGREDO"));
        assert!(real.contains("DisallowedIPs = 192.168.0.0/16"));
        assert!(real.contains("DisallowedApps = steam.exe"));
        assert!(!real.contains("AllowedApps"));
        let shown = render_config("SEGREDO", &profile(), &server(), &r, true);
        assert!(!shown.contains("SEGREDO"));
    }

    #[test]
    fn handshake_only_on_the_reply() {
        // linhas reais do WireSock Secure Connect 3.9.4
        assert!(!handshake_done(&"[TUN]: keep_alive_thread: Sending Handshake packet to WireGuard Server success".to_ascii_lowercase()));
        assert!(!handshake_done(&"[TUN]: keep_alive_thread: Handshake initiation sent to WireGuard server".to_ascii_lowercase()));
        assert!(!handshake_done(&"[TUN]: authenticated handshake response did not complete: result = 1".to_ascii_lowercase()));
        assert!(handshake_done(&"[TUN]: Handshake response received from 185.1.1.1:51820".to_ascii_lowercase()));
    }

    #[test]
    fn exit_messages() {
        assert!(explain_exit(Some(1), &["Access is denied".into()]).contains("administrador"));
        assert!(explain_exit(Some(1), &["adapter missing".into()]).contains("adapter missing"));
        assert!(explain_exit(None, &[]).contains("fechou"));
    }
}
