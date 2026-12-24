export const tvInputs = Object.freeze([
  {id:'pc', label:'PC HDMI', detail:'Sample orders'},
  {id:'spare', label:'Spare HDMI', detail:'No signal'}
]);

export const brightnessLevels = Object.freeze(['Darker','Normal','Brighter']);
const clamp = (value,highest) => Math.max(0,Math.min(value,highest));

const shortcuts = {
  ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right',
  Home:'home', Backspace:'back'
};

export function attachTvRemote(dialog, launch, onChange, {beforeOpen} = {}) {
  const source = dialog.querySelector('#remoteSource');
  const info = dialog.querySelector('#remoteInfo');
  const poweredKeys = dialog.querySelectorAll('.remote-grid [data-tv-key]:not([data-tv-key=options]),[data-tv-key=guide]');
  const powerKey = dialog.querySelector('[data-tv-key=power]');
  const muteKey = dialog.querySelector('[data-tv-key=mute]');
  const optionsKey = dialog.querySelector('[data-tv-key=options]');
  const announcement = dialog.querySelector('#remoteAnnounce');
  const remoteType = dialog.querySelector('#remoteType');
  const dpad = dialog.querySelector('.remote-dpad');
  const swipe = dialog.querySelector('#remoteSwipe');
  let selected = 0;
  let cursor = 0;
  let home = false;
  let power = true;
  let options = false;
  let brightness = 1;
  let volume = 20;
  let muted = false;
  let audioNotice = '';
  let controlNotice = '';
  let audioTimer;

  const display = () => ({
    mode:!power ? 'off' : home ? 'home' : tvInputs[selected].id,
    cursor, options, brightness, volume, muted, audioNotice
  });

  function paint() {
    if (!dialog.open) return;
    const {mode} = display();
    source.textContent = !power ? 'Standby · Twin'
      : home ? tvInputs[cursor].label + ' highlighted'
      : mode === 'spare' ? 'Spare HDMI · No signal' : 'PC HDMI · Twin';
    powerKey.setAttribute('aria-label',power ? 'Turn off simulated TV' : 'Turn on simulated TV');
    muteKey.setAttribute('aria-pressed',String(muted));
    optionsKey.setAttribute('aria-pressed',String(options));
    optionsKey.disabled = mode !== 'pc';
    info.textContent = controlNotice || (options ? 'Brightness · ' + brightnessLevels[brightness] : audioNotice);
    info.hidden = !info.textContent;
    poweredKeys.forEach(key => {
      key.disabled = !power;
    });
  }

  function showAudio() {
    clearTimeout(audioTimer);
    audioNotice = muted ? 'Muted' : 'Volume ' + volume;
    audioTimer = setTimeout(() => {
      audioNotice = '';
      onChange();
    },1900);
  }

  function command(key) {
    if (key === 'close') {
      dialog.close();
      return;
    }
    controlNotice = '';
    if (key === 'power') {
      power = !power;
      home = true;
      cursor = selected;
      options = false;
      audioNotice = '';
      clearTimeout(audioTimer);
    } else if (!power) {
      return;
    } else {
      switch (key) {
        case 'home':
          options = false;
          if (!home) cursor = selected;
          home = true;
          break;
        case 'back':
          if (options) options = false;
          else {
            if (!home) cursor = selected;
            home = true;
          }
          break;
        case 'left':
        case 'right': {
          const step = key === 'right' ? 1 : -1;
          if (options) brightness = clamp(brightness+step,brightnessLevels.length-1);
          else if (home) cursor = clamp(cursor+step,tvInputs.length-1);
          break;
        }
        case 'select':
          if (options) options = false;
          else if (home) {
            selected = cursor;
            home = false;
          }
          break;
        case 'options':
          if (!home && tvInputs[selected].id === 'pc') options = !options;
          break;
        case 'guide':
          controlNotice = 'Guide is unavailable on simulated HDMI inputs.';
          break;
        case 'instantreplay':
        case 'rewind':
        case 'play-pause':
        case 'fast-forward':
          controlNotice = 'Nothing is playing in this TV simulation.';
          break;
        case 'mute':
          muted = !muted;
          showAudio();
          break;
        case 'volume-up':
        case 'volume-down':
          volume = clamp(volume+(key === 'volume-up' ? 1 : -1),100);
          if (key === 'volume-up') muted = false;
          showAudio();
          break;
      }
    }
    announcement.textContent = !power ? 'Simulated TV off.'
      : controlNotice || (options ? 'TV brightness. ' + brightnessLevels[brightness]
        : audioNotice || (home ? 'TV Home. ' + tvInputs[cursor].label + ' highlighted.'
          : tvInputs[selected].label + '. ' + tvInputs[selected].detail + '.'));
    onChange();
  }

  function updateRemoteType() {
    const useSwipe = remoteType.value === 'swipe';
    dpad.hidden = useSwipe;
    swipe.hidden = !useSwipe;
  }

  remoteType.addEventListener('change',updateRemoteType);
  updateRemoteType();
  launch.addEventListener('click', () => {
    if (dialog.open) return;
    // Anthony, 20 Dec 2026 (summary): tapping TV remote switches to the Workshop, with the camera centered right on the
    // TV and nothing behind the remote (it used to switch to Orders, whose text stayed behind the remote). The page does
    // the switch here, while its tabs can still be used, and puts you back where you were when the remote closes.
    beforeOpen?.();
    dialog.showModal();
    paint();
    dialog.querySelector('[data-tv-key="home"]').focus({preventScroll:true});
  });
  dialog.addEventListener('close', () => launch.focus({preventScroll:true}));

  // The modal blocks scene interaction. Traditional keys use native clicks.
  // A Swipe gesture issues one directional command, and a tap still selects.
  const pointers = new Map();
  let rejectClick = false;
  let multiplePointers = false;
  dialog.addEventListener('pointerdown', event => {
    if (!pointers.size) {
      rejectClick = false;
      multiplePointers = false;
    }
    const isSwipe = swipe.contains(event.target);
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,isSwipe});
    if (pointers.size > 1 || !event.isPrimary) {
      rejectClick = true;
      multiplePointers = true;
    }
    if (isSwipe && event.isTrusted) swipe.setPointerCapture(event.pointerId);
  });
  dialog.addEventListener('pointermove', event => {
    const start = pointers.get(event.pointerId);
    if (start && Math.hypot(start.x-event.clientX,start.y-event.clientY) > 12) rejectClick = true;
  });
  dialog.addEventListener('pointerup', event => {
    const start = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (!start?.isSwipe || multiplePointers) return;
    const dx = event.clientX-start.x;
    const dy = event.clientY-start.y;
    if (Math.max(Math.abs(dx),Math.abs(dy)) < 28) return;
    rejectClick = true;
    if (Math.abs(dx) > Math.abs(dy)) command(dx > 0 ? 'right' : 'left');
    else command(dy > 0 ? 'down' : 'up');
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    dialog.addEventListener(type, event => {
      if (pointers.delete(event.pointerId)) rejectClick = true;
    });
  }
  dialog.addEventListener('click', event => {
    if (event.detail && rejectClick) {
      event.preventDefault();
      return;
    }
    const key = event.target.closest('[data-tv-key]')?.dataset.tvKey;
    if (key) command(key);
  });
  dialog.addEventListener('keydown', event => {
    if (event.target.matches('select')) return;
    const isUtility = Boolean(event.target.closest('a,[data-tv-key=close],[data-tv-key=power],.remote-utility,.remote-grid,[data-tv-key=guide]'));
    const key = shortcuts[event.key] ?? (event.key === 'Enter' && !isUtility ? 'select' : null);
    if (!key || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) command(key);
  });
  return {display,paint};
}
