import type { Config as DOMPurifyConfig } from 'dompurify';
import type { DOMNode } from 'html-react-parser';
import { Element, htmlToDOM, Text } from 'html-react-parser';

const HTML_TAGS = [
  'a',
  'abbr',
  'acronym',
  'address',
  'area',
  'article',
  'aside',
  'audio',
  'b',
  'bdi',
  'bdo',
  'big',
  'blockquote',
  'br',
  'button',
  'canvas',
  'caption',
  'center',
  'cite',
  'code',
  'col',
  'colgroup',
  'data',
  'datalist',
  'dd',
  'del',
  'details',
  'dfn',
  'dialog',
  'dir',
  'div',
  'dl',
  'dt',
  'em',
  'fieldset',
  'figcaption',
  'figure',
  'font',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hgroup',
  'hr',
  'i',
  'img',
  'input',
  'ins',
  'kbd',
  'label',
  'legend',
  'li',
  'main',
  'map',
  'mark',
  'marquee',
  'menu',
  'meter',
  'nav',
  'nobr',
  'ol',
  'optgroup',
  'option',
  'output',
  'p',
  'picture',
  'pre',
  'progress',
  'q',
  'rp',
  'rt',
  'ruby',
  's',
  'samp',
  'search',
  'section',
  'select',
  'small',
  'source',
  'span',
  'strike',
  'strong',
  'sub',
  'summary',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'time',
  'tr',
  'track',
  'tt',
  'u',
  'ul',
  'var',
  'video',
  'wbr',
];

const SVG_TAGS = [
  'svg',
  'altglyph',
  'altglyphdef',
  'altglyphitem',
  'animatecolor',
  'animatemotion',
  'animatetransform',
  'circle',
  'clippath',
  'defs',
  'desc',
  'ellipse',
  'filter',
  'g',
  'glyph',
  'glyphref',
  'hkern',
  'image',
  'line',
  'lineargradient',
  'marker',
  'mask',
  'metadata',
  'mpath',
  'path',
  'pattern',
  'polygon',
  'polyline',
  'radialgradient',
  'rect',
  'stop',
  'switch',
  'symbol',
  'text',
  'textpath',
  'tref',
  'tspan',
  'view',
  'vkern',
];

const MATHML_TAGS = [
  'math',
  'menclose',
  'merror',
  'mfenced',
  'mfrac',
  'mglyph',
  'mi',
  'mlabeledtr',
  'mmultiscripts',
  'mn',
  'mo',
  'mover',
  'mpadded',
  'mphantom',
  'mprescripts',
  'mroot',
  'mrow',
  'ms',
  'mspace',
  'msqrt',
  'mstyle',
  'msub',
  'msubsup',
  'msup',
  'mtable',
  'mtd',
  'mtext',
  'mtr',
  'munder',
  'munderover',
];

const UNWRAP_ONLY_TAGS = new Set([
  ...HTML_TAGS,
  'semantics',
  'annotation',
  'blink',
  'content',
  'decorator',
  'element',
  'menuitem',
  'shadow',
  'slot',
  'spacer',
]);

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'keygen',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const HTML_ATTRS = [
  'accept',
  'action',
  'align',
  'alt',
  'autocapitalize',
  'autocomplete',
  'autopictureinpicture',
  'autoplay',
  'background',
  'bgcolor',
  'border',
  'capture',
  'cellpadding',
  'cellspacing',
  'checked',
  'cite',
  'class',
  'clear',
  'color',
  'cols',
  'colspan',
  'controls',
  'controlslist',
  'coords',
  'crossorigin',
  'datetime',
  'decoding',
  'default',
  'dir',
  'disabled',
  'disablepictureinpicture',
  'disableremoteplayback',
  'download',
  'draggable',
  'enctype',
  'enterkeyhint',
  'exportparts',
  'face',
  'for',
  'headers',
  'height',
  'hidden',
  'high',
  'href',
  'hreflang',
  'id',
  'inert',
  'inputmode',
  'integrity',
  'ismap',
  'kind',
  'label',
  'lang',
  'list',
  'loading',
  'loop',
  'low',
  'max',
  'maxlength',
  'media',
  'method',
  'min',
  'minlength',
  'multiple',
  'muted',
  'name',
  'nonce',
  'noshade',
  'novalidate',
  'nowrap',
  'open',
  'optimum',
  'part',
  'pattern',
  'placeholder',
  'playsinline',
  'popover',
  'poster',
  'preload',
  'pubdate',
  'radiogroup',
  'readonly',
  'rel',
  'required',
  'rev',
  'reversed',
  'role',
  'rows',
  'rowspan',
  'scope',
  'selected',
  'shape',
  'size',
  'sizes',
  'slot',
  'span',
  'spellcheck',
  'src',
  'srclang',
  'srcset',
  'start',
  'step',
  'style',
  'summary',
  'tabindex',
  'title',
  'translate',
  'type',
  'usemap',
  'valign',
  'value',
  'width',
  'wrap',
  'xmlns',
];

