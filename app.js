"use strict";

const LAUNCHER = "project-slippi/slippi-launcher";
const RANK_FILE = "src/renderer/services/slippi/calculate_rank.ts";
const DAY_FILE = "src/renderer/pages/home/overview/ranked_day_status/ranked_day_status.tsx";
const API = "https://internal.slippi.gg/graphql";
const STORAGE_KEY = "slippi-ranks:connect-code";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Slippi Launcher v2.15.2, for when GitHub cannot be read.
const BUILT_IN = {
  ref: "v2.15.2",
  setsRequired: 5,
  thresholds: [
    ["GRANDMASTER", 2191.75, true], ["MASTER3", 2350], ["MASTER2", 2275], ["MASTER1", 2191.75],
    ["DIAMOND3", 2136.28], ["DIAMOND2", 2073.67], ["DIAMOND1", 2003.92],
    ["PLAT3", 1927.03], ["PLAT2", 1843], ["PLAT1", 1751.83],
    ["GOLD3", 1653.52], ["GOLD2", 1548.07], ["GOLD1", 1435.48],
    ["SILVER3", 1315.75], ["SILVER2", 1188.88], ["SILVER1", 1054.87],
    ["BRONZE3", 913.72], ["BRONZE2", 765.43],
  ].map(([key, min, placement]) => ({ key, min, placement: Boolean(placement) })),
  lowest: "BRONZE1",
  dayOffset: Date.UTC(2024, 3, 15, 8, 0, 0),
  dayPeriod: 4,
};

// Names and colours as slippi.gg shows them.
const TIERS = {
  BRONZE: ["Bronze", "#E06A36"],
  SILVER: ["Silver", "#B5A5B7"],
  GOLD: ["Gold", "#F6A51E"],
  PLAT: ["Platinum", "#91E8E0"],
  DIAMOND: ["Diamond", "#5DDFF4"],
  MASTER: ["Master", "#6847BA"],
  GRANDMASTER: ["Grandmaster", "#E51D13"],
};

const $ = (id) => document.getElementById(id);
const fmt2 = (n) => n.toFixed(2);
const dateFmt = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

function splitKey(key) {
  const m = /^([A-Z]+?)(\d)?$/.exec(key);
  return m ? { tier: m[1], division: m[2] || "" } : { tier: key, division: "" };
}

function rankName(key) {
  const { tier, division } = splitKey(key);
  const name = TIERS[tier] ? TIERS[tier][0] : tier.charAt(0) + tier.slice(1).toLowerCase();
  return division ? `${name} ${division}` : name;
}

function rankColour(key) {
  const tier = TIERS[splitKey(key).tier];
  return tier ? tier[1] : "#888888";
}

function parseRanks(src) {
  const sets = /SETS_REQUIRED_FOR_RANK\s*=\s*(\d+)/.exec(src);
  const re = /rating\s*>=\s*([\d.]+)\s*(&&\s*hasPlacement\s*)?\)\s*\{[^}]*?return\s+Rank\.(\w+)/g;
  const thresholds = [...src.matchAll(re)].map((m) => ({
    key: m[3], min: Number(m[1]), placement: Boolean(m[2]),
  }));
  const returns = [...src.matchAll(/return\s+Rank\.(\w+)/g)].map((m) => m[1]);
  const lowest = returns[returns.length - 1];
  const plain = thresholds.filter((t) => !t.placement);
  const descending = plain.every((t, i) => i === 0 || t.min < plain[i - 1].min);
  if (!sets || plain.length < 10 || !descending || thresholds.some((t) => t.key === lowest)) {
    throw new Error("rank file changed shape");
  }
  return { setsRequired: Number(sets[1]), thresholds, lowest };
}

