import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { isValidDanceId, type ClientMessage, type ServerMessage } from '@the-cursor-dance/shared';
import { DanceManager, MAX_DANCERS_PER_INVITATION, type ConnectionSink } from './dances.js';
import { resolveTrackMetadata } from './mediaMeta.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const UPLOAD_DIR = path.resolve(__dirname, '../.uploads');
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

const ALLOWED_AUDIO_MIME: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/flac': '.flac',
  'audio/webm': '.webm',
};

const EXT_TO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
};

interface UploadedFileRecord {
  filePath: string;
  mimeType: string;
  size: number;
  originalName: string;
}

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const uploadedFiles = new Map<string, UploadedFileRecord>();

function logEvent(event: string, fields: Record<string, string | number> = {}): void {
  const details = Object.entries(fields)
    .map(([k, v]) => `${k}=${typeof v === 'string' && /[\s"=]/.test(v) ? JSON.stringify(v) : v}`)
    .join(' ');
  console.log(`[${new Date().toISOString()}] ${event}${details ? ` ${details}` : ''}`);
}

const danceManager = new DanceManager({
  onDanceExpired: (danceId, files) => {
    for (const fileId of files) {
      const record = uploadedFiles.get(fileId);
      if (record) {
        uploadedFiles.delete(fileId);
        fs.unlink(record.filePath, () => {});
      }
    }
    logEvent('invitation:expired', { code: danceId, removedFiles: files.length });
  },
});

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: Record<string, unknown>,
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function inferAudioExtension(mime: string, filename: string): string | null {
  const cleanMime = mime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME[cleanMime]) return ALLOWED_AUDIO_MIME[cleanMime];
  const ext = path.extname(filename).toLowerCase();
  if (ext in EXT_TO_MIME && EXT_TO_MIME[ext].startsWith('audio/')) return ext;
  return null;
}

function handleMediaDownload(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  fileId: string,
): void {
  const record = uploadedFiles.get(fileId);
  if (!record || !fs.existsSync(record.filePath)) {
    sendJson(res, 404, { error: 'Audio file not found' });
    return;
  }

  const range = req.headers.range;
  const total = record.size;

  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    const start = Number(match[1]);
    const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
    if (start >= total || end < start) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': record.mimeType,
      'Cache-Control': 'private, max-age=3600',
    });
    fs.createReadStream(record.filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': total,
    'Content-Type': record.mimeType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
  });
  fs.createReadStream(record.filePath).pipe(res);
}

function handleAudioUpload(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  danceId: string,
): void {
  if (!isValidDanceId(danceId) || !danceManager.hasDance(danceId)) {
    sendJson(res, 404, { error: 'Invitation not found' });
    return;
  }

  const declaredLen = Number(req.headers['content-length'] ?? 0);
  if (declaredLen > MAX_UPLOAD_BYTES) {
    sendJson(res, 413, { error: 'Please choose an audio file under 25 MB.' });
    return;
  }

  const rawFilename = String(req.headers['x-file-name'] ?? 'shared-track.mp3');
  let filename = rawFilename;
  try {
    filename = decodeURIComponent(rawFilename);
  } catch {
    filename = rawFilename;
  }
  const contentType = String(req.headers['content-type'] ?? 'application/octet-stream');
  const ext = inferAudioExtension(contentType, filename);
  if (!ext) {
    sendJson(res, 415, {
      error: 'Unsupported audio format. Try MP3, WAV, OGG, M4A, or FLAC.',
    });
    return;
  }

  const fileId = crypto.randomBytes(10).toString('base64url');
  const filePath = path.join(UPLOAD_DIR, `${fileId}${ext}`);
  const writeStream = fs.createWriteStream(filePath);
  let bytes = 0;
  let aborted = false;

  const cleanup = () => {
    aborted = true;
    writeStream.destroy();
    fs.unlink(filePath, () => {});
  };

  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    bytes += chunk.length;
    if (bytes > MAX_UPLOAD_BYTES) {
      cleanup();
      sendJson(res, 413, { error: 'Please choose an audio file under 25 MB.' });
      req.destroy();
      return;
    }
    writeStream.write(chunk);
  });

  req.on('end', () => {
    if (aborted) return;
    writeStream.end(() => {
      if (bytes === 0) {
        fs.unlink(filePath, () => {});
        sendJson(res, 400, { error: 'Uploaded file was empty.' });
        return;
      }
      const mimeType = EXT_TO_MIME[ext] ?? 'audio/mpeg';
      uploadedFiles.set(fileId, {
        filePath,
        mimeType,
        size: bytes,
        originalName: path.basename(filename),
      });
      danceManager.registerUploadedFile(danceId, fileId);
      const displayTitle = path
        .basename(filename, path.extname(filename))
        .replace(/[-_]+/g, ' ')
        .trim()
        .slice(0, 120);
      sendJson(res, 201, {
        fileId,
        url: `/api/media/${fileId}`,
        title: displayTitle || 'Shared audio',
      });
    });
  });

  req.on('error', () => {
    if (!aborted) cleanup();
  });
}

