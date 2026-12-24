import test from "node:test";
import assert from "node:assert/strict";
import { renderStatementPdf, planStatementPages } from "../src/utils/statementPdf.js";

let PDFDocument;
try { ({default: PDFDocument}=await import("pdfkit")); }
catch (error) { if (error.code!=="ERR_MODULE_NOT_FOUND") throw error; }

test("PDFKit returns an actual multipage PDF", { skip: !PDFDocument, timeout: 15000 }, async () => {
  const items=Array.from({length:70},(_,i)=>({
    reference:`00000000-1111-4111-8111-${String(i).padStart(12,"0")}`,
    source:"DEMO_TOPUP",direction:"CREDIT",amountPaise:100,balanceAfterPaise:100*(i+1),
    createdAt:"2026-12-01T00:00:00.000Z",
  }));
  const statement={range:{from:"2026-12-01",to:"2026-12-23"},currency:"INR",walletLabel:"Wallet ending AAAAAAAA",
    generatedAt:"2026-12-24T10:00:00.000Z",summary:{openingBalancePaise:0,creditPaise:7000,debitPaise:0,closingBalancePaise:7000,transactionCount:70},items};
  const pdf=await renderStatementPdf(PDFDocument,statement);
  const raw=pdf.toString("latin1");
  assert.ok(raw.startsWith("%PDF-"));
  assert.match(raw,/%%EOF\s*$/);
  assert.equal((raw.match(/\/Type\s*\/Page\b/g)||[]).length,planStatementPages(items).length);
});
