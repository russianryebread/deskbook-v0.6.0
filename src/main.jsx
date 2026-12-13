import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  IconBook2,
  IconLayoutDashboard,
  IconMessages,
  IconRoute,
  IconDatabase,
  IconShieldLock,
  IconPlug,
  IconUsers,
  IconLogout,
  IconPlus,
  IconArrowRight,
  IconWorld,
  IconMarkdown,
  IconRobot,
  IconSend,
  IconX,
  IconChevronRight,
  IconRefresh,
  IconTrash,
  IconMenu2,
  IconShieldCheck,
  IconLock,
  IconMessageCircle,
  IconCode,
  IconActivity,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import "./index.css";

const nav = {
  Overview: IconLayoutDashboard,
  Traces: IconRoute,
  Chat: IconMessages,
  Knowledge: IconDatabase,
  Governance: IconShieldLock,
  Apps: IconPlug,
  Members: IconUsers,
};
const roles = ["employee", "customer", "analyst", "executive", "admin"];
const form = (e) => Object.fromEntries(new FormData(e.currentTarget));
function Logo() {
  return (
    <div className="logo">
      <span>
        <IconBook2 />
      </span>
      Deskbook
    </div>
  );
}
function Status({ value }) {
  return (
    <Badge
      className={
        ["Answered", "allow", "Allowed"].includes(value)
          ? "bg-emerald-50 text-emerald-800"
          : "bg-amber-50 text-amber-900"
      }
    >
      <i />
      {value}
    </Badge>
  );
}
function Field({ label, list, children, ...props }) {
  return (
    <label>
      {label}
      {children ||
        (list ? (
          <select {...props}>
            {list.map((x) => (
              <option key={x} value={x}>
                {x === "*" ? "Any" : x}
              </option>
            ))}
          </select>
        ) : (
          <Input {...props} />
        ))}
    </label>
  );
}
function Gate({ login, busy, error }) {
  return (
    <div className="gate">
      <section>
        <Logo />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            login(form(e));
          }}
        >
          <h1>Sign in</h1>
          <p>Access your Deskbook workspace.</p>
          <Field label="Workspace" name="org" defaultValue="demo" required />
          <Field
            label="Email"
            type="email"
            name="email"
            autoComplete="username"
            placeholder="you@company.com"
            required
          />
          <Field
            label="Password"
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
          {error && <strong role="alert">{error}</strong>}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <IconArrowRight />
          </Button>
        </form>
      </section>
      <div className="illustration">
        <div className="graphic">
          <svg viewBox="0 0 400 340">
            <g fill="none" stroke="#62c4a8" strokeWidth="2">
              {[64, 336].map((x) => (
                <path
                  key={x}
                  d={`M${x} 52 V82 Q${x} 105 ${x === 64 ? 90 : 310} 105 H170 Q200 105 200 140 V200 Q200 235 170 235 H${x === 64 ? 90 : 310} Q${x} 235 ${x} 260 V290`}
                />
              ))}
            </g>
          </svg>
          {[
            IconWorld,
            IconMarkdown,
            IconShieldCheck,
            IconMessages,
            IconCode,
          ].map((Icon, i) => (
            <span key={i}>
              <Icon size={i === 2 ? 48 : 30} />
            </span>
          ))}
        </div>
        <h2>Governed access to knowledge</h2>
        <p>Follow each answer from its source to the people who use it.</p>
      </div>
    </div>
  );
}
function Flow({ r }) {
  return (
    <div className="flow">
      {[r.role, r.app, r.contains && "“" + r.contains + "”", r.source, r.effect]
        .filter(Boolean)
        .map((v, i) => (
          <React.Fragment key={i}>
            {i > 0 && <IconArrowRight />}
            <span>{v === "*" ? "Any" : v}</span>
          </React.Fragment>
        ))}
    </div>
  );
}
function Rules({ data, remove }) {
  return (
    <>
      <div className="panel line">
        <IconLock className="text-primary" />
        <div>
          <b>Default deny</b>
          <p>
            Classification and customer ownership apply first. A matching denial
            overrides every grant.
          </p>
        </div>
      </div>
      {data.rules.map((r) => (
        <div key={r.id} className="panel">
          <div className="line">
            <Status value={r.effect} />
            <b>{r.name}</b>
            <Button
              className="ml-auto"
              variant="ghost"
              aria-label="Remove rule"
              onClick={() => remove("rule", r)}
            >
              <IconTrash />
            </Button>
          </div>
          <Flow r={r} />
        </div>
      ))}
    </>
  );
}
function RuleForm({ data }) {
  const [r, set] = useState({
    role: "employee",
    source: "Markdown",
    app: "Deskbook",
    effect: "allow",
  });
  return (
    <div
      className="stack"
      onChange={(e) => set({ ...r, [e.target.name]: e.target.value })}
    >
      <Field label="Rule name" name="name" required />
      <div className="pair">
        <Field name="role" label="Who" list={[...roles, "anonymous", "*"]} />
        <Field
          name="app"
          label="Interface"
          list={["Deskbook", "Chatbot", "MCP", "*"]}
        />
      </div>
      <Field name="contains" label="Query contains (optional)" />
      <div className="pair">
        <Field
          label="Source"
          name="source"
          list={[
            ...new Set([
              "Markdown",
              "Website",
              ...data.docs.map((d) => d.source),
              "*",
            ]),
          ]}
        />
        <Field label="Decision" name="effect" list={["allow", "deny"]} />
      </div>
      <Flow r={r} />
    </div>
  );
}
function DocumentForm({ item = {} }) {
  const [scope, set] = useState(item.scope || "internal"),
    [body, write] = useState(item.body || ""),
    [title, name] = useState(item.title || "");
  return (
    <>
      {!item.id && (
        <Field
          label="Markdown file (optional)"
          type="file"
          accept=".md,.markdown,.txt"
          onChange={async (e) => {
            let f = e.target.files[0];
            if (f) {
              name(f.name.replace(/\.[^.]*$/, ""));
              write(await f.text());
            }
          }}
        />
      )}
      <input type="hidden" name="source" value={item.source || "Markdown"} />
      <Field
        label="Document title"
        name="title"
        value={title}
        readOnly={!!item.id}
        onChange={(e) => name(e.target.value)}
        required
      />
      <Field label="Content">
        <textarea
          rows={6}
          name="body"
          value={body}
          required
          onChange={(e) => write(e.target.value)}
        />
      </Field>
      <Field
        label="Classification"
        name="scope"
        value={scope}
        onChange={(e) => set(e.target.value)}
        list={["internal", "customer", "public"]}
      />
      {scope === "customer" && (
        <Field
          label="Customer email"
          name="owner"
          type="email"
          defaultValue={item.owner}
          required
        />
      )}
      <p>
        Matching source and title updates the existing document. Access still
        requires an allow rule.
      </p>
    </>
  );
}
function Activity({ data, go, open }) {
  const events = data.metrics || data.events;
  const total = events.length;
  const apps = [...new Set(events.map((e) => e.app))];
  return (
    <>
      <div className="stats">
        {[
          ["Requests", total, IconActivity, "Traces"],
          [
            "Answered",
            events.filter((e) => e.status === "Answered").length,
            IconMessageCircle,
            "Traces",
          ],
          [
            "Blocked",
            events.filter((e) => e.status === "Blocked").length,
            IconShieldLock,
            "Traces",
          ],
          ["Documents", data.docs?.length, IconDatabase, "Knowledge"],
        ]
          .filter((x) => x[1] != null)
          .map(([name, val, I, page]) => (
            <button
              disabled={!!data.metrics}
              key={name}
              className="panel"
              onClick={() =>
                go(page, ["Answered", "Blocked"].includes(name) ? name : "")
              }
            >
              <div className="line">
                <I />
                {name}
              </div>
              <h1>{val}</h1>
            </button>
          ))}
      </div>
      <div className="panes">
        <div className="panel">
          <h2>Requests by app</h2>
          {apps.length === 0 && <p>No activity yet.</p>}
          {apps.map((app) => {
            const count = events.filter((e) => e.app === app).length;
            return (
              <div className="bar" key={app}>
                <div className="line">
                  {app}
                  <b className="ml-auto">{count}</b>
                </div>
                <div>
                  <div style={{ width: (count / total) * 100 + "%" }} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="panel">
          <h2>Governance</h2>
          <div className="line my-5">
            <span className="tile">
              <IconShieldCheck />
            </span>
            <div>
              <b>Default deny</b>
              <p>Access requires a matching grant.</p>
            </div>
          </div>
          {data.rules && (
            <button className="row" onClick={() => go("Governance")}>
              {data.rules.length} active rules
              <IconArrowRight className="ml-auto" />
            </button>
          )}
          {!data.metrics && (
            <button className="row" onClick={() => go("Traces", "Blocked")}>
              Review blocked requests <IconArrowRight className="ml-auto" />
            </button>
          )}
        </div>
      </div>
      {!data.metrics && (
        <div className="panel">
          <div className="line">
            <h2>Recent traces</h2>
            <Button
              className="ml-auto"
              variant="ghost"
              onClick={() => go("Traces")}
            >
              View all <IconArrowRight />
            </Button>
          </div>
          <Log events={events.slice(0, 6)} open={open} />
        </div>
      )}
    </>
  );
}
const date = (s) =>
  new Date(s).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function Log({ events, open }) {
  return (
    <>
      {!events.length && <p>No matching requests.</p>}
      {events.map((e) => (
        <button className="row" key={e.id} onClick={() => open(e)}>
          <span className="tile">
            {e.app === "MCP" ? <IconCode /> : <IconMessages />}
          </span>
          <div className="grow min-w-0">
            <b className="truncate block">{e.query}</b>
            <p className="truncate">
              {e.actor} · {e.app}
            </p>
          </div>
          <Status value={e.status} />
          <p className="hidden md:block">{date(e.date)}</p>
          <IconChevronRight />
        </button>
      ))}
    </>
  );
}
function Thread({ events, selected, choose }) {
  return events.map((e) => (
    <div key={e.id} className="stack">
      <div className="bubble">{e.query}</div>
      <button
        disabled={!choose}
        onClick={() => choose?.(e)}
        className={
          "panel text-left " + (selected === e.id ? "ring-2 ring-primary" : "")
        }
      >
        <div className="line mb-3">
          <IconRobot />
          <b>Deskbook</b>
          <Status value={e.status} />
        </div>
        <div className="whitespace-pre-wrap">{e.answer}</div>
        {e.sources.length > 0 && (
          <p className="mt-3">Sources · {e.sources.join(" · ")}</p>
        )}
      </button>
    </div>
  ));
}
function Inspect({ e }) {
  return (
    <div className="panel stack">
      <h2>Decision details</h2>
      <p>
        {e.actor} · {e.role}
        <br />
        {date(e.date)} · {e.app} · #{e.id}
      </p>
      <b>Retrieval</b>
      {!e.steps?.length && <p>No matching documents.</p>}
      {e.steps?.map((s) => (
        <div key={s.document} className="border-l-2 pl-3">
          <b>{s.title}</b>
          <p>
            {s.source} · {s.scope} · Rank {s.score.toFixed(3)}
          </p>
          <Status value={s.reason} />
          {s.rules.map((r) => (
            <div key={r.id} className="mt-2">
              {r.name}
              <Flow r={r} />
            </div>
          ))}
        </div>
      ))}
      <b>Model · {e.model}</b>
      {e.context?.map((c, i) => (
        <details key={i}>
          <summary>
            Context {i + 1} · {c.title}
          </summary>
          <p>{c.text}</p>
        </details>
      ))}
    </div>
  );
}
async function api(path, body) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + sessionStorage.token,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && path !== "login") {
    sessionStorage.clear();
    location.reload();
  }
  const value = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      value.error || "Request failed. Check the input and try again.",
    );
  return value;
}
function App() {
  const [data, set] = useState(null),
    [page, setPage] = useState(""),
    [modal, show] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [filter, search] = useState(""),
    [status, limit] = useState(""),
    [selected, select] = useState(),
    [thread, start] = useState(""),
    [text, write] = useState(""),
    [menu, toggle] = useState(false),
    [notice, notify] = useState("");
  const go = (p, s = "") => {
    setPage(p);
    search("");
    limit(s);
    select();
    toggle(false);
    fail("");
    notify("");
  };
  const open = (title, action, item) => {
    fail("");
    show({ title, action, item });
  };
  const remove = (type, item) =>
    open("Remove " + type + "?", "remove-" + type, item);
  async function run(path, body) {
    wait(true);
    fail("");
    notify("");
    try {
      const result = path ? await api(path, body) : null;
      if (path === "login") sessionStorage.token = result.token;
      if (path === "logout") {
        sessionStorage.clear();
        location.reload();
        return;
      }
      if (path === "query") {
        start(result.thread);
        write("");
      }
      if (path === "sync") notify(result.count + " pages indexed");
      if (path === "tokens") open("Access token", "copy", result);
      else show(null);
      const d = await api("state");
      set(d);
      if (!page)
        go(
          d.docs || ["executive", "analyst"].includes(d.role)
            ? "Overview"
            : "Chat",
        );
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (sessionStorage.token) run();
  }, []);
  if (!data)
    return <Gate busy={busy} login={(v) => run("login", v)} error={error} />;
  const { events, docs, role, email } = data;
  const admin = !!docs,
    audit = admin || role === "analyst";
  const visible = admin
    ? Object.keys(nav)
    : [
        ...(["analyst", "executive"].includes(role) ? ["Overview"] : []),
        ...(audit ? ["Traces"] : []),
        "Chat",
        "Apps",
      ];
  const match = (x) => x.toLowerCase().includes(filter.toLowerCase());
  const log = events.filter(
    (e) =>
      match([e.actor, e.query, e.app, e.answer].join(" ")) &&
      (!status || e.status === status),
  );
  const view = (e) => {
    if (!audit) return;
    go("Traces");
    select(e.id);
  };
  const current = events.find((e) => e.id === selected);
  const action = {
    Knowledge: ["Import Markdown", "documents"],
    Governance: ["New rule", "rules"],
    Members: ["Add member", "members"],
    Apps: ["Create token", "tokens"],
  }[page];
  const settings = modal?.action;
  return (
    <div className="shell">
      <aside className={menu ? "shown" : ""}>
        <div className="line">
          <Logo />
          <button className="ml-auto md:hidden" onClick={() => toggle(false)}>
            <IconX />
          </button>
        </div>
        <small>Workspace</small>
        {visible.map((p) => {
          const Icon = nav[p];
          return (
            <React.Fragment key={p}>
              {p === "Knowledge" && <small>Manage</small>}
              <button
                className={"nav " + (page === p ? "active" : "")}
                onClick={() => go(p)}
              >
                <Icon />
                {p}
              </button>
            </React.Fragment>
          );
        })}
        <div className="line mt-auto pt-5 border-t">
          <span className="tile uppercase">{email[0]}</span>
          <div className="min-w-0">
            <b className="block truncate">{email}</b>
            <p className="capitalize">{role}</p>
          </div>
          <button
            className="ml-auto"
            title="Sign out"
            onClick={() => run("logout", {})}
          >
            <IconLogout />
          </button>
        </div>
      </aside>
      <main>
        <header className="line">
          <button className="md:hidden" onClick={() => toggle(true)}>
            <IconMenu2 />
          </button>
          <span className="capitalize">{data.org}</span>
          <IconChevronRight />
          {page}
          <Button
            className="ml-auto"
            variant="ghost"
            disabled={busy}
            aria-label="Refresh"
            onClick={() => run()}
          >
            <IconRefresh className={busy ? "animate-spin" : ""} />
          </Button>
        </header>
        <article className="stack" key={page}>
          <div className="line justify-between">
            <div>
              <h1>{page}</h1>
              <p>
                {
                  {
                    Overview:
                      "Workspace activity across the latest 500 requests.",
                    Knowledge:
                      "Index documents and assign their classification.",
                    Governance: "Control which sources can inform each answer.",
                    Traces: "Inspect conversations and retrieval decisions.",
                    Chat: "Ask a question using your permitted sources.",
                    Apps: "Connect knowledge sources and interfaces.",
                    Members: "Manage access to this workspace.",
                  }[page]
                }
              </p>
            </div>
            {action ? (
              <Button onClick={() => open(...action)}>
                <IconPlus />
                {action[0]}
              </Button>
            ) : page === "Chat" ? (
              <Button
                variant="outline"
                onClick={() => {
                  start("");
                  write("");
                }}
              >
                <IconPlus />
                New chat
              </Button>
            ) : (
              <Button onClick={() => go("Chat")}>
                <IconMessages />
                Ask Deskbook
              </Button>
            )}
          </div>
          {error && !modal && <strong role="alert">{error}</strong>}
          {notice && <p role="status">{notice}</p>}
          {page === "Overview" && (
            <Activity
              data={data}
              go={(p, s) => go(p === "Traces" && !audit ? "Chat" : p, s)}
              open={view}
            />
          )}
          {page === "Governance" && <Rules data={data} remove={remove} />}
          {page === "Knowledge" && (
            <>
              <Input
                type="search"
                placeholder="Search documents"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <div className="panel">
                {docs
                  .filter((d) => match(d.title + " " + d.body))
                  .map((d) => (
                    <div className="line border-b last:border-0" key={d.id}>
                      <button
                        className="row grow"
                        onClick={() => open("Edit document", "documents", d)}
                      >
                        {d.source === "Website" ? (
                          <IconWorld />
                        ) : (
                          <IconMarkdown />
                        )}
                        <div className="grow">
                          <b>{d.title}</b>
                          <p>{d.source}</p>
                        </div>
                        <Badge variant="secondary">{d.scope}</Badge>
                      </button>
                      <Button
                        variant="ghost"
                        aria-label="Delete document"
                        onClick={() => remove("document", d)}
                      >
                        <IconTrash />
                      </Button>
                    </div>
                  ))}
                {!docs.length && (
                  <p>
                    Import your first Markdown document or connect a website in
                    Apps.
                  </p>
                )}
              </div>
            </>
          )}
          {page === "Members" && (
            <div className="panel">
              {data.members.map((m) => (
                <div className="row" key={m.email}>
                  {m.email}
                  <Badge variant="secondary" className="ml-auto">
                    {m.role}
                  </Badge>
                </div>
              ))}
            </div>
          )}
          {page === "Traces" &&
            (current ? (
              <>
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={() => select()}
                >
                  ← All traces
                </Button>
                <div className="panes items-start">
                  <div className="stack">
                    <Thread
                      events={events
                        .filter(
                          (e) =>
                            e.actor === current.actor &&
                            e.app === current.app &&
                            e.thread === current.thread,
                        )
                        .reverse()}
                      selected={selected}
                      choose={(e) => select(e.id)}
                    />
                  </div>
                  <Inspect e={current} />
                </div>
              </>
            ) : (
              <>
                <div className="line">
                  <Input
                    type="search"
                    placeholder="Search conversations, users or apps"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                  <select
                    aria-label="Status"
                    value={status}
                    onChange={(e) => limit(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    {["Answered", "Blocked", "No matches", "Failed"].map(
                      (s) => (
                        <option key={s}>{s}</option>
                      ),
                    )}
                  </select>
                </div>
                <div className="panel">
                  <Log events={log} open={view} />
                </div>
              </>
            ))}
          {page === "Chat" && (
            <div className="stack max-w-3xl w-full mx-auto">
              <div className="line">
                <select
                  aria-label="Conversation"
                  value={thread}
                  onChange={(e) => start(e.target.value)}
                >
                  <option value="">New conversation</option>
                  {[
                    ...new Map(
                      events
                        .filter(
                          (e) => e.actor === email && e.app === "Deskbook",
                        )
                        .map((e) => [e.thread, e.query]),
                    ).entries(),
                  ].map(([id, q]) => (
                    <option key={id} value={id}>
                      {q.slice(0, 50)}
                    </option>
                  ))}
                </select>
                <p className="ml-auto">{data.model}</p>
              </div>
              {!thread && (
                <div className="text-center py-16">
                  <IconMessages
                    className="mx-auto text-primary mb-4"
                    size={40}
                  />
                  <h2>What would you like to know?</h2>
                  <p>
                    Answers include citations when matching sources are
                    available.
                  </p>
                </div>
              )}
              <Thread
                events={events
                  .filter(
                    (e) =>
                      e.actor === email &&
                      e.app === "Deskbook" &&
                      e.thread === thread,
                  )
                  .reverse()}
              />
              <form
                className="line panel sticky bottom-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  run("query", { query: text, thread });
                }}
              >
                <Input
                  placeholder="Ask Deskbook…"
                  value={text}
                  onChange={(e) => write(e.target.value)}
                  required
                  maxLength={1500}
                />
                <Button
                  type="submit"
                  disabled={busy || !text.trim()}
                  aria-label="Send"
                >
                  <IconSend />
                </Button>
              </form>
            </div>
          )}
          {page === "Apps" && (
            <div className="grid lg:grid-cols-2 gap-4">
              {[
                ...(admin
                  ? [
                      [
                        IconMarkdown,
                        "Markdown",
                        "Import a file or paste text.",
                        "Import",
                        () => open("Import Markdown", "documents"),
                      ],
                      [
                        IconWorld,
                        "Website",
                        data.connections.Website
                          ? "Index up to 12 pages as internal documents."
                          : "Set DESK_" +
                            data.org.toUpperCase().replaceAll("-", "_") +
                            "_SITE to an approved HTTPS root and restart Deskbook.",
                        "Sync website",
                        () => run("sync", { source: "Website" }),
                      ],
                    ]
                  : []),
                [
                  IconMessages,
                  "Chat",
                  "Ask questions using your workspace identity.",
                  "Open chat",
                  () => go("Chat"),
                ],
                [
                  IconCode,
                  "MCP",
                  location.origin + "/api/mcp",
                  "Create MCP token",
                  () => open("MCP token", "tokens"),
                ],
              ].map(([Icon, name, desc, button, click]) => (
                <div className="panel stack" key={name}>
                  <div className="line">
                    <span className="tile">
                      <Icon />
                    </span>
                    <h2>{name}</h2>
                  </div>
                  <p>{desc}</p>
                  <Button
                    variant="outline"
                    className="self-start mt-auto"
                    disabled={
                      busy || (name === "Website" && !data.connections.Website)
                    }
                    onClick={click}
                  >
                    {button}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </article>
      </main>
      <Dialog
        open={!!modal}
        onOpenChange={(v) => {
          if (!v) {
            show(null);
            fail("");
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogTitle>{modal?.title}</DialogTitle>
          <DialogDescription className="sr-only">
            Workspace {data.org}
          </DialogDescription>
          {modal && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                run(settings, { ...form(e), id: modal.item?.id });
              }}
            >
              {settings === "documents" && <DocumentForm item={modal.item} />}
              {settings === "rules" && <RuleForm data={data} />}
              {settings === "members" && (
                <>
                  <Field label="Email" type="email" name="email" required />
                  <Field label="Role" name="role" list={roles} />
                  <Field
                    label="Password (10–72 bytes)"
                    type="password"
                    name="password"
                    minLength={10}
                    required
                  />
                </>
              )}
              {settings === "tokens" && (
                <>
                  <Field
                    label="App name"
                    name="app"
                    readOnly={!admin}
                    defaultValue="MCP"
                    required
                  />
                  <p>
                    Expires in 8 hours. Use MCP for model clients.
                    {admin &&
                      " Prefix a custom ingestion app with Import/ to enable internal uploads."}
                  </p>
                </>
              )}
              {settings === "copy" && (
                <>
                  <p>Copy this bearer token now. It expires in 8 hours.</p>
                  <textarea
                    readOnly
                    value={modal.item.token}
                    onFocus={(e) => e.target.select()}
                  />
                </>
              )}
              {settings.startsWith("remove") && (
                <p>
                  Remove {modal.item.name || modal.item.title} from this
                  workspace? Existing traces will be retained.
                </p>
              )}
              {error && <strong role="alert">{error}</strong>}
              {settings !== "copy" && (
                <Button type="submit" disabled={busy}>
                  {settings.startsWith("remove")
                    ? "Remove"
                    : modal.item
                      ? "Save changes"
                      : modal.title}
                </Button>
              )}
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
