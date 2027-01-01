import { Lexer } from 'marked';
import { detectUnclosedComponentTags } from './detectUnclosedComponentTags';

const ATX_HEADING_COL0 = /^#{1,6}(?:[ \t]|$)/;
const ATX_HEADING_ANY = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const BLANK_MD_LINE = /^[ \t]*$/;
const FENCE_OPEN = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const THEMATIC_BREAK = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const LIST_ITEM_OPEN = /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/;
const SETEXT_UNDERLINE = /^ {0,3}(?:=+|-+)[ \t]*$/;
const INDENTED_CODE_LINE = /^(?: {4,}|\t)/;
const FOOTNOTE_DEF_LINE = /^ {0,3}\[\^[^\]]+\]:/;
const DEF_OPEN_BRACKET = /^ {0,3}\[(?!\^)/;

// CommonMark HTML block types 1-5 & math blocks that can span blank lines
const RAW_HTML_TYPE1_OPEN = /^ {0,3}<(pre|script|style|textarea)(?=[\s>]|$)/i;
const HTML_COMMENT_OPEN = /^ {0,3}<!--/;
const HTML_PI_OPEN = /^ {0,3}<\?/;
const HTML_CDATA_OPEN = /^ {0,3}<!\[CDATA\[/;
const HTML_DECL_OPEN = /^ {0,3}<![A-Za-z]/;
const MATH_DOLLAR_BLOCK = /^ {0,3}(\${1,2})[ \t]*$/;
const MATH_BRACKET_OPEN = /^ {0,3}\\\[/;
// CommonMark HTML block types 6-7: run until the next blank line
const HTML_BLOCK_OPEN = /^ {0,3}<(?:[a-zA-Z]|\/[a-zA-Z]|!|\?)/;

const MAX_DEF_CANDIDATE_LINES = 6;
const MAX_DEF_CANDIDATE_CHARS = 2048;

interface RawBlockCloser {
  closeRegex?: RegExp;
  closeStr?: string;
  exact: boolean;
}

function detectRawBlockOpen(line: string, enableMathBlocks: boolean): RawBlockCloser | null {
  const type1 = line.match(RAW_HTML_TYPE1_OPEN);
  if (type1) {
    const closeRegex = new RegExp(`</${type1[1]}(?=[\\s>]|$)`, 'i');
    return closeRegex.test(line) ? null : { closeRegex, exact: false };
  }
  if (HTML_COMMENT_OPEN.test(line)) {
    return line.includes('-->') ? null : { closeStr: '-->', exact: false };
  }
  if (HTML_PI_OPEN.test(line)) {
    return line.includes('?>') ? null : { closeStr: '?>', exact: false };
  }
  if (HTML_CDATA_OPEN.test(line)) {
    return line.includes(']]>') ? null : { closeStr: ']]>', exact: false };
  }
  if (HTML_DECL_OPEN.test(line)) {
    return line.includes('>') ? null : { closeStr: '>', exact: false };
  }
  if (enableMathBlocks) {
    const dollar = line.match(MATH_DOLLAR_BLOCK);
    if (dollar) {
      return { closeStr: dollar[1], exact: true };
    }
    if (MATH_BRACKET_OPEN.test(line)) {
      return line.includes('\\]') ? null : { closeStr: '\\]', exact: false };
    }
  }
  return null;
}

function closesRawBlock(line: string, raw: RawBlockCloser): boolean {
  if (raw.closeRegex) {
    return raw.closeRegex.test(line);
  }
  return raw.exact ? line.trim() === raw.closeStr : line.toLowerCase().includes(raw.closeStr!);
}

function stripContainerMarkers(line: string): {
  stripped: string;
  bqDepth: number;
  hadListMarker: boolean;
} {
  let rest = line;
  let bqDepth = 0;
  let hadListMarker = false;
  while (true) {
    const bq = rest.match(/^ {0,3}> ?/);
    if (bq) {
      rest = rest.slice(bq[0].length);
      bqDepth += 1;
      continue;
    }
    const li = rest.match(/^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]+|$)/);
    if (li) {
      rest = rest.slice(li[0].length);
      hadListMarker = true;
      continue;
    }
    break;
  }
  return { stripped: rest, bqDepth, hadListMarker };
}

function hasLexedReferenceDefinition(candidateSnippet: string): boolean {
  if (!candidateSnippet.includes(']:')) return false;
  return Object.keys(Lexer.lex(candidateSnippet, { gfm: true }).links).length > 0;
}

/**
 * O(chunk) incremental top-level Markdown block splitter.
 *
 * Guarantee: For every returned array `blocks`:
 * 1. `blocks.join('') === text` (lossless partition).
 * 2. Parsing each block independently produces identical output to parsing `text`
 *    as a whole document. Whenever a construct with document-wide scope appears
 *    (e.g. `[ref]: url` link/footnote definitions), splitting disables cleanly
 *    and returns `[text]`.
 */
export class IncrementalBlockSplitter {
  private prevText = '';
  private customTagsKey = '';
  private customTags: string[] = [];
  private minBlockChars = 0;
  private enableMathBlocks = false;

  /** Offset right after the last processed '\n' */
  private lineCursor = 0;
  /** Recorded safe block start offsets (> 0) */
  private offsets: number[] = [];
  private noSplit = false;

  // Container states across completed lines
  private fence: { char: string; len: number } | null = null;
  private rawBlock: RawBlockCloser | null = null;
  private inHtmlBlock = false;
  private inList = false;
  private inIndentedCode = false;
  private prevLineBlank = false;
  private justClosedBlock = false;
  private currentBlockMayHaveCustomTag = false;

  // O(1) bounded reference-definition tracker (covers top-level, container, and multi-line targets)
  private inParagraphForDef = false;
  private prevBqDepth = 0;
  private defCandidateLines: string[] = [];
  private defCandidateChars = 0;

  private reset(
    customTags: string[],
    customTagsKey: string,
    minBlockChars: number,
    enableMathBlocks: boolean,
  ) {
    this.prevText = '';
    this.customTags = customTags;
    this.customTagsKey = customTagsKey;
    this.minBlockChars = minBlockChars;
    this.enableMathBlocks = enableMathBlocks;
    this.lineCursor = 0;
    this.offsets = [];
    this.noSplit = false;
    this.fence = null;
    this.rawBlock = null;
    this.inHtmlBlock = false;
    this.inList = false;
    this.inIndentedCode = false;
    this.prevLineBlank = false;
    this.justClosedBlock = false;
    this.currentBlockMayHaveCustomTag = false;
    this.inParagraphForDef = false;
    this.prevBqDepth = 0;
    this.defCandidateLines = [];
    this.defCandidateChars = 0;
  }

  private clearDefCandidate() {
    this.defCandidateLines = [];
    this.defCandidateChars = 0;
  }

  public split(
    text: string,
    customTags: string[] = [],
    minBlockChars = 0,
    enableMathBlocks = false,
  ): string[] {
    if (!text) return [];
    const normalizedMinChars = minBlockChars > 0 ? minBlockChars : 0;
    const tagsKey = customTags.length > 0 ? customTags.join('\0') : '';
    if (
      tagsKey !== this.customTagsKey ||
      normalizedMinChars !== this.minBlockChars ||
      enableMathBlocks !== this.enableMathBlocks ||
      !text.startsWith(this.prevText)
    ) {
      this.reset(customTags, tagsKey, normalizedMinChars, enableMathBlocks);
    }
    this.prevText = text;

    if (this.noSplit) {
      return [text];
    }

    // Process newly completed lines (terminated by '\n') in O(new chars)
    let cursor = this.lineCursor;
    while (cursor < text.length) {
      const nl = text.indexOf('\n', cursor);
      if (nl === -1) break;

      const rawLine = text.slice(cursor, nl);
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      this.consumeCompletedLine(text, line, cursor);
      cursor = nl + 1;

      if (this.noSplit) {
        this.lineCursor = cursor;
        return [text];
      }
    }
    this.lineCursor = cursor;

    // Inspect trailing partial line (without '\n') against bounded definition state
    if (cursor < text.length && !this.fence && !this.rawBlock && !this.inHtmlBlock) {
      const tailLine = text.slice(cursor);
      const { stripped, bqDepth, hadListMarker } = stripContainerMarkers(tailLine);
      const startsFreshContainer = hadListMarker || bqDepth > this.prevBqDepth;
      const canStartDef = !this.inParagraphForDef || startsFreshContainer;

      if (canStartDef && FOOTNOTE_DEF_LINE.test(stripped)) {
        this.noSplit = true;
        this.offsets = [];
        return [text];
      }

      if (this.defCandidateLines.length > 0) {
        const snippet = `${this.defCandidateLines.join('\n')}\n${stripped}`;
        if (hasLexedReferenceDefinition(snippet)) {
          this.noSplit = true;
          this.offsets = [];
          return [text];
        }
      } else if (canStartDef && DEF_OPEN_BRACKET.test(stripped)) {
        if (hasLexedReferenceDefinition(stripped)) {
          this.noSplit = true;
          this.offsets = [];
          return [text];
        }
      }
    }

    if (this.offsets.length === 0) {
      return [text];
    }

    const blocks: string[] = [];
    let start = 0;
    for (let i = 0; i < this.offsets.length; i++) {
      const off = this.offsets[i];
      if (off > text.length) break;
      if (off > start) {
        blocks.push(text.slice(start, off));
        start = off;
      }
    }
    if (start < text.length) {
      blocks.push(text.slice(start));
    }
    return blocks.length > 0 ? blocks : [text];
  }

  private canPlaceBoundary(text: string, lineStart: number): boolean {
    const blockStart = this.offsets.length > 0 ? this.offsets[this.offsets.length - 1] : 0;
    if (lineStart <= blockStart || lineStart - blockStart < this.minBlockChars) return false;
    if (this.customTags.length > 0 && this.currentBlockMayHaveCustomTag) {
      const slice = text.slice(blockStart, lineStart);
      if (detectUnclosedComponentTags(slice, this.customTags).size > 0) {
        return false;
      }
    }
    return true;
  }

  private recordBoundary(lineStart: number) {
    this.offsets.push(lineStart);
    this.currentBlockMayHaveCustomTag = false;
  }

  private trackDefinitionOnLine(line: string) {
    const { stripped, bqDepth, hadListMarker } = stripContainerMarkers(line);
    if (BLANK_MD_LINE.test(stripped)) {
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      this.prevBqDepth = bqDepth;
      return;
    }

    const startsFreshContainer = hadListMarker || bqDepth !== this.prevBqDepth;
    if (startsFreshContainer) {
      this.clearDefCandidate();
      this.inParagraphForDef = false;
    }
    this.prevBqDepth = bqDepth;

    if (this.defCandidateLines.length > 0) {
      this.defCandidateLines.push(stripped);
      this.defCandidateChars += stripped.length + 1;
      const snippet = this.defCandidateLines.join('\n');
      if (hasLexedReferenceDefinition(snippet)) {
        this.noSplit = true;
        this.offsets = [];
        return;
      }
      if (
        this.defCandidateLines.length >= MAX_DEF_CANDIDATE_LINES ||
        this.defCandidateChars >= MAX_DEF_CANDIDATE_CHARS
      ) {
        this.clearDefCandidate();
        this.inParagraphForDef = true;
      }
      return;
    }

    if (!this.inParagraphForDef) {
      if (FOOTNOTE_DEF_LINE.test(stripped)) {
        this.noSplit = true;
        this.offsets = [];
        return;
      }
      if (DEF_OPEN_BRACKET.test(stripped)) {
        if (hasLexedReferenceDefinition(stripped)) {
          this.noSplit = true;
          this.offsets = [];
          return;
        }
        this.defCandidateLines.push(stripped);
        this.defCandidateChars = stripped.length;
        return;
      }
    }

    // Headings (ATX, empty ATX, or Setext underline closing a paragraph) and thematic breaks do not leave an open paragraph
    if (
      ATX_HEADING_ANY.test(stripped) ||
      THEMATIC_BREAK.test(stripped) ||
      (this.inParagraphForDef && SETEXT_UNDERLINE.test(stripped))
    ) {
      this.inParagraphForDef = false;
    } else {
      this.inParagraphForDef = true;
    }
  }

  private consumeCompletedLine(text: string, line: string, lineStart: number) {
    const isBlank = BLANK_MD_LINE.test(line);

    // 1. Inside an open code fence
    if (this.fence) {
      const closeMatch = line.match(FENCE_OPEN);
      if (
        closeMatch &&
        closeMatch[2][0] === this.fence.char &&
        closeMatch[2].length >= this.fence.len &&
        /^[ \t]*$/.test(closeMatch[3])
      ) {
        this.fence = null;
        this.justClosedBlock = true;
      }
      this.prevLineBlank = false;
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      return;
    }

    // 2. Inside a multi-line raw HTML / comment / math block
    if (this.rawBlock) {
      if (closesRawBlock(line, this.rawBlock)) {
        this.rawBlock = null;
        this.justClosedBlock = true;
      }
      this.prevLineBlank = false;
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      return;
    }

    // 3. Inside a CommonMark type 6/7 HTML block (ends on a blank line)
    if (this.inHtmlBlock) {
      if (this.customTags.length > 0 && line.includes('<')) {
        this.currentBlockMayHaveCustomTag = true;
      }
      if (isBlank) {
        this.inHtmlBlock = false;
        this.prevLineBlank = true;
      } else {
        this.prevLineBlank = false;
      }
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      return;
    }

    // 4. Blank line at top level
    if (isBlank) {
      this.prevLineBlank = true;
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      this.prevBqDepth = 0;
      return;
    }

    // 5. Decide whether `lineStart` begins a guaranteed independent top-level block
    let shouldSplit = false;

    if (ATX_HEADING_COL0.test(line)) {
      this.inList = false;
      this.inIndentedCode = false;
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      shouldSplit = true;
    } else if (this.justClosedBlock) {
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      if (this.inList) {
        const isCol0 = line[0] !== ' ' && line[0] !== '\t';
        if (isCol0 && !LIST_ITEM_OPEN.test(line) && !SETEXT_UNDERLINE.test(line)) {
          this.inList = false;
          this.inIndentedCode = false;
          shouldSplit = true;
        }
      } else {
        this.inIndentedCode = false;
        shouldSplit = true;
      }
    } else if (this.prevLineBlank) {
      if (this.inList) {
        const isCol0 = line[0] !== ' ' && line[0] !== '\t';
        if (isCol0 && !LIST_ITEM_OPEN.test(line) && !SETEXT_UNDERLINE.test(line)) {
          this.inList = false;
          shouldSplit = true;
        }
      } else if (this.inIndentedCode) {
        if (!INDENTED_CODE_LINE.test(line)) {
          this.inIndentedCode = false;
          shouldSplit = true;
        }
      } else {
        shouldSplit = true;
      }
    }

    this.justClosedBlock = false;
    this.prevLineBlank = false;

    // 6. Update container state entered by this new line BEFORE definition probing
    // so code fences / raw HTML / indented code lines are never misread as definitions.
    const fenceOpen = line.match(FENCE_OPEN);
    if (fenceOpen) {
      const markerChar = fenceOpen[2][0];
      const info = fenceOpen[3];
      if (markerChar !== '`' || !info.includes('`')) {
        if (shouldSplit && this.canPlaceBoundary(text, lineStart)) {
          this.recordBoundary(lineStart);
        }
        this.fence = { char: markerChar, len: fenceOpen[2].length };
        this.inIndentedCode = false;
        this.clearDefCandidate();
        this.inParagraphForDef = false;
        return;
      }
    }

    if (!this.inList && !this.inIndentedCode && INDENTED_CODE_LINE.test(line)) {
      if (shouldSplit || lineStart === 0) {
        if (shouldSplit && this.canPlaceBoundary(text, lineStart)) {
          this.recordBoundary(lineStart);
        }
        this.inIndentedCode = true;
        this.clearDefCandidate();
        this.inParagraphForDef = false;
        return;
      }
    }

    if (this.inIndentedCode && INDENTED_CODE_LINE.test(line)) {
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      return;
    }

    const rawOpen = detectRawBlockOpen(line, this.enableMathBlocks);
    if (rawOpen) {
      if (shouldSplit && this.canPlaceBoundary(text, lineStart)) {
        this.recordBoundary(lineStart);
      }
      this.rawBlock = rawOpen;
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      return;
    }

    if (HTML_BLOCK_OPEN.test(line)) {
      if (shouldSplit && this.canPlaceBoundary(text, lineStart)) {
        this.recordBoundary(lineStart);
      }
      if (this.customTags.length > 0 && line.includes('<')) {
        this.currentBlockMayHaveCustomTag = true;
      }
      this.inHtmlBlock = true;
      this.clearDefCandidate();
      this.inParagraphForDef = false;
      return;
    }

    // 7. Reference / footnote definition check (O(1) bounded window, disables splitting if matched)
    this.trackDefinitionOnLine(line);
    if (this.noSplit) {
      return;
    }

    if (shouldSplit && this.canPlaceBoundary(text, lineStart)) {
      this.recordBoundary(lineStart);
    }

    if (this.customTags.length > 0 && line.includes('<')) {
      this.currentBlockMayHaveCustomTag = true;
    }

    if (!this.inList && LIST_ITEM_OPEN.test(line)) {
      this.inList = true;
      this.inIndentedCode = false;
    }
  }
}
