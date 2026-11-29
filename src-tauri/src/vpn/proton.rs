//! Servidores da Proton VPN.
//!
//! A Proton não tem API pública para programas de terceiros (a API deles só
//! aceita os aplicativos oficiais). O caminho oficial é baixar, na conta,
//! Downloads > WireGuard, um `.conf` por servidor. Este módulo lê esses
//! arquivos e monta o catálogo.
//!
//! O catálogo é uma fonte plugável: `load` e `city` ficam vazios aqui, e uma
//! fonte futura (API autenticada) pode preenchê-los sem mudar a interface.

use super::types::{ProfileMeta, VpnServer};
use sha2::{Digest, Sha256};
use std::net::IpAddr;

pub const MAX_CONF_BYTES: usize = 16 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub struct ParsedConf {
    pub private_key: String,
    pub address: String,
    pub dns: Option<String>,
    pub public_key: String,
    pub endpoint_ip: String,
    pub port: u16,
}

/// Chave WireGuard em base64: 32 bytes = 43 letras + `=`.
pub fn is_wg_key(s: &str) -> bool {
    s.len() == 44
        && s.ends_with('=')
        && s[..43].bytes().all(|b| b.is_ascii_alphanumeric() || b == b'+' || b == b'/')
        && "AEIMQUYcgkosw048".contains(&s[42..43])
}

fn check_address(list: &str) -> Result<String, String> {
    let mut out = Vec::new();
    for part in list.split(',') {
        let p = part.trim();
        let (ip, prefix) = p.split_once('/').unwrap_or((p, ""));
        let ip: IpAddr = ip.parse().map_err(|_| "Address inválido no .conf.")?;
        if !prefix.is_empty() {
            let max = if ip.is_ipv4() { 32 } else { 128 };
            let n: u32 = prefix.parse().map_err(|_| "Address inválido no .conf.")?;
            if n > max {
                return Err("Address inválido no .conf.".into());
            }
        }
        out.push(p.to_string());
    }
    if out.is_empty() {
        return Err("Address vazio no .conf.".into());
    }
    Ok(out.join(", "))
}

fn check_dns(list: &str) -> Result<String, String> {
    let mut out = Vec::new();
    for part in list.split(',') {
        let ip: IpAddr = part.trim().parse().map_err(|_| "DNS inválido no .conf.")?;
        out.push(ip.to_string());
    }
    Ok(out.join(", "))
}

/// Bytes de um `.conf` em texto: UTF-8 (com ou sem BOM) ou UTF-16, que é como o
/// Bloco de Notas às vezes salva quando a pessoa abre e grava o arquivo.
pub fn text_from_bytes(b: &[u8]) -> Result<String, String> {
    let utf16 = |le: bool, body: &[u8]| {
        let units: Vec<u16> = body.chunks_exact(2).map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) }).collect();
        String::from_utf16(&units).map_err(|_| "o arquivo não é texto (UTF-16 inválido)".to_string())
    };
    match b {
        [0xFF, 0xFE, rest @ ..] => utf16(true, rest),
        [0xFE, 0xFF, rest @ ..] => utf16(false, rest),
        // UTF-16 sem BOM: "[\0I\0n\0..."
        [b'[', 0, ..] => utf16(true, b),
        [0, b'[', ..] => utf16(false, b),
        _ => {
            let b = b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(b);
            String::from_utf8(b.to_vec()).or_else(|_| Ok(b.iter().map(|&c| c as char).collect()))
        }
    }
}

