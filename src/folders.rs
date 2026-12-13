use super::*;
use sqlx::{Postgres, Transaction};
use std::collections::{HashMap, HashSet};

const MANAGED: Error = Error(
    422,
    "App groups are managed by their import. Choose a manual destination.",
);
type Tx<'a> = Transaction<'a, Postgres>;
pub async fn all(org: &str, tx: &mut Tx<'_>) -> Result<Vec<V>> {
    let mut rows:Vec<V>=sqlx::query_scalar("select jsonb_build_object(
 'name',coalesce(g.label,g.name),'source',g.name,'slug',g.slug,'parent',g.parent,
 'category',g.category,'tags',g.tags,'template',i.config->>'template',
 'managed',i.id is not null or g.name='Website','active',i.active)
 from desk_knowledge_groups g left join desk_installations i on i.org=g.org and i.name=g.name and i.kind='ingestion'
 where g.org=$1 order by lower(coalesce(g.label,g.name))").bind(org).fetch_all(&mut **tx).await?;
    let parents: HashMap<String, String> = rows
        .iter()
        .map(|g| (field(g, "slug").into(), field(g, "parent").into()))
        .collect();
    for group in &mut rows {
        let mut ancestors = vec![];
        let mut p = field(group, "parent");
        while !p.is_empty() {
            if ancestors.len() >= parents.len() {
                return Err(BAD);
            }
            ancestors.push(p);
            p = parents.get(p).ok_or(BAD)?;
        }
        group["ancestors"] = json!(ancestors);
    }
    Ok(rows)
}
fn group<'a>(groups: &'a [V], slug: &str) -> Result<&'a V> {
    groups.iter().find(|g| g["slug"] == slug).ok_or(DENY)
}
fn destination(groups: &[V], slug: &str) -> Result<()> {
    if !slug.is_empty() && group(groups, slug)?["managed"] == true {
        return Err(MANAGED);
    }
    Ok(())
}
fn title(s: &str) -> Result<&str> {
    if s.is_empty() || s.len() > 180 {
        return Err(Error(422, "Enter a name up to 180 bytes"));
    }
    Ok(s)
}
async fn new_folder(
    tx: &mut Tx<'_>,
    org: &str,
    name: &str,
    parent: &str,
    old: &V,
) -> Result<String> {
    let base = knowledge::slug(name);
    let mut slug = base.clone();
    for n in 2..=1000 {
        let r=sqlx::query("insert into desk_knowledge_groups(org,name,label,slug,parent,category,tags) values($1,$2,$3,$4,nullif($5,''),$6,$7) on conflict do nothing").bind(org).bind(format!("manual:{}",id())).bind(name).bind(&slug).bind(parent).bind(field(old,"category")).bind(directory::strings(&old["tags"])).execute(&mut **tx).await?;
        if r.rows_affected() == 1 {
            return Ok(slug);
        }
        slug = format!("{base}-{n}")
    }
    Err(BAD)
}
async fn copy_page(tx: &mut Tx<'_>, org: &str, page: &V, from: &V, target: &str) -> Result<()> {
    let origin = json!({"id":page["id"],"title":page["title"],"group":from,"scope":page["scope"],"owner":page["owner"],"metadata":page["metadata"],"source":page["source"]});
    sqlx::query("insert into desk_docs(org,source,title,body,scope,owner,metadata,page_key,folder,provenance)
select org,source,case when folder=$3 then title||' copy' else title end,body,scope,owner,metadata,$4,$3,provenance||jsonb_build_array($5::jsonb)
from desk_docs where org=$1 and id=$2").bind(org).bind(page["id"].as_i64().ok_or(BAD)?).bind(target).bind(id()).bind(origin).execute(&mut **tx).await?;
    Ok(())
}
pub async fn organize(org: &str, v: &V) -> Result<V> {
    let action = field(v, "operation");
    let target = field(v, "target");
    let mut tx = db().begin().await?;
    sqlx::query("select pg_advisory_xact_lock(hashtext($1))")
        .bind(org)
        .execute(&mut *tx)
        .await?;
    let groups = all(org, &mut tx).await?;
    destination(&groups, target)?;
    if action == "create" {
        let slug = new_folder(&mut tx, org, title(field(v, "name"))?, target, &V::Null).await?;
        tx.commit().await?;
        return Ok(json!({"slug":slug}));
    }
    let selected = directory::strings(&v["folders"]);
    let pages: Vec<i64> = v["pages"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(V::as_i64)
        .collect();
    let count = selected.len() + pages.len();
    if count == 0
        || !matches!(action, "rename" | "transfer" | "duplicate" | "delete")
        || (action == "rename" && count != 1)
    {
        return Err(BAD);
    }
    let mut roots = vec![];
    for slug in &selected {
        let g = group(&groups, slug)?;
        if directory::strings(&g["ancestors"])
            .iter()
            .any(|a| selected.contains(a))
        {
            continue;
        }
        if g["managed"] == true && matches!(action, "delete" | "rename") {
            return Err(MANAGED);
        }
        if action == "transfer"
            && !target.is_empty()
            && (slug == target
                || directory::strings(&group(&groups, target)?["ancestors"]).contains(slug))
        {
            return Err(Error(422, "A folder cannot contain itself"));
        }
        roots.push(g)
    }
    if !pages.is_empty() && action == "transfer" && target.is_empty() {
        return Err(Error(422, "Pages need a destination folder"));
    }
    let mut covered = HashSet::new();
    let mut copied = 0;
    let mut moved = 0;
    for root in roots {
        let slug = field(root, "slug");
        let mut subtree: Vec<_> = groups
            .iter()
            .filter(|g| {
                g["slug"] == slug
                    || directory::strings(&g["ancestors"])
                        .iter()
                        .any(|a| a == slug)
            })
            .collect();
        subtree.sort_by_key(|g| g["ancestors"].as_array().unwrap().len());
        let slugs: Vec<String> = subtree
            .iter()
            .map(|g| field(g, "slug").to_owned())
            .collect();
        covered.extend(slugs.iter().cloned());
        match action {
            "rename" => {
                sqlx::query("update desk_knowledge_groups set label=$3 where org=$1 and slug=$2")
                    .bind(org)
                    .bind(slug)
                    .bind(title(field(v, "name"))?)
                    .execute(&mut *tx)
                    .await?;
            }
            "delete" => {
                if subtree.iter().any(|g| g["source"] == "Markdown") {
                    return Err(Error(422, "Keep the built-in Markdown destination"));
                }
                sqlx::query("delete from desk_docs where org=$1 and folder=any($2)")
                    .bind(org)
                    .bind(&slugs)
                    .execute(&mut *tx)
                    .await?;
                sqlx::query("delete from desk_knowledge_groups where org=$1 and slug=any($2)")
                    .bind(org)
                    .bind(&slugs)
                    .execute(&mut *tx)
                    .await?;
            }
            "transfer" if root["managed"] != true => {
                sqlx::query("update desk_knowledge_groups set parent=nullif($3,'') where org=$1 and slug=$2").bind(org).bind(slug).bind(target).execute(&mut *tx).await?;
                moved += 1
            }
            _ => {
                if root["managed"] == true && v["snapshot"] != true {
                    return Err(Error(409, "Confirm an independent snapshot first"));
                }
                let mut map = HashMap::<String, String>::new();
                for g in subtree {
                    let orig = field(g, "slug");
                    let parent = if orig == slug {
                        if action == "duplicate" {
                            field(root, "parent")
                        } else {
                            target
                        }
                    } else {
                        map.get(field(g, "parent")).ok_or(BAD)?
                    };
                    let mut name = field(g, "name").to_owned();
                    if orig == slug {
                        name.push_str(if g["managed"] == true {
                            " snapshot"
                        } else {
                            " copy"
                        })
                    }
                    let new = new_folder(&mut tx, org, &name, parent, g).await?;
                    let items:Vec<V>=sqlx::query_scalar("select to_jsonb(d)-'body'-'search'-'provenance' from desk_docs d where org=$1 and folder=$2 for update").bind(org).bind(orig).fetch_all(&mut *tx).await?;
                    for item in items {
                        copy_page(&mut tx, org, &item, g, &new).await?;
                        copied += 1
                    }
                    map.insert(orig.to_owned(), new);
                }
            }
        }
    }
    for key in pages {
        let page: V = sqlx::query_scalar(
            "select to_jsonb(d)-'search'-'body' from desk_docs d where org=$1 and id=$2 for update",
        )
        .bind(org)
        .bind(key)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(DENY)?;
        let folder = field(&page, "folder");
        if covered.contains(folder) {
            continue;
        }
        let from = group(&groups, folder)?;
        let managed = from["managed"] == true;
        match action {
            "delete" if !managed => {
                sqlx::query("delete from desk_docs where org=$1 and id=$2")
                    .bind(org)
                    .bind(key)
                    .execute(&mut *tx)
                    .await?;
            }
            "rename" if !managed => {
                sqlx::query("update desk_docs set title=$3 where org=$1 and id=$2")
                    .bind(org)
                    .bind(key)
                    .bind(title(field(v, "name"))?)
                    .execute(&mut *tx)
                    .await?;
            }
            "transfer" if !managed => {
                sqlx::query("update desk_docs set folder=$3 where org=$1 and id=$2")
                    .bind(org)
                    .bind(key)
                    .bind(target)
                    .execute(&mut *tx)
                    .await?;
                moved += 1
            }
            "transfer" | "duplicate" => {
                if managed && v["snapshot"] != true {
                    return Err(Error(409, "Confirm an independent snapshot first"));
                }
                let dest = if action == "duplicate" && !managed {
                    folder
                } else {
                    target
                };
                if dest.is_empty() {
                    return Err(MANAGED);
                }
                copy_page(&mut tx, org, &page, from, dest).await?;
                copied += 1
            }
            _ => return Err(MANAGED),
        }
    }
    tx.commit().await?;
    Ok(json!({"moved":moved,"copied":copied}))
}
