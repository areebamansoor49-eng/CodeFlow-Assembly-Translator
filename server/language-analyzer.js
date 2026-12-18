"use strict";

const LANGUAGE_CONFIG = {
    cpp: {
        name: "C++", extension: "cpp",
        keywords: new Set("alignas alignof and asm auto bool break case catch char class const constexpr continue default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not nullptr operator private protected public register return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while".split(/\s+/))
    },
    python: {
        name: "Python", extension: "py",
        keywords: new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(/\s+/))
    },
    c: {
        name: "C",
        extension: "c",
        keywords: new Set("auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Bool _Complex _Imaginary".split(/\s+/))
    },
    csharp: {
        name: "C#",
        extension: "cs",
        keywords: new Set("abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw try typeof uint ulong unchecked unsafe ushort using virtual void volatile while async await var dynamic get set value record init".split(/\s+/))
    },
    java: {
        name: "Java",
        extension: "java",
        keywords: new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var".split(/\s+/))
    },
    javascript: {
        name: "JavaScript",
        extension: "js",
        keywords: new Set("as async await break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof var void while with yield".split(/\s+/))
    },
    typescript: {
        name: "TypeScript",
        extension: "ts",
        keywords: new Set("abstract any as asserts async await boolean break case catch class const constructor continue debugger declare default delete do else enum export extends false finally for from function get if implements import in infer instanceof interface is keyof let module namespace never new null number object of package private protected public readonly require global return set static string super switch symbol this throw true try type typeof undefined unique unknown var void while with yield".split(/\s+/))
    }
};

const OPERATORS = [
    ">>>=", "===", "!==", ">>>", "**=", "&&=", "||=", "??=", "<<=", ">>=", "...",
    "==", "!=", "<=", ">=", "++", "--", "&&", "||", "??", "?.", "=>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**", "::", "->",
    "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?", ":", "."
].sort((a, b) => b.length - a.length);
const PUNCTUATION = new Set(["(", ")", "{", "}", "[", "]", ";", ","]);

function tokenize(source, config) {
    const tokens = [];
    const errors = [];
    let i = 0;
    let line = 1;
    let column = 1;

    function advance() {
        const ch = source[i++];
        if (ch === "\n") { line++; column = 1; }
        else column++;
        return ch;
    }

    function emit(type, start, startLine, startColumn) {
        tokens.push({ type, lexeme: source.slice(start, i), line: startLine, column: startColumn });
    }

    while (i < source.length) {
        const ch = source[i];
        const next = source[i + 1];
        if (/\s/.test(ch)) { advance(); continue; }

        const start = i, startLine = line, startColumn = column;

        if (ch === "#" && config.extension === "py") {
            while (i < source.length && source[i] !== "\n") advance();
            emit("COMMENT", start, startLine, startColumn);
            continue;
        }
        if (ch === "/" && next === "/") {
            advance(); advance();
            while (i < source.length && source[i] !== "\n") advance();
            emit("COMMENT", start, startLine, startColumn);
            continue;
        }
        if (ch === "/" && next === "*") {
            advance(); advance();
            let closed = false;
            while (i < source.length) {
                if (source[i] === "*" && source[i + 1] === "/") { advance(); advance(); closed = true; break; }
                advance();
            }
            emit("COMMENT", start, startLine, startColumn);
            if (!closed) errors.push({ message: "Unterminated block comment.", line: startLine, column: startColumn });
            continue;
        }
        if (ch === "#" && ["c", "cs", "cpp"].includes(config.extension)) {
            while (i < source.length && source[i] !== "\n") advance();
            emit("PREPROCESSOR", start, startLine, startColumn);
            continue;
        }
        if (ch === "'" || ch === '"' || (ch === "`" && (config.extension === "js" || config.extension === "ts"))) {
            const quote = advance();
            let closed = false;
            while (i < source.length) {
                if (source[i] === "\\") { advance(); if (i < source.length) advance(); continue; }
                if (source[i] === quote) { advance(); closed = true; break; }
                if (source[i] === "\n" && quote !== "`") break;
                advance();
            }
            emit("STRING", start, startLine, startColumn);
            if (!closed) errors.push({ message: "Unterminated string literal.", line: startLine, column: startColumn });
            continue;
        }
        if (/[A-Za-z_$]/.test(ch)) {
            advance();
            while (i < source.length && /[A-Za-z0-9_$]/.test(source[i])) advance();
            const word = source.slice(start, i);
            emit(config.keywords.has(word) ? "KEYWORD" : "IDENTIFIER", start, startLine, startColumn);
            continue;
        }
        if (/\d/.test(ch) || (ch === "." && /\d/.test(next || ""))) {
            advance();
            while (i < source.length && /[A-Za-z0-9_.]/.test(source[i])) advance();
            emit("NUMBER", start, startLine, startColumn);
            continue;
        }
        const operator = OPERATORS.find(op => source.startsWith(op, i));
        if (operator) {
            for (let j = 0; j < operator.length; j++) advance();
            emit("OPERATOR", start, startLine, startColumn);
            continue;
        }
        if (PUNCTUATION.has(ch)) {
            advance(); emit("PUNCTUATION", start, startLine, startColumn); continue;
        }
        advance();
        emit("UNKNOWN", start, startLine, startColumn);
        errors.push({ message: `Unrecognized character: ${JSON.stringify(ch)}.`, line: startLine, column: startColumn });
    }
    return { tokens, errors };
}

