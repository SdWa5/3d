# Speaker enclosure types

![Nine speaker enclosures cut open, from the sealed box to the tapped horn](enclosure-types.webp)

A cone moves air on both of its sides, and the enclosure decides what becomes of the sound from its back. The dashed
lines show the ways of the sound. Horns are blue and ports are green. A chamber behind the cone is orange, and one in
front of it is violet.

| Type | Good at | In return |
|---|---|---|
| [Sealed box](#sealed-box) | Small, follows quick notes well | Nothing adds output at the lowest notes |
| [Bass reflex](#bass-reflex) | Deep bass from a simple box | Falls steeply below its tuning |
| [Bandpass](#bandpass) | Loud in its band, protects its driver | Plays one to two octaves only |
| [Straight horn](#straight-horn) | Loud for its power | Too large for deep bass |
| [Folded horn](#folded-horn) | Loud for its power, also in the bass | Deep notes need a very large mouth |
| [Folded horn hybrid](#folded-horn-hybrid) | Loud for its power, and deeper than its horn alone | Many panels, falls steeply below its tuning |
| [W-bin](#w-bin) | Loud up to the low mids | Colours the midrange |
| [Scoop](#scoop) | The bass of Reggae sound systems since the 1960s | A dip where cone and horn cancel |
| [Tapped horn](#tapped-horn) | Loud for its size | Plays one to two octaves only |

The cuts are our own examples for one 18″ driver. They show how a type works and are not building plans.

## Sealed box

![Sealed box from the side, with one closed chamber](sealed.svg)
![Sealed box cut open, only the front of the cone plays](sealed-cutaway.webp)

The chamber behind the cone is closed, so only the front of the cone plays. The air in the chamber acts as a spring that
holds the cone. Below the resonance the level falls by 12 dB per octave, half as steeply as with a port.

## Bass reflex

![Bass reflex box from the side, with chamber, port and cone](bass-reflex.svg)
![Bass reflex box cut open, the port runs along the top](bass-reflex-cutaway.webp)

The front of the cone plays straight out of the box. The sound from its back leaves through the port, which is tuned
together with the air in the chamber and adds output at the lowest notes. Below that tuning the level falls by 24 dB per
octave and the port no longer holds the cone, so the box needs
[a high-pass filter](https://sdwa5.org/docs/sound-reinforcement/14-loudspeakers.html#how-loudspeakers-fail). Our
[Achenbach 18″](../../published/achenbach-18/README.md) and
[Eighteen Sound 15″ top](../../published/eighteensound-2way-15/README.md) are of this type.

## Bandpass

![Bandpass box from the side, with the driver between two chambers](bandpass.svg)
![Bandpass box cut open, the port leads out of the front chamber](bandpass-cutaway.webp)

The driver sits inside the box, on a wall between two chambers. The rear one is closed, and all of the sound leaves
through the port of the front one. The box is loud over one to two octaves and falls off on both sides of that band. Its
port has to be large to stay quiet, and the box delays the bass more than a bass reflex box does.

## Straight horn

![Straight horn from the side, widening from the cone to the front](straight-horn.svg)
![Straight horn cut open, the chamber behind the cone reaches around the horn](straight-horn-cutaway.webp)

The cone plays into a horn, a duct that widens towards its mouth. The horn couples the cone to the air, so more of the
amplifier's power becomes sound. How deep it reaches depends on the mouth, whose edge should be about one wavelength
long in free air. The mouth in this cut is large enough from about 125 Hz. The woofers of our
[2×12″ top](../../published/self-built-top-2x12/README.md) and of the
[Community RS660](../../standalone/community-rs660/README.md) play into straight horns, and the RS660 also has ports.

## Folded horn

![Folded horn from the side, with a closed chamber](folded-horn.svg)
![Folded horn cut open, the chamber behind the cone is closed](folded-horn-cutaway.webp)

A horn for bass is too long to build straight, so its way is folded inside the box. The edge of a mouth for 40 Hz
would be 8.6 m long in free air. One box has only a part of that, and several side by side act as one larger mouth. The
chamber behind the cone is closed, and the level falls steeply below the range of the horn. MrFlexySMP drew
[two versions of the Flexy](../sources.md#the-flexy-and-its-two-versions-without-ports) of this type.

## Folded horn hybrid

![Folded horn hybrid from the side, with the horn below and a port at the top](folded-horn-hybrid.svg)
![Folded horn hybrid cut open, the horn runs down the back wall and out at the bottom](folded-horn-hybrid-cutaway.webp)

This is the same horn with a port in the chamber behind the cone. The port adds output below the range of the horn, in
the same way as in a bass reflex box. [Flexy](../../published/flexy-folded-horn-hybrid/README.md),
[SKRAM](../../published/skram/README.md) and [Fighter horn](../../standalone/tha-fighter-horn-15/README.md) are of this
type.

## W-bin

![W-bin from above, with two horns around the chamber](w-bin.svg)
![W-bin cut open from above, a port leads out between the two horns](w-bin-cutaway.webp)

This cut is seen from above. The cone faces the back wall, where the horn splits and leads around the chamber to both
sides of the front. The chamber has a port, so a W-bin is a hybrid, too. The plan that D. B. Keele drew for JBL in 1977
gives 55 to 400 Hz for one box with an 18″ driver on the ground. It names a colouration of the midrange in every W-bin
and recommends a crossover at 300 Hz or lower.

## Scoop

![Scoop from the side, the front of the cone plays out and its back into the horn](scoop.svg)
![Scoop cut open, the horn leads up, down the back wall and out at the bottom](scoop-cutaway.webp)

The front of the cone plays straight out of the box, and its back plays into a folded horn. Where the two arrive in
opposite phase they cancel. Rog Mogale, who drew the [Super Scooper](https://www.speakerplans.com/index.php?id=18superscooper)
for one 18″ driver, [names a dip of 3 to 6 dB](https://www.speakerplans.com/index.php?id=faq12) in most scoops, around 70
to 90 Hz with 15″ and 18″ drivers. His plan asks for a high-pass filter at about 30 Hz, because the horn no longer holds
the cone below that.

## Tapped horn

![Tapped horn from the side, with the driver between the two parts of the horn](tapped-horn.svg)
![Tapped horn cut open, both ways of the sound end at the same mouth](tapped-horn-cutaway.webp)

Both sides of the cone play into the same horn, one near its narrow end and the other near its mouth. Over one to two
octaves the two add up, which makes the box loud for its size. Above that band they cancel at some notes, so a tapped
horn needs a steep low-pass filter and serves as a subwoofer only. Tom Danley developed the design.

## More types and the theory

The handbook also describes the sixth-order bandpass and Paraflex, and it shows how large a horn has to be for a note:
[Enclosures and bass](https://sdwa5.org/docs/sound-reinforcement/14-loudspeakers.html#enclosures-and-bass).
It names the sources of this page.
