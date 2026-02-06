import { writable } from 'svelte/store';

export interface ToastAction {
	label: string;
	onclick: () => void;
}

export interface Toast {
	id: string;
	variant: 'success' | 'error' | 'warning' | 'info';
	title: string;
	description?: string;
	duration: number;
	action?: ToastAction;
}

export type ToastOptions = Omit<Toast, 'id' | 'duration'> & { duration?: number };

const DEFAULT_DURATION = 5000;

function createToastStore() {
	const { subscribe, update } = writable<Toast[]>([]);

	function addToast(options: ToastOptions): string {
		const id = crypto.randomUUID();
		const toast: Toast = {
			...options,
			id,
			duration: options.duration ?? DEFAULT_DURATION
		};
		update((toasts) => [...toasts, toast]);
		return id;
	}

	function removeToast(id: string) {
		update((toasts) => toasts.filter((t) => t.id !== id));
	}

	return { subscribe, addToast, removeToast };
}

export const toastStore = createToastStore();
