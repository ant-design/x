import type { Config as DOMPurifyConfig } from 'dompurify';
import DOMPurify from 'dompurify';
import type { DOMNode, Element } from 'html-react-parser';
import parseHtml, { domToReact } from 'html-react-parser';
import React, { ReactNode } from 'react';
import AnimationText from '../AnimationText';
import type { ComponentProps, StreamingOption, XMarkdownProps } from '../interface';
import { detectUnclosedComponentTags, getTagInstanceId } from './detectUnclosedComponentTags';
import { sanitizeHtmlToDomForSSR } from './ssrSanitize';

interface RendererOptions {
  components?: XMarkdownProps['components'];
  componentsProps?: XMarkdownProps['componentsProps'];
  dompurifyConfig?: DOMPurifyConfig;
  /** Already resolved: XMarkdown expands the boolean form before constructing the renderer */
  streaming?: StreamingOption;
}

/**
 * Fix for DOMPurify 3.x in environments (e.g., happy-dom) where the cached
 * Node.prototype getters return incorrect values for elements created in a
 * different document context (the template content owner document).
 *
 * DOMPurify 3.x caches property getters from Node.prototype at module
 * initialization time:
 *   const getNodeName = lookupGetter(Node.prototype, 'nodeName');
 *   const getNodeValue = lookupGetter(Node.prototype, 'nodeValue');
 *
 * In happy-dom, calling these cached getters on elements from the template
 * content owner document returns empty string / null respectively, while
 * direct property access returns the correct value. This causes DOMPurify
 * to compute empty tagNames and strip nearly all elements from the output.
 *
 * The fix patches Node.prototype.nodeName and Node.prototype.nodeValue with
 * safe fallbacks that use direct property access when the cached getter
 * returns a falsy value. Then a fresh DOMPurify instance is created that
 * picks up the patched getters.
 *
 * This is idempotent — calling it multiple times has no additional effect.
 */
let patchedDOMPurify: typeof DOMPurify | null = null;

function createPatchedDOMPurify(): typeof DOMPurify {
  if (patchedDOMPurify) return patchedDOMPurify;

  if (typeof window !== 'undefined' && typeof Node !== 'undefined') {
    // Detect if the Node.prototype.nodeName getter is broken for template
    // content elements (the happy-dom bug).
    try {
      const template = document.createElement('template');
      template.innerHTML = '<test-detect></test-detect>';
      const testEl = template.content.firstChild;
      if (testEl) {
        const nodeNameGetter = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeName')?.get;
        const nodeValueGetter = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeValue')?.get;

        // If the cached getter returns empty/falsy for an element that has
        // a valid nodeName via direct access, we need to patch.
        const needsNodeNamePatch =
          nodeNameGetter && testEl.nodeName && !nodeNameGetter.call(testEl);

        if (needsNodeNamePatch) {
          const originalNodeNameGet = nodeNameGetter;
          Object.defineProperty(Node.prototype, 'nodeName', {
            get: function (this: Node) {
              const value = originalNodeNameGet!.call(this);
              if (value) return value;
              // Fallback: for Element nodes, use tagName directly
              if (this.nodeType === 1 && 'tagName' in this) {
                return (this as unknown as { tagName: string }).tagName;
              }
              // Fallback: standard nodeName values for other node types
              switch (this.nodeType) {
                case 3:
                  return '#text';
                case 4:
                  return '#cdata-section';
                case 7:
                  return '#processing-instruction';
                case 8:
                  return '#comment';
                case 9:
                  return '#document';
                case 11:
                  return '#document-fragment';
              }
              return value;
            },
            configurable: true,
            enumerable: true,
          });
        }

        // Check if nodeValue getter is also broken for text nodes
        const needsNodeValuePatch =
          nodeValueGetter &&
          (() => {
            template.innerHTML = '<div>test</div>';
            const textNode = template.content.firstChild?.firstChild;
            if (!textNode) return false;
            const viaGetter = nodeValueGetter.call(textNode);
            const viaDirect = textNode.nodeValue;
            // getter returns null/undefined but direct access returns the value
            return viaDirect != null && viaGetter == null;
          })();

        if (needsNodeValuePatch) {
          const originalNodeValueGet = nodeValueGetter;
          Object.defineProperty(Node.prototype, 'nodeValue', {
            get: function (this: Node) {
              const value = originalNodeValueGet!.call(this);
              if (value !== null && value !== undefined) return value;
              // For CharacterData nodes (text, comment, CDATA), fall back to
              // the .data property which stores the text content in happy-dom.
              if (
                (this.nodeType === 3 || this.nodeType === 4 || this.nodeType === 8) &&
                'data' in this
              ) {
                return (this as CharacterData).data;
              }
              return value;
            },
            configurable: true,
            enumerable: true,
          });
        }

        if (needsNodeNamePatch || needsNodeValuePatch) {
          // Create a fresh DOMPurify instance that will re-read (and cache)
          // the patched getters from Node.prototype.
          patchedDOMPurify = DOMPurify(window);
          return patchedDOMPurify;
        }
      }
    } catch {
      // If detection fails (e.g., in SSR), fall through to default DOMPurify
    }
  }

  // No patching needed — use the default exported instance
  patchedDOMPurify = DOMPurify;
  return patchedDOMPurify;
}