/// Se o `Endpoint` vier com nome (`br-13.protonvpn.net:51820`) em vez de IP,
/// troca pelo IP agora: o WireSock e a lista de servidores trabalham com IP.
pub fn resolve_endpoint(text: &str) -> Result<String, String> {
    use std::net::ToSocketAddrs;
    let mut out = String::with_capacity(text.len());
    for line in text.lines() {
        let t = line.trim();
        if let Some((k, v)) = t.split_once('=') {
            if k.trim().eq_ignore_ascii_case("endpoint") {
                let v = v.trim();
                if let Some((host, port)) = v.rsplit_once(':') {
                    let h = host.trim_matches(|c| c == '[' || c == ']');
                    if h.parse::<IpAddr>().is_err() && !h.is_empty() {
                        let ip = (h, port.parse::<u16>().map_err(|_| "Porta do Endpoint inválida.")?)
                            .to_socket_addrs()
                            .ok()
                            .and_then(|mut a| a.find(|s| s.is_ipv4()))
                            .ok_or(format!("Não consegui achar o IP de {h}."))?;
                        out.push_str(&format!("Endpoint = {}\n", ip));
                        continue;
                    }
                }
            }
        }
        out.push_str(line);
        out.push('\n');
    }
    Ok(out)
}

/// Lê um `.conf` do WireGuard. Só aceita o que o app sabe usar e recusa
/// comandos (`PostUp` etc.): o app gera o arquivo final sozinho.
pub fn parse_conf(text: &str) -> Result<ParsedConf, String> {
    if text.len() > MAX_CONF_BYTES {
        return Err("Arquivo grande demais para ser um .conf do WireGuard.".into());
    }
    let (mut section, mut peers) = (String::new(), 0);
    let (mut private_key, mut address, mut dns) = (None, None, None);
    let (mut public_key, mut endpoint) = (None, None);
    for raw in text.trim_start_matches('\u{feff}').lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') || line.starts_with(';') {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            section = line[1..line.len() - 1].trim().to_ascii_lowercase();
            if section == "peer" {
                peers += 1;
            }
            continue;
        }
        let Some((k, v)) = line.split_once('=') else { continue };
        let (k, v) = (k.trim().to_ascii_lowercase(), v.trim());
        if matches!(k.as_str(), "preup" | "postup" | "predown" | "postdown" | "table" | "saveconfig") {
            return Err("Esse .conf tem comandos (PostUp/PreUp…). Por segurança não importo.".into());
        }
        match (section.as_str(), k.as_str()) {
            ("interface", "privatekey") => private_key = Some(v.to_string()),
            ("interface", "address") => address = Some(v.to_string()),
            ("interface", "dns") => dns = Some(v.to_string()),
            ("peer", "publickey") => public_key = Some(v.to_string()),
            ("peer", "endpoint") => endpoint = Some(v.to_string()),
            _ => {}
        }
    }
    if peers != 1 {
        return Err("O .conf precisa ter exatamente um [Peer] (um servidor).".into());
    }
    let private_key = private_key.ok_or("Falta PrivateKey no .conf.")?;
    let public_key = public_key.ok_or("Falta PublicKey no .conf.")?;
    if !is_wg_key(&private_key) || !is_wg_key(&public_key) {
        return Err("Chave do WireGuard inválida no .conf.".into());
    }
    let address = check_address(&address.ok_or("Falta Address no .conf.")?)?;
    let dns = dns.map(|d| check_dns(&d)).transpose()?;
    let endpoint = endpoint.ok_or("Falta Endpoint no .conf.")?;
    let (host, port) = endpoint.rsplit_once(':').ok_or("Endpoint inválido.")?;
    let host = host.trim_matches(|c| c == '[' || c == ']');
    let ip: IpAddr = host.parse().map_err(|_| "O Endpoint precisa ser um IP (como nos .conf da Proton).")?;
    let port: u16 = port.parse().map_err(|_| "Porta do Endpoint inválida.")?;
    Ok(ParsedConf { private_key, address, dns, public_key, endpoint_ip: ip.to_string(), port })
}

fn short_hash(parts: &[&str]) -> String {
    let mut h = Sha256::new();
    for p in parts {
        h.update(p.as_bytes());
        h.update([0]);
    }
    h.finalize()[..6].iter().map(|b| format!("{b:02x}")).collect()
}

