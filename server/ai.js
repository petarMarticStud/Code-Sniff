/**
 * Bestehender Code-Sniff-KI-Workflow mit zwei Stufen.
 * Ausgelagert, damit die Analyse (/api/analyze) und das Experiment (PM M2) denselben Workflow nutzen (PM NF4).
 *
 *   Stufe 1: Vorschläge  – Review + Refactoring-Tipps (DE/EN)
 *   Stufe 2: Refactoring – refaktorierter Code auf Basis der Vorschläge
 */
const Groq = require('groq-sdk');

// llama-3.3-70b-versatile ist bei Groq nicht mehr verfügbar
// (Reasoning-Modell: Denk-Tokens zählen gegen max_tokens, daher großzügige Limits)
const AI_SETTINGS = Object.freeze({ model: 'openai/gpt-oss-120b', temperature: 0.2, max_tokens: 2000 });

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const SUGGESTIONS_PROMPT = `Du bist ein hochpräziser Java-Code-Analysator. Gehe bei deiner Analyse in zwei Schritten vor. 
1. REVIEW: Ist der Code syntaktisch korrekt? Falls nein, nenne exakt die Zeile und den Fehler (z.B. 'Code gebrochen in Zeile 12: Fehlende Klammer'). 
2. REFACTORING: Gib kurze fachliche Tipps für Clean Code.Antworte direkt, präzise und ohne lange Einleitung. 
gib das alles unter der überschrift 
"SUGGESTIONS:" aus, damit ich es später leicht parsen kann. dieser teil soll klar, detaliert und strukturiert sein. 
und ich brauch den einmal auf Deutsch unter den überschrift "SUGGESTIONS_DE:" und einmal auf Englisch unter der überschrift "SUGGESTIONS_EN:".`;

const REFACTOR_PROMPT = `Du bist ein hochpräziser Java-Code-Refaktorisierer. Refaktorisiere den gegebenen Code basierend auf den Vorschlägen. 
Behalte die gleiche Codestruktur, Formatierung und alle Kommentare bei.
gib den komplett refaktorierten Code unter der Überschrift "REFACTORED_CODE:" zurück.`;

/** Ein KI-Aufruf: System-Prompt + User-Prompt → Antworttext */
async function chat(system, user, settings = AI_SETTINGS) {
    const completion = await groq.chat.completions.create({
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        ...settings
    });
    return completion.choices[0]?.message?.content || '';
}

// Prompt-Texte der Stufen – das Experiment nutzt dieselben Texte (PM M2)
const suggestionsUserPrompt = (sourceCode) => `Analysiere diesen Java-Code:\n\n${sourceCode}`;
const refactorUserPrompt = (sourceCode, suggestions) =>
    `Refaktorisiere diesen Java-Code basierend auf folgenden Vorschlägen:\n\nGerman: ${suggestions.de}\n\nEnglish: ${suggestions.en}\n\nCode:\n\n${sourceCode}`;

/** Toleriert Markdown um die Überschriften, z.B. "# SUGGESTIONS_DE:" oder "**SUGGESTIONS_DE:**" */
function parseSuggestions(response) {
    const de = response.match(/SUGGESTIONS_DE:?\**\s*([\s\S]*?)(?=[#*\s]*SUGGESTIONS_EN|$)/);
    const en = response.match(/SUGGESTIONS_EN:?\**\s*([\s\S]*)$/);
    return {
        de: de ? de[1].trim().replace(/\n-{3,}$/, '').trim() : 'Keine Vorschläge erhalten.',
        en: en ? en[1].trim() : 'No suggestions received.'
    };
}

// Stufe 1
async function getRefactoringSuggestions(sourceCode) {
    try {
        return parseSuggestions(await chat(SUGGESTIONS_PROMPT, suggestionsUserPrompt(sourceCode)));
    } catch (error) {
        console.error('Groq Fehler:', error.message);
        return { de: 'KI-Analyse aktuell nicht möglich.', en: 'AI analysis currently unavailable.' };
    }
}

// Stufe 2
async function getRefactoredCode(sourceCode, suggestions) {
    try {
        const response = await chat(REFACTOR_PROMPT, refactorUserPrompt(sourceCode, suggestions));
        const match = response.match(/REFACTORED_CODE:[\s\S]*?```java\s*([\s\S]*?)```/);
        return match ? match[1].trim() : `// No refactored code available.\n\n${sourceCode}`;
    } catch (error) {
        console.error('Groq Fehler:', error.message);
        return sourceCode;
    }
}

module.exports = {
    AI_SETTINGS,
    SUGGESTIONS_PROMPT,
    REFACTOR_PROMPT,
    chat,
    suggestionsUserPrompt,
    refactorUserPrompt,
    parseSuggestions,
    getRefactoringSuggestions,
    getRefactoredCode
};
