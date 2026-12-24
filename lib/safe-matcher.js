'use strict';

/**
 * Pure-JS zero-dependency linear-time Thompson NFA regex engine and
 * dynamic-programming glob matcher.
 *
 * Mirrors `rust-core/src/regex_engine.rs` so pure-Node fallback mode has
 * O(n * m) time guarantees and behavioral parity with the Rust core.
 */

const MAX_REGEX_LENGTH = 1024;
const MAX_GLOB_LENGTH = 200;
const MAX_NFA_INSTRUCTIONS = 4096;
const MAX_REPEAT_BOUND = 64;

// NFA instruction opcodes
const OP_CHAR = 0;
const OP_ANY = 1;
const OP_CLASS = 2;
const OP_START_ANCHOR = 3;
const OP_END_ANCHOR = 4;
const OP_WORD_BOUNDARY = 5;
const OP_SPLIT = 6;
const OP_JUMP = 7;
const OP_MATCH = 8;

const UNICODE_WORD_RE = /[\p{L}\p{N}_]/u;

function isWordChar(ch) {
  const code = ch.charCodeAt(0);
  if (code <= 127) {
    return (
      (code >= 48 && code <= 57) || // 0-9
      (code >= 65 && code <= 90) || // A-Z
      code === 95 || // _
      (code >= 97 && code <= 122) // a-z
    );
  }
  return UNICODE_WORD_RE.test(ch);
}

function atWordBoundary(chars, pos) {
  const left = pos > 0 && isWordChar(chars[pos - 1]);
  const right = pos < chars.length && isWordChar(chars[pos]);
  return left !== right;
}

// ---------------------------------------------------------------------------
// Regex Parser (recursive descent -> AST)
// ---------------------------------------------------------------------------
class RegexParser {
  constructor(chars) {
    this.chars = chars;
    this.pos = 0;
  }

  peek(offset = 0) {
    const idx = this.pos + offset;
    return idx < this.chars.length ? this.chars[idx] : undefined;
  }

  parseAlt() {
    const branches = [this.parseConcat()];
    while (this.peek() === '|') {
      this.pos += 1;
      branches.push(this.parseConcat());
    }
    return branches.length === 1 ? branches[0] : { type: 'alt', branches };
  }

  parseConcat() {
    const items = [];
    while (this.pos < this.chars.length) {
      const ch = this.peek();
      if (ch === '|' || ch === ')') break;
      items.push(this.parseQuantified());
    }
    if (items.length === 0) return { type: 'empty' };
    if (items.length === 1) return items[0];
    return { type: 'concat', items };
  }

  parseQuantified() {
    let node = this.parseAtom();
    while (this.pos < this.chars.length) {
      const ch = this.peek();
      let min = 0;
      let max = null;
      if (ch === '*') {
        this.pos += 1;
        min = 0;
        max = null;
      } else if (ch === '+') {
        this.pos += 1;
        min = 1;
        max = null;
      } else if (ch === '?') {
        this.pos += 1;
        min = 0;
        max = 1;
      } else if (ch === '{') {
        const bounds = this.tryParseBraces();
        if (!bounds) break;
        min = bounds.min;
        max = bounds.max;
      } else {
        break;
      }
      // Optional lazy modifier '?' (same match existence in Thompson NFA)
      if (this.peek() === '?') {
        this.pos += 1;
      }
      node = { type: 'repeat', node, min, max };
    }
    return node;
  }

  tryParseBraces() {
    const save = this.pos;
    this.pos += 1; // '{'
    const min = this.parseUint();
    if (min === null || min > MAX_REPEAT_BOUND) {
      this.pos = save;
      return null;
    }
    const next = this.peek();
    if (next === '}') {
      this.pos += 1;
      return { min, max: min };
    }
    if (next === ',') {
      this.pos += 1;
      if (this.peek() === '}') {
        this.pos += 1;
        return { min, max: null };
      }
      const max = this.parseUint();
      if (max !== null && this.peek() === '}' && max >= min && max <= MAX_REPEAT_BOUND) {
        this.pos += 1;
        return { min, max };
      }
    }
    this.pos = save;
    return null;
  }

  parseUint() {
    const start = this.pos;
    while (this.pos < this.chars.length) {
      const c = this.chars[this.pos];
      if (c >= '0' && c <= '9') this.pos += 1;
      else break;
    }
    if (this.pos === start) return null;
    const val = Number(this.chars.slice(start, this.pos).join(''));
    return Number.isSafeInteger(val) ? val : null;
  }

