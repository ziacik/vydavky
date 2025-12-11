import { ChangeEvent, useState } from 'react';
import { TransactionTable } from '../components/transaction-table';
import { Transaction } from '../domain/transaction';
import { CsvParseError, parseCsobCsv } from '../services/csob-csv-parser';
import { saveImport } from '../services/transaction-storage';

const PREVIEW_COUNT = 10;

type Status = 'idle' | 'reading' | 'parsing' | 'completed';

export function ImportPage() {
	const [status, setStatus] = useState<Status>('idle');
	const [error, setError] = useState<string | null>(null);
	const [preview, setPreview] = useState<Transaction[]>([]);
	const [lastImport, setLastImport] = useState<{ fileName: string; added: number; skipped: number } | null>(null);

	const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		if (!file) {
			return;
		}

		setStatus('reading');
		setError(null);
		setPreview([]);
		setLastImport(null);

		try {
			const text = await file.text();
			setStatus('parsing');
			const parsed = parseCsobCsv(text, file.name);
			const { storedTransactions, skipped } = saveImport({ transactions: parsed.transactions, sourceName: file.name });
			setPreview(parsed.transactions.slice(0, PREVIEW_COUNT));
			setLastImport({ fileName: file.name, added: storedTransactions.length, skipped });
			setStatus('completed');
		} catch (err) {
			console.error(err);
			setStatus('idle');
			if (err instanceof CsvParseError) {
				setError(err.message);
			} else {
				setError('Import failed. Please check the file and try again.');
			}
		} finally {
			// Allow re-importing the same file
			event.target.value = '';
		}
	};

	return (
		<section>
			<header className="section-header">
				<div>
					<p className="eyebrow">Krok 1</p>
					<h1>Import CSV výpisu</h1>
				</div>
				<p>Vyber CSV export z ČSOB Internetbankingu. Všetko prebieha lokálne v tvojom prehliadači.</p>
			</header>

			<div className="card upload-card">
				<label htmlFor="csv-upload" className="upload-label">
					<span>{status === 'reading' || status === 'parsing' ? 'Nahrávam…' : 'Vyber CSV súbor'}</span>
					<input id="csv-upload" type="file" accept=".csv,text/csv" onChange={handleFileChange} />
				</label>
				<p className="muted small">Podporovaný je export s hlavičkou „datum zauctovania,suma,mena,…“.</p>
			</div>

			{error ? <div className="alert error">{error}</div> : null}
			{lastImport ? (
				<div className={`alert ${lastImport.added ? 'success' : 'info'}`}>
					<div>
						{lastImport.added ? (
							<>
								Nahraný súbor <strong>{lastImport.fileName}</strong>. Pridaných {lastImport.added} nových transakcií.
							</>
						) : (
							<>
								Súbor <strong>{lastImport.fileName}</strong> neobsahoval nové transakcie.
							</>
						)}
					</div>
					{lastImport.skipped ? (
						<div className="muted small">
							{lastImport.skipped} duplicitných riadkov bolo preskočených. Ak chceš znovu importovať, odstráň duplicity alebo prines nové údaje.
						</div>
					) : null}
					<div className="muted small">Náhľad prvých {PREVIEW_COUNT} záznamov nižšie.</div>
				</div>
			) : null}

			<section>
				<h2>Náhľad</h2>
				<TransactionTable transactions={preview} emptyMessage="Vyber CSV súbor pre náhľad." />
			</section>
		</section>
	);
}
