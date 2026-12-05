
const editor = document.getElementById("codeEditor");
const lineNumbers = document.getElementById("lineNumbers");
const lineCount = document.getElementById("lineCount");
const toast = document.getElementById("toast");
const translateBtn = document.getElementById("translateBtn");
const resultContent = document.getElementById("resultContent");
const engineStatus = document.getElementById("engineStatus");
const resultStatus = document.getElementById("resultStatus");
const pipelineStatus = document.querySelector(".pipeline-status");

// ------------------------------------
// API CONFIGURATION
// ------------------------------------

const API_BASE_URL = (
    window.CODEFLOW_API_BASE || ""
).replace(/\/+$/, "");

// ------------------------------------
// SAMPLE PROGRAMS
// ------------------------------------

const samples = {
    arithmetic: `; Arithmetic operations example
MOV AX, 5
MOV BX, 10
ADD AX, BX
INC AX
SUB AX, 2
DEC BX`,

    whileLoop: `; While loop example

MOV AX, 0
MOV BX, 5

LOOP1:
CMP AX, BX
JGE DONE
INC AX
JMP LOOP1

DONE:`,

    conditional: `; Conditional jump example

MOV AX, 10
MOV BX, 5

CMP AX, BX
JG GREATER

MOV CX, 0
JMP END

GREATER:
MOV CX, 1

END:`,

    subtraction: `; Subtraction example

MOV AX, 20
MOV BX, 8
SUB AX, BX
MOV CX, AX`
};

let currentSample = "arithmetic";
let currentResults = null;
let activeTab = "tokens";
let toastTimer = null;
let engineOnline = false;

// ------------------------------------
// UTILITIES
// ------------------------------------

function showToast(message) {
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function updateEditorInfo() {
    if (!editor || !lineNumbers || !lineCount || !translateBtn) return;

    const lines = editor.value.split("\n");

    lineNumbers.textContent = lines
        .map((_, index) => index + 1)
        .join("\n");

    const count = editor.value.length === 0 ? 0 : lines.length;

    lineCount.textContent =
        `${count} ${count === 1 ? "line" : "lines"}`;

    translateBtn.disabled = !engineOnline;
}

// ------------------------------------
// ENGINE STATUS
// ------------------------------------

function setEngineStatus(online) {
    engineOnline = online;

    if (online) {
        engineStatus.textContent = "C++ engine connected";
        resultStatus.textContent = "ENGINE CONNECTED";
        resultStatus.className = "engine-badge online";
        pipelineStatus.textContent = "ENGINE READY";
        translateBtn.disabled = false;
    } else {
        engineStatus.textContent = "C++ engine not connected";
        resultStatus.textContent = "ENGINE OFFLINE";
        resultStatus.className = "engine-badge offline";
        pipelineStatus.textContent = "ENGINE UNAVAILABLE";
        translateBtn.disabled = true;
    }
}

// ------------------------------------
// HEALTH CHECK
// ------------------------------------

async function checkEngine() {
    try {
        const response = await fetch(
            `${API_BASE_URL}/api/health`,
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!response.ok) {
            throw new Error(
                `Health check failed with HTTP ${response.status}`
            );
        }

        const data = await response.json();

        const isAvailable =
            data.status === "online" &&
            data.application === "CodeFlow" &&
            data.engine === "C++" &&
            data.compiler === "available";

        setEngineStatus(isAvailable);

        if (!isAvailable) {
            console.error("Compiler engine unavailable:", data);
        }

    } catch (error) {
        console.error("CodeFlow engine connection error:", error);
        setEngineStatus(false);
    }
}

// ------------------------------------
// EDITOR EVENTS
// ------------------------------------

editor.addEventListener("input", updateEditorInfo);

editor.addEventListener("scroll", () => {
    lineNumbers.scrollTop = editor.scrollTop;
});

editor.addEventListener("keydown", event => {
    if (event.key === "Tab") {
        event.preventDefault();

        const start = editor.selectionStart;
        const end = editor.selectionEnd;

        editor.value =
            editor.value.substring(0, start) +
            "    " +
            editor.value.substring(end);

        editor.selectionStart = editor.selectionEnd = start + 4;

        updateEditorInfo();
    }

    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        translateCode();
    }
});

