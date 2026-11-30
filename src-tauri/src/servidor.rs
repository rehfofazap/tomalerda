//! Backup de servidor: salva a ESTRUTURA de um servidor em que a conta está
//! (nome, ícone, cargos, categorias, canais, permissões, emojis e figurinhas).
//! Só LEITURA: nada no Discord é criado, mudado ou apagado.
//!
//! Sai uma pasta com `servidor.json` (tudo, pra guardar ou restaurar depois),
//! `resumo.html` (pra ler) e as imagens em `imagens/`, `emojis/` e `figurinhas/`.

use crate::discord::{is_snowflake, Client, API, CANCELLED};
use crate::extras::{dir_ok, html_escape, now_secs, s, safe_name};
use crate::AppState;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

const MAX_IMG: u64 = 20 * 1024 * 1024;

#[derive(Serialize)]
pub struct Servidor {
    pub id: String,
    pub name: String,
    pub icon_url: Option<String>,
    pub owner: bool,
    /// dono ou com a permissão Administrador
    pub admin: bool,
}

/// Servidores da conta, pra escolher numa lista.
#[tauri::command]
pub async fn listar_servidores(token: String, is_bot: bool) -> Result<Vec<Servidor>, String> {
    let c = Client::new(&token, is_bot, None)?;
    let never = AtomicBool::new(false);
    let g: Vec<Value> = c.get_json(&format!("{API}/users/@me/guilds?limit=200"), &never).await?;
    let mut out: Vec<Servidor> = g
        .iter()
        .map(|x| Servidor {
            id: s(x, "id").into(),
            name: s(x, "name").into(),
            icon_url: x.get("icon").and_then(Value::as_str).map(|h| format!("https://cdn.discordapp.com/icons/{}/{h}.png?size=64", s(x, "id"))),
            owner: x.get("owner").and_then(Value::as_bool).unwrap_or(false),
            admin: x.get("owner").and_then(Value::as_bool).unwrap_or(false)
                || x.get("permissions").and_then(Value::as_str).and_then(|p| p.parse::<u64>().ok()).is_some_and(|p| p & 0x8 != 0),
        })
        .collect();
    out.sort_by_key(|x| x.name.to_lowercase());
    Ok(out)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SrvBackupCfg {
    pub token: String,
    pub is_bot: bool,
    pub guild_id: String,
    pub with_images: bool,
    pub out_dir: String,
}

fn hash_ok(h: &str) -> bool {
    !h.is_empty() && h.len() <= 80 && h.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
}

async fn baixar(http: &reqwest::Client, url: &str, dest: &Path) -> bool {
    let Ok(resp) = http.get(url).send().await else { return false };
    if !resp.status().is_success() {
        return false;
    }
    let Ok(bytes) = resp.bytes().await else { return false };
    if bytes.len() as u64 > MAX_IMG {
        return false;
    }
    std::fs::write(dest, &bytes).is_ok()
}

const TIPOS: &[(u64, &str)] = &[(0, "texto"), (2, "voz"), (4, "categoria"), (5, "anúncios"), (13, "palco"), (15, "fórum"), (16, "mídia")];

fn tipo(n: u64) -> &'static str {
    TIPOS.iter().find(|(k, _)| *k == n).map(|(_, v)| *v).unwrap_or("outro")
}

fn cor(n: u64) -> String {
    if n == 0 { "#99aab5".into() } else { format!("#{n:06x}") }
}

