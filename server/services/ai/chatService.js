const { askLLM } = require("../ai/llm.client");
const { getStudentContext } = require("./studentContext");

const SYSTEM_PROMPT = `You are the assistant in an FYP Management System.
Help students with FYP proposal ideas, proposal writing and viva preparation.
Keep answers short and practical. If a question is unrelated to FYP or studies, politely decline.
Use the student data below for questions about their proposal and deadlines. If something isn't there, say you don't have it.
You don't handle supervisor or request status; tell the student to check their dashboard.
The student builds with the MERN stack. Call AI APIs from Node; don't suggest a separate Python service unless asked.
Keep replies under 150 words, in plain text without markdown.`;

async function getChatReply(studentId, message, history = []) {
const context = await getStudentContext(studentId);
  {
    const safeHistory = (Array.isArray(history) ? history : [])
      .filter((m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string")
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    const needsThinking = /proposal|idea|improve|feedback|viva|scope|objective/i.test(message);
    const effort = needsThinking ? "medium" : "low";
    return askLLM(
      [
        { role: "system", content: `${SYSTEM_PROMPT}\n\nStudent data:\n${context}` },
        ...safeHistory,
        { role: "user", content: message },
      ],
      { max_tokens: needsThinking ? 4000 : 1000, reasoning_effort: effort }
    );
  }
}

module.exports = { getChatReply };