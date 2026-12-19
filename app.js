const SERVICE_UUID = '0000fdc2-0000-1000-8000-00805f9b34fb';
const COMMAND_UUID = 'c2e758b9-0e78-41e0-b0cb-98a593193fc5';
const RESPONSE_UUID = 'b84ac9c6-29c5-46d4-bba1-9d534784330f';

const commands = {
  bassUp: '8000', bassDown: '8001', volumeUp: '8002', volumeDown: '8003',
  playPause: '8004', next: '8005', previous: '8006', bluetooth: '8101',
  aux: '8102', usb: '8103', pair: '8200', reset: '8300'
};
const labels = { bassUp:'Bass up', bassDown:'Bass down', volumeUp:'Volume up', volumeDown:'Volume down', playPause:'Play / pause', next:'Next track', previous:'Previous track', bluetooth:'Bluetooth input', aux:'AUX input', usb:'USB input', pair:'Enable pairing', reset:'Factory reset' };
let device, commandCharacteristic, responseCharacteristic, connected = false;
let responseQueue = [];
let responseWaiters = [];

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function log(message, kind = '') {
  const time = new Date().toLocaleTimeString([], { hour12: false });
  const entry = document.createElement('div');
  entry.className = `log-entry ${kind}`;
  entry.innerHTML = `<span class="log-time">${time}</span><span>${message}</span>`;
  $('#log').prepend(entry);
}

function setConnectionState(isConnected, text = isConnected ? 'Connected' : 'Not connected') {
  connected = isConnected;
  $('#connectionText').textContent = text;
  $('#connectionBadge').classList.toggle('online', isConnected);
  $('#connectionBadge').classList.toggle('offline', !isConnected);
  $('#connectButton').innerHTML = isConnected ? 'Disconnect <span>×</span>' : 'Connect speaker <span>↗</span>';
  $$('[data-command]').forEach((button) => { button.disabled = !isConnected; });
}

function bytes(hex) { return Uint8Array.from(hex.match(/.{1,2}/g).map((pair) => parseInt(pair, 16))); }
function hex(buffer) { return [...new Uint8Array(buffer)].map((n) => n.toString(16).padStart(2, '0')).join(''); }

function resolveResponse(value) {
  const waiter = responseWaiters.find((item) => item.code === value);
  if (waiter) { responseWaiters = responseWaiters.filter((item) => item !== waiter); clearTimeout(waiter.timer); waiter.resolve(value); }
  else responseQueue.push(value);
}

function waitForResponse(code, timeout = 3500) {
  const queuedIndex = responseQueue.indexOf(code);
  if (queuedIndex !== -1) { responseQueue.splice(queuedIndex, 1); return Promise.resolve(code); }
  return new Promise((resolve, reject) => {
    const item = { code, resolve, timer: setTimeout(() => { responseWaiters = responseWaiters.filter((x) => x !== item); reject(new Error(`Timed out waiting for ${code}`)); }, timeout) };
    responseWaiters.push(item);
  });
}

async function writeCommand(hexCode) {
  const payload = bytes(hexCode);
  if (commandCharacteristic.writeValueWithResponse) await commandCharacteristic.writeValueWithResponse(payload);
  else await commandCharacteristic.writeValue(payload);
}

async function handshake() {
  log('Starting pairing handshake…');
  await writeCommand('8405');
  await waitForResponse('d40501');
  await writeCommand('8400');
  // await waitForResponse('d40001');
  await waitForResponse('d40003');
  log('Handshake complete. Speaker is ready.', 'success');
}

async function connect() {
  if (!navigator.bluetooth) return showNotice('Web Bluetooth is not available here. Use Chrome or Edge on a secure context (HTTPS or localhost).');
  if (connected) { device?.gatt?.disconnect(); return; }
  try {
    $('#connectButton').disabled = true;
    log('Searching for an advertising Z407…');
    device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE_UUID] }], optionalServices: [SERVICE_UUID] });
    device.addEventListener('gattserverdisconnected', handleDisconnect);
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    commandCharacteristic = await service.getCharacteristic(COMMAND_UUID);
    responseCharacteristic = await service.getCharacteristic(RESPONSE_UUID);
    responseCharacteristic.addEventListener('characteristicvaluechanged', (event) => resolveResponse(hex(event.target.value.buffer)));
    await responseCharacteristic.startNotifications();
    await handshake();
    setConnectionState(true, device.name || 'Z407 connected');
    log(`Connected to ${device.name || 'Z407'}.`, 'success');
  } catch (error) {
    if (error.name === 'NotFoundError') log('Connection cancelled.');
    else { log(`Connection failed: ${error.message}`, 'error'); showNotice('Could not complete the Z407 handshake. Make sure the speaker is not connected to another remote.'); }
    disconnectCleanly();
  } finally { $('#connectButton').disabled = false; }
}

function handleDisconnect() { if (connected) log('Speaker disconnected.'); disconnectCleanly(); }
function disconnectCleanly() { setConnectionState(false); commandCharacteristic = null; responseCharacteristic = null; responseQueue = []; responseWaiters.forEach((item) => { clearTimeout(item.timer); item.reject?.(new Error('Disconnected')); }); responseWaiters = []; }
async function send(name) {
  if (!connected || !commandCharacteristic) { log('Connect to a speaker before sending commands.', 'error'); return; }
  if (name === 'reset' && !window.confirm('Factory reset the Z407 speaker? This cannot be undone.')) return;
  try { await writeCommand(commands[name]); log(`${labels[name]} sent.`); } catch (error) { log(`Could not send ${labels[name]}: ${error.message}`, 'error'); }
}
function showNotice(message) { const notice = $('#browserNotice'); notice.textContent = message; notice.classList.remove('hidden'); }

$('#connectButton').addEventListener('click', connect);
$('#clearLog').addEventListener('click', () => { $('#log').innerHTML = ''; });
$$('[data-command]').forEach((button) => button.addEventListener('click', () => send(button.dataset.command)));
if (!navigator.bluetooth) showNotice('Web Bluetooth is not available here. Use Chrome or Edge on a secure context (HTTPS or localhost).');
setConnectionState(false);
