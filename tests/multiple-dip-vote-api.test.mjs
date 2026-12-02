import * as crypto from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function api({ enabled = true, production = false, authHost = production ? undefined : "127.0.0.1:9199", firestoreHost,
  project = production ? "dipsgiving" : "demo-dipsgiving-rsvp-test", productionApp = true, appProject = "dipsgiving", authFails = false, serviceFails = false, hostingEnv = production ? "production" : undefined } = {}) {
  const calls = { db: 0, initialized: [], verified: [], context: [], votes: [], authProjects: [] };
  class VoteError extends Error { constructor(status, message) { super(message); this.status = status; } }
  const result = { year: 2026, voting_open: true, dip_ids: ["dip_a", "dip_b"] };
  const modules = {
    "@/lib/rsvp/multi-dip-mode": { multiDipServerEnabled: () => enabled },
    "@/lib/rsvp/testing-db": { RSVP_TEST_PROJECT: "demo-dipsgiving-rsvp-test" },
    "@/lib/rsvp/db": { getRsvpDb() { calls.db++; return { isolated: true }; } },
    "firebase-admin/app": {
      getApps: () => production && productionApp ? [{ name: "dipsgiving-rsvp-production", options: { projectId: appProject } }] : [],
      initializeApp(options, name) { calls.initialized.push({ options, name }); return { options }; },
    },
    "firebase-admin/auth": { getAuth(app) {
      assert.equal(app.options.projectId, production ? "dipsgiving" : "demo-dipsgiving-rsvp-test");
      calls.authProjects.push(app.options.projectId);
      return { async verifyIdToken(token) {
        calls.verified.push(token);
        if (authFails) throw new Error("Secret token verification details");
        return { uid: "authenticated-anonymous-guest" };
      } };
    } },
    "@/lib/rsvp/voting-service": {
      VoteError,
      VotingService: class {
        constructor(db) { assert.equal(db.isolated, true); }
        async context(uid) { calls.context.push(uid); if (serviceFails) throw new Error("Secret Firebase details"); return result; }
        async setVote(uid, input) { calls.votes.push({ uid, input }); if (serviceFails) throw new Error("Secret Firebase details"); return result; }
      },
    },
  };
  const env = { FIREBASE_AUTH_EMULATOR_HOST: authHost, FIRESTORE_EMULATOR_HOST: firestoreHost,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: project, VERCEL_ENV: hostingEnv, ...(production ? { VERCEL: "1" } : {}),
    DIPSGIVING_VOTER_COOKIE_SECRET: "fake-test-only-secret-for-production-mode" };
  let now = Date.now();
  const cookieExports = {};
  const cookieSource = ts.transpileModule(readFileSync(new URL("../src/lib/rsvp/voter-cookie.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(cookieSource, { exports: cookieExports, Date: { now: () => now }, Buffer, process: { env }, require: () => crypto });
  modules["@/lib/rsvp/voter-cookie"] = cookieExports;
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL("../src/app/api/vote/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, {
    exports, Response, Headers, URL, Buffer,
    process: { env },
    require(name) { assert(Object.hasOwn(modules, name), `Unmocked dependency blocked: ${name}`); return modules[name]; },
  });
  return { ...exports, calls, result, advanceTime(ms) { now += ms; } };
}
const request = (method, options = {}) => new Request("http://localhost:3023/api/vote", {
  method,
  headers: { ...(method === "POST" ? { Origin: "http://localhost:3023", "Content-Type": "application/json" } : {}), Authorization: "Bearer signed-demo-token", ...options.headers },
  ...(method === "POST" ? { body: options.body ?? JSON.stringify({ dip_id: "dip_a", selected: true }) } : {}),
});

test("the new voting endpoint is absent when development mode is disabled", async () => {
  const route = api({ enabled: false });
  for (const method of ["GET", "POST"]) {
    const response = await route[method](request(method));
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Not found." });
  }
  assert.equal(route.calls.db, 0);
  assert.equal(route.calls.verified.length, 0);
});

test("ballots come only from the verified Firebase guest and use private uncached responses", async () => {
  const route = api();
  const response = await route.GET(request("GET"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), route.result);
  assert.equal(response.headers.get("cache-control"), "no-store, private");
  assert.equal(response.headers.get("vary"), "Cookie, Authorization");
  assert.deepEqual(route.calls.context, ["authenticated-anonymous-guest"]);
  assert.deepEqual(route.calls.verified, ["signed-demo-token"]);
  assert.equal(route.calls.initialized[0].options.projectId, "demo-dipsgiving-rsvp-test");
});

test("a valid desired selection uses the authenticated UID and one persistent dip ID", async () => {
  const route = api();
  const response = await route.POST(request("POST", { body: JSON.stringify({ dip_id: "dip_b", selected: true }) }));
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(route.calls.votes)), [{ uid: "authenticated-anonymous-guest", input: { dip_id: "dip_b", selected: true } }]);
});

