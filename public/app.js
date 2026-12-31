const form = document.querySelector("#chat-form");
const input = document.querySelector("#message");
const messages = document.querySelector("#messages");
const statusText = document.querySelector("#status");
const hint = document.querySelector("#hint");

function addMessage(role, text) {
  const item = document.createElement("div");
  item.className = "message " + role;
  const label = document.createElement("b");
  label.textContent = role === "user" ? "YOU" : "JARVIS";
  const body = document.createElement("p");
  body.textContent = text;
  item.append(label, body);
  messages.append(item);
  messages.scrollTop = messages.scrollHeight;
}

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    statusText.textContent = data.ok ? "WORKER CONNECTED" : "OFFLINE";
  } catch {
    statusText.textContent = "NOT DEPLOYED";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  addMessage("user", message);
  input.value = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
    });
    const data = await response.json();
    addMessage("assistant", data.reply || data.error || "I couldn't process that request.");
    if ("speechSynthesis" in window && data.reply) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(data.reply));
    }
  } catch {
    addMessage("assistant", "I can't reach the JARVIS server right now.");
  }
});

document.querySelector("#clear").addEventListener("click", () => {
  messages.replaceChildren();
  addMessage("assistant", "Conversation cleared. Ready when you are.");
});

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = document.querySelector("#mic");
if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = "en-ZA";
  recognition.interimResults = false;
  recognition.onstart = () => { hint.textContent = "Listening..."; };
  recognition.onend = () => { hint.textContent = "Type a message or use the microphone."; };
  recognition.onresult = (event) => {
    input.value = event.results[0][0].transcript;
    form.requestSubmit();
  };
  recognition.onerror = () => { hint.textContent = "Microphone unavailable. Check browser permission."; };
  mic.addEventListener("click", () => recognition.start());
} else {
  mic.disabled = true;
  mic.title = "Speech recognition is not supported in this browser.";
}
checkHealth();
