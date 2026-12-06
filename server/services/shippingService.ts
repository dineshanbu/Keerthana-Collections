import { asc, eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { shippingSettings, shippingZones, siteSettings } from '../../src/db/schema.ts';

export interface ShippingCalculationInput {
  itemsSubtotal: number;
  discountAmount: number;
  itemCount: number;
  deliveryMethod?: string;
  stateOrPincode?: string | null;
}

export interface ShippingCalculationResult {
  merchandiseSubtotal: number;
  discountAmount: number;
  eligibleShippingSubtotal: number;
  freeShippingEnabled: boolean;
  freeShippingThreshold: number;
  freeShippingAvailable: boolean;
  freeShippingQualified: boolean;
  remainingForFreeShipping: number;
  progressPercent: number;
  shippingCharge: number;
  shippingMethod: string;
  currency: string;
  taxAmount: number;
  finalOrderTotal: number;
  shippingMessage: string;
  matchedZoneName: string | null;
  estimatedDeliveryText: string;
  standardShippingConfigured: boolean;
  returnsEnabled: boolean;
  returnPeriodDays: number;
  returnPolicySummary: string;
  ruleSnapshot: {
    freeShippingEnabled: boolean;
    freeShippingThreshold: number;
    standardShippingCharge: number;
    expressShippingCharge: number;
    sameDayShippingCharge: number;
    applyThresholdAfterDiscount: boolean;
    matchedZoneName: string | null;
  };
}

export function toPaise(rupees: number | string | null | undefined): number {
  const num = Number(rupees || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export async function ensureDefaultShippingSettings() {
  const existing = await db.select().from(shippingSettings).orderBy(asc(shippingSettings.id)).limit(1);
  if (existing.length > 0) return existing[0];

  // Hydrate initial defaults from existing site_settings if present so no settings drift
  const [gen] = await db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'general')).limit(1);
  const val = (gen?.settingValue as Record<string, any>) || {};

  const [created] = await db
    .insert(shippingSettings)
    .values({
      freeShippingEnabled: true,
      freeShippingThreshold: Number(val.freeShippingThreshold ?? 2500).toFixed(2),
      standardShippingCharge: Number(val.standardShippingFee ?? 149).toFixed(2),
      expressShippingCharge: Number(val.expressShippingFee ?? 99).toFixed(2),
      sameDayShippingCharge: Number(val.sameDayShippingFee ?? 199).toFixed(2),
      currency: 'INR',
      estimatedDeliveryText: '4–6 business days across India',
      applyThresholdAfterDiscount: true,
      returnsEnabled: true,
      returnPeriodDays: 7,
      returnPolicySummary:
        'Easy 7-day returns and exchanges on unworn sarees with original tags intact.',
    })
    .returning();

  return created;
}

export async function getActiveShippingZones() {
  return db
    .select()
    .from(shippingZones)
    .where(eq(shippingZones.isActive, true))
    .orderBy(asc(shippingZones.sortOrder), asc(shippingZones.id));
}

function matchShippingZone(
  zones: (typeof shippingZones.$inferSelect)[],
  stateOrPincode?: string | null
): typeof shippingZones.$inferSelect | null {
  const query = String(stateOrPincode || '').trim().toLowerCase();
  if (!query || zones.length === 0) return null;
  for (const z of zones) {
    const tokens = String(z.statesOrPrefixes || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (tokens.some((tok) => query === tok || query.startsWith(tok) || query.includes(tok))) {
      return z;
    }
  }
  return null;
}

export async function calculateShipping(input: ShippingCalculationInput): Promise<ShippingCalculationResult> {
  const settings = await ensureDefaultShippingSettings();
  const zones = await getActiveShippingZones();
  const matchedZone = matchShippingZone(zones, input.stateOrPincode);

  const method =
    input.deliveryMethod === 'Same-Day Delivery' || input.deliveryMethod === 'Express Delivery'
      ? input.deliveryMethod
      : 'Standard Delivery';

  const subtotalPaise = Math.max(0, toPaise(input.itemsSubtotal));
  const discountPaise = Math.min(subtotalPaise, Math.max(0, toPaise(input.discountAmount)));
  const eligiblePaise = settings.applyThresholdAfterDiscount
    ? Math.max(0, subtotalPaise - discountPaise)
    : subtotalPaise;

  const thresholdPaise = Math.max(0, toPaise(settings.freeShippingThreshold));
  const stdChargePaise =
    matchedZone?.chargeOverride !== null && matchedZone?.chargeOverride !== undefined
      ? Math.max(0, toPaise(matchedZone.chargeOverride))
      : Math.max(0, toPaise(settings.standardShippingCharge));
  const expressChargePaise = Math.max(0, toPaise(settings.expressShippingCharge));
  const sameDayChargePaise = Math.max(0, toPaise(settings.sameDayShippingCharge));

  const zoneAllowsFreeShipping = matchedZone ? matchedZone.freeShippingAvailable : true;
  const freeShippingAvailable =
    Boolean(settings.freeShippingEnabled) && zoneAllowsFreeShipping && method === 'Standard Delivery';

  let freeShippingQualified = false;
  let shippingChargePaise = 0;

  if (input.itemCount > 0) {
    if (method === 'Same-Day Delivery') {
      shippingChargePaise = sameDayChargePaise;
    } else if (method === 'Express Delivery') {
      shippingChargePaise = expressChargePaise;
    } else if (freeShippingAvailable && eligiblePaise >= thresholdPaise) {
      freeShippingQualified = true;
      shippingChargePaise = 0;
    } else {
      shippingChargePaise = stdChargePaise;
    }
  }

  const remainingPaise = freeShippingAvailable ? Math.max(0, thresholdPaise - eligiblePaise) : 0;
  const progressPercent =
    thresholdPaise > 0
      ? Math.min(100, Math.round((eligiblePaise / thresholdPaise) * 100))
      : 100;

  const netMerchandisePaise = Math.max(0, subtotalPaise - discountPaise);
  const taxPaise = Math.round((netMerchandisePaise * 5) / 105);
  const finalTotalPaise = netMerchandisePaise + shippingChargePaise;

  let shippingMessage = '';
  if (method !== 'Standard Delivery') {
    shippingMessage = `${method}: ₹${Math.round(fromPaise(shippingChargePaise)).toLocaleString('en-IN')}`;
  } else if (!settings.freeShippingEnabled) {
    shippingMessage = `Standard shipping: ₹${Math.round(fromPaise(shippingChargePaise)).toLocaleString('en-IN')}`;
  } else if (!zoneAllowsFreeShipping) {
    shippingMessage = `Zone flat shipping (${matchedZone?.name}): ₹${Math.round(fromPaise(shippingChargePaise)).toLocaleString('en-IN')}`;
  } else if (freeShippingQualified) {
    shippingMessage = "Congratulations! You've unlocked FREE shipping.";
  } else {
    shippingMessage = `Add ₹${Math.round(fromPaise(remainingPaise)).toLocaleString('en-IN')} more to unlock FREE shipping.`;
  }

  return {
    merchandiseSubtotal: fromPaise(subtotalPaise),
    discountAmount: fromPaise(discountPaise),
    eligibleShippingSubtotal: fromPaise(eligiblePaise),
    freeShippingEnabled: Boolean(settings.freeShippingEnabled),
    freeShippingThreshold: fromPaise(thresholdPaise),
    freeShippingAvailable,
    freeShippingQualified,
    remainingForFreeShipping: fromPaise(remainingPaise),
    progressPercent,
    shippingCharge: fromPaise(shippingChargePaise),
    shippingMethod: method,
    currency: settings.currency || 'INR',
    taxAmount: fromPaise(taxPaise),
    finalOrderTotal: fromPaise(finalTotalPaise),
    shippingMessage,
    matchedZoneName: matchedZone?.name || null,
    estimatedDeliveryText: matchedZone?.estimatedDays || settings.estimatedDeliveryText,
    standardShippingConfigured: Number(settings.standardShippingCharge) > 0,
    returnsEnabled: Boolean(settings.returnsEnabled),
    returnPeriodDays: Number(settings.returnPeriodDays || 7),
    returnPolicySummary: settings.returnPolicySummary,
    ruleSnapshot: {
      freeShippingEnabled: Boolean(settings.freeShippingEnabled),
      freeShippingThreshold: fromPaise(thresholdPaise),
      standardShippingCharge: fromPaise(stdChargePaise),
      expressShippingCharge: fromPaise(expressChargePaise),
      sameDayShippingCharge: fromPaise(sameDayChargePaise),
      applyThresholdAfterDiscount: Boolean(settings.applyThresholdAfterDiscount),
      matchedZoneName: matchedZone?.name || null,
    },
  };
}
