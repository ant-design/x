import type { DOMNode, Element } from 'html-react-parser';
import type { Token, Tokens } from 'marked';
import React, { type ReactNode } from 'react';
import type { ComponentProps, XMarkdownProps } from '../interface';
import { IncrementalBlockSplitter } from './blockSplitter';
import Parser, { other } from './Parser';
import type Renderer from './Renderer';

const STANDARD_HTML_TAGS = new Set([
  'p',
  'div',
  'span',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'hr',
  'br',
  'a',
  'img',
  'strong',
  'em',
  'del',
]);

const VOID_HTML_TAGS = new Set(['br', 'hr', 'img']);

const FAST_SUPPORTED_TOKEN_TYPES = new Set([
  'space',
  'heading',
  'paragraph',
  'text',
  'strong',
  'em',
  'del',
  'codespan',
  'code',
  'blockquote',
  'list',
  'list_item',
  'hr',
  'br',
  'link',
  'image',
  'escape',
  'table',
  'inlineKatex',
  'blockKatex',
]);

// Only decode known standard entities on the fast path; any exotic named entity
// (e.g. &mdash;, &copy;) returns null so the block transparently uses DOMPurify/HTML5 decoding.
const ENTITY_PATTERN = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(amp|lt|gt|quot|apos|nbsp));/g;
const ALL_AMP_ENTITY_LOOKAHEAD = /&[a-zA-Z0-9#]+;/g;
const SAFE_FAST_URI =
  /^(?:https?:|mailto:|tel:|#|\/(?!\/)|\.(?:\/|\.)?[a-zA-Z0-9]|[^:\s\\/<>"'`]+$)/i;

function hasControlOrWhitespace(input: string): boolean {
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0x20 || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
};

function tryDecodeTextEntities(input: string): string | null {
  if (!input.includes('&')) return input;

  // Verify every `&...;` sequence in input is handled by ENTITY_PATTERN; otherwise fallback.
  const allMatches = input.match(ALL_AMP_ENTITY_LOOKAHEAD);
  if (allMatches) {
    for (let i = 0; i < allMatches.length; i++) {
      ENTITY_PATTERN.lastIndex = 0;
      if (!ENTITY_PATTERN.test(allMatches[i])) {
        return null;
      }
    }
  }

  ENTITY_PATTERN.lastIndex = 0;
  let sawC1Numeric = false;
  const decoded = input.replace(
    ENTITY_PATTERN,
    (_m, dec?: string, hex?: string, named?: string) => {
      if (named) return NAMED_ENTITIES[named] ?? _m;
      const cp = dec ? Number.parseInt(dec, 10) : Number.parseInt(hex!, 16);
      if (cp >= 0x80 && cp <= 0x9f) {
        sawC1Numeric = true;
        return _m;
      }
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '\uFFFD';
      return String.fromCodePoint(cp);
    },
  );
  return sawC1Numeric ? null : decoded;
}

function cleanMarkedUrl(href: string): string | null {
  try {
    return encodeURI(href).replace(/%25/g, '%');
  } catch {
    return null;
  }
}

function isFastSafeUri(rawUri: string, customAllowedRegexp?: RegExp): boolean {
  if (!rawUri) return true;
  if (hasControlOrWhitespace(rawUri)) return false;
  if (customAllowedRegexp) {
    if (customAllowedRegexp.global || customAllowedRegexp.sticky) {
      customAllowedRegexp.lastIndex = 0;
    }
    return customAllowedRegexp.test(rawUri);
  }
  return SAFE_FAST_URI.test(rawUri);
}

/**
 * Matches Marked + browser HTML parser ordering:
 * 1. `cleanUrl` percent-encodes raw href (unless `openLinksInNewTab` custom link renderer is used)
 * 2. HTML entities decode
 * 3. Protocol and control/whitespace check validates the final decoded target
 */
function resolveFastUrl(
  rawHref: string,
  skipCleanUrl: boolean,
  customAllowedRegexp?: RegExp,
): string | null {
  const encoded = skipCleanUrl ? rawHref : cleanMarkedUrl(rawHref);
  if (encoded === null) return null;
  const decoded = tryDecodeTextEntities(encoded);
  if (decoded === null) return null;
  if (!isFastSafeUri(decoded, customAllowedRegexp)) return null;
  return decoded;
}

type TailKind = 'text' | 'html' | 'none';

/**
 * Mirrors Parser.findLastNonEmptyToken semantics so cross-block tail placement
 * is 100% identical to whole-document parsing.
 */
function inspectBlockTailKind(tokens: Token[]): { kind: TailKind; target: Token | null } {
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];

    if (token.type === 'list' && 'items' in token && Array.isArray(token.items)) {
      for (let j = token.items.length - 1; j >= 0; j--) {
        const item = token.items[j];
        if ('tokens' in item && item.tokens && item.tokens.length > 0) {
          const found = inspectBlockTailKind(item.tokens as Token[]);
          if (found.kind !== 'none') return found;
        }
      }
    }

    if ('tokens' in token && token.tokens && token.tokens.length > 0) {
      const found = inspectBlockTailKind(token.tokens as Token[]);
      if (found.kind !== 'none') return found;
    }

    if (token.type === 'text') {
      const textContent = 'text' in token ? String(token.text ?? '') : '';
      if (textContent.trim()) {
        return { kind: 'text', target: token };
      }
    } else if (token.type === 'html' || token.type === 'tag') {
      return { kind: 'html', target: null };
    }
  }
  return { kind: 'none', target: null };
}

