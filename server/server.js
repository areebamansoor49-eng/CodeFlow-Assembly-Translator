
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const FRONTEND = path.join(ROOT, "frontend");

const COMPILER = path.join(
    ROOT,
    "backend",
    process.platform === "win32" ? "compiler.exe" : "compiler"
);

const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_SIZE = 1024 * 1024;
const COMPILER_TIMEOUT = 15000;

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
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
            compiler: fs.existsSync(COMPILER)
                ? "available"
                : "missing"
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
