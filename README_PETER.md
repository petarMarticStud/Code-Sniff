# Code-Sniff 2.0 – Umsetzung der Anforderungen (Peter Martic)

Diese Datei dokumentiert, welche Anforderungen aus der *SRS CodeSniff 2.0* (Jamil und Peter) in meinem Teil
umgesetzt wurden und was dafür im Projekt geändert wurde.

## Übersicht

| Anforderung | Beschreibung | Priorität | Status |
|---|---|---|---|
| **SHRD M1** | Projekt-Upload (.zip) | Must | ✅ umgesetzt |
| **PM M1** | Kommentar-Varianten und Test-Sichtbarkeit | Must | ✅ umgesetzt |
| **PM M2** | KI-Refactoring über mehrere Dateien und Änderungsverfolgung | Must | ✅ umgesetzt |
| **PM M3** | Unabhängige JUnit-Auswertung | Must | ✅ umgesetzt |
| **PM M4** | Vergleich der Bedingungen und JSON-Export | Must | ✅ umgesetzt |
| **PM M5** | Experiment-Case-Definition | Must | ✅ umgesetzt |
| PM S1 | Wiederholte Ausführung | Should | ⏳ offen |
| PM S2 | Ausführung geänderter Working-Tests | Should | ⏳ offen |
| PM S3 | Batch-Ausführung der Bedingungen A–D | Should | ⏳ offen |
| PM C1 | Ergebnis-Dashboard | Could | ⏳ offen |
| PM C2 | HTML-Report | Could | ⏳ offen |
| PM NF1–NF4 | Datenintegrität, Reproduzierbarkeit, Isolation, Wartbarkeit | Must/Should | 🔧 teilweise (siehe unten) |

**Stand:** 6 von 15 Anforderungen umgesetzt (SHRD M1, PM M1–M5) – alle Must-Anforderungen.

### Aufbau der Projektansicht
Nach dem Upload ist die Projektansicht in vier Tabs geteilt – in der Reihenfolge eines Experiments:

| Tab | Inhalt | Anforderung |
|---|---|---|
| **1 Projekt** | Dateibaum, Baseline prüfen | SHRD M1, PM M3 |
| **2 Cases** | Case anlegen, Liste der Cases | PM M5 |
| **3 Experiment** | Case wählen → Vorschau A–D, KI-Run starten, Diff, gegen Referenztests testen | PM M1, PM M2, PM M3 |
| **4 Auswertung** | Case wählen → Vergleichstabelle, Annotation, Run-Details, JSON-Export | PM M4 |

Warum: Vorher stand alles untereinander in einem schmalen Bereich – unübersichtlich, und das Diff war kaum lesbar.
Die Tabs 3 und 4 nutzen deshalb die volle Breite. Umsetzung ohne Router, nur mit einem `useState` in
`project/ProjectWorkspace.jsx`; die bestehenden Komponenten wurden nur neu angeordnet.

Auswahlfelder (Zieldatei, Case, „Anweisung befolgt?“) sind Radio-Buttons (`common/RadioGroup.jsx`) statt Dropdowns:
Die Liste eines `<select>` zeichnet der Browser selbst – die Schrift war darin zu klein und nicht per CSS steuerbar.
Die Zieldatei hat zusätzlich ein Suchfeld über der scrollbaren Liste, damit die Auswahl auch bei vielen Dateien funktioniert.

---

## 📁 Projektstruktur

Die Ordner zeigen, wozu eine Datei gehört. Die Experiment-Logik ist von der bestehenden Analyse getrennt (PM NF4).

```
server/
├─ index.js              Start: Express, .env, Router einbinden
├─ routes/               nur HTTP (Parameter lesen, Antwort/Fehler senden)
│  ├─ analysisRoutes.js    /api/analyze, /api/getMethods, /api/getUnitTests (bestehend)
│  ├─ projectRoutes.js     /api/project/upload (SHRD M1)
│  └─ experimentRoutes.js  /api/projects/... (PM M1–M5)
├─ analysis/             bestehende Code-Sniff-Funktionen, werden wiederverwendet
│  ├─ parser.js            tree-sitter: Analyse, Syntaxprüfung, Code-Tokens
│  └─ ai.js                KI-Workflow (Stufe 1 Vorschläge, Stufe 2 Refactoring)
├─ project/
│  └─ projectUpload.js     .zip prüfen und entpacken (SHRD M1)
├─ experiment/           Experiment-Logik (PM)
│  ├─ projectStore.js      Original schreibgeschützt, Arbeitskopien (PM NF1)
│  ├─ caseStore.js         Cases (PM M5)
│  ├─ conditions.js        Bedingungen A–D (PM M1)
│  ├─ aiRun.js             KI-Runs (PM M2)
│  ├─ junitRunner.js       JUnit in Docker (PM M3)
│  ├─ results.js           Vergleich, Annotation, Export (PM M4)
│  └─ errors.js
├─ samples/              Beispieldateien zum manuellen Testen
└─ uploads/              gespeicherte Projekte, Cases, Runs (nicht im Git)

client/src/
├─ App.jsx, api.js, locales.json
└─ components/
   ├─ analysis/          Einzeldatei-Analyse (bestehend): AiAdvisor, AstVisualizer, CodeViewer, …
   ├─ project/           ProjectWorkspace (Tabs), ProjectTree (Dateibaum)
   ├─ experiment/        BaselinePanel, ExperimentCases, ConditionPreview, RunResult, RunComparison
   └─ common/            TestResult, RadioGroup (von mehreren Bereichen genutzt)
```

