import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { BulkEditBar } from '../components/bulk-edit-bar';
import { TransactionDetailPanel } from '../components/transaction-detail-panel';
import { Category } from '../domain/category';
import { SortOption, TransactionCharacter } from '../domain/transaction';
import {
	StoredTransaction,
	TransactionMutation,
	bulkUpdateTransactions,
	getCategories,
	getTransactions,
	subscribe,
} from '../services/transaction-storage';
import { TransactionFilters, filterTransactions, sortTransactions } from '../lib/transaction-utils';

const CHARACTER_LABELS: Record<TransactionCharacter, string> = {
	regular: 'Bežné',
	irregular: 'Nepravidelné',
	extra: 'Extra',
};

const sortOptions: Record<SortOption, string> = {
	'amount-asc': 'Suma ↑',
	'amount-desc': 'Suma ↓',
	'date-asc': 'Dátum ↑',
	'date-desc': 'Dátum ↓',
};

const characters: (TransactionCharacter | 'all')[] = ['all', 'regular', 'irregular', 'extra'];

const dateFormatter = new Intl.DateTimeFormat('sk-SK', {
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
});

const amountFormatter = new Intl.NumberFormat('sk-SK', {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});

export function TransactionsPage() {
	const [transactions, setTransactions] = useState<StoredTransaction[]>([]);
	const [categories, setCategories] = useState<Category[]>([]);
	const [filters, setFilters] = useState<TransactionFilters>({ sort: 'date-desc', character: 'all' });
	const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
	const [activeId, setActiveId] = useState<string | null>(null);

	useEffect(() => {
		const load = () => {
			setTransactions(getTransactions());
			setCategories(getCategories());
		};
		load();
		return subscribe(load);
	}, []);

	useEffect(() => {
		setSelectedIds((current) => {
			const next = new Set<string>();
			const available = new Set(transactions.map((transaction) => transaction.id));
			current.forEach((id) => {
				if (available.has(id)) {
					next.add(id);
				}
			});
			return next;
		});

		if (activeId && !transactions.some((transaction) => transaction.id === activeId)) {
			setActiveId(null);
		}
	}, [transactions, activeId]);

	const filtered = useMemo(() => filterTransactions(transactions, filters), [transactions, filters]);
	const sorted = useMemo(() => sortTransactions(filtered, filters.sort), [filtered, filters.sort]);
	const activeTransaction = transactions.find((transaction) => transaction.id === activeId) ?? null;
	const categoryLookup = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
	const allVisibleSelected = sorted.length > 0 && sorted.every((transaction) => selectedIds.has(transaction.id));

	const handleFilterChange = (patch: Partial<TransactionFilters>) => {
		setFilters((current) => ({ ...current, ...patch }));
	};

	const handleSortChange = (event: ChangeEvent<HTMLSelectElement>) => {
		handleFilterChange({ sort: event.target.value as SortOption });
	};

	const handleDateChange = (event: ChangeEvent<HTMLInputElement>) => {
		const { name, value } = event.target;
		handleFilterChange({ [name]: value || undefined } as Partial<TransactionFilters>);
	};

	const handleCategoryFilter = (event: ChangeEvent<HTMLSelectElement>) => {
		handleFilterChange({ categoryId: event.target.value || undefined });
	};

	const handleCharacterFilter = (event: ChangeEvent<HTMLSelectElement>) => {
		const character = event.target.value as TransactionCharacter | 'all';
		handleFilterChange({ character });
	};

	const handleTagFilter = (event: ChangeEvent<HTMLInputElement>) => {
		handleFilterChange({ tagQuery: event.target.value || undefined });
	};

	const toggleSelect = (transactionId: string) => {
		setSelectedIds((current) => {
			const next = new Set(current);
			if (next.has(transactionId)) {
				next.delete(transactionId);
			} else {
				next.add(transactionId);
			}
			return next;
		});
	};

	const handleSelectAll = (event: ChangeEvent<HTMLInputElement>) => {
		if (event.target.checked) {
			setSelectedIds((current) => {
				const next = new Set(current);
				sorted.forEach((transaction) => next.add(transaction.id));
				return next;
			});
		} else {
			setSelectedIds((current) => {
				const next = new Set(current);
				sorted.forEach((transaction) => next.delete(transaction.id));
				return next;
			});
		}
	};

	const handleBulkApply = (mutation: TransactionMutation) => {
		bulkUpdateTransactions(Array.from(selectedIds), mutation);
	};

	const clearSelection = () => setSelectedIds(new Set());

	const handleRowClick = (transactionId: string) => {
		setActiveId((current) => (current === transactionId ? null : transactionId));
	};

	return (
		<section>
			<header className="section-header">
				<div>
					<p className="eyebrow">Transakcie</p>
					<h1>Spravuj výdavky</h1>
					<p className="muted">
						{sorted.length ? `${sorted.length} z ${transactions.length} transakcií po filtrovaní` : 'Žiadne transakcie nezodpovedajú filtru'}
					</p>
				</div>
				<div className="sort-control">
					<label htmlFor="sort">Zoradiť podľa</label>
					<select id="sort" value={filters.sort} onChange={handleSortChange}>
						{(Object.keys(sortOptions) as SortOption[]).map((option) => (
							<option key={option} value={option}>
								{sortOptions[option]}
							</option>
						))}
					</select>
				</div>
			</header>

			<div className="filters-card card">
				<label>
					Od
					<input type="date" name="dateFrom" value={filters.dateFrom ?? ''} onChange={handleDateChange} />
				</label>
				<label>
					Do
					<input type="date" name="dateTo" value={filters.dateTo ?? ''} onChange={handleDateChange} />
				</label>
				<label>
					Kategória
					<select value={filters.categoryId ?? ''} onChange={handleCategoryFilter}>
						<option value="">Všetky</option>
						{categories.map((category) => (
							<option key={category.id} value={category.id}>
								{category.name}
							</option>
						))}
					</select>
				</label>
				<label>
					Charakter
					<select value={filters.character ?? 'all'} onChange={handleCharacterFilter}>
						{characters.map((character) => (
							<option key={character} value={character}>
								{character === 'all' ? 'Všetko' : CHARACTER_LABELS[character]}
							</option>
						))}
					</select>
				</label>
				<label>
					Tagy (oddelené čiarkou)
					<input type="text" value={filters.tagQuery ?? ''} onChange={handleTagFilter} placeholder="dovolenka" />
				</label>
				<button type="button" className="ghost" onClick={() => setFilters({ sort: 'date-desc', character: 'all' })}>
					Reset filtrácie
				</button>
			</div>

			{selectedIds.size ? (
				<BulkEditBar selectedCount={selectedIds.size} categories={categories} onApply={handleBulkApply} onClear={clearSelection} />
			) : null}

			<div className="transactions-layout">
				<div className="table-wrapper transactions-table">
					<table>
						<thead>
							<tr>
								<th>
									<input type="checkbox" checked={allVisibleSelected} onChange={handleSelectAll} aria-label="Vybrať všetko" />
								</th>
								<th>Dátum</th>
								<th>Popis</th>
								<th>Kategória</th>
								<th>Charakter</th>
								<th>Značky</th>
								<th className="numeric">Suma</th>
							</tr>
						</thead>
						<tbody>
							{sorted.map((transaction) => {
								const category = transaction.categoryId ? categoryLookup.get(transaction.categoryId) : undefined;
								const selected = selectedIds.has(transaction.id);
								const isActive = activeId === transaction.id;
								return (
									<tr key={transaction.id} className={`${selected ? 'selected' : ''} ${isActive ? 'active' : ''}`} onClick={() => handleRowClick(transaction.id)}>
										<td>
											<input
												type="checkbox"
												checked={selected}
												onChange={(event) => {
													event.stopPropagation();
													toggleSelect(transaction.id);
												}}
											/>
										</td>
										<td>{formatDate(transaction.date)}</td>
										<td>
											<div>{transaction.description}</div>
											{transaction.counterParty ? <div className="muted small">{transaction.counterParty}</div> : null}
										</td>
										<td>
											{category ? (
												<span className="category-pill">
													<span className="color-dot" style={{ backgroundColor: category.color ?? '#94a3b8' }} />
													{category.name}
												</span>
											) : (
												<span className="muted small">Bez kategórie</span>
											)}
										</td>
										<td>
											<span className={`character-pill ${transaction.character}`}>
												{CHARACTER_LABELS[transaction.character]}
											</span>
										</td>
										<td>
											<div className="tag-list">
												{transaction.tags.length ? (
													transaction.tags.map((tag) => (
														<span className="tag-chip" key={tag}>
															{tag}
														</span>
													))
												) : (
													<span className="muted small">-</span>
												)}
											</div>
										</td>
										<td className={`numeric ${transaction.amount < 0 ? 'negative' : 'positive'}`}>
											{formatAmount(transaction.amount)} {transaction.currency}
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
				<TransactionDetailPanel
					transaction={activeTransaction}
					categories={categories}
					availableCharacters={['regular', 'irregular', 'extra']}
				/>
			</div>
		</section>
	);
}

function formatDate(value: string): string {
	try {
		return dateFormatter.format(new Date(value));
	} catch {
		return value;
	}
}

function formatAmount(value: number): string {
	return amountFormatter.format(value);
}
