use super::{bytes_to_text, err, ConnConfig, DbResult, ResultSet};
use rusqlite::fallible_iterator::FallibleIterator as _;
use rusqlite::types::ValueRef;
use rusqlite::{Batch, Connection};
use std::sync::{Arc, Mutex};

pub struct LiteSession {
    conn: Arc<Mutex<Connection>>,
}

impl LiteSession {
    pub fn open(cfg: &ConnConfig) -> DbResult<Self> {
        let path = cfg.file.trim();
        if path.is_empty() {
            return Err(err("Informe o caminho do arquivo SQLite."));
        }
        let conn = if path == ":memory:" { Connection::open_in_memory() } else { Connection::open(path) }.map_err(err)?;
        Ok(Self { conn: Arc::new(Mutex::new(conn)) })
    }

    pub async fn query(&mut self, sql: &str) -> DbResult<Vec<ResultSet>> {
        let conn = self.conn.clone();
        let sql = sql.to_string();
        tokio::task::spawn_blocking(move || {
            let guard = conn.lock().map_err(|e| err(e))?;
            run(&guard, &sql)
        })
        .await
        .map_err(err)?
    }
}

fn run(conn: &Connection, sql: &str) -> DbResult<Vec<ResultSet>> {
    let mut out = Vec::new();
    let mut batch = Batch::new(conn, sql);
    while let Some(mut stmt) = batch.next().map_err(err)? {
        let columns: Vec<String> = stmt.column_names().into_iter().map(String::from).collect();
        let mut set = ResultSet { columns, ..Default::default() };
        if set.columns.is_empty() {
            stmt.raw_execute().map_err(err)?;
            set.rows_affected = Some(conn.changes());
        } else {
            let n = set.columns.len();
            let mut rows = stmt.raw_query();
            while let Some(row) = rows.next().map_err(err)? {
                let vals = (0..n)
                    .map(|i| match row.get_ref(i) {
                        Ok(ValueRef::Null) | Err(_) => None,
                        Ok(ValueRef::Integer(v)) => Some(v.to_string()),
                        Ok(ValueRef::Real(v)) => Some(v.to_string()),
                        Ok(ValueRef::Text(t)) => Some(String::from_utf8_lossy(t).into_owned()),
                        Ok(ValueRef::Blob(b)) => Some(bytes_to_text(b)),
                    })
                    .collect();
                set.push_row(vals);
            }
        }
        out.push(set);
    }
    Ok(out)
}
