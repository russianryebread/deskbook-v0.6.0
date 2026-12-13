import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const base = (process.env.DESK_TEST_URL || "http://127.0.0.1:8000").replace(
  /\/$/,
  "",
);
const passwords = [
  ...readFileSync("LOGIN.md", "utf8").matchAll(/- password: (.+)/g),
].map((m) => m[1].trim());
async function api(path, body, token = "", expected = 200) {
  const response = await fetch(`${base}/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  assert.equal(response.status, expected, `${path}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const login = (i) =>
  api("login", {
    org: "demo",
    email: `${i ? "user" : "admin"}@example.com`,
    password: passwords[i],
  });
const rpc = (token, method, params = {}) =>
  api("mcp", { jsonrpc: "2.0", id: 1, method, params }, token);
const call = (token, name, args = {}) =>
  rpc(token, "tools/call", { name, arguments: args });
const value = (response) => {
  assert(!response.error, JSON.stringify(response.error));
  assert(!response.result.isError, JSON.stringify(response.result));
  return JSON.parse(response.result.content[0].text);
};
const tokens = [];
try {
  const admin = (await login(0)).token;
  tokens.push(admin);
  const user = (await login(1)).token;
  tokens.push(user);
  const ordinary = (await api("tokens", { app: "MCP" }, admin)).token;
  tokens.push(ordinary);
  await api("tokens", { app: "MCP", admin: true }, user, 403);
  const privileged = (await api("tokens", { app: "MCP", admin: true }, admin))
    .token;
  tokens.push(privileged);

  const names = async (token) =>
    (await rpc(token, "tools/list")).result.tools
      .map((tool) => tool.name)
      .sort();
  assert.deepEqual(await names(ordinary), ["ask"]);
  assert.deepEqual(await names(privileged), [
    "admin_publish_rule",
    "admin_rules",
    "admin_simulate",
    "admin_traces",
  ]);
  assert((await call(ordinary, "admin_rules")).error);
  assert((await call(privileged, "ask", { query: "PTO" })).error);
  await api("state", null, privileged, 403);

  const traces = value(await call(privileged, "admin_traces"));
  assert(Array.isArray(traces));
  assert(traces.length > 0);
  const trace = value(
    await call(privileged, "admin_traces", { id: traces[0].id }),
  );
  assert.equal(trace.id, traces[0].id);
  assert(Array.isArray(trace.steps));
  const uiTrace = await api("trace", { id: trace.id }, admin);
  assert.equal(uiTrace.id, trace.id);
  await api("trace", { id: trace.id }, user, 403);
  const simulation = value(
    await call(privileged, "admin_simulate", {
      email: "user@example.com",
      app: "MCP",
      query: "PTO",
    }),
  );
  assert(Array.isArray(simulation.steps));
  assert(Array.isArray(simulation.sources));
  assert(
    simulation.sources.length > 0,
    "PTO should have a permitted source before the draft",
  );
  const restricted = value(
    await call(privileged, "admin_simulate", {
      email: "user@example.com",
      app: "MCP",
      query: "PTO",
      draft: {
        name: "Preview deny",
        role: "employee",
        source: "*",
        app: "*",
        effect: "deny",
      },
    }),
  );
  assert.equal(restricted.sources.length, 0);
  assert(restricted.steps.some((step) => step.reason === "Explicit denial"));
  const rules = value(await call(privileged, "admin_rules"));
  assert.equal(typeof rules.version, "number");
  assert(Array.isArray(rules.rules));
  const stale = await call(privileged, "admin_publish_rule", {
    version: Number.MAX_SAFE_INTEGER,
    id: Number.MAX_SAFE_INTEGER,
    name: "Stale test",
    role: "*",
    source: "*",
    app: "*",
    effect: "deny",
  });
  assert.equal(stale.result?.isError, true, JSON.stringify(stale));
  assert.match(
    stale.result.content[0].text,
    /Policies changed\. Refresh before publishing\./,
  );
} finally {
  for (const token of tokens.reverse()) await api("logout", {}, token);
}
console.log("Admin MCP tests passed");
