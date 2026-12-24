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
  'blink',
  'blockquote',
  'body',
  'br',
  'button',
  'canvas',
  'caption',
  'center',
  'cite',
  'code',
  'col',
  'colgroup',
  'content',
  'data',
  'datalist',
  'dd',
  'decorator',
  'del',
  'details',
  'dfn',
  'dialog',
  'dir',
  'div',
  'dl',
  'dt',
  'element',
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
  'head',
  'header',
  'hgroup',
  'hr',
  'html',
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
  'menuitem',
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
  'shadow',
  'slot',
  'small',
  'source',
  'spacer',
  'span',
  'strike',
  'strong',
  'style',
  'sub',
  'summary',
  'sup',
  'table',
  'tbody',
  'td',
  'template',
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
  'a',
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
  'enterkeyhint',
  'exportparts',
  'filter',
  'font',
  'g',
  'glyph',
  'glyphref',
  'hkern',
  'image',
  'inputmode',
  'line',
  'lineargradient',
  'marker',
  'mask',
  'metadata',
  'mpath',
  'part',
  'path',
  'pattern',
  'polygon',
  'polyline',
  'radialgradient',
  'rect',
  'stop',
  'style',
  'svg',
  'switch',
  'symbol',
  'text',
  'textpath',
  'title',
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
  'script',
  'style',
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
  'command',
  'commandfor',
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
  'popovertarget',
  'popovertargetaction',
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
  'class',
  'clip',
  'clip-path',
  'clip-rule',
  'clippathunits',
  'color',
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
  'height',
  'href',
  'id',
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
  'lang',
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
  'max',
  'media',
  'method',
  'min',
  'mode',
  'name',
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
  'style',
  'surfacescale',
  'systemlanguage',
  'tabindex',
  'tablevalues',
  'targetx',
  'targety',
  'text-anchor',
  'text-decoration',
  'text-rendering',
  'textlength',
  'transform',
  'transform-origin',
  'type',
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
  'width',
  'word-spacing',
  'wrap',
  'writing-mode',
  'x',
  'x1',
  'x2',
  'xchannelselector',
  'xmlns',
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
  'align',
  'bevelled',
  'close',
  'columnalign',
  'columnlines',
  'columnspacing',
  'columnspan',
  'denomalign',
  'depth',
  'dir',
  'display',
  'displaystyle',
  'encoding',
  'fence',
  'frame',
  'height',
  'href',
  'id',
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
  'rowspan',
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
  'width',
  'xmlns',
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
const COMMON_SVG_AND_HTML_TAGS = new Set(['a', 'font', 'script', 'style', 'title']);
const PRE_BODY_HEAD_TAGS = new Set([
  'base',
  'link',
  'meta',
  'noframes',
  'noscript',
  'script',
  'style',
  'template',
  'title',
]);
const HTML5_SVG_INTEGRATION_POINTS = new Set(['desc', 'foreignobject', 'title']);
const DEFAULT_HTML_INTEGRATION_POINTS = new Set(['annotation-xml']);
const DEFAULT_MATHML_TEXT_INTEGRATION_POINTS = new Set(['mi', 'mn', 'mo', 'ms', 'mtext']);
const PRE_NEWLINE_STRIP_TAGS = new Set(['listing', 'pre', 'textarea']);
const HTML_STYLE_RAW_MARKUP_RE = /<[/\w!]/;
const SVG_STYLE_RAW_MARKUP_RE = /<[a-zA-Z/!?]/;
const MAX_SSR_DOM_DEPTH = 256;
const RESERVED_CUSTOM_ELEMENT_NAMES = new Set([
  'annotation-xml',
  'color-profile',
  'font-face',
  'font-face-format',
  'font-face-name',
  'font-face-src',
  'font-face-uri',
  'missing-glyph',
]);

const XML_ATTRS = ['xlink:href', 'xlink:title', 'xml:id', 'xml:space', 'xmlns:xlink'];
const DEFAULT_TAG_SET = new Set([
  '#text',
  ...HTML_TAGS,
  ...SVG_TAGS,
  ...SVG_FILTER_TAGS,
  ...MATHML_TAGS,
]);
const DEFAULT_ATTR_SET = new Set([...HTML_ATTRS, ...SVG_ATTRS, ...MATHML_ATTRS, ...XML_ATTRS]);

