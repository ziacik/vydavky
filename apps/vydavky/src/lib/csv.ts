export function parseCsv(content: string): string[][] {
	const rows: string[][] = [];
	let current: string[] = [];
	let value = '';
	let inQuotes = false;
	let i = 0;

	const input = content.replace(/^\uFEFF/, ''); // drop BOM if present

	while (i < input.length) {
		const char = input[i];

		if (inQuotes) {
			if (char === '"') {
				const next = input[i + 1];
				if (next === '"') {
					value += '"';
					i += 1;
				} else {
					inQuotes = false;
				}
			} else {
				value += char;
			}
		} else if (char === '"') {
			inQuotes = true;
		} else if (char === ',') {
			current.push(value);
			value = '';
		} else if (char === '\r') {
			// Ignore and let the \n handler flush the row
		} else if (char === '\n') {
			current.push(value);
			rows.push(current);
			current = [];
			value = '';
		} else {
			value += char;
		}

		i += 1;
	}

	// Flush the last value
	current.push(value);
	rows.push(current);

	// Remove trailing empty rows
	while (rows.length && rows[rows.length - 1].every((cell) => cell === '')) {
		rows.pop();
	}

	return rows;
}