  parseAtom() {
    const ch = this.peek();
    if (ch === undefined) {
      throw new Error('Invalid regex: unexpected end of pattern');
    }
    this.pos += 1;
    switch (ch) {
      case '.':
        return { type: 'any' };
      case '^':
        return { type: 'start' };
      case '$':
        return { type: 'end' };
      case '(': {
        if (this.peek() === '?') {
          const next1 = this.peek(1);
          const next2 = this.peek(2);
          if (next1 === ':') {
            this.pos += 2;
          } else if (next1 === '=' || next1 === '!') {
            throw new Error(
              `Invalid regex: lookahead assertion '(?${next1}...)' is not supported by the linear-time NFA regex engine`
            );
          } else if (next1 === '<' && (next2 === '=' || next2 === '!')) {
            throw new Error(
              `Invalid regex: lookbehind assertion '(?<${next2}...)' is not supported by the linear-time NFA regex engine`
            );
          } else {
            throw new Error(
              `Invalid regex: unsupported group syntax '(?${next1 || ''}...)' in linear-time NFA regex engine`
            );
          }
        }
        const inner = this.parseAlt();
        if (this.peek() !== ')') {
          throw new Error("Invalid regex: unclosed '('");
        }
        this.pos += 1;
        return inner;
      }
      case '[':
        return this.parseClass();
      case '\\':
        return this.parseEscape();
      case '*':
      case '+':
      case '?':
        throw new Error(`Invalid regex: nothing to repeat before '${ch}'`);
      default:
        return { type: 'char', ch };
    }
  }

  parseEscape() {
    const ch = this.peek();
    if (ch === undefined) {
      throw new Error("Invalid regex: trailing '\\'");
    }
    this.pos += 1;
    if (ch >= '1' && ch <= '9') {
      throw new Error(
        `Invalid regex: backreference '\\${ch}' is not supported by the linear-time NFA regex engine`
      );
    }
    if (ch === 'k' && this.peek() === '<') {
      throw new Error(
        "Invalid regex: named backreference '\\k<...>' is not supported by the linear-time NFA regex engine"
      );
    }
    switch (ch) {
      case 'd':
        return { type: 'class', negated: false, ranges: [['0', '9']] };
      case 'D':
        return { type: 'class', negated: true, ranges: [['0', '9']] };
      case 'w':
        return {
          type: 'class',
          negated: false,
          ranges: [['0', '9'], ['A', 'Z'], ['_', '_'], ['a', 'z']]
        };
      case 'W':
        return {
          type: 'class',
          negated: true,
          ranges: [['0', '9'], ['A', 'Z'], ['_', '_'], ['a', 'z']]
        };
      case 's':
        return {
          type: 'class',
          negated: false,
          ranges: [[' ', ' '], ['\t', '\t'], ['\n', '\n'], ['\r', '\r'], ['\f', '\f']]
        };
      case 'S':
        return {
          type: 'class',
          negated: true,
          ranges: [[' ', ' '], ['\t', '\t'], ['\n', '\n'], ['\r', '\r'], ['\f', '\f']]
        };
      case 'b':
        return { type: 'wordBoundary', want: true };
      case 'B':
        return { type: 'wordBoundary', want: false };
      case 'n':
        return { type: 'char', ch: '\n' };
      case 'r':
        return { type: 'char', ch: '\r' };
      case 't':
        return { type: 'char', ch: '\t' };
      default:
        return { type: 'char', ch };
    }
  }

  parseClass() {
    let negated = false;
    if (this.peek() === '^') {
      this.pos += 1;
      negated = true;
    }
    const ranges = [];
    let first = true;
    while (this.pos < this.chars.length) {
      const ch = this.peek();
      if (ch === ']' && !first) {
        this.pos += 1;
        return { type: 'class', negated, ranges };
      }
      first = false;
      this.pos += 1;
      let c = ch;
      if (ch === '\\') {
        const esc = this.peek();
        if (esc === undefined) {
          throw new Error('Invalid regex: unterminated escape in character class');
        }
        this.pos += 1;
        if (esc === 'd') {
          ranges.push(['0', '9']);
          continue;
        }
        if (esc === 'w') {
          ranges.push(['0', '9'], ['A', 'Z'], ['_', '_'], ['a', 'z']);
          continue;
        }
        if (esc === 's') {
          ranges.push([' ', ' '], ['\t', '\t'], ['\n', '\n'], ['\r', '\r']);
          continue;
        }
        if (esc === 'n') c = '\n';
        else if (esc === 'r') c = '\r';
        else if (esc === 't') c = '\t';
        else c = esc;
      }
      if (this.peek() === '-' && this.peek(1) !== undefined && this.peek(1) !== ']') {
        this.pos += 1; // '-'
        let end = this.peek();
        this.pos += 1;
        if (end === '\\') {
          const esc = this.peek();
          if (esc === undefined) {
            throw new Error('Invalid regex: unterminated escape in range');
          }
          this.pos += 1;
          if (esc === 'n') end = '\n';
          else if (esc === 'r') end = '\r';
          else if (esc === 't') end = '\t';
          else end = esc;
        }
        if (c <= end) ranges.push([c, end]);
        else ranges.push([end, c]);
      } else {
        ranges.push([c, c]);
      }
    }
    throw new Error("Invalid regex: unclosed '['");
  }
}

