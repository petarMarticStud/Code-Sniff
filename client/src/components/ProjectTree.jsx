import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExperimentCases } from './ExperimentCases';

// SHRD M1: Baut aus den relativen Dateipfaden eine Ordnerstruktur.
function buildTree(files) {
	const root = { name: '', children: {}, files: [] };
	for (const file of files) {
		const parts = file.path.split('/');
		let node = root;
		for (const dir of parts.slice(0, -1)) {
			node.children[dir] ??= { name: dir, children: {}, files: [] };
			node = node.children[dir];
		}
		node.files.push({ ...file, name: parts[parts.length - 1] });
	}
	return root;
}

function Folder({ node, depth, onSelectFile }) {
	const [open, setOpen] = useState(true);
	const folders = Object.values(node.children).sort((a, b) => a.name.localeCompare(b.name));

	return (
		<li>
			<button
				onClick={() => setOpen(!open)}
				className="flex items-center gap-2 w-full text-left py-1 hover:text-blue-300"
				style={{ paddingLeft: depth * 16 }}
			>
				<span className="text-gray-500 w-3">{open ? '▾' : '▸'}</span>
				<span className="text-yellow-400">📁</span>
				<span className="text-gray-300">{node.name}</span>
			</button>
			{open && <TreeChildren node={node} depth={depth + 1} folders={folders} onSelectFile={onSelectFile} />}
		</li>
	);
}

function TreeChildren({ node, depth, folders, onSelectFile }) {
	const { t } = useTranslation();
	return (
		<ul>
			{folders.map(f => <Folder key={f.name} node={f} depth={depth} onSelectFile={onSelectFile} />)}
			{node.files.map(file => (
				<li key={file.path}>
					<button
						onClick={() => file.role !== 'build' && onSelectFile(file)}
						disabled={file.role === 'build'}
						className="flex items-center gap-2 w-full text-left py-1 hover:bg-gray-800/50 rounded disabled:cursor-default disabled:hover:bg-transparent"
						style={{ paddingLeft: depth * 16 + 20 }}
						title={file.hasSyntaxError
							? `${t('syntaxErrorsIn')}: ${file.syntaxErrors.map(e => `${t('line')} ${e.line}`).join(', ')}`
							: file.path}
					>
						<span className="text-orange-400">{file.role === 'build' ? '⚙️' : '☕'}</span>
						<span className={`font-mono text-sm ${file.hasSyntaxError ? 'text-red-400' : file.role === 'build' ? 'text-gray-500' : 'text-gray-200'}`}>{file.name}</span>
						{file.role === 'test' && (
							<span className="text-[10px] font-bold uppercase bg-green-500/20 text-green-400 px-2 rounded-full">{t('testFile')}</span>
						)}
						{file.hasSyntaxError && (
							<span className="text-[10px] font-bold uppercase bg-red-500/20 text-red-400 px-2 rounded-full">
								⚠ {t('syntaxError')}
							</span>
						)}
					</button>
				</li>
			))}
		</ul>
	);
}

// PM M3: Baseline – Originalprojekt mit Referenztests in Docker prüfen
function BaselinePanel({ projectId }) {
	const { t } = useTranslation();
	const [baseline, setBaseline] = useState(null);
	const [running, setRunning] = useState(false);
	const [error, setError] = useState(null);

	const runBaseline = async () => {
		setRunning(true);
		setError(null);
		try {
			const res = await fetch(`http://localhost:3000/api/projects/${projectId}/baseline`, { method: 'POST' });
			const json = await res.json();
			if (!res.ok) throw new Error(json.error);
			setBaseline(json.data);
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
						<span className="text-gray-400"> · {baseline.outcome} · {baseline.summary.passed}/{baseline.summary.total} · {(baseline.durationMs / 1000).toFixed(1)} s</span>
					</p>
					<ul className="mt-2 font-mono text-xs">
						{baseline.tests.map(test => (
							<li key={test.className + test.name} className={test.status === 'PASSED' ? 'text-gray-400' : 'text-red-400'}>
								{test.status === 'PASSED' ? '✔' : '✖'} {test.className}.{test.name}
								{test.message && <span className="text-gray-500"> – {test.message}</span>}
							</li>
						))}
					</ul>
				</div>
			)}
		</div>
	);
}

export function ProjectTree({ project, onSelectFile, onClose }) {
	const { t } = useTranslation();
	const tree = useMemo(() => buildTree(project.files), [project]);
	const rootFolders = Object.values(tree.children).sort((a, b) => a.name.localeCompare(b.name));
	const errorCount = project.files.filter(f => f.hasSyntaxError).length;
	const productionCount = project.files.filter(f => f.role === 'production').length;
	const testCount = project.files.filter(f => f.role === 'test').length;

	return (
		<div className="w-full max-w-3xl mx-auto mb-12 bg-gray-900/60 border border-gray-800 rounded-3xl p-6 shadow-xl backdrop-blur">
			<div className="flex justify-between items-start mb-4">
				<div>
					<h3 className="text-xl font-bold text-blue-400">{project.projectName}</h3>
					<p className="text-xs text-gray-400 mt-1">
						{productionCount + testCount} {t('javaFiles')} ({productionCount} {t('productionFiles')}, {testCount} {t('testFiles')})
						{!project.mavenRoot && <span className="text-yellow-500"> · {t('noPomFound')}</span>}
						{errorCount > 0 && <span className="text-red-400"> · {errorCount} {t('withSyntaxErrors')}</span>}
					</p>
					<p className="text-[10px] text-gray-500 mt-1">{t('selectFileHint')}</p>
				</div>
				<button onClick={onClose} className="text-gray-500 hover:text-white text-sm px-2" title={t('closeProject')}>✕</button>
			</div>
			<div className="max-h-[50vh] overflow-auto bg-black/40 rounded-2xl border border-gray-800 p-3">
				<TreeChildren node={tree} depth={0} folders={rootFolders} onSelectFile={onSelectFile} />
			</div>
			{project.mavenRoot !== null && <BaselinePanel key={project.projectId} projectId={project.projectId} />}
			<ExperimentCases key={`cases-${project.projectId}`} project={project} />
		</div>
	);
}
