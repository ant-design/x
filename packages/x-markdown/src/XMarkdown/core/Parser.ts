import { Lexer, Marked, type MarkedExtension, Renderer, Token, Tokens } from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';
import { XMarkdownProps } from '../interface';

type ParserOptions = {
  markedConfig?: XMarkdownProps['config'];
  paragraphTag?: string;
  openLinksInNewTab?: boolean;
  components?: XMarkdownProps['components'];
  protectCustomTagNewlines?: boolean;
  disableCustomTagBlockMarkdown?: boolean;
  escapeRawHtml?: boolean;
  cjkFriendly?: boolean;
};

type Tokenize = (
  this: { lexer: object },
  src: string,
  maskedSrc: string,
  prevChar?: string,
) => unknown;

// The CJK set of marked-cjk-friendly 0.1.3, which the package does not export.
const CJK =
  /[\u1100-\u11ff\u20a9\u2329-\u232a\u2630-\u2637\u268a-\u268f\u2e80-\u2e99\u2e9b-\u2ef3\u2f00-\u2fd5\u2ff0-\u303e\u3041-\u3096\u3099-\u30ff\u3105-\u312f\u3131-\u318e\u3190-\u31e5\u31ef-\u321e\u3220-\u3247\u3250-\ua48c\ua490-\ua4c6\ua960-\ua97c\uac00-\ud7a3\ud7b0-\ud7c6\ud7cb-\ud7fb\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe52\ufe54-\ufe66\ufe68-\ufe6b\uff01-\uffbe\uffc2-\uffc7\uffca-\uffcf\uffd2-\uffd7\uffda-\uffdc\uffe0-\uffe6\uffe8-\uffee\u{16fe0}-\u{16fe4}\u{16ff0}-\u{16ff6}\u{17000}-\u{18cda}\u{18cff}-\u{18d20}\u{18d80}-\u{18df2}\u{18e00}-\u{19191}\u{191a0}-\u{191d2}\u{1aff0}-\u{1aff3}\u{1aff5}-\u{1affb}\u{1affd}-\u{1affe}\u{1b000}-\u{1b128}\u{1b132}\u{1b150}-\u{1b152}\u{1b155}\u{1b164}-\u{1b168}\u{1b170}-\u{1b2fb}\u{1d300}-\u{1d356}\u{1d360}-\u{1d376}\u{1f1ae}\u{1f200}\u{1f202}\u{1f210}-\u{1f219}\u{1f21b}-\u{1f22e}\u{1f230}-\u{1f231}\u{1f237}\u{1f23b}\u{1f240}-\u{1f248}\u{1f260}-\u{1f265}\u{1f7da}\u{20000}-\u{3fffd}]/u;

const isVariationSelector = (text: string, i: number) => {
  const code = text.charCodeAt(i);
  return code >= 0xfe00 && code <= 0xfe0f;
};
const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/** The code point ending at `end`, looking past a variation selector like the extension does. */
const codePointBefore = (text: string, end: number) => {
  let i = end - 1;
  if (isVariationSelector(text, i)) i -= 1;
  else if (
    text.charCodeAt(i - 1) === 0xdb40 &&
    text.charCodeAt(i) >= 0xdd00 &&
    text.charCodeAt(i) <= 0xddef
  )
    i -= 2;
  if (i < 0) return undefined;
  if (isLow(text.charCodeAt(i)) && isHigh(text.charCodeAt(i - 1))) return text.codePointAt(i - 1);
  return text.charCodeAt(i);
};

const isCjk = (codePoint?: number) =>
  codePoint !== undefined && CJK.test(String.fromCodePoint(codePoint));

