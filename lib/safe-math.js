const TOKEN_PATTERN = /\s*(?:\d+(?:\.\d*)?|\.\d+|[()+*/-])\s*/y;

function validateExpressionType(expression) {
  if (typeof expression !== "string") {
    throw new Error("Expression must be a string.");
  }
}

function validateExpressionLength(expression) {
  if (expression.length === 0) {
    throw new Error("Expression must not be empty.");
  }
  if (expression.length > 256) {
    throw new Error("Expression must be at most 256 characters.");
  }
}

function validateExpressionInput(expression) {
  validateExpressionType(expression);
  validateExpressionLength(expression);
}

function readNextToken(expression, position) {
  TOKEN_PATTERN.lastIndex = position;
  const match = TOKEN_PATTERN.exec(expression);
  if (!match) {
    throw new Error("Expression contains unsupported characters.");
  }
  return {
    value: match[0].trim(),
    nextPosition: TOKEN_PATTERN.lastIndex,
  };
}

function tokenize(expression) {
  validateExpressionInput(expression);
  const tokens = [];
  let position = 0;

  while (position < expression.length) {
    const next = readNextToken(expression, position);
    if (next.value) tokens.push(next.value);
    position = next.nextPosition;

    if (tokens.length > 128) {
      throw new Error("Expression is too complex.");
    }
  }

  return tokens;
}

function peek(cursor) {
  return cursor.tokens[cursor.index];
}

function consume(cursor) {
  return cursor.tokens[cursor.index++];
}

function assertFinite(value) {
  if (!Number.isFinite(value)) {
    throw new Error("Calculation result is outside the supported range.");
  }
  return value;
}

function parsePrimary(cursor) {
  if (peek(cursor) === "(") {
    consume(cursor);
    const value = parseSum(cursor);
    if (consume(cursor) !== ")") throw new Error("Missing closing parenthesis.");
    return value;
  }
  const token = consume(cursor);
  if (typeof token !== "string" || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) {
    throw new Error("Expected a number.");
  }
  return assertFinite(Number(token));
}

function parseUnary(cursor) {
  const operator = peek(cursor);
  if (operator === "+") {
    consume(cursor);
    return parseUnary(cursor);
  }
  if (operator === "-") {
    consume(cursor);
    return -parseUnary(cursor);
  }
  return parsePrimary(cursor);
}

function applyProduct(left, operator, right) {
  if (operator === "/" && right === 0) {
    throw new Error("Division by zero is not allowed.");
  }
  return assertFinite(operator === "*" ? left * right : left / right);
}

function parseProduct(cursor) {
  let value = parseUnary(cursor);
  while (peek(cursor) === "*" || peek(cursor) === "/") {
    value = applyProduct(value, consume(cursor), parseUnary(cursor));
  }
  return value;
}

function applySum(left, operator, right) {
  return assertFinite(operator === "+" ? left + right : left - right);
}

function parseSum(cursor) {
  let value = parseProduct(cursor);
  while (peek(cursor) === "+" || peek(cursor) === "-") {
    value = applySum(value, consume(cursor), parseProduct(cursor));
  }
  return value;
}

/** Safe arithmetic parser: decimal literals, parentheses, unary signs, + - * /. */
export function calculateExpression(expression) {
  const cursor = { tokens: tokenize(expression), index: 0 };
  const result = parseSum(cursor);
  if (cursor.index !== cursor.tokens.length) {
    throw new Error("Expression contains unexpected tokens.");
  }
  return result;
}
