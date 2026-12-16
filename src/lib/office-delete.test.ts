import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { officeUserDeleteRefusal } from "./office-delete.ts";

test("the signed-in account and the last admin cannot be deleted", () => {
  const admin = { id: "admin-1", role: "admin", active: true };
  assert.equal(officeUserDeleteRefusal("admin-1", admin, 2), "self");
  assert.equal(officeUserDeleteRefusal("admin-2", admin, 0), "last_admin");
  assert.equal(officeUserDeleteRefusal("admin-2", admin, 1), null);
  assert.equal(officeUserDeleteRefusal("admin-2", { id: "agent-1", role: "agent", active: true }, 0), null);
  assert.equal(officeUserDeleteRefusal("", admin, 3), "self");
});

test("the agents page does not delete users while it loads", () => {
  const source = readFileSync(new URL("../components/cinc/users-view.tsx", import.meta.url), "utf8");
  assert.equal(source.includes("cleanedQa"), false);
  assert.equal(source.includes("qa@example.com"), false);
  const deletes = source.split('method: "DELETE"').length - 1;
  assert.equal(deletes, 1);
  const deleteAt = source.indexOf('method: "DELETE"');
  const confirmAt = source.lastIndexOf("window.confirm", deleteAt);
  assert.ok(confirmAt !== -1 && deleteAt - confirmAt < 220);
});
