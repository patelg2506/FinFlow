
import { useEffect, useRef } from "react";

import {
  ShieldAlert,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmText = "Confirm",
  danger = false,
  loading = false,
  onConfirm,
  onClose,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (open && dialog && !dialog.open) {
      dialog.showModal();
    }

    if (!open && dialog?.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="ff-confirm-dialog"
      aria-labelledby="ff-dialog-title"
      aria-describedby="ff-dialog-description"
      onCancel={(event) => {
        event.preventDefault();

        if (!loading) {
          onClose();
        }
      }}
    >
      <div
        className={`ff-dialog-icon ${
          danger ? "danger" : "primary"
        }`}
      >
        {danger ? (
          <ShieldAlert size={28} />
        ) : (
          <ShieldCheck size={28} />
        )}
      </div>

      <h2 id="ff-dialog-title">{title}</h2>

      <p id="ff-dialog-description">
        {description}
      </p>

      <div className="ff-dialog-actions">
        <button
          type="button"
          className="ff-button secondary"
          onClick={onClose}
          disabled={loading}
          autoFocus
        >
          Cancel
        </button>

        <button
          type="button"
          className={`ff-button ${
            danger ? "danger" : "primary"
          }`}
          disabled={loading}
          onClick={onConfirm}
        >
          {loading && (
            <LoaderCircle
              size={17}
              className="ff-spin"
            />
          )}

          {loading ? "Processing..." : confirmText}
        </button>
      </div>
    </dialog>
  );
}
