import { htmlToDOM } from 'html-react-parser';
import type { Token, Tokens } from 'marked';

// Line prefix before `[` for a top-level, blockquote, or list-item reference link definition.
const LINE_OPEN_BRACKET_PREFIX = /^(?: {0,3}(?:> ?|(?:[-+*]|\d{1,9}[.)])[ \t]+))* {0,3}\[$/;
// Suffix after `[label]:` when a reference link definition is still open or awaiting title closure at EOF.
const AFTER_DEF_COLON_TO_EOF =
  /^[ \t]*(?:\n[ \t]*)?(?:<(?:\\.|[^>\n\\])*|(?:<(?:\\.|[^>\n\\])*>|[^<\s]\S+)(?:(?:[ \t]+(?:\n[ \t]*)?|[ \t]*\n[ \t]*)(?:"(?:\\[\s\S]|[^"\\])*|'[^'\n]*(?:\n[^'\n]+)*\n?|\([^()]*))?[ \t]*)?$/;
// Unclosed standalone math block delimiter (`$$` or `\[`) that can span blank lines
const OPEN_BLOCK_MATH_START = /^ {0,3}(?:\${1,2}(?:[ \t]*\n|[ \t]*$)|\\\[)/;
const CLOSED_BRACKET_MATH = /^ {0,3}\\\[(?:\\[\s\S]|[^\\]){1,10000}?\\\]/;

function isEscapedAt(str: string, idx: number): boolean {
  let backslashes = 0;
  for (let k = idx - 1; k >= 0 && str.charCodeAt(k) === 92; k--) {
    backslashes += 1;
  }
  return (backslashes & 1) === 1;
}

function findTokenIndexAtOffset(normStarts: number[], offset: number): number {
  let lo = 0;
  let hi = normStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (normStarts[mid] <= offset) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return Math.max(0, hi);
}

/**
 * Locates in O(|normTail|) time the earliest non-code block token start offset
 * that begins an unclosed reference link definition extending to EOF.
 */
function findEarliestUnclosedDefNormOffset(
  normTail: string,
  tokens: Token[],
  normStarts: number[],
): number {
  let earliest = Number.POSITIVE_INFINITY;
  const len = normTail.length;
  if (len === 0) return earliest;

  // Case A: Only the last unescaped `[` (with no unescaped `]` after it) can leave a label open at EOF.
  for (let j = len - 1; j >= 0; j--) {
    const ch = normTail.charCodeAt(j);
    if (ch === 93 /* ] */ && !isEscapedAt(normTail, j)) {
      break;
    }
    if (ch === 91 /* [ */ && !isEscapedAt(normTail, j)) {
      const lineStart = normTail.lastIndexOf('\n', j - 1) + 1;
      const tokIdx = findTokenIndexAtOffset(normStarts, lineStart);
      if (
        tokens[tokIdx]?.type !== 'code' &&
        LINE_OPEN_BRACKET_PREFIX.test(normTail.slice(lineStart, j + 1))
      ) {
        earliest = Math.min(earliest, normStarts[tokIdx]);
      }
      break;
    }
  }

  // Case B: `[label]:` followed by pending destination or unclosed multiline title reaching EOF.
  const lastColon = normTail.lastIndexOf(']:');
  if (lastColon === -1) return earliest;

  const candidateColons = new Set<number>([lastColon]);
  const prevColon = lastColon > 0 ? normTail.lastIndexOf(']:', lastColon - 1) : -1;
  if (prevColon !== -1) candidateColons.add(prevColon);

  for (let j = len - 1; j >= 0; j--) {
    if (normTail.charCodeAt(j) === 34 /* " */ && !isEscapedAt(normTail, j)) {
      const c = j > 0 ? normTail.lastIndexOf(']:', j - 1) : -1;
      if (c !== -1) candidateColons.add(c);
      break;
    }
  }

  const lastSingleQuote = normTail.lastIndexOf("'");
  if (lastSingleQuote > 0) {
    const c = normTail.lastIndexOf(']:', lastSingleQuote - 1);
    if (c !== -1) candidateColons.add(c);
  }

  for (let j = len - 1; j >= 0; j--) {
    const ch = normTail.charCodeAt(j);
    if (ch === 41 /* ) */) break;
    if (ch === 40 /* ( */) {
      const c = j > 0 ? normTail.lastIndexOf(']:', j - 1) : -1;
      if (c !== -1) candidateColons.add(c);
      break;
    }
  }

  const lastLt = normTail.lastIndexOf('<');
  if (lastLt > 0 && normTail.indexOf('\n', lastLt) === -1) {
    const c = normTail.lastIndexOf(']:', lastLt - 1);
    if (c !== -1) candidateColons.add(c);
  }

  for (const colonIdx of candidateColons) {
    for (let k = colonIdx - 1; k >= 0; k--) {
      const ch = normTail.charCodeAt(k);
      if (ch === 93 /* ] */ && !isEscapedAt(normTail, k)) {
        break;
      }
      if (ch === 91 /* [ */ && !isEscapedAt(normTail, k)) {
        const lineStart = normTail.lastIndexOf('\n', k - 1) + 1;
        const tokIdx = findTokenIndexAtOffset(normStarts, lineStart);
        if (
          tokens[tokIdx]?.type !== 'code' &&
          /\S/.test(normTail.slice(k + 1, colonIdx)) &&
          LINE_OPEN_BRACKET_PREFIX.test(normTail.slice(lineStart, k + 1))
        ) {
          const afterColon = normTail.slice(colonIdx + 2).replace(/\n(?: {0,3}> ?)+/g, '\n');
          if (AFTER_DEF_COLON_TO_EOF.test(afterColon)) {
            earliest = Math.min(earliest, normStarts[tokIdx]);
          }
        }
        break;
      }
    }
  }

  return earliest;
}

const MAX_MATH_HOLD_CHARS = 10050;
const PROBE_TAG = 'xmd-balance-probe-9f3a';
const PROBE_HTML = `<${PROBE_TAG}></${PROBE_TAG}>`;

let reusableProbeTemplate: HTMLTemplateElement | null = null;

/**
 * Verifies with the active environment's own HTML parser (`<template>` in DOM,
 * `htmlToDOM` in SSR) that `accumulatedHtml` leaves zero open containers,
 * active formatting elements, foster-parented tables, or unclosed comments/tags.
 */
function isHtmlFragmentClosed(accumulatedHtml: string): boolean {
  if (!accumulatedHtml) return true;

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    if (!reusableProbeTemplate || reusableProbeTemplate.ownerDocument !== document) {
      reusableProbeTemplate = document.createElement('template');
    }
    reusableProbeTemplate.innerHTML = accumulatedHtml + PROBE_HTML;
    const frag = reusableProbeTemplate.content;
    const last = frag.lastChild;
    const ok = Boolean(
      last &&
        last.nodeType === 1 &&
        last.nodeName.toLowerCase() === PROBE_TAG &&
        frag.querySelectorAll(PROBE_TAG).length === 1,
    );
    reusableProbeTemplate.innerHTML = '';
    return ok;
  }

  const nodes = htmlToDOM(accumulatedHtml + PROBE_HTML, { lowerCaseAttributeNames: false });
  const last = nodes[nodes.length - 1] as unknown as {
    type?: string;
    name?: string;
    parent?: unknown;
  };
  return Boolean(last && last.type === 'tag' && last.name === PROBE_TAG && last.parent === null);
}

export type BlockLexerFn = (normalizedSrc: string) => { tokens: Token[]; hasLinks: boolean };
export type HtmlTokenExtractorFn = (markdownSnippet: string) => string[];

function collectBlockTokenHtml(
  token: Token,
  htmlParts: string[],
  extractHtmlRaws: HtmlTokenExtractorFn,
): boolean {
  if (
    token.type === 'code' ||
    token.type === 'space' ||
    token.type === 'hr' ||
    token.type === 'blockKatex' ||
    !token.raw.includes('<')
  ) {
    return true;
  }
  if (token.type === 'html') {
    htmlParts.push(token.raw);
    return true;
  }
  if (token.type === 'blockquote') {
    const bq = token as Tokens.Blockquote;
    for (let i = 0; i < bq.tokens.length; i++) {
      if (!collectBlockTokenHtml(bq.tokens[i], htmlParts, extractHtmlRaws)) return false;
    }
    return true;
  }
  if (token.type === 'list') {
    const list = token as Tokens.List;
    for (let i = 0; i < list.items.length; i++) {
      const itemTokens = list.items[i].tokens;
      for (let j = 0; j < itemTokens.length; j++) {
        if (!collectBlockTokenHtml(itemTokens[j], htmlParts, extractHtmlRaws)) return false;
      }
    }
    return true;
  }

  const trimmedEnd = token.raw.trimEnd();
  if (/<!--(?![\s\S]*-->)|<\/?[A-Za-z][A-Za-z0-9:-]*[^>]*$/.test(trimmedEnd)) {
    return false;
  }
  const htmlRaws = extractHtmlRaws(token.raw);
  for (let i = 0; i < htmlRaws.length; i++) {
    htmlParts.push(htmlRaws[i]);
  }
  return true;
}

/**
 * Lexer-verified incremental top-level Markdown block splitter.
 */
export class IncrementalBlockSplitter {
  private prevText = '';
  private minBlockChars = 0;
  private enableMathBlocks = false;

  private frozenSections: string[] = [];
  private frozenLength = 0;
  private noSplit = false;

  private reset(minBlockChars: number, enableMathBlocks: boolean) {
    this.prevText = '';
    this.minBlockChars = minBlockChars;
    this.enableMathBlocks = enableMathBlocks;
    this.frozenSections = [];
    this.frozenLength = 0;
    this.noSplit = false;
  }

  public split(
    text: string,
    lexBlocks: BlockLexerFn,
    extractHtmlRaws: HtmlTokenExtractorFn,
    minBlockChars = 0,
    enableMathBlocks = false,
  ): string[] {
    if (!text) return [];
    const normalizedMinChars = minBlockChars > 0 ? minBlockChars : 0;
    if (
      normalizedMinChars !== this.minBlockChars ||
      enableMathBlocks !== this.enableMathBlocks ||
      !text.startsWith(this.prevText)
    ) {
      this.reset(normalizedMinChars, enableMathBlocks);
    }
    this.prevText = text;

    if (this.noSplit) {
      return [text];
    }

    const tail = text.slice(this.frozenLength);
    if (!tail) {
      return this.frozenSections.length > 0 ? [...this.frozenSections] : [text];
    }

    let normTail = tail;
    let normToRaw: number[] | null = null;
    if (tail.includes('\r')) {
      normToRaw = [];
      let normChars = '';
      for (let i = 0; i < tail.length; i++) {
        normToRaw.push(i);
        if (tail[i] === '\r') {
          normChars += '\n';
          if (tail[i + 1] === '\n') i += 1;
        } else {
          normChars += tail[i];
        }
      }
      normToRaw.push(tail.length);
      normTail = normChars;
    }

    let tokens: Token[];
    let hasLinks: boolean;
    try {
      const res = lexBlocks(normTail);
      tokens = res.tokens;
      hasLinks = res.hasLinks;
    } catch {
      this.noSplit = true;
      this.frozenSections = [];
      this.frozenLength = 0;
      return [text];
    }

    if (hasLinks) {
      this.noSplit = true;
      this.frozenSections = [];
      this.frozenLength = 0;
      return [text];
    }

    if (tokens.length <= 1) {
      return this.frozenSections.length > 0 ? [...this.frozenSections, tail] : [text];
    }

    const normStarts = new Array<number>(tokens.length);
    const normEnds = new Array<number>(tokens.length);
    let cursor = 0;
    for (let i = 0; i < tokens.length; i++) {
      normStarts[i] = cursor;
      cursor += tokens[i].raw.length;
      normEnds[i] = cursor;
    }

    const nextNonSpace = new Array<number>(tokens.length);
    let upcoming = -1;
    for (let i = tokens.length - 1; i >= 0; i--) {
      nextNonSpace[i] = upcoming;
      if (tokens[i].type !== 'space') {
        upcoming = i;
      }
    }

    const toRawOffset = (normPos: number) => (normToRaw ? normToRaw[normPos] : normPos);
    const earliestDefHoldNormOffset = findEarliestUnclosedDefNormOffset(
      normTail,
      tokens,
      normStarts,
    );
    const sectionHtmlParts: string[] = [];
    let hasUnclosedTailTag = false;
    let pendingMultilineHold = false;
    let sectionRawStart = 0;

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!hasUnclosedTailTag && !collectBlockTokenHtml(tok, sectionHtmlParts, extractHtmlRaws)) {
        hasUnclosedTailTag = true;
      }

      if (!pendingMultilineHold && normStarts[i] >= earliestDefHoldNormOffset) {
        pendingMultilineHold = true;
      }

      if (
        !pendingMultilineHold &&
        this.enableMathBlocks &&
        tok.type !== 'space' &&
        tok.type !== 'code' &&
        tok.type !== 'blockKatex'
      ) {
        const remainingNormChars = normTail.length - normStarts[i];
        if (
          remainingNormChars < MAX_MATH_HOLD_CHARS &&
          OPEN_BLOCK_MATH_START.test(tok.raw) &&
          !(
            tok.raw.trimStart().startsWith('\\[') &&
            CLOSED_BRACKET_MATH.test(normTail.slice(normStarts[i]))
          )
        ) {
          pendingMultilineHold = true;
        }
      }

      if (tok.type === 'space') continue;
      if (hasUnclosedTailTag || pendingMultilineHold) continue;

      const nextIdx = nextNonSpace[i];
      if (nextIdx === -1) break;

      const nextTok = tokens[nextIdx];
      if (nextTok.type === 'html') continue;

      const boundaryIdx = nextIdx - 1;
      if (tok.type === 'paragraph' && boundaryIdx === i) continue;

      const hasFurtherBlock = nextNonSpace[nextIdx] !== -1;
      const nextLineCommitted = hasFurtherBlock || nextTok.raw.includes('\n');
      if (!nextLineCommitted) break;

      const rawEnd = toRawOffset(normEnds[boundaryIdx]);
      if (rawEnd - sectionRawStart >= normalizedMinChars) {
        if (sectionHtmlParts.length > 0 && !isHtmlFragmentClosed(sectionHtmlParts.join(''))) {
          continue;
        }
        this.frozenSections.push(tail.slice(sectionRawStart, rawEnd));
        sectionHtmlParts.length = 0;
        sectionRawStart = rawEnd;
        i = boundaryIdx;
      }
    }

    if (sectionRawStart > 0) {
      this.frozenLength += sectionRawStart;
    }

    if (this.frozenSections.length === 0) {
      return [text];
    }

    const remainder = text.slice(this.frozenLength);
    return remainder.length > 0 ? [...this.frozenSections, remainder] : [...this.frozenSections];
  }
}