function serveStatic(res: http.ServerResponse, pathname: string): void {
  if (!fs.existsSync(CLIENT_DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('The Cursor Dance server is running. Start the Vite client for dev mode.');
    return;
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let target = path.join(CLIENT_DIST_DIR, safePath);

  if (
    !target.startsWith(CLIENT_DIST_DIR) ||
    !fs.existsSync(target) ||
    fs.statSync(target).isDirectory()
  ) {
    target = path.join(CLIENT_DIST_DIR, 'index.html');
  }

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'Content-Type': EXT_TO_MIME[ext] ?? 'application/octet-stream',
    'Cache-Control':
      ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, { status: 'ok', app: 'The Cursor Dance' });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/invitations') {
    const danceId = danceManager.createInvitation();
    logEvent('invitation:created', { code: danceId, path: `/d/${danceId}` });
    sendJson(res, 201, {
      danceId,
      path: `/d/${danceId}`,
    });
    return;
  }

  const uploadMatch = /^\/api\/invitations\/([a-z0-9-]+)\/upload$/.exec(pathname);
  if (req.method === 'POST' && uploadMatch) {
    handleAudioUpload(req, res, uploadMatch[1]);
    return;
  }

  const mediaMatch = /^\/api\/media\/([A-Za-z0-9_-]+)$/.exec(pathname);
  if (req.method === 'GET' && mediaMatch) {
    handleMediaDownload(req, res, mediaMatch[1]);
    return;
  }

  if (req.method === 'GET') {
    serveStatic(res, pathname);
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4 * 1024 * 1024 });

wss.on('connection', (socket: WebSocket) => {
  let boundDanceId: string | null = null;
  let boundDancerId: string | null = null;

  const sink: ConnectionSink = {
    send: (msg: ServerMessage) => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(msg));
      }
    },
    close: (code?: number, reason?: string) => {
      try {
        socket.close(code, reason);
      } catch {
        // ignore close errors
      }
    },
  };

  socket.on('message', (raw) => {
    let parsed: ClientMessage;
    try {
      parsed = JSON.parse(String(raw)) as ClientMessage;
    } catch {
      sink.send({
        type: 'dance:error',
        code: 'BAD_PAYLOAD',
        message: 'Received an unreadable message.',
      });
      return;
    }

    if (!parsed || typeof parsed.type !== 'string') return;

    if (parsed.type === 'dance:join') {
      const joined = danceManager.joinDance(
        sink,
        parsed.danceId,
        parsed.name,
        parsed.rejoinToken,
        parsed.cursor,
      );
      if (joined) {
        boundDanceId = joined.danceId;
        boundDancerId = joined.dancerId;
        const snapshot = danceManager.getSnapshot(joined.danceId);
        const dancer = snapshot?.dancers.find((d) => d.id === joined.dancerId);
        const count = snapshot?.dancers.length ?? 0;
        logEvent('invitation:joined', {
          code: joined.danceId,
          dancers: `${count}/${MAX_DANCERS_PER_INVITATION}`,
          name: dancer?.name ?? 'Dancer',
        });
      }
      return;
    }

    if (!boundDanceId || !boundDancerId) return;

    danceManager.handleMessage(boundDanceId, boundDancerId, parsed);

    if (parsed.type === 'music:queue_add' && parsed.track) {
      const danceId = boundDanceId;
      const { sourceType, url } = parsed.track;
      if (sourceType === 'youtube' || sourceType === 'soundcloud') {
        void resolveTrackMetadata(sourceType, url).then((meta) => {
          danceManager.updateTrackTitle(danceId, url, meta.title, meta.artist);
        });
      }
    }
  });

  socket.on('close', () => {
    if (boundDanceId && boundDancerId) {
      danceManager.disconnectDancer(boundDanceId, boundDancerId, sink);
      logEvent('invitation:left', { code: boundDanceId });
    }
  });
});

function shutdown() {
  danceManager.dispose();
  for (const record of uploadedFiles.values()) {
    fs.unlink(record.filePath, () => {});
  }
  uploadedFiles.clear();
  wss.close();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`The Cursor Dance server listening on http://localhost:${PORT}`);
});
