/* eslint-disable no-console */

import type { DOMWindow } from 'jsdom';
import util from 'util';
import { setupStreamsPolyfill } from './setup-streams';

const originConsoleErr = console.error;

const ignoreWarns = ['validateDOMNesting', 'on an unmounted component', 'not wrapped in act'];

// Hack off React warning to avoid too large log in CI.
console.error = (...args) => {
  const str = args.join('').replace(/\n/g, '');
  if (ignoreWarns.every((warn) => !str.includes(warn))) {
    originConsoleErr(...args);
  }
};

type Writeable<T> = { -readonly [P in keyof T]: T[P] };

// This function can not move to external file since jest setup not support
export function fillWindowEnv(window: Window | DOMWindow) {
  const win = window as Writeable<Window> & typeof globalThis;

  win.resizeTo = (width, height) => {
    win.innerWidth = width || win.innerWidth;
    win.innerHeight = height || win.innerHeight;
    win.dispatchEvent(new Event('resize'));
  };
  win.scrollTo = () => {};
  // ref: https://github.com/ant-design/ant-design/issues/18774
  if (!win.matchMedia) {
    Object.defineProperty(win, 'matchMedia', {
      writable: true,
      configurable: true,
      value: jest.fn((query) => ({
        matches: query.includes('max-width'),
        addListener: jest.fn(),
        removeListener: jest.fn(),
      })),
    });
  }

  // Fix css-animation or @rc-component/motion deps on these
  // https://github.com/react-component/motion/blob/9c04ef1a210a4f3246c9becba6e33ea945e00669/src/util/motion.ts#L27-L35
  // https://github.com/yiminghe/css-animation/blob/a5986d73fd7dfce75665337f39b91483d63a4c8c/src/Event.js#L44
  win.AnimationEvent = win.AnimationEvent || win.Event;
  win.TransitionEvent = win.TransitionEvent || win.Event;

  // ref: https://jestjs.io/docs/manual-mocks#mocking-methods-which-are-not-implemented-in-jsdom
  // ref: https://github.com/jsdom/jsdom/issues/2524
  Object.defineProperty(win, 'TextEncoder', {
    writable: true,
    value: util.TextEncoder,
  });
  Object.defineProperty(win, 'TextDecoder', {
    writable: true,
    value: util.TextDecoder,
  });

  // happy-dom has no text layout engine (textarea.scrollHeight is always 0),
  // while antd >= 6.7.5 sets `border: var(--ant-line-width) none transparent`
  // on borderless inputs. Returning resolved pixel padding/border widths when
  // scrollHeight is 0 makes @rc-component/textarea subtract padding from 0 and
  // emit negative inline heights (e.g. `height: -54px`). Align zero-layout
  // textarea box metrics with jsdom so autoSize does not produce negative sizes.
  const originalGetComputedStyle = win.getComputedStyle;
  if (originalGetComputedStyle) {
    win.getComputedStyle = (elt: Element, pseudoElt?: string | null) => {
      const style = originalGetComputedStyle.call(win, elt, pseudoElt);
      if (!pseudoElt && elt?.tagName === 'TEXTAREA' && (elt as HTMLElement).scrollHeight === 0) {
        const originGetPropertyValue = style.getPropertyValue.bind(style);
        return new Proxy(style, {
          get(target, prop, receiver) {
            if (prop === 'getPropertyValue') {
              return (name: string) => {
                if (
                  name === 'padding-top' ||
                  name === 'padding-bottom' ||
                  name === 'border-top-width' ||
                  name === 'border-bottom-width'
                ) {
                  return '';
                }
                return originGetPropertyValue(name);
              };
            }
            const value = Reflect.get(target, prop, receiver);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
      }
      return style;
    };
  }

  setupStreamsPolyfill(win);
}

/* eslint-disable global-require */
if (typeof window !== 'undefined') {
  fillWindowEnv(window);
}

global.requestAnimationFrame = global.requestAnimationFrame || global.setTimeout;
global.cancelAnimationFrame = global.cancelAnimationFrame || global.clearTimeout;