// ------------------------------------
// LOAD SAMPLE
// ------------------------------------

document.getElementById("sampleBtn").addEventListener("click", () => {
    const sampleNames = [
        ["Arithmetic Operations", "arithmetic"],
        ["While Loop", "whileLoop"],
        ["Conditional / If-Else", "conditional"],
        ["Subtraction", "subtraction"]
    ];

    const selection = prompt(
        "Choose a sample program:\n\n" +
        sampleNames.map((item, index) =>
            `${index + 1}. ${item[0]}`
        ).join("\n") +
        "\n\nEnter number (1-4):"
    );

    if (selection === null) return;

    const chosen = sampleNames[Number(selection) - 1];

    if (!chosen) {
        showToast("Please select a valid sample number.");
        return;
    }

    currentSample = chosen[1];
    editor.value = samples[currentSample];

    document.getElementById("fileName").textContent =
        currentSample + ".asm";

    updateEditorInfo();
    showToast(`${chosen[0]} sample loaded.`);
});

// ------------------------------------
// CLEAR EDITOR
// ------------------------------------

document.getElementById("clearBtn").addEventListener("click", () => {
    if (!editor.value.trim()) {
        showToast("Editor is already empty.");
        return;
    }

    editor.value = "";
    currentResults = null;

    document.getElementById("fileName").textContent = "program.asm";

    updateEditorInfo();
    updatePipeline("AWAITING INPUT");
    showEmptyState(activeTab);

    editor.focus();
    showToast("Editor cleared.");
});

// ------------------------------------
// RESULT TAB NAVIGATION
// ------------------------------------

const resultTabs = document.querySelectorAll(".result-tab");

function showEmptyState(tab) {
    const messages = {
        tokens: [
            "Lexical Analysis",
            "Tokens will appear here after translation."
        ],
        syntax: [
            "Syntax Analysis",
            "Syntax validation and error locations will appear here."
        ],
        tac: [
            "Three-Address Code",
            "TAC quadruples will appear here after translation."
        ],
        output: [
            "High-Level Code",
            "Generated high-level code will appear here."
        ]
    };

    const [title, description] = messages[tab] || messages.tokens;

    resultContent.className = "result-content";

    resultContent.innerHTML = `
        <div class="empty-state">
            <div class="empty-icon">⌘</div>
            <h3>${title}</h3>
            <p>${description}</p>
        </div>
    `;
}

function selectTab(tab) {
    activeTab = tab;

    resultTabs.forEach(button => {
        button.classList.toggle("active", button.dataset.tab === tab);
    });

    if (currentResults) {
        renderResults(tab);
    } else {
        showEmptyState(tab);
    }
}

resultTabs.forEach(button => {
    button.addEventListener("click", () => {
        selectTab(button.dataset.tab);
    });
});

// ------------------------------------
// RESULT RENDERING
// ------------------------------------

function renderTokens(data) {
    if (!data.tokens || data.tokens.length === 0) {
        return `<div class="result-message">No tokens found.</div>`;
    }

    return `
        <div class="result-summary">
            <strong>${data.tokens.length}</strong>
            <span>tokens generated</span>
        </div>

        <div class="table-wrapper">
            <table class="result-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Token Type</th>
                        <th>Lexeme</th>
                        <th>Line</th>
                        <th>Column</th>
                    </tr>
                </thead>

                <tbody>
                    ${data.tokens.map((token, index) => `
                        <tr>
                            <td>${index + 1}</td>
                            <td>
                                <span class="token-type">
                                    ${escapeHTML(token.type)}
                                </span>
                            </td>
                            <td class="mono">
                                ${escapeHTML(token.lexeme)}
                            </td>
                            <td>${token.line}</td>
                            <td>${token.column}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;
}

