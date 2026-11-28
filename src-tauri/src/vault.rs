//! Cofre de credenciais do Windows: token e contas salvas.

// ---------------------------------------------------------------------------
// Lembrar o token: fica no Cofre de credenciais do Windows (protegido pela
// sua conta do Windows), nunca num arquivo do app.
// ---------------------------------------------------------------------------

fn vault() -> Result<keyring::Entry, String> {
    keyring::Entry::new("tomalerda", "token").map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_token(token: String, is_bot: bool) -> Result<(), String> {
    let t = token.trim();
    if t.is_empty() || t.len() > 200 || !t.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("Token inválido.".into());
    }
    let kind = if is_bot { "bot" } else { "user" };
    vault()?.set_password(&format!("{kind}:{t}")).map_err(|e| e.to_string())
}

/// Devolve (token, é_bot) se houver um token guardado.
#[tauri::command]
pub fn load_token() -> Option<(String, bool)> {
    let saved = vault().ok()?.get_password().ok()?;
    let (kind, token) = saved.split_once(':')?;
    Some((token.to_string(), kind == "bot"))
}

#[tauri::command]
pub fn forget_token() {
    if let Ok(v) = vault() {
        let _ = v.delete_credential();
    }
}

// Contas salvas: um token por conta no Cofre do Windows ("conta:<id do Discord>").
// Nome, foto e @ ficam no app (não são segredo); o token só aqui.
fn conta(id: &str) -> Result<keyring::Entry, String> {
    if id.is_empty() || id.len() > 22 || !id.bytes().all(|b| b.is_ascii_digit()) {
        return Err("conta inválida".into());
    }
    keyring::Entry::new("tomalerda", &format!("conta:{id}")).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_account(id: String, token: String, is_bot: bool) -> Result<(), String> {
    let t = token.trim();
    if t.is_empty() || t.len() > 200 || !t.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("Token inválido.".into());
    }
    let kind = if is_bot { "bot" } else { "user" };
    conta(&id)?.set_password(&format!("{kind}:{t}")).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn load_account(id: String) -> Option<(String, bool)> {
    let saved = conta(&id).ok()?.get_password().ok()?;
    let (kind, token) = saved.split_once(':')?;
    Some((token.to_string(), kind == "bot"))
}

#[tauri::command]
pub fn forget_account(id: String) {
    if let Ok(v) = conta(&id) {
        let _ = v.delete_credential();
    }
}
