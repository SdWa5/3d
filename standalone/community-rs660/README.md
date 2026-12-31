# Community RS660

![The RS660](preview-closed.png)
![The RS660 from behind](preview-rear.png)
![The RS660 with a banana for scale](preview-scale.png)

A three-way trapezoid [horn top](../../docs/enclosures/README.md#horn-hybrid) from 1995, 514 × 857 × 514 mm, modelled
by hand from its data sheet.

| | |
|---|---|
| Build plan | None. The model follows the data sheet |
| 3D model | [Turn it in the browser](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/standalone/community-rs660/community-rs660.glb) · [GLB](community-rs660.glb) · [Blender](community-rs660.blend) |
| Credits | Design by Community Professional Loudspeakers, whose [data sheet](https://downloads.biamp.com/assets/docs/default-source/discontinued/biamp_data_sheets_community_rs660_jun21.pdf) is of 1995, model by SdWa5 |

The outside is the data sheet's: 514 × 857 × 514 mm, a 310 mm back, four steel edges and four handles. The faceplate
openings, ports, straps, screws, handles and bolts are scaled off its front and side drawings. Estimated is everything
behind the faceplate, which the data sheet does not show: the horn depths, the port depth, the drivers, 18 mm walls,
the 3 mm steel and a shelf between the mid and the LF section that the faceplate's strip implies.

The build prints the modelled LF chamber against the 98 L the data sheet states. It comes to about 87.5 L, so the
shelf position or the depths behind the faceplate are somewhat off. The outside is not affected.

## Drivers

The [Community data sheet](https://downloads.biamp.com/assets/docs/default-source/discontinued/biamp_data_sheets_community_rs660_jun21.pdf)
rates the complete system. Both sensitivity values refer to 1 W at 1 m. The bandwidth explains the difference.

| Driver | Rated power | Frequency range | Impedance | Sensitivity |
|---|---|---|---|---|
| Complete RS660 | 300 W RMS | 75–18,000 Hz | 8 Ω | 103 dB across that range, 108.4 dB from 400 to 4000 Hz |
| LF, two 10″ woofers | — | — | — | — |
| MF, M200 | — | — | — | — |
| HF, VHF100 | — | — | — | — |

A dash means the system sheet gives no separate rating for that driver. The crossover frequencies are
650 Hz and 3 kHz.

## Inside

![The RS660 cut open, seen from the side](section.svg)
![The RS660 cut open in 3D](cutaway.webp)

The dashed lines show the ways of the sound. The horns are blue, the port is green and the chamber behind the cones is
orange. The port stands behind the cut. Each woofer seats behind a round plate with a 142 mm opening into the horn.
The space in front of the cone lets it move. The frame closes that space off from the rear chamber.
The drawing follows the model. The 142 mm throat comes from the lower opening in the front drawing.
The model uses it for both woofers. The flare depth, plate thickness and cone profiles are estimates.
The cuts simplify the hardware that supports the coaxial horn.

## Files

- [`community-rs660.blend`](community-rs660.blend) is the model for Blender. Its text block `README` lists every
  dimension and whether it comes from the data sheet, is scaled off its drawings or is estimated.
- [`community-rs660.glb`](community-rs660.glb) is the same model for every other program.

## Measurements

SdWa5 has not measured this cabinet yet.

## Licence

The design is Community Professional Loudspeakers'. The modelling is SdWa5's own, published under CC BY-SA 4.0.
