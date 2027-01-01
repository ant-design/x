import { act, render } from '@testing-library/react';
import React, { useEffect } from 'react';
import XMarkdown from '../../index';
import Latex from '../../plugins/Latex';
import Parser from '../core/Parser';
import type { ComponentProps } from '../interface';

jest.mock('katex/dist/katex.min.css', () => ({}));

describe('Block-level incremental & Token AST fast-path equivalence', () => {
  const mixedHeadinglessDoc = [
    'Opening paragraph without any heading, featuring **bold**, *italic*, ~del~, `inline <code & "q">` and [safe link](https://x.ant.design "AntD X").',
    '',
    '| Col L | Col C | Col R |',
    '| :--- | :---: | ---: |',
    '| `r1` | **val 1** | 100 |',
    '| `r2` | *val 2* | 200 |',
    '',
    '```ts meta=1',
    '// # comment inside code fence',
    'export const add = (a: number, b: number) => a + b;',
    '```',
    '',
    '- Loose item 1',
    '',
    '- Loose item 2 with nested tight list:',
    '  1. nested one',
    '  2. nested two',
    '',
    '> Quoted line 1',
    '> Quoted line 2',
    '',
    'Inline formula $E=mc^2$ and block formula:',
    '',
    '$$',
    '\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}',
    '$$',
    '',
    '---',
    '',
    'Final concluding paragraph with &amp; &lt; &#39; &#x41; entities.',
  ].join('\n');

  it('produces identical DOM to single-shot static render across streaming steps and completion', () => {
    const config = { extensions: Latex() };
    const staticRender = render(<XMarkdown content={mixedHeadinglessDoc} config={config} />);

    const legacyStream = render(
      <XMarkdown content="" streaming={{ hasNextChunk: true }} config={config} />,
    );
    const presetStream = render(
      <XMarkdown
        content=""
        streaming={{ hasNextChunk: true, incremental: true }}
        config={config}
      />,
    );

    for (let i = 12; i < mixedHeadinglessDoc.length; i += 17) {
      const slice = mixedHeadinglessDoc.slice(0, i);
      act(() => {
        legacyStream.rerender(
          <XMarkdown content={slice} streaming={{ hasNextChunk: true }} config={config} />,
        );
        presetStream.rerender(
          <XMarkdown
            content={slice}
            streaming={{ hasNextChunk: true, incremental: true }}
            config={config}
          />,
        );
      });
      expect(presetStream.container.innerHTML).toBe(legacyStream.container.innerHTML);
    }

    act(() => {
      legacyStream.rerender(
        <XMarkdown
          content={mixedHeadinglessDoc}
          streaming={{ hasNextChunk: false }}
          config={config}
        />,
      );
      presetStream.rerender(
        <XMarkdown
          content={mixedHeadinglessDoc}
          streaming={{ hasNextChunk: false, incremental: true }}
          config={config}
        />,
      );
    });

    expect(legacyStream.container.innerHTML).toBe(staticRender.container.innerHTML);
    expect(presetStream.container.innerHTML).toBe(staticRender.container.innerHTML);
  });

  it('freezes completed tables and code blocks even when there are no ATX headings', () => {
    const doc = [
      '| A | B |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '```js',
      'const first = 1;',
      '```',
      '',
      ...Array.from(
        { length: 12 },
        (_, i) => `Trailing paragraph ${i} with enough streaming chunks.\n`,
      ),
    ].join('\n');

    let tableRenders = 0;
    let tableMounts = 0;
    const TableComp = ({ domNode: _d, streamStatus: _s, children, ...rest }: ComponentProps) => {
      tableRenders += 1;
      useEffect(() => {
        tableMounts += 1;
      }, []);
      return <table {...rest}>{children}</table>;
    };

    const components = { table: TableComp };
    const { rerender } = render(
      <XMarkdown
        content=""
        streaming={{ hasNextChunk: true, incremental: true }}
        components={components}
      />,
    );

    for (let i = 15; i <= doc.length; i += 15) {
      act(() => {
        rerender(
          <XMarkdown
            content={doc.slice(0, i)}
            streaming={{ hasNextChunk: true, incremental: true }}
            components={components}
          />,
        );
      });
    }

    act(() => {
      rerender(
        <XMarkdown
          content={doc}
          streaming={{ hasNextChunk: false, incremental: true }}
          components={components}
        />,
      );
    });

    // Mounted once and never re-rendered during all 12 trailing paragraphs nor on stream end
    expect(tableMounts).toBe(1);
    expect(tableRenders).toBeLessThanOrEqual(4);
  });

  it('preserves security against javascript:/data: URIs, XSS HTML, and FORBID_TAGS', () => {
    const payload = [
      '[bad1](javascript:alert(1))',
      '',
      '[bad2](java\tscript:alert(2))',
      '',
      '![badImg](javascript:alert(3))',
      '',
      '<script>window.__xss = true</script>',
      '',
      '<style>body{display:none}</style>',
      '',
      'Safe paragraph.',
    ].join('\n');

    const { container } = render(
      <XMarkdown content={payload} dompurifyConfig={{ FORBID_TAGS: ['style', 'script'] }} />,
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('style')).toBeNull();
    const links = Array.from(container.querySelectorAll('a'));
    for (const a of links) {
      expect(a.getAttribute('href') ?? '').not.toMatch(/javascript:/i);
    }
    const imgs = Array.from(container.querySelectorAll('img'));
    for (const img of imgs) {
      expect(img.getAttribute('src') ?? '').not.toMatch(/javascript:/i);
    }
    expect(container).toHaveTextContent('Safe paragraph.');
  });

  it('falls back seamlessly when reference link definitions appear late in the stream', () => {
    const doc =
      'See [Ant Design X][antd-x] for details.\n\nMiddle paragraph.\n\n[antd-x]: https://x.ant.design';
    const { container, rerender } = render(
      <XMarkdown content="" streaming={{ hasNextChunk: true, incremental: true }} />,
    );

    for (let i = 8; i <= doc.length; i += 8) {
      act(() => {
        rerender(
          <XMarkdown
            content={doc.slice(0, i)}
            streaming={{ hasNextChunk: true, incremental: true }}
          />,
        );
      });
    }
    act(() => {
      rerender(<XMarkdown content={doc} streaming={{ hasNextChunk: false, incremental: true }} />);
    });

    const link = container.querySelector('a');
    expect(link).not.toBeNull();
    expect(link).toHaveAttribute('href', 'https://x.ant.design');
    expect(link).toHaveTextContent('Ant Design X');
  });

  it('preserves fast-lex eligibility when callers shallow-clone Latex() extensions', () => {
    const wrappedExtensions = Latex({ katexOptions: { strict: false } }).map((ext) => ({
      ...ext,
    }));
    const parser = new Parser({
      markedConfig: {
        extensions: wrappedExtensions,
        tokenizer: {
          url() {
            return false;
          },
          emStrong() {
            return false;
          },
        },
      },
    });
    expect(parser.canSplitBlocks).toBe(true);
    expect(parser.canFastLex).toBe(true);

    const blockTokenizerParser = new Parser({
      markedConfig: {
        tokenizer: {
          paragraph() {
            return false;
          },
        },
      },
    });
    expect(blockTokenizerParser.canSplitBlocks).toBe(false);

    const { container } = render(
      <XMarkdown
        content={'Inline \\(x^2 + y^2\\) and block:\n\n$$\nE = mc^2\n$$'}
        config={{ extensions: wrappedExtensions }}
      />,
    );
    expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(2);
  });

  it('percent-encodes non-ASCII link and image URLs identically to Marked cleanUrl', () => {
    const { container } = render(
      <XMarkdown content="[百科](https://baike.baidu.com/item/中国) ![图](https://example.com/图.png)" />,
    );
    expect(container.querySelector('a')).toHaveAttribute(
      'href',
      `https://baike.baidu.com/item/${encodeURIComponent('中国')}`,
    );
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      `https://example.com/${encodeURIComponent('图')}.png`,
    );
  });

  it('neutralizes entity-encoded javascript: URLs and preserves Marked entity-URL & C1 entity parity', () => {
    const { container } = render(
      <XMarkdown
        content={[
          '[xssLink](javascript&#58;alert(1))',
          '![xssImg](javascript&#x3a;alert(2))',
          '[tabUrl](https://example.com/a&#9;b?x=1&amp;y=2)',
          'Price &#128;100',
        ].join('\n\n')}
      />,
    );
    const links = Array.from(container.querySelectorAll('a'));
    expect(links[0].getAttribute('href') ?? '').not.toMatch(/javascript:/i);
    expect(links[1].href).toBe('https://example.com/ab?x=1&y=2');
    const img = container.querySelector('img');
    expect(img?.getAttribute('src') ?? '').not.toMatch(/javascript:/i);
    expect(container).toHaveTextContent('Price €100');
  });

  it('populates domNode tree relationships, merges componentsProps.class, and sanitizes dangerous paragraphTag', () => {
    const seenChildCounts: number[] = [];
    const seenParentNames: Array<string | null> = [];
    const CustomP = ({ domNode, streamStatus: _s, children, ...rest }: ComponentProps) => {
      const el = domNode as unknown as { children?: unknown[] };
      seenChildCounts.push(el.children?.length ?? -1);
      return <p {...rest}>{children}</p>;
    };
    const CustomStrong = ({ domNode, streamStatus: _s, children, ...rest }: ComponentProps) => {
      const el = domNode as unknown as {
        parent?: { name?: string } | null;
        prev?: { type?: string } | null;
        next?: { type?: string } | null;
      };
      seenParentNames.push(el.parent?.name ?? null);
      expect(el.prev?.type).toBe('text');
      expect(el.next?.type).toBe('text');
      return <strong {...rest}>{children}</strong>;
    };

    const { container } = render(
      <XMarkdown
        content="Hello **world**!"
        components={{ p: CustomP, strong: CustomStrong }}
        componentsProps={{ p: { class: 'extra-cls' } }}
      />,
    );
    expect(seenChildCounts).toEqual([3]);
    expect(seenParentNames).toEqual(['p']);
    expect(container.querySelector('p')).toHaveClass('extra-cls');

    const unsafeTag = render(<XMarkdown content="Paragraph body" paragraphTag={'script' as any} />);
    expect(unsafeTag.container.querySelector('script')).toBeNull();

    const voidTag = render(<XMarkdown content="Void paragraph" paragraphTag="br" />);
    expect(voidTag.container).toHaveTextContent('Void paragraph');
  });

  it('handles splitter edge cases: custom block extensions, non-Latex $$, <pre> prefixes, NBSP fence, list fence, and indented code', () => {
    // 1. Custom block extension spanning blank lines falls back to whole-document parse
    const asideExt = {
      name: 'asideContainer',
      level: 'block' as const,
      start(src: string) {
        const idx = src.indexOf(':::');
        return idx === -1 ? undefined : idx;
      },
      tokenizer(src: string) {
        const m = src.match(/^:::\n([\s\S]+?)\n:::(?:\n|$)/);
        if (!m) return undefined;
        return { type: 'asideContainer', raw: m[0], text: m[1].trim() };
      },
      renderer(token: any) {
        return `<aside>${token.text}</aside>\n`;
      },
    };
    const extRes = render(
      <XMarkdown
        content={':::\nline 1\n\nline 2\n:::'}
        config={{ extensions: [asideExt] }}
        streaming={{ hasNextChunk: false, incremental: true }}
      />,
    );
    expect(extRes.container.querySelector('aside')).not.toBeNull();

    // 2. Without Latex enabled, $$ lines stay in one paragraph
    const noLatex = render(<XMarkdown content={'$$\nx\n$$\nfollowing\n'} />);
    expect(noLatex.container.querySelectorAll('p')).toHaveLength(1);

    // 3. <pre> containing </prelude> does not split internal # heading
    const preRes = render(
      <XMarkdown content={'<pre><code></prelude>\n\n# not heading\n</code></pre>'} />,
    );
    expect(preRes.container.querySelector('h1')).toBeNull();

    // 4. Fence closing marker followed by NBSP stays inside code block
    const nbspFence = render(<XMarkdown content={'```txt\n```\u00A0\n# still code\n```\n'} />);
    expect(nbspFence.container.querySelector('h1')).toBeNull();
    expect(nbspFence.container.querySelector('code')?.textContent).toContain('# still code');

    // 5. List item with indented fence keeps subsequent item in a single list
    const listFence = render(
      <XMarkdown content={'- item 1\n\n  ```js\n  const x = 1;\n  ```\n\n- item 2\n'} />,
    );
    expect(listFence.container.querySelectorAll('ul')).toHaveLength(1);
    expect(listFence.container.querySelectorAll('li')).toHaveLength(2);

    // 6. Initial indented code block spanning a blank line stays a single <pre>
    const indented = render(<XMarkdown content={'    a\n\n    b\n'} />);
    expect(indented.container.querySelectorAll('pre')).toHaveLength(1);

    // 7. NBSP-only line stays inside paragraph rather than splitting as a blank line
    const nbspLine = render(<XMarkdown content={'one\n\u00A0\nnext\n'} />);
    expect(nbspLine.container.querySelectorAll('p')).toHaveLength(1);

    // 8. Stateful custom renderer runs in document order without cross-block deduplication
    let seq = 0;
    const stateful = render(
      <XMarkdown
        content={'# Repeated\n\n# Repeated\n\n# Final\n'}
        config={{
          renderer: {
            heading({ text, depth }) {
              seq += 1;
              return `<h${depth} id="h-${seq}">${text}</h${depth}>\n`;
            },
          },
        }}
      />,
    );
    expect(Array.from(stateful.container.querySelectorAll('h1')).map((h) => h.id)).toEqual([
      'h-1',
      'h-2',
      'h-3',
    ]);
  });

  it('detects container, Setext-followed & multi-line reference definitions and avoids O(n^2) re-lexing', () => {
    const bqDef = render(
      <XMarkdown
        content={
          '[go][ref1] and [go2][ref2] and [go3][ref3]\n\n> [ref1]: https://one.example\n\n[ref2]:\n  https://two.example\n\nHeading\n===\n[ref3]: https://three.example\n'
        }
        streaming={{ hasNextChunk: false, incremental: true }}
      />,
    );
    const anchors = bqDef.container.querySelectorAll('a');
    expect(anchors).toHaveLength(3);
    expect(anchors[0]).toHaveAttribute('href', 'https://one.example');
    expect(anchors[1]).toHaveAttribute('href', 'https://two.example');
    expect(anchors[2]).toHaveAttribute('href', 'https://three.example');

    const continuationLines = [
      'Leading paragraph line',
      ...Array.from({ length: 1200 }, (_, i) => `[k${i}]: not-a-def-${i}`),
    ].join('\n');
    const t0 = performance.now();
    const res = render(<XMarkdown content={continuationLines} />);
    const elapsed = performance.now() - t0;
    expect(res.container.querySelectorAll('p')).toHaveLength(1);
    expect(elapsed).toBeLessThan(200);
  });

  it('respects stateful katexOptions.macros mutations and incremental.minSectionChars', () => {
    const macros: Record<string, string> = { '\\val': 'a' };
    const cfg = { extensions: Latex({ katexOptions: { macros, trust: true } }) };
    const mathRes = render(
      <XMarkdown content={'$\\val$\n\n$\\gdef\\val{b}$\n\n$\\val$'} config={cfg} />,
    );
    const formulas = Array.from(mathRes.container.querySelectorAll('.inline-katex'));
    expect(formulas[0].textContent).toContain('a');
    expect(formulas[2].textContent).toContain('b');

    // minSectionChars keeps short paragraphs merged while streaming so custom components stay unfrozen
    let pRenders = 0;
    const CustomP = ({ domNode: _d, streamStatus: _s, children, ...rest }: ComponentProps) => {
      pRenders += 1;
      return <p {...rest}>{children}</p>;
    };
    const stableComponents = { p: CustomP };
    const { rerender } = render(
      <XMarkdown
        content={'short 1\n\nshort 2\n'}
        streaming={{ hasNextChunk: true, incremental: { minSectionChars: 10000 } }}
        components={stableComponents}
      />,
    );
    const before = pRenders;
    act(() => {
      rerender(
        <XMarkdown
          content={'short 1\n\nshort 2\nmore'}
          streaming={{ hasNextChunk: true, incremental: { minSectionChars: 10000 } }}
          components={stableComponents}
        />,
      );
    });
    // Both paragraphs stayed in one combined section (< 10000 chars), so both re-rendered (vs 1 when split)
    expect(pRenders - before).toBe(2);

    // Stateful global/sticky ALLOWED_URI_REGEXP does not corrupt entity-decoded query params
    const globalUri = render(
      <XMarkdown
        content="[ok](https://example.com/?a=1&amp;b=2)"
        dompurifyConfig={{ ALLOWED_URI_REGEXP: /^https:/gi }}
      />,
    );
    expect(globalUri.container.querySelector('a')).toHaveAttribute(
      'href',
      'https://example.com/?a=1&b=2',
    );
  });
});
