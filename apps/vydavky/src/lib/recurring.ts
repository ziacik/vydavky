import { Transaction } from '../domain/transaction';

export interface RecurringCandidate {
	key: string;
	counterParty?: string;
	descriptionSample: string;
	count: number;
	avgAmount: number;
	stdDev: number;
	medianIntervalDays: number;
	lastDate: string;
	confidence: number;
	tagSuggestion: string;
}

export function detectRecurring(transactions: Transaction[]): RecurringCandidate[] {
	const groups = new Map<string, Transaction[]>();

	transactions.forEach((tx) => {
		const key = normalizeKey(tx);
		if (!key) {
			return;
		}
		const arr = groups.get(key) ?? [];
		arr.push(tx);
		groups.set(key, arr);
	});

	const candidates: RecurringCandidate[] = [];
	for (const [key, list] of groups.entries()) {
		if (list.length < 3) {
			continue;
		}
		const amounts = list.map((tx) => Math.abs(tx.amount));
		const avg = average(amounts);
		const deviation = stddev(amounts, avg);
		if (avg === 0 || deviation / avg > 0.2) {
			continue;
		}
		const sortedDates = list.map((tx) => new Date(tx.date)).sort((a, b) => a.getTime() - b.getTime());
		const intervals = [] as number[];
		for (let i = 1; i < sortedDates.length; i += 1) {
			intervals.push((sortedDates[i].getTime() - sortedDates[i - 1].getTime()) / (1000 * 60 * 60 * 24));
		}
		const medianInterval = median(intervals) || 0;
		if (medianInterval > 40) {
			continue; // Too irregular
		}
		const confidence = Math.min(1, list.length / 6) * (1 - Math.min(0.5, deviation / avg));
		const sample = list[0];
		candidates.push({
			key,
			counterParty: sample.counterParty,
			descriptionSample: sample.description,
			count: list.length,
			avgAmount: round(avg),
			stdDev: round(deviation),
			medianIntervalDays: Math.round(medianInterval),
			lastDate: sortedDates[sortedDates.length - 1].toISOString().slice(0, 10),
			confidence,
			tagSuggestion: `${sample.counterParty ?? sample.description} subscription`.trim(),
		});
	}

	return candidates.sort((a, b) => b.confidence - a.confidence);
}

function normalizeKey(tx: Transaction): string {
	return (tx.counterParty || tx.description || '').trim().toLowerCase();
}

function average(values: number[]): number {
	return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function stddev(values: number[], mean: number): number {
	const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
	return Math.sqrt(variance);
}

function median(values: number[]): number {
	if (!values.length) {
		return 0;
	}
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function round(value: number): number {
	return Math.round(value * 100) / 100;
}