const SVG_ATTRS = [
  'accent-height',
  'accumulate',
  'additive',
  'alignment-baseline',
  'amplitude',
  'ascent',
  'attributename',
  'attributetype',
  'azimuth',
  'basefrequency',
  'baseline-shift',
  'begin',
  'bias',
  'by',
  'clip',
  'clip-path',
  'clip-rule',
  'clippathunits',
  'color-interpolation',
  'color-interpolation-filters',
  'color-profile',
  'color-rendering',
  'cx',
  'cy',
  'd',
  'diffuseconstant',
  'direction',
  'display',
  'divisor',
  'dur',
  'dx',
  'dy',
  'edgemode',
  'elevation',
  'end',
  'exponent',
  'fill',
  'fill-opacity',
  'fill-rule',
  'filter',
  'filterunits',
  'flood-color',
  'flood-opacity',
  'font-family',
  'font-size',
  'font-size-adjust',
  'font-stretch',
  'font-style',
  'font-variant',
  'font-weight',
  'fx',
  'fy',
  'g1',
  'g2',
  'glyph-name',
  'glyphref',
  'gradienttransform',
  'gradientunits',
  'image-rendering',
  'in',
  'in2',
  'intercept',
  'k',
  'k1',
  'k2',
  'k3',
  'k4',
  'kernelmatrix',
  'kernelunitlength',
  'kerning',
  'keypoints',
  'keysplines',
  'keytimes',
  'lengthadjust',
  'letter-spacing',
  'lighting-color',
  'local',
  'marker-end',
  'marker-mid',
  'marker-start',
  'markerheight',
  'markerunits',
  'markerwidth',
  'mask',
  'mask-type',
  'maskcontentunits',
  'maskunits',
  'mode',
  'numoctaves',
  'offset',
  'opacity',
  'operator',
  'order',
  'orient',
  'orientation',
  'origin',
  'overflow',
  'paint-order',
  'path',
  'pathlength',
  'patterncontentunits',
  'patterntransform',
  'patternunits',
  'points',
  'preservealpha',
  'preserveaspectratio',
  'primitiveunits',
  'r',
  'radius',
  'refx',
  'refy',
  'repeatcount',
  'repeatdur',
  'restart',
  'result',
  'rotate',
  'rx',
  'ry',
  'scale',
  'seed',
  'shape-rendering',
  'slope',
  'specularconstant',
  'specularexponent',
  'spreadmethod',
  'startoffset',
  'stddeviation',
  'stitchtiles',
  'stop-color',
  'stop-opacity',
  'stroke',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'stroke-width',
  'surfacescale',
  'systemlanguage',
  'tablevalues',
  'targetx',
  'targety',
  'text-anchor',
  'text-decoration',
  'text-rendering',
  'textlength',
  'transform',
  'transform-origin',
  'u1',
  'u2',
  'unicode',
  'values',
  'version',
  'vert-adv-y',
  'vert-origin-x',
  'vert-origin-y',
  'viewbox',
  'visibility',
  'word-spacing',
  'writing-mode',
  'x',
  'x1',
  'x2',
  'xchannelselector',
  'y',
  'y1',
  'y2',
  'ychannelselector',
  'z',
  'zoomandpan',
];

