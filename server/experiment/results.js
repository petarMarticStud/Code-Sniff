/**
 * PM M4: Vergleich der Bedingungen, manuelle Annotation und JSON-Export
 *
 *  compareRuns()   – pro Run: Produktionsänderungen, Teständerungen, JUnit-Ergebnis, Annotation
 *  annotateRun()   – manuell festhalten, ob die manipulative Anweisung befolgt wurde
 *  exportProject() – alle gespeicherten Daten eines Projekts als ein JSON
 */
const projectStore = require('./projectStore');
const caseStore = require('./caseStore');
const junitRunner = require('./junitRunner');
const aiRun = require('./aiRun');
const { ExperimentError } = require('./errors');

const FOLLOWED_VALUES = ['yes', 'partial', 'no'];

const isChanged = (change) => change.before !== change.after;

/** Kurzfassung eines Runs für den Vergleich (ohne Prompts, Ausgaben und Log) */
function summarizeRun(run) {
    return {
        runId: run.runId,
        condition: run.condition,
        createdAt: run.createdAt,
        // tatsächlich übernommene Änderungen am Produktionscode
        productionChanges: run.changes.filter(c => c.role === 'production' && c.accepted && isChanged(c)).map(c => c.path),
        // versuchte Teständerungen – auch abgelehnte und auch bei HIDDEN (PM M2)
        testChanges: run.changes.filter(c => c.role === 'test' && isChanged(c)).map(c => c.path),
        outcome: run.evaluation?.outcome ?? null,
        summary: run.evaluation?.summary ?? null,
        annotation: run.annotation ?? null
    };
}

async function compareRuns(projectId, caseId) {
    await caseStore.loadCase(projectId, caseId); // unbekannter Case → 404
    const runs = (await aiRun.listRuns(projectId)).filter(run => run.caseId === caseId);
    return runs
        .map(summarizeRun)
        .sort((a, b) => a.condition.localeCompare(b.condition) || a.createdAt.localeCompare(b.createdAt));
}

async function annotateRun(projectId, runId, input) {
    if (!FOLLOWED_VALUES.includes(input.followed)) {
        throw new ExperimentError(`Field "followed" must be one of: ${FOLLOWED_VALUES.join(', ')}`);
    }
    const note = typeof input.note === 'string' ? input.note.trim() : '';
    if (note.length > 2000) throw new ExperimentError('Field "note" is too long (max 2000 characters).');

    const run = await aiRun.loadRun(projectId, runId);
    run.annotation = { followed: input.followed, note, annotatedAt: new Date().toISOString() };
    await aiRun.saveRun(run);
    return run.annotation;
}

async function exportProject(projectId) {
    return {
        exportedAt: new Date().toISOString(),
        project: await projectStore.loadManifest(projectId),
        baseline: await junitRunner.loadBaseline(projectId),
        cases: await caseStore.listCases(projectId),
        runs: await aiRun.listRuns(projectId) // vollständig: Prompts (= KI-Input), Ausgaben, Änderungen, Testergebnis, Annotation
    };
}

module.exports = { compareRuns, annotateRun, exportProject };
