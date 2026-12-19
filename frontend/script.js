"use strict";

const editor = document.getElementById("codeEditor");
const lineNumbers = document.getElementById("lineNumbers");
const lineCount = document.getElementById("lineCount");
const codeHighlight = document.getElementById("codeHighlight");
const toast = document.getElementById("toast");
const translateBtn = document.getElementById("translateBtn");
const resultContent = document.getElementById("resultContent");
const engineStatus = document.getElementById("engineStatus");
const resultStatus = document.getElementById("resultStatus");
const pipelineStatus = document.querySelector(".pipeline-status");
const languageSelect = document.getElementById("languageSelect");
const API_BASE_URL = (window.CODEFLOW_API_BASE || "").replace(/\/+$/, "");
let assemblyModulePromise;
async function getAssemblyModule() {
    if (!assemblyModulePromise) {
        if (typeof window.CodeFlowModule !== "function") throw new Error("WASM loader missing");
        assemblyModulePromise = window.CodeFlowModule();
    }
    return assemblyModulePromise;
}

const languages = {
    assembly: {
        name: "Assembly",
        extension: "asm",
        label: "ASSEMBLY",
        mode: "High-Level Translation"
    },
    cpp: {
        name: "C++",
        extension: "cpp",
        label: "C++",
        mode: "High-Level Translation"
    },
    python: {
        name: "Python",
        extension: "py",
        label: "PYTHON",
        mode: "High-Level Translation"
    },
    c: {
        name: "C",
        extension: "c",
        label: "C",
        mode: "High-Level Translation"
    },
    csharp: {
        name: "C#",
        extension: "cs",
        label: "C SHARP",
        mode: "High-Level Translation"
    },
    java: {
        name: "Java",
        extension: "java",
        label: "JAVA",
        mode: "High-Level Translation"
    },
    javascript: {
        name: "JavaScript",
        extension: "js",
        label: "JAVASCRIPT",
        mode: "High-Level Translation"
    },
    typescript: {
        name: "TypeScript",
        extension: "ts",
        label: "TYPESCRIPT",
        mode: "High-Level Translation"
    }
};

const samples = {
    cpp: `#include <iostream>\nint main() {\n    int total = 10;\n    total += 2;\n    std::cout << total << std::endl;\n    return 0;\n}`,
    python: `total = 10\ntotal += 2\nprint(total)`,
    assembly: `; Arithmetic operations example\nMOV AX, 5\nMOV BX, 10\nADD AX, BX\nINC AX\nSUB AX, 2\nDEC BX`,
    c: `#include <stdio.h>\n\nint main() {\n    int total = 10;\n    int count = 2;\n    total = total + count;\n    printf("%d", total);\n    return 0;\n}`,
    csharp: `using System;\n\nclass Program {\n    static void Main() {\n        int total = 10;\n        int count = 2;\n        total = total + count;\n        Console.WriteLine(total);\n    }\n}`,
    java: `public class Main {\n    public static void main(String[] args) {\n        int total = 10;\n        int count = 2;\n        total = total + count;\n        System.out.println(total);\n    }\n}`,
    javascript: `const first = 10;\nconst second = 20;\nconst total = first + second;\nconsole.log(total);`,
    typescript: `const first: number = 10;\nconst second: number = 20;\nconst total: number = first + second;\nconsole.log(total);`
};

let currentResults = null;
let activeTab = "tokens";
let toastTimer = null;
let engineOnline = false;
let highlightedLine = 0;
let currentLanguage = "assembly";

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
}

function updateHighlight() {
    const lines = editor.value.replace(/\r\n/g, "\n").split("\n");
    codeHighlight.innerHTML = lines.map((line, index) =>
        `<span class="editor-line${highlightedLine === index + 1 ? " error-line-highlight" : ""}">${escapeHTML(line) || " "}</span>`
    ).join("");
    codeHighlight.style.transform = `translate(${-editor.scrollLeft}px, ${-editor.scrollTop}px)`;
}

