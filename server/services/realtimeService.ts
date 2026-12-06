import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { users } from '../../src/db/schema.ts';
import { verifyAccessToken } from '../middleware/auth.ts';

let io: SocketIOServer | null = null;

export function initRealtimeServer(httpServer: HttpServer): SocketIOServer {
  if (io) return io;

  io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, cb) => cb(null, origin || true),
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use(async (socket, next) => {
    try {
      const authHeader = String(socket.handshake.headers.authorization || '');
      const rawToken =
        String(socket.handshake.auth?.token || '') ||
        (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');

      if (!rawToken) {
        return next(new Error('Authentication required.'));
      }

      const payload = verifyAccessToken(rawToken);
      if (!payload || !Number.isFinite(payload.id)) {
        return next(new Error('Invalid session token.'));
      }

      const [user] = await db.select().from(users).where(eq(users.id, payload.id)).limit(1);
      if (!user || !user.isActive) {
        return next(new Error('Account disabled or unavailable.'));
      }

      socket.data.user = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      };
      return next();
    } catch {
      return next(new Error('Socket authorization failed.'));
    }
  });

  io.on('connection', (socket) => {
    const authUser = socket.data.user as { id: number; role: string } | undefined;
    if (!authUser) {
      socket.disconnect(true);
      return;
    }

    socket.join(`user:${authUser.id}`);
    if (['super_admin', 'admin', 'manager'].includes(authUser.role)) {
      socket.join('admin');
    }
  });

  return io;
}

export function getIO(): SocketIOServer | null {
  return io;
}

export function emitToUser(userId: number, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

export function emitToAdmins(event: string, payload: unknown): void {
  if (!io) return;
  io.to('admin').emit(event, payload);
}
