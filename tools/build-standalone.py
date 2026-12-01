"""把多文件版本压成一个自包含 HTML（无外链、双击即开）。

前置：先用 headless 浏览器抓取渲染后的 DOM 与二维码 PNG：
    node tools/snapshot.js        → _verify/snapshot.json
用法：python tools/build-standalone.py <snapshot.json> <输出路径>

单文件版刻意去掉 Service Worker / manifest（file:// 无法注册），
字体也不用 woff2（省 120KB，改用系统窄体），其余交互全部内联。
"""

import base64
import io
import json
import os
import re
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(path):
    with open(path, encoding='utf-8') as fh:
        return fh.read()


def font_data_uri(name):
    with open(os.path.join(ROOT, 'assets', 'fonts', name), 'rb') as fh:
        return 'data:font/woff2;base64,' + base64.b64encode(fh.read()).decode('ascii')


def inline_fonts(css):
    """只保留标题字体并内联，正文用系统字体。"""
    def repl(match):
        block = match.group(0)
        if 'Barlow Condensed' not in block:
            return ''
        return re.sub(
            r"url\('\.\./assets/fonts/([^']+)'\)",
            lambda m: "url('" + font_data_uri(m.group(1)) + "')",
            block,
        )

    return re.sub(r'@font-face\s*\{[^}]*\}', repl, css)


def png_size(data_uri):
    """从 PNG 数据头的 IHDR 读出宽高，避免 img 写上错的尺寸。"""
    raw = base64.b64decode(data_uri.split(',', 1)[1])
    return int.from_bytes(raw[16:20], 'big'), int.from_bytes(raw[20:24], 'big')


