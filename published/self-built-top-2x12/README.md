# SdWa5 2×12″ top

![The SdWa5 2×12″ top](preview-closed.png)
![The SdWa5 2×12″ top with a banana for scale](preview-scale.png)

A three-way [horn top](../../docs/enclosures/README.md#straight-horn) with five drivers that SdWa5 designed and built.
It is modelled on the Tecnare M2122 and no copy of it: the front, the crossover, the HF drivers and the sockets are our
own.

| | |
|---|---|
| Build plan | None yet, because nobody has taken the finished cabinet's dimensions |
| 3D model | [Turn it in the browser](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/self-built-top-2x12/self-built-top-2x12.glb) · [GLB](self-built-top-2x12.glb) |
| Credits | Our own design |
| At SdWa5 | [Number and power](https://sdwa5.org/Hardware/) · [Drivers](#drivers) |

The model takes its outer size of 500 × 960 × 520 mm from the M2122, its front is read off photographs to about 10 mm,
and what lies behind the mouths is an estimate.

## Inside

![The SdWa5 2×12″ top cut open, seen from the side](section.svg)
![The SdWa5 2×12″ top cut open in 3D](cutaway.webp)

The dashed lines show the ways of the sound. The horns are blue and the chamber behind the cones is orange. Everything
behind the mouths is an estimate here as well.

## Drivers

| Way | Driver | Horn |
|-----|--------|------|
| LF | 2 × Eighteen Sound 12NMB1000, 12″ ([data sheet](https://www.eighteensound.it/en/products/lf-driver/12-0/8/12NMB1000.pdf)) | Two horns that share a mouth of about 420 × 640 mm |
| MF | 1 × PRV Audio D4400Ti-Nd, 2″ exit, 8 Ω ([data sheet](https://prvaudio.com/wp-content/uploads/2025/09/PRV-Audio-D4400Ti-Nd-Datasheet-1.pdf)) | One horn above them, with a mouth of about 370 × 130 mm |
| HF | 2 × PRV Audio D280Ti-B, 1″ ([data sheet](https://prvaudio.com/wp-content/uploads/2025/08/PRV-Audio-D280Ti-B-Datasheet.pdf)) | Two 3D-printed horns inside the LF horns, 140 × 70 mm at the mouth and 75 mm deep |

## Crossover

The LF way has an amplifier channel of its own. A passive third-order Butterworth crossover at 6.5 kHz splits a second
channel between MF and HF. These are the values of its design. The built board has not been compared with them.

| Branch | Parts, from the input to the driver |
|--------|-------------------------------------|
| MF, low-pass for 8 Ω | 0.29 mH in series, 4.08 µF across, 0.10 mH in series |
| HF, high-pass for 4 Ω, with both drivers in parallel | 4.08 µF in series, 0.07 mH across, 12.24 µF in series |
| HF, L-pad of −5 dB behind the high-pass | 1.75 Ω in series, 5.14 Ω across, both 20 W wirewound |

![Circuit diagram of the crossover](circuit.svg)

![Voltage that the crossover leaves for the MF driver and for the HF drivers](crossover.svg)

The curves are calculated from these parts. They show the voltage at the drivers, not how loud they play.

The HF drivers are connected with reversed polarity. The cabinet has two NL4 sockets.

## Measurements

On 2026-12-17 it played in a hall on the same spot as two factory M2122 and through the same filters, still without
its printed HF horns. Up to 2.5 kHz every third-octave band was within about 2 dB of the factory tops, and from 3.15 to
16 kHz it was 2 to 7 dB lower.

![Level of the SdWa5 2×12″ top and two factory tops on the same spot in a hall](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-hall.svg)

0 dB is the mean of the first factory top from 250 Hz to 2.5 kHz. Each curve is the mean of three mics on the floor,
2 and 4 m away. The hall sessions show [each mic alone](https://sdwa5.org/docs/dsp/hall-sessions.html#tecnare-full) and
[each way of this top](https://sdwa5.org/docs/dsp/hall-sessions.html#tecnare-3), which they call Tecnare 3.

On 2026-12-18 it played alone on the floor beside our stack, with its printed HF horns and a few minutes later without
them. The three mics stood 1.6 m high and 4 to 10 m away, so these curves do not compare with the ones above. The horns
changed the level in the room by 2 dB at most.

![Level of the SdWa5 2×12″ top in a hall with and without its printed HF horns](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-horns.svg)

0 dB is the mean from 250 Hz to 2.5 kHz with the horns. Each curve is the mean of the three mics.

The horns change the direct sound more, which arrives before the reflections of the walls. Seen from above, two mics
stood 7° and 13° beside the axis of the top. There the horns add 2 to 4.5 dB from 8 to 13 kHz. At the third mic, 23° to
the side, they add 2.4 dB at most.

![What the printed HF horns change in the direct sound of the SdWa5 2×12″ top](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-horns-direct.svg)

Direct sound means the first 3 ms, which still hold the reflection of the floor.

On 2026-12-19 it stood as the centre top at the event Krampustek. Its channel for MF and HF stayed silent there, so only
the LF way was measured, and the centre was muted for the event. From 160 Hz to 1.6 kHz it stayed within 2.5 dB of a
factory top.

![Level of the SdWa5 2×12″ top as the centre and of one factory top at Krampustek](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-krampustek.svg)

0 dB is each curve's own mean from 250 Hz to 1.6 kHz, because the centre was about 10 dB louder, probably by the gain
of its amplifier. Each curve is the mean of three mics, 5 and 9 m away, smoothed over a third of an octave. The
Krampustek sessions show [each mic alone](https://sdwa5.org/docs/dsp/krampustek-sessions.html#centre-top).

## Filters

Our tops get these filters, one for the LF way and one for MF and HF together. The curves show the processing alone,
without the cabinet.

![Filters of the tops and the subs](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-filters.svg)

[Settings](https://sdwa5.org/docs/dsp/stack.html#stages) lists every value.

## Files

- [`self-built-top-2x12.glb`](self-built-top-2x12.glb) is the 3D model, generated from the numbers above.
- [`self-built-top-2x12.yaml`](../../specs/speakers/sdwa5/self-built-top-2x12.yaml) is its spec, with every dimension
  and where it comes from.

## Licence

The design is SdWa5's own. The model is published under CC BY-SA 4.0.
