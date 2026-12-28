# Speaker enclosure types

![Twelve speaker enclosures cut open, from the sealed box to the Paraflex](enclosure-types.webp)

A cone moves air on both of its sides, and the enclosure decides what becomes of the sound from its back. The dashed
lines show the ways of the sound. Horns and long lines are blue, and ports are green. A chamber behind the cone is
orange, and a chamber or a short line in front of it is violet.

| Type | Good at | In return |
|---|---|---|
| [Sealed box](#sealed-box) | Small, follows quick notes well | Nothing adds output at the lowest notes |
| [Bass reflex](#bass-reflex) | Deep bass from a simple box | Falls steeply below its tuning |
| [Passive radiator](#passive-radiator) | Bass reflex without port noise | A second cone to buy, falls even more steeply below its tuning |
| [Bandpass](#bandpass) | Loud in its band, protects its driver | Plays one to two octaves only |
| [Sixth-order bandpass](#sixth-order-bandpass) | A wider band than the simple bandpass | Two ports to tune, and both have to be large |
| [Straight horn](#straight-horn) | Loud for its power | Too large for deep bass |
| [Folded horn](#folded-horn) | Loud for its power, also in the bass | Deep notes need a very large mouth |
| [Folded horn hybrid](#folded-horn-hybrid) | Loud for its power, and deeper than its horn alone | Many panels, falls steeply below its tuning |
| [W-bin](#w-bin) | Loud up to the low mids | Colours the midrange |
| [Scoop](#scoop) | The bass of Reggae sound systems since the 1960s | A dip where cone and horn cancel |
| [Tapped horn](#tapped-horn) | Loud for its size | Plays one to two octaves only |
| [Paraflex](#paraflex) | Loud and deep, because both sides of the cone play | Plays about two octaves only |

The cuts are our own examples for one 18″ driver. They show how a type works and are not building plans.

## What they reach

![Range, mean level and size of the twelve examples, as bars](enclosure-ranges.svg)

A bar shows how far down and up from its loudest note a box plays before its level has fallen by 10 dB. The level beside
it is the mean over this range. All examples hold the same driver and get the same voltage, so their levels compare, but
the boxes differ in size. The graph of each type below shows its level with this range shaded. The grey line in it is
the bass reflex box for comparison. All of this is [calculated from the cuts](#how-the-ranges-are-calculated) and not
measured.

## Sealed box

![Sealed box from the side, with one closed chamber](sealed.svg)
![Sealed box cut open, only the front of the cone plays](sealed-cutaway.webp)

The chamber behind the cone is closed, so only the front of the cone plays. The air in the chamber acts as a spring that
holds the cone. Below the resonance the level falls by 12 dB per octave, half as steeply as with a port.

![Level of the sealed box, which plays from 43 to over 300 Hz](sealed-range.svg)

## Bass reflex

![Bass reflex box from the side, with chamber, port and cone](bass-reflex.svg)
![Bass reflex box cut open, the port runs along the top](bass-reflex-cutaway.webp)

The front of the cone plays straight out of the box. The sound from its back leaves through the port, which is tuned
together with the air in the chamber and adds output at the lowest notes. Below that tuning the level falls by 24 dB per
octave and the port no longer holds the cone, so the box needs
[a high-pass filter](https://sdwa5.org/docs/sound-reinforcement/14-loudspeakers.html#how-loudspeakers-fail). Our
[Achenbach 18″](../../published/achenbach-18/README.md) and
[Eighteen Sound 15″ top](../../published/eighteensound-2way-15/README.md) are of this type.

![Level of the bass reflex box, which plays from 27 to over 300 Hz](bass-reflex-range.svg)

## Passive radiator

![Passive radiator from the side, with a driver above a cone that has no motor](passive-radiator.svg)
![Passive radiator cut open, both cones look out of the front](passive-radiator-cutaway.webp)

A second cone without a motor takes the place of the port. The air in the chamber moves it, and its weight sets the
tuning, so the box plays nearly like a bass reflex box. It makes no port noise and also works in boxes that have no
room for a long port. Below its tuning the level falls even more steeply.

![Level of the passive radiator box, which plays from 29 to over 300 Hz](passive-radiator-range.svg)

## Bandpass

![Bandpass box from the side, with the driver between two chambers](bandpass.svg)
![Bandpass box cut open, the port leads out of the front chamber](bandpass-cutaway.webp)

The driver sits inside the box, on a wall between two chambers. The rear one is closed, and all of the sound leaves
through the port of the front one. The box is loud over one to two octaves and falls off on both sides of that band. Its
port has to be large to stay quiet, and the box delays the bass more than a bass reflex box does.

![Level of the bandpass box, which plays from 31 to 71 Hz](bandpass-range.svg)

## Sixth-order bandpass

![Sixth-order bandpass from the side, each of its two chambers has a port](bandpass-sixth-order.svg)
![Sixth-order bandpass cut open, one port runs along the bottom and one along the top](bandpass-sixth-order-cutaway.webp)

The rear chamber has a port, too, which is tuned lower than that of the front chamber. The box plays from the lower
tuning to a little above the upper one, so it covers a wider band than a simple bandpass, which builders call fourth
order. Below the lower tuning nothing holds the cone, so it needs a high-pass filter.

![Level of the sixth-order bandpass, which plays from 31 to 110 Hz](bandpass-sixth-order-range.svg)

## Straight horn

![Straight horn from the side, widening from the cone to the front](straight-horn.svg)
![Straight horn cut open, the chamber behind the cone reaches around the horn](straight-horn-cutaway.webp)

The cone plays into a horn, a duct that widens towards its mouth. The horn couples the cone to the air, so more of the
amplifier's power becomes sound. How deep it reaches depends on the mouth, whose edge should be about one wavelength
long in free air. The mouth in this cut is large enough from about 125 Hz. The woofers of our
[2×12″ top](../../published/self-built-top-2x12/README.md) and of the
[Community RS660](../../standalone/community-rs660/README.md) play into straight horns, and the RS660 also has ports.

![Level of the straight horn, which plays from 74 to over 300 Hz](straight-horn-range.svg)

## Folded horn

![Folded horn from the side, with a closed chamber](folded-horn.svg)
![Folded horn cut open, the chamber behind the cone is closed](folded-horn-cutaway.webp)

A horn for bass is too long to build straight, so its way is folded inside the box. The edge of a mouth for 40 Hz
would be 8.6 m long in free air. One box has only a part of that, and several side by side act as one larger mouth. The
chamber behind the cone is closed, and the level falls steeply below the range of the horn. MrFlexySMP drew
[two versions of the Flexy](../sources.md#the-flexy-and-its-two-versions-without-ports) of this type.

![Level of the folded horn, which plays from 54 to over 300 Hz](folded-horn-range.svg)

## Folded horn hybrid

![Folded horn hybrid from the side, with the horn below and a port at the top](folded-horn-hybrid.svg)
![Folded horn hybrid cut open, the horn runs down the back wall and out at the bottom](folded-horn-hybrid-cutaway.webp)

This is the same horn with a port in the chamber behind the cone. The port adds output below the range of the horn, in
the same way as in a bass reflex box. [Flexy](../../published/flexy-folded-horn-hybrid/README.md),
[SKRAM](../../published/skram/README.md) and [Fighter horn](../../standalone/tha-fighter-horn-15/README.md) are of this
type.

![Level of the folded horn hybrid, which plays from 44 to over 300 Hz](folded-horn-hybrid-range.svg)

## W-bin

![W-bin from above, with two horns around the chamber](w-bin.svg)
![W-bin cut open from above, a port leads out between the two horns](w-bin-cutaway.webp)

This cut is seen from above. The cone faces the back wall, where the horn splits and leads around the chamber to both
sides of the front. The chamber has a port, so a W-bin is a hybrid, too. The plan that D. B. Keele drew for JBL in 1977
gives 55 to 400 Hz for one box with an 18″ driver on the ground. It names a colouration of the midrange in every W-bin
and recommends a crossover at 300 Hz or lower.

![Level of the W-bin, which plays from 40 to over 300 Hz](w-bin-range.svg)

## Scoop

![Scoop from the side, the front of the cone plays out and its back into the horn](scoop.svg)
![Scoop cut open, the horn leads up, down the back wall and out at the bottom](scoop-cutaway.webp)

The front of the cone plays straight out of the box, and its back plays into a folded horn. Where the two arrive in
opposite phase they cancel. Rog Mogale, who drew the
[Super Scooper](https://www.speakerplans.com/index.php?id=18superscooper) for one 18″ driver,
[names a dip of 3 to 6 dB](https://www.speakerplans.com/index.php?id=faq12) in most scoops, around 70 to 90 Hz with 15″
and 18″ drivers. Our example has its hole between about 110 and 160 Hz. His plan asks for a high-pass filter at about
30 Hz, because the horn no longer holds the cone below that.

![Level of the scoop, which plays from 37 to 110 Hz](scoop-range.svg)

## Tapped horn

![Tapped horn from the side, with the driver between the two parts of the horn](tapped-horn.svg)
![Tapped horn cut open, both ways of the sound end at the same mouth](tapped-horn-cutaway.webp)

Both sides of the cone play into the same horn, one near its narrow end and the other near its mouth. Over one to two
octaves the two add up, which makes the box loud for its size. Above that band they cancel at some notes, so a tapped
horn needs a steep low-pass filter and serves as a subwoofer only. Tom Danley developed the design. The
[Cubo](https://freespeakerplans.com/plans?view=article&id=44:cubo15&catid=14) is a free plan for such a box, which its
author calls a hybrid.

![Level of the tapped horn, which plays from 46 to 200 Hz](tapped-horn-range.svg)

## Paraflex

![Paraflex from the side, with a short line in front of the cone and a long one behind it](paraflex.svg)
![Paraflex cut open, both lines end in the same mouth](paraflex-cutaway.webp)

Each side of the cone plays into a line of its own. A line is a pipe with one closed end, and it is loudest where it is
a quarter of a wave long. The long line gives the lowest notes and the short one the higher ones, and shortly before the
mouth the two join. Above their band they cancel at some notes, so a Paraflex needs a steep low-pass filter.
M. Morgan J., D. Morgan and J. Vansickle developed the design, and
[a thesis at Graz University of Technology](https://download.spsc.tugraz.at/thesis/BA_Hovorka.pdf) explains it. A single
line of this kind behind the cone is a transmission line, which is known from hi-fi and studio speakers.

![Level of the Paraflex, which plays from 35 to 125 Hz](paraflex-range.svg)

## How the ranges are calculated

[`response.py`](../../tools/enclosures/response.py) turns the air of a cut into springs, weights and short pipes, which
are as wide as the drawing is along the way of the sound. Every box holds an
[Eighteen Sound 18NLW9601](https://www.eighteensound.it/en/products/lf-driver/18-0/8/18NLW9601), gets 2.83 V and plays
into [half space](https://sdwa5.org/docs/sound-reinforcement/06-sound-outdoors.html#half-quarter-and-eighth-space), and
the level is that at a distance of 1 m. The method ends at about 300 Hz, where half a wave gets as short as the boxes
are wide.

As a check we calculated our Flexy and our SKRAM in the same way. The difference between the two agrees with
[the one we measured in the hall](https://sdwa5.org/docs/dsp/measurements.html#s2-subs) to about 2.5 dB from 31.5 to
160 Hz, and to 5 dB at the worst note. A built box can differ more, because its wood, its braces and its driver count,
too.

## The theory

The handbook shows how large a horn has to be for a note and names the sources of this page:
[Enclosures and bass](https://sdwa5.org/docs/sound-reinforcement/14-loudspeakers.html#enclosures-and-bass).
