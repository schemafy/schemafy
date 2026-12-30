import type { ErdOperation } from '@/features/drawing/api/types';
import type { RelationshipExtra } from '@/features/drawing/types';

export type PostCursor = {
  type: 'CURSOR';
  cursor: {
    x: number;
    y: number;
  };
};

export type PostSchemaFocus = {
  type: 'SCHEMA_FOCUS';
  schemaId: string;
};

export type PostChat = {
  type: 'CHAT';
  content: string;
};

export type PreviewAction = 'UPDATE' | 'CLEAR';

export type CanvasEditLockAction = 'ACQUIRE' | 'RENEW' | 'RELEASE';
export type CanvasEditLockTarget =
  | 'TABLE_POSITION'
  | 'RELATIONSHIP_CONTROL_POINTS';
export type CanvasEditLockState =
  | 'ACQUIRED'
  | 'RENEWED'
  | 'RELEASED'
  | 'REJECTED'
  | 'UNAVAILABLE';

type CanvasEditLock = {
  type: 'CANVAS_EDIT_LOCK';
  target: CanvasEditLockTarget;
  schemaId: string;
  resourceId: string;
};

export type PostCanvasEditLock = CanvasEditLock & {
  action: CanvasEditLockAction;
};

export type ReceiveCanvasEditLock = CanvasEditLock & {
  sessionId: string;
  state: CanvasEditLockState;
  ownerSessionId?: string | null;
  timestamp: number;
};

export type PostTablePositionPreview = {
  type: 'TABLE_POSITION_PREVIEW';
  action: PreviewAction;
  schemaId: string;
  tableId: string;
  position?: { x: number; y: number };
};

export type PostRelationshipExtraPreview = {
  type: 'RELATIONSHIP_EXTRA_PREVIEW';
  action: PreviewAction;
  schemaId: string;
  relationshipId: string;
  extra?: RelationshipExtra;
};

export type ReceiveJoin = {
  type: 'JOIN';
  userId: string;
  userName: string;
  sessionId: string;
  timestamp: string;
};

export type ReceiveLeave = {
  type: 'LEAVE';
  userId: string;
  userName: string;
  sessionId: string;
  timestamp: string;
};

export type ReceiveCursor = {
  type: 'CURSOR';
  sessionId: string;
  userInfo: {
    userId: string;
    userName: string;
  };
  cursor: {
    x: number;
    y: number;
  };
  timestamp: string;
};

export type ReceiveSchemaFocus = {
  type: 'SCHEMA_FOCUS';
  userId: string;
  userName: string;
  sessionId: string;
  schemaId: string;
  timestamp: string;
};

export type ReceiveChat = {
  type: 'CHAT';
  messageId: string;
  userId: string;
  userName: string;
  sessionId: string;
  content: string;
  timestamp: string;
  position?: { x: number; y: number };
};

export type ReceiveErdMutated = {
  type: 'ERD_MUTATED';
  sessionId?: string | null;
  schemaId: string;
  affectedTableIds: string[];
  operation: ErdOperation;
  timestamp: number;
};

export type Participant = {
  sessionId: string;
  userId: string;
  userName: string;
  profileImageUrl?: string | null;
};

export type ReceiveTablePositionPreview = {
  type: 'TABLE_POSITION_PREVIEW';
  sessionId: string;
  action: PreviewAction;
  schemaId: string;
  tableId: string;
  position?: { x: number; y: number };
  timestamp: number;
};

export type ReceiveRelationshipExtraPreview = {
  type: 'RELATIONSHIP_EXTRA_PREVIEW';
  sessionId: string;
  action: PreviewAction;
  schemaId: string;
  relationshipId: string;
  extra?: RelationshipExtra;
  timestamp: number;
};

export type ReceiveSessionReady = {
  type: 'SESSION_READY';
  sessionId: string;
  participants: Participant[];
  timestamp: number;
};

export type WebSocketMessage =
  | ReceiveSessionReady
  | ReceiveJoin
  | ReceiveLeave
  | ReceiveCursor
  | ReceiveSchemaFocus
  | ReceiveChat
  | ReceiveCanvasEditLock
  | ReceiveTablePositionPreview
  | ReceiveRelationshipExtraPreview
  | ReceiveErdMutated;

export type ChatMessage = {
  messageId: string;
  userId: string;
  userName: string;
  sessionId: string;
  content: string;
  timestamp: string;
  position?: { x: number; y: number };
};

export type CursorPosition = {
  userId: string;
  userName: string;
  sessionId: string;
  x: number;
  y: number;
};
