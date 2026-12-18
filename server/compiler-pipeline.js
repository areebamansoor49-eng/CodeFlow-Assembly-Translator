"use strict";

/*
 * CodeFlow shared compiler pipeline.
 * Supported core: declarations, assignments, arithmetic/comparison,
 * print, if/else, while and return.
 * Source-specific syntax is normalized before tokenization.
 */

const CONFIG = {
    cpp: { name: "C++", types: ["int", "float", "double", "char", "bool", "string", "long", "short", "auto"] },
    c: { name: "C", types: ["int", "float", "double", "char", "bool", "long", "short"] },
    csharp: { name: "C#", types: ["int", "float", "double", "decimal", "char", "bool", "string", "var"] },
    java: { name: "Java", types: ["int", "float", "double", "long", "short", "char", "boolean", "String", "var"] },
    javascript: { name: "JavaScript", types: ["let", "const", "var"] },
    typescript: { name: "TypeScript", types: ["let", "const", "var", "number", "string", "boolean"] },
    python: { name: "Python", types: [] }
};

const KEYWORDS = new Set([
    "if", "else", "while", "return", "true", "false", "null",
    "let", "const", "var", "int", "float", "double", "decimal",
    "char", "bool", "boolean", "string", "String", "number",
    "long", "short", "auto", "print"
]);

