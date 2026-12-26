'use client';

import {useEffect, useState} from 'react';

/** Whether the last press came from a finger or a pen rather than a mouse. One device can have all of these. */
export function useTouchInput(): boolean {
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => setIsTouch(event.pointerType !== 'mouse');
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => window.removeEventListener('pointerdown', handlePointerDown, true);
  }, []);

  return isTouch;
}
