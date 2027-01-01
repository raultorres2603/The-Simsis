import { useEffect, useState } from 'react';

/** Less than this is a bar of the browser that comes and goes, not a keyboard. */
const SMALLEST_KEYBOARD_PX = 120;

/** How many pixels of a page `pageHeight` tall the keyboard of the phone covers. */
export function keyboardInset(
  view: Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>,
  pageHeight: number,
): number {
  // A page enlarged with two fingers also has a smaller view.
  if (view.scale !== 1) return 0;
  const covered = Math.round(pageHeight - view.height - view.offsetTop);
  return covered >= SMALLEST_KEYBOARD_PX ? covered : 0;
}

/** The same, live. Browsers put the keyboard over the page without telling the layout. */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return undefined;
    const measure = () => setInset(keyboardInset(view, window.innerHeight));
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
    };
  }, []);
  return inset;
}
