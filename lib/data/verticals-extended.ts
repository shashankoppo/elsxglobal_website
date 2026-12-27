import {
  HeartPulse, Banknote, ShoppingBag, Truck, Factory,
  ShieldCheck, Lock, Database, Cloud, Eye, Zap, Cpu,
  type LucideIcon,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';

export interface VerticalData {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  canonical: string;
  eyebrow: string;
  heroTitle: string;
  heroDescription: string;
  compliance: string[];
  challenges: string[];
  solutions: { icon: LucideIcon; title: string; desc: string }[];
  results: { metric: string; label: string }[];
  faqs: { question: string; answer: string }[];
  serviceSchemaName: string;
  serviceSchemaDescription: string;
  category: string;
}

export const verticalsData: Record<string, VerticalData> = {
  'healthcare-pharma': {
    slug: 'healthcare-pharma',
    title: 'Healthcare & Pharmaceutical Technology',
    metaTitle: 'Healthcare & Pharma Software India — HIPAA-aligned health apps | ELSxGlobal',
    metaDescription: 'Healthcare software with HIPAA-aligned patterns. EMR, telemedicine, clinical trials, and pharma compliance software. A BAA is scoped per engagement.',
    keywords: ['healthcare software India', 'HIPAA-aligned apps', 'pharma software Mumbai', 'EMR India', 'telemedicine platform', 'clinical trial software', 'medical tracking system', 'healthcare compliance India'],
    canonical: 'https://elsxglobal.com/industries/healthcare-pharma/',
    eyebrow: 'Healthcare & Pharma',
    heroTitle: 'Healthcare software with HIPAA-aligned patterns',
    heroDescription: 'EMR, telemedicine, and clinical trial management can follow HIPAA, FDA, and CDSCO patterns. A BAA or certification is scoped per engagement.',
    compliance: ['HIPAA', 'FDA 21 CFR Part 11', 'CDSCO', 'GDPR', 'ISO 13485', 'NABH'],
    challenges: [
      'Strict regulatory compliance (HIPAA, FDA, CDSCO) requirements',
      'Fragmented patient data across hospitals, labs, and pharmacies',
      'Need for secure telemedicine and remote patient monitoring',
      'Clinical trial data integrity and audit trails',
      'Interoperability with existing hospital systems (HL7, FHIR)',
    ],
    solutions: [
      { icon: HeartPulse, title: 'EMR & EHR Systems', desc: 'Electronic Medical Records with HL7 FHIR interoperability, e-prescriptions, and clinical decision support.' },
      { icon: Eye, title: 'Telemedicine Platforms', desc: 'Video consultations, e-prescriptions, and remote patient monitoring with HIPAA-aligned patterns. A BAA is scoped per engagement.' },
      { icon: Database, title: 'Clinical Trial Management', desc: '21 CFR Part 11 compliant CTMS with eCRF, randomization, pharmacovigilance, and audit trails.' },
      { icon: ShieldCheck, title: 'Pharma Compliance Suite', desc: 'Drug safety, adverse event reporting, and regulatory submission management for pharma companies.' },
      { icon: Cloud, title: 'Health Data Exchange', desc: 'Secure HIE platform connecting hospitals, labs, pharmacies, and insurance with FHIR APIs.' },
      { icon: Cpu, title: 'Medical AI', desc: 'AI-assisted diagnosis from medical imaging, drug discovery ML, and clinical NLP for notes.' },
    ],
    results: [
      { metric: 'Scoped', label: 'Diagnosis workflow' },
      { metric: 'Scoped', label: 'Admin work' },
      { metric: 'Claims', label: 'Registry only' },
      { metric: 'Scoped', label: 'Throughput' },
    ],
    faqs: [
      { question: 'Are your healthcare apps HIPAA compliant?', answer: 'Healthcare builds follow encryption, role-based access, and audit logging patterns. A HIPAA certification or BAA offering is scoped per engagement and is not claimed as a catalog SKU.' },
      { question: 'Do you integrate with existing hospital systems?', answer: 'Yes. We support HL7 v2, FHIR R4, DICOM, and ICD-10/ICD-11 standards. Hospital-system connectors are scoped per engagement.' },
      { question: 'Can you build telemedicine platforms?', answer: 'Yes. We build telemedicine platforms with video consultations, e-prescriptions, remote monitoring, and EMR or pharmacy connectors. HIPAA-aligned patterns and a BAA are scoped per engagement.' },
      { question: 'Do you support clinical trial software?', answer: 'Yes. We build CTMS, eTMF, ePRO, and pharmacovigilance systems compliant with FDA 21 CFR Part 11, EMA, and CDSCO regulations. We provide audit trails, electronic signatures, and data integrity controls.' },
    ],
    serviceSchemaName: 'Healthcare & Pharmaceutical Technology',
    serviceSchemaDescription: 'HIPAA-aligned health apps, EMR, telemedicine, clinical trial management, and pharma compliance software.',
    category: 'Healthcare Technology',
  },
  'fintech-banking': {
    slug: 'fintech-banking',
    title: 'Fintech & Banking Technology',
    metaTitle: 'Fintech & Banking Software India — PCI-DSS Transaction Architecture | ELSxGlobal',
    metaDescription: 'PCI-DSS transaction architectures and secure ledgering systems. Core banking, payment processing, digital wallets, and regulatory compliance.',
    keywords: ['fintech software India', 'banking software Mumbai', 'PCI-DSS compliance', 'payment processing India', 'digital wallet', 'core banking system', 'regulatory compliance fintech', 'secure ledgering'],
    canonical: 'https://elsxglobal.com/industries/fintech-banking/',
    eyebrow: 'Fintech & Banking',
    heroTitle: 'PCI-DSS Transaction Architectures',
    heroDescription: 'Secure ledgering systems and payment processing platforms. From core banking to digital wallets — built to PCI-DSS, RBI, and SEBI standards.',
    compliance: ['PCI-DSS via Razorpay', 'RBI Guidelines', 'SEBI', 'GDPR', 'ISO 27001-aligned'],
    challenges: [
      'PCI-DSS compliance for payment processing systems',
      'Real-time fraud detection and prevention',
      'Core banking system modernization and integration',
      'Regulatory reporting (RBI, SEBI, GST) automation',
      'High-availability requirements (SLA target per claims registry)',
    ],
    solutions: [
      { icon: Banknote, title: 'Core Banking Systems', desc: 'Core banking with account management, ledger, interest calculation, and multi-currency support.' },
      { icon: Lock, title: 'Payment Processing', desc: 'PCI-DSS compliant payment gateway with UPI, cards, net banking, and international payments.' },
      { icon: ShieldCheck, title: 'Fraud Detection AI', desc: 'Real-time ML fraud detection with behavioral analysis, velocity checks, and risk scoring.' },
      { icon: Database, title: 'Digital Wallet', desc: 'Mobile wallet with P2P transfers, bill payments, QR codes, and loyalty programs.' },
      { icon: Cloud, title: 'Regulatory Reporting', desc: 'Automated RBI, SEBI, and GST reporting with audit trails and data lineage.' },
      { icon: Zap, title: 'API Banking', desc: 'Open banking APIs (Account Aggregator, BBPS) for third-party fintech integration.' },
    ],
    results: [
      { metric: '99.9%', label: 'SLA target' },
      { metric: 'Scoped', label: 'Latency' },
      { metric: 'Scoped', label: 'Fraud detection' },
      { metric: 'Scoped', label: 'Cost work' },
    ],
    faqs: [
      { question: 'Are your fintech solutions PCI-DSS compliant?', answer: 'Yes. We build payment systems to PCI-DSS Level 1 standards — tokenization, encryption, secure key management, and quarterly ASV scans. We also handle SAQ-D documentation.' },
      { question: 'Do you support RBI regulatory compliance?', answer: 'Yes. We implement RBI guidelines for data localization, KYC, AML, CTF, and regulatory reporting. Our systems generate RBI-compliant reports automatically.' },
      { question: 'Can you integrate with UPI and BBPS?', answer: 'VaultHost checkout uses Razorpay rails for UPI and cards. Account Aggregator TPP licensing is not claimed.' },
      { question: 'How do you ensure high availability?', answer: 'We design for high availability with redundant paths where the panel supports it. Published SLA targets live in the claims registry — we do not invent five-nines guarantees.' },
    ],
    serviceSchemaName: 'Fintech & Banking Technology',
    serviceSchemaDescription: 'PCI-DSS compliant banking, payment processing, digital wallet, and regulatory reporting systems.',
    category: 'Fintech Technology',
  },
  'e-commerce-retail': {
    slug: 'e-commerce-retail',
    title: 'E-commerce & Retail Technology',
    metaTitle: 'E-commerce & Retail Software India — Headless Commerce Engines | ELSxGlobal',
    metaDescription: 'Headless commerce engines and high-speed product catalogs. Omnichannel retail, POS, inventory, and customer engagement platforms.',
    keywords: ['e-commerce software India', 'headless commerce Mumbai', 'retail technology', 'POS system India', 'inventory management', 'omnichannel commerce', 'product catalog software', 'retail customer engagement'],
    canonical: 'https://elsxglobal.com/industries/e-commerce-retail/',
    eyebrow: 'E-commerce & Retail',
    heroTitle: 'Headless Commerce Engines',
    heroDescription: 'High-speed product catalogs and omnichannel commerce platforms. From headless e-commerce to POS and inventory — built for retail at scale.',
    compliance: ['PCI-DSS', 'GDPR', 'GST Compliance', 'Consumer Protection Act'],
    challenges: [
      'Slow page load times reducing conversion rates',
      'Inventory sync across online and offline channels',
      'Personalization at scale for millions of customers',
      'High-traffic flash sale handling without downtime',
      'Multi-vendor marketplace complexity',
    ],
    solutions: [
      { icon: ShoppingBag, title: 'Headless Commerce', desc: 'Headless commerce engine with a GraphQL API and a separately hosted storefront.' },
      { icon: Database, title: 'Product Catalog', desc: 'Catalog search with faceted filters. SKU capacity is scoped per engagement.' },
      { icon: Cloud, title: 'Omnichannel POS', desc: 'Unified POS for online and offline — inventory, orders, and customer data synced in real-time.' },
      { icon: Zap, title: 'Flash Sale Engine', desc: 'Queue-based flash sale handling scoped to the host and checkout rails you buy.' },
      { icon: Eye, title: 'Personalization AI', desc: 'ML-powered product recommendations, dynamic pricing, and personalized search results.' },
      { icon: ShieldCheck, title: 'Multi-Vendor Marketplace', desc: 'Vendor onboarding, commission management, split payments, and vendor dashboards.' },
    ],
    results: [
      { metric: 'Scoped', label: 'Conversion work' },
      { metric: 'Scoped', label: 'Page load' },
      { metric: 'Scoped', label: 'Order throughput' },
      { metric: '99.9%', label: 'SLA target' },
    ],
    faqs: [
      { question: 'What is headless commerce?', answer: 'Headless commerce separates the frontend (storefront) from the backend (commerce engine). This allows you to build fast, custom storefronts with Next.js, React, or mobile apps while the commerce API handles catalog, cart, checkout, and payments.' },
      { question: 'Can you handle flash sales and high traffic?', answer: 'Flash-sale capacity depends on the host, queue, and checkout rails in scope. A published orders-per-minute figure is not claimed.' },
      { question: 'Do you integrate with POS and ERP systems?', answer: 'Yes. POS and ERP connectors are scoped per engagement. Inventory, orders, and customer data sync after the integration is delivered.' },
      { question: 'Can you build a multi-vendor marketplace?', answer: 'Yes. We build multi-vendor marketplaces with vendor onboarding, product management, commission rules, split payments, vendor dashboards, and vendor settlement.' },
    ],
    serviceSchemaName: 'E-commerce & Retail Technology',
    serviceSchemaDescription: 'Headless commerce engines, omnichannel POS, inventory management, and high-speed product catalogs.',
    category: 'Retail Technology',
  },
  'logistics-supply-chain': {
    slug: 'logistics-supply-chain',
    title: 'Logistics & Supply Chain Technology',
    metaTitle: 'Logistics Software India — Fleet & Warehouse Optimization | ELSxGlobal',
    metaDescription: 'Fleet and warehouse optimization with inventory flow solutions. TMS, WMS, route optimization, real-time tracking, and supply chain analytics.',
    keywords: ['logistics software India', 'fleet management Mumbai', 'warehouse management system', 'TMS India', 'WMS software', 'route optimization', 'supply chain analytics', 'freight tracking India'],
    canonical: 'https://elsxglobal.com/industries/logistics-supply-chain/',
    eyebrow: 'Logistics & Supply Chain',
    heroTitle: 'Fleet & Warehouse Optimization',
    heroDescription: 'Inventory flow solutions for logistics and supply chain. TMS, WMS, route optimization, real-time tracking, and predictive supply chain analytics.',
    compliance: ['E-way Bill', 'GST', 'DGCA (Drones)', 'AAR/CMVR'],
    challenges: [
      'Inefficient route planning causing fuel waste and delays',
      'Lack of real-time visibility into shipment status',
      'Warehouse inventory accuracy and picking efficiency',
      'Demand forecasting and inventory optimization',
      'Integration with e-commerce, ERP, and logistics partners',
    ],
    solutions: [
      { icon: Truck, title: 'Fleet Management', desc: 'GPS tracking, fuel monitoring, driver behavior analytics, and predictive maintenance for fleets.' },
      { icon: Zap, title: 'Route Optimization AI', desc: 'Routing that considers traffic, weather, vehicle capacity, and delivery windows. A published fuel-savings percentage is not claimed.' },
      { icon: Database, title: 'Warehouse Management', desc: 'WMS with barcode/RFID scanning, wave picking, slot optimization, and cycle counting.' },
      { icon: Eye, title: 'Real-Time Tracking', desc: 'End-to-end shipment visibility with geofencing, ETA prediction, and customer notifications.' },
      { icon: Cloud, title: 'TMS Integration', desc: 'Transportation Management System with carrier selection, freight auditing, and document automation.' },
      { icon: Cpu, title: 'Supply Chain Analytics', desc: 'Demand forecasting, inventory optimization, and supplier performance analytics with ML.' },
    ],
    results: [
      { metric: 'Scoped', label: 'Fuel work' },
      { metric: 'Scoped', label: 'Dispatch' },
      { metric: 'Scoped', label: 'Tracking' },
      { metric: 'Scoped', label: 'Warehouse work' },
    ],
    faqs: [
      { question: 'Can you track shipments in real-time?', answer: 'Yes. We provide real-time GPS tracking with geofencing, ETA prediction, and automated customer notifications via SMS, email, and WhatsApp.' },
      { question: 'Does your route optimization handle multi-stop routes?', answer: 'Yes. Our ML-powered route optimization handles multi-stop, multi-vehicle routes with constraints for capacity, time windows, driver hours, and vehicle types. We use OR-Tools and custom algorithms.' },
      { question: 'Can you integrate with our existing WMS/ERP?', answer: 'Yes. WMS and ERP connectors use REST APIs, EDI, and webhooks. Vendor product names are confirmed on the engagement, not listed here.' },
      { question: 'Do you support e-way bill and GST compliance?', answer: 'Yes. We integrate with the NIC e-way bill portal for automatic e-way bill generation, GST calculation, and transport document management.' },
    ],
    serviceSchemaName: 'Logistics & Supply Chain Technology',
    serviceSchemaDescription: 'Fleet management, warehouse optimization, route optimization, and real-time tracking for logistics.',
    category: 'Logistics Technology',
  },
  'manufacturing-iot': {
    slug: 'manufacturing-iot',
    title: 'Manufacturing & IoT Technology',
    metaTitle: 'Manufacturing IoT India — Shop Floor Telemetry & MES | ELSxGlobal',
    metaDescription: 'IoT telemetry integrations and shop floor execution data systems. Smart factory, OEE monitoring, MES, and Industry 4.0 solutions.',
    keywords: ['manufacturing IoT India', 'smart factory Mumbai', 'Industry 4.0 India', 'OEE monitoring', 'MES software', 'shop floor data', 'IoT telemetry', 'manufacturing execution system'],
    canonical: 'https://elsxglobal.com/industries/manufacturing-iot/',
    eyebrow: 'Manufacturing & IoT',
    heroTitle: 'IoT Telemetry Integrations',
    heroDescription: 'Shop floor execution data systems and smart factory solutions. OEE monitoring, MES, predictive maintenance, and Industry 4.0 for manufacturers.',
    compliance: ['ISA-95', 'IEC 62443', 'ISO 9001', 'GMP'],
    challenges: [
      'Disconnected shop floor machines and IT systems',
      'Lack of real-time OEE (Overall Equipment Effectiveness) visibility',
      'Unplanned downtime and reactive maintenance',
      'Quality control and traceability across production lines',
      'Energy management and sustainability reporting',
    ],
    solutions: [
      { icon: Factory, title: 'IoT Telemetry', desc: 'Connect PLCs, sensors, and machines to collect real-time telemetry — temperature, vibration, output, energy.' },
      { icon: Eye, title: 'OEE Dashboard', desc: 'Real-time OEE monitoring with availability, performance, and quality metrics per machine, line, and plant.' },
      { icon: Database, title: 'MES Platform', desc: 'Manufacturing Execution System with production scheduling, work orders, BOM management, and traceability.' },
      { icon: Cpu, title: 'Predictive Maintenance', desc: 'ML models predict equipment failures from sensor data — schedule maintenance before breakdowns.' },
      { icon: ShieldCheck, title: 'Quality Control AI', desc: 'Computer vision for automated defect detection on production lines. A published accuracy percentage is not claimed.' },
      { icon: Cloud, title: 'Energy Management', desc: 'Monitor and optimize energy consumption per machine and line. A published savings percentage is not claimed.' },
    ],
    results: [
      { metric: 'Scoped', label: 'Efficiency work' },
      { metric: 'Scoped', label: 'Downtime work' },
      { metric: 'Scoped', label: 'Quality inspection' },
      { metric: 'Scoped', label: 'Energy work' },
    ],
    faqs: [
      { question: 'Can you connect to our existing PLCs and machines?', answer: 'Yes. We support OPC-UA, Modbus, MQTT, Profinet, and custom protocols. We connect to Siemens, Allen-Bradley, Mitsubishi, Schneider, and custom PLCs.' },
      { question: 'What is OEE and why is it important?', answer: 'OEE (Overall Equipment Effectiveness) measures availability × performance × quality. World-class OEE is 85+. Most manufacturers operate at 60-70 OEE. Our solutions help you identify and close the gap.' },
      { question: 'How does predictive maintenance work?', answer: 'We collect sensor data (vibration, temperature, current) from machines, train ML models on failure patterns, and flag likely failures. A published downtime or cost reduction is not claimed.' },
      { question: 'Do you support Industry 4.0 and smart factory initiatives?', answer: 'Yes. We build complete Industry 4.0 solutions — IoT data collection, edge computing, real-time analytics, digital twins, and MES integration. We follow ISA-95 and IEC 62443 standards.' },
    ],
    serviceSchemaName: 'Manufacturing & IoT Technology',
    serviceSchemaDescription: 'IoT telemetry, OEE monitoring, MES, predictive maintenance, and smart factory solutions for manufacturers.',
    category: 'Manufacturing Technology',
  },
};

export const hyperLocalData: Record<string, {
  slug: string;
  city: string;
  state: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  canonical: string;
  eyebrow: string;
  heroTitle: string;
  heroDescription: string;
  techParks: string[];
  specializations: string[];
  localBusinessInfo: {
    address: string;
    city: string;
    state: string;
    phone: string;
    latitude: string;
    longitude: string;
  };
}> = {
  pune: {
    slug: 'pune',
    city: 'Pune',
    state: 'Maharashtra',
    metaTitle: 'Software Development Company Pune — IT Services Hinjawadi & Magarpatta | ELSxGlobal',
    metaDescription: 'Pune regional IT node with localized focus on Hinjawadi and Magarpatta tech parks. Custom software, ERP, AI, and cloud services for Pune enterprises.',
    keywords: ['software development company Pune', 'IT company Pune', 'Hinjawadi software company', 'Magarpatta IT services', 'Pune tech solutions', 'Pune software development', 'Pune IT services', 'Maharashtra software company'],
    canonical: 'https://elsxglobal.com/locations/pune/',
    eyebrow: 'Pune · Maharashtra',
    heroTitle: 'Pune Regional IT Node',
    heroDescription: 'Localized focus on Hinjawadi and Magarpatta tech parks. Enterprise software, AI, cloud, and digital transformation for Pune-based businesses.',
    techParks: ['Hinjawadi IT Park (Rajiv Gandhi Infotech Park)', 'Magarpatta City', 'EON IT Park (Kharadi)', 'World Trade Center Pune', 'Cerebrum IT Park'],
    specializations: [
      'Automotive and manufacturing ERP for Pune auto cluster',
      'SaaS platform development for Pune IT startups',
      'Cloud migration for Hinjawadi-based IT companies',
      'AI and ML solutions for Pune automotive R&D',
    ],
    localBusinessInfo: {
      address: 'Hinjawadi, Pune',
      city: 'Pune',
      state: 'Maharashtra',
      phone: CONTACT.phone.primary,
      latitude: '18.5912',
      longitude: '73.7389',
    },
  },
  gurgaon: {
    slug: 'gurgaon',
    city: 'Gurgaon',
    state: 'Haryana',
    metaTitle: 'Software Development Company Gurgaon — Cyber City Enterprise Hub | ELSxGlobal',
    metaDescription: 'Gurgaon enterprise hub with B2B technical delivery frameworks for the Cyber City corridor. Custom software, ERP, and cloud services for Gurgaon businesses.',
    keywords: ['software development company Gurgaon', 'IT company Gurgaon', 'Cyber City software', 'Gurgaon tech solutions', 'Gurgaon IT services', 'Haryana software company', 'Gurgaon enterprise software', 'DLF Cyber City IT'],
    canonical: 'https://elsxglobal.com/locations/gurgaon/',
    eyebrow: 'Gurgaon · Haryana',
    heroTitle: 'Gurgaon Enterprise Hub',
    heroDescription: 'B2B technical delivery frameworks for the Cyber City corridor. Enterprise software, ERP, cloud, and AI for Gurgaon-based corporations.',
    techParks: ['DLF Cyber City', 'Cyber Hub Gurgaon', 'Unitech Cyber Park', 'World Trade Center Gurgaon', 'Vatika Mindspace'],
    specializations: [
      'Enterprise software for MNCs in DLF Cyber City',
      'ERP and CRM for Gurgaon-based startups and SMEs',
      'Cloud infrastructure for Gurgaon fintech companies',
      'AI and data analytics for Gurgaon e-commerce',
    ],
    localBusinessInfo: {
      address: 'DLF Cyber City, Gurgaon',
      city: 'Gurgaon',
      state: 'Haryana',
      phone: CONTACT.phone.primary,
      latitude: '28.4949',
      longitude: '77.0890',
    },
  },
  noida: {
    slug: 'noida',
    city: 'Noida',
    state: 'Uttar Pradesh',
    metaTitle: 'Noida is not a published office | ELSxGlobal',
    metaDescription: 'Noida is not a published ELSxGlobal office. See /locations for published offices.',
    keywords: ['ELSxGlobal locations', 'published offices'],
    canonical: 'https://elsxglobal.com/locations/',
    eyebrow: 'Locations',
    heroTitle: 'Noida is not a published office',
    heroDescription: 'Noida is not in the published office registry. Contact uses the same phone and email as other pages.',
    techParks: [],
    specializations: [
      'Published offices are listed on /locations',
    ],
    localBusinessInfo: {
      address: 'See published offices',
      city: 'Noida',
      state: 'Uttar Pradesh',
      phone: CONTACT.phone.primary,
      latitude: '',
      longitude: '',
    },
  },
};
