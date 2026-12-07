import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { orderItems, orders, reviews } from '../../src/db/schema.ts';

export function computeFairProductRating(
  approvedRows: { id: number; userId: number | null; rating: number }[]
) {
  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const byCustomer = new Map<string, { sum: number; count: number }>();

  for (const r of approvedRows) {
    if (r.rating >= 1 && r.rating <= 5) {
      distribution[r.rating] = (distribution[r.rating] || 0) + 1;
    }
    const key = r.userId ? `u:${r.userId}` : `a:${r.id}`;
    const cur = byCustomer.get(key) || { sum: 0, count: 0 };
    cur.sum += r.rating;
    cur.count += 1;
    byCustomer.set(key, cur);
  }

  let customerAvgSum = 0;
  for (const c of byCustomer.values()) {
    customerAvgSum += c.sum / c.count;
  }

  const averageRating =
    byCustomer.size > 0 ? Number((customerAvgSum / byCustomer.size).toFixed(1)) : 0;

  return {
    averageRating,
    totalApproved: approvedRows.length,
    contributingCustomers: byCustomer.size,
    distribution,
  };
}

export interface ProductCardStats {
  averageRating: number;
  totalApprovedReviews: number;
  totalPurchasingCustomers: number;
}

export function isQualifyingPurchaseOrder(ord: {
  orderStatus: string;
  paymentStatus: string;
  refundStatus: string;
  paymentMethod: string;
}): boolean {
  const os = String(ord.orderStatus || '').toLowerCase();
  const ps = String(ord.paymentStatus || '').toLowerCase();
  const rs = String(ord.refundStatus || '').toLowerCase();
  const pm = String(ord.paymentMethod || '').toLowerCase();

  if (
    os.includes('cancel') ||
    os.includes('fail') ||
    os.includes('return') ||
    os.includes('refund') ||
    os === 'pending payment'
  ) {
    return false;
  }
  if (ps === 'failed' || ps === 'cancelled' || ps === 'refunded') {
    return false;
  }
  if (ps === 'pending' && !pm.includes('cod') && !pm.includes('cash on delivery')) {
    return false;
  }
  if (rs === 'refunded' || rs === 'full') {
    return false;
  }
  return true;
}

/**
 * Efficiently computes dynamic approved review ratings & unique purchasing customer counts
 * for a batch of products without N+1 per-card requests.
 */
export async function getProductStatsMap(
  productIds: number[]
): Promise<Map<number, ProductCardStats>> {
  const result = new Map<number, ProductCardStats>();
  if (productIds.length === 0) return result;

  const [approvedReviews, purchaseRows] = await Promise.all([
    db
      .select({
        id: reviews.id,
        productId: reviews.productId,
        userId: reviews.userId,
        rating: reviews.rating,
      })
      .from(reviews)
      .where(and(inArray(reviews.productId, productIds), eq(reviews.isApproved, true))),
    db
      .select({
        productId: orderItems.productId,
        orderId: orders.id,
        userId: orders.userId,
        guestEmail: orders.guestEmail,
        guestPhone: orders.guestPhone,
        orderStatus: orders.orderStatus,
        paymentStatus: orders.paymentStatus,
        refundStatus: orders.refundStatus,
        paymentMethod: orders.paymentMethod,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(inArray(orderItems.productId, productIds)),
  ]);

  const revsByProd = new Map<number, { id: number; userId: number | null; rating: number }[]>();
  for (const r of approvedReviews) {
    const arr = revsByProd.get(r.productId) || [];
    arr.push(r);
    revsByProd.set(r.productId, arr);
  }

  const buyersByProd = new Map<number, Set<string>>();
  for (const row of purchaseRows) {
    if (!row.productId || !isQualifyingPurchaseOrder(row)) continue;
    const customerKey = row.userId
      ? `u:${row.userId}`
      : row.guestEmail?.trim()
      ? `e:${row.guestEmail.trim().toLowerCase()}`
      : row.guestPhone?.replace(/\D/g, '')
      ? `p:${row.guestPhone.replace(/\D/g, '')}`
      : `o:${row.orderId}`;
    let set = buyersByProd.get(row.productId);
    if (!set) {
      set = new Set<string>();
      buyersByProd.set(row.productId, set);
    }
    set.add(customerKey);
  }

  for (const pid of productIds) {
    const revRows = revsByProd.get(pid) || [];
    const fair = computeFairProductRating(revRows);
    const buyers = buyersByProd.get(pid)?.size || 0;
    result.set(pid, {
      averageRating: fair.averageRating,
      totalApprovedReviews: fair.totalApproved,
      totalPurchasingCustomers: buyers,
    });
  }

  return result;
}