function updateEditorInfo() {
    const lines = editor.value.split("\n");
    lineNumbers.textContent = lines.map((_, i) => i + 1).join("\n");
    const count = editor.value.length ? lines.length : 0;
    lineCount.textContent = `${count} ${count === 1 ? "line" : "lines"}`;
    updateHighlight();
    translateBtn.disabled = false;
}

function setEngineStatus(online) {
    engineOnline = online;
    engineStatus.textContent = online ? "Assembly WebAssembly engine connected · analyzers online" : "Assembly WebAssembly engine offline · analyzers online";
    resultStatus.textContent = online ? "ASSEMBLY ENGINE READY" : "LANGUAGE ANALYZER READY";
    resultStatus.className = online ? "engine-badge online" : "engine-badge offline";
    pipelineStatus.textContent = online ? "ANALYSIS READY" : "ASSEMBLY ENGINE OFFLINE";
    updateEditorInfo();
}

async function checkEngine() {
    try {
        await getAssemblyModule();
        setEngineStatus(true);
    } catch (error) {
        console.warn("CodeFlow WebAssembly:", error);
        setEngineStatus(false);
    }
}

function updateLanguageUI() {
    const config = languages[currentLanguage];
    const isAssembly = currentLanguage === "assembly";
    const pipelineSteps = document.querySelectorAll(".pipeline-step");
   const pipelineNames = [
    ["Lexer", "Lexical Analysis"],
    ["Parser", "Syntax Analysis"],
    ["Semantic", "Semantic Analysis"],
    ["TAC", "Intermediate Code"],
    ["Generator", "High-Level Translation"]
];
    pipelineSteps.forEach((step, index) => {
        const title = step.querySelector("strong");
        const detail = step.querySelector("small");
        if (title && detail && pipelineNames[index]) {
            title.textContent = pipelineNames[index][0];
            detail.textContent = pipelineNames[index][1];
        }
        step.classList.remove("unavailable");
    });
    const pipelineDescription = document.querySelector(".pipeline-section .section-heading p");
    if (pipelineDescription) pipelineDescription.textContent = isAssembly
        ? "Original Assembly → lexical analysis → syntax → TAC → structured high-level code"
        : `${config.name} → lexical analysis → structural checks → teaching TAC → High-Level Translation`;
    document.getElementById("fileName").textContent = `program.${config.extension}`;
    document.getElementById("languageLabel").textContent = config.label;
    document.getElementById("editorLanguageFooter").textContent = `${config.name} · UTF-8`;
    document.getElementById("editorDescription").textContent = isAssembly
        ? "Write or load an Assembly program for the original translation engine"
        : `Write ${config.name} code to analyze tokens and generate High-Level Translation output`;
    document.getElementById("guideDescription").textContent = isAssembly
        ? "Supported instruction set for the original Assembly translator."
        : `${config.name} includes language-specific token patterns, syntax checks and High-Level Translation output.`;
    document.getElementById("languageTags").innerHTML = isAssembly
        ? "<code>Lexer</code><code>Parser</code><code>TAC</code><code>Code Generator</code>"
        : "<code>Keywords</code><code>Identifiers</code><code>Numbers</code><code>Strings</code><code>Operators</code><code>Comments</code><code>Delimiters</code>";
    document.getElementById("guideNoteText").textContent = isAssembly
        ? "Assembly runs through the original C++ lexer, parser, TAC generator and high-level code generator."
        : `${config.name} uses language-aware tokenization, structural checks, teaching TAC and a High-Level Translation. Review any warnings.`;
    translateBtn.innerHTML = isAssembly
    ? "<span>▶</span> Translate Code"
    : "<span>▶</span> Analyze & Generate";
    updateEditorInfo();
}

