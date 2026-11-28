/**
 * Small recursive-descent arithmetic parser.
 * Supports finite decimal literals, parentheses, unary +/- and + - * /.
 * No JavaScript evaluation, identifiers, property access, or function calls.
 */
export function calculateExpression(expression) {
  if (typeof expression !== "string" || expression.length === 0 || expression.length > 256) {
    throw new Error("Expression must be a non-empty string of at most 256 characters.");
  }
  const tokens = expression.match(/\s*(?:\d+(?:\.\d*)?|\.\d+|[()+\-*/])\s*/g) || [];
  if (tokens.join("").trim() !== expression.trim() || tokens.length > 128) {
    throw new Error("Expression contains unsupported characters or is too complex.");
  }
  const normalized = tokens.map((token) => token.trim()).filter(Boolean);
  let index = 0;
  const peek = () => normalized[index];
  const consume = () => normalized[index++];

  function primary() {
    if (peek() === "(") {
      consume();
      const value = additive();
      if (consume() !== ")") throw new Error("Missing closing parenthesis.");
      return value;
    }
    const token = consume();
    if (typeof token !== "string" || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) {
      throw new Error("Expected a number.");
    }
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error("Number is outside the supported range.");
    return value;
  }
  function unary() {
    if (peek() === "+") { consume(); return unary(); }
    if (peek() === "-") { consume(); return -unary(); }
    return primary();
  }
  function multiplicative() {
    let value = unary();
    while (peek() === "*" || peek() === "/") {
      const operator = consume();
      const right = unary();
      if (operator === "/" && right === 0) throw new Error("Division by zero is not allowed.");
      value = operator === "*" ? value * right : value / right;
      if (!Number.isFinite(value)) throw new Error("Calculation result is outside the supported range.");
    }
    return value;
  }
  function additive() {
    let value = multiplicative();
    while (peek() === "+" || peek() === "-") {
      const operator = consume();
      const right = multiplicative();
      value = operator === "+" ? value + right : value - right;
      if (!Number.isFinite(value)) throw new Error("Calculation result is outside the supported range.");
    }
    return value;
  }
  const result = additive();
  if (index !== normalized.length) throw new Error("Expression contains unexpected tokens.");
  return result;
}
