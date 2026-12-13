use super::*;
pub const CAPS: [&str; 8] = [
    "chat",
    "internal",
    "traces",
    "reports",
    "knowledge",
    "governance",
    "apps",
    "members",
];
const ROLES: [&str; 5] = ["employee", "admin", "executive", "analyst", "customer"];
#[derive(Default, Clone)]
pub struct Access {
    pub groups: Vec<String>,
    pub permissions: Vec<String>,
}
impl Actor {
    pub fn can(&self, key: &str) -> bool {
        self.app == "Deskbook" && (self.admin() || self.access.permissions.iter().any(|p| p == key))
    }
}
pub fn strings(v: &V) -> Vec<String> {
    v.as_array()
        .into_iter()
        .flatten()
        .filter_map(|x| x.as_str().map(String::from))
        .collect()
}
pub async fn resolve(org: &str, email: &str, app: &str) -> Result<Actor> {
    let (role,p,custom):(String,V,Option<V>)=sqlx::query_as("select m.role,m.profile,d.settings from desk_members m left join desk_directory d on d.org=m.org and d.kind='role' and d.name=m.role where m.org=$1 and email=$2 and not suspended").bind(org).bind(email).fetch_optional(db()).await?.ok_or(AUTH)?;
    let mut caps = match role.as_str() {
        "admin" => CAPS.to_vec(),
        "analyst" => vec!["chat", "internal", "traces", "reports"],
        "employee" => vec!["chat", "internal"],
        "executive" => vec!["chat", "internal", "reports"],
        "customer" => vec!["chat"],
        _ => vec![],
    }
    .into_iter()
    .map(String::from)
    .collect::<Vec<_>>();
    if role != "customer" {
        caps.extend(strings(&p["permissions"]));
        if let Some(settings) = custom {
            caps.extend(strings(&settings["permissions"]))
        }
    }
    caps.sort();
    caps.dedup();
    Ok(Actor {
        org: org.into(),
        email: email.into(),
        role,
        app: app.into(),
        access: Access {
            groups: strings(&p["groups"]),
            permissions: caps,
        },
    })
}
pub async fn list(org: &str, data: &mut V, full: bool) -> Result<()> {
    let entries:Vec<V>=sqlx::query_scalar("select settings||jsonb_build_object('name',name,'kind',kind) from desk_directory where org=$1 order by name").bind(org).fetch_all(db()).await?;
    data["directory"] = json!(entries);
    let members:Vec<V>=sqlx::query_scalar("select (case when $2 then profile else '{}'::jsonb end)||jsonb_build_object('email',email,'role',role,'suspended',suspended) from desk_members where org=$1 order by email").bind(org).bind(full).fetch_all(db()).await?;
    data["members"] = json!(members);
    Ok(())
}
fn check_caps(v: &V) -> Result<()> {
    if strings(&v["permissions"])
        .iter()
        .any(|p| !CAPS.contains(&p.as_str()))
    {
        return Err(BAD);
    }
    Ok(())
}
pub async fn change(a: &Actor, action: &str, v: &V) -> Result<()> {
    if !a.can("members") {
        return Err(DENY);
    }
    let org = &a.org;
    let mut tx = db().begin().await?;
    sqlx::query("select pg_advisory_xact_lock(hashtext($1))")
        .bind(org)
        .execute(&mut *tx)
        .await?;
    check_caps(v)?;
    if matches!(action, "directory" | "remove-entry") {
        let name = field(v, "name");
        let kind = field(v, "kind");
        if !a.admin()
            || !matches!(kind, "role" | "group")
            || name.is_empty()
            || name.len() > 60
            || ["*", "anonymous"].contains(&name)
            || ROLES.contains(&name)
        {
            return Err(BAD);
        }
        if action == "remove-entry" {
            let used:bool=sqlx::query_scalar("select exists(select 1 from desk_members where org=$1 and (($2='role' and role=$3) or ($2='group' and profile->'groups' ? $3)))").bind(org).bind(kind).bind(name).fetch_one(&mut *tx).await?;
            if used {
                return Err(Error(409, "Reassign members before removing this entry"));
            }
            sqlx::query("delete from desk_directory where org=$1 and kind=$2 and name=$3")
                .bind(org)
                .bind(kind)
                .bind(name)
                .execute(&mut *tx)
                .await?;
        } else {
            sqlx::query("insert into desk_directory values($1,$2,$3,$4) on conflict(org,kind,name) do update set settings=excluded.settings").bind(org).bind(kind).bind(name).bind(json!({"permissions":strings(&v["permissions"]),"description":field(v,"description")})).execute(&mut *tx).await?;
        }
    } else {
        let email = field(v, "email").to_lowercase();
        if !email.contains('@') || email.len() > 254 {
            return Err(BAD);
        }
        let old: Option<String> = sqlx::query_scalar(
            "select role from desk_members where org=$1 and email=$2 for update",
        )
        .bind(org)
        .bind(&email)
        .fetch_optional(&mut *tx)
        .await?;
        let role = field(v, "role");
        if email == a.email && action != "revoke" {
            return Err(Error(
                409,
                "Use a different administrator to change your own account",
            ));
        }
        if !a.admin()
            && (old.as_deref().is_some_and(|r| r != "customer")
                || (action == "members" && role != "customer")
                || !strings(&v["groups"]).is_empty())
        {
            return Err(DENY);
        }
        match action {
            "members" => {
                if old.is_some() != (v["edit"] == true) {
                    return Err(Error(409, "Member changed or already exists"));
                }
                let roles: Vec<String> = sqlx::query_scalar(
                    "select name from desk_directory where org=$1 and kind='role'",
                )
                .bind(org)
                .fetch_all(&mut *tx)
                .await?;
                let groups: Vec<String> = sqlx::query_scalar(
                    "select name from desk_directory where org=$1 and kind='group'",
                )
                .bind(org)
                .fetch_all(&mut *tx)
                .await?;
                if !(ROLES.contains(&role) || roles.iter().any(|x| x == role))
                    || strings(&v["groups"]).iter().any(|g| !groups.contains(g))
                {
                    return Err(BAD);
                }
                let profile = json!({"name":field(v,"name"),"title":field(v,"title"),"department":field(v,"department"),"notes":field(v,"notes"),"groups":strings(&v["groups"]),"permissions":if role=="customer"{vec![]}else{strings(&v["permissions"])}});
                let pass = field(v, "password").to_owned();
                let hash = if pass.is_empty() && old.is_some() {
                    None
                } else {
                    if !(10..=72).contains(&pass.len()) {
                        return Err(Error(422, "Password must be 10–72 bytes"));
                    }
                    Some(
                        tokio::task::spawn_blocking(move || bcrypt::hash(pass, 12))
                            .await
                            .map_err(|_| BAD)?
                            .map_err(|_| BAD)?,
                    )
                };
                sqlx::query("insert into desk_members(org,email,role,secret,profile) values($1,$2,$3,coalesce($4,''),$5) on conflict(org,email) do update set history_start=case when desk_members.role<>$3 then now() else desk_members.history_start end,profile=$5,role=$3,secret=coalesce($4,desk_members.secret)").bind(org).bind(&email).bind(role).bind(hash).bind(profile).execute(&mut *tx).await?;
            }
            "remove-member" => {
                sqlx::query("delete from desk_members where org=$1 and email=$2")
                    .bind(org)
                    .bind(&email)
                    .execute(&mut *tx)
                    .await?;
            }
            "suspend" => {
                sqlx::query("update desk_members set suspended=$3 where org=$1 and email=$2")
                    .bind(org)
                    .bind(&email)
                    .bind(v["suspended"].as_bool().ok_or(BAD)?)
                    .execute(&mut *tx)
                    .await?;
            }
            "revoke" => (),
            _ => return Err(BAD),
        }
        sqlx::query("delete from desk_sessions where org=$1 and email=$2")
            .bind(org)
            .bind(&email)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}
