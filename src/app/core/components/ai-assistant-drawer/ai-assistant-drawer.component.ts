import {
  Component,
  ElementRef,
  ViewChild,
  inject,
  signal,
  afterNextRender,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { AiEmployeeAssistantService } from '../../services/ai-employee-assistant.service';

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  html?: SafeHtml;
  timestamp: string;
}

@Component({
  selector: 'app-ai-assistant-drawer',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Floating AI Trigger Button -->
    <button
      (click)="toggleDrawer()"
      class="fixed bottom-6 right-6 z-50 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-3.5 rounded-full shadow-2xl hover:scale-105 hover:shadow-indigo-500/20 active:scale-95 transition-all flex items-center gap-2.5 border border-slate-700/80 group focus:outline-none"
      title="Open AI HR Assistant"
    >
      <div class="relative w-8 h-8 rounded-full bg-gradient-to-tr from-primary-500 via-indigo-500 to-purple-500 flex items-center justify-center text-white text-base shadow-md font-bold">
        <span>✨</span>
        <span class="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 border-2 border-slate-900 rounded-full animate-ping"></span>
        <span class="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 border-2 border-slate-900 rounded-full"></span>
      </div>
      <div class="text-left hidden sm:block pr-1.5">
        <div class="text-xs font-bold tracking-wide text-slate-100 group-hover:text-white leading-tight">
          AI HR Assistant
        </div>
        <div class="text-[10px] text-emerald-400 font-medium">ChatGPT Powered</div>
      </div>
    </button>

    <!-- Slide-over AI Assistant Drawer Modal -->
    @if (isOpen()) {
      <div class="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-50 flex justify-end animate-fadeIn">
        <div
          class="bg-white h-full shadow-2xl flex flex-col border-l border-slate-200 overflow-hidden transition-all duration-300 w-full"
          [ngClass]="isExpanded() ? 'max-w-2xl' : 'max-w-md'"
        >
          <!-- Header -->
          <header class="px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white flex items-center justify-between shrink-0 shadow-sm">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-primary-500 via-indigo-500 to-purple-500 flex items-center justify-center text-white text-lg font-bold shadow-md ring-1 ring-white/20">
                ✨
              </div>
              <div>
                <div class="flex items-center gap-2">
                  <h2 class="font-bold text-sm sm:text-base text-white tracking-wide">AI HR Assistant</h2>
                  <span class="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Live
                  </span>
                </div>
                <p class="text-xs text-slate-400">Leaves, Attendance, Payslips & Letter Drafting</p>
              </div>
            </div>

            <div class="flex items-center gap-1">
              <!-- New Chat / Clear -->
              <button
                (click)="clearChat()"
                class="p-2 hover:bg-slate-800/80 rounded-lg text-slate-400 hover:text-white transition-colors"
                title="Start New Chat"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                  <path d="M8 16H3v5" />
                </svg>
              </button>

              <!-- Expand / Shrink Width -->
              <button
                (click)="toggleExpand()"
                class="hidden sm:inline-flex p-2 hover:bg-slate-800/80 rounded-lg text-slate-400 hover:text-white transition-colors"
                [title]="isExpanded() ? 'Standard view' : 'Wide view'"
              >
                @if (isExpanded()) {
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="4 14 10 14 10 20" />
                    <polyline points="20 10 14 10 14 4" />
                    <line x1="14" y1="10" x2="21" y2="3" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                } @else {
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="15 3 21 3 21 9" />
                    <polyline points="9 21 3 21 3 15" />
                    <line x1="21" y1="3" x2="14" y2="10" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                }
              </button>

              <!-- Close Drawer -->
              <button
                (click)="toggleDrawer()"
                class="p-2 hover:bg-slate-800/80 rounded-lg text-slate-400 hover:text-white transition-colors"
                title="Close"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>
          </header>

          <!-- Suggested Quick Prompts Carousel -->
          <div class="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
            <span class="text-[11px] font-semibold text-slate-500 whitespace-nowrap flex items-center gap-1">
              <span>💡</span> Prompts:
            </span>
            @for (item of suggestedPrompts; track item.label) {
              <button
                (click)="sendQuickPrompt(item.prompt)"
                class="px-3 py-1 text-xs font-medium bg-white text-slate-700 hover:bg-primary-50 hover:text-primary-700 hover:border-primary-300 rounded-full border border-slate-200/80 transition-all whitespace-nowrap shadow-2xs active:scale-95 flex items-center gap-1"
              >
                <span>{{ item.icon }}</span>
                <span>{{ item.label }}</span>
              </button>
            }
          </div>

          <!-- Chat Conversation Body -->
          <div #chatContainer class="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4 bg-slate-50/60">
            @for (msg of messages(); track msg.id) {
              <div
                class="flex flex-col gap-1.5 transition-all"
                [ngClass]="msg.sender === 'user' ? 'items-end' : 'items-start'"
              >
                <!-- Sender label & avatar -->
                <div class="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-slate-400">
                  @if (msg.sender === 'ai') {
                    <span class="w-4 h-4 rounded-full bg-gradient-to-tr from-primary-600 to-indigo-600 text-[10px] text-white flex items-center justify-center">✨</span>
                    <span class="text-slate-600">AI Assistant</span>
                  } @else {
                    <span class="text-slate-500">You</span>
                  }
                  <span class="text-slate-400 font-normal">· {{ msg.timestamp }}</span>
                </div>

                <!-- Message bubble -->
                <div
                  class="relative group max-w-[92%] rounded-2xl p-4 text-[13px] leading-relaxed shadow-xs"
                  [ngClass]="
                    msg.sender === 'user'
                      ? 'bg-gradient-to-r from-primary-600 to-indigo-600 text-white rounded-tr-xs'
                      : 'bg-white text-slate-800 border border-slate-200/80 rounded-tl-xs shadow-slate-200/50'
                  "
                >
                  @if (msg.sender === 'user') {
                    <p class="whitespace-pre-wrap">{{ msg.text }}</p>
                  } @else {
                    <div class="chat-markdown-body" [innerHTML]="msg.html"></div>
                  }

                  <!-- Copy Button on Message -->
                  @if (msg.sender === 'ai') {
                    <button
                      (click)="copyToClipboard(msg.text)"
                      class="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 text-[11px] flex items-center gap-1 shadow-xs"
                      title="Copy response"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                      </svg>
                      <span>Copy</span>
                    </button>
                  }
                </div>
              </div>
            }

            <!-- Typing indicator -->
            @if (loading()) {
              <div class="flex items-start gap-2.5 text-slate-500 text-xs py-2">
                <div class="w-8 h-8 rounded-xl bg-gradient-to-tr from-primary-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-sm">
                  ✨
                </div>
                <div class="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-medium text-slate-600">AI is thinking...</span>
                    <div class="flex items-center gap-1">
                      <div class="w-2 h-2 bg-primary-600 rounded-full animate-bounce"></div>
                      <div class="w-2 h-2 bg-indigo-600 rounded-full animate-bounce [animation-delay:0.2s]"></div>
                      <div class="w-2 h-2 bg-purple-600 rounded-full animate-bounce [animation-delay:0.4s]"></div>
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Input Footer (ChatGPT-style multi-line box) -->
          <footer class="p-3.5 bg-white border-t border-slate-200 shrink-0">
            <form (submit)="sendMessage($event)" class="relative flex flex-col gap-2">
              <div class="relative flex items-end gap-2 bg-slate-50 border border-slate-300 rounded-2xl p-1.5 focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/20 transition-all shadow-inner">
                <textarea
                  #queryInput
                  [(ngModel)]="userQuery"
                  name="userQuery"
                  (keydown)="onKeyDown($event)"
                  rows="2"
                  placeholder="Ask anything... (e.g., 'Sick leave application draft kar do', 'Meri attendance status', 'PF deduction rules')"
                  class="flex-1 bg-transparent text-slate-800 placeholder:text-slate-400 text-xs sm:text-sm px-3 py-2 resize-none focus:outline-none min-h-[44px] max-h-32"
                ></textarea>
                <button
                  type="submit"
                  [disabled]="!userQuery.trim() || loading()"
                  class="bg-gradient-to-r from-primary-600 to-indigo-600 text-white p-2.5 rounded-xl hover:from-primary-700 hover:to-indigo-700 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-md shrink-0 flex items-center justify-center"
                  title="Send (Enter)"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </button>
              </div>
              <div class="flex items-center justify-between px-2 text-[10px] text-slate-400">
                <span>Press <strong>Enter</strong> to send, <strong>Shift + Enter</strong> for new line</span>
                <span>ChatGPT-Grade HR Intelligence</span>
              </div>
            </form>
          </footer>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .no-scrollbar::-webkit-scrollbar {
        display: none;
      }
      .no-scrollbar {
        -ms-overflow-style: none;
        scrollbar-width: none;
      }

      /* Markdown styling inside chat bubbles */
      :host ::ng-deep .chat-markdown-body h4 {
        font-weight: 700;
        font-size: 0.875rem;
        margin-top: 0.75rem;
        margin-bottom: 0.25rem;
        color: #0f172a;
      }
      :host ::ng-deep .chat-markdown-body p {
        margin-bottom: 0.5rem;
        line-height: 1.6;
      }
      :host ::ng-deep .chat-markdown-body strong {
        font-weight: 600;
        color: #0f172a;
      }
      :host ::ng-deep .chat-markdown-body em {
        font-style: italic;
        color: #475569;
      }
      :host ::ng-deep .chat-markdown-body ul {
        list-style-type: disc;
        padding-left: 1.25rem;
        margin-top: 0.25rem;
        margin-bottom: 0.5rem;
      }
      :host ::ng-deep .chat-markdown-body ol {
        list-style-type: decimal;
        padding-left: 1.25rem;
        margin-top: 0.25rem;
        margin-bottom: 0.5rem;
      }
      :host ::ng-deep .chat-markdown-body li {
        margin-bottom: 0.25rem;
      }
      :host ::ng-deep .chat-markdown-body code {
        font-family: monospace;
        font-size: 0.75rem;
        padding: 0.125rem 0.375rem;
        background-color: #f1f5f9;
        border: 1px solid #e2e8f0;
        border-radius: 0.25rem;
        color: #0284c7;
      }
      :host ::ng-deep .chat-markdown-body .code-block-wrapper {
        position: relative;
        margin: 0.75rem 0;
        border-radius: 0.75rem;
        background-color: #0f172a;
        color: #f8fafc;
        border: 1px solid #334155;
        overflow: hidden;
      }
      :host ::ng-deep .chat-markdown-body .code-block-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.375rem 0.75rem;
        background-color: #1e293b;
        border-bottom: 1px solid #334155;
        font-size: 0.6875rem;
        color: #94a3b8;
      }
      :host ::ng-deep .chat-markdown-body .code-block-content {
        padding: 0.75rem;
        font-family: monospace;
        font-size: 0.75rem;
        line-height: 1.5;
        white-space: pre-wrap;
        word-break: break-word;
        color: #f1f5f9;
        overflow-x: auto;
      }
      :host ::ng-deep .chat-markdown-body .copy-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.125rem 0.5rem;
        border-radius: 0.25rem;
        background-color: #334155;
        color: #e2e8f0;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      :host ::ng-deep .chat-markdown-body .copy-btn:hover {
        background-color: #475569;
        color: #ffffff;
      }
    `,
  ],
})
export class AiAssistantDrawerComponent {
  private aiAssistant = inject(AiEmployeeAssistantService);
  private sanitizer = inject(DomSanitizer);

  @ViewChild('chatContainer') private chatContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('queryInput') private queryInput?: ElementRef<HTMLTextAreaElement>;

  isOpen = signal(false);
  isExpanded = signal(false);
  loading = signal(false);
  userQuery = '';

  suggestedPrompts = [
    { icon: '✍️', label: 'Sick Leave Email', prompt: 'Bhai tabiyat kharab hai, ek professional sick leave application draft kar do manager ke liye' },
    { icon: '🕒', label: 'Aaj ki Attendance', prompt: 'Meri aaj ki attendance status aur punch timings kya hain?' },
    { icon: '🌴', label: 'Leave Balance & Rules', prompt: 'Mera remaining leave balance kitna hai aur leave apply kaise karein?' },
    { icon: '💰', label: 'Salary Slip & PF Guide', prompt: 'Latest salary slip download kaise karein aur PF deduction kaise calculate hoti hai?' },
    { icon: '🚪', label: 'Resignation Letter', prompt: 'Ek professional resignation letter draft karo notice period ke sath' },
    { icon: '🏢', label: 'Late Punch Explanation', prompt: 'Traffic delay ki vajah se late arrival intimation email draft kar do' },
    { icon: '🖥️', label: 'Kiosk & Face ID Help', prompt: 'Kiosk terminal par face scan ya PIN se attendance punch kaise karein?' },
    { icon: '📋', label: 'Office Policies', prompt: 'Company ke shift timings, grace period, probation aur half day rules kya hain?' },
  ];

  initialGreeting =
    'Namaste! 🙏 Main aapka dedicated **AI HR Assistant** hoon.\n\n' +
    'Main bilkul ChatGPT ki tarah HR, workplace queries, aur email drafting me aapki madad kar sakta hoon:\n\n' +
    '• ✍️ **Formal Applications**: Sick leave, casual leave, resignation letter, ya late arrival explanation draft karwana\n' +
    '• 🕒 **Live Haaziri & Timings**: Check-in/out punch timings, kiosk PIN help, missed punch regularization\n' +
    '• 🌴 **Leaves & Balances**: CL, SL, EL entitlements aur leave application workflow\n' +
    '• 💰 **Salary & Compensation**: Payslip download, PF, ESIC deductions, aur tax guidance\n' +
    '• 📋 **Company Rules**: Shift timings, grace period, notice period aur POSH policy\n\n' +
    'Aap Hindi, Hinglish, ya English me bina jhijhak pooch sakte hain!';

  messages = signal<ChatMessage[]>([
    {
      id: '1',
      sender: 'ai',
      text: this.initialGreeting,
      html: this.formatMarkdown(this.initialGreeting),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  constructor() {
    // Setup global clipboard copy listener for dynamically rendered markdown copy buttons
    if (typeof window !== 'undefined') {
      (window as any).__copyAiDraft = (encodedText: string, btnElement: HTMLElement) => {
        try {
          const text = decodeURIComponent(encodedText);
          navigator.clipboard.writeText(text).then(() => {
            const original = btnElement.innerHTML;
            btnElement.innerHTML = '✅ Copied!';
            setTimeout(() => {
              btnElement.innerHTML = original;
            }, 2000);
          });
        } catch (_) {}
      };
    }
  }

  toggleDrawer() {
    this.isOpen.set(!this.isOpen());
    if (this.isOpen()) {
      setTimeout(() => {
        this.scrollToBottom();
        this.queryInput?.nativeElement?.focus();
      }, 150);
    }
  }

  toggleExpand() {
    this.isExpanded.set(!this.isExpanded());
  }

  clearChat() {
    this.messages.set([
      {
        id: Date.now().toString(),
        sender: 'ai',
        text: this.initialGreeting,
        html: this.formatMarkdown(this.initialGreeting),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }

  sendQuickPrompt(prompt: string) {
    this.userQuery = prompt;
    this.sendMessage();
  }

  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  sendMessage(event?: Event) {
    if (event) event.preventDefault();
    const query = this.userQuery.trim();
    if (!query || this.loading()) return;

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Append user message
    this.messages.update((msgs) => [
      ...msgs,
      {
        id: Date.now().toString(),
        sender: 'user',
        text: query,
        timestamp: time,
      },
    ]);

    this.userQuery = '';
    this.loading.set(true);
    setTimeout(() => this.scrollToBottom(), 50);

    // Prepare history turns for conversational context
    const historyPayload = this.messages()
      .slice(-6)
      .map((m) => ({ sender: m.sender, text: m.text }));

    this.aiAssistant.queryAiAssistant(query, historyPayload).subscribe({
      next: (res) => {
        const replyText = res.data.reply;
        this.messages.update((msgs) => [
          ...msgs,
          {
            id: (Date.now() + 1).toString(),
            sender: 'ai',
            text: replyText,
            html: this.formatMarkdown(replyText),
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        this.loading.set(false);
        setTimeout(() => this.scrollToBottom(), 50);
      },
      error: () => {
        const errText =
          'Namaste! Main aapki HR queries me poori madad karne ke liye tayyar hoon.\n\n' +
          'Aap mujhse leaves, attendance status, payslips, ya email drafting ke baare me pooch sakte hain!';
        this.messages.update((msgs) => [
          ...msgs,
          {
            id: (Date.now() + 1).toString(),
            sender: 'ai',
            text: errText,
            html: this.formatMarkdown(errText),
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        this.loading.set(false);
        setTimeout(() => this.scrollToBottom(), 50);
      },
    });
  }

  copyToClipboard(text: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
  }

  private scrollToBottom() {
    if (this.chatContainer?.nativeElement) {
      const el = this.chatContainer.nativeElement;
      el.scrollTop = el.scrollHeight;
    }
  }

  private formatMarkdown(raw: string): SafeHtml {
    if (!raw) return this.sanitizer.bypassSecurityTrustHtml('');

    // 1. Process code blocks with copy button
    let formatted = raw.replace(/```(?:text|email|letter)?\n([\s\S]*?)```/g, (_, code) => {
      const trimmed = code.trim();
      const encoded = encodeURIComponent(trimmed);
      return `<div class="code-block-wrapper">
        <div class="code-block-header">
          <span>📋 Template / Letter Draft</span>
          <button type="button" class="copy-btn" onclick="window.__copyAiDraft('${encoded}', this)">
            <span>📋 Copy Draft</span>
          </button>
        </div>
        <pre class="code-block-content">${this.escapeHtml(trimmed)}</pre>
      </div>`;
    });

    // 2. Bold text **text**
    formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    // 3. Italic *text*
    formatted = formatted.replace(/\*(.*?)\*/g, '<em>$1</em>');

    // 4. Inline code `text`
    formatted = formatted.replace(/`([^`]+)`/g, '<code>$1</code>');

    // 5. Line-by-line formatting for headers, bullets, numbers
    const lines = formatted.split('\n');
    const processedLines: string[] = [];
    let inList = false;

    for (const line of lines) {
      const trimmed = line.trim();

      if (trimmed.startsWith('### ')) {
        if (inList) {
          processedLines.push('</ul>');
          inList = false;
        }
        processedLines.push(`<h4>${trimmed.substring(4)}</h4>`);
      } else if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        if (!inList) {
          processedLines.push('<ul>');
          inList = true;
        }
        processedLines.push(`<li>${trimmed.substring(2)}</li>`);
      } else {
        if (inList) {
          processedLines.push('</ul>');
          inList = false;
        }
        if (trimmed === '') {
          processedLines.push('<div class="h-2"></div>');
        } else if (!trimmed.startsWith('<div') && !trimmed.startsWith('</div')) {
          processedLines.push(`<p>${line}</p>`);
        } else {
          processedLines.push(line);
        }
      }
    }

    if (inList) {
      processedLines.push('</ul>');
    }

    return this.sanitizer.bypassSecurityTrustHtml(processedLines.join('\n'));
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
