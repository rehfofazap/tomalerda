//! Calls: mover, desconectar, mutar e ensurdecer gente em canais de voz.
//! Só o que o próprio Discord deixa: precisa ter a permissão no servidor
//! (Mover membros, Silenciar membros ou Ensurdecer membros). O pedido é montado
//! aqui, com um corpo fixo por ação, então a tela não manda nada além disso.

use crate::discord::{is_snowflake, Client, API};
use serde_json::{json, Value};
use std::sync::atomic::AtomicBool;

/// Corpo do PATCH /guilds/{g}/members/{u} pra cada ação.
fn corpo(acao: &str, canal: Option<&str>) -> Result<Value, String> {
    Ok(match acao {
        "desconectar" => json!({ "channel_id": null }),
        "mover" => match canal {
            Some(c) if is_snowflake(c) => json!({ "channel_id": c }),
            _ => return Err("Escolha o canal pra onde mover.".into()),
        },
        "mutar" => json!({ "mute": true }),
        "desmutar" => json!({ "mute": false }),
        "ensurdecer" => json!({ "deaf": true }),
        "desensurdecer" => json!({ "deaf": false }),
        _ => return Err("Ação desconhecida.".into()),
    })
}

#[tauri::command]
pub async fn call_acao(token: String, guild_id: String, user_id: String, acao: String, canal: Option<String>) -> Result<(), String> {
    if !is_snowflake(&guild_id) || !is_snowflake(&user_id) {
        return Err("ID inválido.".into());
    }
    let body = corpo(&acao, canal.as_deref())?;
    let c = Client::new(&token, false, None)?;
    c.patch_json(&format!("{API}/guilds/{guild_id}/members/{user_id}"), &body, &AtomicBool::new(false)).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn corpos() {
        assert_eq!(corpo("desconectar", None).unwrap(), json!({ "channel_id": null }));
        assert_eq!(corpo("mover", Some("123456789012345678")).unwrap(), json!({ "channel_id": "123456789012345678" }));
        assert!(corpo("mover", Some("abc")).is_err());
        assert!(corpo("mover", None).is_err());
        assert_eq!(corpo("ensurdecer", None).unwrap(), json!({ "deaf": true }));
        assert!(corpo("banir", None).is_err());
    }
}
