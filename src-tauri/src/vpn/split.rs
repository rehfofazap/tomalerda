//! Regras de split tunneling: validação do que o usuário digita e conversão
//! para as chaves do WireSock (`AllowedApps`, `DisallowedIPs`…).
//!
//! Toda entrada é validada por lista de caracteres permitidos: o resultado vai
//! parar num arquivo `.conf`, então uma quebra de linha ou uma vírgula
//! escondida poderia injetar outra opção.

use super::types::{SplitConfig, SplitMode, SplitTarget, TargetKind};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

pub const MAX_TARGETS: usize = 200;

/// Valida e normaliza um alvo. Devolve o valor limpo (ex.: `10.1.2.3/8` vira `10.0.0.0/8`).
pub fn normalize(kind: TargetKind, raw: &str) -> Result<String, String> {
    let v = raw.trim();
    if v.is_empty() {
        return Err("Digite um valor.".into());
    }
    if v.len() > 260 {
        return Err("Valor comprido demais.".into());
    }
    match kind {
        TargetKind::Ip => v
            .parse::<IpAddr>()
            .map(|ip| ip.to_string())
            .map_err(|_| "IP inválido. Exemplo: 203.0.113.7".into()),
        TargetKind::Cidr => normalize_cidr(v),
        TargetKind::Domain => normalize_domain(v),
        TargetKind::App => normalize_app(v),
    }
}

fn normalize_cidr(v: &str) -> Result<String, String> {
    let (ip, prefix) = v
        .split_once('/')
        .ok_or("Faixa inválida. Exemplo: 10.0.0.0/8")?;
    let prefix: u32 = prefix.parse().map_err(|_| "O número depois da / é inválido.")?;
    match ip.parse::<IpAddr>().map_err(|_| "IP da faixa inválido.")? {
        IpAddr::V4(a) => {
            if prefix > 32 {
                return Err("Em IPv4 o máximo depois da / é 32.".into());
            }
            let mask = if prefix == 0 { 0 } else { u32::MAX << (32 - prefix) };
            Ok(format!("{}/{}", Ipv4Addr::from(u32::from(a) & mask), prefix))
        }
        IpAddr::V6(a) => {
            if prefix > 128 {
                return Err("Em IPv6 o máximo depois da / é 128.".into());
            }
            let mask = if prefix == 0 { 0 } else { u128::MAX << (128 - prefix) };
            Ok(format!("{}/{}", Ipv6Addr::from(u128::from(a) & mask), prefix))
        }
    }
}

fn normalize_domain(v: &str) -> Result<String, String> {
    let d = v.to_ascii_lowercase();
    if d.contains("://") || d.contains('/') {
        return Err("Digite só o domínio, sem http:// nem caminho.".into());
    }
    let d = d.trim_end_matches('.');
    if d.len() > 253 || !d.contains('.') {
        return Err("Domínio inválido. Exemplo: exemplo.com".into());
    }
    for label in d.split('.') {
        let ok = !label.is_empty()
            && label.len() <= 63
            && !label.starts_with('-')
            && !label.ends_with('-')
            && label.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
        if !ok {
            return Err("Domínio inválido. Use só letras, números e hífen.".into());
        }
    }
    if d.parse::<IpAddr>().is_ok() {
        return Err("Isso é um IP. Escolha o tipo IP.".into());
    }
    Ok(d.to_string())
}

fn normalize_app(v: &str) -> Result<String, String> {
    // Sem vírgula (separador da lista), aspas, quebra de linha ou `..`.
    let ok = v
        .chars()
        .all(|c| c.is_alphanumeric() || matches!(c, ' ' | '.' | '_' | '-' | '\\' | ':' | '(' | ')' | '+' | '#'));
    if !ok || v.contains("..") {
        return Err("Nome de programa inválido. Exemplo: chrome.exe".into());
    }
    if v.starts_with('\\') && !v.starts_with("\\\\") {
        return Err("Caminho inválido.".into());
    }
    Ok(v.to_string())
}

/// Confere a lista inteira (usada ao salvar). Devolve a lista já normalizada.
pub fn validate_all(split: &SplitConfig) -> Result<SplitConfig, String> {
    if split.targets.len() > MAX_TARGETS {
        return Err(format!("No máximo {MAX_TARGETS} alvos."));
    }
    let mut out = SplitConfig { mode: split.mode, targets: Vec::new() };
    for t in &split.targets {
        let value = normalize(t.kind, &t.value).map_err(|e| format!("\"{}\": {e}", t.value))?;
        if out.targets.iter().any(|x| x.kind == t.kind && x.value.eq_ignore_ascii_case(&value)) {
            continue; // duplicado
        }
        let id = if t.id.is_empty() || t.id.len() > 40 || !t.id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
            super::store::new_id()
        } else {
            t.id.clone()
        };
        out.targets.push(SplitTarget { id, kind: t.kind, value, enabled: t.enabled });
    }
    Ok(out)
}

