<?php

declare(strict_types=1);

namespace App\Render;

/**
 * A person beside a rig or a banana on a speaker, so that a picture says how large it is.
 *
 * Drawn with the picture and never placed, so no weight, footprint or load plan counts it.
 */
final class ScaleFigure
{
    /**
     * Up to this largest side of all that is drawn, the banana. Beside one speaker a person leaves it 45 % of its size
     * in the picture, and beside a rig 15 m wide a banana is ten pixels long.
     */
    private const LARGEST_WITH_BANANA_M = 1.5;

    /**
     * Which of the two, where it stands and the box round it that the camera has to keep in view.
     *
     * @param non-empty-list<RenderPlacement> $placed
     * @param array{float, float, float} $min
     * @param array{float, float, float} $max
     *
     * @return array{kind: string, at: list<float>, min: list<float>, max: list<float>}
     */
    public static function fitting(array $placed, array $min, array $max, CameraPreset $camera): array
    {
        if (max($max[0] - $min[0], $max[1] - $min[1], $max[2] - $min[2]) > self::LARGEST_WITH_BANANA_M) {
            // On the line of the rig's front, to its right. The side camera stands there and would see the person in
            // front of the rig's middle, so for that one it steps out before the rig.
            $at = CameraPreset::Side === $camera
                ? [$max[0], $min[1] - 0.45, 0.0]
                : [$max[0] + 0.45, $min[1] + 0.25, 0.0];

            return self::boxed('person', $at, [0.58, 0.30, 1.75]);
        }

        // On the tallest device, near its front edge.
        $under = $placed[0]->worldBox;
        foreach ($placed as $entry) {
            if ($entry->worldBox['max'][2] > $under['max'][2]) {
                $under = $entry->worldBox;
            }
        }

        return self::boxed(
            'banana',
            [($under['min'][0] + $under['max'][0]) / 2, $under['min'][1] + 0.09, $under['max'][2]],
            [0.21, 0.08, 0.04],
        );
    }

    /**
     * @param list<float> $at the middle of its floor
     * @param list<float> $size
     *
     * @return array{kind: string, at: list<float>, min: list<float>, max: list<float>}
     */
    private static function boxed(string $kind, array $at, array $size): array
    {
        return [
            'kind' => $kind,
            'at' => $at,
            'min' => [$at[0] - $size[0] / 2, $at[1] - $size[1] / 2, $at[2]],
            'max' => [$at[0] + $size[0] / 2, $at[1] + $size[1] / 2, $at[2] + $size[2]],
        ];
    }
}
