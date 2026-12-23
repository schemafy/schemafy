import { isAxiosError } from 'axios';
import {
  useRouteContext,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { QueryErrorState } from '@/components/QueryStateBoundary';
import type { ApiError } from '@/lib/api';
import { NotFoundPage } from './NotFoundPage';

export const SharePage = () => {
  const { share } = useRouteContext({ from: '/share/$code' });
  return (
    <section className="w-full py-8">
      <h1 className="font-heading-sm">{share.projectName}</h1>
    </section>
  );
};

export const ShareError = ({ error }: ErrorComponentProps) => {
  const router = useRouter();
  const code = isAxiosError<ApiError>(error)
    ? error.response?.data?.code
    : undefined;
  if (code === 'SHARE_LINK_NOT_FOUND' || code === 'PROJECT_NOT_FOUND') {
    return <NotFoundPage />;
  }
  if (code === 'SHARE_LINK_INVALID_LINK') {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-3">
        <h1 className="font-heading-sm">Link sharing is turned off</h1>
        <p className="font-body-sm">
          Ask the project admin to turn it back on.
        </p>
      </div>
    );
  }
  return (
    <QueryErrorState
      message="Could not verify access to this project."
      onRetry={() => void router.invalidate()}
    />
  );
};
