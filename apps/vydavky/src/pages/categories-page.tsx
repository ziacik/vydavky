import { ChangeEvent, FormEvent, KeyboardEvent, useEffect, useState } from 'react';
import { Category } from '../domain/category';
import { createCategory, deleteCategory, getCategories, subscribe, updateCategory } from '../services/transaction-storage';

export function CategoriesPage() {
	const [categories, setCategories] = useState<Category[]>([]);
	const [drafts, setDrafts] = useState<Record<string, string>>({});
	const [newCategory, setNewCategory] = useState('');

	useEffect(() => {
		const load = () => {
			const list = getCategories();
			setCategories(list);
			setDrafts((current) => {
				const next = { ...current };
				list.forEach((category) => {
					next[category.id] = next[category.id] ?? category.name;
				});
				return next;
			});
		};
		load();
		return subscribe(load);
	}, []);

	const handleCreate = (event: FormEvent) => {
		event.preventDefault();
		const name = newCategory.trim();
		if (!name) {
			return;
		}
		createCategory(name);
		setNewCategory('');
	};

	const handleDraftChange = (id: string, event: ChangeEvent<HTMLInputElement>) => {
		setDrafts((current) => ({ ...current, [id]: event.target.value }));
	};

	const handleRename = (category: Category) => {
		const nextName = drafts[category.id]?.trim();
		if (!nextName || nextName === category.name) {
			return;
		}
		updateCategory(category.id, { name: nextName });
	};

	const handleDraftKey = (category: Category, event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === 'Enter') {
			event.preventDefault();
			handleRename(category);
		}
	};

	const handleDelete = (category: Category) => {
		if (window.confirm(`Zmazať kategóriu ${category.name}?`)) {
			deleteCategory(category.id);
		}
	};

	return (
		<section>
			<header className="section-header">
				<div>
					<p className="eyebrow">Kategórie</p>
					<h1>Organizuj výdavky</h1>
					<p className="muted">Vytvor si vlastný zoznam kategórií a priraď ho k transakciám.</p>
				</div>
			</header>

			<form className="card category-form" onSubmit={handleCreate}>
				<label>
					Nová kategória
					<input type="text" value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="napr. Domácnosť" />
				</label>
				<button type="submit">Pridať</button>
			</form>

			<div className="category-list">
				{categories.map((category) => (
					<div key={category.id} className="category-item">
						<div className="color-dot" style={{ backgroundColor: category.color ?? '#94a3b8' }} />
						<input
							type="text"
							value={drafts[category.id] ?? category.name}
							onChange={(event) => handleDraftChange(category.id, event)}
							onBlur={() => handleRename(category)}
							onKeyDown={(event) => handleDraftKey(category, event)}
						/>
						<button type="button" className="ghost" onClick={() => handleRename(category)}>
							Uložiť
						</button>
						<button type="button" className="ghost" onClick={() => handleDelete(category)}>
							Zmazať
						</button>
					</div>
				))}
			</div>
		</section>
	);
}
