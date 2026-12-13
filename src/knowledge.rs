use super::*;
use sqlx::{Postgres, Transaction};
pub fn slug(name: &str) -> String {
    let s = name
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|x| !x.is_empty())
        .collect::<Vec<_>>()
        .join("-")
        .to_lowercase();
    if s.is_empty() {
        format!("group-{}", &digest(name)[..8])
    } else {
        s.chars()
            .take(80)
            .collect::<String>()
            .trim_end_matches('-')
            .into()
    }
}
pub async fn ensure(
    tx: &mut Transaction<'_, Postgres>,
    org: &str,
    name: &str,
    requested: &str,
) -> Result<String> {
    let base = slug(name);
    let mut proposed = if requested.is_empty() {
        base.clone()
    } else {
        requested.to_string()
    };
    if slug(&proposed) != proposed {
        return Err(Error(
            422,
            "Use lowercase letters, numbers and single hyphens for the slug",
        ));
    }
    for n in 2..=1000 {
        if let Some(existing) = sqlx::query_scalar::<_, String>(
            "select slug from desk_knowledge_groups where org=$1 and name=$2",
        )
        .bind(org)
        .bind(name)
        .fetch_optional(&mut **tx)
        .await?
        {
            if !requested.is_empty() && existing != requested {
                return Err(Error(409, "This group's slug is already assigned"));
            }
            return Ok(existing);
        }
        let inserted=sqlx::query("insert into desk_knowledge_groups(org,name,slug) values($1,$2,$3) on conflict do nothing").bind(org).bind(name).bind(&proposed).execute(&mut **tx).await?;
        if inserted.rows_affected() == 1 {
            return Ok(proposed);
        }
        if !requested.is_empty() {
            return Err(Error(409, "That slug is in use. Choose another."));
        }
        proposed = format!("{}-{n}", base[..base.len().min(74)].trim_end_matches('-'));
    }
    Err(BAD)
}
pub async fn migrate() -> Result<()> {
    let mut tx = db().begin().await?;
    let missing:Vec<(String,String)>=sqlx::query_as("select org,name from (select org,source as name from desk_docs union select org,name from desk_installations where kind='ingestion') s where not exists (select 1 from desk_knowledge_groups g where g.org=s.org and g.name=s.name) order by org,name").fetch_all(&mut *tx).await?;
    for (org, name) in missing {
        ensure(&mut tx, &org, &name, "").await?;
    }
    sqlx::query("update desk_installations i set config=config||jsonb_build_object('slug',g.slug) from desk_knowledge_groups g where i.org=g.org and i.kind='ingestion' and i.name=g.name and i.config->>'slug' is null").execute(&mut *tx).await?;
    sqlx::query("update desk_docs d set page_key=encode(sha256(convert_to(metadata->>'url','UTF8')),'hex') from desk_installations i where d.org=i.org and d.source=i.name and i.config->>'template'='Website' and metadata->>'url' is not null and page_key=encode(sha256(convert_to(title,'UTF8')),'hex') and d.id=(select max(p.id) from desk_docs p where p.org=d.org and p.source=d.source and p.metadata->>'url'=d.metadata->>'url') and not exists(select 1 from desk_docs q where q.org=d.org and q.source=d.source and q.page_key=encode(sha256(convert_to(d.metadata->>'url','UTF8')),'hex'))").execute(&mut *tx).await?;
    sqlx::query("update desk_docs d set folder=g.slug from desk_knowledge_groups g where d.org=g.org and d.source=g.name and d.folder is null").execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(())
}
pub async fn groups(org: &str) -> Result<Vec<V>> {
    let mut tx = db().begin().await?;
    let groups = folders::all(org, &mut tx).await?;
    tx.commit().await?;
    Ok(groups)
}
pub async fn update(org: &str, v: &V) -> Result<()> {
    let mut tags = directory::strings(&v["tags"])
        .into_iter()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>();
    tags.sort();
    tags.dedup();
    let category = field(v, "category");
    if tags.len() > 50 || tags.iter().any(|s| s.len() > 80) || category.len() > 100 {
        return Err(BAD);
    }
    if sqlx::query("update desk_knowledge_groups set tags=$3,category=$4 where org=$1 and slug=$2")
        .bind(org)
        .bind(field(v, "slug"))
        .bind(tags)
        .bind(category)
        .execute(db())
        .await?
        .rows_affected()
        == 0
    {
        return Err(BAD);
    }
    Ok(())
}
pub struct Batch {
    pub tx: Transaction<'static, Postgres>,
    org: String,
    name: String,
    filters: filters::Filters,
    pub removed: usize,
}
impl Batch {
    pub async fn start(org: &str, name: &str, config: &V, import: bool) -> Result<Self> {
        let mut tx = db().begin().await?;
        ensure(&mut tx, org, name, "").await?;
        let previous: V = sqlx::query_scalar(
            "select applied_filters from desk_knowledge_groups where org=$1 and name=$2 for update",
        )
        .bind(org)
        .bind(name)
        .fetch_one(&mut *tx)
        .await?;
        let rules = if config["filters"].is_null() {
            json!([])
        } else {
            config["filters"].clone()
        };
        let filters = filters::Filters::new(&rules)?;
        let mut batch = Self {
            tx,
            org: org.into(),
            name: name.into(),
            filters,
            removed: 0,
        };
        if import && config["template"] == "Website" {
            let include = apps::patterns(field(config, "include"))?;
            let exclude = apps::patterns(field(config, "exclude"))?;
            if !include.is_empty() || !exclude.is_empty() {
                let prior:Vec<(String,String)>=sqlx::query_as("select page_key,metadata->>'url' from desk_docs where org=$1 and source=$2 and provenance='[]' and metadata->>'url' is not null").bind(org).bind(name).fetch_all(&mut *batch.tx).await?;
                for (key, url) in prior {
                    let parsed = reqwest::Url::parse(&url).ok();
                    let matches = |r: &regex::Regex| {
                        r.is_match(&url) || parsed.as_ref().is_some_and(|u| r.is_match(u.path()))
                    };
                    if exclude.iter().any(matches)
                        || (!include.is_empty() && !include.iter().any(matches))
                    {
                        batch.remove(&key).await?
                    }
                }
            }
        }
        if import && previous != rules {
            let prior: Vec<V> = sqlx::query_scalar(
                "select to_jsonb(d)-'search' from desk_docs d where org=$1 and source=$2 and provenance='[]'",
            )
            .bind(org)
            .bind(name)
            .fetch_all(&mut *batch.tx)
            .await?;
            let added = if let (Some(old), Some(new)) = (previous.as_array(), rules.as_array())
                && new.starts_with(old)
            {
                json!(&new[old.len()..])
            } else {
                rules.clone()
            };
            let changes = filters::Filters::new(&added)?;
            for mut doc in prior {
                let key = field(&doc, "page_key").to_string();
                if changes.apply(&mut doc)? {
                    batch.store(&doc, &key).await?
                } else {
                    batch.remove(&key).await?
                }
            }
            sqlx::query(
                "update desk_knowledge_groups set applied_filters=$3 where org=$1 and name=$2",
            )
            .bind(org)
            .bind(name)
            .bind(rules)
            .execute(&mut *batch.tx)
            .await?;
        }
        Ok(batch)
    }
    async fn remove(&mut self, key: &str) -> Result<()> {
        self.removed +=
            sqlx::query("delete from desk_docs where org=$1 and source=$2 and page_key=$3")
                .bind(&self.org)
                .bind(&self.name)
                .bind(key)
                .execute(&mut *self.tx)
                .await?
                .rows_affected() as usize;
        Ok(())
    }
    pub async fn ingest(&mut self, mut doc: V, key: &str) -> Result<bool> {
        if !self.filters.apply(&mut doc)? {
            self.remove(key).await?;
            return Ok(false);
        }
        self.store(&doc, key).await?;
        Ok(true)
    }
    async fn store(&mut self, v: &V, key: &str) -> Result<()> {
        let (title, body, scope, owner) = (
            field(v, "title"),
            field(v, "body"),
            field(v, "scope"),
            field(v, "owner"),
        );
        let meta = if v["metadata"].is_null() {
            json!({})
        } else {
            v["metadata"].clone()
        };
        if self.name.is_empty()
            || self.name.len() > 100
            || title.is_empty()
            || body.is_empty()
            || title.len() > 500
            || !matches!(scope, "internal" | "customer" | "public")
            || (scope == "customer" && owner.is_empty())
        {
            return Err(BAD);
        }
        if !meta
            .as_object()
            .is_some_and(|m| m.values().all(V::is_string))
        {
            return Err(Error(422, "Metadata must contain text key/value pairs"));
        }
        sqlx::query("insert into desk_docs(org,source,title,body,scope,owner,metadata,page_key,folder)
 values($1,$2,$3,$4,$5,$6,$7,$8,(select slug from desk_knowledge_groups where org=$1 and name=$2)) on conflict(org,source,page_key)
 do update set title=excluded.title,body=excluded.body,scope=excluded.scope,owner=excluded.owner,metadata=excluded.metadata").bind(&self.org).bind(&self.name).bind(title).bind(body).bind(scope).bind(owner.to_lowercase()).bind(meta).bind(key).execute(&mut *self.tx).await?;
        Ok(())
    }
}
pub async fn write(org: &str, v: &V, editor: bool) -> Result<V> {
    let name = field(v, "source");
    let config=sqlx::query_scalar::<_,V>("select config || jsonb_build_object('active',active) from desk_installations where org=$1 and kind='ingestion' and name=$2").bind(org).bind(name).fetch_optional(db()).await?.unwrap_or(V::Null);
    let mut batch = Batch::start(org, name, &config, !editor || !v["id"].is_i64()).await?;
    if let Some(id) = v["id"].as_i64().filter(|_| editor) {
        let key: String = sqlx::query_scalar(
            "select page_key from desk_docs where org=$1 and source=$2 and id=$3 and provenance='[]'",
        )
        .bind(org)
        .bind(name)
        .bind(id)
        .fetch_optional(&mut *batch.tx)
        .await?
        .ok_or(DENY)?;
        batch.store(v, &key).await?;
        batch.tx.commit().await?;
        return Ok(json!({"ok":true}));
    }
    if field(v, "title").is_empty() || field(v, "body").is_empty() {
        return Err(BAD);
    }
    if !config.is_null() && (config["active"] != true || config["template"] == "Website") {
        return Err(Error(422, "Choose an active upload app"));
    }
    let target = field(v, "folder");
    let mut key = digest(field(v, "title"));
    if !target.is_empty() {
        if !editor || name != "Markdown" {
            return Err(DENY);
        }
        let groups = folders::all(org, &mut batch.tx).await?;
        if !groups
            .iter()
            .any(|g| g["slug"] == target && g["managed"] == false)
        {
            return Err(DENY);
        }
        key=sqlx::query_scalar("select page_key from desk_docs where org=$1 and folder=$2 and title=$3 and source='Markdown' and provenance='[]' order by id limit 1").bind(org).bind(target).bind(field(v,"title")).fetch_optional(&mut *batch.tx).await?.unwrap_or_else(id);
    }
    let indexed = batch.ingest(v.clone(), &key).await?;
    if indexed && !target.is_empty() {
        sqlx::query("update desk_docs set folder=$4 where org=$1 and source=$2 and page_key=$3")
            .bind(org)
            .bind(name)
            .bind(key)
            .bind(target)
            .execute(&mut *batch.tx)
            .await?;
    }
    let removed = batch.removed;
    batch.tx.commit().await?;
    Ok(json!({"ok":true,"indexed":indexed,"removed":removed}))
}
