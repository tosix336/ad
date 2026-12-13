'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

// GZCTF 容器内部统一监听 80；本地可用 PORT 覆盖。
const PORT = Number(process.env.PORT || 80);
const ROOT = path.resolve(__dirname, 'public');

// ---- 动态 flag 读取 ----
// GZCTF 在容器启动时注入 GZCTF_FLAG 环境变量，由 docker-entrypoint.sh 写入运行时文件。
// 读取优先级：运行时 flag 文件 > GZCTF_FLAG > FLAG > 本地 flag.txt > 占位符。
const RUNTIME_FLAG_FILE = path.resolve(__dirname, '.flag');
const FLAG_FILE = path.resolve(__dirname, 'flag.txt');
function readFlag() {
  const candidates = [];
  try { if (fs.existsSync(RUNTIME_FLAG_FILE)) candidates.push(fs.readFileSync(RUNTIME_FLAG_FILE, 'utf8').trim()); } catch (_) {}
  candidates.push(process.env.GZCTF_FLAG, process.env.FLAG);
  try { if (fs.existsSync(FLAG_FILE)) candidates.push(fs.readFileSync(FLAG_FILE, 'utf8').trim()); } catch (_) {}
  const chosen = candidates.find(v => typeof v === 'string' && v.trim().length > 0);
  return chosen ? chosen.trim() : 'flag{fallback_do_not_use}';
}
const FLAG = readFlag();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm'
};

// 把音频内嵌进 JS 响应，避免浏览器对 .mp3 发起独立请求（Edge 会误触发下载框）。
const AUDIO_DATA = new Map();
try {
  const audioDir = path.join(ROOT, 'assets', 'audio');
  for (const name of fs.readdirSync(audioDir)) {
    if (name.toLowerCase().endsWith('.mp3')) {
      AUDIO_DATA.set(`./assets/audio/${name}`, fs.readFileSync(path.join(audioDir, name)).toString('base64'));
    }
  }
} catch (_) {
  /* 缺少音频目录时保持原样 */
}

// ---- 原版游戏，不做任何数值改动 ----
// 磁盘上的游戏文件逐字节保留；仅在响应时把音频替换为内联 data URI（修复下载框）。
// 怪物数值、人物加成均保持原版，正常游玩即可通关。
const GAME_BUNDLE = 'game-BDvRcsxG.js';

