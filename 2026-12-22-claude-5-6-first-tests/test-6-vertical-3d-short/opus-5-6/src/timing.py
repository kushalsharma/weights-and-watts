"""Single source of truth for timing (30 fps, 120 BPM => 15 frames per beat)."""
FPS = 30
BEAT = 15
TOTAL = 900
# shot name -> (first global frame, length)
SHOTS = {
    's01': (0, 60),     # hook
    's02': (60, 60),    # door 6
    's03': (120, 105),  # bear, slam
    's04': (225, 120),  # long dog
    's05': (345, 75),   # tug
    's06': (420, 120),  # ufo
    's07': (540, 60),   # clonk + flip
    's08': (600, 30),   # 9 = 9
    's09': (630, 60),   # door 9
    's10': (690, 90),   # in pieces
    's11': (780, 120),  # build, delivered, dog again
}
def G(shot, f):
    return SHOTS[shot][0] + f
