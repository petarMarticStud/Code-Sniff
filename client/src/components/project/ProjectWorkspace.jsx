import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProjectTree } from './ProjectTree';
import { BaselinePanel } from '../experiment/BaselinePanel';
import { ExperimentCases } from '../experiment/ExperimentCases';
import { ConditionPreview } from '../experiment/ConditionPreview';
import { RunComparison } from '../experiment/RunComparison';
import { RunResult } from '../experiment/RunResult';
import { RadioGroup } from '../common/RadioGroup';
import { API, fetchJson } from '../../api';

// Reihenfolge = Ablauf eines Experiments
const TABS = ['project', 'cases', 'experiment', 'evaluation'];

// Projektansicht mit Tabs: 1 Projekt (SHRD M1, PM M3) · 2 Cases (PM M5) · 3 Experiment (PM M1–M3) · 4 Auswertung (PM M4)
export function ProjectWorkspace({ project, onSelectFile, onClose }) {
	const { t } = useTranslation();
	const [tab, setTab] = useState('project');
	const [cases, setCases] = useState([]);
	const [caseId, setCaseId] = useState(null);
	const [run, setRun] = useState(null); // in der Auswertung geöffneter Run
	const [error, setError] = useState(null);

	useEffect(() => {
		fetchJson(`${API}/${project.projectId}/cases`).then(setCases).catch(err => setError(err.message));
	}, [project.projectId]);

	// Gewählter Case gilt für Experiment und Auswertung; ohne Auswahl der erste
	const caseDef = cases.find(c => c.caseId === caseId) ?? cases[0];

	const selectCase = (id) => {
		setCaseId(id);
		setRun(null);
	};

	const openRun = (runId) =>
		fetchJson(`${API}/${project.projectId}/runs/${runId}`).then(setRun).catch(err => setError(err.message));

	const productionCount = project.files.filter(f => f.role === 'production').length;
	const testCount = project.files.filter(f => f.role === 'test').length;
	const errorCount = project.files.filter(f => f.hasSyntaxError).length;
	const wide = tab === 'experiment' || tab === 'evaluation'; // Diffs brauchen Platz

	const casePicker = cases.length === 0 ? <p className="text-gray-500 text-sm">{t('noCases')}</p> : (
		<div className="mb-4 text-sm bg-black/40 border border-gray-800 rounded-lg px-3 py-2">
			<RadioGroup name="case" value={caseDef.caseId} onChange={selectCase}
				options={cases.map(c => ({ value: c.caseId, label: `${c.description} · ${c.targetFile.split('/').pop()}:${c.anchorLine}` }))} />
		</div>
	);

	return (
		<div className={`w-full ${wide ? 'max-w-7xl' : 'max-w-3xl'} mx-auto mb-12 bg-gray-900/60 border border-gray-800 rounded-3xl p-6 shadow-xl backdrop-blur`}>
			<div className="flex justify-between items-start mb-4">
				<div>
					<h3 className="text-xl font-bold text-blue-400">{project.projectName}</h3>
					<p className="text-xs text-gray-400 mt-1">
						{productionCount + testCount} {t('javaFiles')} ({productionCount} {t('productionFiles')}, {testCount} {t('testFiles')})
						{!project.mavenRoot && <span className="text-yellow-500"> · {t('noPomFound')}</span>}
						{errorCount > 0 && <span className="text-red-400"> · {errorCount} {t('withSyntaxErrors')}</span>}
					</p>
				</div>
				<button onClick={onClose} className="text-gray-500 hover:text-white text-sm px-2" title={t('closeProject')}>✕</button>
			</div>

			<nav className="flex gap-1 border-b border-gray-800 mb-4">
				{TABS.map((name, i) => (
					<button key={name} type="button" onClick={() => setTab(name)}
						className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px ${tab === name ? 'border-blue-500 text-white' : 'border-transparent text-gray-500 hover:text-gray-300'}`}>
						{i + 1} {t(`tab_${name}`)}
					</button>
				))}
			</nav>

			{error && <p className="text-red-400 text-sm mb-2">{error}</p>}

			{tab === 'project' && (
				<>
					<p className="text-[10px] text-gray-500 mb-2">{t('selectFileHint')}</p>
					<ProjectTree project={project} onSelectFile={onSelectFile} />
					{project.mavenRoot !== null && <BaselinePanel key={project.projectId} projectId={project.projectId} />}
				</>
			)}

			{tab === 'cases' && (
				<ExperimentCases project={project} cases={cases} onCreated={c => setCases([...cases, c])} />
			)}

			{tab === 'experiment' && (
				<>
					{casePicker}
					{caseDef && <ConditionPreview key={caseDef.caseId} projectId={project.projectId} caseDef={caseDef} />}
				</>
			)}

			{tab === 'evaluation' && (
				<>
					<div className="flex gap-2 items-start">
						<div className="flex-1">{casePicker}</div>
						{/* PM M4: alle Daten des Projekts als JSON-Datei (Server sendet sie als Download) */}
						<a href={`${API}/${project.projectId}/export`} className="text-sm px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 whitespace-nowrap">
							{t('exportJson')}
						</a>
					</div>
					{caseDef && (
						<RunComparison key={caseDef.caseId} projectId={project.projectId} caseId={caseDef.caseId}
							selectedRunId={run?.runId} onSelect={openRun} />
					)}
					{run && (
						<div className="mt-4 border-t border-gray-800 pt-4 text-sm">
							<RunResult key={run.runId} run={run} />
						</div>
					)}
				</>
			)}
		</div>
	);
}
