/**
 * Toast helper — extracted from Toast.tsx so react-refresh
 * doesn't warn about exporting a function alongside a component.
 */

type ToastVariant = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  variant: ToastVariant;
  message: string;
}

export type ToastListener = (toast: ToastMessage) => void;
export const listeners: ToastListener[] = [];

export function toast(variant: ToastVariant, message: string): void {
  const msg: ToastMessage = { id: crypto.randomUUID(), variant, message };
  listeners.forEach((l) => l(msg));
}