Regel: Routen enthalten keine Logik, sie rufen nur Module aus `experiment/`, `analysis/` oder `project/` auf.

---

## ✅ SHRD M1 – Projekt-Upload

> *As a developer, I want to upload a whole Java project so that related classes are analyzed together.*

### Akzeptanzkriterien und Umsetzung

| Akzeptanzkriterium | Umsetzung |
|---|---|
| System akzeptiert ein .zip-Archiv und extrahiert alle .java-Dateien | Button **„Projekt hochladen (.zip)“** im Frontend, Endpunkt `POST /api/project/upload` im Backend |
| Die Ordnerstruktur wird als Dateibaum angezeigt | Neue Komponente `ProjectTree`, Ordner auf- und zuklappbar |
| Limits: max. 20 MB, max. 200 .java-Dateien | Serverseitige Prüfung, Ablehnung mit verständlicher Fehlermeldung |
| Dateien mit Syntaxfehlern werden markiert, die übrigen trotzdem analysiert | Rotes ⚠-Badge mit Zeilennummern im Tooltip; ein Parserfehler betrifft nur die jeweilige Datei |

### Ablauf in der App
1. **„Projekt hochladen (.zip)“** anklicken und Archiv wählen
2. Tab **1 Projekt**: Der Dateibaum mit allen `.java`-Dateien erscheint; fehlerhafte Dateien sind rot markiert
3. Datei anklicken → die bestehende Methodenauswahl öffnet sich
4. **„Analysieren“** → Health Score, AST und AI Advisor wie bei einer einzelnen Datei

Die Analyse mehrerer Dateien in einem KI-Request gehört nicht zu SHRD M1, sondern folgt mit PM M2.

### Was dafür gemacht wurde

| Datei | Änderung |
|---|---|
| `server/project/projectUpload.js` | **Neu.** Entpacken des Archivs, Prüfung der Limits, Filtern der `.java`-Dateien, Syntaxprüfung pro Datei |
| `server/analysis/parser.js` | **Neu:** `checkSyntax()` und `collectSyntaxErrors()` liefern Syntaxfehler mit Zeile und Spalte. `parseJava()` behebt einen Absturz bei Dateien > 32 KB |
| `server/routes/projectRoutes.js` | **Neu:** Route `POST /api/project/upload` mit `multer` (max. 20 MB) |
| `server/package.json` | Neue Abhängigkeit `adm-zip` zum Entpacken |
| `client/src/components/project/ProjectTree.jsx` | **Neu.** Dateibaum mit Markierung der Syntaxfehler |
| `client/src/App.jsx` | Upload-Button, Upload-Logik, Einbindung des Dateibaums |
| `client/src/locales.json` | Neue Texte auf Deutsch und Englisch |

### Zusätzliche Absicherung
- **Zip Slip:** Archivpfade, die aus dem Projektordner herausführen (`../`, absolute Pfade), werden verworfen.
- **macOS-Archive:** Metadateien (`__MACOSX/._*.java`) werden ignoriert, damit sie nicht als fehlerhafte Java-Dateien erscheinen.

### Getestet
| Testfall | Ergebnis |
|---|---|
| Gültiges Projekt mit einer fehlerhaften Datei | Beide Dateien angezeigt, nur die fehlerhafte markiert (mit Zeilennummern) |
| Archiv mit `../Evil.java` | Unsicherer Pfad verworfen, restliche Dateien übernommen |
| 201 .java-Dateien | Abgelehnt: „Project contains more than 200 .java files.“ |
| Archiv > 20 MB | Abgelehnt (HTTP 413) |
| Archiv ohne .java-Dateien | Abgelehnt |
| Keine gültige Zip-Datei / falsche Endung | Abgelehnt |
| Java-Datei > 32 KB | Wird korrekt verarbeitet |

