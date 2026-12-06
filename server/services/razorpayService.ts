import { getIntegrationRecord } from './configCryptoService.ts';

export async function getRazorpayConfig() {
  const record = await getIntegrationRecord('razorpay');
  return {
    enabled: record.isEnabled,
    mode: String(record.config.mode || 'test'),
    keyId: String(record.config.keyId || ''),
    keySecret: String(record.secrets.keySecret || ''),
    linkedAccountId: String(record.config.linkedAccountId || ''),
    routeTransferPercent: Number(record.config.routeTransferPercent || 0),
    currency: String(record.config.currency || 'INR'),
    captureMethod: String(record.config.captureMethod || 'automatic'),
    webhookEnabled: Boolean(record.config.webhookEnabled),
    webhookSecret: String(record.secrets.webhookSecret || ''),
  };
}

export async function createRazorpayOrder(input: {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}) {
  const config = await getRazorpayConfig();
  if (!config.enabled || !config.keyId || !config.keySecret) {
    throw new Error('Online payment is not fully configured. Ask an administrator to save and enable Razorpay credentials.');
  }
  if ((config.mode === 'live') !== config.keyId.startsWith('rzp_live_')) {
    throw new Error('Razorpay environment mode does not match the configured Key ID.');
  }
  const transferPaise = config.linkedAccountId && config.routeTransferPercent > 0
    ? Math.floor(input.amountPaise * Math.min(config.routeTransferPercent, 100) / 100)
    : 0;
  if (config.routeTransferPercent > 0 && !config.linkedAccountId) {
    throw new Error('Add the Razorpay Route linked account ID before setting a transfer share.');
  }
  if (transferPaise >= input.amountPaise) {
    throw new Error('Route transfer share must leave at least ₹1 for the merchant account.');
  }
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
      notes: input.notes || {},
      ...(transferPaise > 0 ? {
        transfers: [{
          account: config.linkedAccountId,
          amount: transferPaise,
          currency: input.currency,
          notes: input.notes || {},
        }],
      } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.id || Number(result.amount) !== input.amountPaise || result.currency !== input.currency) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('Razorpay authentication failed. The Key ID and Secret must be a matching pair from the same Test Mode account. If you regenerated the key, update both fields in Admin.');
    }
    throw new Error(String(result?.error?.description || 'Razorpay could not create this payment order.'));
  }
  return { orderId: String(result.id), config };
}
