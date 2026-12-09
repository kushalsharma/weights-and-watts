import subprocess,sys
PB=['node','<patchbay>/scripts/pb.ts']
P='ep7-sonnet-infected-film'
ST="2D anime film still, clean thin black line art, flat cel shading with hard-edged shadows, detailed painted background, cinematic widescreen. "
LEO="a man in his late twenties with short messy spiky dark brown hair, thick dark eyebrows, brown eyes, light stubble on his jaw, a small mole below his mouth, plain black short-sleeve crew-neck t-shirt, dark navy jeans, white sneakers"
MAYA="a young woman with very long wavy black hair, thick dark eyebrows, brown eyes, freckles on her nose and cheeks, red lipstick, small round gold stud earrings, a red sleeveless sundress with small white polka dots and thin shoulder straps"
PALE="pale zombie film makeup with thin black branching veins painted on his neck and forearms"
DUSK="Empty neighborhood playground at blue hour dusk, deep indigo sky, one amber streetlamp far on the left, swing set, gravel ground, chain-link fence on the right."
LIT="Neighborhood playground at night lit by harsh bright white film-set work lights on tall stands, hard black shadows."
pics={
 'hands':f"Extreme close-up of two hands holding each other at hip height: a large man's hand on the left with black branching vein makeup on the wrist and a silver wristwatch with a cream analog dial, a small woman's hand on the right, fingers interlaced. Black t-shirt and jeans edge on left, red white polka dot dress fabric on right. Blurred gravel and amber bokeh behind, blue dusk light.",
 'slip':f"Extreme close-up of two hands just separating, only the fingertips still touching: a large man's hand on the left with black vein makeup on the wrist and a silver wristwatch with a cream analog dial, a small woman's hand on the right pulling away. Black t-shirt and jeans edge on left, red white polka dot dress fabric on right. Blurred gravel and amber bokeh behind, blue dusk light.",
 'apart':f"Extreme close-up of two hands apart with a wide empty gap between them: a large man's half-curled empty hand far on the left with black vein makeup on the wrist and a silver wristwatch with a cream analog dial, a small woman's hand far on the right edge drawing away. Black jeans on left, red white polka dot dress on right. Blurred gravel and amber bokeh behind, blue dusk light.",
 'profile':f"Medium close-up side profile of {LEO}, {PALE}, facing left, looking off to the left. Behind him on the right, out of focus, the shoulder and long black hair of {MAYA}. {DUSK}",
 'elbow':"Extreme close-up looking down at a man's bare forearm and inner elbow, pale skin, thick black branching vein makeup crossing the inner elbow in a Y shape with a glossy highlight, sleeve of a black t-shirt at the top, blurred gravel ground below, blue dusk light.",
 'lookdown':f"Close-up of the face of {LEO}, {PALE}, three-quarter view, eyes lowered looking down at his own arm, lips slightly parted, wet glossy eyes, worried. {DUSK}",
 'turn':f"Close-up of the face of {LEO}, {PALE}, turning his head toward the right of the frame, eyes wide with dawning realisation, mouth closed, hair in motion. {DUSK}",
 'ots':f"Over-the-shoulder shot: in the left foreground the back of the head and black t-shirt shoulder of a man with short messy dark brown hair. Several steps away on the right, {MAYA}, backing away toward a chain-link fence with both hands half raised, face stricken with fear. Full figure. {DUSK}",
 'reach':f"Side view medium shot: on the left {LEO}, {PALE}, reaching his right arm out toward the right with open hand, pleading face. On the far right {MAYA}, small and out of focus, leaning back against a chain-link fence, afraid. {DUSK}",
 'lunge':f"Extreme wide-angle point-of-view shot: a man's huge open hand and forearm with thick black vein makeup lunging straight at the camera, filling the frame, foreshortened; behind it the face of {LEO}, {PALE}. Low angle, speed lines, dark blue dusk sky.",
 'plea':f"Extreme close-up of the face of {LEO}, {PALE}, facing the camera, shouting a desperate word, mouth open, eyebrows pinched upward, tears in his glossy eyes, pleading not angry. Dark blue dusk background with amber bokeh.",
 'fence':f"Low tilted angle medium shot of {MAYA}, her back slamming into a chain-link fence, screaming with mouth wide open, eyes terrified, arms spread against the wire, hair flying. Indigo dusk sky.",
 'empty':f"Medium close-up of {LEO}, {PALE}, facing right, right arm still stretched out with an open empty hand, face hurt and confused. Soft chain-link fence in the background on the right. {DUSK}",
 'seton':f"Wide shot. {LIT} In the middle {LEO}, {PALE}, standing with one arm held out to the right. On the right {MAYA}, leaning against a chain-link fence. Foreground silhouettes of a boom microphone pole, a film camera on a tripod, crew member with clipboard. Swing set behind.",
 'two_a':f"Medium two-shot, eye level, symmetrical. {LIT} On the left {LEO}, {PALE}, standing still facing right. On the right {MAYA}, standing close to him, facing him, smiling slightly, relaxed. Chain-link fence and light stand behind.",
 'two_dab':f"Medium two-shot, eye level. {LIT} On the left {LEO}, {PALE}, standing still facing right. On the right {MAYA}, standing very close to him, dabbing the side of his neck with a small pale beige makeup sponge, eyes focused on his neck, calm and distracted. Chain-link fence and light stand behind.",
 'two_sponge':f"Medium two-shot, eye level. {LIT} On the left {LEO}, {PALE}, looking at her with a faint soft smile. On the right {MAYA}, standing very close, holding up between them a pale beige makeup sponge stained with a big black smear of paint, looking at the sponge. Chain-link fence and light stand behind.",
 'two_back':f"Medium two-shot, eye level. {LIT} On the left {LEO}, {PALE}, looking down at his own wrist. On the right {MAYA}, one step back, head tilted, checking his makeup, holding a small makeup sponge. Chain-link fence and light stand behind.",
 'setwide':f"High angle wide shot of a night film set on a playground, harsh white work lights on stands, a reflector panel, silhouettes of film crew walking in different directions, tape X mark on gravel. In the middle {LEO}. {MAYA}, walking away to the right. Swing set and chain-link fence.",
 'mark':f"Medium shot from behind and slightly to the side of {MAYA}, standing on a tape mark facing away to the left, one hand stretched back behind her with open palm waiting to be held. {LIT}",
 'leolit':f"Medium close-up of {LEO}, {PALE}, facing the camera, standing still, calm, eyes slightly lowered. Chain-link fence and swing set soft behind. {LIT}",
 'fist':"Close-up of a man's relaxed closed fist hanging beside his hip, black vein makeup on the wrist, silver wristwatch with cream dial, dark navy jeans and black t-shirt hem, at the right edge a woman's blurred waiting hand and red polka dot dress. Blue dusk light, blurred playground.",
 'open':"Close-up of a man's hand beside his hip slowly opening, palm turned upward toward the viewer, black vein makeup on the wrist, silver wristwatch with cream dial, dark navy jeans and black t-shirt hem, at the right edge a woman's blurred waiting hand and red polka dot dress. Blue dusk light, blurred playground.",
 'palm':"Top-down extreme close-up of one man's open left hand, palm up, fingers relaxed, filling the frame, smooth clean palm, thick black branching vein makeup only on the wrist, a silver wristwatch with a cream analog dial on the wrist. Dark navy blurred background, cold blue dusk light.",
 'thumb':"A single man's hand seen from above with only the thumb extended pointing to the right, other fingers folded away, isolated on a plain flat solid bright green background, anime cel shading, cold blue light.",
}
FACE="Extreme close-up, the face fills the whole frame from forehead to chin, head only. "
MAN="A man in his late twenties, angular square jaw, short messy spiky dark brown hair, thick dark straight eyebrows, brown eyes, visible light stubble, small mole below his mouth, pale zombie film makeup with thin black branching veins on his neck and one cheek. "
pics.update({
 'face_down':FACE+MAN+"Three-quarter view, eyes lowered looking down, lips slightly parted, glossy wet eyes, quietly worried. Dark indigo dusk background with soft amber bokeh.",
 'face_turn':FACE+MAN+"His head turning to the right, eyes wide with dawning realisation, mouth closed, hair strands in motion. Dark indigo dusk background with soft amber bokeh.",
 'face_plea':FACE+MAN+"Facing the camera, crying out, mouth open, eyebrows raised and pinched together in the middle, tears welling, desperate and heartbroken, not angry. Dark indigo dusk background.",
 'fence_back':f"Medium shot, slightly low tilted angle, front view of {MAYA}. She faces the viewer, her back pressed flat into a chain-link fence behind her which bulges from the impact, both hands gripping the wire at her sides, screaming with mouth wide open, eyes terrified, hair flying. Indigo dusk sky.",
 'thumbup':"A man's hand giving a thumbs up gesture, thumb straight up, four fingers curled into a fist, forearm entering from below, isolated on a plain flat solid bright green screen background, anime cel shading, no shadow.",
 'palm_side':"Close-up of a man's open hand held beside his hip, the bare palm and inner fingers facing the viewer, fingers pointing down and spread, silver wristwatch with cream dial, dark navy jeans and black t-shirt behind, at the right edge a woman's blurred waiting hand and red polka dot dress. Blue dusk light.",
 'leodown':f"Medium close-up of {LEO}, {PALE}, facing the camera, standing still, head bowed, eyes looking down toward his hand, brow furrowed. Chain-link fence and swing set soft behind. {LIT}",
})
pics.update({
 'two_start':f"Medium two-shot, eye level. {LIT} On the left {LEO}, {PALE}, frozen with his right arm still stretched out toward the right, surprised. Far on the right edge {MAYA}, leaning back against a chain-link fence, catching her breath, relaxing. A wide gap between them. Chain-link fence and light stand behind.",
 'two_talk':f"Medium two-shot, eye level. {LIT} On the left {LEO}, {PALE}, standing still facing right. On the right {MAYA}, standing very close to him, dabbing the side of his neck with a small pale beige makeup sponge, her mouth open while talking, eyes focused on his neck, calm and distracted. Chain-link fence and light stand behind.",
})
for k in (sys.argv[1:] or pics):
    t='p-'+k
    def pb(*a): 
        r=subprocess.run(PB+list(a),capture_output=True,text=True)
        if r.returncode: print(k,a[0],r.stdout,r.stderr)
    shape='wide'
    pb('add',P,t); pb('make',P,t,'where=local','model=z-image-turbo-int8','machine=<box>','shape=wide','seed=7')
    pb('prompt',P,t,'--result',ST+pics[k]); pb('run',P,t,'--takes','3')
    print('queued',k,flush=True)
