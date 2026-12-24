import express from "express";
import cors from "cors";
import helmet from "helmet";

import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@as-integrations/express4";

import { env } from "./config/env.js";

import { typeDefs } from "./graphql/typeDefs/index.js";
import { resolvers } from "./graphql/resolvers/index.js";
import {
    optionalGraphQLAuth,
    createGraphQLContext,
} from "./graphql/context.js";
import { financeBudgetPlugin }
    from "./graphql/financeBudget.plugin.js";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import transactionRoutes from "./routes/transaction.routes.js";
import beneficiaryRoutes from "./routes/beneficiary.routes.js";
import transferRoutes from "./routes/transfer.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import statementRoutes from "./routes/statement.routes.js";

import { notFound } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";

import cookieParser from "cookie-parser";


export const createApp = async () => {
    const app = express();

    app.disable("x-powered-by");

    app.use(helmet());

    app.use(
        cors({
            origin: env.FRONTEND_URL,
            credentials: true
        })
    );

    app.use(express.json({ limit: "20kb" }));

    app.use(cookieParser());

    app.use(express.urlencoded({
        extended: true,
        limit: "20kb"
    }));

    app.get("/", (req, res) => {
        res.json({
            message: "Welcome to FinFlow API"
        });
    });


    app.use("/api/v1/health", healthRoutes);
    app.use("/api/v1/auth", authRoutes);
    app.use("/api/v1/users", userRoutes);
    app.use("/api/v1/admin", adminRoutes);
    app.use("/api/v1/wallet", walletRoutes);
    app.use("/api/v1/transactions", transactionRoutes);
    app.use("/api/v1/beneficiaries", beneficiaryRoutes);
    app.use("/api/v1/transfers", transferRoutes);
    app.use("/api/v1/analytics", analyticsRoutes);
    app.use("/api/v1/notifications", notificationRoutes);
    app.use("/api/v1/statements", statementRoutes);

    const apolloServer = new ApolloServer({
        typeDefs,
        resolvers,

        plugins: [financeBudgetPlugin],

        includeStacktraceInErrorResponses: false,
        allowBatchedHttpRequests: false,
    });

    await apolloServer.start();

    app.use(
        "/graphql",
        optionalGraphQLAuth,

        expressMiddleware(apolloServer, {
            context: createGraphQLContext,
        })
    );

    app.use(notFound);
    app.use(errorHandler);

    return { app, apolloServer };
};