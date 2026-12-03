export interface OrderTotalsInput {
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  freeShippingThresholdCents: number;
  flatShippingCents: number;
}

export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  taxableCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

export function calculateDiscountCents(
  subtotalCents: number,
  discountType: 'percentage' | 'fixed',
  discountValue: number,
  maxDiscountCents: number | null,
): number {
  if (subtotalCents <= 0) return 0;

  let discount = 0;
  if (discountType === 'percentage') {
    // discountValue is integer percentage (1..100) or basis points? Store percentage 1..100
    discount = Math.round((subtotalCents * discountValue) / 100);
    if (maxDiscountCents !== null && discount > maxDiscountCents) {
      discount = maxDiscountCents;
    }
  } else {
    discount = discountValue;
  }

  return Math.max(0, Math.min(discount, subtotalCents));
}

export function calculateOrderTotals(input: OrderTotalsInput): OrderTotals {
  const subtotalCents = Math.max(0, Math.trunc(input.subtotalCents));
  const discountCents = Math.max(0, Math.min(Math.trunc(input.discountCents), subtotalCents));
  const taxableCents = Math.max(0, subtotalCents - discountCents);

  const shippingCents =
    taxableCents === 0 || taxableCents >= input.freeShippingThresholdCents
      ? 0
      : Math.max(0, Math.trunc(input.flatShippingCents));

  const taxCents = Math.round((taxableCents * input.taxRateBps) / 10_000);
  const totalCents = taxableCents + shippingCents + taxCents;

  return {
    subtotalCents,
    discountCents,
    taxableCents,
    shippingCents,
    taxCents,
    totalCents,
  };
}
