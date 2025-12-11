export interface Category {
	id: string;
	name: string;
	color?: string;
	order?: number;
}

export const defaultCategories: Category[] = [
	{ id: 'food', name: 'Jedlo', color: '#f97316', order: 1 },
	{ id: 'housing', name: 'Bývanie', color: '#6366f1', order: 2 },
	{ id: 'transport', name: 'Doprava', color: '#0ea5e9', order: 3 },
	{ id: 'kids', name: 'Deti', color: '#ec4899', order: 4 },
	{ id: 'fun', name: 'Voľný čas', color: '#22c55e', order: 5 },
	{ id: 'other', name: 'Ostatné', color: '#94a3b8', order: 6 },
];
