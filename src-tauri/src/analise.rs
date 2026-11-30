//! Estatísticas das suas mensagens, de dois jeitos:
//! - `analisar_conta`: puxa direto da conta pela busca do Discord (sem pacote).
//!   O total de cada conversa é exato; horários, palavras e emojis saem de uma
//!   amostra das mensagens mais recentes que a busca devolve.
//! - `analisar_pacote`: lê o package.zip (ou a pasta) no PC, com tudo.
//! Os dois só LEEM. A data de cada mensagem sai do próprio ID (snowflake).

use crate::discord::{is_snowflake, read_package, sleep_cancellable, Client, PkgChannel, API, CANCELLED};
use crate::AppState;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::Read;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

const DISCORD_EPOCH_MS: i64 = 1_420_070_400_000;
const DIA_MS: i64 = 86_400_000;

/// Palavras comuns demais pra contar (português e inglês).
const COMUNS: &[&str] = &[
    "que", "não", "nao", "pra", "para", "com", "uma", "um", "por", "mas", "mais", "como", "isso", "esse", "essa", "ele", "ela", "eles", "elas",
    "tem", "ter", "foi", "ser", "vai", "vou", "tá", "ta", "tô", "to", "sim", "também", "tambem", "aqui", "ali", "lá", "la", "já", "ja", "meu",
    "minha", "seu", "sua", "dos", "das", "nos", "nas", "num", "numa", "pelo", "pela", "sobre", "quando", "onde", "quem", "qual", "porque",
    "pq", "aí", "ai", "então", "entao", "bem", "muito", "muita", "tudo", "nada", "ainda", "agora", "depois", "antes", "ou", "até", "ate",
    "era", "são", "sao", "estou", "está", "esta", "estão", "estao", "fazer", "faz", "fiz", "sei", "acho", "ver", "dar", "dá", "the", "and",
    "you", "for", "that", "this", "with", "are", "was", "but", "not", "have", "just", "your", "what", "can", "its", "it's", "dont", "don't",
    "voce", "você", "vc", "vcs", "voces", "vocês", "mim", "eu", "nós", "nois", "gente", "coisa", "cara", "mano", "lol", "kkk", "kkkk",
    "kkkkk", "kkkkkk", "kkkkkkk", "kkkkkkkk", "haha", "hahaha", "rs", "rsrs", "dps", "tbm", "tb", "msm", "mt", "mto", "q", "n", "de", "do", "da",
    "em", "no", "na", "os", "as", "se", "me", "te", "lhe", "só", "so", "assim", "pode", "posso", "quer", "quero", "isto",
];

/// Data civil (ano, mês, dia) a partir de dias desde 1970-01-01.
fn civil(dias: i64) -> (i64, u32, u32) {
    let z = dias + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = yoe + era * 400 + i64::from(m <= 2);
    (y, m, d)
}

fn ms_do_id(id: &str) -> Option<i64> {
    id.parse::<u64>().ok().map(|n| (n >> 22) as i64 + DISCORD_EPOCH_MS)
}

fn eh_emoji(c: char) -> bool {
    let n = c as u32;
    ((0x1F300..=0x1FAFF).contains(&n) && !(0x1F3FB..=0x1F3FF).contains(&n)) || (0x2600..=0x27BF).contains(&n) || (0x1F1E6..=0x1F1FF).contains(&n)
}

/// Emojis normais, inteiros: junta tom de pele, U+FE0F e sequências com U+200D
/// (🙋‍♀️ conta como um só, e não "🙋" + "♀"); bandeiras são pares de letras.
fn emojis_unicode(t: &str) -> Vec<String> {
    let cs: Vec<char> = t.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < cs.len() {
        if !eh_emoji(cs[i]) {
            i += 1;
            continue;
        }
        let bandeira = |c: char| (0x1F1E6..=0x1F1FF).contains(&(c as u32));
        let mut e = String::from(cs[i]);
        if bandeira(cs[i]) {
            if i + 1 < cs.len() && bandeira(cs[i + 1]) {
                e.push(cs[i + 1]);
                out.push(e);
            }
            i += 2;
            continue;
        }
        i += 1;
        while i < cs.len() {
            let n = cs[i] as u32;
            if n == 0xFE0F || (0x1F3FB..=0x1F3FF).contains(&n) || n == 0x20E3 {
                e.push(cs[i]);
                i += 1;
            } else if n == 0x200D && i + 1 < cs.len() {
                e.push(cs[i]);
                e.push(cs[i + 1]);
                i += 2;
            } else {
                break;
            }
        }
        out.push(e);
    }
    out
}

