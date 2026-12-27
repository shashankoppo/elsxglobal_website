'use client';

import { MessageCircle, X } from 'lucide-react';
import { useState, useEffect } from 'react';
import { CONTACT } from '@/lib/contact';

export function WhatsAppButton() {
  const [visible, setVisible] = useState(false);
  const [tooltip, setTooltip] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => setTooltip(true), 1500);
    const hideTimer = setTimeout(() => setTooltip(false), 6000);
    return () => {
      clearTimeout(timer);
      clearTimeout(hideTimer);
    };
  }, [visible]);

  const text = encodeURIComponent(
    "Hello ELSxGlobal, I'd like to learn more about your enterprise transformation services."
  );
  const href = `${CONTACT.whatsapp.url}?text=${text}`;

  return (
    <div
      className={`fixed bottom-6 left-6 z-40 flex items-center gap-3 transition-all duration-300 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
      }`}
      style={{ willChange: 'transform' }}
    >
      {tooltip && (
        <div className="rounded-xl px-4 py-2.5 shadow-xl animate-slide-up relative border border-white/10 bg-[hsl(var(--background)/0.92)] backdrop-blur-sm">
          <button
            onClick={() => setTooltip(false)}
            className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-muted/80 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
          <p className="text-sm font-medium text-foreground">Chat with us</p>
          <p className="text-xs text-muted-foreground">WhatsApp support. A response clock is not published.</p>
        </div>
      )}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-[#25D366]/30 transition-all duration-200 hover:scale-110 hover:shadow-[#25D366]/50 isolate"
        style={{ willChange: 'transform' }}
      >
        <MessageCircle className="h-6 w-6 relative z-10" />
        <span className="absolute inset-0 rounded-full bg-[#25D366]/60 animate-ping" style={{ animationDuration: '2.5s' }} />
      </a>
    </div>
  );
}
