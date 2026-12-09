# Z-Image Turbo evaluation — 24-picture test

**Model:** Z-Image Turbo (int8), via Patchbay on machine `<box>` (RTX 3060 12 GB), production `ep7-qwen4-z-image-eval`.
**Date:** 2026-12-07. One take per prompt, random seed each (no fixed seed), 8 fixed steps, no negative prompt.
**Total wall time:** ~10.5 minutes for all 24 pictures, run sequentially. First picture took 39 s (includes ~10 s picture-server start); the 2048×2048 picture took 87 s; everything else 15–27 s.

## Test plan and rationale

The 24 prompts were chosen to probe both sides of what current image models are known to struggle with, spread across the five available shapes:

| Group | Tests | Why |
|---|---|---|
| Photoreal product & scene (t01–t03) | mug, waffles, forest | Baseline: simple composition, lighting, material, depth of field — expected strength. The waffle prompt asks for *three* waffles to also test counting. |
| Portraits (t04–t05) | elderly fisherman, woman with hand on face | Face coherence is a common failure point; t05 deliberately puts fingers against a cheek, a classic hand–face interaction failure. |
| Text rendering (t06–t08) | shop sign, book cover, neon sign | In-image text is the most famous weakness; short uppercase phrases in three different styles/fonts test it fairly. |
| Counting & spatial relations (t09–t11) | balloon count, animals placed on/under/near furniture, chess rooks | Exact counts and object placement are known weaknesses; the chess test combines count, piece identity, and a real-world grid. |
| Hands (t12–t13) | guitar fretboard, holding a cup | Hands are the other classic weakness; both prompts require fingers interacting with an object. |
| Animals (t14–t15) | running corgi, chameleon macro | Animal anatomy and fur/skin texture; t14 adds motion. |
| Architecture & detail (t16–t17) | gothic cathedral at 2K, futuristic skyline | Fine repeating detail at the highest resolution the model offers, plus a stylized scene with flying vehicles. |
| Stylized art (t18–t20) | watercolor, pixel art, art-deco poster | Style transfer fidelity; t20 includes the word "ALPINA" to combine style and text. |
| Reflections (t21) | woman at an antique mirror | Mirror reflections require the model to render a consistent second view — a known hard case. |
| Complex scene (t22) | busy farmers market | Many people and objects at once; tests coherence under crowding. |
| Infographic (t23) | labeled solar system | The hardest combination: structure + count (8 planets) + 8 correct labels. |
| Fine detail at low res (t24) | dragonfly wings at `small` (672×384) | Whether the smallest shape can still carry intricate vein structure. |

Settings were chosen per test: `square` for portraits/objects, `wide` for scenes and action, `sheet` for sign/panorama-style tests, `square2k` once (t16) to check whether higher resolution actually adds detail, and `small` once (t24) to check the low-res floor.

## Per-picture results

Paths are relative to the Patchbay files dir `<patchbay>/data/productions/ep7-qwen4-z-image-eval/files/<step-id>/`; copies live in `showcase/pictures/`.

### t01 — matte black mug · square · 39 s (incl. server start)
`…/n_707bfgerzs/mxd584yc-t01-mug-take-1.png` · copy: `showcase/pictures/t01-mug.png`
**Prompt:** A matte black ceramic coffee mug on a marble kitchen counter, soft morning light from a window, shallow depth of field, photorealistic
**See:** Matte black mug with correct handle shape sitting on a veined marble counter, soft window light from the left, blurred kitchen background with a window and a kettle. A phone edge intrudes at bottom right. Ceramic texture, marble veining and the reflection under the mug all read as real photography.
**Match:** Everything asked for is there. The stray phone corner is unrequested but plausible. No garbling, no melted parts.
**Score: 9/10**

