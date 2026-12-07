import React from 'react';

// Einfachauswahl als Radio-Buttons statt <select>: native Dropdown-Listen zeichnet der Browser selbst
// (Schriftgröße nicht steuerbar), Radio-Buttons sind Teil der Seite und zeigen alle Optionen auf einen Blick
export function RadioGroup({ name, options, value, onChange, inline = false }) {
	return (
		<div className={inline ? 'flex gap-3' : 'space-y-1'}>
			{options.map(o => (
				<label key={o.value} className={`flex items-center gap-2 cursor-pointer ${o.value === value ? 'text-white' : 'text-gray-400 hover:text-gray-200'}`}>
					<input type="radio" name={name} value={o.value} checked={o.value === value}
						onChange={() => onChange(o.value)} className="accent-blue-500" />
					{o.label}
				</label>
			))}
		</div>
	);
}