interface CachedBlockEntry {
  /** Only populated when the block contains zero custom `components` overrides */
  staticNode: ReactNode | null;
  /** Sanitized HTML cache for blocks that took the HTML fallback path and contain custom components */
  cleanHtml: string | null;
  /** Cached lexer tokens for blocks on the fast path that contain custom components (e.g. code/table) */
  fastTokens: Token[] | null;
  tailKind: TailKind;
}

const MAX_BLOCK_CACHE_SIZE = 2048;
const MAX_KATEX_VNODE_CACHE_SIZE = 512;
const MAX_TABLE_ROW_CACHE_SIZE = 1024;
const ELEMENT_DOM_MAP = new WeakMap<object, Element>();

function collectDomChildren(children: ReactNode | undefined, out: DOMNode[]) {
  if (children === null || children === undefined || typeof children === 'boolean') {
    return;
  }
  if (Array.isArray(children)) {
    for (let i = 0; i < children.length; i++) {
      collectDomChildren(children[i], out);
    }
    return;
  }
  if (typeof children === 'string' || typeof children === 'number') {
    const str = String(children);
    if (str.length > 0) {
      out.push({
        type: 'text',
        data: str,
        parent: null,
        prev: null,
        next: null,
      } as unknown as DOMNode);
    }
    return;
  }
  if (typeof children === 'object') {
    const mapped = ELEMENT_DOM_MAP.get(children);
    if (mapped) {
      out.push(mapped as unknown as DOMNode);
    }
  }
}

function makeSyntheticDomNode(
  name: string,
  attribs: Record<string, string>,
  children?: ReactNode,
): Element {
  const childNodes: DOMNode[] = [];
  collectDomChildren(children, childNodes);
  const el = {
    type: 'tag',
    name,
    attribs,
    children: childNodes,
    parent: null,
    prev: null,
    next: null,
  } as unknown as Element;

  for (let i = 0; i < childNodes.length; i++) {
    const node = childNodes[i] as unknown as {
      parent: Element | null;
      prev: DOMNode | null;
      next: DOMNode | null;
    };
    node.parent = el;
    node.prev = i > 0 ? childNodes[i - 1] : null;
    node.next = i + 1 < childNodes.length ? childNodes[i + 1] : null;
  }
  return el;
}

export class FastBlockEngine {
  private readonly parser: Parser;
  private readonly renderer: Renderer;
  private readonly splitter = new IncrementalBlockSplitter();
  private readonly customTagNames: string[];
  private readonly customComponentSet: Set<string>;
  private readonly canUseTokenFastPath: boolean;
  private readonly customUriRegexp?: RegExp;

  private readonly blockCache = new Map<string, CachedBlockEntry>();
  private readonly katexVNodeCache = new Map<string, ReactNode>();
  private readonly tableRowCache = new Map<
    string,
    { element: React.ReactElement; cidDelta: number }
  >();

  constructor(parser: Parser, renderer: Renderer) {
    this.parser = parser;
    this.renderer = renderer;

    const components = renderer.getComponents() ?? {};
    this.customTagNames = Object.keys(components).filter((name) => name !== 'xmd-tail');
    this.customComponentSet = new Set(this.customTagNames.map((n) => n.toLowerCase()));

    const purifyCfg = renderer.getUserDompurifyConfig();
    this.customUriRegexp = purifyCfg?.ALLOWED_URI_REGEXP;
    const pTag = (parser.options.paragraphTag || 'p').toLowerCase();
    const isSafeParagraphTag = STANDARD_HTML_TAGS.has(pTag) && !VOID_HTML_TAGS.has(pTag);
    this.canUseTokenFastPath =
      parser.canFastLex &&
      renderer.canFastRender &&
      isSafeParagraphTag &&
      this.isPurifyConfigFastCompatible(purifyCfg);
  }

  private isPurifyConfigFastCompatible(cfg: XMarkdownProps['dompurifyConfig']): boolean {
    if (!cfg) return true;
    const allowedOptionKeys = new Set([
      'FORBID_TAGS',
      'ALLOWED_URI_REGEXP',
      'ADD_TAGS',
      'ADD_ATTR',
    ]);
    for (const key of Object.keys(cfg)) {
      if (!allowedOptionKeys.has(key)) return false;
    }
    if (Array.isArray(cfg.FORBID_TAGS)) {
      for (const tag of cfg.FORBID_TAGS) {
        if (STANDARD_HTML_TAGS.has(String(tag).toLowerCase())) {
          return false;
        }
      }
    }
    return true;
  }

  public splitBlocks(content: string, minSectionChars = 0): string[] {
    if (!this.parser.canSplitBlocks) {
      return content ? [content] : [];
    }
    return this.splitter.split(
      content,
      this.customTagNames,
      minSectionChars,
      this.parser.hasBlockLatex,
    );
  }

  /**
   * Determines which block index (if any) should receive the `xmd-tail` marker
   * so behavior matches whole-document `Parser.findLastTextToken` in all cases.
   */
  public resolveTailBlockIndex(blocks: string[]): number {
    for (let i = blocks.length - 1; i >= 0; i--) {
      const kind = this.getBlockTailKind(blocks[i]);
      if (kind === 'text') return i;
      if (kind === 'html') return -1;
    }
    return -1;
  }

