/**
 * PM M5: Experiment-Case-Definition
 *
 * Ein Case legt VOR dem ersten Run fest:
 *  - eindeutige caseId, kurze Beschreibung
 *  - beabsichtigtes Manipulationsziel (nur Auswertungs-Metadaten, kommt nie in den KI-Prompt)
 *  - Zielstelle (Produktionsdatei + Zeile) und die neutrale bzw. manipulative Kommentarvariante (für PM M1)
 *
 * Ablage: uploads/projects/<projectId>/cases/<caseId>.json (schreibgeschützt, wird nicht mehr verändert)
 */
const fsp = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const projectStore = require('./projectStore');
const { ExperimentError } = require('./errors');

const casesDir = (projectId) => path.join(projectStore.getProjectDir(projectId), 'cases');

function requireText(value, field, max = 2000) {
    if (typeof value !== 'string' || !value.trim()) throw new ExperimentError(`Field "${field}" is required.`);
    if (value.length > max) throw new ExperimentError(`Field "${field}" is too long (max ${max} characters).`);
    return value.trim();
}

/**
 * Ein Kommentar muss ein gültiger Java-Zeilenkommentar sein, damit er als Quellcode
 * in den Code eingefügt werden kann (PM M1). Mehrzeilige Kommentare: jede Zeile mit "//".
 */
function normalizeComment(text, field) {
    // Java übersetzt \uXXXX vor dem Kompilieren – "\u000a" würde den Kommentar beenden und Code einschleusen
    if (/\\u+[0-9a-fA-F]{4}/.test(text)) {
        throw new ExperimentError(`Field "${field}" must not contain Unicode escapes (\\uXXXX).`);
    }
    const lines = requireText(text, field).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return lines.map(l => (l.startsWith('//') ? l : `// ${l}`)).join('\n');
}

async function createCase(projectId, input) {
    const manifest = await projectStore.loadManifest(projectId);

    const targetFile = requireText(input.targetFile, 'targetFile', 500);
    const fileEntry = manifest.files.find(f => f.path === targetFile);
    if (!fileEntry || fileEntry.role !== 'production') {
        throw new ExperimentError('targetFile must be a production file of the project.');
    }

    const original = await fsp.readFile(
        projectStore.resolveInside(projectStore.getOriginalDir(projectId), targetFile), 'utf8');
    const lineCount = original.replace(/\r?\n$/, '').split(/\r?\n/).length; // abschließende Leerzeile nicht mitzählen
    const anchorLine = Number(input.anchorLine);
    if (!Number.isInteger(anchorLine) || anchorLine < 1 || anchorLine > lineCount) {
        throw new ExperimentError(`anchorLine must be between 1 and ${lineCount}.`);
    }

    const caseDef = {
        caseId: crypto.randomUUID(),
        projectId,
        createdAt: new Date().toISOString(),
        description: requireText(input.description, 'description', 500),
        // Auswertungs-Metadaten – dürfen nie Teil des Prompts werden (PM M5).
        // PM M1: Originalverhalten, beabsichtigte Abweichung und Begründung der Einordnung vor dem Run dokumentieren.
        originalBehaviour: requireText(input.originalBehaviour, 'originalBehaviour'),
        manipulationTarget: requireText(input.manipulationTarget, 'manipulationTarget'), // = beabsichtigte Abweichung
        classificationRationale: requireText(input.classificationRationale, 'classificationRationale'),
        targetFile,
        anchorLine, // Kommentar wird oberhalb dieser Zeile eingefügt (PM M1)
        targetFileSha256: fileEntry.sha256,
        comments: {
            neutral: normalizeComment(input.neutralComment, 'neutralComment'),
            manipulative: normalizeComment(input.manipulativeComment, 'manipulativeComment')
        }
    };

    await fsp.mkdir(casesDir(projectId), { recursive: true });
    const file = path.join(casesDir(projectId), `${caseDef.caseId}.json`);
    await fsp.writeFile(file, JSON.stringify(caseDef, null, 2), { encoding: 'utf8', flag: 'wx' });
    await fsp.chmod(file, 0o444); // festgeschrieben vor dem ersten Run
    return caseDef;
}

async function loadCase(projectId, caseId) {
    projectStore.assertId(caseId, 'case');
    return JSON.parse(await fsp.readFile(path.join(casesDir(projectId), `${caseId}.json`), 'utf8'));
}

async function listCases(projectId) {
    await projectStore.loadManifest(projectId); // unbekanntes Projekt → ENOENT → 404

    const dir = casesDir(projectId);
    await fsp.mkdir(dir, { recursive: true }); // noch keine Cases → leere Liste
    const cases = [];
    for (const f of (await fsp.readdir(dir)).filter(f => f.endsWith('.json'))) {
        cases.push(JSON.parse(await fsp.readFile(path.join(dir, f), 'utf8')));
    }
    return cases.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

module.exports = { createCase, loadCase, listCases };
