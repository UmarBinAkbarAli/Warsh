import { Pool, type PoolClient } from "pg";

type Callback = Parameters<Pool["connect"]>[0];

// pg uses callback checkout for pool.query and promise checkout for transactions.
// Retry only before handing a client to the caller. Replaying SQL here could
// double-charge a purchase if the connection dropped after COMMIT.
export class WarshPool extends Pool {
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
