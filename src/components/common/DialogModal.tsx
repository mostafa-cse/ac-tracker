import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconX } from "./Icons";

interface DialogModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
}

export default function DialogModal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
}: DialogModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback for browsers (e.g., Safari) that lack native <dialog closedby="any">.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      if (dialog.open) pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (dialog.open && pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="ac-dialog"
      aria-labelledby={titleId}
      style={size === "lg" ? { width: "min(48rem, calc(100vw - 1.5rem))" } : undefined}
      {...({ closedby: "any" } as Record<string, unknown>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
    >
      <div className="ac-dialog__header">
        <h1 id={titleId} className="ac-dialog__title">
          {title}
        </h1>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          aria-label={`Close ${title}`}
          onClick={() => dialogRef.current?.close()}
        >
          <IconX size={16} />
        </button>
      </div>
      <div className="ac-dialog__body">{children}</div>
      {footer && <div className="ac-dialog__footer">{footer}</div>}
    </dialog>
  );
}
