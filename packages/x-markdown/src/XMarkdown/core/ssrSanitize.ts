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
  'form',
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
  'textarea',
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

const SVG_FILTER_TAGS = [
  'feblend',
  'fecolormatrix',
  'fecomponenttransfer',
  'fecomposite',
  'feconvolvematrix',
  'fediffuselighting',
  'fedisplacementmap',
  'fedistantlight',
  'fedropshadow',
  'feflood',
  'fefunca',
  'fefuncb',
  'fefuncg',
  'fefuncr',
  'fegaussianblur',
  'feimage',
  'femerge',
  'femergenode',
  'femorphology',
  'feoffset',
  'fepointlight',
  'fespecularlighting',
  'fespotlight',
  'fetile',
  'feturbulence',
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

const DEFAULT_FORBID_CONTENTS = [
  'annotation-xml',
  'audio',
  'colgroup',
  'desc',
  'foreignobject',
  'head',
  'iframe',
  'math',
  'mi',
  'mn',
  'mo',
  'ms',
  'mtext',
  'noembed',
  'noframes',
  'noscript',
  'plaintext',
  'svg',
  'template',
  'thead',
  'title',
  'video',
  'xmp',
];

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
  ['feblend', 'feBlend'],
  ['fecolormatrix', 'feColorMatrix'],
  ['fecomponenttransfer', 'feComponentTransfer'],
  ['fecomposite', 'feComposite'],
  ['feconvolvematrix', 'feConvolveMatrix'],
  ['fediffuselighting', 'feDiffuseLighting'],
  ['fedisplacementmap', 'feDisplacementMap'],
  ['fedistantlight', 'feDistantLight'],
  ['fedropshadow', 'feDropShadow'],
  ['feflood', 'feFlood'],
  ['fefunca', 'feFuncA'],
  ['fefuncb', 'feFuncB'],
  ['fefuncg', 'feFuncG'],
  ['fefuncr', 'feFuncR'],
  ['fegaussianblur', 'feGaussianBlur'],
  ['feimage', 'feImage'],
  ['femerge', 'feMerge'],
  ['femergenode', 'feMergeNode'],
  ['femorphology', 'feMorphology'],
  ['feoffset', 'feOffset'],
  ['fepointlight', 'fePointLight'],
  ['fespecularlighting', 'feSpecularLighting'],
  ['fespotlight', 'feSpotLight'],
  ['fetile', 'feTile'],
  ['feturbulence', 'feTurbulence'],
  ['foreignobject', 'foreignObject'],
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

const HTML_TAG_SET = new Set(HTML_TAGS);
const ALL_SVG_TAG_SET = new Set([
  ...SVG_TAGS,
  ...SVG_FILTER_TAGS,
  'a',
  'animate',
  'color-profile',
  'cursor',
  'discard',
  'font',
  'font-face',
  'font-face-format',
  'font-face-name',
  'font-face-src',
  'font-face-uri',
  'foreignobject',
  'hatch',
  'hatchpath',
  'mesh',
  'meshgradient',
  'meshpatch',
  'meshrow',
  'missing-glyph',
  'set',
  'solidcolor',
  'title',
  'unknown',
  'use',
]);
const ALL_MATHML_TAG_SET = new Set([
  ...MATHML_TAGS,
  'annotation',
  'annotation-xml',
  'maction',
  'maligngroup',
  'malignmark',
  'mlongdiv',
  'mscarries',
  'mscarry',
  'msgroup',
  'msline',
  'msrow',
  'mstack',
  'none',
  'semantics',
]);
const SVG_ONLY_DEFAULT_TAGS = new Set(
  [...ALL_SVG_TAG_SET].filter((t) => t !== 'svg' && !HTML_TAG_SET.has(t)),
);
const MATHML_ONLY_DEFAULT_TAGS = new Set(
  [...ALL_MATHML_TAG_SET].filter((t) => t !== 'math' && !HTML_TAG_SET.has(t)),
);
const HTML_INTEGRATION_POINTS = new Set(['desc', 'foreignobject', 'title']);
const MATHML_TEXT_INTEGRATION_POINTS = new Set(['mi', 'mn', 'mo', 'ms', 'mtext']);

const XML_ATTRS = ['xlink:href', 'xlink:title', 'xml:id', 'xml:space', 'xmlns:xlink'];
const DEFAULT_TAG_SET = new Set([...HTML_TAGS, ...SVG_TAGS, ...SVG_FILTER_TAGS, ...MATHML_TAGS]);
const DEFAULT_ATTR_SET = new Set([...HTML_ATTRS, ...SVG_ATTRS, ...MATHML_ATTRS]);

const CLOBBERED_DOM_NAMES = new Set([
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
  '__proto__',
  'acceptCharset',
  'accessKey',
  'action',
  'activeElement',
  'addEventListener',
  'adoptNode',
  'after',
  'anchors',
  'applets',
  'assignedSlot',
  'attachInternals',
  'attachShadow',
  'attributes',
  'baseURI',
  'before',
  'blur',
  'body',
  'captureEvents',
  'characterSet',
  'charset',
  'checkValidity',
  'childElementCount',
  'childNodes',
  'children',
  'classList',
  'className',
  'clear',
  'click',
  'clientHeight',
  'clientLeft',
  'clientTop',
  'clientWidth',
  'cloneNode',
  'close',
  'closest',
  'compareDocumentPosition',
  'compatMode',
  'constructor',
  'contains',
  'contentType',
  'currentScript',
  'dataset',
  'defaultView',
  'dir',
  'dispatchEvent',
  'doctype',
  'documentElement',
  'documentURI',
  'draggable',
  'elements',
  'embeds',
  'enctype',
  'evaluate',
  'firstChild',
  'firstElementChild',
  'focus',
  'forms',
  'head',
  'hidden',
  'id',
  'images',
  'implementation',
  'importNode',
  'inputEncoding',
  'isConnected',
  'isDefaultNamespace',
  'isEqualNode',
  'isPrototypeOf',
  'isSameNode',
  'lang',
  'lastChild',
  'lastElementChild',
  'lastModified',
  'length',
  'links',
  'localName',
  'location',
  'lookupNamespaceURI',
  'lookupPrefix',
  'matches',
  'method',
  'name',
  'namespaceURI',
  'nextElementSibling',
  'nextSibling',
  'noValidate',
  'nodeName',
  'nodeType',
  'nodeValue',
  'nonce',
  'normalize',
  'offsetHeight',
  'offsetLeft',
  'offsetParent',
  'offsetTop',
  'offsetWidth',
  'open',
  'ownerDocument',
  'parentElement',
  'parentNode',
  'plugins',
  'prefix',
  'prepend',
  'previousElementSibling',
  'previousSibling',
  'propertyIsEnumerable',
  'readyState',
  'referrer',
  'releaseEvents',
  'reportValidity',
  'requestSubmit',
  'reset',
  'role',
  'scrollHeight',
  'scrollLeft',
  'scrollTop',
  'scrollWidth',
  'shadowRoot',
  'slot',
  'style',
  'styleSheets',
  'submit',
  'tabIndex',
  'tagName',
  'target',
  'textContent',
  'title',
  'toLocaleString',
  'toString',
  'toggleAttribute',
  'translate',
  'URL',
  'valueOf',
  'visibilityState',
  'webkitMatchesSelector',
  'write',
  'writeln',
]);

const CLOBBERED_DOM_PREFIX_RE =
  /^(?:on[a-z]|aria[A-Z]|create[A-Z]|get(?:Attribute|ClientRects|BoundingClientRect|Element|RootNode|Selection)|has(?:Attribute|ChildNodes|Focus|OwnProperty)|insert(?:Adjacent|Before)|querySelector|remove(?:Attribute|Child|EventListener)?$|replace(?:Child|Children|With)$|setAttribute|append(?:Child)?$)/;

const isClobberedDomName = (val: string): boolean =>
  CLOBBERED_DOM_NAMES.has(val) || CLOBBERED_DOM_PREFIX_RE.test(val);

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

const DATA_ATTR_RE = /^data-[-\w.\u00B7-\uFFFF]+$/;
const ARIA_ATTR_RE = /^aria-[-\w]+$/;
const SCHEME_RE = /^([a-z][a-z0-9+.-]*):/i;
const SAFE_MEDIA_DATA_RE =
  /^data:(?:image\/(?:bmp|gif|jpe?g|png|tiff|webp|x-icon)|audio\/[-\w.+]+|video\/[-\w.+]+)[;,]/i;
const CSS_URL_RE = /url\s*\(\s*(?:'([^']*)'|"([^"]*)"|([^)]*))\s*\)/gi;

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

type Namespace = 'html' | 'svg' | 'math';

interface ResolvedPolicy {
  allowedTags: Set<string>;
  explicitUserTags: Set<string>;
  forbidContents: Set<string>;
  allowedAttrs: Set<string>;
  forbidAttrs: Set<string>;
  allowDataAttr: boolean;
  allowAriaAttr: boolean;
  keepContent: boolean;
  allowText: boolean;
  sanitizeDom: boolean;
  allowedUriRegexp?: RegExp;
}

const addAll = (target: Set<string>, items: Iterable<string>): void => {
  for (const item of items) {
    target.add(item);
  }
};

const resolveProfileDefaults = (
  profiles: DOMPurifyConfig['USE_PROFILES'],
): { tags: Set<string>; attrs: Set<string> } => {
  if (!profiles || typeof profiles !== 'object') {
    return {
      tags: new Set(DEFAULT_TAG_SET),
      attrs: new Set(DEFAULT_ATTR_SET),
    };
  }
  const tags = new Set<string>();
  const attrs = new Set<string>();
  if (profiles.html) {
    addAll(tags, HTML_TAGS);
    addAll(attrs, HTML_ATTRS);
  }
  if (profiles.svg) {
    addAll(tags, SVG_TAGS);
    addAll(attrs, SVG_ATTRS);
    addAll(attrs, XML_ATTRS);
  }
  if (profiles.svgFilters) {
    addAll(tags, SVG_FILTER_TAGS);
    addAll(attrs, SVG_ATTRS);
    addAll(attrs, XML_ATTRS);
  }
  if (profiles.mathMl) {
    addAll(tags, MATHML_TAGS);
    addAll(attrs, MATHML_ATTRS);
    addAll(attrs, XML_ATTRS);
  }
  return { tags, attrs };
};

const resolvePolicy = (config: DOMPurifyConfig): ResolvedPolicy => {
  const hasCustomAllowedTags = Array.isArray(config.ALLOWED_TAGS);
  const keepContent = config.KEEP_CONTENT !== false;
  const profileDefaults = resolveProfileDefaults(config.USE_PROFILES);

  const baseTags = hasCustomAllowedTags ? toLowerSet(config.ALLOWED_TAGS) : profileDefaults.tags;
  const addTags = toLowerSet(config.ADD_TAGS);
  addAll(baseTags, addTags);

  const explicitUserTags = new Set<string>();
  if (hasCustomAllowedTags) addAll(explicitUserTags, toLowerSet(config.ALLOWED_TAGS));
  addAll(explicitUserTags, addTags);

  const forbidTags = toLowerSet(config.FORBID_TAGS);
  for (const t of forbidTags) {
    baseTags.delete(t);
    explicitUserTags.delete(t);
  }

  const forbidContents = Array.isArray(config.FORBID_CONTENTS)
    ? toLowerSet(config.FORBID_CONTENTS)
    : new Set(DEFAULT_FORBID_CONTENTS);

  const baseAttrs = Array.isArray(config.ALLOWED_ATTR)
    ? toLowerSet(config.ALLOWED_ATTR)
    : profileDefaults.attrs;
  const addAttrs = toLowerSet(config.ADD_ATTR);
  addAll(baseAttrs, addAttrs);
  const forbidAttrs = toLowerSet(config.FORBID_ATTR);
  for (const a of forbidAttrs) {
    baseAttrs.delete(a);
  }

  return {
    allowedTags: baseTags,
    explicitUserTags,
    forbidContents,
    allowedAttrs: baseAttrs,
    forbidAttrs,
    allowDataAttr: config.ALLOW_DATA_ATTR !== false,
    allowAriaAttr: config.ALLOW_ARIA_ATTR !== false,
    keepContent,
    allowText:
      (!hasCustomAllowedTags || keepContent || baseTags.has('#text')) && !forbidTags.has('#text'),
    sanitizeDom: config.SANITIZE_DOM !== false,
    allowedUriRegexp:
      config.ALLOWED_URI_REGEXP instanceof RegExp ? config.ALLOWED_URI_REGEXP : undefined,
  };
};

const isAllowedMediaDataUri = (compact: string, lcTag: string): boolean =>
  MEDIA_DATA_TAGS.has(lcTag) && SAFE_MEDIA_DATA_RE.test(compact);

const isAllowedUriValue = (rawValue: string, lcTag: string, customRe?: RegExp): boolean => {
  const compact = stripWhitespaceAndControl(rawValue);
  if (!compact) return true;
  if (isAllowedMediaDataUri(compact, lcTag)) return true;
  if (customRe) return customRe.test(compact);

  const match = SCHEME_RE.exec(compact);
  if (!match) return true;

  const scheme = match[1].toLowerCase();
  return SAFE_SCHEMES.has(scheme);
};

const isAllowedStyleValue = (rawStyle: string, customRe?: RegExp): boolean => {
  const lower = rawStyle.toLowerCase();
  if (
    lower.indexOf('@import') !== -1 ||
    lower.indexOf('-moz-binding') !== -1 ||
    lower.indexOf('behavior:') !== -1 ||
    /\bexpression\s*\(/i.test(rawStyle)
  ) {
    return false;
  }
  CSS_URL_RE.lastIndex = 0;
  let match = CSS_URL_RE.exec(rawStyle);
  while (match !== null) {
    const innerUrl = match[1] ?? match[2] ?? match[3] ?? '';
    if (!isAllowedUriValue(innerUrl, 'div', customRe)) {
      return false;
    }
    match = CSS_URL_RE.exec(rawStyle);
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

const resolveChildNamespace = (
  parentNs: Namespace,
  parentTag: string,
  lcTag: string,
): Namespace | null => {
  if (parentNs === 'html') {
    if (lcTag === 'svg') return 'svg';
    if (lcTag === 'math') return 'math';
    return 'html';
  }
  if (parentNs === 'svg') {
    if (HTML_INTEGRATION_POINTS.has(parentTag)) {
      if (lcTag === 'svg') return 'svg';
      if (lcTag === 'math') return 'math';
      return 'html';
    }
    return ALL_SVG_TAG_SET.has(lcTag) ? 'svg' : null;
  }
  if (parentTag === 'annotation-xml' || MATHML_TEXT_INTEGRATION_POINTS.has(parentTag)) {
    if (lcTag === 'svg') return 'svg';
    if (lcTag === 'math') return 'math';
    if (ALL_MATHML_TAG_SET.has(lcTag)) return 'math';
    return 'html';
  }
  return ALL_MATHML_TAG_SET.has(lcTag) ? 'math' : null;
};

const sanitizeNodeList = (
  nodes: DOMNode[],
  policy: ResolvedPolicy,
  ns: Namespace,
  parentTag: string,
): DOMNode[] => {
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
    const elemNs = resolveChildNamespace(ns, parentTag, lcTag);

    if (elemNs === null) {
      continue;
    }

    if (
      elemNs === 'html' &&
      !policy.explicitUserTags.has(lcTag) &&
      (SVG_ONLY_DEFAULT_TAGS.has(lcTag) || MATHML_ONLY_DEFAULT_TAGS.has(lcTag))
    ) {
      continue;
    }

    if (!policy.allowedTags.has(lcTag)) {
      if (policy.keepContent && !policy.forbidContents.has(lcTag)) {
        const unwrapped = sanitizeNodeList(el.children as DOMNode[], policy, elemNs, lcTag);
        for (let j = 0; j < unwrapped.length; j++) {
          pushNode(result, unwrapped[j]);
        }
      }
      continue;
    }

    const canonicalTag = elemNs === 'svg' ? (SVG_CAMEL_TAGS.get(lcTag) ?? lcTag) : lcTag;

    const cleanAttribs: Record<string, string> = {};
    const rawAttribs = el.attribs || {};
    const attrNames = Object.keys(rawAttribs);

    for (let k = 0; k < attrNames.length; k++) {
      const rawName = attrNames[k];
      const lcAttr = rawName.toLowerCase();
      if (lcAttr.indexOf('on') === 0 || policy.forbidAttrs.has(lcAttr)) {
        continue;
      }

      const value = rawAttribs[rawName];
      if (
        policy.sanitizeDom &&
        (lcAttr === 'id' || lcAttr === 'name') &&
        isClobberedDomName(value)
      ) {
        continue;
      }

      const isAllowed =
        policy.allowedAttrs.has(lcAttr) ||
        (policy.allowDataAttr && DATA_ATTR_RE.test(lcAttr)) ||
        (policy.allowAriaAttr && ARIA_ATTR_RE.test(lcAttr));
      if (!isAllowed) continue;

      if (lcAttr === 'style') {
        if (!isAllowedStyleValue(value, policy.allowedUriRegexp)) continue;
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

      const outAttrName = elemNs === 'svg' ? (SVG_CAMEL_ATTRS.get(lcAttr) ?? lcAttr) : lcAttr;
      cleanAttribs[outAttrName] = value;
    }

    const rawChildren = VOID_TAGS.has(lcTag)
      ? []
      : sanitizeNodeList((el.children || []) as DOMNode[], policy, elemNs, lcTag);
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
  return linkSiblings(sanitizeNodeList(parsed, policy, 'html', 'template'), null);
};
