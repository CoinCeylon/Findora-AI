import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';
export type DialogTone = 'danger' | 'warning' | 'primary';

export interface ToastInput {
  type: ToastVariant;
  title?: string;
  message: string;
  detail?: string;
  dedupeKey?: string;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ToastRecord extends ToastInput {
  id: string;
  createdAt: number;
}

export interface ConfirmActionResult {
  success: boolean;
  error?: string;
  message?: string;
  detail?: string;
}

export interface ConfirmActionOptions {
  title: string;
  description: string;
  itemName?: string;
  itemMeta?: string;
  warningNote?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  processingLabel?: string;
  retryLabel?: string;
  tone?: DialogTone;
  successTitle?: string;
  successMessage?: string;
  onConfirm: () => Promise<void | ConfirmActionResult>;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  itemName?: string;
  itemMeta?: string;
  warningNote?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
}

export interface AlertOptions {
  title: string;
  message: string;
  detail?: string;
  tone?: ToastVariant;
  closeLabel?: string;
  retryLabel?: string;
  onRetry?: () => Promise<void> | void;
}

export interface PromptOptions {
  title: string;
  description?: string;
  label: string;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  multiline?: boolean;
  minLength?: number;
  maxLength?: number;
  confirmLabel?: string;
  cancelLabel?: string;
  processingLabel?: string;
  tone?: DialogTone;
  validate?: (value: string) => string | null;
}

export type ActiveDialogState =
  | {
      id: string;
      kind: 'confirm_action';
      options: ConfirmActionOptions;
      resolve: (confirmed: boolean) => void;
    }
  | {
      id: string;
      kind: 'confirm';
      options: ConfirmOptions;
      resolve: (confirmed: boolean) => void;
    }
  | {
      id: string;
      kind: 'alert';
      options: AlertOptions;
      resolve: () => void;
    }
  | {
      id: string;
      kind: 'prompt';
      options: PromptOptions;
      resolve: (value: string | null) => void;
    };

interface FeedbackContextValue {
  toasts: ToastRecord[];
  activeDialog: ActiveDialogState | null;
  showToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  clearAllToasts: () => void;
  toast: {
    success: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) => string;
    error: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) => string;
    warning: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) => string;
    info: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) => string;
  };
  confirmAction: (options: ConfirmActionOptions) => Promise<boolean>;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (options: AlertOptions) => Promise<void>;
  prompt: (options: PromptOptions) => Promise<string | null>;
  closeActiveDialog: (result?: any) => void;
}

const FeedbackContext = createContext<FeedbackContextValue | undefined>(undefined);

export const FeedbackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [activeDialog, setActiveDialog] = useState<ActiveDialogState | null>(null);
  const dialogQueueRef = useRef<ActiveDialogState[]>([]);
  const activeDialogRef = useRef<ActiveDialogState | null>(null);

  activeDialogRef.current = activeDialog;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearAllToasts = useCallback(() => {
    setToasts([]);
  }, []);

  const showToast = useCallback((input: ToastInput): string => {
    const key =
      input.dedupeKey ||
      `${input.type}::${input.title || ''}::${input.message}`.trim();
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const defaultDuration =
      input.durationMs !== undefined
        ? input.durationMs
        : input.type === 'error'
          ? 7500
          : input.type === 'warning'
            ? 6000
            : 4500;

    setToasts((prev) => {
      const existingIdx = prev.findIndex((t) => (t.dedupeKey || `${t.type}::${t.title || ''}::${t.message}`.trim()) === key);
      const nextItem: ToastRecord = {
        ...input,
        dedupeKey: key,
        durationMs: defaultDuration,
        id: existingIdx >= 0 ? prev[existingIdx].id : id,
        createdAt: Date.now(),
      };
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = nextItem;
        return copy;
      }
      // Keep max 4 visible toasts so mobile viewport never overflows
      return [...prev.slice(-3), nextItem];
    });

    return id;
  }, []);

  const toast = useMemo(
    () => ({
      success: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) =>
        showToast({ type: 'success', message, ...options }),
      error: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) =>
        showToast({ type: 'error', message, ...options }),
      warning: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) =>
        showToast({ type: 'warning', message, ...options }),
      info: (message: string, options?: Partial<Omit<ToastInput, 'type' | 'message'>>) =>
        showToast({ type: 'info', message, ...options }),
    }),
    [showToast]
  );

  const enqueueOrOpenDialog = useCallback((entry: ActiveDialogState) => {
    if (!activeDialogRef.current) {
      activeDialogRef.current = entry;
      setActiveDialog(entry);
    } else {
      // Prevent exact duplicate dialog title/kind from queuing back-to-back
      const current = activeDialogRef.current;
      if (
        current.kind === entry.kind &&
        current.options.title === entry.options.title
      ) {
        if (entry.kind === 'confirm' || entry.kind === 'confirm_action') {
          entry.resolve(false);
        } else if (entry.kind === 'prompt') {
          entry.resolve(null);
        } else {
          entry.resolve();
        }
        return;
      }
      dialogQueueRef.current.push(entry);
    }
  }, []);

  const closeActiveDialog = useCallback((result?: any) => {
    const current = activeDialogRef.current;
    if (!current) return;

    const next = dialogQueueRef.current.shift() || null;
    activeDialogRef.current = next;
    setActiveDialog(next);

    if (current.kind === 'confirm_action' || current.kind === 'confirm') {
      current.resolve(Boolean(result));
    } else if (current.kind === 'prompt') {
      current.resolve(typeof result === 'string' ? result : null);
    } else {
      current.resolve();
    }
  }, []);

  const confirmAction = useCallback(
    (options: ConfirmActionOptions): Promise<boolean> => {
      return new Promise<boolean>((resolve) => {
        enqueueOrOpenDialog({
          id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'confirm_action',
          options,
          resolve,
        });
      });
    },
    [enqueueOrOpenDialog]
  );

  const confirm = useCallback(
    (options: ConfirmOptions): Promise<boolean> => {
      return new Promise<boolean>((resolve) => {
        enqueueOrOpenDialog({
          id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'confirm',
          options,
          resolve,
        });
      });
    },
    [enqueueOrOpenDialog]
  );

  const alert = useCallback(
    (options: AlertOptions): Promise<void> => {
      return new Promise<void>((resolve) => {
        enqueueOrOpenDialog({
          id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'alert',
          options,
          resolve,
        });
      });
    },
    [enqueueOrOpenDialog]
  );

  const prompt = useCallback(
    (options: PromptOptions): Promise<string | null> => {
      return new Promise<string | null>((resolve) => {
        enqueueOrOpenDialog({
          id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'prompt',
          options,
          resolve,
        });
      });
    },
    [enqueueOrOpenDialog]
  );

  const value = useMemo<FeedbackContextValue>(
    () => ({
      toasts,
      activeDialog,
      showToast,
      dismissToast,
      clearAllToasts,
      toast,
      confirmAction,
      confirm,
      alert,
      prompt,
      closeActiveDialog,
    }),
    [
      toasts,
      activeDialog,
      showToast,
      dismissToast,
      clearAllToasts,
      toast,
      confirmAction,
      confirm,
      alert,
      prompt,
      closeActiveDialog,
    ]
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
    </FeedbackContext.Provider>
  );
};

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback must be used within a FeedbackProvider');
  }
  return ctx;
}