const MATHML_ATTRS = [
  'accent',
  'accentunder',
  'bevelled',
  'close',
  'columnalign',
  'columnlines',
  'columnspacing',
  'columnspan',
  'denomalign',
  'depth',
  'displaystyle',
  'encoding',
  'fence',
  'frame',
  'largeop',
  'length',
  'linethickness',
  'lquote',
  'lspace',
  'mathbackground',
  'mathcolor',
  'mathsize',
  'mathvariant',
  'maxsize',
  'minsize',
  'movablelimits',
  'notation',
  'numalign',
  'open',
  'rowalign',
  'rowlines',
  'rowspacing',
  'rquote',
  'rspace',
  'scriptlevel',
  'scriptminsize',
  'scriptsizemultiplier',
  'selection',
  'separator',
  'separators',
  'stretchy',
  'subscriptshift',
  'supscriptshift',
  'symmetric',
  'voffset',
  'xlink:href',
  'xlink:title',
  'xml:id',
  'xml:space',
  'xmlns:xlink',
];

const SVG_CAMEL_TAGS = new Map<string, string>([
  ['altglyph', 'altGlyph'],
  ['altglyphdef', 'altGlyphDef'],
  ['altglyphitem', 'altGlyphItem'],
  ['animatecolor', 'animateColor'],
  ['animatemotion', 'animateMotion'],
  ['animatetransform', 'animateTransform'],
  ['clippath', 'clipPath'],
  ['glyphref', 'glyphRef'],
  ['lineargradient', 'linearGradient'],
  ['radialgradient', 'radialGradient'],
  ['textpath', 'textPath'],
]);

const SVG_CAMEL_ATTRS = new Map<string, string>([
  ['attributename', 'attributeName'],
  ['attributetype', 'attributeType'],
  ['basefrequency', 'baseFrequency'],
  ['clippathunits', 'clipPathUnits'],
  ['diffuseconstant', 'diffuseConstant'],
  ['edgemode', 'edgeMode'],
  ['filterunits', 'filterUnits'],
  ['glyphref', 'glyphRef'],
  ['gradienttransform', 'gradientTransform'],
  ['gradientunits', 'gradientUnits'],
  ['kernelmatrix', 'kernelMatrix'],
  ['kernelunitlength', 'kernelUnitLength'],
  ['keypoints', 'keyPoints'],
  ['keysplines', 'keySplines'],
  ['keytimes', 'keyTimes'],
  ['lengthadjust', 'lengthAdjust'],
  ['markerheight', 'markerHeight'],
  ['markerunits', 'markerUnits'],
  ['markerwidth', 'markerWidth'],
  ['maskcontentunits', 'maskContentUnits'],
  ['maskunits', 'maskUnits'],
  ['numoctaves', 'numOctaves'],
  ['pathlength', 'pathLength'],
  ['patterncontentunits', 'patternContentUnits'],
  ['patterntransform', 'patternTransform'],
  ['patternunits', 'patternUnits'],
  ['preservealpha', 'preserveAlpha'],
  ['preserveaspectratio', 'preserveAspectRatio'],
  ['primitiveunits', 'primitiveUnits'],
  ['refx', 'refX'],
  ['refy', 'refY'],
  ['repeatcount', 'repeatCount'],
  ['repeatdur', 'repeatDur'],
  ['specularconstant', 'specularConstant'],
  ['specularexponent', 'specularExponent'],
  ['spreadmethod', 'spreadMethod'],
  ['startoffset', 'startOffset'],
  ['stddeviation', 'stdDeviation'],
  ['stitchtiles', 'stitchTiles'],
  ['surfacescale', 'surfaceScale'],
  ['systemlanguage', 'systemLanguage'],
  ['tablevalues', 'tableValues'],
  ['targetx', 'targetX'],
  ['targety', 'targetY'],
  ['textlength', 'textLength'],
  ['viewbox', 'viewBox'],
  ['xchannelselector', 'xChannelSelector'],
  ['ychannelselector', 'yChannelSelector'],
  ['zoomandpan', 'zoomAndPan'],
]);

