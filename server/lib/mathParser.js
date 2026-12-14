const MATH_FUNCS = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  ceil: Math.ceil,
  floor: Math.floor,
  round: Math.round,
  log: Math.log,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
};

const MATH_CONSTANTS = {
  pi: Math.PI,
  e: Math.E,
};

export function evaluateMathExpression(rawExpr) {
  const expr = String(rawExpr || "").trim();
  if (!expr) throw new Error("Expression is required.");
  if (expr.length > 120) throw new Error("Expression exceeds 120 character limit.");

  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let numStr = "";
      let dotCount = 0;
      while (i < expr.length && ((expr[i] >= "0" && expr[i] <= "9") || expr[i] === ".")) {
        if (expr[i] === ".") dotCount++;
        if (dotCount > 1) throw new Error("Invalid number format.");
        numStr += expr[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error("Invalid number.");
      tokens.push({ type: "number", value: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = "";
      while (i < expr.length && /[a-zA-Z0-9_.]/.test(expr[i])) {
        ident += expr[i++];
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }
    if (ch === "*" && expr[i + 1] === "*") {
      tokens.push({ type: "op", value: "^" });
      i += 2;
      continue;
    }
    if ("+-*/%^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    throw new Error(`Unexpected character '${ch}'.`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression() {
    let left = parseTerm();
    while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek()?.type === "op" && ["*", "/", "%"].includes(peek().value)) {
      const op = consume().value;
      const right = parsePower();
      if (op === "*") left *= right;
      else if (op === "/") {
        if (right === 0) throw new Error("Division by zero.");
        left /= right;
      } else {
        if (right === 0) throw new Error("Modulo by zero.");
        left %= right;
      }
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek()?.type === "op" && peek().value === "^") {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const val = parseUnary();
      return op === "-" ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression.");
    if (tok.type === "number") {
      consume();
      return tok.value;
    }
    if (tok.type === "lparen") {
      consume();
      const val = parseExpression();
      if (peek()?.type !== "rparen") throw new Error("Missing closing parenthesis.");
      consume();
      return val;
    }
    if (tok.type === "ident") {
      consume();
      const lower = tok.value.toLowerCase();
      const name = lower.startsWith("math.") ? lower.slice(5) : lower;
      if (Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, name)) {
        return MATH_CONSTANTS[name];
      }
      if (Object.prototype.hasOwnProperty.call(MATH_FUNCS, name)) {
        if (peek()?.type !== "lparen") {
          throw new Error(`Function '${name}' requires parentheses.`);
        }
        consume();
        const arg = parseExpression();
        if (peek()?.type !== "rparen") {
          throw new Error(`Missing closing parenthesis for '${name}'.`);
        }
        consume();
        return MATH_FUNCS[name](arg);
      }
      throw new Error(`Unknown identifier '${tok.value}'.`);
    }
    throw new Error("Unexpected token in expression.");
  }

  const result = parseExpression();
  if (pos !== tokens.length) {
    throw new Error("Unexpected trailing tokens.");
  }
  if (typeof result !== "number" || !Number.isFinite(result)) {
    throw new Error("Result is not a finite number.");
  }
  return result;
}
