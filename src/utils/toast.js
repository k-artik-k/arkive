export function notifyToast(message, type = 'error') {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent('arkive:toast', {
      detail: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        message: typeof message === 'string' ? message : message?.message || 'Something went wrong.',
        type,
      },
    })
  );
}

export function notifyError(errOrMessage) {
  const text =
    typeof errOrMessage === 'string'
      ? errOrMessage
      : errOrMessage?.message || 'Action failed. Please try again.';
  notifyToast(text, 'error');
}
