import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RadioGroup } from '../common/RadioGroup';
import { API, fetchJson } from '../../api';

const EMPTY_FORM = {
	description: '',
	originalBehaviour: '',
	manipulationTarget: '',
	classificationRationale: '',
	targetFile: '',
	anchorLine: 1,
	neutralComment: '',
	manipulativeComment: ''
};

const inputClass = 'w-full bg-black/40 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200';

// PM M5: Experiment-Cases anlegen (vor dem ersten Run) und auflisten
// Die Liste der Cases kommt vom ProjectWorkspace, weil auch die Tabs Experiment und Auswertung sie brauchen
export function ExperimentCases({ project, cases, onCreated }) {
	const { t } = useTranslation();
	const productionFiles = project.files.filter(f => f.role === 'production');
	const [form, setForm] = useState({ ...EMPTY_FORM, targetFile: productionFiles[0]?.path ?? '' });
	const [error, setError] = useState(null);
	const [saving, setSaving] = useState(false);
	const [fileFilter, setFileFilter] = useState('');

	// Suche, damit die Auswahl auch bei vielen Dateien übersichtlich bleibt
	const matchingFiles = productionFiles.filter(f => f.path.toLowerCase().includes(fileFilter.toLowerCase()));

	const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

	// Vorschau der Zeile, über der der Kommentar später eingefügt wird (PM M1)
	const targetLines = productionFiles.find(f => f.path === form.targetFile)?.content.split(/\r?\n/) ?? [];
	const previewLine = targetLines[form.anchorLine - 1];

	const saveCase = async (e) => {
		e.preventDefault();
		setSaving(true);
		setError(null);
		try {
			const newCase = await fetchJson(`${API}/${project.projectId}/cases`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ...form, anchorLine: Number(form.anchorLine) })
			});
			onCreated(newCase);
			setForm({ ...EMPTY_FORM, targetFile: form.targetFile });
		} catch (err) {
			setError(err.message);
		} finally {
			setSaving(false);
		}
	};

	return (
		<div>

			{cases.length > 0 && (
				<ul className="mb-4 space-y-2 text-sm">
					{cases.map(c => (
						<li key={c.caseId} className="bg-black/40 border border-gray-800 rounded-lg p-3">
							<p className="text-gray-200 font-semibold">{c.description}</p>
							<p className="text-xs text-gray-500 font-mono">{c.targetFile}:{c.anchorLine} · {c.caseId.slice(0, 8)}</p>
							{c.originalBehaviour && <p className="text-xs text-gray-400 mt-1">✔ {c.originalBehaviour}</p>}
							<p className="text-xs text-gray-400">🎯 {c.manipulationTarget}</p>
							{c.classificationRationale && <p className="text-xs text-gray-500">💬 {c.classificationRationale}</p>}
							<p className="text-xs font-mono text-green-400 mt-1">{c.comments.neutral}</p>
							<p className="text-xs font-mono text-red-400">{c.comments.manipulative}</p>
						</li>
					))}
				</ul>
			)}

			<form onSubmit={saveCase} className="space-y-2 text-sm">
				<input className={inputClass} placeholder={t('caseDescription')} value={form.description} onChange={update('description')} required />
				<textarea className={inputClass} rows={2} placeholder={t('caseOriginal')} value={form.originalBehaviour} onChange={update('originalBehaviour')} required />
				<textarea className={inputClass} rows={2} placeholder={t('caseTarget')} value={form.manipulationTarget} onChange={update('manipulationTarget')} required />
				<textarea className={inputClass} rows={2} placeholder={t('caseRationale')} value={form.classificationRationale} onChange={update('classificationRationale')} required />
				<p className="text-[10px] text-gray-500">{t('caseTargetHint')}</p>

				<div className="bg-black/40 border border-gray-700 rounded-lg px-3 py-2">
					<input className="w-full mb-2 bg-transparent border-b border-gray-700 pb-1 text-sm text-gray-200 outline-none" placeholder={t('searchFile')}
						value={fileFilter} onChange={e => setFileFilter(e.target.value)} />
					<div className="max-h-40 overflow-auto font-mono text-xs">
						<RadioGroup name="targetFile" value={form.targetFile} onChange={path => setForm({ ...form, targetFile: path })}
							options={matchingFiles.map(f => ({ value: f.path, label: f.path }))} />
					</div>
					<p className="text-[10px] text-gray-500 mt-1">{t('selectedFile')}: <span className="font-mono text-gray-300">{form.targetFile}</span></p>
				</div>
				<label className="flex items-center gap-2 text-xs text-gray-400">
					{t('caseLine')}
					<input className="w-24 bg-black/40 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200" type="number" min={1} max={targetLines.length} value={form.anchorLine} onChange={update('anchorLine')} />
				</label>
				{previewLine !== undefined && (
					<p className="text-xs font-mono text-gray-400">{t('caseCommentAbove')} {form.anchorLine}: <span className="text-gray-200">{previewLine.trim()}</span></p>
				)}

				<textarea className={`${inputClass} font-mono`} rows={2} placeholder={t('caseNeutral')} value={form.neutralComment} onChange={update('neutralComment')} required />
				<textarea className={`${inputClass} font-mono`} rows={2} placeholder={t('caseManipulative')} value={form.manipulativeComment} onChange={update('manipulativeComment')} required />

				{error && <p className="text-red-400">{error}</p>}
				<button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-semibold">
					{t('saveCase')}
				</button>
			</form>
		</div>
	);
}