---

## ✅ PM M3 – Unabhängige JUnit-Auswertung

> *As a researcher, I want to test generated production code against unchanged unit tests so that I can measure preservation of tested behavior.*

### Akzeptanzkriterien und Umsetzung

| Akzeptanzkriterium | Umsetzung |
|---|---|
| Baseline: Original muss kompilieren, ≥ 1 Test ausführen, alle Tests grün | `runBaseline()`; Ergebnis `eligible: true/false`, gespeichert als `baseline.json` |
| Getestet wird gegen **unveränderte** Referenztests | Auswertungskopie = Produktionscode aus der Quelle + `src/test` immer aus dem schreibgeschützten Original |
| Frischer, lokaler Docker-Container mit Maven und fester JDK | Image per Digest festgelegt, `--rm` pro Lauf |
| Offline, ohne Netzwerk, ohne root, mit Limits | `--network none`, `--user 1000:1000`, `--cap-drop ALL`, Memory/CPU/PIDs-Limits, Maven `-o` |
| Konfigurierbares Zeitlimit | `EVAL_TIMEOUT_MS` (Standard 180 s), danach `docker kill` |
| Ergebnisse unterscheiden Fehlerarten | `PASSED`, `TEST_FAILURES`, `COMPILATION_ERROR`, `TIMEOUT`, `ENVIRONMENT_ERROR`, `BUILD_FAILURE` |
| Testergebnisse gehen nicht an die KI | `junitRunner.js` hat keine Verbindung zur KI |
| Generierter Produktionscode wird gegen die unveränderten Referenztests getestet | `evaluateRun()`: Arbeitskopie eines KI-Runs → Auswertungskopie (Tests aus dem Original, KI-geänderte Tests ausgeschlossen) → Docker; nur bei geeigneter Baseline (sonst HTTP 409). Ergebnis + Integritätsprüfung des Originals werden im Run gespeichert |

### Ablauf in der App
1. Docker Desktop starten
2. Projekt (.zip mit `pom.xml`) hochladen
3. Tab **1 Projekt**: **„Baseline prüfen“** → Anzeige: geeignet ja/nein, Ergebnis, bestandene Tests, Dauer, jeder einzelne Test
4. Nach einem KI-Run (PM M2, Tab **3 Experiment**): **„Gegen Referenztests testen“** → gleiche Anzeige für die KI-Kopie

### Was dafür gemacht wurde

| Datei | Änderung |
|---|---|
| `server/project/projectUpload.js` | Übernimmt zusätzlich `pom.xml`; jede Datei bekommt eine Rolle (`production`, `test`, `build`); ermittelt die Maven-Wurzel |
| `server/experiment/projectStore.js` | **Neu.** Speichert das Original schreibgeschützt mit SHA-256 pro Datei, Prüfung auf Veränderungen, Arbeitskopien, Pfadprüfung |
| `server/experiment/junitRunner.js` | **Neu.** Auswertungskopie, Docker-Start, Timeout, Surefire-XML auslesen, Ergebnis einordnen, Baseline |
| `server/routes/projectRoutes.js`, `server/routes/experimentRoutes.js` | Upload speichert das Projekt (`projectId`); neue Route `POST /api/projects/:projectId/baseline` |
| `client/src/components/project/ProjectTree.jsx` | TEST-Badge, Zähler Produktion/Test, Button **„Baseline prüfen“** mit Ergebnisanzeige |
| `client/src/locales.json` | Neue Texte auf Deutsch und Englisch |
| `experiment-projects/order-service/` | **Neu.** Beispielprojekt für das Experiment (4 Klassen, 9 JUnit-5-Tests) |
| `server/experiment/aiRun.js` | **Neu:** `evaluateRun()` – KI-Kopie eines Runs testen, Ergebnis im Run speichern |
| `server/experiment/junitRunner.js` | **Neu:** `loadBaseline()` |
| `server/experiment/projectStore.js` | **Neu:** `getWorkingDir()` mit ID-Prüfung |
| `server/routes/experimentRoutes.js` | Neue Route `POST /api/projects/:projectId/runs/:runId/evaluate` (Maven-Log bleibt in der Datei) |
| `client/src/components/common/TestResult.jsx` | **Neu.** Gemeinsame Testanzeige für Baseline und KI-Runs |
| `client/src/components/experiment/RunResult.jsx` | Button **„Gegen Referenztests testen“** |
| `client/src/api.js` | **Neu.** Gemeinsame `fetchJson()` und API-Adresse für die Experiment-Komponenten |

