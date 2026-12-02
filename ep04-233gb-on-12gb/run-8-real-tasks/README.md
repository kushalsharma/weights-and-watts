# Run 8: a real task, on screen (2 Dec 2026)

The model is used through Mume's local build, with stats for nerds on. Colibri v2.2.0 (prebuilt, Vulkan) serves it on the 3060 box, started with the expert history in the model's folder. Context 32,768 tokens.

The tasks, in order: a calculator, a three.js scene, a product page, a website for a story character. Each is one prompt in a new chat.

The first three were run in Mume on the Mac and recorded with OBS. The fourth was run in Mume on a second PC, in a hidden browser recorded there, so the Mac stayed free.

## The calculator prompt

> Build a calculator as one HTML file, with the CSS and JavaScript inside it and no libraries. It needs the digits, a decimal point, add, subtract, multiply, divide, percent, clear and backspace. It should work with the mouse and the keyboard, and show "Error" when dividing by zero. Reply with only the code.

## Take 1: thinking on (`calculator-take-1-thinking-on/`)

Stopped by hand after 47 minutes. It never started its answer.

| | |
|---|---|
| Settings | Thinking on. No effort level sent, so Colibri used its default for this model: "Reasoning Effort: 75" on a 1 to 100 scale. Temperature not sent (Colibri's default). No limit on the answer below the context |
| First token | 16.8 s |
| Thinking | 8,991 tokens in 2,826 s, about 3.2 a second |
| Answer | 0 tokens |
| Context used | 8,991 of 32,768 |

What it was doing: planning an expression parser (unary minus, percent, a tokenizer), then drafting the page's HTML and JavaScript inside its thinking.

- `thinking.md`: the thinking text, 34,871 characters.
- `*.messages.json`, `*.meta.json`: the chat as Mume's chat store on the box saved it.

## Take 2: thinking off (`calculator-take-2-thinking-off/`)

Finished in 11 minutes with a complete page. Recorded from start to end.

| | |
|---|---|
| Settings | Thinking off (Mume's Thinking switch for this model). Everything else as take 1 |
| Tokens in | 73 |
| First token | 11.3 s (read speed 6.6 tokens a second) |
| Answer | 2,077 tokens in 662 s, 3.2 a second |
| KV cache | 0 read, 2,150 written |
| Context used | 2,150 of 32,768 |
| Where the engine's time went | Of 662 s: attention 172 s, reading experts from disk 144 s, expert maths 44 s, output layer 10 s (Colibri's own profile) |

The calculator, tested by clicking it and by typing into it:

| Check | Result |
|---|---|
| 7 + 8 | 15 |
| 7 × 5, then + 7, Enter (mouse then keyboard) | 42 |
| 9 ÷ 0, and 8 / 0 from the keyboard | Error. The next digit starts a new number |
| 1.5 × 4 | 6 |
| 50 % | 0.5 |
| 123 then backspace | 12 |
| A second decimal point | Ignored |
| C, and Escape or "c" on the keyboard | Back to 0 |
| 2 + 3 × 4 | 20. It works left to right, like a pocket calculator, not by precedence |
| 0.1 + 0.2 | 0.30000000000000004. It does not round floating-point results |
| 200 + 10 % | 200.1. Percent only divides the number on screen by 100 |

Every item the prompt asked for is there and works. The last three rows are the weak spots.

- `calculator.html`: the page as the model wrote it. Open it in a browser.
- `reply.md`: the reply as text. `*.messages.json`, `*.meta.json`: the chat as saved on the box.

While the take ran, Mume showed the reply's code as run-on text, not a code block. That was a bug in Mume's markdown step (a reply that is only a code fence lost two backticks), fixed after the take. The recording shows the bug; the saved chat now shows a proper code block.

## The three.js prompt

> Build a small solar system with three.js as one HTML file. Load three.js and OrbitControls from a CDN as ES modules. It needs a glowing sun, three planets of different sizes and colours on orbits of different speeds, a moon around one planet, a starfield behind, and dragging the mouse to move the camera. Reply with only the code.

## Three.js take 1: thinking off (`threejs-take-1-thinking-off/`)

Finished in under 10 minutes with a page that runs. Recorded from start to end.

| | |
|---|---|
| Settings | Thinking off. Everything else as the calculator takes |
| Tokens in | 76 |
| First token | 14.6 s |
| Answer | 1,595 tokens in 574 s, 2.9 a second |
| KV cache | 0 read |
| Where the engine's time went | Of 574 s: attention 159 s, reading experts from disk 119 s, expert maths 36 s, output layer 9 s (Colibri's own profile) |

