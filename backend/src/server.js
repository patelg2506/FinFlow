import { createApp } from "./app.js";

import { connectMongoDB } from "./config/mongodb.js";
import { connectMySQL, mysqlPool } from "./config/mysql.js";

import { env } from "./config/env.js";

const startServer = async () => {
  let apolloServer;

  try {
    await connectMongoDB();
    await connectMySQL();

    const result = await createApp();

    const { app } = result;
    apolloServer = result.apolloServer;

    const server = app.listen(env.PORT, () => {
      console.log(
        `FinFlow server running at http://localhost:${env.PORT}`
      );

      console.log(
        `GraphQL endpoint: http://localhost:${env.PORT}/graphql`
      );
    });

    const shutdown = async () => {
      console.log("Shutting down FinFlow...");

      server.close(async () => {
        try {
          await apolloServer.stop();
          await mysqlPool.end();
          process.exit(0);
        } catch (error) {
          console.error("Shutdown error:", error);
          process.exit(1);
        }
      });
    };

    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);

  } catch (error) {
    console.error("FinFlow startup failed:", error);

    if (apolloServer) {
      await apolloServer.stop();
    }

    await mysqlPool.end().catch(() => {});

    process.exit(1);
  }
};

startServer();