# SKRAM

![The SKRAM](preview-closed.png)
![The SKRAM with a banana for scale](preview-scale.png)

A [folded horn hybrid](../../docs/enclosures/README.md#folded-horn-hybrid) for one 21″ driver, 610 × 914 × 813 mm, with four
vents that set its tuning.

| | |
|---|---|
| Build plan | [Josh Ricci's plans](https://www.jwsound.live/designs/riccis-skram-subwoofer) at JW Sound, with cut sheet and CAD |
| 3D model | In the same package, because the CAD is Josh Ricci's |
| Credits | Design by [Josh Ricci](https://www.jwsound.live/designs/riccis-skram-subwoofer) |
| At SdWa5 | [Number and power](https://sdwa5.org/Hardware/) · [Drivers](#drivers) |

## Inside

![The SKRAM cut open, seen from the side](section.webp)
![The SKRAM cut open in 3D](cutaway.webp)

The dashed lines show the ways of the sound. The horn is blue, the vents are green and the chamber behind the cone is
orange.

## Drivers

Ours carry the Eighteen Sound 21NLW9601 ([data sheet](https://www.eighteensound.it/en/products/lf-driver/21-0/8/21NLW9601.pdf)).

### Driver sensitivity

Each row describes one driver. Power is the maker's nominal or AES rating. The frequency range describes
the driver's response, not the recommended crossover. Sensitivity is the maker's rating at 2.83 V and 1 m.
Loudspeaker Database lists 1 W at 1 m in an infinite baffle. Different test conditions can give different numbers.

| Driver | Rated power | Frequency range | Impedance | Sensitivity | Other source |
|---|---|---|---|---|---|
| 21NLW9601 | 1800 W nominal | 25–2000 Hz | 8 Ω | 98 dB | [95.9 dB, Loudspeaker Database](https://loudspeakerdatabase.com/18Sound/21NLW9601_8%CE%A9) |

## Tuning

| Open vents | Tuned to |
|------------|----------|
| 4 | 29.5 Hz |
| 3 | 25.5 Hz |
| 2 | 20.5 Hz |
| 1 | 14.5 Hz |

These are the numbers of the plans. On 2026-12-18 both of ours played in a hall, first with all four vents open and then
with two of them closed on each. With two closed they were 7 to 8 dB louder at 20 Hz, 4 to 7 dB quieter at 25 and
31.5 Hz, and the dip at 160 Hz was about 4 dB shallower. Ours play with all four open.

![Level of two SKRAM in a hall with four open vents and with two of them closed](https://sdwa5.org/docs/dsp/speakers/skram-vents.svg)

0 dB is the mean from 40 to 125 Hz with all four open. Each curve is the mean of three mics, 5 and 10 m away, smoothed
over a third of an octave, and includes the filters of our system. The hall sessions show
[each mic alone](https://sdwa5.org/docs/dsp/hall-sessions.html#param-skram-tuning).

## Measurements

One cabinet, measured indoors on 2026-09-29 with the mic about 1 m in front of it and played full range, stays within
about 2 dB of flat from 40 to 125 Hz and is 3 dB down at 31.5 Hz. One mic position in a room can move a band below
300 Hz by several dB.

![Level of the SKRAM, the Achenbach 18 and the Flexy at 1 m](https://sdwa5.org/docs/dsp/speakers/skram-level.svg)

0 dB is each curve's own mean from 40 to 125 Hz. The measurements page lists
[the numbers](https://sdwa5.org/docs/dsp/measurements.html#s2-subs).

On 2026-12-17 a SKRAM and a Flexy played one after the other on the same spot in a hall, with the same signal and
without a low-pass. On average the SKRAM was about 4 dB quieter from 40 to 125 Hz, and it was 8 dB louder at 31.5 Hz.

![Level of a SKRAM and a Flexy on the same spot in a hall](https://sdwa5.org/docs/dsp/speakers/skram-hall.svg)

0 dB is the Flexy's mean from 40 to 125 Hz. Each curve is the mean of three mics on the floor, 2 and 4 m away. The
hall sessions show [each mic alone](https://sdwa5.org/docs/dsp/hall-sessions.html#skram).

On 2026-12-18 both of ours played in our stack in the same hall, with two Flexy and two tops. Each pair played alone,
through [its filters](#filters) and at the level it has in our system. From 40 to 125 Hz both pairs of subs were about
equally loud on average, and at 31.5 Hz the SKRAM were about 20 dB louder.

![Level of two SKRAM, two Flexy and two tops of our stack in a hall](https://sdwa5.org/docs/dsp/speakers/skram-stack.svg)

0 dB is the mean of the tops from 1 to 4 kHz at each mic. Each curve is the mean of three mics on stands, 5 and 10 m
away, smoothed over a third of an octave. The hall sessions show
[each mic alone](https://sdwa5.org/docs/dsp/hall-sessions.html#set-skram-both-wiz).

On 2026-12-19 both played at the event Krampustek, with twelve Flexy, two tops and the same filters. Up to 35 Hz the two
SKRAM were louder than the twelve Flexy, and from 40 to 125 Hz about 10 dB quieter.

![Level of two SKRAM, twelve Flexy and two tops at Krampustek](https://sdwa5.org/docs/dsp/speakers/skram-krampustek.svg)

This graph is made like the one above, with the mics 5 and 9 m away. The tops stood side by side in the hall and about
3 m apart at Krampustek, which alone lifts both kinds of subs by about 2.5 dB here. The Krampustek sessions show
[each group against the hall](https://sdwa5.org/docs/dsp/krampustek-sessions.html#sub-groups).

## Filters

The SKRAM gets these filters in our system. The curves show the processing alone, without the cabinet.

![Filters of the SKRAM, the Flexy and the tops](https://sdwa5.org/docs/dsp/speakers/skram-filters.svg)

[Settings](https://sdwa5.org/docs/dsp/stack.html#stages) lists every value.

## Licence

The design, its plans and its CAD are Josh Ricci's, and the pictures are drawn from them. Text and graphs are SdWa5's
own, published under CC BY-SA 4.0 like the rest of this repository's data.
