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

// Every gift on the home screen: name, page on the website and picture.
// "img" is the picture's name in onjjem.com/img/app/tiles/, "local" is the copy inside the app.
export type ShopTile = { name: string; url: string; img: string; local: number; wide?: boolean };

export const SHOP_TILES: ShopTile[] = IS_US
  ? [
      { name: "Mugs", url: "https://onjjem.com/us/shop-mugs", img: "us-mugs.jpg", local: require("@/assets/images/tiles/us-mugs.jpg") },
      { name: "Wall Art & Prints", url: "https://onjjem.com/us/shop-prints", img: "posters.jpg", local: require("@/assets/images/tiles/posters.jpg") },
      { name: "Blankets & Tapestries", url: "https://onjjem.com/us/shop-tapestries", img: "us-blankets.jpg", local: require("@/assets/images/tiles/us-blankets.jpg") },
      { name: "Home", url: "https://onjjem.com/us/shop-home", img: "us-home.jpg", local: require("@/assets/images/tiles/us-home.jpg") },
      { name: "Clothing", url: "https://onjjem.com/us/shop-clothing", img: "apparel.jpg", local: require("@/assets/images/tiles/apparel.jpg") },
      { name: "Gift e-cards", url: "https://onjjem.com/us/gift-cards", img: "us-gift-card.jpg", local: require("@/assets/images/tiles/us-gift-card.jpg") },
    ]
  : [
      // Same names and order as the onjjem.com homepage.
      { name: "Gallery Canvases", url: "https://onjjem.com/canvas", img: "canvas.jpg", local: require("@/assets/images/tiles/canvas.jpg") },
      { name: "Phone cases", url: "https://onjjem.com/phone-case", img: "phone-case.jpg", local: require("@/assets/images/tiles/phone-case.jpg") },
      { name: "Drinkware", url: "https://onjjem.com/shop-mugs", img: "drinkware.jpg", local: require("@/assets/images/tiles/drinkware.jpg") },
      { name: "Photo blankets", url: "https://onjjem.com/blanket", img: "blanket.jpg", local: require("@/assets/images/tiles/blanket.jpg") },
      { name: "Photo cushions", url: "https://onjjem.com/cushions", img: "cushion.jpg", local: require("@/assets/images/tiles/cushion.jpg") },
      { name: "Face wrapping paper", url: "https://onjjem.com/giftwrap", img: "giftwrap.jpg", local: require("@/assets/images/tiles/giftwrap.jpg") },
      { name: "Pets", url: "https://onjjem.com/shop-pets", img: "pets.jpg", local: require("@/assets/images/tiles/pets.jpg") },
      { name: "Games & jigsaws", url: "https://onjjem.com/shop-fun", img: "jigsaw.jpg", local: require("@/assets/images/tiles/jigsaw.jpg") },
      { name: "Posters", url: "https://onjjem.com/shop-posters", img: "posters.jpg", local: require("@/assets/images/tiles/posters.jpg") },
      { name: "Wall Murals", url: "https://onjjem.com/shop-wall-murals", img: "murals.jpg", local: require("@/assets/images/tiles/murals.jpg") },
      { name: "Home & kitchen", url: "https://onjjem.com/shop-home", img: "kitchen.jpg", local: require("@/assets/images/tiles/kitchen.jpg") },
      { name: "Cards & stationery", url: "https://onjjem.com/shop-stationery", img: "cards.jpg", local: require("@/assets/images/tiles/cards.jpg") },
      { name: "Tattoos, patches & badges", url: "https://onjjem.com/shop-tattoos", img: "tattoos.jpg", local: require("@/assets/images/tiles/tattoos.jpg") },
      { name: "Apparel", url: "https://onjjem.com/shop-jumpers", img: "apparel.jpg", local: require("@/assets/images/tiles/apparel.jpg") },
      { name: "Gift e-cards", url: "https://onjjem.com/gift-cards", img: "gift-card-wide.jpg", local: require("@/assets/images/tiles/gift-card-wide.jpg"), wide: true },
    ];

export const MUG_URL = IS_US ? "https://onjjem.com/us/mug" : "https://onjjem.com/mug";
// Pictures made for the app. They live on the website, so swapping a file there
// changes the picture in the app straight away, with no new version needed.
export const APP_IMG = "https://onjjem.com/img/app/tiles/";
export const GIFT_CARD_URL = IS_US ? "https://onjjem.com/us/gift-cards" : "https://onjjem.com/gift-cards";
export const DELIVERY_URL = IS_US ? "https://onjjem.com/us/shipping" : "https://onjjem.com/delivery.html";

// Same rule as onjjem.com: the cartoon is free in the US shop and £1.99 in the UK.
export function cartoonIsFree(): boolean {
  return IS_US;
}
