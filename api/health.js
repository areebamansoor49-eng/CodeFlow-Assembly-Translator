const { LANGUAGE_CONFIG } = require("../server/language-analyzer");

module.exports = (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.statusCode = 200;
    res.end(JSON.stringify({
        status: "online",
        application: "CodeFlow",
        hosting: "Vercel",
        engine: "CodeFlow Educational Compiler Pipeline",
        nativeCppCompiler: "not configured for Vercel",
        languageAnalyzer: "available",
        supportedLanguages: Object.keys(LANGUAGE_CONFIG)
    }));
};
