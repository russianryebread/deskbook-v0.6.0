import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const stamp = Date.now(),
  root = "http://127.0.0.1:8138";
let page = "Original",
  token;
const fixture = createServer((req, res) =>
  res.end(
    `<title>Annual policy</title><div class="secret">Drop this</div><h2>Remove</h2><p>Hidden section</p><h2>Summary</h2><p>${page} policy${stamp} support@example.com</p>`,
  ),
);
fixture.listen(8138, "127.0.0.1");
async function api(path, v, status = 200) {
  const r = await fetch("http://127.0.0.1:8137/api/" + path, {
    method: v ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: v ? JSON.stringify(v) : undefined,
  });
  const text = await r.text();
  assert.equal(r.status, status, path + " " + text.slice(0, 130));
  return JSON.parse(text);
}
try {
  token = (
    await api("login", {
      org: "demo",
      email: "admin@example.com",
      password: readFileSync("LOGIN.md", "utf8")
        .match(/- password: (.+)/)[1]
        .trim(),
    })
  ).token;
  const name = "Portal " + stamp,
    slug = "portal-" + stamp;
  const config = {
    kind: "ingestion",
    template: "Website",
    name,
    active: true,
    url: root,
    roles: ["admin"],
    policies: [],
    hours: 24,
    pages: 2,
    links: 2,
    depth: 1,
    filters: [
      { type: "class", pattern: "secret" },
      { type: "heading", pattern: "Remove", section: true },
      { type: "email" },
    ],
  };
  const site = await api("install", config);
  const folder = (v, status) => api("organize", v, status);
  const create = async (name, target = "") =>
    (await folder({ operation: "create", name, target })).slug;
  const top = await create("Library " + stamp),
    child = await create("Team", top),
    leaf = await create("Reports", child);
  await folder({ operation: "create", name: "No", target: slug }, 422);
  await folder({ operation: "transfer", folders: [top], target: leaf }, 422);
  await api("knowledge-group", {
    slug: top,
    category: "HR",
    tags: ["benefits", "internal"],
  });
  await api("sync", site);
  const state = await api("state");
  const original = state.docs.find((d) => d.folder === slug);
  assert(original);
  assert.equal(
    original.body,
    "## Summary\nOriginal policy" + stamp + " [email]",
  );
  await api("documents", {
    source: "Markdown",
    folder: leaf,
    body: "Manual",
    title: "Manual " + stamp,
    scope: "internal",
  });
  await api(
    "documents",
    {
      source: "Markdown",
      folder: slug,
      body: "Manual",
      title: "Prohibited " + stamp,
      scope: "internal",
    },
    403,
  );
  assert(
    (await api("state")).docs.some(
      (d) => d.folder === leaf && d.title === "Manual " + stamp,
    ),
  );
  const transfer = {
    operation: "transfer",
    pages: [original.id],
    target: leaf,
  };
  await folder(transfer, 409);
  await folder({ ...transfer, target: slug, snapshot: true }, 422);
  await folder({ ...transfer, target: "website", snapshot: true }, 422);
  await folder({ ...transfer, snapshot: true });
  const copy = (await api("state")).docs.find(
    (d) => d.folder === leaf && d.source === name,
  );
  assert.equal(copy.body, original.body);
  assert.equal(copy.provenance[0].id, original.id);
  await folder({ operation: "transfer", pages: [copy.id], target: slug }, 422);
  await folder({ operation: "transfer", pages: [copy.id], target: child });
  await folder({ operation: "rename", pages: [copy.id], name: "Snapshot" });
  const sim = async (email, draft) =>
    api("simulate", { query: "policy" + stamp, email, app: "Deskbook", draft });
  const allow = {
    name: "Check",
    role: "employee",
    effect: "allow",
    app: "*",
    source: "*",
    when: { field: "knowledge", value: top },
  };
  let test = await sim("user@example.com", allow);
  assert.equal(
    test.steps.find((s) => s.document === copy.id).reason,
    "Snapshot source restricted",
  );
  test = await sim("admin@example.com", {
    ...allow,
    role: "admin",
    effect: "deny",
  });
  assert.equal(
    test.steps.find((s) => s.document === copy.id).reason,
    "Explicit denial",
  );
  await api("knowledge-group", { slug, category: "Legal", tags: ["east"] });
  for (const [field, value] of [
    ["category", "Legal"],
    ["tag", "east"],
  ]) {
    test = await sim("admin@example.com", {
      ...allow,
      role: "admin",
      effect: "deny",
      when: { field, value },
    });
    assert.equal(
      test.steps.find((s) => s.document === original.id).reason,
      "Explicit denial",
    );
    assert.equal(
      test.steps.find((s) => s.document === copy.id).reason,
      "Snapshot source restricted",
    );
  }
  page = "Revised";
  await api("sync", site);
  let docs = (await api("state")).docs;
  assert(docs.find((d) => d.id === original.id).body.includes("Revised"));
  assert.equal(docs.find((d) => d.id === copy.id).body, original.body);
  await api("install", {
    ...config,
    ...site,
    filters: [
      ...config.filters,
      { type: "page", field: "title", pattern: "Annual" },
    ],
  });
  assert((await api("state")).docs.some((d) => d.id === original.id));
  await api("sync", site);
  docs = (await api("state")).docs;
  assert(!docs.some((d) => d.id === original.id));
  assert(docs.some((d) => d.id === copy.id));
  await api("pause", site);
  await folder({ operation: "duplicate", folders: [top] });
  await folder({ operation: "delete", folders: [top] });
  assert(!(await api("state")).docs.some((d) => d.id === copy.id));
  const upload = {
    name: "Markdown " + stamp,
    kind: "ingestion",
    template: "Markdown",
    active: true,
    roles: ["admin"],
    policies: [],
    filters: [{ type: "replace", pattern: "Blue", replacement: "Red" }],
  };
  const installed = await api("install", upload);
  const key = (await api("tokens", { app: upload.name })).token;
  const admin = token;
  token = key;
  await api("documents", { title: "One", body: "Blue" });
  token = admin;
  assert(
    (await api("state")).docs.some(
      (d) => d.source === upload.name && d.body === "Red",
    ),
  );
  await api("install", {
    ...upload,
    ...installed,
    filters: [{ type: "page", field: "title", pattern: "One" }],
  });
  await api("documents", {
    title: "Two",
    body: "Blue",
    scope: "internal",
    source: upload.name,
  });
  assert(
    !(await api("state")).docs.some(
      (d) => d.source === upload.name && d.title === "One",
    ),
  );
  console.log("Groups, ancestry, snapshots, filters and resync passed");
} finally {
  fixture.close();
}
