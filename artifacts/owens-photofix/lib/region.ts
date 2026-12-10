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

export const SHOP_TILES = IS_US
  ? [
      { name: "Holiday Gifts", icon: "gift-outline", url: "https://onjjem.com/us/shop-christmas" },
      { name: "Mugs", icon: "cafe-outline", url: "https://onjjem.com/us/shop-mugs" },
      { name: "Wall Art & Prints", icon: "image-outline", url: "https://onjjem.com/us/shop-prints" },
      { name: "Blankets & Tapestries", icon: "bed-outline", url: "https://onjjem.com/us/shop-tapestries" },
      { name: "Home", icon: "home-outline", url: "https://onjjem.com/us/shop-home" },
      { name: "Clothing", icon: "shirt-outline", url: "https://onjjem.com/us/shop-clothing" },
    ]
  : [
      { name: "Christmas", icon: "gift-outline", url: "https://onjjem.com/shop-christmas" },
      { name: "Jumpers & clothing", icon: "shirt-outline", url: "https://onjjem.com/shop-jumpers" },
      { name: "Games, fun & party", icon: "game-controller-outline", url: "https://onjjem.com/shop-fun" },
      { name: "Home & Kitchen", icon: "cafe-outline", url: "https://onjjem.com/shop-home" },
      { name: "Wall Art", icon: "image-outline", url: "https://onjjem.com/shop-wall-art" },
      { name: "Pets", icon: "paw-outline", url: "https://onjjem.com/shop-pets" },
      { name: "Deals", icon: "pricetag-outline", url: "https://onjjem.com/shop-deals" },
      { name: "Gift cards", icon: "card-outline", url: "https://onjjem.com/gift-cards" },
    ];

export const MUG_URL = IS_US ? "https://onjjem.com/us/mug" : "https://onjjem.com/mug";
export const DEALS_URL = IS_US ? "https://onjjem.com/us/shop-christmas" : "https://onjjem.com/shop-deals";
export const DELIVERY_URL = IS_US ? "https://onjjem.com/us/shipping" : "https://onjjem.com/delivery.html";

// Same rule as onjjem.com: the cartoon is free in the US shop, and free for
// everyone from 1 November to Christmas Eve. Otherwise it is £1.99 in the UK.
export function cartoonIsFree(): boolean {
  if (IS_US) return true;
  const t = Date.now();
  return t >= Date.parse("2026-11-01T00:00:00Z") && t < Date.parse("2026-12-13T00:00:00Z");
}
