import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { WarshPool } from "../lib/warshPool";

const message = (type: string, body: Buffer | string = "") => {
  const payload = Buffer.from(body);
  const header = Buffer.alloc(5);
  header.write(type);
  header.writeInt32BE(payload.length + 4, 1);
  return Buffer.concat([header, payload]);
};

// Just enough of the Postgres protocol to run statements. SLOW replies after
// slowMs, or never when slowMs is null. Records which connection ran what.
async function fakePostgres(slowMs: number | null) {
  const log: string[] = [];
  const sockets = new Set<net.Socket>();
  const timers = new Set<NodeJS.Timeout>();
  let connections = 0;
  const server = net.createServer(socket => {
    const id = ++connections;
    let started = false;
    let inTransaction = false;
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("data", data => {
      if (!started) {
        started = true;
        socket.write(Buffer.concat([message("R", Buffer.alloc(4)), message("Z", "I")]));
        return;
      }
      const sql = data.toString("latin1").match(/BEGIN|ROLLBACK|COMMIT|SLOW|INSERT/)?.[0];
      if (!sql) return;
      log.push(`${id}:${sql}${sql === "INSERT" && inTransaction ? " uncommitted" : ""}`);
      if (sql === "BEGIN") inTransaction = true;
      if (sql === "ROLLBACK" || sql === "COMMIT") inTransaction = false;
      const reply = () => {
        if (socket.destroyed) return;
        socket.write(Buffer.concat([
          message("1"), message("2"), message("n"),
          message("C", sql === "INSERT" ? "INSERT 0 1\0" : `${sql}\0`),
          message("Z", inTransaction ? "T" : "I"),
        ]));
      };
      if (sql !== "SLOW") reply();
      else if (slowMs !== null) timers.add(setTimeout(reply, slowMs));
    });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  return {
    log,
    port: (server.address() as AddressInfo).port,
    connections: () => connections,
    async close() {
      timers.forEach(clearTimeout);
      sockets.forEach(socket => socket.destroy());
      await new Promise(resolve => server.close(resolve));
    },
  };
}

const statement = (sql: string) => ({ sql, args: [], argTypes: [] });

async function setup(slowMs: number | null) {
  const db = await fakePostgres(slowMs);
  const pool = new WarshPool({
    host: "127.0.0.1", port: db.port, user: "test", database: "test",
    ssl: false, max: 1, query_timeout: 200,
  });
  const adapter = await new PrismaPg(pool, { disposeExternalPool: true }).connect();
  return { db, pool, adapter, close: async () => { await adapter.dispose(); await db.close(); } };
}

// 300ms lets the slow statement finish while ROLLBACK is still queued, so
// ROLLBACK reaches the server; 500ms finishes after ROLLBACK has timed out too,
// leaving the transaction open. null never answers.
for (const slowMs of [300, 500, null]) {
  test(`a timed-out transaction never leaks into the next request (reply after ${slowMs}ms)`, async () => {
    const { db, pool, adapter, close } = await setup(slowMs);
    try {
      const tx = await adapter.startTransaction();
      await assert.rejects(tx.executeRaw(statement("SLOW")));
      await tx.executeRaw(statement("ROLLBACK")).catch(() => {});
      await tx.rollback();

      assert.equal(pool.idleCount, 0, "the timed-out connection must not be reusable");
      assert.equal(await adapter.executeRaw(statement("INSERT")), 1);
      assert.equal(db.log.at(-1), "2:INSERT", "the next write must commit on a fresh connection");
    } finally {
      await close();
    }
  });
}

test("a healthy connection is still reused", async () => {
  const { db, adapter, close } = await setup(null);
  try {
    const tx = await adapter.startTransaction();
    await tx.executeRaw(statement("INSERT"));
    await tx.executeRaw(statement("COMMIT"));
    await tx.commit();
    await adapter.executeRaw(statement("INSERT"));
    assert.equal(db.connections(), 1);
    assert.equal(db.log.at(-1), "1:INSERT");
  } finally {
    await close();
  }
});