function normalizeSource(language, source) {
    let text = String(source ?? "").replace(/\r\n?/g, "\n");

    // Remove Markdown code fences copied from AI/chat responses.
    text = text
        .replace(/^\s*```[A-Za-z0-9_+-]*\s*$/gm, "")
        .trim();

    // Remove comments and import/header lines that are not executable statements.
    if (language !== "python") {
        text = text
            .replace(/^\s*#include[^\n]*$/gm, "")
            .replace(/^\s*using\s+[\w.]+;?\s*$/gm, "")
            .replace(/^\s*import\s+[\w.*]+;?\s*$/gm, "");
    }

    // Convert common output statements into the shared print form.
    text = text
        .replace(/console\.(?:log|info|warn|error)\s*\((.*?)\)\s*;?/g, "print($1);")
        .replace(/(?:std::)?cout\s*<<\s*(.*?)\s*<<\s*(?:std::)?endl\s*;/g, "print($1);")
        .replace(/(?:std::)?cout\s*<<\s*(.*?)\s*;/g, "print($1);")
        .replace(/printf\s*\(\s*"%[difsc]+"\s*,\s*(.*?)\s*\)\s*;/g, "print($1);")
        .replace(/(?:Console\.WriteLine|System\.out\.println)\s*\((.*?)\)\s*;?/g, "print($1);")
        .replace(/(?:Console\.Write|System\.out\.print)\s*\((.*?)\)\s*;?/g, "print_inline($1);");

    if (language === "python") {
        const lines = text.split("\n");
        const output = [];
        const stack = [];
        let previousWasBlock = false;

        for (const raw of lines) {
            if (!raw.trim() || raw.trim().startsWith("#")) continue;
            const indent = raw.match(/^\s*/)[0].replace(/\t/g, "    ").length;
            const line = raw.trim();

            while (stack.length && indent < stack[stack.length - 1]) {
                output.push("}".repeat(1));
                stack.pop();
            }

            if (line === "else:") {
                output.push("else {");
                stack.push(indent + 4);
                previousWasBlock = true;
                continue;
            }

            if (/^(if|while)\s+.+:\s*$/.test(line)) {
                output.push(line.replace(/:\s*$/, " {"));
                stack.push(indent + 4);
                previousWasBlock = true;
                continue;
            }

            output.push(line.endsWith(";") || line.endsWith("{") || line.endsWith("}") ? line : line + ";");
            previousWasBlock = false;
        }

        while (stack.length) {
            output.push("}");
            stack.pop();
        }
        text = output.join("\n");
    } else {
        // Remove C# namespace wrappers (block-scoped and file-scoped).
        text = text.replace(/^\s*namespace\s+[A-Za-z_$][\w$.]*\s*;\s*$/gm, "");
        text = text.replace(/\bnamespace\s+[A-Za-z_$][\w$.]*\s*\{/g, "{");

        // Java: remove access and class modifiers together with the class wrapper.
        if (language === "java") {
            text = text.replace(
                /\b(?:(?:public|protected|private|abstract|final|static|strictfp)\s+)*class\s+[A-Za-z_$][\w$]*(?:\s+extends\s+[^{}]+)?\s*\{/g,
                "{"
            );
        }

        // Convert class and entry-point wrappers into ordinary blocks.
        // This supports both multiline and single-line source programs.
        text = text.replace(
            /^\s*#include[^\n]*$/gm,
            ""
        );

        text = text.replace(
            /\bclass\s+[A-Za-z_$][\w$]*(?:\s+extends\s+[^{]+)?\s*\{/g,
            "{"
        );

        text = text.replace(
            /\b(?:(?:public|private|protected|internal|static|final|async)\s+)*(?:(?:int|void|String|bool|boolean|double|float|long)\s+)?(?:main|Main)\s*\([^)]*\)\s*\{/g,
            "{"
        );
    }

    // Remove common type annotations in TypeScript declarations.
    if (language === "typescript") {
        text = text.replace(/\b(let|const|var)\s+([A-Za-z_$]\w*)\s*:\s*(number|string|boolean)\s*=/g, "$1 $2 =");
    }

    return text;
}



function tokenize(source, language = "javascript") {
    const tokens = [];
    const parserTokens = [];
    const errors = [];

    const keywordMap = {
        python: `and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield`.split(" "),
        c: `auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Bool _Complex _Imaginary`.split(" "),
        cpp: `alignas alignof and asm auto bool break case catch char class const constexpr continue decltype default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not nullptr operator or private protected public register return short signed sizeof static static_assert struct switch template this throw true try typedef typename union unsigned using virtual void volatile wchar_t while`.split(" "),
        csharp: `abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while var`.split(" "),
        java: `abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while`.split(" "),
        javascript: `as async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield`.split(" "),
        typescript: `abstract any as asserts bigint boolean break case catch class const continue debugger declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface is keyof let module namespace never new number object of package private protected public readonly require return set static string super switch symbol this throw try type typeof unique unknown var void while with yield`.split(" "),
        python: `and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield`.split(" ")
    };

    const typeMap = {
        c: `char double float int long short signed unsigned void _Bool bool`.split(" "),
        cpp: `bool char char8_t char16_t char32_t double float int long short signed unsigned void wchar_t string`.split(" "),
        csharp: `bool byte char decimal double float int long object sbyte short string uint ulong ushort var void`.split(" "),
        java: `boolean byte char double float int long short void String`.split(" "),
        javascript: [],
        typescript: `any bigint boolean never number object string symbol unknown void`.split(" "),
        python: []
    };

    const booleanLiterals = new Set(["true", "false", "True", "False"]);
    const nullLiterals = new Set(["null", "None"]);
    const keywords = new Set(keywordMap[language] || []);
    const dataTypes = new Set(typeMap[language] || []);

    const operators = [
        ">>>=", "??=", "**=", "===", "!==", ">>>", "<<=", ">>=",
        "=>", "==", "!=", "<=", ">=", "++", "--", "+=", "-=", "*=",
        "/=", "%=", "&&", "||", "??", "?.", "**", "<<", ">>",
        "::", "->", "//", "&=", "|=", "^=", "+", "-", "*", "/", "%",
        "=", "<", ">", "!", "&", "|", "^", "~", "?", ":"
    ].sort((a, b) => b.length - a.length);

    const punctuation = new Set([
        "(", ")", "{", "}", "[", "]", ";", ",", ".", ":"
    ]);

    let i = 0;
    let line = 1;
    let column = 1;

    function advance(value) {
        for (let n = 0; n < value.length; n++) {
            if (value[n] === "\n") {
                line++;
                column = 1;
            } else {
                column++;
            }
        }
        i += value.length;
    }

    function add(type, lexeme, pattern, startLine, startColumn, position) {
        const token = {
            type,
            value: lexeme,
            lexeme,
            pattern,
            line: startLine,
            column: startColumn,
            position
        };
        tokens.push(token);
        if (type !== "Comment") parserTokens.push(token);
    }

    function escaped(value) {
        return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    while (i < source.length) {
        const ch = source[i];
        const rest = source.slice(i);
        const startLine = line;
        const startColumn = column;
        const position = i;

        if (/\s/.test(ch)) {
            advance(ch);
            continue;
        }

        // C/C++/C# preprocessor directives
        if (ch === "#" && ["c", "cpp", "csharp"].includes(language)) {
            const value = rest.match(/^[^\n]*/)[0];
            add("Preprocessor", value, "#[^\\n]*", startLine, startColumn, position);
            advance(value);
            continue;
        }

        // Line comments
        if ((rest.startsWith("//") && language !== "python") ||
            (ch === "#" && language === "python")) {
            const value = rest.match(/^[^\n]*/)[0];
            add("Comment", value,
                language === "python" ? "#[^\\n]*" : "//[^\\n]*",
                startLine, startColumn, position);
            advance(value);
            continue;
        }

        // Block comments
        if (rest.startsWith("/*") &&
            ["c", "cpp", "csharp", "java", "javascript", "typescript"].includes(language)) {
            const close = rest.indexOf("*/", 2);
            if (close === -1) {
                errors.push({
                    message: "Unterminated block comment.",
                    line: startLine,
                    column: startColumn
                });
                break;
            }
            const value = rest.slice(0, close + 2);
            add("Comment", value, "/\\*[\\s\\S]*?\\*/",
                startLine, startColumn, position);
            advance(value);
            continue;
        }

        // String and character literals
        if (ch === '"' || ch === "'" ||
            (ch === "`" && ["javascript", "typescript"].includes(language))) {
            const quote = ch;
            let j = 1;
            let closed = false;

            while (i + j < source.length) {
                const current = source[i + j];
                if (current === "\\") {
                    j += 2;
                    continue;
                }
                if (current === quote) {
                    j++;
                    closed = true;
                    break;
                }
                if (current === "\n" && quote !== "`") break;
                j++;
            }

            const value = source.slice(i, i + j);
            if (!closed) {
                errors.push({
                    message: "Unterminated string literal.",
                    line: startLine,
                    column: startColumn
                });
                advance(value);
                continue;
            }

            const pattern = quote === '"'
                ? '"(?:\\\\.|[^"\\\\])*"'
                : quote === "'"
                    ? "'(?:\\\\.|[^'\\\\])*'"
                    : '`(?:\\\\.|[^`\\\\])*`';

            add("String", value, pattern, startLine, startColumn, position);
            advance(value);
            continue;
        }

        // Numeric literals
        const number = rest.match(
            /^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?[fFdDlLuU]*)/
        );
        if (number) {
            const value = number[0];
            add("Number", value,
                "0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\\d+\\.\\d*|\\.\\d+|\\d+)(?:[eE][+-]?\\d+)?",
                startLine, startColumn, position);
            advance(value);
            continue;
        }

        // Identifiers, keywords and data types
        const identifier = rest.match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
        if (identifier) {
            const value = identifier[0];
            let type = "Identifier";

            if (booleanLiterals.has(value)) type = "Boolean";
            else if (nullLiterals.has(value)) type = "Null";
            else if (dataTypes.has(value)) type = "Data Type";
            else if (keywords.has(value)) type = "Keyword";

            add(type, value,
                type === "Identifier"
                    ? "[A-Za-z_$][A-Za-z0-9_$]*"
                    : "\\b" + escaped(value) + "\\b",
                startLine, startColumn, position);
            advance(value);
            continue;
        }

        // Operators
        const operator = operators.find(op => rest.startsWith(op));
        if (operator) {
            add("Operator", operator, escaped(operator),
                startLine, startColumn, position);
            advance(operator);
            continue;
        }

        // Punctuation
        if (punctuation.has(ch)) {
            add("Punctuation", ch, escaped(ch),
                startLine, startColumn, position);
            advance(ch);
            continue;
        }

        errors.push({
            message: `Unrecognized character '${ch}'.`,
            line: startLine,
            column: startColumn
        });
        advance(ch);
    }

    return { tokens, parserTokens, errors };
}