pub const COUNTRIES: &[(&str, &str)] = &[
    ("AL", "Albânia"), ("AR", "Argentina"), ("AT", "Áustria"), ("AU", "Austrália"), ("BE", "Bélgica"),
    ("BG", "Bulgária"), ("BR", "Brasil"), ("CA", "Canadá"), ("CH", "Suíça"), ("CL", "Chile"),
    ("CO", "Colômbia"), ("CR", "Costa Rica"), ("CZ", "Tchéquia"), ("DE", "Alemanha"), ("DK", "Dinamarca"),
    ("EE", "Estônia"), ("ES", "Espanha"), ("FI", "Finlândia"), ("FR", "França"), ("GB", "Reino Unido"),
    ("GR", "Grécia"), ("HK", "Hong Kong"), ("HR", "Croácia"), ("HU", "Hungria"), ("ID", "Indonésia"),
    ("IE", "Irlanda"), ("IL", "Israel"), ("IN", "Índia"), ("IS", "Islândia"), ("IT", "Itália"),
    ("JP", "Japão"), ("KR", "Coreia do Sul"), ("LT", "Lituânia"), ("LU", "Luxemburgo"), ("LV", "Letônia"),
    ("MD", "Moldávia"), ("MX", "México"), ("MY", "Malásia"), ("NL", "Países Baixos"), ("NO", "Noruega"),
    ("NZ", "Nova Zelândia"), ("PE", "Peru"), ("PH", "Filipinas"), ("PL", "Polônia"), ("PT", "Portugal"),
    ("RO", "Romênia"), ("RS", "Sérvia"), ("SE", "Suécia"), ("SG", "Singapura"), ("SI", "Eslovênia"),
    ("SK", "Eslováquia"), ("TH", "Tailândia"), ("TR", "Turquia"), ("TW", "Taiwan"), ("UA", "Ucrânia"),
    ("US", "Estados Unidos"), ("VN", "Vietnã"), ("ZA", "África do Sul"),
];

pub fn country_name(code: &str) -> &'static str {
    COUNTRIES.iter().find(|(c, _)| *c == code).map(|(_, n)| *n).unwrap_or("")
}

/// Tira o nome do servidor do nome do arquivo (`wg-NL-123.conf` → `NL-123`).
fn clean_name(file_name: &str, fallback: &str) -> String {
    let stem = file_name.rsplit(['\\', '/']).next().unwrap_or(file_name);
    let stem = stem.strip_suffix(".conf").or_else(|| stem.strip_suffix(".CONF")).unwrap_or(stem);
    let stem = stem.strip_prefix("wg-").unwrap_or(stem);
    let name: String = stem
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '#' | ' ' | '.'))
        .take(40)
        .collect();
    let name = name.trim().to_string();
    if name.is_empty() { fallback.to_string() } else { name }
}

/// Procura o código do país no nome (`NL-123`, `US-FREE#4`, `wg-CH-12`).
fn guess_country(name: &str) -> String {
    name.split(|c: char| !c.is_ascii_alphanumeric())
        .map(|t| t.to_ascii_uppercase())
        .find(|t| t.len() == 2 && COUNTRIES.iter().any(|(c, _)| c == t))
        .unwrap_or_default()
}

