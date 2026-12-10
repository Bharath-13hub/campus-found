import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHtml } from '../utils.js';

const chatMessages = [
  {
    role: 'bot',
    text: 'Hi! I am CampusGuide AI. Ask me to search lost/found reports (e.g., "Any laptops found near the library?") or ask how private claims and verification work.'
  }
];

let isOpen = false;
let isSending = false;

export function renderChatbot() {
  const root = document.getElementById('chatbot-root');
  if (!root) return;

  const geminiBadge = state.config?.geminiConfigured
    ? '<span class="badge badge-found">Gemini AI</span>'
    : '<span class="badge badge-neutral">Search Assistant</span>';

  root.innerHTML = `
    <button
      type="button"
      class="btn btn-primary chatbot-fab"
      id="chatbot-toggle-btn"
      aria-expanded="${String(isOpen)}"
      aria-controls="chatbot-panel"
    >
      💬 ${isOpen ? 'Close Assistant' : 'Ask CampusGuide AI'}
    </button>

    <section
      id="chatbot-panel"
      class="chatbot-panel ${isOpen ? '' : 'hidden'}"
      aria-label="CampusGuide AI Assistant"
    >
      <div class="chatbot-header">
        <div>
          <strong style="display:block; font-size:0.95rem;">CampusGuide AI</strong>
          <span style="font-size:0.75rem; color:#cbd5e1;">Access-scoped campus assistant</span>
        </div>
        <div class="row-wrap">
          ${geminiBadge}
          <button type="button" class="btn btn-ghost btn-sm" id="chatbot-close-btn" style="color:#fff;" aria-label="Minimize chat">✕</button>
        </div>
      </div>

      <div class="chatbot-messages" id="chatbot-messages">
        ${chatMessages
          .map(
            (m) => `
            <div class="chat-msg ${m.role === 'user' ? 'user' : 'bot'}">${escapeHtml(m.text)}</div>
          `
          )
          .join('')}
        ${isSending ? `<div class="chat-msg bot">Thinking...</div>` : ''}
      </div>

      <form class="chatbot-input-row" id="chatbot-form">
        <label for="chatbot-input" class="sr-only">Ask CampusGuide AI</label>
        <input
          id="chatbot-input"
          type="text"
          class="form-control"
          placeholder="Ask about items or how claims work..."
          autocomplete="off"
          ${isSending ? 'disabled' : ''}
        />
        <button type="submit" class="btn btn-primary btn-sm" ${isSending ? 'disabled' : ''}>Send</button>
      </form>
    </section>
  `;

  const msgsEl = document.getElementById('chatbot-messages');
  if (msgsEl) msgsEl.scrollTop = msgsEl.scrollHeight;

  document.getElementById('chatbot-toggle-btn')?.addEventListener('click', () => {
    isOpen = !isOpen;
    renderChatbot();
    if (isOpen) document.getElementById('chatbot-input')?.focus();
  });

  document.getElementById('chatbot-close-btn')?.addEventListener('click', () => {
    isOpen = false;
    renderChatbot();
  });

  document.getElementById('chatbot-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('chatbot-input');
    const text = input?.value?.trim();
    if (!text || isSending) return;

    chatMessages.push({ role: 'user', text });
    isSending = true;
    renderChatbot();

    try {
      const res = await api.chat(text);
      chatMessages.push({ role: 'bot', text: res.reply });
    } catch (err) {
      chatMessages.push({ role: 'bot', text: err.message || 'Unable to answer right now.' });
    } finally {
      isSending = false;
      renderChatbot();
      document.getElementById('chatbot-input')?.focus();
    }
  });
}
