import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const passwords = [
  ...readFileSync("LOGIN.md", "utf8").matchAll(/- password: (.+)/g),
].map((m) => m[1].trim());
async function api(path, body, token = "", expected = 200) {
  const response = await fetch("http://127.0.0.1:8000/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: "Bearer " + token,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (response.status !== expected)
    throw Error(path + " " + response.status + " " + text.slice(0, 160));
  return JSON.parse(text);
}
const login = (i) =>
  api("login", {
    org: "demo",
    email: (i ? "user" : "admin") + "@example.com",
    password: passwords[i],
  });
const { token } = await login(0);
const user = (await login(1)).token;
const admin = await api("state", null, token);
assert(admin.docs.length >= 5);
assert(!(await api("state", null, user)).docs);
await api("documents", {}, user, 403);
assert.equal((await api("query", { query: "PTO" }, user)).status, "Answered");
assert.equal(
  (await api("public/chat", { org: "demo", query: "Look up order DB-2048" }))
    .status,
  "No matches",
);
assert.equal(
  (await api("public/chat", { org: "another", query: "warranty" })).status,
  "No matches",
);
const key = (await api("tokens", { app: "MCP" }, user)).token;
const mcp = await api(
  "mcp",
  {
    id: 1,
    method: "tools/call",
    params: { name: "ask", arguments: { query: "PTO" } },
  },
  key,
);
assert.match(mcp.result.content[0].text, /20 days/);
for (const t of [token, user, key]) {
  await api("logout", {}, t);
  await api("state", null, t, 401);
}
console.log("Smoke tests passed");
