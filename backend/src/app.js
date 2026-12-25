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
import adminReportRoutes from "./routes/adminReport.routes.js";
import auditLogRoutes from "./routes/auditLog.routes.js";
import securityRoutes from "./routes/security.routes.js";
import mfaRoutes from "./routes/mfa.routes.js";

import { authBurstLimiter } from "./middleware/securityRateLimit.js";
import { requestAudit } from "./middleware/requestAudit.js";
import { notFound } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";
import {
    authenticate,
    requireAdminMfa
} from "./middleware/auth.middleware.js";

import cookieParser from "cookie-parser";


export const createApp = async () => {
    const app = express();

    app.use(requestAudit);

    app.disable("x-powered-by");

    app.use(helmet());

    app.use(
        cors({
            origin: env.FRONTEND_URL,
            credentials: true,
            exposedHeaders: [
                "X-Request-Id",
                "X-Correlation-Id"
            ]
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
    app.use("/api/v1/auth", authBurstLimiter);
    app.use("/api/v1/auth/2fa", mfaRoutes);
    app.use("/api/v1/auth", authRoutes);
    app.use("/api/v1/users", userRoutes);

    app.use("/api/v1/admin", authenticate, requireAdminMfa);
    app.use("/api/v1/admin/security", securityRoutes);
    app.use("/api/v1/admin/audit-logs", auditLogRoutes);
    app.use("/api/v1/admin/reports", adminReportRoutes);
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