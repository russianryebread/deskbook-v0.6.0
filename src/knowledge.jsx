import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  IconFolder,
  IconFolderOpen,
  IconFolderPlus,
  IconFileText,
  IconChevronRight,
  IconChevronDown,
  IconTags,
  IconEdit,
  IconCopy,
  IconTrash,
  IconFolderShare,
  IconPlug,
  IconX,
} from "@tabler/icons-react";
const itemCount = (n) => n + (n === 1 ? " item" : " items");
const link = (slug) => "#/knowledge/" + (slug || "");
const path = () => location.hash.split("/")[2] || "";
const snapText =
  "This copy is independent. Future changes or syncs to the original won’t update it.";
function Tool({ label, icon: Icon, ...p }) {
  return (
    <Button size="sm" variant="outline" {...p}>
      <Icon />
      {label}
    </Button>
  );
}
export function Knowledge({ data, open, api, reload }) {
  const groups = data.knowledgeGroups;
  const by = Object.fromEntries(groups.map((g) => [g.slug, g]));
  const [slug, choose] = useState(path),
    [expanded, expand] = useState([]),
    [sel, select] = useState([]),
    [q, search] = useState(""),
    [modal, show] = useState(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [target, hover] = useState(null),
    [message, notice] = useState("");
  const drag = useRef(null),
    anchor = useRef(0);
  const current = by[slug],
    folder = current?.slug || "";
  const chain = current ? [...current.ancestors].reverse().concat(folder) : [];
  const pages = data.docs.map((d) => ({
    ...d,
    key: "p" + d.id,
    name: d.title,
    managed: !!by[d.folder]?.managed,
  }));
  const folders = groups.map((g) => ({ ...g, key: "f" + g.slug }));
  const rows = [...folders, ...pages].filter((x) =>
    q
      ? [x.name, x.category, x.source, x.body, ...(x.tags || [])]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())
      : (x.folder || x.parent || "") === folder,
  );
  const items = rows.filter((x) => sel.includes(x.key));
  const usesApp = items.some((x) => x.managed);
  const navigate = () => {
    choose(path());
    search("");
    select([]);
    notice("");
    fail("");
  };
  useEffect(() => {
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    expand((prev) => [...new Set([...prev, ...chain])]);
  }, [folder]);
  const visit = (slug) => {
    location.hash = link(slug);
    navigate();
  };
  const dialog = (op, chosen = [], dest = "") => {
    fail("");
    const snapshot =
      chosen.some((x) => x.managed) && ["duplicate", "transfer"].includes(op);
    const first = chosen[0];
    show({
      op,
      snapshot,
      chosen,
      dest,
      name: op === "rename" ? first.name : "",
      tags: first?.tags?.join(", ") || "",
      category: first?.category || "",
    });
  };
  const payload = (chosen) => ({
    pages: chosen.filter((x) => x.id).map((x) => x.id),
    folders: chosen.filter((x) => x.slug).map((x) => x.slug),
  });
  async function execute(body, settings = false) {
    wait(true);
    fail("");
    try {
      const r = await api(settings ? "knowledge-group" : "organize", body);
      await reload();
      select([]);
      show(null);
      notice(
        settings
          ? "Group details saved"
          : r.copied
            ? "Independent snapshot created"
            : r.moved
              ? "Moved to " + (by[body.target]?.name || "Knowledge")
              : "Changes saved",
      );
      if (r.slug) expand((prev) => [...prev, folder]);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const start = (e, x) => {
    const chosen = sel.includes(x.key) ? items : [x];
    drag.current = chosen;
    select(chosen.map((y) => y.key));
    e.dataTransfer.setData("text/plain", chosen.map((y) => y.name).join(", "));
    e.dataTransfer.effectAllowed = "copyMove";
  };
  const end = () => {
    drag.current = null;
    hover(null);
  };
  const dropProps = (g) => {
    const dest = g?.slug || "";
    const valid = () =>
      drag.current &&
      !g?.managed &&
      !drag.current.some((x) =>
        x.id ? !dest : x.slug === dest || g?.ancestors.includes(x.slug),
      );
    return {
      "data-drop": dest || "root",
      onDragOver: (e) => {
        e.stopPropagation();
        if (!drag.current) return;
        e.preventDefault();
        hover(dest);
        e.dataTransfer.dropEffect = valid()
          ? drag.current.some((x) => x.managed)
            ? "copy"
            : "move"
          : "none";
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) hover(null);
      },
      onDrop: (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!valid()) {
          end();
          return;
        }
        const chosen = drag.current;
        end();
        if (chosen.some((x) => x.managed)) dialog("transfer", chosen, dest);
        else
          execute({ ...payload(chosen), operation: "transfer", target: dest });
      },
      "data-over": target === dest ? (valid() ? "yes" : "no") : undefined,
    };
  };
  const children = (g) => groups.filter((x) => x.parent === g.slug);
  const tree = (g) => {
    const active = expanded.includes(g.slug),
      kids = children(g);
    return (
      <React.Fragment key={g.slug}>
        <div
          className={"folder-node " + (folder === g.slug ? "picked" : "")}
          {...dropProps(g)}
        >
          {kids.length ? (
            <button
              aria-label={(active ? "Collapse " : "Expand ") + g.name}
              onClick={() =>
                expand(
                  active
                    ? expanded.filter((x) => x !== g.slug)
                    : [...expanded, g.slug],
                )
              }
            >
              {active ? <IconChevronDown /> : <IconChevronRight />}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <button className="line min-w-0 grow" onClick={() => visit(g.slug)}>
            {g.managed ? (
              <IconPlug />
            ) : active ? (
              <IconFolderOpen />
            ) : (
              <IconFolder />
            )}
            <span className="truncate">{g.name}</span>
          </button>
        </div>
        {active && kids.length > 0 && (
          <div className="pl-3">{kids.map(tree)}</div>
        )}
      </React.Fragment>
    );
  };
  const toggle = (x, i, e) => {
    if (e.shiftKey)
      select(
        rows
          .slice(Math.min(anchor.current, i), Math.max(anchor.current, i) + 1)
          .map((r) => r.key),
      );
    else {
      anchor.current = i;
      select(
        sel.includes(x.key) ? sel.filter((k) => k !== x.key) : [...sel, x.key],
      );
    }
  };
  const openRow = (x) =>
    x.slug
      ? visit(x.slug)
      : x.provenance?.length
        ? dialog("view", [x])
        : open("Edit document", "documents", x);
  const manual = groups.filter(
    (g) =>
      !g.managed &&
      !modal?.chosen.some(
        (x) => x.slug === g.slug || g.ancestors.includes(x.slug),
      ),
  );
  const m = modal,
    f = m?.chosen[0];
  const patch = (fields) => show({ ...m, ...fields });
  const heading =
    m &&
    (m.snapshot
      ? "Copy snapshot"
      : {
          create: "New group",
          rename: "Rename",
          transfer: "Move to group",
          duplicate: "Duplicate",
          delete: "Delete selection",
          settings: "Group details",
          view: f?.title,
        }[m.op]);
  return (
    <>
      <div className="line flex-wrap">
        <Tool
          label="New group"
          icon={IconFolderPlus}
          onClick={() => dialog("create", [], current?.managed ? "" : folder)}
        />
        {current && (
          <Tool
            label="Group details"
            icon={IconTags}
            onClick={() => dialog("settings", [current])}
          />
        )}
        <Input
          className="ml-auto max-w-xs"
          type="search"
          placeholder="Search all groups and pages"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            select([]);
          }}
        />
      </div>
      {!m && error && <strong role="alert">{error}</strong>}
      {message && <p role="status">{message}</p>}
      <div className="explorer">
        <section className="directory">
          <button
            className={"folder-node w-full " + (!folder ? "picked" : "")}
            {...dropProps(null)}
            onClick={() => visit("")}
          >
            <IconFolderOpen />
            All groups
          </button>
          {[false, true].map((managed) => (
            <div key={String(managed)}>
              <small>{managed ? "App groups" : "Manual groups"}</small>
              {groups
                .filter((g) => !!g.managed === managed && !g.parent)
                .map(tree)}
            </div>
          ))}
        </section>
        <section className="files">
          <div className="crumbs">
            <button onClick={() => visit("")}>Knowledge</button>
            {chain.map((k) => (
              <React.Fragment key={k}>
                <IconChevronRight />
                <button {...dropProps(by[k])} onClick={() => visit(k)}>
                  {by[k].name}
                </button>
              </React.Fragment>
            ))}
            {q && <span> / Search results</span>}
          </div>
          {current && !q && (
            <div className="line flex-wrap px-4 py-2">
              <Badge variant="secondary">
                {current.managed ? "App-managed" : "Manual"}
              </Badge>
              {current.category && <b>{current.category}</b>}
              {current.tags.map((t) => (
                <Badge key={t} variant="outline">
                  #{t}
                </Badge>
              ))}
              <p>/{folder}</p>
            </div>
          )}
          {items.length > 0 && (
            <div className="selection line flex-wrap">
              <b>{items.length} selected</b>
              {items.length === 1 && items[0].slug && (
                <Tool
                  icon={IconTags}
                  label="Details"
                  onClick={() => dialog("settings", items)}
                />
              )}
              {items.length === 1 && !usesApp && (
                <Tool
                  label="Rename"
                  icon={IconEdit}
                  onClick={() => dialog("rename", items)}
                />
              )}
              <Tool
                label={usesApp ? "Copy snapshot" : "Move"}
                icon={IconFolderShare}
                onClick={() => dialog("transfer", items)}
              />
              {!usesApp && (
                <>
                  <Tool
                    label="Duplicate"
                    icon={IconCopy}
                    onClick={() => dialog("duplicate", items)}
                  />
                  <Tool
                    label="Delete"
                    icon={IconTrash}
                    onClick={() => dialog("delete", items)}
                  />
                </>
              )}
              <Button
                aria-label="Clear selection"
                variant="ghost"
                size="icon"
                onClick={() => select([])}
              >
                <IconX />
              </Button>
            </div>
          )}
          <div className="file-row columns">
            <input
              aria-label="Select all"
              type="checkbox"
              checked={rows.length > 0 && items.length === rows.length}
              onChange={(e) =>
                select(e.target.checked ? rows.map((x) => x.key) : [])
              }
            />
            <b>Name</b>
            <span>Kind</span>
          </div>
          {rows.map((x, i) => (
            <div
              key={x.key}
              className={"file-row " + (sel.includes(x.key) ? "picked" : "")}
              data-entry={x.name}
              draggable
              onDragStart={(e) => start(e, x)}
              onDragEnd={end}
              {...(x.slug ? dropProps(x) : {})}
              onClick={(e) => toggle(x, i, e)}
            >
              <input
                type="checkbox"
                aria-label={"Select " + x.name}
                checked={sel.includes(x.key)}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => toggle(x, i, e.nativeEvent)}
              />
              <button
                className="line grow min-w-0 text-left"
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.metaKey || e.ctrlKey || e.shiftKey) toggle(x, i, e);
                  else openRow(x);
                }}
              >
                {x.slug ? (
                  <IconFolder className="text-primary" />
                ) : (
                  <IconFileText />
                )}
                <div className="min-w-0">
                  <b className="truncate block">{x.name}</b>
                  <p className="truncate">
                    {x.slug
                      ? [
                          x.category,
                          ...x.tags.map((t) => "#" + t),
                          itemCount(
                            children(x).length +
                              pages.filter((d) => d.folder === x.slug).length,
                          ),
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : [x.source, x.scope].join(" · ")}
                  </p>
                </div>
              </button>
              <span>
                {x.slug
                  ? x.managed
                    ? "App group"
                    : "Group"
                  : x.provenance?.length
                    ? "Snapshot"
                    : "Page"}
              </span>
            </div>
          ))}
          {!rows.length && (
            <p className="p-5">
              {q
                ? "No matches."
                : current?.managed
                  ? "No pages yet. Import or sync this app from Apps."
                  : "Empty group. Drag items here or add a nested group."}
            </p>
          )}
        </section>
      </div>
      <Dialog
        open={!!m}
        onOpenChange={(v) => {
          if (!v) {
            show(null);
            fail("");
          }
        }}
      >
        <DialogContent className="editor max-h-[90vh] overflow-y-auto">
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>
            {m?.snapshot
              ? snapText
              : m?.op === "delete"
                ? "Selected groups, their descendants and pages will be deleted."
                : m?.op === "settings"
                  ? "Tags and category can change which policies match these pages."
                  : m?.op === "view"
                    ? "Independent snapshot · " + f.source
                    : "Knowledge · " + (current?.name || "All groups")}
          </DialogDescription>
          {m &&
            (m.op === "view" ? (
              <>
                <p>
                  Original · {f.provenance[0].title} · {f.scope}
                </p>
                <div className="whitespace-pre-wrap">{f.body}</div>
              </>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (m.op === "settings")
                    execute(
                      {
                        slug: f.slug,
                        category: m.category,
                        tags: m.tags.split(","),
                      },
                      true,
                    );
                  else
                    execute({
                      operation: m.op,
                      target: m.dest,
                      name: m.name,
                      ...payload(m.chosen),
                      snapshot: m.snapshot,
                    });
                }}
              >
                {["create", "rename"].includes(m.op) && (
                  <label>
                    Name
                    <Input
                      required
                      value={m.name}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  </label>
                )}
                {["create", "transfer"].includes(m.op) && (
                  <label>
                    Destination
                    <select
                      required={m.chosen.some((x) => x.id)}
                      value={m.dest}
                      onChange={(e) => patch({ dest: e.target.value })}
                    >
                      <option value="">
                        {m.chosen.some((x) => x.id)
                          ? "Choose a manual group"
                          : "Top level"}
                      </option>
                      {manual.map((g) => (
                        <option key={g.slug} value={g.slug}>
                          {[...g.ancestors]
                            .reverse()
                            .map((k) => by[k]?.name + " / ")}
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {m.op === "settings" && (
                  <>
                    <b>{f.name}</b>
                    <label>
                      Category
                      <Input
                        value={m.category}
                        onChange={(e) => patch({ category: e.target.value })}
                      />
                    </label>
                    <label>
                      Tags (comma separated)
                      <Input
                        value={m.tags}
                        onChange={(e) => patch({ tags: e.target.value })}
                      />
                    </label>
                  </>
                )}
                {m.chosen.length > 0 && m.op !== "settings" && (
                  <p>{m.chosen.map((x) => x.name).join(", ")}</p>
                )}
                {m.snapshot && m.chosen.some((x) => !x.managed) && (
                  <p>Manual items in this selection will move.</p>
                )}
                {error && <strong role="alert">{error}</strong>}
                <Button
                  disabled={busy}
                  type="submit"
                  variant={m.op === "delete" ? "destructive" : "default"}
                >
                  {m.snapshot
                    ? "Copy snapshot"
                    : {
                        create: "Create group",
                        rename: "Rename",
                        transfer: "Move",
                        duplicate: "Duplicate",
                        delete: "Delete",
                        settings: "Save details",
                      }[m.op]}
                </Button>
              </form>
            ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
