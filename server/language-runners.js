"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const TYPESCRIPT_COMPILER = path.join(
    PROJECT_ROOT,
    "node_modules",
    "typescript",
    "bin",
    "tsc"
);

const MAX_OUTPUT = 1024 * 1024;
const COMPILE_TIMEOUT = 60000;
const EXECUTION_TIMEOUT = 10000;

function runProcess(command, args, options = {}) {
    return new Promise((resolve) => {
        let stdout = "";
        let stderr = "";
        let settled = false;
        let timedOut = false;

        const child = spawn(command, args, {
            cwd: options.cwd,
            env: { ...process.env, ...(options.env || {}) },
            windowsHide: true,
            shell: false
        });

        const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);

            resolve({
                ...result,
                stdout: stdout.slice(0, MAX_OUTPUT),
                stderr: stderr.slice(0, MAX_OUTPUT)
            });
        };

        const timer = setTimeout(() => {
            timedOut = true;
            child.kill();
        }, options.timeout || COMPILE_TIMEOUT);

        child.stdout?.on("data", chunk => {
            if (stdout.length < MAX_OUTPUT) stdout += chunk.toString();
        });

        child.stderr?.on("data", chunk => {
            if (stderr.length < MAX_OUTPUT) stderr += chunk.toString();
        });

        child.on("error", error => {
            finish({
                code: -1,
                timedOut,
                spawnError: error.message
            });
        });

        child.on("close", code => {
            finish({
                code: code ?? -1,
                timedOut
            });
        });
    });
}

function parseDiagnostics(text) {
    const lines = String(text || "")
        .split(/\r?\n/)
        .filter(line => line.trim());

    return lines.slice(0, 40).map(line => {
        const match = line.match(/(?:\(|:)(\d+)(?:,(\d+))?\)?/);

        return {
            message: line.trim(),
            line: match ? Number(match[1]) : null,
            column: match && match[2] ? Number(match[2]) : null
        };
    });
}

function createResult(language, syntax, execution, diagnostics = "") {
    return {
        language,
        syntax: {
            valid: syntax.valid,
            errors: syntax.valid ? [] : parseDiagnostics(diagnostics)
        },
        tac: {
            available: false,
            valid: false,
            code: [],
            errors: []
        },
        output: {
            available: false,
            valid: syntax.valid,
            code: [],
            message: "Native compiler mode: generated translation is not available for this language."
        },
        execution: {
            available: true,
            valid: execution.valid,
            output: String(execution.stdout || "").replace(/\r/g, "").split("\n").filter((line, index, arr) =>
                line.length > 0 || index < arr.length - 1
            ),
            errors: execution.stderr
                ? parseDiagnostics(execution.stderr)
                : execution.spawnError
                    ? [{ message: execution.spawnError }]
                    : [],
            exitCode: execution.code,
            timedOut: Boolean(execution.timedOut)
        },
        diagnostics: diagnostics || ""
    };
}

async function compileAndRun(language, compile, execute) {
    const build = await compile();

    if (build.code !== 0 || build.timedOut || build.spawnError) {
        const details = [build.stdout, build.stderr, build.spawnError]
            .filter(Boolean)
            .join("\n");

        return createResult(
            language,
            { valid: false },
            {
                valid: false,
                stdout: "",
                stderr: details,
                code: build.code,
                timedOut: build.timedOut,
                spawnError: build.spawnError
            },
            details
        );
    }

    const run = await execute();

    return createResult(
        language,
        { valid: true },
        {
            valid: run.code === 0 && !run.timedOut && !run.spawnError,
            stdout: run.stdout,
            stderr: [run.stderr, run.spawnError].filter(Boolean).join("\n"),
            code: run.code,
            timedOut: run.timedOut,
            spawnError: run.spawnError
        }
    );
}

