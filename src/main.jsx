import { Knowledge } from "./knowledge";
import { Editor, Members, Apps, History, Tree, describe } from "./settings";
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
  IconSettings,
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
  Settings: IconSettings,
};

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
function Rules({ data, remove, open }) {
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
      <History data={data} open={open} />
      {data.rules.map((r) => (
        <div key={r.id} className="panel">
          <div className="line">
            <Status value={r.effect} />
            <b>{r.name}</b>
            <Button
              variant="outline"
              onClick={() => open("Edit rule", "rules", r)}
            >
              Edit
            </Button>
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
          <Tree rule={r} />
        </div>
      ))}
    </>
  );
}
function DocumentForm({ item = {}, data }) {
  const [source, sourceChange] = useState("Markdown");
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
      {item.id ? (
        <input type="hidden" name="source" value={item.source} />
      ) : (
        <Field
          label="Import app"
          name="source"
          value={source}
          onChange={(e) => sourceChange(e.target.value)}
          list={[
            "Markdown",
            ...data.knowledgeGroups
              .filter((g) => g.active && g.template !== "Website")
              .map((g) => g.name),
          ]}
        />
      )}
      {!item.id && source === "Markdown" && (
        <label>
          Destination
          <select
            name="folder"
            defaultValue={
              data.knowledgeGroups.find(
                (g) => !g.managed && g.slug === location.hash.split("/")[2],
              )?.slug || ""
            }
          >
            <option value="">Markdown</option>
            {data.knowledgeGroups
              .filter((g) => !g.managed && g.source !== "Markdown")
              .map((g) => (
                <option key={g.slug} value={g.slug}>
                  {g.name} · /{g.slug}
                </option>
              ))}
          </select>
        </label>
      )}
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
      <label>
        Metadata (JSON text values)
        <textarea
          rows={2}
          name="metadata"
          defaultValue={JSON.stringify(item.metadata || {})}
        />
      </label>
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
          {data.permissions.includes("governance") && (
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
    <div key={e.id} className="stack" data-trace-id={e.id}>
      <div className="bubble">{e.query}</div>
      <button
        disabled={!choose}
        onClick={() => choose?.(e)}
        className={
          "panel text-left " + (selected === e.id ? "trace-selected" : "")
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
          {s.group && (
            <p>
              Group · {s.group.name}{" "}
              {[s.group.category, ...s.group.tags].filter(Boolean).join(" · ")}
            </p>
          )}
          <Status value={s.reason} />
          {s.rules.map((r, j) => (
            <div key={j} className="mt-2">
              {r.name}
              {r.origin && " · Original group: " + r.origin}
              <Flow r={r} />
              {r.path?.map((x, n) => (
                <div className="tree" key={n}>
                  {x.name} {describe(x.when)} · {x.effect}
                </div>
              ))}
              {r.assigned === false && <p>Outside assigned grants</p>}
            </div>
          ))}
        </div>
      ))}
      <b>Citations</b>
      <p>{e.sources.join(" · ") || "None"}</p>
      <b>Model · {e.model}</b>
      {e.context?.map((c, i) => (
        <details key={i}>
          <summary>
            Context {i + 1} · {c.title}
          </summary>
          {c.origin && (
            <p>
              Snapshot from {c.source} · {c.origin}
            </p>
          )}
          <p>{c.text}</p>
        </details>
      ))}
    </div>
  );
}
function Inbox({
  events,
  log,
  current,
  selected,
  select,
  filter,
  search,
  status,
  limit,
  details,
}) {
  const [detailsWidth, setDetailsWidth] = useState(340);
  const [detailsMode, setDetailsMode] = useState(
    () => localStorage.getItem("trace-details-mode") || "docked",
  );
  useEffect(() => {
    localStorage.setItem("trace-details-mode", detailsMode);
  }, [detailsMode]);
  useEffect(() => {
    if (!details || !current) return;
    const close = (event) => {
      if (event.key === "Escape") select(current.id);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [details, current, select]);
  useEffect(() => {
    if (!current) return;
    const item = [
      ...document.querySelectorAll(".conversation-thread [data-trace-id]"),
    ].find((el) => el.dataset.traceId === String(current.id));
    item?.scrollIntoView({ block: "nearest" });
  }, [current?.id]);
  const resize = (width) =>
    setDetailsWidth(Math.max(260, Math.min(700, width)));

  const key = (e) => JSON.stringify([e.actor, e.app, e.thread]);
  const conversations = [...new Set(log.map(key))];
  const active = current ? key(current) : selected ? null : conversations[0];
  const turns = events.filter((e) => key(e) === active).reverse();
  return (
    <div className="traces-workspace">
      <div className="line traces-filters">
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
          {["Answered", "Blocked", "No matches", "Failed"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div
        className={
          "inbox " +
          (details && current ? "has-details " : "") +
          (detailsMode === "overlay" ? "details-overlay" : "")
        }
      >
        <section className="conversation-list" aria-label="Conversations">
          <div className="conversation-list-heading">
            <h2>Conversations</h2>
            <span>{conversations.length}</span>
          </div>
          {conversations.map((k) => {
            const e = log.find((item) => key(item) === k);
            return (
              <button
                key={k}
                className={active === k ? "picked" : ""}
                onClick={() => select(e.id)}
              >
                <div className="conversation-meta">
                  <b className="truncate">{e.actor}</b>
                  <time>{date(e.date)}</time>
                </div>
                <b className="block truncate conversation-query">{e.query}</b>
                <div className="conversation-meta">
                  <p className="truncate">
                    {e.app} · {e.answer}
                  </p>
                  <Status value={e.status} />
                </div>
              </button>
            );
          })}
          {!conversations.length && (
            <p className="conversation-empty">No matching conversations.</p>
          )}
        </section>
        <section
          className="conversation-thread"
          key={active}
          aria-label="Conversation"
        >
          {turns.length ? (
            <>
              <div className="thread-heading">
                <div>
                  <h2>{turns[0].actor}</h2>
                  <p>
                    {turns[0].app} · {turns.length}{" "}
                    {turns.length === 1 ? "request" : "requests"}
                  </p>
                </div>
              </div>
              <p className="thread-hint">
                Select an answer to inspect its decision path.
              </p>
              <Thread
                events={turns}
                selected={current?.id}
                choose={(e) => select(e.id, true)}
              />
            </>
          ) : (
            <p className="conversation-empty">No matching conversations.</p>
          )}
        </section>
        {details && current && (
          <div
            role="complementary"
            className="trace-details"
            aria-label="Response trace"
            style={{ width: detailsWidth }}
          >
            <div
              className="trace-resize"
              role="separator"
              tabIndex={0}
              aria-label="Resize response trace"
              aria-orientation="vertical"
              aria-valuemin={260}
              aria-valuemax={700}
              aria-valuenow={detailsWidth}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  resize(detailsWidth + (e.key === "ArrowLeft" ? 20 : -20));
                }
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  resize(
                    e.currentTarget.parentElement.getBoundingClientRect()
                      .right - e.clientX,
                  );
              }}
            />
            <div className="trace-details-heading">
              <div>
                <h2>Response trace</h2>
                <p title={current.query}>{current.query}</p>
              </div>
              <button
                className="trace-mode"
                onClick={() =>
                  setDetailsMode(
                    detailsMode === "docked" ? "overlay" : "docked",
                  )
                }
              >
                {detailsMode === "docked" ? "Overlay" : "Dock"}
              </button>
              <button
                aria-label="Close response trace"
                onClick={() => select(current.id)}
              >
                <IconX />
              </button>
            </div>
            <Inspect e={current} />
          </div>
        )}
      </div>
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
    [selected, setSelected] = useState(),
    [details, setDetails] = useState(false),
    [linkedEvent, setLinkedEvent] = useState(null),
    [thread, start] = useState(""),
    [text, write] = useState(""),
    [menu, toggle] = useState(false),
    [notice, notify] = useState("");
  const allowed = (p, d) =>
    p === "Overview"
      ? d.permissions.some((x) => ["reports", "traces"].includes(x))
      : p === "Settings"
        ? d.role === "admin"
        : p === "Apps" || d.permissions.includes(p.toLowerCase());
  const syncRoute = (d) => {
    const parts = location.hash.slice(2).split("/");
    const requested = Object.keys(nav).find(
      (p) => p.toLowerCase() === parts[0],
    );
    const fallback = Object.keys(nav).find((p) => allowed(p, d));
    const p = requested && allowed(requested, d) ? requested : fallback;
    if (!requested || !allowed(requested, d))
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#/" + p.toLowerCase(),
      );
    setPage(p);
    setSelected(
      p === "Traces" && parts[1] && /^\d+$/.test(parts[1])
        ? parts[1]
        : undefined,
    );
    setDetails(
      p === "Traces" && /^\d+$/.test(parts[1] || "") && parts[2] === "details",
    );
  };
  const go = (p, s = "") => {
    const hash = "#/" + p.toLowerCase() + (p === "Knowledge" ? "/" : "");
    if (location.hash !== hash) location.hash = hash;
    setPage(p);
    setSelected(undefined);
    setDetails(false);
    search("");
    limit(s);
    toggle(false);
    fail("");
    notify("");
  };
  const select = (id, showDetails = false) => {
    const hash =
      "#/traces" +
      (id != null
        ? "/" + encodeURIComponent(id) + (showDetails ? "/details" : "")
        : "");
    if (location.hash !== hash) location.hash = hash;
    setSelected(id == null ? undefined : String(id));
    setDetails(id != null && showDetails);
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
      if (path === "documents") {
        try {
          body.metadata = JSON.parse(body.metadata || "{}");
        } catch {
          throw Error("Enter metadata as a JSON object");
        }
      }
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
      if (path === "documents" && result.indexed === false)
        notify("Page excluded by import filters");
      if (path === "documents" && result.indexed === true) {
        const group = data.knowledgeGroups.find(
          (x) => x.source === body.source,
        );
        if (body.folder || group)
          location.hash = "#/knowledge/" + (body.folder || group.slug);
      }
      if (path === "sync")
        notify(
          result.count +
            (result.count === 1 ? " page" : " pages") +
            " indexed" +
            (result.removed ? " · " + result.removed + " removed" : "") +
            (result.errors?.length ? " · See history for errors" : ""),
        );
      if (path === "tokens") open("Access token", "copy", result);
      else show(null);
      const d = await api("state");
      set(d);
      if (!page) syncRoute(d);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (sessionStorage.token) run();
  }, []);
  useEffect(() => {
    if (!data) return;
    const change = () => {
      fail("");
      syncRoute(data);
    };
    syncRoute(data);
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [data]);
  useEffect(() => {
    setLinkedEvent(null);
    if (
      !data ||
      page !== "Traces" ||
      !selected ||
      data.events.some((e) => String(e.id) === String(selected))
    )
      return;
    let active = true;
    api("trace", { id: selected })
      .then((event) => {
        if (active) setLinkedEvent(event);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [data, page, selected]);
  if (!data)
    return <Gate busy={busy} login={(v) => run("login", v)} error={error} />;
  const { role, email } = data;
  const extra =
    linkedEvent && String(linkedEvent.id) === String(selected)
      ? linkedEvent
      : null;
  const events =
    extra && !data.events.some((e) => String(e.id) === String(extra.id))
      ? [...data.events, extra]
      : data.events;
  const can = (k) => data.permissions.includes(k),
    audit = can("traces");
  const visible = Object.keys(nav).filter((p) => allowed(p, data));
  const match = (x) => x.toLowerCase().includes(filter.toLowerCase());
  const log = events.filter(
    (e) =>
      match([e.actor, e.query, e.app, e.answer].join(" ")) &&
      (!status || e.status === status),
  );
  const view = (e) => {
    if (!audit) return;
    search("");
    limit("");
    toggle(false);
    fail("");
    notify("");
    setPage("Traces");
    select(e.id, true);
  };
  const current =
    events.find((e) => String(e.id) === String(selected)) || extra;
  const action = {
    Knowledge: ["Import Markdown", "documents"],
    Governance: ["New rule", "rules"],
    Members: ["Add member", "members"],
    Apps: can("apps") ? ["Create app", "install"] : null,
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
                    Settings:
                      "Manage chat providers and choose the default model.",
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
            ) : can("chat") ? (
              <Button onClick={() => go("Chat")}>
                <IconMessages />
                Ask Deskbook
              </Button>
            ) : null}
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
          {page === "Governance" && (
            <Rules data={data} remove={remove} open={open} />
          )}
          {page === "Knowledge" && can("knowledge") && (
            <Knowledge
              {...{ api, data, open }}
              reload={async () => set(await api("state"))}
            />
          )}
          {page === "Members" && <Members data={data} open={open} />}
          {page === "Traces" && (
            <Inbox
              {...{
                events,
                log,
                current,
                selected,
                details,
                select,
                filter,
                search,
                status,
                limit,
              }}
            />
          )}
          {page === "Settings" && role === "admin" && (
            <>
              <h2>Chat models</h2>
              <Apps models {...{ data, open, run, busy }} />
            </>
          )}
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
          {page === "Apps" && <Apps {...{ data, open, run, busy }} />}
          {page === "Apps" &&
            !data.permissions.length &&
            !data.available.length && (
              <div className="panel">
                No apps or permissions assigned. Contact your workspace
                administrator.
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
        <DialogContent className="editor max-h-[90dvh] overflow-y-auto">
          <DialogTitle>{modal?.title}</DialogTitle>
          <DialogDescription className="sr-only">
            Workspace {data.org}
          </DialogDescription>
          {modal &&
            !["copy", "documents", "remove-document"].includes(settings) && (
              <Editor {...{ data, api, modal, run, busy, error }} />
            )}
          {modal &&
            ["copy", "documents", "remove-document"].includes(settings) && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(settings, { ...form(e), id: modal.item?.id });
                }}
              >
                {settings === "documents" && (
                  <DocumentForm item={modal.item} data={data} />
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
