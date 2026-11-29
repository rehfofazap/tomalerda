//! Cloudflare WARP grátis, sem conta: o app gera um par de chaves do WireGuard,
//! registra este PC na API do cliente WARP e monta um `.conf` normal, que entra
//! na lista de servidores como qualquer outro (a chave vai para o Cofre do Windows).
//!
//! A API não é documentada pela Cloudflare (é a mesma que o app oficial e o `wgcf` usam),
//! então pode mudar. Se mudar, o erro aparece na tela e o resto da VPN continua igual.

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde_json::{json, Value};
use x25519_dalek::{PublicKey, StaticSecret};

const API: &str = "https://api.cloudflareclient.com/v0a2158/reg";
/// engage.cloudflareclient.com, caso a resposta não traga o IP.
const FALLBACK_IP: &str = "162.159.192.1";
const PORT: u16 = 2408;

pub struct Keys {
    pub private: String,
    pub public: String,
}

pub fn new_keys() -> Result<Keys, String> {
    let mut raw = [0u8; 32];
    getrandom::getrandom(&mut raw).map_err(|e| format!("Não consegui gerar a chave: {e}"))?;
    let secret = StaticSecret::from(raw);
    let public = PublicKey::from(&secret);
    Ok(Keys { private: B64.encode(secret.to_bytes()), public: B64.encode(public.as_bytes()) })
}

/// Registra um aparelho novo na Cloudflare e devolve o `.conf` pronto.
pub async fn register() -> Result<String, String> {
    let keys = new_keys()?;
    let tos = chrono_like_now();
    let body = json!({ "install_id": "", "tos": tos, "key": keys.public, "fcm_token": "", "type": "Android", "locale": "pt_BR" });
    let resp = reqwest::Client::new()
        .post(API)
        .header("User-Agent", "okhttp/3.12.1")
        .header("CF-Client-Version", "a-6.30-3596")
        .json(&body)
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| format!("Não consegui falar com a Cloudflare: {e}"))?;
    let status = resp.status();
    let v: Value = resp.json().await.map_err(|e| format!("Resposta estranha da Cloudflare ({status}): {e}"))?;
    if !status.is_success() {
        return Err(format!("A Cloudflare recusou o registro ({status})."));
    }
    let conf = to_conf(&v, &keys.private)?;
    // a Cloudflare leva alguns segundos para aceitar a chave nova; conectar antes disso
    // fica sem resposta do servidor (visto em teste: na hora falha, com 8 s funciona)
    tokio::time::sleep(std::time::Duration::from_secs(8)).await;
    Ok(conf)
}

/// Monta o `.conf` a partir da resposta do registro.
pub fn to_conf(v: &Value, private_key: &str) -> Result<String, String> {
    let cfg = v.get("config").ok_or("A Cloudflare não mandou a configuração.")?;
    let peer = cfg.pointer("/peers/0").ok_or("A Cloudflare não mandou o servidor.")?;
    let peer_key = peer.get("public_key").and_then(Value::as_str).ok_or("Falta a chave do servidor da Cloudflare.")?;
    let addr4 = cfg.pointer("/interface/addresses/v4").and_then(Value::as_str).ok_or("Falta o endereço IPv4 da Cloudflare.")?;
    let ip = peer
        .pointer("/endpoint/v4")
        .and_then(Value::as_str)
        .and_then(|s| s.rsplit_once(':').map(|(h, _)| h).or(Some(s)))
        .filter(|h| h.parse::<std::net::Ipv4Addr>().is_ok())
        .unwrap_or(FALLBACK_IP);
    let addr4 = addr4.split('/').next().unwrap_or(addr4);
    Ok(format!(
        "[Interface]\nPrivateKey = {private_key}\nAddress = {addr4}/32\nDNS = 1.1.1.1, 1.0.0.1\n\n[Peer]\nPublicKey = {peer_key}\nAllowedIPs = 0.0.0.0/0\nEndpoint = {ip}:{PORT}\n"
    ))
}

/// Data no formato que a API espera (RFC 3339, UTC), sem puxar uma biblioteca de datas.
fn chrono_like_now() -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (days, rem) = (secs / 86_400, secs % 86_400);
    // dias desde 1970-01-01 -> data (algoritmo de Howard Hinnant)
    let z = days as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.000Z", rem / 3600, rem % 3600 / 60, rem % 60)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_are_wireguard_sized() {
        let k = new_keys().unwrap();
        assert!(super::super::proton::is_wg_key(&k.private) && super::super::proton::is_wg_key(&k.public));
        assert_ne!(k.private, k.public);
    }

    #[test]
    fn conf_from_reply_is_importable() {
        let reply = json!({"config": {
            "peers": [{"public_key": "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=", "endpoint": {"v4": "162.159.192.7:0", "host": "engage.cloudflareclient.com:2408"}}],
            "interface": {"addresses": {"v4": "172.16.0.2", "v6": "2606:4700:110:8a36::1"}}
        }});
        let k = new_keys().unwrap();
        let conf = to_conf(&reply, &k.private).unwrap();
        let p = super::super::proton::parse_conf(&conf).unwrap();
        assert_eq!(p.endpoint_ip, "162.159.192.7");
        assert_eq!(p.port, 2408);
        assert!(p.address.starts_with("172.16.0.2"));
    }

    #[test]
    fn date_looks_right() {
        let d = chrono_like_now();
        assert_eq!(d.len(), 24);
        assert!(d.starts_with("20") && d.ends_with('Z'));
    }

    /// Registro de verdade (rede). Rodar com: cargo test warp -- --ignored
    #[tokio::test]
    #[ignore]
    async fn real_registration() {
        let conf = register().await.unwrap();
        let p = super::super::proton::parse_conf(&conf).unwrap();
        println!("endpoint {}:{} address {}", p.endpoint_ip, p.port, p.address);
        // teste manual de ponta a ponta: grava o .conf (chave descartável) onde a variável mandar
        if let Ok(out) = std::env::var("WARP_TESTE_CONF") {
            std::fs::write(out, conf).unwrap();
        }
    }
}
