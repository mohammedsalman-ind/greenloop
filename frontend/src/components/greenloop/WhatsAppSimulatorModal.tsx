import { useState } from 'react';
import { api } from '@/lib/api';
import {
  type WhatsAppDispatchPayload,
  formatDriverWhatsAppMessage,
  generateFreeWhatsAppLink,
  generateDriverBotResponse,
  type WhatsAppSimulatedMessage,
} from '@shared/domain/whatsappDispatch';

interface WhatsAppSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: WhatsAppDispatchPayload;
}

export default function WhatsAppSimulatorModal({
  isOpen,
  onClose,
  payload,
}: WhatsAppSimulatorModalProps) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [inputMessage, setInputMessage] = useState('');
  const [isSendingTwilio, setIsSendingTwilio] = useState(false);
  const [twilioFeedback, setTwilioFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'simulator' | 'real_whatsapp' | 'free_setup'>('simulator');
  const [messages, setMessages] = useState<WhatsAppSimulatedMessage[]>(() => [
    {
      id: 'msg-1',
      sender: 'greenloop_bot',
      text: formatDriverWhatsAppMessage(payload),
      timestamp: 'Just now',
      status: 'read',
      buttons: [
        { label: '📍 View GPS Navigation', action: 'gps', url: payload.magicLinkUrl },
        { label: '⚖️ Open Weighbridge Upload', action: 'weighbridge', url: payload.magicLinkUrl },
      ],
    },
  ]);

  if (!isOpen) return null;

  const handleSendDriverReply = (customText?: string) => {
    const textToSend = customText || inputMessage;
    if (!textToSend.trim()) return;

    const driverMsg: WhatsAppSimulatedMessage = {
      id: `driver-${Date.now()}`,
      sender: 'driver',
      text: textToSend,
      timestamp: 'Just now',
      status: 'read',
    };

    const botResponseText = generateDriverBotResponse(textToSend, payload);
    const botMsg: WhatsAppSimulatedMessage = {
      id: `bot-${Date.now() + 1}`,
      sender: 'greenloop_bot',
      text: botResponseText,
      timestamp: 'Just now',
      status: 'sent',
    };

    setMessages((prev) => [...prev, driverMsg, botMsg]);
    setInputMessage('');
  };

  const fullText = formatDriverWhatsAppMessage(payload);

  const handleSendDirectTwilio = async () => {
    setIsSendingTwilio(true);
    setTwilioFeedback(null);
    try {
      const res = await api<{ success: boolean; error?: string; sid?: string }>(
        '/whatsapp/send',
        'POST',
        {
          toPhone: phoneNumber || '919811200000',
          messageText: fullText,
        }
      );

      if (res.success) {
        setTwilioFeedback({
          ok: true,
          text: `✓ Message dispatched via Twilio Sandbox! SID: ${res.sid || 'sent'}`,
        });
      } else {
        setTwilioFeedback({
          ok: false,
          text: res.error || 'Failed to dispatch via Twilio. Check .env credentials.',
        });
      }
    } catch (err) {
      setTwilioFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Error sending message',
      });
    } finally {
      setIsSendingTwilio(false);
    }
  };

  const realWhatsAppUrl = generateFreeWhatsAppLink(phoneNumber, fullText);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col rounded-3xl bg-white shadow-2xl overflow-hidden dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        
        {/* Modal Top Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-xs shadow-xs">
              WA
            </span>
            <div>
              <h3 className="font-archivo text-sm font-bold text-slate-900 dark:text-white">
                Automated WhatsApp Dispatch (100% Free of Cost)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Token: <strong className="text-emerald-700 dark:text-emerald-400">{payload.pickupToken}</strong> · Zero Meta API Fees
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex border-b border-slate-200 bg-slate-100/60 px-4 text-xs font-semibold dark:border-slate-800 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className={`border-b-2 px-3 py-2.5 transition ${
              activeTab === 'simulator'
                ? 'border-emerald-600 text-emerald-800 font-bold dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            📱 Live WhatsApp Simulator
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('real_whatsapp')}
            className={`border-b-2 px-3 py-2.5 transition ${
              activeTab === 'real_whatsapp'
                ? 'border-emerald-600 text-emerald-800 font-bold dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            🚀 Send to Real WhatsApp
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('free_setup')}
            className={`border-b-2 px-3 py-2.5 transition ${
              activeTab === 'free_setup'
                ? 'border-emerald-600 text-emerald-800 font-bold dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            ⚙️ Free Server Automation
          </button>
        </div>

        {/* Tab 1: Live Interactive WhatsApp Simulator */}
        {activeTab === 'simulator' && (
          <div className="flex flex-1 flex-col overflow-hidden bg-[#efeae2] dark:bg-[#0c1317]">
            {/* WhatsApp App Mock Header */}
            <div className="flex items-center gap-2.5 bg-[#075e54] px-4 py-2.5 text-white shadow-xs dark:bg-[#1f2c34]">
              <div className="flex size-8 items-center justify-center rounded-full bg-emerald-800 text-xs font-bold text-white">
                GL
              </div>
              <div className="flex-1">
                <p className="text-xs font-bold">GreenLoop Dispatch Bot</p>
                <p className="text-[10px] text-emerald-200">Verified Business Account • Online</p>
              </div>
              <span className="rounded-full bg-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-white">
                Auto-Bot Active
              </span>
            </div>

            {/* Chat Messages Stream */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.sender === 'driver' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl p-3 shadow-xs ${
                      m.sender === 'driver'
                        ? 'bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-white rounded-tr-none'
                        : 'bg-white text-slate-900 dark:bg-[#202c33] dark:text-white rounded-tl-none'
                    }`}
                  >
                    <p className="whitespace-pre-line leading-relaxed font-sans">{m.text}</p>
                    <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                      <span>{m.timestamp}</span>
                      {m.sender === 'greenloop_bot' && <span className="text-blue-500 font-bold">✓✓</span>}
                    </div>

                    {/* Interactive Clickable WhatsApp Action Buttons */}
                    {m.buttons && m.buttons.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-col gap-1.5">
                        {m.buttons.map((b) => (
                          <a
                            key={b.label}
                            href={b.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center justify-center rounded-lg bg-emerald-50 py-1.5 px-3 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 transition"
                          >
                            {b.label} →
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Driver Response Chips */}
            <div className="border-t border-slate-200 bg-white/80 p-2 dark:border-slate-800 dark:bg-slate-900/80">
              <p className="text-[10px] text-slate-500 font-semibold mb-1 px-1">
                Simulate Driver Replies (Click to Test Bot Response):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Bhai gate pe pahunch gaya',
                  'Kanta slip upload kar diya',
                  'Google Maps ka rasta bhejo',
                  'Curfew entry hogi kya?',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSendDriverReply(preset)}
                    className="rounded-full border border-emerald-300 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    "{preset}"
                  </button>
                ))}
              </div>
            </div>

            {/* Driver Chat Input Box */}
            <div className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-[#202c33]">
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendDriverReply()}
                placeholder="Type reply as truck driver (e.g. 10t sariya unload ho gaya)..."
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => handleSendDriverReply()}
                className="flex size-9 items-center justify-center rounded-xl bg-[#00a884] text-white hover:bg-[#008f6f] transition font-bold"
              >
                ➤
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Send to Real WhatsApp */}
        {activeTab === 'real_whatsapp' && (
          <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs text-slate-700 dark:text-slate-300">
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
              <h4 className="font-archivo text-sm font-bold text-emerald-900 dark:text-emerald-200">
                100% Free Real WhatsApp Delivery (No Paid API Required)
              </h4>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                This triggers WhatsApp directly via official universal deep links. When you tap Send, WhatsApp opens on your phone or web browser with the complete work order pre-filled.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-900 dark:text-white mb-1">
                Enter Driver / Your WhatsApp Mobile Number (Optional):
              </label>
              <div className="flex items-center gap-2">
                <span className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800">
                  +91
                </span>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="98112 34567"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                If left blank, WhatsApp will let you choose any contact or group from your address book.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-900 dark:text-white mb-1">
                Pre-Formatted Work Order Message:
              </label>
              <pre className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed dark:border-slate-800 dark:bg-slate-950 text-slate-800 dark:text-slate-200">
                {fullText}
              </pre>
            </div>

            {twilioFeedback && (
              <div
                className={`rounded-xl p-3 text-xs font-semibold ${
                  twilioFeedback.ok
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700'
                    : 'bg-rose-50 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700'
                }`}
              >
                {twilioFeedback.text}
              </div>
            )}

            <div className="pt-2 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={isSendingTwilio}
                onClick={handleSendDirectTwilio}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#00a884] hover:bg-[#008f6f] px-5 py-3 text-sm font-bold text-white shadow-md transition disabled:opacity-50"
              >
                <span>{isSendingTwilio ? 'Sending via Twilio Sandbox…' : '⚡ Send Direct via Twilio API (Background)'}</span>
              </button>

              <a
                href={realWhatsAppUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-[#20ba5a] transition"
              >
                <span>🚀 Open in Real WhatsApp (Send for Free)</span>
              </a>
            </div>
          </div>
        )}

        {/* Tab 3: Free Server Background Automation Setup */}
        {activeTab === 'free_setup' && (
          <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs text-slate-700 dark:text-slate-300">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <h4 className="font-archivo text-sm font-bold text-slate-900 dark:text-white">
                How to Enable Automatic Background WhatsApp Messages at Zero Cost
              </h4>
              <p className="mt-1 leading-relaxed">
                If you want GreenLoop's backend to send messages completely automatically in the background (without a human opening WhatsApp), you can use the **Twilio Free WhatsApp Sandbox**:
              </p>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <span className="font-bold text-emerald-700 dark:text-emerald-400">Step 1: Get Free Twilio Test Account</span>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                  Sign up for free at <a href="https://www.twilio.com" target="_blank" rel="noreferrer" className="underline font-bold">twilio.com</a> (no credit card required).
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <span className="font-bold text-emerald-700 dark:text-emerald-400">Step 2: Join Twilio WhatsApp Sandbox</span>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                  Send a one-time message (e.g., <code>join &lt;your-code&gt;</code>) to Twilio's WhatsApp number. This is 100% free forever for developer testing.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <span className="font-bold text-emerald-700 dark:text-emerald-400">Step 3: Add to greenloop/backend/.env</span>
                <pre className="mt-1 rounded-lg bg-slate-100 p-2 font-mono text-[10px] dark:bg-slate-900">
                  TWILIO_ACCOUNT_SID=ACxxxxxxxx{"\n"}
                  TWILIO_AUTH_TOKEN=your_token{"\n"}
                  TWILIO_WHATSAPP_FROM=+14155238886
                </pre>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
