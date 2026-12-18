const { Readable } = require("stream");
const { handleAIChat } = require("../server/ai-assistant");

module.exports = async (req, res) => {
    const sendJSON = (response, status, data) => {
        response.statusCode = status;
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify(data));
    };

    if (req.method !== "POST") {
        return sendJSON(res, 405, { error: "Method not allowed." });
    }

    try {
        const body = typeof req.body === "string"
            ? JSON.parse(req.body)
            : req.body;

        if (!body || typeof body !== "object") {
            return sendJSON(res, 400, { error: "Invalid JSON request." });
        }

        const requestStream = Readable.from([JSON.stringify(body)]);
        await handleAIChat(requestStream, res, sendJSON);
    } catch (error) {
        console.error("CodeFlow AI route error:", error);
        if (!res.writableEnded) {
            sendJSON(res, 500, { error: "AI assistant could not process your request." });
        }
    }
};
