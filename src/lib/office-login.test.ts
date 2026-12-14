import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { auditLoginEmail, isAuditLoginUser, shouldRetireOfficeUser } from "./audit-account.ts";
import { OFFICE_SHELL_PATHS, officeGate } from "./office-gate.ts";

test("office login is outside the session gate", () => {
  for (const method of ["GET", "POST", "PUT"]) {
    assert.equal(officeGate("/api/office/login", method), "public");
  }
  assert.equal(officeGate("/api/agent/login", "POST"), "public");
  assert.equal(officeGate("/api/agent/forgot", "POST"), "public");
  assert.equal(officeGate("/api/agent/reset", "POST"), "public");
  assert.equal(officeGate("/agent/login", "GET"), "public");
  assert.equal(officeGate("/agent/forgot", "GET"), "public");
  assert.equal(officeGate("/agent/reset", "GET"), "public");
  assert.equal(officeGate("/agent/login/", "GET"), "public");
});

test("the rest of the office still requires a session", () => {
  assert.equal(officeGate("/api/office/me", "GET"), "api");
  assert.equal(officeGate("/api/office/roster", "GET"), "api");
  assert.equal(officeGate("/api/office/users", "POST"), "api");
  assert.equal(officeGate("/api/leads", "GET"), "api");
  assert.equal(officeGate("/api/leads", "HEAD"), "api");
  assert.equal(officeGate("/api/leads/abc", "GET"), "api");
  assert.equal(officeGate("/api/leads", "POST"), "open");
  for (const path of OFFICE_SHELL_PATHS) {
    assert.equal(officeGate(path, "GET"), "page", path);
  }
});

test("the public site and consumer dashboard stay open", () => {
  assert.equal(officeGate("/dashboard", "GET"), "open");
  assert.equal(officeGate("/", "GET"), "open");
  assert.equal(officeGate("/start", "GET"), "open");
  assert.equal(officeGate("/search", "GET"), "open");
});

test("the login page does not mount the office shell", () => {
  const login = readFileSync(new URL("../app/agent/login/page.tsx", import.meta.url), "utf8");
  assert.equal(login.includes("CincApp"), false);
  assert.equal(login.includes("cinc-crm"), false);
  assert.match(login, /action="\/api\/agent\/login"/);

  const app = readFileSync(new URL("../components/cinc/app.tsx", import.meta.url), "utf8");
  const gate = app.slice(app.indexOf("function OfficeSessionGate"));
  const userCheck = gate.indexOf("if (!office.user) return <SignedOutOffice />");
  const children = gate.indexOf("return children");
  assert.ok(userCheck >= 0 && children > userCheck);
  const shell = app.slice(app.indexOf("export function CincApp"));
  assert.match(shell, /<OfficeSessionGate>[\s\S]*<CincStoreProvider>/);
});

test("the daily audit account keeps its login and other QA agents stay retired", () => {
  delete process.env.AUDIT_EMAIL;
  assert.equal(auditLoginEmail(), "audit@cinc-lookalike.local");
  const audit = { email: "audit@cinc-lookalike.local", firstName: "QA", lastName: "Audit", name: "QA Audit" };
  assert.equal(isAuditLoginUser(audit), true);
  assert.equal(shouldRetireOfficeUser(audit), false);
  assert.equal(
    shouldRetireOfficeUser({ email: "qa-1126@example.com", firstName: "QA", lastName: "1126 Agent", name: "QA 1126 Agent" }),
    true
  );
  assert.equal(shouldRetireOfficeUser({ email: "owner@example.com", firstName: "Casey", name: "Casey", bootstrap: true }), false);
  process.env.AUDIT_EMAIL = "audit@example.com";
  assert.equal(shouldRetireOfficeUser({ email: "audit@example.com", firstName: "QA", lastName: "Audit", name: "QA Audit" }), false);
  assert.equal(shouldRetireOfficeUser(audit), true);
  delete process.env.AUDIT_EMAIL;
});
