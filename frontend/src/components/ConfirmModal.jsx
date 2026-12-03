import React, { useState, useEffect } from "react";

export default function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirmă",
  cancelLabel = "Anulează",
  variant = "primary", // primary | danger | success | info
  hideCancel = false,
  showInput = false,
  inputLabel = "Motiv (opțional)",
  inputPlaceholder = "",
  defaultValue = "",
  onConfirm,
  onCancel
}) {
  const [valoare, setValoare] = useState(defaultValue || "");

  useEffect(() => {
    if (open) setValoare(defaultValue || "");
  }, [open, defaultValue]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onCancel?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  const btnColors = {
    primary: { background: "linear-gradient(135deg, #F97316, #EA580C)", color: "#FFF", border: "none" },
    danger: { backgroundColor: "#DC2626", color: "#FFF", border: "none" },
    success: { backgroundColor: "#16A34A", color: "#FFF", border: "none" },
    info: { background: "linear-gradient(135deg, #E11D48, #EA580C)", color: "#FFF", border: "none" }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        backdropFilter: "blur(3px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        zIndex: 9999
      }}
      onClick={onCancel}
    >
      <div
        className="rc-modal-card"
        style={{
          backgroundColor: "#FFFFFF",
          borderRadius: "16px",
          border: "1.5px solid #FED7AA",
          boxShadow: "0 20px 40px rgba(15, 23, 42, 0.2)",
          maxWidth: "460px",
          width: "92%",
          padding: "24px",
          color: "#0F172A"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
          <h3 style={{ margin: 0, fontSize: "17px", fontWeight: "800", color: "#0F172A" }}>
            {title || "Confirmare acțiune"}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            style={{ background: "none", border: "none", fontSize: "18px", color: "#94A3B8", cursor: "pointer", fontWeight: "800" }}
          >
            ✕
          </button>
        </div>

        <p style={{ margin: "0 0 18px", fontSize: "14px", lineHeight: 1.55, color: "#475569", whiteSpace: "pre-line" }}>
          {message}
        </p>

        {showInput && (
          <div style={{ marginBottom: "18px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "6px" }}>
              {inputLabel}
            </label>
            <input
              type="text"
              value={valoare}
              onChange={(e) => setValoare(e.target.value)}
              placeholder={inputPlaceholder}
              autoFocus
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1.5px solid #CBD5E1",
                fontSize: "13px",
                outline: "none",
                boxSizing: "border-box"
              }}
            />
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          {!hideCancel && (
            <button
              type="button"
              onClick={onCancel}
              style={{
                padding: "9px 16px",
                borderRadius: "8px",
                border: "1.5px solid #CBD5E1",
                backgroundColor: "#F8FAFC",
                color: "#334155",
                fontSize: "13px",
                fontWeight: "700",
                cursor: "pointer"
              }}
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => onConfirm?.(valoare)}
            style={{
              padding: "9px 18px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: "800",
              cursor: "pointer",
              ...(btnColors[variant] || btnColors.primary)
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
