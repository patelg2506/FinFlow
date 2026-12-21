import { useEffect, useState } from "react";
import { useQuery } from "@apollo/client";
import { CheckCircle2, AlertCircle, LoaderCircle } from "lucide-react";

import apiClient from "../../services/apiClient";
import { SERVER_INFO_QUERY } from "../../graphql/queries";

function BackendStatus() {
  const [restStatus, setRestStatus] = useState("LOADING");
  const [restError, setRestError] = useState("");

  const {
    data,
    loading,
    error
  } = useQuery(SERVER_INFO_QUERY);

  useEffect(() => {
    let active = true;

    apiClient
      .get("/health")
      .then((response) => {
        if (active) {
          setRestStatus(response.data.services?.api || "UP");
        }
      })
      .catch((err) => {
        if (active) {
          setRestStatus("DOWN");
          setRestError(
            err.response?.data?.message || "REST API unavailable"
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const graphqlStatus = loading
    ? "LOADING"
    : error
      ? "DOWN"
      : data?.serverInfo?.status || "UNKNOWN";

  const StatusItem = ({ label, status }) => (
    <div className="backend-status-item">
      <div>
        {status === "LOADING" ? (
          <LoaderCircle className="status-loading" size={17} />
        ) : status === "UP" || status === "RUNNING" ? (
          <CheckCircle2 className="status-success" size={17} />
        ) : (
          <AlertCircle className="status-error" size={17} />
        )}
        <span>{label}</span>
      </div>

      <strong>{status}</strong>
    </div>
  );

  return (
    <section className="backend-status-card">
      <div className="section-header">
        <div>
          <h3>System Connectivity</h3>
          <p>Live backend integration status</p>
        </div>
      </div>

      <StatusItem label="REST API" status={restStatus} />
      <StatusItem label="GraphQL API" status={graphqlStatus} />

      {restError && (
        <p className="connection-error">{restError}</p>
      )}

      {error && (
        <p className="connection-error">
          GraphQL API unavailable
        </p>
      )}
    </section>
  );
}

export default BackendStatus;