use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

/// 設定ウィンドウを開く。開いていれば前に出す。
pub fn open_settings(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("settings") {
        return window.set_focus();
    }
    WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("index.html#/settings".into()))
        .title("設定")
        .inner_size(480.0, 400.0)
        .resizable(false)
        .build()?;
    Ok(())
}
