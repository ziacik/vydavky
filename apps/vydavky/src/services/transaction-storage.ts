import { Category, defaultCategories } from '../domain/category';
import { Transaction, TransactionCharacter } from '../domain/transaction';

const STORAGE_KEY = 'vydavky.transactions';
const CURRENT_VERSION = 2;

export interface ImportSession {
	id: string;
	importedAt: string; // ISO datetime
	sourceName?: string;
}

export interface StoredTransaction extends Transaction {
	importId: string;
}

interface PersistedData {
	version: number;
	imports: ImportSession[];
	transactions: StoredTransaction[];
	categories: Category[];
}

const listeners = new Set<() => void>();

export interface SaveImportResult {
	importSession: ImportSession | null;
	storedTransactions: StoredTransaction[];
	skipped: number;
}

export interface TransactionMutation {
	categoryId?: string | null;
	character?: TransactionCharacter;
	setTags?: string[];
	addTags?: string[];
	removeTags?: string[];
}

export function saveImport(params: { transactions: Transaction[]; sourceName?: string }): SaveImportResult {
	const data = loadData();
	const existingFingerprints = new Set(data.transactions.map((transaction) => fingerprint(transaction)));

	const uniqueTransactions: Transaction[] = [];
	let skipped = 0;

	params.transactions.forEach((transaction) => {
		const normalized = ensureTransactionDefaults(transaction);
		const key = fingerprint(normalized);
		if (existingFingerprints.has(key)) {
			skipped += 1;
			return;
		}

		existingFingerprints.add(key);
		uniqueTransactions.push(normalized);
	});

	if (!uniqueTransactions.length) {
		return { importSession: null, storedTransactions: [], skipped };
	}

	const importSession: ImportSession = {
		id: createId(),
		importedAt: new Date().toISOString(),
		sourceName: params.sourceName,
	};

	const storedTransactions = uniqueTransactions.map<StoredTransaction>((transaction) => ({
		...transaction,
		importId: importSession.id,
	}));

	const updated: PersistedData = {
		...data,
		imports: [...data.imports, importSession],
		transactions: [...data.transactions, ...storedTransactions],
	};

	persist(updated);

	return { importSession, storedTransactions, skipped };
}

export function getTransactions(): StoredTransaction[] {
	return loadData().transactions;
}

export function getImports(): ImportSession[] {
	return loadData().imports;
}

export function getCategories(): Category[] {
	return loadData().categories;
}

export function createCategory(name: string, color?: string): Category {
	const data = loadData();
	const category: Category = {
		id: createId(),
		name: name.trim() || 'Nezaradené',
		color: color ?? pickColor(data.categories.length),
		order: data.categories.length + 1,
	};

	const updated: PersistedData = {
		...data,
		categories: [...data.categories, category],
	};

	persist(updated);
	return category;
}

export function updateCategory(id: string, updates: Partial<Omit<Category, 'id'>>): Category | null {
	const data = loadData();
	const categories = data.categories.map((category) => (category.id === id ? { ...category, ...updates } : category));
	const updatedCategory = categories.find((category) => category.id === id) ?? null;
	if (!updatedCategory) {
		return null;
	}

	persist({ ...data, categories });
	return updatedCategory;
}

export function deleteCategory(id: string): void {
	const data = loadData();
	const categories = data.categories.filter((category) => category.id !== id);
	const transactions = data.transactions.map((transaction) =>
		transaction.categoryId === id ? { ...transaction, categoryId: undefined } : transaction
	);

	persist({ ...data, categories, transactions });
}

export function updateTransaction(id: string, mutation: TransactionMutation): StoredTransaction | null {
	const data = loadData();
	let updatedTransaction: StoredTransaction | null = null;
	const transactions = data.transactions.map((transaction) => {
		if (transaction.id !== id) {
			return transaction;
		}

		updatedTransaction = applyMutation(transaction, mutation);
		return updatedTransaction;
	});

	if (!updatedTransaction) {
		return null;
	}

	persist({ ...data, transactions });
	return updatedTransaction;
}

export function bulkUpdateTransactions(ids: string[], mutation: TransactionMutation): StoredTransaction[] {
	if (!ids.length) {
		return [];
	}

	const data = loadData();
	const idSet = new Set(ids);
	const updated: StoredTransaction[] = [];
	const transactions = data.transactions.map((transaction) => {
		if (!idSet.has(transaction.id)) {
			return transaction;
		}

		const next = applyMutation(transaction, mutation);
		updated.push(next);
		return next;
	});

	persist({ ...data, transactions });
	return updated;
}

