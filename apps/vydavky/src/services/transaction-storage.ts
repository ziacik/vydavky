import { Category, defaultCategories } from '../domain/category';
import { Rule } from '../domain/rule';
import { Transaction, TransactionCharacter } from '../domain/transaction';
import { applyRules } from './rule-engine';

const STORAGE_KEY = 'vydavky.transactions';
const CURRENT_VERSION = 3;

export interface ImportSession {
	id: string;
	importedAt: string; // ISO datetime
	sourceName?: string;
	originalCount?: number;
	importedCount?: number;
	duplicateCount?: number;
	ruleMatches?: number;
}

export interface StoredTransaction extends Transaction {
	importId: string;
}

interface PersistedData {
	version: number;
	imports: ImportSession[];
	transactions: StoredTransaction[];
	categories: Category[];
	rules: Rule[];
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

export interface ImportAnalysis {
	unique: Transaction[];
	duplicates: Transaction[];
	duplicateCount: number;
	fingerprints: string[];
}

export function analyzeImport(transactions: Transaction[]): ImportAnalysis {
	const data = loadData();
	const existingFingerprints = new Set(data.transactions.map((transaction) => fingerprint(transaction)));
	const unique: Transaction[] = [];
	const duplicates: Transaction[] = [];
	const fingerprints: string[] = [];

	transactions.forEach((transaction) => {
		const normalized = ensureTransactionDefaults(transaction);
		const key = fingerprint(normalized);
		if (existingFingerprints.has(key)) {
			duplicates.push(normalized);
		} else {
			unique.push(normalized);
			existingFingerprints.add(key);
		}
		fingerprints.push(key);
	});

	return { unique, duplicates, duplicateCount: duplicates.length, fingerprints };
}

export function saveImport(params: {
	transactions: Transaction[];
	sourceName?: string;
	stats?: { ruleMatches?: number; duplicateCount?: number; originalCount?: number };
}): SaveImportResult {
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
		importedCount: uniqueTransactions.length,
		duplicateCount: params.stats?.duplicateCount ?? skipped,
		originalCount: params.stats?.originalCount ?? params.transactions.length,
		ruleMatches: params.stats?.ruleMatches ?? 0,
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

export function getRules(): Rule[] {
	return loadData().rules;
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

export function createRule(rule: Omit<Rule, 'id' | 'order'>): Rule {
	const data = loadData();
	const nextRule: Rule = { ...rule, id: createId(), order: rule.order ?? data.rules.length + 1 };
	const rules = [...data.rules, nextRule].map((r, index) => ({ ...r, order: index + 1 }));
	persist({ ...data, rules });
	return nextRule;
}

export function updateRule(id: string, updates: Partial<Omit<Rule, 'id'>>): Rule | null {
	const data = loadData();
	const rules = data.rules.map((rule) => (rule.id === id ? { ...rule, ...updates } : rule));
	const updated = rules.find((rule) => rule.id === id) ?? null;
	if (!updated) {
		return null;
	}
	persist({ ...data, rules });
	return updated;
}

export function deleteRule(id: string): void {
	const data = loadData();
	const rules = data.rules.filter((rule) => rule.id !== id).map((rule, index) => ({ ...rule, order: index + 1 }));
	persist({ ...data, rules });
}

export function reorderRule(id: string, direction: 'up' | 'down'): Rule[] {
	const data = loadData();
	const rules = [...data.rules].sort((a, b) => a.order - b.order);
	const index = rules.findIndex((rule) => rule.id === id);
	if (index === -1) {
		return rules;
	}
	const targetIndex = direction === 'up' ? index - 1 : index + 1;
	if (targetIndex < 0 || targetIndex >= rules.length) {
		return rules;
	}
	const temp = rules[index];
	rules[index] = rules[targetIndex];
	rules[targetIndex] = temp;
	const normalized = rules.map((rule, idx) => ({ ...rule, order: idx + 1 }));
	persist({ ...data, rules: normalized });
	return normalized;
}

export function applyRulesToAll(options?: { respectLocks?: boolean }): { updated: number; stats: ReturnType<typeof applyRules>['stats'] } {
	const data = loadData();
	const { transactions, stats } = applyRules(data.transactions, data.rules, {
		respectLocks: options?.respectLocks ?? true,
	});
	persist({ ...data, transactions });
	return { updated: transactions.length, stats };
}

export function updateTransaction(id: string, mutation: TransactionMutation): StoredTransaction | null {
	const data = loadData();
	let updatedTransaction: StoredTransaction | null = null;
	const transactions = data.transactions.map((transaction) => {
		if (transaction.id !== id) {
			return transaction;
		}

		updatedTransaction = applyMutation(transaction, mutation, true);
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

		const next = applyMutation(transaction, mutation, true);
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

function applyMutation(transaction: StoredTransaction, mutation: TransactionMutation, lockFields = false): StoredTransaction {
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

	const lockedFields = { ...(transaction.lockedFields ?? {}) };

	if (lockFields) {
		if ('categoryId' in mutation) {
			lockedFields.category = true;
		}
		if (mutation.character) {
			lockedFields.character = true;
		}
		if (mutation.setTags || mutation.addTags || mutation.removeTags) {
			lockedFields.tags = true;
		}
	}

	return {
		...transaction,
		categoryId: mutation.categoryId === null ? undefined : mutation.categoryId ?? transaction.categoryId,
		character: mutation.character ?? transaction.character,
		tags: nextTags,
		lockedFields: Object.keys(lockedFields).length ? lockedFields : transaction.lockedFields,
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

export function ensureTransactionDefaults(transaction: Transaction): Transaction {
	return {
		...transaction,
		character: transaction.character ?? 'regular',
		tags: transaction.tags ?? [],
		lockedFields: transaction.lockedFields ?? {},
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
		const rules = input.rules ?? [];
		changed = !input.categories?.length || !input.rules;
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
			rules,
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
		rules: [],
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

export function createId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}

	return Math.random().toString(36).slice(2);
}

export function fingerprint(transaction: Transaction | StoredTransaction): string {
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
