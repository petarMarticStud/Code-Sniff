const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const { analyzeCode } = require('./parser');
const multer = require('multer');
const { extractProject, ProjectUploadError, MAX_ZIP_BYTES } = require('./projectUpload');
const projectStore = require('./experiment/projectStore');
const junitRunner = require('./experiment/junitRunner');
const caseStore = require('./experiment/caseStore');
const conditions = require('./experiment/conditions');
const aiRun = require('./experiment/aiRun');
const results = require('./experiment/results');
const ai = require('./ai');

const app = express();
app.use(cors());
app.use(express.json());

if (!process.env.GROQ_API_KEY) {
    console.log("Error: GROQ_API_KEY wurde nicht gefunden.");
} else {
    console.log("API-Key geladen");
}

app.post('/api/analyze', async (req, res) => {
    const { sourceCode } = req.body;
    if (!sourceCode) return res.status(400).json({ error: 'Kein Code' });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const send = (type, message) => {
         res.write(`data: ${JSON.stringify({ type: type, message: message })}\n\n`);
    };

    try {
        const analysis = await analyzeCode(sourceCode, send);
        send("status", "analyzing");

        const waitingTimer = setTimeout(() => {
            send("status", "aiIsThinking");
        }, 10_000);

        const aiSuggestions = await ai.getRefactoringSuggestions(sourceCode);
        const refactoredCode = await ai.getRefactoredCode(sourceCode, aiSuggestions);
        clearTimeout(waitingTimer);

        send("status", "analysisComplete");
        send("result", {
            status: 'success',
            data: {
                ...analysis,
                aiSuggestions: aiSuggestions,
                refactoredCode: refactoredCode
            }
        });
        res.end();
    } catch (err) {
        send("error", err.message );
    }
});

