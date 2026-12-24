import { GraphQLError } from "graphql";
import { isWithinQueryBudget } from "./queryBudget.core.js";

export const financeBudgetPlugin = {
  async requestDidStart() {
    return {
      async didResolveOperation({ operation, document }) {
        if (!isWithinQueryBudget(operation, document)) {
          throw new GraphQLError("Query exceeds the selection limit", {
            extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
          });
        }
      },
      async willSendResponse({ response }) {
        response.http.headers.set("cache-control", "no-store");
      },
    };
  },
};
