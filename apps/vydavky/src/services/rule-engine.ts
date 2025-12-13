import { Rule } from '../domain/rule';
import { Transaction } from '../domain/transaction';

export interface RuleApplicationOptions {
	respectLocks?: boolean;
	tagsMode?: 'merge' | 'replace';
}

export interface RuleApplicationStats {
	rulesMatched: number;
	categorySet: number;
	characterSet: number;
	tagsAdded: number;
}

export interface RuleApplicationResult {
	transactions: Transaction[];
	stats: RuleApplicationStats;
}

export function applyRules(
	transactions: Transaction[],
	rules: Rule[],
	options: RuleApplicationOptions = { respectLocks: true, tagsMode: 'merge' }
): RuleApplicationResult {
	const orderedRules = [...rules].filter((rule) => rule.enabled).sort((a, b) => a.order - b.order);
	let rulesMatched = 0;
	let categorySet = 0;
	let characterSet = 0;
	let tagsAdded = 0;

	const processed = transactions.map((transaction) => {
		let current = { ...transaction } as Transaction;

		for (const rule of orderedRules) {
			if (matchesRule(current, rule)) {
				rulesMatched += 1;
				const beforeCategory = current.categoryId;
				const beforeCharacter = current.character;
				const beforeTags = current.tags.length;
				current = applyActions(current, rule, options);
				if (beforeCategory !== current.categoryId) {
					categorySet += 1;
				}
				if (beforeCharacter !== current.character) {
					characterSet += 1;
				}
				if (current.tags.length > beforeTags) {
					tagsAdded += current.tags.length - beforeTags;
				}
			}
		}

		return current;
	});

	return {
		transactions: processed,
		stats: { rulesMatched, categorySet, characterSet, tagsAdded },
	};
}

function matchesRule(transaction: StoredTransaction, rule: Rule): boolean {
	if (rule.conditions.text?.length) {
		const textMatch = rule.conditions.text.every((condition) => matchTextCondition(transaction, condition));
		if (!textMatch) {
			return false;
		}
	}

	if (rule.conditions.amountMin !== undefined && transaction.amount < rule.conditions.amountMin) {
		return false;
	}

	if (rule.conditions.amountMax !== undefined && transaction.amount > rule.conditions.amountMax) {
		return false;
	}

	if (rule.conditions.direction) {
		const direction = transaction.amount < 0 ? 'debit' : 'credit';
		if (direction !== rule.conditions.direction) {
			return false;
		}
	}

	return true;
}

function matchTextCondition(transaction: StoredTransaction, condition: Rule['conditions']['text'][number]): boolean {
	const value = getFieldValue(transaction, condition.field);
	if (!value) {
		return false;
	}

	const haystack = value.toLowerCase();
	const needle = condition.value.toLowerCase();

	switch (condition.operator) {
		case 'contains':
			return haystack.includes(needle);
		case 'startsWith':
			return haystack.startsWith(needle);
		case 'equals':
			return haystack === needle;
		case 'regex':
			try {
				const regex = new RegExp(condition.value, 'i');
				return regex.test(value);
			} catch (error) {
				console.warn('Invalid regex in rule', condition.value, error);
				return false;
			}
		default:
			return false;
	}
}

function getFieldValue(transaction: Transaction, field: Rule['conditions']['text'][number]['field']): string {
	switch (field) {
		case 'description':
			return transaction.description;
		case 'rawDescription':
			return transaction.rawDescription;
		case 'counterParty':
			return transaction.counterParty ?? '';
		default:
			return '';
	}
}

function applyActions(transaction: Transaction, rule: Rule, options: RuleApplicationOptions): Transaction {
	let next = { ...transaction } as Transaction;

	if (rule.actions.categoryId && !isLocked(transaction, 'category', options)) {
		next = { ...next, categoryId: rule.actions.categoryId };
	}

	if (rule.actions.character && !isLocked(transaction, 'character', options)) {
		next = { ...next, character: rule.actions.character };
	}

	if (rule.actions.tags?.length && !isLocked(transaction, 'tags', options)) {
		const incoming = normalizeTags(rule.actions.tags);
		const merged = options.tagsMode === 'replace' ? incoming : mergeTags(next.tags, incoming);
		next = { ...next, tags: merged };
	}

	return next;
}

function isLocked(transaction: Transaction, field: keyof NonNullable<Transaction['lockedFields']>, options: RuleApplicationOptions): boolean {
	return options.respectLocks && Boolean(transaction.lockedFields?.[field]);
}

function normalizeTags(tags: string[]): string[] {
	const seen = new Set<string>();
	const normalized: string[] = [];
	tags.forEach((tag) => {
		const clean = tag.trim();
		if (!clean) {
			return;
		}
		const key = clean.toLowerCase();
		if (!seen.has(key)) {
			seen.add(key);
			normalized.push(clean);
		}
	});
	return normalized;
}

function mergeTags(current: string[], incoming: string[]): string[] {
	const set = new Map<string, string>();
	current.forEach((tag) => set.set(tag.toLowerCase(), tag));
	incoming.forEach((tag) => set.set(tag.toLowerCase(), tag));
	return Array.from(set.values());
}
