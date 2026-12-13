use super::*;
pub async fn rules(org: &str) -> Result<Vec<V>> {
    Ok(sqlx::query_scalar("select policy || jsonb_build_object('id',id) from desk_rules where org=$1 order by id desc").bind(org).fetch_all(db()).await?)
}
pub async fn add_rule(org: &str, v: V) -> Result<()> {
    if ["name", "source", "role", "app"]
        .iter()
        .any(|k| field(&v, k).is_empty())
        || !matches!(field(&v, "effect"), "allow" | "deny")
    {
        return Err(BAD);
    }
    let rule = json!({"name":field(&v,"name"),"source":field(&v,"source"),"role":field(&v,"role"),"app":field(&v,"app"),"contains":field(&v,"contains"),"effect":field(&v,"effect")});
    sqlx::query("insert into desk_rules(org,policy) values($1,$2)")
        .bind(org)
        .bind(rule)
        .execute(db())
        .await?;
    Ok(())
}
fn decision(
    a: &Actor,
    q: &str,
    source: &str,
    scope: &str,
    owner: &str,
    rules: &[V],
) -> (&'static str, Vec<V>) {
    let staff = matches!(
        a.role.as_str(),
        "employee" | "admin" | "analyst" | "executive"
    );
    match scope {
        "public" => (),
        "internal" if staff => (),
        "customer"
            if a.role == "admin"
                || (a.role == "customer" && !owner.is_empty() && owner == a.email) => {}
        _ => return ("Restricted classification", vec![]),
    }
    let matched: Vec<_> = rules
        .iter()
        .filter(|r| {
            [("source", source), ("role", &a.role), ("app", &a.app)]
                .iter()
                .all(|(k, val)| field(r, k) == "*" || field(r, k) == *val)
                && q.to_lowercase()
                    .contains(&field(r, "contains").to_lowercase())
        })
        .cloned()
        .collect();
    let reason = if matched.is_empty() {
        "No matching grant"
    } else if matched.iter().any(|r| r["effect"] != "allow") {
        "Explicit denial"
    } else {
        "Allowed"
    };
    (reason, matched)
}
fn excerpt(body: &str, q: &str) -> String {
    let terms: Vec<_> = q
        .split(|c: char| !c.is_alphanumeric())
        .filter(|s| s.len() > 2)
        .map(str::to_lowercase)
        .collect();
    let chars: Vec<_> = body.chars().collect();
    chars
        .chunks(800)
        .map(|s| s.iter().collect::<String>())
        .max_by_key(|s| {
            let lower = s.to_lowercase();
            terms.iter().filter(|t| lower.contains(*t)).count()
        })
        .unwrap_or_default()
}
// Keep structured identifiers mandatory even when other search terms match.
fn identifiers(q: &str) -> Vec<String> {
    q.split(|c: char| !c.is_ascii_alphanumeric() && c != '-')
        .filter(|s| {
            s.len() >= 4
                && s.bytes().any(|c| c.is_ascii_digit())
                && s.bytes().any(|c| c.is_ascii_alphabetic())
        })
        .map(str::to_ascii_lowercase)
        .collect()
}

#[test]
fn record_lookup() {
    assert_eq!(identifiers("Look up order DB-2048?"), ["db-2048"]);
    assert!(identifiers("What is the warranty?").is_empty());
}

