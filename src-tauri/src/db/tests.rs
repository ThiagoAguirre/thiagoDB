//! Testes contra servidores reais. Rodam só com `DBHUB_LIVE_TESTS=1`
//! (veja o README para subir os bancos com Docker).

use super::*;

fn live() -> bool {
    std::env::var("DBHUB_LIVE_TESTS").is_ok()
}

fn env(k: &str, d: &str) -> String {
    std::env::var(k).unwrap_or_else(|_| d.to_string())
}

async fn exercise(cfg: ConnConfig, select: &str, table_hint: &str) {
    let mut s = Session::open(&cfg).await.expect("conectar");
    let info = s.server_info().await.unwrap();
    assert!(!info.version.is_empty(), "versão vazia");
    let out = s.run(select).await.unwrap();
    assert!(!out.results.is_empty());
    let set = &out.results[0];
    assert!(!set.columns.is_empty(), "sem colunas");
    let objs = s.objects().await.unwrap();
    let obj = objs.iter().find(|o| o.name == table_hint).unwrap_or_else(|| panic!("tabela {table_hint} não listada: {objs:?}"));
    let cols = s.columns(&obj.schema, &obj.name).await.unwrap();
    assert!(cols.iter().any(|c| c.primary_key), "PK não detectada: {cols:?}");
    println!("{:?} {} → {:?} / {} objetos / {:?}", cfg.kind, info.version, set, objs.len(), cols);
}

#[tokio::test]
async fn postgres_live() {
    if !live() {
        return;
    }
    let cfg = ConnConfig {
        kind: DbKind::Postgres,
        host: env("PG_HOST", "localhost"),
        port: None,
        user: "postgres".into(),
        password: env("PG_PASS", "postgres"),
        database: "loja".into(),
        file: String::new(),
        ssl: false,
    };
    exercise(cfg.clone(), "SELECT * FROM clientes ORDER BY id; SELECT 1 AS um", "clientes").await;
    let mut s = Session::open(&cfg).await.unwrap();
    let out = s.run("UPDATE clientes SET saldo = saldo WHERE id = 1").await.unwrap();
    assert_eq!(out.results[0].rows_affected, Some(1));
    assert!(s.run("SELECT * FROM nao_existe").await.is_err());
}

#[tokio::test]
async fn mysql_live() {
    if !live() {
        return;
    }
    let cfg = ConnConfig {
        kind: DbKind::Mysql,
        host: env("MY_HOST", "127.0.0.1"),
        port: None,
        user: "dev".into(),
        password: "dev".into(),
        database: "loja".into(),
        file: String::new(),
        ssl: false,
    };
    exercise(cfg.clone(), "SELECT * FROM produtos ORDER BY id", "produtos").await;
    let mut s = Session::open(&cfg).await.unwrap();
    let out = s.run("SELECT 1 AS a; UPDATE produtos SET preco = preco WHERE id <= 2").await.unwrap();
    assert_eq!(out.results.len(), 2);
}

#[tokio::test]
async fn sqlite_live() {
    let dir = std::env::temp_dir().join(format!("dbhub-test-{}.db", std::process::id()));
    let cfg = ConnConfig {
        kind: DbKind::Sqlite,
        host: String::new(),
        port: None,
        user: String::new(),
        password: String::new(),
        database: String::new(),
        file: dir.to_string_lossy().into(),
        ssl: false,
    };
    let mut s = Session::open(&cfg).await.unwrap();
    let out = s
        .run("CREATE TABLE t(id INTEGER PRIMARY KEY, nome TEXT, b BLOB); INSERT INTO t(nome, b) VALUES ('a', x'00ff'), (NULL, NULL); SELECT * FROM t")
        .await
        .unwrap();
    assert_eq!(out.results.len(), 3);
    assert_eq!(out.results[1].rows_affected, Some(2));
    assert_eq!(out.results[2].rows[0][2].as_deref(), Some("<binário 2 bytes>"));
    assert_eq!(out.results[2].rows[1][1], None);
    drop(s);
    exercise(cfg, "SELECT * FROM t", "t").await;
    let _ = std::fs::remove_file(dir);
}

#[tokio::test]
async fn sqlserver_live() {
    if !live() {
        return;
    }
    let cfg = ConnConfig {
        kind: DbKind::Sqlserver,
        host: env("MS_HOST", "localhost"),
        port: None,
        user: "sa".into(),
        password: env("MS_PASS", "Dbhub!2026"),
        database: "master".into(),
        file: String::new(),
        ssl: false,
    };
    let mut s = Session::open(&cfg).await.expect("conectar");
    s.run("IF OBJECT_ID('dbo.pedidos') IS NULL CREATE TABLE dbo.pedidos(id INT IDENTITY PRIMARY KEY, valor DECIMAL(10,2), criado DATETIME2 DEFAULT SYSDATETIME(), guid UNIQUEIDENTIFIER DEFAULT NEWID(), quando DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()); INSERT INTO dbo.pedidos(valor) VALUES (12.5)")
        .await
        .unwrap();
    drop(s);
    exercise(cfg, "SELECT TOP 5 * FROM dbo.pedidos", "pedidos").await;
}
