import { Transaction } from '../domain/transaction';
import { StoredTransaction } from '../services/transaction-storage';

type TransactionLike = Transaction | StoredTransaction;

export interface TransactionTableProps {
	transactions: ReadonlyArray<TransactionLike>;
	emptyMessage?: string;
	showImportId?: boolean;
}

const dateFormatter = new Intl.DateTimeFormat('sk-SK', {
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
});

const numberFormatter = new Intl.NumberFormat('sk-SK', {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});

export function TransactionTable({ transactions, emptyMessage, showImportId }: TransactionTableProps) {
	if (!transactions.length) {
		return <p className="muted">{emptyMessage ?? 'Žiadne transakcie zatiaľ nie sú k dispozícii.'}</p>;
	}

	return (
		<div className="table-wrapper">
			<table>
				<thead>
					<tr>
						<th>Dátum</th>
						<th>Popis</th>
						<th>Suma</th>
						<th>Mena</th>
						{showImportId ? <th>Import</th> : null}
					</tr>
				</thead>
				<tbody>
					{transactions.map((transaction) => (
						<tr key={transaction.id}>
							<td>{formatDate(transaction.date)}</td>
							<td>
								<div>{transaction.description}</div>
								{transaction.counterParty ? <div className="muted small">{transaction.counterParty}</div> : null}
							</td>
							<td className={transaction.amount < 0 ? 'negative' : 'positive'}>
								{formatAmount(transaction.amount)}
							</td>
							<td>{transaction.currency}</td>
							{showImportId ? <td>{'importId' in transaction ? transaction.importId ?? '-' : '-'}</td> : null}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function formatDate(value: string): string {
	try {
		const date = new Date(value);
		return dateFormatter.format(date);
	} catch {
		return value;
	}
}

function formatAmount(value: number): string {
	return numberFormatter.format(value);
}