// ---------------------------------------------------------------------------
// AST -> Thompson NFA Bytecode Compiler
// ---------------------------------------------------------------------------
function extractLiteralPrefix(ast, caseInsensitive) {
  let out = '';
  const pushChar = (c) => {
    if (caseInsensitive) {
      if (c.charCodeAt(0) <= 127) {
        out += c.toLowerCase();
        return true;
      }
      return false;
    }
    out += c;
    return true;
  };

  if (ast.type === 'char') {
    if (!pushChar(ast.ch)) return null;
  } else if (ast.type === 'concat') {
    for (const item of ast.items) {
      if (item.type === 'start') {
        if (out.length > 0) break;
      } else if (item.type === 'char') {
        if (!pushChar(item.ch)) break;
      } else {
        break;
      }
    }
  }
  return out.length >= 2 ? out : null;
}

function compileAst(ast, prog, ci) {
  if (prog.length > MAX_NFA_INSTRUCTIONS) {
    throw new Error('Invalid regex: compiled regex too complex (max 4096 instructions)');
  }
  switch (ast.type) {
    case 'empty':
      return;
    case 'char':
      if (ci) {
        for (const lc of Array.from(ast.ch.toLowerCase())) {
          prog.push({ op: OP_CHAR, ch: lc });
        }
      } else {
        prog.push({ op: OP_CHAR, ch: ast.ch });
      }
      return;
    case 'any':
      prog.push({ op: OP_ANY });
      return;
    case 'start':
      prog.push({ op: OP_START_ANCHOR });
      return;
    case 'end':
      prog.push({ op: OP_END_ANCHOR });
      return;
    case 'wordBoundary':
      prog.push({ op: OP_WORD_BOUNDARY, want: ast.want });
      return;
    case 'class': {
      const outRanges = [];
      for (const [lo, hi] of ast.ranges) {
        if (ci) {
          const loL = lo.toLowerCase();
          const hiL = hi.toLowerCase();
          if (loL <= hiL) outRanges.push([loL, hiL]);
          else outRanges.push([lo, hi]);
          if (lo <= 'Z' && hi >= 'A') {
            const a = (lo > 'A' ? lo : 'A').toLowerCase();
            const b = (hi < 'Z' ? hi : 'Z').toLowerCase();
            outRanges.push([a, b]);
          }
        } else {
          outRanges.push([lo, hi]);
        }
      }
      prog.push({ op: OP_CLASS, negated: ast.negated, ranges: outRanges });
      return;
    }
    case 'concat':
      for (const item of ast.items) {
        compileAst(item, prog, ci);
      }
      return;
    case 'alt': {
      const jumpsToEnd = [];
      for (let i = 0; i < ast.branches.length; i++) {
        const branch = ast.branches[i];
        if (i + 1 < ast.branches.length) {
          const splitPos = prog.length;
          prog.push({ op: OP_SPLIT, a: 0, b: 0 });
          const leftStart = prog.length;
          compileAst(branch, prog, ci);
          const jmpPos = prog.length;
          prog.push({ op: OP_JUMP, target: 0 });
          jumpsToEnd.push(jmpPos);
          const rightStart = prog.length;
          prog[splitPos] = { op: OP_SPLIT, a: leftStart, b: rightStart };
        } else {
          compileAst(branch, prog, ci);
        }
      }
      const end = prog.length;
      for (const j of jumpsToEnd) {
        prog[j] = { op: OP_JUMP, target: end };
      }
      return;
    }
    case 'repeat': {
      for (let i = 0; i < ast.min; i++) {
        compileAst(ast.node, prog, ci);
      }
      if (ast.max === null) {
        const splitPos = prog.length;
        prog.push({ op: OP_SPLIT, a: 0, b: 0 });
        const bodyStart = prog.length;
        compileAst(ast.node, prog, ci);
        prog.push({ op: OP_JUMP, target: splitPos });
        const after = prog.length;
        prog[splitPos] = { op: OP_SPLIT, a: bodyStart, b: after };
      } else {
        for (let i = ast.min; i < ast.max; i++) {
          const splitPos = prog.length;
          prog.push({ op: OP_SPLIT, a: 0, b: 0 });
          const bodyStart = prog.length;
          compileAst(ast.node, prog, ci);
          const after = prog.length;
          prog[splitPos] = { op: OP_SPLIT, a: bodyStart, b: after };
        }
      }
      return;
    }
    default:
      throw new Error(`Invalid regex: unknown AST node '${ast.type}'`);
  }
}

