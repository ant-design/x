import type { Config as DOMPurifyConfig } from 'dompurify';
import DOMPurify from 'dompurify';
import type { DOMNode, Element } from 'html-react-parser';
import parseHtml, { domToReact, htmlToDOM } from 'html-react-parser';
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

const VALID_DOMPURIFY_HOOKS = new Set([
  'beforeSanitizeElements',
  'uponSanitizeElement',
  'afterSanitizeElements',
  'beforeSanitizeAttributes',
  'uponSanitizeAttribute',
  'afterSanitizeAttributes',
  'beforeSanitizeShadowDOM',
  'uponSanitizeShadowNode',
  'afterSanitizeShadowDOM',
]);
const activeDomPurifyHooks = new Map<string, Array<(...args: any[]) => void>>();
const purifyFnIds = new WeakMap<(...args: any[]) => unknown, number>();
let nextPurifyFnId = 1;
let domPurifyPolicyEpoch = 0;
let hasGlobalDomPurifyFunctionConfig = false;
let domPurifyHookTrackerInstalled = false;
let patchedDOMPurify: typeof DOMPurify | null = null;

function hasFunctionCallbackInConfig(value: unknown, seen = new Set<unknown>()): boolean {
  if (typeof value === 'function') return true;
  if (!value || typeof value !== 'object' || value instanceof RegExp) return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some((item) => hasFunctionCallbackInConfig(item, seen));
  }
  for (const key of Object.keys(value)) {
    if (hasFunctionCallbackInConfig((value as Record<string, unknown>)[key], seen)) {
      return true;
    }
  }
  return false;
}

function getPurifyFnId(fn: (...args: any[]) => unknown): number {
  let id = purifyFnIds.get(fn);
  if (id === undefined) {
    id = nextPurifyFnId++;
    purifyFnIds.set(fn, id);
  }
  return id;
}

function installDomPurifyHookTracker() {
  if (domPurifyHookTrackerInstalled || typeof DOMPurify?.addHook !== 'function') return;
  domPurifyHookTrackerInstalled = true;

  const origAddHook = DOMPurify.addHook.bind(DOMPurify);
  const origRemoveHook = DOMPurify.removeHook.bind(DOMPurify);
  const origRemoveHooks = DOMPurify.removeHooks.bind(DOMPurify);
  const origRemoveAllHooks = DOMPurify.removeAllHooks.bind(DOMPurify);
  const origSetConfig =
    typeof DOMPurify.setConfig === 'function' ? DOMPurify.setConfig.bind(DOMPurify) : null;
  const origClearConfig =
    typeof DOMPurify.clearConfig === 'function' ? DOMPurify.clearConfig.bind(DOMPurify) : null;

  // Discover any hooks already registered on DOMPurify before XMarkdown was imported
  for (const entryPoint of VALID_DOMPURIFY_HOOKS) {
    const preExisting: Array<(...args: any[]) => void> = [];
    while (true) {
      const popped = (origRemoveHook as any)(entryPoint);
      if (typeof popped !== 'function') break;
      preExisting.push(popped);
    }
    if (preExisting.length > 0) {
      preExisting.reverse();
      for (const fn of preExisting) {
        (origAddHook as any)(entryPoint, fn);
      }
      activeDomPurifyHooks.set(entryPoint, [...preExisting]);
    }
  }

  DOMPurify.addHook = ((entryPoint: any, hookFunction: any) => {
    if (typeof hookFunction === 'function' && VALID_DOMPURIFY_HOOKS.has(entryPoint)) {
      const list = activeDomPurifyHooks.get(entryPoint) ?? [];
      list.push(hookFunction);
      activeDomPurifyHooks.set(entryPoint, list);
      domPurifyPolicyEpoch += 1;
      if (patchedDOMPurify && patchedDOMPurify !== DOMPurify) {
        (patchedDOMPurify as any).addHook(entryPoint, hookFunction);
      }
    }
    return origAddHook(entryPoint, hookFunction);
  }) as typeof DOMPurify.addHook;

  DOMPurify.removeHook = ((entryPoint: any, hookFunction?: any) => {
    if (VALID_DOMPURIFY_HOOKS.has(entryPoint)) {
      const list = activeDomPurifyHooks.get(entryPoint);
      if (list && list.length > 0) {
        if (hookFunction !== undefined) {
          const idx = list.lastIndexOf(hookFunction);
          if (idx !== -1) list.splice(idx, 1);
        } else {
          list.pop();
        }
        if (list.length === 0) activeDomPurifyHooks.delete(entryPoint);
      }
      domPurifyPolicyEpoch += 1;
      if (patchedDOMPurify && patchedDOMPurify !== DOMPurify) {
        (patchedDOMPurify as any).removeHook(entryPoint, hookFunction);
      }
    }
    return origRemoveHook(entryPoint, hookFunction);
  }) as typeof DOMPurify.removeHook;

  DOMPurify.removeHooks = ((entryPoint: any) => {
    if (VALID_DOMPURIFY_HOOKS.has(entryPoint)) {
      activeDomPurifyHooks.delete(entryPoint);
      domPurifyPolicyEpoch += 1;
      if (patchedDOMPurify && patchedDOMPurify !== DOMPurify) {
        (patchedDOMPurify as any).removeHooks(entryPoint);
      }
    }
    return origRemoveHooks(entryPoint);
  }) as typeof DOMPurify.removeHooks;

  DOMPurify.removeAllHooks = (() => {
    activeDomPurifyHooks.clear();
    domPurifyPolicyEpoch += 1;
    if (patchedDOMPurify && patchedDOMPurify !== DOMPurify) {
      patchedDOMPurify.removeAllHooks();
    }
    return origRemoveAllHooks();
  }) as typeof DOMPurify.removeAllHooks;

  if (origSetConfig) {
    DOMPurify.setConfig = ((cfg?: DOMPurifyConfig) => {
      domPurifyPolicyEpoch += 1;
      if (hasFunctionCallbackInConfig(cfg)) {
        hasGlobalDomPurifyFunctionConfig = true;
      }
      if (patchedDOMPurify && patchedDOMPurify !== DOMPurify) {
        patchedDOMPurify.setConfig(cfg);
      }
      return origSetConfig(cfg);
    }) as typeof DOMPurify.setConfig;
  }

  if (origClearConfig) {
    DOMPurify.clearConfig = (() => {
      domPurifyPolicyEpoch += 1;
      hasGlobalDomPurifyFunctionConfig = false;
      if (patchedDOMPurify && patchedDOMPurify !== DOMPurify) {
        patchedDOMPurify.clearConfig();
      }
      return origClearConfig();
    }) as typeof DOMPurify.clearConfig;
  }
}

