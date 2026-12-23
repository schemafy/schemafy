import { skipToken, useQuery } from '@tanstack/react-query';
import { getProjectShareLink, type ProjectResponse } from '../api';
import { projectKeys } from './query-keys';

export const useProjectShareLink = (project: ProjectResponse | undefined) => {
  const canManage = project?.currentUserRole === 'ADMIN' && !!project.id;
  const query = useQuery({
    queryKey: projectKeys.shareLink(project?.id ?? ''),
    queryFn: canManage ? () => getProjectShareLink(project.id) : skipToken,
  });

  return {
    shareLink: canManage ? query.data : undefined,
    isLoadingShareLink: query.isFetching || query.isPaused,
    isShareLinkError: query.isError,
    refetchShareLink: query.refetch,
  };
};
