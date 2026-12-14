const { getChatReply } = require("../services/ai/chatService");

async function chat(req, res, next) {
    try {
        const { message, history } = req.body;

        if (typeof message !== "string" || !message.trim() || message.length > 1000) {
            return res.status(400).json({ message: "Message must be 1 to 1000 characters" });
        }
        const reply = await getChatReply(req.user.userId, message.trim(), history);
        res.json({ reply });
    } catch (err) {
        next(err);
    }
}

module.exports = { chat };