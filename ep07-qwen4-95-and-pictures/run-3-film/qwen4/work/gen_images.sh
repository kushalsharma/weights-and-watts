#!/bin/bash
# Generate all shot stills for "Infected: The Hands" via Patchbay / Z-Image Turbo.
PB="node <patchbay>/scripts/pb.ts"
PROD="ep7-qwen4-infected-film"

STYLE="clean 2D anime film still, crisp lineart, soft cel shading, painterly detailed background, cinematic composition, shallow depth of field, subtle film grain"
LEO="Leo, a 16 year old boy, messy short dark brown hair, thick dark eyebrows, brown eyes, light stubble on his jaw, a small dark mole below the left corner of his mouth, plain black crew neck t shirt, dark navy jeans, white sneakers"
MAYA="Maya, a 17 year old girl, long wavy black hair past her shoulders, freckles across her nose and cheeks, brown eyes, red lipstick, small gold stud earrings, sleeveless red dress with white polka dots and tied shoulder straps, tan leather sandals"
PARK="an old playground inside a quarantine zone at golden hour dusk: a metal swing set over packed dirt, a dusty slide, a sandbox, a chain link fence topped with razor wire, a distant city skyline with slow red beacon lights, dust haze in the warm light"
SETLIGHT="the same playground lit flat and clinical by harsh white film set work lights instead of sunset, a camera crane, taped cables on the dirt, light rigs on stands, crew silhouettes in dark coveralls"

gen() {
  local title="$1" takes="$2" prompt="$3"
  $PB add "$PROD" "$title" >/dev/null 2>&1
  $PB make "$PROD" "$title" where=local model=z-image-turbo-int8 machine=<box> shape=wide >/dev/null 2>&1
  $PB prompt "$PROD" "$title" --result "$prompt" >/dev/null 2>&1
  echo "=== queued $title takes=$takes"
  $PB run "$PROD" "$title" --takes "$takes" --wait
  echo "=== done $title"
}

gen sh01 1 "Extreme close up macro shot. $STYLE. Two hands clasped together, a young man's and a young woman's fingers laced tightly between them, a worn analog watch with a scratched crystal on his wrist, warm dusk light on skin, dark blurred playground behind."
gen sh02 2 "Wide establishing shot. $STYLE. $PARK. $LEO and $MAYA sit facing each other on the wide wooden plank of the swing, holding hands between them, the swing mid arc, long shadows on the dirt."
gen sh03 2 "Dramatic low angle shot looking up from below the swing. $STYLE. $LEO and $MAYA on the swing seen from beneath, their clasped hands large in the foreground against a bruised violet and amber dusk sky, razor wire fence silhouette beyond."
gen sh04 1 "Extreme close up. $STYLE. Fingers of one hand tightening over the other in a grip, knuckles gone pale, a worn analog watch with scratched crystal on the wrist, warm dusk light, shallow focus."
gen sh05 2 "Close up of a young man's inner elbow and forearm held up in the air. $STYLE. A single thin matte black line, crisp as drawn marker ink, crosses the skin of his inner elbow. His tired brown eyes and messy dark brown hair are soft in the background, he is watching his own arm. Golden dusk light."
gen sh06 2 "Over the shoulder two shot. $STYLE. $MAYA seen from behind her shoulder in the foreground, her fingers slowly slipping out of $LEO's hand, his face patient and sad looking at the parting fingers, $PARK behind them."
gen sh07 1 "Macro close up. $STYLE. Two open palms separated by a small gap of empty air, fingertips just parting for the last time, nothing between them but dusk light and dust motes, shallow focus."
gen sh08 1 "Low camera at ankle height. $STYLE. $MAYA's tan leather sandals and the hem of her red polka dot dress stepping backwards over dusty gravel, one hand reaching back for balance behind her, chain link fence blurred in the background, golden hour."
gen sh09 2 "Medium shot. $STYLE. $MAYA with her back pressed against a chain link fence, one hand gripping the wire mesh, frightened brown eyes wide, long black hair loose, red polka dot dress, razor wire above her, distant city beacon lights beyond the fence, dusk."
gen sh10 2 "Dramatic low angle shot from the girl's side. $STYLE. $LEO's arm thrust straight toward the camera in a lunge, the thin matte black line on his inner wrist prominent, slight motion blur on the arm, his face desperate and open behind it, $PARK behind."
gen sh11 2 "Close up of $LEO's face. $STYLE. Wet brown eyes, set jaw, a pleading not angry expression, messy dark brown hair falling over his thick eyebrows, light stubble, the small dark mole below the left corner of his mouth, a single tear catching the golden light."
gen sh12 2 "Medium wide shot. $STYLE. $MAYA screaming with her mouth wide open, her shoulder blades slamming into a chain link fence that vibrates, her long black hair flying, red polka dot dress, the empty swing swaying softly behind her, dusk."
gen sh13 2 "Wide shot of the playground revealed as a film set. $STYLE. $SETLIGHT. $LEO and $MAYA frozen on the swing in the middle of it, a boom mic hovering over them, crew silhouettes at the edges of frame, the golden hour replaced by flat white light."
gen sh14 2 "Locked medium two shot under flat white work lights. $STYLE. $SETLIGHT. $MAYA sits close beside $LEO on the swing, gently dabbing his neck with a pale makeup sponge, her open canvas makeup bag on her lap, her eyes focused on her work, $LEO watching her with a small soft smile, black line fading on his neck."
gen sh15 1 "Extreme macro close up. $STYLE. A pale makeup sponge stained with a smear of matte black pigment, a thumb pressing the sponge, flat white work light, shallow focus, no faces."
gen sh16 2 "Wide shot from behind a film camera on its tripod. $STYLE. $MAYA jogging back to her mark on the swing, the harsh white work lights clicking off, $SETLIGHT crew silhouettes moving to their positions, the warm golden dusk light returning over the playground."
gen sh17 2 "Medium two shot. $STYLE. $PARK. $MAYA on the swing taking $LEO's hand and placing it in his lap herself, both of them calm and close, golden hour light one shade warmer than before, long shadows."
gen sh18 2 "Close up of $LEO's face. $STYLE. He looks down at his own hand in his lap, his brow just lifting, something wrong dawning in his tired brown eyes, messy dark brown hair, light stubble, mole below the left corner of his mouth, warm golden light."
gen sh19 1 "Close up. $STYLE. A young man's fist slowly opening palm up on his knee over dark navy jeans, fingers uncurling, warm golden light on the skin, shallow focus, no face."
gen sh20 1 "Extreme macro of an open palm held palm up. $STYLE. A thin matte black line runs from the wrist to the center of the palm and forks into two branches, one branch extending past the edge of the makeup onto clean unmarked skin, the ink too even and too crisp, warm golden light, shallow focus."
gen sh21 1 "Extreme macro of an open palm held palm up. $STYLE. A thumb drawn across a thin black branching line on the skin, the line recoiling and redrawing itself under the thumb like living liquid ink, a third branch growing from the fork, warm golden light, shallow focus."

echo "=== ALL DONE"