import { groupedMoney, dateTimeIST, sourceLabel } from "./statementFormat.js";

// A4 595x842 pt. Fixed rows and margins intentionally avoid implicit flow/page breaks.
const PAGE_WIDTH = 595.28, PAGE_HEIGHT = 841.89;
const LEFT = 38, RIGHT = PAGE_WIDTH - 38, WIDTH = RIGHT - LEFT;
const HEADER_Y = 237, CONTINUED_HEADER_Y = 112;
const ROW_H = 26, TABLE_HEAD_H = 24, FOOTER_Y = 780;
const FIRST_CAP = Math.floor((FOOTER_Y - 16 - HEADER_Y - TABLE_HEAD_H) / ROW_H);
const NEXT_CAP = Math.floor((FOOTER_Y - 16 - CONTINUED_HEADER_Y - TABLE_HEAD_H) / ROW_H);

export function planStatementPages(items) {
  const pages = [items.slice(0, FIRST_CAP)];
  for (let i = FIRST_CAP; i < items.length; i += NEXT_CAP) pages.push(items.slice(i, i + NEXT_CAP));
  return pages;
}
const ink = "#0F172A", sub = "#52647A", green = "#0F766E", line = "#DCE6EA";
const columns = [92, 154, 85, 85, WIDTH - 416];

function text(doc, value, x, y, width, { size = 9, bold = false, color = ink, align = "left" } = {}) {
  const content = String(value);
  doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color);
  // Use actual font width and shrink, without relying on line wrapping.
  while (doc.widthOfString(content) > width && size > 6) {
    size -= 0.25; doc.fontSize(size);
  }
  if (doc.widthOfString(content) > width) throw new Error("Statement text exceeds PDF column");
  const start = align === "right" ? x + width - doc.widthOfString(content) : x;
  doc.text(content, start, y, { lineBreak: false });
}
function box(doc, x, y, w, h, fill) { doc.roundedRect(x, y, w, h, 7).fill(fill); }
function rule(doc, y) { doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(0.6).strokeColor(line).stroke(); }
function top(doc, statement, first) {
  const { range, walletLabel, generatedAt, currency } = statement;
  text(doc, "FinFlow", LEFT, 36, 200, { size: 25, bold: true, color: green });
  text(doc, first ? "WALLET STATEMENT" : "WALLET STATEMENT / CONTINUED", LEFT + 200, 44, WIDTH - 200,
    { color: sub, bold: true, size: 9, align: "right" });
  text(doc, `${range.from} to ${range.to} | ${currency} | Asia/Kolkata (IST)`, LEFT, 75, WIDTH, { size: 10, bold: true });
  text(doc, walletLabel + "   |   Generated " + dateTimeIST(generatedAt).slice(0, 19) + " IST",
    LEFT, 91, WIDTH, { size: 8, color: sub });
  if (!first) return;
  const s = statement.summary;
  const gap = 10, cardW = (WIDTH - gap) / 2;
  [
    ["OPENING BALANCE", s.openingBalancePaise, "#F0F5F6", ink],
    ["TOTAL CREDITS", s.creditPaise, "#E6F6EF", green],
    ["TOTAL DEBITS", s.debitPaise, "#FFF3E7", "#9A3412"],
    ["CLOSING BALANCE", s.closingBalancePaise, "#17413C", "#FFFFFF"],
  ].forEach(([label, paise, background, color], index) => {
    const x = LEFT + (index % 2) * (cardW + gap), y = 113 + Math.floor(index / 2) * 52;
    box(doc, x, y, cardW, 46, background);
    text(doc, label, x + 10, y + 7, cardW - 20, { size: 8, bold: true, color: index === 3 ? "#C5E8DF" : sub });
    text(doc, currency + " " + groupedMoney(paise), x + 10, y + 22, cardW - 20, { size: 14, bold: true, color });
  });
  text(doc, `${s.transactionCount} committed transactions`, LEFT, 220, WIDTH, { size: 9, color: sub });
}
function columnPositions() {
  let x = LEFT;
  return columns.map(w => { const pos = { x, w }; x += w; return pos; });
}
function tableHeader(doc, y) {
  box(doc, LEFT, y, WIDTH, TABLE_HEAD_H, "#E8F1F2");
  const labels = ["Date / time (IST)", "Details / reference", "Credit", "Debit", "Balance"];
  columnPositions().forEach(({ x, w }, i) =>
    text(doc, labels[i], x + 5, y + 7, w - 10, { size: 8, bold: true, color: sub, align: i >= 2 ? "right" : "left" }));
}
function row(doc, item, y, index) {
  if (index % 2 === 0) doc.rect(LEFT, y, WIDTH, ROW_H).fill("#F8FAFC");
  const [date, details, credit, debit, balance] = columnPositions();
  const timestamp = dateTimeIST(item.createdAt);
  text(doc, timestamp.slice(0, 10), date.x + 5, y + 4, date.w - 10, { size: 8, bold: true });
  text(doc, timestamp.slice(11, 19), date.x + 5, y + 15, date.w - 10, { size: 7.5, color: sub });
  text(doc, sourceLabel(item.source, item.direction), details.x + 5, y + 4, details.w - 10, { size: 8, bold: true });
  text(doc, item.reference, details.x + 5, y + 15, details.w - 10, { size: 6.9, color: sub });
  text(doc, item.direction === "CREDIT" ? groupedMoney(item.amountPaise) : "-", credit.x + 5, y + 8, credit.w - 10, { align: "right", size: 8.5, color: green });
  text(doc, item.direction === "DEBIT" ? groupedMoney(item.amountPaise) : "-", debit.x + 5, y + 8, debit.w - 10, { align: "right", size: 8.5, color: "#9A3412" });
  text(doc, groupedMoney(item.balanceAfterPaise), balance.x + 5, y + 8, balance.w - 10, { align: "right", size: 8.5, bold: true });
}
function footer(doc, page, count) {
  rule(doc, FOOTER_Y);
  text(doc, "FinFlow learning project - simulated wallet activity; not a bank statement.", LEFT, FOOTER_Y + 9, WIDTH - 80, { color: sub, size: 7.5 });
  text(doc, `Page ${page} / ${count}`, RIGHT - 80, FOOTER_Y + 9, 80, { color: sub, size: 8, align: "right" });
}

// Dependency injected for tests. Controller supplies PDFKit's PDFDocument.
export function renderStatementPdf(PDFDocument, statement) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: LEFT, autoFirstPage: false,
      info: { Title: "FinFlow wallet statement", Author: "FinFlow", Subject: "Simulated wallet activity" } });
    const chunks = [];
    doc.on("data", chunk => chunks.push(chunk));
    doc.once("end", () => resolve(Buffer.concat(chunks)));
    doc.once("error", reject);
    try {
      const pages = planStatementPages(statement.items);
      pages.forEach((items, i) => {
        doc.addPage({ size: [PAGE_WIDTH, PAGE_HEIGHT], margin: LEFT });
        top(doc, statement, i === 0);
        const y = i === 0 ? HEADER_Y : CONTINUED_HEADER_Y;
        tableHeader(doc, y);
        if (!items.length) {
          text(doc, "No committed transactions in this date range.", LEFT + 8, y + TABLE_HEAD_H + 14, WIDTH - 16, { color: sub, size: 10 });
        }
        items.forEach((item, j) => row(doc, item, y + TABLE_HEAD_H + ROW_H * j, j));
        footer(doc, i + 1, pages.length);
      });
      doc.end();
    } catch (error) { doc.destroy(); reject(error); }
  });
}
