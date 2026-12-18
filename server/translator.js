"use strict";

// Conservative source-to-Python translator for the teaching subset shared by
// C, C++, C#, Java, JavaScript and TypeScript. Unsupported constructs are
// reported instead of silently being claimed as fully compiled.
function translateToPython(language, source) {
    if (language === "python") {
        return { code: source.replace(/\r\n/g, "\n"), warnings: ["Python input is shown as normalized Python output; it is not translated to another language."] };
    }

    const originalLines = source.replace(/\r\n/g, "\n").split("\n");
    const lines = [];
    for (const raw of originalLines) {
        const inline = raw.match(/^(\s*(?:if|while)\s*\([^)]*\))\s*\{\s*(.*?)\s*;?\s*\}\s*$/);
        if (inline) { lines.push(`${inline[1]} {`, `    ${inline[2].replace(/;\s*$/, "")}`, "}"); }
        else lines.push(raw);
    }
    const output = [];
    const warnings = [];
    let depth = 0;
    let inBlockComment = false;
    const emit = (text) => output.push(`${"    ".repeat(Math.max(0, depth))}${text}`);

    for (let index = 0; index < lines.length; index++) {
        let line = lines[index].trim();
        if (!line) { if (output.length && output[output.length - 1] !== "") output.push(""); continue; }
        if (inBlockComment) { if (line.includes("*/")) inBlockComment = false; continue; }
        if (line.startsWith("/*")) { if (!line.includes("*/")) inBlockComment = true; continue; }
        if (/^(#include|#define|using\s+(?:System|namespace)\b|package\s+|import\s+)/.test(line)) continue;
        if (/^(public\s+)?(static\s+)?(class|interface|namespace)\b/i.test(line) || /^(public\s+)?static\s+void\s+main\s*\(/i.test(line) || /^(int|void)\s+main\s*\(/i.test(line)) {
            if (line.includes("{")) depth = Math.max(0, depth);
            continue;
        }
        if (/^}\s*;?$/.test(line) || /^};$/.test(line)) { depth = Math.max(0, depth - 1); continue; }
        if (/^\/\//.test(line)) { emit(`# ${line.slice(2).trim()}`); continue; }
        if (/^\/\*/.test(line)) continue;

        // Translate common function declarations to Python def blocks.
        let match;
        if ((match = line.match(/^(?:export\s+)?(?:public\s+|private\s+|protected\s+)?(?:static\s+|async\s+|virtual\s+|override\s+)*(?:(?:int|long|short|float|double|char|bool|boolean|string|String|void|auto|var|number|any)\s+)?([A-Za-z_$][\w$]*)\s*\((.*?)\)\s*\{?$/)) && !/^(if|while|for|switch|catch|Main|main)$/.test(match[1])) {
            const params = match[2].split(",").map(part => part.trim().replace(/^(?:(?:int|long|short|float|double|char|bool|boolean|string|String|number|any|var|auto)\s+)+/, "").replace(/\s*:\s*[A-Za-z_$][\w$]*(?:<.*>)?$/, "")).filter(Boolean).join(", ");
            emit(`def ${match[1]}(${params}):`); depth++; continue;
        }
        // Translate common structured control statements.
        if ((match = line.match(/^}\s*else\s+if\s*\((.*)\)\s*\{?$/)) || (match = line.match(/^else\s+if\s*\((.*)\)\s*\{?$/))) {
            depth = Math.max(0, depth - 1); emit(`elif ${normalizeExpr(match[1])}:`); depth++; continue;
        }
        if (/^}\s*else\s*\{?$/.test(line) || /^else\s*\{?$/.test(line)) { depth = Math.max(0, depth - 1); emit("else:"); depth++; continue; }
        if ((match = line.match(/^if\s*\((.*)\)\s*\{?$/))) { emit(`if ${normalizeExpr(match[1])}:`); depth++; continue; }
        if ((match = line.match(/^while\s*\((.*)\)\s*\{?$/))) { emit(`while ${normalizeExpr(match[1])}:`); depth++; continue; }
        if ((match = line.match(/^for\s*\(\s*(?:(?:int|long|var|let)\s+)?([A-Za-z_$][\w$]*)\s*=\s*(-?\d+)\s*;\s*\1\s*<\s*([A-Za-z_$][\w$]*|-?\d+)\s*;\s*\1\+\+\s*\)\s*\{?$/))) { emit(`for ${match[1]} in range(${match[2]}, ${match[3]}):`); depth++; continue; }
        if ((match = line.match(/^for\s*\(\s*(?:(?:int|long|var|let)\s+)?([A-Za-z_$][\w$]*)\s*=\s*(-?\d+)\s*;\s*\1\s*<=\s*(-?\d+)\s*;\s*\1\+\+\s*\)\s*\{?$/))) { emit(`for ${match[1]} in range(${match[2]}, ${Number(match[3]) + 1}):`); depth++; continue; }
        if (/^\{$/.test(line)) { depth++; continue; }

        // Ignore common type-only declarations and wrappers.
        if (/^(return\s+0|return\s*;)$/.test(line.replace(/;$/, ""))) continue;
        line = line.replace(/^\}\s*/, "");
        line = line.replace(/^(?:public|private|protected|static|final|const|let|var|readonly|async)\s+/g, "");
        line = line.replace(/^(?:int|long|short|float|double|char|bool|boolean|string|String|decimal|var|auto|unsigned\s+int|const\s+char\s*\*)\s+([A-Za-z_$][\w$]*)\s*(?==|;)/, "$1 ");
        line = line.replace(/\s*<<\s*(?:(?:std::)?endl)\s*;?$/, "");
        line = line.replace(/^(?:(?:std::)?cout)\s*<<\s*(.*?);?$/, "print($1)").replace(/\s*<<\s*/g, ", ");
        line = line.replace(/^Console\.Write(?:Line)?\((.*)\);?$/, "print($1)");
        line = line.replace(/^System\.out\.print(?:ln)?\((.*)\);?$/, "print($1)");
        line = line.replace(/^console\.log\((.*)\);?$/, "print($1)");
        line = line.replace(/^printf\((.*)\);?$/, "print($1)");
        line = line.replace(/^print\((['"].*?%[0-9.]*[a-zA-Z].*?['"])(?:,\s*(.*))?\)$/, (_, format, args) => args ? `print(${args})` : `print(${format})`);
        line = line.replace(/\b(?:std::)?endl\b/g, "");
        line = line.replace(/;\s*$/, "");
        line = line.replace(/^([A-Za-z_$][\w$]*)\s*:\s*(?:number|string|boolean|any|unknown|void|[A-Z][A-Za-z0-9_$]*)\s*(=)/, "$1 $2");
        line = line.replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False").replace(/\bnull\b/g, "None").replace(/\bnullptr\b/g, "None");
        line = line.replace(/\bthis\./g, "self.");
        line = line.replace(/\s*\+\+\s*$/, " += 1").replace(/\s*--\s*$/, " -= 1");
        line = line.replace(/^([A-Za-z_$][\w$]*)\s*\+=\s*(.*)$/, "$1 = $1 + $2");
        line = line.replace(/^([A-Za-z_$][\w$]*)\s*-=?\s*=(.*)$/, "$1 = $1 - $2");
        line = line.replace(/\belse\b\s*$/, "else:");
        line = normalizeExpr(line);

        if (!line || line === "{" || line === "}") continue;
        if (/^(?:return|break|continue|pass)\b/.test(line) || /^[A-Za-z_$][\w$]*\s*=/.test(line) || /^(?:print|if|while|for)\b/.test(line) || /^[A-Za-z_$][\w$]*\s*\(/.test(line)) {
            emit(line);
        } else if (/^[A-Za-z_$][\w$]*\s*:\s*$/.test(line)) {
            emit(`# label ${line}`);
        } else {
            warnings.push(`Line ${index + 1} was not converted by the supported subset: ${line}`);
            emit(`# TODO: review source construct: ${line}`);
        }
    }

    while (output.length && output[output.length - 1] === "") output.pop();
    if (!output.length) output.push("# No executable statements were recognized in the selected source subset.");
    return { code: output.join("\n"), warnings };
}

function normalizeExpr(value) {
    return String(value)
        .replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False")
        .replace(/\bnull\b/g, "None").replace(/\bnullptr\b/g, "None")
        .replace(/&&/g, " and ").replace(/\|\|/g, " or ")
        .replace(/!([^=])/g, "not $1").replace(/===?/g, "==").replace(/!==?/g, "!=")
        .replace(/\s+/g, " ").trim();
}

function buildTeachingTAC(pythonCode) {
    const quadruples = [];
    let temp = 1;
    const lines = pythonCode.split("\n");
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        let q;
        let m;
        if ((m = line.match(/^([A-Za-z_]\w*)\s*=\s*(.+?)\s*([+\-*/%])\s*(.+)$/))) {
            const t = `t${temp++}`;
            q = { op: m[3], arg1: m[2], arg2: m[4], result: t, formatted: `${t} = ${m[2]} ${m[3]} ${m[4]}`, line: i + 1 };
            quadruples.push(q);
            quadruples.push({ op: "=", arg1: t, arg2: "", result: m[1], formatted: `${m[1]} = ${t}`, line: i + 1 });
        } else if ((m = line.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/))) {
            quadruples.push({ op: "=", arg1: m[2], arg2: "", result: m[1], formatted: `${m[1]} = ${m[2]}`, line: i + 1 });
        } else if ((m = line.match(/^print\((.*)\)$/))) {
            quadruples.push({ op: "print", arg1: m[1], arg2: "", result: "", formatted: `print ${m[1]}`, line: i + 1 });
        } else if (/^(if|elif|while|for)\b/.test(line)) {
            quadruples.push({ op: line.split(/[ (]/)[0], arg1: line.replace(/^[^(]+\s*/, "").replace(/:$/, ""), arg2: "", result: "", formatted: line, line: i + 1 });
        } else {
            quadruples.push({ op: "stmt", arg1: line, arg2: "", result: "", formatted: line, line: i + 1 });
        }
    }
    return quadruples;
}

module.exports = { translateToPython, buildTeachingTAC };