class Parser {
    constructor(tokens) {
        this.tokens = tokens;
        this.position = 0;
    }

    peek(value) {
        const token = this.tokens[this.position];
        return value === undefined ? token : token?.value === value;
    }

    take() {
        return this.tokens[this.position++];
    }

    expect(value) {
        if (!this.peek(value)) {
            const found = this.peek()?.value ?? "end of input";
            throw new Error(`Expected '${value}', found '${found}'.`);
        }
        return this.take();
    }

    separators() {
        while (this.peek(";")) this.take();
    }

    parseProgram() {
        const body = [];
        this.separators();

        while (this.position < this.tokens.length) {
            body.push(this.statement());
            this.separators();
        }

        return { type: "Program", body };
    }

    statement() {
        this.separators();
        const token = this.peek();
        if (!token) throw new Error("Unexpected end of input.");

        if (token.value === "{") return this.block();
        if (token.value === "if") return this.ifStatement();
        if (token.value === "while") return this.whileStatement();
        if (token.value === "for") return this.forStatement();
        if (token.value === "return") {
            this.take();
            const argument = this.peek(";") || this.peek("}") ? null : this.expression();
            return { type: "Return", argument };
        }

        if (token.value === "print" || token.value === "print_inline") {
            const newline = this.take().value === "print";
            this.expect("(");
            const argument = this.peek(")") ? null : this.expression();
            this.expect(")");
            return { type: "Print", argument, newline };
        }

        // Declaration: type name = expression; or let/const/var name = expression;
        if (["keyword","Keyword","Data Type"].includes(token.type) && CONFIG_TYPES.has(token.value)) {
            const declarationType = this.take().value;
            const name = this.take();
            if (!name || !["identifier","Identifier"].includes(name.type)) throw new Error("Expected a variable name after declaration type.");
            this.expect("=");
            return { type: "Declare", name: name.value, dataType: declarationType, value: this.expression() };
        }

        if (["identifier","Identifier"].includes(token.type) && this.tokens[this.position + 1]?.value === "=") {
            const name = this.take().value;
            this.take();
            return { type: "Assign", name, value: this.expression() };
        }

        if (["identifier","Identifier"].includes(token.type) && ["+=", "-=", "*=", "/="].includes(this.tokens[this.position + 1]?.value)) {
            const name = this.take().value;
            const operator = this.take().value[0];
            const right = this.expression();
            return { type: "Assign", name, value: { type: "Binary", operator, left: { type: "Identifier", name }, right } };
        }

        throw new Error(`Unsupported or invalid statement near '${token.value}'.`);
    }

