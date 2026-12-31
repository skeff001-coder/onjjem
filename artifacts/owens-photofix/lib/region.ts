// Works out if the person is in the USA, so the app opens the right website
// (onjjem.com for the UK, onjjem.com/us for America) and shows the right wording.
function detectUS(): boolean {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (tz.startsWith("America/") || tz.startsWith("US/") || tz === "Pacific/Honolulu") return true;
  } catch {}
  try {
    const loc = Intl.NumberFormat().resolvedOptions().locale || "";
    if (/[-_]US\b/i.test(loc)) return true;
  } catch {}
  return false;
}

export const IS_US = detectUS();
export const SITE = IS_US ? "https://onjjem.com/us/" : "https://onjjem.com/";

export const MUG_URL = IS_US ? "https://onjjem.com/us/mug" : "https://onjjem.com/mug";
// Pictures made for the app. They live on the website, so swapping a file there
// changes the picture in the app straight away, with no new version needed.
export const APP_IMG = "https://onjjem.com/img/app/tiles/";
export const GIFT_CARD_URL = IS_US ? "https://onjjem.com/us/gift-cards" : "https://onjjem.com/gift-cards";
// The same address as "Contact us" on onjjem.com.
export const EMAIL = "onjjemgifts@gmail.com";
export const PRIVACY_URL = "https://skeff001-coder.github.io/PRIVACY-POLICY-FOR-ONJJEM/";
export const DELIVERY_URL = IS_US ? "https://onjjem.com/us/shipping" : "https://onjjem.com/delivery.html";

// Same rule as onjjem.com: the cartoon is free in the US shop and £1.99 in the UK.
export function cartoonIsFree(): boolean {
  return IS_US;
}