const CLOBBERED_DOM_PROP_LIST = [
  'ATTRIBUTE_NODE',
  'CDATA_SECTION_NODE',
  'COMMENT_NODE',
  'DOCUMENT_FRAGMENT_NODE',
  'DOCUMENT_NODE',
  'DOCUMENT_POSITION_CONTAINED_BY',
  'DOCUMENT_POSITION_CONTAINS',
  'DOCUMENT_POSITION_DISCONNECTED',
  'DOCUMENT_POSITION_FOLLOWING',
  'DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC',
  'DOCUMENT_POSITION_PRECEDING',
  'DOCUMENT_TYPE_NODE',
  'ELEMENT_NODE',
  'ENTITY_NODE',
  'ENTITY_REFERENCE_NODE',
  'NOTATION_NODE',
  'PROCESSING_INSTRUCTION_NODE',
  'TEXT_NODE',
  'URL',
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
  'append',
  'appendChild',
  'applets',
  'ariaAtomic',
  'ariaAutoComplete',
  'ariaBusy',
  'ariaChecked',
  'ariaColCount',
  'ariaColIndex',
  'ariaColIndexText',
  'ariaColSpan',
  'ariaCurrent',
  'ariaDescription',
  'ariaDisabled',
  'ariaExpanded',
  'ariaHasPopup',
  'ariaHidden',
  'ariaInvalid',
  'ariaKeyShortcuts',
  'ariaLabel',
  'ariaLevel',
  'ariaLive',
  'ariaModal',
  'ariaMultiLine',
  'ariaMultiSelectable',
  'ariaOrientation',
  'ariaPlaceholder',
  'ariaPosInSet',
  'ariaPressed',
  'ariaReadOnly',
  'ariaRelevant',
  'ariaRequired',
  'ariaRoleDescription',
  'ariaRowCount',
  'ariaRowIndex',
  'ariaRowIndexText',
  'ariaRowSpan',
  'ariaSelected',
  'ariaSetSize',
  'ariaSort',
  'ariaValueMax',
  'ariaValueMin',
  'ariaValueNow',
  'ariaValueText',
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
  'cookie',
  'createAttribute',
  'createAttributeNS',
  'createCDATASection',
  'createComment',
  'createDocumentFragment',
  'createElement',
  'createElementNS',
  'createEvent',
  'createExpression',
  'createNSResolver',
  'createNodeIterator',
  'createProcessingInstruction',
  'createRange',
  'createTextNode',
  'createTreeWalker',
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
  'getAttribute',
  'getAttributeNS',
  'getAttributeNames',
  'getAttributeNode',
  'getAttributeNodeNS',
  'getBoundingClientRect',
  'getClientRects',
  'getElementById',
  'getElementsByClassName',
  'getElementsByName',
  'getElementsByTagName',
  'getElementsByTagNameNS',
  'getRootNode',
  'getSelection',
  'hasAttribute',
  'hasAttributeNS',
  'hasAttributes',
  'hasChildNodes',
  'hasFocus',
  'hasOwnProperty',
  'head',
  'hidden',
  'id',
  'images',
  'implementation',
  'importNode',
  'innerHTML',
  'inputEncoding',
  'insertAdjacentElement',
  'insertAdjacentHTML',
  'insertAdjacentText',
  'insertBefore',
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
  'outerHTML',
  'ownerDocument',
  'parentElement',
  'parentNode',
  'plugins',
  'prefix',
  'prepend',
  'previousElementSibling',
  'previousSibling',
  'propertyIsEnumerable',
  'querySelector',
  'querySelectorAll',
  'readyState',
  'referrer',
  'releaseEvents',
  'remove',
  'removeAttribute',
  'removeAttributeNS',
  'removeAttributeNode',
  'removeChild',
  'removeEventListener',
  'replaceChild',
  'replaceChildren',
  'replaceWith',
  'reportValidity',
  'requestSubmit',
  'reset',
  'role',
  'scripts',
  'scrollHeight',
  'scrollLeft',
  'scrollTop',
  'scrollWidth',
  'setAttribute',
  'setAttributeNS',
  'setAttributeNode',
  'setAttributeNodeNS',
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
  'valueOf',
  'visibilityState',
  'webkitMatchesSelector',
  'write',
  'writeln',
];

const CLOBBERED_DOM_EVENT_LIST = [
  'abort',
  'auxclick',
  'beforeinput',
  'beforematch',
  'beforetoggle',
  'blur',
  'cancel',
  'canplay',
  'canplaythrough',
  'change',
  'click',
  'close',
  'contextlost',
  'contextmenu',
  'contextrestored',
  'copy',
  'cuechange',
  'cut',
  'dblclick',
  'drag',
  'dragend',
  'dragenter',
  'dragleave',
  'dragover',
  'dragstart',
  'drop',
  'durationchange',
  'emptied',
  'ended',
  'error',
  'focus',
  'formdata',
  'input',
  'invalid',
  'keydown',
  'keypress',
  'keyup',
  'load',
  'loadeddata',
  'loadedmetadata',
  'loadstart',
  'mousedown',
  'mouseenter',
  'mouseleave',
  'mousemove',
  'mouseout',
  'mouseover',
  'mouseup',
  'paste',
  'pause',
  'play',
  'playing',
  'progress',
  'ratechange',
  'readystatechange',
  'reset',
  'resize',
  'scroll',
  'scrollend',
  'securitypolicyviolation',
  'seeked',
  'seeking',
  'select',
  'slotchange',
  'stalled',
  'submit',
  'suspend',
  'timeupdate',
  'toggle',
  'touchcancel',
  'touchend',
  'touchmove',
  'touchstart',
  'visibilitychange',
  'volumechange',
  'waiting',
  'webkitanimationend',
  'webkitanimationiteration',
  'webkitanimationstart',
  'webkittransitionend',
  'wheel',
];

const CLOBBERED_DOM_NAMES = new Set(CLOBBERED_DOM_PROP_LIST);
const CLOBBERED_DOM_EVENTS = new Set(CLOBBERED_DOM_EVENT_LIST);

const isClobberedDomName = (val: string): boolean =>
  CLOBBERED_DOM_NAMES.has(val) ||
  (val.indexOf('on') === 0 && CLOBBERED_DOM_EVENTS.has(val.slice(2)));

