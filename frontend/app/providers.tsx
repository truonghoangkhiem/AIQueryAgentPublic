'use client';

import { ConvexProvider, ConvexReactClient } from 'convex/react';

/**
 * URL Convex:
 * - Nếu chạy local dev server: http://127.0.0.1:3189
 * - Nếu dùng cloud của team lead: đặt biến .env.local: NEXT_PUBLIC_CONVEX_URL="https://<your>.convex.cloud"
 */
const convexUrl =
  process.env.NEXT_PUBLIC_CONVEX_URL ?? 'http://127.0.0.1:3189';

const convex = new ConvexReactClient(convexUrl);

export default function Providers({ children }: { children: React.ReactNode }) {
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
