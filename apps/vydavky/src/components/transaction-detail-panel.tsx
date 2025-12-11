import { ChangeEvent, KeyboardEvent, useEffect, useState } from 'react';
import { Category } from '../domain/category';
import { TransactionCharacter } from '../domain/transaction';
import { StoredTransaction, updateTransaction } from '../services/transaction-storage';

const CHARACTER_LABELS: Record<TransactionCharacter, string> = {
	regular: 'Bežné',
	irregular: 'Nepravidelné',
	extra: 'Extra',
};

export interface TransactionDetailPanelProps {
	transaction: StoredTransaction | null;
	categories: Category[];
	availableCharacters: TransactionCharacter[];
}

export function TransactionDetailPanel({ transaction, categories, availableCharacters }: TransactionDetailPanelProps) {
	const [tagDraft, setTagDraft] = useState('');

	useEffect(() => {
		setTagDraft('');
	}, [transaction?.id]);

	if (!transaction) {
		return (
			<aside className="transaction-detail empty">
				<h3>Detail transakcie</h3>
				<p className="muted">Vyber transakciu zľava.</p>
			</aside>
		);
	}

	const handleCategoryChange = (event: ChangeEvent<HTMLSelectElement>) => {
		const value = event.target.value || null;
		updateTransaction(transaction.id, { categoryId: value });
	};

	const handleCharacterChange = (event: ChangeEvent<HTMLSelectElement>) => {
		updateTransaction(transaction.id, { character: event.target.value as TransactionCharacter });
	};

	const handleAddTag = () => {
		const value = tagDraft.trim();
		if (!value) {
			return;
		}
		updateTransaction(transaction.id, { addTags: [value] });
		setTagDraft('');
	};

	const handleTagKey = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === 'Enter') {
			event.preventDefault();
			handleAddTag();
		}
	};

	const handleRemoveTag = (tag: string) => {
		updateTransaction(transaction.id, { removeTags: [tag] });
	};

	return (
		<aside className="transaction-detail">
			<h3>Detail transakcie</h3>
			<div className="detail-card">
				<div>
					<p className="muted small">Suma</p>
					<p className={transaction.amount < 0 ? 'value negative' : 'value positive'}>
						{transaction.amount.toFixed(2)} {transaction.currency}
					</p>
				</div>
				<div>
					<p className="muted small">Dátum</p>
					<p className="value">{transaction.date}</p>
				</div>
			</div>

			<div className="form-control">
				<label htmlFor="detail-category">Kategória</label>
				<select id="detail-category" value={transaction.categoryId ?? ''} onChange={handleCategoryChange}>
					<option value="">Nezaradené</option>
					{categories.map((category) => (
						<option key={category.id} value={category.id}>
							{category.name}
						</option>
					))}
				</select>
			</div>

			<div className="form-control">
				<label htmlFor="detail-character">Charakter</label>
				<select id="detail-character" value={transaction.character} onChange={handleCharacterChange}>
					{availableCharacters.map((character) => (
						<option key={character} value={character}>
							{CHARACTER_LABELS[character]}
						</option>
					))}
				</select>
			</div>

			<div className="form-control">
				<label>Značky / projekty</label>
				<div className="tags-grid">
					{transaction.tags.length ? (
						<ul className="tags">
							{transaction.tags.map((tag) => (
								<li key={tag}>
									<span>{tag}</span>
									<button type="button" onClick={() => handleRemoveTag(tag)} aria-label={`Remove ${tag}`}>
										×
									</button>
								</li>
							))}
						</ul>
					) : (
						<p className="muted small">Žiadne značky</p>
					)}
				</div>
				<div className="tag-input">
					<input
						type="text"
						placeholder="napr. dovolenka 2024"
						value={tagDraft}
						onChange={(event) => setTagDraft(event.target.value)}
						onKeyDown={handleTagKey}
					/>
					<button type="button" onClick={handleAddTag}>
						Pridať
					</button>
				</div>
			</div>

			<div className="detail-meta">
				<p className="muted small">Popis</p>
				<p>{transaction.description}</p>
				{transaction.rawDescription ? (
					<>
						<p className="muted small">Debug info</p>
						<p className="small">{transaction.rawDescription}</p>
					</>
				) : null}
			</div>
		</aside>
	);
}
