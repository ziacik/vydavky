import { useState } from 'react';
import { Category } from '../domain/category';
import { TransactionCharacter } from '../domain/transaction';
import { TransactionMutation } from '../services/transaction-storage';

const CHARACTER_OPTIONS: { value: TransactionCharacter; label: string }[] = [
	{ value: 'regular', label: 'Bežné' },
	{ value: 'irregular', label: 'Nepravidelné' },
	{ value: 'extra', label: 'Extra' },
];

export interface BulkEditBarProps {
	selectedCount: number;
	categories: Category[];
	onApply: (mutation: TransactionMutation) => void;
	onClear: () => void;
}

export function BulkEditBar({ selectedCount, categories, onApply, onClear }: BulkEditBarProps) {
	const [categoryValue, setCategoryValue] = useState('');
	const [characterValue, setCharacterValue] = useState('');
	const [tagsValue, setTagsValue] = useState('');

	const handleApply = () => {
		const mutation: TransactionMutation = {};
		if (categoryValue) {
			mutation.categoryId = categoryValue === '__clear__' ? null : categoryValue;
		}
		if (characterValue) {
			mutation.character = characterValue as TransactionCharacter;
		}
		const tags = parseTags(tagsValue);
		if (tags.length) {
			mutation.addTags = tags;
		}

		if (!Object.keys(mutation).length) {
			return;
		}

		onApply(mutation);
		setCategoryValue('');
		setCharacterValue('');
		setTagsValue('');
	};

	return (
		<div className="bulk-edit-bar">
			<div>
				<strong>{selectedCount}</strong> vybraných transakcií
			</div>
			<div className="bulk-controls">
				<label>
					Kategória
					<select value={categoryValue} onChange={(event) => setCategoryValue(event.target.value)}>
						<option value="">Bez zmeny</option>
						<option value="__clear__">Vyčistiť</option>
						{categories.map((category) => (
							<option key={category.id} value={category.id}>
								{category.name}
							</option>
						))}
					</select>
				</label>
				<label>
					Charakter
					<select value={characterValue} onChange={(event) => setCharacterValue(event.target.value)}>
						<option value="">Bez zmeny</option>
						{CHARACTER_OPTIONS.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
				</label>
				<label>
					Pridať značky
					<input type="text" placeholder="tag1, tag2" value={tagsValue} onChange={(event) => setTagsValue(event.target.value)} />
				</label>
			</div>
			<div className="bulk-actions">
				<button type="button" onClick={handleApply}>
					Použiť
				</button>
				<button type="button" className="ghost" onClick={onClear}>
					Zrušiť výber
				</button>
			</div>
		</div>
	);
}

function parseTags(value: string): string[] {
	return value
		.split(',')
		.map((tag) => tag.trim())
		.filter(Boolean);
}
