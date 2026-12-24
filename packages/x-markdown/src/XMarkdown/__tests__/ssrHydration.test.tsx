import DOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import Latex from '../../plugins/Latex';
import XMarkdown from '../index';
import type { ComponentProps, XMarkdownProps } from '../interface';

const renderSSR = (element: React.ReactElement): string => {
  const originalSanitize = DOMPurify.sanitize;
  (DOMPurify as unknown as { sanitize?: unknown }).sanitize = undefined;
  try {
    return renderToString(element);
  } finally {
    (DOMPurify as unknown as { sanitize?: unknown }).sanitize = originalSanitize;
  }
};

const assertCleanHydration = (props: XMarkdownProps) => {
  const element = <XMarkdown {...props} />;
  const serverHtml = renderSSR(element);

  const container = document.createElement('div');
  container.innerHTML = serverHtml;
  const preHydrateDomHtml = container.innerHTML;
  const rootBefore = container.firstElementChild;
  const firstChildBefore = rootBefore?.firstElementChild ?? null;
  document.body.appendChild(container);

  const errors: unknown[][] = [];
  const errorSpy = jest.spyOn(console, 'error').mockImplementation((...args) => {
    errors.push(args);
  });

  let root: ReturnType<typeof hydrateRoot> | null = null;
  try {
    act(() => {
      root = hydrateRoot(container, element);
    });
    expect(errors).toEqual([]);
    expect(container.firstElementChild).toBe(rootBefore);
    expect(container.firstElementChild?.firstElementChild ?? null).toBe(firstChildBefore);
    return { serverHtml, preHydrateDomHtml, hydratedHtml: container.innerHTML };
  } finally {
    act(() => {
      root?.unmount();
    });
    errorSpy.mockRestore();
    container.remove();
  }
};