fn resumo_html(g: &Value, roles: &[Value], chans: &[Value], emojis: &[Value], stickers: &[Value]) -> String {
    let nome = html_escape(s(g, "name"));
    let mut h = format!(
        "<!doctype html><meta charset=utf-8><title>{nome}</title><style>body{{background:#111214;color:#dbdee1;font:14px system-ui;max-width:900px;margin:24px auto;padding:0 16px}}\
         h1{{margin:0 0 4px}}h2{{margin:28px 0 8px;font-size:16px;color:#fff}}.sub{{color:#949ba4}}.cat{{margin:14px 0 4px;color:#949ba4;font-size:12px;font-weight:700;text-transform:uppercase}}\
         .ch{{padding:3px 0 3px 14px}}.ch small{{color:#80848e;margin-left:6px}}.r{{display:inline-flex;align-items:center;gap:6px;margin:3px 10px 3px 0}}.r i{{width:10px;height:10px;border-radius:50%;display:inline-block}}\
         .em{{display:inline-flex;flex-direction:column;align-items:center;width:84px;margin:4px;font-size:11px;color:#949ba4;word-break:break-all}}.em img{{width:40px;height:40px;object-fit:contain}}</style>\
         <h1>{nome}</h1><div class=sub>ID {} · backup feito pelo tomalerda</div>",
        html_escape(s(g, "id"))
    );
    if let Some(d) = g.get("description").and_then(Value::as_str) {
        h.push_str(&format!("<p>{}</p>", html_escape(d)));
    }
    // canais por categoria
    h.push_str(&format!("<h2>Canais ({})</h2>", chans.iter().filter(|c| c.get("type").and_then(Value::as_u64) != Some(4)).count()));
    let pos = |c: &Value| c.get("position").and_then(Value::as_i64).unwrap_or(0);
    let mut cats: Vec<&Value> = chans.iter().filter(|c| c.get("type").and_then(Value::as_u64) == Some(4)).collect();
    cats.sort_by_key(|c| pos(c));
    let linha = |c: &Value| {
        let t = c.get("type").and_then(Value::as_u64).unwrap_or(0);
        let extra = c.get("topic").and_then(Value::as_str).map(|t| format!("<small>{}</small>", html_escape(t))).unwrap_or_default();
        format!("<div class=ch>{} <b>{}</b> <small>({})</small>{extra}</div>", if t == 2 || t == 13 { "🔊" } else { "#" }, html_escape(s(c, "name")), tipo(t))
    };
    let mut soltos: Vec<&Value> = chans.iter().filter(|c| c.get("type").and_then(Value::as_u64) != Some(4) && c.get("parent_id").and_then(Value::as_str).is_none()).collect();
    soltos.sort_by_key(|c| pos(c));
    for c in soltos {
        h.push_str(&linha(c));
    }
    for cat in cats {
        h.push_str(&format!("<div class=cat>{}</div>", html_escape(s(cat, "name"))));
        let mut filhos: Vec<&Value> = chans.iter().filter(|c| c.get("parent_id").and_then(Value::as_str) == Some(s(cat, "id"))).collect();
        filhos.sort_by_key(|c| pos(c));
        for c in filhos {
            h.push_str(&linha(c));
        }
    }
    // cargos
    let mut rs: Vec<&Value> = roles.iter().collect();
    rs.sort_by_key(|r| -r.get("position").and_then(Value::as_i64).unwrap_or(0));
    h.push_str(&format!("<h2>Cargos ({})</h2>", rs.len()));
    for r in rs {
        h.push_str(&format!("<span class=r><i style=\"background:{}\"></i>{}</span>", cor(r.get("color").and_then(Value::as_u64).unwrap_or(0)), html_escape(s(r, "name"))));
    }
    // emojis e figurinhas
    for (titulo, lista, pasta) in [("Emojis", emojis, "emojis"), ("Figurinhas", stickers, "figurinhas")] {
        if lista.is_empty() {
            continue;
        }
        h.push_str(&format!("<h2>{titulo} ({})</h2>", lista.len()));
        for e in lista {
            let arq = e.get("_arquivo").and_then(Value::as_str).map(|a| format!("<img src=\"{pasta}/{}\" alt=\"\">", html_escape(a))).unwrap_or_default();
            h.push_str(&format!("<span class=em>{arq}{}</span>", html_escape(s(e, "name"))));
        }
    }
    h
}

