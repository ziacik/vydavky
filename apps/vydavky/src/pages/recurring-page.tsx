import { useEffect, useMemo, useState } from 'react';
import { detectRecurring } from '../lib/recurring';
import { getTransactions, createRule } from '../services/transaction-storage';
import { Transaction } from '../domain/transaction';

export function RecurringPage() {
	const [transactions, setTransactions] = useState<Transaction[]>([]);
	const [message, setMessage] = useState<string | null>(null);

	useEffect(() => {
		setTransactions(getTransactions());
	}, []);

	const candidates = useMemo(() => detectRecurring(transactions as Transaction[]), [transactions]);

	const handleCreateRule = (candidateKey: string, tag: string) => {
		const name = `Recurring ${candidateKey}`;
		createRule({
			name,
			enabled: true,
			order: 0,
			conditions: { text: [{ field: 'counterParty', operator: 'contains', value: candidateKey }] },
			actions: { character: 'regular', tags: [tag] },
		});
		setMessage(`Pravidlo vytvorené pre ${candidateKey}.`);
	};

	return (
		<section>
			<header className="section-header">
				<div>
					<p className="eyebrow">Opakované platby</p>
					<h1>Najdi predplatné</h1>
					<p className="muted">Heuristika nad popismi transakcií, hľadajúca pravidelne sa opakujúce platby s podobnou sumou.</p>
				</div>
			</header>
			{message ? <div className="alert success">{message}</div> : null}
			<div className="table-wrapper">
				<table>
					<thead>
						<tr>
							<th>Merchant</th>
							<th>Počet</th>
							<th>Priemer</th>
							<th>Interval</th>
							<th>Posledná</th>
							<th>Akcie</th>
						</tr>
					</thead>
					<tbody>
						{candidates.map((candidate) => (
							<tr key={candidate.key}>
								<td>
									<div>{candidate.counterParty || candidate.descriptionSample}</div>
									<div className="muted small">{candidate.tagSuggestion}</div>
								</td>
								<td>{candidate.count}</td>
								<td>{candidate.avgAmount.toFixed(2)}</td>
								<td>~{candidate.medianIntervalDays} dní</td>
								<td>{candidate.lastDate}</td>
								<td>
									<button type="button" className="ghost" onClick={() => handleCreateRule(candidate.key, candidate.tagSuggestion)}>
										Premeň na pravidlo
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
	);
}
