//! Medidas de rede: IP público e ping.

use std::net::IpAddr;
use std::process::Command;
use std::time::Duration;

#[cfg(windows)]
pub fn quiet(cmd: &mut Command) -> &mut Command {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x0800_0000) // sem janela de console
}
#[cfg(not(windows))]
pub fn quiet(cmd: &mut Command) -> &mut Command {
    cmd
}

/// IP público visto por este app agora (um serviço neutro, não da Proton).
pub async fn public_ip() -> Result<String, String> {
    let http = reqwest::Client::builder()
        .https_only(true)
        .timeout(Duration::from_secs(6))
        .build()
        .map_err(|e| e.to_string())?;
    let text = http
        .get("https://api.ipify.org")
        .send()
        .await
        .map_err(|e| format!("Sem resposta ao pedir o IP público: {e}"))?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    text.trim()
        .parse::<IpAddr>()
        .map(|ip| ip.to_string())
        .map_err(|_| "Resposta inesperada ao pedir o IP público.".into())
}

/// Lê "tempo=23ms" / "time=23ms" / "tempo<1ms" da saída do ping do Windows.
pub fn parse_ping(out: &str) -> Option<u32> {
    let low = out.to_ascii_lowercase();
    for tok in low.split_whitespace() {
        for key in ["tempo", "time"] {
            if let Some(rest) = tok.strip_prefix(key) {
                let rest = rest.trim_start_matches(['=', '<']);
                let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                if let Ok(n) = digits.parse::<u32>() {
                    return Some(if tok[key.len()..].starts_with('<') { 1.max(n) } else { n });
                }
            }
        }
    }
    None
}

/// Ping de um pacote (bloqueante). `None` se não respondeu.
pub fn ping_ms(ip: &str) -> Option<u32> {
    ip.parse::<IpAddr>().ok()?; // só IP: nunca texto livre na linha de comando
    let out = quiet(Command::new("ping").args(["-n", "1", "-w", "1500", ip])).output().ok()?;
    parse_ping(&String::from_utf8_lossy(&out.stdout))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_both_languages() {
        assert_eq!(parse_ping("Resposta de 1.1.1.1: bytes=32 tempo=23ms TTL=57"), Some(23));
        assert_eq!(parse_ping("Reply from 1.1.1.1: bytes=32 time=9ms TTL=57"), Some(9));
        assert_eq!(parse_ping("Resposta de 1.1.1.1: bytes=32 tempo<1ms TTL=57"), Some(1));
        assert_eq!(parse_ping("Esgotado o tempo limite do pedido."), None);
    }
}