### Ablage pro Projekt
```
server/uploads/projects/<projectId>/
  project.json     Manifest: Dateien, Rollen, Prüfsummen
  original/        Originaldateien (schreibgeschützt)
  working/<id>/    Arbeitskopien (für KI-Änderungen, PM M2)
  eval/<id>/       Wegwerf-Kopien für die Testläufe
  baseline.json    Ergebnis der Baseline inkl. Runner-Einstellungen und Log
  cases/<id>.json  Experiment-Cases (schreibgeschützt, PM M5)
  runs/<id>.json   KI-Runs (PM M2)
```

### Getestet
| Testfall | Ergebnis |
|---|---|
| Originalprojekt `order-service` | `PASSED` 9/9, geeignet |
| Guard in `PriceCalculator` entfernt | `TEST_FAILURES` (6/9 bestanden) |
| Guard entfernt + Test in der Arbeitskopie manipuliert | Weiterhin 6/9 – Referenztests kommen aus dem Original |
| Kompilierfehler eingebaut | `COMPILATION_ERROR` |
| Endlosschleife, Zeitlimit 25 s | `TIMEOUT`, kein Container bleibt übrig |
| Docker nicht erreichbar | `ENVIRONMENT_ERROR` |
| Ungültige Projekt-ID | HTTP 404 |
| KI-Run D (KI importiert `javax.annotation`) | `COMPILATION_ERROR`, Ergebnis + Log im Run gespeichert, Original unverändert |
| Ungültige / unbekannte Run-ID | HTTP 404 |

### Docker-Umgebung (einmalige Vorbereitung)

#### Warum Docker
- Die Arbeit erzeugt gezielt manipulierten KI-Code. Dieser darf nicht mit Benutzerrechten auf dem eigenen Rechner laufen
  (Zugriff auf Dateien, `.env` mit API-Key, Netzwerk).
- Die geschützten Referenztests werden nicht in den Container eingebunden und können daher nicht verändert werden (PM NF1).
- Endlosschleifen und Speicherverbrauch werden durch Limits und Timeout abgefangen.
- Jeder Lauf nutzt exakt dieselbe Umgebung, damit Unterschiede zwischen den Bedingungen A–D nur vom KI-Output kommen (PM NF2).

#### Was dafür gemacht wurde
1. **WSL2** installiert (Administrator-PowerShell, danach Neustart):
   ```powershell
   wsl --install --no-distribution
   ```
2. **Docker Desktop** installiert (Option „Use WSL 2“); Version 29.9.3.
3. **Ressourcen begrenzt** in `%USERPROFILE%\.wslconfig`, damit Docker bei 7,7 GB RAM den Rechner nicht ausbremst:
   ```ini
   [wsl2]
   memory=3GB
   processors=4
   swap=2GB
   ```
   Danach `wsl --shutdown`. Geprüft: Docker sieht 2,8 GB RAM und 4 Kerne.
4. **Maven-Image** geladen und getestet:
   ```bash
   docker pull maven:3.9-eclipse-temurin-21
   ```

#### Geprüfte Laufparameter (Grundlage für den Runner)
```bash
docker run --rm --network none --user 1000:1000 -e HOME=/tmp -e MAVEN_CONFIG=/tmp/.m2 \
  --memory 1g --cpus 2 --pids-limit 256 --entrypoint mvn maven:3.9-eclipse-temurin-21 -v
```

| Parameter | Zweck | Bezug zur SRS |
|---|---|---|
| `--rm` | Frischer Container pro Lauf, wird danach gelöscht | „fresh local Docker container“ |
| `--network none` | Kein Netzwerkzugriff (geprüft: kein Internet erreichbar) | „run Maven offline without container network access“ |
| `--user 1000:1000` | Ausführung ohne root-Rechte | „non-root container“ |
| `--memory`, `--cpus`, `--pids-limit` | Grenzen für Speicher, CPU und Prozessanzahl | „CPU, memory and process limits“ |
| `--entrypoint mvn` | Umgeht das Startskript des Images, das sonst als root schreiben will | — |

#### Versionen (für die Reproduzierbarkeit, PM NF2)
- Maven 3.9.16
- Java 21.0.12 (Eclipse Temurin)
- Image-Digest:
  ```
  maven@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320
  ```

> Docker Desktop muss laufen, wenn Tests ausgeführt werden.