const DEFAULT_URI_SAFE_ATTRS = new Set([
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

const DEFAULT_DATA_URI_TAGS = new Set(['audio', 'image', 'img', 'source', 'track', 'video']);
const DATA_URI_ATTRS = new Set(['href', 'src', 'xlink:href']);

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const MATHML_NAMESPACE = 'http://www.w3.org/1998/Math/MathML';
const DEFAULT_ALLOWED_NAMESPACES = [HTML_NAMESPACE, SVG_NAMESPACE, MATHML_NAMESPACE];
const SANITIZE_NAMED_PROPS_PREFIX = 'user-content-';

const MUSTACHE_EXPR_RE = /\{\{[\w\W]*|^[\w\W]*\}\}/g;
const ERB_EXPR_RE = /<%[\w\W]*|^[\w\W]*%>/g;
const TMPLIT_EXPR_RE = /\$\{[\w\W]*/g;
const DATA_ATTR_RE = /^data-[-\w.\u00B7-\uFFFF]+$/;
const ARIA_ATTR_RE = /^aria-[-\w]+$/;
const CUSTOM_ELEMENT_RE = /^[a-z][.\w]*(-[.\w]+)+$/i;
const EXTRA_ATTR_WHITESPACE_RE = /[\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/;
const IS_ALLOWED_URI_RE =
  /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;
const IS_SCRIPT_OR_DATA_RE = /^(?:\w+script|data):/i;
const SAFE_FOR_XML_ATTR_RE =
  /((--!?|])>)|<\/(style|script|title|xmp|textarea|noscript|iframe|noembed|noframes)/i;

const stripAttrWhitespace = (input: string): string => {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0x20 || EXTRA_ATTR_WHITESPACE_RE.test(input[i])) continue;
    out += input[i];
  }
  return out;
};

const scrubTemplateExpressions = (input: string): string =>
  input.replace(MUSTACHE_EXPR_RE, ' ').replace(ERB_EXPR_RE, ' ').replace(TMPLIT_EXPR_RE, ' ');

const cloneRegExp = (re: RegExp): RegExp => new RegExp(re.source, re.flags);

const testRegExp = (re: RegExp, input: string): boolean => {
  re.lastIndex = 0;
  return re.test(input);
};

const toLowerSet = (list: unknown): Set<string> => {
  const out = new Set<string>();
  if (!Array.isArray(list)) return out;
  for (let i = 0; i < list.length; i++) {
    if (typeof list[i] === 'string') out.add(list[i].toLowerCase());
  }
  return out;
};

const recordToTruthyLowerSet = (
  record: Record<string, boolean> | undefined,
  fallback: Set<string>,
): Set<string> => {
  if (!record || typeof record !== 'object') return new Set(fallback);
  const out = new Set<string>();
  const keys = Object.keys(record);
  for (let i = 0; i < keys.length; i++) {
    if (record[keys[i]]) out.add(keys[i].toLowerCase());
  }
  return out;
};

const isBasicCustomElement = (lcTag: string): boolean =>
  !RESERVED_CUSTOM_ELEMENT_NAMES.has(lcTag) && CUSTOM_ELEMENT_RE.test(lcTag);

interface CustomElementPolicy {
  tagNameCheck?: RegExp | ((tagName: string) => boolean);
  attributeNameCheck?: RegExp | ((attributeName: string, tagName?: string) => boolean);
  allowCustomizedBuiltInElements: boolean;
}

interface ResolvedPolicy {
  allowedTags: Set<string>;
  forbidTags: Set<string>;
  forbidContents: Set<string>;
  allowedAttrs: Set<string>;
  forbidAttrs: Set<string>;
  allowedNamespaces: Set<string>;
  rootNamespace: string;
  uriSafeAttrs: Set<string>;
  dataUriTags: Set<string>;
  htmlIntegrationPoints: Set<string>;
  mathmlTextIntegrationPoints: Set<string>;
  allowDataAttr: boolean;
  allowAriaAttr: boolean;
  allowUnknownProtocols: boolean;
  allowSelfCloseInAttr: boolean;
  safeForTemplates: boolean;
  safeForXml: boolean;
  forceBody: boolean;
  wholeDocument: boolean;
  keepContent: boolean;
  allowText: boolean;
  sanitizeDom: boolean;
  sanitizeNamedProps: boolean;
  allowedUriRegexp: RegExp;
  extraTagCheck?: (tagName: string) => boolean;
  extraAttrCheck?: (attributeName: string, tagName: string) => boolean;
  customElementHandling: CustomElementPolicy;
}

const addAll = (target: Set<string>, items: Iterable<string>): void => {
  for (const item of items) {
    target.add(item);
  }
};

const matchesTagCheck = (
  check: CustomElementPolicy['tagNameCheck'],
  tagOrIsValue: string,
): boolean => {
  if (check instanceof RegExp) return testRegExp(check, tagOrIsValue);
  if (typeof check === 'function') return Boolean(check(tagOrIsValue));
  return false;
};

const matchesAttrCheck = (
  check: CustomElementPolicy['attributeNameCheck'],
  lcAttr: string,
  lcTag: string,
): boolean => {
  if (check instanceof RegExp) return testRegExp(check, lcAttr);
  if (typeof check === 'function') return Boolean(check(lcAttr, lcTag));
  return false;
};

const resolvePolicy = (config: DOMPurifyConfig): ResolvedPolicy => {
  const hasOwn = Object.prototype.hasOwnProperty;
  const keepContent = config.KEEP_CONTENT !== false;
  const safeForTemplates = Boolean(config.SAFE_FOR_TEMPLATES);
  const safeForXml = config.SAFE_FOR_XML !== false;
  const allowSelfCloseInAttr = config.ALLOW_SELF_CLOSE_IN_ATTR !== false;
  const allowUnknownProtocols = Boolean(config.ALLOW_UNKNOWN_PROTOCOLS);
  const sanitizeDom = config.SANITIZE_DOM !== false;
  const sanitizeNamedProps = Boolean(config.SANITIZE_NAMED_PROPS);

  const hasCustomAllowedTags =
    hasOwn.call(config, 'ALLOWED_TAGS') && Array.isArray(config.ALLOWED_TAGS);
  let baseTags = hasCustomAllowedTags ? toLowerSet(config.ALLOWED_TAGS) : new Set(DEFAULT_TAG_SET);
  let baseAttrs =
    hasOwn.call(config, 'ALLOWED_ATTR') && Array.isArray(config.ALLOWED_ATTR)
      ? toLowerSet(config.ALLOWED_ATTR)
      : new Set(DEFAULT_ATTR_SET);

  if (hasOwn.call(config, 'USE_PROFILES') && config.USE_PROFILES) {
    baseTags = new Set(['#text']);
    baseAttrs = new Set<string>();
    if (typeof config.USE_PROFILES === 'object') {
      if (config.USE_PROFILES.html === true) {
        addAll(baseTags, HTML_TAGS);
        addAll(baseAttrs, HTML_ATTRS);
      }
      if (config.USE_PROFILES.svg === true) {
        addAll(baseTags, SVG_TAGS);
        addAll(baseAttrs, SVG_ATTRS);
        addAll(baseAttrs, XML_ATTRS);
      }
      if (config.USE_PROFILES.svgFilters === true) {
        addAll(baseTags, SVG_FILTER_TAGS);
        addAll(baseAttrs, SVG_ATTRS);
        addAll(baseAttrs, XML_ATTRS);
      }
      if (config.USE_PROFILES.mathMl === true) {
        addAll(baseTags, MATHML_TAGS);
        addAll(baseAttrs, MATHML_ATTRS);
        addAll(baseAttrs, XML_ATTRS);
      }
    }
  }

  let extraTagCheck: ResolvedPolicy['extraTagCheck'];
  if (hasOwn.call(config, 'ADD_TAGS')) {
    if (typeof config.ADD_TAGS === 'function') {
      extraTagCheck = config.ADD_TAGS;
    } else if (Array.isArray(config.ADD_TAGS)) {
      addAll(baseTags, toLowerSet(config.ADD_TAGS));
    }
  }

  let extraAttrCheck: ResolvedPolicy['extraAttrCheck'];
  if (hasOwn.call(config, 'ADD_ATTR')) {
    if (typeof config.ADD_ATTR === 'function') {
      extraAttrCheck = config.ADD_ATTR;
    } else if (Array.isArray(config.ADD_ATTR)) {
      addAll(baseAttrs, toLowerSet(config.ADD_ATTR));
    }
  }

  const forbidTags =
    hasOwn.call(config, 'FORBID_TAGS') && Array.isArray(config.FORBID_TAGS)
      ? toLowerSet(config.FORBID_TAGS)
      : new Set<string>();
  for (const t of forbidTags) {
    baseTags.delete(t);
  }

  if (keepContent) {
    baseTags.add('#text');
  }
  if (config.WHOLE_DOCUMENT) {
    addAll(baseTags, ['html', 'head', 'body']);
  }
  if (baseTags.has('table')) {
    baseTags.add('tbody');
    forbidTags.delete('tbody');
  }

  const forbidAttrs =
    hasOwn.call(config, 'FORBID_ATTR') && Array.isArray(config.FORBID_ATTR)
      ? toLowerSet(config.FORBID_ATTR)
      : new Set<string>();
  for (const a of forbidAttrs) {
    baseAttrs.delete(a);
  }

  const forbidContents =
    hasOwn.call(config, 'FORBID_CONTENTS') && Array.isArray(config.FORBID_CONTENTS)
      ? toLowerSet(config.FORBID_CONTENTS)
      : new Set(DEFAULT_FORBID_CONTENTS);
  if (hasOwn.call(config, 'ADD_FORBID_CONTENTS') && Array.isArray(config.ADD_FORBID_CONTENTS)) {
    addAll(forbidContents, toLowerSet(config.ADD_FORBID_CONTENTS));
  }

  const allowedNamespaces =
    hasOwn.call(config, 'ALLOWED_NAMESPACES') && Array.isArray(config.ALLOWED_NAMESPACES)
      ? new Set(config.ALLOWED_NAMESPACES.filter((ns): ns is string => typeof ns === 'string'))
      : new Set(DEFAULT_ALLOWED_NAMESPACES);

  const uriSafeAttrs = new Set(DEFAULT_URI_SAFE_ATTRS);
  if (hasOwn.call(config, 'ADD_URI_SAFE_ATTR') && Array.isArray(config.ADD_URI_SAFE_ATTR)) {
    addAll(uriSafeAttrs, toLowerSet(config.ADD_URI_SAFE_ATTR));
  }

  const dataUriTags = new Set(DEFAULT_DATA_URI_TAGS);
  if (hasOwn.call(config, 'ADD_DATA_URI_TAGS') && Array.isArray(config.ADD_DATA_URI_TAGS)) {
    addAll(dataUriTags, toLowerSet(config.ADD_DATA_URI_TAGS));
  }

  const customCfg =
    hasOwn.call(config, 'CUSTOM_ELEMENT_HANDLING') &&
    config.CUSTOM_ELEMENT_HANDLING &&
    typeof config.CUSTOM_ELEMENT_HANDLING === 'object'
      ? config.CUSTOM_ELEMENT_HANDLING
      : undefined;
  const customElementHandling: CustomElementPolicy = {
    tagNameCheck:
      customCfg?.tagNameCheck instanceof RegExp
        ? cloneRegExp(customCfg.tagNameCheck)
        : typeof customCfg?.tagNameCheck === 'function'
          ? customCfg.tagNameCheck
          : undefined,
    attributeNameCheck:
      customCfg?.attributeNameCheck instanceof RegExp
        ? cloneRegExp(customCfg.attributeNameCheck)
        : typeof customCfg?.attributeNameCheck === 'function'
          ? customCfg.attributeNameCheck
          : undefined,
    allowCustomizedBuiltInElements: Boolean(customCfg?.allowCustomizedBuiltInElements),
  };

  return {
    allowedTags: baseTags,
    forbidTags,
    forbidContents,
    allowedAttrs: baseAttrs,
    forbidAttrs,
    allowedNamespaces,
    rootNamespace: typeof config.NAMESPACE === 'string' ? config.NAMESPACE : HTML_NAMESPACE,
    uriSafeAttrs,
    dataUriTags,
    htmlIntegrationPoints: hasOwn.call(config, 'HTML_INTEGRATION_POINTS')
      ? recordToTruthyLowerSet(config.HTML_INTEGRATION_POINTS, DEFAULT_HTML_INTEGRATION_POINTS)
      : new Set(DEFAULT_HTML_INTEGRATION_POINTS),
    mathmlTextIntegrationPoints: hasOwn.call(config, 'MATHML_TEXT_INTEGRATION_POINTS')
      ? recordToTruthyLowerSet(
          config.MATHML_TEXT_INTEGRATION_POINTS,
          DEFAULT_MATHML_TEXT_INTEGRATION_POINTS,
        )
      : new Set(DEFAULT_MATHML_TEXT_INTEGRATION_POINTS),
    allowDataAttr: safeForTemplates ? false : config.ALLOW_DATA_ATTR !== false,
    allowAriaAttr: config.ALLOW_ARIA_ATTR !== false,
    allowUnknownProtocols,
    allowSelfCloseInAttr,
    safeForTemplates,
    safeForXml,
    forceBody: Boolean(config.FORCE_BODY),
    wholeDocument: Boolean(config.WHOLE_DOCUMENT),
    keepContent,
    allowText: baseTags.has('#text') && !forbidTags.has('#text'),
    sanitizeDom,
    sanitizeNamedProps,
    allowedUriRegexp:
      config.ALLOWED_URI_REGEXP instanceof RegExp
        ? cloneRegExp(config.ALLOWED_URI_REGEXP)
        : cloneRegExp(IS_ALLOWED_URI_RE),
    extraTagCheck,
    extraAttrCheck,
    customElementHandling,
  };
};

const isAllowedUriAttrValue = (
  value: string,
  lcTag: string,
  lcAttr: string,
  policy: ResolvedPolicy,
): boolean => {
  const stripped = stripAttrWhitespace(value);
  if (testRegExp(policy.allowedUriRegexp, stripped)) return true;
  if (
    DATA_URI_ATTRS.has(lcAttr) &&
    lcTag !== 'script' &&
    value.indexOf('data:') === 0 &&
    policy.dataUriTags.has(lcTag)
  ) {
    return true;
  }
  if (policy.allowUnknownProtocols && !testRegExp(IS_SCRIPT_OR_DATA_RE, stripped)) {
    return true;
  }
  return !value;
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

const wrapBareTableChildren = (
  children: DOMNode[],
  tableEl: Element,
  policy: ResolvedPolicy,
): DOMNode[] => {
  const allowTbody = policy.allowedTags.has('tbody') && !policy.forbidTags.has('tbody');
  const allowColgroup = policy.allowedTags.has('colgroup') && !policy.forbidTags.has('colgroup');
  let needsWrap = false;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type === 'tag') {
      const name = (child as Element).name;
      if ((name === 'tr' && allowTbody) || (name === 'col' && allowColgroup)) {
        needsWrap = true;
        break;
      }
    }
  }
  if (!needsWrap) return linkSiblings(children, tableEl);

  const normalized: DOMNode[] = [];
  let pendingRows: DOMNode[] = [];
  let pendingCols: DOMNode[] = [];
  const flushRows = () => {
    if (pendingRows.length === 0) return;
    const tbody = new Element('tbody', {}, pendingRows);
    linkSiblings(pendingRows, tbody);
    normalized.push(tbody);
    pendingRows = [];
  };
  const flushCols = () => {
    if (pendingCols.length === 0) return;
    const colgroup = new Element('colgroup', {}, pendingCols);
    linkSiblings(pendingCols, colgroup);
    normalized.push(colgroup);
    pendingCols = [];
  };

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type === 'tag' && (child as Element).name === 'col' && allowColgroup) {
      flushRows();
      pendingCols.push(child);
    } else if (child.type === 'tag' && (child as Element).name === 'tr' && allowTbody) {
      flushCols();
      pendingRows.push(child);
    } else if (
      (pendingRows.length > 0 || pendingCols.length > 0) &&
      child.type === 'text' &&
      !(child as { data?: string }).data?.trim()
    ) {
      if (pendingRows.length > 0) pendingRows.push(child);
      else pendingCols.push(child);
    } else {
      flushCols();
      flushRows();
      normalized.push(child);
    }
  }
  flushCols();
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

