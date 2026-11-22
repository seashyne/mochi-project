// Shared Safari/legacy fallback helper for native <dialog closedby="any"> light-dismiss.

export function attachDialogLightDismiss(dialog: HTMLDialogElement): () => void {
  if (typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) {
    return () => {};
  }

  let startedOutside = false;

  const isOutsideDialogBox = (event: MouseEvent): boolean => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientY < rect.top ||
      event.clientY > rect.bottom ||
      event.clientX < rect.left ||
      event.clientX > rect.right
    );
  };

  const handlePointerDown = (event: PointerEvent) => {
    startedOutside = event.target === dialog && isOutsideDialogBox(event);
  };

  const handleClick = (event: MouseEvent) => {
    if (event.target !== dialog || !startedOutside) return;
    if (!isOutsideDialogBox(event)) return;
    dialog.close();
  };

  dialog.addEventListener('pointerdown', handlePointerDown);
  dialog.addEventListener('click', handleClick);

  return () => {
    dialog.removeEventListener('pointerdown', handlePointerDown);
    dialog.removeEventListener('click', handleClick);
  };
}