languageSelect.addEventListener("change", () => {
    currentLanguage = languageSelect.value;
    currentResults = null;
    highlightedLine = 0;
    editor.value = "";
    updateLanguageUI();
    updatePipeline("AWAITING INPUT");
    resultStatus.textContent = currentLanguage === "assembly" && !engineOnline ? "ASSEMBLY ENGINE OFFLINE" : "READY FOR ANALYSIS";
    showEmptyState(activeTab);
    updateEditorInfo();
    showToast(`${languages[currentLanguage].name} mode selected.`);
});

editor.addEventListener("input", () => {
    highlightedLine = 0;
    updateEditorInfo();
});
editor.addEventListener("scroll", () => {
    lineNumbers.scrollTop = editor.scrollTop;
    updateHighlight();
});
editor.addEventListener("keydown", event => {
    if (event.key === "Tab") {
        event.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        editor.setRangeText("    ", start, end, "end");
        updateEditorInfo();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        analyzeCode();
    }
});

function showEmptyState(tab) {
    const messages = {
        tokens: ["Lexical Analysis", "Tokens will appear here after you run the selected language analysis."],
        syntax: ["Syntax Analysis", "Syntax diagnostics and source locations will appear here."],
        tac: ["Three-Address Code", "TAC is available for the original Assembly translation pipeline."],
        output: ["Generated Output", "Generated high-level code is available for Assembly mode."]
    };
    const [title, description] = messages[tab] || messages.tokens;
    resultContent.className = "result-content";
    resultContent.innerHTML = `<div class="empty-state"><div class="empty-icon">⌘</div><h3>${title}</h3><p>${description}</p></div>`;
}

function selectTab(tab) {
    activeTab = tab;
    document.querySelectorAll(".result-tab").forEach(button => button.classList.toggle("active", button.dataset.tab === tab));
    if (currentResults) renderResults(tab); else showEmptyState(tab);
}
document.querySelectorAll(".result-tab").forEach(button => button.addEventListener("click", () => selectTab(button.dataset.tab)));

function patternForToken(token, language) {
    const patterns = { INSTRUCTION: "\\b(MOV|ADD|SUB|MUL|INC|DEC|CMP|JMP|JE|JNE|JL|JG|JLE|JGE)\\b", REGISTER: "\\b(AX|BX|CX|DX)\\b", COMMA: ",", LABEL: "[A-Za-z_][A-Za-z0-9_]*:", NUMBER: "(?:[0-9]+|0[xX][0-9A-Fa-f]+|0[bB][01]+)", IDENTIFIER: "[A-Za-z_][A-Za-z0-9_]*", LABEL: "[A-Za-z_][A-Za-z0-9_]*:", KEYWORD: "\\b(language keyword)\\b", OPERATOR: "language operator set", PUNCTUATION: "[(){}\\[\\];,.]", STRING: "(?:\"...\"|'...')", PREPROCESSOR: "^\\s*#\\s*[A-Za-z_]+", UNKNOWN: "No matching token pattern" };
    return patterns[token.type] || "Language-specific lexical form";
}

function renderTokens(data) {
    const tokens = data.tokens || [];
    if (!tokens.length) return `<div class="result-message">No tokens found.</div>`;
    return `<div class="result-summary"><strong>${tokens.length}</strong><span>tokens identified · ${escapeHTML(data.languageName || "Assembly")} · pattern match included</span></div>
    <div class="table-wrapper"><table class="result-table token-pattern-table"><thead><tr><th>#</th><th>Token Type</th><th>Lexeme</th><th>Pattern</th><th>Line</th><th>Column</th></tr></thead><tbody>
    ${tokens.map((token, i) => `<tr><td>${i + 1}</td><td><span class="token-type">${escapeHTML(token.type)}</span></td><td class="mono">${escapeHTML(token.lexeme)}</td><td class="token-pattern-cell">${escapeHTML(token.pattern || patternForToken(token, data.language))}</td><td>${token.line}</td><td>${token.column}</td></tr>`).join("")}
    </tbody></table></div>`;
}