// ------------------------------------
// SYNTAX ANALYSIS & DIAGNOSTICS
// ------------------------------------

function renderSyntax(data) {
    const syntax = data.syntax;
    const errors = syntax.errors || [];

    const sourceLines = editor.value
        .replace(/\r\n/g, "\n")
        .split("\n");

    function getErrorTitle(message) {
        if (message.startsWith("Undefined label:")) {
            return "Undefined Label";
        }

        if (message.startsWith("Duplicate label:")) {
            return "Duplicate Label";
        }

        if (message.includes("Missing operand")) {
            return "Missing Operand";
        }

        if (message.includes("requires")) {
            return "Incorrect Operand Count";
        }

        if (message.startsWith("Invalid token")) {
            return "Invalid Token";
        }

        if (message.includes("Expected comma")) {
            return "Missing Comma";
        }

        if (message.includes("Unexpected comma")) {
            return "Unexpected Comma";
        }

        if (message.includes("must be a register")) {
            return "Invalid Register";
        }

        if (message.includes("Unsupported instruction")) {
            return "Unsupported Instruction";
        }

        return "Syntax Error";
    }

    function renderDiagnostic(error) {
        const lineNumber = Number(error.line) || 1;
        const columnNumber = Number(error.column) || 1;

        const sourceLine = sourceLines[lineNumber - 1] ?? "";

        const caret =
            " ".repeat(Math.max(0, columnNumber - 1)) + "^";

        return `
            <div
                class="diagnostic-item diagnostic-clickable"
                data-error-line="${lineNumber}"
                data-error-column="${columnNumber}"
                role="button"
                tabindex="0"
                title="Click to navigate to this error in the editor"
            >
                <div class="diagnostic-heading">
                    <strong>
                        ${escapeHTML(getErrorTitle(error.message))}
                    </strong>

                    <span class="diagnostic-error-tag">
                        ERROR
                    </span>
                </div>

                <p class="diagnostic-description">
                    ${escapeHTML(error.message)}
                </p>

                <div class="diagnostic-location">
                    <span>Line ${lineNumber}</span>
                    <span>Column ${columnNumber}</span>
                </div>

                <div class="diagnostic-code">
                    <div class="diagnostic-code-line">
                        <span class="diagnostic-line-number">
                            ${lineNumber}
                        </span>

                        <code>${escapeHTML(sourceLine || " ")}</code>
                    </div>

                    <div class="diagnostic-caret-line">
                        <span class="diagnostic-line-number"></span>
                        <code>${escapeHTML(caret)}</code>
                    </div>
                </div>

                <div class="diagnostic-navigation-hint">
                    Click to locate this error in editor →
                </div>
            </div>
        `;
    }

    return `
        <div class="phase-banner ${syntax.valid ? "success" : "failure"}">
            <div>
                <strong>
                    ${syntax.valid ? "Syntax Valid" : "Syntax Errors Found"}
                </strong>

                <p>
                    ${syntax.instructionCount} instructions analyzed
                    ${
                        errors.length
                            ? ` · ${errors.length} error(s) detected`
                            : ""
                    }
                </p>
            </div>

            <span>${syntax.valid ? "VALID" : "INVALID"}</span>
        </div>

        ${
            errors.length
                ? `
                    <div class="diagnostic-list">
                        ${errors.map(renderDiagnostic).join("")}
                    </div>
                  `
                : `
                    <div class="result-message success-text">
                        No syntax errors detected. All instructions passed
                        syntax validation.
                    </div>
                  `
        }
    `;
}

// ------------------------------------
// NAVIGATE TO SOURCE ERROR
// ------------------------------------