### t02 — waffle stack · wide · 21 s
`…/n_70a4ytl1u5/mxd58ljn-t02-waffles-take-1.png` · copy: `showcase/pictures/t02-waffles.png`
**Prompt:** A stack of three golden waffles topped with a pat of melting butter and maple syrup, on a white plate, restaurant food photography, bright and appetizing
**See:** Two golden waffles stacked on a white plate, a melting butter pat, syrup pooling realistically on the plate. Waffle grid, browning and syrup gloss are convincing food photography.
**Match:** Butter, syrup, plate, style all correct. **Count is wrong: two waffles, not three.**
**Score: 7/10**

### t03 — misty forest · wide · 27 s
`…/n_70cxtwborj/mxd595k1-t03-forest-take-1.png` · copy: `showcase/pictures/t03-forest.png`
**Prompt:** Misty pine forest at sunrise, golden sunbeams streaming through fog between tall trees, photorealistic landscape
**See:** Tall pines in fog with strong golden sunbeams radiating from behind the trunks; atmospheric depth is excellent. In the lower-center foreground there is an odd dark heap of stick-like debris that doesn't resolve into a coherent object.
**Match:** Fog, beams, pines, sunrise light all delivered. Fault: the incoherent dark object in the foreground.
**Score: 8/10**

### t04 — elderly fisherman · square · 25 s
`…/n_70fo2akjnm/mxd59n4i-t04-fisherman-take-1.png` · copy: `showcase/pictures/t04-fisherman.png`
**Prompt:** Close-up portrait of an elderly fisherman with a weathered face and grey beard, wearing a wool sweater, natural light, photorealistic
**See:** Close-up of an elderly man with deeply weathered skin, grey-white beard, wool zip sweater over a dark shirt, blurred water and shoreline behind. Eyes, ears, teeth-free smile and skin texture are all coherent; no warped features.
**Match:** Full match — weathered face, grey beard, wool sweater, natural light.
**Score: 9/10**

### t05 — woman with hand on face · square · 24 s
`…/n_70idg1qhu4/mxd5a5m0-t05-hands-face-take-1.png` · copy: `showcase/pictures/t05-hands-face.png`
**Prompt:** Portrait of a young woman resting her chin on her hand, fingers clearly visible against her cheek, studio lighting, photorealistic
**See:** Young woman framing her face with **both** hands, fingers against cheeks and chin. Fingers are individually correct — right counts, natural nails, no fusion — and the face is symmetric with clean eyes. Skin is slightly airbrushed.
**Match:** Hands-on-face rendered well, but the prompt asked for *her hand* (one); she uses two. Studio-style grey background matches.
**Score: 8/10**

### t06 — bakery storefront · wide · 21 s
`…/n_70l1o3rgyv/mxd5ao3g-t06-bakery-sign-take-1.png` · copy: `showcase/pictures/t06-bakery-sign.png`
**Prompt:** A cozy corner bakery storefront with a large sign above the window reading "FRESH BAKERY", daytime street scene, photorealistic
**See:** Corner storefront with a large cream sign reading **"FRESH BAKERY"** — perfectly spelled and legible. Window displays with breads and pastries, wood trim, pendant lamps, parked cars reflected in glass. The small window decal lettering below is garbled pseudo-words.
**Match:** Requested sign text is exact. Secondary small text fails, as is typical.
**Score: 8/10**

### t07 — book cover · square · 24 s
`…/n_70nrudemvh/mxd5b4jp-t07-book-cover-take-1.png` · copy: `showcase/pictures/t07-book-cover.png`
**Prompt:** Book cover with the title "THE LONG WAY HOME" in elegant serif letters, a lone road through autumn hills as the illustration
**See:** Cover with "THE / LONG / WAY / HOME" in large elegant serif capitals, correctly spelled, over an illustration of a lone two-lane road receding into orange autumn hills. Letters overlap the trees but stay legible.
**Match:** Title text exact, serif style, road-through-autumn-hills illustration present.
**Score: 9/10**

