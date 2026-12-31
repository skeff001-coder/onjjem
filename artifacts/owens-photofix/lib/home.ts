// What the front page says and shows.
//
// This copy is built into the app, so the page always opens. The app then looks for a newer
// one at onjjem.com/img/app/home.json. Change that file and the front page changes on
// everyone's phone the next time they open the app: no new version, no waiting for Apple.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { IS_US } from "@/lib/region";

export type Tile = { name: string; from?: string; url: string; img: string };
export type Review = { name: string; bought: string; text: string };
export type Home = {
  notice: { text: string; url?: string } | null;
  hero: { img: string; title: string; text: string };
  cartoon: { title: string; button: string; note: string };
  tiles: Tile[];
  feature: { img: string; label: string; title: string; text: string; price: string; button: string; url: string } | null;
  gift: { img: string; title: string; text: string; url: string } | null;
  points: { icon: string; text: string }[];
  reviews: Review[];
};

const FEED = "https://onjjem.com/img/app/home.json";
const SAVED = "onjjem_home_v1";
const W = "https://onjjem.com/";

// Real customer reviews only. Keep in step with the reviews on onjjem.com.
const REVIEWS: Review[] = [
  { name: "Louise", bought: "Blanket and wrapping paper", text: "Easy to order from, fast delivery and great quality." },
  { name: "Worz", bought: "Personalised gifts", text: "Very professional, fast and friendly. Would recommend to anyone." },
  { name: "Lee Jones", bought: "Personalised gift", text: "Brilliant product... & well worth the money." },
];

const UK: Home = {
  notice: null,
  hero: {
    img: "front.jpg",
    title: "Turn your favourite photos\ninto luxury keepsakes",
    text: "Canvases, blankets, mugs and more.\nPrinted in the UK.",
  },
  cartoon: { title: "Your photo,\nas a cartoon", button: "Cartoon my photo", note: "Preview free" },
  tiles: [
    { name: "Canvases", from: "From £19.99", url: W + "canvas", img: "canvas.jpg" },
    { name: "Blankets", from: "From £49.99", url: W + "blanket", img: "blanket.jpg" },
    { name: "Mugs & bottles", from: "From £12.99", url: W + "shop-mugs", img: "drinkware.jpg" },
    { name: "Face wrapping paper", from: "£19.99", url: W + "giftwrap", img: "giftwrap.jpg" },
    { name: "Cushions", from: "From £23.49", url: W + "cushions", img: "cushion.jpg" },
    { name: "2027 calendars", from: "£24.99", url: W + "calendar", img: "calendar.jpg" },
    { name: "Games & jigsaws", from: "From £15.99", url: W + "shop-fun", img: "jigsaw.jpg" },
    { name: "Clothing", from: "From £15.99", url: W + "shop-jumpers", img: "apparel.jpg" },
    { name: "Phone cases", from: "From £17.99", url: W + "phone-case", img: "phone-case.jpg" },
    { name: "Pets", from: "From £12.99", url: W + "shop-pets", img: "pets.jpg" },
    { name: "Posters", from: "From £15.49", url: W + "shop-posters", img: "posters.jpg" },
    { name: "Wall murals", from: "From £15.49", url: W + "shop-wall-murals", img: "murals.jpg" },
    { name: "Home & kitchen", from: "From £7.49", url: W + "shop-home", img: "kitchen.jpg" },
    { name: "Cards & stationery", from: "From £3.99", url: W + "shop-stationery", img: "cards.jpg" },
    { name: "Hanging wall art", from: "From £24.99", url: W + "poster-hanger", img: "hanging.jpg" },
    { name: "Tattoos & badges", from: "From £6.99", url: W + "shop-tattoos", img: "tattoos.jpg" },
  ],
  feature: {
    img: "magic.jpg",
    label: "Watch it appear",
    title: "The Magic Reveal Mug",
    text: "Black when it's cold. Pour in a hot drink and your photo appears.",
    price: "£14.99",
    button: "Make a magic mug",
    url: W + "mug",
  },
  gift: { img: "ecard.jpg", title: "Gift e-cards", text: "£5 to £100 by email", url: W + "gift-cards" },
  points: [
    { icon: "cube-outline", text: "Free UK delivery" },
    { icon: "eye-outline", text: "See it first" },
    { icon: "lock-closed-outline", text: "Secure checkout" },
  ],
  reviews: REVIEWS,
};

