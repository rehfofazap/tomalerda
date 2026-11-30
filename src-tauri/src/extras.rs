//! Extras de conta (ideias vindas do BrunnoClear): backup de mensagens, ver o
//! próprio perfil e exportar listas. Só LEITURA: nada aqui apaga nem envia.
//!
//! O token só vai para discord.com. Os anexos do backup vêm do CDN do Discord
//! e são baixados sem o token.

use crate::discord::{is_snowflake, Client, API, CANCELLED};
use crate::AppState;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};

const MAX_MESSAGES: usize = 500_000;
const MAX_MEDIA_BYTES: u64 = 100 * 1024 * 1024;
const DISCORD_EPOCH_MS: i64 = 1_420_070_400_000;

pub(crate) fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub(crate) fn dir_ok(p: &str) -> Result<PathBuf, String> {
    let d = PathBuf::from(p);
    if p.trim().is_empty() || !d.is_dir() {
        return Err("Escolha uma pasta que exista.".into());
    }
    Ok(d)
}

pub(crate) fn s<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(Value::as_str).unwrap_or("")
}

pub(crate) fn html_escape(t: &str) -> String {
    t.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// Nome de arquivo seguro: só letras, números, ponto, hífen e sublinhado.
pub fn safe_name(name: &str) -> String {
    let n: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
        .take(80)
        .collect();
    let n = n.trim_matches('.').to_string();
    if n.is_empty() { "arquivo".into() } else { n }
}

/// Só baixa anexo do CDN do Discord.
fn is_cdn(url: &str) -> bool {
    reqwest::Url::parse(url).is_ok_and(|u| {
        u.scheme() == "https" && matches!(u.host_str(), Some("cdn.discordapp.com") | Some("media.discordapp.net"))
    })
}

// ---------------------------------------------------------------------------
// Backup de mensagens
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupCfg {
    pub token: String,
    pub is_bot: bool,
    pub channel_id: String,
    pub only_mine: bool,
    /// `json` | `txt` | `html`
    pub format: String,
    pub with_media: bool,
    pub out_dir: String,
}

fn render_txt(msgs: &[Value]) -> String {
    let mut out = String::new();
    for m in msgs {
        let who = m.get("author").map(|a| s(a, "username")).unwrap_or("?");
        out.push_str(&format!("[{}] {}: {}\n", s(m, "timestamp"), who, s(m, "content")));
        for a in m.get("attachments").and_then(Value::as_array).into_iter().flatten() {
            out.push_str(&format!("    anexo: {}\n", s(a, "url")));
        }
    }
    out
}

fn render_html(msgs: &[Value], title: &str) -> String {
    let mut out = format!(
        "<!doctype html><meta charset=utf-8><title>{t}</title><style>body{{background:#111;color:#ddd;font:14px system-ui;max-width:820px;margin:24px auto;padding:0 16px}}\
         .m{{padding:8px 0;border-bottom:1px solid #222}}.a{{color:#fff;font-weight:600}}.t{{color:#777;font-size:12px;margin-left:8px}}\
         .f{{color:#8ab4ff;font-size:13px}}pre{{white-space:pre-wrap;margin:4px 0;font:inherit}}</style><h2>{t}</h2>",
        t = html_escape(title)
    );
    for m in msgs {
        let who = m.get("author").map(|a| s(a, "username")).unwrap_or("?");
        out.push_str(&format!(
            "<div class=m><span class=a>{}</span><span class=t>{}</span><pre>{}</pre>",
            html_escape(who),
            html_escape(s(m, "timestamp")),
            html_escape(s(m, "content"))
        ));
        for a in m.get("attachments").and_then(Value::as_array).into_iter().flatten() {
            let file = a.get("local").and_then(Value::as_str).unwrap_or("");
            let label = html_escape(s(a, "filename"));
            if file.is_empty() {
                out.push_str(&format!("<div class=f>{label}</div>"));
            } else {
                out.push_str(&format!("<div class=f><a href=\"{}\">{label}</a></div>", html_escape(file)));
            }
        }
        out.push_str("</div>");
    }
    out
}

async fn download_media(msgs: &mut [Value], folder: &Path, app: &AppHandle, cancel: &AtomicBool) -> Result<usize, String> {
    let http = reqwest::Client::builder()
        .https_only(true)
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(folder.join("midias")).map_err(|e| e.to_string())?;
    let mut saved = 0;
    for m in msgs.iter_mut() {
        let mid = s(m, "id").to_string();
        let Some(list) = m.get_mut("attachments").and_then(Value::as_array_mut) else { continue };
        for a in list.iter_mut() {
            if cancel.load(Ordering::SeqCst) {
                return Err(CANCELLED.into());
            }
            let url = s(a, "url").to_string();
            if !is_cdn(&url) {
                continue;
            }
            let big = a.get("size").and_then(Value::as_u64).unwrap_or(0) > MAX_MEDIA_BYTES;
            if big {
                continue;
            }
            let name = format!("{mid}_{}", safe_name(s(a, "filename")));
            let ok = async {
                let resp = http.get(&url).send().await.ok()?;
                if !resp.status().is_success() {
                    return None;
                }
                let bytes = resp.bytes().await.ok()?;
                if bytes.len() as u64 > MAX_MEDIA_BYTES {
                    return None;
                }
                std::fs::write(folder.join("midias").join(&name), &bytes).ok()
            }
            .await;
            if ok.is_some() {
                a["local"] = json!(format!("midias/{name}"));
                saved += 1;
                let _ = app.emit("backup-progress", json!({ "phase": "media", "media": saved }));
            }
        }
    }
    Ok(saved)
}

async fn do_backup(app: AppHandle, cfg: BackupCfg, cancel: Arc<AtomicBool>) -> Result<Value, String> {
    if !is_snowflake(&cfg.channel_id) {
        return Err("O ID do canal é inválido (só números).".into());
    }
    if !matches!(cfg.format.as_str(), "json" | "txt" | "html") {
        return Err("Formato inválido.".into());
    }
    let out_dir = dir_ok(&cfg.out_dir)?;
    let client = Client::new(&cfg.token, cfg.is_bot, Some(app.clone()))?;
    let me = client.me().await?;

    let mut all: Vec<Value> = Vec::new();
    let mut before: Option<String> = None;
    loop {
        let mut url = format!("{API}/channels/{}/messages?limit=100", cfg.channel_id);
        if let Some(b) = &before {
            url.push_str(&format!("&before={b}"));
        }
        let page: Vec<Value> = client.get_json(&url, &cancel).await?;
        let Some(last) = page.last() else { break };
        before = Some(s(last, "id").to_string());
        let n = page.len();
        for m in page {
            let mine = m.get("author").map(|a| s(a, "id") == me.id).unwrap_or(false);
            if !cfg.only_mine || mine {
                all.push(m);
            }
        }
        let _ = app.emit("backup-progress", json!({ "phase": "messages", "saved": all.len() }));
        if n < 100 || all.len() >= MAX_MESSAGES {
            break;
        }
        tokio::time::sleep(Duration::from_millis(300)).await;
    }
    all.reverse(); // do mais antigo para o mais novo

    let folder = out_dir.join(format!("tomalerda-backup-{}-{}", cfg.channel_id, now_secs()));
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let media = if cfg.with_media { download_media(&mut all, &folder, &app, &cancel).await? } else { 0 };

    let (file, body) = match cfg.format.as_str() {
        "json" => ("mensagens.json", serde_json::to_string_pretty(&all).map_err(|e| e.to_string())?),
        "txt" => ("mensagens.txt", render_txt(&all)),
        _ => ("mensagens.html", render_html(&all, &format!("Backup do canal {}", cfg.channel_id))),
    };
    std::fs::write(folder.join(file), body).map_err(|e| e.to_string())?;
    Ok(json!({ "path": folder.display().to_string(), "messages": all.len(), "media": media }))
}

/// Faz o backup em segundo plano. Eventos: `backup-progress`, `backup-finished`, `backup-error`.
/// Para parar, o app usa o mesmo `stop_deletion`.
#[tauri::command]
pub async fn backup_messages(app: AppHandle, state: State<'_, AppState>, config: BackupCfg) -> Result<(), String> {
    if state.running.swap(true, Ordering::SeqCst) {
        return Err("Já existe uma tarefa em andamento.".into());
    }
    state.cancel.store(false, Ordering::SeqCst);
    let (cancel, running) = (state.cancel.clone(), state.running.clone());
    tauri::async_runtime::spawn(async move {
        let res = do_backup(app.clone(), config, cancel).await;
        running.store(false, Ordering::SeqCst);
        let _ = match res {
            Ok(v) => app.emit("backup-finished", v),
            Err(e) if e == CANCELLED => app.emit("backup-error", "Backup cancelado."),
            Err(e) => app.emit("backup-error", e),
        };
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// Perfil da conta
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct Connection {
    pub kind: String,
    pub name: String,
    pub verified: bool,
}

#[derive(Serialize)]
pub struct Profile {
    pub id: String,
    pub username: String,
    pub global_name: Option<String>,
    pub avatar_url: Option<String>,
    pub banner_url: Option<String>,
    pub accent_color: Option<u64>,
    pub premium: String,
    pub badges: Vec<String>,
    pub created_ms: i64,
    pub mfa: bool,
    pub locale: String,
    pub connections: Vec<Connection>,
    pub friends: Option<usize>,
    pub guilds: Option<String>,
}

const BADGES: &[(u64, &str)] = &[
    (1, "Equipe Discord"), (2, "Parceiro"), (4, "HypeSquad Events"), (8, "Caçador de bugs"),
    (64, "HypeSquad Bravery"), (128, "HypeSquad Brilliance"), (256, "HypeSquad Balance"),
    (512, "Apoiador antigo"), (16384, "Caçador de bugs (ouro)"), (131072, "Dev de bot verificado"),
    (262144, "Moderador certificado"), (4194304, "Desenvolvedor ativo"),
];

pub fn badges_from(flags: u64) -> Vec<String> {
    BADGES.iter().filter(|(bit, _)| flags & bit != 0).map(|(_, n)| n.to_string()).collect()
}

pub fn created_ms(id: &str) -> i64 {
    id.parse::<u64>().map(|n| (n >> 22) as i64 + DISCORD_EPOCH_MS).unwrap_or(0)
}

#[tauri::command]
pub async fn my_profile(token: String, is_bot: bool) -> Result<Profile, String> {
    let c = Client::new(&token, is_bot, None)?;
    let never = AtomicBool::new(false);
    let me: Value = c.get_json(&format!("{API}/users/@me"), &never).await?;
    let id = s(&me, "id").to_string();
    let flags = me.get("public_flags").and_then(Value::as_u64).unwrap_or(0);
    let premium = match me.get("premium_type").and_then(Value::as_u64).unwrap_or(0) {
        1 => "Nitro Classic",
        2 => "Nitro",
        3 => "Nitro Basic",
        _ => "Sem Nitro",
    };
    let avatar_url = me
        .get("avatar")
        .and_then(Value::as_str)
        .map(|h| format!("https://cdn.discordapp.com/avatars/{id}/{h}.{}?size=256", if h.starts_with("a_") { "gif" } else { "png" }));
    let banner_url = me
        .get("banner")
        .and_then(Value::as_str)
        .filter(|h| h.chars().all(|c| c.is_ascii_alphanumeric() || c == '_'))
        .map(|h| format!("https://cdn.discordapp.com/banners/{id}/{h}.{}?size=600", if h.starts_with("a_") { "gif" } else { "png" }));
    let accent_color = me.get("accent_color").and_then(Value::as_u64).or_else(|| me.get("banner_color").and_then(Value::as_str).and_then(|c| u64::from_str_radix(c.trim_start_matches('#'), 16).ok()));
    // Conexões, amigos e servidores: bots não têm acesso, então falhar aqui não é erro.
    let connections = c
        .get_json::<Vec<Value>>(&format!("{API}/users/@me/connections"), &never)
        .await
        .map(|v| {
            v.iter()
                .map(|x| Connection { kind: s(x, "type").into(), name: s(x, "name").into(), verified: x.get("verified").and_then(Value::as_bool).unwrap_or(false) })
                .collect()
        })
        .unwrap_or_default();
    let friends = c
        .get_json::<Vec<Value>>(&format!("{API}/users/@me/relationships"), &never)
        .await
        .ok()
        .map(|v| v.iter().filter(|r| r.get("type").and_then(Value::as_u64) == Some(1)).count());
    let guilds = c
        .get_json::<Vec<Value>>(&format!("{API}/users/@me/guilds?limit=200"), &never)
        .await
        .ok()
        .map(|v| if v.len() >= 200 { "200+".to_string() } else { v.len().to_string() });
    Ok(Profile {
        username: s(&me, "username").into(),
        global_name: me.get("global_name").and_then(Value::as_str).map(String::from),
        avatar_url,
        banner_url,
        accent_color,
        premium: premium.into(),
        badges: badges_from(flags),
        created_ms: created_ms(&id),
        mfa: me.get("mfa_enabled").and_then(Value::as_bool).unwrap_or(false),
        locale: s(&me, "locale").into(),
        id,
        connections,
        friends,
        guilds,
    })
}

// ---------------------------------------------------------------------------
// Insígnias (com os ícones oficiais do CDN do Discord)
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct Badge {
    pub id: String,
    pub description: String,
    pub icon_url: Option<String>,
    pub link: Option<String>,
}

#[derive(Serialize)]
pub struct BadgeProfile {
    pub id: String,
    pub username: String,
    pub global_name: Option<String>,
    pub avatar_url: Option<String>,
    pub badges: Vec<Badge>,
    /// Nitro desde (ISO), se o perfil mostrar
    pub premium_since: Option<String>,
    /// Impulsionando servidores desde (ISO)
    pub boost_since: Option<String>,
    pub created_ms: i64,
    pub bio: Option<String>,
    /// false = o perfil completo não veio (bot ou sem acesso); só os selos públicos
    pub full: bool,
}

/// Ícone de insígnia só se o hash for limpo (vira URL do CDN do Discord).
fn badge_icon(hash: &str) -> Option<String> {
    (!hash.is_empty() && hash.len() <= 64 && hash.bytes().all(|b| b.is_ascii_alphanumeric()))
        .then(|| format!("https://cdn.discordapp.com/badge-icons/{hash}.png"))
}

fn opt_str(v: &Value, k: &str) -> Option<String> {
    v.get(k).and_then(Value::as_str).filter(|s| !s.is_empty()).map(String::from)
}

#[tauri::command]
pub async fn user_badges(token: String, is_bot: bool, user_id: String) -> Result<BadgeProfile, String> {
    let id = user_id.trim().to_string();
    if !is_snowflake(&id) {
        return Err("O ID tem só números (15 a 21).".into());
    }
    let c = Client::new(&token, is_bot, None)?;
    let never = AtomicBool::new(false);
    let avatar = |u: &Value| opt_str(u, "avatar").map(|h| format!("https://cdn.discordapp.com/avatars/{}/{h}.png?size=128", s(u, "id")));

    // perfil completo (conta de usuário): traz as insígnias com ícone, Nitro e impulso
    if !is_bot {
        let url = format!("{API}/users/{id}/profile?with_mutual_guilds=false&with_mutual_friends=false");
        if let Ok(p) = c.get_json::<Value>(&url, &never).await {
            let u = p.get("user").cloned().unwrap_or(Value::Null);
            let badges = p
                .get("badges")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .map(|b| Badge {
                    id: s(b, "id").into(),
                    description: s(b, "description").into(),
                    icon_url: badge_icon(s(b, "icon")),
                    link: opt_str(b, "link").filter(|l| l.starts_with("https://")),
                })
                .collect();
            return Ok(BadgeProfile {
                username: s(&u, "username").into(),
                global_name: opt_str(&u, "global_name"),
                avatar_url: avatar(&u),
                badges,
                premium_since: opt_str(&p, "premium_since"),
                boost_since: opt_str(&p, "premium_guild_since"),
                created_ms: created_ms(&id),
                bio: p.get("user_profile").and_then(|x| opt_str(x, "bio")).or_else(|| opt_str(&u, "bio")),
                full: true,
                id,
            });
        }
    }
    // sem o perfil completo: só os selos públicos (sem ícone)
    let u: Value = c.get_json(&format!("{API}/users/{id}"), &never).await?;
    let flags = u.get("public_flags").and_then(Value::as_u64).unwrap_or(0);
    Ok(BadgeProfile {
        username: s(&u, "username").into(),
        global_name: opt_str(&u, "global_name"),
        avatar_url: avatar(&u),
        badges: badges_from(flags).into_iter().map(|n| Badge { id: n.clone(), description: n, icon_url: None, link: None }).collect(),
        premium_since: None,
        boost_since: None,
        created_ms: created_ms(&id),
        bio: None,
        full: false,
        id,
    })
}

/// Tudo sobre as SUAS insígnias, Nitro e impulsos. Só leitura.
/// As contas de "quando sobe de nível" ficam no JS (js/16-nitro.js).
#[tauri::command]
pub async fn minhas_insignias(token: String, is_bot: bool) -> Result<Value, String> {
    if is_bot {
        return Err("Bots não têm Nitro nem insígnias de perfil.".into());
    }
    let c = Client::new(&token, false, None)?;
    let never = AtomicBool::new(false);
    let me: Value = c.get_json(&format!("{API}/users/@me"), &never).await?;
    let id = s(&me, "id").to_string();
    let perfil: Value = c
        .get_json(&format!("{API}/users/{id}/profile?with_mutual_guilds=false&with_mutual_friends=false"), &never)
        .await
        .unwrap_or(Value::Null);
    let badges: Vec<Value> = perfil
        .get("badges")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .map(|b| json!({ "id": s(b, "id"), "description": s(b, "description"), "icon_url": badge_icon(s(b, "icon")) }))
        .collect();

    // assinatura do Nitro: quando renova / vence (premium = type 1)
    let subs: Vec<Value> = c.get_json(&format!("{API}/users/@me/billing/subscriptions"), &never).await.unwrap_or_default();
    let assinatura = subs
        .iter()
        .filter(|x| x.get("type").and_then(Value::as_u64) == Some(1))
        .min_by_key(|x| x.get("status").and_then(Value::as_u64).unwrap_or(9))
        .map(|x| {
            json!({
                "status": x.get("status"),
                "inicio_periodo": opt_str(x, "current_period_start"),
                "fim_periodo": opt_str(x, "current_period_end"),
                "cancelada_em": opt_str(x, "canceled_at"),
                "teste_ate": opt_str(x, "trial_ends_at"),
                "criada": opt_str(x, "created_at"),
            })
        });

    // impulsos: em quais servidores e quando cada um pode ser trocado
    let slots: Vec<Value> = c.get_json(&format!("{API}/users/@me/guilds/premium/subscription-slots"), &never).await.unwrap_or_default();
    let guilds: Vec<Value> = if slots.is_empty() {
        Vec::new()
    } else {
        c.get_json(&format!("{API}/users/@me/guilds?limit=200"), &never).await.unwrap_or_default()
    };
    let nome_guild = |gid: &str| guilds.iter().find(|g| s(g, "id") == gid).map(|g| s(g, "name").to_string());
    let impulsos: Vec<Value> = slots
        .iter()
        .map(|sl| {
            let sub = sl.get("premium_guild_subscription").filter(|v| !v.is_null());
            let gid = sub.map(|v| s(v, "guild_id").to_string()).unwrap_or_default();
            json!({
                "servidor": if gid.is_empty() { None } else { Some(nome_guild(&gid).unwrap_or_else(|| "Servidor que você saiu".into())) },
                "troca_em": opt_str(sl, "cooldown_ends_at"),
                "cancelado": sl.get("canceled").and_then(Value::as_bool).unwrap_or(false),
            })
        })
        .collect();

    Ok(json!({
        "id": id,
        "premium_type": me.get("premium_type").and_then(Value::as_u64).unwrap_or(0),
        "badges": badges,
        "premium_since": opt_str(&perfil, "premium_since"),
        "boost_since": opt_str(&perfil, "premium_guild_since"),
        "assinatura": assinatura,
        "impulsos": impulsos,
        "created_ms": created_ms(&id),
    }))
}

// ---------------------------------------------------------------------------
// Exportar listas (amigos e servidores)
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn export_list(token: String, is_bot: bool, kind: String, out_dir: String) -> Result<String, String> {
    let dir = dir_ok(&out_dir)?;
    let c = Client::new(&token, is_bot, None)?;
    let never = AtomicBool::new(false);
    let (rows, label): (Vec<Value>, &str) = match kind.as_str() {
        "friends" => {
            let rel: Vec<Value> = c.get_json(&format!("{API}/users/@me/relationships"), &never).await?;
            let rows = rel
                .iter()
                .filter(|r| r.get("type").and_then(Value::as_u64) == Some(1))
                .map(|r| {
                    let u = r.get("user").cloned().unwrap_or(Value::Null);
                    json!({ "id": s(&u, "id"), "username": s(&u, "username"), "global_name": u.get("global_name"), "since": r.get("since") })
                })
                .collect();
            (rows, "amigos")
        }
        "guilds" => {
            let g: Vec<Value> = c.get_json(&format!("{API}/users/@me/guilds?limit=200"), &never).await?;
            let rows = g
                .iter()
                .map(|x| json!({ "id": s(x, "id"), "name": s(x, "name"), "owner": x.get("owner") }))
                .collect();
            (rows, "servidores")
        }
        _ => return Err("Escolha amigos ou servidores.".into()),
    };
    let path = dir.join(format!("tomalerda-{label}-{}.json", now_secs()));
    std::fs::write(&path, serde_json::to_string_pretty(&rows).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_names_are_safe() {
        assert_eq!(safe_name("../../x y.png"), "_.._x_y.png");
        assert!(!safe_name("a/b\\c:d.png").contains(['/', '\\', ':']));
        assert_eq!(safe_name("..."), "arquivo");
    }

    #[test]
    fn only_discord_cdn() {
        assert!(is_cdn("https://cdn.discordapp.com/attachments/1/2/a.png"));
        assert!(is_cdn("https://media.discordapp.net/attachments/1/2/a.png"));
        assert!(!is_cdn("http://cdn.discordapp.com/a.png"));
        assert!(!is_cdn("https://cdn.discordapp.com.evil.com/a.png"));
        assert!(!is_cdn("https://evil.com/cdn.discordapp.com"));
    }

    #[test]
    fn badges_and_age() {
        assert_eq!(badges_from(64 | 4194304), vec!["HypeSquad Bravery", "Desenvolvedor ativo"]);
        assert_eq!(created_ms("175928847299117063"), 1_462_015_105_796);
    }

    #[test]
    fn badge_icons_only_clean_hashes() {
        assert_eq!(badge_icon("2ba85e8026a8614b640c2837bcdfe21b").as_deref(), Some("https://cdn.discordapp.com/badge-icons/2ba85e8026a8614b640c2837bcdfe21b.png"));
        assert_eq!(badge_icon("../x"), None);
        assert_eq!(badge_icon(""), None);
    }

    #[test]
    fn html_is_escaped() {
        let m = vec![json!({"author":{"username":"<b>x"},"content":"<script>alert(1)</script>","timestamp":"t"})];
        let h = render_html(&m, "t");
        assert!(!h.contains("<script>") && h.contains("&lt;script&gt;"));
    }
}

/// Alguns amigos com foto (pra caixa "meus amigos" do tema Recados): total + até 9.
#[tauri::command]
pub async fn amigos_vitrine(token: String) -> Result<Value, String> {
    let c = Client::new(&token, false, None)?;
    let never = AtomicBool::new(false);
    let rels: Vec<Value> = c.get_json(&format!("{API}/users/@me/relationships"), &never).await?;
    let amigos: Vec<&Value> = rels.iter().filter(|r| r.get("type").and_then(Value::as_u64) == Some(1)).collect();
    let lista: Vec<Value> = amigos
        .iter()
        .take(9)
        .filter_map(|r| r.get("user"))
        .map(|u| {
            let id = s(u, "id");
            let nome = u.get("global_name").and_then(Value::as_str).filter(|x| !x.is_empty()).unwrap_or(s(u, "username"));
            let avatar = u
                .get("avatar")
                .and_then(Value::as_str)
                .filter(|h| h.chars().all(|c| c.is_ascii_alphanumeric() || c == '_'))
                .map(|h| format!("https://cdn.discordapp.com/avatars/{id}/{h}.png?size=128"));
            serde_json::json!({ "id": id, "nome": nome, "avatar": avatar })
        })
        .collect();
    Ok(serde_json::json!({ "total": amigos.len(), "lista": lista }))
}

/// Quantas conversas privadas (PVs e grupos) estão abertas: o número de "recados" do tema Recados.
#[tauri::command]
pub async fn contar_pvs(token: String) -> Result<usize, String> {
    let c = Client::new(&token, false, None)?;
    let never = AtomicBool::new(false);
    let v: Vec<Value> = c.get_json(&format!("{API}/users/@me/channels"), &never).await?;
    Ok(v.len())
}
