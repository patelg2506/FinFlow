import { gql } from "graphql-tag";

export const typeDefs = gql`
  type ServerInfo {
    application: String!
    version: String!
    environment: String!
    status: String!
  }

  type Query {
    serverInfo: ServerInfo!
  }
`;