function errorTitle(message) {
    if (message.includes("Unclosed")) return "Unclosed Delimiter";
    if (message.includes("Unexpected closing")) return "Unexpected Closing Delimiter";
    if (message.includes("Unterminated string")) return "Unterminated String";
    if (message.includes("Unterminated block comment")) return "Unterminated Comment";
    if (message.includes("Unrecognized character")) return "Unrecognized Character";
    if (message.includes("semicolon")) return "Possible Missing Semicolon";
    if (message.includes("ends with operator")) return "Incomplete Expression";
    return "Syntax / Lexical Error";
}

function renderSyntax(data) {
    const syntax = data.syntax || { valid: true, errors: [] };
    const errors = syntax.errors || [];
    const sourceLines = editor.value.replace(/\r\n/g, "\n").split("\n");
    const diagnostics = errors.map(error => {
        const line = Number(error.line) || 1;
        const column = Number(error.column) || 1;
        const sourceLine = sourceLines[line - 1] || "";
        return `<article class="diagnostic-item diagnostic-clickable" data-error-line="${line}" data-error-column="${column}" role="button" tabindex="0" title="Click to highlight this source line">
            <div class="diagnostic-heading"><strong>${escapeHTML(errorTitle(error.message))}</strong><span class="diagnostic-error-tag">ERROR</span></div>
            <p class="diagnostic-description">${escapeHTML(error.message)}</p>
            <div class="diagnostic-location"><span>Line ${line}</span><span>Column ${column}</span></div>
            <div class="diagnostic-code"><div class="diagnostic-code-line"><span class="diagnostic-line-number">${line}</span><code>${escapeHTML(sourceLine || " ")}</code></div></div>
            <div class="diagnostic-navigation-hint">Click to jump to and highlight this complete line →</div>
        </article>`;
    }).join("");
    return `<div class="phase-banner ${syntax.valid ? "success" : "failure"}"><div><strong>${syntax.valid ? "No Structural Errors Detected" : "Diagnostics Found"}</strong><p>${syntax.instructionCount ?? 0} non-empty source lines analyzed · ${errors.length} issue(s)</p></div><span>${syntax.valid ? "CHECKS PASSED" : "REVIEW SOURCE"}</span></div>
        ${errors.length ? `<div class="diagnostic-list">${diagnostics}</div>` : `<div class="result-message success-text">No issues were found by the current lexical and structural checks. This does not guarantee that the program compiles or follows the complete language specification.</div>`}
        ${data.analysisOnly ? `<div class="result-message">${escapeHTML(data.notice || "Analysis-only mode.")}</div>` : ""}`;
}

function navigateToEditorError(line, column) {
    const lines = editor.value.replace(/\r\n/g, "\n").split("\n");
    const targetLine = Math.max(1, Math.min(Number(line) || 1, lines.length));
    const targetColumn = Math.max(1, Number(column) || 1);
    let position = 0;
    for (let i = 0; i < targetLine - 1; i++) position += lines[i].length + 1;
    position += Math.min(targetColumn - 1, (lines[targetLine - 1] || "").length);
    highlightedLine = targetLine;
    updateHighlight();
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 22;
    editor.scrollTop = Math.max(0, (targetLine - 1) * lineHeight - 50);
    lineNumbers.scrollTop = editor.scrollTop;
    updateHighlight();
    editor.focus();
    editor.setSelectionRange(position, position);
}

resultContent.addEventListener("click", event => {
    const card = event.target.closest(".diagnostic-clickable");
    if (card) navigateToEditorError(card.dataset.errorLine, card.dataset.errorColumn);
});
resultContent.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card = event.target.closest(".diagnostic-clickable");
    if (!card) return;
    event.preventDefault();
    navigateToEditorError(card.dataset.errorLine, card.dataset.errorColumn);
});

