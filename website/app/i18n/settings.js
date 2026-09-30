export const fallbackLng = "ar";
export const languages = [fallbackLng, "en", "tr"];
export const rtlLanguages = ["ar"];
export const defaultNS = "translation";
export const cookieName = "i18next";

export function getOptions(lng = fallbackLng, ns = defaultNS) {
  return {
    // debug: true,
    supportedLngs: languages,
    fallbackLng,
    lng,
    fallbackNS: defaultNS,
    defaultNS,
    ns,
  };
}

export function dirFor(lng) {
  return rtlLanguages.includes(lng) ? "rtl" : "ltr";
}