    block() {
        this.expect("{");
        const body = [];
        this.separators();

        while (!this.peek("}")) {
            if (!this.peek()) throw new Error("Unclosed block; expected '}'.");
            body.push(this.statement());
            this.separators();
        }

        this.expect("}");
        return { type: "Block", body };
    }

    condition() {
        if (this.peek("(")) {
            this.take();
            const value = this.expression();
            this.expect(")");
            return value;
        }
        return this.expression();
    }

    ifStatement() {
        this.expect("if");
        const test = this.condition();
        const consequent = this.block();
        this.separators();
        let alternate = null;

        if (this.peek("else")) {
            this.take();
            alternate = this.peek("if") ? this.ifStatement() : this.block();
        }

        return { type: "If", test, consequent, alternate };
    }

    whileStatement() {
        this.expect("while");
        const test = this.condition();
        return { type: "While", test, body: this.block() };
    }

    forStatement() {
        this.expect("for");
        this.expect("(");

        let init = null;
        if (!this.peek(";")) {
            const token = this.peek();
            if (["keyword", "Keyword", "Data Type"].includes(token.type) && CONFIG_TYPES.has(token.value)) {
                const dataType = this.take().value;
                const name = this.take();
                if (!name || !["identifier", "Identifier"].includes(name.type)) {
                    throw new Error("Expected variable name in for-loop initializer.");
                }
                this.expect("=");
                init = { type: "Declare", name: name.value, dataType, value: this.expression() };
            } else {
                const name = this.take();
                if (!name || !["identifier", "Identifier"].includes(name.type)) {
                    throw new Error("Invalid for-loop initializer.");
                }
                this.expect("=");
                init = { type: "Assign", name: name.value, value: this.expression() };
            }
        }
        this.expect(";");

        const test = this.peek(";")
            ? { type: "Literal", value: "true", dataType: "boolean" }
            : this.expression();
        this.expect(";");

        let update = null;
        if (!this.peek(")")) {
            const name = this.take();
            if (!name || !["identifier", "Identifier"].includes(name.type)) {
                throw new Error("Invalid for-loop update.");
            }
            const operator = this.take()?.value;
            if (operator === "++" || operator === "--") {
                update = {
                    type: "Assign",
                    name: name.value,
                    value: {
                        type: "Binary",
                        operator: operator === "++" ? "+" : "-",
                        left: { type: "Identifier", name: name.value },
                        right: { type: "Literal", value: "1", dataType: "number" }
                    }
                };
            } else if (["=", "+=", "-=", "*=", "/="].includes(operator)) {
                const value = this.expression();
                update = {
                    type: "Assign",
                    name: name.value,
                    value: operator === "=" ? value : {
                        type: "Binary",
                        operator: operator[0],
                        left: { type: "Identifier", name: name.value },
                        right: value
                    }
                };
            } else {
                throw new Error("Unsupported for-loop update operator.");
            }
        }

        this.expect(")");
        const body = this.peek("{")
            ? this.block()
            : { type: "Block", body: [this.statement()] };

        return { type: "For", init, test, update, body };
    }

