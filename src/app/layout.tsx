import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Lian Li B4-mATX Mesh · 3D CFD & Fan Control Workbench',
  description:
    'Interactive 3D CAD viewer, incompressible Eulerian CFD & thermal simulation, and Fan Control V286 curve validation workbench for the Lian Li B4-mATX Mesh.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
