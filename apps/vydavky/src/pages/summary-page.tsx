import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { Category } from '../domain/category';
import { TransactionCharacter } from '../domain/transaction';
import { TransactionFilters, filterTransactions, summarizeTransactions } from '../lib/transaction-utils';
import { StoredTransaction, getCategories, getTransactions, subscribe } from '../services/transaction-storage';

const CHARACTER_LABELS: Record<TransactionCharacter, string> = {
	regular: 'Bežné',
	irregular: 'Nepravidelné',
	extra: 'Extra',
};

const amountFormatter = new Intl.NumberFormat('sk-SK', {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});

export function SummaryPage() {
	const [transactions, setTransactions] = useState<StoredTransaction[]>([]);
	const [categories, setCategories] = useState<Category[]>([]);
	const [filters, setFilters] = useState<TransactionFilters>({ sort: 'date-desc', character: 'all' });

	useEffect(() => {
		const load = () => {
			setTransactions(getTransactions());
			setCategories(getCategories());
		};
		load();
		return subscribe(load);
	}, []);

	const filtered = useMemo(() => filterTransactions(transactions, filters), [transactions, filters]);
	const summary = useMemo(() => summarizeTransactions(filtered, categories), [filtered, categories]);

	const handleFilterChange = (patch: Partial<TransactionFilters>) => {
		setFilters((current) => ({ ...current, ...patch }));
	};

	const handleDateChange = (event: ChangeEvent<HTMLInputElement>) => {
		handleFilterChange({ [event.target.name]: event.target.value || undefined } as Partial<TransactionFilters>);
	};

	const handleCategoryChange = (event: ChangeEvent<HTMLSelectElement>) => {
		handleFilterChange({ categoryId: event.target.value || undefined });
	};

	const handleCharacterChange = (event: ChangeEvent<HTMLSelectElement>) => {
		handleFilterChange({ character: (event.target.value as TransactionCharacter | 'all') ?? 'all' });
	};

	const handleTagChange = (event: ChangeEvent<HTMLInputElement>) => {
		handleFilterChange({ tagQuery: event.target.value || undefined });
	};

	return (
		<section>
			<header className="section-header">
				<div>
					<p className="eyebrow">Prehľad</p>
					<h1>Rýchle štatistiky</h1>
					<p className="muted">{filtered.length} transakcií v zvolenom období</p>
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
					<select value={filters.categoryId ?? ''} onChange={handleCategoryChange}>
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
					<select value={filters.character ?? 'all'} onChange={handleCharacterChange}>
						<option value="all">Všetko</option>
						{(Object.keys(CHARACTER_LABELS) as TransactionCharacter[]).map((character) => (
							<option key={character} value={character}>
								{CHARACTER_LABELS[character]}
							</option>
						))}
					</select>
				</label>
				<label>
					Tagy
					<input type="text" value={filters.tagQuery ?? ''} onChange={handleTagChange} placeholder="napr. dovolenka" />
				</label>
				<button type="button" className="ghost" onClick={() => setFilters({ sort: 'date-desc', character: 'all' })}>
					Reset
				</button>
			</div>

			<div className="summary-cards">
				<div className="card summary-card">
					<h3>Celkový spend</h3>
					<p className="value">{format(summary.totalSpent)} EUR</p>
				</div>
				<div className="card summary-card">
					<h3>Bežné + Nepravidelné</h3>
					<p className="value">{format(summary.baselineSpent)} EUR</p>
				</div>
				<div className="card summary-card">
					<h3>Extra</h3>
					<p className="value">{format(summary.extraSpent)} EUR</p>
				</div>
			</div>

			<div className="table-wrapper summary-table">
				<table>
					<thead>
						<tr>
							<th>Kategória</th>
							<th className="numeric">Spend</th>
						</tr>
					</thead>
					<tbody>
						{summary.categoryRows.map((row) => (
							<tr key={row.categoryId ?? 'uncategorized'}>
								<td>
									<span className="category-pill">
										<span className="color-dot" style={{ backgroundColor: row.color ?? '#94a3b8' }} />
										{row.name}
									</span>
								</td>
								<td className="numeric">{format(row.total)} EUR</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
	);
}

function format(value: number): string {
	return amountFormatter.format(value);
}
