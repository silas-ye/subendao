/* =========================================================================
 * app.js — 渲染、交互、二维码、vCard、PWA 注册
 * 数据全部来自 js/config.js，本文件不需要逐字改。
 * ========================================================================= */
(function () {
  'use strict';

  var CARD = window.CARD;
  if (!CARD) return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };
  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* ---------------- 小工具 ---------------- */
  var toastTimer = 0;
  function toast(message) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2600);
  }

  function icon(id) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + id);
    use.setAttribute('xlink:href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  function resolve(path) {
    return path.split('.').reduce(function (acc, key) {
      return acc && acc[key] !== undefined ? acc[key] : undefined;
    }, CARD);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ---------------- 文本绑定 ---------------- */
  function bindText() {
    $$('[data-bind]').forEach(function (node) {
      var value = resolve(node.getAttribute('data-bind'));
      if (value) node.textContent = value;
    });

    var p = CARD.person || {};
    var c = CARD.contact || {};
    var avatar = $('#avatar');
    if (avatar) avatar.alt = (p.name || '') + ' 的头像';

    /* 电话/WhatsApp 没填就整颗按钮收起来，避免出现点到空链接的按钮 */
    var callBtn = $('#callBtn');
    if (callBtn) {
      if (c.phone && c.phone.e164) {
        callBtn.href = 'tel:' + c.phone.e164;
        callBtn.hidden = false;
      } else {
        callBtn.hidden = true;
      }
    }
    var waBtn = $('#waBtn');
    if (waBtn) {
      if (c.whatsapp && c.whatsapp.number) {
        waBtn.href = 'https://wa.me/' + c.whatsapp.number;
        waBtn.hidden = false;
      } else {
        waBtn.hidden = true;
      }
    }


    /* 数据条右侧「复制名片信息」：一次复制 WhatsApp / WeChat / Email / Phone */
    var actions = $('#statsAction');
    if (actions && !$('#copyCardBtn')) {
      var btn = el('button', 'btn');
      btn.type = 'button';
      btn.id = 'copyCardBtn';
      btn.dataset.copyCard = '1';   // 单文件版靠这个属性触发同款复制
      btn.appendChild(icon('i-copy'));
      btn.appendChild(document.createTextNode('复制名片信息'));
      btn.addEventListener('click', function () { copyCardInfo(); });
      actions.appendChild(btn);
    }

    document.title = (p.name || '电子名片') + ' — ' + (p.company || '') + ' 电子名片';

    if (CARD.meta && CARD.meta.themeColor) {
      var meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', CARD.meta.themeColor);
    }
    var ver = $('#verText');
    if (ver && CARD.meta) ver.textContent = CARD.meta.version;
    var year = $('#year');
    if (year) year.textContent = String(new Date().getFullYear());
  }

  /* ---------------- 数据条 / 事实表 / 标签 ---------------- */
  function renderLists() {
    var stats = $('#stats');
    if (stats) {
      (CARD.stats || []).forEach(function (item) {
        var li = el('li');
        li.appendChild(el('b', null, item.value));
        li.appendChild(el('span', null, item.label));
        stats.appendChild(li);
      });
    }

    var facts = $('#facts');
    if (facts) {
      (CARD.facts || []).forEach(function (item) {
        facts.appendChild(el('dt', null, item.k));
        facts.appendChild(el('dd', null, item.v));
      });
    }

    var badges = $('#badges');
    if (badges) {
      (CARD.badges || []).forEach(function (item) { badges.appendChild(el('span', null, item)); });
    }

    var chips = $('#chips');
    if (chips) {
      (CARD.capabilities || []).forEach(function (item) { chips.appendChild(el('li', null, item)); });
    }

    var bio = $('#bio');
    if (bio && CARD.person.bio) bio.textContent = CARD.person.bio;
  }

  /* ---------------- 联系方式 ---------------- */
  function renderContacts() {
    var list = $('#contactRows');
    if (!list) return;

    (CARD.contactItems || []).forEach(function (item) {
      if (!item.value) return; // 空值行不渲染
      var li = el('li', 'row');

      var iconBox = el('span', 'row__icon');
      iconBox.appendChild(icon('i-' + item.icon));
      li.appendChild(iconBox);

      var body = el('div');
      body.appendChild(el('div', 'row__label', item.label));

      var value;
      if (item.href) {
        value = el('a', 'row__value', item.value);
        value.href = item.href;
        if (/^https?:/i.test(item.href)) {
          value.target = '_blank';
          value.rel = 'noopener';
        }
      } else {
        value = el('span', 'row__value', item.value);
      }
      body.appendChild(value);
      li.appendChild(body);


      list.appendChild(li);
    });

    /* 电话邮箱未填时不再插入「待补充」占位行，下面那行 hint 已经说明了入口 */
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* 忽略 */ }
    ta.remove();
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
    }
    legacyCopy(text);
    return Promise.resolve();
  }

  function initCopy() {
    document.addEventListener('click', function (event) {
      var btn = event.target.closest ? event.target.closest('.row__copy') : null;
      if (!btn) return;
      var value = btn.dataset.copy;
      if (!value) return;
      copyText(value).then(function () {
        var original = btn.firstChild;
        btn.classList.add('is-done');
        btn.replaceChildren(icon('i-check'));
        toast('已复制：' + value);
        setTimeout(function () {
          btn.classList.remove('is-done');
          if (original) btn.replaceChildren(original);
        }, 1400);
      });
    });
  }

  /* ---------------- 复制整张名片 ---------------- */
  function copyCardInfo() {
    var c = CARD.contact || {};
    var todo = '待补充';
    var wa = ((c.whatsapp && c.whatsapp.display) || '').trim();
    var wc = (c.wechat || '').trim();
    var em = (c.email || '').trim();
    var ph = ((c.phone && c.phone.display) || '').trim();

    /* 固定输出四个渠道，没填的显示「待补充」，和卡片上的状态一致 */
    var lines = [
      'WHATSAPP: ' + (wa || todo),
      'WECHAT: ' + (wc || todo),
      'EMAIL: ' + (em || todo),
      'PHONE / CALL: ' + (ph || todo),
    ];

    return copyText(lines.join('\n')).then(function () {
      toast('已复制，可直接粘贴发送');
    });
  }

  /* ---------------- 04 报价区 ---------------- */
  function stripProtocol(url) {
    return String(url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
  }

  function renderQuote() {
    var grid = $('#quoteCards');
    var cta = $('#quoteCta');
    if (!grid) return;

    var c = CARD.contact || {};
    var wa = c.whatsapp || {};
    var tel = c.phone || {};

    var cards = [
      {
        label: 'WHATSAPP', icon: 'wa', action: 'Chat', canCopy: true,
        value: wa.number ? wa.display : '',
        href: wa.number ? 'https://wa.me/' + wa.number : '',
        copy: wa.number ? '+' + wa.number : '',
      },
      { label: 'WECHAT', icon: 'chat', value: c.wechat || '', action: '', copy: c.wechat || '', canCopy: true },
      {
        label: 'EMAIL', icon: 'mail', action: 'Write', canCopy: true,
        value: c.email || '',
        href: c.email ? 'mailto:' + c.email : '',
        copy: c.email || '',
      },
      {
        label: 'PHONE / CALL', icon: 'phone', action: 'Call', canCopy: true,
        value: tel.display || '',
        href: tel.e164 ? 'tel:' + tel.e164 : '',
        copy: tel.e164 || '',
      },
      {
        label: 'ONLINE SHOWROOM', icon: 'globe', action: 'Open showroom', wide: true,
        value: stripProtocol(c.website),
        href: c.website || '',
      },
    ];

    cards.forEach(function (item) {
      var todo = !item.value;
      var card = el('article', 'qcard' + (item.wide ? ' qcard--wide' : '') + (todo ? ' qcard--todo' : ''));

      var head = el('div', 'qcard__head');
      head.appendChild(el('span', 'qcard__label', item.label));

      if (item.canCopy) {
        /* 右上角一键复制：有值可点，待补充时置灰不可点 */
        var copyIcon = el('button', 'qcard__copy');
        copyIcon.type = 'button';
        copyIcon.disabled = todo;
        copyIcon.title = todo ? '待补充，暂无可复制内容' : '复制 ' + item.label;
        copyIcon.setAttribute('aria-label', copyIcon.title);
        copyIcon.appendChild(icon('i-copy'));
        if (!todo) {
          copyIcon.dataset.copy = item.copy;
          copyIcon.addEventListener('click', function (event) {
            event.stopPropagation();
            copyText(item.copy).then(function () { toast('已复制：' + item.copy); });
          });
        }
        head.appendChild(copyIcon);
      } else {
        var iconBox = el('span', 'qcard__icon');
        iconBox.appendChild(icon('i-' + item.icon));
        head.appendChild(iconBox);
      }
      card.appendChild(head);

      card.appendChild(el('p', 'qcard__value', todo ? '待补充' : item.value));

      if (!todo) {
        /* Chat / Write / Call 三个小按钮已取消，卡片内只保留右上角一键复制 */
        var btns = el('div', 'qcard__btns');

        if (item.wide) {
          var saveBtn = el('button', 'mini', 'Save contact card');
          saveBtn.type = 'button';
          saveBtn.dataset.save = 'vcard';
          saveBtn.addEventListener('click', function () {
            window.VCard.save(CARD).then(function (result) {
              toast(result === 'shared' ? '已打开系统面板，选择通讯录保存' : '已下载 ' + window.VCard.fileName(CARD));
            });
          });
          btns.appendChild(saveBtn);
        }

        if (btns.firstChild) card.appendChild(btns);
      }

      grid.appendChild(card);
    });

    /* 左侧按钮：始终渲染两个固定入口；缺失数据的先置灰占位，补上后自动变成可点链接 */
    if (cta) {
      var items = [
        {
          label: 'WhatsApp me',
          icon: 'wa',
          href: wa.number ? 'https://wa.me/' + String(wa.number).replace(/[^0-9]/g, '') : '',
          ready: !!wa.number
        },
        {
          label: 'Email',
          icon: 'mail',
          href: c.email ? 'mailto:' + c.email : '',
          ready: !!c.email
        }
      ];
      if (c.website) items.push({ label: 'Online showroom', icon: 'globe', href: c.website, ready: true });

      items.forEach(function (item) {
        var node;
        if (item.ready) {
          node = el('a', 'btn btn--paper');
          node.href = item.href;
          if (/^https?:/i.test(item.href)) {
            node.target = '_blank';
            node.rel = 'noopener';
          }
        } else {
          node = el('span', 'btn btn--paper is-pending');
          node.setAttribute('aria-disabled', 'true');
          node.setAttribute('title', '未补充，暂不可点');
        }
        node.appendChild(icon('i-' + item.icon));
        node.appendChild(document.createTextNode(item.label));
        cta.appendChild(node);
      });
    }

    /* 报价区自带的小二维码（和主名片同内容，尺寸更小） */
    var mini = $('#qrMini');
    if (mini && window.MiniQR) {
      try {
        window.MiniQR.render(mini, window.VCard.build(CARD, { compact: true }), {
          level: 'M', pixelSize: 320, margin: 2, light: '#ffffff', dark: '#0e0d0b',
        });
      } catch (e) { /* 内容过长时跳过 */ }
    }
  }

  /* ---------------- 二维码（只放联系人 vCard） ---------------- */
  function paintQR() {
    var canvas = $('#qrCanvas');
    if (!canvas || !window.MiniQR) return;

    var payload = window.VCard.build(CARD, { compact: true });
    var qr;
    try {
      qr = window.MiniQR.render(canvas, payload, {
        level: 'M',
        pixelSize: 720,
        margin: 4,
        light: '#ffffff',
        dark: '#0e0d0b',
      });
    } catch (e) {
      $('#qrMeta').textContent = '内容过长，二维码未生成';
      return;
    }

    $('#qrMeta').textContent = 'V' + qr.version + ' · ' + qr.size + '×' + qr.size + ' · EC ' + qr.level;
  }

  /* ---------------- 保存联系人 ---------------- */
  function initSave() {
    var btn = $('#saveBtn');
    if (!btn) return;

    btn.addEventListener('click', function () {
      btn.disabled = true;
      window.VCard.save(CARD)
        .then(function (result) {
          if (result === 'shared') {
            toast('已打开系统面板，选择「通讯录 / Contacts」即可保存');
          } else if (result === 'downloaded') {
            toast('已下载 ' + window.VCard.fileName(CARD) + '，打开文件即可加入通讯录');
          }
        })
        .catch(function () {
          toast('保存失败，请长按二维码或手动复制联系方式');
        })
        .then(function () { btn.disabled = false; });
    });
  }

  /* ---------------- 在线状态 ---------------- */
  function paintNet() {
    var online = navigator.onLine;
    var pill = $('#netPill');
    if (pill) pill.dataset.online = String(online);
    var label = $('#netText');
    if (label) label.textContent = online ? 'ONLINE' : 'OFFLINE · 已缓存';
  }

  /* ---------------- PWA / Service Worker ---------------- */
  function setSwText(text) {
    var node = $('#swText');
    if (node) node.textContent = text;
  }

  function showUpdate(worker) {
    var btn = $('#updateBtn');
    if (!btn) return;
    btn.hidden = false;
    btn.onclick = function () {
      btn.disabled = true;
      btn.textContent = '正在更新…';
      worker.postMessage({ type: 'SKIP_WAITING' });
    };
  }

  function registerSW() {
    if (!('serviceWorker' in navigator)) {
      document.documentElement.dataset.sw = 'unsupported';
      setSwText('当前环境不支持离线缓存');
      return;
    }
    if (location.protocol === 'file:') {
      document.documentElement.dataset.sw = 'insecure';
      setSwText('用本地服务器或 HTTPS 打开才能离线');
      return;
    }

    navigator.serviceWorker
      .register('sw.js')
      .then(function (reg) {
        document.documentElement.dataset.sw = 'ready';
        setSwText('离线缓存已就绪 · 断网可查看');
        if (reg.waiting) showUpdate(reg.waiting);

        /* 每次打开都主动查一次更新：不然浏览器可能几小时都不去取新的 sw.js */
        reg.update().catch(function () { /* 离线时忽略 */ });

        reg.addEventListener('updatefound', function () {
          var installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', function () {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdate(installing);
            }
          });
        });
      })
      .catch(function (err) {
        document.documentElement.dataset.sw = 'error';
        setSwText('离线缓存未启用（需 HTTPS）');
        console.warn('[sw] 注册失败：', err);
      });

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      location.reload();
    });
  }

  function initInstall() {
    var deferred = null;
    var btn = $('#installBtn');

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferred = event;
      if (btn) btn.hidden = false;
    });

    if (btn) {
      btn.addEventListener('click', function () {
        if (!deferred) {
          toast('请用浏览器菜单里的「添加到主屏幕 / 安装应用」');
          return;
        }
        deferred.prompt();
        deferred.userChoice.then(function (choice) {
          if (choice.outcome === 'accepted') toast('已添加到桌面');
          deferred = null;
          btn.hidden = true;
        });
      });
    }

    window.addEventListener('appinstalled', function () {
      if (btn) btn.hidden = true;
      toast('已安装到桌面，可像 App 一样打开');
    });
  }

  function initRefresh() {
    var btn = $('#refreshBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (!window.confirm('将清空离线缓存并重新下载页面资源，确定继续？')) return;
      var jobs = [];
      if (window.caches) {
        jobs.push(caches.keys().then(function (keys) {
          return Promise.all(keys.map(function (key) { return caches.delete(key); }));
        }));
      }
      if (navigator.serviceWorker) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all(regs.map(function (reg) { return reg.unregister(); }));
        }));
      }
      Promise.all(jobs).then(function () { location.reload(); }, function () { location.reload(); });
    });
  }

  /* ---------------- 可选：访问密码 ---------------- */
  function sha256(text) {
    if (window.crypto && window.crypto.subtle) {
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        return Array.prototype.map
          .call(new Uint8Array(buf), function (byte) { return byte.toString(16).padStart(2, '0'); })
          .join('');
      });
    }
    return Promise.resolve('');
  }

  function initGate() {
    var lock = CARD.lock || {};
    var gate = $('#gate');
    if (!gate || !lock.enabled) return;

    if (sessionStorage.getItem('card:unlocked') === '1') return;

    if (lock.title) $('#gateTitle').textContent = lock.title;
    if (lock.hint) $('#gateHint').textContent = lock.hint;
    gate.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { $('#gateInput').focus(); }, 120);

    $('#gateForm').addEventListener('submit', function (event) {
      event.preventDefault();
      var value = $('#gateInput').value.trim();
      var err = $('#gateErr');
      if (!value) {
        err.textContent = '请输入密码';
        return;
      }
      if (!lock.hash) {
        err.textContent = '未配置密码哈希，请先写入 config.lock.hash';
        return;
      }
      sha256(value).then(function (hash) {
        if (hash && hash === String(lock.hash).toLowerCase()) {
          sessionStorage.setItem('card:unlocked', '1');
          gate.hidden = true;
          document.body.style.overflow = '';
          toast('已解锁，本页仅在当前标签页有效');
        } else {
          err.textContent = '密码不正确，请重试';
          $('#gateInput').select();
        }
      });
    });
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    bindText();
    renderLists();
    renderContacts();
    initCopy();
    initSave();
    paintQR();
    renderQuote();
    initGate();
    paintNet();
    initInstall();
    initRefresh();
    registerSW();
    initLang();
    fitCardValues();   // 联系方式数值按宽度自适应，长邮箱也能单行

    window.addEventListener('online', paintNet);
    window.addEventListener('offline', paintNet);
    document.documentElement.dataset.ready = 'true';
  }

  /* ---------------- 语言切换 ---------------- */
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
      },
    });
    var list = [];
    var node;
    while ((node = walker.nextNode())) list.push(node);
    return list;
  }

  /* 以「中文原文」为 key 逐节点替换；原始文本存在 WeakMap 里，来回切换不会串味 */
  /* 标题与无障碍标签不在文本节点里，语言切换后需要单独更新 */
  function localizeMeta(base, extra) {
    function t(str) { return extra[str] || base[str] || str; }
    var nameEl = document.getElementById('personName');
    var name = nameEl ? nameEl.textContent.trim() : '';
    var company = (window.CARD && CARD.person && CARD.person.company) || '';
    var suffix = t('电子名片');
    document.title = (name || suffix) + (company ? ' — ' + company : '') + ' ' + suffix;

    var todoMsg = t('待补充，暂无可复制内容');
    var copyPrefix = t('复制 ');
    Array.prototype.forEach.call(document.querySelectorAll('.qcard__copy'), function (btn) {
      var card = btn.closest('.qcard');
      var labelEl = card ? card.querySelector('.qcard__label') : null;
      var msg = btn.disabled ? todoMsg : copyPrefix + (labelEl ? labelEl.textContent.trim() : '');
      btn.title = msg;
      btn.setAttribute('aria-label', msg);
    });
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
    localizeMeta(base, extra);
  }

  function initLang() {
    if (!window.I18N) return;

    var btn = $('#langBtn');
    var menu = $('#langMenu');
    var label = $('#langCurrent');
    if (!btn || !menu || !label) return;

    menu.innerHTML = '';   // 单文件版快照里已有一份菜单，先清空避免重复
    var codes = window.I18N.langs.map(function (item) { return item.code; });

    /* 菜单项由词典生成，加语言只需要改 i18n.js */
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
    try { saved = window.localStorage.getItem(LANG_KEY) || ''; } catch (e) { /* 忽略 */ }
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

      try { window.localStorage.setItem(LANG_KEY, code); } catch (e) { /* 忽略 */ }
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

  /* 姓名按可用宽度自动缩放：任何语言都保持一行，不折行也不溢出 */
  function fitName() {
    var name = document.getElementById('personName');
    if (!name) return;

    name.style.fontSize = '';
    name.style.whiteSpace = 'nowrap';

    var base = parseFloat(window.getComputedStyle(name).fontSize) || 40;
    var avail = name.clientWidth || (name.parentElement && name.parentElement.clientWidth) || 0;
    if (!avail) return;

    var natural = name.scrollWidth;
    if (natural <= avail + 1) return;   // 放得下就不动

    var size = Math.floor(base * avail / natural);
    if (size < 22) {
      name.style.whiteSpace = 'normal';   // 极窄屏宁可折行也别缩成针尖
      name.style.fontSize = '22px';
      return;
    }
    name.style.fontSize = size + 'px';
  }

  window.fitCardName = fitName;

  /* 联系方式数值：长邮箱/长号码按宽度缩字号，保证在卡片里单行显示 */
  function fitCardValues() {
    var nodes = document.querySelectorAll('.qcard__value');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      el.style.fontSize = '';
      el.style.whiteSpace = 'nowrap';

      var base = parseFloat(window.getComputedStyle(el).fontSize) || 15;
      var avail = el.clientWidth;
      if (!avail) continue;

      var natural = el.scrollWidth;
      if (natural <= avail + 1) continue;

      var size = Math.floor((base * avail / natural) * 10) / 10;
      if (size < 11) {                     // 实在放不下才允许折行
        el.style.whiteSpace = '';
        el.style.fontSize = '11px';
        continue;
      }
      el.style.fontSize = size + 'px';
    }
  }

  window.fitCardValues = fitCardValues;

  var fitTimer = 0;
  window.addEventListener('resize', function () {
    window.clearTimeout(fitTimer);
    fitTimer = window.setTimeout(function () {
      fitName();
      fitCardValues();
    }, 120);
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { fitName(); fitCardValues(); }).catch(function () { /* 忽略 */ });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
