import { test } from "node:test";
import assert from "node:assert/strict";

test("reset cron rejects unauthorized requests and recovers from stalled reads and ambiguous writes", async () => {
  const original = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "test-only";
  let reads = 0;
  let writes = 0;
  let applied = false;
  const stale = { id: "example", lastActiveDate: null, streakFreezes: 0 };
  const state = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = state.prisma;
  state.prisma = {
    streak: {
      async findMany() {
        if (++reads === 1) throw new Error("Query read timeout");
        return [stale];
      },
      async updateMany({ where, data }: { where: unknown; data: unknown }) {
        writes++;
        assert.deepEqual(where, { ...stale, currentStreak: { gt: 0 } });
        assert.deepEqual(data, { currentStreak: 0 });
        if (applied) return { count: 0 };
        applied = true;
        throw new Error("Query read timeout");
      },
    },
  };
  try {
    const { GET } = await import("../app/api/cron/reset-streaks/route");
    const url = "https://example.org/api/cron/reset-streaks";
    assert.equal((await GET(new Request(url))).status, 401);
    assert.equal(reads, 0);
    const result = await GET(new Request(url, { headers: { authorization: "Bearer test-only" } }));
    assert.equal(result.status, 200);
    assert.equal((await result.json()).data.skipped, 1);
    assert.equal(reads, 2);
    assert.equal(writes, 2);
    assert.equal(applied, true);
  } finally {
    state.prisma = previous;
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  }
});
