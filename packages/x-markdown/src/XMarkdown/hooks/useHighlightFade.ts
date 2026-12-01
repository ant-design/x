import { type RefObject, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import {
  createFadeController,
  type FadeController,
  highlightFadeStore,
} from '../animation/highlightFade';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** Whether the highlight fade can run here; `false` on the server and after a runtime failure */
export const useHighlightFadeSupported = (): boolean =>
  useSyncExternalStore(
    highlightFadeStore.subscribe,
    highlightFadeStore.getSnapshot,
    highlightFadeStore.getServerSnapshot,
  );

interface Baseline {
  root: HTMLElement;
  /** Text already on screen; `null` means "whatever the root shows now" */
  text: string | null;
}

/**
 * Fade in text that arrives in the root while `streaming` is true. `mounted`
 * tells whether the root element is rendered. The root is read from a ref
 * rather than state because refs are attached before layout effects run, so
 * the hydration commit already sees the server-rendered element. Layout
 * effects so that a newly created controller turns the first chunk
 * transparent before it is painted.
 */
export const useHighlightFade = (
  rootRef: RefObject<HTMLElement | null>,
  mounted: boolean,
  active: boolean,
  streaming: boolean,
  duration: number,
) => {
  const controllerRef = useRef<FadeController | null>(null);
  // What a new controller treats as already visible. Without an entry for the
  // current root, the content fades in from empty (a fresh answer's first
  // chunk).
  const baselineRef = useRef<Baseline | null>(null);

  useIsomorphicLayoutEffect(() => {
    const root = mounted ? rootRef.current : null;
    // Content rendered without this fade (server HTML before hydration, the
    // DOM engine before switching) is already visible: take it over as is.
    if (root && !active) baselineRef.current = { root, text: null };
  }, [rootRef, mounted, active]);

  useIsomorphicLayoutEffect(() => {
    const root = mounted ? rootRef.current : null;
    if (!root || !active) return;
    const controller = controllerRef.current;
    if (streaming) {
      if (controller) {
        controller.setDuration(duration);
        controller.setStreaming(true);
      } else {
        const baseline = baselineRef.current;
        controllerRef.current = createFadeController(
          root,
          duration,
          baseline?.root === root ? baseline.text : '',
        );
      }
      return;
    }
    if (!controller) return;
    // Let the fades in flight finish, then stop observing. Remember the text
    // so that a resumed stream fades only what changed since.
    controller.setStreaming(false);
    const timer = setTimeout(() => {
      baselineRef.current = { root, text: controller.getText() };
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    }, duration);
    return () => clearTimeout(timer);
  }, [rootRef, mounted, active, streaming, duration]);

  // Text rendered while no stream runs is on screen: keep it as the baseline
  // on every such commit, so a stream starting later fades only what it adds.
  useIsomorphicLayoutEffect(() => {
    const root = mounted ? rootRef.current : null;
    if (root && active && !streaming && !controllerRef.current) {
      baselineRef.current = { root, text: root.textContent ?? '' };
    }
  });

  useIsomorphicLayoutEffect(
    () => () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
    },
    [mounted, active],
  );
};