/// Emojis próprios de servidor: <:nome:id> e <a:nome:id>.
/// Chave = "nome:id" ou "nome:id:a" (animado), pra tela montar a imagem.
fn emojis_custom(t: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut resto = t;
    while let Some(i) = resto.find('<') {
        resto = &resto[i + 1..];
        let (animado, corpo) = match resto.strip_prefix("a:") {
            Some(c) => (true, Some(c)),
            None => (false, resto.strip_prefix(':')),
        };
        if let Some(c) = corpo {
            if let Some(fim) = c.find('>') {
                if let Some((nome, id)) = c[..fim].split_once(':') {
                    let nome_ok = !nome.is_empty() && nome.len() <= 32 && nome.chars().all(|c| c.is_alphanumeric() || c == '_');
                    if nome_ok && !id.is_empty() && id.len() <= 21 && id.bytes().all(|b| b.is_ascii_digit()) {
                        out.push(if animado { format!("{nome}:{id}:a") } else { format!("{nome}:{id}") });
                    }
                }
            }
        }
    }
    out
}

fn topo(m: &HashMap<String, u64>, n: usize) -> Vec<Value> {
    let mut v: Vec<(&String, &u64)> = m.iter().filter(|(_, c)| **c > 0).collect();
    v.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
    v.into_iter().take(n).map(|(k, c)| json!({ "nome": k, "total": c })).collect()
}

// ---------------------------------------------------------------------------
// Acumulador: o mesmo cálculo pros dois jeitos
// ---------------------------------------------------------------------------

#[derive(Default)]
struct Acum {
    tz: i64,
    total: u64,
    lidas: u64,
    chars: u64,
    palavras_total: u64,
    anexos: u64,
    links: u64,
    mencoes: u64,
    hora: [u64; 24],
    semana: [u64; 7],
    meses: BTreeMap<String, u64>,
    por_dia: HashMap<i64, u64>,
    palavras: HashMap<String, u64>,
    emojis: HashMap<String, u64>,
    custom: HashMap<String, u64>,
    dms: HashMap<String, u64>,
    grupos: HashMap<String, u64>,
    canais: HashMap<String, u64>,
    servidores: HashMap<String, u64>,
    n_dm: u64,
    n_grupo: u64,
    n_canal: u64,
    primeira: Option<i64>,
    ultima: Option<i64>,
    maior: (usize, String),
}

impl Acum {
    fn new(tz_min: i64) -> Self {
        Self { tz: tz_min * 60_000, ..Default::default() }
    }

    /// Uma conversa e quantas mensagens suas tem nela.
    /// kind: 1 = PV, 3 = grupo, outro = canal de servidor ("Servidor › #canal") ou o servidor inteiro.
    fn conversa(&mut self, kind: u8, label: &str, n: u64) {
        if n == 0 {
            return;
        }
        self.total += n;
        match kind {
            1 => {
                self.n_dm += 1;
                *self.dms.entry(label.to_string()).or_default() += n;
            }
            3 => {
                self.n_grupo += 1;
                *self.grupos.entry(label.to_string()).or_default() += n;
            }
            _ => match label.split_once(" › #") {
                Some((srv, _)) => {
                    self.n_canal += 1;
                    *self.canais.entry(label.to_string()).or_default() += n;
                    *self.servidores.entry(srv.to_string()).or_default() += n;
                }
                None => *self.servidores.entry(label.to_string()).or_default() += n,
            },
        }
    }

