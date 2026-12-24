// sweatshop-orders: the shared orders Worker behind all three SWEATSHOP apps (21 Dec 2026, Claude orders-labels session).
// Anthony picked "Hub + backup" (21 Dec 2026, relayed by orchestrator 3). The apps reach this Worker only through their
// service binding ORDERS, after their own sign-in, PIN and same-site checks. It has no public address
// (workers_dev and preview_urls are off, no routes). All the work happens in one Durable Object, so every app sees the
// same orders, the same label log and the same per-order lock. Details: orders-core.mjs.
import {OrdersCore} from './orders-core.mjs';

export class OrdersDesk {
  constructor(ctx, env) { this.core = new OrdersCore({env, storage: ctx.storage}); }
  fetch(request) { return this.core.handle(request); }
  alarm() { return this.core.onAlarm(); }
}

export default {
  fetch(request, env) {
    return env.DESK.get(env.DESK.idFromName('orders')).fetch(request);
  },
};