class Renderer {
  private readonly options: RendererOptions;
  private readonly cachedPurifyConfig: DOMPurifyConfig;
  private readonly customComponentNames: string[];
  public readonly canFastRender: boolean;
  private static readonly NON_WHITESPACE_REGEX = /[^\r\n\s]+/;
  private static readonly EMPTY_UNCLOSED_SET = new Set<string>();

  constructor(options: RendererOptions) {
    this.options = options;
    this.customComponentNames = Object.keys(this.options.components ?? {});
    this.cachedPurifyConfig = this.configureDOMPurify();
    this.canFastRender = !options.streaming?.enableAnimation;
  }

  public getComponents(): XMarkdownProps['components'] {
    return this.options.components;
  }

  public getComponentsProps(): XMarkdownProps['componentsProps'] {
    return this.options.componentsProps;
  }

  public getUserDompurifyConfig(): DOMPurifyConfig | undefined {
    return this.options.dompurifyConfig;
  }

  private detectUnclosedTags(htmlString: string): Set<string> {
    if (this.customComponentNames.length === 0 || !htmlString.includes('<')) {
      return Renderer.EMPTY_UNCLOSED_SET;
    }
    return detectUnclosedComponentTags(htmlString, this.customComponentNames);
  }

  /**
   * Configure DOMPurify to preserve components and target attributes, filter everything else
   */
  private configureDOMPurify(): DOMPurifyConfig {
    const customComponents = Object.keys(this.options.components || {});
    const userConfig = this.options.dompurifyConfig || {};

    const allowedTags = Array.isArray(userConfig.ADD_TAGS) ? userConfig.ADD_TAGS : [];
    const addAttr = Array.isArray(userConfig.ADD_ATTR) ? userConfig.ADD_ATTR : [];

    return {
      ...userConfig,
      ADD_TAGS: Array.from(new Set([...customComponents, ...allowedTags])),
      ADD_ATTR: Array.from(new Set(['target', 'rel', ...addAttr])),
    };
  }

  private createReplaceElement(
    unclosedTags: Set<string> | undefined,
    cidRef: { current: number; tagIndexes: Record<string, number> },
  ) {
    const { enableAnimation, animationConfig, animateInsideComponents } =
      this.options.streaming || {};
    return (domNode: DOMNode) => {
      // The tail is the one node that comes and goes between renders. Giving
      // it a fixed key instead of a slot in the running counter keeps every
      // later key stable, so nothing remounts when the stream ends.
      const isTail = 'name' in domNode && (domNode as Element).name === 'xmd-tail';
      const key = isTail ? 'x-markdown-tail' : `x-markdown-component-${cidRef.current++}`;

      // Check if it's a text node with data
      const isValidTextNode =
        domNode.type === 'text' && domNode.data && Renderer.NON_WHITESPACE_REGEX.test(domNode.data);

      // Text inside custom components keeps its string form unless the user opts in with
      // `animateInsideComponents`. A custom `code` component never gets wrapped text: code
      // renderers such as CodeHighlighter and Mermaid need the raw source string.
      const parentTagName = (domNode.parent as Element)?.name;
      const isParentCustomComponent = parentTagName && this.options.components?.[parentTagName];
      const animateInParent =
        !isParentCustomComponent || (animateInsideComponents && parentTagName !== 'code');
      const shouldReplaceText = enableAnimation && isValidTextNode && animateInParent;
      if (shouldReplaceText) {
        return React.createElement(AnimationText, { text: domNode.data, key, animationConfig });
      }

      if (!('name' in domNode)) return;

      const { name, attribs, children } = domNode as Element;
      const renderElement = this.options.components?.[name];
      if (renderElement) {
        cidRef.tagIndexes[name] = (cidRef.tagIndexes[name] ?? 0) + 1;
        const streamStatus = unclosedTags?.has(getTagInstanceId(name, cidRef.tagIndexes[name]))
          ? 'loading'
          : 'done';
        const props: ComponentProps = {
          ...attribs,
          ...(attribs.disabled !== undefined && { disabled: true }),
          ...(attribs.checked !== undefined && { checked: true }),
          ...this.options.componentsProps?.[name],
          // Internally computed props are applied last so that neither parsed HTML
          // attributes nor componentsProps can shadow them.
          domNode,
          streamStatus,
          key,
        };

        // Handle class and className merging
        const classes = [props.className, props.classname, props.class]
          .filter(Boolean)
          .join(' ')
          .trim();
        props.className = classes || '';

        if (name === 'code') {
          const { 'data-block': block = 'false', 'data-state': codeStreamStatus = 'done' } =
            attribs || {};
          props.block = block === 'true';
          props.streamStatus = codeStreamStatus === 'loading' ? 'loading' : 'done';
          const langFromData = attribs?.['data-lang'];
          const langFromClass =
            attribs?.class?.match(/(?:^|\s)language-([^\s]+)/)?.[1] ??
            attribs?.class?.match(/(?:^|\s)lang-([^\s]+)/)?.[1];
          const lang = langFromData || langFromClass;
          if (lang) {
            props.lang = lang;
          } else {
            // No language metadata: inline code and unlabeled fences must not inherit a
            // `lang` from the HTML attributes or componentsProps.
            delete props.lang;
          }
        }

        if (children) {
          props.children = this.processChildren(children as DOMNode[], unclosedTags, cidRef);
        }

        return React.createElement(renderElement, props);
      }
    };
  }

