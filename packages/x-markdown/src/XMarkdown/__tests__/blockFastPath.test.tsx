import { act, render } from '@testing-library/react';
import DOMPurify from 'dompurify';
import { Element } from 'html-react-parser';
import React, { useState } from 'react';
import XMarkdown from '../../index';
import Latex from '../../plugins/Latex';
import { IncrementalBlockSplitter } from '../core/blockSplitter';
import Parser from '../core/Parser';
import Renderer from '../core/Renderer';
import { useStreamingCore } from '../hooks';
import type { ComponentProps, XMarkdownProps } from '../interface';

jest.mock('katex/dist/katex.min.css', () => ({}));

/**
 * Independent legacy rendering oracle that executes the baseline whole-document
 * `Parser.parse` -> `Renderer.processHtml` pipeline directly without `FastBlockEngine`.
 */
function LegacyOracle(props: XMarkdownProps) {
  const raw = props.content || props.children || '';
  const { output } = useStreamingCore(raw, {
    streaming: props.streaming === true ? { hasNextChunk: true } : props.streaming || undefined,
    components: props.components,
  });
  const parser = new Parser({
    markedConfig: props.config,
    paragraphTag: props.paragraphTag,
    openLinksInNewTab: props.openLinksInNewTab,
    components: props.components,
    protectCustomTagNewlines: props.protectCustomTagNewlines,
    disableCustomTagBlockMarkdown: props.disableCustomTagBlockMarkdown,
    escapeRawHtml: props.escapeRawHtml,
    cjkFriendly: props.cjkFriendly ?? true,
  });
  const renderer = new Renderer({
    components: props.components,
    componentsProps: props.componentsProps,
    dompurifyConfig: props.dompurifyConfig,
  });
  const html = output ? parser.parse(output) : '';
  return <div className="x-markdown">{html ? renderer.processHtml(html) : null}</div>;
}

