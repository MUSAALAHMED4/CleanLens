import { NextResponse, NextRequest } from "next/server";
import acceptLanguage from "accept-language";
import { fallbackLng, languages, cookieName } from "./app/i18n/settings";

acceptLanguage.languages(languages);

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|assets|favicon.ico|icon.png|sw.js|images).*)"],
};

export function proxy(req: NextRequest) {
  let locale: string | undefined | null;
  if (req.cookies.has(cookieName)) locale = acceptLanguage.get(req.cookies.get(cookieName)?.value);
  if (!locale) locale = acceptLanguage.get(req.headers.get("Accept-Language"));
  if (!locale) locale = fallbackLng;

  // Redirect if lng in path is not supported
  if (
    !languages.some((loc) => req.nextUrl.pathname.startsWith(`/${loc}`)) &&
    !req.nextUrl.pathname.startsWith("/_next")
  ) {
    return NextResponse.redirect(
      new URL(`/${locale}${req.nextUrl.pathname}`, req.url)
    );
  }

  // Remember the language the visitor is browsing in
  const lngInPath = languages.find((l) => req.nextUrl.pathname.startsWith(`/${l}`));
  const response = NextResponse.next();
  if (lngInPath && req.cookies.get(cookieName)?.value !== lngInPath) {
    response.cookies.set(cookieName, lngInPath, { path: "/" });
  }
  return response;
}
