import { Client, Pool, type PoolClient, type PoolConfig } from "pg";

type Callback = Parameters<Pool["connect"]>[0];

// After query_timeout the server may still be running the statement, and any
// ROLLBACK queued behind it may never be sent. Prisma releases the connection
// as healthy anyway, so the next request could write inside the abandoned
// transaction: it would report success and never commit.
class WarshClient extends Client {
  timedOut = false;

  // Transactions use the promise form. pool.query uses callbacks and already
  // discards its connection on any error.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override query(...args: any[]): any {
    const result = (super.query as (...args: unknown[]) => unknown).apply(this, args);
    if (!(result instanceof Promise)) return result;
    return result.catch(error => {
      if (error instanceof Error && error.message === "Query read timeout") this.timedOut = true;
      throw error;
    });
  }
}

// pg uses callback checkout for pool.query and promise checkout for transactions.
// Retry only before handing a client to the caller. Replaying SQL here could
// double-charge a purchase if the connection dropped after COMMIT.
export class WarshPool extends Pool {
  constructor(config?: PoolConfig) {
    super({ ...config, Client: WarshClient });
  }

  override connect(): Promise<PoolClient>;
  override connect(callback: Callback): void;
  override connect(callback?: Callback): Promise<PoolClient> | void {
    const checkout = this.checkout();
    if (!callback) return checkout;
    void checkout.then(
      client => callback(undefined, client, client.release),
      error => callback(error, undefined, () => {}),
    );
  }

  private async checkout(): Promise<PoolClient> {
    const client = await this.connectWithRetry();
    const release = client.release;
    client.release = error => {
      const timedOut = client instanceof WarshClient && client.timedOut;
      // Releasing with an error closes the connection, so the server rolls back.
      release(error || timedOut);
    };
    return client;
  }

  private async connectWithRetry(): Promise<PoolClient> {
    try {
      return await super.connect();
    } catch (error) {
      // A full pool has a different error. Do not amplify queue pressure.
      if (!(error instanceof Error) ||
          error.message !== "Connection terminated due to connection timeout") throw error;
      console.warn("[db] pg connection handshake timed out, retrying once");
      return super.connect();
    }
  }
}