function parseDays(src) {
  const off = /FREE_ACCESS_OFFSET_FROM\s*=\s*new Date\(Date\.UTC\(([\d,\s]+)\)\)/.exec(src);
  const per = /(\d+)\s*-\s*\(daysSinceStart\s*%\s*(\d+)\)/.exec(src);
  if (!off || !per || per[1] !== per[2]) throw new Error("ranked day file changed shape");
  return { dayOffset: Date.UTC(...off[1].split(",").map(Number)), dayPeriod: Number(per[2]) };
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.text();
}

async function loadRules() {
  let ref = "main";
  try {
    const res = await fetch(`https://api.github.com/repos/${LAUNCHER}/releases/latest`);
    if (res.ok) ref = (await res.json()).tag_name || ref;
  } catch (e) {
    // The rate limit or a network error: read the default branch instead.
  }
  const raw = (file) => `https://raw.githubusercontent.com/${LAUNCHER}/${ref}/${file}`;
  try {
    const [rankSrc, daySrc] = await Promise.all([fetchText(raw(RANK_FILE)), fetchText(raw(DAY_FILE))]);
    return { ...parseRanks(rankSrc), ...parseDays(daySrc), ref, live: true };
  } catch (e) {
    console.warn("Using the built-in copy:", e);
    return { ...BUILT_IN, live: false };
  }
}

function rankFor(rules, rating, hasPlacement, sets) {
  if (!sets) return "NONE";
  if (sets < rules.setsRequired) return "PENDING";
  for (const t of rules.thresholds) {
    if (rating >= t.min && (!t.placement || hasPlacement)) return t.key;
  }
  return rules.lowest;
}

function renderSources(rules) {
  const link = (file, text) => el("a", { href: `https://github.com/${LAUNCHER}/blob/${rules.ref}/${file}`, textContent: text });
  $("sources").replaceChildren(
    rules.live ? "Rules read just now from Slippi Launcher " : "GitHub could not be read, so these are the rules of Slippi Launcher ",
    el("a", { href: `https://github.com/${LAUNCHER}/tree/${rules.ref}`, textContent: rules.ref }),
    ": ", link(RANK_FILE, "rank thresholds"), " and ", link(DAY_FILE, "free ranked days"),
    ". Player data from ", el("a", { href: "https://slippi.gg", textContent: "slippi.gg" }), ".",
  );
}

function renderThresholds(rules, current) {
  const byKey = Object.fromEntries(rules.thresholds.filter((t) => !t.placement).map((t) => [t.key, t]));
  const gm = rules.thresholds.find((t) => t.placement);
  const tiers = [];
  for (const t of [...rules.thresholds].reverse()) {
    const { tier } = splitKey(t.key);
    if (!t.placement && !tiers.includes(tier)) tiers.push(tier);
  }
  const lowestTier = splitKey(rules.lowest).tier;
  if (!tiers.includes(lowestTier)) tiers.unshift(lowestTier);

  const cell = (key) => {
    const t = byKey[key];
    let text = t ? fmt2(t.min) : "";
    if (key === rules.lowest) {
      const above = rules.thresholds.filter((x) => !x.placement).at(-1);
      text = `under ${fmt2(above.min)}`;
    }
    return el("td", { className: key === current ? "current" : "", textContent: text });
  };
  const swatch = (key) => el("span", { className: "swatch", style: `background:${rankColour(key)}` });

  const rows = tiers.map((tier) => el("tr", {},
    el("th", { scope: "row" }, swatch(`${tier}1`), rankName(`${tier}1`).replace(/ 1$/, "")),
    ...["1", "2", "3"].map((d) => cell(`${tier}${d}`)),
  ));
  if (gm) {
    rows.push(el("tr", {},
      el("th", { scope: "row" }, swatch(gm.key), rankName(gm.key)),
      el("td", { colSpan: 3, className: gm.key === current ? "current" : "", textContent: `${fmt2(gm.min)} and a daily leaderboard placement` }),
    ));
  }
  $("tiers").tBodies[0].replaceChildren(...rows.reverse());
  $("thr-note").textContent = `the minimum rating for each rank. a rank shows after ${rules.setsRequired} ranked sets.`;
}