installDomPurifyHookTracker();

export function hasActiveDomPurifyHooks(): boolean {
  return activeDomPurifyHooks.size > 0;
}

export function hasStatefulDomPurifyCallbacks(cfg?: DOMPurifyConfig): boolean {
  return (
    activeDomPurifyHooks.size > 0 ||
    hasGlobalDomPurifyFunctionConfig ||
    hasFunctionCallbackInConfig(cfg)
  );
}

function createPatchedDOMPurify(): typeof DOMPurify {
  installDomPurifyHookTracker();
  if (patchedDOMPurify) return patchedDOMPurify;

  if (typeof window !== 'undefined' && typeof Node !== 'undefined') {
    try {
      const template = document.createElement('template');
      template.innerHTML = '<test-detect></test-detect>';
      const testEl = template.content.firstChild;
      if (testEl) {
        const nodeNameGetter = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeName')?.get;
        const nodeValueGetter = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeValue')?.get;

        const needsNodeNamePatch =
          nodeNameGetter && testEl.nodeName && !nodeNameGetter.call(testEl);

        if (needsNodeNamePatch) {
          const originalNodeNameGet = nodeNameGetter;
          Object.defineProperty(Node.prototype, 'nodeName', {
            get: function (this: Node) {
              const value = originalNodeNameGet!.call(this);
              if (value) return value;
              if (this.nodeType === 1 && 'tagName' in this) {
                return (this as unknown as { tagName: string }).tagName;
              }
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

        const needsNodeValuePatch =
          nodeValueGetter &&
          (() => {
            template.innerHTML = '<div>test</div>';
            const textNode = template.content.firstChild?.firstChild;
            if (!textNode) return false;
            const viaGetter = nodeValueGetter.call(textNode);
            const viaDirect = textNode.nodeValue;
            return viaDirect != null && viaGetter == null;
          })();

        if (needsNodeValuePatch) {
          const originalNodeValueGet = nodeValueGetter;
          Object.defineProperty(Node.prototype, 'nodeValue', {
            get: function (this: Node) {
              const value = originalNodeValueGet!.call(this);
              if (value !== null && value !== undefined) return value;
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
          const instance = DOMPurify(window);
          for (const [entryPoint, fns] of activeDomPurifyHooks.entries()) {
            for (const fn of fns) {
              instance.addHook(entryPoint as any, fn as any);
            }
          }
          patchedDOMPurify = instance;
          return patchedDOMPurify;
        }
      }
    } catch {
      // Fall through to default DOMPurify in non-DOM/SSR environments
    }
  }

  patchedDOMPurify = DOMPurify;
  return patchedDOMPurify;
}

class Renderer {
  private readonly options: RendererOptions;
  private static readonly NON_WHITESPACE_REGEX = /[^\r\n\s]+/;
  private static readonly EMPTY_UNCLOSED_SET = new Set<string>();

  constructor(options: RendererOptions) {
    this.options = options;
  }

  public getUserComponentNames(): string[] {
    return Object.keys(this.options.components ?? {}).filter((name) => name !== 'xmd-tail');
  }

  public hasUserComponents(): boolean {
    const comps = this.options.components;
    if (!comps) return false;
    for (const key of Object.keys(comps)) {
      if (key !== 'xmd-tail') return true;
    }
    return false;
  }

  public hasStatefulPurifyCallbacks(): boolean {
    return hasStatefulDomPurifyCallbacks(this.options.dompurifyConfig);
  }

  public canCachePureNativeSlots(): boolean {
    return (
      !this.hasUserComponents() &&
      !this.options.streaming?.enableAnimation &&
      !this.options.dompurifyConfig?.WHOLE_DOCUMENT &&
      !this.hasStatefulPurifyCallbacks()
    );
  }

  public getPurifySignature(): string {
    const cfg = this.options.dompurifyConfig;
    const base = `${domPurifyPolicyEpoch}:${hasActiveDomPurifyHooks() ? '1' : '0'}`;
    if (!cfg) return base;
    try {
      const serialized = JSON.stringify(cfg, (_k, v) => {
        if (typeof v === 'function') return `__fn_${getPurifyFnId(v)}`;
        if (v instanceof RegExp) return v.toString();
        return v;
      });
      return `${base}:${serialized}`;
    } catch {
      return `${base}:${Date.now()}`;
    }
  }

  private detectUnclosedTags(htmlString: string): Set<string> {
    if (typeof htmlString !== 'string' || !htmlString.includes('<')) {
      return Renderer.EMPTY_UNCLOSED_SET;
    }
    const componentNames = Object.keys(this.options.components ?? {});
    if (componentNames.length === 0) {
      return Renderer.EMPTY_UNCLOSED_SET;
    }
    return detectUnclosedComponentTags(htmlString, componentNames);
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

  public parseHtmlToDomNodes(htmlString: string): DOMNode[] {
    if (!htmlString) return [];
    const purifyConfig = this.configureDOMPurify();
    if (typeof DOMPurify.sanitize !== 'function') {
      return sanitizeHtmlToDomForSSR(htmlString, purifyConfig);
    }
    const purify = createPatchedDOMPurify();
    const cleanHtml = purify.sanitize(htmlString, purifyConfig);
    return cleanHtml ? (htmlToDOM(cleanHtml, { lowerCaseAttributeNames: false }) as DOMNode[]) : [];
  }

  public renderPureNativeDomSlot(domNodes: DOMNode[], topLevelOffset: number): ReactNode[] {
    if (domNodes.length === 0) return [];
    const cidRef = { current: 0, tagIndexes: {} };
    const replace = this.createReplaceElement(Renderer.EMPTY_UNCLOSED_SET, cidRef);
    const local = domToReact(domNodes, { replace });
    const arr = Array.isArray(local) ? local : local !== null && local !== undefined ? [local] : [];
    return arr.map((item, idx) =>
      React.isValidElement(item) && item.key !== 'x-markdown-tail'
        ? React.cloneElement(item, { key: String(topLevelOffset + idx) })
        : item,
    );
  }

  public processHtml(htmlString: string): React.ReactNode {
    const unclosedTags = this.detectUnclosedTags(htmlString);
    const cidRef = { current: 0, tagIndexes: {} };
    const purifyConfig = this.configureDOMPurify();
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

  public render(html: string): ReactNode | null {
    return this.processHtml(html);
  }
}

export default Renderer;
