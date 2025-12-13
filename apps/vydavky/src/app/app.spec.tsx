import { render } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';

import App from './app';

describe('App', () => {
	it('should render successfully', () => {
		const { baseElement } = render(
			<BrowserRouter>
				<App />
			</BrowserRouter>
		);
		expect(baseElement).toBeTruthy();
	});

	it('renders navigation links', () => {
		const { getByText } = render(
			<BrowserRouter>
				<App />
			</BrowserRouter>
		);
		expect(getByText('Import')).toBeTruthy();
		expect(getByText('Transakcie')).toBeTruthy();
		expect(getByText('Prehľad')).toBeTruthy();
		expect(getByText('Kategórie')).toBeTruthy();
		expect(getByText('Pravidlá')).toBeTruthy();
		expect(getByText('Opakované')).toBeTruthy();
	});

	it('defaults to the import page', () => {
		const { getByText } = render(
			<BrowserRouter>
				<App />
			</BrowserRouter>
		);
		expect(getByText('Import CSV výpisu')).toBeTruthy();
	});
});
