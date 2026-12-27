// Native modal dialogs keep background controls inert and return focus on close.
export const vModal = {
  mounted(el: HTMLDialogElement) { el.showModal?.() },
  beforeUnmount(el: HTMLDialogElement) { if (el.open) el.close() },
}
