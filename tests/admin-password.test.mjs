import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import test from "node:test";
import * as crypto from "node:crypto";
import ts from "typescript";

const owner = "owner@example.test";
const founder = "founder@example.test";
const pass = "a private test passphrase";
const changed = "a different test passphrase";
const form = (fields) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};

// Run the real server actions and guards against an isolated Auth, cookie,
// mail and audit store. No credentials or messages leave the test process.
function workspace({ nativeMail = false } = {}) {
  const people = new Map();
  const profiles = [];
  const events = [];
  const mail = [];
  const codes = new Map();
  const passwords = new Map();
  const sessions = new Map();
  const jobs = [];
  const state = { session: null, deny: false, auditDown: false };
  function register(email, role = "adopter", confirmed = true, app_metadata = {}) {
    const user = { email, id: crypto.randomUUID(), app_metadata, email_confirmed_at: confirmed ? "verified" : null };
    people.set(email, user);
    profiles.push({ id: user.id, role });
    passwords.set(email, pass);
    return user;
  }
  register(owner, "adopter", true, { provider: "google" });
  const byId = id => [...people.values()].find(user => user.id === id);
  function createSession(user) {
    const id = crypto.randomUUID();
    sessions.set(id, user);
    return { data: { user, session: { access_token: id, refresh_token: "refresh" } } };
  }
  const invalid = { error: { message: "denied" }, data: { user: null, session: null } };
  const claims = id => ({ data: { claims: { sub: sessions.get(id)?.id, session_id: id, amr: state.amr } } });
  const browser = { auth: {
    getUser: () => ({ data: { user: sessions.get(state.session) } }),
    getClaims: () => claims(state.session),
    signInWithOtp: ({ email, options }) => {
      assert.equal(options.shouldCreateUser, false);
      mail.push({ email });
      return {};
    },
    setSession: ({ access_token }) => {
      state.session = access_token;
      return { data: { user: sessions.get(state.session) } };
    },
    signOut: async ({ scope }) => {
      assert.equal(scope, "local");
      if (state.logoutFailure) return { error: true };
      state.session = null;
      return {};
    },
  } };
  const credential = { auth: {
    signInWithPassword: ({ email, password }) => passwords.get(email) === password ? createSession(people.get(email)) : invalid,
    getClaims: claims,
    signOut: ({ scope }) => { assert.equal(scope, "local"); return {}; },
    verifyOtp: ({ email, token, type }) => {
      if (type !== "email" || codes.get(email) !== token) return invalid;
      codes.delete(email);
      const user = people.get(email);
      user.email_confirmed_at = "verified";
      return createSession(user);
    },
  } };
  const db = {
    auth: { admin: {
      listUsers: () => ({ data: { users: Array.from(people.values()) } }),
      getUserById: id => ({ data: { user: byId(id) } }),
      createUser: ({ email, email_confirm, app_metadata }) => {
        assert.equal(email_confirm, false);
        return { data: { user: register(email, "adopter", false, app_metadata) } };
      },
      updateUserById: (id, update) => {
        const user = byId(id);
        if (update.password) passwords.set(user.email, update.password);
        user.app_metadata = { ...user.app_metadata, ...update.app_metadata };
        return { data: { user } };
      },
      generateLink: ({ email }) => {
        codes.set(email, "825741");
        return { data: { user: people.get(email), properties: { email_otp: codes.get(email) } } };
      },
    } },
    from(table) {
      let rows = table === "profiles" ? profiles : events;
      return {
        select() { return this; },
        eq(key, value) { rows = rows.filter(row => row[key] === value); return this; },
        limit() { return this; },
        in() { return { data: [] }; },
        maybeSingle() { return { data: rows[0] }; },
        insert(row) {
          if (state.auditDown) return { error: { code: "down" } };
          rows.push(row);
          return {};
        },
      };
    },
  };
  const deps = {
    "node:crypto": crypto, "server-only": {}, "next/server": { after: job => jobs.push(job) },
    "next/headers": { cookies: () => ({
      set() {}, getAll: () => [{ name: "sb-example-auth-token.0" }, { name: "unrelated" }],
      delete(name) { assert.equal(name, "sb-example-auth-token.0"); state.session = null; },
    }) },
    "next/navigation": { redirect: path => { throw Error("redirect " + path); } },
    "@supabase/supabase-js": { createClient: () => credential },
    "@/utils/admin-cookie-scope": { getAdminCookieDomains: () => [] },
    "@/utils/supabase/config": { getSupabaseEnv: () => ({}) },
    "@/utils/supabase/server": { createClient: () => browser },
    "@/utils/supabase/admin": { createAdminClient: () => db },
    "@/utils/rate-limit": {
      getRequestIdentifier: () => "local",
      assertRateLimit: ({ required }) => { assert.ok(required); if (state.deny) throw Error("limited"); },
    },
    "@/utils/notification-email": { getNotificationFrom: () => "noreply@example.test" },
    "@/lib/resend": { getResendClient: () => ({ emails: { send: message => { mail.push(message); return {}; } } }) },
  };
  function load(name) {
    if (deps[name]) return deps[name];
    assert.ok(name.startsWith("@/"), name);
    const path = new URL("../" + name.slice(2) + ".ts", import.meta.url);
    const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const exports = {};
    new Script(outputText).runInNewContext({
      exports, require: load, URL, URLSearchParams, Buffer, process: { env: { PAWJAI_ADMIN_EMAIL: owner, RESEND_API_KEY: nativeMail ? "" : "mock" } },
    });
    deps[name] = exports;
    return exports;
  }
  const login = load("@/app/admin/login/actions");
  const auth = load("@/utils/admin-auth");
  const account = load("@/app/admin/account/actions");
  const request = async email => {
    const result = await login.requestAdminCode(form({ email }));
    while (jobs.length) await jobs.shift()();
    return result;
  };
  const reset = (email, code = "825741") => login.resetAdminPassword(form({ email, code, password: pass, confirmPassword: pass }));
  const enter = (email, password = pass, next = "/admin") => login.signInAdmin(form({ email, password, next }));
  const setup = async email => {
    assert.ok((await request(email)).success);
    assert.ok((await reset(email)).success);
    assert.equal((await enter(email)).redirectTo, "/admin");
  };
  const approve = email => account.addFounder(form({ email, currentPassword: pass }));
  return { account, auth, request, reset, enter, setup, approve, state, register, people, events, mail, passwords, createSession };
}

