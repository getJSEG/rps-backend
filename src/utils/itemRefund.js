function roundMoney2(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}

/**
 * Refund for one order line: line total + its share of the shipping charged + tax on both.
 * Shipping is split by line price. The last unrefunded line gets whatever is left of the order
 * total, so item refunds always add up to exactly what the customer paid.
 * Keep in step with itemRefundBreakdown in the admin order page, which previews this amount.
 */
function itemRefundBreakdown(order, itemId) {
  const items = Array.isArray(order?.items) ? order.items : [];
  const item = items.find((row) => String(row.id) === String(itemId));
  if (!item) return { line: 0, shipping: 0, tax: 0, total: 0 };

  const line = roundMoney2(item.total_price);
  const shippingCharge = Math.max(0, roundMoney2(order.shipping_charge));
  const rate = (Number(order.tax_percentage) || 0) / 100;
  const remaining = Math.max(0, roundMoney2(Number(order.total_amount) - (Number(order.refund_amount) || 0)));
  const isLast = items.every((row) => row === item || Number(row.refund_amount) > 0);

  if (isLast) {
    const shipping = Math.min(shippingCharge, Math.max(0, roundMoney2(remaining / (1 + rate) - line)));
    const tax = Math.max(0, roundMoney2(remaining - line - shipping));
    return { line, shipping, tax, total: remaining };
  }

  const linesTotal = items.reduce((sum, row) => sum + roundMoney2(row.total_price), 0);
  const shipping = linesTotal > 0 ? roundMoney2((shippingCharge * line) / linesTotal) : 0;
  const tax = roundMoney2((line + shipping) * rate);
  return { line, shipping, tax, total: Math.min(remaining, roundMoney2(line + shipping + tax)) };
}

module.exports = { itemRefundBreakdown };
