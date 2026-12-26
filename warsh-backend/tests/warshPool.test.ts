import { test } from "node:test";
import assert from "node:assert/strict";
import { Pool } from "pg";
import { WarshPool } from "../lib/warshPool";
import { isTransientDbError } from "../lib/dbRetry";

const timeout = new Error("Connection terminated due to connection timeout");

test("pg query retries checkout once and dispatches SQL only once", async t => {
  const pool = new WarshPool();
  let writes = 0;
  const client = {
    once() {}, removeListener() {}, release() {},
    query(_sql: string, _values: unknown, done: (error: Error) => void) {
      writes++;
      done(timeout);
    },
  };
  let calls = 0;
  t.mock.method(Pool.prototype, "connect", async () => {
    if (++calls === 1) throw timeout;
    return client;
  });
  await assert.rejects(pool.query("UPDATE example SET n = n + 1"), timeout);
  assert.equal(calls, 2);
  assert.equal(writes, 1);
  await pool.end();
});

test("checkout stops after two attempts and rejects non-timeouts immediately", async t => {
  const pool = new WarshPool();
  let error = timeout;
  const connect = t.mock.method(Pool.prototype, "connect", async () => { throw error; });
  await assert.rejects(pool.connect(), timeout);
  assert.equal(connect.mock.callCount(), 2);
  error = new Error("invalid credentials");
  await assert.rejects(pool.connect(), error);
  assert.equal(connect.mock.callCount(), 3);
  await pool.end();
});

test("idempotent cron operations recognize stalled reads and queued checkout", () => {
  assert.ok(isTransientDbError(new Error("Query read timeout")));
  assert.ok(isTransientDbError(new Error("timeout exceeded when trying to connect")));
  assert.equal(isTransientDbError(new Error("unique constraint violation")), false);
});