    expression(min = 0) {
        let left = this.primary();

        while (true) {
            const operator = this.peek()?.value;
            const precedence = PRECEDENCE[operator] || 0;
            if (!precedence || precedence <= min) break;

            this.take();
            const right = this.expression(precedence);
            left = { type: "Binary", operator, left, right };
        }

        return left;
    }

    primary() {
        const token = this.take();
        if (!token) throw new Error("Expected an expression.");

        if (token.value === "(") {
            const value = this.expression();
            this.expect(")");
            return value;
        }

        if (token.value === "-" || token.value === "!") {
            return { type: "Unary", operator: token.value, argument: this.primary() };
        }

        if (["number","Number"].includes(token.type)) return { type: "Literal", value: token.value, dataType: "number" };
        if (["string","String"].includes(token.type)) return { type: "Literal", value: token.value, dataType: "string" };
        if (token.value === "true" || token.value === "false") return { type: "Literal", value: token.value, dataType: "boolean" };
        if (["identifier","Identifier"].includes(token.type)) return { type: "Identifier", name: token.value };

        throw new Error(`Unexpected token '${token.value}' in expression.`);
    }
}

const PRECEDENCE = {
    "||": 1,
    "&&": 2,
    "==": 3, "!=": 3, "===": 3, "!==": 3,
    ">": 4, "<": 4, ">=": 4, "<=": 4,
    "+": 5, "-": 5,
    "*": 6, "/": 6, "%": 6
};

const CONFIG_TYPES = new Set([
    "let", "const", "var", "int", "float", "double", "decimal",
    "char", "bool", "boolean", "string", "String", "number",
    "long", "short", "auto"
]);