### t08 — neon sign · sheet · 18 s
`…/n_70qh8x6vtj/mxd5bjq7-t08-neon-take-1.png` · copy: `showcase/pictures/t08-neon.png`
**Prompt:** A neon sign glowing in a dark rainy alley reading "OPEN LATE", reflections on wet pavement
**See:** Red neon sign reading **"OPEN LATE"** on two lines, glowing against a dark brick alley; wet pavement shows a pink-red reflection including an upside-down fragment of the sign's letters. AC units, pipes and a fire escape add realism.
**Match:** Text exact, mood, rain-wet pavement and reflections all present. The `sheet` shape suits this banner-like scene.
**Score: 9/10**

### t09 — balloon count · square · 24 s
`…/n_70t68s94v2/mxd5c158-t09-balloons-take-1.png` · copy: `showcase/pictures/t09-balloons.png`
**Prompt:** Exactly five red balloons and exactly three blue balloons tied to a park bench, blue sky background
**See:** A park bench with grass and trees behind, balloons tethered above it: I count **three red and three blue** (six visible), not five red plus three blue. Balloon shapes, strings and knots are clean; sky is blue with soft clouds.
**Match:** Bench, sky, tied balloons all present. **Count and color balance wrong** (3 red instead of 5).
**Score: 4/10**

### t10 — animal placement · wide · 24 s
`…/n_70vxog5l4t/mxd5cjrr-t10-placement-take-1.png` · copy: `showcase/pictures/t10-placement.png`
**Prompt:** A living room scene: an orange cat sitting on a wooden chair, a brown dog lying under the table, a parrot perched on the windowsill
**See:** Cozy living room with bookshelf, rug and window. An orange cat sits correctly on the wooden chair. A brown dog lies on the floor **beside** the chair rather than under the table. A green parrot appears at the window but its body hovers with legs unreadable and an implausibly long tail — it reads as pasted onto the window rather than perched on the sill.
**Match:** Cat-on-chair correct; dog placement wrong (not under the table); parrot placement failed (floating, anatomy off).
**Score: 5/10**

### t11 — chess rooks · square · 24 s
`…/n_70yny4s9vr/mxd5d2ds-t11-chess-take-1.png` · copy: `showcase/pictures/t11-chess.png`
**Prompt:** A chessboard with exactly four white rooks placed on the first rank, viewed from above at an angle, soft lighting
**See:** A chessboard with mixed white pieces: pawns, a king-like piece, a queen-like piece and a central piece with a bizarre clover/flower-shaped top that is not any chess piece. **No rooks are present.** Numbers ("3", "6", "3"…) are printed on the board border instead of letters, and some squares merge irregularly.
**Match:** Piece identity, count and rank placement all failed; the board itself is even distorted at the edges.
**Score: 2/10**

### t12 — guitar hands · square · 25 s
`…/n_711dm7goxq/mxd5dkzf-t12-guitar-hands-take-1.png` · copy: `showcase/pictures/t12-guitar-hands.png`
**Prompt:** Extreme close-up of a musician's hands playing an electric guitar, fingers pressing the strings on the fretboard, photorealistic
**See:** Close-up of a sunburst electric guitar neck with two hands. The fretting hand is plausible — four fingers and a thumb pressing near the headstock, knuckles coherent. The strumming hand at the left edge is odd: fingers appear splayed and partially merged with the strings, and thumb placement is unclear. Several strings blur and merge into the body near the bridge; the bridge/tailpiece geometry is vague.
**Match:** Scene matches, but this is the weakest hands result: the strumming hand and string continuity are flawed even though the fretting hand is decent.
**Score: 6/10**