const JS_BODY_CACHE = new Map();
function getStaticBody(filePath, ext) {
  if (ext !== '.js') return fs.readFileSync(filePath);
  if (JS_BODY_CACHE.has(filePath)) return JS_BODY_CACHE.get(filePath);
  let src = fs.readFileSync(filePath, 'utf8');
  src = src.replace(/(["'])\.\/assets\/audio\/([^"']+\.mp3)\1/g, (match, quote, name) => {
    const b64 = AUDIO_DATA.get(`./assets/audio/${name}`);
    return b64 ? `${quote}data:audio/mpeg;base64,${b64}${quote}` : match;
  });
  const buf = Buffer.from(src, 'utf8');
  JS_BODY_CACHE.set(filePath, buf);
  return buf;
}

// ---- 与前端 game-BDvRcsxG.js 完全一致的题目参数 ----
const SEED = 43892;
const ZONES = [
  { name: '奶笑村', waves: [5, 8] },
  { name: '咕嘎小径', waves: [7, 11] },
  { name: '刀盾山道', waves: [9, 13, 17] },
  { name: '风暴断桥', waves: [10, 14, 18] },
  { name: '禁声堡垒', waves: [11, 16, 21] },
  { name: '肃静大殿', waves: [12, 17, 23] },
  { name: '无声王座', waves: [] }
];
const BOSS_ZONE = 7;
const BOSS_WAVE = 0;

function seal(seed, zone, wave, kills, energy, elapsed) {
  let h = seed >>> 0;
  const vals = [zone, wave, kills, energy, elapsed];
  for (let i = 0; i < vals.length; i++) {
    h = Math.imul(h ^ (vals[i] >>> 0), 2654435761 + i) >>> 0;
    h ^= h >>> (7 + i);
  }
  return h >>> 0;
}

// ---- HTTP 基础设施 ----
function send(res, status, body, contentType, extraHeaders = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(buf);
}

function sendJson(res, status, obj, extraHeaders = {}) {
  send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', extraHeaders);
}

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, rel);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
  }

  fs.stat(filePath, (statErr, stat) => {
    if (statErr || !stat.isFile()) {
      return send(res, 404, 'Not Found', 'text/plain; charset=utf-8');
    }

    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    let body;
    try {
      body = getStaticBody(filePath, ext);
    } catch (_) {
      return send(res, 500, 'Internal Server Error', 'text/plain; charset=utf-8');
    }

    const headers = {
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    };
    if (type.startsWith('audio/') || type.startsWith('video/')) {
      headers['Content-Disposition'] = 'inline';
    }

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (m) {
        let start;
        let end;
        if (m[1] === '' && m[2] !== '') {
          const suffix = parseInt(m[2], 10);
          if (!Number.isFinite(suffix) || suffix <= 0) {
            res.writeHead(416, { ...headers, 'Content-Range': `bytes */${body.length}` });
            return res.end();
          }
          start = Math.max(0, body.length - suffix);
          end = body.length - 1;
        } else {
          start = m[1] === '' ? 0 : parseInt(m[1], 10);
          end = m[2] === '' ? body.length - 1 : parseInt(m[2], 10);
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= body.length) {
          res.writeHead(416, { ...headers, 'Content-Range': `bytes */${body.length}` });
          return res.end();
        }
        end = Math.min(end, body.length - 1);
        const out = body.subarray(start, end + 1);
        res.writeHead(206, {
          ...headers,
          'Content-Range': `bytes ${start}-${end}/${body.length}`,
          'Content-Length': out.length
        });
        return res.end(req.method === 'HEAD' ? undefined : out);
      }
    }

    res.writeHead(200, { ...headers, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}

// 原版 index.html 在磁盘上逐字节保留；只在响应里注入一个不可见的校验脚本。
function serveIndex(res) {
  const filePath = path.resolve(ROOT, 'index.html');
  fs.readFile(filePath, 'utf8', (err, html) => {
    if (err) return send(res, 404, 'Not Found', 'text/plain; charset=utf-8');
    const tag = '<script src="./challenge-seal.js" defer></script>';
    const injected = html.replace('</body>', `  ${tag}\n</body>`);
    send(res, 200, injected, 'text/html; charset=utf-8');
  });
}

function readBody(req, limit = 10240) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', chunk => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        reject(new Error('request body too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!tooLarge) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch (_) {
    return send(res, 400, 'Bad Request', 'text/plain; charset=utf-8');
  }

  const pathname = url.pathname;

  try {
    if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/' || pathname === '/index.html')) {
      return serveIndex(res);
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/challenge-seal.js' || pathname.startsWith('/assets/'))) {
      return serveStatic(req, res, pathname);
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'naiwa-ctf' });
    }

    // 只说明规则，不泄露答案。
    if (req.method === 'GET' && pathname === '/api/rules') {
      return sendJson(res, 200, {
        ok: true,
        note: '打通七章、救出豆公主，结局页会自动发放魔王密令。'
      });
    }

    // 最终关卡：提交通关数值，校验通过则发放密令。
    if (req.method === 'POST' && pathname === '/api/clear') {
      const raw = await readBody(req);
      let data;
      try {
        data = JSON.parse(raw);
      } catch (_) {
        return sendJson(res, 400, { ok: false, note: '战绩不是合法 JSON。' });
      }
      if (!isPlainObject(data)) {
        return sendJson(res, 400, { ok: false, note: '战绩必须是一个 JSON 对象。' });
      }

      const fields = ['seed', 'zone', 'wave', 'kills', 'energy', 'elapsed', 'code'];
      for (const key of fields) {
        if (typeof data[key] !== 'number' || !Number.isFinite(data[key])) {
          return sendJson(res, 400, { ok: false, note: `字段 ${key} 必须是数值。`, fields });
        }
      }

      // 考点是"真正打通关卡"：不限制用时 / 击杀数，code 由本局实际战绩动态计算。
      const expectedCode = seal(SEED, BOSS_ZONE, BOSS_WAVE, data.kills, data.energy, data.elapsed);
      const ok =
        data.seed === SEED &&
        data.zone === BOSS_ZONE &&
        data.wave === BOSS_WAVE &&
        data.kills > 0 &&
        data.energy >= 0 &&
        data.elapsed > 0 &&
        data.code === expectedCode;

      if (!ok) {
        return sendJson(res, 403, {
          ok: false,
          note: '战绩校验失败。',
          hint: '真正打通七章，结局页会自动提交本局战绩。'
        });
      }

      return sendJson(res, 200, {
        ok: true,
        note: '七章通关，魔王笑场。密令如下：',
        flag: FLAG
      });
    }

    return sendJson(res, 404, { ok: false, note: '接口不存在。' });
  } catch (err) {
    return sendJson(res, 500, { ok: false, note: '服务器打了个喷嚏。', error: String((err && err.message) || err) });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[naiwa-ctf] listening on http://0.0.0.0:${PORT}`);
});
