import {WorkerEntrypoint} from 'cloudflare:workers';

const readMethods = new Set(['GET', 'HEAD']);
const printerPath = /^\/print\/(?:printers|status|health|cam\/[^/]+)$/;
const notFound = () => new Response('Not found', {status: 404});

export class PrinterView extends WorkerEntrypoint {
  fetch(request) {
    const url = new URL(request.url);
    if (!readMethods.has(request.method) || !printerPath.test(url.pathname)) return notFound();
    return this.env.DOOR.fetch(request);
  }
}

export class ShopCamera extends WorkerEntrypoint {
  fetch(request) {
    const url = new URL(request.url);
    const upload = request.method === 'POST' && url.pathname === '/cam/slice/jobs';
    if (!upload && !(readMethods.has(request.method) && url.pathname.startsWith('/cam/'))) return notFound();
    return this.env.CAM.fetch(request);
  }
}

export default {fetch: notFound};