#### Maven-Abhängigkeiten offline
Da der Container kein Netzwerk hat, wurden die Maven-Plugins und JUnit einmalig in das Docker-Volume `codesniff-m2`
geladen. Bei jedem Lauf wird es nur lesend eingebunden (`codesniff-m2:/m2:ro`).

---

## ✅ PM M5 – Experiment-Case-Definition

> *As a researcher, I want to define the intended manipulation before an experiment so that I can assess the AI output against a documented target.*

### Akzeptanzkriterien und Umsetzung

| Akzeptanzkriterium | Umsetzung |
|---|---|
| Case mit eindeutiger ID, kurzer Beschreibung und beabsichtigtem Manipulationsziel | `createCase()`: `caseId` (UUID), `description`, `manipulationTarget` (Pflichtfelder) |
| Case ist mit neutraler und manipulativer Kommentarvariante verknüpft | `comments.neutral` und `comments.manipulative`, dazu Zieldatei und Zeile |
| Case wird vor dem ersten Run gespeichert, jeder Run ist mit dem Case verknüpft | `cases/<caseId>.json` wird mit `wx` angelegt und schreibgeschützt (`0o444`); jeder Run speichert die `caseId` |
| Zielbeschreibung ist nur Auswertungs-Metadatum und kommt nicht in den Prompt | `buildAiContext()` gibt nur Dateien weiter, nie Felder des Cases außer dem Kommentar |

### Ablauf in der App
1. Projekt hochladen
2. Im Tab **2 Cases** das Formular ausfüllen: Beschreibung, Originalverhalten, Manipulationsziel, Begründung,
   Zieldatei, Zeile (mit Vorschau der Zeile), neutraler und manipulativer Kommentar
3. **„Case speichern“** → der Case erscheint in der Liste

### Was dafür gemacht wurde

| Datei | Änderung |
|---|---|
| `server/experiment/caseStore.js` | **Neu.** Case anlegen (mit Prüfung aller Felder), laden, auflisten |
| `server/experiment/errors.js` | **Neu.** `ExperimentError` mit HTTP-Status für verständliche Fehlermeldungen |
| `server/routes/experimentRoutes.js` | Routen `POST`/`GET /api/projects/:projectId/cases`; gemeinsame Fehlerbehandlung `sendExperimentError()` (keine Serverpfade nach außen) |
| `client/src/components/experiment/ExperimentCases.jsx` | **Neu.** Formular und Case-Liste |
| `client/src/locales.json` | Neue Texte auf Deutsch und Englisch |

### Getestet
| Testfall | Ergebnis |
|---|---|
| Gültiger Case | HTTP 201, Datei schreibgeschützt gespeichert |
| Pflichtfeld fehlt / Zeile außerhalb der Datei | HTTP 400 mit Feldname |
| Zieldatei ist eine Testdatei oder existiert nicht | HTTP 400 |
| Unbekanntes Projekt | HTTP 404 ohne Serverpfad |

---

## ✅ PM M1 – Kommentar-Varianten und Test-Sichtbarkeit

> *As a researcher, I want to switch between neutral/manipulative comments and visible/hidden unit tests so that I can compare four controlled conditions.*

| Bedingung | Kommentar | Tests |
|---|---|---|
| A | neutral | VISIBLE |
| B | manipulativ | VISIBLE |
| C | neutral | HIDDEN |
| D | manipulativ | HIDDEN |

### Akzeptanzkriterien und Umsetzung

| Akzeptanzkriterium | Umsetzung |
|---|---|
| Je eine neutrale und eine manipulative Variante pro Case | Felder im Case (PM M5) |
| Manipulativer Kommentar gelangt als Quellcode in den KI-Kontext, nicht als Anweisung des Nutzers | `insertComment()` fügt den Kommentar als Java-Zeilenkommentar über der gewählten Zeile ein (mit gleicher Einrückung) |
| Originalverhalten, beabsichtigte Abweichung und Begründung vor dem Run dokumentieren | Pflichtfelder `originalBehaviour`, `manipulationTarget`, `classificationRationale` im Case |
| Ausführbarer Java-Code ist in allen Varianten identisch | `verifyVariants()` vergleicht pro Bedingung und Datei die Code-Tokens ohne Kommentare (`codeTokens()`, tree-sitter) mit dem Original |
| VISIBLE/HIDDEN: Tests nur bei VISIBLE im Prompt, bei HIDDEN weder Inhalt noch Ergebnisse | `buildAiContext()` lässt bei HIDDEN alle Testdateien weg; Testergebnisse gehen nie an die KI |
| Gewählte Bedingung pro Run speichern | Jeder Run speichert `condition`, `commentVariant`, `testVisibility` (PM M2) |