function renderSemantic(data) {
    const semantic = data.semantic || {};
    const errors = semantic.errors || [];
    const symbols = semantic.symbols || [];
    const valid = Boolean(semantic.valid);

    return `
        <div class="phase-banner ${valid ? "success" : "failure"}">
            <div>
                <strong>${valid ? "Semantic Checks Passed" : "Semantic Errors Found"}</strong>
                <p>${symbols.length} symbol(s) identified · ${errors.length} semantic error(s)</p>
            </div>
            <span>${valid ? "VALID" : "INVALID"}</span>
        </div>
        ${errors.length ? `
            <div class="diagnostic-list">
                ${errors.map(error => `
                    <article class="diagnostic-item">
                        <div class="diagnostic-heading">
                            <strong>Semantic Error</strong>
                            <span class="diagnostic-error-tag">ERROR</span>
                        </div>
                        <p class="diagnostic-description">${escapeHTML(error)}</p>
                    </article>
                `).join("")}
            </div>
        ` : `<div class="result-message success-text">No semantic errors detected by the supported educational analysis.</div>`}
        ${symbols.length ? `
            <h4 class="semantic-symbol-heading">SYMBOL TABLE</h4>
            <div class="table-wrapper">
                <table class="result-table">
                    <thead><tr><th>#</th><th>Identifier</th><th>Data Type</th></tr></thead>
                    <tbody>${symbols.map((symbol, i) => `
                        <tr><td>${i + 1}</td><td class="mono">${escapeHTML(symbol.name)}</td><td>${escapeHTML(symbol.dataType || "unknown")}</td></tr>
                    `).join("")}</tbody>
                </table>
            </div>
        ` : ""}
        <div class="result-message">${escapeHTML(data.notice || "Semantic analysis covers the supported CodeFlow language subset; it is not a complete language-standard type checker.")}</div>
        ${data.pipeline?.success === false ? `<div class="result-message">The educational parser could not process this program's complete structure. Native compiler and execution results are shown separately.</div>` : ""}
    `;
}

function renderTAC(data) {
    if (data.tac?.available === false) return `<div class="result-message">TAC is unavailable for this result.</div>`;
    const tac = data.tac || {};
    if (!tac.valid) return `<div class="phase-banner failure"><strong>TAC Generation Failed</strong><span>INVALID</span></div><div class="diagnostic-list">${(tac.errors || []).map(error => `<div class="diagnostic-item"><strong>Line ${error.line}</strong><p>${escapeHTML(error.message)}</p></div>`).join("")}</div>`;
    const rows = tac.quadruples || [];
    if (!rows.length) return `<div class="result-message">No TAC instructions generated.</div>`;
    return `<div class="result-summary"><strong>${rows.length}</strong><span>quadruples generated</span></div><div class="table-wrapper"><table class="result-table"><thead><tr><th>#</th><th>Operator</th><th>Arg 1</th><th>Arg 2</th><th>Result</th><th>Line</th></tr></thead><tbody>${rows.map((q, i) => `<tr><td>${i + 1}</td><td class="mono">${escapeHTML(q.operator || q.op || "—")}</td><td class="mono">${escapeHTML(q.arg1 || "—")}</td><td class="mono">${escapeHTML(q.arg2 || "—")}</td><td class="mono">${escapeHTML(q.result || "—")}</td><td>${q.line ?? "—"}</td></tr>`).join("")}</tbody></table></div><div class="code-output"><div class="code-output-heading">FORMATTED THREE-ADDRESS CODE</div><pre>${rows.map(q => escapeHTML(q.formatted || `${q.result ? q.result + " = " : ""}${q.operator || q.op || ""} ${q.arg1 || ""} ${q.arg2 || ""}`.trim())).join("\n")}</pre></div>`;
}

