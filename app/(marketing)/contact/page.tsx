'use client';

import { useState } from 'react';
import { Mail, Phone, MapPin, MessageSquare, ArrowRight, Send, Building2, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { SectionLabelV4 } from '@/components/ui/section-label-v4';
import { motion } from 'framer-motion';
import { useScrollReveal, fadeUp, stagger } from '@/lib/animations';
import { CONTACT } from '@/lib/contact';
import posthog from 'posthog-js';

const CONTACT_INFO = [
  { icon: Mail, label: 'Email', value: CONTACT.email.general, href: `mailto:${CONTACT.email.general}` },
  { icon: MessageSquare, label: 'Response Time', value: 'Within 4 business hours', href: '#' },
  { icon: MapPin, label: 'HQ', value: 'Jabalpur, Madhya Pradesh, India', href: '#' },
  { icon: MessageSquare, label: 'Live Chat', value: 'Available 24/7', href: '#' },
];

const OFFICES = [
  { city: 'Jabalpur', country: 'India', desc: 'Global Headquarters', status: 'Operational' },
  { city: 'Indore', country: 'India', desc: 'Development Center', status: 'Operational' },
  { city: 'Pune', country: 'India', desc: 'BPO & KPO Operations', status: 'Operational' },
  { city: 'Eindhoven', country: 'Netherlands', desc: 'European Operations', status: 'Operational' },
  { city: 'Chicago', country: 'USA', desc: 'North American Operations', status: 'Operational' },
];

const SERVICES = [
  'VaultHost Infrastructure',
  'ELSxTech Software',
  'ELSxBPO Automation',
  'ELSxKPO Analytics',
  'ELSxConsultancy Strategy',
  'General Inquiry',
];

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', email: '', company: '', service: SERVICES[0], message: '' });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      // 1. Save lead to Supabase
      const supabase = createClient();
      const { error: dbError } = await supabase.from('leads').insert({
        name: form.name,
        email: form.email,
        company: form.company,
        service_interest: form.service,
        message: form.message,
        source: 'contact_form',
        status: 'new'
      });

      if (dbError) {
        console.warn('Leads table insert note:', dbError);
      }

      // 2. Call send-email edge function
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (supabaseUrl && anonKey) {
        try {
          await fetch(supabaseUrl + '/functions/v1/send-email', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + anonKey
            },
            body: JSON.stringify({
              template: 'contact-form',
              to: CONTACT.email.general,
              name: form.name,
              email: form.email,
              company: form.company,
              service: form.service,
              message: form.message
            })
          });
        } catch (emailErr) {
          console.warn('send-email function call note:', emailErr);
        }
      }

      posthog.capture('contact_form_submitted', { service_interest: form.service });
      setSubmitted(true);
    } catch (err: any) {
      console.error('Contact submission error:', err);
      setError(err?.message || 'Failed to submit your message. Please try again or email us directly.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="v4-page">
      <PageHeroV4
        eyebrow="Contact"
        eyebrowIcon={Mail}
        title={<>Let&apos;s Talk About Your Infrastructure</>}
        description="Whether you need a cloud migration, a custom AI model, or a 24/7 support team — we respond within one business day."
      />

      <section className="v4-section-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div variants={stagger} {...useScrollReveal()} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CONTACT_INFO.map((c) => (
              <motion.div key={c.label} variants={fadeUp}>
                <a href={c.href} className="block">
                  <PanelCard hover className="p-5 h-full">
                    <div className="flex h-9 w-9 items-center justify-center rounded-chip border border-hairline bg-ink-surface-2 mb-3">
                      <c.icon className="h-4 w-4 text-signal" />
                    </div>
                    <p className="v4-readout text-[10px] uppercase tracking-widest text-text-muted-v4">{c.label}</p>
                    <p className="mt-1 text-sm text-text-primary-v4">{c.value}</p>
                  </PanelCard>
                </a>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      <section className="v4-section-sm bg-ink-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="order-2 lg:order-1">
              <SectionLabelV4 icon={Building2}>Our Offices</SectionLabelV4>
              <h2 className="mt-4 text-2xl sm:text-3xl font-bold v4-display text-text-primary-v4 mb-6">Global Locations. One Team.</h2>
              <div className="space-y-3">
                {OFFICES.map((o) => (
                  <PanelCard key={o.city} className="p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-semibold text-text-primary-v4">{o.city}, {o.country}</p>
                        <p className="mt-1 text-xs text-text-secondary-v4">{o.desc}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="v4-live-dot" />
                        <span className="v4-readout text-[10px] text-good">{o.status.toUpperCase()}</span>
                      </div>
                    </div>
                  </PanelCard>
                ))}
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }} className="order-1 lg:order-2">
              <PanelCard className="p-6 sm:p-8">
                {submitted ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-panel border border-good/30 bg-good/10 mb-4">
                      <Send className="h-6 w-6 text-good" />
                    </div>
                    <h3 className="text-xl font-semibold text-text-primary-v4">Message Sent</h3>
                    <p className="mt-2 text-sm text-text-secondary-v4 max-w-sm">Thank you for reaching out. Our team will respond within one business day.</p>
                    <button
                      onClick={() => { setSubmitted(false); setError(null); setForm({ name: '', email: '', company: '', service: SERVICES[0], message: '' }); }}
                      className="mt-6 px-5 py-2.5 rounded-btn v4-btn-ghost text-sm w-full sm:w-auto"
                    >
                      Send Another
                    </button>
                  </div>
                ) : (
                  <>
                    <h3 className="text-lg sm:text-xl font-semibold text-text-primary-v4 mb-1">Send us a message</h3>
                    <p className="text-sm text-text-muted-v4 mb-6">All fields required. We respond within 1 business day.</p>
                    
                    {error && (
                      <div className="p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                        {error}
                      </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="v4-readout text-[10px] uppercase tracking-widest text-text-muted-v4">Name</label>
                          <input
                            required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                            className="mt-1.5 w-full px-4 py-2.5 rounded-btn border border-hairline bg-ink-surface-2 text-sm text-text-primary-v4 placeholder:text-text-muted-v4 focus:border-signal focus:outline-none transition-colors"
                            placeholder="Jane Doe"
                          />
                        </div>
                        <div>
                          <label className="v4-readout text-[10px] uppercase tracking-widest text-text-muted-v4">Email</label>
                          <input
                            required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                            className="mt-1.5 w-full px-4 py-2.5 rounded-btn border border-hairline bg-ink-surface-2 text-sm text-text-primary-v4 placeholder:text-text-muted-v4 focus:border-signal focus:outline-none transition-colors"
                            placeholder="jane@company.com"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="v4-readout text-[10px] uppercase tracking-widest text-text-muted-v4">Company</label>
                          <input
                            required value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })}
                            className="mt-1.5 w-full px-4 py-2.5 rounded-btn border border-hairline bg-ink-surface-2 text-sm text-text-primary-v4 placeholder:text-text-muted-v4 focus:border-signal focus:outline-none transition-colors"
                            placeholder="Acme Inc."
                          />
                        </div>
                        <div>
                          <label className="v4-readout text-[10px] uppercase tracking-widest text-text-muted-v4">Service</label>
                          <select
                            required value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })}
                            className="mt-1.5 w-full px-4 py-2.5 rounded-btn border border-hairline bg-ink-surface-2 text-sm text-text-primary-v4 focus:border-signal focus:outline-none transition-colors"
                          >
                            {SERVICES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="v4-readout text-[10px] uppercase tracking-widest text-text-muted-v4">Message</label>
                        <textarea
                          required rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}
                          className="mt-1.5 w-full px-4 py-2.5 rounded-btn border border-hairline bg-ink-surface-2 text-sm text-text-primary-v4 placeholder:text-text-muted-v4 focus:border-signal focus:outline-none transition-colors resize-none"
                          placeholder="Tell us about your project..."
                        />
                      </div>
                      <button 
                        type="submit" 
                        disabled={submitting}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm w-full sm:w-auto disabled:opacity-50"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" /> Sending...
                          </>
                        ) : (
                          <>
                            Send Message <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </form>
                  </>
                )}
              </PanelCard>
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  );
}