const isElementLikeNode = (node: DOMNode): node is Element =>
  node.type === 'tag' || node.type === 'style' || node.type === 'script';

const decodeHtmlEntitiesOnce = (rawText: string): string => {
  if (rawText.indexOf('&') === -1) return rawText;
  const wrapper = htmlToDOM(`<span>${rawText.replace(/</g, '&lt;')}</span>`) as DOMNode[];
  const span = wrapper[0] as Element | undefined;
  const child = span?.children?.[0] as Text | undefined;
  return child && child.type === 'text' ? child.data : rawText;
};

const hasRawMarkupInStyle = (children: DOMNode[], markupRe: RegExp): boolean => {
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (isElementLikeNode(child)) return true;
    if (child.type === 'text' && markupRe.test((child as Text).data)) return true;
  }
  return false;
};

const isDisallowedRawStyle = (
  lcTag: string,
  elemNs: string,
  policy: ResolvedPolicy,
  children: DOMNode[],
): boolean => {
  if (lcTag !== 'style') return false;
  if (elemNs === SVG_NAMESPACE) return hasRawMarkupInStyle(children, SVG_STYLE_RAW_MARKUP_RE);
  return policy.safeForXml && hasRawMarkupInStyle(children, HTML_STYLE_RAW_MARKUP_RE);
};