function addState(prog, startPc, chars, pos, list, seen, stack, genId) {
  stack.length = 0;
  stack.push(startPc);
  while (stack.length > 0) {
    const pc = stack.pop();
    if (pc >= prog.length || seen[pc] === genId) continue;
    seen[pc] = genId;
    const inst = prog[pc];
    switch (inst.op) {
      case OP_JUMP:
        stack.push(inst.target);
        break;
      case OP_SPLIT:
        stack.push(inst.b);
        stack.push(inst.a);
        break;
      case OP_START_ANCHOR:
        if (pos === 0) stack.push(pc + 1);
        break;
      case OP_END_ANCHOR:
        if (pos === chars.length) stack.push(pc + 1);
        break;
      case OP_WORD_BOUNDARY:
        if (atWordBoundary(chars, pos) === inst.want) stack.push(pc + 1);
        break;
      default:
        list.push(pc);
        break;
    }
  }
}

/**
 * Compile a regex pattern into a linear-time Thompson NFA matcher.
 * Guaranteed O(n * m) per input string — immune to ReDoS.
 */
function compileRegex(pattern, { caseInsensitive = false } = {}) {
  const src = String(pattern ?? '');
  if (src.length > MAX_REGEX_LENGTH) {
    throw new Error(`Invalid regex: pattern too long (max ${MAX_REGEX_LENGTH} chars)`);
  }
  const chars = Array.from(src);
  const parser = new RegexParser(chars);
  const ast = parser.parseAlt();
  if (parser.pos < chars.length) {
    throw new Error(`Invalid regex: unexpected '${chars[parser.pos]}' at position ${parser.pos}`);
  }
  const literalPrefix = extractLiteralPrefix(ast, caseInsensitive);
  const prog = [];
  compileAst(ast, prog, caseInsensitive);
  prog.push({ op: OP_MATCH });
  if (prog.length > MAX_NFA_INSTRUCTIONS) {
    throw new Error(`Invalid regex: compiled regex too complex (max ${MAX_NFA_INSTRUCTIONS} instructions)`);
  }

  const n = prog.length;
  let seenCurr = new Uint32Array(n);
  let seenNext = new Uint32Array(n);
  let curr = [];
  let next = [];
  const stack = [];
  let genId = 0;

  function isMatch(text) {
    const str = String(text ?? '');
    if (literalPrefix !== null) {
      if (!caseInsensitive) {
        if (!str.includes(literalPrefix)) return false;
      } else if (!str.toLowerCase().includes(literalPrefix)) {
        return false;
      }
    }

    const inputChars = Array.from(caseInsensitive ? str.toLowerCase() : str);
    const len = inputChars.length;
    curr.length = 0;
    next.length = 0;

    for (let pos = 0; pos <= len; pos++) {
      genId = (genId + 1) >>> 0;
      if (genId === 0) {
        seenCurr.fill(0);
        seenNext.fill(0);
        genId = 1;
      }
      addState(prog, 0, inputChars, pos, curr, seenCurr, stack, genId);

      for (let i = 0; i < curr.length; i++) {
        if (prog[curr[i]].op === OP_MATCH) return true;
      }
      if (pos === len) break;

      const ch = inputChars[pos];
      next.length = 0;
      let nextGen = (genId + 1) >>> 0;
      if (nextGen === 0) {
        seenNext.fill(0);
        nextGen = 1;
      }

      for (let i = 0; i < curr.length; i++) {
        const pc = curr[i];
        const inst = prog[pc];
        let matched = false;
        if (inst.op === OP_CHAR) {
          matched = ch === inst.ch;
        } else if (inst.op === OP_ANY) {
          matched = ch !== '\n';
        } else if (inst.op === OP_CLASS) {
          let inSet = false;
          const ranges = inst.ranges;
          for (let r = 0; r < ranges.length; r++) {
            if (ch >= ranges[r][0] && ch <= ranges[r][1]) {
              inSet = true;
              break;
            }
          }
          matched = inst.negated ? !inSet : inSet;
        }
        if (matched) {
          addState(prog, pc + 1, inputChars, pos + 1, next, seenNext, stack, nextGen);
        }
      }

      const tmpList = curr;
      curr = next;
      next = tmpList;

      const tmpSeen = seenCurr;
      seenCurr = seenNext;
      seenNext = tmpSeen;

      genId = nextGen;
    }

    return false;
  }

  return { isMatch };
}

