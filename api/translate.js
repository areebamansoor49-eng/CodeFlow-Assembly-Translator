module.exports = (req, res) => {
    res.setHeader("Content-Type", "application/json");

    if (req.method !== "POST") {
        res.statusCode = 405;
        return res.end(JSON.stringify({ error: "Method not allowed." }));
    }

    res.statusCode = 501;
    res.end(JSON.stringify({
        error: "Assembly translation is not configured on Vercel yet.",
        details: "The current Assembly compiler is a Windows executable. It must be converted to WebAssembly or rebuilt for a compatible runtime."
    }));
};
