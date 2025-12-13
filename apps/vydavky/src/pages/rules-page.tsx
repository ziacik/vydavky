import { FormEvent, useEffect, useState } from 'react';
import { Category } from '../domain/category';
import { Rule, TextCondition } from '../domain/rule';
import { TransactionCharacter } from '../domain/transaction';
import {
	applyRulesToAll,
	createRule,
	deleteRule,
	getCategories,
	getRules,
	reorderRule,
	updateRule,
} from '../services/transaction-storage';

const defaultCondition: TextCondition = { field: 'description', operator: 'contains', value: '' };

const characterOptions: { value: TransactionCharacter; label: string }[] = [
	{ value: 'regular', label: 'Bežné' },
	{ value: 'irregular', label: 'Nepravidelné' },
	{ value: 'extra', label: 'Extra' },
];

export function RulesPage() {
	const [rules, setRules] = useState<Rule[]>([]);
	const [categories, setCategories] = useState<Category[]>([]);
	const [newRule, setNewRule] = useState<Partial<Rule>>({ enabled: true, name: '', conditions: { text: [defaultCondition] }, actions: {} });
	const [applyResult, setApplyResult] = useState<string | null>(null);

	useEffect(() => {
		setRules(getRules());
		setCategories(getCategories());
	}, []);

	const handleCreate = (event: FormEvent) => {
		event.preventDefault();
		if (!newRule.name?.trim()) {
			return;
		}
		const created = createRule({
			name: newRule.name.trim(),
			enabled: newRule.enabled ?? true,
			order: rules.length + 1,
			conditions: newRule.conditions ?? { text: [defaultCondition] },
			actions: newRule.actions ?? {},
		});
		setRules(getRules());
		setNewRule({ enabled: true, name: '', conditions: { text: [defaultCondition] }, actions: {} });
		setApplyResult(`Pravidlo "${created.name}" vytvorené.`);
	};

	const handleRuleChange = (rule: Rule, patch: Partial<Rule>) => {
		updateRule(rule.id, patch);
		setRules(getRules());
	};

	const handleConditionChange = (rule: Rule, index: number, field: keyof TextCondition, value: string) => {
		const conditions = [...(rule.conditions.text ?? [])];
		conditions[index] = { ...conditions[index], [field]: value } as TextCondition;
		handleRuleChange(rule, { conditions: { ...rule.conditions, text: conditions } });
	};

	const handleConditionFieldPatch = (rule: Rule, patch: Partial<Rule['conditions']>) => {
		handleRuleChange(rule, { conditions: { ...rule.conditions, ...patch } });
	};

	const handleAddCondition = (rule: Rule) => {
		const conditions = [...(rule.conditions.text ?? []), { ...defaultCondition }];
		handleRuleChange(rule, { conditions: { ...rule.conditions, text: conditions } });
	};

	const handleRemoveCondition = (rule: Rule, index: number) => {
		const conditions = (rule.conditions.text ?? []).filter((_, idx) => idx !== index);
		handleRuleChange(rule, { conditions: { ...rule.conditions, text: conditions } });
	};

	const handleDelete = (rule: Rule) => {
		if (window.confirm(`Zmazať pravidlo ${rule.name}?`)) {
			deleteRule(rule.id);
			setRules(getRules());
		}
	};

	const handleApplyAll = () => {
		const { stats } = applyRulesToAll({ respectLocks: true });
		setApplyResult(
			`Pravidlá aplikované na všetky transakcie. Zásahy: ${stats.rulesMatched}, kategórie: ${stats.categorySet}, typ: ${stats.characterSet}, tagy: ${stats.tagsAdded}.`
		);
	};

	const handleNewConditionChange = (index: number, field: keyof TextCondition, value: string) => {
		const conditions = [...(newRule.conditions?.text ?? [defaultCondition])];
		conditions[index] = { ...conditions[index], [field]: value } as TextCondition;
		setNewRule((current) => ({ ...current, conditions: { ...(current.conditions ?? {}), text: conditions } }));
	};

	return (
		<section>
			<header className="section-header">
				<div>
					<p className="eyebrow">Pravidlá</p>
					<h1>Automatické triedenie</h1>
					<p className="muted">Pravidlá sa aplikujú pri importe aj na vyžiadanie. Uzamknuté polia ostanú nedotknuté.</p>
				</div>
				<button type="button" onClick={handleApplyAll}>Aplikovať na všetky</button>
			</header>

			{applyResult ? <div className="alert info">{applyResult}</div> : null}

			<form className="card rule-form" onSubmit={handleCreate}>
				<h3>Nové pravidlo</h3>
				<div className="rule-grid">
					<label>
						Názov
						<input type="text" value={newRule.name ?? ''} onChange={(event) => setNewRule((c) => ({ ...c, name: event.target.value }))} />
					</label>
					<label>
						Kategória
						<select
							value={newRule.actions?.categoryId ?? ''}
							onChange={(event) => setNewRule((c) => ({ ...c, actions: { ...(c.actions ?? {}), categoryId: event.target.value || undefined } }))}
						>
							<option value="">Bez zmeny</option>
							{categories.map((category) => (
								<option key={category.id} value={category.id}>
									{category.name}
								</option>
							))}
						</select>
					</label>
					<label>
						Charakter
						<select
							value={newRule.actions?.character ?? ''}
							onChange={(event) => setNewRule((c) => ({ ...c, actions: { ...(c.actions ?? {}), character: (event.target.value as TransactionCharacter) || undefined } }))}
						>
							<option value="">Bez zmeny</option>
							{characterOptions.map((option) => (
								<option key={option.value} value={option.value}>
									{option.label}
								</option>
							))}
						</select>
					</label>
					<label>
						Tagy (oddelené čiarkou)
						<input
							type="text"
							value={newRule.actions?.tags?.join(', ') ?? ''}
							onChange={(event) =>
								setNewRule((c) => ({
									...c,
									actions: { ...(c.actions ?? {}), tags: event.target.value.split(',').map((t) => t.trim()).filter(Boolean) },
								}))
							}
						/>
					</label>
					<label>
						Smer
						<select
							value={newRule.conditions?.direction ?? ''}
							onChange={(event) =>
								setNewRule((c) => ({ ...c, conditions: { ...(c.conditions ?? {}), direction: (event.target.value as 'debit' | 'credit') || undefined } }))
							}
						>
							<option value="">Nezáleží</option>
							<option value="debit">Debit (výdavok)</option>
							<option value="credit">Credit (príjem)</option>
						</select>
					</label>
					<label>
						Min suma
						<input
							type="number"
							inputMode="decimal"
							value={newRule.conditions?.amountMin ?? ''}
							onChange={(event) =>
								setNewRule((c) => ({ ...c, conditions: { ...(c.conditions ?? {}), amountMin: event.target.value ? Number(event.target.value) : undefined } }))
							}
						/>
					</label>
					<label>
						Max suma
						<input
							type="number"
							inputMode="decimal"
							value={newRule.conditions?.amountMax ?? ''}
							onChange={(event) =>
								setNewRule((c) => ({ ...c, conditions: { ...(c.conditions ?? {}), amountMax: event.target.value ? Number(event.target.value) : undefined } }))
							}
						/>
					</label>
					<label className="checkbox-row">
						<input
							type="checkbox"
							checked={newRule.enabled ?? true}
							onChange={(event) => setNewRule((c) => ({ ...c, enabled: event.target.checked }))}
						/>
						Aktívne
					</label>
				</div>

				<div className="conditions">
					<p className="small muted">Podmienky</p>
					{(newRule.conditions?.text ?? [defaultCondition]).map((condition, index) => (
						<div className="condition-row" key={`new-${index}`}>
							<select value={condition.field} onChange={(event) => handleNewConditionChange(index, 'field', event.target.value)}>
								<option value="description">Popis</option>
								<option value="rawDescription">Raw popis</option>
								<option value="counterParty">Protistrana</option>
							</select>
							<select value={condition.operator} onChange={(event) => handleNewConditionChange(index, 'operator', event.target.value)}>
								<option value="contains">obsahuje</option>
								<option value="startsWith">začína na</option>
								<option value="equals">rovná sa</option>
								<option value="regex">regex</option>
							</select>
							<input value={condition.value} onChange={(event) => handleNewConditionChange(index, 'value', event.target.value)} placeholder="BILLA" />
						</div>
					))}
				</div>

				<button type="submit">Pridať pravidlo</button>
			</form>

			<div className="rule-list">
				{rules.map((rule) => (
					<div key={rule.id} className="card rule-item">
						<div className="rule-header">
							<div>
								<strong>{rule.name}</strong>
								<p className="muted small">Poradie {rule.order}</p>
							</div>
							<div className="rule-actions">
								<button type="button" className="ghost" onClick={() => setRules(reorderRule(rule.id, 'up'))}>↑</button>
								<button type="button" className="ghost" onClick={() => setRules(reorderRule(rule.id, 'down'))}>↓</button>
								<label className="checkbox-row">
									<input
										type="checkbox"
										checked={rule.enabled}
										onChange={(event) => handleRuleChange(rule, { enabled: event.target.checked })}
									/>
									Aktívne
								</label>
								<button type="button" className="ghost" onClick={() => handleDelete(rule)}>
									Zmazať
								</button>
							</div>
						</div>

						<div className="conditions">
							{(rule.conditions.text ?? []).map((condition, index) => (
								<div className="condition-row" key={index}>
									<select value={condition.field} onChange={(event) => handleConditionChange(rule, index, 'field', event.target.value)}>
										<option value="description">Popis</option>
										<option value="rawDescription">Raw popis</option>
										<option value="counterParty">Protistrana</option>
									</select>
									<select value={condition.operator} onChange={(event) => handleConditionChange(rule, index, 'operator', event.target.value)}>
										<option value="contains">obsahuje</option>
										<option value="startsWith">začína na</option>
										<option value="equals">rovná sa</option>
										<option value="regex">regex</option>
									</select>
									<input value={condition.value} onChange={(event) => handleConditionChange(rule, index, 'value', event.target.value)} />
									<button type="button" className="ghost" onClick={() => handleRemoveCondition(rule, index)}>
										×
									</button>
								</div>
							))}
							<button type="button" className="ghost" onClick={() => handleAddCondition(rule)}>
								+ Podmienka
							</button>
						</div>

						<div className="actions-grid">
							<label>
								Kategória
								<select value={rule.actions.categoryId ?? ''} onChange={(event) => handleRuleChange(rule, { actions: { ...rule.actions, categoryId: event.target.value || undefined } })}>
									<option value="">Bez zmeny</option>
									{categories.map((category) => (
										<option key={category.id} value={category.id}>
											{category.name}
										</option>
									))}
								</select>
							</label>
							<label>
								Charakter
								<select value={rule.actions.character ?? ''} onChange={(event) => handleRuleChange(rule, { actions: { ...rule.actions, character: (event.target.value as TransactionCharacter) || undefined } })}>
									<option value="">Bez zmeny</option>
									{characterOptions.map((option) => (
										<option key={option.value} value={option.value}>
											{option.label}
									</option>
								))}
							</select>
							</label>
							<label>
								Tagy
								<input
									type="text"
									value={(rule.actions.tags ?? []).join(', ')}
									onChange={(event) => handleRuleChange(rule, { actions: { ...rule.actions, tags: event.target.value.split(',').map((t) => t.trim()).filter(Boolean) } })}
								/>
							</label>
							<label>
								Smer
								<select
									value={rule.conditions.direction ?? ''}
									onChange={(event) => handleConditionFieldPatch(rule, { direction: (event.target.value as 'debit' | 'credit') || undefined })}
								>
									<option value="">Nezáleží</option>
									<option value="debit">Debit (výdavok)</option>
									<option value="credit">Credit (príjem)</option>
								</select>
							</label>
							<label>
								Min suma
								<input
									type="number"
									inputMode="decimal"
									value={rule.conditions.amountMin ?? ''}
									onChange={(event) => handleConditionFieldPatch(rule, { amountMin: event.target.value ? Number(event.target.value) : undefined })}
								/>
							</label>
							<label>
								Max suma
								<input
									type="number"
									inputMode="decimal"
									value={rule.conditions.amountMax ?? ''}
									onChange={(event) => handleConditionFieldPatch(rule, { amountMax: event.target.value ? Number(event.target.value) : undefined })}
								/>
							</label>
						</div>
					</div>
				))}
			</div>
		</section>
	);
}
