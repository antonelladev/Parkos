import './globals.css';
import './landing.css';
export const metadata = {
  title: { default: 'Parkos', template: '%s · Parkos' },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
