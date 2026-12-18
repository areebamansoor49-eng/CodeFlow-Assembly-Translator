
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { analyzeLanguage, LANGUAGE_CONFIG } = require("./language-analyzer");
const { compileLanguage } = require("./compiler-pipeline");
const { runLanguage } = require("./language-runners");

require("dotenv").config({
    path: path.resolve(__dirname, "..", ".env")
});

const { handleAIChat } = require("./ai-assistant");

const ROOT = path.resolve(__dirname, "..");
const FRONTEND = path.join(ROOT, "frontend");

const COMPILER = path.join(
    ROOT,
    "backend",
    process.platform === "win32" ? "compiler.exe" : "compiler"
);

const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_SIZE = 10 * 1024 * 1024;
const COMPILER_TIMEOUT = 15000;

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon"
};

// ------------------------------------
// CORS HEADERS
// ------------------------------------

function setCORSHeaders(res) {
    res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
    res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, OPTIONS"
    );
    res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type"
    );
}

// ------------------------------------
// JSON RESPONSE
// ------------------------------------

function sendJSON(res, statusCode, data) {
    setCORSHeaders(res);

    res.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
    });

    res.end(JSON.stringify(data));
}

// ------------------------------------
// STATIC FRONTEND
// ------------------------------------

function serveFrontend(req, res) {
    let pathname;

    try {
        pathname = decodeURIComponent(
            new URL(req.url, "http://localhost").pathname
        );
    } catch {
        sendJSON(res, 400, {
            error: "Invalid URL."
        });
        return;
    }

    if (pathname === "/") {
        pathname = "/index.html";
    }

    const filePath = path.resolve(
        FRONTEND,
        "." + pathname
    );

    if (
        !filePath.startsWith(FRONTEND + path.sep) &&
        filePath !== FRONTEND
    ) {
        sendJSON(res, 403, {
            error: "Access denied."
        });
        return;
    }

    fs.readFile(filePath, (error, content) => {
        if (error) {
            sendJSON(res, 404, {
                error: "Page or file not found."
            });
            return;
        }

        const extension = path.extname(filePath).toLowerCase();

        setCORSHeaders(res);

        res.writeHead(200, {
            "Content-Type":
                mimeTypes[extension] || "application/octet-stream"
        });

        if (req.method === "HEAD") {
            res.end();
            return;
        }

        res.end(content);
    });
}

// ------------------------------------
// C++ COMPILER EXECUTION
// ------------------------------------

function translateAssembly(source, res) {
    if (!fs.existsSync(COMPILER)) {
        sendJSON(res, 500, {
            error: "C++ compiler executable not found.",
            details: `Expected compiler at: ${COMPILER}`
        });
        return;
    }

    const compiler = spawn(COMPILER, [], {
        cwd: ROOT,
        windowsHide: true
    });

    let stdout = "";
    let stderr = "";
    let responded = false;

    const timeout = setTimeout(() => {
        if (!responded) {
            responded = true;
            compiler.kill();

            sendJSON(res, 504, {
                error: "Compiler execution timed out."
            });
        }
    }, COMPILER_TIMEOUT);

    compiler.stdout.setEncoding("utf8");
    compiler.stderr.setEncoding("utf8");

    compiler.stdout.on("data", chunk => {
        stdout += chunk;
    });

    compiler.stderr.on("data", chunk => {
        stderr += chunk;
    });

    compiler.on("error", error => {
        clearTimeout(timeout);

        if (responded) return;

        responded = true;

        sendJSON(res, 500, {
            error: "Unable to start C++ compiler.",
            details: error.message
        });
    });

    compiler.on("close", code => {
        clearTimeout(timeout);

        if (responded) return;

        responded = true;

        let result;

        try {
            result = JSON.parse(stdout);
        } catch {
            sendJSON(res, 500, {
                error: "Invalid response from C++ compiler.",
                details: stderr || stdout || "No compiler output."
            });
            return;
        }

        if (code !== 0 && !result.error) {
            sendJSON(res, 500, {
                error: "C++ compiler exited unexpectedly.",
                details: stderr || `Exit code: ${code}`
            });
            return;
        }

        sendJSON(res, 200, result);
    });

    compiler.stdin.on("error", error => {
        if (!responded) {
            console.error(
                "Compiler input error:",
                error.message
            );
        }
    });

    compiler.stdin.end(source);
}

// ------------------------------------
// HTTP SERVER
// ------------------------------------

