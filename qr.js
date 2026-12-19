/*!
 * 离线二维码编码器（自研，零外部依赖）
 * 移植自 lelele-tools / qr-studio 的 qr-encode 原子。
 * 字节模式，版本 1–10，纠错 L/M/Q/H；仅产出矩阵与 SVG，不碰 DOM。
 * 暴露：window.LeleleQR.svg(text, opts) -> SVG 字符串 | null
 */
(function () {
  'use strict';

  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);

  (function initGf() {
    var x = 1, i;
    for (i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    var poly = [1], i, j, next;
    for (i = 0; i < degree; i++) {
      next = new Array(poly.length + 1).fill(0);
      for (j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, degree) {
    var gen = rsGenerator(degree);
    var res = new Array(degree).fill(0);
    var i, byte, factor;
    for (var k = 0; k < data.length; k++) {
      byte = data[k];
      factor = byte ^ res[0];
      res.shift();
      res.push(0);
      for (i = 0; i < degree; i++) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
    return res;
  }

  // 分块配置：[每块纠错码字数, 第一组块数, 第一组每块数据码字数, 第二组块数, 第二组每块数据码字数]
  var VERSIONS = [
    null,
    { total: 26, align: [], ec: { L: [7, 1, 19, 0, 0], M: [10, 1, 16, 0, 0], Q: [13, 1, 13, 0, 0], H: [17, 1, 9, 0, 0] } },
    { total: 44, align: [6, 18], ec: { L: [10, 1, 34, 0, 0], M: [16, 1, 28, 0, 0], Q: [22, 1, 22, 0, 0], H: [28, 1, 16, 0, 0] } },
    { total: 70, align: [6, 22], ec: { L: [15, 1, 55, 0, 0], M: [26, 1, 44, 0, 0], Q: [18, 2, 17, 0, 0], H: [22, 2, 13, 0, 0] } },
    { total: 100, align: [6, 26], ec: { L: [20, 1, 80, 0, 0], M: [18, 2, 32, 0, 0], Q: [26, 2, 24, 0, 0], H: [16, 4, 9, 0, 0] } },
    { total: 134, align: [6, 30], ec: { L: [26, 1, 108, 0, 0], M: [24, 2, 43, 0, 0], Q: [18, 2, 15, 2, 16], H: [22, 2, 11, 2, 12] } },
    { total: 172, align: [6, 34], ec: { L: [18, 2, 68, 0, 0], M: [16, 4, 27, 0, 0], Q: [24, 4, 19, 0, 0], H: [28, 4, 15, 0, 0] } },
    { total: 196, align: [6, 22, 38], ec: { L: [20, 2, 78, 0, 0], M: [18, 4, 31, 0, 0], Q: [18, 2, 14, 4, 15], H: [26, 4, 13, 1, 14] } },
    { total: 242, align: [6, 24, 42], ec: { L: [24, 2, 97, 0, 0], M: [22, 2, 38, 2, 39], Q: [22, 4, 18, 2, 19], H: [26, 4, 14, 2, 15] } },
    { total: 292, align: [6, 26, 46], ec: { L: [30, 2, 116, 0, 0], M: [22, 3, 36, 2, 37], Q: [20, 4, 16, 4, 17], H: [24, 4, 12, 4, 13] } },
    { total: 346, align: [6, 28, 50], ec: { L: [18, 2, 68, 2, 69], M: [26, 4, 43, 1, 44], Q: [24, 6, 19, 2, 20], H: [28, 6, 15, 2, 16] } }
  ];

  var EC_BITS = { L: 1, M: 0, Q: 3, H: 2 };

  function blockLayout(version, level) {
    var cfg = VERSIONS[version].ec[level];
    var blocks = [], i;
    for (i = 0; i < cfg[1]; i++) blocks.push({ dataLen: cfg[2], ecLen: cfg[0] });
    for (i = 0; i < cfg[3]; i++) blocks.push({ dataLen: cfg[4], ecLen: cfg[0] });
    return blocks;
  }

  function dataCapacity(version, level) {
    return blockLayout(version, level).reduce(function (sum, b) { return sum + b.dataLen; }, 0);
  }

  function charCountBits(version) { return version <= 9 ? 8 : 16; }

  function pickVersion(byteLength, level) {
    var v, need;
    for (v = 1; v <= 10; v++) {
      need = 4 + charCountBits(v) + byteLength * 8;
      if (need <= dataCapacity(v, level) * 8) return v;
    }
    return 0;
  }

  function buildCodewords(bytes, version, level) {
    var capacity = dataCapacity(version, level);
    var bits = [];
    var push = function (value, length) {
      var i;
      for (i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    };
    push(4, 4);
    push(bytes.length, charCountBits(version));
    bytes.forEach(function (b) { push(b, 8); });

    var limit = capacity * 8;
    push(0, Math.min(4, limit - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    var codewords = [], i, j, byte;
    for (i = 0; i < bits.length; i += 8) {
      byte = 0;
      for (j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }

    var PAD = [0xec, 0x11], p = 0;
    while (codewords.length < capacity) codewords.push(PAD[p++ % 2]);
    return codewords;
  }

  function interleave(dataCodewords, version, level) {
    var blocks = blockLayout(version, level);
    var dataBlocks = [], ecBlocks = [], offset = 0, i;
    for (i = 0; i < blocks.length; i++) {
      dataBlocks.push(dataCodewords.slice(offset, offset + blocks[i].dataLen));
      offset += blocks[i].dataLen;
      ecBlocks.push(rsRemainder(dataBlocks[i], blocks[i].ecLen));
    }
    var out = [];
    var maxData = Math.max.apply(null, dataBlocks.map(function (d) { return d.length; }));
    var maxEc = Math.max.apply(null, ecBlocks.map(function (d) { return d.length; }));
    for (i = 0; i < maxData; i++) dataBlocks.forEach(function (d) { if (i < d.length) out.push(d[i]); });
    for (i = 0; i < maxEc; i++) ecBlocks.forEach(function (d) { if (i < d.length) out.push(d[i]); });
    return out;
  }

  function createMatrix(version) {
    var size = version * 4 + 17, m = [], reserved = [], i;
    for (i = 0; i < size; i++) {
      m.push(new Array(size).fill(false));
      reserved.push(new Array(size).fill(false));
    }
    return { size: size, m: m, reserved: reserved };
  }

  function placeFinder(m, reserved, size, row, col) {
    var r, c, rr, cc, onBorder, inCore;
    for (r = -1; r <= 7; r++) {
      for (c = -1; c <= 7; c++) {
        rr = row + r; cc = col + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        onBorder = (r === 0 || r === 6 || c === 0 || c === 6) && r >= 0 && c >= 0 && r <= 6 && c <= 6;
        inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        m[rr][cc] = onBorder || inCore;
        reserved[rr][cc] = true;
      }
    }
  }

  function placeAlignment(m, reserved, row, col) {
    var r, c, ring;
    for (r = -2; r <= 2; r++) {
      for (c = -2; c <= 2; c++) {
        ring = Math.max(Math.abs(r), Math.abs(c));
        m[row + r][col + c] = ring !== 1;
        reserved[row + r][col + c] = true;
      }
    }
  }

  function placeTiming(m, reserved, size) {
    var i;
    for (i = 8; i < size - 8; i++) {
      m[6][i] = i % 2 === 0;
      m[i][6] = i % 2 === 0;
      reserved[6][i] = true;
      reserved[i][6] = true;
    }
  }

  function reserveFormat(m, reserved, size) {
    var i;
    for (i = 0; i < 9; i++) {
      if (!reserved[8][i]) { m[8][i] = false; reserved[8][i] = true; }
      if (!reserved[i][8]) { m[i][8] = false; reserved[i][8] = true; }
    }
    for (i = 0; i < 8; i++) {
      reserved[8][size - 1 - i] = true;
      reserved[size - 1 - i][8] = true;
    }
    m[size - 8][8] = true;
    reserved[size - 8][8] = true;
  }

  function reserveDarkModule(m, reserved, size) {
    m[size - 8][8] = true;
    reserved[size - 8][8] = true;
  }

  function bchFormat(ecBits, mask) {
    var data = (ecBits << 3) | mask;
    var value = data << 10, i;
    for (i = 14; i >= 10; i--) {
      if ((value >>> i) & 1) value ^= 0x537 << (i - 10);
    }
    return ((data << 10) | value) ^ 0x5412;
  }

  function bchVersion(version) {
    var value = version << 12, i;
    for (i = 17; i >= 12; i--) {
      if ((value >>> i) & 1) value ^= 0x1f25 << (i - 12);
    }
    return (version << 12) | value;
  }

  function drawFormat(m, reserved, size, level, mask) {
    var bits = bchFormat(EC_BITS[level], mask);
    var bit = function (i) { return ((bits >>> i) & 1) === 1; };
    var i;
    for (i = 0; i <= 5; i++) m[i][8] = bit(i);
    m[7][8] = bit(6);
    m[8][8] = bit(7);
    m[8][7] = bit(8);
    for (i = 9; i <= 14; i++) m[8][14 - i] = bit(i);
    for (i = 0; i <= 7; i++) m[8][size - 1 - i] = bit(i);
    for (i = 8; i <= 14; i++) m[size - 15 + i][8] = bit(i);
    m[size - 8][8] = true;
  }

  function reserveVersion(reserved, size, version) {
    if (version < 7) return;
    var i, r, c;
    for (i = 0; i < 18; i++) {
      r = Math.floor(i / 3); c = i % 3;
      reserved[size - 11 + c][r] = true;
      reserved[r][size - 11 + c] = true;
    }
  }

  function drawVersion(m, size, version) {
    if (version < 7) return;
    var bits = bchVersion(version), i, r, c, on;
    for (i = 0; i < 18; i++) {
      on = ((bits >>> i) & 1) === 1;
      r = Math.floor(i / 3); c = i % 3;
      m[size - 11 + c][r] = on;
      m[r][size - 11 + c] = on;
    }
  }

  function placeData(m, reserved, size, codewords) {
    var bitIndex = 0;
    var total = codewords.length * 8;
    var nextBit = function () {
      if (bitIndex >= total) return false;
      var byte = codewords[bitIndex >> 3];
      var bit = (byte >>> (7 - (bitIndex & 7))) & 1;
      bitIndex++;
      return bit === 1;
    };
    var upward = true, col, i, row, k, c;
    for (col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (i = 0; i < size; i++) {
        row = upward ? size - 1 - i : i;
        for (k = 0; k < 2; k++) {
          c = col - k;
          if (reserved[row][c]) continue;
          m[row][c] = nextBit();
        }
      }
      upward = !upward;
    }
  }

  var MASKS = [
    function (r, c) { return (r + c) % 2 === 0; },
    function (r) { return r % 2 === 0; },
    function (r, c) { return c % 3 === 0; },
    function (r, c) { return (r + c) % 3 === 0; },
    function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
    function (r, c) { return ((r * c) % 2) + ((r * c) % 3) === 0; },
    function (r, c) { return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; },
    function (r, c) { return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; }
  ];

  function applyMask(m, reserved, size, maskId) {
    var fn = MASKS[maskId], r, c;
    for (r = 0; r < size; r++) {
      for (c = 0; c < size; c++) {
        if (!reserved[r][c] && fn(r, c)) m[r][c] = !m[r][c];
      }
    }
  }

  function penalty(m, size) {
    var score = 0, r, c, i, run, s, line;

    function runScore(l) {
      var sc = 0, rn = 1, k;
      for (k = 1; k < l.length; k++) {
        if (l[k] === l[k - 1]) { rn++; }
        else { if (rn >= 5) sc += 3 + (rn - 5); rn = 1; }
      }
      if (rn >= 5) sc += 3 + (rn - 5);
      return sc;
    }

    for (r = 0; r < size; r++) score += runScore(m[r]);
    for (c = 0; c < size; c++) {
      line = [];
      for (r = 0; r < size; r++) line.push(m[r][c]);
      score += runScore(line);
    }

    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        var v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
      }
    }

    var pattern = [true, false, true, true, true, false, true];
    var hit = function (l, start) {
      for (var k = 0; k < 7; k++) if (l[start + k] !== pattern[k]) return false;
      return true;
    };
    var checkLine = function (l) {
      var sc = 0, k, before, after;
      for (var i = 0; i + 6 < l.length; i++) {
        if (!hit(l, i)) continue;
        before = true; after = true;
        for (k = 1; k <= 4; k++) { if (i - k < 0 || l[i - k]) { before = false; break; } }
        for (k = 7; k <= 10; k++) { if (i + k >= l.length || l[i + k]) { after = false; break; } }
        if (before || after) sc += 40;
      }
      return sc;
    };
    for (r = 0; r < size; r++) score += checkLine(m[r]);
    for (c = 0; c < size; c++) {
      line = [];
      for (r = 0; r < size; r++) line.push(m[r][c]);
      score += checkLine(line);
    }

    var dark = 0;
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (m[r][c]) dark++;
    var percent = dark * 100 / (size * size);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;
    return score;
  }

  function buildMatrix(text, level, forcedVersion, forcedMask) {
    var bytes = Array.from(new TextEncoder().encode(text));
    var version = forcedVersion || pickVersion(bytes.length, level);
    if (!version) return null;

    var data = buildCodewords(bytes, version, level);
    var codewords = interleave(data, version, level);

    var created = createMatrix(version);
    var size = created.size, m = created.m, reserved = created.reserved;
    var vInfo = VERSIONS[version];

    placeFinder(m, reserved, size, 0, 0);
    placeFinder(m, reserved, size, 0, size - 7);
    placeFinder(m, reserved, size, size - 7, 0);
    placeTiming(m, reserved, size);

    var align = vInfo.align, i, j, r, c, nearFinder;
    for (i = 0; i < align.length; i++) {
      for (j = 0; j < align.length; j++) {
        r = align[i]; c = align[j];
        nearFinder = (r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8);
        if (!nearFinder) placeAlignment(m, reserved, r, c);
      }
    }

    reserveFormat(m, reserved, size);
    reserveDarkModule(m, reserved, size);
    reserveVersion(reserved, size, version);
    placeData(m, reserved, size, codewords);

    var bestMask = 0, bestScore = Infinity, bestGrid = null, maskId;
    var candidates = (forcedMask !== undefined && forcedMask !== null) ? [forcedMask] : [0, 1, 2, 3, 4, 5, 6, 7];

    for (var k = 0; k < candidates.length; k++) {
      maskId = candidates[k];
      var grid = m.map(function (row) { return row.slice(); });
      var res = reserved.map(function (row) { return row.slice(); });
      applyMask(grid, res, size, maskId);
      drawFormat(grid, res, size, level, maskId);
      drawVersion(grid, size, version);
      var sc = penalty(grid, size);
      if (sc < bestScore) { bestScore = sc; bestMask = maskId; bestGrid = grid; }
    }
    return { version: version, size: size, mask: bestMask, grid: bestGrid, score: bestScore };
  }

  function toSvg(grid, size, scale, dark, light) {
    var path = '', r, c;
    for (r = 0; r < size; r++) {
      for (c = 0; c < size; c++) {
        if (grid[r][c]) path += 'M' + c + ',' + r + 'h1v1h-1z';
      }
    }
    var border = 4;
    var dim = (size + border * 2) * scale;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (size + border * 2) + ' ' + (size + border * 2) +
      '" width="' + dim + '" height="' + dim + '" shape-rendering="crispEdges">' +
      '<rect width="100%" height="100%" fill="' + light + '"/>' +
      '<g transform="translate(' + border + ',' + border + ')"><path d="' + path + '" fill="' + dark + '"/></g></svg>';
  }

  function svg(text, opts) {
    opts = opts || {};
    var level = ['L', 'M', 'Q', 'H'].indexOf(opts.level) >= 0 ? opts.level : 'M';
    var scale = Math.min(40, Math.max(2, Number(opts.scale) || 8));
    var dark = opts.dark || '#0B1E33';
    var light = opts.light || '#FFFFFF';
    if (!text || !String(text).trim()) return null;
    var res = buildMatrix(String(text), level, 0, null);
    if (!res) return null;
    return toSvg(res.grid, res.size, scale, dark, light);
  }

  window.LeleleQR = { svg: svg };
})();
