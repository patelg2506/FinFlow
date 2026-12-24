import { safeDbInteger } from "../utils/walletMoney.js";
import { DAY_MS } from "../validations/analytics.validation.js";

function add(a, b) {
  const sum = a + b;
  if (!Number.isSafeInteger(sum)) throw new Error("Unsafe analytics total");
  return sum;
}

function bucketKeys({ from, to, groupBy }) {
  const result = [];
  if (groupBy === "day") {
    for (let ms = Date.parse(from + "T00:00:00Z"); ms <= Date.parse(to + "T00:00:00Z"); ms += DAY_MS) {
      result.push(new Date(ms).toISOString().slice(0, 10));
    }
  } else {
    const date = new Date(from.slice(0, 7) + "-01T00:00:00Z");
    while (date.toISOString().slice(0, 10) <= to) {
      result.push(date.toISOString().slice(0, 10));
      date.setUTCMonth(date.getUTCMonth() + 1);
    }
  }
  return result;
}

function metric() {
  return { creditPaise: 0, debitPaise: 0, creditCount: 0, debitCount: 0, transactionCount: 0 };
}

function accumulate(target, direction, amount, count) {
  if (direction === "CREDIT") {
    target.creditPaise = add(target.creditPaise, amount);
    target.creditCount = add(target.creditCount, count);
  } else if (direction === "DEBIT") {
    target.debitPaise = add(target.debitPaise, amount);
    target.debitCount = add(target.debitCount, count);
  } else throw new Error("Unexpected ledger direction");
  target.transactionCount = add(target.transactionCount, count);
}

export function aggregateAnalytics(filters, rows, openingBalancePaise) {
  const buckets = new Map(bucketKeys(filters).map(period => [period, { period, ...metric() }]));
  const sources = new Map();
  const summary = metric();
  for (const row of rows) {
    const item = buckets.get(row.period);
    if (!item) throw new Error("Unexpected analytics period");
    const amount = safeDbInteger(row.total_paise);
    const count = safeDbInteger(row.tx_count);
    if (!sources.has(row.source)) sources.set(row.source, { source: row.source, ...metric() });
    accumulate(item, row.direction, amount, count);
    accumulate(summary, row.direction, amount, count);
    accumulate(sources.get(row.source), row.direction, amount, count);
  }
  const opening = safeDbInteger(openingBalancePaise);
  let closing = opening;
  const series = [...buckets.values()].map(bucket => {
    const netPaise = bucket.creditPaise - bucket.debitPaise;
    closing = add(closing, netPaise);
    if (closing < 0) throw new Error("Ledger balance is inconsistent");
    return { ...bucket, netPaise, closingBalancePaise: closing };
  });
  return {
    summary: { ...summary, netPaise: summary.creditPaise - summary.debitPaise,
      openingBalancePaise: opening, closingBalancePaise: closing },
    series,
    bySource: [...sources.values()].sort((a, b) => b.debitPaise - a.debitPaise || b.creditPaise - a.creditPaise || a.source.localeCompare(b.source)),
  };
}

function recentDto(row) {
  return {
    reference: row.reference, direction: row.direction, source: row.source,
    amountPaise: safeDbInteger(row.amount_paise), balanceAfterPaise: safeDbInteger(row.balance_after_paise),
    createdAt: new Date(Math.round(Number(row.created_epoch) * 1000)).toISOString(),
  };
}

function rangeDto({ from, to, days, groupBy, timezone }) {
  return { from, to, days, groupBy, timezone };
}

// Read a consistent InnoDB snapshot; don't lock wallet rows or create a wallet.
// All SQL values are parameters except the date format chosen from fixed constants.
export function createAnalyticsService(pool) {
  async function overview(userId, filters) {
    const connection = await pool.getConnection();
    let started = false;
    let discard = false;
    try {
      await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
      started = true;

      const [wallets] = await connection.execute(
        "SELECT id, currency, balance_paise FROM wallets WHERE user_id = ? LIMIT 1",
        [userId]
      );

      let result;
      if (!wallets.length) {
        result = {
          currency: "INR", currentBalancePaise: 0, range: rangeDto(filters),
          ...aggregateAnalytics(filters, [], 0), recentTransactions: [],
        };
      } else {
        const wallet = wallets[0];
        // Historical beginning balance is the latest committed entry before the selected interval.
        const [opening] = await connection.execute(
          `SELECT balance_after_paise FROM wallet_transactions
           WHERE wallet_id = ? AND created_at < FROM_UNIXTIME(?)
           ORDER BY created_at DESC, id DESC LIMIT 1`,
          [wallet.id, filters.fromEpoch]
        );

        // UNIX_TIMESTAMP returns epoch time from TIMESTAMP. Convert to a naive IST
        // calendar DATETIME explicitly; this avoids grouping by the DB session timezone.
        const format = filters.groupBy === "month" ? "%Y-%m-01" : "%Y-%m-%d";
        const [rows] = await connection.execute(
          `SELECT DATE_FORMAT(TIMESTAMPADD(SECOND, FLOOR(UNIX_TIMESTAMP(created_at)) + 19800,
             '1970-01-01 00:00:00'), '${format}') AS period,
             direction, source, SUM(amount_paise) AS total_paise, COUNT(*) AS tx_count
           FROM wallet_transactions
           WHERE wallet_id = ? AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)
           GROUP BY period, direction, source ORDER BY period`,
          [wallet.id, filters.fromEpoch, filters.untilEpoch]
        );

        const [recent] = await connection.execute(
          `SELECT reference, direction, source, amount_paise, balance_after_paise,
             UNIX_TIMESTAMP(created_at) AS created_epoch
           FROM wallet_transactions
           WHERE wallet_id = ? AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)
           ORDER BY created_at DESC, id DESC LIMIT 5`,
          [wallet.id, filters.fromEpoch, filters.untilEpoch]
        );

        result = {
          currency: wallet.currency, currentBalancePaise: safeDbInteger(wallet.balance_paise),
          range: rangeDto(filters),
          ...aggregateAnalytics(filters, rows, opening.length ? safeDbInteger(opening[0].balance_after_paise) : 0),
          recentTransactions: recent.map(recentDto),
        };
      }

      await connection.commit();
      return result;
    } catch (error) {
      if (started) {
        try { await connection.rollback(); }
        catch { discard = true; connection.destroy(); }
      } else {
        // Don't reuse a connection if setting up its transaction failed.
        discard = true; connection.destroy();
      }
      throw error;
    } finally {
      if (!discard) connection.release();
    }
  }
  return { overview };
}
