//! Clonar servidor: copia a estrutura (cargos, categorias, canais, permissões,
//! configurações e, se pedir, emojis, nome e ícone) de um servidor pra outro.
//!
//! Travas:
//! - origem: só servidor seu ou onde você é administrador (nada de copiar o
//!   servidor dos outros pra montar servidor falso);
//! - destino: só servidor que é SEU (dono);
//! - a tela manda o nome do destino digitado e aqui ele tem que bater, senão nada acontece;
//! - tudo que é apagado é no destino. A origem só é lida.
//! Figurinhas ficam de fora (o Discord exige envio de arquivo em outro formato).

use crate::discord::{is_snowflake, sleep_cancellable, Client, API, CANCELLED};
use crate::extras::s;
use crate::AppState;
use base64::Engine;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

const ADMIN: u64 = 0x8;
const PAUSA: Duration = Duration::from_millis(350);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CloneCfg {
    pub token: String,
    pub origem: String,
    pub destino: String,
    /// apaga canais, cargos (e emojis, se copiar emojis) do destino antes
    pub apagar: bool,
    pub emojis: bool,
    pub nome_icone: bool,
    /// nome do servidor de destino, digitado pela pessoa
    pub confirmacao: String,
}

fn u(v: &Value, k: &str) -> u64 {
    v.get(k).and_then(|x| x.as_u64().or_else(|| x.as_str().and_then(|t| t.parse().ok()))).unwrap_or(0)
}
fn pos(v: &Value) -> i64 {
    v.get("position").and_then(Value::as_i64).unwrap_or(0)
}

