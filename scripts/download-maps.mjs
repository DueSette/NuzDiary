// Downloads the map event files from the pret decompilations into data-source/decomps, for
// build-area-details.mjs: which trainers stand on each map and which items lie there (item
// balls and hidden items). Only these small text files are fetched, never graphics or code.
//
// Diamond/Pearl is left out: its decompilation keeps map events as binary files only.
import { mkdirSync, writeFileSync } from "node:fs";

const REPOS = {
  pokered: ["master", /^data\/maps\/objects\/\w+\.asm$/, "data/events/hidden_events.asm", "data/trainers/parties.asm"],
  pokeyellow: ["master", /^data\/maps\/objects\/\w+\.asm$/, "data/events/hidden_events.asm", "data/trainers/parties.asm"],
  pokegold: ["master", /^maps\/\w+\.asm$/, "data/maps/maps.asm", "constants/trainer_constants.asm"],
  pokecrystal: ["master", /^maps\/\w+\.asm$/, "data/maps/maps.asm", "constants/trainer_constants.asm"],
  pokeruby: ["master", /^data\/maps\/\w+\/(map\.json|scripts\.inc)$/, "data/item_ball_scripts.inc"],
  pokeemerald: ["master", /^data\/maps\/\w+\/(map\.json|scripts\.inc)$/, "data/scripts/item_ball_scripts.inc"],
  // FireRed keeps its route trainers' scripts in one shared file
  pokefirered: ["master", /^data\/maps\/\w+\/(map\.json|scripts\.inc)$/, "data/scripts/item_ball_scripts.inc", "data/scripts/trainers.inc"],
  pokeplatinum: ["main", /^res\/field\/maps\/\w+\/(events|header)\.json$/, "include/data/field/hidden_items.h", "include/constants/items.h"],
  pokeheartgold: ["master", /^files\/fielddata\/eventdata\/zone_event\/\w+\.json$/, "src/data/map_headers.h", "include/constants/items.h"],
};

async function fetchText(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url);
    if (response.ok) return response.text();
    if (attempt === 3) throw new Error(`${url}: HTTP ${response.status}`);
  }
}

let totalBytes = 0;
for (const [repo, [branch, pattern, ...extra]] of Object.entries(REPOS)) {
  const tree = JSON.parse(await fetchText(`https://api.github.com/repos/pret/${repo}/git/trees/${branch}?recursive=1`));
  const paths = [...tree.tree.filter((f) => f.type === "blob" && pattern.test(f.path)).map((f) => f.path), ...extra];
  for (let i = 0; i < paths.length; i += 25) {
    await Promise.all(
      paths.slice(i, i + 25).map(async (path) => {
        const text = await fetchText(`https://raw.githubusercontent.com/pret/${repo}/${branch}/${path}`);
        const out = `data-source/decomps/${repo}/${path}`;
        mkdirSync(out.slice(0, out.lastIndexOf("/")), { recursive: true });
        writeFileSync(out, text);
        totalBytes += text.length;
      }),
    );
  }
  console.log(`downloaded ${paths.length} map files from ${repo}`);
}
console.log(`map files: ${(totalBytes / 1e6).toFixed(1)} MB in all`);
