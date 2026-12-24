import { createServer } from "node:http";
import { createApp } from "./app.js";
import { connectMongoDB } from "./config/mongodb.js";
import { connectMySQL, mysqlPool } from "./config/mysql.js";
import { env } from "./config/env.js";
import { initializeNotificationSocket } from "./socket/notificationSocket.js";

async function startServer() {
  let apolloServer;
  let io;
  let httpServer;
  let stopping = false;
  const closeSocket = () => new Promise((resolve, reject) =>
    io.close(error => error && error.code !== "ERR_SERVER_NOT_RUNNING" ? reject(error) : resolve()));
  async function close() {
    // Socket.IO closes its clients AND attached HTTP server.
    if (io) await closeSocket();
    else if (httpServer?.listening) await new Promise(resolve => httpServer.close(resolve));
    if (apolloServer) await apolloServer.stop();
    await mysqlPool.end();
  }
  try {
    await connectMongoDB();
    await connectMySQL();
    const result = await createApp();
    apolloServer = result.apolloServer;
    httpServer = createServer(result.app);
    io = initializeNotificationSocket(httpServer);
    await new Promise((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(env.PORT, () => {
        httpServer.off("error", reject);
        resolve();
      });
    });
    console.log(`FinFlow server running at http://localhost:${env.PORT}`);
    console.log(`GraphQL endpoint: http://localhost:${env.PORT}/graphql`);
    console.log(`Socket.IO listening on port ${env.PORT}`);
    const shutdown = async () => {
      if (stopping) return;
      stopping = true;
      console.log("Shutting down FinFlow...");
      const timeout = setTimeout(() => process.exit(1), 10000);
      timeout.unref();
      try { await close(); process.exit(0); }
      catch (error) { console.error("Shutdown failed:", error.message); process.exit(1); }
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } catch (error) {
    console.error("FinFlow startup failed:", error.message);
    await close().catch(() => {});
    process.exit(1);
  }
}
startServer();
