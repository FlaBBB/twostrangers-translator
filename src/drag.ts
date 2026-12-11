export type DragHandle = { refresh(): void };

/**
 * Pointer drag for a fixed-position host. The handle moves the whole panel,
 * stays inside the viewport, and persists its position per origin.
 */
export function makeDraggable(
  host: HTMLElement,
  handle: HTMLElement,
  storageKey: string,
): DragHandle {
  let moved = false;
  let start = { x: 0, y: 0, left: 0, top: 0 };

  const clamp = () => {
    if (!host.isConnected) return;
    const margin = 8;
    const rect = host.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    const left = Math.min(
      Math.max(margin, rect.left),
      Math.max(margin, innerWidth - rect.width - margin),
    );
    const top = Math.min(
      Math.max(margin, rect.top),
      Math.max(margin, innerHeight - rect.height - margin),
    );
    host.style.left = `${Math.round(left)}px`;
    host.style.top = `${Math.round(top)}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
  };

  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? "null") as {
        left: number;
        top: number;
      } | null;
    } catch {
      return null;
    }
  })();

  if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
    host.style.left = `${saved.left}px`;
    host.style.top = `${saved.top}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
    requestAnimationFrame(clamp);
  }

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const target = event.target as Element | null;
    const control = target?.closest("button, a, input, select, textarea");
    if (control && control !== handle) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const rect = host.getBoundingClientRect();
    start = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    moved = false;
    host.dataset.dragging = "1";
  });

  handle.addEventListener("pointermove", (event) => {
    if (host.dataset.dragging !== "1") return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.hypot(dx, dy) > 3) moved = true;
    host.style.left = `${start.left + dx}px`;
    host.style.top = `${start.top + dy}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
  });

  const finish = (event: PointerEvent) => {
    if (host.dataset.dragging !== "1") return;
    delete host.dataset.dragging;
    clamp();
    const rect = host.getBoundingClientRect();
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) }),
      );
    } catch {
      /* storage disabled: position simply is not kept */
    }
    if (moved) {
      event.preventDefault();
      handle.addEventListener("click", (e) => e.stopPropagation(), { once: true, capture: true });
    }
    void event.pointerId;
  };

  handle.addEventListener("pointerup", finish);
  handle.addEventListener("pointercancel", finish);
  addEventListener("resize", clamp);

  return { refresh: clamp };
}