/// O que vai para o `[Peer]` do WireSock.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Rendered {
    pub allowed_ips: Vec<String>,
    pub disallowed_ips: Vec<String>,
    pub allowed_apps: Vec<String>,
    pub disallowed_apps: Vec<String>,
    pub warnings: Vec<String>,
}

fn as_cidr(ip: &IpAddr) -> String {
    match ip {
        IpAddr::V4(_) => format!("{ip}/32"),
        IpAddr::V6(_) => format!("{ip}/128"),
    }
}

/// Converte as regras. `resolve` transforma domínio em IPs (injetado para testar sem rede).
/// `ipv6` diz se o perfil tem endereço IPv6 (só então `::/0` entra na rota).
pub fn render(
    split: &SplitConfig,
    ipv6: bool,
    resolve: &dyn Fn(&str) -> Vec<IpAddr>,
) -> Result<Rendered, String> {
    let mut apps = Vec::new();
    let mut ips = Vec::new();
    let mut r = Rendered::default();
    for t in split.targets.iter().filter(|t| t.enabled) {
        match t.kind {
            TargetKind::App => apps.push(t.value.clone()),
            TargetKind::Ip => ips.push(as_cidr(&t.value.parse::<IpAddr>().map_err(|e| e.to_string())?)),
            TargetKind::Cidr => ips.push(t.value.clone()),
            TargetKind::Domain => {
                let found = resolve(&t.value);
                if found.is_empty() {
                    r.warnings.push(format!("Não consegui resolver {} agora; ele foi ignorado.", t.value));
                }
                ips.extend(found.iter().map(as_cidr));
            }
        }
    }
    ips.sort();
    ips.dedup();
    let everything = || {
        let mut v = vec!["0.0.0.0/0".to_string()];
        if ipv6 {
            v.push("::/0".into());
        }
        v
    };
    match split.mode {
        SplitMode::Include => {
            if apps.is_empty() && ips.is_empty() {
                return Err("No modo \"só estes passam pela VPN\" adicione pelo menos um alvo.".into());
            }
            r.allowed_apps = apps.clone();
            r.allowed_ips = if ips.is_empty() { everything() } else { ips.clone() };
            if !apps.is_empty() && !ips.is_empty() {
                r.warnings.push(
                    "Com programas e IPs juntos, o WireSock aplica os dois: só esses programas, e só para esses destinos.".into(),
                );
            }
        }
        SplitMode::Exclude => {
            r.allowed_ips = everything();
            r.disallowed_ips = ips;
            r.disallowed_apps = apps;
            if r.disallowed_ips.is_empty() && r.disallowed_apps.is_empty() {
                r.warnings.push("Nenhuma exceção: todo o tráfego do PC vai pela VPN.".into());
            }
        }
    }
    Ok(r)
}

