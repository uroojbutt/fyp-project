const { askLLM } = require("../ai/llm.client"); // use your client's filename

const SYSTEM_PROMPT = `You are the assistant in an FYP Management System.
Help students with FYP proposal ideas, proposal writing and viva preparation.
Keep answers short and practical. If a question is unrelated to FYP or studies, politely decline.
You cannot see the student's records yet, so never guess their status or deadlines.
The student builds with the MERN stack. Call AI APIs from Node; don't suggest a separate Python service unless asked.
Keep replies under 150 words, in plain text without markdown.`;

async function getChatReply(message, history = []) {
  const safeHistory = (Array.isArray(history) ? history : [])
    .filter((m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string")
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  return askLLM(
    [
      { role: "system", content: SYSTEM_PROMPT },
      ...safeHistory,
      { role: "user", content: message },
    ],
    { max_tokens: 2000 }
  );
}

module.exports = { getChatReply };