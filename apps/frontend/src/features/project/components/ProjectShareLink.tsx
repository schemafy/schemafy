import { useState } from 'react';
import { Globe, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components';
import type { useProjectShareLink } from '../hooks/useProjectShareLink';
import type { useUpdateProjectShareLinkMutation } from '../hooks/useProjectMutations';

const accessMessage = 'Anyone with the link can view this project';

const shareUrl = (code: string) =>
  new URL(
    `/share/${encodeURIComponent(code)}`,
    import.meta.env.VITE_SHARE_ORIGIN || window.location.origin,
  ).href;

const copyLink = async (code: string) => {
  try {
    await navigator.clipboard.writeText(shareUrl(code));
    toast.success('Link copied', { description: accessMessage });
  } catch {
    toast.error('Could not copy the link. Sharing is on. Try copying again.');
  }
};

type ProjectShareLinkProps = {
  query: ReturnType<typeof useProjectShareLink>;
  update: ReturnType<typeof useUpdateProjectShareLinkMutation>;
};

export const ProjectShareLink = ({ query, update }: ProjectShareLinkProps) => {
  const [confirmOff, setConfirmOff] = useState(false);
  const { shareLink, isShareLinkError, refetchShareLink } = query;

  if (isShareLinkError) {
    return (
      <div className="flex items-center justify-between">
        Could not load link sharing.
        <Button variant="outline" size="sm" onClick={() => refetchShareLink()}>
          Retry
        </Button>
      </div>
    );
  }
  if (query.isLoadingShareLink || !shareLink)
    return <p role="status">Loading link sharing…</p>;

  const { code, isActive } = shareLink;
  const handleCopy = () => {
    if (code) {
      if (isActive) void copyLink(code);
      return;
    }
    update.mutate(
      { isActive: true },
      {
        onSuccess: (link) => {
          if (link.isActive && link.code) void copyLink(link.code);
        },
      },
    );
  };

  return (
    <section className="flex flex-col gap-2 border-b border-schemafy-glass-border pb-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-overline-xs">
          <Globe className="h-4 w-4" />
          Link sharing
        </span>
        {code && (
          <button
            type="button"
            role="switch"
            aria-label="Link sharing"
            aria-checked={isActive}
            disabled={update.isPending}
            className="schemafy-focus-ring flex h-6 w-10 items-center rounded-full bg-schemafy-dark-gray p-1 transition-colors aria-checked:bg-schemafy-blue disabled:opacity-50"
            onClick={() =>
              isActive ? setConfirmOff(true) : update.mutate({ isActive: true })
            }
          >
            <span
              className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${isActive ? 'translate-x-4' : ''}`}
            />
          </button>
        )}
      </div>
      <p className="font-caption-sm text-schemafy-dark-gray">
        {code && !isActive
          ? 'Turning sharing back on will make the same link work again.'
          : accessMessage}
      </p>
      <div className="flex items-center gap-2">
        {code && (
          <input
            aria-label="Share link"
            className="schemafy-input h-9 min-w-0 flex-1 px-3 font-body-xs"
            value={shareUrl(code)}
            readOnly
            disabled={!isActive}
            onFocus={(event) => event.target.select()}
          />
        )}
        <Button
          size="sm"
          variant="outline"
          fullWidth={!code}
          onClick={handleCopy}
          disabled={update.isPending || (!!code && !isActive)}
        >
          <Link2 className="h-4 w-4" />
          Copy link
        </Button>
      </div>
      <Dialog open={confirmOff} onOpenChange={setConfirmOff}>
        <DialogContent>
          <DialogTitle>Turn off link sharing?</DialogTitle>
          <p className="font-body-sm text-schemafy-dark-gray">
            Turning off link sharing prevents access through this link. If you
            turn it on again, the same link will work again.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmOff(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={update.isPending}
              onClick={() => {
                setConfirmOff(false);
                update.mutate({ isActive: false });
              }}
            >
              Turn off
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};
