import { defineConfig } from "@adonisjs/redis"
import type { InferConnections } from "@adonisjs/redis/types"
import env from "#start/env"

const redisConfig = defineConfig({
  connection: "main",

  connections: {
    /*
    |--------------------------------------------------------------------------
    | The default connection
    |--------------------------------------------------------------------------
    |
    | The main connection you want to use to execute redis commands. The same
    | connection will be used by the session provider, if you rely on the
    | redis driver.
    |
    */
    main: {
      host: env.get("REDIS_HOST"),
      port: env.get("REDIS_PORT"),
      password: env.get("REDIS_PASSWORD", ""),
      db: env.get("REDIS_DB", 0),
      keyPrefix: "",
      // Keep reconnecting with a capped backoff: giving up would leave the
      // Redis limiter store failing every throttled request until a restart.
      retryStrategy(times) {
        return Math.min(times * 50, 2_000)
      },
      // Commands issued while disconnected fail after one retry instead of
      // waiting in the offline queue.
      maxRetriesPerRequest: 1,
    },
  },
})

export default redisConfig

declare module "@adonisjs/redis/types" {
  export interface RedisConnections extends InferConnections<typeof redisConfig> {}
}