export function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function applyMutation(transaction: StoredTransaction, mutation: TransactionMutation): StoredTransaction {
	let nextTags = transaction.tags;

	if (mutation.setTags) {
		nextTags = normalizeTags(mutation.setTags);
	} else {
		if (mutation.addTags?.length) {
			nextTags = mergeTags(nextTags, mutation.addTags);
		}
		if (mutation.removeTags?.length) {
			nextTags = nextTags.filter((tag) => !mutation.removeTags?.some((remove) => equalTag(remove, tag)));
		}
	}

	return {
		...transaction,
		categoryId: mutation.categoryId === null ? undefined : mutation.categoryId ?? transaction.categoryId,
		character: mutation.character ?? transaction.character,
		tags: nextTags,
	};
}

function mergeTags(existing: string[], incoming: string[]): string[] {
	const normalizedExisting = normalizeTags(existing);
	const set = new Map<string, string>();
	normalizedExisting.forEach((tag) => set.set(tag.toLowerCase(), tag));

	normalizeTags(incoming).forEach((tag) => {
		set.set(tag.toLowerCase(), tag);
	});

	return Array.from(set.values());
}

function normalizeTags(tags: string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	tags.forEach((raw) => {
		const tag = raw.trim();
		if (!tag) {
			return;
		}
		const key = tag.toLowerCase();
		if (!seen.has(key)) {
			seen.add(key);
			result.push(tag);
		}
	});
	return result;
}

function ensureTransactionDefaults(transaction: Transaction): Transaction {
	return {
		...transaction,
		character: transaction.character ?? 'regular',
		tags: transaction.tags ?? [],
	};
}

function loadData(): PersistedData {
	if (!isStorageAvailable()) {
		return createInitialData();
	}

	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		const parsed = raw ? (JSON.parse(raw) as Partial<PersistedData>) : undefined;
		const { data, changed } = migrateData(parsed);
		if (changed) {
			persist(data, { silent: true });
		}
		return data;
	} catch (error) {
		console.error('Unable to read stored transactions', error);
		return createInitialData();
	}
}

function migrateData(input?: Partial<PersistedData>): { data: PersistedData; changed: boolean } {
	let changed = false;
	let data: PersistedData;

	if (!input) {
		data = createInitialData();
		changed = true;
	} else {
		const categories = input.categories?.length ? input.categories : cloneDefaultCategories();
		changed = !input.categories?.length;
		const transactions = (input.transactions ?? []).map((transaction) => ensureTransactionDefaults(transaction));
		if ((input.transactions ?? []).some((transaction) => !('character' in transaction) || !('tags' in transaction))) {
			changed = true;
		}

		const version = input.version ?? 1;
		changed = changed || version !== CURRENT_VERSION;

		data = {
			version: CURRENT_VERSION,
			imports: input.imports ?? [],
			transactions,
			categories,
		};
	}

	return { data, changed };
}

function createInitialData(): PersistedData {
	return {
		version: CURRENT_VERSION,
		imports: [],
		transactions: [],
		categories: cloneDefaultCategories(),
	};
}

function cloneDefaultCategories(): Category[] {
	return defaultCategories.map((category) => ({ ...category }));
}

function persist(data: PersistedData, options?: { silent?: boolean }) {
	if (!isStorageAvailable()) {
		console.warn('Storage is not available; data will not be persisted.');
		return;
	}

	localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
	if (!options?.silent) {
		notify();
	}
}

function notify() {
	listeners.forEach((listener) => {
		try {
			listener();
		} catch (error) {
			console.error('transaction-storage listener failed', error);
		}
	});
}

function isStorageAvailable(): boolean {
	return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function createId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}

	return Math.random().toString(36).slice(2);
}

function fingerprint(transaction: Transaction | StoredTransaction): string {
	return JSON.stringify([
		transaction.date,
		transaction.amount.toFixed(2),
		transaction.currency,
		transaction.reference ?? '',
		transaction.transactionType ?? '',
		transaction.counterAccount ?? '',
		transaction.counterParty ?? '',
		transaction.receiverMessage ?? '',
		transaction.rawDescription,
		transaction.description,
	]);
}

function pickColor(index: number): string {
	const palette = ['#f97316', '#6366f1', '#0ea5e9', '#f43f5e', '#22c55e', '#eab308', '#8b5cf6'];
	return palette[index % palette.length];
}

function equalTag(a: string, b: string): boolean {
	return a.trim().toLowerCase() === b.trim().toLowerCase();
}
