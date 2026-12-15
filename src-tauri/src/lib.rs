mod db;
mod store;

use db::{ColumnInfo, ConnConfig, DbError, DbObject, QueryOutput, ServerInfo, Session};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::Arc;
use tauri::State;
use tokio::sync::Mutex;

#[derive(Default)]
struct Sessions(std::sync::Mutex<HashMap<String, Arc<Mutex<Session>>>>);

impl Sessions {
    fn get(&self, id: &str) -> Result<Arc<Mutex<Session>>, DbError> {
        self.0
            .lock()
            .unwrap()
            .get(id)
            .cloned()
            .ok_or_else(|| db::err("Conexão fechada. Conecte novamente."))
    }
}

#[derive(Serialize)]
pub struct AppInfo {
    version: &'static str,
    os: &'static str,
    arch: &'static str,
}

/// Informações básicas do app, exibidas na barra de status.
#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo { version: env!("CARGO_PKG_VERSION"), os: std::env::consts::OS, arch: std::env::consts::ARCH }
}

/// Abre uma conexão temporária só para validar os dados.
#[tauri::command]
async fn test_connection(config: ConnConfig) -> Result<ServerInfo, DbError> {
    let mut s = Session::open(&config).await?;
    s.server_info().await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Opened {
    session_id: String,
    info: ServerInfo,
}

#[tauri::command]
async fn connect(config: ConnConfig, sessions: State<'_, Sessions>) -> Result<Opened, DbError> {
    let mut s = Session::open(&config).await?;
    let info = s.server_info().await?;
    let id = uuid::Uuid::new_v4().to_string();
    sessions.0.lock().unwrap().insert(id.clone(), Arc::new(Mutex::new(s)));
    Ok(Opened { session_id: id, info })
}

#[tauri::command]
fn disconnect(session_id: String, sessions: State<'_, Sessions>) {
    sessions.0.lock().unwrap().remove(&session_id);
}

#[tauri::command]
async fn run_query(session_id: String, sql: String, sessions: State<'_, Sessions>) -> Result<QueryOutput, DbError> {
    let s = sessions.get(&session_id)?;
    let mut s = s.lock().await;
    s.run(&sql).await
}

#[tauri::command]
async fn list_objects(session_id: String, sessions: State<'_, Sessions>) -> Result<Vec<DbObject>, DbError> {
    let s = sessions.get(&session_id)?;
    let mut s = s.lock().await;
    s.objects().await
}

#[tauri::command]
async fn list_columns(session_id: String, schema: String, table: String, sessions: State<'_, Sessions>) -> Result<Vec<ColumnInfo>, DbError> {
    let s = sessions.get(&session_id)?;
    let mut s = s.lock().await;
    s.columns(&schema, &table).await
}

#[tauri::command]
fn load_connections(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    store::load(&app)
}

#[tauri::command]
fn save_connections(app: tauri::AppHandle, data: serde_json::Value) -> Result<(), String> {
    store::save(&app, &data)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Sessions::default())
        .invoke_handler(tauri::generate_handler![
            app_info,
            test_connection,
            connect,
            disconnect,
            run_query,
            list_objects,
            list_columns,
            load_connections,
            save_connections
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o DBHub");
}