function analyzeSemantics(ast, implicitDeclarations = false) {
    const symbols = new Map();
    const errors = [];

    function checkExpression(node) {
        if (!node) return;
        if (node.type === "Identifier" && !symbols.has(node.name)) {
            errors.push(`Variable '${node.name}' is used before declaration.`);
        } else if (node.type === "Binary") {
            checkExpression(node.left);
            checkExpression(node.right);
        } else if (node.type === "Unary") {
            checkExpression(node.argument);
        }
    }

    function visit(node) {
        if (!node) return;

        switch (node.type) {
            case "Program":
            case "Block":
                node.body.forEach(visit);
                break;
            case "Declare":
                if (symbols.has(node.name)) errors.push(`Variable '${node.name}' is already declared.`);
                checkExpression(node.value);
                symbols.set(node.name, node.dataType);
                break;
            case "Assign":
                checkExpression(node.value);

                if (!symbols.has(node.name)) {
                    if (implicitDeclarations) {
                        node.type = "Declare";
                        node.dataType = "inferred";
                        symbols.set(node.name, "inferred");
                    } else {
                        errors.push(`Variable '${node.name}' is assigned before declaration.`);
                    }
                }
                break;
            case "Print":
            case "Return":
                checkExpression(node.argument);
                break;
            case "If":
                checkExpression(node.test);
                visit(node.consequent);
                if (node.alternate) visit(node.alternate);
                break;
            case "While":
                checkExpression(node.test);
                visit(node.body);
                break;
            case "For":
                if (node.init) visit(node.init);
                checkExpression(node.test);
                visit(node.body);
                if (node.update) visit(node.update);
                break;
        }
    }

    visit(ast);
    return { valid: errors.length === 0, errors, symbols: [...symbols.entries()].map(([name, dataType]) => ({ name, dataType })) };
}

function generateIntermediate(ast) {
    const quadruples = [];
    let temporary = 0;
    let label = 0;

    const temp = () => `t${++temporary}`;
    const nextLabel = () => `L${++label}`;

    function expression(node) {
        if (!node) return "";
        if (node.type === "Literal") return node.value;
        if (node.type === "Identifier") return node.name;
        if (node.type === "Unary") {
            const arg = expression(node.argument);
            const result = temp();
            quadruples.push({ operator: node.operator === "-" ? "NEG" : "NOT", arg1: arg, arg2: "", result });
            return result;
        }
        if (node.type === "Binary") {
            const left = expression(node.left);
            const right = expression(node.right);
            const result = temp();
            quadruples.push({ operator: node.operator, arg1: left, arg2: right, result });
            return result;
        }
        return "";
    }

    function statement(node) {
        if (node.type === "Program" || node.type === "Block") node.body.forEach(statement);
        else if (node.type === "Declare") quadruples.push({ operator: "DECLARE", arg1: node.dataType, arg2: "", result: node.name });
        else if (node.type === "Assign") quadruples.push({ operator: "=", arg1: expression(node.value), arg2: "", result: node.name });
        else if (node.type === "Print") quadruples.push({ operator: node.newline === false ? "PRINT_INLINE" : "PRINT", arg1: expression(node.argument), arg2: "", result: "" });
        else if (node.type === "Return") quadruples.push({ operator: "RETURN", arg1: expression(node.argument), arg2: "", result: "" });
        else if (node.type === "If") {
            const otherwise = nextLabel();
            const finish = nextLabel();
            quadruples.push({ operator: "IF_FALSE_GOTO", arg1: expression(node.test), arg2: "", result: otherwise });
            statement(node.consequent);
            if (node.alternate) {
                quadruples.push({ operator: "GOTO", arg1: "", arg2: "", result: finish });
                quadruples.push({ operator: "LABEL", arg1: "", arg2: "", result: otherwise });
                statement(node.alternate);
                quadruples.push({ operator: "LABEL", arg1: "", arg2: "", result: finish });
            } else {
                quadruples.push({ operator: "LABEL", arg1: "", arg2: "", result: otherwise });
            }
        } else if (node.type === "For") {
            if (node.init) statement(node.init);
            const start = nextLabel();
            const finish = nextLabel();
            quadruples.push({ operator: "LABEL", arg1: "", arg2: "", result: start });
            quadruples.push({ operator: "IF_FALSE_GOTO", arg1: expression(node.test), arg2: "", result: finish });
            statement(node.body);
            if (node.update) statement(node.update);
            quadruples.push({ operator: "GOTO", arg1: "", arg2: "", result: start });
            quadruples.push({ operator: "LABEL", arg1: "", arg2: "", result: finish });
        } else if (node.type === "While") {
            const start = nextLabel();
            const finish = nextLabel();
            quadruples.push({ operator: "LABEL", arg1: "", arg2: "", result: start });
            quadruples.push({ operator: "IF_FALSE_GOTO", arg1: expression(node.test), arg2: "", result: finish });
            statement(node.body);
            quadruples.push({ operator: "GOTO", arg1: "", arg2: "", result: start });
            quadruples.push({ operator: "LABEL", arg1: "", arg2: "", result: finish });
        }
    }

    statement(ast);
    return quadruples;
}

