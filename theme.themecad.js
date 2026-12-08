export default {
  project: 'Number Crush',

  output: {
    css: 'tokens.css',
    manifest: 'themes.js',
    prefix: 'color-',
    format: 'oklch',
    scope: ':root',
    switchMode: ['attribute', 'class'],
    defaultTheme: 'mainMenu',
    fallback: false,
  },

  pcad: `space oklab
units none deg
gamut srgb

var canvasL     = 0.18  locked
var canvasC     = 0.025 locked
var canvasH     = 266   locked
var brandL      = 0.78  locked
var brandC      = 0.14  locked
var brandH      = 250   locked
var stepL       = 0.06  locked
var textL       = 0.94  locked
var mutedL      = 0.78  locked
var borderL     = 0.66  locked
var focalL      = 0.94  locked
var hoverDeltaL = 0.06  locked
var onAccentL   = 0.16  locked
var accentC     = 0.15  locked
var tileC       = 0.15  locked

# orientation references (not exported)
point readingGray at oklch(86% 0.02 255)   orientation
point dangerRef   at oklch(78% 0.16 25)    orientation
point warningRef  at oklch(82% 0.15 82)    orientation
point successRef  at oklch(80% 0.15 148)   orientation

# primary tokens
point canvas      at oklch(18% 0.025 266)  derived
point brand       at oklch(78% 0.14 250)   derived
point brandHover  at oklch(84% 0.12 250)   derived

# UI surfaces & typography
point surface1    at oklch(24% 0.025 276)  derived
point surface2    at oklch(30% 0.025 286)  derived
point text        at oklch(94% 0.02 255)   derived
point textMuted   at oklch(78% 0.02 255)   derived
point border      at oklch(66% 0.08 250)   derived
point link        at oklch(78% 0.14 250)   derived

# focal accents & semantic status
point accent      at oklch(78% 0.15 65)    derived
point onAccent    at oklch(16% 0.02 266)   derived
point accentAlt   at oklch(78% 0.15 5)     derived
point selected    at oklch(94% 0.08 250)   derived
point danger      at oklch(78% 0.15 25)    derived
point warning     at oklch(80% 0.14 82)    derived
point success     at oklch(78% 0.14 148)   derived

# 10-tile perceptual hue chord (36 deg spacing around brand, symmetric +-18..+-162)
point tile0       at oklch(78% 0.15 268)   derived
point tile1       at oklch(78% 0.15 304)   derived
point tile2       at oklch(78% 0.15 340)   derived
point tile3       at oklch(78% 0.15 16)    derived
point tile4       at oklch(78% 0.15 52)    derived
point tile5       at oklch(78% 0.15 88)    derived
point tile6       at oklch(78% 0.15 124)   derived
point tile7       at oklch(78% 0.15 160)   derived
point tile8       at oklch(78% 0.15 196)   derived
point tile9       at oklch(78% 0.15 232)   derived

# anchor targets (soft in L so contrast + gamut win; strong in C/H)
L canvas = canvasL weight 0.6
C canvas = canvasC weight 6
H canvas = canvasH weight 5
L brand  = brandL  weight 0.6
C brand  = brandC  weight 4
H brand  = brandH  weight 5

# strict sRGB gamut enforcement on all exported tokens
gamut canvas     <= 0 weight 30
gamut brand      <= 0 weight 30
gamut brandHover <= 0 weight 30
gamut surface1   <= 0 weight 30
gamut surface2   <= 0 weight 30
gamut text       <= 0 weight 30
gamut textMuted  <= 0 weight 30
gamut border     <= 0 weight 30
gamut link       <= 0 weight 30
gamut accent     <= 0 weight 30
gamut onAccent   <= 0 weight 30
gamut accentAlt  <= 0 weight 30
gamut selected   <= 0 weight 30
gamut danger     <= 0 weight 30
gamut warning    <= 0 weight 30
gamut success    <= 0 weight 30
gamut tile0      <= 0 weight 30
gamut tile1      <= 0 weight 30
gamut tile2      <= 0 weight 30
gamut tile3      <= 0 weight 30
gamut tile4      <= 0 weight 30
gamut tile5      <= 0 weight 30
gamut tile6      <= 0 weight 30
gamut tile7      <= 0 weight 30
gamut tile8      <= 0 weight 30
gamut tile9      <= 0 weight 30

# chromatic surface ramp
dL canvas surface1   = stepL weight 2.5
dL surface1 surface2 = stepL weight 2.5
distance canvas surface1   >= 0.05 weight 5
distance surface1 surface2 >= 0.05 weight 5
dH canvas surface1   = 10 weight 0.6
dH surface1 surface2 = 10 weight 0.6
lock C canvas surface1 surface2 weight 1.2

# reading family
lock H readingGray text textMuted
lock C readingGray text textMuted weight 1.5
L text      = textL  weight 0.3
L textMuted = mutedL weight 0.3
contrast text canvas        >= 7   weight 5
contrast text surface1      >= 5.5 weight 4
contrast text surface2      >= 4.5 weight 4
contrast textMuted canvas   >= 4.5 weight 4
contrast textMuted surface1 >= 4   weight 3
contrast textMuted surface2 >= 3.5 weight 3

# borders, brand, brandHover, link, accents
lock H brand border weight 1.5
C border = 0.10 weight 1.5
L border = borderL weight 0.3
contrast border canvas >= 3 weight 3

contrast brand canvas >= 4.5 weight 4
lock H brand brandHover
dL brand brandHover = hoverDeltaL weight 1.5
lock C brand brandHover weight 0.4
contrast brandHover canvas >= 4.5 weight 4

lock H brand link
lock L brand link weight 0.5
lock C brand link weight 0.5
contrast link canvas   >= 4.5 weight 4
contrast link surface1 >= 4   weight 3

dH brand accent = 175
lock L brand accent weight 0.5
C accent = accentC weight 2
contrast accent canvas >= 4.5 weight 4

lock H canvas onAccent weight 1
C onAccent = 0.02 weight 1.5
L onAccent = onAccentL weight 0.4
contrast onAccent accent >= 4.5 weight 5
contrast onAccent brand  >= 4.5 weight 5

dH brand accentAlt = 115
lock L brand accentAlt weight 0.5
C accentAlt = accentC weight 2
contrast accentAlt canvas >= 4.5 weight 4

# focal selection highlight
lock H brand selected
L selected = focalL weight 0.3
C selected = 0.08 weight 1.5
contrast selected canvas >= 7 weight 5

# semantic status
lock H dangerRef danger
lock L brand danger weight 0.5
C danger = 0.15 weight 2
contrast danger canvas >= 4.5 weight 4

lock H warningRef warning
lock L brand warning weight 0.5
C warning = 0.14 weight 2
contrast warning canvas >= 4.5 weight 4

lock H successRef success
lock L brand success weight 0.5
C success = 0.14 weight 2
contrast success canvas >= 4.5 weight 4

# 10-tile hexagonal value chord
dH brand tile0 = 18
dH brand tile1 = 54
dH brand tile2 = 90
dH brand tile3 = 126
dH brand tile4 = 162
dH brand tile5 = -162
dH brand tile6 = -126
dH brand tile7 = -90
dH brand tile8 = -54
dH brand tile9 = -18

lock L brand tile0 weight 0.5
lock L brand tile1 weight 0.5
lock L brand tile2 weight 0.5
lock L brand tile3 weight 0.5
lock L brand tile4 weight 0.5
lock L brand tile5 weight 0.5
lock L brand tile6 weight 0.5
lock L brand tile7 weight 0.5
lock L brand tile8 weight 0.5
lock L brand tile9 weight 0.5

C tile0 = tileC weight 1.8
C tile1 = tileC weight 1.8
C tile2 = tileC weight 1.8
C tile3 = tileC weight 1.8
C tile4 = tileC weight 1.8
C tile5 = tileC weight 1.8
C tile6 = tileC weight 1.8
C tile7 = tileC weight 1.8
C tile8 = tileC weight 1.8
C tile9 = tileC weight 1.8

contrast tile0 canvas >= 4.5 weight 4
contrast tile1 canvas >= 4.5 weight 4
contrast tile2 canvas >= 4.5 weight 4
contrast tile3 canvas >= 4.5 weight 4
contrast tile4 canvas >= 4.5 weight 4
contrast tile5 canvas >= 4.5 weight 4
contrast tile6 canvas >= 4.5 weight 4
contrast tile7 canvas >= 4.5 weight 4
contrast tile8 canvas >= 4.5 weight 4
contrast tile9 canvas >= 4.5 weight 4

# ---- 8 Canonical Core themes + 2 Tier C signature themes ----------------

theme mainMenu {
  var canvasL = 0.18
  var canvasC = 0.025
  var canvasH = 266
  var brandL  = 0.78
  var brandC  = 0.14
  var brandH  = 250
  canvas      at oklch(18% 0.025 266)
  brand       at oklch(78% 0.14 250)
  brandHover  at oklch(84% 0.12 250)
  readingGray at oklch(86% 0.02 255)
  surface1    at oklch(24% 0.025 276)
  surface2    at oklch(30% 0.025 286)
  text        at oklch(94% 0.02 255)
  textMuted   at oklch(78% 0.02 255)
  border      at oklch(66% 0.08 250)
  link        at oklch(78% 0.14 250)
  accent      at oklch(78% 0.15 65)
  onAccent    at oklch(16% 0.02 266)
  accentAlt   at oklch(78% 0.15 5)
  selected    at oklch(94% 0.08 250)
  tile0       at oklch(78% 0.15 268)
  tile1       at oklch(78% 0.15 304)
  tile2       at oklch(78% 0.15 340)
  tile3       at oklch(78% 0.15 16)
  tile4       at oklch(78% 0.15 52)
  tile5       at oklch(78% 0.15 88)
  tile6       at oklch(78% 0.15 124)
  tile7       at oklch(78% 0.15 160)
  tile8       at oklch(78% 0.15 196)
  tile9       at oklch(78% 0.15 232)
}

theme newGame {
  var canvasL     = 0.96
  var canvasC     = 0.012
  var canvasH     = 250
  var brandL      = 0.48
  var brandC      = 0.15
  var brandH      = 252
  var stepL       = -0.05
  var textL       = 0.22
  var mutedL      = 0.42
  var borderL     = 0.50
  var focalL      = 0.26
  var hoverDeltaL = -0.06
  var onAccentL   = 0.98
  var accentC     = 0.12
  var tileC       = 0.12
  canvas      at oklch(96% 0.012 250)
  brand       at oklch(48% 0.15 252)
  brandHover  at oklch(42% 0.14 252)
  readingGray at oklch(28% 0.02 255)
  surface1    at oklch(91% 0.012 260)
  surface2    at oklch(86% 0.012 270)
  text        at oklch(22% 0.02 255)
  textMuted   at oklch(42% 0.02 255)
  border      at oklch(50% 0.08 252)
  link        at oklch(48% 0.15 252)
  accent      at oklch(48% 0.12 67)
  onAccent    at oklch(98% 0.01 250)
  accentAlt   at oklch(48% 0.12 7)
  selected    at oklch(26% 0.08 252)
  danger      at oklch(48% 0.14 25)
  warning     at oklch(48% 0.11 82)
  success     at oklch(48% 0.12 148)
  tile0       at oklch(48% 0.12 270)
  tile1       at oklch(48% 0.12 306)
  tile2       at oklch(48% 0.12 342)
  tile3       at oklch(48% 0.12 18)
  tile4       at oklch(48% 0.12 54)
  tile5       at oklch(48% 0.12 90)
  tile6       at oklch(48% 0.12 126)
  tile7       at oklch(48% 0.12 162)
  tile8       at oklch(48% 0.12 198)
  tile9       at oklch(48% 0.12 234)
}

theme hardcoreMode {
  var canvasL = 0.10
  var canvasC = 0.005
  var canvasH = 260
  var brandL  = 0.90
  var brandC  = 0.16
  var brandH  = 95
  var stepL   = 0.06
  var textL   = 0.98
  var mutedL  = 0.86
  var borderL = 0.78
  var focalL  = 0.96
  canvas      at oklch(10% 0.005 260)
  brand       at oklch(90% 0.16 95)
  brandHover  at oklch(95% 0.12 95)
  readingGray at oklch(96% 0.005 260)
  surface1    at oklch(16% 0.005 270)
  surface2    at oklch(22% 0.005 280)
  text        at oklch(98% 0.005 260)
  textMuted   at oklch(86% 0.005 260)
  border      at oklch(78% 0.10 95)
  link        at oklch(90% 0.16 95)
  accent      at oklch(90% 0.15 270)
  onAccent    at oklch(10% 0.005 260)
  accentAlt   at oklch(90% 0.15 210)
  selected    at oklch(96% 0.08 95)
  tile0       at oklch(86% 0.15 113)
  tile1       at oklch(86% 0.15 149)
  tile2       at oklch(86% 0.15 185)
  tile3       at oklch(86% 0.15 221)
  tile4       at oklch(86% 0.15 257)
  tile5       at oklch(86% 0.15 293)
  tile6       at oklch(86% 0.15 329)
  tile7       at oklch(86% 0.15 5)
  tile8       at oklch(86% 0.15 41)
  tile9       at oklch(86% 0.15 77)
}

theme synthwave {
  var canvasL = 0.26
  var canvasC = 0.12
  var canvasH = 305
  var brandL  = 0.80
  var brandC  = 0.16
  var brandH  = 340
  canvas      at oklch(26% 0.12 305)
  brand       at oklch(80% 0.16 340)
  brandHover  at oklch(86% 0.14 340)
  readingGray at oklch(86% 0.04 315)
  surface1    at oklch(32% 0.12 315)
  surface2    at oklch(38% 0.12 325)
  text        at oklch(94% 0.04 315)
  textMuted   at oklch(80% 0.04 315)
  border      at oklch(68% 0.10 340)
  link        at oklch(80% 0.16 340)
  accent      at oklch(80% 0.15 155)
  onAccent    at oklch(18% 0.03 305)
  accentAlt   at oklch(80% 0.15 95)
  selected    at oklch(94% 0.08 340)
  tile0       at oklch(80% 0.15 358)
  tile1       at oklch(80% 0.15 34)
  tile2       at oklch(80% 0.15 70)
  tile3       at oklch(80% 0.15 106)
  tile4       at oklch(80% 0.15 142)
  tile5       at oklch(80% 0.15 178)
  tile6       at oklch(80% 0.15 214)
  tile7       at oklch(80% 0.15 250)
  tile8       at oklch(80% 0.15 286)
  tile9       at oklch(80% 0.15 322)
}

theme hydroZone {
  var canvasL = 0.27
  var canvasC = 0.13
  var canvasH = 262
  var brandL  = 0.82
  var brandC  = 0.16
  var brandH  = 78
  canvas      at oklch(27% 0.13 262)
  brand       at oklch(82% 0.16 78)
  brandHover  at oklch(88% 0.14 78)
  readingGray at oklch(88% 0.04 220)
  surface1    at oklch(33% 0.13 272)
  surface2    at oklch(39% 0.13 282)
  text        at oklch(95% 0.04 220)
  textMuted   at oklch(82% 0.04 220)
  border      at oklch(70% 0.10 78)
  link        at oklch(82% 0.16 78)
  accent      at oklch(82% 0.15 253)
  onAccent    at oklch(18% 0.03 262)
  accentAlt   at oklch(82% 0.15 193)
  selected    at oklch(94% 0.08 78)
  tile0       at oklch(82% 0.15 96)
  tile1       at oklch(82% 0.15 132)
  tile2       at oklch(82% 0.15 168)
  tile3       at oklch(82% 0.15 204)
  tile4       at oklch(82% 0.15 240)
  tile5       at oklch(82% 0.15 276)
  tile6       at oklch(82% 0.15 312)
  tile7       at oklch(82% 0.15 348)
  tile8       at oklch(82% 0.15 24)
  tile9       at oklch(82% 0.15 60)
}

theme jungleBiome {
  var canvasL = 0.26
  var canvasC = 0.075
  var canvasH = 165
  var brandL  = 0.82
  var brandC  = 0.16
  var brandH  = 128
  canvas      at oklch(26% 0.075 165)
  brand       at oklch(82% 0.16 128)
  brandHover  at oklch(88% 0.14 128)
  readingGray at oklch(88% 0.04 145)
  surface1    at oklch(32% 0.075 175)
  surface2    at oklch(38% 0.075 185)
  text        at oklch(95% 0.04 145)
  textMuted   at oklch(82% 0.04 145)
  border      at oklch(70% 0.10 128)
  link        at oklch(82% 0.16 128)
  accent      at oklch(82% 0.15 303)
  onAccent    at oklch(18% 0.03 165)
  accentAlt   at oklch(82% 0.15 243)
  selected    at oklch(94% 0.08 128)
  tile0       at oklch(82% 0.15 146)
  tile1       at oklch(82% 0.15 182)
  tile2       at oklch(82% 0.15 218)
  tile3       at oklch(82% 0.15 254)
  tile4       at oklch(82% 0.15 290)
  tile5       at oklch(82% 0.15 326)
  tile6       at oklch(82% 0.15 2)
  tile7       at oklch(82% 0.15 38)
  tile8       at oklch(82% 0.15 74)
  tile9       at oklch(82% 0.15 110)
}

theme questLog {
  var canvasL     = 0.92
  var canvasC     = 0.045
  var canvasH     = 64
  var brandL      = 0.48
  var brandC      = 0.15
  var brandH      = 28
  var stepL       = -0.05
  var textL       = 0.22
  var mutedL      = 0.42
  var borderL     = 0.50
  var focalL      = 0.28
  var hoverDeltaL = -0.06
  var onAccentL   = 0.98
  var accentC     = 0.12
  var tileC       = 0.12
  canvas      at oklch(92% 0.045 64)
  brand       at oklch(48% 0.15 28)
  brandHover  at oklch(42% 0.14 28)
  readingGray at oklch(28% 0.03 45)
  surface1    at oklch(87% 0.045 74)
  surface2    at oklch(82% 0.045 84)
  text        at oklch(22% 0.03 45)
  textMuted   at oklch(42% 0.03 45)
  border      at oklch(50% 0.10 28)
  link        at oklch(48% 0.15 28)
  accent      at oklch(48% 0.12 203)
  onAccent    at oklch(98% 0.01 64)
  accentAlt   at oklch(48% 0.12 143)
  selected    at oklch(28% 0.08 28)
  danger      at oklch(48% 0.14 25)
  warning     at oklch(48% 0.11 82)
  success     at oklch(48% 0.12 148)
  tile0       at oklch(48% 0.12 46)
  tile1       at oklch(48% 0.12 82)
  tile2       at oklch(48% 0.12 118)
  tile3       at oklch(48% 0.12 154)
  tile4       at oklch(48% 0.12 190)
  tile5       at oklch(48% 0.12 226)
  tile6       at oklch(48% 0.12 262)
  tile7       at oklch(48% 0.12 298)
  tile8       at oklch(48% 0.12 334)
  tile9       at oklch(48% 0.12 10)
}

theme powerUp {
  var canvasL     = 0.93
  var canvasC     = 0.042
  var canvasH     = 132
  var brandL      = 0.45
  var brandC      = 0.14
  var brandH      = 152
  var stepL       = -0.05
  var textL       = 0.22
  var mutedL      = 0.42
  var borderL     = 0.50
  var focalL      = 0.28
  var hoverDeltaL = -0.06
  var onAccentL   = 0.98
  var accentC     = 0.12
  var tileC       = 0.12
  canvas      at oklch(93% 0.042 132)
  brand       at oklch(45% 0.14 152)
  brandHover  at oklch(39% 0.13 152)
  readingGray at oklch(28% 0.03 140)
  surface1    at oklch(88% 0.042 142)
  surface2    at oklch(83% 0.042 152)
  text        at oklch(22% 0.03 140)
  textMuted   at oklch(42% 0.03 140)
  border      at oklch(50% 0.10 152)
  link        at oklch(45% 0.14 152)
  accent      at oklch(45% 0.12 327)
  onAccent    at oklch(98% 0.01 132)
  accentAlt   at oklch(45% 0.12 267)
  selected    at oklch(28% 0.08 152)
  danger      at oklch(45% 0.14 25)
  warning     at oklch(45% 0.11 82)
  success     at oklch(45% 0.12 148)
  tile0       at oklch(45% 0.12 170)
  tile1       at oklch(45% 0.12 206)
  tile2       at oklch(45% 0.12 242)
  tile3       at oklch(45% 0.12 278)
  tile4       at oklch(45% 0.12 314)
  tile5       at oklch(45% 0.12 350)
  tile6       at oklch(45% 0.12 26)
  tile7       at oklch(45% 0.12 62)
  tile8       at oklch(45% 0.12 98)
  tile9       at oklch(45% 0.12 134)
}

theme rosewood {
  var canvasL = 0.25
  var canvasC = 0.10
  var canvasH = 18
  var brandL  = 0.81
  var brandC  = 0.16
  var brandH  = 34
  canvas      at oklch(25% 0.10 18)
  brand       at oklch(81% 0.16 34)
  brandHover  at oklch(87% 0.14 34)
  readingGray at oklch(88% 0.04 28)
  surface1    at oklch(31% 0.10 28)
  surface2    at oklch(37% 0.10 38)
  text        at oklch(95% 0.04 28)
  textMuted   at oklch(81% 0.04 28)
  border      at oklch(69% 0.10 34)
  link        at oklch(81% 0.16 34)
  accent      at oklch(81% 0.15 209)
  onAccent    at oklch(18% 0.03 18)
  accentAlt   at oklch(81% 0.15 149)
  selected    at oklch(94% 0.08 34)
  tile0       at oklch(81% 0.15 52)
  tile1       at oklch(81% 0.15 88)
  tile2       at oklch(81% 0.15 124)
  tile3       at oklch(81% 0.15 160)
  tile4       at oklch(81% 0.15 196)
  tile5       at oklch(81% 0.15 232)
  tile6       at oklch(81% 0.15 268)
  tile7       at oklch(81% 0.15 304)
  tile8       at oklch(81% 0.15 340)
  tile9       at oklch(81% 0.15 16)
}

theme amberCrt {
  var canvasL = 0.24
  var canvasC = 0.065
  var canvasH = 62
  var brandL  = 0.84
  var brandC  = 0.15
  var brandH  = 88
  canvas      at oklch(24% 0.065 62)
  brand       at oklch(84% 0.15 88)
  brandHover  at oklch(90% 0.13 88)
  readingGray at oklch(88% 0.04 78)
  surface1    at oklch(30% 0.065 72)
  surface2    at oklch(36% 0.065 82)
  text        at oklch(95% 0.04 78)
  textMuted   at oklch(82% 0.04 78)
  border      at oklch(70% 0.10 88)
  link        at oklch(84% 0.15 88)
  accent      at oklch(84% 0.15 263)
  onAccent    at oklch(16% 0.03 62)
  accentAlt   at oklch(84% 0.15 203)
  selected    at oklch(95% 0.08 88)
  tile0       at oklch(84% 0.15 106)
  tile1       at oklch(84% 0.15 142)
  tile2       at oklch(84% 0.15 178)
  tile3       at oklch(84% 0.15 214)
  tile4       at oklch(84% 0.15 250)
  tile5       at oklch(84% 0.15 286)
  tile6       at oklch(84% 0.15 322)
  tile7       at oklch(84% 0.15 358)
  tile8       at oklch(84% 0.15 34)
  tile9       at oklch(84% 0.15 70)
}

solver gauss-newton iterations 300 tolerance 1e-6`,

  preview: {
    html: `<h2>Number Crush</h2>
<p>Match hex tiles by arithmetic rule. <span class="muted">Combo ×3</span></p>
<div class="card"><b>surface1</b><div class="card"><b>surface2</b></div></div>
<div class="tiles">
  <span class="t t0">0</span><span class="t t1">1</span><span class="t t2">2</span><span class="t t3">3</span><span class="t t4">4</span>
  <span class="t t5">5</span><span class="t t6">6</span><span class="t t7">7</span><span class="t t8">8</span><span class="t t9">9</span>
</div>
<p><span class="btn">Start Game</span> <span class="badge">Valid</span></p>`,
    css: `body { margin: 0; padding: 20px; font: 14px/1.5 system-ui, sans-serif; background: var(--color-canvas); color: var(--color-text); }
.muted { color: var(--color-text-muted); }
.card { background: var(--color-surface-1); border: 1px solid var(--color-border); border-radius: 8px; padding: 12px; margin: 12px 0; }
.card .card { background: var(--color-surface-2); }
.tiles { display: flex; gap: 6px; flex-wrap: wrap; margin: 12px 0; }
.t { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 6px; font-weight: 800; color: var(--color-canvas); }
.t0 { background: var(--color-tile-0); } .t1 { background: var(--color-tile-1); } .t2 { background: var(--color-tile-2); }
.t3 { background: var(--color-tile-3); } .t4 { background: var(--color-tile-4); } .t5 { background: var(--color-tile-5); }
.t6 { background: var(--color-tile-6); } .t7 { background: var(--color-tile-7); } .t8 { background: var(--color-tile-8); }
.t9 { background: var(--color-tile-9); }
.btn { display: inline-block; background: var(--color-brand); color: var(--color-on-accent); border-radius: 6px; padding: 6px 12px; font-weight: 700; }
.badge { display: inline-block; background: var(--color-success); color: var(--color-on-accent); border-radius: 6px; padding: 6px 12px; font-weight: 700; }`,
  },
};
