use super::{bytes_to_text, err, ConnConfig, DbResult, ResultSet};
use futures_util::TryStreamExt;
use tiberius::{AuthMethod, Client, ColumnData, Config, EncryptionLevel, FromSql, QueryItem};
use tokio::net::TcpStream;
use tokio_util::compat::{Compat, TokioAsyncWriteCompatExt};

pub struct MsSession {
    client: Client<Compat<TcpStream>>,
}

impl MsSession {
    pub async fn open(cfg: &ConnConfig) -> DbResult<Self> {
        let mut c = Config::new();
        c.host(cfg.host_or_local());
        c.port(cfg.port_or(1433));
        c.authentication(AuthMethod::sql_server(if cfg.user.is_empty() { "sa" } else { &cfg.user }, &cfg.password));
        if !cfg.database.is_empty() {
            c.database(&cfg.database);
        }
        c.application_name("DBHub");
        // Servidores SQL Server costumam usar certificado autoassinado.
        c.trust_cert();
        c.encryption(if cfg.ssl { EncryptionLevel::Required } else { EncryptionLevel::Off });
        let tcp = TcpStream::connect(c.get_addr()).await.map_err(err)?;
        tcp.set_nodelay(true).map_err(err)?;
        let client = Client::connect(c, tcp.compat_write()).await.map_err(err)?;
        Ok(Self { client })
    }

    pub async fn query(&mut self, sql: &str) -> DbResult<Vec<ResultSet>> {
        let mut stream = self.client.simple_query(sql).await.map_err(err)?;
        let mut out: Vec<ResultSet> = Vec::new();
        while let Some(item) = stream.try_next().await.map_err(err)? {
            match item {
                QueryItem::Metadata(meta) => {
                    out.push(ResultSet { columns: meta.columns().iter().map(|c| c.name().to_string()).collect(), ..Default::default() });
                }
                QueryItem::Row(row) => {
                    if let Some(set) = out.last_mut() {
                        set.push_row(row.into_iter().map(|d| data_to_text(&d)).collect());
                    }
                }
            }
        }
        if out.is_empty() {
            // Comando sem resultado (INSERT/UPDATE/DDL). O TDS não expõe as linhas afetadas aqui.
            out.push(ResultSet::default());
        }
        Ok(out)
    }
}

fn data_to_text(d: &ColumnData<'static>) -> Option<String> {
    use chrono::{DateTime, FixedOffset, NaiveDate, NaiveDateTime, NaiveTime};
    match d {
        ColumnData::U8(v) => v.map(|x| x.to_string()),
        ColumnData::I16(v) => v.map(|x| x.to_string()),
        ColumnData::I32(v) => v.map(|x| x.to_string()),
        ColumnData::I64(v) => v.map(|x| x.to_string()),
        ColumnData::F32(v) => v.map(|x| x.to_string()),
        ColumnData::F64(v) => v.map(|x| x.to_string()),
        ColumnData::Bit(v) => v.map(|x| if x { "1".into() } else { "0".into() }),
        ColumnData::String(v) => v.as_ref().map(|s| s.to_string()),
        ColumnData::Guid(v) => v.map(|g| g.to_string().to_uppercase()),
        ColumnData::Binary(v) => v.as_ref().map(|b| bytes_to_text(b)),
        ColumnData::Numeric(v) => v.map(|n| n.to_string()),
        ColumnData::Xml(v) => v.as_ref().map(|x| x.to_string()),
        ColumnData::DateTime(_) | ColumnData::SmallDateTime(_) | ColumnData::DateTime2(_) => {
            NaiveDateTime::from_sql(d).ok().flatten().map(|v| v.to_string())
        }
        ColumnData::Date(_) => NaiveDate::from_sql(d).ok().flatten().map(|v| v.to_string()),
        ColumnData::Time(_) => NaiveTime::from_sql(d).ok().flatten().map(|v| v.to_string()),
        ColumnData::DateTimeOffset(_) => DateTime::<FixedOffset>::from_sql(d).ok().flatten().map(|v| v.to_string()),
    }
}