test("a verified Google mailbox still needs setup and an audited HQ password session", async () => {
  const w = workspace();
  const publicSession = w.createSession(w.people.get(owner)).data.session.access_token;
  w.state.session = publicSession;
  assert.equal(await w.auth.getAdminAuthContext(), null);
  assert.ok((await w.enter(owner)).error);
  await w.request(owner);
  assert.ok((await w.reset(owner, "000000")).error);
  assert.ok((await w.reset(owner)).success);
  assert.ok((await w.reset(owner)).error);
  assert.equal(await w.auth.getAdminAuthContext(), null);
  assert.equal((await w.enter(owner, pass, "//example.test")).redirectTo, "/admin");
  assert.equal((await w.auth.getAdminAuthContext()).userEmail, owner);
  assert.equal((await w.enter(owner, pass, "/admin/audit?view=all")).redirectTo, "/admin/audit?view=all");
  assert.equal(w.events.at(-1).metadata.email, owner);
  assert.ok(!JSON.stringify(w.events).includes(pass));
  assert.ok(!JSON.stringify(w.events).includes(w.state.session));
  assert.ok(!JSON.stringify(w.events).includes("825741"));
});

test("adopter, self-declared admin, shelter, and unknown inboxes do not get founder access", async () => {
  const w = workspace();
  const fake = w.register("visitor@example.test", "admin");
  fake.user_metadata = { pawjai_admin_grant: { id: "forged", email: fake.email } };
  const shelter = w.register("partner@example.test", "shelter_admin");
  const response = await w.request(owner);
  for (const email of [fake.email, shelter.email, "unknown@example.test"]) {
    assert.equal((await w.request(email)).success, response.success);
    assert.ok((await w.enter(email)).error);
  }
  assert.equal(w.mail.length, 1);
  await w.setup(owner);
  assert.ok((await w.approve(shelter.email)).error);
  w.state.session = w.createSession(shelter).data.session.access_token;
  assert.equal((await w.auth.getAdminAuthContext()).role, "shelter_admin");
  await assert.rejects(w.approve(founder), /redirect/);
});