function analyzeStructure(source, tokens, lexicalErrors, language) {
    const errors = [...lexicalErrors];
    const pairs = { "(": ")", "{": "}", "[": "]" };
    const openers = [];
    const significant = tokens.filter(t => t.type !== "COMMENT" && t.type !== "PREPROCESSOR");

    for (const token of significant) {
        if (token.type !== "PUNCTUATION") continue;
        const ch = token.lexeme;
        if (pairs[ch]) openers.push(token);
        else if ([")", "}", "]"].includes(ch)) {
            const expected = { ")": "(", "}": "{", "]": "[" }[ch];
            const last = openers[openers.length - 1];
            if (!last || last.lexeme !== expected) {
                errors.push({ message: `Unexpected closing '${ch}'.`, line: token.line, column: token.column });
            } else openers.pop();
        }
    }
    for (const token of openers) {
        errors.push({ message: `Unclosed '${token.lexeme}' delimiter.`, line: token.line, column: token.column });
    }

    const lines = source.replace(/\r\n/g, "\n").split("\n");
    const semicolonLanguages = new Set(["c", "cpp", "csharp", "java", "javascript", "typescript"]);
    if (semicolonLanguages.has(language)) {
        let inBlockComment = false;
        for (let index = 0; index < lines.length; index++) {
            const raw = lines[index];
            const trimmed = raw.trim();
            if (!trimmed) continue;
            if (inBlockComment) {
                if (trimmed.includes("*/")) inBlockComment = false;
                continue;
            }
            if (trimmed.startsWith("/*")) {
                if (!trimmed.includes("*/")) inBlockComment = true;
                continue;
            }
            if (trimmed.startsWith("//") || trimmed.startsWith("#")) continue;
            if (/^(if|else\s+if|for|while|switch|catch|using|namespace|class|interface|enum|try|finally|do)\b/.test(trimmed)) continue;
            if (/[{:]\s*$/.test(trimmed) || /^}\s*else\b/.test(trimmed) || /^}\s*$/.test(trimmed)) continue;
            if (/^(public|private|protected|static|abstract|final|virtual|override|async|export|default)\b/.test(trimmed) && /\)\s*$/.test(trimmed)) continue;
            if (/^(#include|#define|import\s+.+\s+from\s+)/.test(trimmed)) continue;
            if (/^(case\b.+|default)\s*:/.test(trimmed)) continue;
            if (/[;{}]\s*(\/\/.*)?$/.test(trimmed)) continue;
            if (/^\/\//.test(trimmed)) continue;
            const likelyStatement = /^(return|throw|break|continue|[A-Za-z_$][\w$]*(?:\s*<[^>]+>)?(?:\s+[*&])?\s+[A-Za-z_$][\w$]*\s*(?:=|;|\[|$)|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\s*(?:\+\+|--|\(|=|\+=|-=|\*=|\/=))/.test(trimmed);
            if (likelyStatement && !/[;,{:]\s*(?:\/\/.*)?$/.test(trimmed)) {
                errors.push({ message: "Possible missing semicolon at end of statement.", line: index + 1, column: raw.length + 1 });
            }
        }
    }

    // Common, language-neutral structural checks.
    const last = significant[significant.length - 1];
    if (last && last.type === "OPERATOR" && !["++", "--"].includes(last.lexeme)) {
        errors.push({ message: `Expression ends with operator '${last.lexeme}'.`, line: last.line, column: last.column });
    }

    errors.sort((a, b) => a.line - b.line || a.column - b.column);
    return errors;
}

function analyzeLanguage(language, source) {
    const config = LANGUAGE_CONFIG[language];
    if (!config) throw new Error("Unsupported language.");
    const lexical = tokenize(source, config);
    const errors = analyzeStructure(source, lexical.tokens, lexical.errors, language);
    const tokens = lexical.tokens.filter(token => token.type !== "COMMENT");
    return {
        success: errors.length === 0,
        language,
        languageName: config.name,
        analysisOnly: true,
        tokens,
        syntax: {
            valid: errors.length === 0,
            instructionCount: source.split(/\r?\n/).filter(line => line.trim()).length,
            errors
        },
        diagnostics: errors,
        tac: { valid: false, quadruples: [], errors: [], available: false },
        output: { valid: false, code: [], available: false },
        notice: "Lexical analysis and heuristic structural checks only. This is not a full compiler or language-standard parser."
    };
}

module.exports = { analyzeLanguage, LANGUAGE_CONFIG };
