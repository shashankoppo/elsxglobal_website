/**
 * Convert INR catalog amounts into a buyer charge currency.
 * Rates are the indicative snapshot in fxRates — estimated, locked onto the order.
 * Not a live FX feed.
 */

import { INDICATIVE_FX } from '@/lib/billing/fxRates';

/** INR per 1 unit of charge currency. Snapshot, estimated. */
export const CHARGE_FX_INR_PER_UNIT: Record<string, number> = {
  INR: 1,
  USD: INDICATIVE_FX.inrPerUnit.USD,
  AED: INDICATIVE_FX.inrPerUnit.AED,
  EUR: INDICATIVE_FX.inrPerUnit.EUR,
  GBP: INDICATIVE_FX.inrPerUnit.GBP,
  SGD: INDICATIVE_FX.inrPerUnit.SGD,
  AUD: 55.0,
  CAD: 61.0,
  CHF: 96.0,
  BRL: 15.5,
  CNY: 11.7,
  DKK: 12.3,
  HKD: 10.8,
  IDR: 0.0052,
  JPY: 0.56,
  KRW: 0.061,
  MXN: 4.6,
  MYR: 19.0,
  NOK: 7.8,
  NZD: 50.0,
  PHP: 1.48,
  PLN: 21.4,
  SAR: 22.5,
  SEK: 8.1,
  THB: 2.45,
  VND: 0.0033,
  ZAR: 4.7,
};

const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'IDR']);

export function currencyMinorFactor(currency: string): number {
  return ZERO_DECIMAL.has(currency.toUpperCase()) ? 1 : 100;
}

export type ChargeQuote = {
  booksCurrency: 'INR';
  chargeCurrency: string;
  chargeAmountMinor: number;
  chargeAmountMajor: number;
  inrPerUnit: number;
  asOf: string;
  status: 'estimated' | 'identity' | 'live' | 'cached';
  label: string;
};

export function convertInrToChargeCurrency(
  amountInr: number,
  chargeCurrency: string,
  live?: { inrPerUnit: number; asOf: string; status: 'live' | 'cached' }
): ChargeQuote {
  const currency = String(chargeCurrency || 'INR').trim().toUpperCase() || 'INR';
  const inr = Math.max(0, Number(amountInr) || 0);
  if (currency === 'INR') {
    const minor = Math.round(inr * 100);
    return {
      booksCurrency: 'INR',
      chargeCurrency: 'INR',
      chargeAmountMinor: minor,
      chargeAmountMajor: minor / 100,
      inrPerUnit: 1,
      asOf: INDICATIVE_FX.asOf,
      status: 'identity',
      label: `INR ${ (minor / 100).toFixed(2) }`,
    };
  }
  const rate = live?.inrPerUnit || CHARGE_FX_INR_PER_UNIT[currency];
  if (!rate || rate <= 0) {
    throw new Error(`No FX snapshot for ${currency}`);
  }
  const major = inr / rate;
  const factor = currencyMinorFactor(currency);
  const minor = Math.round(major * factor);
  const status = live?.status || 'estimated';
  const asOf = live?.asOf || INDICATIVE_FX.asOf;
  return {
    booksCurrency: 'INR',
    chargeCurrency: currency,
    chargeAmountMinor: minor,
    chargeAmountMajor: minor / factor,
    inrPerUnit: rate,
    asOf,
    status,
    label: `${currency} ${(minor / factor).toFixed(factor === 1 ? 0 : 2)} (${status} FX · ${asOf})`,
  };
}
