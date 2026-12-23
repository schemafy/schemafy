import { useParams } from '@tanstack/react-router';
import { ButtonLink } from '../Button';

export const LandingHeader = () => {
  const { code } = useParams({ strict: false });
  return (
    <div className="flex min-w-0 items-center gap-2">
      {!code && (
        <ButtonLink round to="/signup" className="px-4">
          Get Started
        </ButtonLink>
      )}
      <ButtonLink
        variant={'secondary'}
        round
        to="/signin"
        search={code ? { oauthError: null, shareCode: code } : undefined}
        className={code ? 'px-2 sm:px-4' : 'px-4'}
      >
        Sign In
      </ButtonLink>
    </div>
  );
};
