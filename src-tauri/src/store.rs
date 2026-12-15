//! Conexões salvas, guardadas em `connections.json` na pasta de configuração do app
//! (~/.config/com.thiagoaguirre.dbhub no Linux, %APPDATA%\com.thiagoaguirre.dbhub no Windows).

use serde_json::Value;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("connections.json"))
}

pub fn load(app: &AppHandle) -> Result<Value, String> {
    let p = path(app)?;
    if !p.exists() {
        return Ok(Value::Array(vec![]));
    }
    let text = std::fs::read_to_string(&p).map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| e.to_string())
}

pub fn save(app: &AppHandle, data: &Value) -> Result<(), String> {
    let p = path(app)?;
    let tmp = p.with_extension("json.tmp");
    std::fs::write(&tmp, serde_json::to_vec_pretty(data).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &p).map_err(|e| e.to_string())
}
