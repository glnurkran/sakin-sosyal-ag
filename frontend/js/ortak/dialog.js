/*
  Onay penceresi: tarayıcının kendi confirm() kutusunun yerine.
  Tarayıcı kutusu biçimlendirilemez ("localhost diyor ki…"); bu pencere temanın renklerini,
  yazı tiplerini ve karanlık modunu kullanır.

  Kullanım:
    if (!(await confirmDialog({ title: "Gönderi silinsin mi?", message: "…", confirmLabel: "Sil", tone: "danger" }))) return;

  - Esc, "Vazgeç" ya da pencerenin dışına tıklamak → false
  - Silme gibi geri alınamayan işlemlerde (tone: "danger") odak önce "Vazgeç"te durur
  - Pencere kapanınca odak, pencereyi açan düğmeye döner (tarayıcının <dialog> davranışı)
*/

import { h } from "./dom.js";

export function confirmDialog({ title, message, confirmLabel = "Tamam", cancelLabel = "Vazgeç", tone = "default" } = {}) {
  return new Promise((resolve) => {
    const titleId = `dialog-title-${Date.now()}`;
    const confirmButton = h("button", {
      class: tone === "danger" ? "btn btn--danger" : "btn btn--primary",
      type: "submit",
      value: "confirm",
    }, confirmLabel);
    const cancelButton = h("button", { class: "btn btn--ghost", type: "submit", value: "cancel" }, cancelLabel);

    const dialog = h("dialog", { class: "confirm-dialog", "aria-labelledby": titleId },
      h("form", { method: "dialog", class: "confirm-dialog__form" },
        h("h2", { class: "confirm-dialog__title", id: titleId }, title),
        message ? h("p", { class: "confirm-dialog__message" }, message) : null,
        h("div", { class: "confirm-dialog__actions" }, cancelButton, confirmButton),
      ),
    );

    // Pencerenin dışına (arka plana) tıklamak vazgeçmek sayılır
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close("cancel");
    });
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "confirm");
      dialog.remove();
    });

    document.body.append(dialog);
    dialog.showModal();
    (tone === "danger" ? cancelButton : confirmButton).focus();
  });
}
