# DBHub

Cliente de bancos de dados para **Linux e Windows**, no estilo DBeaver e Antares.
Todos os seus bancos, containers e consultas em um único centro de controle.

Feito com [Tauri 2](https://v2.tauri.app) (Rust) + React + TypeScript, seguindo o design "DBHub — Design do aplicativo".

## Plano

1. **Fundação e interface DBHub** — projeto Tauri, layout do design (barra lateral, abas, editor SQL, resultados) e build automático para Linux e Windows. ✅
2. **Bancos SQL** — PostgreSQL, MySQL/MariaDB, SQLite e SQL Server: conexões salvas, navegação de schemas, editor com autocompletar e grade de resultados. ✅
3. **Redis e Docker** — navegador de chaves do Redis e painel Docker para subir e conectar em bancos com um clique.
4. **Instaladores e acabamento** — exportar/importar dados, tema claro/escuro e instaladores finais.

## Rodando em desenvolvimento

Pré-requisitos: [Node.js 22+](https://nodejs.org), [Rust](https://rustup.rs) e as dependências do Tauri para o seu sistema
([guia oficial](https://v2.tauri.app/start/prerequisites/)).

- **Linux (Ubuntu/Debian):**
  ```sh
  sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev
  ```
- **Windows:** Microsoft C++ Build Tools ("Desenvolvimento para desktop com C++") e WebView2 (já vem no Windows 10/11).

```sh
npm install
npm run tauri dev     # abre o app com recarregamento automático
```

Só a interface, no navegador: `npm run dev` e abra http://localhost:1420.

## Gerando os instaladores

```sh
npm run tauri build
```

Os arquivos ficam em `src-tauri/target/release/bundle/` (`.deb` e `.AppImage` no Linux, `.msi` e `.exe` no Windows).
O GitHub Actions também gera esses instaladores a cada push e pull request: veja a aba **Actions** do repositório.

## Conexões

- **Nova conexão** aceita uma string de conexão (`postgresql://…`, `mysql://…`, `sqlserver://…`,
  `Server=…;Database=…;User Id=…;Password=…` ou o caminho de um arquivo `.db`/`.sqlite`) ou os campos preenchidos à mão.
- As conexões ficam em `connections.json` na pasta de configuração do app
  (`~/.config/com.thiagoaguirre.dbhub` no Linux, `%APPDATA%\com.thiagoaguirre.dbhub` no Windows).
  **As senhas ficam nesse arquivo em texto puro**; guardar no chaveiro do sistema está na lista de melhorias.
- Conexões marcadas como **Produção** pedem confirmação antes de comandos que alteram dados ou estrutura.
- "Exigir SSL" usa TLS e aceita certificados autoassinados.

## Testes

```sh
cd src-tauri
cargo test                       # testes que não precisam de servidor (SQLite)
DBHUB_LIVE_TESTS=1 cargo test    # também PostgreSQL, MySQL e SQL Server locais
```

Para os testes com servidores, suba os bancos com Docker, por exemplo:

```sh
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16
docker run -d -p 3306:3306 -e MARIADB_ROOT_PASSWORD=dev mariadb:11
docker run -d -p 1433:1433 -e ACCEPT_EULA=Y -e 'MSSQL_SA_PASSWORD=Dbhub!2026' mcr.microsoft.com/mssql/server:2022-latest
```

Os testes esperam um banco `loja` com as tabelas `clientes` (PostgreSQL) e `produtos` (MySQL); veja `src-tauri/src/db/tests.rs`.

## Atalhos

| Atalho | Ação |
| --- | --- |
| `Ctrl K` | Paleta de comandos |
| `Ctrl T` | Nova consulta (no Editor SQL) |
| `Ctrl Enter` | Executar consulta (ou só o trecho selecionado) |

## Estrutura

```
src/                 interface React
  components/        barra de título, navegação, editor SQL, paleta
  views/             telas (Início, Editor SQL, telas futuras)
  styles/tokens.css  cores e fontes do design DBHub
src-tauri/           backend Rust (Tauri)
  src/db/            drivers: postgres, mysql, sqlite, mssql
```
