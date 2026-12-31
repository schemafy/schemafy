import { isAxiosError, isCancel } from 'axios';
import { toast } from 'sonner';
import { ErrorCategory, type ApiError, type ErrorResponseData } from './types';
import { getErrorMessage } from './error-messages';
import { reportError } from '@/lib';

type HandledAxiosError = {
  __handledByApiError?: boolean;
};

interface HandleApiErrorOptions {
  suppressToast?: boolean;
}

const isApiError = (data: ErrorResponseData): data is ApiError =>
  'category' in data && typeof data.category === 'string';

const extractCode = (data: ErrorResponseData): string | undefined => {
  if (isApiError(data)) return data.code;
  return data.reason;
};

export const getApiErrorMessage = (error: unknown): string => {
  if (!isAxiosError<ErrorResponseData>(error)) {
    return getErrorMessage('').message;
  }

  const errorData = error.response?.data;
  if (!errorData) {
    return getErrorMessage('NETWORK_ERROR').message;
  }

  return getErrorMessage(extractCode(errorData) ?? '').message;
};

const AUTH_REQUIRED_CODES = new Set([
  'AUTH_AUTHENTICATION_REQUIRED',
  'UNAUTHORIZED',
]);
const AUTH_REQUIRED_TOAST_ID = 'auth-required';

export const notifyAuthRequired = () => {
  toast.info('Please sign in to continue.', {
    id: AUTH_REQUIRED_TOAST_ID,
  });
};

const notifyAutoHandledError = (code: string | undefined, message: string) => {
  if (code && AUTH_REQUIRED_CODES.has(code)) {
    return;
  }

  toast.info(message);
};

export const handleApiError = (
  error: unknown,
  options: HandleApiErrorOptions = {},
): Promise<never> => {
  const { suppressToast = false } = options;

  if (isCancel(error) || !isAxiosError<ErrorResponseData>(error)) {
    return Promise.reject(error);
  }

  if ((error as HandledAxiosError).__handledByApiError) {
    return Promise.reject(error);
  }

  (error as HandledAxiosError).__handledByApiError = true;

  const errorData = error.response?.data;

  if (!errorData) {
    const { message } = getErrorMessage('NETWORK_ERROR');
    reportError(error, {
      context: '[Network API Error]',
    });
    if (!suppressToast) {
      toast.error(message);
    }
    return Promise.reject(error);
  }

  const code = extractCode(errorData);
  const errorInfo = getErrorMessage(code ?? '');
  const category = isApiError(errorData)
    ? errorData.category
    : errorInfo.category;
  const message = errorInfo.message;

  switch (category) {
    case ErrorCategory.SILENT:
      reportError(error, {
        context: '[Silent API Error]',
      });
      break;

    case ErrorCategory.USER_FEEDBACK:
      if (!suppressToast) {
        toast.error(message);
      }
      break;

    case ErrorCategory.AUTO_HANDLE:
      if (!suppressToast) {
        notifyAutoHandledError(code, message);
      }
      break;

    default:
      if (!suppressToast) {
        toast.error(message);
      }
  }

  return Promise.reject(error);
};