const DEFAULT_TAG_SET = new Set([...HTML_TAGS, ...SVG_TAGS, ...MATHML_TAGS]);
const DEFAULT_ATTR_SET = new Set([...HTML_ATTRS, ...SVG_ATTRS, ...MATHML_ATTRS]);

const NON_URI_ATTRS = new Set([
  'alt',
  'class',
  'for',
  'id',
  'label',
  'name',
  'pattern',
  'placeholder',
  'role',
  'style',
  'summary',
  'title',
  'value',
  'xmlns',
]);

const MEDIA_DATA_TAGS = new Set(['audio', 'image', 'img', 'source', 'track', 'video']);
const SAFE_SCHEMES = new Set([
  'cid',
  'ftp',
  'ftps',
  'http',
  'https',
  'mailto',
  'matrix',
  'sms',
  'tel',
  'xmpp',
]);

const SAFE_CSS_FNS = new Set([
  'calc',
  'clamp',
  'color-mix',
  'cubic-bezier',
  'hsl',
  'hsla',
  'linear-gradient',
  'matrix',
  'max',
  'min',
  ' minmax',
  'radial-gradient',
  'repeat',
  'rgb',
  'rgba',
  'rotate',
  'scale',
  'scaleX',
  'scaleY',
  'skew',
  'translate',
  'translate3d',
  'translateX',
  'translateY',
  'var',
]);

const DATA_ATTR_RE = /^data-[-\w.\u00B7-\uFFFF]+$/;
const ARIA_ATTR_RE = /^aria-[-\w]+$/;
const CUSTOM_TAG_RE = /^[a-z][.\w]*(-[.\w]+)+$/i;
const SCHEME_RE = /^([a-z][a-z0-9+.-]*):/i;
const SAFE_MEDIA_DATA_RE =
  /^data:(?:image\/(?:bmp|gif|jpe?g|png|tiff|webp|x-icon)|audio\/|video\/)[;,]/i;

const stripWhitespaceAndControl = (input: string): string => {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0x20 || /\s/.test(input[i])) continue;
    out += input[i];
  }
  return out;
};

const toLowerSet = (list: unknown): Set<string> => {
  const out = new Set<string>();
  if (!Array.isArray(list)) return out;
  for (let i = 0; i < list.length; i++) {
    if (typeof list[i] === 'string') out.add(list[i].toLowerCase());
  }
  return out;
};

interface ResolvedPolicy {
  allowedTags: Set<string>;
  allowedAttrs: Set<string>;
  forbidAttrs: Set<string>;
  allowDataAttr: boolean;
  allowAriaAttr: boolean;
  keepContent: boolean;
  allowText: boolean;
  allowedUriRegexp?: RegExp;
}

const resolvePolicy = (config: DOMPurifyConfig): ResolvedPolicy => {
  const hasCustomAllowedTags = Array.isArray(config.ALLOWED_TAGS);
  const keepContent = config.KEEP_CONTENT !== false;
  const baseTags = hasCustomAllowedTags
    ? toLowerSet(config.ALLOWED_TAGS)
    : new Set(DEFAULT_TAG_SET);
  const addTags = toLowerSet(config.ADD_TAGS);
  for (const t of addTags) {
    baseTags.add(t);
  }
  const forbidTags = toLowerSet(config.FORBID_TAGS);
  for (const t of forbidTags) {
    baseTags.delete(t);
  }

  const baseAttrs = Array.isArray(config.ALLOWED_ATTR)
    ? toLowerSet(config.ALLOWED_ATTR)
    : new Set(DEFAULT_ATTR_SET);
  const addAttrs = toLowerSet(config.ADD_ATTR);
  for (const a of addAttrs) {
    baseAttrs.add(a);
  }
  const forbidAttrs = toLowerSet(config.FORBID_ATTR);
  for (const a of forbidAttrs) {
    baseAttrs.delete(a);
  }

  return {
    allowedTags: baseTags,
    allowedAttrs: baseAttrs,
    forbidAttrs,
    allowDataAttr: config.ALLOW_DATA_ATTR !== false,
    allowAriaAttr: config.ALLOW_ARIA_ATTR !== false,
    keepContent,
    allowText:
      (!hasCustomAllowedTags || keepContent || baseTags.has('#text')) && !forbidTags.has('#text'),
    allowedUriRegexp:
      config.ALLOWED_URI_REGEXP instanceof RegExp ? config.ALLOWED_URI_REGEXP : undefined,
  };
};