describe('XMarkdown SSR -> client DOMPurify hydration parity', () => {
  it('hydrates full Markdown + GFM + raw table without hydration mismatch', () => {
    const content = [
      '# Heading 1',
      '',
      'Paragraph with **bold**, *italic*, ~~del~~, `code`, and [link](https://x.ant.design).',
      '',
      '> Blockquote with **重点：**中文加粗',
      '',
      '- [x] Task A',
      '- [ ] Task B',
      '',
      '| Name | Value |',
      '| ---- | ----- |',
      '| foo  | bar   |',
      '',
      '<table><tr><td>raw cell</td></tr></table>',
    ].join('\n');

    const { serverHtml, preHydrateDomHtml, hydratedHtml } = assertCleanHydration({
      content,
      openLinksInNewTab: true,
    });
    expect(serverHtml).toContain('<h1>Heading 1</h1>');
    expect(serverHtml).toContain('<tbody><tr><td>raw cell</td></tr></tbody>');
    expect(hydratedHtml).toBe(preHydrateDomHtml);
  });

  it('hydrates KaTeX html & svg stretchy formulas without mismatch', () => {
    const content = [
      'Inline $E = mc^2$ and root $\\sqrt{x^2 + y^2}$.',
      '',
      '$$',
      '\\widehat{ABC} + \\frac{1}{2}',
      '$$',
    ].join('\n');

    const { serverHtml, preHydrateDomHtml, hydratedHtml } = assertCleanHydration({
      content,
      config: { extensions: Latex() },
    });
    expect(serverHtml).toContain('<svg');
    expect(serverHtml).toContain('viewBox=');
    expect(hydratedHtml).toBe(preHydrateDomHtml);
  });

  it('hydrates custom components, code blocks, and streaming options without mismatch', () => {
    const Think: React.FC<ComponentProps> = ({ children, streamStatus, className }) => (
      <div className={`think ${className || ''}`} data-stream={streamStatus}>
        {children}
      </div>
    );
    const Code: React.FC<ComponentProps> = ({ block, lang, streamStatus, children }) =>
      block ? (
        <div className="code-box" data-lang={lang} data-status={streamStatus}>
          {children}
        </div>
      ) : (
        <code>{children}</code>
      );

    const content = [
      '# Part 1',
      '',
      '<think class="custom">Thinking...</think>',
      '',
      '# Part 2',
      '',
      '```mermaid',
      'graph TD; A-->B;',
      '```',
    ].join('\n');

    const { serverHtml } = assertCleanHydration({
      content,
      paragraphTag: 'div',
      components: { think: Think, code: Code },
      streaming: {
        hasNextChunk: true,
        incremental: true,
        enableAnimation: true,
        tail: true,
      },
    });
    expect(serverHtml).toContain('data-lang="mermaid"');
    expect(serverHtml).toContain('graph TD; A--&gt;B;');
    expect(serverHtml).toContain('xmd-tail');
  });

  it('respects dompurifyConfig ALLOWED_TAGS, ALLOWED_ATTR, FORBID_TAGS, FORBID_ATTR, and KEEP_CONTENT on SSR', () => {
    const Card: React.FC<ComponentProps> = ({ id, className, children }) => (
      <div id={id} className={className}>
        {children}
      </div>
    );

    const { serverHtml } = assertCleanHydration({
      content:
        '<my-card class="kept" id="dropped">kept text</my-card><span data-secret="1">span</span> and <b>bold</b>',
      paragraphTag: 'div',
      components: { 'my-card': Card },
      dompurifyConfig: {
        ALLOWED_TAGS: ['div', 'p', 'b', 'span'],
        ALLOWED_ATTR: ['class'],
        FORBID_TAGS: ['b'],
        ALLOW_DATA_ATTR: false,
      },
    });

    expect(serverHtml).toContain('class="kept"');
    expect(serverHtml).not.toContain('id="dropped"');
    expect(serverHtml).not.toContain('<b>');
    expect(serverHtml).toContain('<span>span</span> and bold');
    expect(serverHtml).not.toContain('data-secret');
  });

  it('matches spec-compliant JSDOM DOMPurify output even on adjacent removed tags and KEEP_CONTENT: false', () => {
    const jsdomPurify = DOMPurify(
      new JSDOM('<!DOCTYPE html>').window as unknown as Parameters<typeof DOMPurify>[0],
    );
    const rawHtml =
      '<div><b>dropped1</b><i>dropped2</i><span class="ok" data-x="1">kept</span></div>';
    const config = {
      ALLOWED_TAGS: ['div', 'span', '#text'],
      ALLOWED_ATTR: ['class'],
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: false,
    };
    const originalSanitize = DOMPurify.sanitize;

    try {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = undefined;
      const ssrMarkup = renderToStaticMarkup(
        <XMarkdown content={rawHtml} dompurifyConfig={config} />,
      );
      const jsdomCleanHtml = jsdomPurify.sanitize(rawHtml, config);

      expect(ssrMarkup).toBe(`<div class="x-markdown">${jsdomCleanHtml}</div>`);
      expect(ssrMarkup).not.toContain('dropped1');
      expect(ssrMarkup).not.toContain('dropped2');
      expect(ssrMarkup).toContain('<span class="ok">kept</span>');
    } finally {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = originalSanitize;
    }
  });

  it('aligns with DOMPurify across forms, SVG filters, namespaces, USE_PROFILES, FORBID_CONTENTS, media data URIs, and DOM clobbering', () => {
    const jsdomPurify = DOMPurify(
      new JSDOM('<!DOCTYPE html>').window as unknown as Parameters<typeof DOMPurify>[0],
    );
    const originalSanitize = DOMPurify.sanitize;

    try {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = undefined;

      // 1. form/textarea, SVG filter camelCase, unknown wrapper tag unwrapping, top-level SVG/MathML child rejection, audio/video data MIME, and id/name DOM clobbering
      const html1 = [
        '<div>',
        '<form><textarea>draft</textarea></form>',
        '<svg><filter id="f1"><feGaussianBlur stdDeviation="2"></feGaussianBlur></filter><circle r="5"></circle></svg>',
        '<circle r="9">orphan</circle>',
        '<mrow>orphan-math</mrow>',
        '<foo><b>kept-inner</b></foo>',
        '<audio src="data:audio/mpeg;base64,AAAA"></audio>',
        '<video src="data:video/mp4;base64,BBBB"></video>',
        '<a id="attributes" name="createElement" href="https://x.ant.design">safe-link</a>',
        '</div>',
      ].join('');
      const ssr1 = renderToStaticMarkup(<XMarkdown content={html1} />);
      expect(ssr1).toContain('<form><textarea>draft</textarea></form>');
      expect(ssr1).toContain('<feGaussianBlur stdDeviation="2"></feGaussianBlur>');
      expect(ssr1).not.toContain('orphan');
      expect(ssr1).toContain('<b>kept-inner</b>');
      expect(ssr1).toContain('data:audio/mpeg;base64,AAAA');
      expect(ssr1).toContain('data:video/mp4;base64,BBBB');
      expect(ssr1).not.toContain('id="attributes"');
      expect(ssr1).not.toContain('name="createElement"');
      expect(ssr1).toBe(
        `<div class="x-markdown">${jsdomPurify.sanitize(html1, { ADD_ATTR: ['target', 'rel'] })}</div>`,
      );

      // 2. USE_PROFILES: { html: true } excludes SVG
      const html2 = '<div><svg><circle r="5"></circle></svg><p>text</p></div>';
      const cfg2 = { USE_PROFILES: { html: true } };
      const ssr2 = renderToStaticMarkup(<XMarkdown content={html2} dompurifyConfig={cfg2} />);
      expect(ssr2).not.toContain('<svg');
      expect(ssr2).toBe(
        `<div class="x-markdown">${jsdomPurify.sanitize(html2, { ...cfg2, ADD_ATTR: ['target', 'rel'] })}</div>`,
      );

      // 3. FORBID_TAGS + FORBID_CONTENTS drops disallowed element subtree
      const html3 = '<div><span>secret</span>ok</div>';
      const cfg3 = { FORBID_TAGS: ['span'], FORBID_CONTENTS: ['span'] };
      const ssr3 = renderToStaticMarkup(<XMarkdown content={html3} dompurifyConfig={cfg3} />);
      expect(ssr3).toBe('<div class="x-markdown"><div>ok</div></div>');

      // 4. ALLOWED_URI_REGEXP still preserves media data URI exception
      const html4 =
        '<div><img src="data:image/png;base64,AAAA" /><a href="http://plain.example">x</a></div>';
      const cfg4 = { ALLOWED_URI_REGEXP: /^https:/ };
      const ssr4 = renderToStaticMarkup(<XMarkdown content={html4} dompurifyConfig={cfg4} />);
      expect(ssr4).toContain('data:image/png;base64,AAAA');
      expect(ssr4).not.toContain('http://plain.example');
    } finally {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = originalSanitize;
    }
  });
});
