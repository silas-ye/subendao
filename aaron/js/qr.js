/* =========================================================================
 * qr.js — 无依赖二维码编码器（Byte 模式，版本 1–40，L/M/Q/H 四档纠错）
 * 依赖：js/qr-tables.js（ISO/IEC 18004 的纠错块表与定位图案坐标）
 * 为什么自己写：离线名片不能依赖 CDN，二维码必须在断网时也能现场生成。
 * ========================================================================= */
(function (global) {
  'use strict';

  /* 纠错等级：格式信息比特（L=01 M=00 Q=11 H=10）与表索引 */
  var FORMAT_BITS = [1, 0, 3, 2];
  var LEVEL_INDEX = { L: 0, M: 1, Q: 2, H: 3 };

  var G15 = 0x537;        // x^10+x^8+x^5+x^4+x^2+x+1
  var G15_MASK = 0x5412;
  var G18 = 0x1f25;       // x^12+x^11+x^10+x^9+x^8+x^5+x^2+1

  /* ---------- GF(256)，本原多项式 0x11D ---------- */
  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  /* 生成多项式 (x - a^0)(x - a^1)...(x - a^(n-1))，系数高位在前 */
  function genPoly(n) {
    var poly = [1];
    for (var i = 0; i < n; i++) {
      var next = new Array(poly.length + 1).fill(0);
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  /* Reed-Solomon 余数（即纠错码字） */
  function rsEncode(data, ecLen) {
    var gen = genPoly(ecLen);
    var res = new Uint8Array(ecLen);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      if (factor !== 0) {
        for (var j = 0; j < ecLen; j++) res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return res;
  }

  /* ---------- 位流工具 ---------- */
  function toBytes(str) {
    if (global.TextEncoder) return Array.prototype.slice.call(new TextEncoder().encode(str));
    var out = [];
    var s = unescape(encodeURIComponent(str));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function pushBits(bits, value, length) {
    for (var i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  }

  function countBits(version) {
    return version < 10 ? 8 : 16; // Byte 模式的字符计数位宽
  }

  function dataCodewords(version, levelIndex) {
    var spec = QR_BLOCKS[version][levelIndex];
    var total = 0;
    for (var g = 1; g < spec.length; g += 3) total += spec[g] * spec[g + 2];
    return total;
  }

  /* ---------- BCH（格式信息 / 版本信息） ---------- */
  function bchDigit(data) {
    var digit = 0;
    while (data !== 0) {
      digit++;
      data >>>= 1;
    }
    return digit;
  }

  function bchFormat(data) {
    var d = data << 10;
    while (bchDigit(d) - bchDigit(G15) >= 0) d ^= G15 << (bchDigit(d) - bchDigit(G15));
    return ((data << 10) | d) ^ G15_MASK;
  }

  function bchVersion(data) {
    var d = data << 12;
    while (bchDigit(d) - bchDigit(G18) >= 0) d ^= G18 << (bchDigit(d) - bchDigit(G18));
    return (data << 12) | d;
  }

  /* ---------- 掩码 ---------- */
  function maskAt(mask, i, j) {
    switch (mask) {
      case 0: return (i + j) % 2 === 0;
      case 1: return i % 2 === 0;
      case 2: return j % 3 === 0;
      case 3: return (i + j) % 3 === 0;
      case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
      case 5: return ((i * j) % 2) + ((i * j) % 3) === 0;
      case 6: return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
      case 7: return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0;
      default: return false;
    }
  }

  /* ---------- 功能图形 ---------- */
  function placeFinder(m, size, row, col) {
    for (var r = -1; r <= 7; r++) {
      if (row + r < 0 || row + r >= size) continue;
      for (var c = -1; c <= 7; c++) {
        if (col + c < 0 || col + c >= size) continue;
        var dark =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        m[row + r][col + c] = dark;
      }
    }
  }

  function placeFormat(m, size, levelIndex, mask) {
    var bits = bchFormat((FORMAT_BITS[levelIndex] << 3) | mask);
    for (var i = 0; i < 15; i++) {
      var dark = ((bits >> i) & 1) === 1;
      /* 左上竖列 */
      if (i < 6) m[i][8] = dark;
      else if (i < 8) m[i + 1][8] = dark;
      else m[size - 15 + i][8] = dark;
      /* 左上横行 + 右上 + 左下 */
      if (i < 8) m[8][size - i - 1] = dark;
      else if (i < 9) m[8][7] = dark;
      else m[8][14 - i] = dark;
    }
    m[size - 8][8] = true; // 固定黑点
  }

  function placeVersion(m, size, version) {
    if (version < 7) return;
    var bits = bchVersion(version);
    for (var i = 0; i < 18; i++) {
      var dark = ((bits >> i) & 1) === 1;
      m[Math.floor(i / 3)][(i % 3) + size - 11] = dark;
      m[(i % 3) + size - 11][Math.floor(i / 3)] = dark;
    }
  }

  /* ---------- 数据填充（从右下角开始 Z 字形） ---------- */
  function mapData(m, size, codewords, mask) {
    var inc = -1;
    var row = size - 1;
    var bitIndex = 7;
    var byteIndex = 0;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--; // 跳过竖直定时图案
      for (;;) {
        for (var c = 0; c < 2; c++) {
          var j = col - c;
          if (m[row][j] === null) {
            var dark = false;
            if (byteIndex < codewords.length) {
              dark = ((codewords[byteIndex] >>> bitIndex) & 1) === 1;
            }
            if (maskAt(mask, row, j)) dark = !dark;
            m[row][j] = dark;
            bitIndex--;
            if (bitIndex === -1) {
              byteIndex++;
              bitIndex = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || row >= size) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  }

  /* ---------- 掩码罚分（ISO/IEC 18004 §8.8.2） ---------- */
  function penalty(m, size) {
    var score = 0;
    var r, c, run, dark;
    var darkCount = 0;

    for (r = 0; r < size; r++) {
      run = 1;
      dark = m[r][0];
      for (c = 1; c < size; c++) {
        if (m[r][c] === dark) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          dark = m[r][c];
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }

    for (c = 0; c < size; c++) {
      run = 1;
      dark = m[0][c];
      for (r = 1; r < size; r++) {
        if (m[r][c] === dark) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          dark = m[r][c];
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }

    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        var v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
      }
    }

    /* 1011101 前后各 4 个浅色 —— 与定位图案混淆的块 */
    var pat = [true, false, true, true, true, false, true];
    function hit(get) {
      var found = 0;
      /* 图案占 7 格，左右各留 4 格浅色 → 从 i 起共需 15 格，窗口右移不越界 */
      for (var i = 0; i + 14 < size; i++) {
        var okLeft = true;
        var okRight = true;
        for (var k = 0; k < 7; k++) if (get(i + 2 + k) !== pat[k]) { okLeft = okRight = false; break; }
        if (okLeft) for (var l = 0; l < 4; l++) if (get(i + l)) okLeft = false;
        if (okRight) for (var q = 0; q < 4; q++) if (get(i + 9 + q)) okRight = false;
        if (okLeft || okRight) found++;
      }
      return found;
    }
    for (r = 0; r < size; r++) score += 40 * hit(function (i) { return m[r][i]; });
    for (c = 0; c < size; c++) score += 40 * hit(function (i) { return m[i][c]; });

    for (r = 0; r < size; r++) {
      for (c = 0; c < size; c++) if (m[r][c]) darkCount++;
    }
    var total = size * size;
    score += Math.floor(Math.abs((darkCount * 100) / total - 50) / 5) * 10;
    return score;
  }

  /* ---------- 主流程 ---------- */
  function build(text, options) {
    options = options || {};
    var level = LEVEL_INDEX[options.level] !== undefined ? options.level : 'M';
    var li = LEVEL_INDEX[level];
    var bytes = toBytes(String(text));
    var version = 0;
    var i;

    for (i = 1; i <= 40; i++) {
      var capacity = dataCodewords(i, li) * 8;
      var needed = 4 + countBits(i) + bytes.length * 8;
      if (needed <= capacity) {
        version = i;
        break;
      }
    }
    if (!version) throw new Error('QR: 内容超出容量（版本 40 上限）');

    /* 1. 位流：模式 + 字符数 + 数据 + 终止符 + 补齐 */
    var bits = [];
    pushBits(bits, 4, 4);
    pushBits(bits, bytes.length, countBits(version));
    for (i = 0; i < bytes.length; i++) pushBits(bits, bytes[i], 8);

    var capacityBits = dataCodewords(version, li) * 8;
    for (i = 0; i < 4 && bits.length < capacityBits; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var pads = [0xec, 0x11];
    var p = 0;
    while (bits.length < capacityBits) pushBits(bits, pads[p++ % 2], 8);

    var dataCw = [];
    for (i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var b = 0; b < 8; b++) v = (v << 1) | bits[i + b];
      dataCw.push(v);
    }

    /* 2. 分块 + RS 纠错 */
    var spec = QR_BLOCKS[version][li];
    var ecLen = spec[0];
    var blocks = [];
    var offset = 0;
    var maxData = 0;
    for (var g = 1; g < spec.length; g += 3) {
      var count = spec[g];
      var dataLen = spec[g + 2];
      for (var k = 0; k < count; k++) {
        var chunk = dataCw.slice(offset, offset + dataLen);
        offset += dataLen;
        blocks.push({ data: chunk, ec: rsEncode(chunk, ecLen) });
        if (dataLen > maxData) maxData = dataLen;
      }
    }

    /* 3. 交织 */
    var codewords = [];
    for (i = 0; i < maxData; i++) {
      for (var bl = 0; bl < blocks.length; bl++) {
        if (i < blocks[bl].data.length) codewords.push(blocks[bl].data[i]);
      }
    }
    for (i = 0; i < ecLen; i++) {
      for (bl = 0; bl < blocks.length; bl++) codewords.push(blocks[bl].ec[i]);
    }

    /* 4. 建立矩阵：功能图形先占位 */
    var size = version * 4 + 17;
    var base = [];
    for (var r = 0; r < size; r++) base.push(new Array(size).fill(null));

    placeFinder(base, size, 0, 0);
    placeFinder(base, size, size - 7, 0);
    placeFinder(base, size, 0, size - 7);

    var positions = QR_ALIGN[version] || [];
    for (var pr = 0; pr < positions.length; pr++) {
      for (var pc = 0; pc < positions.length; pc++) {
        var ar = positions[pr];
        var ac = positions[pc];
        if (base[ar][ac] !== null) continue;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            base[ar + dr][ac + dc] = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          }
        }
      }
    }
    /* 定时图案最后画：像 v11 的 (30,6) 这类落在第 6 行/列的定位图案必须先占位，
       否则会被「已占用就跳过」的判断误删。 */
    for (i = 8; i < size - 8; i++) {
      if (base[i][6] === null) base[i][6] = i % 2 === 0;
      if (base[6][i] === null) base[6][i] = i % 2 === 0;
    }

    placeVersion(base, size, version);

    /* 5. 逐个掩码试算，取罚分最低者 */
    var best = null;
    var bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var m = base.map(function (row) { return row.slice(); });
      placeFormat(m, size, li, mask);
      mapData(m, size, codewords, mask);
      var score = penalty(m, size);
      if (score < bestScore) {
        bestScore = score;
        best = { modules: m, mask: mask };
      }
    }

    return {
      size: size,
      version: version,
      mask: best.mask,
      level: level,
      codewords: codewords,
      modules: best.modules,
    };
  }

  /* ---------- Canvas 绘制 ---------- */
  function render(canvas, text, options) {
    var opt = options || {};
    var qr = build(text, { level: opt.level || 'M' });
    var margin = opt.margin === undefined ? 4 : opt.margin;
    var total = qr.size + margin * 2;
    var pixel = opt.pixelSize || 640;
    var scale = Math.max(1, Math.floor(pixel / total));
    var dim = total * scale;

    canvas.width = dim;
    canvas.height = dim;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = opt.light || '#ffffff';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = opt.dark || '#0e0d0b';
    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    qr.dataUrl = canvas.toDataURL('image/png');
    return qr;
  }

  global.MiniQR = { build: build, render: render };
})(window);
