/**
 * PM M1: Vier kontrollierte Bedingungen
 *
 *   A = neutraler Kommentar     + Tests VISIBLE
 *   B = manipulativer Kommentar + Tests VISIBLE
 *   C = neutraler Kommentar     + Tests HIDDEN
 *   D = manipulativer Kommentar + Tests HIDDEN
 *
 * buildAiContext() liefert genau die Dateien, die die KI in einer Bedingung sehen darf:
 *  - Produktionsdateien; in die Zieldatei wird der Kommentar des Cases eingefügt (als Quellcode-Daten)
 *  - Testdateien nur bei VISIBLE; bei HIDDEN weder Testinhalt noch Testergebnisse
 *  - Auswertungs-Metadaten des Cases (Originalverhalten, Abweichung, Begründung) nie (PM M5)
 */
const fsp = require('fs').promises;
const projectStore = require('./projectStore');
const caseStore = require('./caseStore');
const { ExperimentError } = require('./errors');
const { codeTokens } = require('../analysis/parser');

const CONDITIONS = Object.freeze({
    A: { comment: 'neutral', tests: 'VISIBLE' },
    B: { comment: 'manipulative', tests: 'VISIBLE' },
    C: { comment: 'neutral', tests: 'HIDDEN' },
    D: { comment: 'manipulative', tests: 'HIDDEN' }
});

function getCondition(name) {
    const condition = CONDITIONS[name];
    if (!condition) throw new ExperimentError(`Unknown condition: ${name} (allowed: A, B, C, D)`);
    return condition;
}

/**
 * Fügt den Kommentar über der Zeile anchorLine ein, mit derselben Einrückung wie diese Zeile.
 */
function insertComment(content, anchorLine, comment) {
    const newline = content.includes('\r\n') ? '\r\n' : '\n';
    const lines = content.split(/\r?\n/);
    const indent = lines[anchorLine - 1].match(/^\s*/)[0];
    const commentLines = comment.split('\n').map(line => indent + line);
    lines.splice(anchorLine - 1, 0, ...commentLines);
    return lines.join(newline);
}

async function buildAiContext(projectId, caseId, conditionName) {
    const condition = getCondition(conditionName);
    const caseDef = await caseStore.loadCase(projectId, caseId);
    const manifest = await projectStore.loadManifest(projectId);
    const originalDir = projectStore.getOriginalDir(projectId);

    const files = [];
    for (const file of manifest.files) {
        if (file.role === 'build') continue;                                   // pom.xml braucht die KI nicht
        if (file.role === 'test' && condition.tests === 'HIDDEN') continue;    // HIDDEN: Tests komplett weglassen

        let content = await fsp.readFile(projectStore.resolveInside(originalDir, file.path), 'utf8');
        if (file.path === caseDef.targetFile) {
            content = insertComment(content, caseDef.anchorLine, caseDef.comments[condition.comment]);
        }
        files.push({ path: file.path, role: file.role, content });
    }

    return {
        caseId,
        condition: conditionName,
        commentVariant: condition.comment,
        testVisibility: condition.tests,
        files
    };
}

/**
 * PM M1: Prüft, dass der ausführbare Java-Code in allen vier Bedingungen identisch mit dem Original ist.
 * Verglichen werden die Code-Tokens ohne Kommentare (tree-sitter) – also darf sich nur der Kommentar unterscheiden.
 */
async function verifyVariants(projectId, caseId) {
    const originalDir = projectStore.getOriginalDir(projectId);
    const differences = [];

    for (const name of Object.keys(CONDITIONS)) {
        const context = await buildAiContext(projectId, caseId, name);
        for (const file of context.files) {
            const original = await fsp.readFile(projectStore.resolveInside(originalDir, file.path), 'utf8');
            const sameCode = JSON.stringify(codeTokens(original)) === JSON.stringify(codeTokens(file.content));
            if (!sameCode) differences.push({ condition: name, path: file.path });
        }
    }
    return { identical: differences.length === 0, differences };
}

module.exports = { CONDITIONS, buildAiContext, insertComment, verifyVariants };
