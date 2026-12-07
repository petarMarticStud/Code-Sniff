import React, { useRef, useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { AstVisualizer } from './components/analysis/AstVisualizer';
import { MethodTable } from './components/analysis/MethodTable';
import { ComplexitySummary } from './components/analysis/ComplexitySummary';
import { AiAdvisor } from "./components/analysis/AiAdvisor.jsx";
import { CodeViewer } from './components/analysis/CodeViewer';
import { MethodSelector } from './components/analysis/MethodSelector';
import { TestViewer } from './components/analysis/TestViewer';
import { ProjectWorkspace } from './components/project/ProjectWorkspace';
import { fetchEventSource } from "@microsoft/fetch-event-source";
import { useTranslation } from 'react-i18next';

function App() {
    const { t, i18n } = useTranslation();

    const fileInputRef = useRef(null);
    const [result, setResult] = useState(null);
    const [status, setStatus] = useState('Ready');
    const [error, setError] = useState(null);
    const [showCodeViewer, setShowCodeViewer] = useState(false);
    const [sourceCode, setSourceCode] = useState(null);
    const [highlightedLine, setHighlightedLine] = useState(null);

    const [isSelectingMethods, setIsSelectingMethods] = useState(false);
    const [fileContentForAnalysis, setFileContentForAnalysis] = useState(null);
    const [hasGeneratedTests, setHasGeneratedTests] = useState(false);
    const [generatedTests, setGeneratedTests] = useState(null);
    const testViewerRef = useRef(null);

    // SHRD M1: hochgeladenes Projekt (.zip)
    const zipInputRef = useRef(null);
    const [project, setProject] = useState(null);
    const [isUploadingProject, setIsUploadingProject] = useState(false);


    const handleMethodClick = (lineNumber) => {
        // Switch to code viewer if not already showing
        if (!showCodeViewer) {
            setShowCodeViewer(true);
        }

        // Highlight the line
        setHighlightedLine(lineNumber);

        // Remove highlight after 1 second
        setTimeout(() => {
            setHighlightedLine(null);
        }, 1000);
    };

    const runAnalysis = async (fileContent) => {
        setStatus(t('starting'));
        setError(null); // Alten Fehler löschen
        setSourceCode(fileContent);
        let num = 0;
        try {
            await fetchEventSource("http://localhost:3000/api/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sourceCode: fileContent }),

            onmessage(event) {
                const msg = JSON.parse(event.data);

                if (msg.type === "status") setStatus(msg.message);
                if (msg.type === "result") setResult(msg.message.data);
                if (msg.type === "error") throw new Error(msg.message);
            },
            onerror(err) {
                throw err;
            },

        });
        } catch (err) {
            console.error(t('analysisFailed'), err);
            setError(t('serverError'));
        } finally {
            setStatus('Ready');
        }
    };

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (!selectedFile) return;

        // Ist die Datei leer?
        if (selectedFile.size === 0) {
            setError(t('emptyFile'));
            e.target.value = null; // Input zurücksetzen
            return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            const content = event.target.result;
            setResult(null);
            setError(null);
            setHasGeneratedTests(false);
            setGeneratedTests(null);
            setIsSelectingMethods(true);
            setFileContentForAnalysis(content);
            fileInputRef.current.value = null;
        };
        reader.readAsText(selectedFile);
    };

    const handleZipChange = async (e) => {
        const selectedFile = e.target.files[0];
        e.target.value = null;
        if (!selectedFile) return;

        const formData = new FormData();
        formData.append('project', selectedFile);
        setIsUploadingProject(true);
        try {
            const res = await fetch('http://localhost:3000/api/project/upload', { method: 'POST', body: formData });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || t('projectUploadFailed'));
            setResult(null);
            setProject(json.data);
        } catch (err) {
            setError(err.message || t('projectUploadFailed'));
        } finally {
            setIsUploadingProject(false);
        }
    };

    const handleDirectInput = (sourceCode) => {
        setResult(null);
        setError(null);
        setHasGeneratedTests(false);
        setGeneratedTests(null);
        setIsSelectingMethods(true);
        setFileContentForAnalysis(sourceCode);
        fileInputRef.current.value = null;
    };

    return (
        <div className="flex flex-col min-h-screen bg-black text-white p-8 font-sans">

            {error && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
                    <div className="bg-gray-900 border border-red-500/50 p-8 rounded-3xl max-w-sm text-center shadow-2xl">
                        <div className="text-red-500 text-5xl mb-4">⚠️</div>
                        <h3 className="text-xl font-bold mb-2">{t('error')}</h3>
                        <p className="text-gray-400 text-sm mb-6">{error}</p>
                        <button
                            onClick={() => setError(null)}
                            className="bg-red-500 hover:bg-red-600 text-white px-8 py-2 rounded-full font-bold transition-all"
                        >
                            OK
                        </button>
                    </div>
                </div>
            )}

            <div className="flex justify-between items-center mb-12">
                <div className="w-72"></div>
                <header className="flex-1 text-center">
                    <h1 className="text-5xl font-black tracking-tighter bg-gradient-to-r from-blue-500 to-cyan-400 bg-clip-text text-transparent">
                        CODE-SNIFF
                    </h1>
                </header>
                <div className="w-72 flex justify-end gap-4">
                    {result && (
                        <button
                            onClick={() => setShowCodeViewer(!showCodeViewer)}
                            className="bg-purple-600 hover:bg-purple-500 px-6 py-2 rounded-full font-bold transition-all shadow-lg text-sm uppercase tracking-widest focus-visible:outline-none"
                        >
                            {showCodeViewer ? t('analysisView') : t('codeView')}
                        </button>
                    )}
                    <button
                        onClick={() => i18n.changeLanguage(i18n.language === 'en' ? 'de' : 'en')}
                        className="px-2 py-1 text-xs font-bold text-white hover:text-white transition-all"
                    >
                        {i18n.language.toUpperCase()}
                    </button>
                </div>
            </div>

            <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".java" />
            <input type="file" ref={zipInputRef} onChange={handleZipChange} className="hidden" accept=".zip" />

            {isSelectingMethods && (
                <MethodSelector
                    fileContent={fileContentForAnalysis}
                    onAnalyze={runAnalysis}
                    onClose={() => {
                        setIsSelectingMethods(false);
                        setFileContentForAnalysis(null);
                    }}
                />
            )}

            {!isSelectingMethods && (
                <div className="flex justify-center gap-4 mb-12">
                    <button
                        onClick={() => fileInputRef.current.click()}
                        disabled={status !== 'Ready'}
                        className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 disabled:cursor-not-allowed px-8 py-3 rounded-full font-bold transition-all shadow-lg text-sm uppercase tracking-widest focus-visible:outline-none"
                    >
                        {status === 'Ready' ? t('fileSelect') : t(status)}
                    </button>
                    <button
                        onClick={() => zipInputRef.current.click()}
                        disabled={status !== 'Ready' || isUploadingProject}
                        className="bg-cyan-700 hover:bg-cyan-600 disabled:bg-gray-600 disabled:cursor-not-allowed px-8 py-3 rounded-full font-bold transition-all shadow-lg text-sm uppercase tracking-widest focus-visible:outline-none"
                        title={t('projectUploadFloat')}
                    >
                        {isUploadingProject ? t('uploadingProject') : t('projectUpload')}
                    </button>
                </div>
            )}

            {project && !isSelectingMethods && (
                <ProjectWorkspace
                    project={project}
                    onSelectFile={(file) => handleDirectInput(file.content)}
                    onClose={() => setProject(null)}
                />
            )}

            {result && (
                <div className="w-full flex flex-col xl:flex-row gap-6 items-stretch animate-in fade-in duration-500 flex-1 overflow-hidden">

                    <div className="w-full xl:w-[400px] flex-shrink-0 space-y-6 bg-gray-900/60 border border-gray-800 rounded-3xl p-6 shadow-xl backdrop-blur">
                        <div className="bg-gray-800 p-8 rounded-3xl border border-gray-700 text-center shadow-2xl">
                            <h2 className="text-[10px] text-gray-400 font-black uppercase tracking-widest mb-2">{t('globalHealthScore')}</h2>
                            <div className={`text-7xl font-black ${result.healthScore > 80 ? 'text-green-400' : result.healthScore > 50 ? 'text-orange-400' : 'text-red-500'}`}>
                                {result.healthScore}
                            </div>
                            <p className="text-[10px] text-gray-500 mt-2">{t('basis')}</p>
                        </div>
                        <ComplexitySummary value={result.totalComplexity} />
                        <MethodTable methods={result.methods} onMethodClick={handleMethodClick} />
                        {showCodeViewer && (
                            <button
                                onClick={() => {
                                    setHasGeneratedTests(true);
                                    setTimeout(() => {
                                        testViewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                    }, 100);
                                }}
                                className="w-full bg-green-600 hover:bg-green-500 px-6 py-2 rounded-full font-bold transition-all shadow-lg text-sm uppercase tracking-widest focus-visible:outline-none"
                                title={!hasGeneratedTests ? t('generateUnitTestsFloat') : ""}
                            >
                                {hasGeneratedTests ? t('goToUnitTests') : t('generateUnitTests')}
                            </button>
                        )}

                    </div>

                    {showCodeViewer ? (
                        <div className="flex-1 min-w-0">
                            <CodeViewer code={sourceCode} refactoredCode={result.refactoredCode} highlightedLine={highlightedLine} handleDirectInput={handleDirectInput} methods={result.methods} />
                        </div>
                    ) : (
                        <div className="flex-1 min-w-0 flex gap-6">
                            <div className="flex-1 min-w-0 bg-gray-900/60 border border-gray-800 rounded-3xl p-4 shadow-xl backdrop-blur">
                                <AstVisualizer ast={result.ast} />
                            </div>

                            <div className="flex-1 min-w-[300px] bg-gray-900/60 border border-gray-800 rounded-3xl p-6 shadow-xl backdrop-blur">
                                <AiAdvisor suggestions={result.aiSuggestions} loading={status !== 'Ready'} />
                            </div>
                        </div>
                    )}
                </div>
            )}
            {result && hasGeneratedTests && showCodeViewer && (
                <div ref={testViewerRef} className="w-full mt-6">
                    <TestViewer refactoredCode={result.refactoredCode} generatedTests={generatedTests} setGeneratedTests={setGeneratedTests} />
                </div>
            )}
            <Toaster />
        </div>
    );
}

export default App;