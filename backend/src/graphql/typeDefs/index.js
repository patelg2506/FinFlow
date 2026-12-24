import { gql } from "graphql-tag";

import { financeTypeDefs } from "./finance.typeDefs.js";

const baseTypeDefs = gql`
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

export const typeDefs = [
  baseTypeDefs,
  financeTypeDefs,
];