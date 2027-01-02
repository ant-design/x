import type { DOMNode } from 'html-react-parser';
import type { ReactNode } from 'react';
import { DEFAULT_MIN_SECTION_CHARS } from '../hooks/useStreaming';
import {
  type BlockLexerFn,
  type HtmlTokenExtractorFn,
  IncrementalBlockSplitter,
} from './blockSplitter';
import type Parser from './Parser';
import type Renderer from './Renderer';
import { hasActiveDomPurifyHooks } from './Renderer';

interface SlotCacheEntry {
  blockText: string;
  purifySig: string;
  rawHtml: string;
  domNodes: DOMNode[];
  nativeOffset: number;
  nativeNodes: ReactNode[] | null;
}

function hasAdjacentTextOrDocumentRoot(entries: SlotCacheEntry[]): boolean {
  let prevEndedWithText = false;
  for (let i = 0; i < entries.length; i++) {
    const nodes = entries[i].domNodes;
    if (nodes.length === 0) continue;
    const first = nodes[0] as unknown as { type?: string; name?: string };
    if (first.type === 'tag' && first.name === 'html') {
      return true;
    }
    if (prevEndedWithText && first.type === 'text') {
      return true;
    }
    prevEndedWithText = nodes[nodes.length - 1].type === 'text';
  }
  return false;
}

/**
 * Coordinates lexer-verified incremental block splitting and flat positional
 * slot-level native DOM caching for standard Markdown streaming.
 *
 * Returning a flat `ReactNode[]` array (instead of introducing `<Section>`
 * wrappers around non-heading blocks) preserves native uncontrolled DOM state
 * (`<details open>`, `<input value>`, media playback, focus) across block
 * boundary discovery and stream completion while caching completed `ReactElement`
 * references so React skips reconciling finished blocks.
 */
export class FastBlockEngine {
  private readonly parser: Parser;
  private readonly renderer: Renderer;
  private readonly splitter = new IncrementalBlockSplitter();
  private readonly lexBlocksFn: BlockLexerFn;
  private readonly extractHtmlFn: HtmlTokenExtractorFn;
  private readonly slots: SlotCacheEntry[] = [];

  constructor(parser: Parser, renderer: Renderer) {
    this.parser = parser;
    this.renderer = renderer;
    this.lexBlocksFn = (normSrc: string) => this.parser.lexBlocks(normSrc);
    this.extractHtmlFn = (snippet: string) => this.parser.extractHtmlTokenRaws(snippet);
  }

  public canUseSlotStreaming(): boolean {
    return (
      this.parser.canSlotCacheStreaming &&
      this.renderer.canCachePureNativeSlots() &&
      !hasActiveDomPurifyHooks()
    );
  }

  public splitBlocks(content: string, minSectionChars = DEFAULT_MIN_SECTION_CHARS): string[] {
    if (!this.canUseSlotStreaming()) {
      return content ? [content] : [];
    }
    return this.splitter.split(
      content,
      this.lexBlocksFn,
      this.extractHtmlFn,
      minSectionChars,
      this.parser.hasBlockLatex,
    );
  }

  public hasInjectableTail(sectionContent: string): boolean {
    if (!sectionContent) return false;
    return (
      this.parser.parseWithTailInfo(sectionContent, { injectTail: true }).tailOutcome === 'injected'
    );
  }

  public renderStreamingDocument(
    content: string,
    shouldShowTail: boolean,
    minSectionChars = DEFAULT_MIN_SECTION_CHARS,
  ): ReactNode {
    if (!content) return null;
    if (!this.canUseSlotStreaming()) {
      const html = this.parser.parse(content, { injectTail: shouldShowTail });
      return html ? this.renderer.render(html) : null;
    }

    const blocks = this.splitBlocks(content, minSectionChars);
    if (blocks.length <= 1) {
      this.slots.length = 0;
      const html = this.parser.parse(content, { injectTail: shouldShowTail });
      return html ? this.renderer.render(html) : null;
    }

    const tailHtmlByIdx = new Map<number, string>();
    let injectedTailIdx = -1;
    if (shouldShowTail) {
      for (let i = blocks.length - 1; i >= 0; i--) {
        const { html, tailOutcome } = this.parser.parseWithTailInfo(blocks[i], {
          injectTail: true,
        });
        tailHtmlByIdx.set(i, html);
        if (tailOutcome === 'injected') {
          injectedTailIdx = i;
          break;
        }
        if (tailOutcome === 'blocked') {
          break;
        }
      }
    }

    const purifySig = this.renderer.getPurifySignature();
    const entries = new Array<SlotCacheEntry>(blocks.length);
    let totalDomNodes = 0;

    for (let i = 0; i < blocks.length; i++) {
      const hasInjectedTail = i === injectedTailIdx;
      const isCompletedPrefix = i < blocks.length - 1 && !hasInjectedTail;
      const prev = this.slots[i];

      if (
        isCompletedPrefix &&
        prev &&
        prev.blockText === blocks[i] &&
        prev.purifySig === purifySig
      ) {
        entries[i] = prev;
        totalDomNodes += prev.domNodes.length;
        continue;
      }

      const rawHtml = tailHtmlByIdx.get(i) ?? this.parser.parse(blocks[i], { injectTail: false });
      const domNodes = rawHtml ? this.renderer.parseHtmlToDomNodes(rawHtml) : [];
      const entry: SlotCacheEntry = {
        blockText: blocks[i],
        purifySig,
        rawHtml,
        domNodes,
        nativeOffset: -1,
        nativeNodes: null,
      };
      entries[i] = entry;
      if (isCompletedPrefix) {
        this.slots[i] = entry;
      }
      totalDomNodes += domNodes.length;
    }

    this.slots.length = blocks.length - 1;

    if (totalDomNodes === 0) {
      return this.renderer.render('');
    }

    if (
      totalDomNodes > 1 &&
      !hasAdjacentTextOrDocumentRoot(entries) &&
      entries.every((e) => e.domNodes.every((n) => n.type === 'tag' || n.type === 'text'))
    ) {
      const out: ReactNode[] = [];
      let topOffset = 0;
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const isCacheable = i < entries.length - 1 && i !== injectedTailIdx;
        if (isCacheable && entry.nativeNodes !== null && entry.nativeOffset === topOffset) {
          out.push(...entry.nativeNodes);
        } else {
          const nodes = this.renderer.renderPureNativeDomSlot(entry.domNodes, topOffset);
          if (isCacheable) {
            entry.nativeOffset = topOffset;
            entry.nativeNodes = nodes;
          }
          out.push(...nodes);
        }
        topOffset += entry.domNodes.length;
      }
      return out;
    }

    const html = this.parser.parse(content, { injectTail: shouldShowTail });
    return html ? this.renderer.render(html) : null;
  }
}