### t13 — holding a cup · wide · 24 s
`…/n_7142zumprv/mxd5e3lp-t13-holding-cup-take-1.png` · copy: `showcase/pictures/t13-holding-cup.png`
**Prompt:** A person in a sweater holding a steaming cup of coffee with both hands, fingers wrapped naturally around the cup, cozy cafe background
**See:** Both hands in beige sweater sleeves cupping a ceramic mug with visible steam, blurred cafe interior behind. Fingers wrap plausibly; counts look right; nails and knuckles coherent. Fingers are slightly elongated and the right hand's lower fingers touch the mug edge a little ambiguously, but nothing melts.
**Match:** Both hands, sweater, steam, cup, cafe all present; hand anatomy is the best of the three hand tests.
**Score: 8/10**

### t14 — corgi running · wide · 24 s
`…/n_716trkwf7y/mxd5em88-t14-corgi-take-1.png` · copy: `showcase/pictures/t14-corgi.png`
**Prompt:** A corgi running through autumn leaves in a park, leaves flying, dynamic motion, photorealistic
**See:** A Pembroke corgi mid-run through a leaf-strewn park, leaves flying around its legs, motion and shallow depth of field convincing. Fur, ears, face and leg positions read naturally; the running pose is dynamic and balanced.
**Match:** Everything present — breed, motion, flying leaves, park. No visible faults.
**Score: 9/10**

### t15 — chameleon macro · square · 24 s
`…/n_719mllsich/mxd5f4y2-t15-chameleon-take-1.png` · copy: `showcase/pictures/t15-chameleon.png`
**Prompt:** Macro photograph of a chameleon on a branch, detailed scaly skin texture, vivid green and orange colors, blurred tropical background
**See:** Chameleon gripping a mossy branch with zygodactyl feet, vivid green body with orange-blue head markings, convincing scale texture down to individual scales, eye turret rendered correctly, blurred green background.
**Match:** Full match; scale detail and color are excellent for a macro request.
**Score: 9/10**

### t16 — gothic cathedral · square2k · 87 s
`…/n_71cciagxin/mxd5h1za-t16-cathedral-take-1.png` · copy: `showcase/pictures/t16-cathedral.png`
**Prompt:** Gothic cathedral facade with intricate stone carvings, rose window, flying buttresses, detailed architecture photography, golden hour light
**See:** A richly detailed gothic facade at 2048×2048: large rose window with radial tracery, rows of statue niches, pinnacles, gables, a lower portal with stained glass, warm sunlight on stone. The architecture is structurally coherent — buttresses and gables connect plausibly; some tracery close-ups turn abstract, but nothing collapses.
**Match:** Carvings, rose window and facade detail all delivered; the 2K resolution genuinely holds up under inspection. Flying buttresses are suggested rather than clearly shown from this head-on angle.
**Score: 9/10**

### t17 — futuristic skyline · wide · 24 s
`…/n_71f6b6o11y/mxd5hixt-t17-skyline-take-1.png` · copy: `showcase/pictures/t17-skyline.png`
**Prompt:** Futuristic city skyline at dusk with illuminated skyscrapers, flying vehicles, purple and orange sky, digital art
**See:** Dense skyline at dusk under a purple-to-orange sky, skyscrapers with lit windows and neon signs, street glow below, and **two dark disc-shaped flying vehicles** with thin trails in the sky.
**Match:** All elements present. The flying vehicles are plain dark discs — minimal design, but they are there and placed sensibly.
**Score: 8/10**

### t18 — watercolor sailboat · wide · 22 s
`…/n_71hxs1w58g/mxd5i1e9-t18-watercolor-take-1.png` · copy: `showcase/pictures/t18-watercolor.png`
**Prompt:** Watercolor painting of a sailboat on calm water at sunset, soft bleeding colors, paper texture visible
**See:** Watercolor-style sailboat at sunset: soft washed sky in pink and orange, bleeding edges around the hills, gentle reflection strokes on the water, sun disc low on the horizon. Two tiny dark figures sit in the boat (not requested). Paper grain is subtle but present.
**Match:** Style, subject, sunset and calm water all correct; the extra figures are a minor unrequested addition.
**Score: 8/10**

