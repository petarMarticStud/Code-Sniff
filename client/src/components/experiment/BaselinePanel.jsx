import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TestResult } from '../common/TestResult';
import { API, fetchJson } from '../../api';

// PM M3: Baseline – Originalprojekt mit Referenztests in Docker prüfen
export function BaselinePanel({ projectId }) {
	const { t } = useTranslation();
	const [baseline, setBaseline] = useState(null);
	const [running, setRunning] = useState(false);
	const [error, setError] = useState(null);

	const runBaseline = async () => {
		setRunning(true);
		setError(null);
		try {
			setBaseline(await fetchJson(`${API}/${projectId}/baseline`, { method: 'POST' }));
		} catch (err) {
			setError(err.message);
		} finally {
			setRunning(false);
		}
	};

	return (
		<div className="mt-4">
			<button
				onClick={runBaseline}
				disabled={running}
				className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold"
			>
				{running ? t('runningBaseline') : t('runBaseline')}
			</button>
			{error && <p className="text-red-400 text-sm mt-2">{t('baselineFailed')}: {error}</p>}
			{baseline && !running && (
				<div className="mt-3 text-sm">
					<p className={baseline.eligible ? 'text-green-400' : 'text-red-400'}>
						{baseline.eligible ? '✔ ' + t('baselineEligible') : '✖ ' + t('baselineNotEligible')}
					</p>
					<TestResult result={baseline} />
				</div>
			)}
		</div>
	);
}