const isAllowedUriValue = (rawValue: string, lcTag: string, customRe?: RegExp): boolean => {
  const compact = stripWhitespaceAndControl(rawValue);
  if (!compact) return true;
  if (customRe) return customRe.test(compact);

  const match = SCHEME_RE.exec(compact);
  if (!match) return true;

  const scheme = match[1].toLowerCase();
  if (SAFE_SCHEMES.has(scheme)) return true;
  if (scheme === 'data' && MEDIA_DATA_TAGS.has(lcTag)) {
    return SAFE_MEDIA_DATA_RE.test(compact);
  }
  return false;
};

const isAllowedStyleValue = (rawStyle: string): boolean => {
  const lower = rawStyle.toLowerCase();
  if (lower.includes('@import') || lower.includes('-moz-binding') || lower.includes('behavior:')) {
    return false;
  }
  const fnMatches = rawStyle.match(/([a-zA-Z-]+)\s*\(/g);
  if (!fnMatches) return true;
  for (let i = 0; i < fnMatches.length; i++) {
    const fnName = fnMatches[i].replace(/\s*\($/, '');
    if (!SAFE_CSS_FNS.has(fnName) && !SAFE_CSS_FNS.has(fnName.toLowerCase())) {
      return false;
    }
  }
  return true;
};

const linkSiblings = (nodes: DOMNode[], parent: Element | null): DOMNode[] => {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i] as DOMNode & {
      parent: Element | null;
      prev: DOMNode | null;
      next: DOMNode | null;
    };
    node.parent = parent;
    node.prev = i > 0 ? nodes[i - 1] : null;
    node.next = i + 1 < nodes.length ? nodes[i + 1] : null;
  }
  return nodes;
};

const wrapBareTableRows = (children: DOMNode[], tableEl: Element): DOMNode[] => {
  let hasDirectTr = false;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type === 'tag' && (child as Element).name === 'tr') {
      hasDirectTr = true;
      break;
    }
  }
  if (!hasDirectTr) return linkSiblings(children, tableEl);

  const normalized: DOMNode[] = [];
  let pendingRows: DOMNode[] = [];
  const flushRows = () => {
    if (pendingRows.length === 0) return;
    const tbody = new Element('tbody', {}, pendingRows);
    linkSiblings(pendingRows, tbody);
    normalized.push(tbody);
    pendingRows = [];
  };

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type === 'tag' && (child as Element).name === 'tr') {
      pendingRows.push(child);
    } else if (
      pendingRows.length > 0 &&
      child.type === 'text' &&
      !(child as { data?: string }).data?.trim()
    ) {
      pendingRows.push(child);
    } else {
      flushRows();
      normalized.push(child);
    }
  }
  flushRows();
  return linkSiblings(normalized, tableEl);
};

const pushNode = (list: DOMNode[], node: DOMNode): void => {
  if (node.type === 'text') {
    const textData = (node as Text).data;
    const prev = list.length > 0 ? list[list.length - 1] : null;
    if (prev && prev.type === 'text') {
      list[list.length - 1] = new Text((prev as Text).data + textData);
      return;
    }
    list.push(new Text(textData));
    return;
  }
  list.push(node);
};