test("owner approval, personal setup and live revocation are separate steps", async () => {
  const w = workspace();
  await w.setup(owner);
  const ownerSession = w.state.session;
  assert.ok((await w.account.addFounder(form({ email: founder, currentPassword: "wrong" }))).error);
  assert.ok((await w.approve(founder)).success);
  assert.equal(w.mail.length, 1);
  assert.ok((await w.enter(founder)).error);
  assert.equal(w.state.session, ownerSession);
  await w.setup(founder);
  assert.equal((await w.auth.getAdminAuthContext()).userEmail, founder);
  assert.ok((await w.approve("other@example.test")).error);
  const founderSession = w.state.session;
  w.state.session = ownerSession;
  const remove = email => w.account.removeFounder(form({ id: w.people.get(email).id, currentPassword: pass }));
  assert.ok((await remove(owner)).error);
  assert.ok((await remove(founder)).success);
  w.state.session = founderSession;
  assert.equal(await w.auth.getAdminAuthContext(), null);
  assert.ok((await w.enter(founder)).error);
  assert.equal(w.passwords.get(founder), pass);
});

test("change password requires the current password and can only target the signed-in user", async () => {
  const w = workspace();
  await w.setup(owner);
  w.register(founder);
  const previous = w.state.session;
  const change = (currentPassword, password, confirmPassword) => w.account.changeAdminPassword(form({
    id: w.people.get(founder).id, email: founder, password, confirmPassword, currentPassword,
  }));
  assert.ok((await change("wrong", changed, changed)).error);
  assert.ok((await change(pass, "short", "short")).error);
  assert.ok((await change(pass, changed, pass)).error);
  assert.ok((await change(pass, "ก".repeat(25), "ก".repeat(25))).error);
  assert.ok((await change(pass, changed, changed)).redirectTo);
  assert.equal(w.passwords.get(founder), pass);
  assert.equal(w.state.session, null);
  w.state.session = previous;
  assert.equal(await w.auth.getAdminAuthContext(), null);
  assert.ok((await w.enter(owner, pass)).error);
  assert.equal((await w.enter(owner, changed)).redirectTo, "/admin");
});

test("throttling and audit failures fail closed without replacing a browser session", async () => {
  const w = workspace();
  await w.setup(owner);
  const previous = w.state.session;
  w.state.deny = true;
  assert.ok((await w.enter(owner)).error);
  assert.ok((await w.request(owner)).error);
  assert.ok((await w.reset(owner)).error);
  w.state.deny = false;
  w.state.auditDown = true;
  assert.ok((await w.enter(owner)).error);
  assert.equal(w.state.session, previous);
});

test("native mail permits only a fresh verified email session for the same approved mailbox", async () => {
  const w = workspace({ nativeMail: true });
  await w.request(owner);
  await w.request(founder);
  assert.equal(w.mail.length, 1);
  w.state.session = w.createSession(w.people.get(owner)).data.session.access_token;
  const now = Math.floor(Date.now() / 1000);
  w.state.amr = [{ method: "oauth", timestamp: now }];
  assert.ok((await w.reset(owner, "")).error);
  w.state.amr = [{ method: "otp", timestamp: now - 360 }];
  assert.ok((await w.reset(owner, "")).error);
  w.state.amr = [{ method: "otp", timestamp: now }];
  assert.ok((await w.reset(founder, "")).error);
  assert.ok((await w.reset(owner, "")).success);
  assert.equal(w.state.session, null);
  assert.ok((await w.reset(owner, "")).error);
});

test("short public passwords cannot open HQ and a failed remote logout clears this browser", async () => {
  const w = workspace();
  await w.setup(owner);
  w.passwords.set(owner, "short");
  assert.ok((await w.enter(owner, "short")).error);
  w.state.logoutFailure = true;
  await assert.rejects(w.account.signOutAdmin(), /redirect/);
  assert.equal(w.state.session, null);
  assert.equal(w.events.at(-1).action, "admin.local_sign_out");
});
