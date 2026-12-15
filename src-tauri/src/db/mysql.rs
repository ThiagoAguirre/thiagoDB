use super::{bytes_to_text, err, ConnConfig, DbResult, ResultSet};
use mysql_async::prelude::*;
use mysql_async::{Conn, OptsBuilder, Row, SslOpts, Value};

pub struct MySession {
    conn: Conn,
}

impl MySession {
    pub async fn open(cfg: &ConnConfig) -> DbResult<Self> {
        let mut opts = OptsBuilder::default()
            .ip_or_hostname(cfg.host_or_local().to_string())
            .tcp_port(cfg.port_or(3306))
            .user(Some(if cfg.user.is_empty() { "root".to_string() } else { cfg.user.clone() }))
            .pass(if cfg.password.is_empty() { None } else { Some(cfg.password.clone()) })
            .db_name(if cfg.database.is_empty() { None } else { Some(cfg.database.clone()) });
        if cfg.ssl {
            opts = opts.ssl_opts(Some(SslOpts::default().with_danger_accept_invalid_certs(true).with_danger_skip_domain_validation(true)));
        }
        let conn = Conn::new(opts).await.map_err(err)?;
        Ok(Self { conn })
    }

    pub async fn query(&mut self, sql: &str) -> DbResult<Vec<ResultSet>> {
        // query_iter usa o protocolo de texto e aceita vários comandos separados por ';'.
        let mut result = self.conn.query_iter(sql).await.map_err(err)?;
        let mut out = Vec::new();
        // `columns()` é None quando não há mais conjuntos pendentes; Some(vazio) é um
        // comando sem resultado (UPDATE etc.), que `is_empty()` não conta.
        while let Some(cols) = result.columns() {
            let columns: Vec<String> = cols.iter().map(|c| c.name_str().to_string()).collect();
            let affected = result.affected_rows();
            let rows: Vec<Row> = result.collect().await.map_err(err)?;
            let mut set = ResultSet { columns, ..Default::default() };
            if set.columns.is_empty() {
                set.rows_affected = Some(affected);
            }
            for row in rows {
                set.push_row(row.unwrap().into_iter().map(value_to_text).collect());
            }
            out.push(set);
        }
        Ok(out)
    }
}

fn value_to_text(v: Value) -> Option<String> {
    match v {
        Value::NULL => None,
        Value::Bytes(b) => Some(bytes_to_text(&b)),
        other => Some(other.as_sql(true).trim_matches('\'').to_string()),
    }
}
