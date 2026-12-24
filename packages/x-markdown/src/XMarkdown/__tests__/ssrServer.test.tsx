/**
 * @jest-environment node
 */
import DOMPurify from 'dompurify';
import React from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import Latex from '../../plugins/Latex';
import XMarkdown from '../index';
import type { ComponentProps } from '../interface';

describe('XMarkdown in pure Node SSR (@jest-environment node)', () => {
  it('runs without window/document and DOMPurify.sanitize is absent', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    expect(typeof DOMPurify.sanitize).toBe('undefined');
  });

  it('renders standard Markdown and GFM syntax on the server', () => {
    const md = [
      '# Title',
      '',
      'Hello **world**, *italic*, ~~strike~~, **重点：**中文强调与 `inline` 代码。',
      '',
      '- [x] done',
      '- [ ] todo',
      '',
      '| col1 | col2 |',
      '| ---- | ---- |',
      '| a    | b    |',
      '',
      '[Ant Design X](https://x.ant.design)',
    ].join('\n');

    const html = renderToStaticMarkup(<XMarkdown content={md} openLinksInNewTab />);
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<strong>world</strong>');
    expect(html).toContain('<strong>重点：</strong>');
    expect(html).toContain('<del>strike</del>');
    expect(html).toContain('<table>');
    expect(html).toContain('target="_blank"');
  });

  it('renders custom components, code blocks, Latex, and streaming presets without touching DOM globals', () => {
    const CustomCard: React.FC<ComponentProps> = ({ children, streamStatus, ...rest }) => (
      <section data-status={streamStatus} data-id={(rest as Record<string, string>)['data-id']}>
        {children}
      </section>
    );
    const CustomCode: React.FC<ComponentProps> = ({ block, lang, streamStatus, children }) => {
      if (!block) return <code>{children}</code>;
      return (
        <pre data-lang={lang} data-status={streamStatus}>
          {children}
        </pre>
      );
    };

    const md = [
      '# Section 1',
      '',
      'Formula: $c = \\sqrt{a^2 + b^2}$',
      '',
      '<custom-card data-id="42">card body</custom-card>',
      '',
      '# Section 2',
      '',
      '```ts',
      'const x: number = 1;',
      '```',
    ].join('\n');

    const html = renderToString(
      <XMarkdown
        content={md}
        paragraphTag="div"
        config={{ extensions: Latex() }}
        components={{ 'custom-card': CustomCard, code: CustomCode }}
        streaming={{
          hasNextChunk: true,
          incremental: true,
          typewriter: true,
          enableAnimation: true,
          animationConfig: { engine: 'highlight' },
          tail: true,
        }}
        debug
      />,
    );

    expect(html).toContain('katex');
    expect(html).toContain('<svg');
    expect(html).toContain('viewBox=');
    expect(html).toContain('data-id="42"');
    expect(html).toContain('data-lang="ts"');
    expect(html).toContain('const x: number = 1;');
  });

  it('filters disallowed elements, event attributes, non-allowlisted URI schemes, and handles deep nesting without stack overflow in Node SSR', () => {
    const input = [
      '<style>.pre-body-dropped { opacity: 0; }</style>',
      'Safe text',
      '<iframe src="https://example.com/frame"></iframe>',
      '<img src="https://example.com/a.png" onload="noop" />',
      '<img src="data:image/png;base64,AAAA" />',
      '<img src="data:image/avif;base64,BBBB" />',
      '<a href="data:text/plain,blocked">data-link</a>',
      '<video poster="data:image/png;base64,AAAA" src="data:video/mp4;base64,CCCC"></video>',
      '<a href="customscheme:blocked">link1</a>',
      '<a href="https://x.ant.design">link2</a>',
      '<svg><title>Accessible SVG</title><foreignObject><div>dropped</div></foreignObject><path d="M0 0" /></svg>',
      '<span style="background: url(blob:https://example.com/1); color: red">styled1</span>',
      '<span style="background-image: url(https://example.com/bg.png); grid-template-columns: minmax(10px, 1fr); scroll-behavior: smooth">styled2</span>',
    ].join('\n');

    const html = renderToStaticMarkup(<XMarkdown content={input} />);
    expect(html).toContain('Safe text');
    expect(html).not.toContain('pre-body-dropped');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('onload');
    expect(html).toContain('data:image/png;base64,AAAA');
    expect(html).toContain('data:image/avif;base64,BBBB');
    expect(html).not.toContain('data:text/plain');
    expect(html).not.toContain('poster=');
    expect(html).toContain('data:video/mp4;base64,CCCC');
    expect(html).not.toContain('customscheme:');
    expect(html).toContain('href="https://x.ant.design"');
    expect(html).toContain('<title>Accessible SVG</title>');
    expect(html).not.toContain('foreignObject');
    expect(html).not.toContain('dropped');
    expect(html).toContain('blob:https://example.com/1');
    expect(html).toContain('https://example.com/bg.png');
    expect(html).toContain('minmax(10px, 1fr)');
    expect(html).toContain('scroll-behavior:smooth');

    // Deeply nested HTML (4096 levels) must not cause Maximum call stack size exceeded
    const deepHtml = `${'<div>'.repeat(4096)}deep-safe-leaf${'</div>'.repeat(4096)}`;
    const deepOut = renderToStaticMarkup(<XMarkdown content={deepHtml} />);
    expect(deepOut).toContain('deep-safe-leaf');
  });
});
