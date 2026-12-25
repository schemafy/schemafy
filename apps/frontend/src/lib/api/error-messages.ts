import { ErrorCategory, type ErrorCategoryType } from './types';

type ErrorMessageInfo = {
  message: string;
  category: ErrorCategoryType;
};

const SESSION_EXPIRED: ErrorMessageInfo = {
  message: 'Your session has expired. Please sign in again.',
  category: ErrorCategory.AUTO_HANDLE,
};

const SOMETHING_WENT_WRONG: ErrorMessageInfo = {
  message: 'Something went wrong. Please try again later.',
  category: ErrorCategory.USER_FEEDBACK,
};

const CHECK_INPUT: ErrorMessageInfo = {
  message: 'Please check your input and try again.',
  category: ErrorCategory.USER_FEEDBACK,
};

const SETTINGS_TOO_LARGE: ErrorMessageInfo = {
  message: 'Settings are too large. Please reduce the size and try again.',
  category: ErrorCategory.USER_FEEDBACK,
};

const notFound = (item: string): ErrorMessageInfo => ({
  message: `${item} not found. Please check and try again.`,
  category: ErrorCategory.USER_FEEDBACK,
});

export const ERROR_MESSAGES: Record<string, ErrorMessageInfo> = {
  COMMON_SYSTEM_ERROR: SOMETHING_WENT_WRONG,
  COMMON_INVALID_PARAMETER: {
    message: 'Invalid parameter.',
    category: ErrorCategory.SILENT,
  },
  COMMON_API_VERSION_MISSING: {
    message: 'API version is missing.',
    category: ErrorCategory.SILENT,
  },
  COMMON_API_VERSION_INVALID: {
    message: 'Invalid API version format. (e.g., v1.0, v2.1)',
    category: ErrorCategory.SILENT,
  },
  COMMON_INVALID_INPUT_VALUE: CHECK_INPUT,
  COMMON_NOT_FOUND: {
    message: "The requested item doesn't exist or may have been moved.",
    category: ErrorCategory.USER_FEEDBACK,
  },
  COMMON_INTERNAL_SERVER_ERROR: SOMETHING_WENT_WRONG,
  COMMON_ALREADY_DELETED: {
    message: 'This item has already been deleted.',
    category: ErrorCategory.USER_FEEDBACK,
  },

  AUTH_AUTHENTICATION_REQUIRED: {
    message: 'Please sign in to continue.',
    category: ErrorCategory.AUTO_HANDLE,
  },
  AUTH_ACCESS_DENIED: {
    message: "You don't have permission to perform this action.",
    category: ErrorCategory.USER_FEEDBACK,
  },
  AUTH_INVALID_REFRESH_TOKEN: SESSION_EXPIRED,
  AUTH_INVALID_TOKEN_TYPE: SESSION_EXPIRED,
  AUTH_MISSING_REFRESH_TOKEN: SESSION_EXPIRED,
  AUTH_EXPIRED_TOKEN: SESSION_EXPIRED,
  AUTH_INVALID_TOKEN: SESSION_EXPIRED,
  AUTH_INVALID_ACCESS_TOKEN_TYPE: SESSION_EXPIRED,
  AUTH_MALFORMED_TOKEN: SESSION_EXPIRED,
  AUTH_TOKEN_VALIDATION_ERROR: SESSION_EXPIRED,

  HMAC_SIGNATURE_MISSING: {
    message: 'Security signature is missing.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  HMAC_SIGNATURE_INVALID: {
    message: 'Invalid request signature.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  HMAC_TIMESTAMP_EXPIRED: {
    message: 'Request has expired. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  HMAC_NONCE_DUPLICATE: {
    message: 'Duplicate request detected. Please retry.',
    category: ErrorCategory.USER_FEEDBACK,
  },

  USER_NOT_FOUND: {
    message: 'User not found. Please check and try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_ALREADY_EXISTS: {
    message: 'This email is already registered.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_LOGIN_FAILED: {
    message: 'Invalid email or password. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_WITHDRAWAL_CONCURRENTLY_CHANGED: {
    message:
      'Your account changed while deletion was in progress. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_WITHDRAWAL_LAST_ADMIN_CANNOT_LEAVE: {
    message:
      'You are the last admin of a workspace with other members. Transfer admin access before deleting your account.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_WITHDRAWAL_TIMEOUT: {
    message: 'Account deletion timed out. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_EMAIL_NOT_VERIFIED: {
    message: 'Please verify your email to continue.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_VERIFICATION_CODE_EXPIRED: {
    message: 'The verification code has expired. Please request a new one.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_VERIFICATION_CODE_INVALID: {
    message: 'Invalid verification code. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_VERIFICATION_ATTEMPTS_EXCEEDED: {
    message: 'Too many failed attempts. Please request a new code.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_EMAIL_DELIVERY_FAILED: {
    message: 'Failed to send verification email. Please try again later.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_SIGNUP_VERIFICATION_INVALID: {
    message:
      'Your email verification is no longer valid. Please verify your email again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  USER_AUTH_MAIL_DISABLED: {
    message: 'Email verification is currently disabled.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  VALIDATION_FAILED: CHECK_INPUT,
  VALIDATION_SERVICE_UNAVAILABLE: {
    message: 'Service is temporarily unavailable. Please try again later.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  VALIDATION_TIMEOUT: {
    message: 'Request timed out. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  VALIDATION_ERROR: SOMETHING_WENT_WRONG,

  SCHEMA_NOT_FOUND: notFound('Schema'),
  TABLE_NOT_FOUND: notFound('Table'),
  COLUMN_NOT_FOUND: notFound('Column'),
  CONSTRAINT_NOT_FOUND: notFound('Constraint'),
  INDEX_NOT_FOUND: notFound('Index'),
  RELATIONSHIP_NOT_FOUND: notFound('Relationship'),
  CONSTRAINT_COLUMN_NOT_FOUND: notFound('Constraint column'),
  INDEX_COLUMN_NOT_FOUND: notFound('Index column'),
  RELATIONSHIP_COLUMN_NOT_FOUND: notFound('Relationship column'),
  VENDOR_NOT_FOUND: {
    message: 'Unsupported database type.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  DDL_INVALID_VALUE: {
    message:
      'This schema cannot be exported. Check the table and column settings.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  DDL_UNSUPPORTED_VENDOR: {
    message: 'DDL export is not supported for this database.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  DDL_TABLE_NOT_FOUND: {
    message:
      'A table required for export could not be found. Refresh and try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  DDL_COLUMN_NOT_FOUND: {
    message:
      'A column required for export could not be found. Refresh and try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  MEMO_NOT_FOUND: notFound('Memo'),
  MEMO_COMMENT_NOT_FOUND: notFound('Comment'),

  WORKSPACE_NOT_FOUND: notFound('Workspace'),
  WORKSPACE_ACCESS_DENIED: {
    message: "You don't have access to this workspace.",
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_SETTINGS_INVALID: {
    message: 'Failed to save settings. Please check the format and try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_SETTINGS_TOO_LARGE: SETTINGS_TOO_LARGE,
  WORKSPACE_ALREADY_DELETED: {
    message: 'This workspace has been deleted.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_ADMIN_REQUIRED: {
    message: 'Only admins can perform this action.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_MEMBER_ALREADY_EXISTS: {
    message: 'This user is already a member of this workspace.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_MEMBER_NOT_FOUND: {
    message: 'Member not found in this workspace.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_MEMBER_LIMIT_EXCEEDED: {
    message: 'Workspace has reached the member limit (max 30).',
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_LAST_ADMIN_CANNOT_LEAVE: {
    message:
      'You are the last admin. Please assign another admin before leaving.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  WORKSPACE_LAST_ADMIN_CANNOT_CHANGE_ROLE: {
    message:
      "Cannot change the last admin's role. Please assign another admin first.",
    category: ErrorCategory.USER_FEEDBACK,
  },

  PROJECT_NOT_FOUND: notFound('Project'),
  PROJECT_ACCESS_DENIED: {
    message: "You don't have access to this project.",
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_OWNER_ONLY: {
    message: 'Only the project owner can perform this action.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_ADMIN_REQUIRED: {
    message: 'Only project admins can perform this action.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_WORKSPACE_MISMATCH: {
    message: 'This project is not part of the current workspace.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_SETTINGS_TOO_LARGE: SETTINGS_TOO_LARGE,
  PROJECT_ALREADY_DELETED: {
    message: 'This project has been deleted.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_CANNOT_ASSIGN_HIGHER_ROLE: {
    message: 'You cannot assign a role higher than your own.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_CANNOT_MODIFY_HIGHER_ROLE_MEMBER: {
    message: 'You cannot modify members with higher roles than yours.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_CANNOT_CHANGE_OWN_ROLE: {
    message: 'You cannot change your own role.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_LAST_OWNER_CANNOT_BE_REMOVED: {
    message: 'Cannot remove the last owner. Please assign another owner first.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_WORKSPACE_ADMIN_PROJECT_ADMIN_PROTECTED: {
    message:
      'Workspace admins cannot leave projects. Leave the workspace instead.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_WORKSPACE_MEMBERSHIP_REQUIRED: {
    message: 'You must be a workspace member to access this project.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_MEMBER_LIMIT_EXCEEDED: {
    message: 'Project has reached the member limit (max 30).',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_MEMBER_NOT_FOUND: {
    message: 'Member not found in this project.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_MEMBER_ALREADY_EXISTS: {
    message: 'This user is already a member of this project.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_INVITATION_EMAIL_MISMATCH: {
    message: 'This invitation is for a different user.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_INVITATION_NOT_FOUND: notFound('Invitation'),
  PROJECT_INVITATION_DUPLICATE_WORKSPACE_MEMBER: {
    message: 'This user is already a workspace member.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_INVITATION_EXPIRED: {
    message: 'This invitation has expired.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_WORKSPACE_INVITATION_ALREADY_PROCESSED: {
    message: 'This workspace invitation has already been processed.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_PROJECT_INVITATION_ALREADY_PROCESSED: {
    message: 'This project invitation has already been processed.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_INVITATION_CONCURRENT_PROCESSED: {
    message: 'This invitation was processed concurrently. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_INVITATION_DUPLICATE_MEMBERSHIP_PROJECT: {
    message: 'This user is already a member of this project.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_INVITATION_ALREADY_EXISTS: {
    message: 'A pending invitation already exists.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  PROJECT_INVITATION_TYPE_MISMATCH: {
    message: 'Invitation type mismatch.',
    category: ErrorCategory.USER_FEEDBACK,
  },

  SHARE_LINK_NOT_FOUND: notFound('Share link'),
  SHARE_LINK_EXPIRED: {
    message: 'This share link has expired. Please request a new one.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  SHARE_LINK_REVOKED: {
    message: 'This share link has been deactivated.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  SHARE_LINK_INVALID: {
    message: 'Invalid share link. Please check and try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  SHARE_LINK_INVALID_PROJECT_ID: {
    message: 'Invalid project ID.',
    category: ErrorCategory.SILENT,
  },
  SHARE_LINK_INVALID_TOKEN_HASH: {
    message: 'Invalid token hash.',
    category: ErrorCategory.SILENT,
  },
  SHARE_LINK_INVALID_ROLE: {
    message: 'Invalid role.',
    category: ErrorCategory.SILENT,
  },
  SHARE_LINK_INVALID_EXPIRATION: {
    message: 'Expiration date must be in the future.',
    category: ErrorCategory.USER_FEEDBACK,
  },

  OPERATION_NOT_FOUND: {
    message: 'Operation not found. It may have been removed.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  OPERATION_SUPERSEDED: {
    message: 'Operation has been superseded by newer changes.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  OPERATION_ALREADY_UNDONE: {
    message: 'Operation has already been undone.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  OPERATION_REDO_NOT_ELIGIBLE: {
    message: 'Operation is not eligible for redo.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  OPERATION_UNSUPPORTED: {
    message: 'This operation type is not supported.',
    category: ErrorCategory.USER_FEEDBACK,
  },

  BAD_REQUEST: CHECK_INPUT,
  UNAUTHORIZED: {
    message: 'Please sign in to continue.',
    category: ErrorCategory.AUTO_HANDLE,
  },
  FORBIDDEN: {
    message: "You don't have permission to perform this action.",
    category: ErrorCategory.USER_FEEDBACK,
  },
  NOT_FOUND: {
    message: "The requested item doesn't exist or may have been moved.",
    category: ErrorCategory.USER_FEEDBACK,
  },
  CONFLICT: {
    message:
      'This action conflicts with existing data. Please refresh and try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  INTERNAL_SERVER_ERROR: SOMETHING_WENT_WRONG,
  SERVICE_UNAVAILABLE: {
    message: 'Service is temporarily unavailable. Please try again later.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  GATEWAY_TIMEOUT: {
    message: 'Request timed out. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },

  BACKEND_UNREACHABLE: {
    message: 'Service is temporarily unavailable. Please try again later.',
    category: ErrorCategory.USER_FEEDBACK,
  },
  BACKEND_TIMEOUT: {
    message: 'Request timed out. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },

  NETWORK_ERROR: {
    message: 'Network error. Please try again.',
    category: ErrorCategory.USER_FEEDBACK,
  },
};

const DEFAULT_ERROR: ErrorMessageInfo = {
  message: 'An unexpected error occurred. Please try again.',
  category: ErrorCategory.USER_FEEDBACK,
};

export function getErrorMessage(code: string): ErrorMessageInfo {
  return ERROR_MESSAGES[code] ?? DEFAULT_ERROR;
}