describe('Block-level incremental & slot-cached streaming equivalence', () => {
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

  it('matches the independent legacy whole-document oracle across streaming steps and completion', () => {
    const config = { extensions: Latex() };
    const oracleFinal = render(<LegacyOracle content={mixedHeadinglessDoc} config={config} />);
    const staticRender = render(<XMarkdown content={mixedHeadinglessDoc} config={config} />);
    expect(staticRender.container.innerHTML).toBe(oracleFinal.container.innerHTML);

    const oracleStream = render(
      <LegacyOracle content="" streaming={{ hasNextChunk: true }} config={config} />,
    );
    const slotStream = render(
      <XMarkdown content="" streaming={{ hasNextChunk: true }} config={config} />,
    );
    const incStream = render(
      <XMarkdown
        content=""
        streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
        config={config}
      />,
    );

    for (let i = 12; i < mixedHeadinglessDoc.length; i += 17) {
      const slice = mixedHeadinglessDoc.slice(0, i);
      act(() => {
        oracleStream.rerender(
          <LegacyOracle content={slice} streaming={{ hasNextChunk: true }} config={config} />,
        );
        slotStream.rerender(
          <XMarkdown content={slice} streaming={{ hasNextChunk: true }} config={config} />,
        );
        incStream.rerender(
          <XMarkdown
            content={slice}
            streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
            config={config}
          />,
        );
      });
      expect(slotStream.container.innerHTML).toBe(oracleStream.container.innerHTML);
      expect(incStream.container.innerHTML).toBe(oracleStream.container.innerHTML);
    }

    act(() => {
      slotStream.rerender(
        <XMarkdown
          content={mixedHeadinglessDoc}
          streaming={{ hasNextChunk: false }}
          config={config}
        />,
      );
      incStream.rerender(
        <XMarkdown
          content={mixedHeadinglessDoc}
          streaming={{ hasNextChunk: false, incremental: { minSectionChars: 0 } }}
          config={config}
        />,
      );
    });

    expect(slotStream.container.innerHTML).toBe(oracleFinal.container.innerHTML);
    expect(incStream.container.innerHTML).toBe(oracleFinal.container.innerHTML);
  });

  it('freezes completed tables and code blocks even when there are no ATX headings', () => {
    const tableBlock = [
      '| Metric | Baseline | Optimized | Speedup |',
      '| :--- | ---: | ---: | ---: |',
      '| Long Tasks | 35 | 0 | Eliminated |',
      '| P95 Frame Gap | 25.0 ms | 9.3 ms | 2.7x |',
      '| Max Frame Gap | 316.1 ms | 16.7 ms | 18.9x |',
      '| Pure JS Time | 8468.9 ms | 492.5 ms | 17.2x |',
    ].join('\n');
    const doc = [
      tableBlock,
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

    const parseSpy = jest.spyOn(Parser.prototype, 'parse');
    try {
      const { container, rerender } = render(
        <XMarkdown content="" streaming={{ hasNextChunk: true, incremental: true }} />,
      );

      let tableParseCallsAfterFence = 0;
      const fenceOffset = tableBlock.length + 18;
      for (let i = 20; i <= doc.length; i += 20) {
        if (i >= fenceOffset && tableParseCallsAfterFence === 0) {
          parseSpy.mockClear();
          tableParseCallsAfterFence = -1;
        }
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
        rerender(
          <XMarkdown content={doc} streaming={{ hasNextChunk: false, incremental: true }} />,
        );
      });

      // Once the table block froze, Parser.parse was never called with the table block again
      const reparsedTable = parseSpy.mock.calls.some(([arg]) =>
        String(arg).includes('| Metric | Baseline |'),
      );
      expect(reparsedTable).toBe(false);
      expect(container.querySelectorAll('table')).toHaveLength(1);
    } finally {
      parseSpy.mockRestore();
    }
  });

  it('handles >200-char Round-2 boundary & lifecycle invariants: #hashtag, indented hr, >2KB def titles, live DOMPurify hooks/mutations, custom components, and static memo parity', () => {
    const A = 'A'.repeat(210);

    // 1. Incomplete `#` turning into `#abc` paragraph continuation across >200-char threshold
    for (const mode of [
      { hasNextChunk: true },
      { hasNextChunk: true, incremental: true },
    ] as const) {
      const s = render(<XMarkdown content={`${A}\n#`} streaming={mode} />);
      act(() => {
        s.rerender(<XMarkdown content={`${A}\n#abc\n`} streaming={mode} />);
      });
      expect(s.container.querySelectorAll('p')).toHaveLength(1);
      expect(s.container.querySelector('h1')).toBeNull();
    }

    // 2. 4-space continuation line immediately followed by thematic break `---`
    for (const md of [`${A}\n    x\n---\n\nend\n`, `${A}\n   \tx\n---\n\nend\n`]) {
      const expected = render(<LegacyOracle content={md} />).container.innerHTML;
      expect(
        render(<XMarkdown content={md} streaming={{ hasNextChunk: true, incremental: true }} />)
          .container.innerHTML,
      ).toBe(expected);
      expect(
        render(<XMarkdown content={md} streaming={{ hasNextChunk: true }} />).container.innerHTML,
      ).toBe(expected);
    }

    // 3. Multiline reference definition title exceeding 2,048 characters
    const longTitleFirst = `[a]\n\n[a]: /ok "one\n${'A'.repeat(2100)}\n# two\n`;
    const longTitleDone = `${longTitleFirst}three"\n`;
    const titleStream = render(
      <XMarkdown content={longTitleFirst} streaming={{ hasNextChunk: true, incremental: true }} />,
    );
    act(() => {
      titleStream.rerender(
        <XMarkdown
          content={longTitleDone}
          streaming={{ hasNextChunk: false, incremental: true }}
        />,
      );
    });
    expect(titleStream.container.querySelector('a')).toHaveAttribute('href', '/ok');
    expect(titleStream.container.querySelector('h1')).toBeNull();

    // 4. Mid-stream DOMPurify.addHook & in-place dompurifyConfig mutation invalidate cached sections
    const hookDoc = `[a](/x)${A}\n\nb\n`;
    const hookStream = render(<XMarkdown content={hookDoc} streaming={{ hasNextChunk: true }} />);
    expect(hookStream.container.querySelector('a')).toHaveAttribute('href', '/x');
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      node.removeAttribute?.('href');
    });
    try {
      act(() => {
        hookStream.rerender(
          <XMarkdown content={`${hookDoc}c`} streaming={{ hasNextChunk: true }} />,
        );
      });
      expect(hookStream.container.querySelector('a')?.hasAttribute('href')).toBe(false);
    } finally {
      DOMPurify.removeAllHooks();
    }

    const mutablePurify: Record<string, any> = {};
    const purifyStream = render(
      <XMarkdown
        content={hookDoc}
        dompurifyConfig={mutablePurify}
        streaming={{ hasNextChunk: true, incremental: true }}
      />,
    );
    expect(purifyStream.container.querySelector('a')).toHaveAttribute('href', '/x');
    mutablePurify.ALLOWED_URI_REGEXP = /^https:/;
    act(() => {
      purifyStream.rerender(
        <XMarkdown
          content={`${hookDoc}c`}
          dompurifyConfig={mutablePurify}
          streaming={{ hasNextChunk: true, incremental: true }}
        />,
      );
    });
    expect(purifyStream.container.querySelector('a')?.hasAttribute('href')).toBe(false);

    // 5. HTML5 non-void `<box/>` and backslash-escaped `\\</b>`
    const boxComponents = {
      box: ({ children }: ComponentProps) => <section>{children}</section>,
    };
    const boxRes = render(
      <XMarkdown
        content={`${A}\n\n<box/>\n\ncontent\n`}
        components={boxComponents}
        streaming={{ hasNextChunk: true, incremental: true }}
      />,
    );
    expect(boxRes.container.querySelector('section p')?.textContent).toBe('content');

    const escapedCloseMd = `a <b>${A}\\</b>\n\nb</b>\n`;
    expect(
      render(
        <XMarkdown
          content={escapedCloseMd}
          streaming={{ hasNextChunk: true, incremental: true }}
        />,
      ).container.innerHTML,
    ).toBe(render(<LegacyOracle content={escapedCloseMd} />).container.innerHTML);

    // 6. Custom component state & cross-paragraph domNode siblings across >200-char paragraphs
    let stateSeq = 0;
    const StatefulPara = ({ domNode, children }: ComponentProps) => {
      const [id] = useState(() => ++stateSeq);
      return (
        <p data-prev={(domNode as any)?.prev?.type ?? 'none'}>
          {id}:{children}
        </p>
      );
    };
    const statefulComps = { p: StatefulPara };
    const incStateful = render(
      <XMarkdown
        content={`${A}\n\nb`}
        components={statefulComps}
        streaming={{ hasNextChunk: true, incremental: true }}
      />,
    );
    act(() => {
      incStateful.rerender(
        <XMarkdown
          content={`${A}\n\nb\n`}
          components={statefulComps}
          streaming={{ hasNextChunk: true, incremental: true }}
        />,
      );
    });
    const paras = incStateful.container.querySelectorAll('p');
    expect(paras[0].textContent?.startsWith('1:')).toBe(true);
    expect(paras[1].textContent).toBe('2:b');
    expect(paras[1].getAttribute('data-prev')).toBe('text');

    // 7. Static `"a"` -> `"a\n"` custom component execution count stays 1 -> 1, and in-place components mutation works
    let execCount = 0;
    const CountP = ({ children }: ComponentProps) => {
      execCount += 1;
      return <p>{children}</p>;
    };
    const countComps = { p: CountP };
    const staticCount = render(<XMarkdown content="a" components={countComps} />);
    expect(execCount).toBe(1);
    act(() => {
      staticCount.rerender(<XMarkdown content={'a\n'} components={countComps} />);
    });
    expect(execCount).toBe(1);

    const mutComps: Record<string, any> = {};
    const mutRes = render(<XMarkdown content="a" components={mutComps} />);
    mutComps['my-tag'] = ({ streamStatus, children }: ComponentProps) => (
      <b title={streamStatus}>{children}</b>
    );
    act(() => {
      mutRes.rerender(<XMarkdown content="<my-tag>hi" components={mutComps} />);
    });
    expect(mutRes.container.querySelector('b')?.getAttribute('title')).toBe('loading');

    // Unused in-place component mutation does not trigger redundant rerender when HTML is unchanged
    let unusedTestCalls = 0;
    const unusedTestComps: Record<string, any> = {
      p: ({ children }: ComponentProps) => {
        unusedTestCalls += 1;
        return <p>{children}</p>;
      },
    };
    const unusedView = render(<XMarkdown content="a" components={unusedTestComps} />);
    unusedTestComps.unused = () => null;
    act(() => {
      unusedView.rerender(<XMarkdown content={'a\n'} components={unusedTestComps} />);
    });
    expect(unusedTestCalls).toBe(1);

    // 8. Native uncontrolled DOM identity (<details open> & <input value>) survives boundary activation
    const detailsMd = `<details><summary>hi</summary>${A}</details>\n\nb`;
    const detailsView = render(
      <XMarkdown content={detailsMd} streaming={{ hasNextChunk: true, incremental: true }} />,
    );
    const detailsBefore = detailsView.container.querySelector('details')!;
    detailsBefore.open = true;
    act(() => {
      detailsView.rerender(
        <XMarkdown
          content={`${detailsMd}\n`}
          streaming={{ hasNextChunk: true, incremental: true }}
        />,
      );
    });
    const detailsAfter = detailsView.container.querySelector('details')!;
    expect(detailsAfter).toBe(detailsBefore);
    expect(detailsAfter.open).toBe(true);

    // 9. Parenthesized URL + >2KB title, >1.2KB multiline label, [x](</b>) link dest, 4-space before --/|---|, bare `#\n` tail, cloned Latex tokenizer, function-valued dompurifyConfig
    const parenTitleFirst = `[a]\n\n[a]: /a(b) "one\n${'Z'.repeat(2100)}\n# two\n`;
    const parenView = render(
      <XMarkdown content={parenTitleFirst} streaming={{ hasNextChunk: true, incremental: true }} />,
    );
    act(() => {
      parenView.rerender(
        <XMarkdown
          content={`${parenTitleFirst}three"\n`}
          streaming={{ hasNextChunk: false, incremental: true }}
        />,
      );
    });
    expect(parenView.container.querySelector('a')).toHaveAttribute('href', '/a(b)');

    const bigLabel = 'Z'.repeat(1200);
    const bigLabelFirst = `[go][${bigLabel} > b c]\n\n[${bigLabel}\n> b\n`;
    const bigLabelView = render(
      <XMarkdown content={bigLabelFirst} streaming={{ hasNextChunk: true, incremental: true }} />,
    );
    act(() => {
      bigLabelView.rerender(
        <XMarkdown
          content={`${bigLabelFirst}c]: /url\n`}
          streaming={{ hasNextChunk: false, incremental: true }}
        />,
      );
    });
    expect(bigLabelView.container.querySelector('a')).toHaveAttribute('href', '/url');
    expect(bigLabelView.container.querySelectorAll('blockquote')).toHaveLength(0);

    const linkDestHtml = `<b>${A} [x](</b>)\n\nend</b>\n`;
    expect(
      render(<XMarkdown content={linkDestHtml} streaming={{ hasNextChunk: true }} />).container
        .innerHTML,
    ).toBe(render(<LegacyOracle content={linkDestHtml} />).container.innerHTML);

    for (const indentEdge of [
      `${A}\n    x\n--\n`,
      `${A}\n    x\n-\n\nend\n`,
      `${A}\n    x\n|---|---|\n\nend\n`,
      `${A}\n    x\n- | -\n\nend\n`,
    ]) {
      expect(
        render(
          <XMarkdown content={indentEdge} streaming={{ hasNextChunk: true, incremental: true }} />,
        ).container.innerHTML,
      ).toBe(render(<LegacyOracle content={indentEdge} />).container.innerHTML);
    }

    expect(
      render(
        <XMarkdown
          content={`${A}\n\n#\n`}
          streaming={{ hasNextChunk: true, incremental: true, tail: true }}
        />,
      ).container.querySelectorAll('.xmd-tail'),
    ).toHaveLength(0);

    let customLatexTokCount = 0;
    const customTokExts = Latex().map((ext) =>
      ext.name !== 'blockKatex'
        ? ext
        : {
            ...ext,
            tokenizer(this: any, src: string, ...args: any[]) {
              const token = (ext as any).tokenizer.call(this, src, ...args);
              if (token) token.text = String(++customLatexTokCount);
              return token;
            },
          },
    );
    render(
      <XMarkdown
        content={`${A}\n\n$$\nx\n$$\n`}
        config={{ extensions: customTokExts }}
        streaming={{ hasNextChunk: true, incremental: true, tail: true }}
      />,
    );
    expect(customLatexTokCount).toBe(1);

    // 10. WHOLE_DOCUMENT, FORBID_TAGS: ['p'] DOM identity on finish, Setext/table/escaped-\] inside math, \\\n in def label, \> in angle URL, and HTML5 tag scoping
    const wholeDocView = render(
      <XMarkdown
        content={`${A}\n\n`}
        streaming={{ hasNextChunk: true }}
        dompurifyConfig={{ WHOLE_DOCUMENT: true }}
      />,
    );
    act(() => {
      wholeDocView.rerender(
        <XMarkdown
          content={`${A}\n\nsecond\n`}
          streaming={{ hasNextChunk: true }}
          dompurifyConfig={{ WHOLE_DOCUMENT: true }}
        />,
      );
    });
    expect(wholeDocView.container.textContent).toContain('second');

    DOMPurify.setConfig({ WHOLE_DOCUMENT: true });
    try {
      const globalWholeView = render(
        <XMarkdown content={`${A}\n\n`} streaming={{ hasNextChunk: true }} />,
      );
      act(() => {
        globalWholeView.rerender(
          <XMarkdown content={`${A}\n\nsecond\n`} streaming={{ hasNextChunk: true }} />,
        );
      });
      expect(globalWholeView.container.textContent).toContain('second');
    } finally {
      DOMPurify.clearConfig();
    }

    const forbidPMd = `First ${A}\n\nSecond ${A}\n\n<details><summary>s</summary>body</details>\n`;
    const forbidPView = render(
      <XMarkdown
        content={forbidPMd}
        dompurifyConfig={{ FORBID_TAGS: ['p'] }}
        streaming={{ hasNextChunk: true }}
      />,
    );
    const forbidDetailsBefore = forbidPView.container.querySelector('details')!;
    forbidDetailsBefore.open = true;
    act(() => {
      forbidPView.rerender(
        <XMarkdown
          content={forbidPMd}
          dompurifyConfig={{ FORBID_TAGS: ['p'] }}
          streaming={{ hasNextChunk: false }}
        />,
      );
    });
    const forbidDetailsAfter = forbidPView.container.querySelector('details')!;
    expect(forbidDetailsAfter).toBe(forbidDetailsBefore);
    expect(forbidDetailsAfter.open).toBe(true);

    const stdLatex = { extensions: Latex() };
    for (const [m1, m2] of [
      [`$$\n===\n${A}\n\nx\n`, '$$\n'],
      [`\\[a | b\n--- | ---\n${A} | 1\n\nx\n`, '\\]\n'],
      [`\\[\na \\\\]\n\n${A}\n\nx\n`, '\\]\n'],
    ]) {
      const mv = render(
        <XMarkdown content={m1} config={stdLatex} streaming={{ hasNextChunk: true }} />,
      );
      act(() => {
        mv.rerender(
          <XMarkdown content={m1 + m2} config={stdLatex} streaming={{ hasNextChunk: false }} />,
        );
      });
      expect(mv.container.querySelector('.katex-display')).not.toBeNull();
    }

    for (const [d1, d2, expectedHref] of [
      [
        `[go][${A}\\ # h b]\n\n[${A}\\\n\n# h\n`,
        'b]: https://example.com\n',
        'https://example.com',
      ],
      [
        `[a]\n\n[a]: <https://example.com/a\\> b> "one\n# two ${A}\n# three\n`,
        'four"\n',
        'https://example.com/a%3E%20b',
      ],
    ]) {
      const dv = render(<XMarkdown content={d1} streaming={{ hasNextChunk: true }} />);
      act(() => {
        dv.rerender(<XMarkdown content={d1 + d2} streaming={{ hasNextChunk: false }} />);
      });
      expect(dv.container.querySelector('a')).toHaveAttribute('href', expectedHref);
    }

    for (const [h1, h2] of [
      [`<span><div>hello</span>\n\n${A}\n\n`, '# Heading\n\n</div></span>\n'],
      [`<!--><div><!-- inner -->\n\n${A}\n\n`, '# Heading\n\n</div>\n'],
      [`<?foo><div><?bar?>\n\n${A}\n\n`, '# Heading\n\n</div>\n'],
      [`<div></div><img alt=it's><div title=don't>\n\n${A}\n\n`, '# Heading\n\n</div>\n'],
    ]) {
      const hv = render(<XMarkdown content={h1} streaming={{ hasNextChunk: true }} />);
      act(() => {
        hv.rerender(<XMarkdown content={h1 + h2} streaming={{ hasNextChunk: true }} />);
      });
      expect(hv.container.innerHTML).toBe(
        render(<LegacyOracle content={h1 + h2} />).container.innerHTML,
      );
    }
  });

  it('preserves HTML containers, inline HTML formatting across paragraphs, and list/fence boundaries after HTML', () => {
    const cases = [
      '<details>\n\n**secret**\n\n</details>\n',
      '<div>\n\nhello\n\n</div>\n',
      '<span>\n\nhello\n\n</span>\n',
      'a <b>b\n\nc</b>\n',
      '<i>a</i>\n- a\n\n- b\n',
      '<!--x-->\n~~~\n\nx\n~~~\n',
      '# h\n    a\n\n    b\n',
      '---\n    a\n\n    b\n',
      '    a\n\n \tb\n',
      '~~~\na\n~~~\t\nb\n',
      'a\r~~~\nx\n\ny\n~~~\n',
      '- a\n  - b',
    ];

    for (const md of cases) {
      const expected = render(<LegacyOracle content={md} />).container.innerHTML;
      const staticRes = render(<XMarkdown content={md} />).container.innerHTML;
      const slotRes = render(<XMarkdown content={md} streaming={{ hasNextChunk: true }} />)
        .container.innerHTML;
      const incRes = render(
        <XMarkdown
          content={md}
          streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
        />,
      ).container.innerHTML;

      expect(staticRes).toBe(expected);
      expect(slotRes).toBe(expected);
      expect(incRes).toBe(expected);
    }

    const addTagMd = '<x-box>\n\nhello\n\n</x-box>\n';
    const purifyCfg = { ADD_TAGS: ['x-box'] };
    expect(
      render(
        <XMarkdown
          content={addTagMd}
          dompurifyConfig={purifyCfg}
          streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
        />,
      ).container.innerHTML,
    ).toBe(
      render(<LegacyOracle content={addTagMd} dompurifyConfig={purifyCfg} />).container.innerHTML,
    );
  });

  it('resolves list-indented, post-HTML, Setext-followed, and multiline reference definitions', () => {
    const eightLineLabel = Array.from({ length: 8 }, (_, i) => `part${i}`).join('\n');
    const defCases = [
      'See [Ant Design X][antd-x] for details.\n\nMiddle paragraph.\n\n[antd-x]: https://x.ant.design',
      '[go][r] ![img][r]\n\n- a\n\n    [r]: /x\n',
      '[^r]\n\n- a\n\n    [^r]: /x',
      '[x]\n\n<!-- foo -->\n[x]: /u\n',
      '[x]\n\n<pre>foo</pre>\n[x]: /u\n',
      '[go][a # h b]\n\n[a\n# h\nb]: /u\n',
      '[a]\n\n[a]: /ok "one\n# two\nthree"\n',
      '[go3][ref3]\n\nHeading\n===\n[ref3]: https://three.example\n',
      `[go4][${eightLineLabel}]\n\n[${eightLineLabel}]:\n  https://eight-line.example\n`,
    ];

    for (const md of defCases) {
      const expected = render(<LegacyOracle content={md} />).container.innerHTML;
      const streamed = render(
        <XMarkdown
          content=""
          streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
        />,
      );
      for (let i = 5; i <= md.length; i += 7) {
        act(() => {
          streamed.rerender(
            <XMarkdown
              content={md.slice(0, i)}
              streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
            />,
          );
        });
      }
      act(() => {
        streamed.rerender(
          <XMarkdown
            content={md}
            streaming={{ hasNextChunk: false, incremental: { minSectionChars: 0 } }}
          />,
        );
      });
      expect(streamed.container.innerHTML).toBe(expected);
    }
  });

  it('preserves full custom component contracts: genuine Element domNode, singleton children, coalesced text, keys, table isolation, and mounted state', () => {
    // 1. Genuine Element instance, nodeType === 1, singleton string children, coalesced escape text
    let observed: Record<string, unknown> = {};
    const InspectP = ({ domNode, children }: ComponentProps) => {
      observed = {
        isElement: domNode instanceof Element,
        nodeType: (domNode as unknown as { nodeType?: number }).nodeType,
        childCount: (domNode as Element).children.length,
        childrenType: typeof children,
        childrenValue: children,
      };
      return <p>{children}</p>;
    };
    render(
      <XMarkdown
        content={'a\\*b\n'}
        components={{ p: InspectP }}
        streaming={{ hasNextChunk: true }}
      />,
    );
    expect(observed).toEqual({
      isElement: true,
      nodeType: 1,
      childCount: 1,
      childrenType: 'string',
      childrenValue: 'a*b',
    });

    // 2. Void element ignores componentsProps.children
    const voidImg = render(
      <XMarkdown
        content="![x](x)"
        components={{ img: ({ children }: ComponentProps) => <span>{children}</span> }}
        componentsProps={{ img: { children: 'unexpected' } }}
      />,
    );
    expect(voidImg.container.querySelector('span')?.textContent).toBe('');

    // 3. Table row DOM graphs remain isolated across distinct tables with identical rows
    const seenHeaders: string[] = [];
    const TableCode = ({ domNode }: ComponentProps) => {
      const table = (domNode as any).parent?.parent?.parent?.parent;
      const thead = table?.children?.find((n: any) => n.name === 'thead');
      const tr = thead?.children?.find((n: any) => n.name === 'tr');
      const th = tr?.children?.find((n: any) => n.name === 'th');
      seenHeaders.push(th?.children?.[0]?.data ?? '');
      return <code>ok</code>;
    };
    const twoTables = ['a|b', '--|--', '`p`|q', '1|2', '', 'c|d', '--|--', '`p`|q', '1|2', ''].join(
      '\n',
    );
    render(
      <XMarkdown
        content={twoTables}
        components={{ code: TableCode }}
        streaming={{ hasNextChunk: true }}
      />,
    );
    expect(seenHeaders).toEqual(['a', 'c']);

    // 4. Component mount state survives trailing newline, inline HTML append, and keepSectionsOnEnd: false 1-block finish
    let nextId = 0;
    const StatefulP = ({ children }: ComponentProps) => {
      const [id] = useState(() => ++nextId);
      return (
        <p>
          {id}:{children}
        </p>
      );
    };
    const pComps = { p: StatefulP };
    const mounted = render(<XMarkdown content={'a\n\nb'} components={pComps} />);
    expect(mounted.container.textContent).toBe('1:a\n2:b\n');
    act(() => {
      mounted.rerender(<XMarkdown content={'a\n\nb\n'} components={pComps} />);
    });
    expect(mounted.container.textContent).toBe('1:a\n2:b\n');

    nextId = 0;
    const oneBlockKeepFalse = render(
      <XMarkdown
        content="x"
        components={pComps}
        streaming={{ hasNextChunk: true, incremental: { keepSectionsOnEnd: false } }}
      />,
    );
    expect(oneBlockKeepFalse.container.textContent).toBe('1:x\n');
    act(() => {
      oneBlockKeepFalse.rerender(
        <XMarkdown
          content="x"
          components={pComps}
          streaming={{ hasNextChunk: false, incremental: { keepSectionsOnEnd: false } }}
        />,
      );
    });
    expect(oneBlockKeepFalse.container.textContent).toBe('1:x\n');

    // 5. Un-memoized custom components still re-render in static mode and maintain unclosed streamStatus
    let staticCalls = 0;
    const UnmemoP = ({ children }: ComponentProps) => (
      <p>
        {++staticCalls}:{children}
      </p>
    );
    const staticComps = { p: UnmemoP };
    const staticMounted = render(<XMarkdown content={'a\n\nb\n'} components={staticComps} />);
    act(() => {
      staticMounted.rerender(<XMarkdown content={'a\n\nb\nc'} components={staticComps} />);
    });
    expect(staticMounted.container.textContent).toBe('3:a\n4:b\nc\n');
  });

  it('enforces DOMPurify policies: FORBID_TAGS (#text, xmd-tail), ALLOWED_URI_REGEXP, global hooks, entities, and paragraphTag', () => {
    expect(
      render(
        <XMarkdown content="secret" dompurifyConfig={{ FORBID_TAGS: ['#text'] }} />,
      ).container.querySelector('p')?.textContent,
    ).toBe('');

    expect(
      render(
        <XMarkdown
          content="hello"
          streaming={{ hasNextChunk: true, tail: true }}
          dompurifyConfig={{ FORBID_TAGS: ['xmd-tail'] }}
        />,
      ).container.querySelector('.xmd-tail'),
    ).toBeNull();

    const strictUri = render(
      <XMarkdown
        content={'[x](https://example.com)\n\n3. hello'}
        openLinksInNewTab
        dompurifyConfig={{ ALLOWED_URI_REGEXP: /^https:/ }}
      />,
    );
    const strictOracle = render(
      <LegacyOracle
        content={'[x](https://example.com)\n\n3. hello'}
        openLinksInNewTab
        dompurifyConfig={{ ALLOWED_URI_REGEXP: /^https:/ }}
      />,
    );
    expect(strictUri.container.innerHTML).toBe(strictOracle.container.innerHTML);

    // Semicolonless URL entities, escaped image alt, and entity-encoded code lang
    const entityLink = render(<XMarkdown content="[x](https://example.com/&#65) ![a\*](x)" />);
    expect(entityLink.container.querySelector('a')).toHaveAttribute(
      'href',
      'https://example.com/A',
    );
    expect(entityLink.container.querySelector('img')).toHaveAttribute('alt', 'a*');

    let codeLang = '';
    render(
      <XMarkdown
        content={'~~~js&amp;x\nx\n~~~'}
        components={{
          code: ({ lang, children }: ComponentProps) => {
            codeLang = lang ?? '';
            return <code>{children}</code>;
          },
        }}
      />,
    );
    expect(codeLang).toBe('js&x');

    // Global DOMPurify hook parity with legacy Renderer pipeline
    DOMPurify.addHook('uponSanitizeAttribute', (_, data) => {
      if (data.attrName === 'data-strip-me') {
        data.keepAttr = false;
      }
    });
    try {
      const hookRes = render(
        <XMarkdown
          content={'<span data-strip-me="1">hi</span>\n'}
          dompurifyConfig={{ ADD_ATTR: ['data-strip-me'] }}
          streaming={{ hasNextChunk: true }}
        />,
      );
      const hookOracle = render(
        <LegacyOracle
          content={'<span data-strip-me="1">hi</span>\n'}
          dompurifyConfig={{ ADD_ATTR: ['data-strip-me'] }}
          streaming={{ hasNextChunk: true }}
        />,
      );
      expect(hookRes.container.innerHTML).toBe(hookOracle.container.innerHTML);
    } finally {
      DOMPurify.removeHooks('uponSanitizeAttribute');
    }

    // Unusual paragraphTag values match legacy HTML parser behavior
    for (const tag of ['td', 'a', 'script', 'br'] as const) {
      expect(
        render(<XMarkdown content="[x](y)" paragraphTag={tag as any} />).container.innerHTML,
      ).toBe(
        render(<LegacyOracle content="[x](y)" paragraphTag={tag as any} />).container.innerHTML,
      );
    }
  });

  it('preserves Marked tokenizer/silent/walkTokens/pedantic semantics and default minSectionChars = 200', () => {
    // 1. Stateful inline tokenizer & escaped: true & silent: true
    let tokSeq = 0;
    const tokRes = render(
      <XMarkdown
        content={'x\n\nx\n\ny\n'}
        config={{
          tokenizer: {
            inlineText(src) {
              return { type: 'text', raw: src, text: `T${++tokSeq}` };
            },
          },
        }}
      />,
    );
    expect(Array.from(tokRes.container.querySelectorAll('p')).map((p) => p.textContent)).toEqual([
      'T1',
      'T2',
      'T3',
    ]);

    const escapedTok = render(
      <XMarkdown
        content="a"
        config={{
          tokenizer: {
            inlineText(src) {
              return { type: 'text', raw: src, text: '<b>a</b>', escaped: true };
            },
          },
        }}
      />,
    );
    expect(escapedTok.container.querySelector('b')?.textContent).toBe('a');

    const silentTok = render(
      <XMarkdown
        content="x"
        config={{
          silent: true,
          tokenizer: {
            inlineText() {
              throw new Error('boom');
            },
          },
        }}
      />,
    );
    expect(silentTok.container.textContent).toContain('boom');

    // 2. walkTokens runs document-wide before rendering paragraphs
    let walkTotal = 0;
    const walkRes = render(
      <XMarkdown
        content={'a\n\nb\n'}
        streaming={{ hasNextChunk: true, incremental: true }}
        config={{
          walkTokens(t) {
            if (t.type === 'paragraph') walkTotal += 1;
          },
          renderer: {
            paragraph() {
              return `<p>${walkTotal}</p>`;
            },
          },
        }}
      />,
    );
    expect(walkRes.container.innerHTML).toContain('<p>2</p><p>2</p>');

    // 3. Default minSectionChars = 200 keeps short sections merged
    let shortRenders = 0;
    const ShortP = ({ children }: ComponentProps) => {
      shortRenders += 1;
      return <p>{children}</p>;
    };
    const shortComps = { p: ShortP };
    const shortStream = render(
      <XMarkdown
        content={'a\n\n# b\n'}
        streaming={{ hasNextChunk: true, incremental: true }}
        components={shortComps}
      />,
    );
    const beforeAppend = shortRenders;
    act(() => {
      shortStream.rerender(
        <XMarkdown
          content={'a\n\n# b\nx'}
          streaming={{ hasNextChunk: true, incremental: true }}
          components={shortComps}
        />,
      );
    });
    expect(shortRenders - beforeAppend).toBe(2);

    // 4. Fresh streaming={{ hasNextChunk: false }} object literal does not rerun parser.parse
    let parseRuns = 0;
    const memoCfg = {
      renderer: {
        paragraph() {
          return `<p>${++parseRuns}</p>`;
        },
      },
    };
    const memoRes = render(
      <XMarkdown content="x" config={memoCfg} streaming={{ hasNextChunk: false }} />,
    );
    act(() => {
      memoRes.rerender(
        <XMarkdown content="x" config={memoCfg} streaming={{ hasNextChunk: false }} />,
      );
    });
    expect(parseRuns).toBe(1);
  });

  it('preserves Latex functional trust callbacks, stateful macros across incremental rerenders, math paragraph/container continuations, and cloned renderers', () => {
    // 1. Functional trust callback is invoked per formula without stale caching
    let trustCalls = 0;
    const trustCfg = {
      extensions: Latex({
        katexOptions: {
          trust: () => ++trustCalls === 1,
        },
      }),
    };
    const trustRes = render(
      <XMarkdown content={'$\\href{https://a}{hi}$ $\\href{https://a}{hi}$'} config={trustCfg} />,
    );
    expect(trustCalls).toBe(2);
    expect(trustRes.container.querySelectorAll('a')).toHaveLength(1);

    // 2. Stateful macros across incremental rerenders
    const macros: Record<string, string> = { '\\val': 'a' };
    const macroCfg = { extensions: Latex({ katexOptions: { macros } }) };
    const firstMath = '$\\val$\n\n$\\gdef\\val{b}$\n';
    const macroStream = render(
      <XMarkdown
        content={firstMath}
        config={macroCfg}
        streaming={{ hasNextChunk: true, incremental: true }}
      />,
    );
    act(() => {
      macroStream.rerender(
        <XMarkdown
          content={`${firstMath}x`}
          config={macroCfg}
          streaming={{ hasNextChunk: true, incremental: true }}
        />,
      );
    });
    expect(macroStream.container.querySelector('.inline-katex')?.textContent).toContain('b');

    // 3. Math delimiters inside paragraphs, blockquotes, and lists match legacy oracle
    const stdLatexCfg = { extensions: Latex() };
    for (const md of [
      'q\n$$\nx\n$$\ny\n',
      'x\n\\[\ny\n\\]\nz\n',
      '> q\n$$\nx\n$$\ny\n',
      '- a\n$$\nx\n$$\nb\n',
    ]) {
      expect(
        render(
          <XMarkdown
            content={md}
            config={stdLatexCfg}
            streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
          />,
        ).container.innerHTML,
      ).toBe(render(<LegacyOracle content={md} config={stdLatexCfg} />).container.innerHTML);
    }

    // 4. Shallow-cloned Latex extension with custom renderer preserves Marked `this.parser` context
    const clonedExts = Latex().map((ext) => ({
      ...ext,
      renderer(this: any) {
        return this?.parser ? 'MARKED' : 'WRONG_CONTEXT';
      },
    }));
    expect(
      render(<XMarkdown content="$x$ $y$" config={{ extensions: clonedExts }} />).container
        .textContent,
    ).toContain('MARKED MARKED');

    // 5. Custom `span` with multiple inline formulas produces zero duplicate-key warnings & keeps domNode siblings
    let prevSiblingName = '';
    render(
      <XMarkdown
        content="$x$**y**"
        config={stdLatexCfg}
        components={{
          span: ({ className, children }: ComponentProps) => (
            <span className={className}>{children}</span>
          ),
          strong: ({ domNode, children }: ComponentProps) => {
            prevSiblingName = ((domNode as any)?.prev?.name as string) ?? 'NONE';
            return <strong>{children}</strong>;
          },
        }}
      />,
    );
    expect(prevSiblingName).toBe('span');
  });

  it('keeps linear O(N) block splitting on thousands of paragraphs and preserves DOM identity + stateful DOMPurify callbacks across mid-stream transitions', () => {
    // 1. Linear scalability on 4,000 normal paragraphs (no quadratic remainingFromToken rescan)
    const parser = new Parser();
    const splitter = new IncrementalBlockSplitter();
    const largeDoc = 'paragraph with normal text\n\n'.repeat(4000);
    const t0 = performance.now();
    const splitRes = splitter.split(
      largeDoc,
      (src) => parser.lexBlocks(src),
      (s) => parser.extractHtmlTokenRaws(s),
      200,
    );
    const elapsed = performance.now() - t0;
    expect(splitRes.length).toBeGreaterThan(400);
    expect(elapsed).toBeLessThan(200);

    // 2. Stateful DOMPurify callback (e.g. CUSTOM_ELEMENT_HANDLING.tagNameCheck) re-evaluates closure state
    let allowCustomBox = true;
    const statefulPurifyCfg = {
      CUSTOM_ELEMENT_HANDLING: {
        tagNameCheck: (tagName: string) => allowCustomBox && tagName.toLowerCase() === 'x-box',
      },
    };
    const firstMd = '<x-box>secret</x-box>\n\n# Next\n';
    const boxView = render(
      <XMarkdown
        content={firstMd}
        dompurifyConfig={statefulPurifyCfg}
        streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
      />,
    );
    expect(boxView.container.querySelector('x-box')?.textContent).toBe('secret');

    allowCustomBox = false;
    const secondMd = `${firstMd}end`;
    boxView.rerender(
      <XMarkdown
        content={secondMd}
        dompurifyConfig={statefulPurifyCfg}
        streaming={{ hasNextChunk: true, incremental: { minSectionChars: 0 } }}
      />,
    );
    expect(boxView.container.querySelector('x-box')).toBeNull();
    expect(boxView.container.innerHTML).toBe(
      render(<LegacyOracle content={secondMd} dompurifyConfig={statefulPurifyCfg} />).container
        .innerHTML,
    );

    // 3. Registering a DOMPurify hook mid-stream on a heading-incremental native session preserves <details open>
    const detailsPrefix = `<details><summary>Toggle</summary><p>${'detail '.repeat(35)}</p></details>\n\n# Heading\nBody`;
    const hookTransitionView = render(
      <XMarkdown content={detailsPrefix} streaming={{ hasNextChunk: true, incremental: true }} />,
    );
    const detailsBefore = hookTransitionView.container.querySelector(
      'details',
    ) as HTMLDetailsElement;
    expect(detailsBefore).not.toBeNull();
    detailsBefore.open = true;

    try {
      DOMPurify.addHook('afterSanitizeAttributes', (node) => {
        if (node.tagName === 'H1') {
          node.setAttribute('data-hooked', 'yes');
        }
      });
      hookTransitionView.rerender(
        <XMarkdown
          content={`${detailsPrefix} updated`}
          streaming={{ hasNextChunk: true, incremental: true }}
        />,
      );
      const detailsAfter = hookTransitionView.container.querySelector(
        'details',
      ) as HTMLDetailsElement;
      expect(detailsAfter).toBe(detailsBefore);
      expect(detailsAfter.open).toBe(true);
      expect(hookTransitionView.container.querySelector('h1')?.getAttribute('data-hooked')).toBe(
        'yes',
      );
    } finally {
      DOMPurify.removeAllHooks();
    }
  });
});