function navigateToEditorError(line, column) {
    const lines = editor.value.split("\n");

    const targetLine = Math.max(
        1,
        Math.min(Number(line) || 1, lines.length)
    );

    const targetColumn = Math.max(1, Number(column) || 1);

    let position = 0;

    for (let i = 0; i < targetLine - 1; i++) {
        position += lines[i].length + 1;
    }

    position += Math.min(
        targetColumn - 1,
        lines[targetLine - 1].length
    );

    editor.focus();
    editor.setSelectionRange(position, position);

    const styles = window.getComputedStyle(editor);
    const lineHeight = parseFloat(styles.lineHeight) || 20;
    const paddingTop = parseFloat(styles.paddingTop) || 0;

    editor.scrollTop = Math.max(
        0,
        paddingTop + (targetLine - 1) * lineHeight - 40
    );

    lineNumbers.scrollTop = editor.scrollTop;
}

// Diagnostic cards support mouse click, Enter and Space.
resultContent.addEventListener("click", event => {
    const card = event.target.closest(".diagnostic-clickable");

    if (!card) return;

    navigateToEditorError(
        card.dataset.errorLine,
        card.dataset.errorColumn
    );
});

resultContent.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;

    const card = event.target.closest(".diagnostic-clickable");

    if (!card) return;

    event.preventDefault();

    navigateToEditorError(
        card.dataset.errorLine,
        card.dataset.errorColumn
    );
});

// ------------------------------------
// THREE-ADDRESS CODE RENDERING
// ------------------------------------

