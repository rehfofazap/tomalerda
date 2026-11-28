use tauri::{AppHandle, Emitter};

// ---------------------------------------------------------------------------
// Atualização: o app procura versão nova; só instala pacote assinado pela
// chave do tomalerda (a chave pública fica no tauri.conf.json).
// ---------------------------------------------------------------------------

/// Devolve a versão nova, se existir.
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_updater::UpdaterExt;
    let up = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    Ok(up.map(|u| u.version))
}

/// Baixa, confere a assinatura, instala e reabre o app.
/// O progresso vai no evento `update-progress` (0–100).
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let Some(up) = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())? else {
        return Err("Você já está na versão mais nova.".into());
    };
    let mut got: u64 = 0;
    let app2 = app.clone();
    up.download_and_install(
        move |chunk, total| {
            got += chunk as u64;
            if let Some(t) = total.filter(|t| *t > 0) {
                let _ = app2.emit("update-progress", (got * 100 / t).min(100));
            }
        },
        || {},
    )
    .await
    .map_err(|e| e.to_string())?;
    app.restart();
}