const server = http.createServer((req, res) => {
    let pathname;

    try {
        pathname = new URL(
            req.url,
            "http://localhost"
        ).pathname;
    } catch {
        sendJSON(res, 400, {
            error: "Invalid request URL."
        });
        return;
    }

    // CORS preflight
    if (req.method === "OPTIONS") {
        setCORSHeaders(res);
        res.writeHead(204);
        res.end();
        return;
    }

    // --------------------------------
    // HEALTH CHECK
    // --------------------------------

    if (
        req.method === "GET" &&
        pathname === "/api/health"
    ) {
        sendJSON(res, 200, {
            status: "online",
            application: "CodeFlow",
            engine: "C++",
            compiler: fs.existsSync(COMPILER) ? "available" : "missing",
            languageAnalyzer: "available",
            supportedLanguages: Object.keys(LANGUAGE_CONFIG)
        });

        return;
    }

    // --------------------------------
    // --------------------------------
    // CODEFLOW AI ASSISTANT
    // --------------------------------

    if (req.method === "POST" && pathname === "/api/ai-chat") {
        handleAIChat(req, res, sendJSON);
        return;
    }

    // HIGH-LEVEL LANGUAGE ANALYSIS
    // --------------------------------

    if (req.method === "POST" && pathname === "/api/analyze") {
        let body = "";
        let tooLarge = false;

        req.on("data", chunk => {
            if (tooLarge) return;
            body += chunk;
            if (Buffer.byteLength(body) > MAX_BODY_SIZE) {
                tooLarge = true;
                sendJSON(res, 413, { error: "Request body is too large." });
                req.resume();
            }
        });

        req.on("end", async () => {
            if (tooLarge) return;
            let data;
            try {
                data = JSON.parse(body);
            } catch {
                sendJSON(res, 400, { error: "Request must contain valid JSON." });
                return;
            }

            if (!data || typeof data.code !== "string" || !data.code.trim()) {
                sendJSON(res, 400, { error: "Please provide non-empty source code." });
                return;
            }
            if (!Object.prototype.hasOwnProperty.call(LANGUAGE_CONFIG, data.language)) {
                sendJSON(res, 400, { error: "Unsupported language selection." });
                return;
            }

           
try {
    // Native compiler remains authoritative for compilation and execution.
    const lexicalResult = analyzeLanguage(data.language, data.code);
    const nativeResult = await runLanguage(data.language, data.code);

    // Additional educational compiler pipeline for the supported grammar.
    const pipelineResult = compileLanguage(data.language, data.code);

    const finalResult = {
        ...nativeResult,
        language: data.language,
        languageName: lexicalResult.languageName,
        lexical: {
            available: true,
            tokenCount: lexicalResult.tokens.length
        },
        tokens: lexicalResult.tokens,

        // Native compiler diagnostics remain authoritative.
        syntax: nativeResult.syntax,

        // Shared compiler phases are reported separately.
        pipeline: {
            success: pipelineResult.success,
            syntax: pipelineResult.syntax,
            notice: pipelineResult.notice
        },
        semantic: pipelineResult.semantic,
        tac: pipelineResult.tac,
        output: pipelineResult.output,

        notice: "Native toolchain handles compilation and execution. CodeFlow's educational parser, semantic checks and intermediate-code generator support a defined language subset."
    };

    sendJSON(res, 200, finalResult);

} catch (error) {
    console.error("Language analysis error:", error);

    sendJSON(res, 500, {
        error: "Language analysis failed.",
        details: error.message
    });
}

        });

        req.on("error", error => {
            if (!res.writableEnded) sendJSON(res, 400, { error: "Unable to read request body.", details: error.message });
        });
        return;
    }

    // --------------------------------
    // ASSEMBLY TRANSLATION
    // --------------------------------

    if (
        req.method === "POST" &&
        pathname === "/api/translate"
    ) {
        let body = "";
        let tooLarge = false;

        req.on("data", chunk => {
            if (tooLarge) return;

            body += chunk;

            if (Buffer.byteLength(body) > MAX_BODY_SIZE) {
                tooLarge = true;

                sendJSON(res, 413, {
                    error: "Request body is too large."
                });

                req.resume();
            }
        });

        req.on("end", () => {
            if (tooLarge) return;

            let data;

            try {
                data = JSON.parse(body);
            } catch {
                sendJSON(res, 400, {
                    error: "Request must contain valid JSON."
                });
                return;
            }

            if (
                !data ||
                typeof data.code !== "string" ||
                !data.code.trim()
            ) {
                sendJSON(res, 400, {
                    error: "Please provide non-empty assembly code."
                });
                return;
            }

            translateAssembly(data.code, res);
        });

        req.on("error", error => {
            if (!res.writableEnded) {
                sendJSON(res, 400, {
                    error: "Unable to read request body.",
                    details: error.message
                });
            }
        });

        return;
    }

    // --------------------------------
    // STATIC FRONTEND
    // --------------------------------

    if (
        req.method === "GET" ||
        req.method === "HEAD"
    ) {
        serveFrontend(req, res);
        return;
    }

    // --------------------------------
    // METHOD NOT ALLOWED
    // --------------------------------

    sendJSON(res, 405, {
        error: "Method not allowed."
    });
});

// ------------------------------------
// SERVER START
// ------------------------------------

server.listen(PORT, "0.0.0.0", () => {
    console.log("--------------------------------------");
    console.log("       CODEFLOW COMPILER SERVER");
    console.log("--------------------------------------");
    console.log(`Frontend: http://localhost:${PORT}`);
    console.log(`API:      http://localhost:${PORT}/api/health`);
    console.log(
        `Compiler: ${fs.existsSync(COMPILER) ? "Available" : "Missing"}`
    );
    console.log(`Platform: ${process.platform}`);
    console.log("--------------------------------------");
});
