import { Filters } from "./filters";
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  IconX,
  IconPlus,
  IconArrowRight,
  IconWorld,
  IconCode,
  IconMessages,
  IconRobot,
  IconMarkdown,
  IconClock,
  IconUser,
  IconUsers,
  IconShieldCheck,
  IconChevronRight,
} from "@tabler/icons-react";
const roles = (d) => [
  "employee",
  "customer",
  "analyst",
  "executive",
  "admin",
  ...entries(d, "role"),
];
const entries = (d, kind) =>
  d.directory?.filter((x) => x.kind === kind).map((x) => x.name) || [];
const caps = [
  "chat",
  "internal",
  "traces",
  "reports",
  "knowledge",
  "governance",
  "apps",
  "members",
];
const date = (s) => new Date(s).toLocaleString();
function Line({ children }) {
  return <div className="line flex-wrap">{children}</div>;
}
function Btn({ children, ...p }) {
  return (
    <Button variant="outline" type="button" {...p}>
      {children}
    </Button>
  );
}
function Pick({ label, list, value, set, ...p }) {
  return (
    <label>
      {label}
      <select value={value ?? ""} onChange={(e) => set(e.target.value)} {...p}>
        {!value && <option value="">Choose…</option>}
        {list.map((x) => {
          const [v, t] = Array.isArray(x) ? x : [x, x === "*" ? "Any" : x];
          return (
            <option key={v} value={v}>
              {t}
            </option>
          );
        })}
      </select>
    </label>
  );
}
function Checks({ label, list, value = [], set }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <Line>
        {list.map((x) => {
          const [k, t] = Array.isArray(x) ? x : [x, x === "*" ? "Any role" : x];
          return (
            <label className="choice" key={k}>
              <input
                type="checkbox"
                checked={value.includes(k)}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? [...value, k]
                      : value.filter((v) => v !== k),
                  )
                }
              />
              {t}
            </label>
          );
        })}
      </Line>
    </fieldset>
  );
}
function controls(item, set) {
  const bind = (k) => (value) => set({ ...item, [k]: value });
  return {
    bind,
    pick: (k, label, list, props = {}) => (
      <Pick
        label={label}
        name={k}
        list={list}
        set={bind(k)}
        value={item[k]}
        required
        {...props}
      />
    ),
    input: (k, label, props = {}) => (
      <label>
        {label}
        <Input
          name={k}
          value={item[k] ?? ""}
          onChange={(e) =>
            bind(k)(
              props.type === "number" && e.target.value !== ""
                ? Number(e.target.value)
                : e.target.value,
            )
          }
          {...props}
        />
      </label>
    ),
    checks: (k, label, list) => (
      <Checks label={label} list={list} set={bind(k)} value={item[k] || []} />
    ),
  };
}
function options(d) {
  return {
    role: [...roles(d), "anonymous"],
    group: entries(d, "group"),
    knowledge: d.knowledgeGroups.map((g) => [g.slug, g.name + " · /" + g.slug]),
    tag: [...new Set(d.knowledgeGroups.flatMap((g) => g.tags))],
    category: [
      ...new Set(d.knowledgeGroups.map((g) => g.category).filter(Boolean)),
    ],
    member: d.members.map((x) => x.email),
    source: [
      ...new Set([
        "Markdown",
        "Website",
        ...d.docs.map((x) => x.source),
        ...d.available.filter((x) => x.kind === "ingestion").map((x) => x.name),
      ]),
    ],
    document: d.docs.map((x) => [String(x.id), x.title + " · " + x.source]),
    app: [
      "Deskbook",
      "MCP",
      "Chatbot",
      ...d.available.filter((x) => x.kind === "interface").map((x) => x.name),
    ],
    scope: ["public", "internal", "customer"],
  };
}
function blank() {
  return { field: "role", value: "" };
}
const group = () => ({ op: "AND", terms: [blank()] });
function Expr({ x, set, remove, opts }) {
  const removeButton = (
    <Btn aria-label="Remove condition" size="icon" onClick={remove}>
      <IconX />
    </Btn>
  );
  if (x.op)
    return (
      <div className="condition stack">
        <Line>
          <Pick
            label="Match"
            list={["AND", "OR", "NOT"]}
            value={x.op}
            set={(op) =>
              set({ op, terms: op === "NOT" ? [x.terms[0]] : x.terms })
            }
          />
          <p>
            {x.op === "AND"
              ? "Every condition"
              : x.op === "OR"
                ? "At least one condition"
                : "Invert this condition"}
          </p>
          {removeButton}
        </Line>
        {x.terms.map((term, i) => (
          <Expr
            key={i}
            opts={opts}
            x={term}
            set={(t) =>
              set({ ...x, terms: x.terms.map((v, j) => (j === i ? t : v)) })
            }
            remove={() =>
              x.terms.length === 1
                ? remove()
                : set({ ...x, terms: x.terms.filter((_, j) => i !== j) })
            }
          />
        ))}
        {x.op !== "NOT" ? (
          <Line>
            <Btn
              size="sm"
              onClick={() => set({ ...x, terms: [...x.terms, blank()] })}
            >
              + Condition
            </Btn>
            <Btn
              size="sm"
              onClick={() => set({ ...x, terms: [...x.terms, group()] })}
            >
              + Logical group
            </Btn>
          </Line>
        ) : (
          !x.terms[0].op && (
            <Btn
              onClick={() =>
                set({ ...x, terms: [{ op: "AND", terms: x.terms }] })
              }
            >
              Group conditions
            </Btn>
          )
        )}
      </div>
    );
  return (
    <div className="line term">
      <Pick
        label="Field"
        list={[...Object.keys(opts), "metadata", "query"].map((k) => [
          k,
          {
            group: "Member group",
            knowledge: "Knowledge group and descendants",
            tag: "Knowledge tag",
            category: "Knowledge category",
          }[k] || k,
        ])}
        value={x.field}
        set={(field) => set({ field, value: "" })}
      />
      {x.field === "metadata" && (
        <label>
          Key
          <Input
            required
            value={x.key || ""}
            onChange={(e) => set({ ...x, key: e.target.value })}
          />
        </label>
      )}
      {opts[x.field]?.length ? (
        <Pick
          label="Equals"
          list={opts[x.field]}
          value={x.value}
          required
          set={(value) => set({ ...x, value })}
        />
      ) : (
        <label>
          {x.field === "query" ? "Contains" : "Value"}
          <Input
            required
            value={x.value}
            onChange={(e) => set({ ...x, value: e.target.value })}
          />
        </label>
      )}
      {removeButton}
    </div>
  );
}
export function describe(x) {
  return !x
    ? ""
    : x.op
      ? (x.op === "NOT" ? "NOT " : "") +
        "(" +
        x.terms.map(describe).join(" " + x.op + " ") +
        ")"
      : x.field +
        (x.key ? "." + x.key : "") +
        (x.field === "query" ? " contains " : " = ") +
        x.value;
}
export function Tree({ rule }) {
  return (
    <div className="tree">
      {rule.when && <p>{describe(rule.when)}</p>}
      {rule.children?.map((x, i) => (
        <div key={i}>
          <b>
            {x.name || "Branch " + (i + 1)} · {x.effect}
          </b>
          <Tree rule={x} />
        </div>
      ))}
    </div>
  );
}
function Branch({ r, set, opts, remove, locked = false }) {
  const children = r.children || [];
  const { input, pick } = controls(r, set);
  return (
    <div className={"stack " + (remove ? "branch" : "")}>
      {remove && (
        <Line>
          {input("name", "Branch name")}
          {pick("effect", "Decision", locked ? ["deny"] : ["allow", "deny"])}
          <Btn onClick={remove}>Remove branch</Btn>
        </Line>
      )}
      {r.when ? (
        <Expr
          opts={opts}
          x={r.when}
          set={(when) => set({ ...r, when })}
          remove={() => set({ ...r, when: null })}
        />
      ) : (
        <Btn onClick={() => set({ ...r, when: group() })}>+ Add conditions</Btn>
      )}
      {children.map((c, i) => (
        <Branch
          key={i}
          r={c}
          opts={opts}
          locked={locked || r.effect === "deny"}
          set={(next) =>
            set({
              ...r,
              children: children.map((x, j) => (i === j ? next : x)),
            })
          }
          remove={() =>
            set({ ...r, children: children.filter((_, j) => i !== j) })
          }
        />
      ))}
      <Btn
        className="self-start"
        onClick={() =>
          set({
            ...r,
            children: [
              ...children,
              { effect: r.effect, name: "", when: group() },
            ],
          })
        }
      >
        <IconPlus />
        Add branch
      </Btn>
    </div>
  );
}
function Simulator({ data, api, draft }) {
  const [email, user] = useState(data.email),
    [app, choose] = useState("Deskbook"),
    [query, type] = useState(""),
    [preview, savePreview] = useState(null);
  const fingerprint = JSON.stringify([draft, email, app, query]);
  const result = (out) => savePreview({ fingerprint, out });
  const out = preview?.fingerprint === fingerprint ? preview.out : null;
  return (
    <div className="panel stack">
      <h2>Simulate access</h2>
      <p>
        Preview this draft alongside published rules. No model call or trace
        will be created.
      </p>
      <div className="pair">
        <Pick
          label="Member"
          value={email}
          set={user}
          list={[
            ...data.members.filter((x) => !x.suspended).map((x) => x.email),
            "Guest",
          ]}
        />
        <Pick
          disabled={email === "Guest"}
          label="Requesting app"
          value={email === "Guest" ? "Chatbot" : app}
          set={choose}
          list={options(data).app.filter(
            (x) => email === "Guest" || x !== "Chatbot",
          )}
        />
      </div>
      <label>
        Test query
        <Input value={query} onChange={(e) => type(e.target.value)} />
      </label>
      <Btn
        disabled={!query}
        onClick={async () => {
          try {
            result(await api("simulate", { email, app, query, draft }));
          } catch (e) {
            result({ error: e.message });
          }
        }}
      >
        Run simulation
      </Btn>
      {out?.error && <strong role="alert">{out.error}</strong>}
      {out?.steps && (
        <>
          <b>
            {out.sources.length} permitted{" "}
            {out.sources.length === 1 ? "source" : "sources"}
          </b>
          {out.steps.map((s) => (
            <div key={s.document}>
              <b>
                {s.title} · {s.reason}
              </b>
              {s.rules.map((r, i) => (
                <p key={i}>
                  {r.name} ·{" "}
                  {r.path.map((x) => describe(x.when) || x.name).join(" → ")} ·{" "}
                  {r.effect}
                </p>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
function Rule({ item, data, set, api }) {
  const opts = options(data);
  const { input, pick } = controls(item, set);
  return (
    <>
      {input("name", "Rule name", { required: true })}
      <div className="pair">
        {pick("role", "Who", [...opts.role, "*"])}
        {pick("app", "Interface", [...opts.app, "*"])}
      </div>
      {input("contains", "Query contains (optional)")}
      <div className="pair">
        {pick("source", "Source", [...opts.source, "*"])}
        {pick("effect", "Decision", ["allow", "deny"])}
      </div>
      <p>
        Each branch must match its parent. Only matching leaves decide access.
        Denials override grants.
      </p>
      <Branch r={item} set={set} opts={opts} />
      <Simulator data={data} api={api} draft={item} />
    </>
  );
}
export function History({ data, open }) {
  return (
    <details className="panel">
      <summary>Version history · {data.versions.length}</summary>
      {data.versions.map((v, i) => (
        <details key={v.id} className="mt-4">
          <summary>
            #{v.id} · {v.action} · {date(v.created)}
          </summary>
          <p>{v.actor}</p>
          {v.snapshot.map((r) => (
            <div key={r.id} className="my-2">
              <b>
                {r.name} · {r.role} → {r.app} → {r.source} · {r.effect}
              </b>
              <p>{r.contains}</p>
              <Tree rule={r} />
            </div>
          ))}
          {i > 0 && (
            <Btn
              onClick={() =>
                open("Restore version " + v.id + "?", "rollback", v)
              }
            >
              Restore version
            </Btn>
          )}
        </details>
      ))}
    </details>
  );
}
export function Members({ data, open }) {
  const [tab, choose] = useState("People"),
    [q, search] = useState("");
  const admin = data.role === "admin";
  const kind = tab === "Roles" ? "role" : "group";
  return (
    <>
      <Line>
        {["People", "Roles", "Groups"].map((t) => (
          <Button
            key={t}
            onClick={() => choose(t)}
            variant={t === tab ? "secondary" : "ghost"}
          >
            {t}
          </Button>
        ))}
        {tab !== "People" && admin && (
          <Btn
            className="ml-auto"
            onClick={() => open("Create " + kind, "directory", { kind })}
          >
            <IconPlus />
            New {kind}
          </Btn>
        )}
      </Line>
      {tab === "People" ? (
        <>
          <Input
            placeholder="Find a person or group"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="panel">
            {data.members
              .filter((m) =>
                JSON.stringify(m).toLowerCase().includes(q.toLowerCase()),
              )
              .map((m) => (
                <div key={m.email} className="row flex-wrap">
                  <div className="tile">
                    <IconUser />
                  </div>
                  <div className="grow">
                    <b>{m.name || m.email}</b>
                    <p>
                      {[
                        m.name && m.email,
                        m.title,
                        m.department,
                        ...(m.groups || []),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Badge variant="secondary">{m.role}</Badge>
                  {m.suspended && (
                    <Badge variant="destructive">Suspended</Badge>
                  )}
                  {m.email !== data.email &&
                    (admin || m.role === "customer") && (
                      <>
                        <Btn onClick={() => open("Edit member", "members", m)}>
                          Edit
                        </Btn>
                        <Btn
                          onClick={() =>
                            open("Revoke all sessions?", "revoke", m)
                          }
                        >
                          Revoke sessions
                        </Btn>
                        <Btn
                          onClick={() =>
                            open(
                              m.suspended
                                ? "Restore access?"
                                : "Suspend member?",
                              "suspend",
                              { ...m, suspended: !m.suspended },
                            )
                          }
                        >
                          {m.suspended ? "Restore" : "Suspend"}
                        </Btn>
                        <Btn
                          onClick={() =>
                            open("Remove member?", "remove-member", m)
                          }
                        >
                          Remove
                        </Btn>
                      </>
                    )}
                </div>
              ))}
          </div>
        </>
      ) : (
        <>
          {kind === "role" && (
            <p>
              Built-in roles · admin, employee, analyst, executive, customer
            </p>
          )}
          {!entries(data, kind).length && (
            <p>No custom {tab.toLowerCase()} yet.</p>
          )}
          {data.directory
            .filter((d) => d.kind === kind)
            .map((d) => (
              <div className="panel stack" key={d.name}>
                <Line>
                  <IconUsers />
                  <b>{d.name}</b>
                  <p>{d.description}</p>
                  {admin && (
                    <>
                      <Btn
                        className="ml-auto"
                        onClick={() =>
                          open("Edit " + kind, "directory", {
                            ...d,
                            edit: true,
                          })
                        }
                      >
                        Edit
                      </Btn>
                      <Btn
                        onClick={() =>
                          open("Remove " + kind + "?", "remove-entry", d)
                        }
                      >
                        Remove
                      </Btn>
                    </>
                  )}
                </Line>
                <p>
                  {kind === "role" &&
                    (d.permissions.join(", ") || "No permissions")}
                </p>
                <p>
                  Members ·{" "}
                  {data.members
                    .filter((m) =>
                      kind === "group"
                        ? m.groups?.includes(d.name)
                        : m.role === d.name,
                    )
                    .map((m) => m.email)
                    .join(", ") || "Assign on the People tab"}
                </p>
              </div>
            ))}
        </>
      )}
    </>
  );
}
function Person({ item, set, data }) {
  const { pick, input, checks } = controls(item, set);
  return (
    <>
      {input("name", "Full name")}
      {input("email", "Email", {
        readOnly: item.edit,
        required: true,
        type: "email",
      })}
      <div className="pair">
        {input("title", "Job title")}
        {input("department", "Department")}
      </div>
      {input("notes", "Profile notes")}
      {pick("role", "Role", data.role === "admin" ? roles(data) : ["customer"])}
      {data.role === "admin" &&
        entries(data, "group").length > 0 &&
        checks("groups", "Groups", entries(data, "group"))}
      {!["customer", "admin"].includes(item.role) &&
        checks("permissions", "Additional permissions", caps)}
      {input(
        "password",
        item.edit ? "New password (optional)" : "Password (10–72 bytes)",
        {
          type: "password",
          required: !item.edit,
          minLength: 10,
          autoComplete: "new-password",
        },
      )}
      {item.edit && <p>Saving revokes existing sessions and app tokens.</p>}
    </>
  );
}
const templates = {
  ingestion: ["Website", "Markdown", "Custom"],
  interface: ["Chat", "MCP", "Custom"],
  model: ["OpenAI", "Anthropic", "OpenRouter"],
};
const icons = {
  Website: IconWorld,
  Markdown: IconMarkdown,
  Chat: IconMessages,
  MCP: IconCode,
  Custom: IconCode,
  OpenAI: IconRobot,
  OpenRouter: IconRobot,
  Anthropic: IconRobot,
};
function OpenRouterModels({ api, item, set }) {
  const [models, setModels] = useState([]),
    [status, report] = useState(""),
    [retry, refresh] = useState(0),
    [visible, toggle] = useState(false),
    [active, highlight] = useState(-1);
  const value = item.model || "";
  React.useEffect(() => {
    let live = true;
    report("Loading models…");
    api("openrouter-models", {})
      .then((r) => {
        if (!live) return;
        const list = Array.isArray(r.models) ? r.models : [];
        setModels(list);
        report(
          list.length
            ? list.length + " models"
            : "No models returned. Enter a model ID.",
        );
      })
      .catch(() => {
        if (live) report("Catalog unavailable. Enter a model ID.");
      });
    return () => {
      live = false;
    };
  }, [retry]);
  const matches = models.filter((m) =>
    [m.id, m.name, m.provider]
      .join(" ")
      .toLowerCase()
      .includes(value.trim().toLowerCase()),
  );
  const commit = (model) => {
    set({ ...item, model });
    highlight(-1);
    toggle(false);
  };
  return (
    <div className="stack">
      <Line>
        <p role="status">{status}</p>
        <Btn className="ml-auto" onClick={() => refresh(retry + 1)}>
          Refresh models
        </Btn>
      </Line>
      <label>
        Model ID
        <Input
          role="combobox"
          aria-expanded={visible}
          aria-controls="model-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? "model-" + active : undefined}
          autoComplete="off"
          name="model"
          value={value}
          required
          placeholder="Provider, model name or model ID"
          onFocus={() => toggle(true)}
          onChange={(e) => {
            set({ ...item, model: e.target.value });
            highlight(-1);
            toggle(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && visible) {
              e.preventDefault();
              e.stopPropagation();
              toggle(false);
            }
            if (e.key === "Enter") {
              e.preventDefault();
              commit(visible && matches[active] ? matches[active].id : value);
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              toggle(true);
              const next = Math.max(
                0,
                Math.min(
                  matches.length - 1,
                  active + (e.key === "ArrowDown" ? 1 : -1),
                ),
              );
              highlight(next);
              document
                .getElementById("model-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
      </label>
      {visible && (
        <div id="model-suggestions" role="listbox" className="suggestions">
          {matches.length ? (
            matches.map((m, i) => (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                id={"model-" + i}
                key={m.id}
                aria-selected={active === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commit(m.id)}
              >
                <b>{m.name || m.id}</b>
                <p>{m.id}</p>
              </button>
            ))
          ) : (
            <p>No suggestions. You can use the ID you typed.</p>
          )}
        </div>
      )}
      <p>
        Choose a suggestion or enter any model ID. Saving a draft does not
        require a connection test.
      </p>
    </div>
  );
}
function Wizard({ item, set, data, api, submit, busy }) {
  const model = item.kind === "model",
    site = item.template === "Website",
    custom = item.template === "Custom";
  const importing = item.kind === "ingestion";
  const steps = model
    ? ["Backend", "Connection", "Generation", "Test"]
    : importing
      ? ["Template", "Connection", "Filters", "Access", "Test"]
      : ["Template", "Connection", "Access", "Test"];
  const [step, next] = useState(0),
    [result, test] = useState(""),
    [checking, wait] = useState(false);
  const { input, pick, checks } = controls(item, set);
  const num = (k, label, min, max, step = 1) =>
    input(k, label, { type: "number", min, max, step, required: true });
  const label = model ? "model" : "app";
  return (
    <>
      <div className="steps">
        {steps.map((s, i) => (
          <button
            key={s}
            type="button"
            className={step === i ? "current" : ""}
            disabled={i > step}
            onClick={() => next(i)}
          >
            {i + 1} · {s}
          </button>
        ))}
      </div>
      {step === 0 && (
        <>
          {!model && (
            <div className="pair">
              {["ingestion", "interface"].map((kind) => (
                <button
                  type="button"
                  key={kind}
                  disabled={!!item.id}
                  className={
                    "panel text-left " +
                    (item.kind === kind ? "ring-2 ring-primary" : "")
                  }
                  onClick={() =>
                    set({
                      ...item,
                      kind,
                      template: templates[kind][0],
                      filters: [],
                      url: "",
                      key: "",
                    })
                  }
                >
                  <b className="capitalize">{kind}</b>
                  <p>
                    {kind === "ingestion"
                      ? "Bring documents into Knowledge."
                      : "Query governed content."}
                  </p>
                </button>
              ))}
            </div>
          )}
          <Line>
            {templates[item.kind].map((t) => {
              const Icon = icons[t];
              return (
                <Button
                  type="button"
                  disabled={!!item.id && t !== item.template}
                  variant={t === item.template ? "default" : "outline"}
                  key={t}
                  onClick={() => {
                    if (!item.id)
                      set({
                        ...item,
                        template: t,
                        filters: [],
                        model: "",
                        key: "",
                        url: model
                          ? t === "OpenRouter"
                            ? "https://openrouter.ai/api/v1/chat/completions"
                            : t === "OpenAI"
                              ? "https://api.openai.com/v1/chat/completions"
                              : "https://api.anthropic.com/v1/messages"
                          : "",
                      });
                  }}
                >
                  <Icon />
                  {t}
                  {model && t !== "OpenRouter" ? " compatible" : ""}
                </Button>
              );
            })}
          </Line>
          {input("name", "Installation name", {
            readOnly: !!item.id,
            required: true,
            placeholder: model ? "Support model" : "Help center",
          })}
          {importing && (
            <label>
              Web slug
              <Input
                name="slug"
                readOnly={!!item.id}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                maxLength={80}
                placeholder="Generated from name"
                value={
                  item.slug ??
                  (item.name || "")
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-|-$/g, "")
                    .slice(0, 80)
                }
                onChange={(e) => set({ ...item, slug: e.target.value })}
              />
              <p>Used in the Knowledge link. Fixed after creation.</p>
            </label>
          )}
          {input("description", "Description")}
        </>
      )}
      {step === 1 && (
        <>
          {site || model || custom ? (
            <>
              {input(
                "url",
                model
                  ? "Inference URL"
                  : site
                    ? "Website URL"
                    : "Health check URL (optional)",
                {
                  type: "url",
                  readOnly: item.template === "OpenRouter",
                  required: !custom,
                  placeholder: "https://…",
                },
              )}
              {input(
                "key",
                model ? "API key" : "Bearer credential (optional)",
                {
                  type: "password",
                  autoComplete: "new-password",
                  placeholder: item.hasKey
                    ? "Saved securely · leave blank to keep"
                    : "Encrypted on save",
                },
              )}
              {item.hasKey && (
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={!!item.clearKey}
                    onChange={(e) =>
                      set({ ...item, clearKey: e.target.checked })
                    }
                  />
                  Clear saved credential
                </label>
              )}
            </>
          ) : (
            <div className="panel stack">
              <b>{item.template} connection</b>
              <p>
                After activation, issue a scoped bearer token from Apps. Send
                requests to
              </p>
              <code>
                {location.origin}/api/
                {item.kind === "ingestion"
                  ? "documents"
                  : item.template === "MCP"
                    ? "mcp"
                    : "query"}
              </code>
            </div>
          )}
          {model &&
            (item.template === "OpenRouter" ? (
              <OpenRouterModels {...{ api, item, set }} />
            ) : (
              input("model", "Model ID", { required: true })
            ))}
          {site && (
            <>
              <div className="pair">
                {num("hours", "Sync every (hours)", 1, 8760)}
                {num("pages", "Max pages", 1, 5000)}
                {num("links", "Links per page", 1, 5000)}
                {num("depth", "Recursion depth", 0, 50)}
              </div>
              {["include", "exclude"].map((k) => (
                <label key={k} className="capitalize">
                  {k} URL patterns
                  <textarea
                    rows={2}
                    placeholder={k === "include" ? "/docs/*" : "*/archive/*"}
                    value={item[k] || ""}
                    onChange={(e) => set({ ...item, [k]: e.target.value })}
                  />
                </label>
              ))}
              <p>
                Use one path or full URL per line. * matches any text.
                Exclusions take priority.
              </p>
            </>
          )}
        </>
      )}
      {importing && step === 2 && <Filters {...{ item, set, api }} />}
      {step === steps.length - 2 &&
        (model ? (
          <div className="pair">
            {num("context", "Context excerpts", 1, 32)}
            {num("tokens", "Max output tokens", 1, 128000)}
            {num("temperature", "Temperature", 0, 1, 0.01)}
            {num("topP", "Top P", 0.01, 1, 0.01)}
          </div>
        ) : (
          <>
            {!site &&
              checks("roles", "Roles allowed to issue app tokens", [
                "*",
                ...roles(data),
              ])}
            {site && (
              <p>Only people with Apps permission can manage website syncs.</p>
            )}
            {checks(
              "policies",
              "Limit access to matching grants",
              data.rules
                .filter((r) => r.effect === "allow")
                .map((r) => [r.id, r.name]),
            )}
            <p>
              Empty selection uses all applicable workspace policies. All
              matching denials still apply.{" "}
              {item.kind === "ingestion"
                ? "This limit applies to retrieval from the imported source."
                : "This limit applies to requests from this app."}
            </p>
          </>
        ))}
      {step === steps.length - 1 && (
        <>
          <div className="panel stack">
            <b>
              {item.name} · {item.template}
            </b>
            <p>{item.url || "Deskbook API"}</p>
            <p>
              {model
                ? item.model
                : site
                  ? "Every " + item.hours + " hours"
                  : item.roles.join(", ")}{" "}
              ·{" "}
              {model
                ? item.context + " excerpts"
                : item.policies.length
                  ? item.policies.length + " selected grants"
                  : "Workspace policies"}
            </p>
            <Btn
              disabled={checking}
              onClick={async () => {
                wait(true);
                try {
                  test((await api("test-install", item)).message);
                } catch (e) {
                  test(e.message);
                } finally {
                  wait(false);
                }
              }}
            >
              {checking ? "Testing…" : "Test connection"}
            </Btn>
            {result && <p role="status">{result}</p>}
          </div>
          <p>
            Activation repeats the check before saving.{" "}
            {item.id && "Saving changes revokes existing installation tokens."}
          </p>
        </>
      )}
      <Line>
        {step > 0 && (
          <Btn
            onClick={() => {
              next(step - 1);
              test("");
            }}
          >
            Back
          </Btn>
        )}
        {step < steps.length - 1 ? (
          <Button
            className="ml-auto"
            type="button"
            onClick={(e) => {
              if (e.currentTarget.form.reportValidity()) next(step + 1);
            }}
          >
            Continue
            <IconArrowRight />
          </Button>
        ) : (
          <>
            <Btn
              className="ml-auto"
              disabled={busy || checking}
              onClick={() => submit({ ...item, active: false })}
            >
              Save draft
            </Btn>
            <Button
              type="button"
              disabled={busy || checking}
              onClick={() => submit({ ...item, active: true })}
            >
              Activate {label}
            </Button>
          </>
        )}
      </Line>
    </>
  );
}
export function Apps({ data, open, run, busy, models = false }) {
  const items =
    data.installs?.filter((x) => (x.kind === "model") === models) || [];
  return (
    <>
      {models ? (
        <div className="line">
          <div>
            <b>Default · {data.model}</b>
            <p>Choose an active model or use the server fallback.</p>
          </div>
          <Button
            className="ml-auto"
            onClick={() => open("Add model", "install", { kind: "model" })}
          >
            <IconPlus />
            Add model
          </Button>
        </div>
      ) : (
        <Line>
          {data.permissions.includes("chat") && (
            <Btn onClick={() => run("tokens", { app: "MCP" })}>
              Built-in MCP token
            </Btn>
          )}
          {data.role === "admin" && (
            <Btn
              onClick={() => {
                if (
                  window.confirm(
                    "This admin MCP token can read workspace traces and publish governance rules. Create it?",
                  )
                ) {
                  run("tokens", { app: "MCP", admin: true });
                }
              }}
            >
              Admin MCP token
            </Btn>
          )}
          {data.installs && (
            <Btn
              onClick={() =>
                open("Add website", "install", {
                  kind: "ingestion",
                  template: "Website",
                })
              }
            >
              <IconWorld />
              Add website
            </Btn>
          )}
        </Line>
      )}
      <div className="grid lg:grid-cols-2 gap-4">
        {items.map((i) => {
          const Icon = icons[i.template];
          return (
            <div key={i.id} className="panel stack">
              <Line>
                <span className="tile">
                  <Icon />
                </span>
                <div className="grow">
                  <h2>{i.name}</h2>
                  <p>
                    {i.template} · {i.kind}
                  </p>
                </div>
                <Badge variant={i.active ? "default" : "secondary"}>
                  {i.default
                    ? "Default"
                    : i.running
                      ? "Syncing"
                      : i.active
                        ? "Active"
                        : "Inactive"}
                </Badge>
              </Line>
              {i.kind === "ingestion" && (
                <p>
                  {data.permissions.includes("knowledge") ? (
                    <a
                      className="text-primary underline"
                      href={"#/knowledge/" + i.slug}
                    >
                      Knowledge / {i.slug}
                    </a>
                  ) : (
                    i.slug
                  )}{" "}
                  · {i.filters?.length || 0} filters
                </p>
              )}
              {i.description && <p>{i.description}</p>}
              {i.url && <p>{i.url}</p>}
              {i.template === "Website" && (
                <p>
                  Every {i.hours} hours · {i.pages} pages · Depth {i.depth}
                  {i.next && (
                    <>
                      <br />
                      Next sync · {date(i.next)}
                    </>
                  )}
                </p>
              )}
              {models && (
                <p>
                  {i.model} · {i.context} excerpts · {i.tokens} output tokens
                </p>
              )}
              <Line>
                <Btn onClick={() => open("Edit " + i.name, "install", i)}>
                  Edit
                </Btn>
                {i.active && (
                  <>
                    <Btn
                      disabled={busy}
                      onClick={() => open("Pause " + i.name + "?", "pause", i)}
                    >
                      Pause
                    </Btn>
                    {i.template === "Website" ? (
                      <Button
                        disabled={busy || i.running}
                        onClick={() => run("sync", { id: i.id })}
                      >
                        Sync now
                      </Button>
                    ) : models ? (
                      !i.default && (
                        <Button
                          disabled={busy}
                          onClick={() => run("default", { id: i.id })}
                        >
                          Set default
                        </Button>
                      )
                    ) : (
                      data.available.some(
                        (x) => x.name === i.name && x.eligible,
                      ) && (
                        <Btn onClick={() => run("tokens", { app: i.name })}>
                          Issue token
                        </Btn>
                      )
                    )}
                  </>
                )}
              </Line>
              <details>
                <summary>History · {i.history.length}</summary>
                {i.history.map((h, n) => (
                  <div className="mt-3" key={n}>
                    <b>{h.action}</b>
                    <p>
                      {date(h.date)} · {h.message}
                    </p>
                    {h.errors?.map((err, j) => (
                      <p className="text-destructive" key={j}>
                        {err}
                      </p>
                    ))}
                  </div>
                ))}
              </details>
            </div>
          );
        })}
      </div>
      {!models &&
        !data.installs &&
        data.available
          .filter((x) => x.template !== "Website" && x.active)
          .map((i) => (
            <div className="panel line" key={i.name}>
              {i.name}
              <Btn onClick={() => run("tokens", { app: i.name })}>
                Issue token
              </Btn>
            </div>
          ))}
      {!items.length && data.installs && (
        <div className="panel">
          <p>
            {models
              ? "No model connections configured."
              : "Create an app to import or query content with its own permissions."}
          </p>
        </div>
      )}
    </>
  );
}
export function Editor({ data, modal, run, api, busy, error }) {
  const { action, title, item: old } = modal;
  const [item, set] = useState(() => {
    switch (action) {
      case "rules":
        return (
          old || {
            role: "employee",
            app: "Deskbook",
            source: "Markdown",
            effect: "allow",
          }
        );
      case "directory":
        return { ...old };
      case "members":
        return {
          role: data.role === "admin" ? "employee" : "customer",
          ...old,
          edit: !!old,
        };
      case "install":
        return old?.id
          ? old
          : {
              kind: "ingestion",
              template: "Website",
              hours: 24,
              pages: 100,
              depth: 3,
              links: 50,
              roles: ["admin"],
              policies: [],
              context: 4,
              temperature: 0.2,
              tokens: 1024,
              topP: 1,
              ...old,
              ...(old?.kind === "model"
                ? {
                    template: "OpenAI",
                    url: "https://api.openai.com/v1/chat/completions",
                  }
                : {}),
            };
      default:
        return old;
    }
  });
  const props = { item, set, data, api, busy };
  const { input, checks } = controls(item, set);
  const submit = (v) =>
    run(action, { ...v, version: data.versions?.[0]?.id || 0 });
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (action !== "install") submit(item);
      }}
    >
      {action === "rules" ? (
        <Rule {...props} />
      ) : action === "members" ? (
        <Person {...props} />
      ) : action === "directory" ? (
        <>
          {input("name", "Name", { required: true, readOnly: item.edit })}
          {input("description", "Description")}
          {item.kind === "role" &&
            checks("permissions", "Permissions · none by default", caps)}
        </>
      ) : action === "install" ? (
        <Wizard {...props} submit={submit} />
      ) : (
        <p>
          {action === "rollback"
            ? "Replace published policies with this snapshot. Current policies will remain in history."
            : (item.email || item.name) +
              " · This change takes effect immediately."}
        </p>
      )}
      {error && <strong role="alert">{error}</strong>}
      {action !== "install" && (
        <Button disabled={busy} type="submit">
          {action.startsWith("remove")
            ? "Remove"
            : action === "rules"
              ? old
                ? "Publish changes"
                : "New rule"
              : action === "rollback"
                ? "Restore policies"
                : title.replace("?", "")}
        </Button>
      )}
    </form>
  );
}
