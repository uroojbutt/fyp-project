const DOMAINS = {
  "data-science": ["data science", "data mining", "analytics"],
  "machine-learning": ["machine learning", "ml", "deep learning"],
  ai: ["artificial intelligence", "ai", "nlp", "computer vision"],
  web: ["web", "mern", "full stack"],
  mobile: ["mobile", "android", "flutter"],
  "cyber-security": ["security", "cyber"],
  databases: ["database", "databases"],
  networking: ["networking", "computer networks"],
};

// How close two domains are (1 = same, unlisted = 0)
const RELATED = {
  "data-science": { "machine-learning": 0.9, ai: 0.8 },
  "machine-learning": { "data-science": 0.9, ai: 0.9 },
  ai: { "machine-learning": 0.9, "data-science": 0.8 },
  databases: { "data-science": 0.6, web: 0.4 },
  networking: { "cyber-security": 0.7 },
  web: { mobile: 0.7 },
  mobile: { web: 0.7 },
  "cyber-security": { web: 0.3 },
};

const toDomains = (text = "") =>
  Object.keys(DOMAINS).filter((d) =>
    DOMAINS[d].some((word) => new RegExp(`\\b${word}\\b`, "i").test(text || ""))
  );

module.exports = { DOMAINS, RELATED, toDomains };