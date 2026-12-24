export const financeTypeDefs = /* GraphQL */ `
  """
  A non-negative integer serialized as a JSON number (within JavaScript's safe
  integer range). Unlike GraphQL Int, this supports totals above 2^31-1.
  """
  scalar SafeInteger

  enum LedgerDirection { CREDIT DEBIT }
  enum TransferDirection { SENT RECEIVED }
  enum CommittedStatus { SUCCESS }

  type FinancePagination {
    page: Int!
    limit: Int!
    hasPreviousPage: Boolean!
    hasNextPage: Boolean!
  }

  type WalletSummary {
    id: ID!
    currency: String!
    balancePaise: SafeInteger!
    totalCreditedPaise: SafeInteger!
    totalDebitedPaise: SafeInteger!
    transactionCount: SafeInteger!
    simulationEnabled: Boolean!
    createdAt: String!
  }

  type WalletLedgerEntry {
    reference: ID!
    direction: LedgerDirection!
    source: String!
    status: CommittedStatus!
    currency: String!
    amountPaise: SafeInteger!
    balanceAfterPaise: SafeInteger!
    createdAt: String!
  }

  type WalletTransactionPage {
    items: [WalletLedgerEntry!]!
    pagination: FinancePagination!
  }

  type SavedBeneficiary {
    id: ID!
    nickname: String!
    email: String!
    createdAt: String!
    updatedAt: String!
  }

  type SavedBeneficiaryPage {
    items: [SavedBeneficiary!]!
    pagination: FinancePagination!
  }

  type WalletTransfer {
    reference: ID!
    direction: TransferDirection!
    counterparty: String!
    recipientEmail: String
    amountPaise: SafeInteger!
    currency: String!
    status: CommittedStatus!
    balanceAfterPaise: SafeInteger!
    ledgerReference: ID!
    createdAt: String!
  }

  type WalletTransferPage {
    items: [WalletTransfer!]!
    pagination: FinancePagination!
  }

  extend type Query {
    myWallet: WalletSummary!
    myTransactions(page: Int = 1, limit: Int = 10, direction: LedgerDirection,
      reference: String, from: String, to: String): WalletTransactionPage!
    myTransaction(reference: ID!): WalletLedgerEntry
    myBeneficiaries(page: Int = 1, limit: Int = 12, search: String): SavedBeneficiaryPage!
    myBeneficiary(id: ID!): SavedBeneficiary
    myTransfers(page: Int = 1, limit: Int = 10, direction: TransferDirection): WalletTransferPage!
    myTransfer(reference: ID!): WalletTransfer
    myTransferByKey(key: ID!): WalletTransfer
  }
`;
