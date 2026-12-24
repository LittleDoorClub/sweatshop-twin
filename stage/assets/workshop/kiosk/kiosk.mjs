import {sampleTickets,storeKey} from '../sample-orders.mjs';
import {displayPrintStatus,printSnapshotKey,replayPrinters,syncPrintDisplay,validPrintSnapshot} from '../simulation-state.mjs';

const byId = id => document.getElementById(id);
const formatter = new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'});
const orderList = byId('orders');
const lanes = byId('lanes');
const fullscreen = byId('fullscreen');
const notice = byId('notice');
let savedOrders;
let replay;
let receivedReplay = false;
let ordersState = 'initial';

function readSaved(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return undefined; }
}

function drawOrders() {
  const saved = readSaved(storeKey);
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    savedOrders = saved;
    ordersState = 'saved';
  } else if (saved === undefined) {
    ordersState = 'unavailable';
  }
  orderList.replaceChildren(...sampleTickets(savedOrders).map(({id,title,quantity,status}) => {
    const row = document.createElement('li');
    row.className = 'order';
    row.dataset.order = id;
    const name = document.createElement('div');
    name.className = 'order-title';
    const key = document.createElement('strong');
    key.textContent = id;
    const product = document.createElement('span');
    product.textContent = title;
    name.append(key, product);
    const qty = document.createElement('span');
    qty.className = 'quantity';
    qty.textContent = '×' + quantity;
    const badge = document.createElement('span');
    badge.className = 'order-status';
    badge.dataset.status = status === 'Packed' ? 'packed' : /Packing| packed/.test(status) ? 'working' : 'queued';
    badge.textContent = status;
    row.append(name,qty,badge);
    return row;
  }));
  drawClock();
}

function drawReplay() {
  lanes.replaceChildren(...replayPrinters.map(({id,name}) => {
    const current = replay?.rows.find(row => row.printerId === id);
    const lane = document.createElement('li');
    const printer = document.createElement('strong');
    printer.textContent = name;
    const state = document.createElement('span');
    state.dataset.printer = id;
    state.textContent = current ? displayPrintStatus(current) : 'No replay yet';
    lane.append(printer,state);
    return lane;
  }));
  drawClock();
}

function drawClock() {
  const clock = byId('clock');
  const now = new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = formatter.format(now);
  const orderTime = savedOrders?.updatedAt;
  byId('order-freshness').textContent = ordersState === 'unavailable'
    ? (savedOrders ? 'Order storage unavailable · last saved view' : 'Order storage unavailable · starting samples')
    : ordersState === 'initial' ? 'Starting sample queue'
      : Number.isFinite(orderTime) ? 'Orders updated ' + formatter.format(orderTime) : 'Saved sample queue';

  const stale = Boolean(replay && (!receivedReplay ||
    (now - replay.updatedAt > 30_000 && replay.rows.some(row => row.phase === 'printing' || row.phase === 'loading'))));
  lanes.parentElement.dataset.stale = String(stale);
  byId('replay-freshness').textContent = !replay ? 'Waiting for a replay' :
    (stale ? 'Last saved ' : 'Updated ') + formatter.format(replay.updatedAt);
  if (!navigator.onLine) notice.textContent = 'Offline · showing saved sample data when available';
  else if (notice.dataset.fullscreenError !== 'true') notice.textContent = '';
}

const cachedReplay = readSaved(printSnapshotKey);
if (validPrintSnapshot(cachedReplay)) replay = cachedReplay;
syncPrintDisplay(snapshot => {
  if (replay && snapshot.updatedAt < replay.updatedAt) return;
  replay = snapshot;
  receivedReplay = true;
  drawReplay();
});

window.addEventListener('storage', event => {
  if (event.key === storeKey || event.key === null) drawOrders();
  if (event.key !== printSnapshotKey) return;
  const snapshot = readSaved(printSnapshotKey);
  if (!validPrintSnapshot(snapshot) || replay && snapshot.updatedAt <= replay.updatedAt) return;
  replay = snapshot;
  receivedReplay = true;
  drawReplay();
});

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
    delete notice.dataset.fullscreenError;
    drawClock();
  } catch {
    notice.dataset.fullscreenError = 'true';
    notice.textContent = 'Use your PC browser’s full-screen command.';
  }
}

fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});
document.addEventListener('keydown', event => {
  if (event.key.toLowerCase() !== 'f' || event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
      !document.fullscreenEnabled) return;
  event.preventDefault();
  void toggleFullscreen();
});
for (const event of ['online','offline','pageshow']) window.addEventListener(event,drawClock);
setInterval(drawClock,1000);
drawOrders();
drawReplay();