const resolveParsedChildNamespace = (
  parentNs: string,
  parentTag: string,
  lcTag: string,
): string => {
  if (parentNs === HTML_NAMESPACE) {
    if (lcTag === 'svg') return SVG_NAMESPACE;
    if (lcTag === 'math') return MATHML_NAMESPACE;
    return HTML_NAMESPACE;
  }
  if (parentNs === SVG_NAMESPACE) {
    if (HTML5_SVG_INTEGRATION_POINTS.has(parentTag)) {
      if (lcTag === 'svg') return SVG_NAMESPACE;
      if (lcTag === 'math') return MATHML_NAMESPACE;
      return HTML_NAMESPACE;
    }
    return SVG_NAMESPACE;
  }
  if (parentNs === MATHML_NAMESPACE) {
    if (parentTag === 'annotation-xml' || DEFAULT_MATHML_TEXT_INTEGRATION_POINTS.has(parentTag)) {
      if (lcTag === 'svg') return SVG_NAMESPACE;
      if (lcTag === 'math' || lcTag === 'mglyph' || lcTag === 'malignmark') {
        return MATHML_NAMESPACE;
      }
      if (parentTag === 'annotation-xml' && ALL_MATHML_TAG_SET.has(lcTag)) {
        return MATHML_NAMESPACE;
      }
      return HTML_NAMESPACE;
    }
    return MATHML_NAMESPACE;
  }
  return parentNs;
};

