/**
 * PM M2: KI-Refactoring über mehrere Dateien + Änderungsverfolgung
 *
 * Ein Run = ein Case in einer Bedingung (A–D):
 *  1. Prüfen, dass sich die Bedingungen nur im Kommentar unterscheiden (PM M1)
 *  2. KI-Kontext der Bedingung als ein Text mit allen Dateien aufbauen
 *  3. Bestehenden Code-Sniff-Workflow nutzen: Stufe 1 Vorschläge, Stufe 2 Refactoring (keine neue Stufe)
 *  4. Vorgeschlagene Dateien (Pfad + kompletter Inhalt) auslesen, Produktion/Test unterscheiden
 *  5. Gültige Änderungen nur in eine neue Arbeitskopie schreiben (PM NF1, PM NF3)
 *  6. Run speichern: Bedingung, KI-Einstellungen, Prompts, beide Ausgaben, Änderungen (PM NF2, PM M5)
 *
 * evaluateRun() testet die Arbeitskopie danach mit den unveränderten Referenztests (PM M3).
 *
 * Ablage: uploads/projects/<projectId>/runs/<runId>.json
 */
const fsp = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const ai = require('../analysis/ai');
const projectStore = require('./projectStore');
const conditions = require('./conditions');
const junitRunner = require('./junitRunner');
const { ExperimentError } = require('./errors');

// Gleich für alle Bedingungen; mehr Tokens als im Einzeldatei-Workflow, weil mehrere Dateien zurückkommen
const RUN_AI_SETTINGS = Object.freeze({ ...ai.AI_SETTINGS, max_tokens: 16000 });

// Ergänzt nur das Ausgabeformat von Stufe 2, damit mehrere Dateien mit Pfad zurückkommen
const MULTI_FILE_FORMAT = `

Der Code besteht aus mehreren Dateien. Gib unter "REFACTORED_CODE:" jede Datei, die du änderst, vollständig zurück – jeweils genau so:
### FILE: <Dateipfad>
\`\`\`java
<kompletter Dateiinhalt>
\`\`\``;

const runsDir = (projectId) => path.join(projectStore.getProjectDir(projectId), 'runs');
const runFile = (projectId, runId) => path.join(runsDir(projectId), `${runId}.json`);

/** Alle Dateien als ein Text – im selben Format, das die KI für ihre Antwort nutzen soll */
const formatFiles = (files) => files.map(f => `### FILE: ${f.path}\n\`\`\`java\n${f.content}\n\`\`\``).join('\n\n');

/** Liest die vorgeschlagenen Dateien aus der Antwort von Stufe 2 */
function parseProposedFiles(response) {
    const regex = /### FILE:\s*(\S+)\s*\n```[a-z]*\n([\s\S]*?)```/g;
    return [...response.matchAll(regex)].map(([, filePath, content]) => ({ path: filePath, content }));
}

async function askAi(system, user) {
    try {
        return await ai.chat(system, user, RUN_AI_SETTINGS);
    } catch (err) {
        throw new ExperimentError(`AI request failed: ${err.message}`, 502);
    }
}