function generateHighLevel(ast) {
    const lines = [];

    function expr(node) {
        if (!node) return "";
        if (node.type === "Literal") return node.value;
        if (node.type === "Identifier") return node.name;
        if (node.type === "Unary") return `${node.operator}${expr(node.argument)}`;
        if (node.type === "Binary") return `(${expr(node.left)} ${node.operator} ${expr(node.right)})`;
        return "";
    }

    function emit(node, depth = 0) {
        const pad = "    ".repeat(depth);

        if (node.type === "Program" || node.type === "Block") {
            node.body.forEach(child => emit(child, depth));
        } else if (node.type === "Declare") {
            lines.push(`${pad}DECLARE ${node.name} : ${node.dataType}`);
            lines.push(`${pad}SET ${node.name} = ${expr(node.value)}`);
        } else if (node.type === "Assign") {
            lines.push(`${pad}SET ${node.name} = ${expr(node.value)}`);
        } else if (node.type === "Print") {
            lines.push(`${pad}${node.newline === false ? "OUTPUT_INLINE" : "OUTPUT"} ${expr(node.argument)}`);
        } else if (node.type === "Return") {
            lines.push(`${pad}RETURN ${expr(node.argument)}`);
        } else if (node.type === "If") {
            lines.push(`${pad}IF ${expr(node.test)} THEN`);
            emit(node.consequent, depth + 1);
            if (node.alternate) {
                lines.push(`${pad}ELSE`);
                emit(node.alternate, depth + 1);
            }
            lines.push(`${pad}END IF`);
        } else if (node.type === "For") {
            lines.push(`${pad}FOR ${node.init ? (node.init.name + " = " + expr(node.init.value)) : "INITIALIZER"}; ${expr(node.test)}; ${node.update ? (node.update.name + " = " + expr(node.update.value)) : "NO UPDATE"} DO`);
            emit(node.body, depth + 1);
            lines.push(`${pad}END FOR`);
        } else if (node.type === "While") {
            lines.push(`${pad}WHILE ${expr(node.test)} DO`);
            emit(node.body, depth + 1);
            lines.push(`${pad}END WHILE`);
        }
    }

    emit(ast);
    return lines;
}


function executeAst(ast) {
    const variables = Object.create(null);
    const output = [];
    let outputBuffer = "";
    let steps = 0;
    const LIMIT = 100000;

    function evaluate(node) {
        if (!node) return null;

        if (node.type === "Literal") {
            if (node.dataType === "string") {
                try { return JSON.parse(node.value); }
                catch { return String(node.value).slice(1, -1); }
            }
            if (node.dataType === "boolean") return node.value === "true";
            return Number(node.value);
        }

        if (node.type === "Identifier") {
            if (!(node.name in variables)) throw Error("Undefined variable: " + node.name);
            return variables[node.name];
        }

        if (node.type === "Unary") {
            const value = evaluate(node.argument);
            return node.operator === "-" ? -Number(value) : !value;
        }

        if (node.type === "Binary") {
            const a = evaluate(node.left);
            const b = evaluate(node.right);
            switch (node.operator) {
                case "+": return typeof a === "string" || typeof b === "string" ? String(a) + String(b) : Number(a) + Number(b);
                case "-": return Number(a) - Number(b);
                case "*": return Number(a) * Number(b);
                case "/": if (Number(b) === 0) throw Error("Division by zero."); return Number(a) / Number(b);
                case "%": if (Number(b) === 0) throw Error("Division by zero."); return Number(a) % Number(b);
                case "==": case "===": return a === b || a == b;
                case "!=": case "!==": return !(a === b || a == b);
                case "<": return a < b;
                case ">": return a > b;
                case "<=": return a <= b;
                case ">=": return a >= b;
                case "&&": return Boolean(a && b);
                case "||": return Boolean(a || b);
                default: throw Error("Unsupported operator: " + node.operator);
            }
        }
        throw Error("Unsupported expression: " + node.type);
    }

    function run(node) {
        if (!node) return;
        if (++steps > LIMIT) throw Error("Execution stopped: instruction limit exceeded.");

        switch (node.type) {
            case "Program":
            case "Block":
                for (const child of node.body) run(child);
                break;
            case "Declare":
                variables[node.name] = node.value ? evaluate(node.value) : null;
                break;
            case "Assign":
                variables[node.name] = evaluate(node.value);
                break;
            case "Print":
                outputBuffer += node.argument ? String(evaluate(node.argument)) : "";
                if (node.newline !== false) {
                    output.push(outputBuffer);
                    outputBuffer = "";
                }
                if (output.length > 10000) throw Error("Output limit exceeded.");
                break;
            case "If":
                run(evaluate(node.test) ? node.consequent : node.alternate);
                break;
            case "For": {
                if (node.init) run(node.init);
                let count = 0;
                while (evaluate(node.test)) {
                    if (++count > 10000) throw Error("Loop limit exceeded.");
                    run(node.body);
                    if (node.update) run(node.update);
                }
                break;
            }
            case "While": {
                let count = 0;
                while (evaluate(node.test)) {
                    if (++count > 10000) throw Error("Loop limit exceeded.");
                    run(node.body);
                }
                break;
            }
            case "Return":
                throw { codeflowReturn: true, value: evaluate(node.argument) };
            default:
                throw Error("Unsupported statement: " + node.type);
        }
    }

    try {
        run(ast);
        if (outputBuffer) output.push(outputBuffer);
        return { available: true, valid: true, output, errors: [] };
    } catch (error) {
        if (error && error.codeflowReturn) {
            return { available: true, valid: true, output, returnValue: error.value, errors: [] };
        }
        return { available: true, valid: false, output, errors: [error.message || "Runtime error"] };
    }
}

