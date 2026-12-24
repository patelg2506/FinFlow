import { env } from "../../config/env.js";

import { financeResolvers } from "./finance.resolvers.js";

export const resolvers = {
  ...financeResolvers,

  Query: {
    ...financeResolvers.Query,

    serverInfo: () => ({
      application: "FinFlow",
      version: "1.0.0",
      environment: env.NODE_ENV,
      status: "RUNNING",
    }),
  },
};