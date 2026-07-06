export { default } from "next-auth/middleware";

// Only /dashboard needs protecting now — PDF merging happens entirely
// client-side in the browser, so there's no /api/merge endpoint to guard.
export const config = {
  matcher: ["/dashboard/:path*"],
};