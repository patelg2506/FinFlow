import { gql } from "@apollo/client";

const PAGINATION = gql`
  fragment FinancePageFields on FinancePagination {
    page limit hasPreviousPage hasNextPage
  }
`;
const LEDGER = gql`
  fragment LedgerFields on WalletLedgerEntry {
    reference direction source status currency amountPaise balanceAfterPaise createdAt
  }
`;
const BENEFICIARY = gql`
  fragment BeneficiaryFields on SavedBeneficiary {
    id nickname email createdAt updatedAt
  }
`;
const TRANSFER = gql`
  fragment TransferFields on WalletTransfer {
    reference direction counterparty recipientEmail amountPaise currency status
    balanceAfterPaise ledgerReference createdAt
  }
`;

export const WALLET_QUERY = gql`
  query FinancialWallet {
    myWallet {
      id currency balancePaise totalCreditedPaise totalDebitedPaise
      transactionCount simulationEnabled createdAt
    }
  }
`;

export const TRANSACTIONS_QUERY = gql`
  query FinancialTransactions($page: Int!, $limit: Int!, $direction: LedgerDirection,
    $reference: String, $from: String, $to: String) {
    myTransactions(page: $page, limit: $limit, direction: $direction, reference: $reference, from: $from, to: $to) {
      items { ...LedgerFields }
      pagination { ...FinancePageFields }
    }
  }
  ${LEDGER}
  ${PAGINATION}
`;

export const BENEFICIARIES_QUERY = gql`
  query FinancialBeneficiaries($page: Int!, $limit: Int!, $search: String) {
    myBeneficiaries(page: $page, limit: $limit, search: $search) {
      items { ...BeneficiaryFields }
      pagination { ...FinancePageFields }
    }
  }
  ${BENEFICIARY}
  ${PAGINATION}
`;

export const TRANSFERS_QUERY = gql`
  query FinancialTransfers($page: Int!, $limit: Int!, $direction: TransferDirection) {
    myTransfers(page: $page, limit: $limit, direction: $direction) {
      items { ...TransferFields }
      pagination { ...FinancePageFields }
    }
  }
  ${TRANSFER}
  ${PAGINATION}
`;

export const TRANSACTION_DETAIL_QUERY = gql`
  query FinancialTransaction($id: ID!) { myTransaction(reference: $id) { ...LedgerFields } }
  ${LEDGER}
`;
export const BENEFICIARY_DETAIL_QUERY = gql`
  query FinancialBeneficiary($id: ID!) { myBeneficiary(id: $id) { ...BeneficiaryFields } }
  ${BENEFICIARY}
`;
export const TRANSFER_DETAIL_QUERY = gql`
  query FinancialTransfer($id: ID!) { myTransfer(reference: $id) { ...TransferFields } }
  ${TRANSFER}
`;
