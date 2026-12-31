# Speaker enclosure types

![Thirteen speaker enclosures cut open, from the sealed box to the Paraflex](enclosure-types.webp)

These examples compare how enclosures load a bass driver. The same cabinet can also be described by its
coverage, the number of frequency bands it reproduces and the placement of its drivers.

A cone moves air on both of its sides, and the enclosure decides what becomes of the sound from its back. The dashed
lines show the ways of the sound. Horns and long lines are blue, and ports are green. A chamber behind the cone is
orange, and a chamber or a short line in front of it is violet.

| Type | Good at | In return |
|---|---|---|
| [Sealed box](#sealed-box) | Small, follows quick notes well | Nothing adds output at the lowest notes |
| [Bass reflex](#bass-reflex) | Deep bass from a simple box | Falls steeply below its tuning |
| [Passive radiator](#passive-radiator) | Bass reflex without port noise | A second cone to buy, falls even more steeply below its tuning |
| [Bandpass](#bandpass) | Loud in its band, protects its driver | Plays about two octaves only |
| [Sixth-order bandpass](#sixth-order-bandpass) | A wider band than the simple bandpass | Two ports to tune, and both have to be large |
| [Straight horn](#straight-horn) | Loud for its power | Too large for deep bass |
| [Horn hybrid](#horn-hybrid) | Loud for its power, and deeper than its horn alone | Large, falls steeply below its tuning |
| [Folded horn](#folded-horn) | Loud for its power, also in the bass | Deep notes need a very large mouth |
| [Folded horn hybrid](#folded-horn-hybrid) | Loud for its power, and deeper than its horn alone | Many panels, falls steeply below its tuning |
| [W-bin](#w-bin) | Loud up to the low mids | Colours the midrange |
| [Scoop](#scoop) | The bass of Reggae sound systems since the 1960s | A dip where cone and horn cancel |
| [Tapped horn](#tapped-horn) | Loud and deep for its size | Cancels at some notes above its band |
| [Paraflex](#paraflex) | Loud and deep, because both sides of the cone play | Plays about two octaves only |

The cuts are our own examples for one 18″ driver. They show how a type works and are not building plans.

## What they reach

![Loudest level of six boxes of each type from 12 to 200 Hz, and the size of one](enclosure-ranges.svg)

The areas show how loud six boxes side by side get at every note. The range beside each name is the one over 130 dB at
1 m, which is 110 dB at 10 m, and "up" means beyond the end of the graph. A range ends at the first gap, where the front
and the back of the cone cancel each other. A box is crossed over below its gap, so what it plays above is drawn pale.

The levels are [calculated from the cuts](#how-the-levels-are-calculated) and not measured. The boxes are our examples
and differ in [volume and tuning](#how-the-levels-are-calculated). The table names the other assumptions, and where two
of the types start when one of them changes:

| Assumption | Value | Sealed box | Bass reflex |
|---|---|---|---|
| **All graphs** | Six boxes side by side on the ground, an 18″ driver with 1800 W and 14 mm of travel in each, 34 m/s in the port, 130 dB | 35 Hz | 27 Hz |
| Boxes | Two side by side | 73 Hz | 31 Hz |
| Boxes | Twelve side by side | 25 Hz | 24 Hz |
| Driver | 900 W and 9 mm of travel | 44 Hz | 28 Hz |
| Air in the port | 17 m/s | 35 Hz | 27 Hz |
| Level that counts as loud | 127 dB | 30 Hz | 26 Hz |

One box of these two types stays below 130 dB at every note.

Where a box with a port starts is its builder's choice, because the port sets the tuning. The orange lines show the same
boxes with three quarters of the port closed. They reach deeper and lose level above that. The SKRAM in the table below
has four vents for this.

The graph of each type below shows the same level, with the range over 130 dB shaded. The grey line in it is the bass
reflex box for comparison.

These are the ranges of real boxes, as their makers or plans state them. The SKRAM holds a 21″ driver, the others an
18″ one.

| Type | Box | Range |
|---|---|---|
| Bass reflex | [JBL SRX818S](https://jblpro.com/en-US/products/srx818s) | 45 to 150 Hz within 3 dB, 28 to 150 Hz within 10 dB |
| Bandpass | [TW Audio B18](https://twaudio.de/wp-content/-pdf_files/TW-AUDiO_B18_Datasheet_EN_V1.0.pdf) | 32 to 160 Hz |
| Folded horn | [Martin Audio WSX](https://www.manualsdir.com/manuals/123459/martin-audio-wsx.html) | 35 to 150 Hz within 3 dB, from 28 Hz within 10 dB |
| Folded horn hybrid | [SKRAM](../../published/skram/README.md#tuning) | Tuned to 29.5, 25.5, 20.5 or 14.5 Hz with four, three, two or one open vents |
| Tapped horn | [Danley TH118](https://www.danleysoundlabs.com/wp-content/uploads/2022/10/TH118-Spec-Sheet-v.202209231214.pdf) | 37 to 213 Hz within 3 dB, 29 to 300 Hz within 10 dB |

Makers count one box, from its own average level and not from 130 dB. A horn that is very loud higher up therefore
starts at a higher note in such a table than in the graphs. Counted like that, within 10 dB of the average from 40 to
120 Hz, our bass reflex box starts at 25 Hz and our tapped horn at 30 Hz. Our folded horn starts at 40 Hz, because it is
only 1.1 m long and that of the WSX 2.1 m.

## Sealed box

![Sealed box from the side, with one closed chamber](sealed.svg)
![Sealed box cut open, only the front of the cone plays](sealed-cutaway.webp)

The chamber behind the cone is closed, so only the front of the cone plays. The air in the chamber acts as a spring that
holds the cone. Below the resonance the level falls by 12 dB per octave, half as steeply as with a port.

![Loudest level of the sealed box, over 130 dB from 35 Hz up](sealed-range.svg)

## Bass reflex

![Bass reflex box from the side, with chamber, port and cone](bass-reflex.svg)
![Bass reflex box cut open, the port runs along the top](bass-reflex-cutaway.webp)

The front of the cone plays straight out of the box. The sound from its back leaves through the port, which is tuned
together with the air in the chamber and adds output at the lowest notes. Below that tuning the level falls by 24 dB per
octave and the port no longer holds the cone, so the box needs
[a high-pass filter](https://sdwa5.org/docs/sound-reinforcement/14-loudspeakers.html#how-loudspeakers-fail). Our
[Achenbach 18″](../../published/achenbach-18/README.md) and
[Eighteen Sound 15″ top](../../published/eighteensound-2way-15/README.md) are of this type.

![Loudest level of the bass reflex box, over 130 dB from 27 Hz up](bass-reflex-range.svg)

## Passive radiator

![Passive radiator from the side, with a driver above a cone that has no motor](passive-radiator.svg)
![Passive radiator cut open, both cones look out of the front](passive-radiator-cutaway.webp)

A second cone without a motor takes the place of the port. The air in the chamber moves it, and its weight sets the
tuning, so the box plays nearly like a bass reflex box. It makes no port noise and also works in boxes that have no
room for a long port. Portable Bluetooth speakers often have one, because a box without an opening keeps out water and
dust. The second cone has to move further than the driver, so at the lowest notes it reaches its limit first. Below its
tuning the level falls even more steeply.

![Loudest level of the passive radiator box, over 130 dB from 30 Hz up](passive-radiator-range.svg)

## Bandpass

![Bandpass box from the side, with the driver between two chambers](bandpass.svg)
![Bandpass box cut open, the port leads out of the front chamber](bandpass-cutaway.webp)

The driver sits inside the box, on a wall between two chambers. The rear one is closed, and all of the sound leaves
through the port of the front one. The box is loud over about two octaves and falls off on both sides of that band. Its
port has to be large to stay quiet, and the box delays the bass more than a bass reflex box does.

![Loudest level of the bandpass box, over 130 dB from 28 to 130 Hz](bandpass-range.svg)

## Sixth-order bandpass

![Sixth-order bandpass from the side, each of its two chambers has a port](bandpass-sixth-order.svg)
![Sixth-order bandpass cut open, one port runs along the bottom and one along the top](bandpass-sixth-order-cutaway.webp)

The rear chamber has a port, too, which is tuned lower than that of the front chamber. The box plays from the lower
tuning to above the upper one, so it covers a wider band than a simple bandpass, which builders call fourth order.
Below the lower tuning nothing holds the cone, so it needs a high-pass filter.

![Loudest level of the sixth-order bandpass, over 130 dB from 27 to 170 Hz](bandpass-sixth-order-range.svg)

## Straight horn

![Straight horn from the side, widening from the cone to the front](straight-horn.svg)
![Straight horn cut open, the chamber behind the cone reaches around the horn](straight-horn-cutaway.webp)

The cone plays into a horn, a duct that widens towards its mouth. The horn couples the cone to the air, so more of the
amplifier's power becomes sound. How deep it reaches depends on the mouth, whose edge should be about one wavelength
long in free air. The mouth in this cut is large enough from about 125 Hz. The woofers of our
[2×12″ top](../../published/self-built-top-2x12/README.md) play into straight horns.

![Loudest level of the straight horn, over 130 dB from 33 Hz up](straight-horn-range.svg)

## Horn hybrid

![Horn hybrid from the side, a straight horn with a port above it](horn-hybrid.svg)
![Horn hybrid cut open, the port leads from the chamber behind the cone to the front](horn-hybrid-cutaway.webp)

This is the straight horn with a port in the chamber behind the cone. The port adds output below the range of the horn,
in the same way as in a bass reflex box, and the horn gives up a little of its height for it. The woofers of the
[Community RS660](../../standalone/community-rs660/README.md) are of this type, with the port between their two horns.

![Loudest level of the horn hybrid, over 130 dB from 27 Hz up](horn-hybrid-range.svg)

## Folded horn

![Folded horn from the side, with a closed chamber](folded-horn.svg)
![Folded horn cut open, the chamber behind the cone is closed](folded-horn-cutaway.webp)

A horn for bass is too long to build straight, so its way is folded inside the box. The edge of a mouth for 40 Hz
would be 8.6 m long in free air. One box has only a part of that, and several side by side act as one larger mouth. A
longer horn reaches deeper. The one in this cut is 1.1 m long, and the WSX of the table above folds 2.1 m into 570 l.
The chamber behind the cone is closed, and the level falls steeply below the range of the horn. MrFlexySMP drew
[two versions of the Flexy](../sources.md#the-flexy-and-its-two-versions-without-ports) of this type.

![Loudest level of the folded horn, over 130 dB from 31 Hz up](folded-horn-range.svg)

## Folded horn hybrid

![Folded horn hybrid from the side, with the horn below and a port at the top](folded-horn-hybrid.svg)
![Folded horn hybrid cut open, the horn runs down the back wall and out at the bottom](folded-horn-hybrid-cutaway.webp)

This is the same horn with a port in the chamber behind the cone. The port adds output below the range of the horn, in
the same way as in a bass reflex box. [Flexy](../../published/flexy-folded-horn-hybrid/README.md),
[SKRAM](../../published/skram/README.md) and [Fighter horn](../../standalone/tha-fighter-horn-15/README.md) are of this
type. The SKRAM has four vents, and closing some of them [tunes it lower](../../published/skram/README.md#tuning), from
29.5 down to 14.5 Hz.

![Loudest level of the folded horn hybrid, over 130 dB from 28 Hz up](folded-horn-hybrid-range.svg)

## W-bin

![W-bin from above, with two horns around the chamber](w-bin.svg)
![W-bin cut open from above, a port leads out between the two horns](w-bin-cutaway.webp)

This cut is seen from above. The cone faces the back wall, where the horn splits and leads around the chamber to both
sides of the front. The chamber has a port, so a W-bin is a hybrid, too. The plan that D. B. Keele drew for JBL in 1977
gives 55 to 400 Hz for one box with an 18″ driver on the ground. Within 3 dB of its average, our example starts at 58
Hz. The plan names a colouration of the midrange in every W-bin and recommends a crossover at 300 Hz or lower.

![Loudest level of the W-bin, over 130 dB from 30 Hz up](w-bin-range.svg)

## Scoop

![Scoop from the side, the front of the cone plays out and its back into the horn](scoop.svg)
![Scoop cut open, the horn leads up, down the back wall and out at the bottom](scoop-cutaway.webp)

The front of the cone plays straight out of the box, and its back plays into a folded horn. Where the two arrive in
opposite phase they cancel. Rog Mogale, who drew the
[Super Scooper](https://www.speakerplans.com/index.php?id=18superscooper) for one 18″ driver,
[names a dip of 3 to 6 dB](https://www.speakerplans.com/index.php?id=faq12) in most scoops, around 70 to 90 Hz with 15″
and 18″ drivers. Our example has its gap at about 135 Hz. His plan asks for a high-pass filter at about 30 Hz, because
the horn no longer holds the cone below that.

![Loudest level of the scoop, over 130 dB from 29 to 105 Hz](scoop-range.svg)

## Tapped horn

![Tapped horn from the side, with the driver between the two parts of the horn](tapped-horn.svg)
![Tapped horn cut open, both ways of the sound end at the same mouth](tapped-horn-cutaway.webp)

Both sides of the cone play into the same horn, one near its narrow end and the other near its mouth. Over two to
three octaves the two add up, which makes the box loud for its size. Above that band they cancel at some notes, so a
tapped horn needs a steep low-pass filter and serves as a subwoofer only. The horn in this cut is 2.5 m long. Tom Danley
developed the design. The [Cubo](https://freespeakerplans.com/plans?view=article&id=44:cubo15&catid=14) is a free plan
for such a box, which its author calls a hybrid.

![Loudest level of the tapped horn, over 130 dB from 29 to 165 Hz](tapped-horn-range.svg)

## Paraflex

![Paraflex from the side, with a short line in front of the cone and a long one behind it](paraflex.svg)
![Paraflex cut open, both lines end in the same mouth](paraflex-cutaway.webp)

Each side of the cone plays into a line of its own. A line is a pipe with one closed end, and it is loudest where it is
a quarter of a wave long. The long line gives the lowest notes and the short one the higher ones, and shortly before the
mouth the two join. Above their band they cancel at some notes, so a Paraflex needs a steep low-pass filter.
M. Morgan J., D. Morgan and J. Vansickle developed the design, and
[a thesis at Graz University of Technology](https://download.spsc.tugraz.at/thesis/BA_Hovorka.pdf) explains it. A single
line of this kind behind the cone is a transmission line, which is known from hi-fi and studio speakers.

![Loudest level of the Paraflex, over 130 dB from 28 to 125 Hz](paraflex-range.svg)

## How the levels are calculated

[`response.py`](../../tools/enclosures/response.py) turns the air of a cut into springs, weights and short pipes, which
are as wide as the drawing is along the way of the sound. The table shows the air it counts with, without the wood and
without the 7 l of the driver. The hertz are what a port, or the second cone of the passive radiator, tunes its chamber
to:

| Type | Box from outside | Chamber behind the cone | Chamber in front of it, horn or lines |
|---|---|---|---|
| Sealed box | 176 l | 141 l | – |
| Bass reflex | 233 l | 172 l, 35 Hz | – |
| Passive radiator | 231 l | 192 l, 35 Hz | – |
| Bandpass | 312 l | 105 l | 130 l, 48 Hz |
| Sixth-order bandpass | 290 l | 127 l, 36 Hz | 77 l, 77 Hz |
| Straight horn | 454 l | 205 l | 174 l |
| Horn hybrid | 454 l | 209 l, 35 Hz | 165 l |
| Folded horn | 403 l | 142 l | 183 l |
| Folded horn hybrid | 403 l | 131 l, 35 Hz | 183 l |
| W-bin | 540 l | 135 l, 40 Hz | 286 l |
| Scoop | 515 l | – | 409 l |
| Tapped horn | 426 l | – | 340 l |
| Paraflex | 476 l | – | 400 l |

Every box holds an
[Eighteen Sound 18NLW9601](https://www.eighteensound.it/en/products/lf-driver/18-0/8/18NLW9601) and plays into
[half space](https://sdwa5.org/docs/sound-reinforcement/06-sound-outdoors.html#half-quarter-and-eighth-space). The
level is that in front of the row, counted back to a distance of 1 m. At every note the voltage rises until one of these
is reached:

- The cone moves 14 mm to each side, the limit in its data sheet. A passive cone may move twice as far.
- The driver gets the 1800 W of its data sheet.
- The air in a port moves at 34 m/s, a tenth of the speed of sound. Faster air gets noisy and loses level.

The six boxes feel each other. Twice as many play about 6 dB louder, but efficient horns gain less at their best notes,
because they already turn much of the power into sound. At 80 Hz six of our folded horns are 12 dB louder than one, and
six sealed boxes 15 dB.

A gap begins where the level falls by 6 dB within a quarter of an octave. The front and the back of the cone play in
opposite phase there. This ends the ranges of the scoop, the tapped horn and the Paraflex. The sixth-order bandpass has
a gap from 190 Hz, where it is already below 130 dB. Within their ranges the other types fall by less than 4 dB.

Over hours a box stays quieter, because
[its coil gets hot](https://sdwa5.org/docs/sound-reinforcement/14-loudspeakers.html#how-loudspeakers-fail).

We checked the method with two of our own boxes:

- The tuning of our SKRAM comes out at 31, 28, 23 and 17 Hz with four, three, two and one open vents. Its plans give
  29.5, 25.5, 20.5 and 14.5 Hz.
- The difference between our Flexy and our SKRAM agrees with
  [the one we measured in the hall](https://sdwa5.org/docs/dsp/measurements.html#s2-subs) to about 3 dB from 31.5 to
  200 Hz, and to 5 dB at the worst note. The graphs end there, because calculation and measurement differ more above it.

A built box can differ more, because its wood, its braces and its driver count, too.

## The theory

The handbook shows how large a horn has to be for a note and names the sources of this page:
[Enclosures and bass](https://sdwa5.org/docs/sound-reinforcement/14-loudspeakers.html#enclosures-and-bass).