function compileLanguage(language, source) {
    const config = CONFIG[language];
    if (!config) throw new Error("Unsupported source language.");

    const normalized = normalizeSource(language, source);

    // Display tokens from original source; parse normalized source separately.
    const lexical = tokenize(normalized, language);
    const parserLexical = tokenize(normalized, language);
    const errors = [...lexical.errors];

    if (!errors.length && parserLexical.errors.length) {
        errors.push(...parserLexical.errors);
    }

    let ast = null;
    let syntaxErrors = [];

    if (!errors.length) {
        try {
            ast = new Parser(parserLexical.parserTokens).parseProgram();
        } catch (error) {
            syntaxErrors.push(error.message);
        }
    }

    const syntaxValid = Boolean(ast && syntaxErrors.length === 0 && errors.length === 0);
    const semantic = syntaxValid
        ? analyzeSemantics(ast, language === "python")
        : { valid: false, errors: [], symbols: [] };

    const canGenerate = syntaxValid && semantic.valid;
    const quadruples = canGenerate ? generateIntermediate(ast) : [];
    const outputLines = canGenerate ? generateHighLevel(ast) : [];

    return {
        success: canGenerate,
        language,
        languageName: config.name,
        tokens: lexical.tokens,
        syntax: {
            valid: syntaxValid,
            instructionCount: source.split(/\r?\n/).filter(line => line.trim()).length,
            errors: [...errors, ...syntaxErrors.map(message => ({ message, line: 1, column: 1 }))]
        },
        semantic: {
            valid: semantic.valid,
            errors: semantic.errors,
            symbols: semantic.symbols
        },
        tac: {
            available: true,
            valid: canGenerate,
            quadruples,
            errors: canGenerate ? [] : [...syntaxErrors, ...semantic.errors, ...errors]
        },
        output: {
            available: true,
            valid: canGenerate,
            code: outputLines,
            errors: canGenerate ? [] : [...syntaxErrors, ...semantic.errors, ...errors]
        },
        execution: canGenerate
            ? executeAst(ast)
            : { available: true, valid: false, output: [], errors: [...syntaxErrors, ...semantic.errors, ...errors] },
        notice: canGenerate
            ? "Compilation completed for the supported language-neutral grammar."
            : "Compilation stopped because the source contains unsupported syntax or compilation errors."
    };
}

module.exports = { compileLanguage };