The page, opened in a browser and tested by hand:

| Check | Result |
|---|---|
| Loads with no errors | Yes. It uses an import map to three.js 0.160.0 on jsdelivr |
| A glowing sun | Yes |
| Three planets, different sizes, colours and speeds | Yes, each with an orbit line |
| A moon around one planet | Yes, by the red planet |
| A starfield behind | Yes |
| Dragging moves the camera | Yes, and scrolling zooms |

- `solar-system.html`: the page as the model wrote it. Open it in a browser with the internet on: it loads three.js from a CDN.
- `reply.md`: the reply as text. `*.messages.json`, `*.meta.json`: the chat as saved on the box.

## Three.js take 2: thinking on, Low effort (`threejs-take-2-thinking-on/`)

Finished in 48 minutes with a page that runs. Recorded from start to end.

| | |
|---|---|
| Settings | Thinking on, "Thinking effort" set to Low (Colibri's 50 of 100). Everything else as take 1 |
| Tokens in | 102 (the thinking setting adds to the prompt) |
| First token | 17.8 s |
| Thinking | 6,582 tokens, about 37 minutes at the run's average speed |
| Answer | 1,953 tokens, about 11 minutes |
| Whole turn | 2,892 s, 3.0 tokens a second |
| KV cache | 0 read, 8,637 written |
| Context used | 8,637 of 32,768 |
| Where the engine's time went | Of 2,892 s: attention 809 s, reading experts from disk 585 s, expert maths 163 s, output layer 34 s (Colibri's own profile) |

What it did while thinking: it drafted the page in code blocks (17 of them), checked each part against the prompt, went back over the sun's light and glow settings, then drafted the page a second time before writing the answer.

The page, opened in a browser and tested by hand:

| Check | Result |
|---|---|
| Loads with no errors | Yes. It uses an import map to three.js 0.160.0 on unpkg |
| A glowing sun | Yes |
| Three planets, different sizes, colours and speeds | Yes: blue, orange and green, each with an orbit line |
| A moon around one planet | Yes, by the blue planet |
| A starfield behind | Yes |
| Dragging moves the camera | Yes, and scrolling zooms |

- `solar-system.html`: the page as the model wrote it (195 lines; take 1's is 172). Open it in a browser with the internet on: it loads three.js from a CDN.
- `thinking.md`: the thinking text, 22,569 characters. `reply.md`: the reply as text. `*.messages.json`, `*.meta.json`: the chat as saved on the box.

### The two three.js takes side by side

| | Thinking off | Thinking on, Low |
|---|---|---|
| Whole turn | 574 s (9 min 34 s) | 2,892 s (48 min 12 s) |
| Tokens written | 1,602 | 8,554, of which 6,582 were thinking |
| Speed | 2.9 tokens a second | 3.0 tokens a second |
| Every item in the prompt present and working | Yes | Yes |

Thinking made the turn five times as long. Both pages passed the same checks. One run each.

## The product page prompt

> Build a product page for a pair of wireless headphones as one HTML file, with the CSS and JavaScript inside it, no libraries and no image files. It needs a header with a cart count, a picture of the headphones drawn in SVG, the name, the price and a short description, three colour choices that recolour the picture, a quantity picker, an "Add to cart" button that updates the cart count, and three customer reviews with star ratings. It should look good on a phone and on a desktop. Reply with only the code.

## Product page: thinking off (`product-page-thinking-off/`)

Finished in 34 minutes with a page that works. Recorded from start to end.

| | |
|---|---|
| Settings | Thinking off. Everything else as the other takes |
| Tokens in | 115 |
| First token | 19.2 s |
| Answer | 5,847 tokens in 2,065 s (34 min 25 s), 2.9 a second |
| KV cache | 0 read |
| Context used | About 6,000 of 32,768 |
| Where the engine's time went | Of 2,065 s: attention 585 s, reading experts from disk 419 s, expert maths 118 s, output layer 24 s (Colibri's own profile) |

It is the longest of the three pages: 745 lines, against 172 and 195 for the three.js scenes. The speed stayed the same; the time went into the length.

The page, opened in a browser and tested by hand:

| Check | Result |
|---|---|
| Loads with no errors | Yes |
| Header with a cart count | Yes: "AuraSound", and a Cart button with the count |
| Headphones drawn in SVG | Yes: a headband and two ear cups, with a shadow under them |
| Name, price, short description | Yes: "AuraPods X", $149.00, two lines of description |
| Three colour choices that recolour the picture | Yes: Midnight Black, Arctic Silver, Rose Gold. The picture changes with each |
| Quantity picker | Yes. Minus is switched off at 1; the box allows 1 to 99 |
| "Add to cart" updates the count | Yes: quantity 3 took the cart from 0 to 3, one more took it to 4. A line under the button says what was added, and the quantity goes back to 1 |
| Three reviews with star ratings | Yes: 5, 4 and 5 stars |
| Phone width (375 wide) | One column, nothing runs off the side |
| Desktop width | Picture and details side by side, reviews in three columns |

Every item the prompt asked for is there and works. Not asked for, and not there: the cart is only a count (nothing opens when it is clicked), and the count is lost on reload.

- `product-page.html`: the page as the model wrote it. Open it in a browser.
- `reply.md`: the reply as text. `*.messages.json`, `*.meta.json`: the chat as saved on the box.

## The Maya site prompt

The full prompt is in `maya-site/prompt.md`: 515 words, 685 tokens. It asks for a one-page website for Maya Rao, the main character of our story Project Lazarus, as one HTML file styled as her field notebook. Two picture files sit beside the page and the prompt gives their names and says what each shows. The page needs a header with jump links, a top section, "The world", "About Maya", a field guide of five cards where only one is open at a time, a route of six sectors with a progress bar that reads "Sector N of 6", and a footer. The words for each part are in the prompt.

The model was not shown the pictures. Our files for this model are text only (the engine's log says "input modalities: text"), so it placed them by file name.

## Maya's site, attempt 1: the engine stopped (`maya-site/attempt-1-engine-crash/`)

The prompt is 685 tokens. Colibri reads a prompt in chunks of 512, and for a prompt longer than one chunk its default on this model is to go layer by layer. Seven seconds after the prompt was sent, the engine stopped:

```
[VK] deepseek_v41 chain: a prompt of more than one chunk layer by layer, each layer's routed experts in one step (COLI_VK_V41_LAYERWISE=0: chunk by chunk)
[VK] vkAllocateMemory failed: -2
[VK] tier deepseek_v41 stream: a step of 685 rows; ...
[VK] vkAllocateMemory failed: -2
double free or corruption (!prev)
colibri: the engine dispatcher stopped: colibri engine exited unexpectedly
[gateway] the engine stopped (colibri engine exited unexpectedly); starting it again
```

`-2` is Vulkan's "out of device memory". The card was already holding 11.4 of its 12 GB. Colibri started the engine again by itself, and Mume showed a turn with no answer. Every earlier prompt in this run was under 120 tokens, so this path had not been used before.

The fix was the setting the log line names. Colibri was started again at 16:16 with `COLI_VK_V41_LAYERWISE=0`, which reads a long prompt chunk by chunk (512 rows, then the rest). A 753-token test prompt with different text was then read in 77 s with no memory errors, and the real prompt in 74 s.

- `*.messages.json`, `*.meta.json`: the failed chat as saved on the box. The log lines are from `~/colibri-bench/mume/serve-20261202-130338.log` on the box.

## Maya's site, attempt 2: thinking off (`maya-site/`)

Finished in 32 minutes with a page that works. Recorded from start to end.

| | |
|---|---|
| Settings | Thinking off. Colibri with `COLI_VK_V41_LAYERWISE=0`. Everything else as the other takes |
| Tokens in | 685 |
| First token | 74.3 s (read speed 9.2 tokens a second) |
| Answer | 5,726 tokens in 1,923 s (32 min 3 s), 3.1 a second. Colibri's own count is 5,795 |
| KV cache | 0 read, 6,411 written |
| Context used | 6,411 of 32,768 |
| Where the engine's time went | Of 1,923 s: attention 498 s, reading experts from disk 496 s, expert maths 146 s, output layer 20 s (Colibri's own profile) |

The page is 701 lines. It uses no libraries and asks for nothing from outside its folder.

This time the model did not put its code in a code block, so Mume showed the reply as running text. The saved reply is the page itself.

The page, opened in a browser with the two pictures beside it, tested by clicking it:

| Check | Result |
|---|---|
| Loads with no errors | Yes |
| Both pictures, by their file names | Yes, each with a description for screen readers taken from the prompt |
| Header with the title and jump links | Yes: ID, World, About, Field guide, Route, Footer. Each goes to its section. The header stays at the top while scrolling |
| Top section: portrait, name, role, the line | Yes, word for word |
| "The world" paragraph | Yes. One change: "in a single day, Day Zero" became "in a single day — Day Zero" |
| "About Maya": five facts, second picture beside them | Yes, word for word |
| Five field guide cards | Yes. Each opens to "What it is" and "How survivors deal with it" |
| Opening a card closes any other | Yes. Clicking the open card closes it. Enter and Space work too |
| Six sectors, in order, with name and setting | Yes |
| Clicking a sector marks it reached | Yes: a "Reached" stamp and a highlight |
| Progress bar reads "Sector N of 6" | Yes, from "Sector 0 of 6" to "Sector 6 of 6", and the bar fills |
| Footer line | Yes |
| Phone width (375 wide) | One column, nothing runs off the side |
| Desktop width | A column up to 1,000 px wide; cards in two columns, picture beside the facts |

Every item the prompt asked for is there and works.

What it did that the prompt did not ask for:

- It added words of its own. Each card has a tag (Common, Recent, Caller, Volatile, Rare) and four cards end with a new line, such as "Never let it sing twice." Five sector settings were extended, such as "A buried facility. The weapon's cradle."
- Clicking a reached sector un-marks it. "Sector N of 6" is a count of the sectors clicked, in any order, so clicking only sector 5 reads "Sector 1 of 6".
- In two columns, opening a card stretches the empty box of the card beside it to the same height.

- `index.html`: the page as the model wrote it. Open it in a browser. The two pictures, `maya-portrait.jpg` and `maya-at-work.jpg`, were made earlier for the story and are not in this repository, so the page shows their descriptions in their places. Put any two square pictures beside the page under those names to fill them.
- `reply.md`: the reply as text. `*.messages.json`, `*.meta.json`: the chat as saved on the box.

## The four tasks, thinking off

| Task | Tokens written | Time | Speed | Works |
|---|---|---|---|---|
| Calculator | 2,077 | 11 min 2 s | 3.2 tokens a second | Yes, with three weak spots in the maths |
| Three.js solar system | 1,595 | 9 min 34 s | 2.9 tokens a second | Yes |
| Product page | 5,847 | 34 min 25 s | 2.9 tokens a second | Yes |
| Maya's site (685-token prompt, two pictures by file name) | 5,726 | 32 min 3 s | 3.1 tokens a second | Yes, on the second attempt. The first stopped the engine |

One run each.

## Low effort check (not a take)

Mume can now send an effort level (Settings, Local models, "Thinking effort"). One short prompt, "In two sentences, what is a mixture-of-experts model?":