async function runLanguage(language, source) {
    if (typeof source !== "string" || !source.trim()) {
        throw new Error("Please provide non-empty source code.");
    }

    // Remove Markdown fences copied from AI/chat responses.
    source = source
        .replace(/^\s*```[A-Za-z0-9_+-]*\s*$/gm, "")
        .trim();

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "codeflow-"));
    const write = (name, content) => {
        const file = path.join(tempDir, name);
        fs.writeFileSync(file, content, "utf8");
        return file;
    };

    try {
        if (language === "c") {
            const file = write("main.c", source);
            const exe = path.join(tempDir, "program.exe");

            return await compileAndRun("C",
                () => runProcess("gcc", [file, "-std=c11", "-Wall", "-Wextra", "-o", exe], {
                    cwd: tempDir, timeout: COMPILE_TIMEOUT
                }),
                () => runProcess(exe, [], { cwd: tempDir, timeout: EXECUTION_TIMEOUT })
            );
        }

        if (language === "cpp") {
            const file = write("main.cpp", source);
            const exe = path.join(tempDir, "program.exe");

            return await compileAndRun("C++",
                () => runProcess("g++", [file, "-std=c++17", "-Wall", "-Wextra", "-o", exe], {
                    cwd: tempDir, timeout: COMPILE_TIMEOUT
                }),
                () => runProcess(exe, [], { cwd: tempDir, timeout: EXECUTION_TIMEOUT })
            );
        }

        if (language === "csharp") {
            write("Program.cs", source);
            write("CodeFlow.csproj", [
                '<Project Sdk="Microsoft.NET.Sdk">',
                "  <PropertyGroup>",
                "    <OutputType>Exe</OutputType>",
                "    <TargetFramework>net10.0</TargetFramework>",
                "    <ImplicitUsings>enable</ImplicitUsings>",
                "    <Nullable>enable</Nullable>",
                "  </PropertyGroup>",
                "</Project>"
            ].join("\n"));

            const dll = path.join(tempDir, "bin", "Debug", "net10.0", "CodeFlow.dll");

            return await compileAndRun("C#",
                () => runProcess("dotnet", ["build", "CodeFlow.csproj", "--nologo", "--verbosity", "quiet"], {
                    cwd: tempDir, timeout: COMPILE_TIMEOUT
                }),
                () => runProcess("dotnet", [dll], { cwd: tempDir, timeout: EXECUTION_TIMEOUT })
            );
        }

        if (language === "java") {
            const packageMatch = source.match(/^\s*package\s+([a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*)\s*;/m);
            const classMatch = source.match(/\bpublic\s+(?:(?:final|abstract)\s+)?class\s+([A-Za-z_$][\w$]*)/) ||
                source.match(/\bclass\s+([A-Za-z_$][\w$]*)/);

            if (!classMatch) {
                return createResult("Java", { valid: false }, {
                    valid: false, stdout: "", stderr: "No Java class declaration found.", code: 1
                }, "No Java class declaration found.");
            }

            const className = classMatch[1];
            const packageName = packageMatch ? packageMatch[1] : "";
            const sourceDir = packageName
                ? path.join(tempDir, ...packageName.split("."))
                : tempDir;

            fs.mkdirSync(sourceDir, { recursive: true });
            const file = path.join(sourceDir, `${className}.java`);
            fs.writeFileSync(file, source, "utf8");

            const outDir = path.join(tempDir, "out");
            fs.mkdirSync(outDir);

            const mainClass = packageName ? `${packageName}.${className}` : className;

            return await compileAndRun("Java",
                () => runProcess("javac", ["-encoding", "UTF-8", "-d", outDir, file], {
                    cwd: tempDir, timeout: COMPILE_TIMEOUT
                }),
                () => runProcess("java", ["-cp", outDir, mainClass], {
                    cwd: tempDir, timeout: EXECUTION_TIMEOUT
                })
            );
        }

        if (language === "javascript") {
            const file = write("main.js", source);

            return await compileAndRun("JavaScript",
                () => runProcess(process.execPath, ["--check", file], {
                    cwd: tempDir, timeout: COMPILE_TIMEOUT
                }),
                () => runProcess(process.execPath, [file], {
                    cwd: tempDir, timeout: EXECUTION_TIMEOUT
                })
            );
        }

        if (language === "typescript") {
            if (!fs.existsSync(TYPESCRIPT_COMPILER)) {
                throw new Error("TypeScript compiler not found. Run: npm install --save-dev typescript");
            }

            const file = write("main.ts", source);
            const outDir = path.join(tempDir, "dist");

           
            return await compileAndRun("TypeScript",
                () => runProcess(process.execPath, [
                    TYPESCRIPT_COMPILER,
                    file,
                    "--target", "ES2022",
                    "--module", "commonjs",
                    "--moduleResolution", "bundler",
                    "--skipLibCheck",
                    "--outDir", outDir
                ], {
                    cwd: tempDir, timeout: COMPILE_TIMEOUT
                }),
                () => runProcess(process.execPath, [path.join(outDir, "main.js")], {
                    cwd: tempDir, timeout: EXECUTION_TIMEOUT
                })
            );

        }

        if (language === "python") {
            const file = write("main.py", source);

            return await compileAndRun("Python",
                () => runProcess("python", ["-m", "py_compile", file], {
                    cwd: tempDir, timeout: COMPILE_TIMEOUT
                }),
                () => runProcess("python", [file], {
                    cwd: tempDir, timeout: EXECUTION_TIMEOUT
                })
            );
        }

        throw new Error(`Unsupported native language: ${language}`);
    } 
finally {
    try {
        fs.rmSync(tempDir, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 500
        });
    } catch (cleanupError) {
        console.warn(
            "CodeFlow temporary directory cleanup deferred:",
            cleanupError.code,
            tempDir
        );
    }
}

}

module.exports = { runLanguage };