const US: Home = {
  notice: null,
  hero: {
    img: "us-front.jpg",
    title: "Your photo on a gift\nthey'll love",
    text: "Mugs, blankets, wall art and more.\nMade to order in the USA.",
  },
  cartoon: { title: "Your photo,\nas a cartoon", button: "Cartoon my photo", note: "Preview free" },
  tiles: [
    { name: "Photo mugs", from: "From $19.99", url: W + "us/mug", img: "us-mugs.jpg" },
    { name: "Photo blankets", from: "From $49.99", url: W + "us/blanket", img: "blanket.jpg" },
    { name: "Wall tapestries", from: "From $44.99", url: W + "us/tapestry", img: "us-tapestry.jpg" },
    { name: "Canvas prints", from: "From $64.99", url: W + "us/canvas", img: "canvas.jpg" },
    { name: "Prints & posters", from: "From $19.99", url: W + "us/prints", img: "posters.jpg" },
    { name: "Tees & hoodies", from: "From $24.99", url: W + "us/tshirts", img: "us-tees.jpg" },
    { name: "Bedspreads", from: "From $119.99", url: W + "us/bedspread", img: "us-blankets.jpg" },
    { name: "Photo golf balls", from: "From $65.99", url: W + "us/golf", img: "us-golf.jpg" },
    { name: "Candles & home", url: W + "us/shop-home", img: "us-home.jpg" },
    { name: "Photo cards", url: W + "us/cards", img: "cards.jpg" },
  ],
  feature: null,
  gift: { img: "ecard.jpg", title: "Gift e-cards", text: "Emailed in minutes", url: W + "us/gift-cards" },
  points: [
    { icon: "cube-outline", text: "Free US shipping" },
    { icon: "eye-outline", text: "See it first" },
    { icon: "lock-closed-outline", text: "Secure checkout" },
  ],
  reviews: REVIEWS,
};

const BUILT_IN: Home = IS_US ? US : UK;

// ── Checking what comes from the website, so a slip in that file can never break the page ──
const str = (v: unknown, max = 220) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const ours = (v: unknown) => str(v) && (v as string).startsWith(W);
const pic = (v: unknown) => str(v, 80) && /^[a-z0-9][a-z0-9._-]*\.(jpg|webp|png)$/i.test(v as string);
const obj = (v: any) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);

function merge(raw: any): Home {
  const n = obj(raw);
  if (!n) return BUILT_IN;
  const h = { ...BUILT_IN };
  if (n.notice === null) h.notice = null;
  else if (obj(n.notice) && str(n.notice.text, 90)) h.notice = { text: n.notice.text, url: ours(n.notice.url) ? n.notice.url : undefined };
  if (obj(n.hero) && pic(n.hero.img) && str(n.hero.title, 90) && str(n.hero.text)) h.hero = n.hero;
  if (obj(n.cartoon) && str(n.cartoon.title, 60) && str(n.cartoon.button, 40) && str(n.cartoon.note, 40)) h.cartoon = n.cartoon;
  if (Array.isArray(n.tiles)) {
    const t = n.tiles.filter((x: any) => obj(x) && str(x.name, 40) && ours(x.url) && pic(x.img) && (x.from === undefined || str(x.from, 30)));
    if (t.length >= 4) h.tiles = t.slice(0, 30);
  }
  if (n.feature === null) h.feature = null;
  else if (obj(n.feature) && pic(n.feature.img) && ours(n.feature.url) && str(n.feature.title, 60) && str(n.feature.text) && str(n.feature.button, 40)) {
    h.feature = { ...n.feature, label: str(n.feature.label, 40) ? n.feature.label : "", price: str(n.feature.price, 30) ? n.feature.price : "" };
  }
  if (n.gift === null) h.gift = null;
  else if (obj(n.gift) && pic(n.gift.img) && ours(n.gift.url) && str(n.gift.title, 60) && str(n.gift.text)) h.gift = n.gift;
  if (Array.isArray(n.reviews)) {
    const r = n.reviews.filter((x: any) => obj(x) && str(x.name, 40) && str(x.bought, 60) && str(x.text, 400));
    if (r.length) h.reviews = r.slice(0, 12);
  }
  return h;
}

export function useHome(): Home {
  const [home, setHome] = useState<Home>(BUILT_IN);
  useEffect(() => {
    let on = true;
    const show = (text: string | null) => {
      if (!on || !text) return false;
      try {
        const all = JSON.parse(text);
        if (all?.v !== 1) return false;
        setHome(merge(IS_US ? all.us : all.uk));
        return true;
      } catch {
        return false;
      }
    };
    (async () => {
      let last: string | null = null;
      try { last = await AsyncStorage.getItem(SAVED); } catch {}
      show(last);
      const stop = new AbortController();
      const t = setTimeout(() => stop.abort(), 6000);
      try {
        const r = await fetch(FEED, { signal: stop.signal });
        if (r.ok) {
          const text = await r.text();
          if (text !== last && show(text)) await AsyncStorage.setItem(SAVED, text);
        }
      } catch {
        // No signal: the page already has everything it needs.
      } finally {
        clearTimeout(t);
      }
    })();
    return () => { on = false; };
  }, []);
  return home;
}
