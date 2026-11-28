import test from "node:test";
import assert from "node:assert/strict";
import { calculateExpression } from "../lib/safe-math.js";

test("calculates arithmetic with precedence and parentheses", () => {
  assert.equal(calculateExpression("(5 * 2) + 10 / 2"), 15);
  assert.equal(calculateExpression("-3 + 2 * 4"), 5);
  assert.equal(calculateExpression("-(2 + 3) * 2"), -10);
});

test("rejects executable syntax and identifiers", () => {
  for (const expression of ["process.exit()", "1;globalThis.x=1", "2 ** 3", "1 + alert(1)", "1abc"]) {
    assert.throws(() => calculateExpression(expression));
  }
});

test("rejects division by zero, malformed input, and oversized expressions", () => {
  assert.throws(() => calculateExpression("1 / 0"), /Division by zero/);
  assert.throws(() => calculateExpression("(1 + 2"), /Missing closing/);
  assert.throws(() => calculateExpression("1 +"));
  assert.throws(() => calculateExpression("1".repeat(257)), /256/);
});