const isValidNamespace = (
  elemNs: string,
  parentNs: string,
  parentTag: string,
  lcTag: string,
  policy: ResolvedPolicy,
): boolean => {
  if (!policy.allowedNamespaces.has(elemNs)) return false;

  if (elemNs === SVG_NAMESPACE) {
    if (parentNs === HTML_NAMESPACE) return lcTag === 'svg';
    if (parentNs === MATHML_NAMESPACE) {
      return (
        lcTag === 'svg' &&
        (parentTag === 'annotation-xml' || policy.mathmlTextIntegrationPoints.has(parentTag))
      );
    }
    return ALL_SVG_TAG_SET.has(lcTag);
  }

  if (elemNs === MATHML_NAMESPACE) {
    if (parentNs === HTML_NAMESPACE) return lcTag === 'math';
    if (parentNs === SVG_NAMESPACE) {
      return lcTag === 'math' && policy.htmlIntegrationPoints.has(parentTag);
    }
    return ALL_MATHML_TAG_SET.has(lcTag);
  }

  if (elemNs === HTML_NAMESPACE) {
    if (parentNs === SVG_NAMESPACE && !policy.htmlIntegrationPoints.has(parentTag)) {
      return false;
    }
    if (parentNs === MATHML_NAMESPACE && !policy.mathmlTextIntegrationPoints.has(parentTag)) {
      return false;
    }
    return (
      !ALL_MATHML_TAG_SET.has(lcTag) &&
      (COMMON_SVG_AND_HTML_TAGS.has(lcTag) || !ALL_SVG_TAG_SET.has(lcTag))
    );
  }

  return false;
};

const isTagPermitted = (lcTag: string, policy: ResolvedPolicy): boolean => {
  if (policy.forbidTags.has(lcTag)) return false;
  if (policy.allowedTags.has(lcTag)) return true;
  if (policy.extraTagCheck?.(lcTag)) return true;
  if (
    isBasicCustomElement(lcTag) &&
    matchesTagCheck(policy.customElementHandling.tagNameCheck, lcTag)
  ) {
    return true;
  }
  return false;
};

const normalizePreformattedChildren = (
  rawChildren: DOMNode[],
  elemNs: string,
  lcTag: string,
  stripSecondNewline: boolean,
): DOMNode[] => {
  if (elemNs !== HTML_NAMESPACE || !PRE_NEWLINE_STRIP_TAGS.has(lcTag) || rawChildren.length === 0) {
    return rawChildren;
  }
  const children =
    lcTag === 'textarea'
      ? rawChildren.map((child) =>
          child.type === 'text' ? new Text(decodeHtmlEntitiesOnce((child as Text).data)) : child,
        )
      : rawChildren;
  const first = children[0];
  if (first.type !== 'text') return children;
  const data = (first as Text).data;
  if (data.charCodeAt(0) !== 0x0a) return children;
  // Client XMarkdown parses HTML twice in the browser (DOMPurify DOMParser +
  // html-react-parser <template>). Strip a second leading LF only when the
  // preformatted element itself survives into the second browser parse.
  const stripCount = stripSecondNewline && data.charCodeAt(1) === 0x0a ? 2 : 1;
  const restData = data.slice(stripCount);
  if (!restData) return children.slice(1);
  return [new Text(restData), ...children.slice(1)];
};

const collectDeepTextIteratively = (
  initialNodes: DOMNode[],
  policy: ResolvedPolicy,
  initialNs: string,
  initialTag: string,
): DOMNode[] => {
  if (!policy.allowText) return [];
  const out: DOMNode[] = [];
  const stack: Array<{ nodes: DOMNode[]; idx: number; ns: string; tag: string }> = [
    { nodes: initialNodes, idx: 0, ns: initialNs, tag: initialTag },
  ];

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    if (top.idx >= top.nodes.length) {
      stack.pop();
      continue;
    }
    const node = top.nodes[top.idx++];
    if (node.type === 'text') {
      const textData = policy.safeForTemplates
        ? scrubTemplateExpressions((node as Text).data)
        : (node as Text).data;
      pushNode(out, new Text(textData));
      continue;
    }
    if (!isElementLikeNode(node)) continue;
    let lcTag = node.name.toLowerCase();
    const isHtmlImageAlias = top.ns === HTML_NAMESPACE && lcTag === 'image';
    if (isHtmlImageAlias) lcTag = 'img';
    const elemNs = resolveParsedChildNamespace(top.ns, top.tag, lcTag);
    const prepared = normalizePreformattedChildren(
      (node.children || []) as DOMNode[],
      elemNs,
      lcTag,
      false,
    );
    if (isDisallowedRawStyle(lcTag, elemNs, policy, prepared)) {
      continue;
    }
    const permitted = isTagPermitted(lcTag, policy);
    if (!permitted) {
      if (isHtmlImageAlias && prepared.length) {
        stack.push({ nodes: prepared, idx: 0, ns: top.ns, tag: top.tag });
      } else if (policy.keepContent && !policy.forbidContents.has(lcTag) && prepared.length) {
        stack.push({
          nodes: prepared,
          idx: 0,
          ns: elemNs,
          tag: lcTag,
        });
      }
      continue;
    }
    if (!isValidNamespace(elemNs, top.ns, top.tag, lcTag, policy)) continue;
    if (isHtmlImageAlias && prepared.length) {
      stack.push({ nodes: prepared, idx: 0, ns: top.ns, tag: top.tag });
    } else if (!VOID_TAGS.has(lcTag) && prepared.length) {
      stack.push({
        nodes: prepared,
        idx: 0,
        ns: elemNs,
        tag: lcTag,
      });
    }
  }

  return out;
};

