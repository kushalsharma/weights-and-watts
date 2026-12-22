"""Single source of truth for timing. Frames at 30 fps; music is 120 BPM (15 frames a beat)."""
FPS = 30
TOTAL = 900
W, H = 1080, 1920

# scene start frames (end = next start)
INTRO, DOG, CAT, TURBO, HOME, RETURN, END = 0, 84, 270, 450, 645, 780, 900

# --- intro
I_STOP = 24
I_LABEL = 38
I_EASY = 62
I_ZOOM = 74

# --- try 1: the dog (door No. 6)
D_ARRIVE = 102
D_FLIP = 112          # head turns over
D_FLIPPED = 126
D_UNFLIP = 140
D_DING = 150
D_DONG = 158
D_CREAK = 166
D_EYES = 186
D_BLINK = 196
D_WOOF = 204
D_WOOF2 = 217
D_LICK = 232
D_NOTNINE = 244

# --- try 2: the cat (door No. 99)
C_ARRIVE = 290
C_PLACE = 302
C_PROUD = 320
C_CLOSE = 334         # punch in on the cat
C_TAP1 = 348
C_TAP2 = 364
C_PUSH = 376
C_FLICK = 392
C_SPLASH = 405
C_MEOW = 420

# --- try 3: turbo
T_DEPLOY = 462
T_3, T_2, T_1 = 473, 485, 497
T_IGNITE = 509
T_LIFT = 515
T_SPUTTER = 564
T_APEX = 576
T_UHOH = 582
T_FALL = 610

# --- No. 9
H_CRASH = 650
H_DING = 656
H_REVEAL = 668
H_DOOR = 686
H_SEES = 700
H_GRAB = 712
H_PARTY = 720

# --- the return
R_HOLD = 786
R_ASK = 792
R_PUSHIN = 804
R_NOPE = 842
R_BLAST = 860
R_TWINKLE = 882
