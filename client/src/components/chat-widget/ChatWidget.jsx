import { useEffect, useState } from "react";
import { FaTimes, FaExpand, FaCompress, FaPaperPlane } from "react-icons/fa";
import { HiSparkles } from "react-icons/hi2";

const API_URL = "http://localhost:5000/api/ai/chat";

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  // panel khulne par page ko sikurta hai
  useEffect(() => {
    const isDesktop = window.innerWidth >= 768;
    document.body.style.transition = "padding-right 0.3s";
    document.body.style.paddingRight = open && isDesktop ? (maximized ? "50vw" : "360px") : "0px";
    return () => {
      document.body.style.paddingRight = "0px";
    };
  }, [open, maximized]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;

    const history = messages.filter((m) => !m.error);
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({ message: text, history }),
      });
      if (!res.ok) {
        throw new Error(res.status === 429 ? "You have reached the limit. Try again later." : "Something went wrong.");
      }
      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", content: err.message, error: true }]);
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Open chat"
        className="fixed bottom-5 right-5 z-50 rounded-full bg-gradient-to-br from-blue-600 to-violet-600 p-4 text-white shadow-lg transition hover:scale-110 cursor-pointer"
      >
        <HiSparkles size={26} />
      </button>
    );
  }

  return (
    <aside
      className={`fixed right-0 top-0 z-50 flex h-screen w-full flex-col border-l border-gray-200 bg-white text-gray-800 shadow-lg ${
        maximized ? "md:w-[50vw]" : "md:w-[360px]"
      }`}
    >
      <div className="flex items-center justify-between bg-gradient-to-r from-blue-600 to-violet-600 p-4 text-white">
        <span className="flex items-center gap-2 font-semibold">
          <HiSparkles size={20} /> FYP Assistant
        </span>
        <div className="flex gap-4">
          <button onClick={() => setMaximized(!maximized)} aria-label="Resize chat" className="hidden md:block cursor-pointer">
            {maximized ? <FaCompress /> : <FaExpand />}
          </button>
          <button onClick={() => setOpen(false)} aria-label="Close chat" className="cursor-pointer">
            <FaTimes />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
        {messages.length === 0 && (
          <p className="text-gray-500">Ask me for proposal ideas or your next deadline.</p>
        )}
        {messages.map((m, i) => (
          <p
            key={i}
            className={`whitespace-pre-wrap rounded-2xl p-3 ${
              m.role === "user" ? "ml-8 bg-blue-600 text-white" : "mr-8 bg-gray-100"
            }`}
          >
            {m.content}
          </p>
        ))}
        {loading && <p className="text-gray-400">Typing...</p>}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-gray-300 bg-gray-100 p-3">
  <input
    value={input}
    onChange={(e) => setInput(e.target.value)}
    onKeyDown={(e) => e.key === "Enter" && send()}
    maxLength={1000}
    placeholder="Type your question..."
    className="min-w-0 flex-1 rounded-full border-2 border-blue-500 bg-white px-4 py-3 text-base text-gray-900 shadow-sm outline-none placeholder:text-gray-500 focus:ring-4 focus:ring-blue-200"
  />
  <button
    onClick={send}
    disabled={loading || !input.trim()}
    aria-label="Send"
    className="shrink-0 rounded-full bg-blue-600 p-4 text-white disabled:bg-gray-400 cursor-pointer"
  >
    <FaPaperPlane />
  </button>
</div>
    </aside>
  );
}