const sanitizeNodeList = (
  nodes: DOMNode[],
  policy: ResolvedPolicy,
  parentNs: string,
  parentTag: string,
  domDepth: number,
): DOMNode[] => {
  const result: DOMNode[] = [];
  const workStack: Array<{ nodes: DOMNode[]; idx: number; ns: string; tag: string }> = [
    { nodes, idx: 0, ns: parentNs, tag: parentTag },
  ];

  while (workStack.length > 0) {
    const frame = workStack[workStack.length - 1];
    if (frame.idx >= frame.nodes.length) {
      workStack.pop();
      continue;
    }
    const node = frame.nodes[frame.idx++];
    const curNs = frame.ns;
    const curTag = frame.tag;

    if (node.type === 'text') {
      if (!policy.allowText) continue;
      const textData = policy.safeForTemplates
        ? scrubTemplateExpressions((node as Text).data)
        : (node as Text).data;
      pushNode(result, new Text(textData));
      continue;
    }

    if (!isElementLikeNode(node)) {
      continue;
    }

    const el = node;
    let lcTag = el.name.toLowerCase();
    const isHtmlImageAlias = curNs === HTML_NAMESPACE && lcTag === 'image';
    if (isHtmlImageAlias) {
      lcTag = 'img';
    }
    const elemNs = resolveParsedChildNamespace(curNs, curTag, lcTag);
    const permitted = isTagPermitted(lcTag, policy);
    const validNs = permitted && isValidNamespace(elemNs, curNs, curTag, lcTag, policy);
    const keepTag = validNs && domDepth < MAX_SSR_DOM_DEPTH;
    const preparedChildren = normalizePreformattedChildren(
      (el.children || []) as DOMNode[],
      elemNs,
      lcTag,
      keepTag,
    );

    if (isDisallowedRawStyle(lcTag, elemNs, policy, preparedChildren)) {
      continue;
    }

    if (!permitted) {
      if (isHtmlImageAlias && preparedChildren.length > 0) {
        workStack.push({ nodes: preparedChildren, idx: 0, ns: curNs, tag: curTag });
      } else if (
        policy.keepContent &&
        !policy.forbidContents.has(lcTag) &&
        preparedChildren.length > 0
      ) {
        workStack.push({ nodes: preparedChildren, idx: 0, ns: elemNs, tag: lcTag });
      }
      continue;
    }

    if (!validNs) {
      continue;
    }

    if (domDepth >= MAX_SSR_DOM_DEPTH) {
      const flattened = collectDeepTextIteratively(preparedChildren, policy, elemNs, lcTag);
      for (let j = 0; j < flattened.length; j++) {
        pushNode(result, flattened[j]);
      }
      continue;
    }

    const canonicalTag = elemNs === SVG_NAMESPACE ? (SVG_CAMEL_TAGS.get(lcTag) ?? lcTag) : lcTag;

    const cleanAttribs: Record<string, string> = {};
    const seenAttrs = new Set<string>();
    const rawAttribs = el.attribs || {};
    const attrNames = Object.keys(rawAttribs);

    for (let k = 0; k < attrNames.length; k++) {
      const rawName = attrNames[k];
      const lcAttr = rawName.toLowerCase();
      if (seenAttrs.has(lcAttr)) {
        continue;
      }
      seenAttrs.add(lcAttr);

      if (lcAttr.indexOf('on') === 0 || policy.forbidAttrs.has(lcAttr)) {
        continue;
      }

      const rawValue = rawAttribs[rawName];
      let value = lcAttr === 'value' ? rawValue : rawValue.trim();

      if (
        policy.sanitizeNamedProps &&
        (lcAttr === 'id' || lcAttr === 'name') &&
        value.indexOf(SANITIZE_NAMED_PROPS_PREFIX) !== 0
      ) {
        value = SANITIZE_NAMED_PROPS_PREFIX + value;
      }

      if (policy.safeForXml && SAFE_FOR_XML_ATTR_RE.test(value)) {
        continue;
      }
      if (lcAttr === 'attributename' && value.indexOf('href') !== -1) {
        continue;
      }
      if (!policy.allowSelfCloseInAttr && /\/>/i.test(value)) {
        continue;
      }
      if (policy.safeForTemplates) {
        value = scrubTemplateExpressions(value);
      }

      if (
        policy.sanitizeDom &&
        (lcAttr === 'id' || lcAttr === 'name') &&
        isClobberedDomName(value)
      ) {
        continue;
      }

      const isDataAttr = policy.allowDataAttr && DATA_ATTR_RE.test(lcAttr);
      const isAriaAttr = policy.allowAriaAttr && ARIA_ATTR_RE.test(lcAttr);
      const isNamePermitted =
        policy.allowedAttrs.has(lcAttr) || Boolean(policy.extraAttrCheck?.(lcAttr, lcTag));

      if (!isDataAttr && !isAriaAttr) {
        const isCustomElemAttr =
          (isBasicCustomElement(lcTag) &&
            matchesTagCheck(policy.customElementHandling.tagNameCheck, lcTag) &&
            matchesAttrCheck(policy.customElementHandling.attributeNameCheck, lcAttr, lcTag)) ||
          (lcAttr === 'is' &&
            policy.customElementHandling.allowCustomizedBuiltInElements &&
            matchesTagCheck(policy.customElementHandling.tagNameCheck, value));

        if (!isNamePermitted && !isCustomElemAttr) {
          continue;
        }

        if (!policy.uriSafeAttrs.has(lcAttr)) {
          if (lcAttr === 'srcset') {
            const candidates = value.split(',');
            let allSafe = true;
            for (let c = 0; c < candidates.length; c++) {
              const urlPart = candidates[c].trim().split(/\s+/)[0] || '';
              if (!isAllowedUriAttrValue(urlPart, lcTag, 'srcset', policy)) {
                allSafe = false;
                break;
              }
            }
            if (!allSafe) continue;
          } else if (!isAllowedUriAttrValue(value, lcTag, lcAttr, policy)) {
            continue;
          }
        }
      }

      const outAttrName =
        elemNs === SVG_NAMESPACE ? (SVG_CAMEL_ATTRS.get(lcAttr) ?? lcAttr) : lcAttr;
      cleanAttribs[outAttrName] = value;
    }

    const rawChildren = VOID_TAGS.has(lcTag)
      ? []
      : sanitizeNodeList(preparedChildren, policy, elemNs, lcTag, domDepth + 1);
    const cleanEl = new Element(canonicalTag, cleanAttribs, []);
    cleanEl.children =
      canonicalTag === 'table'
        ? wrapBareTableChildren(rawChildren, cleanEl, policy)
        : linkSiblings(rawChildren, cleanEl);
    result.push(cleanEl);
    if (isHtmlImageAlias && preparedChildren.length > 0) {
      workStack.push({ nodes: preparedChildren, idx: 0, ns: curNs, tag: curTag });
    }
  }

  return result;
};

