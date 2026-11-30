//! Atalhos da área de trabalho do tema Windows XP: abrem programas de verdade do PC.
//! Só aceita uma lista fixa (navegador, discord, spotify, lixeira); nada vindo da página
//! vira caminho ou comando.

#[cfg(windows)]
fn w(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// ShellExecute "open"; devolve true se o Windows aceitou.
#[cfg(windows)]
fn executar(alvo: &str, params: Option<&str>) -> bool {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let (op, a) = (w("open"), w(alvo));
    let p = params.map(w);
    let r = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            a.as_ptr(),
            p.as_ref().map_or(std::ptr::null(), |v| v.as_ptr()),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    r as isize > 32
}

/// Lê um valor do registro com o `reg.exe` (sem abrir janela).
#[cfg(windows)]
fn reg(chave: &str, valor: Option<&str>) -> Option<String> {
    use std::os::windows::process::CommandExt;
    let mut c = std::process::Command::new("reg");
    c.args(["query", chave]);
    match valor {
        Some(v) => c.args(["/v", v]),
        None => c.arg("/ve"),
    };
    let out = c.creation_flags(0x0800_0000).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let txt = String::from_utf8_lossy(&out.stdout).to_string();
    txt.lines()
        .find_map(|l| l.split_once("REG_SZ").or_else(|| l.split_once("REG_EXPAND_SZ")).map(|(_, v)| v.trim().to_string()))
}

#[cfg(windows)]
fn navegador_progid() -> Option<String> {
    reg(r"HKCU\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice", Some("ProgId"))
}

/// Executável do navegador padrão (o que abre links https).
#[cfg(windows)]
fn navegador_exe() -> Option<String> {
    let prog = navegador_progid()?;
    let cmd = reg(&format!(r"HKCR\{prog}\shell\open\command"), None)?;
    let exe = if let Some(r) = cmd.strip_prefix('"') { r.split('"').next()?.to_string() } else { cmd.split(' ').next()?.to_string() };
    std::path::Path::new(&exe).is_file().then_some(exe)
}

/// Nome do navegador padrão, pra mostrar embaixo do ícone.
#[tauri::command]
pub fn navegador_padrao() -> String {
    #[cfg(windows)]
    {
        let p = navegador_progid().unwrap_or_default().to_lowercase();
        let nome = [
            ("chrome", "Google Chrome"),
            ("msedge", "Microsoft Edge"),
            ("firefox", "Firefox"),
            ("brave", "Brave"),
            ("opera", "Opera"),
            ("vivaldi", "Vivaldi"),
            ("zen", "Zen"),
        ]
        .iter()
        .find(|(k, _)| p.contains(k))
        .map(|(_, n)| n.to_string());
        if let Some(n) = nome {
            return n;
        }
    }
    "Navegador".into()
}

#[tauri::command]
pub fn abrir_programa(qual: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
        let roaming = std::env::var("APPDATA").unwrap_or_default();
        let existe = |p: &str| std::path::Path::new(p).is_file();
        let ok = match qual.as_str() {
            "navegador" => match navegador_exe() {
                Some(exe) => executar(&exe, None),
                None => executar("https://www.google.com/", None),
            },
            "discord" => {
                let mut feito = false;
                for (pasta, exe) in [("Discord", "Discord.exe"), ("DiscordPTB", "DiscordPTB.exe"), ("DiscordCanary", "DiscordCanary.exe")] {
                    let up = format!(r"{local}\{pasta}\Update.exe");
                    if existe(&up) {
                        feito = executar(&up, Some(&format!("--processStart {exe}")));
                        if feito {
                            break;
                        }
                    }
                }
                feito || executar("discord://-/channels/@me", None) || executar("https://discord.com/app", None)
            }
            "spotify" => {
                let exe = format!(r"{roaming}\Spotify\Spotify.exe");
                (existe(&exe) && executar(&exe, None)) || executar("spotify:", None) || executar("https://open.spotify.com/", None)
            }
            "lixeira" => executar("explorer.exe", Some("shell:RecycleBinFolder")),
            _ => return Err("programa desconhecido".into()),
        };
        if !ok {
            return Err("O Windows não conseguiu abrir esse programa.".into());
        }
    }
    #[cfg(not(windows))]
    let _ = qual;
    Ok(())
}
