import { Button } from '../Button';
import { Avatar } from '../Avatar';
import { getRandomColor } from '@/features/collaboration/utils';
import { SchemaExport } from '@/features/export';
import { ShareContents } from './contents/ShareContents';
import { SettingsContents } from './contents/SettingsContents';
import { useProject } from '@/features/project/hooks/useProject';
import { useProjectShareLink } from '@/features/project/hooks/useProjectShareLink';
import { useLogout } from '@/features/auth';
import { LogOut } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { collaborationStore } from '@/store/collaboration.store';
import { SelectedSchemaContext } from '@/features/drawing/contexts';
import { useContext } from 'react';
import { useParams } from '@tanstack/react-router';

const MAX_VISIBLE_AVATARS = 4;

export const CanvasHeader = observer(() => {
  const handleLogout = useLogout();
  const schema = useContext(SelectedSchemaContext);
  const { projectId = '' } = useParams({ strict: false });

  const { project } = useProject(projectId);
  const linkQuery = useProjectShareLink(project);
  const participants = collaborationStore.activeParticipants;
  const visibleParticipants = participants.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = participants.length - MAX_VISIBLE_AVATARS;

  return (
    <div className="flex w-full min-w-0 items-center gap-1 sm:gap-3">
      <div className="mr-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
        <span className="truncate font-heading-xs" title={project?.name}>
          {project?.name}
        </span>
        {linkQuery.shareLink?.isActive && (
          <span className="shrink-0 rounded-full bg-schemafy-blue/10 px-2 py-0.5 font-caption-sm text-schemafy-blue">
            Public
          </span>
        )}
      </div>
      {schema && (
        <SchemaExport
          schemaId={schema.selectedSchemaId}
          schemaName={schema.selectedSchemaName}
        />
      )}
      <ShareContents
        key={projectId}
        projectId={projectId}
        currentUserRole={project?.currentUserRole}
        linkQuery={linkQuery}
      />
      <SettingsContents />
      <Button
        variant={'secondary'}
        round
        onClick={handleLogout}
        className="schemafy-header-button h-9 w-9 border border-schemafy-glass-border bg-schemafy-panel px-0 text-schemafy-text shadow-sm hover:bg-schemafy-secondary sm:h-10 sm:w-auto sm:px-4"
        aria-label="Sign Out"
      >
        <LogOut className="h-4 w-4 sm:hidden" />
        <span className="hidden sm:inline">Sign Out</span>
      </Button>
      {participants.length > 0 && (
        <div className="hidden items-center gap-2 sm:flex">
          <div className="flex items-center -space-x-3 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-schemafy-bg [&>*:nth-child(1)]:z-30 [&>*:nth-child(2)]:z-20 [&>*:nth-child(3)]:z-10 [&>*:nth-child(4)]:z-0">
            {visibleParticipants.map((p) => (
              <Avatar
                key={p.sessionId}
                src={p.profileImageUrl ?? undefined}
                name={p.userName}
                color={getRandomColor(p.userId)}
              />
            ))}
          </div>
          {overflowCount > 0 && (
            <span className="font-overline-xs text-schemafy-dark-gray">
              +{overflowCount}
            </span>
          )}
        </div>
      )}
    </div>
  );
});