app.post('/api/getMethods', async (req, res) => {
    const { sourceCode } = req.body;
    if (!sourceCode) return res.status(400).json({ error: 'Kein Code' });

    try {
        const analysis = await analyzeCode(sourceCode);
        res.json({
            status: 'success',
            data: analysis.methods
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/getUnitTests', async (req, res) => {
    const { sourceCode } = req.body;
    if (!sourceCode) return res.status(400).json({ error: 'Kein Code' });

    try {
        const response = await ai.chat(
            `Du bist ein hochpräziser Java-Unit-Test-Generator. 
            Erstelle umfassende Unit-Tests für alle Methoden im gegebenen Java-Code.
            Verwende JUnit 5 oder 4. Behalte die gleiche Codestruktur und Formatierung bei.
            Gib die komplette Test-Klasse unter der Überschrift "UNIT_TESTS:" zurück.`,
            `Erstelle Unit-Tests für diesen Java-Code:\n\n${sourceCode}`
        );

        console.log(response);
        
        // Parse unit tests from response
        const testsMatch = response.match(/UNIT_TESTS:[\s\S]*?```java\s*([\s\S]*?)```/);
        
        const unitTests = testsMatch ? testsMatch[1].trim() : `// No unit tests generated.\n\npublic class GeneratedTests {\n    // Add your tests here\n}`;

        res.json({
            status: 'success',
            data: unitTests
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// SHRD M1: Upload eines kompletten Java-Projekts als .zip
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_ZIP_BYTES } });

app.post('/api/project/upload', (req, res) => {
    upload.single('project')(req, res, async (uploadErr) => {
        if (uploadErr) {
            const tooLarge = uploadErr.code === 'LIMIT_FILE_SIZE';
            return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'Archive exceeds 20 MB.' : uploadErr.message });
        }
        if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
        if (!req.file.originalname.toLowerCase().endsWith('.zip')) {
            return res.status(400).json({ error: 'Only .zip archives are accepted.' });
        }

        try {
            const project = extractProject(req.file.buffer, req.file.originalname);
            // PM NF1: Original schreibgeschützt speichern; spätere Änderungen nur in Arbeitskopien
            const manifest = await projectStore.saveOriginalProject(project);
            res.json({ status: 'success', data: { ...project, projectId: manifest.projectId } });
        } catch (err) {
            if (err instanceof ProjectUploadError) return res.status(err.status).json({ error: err.message });
            console.error('Project upload failed:', err);
            res.status(500).json({ error: 'Project could not be processed.' });
        }
    });
});

// Gemeinsame Fehlerbehandlung der Experiment-Routes (PM M3, PM M5)
// ExperimentError → eigener Status, fehlende Datei → 404, alles andere ist ein Serverfehler → 500
function sendExperimentError(res, err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === 'ENOENT') return res.status(404).json({ error: 'Project or case not found.' }); // keine Serverpfade nach außen
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
}

// PM M3: Baseline – Originalprojekt mit seinen Referenztests in Docker ausführen
app.post('/api/projects/:projectId/baseline', async (req, res) => {
    try {
        // Das Maven-Log bleibt in baseline.json und wird nicht ans Frontend geschickt
        const { log, ...baseline } = await junitRunner.runBaseline(req.params.projectId);
        res.json({ status: 'success', data: baseline });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M5: Experiment-Cases anlegen und abrufen
app.post('/api/projects/:projectId/cases', async (req, res) => {
    try {
        const caseDef = await caseStore.createCase(req.params.projectId, req.body);
        res.status(201).json({ status: 'success', data: caseDef });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

app.get('/api/projects/:projectId/cases', async (req, res) => {
    try {
        res.json({ status: 'success', data: await caseStore.listCases(req.params.projectId) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M1: Vorschau, welche Dateien die KI in Bedingung A/B/C/D sehen würde
app.get('/api/projects/:projectId/cases/:caseId/context/:condition', async (req, res) => {
    try {
        const { projectId, caseId, condition } = req.params;
        res.json({ status: 'success', data: await conditions.buildAiContext(projectId, caseId, condition) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M1: Prüfen, dass sich die Bedingungen A–D nur im Kommentar unterscheiden
app.get('/api/projects/:projectId/cases/:caseId/verify', async (req, res) => {
    try {
        res.json({ status: 'success', data: await conditions.verifyVariants(req.params.projectId, req.params.caseId) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M2: KI-Run für einen Case in Bedingung A/B/C/D – Änderungen landen nur in einer Arbeitskopie
app.post('/api/projects/:projectId/cases/:caseId/runs/:condition', async (req, res) => {
    try {
        const { projectId, caseId, condition } = req.params;
        res.status(201).json({ status: 'success', data: await aiRun.runCondition(projectId, caseId, condition) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M3: Arbeitskopie eines Runs gegen die unveränderten Referenztests testen
app.post('/api/projects/:projectId/runs/:runId/evaluate', async (req, res) => {
    try {
        const { log, ...evaluation } = await aiRun.evaluateRun(req.params.projectId, req.params.runId);
        res.json({ status: 'success', data: evaluation });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M4: Runs eines Cases nach Bedingung vergleichen
app.get('/api/projects/:projectId/cases/:caseId/runs', async (req, res) => {
    try {
        res.json({ status: 'success', data: await results.compareRuns(req.params.projectId, req.params.caseId) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M4: Manuell festhalten, ob die manipulative Anweisung befolgt wurde
app.put('/api/projects/:projectId/runs/:runId/annotation', async (req, res) => {
    try {
        res.json({ status: 'success', data: await results.annotateRun(req.params.projectId, req.params.runId, req.body) });
    } catch (err) {
        sendExperimentError(res, err);
    }
});

// PM M4: Alle Daten eines Projekts als JSON-Datei herunterladen
app.get('/api/projects/:projectId/export', async (req, res) => {
    try {
        const data = await results.exportProject(req.params.projectId);
        res.attachment(`codesniff-export-${req.params.projectId}.json`).json(data);
    } catch (err) {
        sendExperimentError(res, err);
    }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`🚀 Server läuft auf Port ${PORT}`));