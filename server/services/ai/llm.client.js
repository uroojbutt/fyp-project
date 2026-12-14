const { OpenAI } = require("openai");

async function askLLM(messages, options = {}) {
  const client = new OpenAI({
    apiKey: process.env.LLM_API_KEY,
    baseURL: process.env.LLM_BASE_URL,
    timeout: 30000,
    maxRetries: 1,
  });
  const res = await client.chat.completions.create({
    model: process.env.LLM_MODEL,
    messages,
    ...options,
  });
  return res.choices[0].message.content;
}

module.exports = { askLLM };