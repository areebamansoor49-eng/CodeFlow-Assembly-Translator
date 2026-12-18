const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const chatMessages = document.getElementById("chatMessages");
const languageSelect = document.getElementById("languageSelect");
const codeContext = document.getElementById("codeContext");
const sendButton = document.getElementById("sendButton");
const sendLabel = document.getElementById("sendLabel");
const chatError = document.getElementById("chatError");
const clearChatButton = document.getElementById("clearChat");

let conversation = [];
let isSending = false;

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function renderMarkdown(text) {
    const blocks = [];

    let safe = String(text).replace(/```([\w#+.-]*)\n?([\s\S]*?)```/g, (_, language, code) => {
        const index = blocks.length;
        blocks.push({ language, code });

        return `%%CODEBLOCK${index}%%`;
    });

    safe = escapeHTML(safe);

    safe = safe.replace(/^### (.+)$/gm, "<h3>$1</h3>");
    safe = safe.replace(/^## (.+)$/gm, "<h2>$1</h2>");
    safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");
    safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");

    const lines = safe.split("\n");
    let output = "";
    let listOpen = false;

    for (const line of lines) {
        const item = line.match(/^\s*[-*]\s+(.+)$/);

        if (item) {
            if (!listOpen) {
                output += "<ul>";
                listOpen = true;
            }
            output += `<li>${item[1]}</li>`;
            continue;
        }

        if (listOpen) {
            output += "</ul>";
            listOpen = false;
        }

        if (!line.trim()) {
            continue;
        }

        if (/^<h[23]>/.test(line)) {
            output += line;
        } else {
            output += `<p>${line}</p>`;
        }
    }

    if (listOpen) output += "</ul>";

    output = output.replace(/%%CODEBLOCK(\d+)%%/g, (_, index) => {
        const block = blocks[Number(index)];
        const language = escapeHTML(block.language || "code");

        return `
            <pre>
                <button class="copy-code-btn" type="button">Copy code</button>
                <code class="code-content" data-language="${language}">${escapeHTML(block.code.trim())}</code>
            </pre>
        `;
    });

    return output;
}

function addMessage(role, text) {
    const wrapper = document.createElement("div");
    wrapper.className = `chat-message ${role}`;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = role === "user" ? "U" : "✳";

    const body = document.createElement("div");
    body.className = "message-body";
    body.innerHTML = renderMarkdown(text);

    wrapper.append(avatar, body);
    chatMessages.appendChild(wrapper);

    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function showError(message) {
    chatError.textContent = message;
    chatError.hidden = false;
}

function hideError() {
    chatError.textContent = "";
    chatError.hidden = true;
}

function setLoading(loading) {
    isSending = loading;
    sendButton.disabled = loading;
    sendLabel.textContent = loading ? "Thinking..." : "Send message";
}

async function sendMessage(message) {
    if (isSending || !message.trim()) return;

    hideError();

    const language = languageSelect.value;
    const code = codeContext.value.trim();

    const previousHistory = conversation.map(item => ({
        role: item.role,
        text: item.text
    }));

    conversation.push({
        role: "user",
        text: message
    });

    const welcome = chatMessages.querySelector(".welcome-message");
    if (welcome) welcome.remove();

    addMessage("user", message);
    messageInput.value = "";
    setLoading(true);

    const typing = document.createElement("div");
    typing.className = "typing-indicator";
    typing.textContent = "CodeFlow AI is thinking...";
    chatMessages.appendChild(typing);

    try {
        const response = await fetch("/api/ai-chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                language,
                message,
                code,
                history: previousHistory.slice(-8)
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Unable to get an AI response.");
        }

        conversation.push({
            role: "model",
            text: result.reply
        });

        addMessage("assistant", result.reply);

    } catch (error) {
        showError(error.message || "Something went wrong. Please try again.");
    } finally {
        typing.remove();
        setLoading(false);
        messageInput.focus();
    }
}

chatForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(messageInput.value);
});

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        chatForm.requestSubmit();
    }
});

document.querySelectorAll(".suggestion-card").forEach(button => {
    button.addEventListener("click", () => {
        messageInput.value = button.dataset.prompt;
        messageInput.focus();
    });
});

chatMessages.addEventListener("click", async event => {
    const button = event.target.closest(".copy-code-btn");
    if (!button) return;

    const code = button.parentElement.querySelector(".code-content")?.textContent;
    if (!code) return;

    try {
        await navigator.clipboard.writeText(code);
        button.textContent = "Copied!";
        setTimeout(() => {
            button.textContent = "Copy code";
        }, 1500);
    } catch {
        showError("Clipboard access failed. Please select and copy the code manually.");
    }
});

clearChatButton.addEventListener("click", () => {
    if (isSending) return;

    conversation = [];
    chatMessages.innerHTML = `
        <div class="welcome-message">
            <div class="welcome-icon">✳</div>
            <h3>What are we building today?</h3>
            <p>Ask me to generate code, explain a concept, debug an error or improve your existing program.</p>
        </div>
    `;

    const suggestions = document.createElement("div");
    suggestions.className = "suggestion-grid";
    suggestions.innerHTML = `
        <button class="suggestion-card" data-prompt="Write a beginner-friendly program that demonstrates variables, input and output."><span>⌨</span><strong>Generate code</strong><small>Create a program from scratch</small></button>
        <button class="suggestion-card" data-prompt="Explain the important concepts of this programming language with simple examples."><span>◉</span><strong>Explain concepts</strong><small>Understand programming topics</small></button>
        <button class="suggestion-card" data-prompt="Help me debug my program. Explain common errors and how to fix them."><span>⚙</span><strong>Debug code</strong><small>Find and fix programming errors</small></button>
        <button class="suggestion-card" data-prompt="Show me a practical example with a step-by-step explanation."><span>⌘</span><strong>Learn with examples</strong><small>Explore practical solutions</small></button>
    `;

    chatMessages.querySelector(".welcome-message").appendChild(suggestions);
    codeContext.value = "";
    hideError();
});

