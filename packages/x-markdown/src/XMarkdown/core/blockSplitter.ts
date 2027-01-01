import { Lexer } from 'marked';
import { detectUnclosedComponentTags } from './detectUnclosedComponentTags';

const ATX_HEADING_COL0 = /^#{1,6}[ \t]/;
const FENCE_OPEN = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const DEFINITION_LINE = /^ {0,3}\[[^\]]*\]:/;
const LIST_ITEM_OPEN = /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/;
const SETEXT_UNDERLINE = /^ {0,3}(?:=+|-+)[ \t]*$/;
const INDENTED_CODE_LINE = /^(?: {4,}|\t)/;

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

interface RawBlockCloser {
  close: string;
  exact: boolean;
}

function detectRawBlockOpen(line: string): RawBlockCloser | null {
  const type1 = line.match(RAW_HTML_TYPE1_OPEN);
  if (type1) {
    const close = `</${type1[1].toLowerCase()}`;
    return line.toLowerCase().includes(close) ? null : { close, exact: false };
  }
  if (HTML_COMMENT_OPEN.test(line)) {
    return line.includes('-->') ? null : { close: '-->', exact: false };
  }
  if (HTML_PI_OPEN.test(line)) {
    return line.includes('?>') ? null : { close: '?>', exact: false };
  }
  if (HTML_CDATA_OPEN.test(line)) {
    return line.includes(']]>') ? null : { close: ']]>', exact: false };
  }
  if (HTML_DECL_OPEN.test(line)) {
    return line.includes('>') ? null : { close: '>', exact: false };
  }
  const dollar = line.match(MATH_DOLLAR_BLOCK);
  if (dollar) {
    return { close: dollar[1], exact: true };
  }
  if (MATH_BRACKET_OPEN.test(line)) {
    return line.includes('\\]') ? null : { close: '\\]', exact: false };
  }
  return null;
}

function closesRawBlock(line: string, raw: RawBlockCloser): boolean {
  return raw.exact ? line.trim() === raw.close : line.toLowerCase().includes(raw.close);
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

  private reset(customTags: string[], customTagsKey: string) {
    this.prevText = '';
    this.customTags = customTags;
    this.customTagsKey = customTagsKey;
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
  }

  private hasRealReferenceDefinition(text: string, endOffset: number): boolean {
    const blockStart = this.offsets.length > 0 ? this.offsets[this.offsets.length - 1] : 0;
    const slice = text.slice(blockStart, endOffset);
    return Object.keys(Lexer.lex(slice, { gfm: true }).links).length > 0;
  }

  public split(text: string, customTags: string[] = []): string[] {
    if (!text) return [];
    const tagsKey = customTags.length > 0 ? customTags.join('\0') : '';
    if (tagsKey !== this.customTagsKey || !text.startsWith(this.prevText)) {
      this.reset(customTags, tagsKey);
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
      this.consumeCompletedLine(text, line, cursor, nl + 1);
      cursor = nl + 1;

      if (this.noSplit) {
        this.lineCursor = cursor;
        return [text];
      }
    }
    this.lineCursor = cursor;

    // Also inspect the trailing partial line (without '\n') in block context so
    // a genuine trailing `[ref]: /url` drops splits while bare `[ref]:`, paragraph
    // continuation `text\n[ref]: /url` or inline code keeps its blocks (#2119).
    if (cursor < text.length) {
      const tailLine = text.slice(cursor);
      if (
        !this.fence &&
        !this.rawBlock &&
        !this.inHtmlBlock &&
        DEFINITION_LINE.test(tailLine) &&
        this.hasRealReferenceDefinition(text, text.length)
      ) {
        this.noSplit = true;
        this.offsets = [];
        return [text];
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
    if (lineStart <= blockStart) return false;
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

  private consumeCompletedLine(text: string, line: string, lineStart: number, lineEnd: number) {
    const trimmed = line.trim();
    const isBlank = trimmed === '';

    // 1. Inside an open code fence
    if (this.fence) {
      const closeMatch = line.match(FENCE_OPEN);
      if (
        closeMatch &&
        closeMatch[2][0] === this.fence.char &&
        closeMatch[2].length >= this.fence.len &&
        closeMatch[3].trim() === ''
      ) {
        this.fence = null;
        this.justClosedBlock = true;
      }
      this.prevLineBlank = false;
      return;
    }

    // 2. Inside a multi-line raw HTML / comment / math block
    if (this.rawBlock) {
      if (closesRawBlock(line, this.rawBlock)) {
        this.rawBlock = null;
        this.justClosedBlock = true;
      }
      this.prevLineBlank = false;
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
      return;
    }

    // 4. Blank line at top level
    if (isBlank) {
      this.prevLineBlank = true;
      return;
    }

    // 5. Reference / footnote definition disables splitting across the whole document
    if (DEFINITION_LINE.test(line)) {
      // Footnote definitions (`[^1]: text`) are not in Lexer.links, so verify
      // either a footnote marker `[^...]:` at block start or a real link definition.
      const isFootnoteDef = /^ {0,3}\[\^[^\]]+\]:/.test(line);
      if (isFootnoteDef || this.hasRealReferenceDefinition(text, lineEnd)) {
        this.noSplit = true;
        this.offsets = [];
        return;
      }
    }

    // 6. Decide whether `lineStart` begins a guaranteed independent top-level block
    let shouldSplit = false;

    if (ATX_HEADING_COL0.test(line)) {
      this.inList = false;
      this.inIndentedCode = false;
      shouldSplit = true;
    } else if (this.justClosedBlock) {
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

    if (shouldSplit && this.canPlaceBoundary(text, lineStart)) {
      this.recordBoundary(lineStart);
    }

    if (this.customTags.length > 0 && line.includes('<')) {
      this.currentBlockMayHaveCustomTag = true;
    }

    // 7. Update container state entered by this new line
    const fenceOpen = line.match(FENCE_OPEN);
    if (fenceOpen) {
      const markerChar = fenceOpen[2][0];
      const info = fenceOpen[3];
      if (markerChar !== '`' || !info.includes('`')) {
        this.fence = { char: markerChar, len: fenceOpen[2].length };
        this.inList = false;
        this.inIndentedCode = false;
        return;
      }
    }

    const rawOpen = detectRawBlockOpen(line);
    if (rawOpen) {
      this.rawBlock = rawOpen;
      return;
    }

    if (HTML_BLOCK_OPEN.test(line)) {
      this.inHtmlBlock = true;
      return;
    }

    if (!this.inList && LIST_ITEM_OPEN.test(line)) {
      this.inList = true;
      this.inIndentedCode = false;
      return;
    }

    if (!this.inList && !this.inIndentedCode && INDENTED_CODE_LINE.test(line) && shouldSplit) {
      this.inIndentedCode = true;
    }
  }
}
