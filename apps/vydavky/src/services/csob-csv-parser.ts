import { parseCsv } from '../lib/csv';
import { Transaction } from '../domain/transaction';

const HEADER_ORDER = [
	'datum zauctovania',
	'suma',
	'mena',
	'referencia platitela',
	'typ transakcie',
	'cislo uctu protistrany',
	'banka protistrany',
	'nazov protistrany',
	'informacia pre prijemcu',
	'doplnujuce udaje',
] as const;

type HeaderKey = (typeof HEADER_ORDER)[number];

interface HeaderIndexMap {
	[key: string]: number;
}

export class CsvParseError extends Error {}

export interface CsvParseResult {
	transactions: Transaction[];
	sourceName?: string;
}

export function parseCsobCsv(content: string, sourceName?: string): CsvParseResult {
	const rows = parseCsv(content)
		.map((row) => row.map((cell) => cell.trim()))
		.filter((row) => row.some((cell) => cell.length));

	const headerIndex = rows.findIndex((row) => matchesHeader(row));
	if (headerIndex === -1) {
		throw new CsvParseError('CSV header not found. Make sure you selected a CSOB export.');
	}

	const headerRow = rows[headerIndex];
	const headerMap = buildHeaderIndex(headerRow);
	const transactions: Transaction[] = [];

	rows.slice(headerIndex + 1).forEach((row, index) => {
		const transaction = toTransaction(row, headerMap, index + headerIndex + 2);
		if (transaction) {
			transactions.push(transaction);
		}
	});

	if (!transactions.length) {
		throw new CsvParseError('No transactions found in the CSV.');
	}

	return { transactions, sourceName };
}

function matchesHeader(row: string[]): boolean {
	if (row.length < HEADER_ORDER.length) {
		return false;
	}

	return HEADER_ORDER.every((expected, index) => row[index]?.toLowerCase() === expected);
}

function buildHeaderIndex(row: string[]): HeaderIndexMap {
	return row.reduce<HeaderIndexMap>((acc, value, index) => {
		acc[value.toLowerCase()] = index;
		return acc;
	}, {});
}

function toTransaction(row: string[], headerMap: HeaderIndexMap, lineNumber: number): Transaction | null {
	const dateValue = pick(row, headerMap, 'datum zauctovania');
	const amountValue = pick(row, headerMap, 'suma');
	const currency = pick(row, headerMap, 'mena');

	if (!dateValue || !amountValue || !currency) {
		return null;
	}

	const reference = pick(row, headerMap, 'referencia platitela');
	const transactionType = pick(row, headerMap, 'typ transakcie');
	const counterAccount = pick(row, headerMap, 'cislo uctu protistrany');
	const counterParty = pick(row, headerMap, 'nazov protistrany');
	const receiverMessage = pick(row, headerMap, 'informacia pre prijemcu');
	const misc = pick(row, headerMap, 'doplnujuce udaje');

	const dateIso = parseDate(dateValue, lineNumber);
	const amount = parseNumber(amountValue, lineNumber);

	const description = buildDescription({ transactionType, counterParty, receiverMessage, misc });
	const rawDescription = buildRawDescription({
		reference,
		transactionType,
		counterAccount,
		counterParty,
		receiverMessage,
		misc,
	});

	return {
		id: createId(),
		date: dateIso,
		amount,
		currency,
		description,
		rawDescription,
		character: 'regular',
		tags: [],
		reference,
		transactionType,
		counterAccount,
		counterParty,
		receiverMessage,
		metadata: { lineNumber: String(lineNumber) },
	};
}

function pick(row: string[], headerMap: HeaderIndexMap, header: HeaderKey): string {
	const index = headerMap[header];
	return typeof index === 'number' ? row[index] ?? '' : '';
}

function parseDate(value: string, lineNumber: number): string {
	const [day, month, year] = value.split('.').filter(Boolean);
	if (!day || !month || !year) {
		throw new CsvParseError(`Invalid date "${value}" on line ${lineNumber}.`);
	}

	const date = new Date(Number(year), Number(month) - 1, Number(day));
	if (Number.isNaN(date.getTime())) {
		throw new CsvParseError(`Invalid date "${value}" on line ${lineNumber}.`);
	}

	return date.toISOString().slice(0, 10);
}

function parseNumber(value: string, lineNumber: number): number {
	const normalized = value.replace(/\s/g, '').replace(',', '.');
	const amount = Number(normalized);
	if (Number.isNaN(amount)) {
		throw new CsvParseError(`Invalid amount "${value}" on line ${lineNumber}.`);
	}

	return amount;
}

interface DescriptionParts {
	transactionType?: string;
	counterParty?: string;
	receiverMessage?: string;
	misc?: string;
}

interface RawDescriptionParts extends DescriptionParts {
	reference?: string;
	counterAccount?: string;
}

function buildDescription(parts: DescriptionParts): string {
	const main = [parts.transactionType, parts.counterParty].filter(Boolean).join(' · ');
	return main || parts.receiverMessage || parts.misc || 'Transaction';
}

function buildRawDescription(parts: RawDescriptionParts): string {
	return [
		parts.reference,
		parts.transactionType,
		parts.counterAccount,
		parts.counterParty,
		parts.receiverMessage,
		parts.misc,
	]
		.filter(Boolean)
		.join(' | ');
}

function createId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}

	return Math.random().toString(36).slice(2);
}
