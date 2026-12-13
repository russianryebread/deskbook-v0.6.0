use laravel::http::{IntoResponse, Response};
use laravel::{
    axum::{
        self, Json,
        http::{HeaderMap, StatusCode},
    },
    prelude::Application,
};
use serde_json::{Value as V, json};
use sha2::{Digest, Sha256};
use sqlx::{PgPool, Row};
use std::{env, sync::OnceLock};
mod apps;
mod directory;
mod engine;
mod filters;
mod folders;
mod install;
mod knowledge;
mod policy;
static DB: OnceLock<PgPool> = OnceLock::new();
fn db() -> &'static PgPool {
    DB.get().unwrap()
}
fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}
fn digest(s: &str) -> String {
    hex::encode(Sha256::digest(s))
}
fn field<'a>(v: &'a V, k: &str) -> &'a str {
    v[k].as_str().unwrap_or("").trim()
}
#[derive(Debug)]
struct Error(u16, &'static str);
impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (
            StatusCode::from_u16(self.0).unwrap(),
            Json(json!({"error":self.1})),
        )
            .into_response()
    }
}
impl From<sqlx::Error> for Error {
    fn from(e: sqlx::Error) -> Self {
        eprintln!("Database issue: {e}");
        Error(500, "Storage unavailable")
    }
}
type Result<T> = std::result::Result<T, Error>;
const BAD: Error = Error(422, "Check the required fields");
const AUTH: Error = Error(401, "Sign in with a valid workspace, email and password");
const DENY: Error = Error(403, "Access denied");
#[derive(Clone)]
struct Actor {
    org: String,
    email: String,
    role: String,
    app: String,
    access: directory::Access,
}
impl Actor {
    fn admin(&self) -> bool {
        self.role == "admin" && self.app == "Deskbook"
    }
    async fn token(&self, app: &str) -> Result<String> {
        self.issue_token(app, false).await
    }
    async fn issue_token(&self, app: &str, mcp_admin: bool) -> Result<String> {
        let token = id() + &id();
        sqlx::query(
            "insert into desk_sessions(digest,org,email,app,mcp_admin) values($1,$2,$3,$4,$5)",
        )
        .bind(digest(&token))
        .bind(&self.org)
        .bind(&self.email)
        .bind(app)
        .bind(mcp_admin)
        .execute(db())
        .await?;
        Ok(token)
    }
}
fn bearer(h: &HeaderMap) -> Result<&str> {
    h.get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .ok_or(AUTH)
}
async fn actor(h: &HeaderMap) -> Result<Actor> {
    actor_for(h, false).await.map(|(a, _)| a)
}
async fn actor_for(h: &HeaderMap, mcp: bool) -> Result<(Actor, bool)> {
    let (org, email, app, admin_token): (String, String, String, bool) = sqlx::query_as(
        "select org,email,app,mcp_admin from desk_sessions where digest=$1 and expires>now()",
    )
    .bind(digest(bearer(h)?))
    .fetch_optional(db())
    .await?
    .ok_or(AUTH)?;
    if admin_token && !mcp {
        return Err(DENY);
    }
    let a = directory::resolve(&org, &email, &app).await?;
    if admin_token && a.role != "admin" {
        return Err(DENY);
    }
    if !matches!(app.as_str(), "Deskbook" | "MCP") {
        let configs = install::configs(&org).await?;
        let item = configs.iter().find(|i| i["name"] == app).ok_or(DENY)?;
        if !install::allowed(item, &a.role) {
            return Err(DENY);
        }
    }
    Ok((a, admin_token))
}
async fn login(Json(v): Json<V>) -> Result<Json<V>> {
    let org = field(&v, "org").to_lowercase();
    let email = field(&v, "email").to_lowercase();
    let (role, hash): (String, String) = sqlx::query_as(
        "select role,secret from desk_members where org=$1 and email=$2 and not suspended",
    )
    .bind(&org)
    .bind(&email)
    .fetch_optional(db())
    .await?
    .ok_or(AUTH)?;
    let password = v["password"].as_str().unwrap_or_default().to_string();
    if !tokio::task::spawn_blocking(move || bcrypt::verify(password, &hash).unwrap_or(false))
        .await
        .unwrap_or(false)
    {
        return Err(AUTH);
    }
    let a = Actor {
        org,
        email,
        role,
        app: "Deskbook".into(),
        access: Default::default(),
    };
    Ok(Json(json!({"token":a.token("Deskbook").await?})))
}
async fn state(h: HeaderMap) -> Result<Json<V>> {
    let a = actor(&h).await?;
    let mut data = json!({"org":a.org,"email":a.email,"role":a.role,"app":a.app});
    data["permissions"] = json!(a.access.permissions);
    if a.admin() {
        data["model"] = json!(apps::provider(&a.org));
        if let Some(model) = sqlx::query_scalar::<_, V>(
            "select config from desk_installations where org=$1 and active and is_default",
        )
        .bind(&a.org)
        .fetch_optional(db())
        .await?
        {
            data["model"] = model["model"].clone()
        }
    }
    let events:Vec<V>=sqlx::query_scalar("select (case when $2 then detail else (detail - 'steps' - 'context') || (case when detail->>'status'='Blocked' then jsonb_build_object('status','No matches') else '{}'::jsonb end) end) || jsonb_build_object('id',id,'actor',actor,'date',created) from desk_events where org=$1 and ($2 or (actor=$3 and $4='Deskbook' and created >= (select history_start from desk_members where org=$1 and email=$3))) order by id desc limit 500").bind(&a.org).bind(a.can("traces")).bind(&a.email).bind(&a.app).fetch_all(db()).await?;
    data["events"] = json!(events);
    if a.can("reports") && !a.can("traces") {
        let metrics:Vec<V>=sqlx::query_scalar("select jsonb_build_object('status',detail->>'status','app',detail->>'app') from desk_events where org=$1 order by id desc limit 500").bind(&a.org).fetch_all(db()).await?;
        data["metrics"] = json!(metrics);
    }
    if a.can("knowledge") || a.can("governance") {
        let docs:Vec<V>=sqlx::query_scalar("select (to_jsonb(d)-'org'-'search') - (case when $2 then '' else 'body' end) from desk_docs d where org=$1 order by id desc").bind(&a.org).bind(a.can("knowledge")).fetch_all(db()).await?;
        data["docs"] = json!(docs);
        data["knowledgeGroups"] = json!(knowledge::groups(&a.org).await?);
    }
    if a.can("governance") || a.can("apps") {
        data["rules"] = json!(engine::rules(&a.org).await?)
    }
    if a.can("governance") {
        data["versions"] = json!(policy::history(&a.org).await?)
    }
    if a.can("members") || a.can("governance") || a.can("apps") {
        directory::list(&a.org, &mut data, a.can("members")).await?
    }
    if a.can("apps") {
        data["installs"] = json!(install::list(&a.org, a.admin()).await?)
    }
    if a.app == "Deskbook" {
        data["available"]=json!(install::configs(&a.org).await?.iter().filter(|c|install::allowed(c,&a.role)||a.can("governance")).map(|c|json!({"eligible":install::allowed(c,&a.role),"name":c["name"],"kind":c["kind"],"template":c["template"],"active":c["active"]})).collect::<Vec<_>>())
    }
    Ok(Json(data))
}
async fn trace(org: &str, id: i64) -> Result<V> {
    Ok(sqlx::query_scalar("select detail || jsonb_build_object('id',id,'actor',actor,'date',created) from desk_events where org=$1 and id=$2")
        .bind(org).bind(id).fetch_optional(db()).await?.ok_or(Error(404, "Trace not found"))?)
}
async fn change(
    h: HeaderMap,
    axum::extract::Path(action): axum::extract::Path<String>,
    Json(v): Json<V>,
) -> Result<Json<V>> {
    if action == "logout" {
        sqlx::query("delete from desk_sessions where digest=$1")
            .bind(digest(bearer(&h)?))
            .execute(db())
            .await?;
        return Ok(Json(json!({"ok":true})));
    }
    let a = actor(&h).await?;
    let key = v["id"]
        .as_i64()
        .or_else(|| v["id"].as_str().and_then(|s| s.parse().ok()))
        .unwrap_or(0);
    match action.as_str() {
        "openrouter-models" if a.admin() => return Ok(Json(install::catalog().await?)),
        "query" => return Ok(Json(engine::ask(&a, &v).await?)),
        "trace" if a.can("traces") => {
            return Ok(Json(trace(&a.org, key).await?));
        }

        "tokens" if a.app == "Deskbook" => {
            let app = field(&v, "app");
            if v["admin"] == true {
                if !a.admin() || app != "MCP" {
                    return Err(DENY);
                }
                return Ok(Json(json!({"token":a.issue_token("MCP", true).await?})));
            }
            if app == "MCP" {
                if !a.can("chat") {
                    return Err(DENY);
                }
            } else {
                let items = install::configs(&a.org).await?;
                let item = items
                    .iter()
                    .find(|i| i["name"] == app && install::allowed(i, &a.role))
                    .ok_or(DENY)?;
                if item["template"] == "Website" || (item["kind"] == "interface" && !a.can("chat"))
                {
                    return Err(DENY);
                }
                install::log(
                    &a.org,
                    item["id"].as_i64().unwrap(),
                    json!({"action":"Token issued","message":a.email}),
                )
                .await?;
            }
            return Ok(Json(json!({"token":a.token(app).await?})));
        }
        "organize" if a.can("knowledge") => return Ok(Json(folders::organize(&a.org, &v).await?)),
        "knowledge-group" if a.can("knowledge") => knowledge::update(&a.org, &v).await?,
        "filter-preview" if a.can("apps") => return Ok(Json(filters::preview(&v)?)),
        "documents" => {
            let mut doc = v;
            if !a.can("knowledge") {
                let items = install::configs(&a.org).await?;
                let item = items
                    .iter()
                    .find(|i| {
                        i["name"] == a.app
                            && i["kind"] == "ingestion"
                            && i["template"] != "Website"
                            && install::allowed(i, &a.role)
                    })
                    .ok_or(DENY)?;
                doc["source"] = json!(a.app);
                doc["scope"] = json!("internal");
                let result = knowledge::write(&a.org, &doc, false).await?;
                install::log(
                    &a.org,
                    item["id"].as_i64().unwrap(),
                    json!({"action":if result["indexed"]==true{"Indexed"}else{"Filtered"},"message":a.email}),
                )
                .await?;
                return Ok(Json(result));
            } else {
                return Ok(Json(knowledge::write(&a.org, &doc, true).await?));
            }
        }
        "remove-document" if a.can("knowledge") => {
            folders::organize(&a.org, &json!({"operation":"delete","pages":[key]})).await?;
        }
        "simulate" if a.can("governance") => return Ok(Json(engine::simulate(&a.org, &v).await?)),
        "rules" | "remove-rule" | "rollback" if a.can("governance") => {
            policy::change(&a, &action, &v).await?
        }
        "directory" | "remove-entry" | "members" | "remove-member" | "suspend" | "revoke" => {
            directory::change(&a, &action, &v).await?
        }
        "install" | "test-install" | "sync" | "pause" | "default" if a.can("apps") => {
            return Ok(Json(install::manage(&a, &action, &v).await?));
        }
        _ => return Err(DENY),
    }
    Ok(Json(json!({"ok":true})))
}
async fn member(org: &str, email: &str, role: &str, password: &str) -> Result<()> {
    if org.is_empty()
        || !email.contains('@')
        || !matches!(
            role,
            "admin" | "employee" | "customer" | "analyst" | "executive"
        )
        || !(10..=72).contains(&password.len())
    {
        return Err(BAD);
    }
    let p = password.to_owned();
    let hash = tokio::task::spawn_blocking(move || bcrypt::hash(p, 12))
        .await
        .map_err(|_| BAD)?
        .map_err(|_| BAD)?;
    let result = sqlx::query("insert into desk_members(org,email,role,secret) values($1,$2,$3,$4) on conflict do nothing")
        .bind(org)
        .bind(email.to_lowercase())
        .bind(role)
        .bind(hash)
        .execute(db())
        .await?;
    if result.rows_affected() == 0 {
        return Err(Error(409, "Member already exists"));
    }
    Ok(())
}
#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    let mut options = env::var("DATABASE_URL")
        .unwrap()
        .parse::<sqlx::postgres::PgConnectOptions>()
        .unwrap();
    if env::var("DESK_PREVIEW").is_ok() {
        assert_eq!(env::var("APP_ENV").as_deref(), Ok("local"));
        let pool = PgPool::connect_with(options.clone()).await.unwrap();
        sqlx::query("create schema if not exists desk_preview")
            .execute(&pool)
            .await
            .unwrap();
        options = options.options([("search_path", "desk_preview")]);
    }
    let pool = PgPool::connect_with(options).await.unwrap();
    DB.set(pool).unwrap();
    sqlx::raw_sql(include_str!("../schema.sql"))
        .execute(db())
        .await
        .unwrap();
    knowledge::migrate().await.unwrap();
    match env::args().nth(1).as_deref() {
        Some("seed") => return engine::seed().await.unwrap(),
        Some("create") => {
            return member(
                &env::var("ORG").unwrap().to_lowercase(),
                &env::var("EMAIL").unwrap(),
                "admin",
                &env::var("PASSWORD").unwrap(),
            )
            .await
            .unwrap();
        }
        _ => (),
    }
    tokio::spawn(install::scheduler());
    let app = Application::configure()
        .with_routing(|r, _| {
            r.api(|router| {
                router.post("/login", login);
                router.get("/state", state);
                router.post("/mcp", apps::mcp);
                router.post("/public/chat", apps::public);
                router.post("/{action}", change);
            });
        })
        .create();
    app.boot().await.unwrap();
    let router = axum::Router::new()
        .nest_service(
            "/assets",
            tower_http::services::ServeDir::new("public/build/assets"),
        )
        .route_service(
            "/",
            tower_http::services::ServeFile::new("public/build/index.html"),
        )
        .fallback_service(app.into_router());
    let addr = env::var("DESK_ADDR").unwrap_or("127.0.0.1:8000".into());
    println!("Deskbook at http://{addr}");
    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), router)
        .await
        .unwrap();
}