pub async fn ask(a: &Actor, v: &V) -> Result<V> {
    let q = field(v, "query");
    if q.is_empty() || q.len() > 1500 || a.app.starts_with("Import/") {
        return Err(BAD);
    }
    let thread = if field(v, "thread").is_empty() {
        id()
    } else {
        field(v, "thread").chars().take(120).collect()
    };
    let rules = rules(&a.org).await?;
    let rows=sqlx::query("with terms as (select to_tsquery('english',string_agg(quote_literal(word),' | ')) t from unnest(tsvector_to_array(to_tsvector('english',$2))) word) select id,title,source,scope,owner,body,ts_rank(search,t) score from desk_docs,terms where org=$1 and search @@ t
 and not exists (select 1 from unnest($3::text[]) ref where not ref=any(regexp_split_to_array(lower(title || ' ' || body),'[^a-z0-9-]+')))
 order by score desc,id limit 100").bind(&a.org).bind(q).bind(identifiers(q)).fetch_all(db()).await?;
    let mut steps = vec![];
    let mut context = vec![];
    for row in rows {
        let source: &str = row.get("source");
        let scope: &str = row.get("scope");
        let (mut reason, matched) = decision(a, q, source, scope, row.get("owner"), &rules);
        if reason == "Allowed" {
            if context.len() == 4 {
                reason = "Context limit"
            } else {
                context.push(json!({"source":source,"title":row.get::<&str,_>("title"),"text":excerpt(row.get("body"),q)}))
            }
        }
        steps.push(json!({"document":row.get::<i64,_>("id"),"title":row.get::<&str,_>("title"),"scope":scope,"source":source,"reason":reason,"rules":matched,"score":row.get::<f32,_>("score")}));
    }
    let (status, answer) = if context.is_empty() {
        (
            if steps.is_empty() {
                "No matches"
            } else {
                "Blocked"
            },
            "I couldn't find accessible information for that question.".to_owned(),
        )
    } else {
        match apps::generate(&a.org, q, &context).await {
            Ok(s) => ("Answered", s),
            Err(_) => (
                "Failed",
                "The model is unavailable. Try again later.".into(),
            ),
        }
    };
    let mut response = json!({"query":q,"answer":answer,"thread":thread,"status":status,"app":a.app,"sources":context.iter().map(|d|&d["title"]).collect::<Vec<_>>()});
    let mut trace = response.clone();
    trace["role"] = json!(a.role);
    trace["steps"] = json!(steps);
    trace["context"] = json!(context);
    trace["model"] = json!(if context.is_empty() {
        "Skipped".into()
    } else {
        apps::provider(&a.org)
    });
    sqlx::query("insert into desk_events(org,actor,detail) values($1,$2,$3)")
        .bind(&a.org)
        .bind(&a.email)
        .bind(trace)
        .execute(db())
        .await?;
    if !a.admin() && status == "Blocked" {
        response["status"] = json!("No matches")
    }
    Ok(response)
}
pub async fn seed() -> Result<()> {
    assert_eq!(env::var("APP_ENV").as_deref(), Ok("local"));
    let file = std::fs::read_to_string("LOGIN.md").unwrap();
    let mut email = "";
    let mut role = "admin";
    for line in file.lines() {
        if let Some(s) = line.strip_prefix("- username: ") {
            email = s.trim()
        }
        if let Some(p) = line.strip_prefix("- password: ") {
            member("demo", email, role, p.trim()).await?;
            role = "employee";
        }
    }
    for (source, title, body, scope) in [
        (
            "Markdown",
            "Paid time off",
            "Employees receive 20 days of paid time off (PTO) each year. Request leave through People Operations.",
            "internal",
        ),
        (
            "Website",
            "Warranty coverage",
            "Our standing desks have a five-year warranty in the US and Canada. Keep the order confirmation for claims.",
            "public",
        ),
        (
            "Markdown",
            "Order DB-2048",
            "Order DB-2048 shipped on Monday to Denver. Delivery is scheduled for Thursday.",
            "customer",
        ),
        (
            "Markdown",
            "Checkout troubleshooting",
            "If checkout fails, verify the billing address before retrying the purchase.",
            "internal",
        ),
        (
            "Markdown",
            "Quarterly planning",
            "Quarterly planning starts on March 4. Submit team goals by Friday.",
            "internal",
        ),
    ] {
        save_doc("demo",&json!({"source":source,"title":title,"scope":scope,"owner":"buyer@example.com","body":body})).await?;
    }
    for (name, source, role) in [
        ("Staff handbook", "Markdown", "employee"),
        ("Product information", "Website", "*"),
        ("Admin review", "*", "admin"),
        ("Order lookup", "Markdown", "customer"),
    ] {
        add_rule(
            "demo",
            json!({"name":name,"source":source,"role":role,"app":"*","effect":"allow"}),
        )
        .await?;
    }
    for (role, email, app, q, t) in [
        (
            "employee",
            "user@example.com",
            "Deskbook",
            "When does quarterly planning start?",
            1,
        ),
        (
            "employee",
            "user@example.com",
            "Deskbook",
            "How much PTO do I have?",
            1,
        ),
        (
            "customer",
            "buyer@example.com",
            "Chatbot",
            "Where is order DB-2048?",
            2,
        ),
        (
            "customer",
            "buyer@example.com",
            "Chatbot",
            "What is the warranty coverage?",
            2,
        ),
        (
            "employee",
            "user@example.com",
            "MCP",
            "Why did checkout fail?",
            3,
        ),
        ("anonymous", "Guest", "Chatbot", "Look up order DB-2048", 4),
        (
            "admin",
            "admin@example.com",
            "MCP",
            "When is quarterly planning?",
            5,
        ),
    ] {
        ask(
            &Actor {
                org: "demo".into(),
                email: email.into(),
                role: role.into(),
                app: app.into(),
            },
            &json!({"query":q,"thread":format!("sample-{t}")}),
        )
        .await?;
    }
    Ok(())
}
#[test]
fn guardrails() {
    let mut a = Actor {
        org: "a".into(),
        role: "customer".into(),
        email: "a@b".into(),
        app: "Chat".into(),
    };
    let grant = json!({"source":"*","app":"*","role":"*","effect":"allow"});
    let rules = vec![grant.clone()];
    assert_ne!(decision(&a, "", "x", "internal", "", &rules).0, "Allowed");
    assert_ne!(
        decision(&a, "", "x", "customer", "other", &rules).0,
        "Allowed"
    );
    assert_eq!(
        decision(&a, "", "x", "customer", "a@b", &rules).0,
        "Allowed"
    );
    a.role = "anonymous".into();
    assert_ne!(
        decision(&a, "", "x", "customer", "a@b", &rules).0,
        "Allowed"
    );
    assert_ne!(decision(&a, "", "x", "public", "", &[]).0, "Allowed");
    assert_eq!(
        decision(
            &a,
            "",
            "x",
            "public",
            "",
            &[
                grant,
                json!({"source":"*","app":"Chat","role":"*","effect":"deny"})
            ]
        )
        .0,
        "Explicit denial"
    );
}
