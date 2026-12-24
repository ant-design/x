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

      // 4. ALLOWED_URI_REGEXP still preserves media data URI exception (including stateful /g regex without mutating caller)
      const statefulHttpsRe = /^https:/g;
      const html4 =
        '<div><img src="data:image/avif;base64,AAAA" /><a href="https://a.example">1</a><a href="https://b.example">2</a><a href="http://plain.example">x</a></div>';
      const cfg4 = { ALLOWED_URI_REGEXP: statefulHttpsRe };
      const ssr4 = renderToStaticMarkup(<XMarkdown content={html4} dompurifyConfig={cfg4} />);
      expect(ssr4).toContain('data:image/avif;base64,AAAA');
      expect(ssr4).toContain('https://a.example');
      expect(ssr4).toContain('https://b.example');
      expect(ssr4).not.toContain('http://plain.example');
      expect(statefulHttpsRe.lastIndex).toBe(0);
    } finally {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = originalSanitize;
    }
  });

  it('hydrates cleanly across SAFE_FOR_TEMPLATES, SANITIZE_NAMED_PROPS, ALLOWED_NAMESPACES, USE_PROFILES precedence, ADD_FORBID_CONTENTS, SVG title, pre/textarea leading newlines, callto/unknown protocols, and scroll-behavior', () => {
    // 1. SAFE_FOR_TEMPLATES strips template expressions and data-* attributes
    const t1 = assertCleanHydration({
      content: `<span data-a="b" title="hi {{user}} end">{{name}} and <% code %> and \${expr}</span>`,
      dompurifyConfig: { SAFE_FOR_TEMPLATES: true },
    });
    expect(t1.serverHtml).not.toContain('data-a');
    expect(t1.serverHtml).not.toContain('{{');
    expect(t1.hydratedHtml).toBe(t1.preHydrateDomHtml);

    // 2. SANITIZE_NAMED_PROPS prefixes id and name with user-content-
    const t2 = assertCleanHydration({
      content: '<span id="abc" name="cookie">named</span>',
      dompurifyConfig: { SANITIZE_NAMED_PROPS: true },
    });
    expect(t2.serverHtml).toContain('id="user-content-abc"');
    expect(t2.serverHtml).toContain('name="user-content-cookie"');
    expect(t2.hydratedHtml).toBe(t2.preHydrateDomHtml);

    // 3. ALLOWED_NAMESPACES restricts disallowed namespaces
    const t3 = assertCleanHydration({
      content: '<div><svg><circle r="1"></circle></svg><p>html-only</p></div>',
      dompurifyConfig: { ALLOWED_NAMESPACES: ['http://www.w3.org/1999/xhtml'] },
    });
    expect(t3.serverHtml).not.toContain('<svg');
    expect(t3.hydratedHtml).toBe(t3.preHydrateDomHtml);

    // 4. Legitimate id/name like "one", "once", "online" are preserved while clobbering "cookie" is stripped
    const t4 = assertCleanHydration({
      content:
        '<div><h2 id="one">One</h2><input name="once" /><a id="online" href="#one">Jump</a><a id="cookie" href="https://x.ant.design">x</a></div>',
    });
    expect(t4.serverHtml).toContain('id="one"');
    expect(t4.serverHtml).toContain('name="once"');
    expect(t4.serverHtml).toContain('id="online"');
    expect(t4.serverHtml).not.toContain('id="cookie"');
    expect(t4.hydratedHtml).toBe(t4.preHydrateDomHtml);

    // 5. USE_PROFILES overrides ALLOWED_TAGS and ALLOWED_ATTR
    const t5 = assertCleanHydration({
      content:
        '<div><svg><circle r="2"></circle></svg><img src="https://x.ant.design/a.png" width="10" /></div>',
      dompurifyConfig: {
        USE_PROFILES: { html: true },
        ALLOWED_TAGS: ['div', 'svg', 'circle', 'img'],
        ALLOWED_ATTR: [],
      },
    });
    expect(t5.serverHtml).not.toContain('<svg');
    expect(t5.serverHtml).toContain('width="10"');
    expect(t5.hydratedHtml).toBe(t5.preHydrateDomHtml);

    // 6. ADD_FORBID_CONTENTS drops subtree of forbidden tag
    const t6 = assertCleanHydration({
      content: '<div><span>hidden</span>visible</div>',
      dompurifyConfig: { FORBID_TAGS: ['span'], ADD_FORBID_CONTENTS: ['span'] },
    });
    expect(t6.serverHtml).not.toContain('hidden');
    expect(t6.hydratedHtml).toBe(t6.preHydrateDomHtml);

    // 7. SVG <title>, callto:, ALLOW_UNKNOWN_PROTOCOLS, and scroll-behavior
    const t7 = assertCleanHydration({
      content: [
        '<div>',
        '<svg><title>Accessible chart</title><path d="M0 0"></path></svg>',
        '<a href="callto:12345">Call</a>',
        '<a href="myapp://open">Open</a>',
        '<div style="color: red; overflow: auto; scroll-behavior: smooth; overscroll-behavior: contain">scroll</div>',
        '</div>',
      ].join(''),
      dompurifyConfig: { ALLOW_UNKNOWN_PROTOCOLS: true },
    });
    expect(t7.serverHtml).toContain('<title>Accessible chart</title>');
    expect(t7.serverHtml).toContain('href="callto:12345"');
    expect(t7.serverHtml).toContain('href="myapp://open"');
    expect(t7.serverHtml).toContain('scroll-behavior:smooth');
    expect(t7.hydratedHtml).toBe(t7.preHydrateDomHtml);

    // 8. <pre> and <textarea> leading newline stripping matches double browser HTML5 parse (DOMPurify + <template>)
    const jsdomWin = new JSDOM('<!DOCTYPE html>').window;
    const jsdomPurify = DOMPurify(jsdomWin as unknown as Parameters<typeof DOMPurify>[0]);
    const preCases: Array<{ raw: string; preText: string; textareaText: string }> = [
      {
        raw: '<div><pre>\nfirst line\nsecond line</pre><pre>\r\ncrlf line</pre><textarea>\ninitial</textarea></div>',
        preText: 'first line\nsecond line',
        textareaText: 'initial',
      },
      {
        raw: '<pre>\n\ndouble newline</pre>\n\n<textarea>\n\ndouble textarea</textarea>',
        preText: 'double newline',
        textareaText: 'double textarea',
      },
      {
        raw: '<pre>\n\n\ntriple newline</pre>\n\n<textarea>\n\n\ntriple textarea</textarea>',
        preText: '\ntriple newline',
        textareaText: '\ntriple textarea',
      },
    ];
    const originalSanitize = DOMPurify.sanitize;
    try {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = undefined;
      for (const { raw, preText, textareaText } of preCases) {
        const ssrStatic = renderToStaticMarkup(<XMarkdown content={raw} />);
        const ssrDoc = new JSDOM(ssrStatic).window.document;
        expect(ssrDoc.querySelector('pre')?.textContent).toBe(preText);
        expect(ssrDoc.querySelector('textarea')?.textContent).toBe(textareaText);
      }
      const singleNewlineSsr = renderToStaticMarkup(<XMarkdown content={preCases[0].raw} />);
      expect(singleNewlineSsr).toBe(
        `<div class="x-markdown">${jsdomPurify.sanitize(preCases[0].raw, { ADD_ATTR: ['target', 'rel'] })}</div>`,
      );
    } finally {
      (DOMPurify as unknown as { sanitize: typeof originalSanitize }).sanitize = originalSanitize;
    }

    // 9. Split SAFE_FOR_TEMPLATES across comments, duplicate case-different attrs, VALUE whitespace, SVG-only component name in HTML, leading comment + heading, body style/template/slot, colgroup, and HTML <image> alias
    const splitTemplateRaw = '<div>{<!--note-->{name}<!--note-->}</div>';
    try {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = undefined;
      const splitSsr = renderToStaticMarkup(
        <XMarkdown content={splitTemplateRaw} dompurifyConfig={{ SAFE_FOR_TEMPLATES: true }} />,
      );
      expect(splitSsr).not.toContain('{{name}}');
      expect(splitSsr).toBe('<div class="x-markdown"> </div>');
    } finally {
      (DOMPurify as unknown as { sanitize: typeof originalSanitize }).sanitize = originalSanitize;
    }

    const t9b = assertCleanHydration({
      content:
        '<div><a href="/one" HREF="/two">dup</a><input VALUE="  in  " readOnly /><span style="background: url(blob:https://a/b); color: red">s</span></div>',
    });
    expect(t9b.serverHtml).toContain('href="/one"');
    expect(t9b.serverHtml).not.toContain('/two');
    expect(t9b.serverHtml).toContain('value="  in  "');
    expect(t9b.serverHtml).toContain('blob:https://a/b');
    expect(t9b.hydratedHtml).toBe(t9b.preHydrateDomHtml);

    const t9c = assertCleanHydration({
      content: '<div><text>svg-only-in-html</text></div>',
      components: {
        text: ({ children }) => <span>{children}</span>,
      },
    });
    expect(t9c.serverHtml).not.toContain('svg-only-in-html');
    expect(t9c.hydratedHtml).toBe(t9c.preHydrateDomHtml);

    const t9d = assertCleanHydration({
      content: '<!-- intro -->\n# Heading After Comment',
    });
    expect(t9d.serverHtml).toBe('<div class="x-markdown"><h1>Heading After Comment</h1>\n</div>');
    expect(t9d.hydratedHtml).toBe(t9d.preHydrateDomHtml);

    const t9e = assertCleanHydration({
      content:
        '<div><style>.note{color:red}</style><template></template><slot>foo</slot><textarea>draft &amp; &lt;b&gt;</textarea><table><colgroup><col /></colgroup><tbody><tr><td>c</td></tr></tbody></table></div>',
    });
    expect(t9e.serverHtml).toContain('<style>.note{color:red}</style>');
    expect(t9e.serverHtml).toContain('<template></template>');
    expect(t9e.serverHtml).toContain('<slot>foo</slot>');
    expect(t9e.serverHtml).toContain('<textarea>draft &amp; &lt;b&gt;</textarea>');
    expect(t9e.serverHtml).toContain('<colgroup><col/></colgroup>');

    // Note: React 19's hydrateRoot walks HTMLTemplateElement.childNodes (empty) rather than
    // template.content.childNodes even for plain React.createElement('template', null, 'hidden'),
    // and happy-dom's DOMParser omits WHATWG <textarea>&#10; stripping, bare-<col> wrapping,
    // HTML <image>-><img> aliasing, MathML <mtext> integration rules, and SVG <style>.innerHTML escaping.
    // Verify exact SSR vs spec-compliant JSDOM DOMPurify + browser parser parity for these cases:
    const nonEmptyTemplateHtml =
      '<div><template>hidden</template><svg><style>circle{fill:red}/* <3 */</style><circle r="5"></circle></svg><textarea>&#10;entity-lf</textarea><textarea>&#10;&#10;double-entity-lf</textarea><math><mtext><mi>dropped</mi></mtext></math><image src="data:image/gif;base64,AAAA" /><table><col /><tr><td>c</td></tr></table></div>';
    try {
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = undefined;
      const ssrTemplateOut = renderToStaticMarkup(<XMarkdown content={nonEmptyTemplateHtml} />);
      expect(ssrTemplateOut).toContain('<template>hidden</template>');
      expect(ssrTemplateOut).toContain('<style>circle{fill:red}/* <3 */</style>');
      expect(ssrTemplateOut).toContain('<textarea>entity-lf</textarea>');
      expect(ssrTemplateOut).toContain('<textarea>double-entity-lf</textarea>');
      expect(ssrTemplateOut).not.toContain('dropped');
      expect(ssrTemplateOut).toContain('<img src="data:image/gif;base64,AAAA"/>');
      expect(ssrTemplateOut).toContain('<colgroup><col/></colgroup>');
      const jsdomExpected = jsdomPurify
        .sanitize(nonEmptyTemplateHtml, { ADD_ATTR: ['target', 'rel'] })
        .replace('/* &lt;3 */', '/* <3 */')
        .replace('<textarea>\ndouble-entity-lf</textarea>', '<textarea>double-entity-lf</textarea>')
        .replace(
          '<img src="data:image/gif;base64,AAAA">',
          '<img src="data:image/gif;base64,AAAA"/>',
        )
        .replace('<col>', '<col/>');
      expect(ssrTemplateOut).toBe(`<div class="x-markdown">${jsdomExpected}</div>`);
    } finally {
      (DOMPurify as unknown as { sanitize: typeof originalSanitize }).sanitize = originalSanitize;
    }
  });
});
