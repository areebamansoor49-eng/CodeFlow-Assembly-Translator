const { analyzeLanguage, LANGUAGE_CONFIG } = require("../server/language-analyzer");
const { compileLanguage } = require("../server/compiler-pipeline");

const LANGUAGE_ALIASES = {
    "C": "c",
    "C++": "cpp",
    "C#": "csharp",
    "Java": "java",
    "JavaScript": "javascript",
    "TypeScript": "typescript",
    "Python": "python"
};

module.exports = (req, res) => {
    const send = (status, data) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
    };

    if (req.method !== "POST") {
        return send(405, { error: "Method not allowed." });
    }

    try {
        const data = typeof req.body === "string"
            ? JSON.parse(req.body)
            : req.body;

        if (!data || typeof data.code !== "string" || !data.code.trim()) {
            return send(400, { error: "Please provide non-empty source code." });
        }

        const language = LANGUAGE_ALIASES[data.language] || data.language;

        if (!Object.prototype.hasOwnProperty.call(LANGUAGE_CONFIG, language)) {
            return send(400, {
                error: "Unsupported language selection.",
                received: data.language,
                supportedLanguages: Object.keys(LANGUAGE_CONFIG)
            });
        }

        const lexical = analyzeLanguage(language, data.code);
        const result = compileLanguage(language, data.code);

        return send(200, {
            ...result,
            success: Boolean(result.success),
            language: data.language,
            languageName: lexical.languageName,
            lexical: {
                available: true,
                tokenCount: lexical.tokens.length
            },
            tokens: lexical.tokens,
            notice: "CodeFlow educational compiler pipeline. Native system compiler execution is not enabled on this Vercel deployment."
        });
    } catch (error) {
        console.error("CodeFlow analyze error:", error);
        return send(500, {
            error: "Language analysis failed.",
            details: error.message
        });
    }
};
