export interface Transaction {
	id: string;
	date: string; // ISO date (YYYY-MM-DD)
	amount: number;
	currency: string;
	description: string;
	rawDescription: string;
	categoryId?: string;
	character: TransactionCharacter;
	tags: string[];
	lockedFields?: {
		category?: boolean;
		character?: boolean;
		tags?: boolean;
	};
	reference?: string;
	transactionType?: string;
	counterAccount?: string;
	counterParty?: string;
	receiverMessage?: string;
	metadata?: Record<string, string>;
}

export type SortOption = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

export type TransactionCharacter = 'regular' | 'irregular' | 'extra';