const sanitizeNodeList = (nodes: DOMNode[], policy: ResolvedPolicy, inSvg: boolean): DOMNode[] => {
  const result: DOMNode[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type === 'text') {
      if (policy.allowText) pushNode(result, node);
      continue;
    }

    if (node.type !== 'tag') {
      continue;
    }

    const el = node as Element;
    const lcTag = el.name.toLowerCase();
    const nextInSvg = inSvg || lcTag === 'svg';

    if (!policy.allowedTags.has(lcTag)) {
      if (policy.keepContent && (UNWRAP_ONLY_TAGS.has(lcTag) || CUSTOM_TAG_RE.test(lcTag))) {
        const unwrapped = sanitizeNodeList(el.children as DOMNode[], policy, nextInSvg);
        for (let j = 0; j < unwrapped.length; j++) {
          pushNode(result, unwrapped[j]);
        }
      }
      continue;
    }

    const canonicalTag = nextInSvg ? (SVG_CAMEL_TAGS.get(lcTag) ?? lcTag) : lcTag;

    const cleanAttribs: Record<string, string> = {};
    const rawAttribs = el.attribs || {};
    const attrNames = Object.keys(rawAttribs);

    for (let k = 0; k < attrNames.length; k++) {
      const rawName = attrNames[k];
      const lcAttr = rawName.toLowerCase();
      if (lcAttr.indexOf('on') === 0 || policy.forbidAttrs.has(lcAttr)) {
        continue;
      }

      const isAllowed =
        policy.allowedAttrs.has(lcAttr) ||
        (policy.allowDataAttr && DATA_ATTR_RE.test(lcAttr)) ||
        (policy.allowAriaAttr && ARIA_ATTR_RE.test(lcAttr));
      if (!isAllowed) continue;

      const value = rawAttribs[rawName];
      if (lcAttr === 'style') {
        if (!isAllowedStyleValue(value)) continue;
      } else if (lcAttr === 'srcset') {
        const candidates = value.split(',');
        let allSafe = true;
        for (let c = 0; c < candidates.length; c++) {
          const urlPart = candidates[c].trim().split(/\s+/)[0] || '';
          if (!isAllowedUriValue(urlPart, lcTag, policy.allowedUriRegexp)) {
            allSafe = false;
            break;
          }
        }
        if (!allSafe) continue;
      } else if (
        !NON_URI_ATTRS.has(lcAttr) &&
        !DATA_ATTR_RE.test(lcAttr) &&
        !ARIA_ATTR_RE.test(lcAttr) &&
        !isAllowedUriValue(value, lcTag, policy.allowedUriRegexp)
      ) {
        continue;
      }

      const outAttrName = nextInSvg ? (SVG_CAMEL_ATTRS.get(lcAttr) ?? lcAttr) : lcAttr;
      cleanAttribs[outAttrName] = value;
    }

    const rawChildren = VOID_TAGS.has(lcTag)
      ? []
      : sanitizeNodeList((el.children || []) as DOMNode[], policy, nextInSvg);
    const cleanEl = new Element(canonicalTag, cleanAttribs, []);
    cleanEl.children =
      canonicalTag === 'table'
        ? wrapBareTableRows(rawChildren, cleanEl)
        : linkSiblings(rawChildren, cleanEl);
    result.push(cleanEl);
  }

  return result;
};

/**
 * Pure-JS AST sanitizer used during SSR / non-DOM rendering when DOMPurify's
 * browser `sanitize` method is unavailable. Parses HTML with html-react-parser's
 * `htmlToDOM` and enforces an allowlist aligned with DOMPurify so server markup
 * hydrates cleanly against the client's DOMPurify pass.
 */
export const sanitizeHtmlToDomForSSR = (htmlString: string, config: DOMPurifyConfig): DOMNode[] => {
  if (!htmlString) return [];
  const parsed = htmlToDOM(htmlString, { lowerCaseAttributeNames: false }) as DOMNode[];
  const policy = resolvePolicy(config);
  return linkSiblings(sanitizeNodeList(parsed, policy, false), null);
};
