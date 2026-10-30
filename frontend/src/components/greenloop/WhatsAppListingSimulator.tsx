import { useState } from 'react';
import { api } from '@/lib/api';
import { Link } from 'react-router';

interface ChatMessage {
  id: string;
  sender: 'contractor' | 'greenloop_bot';
  text: string;
  timestamp: string;
  listingId?: string;
}

export default function WhatsAppListingSimulator() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'greenloop_bot',
      text: `👋 *Namaste! Main GreenLoop ka AI Listing Bot hoon.*

Construction demolition site pe jo bhi sariya, concrete aggregate, purani eent (bricks), ya scrap pada hai—bas ek photo ya message bhejo (e.g. _"15t rebar at Okhla"_).

Main automatically live Mandi rate check karke listing bana doonga!`,
      timestamp: 'Just now',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isBusy) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'contractor',
      text,
      timestamp: 'Just now',
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsBusy(true);

    try {
      const res = await api<{ replyText: string; createdListing?: { id: string } }>('/whatsapp/webhook', 'POST', {
        from: '+918178588055',
        body: text,
      });

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'greenloop_bot',
        text: res.replyText || 'Received your update.',
        timestamp: 'Just now',
        listingId: res.createdListing?.id,
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          sender: 'greenloop_bot',
          text: '⚠ Connection timeout. Please retry.',
          timestamp: 'Just now',
        },
      ]);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-50/50 via-white to-slate-50/70 p-4 sm:p-6 shadow-xl dark:border-emerald-600/30 dark:from-slate-900 dark:via-[#132219] dark:to-slate-950">
      
      {/* Top Banner Explaining WhatsApp Reality */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-emerald-200/80 dark:border-emerald-900/60">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-[#25D366] text-white font-bold text-xs shadow-xs">
              WA
            </span>
            <h3 className="font-archivo text-base font-bold text-slate-900 dark:text-white">
              List Salvaged Material via WhatsApp Bot (Zero Web Forms)
            </h3>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              Live Bot Active
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            Contractors don't fill web forms in dusty demolition basements. They send 1 WhatsApp message or photo to GreenLoop's number: <strong className="font-mono text-emerald-700 dark:text-emerald-400">+1 (737) 250-8034</strong>.
          </p>
        </div>

        {/* Real Phone Link */}
        <a
          href="https://wa.me/17372508034?text=15t%20rebar%20at%20Okhla"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#20ba5a] text-white px-3.5 py-2 text-xs font-bold shadow-xs transition shrink-0"
        >
          <span>💬 Text +1 (737) 250-8034 on Real WhatsApp</span>
        </a>
      </div>

      {/* Embedded Smartphone WhatsApp Chat View */}
      <div className="mt-4 mx-auto max-w-2xl rounded-2xl border-2 border-emerald-600/60 overflow-hidden shadow-2xl bg-[#efeae2] dark:bg-[#0c1317]">
        
        {/* WhatsApp App Header */}
        <div className="flex items-center justify-between bg-[#075e54] px-4 py-3 text-white shadow-xs dark:bg-[#1f2c34]">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-full bg-emerald-800 text-xs font-bold text-white shadow-xs">
              GL
            </div>
            <div>
              <p className="text-xs font-bold">GreenLoop AI Listing Bot</p>
              <p className="text-[10px] text-emerald-200">Verified Business Account • Online 24/7</p>
            </div>
          </div>
          <span className="text-[10px] font-mono rounded bg-emerald-700/60 px-2 py-0.5 text-white">
            Twilio Connected
          </span>
        </div>

        {/* Message Bubble Feed */}
        <div className="max-h-[380px] min-h-[260px] space-y-3 overflow-y-auto p-4 text-xs">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.sender === 'contractor' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl p-3 shadow-xs ${
                  m.sender === 'contractor'
                    ? 'bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-white rounded-tr-none'
                    : 'bg-white text-slate-900 dark:bg-[#202c33] dark:text-white rounded-tl-none'
                }`}
              >
                <p className="whitespace-pre-line leading-relaxed font-sans">{m.text}</p>
                <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                  <span>{m.timestamp}</span>
                  {m.sender === 'greenloop_bot' && <span className="text-blue-500 font-bold">✓✓</span>}
                </div>

                {m.listingId && (
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <Link
                      to={`/app/materials/${m.listingId}`}
                      className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline dark:text-emerald-300"
                    >
                      <span>📦 Open Material on Marketplace</span>
                      <span>→</span>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          ))}
          {isBusy && (
            <div className="flex items-center gap-2 text-xs text-slate-500 italic">
              <span className="size-2 rounded-full bg-emerald-600 animate-ping" />
              <span>GreenLoop AI is typing…</span>
            </div>
          )}
        </div>

        {/* Quick Simulation Chips */}
        <div className="border-t border-slate-200 bg-white/90 p-2.5 dark:border-slate-800 dark:bg-slate-900/90">
          <p className="text-[10px] font-semibold text-slate-500 mb-1 px-1">
            Tap a message to simulate contractor WhatsApp interaction:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[
              '15t rebar at Okhla',
              '25t concrete aggregate at Noida',
              '1',
              '2',
              'OK',
              'Bhai steel scrap ka rate kya hai?',
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleSendMessage(chip)}
                disabled={isBusy}
                className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 transition"
              >
                "{chip}"
              </button>
            ))}
          </div>
        </div>

        {/* Message Input Box */}
        <div className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#202c33]">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder="Type WhatsApp message as contractor (e.g. 15t rebar at Okhla)..."
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={isBusy || !inputText.trim()}
            className="flex size-10 items-center justify-center rounded-xl bg-[#00a884] text-white hover:bg-[#008f6f] transition font-bold disabled:opacity-50"
          >
            ➤
          </button>
        </div>

      </div>
    </div>
  );
}

