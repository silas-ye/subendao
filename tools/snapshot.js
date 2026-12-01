/* 抓取渲染完成后的整页 DOM + 两枚二维码 PNG，供单文件版打包使用 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = Number(process.argv[2] || 9430);
const BASE = 'http://127.0.0.1:8080/';
const OUT = process.argv[3] ? path.resolve(process.argv[3]) : path.join(os.tmpdir(), 'snapshot.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') this.errors.push(msg.params.exceptionDetails.text);
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => reject(new Error('timeout ' + method)), 30000);
    });
  }
  async evaluate(expression, awaitPromise = false) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails));
    return res.result.value;
  }
}

async function main() {
  const profile = path.join(os.tmpdir(), 'edge-snap-' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(250); }
  }
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(3000);

  const data = await cdp.evaluate(`(() => {
    const payload = {
      vcard: window.VCard.build(window.CARD),
      fileName: window.VCard.fileName(window.CARD),
      cardInfo: (function () {
        var c = window.CARD.contact || {};
        var todo = '待补充';
        var wa = ((c.whatsapp && c.whatsapp.display) || '').trim();
        var wc = (c.wechat || '').trim();
        var em = (c.email || '').trim();
        var ph = ((c.phone && c.phone.display) || '').trim();
        return [
          'WHATSAPP: ' + (wa || todo),
          'WECHAT: ' + (wc || todo),
          'EMAIL: ' + (em || todo),
          'PHONE / CALL: ' + (ph || todo)
        ].join(String.fromCharCode(10));
      })(),
      compact: window.VCard.build(window.CARD, { compact: true }),
    };
    const canvas = document.querySelector('#qrCanvas');
    let vcardPng = '';
    if (canvas) {
      window.MiniQR.render(canvas, payload.compact, {
        level: 'M', pixelSize: 480, margin: 4, light: '#ffffff', dark: '#0e0d0b',
      });
      vcardPng = canvas.toDataURL('image/png');
    }
    return {
      html: document.documentElement.outerHTML,
      vcardPng,
      vcard: payload.vcard,
      fileName: payload.fileName,
      cardInfo: payload.cardInfo,
    };
  })()`);

  fs.writeFileSync(OUT, JSON.stringify(data), 'utf8');
  console.log('html bytes:', Buffer.byteLength(data.html),
    '| vcard png:', Math.round(data.vcardPng.length / 1024) + 'KB',
    '| cardInfo:', JSON.stringify(data.cardInfo).slice(0, 60));
  console.log('errors:', cdp.errors.length);
  ws.close();
  child.kill();
}

main().catch((e) => { console.error('FAILED', e); process.exit(1); });
