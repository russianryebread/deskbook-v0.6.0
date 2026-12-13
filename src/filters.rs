use super::*;
use regex::{Regex, RegexBuilder};
use scraper::{ElementRef, Html};
const EMAIL: &str = r"(?i)[\w.%+\-]+@[\w.\-]+\.[a-z]{2,}";
const PHONE: &str =
    r"(?:\+?[0-9]{1,3}[ .-]?)?(?:\([0-9]{2,4}\)|[0-9]{2,4})[ .-]?[0-9]{3,4}[ .-]?[0-9]{4}\b";
const PERSONAL: &str =
    r"\b(?:[0-9]{3}-[0-9]{2}-[0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|(?:[0-9]{1,3}\.){3}[0-9]{1,3})\b";
enum Action {
    Page(String, Regex),
    Heading(String, Regex, bool),
    Class(String),
    Replace(Regex, String),
}
pub struct Filters(Vec<Action>);
fn compile(pattern: &str, case: bool) -> Result<Regex> {
    if pattern.len() > 2000 {
        return Err(BAD);
    }
    RegexBuilder::new(pattern)
        .case_insensitive(!case)
        .size_limit(1_000_000)
        .build()
        .map_err(|_| Error(422, "Invalid or overly complex regular expression"))
}
impl Filters {
    pub fn new(v: &V) -> Result<Self> {
        let mut actions = vec![];
        if v.is_null() {
            return Ok(Self(actions));
        }
        let rules = v.as_array().ok_or(BAD)?;
        if rules.len() > 40 {
            return Err(Error(422, "Use at most 40 import filters"));
        }
        for r in rules {
            let value = field(r, "pattern");
            let match_rule = || -> Result<Regex> {
                let pattern = match field(r, "match") {
                    "regex" => value.into(),
                    "equals" => format!("^{}$", regex::escape(value)),
                    "wildcard" => format!("^{}$", regex::escape(value).replace(r"\*", ".*")),
                    "contains" | "" => regex::escape(value),
                    _ => return Err(BAD),
                };
                compile(&pattern, r["case"] == true)
            };
            let action = match field(r, "type") {
                "page"
                    if !value.is_empty()
                        && matches!(field(r, "field"), "url" | "title" | "body") =>
                {
                    Action::Page(field(r, "field").into(), match_rule()?)
                }
                "heading" => Action::Heading(
                    field(r, "level").into(),
                    match_rule()?,
                    r["section"] == true,
                ),
                "class"
                    if !value.trim_start_matches('.').is_empty()
                        && !value.contains(char::is_whitespace) =>
                {
                    Action::Class(value.trim_start_matches('.').into())
                }
                "email" => Action::Replace(compile(EMAIL, false)?, "[email]".into()),
                "phone" => Action::Replace(compile(PHONE, false)?, "[phone]".into()),
                "pii" => Action::Replace(
                    compile(&format!("{PERSONAL}|{EMAIL}|{PHONE}"), false)?,
                    "[redacted]".into(),
                ),
                "replace" | "regex" if !value.is_empty() => {
                    let pattern = if r["type"] == "regex" {
                        value.into()
                    } else {
                        regex::escape(r["pattern"].as_str().unwrap())
                    };
                    let re = compile(&pattern, r["case"] == true)?;
                    let replacement = r["replacement"].as_str().unwrap_or("");
                    if re.is_match("") || replacement.len() > 1000 {
                        return Err(Error(
                            422,
                            "Replacement patterns must match non-empty text and replacement must fit 1,000 bytes",
                        ));
                    }
                    Action::Replace(re, replacement.into())
                }
                _ => return Err(Error(422, "Complete each import filter")),
            };
            actions.push(action)
        }
        Ok(Self(actions))
    }
    pub fn html(&self, raw: &str) -> (String, String, Vec<String>) {
        let html = Html::parse_document(raw);
        let mut title = String::new();
        let mut lines = Vec::<String>::new();
        let mut links = vec![];
        let mut last = None;
        for node in html.root_element().descendants() {
            if !node.value().is_text() && !node.value().is_element() {
                continue;
            }
            let elements = std::iter::once(node)
                .chain(node.ancestors())
                .filter_map(ElementRef::wrap)
                .collect::<Vec<_>>();
            if elements.iter().any(|el| {
                matches!(
                    el.value().name(),
                    "script" | "style" | "template" | "noscript"
                ) || el.value().classes().any(|class| {
                    self.0
                        .iter()
                        .any(|r| matches!(r,Action::Class(x) if x==class))
                })
            }) {
                continue;
            }
            if let Some(el) = ElementRef::wrap(node) {
                if el.value().name() == "a"
                    && let Some(href) = el.attr("href")
                {
                    links.push(href.to_string())
                }
                continue;
            }
            let Some(text) = node.value().as_text() else {
                continue;
            };
            let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
            if text.is_empty() {
                continue;
            }
            if elements.iter().any(|el| el.value().name() == "title") {
                title.push_str(&text);
                continue;
            }
            let Some(block) = elements.iter().find(|e| {
                matches!(
                    e.value().name(),
                    "h1" | "h2"
                        | "h3"
                        | "h4"
                        | "h5"
                        | "h6"
                        | "p"
                        | "li"
                        | "td"
                        | "th"
                        | "pre"
                        | "article"
                        | "div"
                        | "section"
                        | "body"
                        | "blockquote"
                )
            }) else {
                continue;
            };
            if block.value().name() == "body" && elements.iter().any(|el| el.value().name() == "a")
            {
                continue;
            }
            if last != Some(block.id()) {
                let prefix = match block.value().name() {
                    "h1" => "# ",
                    "h2" => "## ",
                    "h3" => "### ",
                    "h4" => "#### ",
                    "h5" => "##### ",
                    "h6" => "###### ",
                    _ => "",
                };
                lines.push(prefix.into());
                last = Some(block.id());
            }
            let line = lines.last_mut().unwrap();
            if !line.is_empty() && !line.ends_with(' ') {
                line.push(' ')
            }
            line.push_str(&text);
        }
        (title, lines.join("\n"), links)
    }
    pub fn apply(&self, doc: &mut V) -> Result<bool> {
        for action in &self.0 {
            match action {
                Action::Page(k, re) => {
                    let target = if k == "url" {
                        field(&doc["metadata"], "url")
                    } else {
                        field(doc, k)
                    };
                    if re.is_match(target) {
                        return Ok(false);
                    }
                }
                Action::Heading(level, re, section) => {
                    let mut skipping = 0;
                    let filtered = field(doc, "body")
                        .lines()
                        .filter(|line| {
                            let s = line.trim_start();
                            let count = s.bytes().take_while(|b| *b == b'#').count();
                            if (1..=6).contains(&count)
                                && s[count..].starts_with(char::is_whitespace)
                            {
                                if skipping > 0 && count > skipping {
                                    return false;
                                }
                                skipping = 0;
                                if (level.is_empty() || level == "*" || level.parse() == Ok(count))
                                    && re.is_match(s[count..].trim())
                                {
                                    if *section {
                                        skipping = count
                                    }
                                    return false;
                                }
                            }
                            skipping == 0
                        })
                        .collect::<Vec<_>>()
                        .join("\n");
                    doc["body"] = json!(filtered);
                }
                Action::Replace(re, text) => {
                    let replace = |s: &str| -> Result<V> {
                        let mut out = String::new();
                        let mut last = 0;
                        for m in re.find_iter(s) {
                            out.push_str(&s[last..m.start()]);
                            out.push_str(text);
                            if out.len() > 2_000_000 {
                                return Err(Error(422, "Replacement exceeds page size limit"));
                            }
                            last = m.end();
                        }
                        out.push_str(&s[last..]);
                        Ok(json!(out))
                    };
                    for k in ["title", "body"] {
                        doc[k] = replace(field(doc, k))?
                    }
                    if let Some(meta) = doc["metadata"].as_object_mut() {
                        for v in meta.values_mut() {
                            if let Some(s) = v.as_str() {
                                *v = replace(s)?
                            }
                        }
                    }
                }
                Action::Class(_) => (),
            }
        }
        Ok(!field(doc, "title").is_empty() && !field(doc, "body").is_empty())
    }
}
pub fn preview(v: &V) -> Result<V> {
    let filters = Filters::new(&v["filters"])?;
    let mut doc = v["sample"].clone();
    if !doc.is_object() {
        return Err(BAD);
    }
    if v["html"] == true {
        let (title, body, _) = filters.html(field(&doc, "body"));
        if !title.is_empty() {
            doc["title"] = json!(title)
        }
        doc["body"] = json!(body)
    }
    if !doc.is_object() {
        return Err(BAD);
    }
    if filters.apply(&mut doc)? {
        Ok(doc)
    } else {
        Ok(json!({"excluded":true}))
    }
}
#[test]
fn nested_html_and_sections() {
    let out=preview(&json!({"html":true,"sample":{"title":"Test","body":"<div class='ads'>hide <p>hidden</p></div><h2>Private</h2><p>secret</p><h3>Other</h3><h2>Public</h2><p>Jane <span class='ads'>hide</span> jane@test.org</p>"},"filters":[{"type":"class","pattern":"ads"},{"type":"heading","pattern":"Private","section":true},{"type":"email"}]})).unwrap();
    assert_eq!(out["body"], "## Public\nJane [email]")
}
#[test]
fn sensitive_and_replacements() {
    let mut doc = json!({"title":"Name","body":"Call +1 (555) 123-4567 or foo@bar.com SSN 123-45-6789 Alpha-123","metadata":{"contact":"name@test.com"}});
    let filters=Filters::new(&json!([{"type":"pii"},{"type":"replace","pattern":"Alpha","replacement":"Beta"},{"type":"regex","pattern":"Beta-[0-9]+","replacement":"ok"}])).unwrap();
    assert!(filters.apply(&mut doc).unwrap());
    assert_eq!(
        doc["body"],
        "Call [redacted] or [redacted] SSN [redacted] ok"
    );
    assert_eq!(doc["metadata"]["contact"], "[redacted]");
    assert!(Filters::new(&json!([{"type":"regex","pattern":"["}])).is_err());
}
