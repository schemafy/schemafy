import { Button } from '../Button';
import { Avatar } from '../Avatar';
import { getRandomColor } from '@/features/collaboration/utils';
import { SchemaExport } from '@/features/export';
import { ShareContents } from './contents/ShareContents';
import { SettingsContents } from './contents/SettingsContents';
import { useLogout } from '@/features/auth';
import { LogOut } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { collaborationStore } from '@/store/collaboration.store';
import { SelectedSchemaContext } from '@/features/drawing/contexts';
import { ConfirmDialog } from '@/features/workspace/components/ConfirmDialog';
import { authStore } from '@/store/auth.store';
import { useContext, useState } from 'react';
import { useBlocker, useParams } from '@tanstack/react-router';

const MAX_VISIBLE_AVATARS = 4;

export const CanvasHeader = observer(() => {
  const handleLogout = useLogout();
  const schema = useContext(SelectedSchemaContext);
  const { projectId = '' } = useParams({ strict: false });

  const moveQueue = schema?.moveQueue;
  const [confirmLogout, setConfirmLogout] = useState(false);
  const blocker = useBlocker({
    withResolver: true,
    enableBeforeUnload: moveQueue?.hasUnsavedMoves ?? false,
    shouldBlockFn: ({ next }) => {
      if (
        next.routeId === '/project/$projectId' &&
        next.params.projectId === projectId
      )
        return false;
      if (next.routeId === '/signin' && !authStore.user) return false;
      return moveQueue?.hasUnsavedMoves() ?? false;
    },
  });

  const requestLogout = () => {
    if (moveQueue?.hasUnsavedMoves()) setConfirmLogout(true);
    else void handleLogout();
  };

  const participants = collaborationStore.activeParticipants;
  const visibleParticipants = participants.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = participants.length - MAX_VISIBLE_AVATARS;

  return (
    <div className="flex min-w-0 items-center gap-1 sm:gap-4">
      {schema && (
        <SchemaExport
          schemaId={schema.selectedSchemaId}
          schemaName={schema.selectedSchemaName}
        />
      )}
      <ShareContents projectId={projectId} />
      <SettingsContents />
      <Button
        variant={'secondary'}
        round
        onClick={requestLogout}
        className="schemafy-header-button h-9 w-9 border border-schemafy-glass-border bg-schemafy-panel px-0 text-schemafy-text shadow-sm hover:bg-schemafy-secondary sm:h-10 sm:w-auto sm:px-4"
        aria-label="Sign Out"
      >
        <LogOut className="h-4 w-4 sm:hidden" />
        <span className="hidden sm:inline">Sign Out</span>
      </Button>
      <ConfirmDialog
        open={confirmLogout || blocker.status === 'blocked'}
        title="You have unsaved changes"
        description="If you leave now, your changes may be lost."
        confirmLabel="Leave"
        onOpenChange={(open) => {
          if (open) return;
          setConfirmLogout(false);
          blocker.reset?.();
        }}
        onConfirm={() => {
          moveQueue?.discardPending();
          if (confirmLogout) void handleLogout();
          else blocker.proceed?.();
        }}
      />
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