function renderTAC(data) {
    const tac = data.tac;

    if (!tac.valid) {
        return `
            <div class="phase-banner failure">
                <strong>TAC Generation Failed</strong>
                <span>INVALID</span>
            </div>

            <div class="diagnostic-list">
                ${(tac.errors || []).map(error => `
                    <div class="diagnostic-item">
                        <strong>Line ${error.line}</strong>
                        <p>${escapeHTML(error.message)}</p>
                    </div>
                `).join("")}
            </div>
        `;
    }

    if (!tac.quadruples || tac.quadruples.length === 0) {
        return `
            <div class="result-message">
                No TAC instructions generated.
            </div>
        `;
    }

    return `
        <div class="result-summary">
            <strong>${tac.quadruples.length}</strong>
            <span>quadruples generated</span>
        </div>

        <div class="table-wrapper">
            <table class="result-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Operator</th>
                        <th>Arg 1</th>
                        <th>Arg 2</th>
                        <th>Result</th>
                        <th>Line</th>
                    </tr>
                </thead>

                <tbody>
                    ${tac.quadruples.map((q, index) => `
                        <tr>
                            <td>${index + 1}</td>
                            <td class="mono">${escapeHTML(q.op)}</td>
                            <td class="mono">${escapeHTML(q.arg1 || "—")}</td>
                            <td class="mono">${escapeHTML(q.arg2 || "—")}</td>
                            <td class="mono">${escapeHTML(q.result || "—")}</td>
                            <td>${q.line}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>

        <div class="code-output">
            <div class="code-output-heading">
                FORMATTED THREE-ADDRESS CODE
            </div>

            <pre>${tac.quadruples.map(q =>
                escapeHTML(q.formatted)
            ).join("\n")}</pre>
        </div>
    `;
}

// ------------------------------------
// HIGH-LEVEL CODE RENDERING
// ------------------------------------

function renderHighLevel(data) {
    const output = data.output;

    if (!output.valid) {
        return `
            <div class="phase-banner failure">
                <strong>High-Level Generation Failed</strong>
                <span>INVALID</span>
            </div>
        `;
    }

    const code = output.code || [];

    return `
        <div class="result-summary">
            <strong>${code.length}</strong>
            <span>output lines generated</span>
        </div>

        <div class="code-output high-level-output">
            <div class="code-output-heading">
                <span>GENERATED HIGH-LEVEL CODE</span>

                <button class="copy-code-btn" id="copyOutputBtn">
                    Copy Code
                </button>
            </div>

            <pre id="highLevelCode">${escapeHTML(code.join("\n"))}</pre>
        </div>
    `;
}

// ------------------------------------
// DISPLAY RESULTS
// ------------------------------------

function renderResults(tab) {
    if (!currentResults) {
        showEmptyState(tab);
        return;
    }

    const renderers = {
        tokens: renderTokens,
        syntax: renderSyntax,
        tac: renderTAC,
        output: renderHighLevel
    };

    const renderer = renderers[tab] || renderTokens;

    resultContent.className = "result-content result-populated";
    resultContent.innerHTML = renderer(currentResults);

    const copyButton = document.getElementById("copyOutputBtn");

    if (copyButton) {
        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(
                    (currentResults.output.code || []).join("\n")
                );

                showToast("High-level code copied.");
            } catch (error) {
                showToast("Unable to access clipboard.");
            }
        });
    }
}

// ------------------------------------
// PIPELINE STATUS
// ------------------------------------

function updatePipeline(status) {
    pipelineStatus.textContent = status;
}

// ------------------------------------
// TRANSLATE ASSEMBLY
// ------------------------------------

async function translateCode() {
    if (!engineOnline) {
        showToast("C++ compiler engine is offline.");
        await checkEngine();
        return;
    }

    const source = editor.value.trim();

    if (!source) {
        showToast("Please enter assembly code first.");
        editor.focus();
        return;
    }

    translateBtn.disabled = true;
    translateBtn.innerHTML = "<span>◌</span> Translating...";

    updatePipeline("COMPILATION IN PROGRESS");
    resultStatus.textContent = "PROCESSING";

    resultContent.className = "result-content";

    resultContent.innerHTML = `
        <div class="empty-state">
            <div class="empty-icon">◌</div>
            <h3>Compiling Assembly</h3>
            <p>
                Running lexical, syntax, TAC and code generation phases...
            </p>
        </div>
    `;

    try {
        const response = await fetch(`${API_BASE_URL}/api/translate`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ code: source })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || "Translation request failed."
            );
        }

        if (data.error) {
            throw new Error(data.error);
        }

        currentResults = data;

        const success =
            data.success &&
            data.syntax?.valid &&
            data.tac?.valid &&
            data.output?.valid;

        resultStatus.textContent = success
            ? "TRANSLATION SUCCESSFUL"
            : "TRANSLATION FAILED";

        resultStatus.className = success
            ? "engine-badge online"
            : "engine-badge offline";

        updatePipeline(
            success
                ? "ALL PHASES COMPLETED"
                : "ERRORS DETECTED"
        );

        renderResults(activeTab);

        showToast(
            success
                ? "Assembly translated successfully!"
                : "Translation completed with errors."
        );

    } catch (error) {
        console.error("Translation error:", error);

        resultStatus.textContent = "REQUEST FAILED";
        resultStatus.className = "engine-badge offline";

        updatePipeline("TRANSLATION ERROR");

        resultContent.className = "result-content";

        resultContent.innerHTML = `
            <div class="phase-banner failure">
                <strong>Translation Request Failed</strong>
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;

        showToast(error.message);

    } finally {
        translateBtn.innerHTML = "<span>▶</span> Translate Code";
        translateBtn.disabled = !engineOnline;
    }
}

translateBtn.addEventListener("click", translateCode);

// ------------------------------------
// SIDEBAR NAVIGATION
// ------------------------------------

const navItems = document.querySelectorAll(".nav-item");

const sectionTargets = {
    editor: "editorSection",
    tokens: "resultsSection",
    syntax: "resultsSection",
    tac: "resultsSection",
    output: "resultsSection"
};

navItems.forEach(button => {
    button.addEventListener("click", () => {
        navItems.forEach(item => item.classList.remove("active"));
        button.classList.add("active");

        const section = button.dataset.section;
        const target = document.getElementById(sectionTargets[section]);

        if (target) {
            target.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }

        if (["tokens", "syntax", "tac", "output"].includes(section)) {
            selectTab(section);
        }
    });
});

// ------------------------------------
// INITIALIZATION
// ------------------------------------

updateEditorInfo();
showEmptyState("tokens");
checkEngine();

console.log("CodeFlow frontend initialized.");
console.log("Connecting to C++ compiler engine...");