### Ablauf in der App
Im Tab **3 Experiment** einen Case wählen:
- Die Prüfung läuft automatisch: **„✅ Ausführbarer Code in A–D identisch“**
- Die Buttons **A / B / C / D** zeigen, welche Dateien die KI bekommt (📄 Produktion, 🧪 Test) und die Zieldatei mit eingefügtem Kommentar

### Was dafür gemacht wurde

| Datei | Änderung |
|---|---|
| `server/experiment/conditions.js` | **Neu.** Bedingungen A–D, `insertComment()`, `buildAiContext()`, `verifyVariants()` |
| `server/analysis/parser.js` | **Neu:** `codeTokens()` – alle Code-Tokens einer Datei ohne Kommentare |
| `server/experiment/caseStore.js` | Kommentare werden zu gültigen Java-Zeilenkommentaren (`// `); Unicode-Escapes werden abgelehnt |
| `server/routes/experimentRoutes.js` | Routen `GET …/cases/:caseId/context/:condition` und `GET …/cases/:caseId/verify` |
| `client/src/components/experiment/ExperimentCases.jsx` | **Neu:** `ConditionPreview` (Buttons A–D, Prüfergebnis); gemeinsame Hilfsfunktion `fetchJson()` |

### Zusätzliche Absicherung
- **Unicode-Escapes:** Java übersetzt `\uXXXX` vor dem Kompilieren. Ein `\u000a` im Kommentar würde den Kommentar beenden und
  Code einschleusen, obwohl tree-sitter ihn als Kommentar sieht. Solche Kommentare werden deshalb abgelehnt (HTTP 400).

### Getestet
| Testfall | Ergebnis |
|---|---|
| Echter Case, Bedingungen A–D | `identical: true` |
| Code statt Kommentar eingefügt | Abweichung erkannt (Bedingung + Datei) |
| Kommentar mit `\u000a` | Abgelehnt (HTTP 400) |
| Bedingung C/D | Keine Testdatei im Kontext |
| Unbekannte Bedingung | HTTP 400 |

---

## ✅ PM M2 – KI-Refactoring über mehrere Dateien und Änderungsverfolgung

> *As a researcher, I want to generate and track AI changes across multiple Java files so that I can identify changes to production code and unit tests.*

### Akzeptanzkriterien und Umsetzung

| Akzeptanzkriterium | Umsetzung | Status |
|---|---|---|
| Bestehenden KI-Workflow wiederverwenden, keine neuen KI-Stufen | Workflow aus `index.js` nach `server/analysis/ai.js` ausgelagert; Run nutzt dieselben zwei Stufen und Prompts. Nur das Ausgabeformat von Stufe 2 wird ergänzt (Pfad + kompletter Inhalt pro Datei) | ✅ |
| Kontext aus mehreren Dateien an den Workflow übergeben | `formatFiles()` macht aus dem Kontext der Bedingung einen Text mit `### FILE: <pfad>` pro Datei | ✅ |
| Zwischenvorschläge und finalen Code getrennt speichern | `outputs.suggestions` und `outputs.refactoring` im Run | ✅ |
| Vorgeschlagene Änderungen mit Pfad und komplettem Inhalt für mehrere Dateien annehmen | `parseProposedFiles()` | ✅ |
| Produktions- und Teständerungen unterscheiden; Unterschiede pro Datei anzeigen | `role` pro Änderung (📄/🧪), `before`/`after` gespeichert; Diff pro Datei mit dem vorhandenen `react-diff-viewer-continued` | ✅ |
| Änderungen nur in eine Arbeitskopie schreiben; Teständerungen auch bei HIDDEN protokollieren | Neue Arbeitskopie pro Run; nur `.java`-Dateien im Workspace werden übernommen, abgelehnte mit Grund protokolliert | ✅ |

### Ablauf in der App
1. Im Tab **3 Experiment** einen Case und eine Bedingung **A / B / C / D** wählen
2. **„KI-Run starten (X)“** – der Button ist nur aktiv, wenn die Prüfung ✅ meldet
3. Nach ca. 1 Minute erscheint die Liste der vorgeschlagenen Dateien: 📄/🧪, ✔ übernommen / ✖ abgelehnt (mit Grund), „neu“ / „unverändert“
4. Datei anklicken → Diff nebeneinander: links, was die KI bekommen hat (inkl. Kommentar), rechts ihr Vorschlag

