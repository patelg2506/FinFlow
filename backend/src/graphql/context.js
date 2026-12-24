import { authenticate } from "../middleware/auth.middleware.js";

// Preserve public serverInfo, and reuse the exact REST authentication middleware
// (including any Step 11 authVersion changes). Invalid/expired provided tokens
// get the existing HTTP 401 response, which the shared Axios client can refresh.
export function optionalGraphQLAuth(req, res, next) {
  res.set("Cache-Control", "no-store");
  if (req.headers.authorization === undefined) return next();
  return authenticate(req, res, next);
}

export async function createGraphQLContext({ req }) {
  return { user: req.user ?? null };
}