def avatar_data_uri(size=192):
    img = Image.open(os.path.join(ROOT, 'assets', 'avatar.png')).convert('RGBA')
    img = img.resize((size, size), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format='PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


SCRIPT = """
<script>
(function () {
  var VCARD = __VCARD__;
  var FILENAME = __FILENAME__;
  var CARD_INFO = __CARD_INFO__;

  var timer = 0;
  function toast(message) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-on');
    clearTimeout(timer);
    timer = setTimeout(function () { el.classList.remove('is-on'); }, 2800);
  }

  function fallbackCopy(value) {
    var ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* 忽略 */ }
    ta.remove();
  }

  function copyValue(value, btn) {
    if (!value) return;
    var job = (navigator.clipboard && window.isSecureContext)
      ? navigator.clipboard.writeText(value)
      : Promise.reject();
    job.catch(function () { fallbackCopy(value); }).then(function () {
      if (btn) {
        btn.classList.add('is-done');
        setTimeout(function () { btn.classList.remove('is-done'); }, 1200);
      }
      toast('已复制：' + value);
    });
  }

  function saveVCard() {
    var blob = new Blob([VCARD], { type: 'text/vcard;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = FILENAME;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
    toast('已下载 ' + FILENAME + '，打开文件即可加入通讯录');
  }

  /* ---- 语言切换（单文件版同样可用） ---- */
  var LANG_KEY = 'card:lang';
  var originalTexts = new WeakMap();

  function collectTextNodes() {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (/^(SCRIPT|STYLE|OPTION|TEXTAREA)$/.test(parent.tagName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var list = [];
    var node;
    while ((node = walker.nextNode())) list.push(node);
    return list;
  }

  function applyLang(code) {
    var base = (window.I18N && window.I18N.dict[code]) || {};
    var extra = (window.I18N && window.I18N.extra && window.I18N.extra[code]) || {};
    collectTextNodes().forEach(function (node) {
      if (!originalTexts.has(node)) originalTexts.set(node, node.nodeValue);
      var source = originalTexts.get(node);
      var key = source.trim();
      var hit = extra[key] || base[key];
      node.nodeValue = hit ? source.replace(key, function () { return hit; }) : source;
    });
    document.documentElement.lang = code;
    document.documentElement.dir = (window.I18N && window.I18N.rtl.indexOf(code) >= 0) ? 'rtl' : 'ltr';
  }

  function initLang() {
    if (!window.I18N) return;

    var btn = document.getElementById('langBtn');
    var menu = document.getElementById('langMenu');
    var label = document.getElementById('langCurrent');
    if (!btn || !menu || !label) return;

    menu.innerHTML = '';   // 单文件版快照里已有一份菜单，先清空避免重复
    var codes = window.I18N.langs.map(function (item) { return item.code; });

    window.I18N.langs.forEach(function (lang) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'langmenu__item';
      item.dataset.code = lang.code;
      item.setAttribute('role', 'option');

      var name = document.createElement('span');
      name.textContent = lang.name;

      var tag = document.createElement('em');
      tag.textContent = lang.code.toUpperCase();

      item.appendChild(name);
      item.appendChild(tag);
      menu.appendChild(item);
    });

    var saved = '';
    try { saved = localStorage.getItem(LANG_KEY) || ''; } catch (e) { /* 忽略 */ }
    var browser = String(navigator.language || 'zh').slice(0, 2).toLowerCase();
    var initial = codes.indexOf(saved) >= 0 ? saved : (codes.indexOf(browser) >= 0 ? browser : 'zh');

    function closeMenu(returnFocus) {
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (returnFocus) btn.focus();
    }

    function openMenu() {
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      var target = menu.querySelector('.is-active') || menu.firstElementChild;
      if (target) target.focus();
    }

    function setLang(code, opts) {
      var focusButton = !opts || opts.focus !== false;
      var lang = window.I18N.langs.filter(function (item) { return item.code === code; })[0];

      applyLang(code);
      label.textContent = lang ? lang.name : code;

      Array.prototype.forEach.call(menu.children, function (child) {
        var on = child.dataset.code === code;
        child.classList.toggle('is-active', on);
        child.setAttribute('aria-selected', String(on));
      });

      try { localStorage.setItem(LANG_KEY, code); } catch (e) { /* 忽略 */ }
      closeMenu(focusButton);
      fitName();
    }

    btn.addEventListener('click', function () {
      if (menu.hidden) openMenu();
      else closeMenu(false);
    });

    menu.addEventListener('click', function (event) {
      var item = event.target.closest ? event.target.closest('.langmenu__item') : null;
      if (item) setLang(item.dataset.code);
    });

    document.addEventListener('click', function (event) {
      if (menu.hidden) return;
      if (btn.contains(event.target) || menu.contains(event.target)) return;
      closeMenu(false);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !menu.hidden) closeMenu(true);
    });

    menu.addEventListener('keydown', function (event) {
      var items = Array.prototype.slice.call(menu.children);
      var index = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        items[(index + 1) % items.length].focus();
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        items[(index - 1 + items.length) % items.length].focus();
      }
    });

    setLang(initial, { focus: false });
  }

  /* 姓名按可用宽度自动缩放：任何语言都保持一行 */
  function fitName() {
    var name = document.getElementById('personName');
    if (!name) return;

    name.style.fontSize = '';
    name.style.whiteSpace = 'nowrap';

    var base = parseFloat(window.getComputedStyle(name).fontSize) || 40;
    var avail = name.clientWidth || (name.parentElement && name.parentElement.clientWidth) || 0;
    if (!avail) return;

    var natural = name.scrollWidth;
    if (natural <= avail + 1) return;

    var size = Math.floor(base * avail / natural);
    if (size < 22) {
      name.style.whiteSpace = 'normal';
      name.style.fontSize = '22px';
      return;
    }
    name.style.fontSize = size + 'px';
  }

  window.fitCardName = fitName;
  window.addEventListener('resize', function () { window.setTimeout(fitName, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitName).catch(function () {});

  /* 统一委托：联系方式行、报价卡 Copy、Save contact card、复制名片信息 */
  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var copyEl = target.closest('[data-copy]');
    if (copyEl) { copyValue(copyEl.dataset.copy, copyEl); return; }

    var saveEl = target.closest('[data-save="vcard"], #saveBtn');
    if (saveEl) { saveVCard(); return; }

    var infoEl = target.closest('[data-copy-card]');
    if (infoEl) copyValue(CARD_INFO, null);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLang);
  } else {
    initLang();
  }
})();
</script>
"""


def main():
    snapshot_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', '_verify', 'snapshot.json')
    out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'plasroot-card.html')

    snap = json.loads(read(snapshot_path))
    html = snap['html']
    css = read(os.path.join(ROOT, 'css', 'style.css'))

    # 1) 字体：标题字体（Barlow Condensed）内联，保证版式不走样；
    #    正文字体 Inter 丢掉，改用系统无衬线，省 ~40KB
    css = inline_fonts(css)
    if snap.get('vcardPng'):
        css += (
            '\n/* 单文件版：二维码用预渲染 PNG 代替 canvas */\n'
            '#qrImg{display:block;width:100%;max-width:218px;height:auto;image-rendering:pixelated}\n'
            '@media (min-width:880px){#qrImg{max-width:182px}}\n'
        )

    # 2) 外链资源与脚本改为内联
    html = re.sub(r'\s*<link rel="manifest"[^>]*>', '', html)
    html = re.sub(r'\s*<link rel="icon"[^>]*>', '', html)
    html = re.sub(r'\s*<link rel="apple-touch-icon"[^>]*>', '', html)
    html = re.sub(r'\s*<link rel="preload"[^>]*>', '', html)
    html = re.sub(
        r'<link[^>]*rel="stylesheet"[^>]*>',
        lambda _m: '<style>\n' + css + '\n</style>',
        html,
        count=1,
    )
    html = re.sub(r'\s*<script src="[^"]+"></script>', '', html)

    # 3) 二维码：canvas 换成预渲染 PNG（无 JS 也能看见）
    canvas_tag = re.search(r'<canvas[^>]*id="qrCanvas"[^>]*>\s*</canvas>', html)
    if canvas_tag and snap.get('vcardPng'):
        qr_w, qr_h = png_size(snap['vcardPng'])
        img_tag = ('<img id="qrImg" src="' + snap['vcardPng'] +
                   '" width="%d" height="%d" alt="联系人二维码" decoding="async">' % (qr_w, qr_h))
        html = html.replace(canvas_tag.group(0), img_tag)

    # 4) 头像与品牌标记转 base64
    html = re.sub(r'(<img id="avatar"[^>]*src=")[^"]*(")',
                  lambda m: m.group(1) + avatar_data_uri() + m.group(2), html)

    # 品牌标：新 logo 是 PNG，旧版是 SVG，两种都兼容
    for name in ('brand-mark.png', 'logo-mark.svg'):
        path = os.path.join(ROOT, 'assets', name)
        if not os.path.exists(path):
            continue
        mime = 'image/svg+xml' if name.endswith('.svg') else 'image/png'
        with open(path, 'rb') as fh:
            uri = 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode('ascii'))
        html = html.replace('src="assets/' + name + '"', 'src="' + uri + '"')
    html = html.replace('data-sw="ready"', 'data-sw="standalone"')

    # 4c) 单文件版是发给客户的成品，去掉「填写联系方式」管理面板
    html = re.sub(r'<section class="editor"[\s\S]*?</section>\s*', '', html)

    # 5) 页脚：没有 Service Worker，替换状态文案并移除相关按钮
    html = re.sub(r'<button[^>]*id="updateBtn"[^>]*>.*?</button>', '', html, flags=re.S)
    html = re.sub(r'<button[^>]*id="refreshBtn".*?</button>', '', html, flags=re.S)
    html = re.sub(r'(<span id="swText">)[^<]*(</span>)', r'\1单文件版 · 断网也能看\2', html)
    html = re.sub(r'\s*<button[^>]*id="installBtn"[^>]*>[^<]*</button>', '', html)

    # 6) 交互脚本
    script = (SCRIPT
              .replace('__VCARD__', json.dumps(snap['vcard'], ensure_ascii=False))
              .replace('__FILENAME__', json.dumps(snap['fileName'], ensure_ascii=False))
              .replace('__CARD_INFO__', json.dumps(snap.get('cardInfo', ''), ensure_ascii=False)))
    i18n_js = read(os.path.join(ROOT, 'js', 'i18n.js')) + '\n' + read(os.path.join(ROOT, 'js', 'i18n-extra.js'))
    html = html.replace('</body>', '<script>\n' + i18n_js + '\n</script>\n' + script + '</body>')

    with open(out_path, 'w', encoding='utf-8') as fh:
        fh.write(html)

    size_kb = len(html.encode('utf-8')) / 1024
    print('written:', out_path, '| %.1f KB' % size_kb)


if __name__ == '__main__':
    main()
