import {
  action,
  computed,
  makeObservable,
  observable,
  runInAction,
} from 'mobx';
import type {
  CanvasEditLockAction,
  CanvasEditLockTarget,
  ChatMessage,
  CursorPosition,
  Participant,
  PostCanvasEditLock,
  PostChat,
  PostCursor,
  PostRelationshipExtraPreview,
  PostTablePositionPreview,
  ReceiveCanvasEditLock,
  ReceiveChat,
  ReceiveCursor,
  ReceiveErdMutated,
  ReceiveJoin,
  ReceiveLeave,
  ReceiveRelationshipExtraPreview,
  ReceiveTablePositionPreview,
  WebSocketMessage,
} from '@/features/collaboration/api';
import { authStore } from './auth.store';
import { previewStore } from './preview.store';
import { apiClient } from '@/lib/api/client';
import { toast } from 'sonner';
import { reportUnexpectedError } from '@/lib';
import { operationHistoryStore } from './operation-history.store';

const WEBSOCKET_URL =
  import.meta.env.VITE_WS_URL || 'ws://localhost:4000/ws/collaboration';

const MAX_RECONNECT_ATTEMPTS = 10;
const BASE_RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT_DELAY_MS = 60000;
const MAX_SCHEMA_RESYNC_ATTEMPTS = 2;
const CANVAS_EDIT_LOCK_TTL_MS = 10_000;
const tablePreviewId = (sessionId: string, tableId: string) =>
  `${sessionId}:table-position:${tableId}`;

const relationshipPreviewId = (sessionId: string, relationshipId: string) =>
  `${sessionId}:relationship-extra:${relationshipId}`;

export type RevisionSyncStatus = 'applied' | 'stale';

export type RevisionContinuity = 'applied' | 'stale' | 'gap';

export const resolveRevisionContinuity = (
  currentRevision: number | null,
  committedRevision: number,
): RevisionContinuity => {
  if (currentRevision === null) return 'applied';
  if (committedRevision <= currentRevision) return 'stale';
  if (committedRevision > currentRevision + 1) return 'gap';

  return 'applied';
};