test("missing, malformed, rejected and oversized bearer tokens never access a ballot", async () => {
  for (const authorization of ["", "Basic token", "Bearer two tokens", `Bearer ${"x".repeat(8193)}`]) {
    const route = api();
    const response = await route.GET(request("GET", { headers: { Authorization: authorization } }));
    assert.equal(response.status, 401);
    assert.equal(route.calls.context.length, 0);
    assert.equal(route.calls.verified.length, 0);
  }
  const rejected = api({ authFails: true });
  const response = await rejected.POST(request("POST"));
  assert.equal(response.status, 401);
  assert(!JSON.stringify(await response.json()).includes("Secret"));
  assert.equal(rejected.calls.votes.length, 0);
});

test("server token verification refuses a missing or non-loopback auth emulator", async () => {
  for (const authHost of ["", "firebase.googleapis.com", "other-host:9199", "127.0.0.1:9099"]) {
    const route = api({ authHost });
    assert.equal((await route.GET(request("GET"))).status, 503);
    assert.equal(route.calls.initialized.length, 0);
    assert.equal(route.calls.verified.length, 0);
  }
});

test("cross-origin, missing-origin and malformed-origin writes are denied before authentication", async () => {
  for (const Origin of ["https://evil.test", "http://localhost:9999", "", "invalid"]) {
    const route = api();
    const response = await route.POST(request("POST", { headers: { Origin } }));
    assert.equal(response.status, 403);
    assert.equal(route.calls.db, 0);
    assert.equal(route.calls.verified.length, 0);
    assert.equal(route.calls.votes.length, 0);
  }
});

test("same-origin loopback requests tolerate Next's internal localhost URL normalization", async () => {
  const route = api();
  const normalized = new Request("http://localhost:3023/api/vote", {
    method: "POST", headers: { Origin: "http://127.0.0.1:3023", Host: "127.0.0.1:3023", Authorization: "Bearer signed-demo-token", "Content-Type": "application/json" },
    body: JSON.stringify({ dip_id: "dip_a", selected: true }),
  });
  assert.equal((await route.POST(normalized)).status, 200);
});

test("invalid JSON, non-JSON and oversized bodies do not submit votes", async () => {
  for (const options of [
    { body: "{" },
    { headers: { "Content-Type": "text/plain" } },
    { body: " ".repeat(8193) },
  ]) {
    const route = api();
    assert([400, 413].includes((await route.POST(request("POST", options))).status));
    assert.equal(route.calls.votes.length, 0);
  }
});

test("unexpected backend failures are generic and never expose database details", async () => {
  for (const method of ["GET", "POST"]) {
    const route = api({ serviceFails: true });
    const response = await route[method](request(method));
    assert.equal(response.status, 503);
    const data = await response.json();
    assert.match(data.error, /temporarily unavailable/);
    assert(!JSON.stringify(data).includes("Secret"));
  }
});

test("production voting verifies tokens with the existing production app and never initializes a demo app", async () => {
  const route = api({ production: true });
  const response = await route.GET(new Request("https://www.dipsgiving.com/api/vote", { headers: { Authorization: "Bearer production-token" } }));
  assert.equal(response.status, 200);
  assert.deepEqual(route.calls.authProjects, ["dipsgiving"]);
  assert.deepEqual(route.calls.verified, ["production-token"]);
  assert.equal(route.calls.initialized.length, 0);
  assert.deepEqual(route.calls.context, ["authenticated-anonymous-guest"]);
  const selected = await route.POST(new Request("https://www.dipsgiving.com/api/vote", {
    method: "POST", headers: { Origin: "https://www.dipsgiving.com", Authorization: "Bearer production-token", "Content-Type": "application/json" },
    body: JSON.stringify({ dip_id: "legacy-persistent-id", selected: true }),
  }));
  assert.equal(selected.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(route.calls.votes)), [{ uid: "authenticated-anonymous-guest", input: { dip_id: "legacy-persistent-id", selected: true } }]);
});

