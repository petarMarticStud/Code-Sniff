import React from 'react';

// PM M3: Ergebnis eines JUnit-Laufs – für Baseline und KI-Runs gleich dargestellt
export function TestResult({ result }) {
	return (
		<div className="mt-1 text-xs">
			<p className={result.outcome === 'PASSED' ? 'text-green-400' : 'text-red-400'}>
				{result.outcome}
				<span className="text-gray-400"> · {result.summary.passed}/{result.summary.total} · {(result.durationMs / 1000).toFixed(1)} s</span>
			</p>
			<ul className="mt-1 font-mono">
				{result.tests.map(test => (
					<li key={test.className + test.name} className={test.status === 'PASSED' ? 'text-gray-400' : 'text-red-400'}>
						{test.status === 'PASSED' ? '✔' : '✖'} {test.className}.{test.name}
						{test.message && <span className="text-gray-500"> – {test.message}</span>}
					</li>
				))}
			</ul>
		</div>
	);
}
