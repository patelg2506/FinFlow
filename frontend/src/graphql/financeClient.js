import { ApolloClient, HttpLink, InMemoryCache } from "@apollo/client";
import apiClient from "../services/apiClient";

// Use the existing Axios request/response interceptors and refresh-token flow,
// not a second independent refresh implementation.
export function createFinanceApolloClient(expectedUserId, getCurrentUserId) {
  const uri = new URL(import.meta.env.VITE_GRAPHQL_URL || "http://localhost:5000/graphql", window.location.origin).href;

  const link = new HttpLink({
    uri,
    useGETForQueries: false,
    fetch: async (url, options = {}) => {
      if (getCurrentUserId() !== expectedUserId) throw new Error("Session has changed. Sign in again.");
      try {
        const response = await apiClient.request({
          url: String(url),
          method: options.method || "POST",
          data: options.body,
          headers: Object.fromEntries(new Headers(options.headers)),
          signal: options.signal,
        });
        if (getCurrentUserId() !== expectedUserId) throw new Error("Session has changed. Sign in again.");
        return new Response(JSON.stringify(response.data), {
          status: response.status,
          headers: { "Content-Type": "application/json" },
        });
      } catch (error) {
        if (getCurrentUserId() !== expectedUserId) throw new Error("Session has changed. Sign in again.");
        // Preserve GraphQL/HTTP error bodies after Axios finishes any 401 refresh retry.
        if (error.response) return new Response(JSON.stringify(error.response.data), {
          status: error.response.status,
          headers: { "Content-Type": "application/json" },
        });
        throw error;
      }
    },
  });

  return new ApolloClient({
    link,
    cache: new InMemoryCache(),
    // Private finance data must not outlive the authenticated screen/account.
    queryDeduplication: false,
    defaultOptions: {
      watchQuery: { fetchPolicy: "no-cache", errorPolicy: "none", notifyOnNetworkStatusChange: true },
      query: { fetchPolicy: "no-cache", errorPolicy: "none" },
    },
  });
}