  private processChildren(
    children: DOMNode[],
    unclosedTags: Set<string> | undefined,
    cidRef: { current: number; tagIndexes: Record<string, number> },
  ): ReactNode {
    return domToReact(children as DOMNode[], {
      replace: this.createReplaceElement(unclosedTags, cidRef),
    });
  }

  public processHtml(htmlString: string): React.ReactNode {
    const unclosedTags = this.detectUnclosedTags(htmlString);
    const cidRef = { current: 0, tagIndexes: {} };
    const purifyConfig = this.cachedPurifyConfig;
    const replace = this.createReplaceElement(unclosedTags, cidRef);

    // SSR / no DOM: DOMPurify requires a browser DOM, so fall back to pure-JS
    // AST allowlist sanitization over html-react-parser's DOM nodes.
    if (typeof DOMPurify.sanitize !== 'function') {
      const cleanNodes = sanitizeHtmlToDomForSSR(htmlString, purifyConfig);
      return domToReact(cleanNodes, { replace });
    }

    // Get a DOMPurify instance that works correctly in environments where
    // Node.prototype getters are broken for template content elements.
    const purify = createPatchedDOMPurify();

    // Use DOMPurify to clean HTML while preserving custom components and target attributes
    const cleanHtml = purify.sanitize(htmlString, purifyConfig);

    return parseHtml(cleanHtml, { replace });
  }

  public sanitizeAndRender(htmlString: string): { cleanHtml: string; node: React.ReactNode } {
    const unclosedTags = this.detectUnclosedTags(htmlString);
    const cidRef = { current: 0, tagIndexes: {} };
    const purifyConfig = this.cachedPurifyConfig;
    const replace = this.createReplaceElement(unclosedTags, cidRef);

    if (typeof DOMPurify.sanitize !== 'function') {
      const cleanNodes = sanitizeHtmlToDomForSSR(htmlString, purifyConfig);
      return { cleanHtml: htmlString, node: domToReact(cleanNodes, { replace }) };
    }

    const purify = createPatchedDOMPurify();
    const cleanHtml = purify.sanitize(htmlString, purifyConfig);
    return { cleanHtml, node: parseHtml(cleanHtml, { replace }) };
  }

  public renderSanitizedHtml(cleanHtml: string): React.ReactNode {
    if (!cleanHtml) return null;
    const cidRef = { current: 0, tagIndexes: {} };
    const replace = this.createReplaceElement(Renderer.EMPTY_UNCLOSED_SET, cidRef);

    if (typeof DOMPurify.sanitize !== 'function') {
      const cleanNodes = sanitizeHtmlToDomForSSR(cleanHtml, this.cachedPurifyConfig);
      return domToReact(cleanNodes, { replace });
    }

    return parseHtml(cleanHtml, { replace });
  }

  public render(html: string): ReactNode | null {
    return this.processHtml(html);
  }
}

export default Renderer;
