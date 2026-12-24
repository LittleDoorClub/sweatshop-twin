import {brightnessLevels,tvInputs} from './tv-remote.mjs';

export function attachOrderBoard(owner) {
  const texture = owner?.userData.screenTexture;
  const screen = owner?.children.find(mesh => mesh.material?.map === texture);
  if (!screen || !texture?.image) throw new Error('The registered workshop TV screen is unavailable.');
  const canvas = texture.image;
  const context = canvas.getContext('2d');
  let tickets = [];
  let printReadout = [];
  let lastUpdate = null;
  let signature;
  let display = {mode:'pc',cursor:0};

  function update(next, nextPrintReadout = [], nextDisplay = {mode:'pc',cursor:0}) {
    const rows = next.map(({id, title, quantity, status}) => ({id, title, quantity, status}));
    const key = JSON.stringify([rows,nextPrintReadout,nextDisplay]);
    if (key === signature) return;
    signature = key;
    tickets = rows;
    printReadout = nextPrintReadout;
    display = nextDisplay;
    lastUpdate = new Date().toISOString();
    const {width, height} = canvas;
    context.clearRect(0, 0, width, height);
    if (display.mode === 'off') {
      context.fillStyle = '#080b09';
      context.fillRect(0,0,width,height);
      texture.needsUpdate = true;
      return;
    }
    if (display.mode !== 'pc') {
      context.fillStyle = '#14231c';
      context.fillRect(0, 0, width, height);
      context.fillStyle = '#cae6a9';
      context.font = '750 29px system-ui, sans-serif';
      context.fillText('SWEATSHOP · SIMULATED TV', 34, 55, width - 68);
      context.fillStyle = '#eef6e8';
      context.font = '750 54px system-ui, sans-serif';
      context.fillText(display.mode === 'home' ? 'Home · Inputs' : 'No signal', 34, 138);
      if (display.mode === 'home') {
        const cardWidth = (width - 88) / tvInputs.length;
        tvInputs.forEach(({label,detail}, index) => {
          const x = 34 + index * (cardWidth + 20);
          const active = index === display.cursor;
          context.fillStyle = active ? '#cce9a6' : '#324b3b';
          context.fillRect(x, 175, cardWidth, 120);
          context.fillStyle = active ? '#192820' : '#eef6e8';
          context.font = '750 36px system-ui, sans-serif';
          context.fillText(label, x + 15, 224, cardWidth - 30);
          context.font = '600 26px system-ui, sans-serif';
          context.fillText(detail, x + 15, 268, cardWidth - 30);
        });
      } else {
        context.fillStyle = '#afc4b4';
        context.font = '600 32px system-ui, sans-serif';
        context.fillText('Spare HDMI · Home to choose an input', 34, 212, width - 68);
      }
      finishScreen();
      return;
    }
    context.fillStyle = '#122b30';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#9ae2cb';
    context.fillRect(32, 24, 7, 63);
    context.fillStyle = '#f1fff9';
    context.font = '750 37px system-ui, sans-serif';
    context.fillText('Shop order queue', 55, 63, width - 270);
    context.font = '700 24px system-ui, sans-serif';
    context.fillStyle = '#b2d8ce';
    context.textAlign = 'right';
    context.fillText('SAMPLE ORDERS', width - 33, 61, 212);
    context.textAlign = 'left';
    context.strokeStyle = '#3a6460';
    context.beginPath();
    context.moveTo(32, 97);
    context.lineTo(width - 32, 97);
    context.stroke();

    const footerHeight = printReadout.length ? 78 : 0;
    const step = Math.min(94, (height - 119 - footerHeight) / Math.max(rows.length, 1));
    rows.forEach(({id, title, quantity, status}, index) => {
      const y = 108 + index * step;
      const packed = status.toLowerCase() === 'packed';
      const processing = /pack|assembl|progress/i.test(status);
      context.fillStyle = index % 2 ? '#1c3a40' : '#25484c';
      context.fillRect(32, y, width - 64, step - 7);
      context.fillStyle = '#effbf6';
      context.font = `750 ${Math.min(27, step * .29)}px system-ui, sans-serif`;
      context.fillText(`#${id} · ${title}`, 53, y + step * .40, width - 303);
      context.fillStyle = '#b9d7cf';
      context.font = `550 ${Math.min(23, step * .24)}px system-ui, sans-serif`;
      context.fillText(`${quantity} ${quantity === 1 ? 'unit' : 'units'}`, 53, y + step * .76, 160);
      context.fillStyle = packed ? '#a8edbd' : processing ? '#f7daaa' : '#c7e4db';
      context.font = `720 ${Math.min(24, step * .26)}px system-ui, sans-serif`;
      context.textAlign = 'right';
      context.fillText(status, width - 52, y + step * .56, 205);
      context.textAlign = 'left';
    });
    if (!rows.length) {
      context.font = '600 29px system-ui, sans-serif';
      context.fillStyle = '#b2d8ce';
      context.fillText('No sample orders in queue', 53, 173);
    }
    if (printReadout.length) {
      const y = height - footerHeight;
      const columnWidth = (width - 64) / printReadout.length;
      context.fillStyle = '#9ae2cb';
      context.font = '700 17px system-ui, sans-serif';
      context.fillText('SIMULATED PRINTS', 33, y + 18);
      printReadout.forEach(({printerName,status},index) => {
        const x = 33 + index * columnWidth;
        context.fillStyle = '#effbf6';
        context.font = '750 20px system-ui, sans-serif';
        context.fillText(printerName, x, y + 43, columnWidth - 12);
        context.fillStyle = '#b9d7cf';
        context.font = '600 20px system-ui, sans-serif';
        context.fillText(status, x, y + 67, columnWidth - 12);
      });
    }
    finishScreen();
  }

  function finishScreen() {
    const {width,height} = canvas;
    if (display.brightness === 0 || display.brightness === 2) {
      context.fillStyle = display.brightness === 0 ? '#0004' : '#fff2';
      context.fillRect(0,0,width,height);
    }
    if (display.options) {
      context.fillStyle = '#152923';
      context.fillRect(width-355,106,323,185);
      context.fillStyle = '#edf8ef';
      context.font = '750 29px system-ui, sans-serif';
      context.fillText('Picture settings',width-335,155);
      context.font = '600 24px system-ui, sans-serif';
      context.fillText('TV brightness',width-335,208);
      context.fillStyle = '#d4edae';
      context.fillText('‹  '+brightnessLevels[display.brightness]+'  ›',width-335,253);
    }
    if (display.audioNotice) {
      context.fillStyle = '#0e201beF';
      context.fillRect(width-239,height-67,205,45);
      context.fillStyle = '#eaf7e8';
      context.font = '700 22px system-ui, sans-serif';
      context.fillText(display.audioNotice,width-220,height-38);
    }
    texture.needsUpdate = true;
  }
  update([]);
  return {
    screen,
    update,
    status: () => ({
      anchored: screen.parent === owner && screen.material.map === texture,
      visible: screen.visible && owner.visible && Boolean(owner.parent?.visible),
      position: screen.getWorldPosition(screen.position.clone()).toArray(),
      rotationY: owner.rotation.y,
      display: {...display},
      visibleTickets: display.mode === 'pc' ? tickets.map(row => ({...row})) : [],
      tickets: tickets.map(row => ({...row})),
      printReadout: printReadout.map(row => ({...row})),
      updatedAt: lastUpdate
    })
  };
}
