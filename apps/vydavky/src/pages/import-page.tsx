import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { TransactionTable } from '../components/transaction-table';
import { Rule } from '../domain/rule';
import { Transaction } from '../domain/transaction';
import { CsvParseError, parseCsobCsv } from '../services/csob-csv-parser';
import { applyRules } from '../services/rule-engine';
import { analyzeImport, ensureTransactionDefaults, getRules, saveImport, subscribe } from '../services/transaction-storage';

const PREVIEW_COUNT = 10;

type Status = 'idle' | 'reading' | 'parsing' | 'ready' | 'importing' | 'done';

interface PendingImport {
	fileName: string;
	parsedCount: number;
	duplicateCount: number;
	uniqueTransactions: Transaction[];
}

export function ImportPage() {
	const [status, setStatus] = useState<Status>('idle');
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState<PendingImport | null>(null);
	const [rules, setRules] = useState<Rule[]>([]);
	const [applyRulesEnabled, setApplyRulesEnabled] = useState(true);
	const [lastImport, setLastImport] = useState<{ fileName: string; added: number; skipped: number; rulesMatched: number } | null>(null);

	useEffect(() => {
		setRules(getRules());
		const unsubscribe = subscribe(() => setRules(getRules()));
		return () => unsubscribe();
	}, []);

	const ruleApplication = useMemo(() => {
		if (!pending) {
			return { transactions: [], stats: { rulesMatched: 0, categorySet: 0, characterSet: 0, tagsAdded: 0 } };
		}
		const normalized = pending.uniqueTransactions.map((tx) => ensureTransactionDefaults(tx));
		const { transactions, stats } = applyRules(normalized, applyRulesEnabled ? rules : [], { respectLocks: true });
		return { transactions, stats };
	}, [pending, rules, applyRulesEnabled]);

	const preview = ruleApplication.transactions.slice(0, PREVIEW_COUNT);

	const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		if (!file) {
			return;
		}

		setStatus('reading');
		setError(null);
		setPending(null);
		setLastImport(null);

		try {
			const text = await file.text();
			setStatus('parsing');
			const parsed = parseCsobCsv(text, file.name);
			const analysis = analyzeImport(parsed.transactions.map((tx) => ensureTransactionDefaults(tx)));
			setPending({
				fileName: file.name,
				parsedCount: parsed.transactions.length,
				duplicateCount: analysis.duplicateCount,
				uniqueTransactions: analysis.unique,
			});
			setStatus('ready');
		} catch (err) {
			console.error(err);
			setStatus('idle');
			if (err instanceof CsvParseError) {
				setError(err.message);
			} else {
				setError('Import failed. Please check the file and try again.');
			}
		} finally {
			event.target.value = '';
		}
	};

	const handleImport = async () => {
		if (!pending) {
			return;
		}
		setStatus('importing');
		try {
			const { stats, transactions } = ruleApplication;
			const result = saveImport({
				transactions,
				sourceName: pending.fileName,
				stats: {
					ruleMatches: stats.rulesMatched,
					duplicateCount: pending.duplicateCount,
					originalCount: pending.parsedCount,
				},
			});
			setLastImport({
				fileName: pending.fileName,
				added: result.storedTransactions.length,
				skipped: pending.duplicateCount,
				rulesMatched: stats.rulesMatched,
			});
			setPending(null);
			setStatus('done');
		} catch (err) {
			console.error(err);
			setError('Import neprebehol. Skús to znova.');
			setStatus('ready');
		}
	};

	const hasPreview = pending && preview.length > 0;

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

			{pending ? (
				<div className="alert info">
					<strong>{pending.fileName}</strong> · načítaných {pending.parsedCount} riadkov · {pending.duplicateCount} duplikátov už v databáze · pripravených {ruleApplication.transactions.length} nových transakcií.
					<div className="muted small">
						Pravidlá: {rules.length ? `${ruleApplication.stats.rulesMatched} zásahov (kategórie ${ruleApplication.stats.categorySet}, typ ${ruleApplication.stats.characterSet}, tagy ${ruleApplication.stats.tagsAdded})` : 'Žiadne pravidlá'}. Duplikáty sa neuložia.
					</div>
				</div>
			) : null}

			{pending ? (
				<div className="card">
					<div className="form-control">
						<label>
							Automaticky aplikovať pravidlá
							<input type="checkbox" checked={applyRulesEnabled} onChange={(event) => setApplyRulesEnabled(event.target.checked)} />
						</label>
					</div>
					<div className="actions-row">
						<button type="button" onClick={handleImport} disabled={status === 'importing'}>
							{status === 'importing' ? 'Ukladám…' : 'Importovať pripravené'}
						</button>
						{pending.duplicateCount ? <span className="muted small">{pending.duplicateCount} duplikátov bude preskočených.</span> : null}
					</div>
				</div>
			) : null}

			{lastImport ? (
				<div className="alert success">
					Hotovo. Pridané {lastImport.added} transakcií zo súboru <strong>{lastImport.fileName}</strong>, duplikátov: {lastImport.skipped}. Pravidlá zasiahli {lastImport.rulesMatched} krát.
				</div>
			) : null}

			<section>
				<h2>Náhľad</h2>
				{hasPreview ? (
					<TransactionTable transactions={preview} emptyMessage="Vyber CSV súbor pre náhľad." />
				) : (
					<p className="muted">Vyber CSV a uvidíš náhľad prvých {PREVIEW_COUNT} transakcií po aplikovaní pravidiel.</p>
				)}
			</section>
		</section>
	);
}