/// Só as permissões de cargo (tipo 0) que viraram cargos no destino. As de pessoa
/// (tipo 1) não vão: as pessoas não são as mesmas.
fn mapear_overwrites(ch: &Value, cargos: &HashMap<String, String>) -> Vec<Value> {
    ch.get("permission_overwrites")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter(|o| u(o, "type") == 0)
                .filter_map(|o| {
                    cargos.get(s(o, "id")).map(|novo| json!({ "id": novo, "type": 0, "allow": o.get("allow").cloned().unwrap_or(json!("0")), "deny": o.get("deny").cloned().unwrap_or(json!("0")) }))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// Corpo do POST /guilds/{g}/channels a partir de um canal da origem.
fn corpo_canal(ch: &Value, tipo: u64, pai: Option<&String>, cargos: &HashMap<String, String>) -> Value {
    let mut m = Map::new();
    m.insert("name".into(), json!(s(ch, "name")));
    m.insert("type".into(), json!(tipo));
    m.insert("position".into(), json!(pos(ch)));
    m.insert("permission_overwrites".into(), json!(mapear_overwrites(ch, cargos)));
    if let Some(p) = pai {
        m.insert("parent_id".into(), json!(p));
    }
    if let Some(t) = ch.get("topic").and_then(Value::as_str) {
        m.insert("topic".into(), json!(t));
    }
    if ch.get("nsfw").and_then(Value::as_bool) == Some(true) {
        m.insert("nsfw".into(), json!(true));
    }
    if u(ch, "rate_limit_per_user") > 0 {
        m.insert("rate_limit_per_user".into(), json!(u(ch, "rate_limit_per_user")));
    }
    if tipo == 2 || tipo == 13 {
        // o destino pode não ter impulso: acima de 96 kbps o Discord recusa
        let br = u(ch, "bitrate");
        if br > 0 {
            m.insert("bitrate".into(), json!(br.min(96_000)));
        }
        if u(ch, "user_limit") > 0 {
            m.insert("user_limit".into(), json!(u(ch, "user_limit")));
        }
    }
    if tipo == 15 || tipo == 16 {
        if let Some(tags) = ch.get("available_tags").and_then(Value::as_array) {
            let t: Vec<Value> = tags.iter().map(|x| json!({ "name": s(x, "name"), "moderated": x.get("moderated").and_then(Value::as_bool).unwrap_or(false), "emoji_name": x.get("emoji_name") })).collect();
            m.insert("available_tags".into(), json!(t));
        }
    }
    Value::Object(m)
}

/// Tipo de canal parecido, pra quando o destino não aceita o original
/// (anúncios, palco e fórum precisam de servidor de comunidade).
fn tipo_reserva(tipo: u64) -> Option<u64> {
    match tipo {
        5 | 15 | 16 => Some(0),
        13 => Some(2),
        _ => None,
    }
}

/// Cargos que dá pra recriar: sem @everyone e sem os de bot/integração, do mais baixo pro mais alto.
fn cargos_para_criar(roles: &[Value], everyone: &str) -> Vec<Value> {
    let mut v: Vec<Value> = roles
        .iter()
        .filter(|r| s(r, "id") != everyone && r.get("managed").and_then(Value::as_bool) != Some(true))
        .cloned()
        .collect();
    v.sort_by_key(pos);
    v
}

fn mesmo_nome(a: &str, b: &str) -> bool {
    !a.trim().is_empty() && a.trim().to_lowercase() == b.trim().to_lowercase()
}

async fn baixar_data_uri(http: &reqwest::Client, url: &str) -> Option<String> {
    let r = http.get(url).send().await.ok()?;
    if !r.status().is_success() {
        return None;
    }
    let tipo = if url.contains(".gif") { "image/gif" } else { "image/png" };
    let b = r.bytes().await.ok()?;
    if b.len() > 256 * 1024 * 4 {
        return None;
    }
    Some(format!("data:{tipo};base64,{}", base64::engine::general_purpose::STANDARD.encode(&b)))
}

async fn do_clone(app: AppHandle, cfg: CloneCfg, cancel: Arc<AtomicBool>) -> Result<Value, String> {
    let (origem, destino) = (cfg.origem.trim().to_string(), cfg.destino.trim().to_string());
    if !is_snowflake(&origem) || !is_snowflake(&destino) {
        return Err("Escolha os dois servidores.".into());
    }
    if origem == destino {
        return Err("A origem e o destino são o mesmo servidor.".into());
    }
    let c = Client::new(&cfg.token, false, Some(app.clone()))?;
    let passo = |t: String, feito: usize, total: usize| {
        let _ = app.emit("clone-progress", json!({ "txt": t, "feito": feito, "total": total }));
    };

    // ---- travas
    passo("Conferindo os servidores…".into(), 0, 1);
    let eu: Value = c.get_json(&format!("{API}/users/@me"), &cancel).await?;
    let meus: Vec<Value> = c.get_json(&format!("{API}/users/@me/guilds?limit=200"), &cancel).await?;
    let achar = |id: &str| meus.iter().find(|g| s(g, "id") == id).cloned();
    let go = achar(&origem).ok_or("Você não está no servidor de origem.")?;
    let gd = achar(&destino).ok_or("Você não está no servidor de destino.")?;
    let dono = |g: &Value| g.get("owner").and_then(Value::as_bool) == Some(true);
    if !dono(&go) && u(&go, "permissions") & ADMIN == 0 {
        return Err("Só dá pra clonar um servidor seu ou onde você é administrador.".into());
    }
    let src: Value = c.get_json(&format!("{API}/guilds/{origem}"), &cancel).await?;
    let dst: Value = c.get_json(&format!("{API}/guilds/{destino}"), &cancel).await?;
    if !dono(&gd) || s(&dst, "owner_id") != s(&eu, "id") {
        return Err("O destino tem que ser um servidor seu (você precisa ser o dono).".into());
    }
    if !mesmo_nome(&cfg.confirmacao, s(&dst, "name")) {
        return Err(format!("Pra confirmar, digite o nome do servidor de destino exatamente: {}", s(&dst, "name")));
    }
    let src_ch: Vec<Value> = c.get_json(&format!("{API}/guilds/{origem}/channels"), &cancel).await?;
    let src_roles: Vec<Value> = src.get("roles").and_then(Value::as_array).cloned().unwrap_or_default();
    let src_emojis: Vec<Value> = src.get("emojis").and_then(Value::as_array).cloned().unwrap_or_default();

    let cargos_novos = cargos_para_criar(&src_roles, &origem);
    let categorias: Vec<&Value> = { let mut v: Vec<&Value> = src_ch.iter().filter(|x| u(x, "type") == 4).collect(); v.sort_by_key(|x| pos(x)); v };
    let outros: Vec<&Value> = { let mut v: Vec<&Value> = src_ch.iter().filter(|x| [0, 2, 5, 13, 15, 16].contains(&u(x, "type"))).collect(); v.sort_by_key(|x| pos(x)); v };

    let dst_ch: Vec<Value> = if cfg.apagar { c.get_json(&format!("{API}/guilds/{destino}/channels"), &cancel).await? } else { vec![] };
    let dst_roles: Vec<Value> = if cfg.apagar { cargos_para_criar(dst.get("roles").and_then(Value::as_array).map(Vec::as_slice).unwrap_or(&[]), &destino) } else { vec![] };
    let dst_emojis: Vec<Value> = if cfg.apagar && cfg.emojis { dst.get("emojis").and_then(Value::as_array).cloned().unwrap_or_default() } else { vec![] };

    let total = dst_ch.len() + dst_roles.len() + dst_emojis.len() + cargos_novos.len() + categorias.len() + outros.len() + if cfg.emojis { src_emojis.len() } else { 0 } + 2;
    let mut feito = 0usize;
    let mut avisos: Vec<String> = vec![];
    let mut erros = 0usize;

    // ---- 1. limpa o destino
    for ch in &dst_ch {
        feito += 1;
        passo(format!("Apagando canal #{} do destino…", s(ch, "name")), feito, total);
        if c.pedir("DELETE", &format!("{API}/channels/{}", s(ch, "id")), None, &cancel).await.is_err() {
            erros += 1;
        }
        sleep_cancellable(PAUSA, &cancel).await?;
    }
    for r in dst_roles.iter().rev() {
        feito += 1;
        passo(format!("Apagando cargo {} do destino…", s(r, "name")), feito, total);
        if c.pedir("DELETE", &format!("{API}/guilds/{destino}/roles/{}", s(r, "id")), None, &cancel).await.is_err() {
            erros += 1;
        }
        sleep_cancellable(PAUSA, &cancel).await?;
    }
    for e in &dst_emojis {
        feito += 1;
        passo(format!("Apagando emoji :{}: do destino…", s(e, "name")), feito, total);
        let _ = c.pedir("DELETE", &format!("{API}/guilds/{destino}/emojis/{}", s(e, "id")), None, &cancel).await;
        sleep_cancellable(PAUSA, &cancel).await?;
    }

    // ---- 2. cargos
    let mut cargos: HashMap<String, String> = HashMap::new();
    cargos.insert(origem.clone(), destino.clone()); // @everyone
    if let Some(ev) = src_roles.iter().find(|r| s(r, "id") == origem) {
        let _ = c.pedir("PATCH", &format!("{API}/guilds/{destino}/roles/{destino}"), Some(&json!({ "permissions": ev.get("permissions") })), &cancel).await;
    }
    let mut posicoes: Vec<Value> = vec![];
    for r in &cargos_novos {
        feito += 1;
        passo(format!("Criando cargo {}…", s(r, "name")), feito, total);
        let body = json!({ "name": s(r, "name"), "permissions": r.get("permissions"), "color": u(r, "color"), "hoist": r.get("hoist").and_then(Value::as_bool).unwrap_or(false), "mentionable": r.get("mentionable").and_then(Value::as_bool).unwrap_or(false) });
        match c.pedir("POST", &format!("{API}/guilds/{destino}/roles"), Some(&body), &cancel).await {
            Ok(novo) if is_snowflake(s(&novo, "id")) => {
                posicoes.push(json!({ "id": s(&novo, "id"), "position": pos(r) }));
                cargos.insert(s(r, "id").to_string(), s(&novo, "id").to_string());
            }
            Ok(_) => erros += 1,
            Err(e) if e == CANCELLED => return Err(e),
            Err(e) => { erros += 1; avisos.push(format!("cargo {}: {e}", s(r, "name"))); }
        }
        sleep_cancellable(PAUSA, &cancel).await?;
    }
    if !posicoes.is_empty() {
        let _ = c.pedir("PATCH", &format!("{API}/guilds/{destino}/roles"), Some(&json!(posicoes)), &cancel).await;
    }

    // ---- 3. categorias e canais
    let mut canais: HashMap<String, String> = HashMap::new();
    for ch in categorias.iter().chain(outros.iter()) {
        if cancel.load(Ordering::SeqCst) {
            return Err(CANCELLED.into());
        }
        feito += 1;
        let tipo = u(ch, "type");
        passo(format!("Criando {} {}…", if tipo == 4 { "categoria" } else { "canal" }, s(ch, "name")), feito, total);
        let pai = ch.get("parent_id").and_then(Value::as_str).and_then(|p| canais.get(p)).cloned();
        let url = format!("{API}/guilds/{destino}/channels");
        let mut res = c.pedir("POST", &url, Some(&corpo_canal(ch, tipo, pai.as_ref(), &cargos)), &cancel).await;
        if res.is_err() {
            if let Some(t2) = tipo_reserva(tipo) {
                res = c.pedir("POST", &url, Some(&corpo_canal(ch, t2, pai.as_ref(), &cargos)), &cancel).await;
                if res.is_ok() {
                    avisos.push(format!("#{} virou canal comum (o destino não é servidor de comunidade)", s(ch, "name")));
                }
            }
        }
        match res {
            Ok(novo) if is_snowflake(s(&novo, "id")) => { canais.insert(s(ch, "id").to_string(), s(&novo, "id").to_string()); }
            Ok(_) => erros += 1,
            Err(e) if e == CANCELLED => return Err(e),
            Err(e) => { erros += 1; avisos.push(format!("#{}: {e}", s(ch, "name"))); }
        }
        sleep_cancellable(PAUSA, &cancel).await?;
    }

    // ---- 4. configurações do servidor
    feito += 1;
    passo("Copiando as configurações do servidor…".into(), feito, total);
    let http = reqwest::Client::builder().https_only(true).timeout(Duration::from_secs(60)).build().map_err(|e| e.to_string())?;
    let mut conf = Map::new();
    for k in ["verification_level", "default_message_notifications", "explicit_content_filter", "afk_timeout"] {
        if let Some(v) = src.get(k).filter(|v| !v.is_null()) {
            conf.insert(k.into(), v.clone());
        }
    }
    for k in ["afk_channel_id", "system_channel_id"] {
        if let Some(novo) = src.get(k).and_then(Value::as_str).and_then(|id| canais.get(id)) {
            conf.insert(k.into(), json!(novo));
        }
    }
    if cfg.nome_icone {
        conf.insert("name".into(), json!(s(&src, "name")));
        let h = s(&src, "icon");
        if !h.is_empty() && h.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_') {
            let ext = if h.starts_with("a_") { "gif" } else { "png" };
            if let Some(img) = baixar_data_uri(&http, &format!("https://cdn.discordapp.com/icons/{origem}/{h}.{ext}?size=512")).await {
                conf.insert("icon".into(), json!(img));
            }
        }
    }
    if let Err(e) = c.pedir("PATCH", &format!("{API}/guilds/{destino}"), Some(&Value::Object(conf)), &cancel).await {
        avisos.push(format!("configurações: {e}"));
    }

    // ---- 5. emojis
    let mut emojis_ok = 0usize;
    if cfg.emojis {
        for e in &src_emojis {
            feito += 1;
            let id = s(e, "id");
            if !is_snowflake(id) {
                continue;
            }
            passo(format!("Copiando emoji :{}:…", s(e, "name")), feito, total);
            let ext = if e.get("animated").and_then(Value::as_bool) == Some(true) { "gif" } else { "png" };
            let Some(img) = baixar_data_uri(&http, &format!("https://cdn.discordapp.com/emojis/{id}.{ext}")).await else { erros += 1; continue };
            match c.pedir("POST", &format!("{API}/guilds/{destino}/emojis"), Some(&json!({ "name": s(e, "name"), "image": img })), &cancel).await {
                Ok(_) => emojis_ok += 1,
                Err(er) if er == CANCELLED => return Err(er),
                Err(er) => {
                    erros += 1;
                    if er.contains("Maximum") || er.contains("30008") {
                        avisos.push("emojis: o destino chegou no limite de emojis".into());
                        break;
                    }
                }
            }
            sleep_cancellable(PAUSA, &cancel).await?;
        }
    }

    feito = total;
    passo("Pronto.".into(), feito, total);
    avisos.truncate(12);
    Ok(json!({
        "origem": s(&src, "name"), "destino": s(&dst, "name"),
        "cargos": cargos.len() - 1, "canais": canais.len(), "emojis": emojis_ok,
        "erros": erros, "avisos": avisos,
    }))
}

/// Em segundo plano. Eventos: `clone-progress`, `clone-finished`, `clone-error`. Para parar: `stop_deletion`.
#[tauri::command]
pub async fn clonar_servidor(app: AppHandle, state: State<'_, AppState>, config: CloneCfg) -> Result<(), String> {
    if state.running.swap(true, Ordering::SeqCst) {
        return Err("Já existe uma tarefa em andamento.".into());
    }
    state.cancel.store(false, Ordering::SeqCst);
    let (cancel, running) = (state.cancel.clone(), state.running.clone());
    tauri::async_runtime::spawn(async move {
        let res = do_clone(app.clone(), config, cancel).await;
        running.store(false, Ordering::SeqCst);
        let _ = match res {
            Ok(v) => app.emit("clone-finished", v),
            Err(e) if e == CANCELLED => app.emit("clone-error", "Clonagem parada no meio. O destino ficou com o que já tinha sido feito."),
            Err(e) => app.emit("clone-error", e),
        };
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overwrites_so_de_cargo_mapeado() {
        let mut m = HashMap::new();
        m.insert("10".to_string(), "99".to_string());
        let ch = json!({ "permission_overwrites": [
            { "id": "10", "type": 0, "allow": "1024", "deny": "0" },
            { "id": "11", "type": 0, "allow": "1", "deny": "0" },
            { "id": "12", "type": 1, "allow": "8", "deny": "0" } ] });
        let v = mapear_overwrites(&ch, &m);
        assert_eq!(v.len(), 1);
        assert_eq!(v[0]["id"], "99");
        assert_eq!(v[0]["allow"], "1024");
    }

    #[test]
    fn canal_de_voz_limita_bitrate_e_leva_pai() {
        let ch = json!({ "name": "geral", "type": 2, "position": 3, "bitrate": 384000, "user_limit": 5 });
        let pai = "77".to_string();
        let b = corpo_canal(&ch, 2, Some(&pai), &HashMap::new());
        assert_eq!(b["bitrate"], 96000);
        assert_eq!(b["parent_id"], "77");
        assert_eq!(b["user_limit"], 5);
        assert!(b.get("topic").is_none());
    }

    #[test]
    fn cargos_sem_everyone_nem_bot_em_ordem() {
        let r = vec![
            json!({ "id": "1", "name": "@everyone", "position": 0 }),
            json!({ "id": "2", "name": "Mod", "position": 3 }),
            json!({ "id": "3", "name": "Bot", "position": 2, "managed": true }),
            json!({ "id": "4", "name": "Membro", "position": 1 }),
        ];
        let v = cargos_para_criar(&r, "1");
        assert_eq!(v.iter().map(|x| s(x, "name")).collect::<Vec<_>>(), vec!["Membro", "Mod"]);
    }

    #[test]
    fn confirmacao_e_reserva() {
        assert!(mesmo_nome(" Meu Servidor ", "meu servidor"));
        assert!(!mesmo_nome("", ""));
        assert!(!mesmo_nome("outro", "meu servidor"));
        assert_eq!(tipo_reserva(5), Some(0));
        assert_eq!(tipo_reserva(13), Some(2));
        assert_eq!(tipo_reserva(0), None);
    }
}
