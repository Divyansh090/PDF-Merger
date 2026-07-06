export { default } from "next-auth/middleware";

// Any route matched here requires the user to be logged in.
// Unauthenticated requests are redirected to /login automatically.
export const config = {
  matcher: ["/dashboard/:path*", "/api/merge/:path*"],
};
