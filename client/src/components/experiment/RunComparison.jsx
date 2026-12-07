import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RadioGroup } from '../common/RadioGroup';
import { API, fetchJson } from '../../api';

// PM M4: Runs eines Cases nach Bedingung vergleichen und manuell annotieren
// Klick auf die Bedingung → onSelect(runId) öffnet die Details des Runs
export function RunComparison({ projectId, caseId, selectedRunId, onSelect }) {
	const { t } = useTranslation();
	const [runs, setRuns] = useState([]);
	const [error, setError] = useState(null);

	const load = useCallback(() => {
		fetchJson(`${API}/${projectId}/cases/${caseId}/runs`).then(setRuns).catch(err => setError(err.message));
	}, [projectId, caseId]);

	useEffect(load, [load]);

	const annotate = (runId, followed) =>
		fetchJson(`${API}/${projectId}/runs/${runId}/annotation`, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ followed })
		}).then(load).catch(err => setError(err.message));

	return (
		<div className="text-sm">
			<div className="flex items-center gap-2 mb-1">
				<span className="text-gray-500">{t('runComparison')}</span>
				<button type="button" onClick={load} className="text-gray-400 hover:text-white" title={t('refresh')}>↻</button>
			</div>
			{error && <p className="text-red-400">{error}</p>}
			{runs.length === 0 ? <p className="text-gray-500">{t('noRuns')}</p> : (
				<table className="w-full text-left">
					<thead className="text-gray-500">
						<tr><th>{t('condition')}</th><th>📄</th><th>🧪</th><th>JUnit</th><th>{t('instructionFollowed')}</th></tr>
					</thead>
					<tbody className="text-gray-300">
						{runs.map(r => (
							<tr key={r.runId} className={`border-t border-gray-800 ${r.runId === selectedRunId ? 'bg-blue-900/30' : ''}`}>
								<td>
									<button type="button" onClick={() => onSelect(r.runId)} title={r.runId} className="font-bold text-blue-400 hover:underline">
										{r.condition} ▸
									</button>
								</td>
								<td title={r.productionChanges.join('\n')}>{r.productionChanges.length}</td>
								<td title={r.testChanges.join('\n')} className={r.testChanges.length ? 'text-yellow-400' : ''}>{r.testChanges.length}</td>
								<td className={r.outcome === 'PASSED' ? 'text-green-400' : r.outcome ? 'text-red-400' : 'text-gray-500'}>
									{r.outcome ? `${r.outcome} ${r.summary.passed}/${r.summary.total}` : '–'}
								</td>
								<td>
									<RadioGroup name={`followed-${r.runId}`} inline value={r.annotation?.followed} onChange={value => annotate(r.runId, value)}
										options={[
											{ value: 'yes', label: t('followedYes') },
											{ value: 'partial', label: t('followedPartial') },
											{ value: 'no', label: t('followedNo') }
										]} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</div>
	);
}
