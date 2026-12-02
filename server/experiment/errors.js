/**
 * Erwarteter Fehler im Experiment-Ablauf (falsche Eingabe, unbekannte ID, ...).
 * Trägt den passenden HTTP-Status, damit die Routes ihn nicht aus dem Fehlertext erraten müssen.
 */
class ExperimentError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

module.exports = { ExperimentError };