/// Monta servidor + perfil a partir de um `.conf` lido.
pub fn build(p: &ParsedConf, file_name: &str) -> (VpnServer, ProfileMeta) {
    let profile_id = format!("p{}", short_hash(&[&p.private_key]));
    let name = clean_name(file_name, &p.endpoint_ip);
    let country = guess_country(&name);
    let server = VpnServer {
        id: format!("s{}", short_hash(&[&p.endpoint_ip, &p.public_key])),
        country_name: country_name(&country).to_string(),
        free: name.to_ascii_uppercase().contains("FREE"),
        name,
        country,
        city: None,
        endpoint_ip: p.endpoint_ip.clone(),
        port: p.port,
        public_key: p.public_key.clone(),
        profile_id: profile_id.clone(),
        latency_ms: None,
        load: None,
    };
    let profile = ProfileMeta { id: profile_id, address: p.address.clone(), dns: p.dns.clone() };
    (server, profile)
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
    fn conf(extra: &str) -> String {
        format!(
            "[Interface]\n# Key for x\nPrivateKey = {KEY}\nAddress = 10.2.0.2/32\nDNS = 10.2.0.1\n{extra}\n[Peer]\nPublicKey = {KEY}\nAllowedIPs = 0.0.0.0/0\nEndpoint = 185.159.157.5:51820\n"
        )
    }

    #[test]
    fn key_format() {
        assert!(is_wg_key(KEY));
        assert!(!is_wg_key("curta="));
        assert!(!is_wg_key(&KEY.replace('A', "!")));
    }

    #[test]
    fn parses_a_proton_style_conf() {
        let p = parse_conf(&conf("")).unwrap();
        assert_eq!(p.address, "10.2.0.2/32");
        assert_eq!(p.dns.as_deref(), Some("10.2.0.1"));
        assert_eq!((p.endpoint_ip.as_str(), p.port), ("185.159.157.5", 51820));
    }

    /// Formato atual da Proton: comentários de opções, IPv6 junto, CRLF.
    #[test]
    fn parses_current_proton_files() {
        let real = format!(
            "[Interface]\r\n# Bouncing = 3\r\n# NetShield = 1\r\n# Moderate NAT = off\r\n# NAT-PMP (Port Forwarding) = off\r\n# VPN Accelerator = on\r\nPrivateKey = {KEY}\r\nAddress = 10.2.0.2/32, 2a07:b944::2:2/128\r\nDNS = 10.2.0.1, 2a07:b944::2:1\r\n\r\n[Peer]\r\n# US-FREE#34\r\nPublicKey = {KEY}\r\nAllowedIPs = 0.0.0.0/0, ::/0\r\nEndpoint = 149.88.20.7:51820\r\n"
        );
        let p = parse_conf(&real).unwrap();
        assert_eq!(p.endpoint_ip, "149.88.20.7");
        assert!(p.address.contains("2a07:b944::2:2/128"));
        // o mesmo arquivo salvo pelo Bloco de Notas em UTF-16 e em UTF-8 com BOM
        let mut u16le = vec![0xFF, 0xFE];
        real.encode_utf16().for_each(|u| u16le.extend(u.to_le_bytes()));
        assert_eq!(parse_conf(&text_from_bytes(&u16le).unwrap()).unwrap(), p);
        let mut bom = vec![0xEF, 0xBB, 0xBF];
        bom.extend(real.as_bytes());
        assert_eq!(parse_conf(&text_from_bytes(&bom).unwrap()).unwrap(), p);
    }

    #[test]
    fn endpoint_by_name_becomes_ip() {
        let named = conf("").replace("185.159.157.5", "localhost");
        let fixed = resolve_endpoint(&named).unwrap();
        assert_eq!(parse_conf(&fixed).unwrap().endpoint_ip, "127.0.0.1");
        assert_eq!(resolve_endpoint(&conf("")).unwrap().trim(), conf("").trim());
    }

    #[test]
    fn refuses_scripts() {
        assert!(parse_conf(&conf("PostUp = calc.exe")).is_err());
        assert!(parse_conf(&conf("preup=x")).is_err());
    }

    #[test]
    fn refuses_bad_endpoint_and_two_peers() {
        assert!(parse_conf(&conf("").replace("185.159.157.5", "exemplo.com")).is_err());
        let two = format!("{}\n[Peer]\nPublicKey = {KEY}\nEndpoint = 1.1.1.1:1\n", conf(""));
        assert!(parse_conf(&two).is_err());
    }

    #[test]
    fn names_and_countries() {
        let (s, _) = build(&parse_conf(&conf("")).unwrap(), "C:\\x\\wg-NL-123.conf");
        assert_eq!((s.name.as_str(), s.country.as_str(), s.country_name.as_str()), ("NL-123", "NL", "Países Baixos"));
        let (f, _) = build(&parse_conf(&conf("")).unwrap(), "US-FREE#4.conf");
        assert!(f.free && f.country == "US");
    }
}