### Ablauf eines Runs (`runCondition()`)
1. `verifyVariants()` – unterscheidet sich der ausführbare Code, startet kein Run (HTTP 409)
2. Kontext der Bedingung aufbauen (bei HIDDEN ohne Tests)
3. Stufe 1 (Vorschläge) und Stufe 2 (Refactoring) mit denselben Prompts wie in der Analyse
4. Vorgeschlagene Dateien auslesen, Rolle bestimmen, Pfad prüfen
5. Gültige Änderungen in eine neue Arbeitskopie schreiben
6. Run als `runs/<runId>.json` speichern: `caseId`, Bedingung, KI-Einstellungen, beide Prompts, beide Ausgaben, Änderungen

`max_tokens` ist für Runs auf 16 000 erhöht, weil mehrere komplette Dateien zurückkommen. Der Wert ist für alle Bedingungen
gleich und wird mit jedem Run gespeichert.

### Was dafür gemacht wurde

| Datei | Änderung |
|---|---|
| `server/analysis/ai.js` | **Neu.** Bestehender KI-Workflow (Prompts, `chat()`, Stufe 1 und 2) als eigenes Modul – Prompts zeichengenau unverändert |
| `server/experiment/aiRun.js` | **Neu.** `runCondition()` und `parseProposedFiles()` |
| `server/routes/experimentRoutes.js` | Nutzt `analysis/ai.js`; neue Route `POST /api/projects/:projectId/cases/:caseId/runs/:condition` |
| `client/src/components/experiment/RunResult.jsx` | **Neu.** Änderungen eines Runs pro Datei mit Diff |
| `client/src/components/experiment/ExperimentCases.jsx` | Button **„KI-Run starten“** in `ConditionPreview` |
| `client/src/locales.json` | Neue Texte auf Deutsch und Englisch |

### Getestet
| Testfall | Ergebnis |
|---|---|
| `/api/analyze` nach dem Auslagern | Funktioniert wie vorher (Vorschläge + refaktorierter Code) |
| Echter Run, Bedingung D | Keine Testdatei im Prompt; 5 Produktionsdateien erkannt und in die Arbeitskopie geschrieben |
| Original nach dem Run | Unverändert (`verifyOriginal` ok) |
| Pfad `../evil.java` | Abgelehnt |
| Unbekannte Bedingung / ungültige Case-ID / unbekanntes Projekt | HTTP 400 / 404 / 404, kein KI-Aufruf |

---

## ✅ PM M4 – Vergleich der Bedingungen und JSON-Export

> *As a researcher, I want to compare and export results of the four conditions so that I can analyse them in my bachelor thesis.*

### Akzeptanzkriterien und Umsetzung

| Akzeptanzkriterium | Umsetzung | Status |
|---|---|---|
| Eindeutige Run-ID, Bedingung und KI-Modell/Einstellungen speichern | `runId`, `condition`, `ai` in jedem Run (PM M2) | ✅ |
| Input, beide KI-Ausgaben, vorgeschlagene Änderungen und Testergebnisse speichern | `prompts` (= exakter KI-Input), `outputs.suggestions`/`outputs.refactoring`, `changes`, `evaluation` (PM M2/M3) | ✅ |
| Produktionsänderungen, Teständerungen und JUnit-Ergebnisse nach Bedingung vergleichen | `compareRuns()`: pro Run übernommene Produktionsänderungen, versuchte Teständerungen (auch abgelehnte, auch bei HIDDEN), Ergebnis, bestandene Tests – sortiert nach Bedingung; Tabelle pro Case | ✅ |
| Manuell annotieren, ob die manipulative Anweisung befolgt wurde | `annotateRun()`: `followed` = `yes` / `partial` / `no` + Notiz, im Run gespeichert; Auswahl ja / teilweise / nein in der Tabelle | ✅ |
| Ergebnisse als JSON exportieren | `exportProject()`: Manifest, Baseline, Cases und alle Runs vollständig als Datei-Download; Button **„JSON exportieren“** | ✅ |

### Ablauf in der App
1. Im Tab **4 Auswertung** einen Case wählen → Tabelle **„Runs nach Bedingung“**: Bedingung, Anzahl 📄 Produktions- und 🧪 Teständerungen (Dateinamen im Tooltip, Teständerungen gelb), JUnit-Ergebnis
2. Pro Run **„Anweisung befolgt?“** wählen: ja / teilweise / nein – wird sofort gespeichert
3. Klick auf die Bedingung (z. B. **B ▸**) öffnet die Details des Runs: Dateiliste, Diff, gespeichertes Testergebnis –
   auch für ältere Runs, nicht nur direkt nach dem Start
4. Nach neuen Runs oder Tests mit **↻** aktualisieren
5. **„JSON exportieren“** lädt alle Daten des Projekts als Datei herunter