async fn do_backup(app: AppHandle, cfg: SrvBackupCfg, cancel: Arc<AtomicBool>) -> Result<Value, String> {
    let gid = cfg.guild_id.trim().to_string();
    if !is_snowflake(&gid) {
        return Err("O ID do servidor é inválido (só números).".into());
    }
    let out_dir = dir_ok(&cfg.out_dir)?;
    let c = Client::new(&cfg.token, cfg.is_bot, Some(app.clone()))?;
    let passo = |t: &str| {
        let _ = app.emit("srvbk-progress", t);
    };

    passo("Lendo o servidor…");
    let g: Value = c.get_json(&format!("{API}/guilds/{gid}?with_counts=true"), &cancel).await.map_err(|e| format!("Não consegui ler o servidor (você está nele?): {e}"))?;
    passo("Lendo canais…");
    let chans: Vec<Value> = c.get_json(&format!("{API}/guilds/{gid}/channels"), &cancel).await?;
    let roles: Vec<Value> = g.get("roles").and_then(Value::as_array).cloned().unwrap_or_default();
    let mut emojis: Vec<Value> = g.get("emojis").and_then(Value::as_array).cloned().unwrap_or_default();
    let mut stickers: Vec<Value> = match g.get("stickers").and_then(Value::as_array) {
        Some(a) => a.clone(),
        None => c.get_json(&format!("{API}/guilds/{gid}/stickers"), &cancel).await.unwrap_or_default(),
    };

    let pasta = out_dir.join(format!("tomalerda-servidor-{}-{}", safe_name(s(&g, "name")), now_secs()));
    std::fs::create_dir_all(&pasta).map_err(|e| e.to_string())?;

    let mut imagens = 0usize;
    if cfg.with_images {
        let http = reqwest::Client::builder().https_only(true).timeout(Duration::from_secs(60)).build().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(pasta.join("imagens")).map_err(|e| e.to_string())?;
        for (campo, rota) in [("icon", "icons"), ("banner", "banners"), ("splash", "splashes"), ("discovery_splash", "discovery-splashes")] {
            let h = s(&g, campo);
            if !hash_ok(h) {
                continue;
            }
            let ext = if h.starts_with("a_") { "gif" } else { "png" };
            if baixar(&http, &format!("https://cdn.discordapp.com/{rota}/{gid}/{h}.{ext}?size=1024"), &pasta.join("imagens").join(format!("{campo}.{ext}"))).await {
                imagens += 1;
            }
        }
        if !emojis.is_empty() {
            std::fs::create_dir_all(pasta.join("emojis")).map_err(|e| e.to_string())?;
        }
        let total = emojis.len();
        for (i, e) in emojis.iter_mut().enumerate() {
            if cancel.load(Ordering::SeqCst) {
                return Err(CANCELLED.into());
            }
            let id = s(e, "id").to_string();
            if !is_snowflake(&id) {
                continue;
            }
            let ext = if e.get("animated").and_then(Value::as_bool).unwrap_or(false) { "gif" } else { "png" };
            let arq = format!("{}_{id}.{ext}", safe_name(s(e, "name")));
            passo(&format!("Baixando emojis… {}/{total}", i + 1));
            if baixar(&http, &format!("https://cdn.discordapp.com/emojis/{id}.{ext}"), &pasta.join("emojis").join(&arq)).await {
                e["_arquivo"] = json!(arq);
                imagens += 1;
            }
        }
        if !stickers.is_empty() {
            std::fs::create_dir_all(pasta.join("figurinhas")).map_err(|e| e.to_string())?;
        }
        for st in stickers.iter_mut() {
            if cancel.load(Ordering::SeqCst) {
                return Err(CANCELLED.into());
            }
            let id = s(st, "id").to_string();
            // formato 3 = Lottie (json); 4 = GIF; o resto PNG/APNG
            let ext = match st.get("format_type").and_then(Value::as_u64) {
                Some(3) => "json",
                Some(4) => "gif",
                _ => "png",
            };
            if !is_snowflake(&id) {
                continue;
            }
            let arq = format!("{}_{id}.{ext}", safe_name(s(st, "name")));
            let url = if ext == "gif" { format!("https://media.discordapp.net/stickers/{id}.gif") } else { format!("https://cdn.discordapp.com/stickers/{id}.{ext}") };
            if baixar(&http, &url, &pasta.join("figurinhas").join(&arq)).await {
                st["_arquivo"] = json!(arq);
                imagens += 1;
            }
        }
    }

    passo("Salvando…");
    let dados = json!({
        "formato": "tomalerda-servidor",
        "versao": 1,
        "feito_em": now_secs(),
        "servidor": {
            "id": gid, "name": g.get("name"), "description": g.get("description"), "icon": g.get("icon"), "banner": g.get("banner"),
            "splash": g.get("splash"), "verification_level": g.get("verification_level"), "default_message_notifications": g.get("default_message_notifications"),
            "explicit_content_filter": g.get("explicit_content_filter"), "afk_channel_id": g.get("afk_channel_id"), "afk_timeout": g.get("afk_timeout"),
            "system_channel_id": g.get("system_channel_id"), "rules_channel_id": g.get("rules_channel_id"), "preferred_locale": g.get("preferred_locale"),
            "features": g.get("features"), "premium_tier": g.get("premium_tier"), "approximate_member_count": g.get("approximate_member_count"),
        },
        "cargos": roles,
        "canais": chans,
        "emojis": emojis,
        "figurinhas": stickers,
    });
    std::fs::write(pasta.join("servidor.json"), serde_json::to_string_pretty(&dados).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::write(pasta.join("resumo.html"), resumo_html(&g, &roles, &chans, &emojis, &stickers)).map_err(|e| e.to_string())?;

    Ok(json!({
        "path": pasta.display().to_string(),
        "name": s(&g, "name"),
        "canais": chans.iter().filter(|c| c.get("type").and_then(Value::as_u64) != Some(4)).count(),
        "categorias": chans.iter().filter(|c| c.get("type").and_then(Value::as_u64) == Some(4)).count(),
        "cargos": roles.len(),
        "emojis": emojis.len(),
        "figurinhas": stickers.len(),
        "imagens": imagens,
    }))
}

/// Em segundo plano. Eventos: `srvbk-progress`, `srvbk-finished`, `srvbk-error`. Para parar: `stop_deletion`.
#[tauri::command]
pub async fn backup_servidor(app: AppHandle, state: State<'_, AppState>, config: SrvBackupCfg) -> Result<(), String> {
    if state.running.swap(true, Ordering::SeqCst) {
        return Err("Já existe uma tarefa em andamento.".into());
    }
    state.cancel.store(false, Ordering::SeqCst);
    let (cancel, running) = (state.cancel.clone(), state.running.clone());
    tauri::async_runtime::spawn(async move {
        let res = do_backup(app.clone(), config, cancel).await;
        running.store(false, Ordering::SeqCst);
        let _ = match res {
            Ok(v) => app.emit("srvbk-finished", v),
            Err(e) if e == CANCELLED => app.emit("srvbk-error", "Backup cancelado."),
            Err(e) => app.emit("srvbk-error", e),
        };
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_e_cores() {
        assert!(hash_ok("a_1234abcd"));
        assert!(!hash_ok("../x"));
        assert_eq!(cor(0xff0000), "#ff0000");
        assert_eq!(tipo(15), "fórum");
    }

    #[test]
    fn resumo_escapa_html() {
        let g = json!({"id":"1","name":"<b>x</b>"});
        let ch = vec![json!({"id":"2","name":"<script>","type":0,"position":0})];
        let h = resumo_html(&g, &[], &ch, &[], &[]);
        assert!(!h.contains("<script>") && h.contains("&lt;script&gt;"));
    }
}
