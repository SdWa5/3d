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

### Driver sensitivity

Each row describes one driver. Power is the maker's nominal or AES rating. The frequency range describes
the driver's response, not the recommended crossover. Sensitivity is the maker's rating at 2.83 V and 1 m.
Loudspeaker Database lists 1 W at 1 m in an infinite baffle. Different test conditions can give different numbers.

| Driver | Rated power | Frequency range | Impedance | Sensitivity | Other source |
|---|---|---|---|---|---|
| 12NMB1000 | 600 W AES | 60–3000 Hz | 8 Ω | 102 dB | [98.3 dB, Loudspeaker Database](https://loudspeakerdatabase.com/18Sound/12NMB1000) |
| D4400Ti-Nd | 200 W nominal | 1300–19,000 Hz | 8 Ω | 110 dB | [110 dB, Nonsolospeakers](https://www.nonsolospeakers.com/compression-drivers-horns/20353-prv-audio-d4400ti-nd-compression-driver.html) |
| D280Ti-B | 80 W nominal | 1300–20,000 Hz | 8 Ω | 109 dB | [109 dB, Parts Express](https://www.parts-express.com/PRV-Audio-D280Ti-B-1-Titanium-Horn-Driver-8-Ohm-2-3-Bolt-294-2828) |

For both compression drivers PRV gives the range at −10 dB. PRV also labels the **program** ratings
400 W and 160 W respectively as RMS. The table uses the lower nominal ratings per driver.

The shops quote the PRV ratings at 2.83 V. These are catalogue checks. The output of two HF drivers on our
printed horns relative to the mid horn depends on frequency, angle and how the waves add.

## Crossover

The LF way has an amplifier channel of its own. A passive third-order Butterworth crossover at 6.5 kHz splits a second
channel between MF and HF. These are the values of its design. The built board has not been compared with them.

| Branch | Parts, from the input to the driver |
|--------|-------------------------------------|
| MF, low-pass for 8 Ω | 0.29 mH in series, 4.08 µF across, 0.10 mH in series |
| HF, high-pass for 4 Ω, with both drivers in parallel | 4.08 µF in series, 0.07 mH across, 12.24 µF in series |

![Circuit diagram of the crossover](circuit.svg)

![Voltage that the crossover leaves for the MF driver and for the HF drivers](crossover.svg)

The curves are calculated from these parts. They show the voltage at the drivers, not how loud they play. The lower
graph is the upper one from 2 kHz up.

The HF drivers are connected with reversed polarity. The cabinet has two NL4 sockets.

## Measurements

The measured curves use the earlier crossover, which attenuated HF by 5 dB. The dashed estimates model the
new design. The component values come from the filter design. The recordings supply the starting level.

### Comparison with both originals

On 2026-12-17 it played in a hall on the same spot as two factory M2122 and through the same filters, still without
its printed HF horns. Up to 2.5 kHz every third-octave band was within about 2 dB of the factory tops, and from 3.15 to
16 kHz it was 2 to 7 dB lower.

![Level of the SdWa5 2×12″ top and two factory tops on the same spot in a hall](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-hall.svg)

Grey shows the two originals. Solid green shows the earlier board without HF horns. Dashed green predicts the new
board without horns. Dashed orange adds the room level difference measured with and without horns on 18 December
to the green prediction at each frequency. It stops at 16 kHz, the last third-octave centre covered by both sets.

This assumes the horn effect carries over between mic positions. Both estimates add mid and treble as powers,
so they cannot predict phase cancellation. Shading varies HF output relative to MF by ±5 dB at equal voltage.
It does not cover the change of position. At 10 kHz the estimates fall 3.0 dB and 1.8 dB below the mean of
the two originals respectively. A repeat with the rebuilt board in the same position would test both estimates.

Another crossover frequency or an L-pad would hardly come closer. This was calculated for frequencies from 3 to
12 kHz and for up to 10 dB of attenuation on MF or HF. From 3.15 to 16 kHz the design with its horns follows the mean
of the originals with a standard deviation of 0.6 to 0.7 dB, the best combination with 0.5 dB. The two originals
differ by 1.0 dB from each other. For the same level this channel needs 1.4 to 2.4 dB more gain.

0 dB is the mean of the first factory top from 250 Hz to 2.5 kHz. Each curve is the mean of three mics on the floor,
2 and 4 m away. The hall sessions show [each mic alone](https://sdwa5.org/docs/dsp/hall-sessions.html#tecnare-full) and
[each way of this top](https://sdwa5.org/docs/dsp/hall-sessions.html#tecnare-3), which they call Tecnare 3.

### With and without the printed HF horns

On 2026-12-18 it played alone on the floor beside our stack, with its printed HF horns and a few minutes later without
them. The three mics stood 1.6 m high and 4 to 10 m away, so these curves do not compare with the ones above. The horns
changed the level in the room by 2 dB at most.

![Level of the SdWa5 2×12″ top in a hall with and without its printed HF horns](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-horns.svg)

Green shows the top with horns and grey without them. Solid lines show measurements and dashed lines show the
new crossover estimate for each take. The lower plots span 2 to 20 kHz around the passive 6.5 kHz crossover.

0 dB is the mean from 250 Hz to 2.5 kHz with the horns. Each curve is the mean of the three mics.

The horns change the direct sound more, which arrives before the reflections of the walls. Seen from above, two mics
stood 7° and 13° beside the axis of the top. There the horns add 2 to 4.5 dB from 8 to 13 kHz. At the third mic, 23° to
the side, they add 2.4 dB at most.

![What the printed HF horns change in the direct sound of the SdWa5 2×12″ top](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-horns-direct.svg)

Direct sound means the first 3 ms, which still hold the reflection of the floor. So short a piece says little about
low notes, and the curves begin at 1 kHz. The lower graph starts at 2 kHz.

### Centre top at Krampustek

On 2026-12-19 it stood as the centre top at the event Krampustek. Its channel for MF and HF stayed silent there, so only
the LF way was measured, and the centre was muted for the event. From 160 Hz to 1.6 kHz it stayed within 2.5 dB of a
factory top.

![Level of the SdWa5 2×12″ top as the centre and of one factory top at Krampustek](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-krampustek.svg)

The upper panel compares the centre with one original playing both ways at Krampustek.
The lower panel shows separate LF and HF measurements from the hall on 17 December. Blue shows LF and orange
shows the whole horn way (MF and HF). Solid lines show the first original and dashed lines the second.
All four share the reference of the first hall graph. Compare levels within each panel.

In the upper panel, 0 dB is each curve's own mean from 250 Hz to 1.6 kHz, because the centre was about 10 dB louder, probably by the gain
of its amplifier. Each curve is the mean of three mics, 5 and 9 m away, smoothed over a third of an octave. The
Krampustek sessions show [each mic alone](https://sdwa5.org/docs/dsp/krampustek-sessions.html#centre-top).

## Filters

Our tops get these filters, one for the LF way and one for MF and HF together. The curves show the processing alone,
without the cabinet. The detail spans about one octave either side of the active 2.51 kHz crossover.

![Filters of the tops and the subs](https://sdwa5.org/docs/dsp/speakers/self-built-top-2x12-filters.svg)

[Settings](https://sdwa5.org/docs/dsp/stack.html#stages) lists every value.

## Files

- [`self-built-top-2x12.glb`](self-built-top-2x12.glb) is the 3D model, generated from the numbers above.
- [`self-built-top-2x12.yaml`](../../specs/speakers/sdwa5/self-built-top-2x12.yaml) is its spec, with every dimension
  and where it comes from.

## Licence

The design is SdWa5's own. The model is published under CC BY-SA 4.0.
