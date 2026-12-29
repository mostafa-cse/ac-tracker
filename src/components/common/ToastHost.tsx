import { useAppData } from "../../context/AppDataContext";
import { IconX } from "./Icons";

export default function ToastHost() {
  const { toasts, dismissToast } = useAppData();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.kind === "error" ? "alert" : "status"}
          className={`toast-item${
            toast.kind === "success"
              ? " toast-item--success"
              : toast.kind === "error"
                ? " toast-item--error"
                : ""
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            aria-label="Dismiss notification"
            onClick={() => dismissToast(toast.id)}
          >
            <IconX size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