export type SchemaResyncHandler = {
  resync: () => Promise<number | null>;
  onReconnect: () => void;
};

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export class CollaborationStore {
  cursors: Map<string, CursorPosition> = new Map();
  schemaRevisions: Map<string, number> = new Map();
  activeChatMessages: Map<string, ChatMessage[]> = new Map();
  participants: Map<string, Participant> = new Map();
  projectId: string | null = null;
  sessionId: string | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimeoutId: number | null = null;
  private reconnectAttempts = 0;
  private pendingMessages: WebSocketMessage[] = [];
  connectionStatus: ConnectionStatus = 'disconnected';
  private canvasEditLocks = observable.map<
    string,
    { ownerSessionId: string; timer: number; previewId: string }
  >({}, { deep: false });
  private canvasEditLockListeners = new Set<
    (message: ReceiveCanvasEditLock) => void
  >();
  private shouldResetOnSessionReady = false;
  private resyncEpoch = 0;
  private schemaResyncHandlers: Map<string, SchemaResyncHandler> = new Map();
  private bufferedErdMutations: Map<string, ReceiveErdMutated[]> = new Map();
  private chatMessageListeners: Set<(message: ChatMessage) => void> = new Set();
  private erdMutatedListeners: Set<
    (message: ReceiveErdMutated, syncStatus: RevisionSyncStatus) => void
  > = new Set();

  constructor() {
    makeObservable(this, {
      cursors: observable,
      schemaRevisions: observable.shallow,
      activeChatMessages: observable,
      participants: observable,
      projectId: observable,
      sessionId: observable,
      connectionStatus: observable,
      currentUser: computed,
      activeParticipants: computed,
      connect: action,
      disconnect: action,
      sendMessage: action,
      sendCursor: action,
      sendRelationshipExtraPreview: action,
      sendTablePositionPreview: action,
      setSchemaRevision: action,
      clearSchemaRevision: action,
      setActiveChatMessage: action,
      clearActiveChatMessage: action,
    });
  }

  get currentUser() {
    return authStore.user;
  }

  get activeParticipants(): Participant[] {
    const sessionId = this.sessionId;
    const currentUserId = this.currentUser?.id;
    const seenUserIds = new Set<string>();

    if (currentUserId) seenUserIds.add(currentUserId);

    return Array.from(this.participants.values()).filter((p) => {
      if (p.sessionId === sessionId) return false;
      if (seenUserIds.has(p.userId)) return false;
      seenUserIds.add(p.userId);
      return true;
    });
  }

  getSchemaRevision(schemaId: string): number | null {
    return this.schemaRevisions.get(schemaId) ?? null;
  }

  getRevisionSyncStatus(
    schemaId: string,
    committedRevision: number,
  ): RevisionSyncStatus {
    const continuity = resolveRevisionContinuity(
      this.getSchemaRevision(schemaId),
      committedRevision,
    );

    return continuity === 'stale' ? 'stale' : 'applied';
  }

  registerSchemaResync(schemaId: string, handler: SchemaResyncHandler) {
    this.schemaResyncHandlers.set(schemaId, handler);

    return () => {
      if (this.schemaResyncHandlers.get(schemaId) === handler) {
        this.schemaResyncHandlers.delete(schemaId);
      }
    };
  }

  setSchemaRevision(schemaId: string, revision: number) {
    const currentRevision = this.schemaRevisions.get(schemaId);

    if (currentRevision === undefined || revision > currentRevision) {
      this.schemaRevisions.set(schemaId, revision);
    }
  }

  clearSchemaRevision(schemaId: string) {
    this.schemaRevisions.delete(schemaId);
  }

  connect(projectId: string, isReconnect = false) {
    if (
      !isReconnect &&
      this.projectId === projectId &&
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    )
      return;

    if (this.projectId && this.projectId !== projectId) {
      this.disconnect();
    }

    this.projectId = projectId;

    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close();
      this.ws = null;
    }

    this.clearSession();
    this.connectionStatus = isReconnect ? 'reconnecting' : 'connecting';

    this.shouldResetOnSessionReady = isReconnect;

    const wsUrl = `${WEBSOCKET_URL}?projectId=${projectId}`;
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      runInAction(() => {
        this.connectionStatus = 'connected';
      });
    };

    this.ws.onmessage = (event) => {
      try {
        const payload: WebSocketMessage = JSON.parse(event.data);

        if (
          !this.sessionId &&
          (payload.type === 'JOIN' ||
            payload.type === 'LEAVE' ||
            payload.type === 'CANVAS_EDIT_LOCK')
        ) {
          this.pendingMessages.push(payload);
          return;
        }

        if (payload.type === 'SESSION_READY') {
          const isReconnected = this.shouldResetOnSessionReady;
          this.shouldResetOnSessionReady = false;

          if (isReconnected) {
            this.resetSyncState();
          }

          runInAction(() => {
            apiClient.defaults.headers.common['X-Session-Id'] =
              payload.sessionId;
            this.sessionId = payload.sessionId;
            this.participants.clear();
            for (const p of payload.participants) {
              this.participants.set(p.sessionId, p);
            }
          });

          const pending = this.pendingMessages;
          this.pendingMessages = [];
          for (const msg of pending) {
            this.handleMessage(msg);
          }

          if (isReconnected) {
            this.schemaResyncHandlers.forEach((handler, schemaId) => {
              handler.onReconnect();
              this.startSchemaResync(schemaId, []);
            });
          }
          return;
        }

        this.handleMessage(payload);
      } catch (error) {
        reportUnexpectedError(error, {
          context: '[WebSocket] Failed to parse an incoming message.',
        });
      }
    };

    this.ws.onclose = () => {
      runInAction(() => this.clearSession());
      if (!this.projectId || this.reconnectTimeoutId) return;

      if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
        runInAction(() => {
          this.connectionStatus = 'disconnected';
        });
        toast.error('Network Error, please try again later.');
        this.disconnect();
        return;
      }

      runInAction(() => {
        this.connectionStatus = 'reconnecting';
      });

      const delay = Math.min(
        BASE_RECONNECT_DELAY_MS * Math.pow(2, this.reconnectAttempts),
        MAX_RECONNECT_DELAY_MS,
      );
      this.reconnectAttempts++;

      this.reconnectTimeoutId = window.setTimeout(() => {
        if (!this.projectId) return;

        this.reconnectTimeoutId = null;
        this.connect(this.projectId, true);
      }, delay);
    };

    this.ws.onerror = (event) => {
      reportUnexpectedError(event, {
        context: '[WebSocket] Connection error.',
      });
    };
  }

  private clearSession() {
    this.sessionId = null;
    this.pendingMessages = [];
    delete apiClient.defaults.headers.common['X-Session-Id'];
    for (const key of this.canvasEditLocks.keys()) {
      this.removeCanvasEditLock(key);
    }
  }

  disconnect() {
    if (this.reconnectTimeoutId) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }

    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close();
      this.ws = null;
    }

    this.reconnectAttempts = 0;
    this.clearSession();
    this.shouldResetOnSessionReady = false;
    this.resyncEpoch++;
    this.bufferedErdMutations.clear();
    this.connectionStatus = 'disconnected';
    previewStore.clearAll();
    runInAction(() => {
      this.projectId = null;
      this.cursors.clear();
      this.schemaRevisions.clear();
      this.activeChatMessages.clear();
      this.participants.clear();
      operationHistoryStore.clearAll();
    });
  }

  setActiveChatMessage(sessionId: string, message: ChatMessage) {
    const currentMessages = this.activeChatMessages.get(sessionId) ?? [];
    const nextMessages = [
      ...currentMessages.filter(
        (currentMessage) => currentMessage.messageId !== message.messageId,
      ),
      message,
    ].slice(-3);

    this.activeChatMessages.set(sessionId, nextMessages);
  }

  clearActiveChatMessage(sessionId: string, messageId?: string) {
    if (!messageId) {
      this.activeChatMessages.delete(sessionId);
      return;
    }

    const currentMessages = this.activeChatMessages.get(sessionId);
    if (!currentMessages) return;

    const nextMessages = currentMessages.filter(
      (message) => message.messageId !== messageId,
    );

    if (nextMessages.length === 0) {
      this.activeChatMessages.delete(sessionId);
      return;
    }

    this.activeChatMessages.set(sessionId, nextMessages);
  }

  onChatMessage(listener: (message: ChatMessage) => void) {
    this.chatMessageListeners.add(listener);

    return () => {
      this.chatMessageListeners.delete(listener);
    };
  }

  onErdMutated(
    listener: (
      message: ReceiveErdMutated,
      syncStatus: RevisionSyncStatus,
    ) => void,
  ) {
    this.erdMutatedListeners.add(listener);

    return () => {
      this.erdMutatedListeners.delete(listener);
    };
  }

  sendMessage(content: string) {
    const message: PostChat = {
      type: 'CHAT',
      content,
    };

    this.send(message, () => {
      setTimeout(() => {
        this.send(message, (retryError) => {
          reportUnexpectedError(retryError, {
            userMessage: 'Failed to send the chat message. Please try again.',
          });
        });
      }, 500);
    });
  }

  sendCursor(x: number, y: number) {
    const user = this.currentUser;

    if (!user) {
      return;
    }

    const sessionId = this.sessionId;

    if (!sessionId) {
      return;
    }

    runInAction(() => {
      const cursorPosition: CursorPosition = {
        sessionId,
        userId: user.id,
        userName: user.name,
        x,
        y,
      };

      this.cursors.set(sessionId, cursorPosition);
    });

    const message: PostCursor = {
      type: 'CURSOR',
      cursor: { x, y },
    };

    this.send(message);
  }

  getCanvasEditLockOwner(target: CanvasEditLockTarget, resourceId: string) {
    return (
      this.canvasEditLocks.get(`${target}:${resourceId}`)?.ownerSessionId ??
      null
    );
  }

  getRemoteLockOwner(target: CanvasEditLockTarget, resourceId: string) {
    const owner = this.getCanvasEditLockOwner(target, resourceId);
    return owner === this.sessionId ? null : owner;
  }

  onCanvasEditLockResult(listener: (message: ReceiveCanvasEditLock) => void) {
    this.canvasEditLockListeners.add(listener);
    return () => {
      this.canvasEditLockListeners.delete(listener);
    };
  }

  sendCanvasEditLock(
    action: CanvasEditLockAction,
    target: CanvasEditLockTarget,
    schemaId: string,
    resourceId: string,
  ) {
    if (!this.sessionId) return false;
    return this.send({
      type: 'CANVAS_EDIT_LOCK',
      action,
      target,
      schemaId,
      resourceId,
    });
  }

  sendTablePositionPreview(
    schemaId: string,
    tableId: string,
    position: { x: number; y: number } | null,
  ) {
    const message: PostTablePositionPreview = {
      type: 'TABLE_POSITION_PREVIEW',
      action: position ? 'UPDATE' : 'CLEAR',
      schemaId,
      tableId,
      ...(position ? { position } : {}),
    };

    this.send(message);
  }

  sendRelationshipExtraPreview(
    schemaId: string,
    relationshipId: string,
    extra: PostRelationshipExtraPreview['extra'] | null,
  ) {
    const message: PostRelationshipExtraPreview = {
      type: 'RELATIONSHIP_EXTRA_PREVIEW',
      action: extra ? 'UPDATE' : 'CLEAR',
      schemaId,
      relationshipId,
      ...(extra ? { extra } : {}),
    };

    this.send(message);
  }

  private send(
    message:
      | PostChat
      | PostCanvasEditLock
      | PostCursor
      | PostTablePositionPreview
      | PostRelationshipExtraPreview,
    onError?: (error: unknown) => void,
  ) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (onError) {
        onError(new Error('WebSocket is not ready'));
      }
      return false;
    }

    try {
      this.ws.send(JSON.stringify(message));
      return true;
    } catch (error) {
      if (onError) {
        onError(error);
      } else {
        reportUnexpectedError(error, {
          context: 'Failed to send a collaboration message.',
        });
      }
      return false;
    }
  }

  private handleMessage(message: WebSocketMessage) {
    switch (message.type) {
      case 'CANVAS_EDIT_LOCK':
        this.handleCanvasEditLock(message);
        break;
      case 'CHAT':
        this.handleChatMessage(message);
        break;
      case 'CURSOR':
        this.handleCursorMessage(message);
        break;
      case 'TABLE_POSITION_PREVIEW':
        this.handleTablePositionPreviewMessage(message);
        break;
      case 'RELATIONSHIP_EXTRA_PREVIEW':
        this.handleRelationshipExtraPreviewMessage(message);
        break;
      case 'JOIN':
        this.handleJoinMessage(message);
        break;
      case 'LEAVE':
        this.handleLeaveMessage(message);
        break;
      case 'SCHEMA_FOCUS':
        break;
      case 'ERD_MUTATED':
        this.handleErdMutatedMessage(message);
        break;
    }
  }

  private removeCanvasEditLock(key: string) {
    const lock = this.canvasEditLocks.get(key);
    if (!lock) return;
    window.clearTimeout(lock.timer);
    previewStore.removePreview(lock.previewId);
    this.canvasEditLocks.delete(key);
  }

  private handleCanvasEditLock(message: ReceiveCanvasEditLock) {
    const { target, resourceId, sessionId, ownerSessionId, state } = message;
    const key = `${target}:${resourceId}`;
    runInAction(() => {
      if (state === 'UNAVAILABLE') return;
      if (state === 'RELEASED' || !ownerSessionId) {
        if (this.getCanvasEditLockOwner(target, resourceId) === sessionId) {
          this.removeCanvasEditLock(key);
        }
        return;
      }

      // A rejection identifies the current owner but does not renew their lease.
      if (
        state === 'REJECTED' &&
        this.getCanvasEditLockOwner(target, resourceId) === ownerSessionId
      )
        return;
      const previous = this.canvasEditLocks.get(key);
      if (previous?.ownerSessionId === ownerSessionId) {
        window.clearTimeout(previous.timer);
      } else {
        this.removeCanvasEditLock(key);
      }
      const timer = window.setTimeout(
        action(() => this.removeCanvasEditLock(key)),
        CANVAS_EDIT_LOCK_TTL_MS,
      );
      this.canvasEditLocks.set(key, {
        ownerSessionId,
        timer,
        previewId:
          target === 'TABLE_POSITION'
            ? tablePreviewId(ownerSessionId, resourceId)
            : relationshipPreviewId(ownerSessionId, resourceId),
      });
    });

    if (sessionId === this.sessionId) {
      this.canvasEditLockListeners.forEach((listener) => listener(message));
    }
  }

  private handleErdMutatedMessage(message: ReceiveErdMutated) {
    const { schemaId } = message;
    const bufferedMessages = this.bufferedErdMutations.get(schemaId);

    if (bufferedMessages) {
      bufferedMessages.push(message);
      return;
    }

    const continuity = resolveRevisionContinuity(
      this.getSchemaRevision(schemaId),
      message.operation.committedRevision,
    );

    if (continuity === 'stale') return;
    if (continuity === 'gap' && this.startSchemaResync(schemaId, [message])) {
      return;
    }

    this.setSchemaRevision(schemaId, message.operation.committedRevision);
    operationHistoryStore.handleErdMutated(message);
    this.erdMutatedListeners.forEach((listener) =>
      listener(message, 'applied'),
    );
  }

  private resetSyncState() {
    this.resyncEpoch++;
    this.bufferedErdMutations.clear();
    runInAction(() => {
      this.cursors.clear();
      this.schemaRevisions.clear();
      this.activeChatMessages.clear();
      operationHistoryStore.clearAll();
    });
  }

  private startSchemaResync(
    schemaId: string,
    initialMessages: ReceiveErdMutated[],
  ) {
    const handler = this.schemaResyncHandlers.get(schemaId);

    if (!handler) return false;

    const bufferedMessages = this.bufferedErdMutations.get(schemaId);

    if (bufferedMessages) {
      bufferedMessages.push(...initialMessages);
      return true;
    }

    this.bufferedErdMutations.set(schemaId, [...initialMessages]);
    this.runSchemaResync(schemaId, handler, this.resyncEpoch).catch((error) =>
      reportUnexpectedError(error, {
        context: '[WebSocket] Failed to apply resynced schema events.',
      }),
    );

    return true;
  }

  private async runSchemaResync(
    schemaId: string,
    handler: SchemaResyncHandler,
    epoch: number,
  ) {
    let snapshotRevision: number | null = null;

    for (let attempt = 1; attempt <= MAX_SCHEMA_RESYNC_ATTEMPTS; attempt++) {
      try {
        snapshotRevision = await handler.resync();
      } catch (error) {
        reportUnexpectedError(error, {
          context: '[WebSocket] Failed to resync schema snapshots.',
        });
        snapshotRevision = null;
      }

      if (epoch !== this.resyncEpoch) return;

      const knownRevision = this.getSchemaRevision(schemaId);
      const isSnapshotOutdated =
        snapshotRevision !== null &&
        knownRevision !== null &&
        knownRevision > snapshotRevision;

      if (!isSnapshotOutdated) break;
    }

    this.completeSchemaResync(schemaId, snapshotRevision);
  }

  private completeSchemaResync(
    schemaId: string,
    snapshotRevision: number | null,
  ) {
    const bufferedMessages = this.bufferedErdMutations.get(schemaId) ?? [];
    this.bufferedErdMutations.delete(schemaId);

    runInAction(() => {
      if (snapshotRevision === null) {
        this.schemaRevisions.delete(schemaId);
      } else {
        this.schemaRevisions.set(schemaId, snapshotRevision);
      }
    });

    bufferedMessages
      .sort(
        (left, right) =>
          left.operation.committedRevision - right.operation.committedRevision,
      )
      .forEach((message) => this.handleErdMutatedMessage(message));
  }

  private handleChatMessage(message: ReceiveChat) {
    const chatMessage: ChatMessage = {
      messageId: message.messageId,
      userId: message.userId,
      userName: message.userName,
      sessionId: message.sessionId,
      content: message.content,
      timestamp: message.timestamp,
      position: message.position,
    };

    this.chatMessageListeners.forEach((listener) => listener(chatMessage));
  }

  private handleCursorMessage(message: ReceiveCursor) {
    const cursorPosition: CursorPosition = {
      sessionId: message.sessionId,
      userId: message.userInfo.userId,
      userName: message.userInfo.userName,
      x: message.cursor.x,
      y: message.cursor.y,
    };

    runInAction(() => {
      this.cursors.set(cursorPosition.sessionId, cursorPosition);
    });
  }

  private handleJoinMessage(message: ReceiveJoin) {
    const participant: Participant = {
      sessionId: message.sessionId,
      userId: message.userId,
      userName: message.userName,
    };

    runInAction(() => {
      this.participants.set(message.sessionId, participant);
    });
  }

  private handleTablePositionPreviewMessage(
    message: ReceiveTablePositionPreview,
  ) {
    const previewId = tablePreviewId(message.sessionId, message.tableId);

    if (message.action === 'CLEAR') {
      previewStore.removePreview(previewId);
      return;
    }

    if (!message.position) return;

    // A stationary drag still renews its lock without sending new positions.
    const owner = this.getCanvasEditLockOwner(
      'TABLE_POSITION',
      message.tableId,
    );
    previewStore.addPreview({
      previewId,
      kind: 'TABLE_POSITION',
      schemaId: message.schemaId,
      sessionId: message.sessionId,
      tableId: message.tableId,
      position: message.position,
      createdAt: Date.now(),
      ttlMs: owner === message.sessionId ? null : 2_000,
    });
  }

  private handleRelationshipExtraPreviewMessage(
    message: ReceiveRelationshipExtraPreview,
  ) {
    const previewId = relationshipPreviewId(
      message.sessionId,
      message.relationshipId,
    );

    if (message.action === 'CLEAR') {
      previewStore.removePreview(previewId);
      return;
    }

    if (!message.extra) return;

    const owner = this.getCanvasEditLockOwner(
      'RELATIONSHIP_CONTROL_POINTS',
      message.relationshipId,
    );
    previewStore.addPreview({
      previewId,
      kind: 'RELATIONSHIP_EXTRA',
      schemaId: message.schemaId,
      sessionId: message.sessionId,
      relationshipId: message.relationshipId,
      extra: message.extra,
      createdAt: Date.now(),
      ttlMs: owner === message.sessionId ? null : 2_000,
    });
  }

  private handleLeaveMessage(message: ReceiveLeave) {
    previewStore.clearBySession(message.sessionId);
    runInAction(() => {
      for (const [key, lock] of this.canvasEditLocks) {
        if (lock.ownerSessionId === message.sessionId)
          this.removeCanvasEditLock(key);
      }
      this.participants.delete(message.sessionId);
      this.cursors.delete(message.sessionId);
      this.activeChatMessages.delete(message.sessionId);
    });
  }
}

export const collaborationStore = new CollaborationStore();