test("the production cookie preserves the existing ballot without Firebase and rejects tampering", async () => {
  const route = api({ production: true });
  const first = await route.GET(request("GET"));
  const cookieHeader = first.headers.get("set-cookie");
  assert.match(cookieHeader, /^__Host-dipsgiving-voter=/);
  assert.match(cookieHeader, /Path=\/; Max-Age=31536000; HttpOnly; SameSite=Lax; Secure$/);
  const cookie = cookieHeader.split(";")[0];
  const restored = await route.GET(request("GET", { headers: { Authorization: "", Cookie: cookie } }));
  assert.equal(restored.status, 200);
  assert.equal(restored.headers.get("set-cookie"), null);
  assert.deepEqual(await restored.json(), route.result);
  const posted = await route.POST(request("POST", { headers: { Authorization: "", Cookie: cookie } }));
  assert.equal(posted.status, 200);
  assert.equal(route.calls.votes[0].uid, "authenticated-anonymous-guest");
  assert.deepEqual(route.calls.verified, ["signed-demo-token"]);
  const tampered = cookie.slice(0, -1) + (cookie.endsWith("A") ? "B" : "A");
  assert.equal((await route.GET(request("GET", { headers: { Authorization: "", Cookie: tampered } }))).status, 401);
  route.advanceTime(365 * 24 * 60 * 60 * 1000);
  assert.equal((await route.GET(request("GET", { headers: { Authorization: "", Cookie: cookie } }))).status, 401);
});

test("production rejects inherited emulator flags, wrong projects and missing production app without fallback", async () => {
  for (const options of [
    { authHost: "127.0.0.1:9199" }, { firestoreHost: "127.0.0.1:8189" },
    { project: "demo-dipsgiving-rsvp-test" }, { productionApp: false }, { appProject: "wrong-project" },
  ]) {
    const route = api({ production: true, ...options });
    const response = await route.GET(request("GET"));
    assert.equal(response.status, 503);
    assert.equal(route.calls.verified.length, 0);
    assert.equal(route.calls.initialized.length, 0);
    assert.equal(route.calls.context.length, 0);
  }
});

test("production token verification failures stay generic and do not read or modify a ballot", async () => {
  const route = api({ production: true, authFails: true });
  const response = await route.POST(request("POST"));
  assert.equal(response.status, 401);
  assert(!JSON.stringify(await response.json()).includes("Secret"));
  assert.equal(route.calls.votes.length, 0);
  assert.equal(route.calls.context.length, 0);
  assert.equal(route.calls.initialized.length, 0);
});

test("hosted previews cannot use the local unsigned-token verification path", async () => {
  const route = api({ hostingEnv: "preview" });
  const response = await route.GET(request("GET"));
  assert.equal(response.status, 503);
  assert.equal(route.calls.verified.length, 0);
  assert.equal(route.calls.initialized.length, 0);
});

test("the Vercel require-ESM runtime flag loads actual Firebase Auth and rejects unsigned/wrong-project tokens offline", () => {
  const environment = { ...process.env, NODE_OPTIONS: "--experimental-require-module" };
  delete environment.FIREBASE_AUTH_EMULATOR_HOST;
  delete environment.GOOGLE_APPLICATION_CREDENTIALS;
  delete environment.DIPSGIVING_FIREBASE_ADMIN_CREDENTIALS;
  const program = `
    import assert from "node:assert/strict";
    import { initializeApp, deleteApp } from "firebase-admin/app";
    import { getAuth } from "firebase-admin/auth";
    assert.equal(process.features.require_module, true);
    const app = initializeApp({ projectId: "dipsgiving" }, "production-auth-runtime-smoke");
    const encoded = data => Buffer.from(JSON.stringify(data)).toString("base64url");
    const payload = { aud: "dipsgiving", iss: "https://securetoken.google.com/dipsgiving", sub: "synthetic-offline", iat: 1, exp: 9999999999 };
    try {
      const unsigned = encoded({ alg: "none", kid: "synthetic" }) + "." + encoded(payload) + ".";
      const wrongProject = encoded({ alg: "RS256", kid: "synthetic" }) + "." + encoded({ ...payload, aud: "demo-dipsgiving-rsvp-test" }) + ".invalid-signature";
      for (const token of [unsigned, wrongProject]) {
        await assert.rejects(getAuth(app).verifyIdToken(token), error => error.code === "auth/argument-error");
      }
      console.log("FIREBASE_AUTH_RUNTIME_PASS");
    } finally { await deleteApp(app); }
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "--eval", program], {
    cwd: new URL("..", import.meta.url), env: environment, encoding: "utf8", timeout: 15_000,
  });
  assert.equal(result.status, 0, result.stderr || String(result.error || "Firebase Auth runtime failed"));
  assert.match(result.stdout, /FIREBASE_AUTH_RUNTIME_PASS/);
});
