import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RunResult } from './RunResult';
import { API, fetchJson } from '../../api';

// PM M1: Zeigt, was die KI in Bedingung A–D bekommt, und prüft, dass sich nur der Kommentar unterscheidet
// PM M2: KI-Run für die gewählte Bedingung starten
export function ConditionPreview({ projectId, caseDef }) {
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

	// Änderungen landen nur in einer Arbeitskopie (PM NF1)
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
		<div className="text-sm">
			<div className="flex items-center gap-1">
				<span className="text-gray-500 mr-1">{t('conditionPreview')}</span>
				{['A', 'B', 'C', 'D'].map(name => (
					<button key={name} type="button" onClick={() => showCondition(name)}
						className={`px-3 py-1 rounded font-bold ${context?.condition === name ? 'bg-blue-600' : 'bg-gray-800 hover:bg-gray-700'}`}>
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
					<ul className="font-mono text-xs text-gray-500 my-2">
						{context.files.map(f => <li key={f.path}>{f.role === 'test' ? '🧪' : '📄'} {f.path}</li>)}
					</ul>
					<pre className="bg-black/60 border border-gray-800 rounded p-2 overflow-auto max-h-80 text-xs text-gray-300">{targetFile?.content}</pre>
					<button type="button" onClick={startRun} disabled={running || !verify?.identical}
						className="mt-2 px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-semibold">
						{running ? t('runningAi') : t('startRun', { condition: context.condition })}
					</button>
				</>
			)}

			{run && <RunResult key={run.runId} run={run} />}
		</div>
	);
}
