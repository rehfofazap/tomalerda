//! tomalerda: apagar mensagens do Discord + extras de conta + VPN.
//!
//! - `discord`  cliente da API e a exclusão em si
//! - `extras`   backup de mensagens, perfil e exportar listas (só leitura)
//! - `vault`    token e contas no Cofre do Windows
//! - `update`   atualização assinada
//! - `icone`    ícone do app que acompanha o tema
//! - `vpn`      aba VPN (WireSock + Proton)

mod analise;
mod atalhos;
mod calls;
mod clonar;
mod discord;
mod extras;
mod servidor;
mod icone;
mod update;
mod vault;
mod vpn;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Default)]
struct AppState {
    cancel: Arc<AtomicBool>,
    running: Arc<AtomicBool>,
}

/// Valida o token e devolve o usuário (ou bot) dono dele.
#[tauri::command]
async fn check_token(token: String, is_bot: bool) -> Result<discord::User, String> {
    discord::Client::new(&token, is_bot, None)?.me().await
}

/// Inicia a exclusão em segundo plano. O progresso chega pelos eventos
/// `deletion-progress`, `deletion-log`, `deletion-finished` e `deletion-error`.
#[tauri::command]
async fn start_deletion(
    app: AppHandle,
    state: State<'_, AppState>,
    config: discord::Config,
) -> Result<(), String> {
    if state.running.swap(true, Ordering::SeqCst) {
        return Err("Já existe uma exclusão em andamento.".into());
    }
    state.cancel.store(false, Ordering::SeqCst);

    let cancel = state.cancel.clone();
    let running = state.running.clone();

    tauri::async_runtime::spawn(async move {
        let result = discord::run(app.clone(), config, cancel).await;
        running.store(false, Ordering::SeqCst);
        let _ = match result {
            Ok(summary) => app.emit("deletion-finished", summary),
            Err(e) => app.emit("deletion-error", e),
        };
    });

    Ok(())
}

/// Pedido avulso à API (modo ausente, HypeSquad). Devolve [status, corpo].
/// As rotas aceitas são conferidas em `discord::Client::raw`.
/// Prévia de quem é um ID (foto, nome) na tela de apagar privado.
#[tauri::command]
async fn lookup_target(token: String, is_bot: bool, id: String) -> Result<discord::Target, String> {
    discord::Client::new(&token, is_bot, None)?.lookup(id.trim()).await
}

#[tauri::command]
async fn api_call(
    token: String,
    is_bot: bool,
    method: String,
    path: String,
    body: Option<serde_json::Value>,
) -> Result<(u16, String), String> {
    discord::Client::new(&token, is_bot, None)?.raw(&method, &path, body).await
}

#[tauri::command]
fn stop_deletion(state: State<'_, AppState>) {
    state.cancel.store(true, Ordering::SeqCst);
}


/// "Criar meu perfil": abre tomalerda.com/criar com um código que só o app gera.
/// O código é preso à conta do Discord conectada e vence em poucas horas, então
/// copiar o link não serve pra outra pessoa. A chave entra só na hora de compilar
/// (TOMALERDA_PERFIL_CHAVE), não fica no código-fonte.
#[tauri::command]
async fn link_criar_perfil(token: String, is_bot: bool) -> Result<(), String> {
    use hmac::{Hmac, Mac};
    let chave = option_env!("TOMALERDA_PERFIL_CHAVE").filter(|c| !c.is_empty())
        .ok_or("Esta versão do app não consegue criar perfil. Atualize o tomalerda.")?;
    if is_bot {
        return Err("Entre com a sua conta (não com bot) pra criar o perfil.".into());
    }
    let eu = discord::Client::new(&token, false, None)?.me().await?;
    let agora = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs();
    let mut mac = Hmac::<sha2::Sha256>::new_from_slice(chave.as_bytes()).map_err(|e| e.to_string())?;
    mac.update(format!("criar:{}:{}", eu.id, agora).as_bytes());
    let assinatura: String = mac.finalize().into_bytes().iter().take(16).map(|b| format!("{b:02x}")).collect();
    abrir_no_navegador(&format!("https://tomalerda.com/criar#app=v1.{}.{}.{}", eu.id, agora, assinatura));
    Ok(())
}

/// Abre a página de versões do app (endereço fixo; a tela não escolhe o link).
#[tauri::command]
fn abrir_versoes() {
    abrir_no_navegador("https://github.com/rehfofazap/tomalerda/releases");
}

fn abrir_no_navegador(url: &str) {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let w = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
        let (op, alvo) = (w("open"), w(url));
        unsafe { ShellExecuteW(std::ptr::null_mut(), op.as_ptr(), alvo.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) };
    }
    // Só endereços https: o texto vem da tela e nunca vira argumento de comando
    #[cfg(target_os = "macos")]
    if url.starts_with("https://") {
        let _ = std::process::Command::new("open").arg(url).spawn();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    if url.starts_with("https://") {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // abrir de novo só traz a janela que já está aberta
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState::default())
        .manage(vpn::VpnRuntime::default())
        .setup(|app| {
            // ícone perto do relógio (usado pelo botão verde "segundo plano")
            let open = MenuItem::with_id(app, "open", "Abrir tomalerda", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("tomalerda")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, ev| match ev.id().as_ref() {
                    "open" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, ev| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // conta e exclusão
            check_token,
            start_deletion,
            stop_deletion,
            api_call,
            lookup_target,
            link_criar_perfil,
            vault::save_token,
            vault::load_token,
            vault::forget_token,
            vault::save_account,
            vault::load_account,
            vault::forget_account,
            // app
            icone::set_theme_icon,
            atalhos::abrir_programa,
            atalhos::navegador_padrao,
            update::check_update,
            update::install_update,
            // extras de conta
            extras::backup_messages,
            extras::my_profile,
            extras::amigos_vitrine,
            extras::contar_pvs,
            extras::export_list,
            extras::user_badges,
            servidor::listar_servidores,
            servidor::backup_servidor,
            analise::analisar_pacote,
            analise::analisar_conta,
            extras::minhas_insignias,
            calls::call_acao,
            clonar::clonar_servidor,
            abrir_versoes,
            // VPN
            vpn::vpn_info,
            vpn::vpn_open_wiresock_site,
            vpn::vpn_open_proton_site,
            vpn::vpn_restart_elevated,
            vpn::vpn_settings,
            vpn::vpn_servers,
            vpn::vpn_import_files,
            vpn::vpn_import_text,
            vpn::vpn_warp_setup,
            vpn::vpn_remove_server,
            vpn::vpn_remove_profile,
            vpn::vpn_set_favorite,
            vpn::vpn_select,
            vpn::vpn_probe,
            vpn::vpn_fastest,
            vpn::vpn_validate_target,
            vpn::vpn_split_report,
            vpn::vpn_save_split,
            vpn::vpn_connect,
            vpn::vpn_disconnect,
            vpn::vpn_snapshot
        ])
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o aplicativo")
        .run(|app, event| {
            // fechar o app derruba o túnel da VPN
            if let tauri::RunEvent::Exit = event {
                vpn::shutdown(app);
            }
        });
}