    /// Uma mensagem lida (pra horários, palavras, emojis...).
    fn mensagem(&mut self, id: &str, content: &str, anexo: bool, comuns: &HashSet<&str>) {
        self.lidas += 1;
        let len = content.chars().count();
        self.chars += len as u64;
        self.anexos += u64::from(anexo);
        self.links += (content.matches("https://").count() + content.matches("http://").count()) as u64;
        self.mencoes += content.matches("<@").count() as u64;
        if len > self.maior.0 {
            self.maior = (len, content.chars().take(1200).collect());
        }
        if let Some(ms) = ms_do_id(id) {
            self.primeira = Some(self.primeira.map_or(ms, |p| p.min(ms)));
            self.ultima = Some(self.ultima.map_or(ms, |u| u.max(ms)));
            let local = ms + self.tz;
            let dia = local.div_euclid(DIA_MS);
            self.hora[(local.rem_euclid(DIA_MS) / 3_600_000) as usize] += 1;
            self.semana[(dia + 4).rem_euclid(7) as usize] += 1;
            let (y, mo, _) = civil(dia);
            *self.meses.entry(format!("{y:04}-{mo:02}")).or_default() += 1;
            *self.por_dia.entry(dia).or_default() += 1;
        }
        for e in emojis_custom(content) {
            *self.custom.entry(e).or_default() += 1;
        }
        for e in emojis_unicode(content) {
            *self.emojis.entry(e).or_default() += 1;
        }
        for w in content.split(|c: char| !(c.is_alphanumeric() || c == '\'')) {
            if w.is_empty() {
                continue;
            }
            self.palavras_total += 1;
            let w = w.to_lowercase();
            let n = w.chars().count();
            if (3..=24).contains(&n) && w.chars().any(char::is_alphabetic) && !comuns.contains(w.as_str()) && !w.starts_with("http") {
                *self.palavras.entry(w).or_default() += 1;
            }
        }
    }

    fn fim(self, fonte: &str, conta: Value, n_servidores: Option<usize>) -> Value {
        let (dia_top, dia_top_n) = self.por_dia.iter().max_by_key(|(d, n)| (**n, -**d)).map(|(d, n)| (*d, *n)).unwrap_or((0, 0));
        let mut dias: Vec<i64> = self.por_dia.keys().copied().collect();
        dias.sort_unstable();
        let (mut seq, mut seq_max) = (0u64, 0u64);
        for (i, d) in dias.iter().enumerate() {
            seq = if i > 0 && *d == dias[i - 1] + 1 { seq + 1 } else { 1 };
            seq_max = seq_max.max(seq);
        }
        let data = |dia: i64| {
            let (y, m, d) = civil(dia);
            format!("{d:02}/{m:02}/{y}")
        };
        let lidas = self.lidas.max(1) as f64;
        json!({
            "fonte": fonte,
            "conta": conta,
            "total": self.total,
            "lidas": self.lidas,
            "caracteres": self.chars,
            "palavras": self.palavras_total,
            "anexos": self.anexos,
            "links": self.links,
            "mencoes": self.mencoes,
            "media": self.chars as f64 / lidas,
            "conversas": { "pvs": self.n_dm, "grupos": self.n_grupo, "canais": self.n_canal, "servidores": n_servidores.unwrap_or(self.servidores.len()) },
            "primeira_ms": self.primeira,
            "ultima_ms": self.ultima,
            "maior": { "tamanho": self.maior.0, "texto": self.maior.1 },
            "dia_top": { "data": if dia_top_n > 0 { data(dia_top) } else { String::new() }, "total": dia_top_n },
            "dias_ativos": dias.len(),
            "sequencia": seq_max,
            "hora": self.hora,
            "semana": self.semana,
            "meses": self.meses,
            "top_pvs": topo(&self.dms, 15),
            "top_grupos": topo(&self.grupos, 8),
            "top_servidores": topo(&self.servidores, 15),
            "top_canais": topo(&self.canais, 10),
            "top_palavras": topo(&self.palavras, 60),
            "top_emojis": topo(&self.emojis, 20),
            "top_custom": topo(&self.custom, 20),
            "feito_ms": crate::extras::now_secs() * 1000,
        })
    }
}

fn comuns() -> HashSet<&'static str> {
    COMUNS.iter().copied().collect()
}

fn arr(v: Option<&Value>) -> Vec<Value> {
    v.and_then(Value::as_array).cloned().unwrap_or_default()
}

