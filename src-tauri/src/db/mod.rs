//! Camada de bancos de dados: um tipo `Session` por conexão aberta, com
//! implementações para PostgreSQL, MySQL/MariaDB, SQLite e SQL Server.
//!
//! Todos os valores voltam como texto (`Option<String>`), que é o que um
//! cliente de banco precisa para exibir na grade.

mod mssql;
mod mysql;
mod postgres;
mod sqlite;
#[cfg(test)]
mod tests;

use serde::{Deserialize, Serialize};
use std::time::Instant;

/// Limite de linhas por resultado enviado à interface.
pub const MAX_ROWS: usize = 5000;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DbKind {
    Postgres,
    Mysql,
    Sqlite,
    Sqlserver,
    Redis,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnConfig {
    pub kind: DbKind,
    #[serde(default)]
    pub host: String,
    #[serde(default)]
    pub port: Option<u16>,
    #[serde(default)]
    pub user: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub database: String,
    /// Caminho do arquivo (SQLite).
    #[serde(default)]
    pub file: String,
    /// Usar TLS. Certificados não verificados são aceitos (comum em bancos internos).
    #[serde(default)]
    pub ssl: bool,
}

impl ConnConfig {
    pub fn port_or(&self, default: u16) -> u16 {
        self.port.unwrap_or(default)
    }
    pub fn host_or_local(&self) -> &str {
        if self.host.trim().is_empty() { "localhost" } else { self.host.trim() }
    }
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ResultSet {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<Option<String>>>,
    /// Linhas afetadas, para comandos sem resultado (INSERT/UPDATE/DELETE…).
    pub rows_affected: Option<u64>,
    /// true quando havia mais de `MAX_ROWS` linhas.
    pub truncated: bool,
}

impl ResultSet {
    pub fn push_row(&mut self, row: Vec<Option<String>>) {
        if self.rows.len() < MAX_ROWS {
            self.rows.push(row);
        } else {
            self.truncated = true;
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryOutput {
    pub results: Vec<ResultSet>,
    pub elapsed_ms: u128,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfo {
    pub version: String,
    pub latency_ms: u128,
}

/// Tabela ou view listada no explorer.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbObject {
    pub schema: String,
    pub name: String,
    /// "table" ou "view".
    pub kind: String,
    pub rows: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnInfo {
    pub name: String,
    pub data_type: String,
    pub nullable: bool,
    pub default: Option<String>,
    pub primary_key: bool,
}

#[derive(Debug, thiserror::Error)]
pub enum DbError {
    #[error("{0}")]
    Msg(String),
}

impl Serialize for DbError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}

pub type DbResult<T> = Result<T, DbError>;

pub fn err(e: impl std::fmt::Display) -> DbError {
    DbError::Msg(e.to_string())
}

pub enum Session {
    Postgres(postgres::PgSession),
    Mysql(mysql::MySession),
    Sqlite(sqlite::LiteSession),
    Sqlserver(mssql::MsSession),
}

impl Session {
    pub async fn open(cfg: &ConnConfig) -> DbResult<Session> {
        let fut = async {
            Ok(match cfg.kind {
                DbKind::Postgres => Session::Postgres(postgres::PgSession::open(cfg).await?),
                DbKind::Mysql => Session::Mysql(mysql::MySession::open(cfg).await?),
                DbKind::Sqlite => Session::Sqlite(sqlite::LiteSession::open(cfg)?),
                DbKind::Sqlserver => Session::Sqlserver(mssql::MsSession::open(cfg).await?),
                DbKind::Redis => return Err(err("Redis chega no passo 3 do plano.")),
            })
        };
        tokio::time::timeout(std::time::Duration::from_secs(15), fut)
            .await
            .map_err(|_| err("Tempo esgotado ao conectar (15 s). Confira host, porta e firewall."))?
    }

    pub async fn query(&mut self, sql: &str) -> DbResult<Vec<ResultSet>> {
        match self {
            Session::Postgres(s) => s.query(sql).await,
            Session::Mysql(s) => s.query(sql).await,
            Session::Sqlite(s) => s.query(sql).await,
            Session::Sqlserver(s) => s.query(sql).await,
        }
    }

    pub async fn run(&mut self, sql: &str) -> DbResult<QueryOutput> {
        let t = Instant::now();
        let results = self.query(sql).await?;
        Ok(QueryOutput { results, elapsed_ms: t.elapsed().as_millis() })
    }

    pub async fn server_info(&mut self) -> DbResult<ServerInfo> {
        let sql = match self {
            Session::Postgres(_) => "SHOW server_version",
            Session::Mysql(_) => "SELECT VERSION()",
            Session::Sqlite(_) => "SELECT sqlite_version()",
            Session::Sqlserver(_) => "SELECT CAST(SERVERPROPERTY('ProductVersion') AS NVARCHAR(64))",
        };
        let t = Instant::now();
        let r = self.query(sql).await?;
        let version = first_cell(&r).unwrap_or_default();
        Ok(ServerInfo { version, latency_ms: t.elapsed().as_millis() })
    }

    pub async fn objects(&mut self) -> DbResult<Vec<DbObject>> {
        let sql = match self {
            Session::Postgres(_) => {
                "SELECT n.nspname, c.relname, CASE WHEN c.relkind IN ('v','m') THEN 'view' ELSE 'table' END, \
                 CASE WHEN c.relkind IN ('r','p') AND c.reltuples >= 0 THEN c.reltuples::bigint END \
                 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
                 WHERE c.relkind IN ('r','p','v','m') AND n.nspname NOT IN ('pg_catalog','information_schema') \
                 AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp%' ORDER BY 1, 2"
            }
            Session::Mysql(_) => {
                "SELECT TABLE_SCHEMA, TABLE_NAME, IF(TABLE_TYPE = 'VIEW', 'view', 'table'), TABLE_ROWS \
                 FROM information_schema.TABLES WHERE TABLE_SCHEMA NOT IN \
                 ('mysql','information_schema','performance_schema','sys') \
                 AND (DATABASE() IS NULL OR TABLE_SCHEMA = DATABASE()) ORDER BY 1, 2"
            }
            Session::Sqlite(_) => {
                "SELECT 'main', name, type, NULL FROM sqlite_master \
                 WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY 2"
            }
            Session::Sqlserver(_) => {
                "SELECT s.name, o.name, CASE o.type WHEN 'V' THEN 'view' ELSE 'table' END, \
                 CAST((SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = o.object_id AND p.index_id IN (0,1)) AS BIGINT) \
                 FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id \
                 WHERE o.type IN ('U','V') AND o.is_ms_shipped = 0 ORDER BY 1, 2"
            }
        };
        let r = self.query(sql).await?;
        Ok(r.into_iter()
            .next()
            .map(|set| {
                set.rows
                    .into_iter()
                    .map(|row| DbObject {
                        schema: cell(&row, 0),
                        name: cell(&row, 1),
                        kind: cell(&row, 2),
                        rows: row.get(3).cloned().flatten().and_then(|v| v.parse::<f64>().ok()).map(|v| v as i64),
                    })
                    .collect()
            })
            .unwrap_or_default())
    }

    pub async fn columns(&mut self, schema: &str, table: &str) -> DbResult<Vec<ColumnInfo>> {
        let s = quote_lit(schema);
        let t = quote_lit(table);
        let sql = match self {
            Session::Postgres(_) => format!(
                "SELECT c.column_name, c.data_type, c.is_nullable, c.column_default, \
                 EXISTS (SELECT 1 FROM information_schema.table_constraints tc \
                   JOIN information_schema.key_column_usage k ON k.constraint_name = tc.constraint_name \
                   AND k.table_schema = tc.table_schema AND k.table_name = tc.table_name \
                   WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = c.table_schema \
                   AND tc.table_name = c.table_name AND k.column_name = c.column_name)::text \
                 FROM information_schema.columns c WHERE c.table_schema = {s} AND c.table_name = {t} \
                 ORDER BY c.ordinal_position"
            ),
            Session::Mysql(_) => format!(
                "SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, IF(COLUMN_KEY = 'PRI', 'true', 'false') \
                 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = {s} AND TABLE_NAME = {t} ORDER BY ORDINAL_POSITION"
            ),
            Session::Sqlite(_) => format!(
                "SELECT name, type, CASE WHEN \"notnull\" = 1 THEN 'NO' ELSE 'YES' END, dflt_value, \
                 CASE WHEN pk > 0 THEN 'true' ELSE 'false' END FROM pragma_table_info({t})"
            ),
            Session::Sqlserver(_) => format!(
                "SELECT c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE, c.COLUMN_DEFAULT, \
                 CASE WHEN EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc \
                   JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k ON k.CONSTRAINT_NAME = tc.CONSTRAINT_NAME \
                   WHERE tc.CONSTRAINT_TYPE = 'PRIMARY KEY' AND tc.TABLE_SCHEMA = c.TABLE_SCHEMA \
                   AND tc.TABLE_NAME = c.TABLE_NAME AND k.COLUMN_NAME = c.COLUMN_NAME) THEN 'true' ELSE 'false' END \
                 FROM INFORMATION_SCHEMA.COLUMNS c WHERE c.TABLE_SCHEMA = {s} AND c.TABLE_NAME = {t} \
                 ORDER BY c.ORDINAL_POSITION"
            ),
        };
        let r = self.query(&sql).await?;
        Ok(r.into_iter()
            .next()
            .map(|set| {
                set.rows
                    .into_iter()
                    .map(|row| ColumnInfo {
                        name: cell(&row, 0),
                        data_type: cell(&row, 1),
                        nullable: cell(&row, 2).eq_ignore_ascii_case("YES"),
                        default: row.get(3).cloned().flatten(),
                        primary_key: matches!(cell(&row, 4).as_str(), "true" | "t" | "1"),
                    })
                    .collect()
            })
            .unwrap_or_default())
    }
}

fn cell(row: &[Option<String>], i: usize) -> String {
    row.get(i).cloned().flatten().unwrap_or_default()
}

fn first_cell(r: &[ResultSet]) -> Option<String> {
    r.first()?.rows.first()?.first()?.clone()
}

/// Literal de texto SQL com aspas simples escapadas.
fn quote_lit(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

/// Converte bytes em texto; binário não-UTF-8 vira um resumo legível.
pub fn bytes_to_text(b: &[u8]) -> String {
    match std::str::from_utf8(b) {
        Ok(s) => s.to_string(),
        Err(_) => format!("<binário {} bytes>", b.len()),
    }
}

pub fn tls_connector() -> DbResult<native_tls::TlsConnector> {
    native_tls::TlsConnector::builder()
        .danger_accept_invalid_certs(true)
        .danger_accept_invalid_hostnames(true)
        .build()
        .map_err(err)
}