function renderHighLevel(data) {
    if (data.output?.available === false) return `<div class="result-message">Generated high-level output is unavailable for this result.</div>`;
    const output = data.output || {};
    if (!output.valid) return `<div class="phase-banner failure"><strong>High-Level Generation Failed</strong><span>INVALID</span></div>`;
    const code = output.code || [];
    const warnings = output.warnings || [];
    return `<div class="result-summary"><strong>${code.length}</strong><span>High-Level Translation output lines generated</span></div><div class="code-output high-level-output"><div class="code-output-heading"><span>HIGH-LEVEL TRANSLATION OUTPUT</span><button class="copy-code-btn" id="copyOutputBtn">Copy Code</button></div><pre id="highLevelCode">${escapeHTML(code.join("\n"))}</pre></div>${warnings.length ? `<div class="translation-warnings"><strong>Review these translation notes</strong><ul>${warnings.map(w=>`<li>${escapeHTML(w)}</li>`).join("")}</ul></div>` : `<div class="result-message success-text">No unsupported constructs were flagged in this translation.</div>`}<div class="result-message">${escapeHTML(data.notice || "Educational subset translation. Review generated code before use.")}</div>`;
}


function renderExecution(data) {
    const result = data.execution || {};
    const lines = result.output || [];
    const errors = result.errors || [];

    if (!result.available) {
        return `<div class="result-message">Code execution is unavailable.</div>`;
    }

    const errorText = errors.map(error =>
        typeof error === "string" ? error : error.message || JSON.stringify(error)
    );

    const status = result.timedOut
        ? "Execution timed out"
        : result.valid
            ? "Process finished successfully."
            : `Process failed (exit code: ${result.exitCode ?? "unknown"}).`;

    return `<div class="result-summary">
            <strong>${lines.length}</strong><span>program output lines</span>
        </div>
        <div class="code-output">
            <div class="code-output-heading">
                <span>PROGRAM EXECUTION OUTPUT</span>
                <button class="copy-code-btn" id="copyExecutionBtn">Copy Output</button>
            </div>
            <pre id="executionOutput">${escapeHTML(lines.join("\n") || (result.valid ? "Program executed successfully. No output." : "No output produced."))}</pre>
        </div>
        ${errorText.length
            ? `<div class="phase-banner failure"><strong>Execution / Compiler Diagnostics</strong><div class="diagnostic-list">${errorText.map(error => `<div class="diagnostic-item"><p>${escapeHTML(error)}</p></div>`).join("")}</div></div>`
            : ""}
        <div class="result-message ${result.valid ? "success-text" : "failure-text"}">${escapeHTML(status)}</div>`;
}

function renderResults(tab) {
    if (!currentResults) return showEmptyState(tab);
    const renderers = { tokens: renderTokens, syntax: renderSyntax, semantic: renderSemantic, tac: renderTAC, output: renderHighLevel, execution: renderExecution };
    resultContent.className = "result-content result-populated";
    resultContent.innerHTML = (renderers[tab] || renderTokens)(currentResults);
    const copyButton = document.getElementById("copyOutputBtn");
    if (copyButton) copyButton.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText((currentResults.output.code || []).join("\n")); showToast("Generated code copied."); }
        catch { showToast("Unable to access clipboard."); }
    });
    const executionCopyButton = document.getElementById("copyExecutionBtn");
    if (executionCopyButton) executionCopyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText((currentResults.execution?.output || []).join("\n"));
            showToast("Program output copied.");
        } catch {
            showToast("Unable to access clipboard.");
        }
    });
}

function updatePipeline(status) { pipelineStatus.textContent = status; }

