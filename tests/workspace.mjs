import { createServer } from "node:http";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const host = "http://127.0.0.1:8137/api/";
const root = "http://127.0.0.1:8138";
const stamp = Date.now();
const password = readFileSync("LOGIN.md", "utf8")
  .match(/- password: (.+)/)[1]
  .trim();
let admin;
async function api(path, body, token = admin, expected = 200) {
  const res = await fetch(host + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  assert.equal(res.status, expected, path + ": " + raw.slice(0, 130));
  return JSON.parse(raw);
}
const fixture = createServer(async (req, res) => {
  if (req.url.startsWith("/docs")) {
    res.end(
      req.url === "/docs"
        ? "<p>Orchards</p><a href='/docs/page'>More</a><a href='/docs/skip'>Skip</a>"
        : "<p>Harvest</p>",
    );
    return;
  }
  let s = "";
  for await (const chunk of req) s += chunk;
  if (req.url === "/anthropic") {
    assert.equal(req.headers["x-api-key"], "test-secret");
    assert(JSON.parse(s).system);
    res.end(JSON.stringify({ content: [{ text: "Sample response" }] }));
  } else {
    assert.equal(req.headers.authorization, "Bearer test-secret");
    assert(JSON.parse(s).messages[0].role === "system");
    res.end(
      JSON.stringify({
        choices: [{ message: { content: "Sample response" } }],
      }),
    );
  }
});
fixture.listen(8138, "127.0.0.1");
try {
  admin = (
    await api("login", { org: "demo", email: "admin@example.com", password })
  ).token;
  const email = "test" + stamp + "@example.com";
  const role = "Partner" + stamp,
    group = "Field" + stamp;
  await api("directory", { kind: "role", name: role, permissions: [] });
  await api("directory", { kind: "group", name: group });
  const profile = {
    name: "Test member",
    email,
    role,
    groups: [group],
    password,
  };
  await api("members", profile);
  const sign = async () =>
    (await api("login", { org: "demo", email, password })).token;
  const user = await sign();
  await api("query", { query: "PTO" }, user, 403);
  await api("directory", { kind: "role", name: role, permissions: ["apps"] });
  const privateModel = await api("install", {
    kind: "model",
    name: "Private" + stamp,
    template: "OpenRouter",
    model: "test",
    temperature: 0.5,
    topP: 1,
    context: 4,
    tokens: 512,
    active: false,
  });
  const restricted = await api("state", null, user);
  assert(!restricted.installs.some((i) => i.kind === "model"));
  assert(!restricted.model);
  for (const action of [
    "default",
    "pause",
    "install",
    "test-install",
    "openrouter-models",
  ]) {
    await api(action, privateModel, user, 403);
  }
  await api("install", { kind: "model" }, user, 403);

  await api("directory", {
    kind: "role",
    name: role,
    permissions: ["chat", "internal"],
  });
  const title = "Fixture" + stamp;
  await api("documents", {
    source: "Markdown",
    title,
    body: "Orchards",
    metadata: { region: "west" },
    scope: "internal",
  });
  const rule = {
    role,
    app: "Deskbook",
    source: "Markdown",
    name: title,
    effect: "allow",
    when: {
      op: "AND",
      terms: [
        { field: "metadata", key: "region", value: "west" },
        { field: "group", value: group },
      ],
    },
    children: [{ effect: "allow", when: { field: "member", value: email } }],
  };
  const sim = await api("simulate", {
    email,
    query: title,
    app: "Deskbook",
    draft: rule,
  });
  assert(sim.sources.includes(title));
  assert.equal((await api("query", { query: title }, user)).sources.length, 0);
  await api("rules", rule);
  let state = await api("state");
  const id = state.rules.find((x) => x.name === title).id;
  await api("rules", { ...rule, id, effect: "deny" });
  assert.equal((await api("query", { query: title }, user)).sources.length, 0);
  await api("rollback", { id: state.versions[0].id });
  assert((await api("query", { query: title }, user)).sources.includes(title));
  await api("members", {
    ...profile,
    edit: true,
    name: "Updated",
    password: "",
  });
  await api("state", null, user, 401);
  const fresh = await sign();
  await api("revoke", { email });
  await api("state", null, fresh, 401);
  await api("suspend", { email, suspended: true });
  await api("login", { org: "demo", email, password }, admin, 401);
  await api("remove-member", { email });
  await api("remove-rule", { id });
  await api("remove-document", {
    id: state.docs.find((d) => d.title === title).id,
  });
  for (const [kind, name] of [
    ["role", role],
    ["group", group],
  ])
    await api("remove-entry", { kind, name });
  const site = {
    name: "Site " + stamp,
    kind: "ingestion",
    template: "Website",
    roles: ["admin"],
    policies: [],
    url: root + "/docs",
    pages: 5,
    links: 3,
    depth: 1,
    exclude: "*/skip",
    hours: 24,
    active: true,
  };
  const installation = await api("install", site);
  assert.equal((await api("sync", installation)).count, 2);
  assert(
    (await api("state")).installs.find((i) => i.id === installation.id).next,
  );
  await api("install", { ...site, ...installation, exclude: "*/skip\n*/page" });
  assert.equal((await api("sync", installation)).removed, 1);
  await api("pause", installation);
  await api("sync", installation, admin, 409);
  const custom = await api("install", {
    kind: "interface",
    template: "Custom",
    roles: ["admin"],
    name: "API " + stamp,
    policies: [id],
    active: true,
  });
  const t = (await api("tokens", { app: "API " + stamp })).token;
  assert.equal((await api("query", { query: "PTO" }, t)).sources.length, 0);
  await api("pause", custom);
  await api("query", { query: "PTO" }, t, 401);
  for (const template of ["Anthropic", "OpenAI"]) {
    const model = {
      kind: "model",
      name: template + stamp,
      template,
      url: root + "/" + template.toLowerCase(),
      key: "test-secret",
      model: "fixture",
      context: 2,
      tokens: 123,
      temperature: 0.2,
      topP: 1,
      active: true,
    };
    await api("test-install", model);
    const saved = await api("install", model);
    await api("default", saved);
    assert.equal(
      (await api("query", { query: "PTO" })).answer,
      "Sample response",
    );
    assert(!JSON.stringify(await api("state")).includes("test-secret"));
    await api("pause", saved);
  }
  console.log("Workspace integration checks passed");
} finally {
  fixture.close();
}
