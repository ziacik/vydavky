import { TransactionCharacter } from './transaction';

export type TextField = 'description' | 'rawDescription' | 'counterParty';

export type TextOperator = 'contains' | 'startsWith' | 'equals' | 'regex';

export interface TextCondition {
	field: TextField;
	operator: TextOperator;
	value: string;
}

export interface RuleConditions {
	text?: TextCondition[];
	amountMin?: number;
	amountMax?: number;
	direction?: 'debit' | 'credit';
}

export interface RuleActions {
	categoryId?: string;
	character?: TransactionCharacter;
	tags?: string[];
}

export interface Rule {
	id: string;
	name: string;
	enabled: boolean;
	order: number;
	conditions: RuleConditions;
	actions: RuleActions;
}