/// Resumo da conta — sem e-mail, telefone nem IP.
fn conta_de(u: &Value, rel: &[Value], conexoes: &[Value], pagamentos: &[Value]) -> Value {
    let tipo = |t: u64| rel.iter().filter(|r| r.get("type").and_then(Value::as_u64) == Some(t)).count();
    let mut gasto: BTreeMap<String, i64> = BTreeMap::new();
    let mut compras = 0;
    for p in pagamentos {
        if p.get("status").and_then(Value::as_u64).unwrap_or(1) != 1 {
            continue; // só os pagos
        }
        compras += 1;
        let moeda = p.get("currency").and_then(Value::as_str).unwrap_or("?").to_uppercase();
        *gasto.entry(moeda).or_default() += p.get("amount").and_then(Value::as_i64).unwrap_or(0);
    }
    let id = u.get("id").and_then(Value::as_str).unwrap_or("");
    json!({
        "id": id,
        "usuario": u.get("username"),
        "nome": u.get("global_name"),
        "criada_ms": ms_do_id(id),
        "amigos": tipo(1),
        "bloqueados": tipo(2),
        "pedidos": tipo(3) + tipo(4),
        "conexoes": conexoes.iter().map(|c| json!({ "tipo": c.get("type"), "nome": c.get("name") })).collect::<Vec<_>>(),
        "compras": compras,
        "gasto": gasto,
    })
}

// ---------------------------------------------------------------------------
// Pelo pacote
// ---------------------------------------------------------------------------

/// Lê um JSON solto do pacote (ex.: account/user.json), no .zip ou na pasta.
fn json_do_pacote(path: &str, fim: &str) -> Option<Value> {
    let p = std::path::Path::new(path.trim().trim_matches('"'));
    let casa = |nome: &str| nome.replace('\\', "/").to_lowercase().ends_with(fim);
    let mut texto = String::new();
    if p.is_file() {
        let f = std::fs::File::open(p).ok()?;
        let mut zip = zip::ZipArchive::new(f).ok()?;
        let i = (0..zip.len()).find(|&i| zip.by_index(i).ok().and_then(|e| e.name().ok().map(|n| casa(&n))).unwrap_or(false))?;
        zip.by_index(i).ok()?.read_to_string(&mut texto).ok()?;
    } else if p.is_dir() {
        let mut pilha = vec![p.to_path_buf()];
        let mut achado = None;
        'busca: while let Some(d) = pilha.pop() {
            for e in std::fs::read_dir(&d).ok()?.flatten() {
                let q = e.path();
                if q.is_dir() {
                    pilha.push(q);
                } else if casa(&q.to_string_lossy()) {
                    achado = Some(q);
                    break 'busca;
                }
            }
        }
        texto = std::fs::read_to_string(achado?).ok()?;
    }
    serde_json::from_str(&texto).ok()
}

fn analisar(path: &str, tz_min: i64) -> Result<Value, String> {
    let chans: HashMap<String, PkgChannel> = read_package(path)?;
    if chans.values().all(|c| c.msgs.is_empty()) {
        return Err("Não achei mensagens nesse pacote. Na hora de pedir os dados, marque \"Mensagens\".".into());
    }
    let comuns = comuns();
    let mut a = Acum::new(tz_min);
    for ch in chans.values() {
        a.conversa(ch.kind, &ch.label, ch.msgs.len() as u64);
        for m in &ch.msgs {
            a.mensagem(&m.id, &m.content, m.has_attachments, &comuns);
        }
    }
    let conta = json_do_pacote(path, "account/user.json")
        .map(|u| conta_de(&u, &arr(u.get("relationships")), &arr(u.get("connections")), &arr(u.get("payments"))))
        .unwrap_or(Value::Null);
    let n_srv = json_do_pacote(path, "servers/index.json").and_then(|v| v.as_object().map(|o| o.len()));
    Ok(a.fim("pacote", conta, n_srv))
}

