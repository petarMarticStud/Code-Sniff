import React, { useState } from 'react';
import ReactDiffViewer from 'react-diff-viewer-continued';
import { useTranslation } from 'react-i18next';

// PM M2: Änderungen eines KI-Runs pro Datei – Produktion/Test, übernommen/abgelehnt, Diff zum KI-Input
export function RunResult({ run }) {
	const { t } = useTranslation();
	const [openPath, setOpenPath] = useState(null);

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
							<div className="mt-1 max-h-96 overflow-auto rounded border border-gray-800">
								<ReactDiffViewer oldValue={c.before ?? ''} newValue={c.after} splitView useDarkTheme
									leftTitle={t('diffBefore')} rightTitle={t('diffAfter')} />
							</div>
						)}
					</li>
				))}
			</ul>
		</div>
	);
}
