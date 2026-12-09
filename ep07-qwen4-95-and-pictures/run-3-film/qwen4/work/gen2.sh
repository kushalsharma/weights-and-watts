#!/bin/bash
# Reshoots for shots whose first pass missed the script.
PB="node <patchbay>/scripts/pb.ts"
PROD="ep7-qwen4-infected-film"

STYLE="clean 2D anime film still, crisp lineart, soft cel shading, painterly detailed background, cinematic composition, shallow depth of field, subtle film grain"
LEO="Leo, a 16 year old boy, messy short dark brown hair, thick dark eyebrows, brown eyes, light stubble on his jaw, a small dark mole below the left corner of his mouth, plain black crew neck t shirt, dark navy jeans, white sneakers"
MAYA="Maya, a 17 year old girl, long wavy black hair past her shoulders, freckles across her nose and cheeks, brown eyes, red lipstick, small gold stud earrings, sleeveless red dress with white polka dots and tied shoulder straps, tan leather sandals"
PARK="an old playground inside a quarantine zone at golden hour dusk: a metal swing set over packed dirt, a dusty slide, a sandbox, a chain link fence topped with razor wire, a distant city skyline with slow red beacon lights, dust haze in the warm light"

gen() {
  local title="$1" takes="$2" prompt="$3"
  $PB add "$PROD" "$title" >/dev/null 2>&1
  $PB make "$PROD" "$title" where=local model=z-image-turbo-int8 machine=<box> shape=wide >/dev/null 2>&1
  $PB prompt "$PROD" "$title" --result "$prompt" >/dev/null 2>&1
  echo "=== queued $title takes=$takes"
  $PB run "$PROD" "$title" --takes "$takes" --wait
  echo "=== done $title"
}

gen sh10b 2 "Dramatic low angle shot from the girl's side of the playground. $STYLE. $LEO lunges straight toward the camera, one arm thrust fully out toward the lens with an open hand, a thick matte black drawn line running along the inner side of the outstretched forearm, slight motion blur on the arm, his face desperate and open mouthed behind it, bare wrist with no band and no watch on the outstretched arm, $PARK behind."
gen sh12b 2 "Medium shot. $STYLE. $MAYA pressed flat against a chain link fence, both hands gripping the wire mesh, screaming with her mouth wide open, her long wavy black hair flying, red polka dot dress, the fence mesh vibrating, razor wire above her, distant city beacon lights beyond the fence, dusk."
gen sh13b 2 "Wide shot of the playground revealed as a film set at dusk. $STYLE. The sky is still deep golden hour violet and amber while harsh white work lights on stands click on, casting flat clinical pools of light on the dirt. A camera crane and a boom mic hang over the swing, crew silhouettes in dark coveralls stand at the edges of frame, cables taped across the dirt. $LEO and $MAYA with long wavy black hair sit frozen facing each other on the swing."
gen sh17b 2 "Medium two shot. $STYLE. $PARK. $LEO and $MAYA sit close together facing each other on one wide wooden swing plank, $MAYA taking $LEO's hand and placing it in his lap herself, both of them calm and close, her long wavy black hair over her shoulder, his messy dark brown hair, golden hour light one shade warmer than before, long shadows on the dirt."
gen sh21b 2 "Extreme macro of an open palm held palm up. $STYLE. A thumb lying across a thin black branching line on the palm, the line recoiling and redrawing itself under the thumb like living liquid ink, a third small branch growing from the fork, only black ink on skin, no red anywhere, warm golden light, shallow focus."
gen sh14b 2 "Locked medium two shot under flat white work lights at dusk. $STYLE. The sky behind the fence is still violet and amber dusk while work light stands at the edges cast flat white light on the swing. $MAYA sits close beside $LEO, gently dabbing his neck with a pale makeup sponge, a faint smudged black line still visible on his neck where the makeup is being wiped, her open canvas makeup bag on her lap, her eyes focused on her work, $LEO watching her with a small soft smile."

echo "=== ALL DONE"