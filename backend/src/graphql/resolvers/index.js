import { env } from "../../config/env.js";

export const resolvers = {
  Query: {
    serverInfo: () => ({
      application: "FinFlow",
      version: "1.0.0",
      environment: env.NODE_ENV,
      status: "RUNNING"
    })
  }
};