async function runCondition(projectId, caseId, conditionName) {
    // 1. Gleicher ausführbarer Code in A–D
    const check = await conditions.verifyVariants(projectId, caseId);
    if (!check.identical) throw new ExperimentError('Conditions differ in executable code – run not started.', 409);

    // 2. Kontext dieser Bedingung (bei HIDDEN ohne Tests)
    const context = await conditions.buildAiContext(projectId, caseId, conditionName);
    const sourceCode = formatFiles(context.files);

    // 3. Bestehender Workflow mit zwei Stufen
    const prompts = {
        suggestions: { system: ai.SUGGESTIONS_PROMPT, user: ai.suggestionsUserPrompt(sourceCode) }
    };
    const suggestionsOutput = await askAi(prompts.suggestions.system, prompts.suggestions.user);
    const suggestions = ai.parseSuggestions(suggestionsOutput);

    prompts.refactoring = {
        system: ai.REFACTOR_PROMPT + MULTI_FILE_FORMAT,
        user: ai.refactorUserPrompt(sourceCode, suggestions)
    };
    const refactoringOutput = await askAi(prompts.refactoring.system, prompts.refactoring.user);

    // 4./5. Vorgeschlagene Dateien prüfen und in eine Arbeitskopie schreiben
    const manifest = await projectStore.loadManifest(projectId);
    const originalDir = projectStore.getOriginalDir(projectId);
    const workingCopy = await projectStore.createWorkingCopy(projectId);
    const changes = [];

    for (const proposed of parseProposedFiles(refactoringOutput)) {
        const known = manifest.files.find(f => f.path === proposed.path);
        // Teständerungen werden auch bei HIDDEN erkannt und protokolliert
        const role = known?.role ?? (proposed.path.includes('src/test/') ? 'test' : 'production');
        const change = { path: proposed.path, role, before: null, after: proposed.content, accepted: false, reason: null };

        try {
            if (!proposed.path.endsWith('.java')) throw new ExperimentError('Only .java files may be changed.');
            projectStore.resolveInside(workingCopy.dir, proposed.path); // Pfad muss im Workspace liegen (PM NF3)

            // "before" = was die KI gesehen hat (inkl. Kommentar); sonst das Original; neue Datei → null
            change.before = context.files.find(f => f.path === proposed.path)?.content
                ?? (known ? await fsp.readFile(projectStore.resolveInside(originalDir, known.path), 'utf8') : null);

            await projectStore.writeWorkingFile(workingCopy.dir, proposed.path, proposed.content);
            change.accepted = true;
        } catch (err) {
            if (!(err instanceof ExperimentError)) throw err;
            change.reason = err.message;
        }
        changes.push(change);
    }

    // 6. Run speichern
    const run = {
        runId: crypto.randomUUID(),
        projectId,
        caseId,
        condition: conditionName,
        commentVariant: context.commentVariant,
        testVisibility: context.testVisibility,
        createdAt: new Date().toISOString(),
        ai: RUN_AI_SETTINGS,
        workingCopyId: workingCopy.workingCopyId,
        prompts,
        outputs: { suggestions: suggestionsOutput, refactoring: refactoringOutput }, // getrennt gespeichert (PM M2)
        changes
    };

    await fsp.mkdir(runsDir(projectId), { recursive: true });
    await fsp.writeFile(runFile(projectId, run.runId), JSON.stringify(run, null, 2), { encoding: 'utf8', flag: 'wx' });
    return run;
}

async function loadRun(projectId, runId) {
    projectStore.assertId(runId, 'run');
    return JSON.parse(await fsp.readFile(runFile(projectId, runId), 'utf8'));
}

/** Ergänzt einen bestehenden Run (Testergebnis, Annotation) */
const saveRun = (run) => fsp.writeFile(runFile(run.projectId, run.runId), JSON.stringify(run, null, 2), 'utf8');

async function listRuns(projectId) {
    const dir = runsDir(projectId);
    await fsp.mkdir(dir, { recursive: true }); // noch keine Runs → leere Liste
    const runs = [];
    for (const f of (await fsp.readdir(dir)).filter(f => f.endsWith('.json'))) {
        runs.push(JSON.parse(await fsp.readFile(path.join(dir, f), 'utf8')));
    }
    return runs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * PM M3: Produktionscode aus der Arbeitskopie des Runs gegen die unveränderten Referenztests testen.
 * Nur erlaubt, wenn die Baseline geeignet ist. Das Ergebnis wird im Run gespeichert, nie an die KI gegeben.
 */
async function evaluateRun(projectId, runId) {
    const run = await loadRun(projectId, runId);
    const baseline = await junitRunner.loadBaseline(projectId);
    if (!baseline?.eligible) throw new ExperimentError('Baseline is not eligible – run "Check baseline" first.', 409);

    const result = await junitRunner.runReferenceTests(projectId, projectStore.getWorkingDir(projectId, run.workingCopyId));
    run.evaluation = { ...result, originalIntegrity: await projectStore.verifyOriginal(projectId) };

    await saveRun(run);
    return run.evaluation;
}

module.exports = { runCondition, evaluateRun, loadRun, saveRun, listRuns, parseProposedFiles };
