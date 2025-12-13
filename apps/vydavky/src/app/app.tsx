import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { ImportPage } from '../pages/import-page';
import { TransactionsPage } from '../pages/transactions-page';
import { CategoriesPage } from '../pages/categories-page';
import { SummaryPage } from '../pages/summary-page';
import { RulesPage } from '../pages/rules-page';
import { RecurringPage } from '../pages/recurring-page';

export function App() {
	return (
		<div className="app-shell">
			<header className="app-header">
				<div>
					<p className="eyebrow">vydavky</p>
					<h1>Finančný prehľad</h1>
				</div>
				<nav>
					<NavLink to="/import">Import</NavLink>
					<NavLink to="/transactions">Transakcie</NavLink>
					<NavLink to="/summary">Prehľad</NavLink>
					<NavLink to="/categories">Kategórie</NavLink>
					<NavLink to="/rules">Pravidlá</NavLink>
					<NavLink to="/recurring">Opakované</NavLink>
				</nav>
			</header>
			<main>
				<Routes>
					<Route path="/" element={<Navigate to="/import" replace />} />
					<Route path="/import" element={<ImportPage />} />
					<Route path="/transactions" element={<TransactionsPage />} />
					<Route path="/summary" element={<SummaryPage />} />
					<Route path="/categories" element={<CategoriesPage />} />
					<Route path="/rules" element={<RulesPage />} />
					<Route path="/recurring" element={<RecurringPage />} />
					<Route path="*" element={<Navigate to="/import" replace />} />
				</Routes>
			</main>
		</div>
	);
}

export default App;
