import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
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

/**
 * Fade in text that arrives in `root` while `streaming` is true. Layout
 * effects so that a newly created controller turns the first chunk
 * transparent before it is painted.
 */
export const useHighlightFade = (
  root: HTMLElement | null,
  active: boolean,
  streaming: boolean,
  duration: number,
) => {
  const controllerRef = useRef<FadeController | null>(null);
  // Only the first stream of a root fades in what is already there; a stream
  // resumed later must not fade the whole answer in again.
  const startedRef = useRef(false);

  useIsomorphicLayoutEffect(() => {
    if (!root || !active) return;
    const controller = controllerRef.current;
    if (streaming) {
      if (controller) {
        controller.setDuration(duration);
        controller.setStreaming(true);
      } else {
        controllerRef.current = createFadeController(root, duration, !startedRef.current);
        startedRef.current = true;
      }
      return;
    }
    if (!controller) return;
    // Let the fades in flight finish, then stop observing.
    controller.setStreaming(false);
    const timer = setTimeout(() => {
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    }, duration);
    return () => clearTimeout(timer);
  }, [root, active, streaming, duration]);

  useIsomorphicLayoutEffect(
    () => () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
    },
    [root, active],
  );
};
