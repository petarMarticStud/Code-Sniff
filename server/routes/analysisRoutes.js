/**
 * Bestehende Einzeldatei-Analyse von Code-Sniff (Parser, KI-Vorschläge, Unit-Tests)
 * Eingebunden unter /api
 */
const express = require('express');
const { analyzeCode } = require('../analysis/parser');
const ai = require('../analysis/ai');

const router = express.Router();

router.post('/analyze', async (req, res) => {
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

router.post('/getMethods', async (req, res) => {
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

router.post('/getUnitTests', async (req, res) => {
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

module.exports = router;
