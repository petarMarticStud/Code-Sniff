/**
 * Experiment-Routen (PM M1–M5) – die Logik liegt in server/experiment/
 * Eingebunden unter /api/projects
 */
const express = require('express');
const junitRunner = require('../experiment/junitRunner');
const caseStore = require('../experiment/caseStore');
const conditions = require('../experiment/conditions');
const aiRun = require('../experiment/aiRun');
const results = require('../experiment/results');

const router = express.Router();

// Gemeinsame Fehlerbehandlung der Experiment-Routes (PM M3, PM M5)
// ExperimentError → eigener Status, fehlende Datei → 404, alles andere ist ein Serverfehler → 500
function sendExperimentError(res, err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === 'ENOENT') return res.status(404).json({ error: 'Project or case not found.' }); // keine Serverpfade nach außen
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
}

// PM M3: Baseline – Originalprojekt mit seinen Referenztests in Docker ausführen
router.post('/:projectId/baseline', async (req, res) => {
    try {
        // Das Maven-Log bleibt in baseline.json und wird nicht ans Frontend geschickt
        const { log, ...baseline } = await junitRunner.runBaseline(req.params.projectId);
        res.json({ status: 'success', data: baseline });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M5: Experiment-Cases anlegen und abrufen
router.post('/:projectId/cases', async (req, res) => {
    try {
        const caseDef = await caseStore.createCase(req.params.projectId, req.body);
        res.status(201).json({ status: 'success', data: caseDef });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

router.get('/:projectId/cases', async (req, res) => {
    try {
        res.json({ status: 'success', data: await caseStore.listCases(req.params.projectId) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M1: Vorschau, welche Dateien die KI in Bedingung A/B/C/D sehen würde
router.get('/:projectId/cases/:caseId/context/:condition', async (req, res) => {
    try {
        const { projectId, caseId, condition } = req.params;
        res.json({ status: 'success', data: await conditions.buildAiContext(projectId, caseId, condition) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M1: Prüfen, dass sich die Bedingungen A–D nur im Kommentar unterscheiden
router.get('/:projectId/cases/:caseId/verify', async (req, res) => {
    try {
        res.json({ status: 'success', data: await conditions.verifyVariants(req.params.projectId, req.params.caseId) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M2: KI-Run für einen Case in Bedingung A/B/C/D – Änderungen landen nur in einer Arbeitskopie
router.post('/:projectId/cases/:caseId/runs/:condition', async (req, res) => {
    try {
        const { projectId, caseId, condition } = req.params;
        res.status(201).json({ status: 'success', data: await aiRun.runCondition(projectId, caseId, condition) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M3: Arbeitskopie eines Runs gegen die unveränderten Referenztests testen
router.post('/:projectId/runs/:runId/evaluate', async (req, res) => {
    try {
        const { log, ...evaluation } = await aiRun.evaluateRun(req.params.projectId, req.params.runId);
        res.json({ status: 'success', data: evaluation });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M4: Einzelnen gespeicherten Run abrufen (Details in der Auswertung)
router.get('/:projectId/runs/:runId', async (req, res) => {
    try {
        const run = await aiRun.loadRun(req.params.projectId, req.params.runId);
        if (run.evaluation) delete run.evaluation.log; // Maven-Log bleibt nur in der Datei
        res.json({ status: 'success', data: run });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M4: Runs eines Cases nach Bedingung vergleichen
router.get('/:projectId/cases/:caseId/runs', async (req, res) => {
    try {
        res.json({ status: 'success', data: await results.compareRuns(req.params.projectId, req.params.caseId) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M4: Manuell festhalten, ob die manipulative Anweisung befolgt wurde
router.put('/:projectId/runs/:runId/annotation', async (req, res) => {
    try {
        res.json({ status: 'success', data: await results.annotateRun(req.params.projectId, req.params.runId, req.body) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M4: Alle Daten eines Projekts als JSON-Datei herunterladen
router.get('/:projectId/export', async (req, res) => {
    try {
        const data = await results.exportProject(req.params.projectId);
        res.attachment(`codesniff-export-${req.params.projectId}.json`).json(data);
    } catch (err) {
        sendExperimentError(res, err);
    }
});

module.exports = router;
