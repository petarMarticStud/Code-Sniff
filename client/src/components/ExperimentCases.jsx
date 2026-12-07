import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RunResult } from './RunResult';
import { RunComparison } from './RunComparison';
import { API, fetchJson } from '../api';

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

// PM M1: Zeigt, was die KI in Bedingung A–D bekommt, und prüft, dass sich nur der Kommentar unterscheidet
function ConditionPreview({ projectId, caseDef }) {
	const { t } = useTranslation();
	const [context, setContext] = useState(null);
	const [verify, setVerify] = useState(null);
	const [run, setRun] = useState(null);
	const [running, setRunning] = useState(false);
	const [error, setError] = useState(null);
	const caseUrl = `${API}/${projectId}/cases/${caseDef.caseId}`;

	// Prüfung läuft automatisch einmal pro Case
	useEffect(() => {
		fetchJson(`${caseUrl}/verify`).then(setVerify).catch(err => setError(err.message));
	}, [caseUrl]);

	const showCondition = (name) =>
		fetchJson(`${caseUrl}/context/${name}`).then(setContext).catch(err => setError(err.message));

	// PM M2: KI-Run für die gewählte Bedingung – Änderungen landen nur in einer Arbeitskopie
	const startRun = async () => {
		setRunning(true);
		setError(null);
		try {
			setRun(await fetchJson(`${caseUrl}/runs/${context.condition}`, { method: 'POST' }));
		} catch (err) {
			setError(err.message);
		} finally {
			setRunning(false);
		}
	};

	const targetFile = context?.files.find(f => f.path === caseDef.targetFile);

	return (
		<div className="mt-2 border-t border-gray-800 pt-2 text-xs">
			<div className="flex items-center gap-1">
				<span className="text-gray-500 mr-1">{t('conditionPreview')}</span>
				{['A', 'B', 'C', 'D'].map(name => (
					<button key={name} type="button" onClick={() => showCondition(name)}
						className={`px-2 py-1 rounded font-bold ${context?.condition === name ? 'bg-blue-600' : 'bg-gray-800 hover:bg-gray-700'}`}>
						{name}
					</button>
				))}
				{verify && (
					<span className={`ml-auto ${verify.identical ? 'text-green-400' : 'text-red-400'}`}>
						{verify.identical
							? `✅ ${t('conditionsIdentical')}`
							: `❌ ${t('conditionsDifferent')} ${verify.differences.map(d => `${d.condition}: ${d.path}`).join(', ')}`}
					</span>
				)}
			</div>

			{error && <p className="text-red-400 mt-1">{error}</p>}

			{context && (
				<>
					<ul className="font-mono text-gray-500 my-1">
						{context.files.map(f => <li key={f.path}>{f.role === 'test' ? '🧪' : '📄'} {f.path}</li>)}
					</ul>
					<pre className="bg-black/60 border border-gray-800 rounded p-2 overflow-auto max-h-64 text-gray-300">{targetFile?.content}</pre>
					<button type="button" onClick={startRun} disabled={running || !verify?.identical}
						className="mt-2 px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-semibold">
						{running ? t('runningAi') : t('startRun', { condition: context.condition })}
					</button>
				</>
			)}

			{run && <RunResult run={run} />}
		</div>
	);
}

// PM M5: Experiment-Cases anlegen (vor dem ersten Run) und auflisten
export function ExperimentCases({ project }) {
	const { t } = useTranslation();
	const productionFiles = project.files.filter(f => f.role === 'production');
	const [cases, setCases] = useState([]);
	const [form, setForm] = useState({ ...EMPTY_FORM, targetFile: productionFiles[0]?.path ?? '' });
	const [error, setError] = useState(null);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		fetchJson(`${API}/${project.projectId}/cases`)
			.then(setCases)
			.catch(err => setError(err.message));
	}, [project.projectId]);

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
			setCases([...cases, newCase]);
			setForm({ ...EMPTY_FORM, targetFile: form.targetFile });
		} catch (err) {
			setError(err.message);
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="mt-6 border-t border-gray-800 pt-4">
			<div className="flex items-center justify-between mb-3">
				<h4 className="font-bold text-blue-400">{t('experimentCases')}</h4>
				{/* PM M4: alle Daten des Projekts als JSON-Datei (Server sendet sie als Download) */}
				<a href={`${API}/${project.projectId}/export`} className="text-xs px-3 py-1 rounded bg-gray-800 hover:bg-gray-700">
					{t('exportJson')}
				</a>
			</div>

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
							<ConditionPreview projectId={project.projectId} caseDef={c} />
							<RunComparison projectId={project.projectId} caseId={c.caseId} />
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

				<div className="flex gap-2">
					<select className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 [color-scheme:dark]" value={form.targetFile} onChange={update('targetFile')}>
						{productionFiles.map(f => <option key={f.path} value={f.path} className="bg-gray-900 text-gray-200">{f.path}</option>)}
					</select>
					<input className={`${inputClass} w-24`} type="number" min={1} max={targetLines.length} value={form.anchorLine} onChange={update('anchorLine')} title={t('caseLine')} />
				</div>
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