// ---------------------------------------------------------------------------
// Dynamic-Programming Glob Matcher (mirrors rust-core/src/regex_engine.rs)
// ---------------------------------------------------------------------------
const GLOB_LEADING_DIR = 0;
const GLOB_DOUBLE_STAR = 1;
const GLOB_STAR = 2;
const GLOB_ANY_NON_SLASH = 3;
const GLOB_LIT = 4;

/**
 * Compile a case-insensitive glob pattern (`*`, `**`, `?`) into a reusable
 * polynomial-time DP matcher function. Immune to catastrophic backtracking.
 */
function compileGlob(pattern) {
  const raw = String(pattern || '').trim().replace(/\\/g, '/');
  if (!raw) return () => true;
  if (raw.length > MAX_GLOB_LENGTH) {
    throw new Error(`Glob pattern too long (max ${MAX_GLOB_LENGTH} chars)`);
  }
  const hasSlash = raw.includes('/');
  const pStr = hasSlash ? raw.toLowerCase() : `**/${raw.toLowerCase()}`;
  const p = Array.from(pStr);

  const tokens = [];
  let i = 0;
  while (i < p.length) {
    if (p[i] === '*') {
      if (i + 1 < p.length && p[i + 1] === '*') {
        while (i < p.length && p[i] === '*') i += 1;
        const trailingSlash = i < p.length && p[i] === '/';
        if (trailingSlash) {
          i += 1;
          if (!tokens.length || tokens[tokens.length - 1].kind !== GLOB_LEADING_DIR) {
            tokens.push({ kind: GLOB_LEADING_DIR });
          }
        } else if (!tokens.length || tokens[tokens.length - 1].kind !== GLOB_DOUBLE_STAR) {
          tokens.push({ kind: GLOB_DOUBLE_STAR });
        }
      } else {
        i += 1;
        const last = tokens.length ? tokens[tokens.length - 1].kind : -1;
        if (last !== GLOB_STAR && last !== GLOB_DOUBLE_STAR) {
          tokens.push({ kind: GLOB_STAR });
        }
      }
    } else if (p[i] === '?') {
      tokens.push({ kind: GLOB_ANY_NON_SLASH });
      i += 1;
    } else {
      tokens.push({ kind: GLOB_LIT, ch: p[i] });
      i += 1;
    }
  }

  return function matchGlob(text) {
    const t = Array.from(String(text || '').replace(/\\/g, '/').toLowerCase());
    const n = t.length;
    let dp = new Uint8Array(n + 1);
    let nextDp = new Uint8Array(n + 1);
    dp[0] = 1;

    for (let ti = 0; ti < tokens.length; ti++) {
      const tok = tokens[ti];
      nextDp.fill(0);
      if (tok.kind === GLOB_LEADING_DIR) {
        // Matches empty prefix OR any prefix ending with '/'
        for (let j = 0; j <= n; j++) {
          if (dp[j]) {
            nextDp[j] = 1;
            for (let k = j; k < n; k++) {
              if (t[k] === '/') nextDp[k + 1] = 1;
            }
          }
        }
      } else if (tok.kind === GLOB_DOUBLE_STAR) {
        let seen = 0;
        for (let j = 0; j <= n; j++) {
          if (dp[j]) seen = 1;
          nextDp[j] = seen;
        }
      } else if (tok.kind === GLOB_STAR) {
        let active = 0;
        for (let j = 0; j <= n; j++) {
          if (dp[j]) active = 1;
          if (active) nextDp[j] = 1;
          if (j < n && t[j] === '/') active = 0;
        }
      } else if (tok.kind === GLOB_ANY_NON_SLASH) {
        for (let j = 0; j < n; j++) {
          if (dp[j] && t[j] !== '/') nextDp[j + 1] = 1;
        }
      } else if (tok.kind === GLOB_LIT) {
        const ch = tok.ch;
        for (let j = 0; j < n; j++) {
          if (dp[j] && t[j] === ch) nextDp[j + 1] = 1;
        }
      }
      const tmp = dp;
      dp = nextDp;
      nextDp = tmp;
    }
    return dp[n] === 1;
  };
}

function globMatch(pattern, text) {
  return compileGlob(pattern)(text);
}

module.exports = {
  compileRegex,
  compileGlob,
  globMatch
};
