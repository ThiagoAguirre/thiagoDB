use super::{err, tls_connector, ConnConfig, DbResult, ResultSet};
use tokio_postgres::{Client, Config, NoTls, SimpleQueryMessage};

pub struct PgSession {
    client: Client,
}

impl PgSession {
    pub async fn open(cfg: &ConnConfig) -> DbResult<Self> {
        let mut c = Config::new();
        c.host(cfg.host_or_local())
            .port(cfg.port_or(5432))
            .user(if cfg.user.is_empty() { "postgres" } else { &cfg.user })
            .dbname(if cfg.database.is_empty() { "postgres" } else { &cfg.database })
            .application_name("DBHub");
        if !cfg.password.is_empty() {
            c.password(&cfg.password);
        }
        let client = if cfg.ssl {
            let tls = postgres_native_tls::MakeTlsConnector::new(tls_connector()?);
            let (client, conn) = c.connect(tls).await.map_err(pg_err)?;
            tokio::spawn(async move {
                let _ = conn.await;
            });
            client
        } else {
            let (client, conn) = c.connect(NoTls).await.map_err(pg_err)?;
            tokio::spawn(async move {
                let _ = conn.await;
            });
            client
        };
        Ok(Self { client })
    }

    pub async fn query(&mut self, sql: &str) -> DbResult<Vec<ResultSet>> {
        // simple_query usa o protocolo de texto: todos os tipos chegam já formatados pelo servidor.
        let msgs = self.client.simple_query(sql).await.map_err(pg_err)?;
        let mut out = Vec::new();
        let mut cur: Option<ResultSet> = None;
        for m in msgs {
            match m {
                SimpleQueryMessage::RowDescription(cols) => {
                    cur = Some(ResultSet { columns: cols.iter().map(|c| c.name().to_string()).collect(), ..Default::default() });
                }
                SimpleQueryMessage::Row(row) => {
                    let set = cur.get_or_insert_with(|| ResultSet {
                        columns: row.columns().iter().map(|c| c.name().to_string()).collect(),
                        ..Default::default()
                    });
                    set.push_row((0..row.len()).map(|i| row.get(i).map(str::to_string)).collect());
                }
                SimpleQueryMessage::CommandComplete(n) => {
                    let mut set = cur.take().unwrap_or_default();
                    if set.columns.is_empty() {
                        set.rows_affected = Some(n);
                    }
                    out.push(set);
                }
                _ => {}
            }
        }
        Ok(out)
    }
}

fn pg_err(e: tokio_postgres::Error) -> super::DbError {
    match e.as_db_error() {
        Some(db) => {
            let mut s = format!("{}: {}", db.severity(), db.message());
            if let Some(d) = db.detail() {
                s.push_str(&format!("\nDetalhe: {d}"));
            }
            if let Some(h) = db.hint() {
                s.push_str(&format!("\nDica: {h}"));
            }
            err(s)
        }
        None => {
            // Inclui a causa (ex.: "connection refused") que o Display omite.
            let mut s = e.to_string();
            let mut src = std::error::Error::source(&e);
            while let Some(c) = src {
                s.push_str(&format!(": {c}"));
                src = c.source();
            }
            err(s)
        }
    }
}
