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
    const parser = new Parser({ markedConfig: { extensions: wrappedExtensions } });
    expect(parser.canFastLex).toBe(true);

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
});
