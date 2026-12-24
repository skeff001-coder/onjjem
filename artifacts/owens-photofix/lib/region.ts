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
      { name: "Mugs", icon: "cafe-outline", url: "https://onjjem.com/us/shop-mugs" },
      { name: "Wall Art & Prints", icon: "image-outline", url: "https://onjjem.com/us/shop-prints" },
      { name: "Blankets & Tapestries", icon: "bed-outline", url: "https://onjjem.com/us/shop-tapestries" },
      { name: "Home", icon: "home-outline", url: "https://onjjem.com/us/shop-home" },
      { name: "Clothing", icon: "shirt-outline", url: "https://onjjem.com/us/shop-clothing" },
      { name: "Gift e-cards", icon: "card-outline", url: "https://onjjem.com/us/gift-cards" },
    ]
  : [
      // Same names and order as the onjjem.com menu.
      { name: "Gallery Canvases", icon: "image-outline", url: "https://onjjem.com/canvas" },
      { name: "Posters", icon: "easel-outline", url: "https://onjjem.com/shop-posters" },
      { name: "Wall Murals", icon: "color-palette-outline", url: "https://onjjem.com/shop-wall-murals" },
      { name: "Tattoos, patches & badges", icon: "ribbon-outline", url: "https://onjjem.com/shop-tattoos" },
      { name: "Drinkware", icon: "cafe-outline", url: "https://onjjem.com/shop-mugs" },
      { name: "Face wrapping paper", icon: "gift-outline", url: "https://onjjem.com/giftwrap" },
      { name: "Photo blankets", icon: "bed-outline", url: "https://onjjem.com/blanket" },
      { name: "Photo cushions", icon: "heart-outline", url: "https://onjjem.com/cushions" },
      { name: "Games & jigsaws", icon: "extension-puzzle-outline", url: "https://onjjem.com/shop-fun" },
      { name: "Apparel", icon: "shirt-outline", url: "https://onjjem.com/shop-jumpers" },
      { name: "Pets", icon: "paw-outline", url: "https://onjjem.com/shop-pets" },
      { name: "Gift e-cards", icon: "card-outline", url: "https://onjjem.com/gift-cards" },
    ];

export const MUG_URL = IS_US ? "https://onjjem.com/us/mug" : "https://onjjem.com/mug";
// Pictures made for the app. They live on the website, so swapping a file there
// changes the picture in the app straight away, with no new version needed.
export const APP_IMG = "https://onjjem.com/img/app/";
export const DELIVERY_URL = IS_US ? "https://onjjem.com/us/shipping" : "https://onjjem.com/delivery.html";

// Same rule as onjjem.com: the cartoon is free in the US shop and £1.99 in the UK.
export function cartoonIsFree(): boolean {
  return IS_US;
}