| Effort | Thinking tokens | Answer tokens | Total |
|---|---|---|---|
| High (Colibri's default, 75 of 100), earlier today | 90 | 64 | 50.7 s |
| Low (50 of 100) | 86 | 55 | 83.5 s |

On a prompt this small the level made no real difference to how much it thought. One run each, so this says nothing yet about the calculator prompt. The Low run wrote at 2 tokens a second against 3.8 earlier; not looked into.

## What the model is running at

| | |
|---|---|
| Engine | Colibri v2.2.0, Vulkan, `--auto-tier`, started with the expert history. Quality policy, 10 threads |
| Context | 32,768 tokens. The answer may use all of it |
| Thinking | On unless Mume's Thinking switch is off. Unless "Thinking effort" is set in Mume, no effort level is sent and Colibri uses its default for this model, 75 of 100. Colibri also accepts "low" (50) and "xhigh" (100) |
| Temperature | Not sent, so Colibri's default of 0.7 |
| Saved prompt state (KV cache) | One conversation is held. Reusing it for the next turn is off by default on this model: Colibri's source says a resumed conversation can answer differently from the same one read again from the start (`COLI_KV_PREFIX=1` turns it on). A store of prompts already read is on (up to 4,096 MiB, in blocks of 256 tokens) |

Since 13:03 the server runs with `COLI_PREFIX_LOG=1`, which makes the engine print how much of each prompt it reused (log `~/colibri-bench/mume/serve-20261202-130338.log` on the box). Nothing else changed.

Since 16:16 it also runs with `COLI_VK_V41_LAYERWISE=0` (log `serve-20261202-161610.log`), after the long prompt stopped the engine. It only changes how a prompt longer than 512 tokens is read.

## How fast it reads a prompt

| Prompt | Tokens | Time to first token | Read speed |
|---|---|---|---|
| Calculator | 73 | 11.3 s | 6.6 tokens a second |
| Product page | 115 | 19.2 s | 6.0 |
| Test prompt, chunk by chunk | 753 | 77 s | about 10 |
| Maya's site, chunk by chunk | 685 | 74.3 s | 9.2 |

A long prompt is read faster per token than a short one, and about three times as fast as the model writes. One run each.

## Panel checks after take 1 (not takes)

Three short turns to test Mume's stats panel, thinking on:

| Prompt | Tokens in | Tokens out | First token | Read speed | Write speed | KV cache read |
|---|---|---|---|---|---|---|
| "Reply with only the word ready." | 37 | 12 | 10.44 s | 3.6 tok/s | 2.9 tok/s | 0 |
| The same, in a new chat | 37 | 16 | 6.92 s | 5.4 tok/s | 3.4 tok/s | 0 |
| A second turn in a chat ("Now count from one to two hundred, in words."), stopped by hand | 53 | 72 | 11.03 s | 4.8 tok/s | 3.2 tok/s | 0 |

Read speed is the prompt's tokens over the time to the first token, so it includes the wait before the engine starts. On prompts this short the model reads about as slowly as it writes.

## Screen recordings

The recordings are not in this repository. The episode shows them, speeded up where it says so.

The first three tasks were recorded on the Mac with OBS: the whole built-in screen at 3024 × 1964, 30 frames a second, HEVC in mkv, no sound.

| File | Length | What is on it |
|---|---|---|
| `2026-12-02_12-03-18.mkv` | 11 min 34 s | Take 1 from the prompt being pasted. Thinking shows only as a token count |
| `2026-12-02_12-19-41.mkv` | 32 min 48 s | Take 1 from about 14 minutes in to the stop, with the thinking text on screen |
| `2026-12-02_13-15-10.mkv` | 12 min 38 s | Take 2, whole: the settings page with Thinking off, the prompt typed and held, the reply to its end. The first seconds have the message box partly under the stats panel (fixed before the prompt was typed), and the code shows as run-on text |
| `2026-12-02_13-38-24.mkv` | 11 min 10 s | Three.js take 1, whole: the settings page with Thinking off, the prompt typed and held, the reply to its end as a code block |
| `2026-12-02_13-50-35.mkv` | 45 s | The solar system from three.js take 1 running in a browser tab, with the camera dragged and zoomed |
| `2026-12-02_13-51-40.mkv` | 34 s | The calculator from take 2 being used, by mouse and by keyboard |
| `2026-12-02_13-52-28.mkv` | 51 min 23 s | Three.js take 2, whole: the model being picked, the settings page with Thinking on and effort Low, the prompt typed and held, the thinking text, the reply to its end |
| `2026-12-02_14-44-06.mkv` | 43 s | The solar system from three.js take 2 running in a browser tab, with the camera dragged and zoomed |
| `2026-12-02_14-46-28.mkv` | 36 min 3 s | The product page, whole: the model being picked, the settings page with Thinking off, the prompt typed and held, the reply to its end |
| `2026-12-02_15-22-39.mkv` | 1 min 1 s | The product page being used: each colour, the quantity, adding to the cart, then the same page at phone width |

The fourth task was recorded on the second PC, not with OBS: a hidden Chromium at 1920 × 1080 with a pixel ratio of 2, its pictures of the tab sent to ffmpeg. 3840 × 2160, 30 frames a second, H.264 in mkv, no sound. The page changes about 4 to 8 times a second in these files.

| File | Length | What is on it |
|---|---|---|
| `maya-site-attempt-1-engine-crash.mkv` | 2 min 59 s | Attempt 1: the prompt sent, and the turn ending with no answer when the engine stopped |
| `maya-site-whole.mkv` | 33 min 11 s | Attempt 2, whole. It opens on the failed chat, then a new chat, the model being picked, the prompt, the 74 s wait, and the reply to its end as running text. Stats for nerds is on throughout |
| `maya-site-in-use.mkv` | 1 min 10 s | The page being used: scrolling, four cards opened one after another, the six sectors clicked in order, one un-marked and marked again, the footer, the ID link. The pointer is drawn on by the recorder, because a hidden browser has none |
| `maya-site-in-use-phone.mkv` | 34 s | The same page at phone width (375 × 812), 750 × 1624: two cards, three sectors, the footer |
