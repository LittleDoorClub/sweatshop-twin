import RFB from '@novnc/novnc';

const screen = document.querySelector('#screen');
const status = document.querySelector('#status');
const banner = document.querySelector('#connection');
const reconnect = document.querySelector('#reconnect');
const keyboard = document.querySelector('#phoneKeyboard');
const typing = document.querySelector('#remoteTyping');
const caretMarker = '\u200b';
let desktop, lastInput = Date.now(), checkpointTimer;
let initialFailures = 0;

function save(force = false) {
  return fetch(force ? './checkpoint?now=1' : './checkpoint', {method:'POST', keepalive:true}).catch(() => {});
}

function openDesktop() {
  if (desktop) return;
  banner.hidden = false;
  reconnect.hidden = true;
  status.textContent = 'Opening your OrcaSlicer desktop…';
  const socket = new URL('./socket', location.href);
  socket.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  let connected = false;
  desktop = new RFB(screen, socket.href);
  desktop.scaleViewport = true;
  desktop.addEventListener('connect', () => {
    connected = true;
    initialFailures = 0;
    banner.hidden = true;
    keyboard.hidden = false;
    lastInput = Date.now();
    checkpointTimer = setInterval(() => {
      if (Date.now() - lastInput < 240000) void save();
      else desktop?.disconnect();
    }, 45000);
  });
  desktop.addEventListener('disconnect', () => {
    clearInterval(checkpointTimer);
    desktop = null;
    keyboard.hidden = true;
    typing.blur();
    banner.hidden = false;
    if (!connected && initialFailures < 2) {
      initialFailures++;
      reconnect.hidden = true;
      status.textContent = 'Starting your OrcaSlicer desktop…';
      setTimeout(openDesktop, 1500 * initialFailures);
      return;
    }
    reconnect.hidden = false;
    status.textContent = connected ? 'Desktop disconnected.' : 'Could not connect to the desktop.';
  });
}

// The remote canvas cannot summon a phone’s keyboard. Keep one invisible caret
// marker for Backspace, and forward typed characters directly to the remote app.
keyboard.addEventListener('click', () => {
  if (keyboard.getAttribute('aria-pressed') === 'true') {
    typing.blur();
  } else {
    resetTyping();
    typing.focus({preventScroll:true});
  }
});
typing.addEventListener('focus', () => keyboard.setAttribute('aria-pressed', 'true'));
typing.addEventListener('blur', () => {
  keyboard.setAttribute('aria-pressed', 'false');
  typing.value = '';
});
function resetTyping() {
  typing.value = caretMarker;
  typing.setSelectionRange(caretMarker.length, caretMarker.length);
}
typing.addEventListener('keydown', event => {
  if (event.isComposing || !['Backspace','Enter'].includes(event.key)) return;
  event.preventDefault();
  lastInput = Date.now();
  desktop?.sendKey(event.key === 'Backspace' ? 0xff08 : 0xff0d, event.code || event.key);
});
function forwardTyping(event) {
  if (event.isComposing) return;
  lastInput = Date.now();
  if (event.inputType === 'deleteContentBackward') desktop?.sendKey(0xff08, 'Backspace');
  else if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') desktop?.sendKey(0xff0d, 'Enter');
  else {
    const entered = event.data ?? typing.value.replace(caretMarker, '');
    for (const character of entered) {
      const point = character.codePointAt(0);
      desktop?.sendKey(point <= 0xff ? point : 0x01000000 | point);
    }
  }
  resetTyping();
}
typing.addEventListener('input', forwardTyping);

for (const type of ['pointerdown','pointermove','keydown','touchstart','wheel']) {
  screen.addEventListener(type, () => { lastInput = Date.now(); }, {passive:true});
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && desktop) void save(true);
});
addEventListener('pagehide', () => { if (desktop) void save(true); });
reconnect.addEventListener('click', () => {
  initialFailures = 0;
  openDesktop();
});
openDesktop();