const normalizeDocumentBodyNodes = (
  parsed: DOMNode[],
  normalizedHtml: string,
  policy: ResolvedPolicy,
): DOMNode[] => {
  if (policy.rootNamespace !== HTML_NAMESPACE || policy.forceBody || policy.wholeDocument) {
    return parsed;
  }

  const leadingMatch = /^[\n\t ]+/.exec(normalizedHtml);
  const leadingWhitespace = leadingMatch ? leadingMatch[0] : '';
  const bodyNodes: DOMNode[] = [];
  let inPreBody = true;
  const stack: Array<{ list: DOMNode[]; idx: number }> = [{ list: parsed, idx: 0 }];

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    if (top.idx >= top.list.length) {
      stack.pop();
      continue;
    }
    const node = top.list[top.idx++];
    if (!inPreBody) {
      bodyNodes.push(node);
      continue;
    }

    if (node.type === 'text') {
      const trimmed = (node as Text).data.replace(/^[\n\t\f ]+/, '');
      if (!trimmed) continue;
      inPreBody = false;
      bodyNodes.push(new Text(trimmed));
      continue;
    }

    if (!isElementLikeNode(node)) {
      continue;
    }

    const lcTag = node.name.toLowerCase();
    if (lcTag === 'html' || lcTag === 'head') {
      const children = (node.children || []) as DOMNode[];
      if (children.length > 0) stack.push({ list: children, idx: 0 });
      continue;
    }
    if (lcTag === 'body') {
      inPreBody = false;
      const children = (node.children || []) as DOMNode[];
      if (children.length > 0) stack.push({ list: children, idx: 0 });
      continue;
    }
    if (PRE_BODY_HEAD_TAGS.has(lcTag)) {
      continue;
    }

    inPreBody = false;
    bodyNodes.push(node);
  }

  if (leadingWhitespace) {
    bodyNodes.unshift(new Text(leadingWhitespace));
  }
  return bodyNodes;
};

const decodeTextareaEntitiesInTree = (rootNodes: DOMNode[]): DOMNode[] => {
  const stack: DOMNode[][] = [rootNodes];
  while (stack.length > 0) {
    const list = stack.pop()!;
    for (let i = 0; i < list.length; i++) {
      const node = list[i];
      if (!isElementLikeNode(node) || !node.children?.length) continue;
      if (node.name.toLowerCase() === 'textarea') {
        for (let c = 0; c < node.children.length; c++) {
          const child = node.children[c];
          if (child.type === 'text') {
            (child as Text).data = decodeHtmlEntitiesOnce((child as Text).data);
          }
        }
      } else {
        stack.push(node.children as DOMNode[]);
      }
    }
  }
  return rootNodes;
};

const escapeHtmlText = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const escapeHtmlAttr = (val: string): string => escapeHtmlText(val).replace(/"/g, '&quot;');

const serializeCleanDom = (nodes: DOMNode[]): string => {
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type === 'text') {
      out += escapeHtmlText((node as Text).data);
      continue;
    }
    if (!isElementLikeNode(node)) continue;
    const tag = node.name;
    const lcTag = tag.toLowerCase();
    out += `<${tag}`;
    const attribs = node.attribs || {};
    const keys = Object.keys(attribs);
    for (let k = 0; k < keys.length; k++) {
      out += ` ${keys[k]}="${escapeHtmlAttr(attribs[keys[k]])}"`;
    }
    out += '>';
    if (!VOID_TAGS.has(lcTag)) {
      if (lcTag === 'style' || lcTag === 'script') {
        for (let c = 0; c < (node.children || []).length; c++) {
          const child = node.children[c];
          if (child.type === 'text') out += (child as Text).data;
        }
      } else {
        out += serializeCleanDom((node.children || []) as DOMNode[]);
      }
      out += `</${tag}>`;
    }
  }
  return out;
};

/**
 * Pure-JS AST sanitizer used during SSR / non-DOM rendering when DOMPurify's
 * browser `sanitize` method is unavailable. Parses HTML with html-react-parser's
 * `htmlToDOM` and enforces an allowlist aligned with DOMPurify so server markup
 * hydrates cleanly against the client's DOMPurify pass.
 */
export const sanitizeHtmlToDomForSSR = (htmlString: string, config: DOMPurifyConfig): DOMNode[] => {
  if (!htmlString) return [];
  const normalizedHtml = htmlString.replace(/\r\n?/g, '\n');
  const parsed = htmlToDOM(normalizedHtml, { lowerCaseAttributeNames: false }) as DOMNode[];
  const policy = resolvePolicy(config);
  const bodyNodes = normalizeDocumentBodyNodes(parsed, normalizedHtml, policy);
  const cleanNodes = sanitizeNodeList(bodyNodes, policy, policy.rootNamespace, 'template', 0);
  if (policy.safeForTemplates && cleanNodes.length > 0) {
    const scrubbedHtml = scrubTemplateExpressions(serializeCleanDom(cleanNodes));
    const reparsed = decodeTextareaEntitiesInTree(
      htmlToDOM(scrubbedHtml, { lowerCaseAttributeNames: false }) as DOMNode[],
    );
    return linkSiblings(reparsed, null);
  }
  return linkSiblings(cleanNodes, null);
};