/// Frases curtas para a caixa "Regras ativas".
pub fn summary(split: &SplitConfig) -> Vec<String> {
    let on: Vec<&SplitTarget> = split.targets.iter().filter(|t| t.enabled).collect();
    let list = |k: &[TargetKind]| -> Vec<&str> {
        on.iter().filter(|t| k.contains(&t.kind)).map(|t| t.value.as_str()).collect()
    };
    let apps = list(&[TargetKind::App]);
    let dests = list(&[TargetKind::Ip, TargetKind::Cidr, TargetKind::Domain]);
    let mut out = Vec::new();
    match split.mode {
        SplitMode::Include => {
            if on.is_empty() {
                out.push("Nada passa pela VPN: adicione alvos.".into());
            }
            if !apps.is_empty() {
                out.push(format!("Pela VPN, só estes programas: {}", apps.join(", ")));
            }
            if !dests.is_empty() {
                out.push(format!("Pela VPN, só estes destinos: {}", dests.join(", ")));
            }
            if !on.is_empty() {
                out.push("O resto do PC usa a internet normal.".into());
            }
        }
        SplitMode::Exclude => {
            out.push("Tudo passa pela VPN, exceto:".into());
            if on.is_empty() {
                out.push("nada (sem exceções).".into());
            }
            if !apps.is_empty() {
                out.push(format!("Programas: {}", apps.join(", ")));
            }
            if !dests.is_empty() {
                out.push(format!("Destinos: {}", dests.join(", ")));
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn t(kind: TargetKind, v: &str) -> SplitTarget {
        SplitTarget { id: "x".into(), kind, value: v.into(), enabled: true }
    }
    fn no_dns(_: &str) -> Vec<IpAddr> {
        vec![]
    }

    #[test]
    fn cidr_is_masked() {
        assert_eq!(normalize(TargetKind::Cidr, "10.1.2.3/8").unwrap(), "10.0.0.0/8");
        assert_eq!(normalize(TargetKind::Cidr, "192.168.1.77/24").unwrap(), "192.168.1.0/24");
        assert!(normalize(TargetKind::Cidr, "10.0.0.0/33").is_err());
        assert!(normalize(TargetKind::Cidr, "10.0.0.0").is_err());
    }

    #[test]
    fn ip_and_domain_checks() {
        assert_eq!(normalize(TargetKind::Ip, " 8.8.8.8 ").unwrap(), "8.8.8.8");
        assert!(normalize(TargetKind::Ip, "8.8.8").is_err());
        assert_eq!(normalize(TargetKind::Domain, "Exemplo.COM.").unwrap(), "exemplo.com");
        assert!(normalize(TargetKind::Domain, "https://exemplo.com").is_err());
        assert!(normalize(TargetKind::Domain, "semponto").is_err());
        assert!(normalize(TargetKind::Domain, "a_b.com").is_err());
    }

    #[test]
    fn app_cannot_inject_config() {
        assert!(normalize(TargetKind::App, "chrome.exe").is_ok());
        assert!(normalize(TargetKind::App, "C:\\Program Files\\App\\a.exe").is_ok());
        assert!(normalize(TargetKind::App, "a.exe, b.exe").is_err());
        assert!(normalize(TargetKind::App, "a.exe\nPostUp = calc").is_err());
        assert!(normalize(TargetKind::App, "..\\a.exe").is_err());
    }

    #[test]
    fn include_needs_targets() {
        let s = SplitConfig { mode: SplitMode::Include, targets: vec![] };
        assert!(render(&s, false, &no_dns).is_err());
    }

    #[test]
    fn include_apps_only_routes_everything_for_them() {
        let s = SplitConfig { mode: SplitMode::Include, targets: vec![t(TargetKind::App, "chrome.exe")] };
        let r = render(&s, false, &no_dns).unwrap();
        assert_eq!(r.allowed_apps, vec!["chrome.exe"]);
        assert_eq!(r.allowed_ips, vec!["0.0.0.0/0"]);
    }

    #[test]
    fn exclude_builds_disallowed() {
        let s = SplitConfig {
            mode: SplitMode::Exclude,
            targets: vec![t(TargetKind::Cidr, "192.168.0.0/16"), t(TargetKind::Ip, "1.1.1.1"), t(TargetKind::App, "steam.exe")],
        };
        let r = render(&s, true, &no_dns).unwrap();
        assert_eq!(r.allowed_ips, vec!["0.0.0.0/0", "::/0"]);
        assert_eq!(r.disallowed_ips, vec!["1.1.1.1/32", "192.168.0.0/16"]);
        assert_eq!(r.disallowed_apps, vec!["steam.exe"]);
    }

    #[test]
    fn domains_are_resolved_and_failures_warn() {
        let s = SplitConfig { mode: SplitMode::Exclude, targets: vec![t(TargetKind::Domain, "a.com"), t(TargetKind::Domain, "b.com")] };
        let dns = |d: &str| if d == "a.com" { vec!["9.9.9.9".parse().unwrap()] } else { vec![] };
        let r = render(&s, false, &dns).unwrap();
        assert_eq!(r.disallowed_ips, vec!["9.9.9.9/32"]);
        assert_eq!(r.warnings.len(), 1);
    }

    #[test]
    fn validate_all_dedups_and_reports() {
        let s = SplitConfig { mode: SplitMode::Exclude, targets: vec![t(TargetKind::Ip, "1.1.1.1"), t(TargetKind::Ip, "1.1.1.1")] };
        assert_eq!(validate_all(&s).unwrap().targets.len(), 1);
        let bad = SplitConfig { mode: SplitMode::Exclude, targets: vec![t(TargetKind::Cidr, "oi")] };
        assert!(validate_all(&bad).is_err());
    }
}