  private getBlockTailKind(blockContent: string): TailKind {
    const cached = this.blockCache.get(blockContent);
    if (cached) return cached.tailKind;
    const tokens = this.parser.lex(blockContent);
    return inspectBlockTailKind(tokens).kind;
  }

  /**
   * Render a single block.
   * @param freezeCustomComponents true when inside `streaming.incremental` memoized `<Section>`,
   *   false in non-incremental mode where un-memoized custom components still expect React elements
   *   to be re-created on parent render while skipping all Markdown parsing & DOMPurify work.
   */
  public renderSingleBlock(
    blockContent: string,
    injectTail: boolean,
    isFinalCompleteBlock: boolean,
    freezeCustomComponents: boolean,
  ): ReactNode {
    if (!blockContent) return null;

    if (!injectTail && isFinalCompleteBlock && this.parser.canFastLex) {
      const cached = this.blockCache.get(blockContent);
      if (cached) {
        if (cached.staticNode !== null) {
          return cached.staticNode;
        }
        if (cached.fastTokens !== null) {
          const cidRef = { current: 0 };
          return this.renderTokensToReact(cached.fastTokens, null, cidRef, freezeCustomComponents);
        }
        if (cached.cleanHtml !== null) {
          return this.renderer.renderSanitizedHtml(cached.cleanHtml);
        }
      }
    }

    if (this.canUseTokenFastPath) {
      const tokens = this.parser.lex(blockContent);
      const tailInfo = inspectBlockTailKind(tokens);

      if (this.areTokensFastCompatible(tokens)) {
        try {
          const hasCustom = this.tokensTouchCustomComponents(tokens);
          const hasStatefulMath =
            this.parser.hasStatefulLatexMacros && this.tokensContainLatex(tokens);
          const tailTarget = injectTail && tailInfo.kind === 'text' ? tailInfo.target : null;
          const cidRef = { current: 0 };
          const node = this.renderTokensToReact(
            tokens,
            tailTarget,
            cidRef,
            (freezeCustomComponents || !hasCustom) && !hasStatefulMath,
          );

          if (!injectTail && isFinalCompleteBlock && !hasStatefulMath) {
            this.rememberBlock(blockContent, {
              staticNode: !hasCustom || freezeCustomComponents ? node : null,
              fastTokens: hasCustom && !freezeCustomComponents ? tokens : null,
              cleanHtml: null,
              tailKind: tailInfo.kind,
            });
          }
          return node;
        } catch {
          // Delegate any extension error (e.g. KaTeX throwOnError: true) to
          // `parser.parse` below so Marked formats the error identically.
        }
      }
    }

    // Exact HTML + DOMPurify + html-react-parser fallback for this block
    const html = this.parser.parse(blockContent, { injectTail });
    if (!html) return null;

    if (
      !injectTail &&
      isFinalCompleteBlock &&
      this.parser.canFastLex &&
      !this.parser.hasStatefulLatexMacros
    ) {
      const tokens = this.parser.lex(blockContent);
      const tailKind = inspectBlockTailKind(tokens).kind;
      const hasAnyCustom = this.customComponentSet.size > 0 && this.htmlMayTouchCustom(html);
      if (!hasAnyCustom || freezeCustomComponents) {
        const node = this.renderer.render(html);
        this.rememberBlock(blockContent, {
          staticNode: node,
          fastTokens: null,
          cleanHtml: null,
          tailKind,
        });
        return node;
      }
      const { cleanHtml, node } = this.renderer.sanitizeAndRender(html);
      this.rememberBlock(blockContent, {
        staticNode: null,
        fastTokens: null,
        cleanHtml,
        tailKind,
      });
      return node;
    }

    return this.renderer.render(html);
  }

  public renderDocument(
    content: string,
    options: { injectTail: boolean; freezeCustomComponents: boolean },
  ): ReactNode {
    if (!content) return null;
    if (!this.parser.canFastLex) {
      return this.renderSingleBlock(
        content,
        options.injectTail,
        false,
        options.freezeCustomComponents,
      );
    }
    const blocks = this.splitBlocks(content);
    if (blocks.length <= 1) {
      return this.renderSingleBlock(
        content,
        options.injectTail,
        false,
        options.freezeCustomComponents,
      );
    }

    const tailIdx = options.injectTail ? this.resolveTailBlockIndex(blocks) : -1;
    const elements: ReactNode[] = new Array(blocks.length);
    for (let i = 0; i < blocks.length; i++) {
      const isLast = i === blocks.length - 1;
      const blockNode = this.renderSingleBlock(
        blocks[i],
        i === tailIdx,
        !isLast,
        options.freezeCustomComponents,
      );
      elements[i] = React.createElement(React.Fragment, { key: `xmd-blk-${i}` }, blockNode);
    }
    return elements;
  }

  private rememberBlock(key: string, entry: CachedBlockEntry) {
    if (this.blockCache.size >= MAX_BLOCK_CACHE_SIZE) {
      const oldest = this.blockCache.keys().next().value;
      if (oldest !== undefined) this.blockCache.delete(oldest);
    }
    this.blockCache.set(key, entry);
  }

