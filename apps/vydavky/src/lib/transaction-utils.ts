import { Category } from '../domain/category';
import { SortOption, TransactionCharacter } from '../domain/transaction';
import { StoredTransaction } from '../services/transaction-storage';

export interface TransactionFilters {
	sort: SortOption;
	dateFrom?: string;
	dateTo?: string;
	categoryId?: string;
	character?: TransactionCharacter | 'all';
	tagQuery?: string;
}

export function filterTransactions(transactions: StoredTransaction[], filters: TransactionFilters): StoredTransaction[] {
	return transactions.filter((transaction) => {
		if (filters.dateFrom && transaction.date < filters.dateFrom) {
			return false;
		}
		if (filters.dateTo && transaction.date > filters.dateTo) {
			return false;
		}
		if (filters.categoryId && transaction.categoryId !== filters.categoryId) {
			return false;
		}
		if (filters.character && filters.character !== 'all' && transaction.character !== filters.character) {
			return false;
		}
		if (filters.tagQuery) {
			const queries = filters.tagQuery
				.split(',')
				.map((tag) => tag.trim().toLowerCase())
				.filter(Boolean);
			if (queries.length && !queries.every((tag) => transaction.tags.some((existing) => existing.toLowerCase() === tag))) {
				return false;
			}
		}
		return true;
	});
}

export function sortTransactions(transactions: StoredTransaction[], sort: SortOption): StoredTransaction[] {
	const next = [...transactions];
	return next.sort((a, b) => {
		switch (sort) {
			case 'date-asc':
				return a.date.localeCompare(b.date);
			case 'date-desc':
				return b.date.localeCompare(a.date);
			case 'amount-asc':
				return a.amount - b.amount;
			case 'amount-desc':
			default:
				return b.amount - a.amount;
		}
	});
}

export interface SummaryRow {
	categoryId?: string;
	name: string;
	color?: string;
	total: number;
}

export interface SummaryResult {
	totalSpent: number;
	baselineSpent: number;
	extraSpent: number;
	categoryRows: SummaryRow[];
}

export function summarizeTransactions(transactions: StoredTransaction[], categories: Category[]): SummaryResult {
	const summary = transactions.reduce(
		(acc, transaction) => {
			if (transaction.amount < 0) {
				const spend = Math.abs(transaction.amount);
				acc.totalSpent += spend;
				if (transaction.character === 'extra') {
					acc.extraSpent += spend;
				} else {
					acc.baselineSpent += spend;
				}

				const key = transaction.categoryId ?? '__uncategorized__';
				acc.byCategory.set(key, (acc.byCategory.get(key) ?? 0) + spend);
			}
			return acc;
		},
		{ totalSpent: 0, baselineSpent: 0, extraSpent: 0, byCategory: new Map<string, number>() }
	);

	const categoryLookup = new Map(categories.map((category) => [category.id, category] as const));
	const rows: SummaryRow[] = Array.from(summary.byCategory.entries())
		.map(([categoryId, total]) => {
			const actualId = categoryId === '__uncategorized__' ? undefined : categoryId;
			const category = actualId ? categoryLookup.get(actualId) : undefined;
			return {
				categoryId: category?.id,
				name: category?.name ?? 'Nezaradené',
				color: category?.color,
				total,
			};
		})
		.sort((a, b) => b.total - a.total);

	return {
		totalSpent: round(summary.totalSpent),
		baselineSpent: round(summary.baselineSpent),
		extraSpent: round(summary.extraSpent),
		categoryRows: rows,
	};
}

function round(value: number): number {
	return Math.round(value * 100) / 100;
}
