
import React from "react";
import ReactDOM from "react-dom/client";

import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { ApolloProvider } from "@apollo/client";
import { Toaster } from "react-hot-toast";

import { store } from "./app/store";
import { setupInterceptors } from "./services/apiClient";
import { apolloClient } from "./graphql/client";

import AuthInitializer from "./features/auth/AuthInitializer";
import App from "./App";

import "./styles/global.css";
import "./styles/layout.css";
import "./styles/dashboard.css";

setupInterceptors(store);

ReactDOM.createRoot(
  document.getElementById("root")
).render(
  <React.StrictMode>
    <Provider store={store}>
      <ApolloProvider client={apolloClient}>
        <BrowserRouter>

          <AuthInitializer>
            <App />
          </AuthInitializer>

          <Toaster
            position="top-right"
            reverseOrder={false}
            toastOptions={{
              duration: 3500,
              style: {
                borderRadius: "10px",
                padding: "14px 18px",
                fontSize: "14px",
                background: "#ffffff",
                color: "#0f172a",
              },
            }}
          />

        </BrowserRouter>
      </ApolloProvider>
    </Provider>
  </React.StrictMode>
);