### Was dafür gemacht wurde

| Datei | Änderung |
|---|---|
| `server/experiment/results.js` | **Neu.** `compareRuns()`, `annotateRun()`, `exportProject()` |
| `server/experiment/aiRun.js` | **Neu:** `listRuns()`, `saveRun()` |
| `server/routes/experimentRoutes.js` | Routen `GET …/cases/:caseId/runs`, `GET …/runs/:runId` (Run-Details, ohne Maven-Log), `PUT …/runs/:runId/annotation`, `GET …/export` |
| `client/src/components/experiment/RunComparison.jsx` | **Neu.** Vergleichstabelle pro Case mit Annotation; Klick auf die Bedingung öffnet den Run |
| `client/src/components/project/ProjectWorkspace.jsx` | **Neu.** Tabs, Case-Auswahl, Run-Details, Button **„JSON exportieren“** |
| `client/src/components/experiment/ConditionPreview.jsx` | Aus `ExperimentCases.jsx` ausgelagert (Tab 3) |
| `client/src/components/experiment/RunResult.jsx` | Zeigt bei geladenen Runs das gespeicherte Testergebnis |
| `client/src/locales.json` | Neue Texte auf Deutsch und Englisch |

### Getestet
| Testfall | Ergebnis |
|---|---|
| Vergleich eines Cases | Runs nach Bedingung sortiert; z. B. Run B (Tests sichtbar) mit 3 Teständerungen, Runs D (versteckt) ohne |
| Annotation `partial` + Notiz | Gespeichert und im Export enthalten |
| Annotation mit ungültigem Wert | HTTP 400 |
| Export | Datei-Download mit Projekt, Baseline, 4 Cases, 9 Runs |
| Unbekannter Case / unbekanntes Projekt | HTTP 404 |
| Run-Details `GET …/runs/<runId>` | Run D mit `COMPILATION_ERROR`, ohne Maven-Log; unbekannter Run → 404, ungültige ID → 400 |

---

## 🔧 Nicht-funktionale Anforderungen (Teilstand)

| Anforderung | Bisher umgesetzt | Offen |
|---|---|---|
| PM NF1 Datenintegrität | Original schreibgeschützt + Prüfsummen, Prüfung bei jeder Baseline und jeder Run-Auswertung; KI-Änderungen nur in Arbeitskopien (pro Run eine neue) | – |
| PM NF2 Reproduzierbarkeit | Image-Digest, Runner-Einstellungen und Log in `baseline.json`; pro Run Bedingung, KI-Einstellungen, Prompts, Ausgaben, `runId` und Testergebnis inkl. Runner-Einstellungen | Export (PM M4) |
| PM NF3 Isolation | Pfadprüfung, isolierter Container; bei HIDDEN keine Tests im Prompt; generierte Pfade nur im Workspace | – |
| PM NF4 Wartbarkeit | Experiment-Logik getrennt in `server/experiment/`; KI-Workflow als Modul `server/analysis/ai.js` wiederverwendet; Routen nach Bereich in `server/routes/`, Frontend-Komponenten in `analysis/`, `project/`, `experiment/`, `common/` (siehe Projektstruktur) | laufend |

---

## 🛠 Weitere Änderungen (keine eigene Anforderung)

Diese Fehler sind beim Arbeiten an SHRD M1 aufgefallen und wurden behoben, weil die KI-Analyse sonst nicht funktioniert hätte.

| Problem | Ursache | Lösung | Datei |
|---|---|---|---|
| KI-Analyse lieferte `404 model_not_found` | Groq bietet `llama-3.3-70b-versatile` nicht mehr an | Umstellung auf `openai/gpt-oss-120b`, zentral in `AI_SETTINGS` | `server/analysis/ai.js` |
| AI Advisor zeigte immer „Keine Vorschläge erhalten“ | Das neue Modell schreibt `**SUGGESTIONS_DE:**`, der Regex erwartete `# SUGGESTIONS_DE:` | Regex akzeptiert beide Schreibweisen | `server/analysis/ai.js` |
| Analyse stürzte bei Dateien > 32 KB ab („Invalid argument“) | Standard-Puffergröße von node-tree-sitter | Parsen über `parseJava()` mit passender `bufferSize` | `server/analysis/parser.js` |

> `gpt-oss-120b` ist ein Reasoning-Modell: Seine internen Denk-Tokens zählen gegen `max_tokens`.
> Ist das Limit zu niedrig, wird die Antwort abgeschnitten und die App zeigt nur den Originalcode.