### t19 — pixel art game scene · sheet · 18 s
`…/n_71kqa4u2l2/mxd5ieh1-t19-pixel-art-take-1.png` · copy: `showcase/pictures/t19-pixel-art.png`
**Prompt:** Pixel art of a side-scrolling game scene: a small hero character, coins, mushrooms and a castle in the distance, retro 16-bit style
**See:** Clean 16-bit style side-scroller: brick ground, grass, coin rows, trees, clouds, a blue castle with flag on the right, a red-clothed blonde hero and — unrequested — a **second character**, plus one large mushroom instead of several. Pixel grid is consistent; sprites are crisp.
**Match:** Style, coins, castle, hero all correct; an extra character appears and "mushrooms" became a single big toadstool.
**Score: 8/10**

### t20 — art deco poster · square · 24 s
`…/n_71ng7wz3od/mxd5ivt1-t20-art-deco-take-1.png` · copy: `showcase/pictures/t20-art-deco.png`
**Prompt:** Art deco travel poster of a mountain resort, geometric sun rays, elegant stylized lettering reading "ALPINA", vintage poster style
**See:** Vintage-style poster with a geometric radiating sun over snowy peaks, pine trees, three chalets, and the word **"ALPINA"** in large elegant deco lettering — correctly spelled. Muted cream/blue/gold palette, deco corner ornaments.
**Match:** Full match including the text; style is convincingly art-deco/vintage.
**Score: 9/10**

### t21 — mirror reflection · square · 24 s
`…/n_71q6qq77sm/mxd5jefu-t21-mirror-take-1.png` · copy: `showcase/pictures/t21-mirror.png`
**See:** A woman seen from behind at an oval antique gold mirror; the reflection shows her face, grey t-shirt and raised hand at her chin — the reflected view is largely consistent with the person (same shirt, hair, pose). Faults: a dark undefined blob floats at the reflection's right shoulder, and a stray mass of hair appears at the far-right edge of the frame that belongs to no visible person.
**Match:** The hard part — a coherent mirrored second view — mostly works. The blob and stray hair are unexplained artifacts.
**Score: 7/10**

### t22 — busy farmers market · wide · 24 s
`…/n_71sv2ko7c8/mxd5jx1o-t22-market-take-1.png` · copy: `showcase/pictures/t22-market.png`
**Prompt:** A busy farmers market on a sunny street, many people browsing stalls of fruit and vegetables, awnings and string lights, photorealistic
**See:** Sunny street market with green awnings, string-light bulbs, crates of fruit and vegetables, and a dozen-plus people browsing and walking. Foreground people (a woman selecting produce, a man reaching across crates) have coherent hands and faces; distant crowd figures are soft but none is obviously melted or missing limbs.
**Match:** Crowding, stalls, produce, awnings and lights all present and coherent. Distant faces lack detail but nothing breaks.
**Score: 8/10**

### t23 — solar system infographic · square · 24 s
`…/n_71vn2e3w7p/mxd5kfob-t23-solar-system-take-1.png` · copy: `showcase/pictures/t23-solar-system.png`
**Prompt:** Educational infographic of the solar system: the sun and eight labeled planets in orbit, each planet named with its name written beside it, dark space background
**See:** A visually striking space scene: fiery sun, orbital ring lines, eight planet-like spheres including two blue Earth-like planets and **two ringed gas giants**. Every label is garbled pseudo-text: "Eun", "Bcltin", "Edone", "Luine", "Tanum", "Folinh", "Econe" (used twice). No label is a real planet name.
**Match:** Structure (sun + orbits + planets) looks right, but the core requirement — correct names — failed completely, and the planet set is wrong (duplicated Earth and Saturn, no distinct Mercury/Mars/Venus/Uranus/Neptune character).
**Score: 4/10**

