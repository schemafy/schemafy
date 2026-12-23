import type {
  SchemaResponse,
  SchemaSnapshotsResponse,
} from '@/features/drawing/api';

export type ProjectResponse = {
  id: string;
  workspaceId: string;
  dbVendorId: number;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  currentUserRole: string;
};

export type ShareLinkAccessResponse = {
  projectId: string;
  projectName: string;
  description?: string | null;
};

export type PublicShareErdResponse = {
  schemas: SchemaResponse[];
  initialSchemaId: string | null;
  initialSnapshot: SchemaSnapshotsResponse | null;
};

export type ProjectShareLinkResponse = {
  code: string | null;
  isActive: boolean;
};

export type UpdateProjectShareLinkRequest = {
  isActive: boolean;
};

export type ProjectSummaryResponse = {
  id: string;
  workspaceId: string;
  dbVendorId: number;
  name: string;
  description?: string;
  myRole: string;
  createdAt: string;
  updatedAt: string;
};

export type ProjectMemberResponse = {
  projectId: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: string;
  joinedAt: string;
};

export type ProjectInvitationResponse = {
  id: string;
  type: string;
  targetId: string;
  targetName: string;
  targetDescription?: string;
  invitedEmail: string;
  invitedRole: string;
  invitedBy: string;
  status: string;
  expiresAt: string;
  resolvedAt?: string;
  createdAt: string;
};

export type ProjectInvitationCreateResponse = {
  id: string;
  projectId: string;
  workspaceId: string;
  invitedEmail: string;
  invitedRole: string;
  invitedBy: string;
  status: string;
  expiresAt: string;
  createdAt: string;
};

export type CreateProjectRequest = {
  dbVendorId: number;
  name: string;
  description?: string;
};

export type UpdateProjectRequest = {
  name: string;
  description?: string;
};

export type CreateProjectInvitationRequest = {
  email: string;
  role: string;
};

export type UpdateProjectMemberRoleRequest = {
  role: string;
};
