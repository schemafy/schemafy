export const maskShareCode = (text: string) =>
  text.replace(/\/share\/[^/?#\s"']+/gi, '/share/[REDACTED]');
