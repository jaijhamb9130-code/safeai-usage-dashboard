import { useId, useRef, type ReactNode } from "react";

/** Native modal semantics provide focus containment and an inert background. */
export function DetailDialog({
  title,
  trigger,
  children,
  triggerClass = "",
}: {
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  triggerClass?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const position = useRef({ x: 0, y: 0, overflow: "" });
  const titleId = useId();
  function open() {
    position.current = {
      x: window.scrollX,
      y: window.scrollY,
      overflow: document.body.style.overflow,
    };
    dialog.current?.showModal();
    if (dialog.current) dialog.current.scrollTop = 0;
    document.body.style.overflow = "hidden";
  }
  function restore() {
    document.body.style.overflow = position.current.overflow;
    button.current?.focus({ preventScroll: true });
    window.scrollTo(position.current.x, position.current.y);
  }
  return (
    <>
      <button
        ref={button}
        className={triggerClass}
        onClick={open}
        aria-haspopup="dialog"
      >
        {trigger}
      </button>
      <dialog
        ref={dialog}
        className="detail-dialog"
        aria-labelledby={titleId}
        onClose={restore}
      >
        <div className="dialog-heading">
          <h2 id={titleId}>{title}</h2>
          <button autoFocus onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <div className="dialog-content">{children}</div>
      </dialog>
    </>
  );
}
