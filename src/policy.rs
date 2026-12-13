use super::*;
use sqlx::{Postgres, Transaction};

pub struct Input<'a> {
    pub a: &'a Actor,
    pub q: &'a str,
    pub doc: &'a V,
}
fn validate_expr(x: &V, depth: u8) -> Result<()> {
    if depth > 12 {
        return Err(BAD);
    }
    match field(x, "op") {
        "AND" | "OR" | "NOT" => {
            let children = x["terms"].as_array().ok_or(BAD)?;
            if children.is_empty() || (x["op"] == "NOT" && children.len() != 1) {
                return Err(Error(
                    422,
                    "Each logical group needs a condition. NOT takes one condition.",
                ));
            }
            for term in children {
                validate_expr(term, depth + 1)?
            }
        }
        "" if matches!(
            field(x, "field"),
            "role"
                | "group"
                | "member"
                | "source"
                | "document"
                | "metadata"
                | "app"
                | "query"
                | "knowledge"
                | "tag"
                | "category"
                | "scope"
        ) && !field(x, "value").is_empty()
            && (x["field"] != "metadata" || !field(x, "key").is_empty()) => {}
        _ => return Err(Error(422, "Complete each policy condition")),
    }
    Ok(())
}
fn validate(r: &V, depth: u8) -> Result<()> {
    if depth > 10
        || !matches!(field(r, "effect"), "allow" | "deny")
        || (depth == 0
            && ["name", "role", "source", "app"]
                .iter()
                .any(|k| field(r, k).is_empty()))
    {
        return Err(BAD);
    }
    if !r["when"].is_null() {
        validate_expr(&r["when"], 0)?
    } else if depth > 0 {
        return Err(Error(422, "Each branch needs a condition"));
    }
    if !r["children"].is_null() {
        for child in r["children"].as_array().ok_or(BAD)? {
            validate(child, depth + 1)?
        }
    }
    Ok(())
}
fn test(x: &V, i: &Input) -> bool {
    let value = field(x, "value");
    let terms = || x["terms"].as_array().into_iter().flatten();
    match field(x, "op") {
        "AND" => terms().all(|t| test(t, i)),
        "OR" => terms().any(|t| test(t, i)),
        "NOT" => !test(&x["terms"][0], i),
        _ => match field(x, "field") {
            "knowledge" => {
                field(&i.doc["group"], "slug") == value
                    || directory::strings(&i.doc["group"]["ancestors"])
                        .iter()
                        .any(|p| p == value)
            }
            "tag" => directory::strings(&i.doc["group"]["tags"])
                .iter()
                .any(|t| t.eq_ignore_ascii_case(value)),
            "category" => field(&i.doc["group"], "category").eq_ignore_ascii_case(value),
            "member" => i.a.email == value,
            "role" => i.a.role == value,
            "group" => i.a.access.groups.iter().any(|g| g == value),
            "app" => i.a.app == value,
            "query" => i.q.to_lowercase().contains(&value.to_lowercase()),
            "document" => value.parse::<i64>().is_ok_and(|id| i.doc["id"] == id),
            "source" | "scope" => field(i.doc, field(x, "field")) == value,
            "metadata" => field(&i.doc["metadata"], field(x, "key")) == value,
            _ => false,
        },
    }
}
fn paths(node: &V, i: &Input, denied: bool, path: &mut Vec<V>, out: &mut Vec<V>) {
    if !node["when"].is_null() && !test(&node["when"], i) {
        return;
    }
    let deny = denied || node["effect"] == "deny";
    path.push(json!({"name":node["name"],"when":node["when"],"effect":node["effect"]}));
    if let Some(children) = node["children"].as_array().filter(|a| !a.is_empty()) {
        for c in children {
            paths(c, i, deny, path, out)
        }
    } else {
        out.push(json!({"path":path,"effect":if deny{"deny"}else{"allow"}}))
    }
    path.pop();
}
pub fn decide(i: &Input, rules: &[V], limits: &[Vec<i64>]) -> (&'static str, Vec<V>) {
    let a = i.a;
    match field(i.doc, "scope") {
        "public" => (),
        "internal" if a.role == "admin" || a.access.permissions.iter().any(|x| x == "internal") => {
        }
        "customer"
            if a.role == "admin"
                || (a.role == "customer"
                    && !a.email.is_empty()
                    && a.email == field(i.doc, "owner")) => {}
        _ => return ("Restricted classification", vec![]),
    }
    let mut matched = vec![];
    let mut granted = false;
    let mut denied = false;
    for r in rules {
        if ![
            ("source", field(i.doc, "source")),
            ("role", &a.role),
            ("app", &a.app),
        ]
        .iter()
        .all(|(k, val)| field(r, k) == "*" || field(r, k) == *val)
            || !i
                .q
                .to_lowercase()
                .contains(&field(r, "contains").to_lowercase())
        {
            continue;
        }
        let mut hits = vec![];
        paths(r, i, false, &mut vec![], &mut hits);
        for hit in hits {
            let allowed = hit["effect"] == "allow";
            let assigned = limits
                .iter()
                .all(|l| l.is_empty() || l.contains(&r["id"].as_i64().unwrap_or(0)));
            denied |= !allowed;
            granted |= allowed && assigned;
            matched.push(json!({"name":r["name"],"id":r["id"],"role":r["role"],"source":r["source"],"app":r["app"],"contains":r["contains"],"effect":hit["effect"],"path":hit["path"],"assigned":assigned}));
        }
    }
    (
        if denied {
            "Explicit denial"
        } else if granted {
            "Allowed"
        } else if !matched.is_empty() {
            "Outside assigned policies"
        } else {
            "No matching grant"
        },
        matched,
    )
}
pub fn draft(v: &V) -> Result<V> {
    let rule = json!({"name":field(v,"name"),"role":field(v,"role"),"source":field(v,"source"),"app":field(v,"app"),"contains":field(v,"contains"),"effect":field(v,"effect"),"when":v["when"],"children":v["children"]});
    if rule.to_string().len() > 32000 {
        return Err(BAD);
    }
    validate(&rule, 0)?;
    Ok(rule)
}
async fn snapshot(tx: &mut Transaction<'_, Postgres>, a: &Actor, label: &str) -> Result<()> {
    sqlx::query("insert into desk_versions(org,actor,action,snapshot) select $1,$2,$3,coalesce(jsonb_agg(policy||jsonb_build_object('id',id) order by id desc),'[]') from desk_rules where org=$1").bind(&a.org).bind(&a.email).bind(label).execute(&mut **tx).await?;
    Ok(())
}
pub async fn history(org: &str) -> Result<Vec<V>> {
    Ok(sqlx::query_scalar(
        "select to_jsonb(v)-'org' from desk_versions v where org=$1 order by id desc",
    )
    .bind(org)
    .fetch_all(db())
    .await?)
}
// A single statement gives the rules and version one PostgreSQL snapshot.
pub async fn current(org: &str) -> Result<V> {
    Ok(sqlx::query_scalar("select jsonb_build_object('version', coalesce((select max(id) from desk_versions where org=$1),0), 'rules', coalesce((select jsonb_agg(policy || jsonb_build_object('id',id) order by id desc) from desk_rules where org=$1),'[]'::jsonb))")
        .bind(org).fetch_one(db()).await?)
}
pub async fn change(a: &Actor, action: &str, v: &V) -> Result<()> {
    let org = &a.org;
    let key = v["id"].as_i64().unwrap_or_default();
    let mut tx = db().begin().await?;
    sqlx::query("select pg_advisory_xact_lock(hashtext($1))")
        .bind(org)
        .execute(&mut *tx)
        .await?;
    let current: i64 =
        sqlx::query_scalar("select coalesce(max(id),0) from desk_versions where org=$1")
            .bind(org)
            .fetch_one(&mut *tx)
            .await?;
    if v["version"].as_i64().is_some_and(|x| x != current) {
        return Err(Error(409, "Policies changed. Refresh before publishing."));
    }
    if current == 0 {
        snapshot(&mut tx, a, "Initial policies").await?
    }
    let label = match action {
        "rules" => {
            let r = draft(v)?;
            if key == 0 {
                sqlx::query("insert into desk_rules(org,policy) values($1,$2)")
                    .bind(org)
                    .bind(&r)
                    .execute(&mut *tx)
                    .await?;
            } else if sqlx::query("update desk_rules set policy=$3 where org=$1 and id=$2")
                .bind(org)
                .bind(key)
                .bind(&r)
                .execute(&mut *tx)
                .await?
                .rows_affected()
                == 0
            {
                return Err(BAD);
            }
            format!("Published {}", field(&r, "name"))
        }
        "remove-rule" => {
            let name: String = sqlx::query_scalar(
                "delete from desk_rules where org=$1 and id=$2 returning policy->>'name'",
            )
            .bind(org)
            .bind(key)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or(BAD)?;
            format!("Removed {name}")
        }
        "rollback" => {
            let old: V =
                sqlx::query_scalar("select snapshot from desk_versions where org=$1 and id=$2")
                    .bind(org)
                    .bind(key)
                    .fetch_optional(&mut *tx)
                    .await?
                    .ok_or(BAD)?;
            sqlx::query("delete from desk_rules where org=$1")
                .bind(org)
                .execute(&mut *tx)
                .await?;
            sqlx::query("insert into desk_rules(org,id,policy) select $1,(value->>'id')::bigint,value-'id' from jsonb_array_elements($2)").bind(org).bind(old).execute(&mut *tx).await?;
            format!("Restored version {key}")
        }
        _ => return Err(BAD),
    };
    snapshot(&mut tx, a, &label).await?;
    tx.commit().await?;
    Ok(())
}
#[test]
fn nested_paths() {
    let mut a = Actor {
        org: "x".into(),
        role: "employee".into(),
        app: "MCP".into(),
        email: "e".into(),
        access: Default::default(),
    };
    let doc = json!({"scope":"public","source":"Wiki","id":3,"metadata":{"team":"West"}});
    let tree = json!({"id":1,"name":"Path","role":"*","app":"*","source":"*","effect":"allow","when":{"field":"group","value":"Sales"},"children":[
{"effect":"allow","when":{"op":"AND","terms":[{"field":"metadata","key":"team","value":"West"},{"op":"NOT","terms":[{"field":"role","value":"customer"}]}]}},
{"effect":"deny","when":{"op":"OR","terms":[{"field":"query","value":"private"},{"field":"document","value":"4"}]}}]});
    validate(&tree, 0).unwrap();
    let check = |a: &Actor, q: &str, limits: &[Vec<i64>]| {
        decide(
            &Input { a, q, doc: &doc },
            std::slice::from_ref(&tree),
            limits,
        )
        .0
    };
    assert_eq!(check(&a, "", &[]), "No matching grant");
    a.access.groups.push("Sales".into());
    assert_eq!(check(&a, "", &[]), "Allowed");
    assert_eq!(check(&a, "private", &[]), "Explicit denial");
    assert_eq!(check(&a, "", &[vec![2]]), "Outside assigned policies");
}
