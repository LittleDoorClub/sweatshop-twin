// Gabe's build only (not used in the owner/practice build).
// The touchscreens publish the same command payloads a real Bambu printer accepts over its
// LAN MQTT broker (topic device/<serial>/request) and read the same "print" report.
// A browser cannot open the printer's MQTT-over-TLS port itself, so a small shop bridge
// (a computer on the shop network) relays them over one secure WebSocket.
// Not connected yet: it needs Gabe's OK, the bridge running in the shop, and LAN access.
import {bus, topic} from './uns.mjs';

export function createLiveAdapter({bridgeUrl, token, onStatus}) {
  let socket = null, open = false;
  const queue = [];
  function connect() {
    socket = new WebSocket(bridgeUrl, token ? ['bearer', token] : undefined);
    socket.onopen = () => { open = true; onStatus?.(true); while (queue.length) socket.send(queue.shift()); };
    socket.onclose = () => { open = false; onStatus?.(false); for (const id of attached) bus.publish(topic.link(id), {source:'live', connected:false}); setTimeout(connect, 4000); };
    socket.onmessage = event => {
      const {printer, report} = JSON.parse(event.data);
      if (printer && report) { bus.publish(topic.report(printer), report); bus.publish(topic.link(printer), {source:'live', connected:true}); }
    };
  }
  const attached = new Set();
  if (onStatus && !socket) connect();
  return {
    attach(printer) {
      const id = printer.machine.id;
      attached.add(id);
      bus.subscribe(topic.command(id), m => {
        const p = m.value.print ?? m.value.system ?? {};
        if (['inject_fault', 'set_warp'].includes(p.command)) return; // practice-only commands never reach a real printer
        const text = JSON.stringify({printer:id, request:m.value});
        if (open) socket.send(text); else queue.push(text);
      }, {replay:false});
      if (!socket) connect();
      return {tick() {}};
    },
  };
}