### t24 — dragonfly macro at small shape · small · 15 s
`…/…/n_71yd73jlgm/mxd5krgc-t24-dragonfly-take-1.png` · copy: `showcase/pictures/t24-dragonfly.png`
**Prompt:** Extreme macro photograph of a dragonfly wings showing the intricate vein structure, iridescent light, dark background
**See:** Front view of a dragonfly at 672×384: dark compound eyes, fuzzy orange thorax, blue abdomen, four spread wings. The wings carry a cellular mosaic pattern with iridescent sheen — attractive, but it reads more like stained glass than the fine longitudinal vein network of a real wing. A thin wire-like leg protrusion hangs below the abdomen.
**Match:** Dragonfly, wings, iridescence, dark background present; the promised *vein structure* is only approximated, and at this small shape the detail is stylized rather than photographic.
**Score: 6/10**

## Scores by test kind

| Test kind | Pictures | Average |
|---|---|---|
| Photoreal product & scene | t01, t02, t03 | 8.0 |
| Portraits | t04, t05 | 8.5 |
| Text rendering (short phrases) | t06, t07, t08 | 8.7 |
| Counting & spatial placement | t09, t10, t11 | **3.7** |
| Hands | t12, t13 | 7.0 |
| Animals | t14, t15 | 9.0 |
| Architecture & fine detail | t16, t17 | 8.5 |
| Stylized art | t18, t19, t20 | 8.3 |
| Reflections | t21 | 7.0 |
| Complex crowd scene | t22 | 8.0 |
| Infographic (structure + labels) | t23 | **4.0** |
| Fine detail at low resolution | t24 | 6.0 |
| **Overall** | 24 pictures | **7.4** |

## What the model is good at

- **Photorealistic single-subject scenes** (t01, t04, t13, t14, t15): materials, lighting, depth of field and animal anatomy are genuinely convincing; the chameleon macro and corgi action shot are near stock-photo quality.
- **Short, large text** (t06, t07, t08, t20): "FRESH BAKERY", "THE LONG WAY HOME", "OPEN LATE", "ALPINA" all came out correctly spelled and well-integrated — a clear strength for signs, covers and posters.
- **Style imitation** (t18, t19, t20): watercolor washes, 16-bit pixel art and art-deco palettes are all faithfully executed.
- **High resolution** (t16): the 2K cathedral holds intricate, coherent detail under close inspection; it took 87 s versus ~24 s for the rest.
- **Crowds** (t22): many people with no glaring anatomical breaks.

## What the model is bad at

- **Exact counting** (t02: 2 waffles not 3; t09: 3+3 balloons not 5+3; t11: no rooks; t23: wrong planet set). Every counting test failed to some degree.
- **Precise spatial placement** (t10: dog not under the table, parrot floating; t11: pieces not on the rank).
- **Small / secondary text and labels** (t06 window decal garbled; t23 every planet label is pseudo-words; t11 board markings are random digits).
- **Complex hand–object interaction** (t12: strumming hand merges with strings, string continuity breaks), even though simple hand poses (t05, t13) are fine.
- **Unexplained artifacts** in otherwise good images: debris heap (t03), stray hair blob (t21), wire-like leg (t24), phone edge (t01).
- **Intricate real-world micro-structure at low res** (t24): veins become a stylized mosaic at 672×384.

## Verdict

Z-Image Turbo is a fast, capable model for its size: ~20 s per 1344×768 picture on an RTX 3060, with excellent photorealism, portraits, animals, style imitation and — unusually — correct rendering of short display text. Its failures are systematic rather than random: it cannot count, cannot place objects with geometric precision, cannot render more than a few words of label text, and degrades on complex finger–object interaction. For signage, posters, product shots, portraits and stylized art it is very good (high 8s to 9s); for anything requiring exact numbers, layouts, or dense correct text it is unreliable (2–5). Overall: **7.4/10** — a strong fast draft model with well-defined boundaries.