function plural(n, noun) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function duration(ms) {
  const mins = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (!d && !h && !m) return "seconds";
  if (!d && !h) return plural(m, "minute");
  if (!d) return `${plural(h, "hour")} and ${plural(m, "minute")}`;
  return `${plural(d, "day")}, ${plural(h, "hour")} and ${plural(m, "minute")}`;
}

const YES_MARK = "✅️";
const NO_MARK = "❌️";

function emojiIcon(mark) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">${mark}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

let shownActive = null;

function showDayInTab(active) {
  if (active === shownActive) return;
  shownActive = active;
  document.title = active
    ? `${YES_MARK} YES: Slippi ranked is free to play right now`
    : `${NO_MARK} NO: Slippi ranked is not free to play yet`;
  document.querySelector("link[rel~='icon']").href = emojiIcon(active ? YES_MARK : NO_MARK);
}

function rankedDay(rules, now) {
  const days = Math.floor((now - rules.dayOffset) / MS_PER_DAY);
  let until = rules.dayPeriod - (days % rules.dayPeriod);
  if (until === rules.dayPeriod) until = 0;
  const start = rules.dayOffset + (days + until) * MS_PER_DAY;
  return { active: until === 0, start, end: start + MS_PER_DAY };
}

function renderDay(rules) {
  const now = Date.now();
  const day = rankedDay(rules, now);
  $("day-answer").textContent = day.active ? "YES" : "NO";
  showDayInTab(day.active);
  $("day-countdown").textContent = day.active
    ? `you have ${duration(day.end - now)} left to grind!`
    : `you gotta wait ${duration(day.start - now)}`;
  const period = rules.dayPeriod * MS_PER_DAY;
  const firstNext = day.active ? day.start + period : day.start;
  const next = [0, 1, 2, 3].map((i) => firstNext + i * period);
  const items = next.map((t) => el("li", { textContent: dateFmt.format(t) }));
  if (day.active) items.unshift(el("li", { textContent: `now, until ${dateFmt.format(day.end)}` }));
  $("day-next").replaceChildren(...items);
  const hour = new Date(rules.dayOffset).toISOString().slice(11, 16);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  $("day-note").textContent = `every ${rules.dayPeriod} days ranked is free for everyone for 24 hours from ${hour} UTC, and subscribers can play it any day. times are in ${zone}.`;
}

function normaliseCode(text) {
  return text.trim().toUpperCase().replace("-", "#");
}

// slippi.gg's own form, since "#" would start the address's fragment.
function slug(code) {
  return code.toLowerCase().replace("#", "-");
}

function codeFromAddress() {
  const value = new URLSearchParams(location.search).get("code");
  return value ? normaliseCode(value) : null;
}

function showCodeInAddress(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set("code", slug(code));
  else url.searchParams.delete("code");
  history.replaceState(null, "", url);
}

const QUERY = `query SlippiRanks($cc: String) {
  getUser(connectCode: $cc) {
    displayName
    connectCode { code }
    activeSubscription { level }
    rankedNetplayProfile {
      ratingOrdinal ratingUpdateCount wins losses
      dailyGlobalPlacement dailyRegionalPlacement mmr
      season { name }
    }
  }
}`;

