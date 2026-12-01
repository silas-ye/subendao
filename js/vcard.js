/* =========================================================================
 * vcard.js — 由 config 生成 vCard 3.0
 *   VCard.build(card, { compact: true })  → 二维码用的精简版（短、易扫）
 *   VCard.build(card)                     → 下载用的完整版（含地址、备注、社交）
 *   VCard.save(card)                      → 手机走系统分享面板，桌面走下载
 * 兼容性说明：vCard 3.0 是目前 iOS 通讯录 / Android 联系人 / Outlook 通吃最好的版本；
 * 换行必须是 CRLF，否则部分客户端会只读进第一行。
 * ========================================================================= */
(function (global) {
  'use strict';

  var CRLF = '\r\n';

  /* RFC 6350 §3.4：反斜杠、分号、逗号、换行都要转义 */
  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  /* RFC 6350 §3.2：超过 75 字节要折行，续行以空格开头；不要从 UTF-8 字符中间切开 */
  function utf8Len(ch) {
    var code = ch.codePointAt(0);
    if (code < 0x80) return 1;
    if (code < 0x800) return 2;
    if (code < 0x10000) return 3;
    return 4;
  }

  function fold(line) {
    if (line.length <= 75 && /^[\x00-\x7f]*$/.test(line)) return line;
    var chars = Array.from(line);
    var out = [];
    var current = '';
    var bytes = 0;
    for (var i = 0; i < chars.length; i++) {
      var size = utf8Len(chars[i]);
      if (bytes + size > 75) {
        out.push(current);
        current = ' ';
        bytes = 1;
      }
      current += chars[i];
      bytes += size;
    }
    out.push(current);
    return out.join(CRLF);
  }

  function revStamp(date) {
    var d = date || new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return (
      d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z'
    );
  }

  /* 从 "Chongqing, China" 这样的字符串里拆出城市/国家，写进 ADR */
  function splitAddress(location) {
    if (!location) return null;
    var parts = String(location).split(',');
    var city = (parts[0] || '').trim();
    var country = (parts[1] || '').trim();
    return { city: city, country: country };
  }

  function build(card, options) {
    var opts = options || {};
    var compact = !!opts.compact;
    var p = card.person || {};
    var c = card.contact || {};
    var lines = [];

    lines.push('BEGIN:VCARD');
    lines.push('VERSION:3.0');
    if (!compact) lines.push('PRODID:-//offline-business-card//ZH//');

    lines.push('N:' + esc(p.familyName || '') + ';' + esc(p.givenName || '') + ';;;');
    lines.push('FN:' + esc(p.name || [p.givenName, p.familyName].filter(Boolean).join(' ')));
    if (p.company) {
      /* 精简版（二维码）省略部门，少 20 字节就能让二维码小一圈 */
      lines.push('ORG:' + esc(p.company) + (!compact && p.department ? ';' + esc(p.department) : ''));
    }
    if (p.title) lines.push('TITLE:' + esc(p.title));
    if (p.role && !compact) lines.push('ROLE:' + esc(p.role));

    if (c.phone && c.phone.e164) {
      lines.push('TEL;TYPE=CELL,VOICE:' + esc(c.phone.e164));
    }
    if (c.email) {
      /* 精简版省略 TYPE 参数：3.0 默认即 INTERNET，可省 13 字节，让二维码少一圈 */
      lines.push(compact ? 'EMAIL:' + esc(c.email) : 'EMAIL;TYPE=INTERNET,WORK:' + esc(c.email));
    }
    if (compact) {
      lines.push('END:VCARD');
      return lines.map(fold).join(CRLF) + CRLF;
    }

    if (c.website) lines.push('URL:' + esc(c.website));
    var addr = splitAddress(p.location);
    if (addr) lines.push('ADR;TYPE=WORK:;;' + esc(addr.city) + ';;;' + esc(addr.country));

    var note = [];
    if (c.wechat) note.push('WeChat: ' + c.wechat);
    if (c.whatsapp && c.whatsapp.number) note.push('WhatsApp: +' + c.whatsapp.number);
    if (p.bio) note.push(p.bio);
    if (note.length) lines.push('NOTE:' + esc(note.join(' | ')));

    if (c.whatsapp && c.whatsapp.number) {
      lines.push('X-SOCIALPROFILE;TYPE=whatsapp:https://wa.me/' + c.whatsapp.number);
    }
    lines.push('REV:' + revStamp());
    lines.push('END:VCARD');
    return lines.map(fold).join(CRLF) + CRLF;
  }

  function fileName(card) {
    var p = card.person || {};
    var base = (p.name || 'contact') + (p.companyShort ? '-' + p.companyShort : '');
    return base.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-') + '.vcf';
  }

  function toBlob(card) {
    return new Blob([build(card)], { type: 'text/vcard;charset=utf-8' });
  }

  function download(card) {
    var url = URL.createObjectURL(toBlob(card));
    var a = document.createElement('a');
    a.href = url;
    a.download = fileName(card);
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 2000);
    return 'downloaded';
  }

  /* 返回 'shared' | 'downloaded' | 'cancelled'，由调用方决定弹什么提示 */
  function save(card) {
    var isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    /* 手机上优先调系统分享面板：iOS 可直接「存储到通讯录」，比下载文件顺手 */
    if (isMobile && global.File && navigator.canShare) {
      try {
        var file = new File([toBlob(card)], fileName(card), { type: 'text/vcard' });
        if (navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: card.person.name }).then(
            function () { return 'shared'; },
            function (err) {
              if (err && err.name === 'AbortError') return 'cancelled';
              return download(card);
            }
          );
        }
      } catch (e) {
        /* 老浏览器没有 File 构造器，直接走下载 */
      }
    }

    return Promise.resolve(download(card));
  }

  global.VCard = { build: build, save: save, fileName: fileName };
})(window);
