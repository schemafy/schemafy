const BASE_URL =
  import.meta.env.VITE_PUBLIC_BASE_URL ||
  'http://localhost:8080/public/api/v1.0';

const shareKey = 'oauth.shareCode';

export const takeOAuthShareCode = () => {
  const code = sessionStorage.getItem(shareKey);
  sessionStorage.removeItem(shareKey);
  return code ?? undefined;
};

export const gitHubLogin = (shareCode?: string) => {
  if (shareCode) sessionStorage.setItem(shareKey, shareCode);
  else sessionStorage.removeItem(shareKey);
  window.location.href = `${BASE_URL}/oauth/github/authorize`;
};
