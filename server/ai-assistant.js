
const SUPPORTED_LANGUAGES = [
    "Assembly",
    "C",
    "C++",
    "C#",
    "Java",
    "JavaScript",
    "TypeScript",
    "Python"
];

const sleep = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

function getErrorStatus(error) {
    return Number(error?.status || error?.code) || 500;
}

async function generateWithRetry(ai, model, contents, config) {
    let lastError;

    // Initial attempt + 2 retries for temporary server errors.
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            return await ai.models.generateContent({
                model,
                contents,
                config
            });
        } catch (error) {
            lastError = error;
            const status = getErrorStatus(error);

            // Retry only temporary availability errors.
            if (![503, 504].includes(status) || attempt === 2) {
                throw error;
            }

            console.warn(
                `Gemini ${model} temporarily unavailable. Retry ${attempt + 1}/2...`
            );

            await sleep(1500 * (attempt + 1));
        }
    }

    throw lastError;
}

async function handleAIChat(req, res, sendJSON) {
    try {
        let body = "";
        const MAX_SIZE = 64 * 1024;

        for await (const chunk of req) {
            body += chunk;

            if (Buffer.byteLength(body) > MAX_SIZE) {
                sendJSON(res, 413, {
                    error: "Chat request is too large."
                });
                return;
            }
        }

        let data;

        try {
            data = JSON.parse(body);
        } catch {
            sendJSON(res, 400, {
                error: "Request must contain valid JSON."
            });
            return;
        }

        const { language, message, code, history } = data || {};

        if (!SUPPORTED_LANGUAGES.includes(language)) {
            sendJSON(res, 400, {
                error: "Please select a supported programming language."
            });
            return;
        }

        if (
            typeof message !== "string" ||
            !message.trim() ||
            message.length > 4000
        ) {
            sendJSON(res, 400, {
                error: "Enter a message (maximum 4000 characters)."
            });
            return;
        }

        if (
            code !== undefined &&
            (typeof code !== "string" || code.length > 12000)
        ) {
            sendJSON(res, 400, {
                error: "Code context is invalid or too large."
            });
            return;
        }

        if (!process.env.GEMINI_API_KEY) {
            sendJSON(res, 503, {
                error: "Gemini API key is not configured. Check your server .env file."
            });
            return;
        }

        const { GoogleGenAI } = await import("@google/genai");

        const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });

        const systemInstruction = `
You are CodeFlow AI Assistant, a programming assistant integrated into CodeFlow Compiler Studio.

The user's selected programming language is: ${language}.

You support these languages:
Assembly, C, C++, C#, Java, JavaScript, TypeScript, Python.

Your responsibilities:
- Generate correct, readable code.
- Debug code and explain errors.
- Fix user-provided code while preserving its intended behavior.
- Explain programming concepts step by step.
- Provide examples and best practices.
- Explain compiler-related concepts when asked.

Rules:
1. Prefer the selected language unless the user explicitly asks otherwise.
2. Never claim code was compiled or executed unless it actually was.
3. If the user provides code, inspect it carefully before suggesting changes.
4. Use Markdown code blocks with the correct language identifier.
5. Explain important corrections clearly.
6. If information is missing, state reasonable assumptions.
7. Stay focused on programming and CodeFlow assistance.
8. Do not pretend to be CodeFlow's deterministic compiler. You are its AI assistant.
`;

        const contents = [];

        if (Array.isArray(history)) {
            for (const item of history.slice(-8)) {
                if (
                    item &&
                    ["user", "model"].includes(item.role) &&
                    typeof item.text === "string" &&
                    item.text.trim()
                ) {
                    contents.push({
                        role: item.role,
                        parts: [{
                            text: item.text.slice(0, 6000)
                        }]
                    });
                }
            }
        }

        let prompt = message.trim();

        if (typeof code === "string" && code.trim()) {
            prompt += `\n\nUser's code context:\n\`\`\`${language.toLowerCase()}\n${code}\n\`\`\``;
        }

        contents.push({
            role: "user",
            parts: [{ text: prompt }]
        });

        const config = {
            systemInstruction,
            temperature: 0.4,
            maxOutputTokens: 4096
        };

        const primaryModel =
            process.env.GEMINI_MODEL || "gemini-2.5-flash";

        const fallbackModel =
            process.env.GEMINI_FALLBACK_MODEL;

        let response;

        try {
            response = await generateWithRetry(
                ai,
                primaryModel,
                contents,
                config
            );
        } catch (primaryError) {
            const status = getErrorStatus(primaryError);

            // Try fallback only when explicitly configured.
            if (
                [503, 504].includes(status) &&
                fallbackModel &&
                fallbackModel !== primaryModel
            ) {
                console.warn(
                    `Primary Gemini model unavailable. Trying fallback: ${fallbackModel}`
                );

                response = await generateWithRetry(
                    ai,
                    fallbackModel,
                    contents,
                    config
                );
            } else {
                throw primaryError;
            }
        }

        const reply = response.text;

        if (!reply || !reply.trim()) {
            sendJSON(res, 502, {
                error: "Gemini returned an empty response. Please try again."
            });
            return;
        }

        sendJSON(res, 200, {
            reply: reply.trim(),
            language
        });

    } catch (error) {
        console.error("CodeFlow AI error:", error);

        const status = getErrorStatus(error);

        if (status === 503 || status === 504) {
            sendJSON(res, 503, {
                error: "Gemini is temporarily experiencing high demand. Please try again shortly."
            });
            return;
        }

        if (status === 429) {
            sendJSON(res, 429, {
                error: "Gemini usage limit reached. Please wait and try again."
            });
            return;
        }

        if (status === 400 || status === 404) {
            sendJSON(res, status, {
                error: "Gemini rejected this request. Check the configured model name and API settings.",
                details: error.message
            });
            return;
        }

        sendJSON(res, 500, {
            error: "AI assistant could not process your request.",
            details: error.message
        });
    }
}

module.exports = { handleAIChat };