async function fetchPlayer(code) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { cc: code } }),
  });
  if (!res.ok) throw new Error(`Slippi answered ${res.status}`);
  const body = await res.json();
  if (body.errors && body.errors.length) throw new Error(body.errors[0].message);
  return body.data && body.data.getUser;
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function renderPlayer(rules, user) {
  const p = user.rankedNetplayProfile || {};
  const rating = typeof p.ratingOrdinal === "number" ? p.ratingOrdinal : null;
  const sets = p.ratingUpdateCount || 0;
  const placed = Boolean(p.dailyGlobalPlacement || p.dailyRegionalPlacement);
  const key = rankFor(rules, rating, placed, sets);
  const code = user.connectCode ? user.connectCode.code : "";

  const rows = [];
  const row = (label, ...value) => rows.push(el("dt", { textContent: label }), el("dd", {}, ...value));
  if (rating !== null && sets) row("rating", fmt2(rating));
  if (key === "PENDING") row("sets", `${sets} of ${rules.setsRequired} played for a rank`);
  if (key !== "NONE" && key !== "PENDING") {
    const next = rules.thresholds.filter((t) => !t.placement && t.min > rating).at(-1);
    const gm = rules.thresholds.find((t) => t.placement);
    if (next) row("next rank", `${rankName(next.key)} at ${fmt2(next.min)}, ${fmt2(next.min - rating)} to go`);
    else if (gm && key !== gm.key) row("next rank", `${rankName(gm.key)} needs a daily leaderboard placement`);
    row("sets", `${p.wins || 0} won, ${p.losses || 0} lost`);
  }
  if (typeof p.mmr === "number") row("matchmaking rating", Math.round(p.mmr).toString());
  const places = [];
  if (p.dailyGlobalPlacement) places.push(`${ordinal(p.dailyGlobalPlacement)} global`);
  if (p.dailyRegionalPlacement) places.push(`${ordinal(p.dailyRegionalPlacement)} regional`);
  if (places.length) row("placement today", places.join(", "));
  if (p.season && p.season.name) row("season", p.season.name);
  const level = user.activeSubscription ? user.activeSubscription.level : "NONE";
  row("ranked access", level && level !== "NONE" ? "subscriber, any day" : "free ranked days only");

  const title = key === "NONE" ? "No ranked sets this season" : key === "PENDING" ? "Rank pending" : rankName(key);
  $("me-result").replaceChildren(
    el("p", { className: "player" },
      el("strong", { textContent: user.displayName || code }), " ", el("span", { className: "code", textContent: code }), " ",
      el("a", { href: `https://slippi.gg/user/${slug(code)}`, textContent: "profile on slippi.gg" })),
    el("p", { className: "rank" }, el("span", { className: "swatch big", style: `background:${rankColour(key)}` }), title),
    el("dl", {}, ...rows),
  );
  return key;
}

function showMessage(text) {
  $("me-result").replaceChildren(el("p", { className: "message", textContent: text }));
}

async function lookUp(rules, code) {
  showMessage(`Looking up ${code}...`);
  try {
    const user = await fetchPlayer(code);
    if (!user) {
      showMessage(`Slippi has no player with the code ${code}.`);
      renderThresholds(rules, null);
      return;
    }
    renderThresholds(rules, renderPlayer(rules, user));
  } catch (e) {
    showMessage(`Could not reach Slippi: ${e.message}`);
  }
}

async function main() {
  const rules = await loadRules();
  renderSources(rules);
  renderThresholds(rules, null);
  renderDay(rules);
  setInterval(() => renderDay(rules), 1000);

  const input = $("code");
  $("lookup").addEventListener("submit", (event) => {
    event.preventDefault();
    const code = normaliseCode(input.value);
    if (!code.includes("#")) {
      showMessage("A connect code looks like ABCD#123.");
      return;
    }
    input.value = code;
    localStorage.setItem(STORAGE_KEY, code);
    showCodeInAddress(code);
    lookUp(rules, code);
  });
  $("forget").addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    showCodeInAddress(null);
    input.value = "";
    $("me-result").replaceChildren();
    renderThresholds(rules, null);
  });

  // A code in the address is shown without replacing the saved one.
  const fromAddress = codeFromAddress();
  const start = fromAddress || localStorage.getItem(STORAGE_KEY);
  if (start && start.includes("#")) {
    input.value = start;
    showCodeInAddress(start);
    lookUp(rules, start);
  } else if (fromAddress) {
    showMessage("A connect code looks like ABCD#123.");
  }
}

main();
