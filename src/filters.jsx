import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  IconArrowUp,
  IconArrowDown,
  IconTrash,
  IconPlus,
} from "@tabler/icons-react";
const types = {
  page: "Exclude page",
  heading: "Remove heading",
  class: "Remove CSS class",
  email: "Redact emails",
  phone: "Redact phone numbers",
  pii: "Redact common PII",
  replace: "Find and replace",
  regex: "Regular expression",
};
const help = {
  pii: "Detects common email, phone, SSN, payment card and IPv4 patterns. Review the results for sensitive details it may miss.",
  class: "Removes the element and everything inside it, including links.",
};
function Rule({ r, update, move, index, count, site }) {
  const change = (k) => (e) =>
    update({
      ...r,
      [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value,
    });
  return (
    <div className="panel stack">
      <div className="line">
        <b>{index + 1}</b>
        <select
          className="grow"
          aria-label="Filter type"
          value={r.type}
          onChange={(e) =>
            update({
              type: e.target.value,
              field: "title",
              match: "contains",
              pattern: "",
            })
          }
        >
          {Object.entries(types)
            .filter(([k]) => site || k !== "class")
            .map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
        </select>
        {[-1, 1, 0].map((dir, i) => {
          const Icon = [IconArrowUp, IconArrowDown, IconTrash][i];
          return (
            <Button
              key={dir}
              size="icon"
              type="button"
              variant="ghost"
              aria-label={["Move up", "Move down", "Remove filter"][i]}
              disabled={
                (dir < 0 && index === 0) || (dir > 0 && index === count - 1)
              }
              onClick={() => move(dir)}
            >
              <Icon />
            </Button>
          );
        })}
      </div>
      {help[r.type] && <p>{help[r.type]}</p>}
      {["page", "heading"].includes(r.type) && (
        <div className="pair">
          {r.type === "page" ? (
            <label>
              Page field
              <select value={r.field} onChange={change("field")}>
                <option value="title">Title</option>
                <option value="url">URL</option>
                <option value="body">Content</option>
              </select>
            </label>
          ) : (
            <label>
              Heading level
              <select value={r.level || "*"} onChange={change("level")}>
                <option value="*">All levels</option>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    H{n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Match
            <select value={r.match} onChange={change("match")}>
              {["contains", "equals", "wildcard", "regex"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {!["email", "phone", "pii"].includes(r.type) && (
        <>
          <label>
            {r.type === "class"
              ? "Class name"
              : r.type === "heading"
                ? "Heading text (blank for all)"
                : r.type === "replace"
                  ? "Find"
                  : "Pattern"}
            <Input
              required={r.type !== "heading"}
              value={r.pattern || ""}
              onChange={change("pattern")}
            />
          </label>
          {["replace", "regex"].includes(r.type) && (
            <label>
              Replace with
              <Input
                value={r.replacement || ""}
                placeholder="Leave blank to remove"
                onChange={change("replacement")}
              />
            </label>
          )}
          {r.type !== "class" && (
            <label className="choice">
              <input
                type="checkbox"
                checked={!!r.case}
                onChange={change("case")}
              />
              Case sensitive
            </label>
          )}
          {r.type === "heading" && (
            <label className="choice">
              <input
                type="checkbox"
                checked={!!r.section}
                onChange={change("section")}
              />
              Also remove the section until the next heading of equal or higher
              level
            </label>
          )}
        </>
      )}
    </div>
  );
}
export function Filters({ item, set, api }) {
  const site = item.template === "Website",
    rules = item.filters || [];
  const [sample, setSample] = useState({
    title: "Sample page",
    metadata: { url: item.url || "" },
    body: site
      ? "<h2>Contact</h2><p>hello@example.com</p>"
      : "## Contact\nhello@example.com",
  });
  const [result, show] = useState(null);
  const save = (filters) => {
    set({ ...item, filters });
    show(null);
  };
  const change = (next) => {
    setSample(next);
    show(null);
  };
  return (
    <>
      <div>
        <h2>Import filters</h2>
        <p>
          HTML classes are stripped first. Remaining rules run in order. On the
          next import or sync, matching pages are removed from this group.
          Independent snapshots stay unchanged.
        </p>
      </div>
      {rules.map((r, i) => (
        <Rule
          key={i}
          {...{ r, site }}
          index={i}
          count={rules.length}
          update={(x) => save(rules.map((v, n) => (n === i ? x : v)))}
          move={(d) => {
            const next = [...rules];
            next.splice(i, 1);
            if (d) next.splice(i + d, 0, r);
            save(next);
          }}
        />
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() =>
          save([...rules, { type: "page", field: "title", match: "contains" }])
        }
      >
        <IconPlus />
        Add filter
      </Button>
      <details className="panel">
        <summary>Preview filters</summary>
        <div className="stack mt-4">
          <label>
            Sample page title
            <Input
              value={sample.title}
              onChange={(e) => change({ ...sample, title: e.target.value })}
            />
          </label>
          <label>
            Sample URL
            <Input
              value={sample.metadata.url}
              onChange={(e) =>
                change({ ...sample, metadata: { url: e.target.value } })
              }
            />
          </label>
          <label>
            Sample {site ? "HTML" : "content"}
            <textarea
              aria-label={site ? "Sample HTML" : "Sample content"}
              rows={5}
              value={sample.body}
              onChange={(e) => change({ ...sample, body: e.target.value })}
            />
          </label>
          <Button
            type="button"
            onClick={async () => {
              try {
                show(
                  await api("filter-preview", {
                    sample,
                    filters: rules,
                    html: site,
                  }),
                );
              } catch (e) {
                show({ error: e.message });
              }
            }}
          >
            Run preview
          </Button>
          {result && (
            <div className="whitespace-pre-wrap rounded-xl bg-muted p-4">
              {result.error ||
                (result.excluded
                  ? "Page excluded"
                  : result.title + "\n" + result.body)}
            </div>
          )}
        </div>
      </details>
    </>
  );
}
