/**
 * Global Anti-Slip & Anti-Edge-Swipe-Back Guard
 * Locks accidental sideways touch drift & browser edge-swipe navigation across
 * ALL pages, modals, full-screen theme previews, and studio surfaces on mobile.
 *
 * Intentionally preserves:
 *  - Horizontal category/carousel strips (.overflow-x-auto / [data-allow-horizontal-swipe="true"])
 *  - Color pickers (.pcr-app) & range sliders (input[type="range"])
 *  - Native drag-and-drop handles ([draggable="true"])
 */

const EDGE_GUARD_PX = 28;

function isInsideHorizontalInteractiveZone(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;

  // Color picker, range inputs, text inputs, or explicit horizontal opt-in zones
  if (
    target.closest(
      '[data-allow-horizontal-swipe="true"], .pcr-app, input[type="range"], [data-studio-dnd-handle="true"]'
    )
  ) {
    return true;
  }

  // Walk ancestors to check if the touch started inside a genuinely scrollable horizontal strip
  let el: Element | null = target;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el instanceof HTMLElement) {
      const style = window.getComputedStyle(el);
      const ox = style.overflowX;
      if (
        (ox === 'auto' || ox === 'scroll') &&
        el.scrollWidth > el.clientWidth + 6
      ) {
        return true;
      }
    }
    el = el.parentElement;
  }

  return false;
}

export function installGlobalAntiSwipeGuard(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let startX = 0;
  let startY = 0;
  let startedNearEdge = false;
  let allowHorizontal = false;

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    const vw = window.innerWidth || document.documentElement.clientWidth || 375;
    startedNearEdge = startX <= EDGE_GUARD_PX || startX >= vw - EDGE_GUARD_PX;
    allowHorizontal = isInsideHorizontalInteractiveZone(e.target);

    // Block iOS Safari / Android Chrome native edge-swipe-back gesture right at the edge
    // Only when not touching a text input/button/horizontal carousel
    if (
      startedNearEdge &&
      !allowHorizontal &&
      e.cancelable &&
      !(e.target instanceof HTMLInputElement) &&
      !(e.target instanceof HTMLTextAreaElement) &&
      !(e.target instanceof HTMLSelectElement)
    ) {
      // Don't cancel taps on buttons/links; edge-drag will be blocked in touchmove
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    if (allowHorizontal) return;

    const t = e.touches[0];
    const dx = Math.abs(t.clientX - startX);
    const dy = Math.abs(t.clientY - startY);

    // If finger starts near viewport edge OR moves dominantly horizontally, lock sideways slip!
    const isEdgeHorizontalSwipe = startedNearEdge && dx > 6 && dx >= dy * 0.75;
    const isDominantHorizontalSlip = dx > 10 && dx > dy * 1.15;

    if ((isEdgeHorizontalSwipe || isDominantHorizontalSlip) && e.cancelable) {
      e.preventDefault();
    }
  };

  // Prevent browser back/forward two-finger horizontal wheel swipe on desktop/touchpads
  const onWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2 && Math.abs(e.deltaX) > 4) {
      if (!isInsideHorizontalInteractiveZone(e.target) && e.cancelable) {
        e.preventDefault();
      }
    }
  };

  window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
  window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });

  return () => {
    window.removeEventListener('touchstart', onTouchStart, { capture: true } as EventListenerOptions);
    window.removeEventListener('touchmove', onTouchMove, { capture: true } as EventListenerOptions);
    window.removeEventListener('wheel', onWheel, { capture: true } as EventListenerOptions);
  };
}
