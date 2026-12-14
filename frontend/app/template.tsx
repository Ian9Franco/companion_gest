/**
 * Remounts page content on every client navigation so the main slot
 * cannot show a previous route while the URL has already changed.
 */
export default function RootTemplate({ children }: { children: React.ReactNode }) {
  return children;
}