/** Whether a CJK character sits next to one of the token's delimiter runs. */
const touchesCjk = (raw: string, src: string, maskedSrc: string, prevChar: string) => {
  const open = /^[*_~]+/.exec(raw)?.[0].length ?? 0;
  const close = /[*_~]+$/.exec(raw)?.[0].length ?? 0;
  // marked passes `prevChar` as one UTF-16 unit; recover the whole code point from `maskedSrc`.
  const start = maskedSrc.length - src.length;
  return [
    start > 0 ? codePointBefore(maskedSrc, start) : prevChar.codePointAt(0),
    raw.codePointAt(open),
    codePointBefore(raw, raw.length - close),
    src.codePointAt(raw.length),
  ].some(isCjk);
};

type ParseOptions = {
  injectTail?: boolean;
};

export type TailOutcome = 'injected' | 'blocked' | 'none';

export const other = {
  escapeTestNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/,
  escapeTest: /[&<>"'/]/,
  notSpaceStart: /^\S*/,
  endingNewline: /\n$/,
  escapeReplace: /[&<>"'/]/g,
  escapeReplaceNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
  completeFencedCode: /^ {0,3}(`{3,}|~{3,})([\s\S]*?)\n {0,3}\1[ \n\t]*$/,
};

const escapeReplacements: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;',
};
const getEscapeReplacement = (ch: string) => escapeReplacements[ch];

export function escapeHtml(html: string, encode?: boolean) {
  if (encode) {
    if (other.escapeTest.test(html)) {
      return html.replace(other.escapeReplace, getEscapeReplacement);
    }
  } else {
    if (other.escapeTestNoEncode.test(html)) {
      return html.replace(other.escapeReplaceNoEncode, getEscapeReplacement);
    }
  }

  return html;
}

// Symbol to mark tokens for tail injection (avoids property name conflicts)
const TAIL_MARKER = Symbol('tailMarker');

// Sentinel characters (Unicode Private Use Area) wrapping placeholders for
// protected newlines inside custom tags. Using PUA characters instead of `__`
// avoids the placeholder being interpreted as markdown syntax (e.g. `__bold__`).
const PLACEHOLDER_PREFIX = '\uE000X_MD_NL_';
const PLACEHOLDER_SUFFIX = '\uE001';
const PLACEHOLDER_REGEX = /\uE000X_MD_NL_\d+\uE001/g;
const LATEX_EXTENSION_BRAND = Symbol.for('x-markdown.latex');
const LATEX_STATEFUL_BRAND = Symbol.for('x-markdown.latex.stateful-macros');
const LATEX_ORIG_RENDERER = Symbol.for('x-markdown.latex.orig-renderer');
const LATEX_ORIG_TOKENIZER = Symbol.for('x-markdown.latex.orig-tokenizer');
const LATEX_ORIG_START = Symbol.for('x-markdown.latex.orig-start');

// Verified container tags whose independent per-block HTML parsing never triggers
// browser foster-parenting or invalid anchor/table nesting across sibling blocks.
const SAFE_SPLIT_PARAGRAPH_TAGS = new Set(['p', 'div', 'span']);

// Type for tokens that can be marked for tail injection
type MarkableToken = Token & { [TAIL_MARKER]?: boolean };

class Parser {
  options: ParserOptions;
  markdownInstance: Marked;
  public readonly canSplitBlocks: boolean;
  public readonly canFastLex: boolean;
  public readonly canSlotCacheStreaming: boolean;
  public readonly hasBlockLatex: boolean;
  public readonly hasStatefulLatexMacros: boolean;
  private injectTail = false;
  private lastTailOutcome: TailOutcome = 'none';

  constructor(options: ParserOptions = {}) {
    this.options = options;
    this.markdownInstance = new Marked();

    const cfg = options.markedConfig;
    const extensions = cfg?.extensions;
    let allExtensionsBrandedLatex = true;
    let allExtensionsPureLatexRenderer = true;
    let anyStatefulLatex = false;
    let hasBlockLatex = false;

    if (Array.isArray(extensions)) {
      for (const ext of extensions) {
        const branded = ext as unknown as Record<symbol, unknown> | undefined;
        if (!branded?.[LATEX_EXTENSION_BRAND]) {
          allExtensionsBrandedLatex = false;
          allExtensionsPureLatexRenderer = false;
        } else {
          if (branded[LATEX_STATEFUL_BRAND]) {
            anyStatefulLatex = true;
          }
          if ('renderer' in ext && branded[LATEX_ORIG_RENDERER] !== ext.renderer) {
            allExtensionsPureLatexRenderer = false;
          }
          if ('tokenizer' in ext && branded[LATEX_ORIG_TOKENIZER] !== ext.tokenizer) {
            allExtensionsPureLatexRenderer = false;
          }
          if ('start' in ext && branded[LATEX_ORIG_START] !== ext.start) {
            allExtensionsPureLatexRenderer = false;
          }
          if (ext.name === 'blockKatex') {
            hasBlockLatex = true;
          }
        }
      }
    } else if (extensions) {
      allExtensionsBrandedLatex = false;
      allExtensionsPureLatexRenderer = false;
    }

    this.hasBlockLatex = hasBlockLatex;
    this.hasStatefulLatexMacros = anyStatefulLatex;

    const pTag = (options.paragraphTag || 'p').toLowerCase();
    const isSafeParagraphTag = SAFE_SPLIT_PARAGRAPH_TAGS.has(pTag);

    this.canSplitBlocks =
      isSafeParagraphTag &&
      !options.protectCustomTagNewlines &&
      !options.disableCustomTagBlockMarkdown &&
      !cfg?.pedantic &&
      !cfg?.hooks &&
      !cfg?.walkTokens &&
      !cfg?.renderer &&
      !cfg?.tokenizer &&
      !cfg?.silent &&
      !cfg?.async &&
      !anyStatefulLatex &&
      allExtensionsBrandedLatex &&
      allExtensionsPureLatexRenderer;

    this.canFastLex = this.canSplitBlocks && !options.escapeRawHtml;

    this.canSlotCacheStreaming = this.canSplitBlocks;

    this.configureLinkRenderer();
    this.configureParagraphRenderer();
    this.configureCodeRenderer();
    this.configureHtmlEscapeRenderer();
    this.configureTailInjection();
    this.configureCjkFriendly();
    // User config at last
    this.markdownInstance.use(options.markedConfig || {});
  }

  public lexBlocks(normalizedSrc: string): { tokens: Token[]; hasLinks: boolean } {
    const lexer = new Lexer(this.markdownInstance.defaults);
    const tokens = lexer.blockTokens(normalizedSrc, []);
    return {
      tokens,
      hasLinks: Object.keys(lexer.tokens.links).length > 0,
    };
  }

  public extractHtmlTokenRaws(markdownSnippet: string): string[] {
    const tokens = this.markdownInstance.lexer(markdownSnippet);
    const out: string[] = [];
    const visit = (list: Token[] | undefined) => {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t.type === 'html' || t.type === 'tag') {
          out.push(t.raw);
        }
        if ('tokens' in t && Array.isArray(t.tokens)) {
          visit(t.tokens);
        }
        if (t.type === 'list') {
          const items = (t as Tokens.List).items;
          for (let j = 0; j < items.length; j++) visit(items[j].tokens);
        } else if (t.type === 'table') {
          const tbl = t as Tokens.Table;
          for (let c = 0; c < tbl.header.length; c++) visit(tbl.header[c].tokens);
          for (let r = 0; r < tbl.rows.length; r++) {
            for (let c = 0; c < tbl.rows[r].length; c++) visit(tbl.rows[r][c].tokens);
          }
        }
      }
    };
    visit(tokens);
    return out;
  }

  /**
   * CommonMark only lets `**` / `*` / `~~` close when the side facing the outer
   * text is whitespace or punctuation, so `**重点：**请注意` stays literal and
   * flickers between bold and `**` while streaming. marked-cjk-friendly treats
   * CJK characters like punctuation for that check; ASCII-only input is parsed
   * exactly as before. Its tokenizers mirror marked internals, so every failure
   * degrades to marked's own behaviour: if the factory throws, no override is
   * registered; if a tokenizer throws, it returns `false`, which makes marked
   * fall back to its built-in tokenizer.
   */
  private configureCjkFriendly() {
    if (this.options.cjkFriendly === false) return;

    let tokenizer: Record<string, Tokenize> | undefined;
    try {
      tokenizer = markedCjkFriendly().tokenizer as Record<string, Tokenize> | undefined;
    } catch {
      return;
    }
    if (!tokenizer) return;

    const safeTokenizer: Record<string, Tokenize> = {};
    for (const name of Object.keys(tokenizer)) {
      const tokenize = tokenizer[name];
      // Probe the extension and marked's built-in tokenizer with child parsing stubbed out, so
      // only the delimiter decision is compared. Same match: marked handles it. Different
      // match: the extension wins only when a CJK character touches a delimiter run, and only
      // then are its children parsed. Text without CJK stays identical to marked (the
      // extension's own `del` disagrees with GFM on e.g. `~.~*` and `~*~é`), `pedantic` keeps
      // working, and no subtree is parsed twice.
      safeTokenizer[name] = function (
        this: { lexer: object },
        src: string,
        maskedSrc: string,
        prevChar = '',
      ) {
        try {
          const builtin = (Object.getPrototypeOf(this) as Record<string, Tokenize | undefined>)[
            name
          ];
          const lexer = this.lexer;
          let mine: { type?: unknown; raw?: unknown } | undefined;
          let base: { type?: unknown; raw?: unknown } | undefined;
          this.lexer = Object.create(lexer, { inlineTokens: { value: () => [] } });
          try {
            mine = tokenize.call(this, src, maskedSrc, prevChar) as typeof mine;
            base = builtin?.call(this, src, maskedSrc, prevChar) as typeof base;
          } finally {
            this.lexer = lexer;
          }
          if (!mine || typeof mine.raw !== 'string') return false;
          if (base && base.type === mine.type && base.raw === mine.raw) return false;
          if (!touchesCjk(mine.raw, src, maskedSrc, prevChar)) return false;
          return tokenize.call(this, src, maskedSrc, prevChar);
        } catch {
          return false;
        }
      };
    }
    this.markdownInstance.use({ tokenizer: safeTokenizer } as MarkedExtension);
  }

  private configureHtmlEscapeRenderer() {
    if (!this.options.escapeRawHtml) return;

    this.markdownInstance.use({
      renderer: {
        html(this: Renderer, token: Tokens.HTML | Tokens.Tag) {
          const { raw = '', text = '' } = token;
          return escapeHtml(raw || text, true);
        },
      },
    });
  }

  private configureLinkRenderer() {
    if (!this.options.openLinksInNewTab) return;

    this.markdownInstance.use({
      renderer: {
        link(this: Renderer, { href, title, tokens }: Tokens.Link) {
          const text = this.parser.parseInline(tokens);
          const titleAttr = title ? ` title="${title}"` : '';
          return `<a href="${href}"${titleAttr} target="_blank" rel="noopener noreferrer">${text}</a>`;
        },
      },
    });
  }

  private configureParagraphRenderer() {
    const { paragraphTag } = this.options;
    if (!paragraphTag) return;

    this.markdownInstance.use({
      renderer: {
        paragraph(this: Renderer, { tokens }: Tokens.Paragraph) {
          return `<${paragraphTag}>${this.parser.parseInline(tokens)}</${paragraphTag}>\n`;
        },
      },
    });
  }

  private configureCodeRenderer() {
    this.markdownInstance.use({
      renderer: {
        code({ text, raw, lang, escaped, codeBlockStyle }: Tokens.Code): string {
          const infoString = (lang || '').trim();
          const langString = infoString.match(other.notSpaceStart)?.[0];
          const code = `${text.replace(other.endingNewline, '')}\n`;
          const isIndentedCode = codeBlockStyle === 'indented';
          const streamStatus =
            isIndentedCode || other.completeFencedCode.test(raw) ? 'done' : 'loading';

          const escapedCode = escaped ? code : escapeHtml(code, true);
          const classAttr = langString ? ` class="language-${escapeHtml(langString)}"` : '';
          const dataAttrs =
            ` data-block="true" data-state="${streamStatus}"` +
            (infoString ? ` data-lang="${escapeHtml(infoString)}"` : '');

          return `<pre><code${dataAttrs}${classAttr}>${escapedCode}</code></pre>\n`;
        },
      },
    });
  }

  private configureTailInjection() {
    const parser = this;
    this.markdownInstance.use({
      hooks: {
        processAllTokens(tokens) {
          if (!parser.injectTail) return tokens;

          const lastNonEmpty = parser.findLastNonEmptyToken(tokens as Token[]);
          if (lastNonEmpty?.type === 'text') {
            (lastNonEmpty as MarkableToken)[TAIL_MARKER] = true;
            parser.lastTailOutcome = 'injected';
          } else if (lastNonEmpty) {
            parser.lastTailOutcome = 'blocked';
          } else {
            parser.lastTailOutcome = 'none';
          }
          return tokens;
        },
      },
      renderer: {
        text(this: Renderer, token: Tokens.Text | Tokens.Escape) {
          const text =
            'tokens' in token && token.tokens
              ? this.parser.parseInline(token.tokens)
              : 'escaped' in token && token.escaped
                ? token.text
                : escapeHtml(token.text);

          // Inject xmd-tail after the marked text token
          if ((token as MarkableToken)[TAIL_MARKER]) {
            return `${text}<xmd-tail></xmd-tail>`;
          }
          return text;
        },
      },
    });
  }

  private protectCustomTags(
    content: string,
    disableBlockMarkdown: boolean,
  ): {
    protected: string;
    placeholders: Map<string, string>;
  } {
    const placeholders = new Map<string, string>();
    const customTagNames = Object.keys(this.options.components || {});

    if (customTagNames.length === 0) {
      return { protected: content, placeholders };
    }

    let placeholderIndex = 0;
    const protectNewlines = (value: string) =>
      value.replace(/\n/g, () => {
        const ph = `${PLACEHOLDER_PREFIX}${placeholderIndex++}${PLACEHOLDER_SUFFIX}`;
        placeholders.set(ph, '\n');
        return ph;
      });
    const tagNamePattern = customTagNames
      .map((name) => name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');

    const openTagRegex = new RegExp(`<(${tagNamePattern})(?:\\s[^>]*)?>`, 'gi');
    const closeTagRegex = new RegExp(`</(${tagNamePattern})>`, 'gi');

    const positions: Array<{
      index: number;
      type: 'open' | 'close';
      tagName: string;
      match: string;
    }> = [];

    let match = openTagRegex.exec(content);
    while (match !== null) {
      positions.push({
        index: match.index,
        type: 'open',
        tagName: match[1].toLowerCase(),
        match: match[0],
      });
      match = openTagRegex.exec(content);
    }

    closeTagRegex.lastIndex = 0;
    match = closeTagRegex.exec(content);
    while (match !== null) {
      positions.push({
        index: match.index,
        type: 'close',
        tagName: match[1].toLowerCase(),
        match: match[0],
      });
      match = closeTagRegex.exec(content);
    }

    positions.sort((a, b) => a.index - b.index);

    const stack: Array<{ tagName: string; start: number; openTag: string }> = [];
    const result: string[] = [];
    let lastIndex = 0;

    for (const pos of positions) {
      if (pos.type === 'open') {
        // Self-closing tags don't have inner content
        if (!pos.match.endsWith('/>')) {
          stack.push({ tagName: pos.tagName, start: pos.index, openTag: pos.match });
        }
      } else if (
        pos.type === 'close' &&
        stack.length > 0 &&
        stack[stack.length - 1].tagName === pos.tagName
      ) {
        const open = stack.pop()!;
        if (stack.length === 0) {
          const startPos = open.start;
          const endPos = pos.index + pos.match.length;
          const openTag = open.openTag;
          const closeTag = pos.match;
          const innerContent = content.slice(startPos + openTag.length, pos.index);

          if (lastIndex < startPos) {
            result.push(content.slice(lastIndex, startPos));
          }

          if (disableBlockMarkdown && innerContent.includes('\n')) {
            // Neutralize block-level markdown boundaries inside custom tags
            // while still allowing inline markdown to be parsed later.
            const protectedInner = protectNewlines(innerContent);
            result.push(openTag + protectedInner + closeTag);
          } else if (innerContent.includes('\n\n')) {
            // Preserve the original behavior of only protecting blank-line
            // paragraph breaks so existing block markdown inside custom tags
            // keeps rendering unless the stronger flag is enabled.
            const protectedInner = innerContent.replace(/\n{2,}/g, (newlines) =>
              protectNewlines(newlines),
            );
            result.push(openTag + protectedInner + closeTag);
          } else {
            result.push(openTag + innerContent + closeTag);
          }

          lastIndex = endPos;
        }
      }
    }

    if (lastIndex < content.length) {
      result.push(content.slice(lastIndex));
    }

    return { protected: result.join(''), placeholders };
  }

  private restorePlaceholders(content: string, placeholders: Map<string, string>): string {
    if (placeholders.size === 0) {
      return content;
    }
    return content.replace(PLACEHOLDER_REGEX, (match) => placeholders.get(match) ?? match);
  }

  /**
   * Find the last non-empty token in the token tree (reverse search)
   */
  private findLastNonEmptyToken(tokens: Token[]): Token | null {
    for (let i = tokens.length - 1; i >= 0; i--) {
      const token = tokens[i];

      // Check for list items (list -> items -> list_item)
      if (token.type === 'list' && 'items' in token && Array.isArray(token.items)) {
        for (let j = token.items.length - 1; j >= 0; j--) {
          const item = token.items[j];
          if ('tokens' in item && item.tokens && item.tokens.length > 0) {
            const found = this.findLastNonEmptyToken(item.tokens as Token[]);
            if (found) return found;
          }
        }
      }

      // Depth-first: check nested tokens first
      if ('tokens' in token && token.tokens && token.tokens.length > 0) {
        const found = this.findLastNonEmptyToken(token.tokens as Token[]);
        if (found) return found;
      }

      // Check if this is a valid token with content
      if (token.type === 'text') {
        const textContent = 'text' in token ? token.text : '';
        // Skip empty text tokens
        if (textContent.trim()) {
          return token;
        }
      } else if (token.type === 'html' || token.type === 'tag') {
        return token;
      }
    }
    return null;
  }

  public parseWithTailInfo(
    content: string,
    parseOptions?: ParseOptions,
  ): { html: string; tailOutcome: TailOutcome } {
    this.lastTailOutcome = 'none';
    const html = this.parse(content, parseOptions);
    return { html, tailOutcome: this.lastTailOutcome };
  }

  public parse(content: string, parseOptions?: ParseOptions) {
    // Set tail injection flag
    this.injectTail = parseOptions?.injectTail ?? false;
    this.lastTailOutcome = 'none';

    // Protect custom tags if needed
    if (this.options.protectCustomTagNewlines || this.options.disableCustomTagBlockMarkdown) {
      const { protected: protectedContent, placeholders } = this.protectCustomTags(
        content,
        !!this.options.disableCustomTagBlockMarkdown,
      );
      const parsed = this.markdownInstance.parse(protectedContent) as string;
      return this.restorePlaceholders(parsed, placeholders);
    }

    return this.markdownInstance.parse(content) as string;
  }
}

export default Parser;
