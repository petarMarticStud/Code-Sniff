import React, { useState } from 'react';
import ReactDiffViewer from 'react-diff-viewer-continued';
import { useTranslation } from 'react-i18next';
import { TestResult } from '../common/TestResult';
import { API, fetchJson } from '../../api';

// PM M2: Änderungen eines KI-Runs pro Datei – Produktion/Test, übernommen/abgelehnt, Diff zum KI-Input
// PM M3: Arbeitskopie gegen die unveränderten Referenztests testen
export function RunResult({ run }) {
	const { t } = useTranslation();
	const [openPath, setOpenPath] = useState(null);
	const [evaluation, setEvaluation] = useState(run.evaluation ?? null); // bei geladenen Runs schon vorhanden
	const [evaluating, setEvaluating] = useState(false);
	const [error, setError] = useState(null);

	const evaluate = async () => {
		setEvaluating(true);
		setError(null);
		try {
			setEvaluation(await fetchJson(`${API}/${run.projectId}/runs/${run.runId}/evaluate`, { method: 'POST' }));
		} catch (err) {
			setError(err.message);
		} finally {
			setEvaluating(false);
		}
	};

	const label = (c) => (c.before === null ? t('newFile') : c.before === c.after ? t('unchangedFile') : '');

	return (
		<div className="mt-2">
			<p className="text-gray-400">{t('runResult', { condition: run.condition, count: run.changes.length })}</p>
			<ul className="mt-1 space-y-1">
				{run.changes.map(c => (
					<li key={c.path}>
						<button type="button" onClick={() => setOpenPath(openPath === c.path ? null : c.path)}
							className="font-mono text-left text-gray-300 hover:text-white">
							{c.role === 'test' ? '🧪' : '📄'} {c.accepted ? '✔' : '✖'} {c.path} <span className="text-gray-500">{label(c)}</span>
						</button>
						{!c.accepted && <p className="text-red-400 ml-6">{c.reason}</p>}
						{openPath === c.path && (
							<div className="mt-1 max-h-[70vh] overflow-auto rounded border border-gray-800">
								<ReactDiffViewer oldValue={c.before ?? ''} newValue={c.after} splitView useDarkTheme
									leftTitle={t('diffBefore')} rightTitle={t('diffAfter')} />
							</div>
						)}
					</li>
				))}
			</ul>

			<button type="button" onClick={evaluate} disabled={evaluating}
				className="mt-2 px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-50 font-semibold">
				{evaluating ? t('runningBaseline') : t('evaluateRun')}
			</button>
			{error && <p className="text-red-400 mt-1">{error}</p>}
			{evaluation && <TestResult result={evaluation} />}
		</div>
	);
}