/// `tz_min`: diferença do fuso em minutos (Brasil = -180), pra contar a hora local.
#[tauri::command]
pub async fn analisar_pacote(path: String, tz_min: i64) -> Result<Value, String> {
    if !(-840..=840).contains(&tz_min) {
        return Err("Fuso inválido.".into());
    }
    tauri::async_runtime::spawn_blocking(move || analisar(&path, tz_min)).await.map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------------------
// Direto da conta (busca do Discord)
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContaCfg {
    token: String,
    #[serde(default)]
    is_bot: bool,
    tz_min: i64,
    /// páginas extras (25 mensagens cada) lidas nas 15 conversas mais usadas
    #[serde(default = "paginas_padrao")]
    paginas: u32,
}
fn paginas_padrao() -> u32 {
    6
}

struct Conversa {
    kind: u8,
    label: String,
    url: String,
    total: u64,
    mais_antiga: Option<u64>,
}

fn nome_usuario(u: &Value) -> String {
    u.get("global_name")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .or_else(|| u.get("username").and_then(Value::as_str))
        .unwrap_or("?")
        .to_string()
}

/// Pega as mensagens "hit" de uma resposta da busca: (id, conteúdo, tem anexo).
fn hits(res: &Value) -> Vec<(String, String, bool)> {
    arr(res.get("messages"))
        .iter()
        .filter_map(|grupo| {
            let g = grupo.as_array()?;
            let m = g.iter().find(|m| m.get("hit").and_then(Value::as_bool) == Some(true)).or_else(|| g.first())?;
            Some((
                m.get("id")?.as_str()?.to_string(),
                m.get("content").and_then(Value::as_str).unwrap_or("").to_string(),
                m.get("attachments").and_then(Value::as_array).is_some_and(|a| !a.is_empty()),
            ))
        })
        .collect()
}

fn progresso(app: &AppHandle, feito: usize, total: usize, texto: impl Into<String>) {
    let _ = app.emit("stats-progress", json!({ "feito": feito, "total": total, "texto": texto.into() }));
}

/// Guarda o ID mais antigo visto (pra pedir a página anterior com max_id).
fn guardar_antiga(cv: &mut Conversa, id: &str) {
    if let Ok(n) = id.parse::<u64>() {
        cv.mais_antiga = Some(cv.mais_antiga.map_or(n, |x| x.min(n)));
    }
}

async fn rodar_conta(app: &AppHandle, cfg: &ContaCfg, cancel: &AtomicBool) -> Result<Value, String> {
    if cfg.is_bot {
        return Err("A análise usa a busca do Discord, que só funciona com a sua conta (não com bot).".into());
    }
    if !(-840..=840).contains(&cfg.tz_min) {
        return Err("Fuso inválido.".into());
    }
    let c = Client::new(&cfg.token, false, Some(app.clone()))?;
    progresso(app, 0, 1, "Lendo a conta…");
    let me: Value = c.get_json(&format!("{API}/users/@me"), cancel).await?;
    let my_id = me.get("id").and_then(Value::as_str).unwrap_or("").to_string();
    if !is_snowflake(&my_id) {
        return Err("Não consegui ler a conta.".into());
    }
    let canais: Vec<Value> = c.get_json(&format!("{API}/users/@me/channels"), cancel).await.unwrap_or_default();
    let servidores: Vec<Value> = c.get_json(&format!("{API}/users/@me/guilds?limit=200"), cancel).await.unwrap_or_default();
    let rel: Vec<Value> = c.get_json(&format!("{API}/users/@me/relationships"), cancel).await.unwrap_or_default();
    let conexoes: Vec<Value> = c.get_json(&format!("{API}/users/@me/connections"), cancel).await.unwrap_or_default();
    let pagamentos: Vec<Value> = c.get_json(&format!("{API}/users/@me/billing/payments?limit=100"), cancel).await.unwrap_or_default();
    let conta = conta_de(&me, &rel, &conexoes, &pagamentos);

    // lista de conversas: PVs, grupos e servidores
    let mut convs: Vec<Conversa> = Vec::new();
    for ch in &canais {
        let (Some(id), Some(t)) = (ch.get("id").and_then(Value::as_str), ch.get("type").and_then(Value::as_u64)) else { continue };
        if !is_snowflake(id) || !(t == 1 || t == 3) {
            continue;
        }
        let rec = arr(ch.get("recipients"));
        let label = match (t, ch.get("name").and_then(Value::as_str).filter(|s| !s.is_empty())) {
            (3, Some(n)) => n.to_string(),
            (3, None) => rec.iter().map(nome_usuario).take(4).collect::<Vec<_>>().join(", "),
            _ => rec.first().map(nome_usuario).unwrap_or_else(|| "PV".into()),
        };
        convs.push(Conversa { kind: t as u8, label, url: format!("{API}/channels/{id}/messages/search?author_id={my_id}"), total: 0, mais_antiga: None });
    }
    for g in &servidores {
        let Some(id) = g.get("id").and_then(Value::as_str).filter(|i| is_snowflake(i)) else { continue };
        let nome = g.get("name").and_then(Value::as_str).unwrap_or("Servidor").to_string();
        convs.push(Conversa { kind: 0, label: nome, url: format!("{API}/guilds/{id}/messages/search?author_id={my_id}&include_nsfw=true"), total: 0, mais_antiga: None });
    }
    if convs.is_empty() {
        return Err("Não achei PVs nem servidores nessa conta.".into());
    }

    let comuns = comuns();
    let mut a = Acum::new(cfg.tz_min);
    let mut vistas: HashSet<String> = HashSet::new();
    let mut puladas = 0usize;
    let paginas = cfg.paginas.min(20) as usize;
    let passos = convs.len() + convs.len().min(15) * paginas;
    let mut feito = 0usize;

    // 1ª passada: o total exato de cada conversa + as 25 mais recentes
    for cv in convs.iter_mut() {
        if cancel.load(Ordering::SeqCst) {
            return Err(CANCELLED.into());
        }
        progresso(app, feito, passos, format!("Contando: {}", cv.label));
        match c.search_value(&cv.url, cancel).await {
            Ok(res) => {
                cv.total = res.get("total_results").and_then(Value::as_u64).unwrap_or(0);
                for (id, txt, anexo) in hits(&res) {
                    guardar_antiga(cv, &id);
                    if vistas.insert(id.clone()) {
                        a.mensagem(&id, &txt, anexo, &comuns);
                    }
                }
            }
            Err(e) if e == CANCELLED || e.contains("401") => return Err(e),
            Err(_) => puladas += 1, // sem acesso ao servidor/PV: pula
        }
        a.conversa(cv.kind, &cv.label, cv.total);
        feito += 1;
        sleep_cancellable(Duration::from_millis(650), cancel).await?;
    }

    // 2ª passada: mais mensagens das conversas que você mais usa (melhora a amostra)
    let mut ordem: Vec<usize> = (0..convs.len()).filter(|&i| convs[i].total > 25).collect();
    ordem.sort_by_key(|&i| std::cmp::Reverse(convs[i].total));
    ordem.truncate(15);
    for &i in &ordem {
        for _ in 0..paginas {
            let Some(max_id) = convs[i].mais_antiga else { break };
            if cancel.load(Ordering::SeqCst) {
                return Err(CANCELLED.into());
            }
            progresso(app, feito, passos, format!("Lendo mais de: {}", convs[i].label));
            feito += 1;
            let Ok(res) = c.search_value(&format!("{}&max_id={max_id}", convs[i].url), cancel).await else { break };
            let mut novas = 0;
            for (id, txt, anexo) in hits(&res) {
                guardar_antiga(&mut convs[i], &id);
                if vistas.insert(id.clone()) {
                    novas += 1;
                    a.mensagem(&id, &txt, anexo, &comuns);
                }
            }
            sleep_cancellable(Duration::from_millis(650), cancel).await?;
            if novas == 0 {
                break;
            }
        }
    }
    progresso(app, passos, passos, "Pronto");
    let mut r = a.fim("conta", conta, Some(servidores.len()));
    r["puladas"] = json!(puladas);
    Ok(r)
}

/// Analisa a conta em segundo plano. Eventos: `stats-progress`, `stats-finished`, `stats-error`.
/// O botão "Parar" usa o mesmo `stop_deletion`.
#[tauri::command]
pub async fn analisar_conta(app: AppHandle, state: State<'_, AppState>, config: ContaCfg) -> Result<(), String> {
    if state.running.swap(true, Ordering::SeqCst) {
        return Err("Já tem uma tarefa rodando. Espere acabar ou clique em Parar.".into());
    }
    state.cancel.store(false, Ordering::SeqCst);
    let (cancel, running) = (state.cancel.clone(), state.running.clone());
    tauri::async_runtime::spawn(async move {
        let r = rodar_conta(&app, &config, &cancel).await;
        running.store(false, Ordering::SeqCst);
        let _ = match r {
            Ok(v) => app.emit("stats-finished", v),
            Err(e) if e == CANCELLED => app.emit("stats-error", "Análise parada."),
            Err(e) => app.emit("stats-error", e),
        };
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn datas() {
        assert_eq!(civil(0), (1970, 1, 1));
        assert_eq!(civil(20_422), (2025, 11, 30));
        assert_eq!(ms_do_id("175928847299117063"), Some(1_462_015_105_796));
    }

    #[test]
    fn emojis() {
        assert_eq!(emojis_custom("oi <:pepe:123> e <a:dance:456> <@789> <:x:>"), vec!["pepe:123", "dance:456:a"]);
        assert_eq!(emojis_unicode("oi 🙋‍♀️ 👍🏽 🇧🇷 ❤️ x"), vec!["🙋‍♀️", "👍🏽", "🇧🇷", "❤️"]);
        assert!(eh_emoji('😂') && eh_emoji('❤') && !eh_emoji('a') && !eh_emoji('\u{1F3FB}'));
    }

    #[test]
    fn hits_da_busca() {
        let r = json!({"total_results": 2, "messages": [
            [{"id": "1", "content": "ctx"}, {"id": "2", "content": "oi", "hit": true, "attachments": [{}]}],
            [{"id": "3", "content": "tchau", "attachments": []}]
        ]});
        assert_eq!(hits(&r), vec![("2".into(), "oi".into(), true), ("3".into(), "tchau".into(), false)]);
    }

    #[test]
    fn servidor_inteiro_conta_no_servidor() {
        let mut a = Acum::new(0);
        a.conversa(0, "Servidor X", 10);
        a.conversa(0, "Servidor Y › #geral", 4);
        a.conversa(1, "amigo", 3);
        let r = a.fim("conta", Value::Null, None);
        assert_eq!(r["total"], 17);
        assert_eq!(r["top_servidores"][0]["nome"], "Servidor X");
        assert_eq!(r["conversas"]["canais"], 1);
    }

    #[test]
    fn pacote_falso_em_pasta() {
        let base = std::env::temp_dir().join(format!("tomalerda-pkg-teste-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let w = |p: &str, t: &str| {
            let f = base.join(p);
            std::fs::create_dir_all(f.parent().unwrap()).unwrap();
            std::fs::write(f, t).unwrap();
        };
        w("messages/index.json", r#"{"111111111111111111":"Direct Message with amigo#0","222222222222222222":"geral"}"#);
        w("messages/c111111111111111111/channel.json", r#"{"id":"111111111111111111","type":"DM","recipients":["1","2"]}"#);
        w("messages/c111111111111111111/messages.json", r#"[{"ID":175928847299117063,"Contents":"oi tudo bem 😂 <:pepe:123>","Attachments":""},{"ID":175928847299117064,"Contents":"olha https://x.com","Attachments":"a.png"}]"#);
        w("messages/c222222222222222222/channel.json", r#"{"id":"222222222222222222","type":0,"name":"geral","guild":{"id":"9","name":"Servidor X"}}"#);
        w("messages/c222222222222222222/messages.csv", "ID,Timestamp,Contents,Attachments\n175928847299117065,2016-04-30,\"pizza pizza pizza\",\n");
        w("account/user.json", r#"{"id":"175928847299117063","username":"eu","relationships":[{"type":1},{"type":1},{"type":2}],"payments":[{"status":1,"amount":999,"currency":"brl"}]}"#);
        let r = analisar(&base.to_string_lossy(), -180).unwrap();
        let _ = std::fs::remove_dir_all(&base);
        assert_eq!(r["total"], 3);
        assert_eq!(r["anexos"], 1);
        assert_eq!(r["links"], 1);
        assert_eq!(r["conversas"]["pvs"], 1);
        assert_eq!(r["top_servidores"][0]["nome"], "Servidor X");
        assert_eq!(r["top_palavras"][0], json!({"nome":"pizza","total":3}));
        assert_eq!(r["top_custom"][0]["nome"], "pepe:123");
        assert_eq!(r["conta"]["amigos"], 2);
        assert_eq!(r["conta"]["gasto"]["BRL"], 999);
        assert_eq!(r["meses"]["2016-04"], 3);
    }

    #[test]
    fn topo_ordena() {
        let m: HashMap<String, u64> = [("b".to_string(), 2), ("a".to_string(), 5)].into_iter().collect();
        assert_eq!(topo(&m, 1), vec![json!({"nome":"a","total":5})]);
    }
}
