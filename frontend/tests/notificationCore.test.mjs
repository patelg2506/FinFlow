import test from "node:test";
import assert from "node:assert/strict";
import { notificationTitle, notificationMoney, badgeLabel, resolveSocketOrigin } from "../src/features/notifications/notificationCore.js";

test("notification type and amount formatting", () => {
  assert.equal(notificationTitle("TRANSFER_RECEIVED"), "Money received");
  assert.equal(notificationTitle("TRANSFER_SENT"), "Money sent");
  assert.equal(notificationMoney(250050), "₹2,500.50");
});
test("badge caps at 99+", () => {
  assert.equal(badgeLabel(undefined), "0"); assert.equal(badgeLabel(42), "42"); assert.equal(badgeLabel(100), "99+");
});
test("socket URL uses API origin, not REST namespace", () => {
  assert.equal(resolveSocketOrigin("http://localhost:5000/api/v1", "http://localhost:5173"), "http://localhost:5000");
  assert.equal(resolveSocketOrigin("/api/v1", "https://example.com"), "https://example.com");
});