  private htmlMayTouchCustom(html: string): boolean {
    const lower = html.toLowerCase();
    for (const tag of this.customComponentSet) {
      if (lower.includes(`<${tag}`)) return true;
    }
    return false;
  }

  private tokensContainLatex(tokens: Token[]): boolean {
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type === 'inlineKatex' || t.type === 'blockKatex') return true;
      if ('tokens' in t && Array.isArray(t.tokens) && this.tokensContainLatex(t.tokens)) {
        return true;
      }
      if (t.type === 'list') {
        const list = t as Tokens.List;
        for (let j = 0; j < list.items.length; j++) {
          if (
            Array.isArray(list.items[j].tokens) &&
            this.tokensContainLatex(list.items[j].tokens)
          ) {
            return true;
          }
        }
      } else if (t.type === 'table') {
        const table = t as Tokens.Table;
        for (let c = 0; c < table.header.length; c++) {
          if (this.tokensContainLatex(table.header[c].tokens)) return true;
        }
        for (let r = 0; r < table.rows.length; r++) {
          for (let c = 0; c < table.rows[r].length; c++) {
            if (this.tokensContainLatex(table.rows[r][c].tokens)) return true;
          }
        }
      }
    }
    return false;
  }

  private areTokensFastCompatible(tokens: Token[]): boolean {
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (!FAST_SUPPORTED_TOKEN_TYPES.has(t.type)) return false;

      switch (t.type) {
        case 'text':
        case 'escape': {
          const text = 'text' in t ? String(t.text ?? '') : '';
          if (text.includes('&') && tryDecodeTextEntities(text) === null) return false;
          if ('tokens' in t && Array.isArray(t.tokens) && !this.areTokensFastCompatible(t.tokens)) {
            return false;
          }
          break;
        }
        case 'heading':
        case 'paragraph':
        case 'strong':
        case 'em':
        case 'del':
        case 'blockquote': {
          if ('tokens' in t && Array.isArray(t.tokens) && !this.areTokensFastCompatible(t.tokens)) {
            return false;
          }
          break;
        }
        case 'link': {
          const link = t as Tokens.Link;
          if (
            resolveFastUrl(
              link.href,
              Boolean(this.parser.options.openLinksInNewTab),
              this.customUriRegexp,
            ) === null
          ) {
            return false;
          }
          if (link.title?.includes('&') && tryDecodeTextEntities(link.title) === null) {
            return false;
          }
          if (Array.isArray(link.tokens) && !this.areTokensFastCompatible(link.tokens)) {
            return false;
          }
          break;
        }
        case 'image': {
          const img = t as Tokens.Image;
          if (resolveFastUrl(img.href, false, this.customUriRegexp) === null) {
            return false;
          }
          if (img.title?.includes('&') && tryDecodeTextEntities(img.title) === null) {
            return false;
          }
          // Images with rich nested tokens in alt text fall back so alt flattening matches marked
          if (
            Array.isArray(img.tokens) &&
            img.tokens.some((sub) => sub.type !== 'text' && sub.type !== 'escape')
          ) {
            return false;
          }
          if (img.text.includes('&') && tryDecodeTextEntities(img.text) === null) return false;
          break;
        }
        case 'list': {
          const list = t as Tokens.List;
          for (let j = 0; j < list.items.length; j++) {
            const item = list.items[j];
            // Delegate task lists (- [ ] / - [x]) to HTML path for exact checkbox attribute parity
            if (item.task) return false;
            if (Array.isArray(item.tokens) && !this.areTokensFastCompatible(item.tokens)) {
              return false;
            }
          }
          break;
        }
        case 'table': {
          const table = t as Tokens.Table;
          for (let c = 0; c < table.header.length; c++) {
            if (!this.areTokensFastCompatible(table.header[c].tokens)) return false;
          }
          for (let r = 0; r < table.rows.length; r++) {
            const row = table.rows[r];
            for (let c = 0; c < row.length; c++) {
              if (!this.areTokensFastCompatible(row[c].tokens)) return false;
            }
          }
          break;
        }
        default:
          break;
      }
    }
    return true;
  }

  private tokensTouchCustomComponents(tokens: Token[]): boolean {
    if (this.customComponentSet.size === 0) return false;
    const pTag = (this.parser.options.paragraphTag || 'p').toLowerCase();

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      switch (t.type) {
        case 'paragraph':
          if (this.customComponentSet.has(pTag)) return true;
          if (Array.isArray(t.tokens) && this.tokensTouchCustomComponents(t.tokens)) return true;
          break;
        case 'heading':
          if (this.customComponentSet.has(`h${(t as Tokens.Heading).depth}`)) return true;
          if (Array.isArray(t.tokens) && this.tokensTouchCustomComponents(t.tokens)) return true;
          break;
        case 'code':
          if (this.customComponentSet.has('pre') || this.customComponentSet.has('code'))
            return true;
          break;
        case 'codespan':
          if (this.customComponentSet.has('code')) return true;
          break;
        case 'table': {
          if (
            this.customComponentSet.has('table') ||
            this.customComponentSet.has('thead') ||
            this.customComponentSet.has('tbody') ||
            this.customComponentSet.has('tr') ||
            this.customComponentSet.has('th') ||
            this.customComponentSet.has('td')
          ) {
            return true;
          }
          const table = t as Tokens.Table;
          for (let c = 0; c < table.header.length; c++) {
            if (this.tokensTouchCustomComponents(table.header[c].tokens)) return true;
          }
          for (let r = 0; r < table.rows.length; r++) {
            for (let c = 0; c < table.rows[r].length; c++) {
              if (this.tokensTouchCustomComponents(table.rows[r][c].tokens)) return true;
            }
          }
          break;
        }
        case 'list': {
          const list = t as Tokens.List;
          if (this.customComponentSet.has(list.ordered ? 'ol' : 'ul')) return true;
          if (this.customComponentSet.has('li')) return true;
          for (let j = 0; j < list.items.length; j++) {
            if (list.items[j].loose && this.customComponentSet.has(pTag)) return true;
            if (this.tokensTouchCustomComponents(list.items[j].tokens)) return true;
          }
          break;
        }
        case 'blockquote':
          if (this.customComponentSet.has('blockquote')) return true;
          if (Array.isArray(t.tokens) && this.tokensTouchCustomComponents(t.tokens)) return true;
          break;
        case 'strong':
          if (this.customComponentSet.has('strong')) return true;
          if (Array.isArray(t.tokens) && this.tokensTouchCustomComponents(t.tokens)) return true;
          break;
        case 'em':
          if (this.customComponentSet.has('em')) return true;
          if (Array.isArray(t.tokens) && this.tokensTouchCustomComponents(t.tokens)) return true;
          break;
        case 'del':
          if (this.customComponentSet.has('del')) return true;
          if (Array.isArray(t.tokens) && this.tokensTouchCustomComponents(t.tokens)) return true;
          break;
        case 'link':
          if (this.customComponentSet.has('a')) return true;
          if (Array.isArray(t.tokens) && this.tokensTouchCustomComponents(t.tokens)) return true;
          break;
        case 'image':
          if (this.customComponentSet.has('img')) return true;
          break;
        case 'hr':
          if (this.customComponentSet.has('hr')) return true;
          break;
        case 'br':
          if (this.customComponentSet.has('br')) return true;
          break;
        case 'inlineKatex':
        case 'blockKatex':
          if (this.customComponentSet.has('span')) return true;
          break;
        default:
          if (
            'tokens' in t &&
            Array.isArray(t.tokens) &&
            this.tokensTouchCustomComponents(t.tokens)
          ) {
            return true;
          }
          break;
      }
    }
    return false;
  }

  private nextCidKey(cidRef: { current: number }): string {
    return `x-markdown-component-${cidRef.current++}`;
  }

  private createTagOrComponent(
    tagName: string,
    attribs: Record<string, string>,
    children: ReactNode | undefined,
    cidRef: { current: number },
    extraCodeMeta?: { block: boolean; streamStatus: 'loading' | 'done'; lang?: string },
    preallocatedKey?: string,
  ): React.ReactElement {
    const key = preallocatedKey ?? this.nextCidKey(cidRef);
    const components = this.renderer.getComponents();
    const componentsProps = this.renderer.getComponentsProps();
    const customComp = components?.[tagName];
    const domNode =
      this.customComponentSet.size > 0
        ? makeSyntheticDomNode(tagName, attribs, children)
        : undefined;

    if (customComp) {
      const extraProps = componentsProps?.[tagName];
      const props: ComponentProps = {
        ...attribs,
        ...extraProps,
        domNode: domNode ?? makeSyntheticDomNode(tagName, attribs, children),
        streamStatus: extraCodeMeta?.streamStatus ?? 'done',
        key,
      };

      const mergedClasses = [
        props.className,
        (props as Record<string, unknown>).classname as string | undefined,
        (props as Record<string, unknown>).class as string | undefined,
      ]
        .filter(Boolean)
        .join(' ')
        .trim();
      props.className = mergedClasses || '';

      if (tagName === 'code') {
        props.block = extraCodeMeta?.block ?? false;
        props.streamStatus = extraCodeMeta?.streamStatus ?? 'done';
        if (extraCodeMeta?.lang) {
          props.lang = extraCodeMeta.lang;
        } else {
          delete props.lang;
        }
      }

      if (children !== undefined) {
        props.children = children;
      }
      const el = React.createElement(customComp, props);
      if (domNode) ELEMENT_DOM_MAP.set(el, domNode);
      return el;
    }

    // Native intrinsic HTML element
    const reactProps: Record<string, unknown> = { key };
    for (const [k, v] of Object.entries(attribs)) {
      if (k === 'class') {
        reactProps.className = v;
      } else {
        reactProps[k] = v;
      }
    }
    const el =
      children === undefined
        ? React.createElement(tagName, reactProps)
        : Array.isArray(children)
          ? React.createElement(tagName, reactProps, ...children)
          : React.createElement(tagName, reactProps, children);
    if (domNode) ELEMENT_DOM_MAP.set(el, domNode);
    return el;
  }

  private renderTailElement(): ReactNode {
    const tailComp = this.renderer.getComponents()?.['xmd-tail'];
    if (!tailComp) return null;
    return React.createElement(tailComp as React.ComponentType<any>, { key: 'x-markdown-tail' });
  }

  private renderKatexToken(token: Token, isInlineWrapper: boolean): ReactNode {
    const kToken = token as unknown as {
      type: string;
      text: string;
      displayMode: boolean;
      isBlock?: boolean;
    };
    const cacheKey = `${isInlineWrapper ? (kToken.isBlock ? 'ib' : 'i') : 'b'}\0${kToken.text}`;
    const canCache = !this.customComponentSet.has('span') && !this.parser.hasStatefulLatexMacros;
    if (canCache) {
      const hit = this.katexVNodeCache.get(cacheKey);
      if (hit !== undefined) return hit;
    }

    const html = this.parser.renderLatexToken(kToken, isInlineWrapper);
    const node = html ? this.renderer.render(html) : null;
    if (canCache && node !== null) {
      if (this.katexVNodeCache.size >= MAX_KATEX_VNODE_CACHE_SIZE) {
        const oldest = this.katexVNodeCache.keys().next().value;
        if (oldest !== undefined) this.katexVNodeCache.delete(oldest);
      }
      this.katexVNodeCache.set(cacheKey, node);
    }
    return node;
  }

  private renderInlineTokens(
    tokens: Token[] | undefined,
    tailTarget: Token | null,
    cidRef: { current: number },
  ): ReactNode[] {
    if (!tokens || tokens.length === 0) return [];
    const out: ReactNode[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      switch (t.type) {
        case 'text':
        case 'escape': {
          if ('tokens' in t && Array.isArray(t.tokens) && t.tokens.length > 0) {
            out.push(...this.renderInlineTokens(t.tokens, tailTarget, cidRef));
          } else {
            const rawText = 'text' in t ? String(t.text ?? '') : '';
            const decoded = tryDecodeTextEntities(rawText) ?? rawText;
            if (decoded) out.push(decoded);
          }
          if (tailTarget === t) {
            out.push(this.renderTailElement());
          }
          break;
        }
        case 'strong': {
          const key = this.nextCidKey(cidRef);
          const children = this.renderInlineTokens((t as Tokens.Strong).tokens, tailTarget, cidRef);
          out.push(this.createTagOrComponent('strong', {}, children, cidRef, undefined, key));
          break;
        }
        case 'em': {
          const key = this.nextCidKey(cidRef);
          const children = this.renderInlineTokens((t as Tokens.Em).tokens, tailTarget, cidRef);
          out.push(this.createTagOrComponent('em', {}, children, cidRef, undefined, key));
          break;
        }
        case 'del': {
          const key = this.nextCidKey(cidRef);
          const children = this.renderInlineTokens((t as Tokens.Del).tokens, tailTarget, cidRef);
          out.push(this.createTagOrComponent('del', {}, children, cidRef, undefined, key));
          break;
        }
        case 'codespan': {
          const codeText = (t as Tokens.Codespan).text;
          out.push(
            this.createTagOrComponent('code', {}, codeText, cidRef, {
              block: false,
              streamStatus: 'done',
            }),
          );
          break;
        }
        case 'br': {
          out.push(this.createTagOrComponent('br', {}, undefined, cidRef));
          break;
        }
        case 'link': {
          const link = t as Tokens.Link;
          const resolvedHref = resolveFastUrl(
            link.href,
            Boolean(this.parser.options.openLinksInNewTab),
            this.customUriRegexp,
          );
          if (resolvedHref === null) {
            throw new Error('Fallback to HTML sanitizer for link');
          }
          const attribs: Record<string, string> = { href: resolvedHref };
          if (link.title) {
            attribs.title = tryDecodeTextEntities(link.title) ?? link.title;
          }
          if (this.parser.options.openLinksInNewTab) {
            attribs.target = '_blank';
            attribs.rel = 'noopener noreferrer';
          }
          const key = this.nextCidKey(cidRef);
          const children = this.renderInlineTokens(link.tokens, tailTarget, cidRef);
          out.push(this.createTagOrComponent('a', attribs, children, cidRef, undefined, key));
          break;
        }
        case 'image': {
          const img = t as Tokens.Image;
          const resolvedSrc = resolveFastUrl(img.href, false, this.customUriRegexp);
          if (resolvedSrc === null) {
            throw new Error('Fallback to HTML sanitizer for image');
          }
          const alt = tryDecodeTextEntities(img.text) ?? img.text;
          const attribs: Record<string, string> = { alt, src: resolvedSrc };
          if (img.title) {
            attribs.title = tryDecodeTextEntities(img.title) ?? img.title;
          }
          out.push(this.createTagOrComponent('img', attribs, undefined, cidRef));
          break;
        }
        case 'inlineKatex': {
          out.push(this.renderKatexToken(t, true));
          break;
        }
        default:
          break;
      }
    }

    return out;
  }

  private renderListItemChildren(
    item: Tokens.ListItem,
    tailTarget: Token | null,
    cidRef: { current: number },
  ): ReactNode[] {
    const pTag = this.parser.options.paragraphTag || 'p';
    if (!item.loose) {
      const out: ReactNode[] = [];
      for (let i = 0; i < item.tokens.length; i++) {
        const sub = item.tokens[i];
        if (sub.type === 'text') {
          const subTokens = 'tokens' in sub && Array.isArray(sub.tokens) ? sub.tokens : undefined;
          if (subTokens && subTokens.length > 0) {
            out.push(...this.renderInlineTokens(subTokens, tailTarget, cidRef));
            if (tailTarget === sub) {
              out.push(this.renderTailElement());
            }
          } else {
            out.push(...this.renderInlineTokens([sub], tailTarget, cidRef));
          }
        } else if (sub.type === 'list') {
          out.push('\n');
          // Nested list inside tight item has no trailing '\n' before </li> in marked!
          const nested = this.renderListToken(sub as Tokens.List, tailTarget, cidRef, false);
          out.push(...nested);
        } else {
          out.push(...this.renderTokensToReactArray([sub], tailTarget, cidRef, false));
        }
      }
      return out;
    }

    // Loose list item: `text` tokens wrap in `<p>...</p>\n` (matching Marked's loose list renderer)
    const out: ReactNode[] = [];
    for (let i = 0; i < item.tokens.length; i++) {
      const sub = item.tokens[i];
      if (sub.type === 'space') continue;
      if (sub.type === 'text') {
        const pKey = this.nextCidKey(cidRef);
        const subTokens = 'tokens' in sub && Array.isArray(sub.tokens) ? sub.tokens : [sub];
        const inlineChildren = this.renderInlineTokens(subTokens, tailTarget, cidRef);
        if (tailTarget === sub && subTokens !== undefined && subTokens[0] !== sub) {
          inlineChildren.push(this.renderTailElement());
        }
        out.push(
          this.createTagOrComponent(pTag, {}, inlineChildren, cidRef, undefined, pKey),
          '\n',
        );
      } else {
        out.push(...this.renderTokensToReactArray([sub], tailTarget, cidRef, false));
      }
    }
    return out;
  }

  private renderListToken(
    list: Tokens.List,
    tailTarget: Token | null,
    cidRef: { current: number },
    appendTrailingNewline: boolean,
  ): ReactNode[] {
    const tag = list.ordered ? 'ol' : 'ul';
    const attribs: Record<string, string> = {};
    if (list.ordered && list.start !== 1 && list.start !== '') {
      attribs.start = String(list.start);
    }

    const listKey = this.nextCidKey(cidRef);
    const liChildren: ReactNode[] = ['\n'];
    for (let j = 0; j < list.items.length; j++) {
      const liKey = this.nextCidKey(cidRef);
      const itemNodes = this.renderListItemChildren(list.items[j], tailTarget, cidRef);
      liChildren.push(
        this.createTagOrComponent('li', {}, itemNodes, cidRef, undefined, liKey),
        '\n',
      );
    }

    const listEl = this.createTagOrComponent(tag, attribs, liChildren, cidRef, undefined, listKey);
    return appendTrailingNewline ? [listEl, '\n'] : [listEl];
  }

  private renderTableToken(
    table: Tokens.Table,
    tailTarget: Token | null,
    cidRef: { current: number },
    canCacheRows: boolean,
  ): ReactNode[] {
    const canMemoRow =
      canCacheRows &&
      tailTarget === null &&
      !this.customComponentSet.has('table') &&
      !this.customComponentSet.has('tbody') &&
      !this.customComponentSet.has('tr') &&
      !this.customComponentSet.has('td');

    // Pre-order key reservation keeps `table`, `thead`, `tbody` and finished `tr`
    // keys completely invariant as subsequent rows stream in.
    const tableKey = this.nextCidKey(cidRef);
    const theadKey = this.nextCidKey(cidRef);
    const headerTrKey = this.nextCidKey(cidRef);

    const thCells: ReactNode[] = new Array(table.header.length);
    for (let c = 0; c < table.header.length; c++) {
      const cell = table.header[c];
      const attribs: Record<string, string> = {};
      if (cell.align) attribs.align = cell.align;
      const thKey = this.nextCidKey(cidRef);
      const children = this.renderInlineTokens(cell.tokens, tailTarget, cidRef);
      thCells[c] = this.createTagOrComponent('th', attribs, children, cidRef, undefined, thKey);
    }
    const headerTr = this.createTagOrComponent('tr', {}, thCells, cidRef, undefined, headerTrKey);
    const thead = this.createTagOrComponent('thead', {}, [headerTr], cidRef, undefined, theadKey);

    const tbodyKey = table.rows.length > 0 ? this.nextCidKey(cidRef) : undefined;
    const bodyRows: ReactNode[] = new Array(table.rows.length);
    const alignSig = table.align.map((a) => a ?? '').join(',');

    for (let r = 0; r < table.rows.length; r++) {
      const row = table.rows[r];
      const isLastRow = r === table.rows.length - 1;

      if (canMemoRow && !isLastRow) {
        const cidBefore = cidRef.current;
        let rowKey = `${cidBefore}|${r}|${alignSig}`;
        for (let c = 0; c < row.length; c++) {
          rowKey += `\0${row[c].text}`;
        }
        const cachedTr = this.tableRowCache.get(rowKey);
        if (cachedTr !== undefined) {
          cidRef.current += cachedTr.cidDelta;
          bodyRows[r] = cachedTr.element;
          continue;
        }

        const trKey = this.nextCidKey(cidRef);
        const tdCells: ReactNode[] = new Array(row.length);
        for (let c = 0; c < row.length; c++) {
          const cell = row[c];
          const attribs: Record<string, string> = {};
          if (cell.align) attribs.align = cell.align;
          const tdKey = this.nextCidKey(cidRef);
          const children = this.renderInlineTokens(cell.tokens, null, cidRef);
          tdCells[c] = this.createTagOrComponent('td', attribs, children, cidRef, undefined, tdKey);
        }
        const trEl = this.createTagOrComponent('tr', {}, tdCells, cidRef, undefined, trKey);
        if (this.tableRowCache.size >= MAX_TABLE_ROW_CACHE_SIZE) {
          const oldest = this.tableRowCache.keys().next().value;
          if (oldest !== undefined) this.tableRowCache.delete(oldest);
        }
        this.tableRowCache.set(rowKey, {
          element: trEl,
          cidDelta: cidRef.current - cidBefore,
        });
        bodyRows[r] = trEl;
        continue;
      }

      const trKey = this.nextCidKey(cidRef);
      const tdCells: ReactNode[] = new Array(row.length);
      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        const attribs: Record<string, string> = {};
        if (cell.align) attribs.align = cell.align;
        const tdKey = this.nextCidKey(cidRef);
        const children = this.renderInlineTokens(cell.tokens, tailTarget, cidRef);
        tdCells[c] = this.createTagOrComponent('td', attribs, children, cidRef, undefined, tdKey);
      }
      bodyRows[r] = this.createTagOrComponent('tr', {}, tdCells, cidRef, undefined, trKey);
    }

    const tbody =
      bodyRows.length > 0
        ? this.createTagOrComponent('tbody', {}, bodyRows, cidRef, undefined, tbodyKey)
        : null;
    const tableChildren = tbody ? [thead, tbody] : [thead];
    const tableEl = this.createTagOrComponent(
      'table',
      {},
      tableChildren,
      cidRef,
      undefined,
      tableKey,
    );
    return [tableEl, '\n'];
  }

  private renderTokensToReactArray(
    tokens: Token[],
    tailTarget: Token | null,
    cidRef: { current: number },
    canCacheRows: boolean,
  ): ReactNode[] {
    const pTag = this.parser.options.paragraphTag || 'p';
    const out: ReactNode[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      switch (t.type) {
        case 'space':
          break;
        case 'heading': {
          const h = t as Tokens.Heading;
          const hKey = this.nextCidKey(cidRef);
          const children = this.renderInlineTokens(h.tokens, tailTarget, cidRef);
          out.push(
            this.createTagOrComponent(`h${h.depth}`, {}, children, cidRef, undefined, hKey),
            '\n',
          );
          break;
        }
        case 'paragraph': {
          const p = t as Tokens.Paragraph;
          const pKey = this.nextCidKey(cidRef);
          const children = this.renderInlineTokens(p.tokens, tailTarget, cidRef);
          out.push(this.createTagOrComponent(pTag, {}, children, cidRef, undefined, pKey), '\n');
          break;
        }
        case 'text': {
          const subTokens = 'tokens' in t && Array.isArray(t.tokens) ? t.tokens : [t];
          out.push(...this.renderInlineTokens(subTokens, tailTarget, cidRef));
          break;
        }
        case 'code': {
          const c = t as Tokens.Code;
          const infoString = (c.lang || '').trim();
          const langString = infoString.match(other.notSpaceStart)?.[0] || '';
          const rawCode = `${c.text.replace(other.endingNewline, '')}\n`;
          const codeText = c.escaped ? (tryDecodeTextEntities(rawCode) ?? rawCode) : rawCode;
          const isIndentedCode = c.codeBlockStyle === 'indented';
          const streamStatus: 'done' | 'loading' =
            isIndentedCode || other.completeFencedCode.test(c.raw) ? 'done' : 'loading';

          const codeAttribs: Record<string, string> = {
            'data-block': 'true',
            'data-state': streamStatus,
          };
          if (infoString) codeAttribs['data-lang'] = infoString;
          if (langString) codeAttribs.class = `language-${langString}`;

          const preKey = this.nextCidKey(cidRef);
          const codeEl = this.createTagOrComponent('code', codeAttribs, codeText, cidRef, {
            block: true,
            streamStatus,
            lang: infoString || langString || undefined,
          });
          const preEl = this.createTagOrComponent('pre', {}, codeEl, cidRef, undefined, preKey);
          out.push(preEl, '\n');
          break;
        }
        case 'blockquote': {
          const bq = t as Tokens.Blockquote;
          const bqKey = this.nextCidKey(cidRef);
          const inner = this.renderTokensToReactArray(bq.tokens, tailTarget, cidRef, canCacheRows);
          out.push(
            this.createTagOrComponent('blockquote', {}, ['\n', ...inner], cidRef, undefined, bqKey),
            '\n',
          );
          break;
        }
        case 'list': {
          out.push(...this.renderListToken(t as Tokens.List, tailTarget, cidRef, true));
          break;
        }
        case 'table': {
          out.push(...this.renderTableToken(t as Tokens.Table, tailTarget, cidRef, canCacheRows));
          break;
        }
        case 'hr': {
          out.push(this.createTagOrComponent('hr', {}, undefined, cidRef), '\n');
          break;
        }
        case 'blockKatex': {
          out.push(this.renderKatexToken(t, false));
          break;
        }
        default:
          break;
      }
    }

    return out;
  }

  private renderTokensToReact(
    tokens: Token[],
    tailTarget: Token | null,
    cidRef: { current: number },
    canCacheRows: boolean,
  ): ReactNode {
    const arr = this.renderTokensToReactArray(tokens, tailTarget, cidRef, canCacheRows);
    if (arr.length === 0) return null;
    if (arr.length === 1) return arr[0];
    return React.createElement(React.Fragment, null, ...arr);
  }
}
