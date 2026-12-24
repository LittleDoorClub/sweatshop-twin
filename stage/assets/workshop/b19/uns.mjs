// Unified Namespace (UNS) for the shop twin: one retained, topic-addressed bus.
// Every screen reads printer state from here and sends commands here, so the same
// screen works against the simulator (owner build) or the shop bridge (Gabe's build).
//
// Topic layout (MQTT style):
//   sweatshop/mode                         'sim' | 'live'
//   sweatshop/printers/<id>/report         full status, shaped like the Bambu LAN report
//   sweatshop/printers/<id>/command        commands, shaped like Bambu LAN request payloads
//   sweatshop/printers/<id>/link           {source, connected, ageMs}

function matches(pattern, topic) {
  const p = pattern.split('/'), t = topic.split('/');
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '#') return true;
    if (p[i] !== '+' && p[i] !== t[i]) return false;
  }
  return p.length === t.length;
}

export function createBus() {
  const retained = new Map();
  const subscribers = new Set();
  function publish(topic, value, {source = 'sim', retain = true} = {}) {
    const message = {topic, value, source, at: Date.now()};
    if (retain) retained.set(topic, message);
    for (const sub of [...subscribers]) if (matches(sub.pattern, topic)) {
      try { sub.callback(message); } catch (error) { console.error('UNS subscriber failed', topic, error); }
    }
    return message;
  }
  function subscribe(pattern, callback, {replay = true} = {}) {
    const sub = {pattern, callback};
    subscribers.add(sub);
    if (replay) for (const message of retained.values()) if (matches(pattern, message.topic)) callback(message);
    return () => subscribers.delete(sub);
  }
  const get = topic => retained.get(topic)?.value;
  return {publish, subscribe, get, topics: () => [...retained.keys()]};
}

export const bus = createBus();
export const topic = {
  mode: 'sweatshop/mode',
  report: id => `sweatshop/printers/${id}/report`,
  command: id => `sweatshop/printers/${id}/command`,
  link: id => `sweatshop/printers/${id}/link`,
};
