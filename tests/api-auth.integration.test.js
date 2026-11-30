import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "../server.js";

function createMockAuthFetch(originalFetch) {
  return async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith("https://supabase.mock/auth/v1/user")) {
      return originalFetch(input, init);
    }
    const authorization = new Headers(init.headers).get("Authorization");
    if (authorization === "Bearer provider-down") {
      throw new Error("mock auth provider unavailable");
    }
    const roles = {
      "Bearer user-token": { id: "user-1", app_metadata: { role: "user" } },
      "Bearer admin-token": { id: "admin-1", app_metadata: { role: "admin" } },
      "Bearer roles-only-token": { id: "user-2", app_metadata: { roles: ["admin"] } },
      "Bearer user-metadata-token": { id: "user-3", app_metadata: {}, user_metadata: { role: "admin" } },
    };
    const user = roles[authorization];
    return new Response(JSON.stringify(user || {}), {
      status: user ? 200 : 401,
      headers: { "Content-Type": "application/json" },
    });
  };
}

async function startMockedServer(t) {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL = "https://supabase.mock";
  process.env.SUPABASE_ANON_KEY = "mock-anon-key";
  globalThis.fetch = createMockAuthFetch(originalFetch);

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = "http://127.0.0.1:" + server.address().port;

  t.after(async () => {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalKey;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  return (path, options = {}) => originalFetch(baseUrl + path, options);
}

test("rejects requests without a Supabase session", async (t) => {
  const request = await startMockedServer(t);
  const chat = await request("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  const admin = await request("/api/security-status");
  assert.equal(chat.status, 401);
  assert.equal(admin.status, 401);
});

test("rejects non-admin users from security administration", async (t) => {
  const request = await startMockedServer(t);
  const response = await request("/api/security-status", {
    method: "POST",
    headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" },
    body: JSON.stringify({ toggleProtection: false }),
  });
  assert.equal(response.status, 403);
});

test("does not grant admin access from a roles array or user-controlled metadata", async (t) => {
  const request = await startMockedServer(t);
  for (const token of ["roles-only-token", "user-metadata-token"]) {
    const response = await request("/api/security-status", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 403);
  }
});

test("fails closed when the Supabase Auth provider is unavailable", async (t) => {
  const request = await startMockedServer(t);
  const response = await request("/api/security-status", {
    headers: { Authorization: "Bearer provider-down" },
  });
  assert.equal(response.status, 503);
});

test("allows verified admins to update security settings", async (t) => {
  const request = await startMockedServer(t);
  const headers = { Authorization: "Bearer admin-token", "Content-Type": "application/json" };
  const response = await request("/api/security-status", {
    method: "POST",
    headers,
    body: JSON.stringify({ toggleProtection: false }),
  });
  assert.equal(response.status, 200);

  const restore = await request("/api/security-status", {
    method: "POST",
    headers,
    body: JSON.stringify({ toggleProtection: true }),
  });
  assert.equal(restore.status, 200);
});
