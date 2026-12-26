'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Globe, Users, Target, Shield, MapPin } from 'lucide-react';
import { motion } from 'framer-motion';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { getClaim } from '@/lib/claims';
import { listOffices } from '@/lib/locations/registry';

const CLIENTS = getClaim('clients')?.value ?? '~150+';
const COUNTRIES = getClaim('countries')?.value ?? '40+';
const DEPLOYMENTS = getClaim('deployments')?.value ?? '100+';
const OFFICES = listOffices();

export default function AboutPage() {
  const containerVariants = {
    hidden: {},
    show: {
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <PageHeroV4
        title="ELSxGlobal — EvolucentSphere delivery"
        description="India-based technology group for software, BPO, KPO, consultancy, and VaultHost hosting. Public numbers come from the claims registry."
        eyebrow="Our Story"
      />

      <ScrollReveal>
        <section className="v4-section bg-ink-surface border-y border-hairline">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <motion.div variants={containerVariants} initial="hidden" whileInView="show" viewport={{ once: true }}>
                <motion.h2 variants={itemVariants} className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-6 text-text-primary-v4">The EvolucentSphere Journey</motion.h2>
                <motion.p variants={itemVariants} className="text-text-secondary-v4 mb-6 leading-relaxed">
                  Founded in 2020 in Jabalpur, India, EvolucentSphere delivers practical enterprise technology. ELSxGlobal is the flagship for Tech, BPO, KPO, consulting, and VaultHost hosting.
                </motion.p>
                <motion.p variants={itemVariants} className="text-text-secondary-v4 mb-6 leading-relaxed">
                  Active client accounts are published as {CLIENTS}. Enterprise projects are a separate claim. We do not publish an unsourced headcount or award count on this page.
                </motion.p>
                <motion.div variants={itemVariants} className="flex items-center gap-4 text-signal font-semibold">
                  <Shield className="w-5 h-5 shrink-0" />
                  <span>ISO 27001-aligned controls · PCI-DSS via Razorpay</span>
                </motion.div>
              </motion.div>
              <motion.div variants={containerVariants} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-2 gap-3 sm:gap-4">
                <motion.div variants={itemVariants}>
                  <PanelCard className="p-4 sm:p-6 flex flex-col items-center justify-center text-center overflow-hidden relative h-full">
                    <Users className="w-8 sm:w-10 h-8 sm:h-10 text-signal mb-3 sm:mb-4" />
                    <div className="text-2xl sm:text-3xl font-bold text-text-primary-v4 mb-1">{CLIENTS}</div>
                    <div className="text-xs sm:text-sm text-text-muted-v4">Active clients</div>
                  </PanelCard>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <PanelCard className="p-4 sm:p-6 flex flex-col items-center justify-center text-center overflow-hidden relative h-full">
                    <Globe className="w-8 sm:w-10 h-8 sm:h-10 text-signal mb-3 sm:mb-4" />
                    <div className="text-2xl sm:text-3xl font-bold text-text-primary-v4 mb-1">{COUNTRIES}</div>
                    <div className="text-xs sm:text-sm text-text-muted-v4">Countries served</div>
                  </PanelCard>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <PanelCard className="p-4 sm:p-6 flex flex-col items-center justify-center text-center overflow-hidden relative h-full">
                    <MapPin className="w-8 sm:w-10 h-8 sm:h-10 text-signal mb-3 sm:mb-4" />
                    <div className="text-2xl sm:text-3xl font-bold text-text-primary-v4 mb-1">{OFFICES.length + 1}</div>
                    <div className="text-xs sm:text-sm text-text-muted-v4">Published offices</div>
                  </PanelCard>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <PanelCard className="p-4 sm:p-6 flex flex-col items-center justify-center text-center overflow-hidden relative h-full">
                    <Target className="w-8 sm:w-10 h-8 sm:h-10 text-signal mb-3 sm:mb-4" />
                    <div className="text-2xl sm:text-3xl font-bold text-text-primary-v4 mb-1">{DEPLOYMENTS}</div>
                    <div className="text-xs sm:text-sm text-text-muted-v4">Infrastructure deployments</div>
                  </PanelCard>
                </motion.div>
              </motion.div>
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="v4-section">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-4 text-text-primary-v4">Our Mission & Values</h2>
              <p className="text-lg sm:text-xl text-text-secondary-v4 max-w-2xl mx-auto">
                Engineer solutions to complex problems, with published claims and local delivery.
              </p>
            </motion.div>
            <motion.div variants={containerVariants} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              <motion.div variants={itemVariants}>
                <PanelCard className="p-6 sm:p-8 h-full">
                  <Target className="w-8 h-8 text-signal mb-6" />
                  <h3 className="text-xl font-bold mb-3 text-text-primary-v4">Excellence Delivered</h3>
                  <p className="text-text-secondary-v4">We scope each engagement in writing. Public pages use the claims registry rather than invented headline numbers.</p>
                </PanelCard>
              </motion.div>
              <motion.div variants={itemVariants}>
                <PanelCard className="p-6 sm:p-8 h-full">
                  <Users className="w-8 h-8 text-signal mb-6" />
                  <h3 className="text-xl font-bold mb-3 text-text-primary-v4">Collaborative Partnership</h3>
                  <p className="text-text-secondary-v4">We operate as an extension of your team. Support runs through the published contact channels.</p>
                </PanelCard>
              </motion.div>
              <motion.div variants={itemVariants}>
                <PanelCard className="p-6 sm:p-8 h-full">
                  <Globe className="w-8 h-8 text-signal mb-6" />
                  <h3 className="text-xl font-bold mb-3 text-text-primary-v4">Published offices</h3>
                  <p className="text-text-secondary-v4">
                    Headquarters in Jabalpur, plus registry offices: {OFFICES.map((o) => o.city).join(', ')}.
                  </p>
                </PanelCard>
              </motion.div>
            </motion.div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="v4-section bg-ink-surface border-t border-hairline">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-4 text-text-primary-v4">Executive Leadership</h2>
              <p className="text-lg sm:text-xl text-text-secondary-v4 max-w-2xl mx-auto">
                Founders listed on the company schema.
              </p>
            </motion.div>
            <motion.div variants={containerVariants} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 max-w-4xl mx-auto">
              {[
                { name: 'Harsh Raj Patel', role: 'Co-Founder & CEO', loc: 'Jabalpur, India', desc: 'Leads company direction across technology, hosting, and operations.' },
                { name: 'Shashank Patel', role: 'Co-Founder & CTO', loc: 'India', desc: 'Leads platform architecture, VaultHost, and engineering delivery.' },
              ].map((member) => (
                <motion.div key={member.name} variants={itemVariants}>
                  <PanelCard className="p-6 sm:p-8 h-full flex flex-col justify-between hover:border-signal/40 transition-colors">
                    <div>
                      <div className="w-12 h-12 rounded-xl bg-ink-surface-2 border border-hairline flex items-center justify-center text-signal font-bold mb-4">
                        {member.name.charAt(0)}
                      </div>
                      <h3 className="text-xl font-bold text-text-primary-v4 mb-1">{member.name}</h3>
                      <p className="text-sm text-signal font-medium mb-3">{member.role}</p>
                      <p className="text-sm text-text-secondary-v4 mb-4 leading-relaxed">{member.desc}</p>
                    </div>
                    <div className="pt-3 border-t border-hairline flex items-center gap-1.5 text-xs text-text-muted-v4">
                      <MapPin className="w-3.5 h-3.5 text-signal shrink-0" />
                      <span>{member.loc}</span>
                    </div>
                  </PanelCard>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="v4-section border-t border-hairline text-center" style={{ background: 'linear-gradient(135deg, rgba(10,18,36,0.98), rgba(6,12,24,1))' }}>
          <div className="max-w-4xl mx-auto px-5 sm:px-8 lg:px-16">
            <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-6 text-text-primary-v4">Ready to talk?</h2>
            <p className="text-lg sm:text-xl text-text-secondary-v4 mb-10 max-w-2xl mx-auto">
              Reach the team through the contact page. Published client count: {CLIENTS}.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link href="/contact" className="v4-btn-primary rounded-btn px-8 py-4 flex items-center justify-center gap-2 text-base sm:text-lg w-full sm:w-auto">
                Get in Touch <ArrowRight className="w-5 h-5" />
              </Link>
              <Link href="/services" className="v4-btn-secondary rounded-btn px-8 py-4 flex items-center justify-center gap-2 text-base sm:text-lg w-full sm:w-auto">
                Explore Our Services
              </Link>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </main>
  );
}
