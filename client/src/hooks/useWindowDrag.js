import { useRef } from "react";

export default function useWindowDrag({ geometry, maximized, onFocus, onMove }) {
  const activePointer = useRef(null);

  const onPointerDown = (event) => {
    onFocus();
    const target = event.target instanceof Element ? event.target : null;
    if (
      !target?.closest("[data-window-drag-handle]")
      || target.closest("button, input, select, textarea, a")
      || maximized
    ) return;

    activePointer.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: geometry.left,
      top: geometry.top,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const onPointerMove = (event) => {
    const pointer = activePointer.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;

    onMove(
      Math.max(0, Math.min(pointer.left + event.clientX - pointer.startX, window.innerWidth - 180)),
      Math.max(72, Math.min(pointer.top + event.clientY - pointer.startY, window.innerHeight - 100)),
    );
  };

  const onPointerUp = (event) => {
    if (activePointer.current?.pointerId === event.pointerId) {
      activePointer.current = null;
    }
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
  };
}
