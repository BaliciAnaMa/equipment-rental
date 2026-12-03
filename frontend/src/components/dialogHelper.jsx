import React from "react";
import { createRoot } from "react-dom/client";
import ConfirmModal from "./ConfirmModal";

export function cereConfirmare({ title, message, confirmLabel = "Confirmă", cancelLabel = "Anulează", variant = "primary", hideCancel = false, showInput = false, inputLabel, inputPlaceholder, defaultValue }) {
  return new Promise((resolve) => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    const inchide = (rezultat) => {
      root.unmount();
      container.remove();
      resolve(rezultat);
    };

    root.render(
      <ConfirmModal
        open={true}
        title={title}
        message={message}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        variant={variant}
        hideCancel={hideCancel}
        showInput={showInput}
        inputLabel={inputLabel}
        inputPlaceholder={inputPlaceholder}
        defaultValue={defaultValue}
        onConfirm={(val) => inchide(showInput ? val : true)}
        onCancel={() => inchide(showInput ? null : false)}
      />
    );
  });
}

export function arataMesaj(mesaj, titlu = "Notificare") {
  return cereConfirmare({
    title: titlu,
    message: String(mesaj ?? ""),
    confirmLabel: "Am înțeles",
    hideCancel: true,
    variant: "info"
  });
}
