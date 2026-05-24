/**
 * One-time merge: data/season_rewards.json → data/areas.json rewards[] with label「赛季奖励」.
 * Run: node scripts/merge_season_rewards_into_areas.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const areasPath = path.join(root, "data", "areas.json");
const sidecarPath = path.join(root, "data", "season_rewards.json");

const SEASON_LABEL = "赛季奖励";

function stripBom(raw) {
  return raw.replace(/^\uFEFF/, "");
}

function parseSeasonValue(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  for (const suffix of ["|M", "|Q", "|H", "|O"]) {
    if (trimmed.endsWith(suffix)) {
      const text = trimmed.slice(0, -suffix.length).trim();
      if (!text) return null;
      return { text, priority: suffix.slice(1) };
    }
  }
  return { text: trimmed, priority: "" };
}

function isSeasonLabel(label) {
  const t = (label ?? "").trim();
  return t === "Season" || t.toLowerCase() === "season" || t === SEASON_LABEL;
}

function rewardKey(reward) {
  return `${reward.label.trim()}\0${reward.text.trim()}\0${(reward.priority ?? "").trim().toUpperCase()}`;
}

function upsertSeasonReward(rewards, seasonReward) {
  const filtered = rewards.filter((r) => !isSeasonLabel(r.label));
  const next = {
    label: SEASON_LABEL,
    text: seasonReward.text,
    priority: seasonReward.priority,
  };
  return [next, ...filtered];
}

function normalizeMapRewards(rewards) {
  const withoutLegacy = rewards
    .filter((r) => !isSeasonLabel(r.label))
    .map((r) => ({ ...r }));
  const seen = new Set();
  const deduped = [];
  for (const reward of withoutLegacy) {
    const key = rewardKey(reward);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(reward);
  }
  return deduped;
}

function stripSeasonFields(entry) {
  if (entry && typeof entry === "object") {
    delete entry.seasonReward;
  }
}

const areas = JSON.parse(stripBom(fs.readFileSync(areasPath, "utf8")));
const sidecar = fs.existsSync(sidecarPath)
  ? JSON.parse(stripBom(fs.readFileSync(sidecarPath, "utf8")))
  : {};

const mapIndex = new Map();
for (const section of areas.sections ?? []) {
  stripSeasonFields(section.town);
  for (const map of section.maps ?? []) {
    mapIndex.set(map.name, map);
    stripSeasonFields(map);
    map.rewards = normalizeMapRewards(map.rewards ?? []);
  }
}

let merged = 0;
let skippedMissing = 0;
for (const [areaName, rawValue] of Object.entries(sidecar)) {
  const parsed = parseSeasonValue(String(rawValue ?? ""));
  if (!parsed) continue;
  const map = mapIndex.get(areaName);
  if (!map) {
    skippedMissing += 1;
    console.warn(`skip (no map in areas.json): ${areaName}`);
    continue;
  }
  map.rewards = upsertSeasonReward(map.rewards ?? [], parsed);
  merged += 1;
}

// Rename any remaining legacy Season labels (should be none after normalizeMapRewards).
for (const map of mapIndex.values()) {
  for (const reward of map.rewards ?? []) {
    if (isSeasonLabel(reward.label) && reward.label !== SEASON_LABEL) {
      reward.label = SEASON_LABEL;
    }
  }
}

fs.writeFileSync(areasPath, `${JSON.stringify(areas, null, 2)}\n`, "utf8");
console.log(`merged ${merged} season reward(s); skipped ${skippedMissing} missing map(s)`);