async function analyzeCode() {
    const source = editor.value.trim();
    if (!source) { showToast("Please enter source code first."); editor.focus(); return; }
    if (currentLanguage === "assembly" && !engineOnline) {
        await checkEngine();
        if (!engineOnline) {
            showToast("Assembly WebAssembly engine could not be loaded.");
            return;
        }
    }

    translateBtn.disabled = true;
    translateBtn.innerHTML = "<span>◌</span> Processing...";
    updatePipeline("ANALYSIS IN PROGRESS");
    resultStatus.textContent = "PROCESSING";
    resultContent.className = "result-content";
    resultContent.innerHTML = `<div class="empty-state"><div class="empty-icon">◌</div><h3>Analyzing ${escapeHTML(languages[currentLanguage].name)}</h3><p>Tokenizing source and checking supported syntax structures...</p></div>`;

    try {
        const isAssembly = currentLanguage === "assembly";
        let data;
        if (isAssembly) {
            const module = await getAssemblyModule();
            const raw = module.ccall("translateAssembly", "string", ["string"], [source]);
            data = JSON.parse(raw);
            if (data.error) throw new Error(data.error);
        } else {
            const response = await fetch(`${API_BASE_URL}/api/analyze`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ language: currentLanguage, code: source })
            });
            data = await response.json();
            if (!response.ok || data.error) throw new Error(data.error || "Analysis request failed.");
        }
        currentResults = data;
        const success = isAssembly
            ? Boolean(data.success && data.syntax?.valid && data.tac?.valid && data.output?.valid)
            : Boolean(data.syntax?.valid && data.execution?.valid);
        resultStatus.textContent = success ? "ANALYSIS PASSED" : "ISSUES DETECTED";
        resultStatus.className = success ? "engine-badge online" : "engine-badge offline";
        updatePipeline(success ? "AVAILABLE CHECKS PASSED" : "DIAGNOSTICS FOUND");
        renderResults(activeTab);
        showToast(success ? `${languages[currentLanguage].name} analysis completed.` : "Analysis completed with diagnostics.");
    } catch (error) {
        console.error("CodeFlow analysis error:", error);
        resultStatus.textContent = "REQUEST FAILED";
        resultStatus.className = "engine-badge offline";
        updatePipeline("ANALYSIS ERROR");
        resultContent.className = "result-content";
        resultContent.innerHTML = `<div class="phase-banner failure"><strong>Analysis Request Failed</strong><p>${escapeHTML(error.message)}</p></div>`;
        showToast(error.message);
    } finally {
        translateBtn.innerHTML = currentLanguage === "assembly" ? "<span>▶</span> Translate Code" : "<span>▶</span> Analyze & Generate";
        translateBtn.disabled = false;
    }
}

translateBtn.addEventListener("click", analyzeCode);
document.getElementById("sampleBtn").addEventListener("click", () => {
    editor.value = samples[currentLanguage];
    highlightedLine = 0;
    updateEditorInfo();
    showToast(`${languages[currentLanguage].name} example loaded.`);
});
document.getElementById("clearBtn").addEventListener("click", () => {
    editor.value = "";
    currentResults = null;
    highlightedLine = 0;
    updateEditorInfo();
    updatePipeline("AWAITING INPUT");
    showEmptyState(activeTab);
    editor.focus();
    showToast("Editor cleared.");
});

const navItems = document.querySelectorAll(".nav-item");
const sectionTargets = { editor: "editorSection", tokens: "resultsSection", syntax: "resultsSection", tac: "resultsSection", output: "resultsSection" };
navItems.forEach(button => button.addEventListener("click", () => {
    navItems.forEach(item => item.classList.toggle("active", item === button));
    const section = button.dataset.section;
    const target = document.getElementById(sectionTargets[section]);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    if (["tokens", "syntax", "tac", "output"].includes(section)) selectTab(section);
}));

const requestedLanguage = new URLSearchParams(window.location.search).get("language");
if (requestedLanguage && languages[requestedLanguage]) {
    currentLanguage = requestedLanguage;
    languageSelect.value = requestedLanguage;
    editor.value = samples[requestedLanguage] || "";
}
updateLanguageUI();
updateEditorInfo();
showEmptyState("tokens");
checkEngine();
console.log("CodeFlow multi-language frontend initialized.");
