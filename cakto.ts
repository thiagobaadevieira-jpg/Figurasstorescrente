import { randomUUID, timingSafeEqual } from 'node:crypto';

export const mainId = 'figurinhas-cakto';

export function parseSale(body: any, secret: string, product?: string) {
  if (!secret) return { status: 503 };
  const token = typeof body?.secret === 'string' ? Buffer.from(body.secret) : Buffer.alloc(0);
  const expected = Buffer.from(secret);
  if (token.length !== expected.length || !timingSafeEqual(token, expected)) return { status: 401 };
  const { event, data } = body;
  if (!['purchase_approved', 'refund', 'chargeback'].includes(event)) return { status: 204 };
  if (product && String(data?.product?.id ?? '') !== product) return { status: 403 };
  const email = typeof data?.customer?.email === 'string' ? data.customer.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      typeof data?.id !== 'string' || !data.id.trim() || data.id.length > 150) return { status: 422 };
  const grant = event === 'purchase_approved';
  if (grant && data.status !== 'paid') return { status: 422 };
  return { status: 200, sale: {
    id: 'whl-' + randomUUID(), productId: mainId, productTitle: 'Figurinhas para Stories',
    orderId: data.id.trim() as string, email, action: grant ? 'grant' : 'revoke',
    sourceEvent: String(event), createdAt: new Date().toISOString()
  }};
}

type Sale = NonNullable<ReturnType<typeof parseSale>['sale']>;
export function decide(sale: Sale, history: Sale[], client?: any) {
  const same = history.filter(h => h.orderId === sale.orderId);
  if (same.some(h => h.email !== sale.email)) throw Error('Pedido com outro e-mail');
  if (same.some(h => h.action === 'revoke' || h.action === sale.action)) return { ignored: true };
  if (sale.action === 'grant') {
    if (client?.authorized) return {};
    return { client: { ...(client ?? {id:'cli-' + randomUUID(), email:sale.email,
      createdAt:sale.createdAt, accessCount:0, lastAccessAt:null}), authorized:true, caktoManaged:true } };
  }
  const cancelled = new Set(history.filter(h => h.action === 'revoke').map(h => h.orderId));
  const keep = history.some(h => h.email === sale.email && h.action === 'grant' &&
    h.orderId !== sale.orderId && !cancelled.has(h.orderId));
  if (!keep && same.length && client?.caktoManaged) return { client: {...client, authorized:false} };
  return {};
}
